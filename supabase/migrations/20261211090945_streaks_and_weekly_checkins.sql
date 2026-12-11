create table if not exists public.couple_activity_days (
  couple_id uuid not null,
  user_id uuid not null,
  activity_date date not null,
  source_type text not null check (
    source_type in (
      'message',
      'reaction',
      'trivia_response',
      'trivia_reveal',
      'weekly_checkin'
    )
  ),
  source_id uuid,
  created_at timestamptz not null default now(),
  primary key (couple_id, user_id, activity_date),
  foreign key (couple_id, user_id)
    references public.couple_members (couple_id, user_id) on delete cascade
);

create index if not exists couple_activity_days_couple_date
  on public.couple_activity_days (couple_id, activity_date desc);

create table if not exists public.activity_xp_awards (
  couple_id uuid not null,
  user_id uuid not null,
  activity_date date not null,
  points integer not null default 5 check (points = 5),
  awarded_at timestamptz not null default now(),
  primary key (couple_id, user_id, activity_date),
  foreign key (couple_id, user_id, activity_date)
    references public.couple_activity_days (couple_id, user_id, activity_date)
    on delete cascade
);

create table if not exists public.weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  question_connection text not null default 'How connected did you feel this week?',
  question_highlight text not null default 'What went well between you?',
  question_nurture text not null default 'What could feel even better?',
  submission_count smallint not null default 0 check (submission_count between 0 and 2),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint weekly_checkins_couple_week_unique unique (couple_id, week_start),
  constraint weekly_checkins_couple_id_id_unique unique (couple_id, id),
  constraint weekly_checkins_completion_state check (
    (submission_count < 2 and completed_at is null)
    or (submission_count = 2 and completed_at is not null)
  )
);

create table if not exists public.weekly_checkin_submissions (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid not null,
  couple_id uuid not null,
  user_id uuid not null,
  connection_rating smallint not null check (connection_rating between 1 and 5),
  went_well text not null check (length(btrim(went_well)) between 1 and 1000),
  improve text not null check (length(btrim(improve)) between 1 and 1000),
  submitted_at timestamptz not null default now(),
  constraint weekly_checkin_submissions_once unique (checkin_id, user_id),
  foreign key (couple_id, checkin_id)
    references public.weekly_checkins (couple_id, id) on delete cascade,
  foreign key (couple_id, user_id)
    references public.couple_members (couple_id, user_id) on delete cascade
);

create index if not exists weekly_checkin_submissions_couple
  on public.weekly_checkin_submissions (couple_id, checkin_id);

create table if not exists public.weekly_checkin_xp_awards (
  checkin_id uuid not null,
  couple_id uuid not null,
  user_id uuid not null,
  points integer not null default 20 check (points = 20),
  awarded_at timestamptz not null default now(),
  primary key (checkin_id, user_id),
  foreign key (couple_id, checkin_id)
    references public.weekly_checkins (couple_id, id) on delete cascade,
  foreign key (couple_id, user_id)
    references public.couple_members (couple_id, user_id) on delete cascade
);

create index if not exists weekly_checkin_xp_awards_couple
  on public.weekly_checkin_xp_awards (couple_id, awarded_at desc);

alter table public.couple_activity_days enable row level security;
alter table public.activity_xp_awards enable row level security;
alter table public.weekly_checkins enable row level security;
alter table public.weekly_checkin_submissions enable row level security;
alter table public.weekly_checkin_xp_awards enable row level security;

revoke all on table
  public.couple_activity_days,
  public.activity_xp_awards,
  public.weekly_checkins,
  public.weekly_checkin_submissions,
  public.weekly_checkin_xp_awards
  from public, anon, authenticated;
grant select on table
  public.couple_activity_days,
  public.activity_xp_awards,
  public.weekly_checkins,
  public.weekly_checkin_submissions,
  public.weekly_checkin_xp_awards
  to authenticated;

drop policy if exists "Active members can read couple activity days"
  on public.couple_activity_days;
