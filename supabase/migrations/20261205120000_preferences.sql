-- MVP 4.2a: the preferences of each account, kept in the cloud.
--
-- One row per account with the preferences as one JSON document. The app validates what it
-- reads with its own rules and tells apart the versions of the format with `version`, so a new
-- preference needs no migration. An account only sees and changes its own row.

create table public.preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version smallint not null check (version >= 1),
  data jsonb not null
    check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 16384),
  updated_at timestamptz not null default now()
);

create trigger preferences_touch_updated_at
  before update on public.preferences
  for each row execute function public.touch_updated_at();

alter table public.preferences enable row level security;

-- Supabase gives every new table in public to its API roles, so what is not meant to be open
-- is taken away explicitly. Nothing is deleted from the app: the row goes with the account.
revoke all on public.preferences from anon, authenticated;
grant select, insert, update on public.preferences to authenticated;

create policy "preferences: read own" on public.preferences
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "preferences: insert own" on public.preferences
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "preferences: update own" on public.preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
