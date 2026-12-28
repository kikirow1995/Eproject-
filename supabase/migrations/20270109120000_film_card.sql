-- The films that the creator sends to people. Whoever opens one is not signed in and need not have an account, so the page it plays
-- on can only ask for what is here: how to reach the creator's own company, and only once the creator has said that it can be shown.

create table public.film_card (
  one boolean primary key default true check (one),
  /** The company's name, logo, phone, email and website under every film, for whoever it is sent or passed on to. */
  shown boolean not null default false
);
insert into public.film_card default values;
alter table public.film_card enable row level security;
revoke all on public.film_card from anon, authenticated;
grant all on public.film_card to service_role;
grant select, update (shown) on public.film_card to authenticated;
create policy "for the creator to say" on public.film_card for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

/** What goes under a film. It is read from the company's own details as they are now, so that it is never out of date, and it is nothing at all until it has been switched on. Never the address: it may be somebody's home. */
create function public.under_films() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', coalesce(nullif(trim(f.company ->> 'name'), ''), f.name),
    'logo', case when f.company ->> 'logo' ~ '^data:image/(png|jpeg|webp|gif);base64,' then f.company ->> 'logo' else '' end,
    'phone', coalesce(f.company ->> 'phone', ''),
    'email', coalesce(f.company ->> 'email', ''),
    'website', coalesce(f.company ->> 'website', ''),
    'scheme', coalesce(f.company ->> 'scheme', ''),
    'registration', coalesce(f.company ->> 'registration', ''))
  from public.film_card k join public.profiles p on p.role = 'creator' join public.firms f on f.id = p.firm_id
  where k.shown order by p.created_at limit 1
$$;
revoke all on function public.under_films() from public;
grant execute on function public.under_films() to anon, authenticated, service_role;
