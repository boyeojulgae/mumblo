import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { Poll } from '@/lib/mastodon';
import { useStore } from '@/lib/store';
import type { Palette } from '@/lib/theme';

function timeLeft(iso: string | null) {
  if (!iso) return '';
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  if (s <= 0) return t('終了');
  if (s < 3600) return t('残り{n}分', { n: Math.ceil(s / 60) });
  if (s < 86400) return t('残り{n}時間', { n: Math.ceil(s / 3600) });
  return t('残り{n}日', { n: Math.ceil(s / 86400) });
}

export function PollView({ poll: initial, colors }: { poll: Poll; colors: Palette }) {
  const { client } = useStore();
  const [poll, setPoll] = useState(initial);
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => setPoll(initial), [initial]);
  const done = poll.expired || !!poll.voted;
  const total = poll.multiple ? poll.voters_count ?? poll.votes_count : poll.votes_count;

  const vote = async (choices: number[]) => {
    if (!client || !choices.length) return;
    tap();
    try {
      setPoll(await client.vote(poll.id, choices));
      setPicked([]);
    } catch (e) {
      Alert.alert(t('うまくいきませんでした'), e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={styles.root}>
      {poll.options.map((o, i) => {
        const pct = total ? Math.round(((o.votes_count ?? 0) / total) * 100) : 0;
        const mine = poll.own_votes?.includes(i);
        const on = picked.includes(i);
        if (done)
          return (
            <View key={i} style={[styles.result, { backgroundColor: colors.chip }]}>
              <View style={[styles.bar, { width: `${pct}%`, backgroundColor: mine ? colors.accentLine : colors.chipLine }]} />
              <Text style={{ color: colors.text, fontWeight: '700', width: 44 }}>{pct}%</Text>
              <Text style={{ color: colors.text, flex: 1 }} numberOfLines={2}>
                {o.title}
                {mine ? ' ✓' : ''}
              </Text>
            </View>
          );
        return (
          <Pressable
            key={i}
            onPress={() => (poll.multiple ? setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i])) : vote([i]))}
            style={[styles.option, { borderColor: on ? colors.accent : colors.chipLine, backgroundColor: on ? colors.accentSoft : 'transparent' }]}
          >
            <Text style={{ color: colors.text }}>{o.title}</Text>
          </Pressable>
        );
      })}
      <View style={styles.footer}>
        <Text style={{ color: colors.muted, fontSize: 12, flex: 1 }}>
          {t('{n}人', { n: total ?? 0 })} · {timeLeft(poll.expires_at)}
        </Text>
        {!done && poll.multiple && (
          <Pressable onPress={() => vote(picked)} disabled={!picked.length} style={[styles.voteBtn, { backgroundColor: picked.length ? colors.accent : colors.chip }]}>
            <Text style={{ color: picked.length ? colors.onAccent : colors.muted, fontWeight: '700', fontSize: 13 }}>{t('投票する')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  option: { minHeight: 40, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, justifyContent: 'center' },
  result: { minHeight: 40, borderRadius: 12, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, overflow: 'hidden', gap: 6 },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  footer: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
  voteBtn: { paddingHorizontal: 14, height: 30, borderRadius: 15, justifyContent: 'center' },
});
