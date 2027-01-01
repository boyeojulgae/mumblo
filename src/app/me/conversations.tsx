import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { openStatus } from '@/lib/nav';
import { tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import { htmlToText, relativeTime, type Conversation } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

// Direct messages: conversations made of "mentioned people only" posts
export default function Conversations() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [list, setList] = useState<Conversation[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      const p = await client.conversations();
      setList(p.items);
      setNext(p.next);
    } catch {
      setList((l) => l ?? []);
    } finally {
      setRefreshing(false);
    }
  }, [client]);
  useEffect(() => {
    load();
  }, [load]);

  const more = async () => {
    if (!client || !next || busy.current) return;
    busy.current = true;
    try {
      const p = await client.conversations(next);
      setList((l) => [...(l ?? []), ...p.items.filter((c) => !l?.some((x) => x.id === c.id))]);
      setNext(p.next);
    } catch {
    } finally {
      busy.current = false;
    }
  };

  const open = (c: Conversation) => {
    if (!c.last_status) return;
    tap();
    if (c.unread) {
      client?.readConversation(c.id).catch(() => {});
      setList((l) => l?.map((x) => (x.id === c.id ? { ...x, unread: false } : x)) ?? null);
    }
    openStatus(c.last_status);
  };

  const remove = (c: Conversation) =>
    Alert.alert(t('この会話を一覧から消しますか？'), t('投稿そのものは消えません。'), [
      { text: t('キャンセル'), style: 'cancel' },
      {
        text: t('消す'),
        style: 'destructive',
        onPress: async () => {
          await client?.deleteConversation(c.id).catch(() => {});
          setList((l) => l?.filter((x) => x.id !== c.id) ?? null);
        },
      },
    ]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader title={t('ダイレクトメッセージ')} />
      {!list ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(c) => c.id}
          onEndReached={more}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.accent} />}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: 'center', marginTop: 32, paddingHorizontal: 24, lineHeight: 20 }}>{t('ダイレクトメッセージはまだありません。公開範囲を「指定した人」にして投稿すると、ここに並びます。')}</Text>}
          renderItem={({ item: c }) => {
            const who = c.accounts.map((a) => a.display_name || a.username).join('、') || t('自分だけ');
            return (
              <Pressable onPress={() => open(c)} onLongPress={() => remove(c)} style={({ pressed }) => [styles.row, { borderBottomColor: colors.line, backgroundColor: pressed ? colors.surface : 'transparent' }]}>
                <View style={styles.avatars}>
                  {c.accounts.slice(0, 2).map((a, i) => (
                    <Image key={a.id} source={a.avatar_static} style={[styles.avatar, i === 1 && styles.second, { borderColor: colors.bg }]} />
                  ))}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ color: colors.text, fontWeight: c.unread ? '800' : '600', fontSize: 15, flex: 1 }} numberOfLines={1}>
                      {who}
                    </Text>
                    {c.last_status && <Text style={{ color: colors.muted, fontSize: 12 }}>{relativeTime(c.last_status.created_at)}</Text>}
                  </View>
                  <Text style={{ color: c.unread ? colors.text : colors.muted, fontSize: 14 }} numberOfLines={2}>
                    {c.last_status ? htmlToText(c.last_status.content) : ''}
                  </Text>
                </View>
                {c.unread && <View style={[styles.dot, { backgroundColor: colors.accent }]} accessibilityLabel={t('未読')} />}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  avatars: { width: 48, height: 44 },
  avatar: { position: 'absolute', left: 0, top: 0, width: 40, height: 40, borderRadius: 11, borderWidth: 2 },
  second: { left: 12, top: 8, width: 32, height: 32, borderRadius: 9 },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
