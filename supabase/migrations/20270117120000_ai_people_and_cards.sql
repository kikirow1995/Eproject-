-- Who can have the AI, what it can do for them, what it costs them and how that is paid; and the card that somebody pays with.
--
--   one by one      the creator switches the AI on and off for each person, in each of the two apps, and each thing that it can do for them
--   which Claude    each model, and each of how hard it can think, is open or locked: for everybody, and for anybody by name
--   what it costs   what Anthropic charge, with the creator's share and the card company's on top. It goes on a tab, and £10 is taken each time
--                   that £10 has been used. Whoever pays says how much can be used in a week. The creator, and whoever the creator pays for, have no tab
--   the card        one card pays for the membership, the AI and anything else. No more is known of it here than its last four numbers
--   pretend cards   what was paid for while the card company was only being tried is kept apart from what is paid with real money
--
-- It can be run twice. An app, or a server function, from before this goes on as it did.

-- ───────────────────────── which Claude ─────────────────────────

/** Which models are open, and how hard each can think: {"claude-opus-5-6": ["low", "medium"]}. One that is not there, or has nothing in it, is locked. */
create or replace function private.ai_grid_ok(x jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(x) = 'object' and length(x::text) < 3000 and not exists (
    select 1 from jsonb_each(x) m where m.key !~ '^[a-z0-9.-]{3,60}$' or jsonb_typeof(m.value) <> 'array'
      or not m.value <@ '["low", "medium", "high", "xhigh", "max"]'::jsonb)
$$;
/** The same out of what was said before this: a list of them, and the hardest that any of them could think. */
create or replace function private.ai_grid(models text[], effort text) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(m, (select jsonb_agg(e order by o) from unnest(array['low', 'medium', 'high', 'xhigh', 'max']) with ordinality x (e, o)
    where o <= array_position(array['low', 'medium', 'high', 'xhigh', 'max'], effort))), '{}') from unnest(models) m
$$;
/** The models that have anything open. */
create or replace function private.ai_opened(x jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(m.key order by m.key), '{}') from jsonb_each(x) m where jsonb_array_length(m.value) > 0
$$;
create or replace function private.ai_hardest(x jsonb) returns text language sql immutable set search_path = '' as $$
  select e from unnest(array['low', 'medium', 'high', 'xhigh', 'max']) with ordinality y (e, o) where exists (select 1 from jsonb_each(x) m where m.value ? e) order by o desc limit 1
$$;

alter table public.ai_settings
  /** The people who work in Certiphase, whom the creator pays for. */
  add column if not exists staff boolean not null default false,
  /** What is open to everybody that nothing else has been said of, in EProject and in Certiphase. */
  add column if not exists open jsonb,
  add column if not exists cp_open jsonb;
-- what the card company takes is worked out on its own from now on, so what goes on top is all the creator's. Done once: after that it is as the creator has it
update public.ai_settings set open = private.ai_grid(models, effort), cp_open = private.ai_grid(models, effort), fee = case when fee = 50 then 20 else fee end where open is null;
alter table public.ai_settings alter column open set not null, alter column cp_open set not null, alter column fee set default 20,
  alter column open set default private.ai_grid('{claude-opus-5-6,claude-sonnet-5-6,claude-haiku-5-5}', 'high'), alter column cp_open set default private.ai_grid('{claude-opus-5-6,claude-sonnet-5-6,claude-haiku-5-5}', 'high');
alter table public.ai_settings drop constraint if exists ai_open_ok;
alter table public.ai_settings add constraint ai_open_ok check (private.ai_grid_ok(open) and private.ai_grid_ok(cp_open));
grant update (staff, open, cp_open) on public.ai_settings to authenticated;

/** An app from before this says which models and how hard in the old way, and reads it in the old way: the two say the same. */
create or replace function private.ai_settings_same() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.open is distinct from old.open then
    if cardinality(private.ai_opened(new.open)) > 0 then
      new.models := private.ai_opened(new.open);
      new.effort := private.ai_hardest(new.open);
    end if;
  elsif (new.models, new.effort) is distinct from (old.models, old.effort) then
    new.open := private.ai_grid(new.models, new.effort);
  end if;
  return new;
end $$;
drop trigger if exists same_both_ways on public.ai_settings;
create trigger same_both_ways before update on public.ai_settings for each row execute function private.ai_settings_same();

-- ───────────────────────── one by one ─────────────────────────

/** What is said of somebody by name. Nothing here at all: they are as everybody like them is. */
create table if not exists public.ai_people (
  id uuid primary key references public.profiles (id) on delete cascade,
  /** Whether they have it, in EProject and in Certiphase. Nothing said: as everybody like them. */
  eproject boolean,
  certiphase boolean,
  /** What it does not do for them. What there is to switch off is the app's to say: see SKILLS in _shared/skills.ts. */
  off text[] not null default '{}',
  /** Which models, and how hard each can think, where that is not as it is for everybody. */
  open jsonb,
  cp_open jsonb,
  /** The creator pays for what they use, though others like them pay for their own. */
  free boolean not null default false,
  /** The most that they can use in a month, in US cents at what Anthropic charge, where the creator pays. Nothing said: as everybody. */
  month_cents int check (month_cents between 0 and 1000000),
  updated_at timestamptz not null default now(),
  constraint ai_off_ok check (cardinality(off) <= 40 and length(array_to_string(off, ',')) <= 1200 and array_to_string(off, ',') ~ '^[a-z_,]*$'),
  constraint ai_open_ok check ((open is null or private.ai_grid_ok(open)) and (cp_open is null or private.ai_grid_ok(cp_open)))
);
alter table public.ai_people enable row level security;
revoke all on public.ai_people from anon, authenticated;
grant all on public.ai_people to service_role;
grant select, insert, update, delete on public.ai_people to authenticated;
drop policy if exists "for the creator to say" on public.ai_people;
create policy "for the creator to say" on public.ai_people for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

