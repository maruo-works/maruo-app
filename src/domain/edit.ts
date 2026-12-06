// 編集画面の入力と、保存する差分。

import { toDue, toInputs } from './due.ts';
import { checkTitle, type Task, type TaskPatch, type TitleResult } from './task.ts';

export type EditInputs = { title: string; date: string; time: string };

export function editInputs(task: Task): EditInputs {
  return { title: task.title, ...toInputs(task.due_at, task.due_time_set) };
}

export type EditResult =
  | { ok: true; patch: TaskPatch }
  | { ok: false; code: Extract<TitleResult, { ok: false }>['code'] | 'INVALID_DUE' };

/**
 * 開いたときの値（initial）から変えた項目だけを返す。
 * 全項目を送ると、別の端末で直した項目を古い値で上書きしてしまう。
 */
export function editPatch(initial: EditInputs, now: EditInputs): EditResult {
  const patch: TaskPatch = {};
  if (now.title !== initial.title) {
    const checked = checkTitle(now.title);
    if (!checked.ok) return checked;
    patch.title = checked.title;
  }
  if (now.date !== initial.date || now.time !== initial.time) {
    try {
      Object.assign(patch, toDue(now.date, now.time));
    } catch {
      return { ok: false, code: 'INVALID_DUE' };
    }
  }
  return { ok: true, patch };
}
