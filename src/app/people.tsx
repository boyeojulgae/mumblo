import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmojiText } from '@/components/RichText';
import { ScreenHeader } from '@/components/ScreenHeader';
import { openProfile } from '@/lib/nav';
import { success, tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { Account, Client, Page } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

type Kind = 'followers' | 'following' | 'favourited' | 'reblogged' | 'requests';

const TITLES: Record<Kind, string> = {
  followers: 'フォロワー',
  following: 'フォロー中',
  favourited: 'お気に入りした人',
  reblogged: 'ブーストした人',
  requests: 'フォローリクエスト',
};
const EMPTY: Record<Kind, string> = {
  followers: 'まだフォロワーはいません。',
  following: 'まだだれもフォローしていません。',
  favourited: 'まだだれもお気に入りしていません。',
  reblogged: 'まだだれもブーストしていません。',
  requests: 'フォローリクエストはありません。',
};

function loader(client: Client, kind: Kind, id: string) {
  return (next: string | null): Promise<Page<Account>> => {
    switch (kind) {
      case 'followers':
        return client.followers(id, next);
      case 'following':
        return client.following(id, next);
      case 'favourited':
        return client.favouritedBy(id, next);
      case 'reblogged':
        return client.rebloggedBy(id, next);
      case 'requests':
        return client.followRequests(next);
    }
  };
}

// A list of accounts: followers, following, who favourited or boosted a post, follow requests
export default function People() {
  const { kind = 'followers', id = '' } = useLocalSearchParams<{ kind: Kind; id: string }>();
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [people, setPeople] = useState<Account[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const busy = useRef(false);

  const load = useCallback(() => (client ? loader(client, kind, id) : null), [client, kind, id]);

  useEffect(() => {
    const l = load();
    if (!l) return;
    l(null)
      .then((p) => {
        setPeople(p.items);
        setNext(p.next);
      })
      .catch(() => setPeople([]));
  }, [load]);

  const more = async () => {
    const l = load();
    if (!l || !next || busy.current) return;
    busy.current = true;
    try {
      const p = await l(next);
      setPeople((list) => [...(list ?? []), ...p.items.filter((a) => !list?.some((b) => b.id === a.id))]);
      setNext(p.next);
    } catch {
    } finally {
      busy.current = false;
    }
  };

  const answer = async (a: Account, accept: boolean) => {
    tap();
    try {
      await client!.answerFollowRequest(a.id, accept);
      success();
      setPeople((list) => list?.filter((x) => x.id !== a.id) ?? null);
    } catch (e) {
      Alert.alert(t('うまくいきませんでした'), e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader title={t(TITLES[kind] ?? '')} />
      {!people ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={people}
          keyExtractor={(a) => a.id}
          onEndReached={more}
          onEndReachedThreshold={0.6}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: 'center', marginTop: 32 }}>{t(EMPTY[kind] ?? '')}</Text>}
          renderItem={({ item: a }) => (
            <View style={[styles.row, { borderBottomColor: colors.line }]}>
              <Pressable onPress={() => openProfile(a.id)} style={styles.who} accessibilityRole="button">
                <Image source={a.avatar_static} style={styles.avatar} />
                <View style={{ flex: 1 }}>
                  <EmojiText text={a.display_name || a.username} emojis={a.emojis} size={15} style={{ color: colors.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1} />
                  <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
                    @{a.acct}
                    {a.locked ? ' 🔒' : ''}
                    {a.bot ? ' 🤖' : ''}
                  </Text>
                </View>
              </Pressable>
              {kind === 'requests' && (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable onPress={() => answer(a, false)} style={[styles.btn, { borderColor: colors.line }]} accessibilityLabel={t('拒否')}>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{t('拒否')}</Text>
                  </Pressable>
                  <Pressable onPress={() => answer(a, true)} style={[styles.btn, { backgroundColor: colors.accent, borderColor: colors.accent }]} accessibilityLabel={t('承認')}>
                    <Text style={{ color: colors.onAccent, fontSize: 13, fontWeight: '700' }}>{t('承認')}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 42, height: 42, borderRadius: 12 },
  btn: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
});
