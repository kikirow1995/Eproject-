-- What people say about the app itself: something that went wrong, an idea, a question. It goes to the creator,
-- who answers it and says where it has got to. Whoever sent it sees that, and nobody else sees any of it.

create table public.feedback (
  /** Made on the device, so that one sent twice over a poor signal is still only one. */
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null default 'problem' check (kind in ('problem', 'idea', 'question')),
  words text not null check (length(btrim(words)) between 1 and 4000),
  /** The page it is about, as the app calls it. */
  place text not null default '' check (length(place) <= 120),
  /** What they were using: the kind of phone, the size of its screen, which copy of the app. */
  device text not null default '' check (length(device) <= 500),
  /** What the app itself had noticed going wrong, if anything. */
  trouble text not null default '' check (length(trouble) <= 4000),
  /** How many pictures there are with it: feedback/<id>/1.jpg, 2.jpg and so on. */
  pictures smallint not null default 0 check (pictures between 0 and 6),
  status text not null default 'new' check (status in ('new', 'looking', 'done', 'no')),
  /** What has been said since, the oldest first: { by: 'them' or 'creator', at, words }. */
  talk jsonb not null default '[]',
  made_at timestamptz not null default now(),
  sent_at timestamptz not null default now(),
  /** There is something in it that the creator, or whoever sent it, has not seen yet. */
  new_to_creator boolean not null default true,
  new_to_them boolean not null default false
);
create index feedback_by on public.feedback (user_id, sent_at desc);
create index feedback_unseen on public.feedback (sent_at desc) where new_to_creator;

create function private.feedback_new() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() and (select count(*) from public.feedback where user_id = auth.uid() and sent_at > now() - interval '1 day') >= 40 then
    raise exception 'That is a lot in one day. The rest will go tomorrow.';
  end if;
  new.made_at := least(new.made_at, now());
  new.new_to_creator := not private.is_creator();
  return new;
end $$;
create trigger feedback_new before insert on public.feedback for each row execute function private.feedback_new();

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant all on public.feedback to service_role;
grant select, delete on public.feedback to authenticated;
grant insert (id, kind, words, place, device, trouble, pictures, made_at), update (kind, words, place, pictures) on public.feedback to authenticated;
-- anybody with an account, whether or not they have paid: not being able to is something they may want to say
create policy "say something about the app" on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.my_email()) is not null);
create policy "see what you have said, or everything if you are the creator" on public.feedback for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_creator()));
create policy "put it right until it has been picked up" on public.feedback for update to authenticated
  using (user_id = (select auth.uid()) and status = 'new') with check (user_id = (select auth.uid()) and status = 'new');
create policy "take it away" on public.feedback for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_creator()));

/** One of them, for somebody who may add to it. */
create function private.feedback_for(item uuid) returns public.feedback language plpgsql security definer set search_path = '' as $$
declare
  f public.feedback;
begin
  select * into f from public.feedback where id = item for update;
  if f.id is null or private.my_email() is null or not (private.is_creator() or f.user_id = auth.uid()) then raise exception 'That has been taken away.'; end if;
  return f;
end $$;

/** Something more said about it, by the creator or by whoever sent it. */
create function public.say_feedback(item uuid, said text) returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.feedback := private.feedback_for(item);
  boss boolean := private.is_creator();
begin
  if length(btrim(coalesce(said, ''))) not between 1 and 4000 then raise exception 'Write something first, and keep it under 4,000 letters.'; end if;
  if jsonb_array_length(f.talk) >= 200 then raise exception 'There is a lot on this one already. Start another.'; end if;
  update public.feedback set
    talk = f.talk || jsonb_build_object('by', case when boss then 'creator' else 'them' end, 'at', now(), 'words', btrim(said)),
    new_to_creator = f.new_to_creator or not boss,
    new_to_them = f.new_to_them or (boss and f.user_id <> auth.uid())
  where id = item;
end $$;

/** Take back something you said: the nth of them, counting from nought. */
create function public.unsay_feedback(item uuid, nth int) returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.feedback := private.feedback_for(item);
begin
  if f.talk -> nth ->> 'by' is distinct from (case when private.is_creator() then 'creator' else 'them' end) then raise exception 'That is not yours to take back.'; end if;
  update public.feedback set talk = f.talk - nth where id = item;
end $$;

/** Where it has got to. Only the creator says. */
create function public.mark_feedback(item uuid, step text) returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.feedback := private.feedback_for(item);
begin
  if not private.is_creator() then raise exception 'Only the creator can change that.'; end if;
  if step not in ('new', 'looking', 'done', 'no') then raise exception 'There is no such step.'; end if;
  update public.feedback set status = step, new_to_creator = false,
    new_to_them = f.new_to_them or (step <> f.status and step <> 'new' and f.user_id <> auth.uid())
  where id = item;
end $$;

/** Whoever is asking has seen all there is on it. */
create function public.seen_feedback(item uuid) returns void language sql security definer set search_path = '' as $$
  update public.feedback set new_to_creator = new_to_creator and not private.is_creator(), new_to_them = new_to_them and user_id <> auth.uid()
  where id = item and (user_id = auth.uid() or private.is_creator())
$$;
revoke all on function public.say_feedback(uuid, text), public.unsay_feedback(uuid, int), public.mark_feedback(uuid, text), public.seen_feedback(uuid) from public, anon;
grant execute on function public.say_feedback(uuid, text), public.unsay_feedback(uuid, int), public.mark_feedback(uuid, text), public.seen_feedback(uuid) to authenticated, service_role;

--   feedback/<one>/<n>.jpg       pictures of what went wrong, for the creator

create or replace function private.file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  part text[] := string_to_array(path, '/');
begin
  -- my_email() is nothing for somebody who has been removed
  if array_length(part, 1) <> 3 or part[2] !~ '^[0-9a-f-]{36}$' or private.my_email() is null then return false; end if;
  if private.is_creator() then return true; end if;
  if part[1] = 'jobs' then
    return part[2]::uuid = private.my_firm() and (not writing or private.may_work());
  elsif part[1] = 'copies' then
    return exists (select 1 from public.copies c where c.id = part[2]::uuid
      and ((c.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and c.customer_email = private.my_email() and private.may_look())));
  elsif part[1] = 'requests' then
    return exists (select 1 from public.requests r where r.id = part[2]::uuid
      and ((r.customer_id = auth.uid() and (not writing or r.status in ('draft', 'sent', 'visit'))) or (not writing and r.firm_id = private.my_firm() and r.status <> 'draft')));
  elsif part[1] = 'handed' then
    return exists (select 1 from public.handed h where h.id = part[2]::uuid and h.from_firm = private.my_firm() and (not writing or private.may_work()))
      or (not writing and private.handed_to_me(path));
  elsif part[1] = 'papers' then
    return exists (select 1 from public.papers x where x.id = part[2]::uuid
      and ((x.firm_id = private.my_firm() and (not writing or private.may_work())) or (not writing and x.ready and x.customer_email = private.my_email())));
  elsif part[1] = 'feedback' then
    return exists (select 1 from public.feedback x where x.id = part[2]::uuid and x.user_id = auth.uid());
  end if;
  return false;
end $$;
