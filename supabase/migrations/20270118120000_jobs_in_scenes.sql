-- A job that a customer shows, scene by scene, has as many scenes as it takes: each with what is pointed out in it, its words,
-- where it is looked at from and its photos.
--
-- It can be run twice, and the app that people have works with it before and after.

alter table public.requests drop constraint if exists requests_explain_check;
alter table public.requests add constraint requests_explain_check check (
  explain is null or (
    jsonb_typeof(explain) = 'object' and jsonb_typeof(explain -> 'steps') = 'array'
    and jsonb_array_length(explain -> 'steps') between 1 and 1000 and length(explain::text) <= 3000000
  )
);

-- A place that is drawn and wired is a build everywhere in the app now, and a job is the work that is to be done there. What the
-- database itself has to say about a build says so too: only these sentences change in what is there, and nothing of what it does.
do $$
declare
  said constant text[] := array[
    'That job is not in the account yet.', 'That build is not in the account yet.',
    'There are a lot of jobs you have sent still waiting for an answer.', 'There are a lot of builds you have sent still waiting for an answer.',
    'then you can add it to your jobs.', 'then you can add it to your builds.',
    'They have jobs saved in their account, which a customer cannot have.', 'They have builds saved in their account, which a customer cannot have.',
    'They have sent a job to another engineer, who has not answered yet.', 'They have sent a build to another engineer, who has not answered yet.'
  ];
  f record;
  is_now text;
begin
  for f in
    select p.oid, pg_get_functiondef(p.oid) as was
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prokind = 'f'
      and exists (select 1 from generate_series(1, array_length(said, 1), 2) i where strpos(p.prosrc, said[i]) > 0)
  loop
    is_now := f.was;
    for i in 1 .. array_length(said, 1) by 2 loop
      is_now := replace(is_now, said[i], said[i + 1]);
    end loop;
    execute is_now;
  end loop;
end $$;
