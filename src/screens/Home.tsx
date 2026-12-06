// ログイン後の画面の切り替えと、操作の流れ（設計 5.2・5.6）
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TaskStore } from '../data/store.ts';
import type { Task, TaskPatch } from '../domain/task.ts';
import { MESSAGES, useTasks } from '../useTasks.ts';
import { Snackbar, type Snack } from '../ui/Snackbar.tsx';
import { Edit } from './Edit.tsx';
import { List, type Tab } from './List.tsx';
import { Trash } from './Trash.tsx';

type Screen =
  | { name: 'list' }
  | { name: 'edit'; id: string }
  | { name: 'settings' }
  | { name: 'trash' };

type Props = { store: TaskStore; onSignOut: () => void };

export function Home({ store, onSignOut }: Props) {
  const data = useTasks(store, onSignOut);
  const [screen, setScreen] = useState<Screen>({ name: 'list' });
  const [tab, setTab] = useState<Tab>('open');
  const [draft, setDraft] = useState('');
  const [snack, setSnack] = useState<Snack | null>(null);
  const snackKey = useRef(0);
  const now = useNow();

  const say = useCallback((text: string, undo?: () => void) => {
    setSnack({ key: ++snackKey.current, text, undo });
  }, []);
  const closeSnack = useCallback(() => setSnack(null), []);
  const toList = () => setScreen({ name: 'list' });

  /** 失敗したら「完了しました」を消す（帯のエラーだけを見せる） */
  async function optimistic(text: string, request: Promise<boolean>, undo?: () => void) {
    say(text, undo);
    const mine = snackKey.current;
    if (!(await request)) setSnack((s) => (s?.key === mine ? null : s));
  }

  function toggle(task: Task, edits: TaskPatch = {}) {
    const done = task.completed_at === null;
    const completed_at = done ? new Date().toISOString() : null;
    void optimistic(
      done ? '完了しました' : '未完了に戻しました',
      data.change(task.id, { ...edits, completed_at }),
      () => void data.change(task.id, { completed_at: task.completed_at }),
    );
    toList();
  }

  function remove(task: Task) {
    void optimistic(
      '削除しました',
      data.change(task.id, { deleted_at: new Date().toISOString() }),
      () => void optimistic('戻しました', data.change(task.id, { deleted_at: null }, MESSAGES.undoDelete)),
    );
    toList();
  }

  function restore(task: Task) {
    void optimistic(
      '戻しました',
      data.change(task.id, { deleted_at: null }),
      () => void data.change(task.id, { deleted_at: new Date().toISOString() }),
    );
  }

  const editing = screen.name === 'edit' ? data.tasks.find((t) => t.id === screen.id) : undefined;
  // 別の端末で消されたなど、開いている行がなくなったら一覧へ
  const showList = screen.name === 'list' || (screen.name === 'edit' && !editing);

  return (
    <div className="screen">
      {data.error && (
        <div className="banner" role="alert">
          <span>⚠ {data.error}</span>
          <button type="button" onClick={() => void data.reload()}>
            もう一度読み込む
          </button>
        </div>
      )}

      {showList && (
        <List
          data={data}
          now={now}
          tab={tab}
          draft={draft}
          onDraft={setDraft}
          onTab={setTab}
          onOpen={(id) => setScreen({ name: 'edit', id })}
          onToggle={(task) => toggle(task)}
          onSettings={() => setScreen({ name: 'settings' })}
        />
      )}

      {editing && (
        <Edit
          key={editing.id}
          task={editing}
          now={now}
          onSave={(patch) => data.save(editing.id, patch)}
          onToggle={toggle}
          onDelete={remove}
          onBack={toList}
        />
      )}

      {screen.name === 'settings' && (
        <>
          <header className="bar">
            <button type="button" className="back" onClick={toList}>
              ← 戻る
            </button>
            <h1>設定</h1>
          </header>
          <main className="content menu">
            <button type="button" onClick={() => setScreen({ name: 'trash' })}>
              ごみ箱 ＞
            </button>
            <button type="button" onClick={onSignOut}>
              ログアウト
            </button>
          </main>
        </>
      )}

      {screen.name === 'trash' && (
        <Trash
          tasks={data.tasks}
          now={now}
          onRestore={restore}
          onEmpty={async () => {
            if (await data.emptyTrash()) say('ごみ箱を空にしました');
          }}
          onBack={() => setScreen({ name: 'settings' })}
        />
      )}

      <Snackbar snack={snack} onClose={closeSnack} />
    </div>
  );
}

/** 残り日数が日付をまたいでも古くならないよう、1分ごとに「今」を進める */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}
