import { useEffect, useState } from 'react';
import type { Session } from './data/session.ts';
import { Home } from './screens/Home.tsx';

export function App({ session }: { session: Session }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null＝確かめ中
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => session.watch(setSignedIn), [session]);

  if (signedIn === null) return <p className="empty">読み込み中…</p>;

  if (signedIn && session.store) {
    return (
      <>
        {session.mode === 'demo' && <p className="demo">見本のデータで表示中（保存されません）</p>}
        <Home
          store={session.store}
          onSignOut={() => {
            session.signOut().catch(() => setProblem('ログアウトできませんでした。もう一度試してください。'));
          }}
        />
        {problem && (
          <p className="problem" role="alert">
            ⚠ {problem}
          </p>
        )}
      </>
    );
  }

  // S-01 ログイン（F-09）
  return (
    <div className="screen login">
      <h1>maruo-app</h1>
      {session.mode === 'unset' && <p className="problem">⚠ 接続先が設定されていません。README の手順で .env.local を作ってください。</p>}
      {problem && (
        <p className="problem" role="alert">
          ⚠ {problem}
        </p>
      )}
      <button
        type="button"
        className="primary"
        disabled={session.mode === 'unset'}
        onClick={() => {
          setProblem(null);
          session.signIn().catch(() => setProblem('ログインできませんでした。もう一度試してください。'));
        }}
      >
        Google でログイン
      </button>
    </div>
  );
}
