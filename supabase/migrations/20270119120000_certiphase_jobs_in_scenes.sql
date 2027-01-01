-- The jobs on a build, for whoever is on the team. One that is made on a build of the company's is a job in Certiphase as well, with its scenes: a picture of each,
-- what is to be done there, the photos that go with it, and a tick that is the same in both.
--
-- It is done here, as a build is saved, so that it does not go by which device or which of the two apps somebody has open. A job goes over where the build says so,
-- which only an app from after this does: nothing that is there already goes by itself, but for what customers have asked for, which has its job here. What is said
-- there about being done comes here, and what is said here is kept with when it was said, for the build to take in. It can be run twice.

begin;

-- these are held for a moment. They are waited for a little at a time, so that nobody's phone is kept waiting behind this
do $$
declare
  was text := current_setting('lock_timeout');
begin
  perform set_config('lock_timeout', '3s', true);
  for i in 1..60 loop
    begin
      lock table public.jobs in share row exclusive mode;
      lock table public.requests in share row exclusive mode nowait;
      lock table public.cp_staff in share row exclusive mode nowait;
      lock table public.cp_jobs in access exclusive mode nowait;
      exit;
    exception when lock_not_available then
      perform pg_sleep(0.1);
    end;
  end loop;
  perform set_config('lock_timeout', was, true);
end $$;

-- the job on the build that it was made for, where it was made for one
alter table public.cp_jobs add column if not exists explain text check (length(explain) <= 80);

/** One scene of a job on a build: what it shows, what is to be done there, and whether it has been. */
create table if not exists public.cp_scenes (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  -- the build, the job on it, and the scene, as they are known there
  eproject text not null check (length(eproject) <= 80),
  explain text not null check (length(explain) <= 80),
  step text not null check (length(step) <= 80),
  sort int not null default 0,
  -- what the job on the build is called, and, with the first of its scenes, what else there is to know
  called text not null default '',
  say text not null default '',
  view text not null default 'plan',
  name text not null default '',
  words text not null default '',
  -- where the picture is among the files of EProject, how big it is, and what has been drawn on it by hand
  pic text not null default '',
  w numeric not null default 4,
  h numeric not null default 3,
  marks jsonb not null default '[]',
  photos jsonb not null default '[]',
  done_at timestamptz,
  done_by uuid references public.cp_staff (id) on delete set null,
  -- the job on the build is finished with, whatever was ticked
  closed_at timestamptz,
  -- when each of those was last said here and not there, which is what the build goes by to take it in; and whether there is anything of that which it has not taken in yet
  ticked_at timestamptz,
  shut_at timestamptz,
  to_hear boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (eproject, explain, step)
);
create index if not exists cp_scenes_job on public.cp_scenes (job_id);
create index if not exists cp_scenes_updated_at_idx on public.cp_scenes (updated_at);
create index if not exists cp_scenes_to_hear on public.cp_scenes (eproject) where to_hear;

alter table public.cp_scenes enable row level security;
revoke all on public.cp_scenes from anon, authenticated;
grant all on public.cp_scenes to service_role;
grant select on public.cp_scenes to authenticated;
-- they are made, changed and taken away on the build. Here they are ticked
grant update (done_at, done_by) on public.cp_scenes to authenticated;

drop policy if exists "see the scenes of your jobs" on public.cp_scenes;
create policy "see the scenes of your jobs" on public.cp_scenes for select to authenticated using (job_id in (select private.cp_mine()));
drop policy if exists "tick one off" on public.cp_scenes;
create policy "tick one off" on public.cp_scenes for update to authenticated using (job_id in (select private.cp_mine())) with check (job_id in (select private.cp_mine()));
drop policy if exists "the creator does as they like" on public.cp_scenes;
create policy "the creator does as they like" on public.cp_scenes for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

/** Ticked here, it says who by, and when that was said. The app does the same: carry in src/certiphase/data/rules.ts. */
create or replace function private.cp_scene_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and pg_trigger_depth() = 1 and (new.done_at is null) <> (old.done_at is null) then
    new.ticked_at := now();
    new.to_hear := true;
  end if;
  if new.done_at is null then
    new.done_by := null;
  elsif tg_op = 'INSERT' or old.done_at is null then
    new.done_at := least(new.done_at, now());
    new.done_by := case when pg_trigger_depth() = 1 then coalesce(auth.uid(), new.done_by) else new.done_by end;
  else
    new.done_at := old.done_at;
    new.done_by := old.done_by;
  end if;
  return new;
end $$;
create or replace trigger a_touch before insert or update on public.cp_scenes for each row execute function private.cp_touch();
create or replace trigger b_guard before insert or update on public.cp_scenes for each row execute function private.cp_scene_before();
create or replace trigger b_kept before update on public.cp_scenes for each row execute function private.cp_kept();

/** The jobs here that have been made for one on a build. One that has been deleted since is not made again. */
create table if not exists private.cp_made_for (job uuid primary key, at timestamptz not null default now());
revoke all on private.cp_made_for from public, anon, authenticated;

-- ───────────────────────── what a build says ─────────────────────────

