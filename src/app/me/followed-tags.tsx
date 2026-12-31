import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { FollowedTag } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

// Hashtags you follow: their posts appear in your home timeline
export default function FollowedTags() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [tags, setTags] = useState<FollowedTag[] | null>(null);
  const [next, setNext] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      const p = await client.followedTags();
      setTags(p.items);
      setNext(p.next);
    } catch {
      setTags([]);
    }
  }, [client]);
  useEffect(() => {
    load();
  }, [load]);

  const more = async () => {
    if (!client || !next) return;
    const p = await client.followedTags(next);
    setTags((x) => [...(x ?? []), ...p.items]);
    setNext(p.next);
  };

  const unfollow = (tag: FollowedTag) =>
    Alert.alert(t('#{name} のフォローをやめますか？', { name: tag.name }), undefined, [
      { text: t('キャンセル'), style: 'cancel' },
      {
        text: t('フォローをやめる'),
        style: 'destructive',
        onPress: async () => {
          await client?.followTag(tag.name, false).catch(() => {});
          setTags((x) => x?.filter((y) => y.name !== tag.name) ?? null);
        },
      },
    ]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader title={t('フォロー中のハッシュタグ')} />
      {!tags ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 40 }} onMomentumScrollEnd={more}>
          {tags.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24, lineHeight: 20 }}>{t('フォロー中のハッシュタグはまだありません。ハッシュタグの画面で「フォロー」を押すと、そのタグの投稿がホームに流れてきます。')}</Text>}
          {tags.map((tag) => (
            <View key={tag.name} style={[styles.row, { backgroundColor: colors.surface }]}>
              <Pressable onPress={() => (tap(), router.push({ pathname: '/tag/[name]', params: { name: tag.name } }))} style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>
                  #{tag.name}
                </Text>
              </Pressable>
              <Pressable onPress={() => unfollow(tag)} hitSlop={8} style={[styles.btn, { borderColor: colors.line }]}>
                <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{t('フォロー中')}</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 54, borderRadius: 14 },
  btn: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
});
