// 見本のデータで動かすための保存先。開発中だけ使う（読み込み直すと元に戻る）。
// DB の決まり（app/supabase/migrations）と同じふるまいをまねる。
import { daysUntilPurge, jstDayNumber } from '../domain/due.ts';
import type { NewTask, Task, TaskPatch } from '../domain/task.ts';
import { StoreError, type TaskStore } from './store.ts';

type Options = {
  now?: () => Date;
  /** 返事を遅らせる（ミリ秒） */
  delayMs?: number;
  /** true の間、書き込みが失敗する */
  failWrites?: () => boolean;
};

export function createMemoryStore(seed: readonly Task[], options: Options = {}): TaskStore {
  const now = options.now ?? (() => new Date());
  const rows = new Map(seed.map((t) => [t.id, { ...t }]));

  const wait = () => new Promise<void>((done) => setTimeout(done, options.delayMs ?? 0));
  const write = async () => {
    await wait();
    if (options.failWrites?.()) throw new StoreError('FAILED');
  };
  const expired = (t: Task) => t.deleted_at !== null && daysUntilPurge(t.deleted_at, now()) <= 0;

  return {
    async load() {
      await wait();
      for (const t of rows.values()) if (expired(t)) rows.delete(t.id);
      return [...rows.values()].map((t) => ({ ...t }));
    },

    async add(task: NewTask) {
      await write();
      const existing = rows.get(task.id);
      if (existing) return { ...existing };
      const at = now().toISOString();
      const row: Task = { ...task, completed_at: null, deleted_at: null, created_at: at, updated_at: at };
      rows.set(row.id, row);
      return { ...row };
    },

    async update(id: string, patch: TaskPatch) {
      await write();
      const old = rows.get(id);
      if (!old || expired(old)) throw new StoreError('NOT_FOUND');
      const at = now().toISOString();
      const next: Task = { ...old, ...patch, updated_at: at };
      if (old.deleted_at !== null && next.deleted_at !== null) {
        const keys = ['title', 'due_at', 'due_time_set', 'completed_at'] as const;
        if (keys.some((k) => next[k] !== old[k])) throw new StoreError('NOT_FOUND', 'TASK_DELETED');
        next.deleted_at = old.deleted_at;
      } else if (next.deleted_at !== null) {
        next.deleted_at = at;
      }
      if (next.completed_at !== null) next.completed_at = old.completed_at ?? at;
      rows.set(id, next);
      return { ...next };
    },

    async emptyTrash() {
      await write();
      const gone = [...rows.values()].filter((t) => t.deleted_at !== null);
      for (const t of gone) rows.delete(t.id);
      return gone.length;
    },
  };
}

/** 今日を基準にした見本のタスク（架空の内容） */
export function sampleTasks(now: Date): Task[] {
  const today = jstDayNumber(now);
  const day = (offset: number, time: string) =>
    new Date(`${new Date((today + offset) * 86_400_000).toISOString().slice(0, 10)}T${time}:00+09:00`).toISOString();
  const made = new Date(now.getTime() - 40 * 86_400_000).toISOString();
  const make = (n: number, title: string, over: Partial<Task>): Task => ({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    title,
    due_at: null,
    due_time_set: false,
    completed_at: null,
    deleted_at: null,
    created_at: new Date(Date.parse(made) + n * 1000).toISOString(),
    updated_at: made,
    ...over,
  });
  return [
    make(1, 'レポート提出', { due_at: day(-2, '17:00'), due_time_set: true }),
    make(2, '歯医者', { due_at: day(0, '15:00'), due_time_set: true }),
    make(3, '統計の課題', { due_at: day(3, '23:59') }),
    make(4, '先生に質問する', {}),
    make(5, '図書館に本を返す', { due_at: day(1, '23:59'), completed_at: day(0, '09:00') }),
    make(6, '古いメモ', { deleted_at: day(-9, '12:00') }),
  ];
}
