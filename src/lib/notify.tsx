// Watches for new notifications while the app is open:
// - shows a small banner at the top when something arrives and you are not on the Notifications tab
// - tells the tab bar whether there is anything unread (the blinking dot)
//
// The read position is the server's notifications marker, so reading on the web also clears the dot.

import { usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { tap } from './haptics';
import { compareIds, type Notification } from './mastodon';
import { useStore } from './store';

const POLL_MS = 20000;

type NotifyState = {
  unread: boolean;
  banner: Notification | null;
  dismissBanner: () => void;
  markAllRead: () => void;
};

const NotifyContext = createContext<NotifyState>({ unread: false, banner: null, dismissBanner: () => {}, markAllRead: () => {} });

export function NotifyProvider({ children }: { children: ReactNode }) {
  const { client, settings, current } = useStore();
  const pathname = usePathname();
  const onNotifications = pathname === '/notifications';
  const [latestId, setLatestId] = useState<string | null>(null);
  const [readId, setReadId] = useState<string | null>(null);
  const [banner, setBanner] = useState<Notification | null>(null);
  const seen = useRef<string | null>(null);
  const onNotificationsRef = useRef(onNotifications);
  onNotificationsRef.current = onNotifications;

  // Start again for each account
  useEffect(() => {
    setLatestId(null);
    setReadId(null);
    setBanner(null);
    seen.current = null;
  }, [current?.key]);

  const poll = useCallback(async () => {
    if (!client || AppState.currentState !== 'active') return;
    try {
      const [list, marker] = await Promise.all([client.latestNotifications(10), readId === null ? client.notificationMarker() : Promise.resolve(readId)]);
      if (readId === null) setReadId(marker ?? '0');
      const newest = list[0];
      if (!newest) return;
      setLatestId(newest.id);
      // The first poll only learns where we are; later polls announce what is new
      if (seen.current !== null && compareIds(newest.id, seen.current) > 0 && !onNotificationsRef.current && settings.inAppBanner) {
        setBanner(newest);
        tap();
      }
      seen.current = newest.id;
    } catch {
      // try again next time
    }
  }, [client, readId, settings.inAppBanner]);

  useEffect(() => {
    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [poll]);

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
