import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { emitTabReselect } from '@/lib/events';
import { select, tap } from '@/lib/haptics';
import { useNotify } from '@/lib/notify';
import { useStore } from '@/lib/store';
import { t } from '@/lib/i18n';

const TABS: Record<string, { label: string; icon: string }> = {
  index: { label: 'ホーム', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  notifications: { label: '通知', icon: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 20a2 2 0 0 0 3.4 0' },
  search: { label: '検索', icon: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3' },
  settings: { label: '設定', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1' },
};

// The blinking dot on the Notifications tab while something is unread
function UnreadDot({ color, border }: { color: string; border: string }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.25, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View accessibilityLabel={t('未読あり')} style={[styles.dot, { backgroundColor: color, borderColor: border, opacity }]} />;
}

// Four tabs plus the account button at the thumb's end of the bar
export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, current, accounts, settings } = useStore();
  const { unread } = useNotify();
  const accountButton = (
    <Pressable key="account" accessibilityRole="button" accessibilityLabel={t('アカウントを切り替える(今は {v0})', { v0: current?.acct ?? '' })} onPress={() => (tap(), router.push('/accounts'))} style={styles.tab}>
      <View style={[styles.avatarWrap, { backgroundColor: current?.color ?? colors.accent }]}>
        {current?.avatar ? <Image source={current.avatar} style={styles.avatar} /> : null}
        {accounts.length > 1 && (
          <View style={[styles.badge, { borderColor: colors.bg }]}>
            <Text style={styles.badgeText}>{accounts.length}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.label, { color: colors.muted }]}>{t('アカウント#tab')}</Text>
    </Pressable>
  );

  const tabs = state.routes
    .filter((r) => TABS[r.name])
    .map((route) => {
      const active = state.routes[state.index]?.key === route.key;
      const tab = TABS[route.name];
      const color = active ? colors.accentText : colors.muted;
      return (
        <Pressable
          key={route.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
          accessibilityLabel={t(tab.label)}
          onPress={() => (select(), active ? emitTabReselect(route.name) : navigateToTab(route.key))}
          style={styles.tab}
        >
          <View>
            <Svg width={24} height={24} viewBox="0 0 24 24">
              <Path d={tab.icon} fill="none" stroke={color} strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            {route.name === 'notifications' && unread && !active && <UnreadDot color={colors.warn} border={colors.bg} />}
          </View>
          <Text style={[styles.label, { color }]}>{t(tab.label)}</Text>
        </Pressable>
      );
    });

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8), backgroundColor: colors.bg, borderTopColor: colors.line, flexDirection: settings.accountSide === 'left' ? 'row-reverse' : 'row' }]}>
      {tabs}
      {accountButton}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingTop: 6, paddingHorizontal: 8, borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 44 },
  label: { fontSize: 10, fontWeight: '600' },
  avatarWrap: { width: 26, height: 26, borderRadius: 8, overflow: 'visible' },
  avatar: { width: 26, height: 26, borderRadius: 8 },
  badge: { position: 'absolute', right: -9, top: -6, minWidth: 16, height: 16, borderRadius: 8, borderWidth: 2, backgroundColor: '#C2410C', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  dot: { position: 'absolute', right: -3, top: -2, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '700' },
});
