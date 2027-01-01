import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Announcements } from '@/components/Announcements';
import { ComposeButton } from '@/components/ComposeButton';
import { ReactionPicker } from '@/components/ReactionPicker';
import { ServerRings } from '@/components/ServerRings';
import { showMedia } from '@/components/MediaViewer';
import { boostMenu, StatusCard } from '@/components/StatusCard';
import { onTabReselect } from '@/lib/events';
import { compareIds, type Feed, type Status } from '@/lib/mastodon';
import { select } from '@/lib/haptics';
import { useServerInfo, useServerStats } from '@/lib/server';
import { openStatus } from '@/lib/nav';
import { animateNextChange } from '@/lib/motion';
import { useStore } from '@/lib/store';
import { useStream, useStreamEvents, type StreamName } from '@/lib/stream';
import { patchStatus, useStatusActions } from '@/lib/useStatusActions';
import { t } from '@/lib/i18n';

// The id just after this one, so that max_id (which leaves its own id out) still includes it
function idAfter(id: string) {
  try {
    return (BigInt(id) + BigInt(1)).toString();
  } catch {
    return id;
  }
}

const FEEDS: { key: Feed; label: string }[] = [
  { key: 'home', label: 'ホーム' },
  { key: 'local', label: 'ローカル' },
  { key: 'federated', label: '連合' },
];
// Used only while the live connection is down
const POLL_MS = 15000;
const STREAM_FOR: Record<Feed, StreamName> = { home: 'user', local: 'public:local', federated: 'public' };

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

  // UI test builds (CI only): open the screen under test straight away
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_UI_TEST?.startsWith('status'))
      client?.accountStatuses('13179', { exclude_replies: true }).then((l) => {
        const s = l.find((x) => !x.reblog && x.content.includes('<a ')) ?? l[0];
        if (s) setTimeout(() => openStatus(s), 300);
      });
    if (process.env.EXPO_PUBLIC_UI_TEST === 'viewer-multi')
      client?.accountStatuses('13179', { only_media: true }).then((l) => {
        const s = l.map((x) => x.reblog ?? x).find((x) => x.media_attachments.length > 1);
        if (s) {
          setStatuses([s]);
          setTimeout(() => showMedia(s.media_attachments, 1), 1500);
        }
      });
    if (process.env.EXPO_PUBLIC_UI_TEST === 'viewer')
      client?.accountStatuses('13179', { only_media: true }).then((l) => {
        const s = l.find((x) => (x.reblog ?? x).media_attachments.length > 0);
        if (s) setTimeout(() => showMedia((s.reblog ?? s).media_attachments, 0), 1500);
      });
    if (process.env.EXPO_PUBLIC_UI_TEST === 'report') setTimeout(() => router.push('/report'), 500);
    if (process.env.EXPO_PUBLIC_UI_TEST === 'sheet-boost')
      client?.accountStatuses('13179', { exclude_replies: true }).then((l) => {
        setStatuses(l);
        setTimeout(() => l[0] && boostMenu(l[0], () => {}), 1500);
      });
    if (process.env.EXPO_PUBLIC_UI_TEST?.startsWith('settings')) setTimeout(() => router.navigate('/settings'), 500);
    if (process.env.EXPO_PUBLIC_UI_TEST?.startsWith('compose') || process.env.EXPO_PUBLIC_UI_TEST === 'sheet-visibility' || process.env.EXPO_PUBLIC_UI_TEST === 'upload') setTimeout(() => router.push('/compose'), 500);
    if (process.env.EXPO_PUBLIC_UI_TEST?.startsWith('profile')) setTimeout(() => router.push({ pathname: '/profile/[id]', params: { id: '13179' } }), 500);
  }, []);
  const atTop = useRef(true);
  const incoming = useRef<Status[]>([]);
  const flush = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = useCallback((id: string, fn: (s: Status) => Status) => setStatuses((list) => list.map((s) => patchStatus(s, id, fn))), []);
  const actions = useStatusActions(client, update);
  const { connected, generation } = useStream();
  const pendingRef = useRef<Status[]>([]);
  pendingRef.current = pending;

  // Live: new posts arrive the moment they are posted
  useStreamEvents(settings.autoRefresh && client ? STREAM_FOR[feed] : null, (e) => {
    if (e.event === 'update') {
      try {
        const s = JSON.parse(e.payload) as Status;
        if (atTop.current && pendingRef.current.length === 0) {
          // Posts that arrive close together go in with one smooth move, not one jump each
          incoming.current.unshift(s);
          if (!flush.current)
            flush.current = setTimeout(() => {
              const batch = incoming.current;
              incoming.current = [];
              flush.current = null;
              animateNextChange();
              setStatuses((list) => [...batch.filter((b) => !list.some((x) => x.id === b.id)), ...list].slice(0, 300));
            }, 350);
        } else setPending((p) => (p.some((x) => x.id === s.id) ? p : [s, ...p]));
      } catch {
        // ignore a broken event
      }
    } else if (e.event === 'delete') {
      animateNextChange();
      setStatuses((list) => list.filter((s) => s.id !== e.payload && s.reblog?.id !== e.payload));
      setPending((p) => p.filter((s) => s.id !== e.payload));
    } else if (e.event === 'status.update') {
      try {
        const s = JSON.parse(e.payload) as Status;
        update(s.id, () => s);
      } catch {
        // ignore
      }
    }
  });

  // Read position (home only): start where you left off, here or in another app,
  // with anything newer waiting behind the "new posts" pill
  const syncing = feed === 'home' && settings.syncReadPosition;
  const savedMarker = useRef<string | null>(null);
  const restored = useRef(false);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      if (syncing && !restored.current) {
        restored.current = true;
        const marker = await client.homeMarker().catch(() => null);
        savedMarker.current = marker;
        if (marker) {
          const [older, newer] = await Promise.all([client.timeline(feed, { max_id: idAfter(marker) }), client.timeline(feed, { min_id: marker, limit: 40 })]);
          if (older.length) {
            setStatuses(older);
            setPending([...newer].sort((a, b) => compareIds(b.id, a.id)));
            return;
          }
        }
      }
      const list = await client.timeline(feed);
      setStatuses(list);
      setPending([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [client, feed, syncing]);

  useEffect(() => {
    restored.current = false;
  }, [current?.key]);

  useEffect(() => {
    setLoading(true);
    // Drop posts still waiting to go in from the previous feed
    if (flush.current) clearTimeout(flush.current);
    flush.current = null;
    incoming.current = [];
    setStatuses([]);
    load();
  }, [load, current?.key]);

  // Auto-update: new posts flow in while you are at the top; otherwise they wait behind the "new posts" pill
  useEffect(() => {
    if (!client || !settings.autoRefresh || connected) return;
    const timer = setInterval(async () => {
      const newest = pending[0]?.id ?? statuses[0]?.id;
      if (!newest) return;
      try {
        const fresh = await client.timeline(feed, { min_id: newest, limit: 40 });
        if (fresh.length === 0) return;
        const sorted = [...fresh].sort((a, b) => compareIds(b.id, a.id));
        if (atTop.current && pending.length === 0) {
          animateNextChange();
          setStatuses((list) => [...sorted, ...list].slice(0, 300));
        }
        else setPending((p) => [...sorted, ...p]);
      } catch {
        // try again next time
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [client, feed, statuses, pending, settings.autoRefresh, connected]);

  // After reconnecting (e.g. coming back to the app), fetch what was posted meanwhile
  // and hold it behind the "new posts" pill instead of jumping the list
  const lastGeneration = useRef(generation);
  useEffect(() => {
    if (generation === lastGeneration.current) return;
    lastGeneration.current = generation;
    const newest = pendingRef.current[0]?.id ?? statuses[0]?.id;
    if (!client || !newest || !settings.autoRefresh) return;
    client
      .timeline(feed, { min_id: newest, limit: 40 })
      .then((fresh) => {
        if (fresh.length === 0) return;
        const sorted = [...fresh].sort((a, b) => compareIds(b.id, a.id));
        setPending((p) => [...sorted.filter((s) => !p.some((x) => x.id === s.id)), ...p]);
      })
      .catch(() => {});
  }, [generation, client, feed, statuses, settings.autoRefresh]);

  const showPending = useCallback(() => {
    animateNextChange();
    setStatuses((list) => [...pending, ...list]);
    setPending([]);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [pending]);

  useEffect(() => onTabReselect('index', () => (pending.length ? showPending() : listRef.current?.scrollToOffset({ offset: 0, animated: true }))), [pending, showPending]);

  // Remember the newest post that has been on screen, a few seconds after scrolling stops
  const markerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: Status }[] }) => {
    const top = viewableItems[0]?.item;
    if (!top || !syncingRef.current || !clientRef.current) return;
    if (savedMarker.current && compareIds(top.id, savedMarker.current) <= 0) return;
    if (markerTimer.current) clearTimeout(markerTimer.current);
    markerTimer.current = setTimeout(() => {
      savedMarker.current = top.id;
      clientRef.current?.setHomeMarker(top.id).catch(() => {});
    }, 3000);
  }).current;
  const syncingRef = useRef(syncing);
  syncingRef.current = syncing;
  const clientRef = useRef(client);
  clientRef.current = client;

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
        <Text style={[styles.title, { color: colors.text, flex: 1 }]}>{t(FEEDS.find((f) => f.key === feed)?.label ?? '')}</Text>
        <ServerRings stats={stats} colors={colors} />
      </View>

      {pending.length > 0 && (
        <Pressable onPress={showPending} style={[styles.pill, { backgroundColor: colors.accent }]}>
          <Text style={[styles.pillText, { color: colors.onAccent }]}>↑ {t('新しい投稿 {n}件', { n: pending.length })}</Text>
        </Pressable>
      )}

      <View style={{ flex: 1 }}>
        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
        ) : (
          <FlatList
            ListHeaderComponent={feed === 'home' ? <Announcements client={client} colors={colors} /> : undefined}
            ref={listRef}
            data={settings.showBoosts ? statuses : statuses.filter((s) => !s.reblog)}
            keyExtractor={(s) => s.id}
            renderItem={({ item }) => <StatusCard status={item} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />}
            onScroll={(e) => (atTop.current = e.nativeEvent.contentOffset.y < 40)}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60, minimumViewTime: 800 }}
            scrollEventThrottle={100}
            onEndReached={loadMore}
            onEndReachedThreshold={0.6}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.accent} />}
            ListEmptyComponent={<Text style={[styles.empty, { color: colors.muted }]}>{t('まだ投稿がありません')}</Text>}
            ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 20 }} color={colors.accent} /> : <View style={{ height: 90 }} />}
          />
        )}
        <ComposeButton />
      </View>

      <View style={[styles.feeds, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
        {FEEDS.map((f) => {
          const on = f.key === feed;
          return (
            <Pressable key={f.key} onPress={() => (select(), setFeed(f.key))} accessibilityState={{ selected: on }} style={[styles.feed, on && { backgroundColor: colors.raised }]}>
              <Text style={[styles.feedText, { color: on ? colors.accentText : colors.muted, fontWeight: on ? '700' : '600' }]}>{t(f.label)}</Text>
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
  pill: { position: 'absolute', zIndex: 2, alignSelf: 'center', top: 110, height: 34, paddingHorizontal: 16, borderRadius: 17, justifyContent: 'center' },
  pillText: { fontSize: 13, fontWeight: '600' },
  empty: { textAlign: 'center', marginTop: 40 },
  feeds: { flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingVertical: 5, borderTopWidth: StyleSheet.hairlineWidth },
  feed: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  feedText: { fontSize: 13 },
});
