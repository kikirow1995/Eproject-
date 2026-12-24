-- Quotes and invoices put straight into a customer's account: the PDF, what it comes to, and their answer.
-- And changing things afterwards: an answer to a request, a request, and who somebody is.

-- A job can have more than one of them now. Whatever they are kept under, prices never go out with a job.
alter table public.copies drop constraint no_prices, add constraint no_prices check (not (data ? 'quote' or data ? 'quotes'));
alter table public.handed drop constraint no_prices, add constraint no_prices check (data is null or not (data ? 'quote' or data ? 'quotes'));

/**
 * One quote or invoice, as it was sent to one customer. Only what is on the PDF: what the materials cost and
 * how it was worked out stay with the job. They can see it whether or not they pay for a membership.
 */
create table public.papers (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  job_id text not null,
  /** Which of the job's quotes and invoices it is. */
  paper_id text not null check (length(paper_id) between 1 and 80),
  kind text not null check (kind in ('quote', 'invoice')),
  number text not null default '' check (length(number) <= 60),
  title text not null default '' check (length(title) <= 300),
  total_pence bigint not null default 0,
  /** The day a quote stands until, or an invoice is to be paid by. */
  until date,
  paid boolean not null default false,
  customer_email text not null check (customer_email = lower(customer_email) and length(customer_email) between 3 and 254),
  by_name text not null default '' check (length(by_name) <= 200),
  /** Set once the PDF is there as well. */
  ready boolean not null default false,
  sent_at timestamptz not null default now(),
  seen_at timestamptz,
  answer text check (answer in ('yes', 'no')),
  answered_at timestamptz,
  unique (firm_id, job_id, paper_id, kind, customer_email)
);
create index papers_for on public.papers (customer_email) where ready;

/** Sent again: they have not seen this one yet, and an answer to another price is not an answer to it. */
create function private.paper_saved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.ready and not old.ready then
    new.sent_at := now();
    new.seen_at := null;
  end if;
  if new.total_pence <> old.total_pence then
    new.answer := null;
    new.answered_at := null;
  end if;
  return new;
end $$;
create trigger paper_saved before update on public.papers for each row execute function private.paper_saved();

alter table public.papers enable row level security;
revoke all on public.papers from anon, authenticated;
grant all on public.papers to service_role;
grant select, delete on public.papers to authenticated;
grant insert (firm_id, job_id, paper_id, kind, number, title, total_pence, until, paid, customer_email, by_name), update (number, title, total_pence, until, paid, by_name, ready) on public.papers to authenticated;
create policy "see what you sent, or were sent" on public.papers for select to authenticated
  using ((ready and customer_email = (select private.my_email())) or firm_id = (select private.my_firm()) or (select private.is_creator()));
