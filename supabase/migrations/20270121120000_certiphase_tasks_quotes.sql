-- Three things in the Certiphase section:
--
--   private tasks   anybody can make one that nobody else can see, the creator included where it is somebody else's. Whoever made it chooses who to share it with,
--                   if anybody, and whoever does it says what was done, with a photo or in words. Then whoever made it signs it off, or sends it back
--   who is above    the creator says who each person reports to. Somebody with people below them, however far down, can send them tasks, and sign them off
--   quotes          a price for a customer that is written here, for somebody with no job yet and no build. Accepted, it becomes a job
--
-- No row that is there is changed. It can be run twice. An app from before this goes on as it did: what it sends says nothing of these, and what was put in stays.

begin;

-- They are held for a moment to be given their columns. They are waited for a little at a time, so that nobody's phone is kept waiting behind this
do $$
declare
  was text := current_setting('lock_timeout');
begin
  perform set_config('lock_timeout', '3s', true);
  for i in 1..60 loop
    begin
      lock table public.cp_staff in access exclusive mode;
      lock table public.cp_todos, public.cp_dones, public.cp_passes, public.cp_files in access exclusive mode nowait;
      lock table public.cp_clients, public.cp_jobs in share row exclusive mode nowait;
      exit;
    exception when lock_not_available then
      perform pg_sleep(0.1);
    end;
  end loop;
  perform set_config('lock_timeout', was, true);
end $$;

-- ───────────────────────── who is above whom ─────────────────────────

/** Who they report to. Nothing: to the creator, who is above everybody. */
alter table public.cp_staff add column if not exists above uuid references public.cp_staff (id) on delete set null;
create index if not exists cp_staff_above on public.cp_staff (above);

