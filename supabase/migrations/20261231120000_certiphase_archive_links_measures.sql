-- More for the Certiphase section, on top of what 20261230120000_certiphase.sql set up:
--
--   the archive      a job that is put away keeps the client's details as they were, and what is on it cannot be lost
--   payments         each amount a customer has paid, and not only the day that the last of it came in
--   links            which client and which certificate here is which in the rest of the app
--   measures         a bonus can have several things to do or to reach. Whoever is doing it says so and adds photos, and
--                    only the creator can tick it off
--
-- Nothing that is there is changed, but for the jobs that are closed already, which are given their client's details.

-- ───────────────────────── payments ─────────────────────────

/** The VAT on the invoice, so that what has been paid can be set against all of what was owed. */
alter table public.cp_money add column vat_pence bigint check (vat_pence between 0 and 10000000000);

/** What a customer has paid for a job. Only the creator ever sees it. */
create table public.cp_payments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  on_day date not null,
  /** Less than nothing is money given back. */
  pence bigint not null check (pence <> 0 and pence between -10000000000 and 10000000000),
  how text not null default 'bank' check (how in ('bank', 'card', 'cash', 'cheque', 'other')),
  note text not null default '' check (length(note) <= 500),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_payments_job on public.cp_payments (job_id);

-- ───────────────────────── the archive ─────────────────────────

/** Who a job was for as it was put away, so that it still says so when they have moved or changed their number. */
alter table public.cp_jobs add column filed jsonb check (jsonb_typeof(filed) = 'object' and octet_length(filed::text) < 20000);

-- ───────────────────────── certificates ─────────────────────────

/** One that is for a client and not for a job here, because it came from the rest of the app or from before. */
alter table public.cp_certs alter column job_id drop not null;
alter table public.cp_certs
  add column client_id uuid references public.cp_clients (id) on delete restrict,
  /** Another has been issued in its place. It is kept, and is no longer the one to go by. */
  add column superseded boolean not null default false,
  add constraint one_home check (num_nonnulls(job_id, client_id) = 1);
create index cp_certs_client on public.cp_certs (client_id);

/**
 * What is the same thing here and in the rest of the app. It stays when the one here has been deleted, with nothing beside it, so that
 * what was taken out on purpose is not brought back.
 */
create table public.cp_links (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('client', 'cert')),
  /** What it goes by there: a client's name in small letters, or the certificate's own mark. */
  eproject text not null check (length(eproject) between 1 and 300),
  client_id uuid references public.cp_clients (id) on delete set null,
  cert_id uuid references public.cp_certs (id) on delete set null,
  /** What each side said when they were last looked at, so that it can be told which of them has changed since. */
  said jsonb not null default '{}' check (jsonb_typeof(said) = 'object' and octet_length(said::text) < 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, eproject)
);
create index cp_links_client on public.cp_links (client_id);
create index cp_links_cert on public.cp_links (cert_id);

-- ───────────────────────── measures ─────────────────────────

/**
 * The measures of a bonus that has several: [{ "id": "…", "name": "Van stock check", "about": "…", "photo": true, "pence": 2500 }, …].
 * One with a metric and a number to reach is counted by the app. The rest are said by whoever is doing them, and ticked off by the creator.
 */
alter table public.cp_bonuses add column checks jsonb not null default '[]' check (jsonb_typeof(checks) = 'array' and jsonb_array_length(checks) <= 40 and octet_length(checks::text) < 60000);

/** What somebody says about one of their measures, for the week or the month that starts on from_on. Its photos are the files with its id in for_id. */
create table public.cp_answers (
  id uuid primary key default gen_random_uuid(),
  bonus_id uuid not null references public.cp_bonuses (id) on delete cascade,
  check_id uuid not null,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  from_on date not null,
  said text not null check (said in ('done', 'not')),
  note text not null default '' check (length(note) <= 2000),
  said_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bonus_id, check_id, staff_id, from_on)
);
create index cp_answers_staff on public.cp_answers (staff_id);

