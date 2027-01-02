-- One number for a job, wherever anything about it is made, and papers that both halves of the app have:
--
--   job numbers   a build in EProject, a job in Certiphase and a quote that is not a job yet all take theirs from the one series. A build and the job that it is
--                 have the same one, and a job that comes of a quote keeps the quote's. What a quote or an invoice is numbered is its own, as before
--   papers        an engineer who has both apps can make quotes and invoices in Certiphase as well, as they can in EProject, unless the creator says otherwise
--   reports       a job report that has been made is kept with the job
--
-- The quotes that are there are given a job number each, and nothing else of what is there is changed. It can be run twice. An app from before this goes on as it did.

begin;

-- They are held for a moment to be given their columns and their rules. They are waited for a little at a time, so that nobody's phone is kept waiting behind this
do $$
declare
  was text := current_setting('lock_timeout');
begin
  perform set_config('lock_timeout', '3s', true);
  for i in 1..60 loop
    begin
      lock table public.cp_staff in access exclusive mode;
      lock table public.cp_jobs, public.cp_clients, public.cp_money, public.cp_charges, public.cp_payments, public.cp_quotes, public.cp_files in access exclusive mode nowait;
      lock table public.jobs in share row exclusive mode nowait;
      exit;
    exception when lock_not_available then
      perform pg_sleep(0.1);
    end;
  end loop;
  perform set_config('lock_timeout', was, true);
end $$;

-- ───────────────────────── one number for a job ─────────────────────────

/** The job number of each build in EProject, by the company that it belongs to. It is kept here so that a build has the same one whichever device asks first, and so that none is given out twice. */
create table if not exists private.job_numbers (
  firm_id uuid not null references public.firms (id) on delete cascade,
  build text not null,
  number text not null check (length(number) between 1 and 40),
  at timestamptz not null default now(),
  primary key (firm_id, build)
);
create index if not exists job_numbers_number on private.job_numbers (firm_id, upper(number));
/** Where the numbers of a company without Certiphase have got to. Each year begins again. */
create table if not exists private.job_counts (firm_id uuid not null references public.firms (id) on delete cascade, year int not null, next int not null default 1, primary key (firm_id, year));
revoke all on private.job_numbers, private.job_counts from anon, authenticated;

/** The job that a quote is for goes by this, before there is one and after. */
alter table public.cp_quotes add column if not exists job_no text not null default '' check (length(job_no) <= 40);
create index if not exists cp_quotes_job_no on public.cp_quotes (upper(job_no));

/** The next job number. Two people asking at once are given one each. One that is on a job, on a build or on a quote already is stepped over. */
create or replace function private.cp_number() returns text language plpgsql security definer set search_path = '' as $$
declare
  s public.cp_settings;
  this_year int := extract(year from now() at time zone 'Europe/London')::int;
  firm uuid := private.creators_firm();
  n int;
  made text;
begin
  select * into s from public.cp_settings for update;
  n := case when s.job_year and s.job_restart and s.job_counted <> this_year then 1 else s.job_next end;
  loop
    made := s.job_prefix || case when s.job_year then to_char(this_year % 100, 'FM00') || '-' else '' end || lpad(n::text, greatest(s.job_digits, length(n::text)), '0');
    exit when not exists (select 1 from public.cp_jobs j where upper(j.number) = upper(made))
      and not exists (select 1 from public.cp_quotes q where upper(q.job_no) = upper(made))
      and not exists (select 1 from private.job_numbers b where b.firm_id = firm and upper(b.number) = upper(made));
    n := n + 1;
  end loop;
  update public.cp_settings set job_next = n + 1, job_counted = this_year where id = s.id;
  return made;
end $$;

/** What a build says that its job number is. Nothing, where it does not say. */
create or replace function private.job_said(x jsonb) returns text language sql immutable set search_path = '' as $$
  select coalesce(btrim(left(regexp_replace(case when jsonb_typeof(x -> 'ref') = 'string' then x ->> 'ref' else '' end, '\s+', ' ', 'g'), 40)), '')
$$;

