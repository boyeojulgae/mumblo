import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Boyeo } from '@/components/Boyeo';
import { useStore } from '@/lib/store';

export default function Search() {
  const insets = useSafeAreaInsets();
  const { colors } = useStore();
  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top + 10 }]}>
      <Text style={[styles.title, { color: colors.text }]}>検索</Text>
      <View style={styles.center}>
        <Boyeo size={90} mumbling />
        <Text style={[styles.note, { color: colors.muted }]}>検索はまだ作っているところです</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20 },
  title: { fontSize: 28, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  note: { fontSize: 14 },
});
