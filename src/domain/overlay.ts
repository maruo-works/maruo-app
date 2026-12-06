// 「先に画面を変えて、失敗したら戻す」の仕組み。
// サーバが確かめた行（confirmed）の上に、返事待ちの操作（pending）を重ねて画面を作る。
// 失敗した操作は pending から外すだけで元に戻る。「戻す処理」を操作ごとに書かなくてよい。

import type { Task, TaskPatch } from './task.ts';

export type Pending =
  | { opId: number; kind: 'add'; row: Task }
  | { opId: number; kind: 'patch'; id: string; patch: TaskPatch };

export function applyPending(confirmed: readonly Task[], pending: readonly Pending[]): Task[] {
  const rows = new Map(confirmed.map((t) => [t.id, t]));
  for (const op of pending) {
    if (op.kind === 'add') {
      if (!rows.has(op.row.id)) rows.set(op.row.id, op.row);
    } else {
      const row = rows.get(op.id);
      if (row) rows.set(op.id, { ...row, ...op.patch });
    }
  }
  return [...rows.values()];
}

/** サーバから返った行で置き換える（なければ足す）。 */
export function putRow(confirmed: readonly Task[], row: Task): Task[] {
  return [...confirmed.filter((t) => t.id !== row.id), row];
}
