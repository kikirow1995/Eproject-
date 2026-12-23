-- Links that the creator hands to somebody themselves, by text or WhatsApp or on the day: to join, or to
-- choose a new password. The link says nothing about whose it is, and only the server can read this table.
-- What is kept is a fingerprint of the code in the link, so nobody who saw this table could use one.
create table public.links (
  code_hash text primary key,
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('join', 'password')),
  made_by uuid references public.profiles (id) on delete set null,
  made_at timestamptz not null default now(),
  until timestamptz not null,
  used_at timestamptz
);
alter table public.links enable row level security;
revoke all on public.links from anon, authenticated;
grant all on public.links to service_role;
