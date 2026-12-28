-- A key that the creator can switch on so that whoever helps them put the app right, such as Claude, can read what
-- has been said about it (the function "feedback"). It opens that and nothing else, and cannot change any of it.
-- There is one at a time. What is kept is a fingerprint of it, so nobody who saw this table could use it.
create table public.feedback_key (
  one boolean primary key default true check (one),
  code_hash text not null,
  made_at timestamptz not null default now(),
  /** When it was last used, for the creator to see. */
  used_at timestamptz
);
alter table public.feedback_key enable row level security;
revoke all on public.feedback_key from anon, authenticated;
grant all on public.feedback_key to service_role;

/** Whether it is on, since when, and when it was last used. Nothing at all for anybody but the creator. */
create function public.feedback_key_state() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_creator() then coalesce((select jsonb_build_object('on', true, 'made_at', k.made_at, 'used_at', k.used_at) from public.feedback_key k), jsonb_build_object('on', false)) end
$$;

/** Switch it on, or change the key: the one before stops working. This is the only time that it is said. */
create function public.make_feedback_key() returns text language plpgsql security definer set search_path = '' as $$
declare
  code text := 'fb_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_creator() then raise exception 'Only the creator can do that.'; end if;
  insert into public.feedback_key (code_hash) values (encode(sha256(convert_to(code, 'UTF8')), 'hex'))
  on conflict (one) do update set code_hash = excluded.code_hash, made_at = now(), used_at = null;
  return code;
end $$;

create function public.stop_feedback_key() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'Only the creator can do that.'; end if;
  delete from public.feedback_key where one;
end $$;
revoke all on function public.feedback_key_state(), public.make_feedback_key(), public.stop_feedback_key() from public, anon;
grant execute on function public.feedback_key_state(), public.make_feedback_key(), public.stop_feedback_key() to authenticated, service_role;
