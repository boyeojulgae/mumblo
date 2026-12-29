import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ComposeButton } from '@/components/ComposeButton';
import { ReactionPicker } from '@/components/ReactionPicker';
import { ServerRings } from '@/components/ServerRings';
import { StatusCard } from '@/components/StatusCard';
import { onTabReselect } from '@/lib/events';
import type { Feed, Status } from '@/lib/mastodon';
import { useServerInfo, useServerStats } from '@/lib/server';
import { useStore } from '@/lib/store';
import { patchStatus, useStatusActions } from '@/lib/useStatusActions';

const FEEDS: { key: Feed; label: string }[] = [
  { key: 'home', label: 'ホーム' },
  { key: 'local', label: 'ローカル' },
  { key: 'federated', label: '連合' },
];
const POLL_MS = 15000;

export default function Home() {
  const insets = useSafeAreaInsets();
  const { client, colors, settings, current } = useStore();
  const server = useServerInfo(client);
  const stats = useServerStats(client, !!server?.isAdmin);
  const [feed, setFeed] = useState<Feed>(settings.defaultFeed);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [pending, setPending] = useState<Status[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [picking, setPicking] = useState<Status | null>(null);
  const listRef = useRef<FlatList<Status>>(null);
  const atTop = useRef(true);

  const update = useCallback((id: string, fn: (s: Status) => Status) => setStatuses((list) => list.map((s) => patchStatus(s, id, fn))), []);
  const actions = useStatusActions(client, update);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      const list = await client.timeline(feed);
      setStatuses(list);
      setPending([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [client, feed]);

  useEffect(() => {
    setLoading(true);
    setStatuses([]);
    load();
  }, [load, current?.key]);

  // Auto-update: new posts flow in while you are at the top; otherwise they wait behind the "new posts" pill
  useEffect(() => {
    if (!client) return;
    const timer = setInterval(async () => {
      const newest = pending[0]?.id ?? statuses[0]?.id;
      if (!newest) return;
      try {
        const fresh = await client.timeline(feed, { min_id: newest, limit: 40 });
        if (fresh.length === 0) return;
        const sorted = [...fresh].sort((a, b) => b.id.length - a.id.length || (b.id > a.id ? 1 : -1));
        if (atTop.current && pending.length === 0) setStatuses((list) => [...sorted, ...list].slice(0, 300));
        else setPending((p) => [...sorted, ...p]);
      } catch {
        // try again next time
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [client, feed, statuses, pending]);

  const showPending = useCallback(() => {
    setStatuses((list) => [...pending, ...list]);
    setPending([]);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [pending]);

  useEffect(() => onTabReselect('index', () => (pending.length ? showPending() : listRef.current?.scrollToOffset({ offset: 0, animated: true }))), [pending, showPending]);

  const loadMore = async () => {
    if (!client || loadingMore || statuses.length === 0) return;
    setLoadingMore(true);
    try {
      const older = await client.timeline(feed, { max_id: statuses[statuses.length - 1].id });
      setStatuses((list) => [...list, ...older.filter((o) => !list.some((s) => s.id === o.id))]);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>{FEEDS.find((f) => f.key === feed)?.label}</Text>
          <View style={styles.live}>
            <View style={[styles.dot, { backgroundColor: colors.accent }]} />
            <Text style={[styles.liveText, { color: colors.accentText }]}>自動で更新中</Text>
          </View>
        </View>
        <ServerRings stats={stats} colors={colors} />
      </View>

      {pending.length > 0 && (
        <Pressable onPress={showPending} style={[styles.pill, { backgroundColor: colors.accent }]}>
          <Text style={[styles.pillText, { color: colors.onAccent }]}>↑ 新しい投稿 {pending.length}件</Text>
        </Pressable>
      )}

      <View style={{ flex: 1 }}>
        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
        ) : (
          <FlatList
            ref={listRef}
            data={statuses}
            keyExtractor={(s) => s.id}
            renderItem={({ item }) => <StatusCard status={item} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />}
            onScroll={(e) => (atTop.current = e.nativeEvent.contentOffset.y < 40)}
            scrollEventThrottle={100}
            onEndReached={loadMore}
            onEndReachedThreshold={0.6}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.accent} />}
            ListEmptyComponent={<Text style={[styles.empty, { color: colors.muted }]}>まだ投稿がありません</Text>}
            ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 20 }} color={colors.accent} /> : <View style={{ height: 90 }} />}
          />
        )}
        <ComposeButton />
      </View>

      <View style={[styles.feeds, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        {FEEDS.map((f) => {
          const on = f.key === feed;
          return (
            <Pressable key={f.key} onPress={() => setFeed(f.key)} accessibilityState={{ selected: on }} style={[styles.feed, on && { backgroundColor: colors.raised }]}>
              <Text style={[styles.feedText, { color: on ? colors.accentText : colors.muted, fontWeight: on ? '700' : '600' }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ReactionPicker
        visible={!!picking}
        canReact={!!server?.canReact}
        colors={colors}
        onClose={() => setPicking(null)}
        onPick={(e) => {
          if (picking) actions.react(picking, e);
          setPicking(null);
        }}
        onFavourite={() => {
          if (picking && !(picking.reblog ?? picking).favourited) actions.favourite(picking);
          setPicking(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 24, fontWeight: '700' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  liveText: { fontSize: 11, fontWeight: '600' },
  pill: { position: 'absolute', zIndex: 2, alignSelf: 'center', top: 110, height: 34, paddingHorizontal: 16, borderRadius: 17, justifyContent: 'center' },
  pillText: { fontSize: 13, fontWeight: '600' },
  empty: { textAlign: 'center', marginTop: 40 },
  feeds: { flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingVertical: 5, borderTopWidth: StyleSheet.hairlineWidth },
  feed: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  feedText: { fontSize: 13 },
});
