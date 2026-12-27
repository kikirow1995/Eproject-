-- More for the Certiphase section, on top of what the three files before it set up:
--
--   tasks            the creator sends somebody something to do, once or again and again. They say when it is done, with a
--                    photo, and only the creator can sign it off. It can be needed for a bonus, or pay an amount of its own
--   equipment lists  what has been handed over to somebody, which they sign for. Once it is signed it stays as it was signed:
--                    to change it is to make a new one, to be signed again
--
-- Nothing that is there is changed.

-- ───────────────────────── tasks ─────────────────────────

/** Something the creator has asked somebody to do. (cp_tasks is the list of things to do on a job.) */
create table public.cp_todos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  about text not null default '' check (length(about) <= 4000),
  /** Who is to do it. Each of them does it for themselves. With nobody in it, it is for every employee. */
  staff uuid[] not null default '{}' check (cardinality(staff) <= 500),
  every text not null default 'once' check (every in ('once', 'days', 'week', 'fortnight', 'month', 'quarter', 'year')),
  /** For one that is done on certain days of the week: which, with Monday as 1. */
  days int[] not null default '{}' check (days <@ array[1, 2, 3, 4, 5, 6, 7]),
  /** The day it is due, or first due. */
  starts_on date not null,
  /** For one that comes round again: the last day it can be due. */
  ends_on date,
  /** Whoever was added after it had begun, and the day they were: { "<id>": "2027-02-01" }. Nothing is asked of them from before. */
  since jsonb not null default '{}' check (jsonb_typeof(since) = 'object' and octet_length(since::text) < 40000),
  /** It cannot be said to be done without a photo. */
  photo boolean not null default true,
  /** The bonus that is only paid once this has been signed off. */
  bonus_id uuid references public.cp_bonuses (id) on delete set null,
  /** Or what it pays by itself, each time it is signed off. */
  pence bigint not null default 0 check (pence between 0 and 100000000),
  paid_by text not null default 'wages' check (paid_by in ('wages', 'bank', 'cash', 'voucher', 'other')),
  paid_how text not null default '' check (length(paid_how) <= 200),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint one_or_the_other check (bonus_id is null or pence = 0),
  constraint some_days check (every <> 'days' or cardinality(days) > 0)
);
create index cp_todos_bonus on public.cp_todos (bonus_id);

/** What somebody says about one of their tasks, for the day it is due. Its photos are the files with its id in for_id. */
create table public.cp_dones (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references public.cp_todos (id) on delete cascade,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  due_on date not null,
  said text not null check (said in ('done', 'not')),
  note text not null default '' check (length(note) <= 2000),
  said_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (todo_id, staff_id, due_on)
);
create index cp_dones_staff on public.cp_dones (staff_id);

/** The creator's sign-off, or that it has been sent back. Nobody else can write one. */
create table public.cp_passes (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references public.cp_todos (id) on delete cascade,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  due_on date not null,
  passed boolean not null,
  reply text not null default '' check (length(reply) <= 1000),
  ticked_at timestamptz not null default now(),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (todo_id, staff_id, due_on)
);
create index cp_passes_staff on public.cp_passes (staff_id);

-- ───────────────────────── equipment lists ─────────────────────────

/**
 * What somebody has been handed: one of these for each time it has been changed, the last of them being how it is now.
 * items: [{ "id": "…", "name": "Multifunction tester", "ident": "SN 1234", "qty": 1, "state": "good", "note": "", "given_on": "2027-01-04", "back_on": null, "kit_id": null }, …]
 */
create table public.cp_handovers (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 300 and octet_length(items::text) < 200000),
  /** What they put their name to. */
  words text not null default '' check (length(words) <= 4000),
  /** Goes up by one each time what is on it changes, so that nobody signs for something other than what they were shown. */
  rev int not null default 1,
  /** What whoever it is for says is wrong with it. */
  query text not null default '' check (length(query) <= 1000),
  signed_name text not null default '' check (length(signed_name) <= 200),
  signed_rev int,
  signed_at timestamptz,
  /** Whose sign-in it was signed on: their own, or the creator's with the two of them there. */
  signed_by uuid references public.cp_staff (id) on delete set null,
  sign_id uuid references public.cp_files (id) on delete set null,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_handovers_staff on public.cp_handovers (staff_id);
