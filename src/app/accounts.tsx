import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { select } from '@/lib/haptics';
import { t } from '@/lib/i18n';

import { useStore } from '@/lib/store';

export default function Accounts() {
  const { accounts, current, colors, switchAccount, removeAccount } = useStore();
  return (
    <ScrollView style={{ backgroundColor: colors.raised }} contentContainerStyle={styles.root}>
      <Text style={[styles.title, { color: colors.text }]}>{t('アカウント')}</Text>
      {accounts.map((a) => {
        const on = a.key === current?.key;
        return (
          <Pressable
            key={a.key}
            onPress={async () => {
              if (on) {
                // The account in use: open its profile
                router.back();
                setTimeout(() => router.push({ pathname: '/profile/[id]', params: { id: a.id } }), 350);
                return;
              }
              await switchAccount(a.key);
              router.back();
            }}
            onLongPress={() => {
              select();
              Alert.alert(`@${a.acct}`, t('このアカウントからログアウトしますか？ Mumblo からアカウントが消えます。'), [
                { text: t('キャンセル'), style: 'cancel' },
                { text: t('ログアウトする'), style: 'destructive', onPress: () => removeAccount(a.key) },
              ]);
            }}
            delayLongPress={400}
            accessibilityState={{ selected: on }}
            style={[styles.row, { backgroundColor: on ? colors.accentSoft : 'transparent' }]}
          >
            <View style={[styles.avatarWrap, { backgroundColor: a.color }]}>
              <Image source={a.avatar} style={styles.avatar} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{a.displayName}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
                @{a.acct}
              </Text>
            </View>
            <View style={[styles.colorDot, { backgroundColor: a.color }]} />
            {on && <Text style={{ color: colors.accentText, fontSize: 18, fontWeight: '700' }}>✓</Text>}
          </Pressable>
        );
      })}
      <Pressable onPress={() => router.push('/login')} style={styles.row}>
        <View style={[styles.add, { borderColor: colors.accentLine }]}>
          <Text style={{ color: colors.accentText, fontSize: 22 }}>+</Text>
        </View>
        <Text style={{ color: colors.accentText, fontWeight: '600', fontSize: 15 }}>{t('アカウントを追加')}</Text>
      </Pressable>
      <Text style={[styles.note, { color: colors.muted }]}>{t('アカウントごとにアプリの色が変わります。追加したアカウントには、ほかと重ならない色が付きます。使っているアカウントを押すとプロフィール、長押しするとログアウトできます。')}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { padding: 16, paddingTop: 24, gap: 6 },
  title: { fontSize: 17, fontWeight: '700', marginBottom: 6, marginLeft: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingHorizontal: 12, borderRadius: 16 },
  avatarWrap: { width: 42, height: 42, borderRadius: 12, padding: 2 },
  avatar: { width: 38, height: 38, borderRadius: 10 },
  colorDot: { width: 12, height: 12, borderRadius: 6 },
  add: { width: 42, height: 42, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, lineHeight: 18, margin: 6 },
});
