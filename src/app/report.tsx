import * as Device from 'expo-device';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as MailComposer from 'expo-mail-composer';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExternalIcon } from '@/components/ExternalIcon';
import { select, tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import { useServerInfo } from '@/lib/server';
import { useStore } from '@/lib/store';

const REPO = 'https://github.com/boyeojulgae/mumblo';
const MAIL = 'o72169117@gmail.com';
type Kind = 'bug' | 'idea';

// Report a bug or send an idea: as a GitHub issue, or by email (with screenshots)
export default function Report() {
  const insets = useSafeAreaInsets();
  const { client, colors, current } = useStore();
  const server = useServerInfo(client);
  const [kind, setKind] = useState<Kind>('bug');
  const [title, setTitle] = useState('');
  const [what, setWhat] = useState('');
  const [steps, setSteps] = useState('');
  const [shots, setShots] = useState<string[]>([]);
  const [withEnv, setWithEnv] = useState(true);

  const env = [
    `Mumblo ${Constants.expoConfig?.version ?? '?'}`,
    `${Device.modelName ?? Platform.OS} / ${Platform.OS === 'ios' ? 'iOS' : Platform.OS} ${Device.osVersion ?? Platform.Version}`,
    `${t('サーバー')}: ${current?.domain ?? '-'} (${server?.version ?? t('不明')})`,
  ];
  const ok = title.trim().length > 0 && what.trim().length > 0;

  const body = () => {
    const parts = [`## ${kind === 'bug' ? t('何が起きましたか') : t('どんな機能がほしいですか')}`, what.trim()];
    if (kind === 'bug' && steps.trim()) parts.push(`## ${t('再現する手順')}`, steps.trim());
    if (withEnv) parts.push(`## ${t('環境')}`, env.map((e) => `- ${e}`).join('\n'));
    return parts.join('\n\n') + '\n';
  };
  const subject = () => `${kind === 'bug' ? t('[不具合]') : t('[要望]')} ${title.trim()}`;

  const addShot = async () => {
    tap();
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 3 - shots.length, quality: 0.8 });
    if (!res.canceled) setShots((s) => [...s, ...res.assets.map((a) => a.uri)].slice(0, 3));
  };

  const sendGitHub = () => {
    tap();
    const url = `${REPO}/issues/new?` + new URLSearchParams({ title: subject(), body: body(), labels: kind === 'bug' ? 'bug' : 'enhancement' });
    const open = () => WebBrowser.openBrowserAsync(url).then(() => router.back());
    if (shots.length)
      Alert.alert(t('GitHub ではスクリーンショットを自動で付けられません'), t('開いたページで、画像を本文に貼り付けてください。'), [
        { text: t('キャンセル'), style: 'cancel' },
        { text: t('GitHub を開く'), onPress: open },
      ]);
    else open();
  };

  const sendMail = async () => {
    tap();
    if (await MailComposer.isAvailableAsync().catch(() => false)) {
      const r = await MailComposer.composeAsync({ recipients: [MAIL], subject: subject(), body: body(), attachments: shots });
      if (r.status === 'sent') {
        Alert.alert(t('送りました'), t('ありがとうございます！'));
        router.back();
      }
      return;
    }
    // No Mail account set up: hand it to whatever mail app there is (without the screenshots)
    const url = `mailto:${MAIL}?` + new URLSearchParams({ subject: subject(), body: body() }).toString().replace(/\+/g, '%20');
    Linking.openURL(url).catch(() => Alert.alert(t('メールアプリが見つかりませんでした'), MAIL));
  };

  const field = [styles.input, { color: colors.text, backgroundColor: colors.raised }];

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 70 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>‹ {t('戻る')}</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{t('不具合を報告')}</Text>
        <View style={{ width: 70 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={[styles.segment, { backgroundColor: colors.raised }]}>
          {(
            [
              ['bug', t('不具合')],
              ['idea', t('要望')],
            ] as [Kind, string][]
          ).map(([k, label]) => (
            <Pressable key={k} onPress={() => (select(), setKind(k))} style={[styles.segItem, kind === k && { backgroundColor: colors.accent }]}>
              <Text style={{ color: kind === k ? colors.onAccent : colors.text, fontWeight: '700' }}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.label, { color: colors.muted }]}>{t('タイトル')}</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder={kind === 'bug' ? t('例: 画像を付けると投稿できない') : t('例: 下書きを保存したい')} placeholderTextColor={colors.muted} style={field} />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={[styles.label, { color: colors.muted }]}>{kind === 'bug' ? t('何が起きましたか') : t('どんな機能がほしいですか')}</Text>
          <TextInput value={what} onChangeText={setWhat} multiline placeholder={kind === 'bug' ? t('どの画面で、何をしたら、どうなったか') : t('何をしたいときに、どうなるとうれしいか')} placeholderTextColor={colors.muted} style={[field, styles.multi]} />
        </View>
        {kind === 'bug' && (
          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.muted }]}>{t('再現する手順(わかれば)')}</Text>
            <TextInput value={steps} onChangeText={setSteps} multiline placeholder={t('1. 設定を開く\n2. …')} placeholderTextColor={colors.muted} style={[field, styles.multi]} />
          </View>
        )}

        <View style={{ gap: 6 }}>
          <Text style={[styles.label, { color: colors.muted }]}>{t('スクリーンショット(メールで送るときに付きます)')}</Text>
          <View style={styles.shots}>
            {shots.map((uri) => (
              <View key={uri} style={styles.shot}>
                <Image source={uri} style={StyleSheet.absoluteFill} contentFit="cover" />
                <Pressable onPress={() => setShots((s) => s.filter((x) => x !== uri))} style={styles.shotRemove} hitSlop={6} accessibilityLabel={t('画像を外す')}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>✕</Text>
                </Pressable>
              </View>
            ))}
            {shots.length < 3 && (
              <Pressable onPress={addShot} style={[styles.shot, styles.addShot, { borderColor: colors.accentLine }]} accessibilityLabel={t('スクリーンショットを追加')}>
                <Text style={{ color: colors.accentText, fontSize: 26 }}>+</Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={[styles.env, { backgroundColor: colors.raised }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }}>{t('使っている環境を付ける')}</Text>
            <Switch value={withEnv} onValueChange={(v) => (select(), setWithEnv(v))} trackColor={{ true: colors.accent }} />
          </View>
          {withEnv && env.map((e) => <Text key={e} style={{ color: colors.muted, fontSize: 12 }}>{e}</Text>)}
        </View>

        <Pressable onPress={sendGitHub} disabled={!ok} style={[styles.send, { backgroundColor: colors.accent, opacity: ok ? 1 : 0.45 }]}>
          <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 16 }}>{t('GitHub で送る')}</Text>
          <ExternalIcon color={colors.onAccent} size={18} />
        </Pressable>
        <Pressable onPress={sendMail} disabled={!ok} style={[styles.send, { borderWidth: 1.5, borderColor: colors.accent, opacity: ok ? 1 : 0.45 }]}>
          <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 16 }}>{t('メールで送る')}</Text>
        </Pressable>
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>
          {t('GitHub で送ると、boyeojulgae/mumblo の Issue として公開されます(GitHub のアカウントが必要です)。メールは {mail} に届き、公開されません。', { mail: MAIL })}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4 },
  segItem: { flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '600', marginLeft: 4 },
  input: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  multi: { minHeight: 110, textAlignVertical: 'top' },
  shots: { flexDirection: 'row', gap: 10 },
  shot: { width: 84, height: 84, borderRadius: 14, overflow: 'hidden' },
  addShot: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  shotRemove: { position: 'absolute', top: 5, right: 5, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  env: { borderRadius: 14, padding: 14, gap: 4 },
  send: { height: 52, borderRadius: 26, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
