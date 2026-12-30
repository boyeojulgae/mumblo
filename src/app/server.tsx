import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { boyeodonVersion } from '@/lib/mastodon';
import { useServerInfo, useServerStats, WARN_PERCENT } from '@/lib/server';
import { useStore } from '@/lib/store';
import { t } from '@/lib/i18n';

const gb = (bytes?: number | null) => (bytes == null ? '—' : `${(bytes / 1024 ** 3).toFixed(1)} GB`);
const mb = (bytes?: number | null) => (bytes == null ? '—' : `${Math.round(bytes / 1024 ** 2)} MB`);

export default function Server() {
  const insets = useSafeAreaInsets();
  const { client, colors, current } = useStore();
  const server = useServerInfo(client);
  const stats = useServerStats(client, !!server?.isAdmin, 1000);

  const meters = stats
    ? [
        { label: 'CPU', pct: stats.cpu?.usage_percent ?? 0, detail: stats.load_average ? t('負荷 {v0}', { v0: stats.load_average.map((n) => n.toFixed(2)).join(' / ') }) : '', color: '#0E7C7B' },
        { label: t('メモリ'), pct: stats.memory?.used_percent ?? 0, detail: `${gb(stats.memory?.used_bytes)} / ${gb(stats.memory?.total_bytes)}`, color: '#2F6FB5' },
        { label: t('ディスク'), pct: stats.disk?.used_percent ?? 0, detail: `${gb(stats.disk?.used_bytes)} / ${gb(stats.disk?.total_bytes)}`, color: '#C27A1A' },
      ]
    : [];
  const jobs = stats?.sidekiq;
  const stuck = !!jobs && jobs.enqueued >= 1000;
  const warnings = meters.filter((m) => m.pct >= WARN_PERCENT).length + (stuck ? 1 : 0);

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 80 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('‹ 戻る')}</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{t('サーバーの状態')}</Text>
        <Text style={{ width: 80, textAlign: 'right', color: colors.accentText, fontSize: 11, fontWeight: '600' }}>{t('1秒ごと')}</Text>
      </View>

      {!server?.boyeodon ? (
        <View style={[styles.card, { backgroundColor: colors.raised, margin: 16, alignItems: 'center', gap: 10 }]}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{t('この機能は Boyeodon 専用です')}</Text>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' }}>{t('接続しているサーバー({domain})は Boyeodon ではないため、サーバーの状態を表示できません。', { domain: current?.domain ?? '' })}</Text>
        </View>
      ) : !server.isAdmin ? (
        <View style={[styles.card, { backgroundColor: colors.raised, margin: 16 }]}>
          <Text style={{ color: colors.muted, fontSize: 14 }}>{t('サーバーの状態は、管理者のアカウントでだけ見られます。')}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.card, styles.serverCard, { backgroundColor: colors.raised }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{server.title}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{current?.domain}</Text>
            </View>
            <Text style={[styles.version, { color: colors.accentText, backgroundColor: colors.accentSoft }]}>Boyeodon v{boyeodonVersion(server.version)}</Text>
          </View>

          {warnings > 0 && (
            <View style={[styles.card, { backgroundColor: '#FFF1E8', borderColor: '#F3C3A4', borderWidth: 1 }]}>
              <Text style={{ color: '#9A3412', fontWeight: '700', fontSize: 14 }}>⚠ {t('注意が必要な項目が {n} つあります', { n: warnings })}</Text>
            </View>
          )}

          <View style={[styles.card, { backgroundColor: colors.raised, gap: 16 }]}>
            {meters.map((m) => {
              const warn = m.pct >= WARN_PERCENT;
              return (
                <View key={m.label} style={{ gap: 7 }}>
                  <View style={styles.meterTop}>
                    <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{m.label}</Text>
                    <Text style={{ color: warn ? colors.warn : colors.text, fontWeight: '700', fontSize: 20, fontVariant: ['tabular-nums'] }}>{Math.round(m.pct)}%</Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: colors.track }]}>
                    <View style={[styles.fill, { width: `${Math.min(100, m.pct)}%`, backgroundColor: warn ? colors.warn : m.color }]} />
                  </View>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{m.detail}</Text>
                </View>
              );
            })}
          </View>

          {jobs && (
            <View style={[styles.card, { backgroundColor: colors.raised, gap: 10, borderWidth: stuck ? 1 : 0, borderColor: '#F3C3A4' }]}>
              <View style={styles.meterTop}>
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{t('ジョブ(Sidekiq)')}</Text>
                <Text style={{ color: stuck ? '#9A3412' : colors.accentText, fontSize: 12, fontWeight: '700' }}>{stuck ? t('詰まっています') : t('順調')}</Text>
              </View>
              <View style={styles.jobs}>
                {[
                  [t('待機中'), jobs.enqueued, stuck],
                  [t('再試行'), jobs.retries, false],
                  [t('失敗'), jobs.dead, false],
                  [t('処理/分'), jobs.processed_per_minute ?? '—', false],
                ].map(([label, value, bad]) => (
                  <View key={String(label)} style={{ flex: 1 }}>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>{label}</Text>
                    <Text style={{ color: bad ? colors.warn : colors.text, fontWeight: '700', fontSize: 17, fontVariant: ['tabular-nums'] }}>{typeof value === 'number' ? value.toLocaleString() : value}</Text>
                  </View>
                ))}
              </View>
              {jobs.default_latency_seconds > 60 && <Text style={{ color: colors.muted, fontSize: 12 }}>{t('いちばん古いジョブは {n} 分前から待っています。', { n: Math.round(jobs.default_latency_seconds / 60) })}</Text>}
            </View>
          )}

          <Text style={{ color: colors.muted, fontSize: 12, marginHorizontal: 4 }}>
            {t('データベース')} {gb(stats?.database_bytes)} ・ Redis {mb(stats?.redis_bytes)}
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52 },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { borderRadius: 20, padding: 16 },
  serverCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  version: { fontSize: 11, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, overflow: 'hidden' },
  meterTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  jobs: { flexDirection: 'row', gap: 6 },
});
