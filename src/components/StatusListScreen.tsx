// A screen that is just a list of posts: bookmarks, favourites, a list's timeline.
// load(cursor) returns one page and the cursor for the next (null at the end).

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReactionPicker } from '@/components/ReactionPicker';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusCard } from '@/components/StatusCard';
import { t } from '@/lib/i18n';
import type { Status } from '@/lib/mastodon';
import { useServerInfo } from '@/lib/server';
import { useStore } from '@/lib/store';
import { patchStatus, useStatusActions } from '@/lib/useStatusActions';

export type Loader<C> = (cursor: C | null) => Promise<{ items: Status[]; next: C | null }>;

export function StatusListScreen<C>({ title, load, empty, right, header }: { title: string; load: Loader<C>; empty: string; right?: ReactNode; header?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const server = useServerInfo(client);
  const [statuses, setStatuses] = useState<Status[] | null>(null);
  const [next, setNext] = useState<C | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [picking, setPicking] = useState<Status | null>(null);
  const loadingMore = useRef(false);
  const update = useCallback((id: string, fn: (s: Status) => Status) => setStatuses((list) => list?.map((s) => patchStatus(s, id, fn)) ?? null), []);
  const actions = useStatusActions(client, update);

  const first = useCallback(async () => {
    try {
      const page = await load(null);
      setStatuses(page.items);
      setNext(page.next);
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
      setStatuses((s) => s ?? []);
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    first();
  }, [first]);

  const more = async () => {
    if (!next || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const page = await load(next);
      setStatuses((list) => [...(list ?? []), ...page.items.filter((o) => !list?.some((s) => s.id === o.id))]);
      setNext(page.next);
    } catch {
      // try again on the next scroll
    } finally {
      loadingMore.current = false;
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader title={title} right={right} />
      {!statuses ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={statuses}
          keyExtractor={(s) => s.id}
          ListHeaderComponent={header ? <>{header}</> : undefined}
          renderItem={({ item }) => <StatusCard status={item} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />}
          onEndReached={more}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), first())} tintColor={colors.accent} />}
          ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: 'center', marginTop: 40, paddingHorizontal: 24, lineHeight: 20 }}>{failed ? t('読み込めませんでした: {e}', { e: failed }) : empty}</Text>}
          ListFooterComponent={<View style={{ height: insets.bottom + 40 }} />}
        />
      )}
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

const styles = StyleSheet.create({ root: { flex: 1 } });
