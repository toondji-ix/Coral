create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default '',
  avatar_url text,
  love_language text,
  secondary_love_language text,
  relationship_status text not null default 'dating',
  created_at timestamptz not null default now(),
  constraint users_love_language_check check (
    love_language is null or love_language in (
      'Quality Time',
      'Acts of Service',
      'Words of Affirmation',
      'Receiving Gifts'
    )
  ),
  constraint users_secondary_love_language_check check (
    secondary_love_language is null or secondary_love_language in (
      'Quality Time',
      'Acts of Service',
      'Words of Affirmation',
      'Receiving Gifts'
    )
  ),
  constraint users_love_languages_distinct check (
    love_language is null
    or secondary_love_language is null
    or love_language <> secondary_love_language
  )
);

create unique index if not exists users_email_case_insensitive_key
  on public.users (lower(email));

alter table public.users enable row level security;

revoke all on table public.users from anon, authenticated;
grant select, insert, update on table public.users to authenticated;

create policy "Users can read their own profile"
  on public.users
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can create their own profile"
  on public.users
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.users
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      ''
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
