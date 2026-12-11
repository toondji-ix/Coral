do $$
begin
  if exists (
    select member.user_id
    from public.couple_members as member
    group by member.user_id
    having count(*) > 1
  ) then
    raise exception
      'Cannot enforce one lifetime couple per account: duplicate couple memberships already exist.';
  end if;
end;
$$;

create unique index if not exists couple_members_one_lifetime_couple_per_user
  on public.couple_members (user_id);

create table if not exists public.duo_goals (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  client_nonce text not null check (length(client_nonce) between 1 and 112),
  title text not null check (length(btrim(title)) between 1 and 100),
  description text not null check (length(btrim(description)) between 1 and 500),
  progress integer not null default 0 check (progress between 0 and 100),
  status text not null default 'active'
    check (status in ('active', 'paused', 'completed')),
  target_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint duo_goals_completion_state check (
    (status = 'completed' and progress = 100 and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  ),
  constraint duo_goals_couple_id_id_unique unique (couple_id, id),
  constraint duo_goals_creator_nonce_unique unique (couple_id, created_by, client_nonce)
);

create index if not exists duo_goals_couple_status_created_at
  on public.duo_goals (couple_id, status, created_at desc);

create table if not exists public.duo_goal_xp_awards (
  goal_id uuid not null,
  couple_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  award_type text not null check (award_type in ('created', 'completed')),
  points integer not null check (
    (award_type = 'created' and points = 15)
    or (award_type = 'completed' and points = 50)
  ),
  awarded_at timestamptz not null default now(),
  primary key (goal_id, user_id, award_type),
  foreign key (couple_id, goal_id)
    references public.duo_goals (couple_id, id) on delete cascade
);

create index if not exists duo_goal_xp_awards_couple_awarded_at
  on public.duo_goal_xp_awards (couple_id, awarded_at desc);

alter table public.duo_goals enable row level security;
alter table public.duo_goal_xp_awards enable row level security;

revoke all on table public.duo_goals, public.duo_goal_xp_awards
  from public, anon, authenticated;
grant select on table public.duo_goals, public.duo_goal_xp_awards
  to authenticated;

drop policy if exists "Active members can read their duo goals"
  on public.duo_goals;
create policy "Active members can read their duo goals"
  on public.duo_goals
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = duo_goals.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active members can read duo goal XP"
  on public.duo_goal_xp_awards;
create policy "Active members can read duo goal XP"
  on public.duo_goal_xp_awards
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = duo_goal_xp_awards.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

create or replace function public.prevent_couple_reassociation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.couple_members as member
    where member.user_id = new.user_id
  ) then
    raise exception 'This account has already been associated with a couple.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_couple_reassociation() from public, anon, authenticated;

drop trigger if exists couple_members_prevent_reassociation
  on public.couple_members;
create trigger couple_members_prevent_reassociation
  before insert on public.couple_members
  for each row execute function public.prevent_couple_reassociation();

create or replace function public.prevent_invitation_for_coupled_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invited_user_id uuid;
begin
  if exists (
    select 1
    from public.couple_members as member
    where member.user_id = new.inviter_id
  ) then
    raise exception 'This account has already been associated with a couple.'
      using errcode = 'P0001';
  end if;

  select account.id
    into v_invited_user_id
    from auth.users as account
    where lower(account.email) = lower(new.invited_email);

  if v_invited_user_id is not null and exists (
    select 1
    from public.couple_members as member
    where member.user_id = v_invited_user_id
  ) then
    raise exception 'This email belongs to an account already associated with a couple.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_invitation_for_coupled_account()
  from public, anon, authenticated;

drop trigger if exists partner_invitations_prevent_coupled_accounts
  on public.partner_invitations;
create trigger partner_invitations_prevent_coupled_accounts
  before insert on public.partner_invitations
  for each row execute function public.prevent_invitation_for_coupled_account();

