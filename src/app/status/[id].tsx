import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReactionPicker } from '@/components/ReactionPicker';
import { setOpenOnDetail, StatusCard } from '@/components/StatusCard';
import { t } from '@/lib/i18n';
import type { Status } from '@/lib/mastodon';
import { statusCache } from '@/lib/nav';
import { useServerInfo } from '@/lib/server';
import { useStore } from '@/lib/store';
import { patchStatus, useStatusActions } from '@/lib/useStatusActions';

type Row = { s: Status; main?: boolean };

// One post with the conversation around it
export default function StatusDetail() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, colors } = useStore();
  const server = useServerInfo(client);
  const [main, setMain] = useState<Status | null>(statusCache.get(id) ?? null);
  const [ancestors, setAncestors] = useState<Status[]>([]);
  const [descendants, setDescendants] = useState<Status[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [picking, setPicking] = useState<Status | null>(null);
  const listRef = useRef<FlatList<Row>>(null);

  const update = useCallback((sid: string, fn: (s: Status) => Status) => {
    setMain((m) => (m ? patchStatus(m, sid, fn) : m));
    setAncestors((l) => l.map((s) => patchStatus(s, sid, fn)));
    setDescendants((l) => l.map((s) => patchStatus(s, sid, fn)));
  }, []);
  const actions = useStatusActions(client, update);

  // Deleting this post from its own menu closes the screen
  useEffect(() => {
    setOpenOnDetail(id ?? null);
    return () => setOpenOnDetail(null);
  }, [id]);

  // Reload when coming back to this screen (after replying, say), so new replies show up
  const [visits, setVisits] = useState(0);
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else setVisits((v) => v + 1);
    }, []),
  );

  useEffect(() => {
    if (!client || !id) return;
    let alive = true;
    Promise.all([client.status(id), client.context(id)])
      .then(([s, ctx]) => {
        if (!alive) return;
        setMain(s);
        setAncestors(ctx.ancestors);
        setDescendants(ctx.descendants);
        // Keep the post itself in view when there are earlier replies above it
        if (ctx.ancestors.length && visits === 0) setTimeout(() => listRef.current?.scrollToIndex({ index: ctx.ancestors.length, animated: false, viewPosition: 0 }), 50);
      })
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [client, id, visits]);

  const rows: Row[] = main ? [...ancestors.map((s) => ({ s })), { s: main, main: true }, ...descendants.map((s) => ({ s }))] : [];

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 70 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>‹ {t('戻る')}</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{t('投稿#detail')}</Text>
        <View style={{ width: 70 }} />
      </View>
      {!main ? (
        failed ? (
          <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 40 }}>{t('この投稿は表示できません')}</Text>
        ) : (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
        )
      ) : (
        <FlatList
          ref={listRef}
          data={rows}
          keyExtractor={(r) => r.s.id}
          onScrollToIndexFailed={() => {}}
          renderItem={({ item }) => (
            <View style={item.main ? { backgroundColor: colors.surface } : undefined}>
              <StatusCard status={item.s} detail={item.main} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />
            </View>
          )}
          ListFooterComponent={loading ? <ActivityIndicator style={{ marginTop: 20 }} color={colors.accent} /> : <View style={{ height: insets.bottom + 200 }} />}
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

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52, borderBottomWidth: StyleSheet.hairlineWidth },
});
