import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showPrompt } from '@/components/Prompt';
import { ScreenHeader } from '@/components/ScreenHeader';
import { select, tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { MastoList } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

// Your lists: open one to read its timeline, make new ones, delete old ones
export default function Lists() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [lists, setLists] = useState<MastoList[] | null>(null);

  const load = useCallback(() => {
    client
      ?.lists()
      .then((l) => setLists(l.sort((a, b) => a.title.localeCompare(b.title))))
      .catch(() => setLists([]));
  }, [client]);
  useEffect(load, [load]);

  const create = () => {
    tap();
    showPrompt({
      title: t('新しいリスト'),
      message: t('リストの名前を入れてください。人を入れるには、その人のプロフィールの「…」から「リストに追加」を選びます。'),
      okLabel: t('作る'),
      onOk: async (title) => {
        if (!title.trim() || !client) return;
        try {
          const l = await client.createList(title.trim());
          select();
          setLists((x) => [...(x ?? []), l]);
        } catch (e) {
          Alert.alert(t('作れませんでした'), e instanceof Error ? e.message : String(e));
        }
      },
    });
  };

  const remove = (l: MastoList) =>
    Alert.alert(t('リスト「{name}」を削除しますか？', { name: l.title }), t('リストに入っている人のフォローはそのままです。'), [
      { text: t('キャンセル'), style: 'cancel' },
      {
        text: t('削除'),
        style: 'destructive',
        onPress: async () => {
          try {
            await client?.deleteList(l.id);
            setLists((x) => x?.filter((y) => y.id !== l.id) ?? null);
          } catch (e) {
            Alert.alert(t('削除できませんでした'), e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('リスト')}
        right={
          <Pressable onPress={create} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: colors.accentText, fontSize: 15, fontWeight: '600' }}>{t('＋ 作る')}</Text>
          </Pressable>
        }
      />
      {!lists ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 40 }}>
          {lists.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24, lineHeight: 20 }}>{t('リストはまだありません。右上の「＋ 作る」から作れます。')}</Text>}
          {lists.map((l) => (
            <Pressable
              key={l.id}
              onPress={() => (tap(), router.push({ pathname: '/me/list/[id]', params: { id: l.id, title: l.title } }))}
              onLongPress={() => remove(l)}
              accessibilityHint={t('長押しで削除')}
              style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.chip : colors.surface }]}
            >
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                ☰ {l.title}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 16 }}>›</Text>
            </Pressable>
          ))}
          {lists.length > 0 && <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 8 }}>{t('長押しで削除できます')}</Text>}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 54, borderRadius: 14 },
});
