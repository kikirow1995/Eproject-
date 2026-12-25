-- What a customer can ask of their electrician. Until now it was only for work done by somebody else to be put on
-- their build. They can ask for new work as well, say that something has gone wrong, or ask for a test, with nothing
-- to pay for asking. And a few things to do with customers put right along the way.

-- ───────────────────────── asking for something ─────────────────────────

alter table public.requests
  /** Work by somebody else to be put on their build (which has a fee), new work, something wrong, or a test. */
  add column kind text not null default 'add' check (kind in ('add', 'work', 'fault', 'test')),
  /** The day somebody is coming. */
  add column day date,
  add column done_at timestamptz,
  -- there need not be a job yet
  alter column job_id drop not null,
  drop constraint certified_or_checked,
  -- somebody else's work is taken on only with a certificate for it, or once an electrician has been to check it
  add constraint certified_or_checked check (kind <> 'add' or status <> 'accepted' or jsonb_array_length(files) > 0 or visited_on is not null);

/** Whether a job is still there. Once it has been deleted what was sent of it is out of a customer's sight, and it is back if the job is. */
create function private.job_there(firm uuid, job text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.jobs j where j.firm_id = firm and j.id = job and j.deleted_at is null)
$$;
grant execute on function private.job_there(uuid, text) to authenticated, service_role;

/**
 * The electricians a customer has had something from, or was asked to join by: the name of the company and how to
 * reach it. Only what is printed on their certificates and quotes.
 */
create function public.my_electricians() returns table (id uuid, name text, phone text, email text, website text) language sql stable security definer set search_path = '' as $$
  with me as (select private.my_email() as email),
  theirs as (
    select c.firm_id, c.shared_at as at from me, public.copies c where c.customer_email = me.email and private.job_there(c.firm_id, c.job_id)
    union all
    select x.firm_id, x.sent_at from me, public.papers x where x.ready and x.customer_email = me.email and private.job_there(x.firm_id, x.job_id)
    union all
    select p.firm_id, i.created_at from me, public.invites i join public.profiles p on p.id = i.invited_by where i.role = 'customer' and i.email = me.email and p.firm_id is not null
  )
  select f.id, coalesce(nullif(btrim(f.company ->> 'name'), ''), f.name), coalesce(f.company ->> 'phone', ''), coalesce(f.company ->> 'email', ''), coalesce(f.company ->> 'website', '')
  from (select firm_id, max(at) as at from theirs group by firm_id) t join public.firms f on f.id = t.firm_id
  order by t.at desc
$$;

/** A request says only what the customer typed: whose job it is about, and the fee, are looked up. */
create or replace function private.request_new() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.copies;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer' and p.status = 'active') then raise exception 'Only a customer can ask for that.'; end if;
  if (select count(*) from public.requests r where r.customer_id = auth.uid() and r.created_at > now() - interval '1 day') >= 30 then
    raise exception 'That is a lot in one day. Please ring them instead.';
  end if;
  if new.copy_id is not null or new.kind = 'add' then
    select * into c from public.copies where id = new.copy_id and customer_email = private.my_email();
    if c.id is null then raise exception 'That build is not shared with you.'; end if;
    new.firm_id := c.firm_id;
    new.job_id := c.job_id;
    new.job_name := c.name;
  else
    if not exists (select 1 from public.my_electricians() e where e.id = new.firm_id) then raise exception 'Choose which electrician to ask.'; end if;
    new.job_id := null;
    new.job_name := '';
  end if;
  new.customer_id := auth.uid();
  new.fee_pence := case when new.kind = 'add' then (select request from public.prices) else 0 end;
  new.status := 'draft';
  new.paid_at := null;
  return new;
end $$;

grant insert (kind, firm_id) on public.requests to authenticated;
-- asking for work needs no membership: the electrician wants to hear about it either way
drop policy "ask for something" on public.requests;
create policy "ask for something" on public.requests for insert to authenticated
  with check (customer_id = (select auth.uid()) and (select private.my_email()) is not null and (kind <> 'add' or (select private.may_look())));
-- one with nothing to pay can be given up until it has been answered
drop policy "give up one not sent" on public.requests;
create policy "give up one not answered" on public.requests for delete to authenticated
  using (customer_id = (select auth.uid()) and (status = 'draft' or (kind <> 'add' and status = 'sent')));

