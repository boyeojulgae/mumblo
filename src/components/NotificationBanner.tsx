import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { htmlToText } from '@/lib/mastodon';
import { describeNotification, useNotify } from '@/lib/notify';
import { useStore } from '@/lib/store';

// The banner that slides down when a notification arrives while you are elsewhere in the app
export function NotificationBanner() {
  const insets = useSafeAreaInsets();
  const { colors } = useStore();
  const { banner, dismissBanner } = useNotify();
  const y = useRef(new Animated.Value(-140)).current;

  useEffect(() => {
    Animated.spring(y, { toValue: banner ? 0 : -140, useNativeDriver: true, speed: 16, bounciness: 6 }).start();
  }, [banner, y]);

  return (
    <Animated.View pointerEvents={banner ? 'box-none' : 'none'} style={[styles.wrap, { top: insets.top + 6, transform: [{ translateY: y }] }]}>
      {banner && (
        <Pressable
          onPress={() => {
            dismissBanner();
            router.navigate('/notifications');
          }}
          accessibilityRole="button"
          accessibilityLabel={describeNotification(banner)}
          style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
        >
          <Image source={banner.account.avatar_static} style={styles.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }} numberOfLines={2}>
              {describeNotification(banner)}
            </Text>
            {banner.status && (
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                {htmlToText(banner.status.content)}
              </Text>
            )}
          </View>
          {banner.reaction?.url ? <Image source={banner.reaction.url} style={{ width: 26, height: 26 }} /> : null}
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 10, right: 10, zIndex: 100 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  avatar: { width: 36, height: 36, borderRadius: 10 },
});