/** Words that may not be there, cut to what there is room for. */
create or replace function private.cp_words(x jsonb, key text, most int) returns text language sql immutable set search_path = '' as $$
  select left(btrim(coalesce(case when jsonb_typeof(x -> key) = 'string' then x ->> key end, ''), E' \t\n\r'), most)
$$;
/** What there are several of, or none. */
create or replace function private.cp_several(x jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(x) = 'array' then x else '[]' end
$$;
create or replace function private.cp_sized(x jsonb, key text, usual numeric) returns numeric language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(x -> key) = 'number' and (x ->> key)::numeric between 0.001 and 100000 then (x ->> key)::numeric else usual end
$$;
/** A day as a build keeps it. Nothing, for what is not one. */
create or replace function private.cp_day(x text) returns date language plpgsql immutable set search_path = '' as $$
begin
  return case when x ~ '^\d{4}-\d{2}-\d{2}' then left(x, 10)::date end;
exception when others then
  return null;
end $$;
/** When something was done of which only the day is kept: now, where that is today. */
create or replace function private.cp_on(x text) returns timestamptz language sql stable set search_path = '' as $$
  select case when private.cp_day(x) < (now() at time zone 'Europe/London')::date then (private.cp_day(x) + time '12:00') at time zone 'Europe/London' else now() end
$$;
/** When a build last heard from here about one thing's being done. */
create or replace function private.cp_heard(x jsonb) returns timestamptz language plpgsql stable set search_path = '' as $$
begin
  return (x #>> '{told,at}')::timestamptz;
exception when others then
  return null;
end $$;
/**
 * Whether it was somebody at the build who said, with what has just been saved, that something is done or is not: `x` is how it is, and `was` how it was. What a
 * build has just heard from here is no news, and what is said on a device that had not heard of that yet is from before it.
 */
create or replace function private.cp_said_there(x jsonb, was jsonb, key text) returns boolean language sql stable set search_path = '' as $$
  select case
    when was is null or t.now_at < t.then_at or (t.now_at is null and t.then_at is not null) then false
    when t.now_at is not distinct from t.then_at then t.is_so <> t.was_so
    else t.is_so <> t.heard
  end
  from (select coalesce(x ->> key, '') <> '' as is_so, coalesce(was ->> key, '') <> '' as was_so, private.cp_heard(x) as now_at, private.cp_heard(was) as then_at, coalesce(x #>> '{told,done}', '') = 'true' as heard) t
$$;
/** What a job on a build is called: what it says first, where it has not been given a name. The same as explainName in src/model/explain.ts. */
create or replace function private.cp_scenes_called(x jsonb) returns text language plpgsql immutable set search_path = '' as $$
declare
  words text := private.cp_words(x, 'name', 200);
  first jsonb;
begin
  if words <> '' then return words; end if;
  select s.value into first from jsonb_array_elements(private.cp_several(x -> 'steps')) with ordinality s order by private.cp_words(s.value, 'words', 400) = '', s.ordinality limit 1;
  words := btrim((regexp_split_to_array(private.cp_words(first, 'words', 400), E'\n|(?<=[.!?])\\s'))[1]);
  if coalesce(words, '') = '' then words := coalesce('Work to ' || nullif(private.cp_words(first, 'name', 200), ''), 'Work to be done'); end if;
  return case when length(words) > 70 then rtrim(left(words, 67)) || '…' else regexp_replace(words, '[.,;:]$', '') end;
end $$;
/** All of it is done: every scene of it, or whatever was ticked. */
create or replace function private.cp_all_done(x jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(x ->> 'closed', '') <> '' or coalesce((select bool_and(coalesce(s.value ->> 'done', '') <> '') from jsonb_array_elements(private.cp_several(x -> 'steps')) s), false)
$$;
create or replace function private.cp_uuid(x text) returns uuid language sql immutable set search_path = '' as $$
  select case when x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then x::uuid end
$$;
/**
 * The job here that goes with one on a build: one that it is part of (`within`), the one that is made for it (`over`), or the one that was made for what a customer
 * asked for (`ask`). Where it has been said that it is not to be here, none.
 */
create or replace function private.cp_job_for(x jsonb) returns uuid language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(x ->> 'within', '') <> '' then private.cp_uuid(x ->> 'within')
    when x ? 'over' then private.cp_uuid(x ->> 'over')
    else (select r.cp_job from public.requests r where r.id = private.cp_uuid(x ->> 'ask') and r.firm_id = private.creators_firm())
  end
$$;
/** Who is to do it, of the people here: by their name, or by their first, where nobody else has the same. */
create or replace function private.cp_named(words text) returns uuid[] language sql stable security definer set search_path = '' as $$
  with staff as (select s.id, lower(regexp_replace(btrim(s.name), '\s+', ' ', 'g')) as name from public.cp_staff s where s.active and btrim(s.name) <> ''),
    said as (select btrim(regexp_replace(n, '\s+', ' ', 'g')) as name from regexp_split_to_table(lower(coalesce(words, '')), '\s*(,|;|/|&|\+|\mand\M)\s*') n)
  select coalesce(array_agg(distinct s.id), '{}') from staff s join said n on n.name <> ''
    and ((s.name = n.name and not exists (select 1 from staff o where o.id <> s.id and o.name = n.name))
      or (split_part(s.name, ' ', 1) = n.name and not exists (select 1 from staff o where o.id <> s.id and split_part(o.name, ' ', 1) = n.name)))
$$;
/** Whoever a build is for, as a client here: the one with their email, or their name, or a new one. */
create or replace function private.cp_client_of(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  called text := regexp_replace(private.cp_words(p -> 'client', 'name', 200), '\s+', ' ', 'g');
  mail text := lower(private.cp_words(p -> 'client', 'email', 254));
  which uuid;
begin
  if called = '' then return null; end if;
  select c.id into which from public.cp_clients c
  where (mail <> '' and lower(btrim(c.email)) = mail) or lower(regexp_replace(btrim(c.name), '\s+', ' ', 'g')) = lower(called)
  order by (lower(regexp_replace(btrim(c.name), '\s+', ' ', 'g')) = lower(called)) desc, c.archived, c.created_at limit 1;
  if which is null then
    insert into public.cp_clients (name, email, phone, address, postcode)
    values (called, mail, private.cp_words(p -> 'client', 'phone', 60), private.cp_words(p -> 'client', 'address', 500), private.cp_words(p -> 'client', 'postcode', 20))
    returning id into which;
  end if;
  return which;
end $$;
/** Nothing has been done with it since it was made. */
create or replace function private.cp_untouched(job uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_jobs j where j.id = job and j.status = 'new')
    and not exists (select 1 from public.cp_visits x where x.job_id = job) and not exists (select 1 from public.cp_times x where x.job_id = job)
    and not exists (select 1 from public.cp_notes x where x.job_id = job) and not exists (select 1 from public.cp_files x where x.job_id = job)
    and not exists (select 1 from public.cp_materials x where x.job_id = job) and not exists (select 1 from public.cp_bills x where x.job_id = job)
    and not exists (select 1 from public.cp_costs x where x.job_id = job) and not exists (select 1 from public.cp_certs x where x.job_id = job)
    and not exists (select 1 from public.cp_tasks x where x.job_id = job) and not exists (select 1 from public.cp_scenes x where x.job_id = job)
    and not exists (select 1 from public.cp_payments x where x.job_id = job) and not exists (select 1 from public.cp_charges x where x.job_id = job)
    and not exists (select 1 from public.cp_money x where x.id = job and (x.quote_pence is not null or x.invoice_pence is not null))
$$;
/** Done where it was asked for or shown, it is finished here; and it is not, where it is said not to be done after all. */
create or replace function private.cp_finish_from_build(job uuid, done boolean, day timestamptz, member uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  before text;
begin
  if done then
    update public.cp_jobs k set status = 'finished', finished_at = day, finished_by = member where k.id = job and k.status in ('new', 'booked', 'going', 'unfinished');
  else
    before := (private.cp_last_change(job, 'finished')).was;
    update public.cp_jobs k set status = case when before in ('new', 'booked', 'going', 'unfinished') then before else 'going' end where k.id = job and k.status = 'finished';
  end if;
  return found;
end $$;

/** Whether a build is still to be told of what has been said here about one of its jobs. It has taken that in, or it has not: whoever saved it last had not heard of it yet. */
create or replace function private.cp_has_heard(build text, item text, x jsonb) returns void language sql security definer set search_path = '' as $$
  update public.cp_scenes c set to_hear = t.behind
  from (
    select k.id, (k.ticked_at is not null and (k.done_at is not null) <> u.done and coalesce(u.heard < k.ticked_at, true))
      or (k.shut_at is not null and coalesce(private.cp_heard(x) < k.shut_at, true) and case when k.closed_at is null then coalesce(x ->> 'closed', '') <> '' else not private.cp_all_done(x) end) as behind
    from public.cp_scenes k
    join (select s.value ->> 'id' as step, private.cp_heard(s.value) as heard, coalesce(s.value ->> 'done', '') <> '' as done from jsonb_array_elements(private.cp_several(x -> 'steps')) s) u on u.step = k.step
    where k.eproject = build and k.explain = item
  ) t
  where c.id = t.id and c.to_hear <> t.behind
$$;

-- ───────────────────────── bringing them over ─────────────────────────

/**
 * What a build says of its jobs, put here. `was`: how it was before it was saved this time. `member`: whoever saved it, where they are on the team. Nobody else can
 * put a job here, though what anybody at the company changes in one that is here is changed here as well.
 */
create or replace function private.cp_bring_scenes(b public.jobs, was public.jobs, member uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  boss boolean := exists (select 1 from public.cp_staff s where s.id = member and s.boss);
  place text := private.cp_words(b.data, 'siteAddress', 500);
  build text := private.cp_words(b.data, 'name', 200);
  folder text := 'jobs/' || b.firm_id || '/';
  here record;
  x jsonb;
  o jsonb;
  j public.cp_jobs;
  which uuid;
  item text;
  one_step text;
  its_day text;
  called text;
  own boolean;
  shut boolean;
  said boolean;
  put uuid[];
  one uuid;
begin
  if not exists (select 1 from public.cp_staff s where s.boss and s.active) then return; end if;

  for here in select distinct s.explain, s.job_id from public.cp_scenes s where s.eproject = b.id loop
    select e.value into x from jsonb_array_elements(private.cp_several(b.data -> 'explains')) e where e.value ->> 'id' = here.explain limit 1;
    if x is null then
      -- It has gone from the build. What has been done stays here with the job that it was done on
      if exists (select 1 from public.cp_jobs k where k.id = here.job_id and k.status in ('finished', 'closed')) then
        update public.cp_scenes s set to_hear = false where s.eproject = b.id and s.explain = here.explain and s.to_hear;
        continue;
      end if;
    elsif private.cp_job_for(x) = here.job_id or (coalesce(x ->> 'within', '') = '' and not x ? 'over') then
      continue;
    end if;
    delete from public.cp_scenes s where s.eproject = b.id and s.explain = here.explain;
    -- the job that was made for it goes as well, where nothing has been done with it. It can be had back
    update public.cp_jobs k set status = 'cancelled' where k.id = here.job_id and k.explain = here.explain and private.cp_untouched(k.id);
  end loop;

  for x in select distinct on (e.value ->> 'id') e.value from jsonb_array_elements(private.cp_several(b.data -> 'explains')) e where e.value ->> 'id' ~ '^[\w-]{1,80}$' loop
    item := x ->> 'id';
    which := coalesce(private.cp_job_for(x), case when coalesce(x ->> 'within', '') = '' and not x ? 'over' then (select s.job_id from public.cp_scenes s where s.eproject = b.id and s.explain = item limit 1) end);
    if which is null then continue; end if;
    o := null;
    select e.value into o from jsonb_array_elements(private.cp_several(was.data -> 'explains')) e where e.value ->> 'id' = item limit 1;
    j := null;
    select * into j from public.cp_jobs k where k.id = which;
    called := private.cp_scenes_called(x);
    shut := coalesce(x ->> 'closed', '') <> '';
    put := private.cp_named(x ->> 'who');
    -- whether the job here is this one and no more: made for it, or for what the customer asked for
    own := coalesce(x ->> 'within', '') = '';
    -- what has been put away is kept as it was
    if j.status = 'closed' then
      perform private.cp_has_heard(b.id, item, x);
      continue;
    end if;

    if exists (select 1 from public.cp_scenes s where s.eproject = b.id and s.explain = item) then
      if j.id is null then continue; end if;
    elsif exists (select 1 from public.cp_scenes s where s.explain = item and s.job_id = which) then
      -- one more of the same build is not one more of its jobs
      continue;
    elsif own and not x ? 'over' then
      if j.id is null then continue; end if;
    else
      -- it has not been here before, and it is for somebody on the team to put it here
      if member is null then continue; end if;
      if not own then
        if j.id is null or not (boss or j.staff @> array[member]) then continue; end if;
      elsif j.id is not null then
        if (j.explain, j.eproject) is distinct from (item, b.id) then continue; end if;
        -- taken off the build, and put back
        update public.cp_jobs k set status = 'new' where k.id = which and k.status = 'cancelled';
      else
        insert into private.cp_made_for (job) values (which) on conflict do nothing;
        -- one that has been deleted here
        if not found then continue; end if;
        -- those who are to do it, and whoever made it, who could not see it otherwise
        if not boss and not put @> array[member] then put := put || member; end if;
        insert into public.cp_jobs (id, number, title, urgent, client_id, site, address, postcode, about, due_on, staff, eproject, explain, by_id)
        values (which, '', called, coalesce(x ->> 'urgent', '') = 'true', private.cp_client_of(b.data),
          -- which build it is for, where its address does not say so, nor whoever it is for
          case when position(lower(build) in lower(place)) > 0 or lower(build) = lower(private.cp_words(b.data -> 'client', 'name', 200)) then '' else build end,
          place, private.cp_words(b.data, 'sitePostcode', 20), private.cp_words(x, 'say', 10000), private.cp_day(x ->> 'due'), put, b.id, item, member)
        returning * into j;
        foreach one in array put loop
          perform private.cp_tell(one, 'job', 'You have been assigned to ' || j.number, j.title, 'job', j.id);
        end loop;
        if not boss then perform private.cp_tell_boss('job', 'New job from ' || private.cp_first(member) || ': ' || j.number, j.title, 'job', j.id); end if;
        -- all of it had been done already
        if private.cp_all_done(x) then
          perform private.cp_finish_from_build(which, true, private.cp_on(coalesce(nullif(x ->> 'closed', ''), (select max(s.value ->> 'done') from jsonb_array_elements(private.cp_several(x -> 'steps')) s))), member);
        end if;
      end if;
    end if;

    if own and o is not null then
      -- what is said of it there goes for the job here too, but for what has been put another way here
      if o ->> 'who' is distinct from x ->> 'who' then
        put := array(select u.p from unnest(j.staff || put) with ordinality u(p, n)
          where u.p = any (put) or not u.p = any (private.cp_named(o ->> 'who')) or u.p = j.by_id or exists (select 1 from public.cp_visits v where v.job_id = which and v.staff @> array[u.p])
          group by u.p order by min(u.n));
      else
        put := j.staff;
      end if;
      update public.cp_jobs k set
        title = case when k.title = private.cp_scenes_called(o) then called else k.title end,
        about = case when k.about = private.cp_words(o, 'say', 10000) then private.cp_words(x, 'say', 10000) else k.about end,
        urgent = case when k.urgent = (coalesce(o ->> 'urgent', '') = 'true') then coalesce(x ->> 'urgent', '') = 'true' else k.urgent end,
        due_on = case when k.due_on is not distinct from private.cp_day(o ->> 'due') then private.cp_day(x ->> 'due') else k.due_on end,
        staff = put
      where k.id = which and (put <> j.staff or private.cp_scenes_called(o) <> called or o ->> 'say' is distinct from x ->> 'say' or o ->> 'urgent' is distinct from x ->> 'urgent' or o ->> 'due' is distinct from x ->> 'due');
      foreach one in array put loop
        if not j.staff @> array[one] then perform private.cp_tell(one, 'job', 'You have been assigned to ' || j.number, called, 'job', which); end if;
      end loop;
    end if;

    insert into public.cp_scenes as c (job_id, eproject, explain, step, sort, called, say, view, name, words, pic, w, h, marks, photos, done_at, done_by, closed_at)
    select distinct on (s.value ->> 'id') which, b.id, item, s.value ->> 'id', s.ordinality, called, case when s.ordinality = 1 then private.cp_words(x, 'say', 10000) else '' end,
      coalesce(nullif(private.cp_words(s.value, 'view', 10), ''), 'plan'), private.cp_words(s.value, 'name', 200), private.cp_words(s.value, 'words', 8000),
      case when s.value ->> 'pic' ~ '^[\w-]{1,80}$' then folder || (s.value ->> 'pic') else '' end,
      private.cp_sized(s.value, 'w', 4), private.cp_sized(s.value, 'h', 3), private.cp_several(s.value -> 'marks'),
      (select coalesce(jsonb_agg(jsonb_build_object('path', folder || (f.value ->> 'id'), 'w', private.cp_sized(f.value, 'w', 4), 'h', private.cp_sized(f.value, 'h', 3), 'marks', private.cp_several(f.value -> 'marks')) order by f.ordinality), '[]')
        from jsonb_array_elements(private.cp_several(s.value -> 'photos')) with ordinality f where f.value ->> 'id' ~ '^[\w-]{1,80}$'),
      case when coalesce(s.value ->> 'done', '') <> '' then private.cp_on(s.value ->> 'done') end, member, case when shut then private.cp_on(x ->> 'closed') end
    from jsonb_array_elements(private.cp_several(x -> 'steps')) with ordinality s where s.value ->> 'id' ~ '^[\w-]{1,80}$'
    order by s.value ->> 'id', s.ordinality
    on conflict (eproject, explain, step) do update set job_id = excluded.job_id, sort = excluded.sort, called = excluded.called, say = excluded.say, view = excluded.view, name = excluded.name, words = excluded.words,
      pic = excluded.pic, w = excluded.w, h = excluded.h, marks = excluded.marks, photos = excluded.photos
    where (c.job_id, c.sort, c.called, c.say, c.view, c.name, c.words, c.pic, c.w, c.h, c.marks, c.photos)
      is distinct from (excluded.job_id, excluded.sort, excluded.called, excluded.say, excluded.view, excluded.name, excluded.words, excluded.pic, excluded.w, excluded.h, excluded.marks, excluded.photos);
    delete from public.cp_scenes c where c.eproject = b.id and c.explain = item and not exists (select 1 from jsonb_array_elements(private.cp_several(x -> 'steps')) s where s.value ->> 'id' = c.step);

    -- what somebody at the build has said is done, or is not after all
    said := false;
    for one_step, its_day in select s.value ->> 'id', coalesce(s.value ->> 'done', '') from jsonb_array_elements(private.cp_several(x -> 'steps')) s
      where private.cp_said_there(s.value, (select e.value from jsonb_array_elements(private.cp_several(o -> 'steps')) e where e.value ->> 'id' = s.value ->> 'id' limit 1), 'done') loop
      said := true;
      update public.cp_scenes c set done_at = case when its_day <> '' then private.cp_on(its_day) end, done_by = member where c.eproject = b.id and c.explain = item and c.step = one_step and (c.done_at is not null) <> (its_day <> '');
    end loop;
    if private.cp_said_there(x, o, 'closed') then
      said := true;
      update public.cp_scenes c set closed_at = case when shut then private.cp_on(x ->> 'closed') end where c.eproject = b.id and c.explain = item and (c.closed_at is not null) <> shut;
    end if;
    -- finished here with every scene of it ticked, the build has nothing of its own that says so: it is no longer finished with once one of those is not done after all
    if said and private.cp_all_done(o) and not private.cp_all_done(x) then
      update public.cp_scenes c set closed_at = null where c.eproject = b.id and c.explain = item and c.closed_at is not null;
    end if;
    perform private.cp_has_heard(b.id, item, x);
    -- and with that all of it, where there is nothing more to the job here than what is on the build
    if said and private.cp_all_done(x) <> private.cp_all_done(o) and (j.explain is not null or exists (select 1 from public.requests r where r.cp_job = which)) then
      if not private.cp_all_done(x) then
        perform private.cp_finish_from_build(which, false, null, member);
      elsif not exists (select 1 from public.cp_scenes c where c.job_id = which and c.done_at is null and c.closed_at is null) then
        -- (somebody on the team has the creator told of it as they do it)
        if private.cp_finish_from_build(which, true, private.cp_on(nullif(x ->> 'closed', '')), member) and member is null then perform private.cp_tell_boss('finished', j.number || ' completed', called, 'job', which); end if;
      end if;
    end if;
  end loop;
end $$;

/**
 * The same, with no harm done where it goes wrong: nobody's work is turned away for the sake of this. What is here is the company's own, and it is not written in by
 * somebody who is not on the team.
 */
create or replace function private.cp_take_from_build(b public.jobs, was public.jobs) returns void language plpgsql security definer set search_path = '' as $$
declare
  claims text := current_setting('request.jwt.claims', true);
  member uuid := private.cp_id();
begin
  perform set_config('cp.from_build', '1', true);
  if member is null then perform set_config('request.jwt.claims', '', true); end if;
  perform private.cp_bring_scenes(b, was, member);
  perform set_config('cp.from_build', '', true);
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
exception when others then
  raise warning 'The jobs on build % did not go to Certiphase: %', b.id, sqlerrm;
end $$;

/** A build of the company's has been saved. */
create or replace function private.cp_build_saved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.firm_id is distinct from private.creators_firm() then return null; end if;
  if new.deleted_at is not null then
    -- there is nothing there any more to tell of what is done here
    update public.cp_scenes s set to_hear = false where s.eproject = new.id and s.to_hear;
    return null;
  end if;
  if tg_op = 'UPDATE' then
    if new.data -> 'explains' is distinct from old.data -> 'explains' then perform private.cp_take_from_build(new, old); end if;
  elsif new.data -> 'explains' is not null then
    perform private.cp_take_from_build(new, null);
  end if;
  return null;
end $$;
create or replace trigger cp_build_saved after insert or update on public.jobs for each row execute function private.cp_build_saved();

/** A customer's request has its job here now: the scenes that they sent, which are on the build already, go with it. And done there, it is done here. */
create or replace function private.cp_request_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  claims text := current_setting('request.jwt.claims', true);
  member uuid := private.cp_id();
  b public.jobs;
begin
  if new.cp_job is null or new.firm_id is distinct from private.creators_firm() then return null; end if;
  if new.job_id is not null and new.job_firm is null and (new.cp_job, new.job_id) is distinct from (old.cp_job, old.job_id) then
    select * into b from public.jobs j where j.firm_id = new.firm_id and j.id = new.job_id and j.deleted_at is null;
    if b.data -> 'explains' is not null then perform private.cp_take_from_build(b, b); end if;
  end if;
  if pg_trigger_depth() = 1 and (new.done_at is null) <> (old.done_at is null) then
    begin
      if member is null then perform set_config('request.jwt.claims', '', true); end if;
      perform private.cp_finish_from_build(new.cp_job, new.done_at is not null, new.done_at, member);
      perform set_config('request.jwt.claims', coalesce(claims, ''), true);
    exception when others then
      raise warning 'The job of request % was not finished in Certiphase: %', new.id, sqlerrm;
    end;
  end if;
  return null;
end $$;
create or replace trigger cp_request_changed after update on public.requests for each row execute function private.cp_request_changed();

/** Finished here, the job is done on the build as well; and it is not, where it is opened again. */
create or replace function private.cp_scenes_shut() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.status in ('finished', 'closed')) = (old.status in ('finished', 'closed')) or current_setting('cp.from_build', true) = '1' then return null; end if;
  update public.cp_scenes s set closed_at = case when new.status in ('finished', 'closed') then coalesce(new.finished_at, now()) end, shut_at = now(), to_hear = true where s.job_id = new.id;
  return null;
end $$;
create or replace trigger cp_scenes_shut after update of status on public.cp_jobs for each row execute function private.cp_scenes_shut();

revoke all on function private.cp_words(jsonb, text, int), private.cp_several(jsonb), private.cp_sized(jsonb, text, numeric), private.cp_day(text), private.cp_on(text), private.cp_heard(jsonb), private.cp_said_there(jsonb, jsonb, text),
  private.cp_scenes_called(jsonb), private.cp_all_done(jsonb), private.cp_uuid(text), private.cp_job_for(jsonb), private.cp_named(text), private.cp_client_of(jsonb), private.cp_untouched(uuid),
  private.cp_finish_from_build(uuid, boolean, timestamptz, uuid), private.cp_has_heard(text, text, jsonb), private.cp_bring_scenes(public.jobs, public.jobs, uuid), private.cp_take_from_build(public.jobs, public.jobs) from public;

-- as it was, but that one which was made for something else on the same build is never taken for the job of a request
create or replace function private.request_in_calendar() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  claims text := current_setting('request.jwt.claims', true);
  who text := (select nullif(btrim(p.name), '') from public.profiles p where p.id = new.customer_id);
  boss uuid;
  hours public.cp_people;
  v public.cp_visits;
  m jsonb;
  on_job uuid := new.cp_job;
  on_visit uuid := new.cp_visit;
  on_day boolean := new.status in ('accepted', 'visit') and new.day is not null;
begin
  if new.firm_id is distinct from private.creators_firm() or new.status = 'draft' then return null; end if;
  select s.id into boss from public.cp_staff s where s.boss and s.active order by (s.id = new.answered_by) desc nulls last, s.created_at limit 1;
  if boss is null then return null; end if;

  -- the creator has something to answer, and may be in Certiphase when it comes
  if new.move_at is not null and new.move_at is distinct from old.move_at then
    perform private.cp_tell_boss('request', case when new.day is null then 'Dates requested: ' else 'Request to reschedule: ' end || new.title, concat_ws(' · ', who, 'Booked for ' || private.day_said(new.day, new.half), 'Would like ' || private.days_said(new.days)), 'requests', new.id);
  elsif new.picked_at is not null and new.picked_at is distinct from old.picked_at then
    perform private.cp_tell_boss('request', 'Date confirmed by the customer: ' || new.title, concat_ws(' · ', who, private.day_said(new.day, new.half)), 'requests', new.id);
  elsif new.status <> 'declined' and new.offers = '[]' and new.move_at is null and new.done_at is null and (tg_op = 'INSERT' or old.status = 'draft' or new.changed_at is distinct from old.changed_at) then
    perform private.cp_tell_boss('request', 'Customer request: ' || new.title, concat_ws(' · ', case when new.priority then 'Priority' end, who, 'Would like ' || private.days_said(new.days), nullif(new.place, '')), 'requests', new.id);
  elsif new.answered_at is distinct from old.answered_at then
    -- answered, on whichever side: there is nothing left to be told of
    update public.cp_alerts set read_at = now() where kind = 'request' and ref = new.id and read_at is null;
  end if;

  -- what was done in the calendar is there already
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op = 'UPDATE' and (new.status, new.day, new.half, new.priority, new.job_id) is not distinct from (old.status, old.day, old.half, old.priority, old.job_id) then return null; end if;
  -- the calendar is the company's own: it is not written in by a customer, or an engineer
  perform set_config('request.jwt.claims', '', true);

  if on_day or (new.status = 'accepted' and new.kind <> 'add') then
    -- one may have been made for it there already. What was there before they asked is about something else, and each request has a job of its own
    if on_job is null and new.job_id is not null and new.job_firm is null then
      select j.id into on_job from public.cp_jobs j where j.eproject = new.job_id and j.explain is null and j.created_at > new.created_at and j.status not in ('closed', 'cancelled')
        and not exists (select 1 from public.requests r where r.cp_job = j.id) order by j.created_at limit 1;
    end if;
    if on_job is null then
      select j.meta into m from public.jobs j where j.firm_id = coalesce(new.job_firm, new.firm_id) and j.id = new.job_id;
      insert into public.cp_jobs (id, number, title, kind, urgent, client_id, address, postcode, about, due_on, eproject)
      values (new.id, '', left(new.title, 200), case new.kind when 'fault' then 'Fault finding' when 'test' then 'Inspection and test' else '' end, new.priority, private.request_client(new),
        left(coalesce(nullif(m ->> 'siteAddress', ''), case when new.copy_id is null then new.place end, ''), 500), left(coalesce(m ->> 'postcode', ''), 20),
        left(concat_ws(E'\n', 'Requested by the customer in EProject.', case when new.copy_id is not null and new.place <> '' then 'Where: ' || new.place end, nullif(new.details, '')), 10000),
        coalesce(new.day, (new.days -> 0 ->> 'day')::date), case when new.job_firm is null then new.job_id end)
      on conflict (id) do nothing;
      on_job := new.id;
    else
      if new.job_id is distinct from old.job_id and new.job_firm is null and on_job = new.id then update public.cp_jobs set eproject = new.job_id where id = on_job and eproject is distinct from new.job_id; end if;
      if new.priority is distinct from old.priority then update public.cp_jobs set urgent = new.priority where id = on_job; end if;
    end if;
    -- said no to, and then yes after all
    update public.cp_jobs set status = 'new' where id = new.id and id = on_job and status = 'cancelled';
  end if;

  select * into v from public.cp_visits x where x.id = on_visit;
  if on_day then
    select * into hours from public.cp_people p where p.id = boss;
    if v.id is null then
      -- the creator may have put the job in the calendar for that day already
      select * into v from public.cp_visits x where x.job_id = on_job and coalesce(x.by_id, boss) = boss and (x.starts at time zone 'Europe/London')::date = new.day order by x.starts limit 1;
    end if;
    if v.id is not null and private.half_of(v) = new.half then
      -- at the time that it was, for as long, on the day it is now
      if (v.starts at time zone 'Europe/London')::date <> new.day then
        update public.cp_visits x set starts = ((x.starts at time zone 'Europe/London') + (new.day - (x.starts at time zone 'Europe/London')::date) * interval '1 day') at time zone 'Europe/London',
          ends = ((x.ends at time zone 'Europe/London') + (new.day - (x.starts at time zone 'Europe/London')::date) * interval '1 day') at time zone 'Europe/London' where x.id = v.id;
      end if;
    else
      v.starts := (new.day + case new.half when 'pm' then time '12:30' else least(coalesce(hours.day_start, time '08:00'), time '11:00') end) at time zone 'Europe/London';
      v.ends := (new.day + case new.half when 'am' then time '12:00' else greatest(coalesce(hours.day_end, time '16:30'), time '14:00') end) at time zone 'Europe/London';
      if v.id is null then
        insert into public.cp_visits (job_id, kind, starts, ends, staff, by_id) values (on_job, 'job', v.starts, v.ends, array[boss], boss) returning * into v;
      else
        update public.cp_visits x set starts = v.starts, ends = v.ends, all_day = false where x.id = v.id;
      end if;
    end if;
    on_visit := v.id;
  elsif on_visit is not null then
    -- no day any more. What has been gone to already stays where it was
    delete from public.cp_visits x where x.id = on_visit and x.starts > now() - interval '12 hours';
    on_visit := null;
  end if;
  if new.status in ('sent', 'declined') then
    update public.cp_jobs j set status = 'cancelled' where j.id = new.id and j.status = 'new' and not exists (select 1 from public.cp_visits x where x.job_id = j.id);
  end if;

  if (on_job, on_visit) is distinct from (new.cp_job, new.cp_visit) then update public.requests set cp_job = on_job, cp_visit = on_visit where id = new.id; end if;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  return null;
end $$;

-- as it was, and a scene that has been ticked since is something done on the job as well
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
    or exists (select 1 from public.cp_costs x where x.job_id = j.id and x.updated_at >= l.created_at) or exists (select 1 from public.cp_scenes x where x.job_id = j.id and x.ticked_at >= l.created_at) then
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

-- ───────────────────────── who can see the pictures ─────────────────────────

/** A picture of a scene, or a photo that goes with one, of a job that they are on: somebody with only Certiphase has nothing else of the build. */
create or replace function private.cp_scene_picture(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_scenes s where s.job_id in (select private.cp_mine()) and (s.pic = path or s.photos @> jsonb_build_array(jsonb_build_object('path', path))))
$$;
-- as it was, and that
create or replace function private.file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  part text[] := string_to_array(path, '/');
begin
  -- my_email() is nothing for somebody who has been removed
  if array_length(part, 1) <> 3 or part[2] !~ '^[0-9a-f-]{36}$' or private.my_email() is null then return false; end if;
  if private.is_creator() then return true; end if;
  if part[1] = 'jobs' then
    return coalesce(part[2]::uuid = private.my_firm() and (not writing or private.may_work()), false) or (not writing and private.cp_scene_picture(path));
  elsif part[1] = 'copies' then
    return exists (select 1 from public.copies c where c.id = part[2]::uuid
      and ((c.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and c.customer_email = private.my_email() and private.may_look() and private.job_there(c.firm_id, c.job_id))));
  elsif part[1] = 'requests' then
    return exists (select 1 from public.requests r where r.id = part[2]::uuid
      and ((r.customer_id = auth.uid() and (not writing or r.status in ('draft', 'sent', 'visit'))) or (not writing and r.firm_id = private.my_firm() and r.status <> 'draft')));
  elsif part[1] = 'handed' then
    return exists (select 1 from public.handed h where h.id = part[2]::uuid and h.from_firm = private.my_firm() and (not writing or private.may_work()))
      or (not writing and private.handed_to_me(path));
  elsif part[1] = 'papers' then
    return exists (select 1 from public.papers x where x.id = part[2]::uuid
      and ((x.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and x.ready and x.customer_email = private.my_email() and private.job_there(x.firm_id, x.job_id))));
  elsif part[1] = 'shown' then
    return exists (select 1 from public.shown s where s.id = part[2]::uuid and s.from_firm = private.my_firm() and (not writing or private.may_work()))
      or (not writing and private.shown_to_me(part[2]::uuid));
  elsif part[1] = 'boards' then
    return exists (select 1 from public.board_reads b where b.id = part[2]::uuid and b.owner_id = auth.uid() and (not writing or b.status = 'sending'));
  elsif part[1] = 'feedback' then
    return exists (select 1 from public.feedback x where x.id = part[2]::uuid and x.user_id = auth.uid());
  end if;
  return false;
end $$;

-- as it was, with the scenes of a job sent as what else is on it is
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
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts, 'has', jsonb_build_array('record_only', 'scenes'));
end $$;

commit;
