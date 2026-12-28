-- A customer who asks for something says which days would suit them, and whether they would like to be put first. The
-- electrician says yes to one of those days, or offers others for the customer to choose from. Once a day is agreed the
-- customer can still ask for it to be moved. What is agreed with the creator's own company is put in the calendar in
-- Certiphase by itself, and the two are kept the same: moved there, the customer has the new day as well.

/** Days, the best one first: [{ day: '2027-01-14', half: '' | 'am' | 'pm' }]. */
create function private.days_ok(days jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(days) = 'array' and length(days::text) <= 2000 and not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(days) = 'array' then days else '[]' end) x
    where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'day', '') !~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' or coalesce(x ->> 'half', '') not in ('', 'am', 'pm'))
$$;
grant execute on function private.days_ok(jsonb) to authenticated, service_role;

alter table public.requests
  /** The days that would suit the customer. */
  add column days jsonb not null default '[]' check (private.days_ok(days) and jsonb_array_length(days) <= 12),
  /** They would like to be put first. */
  add column priority boolean not null default false,
  /** The days the electrician can do instead. While there are any, it is for the customer to choose one. */
  add column offers jsonb not null default '[]' check (private.days_ok(offers) and jsonb_array_length(offers) <= 12),
  /** Which half of the day that has been agreed: the morning or the afternoon, or all of it. */
  add column half text not null default '' check (half in ('', 'am', 'pm')),
  /** When the customer chose one of the days they were offered, until somebody has seen that they did. */
  add column picked_at timestamptz,
  /** When they asked for other days once it had been said yes to, until that has been answered. A day that was agreed stands until then. */
  add column move_at timestamptz,
  /** The job and the visit in Certiphase, where it is the creator's company that was asked. */
  add column cp_job uuid references public.cp_jobs (id) on delete set null,
  add column cp_visit uuid references public.cp_visits (id) on delete set null;
create index requests_cp_visit on public.requests (cp_visit) where cp_visit is not null;
create index requests_cp_job on public.requests (cp_job) where cp_job is not null;
grant insert (days, priority), update (days, priority) on public.requests to authenticated;

create or replace function private.request_changed() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (new.title, new.details, new.place, new.done_by, new.done_on, new.files, new.wants, new.days, new.priority) is distinct from (old.title, old.details, old.place, old.done_by, old.done_on, old.files, old.wants, old.days, old.priority) then
    new.changed_at := now();
  end if;
  -- other days have been given in place of the ones on offer: it is for the electrician to say again
  if new.days is distinct from old.days and old.offers <> '[]' then new.offers := '[]'; new.answer := ''; end if;
  -- put on a job of their own, it is about that one from then on
  if new.job_id is distinct from old.job_id then new.job_firm := null; end if;
  return new;
end $$;

