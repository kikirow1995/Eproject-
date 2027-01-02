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

/** What an invoice has to say of the company that sends it, and how it is to be paid. */
export interface Paying {
  /** The name on the account, the bank that it is with, and its two numbers. */
  name: string
  bank: string
  sort: string
  account: string
  /** How many days there are to pay one in. */
  days: number
  /** Empty: not registered for VAT. */
  vat_no: string
  /** Of a limited company. */
  company_no: string
  /** Anything else about paying, in the company's own words. */
  words: string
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
  /** Employees see what was paid for the materials on their jobs, and the invoices they came on. They do not unless this has been switched on. */
  costs_seen?: boolean
  /** Measures to pick from for a bonus, kept from the ones that have been made. */
  measures: Omit<Check, 'pence' | 'since'>[]
  /** Bonuses that were earned and are not to be given: under the scheme and whose they are, the days that their periods began. Where the account has a place for them they are kept there instead (Withheld). */
  left?: Record<string, Day[]>
  /** When each scheme was switched off, and on again: nothing is owed for what falls in between. */
  paused?: Record<ID, { from: Day; to?: Day }[]>
  /** What somebody puts their name to when they sign for equipment. */
  handed: string
  /** Where a customer can leave a review, to send them once a job is finished. */
  review: string
  /** As much of it as has been put in here. The rest is as it is in EProject, for whoever has that as well (payOf in ./invoice). */
  pay?: Partial<Paying>
  /** What the creator has under Settings in EProject for what is charged and how it is paid, for the engineers who make quotes and invoices here: how to be paid, and the VAT. What an hour costs is not in it. It is put here by the creator's own device. */
  usual?: { pay: Partial<Paying>; vat_rate: number | null; reverse?: number; own: boolean }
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
  /** Who they report to. Nobody: to the creator, who is above everybody. */
  above: ID | null
  /** Whether they can make quotes and invoices. It only says anything of an engineer who has EProject as well, and is the creator's to say. */
  papers: boolean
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
  /** As it is today. Where there are rates, what somebody was paid on some other day is there. */
  hour_pence: number
  cost_pence: number
  shown: boolean
}
/** What somebody is paid for an hour and what that hour costs the company, from a day on. It holds until the next one begins. */
export interface Rate extends Row {
  staff_id: ID
  from_on: Day
  hour_pence: number
  cost_pence: number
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
  /** For whoever goes there. What is only for the creator is a ClientNote. */
  notes: string
  archived: boolean
}
/** What the creator has written down about a client for nobody else. It goes by the client's own id. */
export interface ClientNote extends Row {
  notes: string
}

/** Who a job was for, as they were when it was put away. */
export type AsFiled = Pick<Client, 'name' | 'kind' | 'contact' | 'phone' | 'phone2' | 'email' | 'address' | 'postcode'>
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
  /** The one of the jobs on that build that it was made for, where it was made for one. */
  explain: string | null
  finished_at: Moment | null
  finished_by: ID | null
  closed_at: Moment | null
  /** Only on one that is put away. */
  filed: AsFiled | null
  by_id: ID | null
}

/** How a job is charged: at a price agreed beforehand, or by the hour with the materials on top. */
export type Basis = 'price' | 'hourly'
export interface Money extends Row {
  basis: Basis
  quote_pence: number | null
  /** The rest of these are for one that is charged by the hour. What an hour costs the customer, before VAT. */
  rate_pence: number | null
  /** Added to what the materials cost, out of a hundred. */
  markup: number | null
  /** Out of a hundred. Nothing: the company is not registered for VAT. */
  vat_rate: number | null
  invoice_number: string
  /** Before VAT. For one charged by the hour, this and the three round it are what all of its invoices come to. */
  invoice_pence: number | null
  vat_pence: number | null
  invoiced_on: Day | null
  /** Once there are payments, the day that the last of it came in. */
  paid_on: Day | null
  po_number: string
  notes: string
  /** These are for an invoice at an agreed price. The day that it is to be paid by: nothing, where it goes by how long there usually is. */
  due_on: Day | null
  /** What it says that it is for. Empty: what the job is called. */
  invoice_words: string
  /** Out of a hundred: the VAT that the customer accounts for themselves (the reverse charge), which is not in what they pay. */
  reverse_rate: number | null
  /** The day that they were last reminded of it. */
  reminded_on: Day | null
  /** What was quoted and invoiced for it in EProject, by the ids of the quotes. A build there can be several jobs here, and each of these is only for one of them. */
  papers: string[]
  /** Who made the invoice. Nobody: there is none, or it is from before that was kept. */
  billed_by: ID | null
}

