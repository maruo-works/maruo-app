// ログインの状態と、使う保存先を決める。
import { createClient } from '@supabase/supabase-js';
import { createMemoryStore, sampleTasks } from './memoryStore.ts';
import { createSupabaseStore } from './supabaseStore.ts';
import type { TaskStore } from './store.ts';

export type Session = {
  /** demo＝見本のデータ（開発中だけ）。unset＝接続先が未設定 */
  mode: 'live' | 'demo' | 'unset';
  store: TaskStore | null;
  /** 今のログイン状態を知らせ、変わるたびに呼ぶ。返り値で解除する */
  watch(onChange: (signedIn: boolean) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
};

function liveSession(url: string, key: string): Session {
  const client = createClient(url, key, { auth: { flowType: 'pkce' } });
  return {
    mode: 'live',
    store: createSupabaseStore(client),
    watch(onChange) {
      const { data } = client.auth.onAuthStateChange((_event, session) => onChange(session !== null));
      return () => data.subscription.unsubscribe();
    },
    async signIn() {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    },
    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    },
  };
}

function demoSession(): Session {
  const query = new URLSearchParams(window.location.search);
  // 失敗の画面を確かめるための指定：?fail（書き込みが失敗）、?delay=3000（返事が遅い）
  const store = createMemoryStore(sampleTasks(new Date()), {
    delayMs: Number(query.get('delay') ?? 200),
    failWrites: () => query.has('fail'),
  });
  let signedIn = true;
  let notify: (value: boolean) => void = () => {};
  const set = async (value: boolean) => {
    signedIn = value;
    notify(value);
  };
  return {
    mode: 'demo',
    store,
    watch(onChange) {
      notify = onChange;
      onChange(signedIn);
      return () => {};
    },
    signIn: () => set(true),
    signOut: () => set(false),
  };
}

function unsetSession(): Session {
  return {
    mode: 'unset',
    store: null,
    watch(onChange) {
      onChange(false);
      return () => {};
    },
    async signIn() {},
    async signOut() {},
  };
}

export function createSession(): Session {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (url && key) return liveSession(url, key);
  // 公開用に組み立てたものは、設定漏れがあっても見本に切り替えない
  return import.meta.env.DEV ? demoSession() : unsetSession();
}