/**
 * The job numbers of these builds, each of which is given one if it has none: the one that it says, or that of the job that it is in Certiphase, or the next. The
 * same is given however often it is asked for, and whether or not the build has been saved in the account yet.
 */
create or replace function public.job_numbers(builds text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  firm uuid := private.my_firm();
  own boolean := firm = private.creators_firm() and exists (select 1 from public.cp_settings);
  this_year int := extract(year from now() at time zone 'Europe/London')::int;
  one text;
  made text;
  n int;
  got jsonb := '{}';
begin
  if firm is null then raise exception 'There is no company to number this for.' using errcode = '42501'; end if;
  if cardinality(builds) > 500 then raise exception 'That is too many at once.'; end if;
  -- two devices that ask for the same build at the same moment
  perform pg_advisory_xact_lock(hashtextextended('job numbers ' || firm, 0));
  for one in select x.b from unnest(builds) with ordinality x(b, i) where x.b ~ '^[A-Za-z0-9_-]{1,80}$' group by x.b order by min(x.i) loop
    made := (select b.number from private.job_numbers b where b.firm_id = firm and b.build = one);
    if made is null then
      made := coalesce(
        nullif((select private.job_said(j.data) from public.jobs j where j.firm_id = firm and j.id = one), ''),
        case when own then (select j.number from public.cp_jobs j where j.eproject = one order by j.created_at, j.id limit 1) end);
      if made is null and own then made := private.cp_number(); end if;
      while made is null loop
        insert into private.job_counts as c (firm_id, year, next) values (firm, this_year, 2) on conflict (firm_id, year) do update set next = c.next + 1 returning c.next - 1 into n;
        made := 'J-' || to_char(this_year % 100, 'FM00') || '-' || lpad(n::text, greatest(4, length(n::text)), '0');
        if exists (select 1 from private.job_numbers b where b.firm_id = firm and upper(b.number) = upper(made)) then made := null; end if;
      end loop;
      insert into private.job_numbers (firm_id, build, number) values (firm, one, made);
    end if;
    got := got || jsonb_build_object(one, made);
  end loop;
  return got;
end $$;
revoke all on function public.job_numbers(text[]) from public, anon;
grant execute on function public.job_numbers(text[]) to authenticated;

/** A build has been saved with its job number on it, which may be one that somebody has typed. The job that it is in Certiphase goes by the same one, so it is changed there as well. */
create or replace function private.job_numbered() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  is_now text := private.job_said(new.data);
  was text := '';
begin
  if tg_op = 'UPDATE' then
    was := private.job_said(old.data);
    if is_now = was then return null; end if;
  end if;
  if is_now = '' or new.deleted_at is not null then return null; end if;
  begin
    insert into private.job_numbers as b (firm_id, build, number) values (new.firm_id, new.id, is_now) on conflict (firm_id, build) do update set number = excluded.number where b.number <> excluded.number;
    if was <> '' and new.firm_id = private.creators_firm() then
      update public.cp_jobs j set number = is_now
        where j.eproject = new.id and upper(j.number) = upper(was) and not exists (select 1 from public.cp_jobs k where k.id <> j.id and upper(k.number) = upper(is_now));
    end if;
  exception when others then
    -- nobody's work is turned away for the sake of this
    raise warning 'The job number of build % was not kept: %', new.id, sqlerrm;
  end;
  return null;
end $$;
create or replace trigger job_numbered after insert or update on public.jobs for each row execute function private.job_numbered();

-- the ones that say already what theirs is
insert into private.job_numbers (firm_id, build, number) select j.firm_id, j.id, private.job_said(j.data) from public.jobs j where j.deleted_at is null and private.job_said(j.data) <> '' on conflict do nothing;

-- as it was, and one that is for a build takes the number that the build has
create or replace function private.cp_job_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  said timestamptz := new.finished_at;
  kept public.cp_jobs;
  last public.cp_log;
  back boolean := false;
begin
  if tg_op = 'INSERT' then
    new.number := btrim(coalesce(new.number, ''));
    -- one that is for a build is the same job as it is there, and goes by the same number. A second job on that build has a number of its own
    if new.number = '' and new.eproject is not null then
      select n.number into new.number from private.job_numbers n
        where n.firm_id = private.creators_firm() and n.build = new.eproject and not exists (select 1 from public.cp_jobs j where upper(j.number) = upper(n.number));
    end if;
    if coalesce(new.number, '') = '' then new.number := private.cp_number(); end if;
    new.returns := 0;
  else
    if new.status is distinct from old.status then
      last := private.cp_last_change(new.id, old.status);
      back := private.cp_sets_back(last, old.status, old.finished_by, new.status);
    elsif pg_trigger_depth() = 1 and auth.uid() is not null then
      -- it is counted here, as a job is said to need another visit. Sent with one that stands as it did, it is nothing new
      new.returns := old.returns;
    end if;
    if not private.cp_free() then
      -- somebody on the job can say how it stands, and nothing else about it. What they have just changed they can set back, whatever it was
      if new.status is distinct from old.status and (old.status in ('closed', 'cancelled') or (new.status not in ('going', 'unfinished', 'finished') and not back)) then
        raise exception 'Only the creator can change that.';
      end if;
      kept := old;
      kept.status := new.status;
      kept.updated_at := new.updated_at;
      new := kept;
    end if;
    new.number := coalesce(nullif(btrim(new.number), ''), old.number);
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status in ('finished', 'closed') then
      if tg_op = 'INSERT' or old.finished_at is null then
        new.finished_at := least(coalesce(said, now()), now());
        new.finished_by := coalesce(new.finished_by, auth.uid());
      else
        new.finished_at := old.finished_at;
        new.finished_by := old.finished_by;
      end if;
    else
      new.finished_at := null;
      new.finished_by := null;
    end if;
    if tg_op = 'UPDATE' and current_setting('cp.as_it_was', true) is distinct from new.id::text then
      if back then
        new.returns := last.returns;
      elsif new.status = 'unfinished' then
        new.returns := new.returns + 1;
      elsif old.status = 'unfinished' and new.status = 'finished' and new.returns > 0 and old.returns > coalesce(last.returns, old.returns - 1)
        and exists (select 1 from public.cp_log l where l.job_id = new.id and l.what = 'status' and l.detail = 'unfinished' and l.created_at > now() - interval '2 hours') then
        -- said to be unfinished by mistake, and put right: nobody had to go back
        new.returns := new.returns - 1;
      end if;
    end if;
  end if;
  -- today, or the day that the creator says, and never one that is still to come
  new.closed_at := case when new.status = 'closed' then least(coalesce(new.closed_at, case when tg_op = 'UPDATE' then old.closed_at end, now()), now()) end;
  return new;
end $$;

/** A job has been given another number: the quotes for it go by that as well. */
create or replace function private.cp_job_renumbered() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.cp_quotes q set job_no = new.number where q.job_id = new.id and q.job_no <> new.number;
  return null;
end $$;
create or replace trigger e_number after update of number on public.cp_jobs for each row when (old.number is distinct from new.number) execute function private.cp_job_renumbered();

/** It gets its number as it goes in, and the number of its job: that of the job it is for, or the one it has been said to be for, or the next. One that was deleted is not given out again. */
create or replace function private.cp_quote_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  this_year int := extract(year from now() at time zone 'Europe/London')::int;
  n int;
begin
  new.number := btrim(coalesce(new.number, ''));
  if new.number = '' and tg_op = 'UPDATE' then new.number := old.number; end if;
  while new.number = '' loop
    insert into private.cp_quote_counts as c (year, next) values (this_year, 2) on conflict (year) do update set next = c.next + 1 returning c.next - 1 into n;
    new.number := 'CQ-' || to_char(this_year % 100, 'FM00') || '-' || lpad(n::text, greatest(4, length(n::text)), '0');
    if exists (select 1 from public.cp_quotes q where upper(q.number) = upper(new.number)) then new.number := ''; end if;
  end loop;
  new.job_no := btrim(coalesce(new.job_no, ''));
  if new.job_id is not null then new.job_no := coalesce((select j.number from public.cp_jobs j where j.id = new.job_id), new.job_no); end if;
  if new.job_no = '' and tg_op = 'UPDATE' then new.job_no := old.job_no; end if;
  if new.job_no = '' then new.job_no := private.cp_number(); end if;
  return new;
end $$;

-- the quotes that are there already, in the order that they were made
do $$
declare
  one uuid;
begin
  for one in select q.id from public.cp_quotes q where q.job_no = '' order by q.created_at, q.id loop
    update public.cp_quotes set job_no = '' where id = one;
  end loop;
end $$;

-- ───────────────────────── who can make quotes and invoices ─────────────────────────

/** Whether they can make quotes and invoices here. It only says anything of an engineer who has both apps: those can, unless the creator has said not. */
alter table public.cp_staff add column if not exists papers boolean not null default true;
/** Who made the invoice, on a job at an agreed price. */
alter table public.cp_money add column if not exists billed_by uuid references public.cp_staff (id) on delete set null;

/** Whoever can write quotes and invoices here: the creator, and the engineers of the company who have EProject as well, where they see and make them already. */
create or replace function private.cp_writes() returns boolean language sql stable security definer set search_path = '' as $$
  select private.cp_id() is not null and (private.is_creator() or exists (
    select 1 from public.profiles p join public.cp_staff s on s.id = p.id
    where p.id = auth.uid() and p.role = 'engineer' and p.firm_id = private.creators_firm() and s.papers))
$$;
revoke all on function private.cp_writes() from public, anon;
grant execute on function private.cp_writes() to authenticated, service_role;

-- as it was, and whether somebody can make them is for the creator to say
create or replace function private.cp_staff_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = new.id;
  if tg_op = 'INSERT' then
    -- somebody with an account of their own is only put on it by the server, once the creator has been told whose it is
    if auth.uid() is not null and (p.role = 'customer' or (p.role = 'engineer' and p.firm_id is distinct from private.my_firm())) then
      raise exception 'This person already has a separate account in the app, outside your company, so they cannot be added here.';
    end if;
    new.name := coalesce(nullif(new.name, ''), left(p.name, 120));
    new.phone := coalesce(nullif(new.phone, ''), p.phone);
  elsif not private.cp_free() then
    -- your own number and picture are yours to change, and the rest is the creator's
    new.name := old.name;
    new.title := old.title;
    new.colour := old.colour;
    new.active := old.active;
    new.above := old.above;
    new.papers := old.papers;
    -- everybody can open what goes beside a name
    if new.photo is distinct from old.photo and not starts_with(new.photo, 'staff/' || old.id || '/') then raise exception 'You do not have permission to use that picture.'; end if;
  end if;
  new.id := coalesce(old.id, new.id);
  new.boss := p.role = 'creator';
  if new.boss then new.active := p.status = 'active'; end if;
  if new.above is not null and (tg_op = 'INSERT' or new.above is distinct from old.above) then
    if new.boss or exists (select 1 from public.cp_staff s where s.id = new.above and s.boss) then
      -- the creator is above everybody as it is, and nobody is above them
      new.above := null;
    elsif new.above = new.id or new.above in (select private.cp_below(new.id)) then
      raise exception 'Somebody cannot report to a person who is below them.';
    end if;
  end if;
  return new;
end $$;

-- what they made, and what is for a job that they are on
drop policy if exists "see the quotes that are yours or for your jobs" on public.cp_quotes;
create policy "see the quotes that are yours or for your jobs" on public.cp_quotes for select to authenticated
  using ((select private.cp_writes()) and (by_id = (select private.cp_id()) or job_id in (select private.cp_mine())));
drop policy if exists "make a quote" on public.cp_quotes;
create policy "make a quote" on public.cp_quotes for insert to authenticated
  with check ((select private.cp_writes()) and by_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine())));
