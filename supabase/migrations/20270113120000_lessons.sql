-- Lessons for whoever is learning the trade with the creator's own company: words, shown live on the example builds that come with the app.
-- Nobody learns from one until the creator has said yes to it, whoever wrote it, and those that come with the app are no different. What was
-- said yes to is kept here as it was then: a copy, which nothing done afterwards to what it was made from will change.

/** The creator's own people: whoever is in their company, or is let into the Certiphase part. */
create function private.learns() returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_creator() or private.cp_id() is not null or coalesce(private.my_firm() = private.creators_firm(), false)
$$;
revoke all on function private.learns() from public, anon;
grant execute on function private.learns() to authenticated, service_role;

/** The app takes every one apart itself, field by field, wherever it comes from. This is so that nothing that could be followed or run is ever put here in place of one. */
create function private.lesson_ok(data jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(data) = 'object' and length(data::text) <= 90000 and data::text !~* '(https?:|www\.|://|[<>]|javascript:|data:[a-z]+/)'
    and length(btrim(coalesce(data ->> 'title', ''))) between 1 and 80 and coalesce(data ->> 'build', '') ~ '^[a-z0-9-]{1,40}$'
    and coalesce(data ->> 'sort', '') ~ '^[a-z]{1,30}$' and coalesce(data ->> 'level', '') in ('1', '2', '3')
    and jsonb_array_length(case when jsonb_typeof(data -> 'slides') = 'array' then data -> 'slides' else '[]' end) between 1 and 20
    and not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(data -> 'slides') = 'array' then data -> 'slides' else '[]' end) s
      where jsonb_typeof(s) <> 'object' or length(coalesce(s ->> 'title', '')) not between 1 and 200 or length(coalesce(s ->> 'words', '')) not between 1 and 1500
        or coalesce(jsonb_typeof(s -> 'look'), 'object') not in ('object', 'null') or coalesce(jsonb_typeof(s -> 'show'), 'object') not in ('object', 'null')), false)
$$;
revoke all on function private.lesson_ok(jsonb) from public, anon;
grant execute on function private.lesson_ok(jsonb) to authenticated, service_role;

create table public.lessons (
  /** Made on the device, so that one sent twice over a poor signal is still only one. */
  id uuid primary key,
  by_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  by_name text not null default '' check (length(by_name) <= 300),
  /** One that comes with the app, by its own name there. */
  ready text unique check (ready ~ '^[a-z0-9-]{1,60}$'),
  data jsonb not null check (private.lesson_ok(data)),
  /** Goes up by one each time the words are changed: the creator says yes to one of them, and not to whatever it is by then. */
  v int not null default 1,
  /**
   * draft: only whoever wrote it. sent: the creator has been asked. taken, no: what they said to it.
   * used: the copy that is learned from. away: a copy that is not, because the creator said no to it, or has taken it away again.
   */
  state text not null default 'draft' check (state in ('draft', 'sent', 'taken', 'no', 'used', 'away')),
  answer text not null default '' check (length(answer) <= 500),
  /** Whoever wrote it has not been told yet what was said to it. */
  new_to_them boolean not null default false,
  /** Of a copy: what it is of, and how a copy was before what was last said about it, to go back to. */
  from_id uuid references public.lessons (id) on delete set null,
  from_v int,
  was jsonb,
  made_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);
create index lessons_by on public.lessons (by_id, changed_at desc);
create index lessons_from on public.lessons (from_id) where from_id is not null;

/** Who has gone through which, to the end. */
create table public.lessons_done (
  who uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  lesson uuid not null references public.lessons (id) on delete cascade,
  v int not null default 1,
  at timestamptz not null default now(),
  primary key (who, lesson)
);
create index lessons_done_of on public.lessons_done (lesson);

/** Not too many at once, and one that is changed after it was sent has to be sent again: what the creator says yes to is what they looked at. */
create function private.lesson_made() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- one that is there already is on its way to being changed instead
    if new.state = 'draft' and not private.is_creator() and not exists (select 1 from public.lessons l where l.id = new.id) and (select count(*) from public.lessons l where l.by_id = auth.uid() and l.made_at > now() - interval '1 day') >= 40 then
      raise exception 'That is a lot in one day. The rest will go tomorrow.';
    end if;
    if new.state = 'draft' then new.by_name := coalesce((select left(p.name, 300) from public.profiles p where p.id = auth.uid()), ''); end if;
    new.v := 1;
    new.made_at := now();
  elsif new.data is distinct from old.data then
    new.v := old.v + 1;
    if old.state in ('sent', 'taken', 'no') then
      new.state := 'draft';
      new.answer := '';
      new.new_to_them := false;
    end if;
  end if;
  new.changed_at := clock_timestamp();
  return new;
end $$;
create trigger lesson_made before insert or update on public.lessons for each row execute function private.lesson_made();

-- ───────────────────────── who may do what ─────────────────────────

alter table public.lessons enable row level security;
alter table public.lessons_done enable row level security;
revoke all on public.lessons, public.lessons_done from anon, authenticated;
grant all on public.lessons, public.lessons_done to service_role;
-- the id can be sent again with a change, so that one that went twice is put right and not refused
grant select, delete, insert (id, data), update (id, data) on public.lessons to authenticated;
grant select, delete, insert (lesson, v, at), update (lesson, v, at) on public.lessons_done to authenticated;

create policy "your own, those that are learned from, and what the creator has been sent" on public.lessons for select to authenticated
  using (by_id = (select auth.uid()) or (state = 'used' and (select private.learns())) or (state <> 'draft' and (select private.is_creator())));
