-- Accounts: who there is, what each of them may see, and what they may do.
--
-- Three kinds of people:
--   creator   runs the app. Sees everything, adds and removes anyone, never pays.
--   engineer  belongs to a firm. Sees that firm's jobs and nobody else's.
--   customer  sees only the copies made for them, which hold no prices, and only while paid up or let in free.
--
-- Every rule here is kept by the database itself, whatever the app on somebody's screen says or does.
-- Payments and anything to do with who is let in are written only by the server functions.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon, service_role;

-- ───────────────────────── tables ─────────────────────────

/** A company, with one engineer or several. */
create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  owner_id uuid,
  /** Name, address, registration number and badge, as they go on its certificates. */
  company jsonb not null default '{}',
  /** Let in without paying, by the creator. */
  free boolean not null default false,
  created_at timestamptz not null default now(),
  constraint company_size check (octet_length(company::text) < 3000000)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('creator', 'engineer', 'customer')),
  email text not null,
  name text not null default '' check (length(name) <= 200),
  phone text not null default '' check (length(phone) <= 60),
  status text not null default 'active' check (status in ('active', 'removed')),
  /** A customer let in without paying, by the creator. For engineers it is the firm that pays, or does not. */
  free boolean not null default false,
  firm_id uuid references public.firms (id),
  /** When they agreed to the terms, which say that the creator can see engineers' jobs. */
  agreed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint engineers_have_a_firm check (role = 'customer' or firm_id is not null)
);
create unique index profiles_email on public.profiles (lower(email));
create index profiles_firm on public.profiles (firm_id);
alter table public.firms add constraint firms_owner foreign key (owner_id) references public.profiles (id) on delete set null;

/** What a firm or a customer is paying. Written only from what the card company says. */
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid unique references public.firms (id) on delete cascade,
  customer_id uuid unique references public.profiles (id) on delete cascade,
  stripe_customer text unique,
  stripe_subscription text unique,
  status text not null default 'none',
  /** Engineers paid for. */
  seats int not null default 1 check (seats >= 0),
  monthly_pence int not null default 0,
  period_end timestamptz,
  ending boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint one_or_the_other check ((firm_id is null) <> (customer_id is null))
);

/** Someone asked to join, by the creator, by a firm's owner (another engineer), or by an engineer (a customer). */
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  role text not null check (role in ('engineer', 'customer')),
  firm_id uuid references public.firms (id) on delete cascade,
  free boolean not null default false,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create unique index invites_open on public.invites (email) where used_at is null;
create index invites_by on public.invites (invited_by, created_at);

/** What it costs. The creator can change it: it applies to whoever signs up from then on. */
create table public.prices (
  only_row boolean primary key default true check (only_row),
  engineer_first int not null default 1500 check (engineer_first between 0 and 1000000),
  engineer_extra int not null default 500 check (engineer_extra between 0 and 1000000),
  customer int not null default 1000 check (customer between 0 and 1000000),
  request int not null default 500 check (request between 0 and 1000000),
  /** Days before the first payment is taken from a new engineer. */
  trial_days int not null default 0 check (trial_days between 0 and 90)
);
insert into public.prices default values;

/** A price agreed with one customer for something more, such as regular testing. */
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  customer_email text not null check (customer_email = lower(customer_email)),
  name text not null check (length(name) between 1 and 120),
  covers text not null default '' check (length(covers) <= 2000),
  monthly_pence int not null check (monthly_pence between 100 and 1000000),
  /** This is all they pay: their usual membership is part of it. */
  includes_membership boolean not null default false,
  test_every_months int check (test_every_months between 1 and 240),
  next_test date,
  status text not null default 'offered' check (status in ('offered', 'active', 'ended')),
  created_at timestamptz not null default now()
);
create unique index packages_open on public.packages (customer_email) where status <> 'ended';

