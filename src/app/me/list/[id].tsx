import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { StatusListScreen } from '@/components/StatusListScreen';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

// The timeline of one of your lists
export default function ListTimeline() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const { client } = useStore();
  const load = useCallback(
    async (maxId: string | null) => {
      const items = await client!.listTimeline(id, maxId ? { max_id: maxId } : {});
      return { items, next: items.length ? items[items.length - 1].id : null };
    },
    [client, id],
  );
  return <StatusListScreen title={title || t('リスト')} load={load} empty={t('このリストにはまだ投稿がありません。人を入れるには、その人のプロフィールの「…」から「リストに追加」を選んでください。')} />;
}
