-- Checks for 20261211120000_player_lists.sql. Every check raises when it fails.
-- Run it with run.sh, which prepares the database, applies the migrations and loads helpers.sql.
--
-- Organizers: O1 (Pro with no end), O2 (Pro that ends in a month), O3 (Pro, for the limit of
-- invitations), O4 (Pro, for the full list), E (had Pro and it ended). F is Free.
-- Players: J1 to J5. D is only there to be deleted.

-- A name for each account used below, as a uuid.
create function tests.id(who text) returns uuid
  language sql immutable
  as $$
    select case who
      when 'O1' then '00000000-0000-0000-0000-0000000000c1'
      when 'O2' then '00000000-0000-0000-0000-0000000000c2'
      when 'F'  then '00000000-0000-0000-0000-0000000000c3'
      when 'E'  then '00000000-0000-0000-0000-0000000000c4'
      when 'J1' then '00000000-0000-0000-0000-0000000000c5'
      when 'J2' then '00000000-0000-0000-0000-0000000000c6'
      when 'J3' then '00000000-0000-0000-0000-0000000000c7'
      when 'O3' then '00000000-0000-0000-0000-0000000000c8'
      when 'D'  then '00000000-0000-0000-0000-0000000000c9'
      when 'J4' then '00000000-0000-0000-0000-0000000000ca'
      when 'J5' then '00000000-0000-0000-0000-0000000000cb'
      when 'O4' then '00000000-0000-0000-0000-0000000000cc'
    end::uuid
  $$;
grant execute on function tests.id(text) to public;

-- Acts as an account: the role of the API and the account of the request.
create function tests.act_as(who text) returns void
  language plpgsql
  as $$
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', tests.id(who)::text, true);
end $$;
grant execute on function tests.act_as(text) to public;

insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('O1'), 'o1@example.com', '{"full_name": "Olga One"}'),
  (tests.id('O2'), 'o2@example.com', '{"full_name": "Omar Two"}'),
  (tests.id('F'),  'f@example.com',  '{"full_name": "Fred Free"}'),
  (tests.id('E'),  'e@example.com',  '{"full_name": "Eva Expired"}'),
  (tests.id('J1'), 'j1@example.com', '{"full_name": "Juan One"}'),
  (tests.id('J2'), 'j2@example.com', '{"full_name": "Jose Two"}'),
  (tests.id('J3'), 'j3@example.com', '{"full_name": "Julia Three"}'),
  (tests.id('O3'), 'o3@example.com', '{"full_name": "Oto Three"}'),
  (tests.id('D'),  'd@example.com',  '{"full_name": "Dora Deleted"}'),
  (tests.id('J4'), 'j4@example.com', '{"full_name": "Jana Four"}'),
  (tests.id('J5'), 'j5@example.com', '{"full_name": "Joel Five"}'),
  (tests.id('O4'), 'o4@example.com', '{"full_name": "Olaf Four"}');

update public.account_plans set plan = 'pro', expires_at = null
  where user_id in (tests.id('O1'), tests.id('O3'), tests.id('O4'));
update public.account_plans set plan = 'pro', expires_at = now() + interval '30 days'
  where user_id = tests.id('O2');
update public.account_plans set plan = 'pro', expires_at = now() - interval '1 day'
  where user_id = tests.id('E');

-- Lists that already exist, as if they were made while the plan allowed it.
insert into public.players (owner_id, user_id, joined_at) values
  (tests.id('O1'), tests.id('J1'), '2026-01-01T10:00:00Z'),
  (tests.id('O1'), tests.id('J2'), '2026-02-01T10:00:00Z'),
  (tests.id('O1'), tests.id('J3'), '2026-04-01T10:00:00Z'),
  (tests.id('O2'), tests.id('J1'), '2026-03-01T10:00:00Z'),
  (tests.id('O2'), tests.id('J3'), '2026-05-01T10:00:00Z'),
  (tests.id('E'),  tests.id('J1'), '2026-01-15T10:00:00Z'),
  (tests.id('E'),  tests.id('J2'), '2026-01-20T10:00:00Z');