/** The creator's tick, or that it has been sent back. Nobody else can write one. */
create table public.cp_ticks (
  id uuid primary key default gen_random_uuid(),
  bonus_id uuid not null references public.cp_bonuses (id) on delete cascade,
  check_id uuid not null,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  from_on date not null,
  passed boolean not null,
  reply text not null default '' check (length(reply) <= 1000),
  ticked_at timestamptz not null default now(),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bonus_id, check_id, staff_id, from_on)
);
create index cp_ticks_staff on public.cp_ticks (staff_id);

/** The answer that a photo was added to. */
alter table public.cp_files add column for_id uuid;
create index cp_files_for on public.cp_files (for_id) where for_id is not null;

-- ───────────────────────── who may see and do what ─────────────────────────

do $$
declare
  t text;
begin
  foreach t in array array['payments', 'links', 'answers', 'ticks'] loop
    execute format('alter table public.%I enable row level security', 'cp_' || t);
    execute format('revoke all on public.%I from anon, authenticated', 'cp_' || t);
    execute format('grant all on public.%I to service_role', 'cp_' || t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', 'cp_' || t);
    execute format('create index on public.%I (updated_at)', 'cp_' || t);
    execute format('create trigger a_touch before insert or update on public.%I for each row execute function private.cp_touch()', 'cp_' || t);
    execute format('create policy "the creator does as they like" on public.%I for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()))', 'cp_' || t);
    if t in ('payments', 'ticks') then
      execute format('create trigger c_by before insert or update on public.%I for each row execute function private.cp_by()', 'cp_' || t);
    end if;
  end loop;
end $$;

/** The bonuses that whoever is asking can earn: all of them, or only the ones shared by the whole team. */
create function private.cp_earns(shared boolean) returns setof uuid language sql stable security definer set search_path = '' as $$
  select b.id from public.cp_bonuses b, (select private.cp_id() as id) me
  where me.id is not null and b.active and (cardinality(b.staff) = 0 or b.staff @> array[me.id]) and (not shared or b.who = 'team')
$$;
grant execute on function private.cp_earns(boolean) to authenticated, service_role;

create policy "see what you have said, and what the team has where it is shared" on public.cp_answers for select to authenticated
  using (staff_id = (select private.cp_id()) or bonus_id in (select private.cp_earns(true)));
create policy "say how you are getting on" on public.cp_answers for insert to authenticated
  with check (staff_id = (select private.cp_id()) and bonus_id in (select private.cp_earns(false)));
create policy "say something else" on public.cp_answers for update to authenticated
  using (staff_id = (select private.cp_id())) with check (staff_id = (select private.cp_id()));
-- there is nothing for an employee to write in here, only to read
create policy "see what has been ticked off" on public.cp_ticks for select to authenticated
  using (staff_id = (select private.cp_id()) or bonus_id in (select private.cp_earns(true)));

-- ───────────────────────── what follows from what ─────────────────────────

/** The day on which what had come in first came to all that was owed, if it does now. The app works it out the same way: paidInFull in src/certiphase/model/money.ts. */
create function private.cp_paid_on(job uuid, due bigint) returns date language sql stable security definer set search_path = '' as $$
  select min(p.on_day) from (
    select x.on_day, sum(x.pence) over (order by x.on_day, x.created_at, x.id) as so_far, sum(x.pence) over () as in_all from public.cp_payments x where x.job_id = job
  ) p where due > 0 and p.so_far >= due and p.in_all >= due
$$;

create function private.cp_money_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- once payments are kept, they are what says whether it is paid
  if exists (select 1 from public.cp_payments p where p.job_id = new.id) then
    new.paid_on := private.cp_paid_on(new.id, coalesce(new.invoice_pence, 0) + coalesce(new.vat_pence, 0));
  end if;
  return new;
end $$;
create trigger d_paid before insert or update on public.cp_money for each row execute function private.cp_money_before();

create function private.cp_payment_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  for one in select j.id from public.cp_jobs j where j.id in (case when tg_op <> 'DELETE' then new.job_id end, case when tg_op <> 'INSERT' then old.job_id end) loop
    -- the rule above fills it in again if there is anything left to go by
    insert into public.cp_money (id) values (one) on conflict (id) do update set paid_on = null;
  end loop;
  return null;
end $$;
create trigger cp_after after insert or update or delete on public.cp_payments for each row execute function private.cp_payment_after();

/** A job that is put away takes the client's details with it, and gives them up when it is brought back out. */
create function private.cp_job_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status not in ('closed', 'cancelled') then
    new.filed := null;
  elsif tg_op = 'UPDATE' and old.filed is not null and old.status in ('closed', 'cancelled') and new.client_id is not distinct from old.client_id then
    new.filed := old.filed;
  else
    new.filed := (select jsonb_build_object('name', c.name, 'kind', c.kind, 'contact', c.contact, 'phone', c.phone, 'phone2', c.phone2, 'email', c.email, 'address', c.address, 'postcode', c.postcode)
      from public.cp_clients c where c.id = new.client_id);
  end if;
  return new;
end $$;
create trigger d_file before insert or update on public.cp_jobs for each row execute function private.cp_job_file();
update public.cp_jobs set filed = null where status in ('closed', 'cancelled');

create function private.cp_job_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and old.status = 'closed' then
    raise exception 'This job is in the archive. Restore it before deleting it.';
  end if;
  return old;
end $$;
create trigger b_gone before delete on public.cp_jobs for each row execute function private.cp_job_gone();

create function private.cp_client_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cp_jobs j where j.client_id = old.id) or exists (select 1 from public.cp_certs c where c.client_id = old.id) then
    raise exception 'This client has jobs or certificates on record, so they cannot be deleted. Archive the client instead.';
  end if;
  return old;
