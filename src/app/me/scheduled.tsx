import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { success } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { ScheduledStatus } from '@/lib/mastodon';
import { useStore } from '@/lib/store';
import { formatWhen } from '@/lib/when';

const VIS: Record<string, string> = { public: '公開', unlisted: '未収載', private: 'フォロワー', direct: '指定した人' };

// Posts waiting on the server to go out at a set time
export default function Scheduled() {
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [list, setList] = useState<ScheduledStatus[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const l = await client!.scheduledStatuses();
      setList(l.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)));
    } catch {
      setList([]);
    } finally {
      setRefreshing(false);
    }
  }, [client]);
  useEffect(() => {
    load();
  }, [load]);

  const cancel = (s: ScheduledStatus) =>
    Alert.alert(t('この予約を取り消しますか？'), t('投稿されずに消えます。'), [
      { text: t('キャンセル'), style: 'cancel' },
      {
        text: t('予約を取り消す'),
        style: 'destructive',
        onPress: async () => {
          try {
            await client?.cancelScheduled(s.id);
            success();
            setList((l) => l?.filter((x) => x.id !== s.id) ?? null);
          } catch (e) {
            Alert.alert(t('取り消せませんでした'), e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader title={t('予約した投稿')} />
      {!list ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.accent} />}>
          {list.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24, lineHeight: 20 }}>{t('予約した投稿はありません。投稿画面の時計のボタンから、日時を決めて投稿できます。')}</Text>}
          {list.map((s) => (
            <View key={s.id} style={[styles.card, { backgroundColor: colors.surface }]}>
              <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: '700' }}>
                ⏰ {formatWhen(new Date(s.scheduled_at))}
                {s.params.visibility ? `  ·  ${t(VIS[s.params.visibility] ?? s.params.visibility)}` : ''}
              </Text>
              {!!s.params.spoiler_text && <Text style={{ color: colors.muted, fontSize: 13 }}>⚠ {s.params.spoiler_text}</Text>}
              <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }} numberOfLines={6}>
                {s.params.text || (s.params.poll ? s.params.poll.options.join(' / ') : t('(本文なし)'))}
              </Text>
              {s.media_attachments.length > 0 && <Text style={{ color: colors.muted, fontSize: 12 }}>{t('画像 {n}枚', { n: s.media_attachments.length })}</Text>}
              <Pressable onPress={() => cancel(s)} style={[styles.btn, { borderColor: colors.line }]}>
                <Text style={{ color: colors.warn, fontSize: 13, fontWeight: '600' }}>{t('予約を取り消す')}</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { borderRadius: 16, padding: 14, gap: 6 },
  btn: { alignSelf: 'flex-start', height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, justifyContent: 'center', marginTop: 4 },
});
