// What everything in the section is made of. Each of these is a row of the table of the same name in the
// database (cp_jobs, cp_visits, …), with the same names in it, so that nothing has to be turned from one
// into the other on the way.

export type ID = string
/** A day, as 2027-03-14. */
export type Day = string
/** A moment, as the database and toISOString() write it. */
export type Moment = string

export interface Row {
  id: ID
  created_at: Moment
  updated_at: Moment
}

/** Everything about how the company works that is not a number for a job. Whatever is missing is as in CHOICES. */
export interface Choices {
  company: { name: string; phone: string; email: string; address: string; web: string }
  /** The usual day, for whoever has no hours of their own yet, and for booking somebody in. */
  day: { start: string; end: string; break_mins: number; days: number[] }
  leave: {
    /** The day the leave year starts on, as MM-DD. */
    starts: string
    days: number
    /** Bank holidays come out of the allowance, as they do when it is written as "28 days including bank holidays". */
    banks: boolean
    where: 'england' | 'scotland' | 'ireland'
  }
  /** Days everybody is off besides, such as over Christmas. */
  shut: { on: Day; name: string; counts: boolean }[]
  /** Kinds of job to pick from. */
  kinds: string[]
  /** What to look over before a job is said to be finished. */
  wrap: string[]
  /** Put on every new job to be ticked off. */
  tasks: string[]
  suppliers: string[]
  mile_pence: number
  /** Where a customer can leave a review, to send them once a job is finished. */
  review: string
}

export interface Settings extends Row {
  job_prefix: string
  job_year: boolean
  job_digits: number
  job_next: number
  job_restart: boolean
  job_counted: number
  data: Partial<Choices>
}

export interface Staff extends Row {
  name: string
  title: string
  phone: string
  colour: number
  photo: string | null
  boss: boolean
  active: boolean
}

export interface Person extends Row {
  email: string
  started_on: Day | null
  left_on: Day | null
  days: number[]
  day_start: string
  day_end: string
  break_mins: number
  leave_days: number
  leave_extra: Record<string, number>
  address: string
  postcode: string
  kin_name: string
  kin_phone: string
  kin_is: string
  sizes: Record<string, string>
}

export interface Pay extends Row {
  hour_pence: number
  cost_pence: number
  shown: boolean
}

export type ClientKind = 'home' | 'business' | 'landlord' | 'builder' | 'agent' | 'other'
export interface Client extends Row {
  name: string
  kind: ClientKind
  contact: string
  phone: string
  phone2: string
  email: string
  address: string
  postcode: string
  notes: string
  archived: boolean
}

export type Status = 'new' | 'booked' | 'going' | 'unfinished' | 'finished' | 'closed' | 'cancelled'
export interface Job extends Row {
  number: string
  title: string
  kind: string
  status: Status
  urgent: boolean
  client_id: ID | null
  site: string
  address: string
  postcode: string
  contact: string
  contact_phone: string
  access: string
  about: string
  due_on: Day | null
  hours: number | null
  staff: ID[]
  returns: number
  eproject: string | null
  finished_at: Moment | null
  finished_by: ID | null
  closed_at: Moment | null
  by_id: ID | null
}

export interface Money extends Row {
  quote_pence: number | null
  invoice_number: string
  invoice_pence: number | null
  invoiced_on: Day | null
  paid_on: Day | null
  po_number: string
  notes: string
}

export interface Task extends Row {
  job_id: ID
  text: string
  sort: number
  done_at: Moment | null
  done_by: ID | null
  by_id: ID | null
}

export type VisitKind = 'job' | 'quote' | 'training' | 'meeting' | 'other' | 'own'
export interface Visit extends Row {
  job_id: ID | null
  kind: VisitKind
  title: string
  starts: Moment
  ends: Moment
  all_day: boolean
  staff: ID[]
  notes: string
  by_id: ID | null
}

export type Outcome = 'finished' | 'unfinished'
export type TimeKind = 'job' | 'travel' | 'yard' | 'training' | 'other'
export type TimeState = 'open' | 'sent' | 'queried' | 'agreed'
export interface Time extends Row {
  staff_id: ID
  job_id: ID | null
  kind: TimeKind
  starts: Moment
  ends: Moment | null
  break_mins: number
  outcome: Outcome | null
  note: string
  state: TimeState
  query: string
  agreed_by: ID | null
  agreed_at: Moment | null
}

export interface Note extends Row {
  job_id: ID
  text: string
  outcome: Outcome | null
  hidden: boolean
  by_id: ID | null
}

export type FileKind = 'photo' | 'before' | 'during' | 'after' | 'signature' | 'certificate' | 'drawing' | 'invoice' | 'receipt' | 'payslip' | 'contract' | 'policy' | 'safety' | 'training' | 'sick' | 'other'
export interface Filed extends Row {
  job_id: ID | null
  staff_id: ID | null
  kind: FileKind
  path: string
  thumb: string | null
  name: string
  type: string
  size: number
  caption: string
  hidden: boolean
  must_read: boolean
  by_id: ID | null
}

export interface Bill extends Row {
  supplier: string
  number: string
  dated: Day | null
  net_pence: number | null
  vat_pence: number | null
  state: 'new' | 'checked' | 'paid'
  /** Paid for there and then with the company's card. */
  card: boolean
  note: string
  job_id: ID | null
  file_id: ID | null
  /** The rest of it, when it runs to more than one page. */
  pages: ID[]
  by_id: ID | null
}

