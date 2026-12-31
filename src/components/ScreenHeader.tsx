import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

// "‹ 戻る", a title, and room for one button on the right
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { colors } = useStore();
  return (
    <View style={[styles.header, { borderBottomColor: colors.line }]}>
      <Pressable onPress={() => router.back()} hitSlop={8} style={styles.side}>
        <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('‹ 戻る')}</Text>
      </Pressable>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52, borderBottomWidth: StyleSheet.hairlineWidth, gap: 8 },
  side: { width: 80 },
});
