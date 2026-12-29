import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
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

export default function Compose() {
  const insets = useSafeAreaInsets();
  const { client, colors, current, settings } = useStore();
  const { replyTo, replyAcct } = useLocalSearchParams<{ replyTo?: string; replyAcct?: string }>();
  const [text, setText] = useState(replyAcct ? `@${replyAcct} ` : '');
  const [cw, setCw] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<Status['visibility']>(settings.defaultVisibility);
  const [busy, setBusy] = useState(false);
  const left = LIMIT - text.length - (cw?.length ?? 0);

  // Keep the toolbar above the keyboard. The modal sheet does not start at the
  // top of the screen, so work out how much of it the keyboard actually covers.
  const { height: windowHeight } = useWindowDimensions();
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [rootBottom, setRootBottom] = useState(windowHeight);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKeyboardTop(e.endCoordinates.screenY));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const covered = keyboardTop === null ? 0 : Math.max(0, rootBottom - keyboardTop);

  const send = async () => {
    if (!client || !text.trim() || left < 0) return;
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
    <View
      ref={rootRef}
      onLayout={() => rootRef.current?.measureInWindow((_x, y, _w, h) => setRootBottom(y + h))}
      style={[styles.root, { backgroundColor: colors.bg, paddingBottom: covered }]}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>キャンセル</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{replyTo ? '返信' : '新しい投稿'}</Text>
        <Pressable onPress={send} disabled={busy || !text.trim() || left < 0} hitSlop={8} style={{ width: 70, alignItems: 'flex-end' }}>
          <Text style={{ color: colors.accentText, fontSize: 15, fontWeight: '700', opacity: busy || !text.trim() || left < 0 ? 0.4 : 1 }}>投稿</Text>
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
          <TextInput value={cw} onChangeText={setCw} placeholder="注意書き(CW)" placeholderTextColor={colors.muted} style={[styles.cw, { color: colors.text, borderColor: colors.line }]} />
        )}
        <TextInput
          value={text}
          onChangeText={setText}
          autoFocus
          multiline
          placeholder="いまどうしてる？"
          placeholderTextColor={colors.muted}
          accessibilityLabel="本文"
          style={[styles.input, { color: colors.text }]}
        />
      </View>

      <View style={[styles.toolbar, { borderTopColor: colors.line, paddingBottom: covered > 0 ? 8 : 8 + insets.bottom }]}>
        <Pressable onPress={cycleVisibility} style={[styles.chip, { borderColor: colors.line }]}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{VISIBILITY.find(([k]) => k === visibility)?.[1]}</Text>
        </Pressable>
        <Pressable onPress={() => setCw((c) => (c === null ? '' : null))} style={[styles.chip, { borderColor: cw !== null ? colors.accentLine : colors.line, backgroundColor: cw !== null ? colors.accentSoft : 'transparent' }]}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>CW</Text>
        </Pressable>
        <Text style={[styles.count, { color: left < 0 ? colors.warn : colors.muted }]}>{left}</Text>
        <Pressable onPress={send} disabled={busy || !text.trim() || left < 0} style={[styles.send, { backgroundColor: colors.accent, opacity: busy || !text.trim() || left < 0 ? 0.5 : 1 }]}>
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 15 }}>投稿</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, height: 56 },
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
