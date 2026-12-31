-- An invoice that is moved to another job takes its scans along. Until now they stayed with the job that it was on first.
--
-- It can be run twice. An app from before this goes on as it did.

/**
 * They go where the invoice goes: with another job, or, where it is on none any more, to whoever put it in, or to the creator alone where that was the
 * creator. One that is somewhere else already stays there. The app does the same: carry in src/certiphase/data/rules.ts.
 */
create or replace function private.cp_bill_moved() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  theirs boolean := exists (select 1 from public.cp_staff s where s.id = new.by_id and not s.boss);
begin
  if new.job_id is distinct from old.job_id then
    update public.cp_files f set job_id = new.job_id,
      staff_id = case when new.job_id is null and theirs then new.by_id end,
      hidden = case when new.job_id is null then not theirs else old.job_id is not null and f.hidden end
    where f.id = any (new.file_id || new.pages) and f.kind in ('invoice', 'receipt') and f.job_id is not distinct from old.job_id and (old.job_id is not null or f.hidden or f.staff_id = new.by_id);
  end if;
  return null;
end $$;
create or replace trigger cp_moved after update of job_id on public.cp_bills for each row execute function private.cp_bill_moved();
