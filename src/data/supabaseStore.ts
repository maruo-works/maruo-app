// 本物の保存先。呼び方は設計 v0.3 の4章。守りは DB（GRANT と RLS）が受け持つ。
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { Task } from '../domain/task.ts';
import { StoreError, type TaskStore } from './store.ts';

const COLUMNS = 'id,title,due_at,due_time_set,completed_at,deleted_at,created_at,updated_at';
/** Data API が1回に返す行数の上限（初期値）。超える分は分けて読まないと黙って欠ける。 */
const PAGE = 1000;

function check(error: PostgrestError | null, status: number): void {
  if (!error) return;
  throw new StoreError(status === 401 ? 'AUTH' : 'FAILED', error.code);
}

export function createSupabaseStore(client: SupabaseClient): TaskStore {
  const tasks = () => client.from('tasks');

  return {
    async load() {
      const purge = await client.rpc('purge_trash');
      check(purge.error, purge.status);
      const rows: Task[] = [];
      for (let from = 0; ; from += PAGE) {
        const res = await tasks().select(COLUMNS).order('id').range(from, from + PAGE - 1);
        check(res.error, res.status);
        rows.push(...((res.data ?? []) as Task[]));
        if ((res.data?.length ?? 0) < PAGE) return rows;
      }
    },

    async add(task) {
      const inserted = await tasks()
        .upsert(task, { onConflict: 'id', ignoreDuplicates: true })
        .select(COLUMNS);
      check(inserted.error, inserted.status);
      if (inserted.data?.[0]) return inserted.data[0] as Task;
      // 送り直しで、すでに同じ id がある
      const found = await tasks().select(COLUMNS).eq('id', task.id);
      check(found.error, found.status);
      if (!found.data?.[0]) throw new StoreError('NOT_FOUND');
      return found.data[0] as Task;
    },

    async update(id, patch) {
      const res = await tasks().update(patch).eq('id', id).select(COLUMNS);
      check(res.error, res.status);
      // RLS で見えない行は、エラーではなく「0件」になる
      if (!res.data?.[0]) throw new StoreError('NOT_FOUND');
      return res.data[0] as Task;
    },

    async emptyTrash() {
      const res = await tasks().delete({ count: 'exact' }).not('deleted_at', 'is', null);
      check(res.error, res.status);
      return res.count ?? 0;
    },
  };
}