end $$;
create trigger b_gone before delete on public.cp_clients for each row execute function private.cp_client_gone();

create function private.cp_put_away(job uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_jobs j where j.id = job and j.status = 'closed')
$$;
/** Whether the measure that a photo was added to has been ticked off. */
create function private.cp_ticked(answer uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_answers a join public.cp_ticks t on t.bonus_id = a.bonus_id and t.check_id = a.check_id and t.staff_id = a.staff_id and t.from_on = a.from_on
    where a.id = answer and t.passed)
$$;

/** What is on a job in the archive is the creator's to change, and nobody else's. Something added late, by somebody who had no signal, still goes in. */
create function private.cp_kept() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    if private.cp_put_away(old.job_id) then
      raise exception 'This job has been archived, so its records can no longer be changed. Speak to your manager if something needs correcting.';
    end if;
    if tg_table_name = 'cp_files' then
      if private.cp_ticked((to_jsonb(old) ->> 'for_id')::uuid) then
        raise exception 'This measure has been signed off, so its photos can no longer be changed.';
      end if;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
do $$
declare
  t text;
begin
  foreach t in array array['tasks', 'notes', 'files', 'materials', 'certs', 'bills'] loop
    execute format('create trigger b_kept before update or delete on public.%I for each row execute function private.cp_kept()', 'cp_' || t);
  end loop;
end $$;

-- as it was, with what a photo was added to kept as well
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
    end if;
  end if;
  return new;
end $$;

/** The PDF of a certificate goes where the certificate goes: with a job, for whoever is on it, or with a client, for the creator alone. */
create function private.cp_cert_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.file_id is not null and (tg_op = 'INSERT' or new.job_id is distinct from old.job_id or new.file_id is distinct from old.file_id) then
    update public.cp_files f set job_id = new.job_id, hidden = new.job_id is null
    where f.id = new.file_id and f.staff_id is null and (f.job_id is distinct from new.job_id or (new.job_id is null and not f.hidden));
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_certs for each row execute function private.cp_cert_after();