/** In the creator's own company. */
create or replace function private.ai_ours(firm uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select firm is not null and exists (select 1 from public.profiles c where c.role = 'creator' and c.firm_id = firm)
$$;
/** How the switch is for somebody: as it was put for them, or else as it is for everybody like them. */
create or replace function private.ai_switch(person uuid, side text) returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p.role = 'creator' then true
    when side = 'certiphase' then coalesce(x.certiphase, s.staff)
    when p.role = 'customer' then coalesce(x.eproject, s.customers)
    when p.role = 'engineer' then coalesce(x.eproject, case when private.ai_ours(p.firm_id) then s.company else s.engineers end)
    -- for when they are let into EProject
    else coalesce(x.eproject, case when p.was_role = 'customer' then s.customers when p.was_firm is null or private.ai_ours(p.was_firm) then s.company else s.engineers end)
  end
  from public.profiles p cross join public.ai_settings s left join public.ai_people x on x.id = p.id where p.id = person
$$;
/** Whether they can have it there: it is switched on for them, and they are let in, and paid up. */
create or replace function private.ai_may(person uuid, side text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.ai_switch(p.id, side) and case
      when p.role = 'creator' then true
      when side = 'certiphase' then exists (select 1 from public.cp_staff c where c.id = p.id and c.active)
      when p.role = 'engineer' then private.has_place(p.id)
      when p.role = 'customer' then p.free or exists (select 1 from public.memberships m where m.customer_id = p.id and private.paid(m.status))
      else false end
    from public.profiles p where p.id = person and p.status = 'active'), false)
$$;

alter table public.ai_chats add column if not exists side text not null default 'eproject';
alter table public.ai_chats drop constraint if exists ai_chats_side;
alter table public.ai_chats add constraint ai_chats_side check (side in ('eproject', 'certiphase'));
/** Which tools the session has been given: what the creator switches off for somebody is taken out of one that is under way. */
alter table public.ai_chats add column if not exists tools text not null default '';
grant select (side) on public.ai_chats to authenticated;

-- ───────────────────────── the card ─────────────────────────

alter table public.memberships
  /** The card that pays: {"brand": "visa", "last4": "4242", "month": 4, "year": 2030}. Its number never comes near here. */
  add column if not exists card jsonb,
  /** What the other of the two had here: pretend cards, or real ones. */
  add column if not exists aside jsonb;

/** Whether the card company is being tried with pretend cards or takes real money, and how its messages are known to be from it: {"id", "secret"}, for each of the two. */
create table if not exists public.card_company (
  one boolean primary key default true check (one),
  live boolean,
  hook jsonb,
  test_hook jsonb,
  since timestamptz not null default now()
);
insert into public.card_company default values on conflict do nothing;
alter table public.card_company enable row level security;
revoke all on public.card_company from anon, authenticated;
grant all on public.card_company to service_role;

-- ───────────────────────── the tab ─────────────────────────

/** How each company, or customer, pays for what it uses of the AI. */
create table if not exists public.ai_tabs (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid unique references public.firms (id) on delete cascade,
  customer_id uuid unique references public.profiles (id) on delete cascade,
  /** When they said yes to £10 being taken from their card each time that £10 has been used, and who did. Nothing: they have not, or have stopped it. */
  agreed_at timestamptz,
  agreed_by uuid references public.profiles (id) on delete set null,
  /** The most that can be used in a week, from Monday to Sunday, in pence. Whoever pays says. */
  week_pence int not null default 1000 check (week_pence between 100 and 100000),
  constraint one_or_the_other check ((firm_id is null) <> (customer_id is null))
);
/** Every time that it was taken, or could not be. */
create table if not exists public.ai_payments (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid references public.firms (id) on delete cascade,
  customer_id uuid references public.profiles (id) on delete cascade,
  pence int not null check (pence > 0),
  /** trying: it has been asked for, and what came of it is not known yet. refused: the card would not pay. bank: their bank wants them to say that it is them. */
  status text not null default 'trying' check (status in ('trying', 'paid', 'refused', 'bank')),
  why text not null default '' check (length(why) <= 300),
  /** What the card company kept, in pence. */
  fee numeric(10, 2),
  /** What it goes by there, and the card that was asked. */
  stripe text unique,
  card text,
  live boolean not null default true,
  asked_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint one_or_the_other check ((firm_id is null) <> (customer_id is null))
);
create unique index if not exists ai_payments_one on public.ai_payments (coalesce(firm_id, customer_id)) where status = 'trying';
create index if not exists ai_payments_of on public.ai_payments (coalesce(firm_id, customer_id), asked_at desc);
create index if not exists ai_payments_fee on public.ai_payments (ended_at desc) where status = 'paid' and fee is not null;
create index if not exists ai_credit_at on public.ai_credit (at) where what = 'used';
alter table public.ai_tabs enable row level security;
alter table public.ai_payments enable row level security;
revoke all on public.ai_tabs, public.ai_payments from anon, authenticated;
grant all on public.ai_tabs, public.ai_payments to service_role;

/** Monday morning, here. */
create or replace function private.week_start(at timestamptz default now()) returns timestamptz language sql stable set search_path = '' as $$
  select date_trunc('week', at at time zone 'Europe/London') at time zone 'Europe/London'
$$;

/**
 * How much of each pound the card company keeps, going by the last fifty payments. While there have been fewer than ten, the others of the ten are taken to be for £10,
 * with 1.5 per cent and 20p kept: one small payment, as somebody stops, says little of what they keep as a rule.
 */
create or replace function private.ai_share() returns numeric language sql stable security definer set search_path = '' as $$
  select least(0.2, greatest(0, (coalesce(sum(x.fee), 0) + 35 * greatest(0, 10 - count(*))) / nullif(coalesce(sum(x.pence), 0) + 1000 * greatest(0, 10 - count(*)), 0)))
  from (select p.fee, p.pence from public.ai_payments p where p.status = 'paid' and p.fee is not null order by p.ended_at desc limit 50) x
