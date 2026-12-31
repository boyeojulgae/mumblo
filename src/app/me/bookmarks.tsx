import { useCallback } from 'react';

import { StatusListScreen } from '@/components/StatusListScreen';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

// Posts you bookmarked (only you can see this list)
export default function Bookmarks() {
  const { client } = useStore();
  const load = useCallback(async (next: string | null) => client!.bookmarks(next), [client]);
  // Un-bookmarked posts stay until the list is reloaded, so a slip can be undone
  return <StatusListScreen title={t('ブックマーク')} load={load} empty={t('ブックマークした投稿はまだありません。投稿の下の🔖を押すとここに残ります。')} />;
}
