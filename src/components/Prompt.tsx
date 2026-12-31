// A text-entry dialog drawn by the app. Alert.prompt only exists on iOS and can't be typed
// into by the test tool, so ALT text, personal notes and report reasons use this instead.
// Like the sheet, screens shown over everything (compose) render their own host.

import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

type Ask = { title: string; message?: string; value?: string; okLabel?: string; danger?: boolean; multiline?: boolean; onOk: (v: string) => void };
const hosts: ((a: Ask) => void)[] = [];
export const showPrompt = (a: Ask) => hosts[hosts.length - 1]?.(a);

export function PromptHost() {
  const { colors } = useStore();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [value, setValue] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const show = (a: Ask) => {
      setAsk(a);
      setValue(a.value ?? '');
    };
    hosts.push(show);
    return () => {
      const i = hosts.lastIndexOf(show);
      if (i >= 0) hosts.splice(i, 1);
    };
  }, []);

  const close = () => setAsk(null);
  const ok = () => {
    const a = ask;
    close();
    a?.onOk(value);
  };

  return (
    <Modal visible={!!ask} transparent animationType="fade" onRequestClose={close} onShow={() => {
        setTimeout(() => input.current?.focus(), 50);
      }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={[styles.box, { backgroundColor: colors.raised }]}>
          <Text style={[styles.title, { color: colors.text }]}>{ask?.title}</Text>
          {!!ask?.message && <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>{ask.message}</Text>}
          <TextInput
            ref={input}
            value={value}
            onChangeText={setValue}
            multiline={ask?.multiline}
            accessibilityLabel={ask?.title}
            placeholderTextColor={colors.muted}
            style={[styles.input, ask?.multiline && { minHeight: 90, textAlignVertical: 'top' }, { color: colors.text, backgroundColor: colors.bg, borderColor: colors.line }]}
          />
          <View style={styles.buttons}>
            <Pressable onPress={close} style={[styles.btn, { backgroundColor: colors.chip }]}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{t('キャンセル')}</Text>
            </Pressable>
            <Pressable onPress={ok} style={[styles.btn, { backgroundColor: ask?.danger ? '#e5484d' : colors.accent }]}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>{ask?.okLabel ?? t('保存')}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 28 },
  box: { borderRadius: 22, padding: 20, gap: 10 },
  title: { fontSize: 17, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, marginTop: 4 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 6 },
  btn: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
