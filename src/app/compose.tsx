import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type KeyboardEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { failure, success } from '@/lib/haptics';
import type { Status } from '@/lib/mastodon';
import { useStore } from '@/lib/store';

const LIMIT = 500;
const VISIBILITY: [Status['visibility'], string][] = [
  ['public', '公開'],
  ['unlisted', '未収載'],
  ['private', 'フォロワー'],
  ['direct', '指定した人'],
];

// How much of the bottom of the screen the keyboard covers, following it as it
// opens, closes and changes height (predictive text bar, emoji keyboard, …).
// This screen is shown full screen, so the screen's bottom is this view's bottom
// on every device.
function useKeyboardHeight() {
  const { height: windowHeight } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const onChange = (e: KeyboardEvent) => setHeight(Math.max(0, windowHeight - e.endCoordinates.screenY));
    const onHide = () => setHeight(0);
    const subs =
      Platform.OS === 'ios'
        ? [Keyboard.addListener('keyboardWillChangeFrame', onChange), Keyboard.addListener('keyboardWillHide', onHide)]
        : [Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height)), Keyboard.addListener('keyboardDidHide', onHide)];
    return () => subs.forEach((s) => s.remove());
  }, [windowHeight]);
  return height;
}

export default function Compose() {
  const insets = useSafeAreaInsets();
  const { client, colors, current, settings } = useStore();
  const { replyTo, replyAcct } = useLocalSearchParams<{ replyTo?: string; replyAcct?: string }>();
  const [text, setText] = useState(replyAcct ? `@${replyAcct} ` : '');
  const [cw, setCw] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<Status['visibility']>(settings.defaultVisibility);
  const [busy, setBusy] = useState(false);
  const keyboard = useKeyboardHeight();
  const left = LIMIT - text.length - (cw?.length ?? 0);
  const canSend = !busy && !!text.trim() && left >= 0;

  const send = async () => {
    if (!client || !canSend) return;
    setBusy(true);
    try {
      await client.post(text, { visibility, spoiler_text: cw ?? undefined, in_reply_to_id: replyTo });
      success();
      router.back();
    } catch (e) {
      failure();
      Alert.alert('投稿できませんでした', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const cycleVisibility = () => setVisibility((v) => VISIBILITY[(VISIBILITY.findIndex(([k]) => k === v) + 1) % VISIBILITY.length][0]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: keyboard }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 80 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>キャンセル</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{replyTo ? '返信' : '新しい投稿'}</Text>
        <Pressable onPress={send} disabled={!canSend} hitSlop={8} style={{ width: 80, alignItems: 'flex-end' }} accessibilityLabel="投稿する">
          <Text style={{ color: colors.accentText, fontSize: 15, fontWeight: '700', opacity: canSend ? 1 : 0.4 }}>投稿</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        {current && (
          <View style={[styles.who, { backgroundColor: colors.surface }]}>
            <Image source={current.avatar} style={styles.avatar} />
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>@{current.acct}</Text>
          </View>
        )}
        {cw !== null && (
          <TextInput
            value={cw}
            onChangeText={setCw}
            placeholder="注意書き(CW)"
            placeholderTextColor={colors.muted}
            textContentType="none"
            autoComplete="off"
            style={[styles.cw, { color: colors.text, borderColor: colors.line }]}
          />
        )}
        <TextInput
          value={text}
          onChangeText={setText}
          autoFocus
          multiline
          placeholder="いまどうしてる？"
          placeholderTextColor={colors.muted}
          textContentType="none"
          autoComplete="off"
          accessibilityLabel="本文"
          style={[styles.input, { color: colors.text }]}
        />
      </View>

      <View testID="compose-toolbar" style={[styles.toolbar, { borderTopColor: colors.line, paddingBottom: keyboard > 0 ? 8 : 8 + insets.bottom }]}>
        <Pressable onPress={cycleVisibility} style={[styles.chip, { borderColor: colors.line }]}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{VISIBILITY.find(([k]) => k === visibility)?.[1]}</Text>
        </Pressable>
        <Pressable onPress={() => setCw((c) => (c === null ? '' : null))} style={[styles.chip, { borderColor: cw !== null ? colors.accentLine : colors.line, backgroundColor: cw !== null ? colors.accentSoft : 'transparent' }]}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>CW</Text>
        </Pressable>
        <Text style={[styles.count, { color: left < 0 ? colors.warn : colors.muted }]}>{left}</Text>
        <Pressable onPress={send} disabled={!canSend} style={[styles.send, { backgroundColor: colors.accent, opacity: canSend ? 1 : 0.5 }]}>
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 15 }}>投稿</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, height: 52 },
  body: { flex: 1, paddingHorizontal: 18, gap: 12 },
  who: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12, padding: 4, borderRadius: 20 },
  avatar: { width: 32, height: 32, borderRadius: 10 },
  cw: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 42, fontSize: 15 },
  input: { flex: 1, fontSize: 17, lineHeight: 26, textAlignVertical: 'top' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
  count: { marginLeft: 'auto', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  send: { height: 40, paddingHorizontal: 20, borderRadius: 20, justifyContent: 'center' },
});
