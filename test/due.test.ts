// テスト ID は docs/テスト.md（非公開）の番号。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysUntilPurge, formatDue, remainingLabel, toDue, trashLabel } from '../src/domain/due.ts';

const N0 = new Date('2026-11-02T03:00:00Z'); // 11/2 12:00 JST
const label = (due: string, now = N0) => remainingLabel(due, now).text;

test('T-F04-01 残り日数と日時の表示', () => {
  assert.equal(label('2026-11-05T14:59:00Z'), 'あと3日');
  assert.equal(formatDue('2026-11-05T14:59:00Z', N0), '11/5(木) 23:59');
  assert.equal(label('2026-11-02T14:59:00Z'), '今日');
  assert.deepEqual(remainingLabel('2026-11-01T14:59:00Z', N0), { text: '1日過ぎ', overdue: true });
  assert.deepEqual(remainingLabel(null, N0), { text: '期日なし', overdue: false });
});

test('T-F04-02 今の時刻が日付の境目をまたぐ', () => {
  const due = '2026-11-02T14:59:00Z';
  assert.equal(label(due, new Date('2026-11-01T14:59:59Z')), 'あと1日');
  assert.equal(label(due, new Date('2026-11-01T15:00:00Z')), '今日');
  assert.equal(label(due, new Date('2026-11-01T15:00:01Z')), '今日');
  assert.equal(label(due, new Date('2026-11-02T14:59:59Z')), '今日');
  assert.equal(label(due, new Date('2026-11-02T15:00:00Z')), '1日過ぎ');
});

test('T-F04-03 UTC の日付で切らない', () => {
  const due = '2026-11-02T08:00:00Z';
  assert.equal(label(due, new Date('2026-11-01T23:59:00Z')), '今日');
  assert.equal(label(due, new Date('2026-11-02T00:00:00Z')), '今日');
});

test('T-F04-04 期日の側の境目', () => {
  assert.equal(label('2026-11-01T14:59:00Z'), '1日過ぎ');
  assert.equal(label('2026-11-01T15:00:00Z'), '今日');
  assert.equal(label('2026-11-02T14:59:00Z'), '今日');
  assert.equal(label('2026-11-02T15:00:00Z'), 'あと1日');
});

test('T-F04-05 月末・年末・うるう年', () => {
  const at = (now: string, due: string) => label(`${due}T14:59:00Z`, new Date(`${now}T03:00:00Z`));
  assert.equal(at('2026-11-30', '2026-12-01'), 'あと1日');
  assert.equal(at('2026-12-31', '2027-01-01'), 'あと1日');
  assert.equal(at('2028-02-28', '2028-03-01'), 'あと2日');
  assert.equal(at('2027-02-28', '2027-03-01'), 'あと1日');
});

test('T-F04-06 大きい値', () => {
  assert.equal(label('2027-11-02T14:59:00Z'), 'あと365日');
  assert.equal(label('2026-07-25T14:59:00Z'), '100日過ぎ');
});

test('T-F04-07 今年以外は年を付ける', () => {
  assert.equal(formatDue('2026-11-05T08:00:00Z', N0), '11/5(木) 17:00');
  assert.equal(formatDue('2027-01-05T00:00:00Z', N0), '2027/1/5(火) 9:00');
  const due = '2026-12-31T14:59:00Z';
  assert.equal(formatDue(due, new Date('2026-12-31T14:59:59Z')), '12/31(木) 23:59');
  assert.equal(formatDue(due, new Date('2026-12-31T15:00:00Z')), '2026/12/31(木) 23:59');
});

test('T-F04-10 当日の時刻を過ぎても「今日」', () => {
  const now = new Date('2026-11-02T08:00:00Z');
  assert.deepEqual(remainingLabel('2026-11-02T06:00:00Z', now), { text: '今日', overdue: false });
});

test('T-F02-13 入力（日本時間）から保存の形（UTC）へ', () => {
  assert.deepEqual(toDue('2026-11-05', '17:00'), { due_at: '2026-11-05T08:00:00.000Z', due_time_set: true });
  assert.deepEqual(toDue('2026-11-05', ''), { due_at: '2026-11-05T14:59:00.000Z', due_time_set: false });
  assert.deepEqual(toDue('2026-11-05', '00:00'), { due_at: '2026-11-04T15:00:00.000Z', due_time_set: true });
  assert.deepEqual(toDue('', ''), { due_at: null, due_time_set: false });
});

test('toDue は存在しない日付・時刻を弾く', () => {
  assert.throws(() => toDue('2026-02-30', ''), /INVALID_DUE/);
  assert.throws(() => toDue('2026-11-05', '24:00'), /INVALID_DUE/);
  assert.throws(() => toDue('abc', ''), /INVALID_DUE/);
});

test('T-F06-11 ごみ箱の表示', () => {
  const now = new Date('2026-10-29T03:00:00Z');
  assert.equal(trashLabel('2026-10-20T03:00:00Z', now), '削除 10/20(火)・あと21日で消えます');
});

test('T-F06-15 30日の境目', () => {
  const deleted = '2026-10-20T03:00:00Z';
  const days = (now: string) => daysUntilPurge(deleted, new Date(now));
  assert.equal(days('2026-11-17T14:59:59Z'), 2);
  assert.equal(days('2026-11-17T15:00:00Z'), 1);
  assert.equal(days('2026-11-18T14:59:59Z'), 1);
  assert.equal(days('2026-11-18T15:00:00Z'), 0);
});

test('T-F06-16 削除した時刻の境目', () => {
  const now = new Date('2026-11-01T03:00:00Z'); // 消える日 − 11/1 で比べる
  assert.equal(daysUntilPurge('2026-10-19T14:59:59Z', now), 17); // 11/18
  assert.equal(daysUntilPurge('2026-10-19T15:00:00Z', now), 18); // 11/19
  assert.equal(daysUntilPurge('2026-10-20T14:59:59Z', now), 18); // 11/19
  assert.equal(daysUntilPurge('2026-10-20T15:00:00Z', now), 19); // 11/20
});

test('T-F06-17 月末・うるう年', () => {
  assert.equal(daysUntilPurge('2026-01-31T03:00:00Z', new Date('2026-03-01T03:00:00Z')), 1);
  assert.equal(daysUntilPurge('2026-01-31T03:00:00Z', new Date('2026-03-01T15:00:00Z')), 0);
  assert.equal(daysUntilPurge('2028-01-31T03:00:00Z', new Date('2028-02-29T03:00:00Z')), 1);
  assert.equal(daysUntilPurge('2028-01-31T03:00:00Z', new Date('2028-02-29T15:00:00Z')), 0);
});