create function private.cp_answer_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.bonus_id := old.bonus_id;
    new.check_id := old.check_id;
    new.staff_id := old.staff_id;
    new.from_on := old.from_on;
  end if;
  if not private.cp_free() then
    if exists (select 1 from public.cp_ticks t where t.bonus_id = new.bonus_id and t.check_id = new.check_id and t.staff_id = new.staff_id and t.from_on = new.from_on and t.passed) then
      raise exception 'This measure has been signed off, so it can no longer be changed.';
    end if;
    if not exists (select 1 from public.cp_bonuses b cross join lateral jsonb_array_elements(b.checks) c where b.id = new.bonus_id and c ->> 'id' = new.check_id::text and coalesce(c ->> 'metric', '') = '') then
      raise exception 'That measure is no longer part of the bonus scheme.';
    end if;
  end if;
  new.said_at := now();
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_answers for each row execute function private.cp_answer_before();

create function private.cp_tick_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.ticked_at := now();
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_ticks for each row execute function private.cp_tick_before();

create function private.cp_measure_called(bonus uuid, which uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(c ->> 'name', '') from public.cp_bonuses b cross join lateral jsonb_array_elements(b.checks) c where b.id = bonus and c ->> 'id' = which::text limit 1), 'A measure')
$$;
create function private.cp_answer_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.said is distinct from old.said or new.note is distinct from old.note then
    perform private.cp_tell_boss('measure', private.cp_first(new.staff_id) || case new.said when 'done' then ' completed: ' else ' did not complete: ' end || private.cp_measure_called(new.bonus_id, new.check_id),
      coalesce(nullif(new.note, ''), case new.said when 'done' then 'Ready for you to check and sign off' else 'No reason was given' end), 'bonus', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_answers for each row execute function private.cp_answer_after();
create function private.cp_tick_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.passed is distinct from old.passed or new.reply is distinct from old.reply then
    perform private.cp_tell(new.staff_id, 'measure', case when new.passed then 'Signed off: ' else 'Not signed off: ' end || private.cp_measure_called(new.bonus_id, new.check_id), new.reply, 'bonus', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_ticks for each row execute function private.cp_tick_after();

revoke all on function private.cp_paid_on(uuid, bigint), private.cp_measure_called(uuid, uuid) from public;

-- ───────────────────────── fetching it all ─────────────────────────

-- as it was, with the new tables in it. The app knows by them that all of this is here
create or replace function public.cp_pull(since timestamptz default null, only_these text[] default null) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  t text;
  got jsonb;
  n bigint;
  found_rows jsonb := '{}';
  counts jsonb := '{}';
begin
  if private.cp_id() is null then raise exception 'You do not have access to Certiphase.' using errcode = '42501'; end if;
  foreach t in array array['settings', 'staff', 'people', 'pay', 'clients', 'jobs', 'money', 'payments', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave',
    'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'reviews', 'posts', 'seen', 'quals', 'kit', 'costs', 'alerts', 'log'] loop
    if only_these is null or t = any (only_these) then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)) filter (where $1 is null or x.updated_at > $1), ''[]''::jsonb), count(*) from public.%I x', 'cp_' || t) into got, n using since;
      if got <> '[]'::jsonb then found_rows := found_rows || jsonb_build_object(t, got); end if;
      counts := counts || jsonb_build_object(t, n);
    end if;
  end loop;
  -- a little is asked for twice, so that something being written as this was read is not missed
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts);
end $$;