$$;
/** What a US cent of Anthropic's is charged at, in pence: so that the creator's share is still there once the card company has had theirs. */
create or replace function private.ai_price() returns numeric language sql stable security definer set search_path = '' as $$
  select s.rate * (1 + s.fee / 100.0) / (1 - private.ai_share()) from public.ai_settings s
$$;

/** Whose tab it goes on, and whether they pay at all: the creator does not, nor whoever the creator pays for. What is used in Certiphase is always the creator's. */
drop function if exists private.ai_purse(uuid);
drop function if exists private.ai_purse(uuid, text);
create function private.ai_purse(person uuid, side text default 'eproject') returns table (firm uuid, customer uuid, pays boolean) language sql stable security definer set search_path = '' as $$
  select case when t.team then coalesce(c.firm_id, p.firm_id) when p.role <> 'customer' then p.firm_id end, case when not t.team and p.role = 'customer' then p.id end,
    not t.team and not private.ai_ours(p.firm_id) and not coalesce(x.free, false)
  from public.profiles p
  cross join lateral (select side = 'certiphase' or p.role = 'employee' team) t
  left join public.ai_people x on x.id = p.id
  left join lateral (select b.firm_id from public.profiles b where b.role = 'creator' order by b.status = 'active' desc, b.created_at limit 1) c on true
  where p.id = person
$$;

/** The last time that it was to be taken it could not be, and £10 or more is still owed. */
create or replace function private.ai_stuck(firm uuid, customer uuid) returns public.ai_payments language sql stable security definer set search_path = '' as $$
  select l.* from (select p.* from public.ai_payments p where coalesce(p.firm_id, p.customer_id) = coalesce(firm, customer) order by p.asked_at desc limit 1) l
  where l.status in ('refused', 'bank') and private.ai_left(firm, customer) <= -1000
$$;

/** What somebody can have: whether it is for them, which Claude, what it does for them, and the most that the next thing they ask for can come to. */
drop function if exists public.ai_allowed(uuid);
drop function if exists private.ai_allowed(uuid);
create or replace function private.ai_allowed(person uuid, side text default 'eproject') returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  s public.ai_settings;
  x public.ai_people;
  t public.ai_tabs;
  purse record;
  /** Below this, in US cents, there is no use in starting. */
  least_use constant int := 5;
  grid jsonb;
  owns boolean;
  on_card boolean := false;
  had numeric := 0;
  week numeric := 0;
  most numeric;
  price numeric;
  held int := 0;
  used int;
  free_room int;
  room int;
  why text;
begin
  if not private.ai_may(person, side) then return jsonb_build_object('may', false); end if;
  select * into p from public.profiles where id = person;
  select * into s from public.ai_settings;
  if p.role = 'creator' then
    -- the creator's own limit is the one set at Anthropic, and nothing is locked
    return jsonb_build_object('may', true, 'pays', false, 'owner', true, 'room', 2000, 'open', null, 'off', '[]'::jsonb, 'models', null, 'effort', 'max', 'fee', s.fee, 'rate', s.rate);
  end if;
  select * into x from public.ai_people where id = person;
  grid := case when side = 'certiphase' then coalesce(x.cp_open, s.cp_open) else coalesce(x.open, s.open) end;
  if cardinality(private.ai_opened(grid)) = 0 then return jsonb_build_object('may', false); end if;
  select * into purse from private.ai_purse(person, side);
  owns := purse.pays and (p.role = 'customer' or exists (select 1 from public.firms f where f.id = p.firm_id and f.owner_id = p.id));
  if not purse.pays then
    -- the creator pays, and says how much each of them can use in a month
    most := coalesce(x.month_cents, s.month_cents);
    select coalesce(sum(c.cents), 0) into used from public.ai_credit c where c.by_id = person and c.what = 'used' and c.at >= date_trunc('month', now());
    room := least(s.turn_cents, most - used);
    if room < least_use then why := 'month'; end if;
  else
    price := private.ai_price();
    had := private.ai_left(purse.firm, purse.customer);
    select * into t from public.ai_tabs y where y.firm_id = purse.firm or y.customer_id = purse.customer;
    most := coalesce(t.week_pence, 1000);
    select coalesce(-sum(c.pence), 0) into week from public.ai_credit c where (c.firm_id = purse.firm or c.customer_id = purse.customer) and c.what = 'used' and c.at >= private.week_start();
    -- what others of the same company have going on now may take all that it can
    select coalesce(sum(c.held_cents), 0) into held from public.ai_chats c join public.profiles q on q.id = c.owner_id
      where c.held_cents > 0 and c.side = 'eproject' and c.last_at > now() - interval '1 hour' and (q.firm_id = purse.firm or q.id = purse.customer)
      and not exists (select 1 from public.ai_people y where y.id = q.id and y.free);
    on_card := t.agreed_at is not null and exists (select 1 from public.memberships m where (m.firm_id = purse.firm or m.customer_id = purse.customer) and m.card is not null);
    free_room := least(s.turn_cents, floor((most - week) / price)::int);
    if free_room < least_use then why := 'week'; end if;
    if not on_card then
      -- with no card to take it from, only what has been put in can be used
      free_room := least(free_room, floor(had / price)::int);
      if floor(had / price) < least_use then why := 'credit'; end if;
    elsif (private.ai_stuck(purse.firm, purse.customer)).id is not null then
      free_room := 0;
      why := 'card';
    end if;
    room := free_room - held;
    if why is null and room < least_use then why := 'busy'; end if;
  end if;
  return jsonb_build_object('may', true, 'pays', purse.pays, 'owner', owns, 'pence', round(had, 2), 'room', greatest(room, 0), 'why', why,
    'open', grid, 'off', to_jsonb(coalesce(x.off, '{}')), 'models', to_jsonb(private.ai_opened(grid)), 'effort', private.ai_hardest(grid), 'fee', s.fee, 'rate', s.rate)
    || case when purse.pays then jsonb_build_object('week', round(week, 2), 'limit', most, 'card', on_card) else '{}' end;
