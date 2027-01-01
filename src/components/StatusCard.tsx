import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { memo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { showMedia } from '@/components/MediaViewer';
import { PollView } from '@/components/PollView';
import { showPrompt } from '@/components/Prompt';
import { showSheet } from '@/components/Sheet';
import { EmojiText, RichText } from '@/components/RichText';
import { emitStatusChange } from '@/lib/events';
import { select, success, tap } from '@/lib/haptics';
import { lang, t } from '@/lib/i18n';
import { ApiError, htmlToText, relativeTime, type Client, type MediaAttachment, type Reaction, type Status, type Translation } from '@/lib/mastodon';
import { openProfile, openStatus, statusCache } from '@/lib/nav';
import { TEXT_SCALE, useStore } from '@/lib/store';
import type { Palette } from '@/lib/theme';

export { openProfile };

const ICONS = {
  reply: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z',
  boost: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  fav: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};

function Icon({ d, color, filled, bold }: { d: string; color: string; filled?: boolean; bold?: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d={d} fill={filled ? color : 'none'} stroke={color} strokeWidth={bold ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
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

// Boost button: a menu slides up asking "boost" or "quote", like X
export function boostMenu(wrapper: Status, boost: (s: Status) => void, myId?: string) {
  const s = wrapper.reblog ?? wrapper;
  const quotable = canQuote(s);
  // Mastodon only lets public and unlisted posts be boosted (and your own followers-only ones)
  const boostable = s.visibility === 'public' || s.visibility === 'unlisted' || (s.visibility === 'private' && s.account.id === myId);
  showSheet({
    items: [
      { label: s.reblogged ? t('ブーストを取り消す') : t('ブーストする'), sub: boostable || s.reblogged ? undefined : t('この投稿はブーストできません'), icon: s.reblogged ? 'unboost' : 'boost', danger: !!s.reblogged, disabled: !boostable && !s.reblogged, onPress: () => boost(wrapper) },
      { label: t('引用する'), sub: quotable ? undefined : t('この投稿は引用できません'), icon: 'quote', disabled: !quotable, onPress: () => openQuote(s) },
    ],
  });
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
      {media[0] && (
        <Pressable onPress={() => showMedia(media, 0)}>
          <Image source={media[0].preview_url ?? media[0].url} style={[styles.quoteMedia, { backgroundColor: colors.media }]} contentFit="cover" />
        </Pressable>
      )}
    </Pressable>
  );
}

// Shown media: pictures, GIFs and videos (audio and unknown files are left out)
const SHOWN_MEDIA = new Set(['image', 'gifv', 'video']);

// One picture in a post. Three looks that never get mixed up:
// - sensitive and hidden: blurred, with a "sensitive" label; the first tap shows it
// - still loading: plain background and a small spinner (never blurred)
// - failed to load: a message and "tap to retry"
function MediaThumb({ m, height, hidden, colors, onPress, onReveal }: { m: MediaAttachment; height: number; hidden: boolean; colors: Palette; onPress: () => void; onReveal: () => void }) {
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const src = m.preview_url ?? m.url;
  const retry = () => (tap(), setState('loading'), setAttempt((n) => n + 1));
  return (
    <Pressable
      onPress={hidden ? () => (tap(), onReveal()) : state === 'failed' ? retry : onPress}
      style={{ width: '100%' }}
      accessibilityRole={hidden ? 'button' : 'imagebutton'}
      accessibilityLabel={hidden ? t('センシティブな内容。押すと表示します') : (m.description ?? (m.type === 'video' ? t('動画') : t('画像')))}
    >
      <Image
        key={attempt}
        source={src ? { uri: src, cacheKey: attempt ? `${src}#${attempt}` : undefined } : undefined}
        style={[styles.media, { backgroundColor: colors.media, width: '100%', height }]}
        contentFit="cover"
        blurRadius={hidden ? 45 : 0}
        transition={150}
        onLoad={() => setState('ok')}
        onError={() => setState('failed')}
      />
      {state === 'loading' && !hidden && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          <ActivityIndicator color={colors.muted} />
        </View>
      )}
      {state === 'failed' && !hidden && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { gap: 2 }]}>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{t('画像を読み込めませんでした')}</Text>
          <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '600' }}>⟳ {t('タップで再読み込み')}</Text>
        </View>
      )}
      {hidden && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, styles.sensitive]}>
          <View style={styles.sensitivePill}>
            <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>⚠ {t('センシティブな内容')}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '600', marginTop: 2 }}>{t('タップで表示')}</Text>
          </View>
        </View>
      )}
      {!hidden && state !== 'failed' && (m.type === 'video' || m.type === 'gifv') && (
        <View pointerEvents="none" style={styles.playBadge}>
          <Text style={{ color: '#fff', fontSize: m.type === 'video' ? 16 : 11, fontWeight: '800' }}>{m.type === 'video' ? '▶' : 'GIF'}</Text>
        </View>
      )}
    </Pressable>
  );
}

