import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PollView } from '@/components/PollView';
import { EmojiText, RichText } from '@/components/RichText';
import { t } from '@/lib/i18n';
import { relativeTime, type Reaction, type Status } from '@/lib/mastodon';
import { openProfile, openStatus, statusCache } from '@/lib/nav';
import { TEXT_SCALE, useStore } from '@/lib/store';
import type { Palette } from '@/lib/theme';

export { openProfile };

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

// Whether this post can be quoted by us (Mastodon 4.5+ tells us in quote_approval)
export const canQuote = (s: Status) => !!s.quote_approval && s.quote_approval.current_user !== 'denied' && (s.visibility === 'public' || s.visibility === 'unlisted');

export function openQuote(s: Status) {
  statusCache.set(s.id, s);
  router.push({ pathname: '/compose', params: { quoteId: s.id } });
}

// Boost button: ask "boost" or "quote", like X
export function boostMenu(wrapper: Status, boost: (s: Status) => void) {
  const s = wrapper.reblog ?? wrapper;
  const quotable = canQuote(s);
  const boostLabel = s.reblogged ? t('ブーストを取り消す') : t('ブーストする');
  const quoteLabel = quotable ? t('引用する') : t('引用できません');
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [boostLabel, quoteLabel, t('キャンセル')], cancelButtonIndex: 2, disabledButtonIndices: quotable ? [] : [1], destructiveButtonIndex: s.reblogged ? 0 : undefined },
      (i) => {
        if (i === 0) boost(wrapper);
        if (i === 1 && quotable) openQuote(s);
      },
    );
  } else {
    Alert.alert(t('ブースト'), undefined, [
      { text: t('キャンセル'), style: 'cancel' },
      ...(quotable ? [{ text: quoteLabel, onPress: () => openQuote(s) }] : []),
      { text: boostLabel, onPress: () => boost(wrapper) },
    ]);
  }
}

