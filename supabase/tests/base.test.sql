-- Checks for 20261203120000_profiles_and_account_plans.sql. Every check raises when it fails.
-- Run it with run.sh, which prepares the database and applies the migration first.

create schema tests;
grant usage on schema tests to public;

-- True when the statement is refused for lack of permission, as the API roles are.
create function tests.denied(stmt text) returns boolean
  language plpgsql
  as $$
begin
  execute stmt;
  return false;
exception when insufficient_privilege then
  return true;
end $$;

-- True when the statement breaks a check of the table.
create function tests.breaks_check(stmt text) returns boolean
  language plpgsql
  as $$
begin
  execute stmt;
  return false;
exception when check_violation then
  return true;
end $$;

create function tests.rows_changed(stmt text) returns integer
  language plpgsql
  as $$
declare n integer;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema tests to public;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.com', '{"full_name": "Ana Alpha"}'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@example.com', '{"name": "Beto"}'),
  ('00000000-0000-0000-0000-00000000000c', 'carla@example.com', jsonb_build_object('full_name', repeat('x', 100))),
  ('00000000-0000-0000-0000-00000000000d', 'dora@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000000e', 'eli@example.com', '{"full_name": "   "}'),
  ('00000000-0000-0000-0000-00000000000f', null, '{}');

do $$
declare
  p record;
begin
  -- The account that existed before the migration got a profile and a plan.
  select * into p from public.profiles where user_id = '00000000-0000-0000-0000-0000000000aa';
  if p.name is distinct from 'Old User' then raise exception 'backfill: profile is %', p.name; end if;
  if not exists (select 1 from public.account_plans
                 where user_id = '00000000-0000-0000-0000-0000000000aa' and plan = 'free') then
    raise exception 'backfill: no free plan';
  end if;

  -- A new account gets its profile, named from what Google sent, and a free plan.
  select * into p from public.profiles where user_id = '00000000-0000-0000-0000-00000000000a';
  if p.name is distinct from 'Ana Alpha' or p.playing_position is not null then
    raise exception 'profile of Ana is % / %', p.name, p.playing_position;
  end if;
  select * into p from public.account_plans where user_id = '00000000-0000-0000-0000-00000000000a';
  if p.plan <> 'free' or p.granted_by <> 'manual' or p.expires_at is not null then
    raise exception 'plan of Ana is % / % / %', p.plan, p.granted_by, p.expires_at;
  end if;

  -- The name falls back to name, to the part of the email before the at sign, and to a word.
  if (select name from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b') <> 'Beto' then
    raise exception 'name falls back to name'; end if;
  if (select char_length(name) from public.profiles where user_id = '00000000-0000-0000-0000-00000000000c') <> 80 then
    raise exception 'long name is cut to 80'; end if;
  if (select name from public.profiles where user_id = '00000000-0000-0000-0000-00000000000d') <> 'dora' then
    raise exception 'name falls back to the email'; end if;
  if (select name from public.profiles where user_id = '00000000-0000-0000-0000-00000000000e') <> 'eli' then
    raise exception 'blank name falls back to the email'; end if;
  if (select name from public.profiles where user_id = '00000000-0000-0000-0000-00000000000f') <> 'Player' then
    raise exception 'no name and no email falls back to a word'; end if;

  -- Both tables are protected by row level security.
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname in ('profiles', 'account_plans')
               and not c.relrowsecurity) then
    raise exception 'row level security is off';
  end if;
end $$;

-- What an account can and cannot do with its own data.
do $$
declare
  a constant text := '00000000-0000-0000-0000-00000000000a';
  b constant text := '00000000-0000-0000-0000-00000000000b';
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a, true);

  if (select count(*) from public.profiles) <> 1 then raise exception 'sees other profiles'; end if;
  if (select count(*) from public.account_plans) <> 1 then raise exception 'sees other plans'; end if;
  if (select count(*) from public.my_plan) <> 1 then raise exception 'my_plan is not one row'; end if;

  if tests.rows_changed('update public.profiles set name = ''Ana Beta''') <> 1 then
    raise exception 'cannot rename itself'; end if;
  if tests.rows_changed(format('update public.profiles set name = ''Hacked'' where user_id = %L', b)) <> 0 then
    raise exception 'renamed somebody else'; end if;
  if tests.rows_changed('update public.profiles set playing_position = ''goalkeeper''') <> 1 then
    raise exception 'cannot choose a position'; end if;
  if not tests.denied(format('update public.profiles set user_id = %L', b)) then
    raise exception 'moved its profile to somebody else'; end if;
  if not tests.denied('insert into public.profiles (user_id, name) values (gen_random_uuid(), ''x'')') then
    raise exception 'inserted a profile'; end if;
  if not tests.denied('delete from public.profiles') then raise exception 'deleted a profile'; end if;

  if not tests.breaks_check('update public.profiles set playing_position = ''striker''') then
    raise exception 'accepts a position that does not exist'; end if;
  if not tests.breaks_check('update public.profiles set name = ''''') then
    raise exception 'accepts an empty name'; end if;
  if not tests.breaks_check('update public.profiles set name = ''   ''') then
    raise exception 'accepts a blank name'; end if;
  if not tests.breaks_check(format('update public.profiles set name = %L', repeat('x', 81))) then
    raise exception 'accepts a name of 81 characters'; end if;

  if not tests.denied('insert into public.account_plans (user_id, plan) values (gen_random_uuid(), ''pro'')') then
    raise exception 'inserted a plan'; end if;
  if not tests.denied('update public.account_plans set plan = ''pro''') then
    raise exception 'gave itself Pro'; end if;
  if not tests.denied('update public.account_plans set expires_at = null') then
    raise exception 'changed the expiry'; end if;
  if not tests.denied('delete from public.account_plans') then raise exception 'deleted its plan'; end if;
