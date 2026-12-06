// 一覧のデータと操作。画面の更新のしかたは設計 10.5。
import { useCallback, useEffect, useRef, useState } from 'react';
import { StoreError, type TaskStore } from './data/store.ts';
import { applyPending, putRow, type Pending } from './domain/overlay.ts';
import type { NewTask, Task, TaskPatch } from './domain/task.ts';

export const MESSAGES = {
  load: '一覧を読み込めませんでした。データは消えていません。電波を確かめて、「もう一度読み込む」を押してください。',
  add: '登録できませんでした。入力した題名は残してあります。電波を確かめて、もう一度「追加」を押してください。',
  save: '保存できませんでした。入力した内容はこの画面に残っています。電波を確かめて、もう一度「保存」を押してください。',
  change: '変えられませんでした。元の状態に戻してあります。電波を確かめて、もう一度押してください。',
  undoDelete: '戻せませんでした。ごみ箱から戻せます。',
  auth: 'ログインの有効期限が切れました。もう一度ログインしてください。',
} as const;

export type Status = 'loading' | 'ready' | 'error';

export function useTasks(store: TaskStore, onAuthLost: () => void) {
  const [confirmed, setConfirmed] = useState<Task[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);

  const nextOp = useRef(1);
  const writes = useRef(0); // 読み込み中に書き込みがあったかを見る
  const queues = useRef(new Map<string, Promise<unknown>>());

  // 親が描き直すたびに関数が作り直されても、一覧を読み直さないよう ref で持つ
  const authLost = useRef(onAuthLost);
  useEffect(() => {
    authLost.current = onAuthLost;
  });

  const fail = useCallback((cause: unknown, message: string) => {
    if (cause instanceof StoreError && cause.code === 'AUTH') {
      setError(MESSAGES.auth);
      authLost.current();
    } else {
      setError(message);
    }
  }, []);

  /** 同じ行への操作は、前の返事が来てから次を送る（削除より先に「戻す」が届くのを防ぐ） */
  const inOrder = useCallback(<T,>(id: string, job: () => Promise<T>): Promise<T> => {
    const result = (queues.current.get(id) ?? Promise.resolve()).then(job);
    queues.current.set(
      id,
      result.then(
        () => {},
        () => {},
      ),
    );
    return result;
  }, []);

  const reload = useCallback(async () => {
    try {
      let rows: Task[];
      let before: number;
      do {
        before = writes.current;
        await Promise.all(queues.current.values());
        rows = await store.load();
      } while (before !== writes.current); // 古い内容で上書きしないよう読み直す
      setConfirmed(rows);
      setStatus('ready');
      setError(null);
    } catch (cause) {
      setStatus((s) => (s === 'loading' ? 'error' : s));
      fail(cause, MESSAGES.load);
    }
  }, [store, fail]);

  useEffect(() => {
    void reload();
    // 別の端末で直した内容は、画面に戻ってきたときに取り直す
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  /** 先に画面を変えて送る。成功したら true */
  const send = useCallback(
    async (op: Pending, request: () => Promise<Task>, message: string): Promise<boolean> => {
      const id = op.kind === 'add' ? op.row.id : op.id;
      writes.current += 1;
      setPending((list) => [...list, op]);
      setError(null);
      try {
        const row = await inOrder(id, request);
        setConfirmed((rows) => putRow(rows, row));
        return true;
      } catch (cause) {
        fail(cause, message);
        return false;
      } finally {
        setPending((list) => list.filter((p) => p.opId !== op.opId));
      }
    },
    [fail, inOrder],
  );

  const add = useCallback(
    (task: NewTask) => {
      const at = new Date().toISOString();
      const row: Task = { ...task, completed_at: null, deleted_at: null, created_at: at, updated_at: at };
      return send({ opId: nextOp.current++, kind: 'add', row }, () => store.add(task), MESSAGES.add);
    },
    [send, store],
  );

  const change = useCallback(
    (id: string, patch: TaskPatch, message: string = MESSAGES.change) =>
      send({ opId: nextOp.current++, kind: 'patch', id, patch }, () => store.update(id, patch), message),
    [send, store],
  );

  /** 返事を待ってから画面を変える（編集の保存） */
  const save = useCallback(
    async (id: string, patch: TaskPatch): Promise<boolean> => {
      writes.current += 1;
      setError(null);
      try {
        const row = await inOrder(id, () => store.update(id, patch));
        setConfirmed((rows) => putRow(rows, row));
        return true;
      } catch (cause) {
        fail(cause, MESSAGES.save);
        return false;
      }
    },
    [fail, inOrder, store],
  );

  /** 取り消せないので、返事を待つ */
  const emptyTrash = useCallback(async (): Promise<boolean> => {
    writes.current += 1;
    setError(null);
    try {
      await Promise.all(queues.current.values());
      await store.emptyTrash();
      setConfirmed((rows) => rows.filter((t) => t.deleted_at === null));
      return true;
    } catch (cause) {
      fail(cause, MESSAGES.change);
      return false;
    }
  }, [fail, store]);

  return {
    tasks: applyPending(confirmed, pending),
    status,
    error,
    reload,
    add,
    change,
    save,
    emptyTrash,
  };
}

export type Tasks = ReturnType<typeof useTasks>;