drop policy if exists "change a quote that you made" on public.cp_quotes;
create policy "change a quote that you made" on public.cp_quotes for update to authenticated
  using ((select private.cp_writes()) and by_id = (select private.cp_id())) with check (by_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine())));
drop policy if exists "take away a quote that you made" on public.cp_quotes;
create policy "take away a quote that you made" on public.cp_quotes for delete to authenticated using ((select private.cp_writes()) and by_id = (select private.cp_id()));

-- who it is for: somebody who is on the books already, or somebody new
drop policy if exists "see who a quote can be for" on public.cp_clients;
create policy "see who a quote can be for" on public.cp_clients for select to authenticated using ((select private.cp_writes()));
drop policy if exists "add who a quote is for" on public.cp_clients;
create policy "add who a quote is for" on public.cp_clients for insert to authenticated with check ((select private.cp_writes()));

-- a job that is put in to be invoiced, or that comes of a quote of theirs. Put in by mistake, it can be taken out again
drop policy if exists "put in a job of your own" on public.cp_jobs;
create policy "put in a job of your own" on public.cp_jobs for insert to authenticated
  with check ((select private.cp_writes()) and by_id = (select private.cp_id()) and staff = array[(select private.cp_id())]);
drop policy if exists "take out a job that you have just put in" on public.cp_jobs;
create policy "take out a job that you have just put in" on public.cp_jobs for delete to authenticated
  using ((select private.cp_writes()) and by_id = (select private.cp_id()) and staff = array[(select private.cp_id())] and created_at > now() - interval '1 hour');

