import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

// The floating post button, on the side chosen in Settings (for the thumb)
// With mention set (on someone else's profile) it becomes a mention button.
export function ComposeButton({ mention, bottom = 14 }: { mention?: string; bottom?: number }) {
  const { colors, settings } = useStore();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={mention ? t('メンションする') : t('投稿する')}
      onPress={() => (tap(), router.push(mention ? { pathname: '/compose', params: { mention } } : '/compose'))}
      style={[styles.fab, { bottom, backgroundColor: colors.accent, shadowColor: colors.accent }, settings.composeSide === 'left' ? { left: 18 } : { right: 18 }]}
    >
      <Svg width={26} height={26} viewBox="0 0 24 24">
        {mention ? (
          <Path d="M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm0 0v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1" fill="none" stroke={colors.onAccent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <Path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" fill="none" stroke={colors.onAccent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', bottom: 14, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
});
