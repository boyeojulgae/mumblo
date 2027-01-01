import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/Logo';
import { ReactionPicker } from '@/components/ReactionPicker';
import { StatusCard } from '@/components/StatusCard';
import { openProfile } from '@/lib/nav';
import { select } from '@/lib/haptics';
import type { Account, SearchResults, Status, Tag, TrendLink } from '@/lib/mastodon';
import { useServerInfo } from '@/lib/server';
import { useStore } from '@/lib/store';
import { patchStatus, useStatusActions } from '@/lib/useStatusActions';
import { t } from '@/lib/i18n';

type Kind = 'all' | 'statuses' | 'accounts' | 'hashtags';
const KINDS: [Kind, string][] = [
  ['all', 'すべて'],
  ['statuses', '投稿'],
  ['accounts', 'アカウント'],
  ['hashtags', 'ハッシュタグ'],
];

type Row = { key: string; account?: Account; tag?: Tag; status?: Status; link?: TrendLink; heading?: string };
type Trends = { tags: Tag[]; links: TrendLink[]; statuses: Status[] };

export default function Search() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const server = useServerInfo(client);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<Status | null>(null);

  // What's being talked about on this server, shown before searching
  const [trends, setTrends] = useState<Trends | null>(null);
  useEffect(() => {
    if (!client) return;
    setTrends(null);
    Promise.all([client.trendingTags().catch(() => []), client.trendingLinks().catch(() => []), client.trendingStatuses().catch(() => [])]).then(([tags, links, statuses]) => setTrends({ tags, links, statuses }));
  }, [client]);

  const update = useCallback((id: string, fn: (s: Status) => Status) => {
    setResults((r) => (r ? { ...r, statuses: r.statuses.map((s) => patchStatus(s, id, fn)) } : r));
    setTrends((tr) => (tr ? { ...tr, statuses: tr.statuses.map((s) => patchStatus(s, id, fn)) } : tr));
  }, []);
  const actions = useStatusActions(client, update);

  const run = async (k: Kind = kind) => {
    if (!client || !q.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setResults(await client.search(q.trim(), k === 'all' ? undefined : k));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const rows: Row[] = [];
  if (results) {
    const add = (heading: string, items: Row[]) => {
      if (items.length === 0) return;
      if (kind === 'all') rows.push({ key: `h-${heading}`, heading });
      rows.push(...(kind === 'all' ? items.slice(0, heading === t('投稿') ? 20 : 5) : items));
    };
    add(t('アカウント'), results.accounts.map((a) => ({ key: `a-${a.id}`, account: a })));
    add(t('ハッシュタグ'), results.hashtags.map((h) => ({ key: `t-${h.name}`, tag: h })));
    add(t('投稿'), results.statuses.map((s) => ({ key: `s-${s.id}`, status: s })));
  }

  const trendRows: Row[] = [];
  if (trends) {
    if (trends.tags.length) trendRows.push({ key: 'h-tags', heading: t('話題のハッシュタグ') }, ...trends.tags.slice(0, 6).map((tag) => ({ key: `tt-${tag.name}`, tag })));
    if (trends.links.length) trendRows.push({ key: 'h-links', heading: t('話題のニュース') }, ...trends.links.slice(0, 5).map((link) => ({ key: `tl-${link.url}`, link })));
    if (trends.statuses.length) trendRows.push({ key: 'h-statuses', heading: t('話題の投稿') }, ...trends.statuses.map((status) => ({ key: `ts-${status.id}`, status })));
  }

  const renderItem = ({ item }: { item: Row }) => {
    if (item.link) {
      const l = item.link;
      return (
        <Pressable onPress={() => WebBrowser.openBrowserAsync(l.url)} style={[styles.row, { borderBottomColor: colors.line, alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
              {l.provider_name}
            </Text>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15, lineHeight: 20 }} numberOfLines={3}>
              {l.title}
            </Text>
          </View>
          {l.image ? <Image source={l.image} style={styles.linkImage} contentFit="cover" /> : null}
        </Pressable>
      );
    }
    if (item.heading) return <Text style={[styles.heading, { color: colors.muted }]}>{item.heading}</Text>;
    if (item.account) {
      const a = item.account;
      return (
        <Pressable onPress={() => openProfile(a.id)} style={[styles.row, { borderBottomColor: colors.line }]}>
          <Image source={a.avatar_static} style={styles.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
              {a.display_name || a.username}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
              @{a.acct}
            </Text>
          </View>
        </Pressable>
      );
    }
    if (item.tag) {
      const tag = item.tag;
      const uses = tag.history?.slice(0, 7).reduce((n, h) => n + Number(h.uses), 0);
      return (
        <Pressable onPress={() => router.push({ pathname: '/tag/[name]', params: { name: tag.name } })} style={[styles.row, { borderBottomColor: colors.line }]}>
          <View style={[styles.tagIcon, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.accentText, fontSize: 18, fontWeight: '700' }}>#</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>#{tag.name}</Text>
            {uses !== undefined && <Text style={{ color: colors.muted, fontSize: 12 }}>{t('この1週間で {n} 件', { n: uses })}</Text>}
          </View>
        </Pressable>
      );
    }
    if (item.status) return <StatusCard status={item.status} colors={colors} onFavourite={actions.favourite} onBoost={actions.boost} onBookmark={actions.bookmark} onLongPress={setPicking} />;
    return null;
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top + 10 }]}>
      <Text style={[styles.title, { color: colors.text }]}>{t('検索')}</Text>
      <TextInput
        value={q}
        onChangeText={(v) => {
          setQ(v);
          if (!v.trim()) {
            setResults(null);
            setError(null);
          }
        }}
        onSubmitEditing={() => run()}
        returnKeyType="search"
        placeholder={t('キーワード、@アカウント、#ハッシュタグ')}
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        accessibilityLabel={t('検索する言葉')}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface }]}
      />
      <View style={styles.kinds}>
        {KINDS.map(([k, label]) => (
          <Pressable
            key={k}
            onPress={() => {
              select();
              setKind(k);
              if (results) run(k);
            }}
            accessibilityState={{ selected: k === kind }}
            style={[styles.kind, { backgroundColor: k === kind ? colors.accent : colors.surface }]}
          >
            <Text style={{ color: k === kind ? colors.onAccent : colors.text, fontSize: 13, fontWeight: '600' }}>{t(label)}</Text>
          </Pressable>
        ))}
      </View>

      {busy ? (
        <ActivityIndicator style={{ marginTop: 30 }} color={colors.accent} />
      ) : error ? (
        <Text style={[styles.note, { color: colors.warn }]}>{error}</Text>
      ) : results ? (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: 40 }}
          ListEmptyComponent={<Text style={[styles.note, { color: colors.muted }]}>{t('見つかりませんでした')}</Text>}
          ListFooterComponent={
            results.statuses.length === 0 && (kind === 'all' || kind === 'statuses') ? (
              <Text style={[styles.note, { color: colors.muted }]}>
                {server?.boyeodon ? t('Boyeodon では、自分の投稿の中身を検索できます。') : t('このサーバーでは、投稿の中身の検索が使えないことがあります(Elasticsearch が必要です)。')}
              </Text>
            ) : undefined
          }
        />
      ) : trendRows.length > 0 ? (
        <FlatList data={trendRows} keyExtractor={(r) => r.key} renderItem={renderItem} keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 40 }} />
      ) : !trends ? (
        <ActivityIndicator style={{ marginTop: 30 }} color={colors.accent} />
      ) : (
        <View style={styles.center}>
          <Logo size={84} dim />
          <Text style={[styles.note, { color: colors.muted }]}>{t('アカウント、ハッシュタグ、投稿を探せます')}</Text>
        </View>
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
  title: { fontSize: 28, fontWeight: '700', marginHorizontal: 20 },
  input: { marginHorizontal: 16, marginTop: 10, height: 44, borderRadius: 12, paddingHorizontal: 14, fontSize: 15 },
  kinds: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingVertical: 10 },
  kind: { height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center' },
  heading: { fontSize: 12, fontWeight: '700', marginHorizontal: 20, marginTop: 14, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  linkImage: { width: 72, height: 72, borderRadius: 10 },
  avatar: { width: 44, height: 44, borderRadius: 12 },
  tagIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  note: { textAlign: 'center', marginTop: 24, marginHorizontal: 24, fontSize: 13, lineHeight: 20 },
});
