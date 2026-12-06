import { TITLE_MAX } from '../domain/task.ts';

export function titleError(code: 'TITLE_EMPTY' | 'TITLE_TOO_LONG' | 'INVALID_DUE'): string {
  if (code === 'TITLE_EMPTY') return '題名を入れてください。';
  if (code === 'TITLE_TOO_LONG') return `題名は${TITLE_MAX}文字までです。短くしてください。`;
  return '期日の日付か時刻が正しくありません。';
}
