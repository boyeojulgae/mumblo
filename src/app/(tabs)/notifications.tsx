import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ServerRings } from '@/components/ServerRings';
import { onTabReselect } from '@/lib/events';
import { select, tap } from '@/lib/haptics';
import { htmlToText, relativeTime, type Account, type GroupedNotifications, type NotificationGroup, type Status } from '@/lib/mastodon';
import { useServerInfo, useServerStats } from '@/lib/server';
import { openProfile, openStatus } from '@/lib/nav';
import { useStore } from '@/lib/store';
import { lang, t } from '@/lib/i18n';

const VERB: Record<string, string> = {
  favourite: 'お気に入りにしました',
  reblog: 'ブーストしました',
  follow: 'フォローしました',
  follow_request: 'フォローをリクエストしました',
  mention: '返信しました',
  status: '投稿しました',
  poll: 'のアンケートが終わりました',
  update: '投稿を編集しました',
};
const ICON: Record<string, string> = { favourite: '♥', reblog: '↻', follow: '+', follow_request: '+', mention: '↩', status: '•', poll: '▤', update: '✎' };

export default function Notifications() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const server = useServerInfo(client);
  const stats = useServerStats(client, !!server?.isAdmin);
  const [data, setData] = useState<GroupedNotifications | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [filtered, setFiltered] = useState(0);
  // "All" or "Mentions" only
  const [only, setOnly] = useState<'all' | 'mentions'>('all');
  useFocusEffect(
    useCallback(() => {
      client?.filteredCount().then(setFiltered);
      // Coming back from the filtered list (after accepting someone), show what came in
      if (data) load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client]),
  );
  const listRef = useRef<FlatList<NotificationGroup>>(null);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      setData(await client.notifications(only === 'mentions' ? { types: ['mention'] } : {}));
      setFailed(null);
    } catch (e) {
      // Show why instead of spinning forever
      setFailed(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, [client, only]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => onTabReselect('notifications', () => listRef.current?.scrollToOffset({ offset: 0, animated: true })), []);

  const accounts = new Map<string, Account>((data?.accounts ?? []).map((a) => [a.id, a]));
  const statuses = new Map<string, Status>((data?.statuses ?? []).map((s) => [s.id, s]));

  const renderItem = ({ item }: { item: NotificationGroup }) => {
    const people = item.sample_account_ids.map((id) => accounts.get(id)).filter(Boolean) as Account[];
    const first = people[0];
    const others = item.notifications_count - 1;
    const status = item.status_id ? statuses.get(item.status_id) : undefined;
    const emojis = [...new Map((item.reactions ?? []).map((r) => [r.name, r])).values()];
    const verb = item.type === 'favourite' && emojis.length ? t('リアクションしました') : VERB[item.type] ? t(VERB[item.type]) : item.type;
    const whoList =
      (item.type === 'favourite' || item.type === 'reblog') && item.status_id
        ? () => (tap(), router.push({ pathname: '/people', params: { kind: item.type === 'reblog' ? 'reblogged' : 'favourited', id: item.status_id! } }))
        : undefined;
    // A follow request opens the list where it can be approved
    const open = item.type === 'follow_request' ? () => router.push({ pathname: '/people', params: { kind: 'requests' } }) : status ? () => openStatus(status) : first ? () => openProfile(first.id) : undefined;
    return (
      <Pressable onPress={open} style={({ pressed }) => [styles.item, { borderBottomColor: colors.line, backgroundColor: pressed ? colors.surface : item.type === 'favourite' && emojis.length ? colors.accentSoft + '55' : 'transparent' }]}>
        <View style={[styles.icon, { backgroundColor: colors.surface }]}>
          <Text style={{ fontSize: 18, color: colors.accentText }}>{emojis[0] && !emojis[0].url ? emojis[0].name : ICON[item.type] ?? '•'}</Text>
        </View>
        <View style={styles.body}>
          <View style={styles.avatars}>
            {whoList ? (
              // Favourites and boosts: the row of faces opens everyone who did it
              <Pressable onPress={whoList} hitSlop={3} style={styles.faces} accessibilityRole="button" accessibilityLabel={item.type === 'reblog' ? t('ブーストした人を見る') : t('お気に入りした人を見る')}>
                {people.slice(0, 6).map((p) => (
                  <Image key={p.id} source={p.avatar_static} style={styles.avatar} />
                ))}
              </Pressable>
            ) : (
              people.slice(0, 6).map((p) => (
                <Pressable key={p.id} onPress={() => openProfile(p.id)} hitSlop={3}>
                  <Image source={p.avatar_static} style={styles.avatar} />
                </Pressable>
              ))
            )}
            <Text style={[styles.time, { color: colors.muted }]}>{item.latest_page_notification_at ? relativeTime(item.latest_page_notification_at) : ''}</Text>
          </View>
          <Text style={[styles.line, { color: colors.text }]}>
            <Text style={{ fontWeight: '700' }}>{first?.display_name || first?.username}</Text>
            {others > 0 ? t(' さんほか{v0}人が', { v0: others }) : t(' さんが')}
            {lang() === 'en' ? verb : ''}
            {emojis.length > 0 ? (
              <>
                {' '}
                {emojis.slice(0, 6).map((e) => (e.url ? <Image key={e.name} source={e.static_url ?? e.url} style={styles.inlineEmoji} contentFit="contain" accessibilityLabel={e.name} /> : <Text key={e.name}>{e.name}</Text>))}
                {t(' で')}
              </>
            ) : (
              ''
            )}
            {lang() === 'en' ? '' : verb}
          </Text>
          {status && (
            <Text style={[styles.quote, { color: colors.muted, backgroundColor: colors.surface }]} numberOfLines={3}>
              {status.spoiler_text ? `⚠ ${status.spoiler_text}` : htmlToText(status.content)}
            </Text>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('通知')}</Text>
        <ServerRings stats={stats} colors={colors} />
      </View>
      <View style={[styles.filter, { backgroundColor: colors.surface }]}>
        {(
          [
            ['all', t('すべて')],
            ['mentions', t('メンション')],
          ] as const
        ).map(([k, label]) => (
          <Pressable
            key={k}
            onPress={() => {
              if (k === only) return;
              select();
              setData(null);
              setOnly(k);
            }}
            style={[styles.filterBtn, only === k && { backgroundColor: colors.raised }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: only === k }}
          >
            <Text style={{ color: only === k ? colors.accentText : colors.muted, fontSize: 13, fontWeight: only === k ? '700' : '600' }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {!data && failed ? (
        <View style={{ alignItems: 'center', marginTop: 40, gap: 12, paddingHorizontal: 24 }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{t('通知を読み込めませんでした')}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{failed}</Text>
          <Pressable onPress={() => (setFailed(null), load())} style={{ paddingHorizontal: 20, height: 38, borderRadius: 19, backgroundColor: colors.accent, justifyContent: 'center' }}>
            <Text style={{ color: colors.onAccent, fontWeight: '700' }}>{t('もう一度')}</Text>
          </Pressable>
        </View>
      ) : !data ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          ref={listRef}
          data={data.notification_groups}
          keyExtractor={(g) => g.group_key}
          renderItem={renderItem}
          ListHeaderComponent={
            filtered > 0 ? (
              <Pressable onPress={() => router.push('/notification-requests')} accessibilityRole="button" accessibilityLabel={t('フィルターされた通知 {n}件', { n: filtered })} accessibilityHint={t('フォローしていない人などからの通知です。押して確認できます')} style={({ pressed }) => [styles.filtered, { borderBottomColor: colors.line, backgroundColor: pressed ? colors.surface : colors.accentSoft + '55' }]}>
                <Text style={{ color: colors.accentText, fontSize: 18 }}>⚑</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{t('フィルターされた通知 {n}件', { n: filtered })}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t('フォローしていない人などからの通知です。押して確認できます')}</Text>
                </View>
                <Text style={{ color: colors.muted }}>›</Text>
              </Pressable>
            ) : undefined
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load(), client?.filteredCount().then(setFiltered))} tintColor={colors.accent} />}
          ListEmptyComponent={<Text style={[styles.empty, { color: colors.muted }]}>{t('通知はまだありません')}</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 28, fontWeight: '700' },
  faces: { flexDirection: 'row', gap: 4 },
  inlineEmoji: { width: 20, height: 20 },
  filter: { flexDirection: 'row', gap: 4, marginHorizontal: 16, marginTop: 8, marginBottom: 4, padding: 3, borderRadius: 11 },
  filterBtn: { flex: 1, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 6 },
  avatars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  avatar: { width: 26, height: 26, borderRadius: 8 },
  time: { marginLeft: 'auto', fontSize: 12 },
  line: { fontSize: 14, lineHeight: 21 },
  quote: { fontSize: 13, lineHeight: 19, padding: 10, borderRadius: 12, overflow: 'hidden' },
  empty: { textAlign: 'center', marginTop: 40 },
  filtered: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
