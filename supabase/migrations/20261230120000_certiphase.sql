-- The Certiphase section: the company's own jobs, calendar, timesheets, leave, bonuses and people.
--
-- It sits in the same app and the same sign-in as everything else, and nobody gets into it but:
--   the creator    sees and changes everything here
--   an employee    sees their own calendar, jobs, hours, leave, bonus and papers, and nobody else's
--
-- An employee is somebody the creator has added. They never pay, and see nothing of the rest of the app.
-- As in the rest of the app, every rule is kept here by the database, whatever a screen says or does.
-- Everything that belongs to the section starts with cp_.

-- ───────────────────────── a new kind of person ─────────────────────────

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('creator', 'engineer', 'customer', 'employee'));
alter table public.profiles drop constraint engineers_have_a_firm;
alter table public.profiles add constraint engineers_have_a_firm check (role in ('customer', 'employee') or firm_id is not null);
alter table public.invites drop constraint invites_role_check;
alter table public.invites add constraint invites_role_check check (role in ('engineer', 'customer', 'employee'));

-- ───────────────────────── tables ─────────────────────────

/** How the company likes things done. The numbers for jobs are given out from here. */
create table public.cp_settings (
  id uuid primary key default gen_random_uuid(),
  only_row boolean not null unique default true check (only_row),
  job_prefix text not null default 'CP-' check (job_prefix ~ '^[A-Za-z0-9 /_-]{0,12}$'),
  /** The year goes in the number: CP-26-0001. */
  job_year boolean not null default true,
  job_digits int not null default 4 check (job_digits between 1 and 8),
  job_next int not null default 1 check (job_next between 1 and 99999999),
  /** Start again at 1 every January. Only with the year in the number, or two jobs would be given the same one. */
  job_restart boolean not null default true,
  /** The year the last number was given out in. */
  job_counted int not null default extract(year from now())::int,
  /** Everything else that can be chosen: working hours, leave, lists to pick from. Read by the app. */
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.cp_settings default values;

/** Who works here. Everybody in the section can see this much of everybody else, to know who they are working with. */
create table public.cp_staff (
  id uuid primary key references public.profiles (id) on delete cascade,
  name text not null default '' check (length(name) <= 120),
  title text not null default '' check (length(title) <= 120),
  phone text not null default '' check (length(phone) <= 60),
  /** Which of the colours is theirs in the calendar. */
  colour int not null default 0 check (colour between 0 and 99),
  photo text check (length(photo) <= 300),
  /** Runs the company. Kept in step with their account: it cannot be set here. */
  boss boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** What only they and the creator can see of them. */
create table public.cp_people (
  id uuid primary key references public.cp_staff (id) on delete cascade,
  email text not null default '',
  started_on date,
  left_on date,
  /** The days they work, Monday being 1, and the hours they are expected. */
  days int[] not null default '{1,2,3,4,5}' check (days <@ array[1, 2, 3, 4, 5, 6, 7]),
  day_start time not null default '08:00',
  day_end time not null default '16:30',
  break_mins int not null default 30 check (break_mins between 0 and 240),
  leave_days numeric not null default 28 check (leave_days between 0 and 366),
  /** Days more or fewer in one leave year, such as some carried over: { "2027": 3 }. */
  leave_extra jsonb not null default '{}' check (jsonb_typeof(leave_extra) = 'object' and octet_length(leave_extra::text) < 2000),
  -- the rest is theirs to keep up to date
  address text not null default '' check (length(address) <= 500),
  postcode text not null default '' check (length(postcode) <= 20),
  kin_name text not null default '' check (length(kin_name) <= 120),
  kin_phone text not null default '' check (length(kin_phone) <= 60),
  kin_is text not null default '' check (length(kin_is) <= 60),
  sizes jsonb not null default '{}' check (jsonb_typeof(sizes) = 'object' and octet_length(sizes::text) < 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** What they are paid an hour, and what an hour of theirs costs. The creator's, unless they choose to show somebody their own. */
create table public.cp_pay (
  id uuid primary key references public.cp_staff (id) on delete cascade,
  hour_pence int not null default 0 check (hour_pence between 0 and 1000000),
  cost_pence int not null default 0 check (cost_pence between 0 and 1000000),
  shown boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cp_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  kind text not null default 'home' check (kind in ('home', 'business', 'landlord', 'builder', 'agent', 'other')),
  /** Who to ask for, when it is a company. */
  contact text not null default '' check (length(contact) <= 200),
  phone text not null default '' check (length(phone) <= 60),
  phone2 text not null default '' check (length(phone2) <= 60),
  email text not null default '' check (length(email) <= 254),
  address text not null default '' check (length(address) <= 500),
  postcode text not null default '' check (length(postcode) <= 20),
  notes text not null default '' check (length(notes) <= 5000),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cp_jobs (
  id uuid primary key default gen_random_uuid(),
  number text not null check (length(number) between 1 and 40),
  title text not null default '' check (length(title) <= 200),
  kind text not null default '' check (length(kind) <= 60),
  /**
   * new: to be booked in. booked. going: somebody has started. unfinished: somebody has been, and has to go back.
   * finished: done. closed: looked over by the creator and put away. cancelled.
   */
  status text not null default 'new' check (status in ('new', 'booked', 'going', 'unfinished', 'finished', 'closed', 'cancelled')),
  urgent boolean not null default false,
  client_id uuid references public.cp_clients (id) on delete restrict,
  -- where it is, when that is not the client's own address
  site text not null default '' check (length(site) <= 200),
  address text not null default '' check (length(address) <= 500),
  postcode text not null default '' check (length(postcode) <= 20),
  contact text not null default '' check (length(contact) <= 200),
  contact_phone text not null default '' check (length(contact_phone) <= 60),
  /** Parking, keys, the dog, where the board is. */
  access text not null default '' check (length(access) <= 2000),
  about text not null default '' check (length(about) <= 10000),
  due_on date,
  hours numeric check (hours between 0 and 100000),
  /** Who is on it. They see it, and what is put on it, from then on. Booking somebody in adds them. */
  staff uuid[] not null default '{}' check (cardinality(staff) <= 100),
  /** How many times somebody has had to go back. */
  returns int not null default 0,
  /** The job in the rest of the app that this one goes with. */
  eproject text check (length(eproject) <= 80),
  finished_at timestamptz,
  finished_by uuid references public.cp_staff (id) on delete set null,
  closed_at timestamptz,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index cp_jobs_number on public.cp_jobs (upper(number));
create index cp_jobs_staff on public.cp_jobs using gin (staff);
create index cp_jobs_client on public.cp_jobs (client_id);
create index cp_jobs_finished on public.cp_jobs (finished_at);

/** What a job is worth. Only the creator ever sees it. */
create table public.cp_money (
  id uuid primary key references public.cp_jobs (id) on delete cascade,
  quote_pence bigint check (quote_pence between 0 and 10000000000),
  invoice_number text not null default '' check (length(invoice_number) <= 60),
  invoice_pence bigint check (invoice_pence between 0 and 10000000000),
  invoiced_on date,
  paid_on date,
  po_number text not null default '' check (length(po_number) <= 60),
  notes text not null default '' check (length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** A list to tick off on a job. */
create table public.cp_tasks (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  text text not null check (length(text) between 1 and 500),
  sort numeric not null default 0,
  done_at timestamptz,
  done_by uuid references public.cp_staff (id) on delete set null,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_tasks_job on public.cp_tasks (job_id);

/** What is in the calendar: somebody on a job, or anything else with a time to it. */
create table public.cp_visits (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cp_jobs (id) on delete cascade,
  kind text not null default 'job' check (kind in ('job', 'quote', 'training', 'meeting', 'other', 'own')),
  title text not null default '' check (length(title) <= 200),
  starts timestamptz not null,
  ends timestamptz not null,
  all_day boolean not null default false,
  /** Whose calendars it is in. */
  staff uuid[] not null check (cardinality(staff) between 1 and 100),
  notes text not null default '' check (length(notes) <= 5000),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ends_after_it_starts check (ends > starts and ends - starts <= interval '92 days')
);
create index cp_visits_staff on public.cp_visits using gin (staff);
create index cp_visits_when on public.cp_visits (starts);
create index cp_visits_job on public.cp_visits (job_id);

/** Hours worked. One with no end to it is somebody at work now. */
create table public.cp_times (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  job_id uuid references public.cp_jobs (id) on delete set null,
  kind text not null default 'job' check (kind in ('job', 'travel', 'yard', 'training', 'other')),
  starts timestamptz not null,
  ends timestamptz,
  break_mins int not null default 0 check (break_mins between 0 and 600),
  /** How the job was left. */
  outcome text check (outcome in ('finished', 'unfinished')),
  note text not null default '' check (length(note) <= 2000),
  /** open: still theirs to change. sent: handed in. queried: sent back with a question. agreed: fixed. */
  state text not null default 'open' check (state in ('open', 'sent', 'queried', 'agreed')),
  query text not null default '' check (length(query) <= 1000),
  agreed_by uuid references public.cp_staff (id) on delete set null,
  agreed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint a_day_at_most check (ends is null or (ends > starts and ends - starts <= interval '24 hours'))
);
create unique index cp_times_one_running on public.cp_times (staff_id) where ends is null;
create index cp_times_staff on public.cp_times (staff_id, starts);
create index cp_times_job on public.cp_times (job_id);

create table public.cp_notes (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  text text not null check (length(text) between 1 and 10000),
  outcome text check (outcome in ('finished', 'unfinished')),
  /** For the creator only. */
  hidden boolean not null default false,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_notes_job on public.cp_notes (job_id);

/**
 * Photos and papers. On a job, everybody on the job sees it. With somebody's name on it (a payslip), only they do.
 * With neither, it is the company's, for everybody.
 */
create table public.cp_files (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cp_jobs (id) on delete cascade,
  staff_id uuid references public.cp_staff (id) on delete cascade,
  kind text not null default 'photo' check (kind in ('photo', 'before', 'during', 'after', 'signature', 'certificate', 'drawing', 'invoice', 'receipt', 'payslip', 'contract', 'policy', 'safety', 'training', 'sick', 'other')),
  path text not null check (length(path) <= 300),
  thumb text check (length(thumb) <= 300),
  name text not null default '' check (length(name) <= 300),
  type text not null default '' check (length(type) <= 120),
  size int not null default 0 check (size >= 0),
  caption text not null default '' check (length(caption) <= 1000),
  hidden boolean not null default false,
  /** Everybody it is for has to say that they have read it. */
  must_read boolean not null default false,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint one_place check (job_id is null or staff_id is null)
);
create index cp_files_job on public.cp_files (job_id);
create index cp_files_staff on public.cp_files (staff_id);
create index cp_files_path on public.cp_files (path);
create index cp_files_thumb on public.cp_files (thumb);

/** What a supplier has charged. The things on it can be for several jobs. */
create table public.cp_bills (
  id uuid primary key default gen_random_uuid(),
  supplier text not null default '' check (length(supplier) <= 200),
  number text not null default '' check (length(number) <= 100),
  dated date,
  net_pence bigint check (net_pence between -1000000000 and 1000000000),
  vat_pence bigint check (vat_pence between -1000000000 and 1000000000),
  state text not null default 'new' check (state in ('new', 'checked', 'paid')),
  /** Paid for there and then with the company's card, so there is nothing left to pay the supplier. */
  card boolean not null default false,
  note text not null default '' check (length(note) <= 2000),
  job_id uuid references public.cp_jobs (id) on delete set null,
  file_id uuid references public.cp_files (id) on delete set null,
  /** The rest of it, when it runs to more than one page. */
  pages uuid[] not null default '{}' check (cardinality(pages) <= 20),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_bills_job on public.cp_bills (job_id);

create table public.cp_materials (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  bill_id uuid references public.cp_bills (id) on delete set null,
  name text not null check (length(name) between 1 and 300),
  code text not null default '' check (length(code) <= 100),
  qty numeric not null default 1 check (qty between -100000 and 100000),
  unit text not null default '' check (length(unit) <= 20),
  /** For one, before VAT. */
  pence bigint check (pence between 0 and 1000000000),
  state text not null default 'used' check (state in ('needed', 'ordered', 'got', 'used', 'spare')),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_materials_job on public.cp_materials (job_id);
create index cp_materials_bill on public.cp_materials (bill_id);

create table public.cp_certs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  kind text not null default '' check (length(kind) <= 120),
  number text not null default '' check (length(number) <= 100),
  outcome text check (outcome in ('satisfactory', 'unsatisfactory')),
  issued_on date,
  next_on date,
  file_id uuid references public.cp_files (id) on delete set null,
  /** The certificate in the rest of the app that it came from. */
  eproject text check (length(eproject) <= 80),
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_certs_job on public.cp_certs (job_id);

/** Holidays, and days off sick. Only the person and the creator see why. */
create table public.cp_leave (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  kind text not null check (kind in ('holiday', 'sick', 'unpaid', 'family', 'compassionate', 'appointment', 'other')),
  from_on date not null,
  to_on date not null,
  /** From midday on the first day; until midday on the last. */
  from_half boolean not null default false,
  to_half boolean not null default false,
  /** How many working days it came to when it was agreed. */
  days numeric check (days between 0 and 366),
  note text not null default '' check (length(note) <= 2000),
  state text not null default 'asked' check (state in ('asked', 'agreed', 'declined', 'cancelled')),
  reply text not null default '' check (length(reply) <= 2000),
  decided_by uuid references public.cp_staff (id) on delete set null,
  decided_at timestamptz,
  file_id uuid references public.cp_files (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint back_after_going check (to_on >= from_on and to_on - from_on <= 366)
);
create index cp_leave_staff on public.cp_leave (staff_id, from_on);

/**
 * Something to aim for, and what it pays. The creator can change any of it at any time.
 * steps: [{ "at": 10, "pence": 5000, "name": "Bronze" }, …], lowest first.
 */
create table public.cp_bonuses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  metric text not null check (metric in ('jobs', 'hours', 'value', 'first_time', 'on_time', 'photos', 'certs', 'reviews', 'count')),
  period text not null default 'month' check (period in ('week', 'month', 'quarter', 'year')),
  /** Everybody for themselves, or all of them together. */
  who text not null default 'each' check (who in ('each', 'team')),
  /** Who can earn it. Nobody named is everybody. */
  staff uuid[] not null default '{}',
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 12 and octet_length(steps::text) < 4000),
  /** top: what the highest step reached pays. sum: every step reached pays. per: so much for each one past the first step. */
  pays text not null default 'top' check (pays in ('top', 'sum', 'per')),
  per_pence int not null default 0 check (per_pence between 0 and 10000000),
  /** How whoever earns it is given it, and anything there is to add: when, or what the voucher is for. */
  paid_by text not null default 'wages' check (paid_by in ('wages', 'bank', 'cash', 'voucher', 'other')),
  paid_how text not null default '' check (length(paid_how) <= 200),
  /** What is being counted, when the creator counts it by hand. */
  unit text not null default '' check (length(unit) <= 60),
  /** For a percentage: how many jobs before it means anything. */
  at_least int not null default 0 check (at_least between 0 and 10000),
  note text not null default '' check (length(note) <= 2000),
  icon text not null default '' check (length(icon) <= 30),
  active boolean not null default true,
  sort numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** Different steps for one person. */
create table public.cp_targets (
  id uuid primary key default gen_random_uuid(),
  bonus_id uuid not null references public.cp_bonuses (id) on delete cascade,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 12 and octet_length(steps::text) < 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bonus_id, staff_id)
);

/** What the creator has counted by hand, and anything put right. */
create table public.cp_counts (
  id uuid primary key default gen_random_uuid(),
  bonus_id uuid not null references public.cp_bonuses (id) on delete cascade,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  on_day date not null,
  value numeric not null check (value between -1000000 and 1000000),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** A bonus that has been given. What it was for is kept as it stood, however the bonus is changed afterwards. */
create table public.cp_awards (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  bonus_id uuid references public.cp_bonuses (id) on delete set null,
  title text not null check (length(title) between 1 and 200),
  note text not null default '' check (length(note) <= 1000),
  pence int not null check (pence between 0 and 100000000),
  paid_by text not null default 'wages' check (paid_by in ('wages', 'bank', 'cash', 'voucher', 'other')),
  paid_how text not null default '' check (length(paid_how) <= 200),
  from_on date,
  to_on date,
  paid_on date,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index cp_awards_once on public.cp_awards (bonus_id, staff_id, from_on) where bonus_id is not null;

/** What customers have said. */
create table public.cp_reviews (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.cp_jobs (id) on delete set null,
  staff uuid[] not null default '{}',
  stars int not null default 5 check (stars between 1 and 5),
  text text not null default '' check (length(text) <= 3000),
  who text not null default '' check (length(who) <= 200),
  place text not null default '' check (length(place) <= 60),
  on_day date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** The noticeboard. */
create table public.cp_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' check (length(title) <= 200),
  text text not null default '' check (length(text) <= 10000),
  /** Who it is for. Nobody named is everybody. */
  staff uuid[] not null default '{}',
  pinned boolean not null default false,
  must_read boolean not null default false,
  file_id uuid references public.cp_files (id) on delete set null,
  by_id uuid references public.cp_staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** Somebody has read a notice, or a paper that has to be read. */
create table public.cp_seen (
  id uuid primary key default gen_random_uuid(),
  what uuid not null,
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (what, staff_id)
);

/** Cards and qualifications, and when they run out. */
create table public.cp_quals (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  number text not null default '' check (length(number) <= 100),
  got_on date,
  until_on date,
  file_id uuid references public.cp_files (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** Vans, testers and tools: who has each, and what is due on it. */
create table public.cp_kit (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'tool' check (kind in ('van', 'tester', 'tool', 'ladder', 'key', 'other')),
  name text not null check (length(name) between 1 and 200),
  /** Its registration or serial number. */
  ident text not null default '' check (length(ident) <= 100),
  staff_id uuid references public.cp_staff (id) on delete set null,
  /** [{ "name": "MOT", "on": "2027-03-01" }] */
  dates jsonb not null default '[]' check (jsonb_typeof(dates) = 'array' and jsonb_array_length(dates) <= 12 and octet_length(dates::text) < 4000),
  note text not null default '' check (length(note) <= 2000),
  fault text not null default '' check (length(fault) <= 1000),
  fault_by uuid references public.cp_staff (id) on delete set null,
  fault_at timestamptz,
  retired boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/** Money somebody has spent for the company, and miles in their own car. */
create table public.cp_costs (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.cp_staff (id) on delete cascade,
  kind text not null check (kind in ('mileage', 'parking', 'fuel', 'materials', 'tools', 'food', 'stay', 'other')),
  on_day date not null,
  pence int not null default 0 check (pence between 0 and 100000000),
  miles numeric check (miles between 0 and 10000),
  job_id uuid references public.cp_jobs (id) on delete set null,
  note text not null default '' check (length(note) <= 1000),
  file_id uuid references public.cp_files (id) on delete set null,
  /** The rest of the receipt, when there is more than one picture of it. */
  pages uuid[] not null default '{}' check (cardinality(pages) <= 20),
  state text not null default 'asked' check (state in ('asked', 'agreed', 'declined', 'paid')),
  reply text not null default '' check (length(reply) <= 1000),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_costs_staff on public.cp_costs (staff_id, on_day);

/** What there is to tell somebody. Written only by the database, when something happens. */
create table public.cp_alerts (
  id uuid primary key default gen_random_uuid(),
  to_id uuid not null references public.cp_staff (id) on delete cascade,
  kind text not null,
  title text not null,
  text text not null default '',
  /** Where in the app it takes them. */
  page text not null default '',
  ref uuid,
  at timestamptz not null default now(),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_alerts_to on public.cp_alerts (to_id, at desc);

/** What has happened to a job, and who did it. Written only by the database. */
create table public.cp_log (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.cp_jobs (id) on delete cascade,
  by_id uuid references public.cp_staff (id) on delete set null,
  what text not null,
  detail text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cp_log_job on public.cp_log (job_id);

-- ───────────────────────── who is asking ─────────────────────────

/** The person asking, if they are let into the section, and nothing if not. */
create function private.cp_id() returns uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
  where p.id = auth.uid() and p.status = 'active'
    and (p.role = 'creator' or exists (select 1 from public.cp_staff s where s.id = p.id and s.active))
$$;

/** The jobs they are on. */
create function private.cp_mine() returns setof uuid language sql stable security definer set search_path = '' as $$
  select j.id from public.cp_jobs j where j.staff @> array[private.cp_id()]
$$;

/** May do as they like: the creator, the server, or the database itself carrying on from something already allowed. */
create function private.cp_free() returns boolean language sql stable set search_path = '' as $$
  select auth.uid() is null or pg_trigger_depth() > 1 or private.is_creator()
$$;

/** Where somebody stands, as before, and now whether the section is theirs to open. */
create or replace function public.standing() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'role', p.role, 'email', p.email, 'name', p.name, 'phone', p.phone, 'status', p.status, 'agreed', p.agreed_at is not null,
    'free', case when p.role = 'customer' then p.free else p.role = 'creator' or coalesce(f.free, false) end,
    'may', case when p.role = 'customer' then private.may_look() else private.may_work() end,
    'team', private.cp_id() is not null,
    'firm', case when f.id is not null then jsonb_build_object('id', f.id, 'name', f.name, 'owner', f.owner_id = p.id, 'company', f.company - 'logo', 'badge', md5(coalesce(f.company ->> 'logo', ''))) end,
    'membership', case when m.id is not null and (p.role = 'customer' or f.owner_id = p.id)
      then jsonb_build_object('status', m.status, 'seats', m.seats, 'monthly', m.monthly_pence, 'until', m.period_end, 'ending', m.ending) end
  )
  from public.profiles p
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on (p.role = 'customer' and m.customer_id = p.id) or (p.role <> 'customer' and m.firm_id = p.firm_id)
  where p.id = auth.uid()
$$;

/** The people a job can be sent to, as before, without the employees: they have no jobs of that kind to put it with. */
create or replace function public.contacts() returns table (email text, name text, company text, kind text, joined boolean, can_see boolean, free boolean, id uuid, ours boolean, phone text)
language sql stable security definer set search_path = '' as $$
  with me as (select private.my_firm() as firm, private.is_creator() as boss, private.my_email() as email),
  found as (
    select p.email, p.name, coalesce(f.name, '') as company, case when p.role = 'customer' then 'customer' else 'engineer' end as kind, p.role <> 'customer' and p.firm_id = me.firm as ours, 1 as rank
    from me, public.profiles p left join public.firms f on f.id = p.firm_id
    where p.status = 'active' and p.role <> 'employee' and (me.boss or p.firm_id = me.firm)
    union all
    select c.customer_email, c.to_name, '', 'customer', false, 2 from me, public.copies c where me.boss or c.firm_id = me.firm
    union all
    select x.customer_email, '', '', 'customer', false, 2 from me, public.papers x where me.boss or x.firm_id = me.firm
    union all
    select i.email, '', '', 'customer', false, 2 from me, public.invites i join public.profiles q on q.id = i.invited_by where i.role = 'customer' and q.firm_id = me.firm
    union all
    select p.email, '', '', 'customer', false, 2 from me, public.requests r join public.profiles p on p.id = r.customer_id where r.firm_id = me.firm and r.status <> 'draft'
    union all
    select h.to_email, h.to_name, '', 'engineer', false, 3 from me, public.handed h where h.from_firm = me.firm
    union all
    select h.by_email, h.by_name, h.by_firm, 'engineer', false, 3 from me, public.handed h where h.ready and h.to_email = me.email and me.firm is not null
    union all
    select j.client_email, j.client_name, '', 'customer', false, 4 from me, public.jobs j where j.firm_id = me.firm and j.deleted_at is null and j.client_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  one as (
    select f.email, min(f.rank) as rank, (array_agg(f.kind order by f.rank))[1] as kind, bool_or(f.ours) as ours,
      coalesce((array_agg(f.name order by f.rank) filter (where f.name <> ''))[1], '') as name,
      coalesce((array_agg(f.company order by f.rank) filter (where f.company <> ''))[1], '') as company
    from found f, me where f.email <> me.email group by f.email
  )
  select o.email, coalesce(nullif(p.name, ''), o.name), o.company, o.kind,
    case when o.rank <= 2 or me.boss then p.agreed_at is not null end,
    case when o.kind = 'customer' and (o.rank <= 2 or me.boss) then coalesce(p.free or private.paid(coalesce(m.status, 'none')), false) end,
    case when o.kind = 'customer' and (o.rank <= 2 or me.boss) then coalesce(p.free, false) when me.boss then coalesce(f.free, false) end,
    case when me.boss then p.id end, o.ours,
    case when me.boss or o.ours or exists (select 1 from public.requests r where r.customer_id = p.id and r.firm_id = me.firm and r.status <> 'draft') then coalesce(p.phone, '') else '' end
  from me, one o
  left join public.profiles p on p.email = o.email and (o.rank <= 2 or private.is_creator()) and (p.role = 'customer') = (o.kind = 'customer') and p.role <> 'employee'
  left join public.firms f on f.id = p.firm_id
  left join public.memberships m on m.customer_id = p.id
  where p.status is distinct from 'removed'
  order by o.email
$$;

-- ───────────────────────── somebody joins, or leaves ─────────────────────────

/** The creator and every employee has a place on the staff from the moment they have an account, and loses it with it. */
create function private.cp_person() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role in ('creator', 'employee') then
    insert into public.cp_staff as s (id, name, phone, title, colour, active)
    values (new.id, left(new.name, 120), new.phone, '', (select count(*) from public.cp_staff) % 12, new.status = 'active')
    on conflict (id) do update set active = new.status = 'active',
      name = coalesce(nullif(s.name, ''), excluded.name), phone = coalesce(nullif(s.phone, ''), excluded.phone);
  else
    -- anybody else is on it only if the creator has put them there
    update public.cp_staff set active = active and new.status = 'active' where id = new.id;
  end if;
  update public.cp_people set email = new.email where id = new.id and email <> new.email;
  return null;
end $$;
create trigger cp_person after insert or update of role, status, name, phone, email on public.profiles for each row execute function private.cp_person();

create function private.cp_staff_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = new.id;
  if tg_op = 'INSERT' then
    -- the server looks up whose company they are in before it asks for this
    if p.role = 'customer' or (p.role = 'engineer' and auth.uid() is not null and p.firm_id is distinct from private.my_firm()) then
      raise exception 'This person already has a separate account in the app, outside your company, so they cannot be added here.';
    end if;
    new.name := coalesce(nullif(new.name, ''), left(p.name, 120));
    new.phone := coalesce(nullif(new.phone, ''), p.phone);
  elsif not private.cp_free() then
    -- your own number and picture are yours to change, and the rest is the creator's
    new.name := old.name;
    new.title := old.title;
    new.colour := old.colour;
    new.active := old.active;
  end if;
  new.id := coalesce(old.id, new.id);
  new.boss := p.role = 'creator';
  if new.boss then new.active := p.status = 'active'; end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_staff for each row execute function private.cp_staff_before();

create function private.cp_staff_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- the creator was there from the start, and has the whole of the year's holiday
    insert into public.cp_people (id, email, started_on) select new.id, p.email, case when new.boss then null else current_date end from public.profiles p where p.id = new.id on conflict (id) do nothing;
    insert into public.cp_pay (id) values (new.id) on conflict (id) do nothing;
  elsif new.active is distinct from old.active then
    update public.cp_people set left_on = case when new.active then null else current_date end where id = new.id;
    -- nobody stays clocked on after they have gone
    if not new.active then delete from public.cp_times where staff_id = new.id and ends is null; end if;
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_staff for each row execute function private.cp_staff_after();

create function private.cp_people_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  kept public.cp_people;
begin
  if private.cp_free() then return new; end if;
  kept := old;
  kept.address := new.address;
  kept.postcode := new.postcode;
  kept.kin_name := new.kin_name;
  kept.kin_phone := new.kin_phone;
  kept.kin_is := new.kin_is;
  kept.sizes := new.sizes;
  return kept;
end $$;
create trigger b_guard before update on public.cp_people for each row execute function private.cp_people_before();

/**
 * Let an employee into the rest of the app as one of the creator's own engineers, to draw, test and certify, or
 * take that away again. It costs nothing: the creator's company never pays. They see every job the company has there.
 */
create function public.cp_access(who uuid, let_in boolean) returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  firm uuid := private.my_firm();
begin
  if not private.is_creator() then raise exception 'Only the creator can do that.'; end if;
  select * into p from public.profiles where id = who for update;
  if p.id is null or not exists (select 1 from public.cp_staff s where s.id = who) then raise exception 'That person could not be found.'; end if;
  if let_in and p.role = 'employee' then
    update public.profiles set role = 'engineer', firm_id = firm where id = who;
  elsif not let_in and p.role = 'engineer' and p.firm_id = firm then
    update public.profiles set role = 'employee', firm_id = null where id = who;
  end if;
end $$;

/** Which of the staff can also use the rest of the app, and which have finished joining. */
create function public.cp_accounts() returns table (id uuid, email text, engineer boolean, joined boolean, open boolean, seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.email, p.role <> 'employee', p.agreed_at is not null, p.status = 'active', u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.id
  where private.is_creator() and (exists (select 1 from public.cp_staff s where s.id = p.id) or (p.role = 'engineer' and p.firm_id = private.my_firm()))
$$;

-- ───────────────────────── as things are written ─────────────────────────

create function private.cp_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- written with no signal and sent later: it says when it was written, but never a time still to come
    new.created_at := least(coalesce(new.created_at, now()), now());
  else
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

/** Who made it is whoever did, not whoever they say. The creator can put somebody else's name to a thing. */
create function private.cp_by() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.by_id is null or not private.is_creator() then new.by_id := auth.uid(); end if;
  elsif not private.is_creator() then
    new.by_id := old.by_id;
  end if;
  return new;
end $$;

/** The next job number. Two people asking at once are given one each. */
create function private.cp_number() returns text language plpgsql security definer set search_path = '' as $$
declare
  s public.cp_settings;
  this_year int := extract(year from now() at time zone 'Europe/London')::int;
  n int;
  made text;
begin
  select * into s from public.cp_settings for update;
  n := case when s.job_year and s.job_restart and s.job_counted <> this_year then 1 else s.job_next end;
  loop
    made := s.job_prefix || case when s.job_year then to_char(this_year % 100, 'FM00') || '-' else '' end || lpad(n::text, greatest(s.job_digits, length(n::text)), '0');
    exit when not exists (select 1 from public.cp_jobs j where upper(j.number) = upper(made));
    n := n + 1;
  end loop;
  update public.cp_settings set job_next = n + 1, job_counted = this_year where id = s.id;
  return made;
end $$;

create function private.cp_settings_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- a number chosen by hand is carried on from, whatever year it is
  if new.job_next is distinct from old.job_next and pg_trigger_depth() = 1 and auth.uid() is not null then
    new.job_counted := extract(year from now() at time zone 'Europe/London')::int;
  end if;
  return new;
end $$;
create trigger b_guard before update on public.cp_settings for each row execute function private.cp_settings_before();

create function private.cp_job_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  said timestamptz := new.finished_at;
  kept public.cp_jobs;
begin
  if tg_op = 'INSERT' then
    new.number := btrim(coalesce(new.number, ''));
    if new.number = '' then new.number := private.cp_number(); end if;
    new.returns := 0;
  else
    if not private.cp_free() then
      -- somebody on the job can say how it stands, and nothing else about it
      if new.status is distinct from old.status and (old.status in ('closed', 'cancelled') or new.status not in ('going', 'unfinished', 'finished')) then
        raise exception 'Only the creator can change that.';
      end if;
      kept := old;
      kept.status := new.status;
      kept.updated_at := new.updated_at;
      new := kept;
    end if;
    new.number := coalesce(nullif(btrim(new.number), ''), old.number);
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status in ('finished', 'closed') then
      if tg_op = 'INSERT' or old.finished_at is null then
        new.finished_at := least(coalesce(said, now()), now());
        new.finished_by := coalesce(new.finished_by, auth.uid());
      else
        new.finished_at := old.finished_at;
        new.finished_by := old.finished_by;
      end if;
    else
      new.finished_at := null;
      new.finished_by := null;
    end if;
    new.closed_at := case when new.status = 'closed' then now() end;
    if tg_op = 'UPDATE' and new.status = 'unfinished' then
      new.returns := new.returns + 1;
    elsif tg_op = 'UPDATE' and old.status = 'unfinished' and new.status = 'finished' and new.returns > 0
      and exists (select 1 from public.cp_log l where l.job_id = new.id and l.what = 'status' and l.detail = 'unfinished' and l.created_at > now() - interval '2 hours') then
      -- said to be unfinished by mistake, and put right: nobody had to go back
      new.returns := new.returns - 1;
    end if;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_jobs for each row execute function private.cp_job_before();

create function private.cp_task_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and not private.cp_free() then
    if old.by_id is distinct from auth.uid() then new.text := old.text; end if;
    new.job_id := old.job_id;
    new.sort := old.sort;
  end if;
  if new.done_at is null then
    new.done_by := null;
  elsif tg_op = 'INSERT' or old.done_at is null then
    new.done_at := least(new.done_at, now());
    new.done_by := coalesce(auth.uid(), new.done_by);
  else
    new.done_by := old.done_by;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_tasks for each row execute function private.cp_task_before();

create function private.cp_visit_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    -- what somebody puts in their own calendar is in nobody else's
    new.staff := array[auth.uid()];
    if tg_op = 'UPDATE' then new.job_id := old.job_id; end if;
    new.kind := case when new.job_id is null then 'own' else 'job' end;
  end if;
  if new.job_id is not null and new.kind not in ('job', 'quote') then new.kind := 'job'; end if;
  new.staff := array(select distinct x from unnest(new.staff) x);
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_visits for each row execute function private.cp_visit_before();

create function private.cp_time_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    if new.starts > now() + interval '10 minutes' then raise exception 'The start time cannot be in the future.'; end if;
    if tg_op = 'INSERT' then
      new.state := case when new.state = 'sent' then 'sent' else 'open' end;
      new.query := '';
      new.agreed_by := null;
      new.agreed_at := null;
    else
      if new.state = 'agreed' then new.state := old.state; end if;
      new.staff_id := old.staff_id;
      new.query := case when new.state = 'sent' then '' else old.query end;
      new.agreed_by := old.agreed_by;
      new.agreed_at := old.agreed_at;
    end if;
  end if;
  if new.state = 'agreed' then
    if tg_op = 'INSERT' or old.state <> 'agreed' then
      if new.ends is null then raise exception 'This employee is still clocked in, so the entry cannot be approved yet.'; end if;
      new.agreed_by := auth.uid();
      new.agreed_at := now();
      new.query := '';
    end if;
  else
    new.agreed_by := null;
    new.agreed_at := null;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_times for each row execute function private.cp_time_before();

create function private.cp_note_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    new.hidden := false;
    if tg_op = 'UPDATE' then new.job_id := old.job_id; end if;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_notes for each row execute function private.cp_note_before();

create function private.cp_file_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    new.hidden := false;
    new.must_read := false;
    if tg_op = 'UPDATE' then
      new.job_id := old.job_id;
      new.staff_id := old.staff_id;
      new.path := old.path;
      new.thumb := old.thumb;
    end if;
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_files for each row execute function private.cp_file_before();

create function private.cp_bill_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then new.state := case when tg_op = 'INSERT' then 'new' else old.state end; end if;
  -- what the company's card has paid for is not waiting to be paid
  if new.card and new.state = 'checked' then new.state := 'paid'; end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_bills for each row execute function private.cp_bill_before();

create function private.cp_leave_before() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  kept public.cp_leave;
begin
  if private.cp_free() then
    if new.state in ('agreed', 'declined') and (tg_op = 'INSERT' or old.state is distinct from new.state) and auth.uid() is not null then
      new.decided_by := auth.uid();
      new.decided_at := now();
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- being ill is something you say, not something you ask for
    new.state := case when new.kind = 'sick' then 'agreed' else 'asked' end;
    new.days := null;
    new.reply := '';
    new.decided_by := null;
    new.decided_at := null;
    return new;
  end if;
  kept := old;
  kept.updated_at := new.updated_at;
  kept.note := new.note;
  kept.file_id := new.file_id;
  if old.kind = 'sick' then
    kept.to_on := new.to_on;
    kept.to_half := new.to_half;
    if new.state = 'cancelled' then kept.state := 'cancelled'; end if;
  elsif old.state = 'asked' then
    kept.kind := case when new.kind = 'sick' then old.kind else new.kind end;
    kept.from_on := new.from_on;
    kept.to_on := new.to_on;
    kept.from_half := new.from_half;
    kept.to_half := new.to_half;
    if new.state = 'cancelled' then kept.state := 'cancelled'; end if;
  elsif new.state = 'cancelled' and old.state = 'agreed' then
    if old.from_on <= current_date then raise exception 'This leave has already started. Ask your manager to change it.'; end if;
    kept.state := 'cancelled';
  end if;
  return kept;
end $$;
create trigger b_guard before insert or update on public.cp_leave for each row execute function private.cp_leave_before();

create function private.cp_cost_before() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.cp_free() then
    new.state := 'asked';
    new.reply := '';
    new.decided_at := null;
    if tg_op = 'UPDATE' then new.staff_id := old.staff_id; end if;
  elsif tg_op = 'UPDATE' and new.state is distinct from old.state and new.state in ('agreed', 'declined') then
    new.decided_at := now();
  end if;
  return new;
end $$;
create trigger b_guard before insert or update on public.cp_costs for each row execute function private.cp_cost_before();

/** Say that something is wrong with a van or a tester. Nothing said is that it has been put right. */
create function public.cp_fault(kit uuid, words text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.cp_id() is null then raise exception 'You do not have access to Certiphase.'; end if;
  update public.cp_kit set fault = left(btrim(coalesce(words, '')), 1000), fault_by = case when btrim(coalesce(words, '')) = '' then null else auth.uid() end,
    fault_at = case when btrim(coalesce(words, '')) = '' then null else now() end
  where id = kit and not retired;
  if not found then raise exception 'That could not be found.'; end if;
end $$;

-- ───────────────────────── telling people ─────────────────────────

create function private.cp_first(who uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(split_part(btrim(s.name), ' ', 1), '') from public.cp_staff s where s.id = who), 'An employee')
$$;
create function private.cp_job_called(which uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select btrim(j.number || ' ' || j.title) from public.cp_jobs j where j.id = which), 'a job')
$$;
create function private.cp_when(at timestamptz, all_day boolean default false) returns text language sql stable set search_path = '' as $$
  select to_char(at at time zone 'Europe/London', case when all_day then 'Dy FMDD Mon' else 'Dy FMDD Mon, HH24:MI' end)
$$;
create function private.cp_days(from_on date, to_on date) returns text language sql stable set search_path = '' as $$
  select case when from_on = to_on then to_char(from_on, 'Dy FMDD Mon') else to_char(from_on, 'Dy FMDD Mon') || ' to ' || to_char(to_on, 'Dy FMDD Mon') end
$$;
create function private.cp_pounds(pence bigint) returns text language sql immutable set search_path = '' as $$
  select '£' || to_char(coalesce(pence, 0) / 100.0, 'FM999,999,990.00')
$$;

/** Tell somebody something. Nobody is told what they did themselves, and a thing changed five times in a row is told once, as it ended up. */
create function private.cp_tell(who uuid, what text, head text, words text, goes text, about uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if who is null or who = auth.uid() then return; end if;
  update public.cp_alerts set title = left(head, 200), text = left(words, 500), at = now(), read_at = null
  where to_id = who and kind = what and ref is not distinct from about and at > now() - interval '20 minutes';
  if found then return; end if;
  delete from public.cp_alerts where to_id = who and at < now() - interval '90 days';
  insert into public.cp_alerts (to_id, kind, title, text, page, ref) values (who, what, left(head, 200), left(words, 500), goes, about);
end $$;
create function private.cp_tell_boss(what text, head text, words text, goes text, about uuid) returns void language sql security definer set search_path = '' as $$
  select private.cp_tell(s.id, what, head, words, goes, about) from public.cp_staff s where s.boss and s.active
$$;

create function private.cp_note_down(job uuid, did text, words text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.cp_jobs j where j.id = job) then return; end if;
  if did = 'moved' then
    -- dragged about until it was right: only where it ended up matters
    update public.cp_log set detail = words where id = (
      select l.id from public.cp_log l where l.job_id = job and l.what in ('moved', 'booked') and l.by_id is not distinct from auth.uid() and l.created_at > now() - interval '10 minutes'
      order by l.created_at desc limit 1);
    if found then return; end if;
  end if;
  insert into public.cp_log (job_id, by_id, what, detail) values (job, auth.uid(), did, left(words, 500));
end $$;

create function private.cp_job_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  was uuid[] := '{}';
  one uuid;
  said text;
begin
  if tg_op = 'INSERT' then
    perform private.cp_note_down(new.id, 'made', '');
  else
    was := old.staff;
    if new.status is distinct from old.status then
      perform private.cp_note_down(new.id, 'status', new.status);
      if auth.uid() is not null and not private.is_creator() then
        -- what they said as they did it goes in with it, rather than in a message of its own
        if new.status in ('finished', 'unfinished') then
          select n.text into said from public.cp_notes n where n.job_id = new.id and n.by_id = auth.uid() and n.outcome = new.status and exists (
            select 1 from public.cp_alerts a where a.kind = 'note' and a.ref = n.job_id and a.read_at is null and a.text = left(n.text, 500) and a.at > now() - interval '5 minutes') order by n.created_at desc limit 1;
          delete from public.cp_alerts a where a.kind = 'note' and a.ref = new.id and a.read_at is null and a.text = left(said, 500);
        end if;
        if new.status = 'finished' then
          perform private.cp_tell_boss('finished', new.number || ' completed by ' || private.cp_first(auth.uid()), concat_ws(' · ', nullif(new.title, ''), said), 'job', new.id);
        elsif new.status = 'unfinished' then
          perform private.cp_tell_boss('unfinished', new.number || ' needs a return visit', concat_ws(' · ', nullif(new.title, ''), coalesce(said, 'another visit is needed')), 'job', new.id);
        end if;
      end if;
    end if;
  end if;
  -- put on it by name. Those booked in are told when, by the booking
  if pg_trigger_depth() = 1 and new.staff is distinct from was then
    foreach one in array new.staff loop
      if not one = any (was) then perform private.cp_tell(one, 'job', 'You have been assigned to ' || new.number, new.title, 'job', new.id); end if;
    end loop;
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_jobs for each row execute function private.cp_job_after();

create function private.cp_visit_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v public.cp_visits;
  was uuid[] := '{}';
  now_on uuid[] := '{}';
  moved boolean := false;
  called text;
  names text;
  one uuid;
begin
  if tg_op = 'DELETE' then
    v := old;
  else
    v := new;
    now_on := new.staff;
  end if;
  if tg_op <> 'INSERT' then was := old.staff; end if;
  if tg_op = 'UPDATE' then
    moved := (old.starts, old.ends, old.all_day) is distinct from (new.starts, new.ends, new.all_day) or old.job_id is distinct from new.job_id;
    if not moved and was @> now_on and now_on @> was then return null; end if;
  end if;

  if tg_op <> 'DELETE' and new.job_id is not null then
    update public.cp_jobs j
    set staff = array(select distinct x from unnest(j.staff || new.staff) x),
      status = case when j.status = 'new' or (j.status = 'unfinished' and new.starts > now()) then 'booked' else j.status end
    where j.id = new.job_id and (not j.staff @> new.staff or j.status = 'new' or (j.status = 'unfinished' and new.starts > now()));
  end if;
  if tg_op <> 'INSERT' and old.job_id is not null and (tg_op = 'DELETE' or new.job_id is distinct from old.job_id) then
    -- nothing left in the calendar for it, so it is back to be booked in
    update public.cp_jobs j set status = case when j.returns > 0 then 'unfinished' else 'new' end, returns = greatest(j.returns - 1, 0)
    where j.id = old.job_id and j.status = 'booked' and not exists (select 1 from public.cp_visits x where x.job_id = j.id);
  end if;

  if v.job_id is not null then
    called := private.cp_job_called(v.job_id);
    select string_agg(split_part(btrim(s.name), ' ', 1), ', ' order by s.name) into names from public.cp_staff s where s.id = any (v.staff);
    perform private.cp_note_down(v.job_id, case tg_op when 'INSERT' then 'booked' when 'DELETE' then 'unbooked' else 'moved' end, private.cp_when(v.starts, v.all_day) || coalesce(' · ' || names, ''));
  else
    called := coalesce(nullif(v.title, ''), 'Calendar entry');
  end if;
  foreach one in array now_on loop
    if not one = any (was) then
      -- put on the job a moment ago as well, they are told of it once: this says more
      delete from public.cp_alerts a where a.to_id = one and a.kind = 'job' and a.ref = v.job_id and a.read_at is null and a.at > now() - interval '20 minutes';
      perform private.cp_tell(one, 'booked', called, private.cp_when(v.starts, v.all_day), 'calendar', v.id);
    elsif moved then
      perform private.cp_tell(one, 'booked', called || ' rescheduled', 'Now ' || private.cp_when(v.starts, v.all_day), 'calendar', v.id);
    end if;
  end loop;
  foreach one in array was loop
    if not one = any (now_on) then perform private.cp_tell(one, 'booked', called || ' removed from your calendar', 'Was ' || private.cp_when(old.starts, old.all_day), 'calendar', v.id); end if;
  end loop;
  return null;
end $$;
create trigger cp_after after insert or update or delete on public.cp_visits for each row execute function private.cp_visit_after();

create function private.cp_time_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  goes_on boolean;
begin
  if new.job_id is not null then
    if new.ends is null and (tg_op = 'INSERT' or old.job_id is distinct from new.job_id) then
      update public.cp_jobs set status = 'going' where id = new.job_id and status in ('new', 'booked', 'unfinished');
    end if;
    if new.outcome is not null and new.ends is not null and (tg_op = 'INSERT' or old.outcome is distinct from new.outcome or old.ends is null)
      and not exists (select 1 from public.cp_times t where t.job_id = new.job_id and t.id <> new.id and t.starts > new.starts and t.outcome is not null) then
      if new.outcome = 'finished' then
        update public.cp_jobs set status = 'finished', finished_at = new.ends, finished_by = new.staff_id where id = new.job_id and status in ('new', 'booked', 'going', 'unfinished');
      else
        -- when there is another visit to come, or this one goes on tomorrow, it is only not finished yet. When there is not, somebody
        -- has to be booked to go back. What is left of the visit they are leaving is neither
        goes_on := exists (select 1 from public.cp_visits v where v.job_id = new.job_id and (v.starts > new.ends or (v.ends at time zone 'Europe/London')::date > (new.ends at time zone 'Europe/London')::date));
        update public.cp_jobs set status = case when goes_on then 'going' else 'unfinished' end
        where id = new.job_id and status in ('new', 'booked', 'going', 'finished', 'unfinished') and status <> case when goes_on then 'going' else 'unfinished' end;
      end if;
    end if;
  end if;
  if new.state = 'sent' and (tg_op = 'INSERT' or old.state <> 'sent') then
    perform private.cp_tell_boss('times', private.cp_first(new.staff_id) || ' submitted a timesheet', 'Ready for your approval', 'times', new.staff_id);
  elsif tg_op = 'UPDATE' and new.state = 'queried' and (old.state <> 'queried' or old.query <> new.query) then
    perform private.cp_tell(new.staff_id, 'times', 'Query on your timesheet', private.cp_when(new.starts, true) || coalesce(': ' || nullif(new.query, ''), ''), 'times', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_times for each row execute function private.cp_time_after();

create function private.cp_note_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  if auth.uid() is null or new.hidden then return null; end if;
  if private.is_creator() then
    for one in select unnest(j.staff) from public.cp_jobs j where j.id = new.job_id loop
      perform private.cp_tell(one, 'note', private.cp_first(new.by_id) || ' added a note to ' || private.cp_job_called(new.job_id), new.text, 'job', new.job_id);
    end loop;
  else
    perform private.cp_tell_boss('note', private.cp_first(new.by_id) || ' added a note to ' || private.cp_job_called(new.job_id), new.text, 'job', new.job_id);
  end if;
  return null;
end $$;
create trigger cp_after after insert on public.cp_notes for each row execute function private.cp_note_after();

create function private.cp_leave_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  whose text := private.cp_first(new.staff_id);
  whens text := private.cp_days(new.from_on, new.to_on);
begin
  if auth.uid() = new.staff_id and not private.is_creator() then
    if tg_op = 'INSERT' then
      perform private.cp_tell_boss('leave', case when new.kind = 'sick' then whose || ' reported sick' else whose || ' requested leave' end, whens, 'leave', new.id);
    elsif new.state = 'cancelled' and old.state <> 'cancelled' then
      perform private.cp_tell_boss('leave', whose || ' cancelled a leave request', whens, 'leave', new.id);
    elsif (new.from_on, new.to_on) is distinct from (old.from_on, old.to_on) then
      perform private.cp_tell_boss('leave', whose || case when new.kind = 'sick' then ' updated a sickness record' else ' changed the dates of a leave request' end, whens, 'leave', new.id);
    end if;
  elsif tg_op = 'INSERT' then
    perform private.cp_tell(new.staff_id, 'leave', 'Leave has been added for you', whens, 'leave', new.id);
  elsif new.state is distinct from old.state then
    perform private.cp_tell(new.staff_id, 'leave', case new.state when 'agreed' then 'Leave request approved' when 'declined' then 'Leave request declined' else 'Leave request updated' end,
      whens || coalesce(' · ' || nullif(new.reply, ''), ''), 'leave', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_leave for each row execute function private.cp_leave_after();

create function private.cp_cost_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() = new.staff_id and not private.is_creator() then
    if tg_op = 'INSERT' then perform private.cp_tell_boss('cost', private.cp_first(new.staff_id) || ' submitted an expense', private.cp_pounds(new.pence) || coalesce(' · ' || nullif(new.note, ''), ''), 'costs', new.id); end if;
  elsif tg_op = 'UPDATE' and new.state is distinct from old.state then
    perform private.cp_tell(new.staff_id, 'cost', case new.state when 'agreed' then 'Expense approved' when 'declined' then 'Expense declined' when 'paid' then 'Expense paid' else 'Expense updated' end,
      private.cp_pounds(new.pence) || coalesce(' · ' || nullif(new.reply, ''), ''), 'costs', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_costs for each row execute function private.cp_cost_after();

create function private.cp_bill_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_creator() then
    perform private.cp_tell_boss('bill', private.cp_first(new.by_id) || case when new.card then ' added a company card receipt' else ' added a supplier invoice' end, btrim(new.supplier || ' · ' || private.cp_pounds(coalesce(new.net_pence, 0) + coalesce(new.vat_pence, 0)), ' ·'), 'bills', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert on public.cp_bills for each row execute function private.cp_bill_after();

create function private.cp_file_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  if new.job_id is not null or new.hidden then return null; end if;
  if new.staff_id is not null then
    perform private.cp_tell(new.staff_id, 'paper', case new.kind when 'payslip' then 'New payslip' when 'contract' then 'New contract' else 'New document' end, new.name, 'papers', new.id);
  elsif new.must_read then
    for one in select s.id from public.cp_staff s where s.active loop
      perform private.cp_tell(one, 'paper', 'Document to read and acknowledge', new.name, 'papers', new.id);
    end loop;
  end if;
  return null;
end $$;
create trigger cp_after after insert on public.cp_files for each row execute function private.cp_file_after();

create function private.cp_post_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  for one in select s.id from public.cp_staff s where s.active and (cardinality(new.staff) = 0 or s.id = any (new.staff)) loop
    perform private.cp_tell(one, 'post', coalesce(nullif(new.title, ''), 'New announcement'), left(new.text, 200), 'board', new.id);
  end loop;
  return null;
end $$;
create trigger cp_after after insert on public.cp_posts for each row execute function private.cp_post_after();

/** How a bonus is paid, in words. The app says it the same way: paidBy in src/certiphase/model/bonus.ts. */
create function private.cp_paid_by(paid_by text, paid_how text) returns text language sql immutable set search_path = '' as $$
  select case when paid_by = 'other' and paid_how <> '' then paid_how
    else case paid_by when 'wages' then 'With wages' when 'bank' then 'Bank transfer' when 'cash' then 'Cash' when 'voucher' then 'Voucher' else 'Other' end || coalesce(', ' || nullif(paid_how, ''), '') end
$$;
create function private.cp_award_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.cp_tell(new.staff_id, 'award', 'Bonus awarded: ' || private.cp_pounds(new.pence), new.title || ' · ' || private.cp_paid_by(new.paid_by, new.paid_how), 'bonus', new.id);
  elsif old.paid_on is null and new.paid_on is not null then
    perform private.cp_tell(new.staff_id, 'award', 'Bonus paid: ' || private.cp_pounds(new.pence), new.title || ' · ' || private.cp_paid_by(new.paid_by, new.paid_how), 'bonus', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_awards for each row execute function private.cp_award_after();

create function private.cp_review_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one uuid;
begin
  foreach one in array new.staff loop
    perform private.cp_tell(one, 'review', new.stars || '-star review' || coalesce(' from ' || nullif(new.who, ''), ''), new.text, 'bonus', new.id);
  end loop;
  return null;
end $$;
create trigger cp_after after insert on public.cp_reviews for each row execute function private.cp_review_after();

create function private.cp_kit_after() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.staff_id is not null and (tg_op = 'INSERT' or new.staff_id is distinct from old.staff_id) then
    perform private.cp_tell(new.staff_id, 'kit', 'Assigned to you: ' || new.name, new.ident, 'kit', new.id);
  end if;
  if tg_op = 'UPDATE' and new.fault <> '' and new.fault is distinct from old.fault then
    perform private.cp_tell_boss('kit', 'Fault reported: ' || new.name, new.fault, 'kit', new.id);
  end if;
  return null;
end $$;
create trigger cp_after after insert or update on public.cp_kit for each row execute function private.cp_kit_after();

-- ───────────────────────── the rules ─────────────────────────

-- start from nothing for every table here, then let the creator do everything
do $$
declare
  t text;
begin
  foreach t in array array['settings', 'staff', 'people', 'pay', 'clients', 'jobs', 'money', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'leave',
    'bonuses', 'targets', 'counts', 'awards', 'reviews', 'posts', 'seen', 'quals', 'kit', 'costs', 'alerts', 'log'] loop
    execute format('alter table public.%I enable row level security', 'cp_' || t);
    execute format('revoke all on public.%I from anon, authenticated', 'cp_' || t);
    execute format('grant all on public.%I to service_role', 'cp_' || t);
    execute format('grant select on public.%I to authenticated', 'cp_' || t);
    execute format('create index on public.%I (updated_at)', 'cp_' || t);
    execute format('create trigger a_touch before insert or update on public.%I for each row execute function private.cp_touch()', 'cp_' || t);
    if t not in ('alerts', 'log') then
      execute format('grant insert, update, delete on public.%I to authenticated', 'cp_' || t);
      execute format('create policy "the creator does as they like" on public.%I for all to authenticated using ((select private.is_creator())) with check ((select private.is_creator()))', 'cp_' || t);
    end if;
    if t in ('jobs', 'tasks', 'visits', 'notes', 'files', 'bills', 'materials', 'certs', 'awards', 'posts') then
      execute format('create trigger c_by before insert or update on public.%I for each row execute function private.cp_by()', 'cp_' || t);
    end if;
  end loop;
end $$;
-- the one row of settings stays, and people who have gone are kept, so that what they did still has their name to it
revoke insert, delete on public.cp_settings from authenticated;
revoke delete on public.cp_staff, public.cp_people, public.cp_pay from authenticated;
revoke insert on public.cp_people, public.cp_pay from authenticated;

create policy "everybody here can see how things are done" on public.cp_settings for select to authenticated using ((select private.cp_id()) is not null);
create policy "everybody here can see who else is" on public.cp_staff for select to authenticated using ((select private.cp_id()) is not null);
create policy "keep your own number and picture" on public.cp_staff for update to authenticated using (id = (select private.cp_id())) with check (id = (select private.cp_id()));
create policy "see your own terms" on public.cp_people for select to authenticated using (id = (select private.cp_id()));
create policy "keep your own details" on public.cp_people for update to authenticated using (id = (select private.cp_id())) with check (id = (select private.cp_id()));
create policy "see your own rate if it is shown" on public.cp_pay for select to authenticated using (id = (select private.cp_id()) and shown);

create policy "see the jobs you are on" on public.cp_jobs for select to authenticated using (staff @> array[(select private.cp_id())]);
create policy "say how your jobs stand" on public.cp_jobs for update to authenticated using (staff @> array[(select private.cp_id())]) with check (staff @> array[(select private.cp_id())]);
create policy "see who your jobs are for" on public.cp_clients for select to authenticated
  using (id in (select j.client_id from public.cp_jobs j where j.staff @> array[(select private.cp_id())]));

create policy "see the list on your jobs" on public.cp_tasks for select to authenticated using (job_id in (select private.cp_mine()));
create policy "add to it" on public.cp_tasks for insert to authenticated with check (job_id in (select private.cp_mine()) and by_id = (select private.cp_id()));
create policy "tick it off" on public.cp_tasks for update to authenticated using (job_id in (select private.cp_mine())) with check (job_id in (select private.cp_mine()));
create policy "take off what you added" on public.cp_tasks for delete to authenticated using (job_id in (select private.cp_mine()) and by_id = (select private.cp_id()));

create policy "see your own calendar" on public.cp_visits for select to authenticated using (staff @> array[(select private.cp_id())]);
create policy "add to your own calendar" on public.cp_visits for insert to authenticated
  with check (by_id = (select private.cp_id()) and staff = array[(select private.cp_id())] and (job_id is null or job_id in (select private.cp_mine())));
create policy "change what you added" on public.cp_visits for update to authenticated
  using (by_id = (select private.cp_id()) and staff = array[(select private.cp_id())]) with check (by_id = (select private.cp_id()) and staff = array[(select private.cp_id())]);
create policy "take out what you added" on public.cp_visits for delete to authenticated using (by_id = (select private.cp_id()) and staff = array[(select private.cp_id())]);

create policy "see your own hours" on public.cp_times for select to authenticated using (staff_id = (select private.cp_id()));
create policy "put in your own hours" on public.cp_times for insert to authenticated
  with check (staff_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine())));
create policy "change them until they are agreed" on public.cp_times for update to authenticated
  using (staff_id = (select private.cp_id()) and state <> 'agreed') with check (staff_id = (select private.cp_id()) and state <> 'agreed' and (job_id is null or job_id in (select private.cp_mine())));
create policy "take them out until they are agreed" on public.cp_times for delete to authenticated using (staff_id = (select private.cp_id()) and state <> 'agreed');

create policy "read the notes on your jobs" on public.cp_notes for select to authenticated using (not hidden and job_id in (select private.cp_mine()));
create policy "leave a note" on public.cp_notes for insert to authenticated with check (not hidden and by_id = (select private.cp_id()) and job_id in (select private.cp_mine()));
create policy "change your own note" on public.cp_notes for update to authenticated using (by_id = (select private.cp_id()) and job_id in (select private.cp_mine())) with check (by_id = (select private.cp_id()) and not hidden);
create policy "take back your own note" on public.cp_notes for delete to authenticated using (by_id = (select private.cp_id()) and job_id in (select private.cp_mine()));

create policy "see what is on your jobs, what is yours, and what is for everybody" on public.cp_files for select to authenticated
  using (not hidden and (job_id in (select private.cp_mine()) or staff_id = (select private.cp_id()) or (job_id is null and staff_id is null and (select private.cp_id()) is not null)));
create policy "add a photo or a paper" on public.cp_files for insert to authenticated
  with check (by_id = (select private.cp_id()) and not hidden and (job_id in (select private.cp_mine()) or staff_id = (select private.cp_id())));
create policy "change what you added" on public.cp_files for update to authenticated
  using (by_id = (select private.cp_id()) and (job_id in (select private.cp_mine()) or staff_id = (select private.cp_id()))) with check (by_id = (select private.cp_id()));
create policy "take off what you added" on public.cp_files for delete to authenticated
  using (by_id = (select private.cp_id()) and (job_id in (select private.cp_mine()) or staff_id = (select private.cp_id())));

create policy "see the invoices for your jobs, and your own" on public.cp_bills for select to authenticated using (by_id = (select private.cp_id()) or job_id in (select private.cp_mine()));
create policy "add an invoice" on public.cp_bills for insert to authenticated with check (by_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine())));
create policy "change yours until it is checked" on public.cp_bills for update to authenticated
  using (by_id = (select private.cp_id()) and state = 'new') with check (by_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine())));
create policy "take yours out until it is checked" on public.cp_bills for delete to authenticated using (by_id = (select private.cp_id()) and state = 'new');

create policy "see what your jobs have used" on public.cp_materials for select to authenticated using (job_id in (select private.cp_mine()));
create policy "add what was used" on public.cp_materials for insert to authenticated with check (by_id = (select private.cp_id()) and job_id in (select private.cp_mine()));
create policy "change what is on your jobs" on public.cp_materials for update to authenticated using (job_id in (select private.cp_mine())) with check (job_id in (select private.cp_mine()));
create policy "take off what you added" on public.cp_materials for delete to authenticated using (by_id = (select private.cp_id()) and job_id in (select private.cp_mine()));

create policy "see the certificates for your jobs" on public.cp_certs for select to authenticated using (job_id in (select private.cp_mine()));
create policy "add a certificate" on public.cp_certs for insert to authenticated with check (by_id = (select private.cp_id()) and job_id in (select private.cp_mine()));
create policy "change one you added" on public.cp_certs for update to authenticated using (by_id = (select private.cp_id()) and job_id in (select private.cp_mine())) with check (by_id = (select private.cp_id()) and job_id in (select private.cp_mine()));
create policy "take off one you added" on public.cp_certs for delete to authenticated using (by_id = (select private.cp_id()) and job_id in (select private.cp_mine()));

create policy "see your own time off" on public.cp_leave for select to authenticated using (staff_id = (select private.cp_id()));
create policy "ask for time off" on public.cp_leave for insert to authenticated with check (staff_id = (select private.cp_id()));
create policy "change what you asked for" on public.cp_leave for update to authenticated using (staff_id = (select private.cp_id())) with check (staff_id = (select private.cp_id()));

create policy "see the bonuses you can earn" on public.cp_bonuses for select to authenticated
  using (active and (select private.cp_id()) is not null and (cardinality(staff) = 0 or staff @> array[(select private.cp_id())]));
create policy "see your own targets" on public.cp_targets for select to authenticated using (staff_id = (select private.cp_id()));
create policy "see what has been counted for you" on public.cp_counts for select to authenticated using (staff_id = (select private.cp_id()));
create policy "see what you have earned" on public.cp_awards for select to authenticated using (staff_id = (select private.cp_id()));
create policy "see what was said about your work" on public.cp_reviews for select to authenticated using (staff @> array[(select private.cp_id())]);

create policy "read the notices for you" on public.cp_posts for select to authenticated using ((select private.cp_id()) is not null and (cardinality(staff) = 0 or staff @> array[(select private.cp_id())]));
create policy "see what you have read" on public.cp_seen for select to authenticated using (staff_id = (select private.cp_id()));
create policy "say that you have read it" on public.cp_seen for insert to authenticated with check (staff_id = (select private.cp_id()));

create policy "see your own cards" on public.cp_quals for select to authenticated using (staff_id = (select private.cp_id()));
create policy "add a card" on public.cp_quals for insert to authenticated with check (staff_id = (select private.cp_id()));
create policy "change a card" on public.cp_quals for update to authenticated using (staff_id = (select private.cp_id())) with check (staff_id = (select private.cp_id()));
create policy "take out a card" on public.cp_quals for delete to authenticated using (staff_id = (select private.cp_id()));

create policy "see the vans and testers, and who has them" on public.cp_kit for select to authenticated using ((select private.cp_id()) is not null and not retired);

create policy "see your own expenses" on public.cp_costs for select to authenticated using (staff_id = (select private.cp_id()));
create policy "put in an expense" on public.cp_costs for insert to authenticated with check (staff_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine())));
create policy "change it until it is decided" on public.cp_costs for update to authenticated
  using (staff_id = (select private.cp_id()) and state in ('asked', 'declined')) with check (staff_id = (select private.cp_id()) and (job_id is null or job_id in (select private.cp_mine())));
create policy "take it back until it is decided" on public.cp_costs for delete to authenticated using (staff_id = (select private.cp_id()) and state in ('asked', 'declined'));

-- what somebody is told is theirs alone, the creator's as well
grant update (read_at), delete on public.cp_alerts to authenticated;
create policy "read what you have been told" on public.cp_alerts for select to authenticated using (to_id = (select private.cp_id()));
create policy "say that you have seen it" on public.cp_alerts for update to authenticated using (to_id = (select private.cp_id())) with check (to_id = (select private.cp_id()));
create policy "clear it away" on public.cp_alerts for delete to authenticated using (to_id = (select private.cp_id()));

create policy "see what has happened on your jobs" on public.cp_log for select to authenticated using (job_id in (select private.cp_mine()) or (select private.is_creator()));

-- ───────────────────────── fetching it all ─────────────────────────

/**
 * Everything the person asking may see that has changed since they last asked, in one go, with how many there are
 * of each. What somebody can see changes without the thing itself changing (they are taken off a job, say), so when
 * the app's own count comes out different from this one it asks for that table again from the beginning.
 */
create function public.cp_pull(since timestamptz default null, only_these text[] default null) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  t text;
  got jsonb;
  n bigint;
  found_rows jsonb := '{}';
  counts jsonb := '{}';
begin
  if private.cp_id() is null then raise exception 'You do not have access to Certiphase.' using errcode = '42501'; end if;
  foreach t in array array['settings', 'staff', 'people', 'pay', 'clients', 'jobs', 'money', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'leave',
    'bonuses', 'targets', 'counts', 'awards', 'reviews', 'posts', 'seen', 'quals', 'kit', 'costs', 'alerts', 'log'] loop
    if only_these is null or t = any (only_these) then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)) filter (where $1 is null or x.updated_at > $1), ''[]''::jsonb), count(*) from public.%I x', 'cp_' || t) into got, n using since;
      if got <> '[]'::jsonb then found_rows := found_rows || jsonb_build_object(t, got); end if;
      counts := counts || jsonb_build_object(t, n);
    end if;
  end loop;
  -- a little is asked for twice, so that something being written as this was read is not missed
  return jsonb_build_object('at', now() - interval '10 seconds', 'me', auth.uid(), 'boss', private.is_creator(), 'rows', found_rows, 'counts', counts);
end $$;

/**
 * How everybody has done between two dates, by each of the things a bonus can go by. The creator is told all of it.
 * An employee is told their own, and the whole team's where a bonus is shared, and only by what their bonuses go by.
 * "of" is how many there were, where the figure is a percentage of them.
 */
create function public.cp_measures(from_on date, to_on date) returns table (staff_id uuid, metric text, value numeric, "of" int)
language sql stable security definer set search_path = '' as $$
  with me as (select private.cp_id() as id, private.is_creator() as boss),
  told as (select b.metric, b.who from public.cp_bonuses b, me where b.active and (cardinality(b.staff) = 0 or b.staff @> array[me.id])),
  span as (select from_on::timestamp at time zone 'Europe/London' as a, (to_on + 1)::timestamp at time zone 'Europe/London' as z),
  done as (
    select j.id, case when cardinality(j.staff) > 0 then j.staff when j.finished_by is not null then array[j.finished_by] else '{}' end as staff, j.returns, j.due_on,
      (j.finished_at at time zone 'Europe/London')::date as day, coalesce(m.invoice_pence, m.quote_pence, 0) as pence,
      exists (select 1 from public.cp_files f where f.job_id = j.id and f.kind = 'before') and exists (select 1 from public.cp_files f where f.job_id = j.id and f.kind = 'after') as pictured
    from span, public.cp_jobs j left join public.cp_money m on m.id = j.id
    where j.status in ('finished', 'closed') and j.finished_at >= span.a and j.finished_at < span.z
  ),
  put_in as (
    select t.job_id, t.staff_id, greatest(sum(extract(epoch from t.ends - t.starts) / 3600.0 - t.break_mins / 60.0), 0) as h
    from public.cp_times t join done on done.id = t.job_id where t.ends is not null group by 1, 2
  ),
  -- whoever worked on it, by the hours they put in; or, with no hours in, whoever was on it, evenly
  crew as (
    select p.job_id, p.staff_id, case when sum(p.h) over w > 0 then p.h / sum(p.h) over w else 1.0 / count(*) over w end as share from put_in p window w as (partition by p.job_id)
    union all
    select d.id, s.id, 1.0 / cardinality(d.staff) from done d cross join lateral unnest(d.staff) s (id) where not exists (select 1 from put_in p where p.job_id = d.id)
  ),
  jobs as (
    select c.staff_id, grouping(c.staff_id) = 1 as whole, count(distinct d.id) as n, coalesce(sum(c.share * d.pence), 0) / 100 as pounds,
      count(distinct d.id) filter (where d.returns = 0) as first_go, count(distinct d.id) filter (where d.due_on is not null) as dated,
      count(distinct d.id) filter (where d.day <= d.due_on) as prompt, count(distinct d.id) filter (where d.pictured) as pictured
    from crew c join done d on d.id = c.job_id group by grouping sets ((c.staff_id), ())
  ),
  worked as (
    select t.staff_id, grouping(t.staff_id) = 1 as whole, coalesce(sum(extract(epoch from t.ends - t.starts) / 3600.0 - t.break_mins / 60.0), 0) as h
    from public.cp_times t, span where t.kind = 'job' and t.ends is not null and t.starts >= span.a and t.starts < span.z group by grouping sets ((t.staff_id), ())
  ),
  issued as (
    select c.by_id as staff_id, grouping(c.by_id) = 1 as whole, count(*) as n from public.cp_certs c where c.issued_on between from_on and to_on group by grouping sets ((c.by_id), ())
  ),
  praised as (
    select s.id as staff_id, grouping(s.id) = 1 as whole, count(distinct r.id) as n
    from public.cp_reviews r cross join lateral unnest(r.staff) s (id) where r.stars = 5 and r.on_day between from_on and to_on group by grouping sets ((s.id), ())
  ),
  figures as (
    select j.staff_id, j.whole, x.metric, x.value, x.n from jobs j cross join lateral (values
      ('jobs', j.n::numeric, j.n), ('value', j.pounds, j.n), ('first_time', 100.0 * j.first_go / nullif(j.n, 0), j.n),
      ('on_time', 100.0 * j.prompt / nullif(j.dated, 0), j.dated), ('photos', 100.0 * j.pictured / nullif(j.n, 0), j.n)) x (metric, value, n)
    union all select w.staff_id, w.whole, 'hours', w.h, 0 from worked w
    union all select i.staff_id, i.whole, 'certs', i.n, i.n from issued i
    union all select p.staff_id, p.whole, 'reviews', p.n, p.n from praised p
  )
  select f.staff_id, f.metric, round(coalesce(f.value, 0), 2), f.n::int from figures f, me
  where me.id is not null and (f.whole or f.staff_id is not null) and (me.boss
    or (not f.whole and f.staff_id = me.id and f.metric in (select told.metric from told))
    or (f.whole and f.metric in (select told.metric from told where told.who = 'team')))
$$;

/** How many others are off on each day, for somebody choosing when to be. Who they are, and why, is not said. */
create function public.cp_away(from_on date, to_on date) returns table (day date, n int) language sql stable security definer set search_path = '' as $$
  select d::date, count(distinct l.staff_id)::int
  from generate_series(from_on, least(to_on, from_on + 400), interval '1 day') d
  join public.cp_leave l on l.state = 'agreed' and d::date between l.from_on and l.to_on and l.staff_id <> auth.uid()
  where private.cp_id() is not null group by 1
$$;

revoke all on function public.cp_access(uuid, boolean), public.cp_accounts(), public.cp_fault(uuid, text), public.cp_pull(timestamptz, text[]), public.cp_measures(date, date), public.cp_away(date, date) from public, anon;
grant execute on function public.cp_access(uuid, boolean), public.cp_accounts(), public.cp_fault(uuid, text), public.cp_pull(timestamptz, text[]), public.cp_measures(date, date), public.cp_away(date, date) to authenticated, service_role;
revoke all on function private.cp_number(), private.cp_tell(uuid, text, text, text, text, uuid), private.cp_tell_boss(text, text, text, text, uuid), private.cp_note_down(uuid, text, text) from public;
grant execute on function private.cp_id(), private.cp_mine(), private.cp_free() to authenticated, service_role;

-- ───────────────────────── photos and papers ─────────────────────────
--
--   jobs/<job>/<file>      photos, certificates and invoices on a job
--   staff/<person>/<file>  somebody's own: payslips, cards, receipts, their picture
--   team/all/<file>        for everybody: policies, method statements
--   boss/<anything>/<file> the creator's alone

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('certiphase', 'certiphase', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

create function private.cp_file_ok(path text, writing boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  part text[] := string_to_array(path, '/');
  me uuid := private.cp_id();
begin
  if me is null or array_length(part, 1) <> 3 then return false; end if;
  if private.is_creator() then return part[1] in ('jobs', 'staff', 'team', 'boss'); end if;
  if part[1] = 'team' then return not writing; end if;
  -- anybody's face goes beside their name
  if part[1] = 'staff' and not writing and exists (select 1 from public.cp_staff s where s.photo = path) then return true; end if;
  if part[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  if part[1] = 'staff' then return part[2]::uuid = me; end if;
  if part[1] = 'jobs' then
    return part[2]::uuid in (select private.cp_mine()) and (writing or not exists (select 1 from public.cp_files f where f.hidden and (f.path = cp_file_ok.path or f.thumb = cp_file_ok.path)));
  end if;
  return false;
end $$;
grant execute on function private.cp_file_ok(text, boolean) to authenticated;

create policy "certiphase: read what is yours to read" on storage.objects for select to authenticated using (bucket_id = 'certiphase' and private.cp_file_ok(name, false));
create policy "certiphase: add files" on storage.objects for insert to authenticated with check (bucket_id = 'certiphase' and private.cp_file_ok(name, true));
create policy "certiphase: send one again" on storage.objects for update to authenticated
  using (bucket_id = 'certiphase' and private.cp_file_ok(name, true) and (owner_id = (select auth.uid())::text or (select private.is_creator()))) with check (bucket_id = 'certiphase' and private.cp_file_ok(name, true));
create policy "certiphase: remove your own" on storage.objects for delete to authenticated
  using (bucket_id = 'certiphase' and private.cp_file_ok(name, true) and (owner_id = (select auth.uid())::text or (select private.is_creator())));

/**
 * What is stored that nothing points at any more: a photo that was deleted, or one chosen for something that was then left. It is given two
 * weeks, so that a device with no signal has had time to say what it is for. Only the storage itself can take it away, so the creator's own
 * device asks for this now and then, and has it done.
 */
create function public.cp_loose() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_creator() then raise exception 'Only the creator can do that' using errcode = '42501'; end if;
  -- these are only ever part of something else, and are not shown without it
  delete from public.cp_files f where f.created_at < now() - interval '14 days' and (f.kind in ('invoice', 'receipt') or (f.kind = 'certificate' and f.job_id is not null))
    and not exists (select 1 from public.cp_bills x where x.file_id = f.id or f.id = any (x.pages)) and not exists (select 1 from public.cp_costs x where x.file_id = f.id or f.id = any (x.pages))
    and not exists (select 1 from public.cp_certs x where x.file_id = f.id) and not exists (select 1 from public.cp_quals x where x.file_id = f.id)
    and not exists (select 1 from public.cp_leave x where x.file_id = f.id) and not exists (select 1 from public.cp_posts x where x.file_id = f.id);
  return query
    select o.name from storage.objects o where o.bucket_id = 'certiphase' and o.created_at < now() - interval '14 days'
      and not exists (select 1 from public.cp_files f where f.path = o.name) and not exists (select 1 from public.cp_files f where f.thumb = o.name)
      and not exists (select 1 from public.cp_staff s where s.photo = o.name)
    limit 500;
end $$;
revoke all on function public.cp_loose() from public, anon;
grant execute on function public.cp_loose() to authenticated, service_role;

-- ───────────────────────── whoever is here already ─────────────────────────

insert into public.cp_staff (id, name, phone, colour) select p.id, left(p.name, 120), p.phone, 0 from public.profiles p where p.role = 'creator' on conflict (id) do nothing;