-- as it was, but that an employee is told what the measures of a bonus go by as well
create or replace function public.cp_measures(from_on date, to_on date) returns table (staff_id uuid, metric text, value numeric, "of" int)
language sql stable security definer set search_path = '' as $$
  with me as (select private.cp_id() as id, private.is_creator() as boss),
  mine as (select b.* from public.cp_bonuses b, me where b.active and (cardinality(b.staff) = 0 or b.staff @> array[me.id])),
  told as (select mine.metric, mine.who from mine union select c ->> 'metric', mine.who from mine cross join lateral jsonb_array_elements(mine.checks) c where c ->> 'metric' is not null),
  span as (select from_on::timestamp at time zone 'Europe/London' as a, (to_on + 1)::timestamp at time zone 'Europe/London' as z),
  done as (
    select j.id, case when cardinality(j.staff) > 0 then j.staff when j.finished_by is not null then array[j.finished_by] else '{}' end as staff, j.returns, j.due_on,
      (j.finished_at at time zone 'Europe/London')::date as day, coalesce(m.invoice_pence, m.quote_pence, 0) as pence,
      exists (select 1 from public.cp_files f where f.job_id = j.id and f.kind = 'before') and exists (select 1 from public.cp_files f where f.job_id = j.id and f.kind = 'after') as pictured
    from span, public.cp_jobs j left join public.cp_money m on m.id = j.id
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

-- ───────────────────────── photos and papers ─────────────────────────

-- as it was, and a certificate that came in with a client can be read by whoever is on the job it has been put with since
create or replace function private.cp_file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  part text[] := string_to_array(path, '/');
  me uuid := private.cp_id();
begin
  if me is null or array_length(part, 1) <> 3 then return false; end if;
  if private.is_creator() then return part[1] in ('jobs', 'staff', 'team', 'boss'); end if;
  if part[1] = 'team' then return not writing; end if;
  if part[1] = 'boss' then
    return not writing and exists (select 1 from public.cp_files f where (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path) and not f.hidden and f.job_id in (select private.cp_mine()));
  end if;
  -- anybody's face goes beside their name
  if part[1] = 'staff' and not writing and exists (select 1 from public.cp_staff s where s.photo = path) then return true; end if;
  if part[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  if part[1] = 'staff' then return part[2]::uuid = me; end if;
  if part[1] = 'jobs' then
    return part[2]::uuid in (select private.cp_mine()) and (writing or not exists (select 1 from public.cp_files f where f.hidden and (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path)));
  end if;
  return false;
end $$;

/** A photo or a paper on a job in the archive, or beside a measure that has been ticked off: it stays as it is, for all but the creator. */
create function private.cp_file_kept(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select not private.is_creator() and exists (select 1 from public.cp_files f where (f.path = cp_file_kept.path or f.thumb = cp_file_kept.path) and (private.cp_put_away(f.job_id) or private.cp_ticked(f.for_id)))
$$;
grant execute on function private.cp_file_kept(text) to authenticated;
drop policy "certiphase: send one again" on storage.objects;
create policy "certiphase: send one again" on storage.objects for update to authenticated
  using (bucket_id = 'certiphase' and private.cp_file_ok(name, true) and (owner_id = (select auth.uid())::text or (select private.is_creator())) and not private.cp_file_kept(name)) with check (bucket_id = 'certiphase' and private.cp_file_ok(name, true));
drop policy "certiphase: remove your own" on storage.objects;
create policy "certiphase: remove your own" on storage.objects for delete to authenticated
  using (bucket_id = 'certiphase' and private.cp_file_ok(name, true) and (owner_id = (select auth.uid())::text or (select private.is_creator())) and not private.cp_file_kept(name));

-- as it was, with the photos of measures and the certificates of clients in it
create or replace function public.cp_loose() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'Only the creator can do that' using errcode = '42501'; end if;
  -- these are only ever part of something else, and are not shown without it
  delete from public.cp_files f where f.created_at < now() - interval '14 days'
    and (f.for_id is not null or f.kind in ('invoice', 'receipt') or (f.kind = 'certificate' and (f.job_id is not null or f.path like 'boss/certs/%')))
    and not exists (select 1 from public.cp_answers x where x.id = f.for_id)
    and not exists (select 1 from public.cp_bills x where x.file_id = f.id or f.id = any (x.pages)) and not exists (select 1 from public.cp_costs x where x.file_id = f.id or f.id = any (x.pages))
    and not exists (select 1 from public.cp_certs x where x.file_id = f.id) and not exists (select 1 from public.cp_quals x where x.file_id = f.id)
    and not exists (select 1 from public.cp_leave x where x.file_id = f.id) and not exists (select 1 from public.cp_posts x where x.file_id = f.id);
  return query
    select o.name from storage.objects o where o.bucket_id = 'certiphase' and o.created_at < now() - interval '14 days'
      and not exists (select 1 from public.cp_files f where f.path = o.name) and not exists (select 1 from public.cp_files f where f.thumb = o.name)
      and not exists (select 1 from public.cp_staff s where s.photo = o.name)
    limit 500;
end $$;