-- Static properties of the tables and of who can run what.
do $$
begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname in ('players', 'roster_invitations')
               and not c.relrowsecurity) then
    raise exception 'row level security is off';
  end if;

  if not tests.breaks_check(format('insert into public.players (owner_id, user_id) values (%L, %L)', tests.id('O3'), tests.id('O3'))) then
    raise exception 'an account entered its own list'; end if;

  -- The internal function is not for the API roles.
  if public.is_pro(tests.id('O1')) is not true then raise exception 'Pro with no end is not Pro'; end if;
  if public.is_pro(tests.id('O2')) is not true then raise exception 'Pro with an end in the future is not Pro'; end if;
  if public.is_pro(tests.id('E')) is not false then raise exception 'an ended Pro is Pro'; end if;
  if public.is_pro(tests.id('F')) is not false then raise exception 'Free is Pro'; end if;
  if public.is_pro(gen_random_uuid()) is not false then raise exception 'nobody is Pro'; end if;

  -- The functions of the app do their own checks, and the plan of the owner is taken at the moment.
  if position('for update' in lower(pg_get_functiondef('public.accept_invitation(text)'::regprocedure))) = 0 then
    raise exception 'accept_invitation does not lock the invitation'; end if;

  -- Only what each function is meant to give.
  if (select proargnames from pg_proc where oid = 'public.my_roster()'::regprocedure) is distinct from array['user_id', 'name', 'joined_at'] then
    raise exception 'my_roster gives other columns'; end if;
  if (select proargnames from pg_proc where oid = 'public.my_memberships()'::regprocedure) is distinct from array['owner_id', 'owner_name', 'joined_at'] then
    raise exception 'my_memberships gives other columns'; end if;
end $$;

do $$
begin
  perform tests.act_as('O1');
  if not tests.denied(format('select public.is_pro(%L)', tests.id('O1'))) then raise exception 'authenticated runs is_pro'; end if;
end $$;
do $$
begin
  set local role anon;
  if not tests.denied(format('select public.is_pro(%L)', tests.id('O1'))) then raise exception 'anon runs is_pro'; end if;
end $$;

-- players: nobody writes it by hand; each side sees and can end its own rows.
do $$
begin
  perform tests.act_as('O1');
  if (select count(*) from public.players) <> 3 then raise exception 'the organizer does not see its three players'; end if;
  if not tests.denied(format('insert into public.players (owner_id, user_id) values (%L, %L)', tests.id('O1'), tests.id('J4'))) then
    raise exception 'inserted a player by hand'; end if;
  if not tests.denied(format('insert into public.players (owner_id, user_id) values (%L, %L)', tests.id('J4'), tests.id('O1'))) then
    raise exception 'entered the list of somebody else by hand'; end if;
  if not tests.denied('update public.players set joined_at = now()') then raise exception 'updated a player'; end if;
  if tests.rows_changed(format('delete from public.players where owner_id = %L', tests.id('O2'))) <> 0 then
    raise exception 'removed a player from the list of somebody else'; end if;
end $$;
do $$
begin
  perform tests.act_as('J1');
  if (select count(*) from public.players) <> 3 then raise exception 'a player does not see the three lists it is in'; end if;
  if (select count(*) from public.players where owner_id = tests.id('O1') and user_id <> tests.id('J1')) <> 0 then
    raise exception 'a player sees the others of the list'; end if;
end $$;
do $$
begin
  perform tests.act_as('F');
  if (select count(*) from public.players) <> 0 then raise exception 'a third account sees a list'; end if;
  if tests.rows_changed('delete from public.players') <> 0 then raise exception 'a third account removed players'; end if;
end $$;
do $$
begin
  set local role anon;
  if not tests.denied('select * from public.players') then raise exception 'anon reads players'; end if;
  if not tests.denied('delete from public.players') then raise exception 'anon deletes players'; end if;