/** Every job, whole, as the engineer has it. */
create table public.jobs (
  firm_id uuid not null references public.firms (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  /** The line for it in a list, so that a list can be shown without fetching the jobs. */
  meta jsonb not null default '{}',
  data jsonb not null,
  /** When it was last changed, by the clock of whoever changed it. */
  updated text not null default '',
  /** Goes up by one at every save: a save is taken only on top of the version it was made from. */
  rev bigint not null default 1,
  saved_by uuid references public.profiles (id) on delete set null,
  saved_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (firm_id, id)
);

/** What a customer sees of a job: a copy made for them, with what is not theirs to see left out of it. */
create table public.copies (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  job_id text not null,
  customer_email text not null check (customer_email = lower(customer_email)),
  name text not null default '',
  by_name text not null default '',
  data jsonb not null,
  shared_at timestamptz not null default now(),
  unique (firm_id, job_id, customer_email),
  -- prices are never in a customer's copy, whatever made it
  constraint no_prices check (not (data ? 'quote'))
);
create index copies_for on public.copies (customer_email);

/** A customer asking for work done by somebody else to be added to their build. Paid for each time. */
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  copy_id uuid references public.copies (id) on delete set null,
  firm_id uuid not null references public.firms (id) on delete cascade,
  job_id text not null,
  job_name text not null default '',
  customer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  details text not null default '' check (length(details) <= 5000),
  place text not null default '' check (length(place) <= 300),
  done_by text not null default '' check (length(done_by) <= 300),
  done_on date,
  /** The certificates sent with it: [{ path, name, size }]. */
  files jsonb not null default '[]' check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 10),
  fee_pence int not null default 500,
  paid_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'sent', 'visit', 'accepted', 'declined')),
  answer text not null default '' check (length(answer) <= 5000),
  /** What an electrician would charge to go and look at it. */
  visit_pence int check (visit_pence between 0 and 10000000),
  visited_on date,
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  -- taken on only with a certificate for it, or once an electrician has been to check it
  constraint certified_or_checked check (status <> 'accepted' or jsonb_array_length(files) > 0 or visited_on is not null)
);
create index requests_firm on public.requests (firm_id, status);
create index requests_customer on public.requests (customer_id);

/** Company details, engineers, prices, templates and wording, to have the same on every device. */
create table public.settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- ───────────────────────── who is asking ─────────────────────────

/** Paid up. A card that has failed is given the time the card company takes to try it again. */
create function private.paid(status text) returns boolean language sql immutable set search_path = '' as $$
  select status in ('active', 'trialing', 'past_due')
$$;

create function private.is_creator() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'creator' and status = 'active')
$$;

/** The firm whose jobs the person asking may see. */
create function private.my_firm() returns uuid language sql stable security definer set search_path = '' as $$
  select firm_id from public.profiles where id = auth.uid() and role in ('creator', 'engineer') and status = 'active'
$$;

/** An engineer has a place: the firm is free, or is paid up for enough engineers to reach them, counting the owner first and then in the order they joined. */
create function private.has_place(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.role = 'creator' or f.free or exists (
      select 1 from public.memberships m
      where m.firm_id = f.id and private.paid(m.status)
        and m.seats >= (
          select n from (
            select q.id, row_number() over (order by (q.id = f.owner_id) desc nulls last, q.created_at, q.id) n
            from public.profiles q where q.firm_id = f.id and q.status = 'active'
          ) places where places.id = p.id
        )
    )
    from public.profiles p join public.firms f on f.id = p.firm_id
    where p.id = who and p.status = 'active' and p.role in ('creator', 'engineer')
  ), false)
$$;

/** May add to and change jobs. Without this an engineer can still read and print everything of theirs. */
create function private.may_work() returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_place(auth.uid())
$$;

create function private.my_email() returns text language sql stable security definer set search_path = '' as $$
  select lower(email) from public.profiles where id = auth.uid() and status = 'active'
$$;

/** A customer paid up, or let in free. */
create function private.may_look() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p left join public.memberships m on m.customer_id = p.id
    where p.id = auth.uid() and p.role = 'customer' and p.status = 'active' and (p.free or private.paid(coalesce(m.status, 'none')))
  )
$$;

-- ───────────────────────── somebody signs up ─────────────────────────