end $$;
drop function if exists public.ai_allowed(uuid, text);
create function public.ai_allowed(person uuid, side text default 'eproject') returns jsonb language sql stable security definer set search_path = '' as $$ select private.ai_allowed(person, side) $$;

/** What somebody who pays can still use just now, in US cents at what Anthropic charge. Nothing: they do not pay. */
create or replace function public.ai_means(person uuid) returns int language sql stable security definer set search_path = '' as $$
  select case when (a.its ->> 'pays')::boolean then (a.its ->> 'room')::int end from (select private.ai_allowed(person) its) a
$$;

/** Put down what something has come to, as before: a chat in Certiphase is the creator's to pay for, whoever's it is. */
create or replace function public.ai_settle(chat uuid, its text, total int, now_is text) returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.ai_chats;
  purse record;
  more int;
  price numeric;
begin
  select * into c from public.ai_chats where id = chat for update;
  if c.id is null then return; end if;
  if c.session is distinct from its then return; end if;
  more := greatest(0, total - c.seen_cents);
  if more > 0 then
    select * into purse from private.ai_purse(c.owner_id, c.side);
    price := case when purse.pays then round(more * private.ai_price(), 4) else 0 end;
    insert into public.ai_credit (firm_id, customer_id, what, pence, by_id, chat_id, cents) values (purse.firm, purse.customer, 'used', -price, c.owner_id, c.id, more);
  end if;
  update public.ai_chats set seen_cents = greatest(seen_cents, total), cents = cents + more, pence = pence + coalesce(price, 0),
    status = coalesce(now_is, status), held_cents = case when now_is = 'idle' then 0 else held_cents end, last_at = now() where id = chat;
end $$;

-- ───────────────────────── taking it ─────────────────────────

/**
 * £10, for each £10 that is owed, is about to be taken from whoever pays for this person: what to ask the card company for, and what it goes by here. Nothing: there is
 * nothing to take, or it is being taken already, or the last time it was refused. `rest`: all that is owed, and not only whole tens. `press`: they have asked
 * for it themselves, so it is tried again after it was refused. One that was asked for and never heard of again is given back, to be asked for again under the same name.
 */
