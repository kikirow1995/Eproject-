-- What was left behind, or went without a word, when something that it belongs to was moved or put right:
--
--   what kind of person   the AI credit that somebody has goes along with them, and what they have made or shared is not lost with their company
--   a lesson, or a thing  that is thrown away and put back is still what the copy that everybody has was made from, so there is never a second copy
--   a thing taken away    whoever made it is told, whether or not they have changed theirs since
--
-- It can be run twice. An app from before this goes on as it did.

-- ───────────────────────── what kind of person ─────────────────────────

/**
 * An engineer who should have been a customer, or the other way about. As it was, but that the AI credit goes along: a customer has their own and an
 * engineer has their company's, and that company is made or taken away here. Refused as well where what they have made for the library, or shown to
 * another engineer, would go with their company.
 */
create or replace function public.change_kind(who uuid, kind text) returns text language plpgsql security definer set search_path = '' as $$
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
    update public.ai_credit set firm_id = f.id, customer_id = null where customer_id = p.id;
    return null;
  end if;
  select * into f from public.firms where id = p.firm_id for update;
  if f.owner_id = p.id then
    if exists (select 1 from public.jobs j where j.firm_id = f.id and j.deleted_at is null) then return 'They have jobs saved in their account, which a customer cannot have.'; end if;
    if exists (select 1 from public.profiles x where x.firm_id = f.id and x.id <> p.id) then return 'There are other engineers in their company.'; end if;
    if exists (select 1 from public.requests r where r.firm_id = f.id) then return 'Customers have asked them for work, and that would be lost.'; end if;
    if exists (select 1 from public.copies c where c.firm_id = f.id) or exists (select 1 from public.papers x where x.firm_id = f.id) then
      return 'Customers have builds, quotes or invoices from them, which would be lost.';
    end if;
    if exists (select 1 from public.handed h where h.from_firm = f.id and h.status = 'waiting') then return 'They have sent a job to another engineer, who has not answered yet.'; end if;
    if exists (select 1 from public.shown s where s.from_firm = f.id) then return 'They have shared notes with another engineer, which would be lost.'; end if;
    if exists (select 1 from public.library l where l.firm_id = f.id) then return 'They have made things for the library, which would be lost. They can throw them away first.'; end if;
    if exists (select 1 from public.memberships m where m.firm_id = f.id and private.paid(m.status)) then
      return 'They are paying as an engineer. Choose Free for them first, which stops the payments, then change this.';
    end if;
    update public.profiles set role = 'customer', firm_id = null, free = f.free where id = p.id;
    update public.ai_credit set customer_id = p.id, firm_id = null where firm_id = f.id;
    delete from public.firms where id = f.id;
  else
    update public.profiles set role = 'customer', firm_id = null, free = false where id = p.id;
  end if;
  return null;
end $$;

-- the credit of a customer who had been made an engineer before this stayed under the customer, where nobody could use it
update public.ai_credit c set firm_id = f.id, customer_id = null
  from public.profiles p join public.firms f on f.id = p.firm_id and f.owner_id = p.id
  where c.customer_id = p.id and p.role = 'engineer';

-- ───────────────────────── what a copy was made from ─────────────────────────

-- What everybody has is a copy, and a yes to a later one takes its place. Whatever it was made from can be thrown away and then put back with Undo, under
-- the mark that it had. The copy had forgotten that mark by then, so that a yes to it made a second copy. Now it is remembered whether or not that is there
alter table public.lessons drop constraint if exists lessons_from_id_fkey;
alter table public.library drop constraint if exists library_from_id_fkey;

/**
 * Take one that everybody has away from them again. As it was, but that whoever made it is told as well where they have changed theirs since, or were told
 * no to that one. Where the changed one is waiting for an answer, they are told with that.
 */
create or replace function public.unshare_library(item uuid, said text default '') returns void language plpgsql security definer set search_path = '' as $$
declare
  x public.library;
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  select * into x from public.library where id = item and state = 'shared' for update;
  if x.id is null then raise exception 'Nobody else has that any more.'; end if;
  if x.from_v is null then
    update public.library set state = 'mine' where id = item;
    return;
  end if;
  delete from public.library where id = item;
  update public.library set state = 'no', answer = left(coalesce(nullif(btrim(coalesce(said, '')), ''), case when state = 'no' then answer else '' end), 300), new_to_them = by_id is distinct from auth.uid()
  where id = x.from_id and state in ('taken', 'mine', 'no');
end $$;