end $$;

-- invitations: only a Pro makes them, and only with what it may choose.
do $$
declare
  t1 text; t2 text; expires timestamptz;
begin
  perform tests.act_as('O1');
  insert into public.roster_invitations (owner_id, label)
    values (tests.id('O1'), 'Juan del trabajo') returning token, expires_at into t1, expires;
  insert into public.roster_invitations (owner_id) values (tests.id('O1')) returning token into t2;
  if t1 !~ '^[0-9a-f]{64}$' then raise exception 'the token is not 64 hexadecimal characters: %', t1; end if;
  if t1 = t2 then raise exception 'two invitations have the same token'; end if;
  if expires < now() + interval '13 days 23 hours' or expires > now() + interval '14 days 1 hour' then
    raise exception 'the invitation ends at %', expires; end if;

  if not tests.denied(format('insert into public.roster_invitations (owner_id) values (%L)', tests.id('O2'))) then
    raise exception 'made an invitation for somebody else'; end if;
  if not tests.denied(format('insert into public.roster_invitations (owner_id, token) values (%L, %L)', tests.id('O1'), 'mine')) then
    raise exception 'chose its own token'; end if;
  if not tests.denied(format('insert into public.roster_invitations (owner_id, expires_at) values (%L, now() + interval ''99 days'')', tests.id('O1'))) then
    raise exception 'chose its own end'; end if;
  if not tests.denied(format('insert into public.roster_invitations (owner_id, created_at) values (%L, now())', tests.id('O1'))) then
    raise exception 'chose its own creation date'; end if;

  foreach t1 in array array['   ', '', repeat('x', 61)] loop
    if not tests.breaks_check(format('insert into public.roster_invitations (owner_id, label) values (%L, %L)', tests.id('O1'), t1)) then
      raise exception 'accepts the label "%"', t1; end if;
  end loop;
  insert into public.roster_invitations (owner_id, label) values (tests.id('O1'), repeat('x', 60));

  if not tests.denied('update public.roster_invitations set label = ''changed''') then raise exception 'updated an invitation'; end if;
end $$;
do $$
begin
  perform tests.act_as('F');
  if not tests.denied(format('insert into public.roster_invitations (owner_id) values (%L)', tests.id('F'))) then
    raise exception 'Free made an invitation'; end if;
end $$;
do $$
begin
  perform tests.act_as('E');
  if not tests.denied(format('insert into public.roster_invitations (owner_id) values (%L)', tests.id('E'))) then
    raise exception 'a Pro that ended made an invitation'; end if;
end $$;

-- Each account sees and cancels only its own; nobody not signed in does anything.
insert into public.roster_invitations (owner_id, label, token) values
  (tests.id('O2'), 'of O2', 'token-of-o2-keeps');
do $$
declare mine int;
begin
  perform tests.act_as('O1');
  select count(*) into mine from public.roster_invitations;
  if mine <> 3 then raise exception 'sees % invitations, not its three', mine; end if;
  if (select count(*) from public.roster_invitations where owner_id = tests.id('O2')) <> 0 then
    raise exception 'sees the invitations of somebody else'; end if;
  if tests.rows_changed(format('delete from public.roster_invitations where owner_id = %L', tests.id('O2'))) <> 0 then
    raise exception 'cancelled the invitation of somebody else'; end if;
  if tests.rows_changed(format('delete from public.roster_invitations where owner_id = %L and label = ''Juan del trabajo''', tests.id('O1'))) <> 1 then
    raise exception 'cannot cancel its own invitation'; end if;
end $$;
do $$
begin
  set local role anon;
  if not tests.denied('select * from public.roster_invitations') then raise exception 'anon reads invitations'; end if;
  if not tests.denied(format('insert into public.roster_invitations (owner_id) values (%L)', tests.id('O1'))) then
    raise exception 'anon makes invitations'; end if;
end $$;

