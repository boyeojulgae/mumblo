import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { success, tap } from '@/lib/haptics';
import type { Account, Client, Relationship } from '@/lib/mastodon';
import type { Palette } from '@/lib/theme';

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

function Icon({ kind, color }: { kind: 'share' | 'link' | 'block' | 'report'; color: string }) {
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
      Alert.alert('うまくいきませんでした', 'もう一度お試しください。');
    }
  };
  const confirm = (title: string, message: string, label: string, fn: () => Promise<unknown>) =>
    Alert.alert(title, message, [
      { text: 'キャンセル', style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => run(fn) },
    ]);

  // Close the sheet first, then act, so alerts and the share sheet are not hidden behind it
  const pick = (fn: () => void) => () => {
    tap();
    onClose();
    setTimeout(fn, 250);
  };

  type Item = { label: string; sub?: string; icon?: 'share' | 'link' | 'block' | 'report'; danger?: boolean; onPress: () => void };
  const groups: Item[][] = [
    [
      { label: '共有…', icon: 'share', onPress: () => Share.share({ url: account.url, message: account.url }) },
      { label: 'リンクをコピーする', icon: 'link', onPress: () => Clipboard.setStringAsync(account.url).then(() => success()) },
      { label: domain ? `${domain} で表示する` : 'Web で表示する', onPress: () => WebBrowser.openBrowserAsync(account.url) },
    ],
  ];
  if (!isMe) {
    groups.push([{ label: 'メッセージ', onPress: () => router.push({ pathname: '/compose', params: { replyAcct: account.acct, direct: '1' } }) }]);
    groups.push([
      {
        label: rel?.note ? '個人的なメモを編集する' : '個人的なメモを追加する',
        sub: 'あなただけが見られます',
        onPress: () =>
          Alert.prompt(
            '個人的なメモ',
            `${name} さんについてのメモ。あなただけが見られます。`,
            [
              { text: 'キャンセル', style: 'cancel' },
              { text: '保存', onPress: (v?: string) => run(async () => setRel(await client.setNote(account.id, v ?? ''))) },
            ],
            'plain-text',
            rel?.note ?? '',
          ),
      },
    ]);
    groups.push([
      {
        label: rel?.muting ? 'ミュートを解除する' : 'アカウントをミュートする',
        onPress: () =>
          rel?.muting
            ? run(async () => setRel(await client.mute(account.id, false)))
            : confirm(`${name} さんをミュートしますか？`, '投稿や通知が表示されなくなります。相手には知らされません。', 'ミュート', async () => setRel(await client.mute(account.id, true))),
      },
    ]);
    const danger: Item[] = [
      {
        label: rel?.blocking ? 'ブロックを解除する' : 'アカウントをブロックする',
        icon: 'block',
        danger: !rel?.blocking,
        onPress: () =>
          rel?.blocking
            ? run(async () => setRel(await client.block(account.id, false)))
            : confirm(`${name} さんをブロックしますか？`, 'お互いの投稿が見えなくなり、フォローも外れます。', 'ブロック', async () => setRel(await client.block(account.id, true))),
      },
      {
        label: 'アカウントを報告する',
        icon: 'report',
        danger: true,
        onPress: () =>
          Alert.prompt(
            `${name} さんを報告`,
            'サーバーの管理者に送られます。' + (domain ? `${domain} にも転送されます。` : '') + '理由を書いてください。',
            [
              { text: 'キャンセル', style: 'cancel' },
              { text: '報告する', style: 'destructive', onPress: (v?: string) => run(() => client.report(account.id, v ?? ''), '報告を送りました') },
            ],
            'plain-text',
          ),
      },
    ];
    if (domain)
      danger.push({
        label: rel?.domain_blocking ? `${domain} のブロックを解除する` : `${domain} をブロックする`,
        icon: 'block',
        danger: !rel?.domain_blocking,
        onPress: () =>
          rel?.domain_blocking
            ? run(async () => {
                await client.blockDomain(domain, false);
                setRel({ ...rel, domain_blocking: false });
              })
            : confirm(`${domain} をまるごとブロックしますか？`, 'このサーバーの人の投稿や通知がすべて表示されなくなり、そこのフォロワーも外れます。', 'ブロック', async () => {
                await client.blockDomain(domain, true);
                if (rel) setRel({ ...rel, domain_blocking: true });
              }),
      });
    groups.push(danger);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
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
