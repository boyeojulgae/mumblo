import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ColorPicker } from '@/components/ColorPicker';
import { ExternalIcon } from '@/components/ExternalIcon';
import { sendTestError } from '@/lib/crash';
import { select } from '@/lib/haptics';
import { authenticate, biometricLabel } from '@/lib/lock';
import { customSoundFile, importCustomSound, playSound, removeCustomSound, SOUNDS } from '@/lib/sounds';
import { useServerInfo } from '@/lib/server';
import { useStore, type Settings } from '@/lib/store';
import { ACCENTS, type Palette } from '@/lib/theme';
import { t } from '@/lib/i18n';

const REPO = 'https://github.com/boyeojulgae/mumblo';
const KOFI = 'https://ko-fi.com/mumblo';
// Opened in Safari itself, not the in-app browser: Ko-fi's payment opens in a new window,
// which the in-app browser blocks, and Safari has the person's saved cards and sign-ins.
// App Store builds set this: Apple doesn't allow links to outside payments for tips, so the coffee link is left out
const STORE_BUILD = process.env.EXPO_PUBLIC_STORE_BUILD === '1';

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

function Link({ label, onPress, colors, value, danger, external }: { label: string; onPress: () => void; colors: Palette; value?: string; danger?: boolean; external?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { borderBottomColor: colors.line, backgroundColor: pressed ? colors.surface : 'transparent' }]}>
      <Text style={[styles.rowLabel, { color: danger ? colors.warn : colors.text }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {(value || !external) && <Text style={{ color: colors.muted, fontSize: 13 }}>{value ?? '›'}</Text>}
        {external && <ExternalIcon color={colors.muted} size={15} />}
      </View>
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
  const [picking, setPicking] = useState(false);
  const [hasCustomSound, setHasCustomSound] = useState(() => !!customSoundFile());

  // The 8 preset colours, then colours made with the picker (newest first), and the current one if it's in neither
  const swatchColors = [...ACCENTS, ...settings.customColors.filter((c) => !ACCENTS.includes(c))];
  if (current?.color && !swatchColors.includes(current.color)) swatchColors.push(current.color);
  const pickColor = (hex: string) => {
    setPicking(false);
    if (!current) return;
    select();
    setAccountColor(current.key, hex);
    if (!ACCENTS.includes(hex)) updateSettings({ customColors: [hex, ...settings.customColors.filter((c) => c !== hex)].slice(0, 8) });
  };

  const importSound = async () => {
    const r = await importCustomSound();
    if (r.ok) {
      setHasCustomSound(true);
      updateSettings({ notifySound: 'custom', customSoundName: r.name });
      playSound('custom');
    } else if (r.reason !== 'cancel') {
      Alert.alert(
        t('読み込めませんでした'),
        r.reason === 'too-big' ? t('3MB までのファイルを選んでください。') : r.reason === 'unplayable' ? t('このファイルは再生できませんでした。m4a・mp3・wav・caf などを選んでください。') : t('もう一度試してください。'),
      );
    }
  };
  const soundMenu = () =>
    Alert.alert(settings.customSoundName || t('読み込んだ音'), undefined, [
      { text: t('別のファイルにする'), onPress: importSound },
      {
        text: t('削除'),
        style: 'destructive',
        onPress: () => {
          removeCustomSound();
          setHasCustomSound(false);
          updateSettings({ customSoundName: '', ...(settings.notifySound === 'custom' ? { notifySound: 'piko' as const } : {}) });
        },
      },
      { text: t('キャンセル'), style: 'cancel' },
    ]);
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


  return (
    // The list scrolls below the status bar instead of showing through behind the clock
    <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}>
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ paddingTop: 10, paddingBottom: 40, paddingHorizontal: 16 }}>
      <Text style={[styles.title, { color: colors.text }]}>{t('設定')}</Text>

      {current && (
        <Pressable onPress={() => router.push('/accounts')} style={[styles.account, { backgroundColor: colors.raised }]}>
          <Image source={current.avatar} style={styles.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{current.displayName}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>@{current.acct}</Text>
          </View>
          <Text style={{ color: colors.accentText, fontWeight: '600' }}>{t('切り替え')}</Text>
        </Pressable>
      )}

      <Group title={t('マイページ')} colors={colors}>
        {current && <Link label={t('プロフィールを編集')} onPress={() => router.push('/me/edit-profile')} colors={colors} />}
        <Link label={t('ダイレクトメッセージ')} onPress={() => router.push('/me/conversations')} colors={colors} />
        <Link label={t('フォローリクエスト')} onPress={() => router.push({ pathname: '/people', params: { kind: 'requests' } })} colors={colors} />
        <Link label={t('ブックマーク')} onPress={() => router.push('/me/bookmarks')} colors={colors} />
        <Link label={t('お気に入り')} onPress={() => router.push('/me/favourites')} colors={colors} />
        <Link label={t('リスト')} onPress={() => router.push('/me/lists')} colors={colors} />
        <Link label={t('フォロー中のハッシュタグ')} onPress={() => router.push('/me/followed-tags')} colors={colors} />
        <Link label={t('予約した投稿')} onPress={() => router.push('/me/scheduled')} colors={colors} />
        <Link label={t('ワードミュート')} onPress={() => router.push('/me/filters')} colors={colors} />
        <Link label={t('ミュートとブロック')} onPress={() => router.push('/me/muted')} colors={colors} />
      </Group>

      <Group title={t('言語')} colors={colors}>
        <Segment label="言語 / Language" value={settings.language} options={[['auto', t('自動')], ['ja', '日本語'], ['en', 'English']]} onChange={set('language')} colors={colors} />
      </Group>

      <Group title={t('操作')} colors={colors}>
        <Segment label={t('投稿ボタンの位置')} value={settings.composeSide} options={[['right', t('右下')], ['left', t('左下')]]} onChange={set('composeSide')} colors={colors} />
        <Segment label={t('アカウントボタンの位置')} value={settings.accountSide} options={[['right', t('右端')], ['left', t('左端')]]} onChange={set('accountSide')} colors={colors} />
        <Segment label={t('最初に開くタイムライン')} value={settings.defaultFeed} options={[['home', t('ホーム')], ['local', t('ローカル')], ['federated', t('連合')]]} onChange={set('defaultFeed')} colors={colors} />
        <Toggle label={t('押したときに軽く振動する')} hint={t('投稿ボタン、送信、リアクション、タブの切り替え')} value={settings.haptics} onChange={set('haptics')} colors={colors} />
      </Group>

      <Group title={t('表示')} colors={colors} note={t('色はアカウントごとに保存します。')}>
        <Segment label={t('テーマ')} value={settings.theme} options={[['auto', t('自動')], ['light', t('ライト')], ['dark', t('ダーク')]]} onChange={set('theme')} colors={colors} />
        <View style={[styles.row, { borderBottomColor: colors.line }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{t('このアカウントの色')}</Text>
          <View style={styles.swatches}>
            {swatchColors.map((c) => (
              <Pressable key={c} accessibilityLabel={t('色 {v0}', { v0: c })} accessibilityState={{ selected: current?.color === c }} onPress={() => current && (select(), setAccountColor(current.key, c))} style={[styles.swatch, { backgroundColor: c }, current?.color === c && { borderWidth: 3, borderColor: colors.text }]} />
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel={t('好きな色を作る')} onPress={() => (select(), setPicking(true))} style={[styles.swatch, styles.addSwatch, { borderColor: colors.muted }]}>
              <Text style={{ color: colors.muted, fontSize: 18, lineHeight: 20, fontWeight: '600' }}>＋</Text>
            </Pressable>
          </View>
        </View>
        <ColorPicker visible={picking} initial={current?.color ?? '#0E7D7A'} onClose={() => setPicking(false)} onPick={pickColor} />
        <Segment label={t('文字の大きさ')} value={settings.textSize} options={[['small', t('小')], ['normal', t('標準')], ['large', t('大')]]} onChange={set('textSize')} colors={colors} />
        <Segment label={t('センシティブな画像')} value={settings.sensitiveMedia} options={[['blur', t('ぼかす')], ['show', t('表示する')]]} onChange={set('sensitiveMedia')} colors={colors} />
      </Group>

      <Group title={t('タイムライン')} colors={colors}>
        <Toggle label={t('自動で更新')} hint={t('新しい投稿が流れてきます。読んでいる途中は「新しい投稿」で知らせます')} value={settings.autoRefresh} onChange={set('autoRefresh')} colors={colors} />
        <Toggle label={t('CW(注意書き)付きの投稿を最初から開く')} value={settings.expandSpoilers} onChange={set('expandSpoilers')} colors={colors} />
        <Toggle label={t('読んだ位置をほかの端末と合わせる')} hint={t('ホームでどこまで読んだかをサーバーに保存し、Web 版やほかのアプリと同じ場所から読めるようにします')} value={settings.syncReadPosition} onChange={set('syncReadPosition')} colors={colors} />
        <Toggle label={t('ブーストを表示')} value={settings.showBoosts} onChange={set('showBoosts')} colors={colors} />
        <Toggle label={t('Misskey のリアクションを表示')} hint={t('絵文字ごとの数を投稿の下に出します')} value={settings.showReactions} onChange={set('showReactions')} colors={colors} />
      </Group>

      <Group title={t('投稿#settings')} colors={colors}>
        <Segment label={t('最初の公開範囲')} value={settings.defaultVisibility} options={[['public', t('公開')], ['unlisted', t('未収載')], ['private', t('フォロワー')]]} onChange={set('defaultVisibility')} colors={colors} />
      </Group>

      <Group title={t('通知')} colors={colors} note={t('今はプッシュ通知を使えないので、Mumblo を開いているあいだだけ知らせます。')}>
        <Toggle label={t('画面の上に知らせる')} hint={t('通知タブ以外を見ているときに届いたら')} value={settings.inAppBanner} onChange={set('inAppBanner')} colors={colors} />
        <View style={[styles.row, { borderBottomColor: colors.line, flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
          <View>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('知らせるときの音')}</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{t('iPhone が消音のときは鳴りません。押すと試しに鳴ります')}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {hasCustomSound && (
              <Pressable
                accessibilityState={{ selected: settings.notifySound === 'custom' }}
                accessibilityHint={t('長押しで変更・削除')}
                onPress={() => (select(), set('notifySound')('custom'), playSound('custom'))}
                onLongPress={soundMenu}
                style={[styles.soundChip, { maxWidth: 200, borderColor: settings.notifySound === 'custom' ? colors.accent : colors.line, backgroundColor: settings.notifySound === 'custom' ? colors.accentSoft : 'transparent' }]}
              >
                <Text numberOfLines={1} style={{ color: settings.notifySound === 'custom' ? colors.accentText : colors.text, fontWeight: settings.notifySound === 'custom' ? '700' : '500', fontSize: 13 }}>
                  ♪ {(settings.customSoundName || t('読み込んだ音')).replace(/\.[A-Za-z0-9]{1,5}$/, '')}
                </Text>
              </Pressable>
            )}
            {SOUNDS.map((s) => {
              const on = settings.notifySound === s.key;
              return (
                <Pressable key={s.key} accessibilityState={{ selected: on }} onPress={() => (select(), set('notifySound')(s.key), playSound(s.key))} style={[styles.soundChip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accentSoft : 'transparent' }]}>
                  <Text style={{ color: on ? colors.accentText : colors.text, fontWeight: on ? '700' : '500', fontSize: 13 }}>{t(s.label)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Link label={hasCustomSound ? t('別の音ファイルを読み込む') : t('ファイルから音を読み込む')} value={hasCustomSound ? undefined : t('m4a・mp3・wav など')} onPress={importSound} colors={colors} />
        <Toggle label={t('未読があるとき通知タブに ● を出す')} value={settings.unreadDot} onChange={set('unreadDot')} colors={colors} />
      </Group>

      <Group title={t('セキュリティ')} colors={colors} note={t('オンにすると、Mumblo を開くたびとほかのアプリから戻るたびに確認します。')}>
        <Toggle
          label={t('{v0} でロックする', { v0: bioLabel })}
          value={settings.faceIdLock}
          onChange={async (v) => {
            // Make sure it works before turning it on or off
            if (await authenticate(v ? t('{v0} でのロックをオンにする', { v0: bioLabel }) : t('{v0} でのロックをオフにする', { v0: bioLabel }))) set('faceIdLock')(v);
          }}
          colors={colors}
        />
      </Group>

      {server?.boyeodon && (
        <Group title={t('サーバーの状態')} colors={colors} note={server.isAdmin ? undefined : t('Boyeodon の管理者アカウントでだけ見られます。')}>
          <Link label={t('サーバーの状態を見る')} onPress={() => router.push('/server')} colors={colors} value={server.isAdmin ? '›' : t('管理者のみ')} />
        </Group>
      )}

      <Group title={t('アカウント')} colors={colors}>
        <Link label={t('アカウントの切り替え・追加')} onPress={() => router.push('/accounts')} colors={colors} />
        <Link
          label={t('このアカウントからログアウト')}
          danger
          colors={colors}
          value=""
          onPress={() =>
            current &&
            Alert.alert('ログアウトしますか？', `@${current.acct}`, [
              { text: t('やめる'), style: 'cancel' },
              { text: t('ログアウト'), style: 'destructive', onPress: () => removeAccount(current.key) },
            ])
          }
        />
      </Group>

      <Group title={t('このアプリについて')} colors={colors}>
        <Toggle label={t('クラッシュを自動で報告')} hint={t('アプリが落ちたとき、落ちた場所とアプリ・iOS のバージョン、機種を開発者に送ります。アカウントや投稿の中身は送りません')} value={settings.crashReports} onChange={set('crashReports')} colors={colors} />
        <Link label={t('不具合を報告')} onPress={() => router.push('/report')} colors={colors} />
        {!STORE_BUILD && <Link label={t('コーヒーをおごる ☕')} onPress={() => Linking.openURL(KOFI).catch(() => WebBrowser.openBrowserAsync(KOFI))} colors={colors} value="Ko-fi" external />}
        <Link label={t('プライバシーポリシー')} onPress={() => WebBrowser.openBrowserAsync(`${REPO}/blob/main/docs/privacy.md`)} colors={colors} external />
        <Link label={t('利用規約')} onPress={() => WebBrowser.openBrowserAsync(`${REPO}/blob/main/docs/terms.md`)} colors={colors} external />
        <Link label={t('ソースコード')} onPress={() => WebBrowser.openBrowserAsync(REPO)} colors={colors} value="GitHub" external />
        <Link label={t('ライセンス')} onPress={() => WebBrowser.openBrowserAsync(`${REPO}/blob/main/LICENSE`)} colors={colors} value="MIT" external />
      </Group>

      {/* Long-press: send a test error, to check that crash reports reach the developer */}
      <Pressable onPress={tapVersion} onLongPress={() => Alert.alert(t('テストのエラーを送りますか？'), t('クラッシュの報告が届くかを確かめるためのものです。'), [{ text: t('キャンセル'), style: 'cancel' }, { text: t('送る'), onPress: () => Alert.alert(sendTestError() ? t('送りました') : t('クラッシュの自動報告がオフのため、送れませんでした')) }])} delayLongPress={800} hitSlop={10}>
        <Text style={[styles.version, { color: colors.muted }]}>Mumblo {version}</Text>
      </Pressable>
    </ScrollView>
    </View>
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
  addSwatch: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  version: { textAlign: 'center', marginTop: 28, fontSize: 12 },
});