// "⋯" on a post: translate, copy or share the link, and for your own posts edit or delete
function moreMenu(s: Status, opts: { client: Client | null; mine: boolean; mentionsMe: boolean; translated: boolean; onTranslate: () => void; onOriginal: () => void }) {
  const link = s.url ?? s.uri;
  const foreign = !!s.content && (!s.language || !s.language.startsWith(lang()));
  showSheet({
    items: [
      ...(opts.translated ? [{ label: t('原文を表示'), onPress: opts.onOriginal }] : foreign ? [{ label: t('翻訳する'), onPress: opts.onTranslate }] : []),
      { label: t('お気に入りした人 ({n})', { n: s.favourites_count }), onPress: () => router.push({ pathname: '/people', params: { kind: 'favourited', id: s.id } }) },
      { label: t('ブーストした人 ({n})', { n: s.reblogs_count }), onPress: () => router.push({ pathname: '/people', params: { kind: 'reblogged', id: s.id } }) },
      { label: t('本文をコピー'), onPress: () => Clipboard.setStringAsync(htmlToText(s.content)).then(() => success()) },
      { label: t('リンクをコピー'), onPress: () => Clipboard.setStringAsync(link).then(() => success()) },
      ...(opts.mine || opts.mentionsMe
        ? [
            {
              label: s.muted ? t('この会話の通知を再開') : t('この会話の通知を止める'),
              onPress: () =>
                opts.client
                  ?.muteConversation(s.id, !s.muted)
                  .then((x) => (success(), emitStatusChange({ kind: 'edited', status: x })))
                  .catch((e) => Alert.alert(t('うまくいきませんでした'), e instanceof Error ? e.message : String(e))),
            },
          ]
        : []),
      ...(opts.mine && (s.visibility === 'public' || s.visibility === 'unlisted')
        ? [
            {
              label: s.pinned ? t('プロフィールへの固定を外す') : t('プロフィールに固定する'),
              onPress: () =>
                opts.client
                  ?.pin(s.id, !s.pinned)
                  .then((x) => (success(), emitStatusChange({ kind: 'edited', status: x })))
                  .catch((e) => Alert.alert(t('うまくいきませんでした'), e instanceof Error ? e.message : String(e))),
            },
          ]
        : []),
      { label: t('共有…'), onPress: () => Share.share({ url: link, message: link }) },
      ...(!opts.mine
        ? [
            {
              label: t('この投稿を報告'),
              danger: true,
              onPress: () =>
                showPrompt({
                  title: t('投稿を報告'),
                  message: t('サーバーの管理者に送られます。理由を書いてください。'),
                  okLabel: t('報告する'),
                  danger: true,
                  multiline: true,
                  onOk: (v) =>
                    opts.client
                      ?.report(s.account.id, v, [s.id])
                      .then(() => (success(), Alert.alert(t('報告を送りました'))))
                      .catch((e) => Alert.alert(t('送れませんでした'), e instanceof Error ? e.message : String(e))),
                }),
            },
          ]
        : []),
      ...(opts.mine
        ? [
            { label: t('編集'), icon: 'quote' as const, onPress: () => (statusCache.set(s.id, s), router.push({ pathname: '/compose', params: { editId: s.id } })) },
            {
              label: t('削除'),
              danger: true,
              onPress: () =>
                Alert.alert(t('この投稿を削除しますか？'), t('削除すると元に戻せません。'), [
                  { text: t('キャンセル'), style: 'cancel' },
                  {
                    text: t('削除'),
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        await opts.client?.deleteStatus(s.id);
                        success();
                        emitStatusChange({ kind: 'deleted', id: s.id });
                        if (router.canGoBack() && openOnDetail === s.id) router.back();
                      } catch (e) {
                        Alert.alert(t('削除できませんでした'), e instanceof Error ? e.message : String(e));
                      }
                    },
                  },
                ]),
            },
          ]
        : []),
    ],
  });
}
// The detail screen sets this, so deleting the post there also closes the screen
export let openOnDetail: string | null = null;
export function setOpenOnDetail(id: string | null) {
  openOnDetail = id;
}

