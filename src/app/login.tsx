import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Boyeo } from '@/components/Boyeo';
import { testSignInError, useStore } from '@/lib/store';
import { t } from '@/lib/i18n';

export default function Login() {
  const { addAccount, colors, current } = useStore();
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const ok = await addAccount(domain);
      if (ok) router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.inner}>
        {current && (
          <Pressable onPress={() => router.back()} style={styles.cancel} hitSlop={8}>
            <Text style={{ color: colors.accentText, fontSize: 15 }}>{t('キャンセル')}</Text>
          </Pressable>
        )}
        <View style={styles.hero}>
          <Boyeo size={110} />
          <Text style={[styles.title, { color: colors.text }]}>Mumblo</Text>
          <Text style={[styles.lead, { color: colors.muted }]}>{t('使っている Mastodon のサーバーを入れてください')}</Text>
          {/* CI test builds only: why the test accounts didn't sign in */}
          {!!testSignInError && <Text style={{ color: '#e5484d', fontSize: 12, textAlign: 'center' }}>Test sign-in failed: {testSignInError}</Text>}
        </View>
        <View style={styles.form}>
          <TextInput
            value={domain}
            onChangeText={setDomain}
            placeholder={t('例: pulpunte-chinpun.xyz')}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            onSubmitEditing={submit}
            accessibilityLabel={t('サーバーのアドレス')}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.line }]}
          />
          {error && <Text style={[styles.error, { color: colors.warn }]}>{error}</Text>}
          <Pressable onPress={submit} disabled={busy || !domain.trim()} style={[styles.button, { backgroundColor: colors.accent, opacity: busy || !domain.trim() ? 0.6 : 1 }]}>
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t('ログイン')}</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inner: { flex: 1, padding: 24, justifyContent: 'flex-end', gap: 28 },
  cancel: { position: 'absolute', top: 12, left: 20 },
  hero: { alignItems: 'center', gap: 10, marginBottom: 'auto', marginTop: 80 },
  title: { fontSize: 32, fontWeight: '800' },
  lead: { fontSize: 14 },
  form: { gap: 12 },
  input: { height: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, fontSize: 16 },
  error: { fontSize: 13 },
  button: { height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700' },
});