/** One invoice for a job that is charged by the hour: what was charged for the time, for the materials, and for anything else. All of it but the last before VAT. */
export interface Charge extends Row {
  job_id: ID
  on_day: Day
  number: string
  labour_pence: number
  material_pence: number
  /** Less than nothing is a discount. */
  other_pence: number
  other_for: string
  vat_pence: number
  /** These four are as they are for one at an agreed price (Money). */
  due_on: Day | null
  words: string
  reverse_rate: number | null
  reminded_on: Day | null
  by_id: ID | null
}

export type PayWay = 'bank' | 'card' | 'cash' | 'cheque' | 'other'
/** What a customer has paid. Less than nothing is money given back. */
export interface Payment extends Row {
  job_id: ID
  on_day: Day
  pence: number
  how: PayWay
  note: string
  by_id: ID | null
}

export interface Task extends Row {
  job_id: ID
  text: string
  sort: number
  done_at: Moment | null
  done_by: ID | null
  by_id: ID | null
}

/** A picture among EProject's own files, with what has been drawn on it by hand, as it is kept there. */
export interface ScenePic {
  path: string
  w: number
  h: number
  marks: readonly unknown[]
}
/** One scene of a job on a build in EProject: a picture of it, and what is to be done there. They are made and changed there. Here they are ticked off, and a tick is the same on both sides. */
export interface Scene extends Row {
  job_id: ID
  /** The build, the job on it, and the scene, as they are known there. */
  eproject: string
  explain: string
  step: string
  sort: number
  /** What that job is called, and, with the first of its scenes, what else there is to know about it. */
  called: string
  say: string
  view: string
  /** What it shows, and what is to be done. */
  name: string
  words: string
  /** Where its picture is there. None, where there is no more to it than words. */
  pic: string
  w: number
  h: number
  marks: readonly unknown[]
  photos: ScenePic[]
  done_at: Moment | null
  done_by: ID | null
  /** That job has been finished with, whatever was ticked. */
  closed_at: Moment | null
  /** When each of those was last said on this side, and whether the build has still to be told of it. */
  ticked_at: Moment | null
  shut_at: Moment | null
  to_hear: boolean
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

export type FileKind = 'photo' | 'before' | 'during' | 'after' | 'signature' | 'certificate' | 'drawing' | 'invoice' | 'receipt' | 'payslip' | 'contract' | 'policy' | 'safety' | 'training' | 'sick' | 'other' | 'report'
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
  /** What somebody said about a measure, that this is a photo for. */
  for_id: ID | null
  /** The task that it was taken for: whoever can see what is said of that can see this. */
  todo_id: ID | null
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
  /** Kept with the job and not added to what it has cost: what was bought is priced on the job by itself. */
  record_only: boolean
  file_id: ID | null
  /** The rest of it, when it runs to more than one page. */
  pages: ID[]
  by_id: ID | null
  /** There is a price, and it is kept from whoever has this device. Only ever said here. */
  untold?: true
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
  /** As it is for a bill. */
  untold?: true
}