drop policy if exists "see what your jobs are charged at" on public.cp_money;
create policy "see what your jobs are charged at" on public.cp_money for select to authenticated using ((select private.cp_writes()) and id in (select private.cp_mine()));
drop policy if exists "price a job of yours" on public.cp_money;
create policy "price a job of yours" on public.cp_money for insert to authenticated with check ((select private.cp_writes()) and id in (select private.cp_mine()));
drop policy if exists "invoice a job of yours" on public.cp_money;
create policy "invoice a job of yours" on public.cp_money for update to authenticated
  using ((select private.cp_writes()) and id in (select private.cp_mine())) with check (id in (select private.cp_mine()));
drop policy if exists "see the invoices of your jobs" on public.cp_charges;
create policy "see the invoices of your jobs" on public.cp_charges for select to authenticated using ((select private.cp_writes()) and job_id in (select private.cp_mine()));
drop policy if exists "see what has been paid for your jobs" on public.cp_payments;
create policy "see what has been paid for your jobs" on public.cp_payments for select to authenticated using ((select private.cp_writes()) and job_id in (select private.cp_mine()));

/**
 * What whoever is not the creator can say of what a job is charged at: the price, and the invoice for it, where it is at an agreed price. How it is charged, what has
 * been paid and what the creator has noted are not theirs to change, and nor is an invoice that somebody else made.
 */
