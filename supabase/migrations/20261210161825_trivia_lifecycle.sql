create table if not exists public.trivia_rounds (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  message_id uuid not null unique references public.messages (id) on delete cascade,
  asker_id uuid not null references auth.users (id) on delete cascade,
  question text not null check (length(btrim(question)) between 1 and 500),
  category text not null check (
    category in ('Favorites', 'Childhood', 'Dreams', 'Relationship', 'Lifestyle', 'Custom')
  ),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  revealed_at timestamptz,
  constraint trivia_rounds_reveal_requires_answer check (
    revealed_at is null or answered_at is not null
  )
);

create index if not exists trivia_rounds_couple_created_at
  on public.trivia_rounds (couple_id, created_at desc, id desc);

create table if not exists public.trivia_secrets (
  round_id uuid primary key references public.trivia_rounds (id) on delete cascade,
  expected_answer text not null check (length(btrim(expected_answer)) between 1 and 1000)
);

create table if not exists public.trivia_responses (
  round_id uuid primary key references public.trivia_rounds (id) on delete cascade,
  responder_id uuid not null references auth.users (id) on delete cascade,
  response text not null check (length(btrim(response)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.trivia_xp_awards (
  round_id uuid not null references public.trivia_rounds (id) on delete cascade,
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  points integer not null check (points = 10),
  awarded_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

create index if not exists trivia_xp_awards_user_awarded_at
  on public.trivia_xp_awards (user_id, awarded_at desc);

alter table public.trivia_rounds enable row level security;
alter table public.trivia_secrets enable row level security;
alter table public.trivia_responses enable row level security;
alter table public.trivia_xp_awards enable row level security;

revoke all on table
  public.trivia_rounds,
  public.trivia_secrets,
  public.trivia_responses,
  public.trivia_xp_awards
  from public, anon, authenticated;
grant select on table public.trivia_rounds, public.trivia_xp_awards
  to authenticated;

drop policy if exists "Active members can read couple trivia rounds"
  on public.trivia_rounds;
create policy "Active members can read couple trivia rounds"
  on public.trivia_rounds
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = trivia_rounds.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active members can read couple trivia XP"
  on public.trivia_xp_awards;
create policy "Active members can read couple trivia XP"
  on public.trivia_xp_awards
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = trivia_xp_awards.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active members can send their own messages"
  on public.messages;
create policy "Active members can send their own messages"
  on public.messages
  for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and message_type not in ('SYSTEM', 'TRIVIA')
    and exists (
      select 1
      from public.couple_members as member
      where member.couple_id = messages.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

create or replace function public.create_trivia_question(
  p_couple_id uuid,
  p_question text,
  p_category text,
  p_expected_answer text,
  p_client_nonce text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_question text := btrim(p_question);
  v_expected_answer text := btrim(p_expected_answer);
  v_content jsonb;
  v_message_id uuid;
  v_existing_message_type text;
  v_existing_content jsonb;
  v_round_id uuid;
  v_existing_answer text;
begin
  if v_user_id is null then
    raise exception 'Sign in to ask a trivia question.' using errcode = 'P0001';
  end if;

  if v_question is null or length(v_question) not between 1 and 500 then
    raise exception 'Enter a question of 1 to 500 characters.' using errcode = 'P0001';
  end if;
  if v_expected_answer is null
    or length(v_expected_answer) not between 1 and 1000 then
    raise exception 'Enter an answer of 1 to 1000 characters.' using errcode = 'P0001';
  end if;
  if p_category is null or p_category not in (
    'Favorites', 'Childhood', 'Dreams', 'Relationship', 'Lifestyle', 'Custom'
  ) then
    raise exception 'Choose a valid trivia category.' using errcode = 'P0001';
  end if;
  if p_client_nonce is null or length(p_client_nonce) not between 1 and 128 then
    raise exception 'The question could not be safely retried.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = p_couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'This couple is not available to your account.' using errcode = 'P0001';
  end if;

  v_content := jsonb_build_object('question', v_question, 'category', p_category);
  insert into public.messages (
    couple_id, sender_id, message_type, content, client_nonce
  )
  values (p_couple_id, v_user_id, 'TRIVIA', v_content, p_client_nonce)
  on conflict on constraint messages_sender_idempotency_key do nothing
  returning id into v_message_id;

  if v_message_id is null then
    select message.id, message.message_type, message.content
      into v_message_id, v_existing_message_type, v_existing_content
      from public.messages as message
      where message.couple_id = p_couple_id
        and message.sender_id = v_user_id
        and message.client_nonce = p_client_nonce
      for update;

    if v_existing_message_type is distinct from 'TRIVIA'
      or v_existing_content is distinct from v_content then
      raise exception 'The question could not be safely retried.' using errcode = 'P0001';
    end if;

    select trivia_round.id
      into v_round_id
      from public.trivia_rounds as trivia_round
      where trivia_round.message_id = v_message_id;
    if v_round_id is null then
      raise exception 'The question could not be safely retried.' using errcode = 'P0001';
    end if;

    select secret.expected_answer
      into v_existing_answer
      from public.trivia_secrets as secret
      where secret.round_id = v_round_id;
    if v_existing_answer is distinct from v_expected_answer then
      raise exception 'The question could not be safely retried.' using errcode = 'P0001';
    end if;
    return v_round_id;
  end if;

  insert into public.trivia_rounds (
    couple_id, message_id, asker_id, question, category
  )
  values (p_couple_id, v_message_id, v_user_id, v_question, p_category)
  returning id into v_round_id;

  insert into public.trivia_secrets (round_id, expected_answer)
  values (v_round_id, v_expected_answer);

  return v_round_id;
end;
$$;

create or replace function public.submit_trivia_response(
  p_round_id uuid,
  p_response text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_round public.trivia_rounds%rowtype;
  v_existing_response text;
begin
  if v_user_id is null then
    raise exception 'Sign in to answer this question.' using errcode = 'P0001';
  end if;
  if p_response is null or length(btrim(p_response)) not between 1 and 1000 then
    raise exception 'Enter an answer of 1 to 1000 characters.' using errcode = 'P0001';
  end if;

  select trivia_round.*
    into v_round
    from public.trivia_rounds as trivia_round
    where trivia_round.id = p_round_id
    for update;
  if not found or not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = v_round.couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'This question is not available to your account.' using errcode = 'P0001';
  end if;
  if v_round.asker_id = v_user_id then
    raise exception 'You cannot answer your own question.' using errcode = 'P0001';
  end if;

  select response.response
    into v_existing_response
    from public.trivia_responses as response
    where response.round_id = p_round_id;
  if found then
    if v_existing_response is distinct from btrim(p_response) then
      raise exception 'Your answer has already been submitted.' using errcode = 'P0001';
    end if;
    return true;
  end if;
  if v_round.revealed_at is not null then
    raise exception 'This answer has already been revealed.' using errcode = 'P0001';
  end if;

  insert into public.trivia_responses (round_id, responder_id, response)
  values (p_round_id, v_user_id, btrim(p_response));

  update public.trivia_rounds
    set answered_at = now()
    where id = p_round_id;

  return true;
end;
$$;

create or replace function public.reveal_trivia_answer(p_round_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_round public.trivia_rounds%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sign in to reveal this answer.' using errcode = 'P0001';
  end if;

  select trivia_round.*
    into v_round
    from public.trivia_rounds as trivia_round
    where trivia_round.id = p_round_id
    for update;
  if not found or v_round.asker_id <> v_user_id or not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = v_round.couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'Only the asker can reveal this answer.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.trivia_responses as response
    where response.round_id = p_round_id
  ) then
    raise exception 'Wait for your partner to answer first.' using errcode = 'P0001';
  end if;

  if v_round.revealed_at is null then
    update public.trivia_rounds
      set revealed_at = now()
      where id = p_round_id;

    insert into public.trivia_xp_awards (
      round_id, couple_id, user_id, points
    )
    select p_round_id, v_round.couple_id, member.user_id, 10
      from public.couple_members as member
      where member.couple_id = v_round.couple_id
        and member.left_at is null
    on conflict (round_id, user_id) do nothing;
  end if;

  return true;
end;
$$;

create or replace function public.get_trivia_history(
  p_couple_id uuid,
  p_limit integer default 100
)
returns table (
  id uuid,
  message_id uuid,
  couple_id uuid,
  asker_id uuid,
  question text,
  category text,
  created_at timestamptz,
  status text,
  expected_answer text,
  partner_response text,
  xp_awarded integer
)
language sql
security definer
set search_path = ''
as $$
  select
    trivia_round.id,
    trivia_round.message_id,
    trivia_round.couple_id,
    trivia_round.asker_id,
    trivia_round.question,
    trivia_round.category,
    trivia_round.created_at,
    case
      when trivia_round.revealed_at is not null then 'revealed'
      when trivia_round.answered_at is not null then 'answered'
      else 'waiting'
    end,
    case when trivia_round.revealed_at is not null
      then secret.expected_answer
      else null
    end,
    case when trivia_round.revealed_at is not null
      then response.response
      else null
    end,
    coalesce(award.points, 0)
  from public.trivia_rounds as trivia_round
  left join public.trivia_secrets as secret
    on secret.round_id = trivia_round.id
  left join public.trivia_responses as response
    on response.round_id = trivia_round.id
  left join public.trivia_xp_awards as award
    on award.round_id = trivia_round.id
    and award.user_id = (select auth.uid())
  where trivia_round.couple_id = p_couple_id
    and exists (
      select 1
      from public.couple_members as member
      where member.couple_id = trivia_round.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  order by trivia_round.created_at desc, trivia_round.id desc
  limit least(greatest(coalesce(p_limit, 100), 1), 100);
$$;

revoke all on function public.create_trivia_question(uuid, text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.submit_trivia_response(uuid, text)
  from public, anon, authenticated;
revoke all on function public.reveal_trivia_answer(uuid)
  from public, anon, authenticated;
revoke all on function public.get_trivia_history(uuid, integer)
  from public, anon, authenticated;

grant execute on function public.create_trivia_question(uuid, text, text, text, text)
  to authenticated;
grant execute on function public.submit_trivia_response(uuid, text)
  to authenticated;
grant execute on function public.reveal_trivia_answer(uuid)
  to authenticated;
grant execute on function public.get_trivia_history(uuid, integer)
  to authenticated;

alter table public.trivia_rounds replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime'
  ) then
    raise exception 'The supabase_realtime publication is required for trivia.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'trivia_rounds'
  ) then
    alter publication supabase_realtime add table public.trivia_rounds;
  end if;
end;
$$;
