// A menu that slides up from the bottom of the screen, like X's repost menu.
// Call showSheet() from anywhere; <SheetHost /> (in the root layout) draws it.

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { tap } from '@/lib/haptics';
import { useStore } from '@/lib/store';

export type SheetIcon = 'boost' | 'unboost' | 'quote' | 'public' | 'unlisted' | 'private' | 'direct' | 'check';
export type SheetItem = { label: string; sub?: string; icon?: SheetIcon; danger?: boolean; disabled?: boolean; selected?: boolean; onPress: () => void };
type Sheet = { title?: string; items: SheetItem[] };

// Screens shown over everything else (the full-screen compose screen) need their own host,
// because a menu from the root would open behind them. The newest host draws the menu.
const hosts: ((s: Sheet) => void)[] = [];
export const showSheet = (s: Sheet) => hosts[hosts.length - 1]?.(s);

function Icon({ kind, color }: { kind: SheetIcon; color: string }) {
  const p = { stroke: color, strokeWidth: 1.9, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {(kind === 'boost' || kind === 'unboost') && <Path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" {...p} />}
      {kind === 'unboost' && <Path d="M4 4l16 16" {...p} />}
      {kind === 'quote' && <Path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" {...p} />}
      {kind === 'public' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} />
          <Path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" {...p} />
        </>
      )}
      {kind === 'unlisted' && <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" {...p} />}
      {kind === 'private' && <Path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" {...p} />}
      {kind === 'direct' && <Path d="M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm0 0v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1" {...p} />}
      {kind === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
    </Svg>
  );
}

export function SheetHost() {
  const { colors } = useStore();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [visible, setVisible] = useState(false);
  const slide = useRef(new Animated.Value(0)).current;
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    const show = (s: Sheet) => {
      setSheet(s);
      setVisible(true);
      slide.setValue(0);
      Animated.spring(slide, { toValue: 1, useNativeDriver: true, damping: 22, stiffness: 260, mass: 0.9 }).start();
    };
    hosts.push(show);
    return () => {
      const i = hosts.lastIndexOf(show);
      if (i >= 0) hosts.splice(i, 1);
    };
  }, [slide]);

  const runPending = () => {
    const fn = pending.current;
    pending.current = null;
    fn?.();
  };

  const close = (then?: () => void) => {
    pending.current = then ?? null;
    Animated.timing(slide, { toValue: 0, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      setVisible(false);
      // iOS runs it from onDismiss, once the menu is really gone
      if (Platform.OS !== 'ios') setTimeout(runPending, 50);
    });
  };

  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [420, 0] });

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => close()} onDismiss={runPending} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)', opacity: slide }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="close" />
      </Animated.View>
      <Animated.View style={[styles.sheet, { backgroundColor: colors.raised, marginBottom: insets.bottom + 8, transform: [{ translateY }] }]}>
        <View style={[styles.grabber, { backgroundColor: colors.chipLine }]} />
        {sheet?.title && <Text style={[styles.title, { color: colors.muted }]}>{sheet.title}</Text>}
        {sheet?.items.map((it) => {
          const color = it.disabled ? colors.muted : it.danger ? '#e5484d' : colors.text;
          return (
            <Pressable
              key={it.label}
              disabled={it.disabled}
              onPress={() => {
                tap();
                close(it.onPress);
              }}
              accessibilityState={{ selected: it.selected, disabled: it.disabled }}
              style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.chip }]}
            >
              {it.icon && <Icon kind={it.icon} color={it.selected ? colors.accentText : color} />}
              <View style={{ flex: 1 }}>
                <Text style={{ color: it.selected ? colors.accentText : color, fontSize: 17, fontWeight: '600' }}>{it.label}</Text>
                {it.sub && <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{it.sub}</Text>}
              </View>
              {it.selected && <Icon kind="check" color={colors.accentText} />}
            </Pressable>
          );
        })}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 10, right: 10, bottom: 0, borderRadius: 30, paddingTop: 8, paddingBottom: 12, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 12 },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 8 },
  title: { fontSize: 13, fontWeight: '600', paddingHorizontal: 26, paddingBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 26, minHeight: 62 },
});
