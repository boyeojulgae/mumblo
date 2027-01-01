import DateTimePicker from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import type { PasteEventPayload } from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, AppState, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type KeyboardEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { MediaViewerHost, showMedia } from '@/components/MediaViewer';
import { PromptHost, showPrompt } from '@/components/Prompt';
import { QuotedStatus } from '@/components/QuotedStatus';
import { SheetHost, showSheet, type SheetIcon } from '@/components/Sheet';
import { failure, select, success, tap } from '@/lib/haptics';
import { lang, t } from '@/lib/i18n';
import { formatWhen } from '@/lib/when';
import { deleteDraft, draftTitle, loadDrafts, MEDIA_KEEP_MS, saveDraft, type Draft } from '@/lib/drafts';
import { emitStatusChange } from '@/lib/events';
import { ApiError, type Client, type CustomEmoji, type MediaAttachment, type Status } from '@/lib/mastodon';
import { statusCache } from '@/lib/nav';
import { IS_TEST_BUILD, useStore } from '@/lib/store';

const LIMIT = 500;
const MAX_MEDIA = 4;
const VISIBILITY: Status['visibility'][] = ['public', 'unlisted', 'private', 'direct'];
const VISIBILITY_LABEL: Record<Status['visibility'], string> = { public: '公開', unlisted: '未収載', private: 'フォロワー', direct: '指定した人' };
const DURATIONS: [number, string][] = [
  [300, '5分'],
  [1800, '30分'],
  [3600, '1時間'],
  [21600, '6時間'],
  [86400, '1日'],
  [259200, '3日'],
  [604800, '7日'],
];
const PANEL = 300;

// How much of the bottom of the screen the keyboard covers, following it as it
// opens, closes and changes height (predictive text bar, emoji keyboard, …).
// This screen is shown full screen, so the screen's bottom is this view's bottom
// on every device.
function useKeyboardHeight() {
  const { height: windowHeight } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const onChange = (e: KeyboardEvent) => setHeight(Math.max(0, windowHeight - e.endCoordinates.screenY));
    const onHide = () => setHeight(0);
    const subs =
      Platform.OS === 'ios'
        ? [Keyboard.addListener('keyboardWillChangeFrame', onChange), Keyboard.addListener('keyboardWillHide', onHide)]
        : [Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height)), Keyboard.addListener('keyboardDidHide', onHide)];
    return () => subs.forEach((s) => s.remove());
  }, [windowHeight]);
  return height;
}

// Custom emoji, fetched once per server
const emojiCache = new Map<string, Promise<CustomEmoji[]>>();
function useCustomEmojis(client: Client | null) {
  const [list, setList] = useState<CustomEmoji[] | null>(null);
  useEffect(() => {
    if (!client) return;
    let p = emojiCache.get(client.domain);
    if (!p) {
      p = client.customEmojis().then((l) => l.filter((e) => e.visible_in_picker));
      p.catch(() => emojiCache.delete(client.domain));
      emojiCache.set(client.domain, p);
    }
    p.then(setList).catch(() => setList([]));
  }, [client]);
  return list;
}

// Post languages (ISO 639-1). '' = leave it to the server to guess
const LANGUAGES: [string, string][] = [
  ['', '自動'],
  ['ja', '日本語'],
  ['en', 'English'],
  ['ko', '한국어'],
  ['zh', '中文'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['pt', 'Português'],
  ['it', 'Italiano'],
  ['ru', 'Русский'],
];

// The @name, #tag or :emoji being typed just before the cursor
type Token = { kind: '@' | '#' | ':'; q: string; start: number; end: number };
function tokenAt(text: string, caret: number): Token | null {
  const before = text.slice(0, caret);
  const m = before.match(/(^|[\s(（])([@#:])([A-Za-z0-9_.@\-\u00C0-\u024F\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A\uFF66-\uFF9F]{1,40})$/);
  if (!m) return null;
  const kind = m[2] as Token['kind'];
  const q = m[3];
  if (kind === ':' && q.length < 2) return null;
  return { kind, q, start: caret - q.length - 1, end: caret };
}

type Suggestion = { key: string; label: string; sub?: string; image?: string; insert: string };

type Attachment = { key: string; uri: string; media?: MediaAttachment; description: string; uploading: boolean; failed?: boolean; video?: boolean };

function ToolIcon({ kind, color }: { kind: 'image' | 'emoji' | 'poll' | 'clock'; color: string }) {
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {kind === 'image' && (
        <>
          <Rect x={3} y={4} width={18} height={16} rx={3} {...p} />
          <Circle cx={9} cy={10} r={1.8} {...p} />
          <Path d="M4 18l5-5 4 4 3-3 4 4" {...p} />
        </>
      )}
      {kind === 'emoji' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} />
          <Path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" {...p} />
          <Circle cx={9} cy={10} r={0.6} {...p} fill={color} />
          <Circle cx={15} cy={10} r={0.6} {...p} fill={color} />
        </>
      )}
      {kind === 'poll' && <Path d="M5 20V10M12 20V4M19 20v-7" {...p} strokeWidth={2.4} />}
      {kind === 'clock' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} />
          <Path d="M12 7v5l3 2" {...p} />
        </>
      )}
    </Svg>
  );
}

