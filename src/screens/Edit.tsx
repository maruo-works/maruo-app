// S-03 詳細・編集（F-02, F-05, F-06）
import { useEffect, useState, type FormEvent } from 'react';
import { remainingLabel, toDue } from '../domain/due.ts';
import { editInputs, editPatch } from '../domain/edit.ts';
import { TITLE_MAX, type Task, type TaskPatch } from '../domain/task.ts';
import { titleError } from './messages.ts';

type Props = {
  task: Task;
  now: Date;
  onSave: (patch: TaskPatch) => Promise<boolean>;
  onToggle: (task: Task, edits: TaskPatch) => void;
  onDelete: (task: Task) => void;
  onBack: () => void;
};

export function Edit({ task, now, onSave, onToggle, onDelete, onBack }: Props) {
  // 開いたときの値を覚えておく。あとで取り直されても、入力は上書きしない
  const [initial] = useState(() => editInputs(task));
  const [inputs, setInputs] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const done = task.completed_at !== null;

  /** 変えた項目。入力に誤りがあれば文言を出して null */
  function edits(): TaskPatch | null {
    const result = editPatch(initial, inputs);
    if (!result.ok) {
      setProblem(titleError(result.code));
      return null;
    }
    setProblem(null);
    return result.patch;
  }

  async function saveAndBack(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;
    const patch = edits();
    if (!patch) return;
    if (Object.keys(patch).length === 0) return onBack();
    setSaving(true);
    const ok = await onSave(patch);
    setSaving(false);
    if (ok) onBack();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) void saveAndBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  let preview = null;
  try {
    preview = remainingLabel(toDue(inputs.date, inputs.time).due_at, now);
  } catch {
    // 入力の途中
  }

  return (
    <form className="screen" onSubmit={saveAndBack}>
      <header className="bar">
        <button type="button" className="back" disabled={saving} onClick={() => void saveAndBack()}>
          ← 戻る
        </button>
      </header>
      <main className="content form">
        <label>
          <span>
            題名 <small>{[...inputs.title].length}/{TITLE_MAX}</small>
          </span>
          <input value={inputs.title} onChange={(e) => setInputs({ ...inputs, title: e.target.value })} />
        </label>
        <fieldset>
          <legend>期日</legend>
          <label>
            <span>日付</span>
            <input
              type="date"
              value={inputs.date}
              onChange={(e) =>
                setInputs({ ...inputs, date: e.target.value, time: e.target.value ? inputs.time : '' })
              }
            />
          </label>
          <label>
            <span>時刻</span>
            <input
              type="time"
              value={inputs.time}
              disabled={inputs.date === ''}
              onChange={(e) => setInputs({ ...inputs, time: e.target.value })}
            />
          </label>
          <p className="hint">時刻を空にすると 23:59 になります</p>
          <button type="button" onClick={() => setInputs({ ...inputs, date: '', time: '' })}>
            期日を消す
          </button>
        </fieldset>
        {preview && (
          <p className={preview.overdue && !done ? 'overdue' : undefined}>
            残り日数：{preview.overdue && !done ? '⚠ ' : ''}
            {preview.text}
          </p>
        )}
        {problem && (
          <p className="problem" role="alert">
            ⚠ {problem}
          </p>
        )}
      </main>
      <footer className="actions">
        <div className="pair">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              const patch = edits();
              if (patch) onToggle(task, patch);
            }}
          >
            {done ? '未完了に戻す' : '完了にする'}
          </button>
          <button type="button" className="danger" disabled={saving} onClick={() => onDelete(task)}>
            削除
          </button>
        </div>
        <button type="submit" className="primary" disabled={saving}>
          {saving ? '保存中…' : '保存して戻る'}
        </button>
      </footer>
    </form>
  );
}
