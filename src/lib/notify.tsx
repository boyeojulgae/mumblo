import { playSound } from '@/lib/sounds';
// Watches for notifications while the app is open:
// - a banner slides down when a notification arrives live (over streaming) while
//   you are not on the Notifications tab. Notifications that came in while the app
//   was closed or in the background never pop up; they only light the dot.
// - tells the tab bar whether there is anything unread (the blinking dot)
//
// The read position is the server's notifications marker, so reading on the web also clears the dot.

import { usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { tap } from './haptics';
import { compareIds, type Notification } from './mastodon';
import { useStore } from './store';
import { useStream, useStreamEvents } from './stream';

// Only used while streaming is not connected
const FALLBACK_POLL_MS = 30000;

type NotifyState = {
  unread: boolean;
  banner: Notification | null;
  dismissBanner: () => void;
  markAllRead: () => void;
};

const NotifyContext = createContext<NotifyState>({ unread: false, banner: null, dismissBanner: () => {}, markAllRead: () => {} });

const newer = (a: string | null, b: string) => (a === null || compareIds(b, a) > 0 ? b : a);

export function NotifyProvider({ children }: { children: ReactNode }) {
  const { client, settings, current } = useStore();
  const { connected, generation } = useStream();
  const pathname = usePathname();
  const onNotifications = pathname === '/notifications';
  const [latestId, setLatestId] = useState<string | null>(null);
  const [readId, setReadId] = useState<string | null>(null);
  const [banner, setBanner] = useState<Notification | null>(null);
  const onNotificationsRef = useRef(onNotifications);
  onNotificationsRef.current = onNotifications;

  // Start again for each account
  useEffect(() => {
    setLatestId(null);
    setReadId(null);
    setBanner(null);
  }, [current?.key]);

  // Catch up quietly: when the app opens, after reconnecting, and now and then if streaming is down
  const catchUp = useCallback(async () => {
    if (!client || AppState.currentState !== 'active') return;
    try {
      const [list, marker] = await Promise.all([client.latestNotifications(1), client.notificationMarker()]);
      setReadId((r) => (marker ? newer(r, marker) : r ?? '0'));
      if (list[0]) setLatestId((l) => newer(l, list[0].id));
    } catch {
      // try again later
    }
  }, [client]);

  useEffect(() => {
    catchUp();
  }, [catchUp, generation]);

  useEffect(() => {
    if (connected) return;
    const timer = setInterval(catchUp, FALLBACK_POLL_MS);
    return () => clearInterval(timer);
  }, [connected, catchUp]);

  // Live notifications: the only ones that pop up
  useStreamEvents(client ? 'user' : null, (e) => {
    if (e.event !== 'notification') return;
    let n: Notification;
    try {
      n = JSON.parse(e.payload) as Notification;
    } catch {
      return;
    }
    setLatestId((l) => newer(l, n.id));
    if (onNotificationsRef.current || !settings.inAppBanner || AppState.currentState !== 'active') return;
    setBanner(n);
    tap();
    playSound(settings.notifySound);
  });

  const markAllRead = useCallback(() => {
    if (!client || !latestId) return;
    setReadId(latestId);
    client.setNotificationMarker(latestId).catch(() => {});
  }, [client, latestId]);

  // Opening the Notifications tab reads everything
  useEffect(() => {
    if (onNotifications) {
      markAllRead();
      setBanner(null);
    }
  }, [onNotifications, markAllRead]);

  // Hide the banner by itself after a few seconds
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 4500);
    return () => clearTimeout(timer);
  }, [banner]);

  const unread = settings.unreadDot && !!latestId && !!readId && compareIds(latestId, readId) > 0;
  return <NotifyContext.Provider value={{ unread, banner, dismissBanner: () => setBanner(null), markAllRead }}>{children}</NotifyContext.Provider>;
}

export function useNotify() {
  return useContext(NotifyContext);
}

export function describeNotification(n: Notification) {
  const who = n.account.display_name || n.account.username;
  switch (n.type) {
    case 'favourite':
      return n.reaction ? `${who} さんが ${n.reaction.url ? `:${n.reaction.name}:` : n.reaction.name} でリアクションしました` : `${who} さんがお気に入りにしました`;
    case 'reblog':
      return `${who} さんがブーストしました`;
    case 'mention':
      return `${who} さんから返信が届きました`;
    case 'follow':
      return `${who} さんにフォローされました`;
    case 'follow_request':
      return `${who} さんからフォローリクエストが届きました`;
    case 'poll':
      return 'アンケートが終わりました';
    case 'update':
      return `${who} さんが投稿を編集しました`;
    case 'status':
      return `${who} さんが投稿しました`;
    default:
      return `${who} さんからの通知`;
  }
}
