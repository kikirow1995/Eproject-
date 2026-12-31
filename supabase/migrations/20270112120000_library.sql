-- What people have made for the library that the app does not come with: furniture and equipment, finishes, and doors, windows and other
-- pieces of a building. All of it is numbers, colours and words. A company's own is its own until it is offered, and the creator says
-- whether everybody is to have it. What everybody gets is a copy of the one that the creator looked at: whoever made it can go on changing
-- theirs, and it changes nothing for anybody else. A job has a copy with it of all that it uses, so nothing done here changes any job.

-- ───────────────────────── what may be kept ─────────────────────────

/** Words, with nothing in them that could be followed or run. The app asks the same of them as they are written, and makes no links of any: this is so that it never could. */
create function private.plain_words(x text) returns boolean language sql immutable set search_path = '' as $$
  -- there are letters that only look like a bracket or a colon, and they are taken for what they look like
  select normalize(coalesce(x, ''), nfkc) !~* '(https?:|www\.|://|\]\(|\y(java|vb)script:|\ydata:[a-z0-9_]+/|\ymailto:|[a-z0-9_]@[a-z][a-z0-9_-]*\.[a-z]|[<>{}`\\])'
$$;

/**
 * Whether it is what it is said to be. The app takes every one apart itself, field by field, wherever it has come from, before it is
 * drawn: this is so that nothing else can be put here in its place. It asks for no more than the app does.
 */