create or replace function private.cp_money_mine() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    if tg_op = 'INSERT' then
      new.basis := 'price';
      new.rate_pence := null;
      new.markup := null;
      new.vat_rate := null;
      new.paid_on := null;
      new.notes := '';
    else
      if old.basis = 'hourly' then raise exception 'This job is charged by the hour, so its invoices are made by the creator.'; end if;
      if old.invoiced_on is not null and old.billed_by is distinct from auth.uid() then raise exception 'Only whoever made this invoice, or the creator, can change it.'; end if;
      new.basis := old.basis;
      new.rate_pence := old.rate_pence;
      new.markup := old.markup;
      new.vat_rate := old.vat_rate;
      new.paid_on := old.paid_on;
      new.notes := old.notes;
      -- it has been paid, some of it at least: it is what the customer paid for
      if new.invoiced_on is null and old.invoiced_on is not null and exists (select 1 from public.cp_payments p where p.job_id = old.id) then raise exception 'There is a payment for this invoice, so only the creator can delete it.'; end if;
    end if;
  end if;
  if new.invoiced_on is null then
    new.billed_by := null;
  elsif tg_op = 'INSERT' or old.invoiced_on is null then
    new.billed_by := auth.uid();
  else
    new.billed_by := old.billed_by;
  end if;
  return new;
