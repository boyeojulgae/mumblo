import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useRef } from 'react';
import { Alert, Linking, Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { ExternalIcon } from '@/components/ExternalIcon';
import { showSheet } from '@/components/Sheet';
import { showPrompt } from '@/components/Prompt';
import { success, tap } from '@/lib/haptics';
import type { Account, Client, Relationship } from '@/lib/mastodon';
import type { Palette } from '@/lib/theme';
import { t } from '@/lib/i18n';

type Props = {
  visible: boolean;
  onClose: () => void;
  account: Account;
  rel: Relationship | null;
  setRel: (r: Relationship) => void;
  client: Client;
  isMe: boolean;
  colors: Palette;
};

const RED = '#e5484d';

// The account's server, or null when it lives on ours
export const remoteDomain = (a: Account) => (a.acct.includes('@') ? a.acct.split('@')[1] : null);

function Icon({ kind, color }: { kind: 'share' | 'link' | 'block' | 'report' | 'external'; color: string }) {
  if (kind === 'external') return <ExternalIcon color={color} size={20} />;
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      {kind === 'share' && (
        <>
          <Circle cx={18} cy={5} r={2.5} {...p} />
          <Circle cx={6} cy={12} r={2.5} {...p} />
          <Circle cx={18} cy={19} r={2.5} {...p} />
          <Line x1={8.2} y1={10.8} x2={15.8} y2={6.2} {...p} />
          <Line x1={8.2} y1={13.2} x2={15.8} y2={17.8} {...p} />
        </>
      )}
      {kind === 'link' && <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...p} />}
      {kind === 'block' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} />
          <Line x1={5.6} y1={18.4} x2={18.4} y2={5.6} {...p} />
        </>
      )}
      {kind === 'report' && <Path d="M12 3l9 4v5c0 5-4 8-9 9-5-1-9-4-9-9V7zM12 8v5M12 16.5v.5" {...p} />}
    </Svg>
  );
}