// The quoted post inside a quote
function QuoteBox({ status, colors }: { status: Status; colors: Palette }) {
  const q = status.quote;
  if (!q) return null;
  const inner = q.quoted_status;
  if (!inner || q.state !== 'accepted')
    return (
      <View style={[styles.quote, { borderColor: colors.chipLine }]}>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{q.state === 'pending' ? t('引用の承認を待っています') : t('引用元の投稿は表示できません')}</Text>
      </View>
    );
  const media = inner.media_attachments.filter((m) => m.type === 'image' || m.type === 'gifv');
  return (
    <Pressable onPress={() => openStatus(inner)} style={({ pressed }) => [styles.quote, { borderColor: colors.chipLine, backgroundColor: pressed ? colors.chip : 'transparent' }]}>
      <View style={styles.quoteHead}>
        <Image source={inner.account.avatar_static} style={styles.quoteAvatar} />
        <EmojiText text={inner.account.display_name || inner.account.username} emojis={inner.account.emojis} size={14} style={{ color: colors.text, fontWeight: '700', fontSize: 13, flexShrink: 1 }} numberOfLines={1} />
        <Text style={{ color: colors.muted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
          @{inner.account.acct}
        </Text>
      </View>
      {inner.spoiler_text ? <Text style={{ color: colors.accentText, fontSize: 13 }}>⚠ {inner.spoiler_text}</Text> : null}
      <RichText html={inner.content} emojis={inner.emojis} mentions={inner.mentions} linkColor={colors.accentText} style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} numberOfLines={6} emojiSize={17} onPress={() => openStatus(inner)} />
      {media[0] && <Image source={media[0].preview_url ?? media[0].url} style={[styles.quoteMedia, { backgroundColor: colors.media }]} contentFit="cover" />}
    </Pressable>
  );
}

function fullTime(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

type Props = {
  status: Status;
  colors: Palette;
  onFavourite: (s: Status) => void;
  onBoost: (s: Status) => void;
  onBookmark: (s: Status) => void;
  onLongPress: (s: Status) => void;
  // The post itself on its detail screen: bigger, with the full date and counts
  detail?: boolean;
};

export const StatusCard = memo(function StatusCard({ status: wrapper, colors, onFavourite, onBoost, onBookmark, onLongPress, detail }: Props) {
  const { settings } = useStore();
  const scale = TEXT_SCALE[settings.textSize] * (detail ? 1.1 : 1);
  const status = wrapper.reblog ?? wrapper;
  const a = status.account;
  const reactions = status.reactions ?? [];
  const myReaction = status.my_reaction?.name;
  // Remote posts have no reaction counts; still show the user's own reaction
  const shownAll = reactions.length > 0 ? reactions : myReaction ? [{ name: myReaction, count: 1, url: status.my_reaction?.url }] : [];
  const shown = settings.showReactions ? shownAll : [];
  const media = status.media_attachments.filter((m) => m.type === 'image' || m.type === 'gifv');
  const open = detail ? undefined : () => openStatus(wrapper);
  const name = a.display_name || a.username;

  return (
    <Pressable onPress={open} onLongPress={() => onLongPress(wrapper)} delayLongPress={350} style={({ pressed }) => [styles.card, { borderBottomColor: colors.line, backgroundColor: pressed && open ? colors.surface : 'transparent' }]}>
      {wrapper.reblog && (
        <Text style={[styles.boostedBy, { color: colors.muted }]} numberOfLines={1}>
          ↻ {t('{name} さんがブースト', { name: wrapper.account.display_name || wrapper.account.username })}
        </Text>
      )}
      <View style={styles.row}>
        <Pressable onPress={() => openProfile(a.id)} hitSlop={4} accessibilityLabel={t('{name} のプロフィール', { name })}>
          <Image source={a.avatar_static} style={styles.avatar} />
        </Pressable>
        <View style={styles.body}>
          <View style={styles.header}>
            <EmojiText text={name} emojis={a.emojis} size={16 * scale} style={[styles.name, { color: colors.text, fontSize: 15 * scale }]} numberOfLines={1} />
            <Text style={[styles.handle, { color: colors.muted }]} numberOfLines={1}>
              @{a.acct}
            </Text>
            {!detail && <Text style={[styles.time, { color: colors.muted }]}>{relativeTime(status.created_at)}</Text>}
          </View>
          {status.spoiler_text ? <Text style={[styles.cw, { color: colors.accentText }]}>⚠ {status.spoiler_text}</Text> : null}
          {status.content ? (
            <RichText
              html={status.content}
              emojis={status.emojis}
              mentions={status.mentions}
              linkColor={colors.accentText}
              emojiSize={20 * scale}
              style={[styles.text, { color: colors.text, fontSize: 15 * scale, lineHeight: 23 * scale }]}
              onPress={open}
            />
          ) : null}
          {media.length > 0 && (
            <View style={styles.mediaRow}>
              {media.slice(0, 4).map((m) => (
                <Image
                  key={m.id}
                  source={m.preview_url ?? m.url}
                  style={[styles.media, { backgroundColor: colors.media, width: media.length === 1 ? '100%' : '49%', height: detail && media.length === 1 ? 240 : 140 }]}
                  contentFit="cover"
                  blurRadius={status.sensitive && settings.sensitiveMedia === 'blur' ? 40 : 0}
                  accessibilityLabel={m.description ?? t('画像')}
                />
              ))}
            </View>
          )}
          {status.poll && <PollView poll={status.poll} colors={colors} />}
          <QuoteBox status={status} colors={colors} />
          {shown.length > 0 && (
            <View style={styles.chips}>
              {shown.map((r) => (
                <ReactionChip key={r.name} reaction={r} mine={r.name === myReaction} colors={colors} />
              ))}
            </View>
          )}
          {detail && (
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {fullTime(status.created_at)}
              {`  ·  ${t('ブースト {n}', { n: status.reblogs_count })}  ·  ${t('お気に入り {n}', { n: status.favourites_count })}${status.quotes_count ? `  ·  ${t('引用 {n}', { n: status.quotes_count })}` : ''}`}
            </Text>
          )}
          <View style={styles.actions}>
            <Pressable accessibilityLabel={t('返信')} hitSlop={8} style={styles.action} onPress={() => router.push({ pathname: '/compose', params: { replyTo: status.id, replyAcct: a.acct } })}>
              <Icon d={ICONS.reply} color={colors.muted} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.replies_count}</Text>
            </Pressable>
            <Pressable accessibilityLabel={t('ブースト')} hitSlop={8} style={styles.action} onPress={() => boostMenu(wrapper, onBoost)}>
              <Icon d={ICONS.boost} color={status.reblogged ? colors.accentText : colors.muted} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.reblogs_count}</Text>
            </Pressable>
            <Pressable accessibilityLabel={t('お気に入り')} hitSlop={8} style={styles.action} onPress={() => onFavourite(wrapper)}>
              <Icon d={ICONS.fav} color={status.favourited ? '#C2417A' : colors.muted} filled={status.favourited} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.favourites_count}</Text>
            </Pressable>
            <Pressable accessibilityLabel={t('ブックマーク')} hitSlop={8} style={styles.action} onPress={() => onBookmark(wrapper)}>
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
  quote: { borderWidth: 1, borderRadius: 14, padding: 10, gap: 5 },
  quoteHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quoteAvatar: { width: 20, height: 20, borderRadius: 6 },
  quoteMedia: { height: 110, borderRadius: 10, width: '100%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1 },
  emoji: { fontSize: 15 },
  customEmoji: { width: 18, height: 18 },
  chipCount: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', paddingRight: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36 },
  count: { fontSize: 13 },
});