-- A limit of 50 invitations for each account.
insert into public.roster_invitations (owner_id, token)
  select tests.id('O3'), 'bulk-' || g from generate_series(1, 49) g;
do $$
begin
  perform tests.act_as('O3');
  insert into public.roster_invitations (owner_id) values (tests.id('O3'));
  if not tests.denied(format('insert into public.roster_invitations (owner_id) values (%L)', tests.id('O3'))) then
    raise exception 'made the invitation number 51'; end if;
end $$;

-- Looking at an invitation and accepting it.
insert into public.roster_invitations (owner_id, label, token, expires_at) values
  (tests.id('O1'), null, 'valid-o1-a', now() + interval '5 days'),
  (tests.id('O1'), null, 'valid-o1-b', now() + interval '5 days'),
  (tests.id('O1'), null, 'valid-o1-c', now() + interval '5 days'),
  (tests.id('O1'), null, 'expired-o1', now() - interval '1 minute'),
  (tests.id('O2'), null, 'valid-o2-member', now() + interval '5 days'),
  (tests.id('E'),  null, 'valid-e', now() + interval '5 days'),
  (tests.id('O4'), null, 'valid-full', now() + interval '5 days');

do $$
declare r record; tok text;
begin
  perform tests.act_as('J4');

  select * into r from public.preview_invitation('valid-o1-a');
  if r.status <> 'valid' or r.owner_name <> 'Olga One' then raise exception 'preview of a valid link: % %', r.status, r.owner_name; end if;

  foreach tok in array array['no-such-link', 'expired-o1', 'valid-e', ''] loop
    if (select count(*) from public.preview_invitation(tok)) <> 1 then raise exception 'preview does not give one row for "%"', tok; end if;
    if (select status from public.preview_invitation(tok)) <> 'unavailable'
       or (select owner_name from public.preview_invitation(tok)) is not null then
      raise exception 'preview of "%" is not unavailable', tok; end if;
  end loop;
  if (select status from public.preview_invitation(null)) <> 'unavailable' then raise exception 'preview of null'; end if;
end $$;
do $$
declare r record;
begin
  perform tests.act_as('J1');
  select * into r from public.preview_invitation('valid-o2-member');
  if r.status <> 'already_member' or r.owner_name <> 'Omar Two' then raise exception 'preview for a member: % %', r.status, r.owner_name; end if;
end $$;

do $$
declare
  result text;
  joined timestamptz;
begin
  -- A valid link: it joins, and the invitation is gone.
  perform tests.act_as('J4');
  select public.accept_invitation('valid-o1-a') into result;
  if result <> 'joined' then raise exception 'accepting a valid link gave %', result; end if;
  select joined_at into joined from public.players where owner_id = tests.id('O1') and user_id = tests.id('J4');
  if joined is null or joined < now() - interval '1 minute' then raise exception 'the player did not join now: %', joined; end if;
  if (select count(*) from public.players where user_id = tests.id('J4')) <> 1 then raise exception 'more than one row was made'; end if;
  reset role;
  if exists (select 1 from public.roster_invitations where token = 'valid-o1-a') then raise exception 'the invitation was not removed'; end if;

  -- The same link a second time, by the same account and by another one.
  perform tests.act_as('J4');
  if public.accept_invitation('valid-o1-a') <> 'unavailable' then raise exception 'a link was used twice by the same account'; end if;
  if (select status from public.preview_invitation('valid-o1-a')) <> 'unavailable' then raise exception 'a used link is still valid'; end if;
  perform tests.act_as('J5');
  if public.accept_invitation('valid-o1-a') <> 'unavailable' then raise exception 'a link was used by two accounts'; end if;
  if exists (select 1 from public.players where user_id = tests.id('J5')) then raise exception 'a used link added somebody'; end if;
end $$;

