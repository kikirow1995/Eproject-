-- A supplier's invoice, or a receipt, that is kept with a job and is not added to what the job has cost: what was bought is priced on the job by itself. Until
-- now each of them was always added up, and so was whatever was priced beside it.
--
-- No row that is there is changed. It can be run twice. An app from before this goes on as it did: what it sends says nothing of this, and what was chosen stays.

begin;

-- Each of the two is held for a moment to be given its column. They are waited for a little at a time, so that nobody's phone is kept waiting behind this
do $$
declare
  was text := current_setting('lock_timeout');
begin
  perform set_config('lock_timeout', '3s', true);
  for i in 1..60 loop
    begin
      lock table public.cp_staff in access exclusive mode;
      lock table public.cp_bills, public.cp_costs in access exclusive mode nowait;
      exit;
    exception when lock_not_available then
      perform pg_sleep(0.1);
    end;
  end loop;
  perform set_config('lock_timeout', was, true);
end $$;

alter table public.cp_bills add column if not exists record_only boolean not null default false;
alter table public.cp_costs add column if not exists record_only boolean not null default false;
-- what is on an invoice is read column by column, since what it came to is not for everybody
grant select (record_only) on public.cp_bills to authenticated;

/** Whether it is part of what the job has cost is the creator's to say. The app does the same: carry in src/certiphase/data/rules.ts. */
create or replace function private.cp_record_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then new.record_only := case when tg_op = 'UPDATE' then old.record_only else false end; end if;
  return new;
end $$;
create or replace trigger b_record before insert or update on public.cp_bills for each row execute function private.cp_record_before();
create or replace trigger b_record before insert or update on public.cp_costs for each row execute function private.cp_record_before();

/**
 * What a job is worth before VAT, in pence. As it was, but that an invoice or a receipt that is only kept with the job is left out, and what was bought with it goes
 * by its own price. The app works it out the same way: worthOf in src/certiphase/model/charge.ts.
 */
