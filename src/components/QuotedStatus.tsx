import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { EmojiText, RichText } from '@/components/RichText';
import type { Status } from '@/lib/mastodon';
import type { Palette } from '@/lib/theme';

// The post being quoted, shown under the text while writing a quote
export function QuotedStatus({ status, colors }: { status: Status; colors: Palette }) {
  const a = status.account;
  const media = status.media_attachments.find((m) => m.type === 'image' || m.type === 'gifv');
  return (
    <View style={[styles.box, { borderColor: colors.chipLine }]}>
      <View style={styles.head}>
        <Image source={a.avatar_static} style={styles.avatar} />
        <EmojiText text={a.display_name || a.username} emojis={a.emojis} size={14} style={{ color: colors.text, fontWeight: '700', fontSize: 13, flexShrink: 1 }} numberOfLines={1} />
        <Text style={{ color: colors.muted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
          @{a.acct}
        </Text>
      </View>
      <RichText html={status.content} emojis={status.emojis} linkColor={colors.accentText} style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} numberOfLines={5} emojiSize={17} />
      {media && <Image source={media.preview_url ?? media.url} style={[styles.media, { backgroundColor: colors.media }]} contentFit="cover" />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 14, padding: 10, gap: 5 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 20, height: 20, borderRadius: 6 },
  media: { height: 110, borderRadius: 10, width: '100%' },
});