create index cp_handovers_sign on public.cp_handovers (sign_id);
-- only ever one at a time that is waiting to be signed
create unique index cp_handovers_open on public.cp_handovers (staff_id) where signed_at is null;

-- ───────────────────────── who may see and do what ─────────────────────────

do $$
declare
  t text;
begin
  foreach t in array array['todos', 'dones', 'passes', 'handovers'] loop
    execute format('alter table public.%I enable row level security', 'cp_' || t);
    execute format('revoke all on public.%I from anon, authenticated', 'cp_' || t);
    execute format('grant all on public.%I to service_role', 'cp_' || t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', 'cp_' || t);
    execute format('create index on public.%I (updated_at)', 'cp_' || t);
    execute format('create trigger a_touch before insert or update on public.%I for each row execute function private.cp_touch()', 'cp_' || t);
    execute format('create policy "the creator does as they like" on public.%I for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()))', 'cp_' || t);
    if t <> 'dones' then
      execute format('create trigger c_by before insert or update on public.%I for each row execute function private.cp_by()', 'cp_' || t);
    end if;
  end loop;
end $$;

create policy "see the tasks you have been sent" on public.cp_todos for select to authenticated
  using ((select private.cp_id()) is not null and (cardinality(staff) = 0 or staff @> array[(select private.cp_id())]));

/** The tasks that whoever is asking has been sent. */
create function private.cp_asked() returns setof uuid language sql stable security definer set search_path = '' as $$
  select t.id from public.cp_todos t, (select private.cp_id() as id) me where me.id is not null and (cardinality(t.staff) = 0 or t.staff @> array[me.id])
$$;
grant execute on function private.cp_asked() to authenticated, service_role;

create policy "see what you have said" on public.cp_dones for select to authenticated using (staff_id = (select private.cp_id()));
create policy "say how you are getting on" on public.cp_dones for insert to authenticated
  with check (staff_id = (select private.cp_id()) and todo_id in (select private.cp_asked()));
create policy "say something else" on public.cp_dones for update to authenticated
  using (staff_id = (select private.cp_id())) with check (staff_id = (select private.cp_id()) and todo_id in (select private.cp_asked()));
-- there is nothing for an employee to write in here, only to read
create policy "see what has been signed off" on public.cp_passes for select to authenticated using (staff_id = (select private.cp_id()));

create policy "see your own equipment lists" on public.cp_handovers for select to authenticated using (staff_id = (select private.cp_id()));
-- what they can change on it is seen to below: only to sign it, or to say what is wrong with it
create policy "sign for it, or say what is wrong" on public.cp_handovers for update to authenticated
  using (staff_id = (select private.cp_id())) with check (staff_id = (select private.cp_id()));

-- ───────────────────────── what follows from what: tasks ─────────────────────────

/** Everybody a task is for. */
create function private.cp_todo_for(staff uuid[]) returns setof uuid language sql stable security definer set search_path = '' as $$
  select s.id from public.cp_staff s where s.active and case when cardinality(staff) = 0 then not s.boss else staff @> array[s.id] end
$$;
create function private.cp_todo_when(t public.cp_todos) returns text language sql stable set search_path = '' as $$
  select case t.every when 'once' then 'Due ' when 'days' then 'On set days each week, from ' when 'week' then 'Every week, next due ' when 'fortnight' then 'Every two weeks, next due '
    when 'month' then 'Every month, next due ' when 'quarter' then 'Every three months, next due ' else 'Every year, next due ' end || private.cp_days(t.starts_on, t.starts_on)
$$;

create function private.cp_todo_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  if tg_op = 'INSERT' then
    new.since := '{}';
  else
    new.since := old.since;
    if new.staff is distinct from old.staff then
      for one in select x from private.cp_todo_for(new.staff) x except select y from private.cp_todo_for(old.staff) y loop
        new.since := new.since || jsonb_build_object(one, (now() at time zone 'Europe/London')::date);
      end loop;
    end if;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_todos for each row execute function private.cp_todo_before();

create function private.cp_todo_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  for one in select private.cp_todo_for(new.staff) loop
    if tg_op = 'INSERT' or not exists (select 1 from private.cp_todo_for(old.staff) y where y = one) then
      perform private.cp_tell(one, 'task', 'New task: ' || new.title, private.cp_todo_when(new), 'tasks', new.id);
    elsif (new.title, new.about, new.every, new.days, new.starts_on, new.photo) is distinct from (old.title, old.about, old.every, old.days, old.starts_on, old.photo) then
      perform private.cp_tell(one, 'task', 'Task updated: ' || new.title, private.cp_todo_when(new), 'tasks', new.id);
    end if;
  end loop;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_todos for each row execute function private.cp_todo_after();

create function private.cp_done_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.cp_todos;
begin
  if tg_op = 'UPDATE' then
    new.todo_id := old.todo_id;
    new.staff_id := old.staff_id;
    new.due_on := old.due_on;
  end if;
  if not private.cp_free() then
    select * into t from public.cp_todos x where x.id = new.todo_id;
    if exists (select 1 from public.cp_passes p where p.todo_id = new.todo_id and p.staff_id = new.staff_id and (p.due_on = new.due_on or t.every = 'once') and p.passed) then
      raise exception 'This task has been signed off, so it can no longer be changed.';
    end if;
    if new.said = 'done' and t.photo and not exists (select 1 from public.cp_files f where f.for_id = new.id and f.staff_id = new.staff_id) then
      raise exception 'This task needs a photo before it can be sent as completed.';
    end if;
  end if;
  new.said_at := now();
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_dones for each row execute function private.cp_done_before();

create function private.cp_todo_called(which uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select t.title from public.cp_todos t where t.id = which), 'A task')
$$;
create function private.cp_done_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.said is distinct from old.said or new.note is distinct from old.note then
    perform private.cp_tell_boss('task', private.cp_first(new.staff_id) || case new.said when 'done' then ' completed: ' else ' did not complete: ' end || private.cp_todo_called(new.todo_id),
      coalesce(nullif(new.note, ''), case new.said when 'done' then 'Ready for you to check and sign off' else 'No reason was given' end), 'tasks', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_dones for each row execute function private.cp_done_after();

create trigger b_guard before insert or update on public.cp_passes for each row execute function private.cp_tick_before();

/** They are told. Where the task pays something by itself, that is given to them as it is signed off, and taken back with it unless it has been paid. */
create function private.cp_pass_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.cp_todos;
begin
  if tg_op <> 'INSERT' and (tg_op = 'DELETE' or (old.passed and not new.passed)) then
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
create trigger cp_after after insert or update or delete on public.cp_passes for each row execute function private.cp_pass_after();

-- ───────────────────────── what follows from what: equipment lists ─────────────────────────

create function private.cp_handover_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- the database itself, letting go of a file or of somebody whose account has been deleted
  if auth.uid() is null or pg_trigger_depth() > 1 then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then
    if old.signed_at is not null then raise exception 'A signed equipment list is kept as a record, so it cannot be deleted.'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    new.rev := 1;
    new.query := '';
    new.signed_name := '';
    new.signed_rev := null;
    new.signed_at := null;
    new.signed_by := null;
    new.sign_id := null;
    return new;
  end if;
  if old.signed_at is not null then raise exception 'This equipment list has been signed, so it can no longer be changed. Make a new version of it instead.'; end if;
  new.staff_id := old.staff_id;
  if not private.is_creator() then
    new.items := old.items;
    new.words := old.words;
  end if;
  new.rev := old.rev;
  if new.items is distinct from old.items or new.words is distinct from old.words then
    new.rev := old.rev + 1;
    -- it has been put right, or at least looked at
    new.query := '';
  end if;
  if new.sign_id is null or btrim(new.signed_name) = '' then
    new.signed_name := '';
    new.signed_rev := null;
    new.signed_at := null;
    new.signed_by := null;
    new.sign_id := null;
    return new;
  end if;
  if new.signed_rev is distinct from new.rev then raise exception 'This equipment list was changed before it was signed. Check the latest version and sign it again.'; end if;
  if not exists (select 1 from public.cp_files f where f.id = new.sign_id and f.for_id = new.id and f.staff_id = new.staff_id and f.kind = 'signature') then
    raise exception 'The signature could not be saved. Sign the list again.';
  end if;
  new.signed_at := now();
  new.signed_by := auth.uid();
  new.query := '';
  return new;
end $$;
create trigger b_guard before insert or update or delete on public.cp_handovers for each row execute function private.cp_handover_before();

create function private.cp_handover_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n int := (select count(*) from jsonb_array_elements(new.items) x where x ->> 'back_on' is null);
  many text := case when n = 1 then '1 item' else n || ' items' end;
begin
  if tg_op = 'INSERT' then
    perform private.cp_tell(new.staff_id, 'handover', 'Equipment list to check and sign', many, 'kit', new.staff_id);
  elsif new.signed_at is not null and old.signed_at is null then
    perform private.cp_tell_boss('handover', private.cp_first(new.staff_id) || ' signed their equipment list', many, 'kit', new.staff_id);
    -- signed on the creator's device, with the two of them there: they are told that it was, in case they were not
    perform private.cp_tell(new.staff_id, 'handover', 'Your equipment list has been signed', many || ', signed in person as ' || new.signed_name, 'kit', new.staff_id);
  elsif new.rev is distinct from old.rev then
    perform private.cp_tell(new.staff_id, 'handover', 'Your equipment list has changed', 'Check it and sign it', 'kit', new.staff_id);
  elsif new.query <> '' and new.query is distinct from old.query then
    perform private.cp_tell_boss('handover', private.cp_first(new.staff_id) || ' has a query about their equipment list', new.query, 'kit', new.staff_id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_handovers for each row execute function private.cp_handover_after();

-- as it was, but that something on their equipment list is not told of twice
create or replace function private.cp_kit_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.staff_id is not null and (tg_op = 'INSERT' or new.staff_id is distinct from old.staff_id)
    and not exists (select 1 from public.cp_handovers h where h.staff_id = new.staff_id and h.items @> jsonb_build_array(jsonb_build_object('kit_id', new.id))) then
    perform private.cp_tell(new.staff_id, 'kit', 'Assigned to you: ' || new.name, new.ident, 'kit', new.id);
  end if;
  if tg_op = 'UPDATE' and new.fault <> '' and new.fault is distinct from old.fault then
    perform private.cp_tell_boss('kit', 'Fault reported: ' || new.name, new.fault, 'kit', new.id);
  end if;
  return null;
end $$;

-- ───────────────────────── photos and papers ─────────────────────────

-- as it was, with the photos of tasks and the signatures on equipment lists in it
create or replace function private.cp_ticked(answer uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_answers a join public.cp_ticks t on t.bonus_id = a.bonus_id and t.check_id = a.check_id and t.staff_id = a.staff_id and t.from_on = a.from_on
      where a.id = answer and t.passed)
    or exists (select 1 from public.cp_dones d join public.cp_passes p on p.todo_id = d.todo_id and p.staff_id = d.staff_id and p.due_on = d.due_on where d.id = answer and p.passed)
    or exists (select 1 from public.cp_handovers h where h.id = answer and h.signed_at is not null)
$$;

-- as it was, but that a signature stays with what it was put to, whoever it is that would take it off
create or replace function private.cp_kept() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'cp_files' and auth.uid() is not null and pg_trigger_depth() <= 1 then
    if exists (select 1 from public.cp_handovers h where h.sign_id = (to_jsonb(old) ->> 'id')::uuid and h.signed_at is not null) then
      raise exception 'This signature belongs to a signed equipment list, so it can no longer be changed.';
    end if;
  end if;
  if not private.cp_free() then
    if private.cp_put_away(old.job_id) then
      raise exception 'This job has been archived, so its records can no longer be changed. Speak to your manager if something needs correcting.';
    end if;
    if tg_table_name = 'cp_files' then
      if private.cp_ticked((to_jsonb(old) ->> 'for_id')::uuid) then
        raise exception 'This has been signed off, so its photos can no longer be changed.';
      end if;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- as it was, but that nobody is told of a photo or a signature that is only part of something else
create or replace function private.cp_file_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  if new.job_id is not null or new.hidden or new.for_id is not null then return null; end if;
  if new.staff_id is not null then
    perform private.cp_tell(new.staff_id, 'paper', case new.kind when 'payslip' then 'New payslip' when 'contract' then 'New contract' else 'New document' end, new.name, 'papers', new.id);
  elsif new.must_read then
    for one in select s.id from public.cp_staff s where s.active loop
      perform private.cp_tell(one, 'paper', 'Document to read and acknowledge', new.name, 'papers', new.id);
    end loop;
  end if;
  return null;
end $$;

-- as it was, with the photos of tasks and the signatures on equipment lists kept
create or replace function public.cp_loose() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'Only the creator can do that' using errcode = '42501'; end if;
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

revoke all on function private.cp_todo_for(uuid[]), private.cp_todo_when(public.cp_todos), private.cp_todo_called(uuid) from public;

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
