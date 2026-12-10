create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table if not exists public.couple_members (
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (couple_id, user_id)
);

create unique index if not exists couple_members_one_active_couple_per_user
  on public.couple_members (user_id)
  where left_at is null;

create index if not exists couple_members_active_by_couple
  on public.couple_members (couple_id)
  where left_at is null;

create table if not exists public.partner_invitations (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users (id) on delete cascade,
  invited_email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  cancelled_at timestamptz,
  constraint partner_invitations_normalized_email check (
    invited_email = lower(btrim(invited_email))
  ),
  constraint partner_invitations_email_shape check (
    invited_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  constraint partner_invitations_acceptance_pair check (
    accepted_by is null or accepted_at is not null
  ),
  constraint partner_invitations_terminal_state check (
    accepted_at is null or cancelled_at is null
  )
);

create unique index if not exists partner_invitations_one_pending_per_inviter
  on public.partner_invitations (inviter_id)
  where accepted_at is null and cancelled_at is null;

create unique index if not exists partner_invitations_one_pending_per_email
  on public.partner_invitations (invited_email)
  where accepted_at is null and cancelled_at is null;

create index if not exists partner_invitations_inviter_created_at
  on public.partner_invitations (inviter_id, created_at desc);

alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.partner_invitations enable row level security;

revoke all on table public.couples, public.couple_members, public.partner_invitations
  from anon, authenticated;
grant select on table public.couples, public.couple_members, public.partner_invitations
  to authenticated;

drop policy if exists "Active members can read their couple"
  on public.couples;
create policy "Active members can read their couple"
  on public.couples
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = couples.id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Users can read their own couple membership"
  on public.couple_members;
create policy "Users can read their own couple membership"
  on public.couple_members
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Inviters can read their own invitations"
  on public.partner_invitations;
create policy "Inviters can read their own invitations"
  on public.partner_invitations
  for select
  to authenticated
  using (inviter_id = (select auth.uid()));

create or replace function public.create_partner_invitation(p_invited_email text)
returns table (
  invitation_id uuid,
  expires_at timestamptz,
  invited_email text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_email text;
  v_email text := lower(btrim(p_invited_email));
  v_existing public.partner_invitations%rowtype;
  v_user_lock bigint;
  v_email_lock bigint;
begin
  if v_user_id is null then
    raise exception 'Sign in to invite your partner.' using errcode = 'P0001';
  end if;

  if v_email is null
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid partner email address.' using errcode = 'P0001';
  end if;

  select lower(account.email)
    into v_user_email
    from auth.users as account
    where account.id = v_user_id;

  if v_user_email is null then
    raise exception 'The signed-in account has no email address.' using errcode = 'P0001';
  end if;

  if v_email = v_user_email then
    raise exception 'You cannot invite your own account.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.users as profile
    where profile.id = v_user_id
      and btrim(profile.name) <> ''
      and profile.love_language is not null
      and profile.secondary_love_language is not null
  ) then
    raise exception 'Complete your profile before inviting a partner.' using errcode = 'P0001';
  end if;

  v_user_lock := pg_catalog.hashtextextended('partner-inviter:' || v_user_id::text, 0);
  v_email_lock := pg_catalog.hashtextextended('partner-invitee:' || v_email, 0);
  if v_user_lock < v_email_lock then
    perform pg_catalog.pg_advisory_xact_lock(v_user_lock);
    perform pg_catalog.pg_advisory_xact_lock(v_email_lock);
  else
    perform pg_catalog.pg_advisory_xact_lock(v_email_lock);
    perform pg_catalog.pg_advisory_xact_lock(v_user_lock);
  end if;

  if exists (
    select 1
    from public.couple_members as member
    where member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'You are already in an active couple.' using errcode = 'P0001';
  end if;

  update public.partner_invitations as invitation
    set cancelled_at = now()
    where (invitation.inviter_id = v_user_id or invitation.invited_email = v_email)
      and invitation.accepted_at is null
      and invitation.cancelled_at is null
      and invitation.expires_at <= now();

  select invitation.*
    into v_existing
    from public.partner_invitations as invitation
    where invitation.invited_email = v_email
      and invitation.accepted_at is null
      and invitation.cancelled_at is null
    for update;

  if found then
    if v_existing.inviter_id <> v_user_id then
      raise exception 'This email already has a pending partner invitation.' using errcode = 'P0001';
    end if;

    update public.partner_invitations as invitation
      set expires_at = now() + interval '7 days'
      where invitation.id = v_existing.id
      returning invitation.id, invitation.expires_at, invitation.invited_email
      into invitation_id, expires_at, invited_email;
    return next;
    return;
  end if;

  if exists (
    select 1
    from public.partner_invitations as invitation
    where invitation.inviter_id = v_user_id
      and invitation.accepted_at is null
      and invitation.cancelled_at is null
  ) then
    raise exception 'Cancel your current invitation before inviting someone else.' using errcode = 'P0001';
  end if;

  insert into public.partner_invitations as invitation (inviter_id, invited_email)
    values (v_user_id, v_email)
    returning invitation.id, invitation.expires_at, invitation.invited_email
    into invitation_id, expires_at, invited_email;

  return next;
exception
  when unique_violation then
    raise exception 'An active invitation already exists for you or this email.' using errcode = 'P0001';
end;
$$;

create or replace function public.get_partner_invitation(p_invitation_id uuid default null)
returns table (
  invitation_id uuid,
  inviter_name text,
  inviter_avatar_url text,
  expires_at timestamptz,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    invitation.id,
    coalesce(nullif(profile.name, ''), 'Your partner'),
    profile.avatar_url,
    invitation.expires_at,
    case
      when invitation.accepted_at is not null then 'accepted'
      when invitation.cancelled_at is not null then 'cancelled'
      when invitation.expires_at <= now() then 'expired'
      else 'pending'
    end
  from public.partner_invitations as invitation
  join auth.users as invitee on invitee.id = auth.uid()
  left join public.users as profile on profile.id = invitation.inviter_id
  where lower(invitation.invited_email) = lower(invitee.email)
    and (invitation.accepted_at is null or invitation.accepted_by = invitee.id)
    and (
      (p_invitation_id is not null and invitation.id = p_invitation_id)
      or (
        p_invitation_id is null
        and invitation.accepted_at is null
        and invitation.cancelled_at is null
        and invitation.expires_at > now()
      )
    )
  order by invitation.created_at desc
  limit 1;
$$;

create or replace function public.accept_partner_invitation(p_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_email text;
  v_inviter_id uuid;
  v_invited_email text;
  v_invitation public.partner_invitations%rowtype;
  v_inviter_email text;
  v_couple_id uuid;
  v_user_lock bigint;
  v_email_lock bigint;
begin
  if v_user_id is null then
    raise exception 'Sign in to accept this invitation.' using errcode = 'P0001';
  end if;

  select lower(account.email)
    into v_user_email
    from auth.users as account
    where account.id = v_user_id;

  select invitation.inviter_id, invitation.invited_email
    into v_inviter_id, v_invited_email
    from public.partner_invitations as invitation
    where invitation.id = p_invitation_id;

  if not found or lower(v_invited_email) <> v_user_email then
    raise exception 'This invitation is not available for your account.' using errcode = 'P0001';
  end if;

  v_user_lock := pg_catalog.hashtextextended('partner-inviter:' || v_inviter_id::text, 0);
  v_email_lock := pg_catalog.hashtextextended('partner-invitee:' || lower(v_invited_email), 0);
  if v_user_lock < v_email_lock then
    perform pg_catalog.pg_advisory_xact_lock(v_user_lock);
    perform pg_catalog.pg_advisory_xact_lock(v_email_lock);
  else
    perform pg_catalog.pg_advisory_xact_lock(v_email_lock);
    perform pg_catalog.pg_advisory_xact_lock(v_user_lock);
  end if;

  select invitation.*
    into v_invitation
    from public.partner_invitations as invitation
    where invitation.id = p_invitation_id
    for update;

  if not found or lower(v_invitation.invited_email) <> v_user_email then
    raise exception 'This invitation is not available for your account.' using errcode = 'P0001';
  end if;

  if v_invitation.accepted_at is not null then
    if v_invitation.accepted_by = v_user_id then
      select member.couple_id
        into v_couple_id
        from public.couple_members as member
        where member.user_id = v_user_id
          and member.left_at is null
        limit 1;
      if v_couple_id is not null then
        return v_couple_id;
      end if;
    end if;
    raise exception 'This invitation has already been accepted.' using errcode = 'P0001';
  end if;

  if v_invitation.cancelled_at is not null then
    raise exception 'This invitation has been cancelled.' using errcode = 'P0001';
  end if;

  if v_invitation.expires_at <= now() then
    raise exception 'This invitation has expired. Ask your partner to send a new one.' using errcode = 'P0001';
  end if;

  if v_invitation.inviter_id = v_user_id then
    raise exception 'You cannot accept your own invitation.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.users as profile
    where profile.id = v_user_id
      and btrim(profile.name) <> ''
      and profile.love_language is not null
      and profile.secondary_love_language is not null
  ) then
    raise exception 'Complete your profile before accepting an invitation.' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.couple_members as member
    where member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'You are already in an active couple.' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from public.couple_members as member
    where member.user_id = v_invitation.inviter_id
      and member.left_at is null
  ) then
    raise exception 'Your partner is already in an active couple.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.users as profile
    where profile.id = v_invitation.inviter_id
      and btrim(profile.name) <> ''
      and profile.love_language is not null
      and profile.secondary_love_language is not null
  ) then
    raise exception 'The inviter profile is not ready to create a couple.' using errcode = 'P0001';
  end if;

  select lower(account.email)
    into v_inviter_email
    from auth.users as account
    where account.id = v_invitation.inviter_id;

  begin
    insert into public.couples default values
      returning id into v_couple_id;

    insert into public.couple_members (couple_id, user_id)
      values (v_couple_id, v_invitation.inviter_id), (v_couple_id, v_user_id);
  exception
    when unique_violation then
      raise exception 'You or your partner has already joined an active couple.' using errcode = 'P0001';
  end;

  update public.partner_invitations as invitation
    set accepted_at = now(), accepted_by = v_user_id
    where invitation.id = v_invitation.id;

  update public.partner_invitations as invitation
    set cancelled_at = now()
    where invitation.id <> v_invitation.id
      and invitation.accepted_at is null
      and invitation.cancelled_at is null
      and (
        invitation.inviter_id in (v_user_id, v_invitation.inviter_id)
        or lower(invitation.invited_email) in (v_user_email, v_inviter_email)
      );

  return v_couple_id;
end;
$$;

create or replace function public.cancel_partner_invitation(p_invitation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_email text;
begin
  if v_user_id is null then
    raise exception 'Sign in to manage this invitation.' using errcode = 'P0001';
  end if;

  select lower(account.email)
    into v_user_email
    from auth.users as account
    where account.id = v_user_id;

  update public.partner_invitations as invitation
    set cancelled_at = now()
    where invitation.id = p_invitation_id
      and invitation.accepted_at is null
      and invitation.cancelled_at is null
      and (
        invitation.inviter_id = v_user_id
        or lower(invitation.invited_email) = v_user_email
      );

  return found;
end;
$$;

create or replace function public.get_my_couple()
returns table (
  couple_id uuid,
  partner_id uuid,
  partner_name text,
  partner_avatar_url text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    couple.id,
    partner.user_id,
    coalesce(nullif(profile.name, ''), 'Your partner'),
    profile.avatar_url,
    couple.created_at
  from public.couple_members as own_member
  join public.couples as couple on couple.id = own_member.couple_id
  join public.couple_members as partner
    on partner.couple_id = own_member.couple_id
    and partner.user_id <> own_member.user_id
    and partner.left_at is null
  left join public.users as profile on profile.id = partner.user_id
  where own_member.user_id = auth.uid()
    and own_member.left_at is null
  limit 1;
$$;

revoke all on function public.create_partner_invitation(text)
  from public, anon, authenticated;
revoke all on function public.get_partner_invitation(uuid)
  from public, anon, authenticated;
revoke all on function public.accept_partner_invitation(uuid)
  from public, anon, authenticated;
revoke all on function public.cancel_partner_invitation(uuid)
  from public, anon, authenticated;
revoke all on function public.get_my_couple()
  from public, anon, authenticated;

grant execute on function public.create_partner_invitation(text) to authenticated;
grant execute on function public.get_partner_invitation(uuid) to authenticated;
grant execute on function public.accept_partner_invitation(uuid) to authenticated;
grant execute on function public.cancel_partner_invitation(uuid) to authenticated;
grant execute on function public.get_my_couple() to authenticated;
