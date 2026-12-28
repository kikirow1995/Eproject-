-- A note, or a job explained step by step, shown to another engineer. What goes to them is a drawing to look at with that one
-- thing on it, made by whoever shares it, with no prices, client, certificates or other notes in it: they see where it is, and
-- can go and stand there. The creator has every note and every explained job without being sent any of them.
-- And a customer can explain what they would like in the same way, and send it with what they ask for.

create table public.shown (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('note', 'steps')),
  from_firm uuid not null references public.firms (id) on delete cascade,
  job_id text not null,
  /** The number of the note, or of the explained job, on the job it is from. */
  item_id text not null check (item_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  to_email text not null check (to_email = lower(to_email) and length(to_email) between 3 and 254),
  to_name text not null default '' check (length(to_name) <= 200),
  -- who it is from is looked up, not taken from what was sent
  by_id uuid references public.profiles (id) on delete set null,
  by_name text not null default '',
  by_firm text not null default '',
  by_email text not null default '',
  job_name text not null default '' check (length(job_name) <= 300),
  title text not null default '' check (length(title) <= 1000),
  place text not null default '' check (length(place) <= 300),
  data jsonb not null,
  /** Set once its pictures are there as well. */
  ready boolean not null default false,
  sent_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (from_firm, job_id, item_id, to_email),
  constraint only_the_drawing check (not (data ?| array['quote', 'quotes', 'client', 'certificates', 'extras', 'booked']))
);
create index shown_to on public.shown (to_email, sent_at desc);

/** Who sent it is looked up. Sent again with something new in it, it is new to whoever it is for. */
create function private.shown_by() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.data is distinct from old.data then
    select p.id, p.name, coalesce(f.name, ''), p.email into new.by_id, new.by_name, new.by_firm, new.by_email
    from public.profiles p left join public.firms f on f.id = p.firm_id where p.id = auth.uid();
    new.sent_at := now();
    new.seen_at := null;
  end if;
  return new;
end $$;
create trigger shown_by before insert or update on public.shown for each row execute function private.shown_by();

alter table public.shown enable row level security;
revoke all on public.shown from anon, authenticated;
grant all on public.shown to service_role;
grant select, delete on public.shown to authenticated;
grant insert (kind, from_firm, job_id, item_id, to_email, to_name, job_name, title, place, data), update (to_name, job_name, title, place, data, ready) on public.shown to authenticated;
create policy "see what you shared, or was shared with you" on public.shown for select to authenticated
  using (from_firm = (select private.my_firm()) or (select private.is_creator()) or (ready and to_email = (select private.my_email()) and (select private.my_firm()) is not null));