const TEST_IMAGE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAACfElEQVR4Xu2cXU6DUBSEqXEfrEA357Mv+qqbcwfdiYk3uSFQ4N4zMwdb5nuzpWX4Ooe/EC8vXx+DWefJcraxIAvCcIPcIAw3yA3CcIPcIAw3yA3CcIPcIAw3yA3CcIPcIIxn7OMEft7et7/l9fuTsJooxwjalTJlunC+rGxBXWqWlI9nakoSBHqZUb8twVTGUYxrZ236RGgbpFNTUQ+dsEEJdmaaFKgEZdopiNYoESTKuotivXxBipTt0NdOFkTPF4CbgSmImwyBmIQmiJiJAisPRxArDRdKKo6gB4YgiPJDicCzoYLwBGrAhKigh8eCdoAEge1NA8kJCToDcUHIz5JPOK32htka4ziWt67Xa4us3uWJZAuqm1oof25o6l2eTnzETkJQUGykZ3WosF7fJpY5KOg8WJDyRLGXtZ0x63UFbtAO2Yf5Upb285re5elkC+o6P6w0nk8q8Ij9p530PeIGuUEYwQYlPLlEJ5Y5KOg8WJD3QRjxBsVG+ijCabPPpNsvMpbs3n5UEG9Q8vPKlbW7axuE6zMMmKAA9aqqdzuR6iFkj9iUxpHpVckFGrHYlM0uzcc/bm7V8q3AZT0yX8MwXCj/Pyh2P7yrGgE1sd9vBtoghPZtbl+SDqdB+HPcN9sEegGHq0AThDviQrFDPsyzMuEQk5D3QcRkYbgZyIIoBw4Erh3yiFXoKRtRrJffoIIi6zaiNaoEJTsS2RkG8bVYyR07z25Ep6YgbFDCLkltR96gpSNKmxK8VLJvd4BDl6mmkC1oeYzb7VS+lCnHCJpy7PbvkrGTvmssaAcLsiAMN8gNwnCD3CAMN8gNwnCD3CAMN8gNwnCD3CCMX1/7zpPAgVEYAAAAAElFTkSuQmCC';

// A reply is never more public than the post it answers (as on Mastodon's web)
const VIS_ORDER: Status['visibility'][] = ['public', 'unlisted', 'private', 'direct'];
function stricter(a: Status['visibility'], b?: Status['visibility']) {
  if (!b || !VIS_ORDER.includes(b)) return a;
  return VIS_ORDER.indexOf(b) > VIS_ORDER.indexOf(a) ? b : a;
}