end $$;
create or replace trigger b_guard before insert or update on public.cp_money for each row execute function private.cp_money_mine();

/** The creator is told of what somebody else has made. */
create or replace function private.cp_paper_made() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  j public.cp_jobs;
begin
  if auth.uid() is null or private.is_creator() then return null; end if;
  if tg_table_name = 'cp_quotes' then
    perform private.cp_tell_boss('quote', 'Quote ' || new.number || ' made by ' || private.cp_first(auth.uid()), concat_ws(' · ', new.job_no, nullif(new.title, '')), 'documents', new.id);
  elsif new.invoiced_on is not null and (tg_op = 'INSERT' or old.invoiced_on is null) then
    select * into j from public.cp_jobs where id = new.id;
    perform private.cp_tell_boss('invoice', 'Invoice ' || coalesce(nullif(new.invoice_number, ''), j.number) || ' made by ' || private.cp_first(auth.uid()), concat_ws(' · ', j.number, nullif(j.title, '')), 'job', j.id);
  end if;
  return null;
end $$;
create or replace trigger f_told after insert on public.cp_quotes for each row execute function private.cp_paper_made();
create or replace trigger f_told after insert or update of invoiced_on on public.cp_money for each row execute function private.cp_paper_made();
/** And is not told of one that has gone again. */
create or replace function private.cp_quote_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.cp_alerts a where a.kind = 'quote' and a.ref = old.id;
  return null;
end $$;
create or replace trigger g_gone after delete on public.cp_quotes for each row execute function private.cp_quote_gone();

-- ───────────────────────── reports ─────────────────────────

/** A report that has been made on a job is one of its documents. */
do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint c where c.conrelid = 'public.cp_files'::regclass and c.conname = 'cp_files_kind_check' and pg_catalog.pg_get_constraintdef(c.oid) like '%''report''%') then
    alter table public.cp_files drop constraint if exists cp_files_kind_check;
    alter table public.cp_files add constraint cp_files_kind_check check (kind in ('photo', 'before', 'during', 'after', 'signature', 'certificate', 'drawing', 'invoice', 'receipt', 'payslip', 'contract', 'policy', 'safety', 'training', 'sick', 'other', 'report'));
  end if;
end $$;

-- ───────────────────────── what goes to each device ─────────────────────────

-- as they were, with what the creator has noted about the money of a job: it is theirs alone, now that the rest of that is not
create or replace function private.cp_kept_back(t text) returns text[] language sql immutable set search_path = '' as $$
  select case t when 'bills' then array['net_pence', 'vat_pence'] when 'materials' then array['pence'] when 'pay' then array['cost_pence'] when 'rates' then array['cost_pence'] when 'settings' then array['data', 'costs_from'] when 'money' then array['notes'] end
$$;
create or replace function private.cp_known(t text, since timestamptz) returns table (id uuid, more jsonb) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := private.cp_id();
  boss boolean := private.is_creator();
  seen boolean := boss or private.cp_costs_seen();
begin
  if me is null then return; end if;
  if t = 'bills' then
    return query select b.id, case when seen or b.by_id = me then jsonb_build_object('net_pence', b.net_pence, 'vat_pence', b.vat_pence)
        else case when b.net_pence is null then '{"net_pence": null}'::jsonb else '{}' end || case when b.vat_pence is null then '{"vat_pence": null}'::jsonb else '{}' end end
      from public.cp_bills b where (since is null or b.updated_at > since) and (boss or b.by_id = me or b.job_id in (select private.cp_mine()));
  elsif t = 'materials' then
    return query select m.id, case when seen or m.by_id = me or m.pence is null then jsonb_build_object('pence', m.pence) else '{}' end
      from public.cp_materials m where (since is null or m.updated_at > since) and (boss or m.job_id in (select private.cp_mine()));
  elsif t = 'settings' then
    return query select s.id, jsonb_build_object('data', case when boss then s.data else s.data - 'left' end) from public.cp_settings s where since is null or s.updated_at > since;
  elsif boss and t = 'pay' then
    return query select p.id, jsonb_build_object('cost_pence', p.cost_pence) from public.cp_pay p where since is null or p.updated_at > since;
  elsif boss and t = 'rates' then
    return query select r.id, jsonb_build_object('cost_pence', r.cost_pence) from public.cp_rates r where since is null or r.updated_at > since;
  elsif boss and t = 'money' then
    return query select m.id, jsonb_build_object('notes', m.notes) from public.cp_money m where since is null or m.updated_at > since;
  end if;
