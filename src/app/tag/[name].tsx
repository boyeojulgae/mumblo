import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReactionPicker } from '@/components/ReactionPicker';
import { StatusCard } from '@/components/StatusCard';
import type { Status } from '@/lib/mastodon';
import { useServerInfo } from '@/lib/server';
import { useStore } from '@/lib/store';
import { patchStatus, useStatusActions } from '@/lib/useStatusActions';
import { select } from '@/lib/haptics';
import { t } from '@/lib/i18n';

// Posts with one hashtag, opened from Search
export default function TagTimeline() {
  const insets = useSafeAreaInsets();
  const { name } = useLocalSearchParams<{ name: string }>();
  const { client, colors } = useStore();
  const server = useServerInfo(client);
  const [statuses, setStatuses] = useState<Status[] | null>(null);
  const [picking, setPicking] = useState<Status | null>(null);
  const update = useCallback((id: string, fn: (s: Status) => Status) => setStatuses((list) => list?.map((s) => patchStatus(s, id, fn)) ?? null), []);
  const actions = useStatusActions(client, update);

  const [following, setFollowing] = useState<boolean | null>(null);

  useEffect(() => {
    if (client && name) client.tagTimeline(name).then(setStatuses).catch(() => setStatuses([]));
    if (client && name) client.tag(name).then((x) => setFollowing(!!x.following)).catch(() => setFollowing(null));
  }, [client, name]);

  // Following a hashtag brings its posts into the home timeline
  const toggleFollow = async () => {
    if (!client || following === null) return;
    select();
    const on = !following;
    setFollowing(on);
    try {
      await client.followTag(name, on);
    } catch (e) {
      setFollowing(!on);
      Alert.alert(t('うまくいきませんでした'), e instanceof Error ? e.message : String(e));
    }
  };

  const loadMore = async () => {
    if (!client || !statuses?.length) return;
    const older = await client.tagTimeline(name, { max_id: statuses[statuses.length - 1].id });
    setStatuses((list) => [...(list ?? []), ...older.filter((o) => !list?.some((s) => s.id === o.id))]);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 70 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('‹ 戻る')}</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
          #{name}
        </Text>
        <View style={{ width: 70, alignItems: 'flex-end' }}>
          {following !== null && (
            <Pressable onPress={toggleFollow} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: following }} style={[styles.follow, following ? { borderColor: colors.line } : { backgroundColor: colors.accent, borderColor: colors.accent }]}>
              <Text style={{ color: following ? colors.text : colors.onAccent, fontSize: 12, fontWeight: '700' }}>{following ? t('フォロー中') : t('フォロー')}</Text>
            </Pressable>
          )}
        </View>
      </View>
      {!statuses ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={statuses}
          keyExtractor={(s) => s.id}
          renderItem={({ item }) => <StatusCard status={item} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: 'center', marginTop: 40 }}>{t('まだ投稿がありません')}</Text>}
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
  follow: { height: 28, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52, borderBottomWidth: StyleSheet.hairlineWidth },
});
