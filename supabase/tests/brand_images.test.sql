-- Checks for 20261207120000_brand_images.sql. Every check raises when it fails.
-- Run it with run.sh, which prepares the database, applies the migrations and loads helpers.sql.
--
-- A has Pro with no end, B is Free, C had Pro and it ended, D is only there to be deleted.

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ba@example.com', '{}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bb@example.com', '{}'),
  ('00000000-0000-0000-0000-0000000000b3', 'bc@example.com', '{}'),
  ('00000000-0000-0000-0000-0000000000b4', 'bd@example.com', '{}');

update public.account_plans set plan = 'pro', expires_at = null
  where user_id = '00000000-0000-0000-0000-0000000000b1';
update public.account_plans set plan = 'pro', expires_at = now() - interval '1 day'
  where user_id = '00000000-0000-0000-0000-0000000000b3';

-- Rows written while the plan allowed it.
insert into public.brand_images (user_id, slot, public_id, version) values
  ('00000000-0000-0000-0000-0000000000b2', 'logo', 'kora/00000000-0000-0000-0000-0000000000b2/logo', 5),
  ('00000000-0000-0000-0000-0000000000b3', 'logo', 'kora/00000000-0000-0000-0000-0000000000b3/logo', 1),
  ('00000000-0000-0000-0000-0000000000b4', 'team-1', 'kora/00000000-0000-0000-0000-0000000000b4/team-1', 1);

-- What an account with Pro can and cannot do.
do $$
declare
  a constant text := '00000000-0000-0000-0000-0000000000b1';
  b constant text := '00000000-0000-0000-0000-0000000000b2';
  upsert constant text := 'insert into public.brand_images (user_id, slot, public_id, version) values (%L, %L, %L, %s) '
    'on conflict (user_id, slot) do update set user_id = excluded.user_id, slot = excluded.slot, '
    'public_id = excluded.public_id, version = excluded.version';
begin
  if not (select relrowsecurity from pg_class where oid = 'public.brand_images'::regclass) then
    raise exception 'row level security is off';
  end if;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a, true);

  if (select count(*) from public.brand_images) <> 0 then raise exception 'sees images of others'; end if;

  insert into public.brand_images (user_id, slot, public_id, version)
    values (a::uuid, 'logo', 'kora/' || a || '/logo', 1), (a::uuid, 'team-3', 'kora/' || a || '/team-3', 1);
  if (select count(*) from public.brand_images) <> 2 then raise exception 'does not see its own rows'; end if;

  if not tests.denied(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-1'', %L, 1)', b, 'kora/' || b || '/team-1')) then
    raise exception 'inserted an image for somebody else'; end if;

  -- The path has to be the one of the account and of the position.
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-2'', %L, 1)', a, 'kora/' || b || '/team-2')) then
    raise exception 'accepts the path of somebody else'; end if;
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-2'', %L, 1)', a, 'kora/' || a || '/team-4')) then
    raise exception 'accepts the path of another position'; end if;
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-2'', %L, 1)', a, 'other/' || a || '/team-2')) then
    raise exception 'accepts a path outside kora'; end if;
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-7'', %L, 1)', a, 'kora/' || a || '/team-7')) then
    raise exception 'accepts team-7'; end if;
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''banner'', %L, 1)', a, 'kora/' || a || '/banner')) then
    raise exception 'accepts a position that does not exist'; end if;
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, '''', %L, 1)', a, 'kora/' || a || '/')) then
    raise exception 'accepts an empty position'; end if;
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-2'', %L, 0)', a, 'kora/' || a || '/team-2')) then
    raise exception 'accepts version 0'; end if;
  if not tests.breaks_check(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-2'', %L, -3)', a, 'kora/' || a || '/team-2')) then
    raise exception 'accepts a negative version'; end if;

  -- The upsert as PostgREST sends it: it inserts when there is nothing and updates when there is.
  perform tests.rows_changed(format(upsert, a, 'team-5', 'kora/' || a || '/team-5', 1));
  perform tests.rows_changed(format(upsert, a, 'team-5', 'kora/' || a || '/team-5', 2));
  perform tests.rows_changed(format(upsert, a, 'team-5', 'kora/' || a || '/team-5', 3));
  if (select version from public.brand_images where slot = 'team-5') <> 3 then raise exception 'upsert did not update'; end if;
  if not tests.denied(format(upsert, b, 'team-1', 'kora/' || b || '/team-1', 1)) then
    raise exception 'upserted the image of somebody else'; end if;
  if not tests.denied(format(upsert, b, 'logo', 'kora/' || b || '/logo', 9)) then
    raise exception 'replaced the image of somebody else'; end if;

  if tests.rows_changed('update public.brand_images set version = 9 where slot = ''logo''') <> 1 then
    raise exception 'cannot update its own image'; end if;
  if tests.rows_changed(format('update public.brand_images set version = 9 where user_id = %L', b)) <> 0 then
    raise exception 'updated the image of somebody else'; end if;
  if not tests.breaks_check('update public.brand_images set slot = ''team-6'' where slot = ''logo''') then
    raise exception 'moved an image to a position its path does not match'; end if;

  if tests.rows_changed('delete from public.brand_images where slot = ''team-3''') <> 1 then
    raise exception 'cannot delete its own image'; end if;
  if tests.rows_changed(format('delete from public.brand_images where user_id = %L', b)) <> 0 then
    raise exception 'deleted the image of somebody else'; end if;
