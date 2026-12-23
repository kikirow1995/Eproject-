-- Choosing who to send a job to from a list, and sending one to an engineer in another company.

-- Who each job is for, kept beside it so that a list of clients does not mean opening every job.
alter table public.jobs
  add column client_name text generated always as (left(btrim(coalesce(data #>> '{client,name}', '')), 200)) stored,
  add column client_email text generated always as (left(lower(btrim(coalesce(data #>> '{client,email}', ''))), 254)) stored;

/**
 * A job sent to an engineer in another company, for them to carry on with as their own. It is a copy, with the
 * prices left out, and waits until they add it to their jobs or turn it down: nobody can put one there for them.
 */
create table public.handed (
  id uuid primary key default gen_random_uuid(),
  from_firm uuid not null references public.firms (id) on delete cascade,
  job_id text not null,
  to_email text not null check (to_email = lower(to_email) and length(to_email) between 3 and 254),
  to_name text not null default '' check (length(to_name) <= 200),
  name text not null default '' check (length(name) <= 300),
  -- who it is from is looked up, not taken from what was sent
  by_id uuid references public.profiles (id) on delete set null,
  by_name text not null default '',
  by_firm text not null default '',
  by_email text not null default '',
  data jsonb,
  /** Set once its photos are there as well. */
  ready boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'taken', 'declined')),
  sent_at timestamptz not null default now(),
  answered_at timestamptz,
  constraint no_prices check (data is null or not (data ? 'quote'))
);
create unique index handed_open on public.handed (from_firm, job_id, to_email) where status = 'waiting';
create index handed_to on public.handed (to_email, status);

create function private.handed_new() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() and (select count(*) from public.handed where from_firm = new.from_firm and status = 'waiting') >= 100 then
    raise exception 'There are a lot of jobs you have sent still waiting for an answer. Take some of them back first.';
  end if;
  select p.id, p.name, coalesce(f.name, ''), p.email into new.by_id, new.by_name, new.by_firm, new.by_email
  from public.profiles p left join public.firms f on f.id = p.firm_id where p.id = auth.uid();
  return new;
end $$;
create trigger handed_new before insert on public.handed for each row execute function private.handed_new();

alter table public.handed enable row level security;
revoke all on public.handed from anon, authenticated;
grant all on public.handed to service_role;
grant select, delete on public.handed to authenticated;
grant insert (from_firm, job_id, to_email, to_name, name, data), update (ready) on public.handed to authenticated;
create policy "see what you sent, or were sent" on public.handed for select to authenticated
  using (from_firm = (select private.my_firm()) or (select private.is_creator()) or (ready and to_email = (select private.my_email()) and (select private.my_firm()) is not null));
create policy "send a job" on public.handed for insert to authenticated
  with check (((from_firm = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
    and exists (select 1 from public.jobs j where j.firm_id = handed.from_firm and j.id = handed.job_id and j.deleted_at is null));
create policy "say that it is all there" on public.handed for update to authenticated
  using (from_firm = (select private.my_firm()) or (select private.is_creator())) with check (from_firm = (select private.my_firm()) or (select private.is_creator()));
create policy "take it back" on public.handed for delete to authenticated using (from_firm = (select private.my_firm()) or (select private.is_creator()));

/** The answer of whoever it was sent to. The copy itself is not kept once there is one. */
create function public.answer_handed(sent uuid, take boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if take and not private.may_work() then raise exception 'Start your membership first, then you can add it to your jobs.'; end if;
  update public.handed set status = case when take then 'taken' else 'declined' end, answered_at = now(), data = null
  where id = sent and to_email = private.my_email() and private.my_firm() is not null and ready and status = 'waiting';
  if not found then raise exception 'That has been answered already, or taken back.'; end if;
end $$;

/**
 * The people that whoever is asking can send a job to. For the creator, everybody. For an engineer, the others in
 * their company, the customers and clients of their own jobs, and engineers they have sent something to or been sent
 * something by: never another company's people. What is said of somebody who is only written on a job, or whose
 * address was only typed, says nothing about whether they have an account.
 */
create function public.contacts() returns table (email text, name text, company text, kind text, joined boolean, can_see boolean, free boolean, id uuid, ours boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select private.my_firm() as firm, private.is_creator() as boss, private.my_email() as email),
  found as (
    select p.email, p.name, coalesce(f.name, '') as company, case when p.role = 'customer' then 'customer' else 'engineer' end as kind, p.role <> 'customer' and p.firm_id = me.firm as ours, 1 as rank
    from me, public.profiles p left join public.firms f on f.id = p.firm_id
    where p.status = 'active' and (me.boss or p.firm_id = me.firm)
    union all
    select c.customer_email, '', '', 'customer', false, 2 from me, public.copies c where me.boss or c.firm_id = me.firm
    union all
    select i.email, '', '', 'customer', false, 2 from me, public.invites i join public.profiles q on q.id = i.invited_by where i.role = 'customer' and q.firm_id = me.firm
    union all
    select h.to_email, h.to_name, '', 'engineer', false, 3 from me, public.handed h where h.from_firm = me.firm
    union all
    select h.by_email, h.by_name, h.by_firm, 'engineer', false, 3 from me, public.handed h where h.ready and h.to_email = me.email and me.firm is not null
    union all
    select j.client_email, j.client_name, '', 'customer', false, 4 from me, public.jobs j where j.firm_id = me.firm and j.deleted_at is null and j.client_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  one as (
    select f.email, min(f.rank) as rank, (array_agg(f.kind order by f.rank))[1] as kind, bool_or(f.ours) as ours,
      coalesce((array_agg(f.name order by f.rank) filter (where f.name <> ''))[1], '') as name,
      coalesce((array_agg(f.company order by f.rank) filter (where f.company <> ''))[1], '') as company
    from found f, me where f.email <> me.email group by f.email
  )
  select o.email, coalesce(nullif(p.name, ''), o.name), o.company, o.kind,
    case when o.rank <= 2 or me.boss then p.agreed_at is not null end,
    case when o.kind = 'customer' and (o.rank <= 2 or me.boss) then coalesce(p.free or private.paid(coalesce(m.status, 'none')), false) end,
    case when o.kind = 'customer' and (o.rank <= 2 or me.boss) then coalesce(p.free, false) when me.boss then coalesce(f.free, false) end,
    case when me.boss then p.id end, o.ours
  from me, one o
  left join public.profiles p on p.email = o.email and (o.rank <= 2 or private.is_creator()) and (p.role = 'customer') = (o.kind = 'customer')
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on m.customer_id = p.id
  where p.status is distinct from 'removed'
  order by o.email
$$;
revoke all on function public.contacts(), public.answer_handed(uuid, boolean) from public, anon;
grant execute on function public.contacts(), public.answer_handed(uuid, boolean) to authenticated, service_role;

--   handed/<sent>/<picture>      the ones in a job sent to another engineer, until they have answered

/** A job sent to the person asking, whatever they have said to it. */
create function private.handed_to_me(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.handed h where h.id::text = split_part(path, '/', 2) and split_part(path, '/', 1) = 'handed' and h.ready and h.to_email = private.my_email() and private.my_firm() is not null)
$$;
grant execute on function private.handed_to_me(text) to authenticated;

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
      and ((c.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and c.customer_email = private.my_email() and private.may_look())));
  elsif part[1] = 'requests' then
    return exists (select 1 from public.requests r where r.id = part[2]::uuid
      and ((r.customer_id = auth.uid() and (not writing or r.status = 'draft')) or (not writing and r.firm_id = private.my_firm() and r.status <> 'draft')));
  elsif part[1] = 'handed' then
    return exists (select 1 from public.handed h where h.id = part[2]::uuid and h.from_firm = private.my_firm() and (not writing or private.may_work()))
      or (not writing and private.handed_to_me(path));
  end if;
  return false;
end $$;
-- once they have it, or do not want it, its photos are cleared away by whoever it was sent to
create policy "clear away what you were sent" on storage.objects for delete to authenticated using (bucket_id = 'files' and private.handed_to_me(name));