create policy "Active members can read couple activity days"
  on public.couple_activity_days
  for select to authenticated
  using (
    exists (
      select 1 from public.couple_members as member
      where member.couple_id = couple_activity_days.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active members can read activity XP"
  on public.activity_xp_awards;
create policy "Active members can read activity XP"
  on public.activity_xp_awards
  for select to authenticated
  using (
    exists (
      select 1 from public.couple_members as member
      where member.couple_id = activity_xp_awards.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active members can read weekly check-in status"
  on public.weekly_checkins;
create policy "Active members can read weekly check-in status"
  on public.weekly_checkins
  for select to authenticated
  using (
    exists (
      select 1 from public.couple_members as member
      where member.couple_id = weekly_checkins.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Members can read only their own weekly check-in answers"
  on public.weekly_checkin_submissions;
create policy "Members can read only their own weekly check-in answers"
  on public.weekly_checkin_submissions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.couple_members as member
      where member.couple_id = weekly_checkin_submissions.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active members can read weekly check-in XP"
  on public.weekly_checkin_xp_awards;
create policy "Active members can read weekly check-in XP"
  on public.weekly_checkin_xp_awards
  for select to authenticated
  using (
    exists (
      select 1 from public.couple_members as member
      where member.couple_id = weekly_checkin_xp_awards.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

create or replace function public.record_couple_activity_day(
  p_couple_id uuid,
  p_user_id uuid,
  p_source_type text,
  p_source_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity_date date := (now() at time zone 'UTC')::date;
begin
  if p_source_type not in (
    'message', 'reaction', 'trivia_response', 'trivia_reveal', 'weekly_checkin'
  ) then
    raise exception 'This activity type is not supported.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = p_couple_id
      and member.user_id = p_user_id
      and member.left_at is null
  ) then
    return false;
  end if;

  insert into public.couple_activity_days (
    couple_id, user_id, activity_date, source_type, source_id
  )
  values (p_couple_id, p_user_id, v_activity_date, p_source_type, p_source_id)
  on conflict (couple_id, user_id, activity_date) do nothing;

  if not found then
    return false;
  end if;

  insert into public.activity_xp_awards (
    couple_id, user_id, activity_date, points
  )
  values (p_couple_id, p_user_id, v_activity_date, 5);

  return true;
end;
$$;

revoke all on function public.record_couple_activity_day(uuid, uuid, text, uuid)
  from public, anon, authenticated;

create or replace function public.record_message_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.record_couple_activity_day(
    new.couple_id, new.sender_id, 'message', new.id
  );
  return new;
end;
$$;

revoke all on function public.record_message_activity()
  from public, anon, authenticated;
drop trigger if exists messages_record_couple_activity on public.messages;
create trigger messages_record_couple_activity
  after insert on public.messages
  for each row execute function public.record_message_activity();

create or replace function public.record_reaction_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.record_couple_activity_day(
    new.couple_id, new.user_id, 'reaction', new.message_id
  );
  return new;
end;
$$;

revoke all on function public.record_reaction_activity()
  from public, anon, authenticated;
drop trigger if exists message_reactions_record_couple_activity
  on public.message_reactions;
create trigger message_reactions_record_couple_activity
  after insert on public.message_reactions
  for each row execute function public.record_reaction_activity();

create or replace function public.record_trivia_response_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_couple_id uuid;
begin
  select round.couple_id
    into v_couple_id
    from public.trivia_rounds as round
    where round.id = new.round_id;
  if v_couple_id is not null then
    perform public.record_couple_activity_day(
      v_couple_id, new.responder_id, 'trivia_response', new.round_id
    );
  end if;
  return new;
end;
$$;

revoke all on function public.record_trivia_response_activity()
  from public, anon, authenticated;
drop trigger if exists trivia_responses_record_couple_activity
  on public.trivia_responses;
create trigger trivia_responses_record_couple_activity
  after insert on public.trivia_responses
  for each row execute function public.record_trivia_response_activity();

create or replace function public.record_trivia_reveal_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.revealed_at is null and new.revealed_at is not null then
    perform public.record_couple_activity_day(
      new.couple_id, new.asker_id, 'trivia_reveal', new.id
    );
  end if;
  return new;
end;
$$;

revoke all on function public.record_trivia_reveal_activity()
  from public, anon, authenticated;
drop trigger if exists trivia_rounds_record_reveal_activity
  on public.trivia_rounds;
create trigger trivia_rounds_record_reveal_activity
  after update of revealed_at on public.trivia_rounds
  for each row execute function public.record_trivia_reveal_activity();

create or replace function public.get_couple_streak(p_couple_id uuid)
returns table (
  current_streak integer,
  best_streak integer,
  last_activity date
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_anchor date;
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

  select max(activity.activity_date)
    into last_activity
    from public.couple_activity_days as activity
    where activity.couple_id = p_couple_id;

  if exists (
    select 1 from public.couple_activity_days as activity
    where activity.couple_id = p_couple_id
      and activity.activity_date = v_today
  ) then
    v_anchor := v_today;
  elsif exists (
    select 1 from public.couple_activity_days as activity
    where activity.couple_id = p_couple_id
      and activity.activity_date = v_today - 1
  ) then
    v_anchor := v_today - 1;
  end if;

  select
    coalesce(max(streak_group.streak_length)
      filter (where v_anchor between streak_group.first_day and streak_group.last_day), 0),
    coalesce(max(streak_group.streak_length), 0)
    into current_streak, best_streak
    from (
      select
        min(activity.activity_date) as first_day,
        max(activity.activity_date) as last_day,
        count(*)::integer as streak_length
      from (
        select
          days.activity_date,
          days.activity_date
            - row_number() over (order by days.activity_date)::integer as streak_group
        from (
          select distinct activity.activity_date
          from public.couple_activity_days as activity
          where activity.couple_id = p_couple_id
        ) as days
      ) as activity
      group by activity.streak_group
    ) as streak_group;

  return next;
end;
$$;

create or replace function public.get_weekly_checkin(p_couple_id uuid)
returns table (
  id uuid,
  week_start date,
  question_connection text,
  question_highlight text,
  question_nurture text,
  my_connection smallint,
  my_went_well text,
  my_improve text,
  my_submitted_at timestamptz,
  partner_submitted boolean,
  partner_connection smallint,
  partner_went_well text,
  partner_improve text,
  completed_at timestamptz,
  completion_xp integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_week_start date := date_trunc('week', now() at time zone 'UTC')::date;
begin
  if v_user_id is null or not exists (
    select 1 from public.couple_members as member
    where member.couple_id = p_couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'This couple is not available to your account.'
      using errcode = 'P0001';
  end if;

  insert into public.weekly_checkins (couple_id, week_start)
  values (p_couple_id, v_week_start)
  on conflict (couple_id, week_start) do nothing;

  return query
  select
    checkin.id,
    checkin.week_start,
    checkin.question_connection,
    checkin.question_highlight,
    checkin.question_nurture,
    mine.connection_rating,
    mine.went_well,
    mine.improve,
    mine.submitted_at,
    exists (
      select 1 from public.weekly_checkin_submissions as partner_exists
      where partner_exists.checkin_id = checkin.id
        and partner_exists.user_id <> v_user_id
    ),
    case when checkin.completed_at is not null
      then partner.connection_rating else null end,
    case when checkin.completed_at is not null
      then partner.went_well else null end,
    case when checkin.completed_at is not null
      then partner.improve else null end,
    checkin.completed_at,
    case when checkin.completed_at is not null then 20 else 0 end
  from public.weekly_checkins as checkin
  left join public.weekly_checkin_submissions as mine
    on mine.checkin_id = checkin.id
    and mine.user_id = v_user_id
  left join public.weekly_checkin_submissions as partner
    on partner.checkin_id = checkin.id
    and partner.user_id <> v_user_id
  where checkin.couple_id = p_couple_id
    and checkin.week_start = v_week_start;
end;
$$;

create or replace function public.submit_weekly_checkin(
  p_couple_id uuid,
  p_connection smallint,
  p_went_well text,
  p_improve text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_week_start date := date_trunc('week', now() at time zone 'UTC')::date;
  v_checkin public.weekly_checkins%rowtype;
  v_existing public.weekly_checkin_submissions%rowtype;
  v_active_members integer;
begin
  if v_user_id is null then
    raise exception 'Sign in to submit a weekly check-in.' using errcode = 'P0001';
  end if;
  if p_connection is null or p_connection not between 1 and 5 then
    raise exception 'Choose a connection rating from 1 to 5.' using errcode = 'P0001';
  end if;
  if p_went_well is null or length(btrim(p_went_well)) not between 1 and 1000
    or p_improve is null or length(btrim(p_improve)) not between 1 and 1000 then
    raise exception 'Both written answers must be between 1 and 1000 characters.'
      using errcode = 'P0001';
  end if;

  select count(*)::integer
    into v_active_members
    from public.couple_members as member
    where member.couple_id = p_couple_id
      and member.left_at is null;
  if v_active_members <> 2 or not exists (
    select 1 from public.couple_members as member
    where member.couple_id = p_couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'A weekly check-in requires both active partners.'
      using errcode = 'P0001';
  end if;

  insert into public.weekly_checkins (couple_id, week_start)
  values (p_couple_id, v_week_start)
  on conflict (couple_id, week_start) do nothing;

  select checkin.*
    into v_checkin
    from public.weekly_checkins as checkin
    where checkin.couple_id = p_couple_id
      and checkin.week_start = v_week_start
    for update;

  select submission.*
    into v_existing
    from public.weekly_checkin_submissions as submission
    where submission.checkin_id = v_checkin.id
      and submission.user_id = v_user_id;
  if found then
    if v_existing.connection_rating is distinct from p_connection
      or v_existing.went_well is distinct from btrim(p_went_well)
      or v_existing.improve is distinct from btrim(p_improve) then
      raise exception 'Your check-in has already been submitted and cannot be changed.'
        using errcode = 'P0001';
    end if;
    return true;
  end if;

  insert into public.weekly_checkin_submissions (
    checkin_id, couple_id, user_id, connection_rating, went_well, improve
  )
  values (
    v_checkin.id, p_couple_id, v_user_id, p_connection,
    btrim(p_went_well), btrim(p_improve)
  );

  update public.weekly_checkins as checkin
    set submission_count = checkin.submission_count + 1
    where checkin.id = v_checkin.id
    returning checkin.* into v_checkin;

  perform public.record_couple_activity_day(
    p_couple_id, v_user_id, 'weekly_checkin', v_checkin.id
  );

  if v_checkin.submission_count = 2 then
    update public.weekly_checkins as checkin
      set completed_at = now()
      where checkin.id = v_checkin.id
        and checkin.completed_at is null;

    insert into public.weekly_checkin_xp_awards (
      checkin_id, couple_id, user_id, points
    )
    select v_checkin.id, p_couple_id, submission.user_id, 20
    from public.weekly_checkin_submissions as submission
    where submission.checkin_id = v_checkin.id
    on conflict (checkin_id, user_id) do nothing;

    insert into public.messages (
      couple_id, sender_id, message_type, content, client_nonce
    )
    values (
      p_couple_id,
      v_user_id,
      'CHECKIN',
      jsonb_build_object(
        'title', 'A few honest minutes, together',
        'text', 'You both made space for a weekly check-in.',
        'completed', true
      ),
      'weekly-checkin:' || v_checkin.id::text
    )
    on conflict (couple_id, sender_id, client_nonce) do nothing;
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
      union all
      select activity_award.points
      from public.activity_xp_awards as activity_award
      where activity_award.couple_id = p_couple_id
      union all
      select checkin_award.points
      from public.weekly_checkin_xp_awards as checkin_award
      where checkin_award.couple_id = p_couple_id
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

revoke all on function public.get_couple_streak(uuid)
  from public, anon, authenticated;
revoke all on function public.get_weekly_checkin(uuid)
  from public, anon, authenticated;
revoke all on function public.submit_weekly_checkin(uuid, smallint, text, text)
  from public, anon, authenticated;
revoke all on function public.get_couple_dashboard(uuid)
  from public, anon, authenticated;

grant execute on function public.get_couple_streak(uuid) to authenticated;
grant execute on function public.get_weekly_checkin(uuid) to authenticated;
grant execute on function public.submit_weekly_checkin(uuid, smallint, text, text)
  to authenticated;
grant execute on function public.get_couple_dashboard(uuid) to authenticated;

alter table public.couple_activity_days replica identity full;
alter table public.weekly_checkins replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime'
  ) then
    raise exception 'The supabase_realtime publication is required for phase six.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'couple_activity_days'
  ) then
    alter publication supabase_realtime add table public.couple_activity_days;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'activity_xp_awards'
  ) then
    alter publication supabase_realtime add table public.activity_xp_awards;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'weekly_checkins'
  ) then
    alter publication supabase_realtime add table public.weekly_checkins;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'weekly_checkin_xp_awards'
  ) then
    alter publication supabase_realtime add table public.weekly_checkin_xp_awards;
  end if;
end;
$$;