create function private.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  inv public.invites;
  who text;
  firm uuid;
  said jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  select * into inv from public.invites where email = lower(new.email) and used_at is null;
  -- nobody can sign themselves up as the creator, whatever the page they used sent
  who := coalesce(inv.role, case when said ->> 'role' = 'engineer' then 'engineer' else 'customer' end);
  firm := inv.firm_id;
  if who = 'engineer' and firm is null then
    insert into public.firms (name, free, company)
    values (left(coalesce(said ->> 'company', ''), 200), coalesce(inv.free, false), jsonb_build_object('name', left(coalesce(said ->> 'company', ''), 200)))
    returning id into firm;
  end if;
  insert into public.profiles (id, role, email, name, phone, free, firm_id, agreed_at)
  values (new.id, who, lower(new.email), left(coalesce(said ->> 'name', ''), 200), left(coalesce(said ->> 'phone', ''), 60),
    who = 'customer' and coalesce(inv.free, false), case when who = 'engineer' then firm end,
    case when said ->> 'agreed' = 'true' and new.email_confirmed_at is not null then now() end);
  if who = 'engineer' and inv.firm_id is null then
    update public.firms set owner_id = new.id where id = firm;
  end if;
  update public.invites set used_at = now() where id = inv.id;
  return new;
end $$;
create trigger new_user after insert on auth.users for each row execute function private.new_user();

/**
 * Somebody who signed up has joined once they have followed the link in their email. Anybody can type
 * anybody's address, so until then it says nothing about whose account it is. If they were asked to join
 * as well, they choose a password on the way in, and one that was set before by whoever it was is gone.
 */
create function private.confirmed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ->> 'agreed' = 'true' and new.invited_at is null then
    update public.profiles set agreed_at = coalesce(agreed_at, now()) where id = new.id;
  end if;
  return new;
end $$;
create trigger confirmed after update of email_confirmed_at on auth.users for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null) execute function private.confirmed();

/** A new email address counts once it has been confirmed, which is when it changes here. */
create function private.new_email() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end $$;
create trigger new_email after update of email on auth.users for each row when (old.email is distinct from new.email) execute function private.new_email();

/**
 * Make somebody the creator. It can only be run from the database's own page, by whoever owns it:
 *   select private.make_creator('name@example.com');
 */
create function private.make_creator(who text) returns text language plpgsql set search_path = '' as $$
declare
  p public.profiles;
  firm uuid;
begin
  select * into p from public.profiles where email = lower(trim(who));
  if p.id is null then return 'Nobody has signed up with that address yet. Sign up in the app first, then run this again.'; end if;
  firm := p.firm_id;
  if firm is null then
    insert into public.firms (name, owner_id, free) values (p.name, p.id, true) returning id into firm;
  end if;
  update public.firms set free = true, owner_id = p.id where id = firm;
  update public.profiles set role = 'creator', status = 'active', firm_id = firm where id = p.id;
  return p.email || ' is now the creator.';
end $$;
revoke all on function private.make_creator(text) from public, anon, authenticated, service_role;

-- ───────────────────────── jobs, copies and requests as they are written ─────────────────────────

create function private.job_saved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.firm_id := old.firm_id;
    new.id := old.id;
    new.rev := old.rev + 1;
  else
    new.rev := 1;
  end if;
  new.saved_by := auth.uid();
  new.saved_at := now();
  return new;
end $$;
create trigger job_saved before insert or update on public.jobs for each row execute function private.job_saved();

create function private.copy_saved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.shared_at := now();
  return new;
end $$;
create trigger copy_saved before insert or update on public.copies for each row execute function private.copy_saved();

/** A request says only what the customer typed: whose job it is about, and the fee, are looked up. */
create function private.request_new() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.copies;
begin
  select * into c from public.copies where id = new.copy_id and customer_email = private.my_email();
  if c.id is null then raise exception 'That build is not shared with you.'; end if;
  new.customer_id := auth.uid();
  new.firm_id := c.firm_id;
  new.job_id := c.job_id;
  new.job_name := c.name;
  new.fee_pence := (select request from public.prices);
  new.status := 'draft';
  new.paid_at := null;
  return new;
end $$;
create trigger request_new before insert on public.requests for each row execute function private.request_new();

