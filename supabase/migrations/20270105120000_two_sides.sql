-- EProject and Certiphase are two apps on the one account. What is said about either of them is kept in the one list, and
-- which of the two it is about is at the front of the page it names ("Certiphase: Calendar"). Whoever is told of it is told
-- which app that is, and is told in the one that it is about.

create or replace function private.cp_feedback_told() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  said jsonb := new.talk -> -1;
  here boolean := new.place ~ '^Certiphase(:|$)';
  app text := case when here then 'Certiphase' else 'EProject' end;
begin
  if not exists (select 1 from public.cp_staff s where s.id = new.user_id and s.active and not s.boss) then return null; end if;
  -- about EProject: it is told there, on the page that has it. Only somebody who can no longer open that is answered here
  if not here and (tg_op = 'INSERT' or not exists (select 1 from public.profiles p where p.id = new.user_id and p.role = 'employee')) then return null; end if;
  if tg_op = 'INSERT' then
    perform private.cp_tell_boss('feedback', private.cp_first(new.user_id) || case new.kind when 'problem' then ' reported a problem with ' when 'idea' then ' sent an idea for '
      when 'improvement' then ' suggested an improvement to ' else ' asked a question about ' end || app, new.words, 'feedback', new.id);
  elsif jsonb_array_length(new.talk) > jsonb_array_length(old.talk) then
    if said ->> 'by' = 'creator' then perform private.cp_tell(new.user_id, 'feedback', 'Reply to your feedback on ' || app, said ->> 'words', 'feedback', new.id);
    elsif here then perform private.cp_tell_boss('feedback', private.cp_first(new.user_id) || ' replied about their feedback on ' || app, said ->> 'words', 'feedback', new.id); end if;
  elsif new.status <> old.status and new.status <> 'new' then
    perform private.cp_tell(new.user_id, 'feedback', 'Your feedback on ' || app || case new.status when 'looking' then ' is being looked at' when 'done' then ' has been dealt with' else ' has been reviewed' end,
      new.words, 'feedback', new.id);
  end if;
  return null;
end $$;

/** Read in one of the two, it is not still waiting to be read in the other. */
create function private.feedback_read() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.new_to_creator and not new.new_to_creator then
    update public.cp_alerts a set read_at = now() where a.kind = 'feedback' and a.ref = new.id and a.read_at is null and exists (select 1 from public.cp_staff s where s.id = a.to_id and s.boss);
  end if;
  if old.new_to_them and not new.new_to_them then
    update public.cp_alerts set read_at = now() where kind = 'feedback' and ref = new.id and to_id = new.user_id and read_at is null;
  end if;
  return null;
end $$;
create trigger feedback_read after update of new_to_creator, new_to_them on public.feedback for each row execute function private.feedback_read();
