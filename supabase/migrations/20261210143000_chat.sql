create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  message_type text not null check (
    message_type in (
      'TEXT',
      'TRIVIA',
      'GOAL',
      'APPRECIATION',
      'MEMORY',
      'CHECKIN',
      'STREAK',
      'SYSTEM'
    )
  ),
  content jsonb not null check (
    jsonb_typeof(content) = 'object'
    and pg_column_size(content) <= 16384
  ),
  client_nonce text not null check (
    length(client_nonce) between 1 and 128
  ),
  created_at timestamptz not null default now(),
  constraint messages_trivia_public_payload check (
    message_type <> 'TRIVIA'
    or (
      content ? 'question'
      and jsonb_typeof(content -> 'question') = 'string'
      and content - array['question', 'category', 'difficulty', 'status'] = '{}'::jsonb
    )
  ),
  constraint messages_sender_idempotency_key
    unique (couple_id, sender_id, client_nonce)
);

create index if not exists messages_couple_created_at
  on public.messages (couple_id, created_at desc, id desc);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reaction text not null check (reaction in ('heart')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists message_reactions_couple
  on public.message_reactions (couple_id, message_id);

create table if not exists public.message_reads (
  message_id uuid not null references public.messages (id) on delete cascade,
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists message_reads_couple
  on public.message_reads (couple_id, message_id);

alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.message_reads enable row level security;

revoke all on table public.messages, public.message_reactions, public.message_reads
  from anon, authenticated;
grant select, insert on table public.messages to authenticated;
grant select on table public.message_reactions, public.message_reads to authenticated;

drop policy if exists "Active couple members can read messages"
  on public.messages;
create policy "Active couple members can read messages"
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = messages.couple_id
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
    and message_type <> 'SYSTEM'
    and (
      message_type <> 'TRIVIA'
      or (
        not (content ? 'answer')
        and not (content ? 'expected_answer')
      )
    )
    and exists (
      select 1
      from public.couple_members as member
      where member.couple_id = messages.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active couple members can read message reactions"
  on public.message_reactions;
create policy "Active couple members can read message reactions"
  on public.message_reactions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = message_reactions.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

drop policy if exists "Active couple members can read message receipts"
  on public.message_reads;
create policy "Active couple members can read message receipts"
  on public.message_reads
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.couple_members as member
      where member.couple_id = message_reads.couple_id
        and member.user_id = (select auth.uid())
        and member.left_at is null
    )
  );

create or replace function public.set_message_reaction(
  p_message_id uuid,
  p_reaction text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_couple_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to react to a message.' using errcode = 'P0001';
  end if;

  if p_reaction is not null and p_reaction <> 'heart' then
    raise exception 'This reaction is not supported.' using errcode = 'P0001';
  end if;

  select message.couple_id
    into v_couple_id
    from public.messages as message
    where message.id = p_message_id
    for update;

  if v_couple_id is null or not exists (
    select 1
    from public.couple_members as member
    where member.couple_id = v_couple_id
      and member.user_id = v_user_id
      and member.left_at is null
  ) then
    raise exception 'This message is not available in your couple.' using errcode = 'P0001';
  end if;

  if p_reaction is null then
    delete from public.message_reactions as reaction
      where reaction.message_id = p_message_id
        and reaction.user_id = v_user_id;
    return false;
  end if;

  insert into public.message_reactions (
    message_id,
    couple_id,
    user_id,
    reaction
  )
  values (p_message_id, v_couple_id, v_user_id, p_reaction)
  on conflict (message_id, user_id) do update
    set reaction = excluded.reaction;

  return true;
end;
$$;

create or replace function public.mark_chat_messages_read(
  p_couple_id uuid,
  p_message_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_inserted integer;
begin
  if v_user_id is null then
    raise exception 'Sign in to update message receipts.' using errcode = 'P0001';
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

  insert into public.message_reads (message_id, couple_id, user_id)
    select message.id, p_couple_id, v_user_id
    from public.messages as message
    where message.couple_id = p_couple_id
      and message.id = any(coalesce(p_message_ids, array[]::uuid[]))
      and message.sender_id <> v_user_id
    on conflict (message_id, user_id) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.set_message_reaction(uuid, text)
  from public, anon, authenticated;
revoke all on function public.mark_chat_messages_read(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.set_message_reaction(uuid, text)
  to authenticated;
grant execute on function public.mark_chat_messages_read(uuid, uuid[])
  to authenticated;

alter table public.messages replica identity full;
alter table public.message_reactions replica identity full;
alter table public.message_reads replica identity full;

drop policy if exists "Couple members can receive chat broadcasts"
  on realtime.messages;
create policy "Couple members can receive chat broadcasts"
  on realtime.messages
  for select
  to authenticated
  using (
    extension = 'broadcast'
    and exists (
      select 1
      from public.couple_members as member
      where member.user_id = (select auth.uid())
        and member.left_at is null
        and realtime.topic() = 'bond:couple-chat:' || member.couple_id::text
    )
  );

drop policy if exists "Couple members can send chat broadcasts"
  on realtime.messages;
create policy "Couple members can send chat broadcasts"
  on realtime.messages
  for insert
  to authenticated
  with check (
    extension = 'broadcast'
    and exists (
      select 1
      from public.couple_members as member
      where member.user_id = (select auth.uid())
        and member.left_at is null
        and realtime.topic() = 'bond:couple-chat:' || member.couple_id::text
    )
  );

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime'
  ) then
    raise exception 'The supabase_realtime publication is required for chat.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_reads'
  ) then
    alter publication supabase_realtime add table public.message_reads;
  end if;
end;
$$;
