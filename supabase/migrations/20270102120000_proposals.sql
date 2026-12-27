-- A customer shows what they would like in the 3D picture of their build, a socket here and a light there, and sends it.
-- It goes to the creator, unless they would sooner it went to whoever sent them the build.

/** What they would like and where: [{ id, kind, words, buildingId, levelId, x, y, h, angle, where }]. The app takes nothing in it on trust. */
alter table public.requests add column wants jsonb not null default '[]'
  check (jsonb_typeof(wants) = 'array' and jsonb_array_length(wants) <= 100 and length(wants::text) <= 200000);
/** Whose job it is about, where that is not the company it was sent to: a build made by an engineer, asked about of the creator. */
alter table public.requests add column job_firm uuid references public.firms (id) on delete set null;
grant insert (wants), update (wants) on public.requests to authenticated;

/** The creator's own company: the one that anybody with an account can ask. */
create function private.creators_firm() returns uuid language sql stable security definer set search_path = '' as $$
  select p.firm_id from public.profiles p where p.role = 'creator' and p.status = 'active' and p.firm_id is not null order by p.created_at limit 1
$$;
revoke all on function private.creators_firm() from public, anon;
grant execute on function private.creators_firm() to authenticated, service_role;

/** Who a customer can ask: whoever has sent them something, and the creator whether or not they have. */
drop function public.my_electricians();
create function public.my_electricians() returns table (id uuid, name text, phone text, email text, website text, creator boolean) language sql stable security definer set search_path = '' as $$
  with me as (select private.my_email() as email),
  theirs as (
    select c.firm_id, c.shared_at as at from me, public.copies c where c.customer_email = me.email and private.job_there(c.firm_id, c.job_id)
    union all
    select x.firm_id, x.sent_at from me, public.papers x where x.ready and x.customer_email = me.email and private.job_there(x.firm_id, x.job_id)
    union all
    select p.firm_id, i.created_at from me, public.invites i join public.profiles p on p.id = i.invited_by where i.role = 'customer' and i.email = me.email and p.firm_id is not null
    union all
    select private.creators_firm(), '-infinity'::timestamptz from me where me.email is not null and private.creators_firm() is not null
  )
  select f.id, coalesce(nullif(btrim(f.company ->> 'name'), ''), f.name), coalesce(f.company ->> 'phone', ''), coalesce(f.company ->> 'email', ''), coalesce(f.company ->> 'website', ''), f.id = private.creators_firm()
  from (select firm_id, max(at) as at from theirs group by firm_id) t join public.firms f on f.id = t.firm_id
  order by t.at desc
$$;
revoke all on function public.my_electricians() from public, anon;
grant execute on function public.my_electricians() to authenticated, service_role;

create or replace function private.request_new() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.copies;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer' and p.status = 'active') then raise exception 'Only a customer can ask for that.'; end if;
  if (select count(*) from public.requests r where r.customer_id = auth.uid() and r.created_at > now() - interval '1 day') >= 30 then
    raise exception 'That is a lot in one day. Please ring them instead.';
  end if;
  new.job_firm := null;
  if new.copy_id is not null or new.kind = 'add' then
    select * into c from public.copies where id = new.copy_id and customer_email = private.my_email();
    if c.id is null then raise exception 'That build is not shared with you.'; end if;
    -- about somebody else's job, it can still be asked of the creator. Work to be put on a build is always for whoever made it
    if new.kind <> 'add' and new.firm_id is not null and new.firm_id <> c.firm_id and new.firm_id = private.creators_firm() then
      new.job_firm := c.firm_id;
    else
      new.firm_id := c.firm_id;
    end if;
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

create or replace function private.request_changed() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (new.title, new.details, new.place, new.done_by, new.done_on, new.files, new.wants) is distinct from (old.title, old.details, old.place, old.done_by, old.done_on, old.files, old.wants) then
    new.changed_at := now();
  end if;
  -- put on a job of their own, it is about that one from then on
  if new.job_id is distinct from old.job_id then new.job_firm := null; end if;
  return new;
end $$;