do $$
begin
  -- Already a member: nothing changes and the link is kept.
  perform tests.act_as('J1');
  if public.accept_invitation('valid-o2-member') <> 'already_member' then raise exception 'a member got another answer'; end if;
  reset role;
  if not exists (select 1 from public.roster_invitations where token = 'valid-o2-member') then
    raise exception 'the link of a member was used up'; end if;

  -- The organizer with its own link.
  perform tests.act_as('O1');
  if public.accept_invitation('valid-o1-b') <> 'own_list' then raise exception 'the organizer joined its own list'; end if;
  reset role;
  if not exists (select 1 from public.roster_invitations where token = 'valid-o1-b') then
    raise exception 'the own link was used up'; end if;
  if exists (select 1 from public.players where owner_id = tests.id('O1') and user_id = tests.id('O1')) then
    raise exception 'the organizer is in its own list'; end if;

  -- Links that cannot be used.
  perform tests.act_as('J5');
  if public.accept_invitation('expired-o1') <> 'unavailable' then raise exception 'an expired link worked'; end if;
  if public.accept_invitation('no-such-link') <> 'unavailable' then raise exception 'a link that does not exist worked'; end if;
  if public.accept_invitation('') <> 'unavailable' then raise exception 'an empty link worked'; end if;
  if public.accept_invitation(null) <> 'unavailable' then raise exception 'a null link worked'; end if;
  if public.accept_invitation('valid-e') <> 'unavailable' then raise exception 'the link of an organizer that is not Pro worked'; end if;
  reset role;
  if exists (select 1 from public.players where user_id = tests.id('J5')) then raise exception 'a link that cannot be used added somebody'; end if;
  if not exists (select 1 from public.roster_invitations where token = 'valid-e') then raise exception 'a link that cannot be used was removed'; end if;
end $$;

-- A full list: 500 players, and the link stays.
insert into auth.users (id, email, raw_user_meta_data)
  select gen_random_uuid(), 'bulk' || g || '@example.com', '{}' from generate_series(1, 500) g;
insert into public.players (owner_id, user_id)
  select tests.id('O4'), id from auth.users where email like 'bulk%@example.com';
do $$
begin
  perform tests.act_as('J5');
  if public.accept_invitation('valid-full') <> 'full' then raise exception 'joined a list that has 500 players'; end if;
  reset role;
  if exists (select 1 from public.players where owner_id = tests.id('O4') and user_id = tests.id('J5')) then
    raise exception 'the player 501 joined'; end if;
  if not exists (select 1 from public.roster_invitations where token = 'valid-full') then raise exception 'the link of a full list was used up'; end if;
end $$;

-- Not signed in: no functions.
do $$
begin
  set local role anon;
  if not tests.denied('select * from public.preview_invitation(''valid-o1-c'')') then raise exception 'anon looks at a link'; end if;
  if not tests.denied('select public.accept_invitation(''valid-o1-c'')') then raise exception 'anon accepts a link'; end if;
  if not tests.denied('select * from public.my_roster()') then raise exception 'anon reads a list'; end if;
  if not tests.denied('select * from public.my_memberships()') then raise exception 'anon reads memberships'; end if;
end $$;

-- What an organizer knows of its players: the name and since when, oldest first.
do $$
declare r record; n int;
begin
  perform tests.act_as('O1');
  select count(*) into n from public.my_roster();
  if n <> 4 then raise exception 'the roster has % players, not four', n; end if;
  select * into r from public.my_roster() limit 1;
  if r.user_id <> tests.id('J1') or r.name <> 'Juan One' or r.joined_at <> '2026-01-01T10:00:00Z' then
    raise exception 'the first player is %, %, %', r.user_id, r.name, r.joined_at; end if;
  if (select array_agg(name order by joined_at) from public.my_roster()) is distinct from
     (select array_agg(name) from public.my_roster()) then raise exception 'the roster is not oldest first'; end if;
  if not exists (select 1 from public.my_roster() where name = 'Jana Four') then raise exception 'the player that just joined is missing'; end if;

  perform tests.act_as('O2');
  if (select count(*) from public.my_roster()) <> 2 then raise exception 'O2 does not see only its own players'; end if;
  if exists (select 1 from public.my_roster() where name = 'Jose Two') then raise exception 'O2 sees a player of O1'; end if;

  perform tests.act_as('J1');
  if (select count(*) from public.my_roster()) <> 0 then raise exception 'a player sees a roster that is not its own'; end if;
  perform tests.act_as('F');
  if (select count(*) from public.my_roster()) <> 0 then raise exception 'a third account sees a roster'; end if;
