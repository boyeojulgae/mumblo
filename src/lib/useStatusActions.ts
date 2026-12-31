// Favourite, boost, bookmark and react, updating the post on screen first
// and putting it back if the server says no.

import { useCallback, useEffect } from 'react';
import { Alert } from 'react-native';

import { rememberReaction } from '@/components/ReactionPicker';
import { onStatusChange } from './events';
import { tap } from './haptics';
import { t } from './i18n';
import type { Client, Status } from './mastodon';

type Update = (id: string, fn: (s: Status) => Status) => void;

// Apply fn to the post itself (or to the reblogged post inside a boost)
export function patchStatus(s: Status, id: string, fn: (s: Status) => Status): Status {
  if (s.id === id) return fn(s);
  if (s.reblog && s.reblog.id === id) return { ...s, reblog: fn(s.reblog) };
  return s;
}

export function useStatusActions(client: Client | null, update: Update) {
  // Edits and deletes made anywhere show up in this list too
  useEffect(
    () =>
      onStatusChange((e) => {
        if (e.kind === 'edited') update(e.status.id, (old) => ({ ...e.status, favourited: old.favourited, reblogged: old.reblogged, bookmarked: old.bookmarked }));
        else update(e.id, (old) => ({ ...old, _deleted: true }));
      }),
    [update],
  );

  const run = useCallback(
    async (target: Status, optimistic: (s: Status) => Status, call: () => Promise<Status>) => {
      if (!client) return;
      const before = target;
      tap();
      update(target.id, optimistic);
      try {
        const fresh = await call();
        update(target.id, () => fresh);
      } catch (e) {
        update(target.id, () => before);
        Alert.alert(t('うまくいきませんでした'), e instanceof Error ? e.message : String(e));
      }
    },
    [client, update],
  );

  const favourite = useCallback(
    (wrapper: Status) => {
      const s = wrapper.reblog ?? wrapper;
      const on = !s.favourited;
      run(s, (x) => ({ ...x, favourited: on, favourites_count: x.favourites_count + (on ? 1 : -1), my_reaction: on ? x.my_reaction : null }), () => (on ? client!.favourite(s.id) : client!.unfavourite(s.id)));
    },
    [client, run],
  );

  const boost = useCallback(
    (wrapper: Status) => {
      const s = wrapper.reblog ?? wrapper;
      const on = !s.reblogged;
      run(s, (x) => ({ ...x, reblogged: on, reblogs_count: x.reblogs_count + (on ? 1 : -1) }), async () => {
        const res = on ? await client!.reblog(s.id) : await client!.unreblog(s.id);
        return res.reblog ?? res;
      });
    },
    [client, run],
  );

  const bookmark = useCallback(
    (wrapper: Status) => {
      const s = wrapper.reblog ?? wrapper;
      const on = !s.bookmarked;
      run(s, (x) => ({ ...x, bookmarked: on }), () => (on ? client!.bookmark(s.id) : client!.unbookmark(s.id)));
    },
    [client, run],
  );

  const react = useCallback(
    (wrapper: Status, name: string) => {
      const s = wrapper.reblog ?? wrapper;
      rememberReaction(name);
      run(
        s,
        (x) => {
          const reactions = [...(x.reactions ?? [])].map((r) => (r.name === x.my_reaction?.name ? { ...r, count: r.count - 1 } : r)).filter((r) => r.count > 0);
          const existing = reactions.find((r) => r.name === name);
          const next = existing ? reactions.map((r) => (r.name === name ? { ...r, count: r.count + 1 } : r)) : [...reactions, { name, count: 1 }];
          return { ...x, favourited: true, favourites_count: x.favourited ? x.favourites_count : x.favourites_count + 1, my_reaction: { name }, reactions: x.reactions ? next : x.reactions };
        },
        () => client!.react(s.id, name),
      );
    },
    [client, run],
  );

  return { favourite, boost, bookmark, react };
}
