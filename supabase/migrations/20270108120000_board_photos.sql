-- The circuit details on a certificate, filled in from a photo of the board. The app puts its photos here, the function "board" has
-- Claude read them, and what was read is kept until whoever took them has been through it. It can take some minutes, so nobody has
-- to wait with the page open: it is here when they come back, on whichever of their devices that is.

/** Who can use it, and how much. Every photo that is read costs the creator money, so it is for the creator to say. */
create table public.board_reader (
  one boolean primary key default true check (one),
  /** Besides the creator: nobody, the engineers in the creator's own company, or every engineer. Customers never. */
  who text not null default 'company' check (who in ('creator', 'company', 'everyone')),
  /** How many boards each of them can have read in a month. */
  most int not null default 40 check (most between 0 and 10000)
);
insert into public.board_reader default values;
alter table public.board_reader enable row level security;
revoke all on public.board_reader from anon, authenticated;
grant all on public.board_reader to service_role;
grant select, update (who, most) on public.board_reader to authenticated;
create policy "for the creator to say" on public.board_reader for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

create table public.board_reads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  /** Which job and certificate it is for, by the numbers they have in the app. */
  job_id text not null check (job_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  cert_id text not null check (cert_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  /** Which board on it, the size of each photo, which part of it each closer look is, and anything that was said along with them. */
  about jsonb not null default '{}' check (jsonb_typeof(about) = 'object' and length(about::text) <= 8000),
  /** How many pictures there are to be read: the photos, and the closer looks at them. */
  pics int not null check (pics between 1 and 30),
  status text not null default 'sending' check (status in ('sending', 'reading', 'done', 'failed', 'stopped')),
  /** What it goes by where it is read. It is of no use to anybody without the key. Kept until it has been deleted there. */
  session text,
  /** What was read. */
  found jsonb,
  /** Why it could not be, in words for whoever took the photo. */
  why text,
  /** What it cost, in US cents. */
  cents int not null default 0,
  made_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  /** Put on the certificate, or put aside: it is not offered again. */
  taken_at timestamptz
);
create index board_reads_of on public.board_reads (owner_id, made_at desc);
create index board_reads_left on public.board_reads (ended_at) where session is not null;

alter table public.board_reads enable row level security;
revoke all on public.board_reads from anon, authenticated;
grant all on public.board_reads to service_role;
grant select (id, owner_id, job_id, cert_id, about, pics, status, found, why, cents, made_at, started_at, ended_at, taken_at) on public.board_reads to authenticated;
create policy "your own" on public.board_reads for select to authenticated using (owner_id = (select auth.uid()) and (select private.my_firm()) is not null);

/** How many more somebody can have read this month. Nothing: it is not for them. */
create function private.boards_left(person uuid) returns int language sql stable security definer set search_path = '' as $$
  select case
    when p.role = 'creator' then 1000000
    when p.role <> 'engineer' or not private.has_place(p.id) or r.who = 'creator' then null
    when r.who = 'company' and not exists (select 1 from public.profiles c where c.role = 'creator' and c.firm_id = p.firm_id) then null
    else greatest(0, r.most - (select count(*)::int from public.board_reads b
      where b.owner_id = p.id and b.made_at >= date_trunc('month', now()) and (b.status in ('reading', 'done') or b.cents > 0)))
  end
  from public.profiles p cross join public.board_reader r where p.id = person and p.status = 'active'
$$;
/** The same, for the function to ask. */
create function public.boards_left(person uuid) returns int language sql stable security definer set search_path = '' as $$ select private.boards_left(person) $$;
revoke all on function private.boards_left(uuid), public.boards_left(uuid) from public, anon, authenticated;
grant execute on function public.boards_left(uuid) to service_role;

/** The start of one: somewhere to put the pictures. They are read once they are all there. */
create function public.begin_board_read(job text, cert text, about jsonb, pics int) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  left_now int := private.boards_left(auth.uid());
  made uuid;
begin
  if left_now is null then raise exception 'Reading a board from a photo has not been switched on for you.'; end if;
  if left_now = 0 then raise exception 'You have had as many boards read as you can this month.'; end if;
  insert into public.board_reads (owner_id, job_id, cert_id, about, pics) values (auth.uid(), job, cert, about, pics) returning id into made;
  -- what was read is on the certificate by now, or was not wanted
  update public.board_reads b set found = null where b.owner_id = auth.uid() and b.taken_at < now() - interval '30 days' and b.found is not null;
  return made;
end $$;

/** They have been through it. */
create function public.put_away_board_read(read uuid) returns void language sql security definer set search_path = '' as $$
  update public.board_reads set taken_at = now() where id = read and owner_id = auth.uid() and taken_at is null and status in ('done', 'failed', 'stopped')
$$;

/** What has been read this month and what it came to, person by person. Nothing at all for anybody but the creator. */
create function public.boards_this_month() returns table (name text, firm text, boards int, cents int) language sql stable security definer set search_path = '' as $$
  select p.name, coalesce(f.name, ''), count(*)::int, sum(b.cents)::int
  from public.board_reads b join public.profiles p on p.id = b.owner_id left join public.firms f on f.id = p.firm_id
  where private.is_creator() and b.made_at >= date_trunc('month', now()) and (b.status in ('reading', 'done') or b.cents > 0)
  group by p.id, p.name, f.name order by 4 desc, 3 desc
$$;
revoke all on function public.begin_board_read(text, text, jsonb, int), public.put_away_board_read(uuid), public.boards_this_month() from public, anon;
grant execute on function public.begin_board_read(text, text, jsonb, int), public.put_away_board_read(uuid), public.boards_this_month() to authenticated, service_role;

-- ───────────────────────── files, as before with these as well ─────────────────────────

--   boards/<read>/<number>        photos on their way to be read. They are deleted as soon as they have been sent
create or replace function private.file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  part text[] := string_to_array(path, '/');
begin
  -- my_email() is nothing for somebody who has been removed
  if array_length(part, 1) <> 3 or part[2] !~ '^[0-9a-f-]{36}$' or private.my_email() is null then return false; end if;
  if private.is_creator() then return true; end if;
  if part[1] = 'jobs' then
    return part[2]::uuid = private.my_firm() and (not writing or private.may_work());
  elsif part[1] = 'copies' then
    return exists (select 1 from public.copies c where c.id = part[2]::uuid
      and ((c.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and c.customer_email = private.my_email() and private.may_look() and private.job_there(c.firm_id, c.job_id))));
  elsif part[1] = 'requests' then
    return exists (select 1 from public.requests r where r.id = part[2]::uuid
      and ((r.customer_id = auth.uid() and (not writing or r.status in ('draft', 'sent', 'visit'))) or (not writing and r.firm_id = private.my_firm() and r.status <> 'draft')));
  elsif part[1] = 'handed' then
    return exists (select 1 from public.handed h where h.id = part[2]::uuid and h.from_firm = private.my_firm() and (not writing or private.may_work()))
      or (not writing and private.handed_to_me(path));
  elsif part[1] = 'papers' then
    return exists (select 1 from public.papers x where x.id = part[2]::uuid
      and ((x.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and x.ready and x.customer_email = private.my_email() and private.job_there(x.firm_id, x.job_id))));
  elsif part[1] = 'shown' then
    return exists (select 1 from public.shown s where s.id = part[2]::uuid and s.from_firm = private.my_firm() and (not writing or private.may_work()))
      or (not writing and private.shown_to_me(part[2]::uuid));
  elsif part[1] = 'boards' then
    return exists (select 1 from public.board_reads b where b.id = part[2]::uuid and b.owner_id = auth.uid() and (not writing or b.status = 'sending'));
  elsif part[1] = 'feedback' then
    return exists (select 1 from public.feedback x where x.id = part[2]::uuid and x.user_id = auth.uid());
  end if;
  return false;
end $$;
