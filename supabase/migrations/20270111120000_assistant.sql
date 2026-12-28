-- The AI: Claude, in a chat inside the app. It answers questions, builds a property from photos and plans, and finds its way about a
-- job. The function "chat" talks to Anthropic for it; what it does to a job is done in the app of whoever is asking, as they would do
-- it themselves. Every use of it costs the creator money, so what each person has used, what they have paid towards it, and how much
-- they may use, is kept here.

-- ───────────────────────── what the creator says ─────────────────────────

create table public.ai_settings (
  one boolean primary key default true check (one),
  /** Who can use it, besides the creator: the engineers in the creator's own company, whom the creator pays for; engineers of other companies; and customers, who both use up credit of their own. */
  company boolean not null default true,
  engineers boolean not null default false,
  customers boolean not null default false,
  /** What goes on top of what Anthropic charges, in per cent. */
  fee int not null default 50 check (fee between 0 and 1000),
  /** What one US dollar costs, in pounds. Anthropic charges in dollars. */
  rate numeric(6, 4) not null default 0.80 check (rate between 0.1 and 10),
  /** What others can choose between, and the hardest they can have it think. */
  models text[] not null default '{claude-opus-5-6,claude-sonnet-5-6,claude-haiku-5-5}' check (cardinality(models) between 1 and 12),
  effort text not null default 'high' check (effort in ('low', 'medium', 'high', 'xhigh', 'max')),
  /** The most that one thing asked for can come to, and the most that one person can use in a month, in US cents at what Anthropic charges. */
  turn_cents int not null default 300 check (turn_cents between 10 and 10000),
  month_cents int not null default 5000 check (month_cents between 0 and 1000000),
  /** What was put in at Anthropic, in US cents, and when: so that it can be said about how much of it is left. */
  put_in_cents int check (put_in_cents between 0 and 100000000),
  put_in_at timestamptz
);
insert into public.ai_settings default values;
alter table public.ai_settings enable row level security;
revoke all on public.ai_settings from anon, authenticated;
grant all on public.ai_settings to service_role;
grant select, update (company, engineers, customers, fee, rate, models, effort, turn_cents, month_cents, put_in_cents, put_in_at) on public.ai_settings to authenticated;
create policy "for the creator to say" on public.ai_settings for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()));

-- ───────────────────────── chats ─────────────────────────