create or replace function public.ai_take(person uuid, is_real boolean, rest boolean default false, press boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  purse record;
  t public.ai_tabs;
  l public.ai_payments;
  owed numeric;
  amount int;
begin
  if (select c.live from public.card_company c) is distinct from is_real then perform public.card_mode(is_real); end if;
  select * into purse from private.ai_purse(person);
  if purse is null or not purse.pays then return null; end if;
  if press and not exists (select 1 from public.ai_tabs y where y.firm_id = purse.firm or y.customer_id = purse.customer) then
    insert into public.ai_tabs (firm_id, customer_id) values (purse.firm, purse.customer) on conflict do nothing;
  end if;
  -- one at a time
  select * into t from public.ai_tabs y where y.firm_id = purse.firm or y.customer_id = purse.customer for update;
  if t.id is null or (t.agreed_at is null and not press) then return null; end if;
  select * into l from public.ai_payments y where coalesce(y.firm_id, y.customer_id) = coalesce(purse.firm, purse.customer) order by y.status = 'trying' desc, y.asked_at desc limit 1;
  if l.status = 'trying' then
    if l.asked_at > now() - interval '90 seconds' then return null; end if;
    update public.ai_payments set asked_at = now() where id = l.id;
    return jsonb_build_object('id', l.id, 'pence', l.pence, 'firm', l.firm_id, 'customer', l.customer_id, 'again', true);
  end if;
  owed := -private.ai_left(purse.firm, purse.customer);
  if l.status in ('refused', 'bank') and owed >= l.pence and not press then return null; end if;
  amount := case when rest then ceil(owed) else floor(owed / 1000) * 1000 end;
  -- under £1 the card company would keep nearly all of it
  if amount < (case when rest then 100 else 1000 end) then return null; end if;
  insert into public.ai_payments (firm_id, customer_id, pence, live) values (purse.firm, purse.customer, amount, is_real) returning * into l;
  return jsonb_build_object('id', l.id, 'pence', l.pence, 'firm', l.firm_id, 'customer', l.customer_id);
end $$;
/** What whoever pays for this person owes for the AI, in whole pence. */
create or replace function public.ai_owed(person uuid) returns int language sql stable security definer set search_path = '' as $$
  select greatest(0, ceil(-private.ai_left(u.firm, u.customer)))::int from private.ai_purse(person) u where u.pays
$$;
/** What came of it. Told twice, it counts once; and one that has been paid stays paid. */
drop function if exists public.ai_taken(uuid, text, text, numeric, text);
create or replace function public.ai_taken(payment uuid, now_is text, its text, kept numeric default null, say text default '', asked text default null) returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.ai_payments;
begin
  select * into l from public.ai_payments where id = payment for update;
  if l.id is null then return; end if;
  if l.status = 'paid' then
    update public.ai_payments set fee = coalesce(fee, kept) where id = l.id;
    return;
  end if;
  update public.ai_payments set status = now_is, stripe = coalesce(its, stripe), fee = coalesce(kept, fee), why = left(coalesce(say, ''), 300), card = coalesce(asked, card), ended_at = now() where id = l.id;
  if now_is = 'paid' then
    insert into public.ai_credit (firm_id, customer_id, what, pence, stripe) values (l.firm_id, l.customer_id, 'bought', l.pence, its) on conflict (stripe) do nothing;
  end if;
end $$;
/** What somebody paid on the card company's own page, by what it goes by there. */
create or replace function public.ai_bought(firm uuid, customer uuid, pence int, its text, who uuid default null, kept numeric default null, is_real boolean default true) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ai_payments (firm_id, customer_id, pence, status, stripe, fee, live, ended_at) values (firm, customer, pence, 'paid', its, kept, is_real, now())
    on conflict (stripe) do update set fee = coalesce(public.ai_payments.fee, excluded.fee);
  insert into public.ai_credit (firm_id, customer_id, what, pence, by_id, stripe) values (firm, customer, 'bought', pence, who, its) on conflict (stripe) do nothing;
end $$;

/** They say yes to it being taken as it is used, or stop that. Only whoever pays can. */
create or replace function public.ai_agree(person uuid, yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  purse record;
begin
  if yes and not coalesce((private.ai_allowed(person) ->> 'owner')::boolean, false) then return false; end if;
  select * into purse from private.ai_purse(person);
  if not exists (select 1 from public.ai_tabs y where y.firm_id = purse.firm or y.customer_id = purse.customer) then
    insert into public.ai_tabs (firm_id, customer_id) values (purse.firm, purse.customer) on conflict do nothing;
  end if;
  update public.ai_tabs y set agreed_at = case when yes then coalesce(y.agreed_at, now()) end, agreed_by = case when yes then coalesce(y.agreed_by, person) end
    where y.firm_id = purse.firm or y.customer_id = purse.customer;
  return true;
end $$;
/** The most that can be used in a week. Only whoever pays can say. */
create or replace function public.set_ai_week(pence int) returns void language plpgsql security definer set search_path = '' as $$
declare
  purse record;
begin
  select * into purse from private.ai_purse(auth.uid());
  if purse is null or not purse.pays or not exists (select 1 from public.profiles p left join public.firms f on f.id = p.firm_id where p.id = auth.uid() and p.status = 'active' and (p.role = 'customer' or f.owner_id = p.id)) then
    raise exception 'Only whoever pays for it can say that.';
  end if;
  if pence is null or pence < 100 or pence > 100000 then raise exception 'Say between £1 and £1,000 a week.'; end if;
  insert into public.ai_tabs (firm_id, customer_id) select purse.firm, purse.customer where not exists (select 1 from public.ai_tabs y where y.firm_id = purse.firm or y.customer_id = purse.customer) on conflict do nothing;
  update public.ai_tabs y set week_pence = set_ai_week.pence where y.firm_id = purse.firm or y.customer_id = purse.customer;
end $$;

/**
 * Which it is that is paid with now: pretend cards, or real ones. When that changes, what each membership had with the one is put by and what it had with the other comes
 * back, so nothing is lost either way and nobody is let in by a pretend card once the cards are real. What was paid for the AI with a pretend one counts as given.
 */
create or replace function public.card_mode(is_real boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  was boolean;
begin
  select c.live into was from public.card_company c for update;
  if was is not distinct from is_real then return false; end if;
  if was is not null then
    update public.memberships m set
      aside = jsonb_build_object('stripe_customer', m.stripe_customer, 'stripe_subscription', m.stripe_subscription, 'status', m.status, 'seats', m.seats, 'monthly_pence', m.monthly_pence,
        'period_end', m.period_end, 'ending', m.ending, 'card', m.card),
      stripe_customer = m.aside ->> 'stripe_customer', stripe_subscription = m.aside ->> 'stripe_subscription', status = coalesce(m.aside ->> 'status', 'none'),
      seats = coalesce((m.aside ->> 'seats')::int, 1), monthly_pence = coalesce((m.aside ->> 'monthly_pence')::int, 0), period_end = (m.aside ->> 'period_end')::timestamptz,
      ending = coalesce((m.aside ->> 'ending')::boolean, false), card = nullif(m.aside -> 'card', 'null'), updated_at = now()
    where m.id is not null;
    update public.packages k set status = 'offered' where k.status = 'active' and not exists (
      select 1 from public.profiles p join public.memberships m on m.customer_id = p.id where lower(p.email) = k.customer_email and private.paid(m.status))
      and not exists (select 1 from public.packages o where o.customer_email = k.customer_email and o.status = 'offered');
    if is_real then
      update public.ai_credit c set what = 'given', said = 'Paid with a pretend card, while payments were being tried' where c.what = 'bought' and c.stripe in (select y.stripe from public.ai_payments y where not y.live);
      delete from public.ai_payments where not live;
    end if;
  end if;
  update public.card_company set live = is_real, since = now() where one;
  return was is not null;
end $$;

-- ───────────────────────── how much has been spent ─────────────────────────

/**
 * For whoever is asking: what they have spent on it, by the day for two weeks and by the week for twelve, and how they stand. In pence. Somebody who pays is told what they
 * were charged. The creator is told what it cost, with nothing on top: their own, and what those they pay for have used; and apart from that what others used and paid for
 * themselves. Whoever is paid for is told only how much of their month has gone.
 */
create or replace function public.ai_spending() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles;
  a jsonb;
  purse record;
  t public.ai_tabs;
  s public.ai_settings;
  stuck public.ai_payments;
  boss boolean;
  monday date := (private.week_start() at time zone 'Europe/London')::date;
  out jsonb;
begin
  select * into me from public.profiles where id = auth.uid() and status = 'active';
  if me.id is null then return null; end if;
  boss := me.role = 'creator';
  select * into s from public.ai_settings;
  a := private.ai_allowed(me.id);
  if not boss and not (a ->> 'may')::boolean then
    a := private.ai_allowed(me.id, 'certiphase');
    if not (a ->> 'may')::boolean then return null; end if;
  end if;
  if not boss and not (a ->> 'pays')::boolean then
    return jsonb_build_object('kind', 'ours', 'part', (select least(1, coalesce(sum(c.cents), 0)::numeric / greatest(1, coalesce((select x.month_cents from public.ai_people x where x.id = me.id), s.month_cents)))
      from public.ai_credit c where c.by_id = me.id and c.what = 'used' and c.at >= date_trunc('month', now())));
  end if;
  select * into purse from private.ai_purse(me.id);
  with used as (
    select (c.at at time zone 'Europe/London')::date d, c.by_id,
      case when boss then c.cents * s.rate else -c.pence end p,
      case when boss then c.pence < 0 else false end theirs, -c.pence charged
    from public.ai_credit c
    where c.what = 'used' and c.at >= private.week_start() - interval '78 days' and (boss or c.firm_id = purse.firm or c.customer_id = purse.customer)
  )
  select jsonb_build_object(
    'days', (select jsonb_agg(jsonb_build_object('d', x.d, 'p', round(coalesce(x.p, 0), 2), 'me', round(coalesce(x.me, 0), 2), 'others', round(coalesce(x.others, 0), 2), 'charged', round(coalesce(x.charged, 0), 2)) order by x.d) from (
      select g.d::date d, sum(u.p) filter (where not u.theirs) p, sum(u.p) filter (where not u.theirs and u.by_id = me.id) me, sum(u.p) filter (where u.theirs) others, sum(u.charged) filter (where u.theirs) charged
      from generate_series(monday - 7, monday + 6, interval '1 day') g (d) left join used u on u.d = g.d::date group by g.d) x),
    'weeks', (select jsonb_agg(jsonb_build_object('d', x.d, 'p', round(coalesce(x.p, 0), 2), 'me', round(coalesce(x.me, 0), 2), 'others', round(coalesce(x.others, 0), 2), 'charged', round(coalesce(x.charged, 0), 2)) order by x.d) from (
      select g.d::date d, sum(u.p) filter (where not u.theirs) p, sum(u.p) filter (where not u.theirs and u.by_id = me.id) me, sum(u.p) filter (where u.theirs) others, sum(u.charged) filter (where u.theirs) charged
      from generate_series(monday - 77, monday, interval '7 days') g (d) left join used u on u.d >= g.d::date and u.d < g.d::date + 7 group by g.d) x),
    -- who in the company it was, this week
    'who', (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'p', x.p) order by x.p desc), '[]') from (
      select coalesce(nullif(q.name, ''), q.email) name, round(sum(u.p), 2) p from used u join public.profiles q on q.id = u.by_id where u.d >= monday and not u.theirs group by q.id, q.name, q.email) x))
  into out;
  if boss then return out || jsonb_build_object('kind', 'creator', 'monday', monday); end if;
  select * into t from public.ai_tabs y where y.firm_id = purse.firm or y.customer_id = purse.customer;
  stuck := private.ai_stuck(purse.firm, purse.customer);
  return out || jsonb_build_object('kind', 'pays', 'monday', monday, 'owner', a -> 'owner', 'used', a -> 'week', 'limit', a -> 'limit', 'left', a -> 'pence', 'card_on', a -> 'card', 'why', a -> 'why',
    'agreed', t.agreed_at is not null)
    || case when (a ->> 'owner')::boolean then jsonb_build_object(
      'card', (select m.card from public.memberships m where m.firm_id = purse.firm or m.customer_id = purse.customer),
      'stuck', case when stuck.id is not null then jsonb_build_object('why', stuck.why, 'bank', stuck.status = 'bank', 'at', stuck.ended_at) end,
      'paid', (select coalesce(jsonb_agg(jsonb_build_object('at', x.ended_at, 'pence', x.pence) order by x.ended_at desc), '[]') from (
        select y.ended_at, y.pence from public.ai_payments y where y.status = 'paid' and coalesce(y.firm_id, y.customer_id) = coalesce(purse.firm, purse.customer) order by y.ended_at desc limit 24) x)) else '{}' end;