create or replace function public.create_duo_goal(
  p_couple_id uuid,
  p_title text,
  p_description text,
  p_target_date date,
  p_client_nonce text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_title text := btrim(p_title);
  v_description text := btrim(p_description);
  v_goal_id uuid;
  v_existing public.duo_goals%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sign in to create a shared goal.' using errcode = 'P0001';
  end if;
  if v_title is null or length(v_title) not between 1 and 100 then
    raise exception 'Goal titles must be between 1 and 100 characters.'
      using errcode = 'P0001';
  end if;
  if v_description is null or length(v_description) not between 1 and 500 then
    raise exception 'Goal descriptions must be between 1 and 500 characters.'
      using errcode = 'P0001';
  end if;
  if p_target_date is null or p_target_date < current_date then
    raise exception 'Choose a goal date that is today or later.'
      using errcode = 'P0001';
  end if;
  if p_client_nonce is null or length(p_client_nonce) not between 1 and 112 then
    raise exception 'The goal could not be safely retried.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = p_couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'This couple is not available to your account.'
      using errcode = 'P0001';
  end if;

  select goal.*
    into v_existing
    from public.duo_goals as goal
    where goal.couple_id = p_couple_id
      and goal.created_by = v_user_id
      and goal.client_nonce = p_client_nonce
    for update;
  if found then
    if v_existing.title is distinct from v_title
      or v_existing.description is distinct from v_description
      or v_existing.target_date is distinct from p_target_date then
      raise exception 'The goal could not be safely retried.' using errcode = 'P0001';
    end if;
    return v_existing.id;
  end if;

  insert into public.duo_goals (
    couple_id, created_by, client_nonce, title, description, target_date
  )
  values (
    p_couple_id, v_user_id, p_client_nonce, v_title, v_description, p_target_date
  )
  returning id into v_goal_id;

  insert into public.duo_goal_xp_awards (
    goal_id, couple_id, user_id, award_type, points
  )
  values (v_goal_id, p_couple_id, v_user_id, 'created', 15);

  insert into public.messages (
    couple_id, sender_id, message_type, content, client_nonce
  )
  values (
    p_couple_id,
    v_user_id,
    'GOAL',
    jsonb_build_object(
      'goal_id', v_goal_id,
      'title', v_title,
      'description', v_description,
      'progress', 0,
      'event', 'created'
    ),
    'goal-created:' || p_client_nonce
  );

  return v_goal_id;
end;
$$;

create or replace function public.update_duo_goal(
  p_goal_id uuid,
  p_action text,
  p_progress integer,
  p_client_nonce text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_goal public.duo_goals%rowtype;
  v_existing public.messages%rowtype;
  v_event text;
  v_new_status text;
  v_new_progress integer;
begin
  if v_user_id is null then
    raise exception 'Sign in to update this shared goal.' using errcode = 'P0001';
  end if;
  if p_client_nonce is null or length(p_client_nonce) not between 1 and 128 then
    raise exception 'The goal update could not be safely retried.'
      using errcode = 'P0001';
  end if;
  if p_action is null
    or p_action not in ('progress', 'pause', 'resume', 'complete') then
    raise exception 'Choose a valid goal update.' using errcode = 'P0001';
  end if;

  select goal.*
    into v_goal
    from public.duo_goals as goal
    where goal.id = p_goal_id
    for update;
  if not found or not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = v_goal.couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'This goal is not available to your account.'
      using errcode = 'P0001';
  end if;

  select message.*
    into v_existing
    from public.messages as message
    where message.couple_id = v_goal.couple_id
      and message.sender_id = v_user_id
      and message.client_nonce = p_client_nonce
    for update;
  if found then
    v_event := case p_action
      when 'progress' then 'progress'
      when 'pause' then 'paused'
      when 'resume' then 'resumed'
      else 'completed'
    end;
    if v_existing.message_type <> 'GOAL'
      or v_existing.content ->> 'goal_id' <> p_goal_id::text
      or v_existing.content ->> 'event' <> v_event
      or (p_action = 'progress'
        and (v_existing.content ->> 'progress')::integer <> p_progress) then
      raise exception 'The goal update could not be safely retried.'
        using errcode = 'P0001';
    end if;
    return true;
  end if;

  if v_goal.status = 'completed' then
    if p_action = 'complete' then return true; end if;
    raise exception 'This goal has already been completed.' using errcode = 'P0001';
  end if;

  v_new_status := v_goal.status;
  v_new_progress := v_goal.progress;
  case p_action
    when 'progress' then
      if v_goal.status <> 'active'
        or p_progress is null
        or p_progress <= v_goal.progress
        or p_progress >= 100 then
        raise exception 'Choose new progress greater than the current amount and below 100.'
          using errcode = 'P0001';
      end if;
      v_new_progress := p_progress;
      v_event := 'progress';
    when 'pause' then
      if v_goal.status = 'paused' then return true; end if;
      v_new_status := 'paused';
      v_event := 'paused';
    when 'resume' then
      if v_goal.status = 'active' then return true; end if;
      v_new_status := 'active';
      v_event := 'resumed';
    when 'complete' then
      v_new_status := 'completed';
      v_new_progress := 100;
      v_event := 'completed';
  end case;

  update public.duo_goals
    set status = v_new_status,
        progress = v_new_progress,
        updated_at = now(),
        completed_at = case
          when v_new_status = 'completed' then now()
          else null
        end
    where id = p_goal_id;

  insert into public.messages (
    couple_id, sender_id, message_type, content, client_nonce
  )
  values (
    v_goal.couple_id,
    v_user_id,
    'GOAL',
    jsonb_build_object(
      'goal_id', v_goal.id,
      'title', v_goal.title,
      'description', v_goal.description,
      'progress', v_new_progress,
      'event', v_event
    ),
    p_client_nonce
  );

  if v_new_status = 'completed' then
    insert into public.duo_goal_xp_awards (
      goal_id, couple_id, user_id, award_type, points
    )
    select v_goal.id, v_goal.couple_id, member.user_id, 'completed', 50
    from public.couple_members as member
    where member.couple_id = v_goal.couple_id
      and member.left_at is null
    on conflict (goal_id, user_id, award_type) do nothing;
  end if;

  return true;
end;
$$;

create or replace function public.get_couple_dashboard(p_couple_id uuid)
returns table (
  total_goals bigint,
  active_goals bigint,
  average_goal_progress integer,
  trivia_rounds bigint,
  trivia_revealed bigint,
  total_xp bigint,
  weekly_activities bigint,
  recent_activity text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_xp bigint;
  v_recent_type text;
begin
  if auth.uid() is null or not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = p_couple_id
      and member.user_id = auth.uid()
      and member.left_at is null
  ) then
    raise exception 'This couple is not available to your account.'
      using errcode = 'P0001';
  end if;

  select
    count(*),
    count(*) filter (where goal.status <> 'completed'),
    coalesce(
      round(avg(goal.progress) filter (where goal.status <> 'completed')),
      0
    )::integer
  into total_goals, active_goals, average_goal_progress
  from public.duo_goals as goal
  where goal.couple_id = p_couple_id;

  select count(*), count(*) filter (where round.revealed_at is not null)
    into trivia_rounds, trivia_revealed
    from public.trivia_rounds as round
    where round.couple_id = p_couple_id;

  select coalesce(sum(award.points), 0)::bigint
    into v_xp
    from (
      select goal_award.points
      from public.duo_goal_xp_awards as goal_award
      where goal_award.couple_id = p_couple_id
      union all
      select trivia_award.points
      from public.trivia_xp_awards as trivia_award
      where trivia_award.couple_id = p_couple_id
    ) as award;
  total_xp := v_xp;

  select count(*) into weekly_activities
    from public.messages as message
    where message.couple_id = p_couple_id
      and message.created_at >= date_trunc('week', now());

  select message.message_type
    into v_recent_type
    from public.messages as message
    where message.couple_id = p_couple_id
    order by message.created_at desc, message.id desc
    limit 1;
  recent_activity := case
    when v_recent_type = 'GOAL' then 'A shared goal was updated recently'
    when v_recent_type = 'TRIVIA' then 'You explored a trivia question recently'
    when v_recent_type is null then 'Your shared space is ready for its first moment'
    else 'You shared a chat moment recently'
  end;
  return next;
end;
$$;

revoke all on function public.create_duo_goal(uuid, text, text, date, text)
  from public, anon, authenticated;
revoke all on function public.update_duo_goal(uuid, text, integer, text)
  from public, anon, authenticated;
revoke all on function public.get_couple_dashboard(uuid)
  from public, anon, authenticated;

grant execute on function public.create_duo_goal(uuid, text, text, date, text)
  to authenticated;
grant execute on function public.update_duo_goal(uuid, text, integer, text)
  to authenticated;
grant execute on function public.get_couple_dashboard(uuid)
  to authenticated;

alter table public.duo_goals replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime'
  ) then
    raise exception 'The supabase_realtime publication is required for DuoGoals.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'duo_goals'
  ) then
    alter publication supabase_realtime add table public.duo_goals;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'duo_goal_xp_awards'
  ) then
    alter publication supabase_realtime add table public.duo_goal_xp_awards;
  end if;
end;
$$;
