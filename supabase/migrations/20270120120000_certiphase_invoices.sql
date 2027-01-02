-- Invoices that are sent from the Certiphase section as a PDF: the day that each is to be paid by, what it says that it is for, whether the customer accounts for
-- the VAT themselves, and when they were last reminded of it.
--
-- An invoice at an agreed price is kept with the job's own figures (cp_money), and each one for a job by the hour is a row of its own (cp_charges), so both have them.
--
-- Two more things that were known to nobody: which of the quotes and invoices of a build are a job's, as a build can be several jobs here and a quote is only for one
-- of them, and when a client was last asked about a certificate that is due again.
--
-- No row that is there is changed. It can be run twice. An app from before this goes on as it did: what it sends says nothing of these, and what was put in stays.

begin;

-- Each of the two is held for a moment to be given its columns. They are waited for a little at a time, so that nobody's phone is kept waiting behind this
do $$
declare
  was text := current_setting('lock_timeout');
begin
  perform set_config('lock_timeout', '3s', true);
  for i in 1..60 loop
    begin
      lock table public.cp_staff in access exclusive mode;
      lock table public.cp_money, public.cp_charges, public.cp_certs in access exclusive mode nowait;
      exit;
    exception when lock_not_available then
      perform pg_sleep(0.1);
    end;
  end loop;
  perform set_config('lock_timeout', was, true);
end $$;

alter table public.cp_money
  add column if not exists due_on date,
  /** What the invoice says that it is for. Empty: what the job is called. */
  add column if not exists invoice_words text not null default '' check (length(invoice_words) <= 2000),
  /** Out of a hundred: the VAT that the customer accounts for to HMRC themselves, which is not in what they pay. Nothing, where there is none of that. */
  add column if not exists reverse_rate numeric(5, 2) check (reverse_rate between 0 and 100),
  /** The day they were last reminded of it. */
  add column if not exists reminded_on date,
  /** What was quoted and invoiced for it on its build, by the ids of the quotes. Only the app looks at these. */
  add column if not exists papers text[] not null default '{}' check (cardinality(papers) <= 200);
alter table public.cp_charges
  add column if not exists due_on date,
  add column if not exists words text not null default '' check (length(words) <= 2000),
  add column if not exists reverse_rate numeric(5, 2) check (reverse_rate between 0 and 100),
  add column if not exists reminded_on date;
/** The day that the client was last asked about having it done again. */
alter table public.cp_certs add column if not exists asked_on date;

-- as it was, and it says that there is a place for all this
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
  foreach t in array array['settings', 'staff', 'people', 'pay', 'rates', 'clients', 'client_notes', 'jobs', 'money', 'payments', 'charges', 'tasks', 'scenes', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave',
    'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'withheld', 'reviews', 'todos', 'dones', 'passes', 'posts', 'seen', 'quals', 'kit', 'handovers', 'costs', 'alerts', 'log'] loop
    if only_these is null or t = any (only_these) then
      kept := private.cp_kept_back(t);
      by_what := case when t in ('tasks', 'scenes', 'notes', 'files', 'bills', 'materials', 'certs', 'log') then 'job_id' when t in ('answers', 'ticks') then 'bonus_id' else 'id' end;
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
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts, 'has', jsonb_build_array('record_only', 'scenes', 'invoices'));
end $$;

commit;
