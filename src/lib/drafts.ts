// Unsent posts kept on this iPhone, separately for each account.
// Mastodon has no drafts of its own, so these never leave the device.
// Images are kept as the server's upload; the server deletes uploads that were
// never posted after about a day, so older drafts come back without them.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MediaAttachment, Status } from './mastodon';

export type DraftMedia = { media: MediaAttachment; description: string };

export type Draft = {
  id: string;
  savedAt: number;
  text: string;
  cw: string | null;
  visibility: Status['visibility'];
  poll: { options: string[]; expiresIn: number; multiple: boolean } | null;
  media: DraftMedia[];
  replyTo?: string;
  quoteId?: string;
};

export const MEDIA_KEEP_MS = 20 * 60 * 60 * 1000;
const MAX_DRAFTS = 50;
const key = (account: string) => `mumblo.drafts.${account}`;

export async function loadDrafts(account: string): Promise<Draft[]> {
  try {
    const raw = await AsyncStorage.getItem(key(account));
    const list = raw ? (JSON.parse(raw) as Draft[]) : [];
    return list.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function saveDraft(account: string, draft: Omit<Draft, 'id' | 'savedAt'> & { id?: string }): Promise<Draft> {
  const list = await loadDrafts(account);
  const saved: Draft = { ...draft, id: draft.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, savedAt: Date.now() };
  const next = [saved, ...list.filter((d) => d.id !== saved.id)].slice(0, MAX_DRAFTS);
  await AsyncStorage.setItem(key(account), JSON.stringify(next));
  return saved;
}

export async function deleteDraft(account: string, id: string) {
  const list = await loadDrafts(account);
  await AsyncStorage.setItem(key(account), JSON.stringify(list.filter((d) => d.id !== id)));
}

/** A one-line summary for the list */
export function draftTitle(d: Draft) {
  const body = (d.cw ? `⚠ ${d.cw}` : d.text).replace(/\s+/g, ' ').trim();
  if (body) return body;
  if (d.poll) return d.poll.options.filter(Boolean).join(' / ');
  return '';
}
