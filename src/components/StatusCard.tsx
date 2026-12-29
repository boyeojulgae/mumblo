import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { htmlToText, relativeTime, type Reaction, type Status } from '@/lib/mastodon';
import { TEXT_SCALE, useStore } from '@/lib/store';
import type { Palette } from '@/lib/theme';

export const openProfile = (id: string) => router.push({ pathname: '/profile/[id]', params: { id } });

const ICONS = {
  reply: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z',
  boost: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  fav: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
};

function Icon({ d, color, filled }: { d: string; color: string; filled?: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d={d} fill={filled ? color : 'none'} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ReactionChip({ reaction, mine, colors }: { reaction: Reaction; mine: boolean; colors: Palette }) {
  return (
    <View style={[styles.chip, { backgroundColor: mine ? colors.accentSoft : colors.chip, borderColor: mine ? colors.accentLine : colors.chipLine }]} accessibilityLabel={`${reaction.name} ${reaction.count}`}>
      {reaction.url ? <Image source={reaction.url} style={styles.customEmoji} contentFit="contain" /> : <Text style={styles.emoji}>{reaction.name}</Text>}
      <Text style={[styles.chipCount, { color: colors.text }]}>{reaction.count}</Text>
    </View>
  );
}

type Props = {
  status: Status;
  colors: Palette;
  onFavourite: (s: Status) => void;
  onBoost: (s: Status) => void;
  onBookmark: (s: Status) => void;
  onLongPress: (s: Status) => void;
};

export const StatusCard = memo(function StatusCard({ status: wrapper, colors, onFavourite, onBoost, onBookmark, onLongPress }: Props) {
  const { settings } = useStore();
  const scale = TEXT_SCALE[settings.textSize];
  const status = wrapper.reblog ?? wrapper;
  const a = status.account;
  const text = htmlToText(status.content);
  const reactions = status.reactions ?? [];
  const myReaction = status.my_reaction?.name;
  // Remote posts have no reaction counts; still show the user's own reaction
  const shownAll = reactions.length > 0 ? reactions : myReaction ? [{ name: myReaction, count: 1, url: status.my_reaction?.url }] : [];
  const shown = settings.showReactions ? shownAll : [];
  const media = status.media_attachments.filter((m) => m.type === 'image' || m.type === 'gifv');

  return (
    <Pressable onLongPress={() => onLongPress(wrapper)} delayLongPress={350} style={[styles.card, { borderBottomColor: colors.line }]}>
      {wrapper.reblog && (
        <Text style={[styles.boostedBy, { color: colors.muted }]} numberOfLines={1}>
          ↻ {wrapper.account.display_name || wrapper.account.username} さんがブースト
        </Text>
      )}
      <View style={styles.row}>
        <Pressable onPress={() => openProfile(a.id)} hitSlop={4} accessibilityLabel={`${a.display_name || a.username} のプロフィール`}>
          <Image source={a.avatar_static} style={styles.avatar} />
        </Pressable>
        <View style={styles.body}>
          <View style={styles.header}>
            <Text style={[styles.name, { color: colors.text, fontSize: 15 * scale }]} numberOfLines={1}>
              {a.display_name || a.username}
            </Text>
            <Text style={[styles.handle, { color: colors.muted }]} numberOfLines={1}>
              @{a.acct}
            </Text>
            <Text style={[styles.time, { color: colors.muted }]}>{relativeTime(status.created_at)}</Text>
          </View>
          {status.spoiler_text ? <Text style={[styles.cw, { color: colors.accentText }]}>⚠ {status.spoiler_text}</Text> : null}
          {text ? (
            <Text style={[styles.text, { color: colors.text, fontSize: 15 * scale, lineHeight: 23 * scale }]} selectable>
              {text}
            </Text>
          ) : null}
          {media.length > 0 && (
            <View style={styles.mediaRow}>
              {media.slice(0, 4).map((m) => (
                <Image
                  key={m.id}
                  source={m.preview_url ?? m.url}
                  style={[styles.media, { backgroundColor: colors.media, width: media.length === 1 ? '100%' : '49%' }]}
                  contentFit="cover"
                  blurRadius={status.sensitive && settings.sensitiveMedia === 'blur' ? 40 : 0}
                  accessibilityLabel={m.description ?? '画像'}
                />
              ))}
            </View>
          )}
          {shown.length > 0 && (
            <View style={styles.chips}>
              {shown.map((r) => (
                <ReactionChip key={r.name} reaction={r} mine={r.name === myReaction} colors={colors} />
              ))}
            </View>
          )}
          <View style={styles.actions}>
            <Pressable accessibilityLabel="返信" hitSlop={8} style={styles.action} onPress={() => router.push({ pathname: '/compose', params: { replyTo: status.id, replyAcct: a.acct } })}>
              <Icon d={ICONS.reply} color={colors.muted} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.replies_count}</Text>
            </Pressable>
            <Pressable accessibilityLabel="ブースト" hitSlop={8} style={styles.action} onPress={() => onBoost(wrapper)}>
              <Icon d={ICONS.boost} color={status.reblogged ? colors.accentText : colors.muted} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.reblogs_count}</Text>
            </Pressable>
            <Pressable accessibilityLabel="お気に入り" hitSlop={8} style={styles.action} onPress={() => onFavourite(wrapper)}>
              <Icon d={ICONS.fav} color={status.favourited ? '#C2417A' : colors.muted} filled={status.favourited} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.favourites_count}</Text>
            </Pressable>
            <Pressable accessibilityLabel="ブックマーク" hitSlop={8} style={styles.action} onPress={() => onBookmark(wrapper)}>
              <Icon d={ICONS.bookmark} color={status.bookmarked ? colors.accentText : colors.muted} filled={status.bookmarked} />
            </Pressable>
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  boostedBy: { fontSize: 12, marginLeft: 56, marginBottom: 4 },
  row: { flexDirection: 'row', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 12 },
  body: { flex: 1, minWidth: 0, gap: 6 },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  name: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  handle: { fontSize: 13, flex: 1 },
  time: { fontSize: 13 },
  cw: { fontSize: 14, fontWeight: '600' },
  text: { fontSize: 15, lineHeight: 23 },
  mediaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  media: { height: 140, borderRadius: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1 },
  emoji: { fontSize: 15 },
  customEmoji: { width: 18, height: 18 },
  chipCount: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', paddingRight: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36 },
  count: { fontSize: 13 },
});