create table public.ai_chats (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default '' check (length(title) <= 160),
  /** The job it was last about, by the number and the name it has in the app. */
  job_id text check (job_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  job_name text not null default '' check (length(job_name) <= 300),
  model text not null,
  effort text not null,
  /** What it goes by at Anthropic. Nothing: the next thing said starts it there afresh, with what has been said so far. */
  session text,
  /** working: Claude is at it. asking: it is waiting for the app to do something. */
  status text not null default 'idle' check (status in ('idle', 'working', 'asking')),
  /** Which of their devices it is waiting for: only the one it was asked on does things to the job for it. */
  device text check (length(device) <= 80),
  /** What is going on now: what it goes by at Anthropic, since when, and whether they have asked it to stop. */
  turn_event text,
  turn_at timestamptz,
  stopped boolean not null default false,
  /** The most that what is going on now can come to, in US cents, kept back out of what is left until it is known what it did come to. */
  held_cents int not null default 0,
  /** What the session has come to so far, and the whole chat; and what was charged for it. */
  seen_cents int not null default 0,
  cents int not null default 0,
  pence numeric(14, 4) not null default 0,
  made_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index ai_chats_of on public.ai_chats (owner_id, last_at desc);
create index ai_chats_left on public.ai_chats (last_at) where session is not null;

create table public.ai_said (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.ai_chats (id) on delete cascade,
  at timestamptz not null default now(),
  /** you: whoever's chat it is. ai: Claude. did: something Claude had the app do. note: something about the chat itself. */
  who text not null check (who in ('you', 'ai', 'did', 'note')),
  words text not null default '' check (length(words) <= 200000),
  /** What was sent with it, each with a small picture of it; or which tool it was. */
  more jsonb not null default '{}' check (jsonb_typeof(more) = 'object' and length(more::text) <= 600000),
  /** What it goes by at Anthropic, so that it is put down once however often it is heard. */
  event text,
  unique (chat_id, event)
);
create index ai_said_in on public.ai_said (chat_id, id);

/** The pictures that were handed over to Anthropic for a chat, and whose they are. */
create table public.ai_files (
  id text primary key check (length(id) between 1 and 200),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  chat_id uuid references public.ai_chats (id) on delete set null,
  made_at timestamptz not null default now()
);
create index ai_files_in on public.ai_files (chat_id);
create index ai_files_of on public.ai_files (owner_id, made_at);

alter table public.ai_chats enable row level security;
alter table public.ai_said enable row level security;
alter table public.ai_files enable row level security;
revoke all on public.ai_chats, public.ai_said, public.ai_files from anon, authenticated;
grant all on public.ai_chats, public.ai_said, public.ai_files to service_role;
grant select (id, owner_id, title, job_id, job_name, model, effort, status, device, pence, made_at, last_at), update (title) on public.ai_chats to authenticated;
grant select on public.ai_said to authenticated;
-- a chat is between somebody and Claude: not even the creator reads another's
create policy "your own" on public.ai_chats for select to authenticated using (owner_id = (select auth.uid()));
create policy "call your own something else" on public.ai_chats for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "in your own" on public.ai_said for select to authenticated using (exists (select 1 from public.ai_chats c where c.id = chat_id and c.owner_id = (select auth.uid())));

-- ───────────────────────── money ─────────────────────────

/** Everything put towards the AI, and everything used. A company has one lot between all of its engineers, and a customer has their own. */
create table public.ai_credit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  firm_id uuid references public.firms (id) on delete cascade,
  customer_id uuid references public.profiles (id) on delete cascade,
  what text not null check (what in ('given', 'paid', 'bought', 'used')),
  /** In pence: more than nothing is put in, less is used. */
  pence numeric(14, 4) not null,
  /** Who put it in, or used it. */
  by_id uuid references public.profiles (id) on delete set null,
  said text not null default '' check (length(said) <= 300),
  /** What it was used for, and what Anthropic charges for that, in US cents. */
  chat_id uuid references public.ai_chats (id) on delete set null,
  board_id uuid unique references public.board_reads (id) on delete set null,
  cents int not null default 0,
  /** The card payment it came by. One payment counts once. */
  stripe text unique,
  constraint one_or_the_other check ((firm_id is null) <> (customer_id is null))
);
create index ai_credit_firm on public.ai_credit (firm_id) where firm_id is not null;
create index ai_credit_customer on public.ai_credit (customer_id) where customer_id is not null;
create index ai_credit_by on public.ai_credit (by_id, at) where what = 'used';
alter table public.ai_credit enable row level security;
revoke all on public.ai_credit from anon, authenticated;
grant all on public.ai_credit to service_role;
-- what Anthropic charged is for the creator to know
grant select (id, at, firm_id, customer_id, what, pence, by_id, said) on public.ai_credit to authenticated;
create policy "your own" on public.ai_credit for select to authenticated using (firm_id = (select private.my_firm()) or customer_id = (select auth.uid()) or (select private.is_creator()));

/** Whose credit somebody uses, and whether they pay at all: the creator, and those who work for the creator, do not. */
create function private.ai_purse(person uuid) returns table (firm uuid, customer uuid, pays boolean) language sql stable security definer set search_path = '' as $$
  select case when p.role <> 'customer' then p.firm_id end, case when p.role = 'customer' then p.id end,
    p.role = 'customer' or not exists (select 1 from public.profiles c where c.role = 'creator' and c.firm_id = p.firm_id)
  from public.profiles p where p.id = person
$$;
create function private.ai_left(firm uuid, customer uuid) returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(x.pence), 0) from public.ai_credit x where x.firm_id = firm or x.customer_id = customer
$$;
/** What a US cent of Anthropic's is charged at, in pence. */
create function private.ai_price() returns numeric language sql stable security definer set search_path = '' as $$
  select s.rate * (1 + s.fee / 100.0) from public.ai_settings s
$$;

