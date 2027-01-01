import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RichText } from '@/components/RichText';
import { ScreenHeader } from '@/components/ScreenHeader';
import { t } from '@/lib/i18n';
import type { StatusEdit } from '@/lib/mastodon';
import { useStore } from '@/lib/store';
import { formatWhen } from '@/lib/when';

// Every version of an edited post, newest first
export default function History() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { client, colors } = useStore();
  const [edits, setEdits] = useState<StatusEdit[] | null>(null);

  useEffect(() => {
    client
      ?.statusHistory(id)
      .then((list) => setEdits([...list].reverse()))
      .catch(() => setEdits([]));
  }, [client, id]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScreenHeader title={t('編集履歴')} />
      {!edits ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 40 }}>
          {edits.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>{t('履歴を読み込めませんでした。')}</Text>}
          {edits.map((e, i) => (
            <View key={e.created_at + i} style={[styles.card, { backgroundColor: colors.surface }]}>
              <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>
                {i === 0 ? t('最新') : i === edits.length - 1 ? t('最初の投稿') : t('編集')}
                {'  ·  '}
                {formatWhen(new Date(e.created_at))}
              </Text>
              {!!e.spoiler_text && <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: '700' }}>⚠ {e.spoiler_text}</Text>}
              <RichText html={e.content} emojis={[]} linkColor={colors.accentText} style={{ color: colors.text, fontSize: 15, lineHeight: 22 }} />
              {e.media_attachments.length > 0 && <Text style={{ color: colors.muted, fontSize: 12 }}>{t('画像 {n}枚', { n: e.media_attachments.length })}</Text>}
              {e.poll && <Text style={{ color: colors.muted, fontSize: 12 }}>📊 {e.poll.options.map((o) => o.title).join(' / ')}</Text>}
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
});
