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
  on conflict on constraint weekly_checkins_couple_week_unique do nothing;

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
  on conflict on constraint weekly_checkins_couple_week_unique do nothing;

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
