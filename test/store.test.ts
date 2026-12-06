// 編集の差分、先に画面を変える仕組み、見本の保存先。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore, sampleTasks } from '../src/data/memoryStore.ts';
import { toInputs } from '../src/domain/due.ts';
import { editInputs, editPatch } from '../src/domain/edit.ts';
import { applyPending, putRow } from '../src/domain/overlay.ts';
import { openTasks, type Task } from '../src/domain/task.ts';

const NOW = new Date('2026-11-02T03:00:00Z');
const base: Task = {
  id: 'a', title: '統計の課題', due_at: '2026-11-05T14:59:00.000Z', due_time_set: false,
  completed_at: null, deleted_at: null,
  created_at: '2026-11-01T00:00:00.000Z', updated_at: '2026-11-01T00:00:00.000Z',
};

test('保存した期日を入力欄の値に戻す', () => {
  assert.deepEqual(toInputs(null, false), { date: '', time: '' });
  assert.deepEqual(toInputs('2026-11-05T14:59:00.000Z', false), { date: '2026-11-05', time: '' });
  assert.deepEqual(toInputs('2026-11-04T15:00:00.000Z', true), { date: '2026-11-05', time: '00:00' });
});

test('T-F02-08・10 変えた項目だけを送る', () => {
  const initial = editInputs(base);
  assert.deepEqual(editPatch(initial, initial), { ok: true, patch: {} });
  assert.deepEqual(editPatch(initial, { ...initial, title: ' 提出用 ' }), { ok: true, patch: { title: '提出用' } });
  assert.deepEqual(editPatch(initial, { ...initial, time: '17:00' }), {
    ok: true, patch: { due_at: '2026-11-05T08:00:00.000Z', due_time_set: true },
  });
});

test('T-F02-04・05 期日を消す・題名のエラー', () => {
  const initial = editInputs(base);
  assert.deepEqual(editPatch(initial, { ...initial, date: '' }), {
    ok: true, patch: { due_at: null, due_time_set: false },
  });
  assert.deepEqual(editPatch(initial, { ...initial, title: '' }), { ok: false, code: 'TITLE_EMPTY' });
  assert.deepEqual(editPatch(initial, { ...initial, date: '2026-02-30' }), { ok: false, code: 'INVALID_DUE' });
});

test('返事待ちの操作を重ね、外すと元に戻る', () => {
  const view = applyPending([base], [
    { opId: 1, kind: 'add', row: { ...base, id: 'b', title: '歯医者' } },
    { opId: 2, kind: 'patch', id: 'b', patch: { completed_at: NOW.toISOString() } },
    { opId: 3, kind: 'patch', id: 'a', patch: { deleted_at: NOW.toISOString() } },
    { opId: 4, kind: 'patch', id: 'none', patch: { title: 'x' } },
  ]);
  assert.equal(view.length, 2);
  assert.deepEqual(openTasks(view), []);
  assert.deepEqual(applyPending([base], []), [base]);
  assert.equal(base.deleted_at, null);
  assert.equal(putRow([base], { ...base, title: '新' }).length, 1);
});

test('T-F01-05 同じ id で2回登録しても1件で、最初の内容', async () => {
  const store = createMemoryStore([], { now: () => NOW });
  const task = { id: 'x', title: '一回目', due_at: null, due_time_set: false };
  await store.add(task);
  const second = await store.add({ ...task, title: '二回目' });
  assert.equal(second.title, '一回目');
  assert.equal((await store.load()).length, 1);
});

test('T-F06-08・14 ごみ箱の決まり', async () => {
  let now = new Date('2026-10-20T03:00:00Z');
  const store = createMemoryStore([base], { now: () => now });
  const first = await store.update('a', { deleted_at: now.toISOString() });
  now = new Date('2026-10-25T03:00:00Z');
  const second = await store.update('a', { deleted_at: now.toISOString() });
  assert.equal(second.deleted_at, first.deleted_at); // 30日の起点はずれない
  await assert.rejects(store.update('a', { title: '直す' }), /TASK_DELETED/);
  now = new Date('2026-11-18T15:00:00Z');
  await assert.rejects(store.update('a', { deleted_at: null }), /NOT_FOUND/);
  assert.deepEqual(await store.load(), []);
});

test('T-F06-12 完了 → 削除 → 戻すと完了のまま', async () => {
  const store = createMemoryStore([base], { now: () => NOW });
  await store.update('a', { completed_at: NOW.toISOString() });
  await store.update('a', { deleted_at: NOW.toISOString() });
  const back = await store.update('a', { deleted_at: null });
  assert.notEqual(back.completed_at, null);
  assert.equal(back.deleted_at, null);
});

test('T-F06-10 空にすると、ごみ箱の行だけが消える', async () => {
  const store = createMemoryStore(sampleTasks(NOW), { now: () => NOW });
  assert.equal(await store.emptyTrash(), 1);
  assert.equal((await store.load()).length, 5);
});
