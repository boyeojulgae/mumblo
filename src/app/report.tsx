import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExternalIcon } from '@/components/ExternalIcon';
import { select, success, tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import { useServerInfo } from '@/lib/server';
import { useStore } from '@/lib/store';

const REPO = 'https://github.com/boyeojulgae/mumblo';
const REPORT_URL = process.env.EXPO_PUBLIC_REPORT_URL ? `${process.env.EXPO_PUBLIC_REPORT_URL.replace(/\/$/, '')}/report` : '';
const REPORT_KEY = process.env.EXPO_PUBLIC_REPORT_KEY ?? '';
type Kind = 'bug' | 'idea';

// Report a bug or send an idea, as an issue on GitHub (a new issue is announced on Discord)
export default function Report() {
  const insets = useSafeAreaInsets();
  const { client, colors, current } = useStore();
  const server = useServerInfo(client);
  const [kind, setKind] = useState<Kind>('bug');
  const [title, setTitle] = useState('');
  const [what, setWhat] = useState('');
  const [steps, setSteps] = useState('');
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

  // Without a GitHub account: the app sends it to the report relay (worker/), which files the issue
  const [sending, setSending] = useState(false);
  const canSendHere = !!REPORT_URL;
  const sendHere = async () => {
    tap();
    setSending(true);
    try {
      const res = await fetch(REPORT_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-mumblo-key': REPORT_KEY },
        body: JSON.stringify({ kind, title: title.trim(), body: body() }),
      });
      const data = (await res.json().catch(() => ({}))) as { number?: number; url?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      success();
      Alert.alert(t('送りました'), data.number ? t('報告ありがとうございます！ #{n} として受け付けました。', { n: data.number }) : t('報告ありがとうございます！'), [
        { text: t('見る'), onPress: () => data.url && WebBrowser.openBrowserAsync(data.url).then(() => router.back()) },
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert(t('送れませんでした'), e instanceof Error ? e.message : String(e));
    }
    setSending(false);
  };

  const sendGitHub = () => {
    tap();
    const url = `${REPO}/issues/new?` + new URLSearchParams({ title: subject(), body: body(), labels: kind === 'bug' ? 'bug' : 'enhancement' });
    WebBrowser.openBrowserAsync(url).then(() => router.back());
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

        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginLeft: 4 }}>{t('スクリーンショットは、開いた GitHub のページで本文に貼り付けられます。')}</Text>

        <View style={[styles.env, { backgroundColor: colors.raised }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }}>{t('使っている環境を付ける')}</Text>
            <Switch value={withEnv} onValueChange={(v) => (select(), setWithEnv(v))} trackColor={{ true: colors.accent }} />
          </View>
          {withEnv && env.map((e) => <Text key={e} style={{ color: colors.muted, fontSize: 12 }}>{e}</Text>)}
        </View>

        {canSendHere && (
          <Pressable onPress={sendHere} disabled={!ok || sending} style={[styles.send, { backgroundColor: colors.accent, opacity: ok && !sending ? 1 : 0.45 }]}>
            {sending ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 16 }}>{t('送信する')}</Text>}
          </Pressable>
        )}
        <Pressable onPress={sendGitHub} disabled={!ok} style={[styles.send, canSendHere ? { borderWidth: 1.5, borderColor: colors.accent } : { backgroundColor: colors.accent }, { opacity: ok ? 1 : 0.45 }]}>
          <Text style={{ color: canSendHere ? colors.accentText : colors.onAccent, fontWeight: '700', fontSize: 16 }}>{t('GitHub で送る')}</Text>
          <ExternalIcon color={canSendHere ? colors.accentText : colors.onAccent} size={18} />
        </Pressable>
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>
          {canSendHere ? t('どちらで送っても、boyeojulgae/mumblo の Issue として公開されます。「送信する」は GitHub のアカウントがなくても使えます。') : t('boyeojulgae/mumblo の Issue として公開されます(GitHub のアカウントが必要です)。')}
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
  env: { borderRadius: 14, padding: 14, gap: 4 },
  send: { height: 52, borderRadius: 26, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
