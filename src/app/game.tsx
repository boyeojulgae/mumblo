import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Boyeo } from '@/components/Boyeo';
import { BUBBLE_COLORS } from '@/lib/theme';
import { t } from '@/lib/i18n';
import { setupAudio } from '@/lib/sounds';

// もごもごキャッチ: catch everyone's mumbles, dodge the grey spam.
// Opened by tapping the version in Settings seven times.

type Bubble = { id: number; x: number; y: number; vy: number; bad: boolean; color: string };
type Pop = { id: number; x: number; y: number; text: string; color: string; life: number };
type Phase = 'ready' | 'playing' | 'over';

const BEST_KEY = 'mumblo.game.best';
const BOYEO_W = 80;
const BUBBLE = 54;

function MumbleBubble({ color, bad }: { color: string; bad: boolean }) {
  return (
    <Svg width={BUBBLE} height={60} viewBox="0 0 54 60">
      <Path d="M14 44 L10 58 L26 50 Z" fill={color} />
      <Circle cx={27} cy={26} r={24} fill={color} stroke="#FFFFFF" strokeWidth={3} />
      <Path d={bad ? 'M15 22 l6 8 l6 -8 l6 8 l6 -8' : 'M15 26 q3 -6 6 0 t6 0 t6 0 t6 0'} fill="none" stroke="#FFFFFF" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export default function Game() {
  const { width, height } = useWindowDimensions();
  const boyeoTop = height - 170;
  const [phase, setPhase] = useState<Phase>('ready');
  const [, setFrame] = useState(0);
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const g = useRef({ x: width / 2, bubbles: [] as Bubble[], pops: [] as Pop[], score: 0, lives: 3, t: 0, tilt: 0, id: 1 });
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Background music, looping for as long as the game is open (silent when the iPhone is on mute)
  const bgm = useAudioPlayer(require('../../assets/sounds/mogomogo_catch_bgm.m4a'));
  useEffect(() => {
    bgm.loop = true;
    bgm.volume = 0.6;
    setupAudio().then(() => bgm.play());
    // The music stops while Mumblo is in the background and comes back with it
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? bgm.play() : bgm.pause()));
    return () => sub.remove();
  }, [bgm]);

  useEffect(() => {
    AsyncStorage.getItem(BEST_KEY).then((v) => setBest(Number(v ?? 0)));
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  const tick = useCallback(() => {
    const s = g.current;
    s.t += 1;
    const every = Math.max(10, 30 - Math.floor(s.score / 2));
    if (s.t % every === 0) {
      const bad = Math.random() < Math.min(0.32, 0.12 + s.score / 150);
      s.bubbles.push({ id: s.id++, x: 32 + Math.random() * (width - 64), y: -60, vy: 3.2 + s.score * 0.06 + Math.random() * 1.4, bad, color: bad ? '#6B7676' : BUBBLE_COLORS[Math.floor(Math.random() * 5)] });
    }
    s.tilt *= 0.8;
    s.bubbles = s.bubbles.filter((b) => {
      b.y += b.vy;
      const caught = b.y + 50 >= boyeoTop + 14 && b.y + 30 <= boyeoTop + 84 && Math.abs(b.x - s.x) < 52;
      if (caught) {
        if (b.bad) {
          s.lives -= 1;
          s.tilt = 14;
          s.pops.push({ id: b.id, x: b.x, y: boyeoTop - 26, text: '♥ -1', color: '#F7B3A8', life: 24 });
        } else {
          s.score += 1;
          s.pops.push({ id: b.id, x: b.x, y: boyeoTop - 26, text: '+1', color: '#FFFFFF', life: 20 });
        }
        return false;
      }
      return b.y < height + 20;
    });
    s.pops = s.pops.filter((p) => ((p.y -= 2), (p.life -= 1) > 0));
    if (s.lives <= 0) {
      if (timer.current) clearInterval(timer.current);
      setPhase('over');
      setBest((b) => {
        const nb = s.score > b;
        setNewBest(nb);
        if (nb) AsyncStorage.setItem(BEST_KEY, String(s.score));
        return Math.max(b, s.score);
      });
    }
    setFrame((f) => f + 1);
  }, [boyeoTop, height, width]);

  const start = () => {
    g.current = { ...g.current, bubbles: [], pops: [], score: 0, lives: 3, t: 0, tilt: 0 };
    setNewBest(false);
    setPhase('playing');
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(tick, 33);
  };

  const move = (x: number) => {
    if (phase === 'playing') g.current.x = Math.max(40, Math.min(width - 40, x));
  };

  const s = g.current;
  return (
    <View style={styles.root} onStartShouldSetResponder={() => true} onResponderGrant={(e) => move(e.nativeEvent.pageX)} onResponderMove={(e) => move(e.nativeEvent.pageX)}>
      <View style={[styles.hill, { bottom: -120, backgroundColor: '#3FB57A' }]} />
      <View style={[styles.hill, { bottom: -150, backgroundColor: '#2E9A64' }]} />

      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityLabel={t('とじる')} style={styles.close}>
          <Text style={{ color: '#FFFFFF', fontSize: 20 }}>×</Text>
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.small}>{t('もごもご')}</Text>
          <Text style={styles.score}>{s.score}</Text>
        </View>
        <Text style={styles.hearts} accessibilityLabel={t('のこり {v0}', { v0: s.lives })}>
          {'♥'.repeat(Math.max(0, s.lives)) + '♡'.repeat(3 - Math.max(0, s.lives))}
        </Text>
      </View>

      {s.bubbles.map((b) => (
        <View key={b.id} style={{ position: 'absolute', left: b.x - BUBBLE / 2, top: b.y }} pointerEvents="none">
          <MumbleBubble color={b.color} bad={b.bad} />
        </View>
      ))}
      {s.pops.map((p) => (
        <Text key={`p${p.id}`} style={[styles.pop, { left: p.x - 14, top: p.y, color: p.color, opacity: Math.min(1, p.life / 10) }]}>
          {p.text}
        </Text>
      ))}

      <View style={{ position: 'absolute', left: s.x - BOYEO_W / 2, top: boyeoTop, transform: [{ rotate: `${(Math.sin(s.t / 2) * s.tilt).toFixed(1)}deg` }] }} pointerEvents="none">
        <Boyeo size={BOYEO_W} />
      </View>

      {phase !== 'playing' && (
        <View style={styles.overlay}>
          {phase === 'ready' ? (
            <>
              <Boyeo size={150} />
              <Text style={styles.title}>{t('もごもごキャッチ')}</Text>
              <Text style={styles.lead}>{t('指で boyeo くんを左右に動かして、\nみんなのもごもごを受け止めよう。\n灰色のスパムに当たると ♥ が減るよ。')}</Text>
              <Pressable onPress={start} style={styles.button}>
                <Text style={styles.buttonText}>{t('はじめる')}</Text>
              </Pressable>
              <Text style={styles.small}>{t('ベスト {n} もごもご', { n: best })}</Text>
            </>
          ) : (
            <>
              <Text style={styles.small}>{t('おしまい！')}</Text>
              <Text style={[styles.score, { fontSize: 64 }]}>{s.score}</Text>
              <Text style={styles.small}>{t('もごもご受け止めた')}</Text>
              <Text style={{ color: '#F2B544', fontWeight: '700', marginTop: 6 }}>{newBest ? t('ベストを更新！') : t('ベスト {v0} もごもご', { v0: best })}</Text>
              <Pressable onPress={start} style={styles.button}>
                <Text style={styles.buttonText}>{t('もう一度')}</Text>
              </Pressable>
              <Pressable onPress={() => router.back()} style={{ height: 44, justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>{t('設定に戻る')}</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0E7C7B', overflow: 'hidden' },
  hill: { position: 'absolute', left: -60, right: -60, height: 220, borderRadius: 999 },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 56, paddingHorizontal: 16, gap: 10 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.18)', alignItems: 'center', justifyContent: 'center' },
  small: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', opacity: 0.9 },
  score: { color: '#FFFFFF', fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  hearts: { width: 72, textAlign: 'right', fontSize: 20, color: '#F7B3A8', letterSpacing: 2 },
  pop: { position: 'absolute', fontSize: 18, fontWeight: '800' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,40,40,0.6)', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  title: { color: '#FFFFFF', fontSize: 32, fontWeight: '900' },
  lead: { color: '#FFFFFF', fontSize: 14, lineHeight: 24, textAlign: 'center', opacity: 0.92 },
  button: { marginTop: 10, height: 56, paddingHorizontal: 40, borderRadius: 28, backgroundColor: '#FFFFFF', justifyContent: 'center' },
  buttonText: { color: '#0B6B6A', fontSize: 18, fontWeight: '800' },
});
