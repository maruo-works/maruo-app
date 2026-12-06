// S-04 ごみ箱（F-06）
import { useRef, useState } from 'react';
import { trashLabel } from '../domain/due.ts';
import { trashedTasks, type Task } from '../domain/task.ts';

type Props = {
  tasks: Task[];
  now: Date;
  onRestore: (task: Task) => void;
  onEmpty: () => Promise<void>;
  onBack: () => void;
};

export function Trash({ tasks, now, onRestore, onEmpty, onBack }: Props) {
  const rows = trashedTasks(tasks, now);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <header className="bar">
        <button type="button" className="back" onClick={onBack}>
          ← 戻る
        </button>
        <h1>ごみ箱</h1>
      </header>
      <main className="content">
        {rows.length === 0 ? (
          <p className="empty">ごみ箱は空です。削除したタスクは30日ここに残ります。</p>
        ) : (
          <>
            <p className="hint">削除して30日たつと自動で消えます。</p>
            <ul className="rows">
              {rows.map((task) => (
                <li key={task.id} className="row trashed">
                  <span className="body">
                    <span className="title">{task.title}</span>
                    <span className="due">{trashLabel(task.deleted_at!, now)}</span>
                  </span>
                  <button type="button" aria-label={`戻す：${task.title}`} onClick={() => onRestore(task)}>
                    戻す
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      {rows.length > 0 && (
        <footer className="actions">
          <button type="button" className="danger" disabled={busy} onClick={() => dialog.current?.showModal()}>
            🗑 ごみ箱を空にする
          </button>
        </footer>
      )}
      <dialog ref={dialog}>
        <p>ごみ箱を空にしますか？ {rows.length}件を完全に削除します。元に戻せません。</p>
        <div className="pair">
          <button type="button" autoFocus onClick={() => dialog.current?.close()}>
            やめる
          </button>
          <button
            type="button"
            className="danger"
            onClick={async () => {
              dialog.current?.close();
              setBusy(true);
              await onEmpty();
              setBusy(false);
            }}
          >
            {rows.length}件を完全に削除
          </button>
        </div>
      </dialog>
    </>
  );
}
