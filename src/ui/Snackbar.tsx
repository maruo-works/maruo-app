import { useEffect } from 'react';

export type Snack = { key: number; text: string; undo?: () => void };

const SHOW_MS = 8000;

export function Snackbar({ snack, onClose }: { snack: Snack | null; onClose: () => void }) {
  useEffect(() => {
    if (!snack) return;
    const timer = setTimeout(onClose, SHOW_MS);
    return () => clearTimeout(timer);
  }, [snack, onClose]);

  // 読み上げソフトに伝わるよう、枠はいつも置いておく
  return (
    <div className="snack-area" role="status">
      {snack && (
        <div className="snack">
          <span>{snack.text}</span>
          {snack.undo && (
            <button
              type="button"
              onClick={() => {
                onClose();
                snack.undo?.();
              }}
            >
              元に戻す
            </button>
          )}
        </div>
      )}
    </div>
  );
}