/** Send one that there is nothing to pay for. The others go once they have been paid for. */
create function public.send_request(request uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.requests set status = 'sent' where id = request and customer_id = auth.uid() and private.my_email() is not null and status = 'draft' and kind <> 'add';
  if not found then raise exception 'That has been sent already, or taken away.'; end if;
end $$;

/** One of the requests, for somebody who may answer it. */
create function private.request_for(request uuid) returns public.requests language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = request for update;
  if r.id is null or not (private.is_creator() or (r.firm_id = private.my_firm() and private.may_work())) then raise exception 'That request is not yours to answer.'; end if;
  if r.status = 'draft' then raise exception 'That request has not been sent yet.'; end if;
  return r;
end $$;

/** The electrician's answer to a request. It can be changed later, or taken back so that it is waiting again ('sent'). */
create or replace function public.answer_request(request uuid, outcome text, words text default '', visit int default null, visited date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests := private.request_for(request);
begin
  if outcome not in ('sent', 'accepted', 'declined') and (outcome <> 'visit' or r.kind <> 'add') then raise exception 'There is no such answer.'; end if;
  if outcome = 'accepted' and r.kind = 'add' and jsonb_array_length(r.files) = 0 and visited is null then raise exception 'It has no certificate, so an electrician has to check it first.'; end if;
  if outcome = 'sent' then
    update public.requests set status = 'sent', answer = '', visit_pence = null, visited_on = null, day = null, done_at = null, answered_by = null, answered_at = null where id = request;
  else
    update public.requests
    set status = outcome, answer = coalesce(words, ''), visit_pence = coalesce(visit, visit_pence), visited_on = case when outcome = 'visit' then null else coalesce(visited, visited_on) end,
      day = case when outcome = 'declined' then null else day end, done_at = null, answered_by = auth.uid(), answered_at = now()
    where id = request;
  end if;
end $$;

/**
 * Where a request has got to: { day }, when somebody is coming; { words }, what to tell them; { done }, that it has been
 * seen to; { job, name }, the job it is on now. Only what is given is changed, and each can be changed again. To give a
 * day is to say yes.
 */
create function public.move_request(request uuid, what jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests := private.request_for(request);
  yes boolean := r.kind <> 'add' and r.status <> 'accepted' and (what ->> 'day' is not null or coalesce((what ->> 'done')::boolean, false));
  -- something the customer has not been told before
  news boolean := yes or (r.status <> 'sent' and what ?| array['day', 'words', 'done']);
begin
  if what ->> 'job' is not null and not exists (select 1 from public.jobs j where j.firm_id = r.firm_id and j.id = what ->> 'job') then
    raise exception 'That job is not in the account yet. Try again when you have signal.';
  end if;
  update public.requests set
    day = case when what ? 'day' then (what ->> 'day')::date else day end,
    answer = case when what ? 'words' then coalesce(what ->> 'words', '') else answer end,
    done_at = case when what ? 'done' then case when (what ->> 'done')::boolean then now() end else done_at end,
    job_id = case when what ? 'job' then what ->> 'job' else job_id end,
    job_name = case when what ? 'job' then left(coalesce(what ->> 'name', ''), 300) else job_name end,
    status = case when yes then 'accepted' else status end,
    answered_by = case when news then auth.uid() else answered_by end,
    answered_at = case when news then now() else answered_at end
  where id = request;
end $$;
revoke all on function public.my_electricians(), public.send_request(uuid), public.move_request(uuid, jsonb), private.request_for(uuid) from public, anon;
grant execute on function public.my_electricians(), public.send_request(uuid), public.move_request(uuid, jsonb) to authenticated, service_role;

-- ───────────────────────── a job that has been deleted ─────────────────────────

drop policy "see a copy that is yours, or that you made" on public.copies;
create policy "see a copy that is yours, or that you made" on public.copies for select to authenticated
  using ((customer_email = (select private.my_email()) and (select private.may_look()) and private.job_there(firm_id, job_id)) or firm_id = (select private.my_firm()) or (select private.is_creator()));

create or replace function public.waiting() returns table (id uuid, name text, by_name text, shared_at timestamptz) language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.by_name, c.shared_at from public.copies c where c.customer_email = private.my_email() and private.job_there(c.firm_id, c.job_id) order by c.shared_at desc
$$;

drop policy "see what you sent, or were sent" on public.papers;
create policy "see what you sent, or were sent" on public.papers for select to authenticated
  using ((ready and customer_email = (select private.my_email()) and private.job_there(firm_id, job_id)) or firm_id = (select private.my_firm()) or (select private.is_creator()));

/** What has been paid of an invoice so far. */
alter table public.papers add column paid_pence bigint not null default 0 check (paid_pence >= 0);
grant insert (paid_pence), update (paid_pence) on public.papers to authenticated;

create or replace function public.see_paper(paper uuid) returns void language sql security definer set search_path = '' as $$
  update public.papers set seen_at = now() where id = paper and customer_email = private.my_email() and ready and seen_at is null and private.job_there(firm_id, job_id)
$$;

/** The customer's answer to a quote. They can change their mind. Null takes it back. A price that no longer stands cannot be said yes to. */
create or replace function public.answer_paper(paper uuid, said text) returns void language plpgsql security definer set search_path = '' as $$
declare
  x public.papers;
begin
  if said is not null and said not in ('yes', 'no') then raise exception 'Say yes or no.'; end if;
  select * into x from public.papers where id = paper and customer_email = private.my_email() and ready and kind = 'quote' and private.job_there(firm_id, job_id) for update;
  if x.id is null then raise exception 'That quote has been taken back.'; end if;
  if said = 'yes' and x.until < (now() at time zone 'Europe/London')::date then raise exception 'That price stood until %. Ask them whether it still does.', to_char(x.until, 'FMDD FMMonth YYYY'); end if;
  update public.papers set answer = said, answered_at = case when said is null then null else now() end, seen_at = coalesce(seen_at, now()) where id = paper;
end $$;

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
  elsif part[1] = 'feedback' then
    return exists (select 1 from public.feedback x where x.id = part[2]::uuid and x.user_id = auth.uid());
  end if;
  return false;
end $$;

-- ───────────────────────── who somebody is ─────────────────────────

/** Somebody's address has changed, or was typed wrongly to begin with: what was put there for them goes along with it. */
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
$$;

/** A new email address counts once it has been confirmed, which is when it changes here. */
create or replace function private.new_email() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  perform public.address_moved(old.email, new.email);
  return new;
end $$;

/** Shut out because the whole company was, and let back in with it. Not somebody the company had taken off before that. */
alter table public.profiles add column shut_with_firm boolean not null default false;

/** The name that was typed for whoever a build was shared with: all there is to call them until they have an account. */
alter table public.copies add column to_name text not null default '' check (length(to_name) <= 200);
grant insert (to_name), update (to_name) on public.copies to authenticated;

/** As before, with a telephone number: for the creator, in the same company, and for a customer who has asked them for something. */
drop function public.contacts();
create function public.contacts() returns table (email text, name text, company text, kind text, joined boolean, can_see boolean, free boolean, id uuid, ours boolean, phone text)
language sql stable security definer set search_path = '' as $$
  with me as (select private.my_firm() as firm, private.is_creator() as boss, private.my_email() as email),
  found as (
    select p.email, p.name, coalesce(f.name, '') as company, case when p.role = 'customer' then 'customer' else 'engineer' end as kind, p.role <> 'customer' and p.firm_id = me.firm as ours, 1 as rank
    from me, public.profiles p left join public.firms f on f.id = p.firm_id
    where p.status = 'active' and (me.boss or p.firm_id = me.firm)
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
  left join public.profiles p on p.email = o.email and (o.rank <= 2 or private.is_creator()) and (p.role = 'customer') = (o.kind = 'customer')
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on m.customer_id = p.id
  where p.status is distinct from 'removed'
  order by o.email
$$;
revoke all on function public.contacts() from public, anon;
grant execute on function public.contacts() to authenticated, service_role;

/** Asked for every minute, so the company's badge is not sent each time, only a mark that changes when it does. */
create or replace function public.standing() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'role', p.role, 'email', p.email, 'name', p.name, 'phone', p.phone, 'status', p.status, 'agreed', p.agreed_at is not null,
    'free', case when p.role = 'customer' then p.free else p.role = 'creator' or coalesce(f.free, false) end,
    'may', case when p.role = 'customer' then private.may_look() else private.may_work() end,
    'firm', case when f.id is not null then jsonb_build_object('id', f.id, 'name', f.name, 'owner', f.owner_id = p.id, 'company', f.company - 'logo', 'badge', md5(coalesce(f.company ->> 'logo', ''))) end,
    'membership', case when m.id is not null and (p.role = 'customer' or f.owner_id = p.id)
      then jsonb_build_object('status', m.status, 'seats', m.seats, 'monthly', m.monthly_pence, 'until', m.period_end, 'ending', m.ending) end
  )
  from public.profiles p
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on (p.role = 'customer' and m.customer_id = p.id) or (p.role <> 'customer' and m.firm_id = p.firm_id)
  where p.id = auth.uid()
$$;
