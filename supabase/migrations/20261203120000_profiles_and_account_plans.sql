-- MVP 4.1: the profile and the plan of each account.
--
-- profiles:      what a person tells about themselves; they can change it.
-- account_plans: the plan of an account; they can only read it. It is changed from the
--                Supabase dashboard or with the service_role key, never from the app.
--
-- Supabase gives every new table in public to its API roles, so what is not meant to be open
-- is taken away explicitly below.

-- A name for a new account: what Google sent, else the part of the email before the at sign.
create function public.initial_name(meta jsonb, email text) returns text
  language sql immutable
  set search_path = ''
  as $$
    select btrim(left(coalesce(
      nullif(btrim(meta ->> 'full_name'), ''),
      nullif(btrim(meta ->> 'name'), ''),
      nullif(btrim(split_part(coalesce(email, ''), '@', 1)), ''),
      'Player'
    ), 80))
  $$;

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  playing_position text
    check (playing_position in ('goalkeeper', 'defender', 'midfielder', 'forward')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.account_plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  -- Null means the plan does not expire. It means nothing for Free.
  expires_at timestamptz,
  granted_by text not null default 'manual',
  updated_at timestamptz not null default now()
);

create function public.touch_updated_at() returns trigger
  language plpgsql
  set search_path = ''
  as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

create trigger account_plans_touch_updated_at
  before update on public.account_plans
  for each row execute function public.touch_updated_at();

-- Row level security: an account only sees its own rows.
alter table public.profiles enable row level security;
alter table public.account_plans enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.account_plans from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, playing_position) on public.profiles to authenticated;
grant select on public.account_plans to authenticated;

create policy "profiles: read own" on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "account_plans: read own" on public.account_plans
  for select to authenticated
  using (user_id = (select auth.uid()));

-- The plan that counts for the account of the request: Pro only while it has not expired.
-- It is the one definition of that rule, and later policies can use it too.
create function public.effective_plan() returns text
  language sql stable
  set search_path = ''
  as $$
    select coalesce(
      (
        select case
          when p.plan = 'pro' and (p.expires_at is null or p.expires_at > now()) then 'pro'
          else 'free'
        end
        from public.account_plans p
        where p.user_id = (select auth.uid())
      ),
      'free'
    )
  $$;

revoke all on function public.effective_plan() from public, anon, authenticated;
grant execute on function public.effective_plan() to authenticated;

-- What the app reads: the plan that counts, and when it ends.
create view public.my_plan with (security_invoker = true) as
  select public.effective_plan() as plan, p.expires_at
  from public.account_plans p
  where p.user_id = (select auth.uid());

revoke all on public.my_plan from anon, authenticated;
grant select on public.my_plan to authenticated;

-- Every new account gets its profile and a free plan.
create function public.handle_new_user() returns trigger
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  insert into public.profiles (user_id, name)
  values (new.id, public.initial_name(new.raw_user_meta_data, new.email))
  on conflict (user_id) do nothing;

  insert into public.account_plans (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end $$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.initial_name(jsonb, text) from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- The accounts that already exist get the same.
insert into public.profiles (user_id, name)
select id, public.initial_name(raw_user_meta_data, email) from auth.users
on conflict (user_id) do nothing;

insert into public.account_plans (user_id)
select id from auth.users
on conflict (user_id) do nothing;