export interface Cert extends Row {
  /** It is on a job, or for a client, and never both. */
  job_id: ID | null
  client_id: ID | null
  kind: string
  number: string
  outcome: 'satisfactory' | 'unsatisfactory' | null
  issued_on: Day | null
  next_on: Day | null
  file_id: ID | null
  eproject: string | null
  /** Another has been issued in its place. */
  superseded: boolean
  /** The day that the client was last asked about having it done again. */
  asked_on: Day | null
  by_id: ID | null
}

/** The same client, or the same certificate, here and in the rest of the app. With nothing beside it, the one here was deleted, and is not to be brought back. */
export interface Link extends Row {
  kind: 'client' | 'cert'
  /** What it goes by there. */
  eproject: string
  client_id: ID | null
  cert_id: ID | null
  /** What each side said when they were last looked at. Only what keeps them the same has a use for it. */
  said: Record<string, unknown>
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
/**
 * One of the measures of a bonus that has several. With a metric it is counted, and met once it comes to `at`. Without one, whoever is
 * doing it says when it is done, and the creator ticks it off: once for the week or the month, or for each day that it is due.
 */
export interface Check {
  id: ID
  name: string
  about: string
  /** A photo is needed to say that it is done. */
  photo: boolean
  metric?: Exclude<Metric, 'count'>
  at?: number
  /** For one that is done every day: the days of the week it is due on, from 1 for Monday. Without them it is done once in each period. */
  days?: number[]
  /** And the day that it was first asked for. Nothing is due before it. */
  since?: Day
  /** What it pays by itself. For one that is done every day, what each day pays. */
  pence: number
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
  /** The day it was switched off, for as long as it is. */
  off_on: Day | null
  sort: number
  /**
   * The measures, where there are several. Then `steps` has one line: what all of them pay together. With `pays` as "per" there is
   * `per_pence` as well for each day that everything due every day was done.
   */
  checks: Check[]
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
/** What somebody says about one of their measures, for the week or the month that starts on `from_on`, or for that day where it is done every day. */
export interface Answer extends Row {
  bonus_id: ID
  check_id: ID
  staff_id: ID
  from_on: Day
  said: 'done' | 'not'
  note: string
  said_at: Moment
}
/** The creator's tick, or that it has been sent back. */
export interface Ticked extends Row {
  bonus_id: ID
  check_id: ID
  staff_id: ID
  from_on: Day
  passed: boolean
  reply: string
  ticked_at: Moment
  by_id: ID | null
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
/** A bonus that somebody has earned and is not to be given: the scheme, and the day that its period began. */
export interface Withheld extends Row {
  bonus_id: ID
  staff_id: ID
  from_on: Day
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

/** How often a task comes round. `days`: on certain days of the week. */
export type Every = 'once' | 'days' | 'week' | 'fortnight' | 'month' | 'quarter' | 'year'
/** Something that somebody has been asked to do, by the creator or by somebody else above them, or that is private. (A Task is something to do on a job.) */
export interface Todo extends Row {
  title: string
  about: string
  /** Nobody can see it but whoever made it and those it is shared with, the creator included. It is one thing to do for all of them: whoever does it, it is done. */
  private: boolean
  /** Whoever does it is to say what was done, or to show it in a photo. */
  told: boolean
  /** Who is to do it, each for themselves. With nobody in it, it is for every employee. On a private one: who it is shared with, if anybody. */
  staff: ID[]
  every: Every
  days: number[]
  /** The day it is due, or first due. */
  starts_on: Day
  /** The last day it can be due, for one that comes round again. */
  ends_on: Day | null
  /** Whoever was added after it had begun, and the day they were. */
  since: Record<ID, Day>
  photo: boolean
  /** The bonus that is only paid once it has been signed off. */
  bonus_id: ID | null
  /** Or what it pays by itself, each time it is signed off. */
  pence: number
  paid_by: PaidBy
  paid_how: string
  /** Who asked for it, and signs it off. */
  by_id: ID | null
}
/** What somebody says about one of their tasks, for the day it is due. */
export interface Done extends Row {
  todo_id: ID
  staff_id: ID
  due_on: Day
  said: 'done' | 'not'
  note: string
  said_at: Moment
}
/** A sign-off, by whoever asked for it or by the creator, or that it has been sent back. */
export interface Pass extends Row {
  todo_id: ID
  staff_id: ID
  due_on: Day
  passed: boolean
  reply: string
  ticked_at: Moment
  by_id: ID | null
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
export type ItemState = 'new' | 'good' | 'fair' | 'worn'
/** One thing that somebody has been handed. */
export interface HandedItem {
  id: ID
  name: string
  /** Its serial number, or whatever else it is told apart by. */
  ident: string
  qty: number
  state: ItemState
  note: string
  given_on: Day | null
  /** The day it was handed back. */
  back_on: Day | null
  /** The same thing under Vehicles & equipment, where it is there. */
  kit_id: ID | null
}
/** What somebody has been handed, to be signed for. There is a new one each time it changes after it has been signed. */
export interface Handover extends Row {
  staff_id: ID
  items: HandedItem[]
  /** What they put their name to. */
  words: string
  /** Goes up as what is on it changes, so that nobody signs for something other than what they were shown. */
  rev: number
  query: string
  signed_name: string
  signed_rev: number | null
  signed_at: Moment | null
  /** Whose sign-in it was signed on. */
  signed_by: ID | null
  sign_id: ID | null
  by_id: ID | null
}
export type CostKind = 'mileage' | 'parking' | 'fuel' | 'materials' | 'tools' | 'food' | 'stay' | 'other'
export interface Cost extends Row {
  staff_id: ID
  kind: CostKind
  on_day: Day
  pence: number
  /** As much of it as was VAT. Nothing: nobody has said. */
  vat_pence: number | null
  miles: number | null
  job_id: ID | null
  /** Paid back all the same, and not added to what the job has cost: what was bought is priced on the job by itself. Only ever said of materials. */
  record_only: boolean
  note: string
  file_id: ID | null
  pages: ID[]
  state: 'asked' | 'agreed' | 'declined' | 'paid'
  reply: string
  decided_at: Moment | null
  /** The day it was paid back. Nothing, for one that was before this was kept. */
  paid_on: Day | null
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
  /** With a status: what it was before, and how often somebody had had to go back by then. */
  was: Status | null
  returns: number | null
}

/** One line of a quote. */
export interface QuoteLine {
  id: ID
  words: string
  qty: number
  /** What one of them is, before VAT. Less than nothing is a discount. */
  pence: number
}
export type QuoteState = 'draft' | 'sent' | 'accepted' | 'declined'
/** A price for a customer that is written here. Accepted, it becomes a job. Only the creator ever sees one. */
export interface Quote extends Row {
  number: string
  /** The number of the job that it is for, or that it would be: everything about a job goes by that, here and in EProject. */
  job_no: string
  client_id: ID | null
  title: string
  about: string
  /** Where it is to be done. Empty: where the client is. */
  address: string
  postcode: string
  lines: QuoteLine[]
  /** As they are for a job (Money). */
  vat_rate: number | null
  reverse_rate: number | null
  made_on: Day
  /** The last day that the price holds. */
  until_on: Day | null
  terms: string
  state: QuoteState
  sent_on: Day | null
  /** The day that it was accepted, or declined. */
  decided_on: Day | null
  /** The job that it became. */
  job_id: ID | null
  by_id: ID | null
}

/** Every table there is, by the name it has here. In the database each starts with cp_. */
export interface Tables {
  settings: Settings
  staff: Staff
  people: Person
  pay: Pay
  rates: Rate
  clients: Client
  client_notes: ClientNote
  jobs: Job
  money: Money
  payments: Payment
  charges: Charge
  tasks: Task
  scenes: Scene
  visits: Visit
  times: Time
  notes: Note
  files: Filed
  bills: Bill
  materials: Material
  certs: Cert
  links: Link
  leave: Leave
  bonuses: Bonus
  targets: Target
  counts: Count
  answers: Answer
  ticks: Ticked
  awards: Award
  withheld: Withheld
  reviews: Review
  todos: Todo
  dones: Done
  passes: Pass
  posts: Post
  seen: Seen
  quals: Qual
  kit: Kit
  handovers: Handover
  costs: Cost
  alerts: Alert
  log: Logged
  quotes: Quote
}
export type Table = keyof Tables
export type All = { [T in Table]: Record<ID, Tables[T]> }

export const TABLES: Table[] = ['settings', 'staff', 'people', 'pay', 'rates', 'clients', 'client_notes', 'jobs', 'money', 'payments', 'charges', 'tasks', 'scenes', 'visits', 'times', 'notes', 'files', 'bills', 'materials', 'certs', 'links', 'leave', 'bonuses', 'targets', 'counts', 'answers', 'ticks', 'awards', 'withheld', 'reviews', 'todos', 'dones', 'passes', 'posts', 'seen', 'quals', 'kit', 'handovers', 'costs', 'alerts', 'log', 'quotes']
/** The ones that came later. An account that has not been brought up to date has none of them, and nothing is sent to it for them. */
export const LATER: Table[] = ['payments', 'links', 'answers', 'ticks']
/** And the columns. */
export const LATER_IN: Partial<Record<Table, string[]>> = { money: ['vat_pence'], files: ['for_id'], certs: ['client_id', 'superseded'], bonuses: ['checks'], jobs: ['filed'] }
/** And the ones that came after those, with an update of their own. */
export const NEWEST: Table[] = ['todos', 'dones', 'passes', 'handovers']
/** And after those: jobs that are charged by the hour, with an invoice for each part of the work. */
export const HOURLY: Table[] = ['charges']
export const HOURLY_IN: Partial<Record<Table, string[]>> = { money: ['basis', 'rate_pence', 'markup', 'vat_rate'] }
/** And after those: rates that hold from a day, notes for the creator alone, and the bonuses that are not to be given in a place of their own. */
export const LATEST: Table[] = ['rates', 'client_notes', 'withheld']
export const LATEST_IN: Partial<Record<Table, string[]>> = { costs: ['vat_pence', 'paid_on'], bonuses: ['off_on'] }
/** What has been added since: to a table, or as a table of its own. An account says by name which of these it has a place for (Pulled.has). */
export type Since = 'record_only' | 'scenes' | 'invoices' | 'own_tasks' | 'ranks' | 'quotes' | 'numbers'
export const SINCE: readonly Since[] = ['record_only', 'scenes', 'invoices', 'own_tasks', 'ranks', 'quotes', 'numbers']
/** The tables that came with one of them. */
export const SINCE_ALL: Partial<Record<Table, Since>> = { quotes: 'quotes' }
/** And the columns that came with each of them. */
export const SINCE_IN: Partial<Record<Table, Partial<Record<Since, readonly string[]>>>> = {
  bills: { record_only: ['record_only'] },
  costs: { record_only: ['record_only'] },
  money: { invoices: ['due_on', 'invoice_words', 'reverse_rate', 'reminded_on', 'papers'], numbers: ['billed_by'] },
  charges: { invoices: ['due_on', 'words', 'reverse_rate', 'reminded_on'] },
  certs: { invoices: ['asked_on'] },
  staff: { ranks: ['above'], numbers: ['papers'] },
  quotes: { numbers: ['job_no'] },
  todos: { own_tasks: ['private', 'told'] },
  files: { own_tasks: ['todo_id'] },
}
export const nothing = (): All => Object.fromEntries(TABLES.map((t) => [t, {}])) as unknown as All

/** How somebody has done: one of these for each person and thing measured, and one with nobody's name for the whole team. */
export interface Measure {
  staff_id: ID | null
  metric: Metric
  value: number
  of: number
}