// The "⋯" menu on a profile, laid out like Mastodon's web menu
export function AccountMenu({ visible, onClose, account, rel, setRel, client, isMe, colors }: Props) {
  const insets = useSafeAreaInsets();
  const domain = remoteDomain(account);
  const name = account.display_name || account.username;

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn();
      success();
      if (done) Alert.alert(done);
    } catch {
      Alert.alert(t('うまくいきませんでした'), t('もう一度お試しください。'));
    }
  };
  const confirm = (title: string, message: string, label: string, fn: () => Promise<unknown>) =>
    Alert.alert(title, message, [
      { text: t('キャンセル'), style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => run(fn) },
    ]);

  // Close the sheet first, then act, so alerts and the share sheet are not hidden behind it
  const pending = useRef<(() => void) | null>(null);
  const runPending = () => {
    const fn = pending.current;
    pending.current = null;
    fn?.();
  };
  const pick = (fn: () => void) => () => {
    tap();
    pending.current = fn;
    onClose();
    // Android has no onDismiss
    if (Platform.OS !== 'ios') setTimeout(runPending, 300);
  };

  // Which of my lists this person is in; tap a list to put them in or take them out
  const listMenu = async () => {
    try {
      const [all, mine] = await Promise.all([client.lists(), client.accountLists(account.id)]);
      if (all.length === 0)
        return Alert.alert(t('リストがありません'), t('設定 → リスト から作れます。'), [
          { text: t('閉じる'), style: 'cancel' },
          { text: t('リストを作る'), onPress: () => router.push('/me/lists') },
        ]);
      const inList = new Set(mine.map((l) => l.id));
      showSheet({
        title: t('{v0} さんを入れるリスト', { v0: name }),
        items: all.map((l) => ({
          label: l.title,
          icon: inList.has(l.id) ? ('check' as const) : undefined,
          selected: inList.has(l.id),
          onPress: () => run(() => client.setInList(l.id, account.id, !inList.has(l.id)), inList.has(l.id) ? t('「{v0}」から外しました', { v0: l.title }) : t('「{v0}」に入れました', { v0: l.title })),
        })),
      });
    } catch {
      Alert.alert(t('うまくいきませんでした'), t('もう一度お試しください。'));
    }
  };

  type Item = { label: string; sub?: string; icon?: 'share' | 'link' | 'block' | 'report' | 'external'; danger?: boolean; onPress: () => void };
  const groups: Item[][] = [
    [
      { label: t('共有…'), icon: 'share', onPress: () => Share.share({ url: account.url, message: account.url }) },
      { label: t('リンクをコピーする'), icon: 'link', onPress: () => Clipboard.setStringAsync(account.url).then(() => success()) },
      { label: t('{v0} で表示する', { v0: domain ?? client.domain }), icon: 'external', onPress: () => Linking.openURL(account.url).catch(() => {}) },
    ],
  ];
  if (!isMe) {
    groups.push([
      { label: t('メッセージ'), onPress: () => router.push({ pathname: '/compose', params: { replyAcct: account.acct, direct: '1' } }) },
      { label: t('リストに追加・外す…'), sub: rel?.following ? undefined : t('フォローしている人だけ入れられます'), onPress: () => listMenu() },
    ]);
    groups.push([
      {
        label: rel?.note ? t('個人的なメモを編集する') : t('個人的なメモを追加する'),
        sub: t('あなただけが見られます'),
        onPress: () =>
          showPrompt({
            title: t('個人的なメモ'),
            message: t('{v0} さんについてのメモ。あなただけが見られます。', { v0: name }),
            value: rel?.note ?? '',
            multiline: true,
            onOk: (v) => run(async () => setRel(await client.setNote(account.id, v))),
          }),
      },
    ]);
    groups.push([
      {
        label: rel?.muting ? t('ミュートを解除する') : t('アカウントをミュートする'),
        onPress: () =>
          rel?.muting
            ? run(async () => setRel(await client.mute(account.id, false)))
            : confirm(t('{v0} さんをミュートしますか？', { v0: name }), t('投稿や通知が表示されなくなります。相手には知らされません。'), t('ミュート'), async () => setRel(await client.mute(account.id, true))),
      },
    ]);
    const danger: Item[] = [
      {
        label: rel?.blocking ? t('ブロックを解除する') : t('アカウントをブロックする'),
        icon: 'block',
        danger: !rel?.blocking,
        onPress: () =>
          rel?.blocking
            ? run(async () => setRel(await client.block(account.id, false)))
            : confirm(t('{v0} さんをブロックしますか？', { v0: name }), t('お互いの投稿が見えなくなり、フォローも外れます。'), t('ブロック'), async () => setRel(await client.block(account.id, true))),
      },
      {
        label: t('アカウントを報告する'),
        icon: 'report',
        danger: true,
        onPress: () =>
          showPrompt({
            title: t('{v0} さんを報告', { v0: name }),
            message: t('サーバーの管理者に送られます。') + (domain ? t('{v0} にも転送されます。', { v0: domain }) : '') + t('理由を書いてください。'),
            okLabel: t('報告する'),
            danger: true,
            multiline: true,
            onOk: (v) => run(() => client.report(account.id, v), t('報告を送りました')),
          }),
      },
    ];
    if (domain)
      danger.push({
        label: rel?.domain_blocking ? t('{v0} のブロックを解除する', { v0: domain }) : t('{v0} をブロックする', { v0: domain }),
        icon: 'block',
        danger: !rel?.domain_blocking,
        onPress: () =>
          rel?.domain_blocking
            ? run(async () => {
                await client.blockDomain(domain, false);
                setRel({ ...rel, domain_blocking: false });
              })
            : confirm(t('{v0} をまるごとブロックしますか？', { v0: domain }), t('このサーバーの人の投稿や通知がすべて表示されなくなり、そこのフォロワーも外れます。'), t('ブロック'), async () => {
                await client.blockDomain(domain, true);
                if (rel) setRel({ ...rel, domain_blocking: true });
              }),
      });
    groups.push(danger);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={runPending}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 8 }]} onPress={() => {}}>
          <View style={[styles.grabber, { backgroundColor: colors.line }]} />
          {groups.map((g, gi) => (
            <View key={gi} style={gi > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line } : undefined}>
              {g.map((it) => {
                const c = it.danger ? RED : colors.text;
                return (
                  <Pressable key={it.label} onPress={pick(it.onPress)} style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.chip }]}>
                    {it.icon ? <Icon kind={it.icon} color={c} /> : <View style={{ width: 20 }} />}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c, fontSize: 16 }}>{it.label}</Text>
                      {it.sub && <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{it.sub}</Text>}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: 8 },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 13 },
});