/** The electrician's answer to a request. */
create function public.answer_request(request uuid, outcome text, words text default '', visit int default null, visited date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = request for update;
  if r.id is null or not (private.is_creator() or (r.firm_id = private.my_firm() and private.may_work())) then raise exception 'That request is not yours to answer.'; end if;
  if r.status not in ('sent', 'visit') then raise exception 'That request has been answered already, or has not been paid for.'; end if;
  if outcome not in ('visit', 'accepted', 'declined') then raise exception 'There is no such answer.'; end if;
  if outcome = 'accepted' and jsonb_array_length(r.files) = 0 and visited is null then raise exception 'It has no certificate, so an electrician has to check it first.'; end if;
  update public.requests
  set status = outcome, answer = coalesce(words, ''), visit_pence = coalesce(visit, visit_pence), visited_on = coalesce(visited, visited_on), answered_by = auth.uid(), answered_at = now()
  where id = request;
end $$;

/** What is waiting for a customer who has not paid yet: that there is something, and who it is from, but not what is in it. */
create function public.waiting() returns table (id uuid, name text, by_name text, shared_at timestamptz) language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.by_name, c.shared_at from public.copies c where c.customer_email = private.my_email() order by c.shared_at desc
$$;

/** For the people a firm has shared something with: whether they have joined, and whether they can see it yet. Nobody else can be looked up. */
create function public.my_customers() returns table (email text, name text, joined boolean, can_see boolean, free boolean) language sql stable security definer set search_path = '' as $$
  select distinct on (c.customer_email) c.customer_email, coalesce(p.name, ''), p.agreed_at is not null,
    coalesce(p.status = 'active' and (p.free or private.paid(coalesce(m.status, 'none'))), false), coalesce(p.free, false)
  from public.copies c
  left join public.profiles p on p.email = c.customer_email and p.role = 'customer'
  left join public.memberships m on m.customer_id = p.id
  where c.firm_id = private.my_firm()
$$;

/** Who sent a firm the requests it has: their name and how to reach them, to answer them or arrange a visit. */
create function public.asking() returns table (id uuid, name text, email text, phone text) language sql stable security definer set search_path = '' as $$
  select distinct p.id, p.name, p.email, p.phone from public.requests r join public.profiles p on p.id = r.customer_id
  where (r.status <> 'draft' and r.firm_id = private.my_firm()) or private.is_creator()
$$;

/** Where the person asking stands: all the app needs to know which screens to show. */
create function public.standing() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'role', p.role, 'email', p.email, 'name', p.name, 'phone', p.phone, 'status', p.status, 'agreed', p.agreed_at is not null,
    'free', case when p.role = 'customer' then p.free else p.role = 'creator' or coalesce(f.free, false) end,
    'may', case when p.role = 'customer' then private.may_look() else private.may_work() end,
    'firm', case when f.id is not null then jsonb_build_object('id', f.id, 'name', f.name, 'owner', f.owner_id = p.id, 'company', f.company) end,
    'membership', case when m.id is not null and (p.role = 'customer' or f.owner_id = p.id)
      then jsonb_build_object('status', m.status, 'seats', m.seats, 'monthly', m.monthly_pence, 'until', m.period_end, 'ending', m.ending) end
  )
  from public.profiles p
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on (p.role = 'customer' and m.customer_id = p.id) or (p.role <> 'customer' and m.firm_id = p.firm_id)
  where p.id = auth.uid()
$$;

create function public.agree() returns void language sql security definer set search_path = '' as $$
  update public.profiles set agreed_at = coalesce(agreed_at, now()) where id = auth.uid()
$$;

-- ───────────────────────── the rules ─────────────────────────

alter table public.firms enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.invites enable row level security;
alter table public.prices enable row level security;
alter table public.packages enable row level security;
alter table public.jobs enable row level security;
alter table public.copies enable row level security;
alter table public.requests enable row level security;
alter table public.settings enable row level security;

-- start from nothing, then give each only what it needs, down to the column
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function private.paid(text), private.is_creator(), private.my_firm(), private.has_place(uuid), private.may_work(), private.my_email(), private.may_look() to authenticated, service_role;

grant select on public.prices to anon, authenticated;
create policy "anyone can read the prices" on public.prices for select to anon, authenticated using (true);
grant update (engineer_first, engineer_extra, customer, request, trial_days) on public.prices to authenticated;
create policy "the creator sets the prices" on public.prices for update to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

grant select on public.profiles to authenticated;
grant update (name, phone) on public.profiles to authenticated;
create policy "see yourself, your firm, or everyone if you are the creator" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or firm_id = (select private.my_firm()) or (select private.is_creator()));
create policy "change your own name and number" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.firms to authenticated;
grant update (name, company) on public.firms to authenticated;
create policy "see your firm" on public.firms for select to authenticated using (id = (select private.my_firm()) or (select private.is_creator()));
create policy "the owner keeps its details" on public.firms for update to authenticated
  using ((id = (select private.my_firm()) and owner_id = (select auth.uid())) or (select private.is_creator()))
  with check ((id = (select private.my_firm()) and owner_id = (select auth.uid())) or (select private.is_creator()));