/** Everybody below somebody, however far down. */
create or replace function private.cp_below(who uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  with recursive down (id) as (
    select s.id from public.cp_staff s where s.above = who
    -- each of them once, whatever two devices have made of it between them
    union
    select s.id from public.cp_staff s join down on s.above = down.id
  )
  select id from down where id <> who
$$;

-- as it was, and who somebody reports to is for the creator to say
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

-- ───────────────────────── tasks ─────────────────────────

alter table public.cp_todos
  /** Nobody can see it but whoever made it, and those they have shared it with: those are in `staff`, and with nobody there it is theirs alone. Any one of them can do it, and it is then done. */
  add column if not exists private boolean not null default false,
  /** Whoever does it is to say what was done, or to show it in a photo. */
  add column if not exists told boolean not null default false;
/** The task that a photo is for. Until this a photo only said which answer it was for, which is not there yet when the photo goes in. */
alter table public.cp_files add column if not exists todo_id uuid references public.cp_todos (id) on delete cascade;
create index if not exists cp_files_todo on public.cp_files (todo_id) where todo_id is not null;
create index if not exists cp_todos_by on public.cp_todos (by_id);

/** What somebody has been asked to do, and what they have made or been let into themselves. */
create or replace function private.cp_asked() returns setof uuid language sql stable security definer set search_path = '' as $$
  select t.id from public.cp_todos t, (select private.cp_id() as id) me
  where me.id is not null and (t.staff @> array[me.id] or (t.private and t.by_id = me.id) or (not t.private and cardinality(t.staff) = 0))
$$;
/** The tasks of which somebody sees all that is said and shown: what they made, a private one they have been let into and, for the creator, every one that is not private. */
create or replace function private.cp_tasks_open() returns setof uuid language sql stable security definer set search_path = '' as $$
  select t.id from public.cp_todos t, (select private.cp_id() as id, private.is_creator() as boss) me
  where me.id is not null and (t.by_id = me.id or (t.private and t.staff @> array[me.id]) or (me.boss and not t.private))
$$;
/** And the ones that they can sign off: what they made and, for the creator, whatever they can see. */
create or replace function private.cp_tasks_judged() returns setof uuid language sql stable security definer set search_path = '' as $$
  select t.id from public.cp_todos t, (select private.cp_id() as id, private.is_creator() as boss) me
  where me.id is not null and (t.by_id = me.id or (me.boss and (not t.private or t.staff @> array[me.id])))
$$;
/** Everybody that a task is for. A private one: whoever it has been shared with. */
create or replace function private.cp_todo_to(t public.cp_todos) returns setof uuid language sql stable security definer set search_path = '' as $$
  select x from private.cp_todo_for(t.staff) x where not t.private or (cardinality(t.staff) > 0 and x is distinct from t.by_id)
$$;
/** Whether it was made by the creator, or from before that was kept. */
create or replace function private.cp_by_boss(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select who is null or exists (select 1 from public.cp_staff s where s.id = who and s.boss)
$$;

-- whoever is not the creator has only ever been able to read these. Now what somebody made is theirs, and a private one of somebody else's is not the creator's to see
alter policy "the creator does as they like" on public.cp_todos
  using ((select private.is_creator()) and (not private or by_id = (select auth.uid()))) with check ((select private.is_creator()) and (not private or by_id = (select auth.uid())));
alter policy "see the tasks you have been sent" on public.cp_todos
  using ((select private.cp_id()) is not null and (staff @> array[(select private.cp_id())] or by_id = (select private.cp_id()) or (not private and cardinality(staff) = 0)));
drop policy if exists "make a task" on public.cp_todos;
create policy "make a task" on public.cp_todos for insert to authenticated with check (by_id = (select private.cp_id()));
drop policy if exists "change what you made" on public.cp_todos;
create policy "change what you made" on public.cp_todos for update to authenticated using (by_id = (select private.cp_id())) with check (by_id = (select private.cp_id()));
drop policy if exists "take away what you made" on public.cp_todos;
create policy "take away what you made" on public.cp_todos for delete to authenticated using (by_id = (select private.cp_id()));

alter policy "the creator does as they like" on public.cp_dones
  using ((select private.is_creator()) and todo_id in (select t.id from public.cp_todos t where not t.private or t.by_id = (select auth.uid())))
  with check ((select private.is_creator()) and todo_id in (select t.id from public.cp_todos t where not t.private or t.by_id = (select auth.uid())));
alter policy "see what you have said" on public.cp_dones using (staff_id = (select private.cp_id()) or todo_id in (select private.cp_tasks_open()));
-- on a private one, one of those who share it can do it over after it was sent back to another. It is theirs then
alter policy "say something else" on public.cp_dones
  using (staff_id = (select private.cp_id()) or todo_id in (select private.cp_tasks_open())) with check (staff_id = (select private.cp_id()) and todo_id in (select private.cp_asked()));

alter policy "the creator does as they like" on public.cp_passes
  using ((select private.is_creator()) and todo_id in (select private.cp_tasks_judged())) with check ((select private.is_creator()) and todo_id in (select private.cp_tasks_judged()));
alter policy "see what has been signed off" on public.cp_passes using (staff_id = (select private.cp_id()) or todo_id in (select private.cp_tasks_open()));
drop policy if exists "sign off what you asked for" on public.cp_passes;
create policy "sign off what you asked for" on public.cp_passes for all to authenticated using (todo_id in (select private.cp_tasks_judged())) with check (todo_id in (select private.cp_tasks_judged()));

alter policy "the creator does as they like" on public.cp_files
  using ((select private.is_creator()) and (todo_id is null or todo_id in (select private.cp_tasks_open()))) with check ((select private.is_creator()) and (todo_id is null or todo_id in (select private.cp_tasks_open())));
drop policy if exists "see what has been shown for a task" on public.cp_files;
create policy "see what has been shown for a task" on public.cp_files for select to authenticated using (todo_id is not null and todo_id in (select private.cp_tasks_open()));

create or replace function private.cp_todo_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
  maker uuid := case when tg_op = 'UPDATE' then old.by_id when private.is_creator() or auth.uid() is null then coalesce(new.by_id, auth.uid()) else auth.uid() end;
begin
  if tg_op = 'INSERT' then
    new.since := '{}';
  else
    new.since := old.since;
  end if;
  -- what pays anything is the creator's to ask for
  if not private.cp_by_boss(maker) then
    new.pence := 0;
    new.bonus_id := null;
  end if;
  if new.private then
    -- whoever made it is in it as it is, and it is not said of them that it has been shared with them
    new.staff := array_remove(new.staff, maker);
    return new;
  end if;
  if not private.cp_free() then
    if cardinality(new.staff) = 0 then raise exception 'Choose who this task is for.'; end if;
    -- somebody who has been moved since keeps what they were sent
    if exists (select 1 from unnest(new.staff) x where x <> maker and x not in (select private.cp_below(maker)) and (tg_op = 'INSERT' or old.private or not old.staff @> array[x])) then
      raise exception 'You can only send tasks to people who are below you.';
    end if;
  end if;
  if tg_op = 'UPDATE' and not old.private and new.staff is distinct from old.staff then
    for one in select x from private.cp_todo_for(new.staff) x except select y from private.cp_todo_for(old.staff) y loop
      new.since := new.since || jsonb_build_object(one, (now() at time zone 'Europe/London')::date);
    end loop;
  end if;
  return new;
end $$;

create or replace function private.cp_todo_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
  had uuid[] := case when tg_op = 'UPDATE' then array(select private.cp_todo_to(old)) else '{}' end;
  head text := case when new.private then private.cp_first(new.by_id) || ' shared a task with you: ' when private.cp_by_boss(new.by_id) then 'New task: ' else 'New task from ' || private.cp_first(new.by_id) || ': ' end;
begin
  for one in select private.cp_todo_to(new) loop
    if not had @> array[one] then
      perform private.cp_tell(one, 'task', head || new.title, private.cp_todo_when(new), 'tasks', new.id);
    elsif (new.title, new.about, new.every, new.days, new.starts_on, new.photo) is distinct from (old.title, old.about, old.every, old.days, old.starts_on, old.photo) then
      perform private.cp_tell(one, 'task', 'Task updated: ' || new.title, private.cp_todo_when(new), 'tasks', new.id);
    end if;
  end loop;
  -- somebody it is not shared with any more is left with nothing that says what it was
  if new.private and tg_op = 'UPDATE' then
    delete from public.cp_alerts a where a.kind = 'task' and a.to_id is distinct from new.by_id and not exists (select 1 from private.cp_todo_to(new) y where y = a.to_id)
      and (a.ref = new.id or a.ref in (select d.id from public.cp_dones d where d.todo_id = new.id) or a.ref in (select p.id from public.cp_passes p where p.todo_id = new.id));
  end if;
  return null;
end $$;

create or replace function private.cp_done_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.cp_todos;
  shown boolean;
begin
  select * into t from public.cp_todos x where x.id = case when tg_op = 'UPDATE' then old.todo_id else new.todo_id end;
  if tg_op = 'UPDATE' then
    new.todo_id := old.todo_id;
    new.due_on := old.due_on;
    if not t.private then
      new.staff_id := old.staff_id;
    elsif new.staff_id is distinct from old.staff_id and auth.uid() is not null and old.said = 'done'
      and not exists (select 1 from public.cp_passes p where p.todo_id = old.todo_id and (p.due_on = old.due_on or t.every = 'once') and not p.passed and p.ticked_at >= old.said_at) then
      raise exception '% has already completed this task.', private.cp_first(old.staff_id);
    end if;
  end if;
  if not private.cp_free() and exists (select 1 from public.cp_passes p where p.todo_id = new.todo_id and (t.private or p.staff_id = new.staff_id) and (p.due_on = new.due_on or t.every = 'once') and p.passed) then
    raise exception 'This task has been signed off, so it can no longer be changed.';
  end if;
  if new.said = 'done' and auth.uid() is not null and pg_trigger_depth() <= 1 then
    shown := exists (select 1 from public.cp_files f where f.for_id = new.id and (t.private or f.staff_id = new.staff_id));
    if t.photo and not shown and not private.is_creator() then raise exception 'This task needs a photo before it can be sent as completed.'; end if;
    -- somebody's own list, which nobody else is in on, is theirs to tick off
    if t.told and not shown and btrim(new.note) = '' and not (t.private and cardinality(t.staff) = 0) then
      raise exception 'Say what was done, or add a photo, before this is sent as completed.';
    end if;
  end if;
  new.said_at := now();
  return new;
end $$;

create or replace function private.cp_done_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.cp_todos;
  head text;
  words text;
begin
  if tg_op = 'INSERT' or (new.said, new.note, new.staff_id) is distinct from (old.said, old.note, old.staff_id) then
    select * into t from public.cp_todos x where x.id = new.todo_id;
    head := private.cp_first(new.staff_id) || case new.said when 'done' then ' completed: ' else ' did not complete: ' end || private.cp_todo_called(new.todo_id);
    words := coalesce(nullif(new.note, ''), case new.said when 'done' then 'Ready for you to check and sign off' else 'No reason was given' end);
    -- whoever asked for it is the one who is waiting. Somebody who has left is not
    if t.private or (not private.cp_by_boss(t.by_id) and exists (select 1 from public.cp_staff s where s.id = t.by_id and s.active)) then
      perform private.cp_tell(t.by_id, 'task', head, words, 'tasks', new.id);
    else
      perform private.cp_tell_boss('task', head, words, 'tasks', new.id);
    end if;
  end if;
  return null;
end $$;

/** On a private one it is signed off for whoever did it, whoever that was when the app that sent this last looked. */
create or replace function private.cp_pass_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  did uuid;
begin
  new.ticked_at := now();
  select d.staff_id into did from public.cp_dones d join public.cp_todos t on t.id = d.todo_id where t.id = new.todo_id and t.private and (d.due_on = new.due_on or t.every = 'once') order by d.said_at desc limit 1;
  new.staff_id := coalesce(did, new.staff_id);
  return new;
end $$;
drop trigger if exists b_guard on public.cp_passes;
create trigger b_guard before insert or update on public.cp_passes for each row execute function private.cp_pass_before();

create or replace function private.cp_pass_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.cp_todos;
begin
  if (tg_op = 'DELETE' and exists (select 1 from public.cp_todos x where x.id = old.todo_id)) or (tg_op = 'UPDATE' and old.passed and not new.passed) then
    delete from public.cp_awards a where a.id = old.id and a.paid_on is null;
  end if;
  if tg_op = 'DELETE' then return null; end if;
  select * into t from public.cp_todos x where x.id = new.todo_id;
  if tg_op = 'INSERT' or new.passed is distinct from old.passed or new.reply is distinct from old.reply then
    perform private.cp_tell(new.staff_id, 'task', case when new.passed then 'Signed off: ' else 'Returned to you: ' end || private.cp_todo_called(new.todo_id), new.reply, 'tasks', new.id);
    -- the creator can sign off what somebody else asked for, and then whoever that was has nothing more to wait for
    if t.by_id is distinct from new.staff_id and not private.cp_by_boss(t.by_id) then
      perform private.cp_tell(t.by_id, 'task', case when new.passed then 'Signed off by ' else 'Returned by ' end || private.cp_first(auth.uid()) || ': ' || t.title, new.reply, 'tasks', new.id);
    end if;
  end if;
  if new.passed and (tg_op = 'INSERT' or not old.passed) and t.pence > 0 then
    -- it goes by the same mark, so that there is only ever one of them
    insert into public.cp_awards (id, staff_id, title, note, pence, paid_by, paid_how, by_id)
    values (new.id, new.staff_id, left('Task: ' || t.title, 200), case when t.every = 'once' then '' else 'Due ' || private.cp_days(new.due_on, new.due_on) end, t.pence, t.paid_by, t.paid_how, new.by_id)
    on conflict (id) do nothing;
  end if;
  return null;
end $$;

/** Somebody's private tasks are nobody else's, so they go when they do, but for those that others are in on. */
create or replace function private.cp_staff_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.cp_todos t where t.private and t.by_id = old.id and cardinality(t.staff) = 0;
  return old;
end $$;
drop trigger if exists b_gone on public.cp_staff;
create trigger b_gone before delete on public.cp_staff for each row execute function private.cp_staff_gone();

-- ───────────────────────── what is shown for a task ─────────────────────────

-- as they were, and a photo for a task goes by who may see that. One for a private task is kept in a place of its own: the creator can open anything that is kept under somebody's name
create or replace function private.cp_file_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.cp_todos;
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
  if tg_op = 'UPDATE' then
    if pg_trigger_depth() <= 1 and auth.uid() is not null then new.todo_id := old.todo_id; end if;
  elsif new.todo_id is not null and auth.uid() is not null then
    select * into t from public.cp_todos x where x.id = new.todo_id;
    if (not private.is_creator() and new.todo_id not in (select private.cp_asked())) or (t.private and exists (select 1 from unnest(array[new.path, new.thumb]) x where x is not null and not starts_with(x, 'tasks/' || t.id || '/'))) then
      raise exception 'You do not have permission to add that file.';
    end if;
    new.job_id := null;
    new.staff_id := coalesce(new.staff_id, auth.uid());
  end if;
  return new;
end $$;

create or replace function private.cp_file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  part text[] := string_to_array(path, '/');
  me uuid := private.cp_id();
begin
  if me is null or array_length(part, 1) <> 3 then return false; end if;
  -- whoever is in on the task, and whoever put it there: it is theirs to clear away once the task has gone
  if part[1] = 'tasks' then
    return part[2] ~ '^[0-9a-f-]{36}$' and (part[2]::uuid in (select private.cp_tasks_open()) or exists (select 1 from storage.objects o where o.bucket_id = 'certiphase' and o.name = cp_file_ok.path and o.owner_id = me::text));
  end if;
  if private.is_creator() then return part[1] in ('jobs', 'staff', 'team', 'boss'); end if;
  if part[1] = 'team' then return not writing; end if;
  if part[1] = 'boss' then
    return not writing and exists (select 1 from public.cp_files f where (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path) and not f.hidden and f.job_id in (select private.cp_mine())
      and (f.kind not in ('invoice', 'receipt') or f.by_id = me or f.id in (select private.cp_scans())));
  end if;
  -- anybody's face goes beside their name
  if part[1] = 'staff' and not writing and exists (select 1 from public.cp_staff s where s.photo = path) then return true; end if;
  if part[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  if part[1] = 'staff' then
    -- and what somebody has shown for a task is for whoever asked them to do it
    return part[2]::uuid = me or (not writing and exists (select 1 from public.cp_files f where (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path) and f.todo_id in (select private.cp_tasks_open())));
  end if;
  if part[1] = 'jobs' then
    return part[2]::uuid in (select private.cp_mine()) and (writing or not exists (select 1 from public.cp_files f where (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path)
      and (f.hidden or (f.kind in ('invoice', 'receipt') and f.by_id is distinct from me and f.id not in (select private.cp_scans()))))
      and (exists (select 1 from public.cp_files f where f.path = cp_file_ok.path or f.thumb = cp_file_ok.path)
        or not exists (select 1 from storage.objects o where o.bucket_id = 'certiphase' and o.name = cp_file_ok.path and o.owner_id <> me::text)));
  end if;
  return false;
end $$;

-- as it was, and what is left of somebody's private tasks is found by them and not by the creator
create or replace function public.cp_loose() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  if private.cp_id() is null then raise exception 'Only the creator can do that' using errcode = '42501'; end if;
  if private.is_creator() then
    perform private.cp_rates_today();
    -- these are only ever part of something else, and are not shown without it
    delete from public.cp_files f where f.created_at < now() - interval '14 days'
      and (f.for_id is not null or f.kind in ('invoice', 'receipt') or (f.kind = 'certificate' and (f.job_id is not null or f.path like 'boss/certs/%')))
      and not exists (select 1 from public.cp_answers x where x.id = f.for_id) and not exists (select 1 from public.cp_dones x where x.id = f.for_id) and not exists (select 1 from public.cp_handovers x where x.id = f.for_id)
      and not exists (select 1 from public.cp_bills x where x.file_id = f.id or f.id = any (x.pages)) and not exists (select 1 from public.cp_costs x where x.file_id = f.id or f.id = any (x.pages))
      and not exists (select 1 from public.cp_certs x where x.file_id = f.id) and not exists (select 1 from public.cp_quals x where x.file_id = f.id)
      and not exists (select 1 from public.cp_leave x where x.file_id = f.id) and not exists (select 1 from public.cp_posts x where x.file_id = f.id);
  end if;
  return query
    select o.name from storage.objects o where o.bucket_id = 'certiphase' and o.created_at < now() - interval '14 days'
      and case when o.name like 'tasks/%' then o.owner_id = auth.uid()::text else private.is_creator() end
      and not exists (select 1 from public.cp_files f where f.path = o.name) and not exists (select 1 from public.cp_files f where f.thumb = o.name)
      and not exists (select 1 from public.cp_staff s where s.photo = o.name)
    limit 500;
end $$;

-- ───────────────────────── quotes ─────────────────────────

/** Where the numbers of the quotes have got to. Each year begins again. They are not those of a job, and not those of a quote in EProject. */
create table if not exists private.cp_quote_counts (year int primary key, next int not null default 1);
revoke all on private.cp_quote_counts from anon, authenticated;

/** A price for a customer that is written here. Only the creator ever sees it. */
create table if not exists public.cp_quotes (
  id uuid primary key default gen_random_uuid(),
  number text not null default '' check (length(number) <= 40),
  client_id uuid references public.cp_clients (id) on delete restrict,
  title text not null default '' check (length(title) <= 200),
  about text not null default '' check (length(about) <= 10000),
  /** Where it is to be done, if that is not where the client is. */
  address text not null default '' check (length(address) <= 500),
  postcode text not null default '' check (length(postcode) <= 20),
  /** What it is made up of, each with its words, how many, and what one of them is before VAT. Less than nothing is a discount. */
  lines jsonb not null default '[]' check (jsonb_typeof(lines) = 'array' and octet_length(lines::text) < 200000),
  /** Out of a hundred. Nothing: the company is not registered for VAT. */
  vat_rate numeric(5, 2) check (vat_rate between 0 and 100),
  /** The VAT that the customer accounts for to HMRC themselves, which is not in what they pay. */
  reverse_rate numeric(5, 2) check (reverse_rate between 0 and 100),
  made_on date not null default (now() at time zone 'Europe/London')::date,
  /** The last day that the price holds. */
  until_on date,
  terms text not null default '' check (length(terms) <= 4000),
  state text not null default 'draft' check (state in ('draft', 'sent', 'accepted', 'declined')),
  sent_on date,
  decided_on date,
  /** The job that it became. */
  job_id uuid references public.cp_jobs (id) on delete set null,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cp_quotes_number on public.cp_quotes (upper(number));
create index if not exists cp_quotes_client on public.cp_quotes (client_id);
create index if not exists cp_quotes_job on public.cp_quotes (job_id);
create index if not exists cp_quotes_updated on public.cp_quotes (updated_at);

alter table public.cp_quotes enable row level security;
revoke all on public.cp_quotes from anon, authenticated;
grant all on public.cp_quotes to service_role;
grant select, insert, update, delete on public.cp_quotes to authenticated;
drop policy if exists "the creator does as they like" on public.cp_quotes;
create policy "the creator does as they like" on public.cp_quotes for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

/** It gets its number as it goes in. One that is on a quote already is stepped over, and one that was deleted is not given out again. */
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
  return new;
end $$;
drop trigger if exists a_touch on public.cp_quotes;
create trigger a_touch before insert or update on public.cp_quotes for each row execute function private.cp_touch();
drop trigger if exists b_guard on public.cp_quotes;
create trigger b_guard before insert or update on public.cp_quotes for each row execute function private.cp_quote_before();
drop trigger if exists c_by on public.cp_quotes;
create trigger c_by before insert or update on public.cp_quotes for each row execute function private.cp_by();

create or replace function private.cp_client_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cp_jobs j where j.client_id = old.id) or exists (select 1 from public.cp_certs c where c.client_id = old.id) then
    raise exception 'This client has jobs or certificates on record, so they cannot be deleted. Archive the client instead.';
  end if;
  if exists (select 1 from public.cp_quotes q where q.client_id = old.id) then
    raise exception 'This client has quotes on record, so they cannot be deleted. Archive the client instead.';
  end if;
  return old;
end $$;

-- ───────────────────────── a job that was done before it was put in ─────────────────────────

-- as it was, but those who did one that is finished as it is put in are not told that they have been assigned to it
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
  -- put on it by name. Those booked in are told when, by the booking, and nobody is told of one that was done before it was put in here
  if pg_trigger_depth() = 1 and not (tg_op = 'INSERT' and new.status in ('finished', 'closed')) and new.staff is distinct from was then
    foreach one in array new.staff loop
      if not one = any (was) then perform private.cp_tell(one, 'job', 'You have been assigned to ' || new.number, new.title, 'job', new.id); end if;
    end loop;
  end if;
  return null;
end $$;

-- ───────────────────────── what goes to each device ─────────────────────────

-- as it was, with the quotes and a place for the rest of this. What has been said and shown of a task goes with it when the task has changed: it may have been shared since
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
      by_what := case when t in ('tasks', 'scenes', 'notes', 'files', 'bills', 'materials', 'certs', 'log') then 'job_id' when t in ('answers', 'ticks') then 'bonus_id' when t in ('dones', 'passes') then 'todo_id' else 'id' end;
      with_it := case when by_what = 'job_id' then jobs when by_what = 'bonus_id' then bonuses when by_what = 'todo_id' then todos when t = 'clients' then clients when t = 'rates' then begun end;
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
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts, 'has', jsonb_build_array('record_only', 'scenes', 'invoices', 'own_tasks', 'ranks', 'quotes'));
end $$;

commit;
