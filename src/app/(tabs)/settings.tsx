import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { select } from '@/lib/haptics';
import { authenticate, biometricLabel } from '@/lib/lock';
import { playSound, SOUNDS } from '@/lib/sounds';
import { useServerInfo } from '@/lib/server';
import { useStore, type Settings } from '@/lib/store';
import { ACCENTS, type Palette } from '@/lib/theme';

const REPO = 'https://github.com/boyeojulgae/mumblo';

function Group({ title, children, colors, note }: { title: string; children: ReactNode; colors: Palette; note?: string }) {
  return (
    <View style={styles.group}>
      <Text style={[styles.groupTitle, { color: colors.muted }]}>{title}</Text>
      <View style={[styles.card, { backgroundColor: colors.raised }]}>{children}</View>
      {note && <Text style={[styles.note, { color: colors.muted }]}>{note}</Text>}
    </View>
  );
}

function Segment<T extends string>({ label, value, options, onChange, colors }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; colors: Palette }) {
  return (
    <View style={[styles.row, { borderBottomColor: colors.line }]}>
      <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
      <View style={[styles.segment, { backgroundColor: colors.surface }]}>
        {options.map(([v, text]) => (
          <Pressable key={v} onPress={() => (select(), onChange(v))} accessibilityState={{ selected: v === value }} style={[styles.segmentItem, v === value && { backgroundColor: colors.raised }]}>
            <Text style={{ fontSize: 12, fontWeight: v === value ? '700' : '500', color: v === value ? colors.accentText : colors.muted }}>{text}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Toggle({ label, hint, value, onChange, colors }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; colors: Palette }) {
  return (
    <View style={[styles.row, { borderBottomColor: colors.line }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
        {hint && <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{hint}</Text>}
      </View>
      <Switch value={value} onValueChange={(v) => (select(), onChange(v))} trackColor={{ true: colors.accent }} accessibilityLabel={label} />
    </View>
  );
}

function Link({ label, onPress, colors, value, danger }: { label: string; onPress: () => void; colors: Palette; value?: string; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { borderBottomColor: colors.line, backgroundColor: pressed ? colors.surface : 'transparent' }]}>
      <Text style={[styles.rowLabel, { color: danger ? colors.warn : colors.text }]}>{label}</Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{value ?? '›'}</Text>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, settings, updateSettings, current, client, setAccountColor, removeAccount } = useStore();
  const server = useServerInfo(client);
  const taps = useRef<number[]>([]);
  const [bioLabel, setBioLabel] = useState('Face ID');
  useEffect(() => {
    biometricLabel().then(setBioLabel);
  }, []);
  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => updateSettings({ [k]: v } as Partial<Settings>);
  const version = Constants.expoConfig?.version ?? '';

  // The hidden game: tap the version seven times
  const tapVersion = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now];
    if (taps.current.length >= 7) {
      taps.current = [];
      router.push('/game');
    }
  };

  const reportBug = () => {
    const body = `## 何が起きましたか？\n\n\n## 環境\n- Mumblo ${version}\n- サーバー: ${server?.version ?? '不明'}\n`;
    WebBrowser.openBrowserAsync(`${REPO}/issues/new?` + new URLSearchParams({ title: '[不具合] ', body }));
  };

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 40, paddingHorizontal: 16 }}>
      <Text style={[styles.title, { color: colors.text }]}>設定</Text>

      {current && (
        <Pressable onPress={() => router.push('/accounts')} style={[styles.account, { backgroundColor: colors.raised }]}>
          <Image source={current.avatar} style={styles.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{current.displayName}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>@{current.acct}</Text>
          </View>
          <Text style={{ color: colors.accentText, fontWeight: '600' }}>切り替え</Text>
        </Pressable>
      )}

      <Group title="操作" colors={colors}>
        <Segment label="投稿ボタンの位置" value={settings.composeSide} options={[['right', '右下'], ['left', '左下']]} onChange={set('composeSide')} colors={colors} />
        <Segment label="アカウントボタンの位置" value={settings.accountSide} options={[['right', '右端'], ['left', '左端']]} onChange={set('accountSide')} colors={colors} />
        <Segment label="最初に開くタイムライン" value={settings.defaultFeed} options={[['home', 'ホーム'], ['local', 'ローカル'], ['federated', '連合']]} onChange={set('defaultFeed')} colors={colors} />
        <Toggle label="押したときに軽く振動する" hint="投稿ボタン、送信、リアクション、タブの切り替え" value={settings.haptics} onChange={set('haptics')} colors={colors} />
      </Group>

      <Group title="表示" colors={colors} note="色はアカウントごとに保存します。">
        <Segment label="テーマ" value={settings.theme} options={[['auto', '自動'], ['light', 'ライト'], ['dark', 'ダーク']]} onChange={set('theme')} colors={colors} />
        <View style={[styles.row, { borderBottomColor: colors.line }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>このアカウントの色</Text>
          <View style={styles.swatches}>
            {ACCENTS.map((c) => (
              <Pressable key={c} accessibilityLabel={`色 ${c}`} accessibilityState={{ selected: current?.color === c }} onPress={() => current && (select(), setAccountColor(current.key, c))} style={[styles.swatch, { backgroundColor: c }, current?.color === c && { borderWidth: 3, borderColor: colors.text }]} />
            ))}
          </View>
        </View>
        <Segment label="文字の大きさ" value={settings.textSize} options={[['small', '小'], ['normal', '標準'], ['large', '大']]} onChange={set('textSize')} colors={colors} />
        <Segment label="センシティブな画像" value={settings.sensitiveMedia} options={[['blur', 'ぼかす'], ['show', '表示する']]} onChange={set('sensitiveMedia')} colors={colors} />
      </Group>

      <Group title="タイムライン" colors={colors}>
        <Toggle label="自動で更新" hint="新しい投稿が流れてきます。読んでいる途中は「新しい投稿」で知らせます" value={settings.autoRefresh} onChange={set('autoRefresh')} colors={colors} />
        <Toggle label="ブーストを表示" value={settings.showBoosts} onChange={set('showBoosts')} colors={colors} />
        <Toggle label="Misskey のリアクションを表示" hint="絵文字ごとの数を投稿の下に出します" value={settings.showReactions} onChange={set('showReactions')} colors={colors} />
      </Group>

      <Group title="投稿" colors={colors}>
        <Segment label="最初の公開範囲" value={settings.defaultVisibility} options={[['public', '公開'], ['unlisted', '未収載'], ['private', 'フォロワー']]} onChange={set('defaultVisibility')} colors={colors} />
      </Group>

      <Group title="通知" colors={colors} note="今はプッシュ通知を使えないので、Mumblo を開いているあいだだけ知らせます。">
        <Toggle label="画面の上に知らせる" hint="通知タブ以外を見ているときに届いたら" value={settings.inAppBanner} onChange={set('inAppBanner')} colors={colors} />
        <View style={[styles.row, { borderBottomColor: colors.line, flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
          <View>
            <Text style={[styles.rowLabel, { color: colors.text }]}>知らせるときの音</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>iPhone が消音のときは鳴りません。押すと試しに鳴ります</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SOUNDS.map((s) => {
              const on = settings.notifySound === s.key;
              return (
                <Pressable key={s.key} accessibilityState={{ selected: on }} onPress={() => (select(), set('notifySound')(s.key), playSound(s.key))} style={[styles.soundChip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accentSoft : 'transparent' }]}>
                  <Text style={{ color: on ? colors.accentText : colors.text, fontWeight: on ? '700' : '500', fontSize: 13 }}>{s.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Toggle label="未読があるとき通知タブに ● を出す" value={settings.unreadDot} onChange={set('unreadDot')} colors={colors} />
      </Group>

      <Group title="セキュリティ" colors={colors} note="オンにすると、Mumblo を開くたびとほかのアプリから戻るたびに確認します。">
        <Toggle
          label={`${bioLabel} でロックする`}
          value={settings.faceIdLock}
          onChange={async (v) => {
            // Make sure it works before turning it on or off
            if (await authenticate(v ? `${bioLabel} でのロックをオンにする` : `${bioLabel} でのロックをオフにする`)) set('faceIdLock')(v);
          }}
          colors={colors}
        />
      </Group>

      {server?.boyeodon && (
        <Group title="サーバーの状態" colors={colors} note={server.isAdmin ? undefined : 'Boyeodon の管理者アカウントでだけ見られます。'}>
          <Link label="サーバーの状態を見る" onPress={() => router.push('/server')} colors={colors} value={server.isAdmin ? '›' : '管理者のみ'} />
        </Group>
      )}

      <Group title="アカウント" colors={colors}>
        <Link label="アカウントの切り替え・追加" onPress={() => router.push('/accounts')} colors={colors} />
        <Link
          label="このアカウントからログアウト"
          danger
          colors={colors}
          value=""
          onPress={() =>
            current &&
            Alert.alert('ログアウトしますか？', `@${current.acct}`, [
              { text: 'やめる', style: 'cancel' },
              { text: 'ログアウト', style: 'destructive', onPress: () => removeAccount(current.key) },
            ])
          }
        />
      </Group>

      <Group title="このアプリについて" colors={colors}>
        <Link label="不具合を報告" onPress={reportBug} colors={colors} />
        <Link label="ソースコード" onPress={() => WebBrowser.openBrowserAsync(REPO)} colors={colors} value="GitHub" />
        <Link label="ライセンス" onPress={() => WebBrowser.openBrowserAsync(`${REPO}/blob/main/LICENSE`)} colors={colors} value="MIT" />
      </Group>

      <Pressable onPress={tapVersion} hitSlop={10}>
        <Text style={[styles.version, { color: colors.muted }]}>Mumblo {version}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  soundChip: { paddingHorizontal: 14, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 12 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18 },
  avatar: { width: 44, height: 44, borderRadius: 12 },
  group: { marginTop: 22, gap: 6 },
  groupTitle: { fontSize: 12, fontWeight: '600', marginLeft: 4 },
  card: { borderRadius: 16, overflow: 'hidden' },
  note: { fontSize: 11, marginLeft: 4 },
  row: { minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rowLabel: { fontSize: 15, flexShrink: 1 },
  segment: { flexDirection: 'row', borderRadius: 10, padding: 3, gap: 2 },
  segmentItem: { paddingHorizontal: 10, height: 30, borderRadius: 8, justifyContent: 'center' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end', maxWidth: 190 },
  swatch: { width: 26, height: 26, borderRadius: 8 },
  version: { textAlign: 'center', marginTop: 28, fontSize: 12 },
});