/** As before. Whatever was on offer, or asked to be moved, has been answered by it. */
create or replace function public.answer_request(request uuid, outcome text, words text default '', visit int default null, visited date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests := private.request_for(request);
begin
  if outcome not in ('sent', 'accepted', 'declined') and (outcome <> 'visit' or r.kind <> 'add') then raise exception 'There is no such answer.'; end if;
  if outcome = 'accepted' and r.kind = 'add' and jsonb_array_length(r.files) = 0 and visited is null then raise exception 'It has no certificate, so an electrician has to check it first.'; end if;
  if outcome = 'sent' then
    update public.requests set status = 'sent', answer = '', visit_pence = null, visited_on = null, day = null, half = '', offers = '[]', picked_at = null, move_at = null, done_at = null, answered_by = null, answered_at = null where id = request;
  else
    update public.requests
    set status = outcome, answer = coalesce(words, ''), visit_pence = coalesce(visit, visit_pence), visited_on = case when outcome = 'visit' then null else coalesce(visited, visited_on) end,
      day = case when outcome = 'declined' then null else day end, half = case when outcome = 'declined' then '' else half end, offers = '[]', picked_at = null, move_at = null,
      done_at = null, answered_by = auth.uid(), answered_at = now()
    where id = request;
  end if;
end $$;

/**
 * Where a request has got to: { day, half }, when somebody is coming; { offers }, other days for the customer to choose
 * from; { stay }, that a day they asked to have moved stays as it is; { words }, what to tell them; { done }, that it has
 * been seen to; { seen }, that the day they chose has been seen; { job, name }, the job it is on now. Only what is given
 * is changed, and each can be changed again. To give a day is to say yes.
 */
create or replace function public.move_request(request uuid, what jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests := private.request_for(request);
  offered boolean := coalesce(jsonb_typeof(what -> 'offers') = 'array' and what -> 'offers' <> '[]', false);
  yes boolean := not offered and r.kind <> 'add' and r.status <> 'accepted' and (what ->> 'day' is not null or coalesce((what ->> 'done')::boolean, false));
  -- work by somebody else is looked at before it is said yes to
  look boolean := not offered and r.kind = 'add' and r.status = 'sent' and what ->> 'day' is not null;
  -- something the customer has not been told before
  news boolean := yes or look or offered or (r.status <> 'sent' and what ?| array['day', 'half', 'stay', 'words', 'done']);
begin
  if what ->> 'job' is not null and not exists (select 1 from public.jobs j where j.firm_id = r.firm_id and j.id = what ->> 'job') then
    raise exception 'That job is not in the account yet. Try again when you have signal.';
  end if;
  if offered and not private.days_ok(what -> 'offers') then raise exception 'Those are not days.'; end if;
  update public.requests set
    -- a day that has been agreed stands until the customer has chosen another
    day = case when what ? 'day' then (what ->> 'day')::date when offered and r.status <> 'accepted' then null else day end,
    half = case when what ? 'half' then coalesce(what ->> 'half', '') when what ? 'day' or (offered and r.status <> 'accepted') then '' else half end,
    offers = case when offered then what -> 'offers' when what ?| array['offers', 'day', 'stay'] or coalesce((what ->> 'done')::boolean, false) then '[]' else offers end,
    picked_at = case when what ?| array['day', 'offers', 'seen', 'done'] then null else picked_at end,
    move_at = case when what ?| array['day', 'offers', 'stay', 'done'] then null else move_at end,
    answer = case when what ? 'words' then coalesce(what ->> 'words', '') else answer end,
    done_at = case when what ? 'done' then case when (what ->> 'done')::boolean then now() end else done_at end,
    job_id = case when what ? 'job' then what ->> 'job' else job_id end,
    job_name = case when what ? 'job' then left(coalesce(what ->> 'name', ''), 300) else job_name end,
    status = case when yes then 'accepted' when look then 'visit' else status end,
    answered_by = case when news then auth.uid() else answered_by end,
    answered_at = case when news then now() else answered_at end
  where id = request;
end $$;

/** The customer chooses one of the days they have been offered, and it is agreed. */
create function public.choose_day(request uuid, chosen date, which text default '') returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = request and customer_id = auth.uid() and private.my_email() is not null for update;
  if r.id is null or r.done_at is not null or r.status not in ('sent', 'visit', 'accepted')
    or not exists (select 1 from jsonb_array_elements(r.offers) x where x ->> 'day' = chosen::text and coalesce(x ->> 'half', '') = coalesce(which, '')) then
    raise exception 'That day is not on offer any more. Look again at the days they have given.';
  end if;
  if chosen < (now() at time zone 'Europe/London')::date then raise exception 'That day has gone. Choose another, or say which would suit you.'; end if;
  update public.requests set day = chosen, half = coalesce(which, ''), offers = '[]', picked_at = now(), move_at = null, status = case when kind <> 'add' then 'accepted' when status = 'sent' then 'visit' else status end where id = request;
end $$;

/** The customer says which other days would suit them: in place of the ones on offer, or to have a day that was agreed moved. */
create function public.other_days(request uuid, suit jsonb, words text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.days_ok(suit) then raise exception 'Those are not days.'; end if;
  update public.requests set
    days = suit,
    offers = '[]',
    answer = case when offers <> '[]' then '' else answer end,
    move_at = case when day is not null or status = 'accepted' then now() end,
    changed_at = now(),
    details = case when btrim(coalesce(words, '')) = '' then details else left(concat_ws(E'\n', nullif(details, ''), btrim(words)), 5000) end
  where id = request and customer_id = auth.uid() and private.my_email() is not null and done_at is null and status in ('sent', 'visit', 'accepted');
  if not found then raise exception 'That has been dealt with, so it cannot be moved. Ask for something more, or ring them.'; end if;
end $$;

revoke all on function public.choose_day(uuid, date, text), public.other_days(uuid, jsonb, text) from public, anon;
grant execute on function public.choose_day(uuid, date, text), public.other_days(uuid, jsonb, text) to authenticated, service_role;

-- ───────────────────────── the calendar in Certiphase ─────────────────────────

/** A day as it is said: Thu 14 Jan, in the morning. */
create function private.day_said(day date, half text) returns text language sql immutable set search_path = '' as $$
  select to_char(day, 'Dy FMDD Mon') || case half when 'am' then ', in the morning' when 'pm' then ', in the afternoon' else '' end
$$;
create function private.days_said(days jsonb) returns text language sql immutable set search_path = '' as $$
  select string_agg(private.day_said((x.value ->> 'day')::date, coalesce(x.value ->> 'half', '')), ' or ' order by x.ordinality) from jsonb_array_elements(days) with ordinality x
$$;

/** The customer as a client in Certiphase: the one with their email, or their name, or a new one. */
create function private.request_client(r public.requests) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  m jsonb;
  is_ uuid;
begin
  select * into p from public.profiles where id = r.customer_id;
  select c.id into is_ from public.cp_clients c
  where (c.email <> '' and lower(btrim(c.email)) = p.email) or (p.name <> '' and lower(btrim(c.name)) = lower(btrim(p.name)))
  order by (lower(btrim(c.email)) = p.email) desc, c.archived, c.created_at limit 1;
  if is_ is not null then return is_; end if;
  select j.meta into m from public.jobs j where j.firm_id = coalesce(r.job_firm, r.firm_id) and j.id = r.job_id;
  insert into public.cp_clients (name, email, phone, address, postcode)
  values (left(coalesce(nullif(btrim(p.name), ''), p.email), 200), left(p.email, 254), left(coalesce(p.phone, ''), 60),
    left(coalesce(nullif(m ->> 'siteAddress', ''), case when r.copy_id is null then r.place end, ''), 500), left(coalesce(m ->> 'postcode', ''), 20))
  returning id into is_;
  return is_;
end $$;

/** Which half of its day something in the calendar is in. */
create function private.half_of(v public.cp_visits) returns text language sql stable set search_path = '' as $$
  select case when v.all_day or (v.starts at time zone 'Europe/London')::date <> (v.ends at time zone 'Europe/London')::date then ''
    when (v.ends at time zone 'Europe/London')::time <= time '13:00' then 'am' when (v.starts at time zone 'Europe/London')::time >= time '12:00' then 'pm' else '' end
$$;

/**
 * What has been agreed with the creator's company is a job in Certiphase, and is in the calendar on its day. The job goes
 * by the id of the request, so that it is known for one that was made here; one that was there already is only added to.
 */
create function private.request_in_calendar() returns trigger language plpgsql security definer set search_path = '' as $$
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
      select j.id into on_job from public.cp_jobs j where j.eproject = new.job_id and j.created_at > new.created_at and j.status not in ('closed', 'cancelled')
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
create trigger request_in_calendar after insert or update on public.requests for each row execute function private.request_in_calendar();

/** Moved in the calendar, the customer has the new day. Taken out of it, there is no day until it is put in again. */
create function private.visit_of_request() returns trigger language plpgsql security definer set search_path = '' as $$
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
    where cp_job = new.job_id and day is null and done_at is null and status = 'accepted';
  end if;
  return new;
end $$;
create trigger visit_of_request after insert or update of starts, ends, all_day on public.cp_visits for each row execute function private.visit_of_request();
-- before it goes, while the request still says which it was
create trigger visit_of_request_gone before delete on public.cp_visits for each row execute function private.visit_of_request();

/** Finished in Certiphase, it is done for the customer as well. */
create function private.job_of_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('finished', 'closed') and old.status not in ('finished', 'closed') then
    update public.requests set done_at = now(), offers = '[]', move_at = null, picked_at = null, answered_at = now() where cp_job = new.id and done_at is null and status = 'accepted';
  elsif old.status in ('finished', 'closed') and new.status not in ('finished', 'closed') then
    update public.requests set done_at = null where cp_job = new.id and done_at is not null and status = 'accepted';
  end if;
  return null;
end $$;
create trigger job_of_request after update of status on public.cp_jobs for each row execute function private.job_of_request();
