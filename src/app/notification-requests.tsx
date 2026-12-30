import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmojiText, RichText } from '@/components/RichText';
import { success, tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import { relativeTime, type NotificationRequest } from '@/lib/mastodon';
import { openProfile, openStatus } from '@/lib/nav';
import { useStore } from '@/lib/store';

// Notifications the server held back (Mastodon 4.3+), one row per person: accept to let them
// through to Notifications, or dismiss
export default function NotificationRequests() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [list, setList] = useState<NotificationRequest[] | null>(null);

  const load = useCallback(() => {
    client?.notificationRequests().then(setList).catch(() => setList([]));
  }, [client]);
  useEffect(load, [load]);

  const act = async (r: NotificationRequest, accept: boolean) => {
    if (!client) return;
    tap();
    setList((l) => l?.filter((x) => x.id !== r.id) ?? null);
    try {
      await (accept ? client.acceptRequest(r.id) : client.dismissRequest(r.id));
      success();
    } catch {
      load();
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.line }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 70 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>‹ {t('戻る')}</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{t('フィルターされた通知')}</Text>
        <View style={{ width: 70 }} />
      </View>
      {!list ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={<Text style={[styles.note, { color: colors.muted }]}>{t('サーバーの設定で分けられた通知です。受け入れると、その人からの通知が通知タブに届くようになります。')}</Text>}
          ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: 'center', marginTop: 30 }}>{t('フィルターされた通知はありません')}</Text>}
          renderItem={({ item: r }) => (
            <View style={[styles.row, { borderBottomColor: colors.line }]}>
              <Pressable onPress={() => openProfile(r.account.id)} accessibilityLabel={t('{name} のプロフィール', { name: r.account.display_name || r.account.username })}>
                <Image source={r.account.avatar_static} style={styles.avatar} />
              </Pressable>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <EmojiText text={r.account.display_name || r.account.username} emojis={r.account.emojis} size={16} style={{ color: colors.text, fontWeight: '700', flexShrink: 1 }} numberOfLines={1} />
                  <Text style={{ color: colors.muted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
                    @{r.account.acct}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginLeft: 'auto' }}>{relativeTime(r.updated_at)}</Text>
                </View>
                <Text style={{ color: colors.muted, fontSize: 13 }}>{t('通知 {n}件', { n: r.notifications_count })}</Text>
                {r.last_status && (
                  <Pressable onPress={() => openStatus(r.last_status!)} style={[styles.quote, { backgroundColor: colors.surface }]}>
                    <RichText html={r.last_status.content} emojis={r.last_status.emojis} linkColor={colors.accentText} style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} numberOfLines={4} emojiSize={16} />
                  </Pressable>
                )}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => act(r, true)} style={[styles.btn, { backgroundColor: colors.accent }]}>
                    <Text style={{ color: colors.onAccent, fontWeight: '700' }}>{t('受け入れる')}</Text>
                  </Pressable>
                  <Pressable onPress={() => act(r, false)} style={[styles.btn, { borderWidth: 1, borderColor: colors.line }]}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{t('消す')}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  note: { fontSize: 12, lineHeight: 18, padding: 16 },
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  avatar: { width: 44, height: 44, borderRadius: 12 },
  quote: { borderRadius: 12, padding: 10 },
  btn: { flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
