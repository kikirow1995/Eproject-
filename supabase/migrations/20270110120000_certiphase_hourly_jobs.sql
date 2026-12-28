-- Jobs in the Certiphase section that are charged by the hour, with materials on top, and not at a price agreed beforehand:
--
--   how it is charged   the rate for an hour, what is added to the cost of materials, and the VAT, kept with the job
--   invoices            each one that has been sent for it, so that what is still to be charged after a visit is known
--
-- Nothing that is there is changed: every job there is already has an agreed price, or none yet.

-- ───────────────────────── how it is charged ─────────────────────────

alter table public.cp_money
  add column basis text not null default 'price' check (basis in ('price', 'hourly')),
  add column rate_pence int check (rate_pence between 0 and 10000000),
  /** Added to what the materials cost, out of a hundred. */
  add column markup numeric(6, 2) check (markup between 0 and 1000),
  /** Out of a hundred. Nothing: the company is not registered for VAT, and what it pays on materials is part of their cost. */
  add column vat_rate numeric(5, 2) check (vat_rate between 0 and 100);

-- ───────────────────────── invoices ─────────────────────────

/** An invoice for some of the work on a job. Only the creator ever sees it. */
create table public.cp_charges (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  on_day date not null,
  number text not null default '' check (length(number) <= 60),
  /** Before VAT, all three. */
  labour_pence bigint not null default 0 check (labour_pence between 0 and 10000000000),
  material_pence bigint not null default 0 check (material_pence between 0 and 10000000000),
  /** Anything else that was charged for or, less than nothing, a discount. */
  other_pence bigint not null default 0 check (other_pence between -10000000000 and 10000000000),
  other_for text not null default '' check (length(other_for) <= 200),
  vat_pence bigint not null default 0 check (vat_pence between 0 and 10000000000),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint not_below_nothing check (labour_pence + material_pence + other_pence >= 0)
);
create index cp_charges_job on public.cp_charges (job_id);
create index on public.cp_charges (updated_at);

alter table public.cp_charges enable row level security;
revoke all on public.cp_charges from anon, authenticated;
grant all on public.cp_charges to service_role;
grant select, insert, update, delete on public.cp_charges to authenticated;
create trigger a_touch before insert or update on public.cp_charges for each row execute function private.cp_touch();
create trigger c_by before insert or update on public.cp_charges for each row execute function private.cp_by();
create policy "the creator does as they like" on public.cp_charges for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

/** What the job says it has been invoiced for is what these come to, and what is owed goes by that. */
create function private.cp_charge_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  for one in select j.id from public.cp_jobs j where j.id in (case when tg_op <> 'DELETE' then new.job_id end, case when tg_op <> 'INSERT' then old.job_id end) loop
    insert into public.cp_money (id, invoice_pence, vat_pence, invoiced_on, invoice_number)
      select one, sum(c.labour_pence + c.material_pence + c.other_pence), sum(c.vat_pence), max(c.on_day),
        coalesce(left(string_agg(nullif(c.number, ''), ', ' order by c.on_day, c.created_at, c.id), 60), '')
      from public.cp_charges c where c.job_id = one
    -- whether it is all paid is worked out again from the payments
    on conflict (id) do update set invoice_pence = excluded.invoice_pence, vat_pence = excluded.vat_pence, invoiced_on = excluded.invoiced_on, invoice_number = excluded.invoice_number, paid_on = null;
  end loop;
  return null;
end $$;
create trigger cp_after after insert or update or delete on public.cp_charges for each row execute function private.cp_charge_after();

-- ───────────────────────── what a job is worth ─────────────────────────

/**
 * What a job is worth before VAT, in pence. One charged by the hour: the time on it and the materials with the mark-up, as they stand; or what
 * was invoiced for it, once it has been put away. The app works it out the same way: worthOf in src/certiphase/model/charge.ts.
 */