/** What somebody can have: whether it is for them, what they have left, and the most that the next thing they ask for can come to. */
create function private.ai_allowed(person uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  s public.ai_settings;
  purse record;
  owns boolean;
  may boolean;
  had numeric := 0;
  used int;
  held int;
  room int;
begin
  select * into p from public.profiles where id = person and status = 'active';
  select * into s from public.ai_settings;
  if p.id is null then return jsonb_build_object('may', false); end if;
  if p.role = 'creator' then
    -- the creator's own limit is the one set at Anthropic
    return jsonb_build_object('may', true, 'pays', false, 'owner', true, 'room', 2000, 'models', null, 'effort', 'max', 'fee', s.fee, 'rate', s.rate);
  end if;
  select * into purse from private.ai_purse(person);
  if p.role = 'engineer' then
    may := private.has_place(p.id) and case when purse.pays then s.engineers else s.company end;
    owns := exists (select 1 from public.firms f where f.id = p.firm_id and f.owner_id = p.id);
  elsif p.role = 'customer' then
    may := s.customers and (p.free or exists (select 1 from public.memberships m where m.customer_id = p.id and private.paid(m.status)));
    owns := true;
  else
    may := false;
  end if;
  if not may then return jsonb_build_object('may', false); end if;
  select coalesce(sum(x.cents), 0) into used from public.ai_credit x where x.by_id = person and x.what = 'used' and x.at >= date_trunc('month', now());
  room := least(s.turn_cents, s.month_cents - used);
  if purse.pays then
    had := private.ai_left(purse.firm, purse.customer);
    -- what others of the same company have going on now may take all that it can
    select coalesce(sum(c.held_cents), 0) into held from public.ai_chats c join public.profiles q on q.id = c.owner_id
      where c.held_cents > 0 and c.last_at > now() - interval '1 hour' and (q.firm_id = purse.firm or q.id = purse.customer);
    room := least(room, floor(had / private.ai_price())::int - held);
  end if;
  return jsonb_build_object('may', true, 'pays', purse.pays, 'owner', owns, 'pence', round(had, 2), 'room', greatest(room, 0),
    'why', case when s.month_cents <= used then 'month' when purse.pays and room <= 0 then 'credit' end,
    'models', to_jsonb(s.models), 'effort', s.effort);
end $$;
create function public.ai_allowed(person uuid) returns jsonb language sql stable security definer set search_path = '' as $$ select private.ai_allowed(person) $$;

/** What somebody's credit runs to, in US cents at what Anthropic charges. Nothing: they do not pay. */
create function public.ai_means(person uuid) returns int language sql stable security definer set search_path = '' as $$
  select case when p.pays then greatest(0, floor(private.ai_left(p.firm, p.customer) / private.ai_price()))::int end from private.ai_purse(person) p
$$;

/** Put down what something has come to. `total`: all that the session has come to so far, so that being told twice costs once. */
create function public.ai_settle(chat uuid, its text, total int, now_is text) returns void language plpgsql security definer set search_path = '' as $$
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
    select * into purse from private.ai_purse(c.owner_id);
    price := case when purse.pays then round(more * private.ai_price(), 4) else 0 end;
    insert into public.ai_credit (firm_id, customer_id, what, pence, by_id, chat_id, cents) values (purse.firm, purse.customer, 'used', -price, c.owner_id, c.id, more);
  end if;
  update public.ai_chats set seen_cents = greatest(seen_cents, total), cents = cents + more, pence = pence + coalesce(price, 0),
    status = coalesce(now_is, status), held_cents = case when now_is = 'idle' then 0 else held_cents end, last_at = now() where id = chat;
end $$;

/** The same for a board that was read from a photo. */
create function public.ai_charge_board(read uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.board_reads;
  purse record;
begin
  select * into b from public.board_reads where id = read;
  if b.id is null or b.cents <= 0 then return; end if;
  select * into purse from private.ai_purse(b.owner_id);
  insert into public.ai_credit (firm_id, customer_id, what, pence, by_id, board_id, cents, said)
    values (purse.firm, purse.customer, 'used', case when purse.pays then -round(b.cents * private.ai_price(), 4) else 0 end, b.owner_id, b.id, b.cents, 'A board read from a photo')
    on conflict (board_id) do nothing;
end $$;
revoke all on function private.ai_purse(uuid), private.ai_left(uuid, uuid), private.ai_price(), private.ai_allowed(uuid), public.ai_allowed(uuid), public.ai_means(uuid), public.ai_settle(uuid, text, int, text), public.ai_charge_board(uuid) from public, anon, authenticated;
grant execute on function public.ai_allowed(uuid), public.ai_means(uuid), public.ai_settle(uuid, text, int, text), public.ai_charge_board(uuid) to service_role;

/** For the creator: put credit in for a company or a customer, or take some back. */
create function public.give_ai_credit(firm uuid, customer uuid, pence int, how text, note text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'That is for whoever runs the app.'; end if;
  if pence = 0 or abs(pence) > 1000000 then raise exception 'That is not an amount that can be put in.'; end if;
  insert into public.ai_credit (firm_id, customer_id, what, pence, by_id, said) values (firm, customer, case when how = 'paid' then 'paid' else 'given' end, pence, auth.uid(), left(coalesce(note, ''), 300));
end $$;

/** For the creator: what has been used this month and by whom, what each company and customer has left, and what has gone since credit was last put in at Anthropic. */
create function public.ai_money() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_creator() then jsonb_build_object(
    'month', (select coalesce(jsonb_agg(m order by m.cents desc), '[]') from (
      select p.name, coalesce(f.name, '') firm, p.role, sum(x.cents)::int cents, round(-sum(x.pence), 2) pence, count(*) filter (where x.board_id is not null)::int boards
      from public.ai_credit x join public.profiles p on p.id = x.by_id left join public.firms f on f.id = p.firm_id
      where x.what = 'used' and x.at >= date_trunc('month', now()) group by p.id, p.name, p.role, f.name) m),
    'purses', (select coalesce(jsonb_agg(q order by q.name), '[]') from (
      select x.firm_id firm, x.customer_id customer, coalesce(f.name, c.name) name, round(sum(x.pence), 2) pence, round(coalesce(sum(x.pence) filter (where x.what in ('paid', 'bought')), 0), 2) paid
      from public.ai_credit x left join public.firms f on f.id = x.firm_id left join public.profiles c on c.id = x.customer_id
      group by x.firm_id, x.customer_id, f.name, c.name having sum(x.pence) <> 0 or bool_or(x.what <> 'used')) q),
    'gone', (select coalesce(sum(x.cents), 0) from public.ai_credit x, public.ai_settings s where x.what = 'used' and x.at >= coalesce(s.put_in_at, '-infinity'))
  ) end
$$;
revoke all on function public.give_ai_credit(uuid, uuid, int, text, text), public.ai_money() from public, anon;
grant execute on function public.give_ai_credit(uuid, uuid, int, text, text), public.ai_money() to authenticated, service_role;

-- ───────────────────────── boards from a photo, on the same footing ─────────────────────────

/** Who can have one read is who can have the AI, said in one place. How many each of them can have in a month is still said on its own. */
create or replace function private.boards_left(person uuid) returns int language sql stable security definer set search_path = '' as $$
  select case
    when p.role = 'creator' then 1000000
    when p.role <> 'engineer' or not private.has_place(p.id) or not case when u.pays then s.engineers else s.company end then null
    else greatest(0, r.most - (select count(*)::int from public.board_reads b
      where b.owner_id = p.id and b.made_at >= date_trunc('month', now()) and (b.status in ('reading', 'done') or b.cents > 0)))
  end
  from public.profiles p cross join public.board_reader r cross join public.ai_settings s cross join lateral private.ai_purse(p.id) u where p.id = person and p.status = 'active'
$$;

/** The start of one, as before. An engineer who pays for the AI needs some credit left for it. */
create or replace function public.begin_board_read(job text, cert text, about jsonb, pics int) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  left_now int := private.boards_left(auth.uid());
  purse record;
  made uuid;
begin
  if left_now is null then raise exception 'Reading a board from a photo has not been switched on for you.'; end if;
  if left_now = 0 then raise exception 'You have had as many boards read as you can this month.'; end if;
  if private.ai_allowed(auth.uid()) ->> 'why' = 'month' then raise exception 'You have used the AI as much as you can this month.'; end if;
  select * into purse from private.ai_purse(auth.uid());
  if purse.pays and private.ai_left(purse.firm, purse.customer) < 25 then raise exception 'There is no AI credit left. Put some more in on the Account page, then try again.'; end if;
  insert into public.board_reads (owner_id, job_id, cert_id, about, pics) values (auth.uid(), job, cert, about, pics) returning id into made;
  -- what was read is on the certificate by now, or was not wanted
  update public.board_reads b set found = null where b.owner_id = auth.uid() and b.taken_at < now() - interval '30 days' and b.found is not null;
  return made;
end $$;

-- those that have been read already are part of what has been used
insert into public.ai_credit (at, firm_id, customer_id, what, pence, by_id, board_id, cents, said)
  select coalesce(b.ended_at, b.made_at), p.firm_id, null, 'used', 0, b.owner_id, b.id, b.cents, 'A board read from a photo'
  from public.board_reads b join public.profiles p on p.id = b.owner_id where b.cents > 0 and p.firm_id is not null;
