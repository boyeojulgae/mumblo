import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountMenu } from '@/components/AccountMenu';
import { ComposeButton } from '@/components/ComposeButton';
import { showMedia } from '@/components/MediaViewer';
import { EmojiText, RichText } from '@/components/RichText';
import { lang, t } from '@/lib/i18n';
import { ReactionPicker } from '@/components/ReactionPicker';
import { StatusCard } from '@/components/StatusCard';
import { tap } from '@/lib/haptics';
import { Client, type Account, type MediaAttachment, type Relationship, type Status } from '@/lib/mastodon';
import { useServerInfo } from '@/lib/server';
import { useStore } from '@/lib/store';
import { patchStatus, useStatusActions } from '@/lib/useStatusActions';

type Kind = 'posts' | 'replies' | 'media';
const KINDS: { key: Kind; label: string }[] = [
  { key: 'posts', label: '投稿' },
  { key: 'replies', label: '返信も表示' },
  { key: 'media', label: 'メディア' },
];

const count = (n?: number) => (n == null ? '–' : n >= 10000 ? (lang() === 'en' ? `${(n / 1000).toFixed(1)}K` : `${(n / 10000).toFixed(1)}万`) : n.toLocaleString());

// A user's profile, opened by tapping an avatar

// The avatar or header shown in the image viewer (the full, possibly animated, picture)
const picture = (id: string, url: string, preview: string): MediaAttachment => ({ id, type: 'image', url, preview_url: preview, description: null });
export default function Profile() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  const { colors, current } = store;
  // The simulator check has no account, so it reads a public profile without one
  const client = useMemo(() => store.client ?? (process.env.EXPO_PUBLIC_UI_TEST ? new Client('mastodon.social', '') : null), [store.client]);
  const server = useServerInfo(client);
  const [account, setAccount] = useState<Account | null>(null);
  const [rel, setRel] = useState<Relationship | null>(null);
  const [kind, setKind] = useState<Kind>('posts');
  const [statuses, setStatuses] = useState<Status[] | null>(null);
  const [picking, setPicking] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const isMe = current?.id === id;
  const [pinned, setPinned] = useState<Status[]>([]);
  const update = useCallback((sid: string, fn: (s: Status) => Status) => {
    setStatuses((list) => list?.map((s) => patchStatus(s, sid, fn)) ?? null);
    setPinned((list) => list.map((s) => patchStatus(s, sid, fn)));
  }, []);
  const actions = useStatusActions(client, update);

  useEffect(() => {
    if (process.env.EXPO_PUBLIC_UI_TEST === 'profile-menu' && account) setTimeout(() => setMenu(true), 800);
  }, [account]);

  const params = (k: Kind) => ({ exclude_replies: k === 'posts', only_media: k === 'media' });

  useEffect(() => {
    if (!client || !id) return;
    client.account(id).then(setAccount).catch(() => {});
    if (!isMe) client.relationship(id).then(setRel).catch(() => {});
  }, [client, id, isMe]);

  useEffect(() => {
    if (!client || !id) return;
    setStatuses(null);
    client.accountStatuses(id, params(kind)).then(setStatuses).catch(() => setStatuses([]));
    // Pinned posts go first on the posts tab
    if (kind === 'posts') client.pinnedStatuses(id).then((p) => setPinned(p.map((x) => ({ ...x, pinned: true })))).catch(() => setPinned([]));
    else setPinned([]);
  }, [client, id, kind]);

  const loadMore = async () => {
    if (!client || !statuses?.length) return;
    const older = await client.accountStatuses(id, { ...params(kind), max_id: statuses[statuses.length - 1].id });
    setStatuses((list) => [...(list ?? []), ...older.filter((o) => !list?.some((s) => s.id === o.id))]);
  };

  const toggleFollow = async (confirmed = false): Promise<void> => {
    if (!client || !rel || busy) return;
    // Unfollowing asks first, like blocking
    if ((rel.following || rel.requested) && !confirmed) {
      const name = account?.display_name || account?.username || '';
      return Alert.alert(rel.following ? t('{name} さんのフォローを外しますか？', { name }) : t('フォローのリクエストを取り消しますか？'), undefined, [
        { text: t('キャンセル'), style: 'cancel' },
        { text: rel.following ? t('フォローを外す') : t('取り消す'), style: 'destructive', onPress: () => toggleFollow(true) },
      ]);
    }
    tap();
    setBusy(true);
    try {
      setRel(rel.following || rel.requested ? await client.unfollow(id) : await client.follow(id));
      setAccount(await client.account(id));
    } catch {}
    setBusy(false);
  };

  const followLabel = rel?.following ? t('フォロー中') : rel?.requested ? t('リクエスト済み') : rel?.followed_by ? t('フォローバック') : t('フォロー');
  const filled = !(rel?.following || rel?.requested);

  const header = account ? (
    <View>
      {account.header_static && !account.header_static.includes('missing') ? (
        <Pressable onPress={() => showMedia([picture('header', account.header || account.header_static!, account.header_static!)], 0)} accessibilityRole="imagebutton" accessibilityLabel={t('ヘッダー画像を拡大')}>
          <Image source={account.header_static} style={styles.banner} contentFit="cover" />
        </Pressable>
      ) : (
        <View style={[styles.banner, { backgroundColor: colors.accentSoft }]} />
      )}
      <View style={styles.info}>
        <View style={styles.topRow}>
          <Pressable onPress={() => showMedia([picture('avatar', account.avatar || account.avatar_static, account.avatar_static)], 0)} accessibilityRole="imagebutton" accessibilityLabel={t('アイコンを拡大')}>
            <Image source={account.avatar_static} style={[styles.avatar, { borderColor: colors.bg }]} />
          </Pressable>
          {isMe ? (
            <Pressable onPress={() => router.push('/me/edit-profile')} style={[styles.btn, { borderColor: colors.line }]}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{t('プロフィールを編集')}</Text>
            </Pressable>
          ) : rel ? (
            <Pressable onPress={() => toggleFollow()} disabled={busy} style={[styles.btn, filled ? { backgroundColor: colors.accent, borderColor: colors.accent } : { borderColor: colors.line }]}>
              <Text style={{ color: filled ? '#fff' : colors.text, fontWeight: '700' }}>{followLabel}</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[styles.name, { color: colors.text }]}>
          {account.display_name || account.username}
          {account.locked ? ' 🔒' : ''}
          {account.bot ? ' 🤖' : ''}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 14 }}>
          @{account.acct}
          {rel?.followed_by && !isMe ? t('  ·  フォローされています') : ''}
          {rel?.muting ? t('  ·  ミュート中') : ''}
          {rel?.blocking ? t('  ·  ブロック中') : ''}
        </Text>
        {!!account.note && <RichText html={account.note} emojis={account.emojis} linkColor={colors.accentText} style={[styles.note, { color: colors.text }]} />}
        {account.fields?.map((f) => (
          <View key={f.name} style={[styles.field, { borderColor: colors.line }]}>
            <Text style={{ color: colors.muted, fontSize: 13, width: 96 }} numberOfLines={1}>
              {f.name}
            </Text>
            <View style={{ flex: 1, flexDirection: 'row' }}>
              {f.verified_at ? <Text style={{ color: colors.accentText, fontSize: 13 }}>✓ </Text> : null}
              <RichText html={f.value} emojis={account.emojis} linkColor={colors.accentText} style={{ color: colors.text, fontSize: 13, flex: 1 }} numberOfLines={2} emojiSize={15} />
            </View>
          </View>
        ))}
        <View style={styles.counts}>
          <Text style={{ color: colors.muted }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{count(account.statuses_count)}</Text> {t('投稿')}
          </Text>
          <Text style={{ color: colors.muted }} onPress={() => (tap(), router.push({ pathname: '/people', params: { kind: 'following', id } }))} accessibilityRole="button">
            <Text style={{ color: colors.text, fontWeight: '700' }}>{count(account.following_count)}</Text> {t('フォロー#count')}
          </Text>
          <Text style={{ color: colors.muted }} onPress={() => (tap(), router.push({ pathname: '/people', params: { kind: 'followers', id } }))} accessibilityRole="button">
            <Text style={{ color: colors.text, fontWeight: '700' }}>{count(account.followers_count)}</Text> {t('フォロワー')}
          </Text>
        </View>
      </View>
      <View style={[styles.kinds, { borderBottomColor: colors.line }]}>
        {KINDS.map((k) => (
          <Pressable key={k.key} onPress={() => setKind(k.key)} style={[styles.kind, kind === k.key && { borderBottomColor: colors.accent }]}>
            <Text style={{ color: kind === k.key ? colors.text : colors.muted, fontWeight: kind === k.key ? '700' : '500' }}>{t(k.label)}</Text>
          </Pressable>
        ))}
      </View>
      {pinned.map((p) => (
        <StatusCard key={`pin-${p.id}`} status={p} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />
      ))}
      {!statuses && <ActivityIndicator style={{ marginTop: 30 }} color={colors.accent} />}
    </View>
  ) : undefined;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 70 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('‹ 戻る')}</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
          {account ? account.display_name || account.username : ''}
        </Text>
        <Pressable onPress={() => account && setMenu(true)} hitSlop={10} style={{ width: 70, alignItems: 'flex-end' }} accessibilityLabel={t('その他の操作')} testID="profile-menu">
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700', lineHeight: 24 }}>⋯</Text>
        </Pressable>
      </View>
      {!account ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={statuses ?? []}
          keyExtractor={(s) => s.id}
          ListHeaderComponent={header}
          renderItem={({ item }) => <StatusCard status={item} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListEmptyComponent={statuses ? <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 30 }}>{t('まだ投稿がありません')}</Text> : undefined}
          contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        />
      )}
      {account && <ComposeButton mention={isMe ? undefined : account.acct} bottom={insets.bottom + 14} />}
      {account && client && (
        <AccountMenu visible={menu} onClose={() => setMenu(false)} account={account} rel={rel} setRel={setRel} client={client} isMe={isMe} colors={colors} />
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
  banner: { height: 130, width: '100%' },
  info: { paddingHorizontal: 16, paddingBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -36 },
  avatar: { width: 80, height: 80, borderRadius: 20, borderWidth: 3 },
  btn: { paddingHorizontal: 18, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: '800', marginTop: 10 },
  note: { fontSize: 15, lineHeight: 21, marginTop: 10 },
  field: { flexDirection: 'row', gap: 8, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 6 },
  counts: { flexDirection: 'row', gap: 16, marginTop: 12 },
  kinds: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  kind: { flex: 1, alignItems: 'center', paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent' },
});
