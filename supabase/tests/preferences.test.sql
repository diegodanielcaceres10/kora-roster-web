-- Checks for 20261205120000_preferences.sql. Every check raises when it fails.
-- Run it with run.sh, which prepares the database, applies the migrations and loads helpers.sql.

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'pa@example.com', '{}'),
  ('00000000-0000-0000-0000-0000000000a2', 'pb@example.com', '{}'),
  ('00000000-0000-0000-0000-0000000000a3', 'pc@example.com', '{}');

insert into public.preferences (user_id, version, data)
values ('00000000-0000-0000-0000-0000000000a2', 2, '{"teamCount": 3}');

-- What an account can and cannot do with its own preferences.
do $$
declare
  a constant text := '00000000-0000-0000-0000-0000000000a1';
  b constant text := '00000000-0000-0000-0000-0000000000a2';
  upsert constant text := 'insert into public.preferences (user_id, version, data) values (%L, 2, %L) '
    'on conflict (user_id) do update set user_id = excluded.user_id, '
    'version = excluded.version, data = excluded.data';
begin
  if not (select relrowsecurity from pg_class where oid = 'public.preferences'::regclass) then
    raise exception 'row level security is off';
  end if;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a, true);

  if (select count(*) from public.preferences) <> 0 then raise exception 'sees preferences of others'; end if;

  insert into public.preferences (user_id, version, data) values (a::uuid, 2, '{"teamCount": 4}');
  if (select count(*) from public.preferences) <> 1 then raise exception 'does not see its own row'; end if;

  if not tests.denied(format('insert into public.preferences (user_id, version, data) values (%L, 2, ''{}'')', b)) then
    raise exception 'inserted a row for somebody else'; end if;

  if tests.rows_changed('update public.preferences set version = 2, data = ''{"teamCount": 5}''') <> 1 then
    raise exception 'cannot update its own row'; end if;
  if tests.rows_changed(format('update public.preferences set data = ''{}'' where user_id = %L', b)) <> 0 then
    raise exception 'updated the row of somebody else'; end if;
  if not tests.denied(format('update public.preferences set user_id = %L', b)) then
    raise exception 'moved its row to somebody else'; end if;
  if not tests.denied('delete from public.preferences') then raise exception 'deleted a row'; end if;

  -- The upsert as PostgREST sends it: the first time it inserts and the second it updates.
  perform tests.rows_changed(format(upsert, a, '{"teamCount": 6}'));
  perform tests.rows_changed(format(upsert, a, '{"teamCount": 2}'));
  if (select data ->> 'teamCount' from public.preferences) <> '2' then raise exception 'upsert did not update'; end if;
  if not tests.denied(format(upsert, b, '{"teamCount": 9}')) then
    raise exception 'upserted the row of somebody else'; end if;

  -- What the table accepts.
  if not tests.breaks_check('update public.preferences set data = ''[]''') then raise exception 'accepts an array'; end if;
  if not tests.breaks_check('update public.preferences set data = ''"text"''') then raise exception 'accepts a string'; end if;
  if not tests.breaks_check('update public.preferences set data = ''1''') then raise exception 'accepts a number'; end if;
  if not tests.breaks_check('update public.preferences set version = 0') then raise exception 'accepts version 0'; end if;

  update public.preferences set data = jsonb_build_object('k', repeat('x', 16375));
  if (select octet_length(data::text) from public.preferences) <> 16384 then
    raise exception 'the test data is not 16384 bytes long'; end if;
  if not tests.breaks_check(format('update public.preferences set data = %L', jsonb_build_object('k', repeat('x', 16376)))) then
    raise exception 'accepts more than 16384 bytes'; end if;
end $$;

-- Somebody who is not signed in sees and changes nothing.
do $$
begin
  set local role anon;
  if not tests.denied('select * from public.preferences') then raise exception 'anon reads'; end if;
  if not tests.denied('insert into public.preferences (user_id, version, data) values (gen_random_uuid(), 2, ''{}'')') then
    raise exception 'anon inserts'; end if;
  if not tests.denied('update public.preferences set data = ''{}''') then raise exception 'anon updates'; end if;
end $$;

-- A change is stamped with the moment it was made.
do $$
declare before timestamptz;
begin
  select updated_at into before from public.preferences where user_id = '00000000-0000-0000-0000-0000000000a2';
  perform pg_sleep(0.01);
  update public.preferences set data = '{"teamCount": 4}' where user_id = '00000000-0000-0000-0000-0000000000a2';
  if (select updated_at from public.preferences where user_id = '00000000-0000-0000-0000-0000000000a2') <= before then
    raise exception 'updated_at did not move';
  end if;
end $$;

-- Deleting the account takes its preferences with it.
do $$
begin
  insert into public.preferences (user_id, version, data) values ('00000000-0000-0000-0000-0000000000a3', 2, '{}');
  delete from auth.users where id = '00000000-0000-0000-0000-0000000000a3';
  if exists (select 1 from public.preferences where user_id = '00000000-0000-0000-0000-0000000000a3') then
    raise exception 'the preferences of a deleted account are still there';
  end if;
end $$;
