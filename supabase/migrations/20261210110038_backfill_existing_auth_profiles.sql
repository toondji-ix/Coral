insert into public.users (id, email, name, avatar_url)
select
  id,
  email,
  coalesce(
    nullif(raw_user_meta_data ->> 'name', ''),
    nullif(raw_user_meta_data ->> 'full_name', ''),
    ''
  ),
  raw_user_meta_data ->> 'avatar_url'
from auth.users
where email is not null
on conflict (id) do update
  set email = excluded.email;
