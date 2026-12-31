-- What the Certiphase section still wanted of its database:
--
--   what things cost   is the creator's, unless they say that everybody may see it, and so are private notes about a client, and the bonuses that are not to be given
--   invoices           keep their scans when the job that they were on is deleted
--   expenses           the VAT that was in one, and the day that it was paid
--   pay                a rate holds from a day, so that a new one does not change what has been worked already
--   taking back        what was pressed or said by mistake leaves things as they were
--   messages           go when what they were about goes
--   off a job          what somebody has done and paid for on it is still theirs to finish, send in and put right
--   on another job     their phone is sent what has been on it for a while, and who it is for
--
-- No row that is there is changed: what has a new place is copied to it, and stays where it was as well. It can be run twice. An app from before this goes
-- on as it did: what it sends without something it was not told of keeps what was there.
--
-- It goes in in two steps, the second at the very end, where it says why. So it begins and commits for itself: `supabase db push` sends a file that commits
-- one statement at a time, and all but what is held together like this would be there for people to run into half done.

begin;

-- ───────────────────────── all of it at once ─────────────────────────

-- The tables are taken together, or let go of again and asked for a moment later. Taken one at a time, this and somebody's phone could each hold what the
-- other was waiting for, and one of the two would be thrown out. Nobody gets anywhere without the first one, so the only thing that is waited for is that
-- whatever is being asked for has been answered
do $$
declare
  was text := current_setting('lock_timeout');
begin
  perform set_config('lock_timeout', '3s', true);
  for i in 1..60 loop
    begin
      lock table public.cp_staff in access exclusive mode;
      lock table public.cp_settings, public.cp_people, public.cp_pay, public.cp_clients, public.cp_jobs, public.cp_visits, public.cp_times, public.cp_notes, public.cp_files, public.cp_bills,
        public.cp_materials, public.cp_leave, public.cp_bonuses, public.cp_answers, public.cp_ticks, public.cp_awards, public.cp_reviews, public.cp_todos, public.cp_dones, public.cp_passes,
        public.cp_posts, public.cp_seen, public.cp_kit, public.cp_handovers, public.cp_costs, public.cp_alerts, public.cp_log, public.feedback, public.requests
        in access exclusive mode nowait;
      exit;
    exception when lock_not_available then
      perform pg_sleep(0.1);
    end;
  end loop;
  perform set_config('lock_timeout', was, true);
end $$;

-- ───────────────────────── what is new ─────────────────────────

/** What the creator writes down about a client for nobody else. It goes by the client's own mark, and with them. What is under the client itself is for whoever goes there. */
create table if not exists public.cp_client_notes (
  id uuid primary key references public.cp_clients (id) on delete cascade,
  notes text not null default '' check (length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** What somebody is paid for an hour, and what that hour costs the company, from a day on. It holds until the next one begins. */
create table if not exists public.cp_rates (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  from_on date not null,
  hour_pence int not null default 0 check (hour_pence between 0 and 1000000),
  cost_pence int not null default 0 check (cost_pence between 0 and 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, from_on)
);

/** A bonus that somebody has earned and is not to be given: the scheme, and the day that its period began. */
create table if not exists public.cp_withheld (
  id uuid primary key default gen_random_uuid(),
  bonus_id uuid not null references public.cp_bonuses (id) on delete cascade,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  from_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bonus_id, staff_id, from_on)
);
create index if not exists cp_withheld_staff on public.cp_withheld (staff_id);

alter table public.cp_costs
  /** The VAT in what was paid. Nothing: nobody has said, and it is worked out where it is wanted. */
  add column if not exists vat_pence int check (vat_pence between 0 and pence),
  /** The day that it was paid to whoever is owed it. Nothing, for one that is not paid, or that was before this was kept. */
  add column if not exists paid_on date;

/** The day that a scheme was switched off. */
alter table public.cp_bonuses add column if not exists off_on date;

/** How a job stood before, and how often somebody had had to go back to it by then, so that what is pressed by mistake can be set back to just that. */
alter table public.cp_log
  add column if not exists was text,
  add column if not exists returns int;

create index if not exists cp_alerts_ref on public.cp_alerts (ref);

do $$
declare
  t text;
begin
  foreach t in array array['client_notes', 'rates', 'withheld'] loop
    execute format('alter table public.%I enable row level security', 'cp_' || t);
    execute format('revoke all on public.%I from anon, authenticated', 'cp_' || t);
    execute format('grant all on public.%I to service_role', 'cp_' || t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', 'cp_' || t);
    execute format('create index if not exists %I on public.%I (updated_at)', 'cp_' || t || '_updated_at_idx', 'cp_' || t);
    execute format('create or replace trigger a_touch before insert or update on public.%I for each row execute function private.cp_touch()', 'cp_' || t);
    execute format('drop policy if exists "the creator does as they like" on public.%I', 'cp_' || t);
    execute format('create policy "the creator does as they like" on public.%I for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()))', 'cp_' || t);
  end loop;
end $$;

-- as with the rate on their profile: they see their own, once the creator has chosen to show it to them. One from a day that is still to come is the
-- creator's to tell them of
drop policy if exists "see your own rates if they are shown" on public.cp_rates;
create policy "see your own rates if they are shown" on public.cp_rates for select to authenticated
  using (staff_id = (select private.cp_id()) and from_on <= (now() at time zone 'Europe/London')::date and exists (select 1 from public.cp_pay p where p.id = staff_id and p.shown));

-- what somebody is paid now has been their rate since they started. Nothing that has been worked already comes to anything else by it
insert into public.cp_rates (staff_id, from_on, hour_pence, cost_pence)
  select p.id, coalesce(m.started_on, (s.created_at at time zone 'Europe/London')::date), p.hour_pence, p.cost_pence
  from public.cp_pay p join public.cp_staff s on s.id = p.id left join public.cp_people m on m.id = p.id
  where (p.hour_pence > 0 or p.cost_pence > 0) and not exists (select 1 from public.cp_rates r where r.staff_id = p.id);

-- ───────────────────────── off a job, with something of theirs on it ─────────────────────────

-- Somebody is taken off a job by the creator, or along with their booking when that is moved or goes from the calendar. Until this they could then not clock out of
-- it, or in to anything else, or send the hours in, or put an expense or an invoice of their own for it right

/** Whether something of theirs is on that job already, and so may stay on it. */
create or replace function private.cp_is_on(what text, which uuid, job uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select case what
    when 'times' then exists (select 1 from public.cp_times x where x.id = which and x.job_id = job)
    when 'bills' then exists (select 1 from public.cp_bills x where x.id = which and x.job_id = job)
    when 'costs' then exists (select 1 from public.cp_costs x where x.id = which and x.job_id = job)
  end
$$;
alter policy "change them until they are agreed" on public.cp_times
  with check (staff_id = (select private.cp_id()) and state <> 'agreed' and (job_id is null or job_id in (select private.cp_mine()) or private.cp_is_on('times', id, job_id)));
alter policy "change yours until it is checked" on public.cp_bills
  with check (by_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine()) or private.cp_is_on('bills', id, job_id)));
alter policy "change it until it is decided" on public.cp_costs
  with check (staff_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine()) or private.cp_is_on('costs', id, job_id)));