create policy "write one" on public.lessons for insert to authenticated
  with check (by_id = (select auth.uid()) and state = 'draft' and (select private.may_work()) and (select private.learns()));
create policy "change your own, but not a copy that is learned from" on public.lessons for update to authenticated
  using (by_id = (select auth.uid()) and state not in ('used', 'away') and (select private.may_work()))
  with check (by_id = (select auth.uid()) and state not in ('used', 'away') and (select private.may_work()));
create policy "throw your own away" on public.lessons for delete to authenticated using (by_id = (select auth.uid()) and state not in ('used', 'away'));

create policy "what you have done, and for the creator what everybody has" on public.lessons_done for select to authenticated
  using (who = (select auth.uid()) or (select private.is_creator()));
create policy "done" on public.lessons_done for insert to authenticated with check (who = (select auth.uid()) and (select private.learns()));
create policy "done again" on public.lessons_done for update to authenticated using (who = (select auth.uid())) with check (who = (select auth.uid()));
create policy "not done" on public.lessons_done for delete to authenticated using (who = (select auth.uid()));

-- ───────────────────────── asking, and saying yes or no ─────────────────────────

/** Ask the creator whether it can be learned from. */
create function public.send_lesson(item uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.lessons set state = 'sent', answer = '', new_to_them = false where id = item and by_id = auth.uid() and state in ('draft', 'no') and private.may_work() and private.learns();
  if not found then raise exception 'That is not one of yours, or it has been sent already.'; end if;
end $$;

/** How a copy stands, to be gone back to. */
create function private.lesson_was(l public.lessons) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('data', l.data, 'state', l.state, 'answer', l.answer)
$$;
revoke all on function private.lesson_was(public.lessons) from public, anon, authenticated;

/** The creator says yes or no to one that somebody wrote, as it was when they looked at it: `seen` says which one that was. Gives back the copy that is learned from. */
create function public.decide_lesson(item uuid, seen int, yes boolean, said text default '') returns uuid language plpgsql security definer set search_path = '' as $$
declare
  x public.lessons;
  made uuid;
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  select * into x from public.lessons where id = item and state not in ('used', 'away') and (state <> 'draft' or by_id = auth.uid()) for update;
  if x.id is null then raise exception 'That is not waiting any more.'; end if;
  if x.v is distinct from seen then raise exception 'It has been changed since you looked at it. Have another look first.'; end if;
  if yes then
    update public.lessons l set was = private.lesson_was(l), data = x.data, from_v = x.v, state = 'used', answer = '' where l.from_id = x.id returning l.id into made;
    if made is null then
      insert into public.lessons (id, by_id, data, state, from_id, from_v) values (gen_random_uuid(), auth.uid(), x.data, 'used', x.id, x.v) returning id into made;
    end if;
  end if;
  update public.lessons set state = case when yes then 'taken' else 'no' end, answer = left(btrim(coalesce(said, '')), 500), new_to_them = x.by_id is distinct from auth.uid() where id = item;
  return made;
end $$;

/** Yes or no to those that come with the app, one or a whole sort of them at once: each is `{ready, data}`, as it was when the creator looked at it. */
create function public.use_lessons(items jsonb, yes boolean, said text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then raise exception 'There is nothing there to say yes or no to.'; end if;
  insert into public.lessons as l (id, by_id, ready, data, state, answer)
  select gen_random_uuid(), auth.uid(), x ->> 'ready', x -> 'data', case when yes then 'used' else 'away' end, left(btrim(coalesce(said, '')), 500)
  from jsonb_array_elements(items) x where x ->> 'ready' is not null
  on conflict (ready) do update set was = private.lesson_was(l), data = excluded.data, state = excluded.state, answer = excluded.answer;
end $$;

/** Take a copy away from everybody, or give it to them again. */
create function public.turn_lesson(item uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  update public.lessons l set was = private.lesson_was(l), state = case when yes then 'used' else 'away' end where l.id = item and l.state in ('used', 'away');
  if not found then raise exception 'That is not there any more.'; end if;
end $$;

/** Undo what was last said, for one or for several: what was written by somebody waits again, and a copy is as it was before, or is not there if it had not been. */
create function public.undo_lessons(items uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare
  -- a no to one that somebody wrote changed nothing about a copy of how it was before
  copies uuid[] := array(select l.id from public.lessons l where l.state in ('used', 'away') and (l.id = any (items) or exists (select 1 from public.lessons x where x.id = l.from_id and x.id = any (items) and x.state = 'taken')));
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  update public.lessons set state = 'sent', answer = '', new_to_them = false where id = any (items) and state in ('taken', 'no');
  delete from public.lessons where id = any (copies) and was is null;
  update public.lessons set data = was -> 'data', state = was ->> 'state', answer = was ->> 'answer', was = null where id = any (copies);
end $$;

/** They have been told what the creator said. */
create function public.seen_lessons() returns void language sql security definer set search_path = '' as $$
  update public.lessons set new_to_them = false where by_id = auth.uid() and new_to_them
$$;

revoke all on function public.send_lesson(uuid), public.decide_lesson(uuid, int, boolean, text), public.use_lessons(jsonb, boolean, text), public.turn_lesson(uuid, boolean), public.undo_lessons(uuid[]), public.seen_lessons() from public, anon;
grant execute on function public.send_lesson(uuid), public.decide_lesson(uuid, int, boolean, text), public.use_lessons(jsonb, boolean, text), public.turn_lesson(uuid, boolean), public.undo_lessons(uuid[]), public.seen_lessons() to authenticated, service_role;
