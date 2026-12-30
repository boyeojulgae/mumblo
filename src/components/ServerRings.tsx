import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { ServerStats } from '@/lib/mastodon';
import { t } from '@/lib/i18n';
import { WARN_PERCENT } from '@/lib/server';
import type { Palette } from '@/lib/theme';

function Ring({ label, pct, color, colors }: { label: string; pct: number; color: string; colors: Palette }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  const stroke = p >= WARN_PERCENT ? colors.warn : color;
  return (
    <View style={styles.ring}>
      <View>
        <Svg width={32} height={32} viewBox="0 0 32 32" style={{ transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={16} cy={16} r={r} fill="none" stroke={colors.track} strokeWidth={4} />
          <Circle cx={16} cy={16} r={r} fill="none" stroke={stroke} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${(c * p) / 100} ${c}`} />
        </Svg>
        <Text style={[styles.pct, { color: colors.text }]}>{Math.round(p)}</Text>
      </View>
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

// The small CPU / memory / disk rings at the top of Home and Notifications.
// Tapping them opens the full server status.
export function ServerRings({ stats, colors }: { stats: ServerStats | null; colors: Palette }) {
  if (!stats) return null;
  const cpu = stats.cpu?.usage_percent ?? 0;
  const mem = stats.memory?.used_percent ?? 0;
  const disk = stats.disk?.used_percent ?? 0;
  return (
    <Pressable
      onPress={() => router.push('/server')}
      accessibilityRole="button"
      accessibilityLabel={t('サーバーの状態 CPU {v0}%、メモリ {v1}%、ディスク {v2}%', { v0: Math.round(cpu), v1: Math.round(mem), v2: Math.round(disk) })}
      style={styles.row}
      hitSlop={8}
    >
      <Ring label="CPU" pct={cpu} color="#0E7C7B" colors={colors} />
      <Ring label="MEM" pct={mem} color="#2F6FB5" colors={colors} />
      <Ring label="DISK" pct={disk} color="#B7701A" colors={colors} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  ring: { alignItems: 'center', width: 38 },
  pct: { position: 'absolute', width: 32, top: 9, textAlign: 'center', fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { fontSize: 10, fontWeight: '600', marginTop: 2 },
});