create policy "send one" on public.papers for insert to authenticated
  with check (((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
    and exists (select 1 from public.jobs j where j.firm_id = papers.firm_id and j.id = papers.job_id and j.deleted_at is null));
create policy "bring it up to date" on public.papers for update to authenticated
  using ((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
  with check ((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()));
create policy "take one back" on public.papers for delete to authenticated using (firm_id = (select private.my_firm()) or (select private.is_creator()));

/** The customer has opened it. */
create function public.see_paper(paper uuid) returns void language sql security definer set search_path = '' as $$
  update public.papers set seen_at = now() where id = paper and customer_email = private.my_email() and ready and seen_at is null
$$;

/** The customer's answer to a quote. They can change their mind. Null takes it back. */
create function public.answer_paper(paper uuid, said text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if said is not null and said not in ('yes', 'no') then raise exception 'Say yes or no.'; end if;
  update public.papers set answer = said, answered_at = case when said is null then null else now() end, seen_at = coalesce(seen_at, now())
  where id = paper and customer_email = private.my_email() and ready and kind = 'quote';
  if not found then raise exception 'That quote has been taken back.'; end if;
end $$;
revoke all on function public.see_paper(uuid), public.answer_paper(uuid, text) from public, anon;
grant execute on function public.see_paper(uuid), public.answer_paper(uuid, text) to authenticated, service_role;

--   papers/<sent>/<kind>.pdf     a quote or an invoice, for the customer it was sent to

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
      and ((r.customer_id = auth.uid() and (not writing or r.status in ('draft', 'sent', 'visit'))) or (not writing and r.firm_id = private.my_firm() and r.status <> 'draft')));
  elsif part[1] = 'handed' then
    return exists (select 1 from public.handed h where h.id = part[2]::uuid and h.from_firm = private.my_firm() and (not writing or private.may_work()))
      or (not writing and private.handed_to_me(path));
  elsif part[1] = 'papers' then
    return exists (select 1 from public.papers x where x.id = part[2]::uuid
      and ((x.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and x.ready and x.customer_email = private.my_email())));
  end if;
  return false;
end $$;

-- ───────────────────────── changing things afterwards ─────────────────────────

/** The electrician's answer to a request. It can be changed later, or taken back so that it is waiting again ('sent'). */
create or replace function public.answer_request(request uuid, outcome text, words text default '', visit int default null, visited date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = request for update;
  if r.id is null or not (private.is_creator() or (r.firm_id = private.my_firm() and private.may_work())) then raise exception 'That request is not yours to answer.'; end if;
  if r.status = 'draft' then raise exception 'That request has not been paid for yet.'; end if;
  if outcome not in ('sent', 'visit', 'accepted', 'declined') then raise exception 'There is no such answer.'; end if;
  if outcome = 'accepted' and jsonb_array_length(r.files) = 0 and visited is null then raise exception 'It has no certificate, so an electrician has to check it first.'; end if;
  if outcome = 'sent' then
    update public.requests set status = 'sent', answer = '', visit_pence = null, visited_on = null, answered_by = null, answered_at = null where id = request;
  else
    update public.requests
    set status = outcome, answer = coalesce(words, ''), visit_pence = coalesce(visit, visit_pence), visited_on = case when outcome = 'visit' then null else coalesce(visited, visited_on) end, answered_by = auth.uid(), answered_at = now()
    where id = request;
  end if;
end $$;

/** A customer can put a request right, or add the certificate they could not find, until it has been answered for good. */
alter table public.requests add column changed_at timestamptz;
create function private.request_changed() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (new.title, new.details, new.place, new.done_by, new.done_on, new.files) is distinct from (old.title, old.details, old.place, old.done_by, old.done_on, old.files) then
    new.changed_at := now();
  end if;
  return new;
end $$;
create trigger request_changed before update on public.requests for each row execute function private.request_changed();
drop policy "change it until it is sent" on public.requests;
create policy "change it until it is answered" on public.requests for update to authenticated
  using (customer_id = (select auth.uid()) and status in ('draft', 'sent', 'visit')) with check (customer_id = (select auth.uid()) and status in ('draft', 'sent', 'visit'));

/**
 * Somebody who was added, or signed up, as the wrong kind: an engineer who should be a customer, or the other
 * way about. Only from the creator's page, through the server. Nothing is lost by it: it is refused where
 * there is something that would be. Gives back the reason, or nothing when it has been done.
 */
create function public.change_kind(who uuid, kind text) returns text language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  f public.firms;
begin
  select * into p from public.profiles where id = who for update;
  if p.id is null then return 'That person could not be found.'; end if;
  if p.role = kind then return null; end if;
  if p.role = 'creator' or kind not in ('engineer', 'customer') then return 'That cannot be changed.'; end if;
  if kind = 'engineer' then
    if exists (select 1 from public.memberships m where m.customer_id = p.id and private.paid(m.status)) then
      return 'They are paying as a customer. Choose Free for them first, which stops the payments, then change this.';
    end if;
    update public.packages set status = 'ended' where customer_email = p.email and status = 'offered';
    insert into public.firms (name, owner_id, free, company) values (p.name, p.id, p.free, jsonb_build_object('name', p.name)) returning * into f;
    update public.profiles set role = 'engineer', firm_id = f.id, free = false where id = p.id;
    return null;
  end if;
  select * into f from public.firms where id = p.firm_id for update;
  if f.owner_id = p.id then
    if exists (select 1 from public.jobs j where j.firm_id = f.id and j.deleted_at is null) then return 'They have jobs saved in their account, which a customer cannot have.'; end if;
    if exists (select 1 from public.profiles x where x.firm_id = f.id and x.id <> p.id) then return 'There are other engineers in their company.'; end if;
    if exists (select 1 from public.memberships m where m.firm_id = f.id and private.paid(m.status)) then
      return 'They are paying as an engineer. Choose Free for them first, which stops the payments, then change this.';
    end if;
    update public.profiles set role = 'customer', firm_id = null, free = f.free where id = p.id;
    delete from public.firms where id = f.id;
  else
    update public.profiles set role = 'customer', firm_id = null, free = false where id = p.id;
  end if;
  return null;
end $$;
/** An address that was typed wrongly has been put right: what was put there for them goes along with it. */
create function public.address_moved(was text, now_is text) returns void language sql security definer set search_path = '' as $$
  update public.profiles set email = lower(now_is) where email = lower(was);
  update public.copies c set customer_email = lower(now_is) where c.customer_email = lower(was)
    and not exists (select 1 from public.copies x where x.firm_id = c.firm_id and x.job_id = c.job_id and x.customer_email = lower(now_is));
  update public.papers c set customer_email = lower(now_is) where c.customer_email = lower(was)
    and not exists (select 1 from public.papers x where x.firm_id = c.firm_id and x.job_id = c.job_id and x.paper_id = c.paper_id and x.kind = c.kind and x.customer_email = lower(now_is));
  update public.packages set customer_email = lower(now_is) where customer_email = lower(was) and status = 'offered';
$$;
revoke all on function public.change_kind(uuid, text), public.address_moved(text, text) from public, anon, authenticated;
grant execute on function public.change_kind(uuid, text), public.address_moved(text, text) to service_role;