end $$;

-- A Free account sees and removes only its own, and cannot write.
do $$
declare
  b constant text := '00000000-0000-0000-0000-0000000000b2';
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b, true);

  if (select count(*) from public.brand_images) <> 1 then raise exception 'Free sees the images of others'; end if;
  if not tests.denied(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-2'', %L, 1)', b, 'kora/' || b || '/team-2')) then
    raise exception 'Free inserted an image'; end if;
  if not tests.denied('update public.brand_images set version = 6') then raise exception 'Free updated an image'; end if;
  if tests.rows_changed('delete from public.brand_images') <> 1 then raise exception 'Free cannot remove its own image'; end if;
end $$;

-- A Pro that ended keeps what it uploaded and can remove it, but cannot upload more.
do $$
declare
  c constant text := '00000000-0000-0000-0000-0000000000b3';
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c, true);

  if (select count(*) from public.brand_images) <> 1 then raise exception 'expired Pro does not see its image'; end if;
  if not tests.denied(format('insert into public.brand_images (user_id, slot, public_id, version) values (%L, ''team-2'', %L, 1)', c, 'kora/' || c || '/team-2')) then
    raise exception 'expired Pro inserted an image'; end if;
  if not tests.denied('update public.brand_images set version = 2') then raise exception 'expired Pro updated an image'; end if;
  if tests.rows_changed('delete from public.brand_images') <> 1 then raise exception 'expired Pro cannot remove its image'; end if;
end $$;

-- Somebody who is not signed in sees and changes nothing.
do $$
begin
  set local role anon;
  if not tests.denied('select * from public.brand_images') then raise exception 'anon reads'; end if;
  if not tests.denied('insert into public.brand_images (user_id, slot, public_id, version) values (gen_random_uuid(), ''logo'', ''x'', 1)') then
    raise exception 'anon inserts'; end if;
  if not tests.denied('delete from public.brand_images') then raise exception 'anon deletes'; end if;
end $$;

-- A change is stamped with the moment it was made.
do $$
declare before timestamptz;
begin
  select updated_at into before from public.brand_images
    where user_id = '00000000-0000-0000-0000-0000000000b1' and slot = 'logo';
  perform pg_sleep(0.01);
  update public.brand_images set version = 10
    where user_id = '00000000-0000-0000-0000-0000000000b1' and slot = 'logo';
  if (select updated_at from public.brand_images
        where user_id = '00000000-0000-0000-0000-0000000000b1' and slot = 'logo') <= before then
    raise exception 'updated_at did not move';
  end if;
end $$;

-- Deleting the account takes its images with it.
do $$
begin
  delete from auth.users where id = '00000000-0000-0000-0000-0000000000b4';
  if exists (select 1 from public.brand_images where user_id = '00000000-0000-0000-0000-0000000000b4') then
    raise exception 'the images of a deleted account are still there';
  end if;
end $$;
