// S-02 一覧（F-01, F-03, F-04, F-05）
import { useState, type FormEvent } from 'react';
import { formatDue, remainingLabel } from '../domain/due.ts';
import { checkTitle, doneTasks, openTasks, type Task } from '../domain/task.ts';
import { titleError } from './messages.ts';
import type { Tasks } from '../useTasks.ts';

export type Tab = 'open' | 'done';

type Props = {
  data: Tasks;
  now: Date;
  tab: Tab;
  /** 入力欄の中身は画面を移っても残す */
  draft: string;
  onDraft: (value: string) => void;
  onTab: (tab: Tab) => void;
  onOpen: (id: string) => void;
  onToggle: (task: Task) => void;
  onSettings: () => void;
};

export function List({ data, now, tab, draft, onDraft, onTab, onOpen, onToggle, onSettings }: Props) {
  const open = openTasks(data.tasks);
  const done = doneTasks(data.tasks);
  const shown = tab === 'open' ? open : done;
  const firstUndated = tab === 'open' ? open.find((t) => t.due_at === null)?.id : undefined;

  return (
    <>
      <header className="bar">
        <h1>マイタスク</h1>
        <button type="button" className="icon" aria-label="設定" onClick={onSettings}>
          ⚙
        </button>
      </header>
      <nav className="tabs">
        <button type="button" aria-pressed={tab === 'open'} onClick={() => onTab('open')}>
          未完了 {open.length}
        </button>
        <button type="button" aria-pressed={tab === 'done'} onClick={() => onTab('done')}>
          完了 {done.length}
        </button>
      </nav>

      <main className="content">
        {data.status === 'loading' && (
          <div aria-label="読み込み中">
            {[0, 1, 2, 3].map((n) => (
              <div key={n} className="skeleton" />
            ))}
          </div>
        )}
        {data.status === 'ready' && shown.length === 0 && (
          <p className="empty">
            {tab === 'done'
              ? '完了したタスクはまだありません。'
              : done.length > 0
                ? '未完了のタスクはありません。'
                : 'まだタスクがありません。下の欄に1行入れると、ここに並びます。例：『統計の課題』'}
          </p>
        )}
        <ul className="rows">
          {shown.map((task) => (
            <Row
              key={task.id}
              task={task}
              now={now}
              heading={task.id === firstUndated}
              onOpen={onOpen}
              onToggle={onToggle}
            />
          ))}
        </ul>
      </main>

      {tab === 'open' && <Composer data={data} draft={draft} onDraft={onDraft} />}
    </>
  );
}

type RowProps = {
  task: Task;
  now: Date;
  heading: boolean;
  onOpen: (id: string) => void;
  onToggle: (task: Task) => void;
};

function Row({ task, now, heading, onOpen, onToggle }: RowProps) {
  const done = task.completed_at !== null;
  const left = remainingLabel(task.due_at, now);
  const overdue = !done && left.overdue;
  return (
    <>
      {heading && <li className="heading">期日なし</li>}
      <li className="row">
        <button
          type="button"
          className="check"
          aria-label={`${done ? '未完了に戻す' : '完了にする'}：${task.title}`}
          onClick={() => onToggle(task)}
        >
          {done ? '☑' : '☐'}
        </button>
        <button type="button" className="body" onClick={() => onOpen(task.id)}>
          <span className="title">{task.title}</span>
          <span className={overdue ? 'due overdue' : 'due'}>
            {task.due_at === null ? (
              '期日なし'
            ) : (
              <>
                {!done && <strong>{overdue ? `⚠ ${left.text}` : left.text}</strong>}
                {formatDue(task.due_at, now)}
              </>
            )}
          </span>
        </button>
      </li>
    </>
  );
}

function Composer({ data, draft, onDraft }: Pick<Props, 'data' | 'draft' | 'onDraft'>) {
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = checkTitle(draft);
    if (!checked.ok) {
      setProblem(titleError(checked.code));
      return;
    }
    setProblem(null);
    const typed = draft;
    onDraft('');
    const ok = await data.add({
      id: crypto.randomUUID(),
      title: checked.title,
      due_at: null,
      due_time_set: false,
    });
    if (!ok) onDraft(typed);
  }

  return (
    <form className="composer" onSubmit={submit}>
      {problem && (
        <p className="problem" role="alert">
          ⚠ {problem}
        </p>
      )}
      <input
        aria-label="題名"
        placeholder="＋ 1行で追加…"
        enterKeyHint="send"
        autoComplete="off"
        value={draft}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={(e) => {
          // 日本語の変換を確定する Enter では登録しない
          if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
        }}
      />
      <button type="submit" aria-label="追加">
        ↵
      </button>
    </form>
  );
}