create function private.cp_worth(job uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select case
    when m.basis is distinct from 'hourly' or (j.status in ('closed', 'cancelled') and exists (select 1 from public.cp_charges c where c.job_id = job)) then coalesce(m.invoice_pence, m.quote_pence, 0)
    else
      -- each time that somebody was there, to the minute
      coalesce((select sum(round(greatest(0, round(extract(epoch from t.ends - t.starts) / 60) - t.break_mins) * coalesce(m.rate_pence, 0) / 60)) from public.cp_times t where t.job_id = job and t.ends is not null), 0)
      + coalesce((select sum(round(x.cost * (100 + coalesce(m.markup, 0)) / 100)) from (
          select coalesce(b.net_pence, 0) + case when m.vat_rate is null then coalesce(b.vat_pence, 0) else 0 end as cost from public.cp_bills b where b.job_id = job
          union all
          select round(coalesce(p.pence, 0) * p.qty) from public.cp_materials p where p.job_id = job and p.bill_id is null and p.state in ('used', 'got')
          union all
          -- what somebody paid for themselves is put in with the VAT
          select case when m.vat_rate is null then e.pence else round(e.pence / 1.2) end from public.cp_costs e where e.job_id = job and e.kind = 'materials' and e.state <> 'declined'
        ) x), 0)
      + coalesce((select sum(c.other_pence) from public.cp_charges c where c.job_id = job), 0)
  end::bigint
  from public.cp_jobs j left join public.cp_money m on m.id = j.id where j.id = job
$$;

-- as it was, with a job that is charged by the hour counted at what it comes to
create or replace function public.cp_measures(from_on date, to_on date) returns table (staff_id uuid, metric text, value numeric, "of" int)
language sql stable security definer set search_path = '' as $$
  with me as (select private.cp_id() as id, private.is_creator() as boss),
  mine as (select b.* from public.cp_bonuses b, me where b.active and (cardinality(b.staff) = 0 or b.staff @> array[me.id])),
  told as (select mine.metric, mine.who from mine union select c ->> 'metric', mine.who from mine cross join lateral jsonb_array_elements(mine.checks) c where c ->> 'metric' is not null),
  span as (select from_on::timestamp at time zone 'Europe/London' as a, (to_on + 1)::timestamp at time zone 'Europe/London' as z),
  done as (
    select j.id, case when cardinality(j.staff) > 0 then j.staff when j.finished_by is not null then array[j.finished_by] else '{}' end as staff, j.returns, j.due_on,
      (j.finished_at at time zone 'Europe/London')::date as day, private.cp_worth(j.id) as pence,
      exists (select 1 from public.cp_files f where f.job_id = j.id and f.kind = 'before') and exists (select 1 from public.cp_files f where f.job_id = j.id and f.kind = 'after') as pictured
    from span, public.cp_jobs j
    where j.status in ('finished', 'closed') and j.finished_at >= span.a and j.finished_at < span.z
  ),
  put_in as (
    select t.job_id, t.staff_id, greatest(sum(extract(epoch from t.ends - t.starts) / 3600.0 - t.break_mins / 60.0), 0) as h
    from public.cp_times t join done on done.id = t.job_id where t.ends is not null group by 1, 2
  ),
  -- whoever worked on it, by the hours they put in; or, with no hours in, whoever was on it, evenly
  crew as (
    select p.job_id, p.staff_id, case when sum(p.h) over w > 0 then p.h / sum(p.h) over w else 1.0 / count(*) over w end as share from put_in p window w as (partition by p.job_id)
    union all
    select d.id, s.id, 1.0 / cardinality(d.staff) from done d cross join lateral unnest(d.staff) s (id) where not exists (select 1 from put_in p where p.job_id = d.id)
  ),
  jobs as (
    select c.staff_id, grouping(c.staff_id) = 1 as whole, count(distinct d.id) as n, coalesce(sum(c.share * d.pence), 0) / 100 as pounds,
      count(distinct d.id) filter (where d.returns = 0) as first_go, count(distinct d.id) filter (where d.due_on is not null) as dated,
      count(distinct d.id) filter (where d.day <= d.due_on) as prompt, count(distinct d.id) filter (where d.pictured) as pictured
    from crew c join done d on d.id = c.job_id group by grouping sets ((c.staff_id), ())
  ),
  worked as (
    select t.staff_id, grouping(t.staff_id) = 1 as whole, coalesce(sum(extract(epoch from t.ends - t.starts) / 3600.0 - t.break_mins / 60.0), 0) as h
    from public.cp_times t, span where t.kind = 'job' and t.ends is not null and t.starts >= span.a and t.starts < span.z group by grouping sets ((t.staff_id), ())
  ),
  issued as (
    select c.by_id as staff_id, grouping(c.by_id) = 1 as whole, count(*) as n from public.cp_certs c where c.issued_on between from_on and to_on group by grouping sets ((c.by_id), ())
  ),
  praised as (
    select s.id as staff_id, grouping(s.id) = 1 as whole, count(distinct r.id) as n
    from public.cp_reviews r cross join lateral unnest(r.staff) s (id) where r.stars = 5 and r.on_day between from_on and to_on group by grouping sets ((s.id), ())
  ),
  figures as (
    select j.staff_id, j.whole, x.metric, x.value, x.n from jobs j cross join lateral (values
      ('jobs', j.n::numeric, j.n), ('value', j.pounds, j.n), ('first_time', 100.0 * j.first_go / nullif(j.n, 0), j.n),
      ('on_time', 100.0 * j.prompt / nullif(j.dated, 0), j.dated), ('photos', 100.0 * j.pictured / nullif(j.n, 0), j.n)) x (metric, value, n)
    union all select w.staff_id, w.whole, 'hours', w.h, 0 from worked w
    union all select i.staff_id, i.whole, 'certs', i.n, i.n from issued i
    union all select p.staff_id, p.whole, 'reviews', p.n, p.n from praised p
  )
  select f.staff_id, f.metric, round(coalesce(f.value, 0), 2), f.n::int from figures f, me
  where me.id is not null and (f.whole or f.staff_id is not null) and (me.boss
    or (not f.whole and f.staff_id = me.id and f.metric in (select told.metric from told))
    or (f.whole and f.metric in (select told.metric from told where told.who = 'team')))
$$;

-- ───────────────────────── fetching it all ─────────────────────────

-- as it was, with the invoices in it. The app knows by them that all of this is here
create or replace function public.cp_pull(since timestamptz default null, only_these text[] default null) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  t text;
  got jsonb;
  n bigint;
  found_rows jsonb := '{}';
  counts jsonb := '{}';
begin
  if private.cp_id() is null then raise exception 'You do not have access to Certiphase.' using errcode = '42501'; end if;
  foreach t in array array['settings', 'staff', 'people', 'pay', 'clients', 'jobs', 'money', 'payments', 'charges', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave',
    'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'reviews', 'todos', 'dones', 'passes', 'posts', 'seen', 'quals', 'kit', 'handovers', 'costs', 'alerts', 'log'] loop
    if only_these is null or t = any (only_these) then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)) filter (where $1 is null or x.updated_at > $1), ''[]''::jsonb), count(*) from public.%I x', 'cp_' || t) into got, n using since;
      if got <> '[]'::jsonb then found_rows := found_rows || jsonb_build_object(t, got); end if;
      counts := counts || jsonb_build_object(t, n);
    end if;
  end loop;
  -- a little is asked for twice, so that something being written as this was read is not missed
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts);
end $$;
