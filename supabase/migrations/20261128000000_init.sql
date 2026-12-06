-- tasks 表と守り方。Supabase の SQL Editor（または CLI）で1回流す。
-- 守りは3層：① GRANT（どの役がどの列に触れるか）② RLS（どの行に触れるか）③ 持ち主の許可リスト。

create schema if not exists private; -- Data API に出さない置き場

-- このアプリを使ってよい利用者。行は手で1件だけ入れる（README 参照）。
create table private.app_owner (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table private.app_owner enable row level security; -- ポリシーなし＝API の役は読めない

create function private.is_owner()
returns boolean
language sql
stable
security definer -- app_owner を読む権限を、この関数の中だけで使う
set search_path = ''
as $$
  select exists (
    select 1 from private.app_owner o where o.user_id = (select auth.uid())
  );
$$;

-- ごみ箱の行が消える日（削除した日本時間の日付＋30日）
create function private.purge_date(deleted_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select (deleted_at at time zone 'Asia/Tokyo')::date + 30;
$$;

create table public.tasks (
  id           uuid primary key, -- 端末で作る。送り直しても1件になる
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null,
  due_at       timestamptz,
  due_time_set boolean not null default false,
  completed_at timestamptz,
  deleted_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint tasks_title_valid check (
    char_length(title) between 1 and 200
    and title = btrim(title, E' \t　')
    and title !~ E'[\r\n]'
  ),
  constraint tasks_time_needs_due check (due_at is not null or not due_time_set)
);

create index tasks_user_due on public.tasks (user_id, due_at, created_at);

-- 日時はサーバが決める。端末の時計は信じない。
create function private.tasks_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();

  if tg_op = 'INSERT' then
    new.created_at := now();
    return new;
  end if;

  if old.deleted_at is not null then
    if private.purge_date(old.deleted_at) <= (now() at time zone 'Asia/Tokyo')::date then
      raise exception 'TRASH_EXPIRED';
    end if;
    if new.deleted_at is not null then
      if (new.title, new.due_at, new.due_time_set, new.completed_at)
         is distinct from (old.title, old.due_at, old.due_time_set, old.completed_at) then
        raise exception 'TASK_DELETED';
      end if;
      new.deleted_at := old.deleted_at; -- 二度押しで30日の起点をずらさない
    end if;
  elsif new.deleted_at is not null then
    new.deleted_at := now();
  end if;

  if new.completed_at is not null then
    new.completed_at := coalesce(old.completed_at, now());
  end if;

  return new;
end;
$$;

create trigger tasks_before_write
  before insert or update on public.tasks
  for each row execute function private.tasks_before_write();

-- ① GRANT：ログインしていない役（anon）には何も渡さない
revoke all on public.tasks from anon, authenticated;
grant select, delete on public.tasks to authenticated;
grant insert (id, title, due_at, due_time_set) on public.tasks to authenticated;
grant update (title, due_at, due_time_set, completed_at, deleted_at) on public.tasks to authenticated;

revoke all on function private.is_owner() from public;
revoke all on function private.purge_date(timestamptz) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_owner() to authenticated;
grant execute on function private.purge_date(timestamptz) to authenticated;

-- ② RLS：自分の行で、かつ持ち主のときだけ
alter table public.tasks enable row level security;

create policy tasks_select on public.tasks for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_owner()));

create policy tasks_insert on public.tasks for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_owner()));

create policy tasks_update on public.tasks for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_owner()))
  with check (user_id = (select auth.uid()) and (select private.is_owner()));

-- 完全に消せるのはごみ箱の行だけ（いきなり消して戻せなくなるのを DB でも防ぐ）
create policy tasks_delete on public.tasks for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_owner())
    and deleted_at is not null
  );

-- 期限の切れたごみ箱の行を消す。アプリが一覧を読む前に呼ぶ（定時処理は持たない）。
create function public.purge_trash()
returns integer
language sql
security invoker -- 呼んだ人の権限と RLS がそのまま効く
set search_path = ''
as $$
  with gone as (
    delete from public.tasks
     where deleted_at is not null
       and private.purge_date(deleted_at) <= (now() at time zone 'Asia/Tokyo')::date
    returning 1
  )
  select count(*)::integer from gone;
$$;

revoke all on function public.purge_trash() from public, anon;
grant execute on function public.purge_trash() to authenticated;