grant select on public.memberships to authenticated;
create policy "see what you pay" on public.memberships for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_creator())
    or exists (select 1 from public.firms f where f.id = memberships.firm_id and f.owner_id = (select auth.uid()) and f.id = (select private.my_firm())));

grant select on public.invites to authenticated;
create policy "see who has been asked" on public.invites for select to authenticated
  using ((select private.is_creator()) or (firm_id is not null and firm_id = (select private.my_firm())));

grant select on public.packages to authenticated;
create policy "see your own package" on public.packages for select to authenticated using (customer_email = (select private.my_email()) or (select private.is_creator()));

grant select on public.jobs to authenticated;
grant insert (firm_id, id, meta, data, updated, deleted_at), update (meta, data, updated, deleted_at) on public.jobs to authenticated;
create policy "see the firm's jobs" on public.jobs for select to authenticated using (firm_id = (select private.my_firm()) or (select private.is_creator()));
create policy "add a job" on public.jobs for insert to authenticated
  with check ((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()));
create policy "change a job" on public.jobs for update to authenticated
  using ((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
  with check ((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()));

grant select, delete on public.copies to authenticated;
grant insert (firm_id, job_id, customer_email, name, by_name, data), update (name, by_name, data) on public.copies to authenticated;
create policy "see a copy that is yours, or that you made" on public.copies for select to authenticated
  using ((customer_email = (select private.my_email()) and (select private.may_look())) or firm_id = (select private.my_firm()) or (select private.is_creator()));
create policy "share a job" on public.copies for insert to authenticated
  with check (((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
    and exists (select 1 from public.jobs j where j.firm_id = copies.firm_id and j.id = copies.job_id and j.deleted_at is null));
create policy "bring a copy up to date" on public.copies for update to authenticated
  using ((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()))
  with check ((firm_id = (select private.my_firm()) and (select private.may_work())) or (select private.is_creator()));
create policy "stop sharing" on public.copies for delete to authenticated using (firm_id = (select private.my_firm()) or (select private.is_creator()));

grant select, delete on public.requests to authenticated;
grant insert (copy_id, title, details, place, done_by, done_on), update (title, details, place, done_by, done_on, files) on public.requests to authenticated;
create policy "see your requests, or the ones sent to you" on public.requests for select to authenticated
  using (customer_id = (select auth.uid()) or (firm_id = (select private.my_firm()) and status <> 'draft') or (select private.is_creator()));
create policy "ask for something" on public.requests for insert to authenticated with check (customer_id = (select auth.uid()) and (select private.may_look()));
create policy "change it until it is sent" on public.requests for update to authenticated
  using (customer_id = (select auth.uid()) and status = 'draft') with check (customer_id = (select auth.uid()) and status = 'draft');
create policy "give up one not sent" on public.requests for delete to authenticated using (customer_id = (select auth.uid()) and status = 'draft');

grant select, insert, update on public.settings to authenticated;
create policy "your own settings" on public.settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ───────────────────────── pictures and certificates ─────────────────────────
--
--   jobs/<firm>/<picture>        photos on a firm's jobs
--   copies/<copy>/<picture>      the ones in a customer's copy
--   requests/<request>/<file>    certificates a customer sends in

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

/** Whether the person asking may read, or write, the file at this path. */
create function private.file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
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
      and ((r.customer_id = auth.uid() and (not writing or r.status = 'draft')) or (not writing and r.firm_id = private.my_firm() and r.status <> 'draft')));
  end if;
  return false;
end $$;
grant execute on function private.file_ok(text, boolean) to authenticated;

create policy "read files that are yours to read" on storage.objects for select to authenticated using (bucket_id = 'files' and private.file_ok(name, false));
create policy "add files" on storage.objects for insert to authenticated with check (bucket_id = 'files' and private.file_ok(name, true));
create policy "replace files" on storage.objects for update to authenticated using (bucket_id = 'files' and private.file_ok(name, true)) with check (bucket_id = 'files' and private.file_ok(name, true));
create policy "remove files" on storage.objects for delete to authenticated using (bucket_id = 'files' and private.file_ok(name, true));
