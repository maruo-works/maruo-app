// 画面が使う「保存の窓口」。本物（Supabase）と見本（メモリ）が同じ形を持つ。
import type { NewTask, Task, TaskPatch } from '../domain/task.ts';

export interface TaskStore {
  /** 期限の切れたごみ箱の行を消してから、全部の行を返す */
  load(): Promise<Task[]>;
  /** 同じ id で何回呼んでも1件。保存されている行を返す */
  add(task: NewTask): Promise<Task>;
  /** 1件も変わらなければ失敗にする */
  update(id: string, patch: TaskPatch): Promise<Task>;
  /** ごみ箱の行を完全に消して、消した件数を返す */
  emptyTrash(): Promise<number>;
}

export type StoreErrorCode = 'AUTH' | 'NOT_FOUND' | 'FAILED';

export class StoreError extends Error {
  code: StoreErrorCode;
  constructor(code: StoreErrorCode, detail?: string) {
    super(detail ?? code);
    this.name = 'StoreError';
    this.code = code;
  }
}
