import { router } from 'expo-router';

import type { Status } from './mastodon';

// Posts already on screen, so the detail screen can show one before it loads
export const statusCache = new Map<string, Status>();

export function openStatus(s: Status) {
  const target = s.reblog ?? s;
  statusCache.set(target.id, target);
  router.push({ pathname: '/status/[id]', params: { id: target.id } });
}

export const openProfile = (id: string) => router.push({ pathname: '/profile/[id]', params: { id } });
