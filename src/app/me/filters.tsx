import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { select, success } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { Filter, FilterContext } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

const CONTEXTS: { key: FilterContext; label: string }[] = [
  { key: 'home', label: 'ホームとリスト' },
  { key: 'notifications', label: '通知' },
  { key: 'public', label: '公開タイムライン' },
  { key: 'thread', label: '会話' },
  { key: 'account', label: 'プロフィール' },
];
const EXPIRES: { sec: number; label: string }[] = [
  { sec: 0, label: 'ずっと' },
  { sec: 86400, label: '1日' },
  { sec: 7 * 86400, label: '1週間' },
  { sec: 30 * 86400, label: '1か月' },
];

// Word mutes: saved on the server, so they also apply on the web and in other apps
export default function Filters() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [filters, setFilters] = useState<Filter[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [words, setWords] = useState('');
  const [wholeWord, setWholeWord] = useState(false);
  const [hide, setHide] = useState(false);
  const [contexts, setContexts] = useState<FilterContext[]>(['home', 'notifications', 'public', 'thread']);
  const [expires, setExpires] = useState(0);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    client
      ?.filters()
      .then(setFilters)
      .catch(() => setFilters([]));
  }, [client]);
  useEffect(load, [load]);

  const save = async () => {
    const keywords = words
      .split(/[\n,、]/)
      .map((w) => w.trim())
      .filter(Boolean);
    if (!client || keywords.length === 0 || contexts.length === 0) return;
    setSaving(true);
    try {
      const f = await client.createFilter({ title: keywords.join('、').slice(0, 60), context: contexts, filter_action: hide ? 'hide' : 'warn', expires_in: expires || undefined, keywords: keywords.map((keyword) => ({ keyword, whole_word: wholeWord })) });
      success();
      setFilters((l) => [f, ...(l ?? [])]);
      setAdding(false);
      setWords('');
    } catch (e) {
      Alert.alert(t('保存できませんでした'), e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = (f: Filter) =>
    Alert.alert(t('「{name}」のミュートをやめますか？', { name: f.title }), undefined, [
      { text: t('キャンセル'), style: 'cancel' },
      {
        text: t('ミュートをやめる'),
        style: 'destructive',
        onPress: async () => {
          await client?.deleteFilter(f.id).catch(() => {});
          setFilters((l) => l?.filter((x) => x.id !== f.id) ?? null);
        },
      },
    ]);

  const chip = (on: boolean) => [styles.chip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accentSoft : 'transparent' }];

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('ワードミュート')}
        right={
          <Pressable onPress={() => (select(), setAdding(true))} hitSlop={8}>
            <Text style={{ color: colors.accentText, fontSize: 15, fontWeight: '600' }}>{t('＋ 追加')}</Text>
          </Pressable>
        }
      />
      {!filters ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 40 }}>
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>{t('サーバーに保存されるので、Web 版やほかのアプリでも効きます。一致した投稿は、たたまれるか、まったく表示されなくなります。')}</Text>
          {filters.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>{t('ミュートしている言葉はありません。')}</Text>}
          {filters.map((f) => (
            <Pressable key={f.id} onLongPress={() => remove(f)} style={[styles.card, { backgroundColor: colors.surface }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }} numberOfLines={2}>
                  {f.keywords.map((k) => k.keyword).join('、') || f.title}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  {[f.filter_action === 'hide' ? t('表示しない') : t('たたむ'), f.context.map((c) => t(CONTEXTS.find((x) => x.key === c)?.label ?? c)).join('・'), f.expires_at ? t('{date} まで', { date: new Date(f.expires_at).toLocaleDateString() }) : ''].filter(Boolean).join('  ·  ')}
                </Text>
              </View>
              <Pressable onPress={() => remove(f)} hitSlop={10} accessibilityLabel={t('ミュートをやめる')}>
                <Text style={{ color: colors.muted, fontSize: 16 }}>✕</Text>
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Modal visible={adding} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAdding(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={styles.sheetHead}>
            <Pressable onPress={() => setAdding(false)} hitSlop={8}>
              <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('キャンセル')}</Text>
            </Pressable>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{t('言葉をミュート')}</Text>
            <Pressable onPress={save} disabled={saving || !words.trim() || !contexts.length} hitSlop={8}>
              <Text style={{ color: colors.accentText, fontSize: 15, fontWeight: '700', opacity: saving || !words.trim() || !contexts.length ? 0.4 : 1 }}>{t('保存')}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
            <TextInput
              value={words}
              onChangeText={setWords}
              placeholder={t('ミュートする言葉(複数あるときは「、」か改行で区切る)')}
              placeholderTextColor={colors.muted}
              multiline
              autoFocus
              style={[styles.input, { color: colors.text, backgroundColor: colors.surface }]}
            />
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 15 }}>{t('単語として一致するときだけ')}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t('英語などで、ほかの単語の一部に含まれる場合は除きます')}</Text>
              </View>
              <Switch value={wholeWord} onValueChange={setWholeWord} trackColor={{ true: colors.accent }} />
            </View>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 15 }}>{t('まったく表示しない')}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t('オフのときは、たたんで「表示する」で開けるようにします')}</Text>
              </View>
              <Switch value={hide} onValueChange={setHide} trackColor={{ true: colors.accent }} />
            </View>
            <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{t('ミュートする場所')}</Text>
            <View style={styles.chips}>
              {CONTEXTS.map((c) => {
                const on = contexts.includes(c.key);
                return (
                  <Pressable key={c.key} onPress={() => (select(), setContexts((x) => (on ? x.filter((y) => y !== c.key) : [...x, c.key])))} style={chip(on)} accessibilityState={{ selected: on }}>
                    <Text style={{ color: on ? colors.accentText : colors.text, fontSize: 13, fontWeight: on ? '700' : '500' }}>{t(c.label)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{t('期間')}</Text>
            <View style={styles.chips}>
              {EXPIRES.map((e) => (
                <Pressable key={e.sec} onPress={() => (select(), setExpires(e.sec))} style={chip(expires === e.sec)} accessibilityState={{ selected: expires === e.sec }}>
                  <Text style={{ color: expires === e.sec ? colors.accentText : colors.text, fontSize: 13, fontWeight: expires === e.sec ? '700' : '500' }}>{t(e.label)}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 56 },
  input: { minHeight: 90, borderRadius: 14, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, justifyContent: 'center' },
});
