-- Who can use which of the two apps, and what the people who work here say about them.
--
-- Certiphase and EProject are let into one at a time, by the creator and nobody else:
--   Certiphase   somebody has it who is on the staff (cp_staff) and has not been taken off it
--   EProject     somebody has it who is an engineer or a customer there. An employee has only Certiphase
-- Being given one never brings the other with it, and nor does losing one. With neither, the account is closed.

-- ───────────────────────── what they were in EProject ─────────────────────────

/** Kept while somebody has only Certiphase, so that being let back into EProject gives them what they had there, and nothing else. */
alter table public.profiles
  add column was_role text check (was_role in ('engineer', 'customer')),
  add column was_firm uuid references public.firms (id) on delete set null;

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
  end if;
  new.id := coalesce(old.id, new.id);
  new.boss := p.role = 'creator';
  if new.boss then new.active := p.status = 'active'; end if;
  return new;
end $$;

-- ───────────────────────── letting them in, and not ─────────────────────────

/** Give somebody exactly these two, whatever they had. `company`: the one whose jobs they see in EProject, if they have never had an account there. */
create function private.cp_give(who uuid, certiphase boolean, eproject boolean, company uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  before boolean;
begin
  select * into p from public.profiles where id = who for update;
  if p.id is null then raise exception 'That person could not be found.'; end if;
  if p.role = 'creator' then raise exception 'The creator always has both.'; end if;
  if certiphase is null or eproject is null then raise exception 'Say whether they have each of them.'; end if;
  if not certiphase and not eproject then
    update public.profiles set status = 'removed', shut_with_firm = false where id = who;
  elsif eproject and p.role = 'employee' then
    -- a customer has no company, and an engineer always has one
    before := p.was_role = 'customer' or (p.was_role = 'engineer' and p.was_firm is not null);
    update public.profiles set status = 'active', shut_with_firm = false, was_role = null, was_firm = null,
      role = case when before then p.was_role else 'engineer' end,
      firm_id = case when before then p.was_firm else company end
    where id = who;
  elsif not eproject and p.role <> 'employee' then
    update public.profiles set status = 'active', shut_with_firm = false, was_role = p.role, was_firm = p.firm_id, role = 'employee', firm_id = null where id = who;
  else
    update public.profiles set status = 'active', shut_with_firm = false where id = who;
  end if;
  -- last, because a change to the account may have put them on the staff, or taken them off it
  if certiphase then
    insert into public.cp_staff (id) values (who) on conflict (id) do update set active = true;
  else
    update public.cp_staff set active = false where id = who and active;
  end if;
end $$;

/** The same for the server, which has seen that it is the creator asking. It stops them signing in too, and puts right what is paid. */
create function public.give_access(who uuid, certiphase boolean, eproject boolean, company uuid) returns void language sql security definer set search_path = '' as $$
  select private.cp_give(who, certiphase, eproject, company)
$$;

-- as it was, for a device with an older app on it. Somebody who had only EProject was put into Certiphase by it when that was taken away
create or replace function public.cp_access(who uuid, let_in boolean) returns void language plpgsql security definer set search_path = '' as $$
declare
  on_staff boolean;
begin
  if not private.is_creator() then raise exception 'Only the creator can do that.'; end if;
  select s.active into on_staff from public.cp_staff s join public.profiles p on p.id = s.id where s.id = who and p.status = 'active';
  if on_staff is null then raise exception 'That person could not be found.'; end if;
  perform private.cp_give(who, on_staff, let_in, private.my_firm());
end $$;

/** Everybody with an account but the creator, and which of the two each of them has. Only the creator is told. */
create function public.access_list() returns table (
  id uuid, name text, email text,
  /** What they are in EProject, or were or would be: an engineer in the creator's own company is `ours`. */
  kind text, ours boolean, company text,
  certiphase boolean, eproject boolean,
  /** Has been on the staff, now or before. */
  staff boolean,
  joined boolean, seen_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(nullif(s.name, ''), p.name), p.email,
    case when p.role = 'employee' then coalesce(p.was_role, 'engineer') else p.role end,
    case when p.role = 'employee' and p.was_role is null then true else coalesce(p.firm_id, p.was_firm) is not distinct from private.my_firm() end,
    coalesce(f.name, ''),
    p.status = 'active' and coalesce(s.active, false), p.status = 'active' and p.role <> 'employee',
    s.id is not null, p.agreed_at is not null, u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.cp_staff s on s.id = p.id
  left join public.firms f on f.id = coalesce(p.firm_id, p.was_firm)
  where private.is_creator() and p.role <> 'creator'
  order by lower(coalesce(nullif(s.name, ''), nullif(p.name, ''), p.email)), p.id
$$;

revoke all on function public.give_access(uuid, boolean, boolean, uuid), public.access_list() from public, anon, authenticated;
grant execute on function public.give_access(uuid, boolean, boolean, uuid) to service_role;
grant execute on function public.access_list() to authenticated, service_role;

/** Where somebody stands, as before, and now whether the company they are in is the creator's own. */
create or replace function public.standing() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'role', p.role, 'email', p.email, 'name', p.name, 'phone', p.phone, 'status', p.status, 'agreed', p.agreed_at is not null,
    'free', case when p.role = 'customer' then p.free else p.role = 'creator' or coalesce(f.free, false) end,
    'may', case when p.role = 'customer' then private.may_look() else private.may_work() end,
    'team', private.cp_id() is not null,
    'ours', p.firm_id is not null and exists (select 1 from public.profiles c where c.role = 'creator' and c.firm_id = p.firm_id),
    'firm', case when f.id is not null then jsonb_build_object('id', f.id, 'name', f.name, 'owner', f.owner_id = p.id, 'company', f.company - 'logo', 'badge', md5(coalesce(f.company ->> 'logo', ''))) end,
    'membership', case when m.id is not null and (p.role = 'customer' or f.owner_id = p.id)
      then jsonb_build_object('status', m.status, 'seats', m.seats, 'monthly', m.monthly_pence, 'until', m.period_end, 'ending', m.ending) end
  )
  from public.profiles p
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on (p.role = 'customer' and m.customer_id = p.id) or (p.role <> 'customer' and m.firm_id = p.firm_id)
  where p.id = auth.uid()
$$;

-- ───────────────────────── what they say about the app ─────────────────────────
-- It goes in with what is said by everybody in EProject, so that there is one place to look. Whoever sent it sees their
-- own and the answers to it, the creator sees them all, and nobody else sees any.

alter table public.feedback drop constraint feedback_kind_check;
alter table public.feedback add constraint feedback_kind_check check (kind in ('problem', 'idea', 'improvement', 'question'));

/** Something new from somebody on the staff is told to the creator in Certiphase, and an answer to it to them. */
create function private.cp_feedback_told() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  said jsonb := new.talk -> -1;
begin
  if not exists (select 1 from public.cp_staff s where s.id = new.user_id and s.active and not s.boss) then return null; end if;
  if tg_op = 'INSERT' then
    perform private.cp_tell_boss('feedback', private.cp_first(new.user_id) || case new.kind when 'problem' then ' reported a problem with the app' when 'idea' then ' sent an idea for the app'
      when 'improvement' then ' suggested an improvement to the app' else ' asked a question about the app' end, new.words, 'feedback', new.id);
  elsif jsonb_array_length(new.talk) > jsonb_array_length(old.talk) then
    if said ->> 'by' = 'creator' then perform private.cp_tell(new.user_id, 'feedback', 'Reply to your feedback', said ->> 'words', 'feedback', new.id);
    else perform private.cp_tell_boss('feedback', private.cp_first(new.user_id) || ' replied about their feedback', said ->> 'words', 'feedback', new.id); end if;
  elsif new.status <> old.status and new.status <> 'new' then
    perform private.cp_tell(new.user_id, 'feedback', case new.status when 'looking' then 'Your feedback is being looked at' when 'done' then 'Your feedback has been dealt with' else 'Your feedback has been reviewed' end,
      new.words, 'feedback', new.id);
  end if;
  return null;
end $$;
create trigger cp_told after insert or update of talk, status on public.feedback for each row execute function private.cp_feedback_told();