create policy "share it" on public.shown for insert to authenticated
  with check (((from_firm = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
    and exists (select 1 from public.jobs j where j.firm_id = shown.from_firm and j.id = shown.job_id and j.deleted_at is null));
create policy "bring it up to date" on public.shown for update to authenticated
  using ((from_firm = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
  with check ((from_firm = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()));
create policy "stop sharing it" on public.shown for delete to authenticated using (from_firm = (select private.my_firm()) or (select private.is_creator()));

/** Something shared with whoever is asking. */
create function private.shown_to_me(item uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shown s where s.id = item and s.ready and s.to_email = private.my_email() and private.my_firm() is not null)
$$;
grant execute on function private.shown_to_me(uuid) to authenticated;

create function public.see_shown(item uuid) returns void language sql security definer set search_path = '' as $$
  update public.shown set seen_at = now() where id = item and seen_at is null and private.shown_to_me(item)
$$;
/** Taken off the list of whoever it was shared with. It can be shared with them again. */
create function public.drop_shown(item uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.shown where id = item and private.shown_to_me(item)
$$;

-- ───────────────────────── everything, for the creator ─────────────────────────

/** Up to when the creator has looked at everybody's notes. */
alter table public.profiles add column notes_seen timestamptz;

/** An array inside a job, or an empty one: a job is whatever was sent. */
create function private.list_in(data jsonb, name text) returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(data -> name) = 'array' then data -> name else '[]' end
$$;

/**
 * Every note and every explained job, in every company's jobs, the newest first. Nothing at all for anybody but the creator.
 * `of_mine`: on a job of the creator's own company. The words of the steps go with them, so that they can be looked for.
 */
create function public.every_note(most int default 500) returns table (kind text, firm_id uuid, firm text, of_mine boolean, job_id text, job text, item jsonb, made text)
language sql stable security definer set search_path = '' as $$
  with all_of as (
    select 'note' as kind, j.firm_id, j.id as job_id, coalesce(j.data ->> 'name', '') as job, n as item, coalesce(n ->> 'created', '') as made
    from public.jobs j cross join lateral jsonb_array_elements(private.list_in(j.data, 'notebook')) n
    where private.is_creator() and j.deleted_at is null and jsonb_typeof(n) = 'object' and btrim(coalesce(n ->> 'text', '')) <> ''
    union all
    select 'steps', j.firm_id, j.id, coalesce(j.data ->> 'name', ''),
      jsonb_build_object('id', e -> 'id', 'name', e -> 'name', 'by', e -> 'by', 'created', e -> 'created', 'updated', e -> 'updated', 'ask', e -> 'ask',
        'steps', (select coalesce(jsonb_agg(jsonb_build_object('name', s -> 'name', 'words', s -> 'words', 'done', s -> 'done')), '[]') from jsonb_array_elements(private.list_in(e, 'steps')) s)),
      coalesce(e ->> 'created', '')
    from public.jobs j cross join lateral jsonb_array_elements(private.list_in(j.data, 'explains')) e
    where private.is_creator() and j.deleted_at is null and jsonb_typeof(e) = 'object' and private.list_in(e, 'steps') <> '[]'
  )
  select a.kind, a.firm_id, f.name, a.firm_id = private.my_firm(), a.job_id, a.job, a.item, a.made
  from all_of a join public.firms f on f.id = a.firm_id order by a.made desc limit greatest(1, least(most, 2000))
$$;

/** How many of them were written by somebody else since the creator last looked. The first time, only the last fortnight’s can be new. */
create function public.new_notes(mine text default '') returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.every_note(2000) n, public.profiles p
  where p.id = auth.uid() and n.made > to_char(coalesce(p.notes_seen, now() - interval '14 days') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    -- one that came with a customer's request was seen with that
    and n.item ->> 'ask' is null and (not n.of_mine or btrim(coalesce(n.item ->> 'by', '')) not in ('', btrim(mine)))
$$;
create function public.seen_notes() returns void language sql security definer set search_path = '' as $$
  update public.profiles set notes_seen = now() where id = auth.uid() and private.is_creator()
$$;
revoke all on function public.see_shown(uuid), public.drop_shown(uuid), public.every_note(int), public.new_notes(text), public.seen_notes() from public, anon;
grant execute on function public.see_shown(uuid), public.drop_shown(uuid), public.every_note(int), public.new_notes(text), public.seen_notes() to authenticated, service_role;

-- ───────────────────────── explained by a customer ─────────────────────────

alter table public.requests add column explain jsonb
  check (explain is null or (jsonb_typeof(explain) = 'object' and jsonb_typeof(explain -> 'steps') = 'array' and jsonb_array_length(explain -> 'steps') between 1 and 60 and length(explain::text) <= 300000));
grant insert (explain), update (explain) on public.requests to authenticated;

create or replace function private.request_changed() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (new.title, new.details, new.place, new.done_by, new.done_on, new.files, new.wants, new.days, new.priority, new.explain) is distinct from (old.title, old.details, old.place, old.done_by, old.done_on, old.files, old.wants, old.days, old.priority, old.explain) then
    new.changed_at := now();
  end if;
  -- other days have been given in place of the ones on offer: it is for the electrician to say again
  if new.days is distinct from old.days and old.offers <> '[]' then new.offers := '[]'; new.answer := ''; end if;
  -- put on a job of their own, it is about that one from then on
  if new.job_id is distinct from old.job_id then new.job_firm := null; end if;
  return new;
end $$;

-- ───────────────────────── pictures, people and addresses, as before with this as well ─────────────────────────

--   shown/<shared>/<picture>      the ones that go with a note or an explained job shared with another engineer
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
  elsif part[1] = 'feedback' then
    return exists (select 1 from public.feedback x where x.id = part[2]::uuid and x.user_id = auth.uid());
  end if;
  return false;
end $$;

create or replace function public.address_moved(was text, now_is text) returns void language sql security definer set search_path = '' as $$
  update public.profiles set email = lower(now_is) where email = lower(was);
  update public.copies c set customer_email = lower(now_is) where c.customer_email = lower(was)
    and not exists (select 1 from public.copies x where x.firm_id = c.firm_id and x.job_id = c.job_id and x.customer_email = lower(now_is));
  update public.papers c set customer_email = lower(now_is) where c.customer_email = lower(was)
    and not exists (select 1 from public.papers x where x.firm_id = c.firm_id and x.job_id = c.job_id and x.paper_id = c.paper_id and x.kind = c.kind and x.customer_email = lower(now_is));
  update public.packages c set customer_email = lower(now_is) where c.customer_email = lower(was) and c.status <> 'ended'
    and not exists (select 1 from public.packages x where x.customer_email = lower(now_is) and x.status <> 'ended');
  update public.handed c set to_email = lower(now_is) where c.to_email = lower(was) and c.status = 'waiting'
    and not exists (select 1 from public.handed x where x.from_firm = c.from_firm and x.job_id = c.job_id and x.to_email = lower(now_is) and x.status = 'waiting');
  update public.shown c set to_email = lower(now_is) where c.to_email = lower(was)
    and not exists (select 1 from public.shown x where x.from_firm = c.from_firm and x.job_id = c.job_id and x.item_id = c.item_id and x.to_email = lower(now_is));
$$;

create or replace function public.contacts() returns table (email text, name text, company text, kind text, joined boolean, can_see boolean, free boolean, id uuid, ours boolean, phone text)
language sql stable security definer set search_path = '' as $$
  with me as (select private.my_firm() as firm, private.is_creator() as boss, private.my_email() as email),
  found as (
    select p.email, p.name, coalesce(f.name, '') as company, case when p.role = 'customer' then 'customer' else 'engineer' end as kind, p.role <> 'customer' and p.firm_id = me.firm as ours, 1 as rank
    from me, public.profiles p left join public.firms f on f.id = p.firm_id
    where p.status = 'active' and p.role <> 'employee' and (me.boss or p.firm_id = me.firm)
    union all
    select c.customer_email, c.to_name, '', 'customer', false, 2 from me, public.copies c where me.boss or c.firm_id = me.firm
    union all
    select x.customer_email, '', '', 'customer', false, 2 from me, public.papers x where me.boss or x.firm_id = me.firm
    union all
    select i.email, '', '', 'customer', false, 2 from me, public.invites i join public.profiles q on q.id = i.invited_by where i.role = 'customer' and q.firm_id = me.firm
    union all
    select p.email, '', '', 'customer', false, 2 from me, public.requests r join public.profiles p on p.id = r.customer_id where r.firm_id = me.firm and r.status <> 'draft'
    union all
    select h.to_email, h.to_name, '', 'engineer', false, 3 from me, public.handed h where h.from_firm = me.firm
    union all
    select h.by_email, h.by_name, h.by_firm, 'engineer', false, 3 from me, public.handed h where h.ready and h.to_email = me.email and me.firm is not null
    union all
    select s.to_email, s.to_name, '', 'engineer', false, 3 from me, public.shown s where s.from_firm = me.firm
    union all
    select s.by_email, s.by_name, s.by_firm, 'engineer', false, 3 from me, public.shown s where s.ready and s.to_email = me.email and me.firm is not null and s.by_email <> ''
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
    case when me.boss then p.id end, o.ours,
    case when me.boss or o.ours or exists (select 1 from public.requests r where r.customer_id = p.id and r.firm_id = me.firm and r.status <> 'draft') then coalesce(p.phone, '') else '' end
  from me, one o
  left join public.profiles p on p.email = o.email and (o.rank <= 2 or private.is_creator()) and (p.role = 'customer') = (o.kind = 'customer') and p.role <> 'employee'
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on m.customer_id = p.id
  where p.status is distinct from 'removed'
  order by o.email
$$;