end $$;

-- Somebody who is not signed in sees nothing.
do $$
begin
  set local role anon;
  if not tests.denied('select * from public.profiles') then raise exception 'anon reads profiles'; end if;
  if not tests.denied('select * from public.account_plans') then raise exception 'anon reads plans'; end if;
  if not tests.denied('select * from public.my_plan') then raise exception 'anon reads my_plan'; end if;
  if not tests.denied('select public.effective_plan()') then raise exception 'anon runs effective_plan'; end if;
end $$;

-- The plan that counts is the one that has not expired.
do $$
declare
  a constant text := '00000000-0000-0000-0000-00000000000a';
  future timestamptz := now() + interval '30 days';
  past timestamptz := now() - interval '1 day';
  r record;
begin
  -- Free
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a, true);
  if public.effective_plan() <> 'free' then raise exception 'free is not free'; end if;
  reset role;

  -- Pro that does not expire
  update public.account_plans set plan = 'pro', expires_at = null where user_id = a::uuid;
  set local role authenticated;
  if public.effective_plan() <> 'pro' then raise exception 'pro without expiry is not pro'; end if;
  reset role;

  -- Pro that has not expired yet
  update public.account_plans set expires_at = future where user_id = a::uuid;
  set local role authenticated;
  if public.effective_plan() <> 'pro' then raise exception 'pro before expiry is not pro'; end if;
  select * into r from public.my_plan;
  if r.plan <> 'pro' or r.expires_at <> future then
    raise exception 'my_plan says % until %', r.plan, r.expires_at; end if;
  reset role;

  -- Pro that expired
  update public.account_plans set expires_at = past where user_id = a::uuid;
  set local role authenticated;
  if public.effective_plan() <> 'free' then raise exception 'expired pro is still pro'; end if;
  select * into r from public.my_plan;
  if r.plan <> 'free' or r.expires_at <> past then
    raise exception 'my_plan says % until % for an expired plan', r.plan, r.expires_at; end if;
  reset role;

  -- The plan of an account is not seen by another one
  update public.account_plans set plan = 'pro', expires_at = null where user_id = a::uuid;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
  if public.effective_plan() <> 'free' then raise exception 'got the plan of another account'; end if;
  select * into r from public.my_plan;
  if r.plan <> 'free' then raise exception 'my_plan shows another account'; end if;
  reset role;

  -- An account without a plan row, and a request without an account, are free
  delete from public.account_plans where user_id = a::uuid;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a, true);
  if public.effective_plan() <> 'free' then raise exception 'no row is not free'; end if;
  if (select count(*) from public.my_plan) <> 0 then raise exception 'my_plan has a row without a plan'; end if;
  perform set_config('request.jwt.claim.sub', '', true);
  if public.effective_plan() <> 'free' then raise exception 'nobody is not free'; end if;
  if (select count(*) from public.my_plan) <> 0 then raise exception 'my_plan has a row for nobody'; end if;
  reset role;
end $$;

-- A change is stamped with the moment it was made.
do $$
declare before timestamptz;
begin
  select updated_at into before from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b';
  perform pg_sleep(0.01);
  update public.profiles set name = 'Beto B' where user_id = '00000000-0000-0000-0000-00000000000b';
  if (select updated_at from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b') <= before then
    raise exception 'updated_at did not move';
  end if;
end $$;

-- Deleting the account takes its profile and its plan with it.
do $$
begin
  delete from auth.users where id = '00000000-0000-0000-0000-00000000000d';
  if exists (select 1 from public.profiles where user_id = '00000000-0000-0000-0000-00000000000d')
     or exists (select 1 from public.account_plans where user_id = '00000000-0000-0000-0000-00000000000d') then
    raise exception 'data of a deleted account is still there';
  end if;
end $$;

\echo ALL OK