/** The job, if they are on it. What somebody has done or paid for with no signal, before they were taken off the job, is kept without it: refused, it would be lost. */
create or replace function private.cp_job_of_mine(job uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select job where job in (select private.cp_mine())
$$;

-- as it was, with that
create or replace function private.cp_time_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    if new.starts > now() + interval '10 minutes' then raise exception 'The start time cannot be in the future.'; end if;
    if tg_op = 'INSERT' then
      new.job_id := private.cp_job_of_mine(new.job_id);
      new.state := case when new.state = 'sent' then 'sent' else 'open' end;
      new.query := '';
      new.agreed_by := null;
      new.agreed_at := null;
    else
      if new.state = 'agreed' then new.state := old.state; end if;
      new.staff_id := old.staff_id;
      new.query := case when new.state = 'sent' then '' else old.query end;
      new.agreed_by := old.agreed_by;
      new.agreed_at := old.agreed_at;
    end if;
  end if;
  if new.state = 'agreed' then
    if tg_op = 'INSERT' or old.state <> 'agreed' then
      if new.ends is null then raise exception 'This employee is still clocked in, so the entry cannot be approved yet.'; end if;
      new.agreed_by := auth.uid();
      new.agreed_at := now();
      new.query := '';
    end if;
  else
    new.agreed_by := null;
    new.agreed_at := null;
  end if;
  return new;
end $$;

-- ───────────────────────── what things cost ─────────────────────────

/** The columns that are not for everybody. What is in them is handed out by who is asking, in private.cp_known. */
create or replace function private.cp_kept_back(t text) returns text[] language sql immutable set search_path = '' as $$
  select case t when 'bills' then array['net_pence', 'vat_pence'] when 'materials' then array['pence'] when 'pay' then array['cost_pence'] when 'rates' then array['cost_pence'] when 'settings' then array['data', 'costs_from'] end
$$;

/** When it was last said otherwise whether employees see what things cost. */
alter table public.cp_settings add column if not exists costs_from timestamptz;
create or replace function private.cp_costs_told() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.data -> 'costs_seen' = 'true', false) <> coalesce(old.data -> 'costs_seen' = 'true', false) then new.costs_from := clock_timestamp(); end if;
  return new;
end $$;
create or replace trigger b_costs before update of data on public.cp_settings for each row execute function private.cp_costs_told();

/** Whether everybody may see what was paid for the materials on their jobs. They may not, until the creator has said so in the company's settings. */
create or replace function private.cp_costs_seen() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select s.data -> 'costs_seen' = 'true' from public.cp_settings s limit 1), false)
$$;

/**
 * What is not for everybody to read in a table, by the row that it belongs to: what was paid, what somebody's hour costs the company, and which bonuses are
 * not to be given. The creator has all of it. Anybody else has what is in a row that they put in themselves, and what was paid where they have been told that
 * they may. Where no price has been put down everybody is told that there is none, so that one that is left out altogether is known to be there.
 */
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
  end if;
end $$;

