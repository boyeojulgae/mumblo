// Pick any colour with red / green / blue sliders or a #RRGGBB code.
// Shown from Settings > このアカウントの色 > ＋.

import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';

import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

type RGB = [number, number, number];
const toHex = (c: RGB) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
const fromHex = (s: string): RGB | null => {
  const m = s.trim().replace(/^#/, '');
  const h = m.length === 3 ? m.split('').map((x) => x + x).join('') : m;
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
};

function Channel({ label, value, color, onChange }: { label: string; value: number; color: string; onChange: (v: number) => void }) {
  const { colors } = useStore();
  const width = useRef(1);
  const pick = (x: number) => onChange(Math.round(Math.max(0, Math.min(1, x / width.current)) * 255));
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => pickRef.current(e.nativeEvent.locationX),
      onPanResponderMove: (e) => pickRef.current(e.nativeEvent.locationX),
    }),
  ).current;
  const step = (d: number) => onChange(Math.max(0, Math.min(255, value + d)));

  return (
    <View style={styles.channel}>
      <Text style={[styles.chLabel, { color: colors.text }]}>{label}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 255, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 8 : -8)}
        onLayout={(e: LayoutChangeEvent) => (width.current = Math.max(1, e.nativeEvent.layout.width))}
        style={styles.trackHit}
        {...pan.panHandlers}
      >
        <View pointerEvents="none" style={[styles.track, { backgroundColor: colors.track }]}>
          <View style={[styles.fill, { width: `${(value / 255) * 100}%`, backgroundColor: color }]} />
        </View>
        <View pointerEvents="none" style={[styles.thumb, { left: `${(value / 255) * 100}%`, borderColor: color, backgroundColor: colors.raised }]} />
      </View>
      <Text style={[styles.chValue, { color: colors.muted }]}>{value}</Text>
    </View>
  );
}

export function ColorPicker({ visible, initial, onClose, onPick }: { visible: boolean; initial: string; onClose: () => void; onPick: (hex: string) => void }) {
  const { colors } = useStore();
  const [c, setC] = useState<RGB>(fromHex(initial) ?? [14, 125, 122]);
  const [code, setCode] = useState(initial.toUpperCase());

  useEffect(() => {
    if (!visible) return;
    const v = fromHex(initial) ?? [14, 125, 122];
    setC(v);
    setCode(toHex(v));
  }, [visible, initial]);

  const set = (i: number) => (v: number) => {
    const next = [...c] as RGB;
    next[i] = v;
    setC(next);
    setCode(toHex(next));
  };
  const hex = toHex(c);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={[styles.box, { backgroundColor: colors.raised }]}>
          <Text style={[styles.title, { color: colors.text }]}>{t('色を作る')}</Text>
          <View style={[styles.preview, { backgroundColor: hex }]}>
            <Text style={{ color: '#fff', fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 3 }}>{hex}</Text>
          </View>
          <Channel label={t('赤 (R)')} value={c[0]} color="#E5484D" onChange={set(0)} />
          <Channel label={t('緑 (G)')} value={c[1]} color="#30A46C" onChange={set(1)} />
          <Channel label={t('青 (B)')} value={c[2]} color="#3E63DD" onChange={set(2)} />
          <View style={styles.codeRow}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{t('カラーコード')}</Text>
            <TextInput
              value={code}
              onChangeText={(s) => {
                setCode(s);
                const v = fromHex(s);
                if (v) setC(v);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              accessibilityLabel={t('カラーコード')}
              placeholder="#0E7D7A"
              placeholderTextColor={colors.muted}
              style={[styles.code, { color: colors.text, backgroundColor: colors.bg, borderColor: fromHex(code) ? colors.line : colors.warn }]}
            />
          </View>
          <View style={styles.buttons}>
            <Pressable onPress={onClose} style={[styles.btn, { backgroundColor: colors.chip }]}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{t('キャンセル')}</Text>
            </Pressable>
            <Pressable onPress={() => onPick(hex)} style={[styles.btn, { backgroundColor: hex }]}>
              <Text style={{ color: '#fff', fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 3 }}>{t('この色にする')}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  box: { borderRadius: 22, padding: 20, gap: 12 },
  title: { fontSize: 17, fontWeight: '700' },
  preview: { height: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  channel: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chLabel: { width: 52, fontSize: 13, fontWeight: '600' },
  chValue: { width: 30, textAlign: 'right', fontSize: 13, fontVariant: ['tabular-nums'] },
  trackHit: { flex: 1, height: 36, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8 },
  thumb: { position: 'absolute', width: 24, height: 24, marginLeft: -12, borderRadius: 12, borderWidth: 3 },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  code: { flex: 1, maxWidth: 140, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btn: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
