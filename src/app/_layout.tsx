import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NotificationBanner } from '@/components/NotificationBanner';
import { MediaViewerHost } from '@/components/MediaViewer';
import { PromptHost } from '@/components/Prompt';
import { SheetHost } from '@/components/Sheet';
import { LockGate } from '@/lib/lock';
import { NotifyProvider } from '@/lib/notify';
import { StoreProvider, useStore } from '@/lib/store';
import { StreamProvider } from '@/lib/stream';

function RootStack() {
  const { ready, current, colors } = useStore();
  if (!ready) return null;
  // UI test builds (CI only) open screens without signing in
  const signedIn = !!current || !!process.env.EXPO_PUBLIC_UI_TEST;
  return (
    <LockGate>
    <StreamProvider>
      <NotifyProvider>
      <StatusBar style={colors.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="compose" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="accounts" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.55, 0.9], sheetGrabberVisible: true }} />
          <Stack.Screen name="server" />
          <Stack.Screen name="tag/[name]" />
          <Stack.Screen name="profile/[id]" />
          <Stack.Screen name="status/[id]" />
          <Stack.Screen name="report" />
          <Stack.Screen name="notification-requests" />
          <Stack.Screen name="share" options={{ animation: 'none' }} />
          <Stack.Screen name="people" />
          <Stack.Screen name="history" />
          <Stack.Screen name="me/edit-profile" />
          <Stack.Screen name="me/conversations" />
          <Stack.Screen name="me/bookmarks" />
          <Stack.Screen name="me/favourites" />
          <Stack.Screen name="me/lists" />
          <Stack.Screen name="me/list/[id]" />
          <Stack.Screen name="me/followed-tags" />
          <Stack.Screen name="me/scheduled" />
          <Stack.Screen name="me/filters" />
          <Stack.Screen name="me/muted" />
          <Stack.Screen name="game" options={{ presentation: 'fullScreenModal' }} />
        </Stack.Protected>
        <Stack.Screen name="login" options={{ presentation: signedIn ? 'modal' : 'card' }} />
      </Stack>
      {signedIn && <NotificationBanner />}
      <SheetHost />
      <MediaViewerHost />
      <PromptHost />
      </NotifyProvider>
    </StreamProvider>
    </LockGate>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <RootStack />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