create function private.library_ok(kind text, spec jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare
  list jsonb;
  of_what text := spec ->> 'of';
begin
  if jsonb_typeof(spec) is distinct from 'object' or length(spec::text) > 20000 then return false; end if;
  if exists (select 1 from jsonb_path_query(spec, '$.**') x where jsonb_typeof(x) = 'string' and not private.plain_words(x #>> '{}')) then return false; end if;
  if kind in ('item', 'asset') then
    list := spec -> 'parts';
    if spec ->> 't' is distinct from 'model' or jsonb_typeof(list) is distinct from 'array' then return false; end if;
    return jsonb_array_length(list) between 1 and 80 and not exists (
      select 1 from jsonb_array_elements(list) q
      where coalesce(q ->> 's', '') not in ('box', 'rod', 'ball', 'lathe', 'push') or coalesce(q ->> 'tone', '') !~ '^(#[0-9a-f]{6}|t[1-4])$');
  elsif kind = 'texture' then
    -- one that is made of a photo stays on the device that the photo is on
    return coalesce(spec ->> 't' = 'texture' and spec ->> 'base' ~ '^#[0-9a-f]{6}$'
      and spec #>> '{look,kind}' in ('plain', 'grains', 'units', 'boards', 'ribs', 'zigzag', 'clouds', 'layers'), false);
  elsif kind = 'part' then
    if spec ->> 't' is distinct from 'part' or coalesce(of_what, '') not in ('door', 'window', 'wall', 'conservatory', 'piece') then return false; end if;
    -- it is a form filled in, with nothing inside of anything, but for a piece of a building, which has rooms and may have a roof
    if of_what <> 'piece' then return not exists (select 1 from jsonb_each(spec) q where jsonb_typeof(q.value) in ('object', 'array')); end if;
    for list in select coalesce(spec -> q, '[]') from unnest(array['rooms', 'walls', 'openings']) q loop
      if jsonb_typeof(list) <> 'array' or jsonb_array_length(list) > 24 then return false; end if;
    end loop;
    return coalesce(jsonb_array_length(spec -> 'rooms') between 1 and 6, false);
  end if;
  return false;
end $$;
revoke all on function private.plain_words(text), private.library_ok(text, jsonb) from public, anon;
grant execute on function private.plain_words(text), private.library_ok(text, jsonb) to authenticated, service_role;

-- ───────────────────────── the library ─────────────────────────

create table public.library (
  /** Made on the device, so that one sent twice over a poor signal is still only one. */
  id uuid primary key,
  firm_id uuid not null default private.my_firm() references public.firms (id) on delete cascade,
  by_id uuid default auth.uid() references public.profiles (id) on delete set null,
  kind text not null check (kind in ('item', 'asset', 'texture', 'part')),
  name text not null check (length(btrim(name)) between 1 and 60 and private.plain_words(name)),
  /** What it is, and what else it is called: it is found by these. */
  words text not null default '' check (length(words) <= 300 and private.plain_words(words)),
  /** What it is filed under: Seating, Brick, Garage doors. */
  filed text not null check (length(btrim(filed)) between 1 and 30 and private.plain_words(filed)),
  spec jsonb not null,
  /** By hand, or by the AI. */
  made text not null default 'you' check (made in ('you', 'ai')),
  /** Goes up each time that it is changed: a later one is made on top of the one that it was made from, and of no other. */
  v int not null default 1 check (v between 1 and 1000000000),
  /** mine: nobody else's business. offered: the creator has been asked. taken, no: what was said. shared: everybody has it, and only the creator changes it. */
  state text not null default 'mine' check (state in ('mine', 'offered', 'taken', 'no', 'shared')),
  answer text not null default '' check (length(answer) <= 300),
  /** Whoever made it has not read what was said. */
  new_to_them boolean not null default false,
  /** Of a copy that everybody has: what it was made from, for as long as that is there, and which one of it. */
  from_id uuid references public.library (id) on delete set null,
  from_v int,
  made_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  constraint library_is_what_it_says check (private.library_ok(kind, spec))
);
create index library_firm on public.library (firm_id, changed_at desc);
create index library_shared on public.library (changed_at desc) where state = 'shared';
create index library_offered on public.library (changed_at desc) where state = 'offered';
create index library_from on public.library (from_id) where from_id is not null;
create index library_by on public.library (by_id, made_at desc);

/** Not too many at once; and one that is changed after it was offered has to be offered again, since what the creator says yes to is what was looked at. */
create function private.library_kept() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.state = 'mine' and not private.is_creator() then
      if (select count(*) from public.library where by_id = auth.uid() and made_at > now() - interval '1 day') >= 60 then
        raise exception 'That is a lot in one day. The rest will go tomorrow.';
      end if;
      if (select count(*) from public.library where firm_id = new.firm_id and from_v is null) >= 500 then
        raise exception 'Your library is full: 500 is the most. Take out what you do not use.';
      end if;
    end if;
    new.made_at := now();
  elsif (new.kind, new.name, new.words, new.filed, new.spec) is distinct from (old.kind, old.name, old.words, old.filed, old.spec) then
    -- a device that was out of reach may have changed it more than once
    new.v := greatest(old.v + 1, new.v);
    if old.state in ('offered', 'taken', 'no') then
      new.state := 'mine';
      new.answer := '';
      new.new_to_them := false;
    end if;
  else
    new.v := old.v;
  end if;
  new.changed_at := clock_timestamp();
  return new;
end $$;
create trigger library_kept before insert or update on public.library for each row execute function private.library_kept();

-- ───────────────────────── who may do what ─────────────────────────

alter table public.library enable row level security;
revoke all on public.library from anon, authenticated;
grant all on public.library to service_role;
grant select, delete on public.library to authenticated;
grant insert (id, kind, name, words, filed, spec, made, v), update (kind, name, words, filed, spec, made, v) on public.library to authenticated;

create policy "your company's, what everybody has, and what the creator has been asked about" on public.library for select to authenticated
  using (firm_id = (select private.my_firm()) or (state = 'shared' and (select private.my_firm()) is not null) or (state in ('offered', 'taken', 'no') and (select private.is_creator())));
create policy "add to your company's" on public.library for insert to authenticated
  with check (firm_id = (select private.my_firm()) and by_id = (select auth.uid()) and (select private.may_work()));
create policy "change your company's, but not what everybody has" on public.library for update to authenticated
  using (firm_id = (select private.my_firm()) and (select private.may_work()) and (state <> 'shared' or (select private.is_creator())))
  with check (firm_id = (select private.my_firm()) and (select private.may_work()) and (state <> 'shared' or (select private.is_creator())));
-- a copy that everybody has is taken back by unshare_library, which tells whoever made it
create policy "take out of your company's, but not what everybody has" on public.library for delete to authenticated
  using (firm_id = (select private.my_firm()) and (select private.may_work()) and from_v is null and (state <> 'shared' or (select private.is_creator())));

-- ───────────────────────── asking, and saying yes or no ─────────────────────────

/** Ask for everybody to have it, or think better of that. The creator asks nobody. */
create function public.offer_library(item uuid, ask boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare
  seen timestamptz;
begin
  if private.is_creator() and ask then
    select changed_at into seen from public.library where id = item and firm_id = private.my_firm() and state <> 'shared';
    if seen is null then raise exception 'That is not one of yours, or everybody has it already.'; end if;
    perform public.decide_library(item, seen, true);
    return;
  end if;
  update public.library set state = case when ask then 'offered' else 'mine' end, answer = '', new_to_them = false
  where id = item and firm_id = private.my_firm() and private.may_work()
    and (case when ask then state in ('mine', 'no') else state = 'offered' end);
  if not found then
    if ask then raise exception 'That is not one of yours, or it has been offered already.'; end if;
    raise exception 'That has been looked at already.';
  end if;
end $$;

/**
 * The creator says yes or no to one of them, as it was when it was looked at. `seen`: when it was last changed, as far as the creator had seen.
 * Gives back which one everybody has. The creator's own is everybody's as it stands, and nobody else's is: that is copied.
 */
create function public.decide_library(item uuid, seen timestamptz, yes boolean, said text default '') returns uuid language plpgsql security definer set search_path = '' as $$
declare
  x public.library;
  given uuid;
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  select * into x from public.library where id = item for update;
  if x.id is null or not (x.state = 'offered' or (x.firm_id = private.my_firm() and x.state <> 'shared')) then raise exception 'That is not waiting any more.'; end if;
  if x.changed_at is distinct from seen then raise exception 'It has been changed since you looked at it. Have another look first.'; end if;
  if yes and x.by_id is not distinct from auth.uid() then
    update public.library set state = 'shared', answer = '', new_to_them = false where id = item;
    return item;
  end if;
  if yes then
    -- everybody may have an earlier one of it already, which this then takes the place of
    update public.library set kind = x.kind, name = x.name, words = x.words, filed = x.filed, spec = x.spec, made = x.made, from_v = x.v
    where from_id = item and state = 'shared' returning id into given;
    if given is null then
      insert into public.library (id, kind, name, words, filed, spec, made, state, from_id, from_v)
      values (gen_random_uuid(), x.kind, x.name, x.words, x.filed, x.spec, x.made, 'shared', item, x.v) returning id into given;
    end if;
  end if;
  update public.library set state = case when yes then 'taken' else 'no' end, answer = left(btrim(coalesce(said, '')), 300), new_to_them = x.by_id is distinct from auth.uid() where id = item;
  return given;
end $$;

/** Take one that everybody has away from them again. The creator's own is then only the creator's, and whoever made one of the others is told. */
create function public.unshare_library(item uuid, said text default '') returns void language plpgsql security definer set search_path = '' as $$
declare
  x public.library;
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  select * into x from public.library where id = item and state = 'shared' for update;
  if x.id is null then raise exception 'Nobody else has that any more.'; end if;
  if x.from_v is null then
    update public.library set state = 'mine' where id = item;
    return;
  end if;
  delete from public.library where id = item;
  update public.library set state = 'no', answer = left(btrim(coalesce(said, '')), 300), new_to_them = by_id is distinct from auth.uid() where id = x.from_id and state = 'taken';
end $$;

/** They have read what was said about theirs. */
create function public.seen_library() returns void language sql security definer set search_path = '' as $$
  update public.library set new_to_them = false where by_id = auth.uid() and new_to_them
$$;

revoke all on function public.offer_library(uuid, boolean), public.decide_library(uuid, timestamptz, boolean, text), public.unshare_library(uuid, text), public.seen_library() from public, anon;
grant execute on function public.offer_library(uuid, boolean), public.decide_library(uuid, timestamptz, boolean, text), public.unshare_library(uuid, text), public.seen_library() to authenticated, service_role;