end $$;

/** For the creator, as before, with how each of them pays, what the card company kept, and how much was in Certiphase. */
create or replace function public.ai_money() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_creator() then jsonb_build_object(
    'month', (select coalesce(jsonb_agg(m order by m.cents desc), '[]') from (
      select p.id, p.name, coalesce(f.name, '') firm, p.role, sum(x.cents)::int cents, round(-sum(x.pence), 2) pence, count(*) filter (where x.board_id is not null)::int boards,
        coalesce(sum(x.cents) filter (where c.side = 'certiphase'), 0)::int certiphase
      from public.ai_credit x join public.profiles p on p.id = x.by_id left join public.firms f on f.id = p.firm_id left join public.ai_chats c on c.id = x.chat_id
      where x.what = 'used' and x.at >= date_trunc('month', now()) group by p.id, p.name, p.role, f.name) m),
    'purses', (select coalesce(jsonb_agg(q order by q.name), '[]') from (
      select u.firm, u.customer, coalesce(nullif(f.name, ''), nullif(c.name, ''), c.email, 'A company') name, round(private.ai_left(u.firm, u.customer), 2) pence,
        round((select coalesce(sum(x.pence), 0) from public.ai_credit x where (x.firm_id = u.firm or x.customer_id = u.customer) and x.what in ('paid', 'bought')), 2) paid,
        t.agreed_at is not null and m.card is not null card, coalesce(t.week_pence, 1000) week, (private.ai_stuck(u.firm, u.customer)).why stuck
      from (select x.firm_id firm, x.customer_id customer from public.ai_credit x union select y.firm_id, y.customer_id from public.ai_tabs y where y.agreed_at is not null) u
      left join public.firms f on f.id = u.firm left join public.profiles c on c.id = u.customer
      left join public.ai_tabs t on t.firm_id = u.firm or t.customer_id = u.customer left join public.memberships m on m.firm_id = u.firm or m.customer_id = u.customer
      where u.firm is null or not private.ai_ours(u.firm)) q where q.pence <> 0 or q.paid <> 0 or q.card or exists (
        select 1 from public.ai_credit x where (x.firm_id = q.firm or x.customer_id = q.customer) and x.what <> 'used')),
    'gone', (select coalesce(sum(x.cents), 0) from public.ai_credit x, public.ai_settings s where x.what = 'used' and x.at >= coalesce(s.put_in_at, '-infinity')),
    'share', round(private.ai_share(), 4),
    'taken', (select jsonb_build_object('pence', coalesce(sum(y.pence), 0), 'fee', round(coalesce(sum(y.fee), 0), 2), 'times', count(*)) from public.ai_payments y where y.status = 'paid' and y.ended_at >= date_trunc('month', now()))
  ) end