// Everyone in the conversation except me: the author first, then the people they mentioned
function replyAccts(s: Status, me?: string) {
  const people = [s.account, ...(s.mentions ?? [])].filter((p) => p.id !== me).map((p) => p.acct);
  return [...new Set(people)].join(' ');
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
  const { settings, current, client } = useStore();
  const [translation, setTranslation] = useState<Translation | null>(null);
  const [translating, setTranslating] = useState(false);
  const [showFiltered, setShowFiltered] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [cwOpen, setCwOpen] = useState(settings.expandSpoilers);
  const scale = TEXT_SCALE[settings.textSize] * (detail ? 1.1 : 1);
  const status = wrapper.reblog ?? wrapper;
  const a = status.account;
  const reactions = status.reactions ?? [];
  const myReaction = status.my_reaction?.name;
  // Remote posts have no reaction counts; still show the user's own reaction
  const shownAll = reactions.length > 0 ? reactions : myReaction ? [{ name: myReaction, count: 1, url: status.my_reaction?.url }] : [];
  const shown = settings.showReactions ? shownAll : [];
  const media = status.media_attachments.filter((m) => SHOWN_MEDIA.has(m.type));
  const open = detail ? undefined : () => openStatus(wrapper);
  const name = a.display_name || a.username;
  const mine = !!current && a.id === current.id;
  const bodyHidden = !!status.spoiler_text && !cwOpen;
  const sensitiveHidden = status.sensitive && settings.sensitiveMedia === 'blur' && !revealed;

  if (wrapper._deleted || status._deleted) return null;
  // Keyword filters set on the server: "hide" drops the post, "warn" folds it away
  const filters = status.filtered ?? wrapper.filtered ?? [];
  if (filters.some((f) => f.filter.filter_action === 'hide')) return null;
  if (!detail && filters.length > 0 && !showFiltered)
    return (
      <Pressable onPress={() => (tap(), setShowFiltered(true))} style={[styles.card, styles.filtered, { borderBottomColor: colors.line }]} accessibilityRole="button" accessibilityHint={t('押すと表示します')}>
        <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
          {t('フィルター「{name}」に一致しました', { name: filters.map((f) => f.filter.title).join('、') })}
        </Text>
        <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: '600' }}>{t('表示する')}</Text>
      </Pressable>
    );

  const translate = async () => {
    if (!client) return;
    setTranslating(true);
    try {
      setTranslation(await client.translate(status.id, lang()));
    } catch (e) {
      Alert.alert(t('翻訳できませんでした'), e instanceof ApiError && (e.status === 404 || e.status === 503) ? t('このサーバーでは翻訳が使えないか、この投稿は翻訳できません。') : e instanceof Error ? e.message : String(e));
    } finally {
      setTranslating(false);
    }
  };
  const more = () => moreMenu(status, { client, mine, mentionsMe: !!current && !!status.mentions?.some((x) => x.id === current.id), translated: !!translation, onTranslate: translate, onOriginal: () => setTranslation(null) });

  return (
    <Pressable
      onPress={open}
      onLongPress={() => onLongPress(wrapper)}
      delayLongPress={350}
      // Not one big button: VoiceOver (and tests) must reach reply, boost, favourite and links inside
      accessible={false}
      style={({ pressed }) => [styles.card, { borderBottomColor: colors.line, backgroundColor: pressed && open ? colors.surface : 'transparent' }]}>
      {wrapper.reblog && (
        <Text style={[styles.boostedBy, { color: colors.muted }]} numberOfLines={1}>
          ↻ {t('{name} さんがブースト', { name: wrapper.account.display_name || wrapper.account.username })}
        </Text>
      )}
      {status.pinned && !wrapper.reblog && !detail && (
        <Text style={[styles.boostedBy, { color: colors.muted }]} numberOfLines={1}>
          📌 {t('固定された投稿')}
        </Text>
      )}
      <View style={styles.row}>
        <Pressable onPress={() => openProfile(a.id)} style={styles.avatarLink} accessibilityLabel={t('{name} のプロフィール', { name })}>
          <Image source={a.avatar_static} style={styles.avatar} />
        </Pressable>
        <View style={styles.body}>
          <View style={styles.header}>
            <Pressable onPress={() => openProfile(a.id)} style={styles.nameLink} hitSlop={{ top: 6, bottom: 6 }}>
              <EmojiText text={name} emojis={a.emojis} size={16 * scale} style={[styles.name, { color: colors.text, fontSize: 15 * scale }]} numberOfLines={1} />
              <Text style={[styles.handle, { color: colors.muted }]} numberOfLines={1}>
                @{a.acct}
              </Text>
            </Pressable>
            {!detail && (
              <Text style={[styles.time, { color: colors.muted }]}>
                {status.edited_at ? `${t('編集済み')} · ` : ''}
                {relativeTime(status.created_at)}
              </Text>
            )}
          </View>
          {status.spoiler_text ? (
            <View style={styles.cwRow}>
              <Text style={[styles.cw, { color: colors.accentText, flexShrink: 1 }]}>⚠ {translation?.spoiler_text || status.spoiler_text}</Text>
              <Pressable onPress={() => (tap(), setCwOpen((o) => !o))} hitSlop={8} style={[styles.cwBtn, { borderColor: colors.line }]} accessibilityRole="button">
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{cwOpen ? t('たたむ') : t('続きを読む')}</Text>
              </Pressable>
            </View>
          ) : null}
          {bodyHidden ? null : status.content ? (
            <RichText
              html={translation?.content ?? status.content}
              emojis={status.emojis}
              mentions={status.mentions}
              linkColor={colors.accentText}
              emojiSize={20 * scale}
              style={[styles.text, { color: colors.text, fontSize: 15 * scale, lineHeight: 23 * scale }]}
              onPress={open}
            />
          ) : null}
          {(translation || translating) && (
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {translating ? t('翻訳しています…') : t('{lang} から翻訳 ({provider})', { lang: translation!.detected_source_language, provider: translation!.provider })}
              {translation && (
                <Text onPress={() => setTranslation(null)} style={{ color: colors.accentText }}>
                  {'  '}
                  {t('原文を表示')}
                </Text>
              )}
            </Text>
          )}
          {!bodyHidden && media.length > 0 && (
            <View style={styles.mediaRow}>
              {media.slice(0, 4).map((m, i) => (
                <View key={m.id} style={{ width: media.length === 1 ? '100%' : '49%' }}>
                  <MediaThumb
                    m={m}
                    height={detail && media.length === 1 ? 240 : 140}
                    hidden={sensitiveHidden}
                    colors={colors}
                    onPress={() => showMedia(media, i)}
                    onReveal={() => setRevealed(true)}
                  />
                </View>
              ))}
              {status.sensitive && settings.sensitiveMedia === 'blur' && revealed && (
                <Pressable onPress={() => (tap(), setRevealed(false))} hitSlop={8} style={styles.hideAgain} accessibilityRole="button" accessibilityLabel={t('もう一度隠す')}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{t('隠す')}</Text>
                </Pressable>
              )}
            </View>
          )}
          {bodyHidden && (media.length > 0 || status.poll) && (
            <Text style={{ color: colors.muted, fontSize: 12 }}>{[media.length ? t('画像 {n}枚', { n: media.length }) : '', status.poll ? t('アンケート') : ''].filter(Boolean).join(' · ')}</Text>
          )}
          {!bodyHidden && status.poll && <PollView poll={status.poll} colors={colors} />}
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
              {'  ·  '}
              <Text onPress={() => router.push({ pathname: '/people', params: { kind: 'reblogged', id: status.id } })} style={{ textDecorationLine: 'underline' }}>
                {t('ブースト {n}', { n: status.reblogs_count })}
              </Text>
              {'  ·  '}
              <Text onPress={() => router.push({ pathname: '/people', params: { kind: 'favourited', id: status.id } })} style={{ textDecorationLine: 'underline' }}>
                {t('お気に入り {n}', { n: status.favourites_count })}
              </Text>
              {status.quotes_count ? `  ·  ${t('引用 {n}', { n: status.quotes_count })}` : ''}
              {status.edited_at ? (
                <>
                  {'  ·  '}
                  <Text onPress={() => router.push({ pathname: '/history', params: { id: status.id } })} style={{ color: colors.accentText }}>
                    {t('編集履歴')}
                  </Text>
                </>
              ) : null}
            </Text>
          )}
          <View style={styles.actions}>
            <Pressable accessibilityLabel={t('返信')} hitSlop={8} style={styles.action} onPress={() => router.push({ pathname: '/compose', params: { replyTo: status.id, replyAcct: replyAccts(status, current?.id), replyVisibility: status.visibility } })}>
              <Icon d={ICONS.reply} color={colors.muted} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.replies_count}</Text>
            </Pressable>
            <Pressable
              accessibilityLabel={t('ブースト')}
              accessibilityHint={t('長押しでブーストした人を見る')}
              hitSlop={8}
              style={styles.action}
              onPress={() => boostMenu(wrapper, onBoost, current?.id)}
              onLongPress={() => (select(), router.push({ pathname: '/people', params: { kind: 'reblogged', id: status.id } }))}
              delayLongPress={300}
            >
              <Icon d={ICONS.boost} color={status.reblogged ? colors.accentText : colors.muted} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.reblogs_count}</Text>
            </Pressable>
            {/* Emoji reactions still open by long-pressing the post itself */}
            <Pressable
              accessibilityLabel={t('お気に入り')}
              accessibilityHint={t('長押しでお気に入りした人を見る')}
              hitSlop={8}
              style={styles.action}
              onPress={() => onFavourite(wrapper)}
              onLongPress={() => (select(), router.push({ pathname: '/people', params: { kind: 'favourited', id: status.id } }))}
              delayLongPress={300}
            >
              <Icon d={ICONS.fav} color={status.favourited ? '#C2417A' : colors.muted} filled={status.favourited} />
              <Text style={[styles.count, { color: colors.muted }]}>{status.favourites_count}</Text>
            </Pressable>
            <Pressable accessibilityLabel={t('ブックマーク')} hitSlop={8} style={styles.action} onPress={() => onBookmark(wrapper)}>
              <Icon d={ICONS.bookmark} color={status.bookmarked ? colors.accentText : colors.muted} filled={status.bookmarked} />
            </Pressable>
            <Pressable accessibilityLabel={t('その他')} hitSlop={8} style={styles.action} onPress={() => (tap(), more())}>
              <Icon d={ICONS.more} color={colors.muted} bold />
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
  avatarLink: { alignSelf: 'flex-start', borderRadius: 12 },
  nameLink: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 },
  body: { flex: 1, minWidth: 0, gap: 6 },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  name: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  handle: { fontSize: 13, flexShrink: 1 },
  time: { fontSize: 13, marginLeft: 'auto' },
  cw: { fontSize: 14, fontWeight: '600' },
  text: { fontSize: 15, lineHeight: 23 },
  mediaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  media: { height: 140, borderRadius: 12 },
  cwRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cwBtn: { height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  sensitive: { borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.25)' },
  sensitivePill: { alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)' },
  hideAgain: { position: 'absolute', top: 6, right: 6, paddingHorizontal: 10, height: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  playBadge: { position: 'absolute', top: '50%', left: '50%', marginTop: -20, marginLeft: -22, width: 44, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  filtered: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 12 },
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
