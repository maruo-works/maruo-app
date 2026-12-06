# maruo-app

期日のあるものを1か所に集め、残り日数がいつも見える、自分用のタスク一覧アプリ。

このコードは AI（Claude）と作っている。何を作るか・何を作らないかは作者が決めている。

## 状態

作りかけ。登録・直す・完了・削除（30日は戻せる）の画面まで。

## 構成

- 画面：React＋Vite＋TypeScript
- DB・ログイン・API：Supabase（PostgreSQL・Google ログイン・行レベルセキュリティ）

## 動かす

Node.js 24（`.nvmrc`）。

```bash
npm ci
npm run dev        # 接続先が未設定なら、見本のデータで動く
npm run typecheck && npm test && npm run build
```

本物の DB につなぐときは `.env.example` を `.env.local` にコピーして値を入れる。

## DB の用意

1. `supabase/migrations/` の SQL を、自分の Supabase プロジェクトで1回流す。
2. 一度ログインしたあと、SQL Editor で自分を持ち主に登録する（アドレスは自分のものに置き換える。ファイルには書かない）。

```sql
insert into private.app_owner (user_id)
select id from auth.users where email = 'YOUR_ADDRESS';
```

3. 認証の設定で、新しい利用者の登録を止める。

## ログインの用意

1. Google Cloud で OAuth クライアント（ウェブ アプリケーション）を作る。承認済みのリダイレクト URI は、Supabase の Google プロバイダの画面に出る Callback URL。
2. Supabase の Authentication → Providers → Google に、クライアント ID とシークレットを入れる（シークレットはファイルに書かない）。
3. Supabase の Authentication → URL Configuration で、Site URL を公開先に、Redirect URLs に `http://localhost:5173` を入れる。

## 公開のしかた（Cloudflare Pages）

1. `public/_headers` の `connect-src` を、自分の Supabase プロジェクトの URL に書き換える。
2. `.env.local` に `VITE_SUPABASE_URL` と `VITE_SUPABASE_PUBLISHABLE_KEY` を入れて `npm run build`（Cloudflare 側で組み立てるなら、同じ2つを環境変数に入れる）。
3. `dist` の中身を Cloudflare Pages に上げる。

## 守りの考え方

- 画面に入るのは publishable キーだけ。誰でも見える値なので、守りは DB の側（GRANT と行レベルセキュリティ）で受け持つ。
- 読み書きできるのは、持ち主として登録した1人だけ。ログインしていない人には何の権限も付けていない。
- secret キー・OAuth のシークレット・タスクの中身は、このリポジトリに入れない。

## コードの中の番号

コメントやテスト名の `S-01`・`F-09`・`T-F03-04`・「設計 5.2」などは、手元の設計書とテスト設計の番号（設計書は公開していない）。

## ライセンス

MIT（`LICENSE`）。
