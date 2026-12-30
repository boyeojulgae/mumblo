// Face ID lock: when it is on, Mumblo hides behind a lock screen whenever it leaves the
// foreground, and Face ID (or the passcode) opens it again.

import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { Boyeo } from '@/components/Boyeo';
import { useStore } from '@/lib/store';
import { t } from './i18n';

export async function biometricLabel() {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync().catch((): LocalAuthentication.AuthenticationType[] => []);
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'Face ID';
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'Touch ID';
  return t('パスコード');
}

export async function authenticate(reason = t('Mumblo のロックを解除')) {
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: t('キャンセル'), disableDeviceFallback: false }).catch(() => null);
  return !!r?.success;
}

export function LockGate({ children }: { children: ReactNode }) {
  const { settings, colors } = useStore();
  const on = settings.faceIdLock;
  const [locked, setLocked] = useState(on);
  const busy = useRef(false);

  const unlock = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    if (await authenticate()) setLocked(false);
    // The Face ID sheet itself makes the app "inactive"; wait before listening again
    setTimeout(() => (busy.current = false), 600);
  }, []);

  useEffect(() => {
    if (!on) return setLocked(false);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') setLocked(true);
      if (s === 'active' && !busy.current) setLocked((l) => (l && unlock(), l));
    });
    return () => sub.remove();
  }, [on, unlock]);

  // Ask right away on launch
  useEffect(() => {
    if (on && locked) unlock();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {children}
      {on && locked && (
        <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: colors.bg }]}>
          <Boyeo size={88} />
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 16 }}>{t('Mumblo はロック中')}</Text>
          <Pressable onPress={unlock} style={[styles.btn, { backgroundColor: colors.accent }]}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{t('ロックを解除')}</Text>
          </Pressable>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  btn: { marginTop: 28, paddingHorizontal: 28, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
