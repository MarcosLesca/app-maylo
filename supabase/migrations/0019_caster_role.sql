-- Caster-only accounts: a private account (another house, no ESP32 hub) that can only use the
-- in-app cast browser and send videos to its TV.
--   * app_members.role: 'member' (full access, the default for every existing row) or 'caster'.
--   * public.is_member() now means "full member": every existing RLS policy (tables and the
--     receipts / chat-images storage buckets) keeps working for the two members and excludes
--     casters without touching each policy.
--   * public.is_caster(): only the caster's own private browser tables use it.
--   * A caster reads only its own app_members row (the app needs it to let the account in).
--   * caster_favorites / caster_history: one owner per row; a caster sees and changes only its own
--     rows, and members never see them. No push triggers.
-- Additive: no existing row or policy is rewritten except is_member(), whose result is unchanged
-- for every existing member (role defaults to 'member').
-- Re-runnable: if not exists, create or replace, drop ... if exists.
--
-- Adding a caster (by hand in the SQL editor, after creating the user in Authentication > Users):
--   insert into public.app_members (user_id, display_name, role)
--   select id, 'Casa', 'caster' from auth.users where email = 'casa@example.com';

alter table public.app_members
  add column if not exists role text not null default 'member';

alter table public.app_members drop constraint if exists app_members_role_check;
alter table public.app_members
  add constraint app_members_role_check check (role in ('member', 'caster'));

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_members m
     where m.user_id = (select auth.uid()) and m.role = 'member'
  );
$$;

create or replace function public.is_caster()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_members m
     where m.user_id = (select auth.uid()) and m.role = 'caster'
  );
$$;

revoke all on function public.is_caster() from public;
grant execute on function public.is_caster() to authenticated;

drop policy if exists "read own member row" on public.app_members;
create policy "read own member row" on public.app_members
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Private browser favorites and history of a caster
-- ---------------------------------------------------------------------------
create table if not exists public.caster_favorites (
  id uuid primary key default gen_random_uuid(),
  url text not null check (url ~* '^https?://' and length(url) <= 2048),
  title text not null check (length(trim(title)) > 0 and length(title) <= 120),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.caster_favorites enable row level security;
drop policy if exists "caster own favorites" on public.caster_favorites;
create policy "caster own favorites" on public.caster_favorites for all to authenticated
  using (public.is_caster() and created_by = (select auth.uid()))
  with check (public.is_caster() and created_by = (select auth.uid()));
grant select, insert, delete on table public.caster_favorites to authenticated;

create table if not exists public.caster_history (
  id uuid primary key default gen_random_uuid(),
  url text not null check (url ~* '^https?://' and length(url) <= 2048),
  title text not null check (length(trim(title)) > 0 and length(title) <= 120),
  watched_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  last_watched_at timestamptz not null default now(),
  constraint caster_history_owner_url_key unique (watched_by, url)
);

create index if not exists caster_history_last_watched_idx
  on public.caster_history (watched_by, last_watched_at desc);

alter table public.caster_history enable row level security;
drop policy if exists "caster own history" on public.caster_history;
create policy "caster own history" on public.caster_history for all to authenticated
  using (public.is_caster() and watched_by = (select auth.uid()))
  with check (public.is_caster() and watched_by = (select auth.uid()));
grant select, insert, update, delete on table public.caster_history to authenticated;
