// Save a post's picture or video to the Photos app.
// Only "add to Photos" permission is asked for: Mumblo never reads your library this way.

import { Directory, File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';

import type { MediaAttachment } from './mastodon';

export type SaveResult = 'saved' | 'denied' | 'failed';

export async function saveMedia(m: MediaAttachment): Promise<SaveResult> {
  const url = m.url ?? m.remote_url ?? m.preview_url;
  if (!url) return 'failed';
  const perm = await requestPermissionsAsync(true).catch(() => null);
  if (!perm?.granted) return 'denied';
  const dir = new Directory(Paths.cache, 'save');
  try {
    if (!dir.exists) dir.create();
    const file = await File.downloadFileAsync(url, dir, { idempotent: true });
    try {
      await Asset.create(file.uri);
    } finally {
      file.delete();
    }
    return 'saved';
  } catch {
    return 'failed';
  }
}