-- when this was first done, for public.cp_pull to go by: a device that was here before then has prices on it, which were sent to it with everything else. It is
-- put a minute ahead for now, for whoever is being answered as this goes in, and set right at the end
do $$
begin
  if to_regprocedure('private.cp_kept_back_from()') is null then
    execute format('create function private.cp_kept_back_from() returns timestamptz language sql immutable set search_path = '''' as $f$ select %L::timestamptz $f$', clock_timestamp() + interval '1 minute');
  end if;
end $$;

/** What a device has been sent since goes by who may see what now. Before that, it does not. */
create or replace function private.cp_costs_from() returns timestamptz language sql stable security definer set search_path = '' as $$
  select greatest(private.cp_kept_back_from(), (select s.costs_from from public.cp_settings s limit 1))
$$;

/** A price that somebody was not told of comes back from an older app as nothing, with the rest of the line. That does not take it away. */
create or replace function private.cp_material_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.pence is null and old.by_id is distinct from auth.uid() and not private.cp_free() then new.pence := old.pence; end if;
  return new;
end $$;
create or replace trigger b_guard before update on public.cp_materials for each row execute function private.cp_material_before();

/** The scans of what somebody put in themselves, or was paid back for, and all of them where everybody may see what things cost. */
create or replace function private.cp_scans() returns setof uuid language sql stable security definer set search_path = '' as $$
  select x from public.cp_bills b cross join lateral unnest(b.file_id || b.pages) x where b.by_id = private.cp_id() and x is not null
  union all
  select x from public.cp_costs c cross join lateral unnest(c.file_id || c.pages) x where c.staff_id = private.cp_id() and x is not null
  union all
  select f.id from public.cp_files f where f.kind in ('invoice', 'receipt') and (select private.cp_costs_seen())
$$;

/** Somebody else's scans that were on a line of somebody's own, and went from it as they changed or deleted it. They can put those back. */
create table if not exists private.cp_lent (
  file_id uuid not null references public.cp_files (id) on delete cascade,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  primary key (file_id, staff_id)
);
revoke all on private.cp_lent from public, anon, authenticated;

/**
 * The scans that somebody may put on an expense or an invoice of their own, out of those that they ask for: what they added themselves, what is on it already,
 * and what was on one of theirs before. What is on a line of theirs they can open, and everybody is sent the marks of the scans that are on an invoice of
 * somebody else's: with one of those on a line of their own they would read there what it came to.
 */
create or replace function private.cp_own_scans(ids uuid[], had uuid[]) returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x order by n), '{}') from unnest(ids) with ordinality u (x, n)
  where x = any (had) or exists (select 1 from public.cp_files f where f.id = x and (f.by_id = auth.uid() or f.kind not in ('invoice', 'receipt')))
    or exists (select 1 from private.cp_lent l where l.file_id = x and l.staff_id = auth.uid())
$$;
create or replace function private.cp_scans_off() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    insert into private.cp_lent (file_id, staff_id)
      select f.id, auth.uid() from public.cp_files f where f.id = any (old.file_id || old.pages) and f.by_id is distinct from auth.uid() and f.kind in ('invoice', 'receipt')
      on conflict do nothing;
  end if;
  return null;
end $$;
create or replace trigger cp_scans_off after delete or update of file_id, pages on public.cp_bills for each row execute function private.cp_scans_off();
create or replace trigger cp_scans_off after delete or update of file_id, pages on public.cp_costs for each row execute function private.cp_scans_off();

-- as it was, but that a scan of an invoice or a receipt says what things cost as plainly as the figures do
alter policy "see what is on your jobs, what is yours, and what is for everybody" on public.cp_files using (
  not hidden and ((job_id in (select private.cp_mine()) and (kind not in ('invoice', 'receipt') or by_id = (select private.cp_id()) or id in (select private.cp_scans())))
    or staff_id = (select private.cp_id()) or (job_id is null and staff_id is null and (select private.cp_id()) is not null)));

-- as it was, with the same said of the scan itself. One that has been deleted is still kept for some days, with no line to say what it was: that is for nobody but
-- whoever sent it
create or replace function private.cp_file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  part text[] := string_to_array(path, '/');
  me uuid := private.cp_id();
begin
  if me is null or array_length(part, 1) <> 3 then return false; end if;
  if private.is_creator() then return part[1] in ('jobs', 'staff', 'team', 'boss'); end if;
  if part[1] = 'team' then return not writing; end if;
  if part[1] = 'boss' then
    return not writing and exists (select 1 from public.cp_files f where (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path) and not f.hidden and f.job_id in (select private.cp_mine())
      and (f.kind not in ('invoice', 'receipt') or f.by_id = me or f.id in (select private.cp_scans())));
  end if;
  -- anybody's face goes beside their name
  if part[1] = 'staff' and not writing and exists (select 1 from public.cp_staff s where s.photo = path) then return true; end if;
  if part[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  if part[1] = 'staff' then return part[2]::uuid = me; end if;
  if part[1] = 'jobs' then
    return part[2]::uuid in (select private.cp_mine()) and (writing or not exists (select 1 from public.cp_files f where (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path)
      and (f.hidden or (f.kind in ('invoice', 'receipt') and f.by_id is distinct from me and f.id not in (select private.cp_scans()))))
      and (exists (select 1 from public.cp_files f where f.path = cp_file_ok.path or f.thumb = cp_file_ok.path)
        or not exists (select 1 from storage.objects o where o.bucket_id = 'certiphase' and o.name = cp_file_ok.path and o.owner_id <> me::text)));
  end if;
  return false;
end $$;

-- as it was, but that a line about a file is about one that they sent, or that is on its way to where they may put one: a line of their own about one of somebody
-- else's would have let them open it. Something that has been moved to another job stays where it was sent to, and comes back with Undo like anything else
create or replace function private.cp_file_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    new.hidden := false;
    new.must_read := false;
    if tg_op = 'UPDATE' then
      new.job_id := old.job_id;
      new.staff_id := old.staff_id;
      new.path := old.path;
      new.thumb := old.thumb;
      new.for_id := old.for_id;
    elsif exists (select 1 from unnest(array[new.path, new.thumb]) x where x is not null
      and not exists (select 1 from storage.objects o where o.bucket_id = 'certiphase' and o.name = x and o.owner_id = auth.uid()::text)
      and (not private.cp_file_ok(x, true) or exists (select 1 from storage.objects o where o.bucket_id = 'certiphase' and o.name = x and o.owner_id <> auth.uid()::text))) then
      raise exception 'You do not have permission to add that file.';
    end if;
  end if;
  return new;
end $$;

-- as it was, but that a page which has been hidden from whoever put an invoice in stays on it, when an app that cannot show it to them saves it without, and that
-- somebody else's scan does not go on it
create or replace function private.cp_bill_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  had uuid[] := case when tg_op = 'UPDATE' then old.file_id || old.pages else '{}' end;
  unseen uuid[];
begin
  if not private.cp_free() then
    if tg_op = 'INSERT' then new.job_id := private.cp_job_of_mine(new.job_id); end if;
    new.state := case when tg_op = 'INSERT' then 'new' else old.state end;
    new.file_id := (private.cp_own_scans(array[new.file_id], had))[1];
    new.pages := private.cp_own_scans(new.pages, had);
    if tg_op = 'UPDATE' then
      unseen := array(select x from unnest(had) with ordinality u (x, n) where x is distinct from new.file_id and not x = any (new.pages)
        and exists (select 1 from public.cp_files f where f.id = x and f.hidden) order by n);
      if cardinality(unseen) > 0 then
        new.pages := (new.pages || unseen)[1:20];
        if new.file_id is null then
          new.file_id := new.pages[1];
          new.pages := new.pages[2:];
        end if;
      end if;
    end if;
  end if;
  -- what the company's card has paid for is not waiting to be paid
  if new.card and new.state = 'checked' then new.state := 'paid'; end if;
  return new;
end $$;

-- as it was, but that an invoice is as whole after the job that it was on has been deleted as it was before. Nobody but the creator is shown the scans any more
create or replace function private.cp_job_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and old.status = 'closed' then
    raise exception 'This job is in the archive. Restore it before deleting it.';
  end if;
  -- what a supplier has charged keeps its scans, which would go with the job
  update public.cp_files f set job_id = null, hidden = true where f.job_id = old.id and exists (select 1 from public.cp_bills b where b.file_id = f.id or f.id = any (b.pages));
  return old;
end $$;

-- ───────────────────────── expenses ─────────────────────────

-- as it was, with the VAT in it, and the day that it was paid, and without the scans of somebody else
create or replace function private.cp_cost_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  had uuid[] := case when tg_op = 'UPDATE' then old.file_id || old.pages else '{}' end;
begin
  if not private.cp_free() then
    new.state := 'asked';
    new.reply := '';
    new.decided_at := null;
    new.file_id := (private.cp_own_scans(array[new.file_id], had))[1];
    new.pages := private.cp_own_scans(new.pages, had);
    if tg_op = 'UPDATE' then new.staff_id := old.staff_id; else new.job_id := private.cp_job_of_mine(new.job_id); end if;
  elsif tg_op = 'UPDATE' and new.state is distinct from old.state and new.state in ('agreed', 'declined') then
    new.decided_at := now();
  end if;
  if new.vat_pence > new.pence then
    if tg_op = 'INSERT' or new.vat_pence is distinct from old.vat_pence then raise exception 'The VAT cannot be more than the amount paid.'; end if;
    -- the amount has been put right by an app that has nowhere to put the VAT, and what was said of the one cannot be true of the other
    new.vat_pence := null;
  end if;
  if new.state <> 'paid' then
    new.paid_on := null;
  elsif new.paid_on is null and (case when tg_op = 'INSERT' then (new.created_at at time zone 'Europe/London')::date = today else old.state <> 'paid' end) then
    -- today, unless the creator has said another day. An old one that is put back after it was deleted was not paid today
    new.paid_on := today;
  end if;
  return new;
end $$;

/**
 * What a job is worth before VAT, in pence. One charged by the hour: the time on it and the materials with the mark-up, as they stand; or what
 * was invoiced for it, once it has been put away. The app works it out the same way: worthOf in src/certiphase/model/charge.ts.
 */
create or replace function private.cp_worth(job uuid) returns bigint language sql stable security definer set search_path = '' as $$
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
          -- what somebody paid for themselves is put in with the VAT: as much as they said, or a fifth on top where nobody has
          select case when m.vat_rate is null then e.pence when e.vat_pence is not null then e.pence - e.vat_pence else round(e.pence / 1.2) end
          from public.cp_costs e where e.job_id = job and e.kind = 'materials' and e.state <> 'declined'
        ) x), 0)
      + coalesce((select sum(c.other_pence) from public.cp_charges c where c.job_id = job), 0)
  end::bigint
  from public.cp_jobs j left join public.cp_money m on m.id = j.id where j.id = job
$$;

-- ───────────────────────── what an hour is worth, from a day ─────────────────────────

/**
 * What somebody is paid for an hour on a day, and what it costs the company: the last that was put in from that day or before. Before either of the two had
 * ever been put in, it is the first that was, since that is what has been gone by until now. `but`: as if there were none from that day. The app works it out
 * the same way.
 */
create or replace function private.cp_rate_on(who uuid, day date, but date default null) returns table (hour_pence int, cost_pence int) language sql stable security definer set search_path = '' as $$
  with r as (select x.from_on, x.hour_pence, x.cost_pence from public.cp_rates x where x.staff_id = who and x.from_on is distinct from but),
    holds as (select r.hour_pence, r.cost_pence from r where r.from_on <= day order by r.from_on desc limit 1)
  select
    coalesce(case when exists (select 1 from r where r.from_on <= day and r.hour_pence > 0) then (select h.hour_pence from holds h) end, (select r.hour_pence from r where r.hour_pence > 0 order by r.from_on limit 1), 0),
    coalesce(case when exists (select 1 from r where r.from_on <= day and r.cost_pence > 0) then (select h.cost_pence from holds h) end, (select r.cost_pence from r where r.cost_pence > 0 order by r.from_on limit 1), 0)
$$;

/** The rate on a profile is the one that holds today, which is all that an app from before this goes by. `who`: only theirs. */
create or replace function private.cp_rates_today(who uuid default null) returns void language sql security definer set search_path = '' as $$
  update public.cp_pay p set hour_pence = x.hour_pence, cost_pence = x.cost_pence
  from (select s.id, r.hour_pence, r.cost_pence from public.cp_pay s cross join lateral private.cp_rate_on(s.id, (now() at time zone 'Europe/London')::date) r
    -- gone through for everybody, whoever has none in the list keeps what is on their profile
    where s.id = who or (who is null and exists (select 1 from public.cp_rates y where y.staff_id = s.id))) x
  where p.id = x.id and (p.hour_pence, p.cost_pence) is distinct from (x.hour_pence, x.cost_pence)
$$;

/**
 * Changed on a profile, a rate is a new one from today, and what was worked before stays at what it was. The first that is ever put in holds for all of it. A figure is
 * saved as it is typed, one digit after another, so all that is done to it in a day is one change; and when it ends up as it was before, there was none.
 */
create or replace function private.cp_pay_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  holds record;
  was record;
  hour int;
  cost int;
begin
  select * into holds from private.cp_rate_on(new.id, today);
  -- only what has been changed: the other may not have caught up yet with a rate that began today
  hour := case when new.hour_pence is distinct from old.hour_pence then new.hour_pence else holds.hour_pence end;
  cost := case when new.cost_pence is distinct from old.cost_pence then new.cost_pence else holds.cost_pence end;
  if (hour, cost) is not distinct from (holds.hour_pence, holds.cost_pence) then return null; end if;
  if not exists (select 1 from public.cp_rates r where r.staff_id = new.id and r.from_on <= today) then
    -- somebody who has not started yet: it is the rate that they are to start on
    update public.cp_rates r set hour_pence = hour, cost_pence = cost where r.id = (select x.id from public.cp_rates x where x.staff_id = new.id order by x.from_on limit 1);
    if found then return null; end if;
  end if;
  select * into was from private.cp_rate_on(new.id, today, today);
  if (hour, cost) is not distinct from (was.hour_pence, was.cost_pence) then
    delete from public.cp_rates r where r.staff_id = new.id and r.from_on = today;
    return null;
  end if;
  update public.cp_rates r set hour_pence = hour, cost_pence = cost where r.staff_id = new.id and r.from_on = today;
  if not found then
    insert into public.cp_rates (staff_id, from_on, hour_pence, cost_pence) values (new.id, today, hour, cost)
    on conflict (staff_id, from_on) do update set hour_pence = excluded.hour_pence, cost_pence = excluded.cost_pence;
  end if;
  return null;
end $$;
create or replace trigger cp_after after update of hour_pence, cost_pence on public.cp_pay for each row execute function private.cp_pay_after();

/** One for each day. Put in from two phones, the last word is the one that counts. */
create or replace function private.cp_one_a_day() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'cp_rates' then
    delete from public.cp_rates r where r.staff_id = new.staff_id and r.from_on = new.from_on and r.id <> new.id;
  else
    delete from public.cp_withheld w where w.bonus_id = new.bonus_id and w.staff_id = new.staff_id and w.from_on = new.from_on and w.id <> new.id;
  end if;
  return new;
end $$;
create or replace trigger b_guard before insert or update on public.cp_rates for each row execute function private.cp_one_a_day();
create or replace trigger b_guard before insert or update on public.cp_withheld for each row execute function private.cp_one_a_day();

create or replace function private.cp_rate_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform private.cp_rates_today(old.staff_id); end if;
  if tg_op <> 'DELETE' then perform private.cp_rates_today(new.staff_id); end if;
  return null;
end $$;
create or replace trigger cp_after after insert or update or delete on public.cp_rates for each row execute function private.cp_rate_after();

-- ───────────────────────── somebody leaves ─────────────────────────

-- as it was, but that a leaving day which was put in beforehand is the day that they left
create or replace function private.cp_staff_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- the creator was there from the start, and has the whole of the year's holiday
    insert into public.cp_people (id, email, started_on) select new.id, p.email, case when new.boss then null else current_date end from public.profiles p where p.id = new.id on conflict (id) do nothing;
    insert into public.cp_pay (id) values (new.id) on conflict (id) do nothing;
  elsif new.active is distinct from old.active then
    update public.cp_people set left_on = case when new.active then null else coalesce(left_on, current_date) end where id = new.id;
    -- nobody stays clocked on after they have gone
    if not new.active then delete from public.cp_times where staff_id = new.id and ends is null; end if;
  end if;
  return null;
end $$;

-- as it was, but that a picture is one of their own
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
    -- everybody can open what goes beside a name
    if new.photo is distinct from old.photo and not starts_with(new.photo, 'staff/' || old.id || '/') then raise exception 'You do not have permission to use that picture.'; end if;
  end if;
  new.id := coalesce(old.id, new.id);
  new.boss := p.role = 'creator';
  if new.boss then new.active := p.status = 'active'; end if;
  return new;
end $$;

-- as it was, but that the time of the change is kept with it. A device asks for what has changed since it last did, so without that nobody was sent what somebody
-- had put in about themselves, and it went from their own screen again as soon as it had been saved
create or replace function private.cp_people_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  kept public.cp_people;
begin
  if private.cp_free() then return new; end if;
  kept := old;
  kept.updated_at := new.updated_at;
  kept.address := new.address;
  kept.postcode := new.postcode;
  kept.kin_name := new.kin_name;
  kept.kin_phone := new.kin_phone;
  kept.kin_is := new.kin_is;
  kept.sizes := new.sizes;
  return kept;
end $$;

-- as it was, and they are told as well when the days of leave that they already have are changed
create or replace function private.cp_leave_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  whose text := private.cp_first(new.staff_id);
  whens text := private.cp_days(new.from_on, new.to_on);
begin
  if auth.uid() = new.staff_id and not private.is_creator() then
    if tg_op = 'INSERT' then
      perform private.cp_tell_boss('leave', case when new.kind = 'sick' then whose || ' reported sick' else whose || ' requested leave' end, whens, 'leave', new.id);
    elsif new.state = 'cancelled' and old.state <> 'cancelled' then
      perform private.cp_tell_boss('leave', whose || ' cancelled a leave request', whens, 'leave', new.id);
    elsif (new.from_on, new.to_on) is distinct from (old.from_on, old.to_on) then
      perform private.cp_tell_boss('leave', whose || case when new.kind = 'sick' then ' updated a sickness record' else ' changed the dates of a leave request' end, whens, 'leave', new.id);
    end if;
  elsif tg_op = 'INSERT' then
    perform private.cp_tell(new.staff_id, 'leave', 'Leave has been added for you', whens, 'leave', new.id);
  elsif new.state is distinct from old.state then
    perform private.cp_tell(new.staff_id, 'leave', case new.state when 'agreed' then 'Leave request approved' when 'declined' then 'Leave request declined' else 'Leave request updated' end,
      whens || coalesce(' · ' || nullif(new.reply, ''), ''), 'leave', new.id);
  elsif new.state = 'agreed' and (new.from_on, new.to_on, new.from_half, new.to_half) is distinct from (old.from_on, old.to_on, old.from_half, old.to_half) then
    perform private.cp_tell(new.staff_id, 'leave', case when new.kind = 'sick' then 'Your sickness record has been changed' else 'The dates of your leave have changed' end,
      'Now ' || whens || case when new.from_half or new.to_half then ', including a half day' else '' end || coalesce(' · ' || nullif(new.reply, ''), ''), 'leave', new.id);
  end if;
  return null;
end $$;

-- ───────────────────────── how a job stands, and setting it back ─────────────────────────

/** The day that a visit is over. One that goes past midnight belongs to the day that it began. The app goes by the same: lastOn in src/certiphase/model/when.ts. */
create or replace function private.cp_last_on(starts timestamptz, ends timestamptz) returns date language sql immutable set search_path = '' as $$
  select case when (ends at time zone 'Europe/London')::date = (starts at time zone 'Europe/London')::date + 1 and ends - starts <= interval '18 hours' then (starts at time zone 'Europe/London')::date
    else (ends at time zone 'Europe/London')::date end
$$;

/** The last time that how a job stands was changed. Of two at one moment, the one that says how it stands now. */
create or replace function private.cp_last_change(job uuid, stands text) returns public.cp_log language sql stable security definer set search_path = '' as $$
  select l.* from public.cp_log l where l.job_id = job and l.what = 'status' order by l.created_at desc, (l.detail = stands) desc limit 1
$$;

/**
 * Whether somebody is setting a job back within ten minutes of changing it themselves: to how it stood before that, or, having completed it, to needing another
 * visit after all. Another day put in the calendar for it is not that: somebody does have to go. `stood`, `stands`: before this and after it. `done_by`: who is
 * down as having completed it.
 */
create or replace function private.cp_sets_back(l public.cp_log, stood text, done_by uuid, stands text) returns boolean language sql stable set search_path = '' as $$
  select coalesce((l).detail = stood and (l).returns is not null and (l).created_at > now() - interval '10 minutes'
    and ((l).by_id = auth.uid() or (stood = 'finished' and done_by = auth.uid())) and (stands = (l).was or (stood = 'finished' and stands = 'unfinished'))
    and (stands <> 'booked' or (pg_trigger_depth() < 2 and not exists (select 1 from public.cp_log c where c.job_id = (l).job_id and c.what in ('booked', 'moved') and c.created_at >= (l).created_at))), false)
$$;

-- as it was, but that the creator can say on what day a job was put away, and that setting one back to how it stood does not count as somebody having to go back
create or replace function private.cp_job_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  said timestamptz := new.finished_at;
  kept public.cp_jobs;
  last public.cp_log;
  back boolean := false;
begin
  if tg_op = 'INSERT' then
    new.number := btrim(coalesce(new.number, ''));
    if new.number = '' then new.number := private.cp_number(); end if;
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

-- as it was, with how it stood before written down beside how it stands. Set back by whoever has just changed it, what the creator has not read of that yet goes with it
create or replace function private.cp_job_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  was uuid[] := '{}';
  one uuid;
  said text;
  last public.cp_log;
  untold boolean := false;
begin
  if tg_op = 'INSERT' then
    perform private.cp_note_down(new.id, 'made', '');
  else
    was := old.staff;
    if new.status is distinct from old.status and current_setting('cp.as_it_was', true) is distinct from new.id::text then
      last := private.cp_last_change(new.id, old.status);
      insert into public.cp_log (job_id, by_id, what, detail, was, returns) values (new.id, auth.uid(), 'status', new.status, old.status, old.returns);
      if auth.uid() is not null and not private.is_creator() then
        if private.cp_sets_back(last, old.status, old.finished_by, new.status) then
          delete from public.cp_alerts a where a.kind = old.status and a.ref = new.id and a.read_at is null and a.at >= last.created_at;
          -- they were told how it stood before that at the time
          untold := found and new.status = last.was;
        end if;
        -- what they said as they did it goes in with it, rather than in a message of its own. Where there is none for it to go in with, it keeps its own
        if new.status in ('finished', 'unfinished') and not untold then
          select n.text into said from public.cp_notes n where n.job_id = new.id and n.by_id = auth.uid() and n.outcome = new.status and exists (
            select 1 from public.cp_alerts a where a.kind = 'note' and a.ref = n.job_id and a.read_at is null and a.text = left(n.text, 500) and a.at > now() - interval '5 minutes') order by n.created_at desc limit 1;
          delete from public.cp_alerts a where a.kind = 'note' and a.ref = new.id and a.read_at is null and a.text = left(said, 500);
        end if;
        if untold then
          null;
        elsif new.status = 'finished' then
          perform private.cp_tell_boss('finished', new.number || ' completed by ' || private.cp_first(auth.uid()), concat_ws(' · ', nullif(new.title, ''), said), 'job', new.id);
        elsif new.status = 'unfinished' then
          perform private.cp_tell_boss('unfinished', new.number || ' needs a return visit', concat_ws(' · ', nullif(new.title, ''), coalesce(said, 'another visit is needed')), 'job', new.id);
        end if;
      end if;
    end if;
  end if;
  -- put on it by name. Those booked in are told when, by the booking
  if pg_trigger_depth() = 1 and new.staff is distinct from was then
    foreach one in array new.staff loop
      if not one = any (was) then perform private.cp_tell(one, 'job', 'You have been assigned to ' || new.number, new.title, 'job', new.id); end if;
    end loop;
  end if;
  return null;
end $$;

/**
 * A time that put a job under way has been taken out, or was for another job all along: with nothing else put down on the job since, it goes back to how it
 * stood. That is as if it had not been: it is told to nobody, counts for nothing, and the line about it in the history of the job goes as well.
 */
create or replace function private.cp_time_off(t public.cp_times) returns void language plpgsql security definer set search_path = '' as $$
declare
  j public.cp_jobs;
  l public.cp_log;
begin
  select * into j from public.cp_jobs x where x.id = t.job_id;
  if j.status is distinct from 'going' then return; end if;
  l := private.cp_last_change(j.id, 'going');
  -- something else, or somebody else, had put it under way before that
  if l.detail is distinct from 'going' or l.was is null or l.was not in ('new', 'booked', 'unfinished') or l.created_at < t.created_at or not coalesce(l.by_id in (t.staff_id, auth.uid()), false) then return; end if;
  if exists (select 1 from public.cp_times x where x.job_id = j.id and x.id <> t.id and (x.ends is null or x.updated_at >= l.created_at))
    or exists (select 1 from public.cp_notes x where x.job_id = j.id and x.updated_at >= l.created_at) or exists (select 1 from public.cp_files x where x.job_id = j.id and x.updated_at >= l.created_at)
    or exists (select 1 from public.cp_materials x where x.job_id = j.id and x.updated_at >= l.created_at) or exists (select 1 from public.cp_certs x where x.job_id = j.id and x.updated_at >= l.created_at)
    or exists (select 1 from public.cp_tasks x where x.job_id = j.id and x.updated_at >= l.created_at) or exists (select 1 from public.cp_bills x where x.job_id = j.id and x.updated_at >= l.created_at)
    or exists (select 1 from public.cp_costs x where x.job_id = j.id and x.updated_at >= l.created_at) then
    return;
  end if;
  delete from public.cp_log x where x.id = l.id;
  perform set_config('cp.as_it_was', j.id::text, true);
  update public.cp_jobs x set status = case
      when not exists (select 1 from public.cp_log c where c.job_id = x.id and c.what in ('booked', 'unbooked') and c.created_at >= l.created_at) then l.was
      -- booked in, or taken out of the calendar, in the meantime
      when exists (select 1 from public.cp_visits v where v.job_id = x.id) then 'booked'
      when l.was = 'unfinished' or x.returns > 0 then 'unfinished'
      else 'new' end
    where x.id = j.id;
  perform set_config('cp.as_it_was', '', true);
end $$;

/** Taken out by somebody, that is, and not with the person whose it was. */
create or replace function private.cp_time_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 then perform private.cp_time_off(old); end if;
  return null;
end $$;
create or replace trigger cp_gone after delete on public.cp_times for each row execute function private.cp_time_gone();

-- as it was, but that what is left of a night after midnight is not another visit, that a job which a time has been moved away from is set back, and that how a job
-- stands is not for somebody who has been taken off it to say
create or replace function private.cp_time_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  goes_on boolean;
begin
  if tg_op = 'UPDATE' and old.job_id is distinct from new.job_id and pg_trigger_depth() = 1 then perform private.cp_time_off(old); end if;
  if new.job_id is not null then
    if new.ends is null and (tg_op = 'INSERT' or old.job_id is distinct from new.job_id) then
      update public.cp_jobs set status = 'going' where id = new.job_id and status in ('new', 'booked', 'unfinished');
    end if;
    if new.outcome is not null and new.ends is not null and (private.cp_free() or new.job_id in (select private.cp_mine())) and (tg_op = 'INSERT' or old.outcome is distinct from new.outcome or old.ends is null)
      and not exists (select 1 from public.cp_times t where t.job_id = new.job_id and t.id <> new.id and t.starts > new.starts and t.outcome is not null) then
      if new.outcome = 'finished' then
        update public.cp_jobs set status = 'finished', finished_at = new.ends, finished_by = new.staff_id where id = new.job_id and status in ('new', 'booked', 'going', 'unfinished');
      else
        -- when there is another visit to come, or this one goes on tomorrow, it is only not finished yet. When there is not, somebody
        -- has to be booked to go back. What is left of the visit they are leaving is neither
        goes_on := exists (select 1 from public.cp_visits v where v.job_id = new.job_id and (v.starts > new.ends or private.cp_last_on(v.starts, v.ends) > (new.ends at time zone 'Europe/London')::date));
        update public.cp_jobs set status = case when goes_on then 'going' else 'unfinished' end
        where id = new.job_id and status in ('new', 'booked', 'going', 'finished', 'unfinished') and status <> case when goes_on then 'going' else 'unfinished' end;
      end if;
    end if;
  end if;
  if new.state = 'sent' and (tg_op = 'INSERT' or old.state <> 'sent') then
    perform private.cp_tell_boss('times', private.cp_first(new.staff_id) || ' submitted a timesheet', 'Ready for your approval', 'times', new.staff_id);
  elsif tg_op = 'UPDATE' and new.state = 'queried' and (old.state <> 'queried' or old.query <> new.query) then
    perform private.cp_tell(new.staff_id, 'times', 'Query on your timesheet', private.cp_when(new.starts, true) || coalesce(': ' || nullif(new.query, ''), ''), 'times', new.id);
  end if;
  return null;
end $$;

-- as it was, but that a job which needed another visit still does when that is taken out, though it was not counted as one; and that nobody is left with
-- the news of a booking which is no longer there
create or replace function private.cp_visit_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v public.cp_visits;
  was uuid[] := '{}';
  now_on uuid[] := '{}';
  moved boolean := false;
  called text;
  names text;
  one uuid;
begin
  if tg_op = 'DELETE' then
    v := old;
  else
    v := new;
    now_on := new.staff;
  end if;
  if tg_op <> 'INSERT' then was := old.staff; end if;
  if tg_op = 'UPDATE' then
    moved := (old.starts, old.ends, old.all_day) is distinct from (new.starts, new.ends, new.all_day) or old.job_id is distinct from new.job_id;
    if not moved and was @> now_on and now_on @> was then return null; end if;
  end if;

  if tg_op <> 'DELETE' and new.job_id is not null then
    update public.cp_jobs j
    set staff = array(select distinct x from unnest(j.staff || new.staff) x),
      status = case when j.status = 'new' or (j.status = 'unfinished' and new.starts > now()) then 'booked' else j.status end
    where j.id = new.job_id and (not j.staff @> new.staff or j.status = 'new' or (j.status = 'unfinished' and new.starts > now()));
  end if;
  if tg_op <> 'INSERT' and old.job_id is not null and (tg_op = 'DELETE' or new.job_id is distinct from old.job_id) then
    -- nothing left in the calendar for it, so it is back to be booked in
    update public.cp_jobs j set status = case when i.again then 'unfinished' else 'new' end, returns = case when i.again then j.returns - 1 else 0 end
    from (select k.id, k.returns > 0 or coalesce((private.cp_last_change(k.id, 'booked')).was = 'unfinished', false) as again from public.cp_jobs k where k.id = old.job_id) i
    where j.id = i.id and j.status = 'booked' and not exists (select 1 from public.cp_visits x where x.job_id = j.id);
  end if;

  if v.job_id is not null then
    called := private.cp_job_called(v.job_id);
    select string_agg(split_part(btrim(s.name), ' ', 1), ', ' order by s.name) into names from public.cp_staff s where s.id = any (v.staff);
    perform private.cp_note_down(v.job_id, case tg_op when 'INSERT' then 'booked' when 'DELETE' then 'unbooked' else 'moved' end, private.cp_when(v.starts, v.all_day) || coalesce(' · ' || names, ''));
  else
    called := coalesce(nullif(v.title, ''), 'Calendar entry');
  end if;
  if tg_op = 'DELETE' then
    -- those who were on it are told below that it has gone. Those who were taken off it before have been told that already, and keep the last word they had
    delete from public.cp_alerts a where a.kind = 'booked' and a.ref = v.id and (a.to_id = any (was) or exists (select 1 from public.cp_alerts b where b.kind = 'booked' and b.ref = v.id and b.to_id = a.to_id and b.at > a.at));
  end if;
  foreach one in array now_on loop
    if not one = any (was) then
      -- put on the job a moment ago as well, they are told of it once: this says more
      delete from public.cp_alerts a where a.to_id = one and a.kind = 'job' and a.ref = v.job_id and a.read_at is null and a.at > now() - interval '20 minutes';
      perform private.cp_tell(one, 'booked', called, private.cp_when(v.starts, v.all_day), 'calendar', v.id);
    elsif moved then
      perform private.cp_tell(one, 'booked', called || ' rescheduled', 'Now ' || private.cp_when(v.starts, v.all_day), 'calendar', v.id);
    end if;
  end loop;
  foreach one in array was loop
    if not one = any (now_on) then perform private.cp_tell(one, 'booked', called || ' removed from your calendar', 'Was ' || private.cp_when(old.starts, old.all_day), 'calendar', v.id); end if;
  end loop;
  return null;
end $$;

-- as it was, but that a day for the work to be looked at first comes back with the visit, as one for the work itself does
create or replace function private.visit_of_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- the calendar has just been given it by the request
  if pg_trigger_depth() > 1 and tg_op <> 'DELETE' then return new; end if;
  if tg_op = 'DELETE' then
    update public.requests set day = null, half = '', cp_visit = null, picked_at = null, answered_at = now(), answered_by = auth.uid()
    where cp_visit = old.id and done_at is null and day is not null and status in ('accepted', 'visit');
    return old;
  elsif tg_op = 'UPDATE' then
    update public.requests set day = (new.starts at time zone 'Europe/London')::date, half = private.half_of(new), offers = '[]', move_at = null, picked_at = null, answered_at = now(), answered_by = auth.uid()
    where cp_visit = new.id and done_at is null and status in ('accepted', 'visit') and (day, half) is distinct from ((new.starts at time zone 'Europe/London')::date, private.half_of(new));
  elsif new.job_id is not null and (private.is_creator() or auth.uid() is null) then
    -- said yes to with no day, and now it has one. What an employee puts in their own calendar tells the customer nothing
    update public.requests set cp_visit = new.id, day = (new.starts at time zone 'Europe/London')::date, half = private.half_of(new), offers = '[]', move_at = null, picked_at = null, answered_at = now(), answered_by = auth.uid()
    where cp_job = new.job_id and day is null and done_at is null and status in ('accepted', 'visit');
  end if;
  return new;
end $$;

-- ───────────────────────── what somebody has said, taken back ─────────────────────────

drop policy if exists "take back what you said" on public.cp_answers;
create policy "take back what you said" on public.cp_answers for delete to authenticated using (staff_id = (select private.cp_id()));
drop policy if exists "take back what you said" on public.cp_dones;
create policy "take back what you said" on public.cp_dones for delete to authenticated using (staff_id = (select private.cp_id()));
drop policy if exists "say that you have not read it after all" on public.cp_seen;
create policy "say that you have not read it after all" on public.cp_seen for delete to authenticated using (staff_id = (select private.cp_id()));

/** What the creator has gone by stays. They answer it, sign it off, or send it back; and they count on everybody having read what had to be read. */
create or replace function private.cp_said_gone() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  passed boolean;
begin
  if private.cp_free() then return old; end if;
  if tg_table_name = 'cp_seen' then
    -- pressed by mistake, that is noticed the same day
    if old.updated_at < now() - interval '1 day' and (exists (select 1 from public.cp_files f where f.id = old.what and f.must_read) or exists (select 1 from public.cp_posts p where p.id = old.what and p.must_read)) then
      raise exception 'You confirmed that you had read this, so that stays on record.';
    end if;
    return old;
  end if;
  if tg_table_name = 'cp_answers' then
    select t.passed into passed from public.cp_ticks t where t.bonus_id = old.bonus_id and t.check_id = old.check_id and t.staff_id = old.staff_id and t.from_on = old.from_on;
    if passed then raise exception 'This measure has been signed off, so it can no longer be changed.'; end if;
  else
    select bool_or(p.passed) into passed from public.cp_passes p join public.cp_todos t on t.id = p.todo_id where p.todo_id = old.todo_id and p.staff_id = old.staff_id and (p.due_on = old.due_on or t.every = 'once');
    if passed then raise exception 'This task has been signed off, so it can no longer be changed.'; end if;
  end if;
  if passed is not null then raise exception 'Your manager has replied to this, so you can change it but not withdraw it.'; end if;
  return old;
end $$;
create or replace trigger b_gone before delete on public.cp_answers for each row execute function private.cp_said_gone();
create or replace trigger b_gone before delete on public.cp_dones for each row execute function private.cp_said_gone();
create or replace trigger b_gone before delete on public.cp_seen for each row execute function private.cp_said_gone();

-- ───────────────────────── bonuses ─────────────────────────

/**
 * The day that a scheme was switched off. One that was off before this was kept has only the day that it was last changed, which is written down before it is
 * changed again. It comes before a_touch, which puts the time of this change over that.
 */
create or replace function private.cp_bonus_off() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.active then
    new.off_on := null;
  elsif new.off_on is null then
    new.off_on := (case when tg_op = 'INSERT' then coalesce(new.updated_at, now()) when old.active then now() else old.updated_at end at time zone 'Europe/London')::date;
  end if;
  return new;
end $$;
create or replace trigger a_off before insert or update on public.cp_bonuses for each row execute function private.cp_bonus_off();

/** Bonuses that are not to be given were kept with everybody's settings: by the scheme and the person, the days that its periods began. What is there now and was not before is put in the table. */
create or replace function private.cp_carry_left(is_in jsonb, was_in jsonb default null) returns void language plpgsql security definer set search_path = '' as $$
declare
  x record;
begin
  for x in
    select split_part(k.key, ' ', 1) as bonus, split_part(k.key, ' ', 2) as who, d.day
    from jsonb_each(case when jsonb_typeof(is_in) = 'object' then is_in else '{}' end) k cross join lateral jsonb_array_elements_text(case when jsonb_typeof(k.value) = 'array' then k.value else '[]' end) d (day)
    where not coalesce(was_in -> k.key @> to_jsonb(d.day), false)
  loop
    begin
      insert into public.cp_withheld (bonus_id, staff_id, from_on) select x.bonus::uuid, x.who::uuid, x.day::date
        where not exists (select 1 from public.cp_withheld w where w.bonus_id = x.bonus::uuid and w.staff_id = x.who::uuid and w.from_on = x.day::date);
    exception when integrity_constraint_violation or data_exception then
      -- about a scheme or a person that has gone since: nothing is owed there
      null;
    end;
  end loop;
end $$;
select private.cp_carry_left(s.data -> 'left') from public.cp_settings s;

/**
 * An app from before there was a table for them goes on putting them there, and taking them out to be given after all. One from before that has never heard of
 * them, and can send the settings without any of it: that takes nothing out of the table.
 */
create or replace function private.cp_settings_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.data -> 'left' is distinct from old.data -> 'left' then
    perform private.cp_carry_left(new.data -> 'left', old.data -> 'left');
    if jsonb_typeof(new.data -> 'left') = 'object' then
      delete from public.cp_withheld w where old.data -> 'left' -> concat(w.bonus_id, ' ', w.staff_id) @> to_jsonb(to_char(w.from_on, 'YYYY-MM-DD'))
        and not coalesce(new.data -> 'left' -> concat(w.bonus_id, ' ', w.staff_id) @> to_jsonb(to_char(w.from_on, 'YYYY-MM-DD')), false);
    end if;
  end if;
  return null;
end $$;
create or replace trigger cp_after after update of data on public.cp_settings for each row execute function private.cp_settings_after();

-- as it was, but that what somebody has been awarded for a task that they did stays theirs when the task is deleted, paid or not, as it does with a scheme. Until this
-- one that had not been paid yet went as well, with nothing to say so. A sign-off that is taken back by itself still takes it back
create or replace function private.cp_pass_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.cp_todos;
begin
  if (tg_op = 'DELETE' and exists (select 1 from public.cp_todos x where x.id = old.todo_id)) or (tg_op = 'UPDATE' and old.passed and not new.passed) then
    delete from public.cp_awards a where a.id = old.id and a.paid_on is null;
  end if;
  if tg_op = 'DELETE' then return null; end if;
  if tg_op = 'INSERT' or new.passed is distinct from old.passed or new.reply is distinct from old.reply then
    perform private.cp_tell(new.staff_id, 'task', case when new.passed then 'Signed off: ' else 'Returned to you: ' end || private.cp_todo_called(new.todo_id), new.reply, 'tasks', new.id);
  end if;
  if new.passed and (tg_op = 'INSERT' or not old.passed) then
    select * into t from public.cp_todos x where x.id = new.todo_id;
    if t.pence > 0 then
      -- it goes by the same mark, so that there is only ever one of them
      insert into public.cp_awards (id, staff_id, title, note, pence, paid_by, paid_how, by_id)
      values (new.id, new.staff_id, left('Task: ' || t.title, 200), case when t.every = 'once' then '' else 'Due ' || private.cp_days(new.due_on, new.due_on) end, t.pence, t.paid_by, t.paid_how, new.by_id)
      on conflict (id) do nothing;
    end if;
  end if;
  return null;
end $$;

-- ───────────────────────── messages about what has gone ─────────────────────────

/** What people were told about something goes with it. The kinds of message that go by its own mark are said with each trigger. All that has gone at once is gone through at once. */
create or replace function private.cp_untell() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'cp_notes' then
    -- this one goes by the job, and is known by what it says
    delete from public.cp_alerts a using gone g where a.kind = 'note' and a.ref = g.job_id and a.text = left(g.text, 500);
  elsif tg_table_name = 'cp_handovers' then
    -- and this one by whose list it is, of which only the last can be thrown away
    delete from public.cp_alerts a using gone g where a.kind = 'handover' and a.ref = g.staff_id and a.at >= g.created_at;
  else
    delete from public.cp_alerts a using gone g where a.ref = g.id and a.kind = any (tg_argv);
  end if;
  -- what is done every day is told of once for all of it: that goes with the last of them
  if tg_table_name = 'cp_answers' then
    delete from public.cp_alerts a where a.kind = 'measure' and a.read_at is null and a.ref in (select g.staff_id from gone g)
      and not exists (select 1 from public.cp_answers x where x.staff_id = a.ref and x.said = 'done' and private.cp_daily(x.bonus_id, x.check_id)
        and not exists (select 1 from public.cp_ticks t where t.bonus_id = x.bonus_id and t.check_id = x.check_id and t.staff_id = x.staff_id and t.from_on = x.from_on and t.passed));
  elsif tg_table_name = 'cp_ticks' then
    delete from public.cp_alerts a using gone g where a.kind = 'measure' and a.ref = g.bonus_id and a.to_id = g.staff_id
      and not exists (select 1 from public.cp_ticks t where t.bonus_id = g.bonus_id and t.staff_id = g.staff_id and t.passed);
  end if;
  return null;
end $$;

create or replace trigger cp_untell after delete on public.cp_jobs referencing old table as gone for each statement execute function private.cp_untell('job', 'finished', 'unfinished', 'note');
create or replace trigger cp_untell after delete on public.cp_notes referencing old table as gone for each statement execute function private.cp_untell();
create or replace trigger cp_untell after delete on public.cp_times referencing old table as gone for each statement execute function private.cp_untell('times');
create or replace trigger cp_untell after delete on public.cp_leave referencing old table as gone for each statement execute function private.cp_untell('leave');
create or replace trigger cp_untell after delete on public.cp_costs referencing old table as gone for each statement execute function private.cp_untell('cost');
create or replace trigger cp_untell after delete on public.cp_bills referencing old table as gone for each statement execute function private.cp_untell('bill');
create or replace trigger cp_untell after delete on public.cp_files referencing old table as gone for each statement execute function private.cp_untell('paper');
create or replace trigger cp_untell after delete on public.cp_posts referencing old table as gone for each statement execute function private.cp_untell('post');
create or replace trigger cp_untell after delete on public.cp_awards referencing old table as gone for each statement execute function private.cp_untell('award');
create or replace trigger cp_untell after delete on public.cp_reviews referencing old table as gone for each statement execute function private.cp_untell('review');
create or replace trigger cp_untell after delete on public.cp_kit referencing old table as gone for each statement execute function private.cp_untell('kit');
create or replace trigger cp_untell after delete on public.cp_handovers referencing old table as gone for each statement execute function private.cp_untell();
create or replace trigger cp_untell after delete on public.cp_bonuses referencing old table as gone for each statement execute function private.cp_untell('measure');
create or replace trigger cp_untell after delete on public.cp_answers referencing old table as gone for each statement execute function private.cp_untell('measure');
create or replace trigger cp_untell after delete on public.cp_ticks referencing old table as gone for each statement execute function private.cp_untell('measure');
create or replace trigger cp_untell after delete on public.cp_todos referencing old table as gone for each statement execute function private.cp_untell('task');
create or replace trigger cp_untell after delete on public.cp_dones referencing old table as gone for each statement execute function private.cp_untell('task');
create or replace trigger cp_untell after delete on public.cp_passes referencing old table as gone for each statement execute function private.cp_untell('task');
create or replace trigger cp_untell after delete on public.cp_staff referencing old table as gone for each statement execute function private.cp_untell('times', 'measure', 'handover');
create or replace trigger cp_untell after delete on public.feedback referencing old table as gone for each statement execute function private.cp_untell('feedback');
create or replace trigger cp_untell after delete on public.requests referencing old table as gone for each statement execute function private.cp_untell('request');

-- ───────────────────────── asking for all of it ─────────────────────────

-- as it was, and a rate that begins today goes on the profile of whoever it is for. This is asked for once a day, by the creator's own device
create or replace function public.cp_loose() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'Only the creator can do that' using errcode = '42501'; end if;
  perform private.cp_rates_today();
  -- these are only ever part of something else, and are not shown without it
  delete from public.cp_files f where f.created_at < now() - interval '14 days'
    and (f.for_id is not null or f.kind in ('invoice', 'receipt') or (f.kind = 'certificate' and (f.job_id is not null or f.path like 'boss/certs/%')))
    and not exists (select 1 from public.cp_answers x where x.id = f.for_id) and not exists (select 1 from public.cp_dones x where x.id = f.for_id) and not exists (select 1 from public.cp_handovers x where x.id = f.for_id)
    and not exists (select 1 from public.cp_bills x where x.file_id = f.id or f.id = any (x.pages)) and not exists (select 1 from public.cp_costs x where x.file_id = f.id or f.id = any (x.pages))
    and not exists (select 1 from public.cp_certs x where x.file_id = f.id) and not exists (select 1 from public.cp_quals x where x.file_id = f.id)
    and not exists (select 1 from public.cp_leave x where x.file_id = f.id) and not exists (select 1 from public.cp_posts x where x.file_id = f.id);
  return query
    select o.name from storage.objects o where o.bucket_id = 'certiphase' and o.created_at < now() - interval '14 days'
      and not exists (select 1 from public.cp_files f where f.path = o.name) and not exists (select 1 from public.cp_files f where f.thumb = o.name)
      and not exists (select 1 from public.cp_staff s where s.photo = o.name)
    limit 500;
end $$;

-- as it was, with the new tables in it, by which the app knows that all of this is here, and with what things cost only for whoever may know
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
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts);
end $$;

-- these are for the database itself. What cp_pull and the rules go by has to answer to whoever is asking, and says no more than they may know
revoke all on function private.cp_rate_on(uuid, date, date), private.cp_rates_today(uuid), private.cp_last_change(uuid, text), private.cp_time_off(public.cp_times), private.cp_carry_left(jsonb, jsonb), private.cp_costs_seen(), private.cp_own_scans(uuid[], uuid[]), private.cp_job_of_mine(uuid) from public;
revoke all on function private.cp_known(text, timestamptz), private.cp_scans(), private.cp_is_on(text, uuid, uuid), private.cp_kept_back(text), private.cp_kept_back_from(), private.cp_costs_from() from public;
grant execute on function private.cp_known(text, timestamptz), private.cp_scans(), private.cp_is_on(text, uuid, uuid), private.cp_kept_back(text), private.cp_kept_back_from(), private.cp_costs_from() to authenticated, service_role;

-- All of that is in from here on, and the prices are closed off after it. A phone that asks for everything while this goes in is answered in the way that it
-- was before, which reads them. Closed off at the same moment, that would be refused, and a phone that is refused everything takes it that whoever has it is
-- not on the staff any more, and clears itself, with whatever it had not sent yet
commit;

-- ───────────────────────── closing off what things cost ─────────────────────────

-- The creator signs in in the same way as everybody else, so what is not for everybody is taken away from all of them here, and only comes with public.cp_pull.
-- A column that is added to one of these later on is seen by nobody until it is granted
do $$
declare
  t text;
  others text;
begin
  -- nothing that is asked for takes longer than this. On its first day there is nobody to wait for
  if exists (select 1 from public.cp_staff) then perform pg_sleep(10); end if;
  -- whoever was still answered in the old way has been by now
  if private.cp_kept_back_from() > clock_timestamp() then
    execute format('create or replace function private.cp_kept_back_from() returns timestamptz language sql immutable set search_path = '''' as $f$ select %L::timestamptz $f$', clock_timestamp());
  end if;
  foreach t in array array['bills', 'materials', 'pay', 'rates', 'settings'] loop
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into others from pg_catalog.pg_attribute a
      where a.attrelid = format('public.%I', 'cp_' || t)::regclass and a.attnum > 0 and not a.attisdropped and not a.attname = any (private.cp_kept_back(t));
    execute format('revoke select on public.%I from authenticated', 'cp_' || t);
    execute format('grant select (%s) on public.%I to authenticated', others, 'cp_' || t);
  end loop;
end $$;
