import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTitle, doneTasks, openTasks, taskState, trashedTasks, type Task } from '../src/domain/task.ts';

function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id, title: id, due_at: null, due_time_set: false, completed_at: null, deleted_at: null,
    created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', ...over,
  };
}
const ids = (list: Task[]) => list.map((t) => t.id);

test('T-F03-01 期日順。期日なしは末尾', () => {
  const list = [
    task('c', { due_at: '2026-11-03T14:59:00Z' }),
    task('a', { due_at: '2026-11-01T08:00:00Z' }),
    task('d'),
    task('b', { due_at: '2026-11-01T14:59:00Z' }),
  ];
  assert.deepEqual(ids(openTasks(list)), ['a', 'b', 'c', 'd']);
});

test('T-F03-02・03・05 同じ期日と期日なしは作った順', () => {
  const due = '2026-11-09T14:59:00Z';
  const list = [
    task('n2', { created_at: '2026-11-01T03:00:00Z' }),
    task('late', { due_at: due, created_at: '2026-11-01T10:00:00Z' }),
    task('n1', { created_at: '2026-11-01T01:00:00Z' }),
    task('early', { due_at: due, created_at: '2026-11-01T09:00:00Z' }),
  ];
  assert.deepEqual(ids(openTasks(list)), ['early', 'late', 'n1', 'n2']);
});

test('T-F03-04 年をまたいでも期日順', () => {
  const list = [
    task('2027', { due_at: '2026-12-31T15:00:00Z' }),
    task('nov', { due_at: '2026-11-01T08:00:00Z' }),
    task('dec', { due_at: '2026-12-31T14:59:00Z' }),
  ];
  assert.deepEqual(ids(openTasks(list)), ['nov', 'dec', '2027']);
});

test('元の配列を並べ替えない', () => {
  const list = [task('b'), task('a', { due_at: '2026-11-01T00:00:00Z' })];
  openTasks(list);
  assert.deepEqual(ids(list), ['b', 'a']);
});

test('状態は日時の列から決まる', () => {
  assert.equal(taskState(task('x')), 'open');
  assert.equal(taskState(task('x', { completed_at: '2026-11-02T00:00:00Z' })), 'done');
  const both = task('x', { completed_at: '2026-11-02T00:00:00Z', deleted_at: '2026-11-02T01:00:00Z' });
  assert.equal(taskState(both), 'deleted');
});

test('T-F05-05・T-F06-21 完了は新しい順。削除済みは混ざらない', () => {
  const list = [
    task('old', { completed_at: '2026-11-01T00:00:00Z' }),
    task('gone', { completed_at: '2026-11-03T00:00:00Z', deleted_at: '2026-11-03T01:00:00Z' }),
    task('new', { completed_at: '2026-11-02T00:00:00Z' }),
  ];
  assert.deepEqual(ids(doneTasks(list)), ['new', 'old']);
  assert.deepEqual(ids(openTasks(list)), []);
});

test('T-F06-19 期限の切れた行はごみ箱に出さない', () => {
  const list = [
    task('expired', { deleted_at: '2026-10-20T03:00:00Z' }),
    task('alive', { deleted_at: '2026-10-21T03:00:00Z' }),
    task('open'),
  ];
  assert.deepEqual(ids(trashedTasks(list, new Date('2026-11-18T15:00:00Z'))), ['alive']);
});

test('T-F01-04 題名の長さ・中身', () => {
  assert.deepEqual(checkTitle(''), { ok: false, code: 'TITLE_EMPTY' });
  assert.deepEqual(checkTitle('　 　'), { ok: false, code: 'TITLE_EMPTY' });
  assert.deepEqual(checkTitle('あ'), { ok: true, title: 'あ' });
  assert.equal(checkTitle('あ'.repeat(200)).ok, true);
  assert.deepEqual(checkTitle('あ'.repeat(201)), { ok: false, code: 'TITLE_TOO_LONG' });
  assert.deepEqual(checkTitle(`　${'あ'.repeat(200)} `), { ok: true, title: 'あ'.repeat(200) });
  assert.deepEqual(checkTitle('統計の\r\n課題'), { ok: true, title: '統計の 課題' });
});

test('絵文字は1文字と数える（DB の char_length と同じ）', () => {
  assert.equal(checkTitle('📘'.repeat(200)).ok, true);
  assert.equal(checkTitle('📘'.repeat(201)).ok, false);
});
