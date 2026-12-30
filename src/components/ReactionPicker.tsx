import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Palette } from '@/lib/theme';
import { t } from '@/lib/i18n';

const DEFAULT_EMOJIS = ['👍', '🎉', '👀', '🙏', '😂', '❤️', '🔒', '😳', '🔥', '✨', '🍵', '🫠'];
const RECENT_KEY = 'mumblo.recentReactions';

export async function rememberReaction(name: string) {
  const saved = JSON.parse((await AsyncStorage.getItem(RECENT_KEY)) ?? '[]') as string[];
  const next = [name, ...saved.filter((e) => e !== name)].slice(0, 12);
  await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

type Props = {
  visible: boolean;
  canReact: boolean;
  colors: Palette;
  onPick: (emoji: string) => void;
  onFavourite: () => void;
  onClose: () => void;
};

// Long-press on a post: pick an emoji reaction (Boyeodon 1.0.1+), or just favourite
export function ReactionPicker({ visible, canReact, colors, onPick, onFavourite, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [recent, setRecent] = useState<string[]>(DEFAULT_EMOJIS);
  useEffect(() => {
    if (!visible) return;
    AsyncStorage.getItem(RECENT_KEY).then((v) => {
      const saved = v ? (JSON.parse(v) as string[]) : [];
      setRecent([...saved, ...DEFAULT_EMOJIS.filter((e) => !saved.includes(e))].slice(0, 12));
    });
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('とじる')} />
      <View style={[styles.sheet, { backgroundColor: colors.raised, paddingBottom: 16 + insets.bottom }]}>
        {canReact ? (
          <>
            <Text style={[styles.heading, { color: colors.muted }]}>{t('最近使ったもの')}</Text>
            <View style={styles.grid}>
              {recent.map((e) => (
                <Pressable key={e} onPress={() => onPick(e)} accessibilityLabel={t('{v0} でリアクション', { v0: e })} style={({ pressed }) => [styles.cell, { backgroundColor: pressed ? colors.accentSoft : colors.surface }]}>
                  <Text style={styles.cellEmoji}>{e}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <Text style={[styles.note, { color: colors.muted }]}>{t('このサーバーは絵文字のリアクションを送れません(Boyeodon 1.0.1 以上が必要です)。')}</Text>
        )}
        <Pressable onPress={onFavourite} style={[styles.favButton, { backgroundColor: colors.surface }]}>
          <Text style={[styles.favText, { color: colors.text }]}>{t('♡ お気に入りだけ')}</Text>
        </Pressable>
        {canReact && <Text style={[styles.note, { color: colors.muted }]}>{t('Boyeodon や Misskey では絵文字で、ほかのサーバーではお気に入りとして届きます。')}</Text>}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,20,20,0.45)' },
  sheet: { position: 'absolute', left: 12, right: 12, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12 },
  heading: { fontSize: 12, fontWeight: '600', marginHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: '15.3%', aspectRatio: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cellEmoji: { fontSize: 26 },
  favButton: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  favText: { fontSize: 15, fontWeight: '600' },
  note: { fontSize: 11, lineHeight: 17, marginHorizontal: 4 },
});