$$;

-- ───────────────────────── boards from a photo, on the same footing ─────────────────────────

create or replace function private.boards_left(person uuid) returns int language sql stable security definer set search_path = '' as $$
  select case
    when p.role = 'creator' then 1000000
    when p.role <> 'engineer' or not private.ai_may(p.id, 'eproject') or exists (select 1 from public.ai_people x where x.id = p.id and 'board' = any (x.off)) then null
    else greatest(0, r.most - (select count(*)::int from public.board_reads b
      where b.owner_id = p.id and b.made_at >= date_trunc('month', now()) and (b.status in ('reading', 'done') or b.cents > 0)))
  end
  from public.profiles p cross join public.board_reader r where p.id = person and p.status = 'active'
$$;
create or replace function public.begin_board_read(job text, cert text, about jsonb, pics int) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  left_now int := private.boards_left(auth.uid());
  its jsonb;
  mine boolean;
  made uuid;
begin
  if left_now is null then raise exception 'Reading a board from a photo has not been switched on for you.'; end if;
  if left_now = 0 then raise exception 'You have had as many boards read as you can this month.'; end if;
  its := private.ai_allowed(auth.uid());
  mine := coalesce((its ->> 'owner')::boolean, false);
  -- a board comes to more than a question does
  if its ->> 'why' is not null or ((its ->> 'pays')::boolean and (its ->> 'room')::int < 25) then
    raise exception '%', case coalesce(its ->> 'why', 'week')
      when 'month' then 'You have used the AI as much as you can this month.'
      when 'week' then case when mine then 'That is as much of the AI as you said could be used in a week. You can raise it on the Account page.' else 'Your company has used as much of the AI as it can this week. Whoever set its account up can raise that.' end
      when 'card' then case when mine then 'Your card was refused for what has been used of the AI. Put that right on the Account page, then try again.' else 'The AI is stopped until your company’s card has been put right.' end
      when 'busy' then 'Somebody else in your company is using what is left for this week. Try again in a minute.'
      else case when mine then 'There is no AI credit left. Add a card on the Account page, then try again.' else 'There is no AI credit left. Ask whoever set up your company’s account to add a card.' end end;
  end if;
  insert into public.board_reads (owner_id, job_id, cert_id, about, pics) values (auth.uid(), job, cert, about, pics) returning id into made;
  -- what was read is on the certificate by now, or was not wanted
  update public.board_reads b set found = null where b.owner_id = auth.uid() and b.taken_at < now() - interval '30 days' and b.found is not null;
  return made;
end $$;

-- ───────────────────────── who can do what to all of this ─────────────────────────

revoke all on function private.ai_grid_ok(jsonb), private.ai_grid(text[], text), private.ai_opened(jsonb), private.ai_hardest(jsonb), private.ai_settings_same(), private.ai_ours(uuid), private.ai_switch(uuid, text), private.ai_may(uuid, text),
  private.week_start(timestamptz), private.ai_share(), private.ai_price(), private.ai_purse(uuid, text), private.ai_stuck(uuid, uuid), private.ai_allowed(uuid, text), private.boards_left(uuid),
  public.ai_allowed(uuid, text), public.ai_means(uuid), public.ai_settle(uuid, text, int, text), public.ai_take(uuid, boolean, boolean, boolean), public.ai_owed(uuid), public.ai_taken(uuid, text, text, numeric, text, text),
  public.ai_bought(uuid, uuid, int, text, uuid, numeric, boolean), public.ai_agree(uuid, boolean), public.card_mode(boolean) from public, anon, authenticated;
grant execute on function public.ai_allowed(uuid, text), public.ai_means(uuid), public.ai_settle(uuid, text, int, text), public.ai_take(uuid, boolean, boolean, boolean), public.ai_owed(uuid), public.ai_taken(uuid, text, text, numeric, text, text),
  public.ai_bought(uuid, uuid, int, text, uuid, numeric, boolean), public.ai_agree(uuid, boolean), public.card_mode(boolean) to service_role;
-- what a list may hold is looked at with the rights of whoever is changing it
grant execute on function private.ai_grid_ok(jsonb), private.ai_grid(text[], text) to authenticated, service_role;
revoke all on function public.ai_spending(), public.set_ai_week(int), public.ai_money(), public.begin_board_read(text, text, jsonb, int) from public, anon;
grant execute on function public.ai_spending(), public.set_ai_week(int), public.ai_money(), public.begin_board_read(text, text, jsonb, int) to authenticated, service_role;

-- ───────────────────────── who has what ─────────────────────────

/** As before, with whether the AI is switched on for them in each of the two. */
drop function if exists public.access_list();
create function public.access_list() returns table (
  id uuid, name text, email text,
  /** What they are in EProject, or were or would be: an engineer in the creator's own company is `ours`. */
  kind text, ours boolean, company text,
  certiphase boolean, eproject boolean,
  /** Has been on the staff, now or before. */
  staff boolean,
  joined boolean, seen_at timestamptz,
  ai_eproject boolean, ai_certiphase boolean,
  /** Something else has been said of them by name: what it does for them, which Claude, or who pays. */
  ai_own boolean
) language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(nullif(s.name, ''), p.name), p.email,
    case when p.role = 'employee' then coalesce(p.was_role, 'engineer') else p.role end,
    case when p.role = 'employee' and p.was_role is null then true else coalesce(p.firm_id, p.was_firm) is not distinct from private.my_firm() end,
    coalesce(f.name, ''),
    p.status = 'active' and coalesce(s.active, false), p.status = 'active' and p.role <> 'employee',
    s.id is not null, p.agreed_at is not null, u.last_sign_in_at,
    private.ai_switch(p.id, 'eproject'), private.ai_switch(p.id, 'certiphase'),
    coalesce(cardinality(x.off) > 0 or x.open is not null or x.cp_open is not null or x.free or x.month_cents is not null, false)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.cp_staff s on s.id = p.id
  left join public.firms f on f.id = coalesce(p.firm_id, p.was_firm)
  left join public.ai_people x on x.id = p.id
  where private.is_creator() and p.role <> 'creator'
  order by lower(coalesce(nullif(s.name, ''), nullif(p.name, ''), p.email)), p.id