export type MaterialState = 'needed' | 'ordered' | 'got' | 'used' | 'spare'
export interface Material extends Row {
  job_id: ID
  bill_id: ID | null
  name: string
  code: string
  qty: number
  unit: string
  pence: number | null
  state: MaterialState
  by_id: ID | null
}

export interface Cert extends Row {
  job_id: ID
  kind: string
  number: string
  outcome: 'satisfactory' | 'unsatisfactory' | null
  issued_on: Day | null
  next_on: Day | null
  file_id: ID | null
  eproject: string | null
  by_id: ID | null
}

export type LeaveKind = 'holiday' | 'sick' | 'unpaid' | 'family' | 'compassionate' | 'appointment' | 'other'
export type LeaveState = 'asked' | 'agreed' | 'declined' | 'cancelled'
export interface Leave extends Row {
  staff_id: ID
  kind: LeaveKind
  from_on: Day
  to_on: Day
  from_half: boolean
  to_half: boolean
  days: number | null
  note: string
  state: LeaveState
  reply: string
  decided_by: ID | null
  decided_at: Moment | null
  file_id: ID | null
}

export type Metric = 'jobs' | 'hours' | 'value' | 'first_time' | 'on_time' | 'photos' | 'certs' | 'reviews' | 'count'
export type Span = 'week' | 'month' | 'quarter' | 'year'
/** One step of a bonus: reach `at`, and it pays `pence`. */
export interface Step {
  at: number
  pence: number
  name?: string
}
/** How somebody is given their bonus. */
export type PaidBy = 'wages' | 'bank' | 'cash' | 'voucher' | 'other'
export interface Bonus extends Row {
  name: string
  metric: Metric
  period: Span
  who: 'each' | 'team'
  staff: ID[]
  steps: Step[]
  pays: 'top' | 'sum' | 'per'
  per_pence: number
  paid_by: PaidBy
  /** Anything there is to add: when, or what the voucher is for. */
  paid_how: string
  unit: string
  at_least: number
  note: string
  icon: string
  active: boolean
  sort: number
}
export interface Target extends Row {
  bonus_id: ID
  staff_id: ID
  steps: Step[]
}
export interface Count extends Row {
  bonus_id: ID
  staff_id: ID
  on_day: Day
  value: number
  note: string
}
export interface Award extends Row {
  staff_id: ID
  bonus_id: ID | null
  title: string
  note: string
  pence: number
  paid_by: PaidBy
  paid_how: string
  from_on: Day | null
  to_on: Day | null
  paid_on: Day | null
  by_id: ID | null
}
export interface Review extends Row {
  job_id: ID | null
  staff: ID[]
  stars: number
  text: string
  who: string
  place: string
  on_day: Day
}

export interface Post extends Row {
  title: string
  text: string
  staff: ID[]
  pinned: boolean
  must_read: boolean
  file_id: ID | null
  by_id: ID | null
}
export interface Seen extends Row {
  what: ID
  staff_id: ID
}
export interface Qual extends Row {
  staff_id: ID
  name: string
  number: string
  got_on: Day | null
  until_on: Day | null
  file_id: ID | null
}
export type KitKind = 'van' | 'tester' | 'tool' | 'ladder' | 'key' | 'other'
export interface Kit extends Row {
  kind: KitKind
  name: string
  ident: string
  staff_id: ID | null
  dates: { name: string; on: Day }[]
  note: string
  fault: string
  fault_by: ID | null
  fault_at: Moment | null
  retired: boolean
}
export type CostKind = 'mileage' | 'parking' | 'fuel' | 'materials' | 'tools' | 'food' | 'stay' | 'other'
export interface Cost extends Row {
  staff_id: ID
  kind: CostKind
  on_day: Day
  pence: number
  miles: number | null
  job_id: ID | null
  note: string
  file_id: ID | null
  pages: ID[]
  state: 'asked' | 'agreed' | 'declined' | 'paid'
  reply: string
  decided_at: Moment | null
}
export interface Alert extends Row {
  to_id: ID
  kind: string
  title: string
  text: string
  page: string
  ref: ID | null
  at: Moment
  read_at: Moment | null
}
export interface Logged extends Row {
  job_id: ID
  by_id: ID | null
  what: 'made' | 'status' | 'booked' | 'moved' | 'unbooked'
  detail: string
}

/** Every table there is, by the name it has here. In the database each starts with cp_. */
export interface Tables {
  settings: Settings
  staff: Staff
  people: Person
  pay: Pay
  clients: Client
  jobs: Job
  money: Money
  tasks: Task
  visits: Visit
  times: Time
  notes: Note
  files: Filed
  bills: Bill
  materials: Material
  certs: Cert
  leave: Leave
  bonuses: Bonus
  targets: Target
  counts: Count
  awards: Award
  reviews: Review
  posts: Post
  seen: Seen
  quals: Qual
  kit: Kit
  costs: Cost
  alerts: Alert
  log: Logged
}
export type Table = keyof Tables
export type All = { [T in Table]: Record<ID, Tables[T]> }

export const TABLES: Table[] = ['settings', 'staff', 'people', 'pay', 'clients', 'jobs', 'money', 'tasks', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'leave', 'bonuses', 'targets', 'counts', 'awards', 'reviews', 'posts', 'seen', 'quals', 'kit', 'costs', 'alerts', 'log']
export const nothing = (): All => Object.fromEntries(TABLES.map((t) => [t, {}])) as unknown as All

/** How somebody has done: one of these for each person and thing measured, and one with nobody's name for the whole team. */
export interface Measure {
  staff_id: ID | null
  metric: Metric
  value: number
  of: number
}
