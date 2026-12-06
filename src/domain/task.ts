// タスクの形・状態・並び順・題名の確かめ。

import { daysUntilPurge } from './due.ts';

export type Task = {
  id: string;
  title: string;
  /** 期日（UTC の ISO 8601）。null は期日なし */
  due_at: string | null;
  due_time_set: boolean;
  completed_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type NewTask = Pick<Task, 'id' | 'title' | 'due_at' | 'due_time_set'>;
export type TaskPatch = Partial<
  Pick<Task, 'title' | 'due_at' | 'due_time_set' | 'completed_at' | 'deleted_at'>
>;

export type TaskState = 'open' | 'done' | 'deleted';

/** 状態の列は持たず、日時の列から決める（完了 → 削除 → 戻す で、完了していた事実が残る） */
export function taskState(task: Pick<Task, 'completed_at' | 'deleted_at'>): TaskState {
  if (task.deleted_at !== null) return 'deleted';
  return task.completed_at !== null ? 'done' : 'open';
}

const time = (iso: string): number => new Date(iso).getTime();

/** 未完了：期日の早い順。期日なしは末尾。同じなら作った順。 */
export function openTasks(tasks: readonly Task[]): Task[] {
  const dueKey = (t: Task) => (t.due_at === null ? Number.MAX_SAFE_INTEGER : time(t.due_at));
  return tasks
    .filter((t) => taskState(t) === 'open')
    .sort((a, b) => dueKey(a) - dueKey(b) || time(a.created_at) - time(b.created_at));
}

/** 完了：完了した日時の新しい順。 */
export function doneTasks(tasks: readonly Task[]): Task[] {
  return tasks
    .filter((t) => taskState(t) === 'done')
    .sort((a, b) => time(b.completed_at!) - time(a.completed_at!));
}

/** ごみ箱：期限が切れていないものを、削除した日時の新しい順。 */
export function trashedTasks(tasks: readonly Task[], now: Date): Task[] {
  return tasks
    .filter((t) => t.deleted_at !== null && daysUntilPurge(t.deleted_at, now) > 0)
    .sort((a, b) => time(b.deleted_at!) - time(a.deleted_at!));
}

export const TITLE_MAX = 200;

export type TitleResult =
  | { ok: true; title: string }
  | { ok: false; code: 'TITLE_EMPTY' | 'TITLE_TOO_LONG' };

/** 改行は空白にし、前後の空白（全角も）を除いてから数える。数え方は DB と同じ「文字（コードポイント）」。 */
export function checkTitle(input: string): TitleResult {
  const title = input.replace(/[\r\n]+/g, ' ').trim();
  if (title === '') return { ok: false, code: 'TITLE_EMPTY' };
  if ([...title].length > TITLE_MAX) return { ok: false, code: 'TITLE_TOO_LONG' };
  return { ok: true, title };
}
