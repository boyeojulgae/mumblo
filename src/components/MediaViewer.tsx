// Full-screen image viewer, like X: swipe sideways between images, pinch or
// double-tap to zoom, swipe down to close, tap to hide the buttons.

import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, FlatList, Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { success, tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { MediaAttachment } from '@/lib/mastodon';
import { saveMedia } from '@/lib/save';

type Show = { media: MediaAttachment[]; index: number };
const hosts: ((s: Show) => void)[] = [];
export const showMedia = (media: MediaAttachment[], index: number) => hosts[hosts.length - 1]?.({ media, index });

// Videos play with the system controls; GIFs (which Mastodon turns into short videos) loop silently.
// Only the page on screen plays.
function VideoPage({ m, width, height, active, onTap }: { m: MediaAttachment; width: number; height: number; active: boolean; onTap: () => void }) {
  const gif = m.type === 'gifv';
  const player = useVideoPlayer(m.url ?? m.remote_url ?? '', (p) => {
    p.loop = gif;
    p.muted = gif;
  });
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);
  return (
    <Pressable onPress={gif ? onTap : undefined} style={{ width, height, justifyContent: 'center' }}>
      <VideoView player={player} style={{ width, height }} contentFit="contain" nativeControls={!gif} allowsPictureInPicture={false} accessibilityLabel={m.description ?? t('動画')} />
    </Pressable>
  );
}

function Page({ m, width, height, onTap, onClose, onDrag }: { m: MediaAttachment; width: number; height: number; onTap: () => void; onClose: () => void; onDrag: (dy: number) => void }) {
  const ref = useRef<ScrollViewInstance>(null);
  const zoom = useRef(1);
  const lastTap = useRef(0);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [aspect, setAspect] = useState(m.meta?.small?.aspect ?? 0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    zoom.current = e.nativeEvent.zoomScale ?? 1;
    if (zoom.current <= 1.01) onDrag(e.nativeEvent.contentOffset.y);
  };
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if ((e.nativeEvent.zoomScale ?? 1) <= 1.01 && Math.abs(e.nativeEvent.contentOffset.y) > 80) onClose();
  };
  const tap = (x: number, y: number) => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      // Double tap: zoom in where tapped, or back out
      if (single.current) clearTimeout(single.current);
      lastTap.current = 0;
      if (zoom.current > 1.05) ref.current?.scrollResponderZoomTo({ x: 0, y: 0, width, height, animated: true });
      else ref.current?.scrollResponderZoomTo({ x: x - width / 5, y: y - height / 5, width: width / 2.5, height: height / 2.5, animated: true });
      return;
    }
    // Outside the picture (the black area): close straight away
    if (zoom.current <= 1.01 && aspect > 0) {
      const w = Math.min(width, height * aspect);
      const h = w / aspect;
      const left = (width - w) / 2;
      const top = (height - h) / 2;
      if (x < left || x > left + w || y < top || y > top + h) return onClose();
    }
    lastTap.current = now;
    single.current = setTimeout(onTap, 280);
  };

  return (
    <ScrollView
      ref={ref}
      style={{ width, height }}
      contentContainerStyle={{ width, height }}
      maximumZoomScale={4}
      minimumZoomScale={1}
      bouncesZoom
      alwaysBounceVertical
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      centerContent
      onScroll={onScroll}
      onScrollEndDrag={onEnd}
      scrollEventThrottle={16}
    >
      <Pressable onPress={(e) => tap(e.nativeEvent.locationX, e.nativeEvent.locationY)} style={{ width, height }}>
        <Image source={(m.type === 'image' ? m.url ?? m.remote_url : null) ?? m.preview_url ?? m.url} placeholder={m.preview_url ? { uri: m.preview_url } : undefined} onLoad={(e) => e.source.height && setAspect(e.source.width / e.source.height)} style={{ width, height }} contentFit="contain" accessibilityLabel={m.description ?? t('画像')} />
      </Pressable>
    </ScrollView>
  );
}

export function MediaViewerHost() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<Show | null>(null);
  const [index, setIndex] = useState(0);
  const [chrome, setChrome] = useState(true);
  const [alt, setAlt] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const show = (s: Show) => {
      setShown(s);
      setIndex(s.index);
      setChrome(true);
      setAlt(false);
      fade.setValue(1);
    };
    hosts.push(show);
    return () => {
      const i = hosts.lastIndexOf(show);
      if (i >= 0) hosts.splice(i, 1);
    };
  }, [fade]);

  const close = () => setShown(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!m) return;
    tap();
    setSaving(true);
    const r = await saveMedia(m);
    setSaving(false);
    if (r === 'saved') success();
    else if (r === 'denied') Alert.alert(t('写真に保存できません'), t('設定 → アプリ → Mumblo → 写真 で「写真を追加のみ」を許可してください。'));
    else Alert.alert(t('保存できませんでした'), t('もう一度試してください。'));
  };
  // Dragging down fades the black background, as in X
  const onDrag = (dy: number) => fade.setValue(Math.max(0.3, 1 - Math.abs(dy) / 400));
  const m = shown?.media[index];

  return (
    <Modal visible={!!shown} transparent animationType="none" onRequestClose={close} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <StatusBar hidden={!chrome} barStyle="light-content" />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: fade }]} />
      {shown && (
        <FlatList
          data={shown.media}
          horizontal
          pagingEnabled
          extraData={index}
          initialScrollIndex={shown.index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(x) => x.id}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: i }) =>
            item.type === 'video' || item.type === 'gifv' ? (
              <VideoPage m={item} width={width} height={height} active={i === index} onTap={() => setChrome((c) => !c)} />
            ) : (
              <Page m={item} width={width} height={height} onTap={() => setChrome((c) => !c)} onClose={close} onDrag={onDrag} />
            )
          }
        />
      )}
      {chrome && (
        <>
          <View style={[styles.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
            <Pressable onPress={close} hitSlop={10} style={styles.round} accessibilityLabel={t('とじる')}>
              <Svg width={20} height={20} viewBox="0 0 24 24">
                <Path d="M6 6l12 12M18 6L6 18" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
              </Svg>
            </Pressable>
            {shown && shown.media.length > 1 && (
              <Text style={styles.counter}>
                {index + 1} / {shown.media.length}
              </Text>
            )}
            <Pressable onPress={save} disabled={saving || !m} hitSlop={10} style={[styles.round, saving && { opacity: 0.5 }]} accessibilityLabel={t('写真に保存')}>
              {saving ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path d="M12 4v11M7 10l5 5 5-5M5 19h14" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </Svg>
              )}
            </Pressable>
          </View>
          {m?.description ? (
            <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
              {alt ? (
                <Pressable onPress={() => setAlt(false)} style={styles.altBox}>
                  <Text style={styles.altText}>{m.description}</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => setAlt(true)} style={styles.altBadge} accessibilityLabel={t('画像の説明(ALT)')}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>ALT</Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(40,40,40,0.75)', alignItems: 'center', justifyContent: 'center' },
  counter: { color: '#fff', fontWeight: '700', fontSize: 15 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, alignItems: 'flex-start' },
  altBadge: { paddingHorizontal: 12, height: 30, borderRadius: 8, backgroundColor: 'rgba(40,40,40,0.8)', justifyContent: 'center' },
  altBox: { backgroundColor: 'rgba(20,20,20,0.88)', borderRadius: 14, padding: 14, maxHeight: 260 },
  altText: { color: '#fff', fontSize: 15, lineHeight: 22 },
});