end $$;

-- What a player knows of the lists it is in.
do $$
declare r record;
begin
  perform tests.act_as('J1');
  if (select count(*) from public.my_memberships()) <> 3 then raise exception 'J1 does not see its three lists'; end if;
  select * into r from public.my_memberships() where owner_id = tests.id('O1');
  if r.owner_name <> 'Olga One' or r.joined_at <> '2026-01-01T10:00:00Z' then raise exception 'membership of O1: %, %', r.owner_name, r.joined_at; end if;
  perform tests.act_as('J4');
  if (select count(*) from public.my_memberships()) <> 1 then raise exception 'J4 does not see only its list'; end if;
  perform tests.act_as('F');
  if (select count(*) from public.my_memberships()) <> 0 then raise exception 'an account with no lists sees lists'; end if;
  perform tests.act_as('O1');
  if (select count(*) from public.my_memberships()) <> 0 then raise exception 'an organizer sees the lists of its players'; end if;
end $$;

-- A Pro that ended: it keeps and can trim its list, cannot make invitations, and its links stop.
insert into public.roster_invitations (owner_id, token) values (tests.id('E'), 'pending-e');
do $$
begin
  perform tests.act_as('E');
  if (select count(*) from public.my_roster()) <> 2 then raise exception 'an ended Pro does not see its roster'; end if;
  if (select count(*) from public.roster_invitations) <> 2 then raise exception 'an ended Pro does not see its invitations'; end if;
  if not tests.denied(format('insert into public.roster_invitations (owner_id) values (%L)', tests.id('E'))) then
    raise exception 'an ended Pro made an invitation'; end if;
  if tests.rows_changed(format('delete from public.players where user_id = %L', tests.id('J2'))) <> 1 then
    raise exception 'an ended Pro cannot remove a player'; end if;
  if tests.rows_changed('delete from public.roster_invitations where token = ''pending-e''') <> 1 then
    raise exception 'an ended Pro cannot cancel an invitation'; end if;
  if (select count(*) from public.my_roster()) <> 1 then raise exception 'the player was not removed'; end if;
end $$;

-- A player leaves a list, and the organizer removes another; both can be invited again.
do $$
declare result text;
begin
  perform tests.act_as('J3');
  if tests.rows_changed(format('delete from public.players where owner_id = %L', tests.id('O2'))) <> 1 then
    raise exception 'a player cannot leave a list'; end if;
  perform tests.act_as('O1');
  if tests.rows_changed(format('delete from public.players where user_id = %L', tests.id('J2'))) <> 1 then
    raise exception 'an organizer cannot remove a player'; end if;
  perform tests.act_as('J2');
  select public.accept_invitation('valid-o1-c') into result;
  if result <> 'joined' then raise exception 'a removed player could not join again: %', result; end if;
end $$;

-- Deleting an account takes with it what belongs to it.
insert into public.players (owner_id, user_id) values (tests.id('D'), tests.id('J1')), (tests.id('O1'), tests.id('D'));
insert into public.roster_invitations (owner_id, token) values (tests.id('D'), 'token-of-d');
do $$
begin
  delete from auth.users where id = tests.id('D');
  if exists (select 1 from public.players where owner_id = tests.id('D') or user_id = tests.id('D')) then
    raise exception 'the lists of a deleted account are still there'; end if;
  if exists (select 1 from public.roster_invitations where owner_id = tests.id('D')) then
    raise exception 'the invitations of a deleted account are still there'; end if;
end $$;
