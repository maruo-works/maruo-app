// 期日・残り日数・ごみ箱の日数の計算。画面にもサーバにも依存しない純粋な関数だけを置く。
// 日付の基準は日本時間。日本は夏時間がないので UTC+9 に固定して計算する（端末の時間帯に左右されない）。

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;

/** ごみ箱に置いておく日数 */
export const TRASH_DAYS = 30;

/** UTC の日時を「日本時間の壁時計」に直す。返り値は必ず getUTC* で読む。 */
function toJst(at: string | Date): Date {
  return new Date(new Date(at).getTime() + JST_OFFSET_MS);
}

/** 日本時間の日付を通し番号にする。日付どうしの引き算に使う。 */
export function jstDayNumber(at: string | Date): number {
  return Math.floor(toJst(at).getTime() / DAY_MS);
}

/** 今日から期日までの日数。今日なら 0、過ぎていれば負。 */
export function remainingDays(dueAt: string, now: Date): number {
  return jstDayNumber(dueAt) - jstDayNumber(now);
}

export type Remaining = { text: string; overdue: boolean };

export function remainingLabel(dueAt: string | null, now: Date): Remaining {
  if (dueAt === null) return { text: '期日なし', overdue: false };
  const days = remainingDays(dueAt, now);
  if (days < 0) return { text: `${-days}日過ぎ`, overdue: true };
  if (days === 0) return { text: '今日', overdue: false };
  return { text: `あと${days}日`, overdue: false };
}

/** 例：`11/5(木) 17:00`。今年でなければ `2027/1/5(火) 9:00`。 */
export function formatDue(dueAt: string, now: Date): string {
  const d = toJst(dueAt);
  const year = d.getUTCFullYear() === toJst(now).getUTCFullYear() ? '' : `${d.getUTCFullYear()}/`;
  const date = `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
  const time = `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${year}${date} ${time}`;
}

export type Due = { due_at: string | null; due_time_set: boolean };

/**
 * 入力欄の値（日本時間の `YYYY-MM-DD` と `HH:MM`）を、保存する形（UTC）に直す。
 * 時刻が空なら 23:59。日付が空なら期日なし。
 */
export function toDue(date: string, time: string): Due {
  if (date === '') return { due_at: null, due_time_set: false };
  const wall = `${date}T${time === '' ? '23:59' : time}:00`;
  const asUtc = new Date(`${wall}Z`);
  // `2026-02-30` のような存在しない日付は、別の日にずれるので弾く
  if (Number.isNaN(asUtc.getTime()) || !asUtc.toISOString().startsWith(wall)) {
    throw new RangeError('INVALID_DUE');
  }
  return {
    due_at: new Date(asUtc.getTime() - JST_OFFSET_MS).toISOString(),
    due_time_set: time !== '',
  };
}

/** 保存した形を、入力欄の値（日本時間）に戻す。時刻を省いた期日は時刻を空にする。 */
export function toInputs(dueAt: string | null, dueTimeSet: boolean): { date: string; time: string } {
  if (dueAt === null) return { date: '', time: '' };
  const iso = toJst(dueAt).toISOString();
  return { date: iso.slice(0, 10), time: dueTimeSet ? iso.slice(11, 16) : '' };
}

/** ごみ箱から消えるまでの日数。削除した日（日本時間）＋30日の日に消える。0 以下なら期限切れ。 */
export function daysUntilPurge(deletedAt: string, now: Date): number {
  return jstDayNumber(deletedAt) + TRASH_DAYS - jstDayNumber(now);
}

/** 例：`削除 10/20(火)・あと21日で消えます` */
export function trashLabel(deletedAt: string, now: Date): string {
  const date = formatDue(deletedAt, now).split(' ')[0];
  return `削除 ${date}・あと${daysUntilPurge(deletedAt, now)}日で消えます`;
}
