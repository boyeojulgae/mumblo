// What the current server can do: whether it runs Boyeodon, and (for admins)
// its CPU, memory and disk usage, refreshed while the app is open.

import { useEffect, useState } from 'react';

import { ApiError, canSendReactions, isBoyeodon, type Client, type ServerStats } from './mastodon';

export type ServerInfo = { version: string; title: string; boyeodon: boolean; canReact: boolean; isAdmin: boolean };

const cache = new Map<string, ServerInfo>();

export function useServerInfo(client: Client | null) {
  const [info, setInfo] = useState<ServerInfo | null>(client ? cache.get(client.domain) ?? null : null);
  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    (async () => {
      try {
        const instance = await client.instance();
        let isAdmin = false;
        if (isBoyeodon(instance.version)) {
          try {
            await client.serverStats();
            isAdmin = true;
          } catch (e) {
            if (!(e instanceof ApiError)) throw e;
          }
        }
        const next = { version: instance.version, title: instance.title, boyeodon: isBoyeodon(instance.version), canReact: canSendReactions(instance.version), isAdmin };
        cache.set(client.domain, next);
        if (!cancelled) setInfo(next);
      } catch {
        // offline: keep what we had
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client]);
  return info;
}

export function useServerStats(client: Client | null, enabled: boolean, intervalMs = 5000) {
  const [stats, setStats] = useState<ServerStats | null>(null);
  useEffect(() => {
    if (!client || !enabled) return;
    let cancelled = false;
    const load = async () => {
      try {
        const s = await client.serverStats();
        if (!cancelled) setStats(s);
      } catch {
        // ignore; try again next time
      }
    };
    load();
    const timer = setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client, enabled, intervalMs]);
  return stats;
}

export const WARN_PERCENT = 85;
