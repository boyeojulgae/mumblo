// Notices from the server's admins (Mastodon "announcements"), shown at the top of Home
// until they are dismissed. Dismissing is saved on the server, so the web stops showing them too.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RichText } from '@/components/RichText';
import { tap } from '@/lib/haptics';
import { t } from '@/lib/i18n';
import type { Announcement, Client } from '@/lib/mastodon';
import type { Palette } from '@/lib/theme';

export function Announcements({ client, colors }: { client: Client | null; colors: Palette }) {
  const [list, setList] = useState<Announcement[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setList([]);
    client
      ?.announcements()
      .then((l) => setList(l.filter((a) => !a.read)))
      .catch(() => {});
  }, [client]);

  const a = list[0];
  if (!a) return null;

  const dismiss = () => {
    tap();
    client?.dismissAnnouncement(a.id).catch(() => {});
    setList((l) => l.slice(1));
    setOpen(false);
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.accentSoft, borderColor: colors.accentLine }]}>
      <View style={styles.head}>
        <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '800', flex: 1 }}>
          📢 {t('サーバーからのお知らせ')}
          {list.length > 1 ? `  (${list.length})` : ''}
        </Text>
        <Pressable onPress={dismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('お知らせを閉じる')}>
          <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: '700' }}>{t('閉じる')}</Text>
        </Pressable>
      </View>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityHint={open ? undefined : t('押すと全文を表示します')}>
        <RichText html={a.content} emojis={a.emojis} linkColor={colors.accentText} style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} numberOfLines={open ? undefined : 3} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: 12, marginTop: 8, marginBottom: 4, padding: 12, borderRadius: 14, borderWidth: 1, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
