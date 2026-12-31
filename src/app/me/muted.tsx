import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmojiText } from '@/components/RichText';
import { ScreenHeader } from '@/components/ScreenHeader';
import { openProfile } from '@/components/StatusCard';
import { select, success } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { Account } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

type Tab = 'mutes' | 'blocks' | 'domains';
type Row = { kind: 'account'; account: Account } | { kind: 'domain'; domain: string };

// Accounts you muted or blocked, and servers you blocked; undo any of them here
export default function Muted() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [tab, setTab] = useState<Tab>('mutes');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [next, setNext] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (cursor: string | null) => {
      if (!client) return { items: [] as Row[], next: null };
      if (tab === 'domains') {
        const p = await client.domainBlocks(cursor);
        return { items: p.items.map((domain): Row => ({ kind: 'domain', domain })), next: p.next };
      }
      const p = tab === 'mutes' ? await client.mutes(cursor) : await client.blocks(cursor);
      return { items: p.items.map((account): Row => ({ kind: 'account', account })), next: p.next };
    },
    [client, tab],
  );

  useEffect(() => {
    setRows(null);
    fetchPage(null)
      .then((p) => {
        setRows(p.items);
        setNext(p.next);
      })
      .catch(() => setRows([]));
  }, [fetchPage]);

  const more = async () => {
    if (!next) return;
    const p = await fetchPage(next).catch(() => null);
    if (!p) return;
    setRows((r) => [...(r ?? []), ...p.items]);
    setNext(p.next);
  };

  const undo = (r: Row) => {
    const name = r.kind === 'domain' ? r.domain : `@${r.account.acct}`;
    const label = tab === 'mutes' ? t('ミュートを解除') : t('ブロックを解除');
    Alert.alert(t('{name} の{what}しますか？', { name, what: label }), undefined, [
      { text: t('キャンセル'), style: 'cancel' },
      {
        text: label,
        onPress: async () => {
          try {
            if (r.kind === 'domain') await client!.blockDomain(r.domain, false);
            else if (tab === 'mutes') await client!.mute(r.account.id, false);
            else await client!.block(r.account.id, false);
            success();
            setRows((x) => x?.filter((y) => y !== r) ?? null);
          } catch (e) {
            Alert.alert(t('うまくいきませんでした'), e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  const TABS: [Tab, string][] = [
    ['mutes', t('ミュート')],
    ['blocks', t('ブロック')],
    ['domains', t('サーバー')],
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader title={t('ミュートとブロック')} />
      <View style={[styles.tabs, { backgroundColor: colors.surface }]}>
        {TABS.map(([k, label]) => (
          <Pressable key={k} onPress={() => (select(), setTab(k))} style={[styles.tab, tab === k && { backgroundColor: colors.raised }]} accessibilityState={{ selected: tab === k }}>
            <Text style={{ color: tab === k ? colors.accentText : colors.muted, fontWeight: tab === k ? '700' : '600', fontSize: 13 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {!rows ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => (r.kind === 'domain' ? r.domain : r.account.id)}
          onEndReached={more}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: 'center', marginTop: 32 }}>{tab === 'mutes' ? t('ミュートしているアカウントはありません。') : tab === 'blocks' ? t('ブロックしているアカウントはありません。') : t('ブロックしているサーバーはありません。')}</Text>}
          renderItem={({ item: r }) => (
            <View style={[styles.row, { borderBottomColor: colors.line }]}>
              {r.kind === 'account' ? (
                <Pressable onPress={() => openProfile(r.account.id)} style={styles.who}>
                  <Image source={r.account.avatar_static} style={styles.avatar} />
                  <View style={{ flex: 1 }}>
                    <EmojiText text={r.account.display_name || r.account.username} emojis={r.account.emojis} size={15} style={{ color: colors.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1} />
                    <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
                      @{r.account.acct}
                    </Text>
                  </View>
                </Pressable>
              ) : (
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', flex: 1 }}>{r.domain}</Text>
              )}
              <Pressable onPress={() => undo(r)} style={[styles.btn, { borderColor: colors.line }]}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{t('解除')}</Text>
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 4, margin: 12, padding: 4, borderRadius: 12 },
  tab: { flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 11 },
  btn: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
});
