/**
 * Measures that are done every day. Which days one is due on is kept with it, in the checks of its bonus, and what is said
 * and ticked off goes by the day in from_on, so the tables stay as they are. What changes is what people are told: with
 * several measures from each person every day, one message each would bury everything else.
 */

/** Whether a measure is done every day. */
create function private.cp_daily(bonus uuid, which uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_bonuses b cross join lateral jsonb_array_elements(b.checks) c
    where b.id = bonus and c ->> 'id' = which::text and jsonb_typeof(c -> 'days') = 'array' and jsonb_array_length(c -> 'days') > 0)
$$;
/** Tell somebody about what they have not looked at yet once, and not again until they have read it. */
create function private.cp_tell_once(who uuid, what text, head text, words text, goes text, about uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cp_alerts a where a.to_id = who and a.kind = what and a.ref is not distinct from about and a.read_at is null) then return; end if;
  perform private.cp_tell(who, what, head, words, goes, about);
end $$;

-- as it was, but that the days of one that is done every day are told of together, for the creator to go through when it suits them
create or replace function private.cp_answer_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  daily boolean := private.cp_daily(new.bonus_id, new.check_id);
begin
  if tg_op = 'INSERT' or new.said is distinct from old.said or new.note is distinct from old.note then
    if daily and new.said = 'done' then
      perform private.cp_tell_once(s.id, 'measure', private.cp_first(new.staff_id) || ' has daily measures to sign off', 'Check them whenever it suits you', 'bonus', new.staff_id) from public.cp_staff s where s.boss and s.active;
    else
      perform private.cp_tell_boss('measure', private.cp_first(new.staff_id) || case new.said when 'done' then ' completed: ' else ' did not complete: ' end || private.cp_measure_called(new.bonus_id, new.check_id) || case when daily then ', ' || to_char(new.from_on, 'Dy FMDD Mon') else '' end,
        coalesce(nullif(new.note, ''), case new.said when 'done' then 'Ready for you to check and sign off' else 'No reason was given' end), 'bonus', new.id);
    end if;
  end if;
  return null;
end $$;

-- as it was, but that the days that have been signed off are told of together. One that is sent back is told of by itself, with its day
create or replace function private.cp_tick_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  daily boolean := private.cp_daily(new.bonus_id, new.check_id);
begin
  if tg_op = 'INSERT' or new.passed is distinct from old.passed or new.reply is distinct from old.reply then
    if daily and new.passed and new.reply = '' then
      perform private.cp_tell_once(new.staff_id, 'measure', 'Daily measures signed off', coalesce((select b.name from public.cp_bonuses b where b.id = new.bonus_id), ''), 'bonus', new.bonus_id);
    else
      perform private.cp_tell(new.staff_id, 'measure', case when new.passed then 'Signed off: ' else 'Not signed off: ' end || private.cp_measure_called(new.bonus_id, new.check_id) || case when daily then ', ' || to_char(new.from_on, 'Dy FMDD Mon') else '' end, new.reply, 'bonus', new.id);
    end if;
  end if;
  return null;
end $$;

revoke all on function private.cp_daily(uuid, uuid), private.cp_tell_once(uuid, text, text, text, text, uuid) from public;