end $$;

-- as it was, with whether they can make quotes and invoices, and a place for the rest of this. What is charged for a job goes with the job where somebody is put on it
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
  todos uuid[];
  -- what goes with something else that has changed, and which column says so
  with_it uuid[];
  by_what text;
begin
  if private.cp_id() is null then raise exception 'You do not have access to Certiphase.' using errcode = '42501'; end if;
  -- Somebody who is put on a job is to have what has been on it for a while, and who it is for, and none of that has changed. A device asks for a table again
  -- where it has more or fewer of it than there are, but moved from one job to another as much can have gone as has come, and until this they then had a job with
  -- no client, no notes and nothing to do on it. So all that is on a job goes with it when the job has changed, and the same for what a team shares of a
  -- bonus. A rate is theirs to see from its day. The creator sees everything at all times, but for what has to do with a private task, which goes the same way for everybody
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
  if since is not null then select array_agg(x.id) into todos from public.cp_todos x where x.updated_at > cp_pull.since; end if;
  foreach t in array array['settings', 'staff', 'people', 'pay', 'rates', 'clients', 'client_notes', 'jobs', 'money', 'payments', 'charges', 'tasks', 'scenes', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave',
    'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'withheld', 'reviews', 'todos', 'dones', 'passes', 'posts', 'seen', 'quals', 'kit', 'handovers', 'costs', 'alerts', 'log', 'quotes'] loop
    if only_these is null or t = any (only_these) then
      kept := private.cp_kept_back(t);
      by_what := case when t in ('tasks', 'scenes', 'notes', 'files', 'bills', 'materials', 'certs', 'log', 'payments', 'charges', 'quotes') then 'job_id' when t in ('answers', 'ticks') then 'bonus_id' when t in ('dones', 'passes') then 'todo_id' else 'id' end;
      with_it := case when by_what = 'job_id' then jobs when by_what = 'bonus_id' then bonuses when by_what = 'todo_id' then todos when t = 'clients' then clients when t = 'money' then jobs when t = 'rates' then begun end;
      if kept is null then
        -- what people had changed about themselves before this went in was never sent to a device that had them already (private.cp_people_before). It is now, once
        from_then := case when t <> 'people' or since >= private.cp_kept_back_from() then since end;
        execute format('select coalesce(jsonb_agg(to_jsonb(x)) filter (where $1 is null or x.updated_at > $1 or x.%I = any ($2)%s), ''[]''::jsonb), count(*) from public.%I x', by_what, case t when 'files' then ' or x.todo_id = any ($3)' else '' end, 'cp_' || t) into got, n using from_then, with_it, todos;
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
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'papers', private.cp_writes(), 'rows', found_rows, 'counts', counts, 'has', jsonb_build_array('record_only', 'scenes', 'invoices', 'own_tasks', 'ranks', 'quotes', 'numbers'));
end $$;

commit;

-- ───────────────────────── closing off what the creator has noted ─────────────────────────

-- As with what things cost (20270114120000): it only comes with public.cp_pull from here on, which has been in for long enough to have answered whoever asked before it
do $$
declare
  others text;
begin
  if has_column_privilege('authenticated', 'public.cp_money', 'notes', 'select') then
    if exists (select 1 from public.cp_money) then perform pg_sleep(10); end if;
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into others from pg_catalog.pg_attribute a
      where a.attrelid = 'public.cp_money'::regclass and a.attnum > 0 and not a.attisdropped and a.attname <> 'notes';
    execute 'revoke select on public.cp_money from authenticated';
    execute format('grant select (%s) on public.cp_money to authenticated', others);
  end if;
end $$;
