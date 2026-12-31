import { useCallback } from 'react';

import { StatusListScreen } from '@/components/StatusListScreen';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

// Posts you favourited
export default function Favourites() {
  const { client } = useStore();
  const load = useCallback(async (next: string | null) => client!.favourites(next), [client]);
  return <StatusListScreen title={t('お気に入り')} load={load} empty={t('お気に入りにした投稿はまだありません。')} />;
}