$$;
revoke all on function public.access_list() from public, anon, authenticated;
grant execute on function public.access_list() to authenticated, service_role;

/**
 * Where somebody stands, as before, with the card they pay by and whether the AI is there for them in each of the two. The app asks for this every so often, so that what the
 * creator gives them, or takes away, is so within moments: `mark` is different whenever anything about what the AI does for them is.
 */
create or replace function public.standing() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'role', p.role, 'email', p.email, 'name', p.name, 'phone', p.phone, 'status', p.status, 'agreed', p.agreed_at is not null,
    'free', case when p.role = 'customer' then p.free else p.role = 'creator' or coalesce(f.free, false) end,
    'may', case when p.role = 'customer' then private.may_look() else private.may_work() end,
    'team', private.cp_id() is not null,
    'ours', p.firm_id is not null and exists (select 1 from public.profiles c where c.role = 'creator' and c.firm_id = p.firm_id),
    'firm', case when f.id is not null then jsonb_build_object('id', f.id, 'name', f.name, 'owner', f.owner_id = p.id, 'company', f.company - 'logo', 'badge', md5(coalesce(f.company ->> 'logo', ''))) end,
    'membership', case when m.id is not null and (p.role = 'customer' or f.owner_id = p.id)
      then jsonb_build_object('status', m.status, 'seats', m.seats, 'monthly', m.monthly_pence, 'until', m.period_end, 'ending', m.ending, 'card', m.card) end,
    'ai', (select jsonb_build_object('eproject', private.ai_may(p.id, 'eproject'), 'certiphase', private.ai_may(p.id, 'certiphase'),
      'mark', md5(concat(s.open, s.cp_open, case when p.role = 'creator' then concat(s.fee, s.rate) end, x.off, x.open, x.cp_open, x.free))) from public.ai_settings s left join public.ai_people x on x.id = p.id)
  )
  from public.profiles p
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on (p.role = 'customer' and m.customer_id = p.id) or (p.role <> 'customer' and m.firm_id = p.firm_id)
  where p.id = auth.uid()
$$;

-- ───────────────────────── what kind of person ─────────────────────────

/**
 * An engineer who should have been a customer, or the other way about. As it was; what has been paid for the AI goes along with the credit for it. How it is paid does not: whoever
 * it was that said yes to that did so for a card that stays with what they were.
 */
create or replace function public.change_kind(who uuid, kind text) returns text language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  f public.firms;
begin
  select * into p from public.profiles where id = who for update;
  if p.id is null then return 'That person could not be found.'; end if;
  if p.role = kind then return null; end if;
  if p.role = 'creator' or kind not in ('engineer', 'customer') then return 'That cannot be changed.'; end if;
  if kind = 'engineer' then
    if exists (select 1 from public.memberships m where m.customer_id = p.id and private.paid(m.status)) then
      return 'They are paying as a customer. Choose Free for them first, which stops the payments, then change this.';
    end if;
    update public.packages set status = 'ended' where customer_email = p.email and status = 'offered';
    insert into public.firms (name, owner_id, free, company) values (p.name, p.id, p.free, jsonb_build_object('name', p.name)) returning * into f;
    update public.profiles set role = 'engineer', firm_id = f.id, free = false where id = p.id;
    update public.ai_credit set firm_id = f.id, customer_id = null where customer_id = p.id;
    update public.ai_payments set firm_id = f.id, customer_id = null where customer_id = p.id;
    delete from public.ai_tabs where customer_id = p.id;
    return null;
  end if;
  select * into f from public.firms where id = p.firm_id for update;
  if f.owner_id = p.id then
    if exists (select 1 from public.jobs j where j.firm_id = f.id and j.deleted_at is null) then return 'They have jobs saved in their account, which a customer cannot have.'; end if;
    if exists (select 1 from public.profiles x where x.firm_id = f.id and x.id <> p.id) then return 'There are other engineers in their company.'; end if;
    if exists (select 1 from public.requests r where r.firm_id = f.id) then return 'Customers have asked them for work, and that would be lost.'; end if;
    if exists (select 1 from public.copies c where c.firm_id = f.id) or exists (select 1 from public.papers x where x.firm_id = f.id) then
      return 'Customers have builds, quotes or invoices from them, which would be lost.';
    end if;
    if exists (select 1 from public.handed h where h.from_firm = f.id and h.status = 'waiting') then return 'They have sent a job to another engineer, who has not answered yet.'; end if;
    if exists (select 1 from public.shown s where s.from_firm = f.id) then return 'They have shared notes with another engineer, which would be lost.'; end if;
    if exists (select 1 from public.library l where l.firm_id = f.id) then return 'They have made things for the library, which would be lost. They can throw them away first.'; end if;
    if exists (select 1 from public.memberships m where m.firm_id = f.id and private.paid(m.status)) then
      return 'They are paying as an engineer. Choose Free for them first, which stops the payments, then change this.';
    end if;
    update public.profiles set role = 'customer', firm_id = null, free = f.free where id = p.id;
    update public.ai_credit set customer_id = p.id, firm_id = null where firm_id = f.id;
    update public.ai_payments set customer_id = p.id, firm_id = null where firm_id = f.id;
    delete from public.firms where id = f.id;
  else
    update public.profiles set role = 'customer', firm_id = null, free = false where id = p.id;
  end if;
  return null;
end $$;
