import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { success, tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { Account } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

type Pic = { uri: string; name: string; type: string };
const MAX_FIELDS = 4;

// Edit your own profile: name, bio, pictures, the extra fields, and whether follows need approval
export default function EditProfile() {
  const insets = useSafeAreaInsets();
  const { client, colors, current, updateAccountInfo } = useStore();
  const [me, setMe] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [fields, setFields] = useState<{ name: string; value: string }[]>([]);
  const [locked, setLocked] = useState(false);
  const [avatar, setAvatar] = useState<Pic | null>(null);
  const [header, setHeader] = useState<Pic | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    client
      ?.verifyCredentials()
      .then((a) => {
        setMe(a);
        setName(a.display_name);
        setNote(a.source?.note ?? '');
        setFields((a.source?.fields ?? []).map((f) => ({ name: f.name, value: f.value })));
        setLocked(!!a.locked);
      })
      .catch((e) => Alert.alert(t('読み込めませんでした'), e instanceof Error ? e.message : String(e), [{ text: 'OK', onPress: () => router.back() }]));
  }, [client]);

  const pick = async (kind: 'avatar' | 'header') => {
    tap();
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: kind === 'avatar' ? [1, 1] : [3, 1], quality: 0.9, exif: false });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const pic = { uri: a.uri, name: a.fileName ?? `${kind}.jpg`, type: a.mimeType ?? 'image/jpeg' };
    if (kind === 'avatar') setAvatar(pic);
    else setHeader(pic);
  };

  const save = async () => {
    if (!client || !me) return;
    setSaving(true);
    try {
      const updated = await client.updateProfile({
        display_name: name,
        note,
        locked,
        fields: fields.filter((f) => f.name.trim() || f.value.trim()),
        avatar: avatar ?? undefined,
        header: header ?? undefined,
      });
      if (current) await updateAccountInfo(current.key, { displayName: updated.display_name || updated.username, avatar: updated.avatar_static });
      success();
      router.back();
    } catch (e) {
      Alert.alert(t('保存できませんでした'), e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const setField = (i: number, key: 'name' | 'value', v: string) => setFields((list) => list.map((f, j) => (j === i ? { ...f, [key]: v } : f)));
  const input = [styles.input, { color: colors.text, backgroundColor: colors.surface }];

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('プロフィールを編集')}
        right={
          <Pressable onPress={save} disabled={saving || !me} hitSlop={8} accessibilityRole="button">
            {saving ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.accentText, fontSize: 15, fontWeight: '700', opacity: me ? 1 : 0.4 }}>{t('保存')}</Text>}
          </Pressable>
        }
      />
      {!me ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 60 }} keyboardShouldPersistTaps="handled">
            <Pressable onPress={() => pick('header')} accessibilityRole="button" accessibilityLabel={t('ヘッダー画像を変える')}>
              <Image source={header?.uri ?? (me.header_static && !me.header_static.includes('missing') ? me.header_static : undefined)} style={[styles.header, { backgroundColor: colors.media }]} contentFit="cover" />
              <View style={styles.change} pointerEvents="none">
                <Text style={styles.changeText}>{t('ヘッダーを変える')}</Text>
              </View>
            </Pressable>
            <Pressable onPress={() => pick('avatar')} style={styles.avatarWrap} accessibilityRole="button" accessibilityLabel={t('アイコンを変える')}>
              <Image source={avatar?.uri ?? me.avatar_static} style={[styles.avatar, { borderColor: colors.bg }]} />
              <View style={[styles.avatarBadge, { backgroundColor: colors.accent }]} pointerEvents="none">
                <Text style={{ color: colors.onAccent, fontSize: 12, fontWeight: '800' }}>✎</Text>
              </View>
            </Pressable>

            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              <Text style={[styles.label, { color: colors.muted }]}>{t('表示名')}</Text>
              <TextInput value={name} onChangeText={setName} maxLength={30} style={input} placeholder={me.username} placeholderTextColor={colors.muted} />
              <Text style={[styles.label, { color: colors.muted }]}>{t('自己紹介')}</Text>
              <TextInput value={note} onChangeText={setNote} maxLength={500} multiline style={[input, { minHeight: 110, textAlignVertical: 'top' }]} />

              <Text style={[styles.label, { color: colors.muted }]}>{t('補足情報(4つまで)')}</Text>
              {fields.map((f, i) => (
                <View key={i} style={styles.fieldRow}>
                  <TextInput value={f.name} onChangeText={(v) => setField(i, 'name', v)} placeholder={t('ラベル')} placeholderTextColor={colors.muted} maxLength={255} style={[input, { flex: 2 }]} />
                  <TextInput value={f.value} onChangeText={(v) => setField(i, 'value', v)} placeholder={t('内容')} placeholderTextColor={colors.muted} maxLength={255} autoCapitalize="none" style={[input, { flex: 3 }]} />
                  <Pressable onPress={() => (tap(), setFields((list) => list.filter((_, j) => j !== i)))} hitSlop={8} accessibilityLabel={t('この項目を消す')}>
                    <Text style={{ color: colors.muted, fontSize: 16 }}>✕</Text>
                  </Pressable>
                </View>
              ))}
              {fields.length < MAX_FIELDS && (
                <Pressable onPress={() => (tap(), setFields((list) => [...list, { name: '', value: '' }]))} style={[styles.add, { borderColor: colors.line }]}>
                  <Text style={{ color: colors.accentText, fontWeight: '600' }}>{t('＋ 項目を追加')}</Text>
                </Pressable>
              )}

              <View style={[styles.switchRow, { backgroundColor: colors.surface }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 15 }}>{t('フォローを承認制にする(鍵アカウント)')}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t('オンにすると、フォローしたい人からのリクエストを承認した人だけがフォロワーになります')}</Text>
                </View>
                <Switch value={locked} onValueChange={setLocked} trackColor={{ true: colors.accent }} />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 130, width: '100%' },
  change: { position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  changeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  avatarWrap: { marginTop: -40, marginLeft: 16, width: 84, marginBottom: 8 },
  avatar: { width: 84, height: 84, borderRadius: 22, borderWidth: 3 },
  avatarBadge: { position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '600', marginTop: 8 },
  input: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  add: { height: 40, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, marginTop: 12 },
});
