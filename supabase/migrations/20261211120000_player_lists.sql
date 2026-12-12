-- MVP 4.3: the list of players of an organizer.
--
-- players:            who is in the list of whom. Nobody writes it by hand: the only way in is to
--                     accept an invitation (accept_invitation), and either side can end a row.
-- roster_invitations: a link that an organizer with Pro makes for one person. It works once: it is
--                     removed when it is accepted. It ends 14 days after it was made.
--
-- What an organizer knows of its players is the name and since when (my_roster), and what a
-- player knows of the lists it is in is the name of the organizer (my_memberships). Both come from
-- functions, because the rules of a table act on rows, not on columns.
--
-- Supabase gives every new table and function in public to its API roles, so what is not meant to
-- be open is taken away explicitly below.

create table public.players (
  owner_id uuid not null references auth.users (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (owner_id, user_id),
  check (owner_id <> user_id)
);

create index players_user_id_idx on public.players (user_id);

alter table public.players enable row level security;

revoke all on public.players from anon, authenticated;
grant select, delete on public.players to authenticated;

create policy "players: see the rows of either side" on public.players
  for select to authenticated
  using (owner_id = (select auth.uid()) or user_id = (select auth.uid()));

-- The organizer removes a player, or the player leaves; with any plan.
create policy "players: end a row of either side" on public.players
  for delete to authenticated
  using (owner_id = (select auth.uid()) or user_id = (select auth.uid()));

create table public.roster_invitations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- Two random UUIDs without the dashes: 64 hexadecimal characters that cannot be guessed.
  token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  -- A note of the organizer, to know who each link was for. Nobody else sees it.
  label text check (label is null or char_length(btrim(label)) between 1 and 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days'
);

create index roster_invitations_owner_id_idx on public.roster_invitations (owner_id);

alter table public.roster_invitations enable row level security;

revoke all on public.roster_invitations from anon, authenticated;
grant select, delete on public.roster_invitations to authenticated;
-- Only these two columns: nobody chooses their own token or end date.
grant insert (owner_id, label) on public.roster_invitations to authenticated;

create policy "roster_invitations: read own" on public.roster_invitations
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "roster_invitations: cancel own" on public.roster_invitations
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- How many invitations the account has. A policy cannot look at its own table, so the count is
-- done by a function that does.
create function public.my_invitation_count() returns integer
  language sql stable security definer
  set search_path = ''
  as $$
    select count(*)::integer from public.roster_invitations i where i.owner_id = (select auth.uid())
  $$;

revoke all on function public.my_invitation_count() from public, anon, authenticated;
grant execute on function public.my_invitation_count() to authenticated;

create policy "roster_invitations: make own, Pro only, at most 50" on public.roster_invitations
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select public.effective_plan()) = 'pro'
    and (select public.my_invitation_count()) < 50
  );

-- Whether an account has Pro that has not ended. Only the functions below use it.
create function public.is_pro(p_user uuid) returns boolean
  language sql stable security definer
  set search_path = ''
  as $$
    select exists (
      select 1
      from public.account_plans p
      where p.user_id = p_user
        and p.plan = 'pro'
        and (p.expires_at is null or p.expires_at > now())
    )
  $$;

revoke all on function public.is_pro(uuid) from public, anon, authenticated;

-- What a link says to whoever opens it: whether it can be used and whose list it is. Anything
-- that cannot be used looks the same, so nothing is learned from a link that does not work.
create function public.preview_invitation(p_token text) returns table (status text, owner_name text)
  language plpgsql stable security definer
  set search_path = ''
  as $$
declare
  me uuid := (select auth.uid());
  inviter uuid;
begin
  select i.owner_id into inviter
  from public.roster_invitations i
  where i.token = p_token and i.expires_at > now();

  if me is null or inviter is null or not public.is_pro(inviter) then
    return query select 'unavailable'::text, null::text;
    return;
  end if;

  return query
    select
      case when exists (select 1 from public.players p where p.owner_id = inviter and p.user_id = me)
           then 'already_member' else 'valid' end,
      (select pr.name from public.profiles pr where pr.user_id = inviter);
end $$;

-- Joins the list of the organizer of the link, once. The invitation is locked while it is looked
-- at, so two accounts that accept at the same time cannot both use it.
create function public.accept_invitation(p_token text) returns text
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  me uuid := (select auth.uid());
  invitation public.roster_invitations%rowtype;
begin
  if me is null then
    return 'unavailable';
  end if;

  select * into invitation
  from public.roster_invitations i
  where i.token = p_token and i.expires_at > now()
  for update;

  if not found or not public.is_pro(invitation.owner_id) then
    return 'unavailable';
  end if;
  if invitation.owner_id = me then
    return 'own_list';
  end if;
  if exists (
    select 1 from public.players p where p.owner_id = invitation.owner_id and p.user_id = me
  ) then
    return 'already_member';
  end if;

  -- Two accounts joining the same list at the same time must not both take the last place.
  perform pg_advisory_xact_lock(hashtext(invitation.owner_id::text));
  if (select count(*) from public.players p where p.owner_id = invitation.owner_id) >= 500 then
    return 'full';
  end if;

  insert into public.players (owner_id, user_id) values (invitation.owner_id, me);
  delete from public.roster_invitations where id = invitation.id;
  return 'joined';
end $$;

-- The players of the account, oldest first: their name and since when, and nothing else.
create function public.my_roster() returns table (user_id uuid, name text, joined_at timestamptz)
  language sql stable security definer
  set search_path = ''
  as $$
    select p.user_id, pr.name, p.joined_at
    from public.players p
    join public.profiles pr on pr.user_id = p.user_id
    where p.owner_id = (select auth.uid())
    order by p.joined_at, p.user_id
  $$;

-- The lists the account is in: the name of each organizer and since when.
create function public.my_memberships() returns table (owner_id uuid, owner_name text, joined_at timestamptz)
  language sql stable security definer
  set search_path = ''
  as $$
    select p.owner_id, pr.name, p.joined_at
    from public.players p
    join public.profiles pr on pr.user_id = p.owner_id
    where p.user_id = (select auth.uid())
    order by p.joined_at, p.owner_id
  $$;

revoke all on function public.preview_invitation(text) from public, anon, authenticated;
revoke all on function public.accept_invitation(text) from public, anon, authenticated;
revoke all on function public.my_roster() from public, anon, authenticated;
revoke all on function public.my_memberships() from public, anon, authenticated;
grant execute on function public.preview_invitation(text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.my_roster() to authenticated;
grant execute on function public.my_memberships() to authenticated;
