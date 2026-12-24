-- Two things that were left out when the creator puts somebody right (20261226000000_papers.sql).

/**
 * An engineer who should have been a customer, or the other way about. As before, and now refused as well where
 * what their company has sent to customers, or been asked for by them, would go with it: that outlasts the job
 * it was about.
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

/** An address that was typed wrongly has been put right: jobs sent to it by other engineers go along too. */
create or replace function public.address_moved(was text, now_is text) returns void language sql security definer set search_path = '' as $$
  update public.profiles set email = lower(now_is) where email = lower(was);
  update public.copies c set customer_email = lower(now_is) where c.customer_email = lower(was)
    and not exists (select 1 from public.copies x where x.firm_id = c.firm_id and x.job_id = c.job_id and x.customer_email = lower(now_is));
  update public.papers c set customer_email = lower(now_is) where c.customer_email = lower(was)
    and not exists (select 1 from public.papers x where x.firm_id = c.firm_id and x.job_id = c.job_id and x.paper_id = c.paper_id and x.kind = c.kind and x.customer_email = lower(now_is));
  update public.packages set customer_email = lower(now_is) where customer_email = lower(was) and status = 'offered';
  update public.handed c set to_email = lower(now_is) where c.to_email = lower(was) and c.status = 'waiting'
    and not exists (select 1 from public.handed x where x.from_firm = c.from_firm and x.job_id = c.job_id and x.to_email = lower(now_is) and x.status = 'waiting');
$$;