create or replace function private.cp_worth(job uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select case
    when m.basis is distinct from 'hourly' or (j.status in ('closed', 'cancelled') and exists (select 1 from public.cp_charges c where c.job_id = job)) then coalesce(m.invoice_pence, m.quote_pence, 0)
    else
      -- each time that somebody was there, to the minute
      coalesce((select sum(round(greatest(0, round(extract(epoch from t.ends - t.starts) / 60) - t.break_mins) * coalesce(m.rate_pence, 0) / 60)) from public.cp_times t where t.job_id = job and t.ends is not null), 0)
      + coalesce((select sum(round(x.cost * (100 + coalesce(m.markup, 0)) / 100)) from (
          select coalesce(b.net_pence, 0) + case when m.vat_rate is null then coalesce(b.vat_pence, 0) else 0 end as cost from public.cp_bills b where b.job_id = job and not b.record_only
          union all
          select round(coalesce(p.pence, 0) * p.qty) from public.cp_materials p where p.job_id = job and p.state in ('used', 'got')
            and (p.bill_id is null or exists (select 1 from public.cp_bills b where b.id = p.bill_id and b.record_only))
          union all
          -- what somebody paid for themselves is put in with the VAT: as much as they said, or a fifth on top where nobody has
          select case when m.vat_rate is null then e.pence when e.vat_pence is not null then e.pence - e.vat_pence else round(e.pence / 1.2) end
          from public.cp_costs e where e.job_id = job and e.kind = 'materials' and e.state <> 'declined' and not e.record_only
        ) x), 0)
      + coalesce((select sum(c.other_pence) from public.cp_charges c where c.job_id = job), 0)
  end::bigint
  from public.cp_jobs j left join public.cp_money m on m.id = j.id where j.id = job
$$;

-- as it was, and it says what there is a place for that an app cannot tell from the tables that are there
create or replace function public.cp_pull(since timestamptz default null, only_these text[] default null) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  t text;
  got jsonb;
  n bigint;
  found_rows jsonb := '{}';
  counts jsonb := '{}';
  kept text[];
  others text;
  from_then timestamptz;
  jobs uuid[];
  clients uuid[];
  bonuses uuid[];
  begun uuid[];
  -- what goes with something else that has changed, and which column says so
  with_it uuid[];
  by_what text;
begin
  if private.cp_id() is null then raise exception 'You do not have access to Certiphase.' using errcode = '42501'; end if;
  -- Somebody who is put on a job is to have what has been on it for a while, and who it is for, and none of that has changed. A device asks for a table again
  -- where it has more or fewer of it than there are, but moved from one job to another as much can have gone as has come, and until this they then had a job with
  -- no client, no notes and nothing to do on it. So all that is on a job goes with it when the job has changed, and the same for what a team shares of a
  -- bonus. A rate is theirs to see from its day. The creator sees everything at all times
  if since is not null and not private.is_creator() then
    if since < private.cp_kept_back_from() then
      -- a device from before this can be short of some of it, so it is sent all there is once
      since := null;
    else
      select array_agg(j.id), array_agg(j.client_id) into jobs, clients from public.cp_jobs j where j.updated_at > since;
      select array_agg(b.id) into bonuses from public.cp_bonuses b where b.updated_at > since;
      select array_agg(r.id) into begun from public.cp_rates r where r.from_on > (since at time zone 'Europe/London')::date;
    end if;
  end if;
  foreach t in array array['settings', 'staff', 'people', 'pay', 'rates', 'clients', 'client_notes', 'jobs', 'money', 'payments', 'charges', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave',
    'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'withheld', 'reviews', 'todos', 'dones', 'passes', 'posts', 'seen', 'quals', 'kit', 'handovers', 'costs', 'alerts', 'log'] loop
    if only_these is null or t = any (only_these) then
      kept := private.cp_kept_back(t);
      by_what := case when t in ('tasks', 'notes', 'files', 'bills', 'materials', 'certs', 'log') then 'job_id' when t in ('answers', 'ticks') then 'bonus_id' else 'id' end;
      with_it := case when by_what = 'job_id' then jobs when by_what = 'bonus_id' then bonuses when t = 'clients' then clients when t = 'rates' then begun end;
      if kept is null then
        -- what people had changed about themselves before this went in was never sent to a device that had them already (private.cp_people_before). It is now, once
        from_then := case when t <> 'people' or since >= private.cp_kept_back_from() then since end;
        execute format('select coalesce(jsonb_agg(to_jsonb(x)) filter (where $1 is null or x.updated_at > $1 or x.%I = any ($2)), ''[]''::jsonb), count(*) from public.%I x', by_what, 'cp_' || t) into got, n using from_then, with_it;
      else
        select string_agg(format('y.%I', a.attname), ', ' order by a.attnum) into others from pg_catalog.pg_attribute a
          where a.attrelid = format('public.%I', 'cp_' || t)::regclass and a.attnum > 0 and not a.attisdropped and not a.attname = any (kept) and has_column_privilege(a.attrelid, a.attnum, 'select');
        -- on a device that was here before, what is there with a price is put right by being sent again without one. So is what is there without, once they may see it
        from_then := case when private.is_creator() or since >= private.cp_costs_from() then since end;
        execute format('select coalesce(jsonb_agg(to_jsonb(x) || coalesce(k.more, ''{}'')) filter (where $1 is null or x.updated_at > $1 or x.%I = any ($2)), ''[]''::jsonb), count(*) from (select %s from public.%I y) x left join private.cp_known($3, $4) k on k.id = x.id', by_what, others, 'cp_' || t)
          into got, n using from_then, with_it, t, case when with_it is null then from_then end;
      end if;
      if got <> '[]'::jsonb then found_rows := found_rows || jsonb_build_object(t, got); end if;
      counts := counts || jsonb_build_object(t, n);
    end if;
  end loop;
  -- a little is asked for twice, so that something being written as this was read is not missed
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts, 'has', jsonb_build_array('record_only'));
end $$;

commit;