export default function Compose() {
  const insets = useSafeAreaInsets();
  const { client, colors, current, settings } = useStore();
  const params = useLocalSearchParams<{ editId?: string; text?: string; replyTo?: string; replyAcct?: string; replyVisibility?: Status['visibility']; direct?: string; quoteId?: string; mention?: string }>();
  const { replyAcct, replyVisibility, direct, mention } = params;
  // Reply and quote targets come from the screen that opened this one, or from a draft
  const [replyTo, setReplyTo] = useState(params.replyTo);
  const [quoteId, setQuoteId] = useState(params.quoteId);
  // replyAcct can hold several people (everyone in the conversation), separated by spaces
  const to = (replyAcct ?? mention ?? '').split(' ').filter(Boolean);
  const startText = to.length ? to.map((a) => `@${a}`).join(' ') + ' ' : '';
  // Text handed over by mumblo://share counts as something written, so cancelling asks to keep it
  const [text, setText] = useState(startText + (params.text ?? ''));
  const editId = params.editId;
  const [editLoaded, setEditLoaded] = useState(!editId);
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [pickingTime, setPickingTime] = useState<Date | null>(null);
  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [language, setLanguage] = useState(settings.postLanguage);
  // Thread: after posting, keep the screen open to write the next part as a reply to it
  const [chain, setChain] = useState(false);
  const [chainCount, setChainCount] = useState(0);
  const [caret, setCaret] = useState(0);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);
  const [cw, setCw] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<Status['visibility']>(direct ? 'direct' : stricter(settings.defaultVisibility, replyVisibility));
  const [busy, setBusy] = useState(false);
  const [media, setMedia] = useState<Attachment[]>([]);
  const [poll, setPoll] = useState<{ options: string[]; expiresIn: number; multiple: boolean } | null>(process.env.EXPO_PUBLIC_UI_TEST === 'compose-poll' ? { options: ['', ''], expiresIn: 86400, multiple: false } : null);
  const [panel, setPanel] = useState(false);
  const [emojiQuery, setEmojiQuery] = useState('');
  const [quoted, setQuoted] = useState<Status | null>((quoteId && statusCache.get(quoteId)) || null);
  const selection = useRef({ start: text.length, end: text.length });
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const keyboard = useKeyboardHeight();
  const emojis = useCustomEmojis(client);

  useEffect(() => {
    if (quoteId && client) client.status(quoteId).then(setQuoted).catch(() => {});
  }, [quoteId, client]);

  useEffect(() => {
    if (current && !editId) loadDrafts(current.key).then(setDrafts);
  }, [current, editId]);

  // Editing a post: start from what was typed (the source), with its images and poll
  useEffect(() => {
    if (!editId || !client) return;
    (async () => {
      try {
        const [src, st] = await Promise.all([client.statusSource(editId), statusCache.get(editId) ? Promise.resolve(statusCache.get(editId)!) : client.status(editId)]);
        const s = st.reblog ?? st;
        setText(src.text);
        selection.current = { start: src.text.length, end: src.text.length };
        setCw(src.spoiler_text ? src.spoiler_text : null);
        setVisibility(s.visibility);
        setMedia(s.media_attachments.map((m) => ({ key: m.id, uri: m.preview_url ?? m.url, media: m, description: m.description ?? '', uploading: false, video: m.type === 'video' })));
        if (s.poll) setPoll({ options: s.poll.options.map((o) => o.title), expiresIn: 86400, multiple: s.poll.multiple });
        setEditLoaded(true);
      } catch (e) {
        Alert.alert(t('投稿を読み込めませんでした'), e instanceof Error ? e.message : String(e), [{ text: 'OK', onPress: () => router.back() }]);
      }
    })();
  }, [editId, client]); // eslint-disable-line react-hooks/exhaustive-deps

  // The emoji panel takes the keyboard's place; the keyboard coming back closes it
  useEffect(() => {
    if (keyboard > 0) setPanel(false);
  }, [keyboard]);

  const left = LIMIT - text.length - (cw?.length ?? 0);
  const pollOk = !poll || poll.options.filter((o) => o.trim()).length >= 2;
  const uploading = media.some((m) => m.uploading);
  const canSend = editLoaded && !busy && !uploading && (!!text.trim() || media.length > 0) && left >= 0 && pollOk && !media.some((m) => m.failed);

  const upload = async (a: Attachment, asset: ImagePicker.ImagePickerAsset) => {
    if (!client) return;
    try {
      const video = asset.type === 'video';
      const m = await client.uploadMedia({ uri: asset.uri, name: asset.fileName ?? (video ? 'video.mp4' : 'image.jpg'), type: asset.mimeType ?? (video ? 'video/mp4' : 'image/jpeg') });
      // Show the server's still frame for a video (the phone's file can't be drawn as a picture)
      setMedia((list) => list.map((x) => (x.key === a.key ? { ...x, media: m, uploading: false, uri: video && m.preview_url ? m.preview_url : x.uri } : x)));
    } catch (e) {
      setMedia((list) => list.map((x) => (x.key === a.key ? { ...x, uploading: false, failed: true } : x)));
      Alert.alert(t('画像をアップロードできませんでした'), e instanceof Error ? e.message : String(e));
    }
  };

  // Checks shared by the library and the camera; returns how many more can be added, or null
  const roomForMedia = () => {
    if (poll) return Alert.alert(t('アンケートと画像は一緒に付けられません')), null;
    if (media.some((m) => m.video)) return Alert.alert(t('動画は1本だけ付けられます'), t('動画と画像は一緒に付けられません。')), null;
    const room = MAX_MEDIA - media.length;
    if (room <= 0) return Alert.alert(t('画像は4枚までです')), null;
    return room;
  };

  const attach = (assets: ImagePicker.ImagePickerAsset[], room: number) => {
    const videos = assets.filter((x) => x.type === 'video');
    if (videos.length && assets.length > 1) Alert.alert(t('動画は1本だけ付けられます'), t('動画と画像は一緒に付けられないので、動画だけを付けました。'));
    const chosen = videos.length ? [videos[0]] : assets.slice(0, room);
    const added = chosen.map((asset, i) => ({ asset, a: { key: `${Date.now()}-${i}`, uri: asset.uri, description: '', uploading: true, video: asset.type === 'video' } as Attachment }));
    setMedia((list) => [...list, ...added.map((x) => x.a)]);
    added.forEach(({ asset, a }) => upload(a, asset));
  };

  const fromLibrary = async () => {
    const room = roomForMedia();
    if (room === null) return;
    // Videos only when nothing is attached yet (Mastodon takes up to 4 images, or 1 video)
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: media.length ? ['images'] : ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.9, exif: false, videoMaxDuration: 600 });
    if (!res.canceled) attach(res.assets, room);
  };

  const fromCamera = async () => {
    const room = roomForMedia();
    if (room === null) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert(t('カメラを使えません'), t('設定 → アプリ → Mumblo で、カメラを許可してください。'));
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: media.length ? ['images'] : ['images', 'videos'], quality: 0.9, exif: false, videoMaxDuration: 600 });
    if (!res.canceled) attach(res.assets, room);
  };

  const pickImages = () => {
    tap();
    if (roomForMedia() === null) return;
    Keyboard.dismiss();
    showSheet({
      items: [
        // Wait for the sheet to finish closing: iOS can't show the picker over a closing sheet
        { label: t('写真や動画を選ぶ'), onPress: () => setTimeout(fromLibrary, 400) },
        { label: t('カメラで撮る'), onPress: () => setTimeout(fromCamera, 400) },
      ],
    });
  };

  const editAlt = (a: Attachment) => {
    // Take the cursor out of the post text first, or what's typed goes there instead of the ALT
    input.current?.blur();
    showPrompt({
      title: t('画像の説明(ALT)'),
      message: t('目の見えない人や画像が読み込めない人のために、何が写っているかを書きます。'),
      value: a.description,
      multiline: true,
      onOk: (v) => setMedia((list) => list.map((x) => (x.key === a.key ? { ...x, description: v.trim() } : x))),
    });
  };

  const togglePoll = () => {
    tap();
    if (media.length) return Alert.alert(t('アンケートと画像は一緒に付けられません'));
    setPoll((p) => (p ? null : { options: ['', ''], expiresIn: 86400, multiple: false }));
  };

  const openEmoji = () => {
    tap();
    if (panel) {
      setPanel(false);
      input.current?.focus();
    } else {
      Keyboard.dismiss();
      setPanel(true);
    }
  };

  const insertEmoji = (code: string) => {
    select();
    const { start, end } = selection.current;
    const before = text.slice(0, start);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    const piece = `${pad}:${code}: `;
    setText(before + piece + text.slice(end));
    const pos = start + piece.length;
    selection.current = { start: pos, end: pos };
  };

  const shownEmojis = useMemo(() => {
    const q = emojiQuery.trim().toLowerCase();
    return (emojis ?? []).filter((e) => !q || e.shortcode.toLowerCase().includes(q));
  }, [emojis, emojiQuery]);

  const token = useMemo(() => tokenAt(text, caret), [text, caret]);
  useEffect(() => {
    if (!token || !client) return setSuggestions([]);
    if (token.kind === ':') {
      const q = token.q.toLowerCase();
      setSuggestions(
        (emojis ?? [])
          .filter((e) => e.shortcode.toLowerCase().includes(q))
          .sort((a, b) => Number(!a.shortcode.toLowerCase().startsWith(q)) - Number(!b.shortcode.toLowerCase().startsWith(q)))
          .slice(0, 12)
          .map((e) => ({ key: e.shortcode, label: `:${e.shortcode}:`, image: e.static_url ?? e.url, insert: `:${e.shortcode}: ` })),
      );
      return;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const r = await client.search(token.q, token.kind === '@' ? 'accounts' : 'hashtags');
        if (stale) return;
        setSuggestions(
          token.kind === '@'
            ? r.accounts.slice(0, 8).map((a) => ({ key: a.id, label: a.display_name || a.username, sub: `@${a.acct}`, image: a.avatar_static, insert: `@${a.acct} ` }))
            : r.hashtags.slice(0, 8).map((h) => ({ key: h.name, label: `#${h.name}`, insert: `#${h.name} ` })),
        );
      } catch {
        if (!stale) setSuggestions([]);
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [token?.kind, token?.q, client, emojis]); // eslint-disable-line react-hooks/exhaustive-deps

  const applySuggestion = (sug: Suggestion) => {
    if (!token) return;
    select();
    const next = text.slice(0, token.start) + sug.insert + text.slice(token.end);
    const pos = token.start + sug.insert.length;
    setText(next);
    selection.current = { start: pos, end: pos };
    setCaret(pos);
    setSuggestions([]);
  };

  const chooseLanguage = () => {
    tap();
    Keyboard.dismiss();
    showSheet({
      title: t('投稿の言語'),
      items: LANGUAGES.map(([code, label]) => ({
        label: code ? label : t(label),
        sub: code ? code : t('サーバーにまかせる'),
        selected: code === language,
        onPress: () => setLanguage(code),
      })),
    });
  };

  const doSend = async () => {
    if (!client) return;
    setBusy(true);
    try {
      // Save ALT text set after the upload started
      await Promise.all(media.filter((m) => m.media && m.description !== (m.media.description ?? '')).map((m) => client.updateMedia(m.media!.id, m.description)));
      const options = {
        visibility,
        spoiler_text: cw ?? undefined,
        sensitive: cw !== null && media.length > 0 ? true : undefined,
        in_reply_to_id: replyTo,
        quoted_status_id: quoteId,
        media_ids: media.length ? media.map((m) => m.media!.id) : undefined,
        poll: poll ? { options: poll.options.map((o) => o.trim()).filter(Boolean), expires_in: poll.expiresIn, multiple: poll.multiple } : undefined,
        language: language || undefined,
      };
      if (editId) {
        const { visibility: _v, in_reply_to_id: _r, quoted_status_id: _q, ...rest } = options;
        const edited = await client.editStatus(editId, text, {
          ...rest,
          spoiler_text: cw ?? '',
          media_attributes: media.filter((m) => m.media).map((m) => ({ id: m.media!.id, description: m.description })),
        });
        success();
        emitStatusChange({ kind: 'edited', status: edited });
        router.back();
        return;
      }
      if (scheduledAt) {
        if (scheduledAt.getTime() < Date.now() + 5 * 60 * 1000) {
          Alert.alert(t('予約は5分以上先にしてください'));
          return;
        }
        await client.schedule(text, { ...options, scheduled_at: scheduledAt.toISOString() });
        success();
        if (draftId && current) await deleteDraft(current.key, draftId).catch(() => {});
        Alert.alert(t('予約しました'), t('{time} に投稿されます。予約は「設定 → 予約した投稿」で確認・取り消しできます。', { time: formatWhen(scheduledAt) }), [{ text: 'OK', onPress: () => router.back() }]);
        return;
      }
      // The server may still be processing an image; wait a little and try again
      let posted: Status | null = null;
      for (let tries = 0; ; tries++) {
        try {
          posted = await client.post(text, options);
          break;
        } catch (e) {
          if (e instanceof ApiError && e.status === 422 && media.length && tries < 5) await new Promise((r) => setTimeout(r, 2000));
          else throw e;
        }
      }
      success();
      if (draftId && current) await deleteDraft(current.key, draftId).catch(() => {});
      if (chain && posted) {
        // Next part of the thread: a reply to what was just posted, same audience, fresh text
        setReplyTo(posted.id);
        setQuoteId(undefined);
        setQuoted(null);
        setText('');
        setCw(null);
        setMedia([]);
        setPoll(null);
        setDraftId(undefined);
        setChainCount((n) => n + 1);
        selection.current = { start: 0, end: 0 };
        setCaret(0);
        input.current?.focus();
        return;
      }
      router.back();
    } catch (e) {
      failure();
      Alert.alert(t('投稿できませんでした'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // Anything worth keeping? Mentions put in by "reply" alone don't count.
  const hasContent = text.trim() !== startText.trim() || !!cw?.trim() || media.length > 0 || !!poll?.options.some((o) => o.trim());

  const keepDraft = async () => {
    if (!current) return;
    await saveDraft(current.key, {
      id: draftId,
      text,
      cw,
      visibility,
      poll,
      media: media.filter((m) => m.media).map((m) => ({ media: m.media!, description: m.description })),
      replyTo,
      quoteId,
    });
  };

  const cancel = () => {
    if (editId) {
      if (!editLoaded) return router.back();
      return Alert.alert(t('編集をやめますか？'), t('変更した内容は保存されません。'), [
        { text: t('編集を続ける'), style: 'cancel' },
        { text: t('やめる'), style: 'destructive', onPress: () => router.back() },
      ]);
    }
    if (!hasContent || busy) return router.back();
    input.current?.blur();
    Alert.alert(t('この下書きを保存しますか？'), t('「保存しない」を選ぶと、書いた内容は消えます。'), [
      { text: t('書き続ける'), style: 'cancel' },
      {
        text: t('保存しない'),
        style: 'destructive',
        onPress: () => router.back(),
      },
      {
        text: t('保存する'),
        isPreferred: true,
        onPress: async () => {
          await keepDraft().catch(() => {});
          success();
          router.back();
        },
      },
    ]);
  };

  const openDraft = (d: Draft) => {
    const apply = () => {
      setShowDrafts(false);
      setDraftId(d.id);
      setText(d.text);
      setCw(d.cw);
      setVisibility(d.visibility);
      setPoll(d.poll);
      setReplyTo(d.replyTo);
      setQuoteId(d.quoteId);
      setQuoted(d.quoteId ? statusCache.get(d.quoteId) ?? null : null);
      selection.current = { start: d.text.length, end: d.text.length };
      // Uploads that were never posted are removed by the server after about a day
      const fresh = Date.now() - d.savedAt < MEDIA_KEEP_MS;
      setMedia(fresh ? d.media.map((m, i) => ({ key: `draft-${i}-${m.media.id}`, uri: m.media.preview_url ?? m.media.url, media: m.media, description: m.description, uploading: false })) : []);
      if (!fresh && d.media.length) Alert.alert(t('画像は外しました'), t('時間がたって、サーバーから画像が消えている可能性があるためです。もう一度付けてください。'));
    };
    if (hasContent) {
      Alert.alert(t('今の内容を下書きと入れ替えますか？'), t('今書いている内容は消えます。'), [
        { text: t('キャンセル'), style: 'cancel' },
        { text: t('入れ替える'), style: 'destructive', onPress: apply },
      ]);
    } else apply();
  };

  const removeDraft = (d: Draft) => {
    if (!current) return;
    Alert.alert(t('この下書きを削除しますか？'), draftTitle(d) || undefined, [
      { text: t('キャンセル'), style: 'cancel' },
      {
        text: t('削除'),
        style: 'destructive',
        onPress: async () => {
          await deleteDraft(current.key, d.id);
          if (d.id === draftId) setDraftId(undefined);
          setDrafts((list) => list.filter((x) => x.id !== d.id));
        },
      },
    ]);
  };

  const send = () => {
    if (!canSend) return;
    if (settings.confirmMissingAlt && media.some((m) => !m.description)) {
      return Alert.alert(t('説明(ALT)のない画像があります'), t('このまま投稿しますか？'), [
        { text: t('説明を書く'), style: 'cancel', onPress: () => editAlt(media.find((m) => !m.description)!) },
        { text: t('このまま投稿'), onPress: doSend },
      ]);
    }
    doSend();
  };

  const VIS_ICON: Record<Status['visibility'], SheetIcon> = { public: 'public', unlisted: 'unlisted', private: 'private', direct: 'direct' };
  const VIS_SUB: Record<Status['visibility'], string> = {
    public: t('だれでも見られて、公開タイムラインにも出ます'),
    unlisted: t('だれでも見られますが、公開タイムラインには出ません'),
    private: t('フォロワーだけが見られます'),
    direct: t('本文で @ を付けた人だけが見られます'),
  };
  const chooseVisibilityRef = useRef(() => {});
  const chooseVisibility = () => {
    tap();
    const typing = keyboard > 0;
    Keyboard.dismiss();
    showSheet({
      title: t('公開範囲'),
      items: VISIBILITY.map((v) => ({
        label: t(VISIBILITY_LABEL[v]),
        sub: VIS_SUB[v],
        icon: VIS_ICON[v],
        selected: v === visibility,
        onPress: () => {
          setVisibility(v);
          if (typing) setTimeout(() => input.current?.focus(), 100);
        },
      })),
    });
  };

  chooseVisibilityRef.current = chooseVisibility;

  // An image on the clipboard (a screenshot, say) can be pasted in with the system paste button
  const [clipImage, setClipImage] = useState(false);
  useEffect(() => {
    const check = () => Clipboard.hasImageAsync().then(setClipImage).catch(() => {});
    if (process.env.EXPO_PUBLIC_UI_TEST === 'compose-paste') Clipboard.setImageAsync('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==').then(check);
    if (process.env.EXPO_PUBLIC_UI_TEST === 'sheet-visibility') setTimeout(() => chooseVisibilityRef.current(), 1500);
    check();
    const sub = Clipboard.addClipboardListener(check);
    const app = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      sub.remove();
      app.remove();
    };
  }, []);

  const pasteImage = (data: string) => {
    if (poll) return Alert.alert(t('アンケートと画像は一緒に付けられません'));
    if (media.length >= MAX_MEDIA) return Alert.alert(t('画像は4枚までです'));
    const m = data.match(/^data:(image\/\w+);base64,([\s\S]*)$/);
    if (!m) return;
    try {
      const ext = m[1] === 'image/png' ? 'png' : 'jpg';
      const file = new File(Paths.cache, `paste-${Date.now()}.${ext}`);
      file.create();
      file.write(m[2], { encoding: 'base64' });
      const a: Attachment = { key: `p-${Date.now()}`, uri: file.uri, description: '', uploading: true };
      setMedia((list) => [...list, a]);
      upload(a, { uri: file.uri, fileName: file.name, mimeType: m[1] } as ImagePicker.ImagePickerAsset);
      success();
    } catch (e) {
      Alert.alert(t('画像を貼り付けられませんでした'), e instanceof Error ? e.message : String(e));
    }
  };
  // Simulator check (CI only): paste an image and upload it; without an account the server
  // should answer "not logged in", which shows the image itself was sent properly
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_UI_TEST === 'upload') setTimeout(() => pasteImage('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), 1500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onPaste = (p: PasteEventPayload) => p.type === 'image' && pasteImage(p.data);
  const pasteFallback = async () => {
    const img = await Clipboard.getImageAsync({ format: 'jpeg', jpegQuality: 0.9 }).catch(() => null);
    if (img) pasteImage(img.data);
  };
  const bottomSpace = panel ? 0 : keyboard;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: bottomSpace }]}>
      <View style={styles.header}>
        <Pressable onPress={cancel} hitSlop={8} style={{ width: 90 }}>
          <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('キャンセル')}</Text>
        </Pressable>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{editId ? t('投稿を編集') : replyTo ? t('返信') : quoteId ? t('引用') : t('新しい投稿')}</Text>
        <View style={{ width: 90, alignItems: 'flex-end' }}>
          {drafts.length > 0 && (
            <Pressable onPress={() => (tap(), Keyboard.dismiss(), setShowDrafts(true))} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('下書き {n}件', { n: drafts.length })}>
              <Text style={{ color: colors.accentText, fontSize: 15 }}>
                {t('下書き')} {drafts.length}
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      <Modal visible={!!pickingTime} transparent animationType="fade" onRequestClose={() => setPickingTime(null)}>
        <Pressable style={styles.timeBackdrop} onPress={() => setPickingTime(null)}>
          <Pressable style={[styles.timeBox, { backgroundColor: colors.raised }]} onPress={() => {}}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{t('予約投稿')}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t('5分以上先の日時を選んでください。サーバーが預かって、その時刻に投稿します。')}</Text>
            {pickingTime && (
              <DateTimePicker
                value={pickingTime}
                mode="datetime"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                minimumDate={new Date(Date.now() + 5 * 60 * 1000)}
                maximumDate={new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)}
                minuteInterval={5}
                accentColor={colors.accent}
                themeVariant={colors.dark ? 'dark' : 'light'}
                onChange={(_, d) => d && setPickingTime(d)}
              />
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => setPickingTime(null)} style={[styles.timeBtn, { backgroundColor: colors.chip }]}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{t('キャンセル')}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (pickingTime && pickingTime.getTime() < Date.now() + 5 * 60 * 1000) return Alert.alert(t('予約は5分以上先にしてください'));
                  select();
                  setScheduledAt(pickingTime);
                  setPickingTime(null);
                }}
                style={[styles.timeBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={{ color: colors.onAccent, fontWeight: '700' }}>{t('この日時にする')}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={showDrafts} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowDrafts(false)}>
        <View style={[styles.root, { backgroundColor: colors.bg }]}>
          <View style={styles.header}>
            <View style={{ width: 90 }} />
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{t('下書き')}</Text>
            <Pressable onPress={() => setShowDrafts(false)} hitSlop={8} style={{ width: 90, alignItems: 'flex-end' }}>
              <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('閉じる')}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 8 }}>
            {drafts.map((d) => (
              <Pressable key={d.id} onPress={() => openDraft(d)} onLongPress={() => removeDraft(d)} style={[styles.draft, { backgroundColor: colors.surface }, d.id === draftId && { borderColor: colors.accent, borderWidth: 1.5 }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={3} style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>
                    {draftTitle(d) || t('(本文なし)')}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {[new Date(d.savedAt).toLocaleString(lang() === 'ja' ? 'ja-JP' : 'en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), d.replyTo ? t('返信') : d.quoteId ? t('引用') : '', d.media.length ? t('画像 {n}枚', { n: d.media.length }) : '', d.poll ? t('アンケート') : ''].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Pressable onPress={() => removeDraft(d)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('この下書きを削除')} style={styles.draftDelete}>
                  <Text style={{ color: colors.muted, fontSize: 16 }}>✕</Text>
                </Pressable>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      <ScrollView style={styles.body} contentContainerStyle={{ gap: 12, paddingBottom: 16, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {current && (
          <View style={[styles.who, { backgroundColor: colors.surface }]}>
            <Image source={current.avatar} style={styles.avatar} />
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>@{current.acct}</Text>
          </View>
        )}
        {scheduledAt && (
          <View style={[styles.scheduled, { backgroundColor: colors.accentSoft }]}>
            <Pressable onPress={() => setPickingTime(scheduledAt)} style={{ flex: 1 }} accessibilityRole="button" accessibilityHint={t('押すと日時を変えられます')}>
              <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: '700' }}>⏰ {t('{time} に投稿します', { time: formatWhen(scheduledAt) })}</Text>
            </Pressable>
            <Pressable onPress={() => (tap(), setScheduledAt(null))} hitSlop={8} accessibilityLabel={t('予約をやめる')}>
              <Text style={{ color: colors.accentText, fontSize: 15, fontWeight: '700' }}>✕</Text>
            </Pressable>
          </View>
        )}
        {cw !== null && (
          <TextInput value={cw} onChangeText={setCw} placeholder={t('注意書き(CW)')} placeholderTextColor={colors.muted} textContentType="none" autoComplete="off" style={[styles.cw, { color: colors.text, borderColor: colors.line }]} />
        )}
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          onSelectionChange={(e) => {
            selection.current = e.nativeEvent.selection;
            setCaret(e.nativeEvent.selection.end);
          }}
          onFocus={() => setPanel(false)}
          autoFocus
          multiline
          scrollEnabled={false}
          placeholder={t('いまどうしてる？')}
          placeholderTextColor={colors.muted}
          textContentType="none"
          autoComplete="off"
          accessibilityLabel={t('本文')}
          style={[styles.input, { color: colors.text }]}
        />

        {media.length > 0 && (
          <View style={styles.mediaRow}>
            {media.map((m) => (
              <View key={m.key} style={[styles.thumb, { backgroundColor: colors.surface }]}>
                <Pressable onPress={() => showMedia(media.map((x) => (x.video && x.media ? x.media : { id: x.key, type: 'image' as const, url: x.uri, preview_url: null, description: x.description || null })), media.indexOf(m))} style={StyleSheet.absoluteFill} accessibilityLabel={t('画像を大きく見る')}>
                  {m.video && m.uploading ? null : <Image source={m.uri} style={StyleSheet.absoluteFill} contentFit="cover" />}
                </Pressable>
                {m.video && (
                  <View pointerEvents="none" style={styles.videoBadge}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>▶ {t('動画')}</Text>
                  </View>
                )}
                {m.uploading && (
                  <View style={[StyleSheet.absoluteFill, styles.thumbCover]}>
                    <ActivityIndicator color="#fff" />
                  </View>
                )}
                {m.failed && (
                  <View style={[StyleSheet.absoluteFill, styles.thumbCover]}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>{t('失敗')}</Text>
                  </View>
                )}
                <Pressable onPress={() => setMedia((l) => l.filter((x) => x.key !== m.key))} hitSlop={6} style={styles.thumbRemove} accessibilityLabel={t('画像を外す')}>
                  <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>✕</Text>
                </Pressable>
                <Pressable onPress={() => editAlt(m)} style={[styles.altBadge, { backgroundColor: m.description ? colors.accent : 'rgba(0,0,0,0.65)' }]} accessibilityLabel={t('画像の説明(ALT)')}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{m.description ? 'ALT ✓' : '+ALT'}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {poll && (
          <View style={[styles.poll, { borderColor: colors.line }]}>
            {poll.options.map((o, i) => (
              <View key={i} style={styles.pollRow}>
                <TextInput
                  value={o}
                  onChangeText={(v) => setPoll((p) => p && { ...p, options: p.options.map((x, j) => (j === i ? v : x)) })}
                  placeholder={t('選択肢 {n}', { n: i + 1 })}
                  placeholderTextColor={colors.muted}
                  maxLength={50}
                  style={[styles.pollInput, { color: colors.text, borderColor: colors.line }]}
                />
                {poll.options.length > 2 && (
                  <Pressable onPress={() => setPoll((p) => p && { ...p, options: p.options.filter((_, j) => j !== i) })} hitSlop={8}>
                    <Text style={{ color: colors.muted, fontSize: 16 }}>✕</Text>
                  </Pressable>
                )}
              </View>
            ))}
            {poll.options.length < 4 && (
              <Pressable onPress={() => setPoll((p) => p && { ...p, options: [...p.options, ''] })} style={styles.pollAdd}>
                <Text style={{ color: colors.accentText, fontWeight: '600' }}>{t('+ 選択肢を追加')}</Text>
              </Pressable>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {DURATIONS.map(([sec, label]) => {
                const on = poll.expiresIn === sec;
                return (
                  <Pressable key={sec} onPress={() => (select(), setPoll((p) => p && { ...p, expiresIn: sec }))} style={[styles.smallChip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accentSoft : 'transparent' }]}>
                    <Text style={{ color: on ? colors.accentText : colors.text, fontSize: 12, fontWeight: on ? '700' : '500' }}>{t(label)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable onPress={() => (select(), setPoll((p) => p && { ...p, multiple: !p.multiple }))} style={styles.pollMultiple}>
              <View style={[styles.check, { borderColor: poll.multiple ? colors.accent : colors.line, backgroundColor: poll.multiple ? colors.accent : 'transparent' }]}>
                {poll.multiple && <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>✓</Text>}
              </View>
              <Text style={{ color: colors.text, fontSize: 13 }}>{t('複数選べるようにする')}</Text>
            </Pressable>
          </View>
        )}

        {quoteId && (quoted ? <QuotedStatus status={quoted} colors={colors} /> : <ActivityIndicator color={colors.accent} />)}
      </ScrollView>

      {/* CI test builds only: the system photo picker can't be driven by the test tool */}
      {IS_TEST_BUILD && !poll && media.length < MAX_MEDIA && (
        <Pressable onPress={() => pasteImage(TEST_IMAGE)} style={[styles.pasteBar, { borderTopColor: colors.line }]} accessibilityLabel="Attach test image">
          <Text style={{ color: colors.accentText, fontSize: 13 }}>Attach test image</Text>
        </Pressable>
      )}
      {clipImage && !poll && media.length < MAX_MEDIA && (
        <View style={[styles.pasteBar, { borderTopColor: colors.line }]}>
          <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }}>{t('コピーした画像があります')}</Text>
          {Clipboard.isPasteButtonAvailable ? (
            <Clipboard.ClipboardPasteButton onPress={onPaste} acceptedContentTypes={['image']} imageOptions={{ format: 'jpeg', jpegQuality: 0.9 }} backgroundColor={colors.accent} foregroundColor={colors.onAccent} cornerStyle="capsule" displayMode="iconAndLabel" style={{ height: 36, width: 120 }} />
          ) : (
            <Pressable onPress={pasteFallback} style={[styles.chip, { borderColor: colors.accent }]}>
              <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 13 }}>{t('貼り付け')}</Text>
            </Pressable>
          )}
        </View>
      )}
      {suggestions.length > 0 && (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={[styles.suggest, { borderTopColor: colors.line }]} contentContainerStyle={{ paddingHorizontal: 12, gap: 8, alignItems: 'center' }}>
          {suggestions.map((sug) => (
            <Pressable key={sug.key} onPress={() => applySuggestion(sug)} style={[styles.sugChip, { backgroundColor: colors.surface }]} accessibilityRole="button" accessibilityLabel={sug.sub ?? sug.label}>
              {sug.image ? <Image source={sug.image} style={token?.kind === ':' ? styles.sugEmoji : styles.sugAvatar} /> : null}
              <View>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', maxWidth: 160 }} numberOfLines={1}>
                  {sug.label}
                </Text>
                {sug.sub ? (
                  <Text style={{ color: colors.muted, fontSize: 11, maxWidth: 160 }} numberOfLines={1}>
                    {sug.sub}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {!editId && (
        <View style={[styles.extras, { borderTopColor: colors.line }]}>
          <Pressable onPress={chooseLanguage} hitSlop={6} style={[styles.extraChip, { borderColor: colors.line }]} accessibilityRole="button" accessibilityLabel={`${t('投稿の言語')}: ${language || t('自動')}`}>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>🌐 {language ? (LANGUAGES.find(([c]) => c === language)?.[1] ?? language) : t('言語: 自動')}</Text>
          </Pressable>
          <Pressable onPress={() => (select(), setChain((c) => !c))} hitSlop={6} style={[styles.extraChip, { borderColor: chain ? colors.accent : colors.line, backgroundColor: chain ? colors.accentSoft : 'transparent' }]} accessibilityRole="switch" accessibilityState={{ checked: chain }}>
            <Text style={{ color: chain ? colors.accentText : colors.text, fontSize: 12, fontWeight: '600' }}>🧵 {chainCount ? t('スレッド {n}件目を書いています', { n: chainCount + 1 }) : t('続けて書く(スレッド)')}</Text>
          </Pressable>
        </View>
      )}
      <View testID="compose-toolbar" style={[styles.toolbar, { borderTopColor: colors.line, paddingBottom: bottomSpace > 0 || panel ? 8 : 8 + insets.bottom }]}>
        <Pressable onPress={pickImages} hitSlop={6} style={styles.tool} accessibilityLabel={t('画像を添付')}>
          <ToolIcon kind="image" color={media.length ? colors.accentText : colors.text} />
        </Pressable>
        <Pressable onPress={openEmoji} hitSlop={6} style={[styles.tool, panel && { backgroundColor: colors.accentSoft }]} accessibilityLabel={t('絵文字')}>
          <ToolIcon kind="emoji" color={panel ? colors.accentText : colors.text} />
        </Pressable>
        <Pressable onPress={togglePoll} hitSlop={6} style={[styles.tool, poll && { backgroundColor: colors.accentSoft }]} accessibilityLabel={t('アンケート')}>
          <ToolIcon kind="poll" color={poll ? colors.accentText : colors.text} />
        </Pressable>
        {!editId && (
          <Pressable onPress={() => (tap(), Keyboard.dismiss(), setPickingTime(scheduledAt ?? new Date(Date.now() + 60 * 60 * 1000)))} hitSlop={6} style={[styles.tool, scheduledAt && { backgroundColor: colors.accentSoft }]} accessibilityLabel={t('予約投稿')}>
            <ToolIcon kind="clock" color={scheduledAt ? colors.accentText : colors.text} />
          </Pressable>
        )}
        <Pressable onPress={editId ? undefined : chooseVisibility} disabled={!!editId} style={[styles.chip, { borderColor: colors.line, opacity: editId ? 0.5 : 1 }]} accessibilityLabel={`${t('公開範囲')}: ${t(VISIBILITY_LABEL[visibility])}`}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{t(VISIBILITY_LABEL[visibility])}</Text>
        </Pressable>
        <Pressable onPress={() => setCw((c) => (c === null ? '' : null))} style={[styles.chip, { borderColor: cw !== null ? colors.accentLine : colors.line, backgroundColor: cw !== null ? colors.accentSoft : 'transparent' }]}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>CW</Text>
        </Pressable>
        <Text style={[styles.count, { color: left < 0 ? colors.warn : colors.muted }]}>{left}</Text>
        <Pressable onPress={send} disabled={!canSend} style={[styles.send, { backgroundColor: colors.accent, opacity: canSend ? 1 : 0.5 }]}>
          {busy || uploading ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 15 }}>{editId ? t('保存') : scheduledAt ? t('予約') : t('投稿#send')}</Text>}
        </Pressable>
      </View>

      {panel && (
        <View style={[styles.panel, { height: PANEL + insets.bottom, paddingBottom: insets.bottom, backgroundColor: colors.surface }]}>
          <TextInput value={emojiQuery} onChangeText={setEmojiQuery} placeholder={t('絵文字を探す')} placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={[styles.emojiSearch, { color: colors.text, backgroundColor: colors.bg }]} />
          {!emojis ? (
            <ActivityIndicator style={{ marginTop: 30 }} color={colors.accent} />
          ) : shownEmojis.length === 0 ? (
            <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 30 }}>{t(emojis.length ? t('見つかりませんでした') : t('このサーバーにはカスタム絵文字がありません'))}</Text>
          ) : (
            <ScrollView contentContainerStyle={styles.emojiGrid} keyboardShouldPersistTaps="handled">
              {shownEmojis.map((e) => (
                <Pressable key={e.shortcode} onPress={() => insertEmoji(e.shortcode)} style={({ pressed }) => [styles.emojiCell, pressed && { backgroundColor: colors.chip }]} accessibilityLabel={`:${e.shortcode}:`}>
                  <Image source={e.static_url || e.url} style={{ width: 32, height: 32 }} contentFit="contain" />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      )}
      <SheetHost />
      <MediaViewerHost />
      <PromptHost />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, height: 52 },
  body: { flex: 1, paddingHorizontal: 18 },
  who: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12, padding: 4, borderRadius: 20 },
  avatar: { width: 32, height: 32, borderRadius: 10 },
  cw: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 42, fontSize: 15 },
  input: { minHeight: 120, fontSize: 17, lineHeight: 26, textAlignVertical: 'top' },
  mediaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 96, height: 96, borderRadius: 14, overflow: 'hidden' },
  thumbCover: { backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  thumbRemove: { position: 'absolute', top: 5, right: 5, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' },
  altBadge: { position: 'absolute', left: 5, bottom: 5, paddingHorizontal: 7, height: 22, borderRadius: 11, justifyContent: 'center' },
  poll: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 8 },
  pollRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pollInput: { flex: 1, height: 40, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  pollAdd: { height: 32, justifyContent: 'center' },
  pollMultiple: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 32 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  smallChip: { height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, justifyContent: 'center' },
  suggest: { flexGrow: 0, height: 52, borderTopWidth: StyleSheet.hairlineWidth },
  sugChip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 10, borderRadius: 12 },
  sugAvatar: { width: 26, height: 26, borderRadius: 7 },
  sugEmoji: { width: 24, height: 24 },
  extras: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  extraChip: { height: 28, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
  pasteBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  tool: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 32, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, justifyContent: 'center', marginLeft: 2 },
  count: { marginLeft: 'auto', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  send: { height: 40, paddingHorizontal: 18, borderRadius: 20, justifyContent: 'center', marginLeft: 6 },
  panel: { paddingTop: 10 },
  emojiSearch: { marginHorizontal: 12, height: 38, borderRadius: 12, paddingHorizontal: 12, fontSize: 15 },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingTop: 8 },
  scheduled: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14 },
  timeBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 16 },
  timeBox: { borderRadius: 22, padding: 18, gap: 10 },
  timeBtn: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  videoBadge: { position: 'absolute', left: 5, top: 5, paddingHorizontal: 7, height: 22, borderRadius: 11, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.65)' },
  draft: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: 'transparent' },
  draftDelete: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  emojiCell: { width: '12.5%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
});
