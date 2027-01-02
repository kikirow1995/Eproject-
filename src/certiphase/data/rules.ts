// What happens when something is changed: the change itself, and whatever follows from it. Clocking on puts
// a job under way; booking somebody in puts them on the job; a job gets its number.
//
// The database does all of this for real, and is the only one whose word counts. This is so that the screen
// can show it at once, before there has been time to hear back or with no signal at all, and it is what the
// demo runs on.

import { choicesOf } from '../model/choices'
import { paidBy } from '../model/bonus'
import { goesOn, isDone, nextAt, numberAt, numbersIn } from '../model/jobs'
import { invoiced } from '../model/charge'
import { owed, paidInFull, pounds } from '../model/money'
import { quoteNumber } from '../model/quote'
import { below } from '../model/ranks'
import { inTurn, rateOn } from '../model/rates'
import { canChange, canSign, howOften, isAlone, isFor, isTheirsToSign, peopleFor } from '../model/todos'
import { type Alert, type All, type AsFiled, type Bonus, type Client, type Cost, type Done, type Handover, type ID, type Job, type Kit, type Logged, type Moment, type Pass, type Rate, type Row, type Scene, type Status, type Table, TABLES, type Tables, type Time, type Todo, type Visit, type Withheld } from '../model/types'
import { between, dayOf, short, timeOf, today } from '../model/when'

export interface Who {
  id: ID
  boss: boolean
  /** Can make quotes and invoices, and is not the creator: an engineer who has EProject as well. */
  papers?: boolean
}
/** One change. `at`: when it was made, so that what follows from it comes out the same however often it is worked out. */
export type Op = { id: string; t: Table; key: ID; at?: string } & ({ do: 'add' | 'set'; row: Record<string, unknown> } | { do: 'del' })

type Bare<T extends Table> = Omit<Tables[T], keyof Row>
const c = choicesOf(undefined)
/** A new one of each, before anything has been put in it: the same as the database starts them with. */
const BLANK: { [T in Table]: () => Bare<T> } = {
  settings: () => ({ job_prefix: 'CP-', job_year: true, job_digits: 4, job_next: 1, job_restart: true, job_counted: new Date().getFullYear(), data: {} }),
  staff: () => ({ name: '', title: '', phone: '', colour: 0, photo: null, boss: false, active: true, above: null, papers: true }),
  people: () => ({ email: '', started_on: null, left_on: null, days: c.day.days, day_start: c.day.start, day_end: c.day.end, break_mins: c.day.break_mins, leave_days: c.leave.days, leave_extra: {}, address: '', postcode: '', kin_name: '', kin_phone: '', kin_is: '', sizes: {} }),
  pay: () => ({ hour_pence: 0, cost_pence: 0, shown: false }),
  rates: () => ({ staff_id: '', from_on: today(), hour_pence: 0, cost_pence: 0 }),
  clients: () => ({ name: '', kind: 'home', contact: '', phone: '', phone2: '', email: '', address: '', postcode: '', notes: '', archived: false }),
  client_notes: () => ({ notes: '' }),
  jobs: () => ({ number: '', title: '', kind: '', status: 'new', urgent: false, client_id: null, site: '', address: '', postcode: '', contact: '', contact_phone: '', access: '', about: '', due_on: null, hours: null, staff: [], returns: 0, eproject: null, explain: null, finished_at: null, finished_by: null, closed_at: null, filed: null, by_id: null }),
  money: () => ({ basis: 'price', quote_pence: null, rate_pence: null, markup: null, vat_rate: null, invoice_number: '', invoice_pence: null, vat_pence: null, invoiced_on: null, paid_on: null, po_number: '', notes: '', due_on: null, invoice_words: '', reverse_rate: null, reminded_on: null, papers: [], billed_by: null }),
  payments: () => ({ job_id: '', on_day: today(), pence: 0, how: 'bank', note: '', by_id: null }),
  charges: () => ({ job_id: '', on_day: today(), number: '', labour_pence: 0, material_pence: 0, other_pence: 0, other_for: '', vat_pence: 0, due_on: null, words: '', reverse_rate: null, reminded_on: null, by_id: null }),
  tasks: () => ({ job_id: '', text: '', sort: 0, done_at: null, done_by: null, by_id: null }),
  scenes: () => ({ job_id: '', eproject: '', explain: '', step: '', sort: 0, called: '', say: '', view: 'plan', name: '', words: '', pic: '', w: 4, h: 3, marks: [], photos: [], done_at: null, done_by: null, closed_at: null, ticked_at: null, shut_at: null, to_hear: false }),
  visits: () => ({ job_id: null, kind: 'job', title: '', starts: '', ends: '', all_day: false, staff: [], notes: '', by_id: null }),
  times: () => ({ staff_id: '', job_id: null, kind: 'job', starts: '', ends: null, break_mins: 0, outcome: null, note: '', state: 'open', query: '', agreed_by: null, agreed_at: null }),
  notes: () => ({ job_id: '', text: '', outcome: null, hidden: false, by_id: null }),
  files: () => ({ job_id: null, staff_id: null, kind: 'photo', path: '', thumb: null, name: '', type: '', size: 0, caption: '', hidden: false, must_read: false, for_id: null, todo_id: null, by_id: null }),
  bills: () => ({ supplier: '', number: '', dated: null, net_pence: null, vat_pence: null, state: 'new', card: false, note: '', job_id: null, record_only: false, file_id: null, pages: [], by_id: null }),
  materials: () => ({ job_id: '', bill_id: null, name: '', code: '', qty: 1, unit: '', pence: null, state: 'used', by_id: null }),
  certs: () => ({ job_id: null, client_id: null, kind: '', number: '', outcome: null, issued_on: null, next_on: null, file_id: null, eproject: null, superseded: false, asked_on: null, by_id: null }),
  links: () => ({ kind: 'client', eproject: '', client_id: null, cert_id: null, said: {} }),
  leave: () => ({ staff_id: '', kind: 'holiday', from_on: '', to_on: '', from_half: false, to_half: false, days: null, note: '', state: 'asked', reply: '', decided_by: null, decided_at: null, file_id: null }),
  bonuses: () => ({ name: '', metric: 'jobs', period: 'month', who: 'each', staff: [], steps: [], pays: 'top', per_pence: 0, paid_by: 'wages', paid_how: '', unit: '', at_least: 0, note: '', icon: '', active: true, off_on: null, sort: 0, checks: [] }),
  targets: () => ({ bonus_id: '', staff_id: '', steps: [] }),
  counts: () => ({ bonus_id: '', staff_id: '', on_day: today(), value: 0, note: '' }),
  answers: () => ({ bonus_id: '', check_id: '', staff_id: '', from_on: today(), said: 'done', note: '', said_at: new Date().toISOString() }),
  ticks: () => ({ bonus_id: '', check_id: '', staff_id: '', from_on: today(), passed: true, reply: '', ticked_at: new Date().toISOString(), by_id: null }),
  awards: () => ({ staff_id: '', bonus_id: null, title: '', note: '', pence: 0, paid_by: 'wages', paid_how: '', from_on: null, to_on: null, paid_on: null, by_id: null }),
  withheld: () => ({ bonus_id: '', staff_id: '', from_on: '' }),
  reviews: () => ({ job_id: null, staff: [], stars: 5, text: '', who: '', place: '', on_day: today() }),
  todos: () => ({ title: '', about: '', private: false, told: false, staff: [], every: 'once', days: [], starts_on: today(), ends_on: null, since: {}, photo: true, bonus_id: null, pence: 0, paid_by: 'wages', paid_how: '', by_id: null }),
  dones: () => ({ todo_id: '', staff_id: '', due_on: today(), said: 'done', note: '', said_at: new Date().toISOString() }),
  passes: () => ({ todo_id: '', staff_id: '', due_on: today(), passed: true, reply: '', ticked_at: new Date().toISOString(), by_id: null }),
  posts: () => ({ title: '', text: '', staff: [], pinned: false, must_read: false, file_id: null, by_id: null }),
  seen: () => ({ what: '', staff_id: '' }),
  quals: () => ({ staff_id: '', name: '', number: '', got_on: null, until_on: null, file_id: null }),
  kit: () => ({ kind: 'tool', name: '', ident: '', staff_id: null, dates: [], note: '', fault: '', fault_by: null, fault_at: null, retired: false }),
  handovers: () => ({ staff_id: '', items: [], words: '', rev: 1, query: '', signed_name: '', signed_rev: null, signed_at: null, signed_by: null, sign_id: null, by_id: null }),
  costs: () => ({ staff_id: '', kind: 'other', on_day: today(), pence: 0, vat_pence: null, miles: null, job_id: null, record_only: false, note: '', file_id: null, pages: [], state: 'asked', reply: '', decided_at: null, paid_on: null }),
  alerts: () => ({ to_id: '', kind: '', title: '', text: '', page: '', ref: null, at: new Date().toISOString(), read_at: null }),
  log: () => ({ job_id: '', by_id: null, what: 'made', detail: '', was: null, returns: null }),
  quotes: () => ({ number: '', job_no: '', client_id: null, title: '', about: '', address: '', postcode: '', lines: [], vat_rate: null, reverse_rate: null, made_on: today(), until_on: null, terms: '', state: 'draft', sent_on: null, decided_on: null, job_id: null, by_id: null }),
}
/** These say who made them. */
const SIGNED = new Set<Table>(['jobs', 'payments', 'charges', 'tasks', 'visits', 'notes', 'files', 'bills', 'materials', 'certs', 'ticks', 'awards', 'todos', 'passes', 'handovers', 'posts', 'quotes'])
/** What goes by something else, and by which of its boxes. It lets go of that once it has been deleted, here and in the account: the link of a client stays, with nobody beside it, so that they are not brought back. */
export const GOES_BY = {
  clients: [['links', 'client_id']],
  certs: [['links', 'cert_id']],
  bills: [['materials', 'bill_id']],
  files: [['certs', 'file_id'], ['bills', 'file_id'], ['costs', 'file_id'], ['leave', 'file_id'], ['posts', 'file_id'], ['quals', 'file_id']],
} as const satisfies { [T in Table]?: readonly (readonly [Table, string])[] }
/** Each thing that goes by it, and the box that says so. */
export const goingBy = (all: All, t: keyof typeof GOES_BY, id: ID): { t: Table; id: ID; box: string }[] =>
  GOES_BY[t].flatMap(([x, box]) => (Object.values(all[x]) as Row[]).filter((r) => (r as unknown as Record<string, unknown>)[box] === id).map((r) => ({ t: x, id: r.id, box })))
/** The messages that are about something, by its own id: they go when it does. */
const TOLD_OF: { [T in Table]?: readonly string[] } = { jobs: ['job', 'finished', 'unfinished', 'note', 'invoice'], quotes: ['quote'], times: ['times'], files: ['paper'], bills: ['bill'], leave: ['leave'], bonuses: ['measure'], answers: ['measure'], ticks: ['measure'], awards: ['award'], reviews: ['review'], todos: ['task'], dones: ['task'], passes: ['task'], posts: ['post'], kit: ['kit'], costs: ['cost'] }
/** A row with nothing missing. One that came from an account that has not been brought up to date is without what came later. */
export const whole = <T extends Table>(t: T, row: Tables[T]): Tables[T] => ({ ...BLANK[t](), ...row }) as Tables[T]
/** What says how much something cost. That is the creator's to know, and whoever's put it in, and everybody's on the job where the creator has said so. */
export const PRICED: { [T in Table]?: readonly string[] } = { bills: ['net_pence', 'vat_pence'], materials: ['pence'] }
/** One that has just come. A price that is not for them to see is left out of it, and where there is none that is said, so the page can tell the one from the other. */
export const arrived = <T extends Table>(t: T, row: Tables[T]): Tables[T] => ({ ...whole(t, row), ...(PRICED[t]?.some((k) => !(k in row)) ? { untold: true } : {}) })

export const newId = (): ID => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)))

/** Everything, with changes being made to it: a table is copied the first time anything in it is touched. */
class Draft {
  all: All
  private mine = new Set<Table>()
  now: string
  constructor(all: All, now: string) {
    this.all = { ...all }
    this.now = now
  }
  private open<T extends Table>(t: T): Record<ID, Tables[T]> {
    if (!this.mine.has(t)) {
      this.all[t] = { ...this.all[t] } as All[T]
      this.mine.add(t)
    }
    return this.all[t] as Record<ID, Tables[T]>
  }
  list<T extends Table>(t: T): Tables[T][] {
    return Object.values(this.all[t]) as Tables[T][]
  }
  put<T extends Table>(t: T, row: Tables[T]) {
    this.open(t)[row.id] = { ...row, updated_at: this.now }
  }
  change<T extends Table>(t: T, id: ID, patch: Partial<Tables[T]>) {
    const had = this.all[t][id] as Tables[T] | undefined
    if (had) this.put(t, { ...had, ...patch })
  }
  drop(t: Table, id: ID) {
    delete this.open(t)[id]
  }
  make<T extends Table>(t: T, row: Partial<Tables[T]>): Tables[T] {
    const made = { id: newId(), created_at: this.now, updated_at: this.now, ...BLANK[t](), ...row } as unknown as Tables[T]
    this.put(t, made)
    return made
  }
}

/** What goes in the archive with a job: who it was for, as they are now. */
export const asFiled = (c: Client | undefined): AsFiled | null => (c ? { name: c.name, kind: c.kind, contact: c.contact, phone: c.phone, phone2: c.phone2, email: c.email, address: c.address, postcode: c.postcode } : null)
/** Jobs that are put away. */
const putAway = (j: Pick<Job, 'status'> | undefined) => j?.status === 'closed' || j?.status === 'cancelled'
const sameMark = (a: { bonus_id: ID; check_id: ID; staff_id: ID; from_on: string }, b: typeof a) => a.bonus_id === b.bonus_id && a.check_id === b.check_id && a.staff_id === b.staff_id && a.from_on === b.from_on
/** Whether the measure that a photo is for has been ticked off. */
const isTicked = (all: All, answer: ID | null) => {
  const a = answer ? all.answers[answer] : undefined
  return !!a && Object.values(all.ticks).some((t) => t.passed && sameMark(t, a))
}
type Told = Pick<Done, 'todo_id' | 'staff_id' | 'due_on'>
/** What has been said back about a task. One that is done once is signed off whatever day it was then due, and a private one whoever did it. */
const passOf = (all: All, d: Told) => Object.values(all.passes).find((p) => p.todo_id === d.todo_id && (all.todos[d.todo_id]?.private || p.staff_id === d.staff_id) && (p.due_on === d.due_on || all.todos[d.todo_id]?.every === 'once'))
const isPassed = (all: All, d: Told | undefined) => !!d && !!passOf(all, d)?.passed
/** The tasks of which somebody sees all that is said and shown: what they have asked for, a private one that they are in on and, for the creator, every one that is not private. */
const isOpenTo = (t: Todo | undefined, me: Who) => !!t && (t.by_id === me.id || (t.private ? t.staff.includes(me.id) : me.boss))
const NOT_YOURS = 'You do not have permission to make that change, so it has been undone.'
const REPLIED = 'Your manager has replied to this, so you can change it but not withdraw it.'
const NOT_BELOW = 'You can only send tasks to people who are below you.'
const ago = (then: Moment, now: Moment) => Date.parse(now) - Date.parse(then)
/** The last time that how a job stands was changed. Of two at the same moment, the one that says how it stands now. */
export const lastChange = (all: All, j: Job): Logged | undefined =>
  Object.values(all.log)
    .filter((l) => l.job_id === j.id && l.what === 'status')
    .sort((a, b) => ago(a.created_at, b.created_at) || Number(b.detail === j.status) - Number(a.detail === j.status))[0]
/**
 * Whether somebody is setting a job back within ten minutes of changing it themselves: to how it stood before that, or, having completed it, to
 * needing another visit after all. Another day put in the calendar for it is not that: somebody does have to go. The database says the same:
 * private.cp_sets_back. `l`: that change.
 */
const setsBack = (all: All, l: Logged | undefined, j: Job, to: Status, me: Who, now: Moment): l is Logged & { returns: number } =>
  !!l && l.detail === j.status && l.returns !== null && ago(l.created_at, now) < 600000 && (l.by_id === me.id || (j.status === 'finished' && j.finished_by === me.id)) && (to === l.was || (j.status === 'finished' && to === 'unfinished')) &&
  (to !== 'booked' || !Object.values(all.visits).some((v) => v.job_id === j.id && ago(l.created_at, v.updated_at) >= 0))

/** The same for a task and what is said of it, which goes by who asked for it as much as by who the creator is. */
function taskRefusal(all: All, op: Op & { t: 'todos' | 'dones' | 'passes' }, me: Who): string | undefined {
  if (op.do === 'del' && !all[op.t][op.key]) return undefined
  if (op.t === 'todos') {
    const old = all.todos[op.key] as Todo | undefined
    if (old && !canChange(all, old, me.id)) return NOT_YOURS
    if (op.do === 'del') return undefined
    const t = { ...BLANK.todos(), ...old, ...op.row } as Todo
    if (t.private || me.boss) return t.private && old && old.by_id !== me.id ? NOT_YOURS : undefined
    if (!t.staff.length) return 'Choose who this task is for.'
    const ids = below(all, me.id)
    return t.staff.some((s) => s !== me.id && !ids.has(s) && !(old && !old.private && old.staff.includes(s))) ? NOT_BELOW : undefined
  }
  const was = all[op.t][op.key] as Done | Pass | undefined
  const x = { ...was, ...(op.do === 'del' ? {} : op.row) } as Done & Pass
  const t = all.todos[x.todo_id] as Todo | undefined
  if (op.t === 'passes') return t && canSign(all, t, me.id) ? undefined : NOT_YOURS
  if (!t || (t.private ? !isOpenTo(t, me) : !me.boss && (x.staff_id !== me.id || (op.do !== 'del' && !isFor(all, t, me.id))))) return NOT_YOURS
  const back = passOf(all, x)
  if (t.private && was && was.staff_id !== x.staff_id && (was as Done).said === 'done' && !(back && !back.passed && back.ticked_at >= (was as Done).said_at)) return `${all.staff[was.staff_id]?.name.trim().split(' ')[0] || 'An employee'} has already completed this task.`
  if (!me.boss && back?.passed) return 'This task has been signed off, so it can no longer be changed.'
  if (op.do === 'del') return me.boss ? undefined : x.staff_id !== me.id ? NOT_YOURS : back ? REPLIED : undefined
  if (x.said !== 'done') return undefined
  const shown = Object.values(all.files).some((f) => f.for_id === op.key && (t.private || f.staff_id === x.staff_id))
  if (t.photo && !shown && !me.boss) return 'This task needs a photo before it can be sent as completed.'
  return t.told && !shown && !x.note?.trim() && !isAlone(t) ? 'Say what was done, or add a photo, before this is sent as completed.' : undefined
}

/** The same for what somebody who is not the creator makes: a quote, or the invoice for a job of theirs. The database says the same: private.cp_money_mine. */
function paperRefusal(all: All, op: Op, me: Who): string | undefined {
  if (!me.papers) return NOT_YOURS
  const mine = (job: unknown) => !!all.jobs[job as ID]?.staff.includes(me.id)
  if (op.t === 'quotes') {
    const q = all.quotes[op.key] as Tables['quotes'] | undefined
    if (q ? q.by_id !== me.id : op.do !== 'add') return q ? NOT_YOURS : undefined
    return op.do !== 'del' && op.row.job_id && !mine(op.row.job_id) ? NOT_YOURS : undefined
  }
  if (op.do === 'del' || !mine(op.key)) return NOT_YOURS
  const m = all.money[op.key] as Tables['money'] | undefined
  if (m?.basis === 'hourly') return 'This job is charged by the hour, so its invoices are made by the creator.'
  if (m?.invoiced_on && m.billed_by !== me.id) return 'Only whoever made this invoice, or the creator, can change it.'
  if (m?.invoiced_on && op.row.invoiced_on === null && Object.values(all.payments).some((p) => p.job_id === op.key)) return 'There is a payment for this invoice, so only the creator can delete it.'
  return undefined
}

/** Why something cannot be done, in the words that the database would use. The demo and the tests go by it: for real the database says so itself. */
export function refusal(all: All, op: Op, me: Who): string | undefined {
  const old = all[op.t][op.key] as never as Record<string, never> | undefined
  if (op.do === 'del' && op.t === 'jobs' && all.jobs[op.key]?.status === 'closed') return 'This job is in the archive. Restore it before deleting it.'
  if (op.do === 'del' && op.t === 'clients' && (Object.values(all.jobs).some((j) => j.client_id === op.key) || Object.values(all.certs).some((c) => c.client_id === op.key))) return 'This client has jobs or certificates on record, so they cannot be deleted. Archive the client instead.'
  if (op.do === 'del' && op.t === 'clients' && Object.values(all.quotes).some((q) => q.client_id === op.key)) return 'This client has quotes on record, so they cannot be deleted. Archive the client instead.'
  if (op.t === 'todos' || op.t === 'dones' || op.t === 'passes') return taskRefusal(all, op as Parameters<typeof taskRefusal>[1], me)
  if (op.t === 'files' && op.do === 'add' && op.row.todo_id) {
    const t = all.todos[op.row.todo_id as ID] as Todo | undefined
    if (!t || (!isFor(all, t, me.id) && !(me.boss && !t.private)) || (t.private && !String(op.row.path).startsWith(`tasks/${t.id}/`))) return 'You do not have permission to add that file.'
  }
  if (op.t === 'staff' && op.do !== 'del' && op.row.above && me.boss && (op.row.above === op.key || below(all, op.key).has(op.row.above as ID)) && !all.staff[op.key]?.boss) return 'Somebody cannot report to a person who is below them.'
  if (op.t === 'handovers' && op.do !== 'add') {
    const h = all.handovers[op.key]
    if (h?.signed_at) return op.do === 'del' ? 'A signed equipment list is kept as a record, so it cannot be deleted.' : 'This equipment list has been signed, so it can no longer be changed. Make a new version of it instead.'
    if (h && op.do === 'set' && op.row.sign_id && op.row.signed_rev !== h.rev) return 'This equipment list was changed before it was signed. Check the latest version and sign it again.'
  }
  if (op.t === 'files' && op.do !== 'add' && Object.values(all.handovers).some((h) => h.signed_at && h.sign_id === op.key)) return 'This signature belongs to a signed equipment list, so it can no longer be changed.'
  if (op.t === 'costs' && op.do !== 'del' && typeof op.row.vat_pence === 'number' && op.row.vat_pence !== old?.vat_pence && op.row.vat_pence > Number(op.row.pence ?? old?.pence ?? 0)) return 'The VAT cannot be more than the amount paid.'
  // they are made, changed and taken away on the build: here they are ticked
  if (op.t === 'scenes' && (op.do !== 'set' || Object.keys(op.row).some((k) => k !== 'done_at' && k !== 'done_by'))) return NOT_YOURS
  if (me.boss) return undefined
  if (op.t === 'rates' || op.t === 'client_notes' || op.t === 'withheld') return NOT_YOURS
  if (op.t === 'quotes' || op.t === 'money') return paperRefusal(all, op, me)
  const now = op.at ?? new Date().toISOString()
  const job = op.t === 'jobs' ? all.jobs[op.key] : undefined
  if (job && op.do === 'set' && op.row.status && op.row.status !== job.status) {
    const to = op.row.status as Status
    if (putAway(job) || (!['going', 'unfinished', 'finished'].includes(to) && !setsBack(all, lastChange(all, job), job, to, me, now))) return 'Only the creator can change that.'
  }
  // gone already, on another device
  if (op.do === 'del' && !old) return undefined
  if (op.t === 'seen' && op.do === 'del' && ago(all.seen[op.key].updated_at, now) > 86400000 && (all.files[all.seen[op.key].what] ?? all.posts[all.seen[op.key].what])?.must_read) return 'You confirmed that you had read this, so that stays on record.'
  if ((op.t === 'handovers' && (op.do !== 'set' || all.handovers[op.key]?.staff_id !== me.id))) return NOT_YOURS
  if (op.t === 'ticks' || op.t === 'payments' || op.t === 'charges' || op.t === 'links') return NOT_YOURS
  if (op.do !== 'add' && ['tasks', 'scenes', 'notes', 'files', 'materials', 'certs', 'bills'].includes(op.t) && old?.job_id && all.jobs[old.job_id]?.status === 'closed') return 'This job has been archived, so its records can no longer be changed. Speak to your manager if something needs correcting.'
  if (op.do !== 'add' && op.t === 'files' && (isTicked(all, old?.for_id ?? null) || isPassed(all, all.dones[old?.for_id ?? '']))) return 'This has been signed off, so its photos can no longer be changed.'
  if (op.t === 'answers') {
    const a = { ...old, ...(op.do === 'del' ? {} : op.row) } as never as Tables['answers']
    const tick = Object.values(all.ticks).find((t) => sameMark(t, a))
    if (tick?.passed) return 'This measure has been signed off, so it can no longer be changed.'
    if (op.do === 'del') return a.staff_id !== me.id ? NOT_YOURS : tick ? REPLIED : undefined
    if (!all.bonuses[a.bonus_id]?.checks.some((c) => c.id === a.check_id && !c.metric)) return 'That measure is no longer part of the bonus scheme.'
  }
  return undefined
}

const firstName = (d: Draft, id: ID | null) => d.all.staff[id ?? '']?.name.trim().split(' ')[0] || 'An employee'
export const jobCalled = (j: Job | undefined) => (j ? `${j.number} ${j.title}`.trim() : 'a job')
const when = (v: Pick<Visit, 'starts' | 'all_day'>) => (v.all_day ? short(dayOf(v.starts)) : `${short(dayOf(v.starts))}, ${timeOf(v.starts)}`)
const same = (a: ID[], b: ID[]) => a.length === b.length && a.every((x) => b.includes(x))

/**
 * Do one thing, and what follows from it. `aloud`: tell people about it as well, and write down what happened
 * to the job. Only the demo does that: for real it is the database that tells them.
 */
export function carry(from: All, op: Op, me: Who, aloud = false, now = new Date().toISOString()): All {
  const d = new Draft(from, now)
  const tell = (to: ID | null, kind: string, title: string, text: string, page: string, ref: ID | null) => {
    if (!aloud || !to || to === me.id) return
    const again = d.list('alerts').find((a) => a.to_id === to && a.kind === kind && a.ref === ref && Date.parse(now) - Date.parse(a.at) < 1200000)
    if (again) d.put('alerts', { ...again, title, text, at: now, read_at: null })
    else d.make('alerts', { to_id: to, kind, title, text, page, ref, at: now } as Partial<Alert>)
  }
  const tellBoss = (kind: string, title: string, text: string, page: string, ref: ID | null) => d.list('staff').forEach((s) => s.boss && s.active && tell(s.id, kind, title, text, page, ref))
  const noteDown = (job: ID, what: Logged['what'], detail = '', more: Partial<Logged> = {}) => {
    // for real the database writes it down. How a job stands is wanted here as well, for something that is taken back before that has come
    if ((!aloud && what !== 'status') || !d.all.jobs[job]) return
    const last = what === 'moved' ? d.list('log').filter((l) => l.job_id === job && (l.what === 'moved' || l.what === 'booked')).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] : undefined
    if (last && last.by_id === me.id && Date.parse(now) - Date.parse(last.created_at) < 600000) d.put('log', { ...last, detail })
    else d.make('log', { ...(aloud ? {} : { id: `${op.id} ${job}` }), job_id: job, by_id: me.id, what, detail, ...more })
  }
  /** What people were told about something goes with it, and so does what they were told about whatever went with that. */
  const drop = (t: Table, id: ID) => {
    const r = d.all[t][id] as (Row & { job_id?: ID | null; staff_id?: ID; bonus_id?: ID; text?: string }) | undefined
    if (!r) return
    d.drop(t, id)
    const kinds = TOLD_OF[t]
    const about = (a: Alert): boolean => {
      if (t === 'notes') return a.kind === 'note' && a.ref === r.job_id && a.text === r.text
      if (t === 'handovers') return a.kind === 'handover' && a.ref === r.staff_id && ago(r.created_at, a.at) >= 0
      if (a.ref === id) return !!kinds?.includes(a.kind)
      // what is done every day is told of once for all of it: that goes with the last of them
      if (a.kind !== 'measure') return false
      if (t === 'answers') return !a.read_at && a.ref === r.staff_id && !d.list('answers').some((x) => x.staff_id === a.ref && x.said === 'done' && isDailyOne(x.bonus_id, x.check_id) && !d.list('ticks').some((k) => k.passed && sameMark(k, x)))
      return t === 'ticks' && a.ref === r.bonus_id && a.to_id === r.staff_id && !d.list('ticks').some((k) => k.bonus_id === r.bonus_id && k.staff_id === r.staff_id && k.passed)
    }
    if (kinds || t === 'notes' || t === 'handovers') for (const a of d.list('alerts')) if (about(a)) d.drop('alerts', a.id)
  }
  /** Something has gone out of the calendar. Those who were on it are told that in place of what they had been told of it. Whoever was taken off it before has been told already, and keeps the last word they had. */
  const visitGone = (v: Visit) => {
    const about = d.list('alerts').filter((a) => a.kind === 'booked' && a.ref === v.id)
    for (const a of about) if (v.staff.includes(a.to_id) || about.some((b) => b.to_id === a.to_id && ago(a.at, b.at) > 0)) d.drop('alerts', a.id)
    for (const s of v.staff) tell(s, 'booked', `${v.job_id ? jobCalled(d.all.jobs[v.job_id]) : v.title || 'Calendar entry'} removed from your calendar`, `Was ${when(v)}`, 'calendar', v.id)
  }
  /** A job's status, with the dates that go with it. `was`: how it was before anything else about it was changed. */
  const stand = (id: ID, status: Status, more: Partial<Job> = {}, was = d.all.jobs[id]) => {
    const j = d.all.jobs[id]
    if (!j || j.status === status) return
    const done = status === 'finished' || status === 'closed'
    const last = lastChange(d.all, j)
    const back = setsBack(d.all, last, j, status, me, now)
    // said to need another visit by mistake, and put right soon after: nobody had to go back
    const slip = () => j.status === 'unfinished' && status === 'finished' && j.returns > 0 && was.returns > (last?.returns ?? was.returns - 1) && d.list('log').some((l) => l.job_id === id && l.what === 'status' && l.detail === 'unfinished' && ago(l.created_at, now) < 7200000)
    d.change('jobs', id, {
      finished_at: done ? (j.finished_at ?? now) : null,
      finished_by: done ? (j.finished_by ?? me.id) : null,
      // today, or the day that the creator says
      closed_at: status === 'closed' ? (j.closed_at ?? now) : null,
      returns: back ? last.returns : status === 'unfinished' ? j.returns + 1 : slip() ? j.returns - 1 : j.returns,
      ...more,
      status,
    })
    // what it is made of on the build is done with it, and is not once it is opened again. The database does the same: private.cp_scenes_shut
    if (done !== (j.status === 'finished' || j.status === 'closed')) for (const s of d.list('scenes')) if (s.job_id === id) d.change('scenes', s.id, { closed_at: done ? (d.all.jobs[id].finished_at ?? now) : null, shut_at: now, to_hear: true })
    noteDown(id, 'status', status, { was: was.status, returns: was.returns })
    if (me.boss) return
    // set back by whoever has just changed it, what the creator has not read of that goes with it, and they were told how it stood before that at the time
    const unread = back ? d.list('alerts').filter((a) => a.kind === was.status && a.ref === id && !a.read_at && ago(last.created_at, a.at) >= 0) : []
    unread.forEach((a) => d.drop('alerts', a.id))
    if (unread.length && status === last?.was) return
    // what they said as they did it goes in with it, rather than in a message of its own
    const told = aloud ? d.list('alerts').filter((a) => a.kind === 'note' && a.ref === id && !a.read_at && Date.parse(now) - Date.parse(a.at) < 300000) : []
    const said = d.list('notes').find((n) => n.job_id === id && n.by_id === me.id && n.outcome === status && told.some((a) => a.text === n.text))?.text
    told.forEach((a) => a.text === said && d.drop('alerts', a.id))
    if (status === 'finished') tellBoss('finished', `${j.number} completed by ${firstName(d, me.id)}`, [j.title, said].filter(Boolean).join(' · '), 'job', id)
    if (status === 'unfinished') tellBoss('unfinished', `${j.number} needs a return visit`, [j.title, said ?? 'another visit is needed'].filter(Boolean).join(' · '), 'job', id)
  }

  /**
   * A time that put a job under way has been taken out, or was for another job all along: with nothing else put down on the job since, it goes back to
   * how it stood, as if that had not been. The database does the same: private.cp_time_off.
   */
  const timeOff = (x: Time) => {
    const j = d.all.jobs[x.job_id ?? '']
    if (j?.status !== 'going') return
    const l = lastChange(d.all, j)
    // something else, or somebody else, had put it under way before that. The clock of a phone can be ahead of the account’s, which put down the two at one moment
    if (l?.detail !== 'going' || !l.was || !['new', 'booked', 'unfinished'].includes(l.was) || (ago(l.created_at, x.created_at) > 0 && l.created_at !== x.updated_at) || (l.by_id !== x.staff_id && l.by_id !== me.id)) return
    const since = (r: { job_id: ID | null; updated_at: Moment }) => r.job_id === j.id && ago(l.created_at, r.updated_at) >= 0
    if (d.list('times').some((y) => y.job_id === j.id && y.id !== x.id && (!y.ends || since(y))) || (['notes', 'files', 'materials', 'certs', 'tasks', 'bills', 'costs'] as const).some((t) => (d.list(t) as { job_id: ID | null; updated_at: Moment }[]).some(since)) || d.list('scenes').some((x) => !!x.ticked_at && since({ job_id: x.job_id, updated_at: x.ticked_at }))) return
    d.drop('log', l.id)
    // booked in, or taken out of the calendar, in the meantime
    const other = d.list('log').some((c) => c.job_id === j.id && (c.what === 'booked' || c.what === 'unbooked') && ago(l.created_at, c.created_at) >= 0)
    d.change('jobs', j.id, { status: !other ? l.was : d.list('visits').some((v) => v.job_id === j.id) ? 'booked' : l.was === 'unfinished' || j.returns > 0 ? 'unfinished' : 'new' })
  }

  const measureCalled = (bonus: ID, check: ID) => d.all.bonuses[bonus]?.checks.find((c) => c.id === check)?.name || 'A measure'
  // one that is done every day says so once, and not again until that has been read: the rest is there to be gone through whenever it suits
  const isDailyOne = (bonus: ID, check: ID) => !!d.all.bonuses[bonus]?.checks.find((c) => c.id === check)?.days?.length
  const unread = (to: ID, ref: ID) => d.list('alerts').some((a) => a.to_id === to && a.kind === 'measure' && a.ref === ref && !a.read_at)
  const answered = (a: Tables['answers']) => {
    const daily = isDailyOne(a.bonus_id, a.check_id)
    if (daily && a.said === 'done') return d.list('staff').forEach((s) => s.boss && s.active && !unread(s.id, a.staff_id) && tell(s.id, 'measure', `${firstName(d, a.staff_id)} has daily measures to sign off`, 'Check them whenever it suits you', 'bonus', a.staff_id))
    tellBoss('measure', `${firstName(d, a.staff_id)} ${a.said === 'done' ? 'completed' : 'did not complete'}: ${measureCalled(a.bonus_id, a.check_id)}${daily ? `, ${short(a.from_on)}` : ''}`, a.note || (a.said === 'done' ? 'Ready for you to check and sign off' : 'No reason was given'), 'bonus', a.id)
  }
  const ticked = (k: Tables['ticks']) => {
    const daily = isDailyOne(k.bonus_id, k.check_id)
    if (daily && k.passed && !k.reply) return void (unread(k.staff_id, k.bonus_id) || tell(k.staff_id, 'measure', 'Daily measures signed off', d.all.bonuses[k.bonus_id]?.name ?? '', 'bonus', k.bonus_id))
    tell(k.staff_id, 'measure', `${k.passed ? 'Signed off' : 'Not signed off'}: ${measureCalled(k.bonus_id, k.check_id)}${daily ? `, ${short(k.from_on)}` : ''}`, k.reply, 'bonus', k.id)
  }

  const todoCalled = (id: ID) => d.all.todos[id]?.title || 'A task'
  const todoWhen = (x: Todo) => (x.every === 'once' ? `Due ${short(x.starts_on)}` : `${howOften(x)}, next due ${short(x.starts_on)}`)
  const byBoss = (x: Todo | undefined) => !x?.by_id || !d.all.staff[x.by_id] || d.all.staff[x.by_id].boss
  const sharedWith = (all: All, x: Todo) => peopleFor(all, x).filter((s) => !x.private || s.id !== x.by_id)
  const newTask = (x: Todo) => (x.private ? `${firstName(d, x.by_id)} shared a task with you` : byBoss(x) ? 'New task' : `New task from ${firstName(d, x.by_id)}`)
  const didIt = (x: Done) => {
    const head = `${firstName(d, x.staff_id)} ${x.said === 'done' ? 'completed' : 'did not complete'}: ${todoCalled(x.todo_id)}`
    const words = x.note || (x.said === 'done' ? 'Ready for you to check and sign off' : 'No reason was given')
    // whoever asked for it is the one who is waiting
    const t = d.all.todos[x.todo_id]
    if (t && (t.private || (!byBoss(t) && isTheirsToSign(d.all, t, t.by_id!) && d.all.staff[t.by_id!].active))) tell(t.by_id, 'task', head, words, 'tasks', x.id)
    else tellBoss('task', head, words, 'tasks', x.id)
  }
  const passed = (x: Pass) => {
    const t = d.all.todos[x.todo_id] as Todo | undefined
    tell(x.staff_id, 'task', `${x.passed ? 'Signed off' : 'Returned to you'}: ${todoCalled(x.todo_id)}`, x.reply, 'tasks', x.id)
    if (t && t.by_id !== x.staff_id && !byBoss(t)) tell(t.by_id, 'task', `${x.passed ? 'Signed off' : 'Returned'} by ${firstName(d, me.id)}: ${t.title}`, x.reply, 'tasks', x.id)
  }
  /** Not told of by itself where it is on the list that they are to sign. */
  const given = (k: Kit) => {
    if (k.staff_id && !d.list('handovers').some((h) => h.staff_id === k.staff_id && h.items.some((i) => i.kit_id === k.id))) tell(k.staff_id, 'kit', `Assigned to you: ${k.name}`, k.ident, 'kit', k.id)
  }
  const held = (x: Handover) => {
    const n = x.items.filter((i) => !i.back_on).length
    return n === 1 ? '1 item' : `${n} items`
  }

  /** A job's number, out of the one series that there is for the jobs and for what may become one. */
  const nextJob = (): string => {
    const s = d.list('settings')[0]
    if (!s) return ''
    const n = nextAt(s, numbersIn(d.all))
    d.put('settings', { ...s, job_next: n + 1, job_counted: new Date().getFullYear() })
    return numberAt(s, n)
  }

  const t = op.t
  const old = from[t][op.key] as Tables[Table] | undefined
  if (op.do === 'del') {
    if (t in GOES_BY) for (const x of goingBy(d.all, t as keyof typeof GOES_BY, op.key)) d.change(x.t, x.id, { [x.box]: null } as never)
    drop(t, op.key)
    if (t === 'clients') d.drop('client_notes', op.key)
    if (t === 'jobs') {
      // what a supplier has charged keeps its scans, for the creator alone
      for (const page of d.list('bills').flatMap((b) => [b.file_id, ...b.pages])) if (page && d.all.files[page]?.job_id === op.key) d.change('files', page, { job_id: null, hidden: true })
      for (const x of ['tasks', 'scenes', 'visits', 'notes', 'files', 'materials', 'certs', 'payments', 'charges', 'log'] as const) for (const r of d.list(x)) if (r.job_id === op.key) drop(x, r.id)
      for (const v of Object.values(from.visits)) if (v.job_id === op.key) visitGone(v)
      d.drop('money', op.key)
      for (const x of ['times', 'bills', 'costs', 'reviews', 'quotes'] as const) for (const r of d.list(x)) if (r.job_id === op.key) d.change(x, r.id, { job_id: null })
      for (const l of d.list('links')) if (l.cert_id && !d.all.certs[l.cert_id]) d.change('links', l.id, { cert_id: null })
    }
    if (t === 'bonuses') for (const x of ['targets', 'counts', 'answers', 'ticks', 'withheld'] as const) for (const r of d.list(x)) if (r.bonus_id === op.key) drop(x, r.id)
    if (t === 'bonuses') for (const r of d.list('todos')) if (r.bonus_id === op.key) d.change('todos', r.id, { bonus_id: null })
    // what they have been awarded for it stays theirs
    if (t === 'todos') for (const x of ['dones', 'passes', 'files'] as const) for (const r of d.list(x)) if (r.todo_id === op.key) drop(x, r.id)
  } else if (op.do === 'add') {
    const row = { ...BLANK[t](), id: op.key, created_at: now, ...op.row, updated_at: now } as Record<string, unknown>
    if (SIGNED.has(t) && (!row.by_id || !me.boss)) row.by_id = me.id
    if (t === 'jobs' && !row.number) row.number = nextJob()
    // with no job yet it has the number that the job will have
    if (t === 'quotes') row.job_no = (d.all.jobs[row.job_id as ID]?.number ?? String(row.job_no ?? '').trim()) || nextJob()
    if (t === 'money') Object.assign(row, me.boss ? {} : { basis: 'price', rate_pence: null, markup: null, vat_rate: null, paid_on: null, notes: '' }, { billed_by: row.invoiced_on ? me.id : null })
    // they were taken off the job before this got through: what they did and what they paid is kept, without it. The database does the same: private.cp_job_of_mine
    if (!me.boss && row.job_id && (t === 'times' || t === 'bills' || t === 'costs') && !d.all.jobs[row.job_id as ID]?.staff.includes(me.id)) row.job_id = null
    if (t === 'leave' && !me.boss) row.state = row.kind === 'sick' ? 'agreed' : 'asked'
    if (t === 'times' && !me.boss) Object.assign(row, { state: row.state === 'sent' ? 'sent' : 'open', query: '', agreed_by: null, agreed_at: null })
    if (t === 'times' && row.state === 'agreed') Object.assign(row, { query: '', agreed_by: me.id, agreed_at: now })
    if (t === 'bills' && !me.boss) row.state = 'new'
    // whether it is part of what the job has cost is the creator's to say
    if ((t === 'bills' || t === 'costs') && !me.boss) row.record_only = false
    if (t === 'answers') row.said_at = now
    if (t === 'ticks' || t === 'passes') row.ticked_at = now
    if (t === 'dones') row.said_at = now
    if (t === 'todos') Object.assign(row, { since: {} }, row.private ? { staff: (row.staff as ID[]).filter((s) => s !== row.by_id) } : {}, me.boss ? {} : { pence: 0, bonus_id: null })
    if (t === 'quotes' && !row.number) row.number = quoteNumber(d.list('quotes'), dayOf(now))
    if (t === 'handovers') Object.assign(row, { rev: 1, query: '', signed_name: '', signed_rev: null, signed_at: null, signed_by: null, sign_id: null })
    d.put(t, row as unknown as Tables[Table])
  } else {
    if (!old) return from
    let patch = op.row
    if (t === 'jobs' && !me.boss) patch = 'status' in patch ? { status: patch.status } : {}
    // counted as a job is said to need another visit. Sent with one that stands as it did, it is nothing new
    if (t === 'jobs' && 'returns' in patch && (patch.status ?? (old as Job).status) === (old as Job).status) patch = Object.fromEntries(Object.entries(patch).filter(([k]) => k !== 'returns'))
    // a price that they were never told of comes back with the rest of the line as none, and that does not take it away
    if (t === 'materials' && !me.boss && patch.pence === null && (old as Tables['materials']).by_id !== me.id) patch = Object.fromEntries(Object.entries(patch).filter(([k]) => k !== 'pence'))
    if ((t === 'bills' || t === 'costs') && !me.boss && 'record_only' in patch) patch = Object.fromEntries(Object.entries(patch).filter(([k]) => k !== 'record_only'))
    if (t === 'quotes' && ('job_id' in patch || 'job_no' in patch)) patch = { ...patch, job_no: (d.all.jobs[(patch.job_id ?? (old as Tables['quotes']).job_id) as ID]?.number ?? String(patch.job_no ?? '').trim()) || (old as Tables['quotes']).job_no }
    if (t === 'money') {
      const m = old as Tables['money']
      if (!me.boss) patch = Object.fromEntries(Object.entries(patch).filter(([k]) => !['basis', 'rate_pence', 'markup', 'vat_rate', 'paid_on', 'notes'].includes(k)))
      if ('invoiced_on' in patch) patch = { ...patch, billed_by: !patch.invoiced_on ? null : m.invoiced_on ? m.billed_by : me.id }
    }
    if (t === 'tasks' && 'done_at' in patch) patch = { ...patch, done_by: patch.done_at ? me.id : null }
    // ticked already, it stays as it was ticked. The database does the same: private.cp_scene_before
    if (t === 'scenes') patch = 'done_at' in patch && !!patch.done_at !== !!(old as Scene).done_at ? { done_at: patch.done_at, done_by: patch.done_at ? me.id : null, ticked_at: now, to_hear: true } : {}
    if (t === 'answers') patch = { ...patch, said_at: now }
    if (t === 'ticks' || t === 'passes') patch = { ...patch, ticked_at: now }
    if (t === 'dones') patch = { ...patch, said_at: now }
    if (t === 'staff' && 'above' in patch) {
      const { above, ...rest } = patch
      patch = me.boss ? { ...rest, above: (old as Tables['staff']).boss || d.all.staff[above as ID]?.boss ? null : above } : rest
    }
    if (t === 'todos') {
      const is = { ...(old as Todo), ...patch } as Todo
      if (!byBoss(is)) patch = { ...patch, pence: 0, bonus_id: null }
      if (is.private) patch = { ...patch, staff: is.staff.filter((s) => s !== is.by_id) }
    }
    if (t === 'todos' && patch.staff && !(patch.private ?? (old as Todo).private) && !(old as Todo).private) {
      const was = peopleFor(from, old as Todo).map((s) => s.id)
      const more = peopleFor(from, { ...(old as Todo), staff: patch.staff as ID[] }).filter((s) => !was.includes(s.id))
      patch = { ...patch, since: { ...(old as Todo).since, ...Object.fromEntries(more.map((s) => [s.id, today()])) } }
    }
    if (t === 'handovers') {
      const h = old as Handover
      if (!me.boss) patch = Object.fromEntries(Object.entries(patch).filter(([k]) => k !== 'items' && k !== 'words'))
      const other = (['items', 'words'] as const).some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(h[k]))
      patch = { ...patch, rev: h.rev + (other ? 1 : 0), ...(other ? { query: '' } : {}), ...(patch.sign_id && patch.signed_name ? { signed_at: now, signed_by: me.id, query: '' } : { signed_name: '', signed_rev: null, sign_id: null }) }
    }
    if (t === 'times' && patch.state) patch = patch.state === 'agreed' ? { agreed_by: me.id, agreed_at: now, query: '', ...patch } : { ...patch, ...(patch.state === 'sent' && !me.boss ? { query: '' } : {}), agreed_by: null, agreed_at: null }
    if (t === 'leave' && me.boss && (patch.state === 'agreed' || patch.state === 'declined')) patch = { decided_by: me.id, decided_at: now, ...patch }
    if (t === 'jobs' && 'status' in patch) {
      const { status, ...rest } = patch as Partial<Job>
      d.change('jobs', op.key, rest)
      stand(op.key, status!, rest.finished_at ? { finished_at: rest.finished_at } : {}, old as Job)
    } else d.change(t, op.key, patch as never)
  }

  // ── what follows ──
  if (t === 'costs' && d.all.costs[op.key]) {
    const [is, was] = [d.all.costs[op.key], old as Cost | undefined]
    // what somebody has changed about their own is to be decided again
    const state = me.boss ? is.state : 'asked'
    const again = me.boss && !!was && state !== was.state && (state === 'agreed' || state === 'declined')
    d.change('costs', op.key, {
      state,
      ...(me.boss ? {} : { reply: '' }),
      decided_at: !me.boss ? null : again ? now : is.decided_at,
      // the amount has been put right by itself, and what was said of the VAT cannot be true of it
      vat_pence: Number(is.vat_pence) > Number(is.pence) ? null : is.vat_pence,
      // today, unless the creator has said another day. An old one that is put back after it was deleted was not paid today
      paid_on: state !== 'paid' ? null : (is.paid_on ?? ((was ? was.state !== 'paid' : dayOf(is.created_at) === dayOf(now)) ? dayOf(now) : null)),
    })
  }
  // the day that a scheme was switched off. One that was off before that was kept has only the day that it was last changed
  if (t === 'bonuses' && d.all.bonuses[op.key]) {
    const [is, was] = [d.all.bonuses[op.key], old as Bonus | undefined]
    const off_on = is.active ? null : (is.off_on ?? dayOf(was && !was.active ? was.updated_at : now))
    if (off_on !== is.off_on) d.change('bonuses', op.key, { off_on })
  }
  // one for each day: the last that was put in is the one that counts. What holds today is on their profile
  if (t === 'rates') {
    const is = d.all.rates[op.key] as Rate | undefined
    for (const r of d.list('rates')) if (is && r.id !== is.id && r.staff_id === is.staff_id && r.from_on === is.from_on) d.drop('rates', r.id)
    for (const who of new Set([(old as Rate | undefined)?.staff_id, is?.staff_id])) {
      const list = inTurn(d.list('rates').filter((r) => r.staff_id === who))
      if (who && d.all.pay[who]) d.change('pay', who, { hour_pence: rateOn(list, today(), 'hour_pence'), cost_pence: rateOn(list, today(), 'cost_pence') })
    }
  }
  if (t === 'withheld') {
    const is = d.all.withheld[op.key] as Withheld | undefined
    for (const r of d.list('withheld')) if (is && r.id !== is.id && r.bonus_id === is.bonus_id && r.staff_id === is.staff_id && r.from_on === is.from_on) d.drop('withheld', r.id)
  }
  // a leaving day that was put in beforehand is the day that they left. Nobody stays clocked in after they have gone
  if (t === 'staff' && old && d.all.staff[op.key].active !== (old as Tables['staff']).active) {
    const { active } = d.all.staff[op.key]
    d.change('people', op.key, { left_on: active ? null : (d.all.people[op.key]?.left_on ?? today()) })
    if (!active) for (const x of d.list('times')) if (x.staff_id === op.key && !x.ends) d.drop('times', x.id)
  }
  // a job that is put away takes its client's details with it, and gives them up when it is brought back out
  if (t === 'jobs' && d.all.jobs[op.key]) {
    const was = old as Job | undefined
    const is = d.all.jobs[op.key]
    const filed = !putAway(is) ? null : was?.filed && putAway(was) && was.client_id === is.client_id ? was.filed : asFiled(d.all.clients[is.client_id ?? ''])
    if (JSON.stringify(filed) !== JSON.stringify(is.filed ?? null)) d.change('jobs', op.key, { filed })
  }
  // whatever goes by a job's number goes by its new one
  if (t === 'jobs' && old && d.all.jobs[op.key]?.number && d.all.jobs[op.key].number !== (old as Job).number) for (const q of d.list('quotes')) if (q.job_id === op.key) d.change('quotes', q.id, { job_no: d.all.jobs[op.key].number })
  // what a job says it has been invoiced for is what its invoices come to
  const jobsOf = [...new Set(t === 'money' ? [op.key] : t === 'payments' || t === 'charges' ? [(old as Tables['payments'] | undefined)?.job_id, (d.all[t][op.key] as Tables['payments'] | undefined)?.job_id] : [])].filter((job): job is ID => !!job && !!d.all.jobs[job])
  if (t === 'charges')
    for (const job of jobsOf) {
      const sent = d.list('charges').filter((x) => x.job_id === job)
      if (!d.all.money[job]) d.make('money', { id: job })
      d.change('money', job, { ...invoiced(sent), paid_on: null })
    }
  // once payments are kept, they are what says whether a job is paid
  if (t === 'payments' || t === 'money' || t === 'charges') {
    for (const job of jobsOf) {
      const paid = d.list('payments').filter((p) => p.job_id === job)
      if (!paid.length && t !== 'payments') continue
      const m = d.all.money[job] ?? d.make('money', { id: job })
      const on = paidInFull(paid, owed(m))
      if (m.paid_on !== on) d.change('money', job, { paid_on: on })
    }
  }
  // a private one is signed off for whoever did it
  if (t === 'passes' && op.do !== 'del') {
    const x = d.all.passes[op.key]
    const did = d.all.todos[x.todo_id]?.private && d.list('dones').filter((y) => y.todo_id === x.todo_id && (y.due_on === x.due_on || d.all.todos[x.todo_id].every === 'once')).sort((a, b) => ago(a.said_at, b.said_at))[0]
    if (did && did.staff_id !== x.staff_id) d.change('passes', x.id, { staff_id: did.staff_id })
  }
  // a task that pays something by itself: that is given as it is signed off, and taken back with it unless it has been paid
  if (t === 'passes') {
    const x = d.all.passes[op.key] as Pass | undefined
    const todo = x && d.all.todos[x.todo_id]
    const award = d.all.awards[op.key]
    if (!x?.passed && award && !award.paid_on) drop('awards', op.key)
    if (x?.passed && !(old as Pass | undefined)?.passed && todo && todo.pence > 0 && !award) {
      d.make('awards', { id: op.key, staff_id: x.staff_id, title: `Task: ${todo.title}`.slice(0, 200), note: todo.every === 'once' ? '' : `Due ${short(x.due_on)}`, pence: todo.pence, paid_by: todo.paid_by, paid_how: todo.paid_how, by_id: x.by_id })
      tell(x.staff_id, 'award', `Bonus awarded: ${pounds(todo.pence)}`, `Task: ${todo.title} · ${paidBy(todo)}`, 'bonus', op.key)
    }
  }
  // the PDF goes where its certificate goes
  if (t === 'certs' && op.do !== 'del') {
    const x = d.all.certs[op.key]
    const f = d.all.files[x?.file_id ?? '']
    if (x && f && !f.staff_id && (f.job_id !== x.job_id || (!x.job_id && !f.hidden))) d.change('files', f.id, { job_id: x.job_id, hidden: !x.job_id })
  }
  // the scans of an invoice go where it goes: to another job, or, where it is on none, to whoever put it in. The database does the same: private.cp_bill_moved
  if (t === 'bills' && op.do === 'set') {
    const [b, was] = [d.all.bills[op.key], (old as Tables['bills']).job_id]
    const theirs = !!b.by_id && !d.all.staff[b.by_id]?.boss
    if (b.job_id !== was)
      for (const id of [b.file_id, ...b.pages]) {
        const f = d.all.files[id ?? '']
        if (f && (f.kind === 'invoice' || f.kind === 'receipt') && f.job_id === was && (was || f.hidden || f.staff_id === b.by_id)) d.change('files', f.id, { job_id: b.job_id, staff_id: b.job_id || !theirs ? null : b.by_id, hidden: b.job_id ? !!was && f.hidden : !theirs })
      }
  }
  // what the company's card has paid for is not waiting to be paid
  if (t === 'bills' && d.all.bills[op.key]?.card && d.all.bills[op.key].state === 'checked') d.change('bills', op.key, { state: 'paid' })
  if (t === 'visits') {
    const was = old as Visit | undefined
    const is = d.all.visits[op.key] as Visit | undefined
    const moved = !!was && !!is && (was.starts !== is.starts || was.ends !== is.ends || was.all_day !== is.all_day || was.job_id !== is.job_id)
    // with only its notes changed, whoever has been taken off the job by hand stays off it
    if (is?.job_id && d.all.jobs[is.job_id] && (!was || moved || !same(was.staff, is.staff))) {
      const j = d.all.jobs[is.job_id]
      if (!is.staff.every((s) => j.staff.includes(s))) d.change('jobs', j.id, { staff: [...new Set([...j.staff, ...is.staff])] })
      if (j.status === 'new' || (j.status === 'unfinished' && is.starts > now)) stand(j.id, 'booked')
    }
    if (was?.job_id && (!is || is.job_id !== was.job_id)) {
      const j = d.all.jobs[was.job_id]
      // one that needed another visit still does, whether or not it was counted as one
      if (j?.status === 'booked' && !d.list('visits').some((v) => v.job_id === j.id)) stand(j.id, j.returns || lastChange(d.all, j)?.was === 'unfinished' ? 'unfinished' : 'new', { returns: j.returns })
    }
    if (aloud && (!was || !is || moved || !same(was.staff, is.staff))) {
      const v = (is ?? was)!
      const names = v.staff.map((s) => firstName(d, s)).join(', ')
      if (v.job_id) noteDown(v.job_id, !was ? 'booked' : !is ? 'unbooked' : 'moved', `${when(v)} · ${names}`)
      const what = v.job_id ? jobCalled(d.all.jobs[v.job_id]) : v.title || 'Calendar entry'
      for (const s of is?.staff ?? []) {
        if (!was?.staff.includes(s)) tell(s, 'booked', what, when(v), 'calendar', v.id)
        else if (moved) tell(s, 'booked', `${what} rescheduled`, `Now ${when(v)}`, 'calendar', v.id)
      }
      if (is) for (const s of was?.staff ?? []) if (!is.staff.includes(s)) tell(s, 'booked', `${what} removed from your calendar`, `Was ${when(was!)}`, 'calendar', v.id)
    }
    if (was && !is) visitGone(was)
  }
  if (t === 'times') {
    const was = old as Tables['times'] | undefined
    const is = d.all.times[op.key] as Tables['times'] | undefined
    if (was && was.job_id !== (is?.job_id ?? null)) timeOff(was)
    const j = is?.job_id ? d.all.jobs[is.job_id] : undefined
    if (is && j) {
      if (!is.ends && (!was || was.job_id !== is.job_id) && (j.status === 'new' || j.status === 'booked' || j.status === 'unfinished')) stand(j.id, 'going')
      const later = d.list('times').some((x) => x.job_id === j.id && x.id !== is.id && x.starts > is.starts && x.outcome)
      // how it stands is not for somebody who has been taken off it to say
      if (is.outcome && is.ends && !later && (me.boss || j.staff.includes(me.id)) && (!was || was.outcome !== is.outcome || !was.ends) && j.status !== 'closed' && j.status !== 'cancelled') {
        const ends = is.ends
        if (is.outcome === 'finished') stand(j.id, 'finished', { finished_at: ends, finished_by: is.staff_id })
        else stand(j.id, goesOn(d.list('visits'), j.id, ends) ? 'going' : 'unfinished')
      }
    }
    if (is?.state === 'sent' && was?.state !== 'sent') tellBoss('times', `${firstName(d, is.staff_id)} submitted a timesheet`, 'Ready for your approval', 'times', is.staff_id)
    if (is?.state === 'queried' && was && was.state !== 'queried') tell(is.staff_id, 'times', 'Query on your timesheet', `${short(dayOf(is.starts))}: ${is.query}`, 'times', is.id)
  }
  if (aloud && op.do === 'add') {
    const r = d.all[t][op.key] as never as Record<string, never>
    const by = firstName(d, me.id)
    if (t === 'jobs') {
      noteDown(op.key, 'made')
      // nobody is told of one that was done before it was put in here
      if (!isDone(r as unknown as Job)) for (const s of (r as unknown as Job).staff) tell(s, 'job', `You have been assigned to ${(r as unknown as Job).number}`, (r as unknown as Job).title, 'job', op.key)
    }
    if (t === 'notes' && !r.hidden) {
      const j = d.all.jobs[r.job_id]
      if (me.boss) j?.staff.forEach((s) => tell(s, 'note', `${by} added a note to ${jobCalled(j)}`, r.text, 'job', j.id))
      else tellBoss('note', `${by} added a note to ${jobCalled(j)}`, r.text, 'job', r.job_id)
    }
    if (t === 'leave') {
      if (!me.boss) tellBoss('leave', r.kind === ('sick' as never) ? `${by} reported sick` : `${by} requested leave`, between(r.from_on, r.to_on), 'leave', op.key)
      else tell(r.staff_id, 'leave', 'Leave has been added for you', between(r.from_on, r.to_on), 'leave', op.key)
    }
    if (t === 'costs' && !me.boss) tellBoss('cost', `${by} submitted an expense`, `${pounds(r.pence)} · ${r.note}`, 'costs', op.key)
    if (t === 'bills' && !me.boss) tellBoss('bill', `${by} added ${r.card ? 'a company card receipt' : 'a supplier invoice'}`, `${r.supplier} · ${pounds(Number(r.net_pence) + Number(r.vat_pence))}`, 'bills', op.key)
    if (t === 'answers' && !me.boss) answered(d.all.answers[op.key])
    if (t === 'ticks') ticked(d.all.ticks[op.key])
    if (t === 'todos') for (const s of sharedWith(d.all, d.all.todos[op.key])) tell(s.id, 'task', `${newTask(d.all.todos[op.key])}: ${todoCalled(op.key)}`, todoWhen(d.all.todos[op.key]), 'tasks', op.key)
    if (t === 'dones') didIt(d.all.dones[op.key])
    if (t === 'passes') passed(d.all.passes[op.key])
    if (t === 'handovers') tell(r.staff_id, 'handover', 'Equipment list to check and sign', held(d.all.handovers[op.key]), 'kit', r.staff_id)
    if (t === 'kit' && r.staff_id) given(d.all.kit[op.key])
    if (t === 'awards') tell(r.staff_id, 'award', `Bonus awarded: ${pounds(r.pence)}`, `${r.title} · ${paidBy(r as never)}`, 'bonus', op.key)
    if (t === 'reviews') (r.staff as ID[]).forEach((s) => tell(s, 'review', `${r.stars}-star review from ${r.who}`, r.text, 'bonus', op.key))
    if (t === 'posts') d.list('staff').forEach((s) => s.active && (!(r.staff as ID[]).length || (r.staff as ID[]).includes(s.id)) && tell(s.id, 'post', r.title || 'New announcement', r.text, 'board', op.key))
    if (t === 'files' && r.staff_id && !r.for_id) tell(r.staff_id, 'paper', r.kind === ('payslip' as never) ? 'New payslip' : 'New document', r.name, 'papers', op.key)
  }
  if (aloud && op.do === 'set') {
    const r = d.all[t][op.key] as never as Record<string, never>
    const o = old as never as Record<string, never>
    if ((t === 'leave' || t === 'costs') && r.state !== o.state) {
      const what = t === 'leave' ? 'Leave request' : 'Expense'
      const how = { agreed: 'approved', paid: 'paid', declined: 'declined' }[r.state as string] ?? 'updated'
      if (me.boss) tell(r.staff_id, t === 'leave' ? 'leave' : 'cost', `${what} ${how}`, [t === 'leave' ? between(r.from_on, r.to_on) : pounds(r.pence), r.reply].filter(Boolean).join(' · '), t, op.key)
      else if (t === 'leave') tellBoss('leave', `${firstName(d, me.id)} cancelled a leave request`, between(r.from_on, r.to_on), 'leave', op.key)
    } else if (t === 'leave' && me.boss && r.state === ('agreed' as never) && (['from_on', 'to_on', 'from_half', 'to_half'] as const).some((k) => r[k] !== o[k])) {
      const l = d.all.leave[op.key]
      tell(l.staff_id, 'leave', l.kind === 'sick' ? 'Your sickness record has been changed' : 'The dates of your leave have changed', [`Now ${between(l.from_on, l.to_on)}${l.from_half || l.to_half ? ', including a half day' : ''}`, l.reply].filter(Boolean).join(' · '), 'leave', op.key)
    } else if (t === 'leave' && !me.boss && (r.from_on !== o.from_on || r.to_on !== o.to_on)) tellBoss('leave', `${firstName(d, me.id)} ${r.kind === ('sick' as never) ? 'updated a sickness record' : 'changed the dates of a leave request'}`, between(r.from_on, r.to_on), 'leave', op.key)
    if (t === 'answers' && !me.boss && (r.said !== o.said || r.note !== o.note)) answered(d.all.answers[op.key])
    if (t === 'ticks' && (r.passed !== o.passed || r.reply !== o.reply)) ticked(d.all.ticks[op.key])
    if (t === 'todos') {
      const [is, was] = [d.all.todos[op.key], old as Todo]
      const before = sharedWith(from, was).map((s) => s.id)
      const other = (['title', 'about', 'every', 'days', 'starts_on', 'photo'] as const).some((k) => JSON.stringify(is[k]) !== JSON.stringify(was[k]))
      for (const s of sharedWith(d.all, is)) {
        if (!before.includes(s.id)) tell(s.id, 'task', `${newTask(is)}: ${is.title}`, todoWhen(is), 'tasks', is.id)
        else if (other) tell(s.id, 'task', `Task updated: ${is.title}`, todoWhen(is), 'tasks', is.id)
      }
      // somebody it is not shared with any more is left with nothing that says what it was
      const about = (a: Alert) => a.kind === 'task' && !!a.ref && (a.ref === is.id || d.all.dones[a.ref]?.todo_id === is.id || d.all.passes[a.ref]?.todo_id === is.id)
      if (is.private) for (const a of d.list('alerts')) if (about(a) && !isFor(d.all, is, a.to_id)) d.drop('alerts', a.id)
    }
    if (t === 'dones' && (r.said !== o.said || r.note !== o.note || r.staff_id !== o.staff_id)) didIt(d.all.dones[op.key])
    if (t === 'passes' && (r.passed !== o.passed || r.reply !== o.reply)) passed(d.all.passes[op.key])
    if (t === 'handovers') {
      const [is, was] = [d.all.handovers[op.key], old as Handover]
      if (is.signed_at && !was.signed_at) {
        tellBoss('handover', `${firstName(d, is.staff_id)} signed their equipment list`, held(is), 'kit', is.staff_id)
        tell(is.staff_id, 'handover', 'Your equipment list has been signed', `${held(is)}, signed in person as ${is.signed_name}`, 'kit', is.staff_id)
      } else if (is.rev !== was.rev) tell(is.staff_id, 'handover', 'Your equipment list has changed', 'Check it and sign it', 'kit', is.staff_id)
      else if (is.query && is.query !== was.query) tellBoss('handover', `${firstName(d, is.staff_id)} has a query about their equipment list`, is.query, 'kit', is.staff_id)
    }
    if (t === 'jobs') for (const s of (r as unknown as Job).staff) if (!(o as unknown as Job).staff.includes(s)) tell(s, 'job', `You have been assigned to ${(r as unknown as Job).number}`, (r as unknown as Job).title, 'job', op.key)
    if (t === 'awards' && r.paid_on && !o.paid_on) tell(r.staff_id, 'award', `Bonus paid: ${pounds(r.pence)}`, `${r.title} · ${paidBy(r as never)}`, 'bonus', op.key)
    if (t === 'kit' && r.staff_id && r.staff_id !== o.staff_id) given(d.all.kit[op.key])
    if (t === 'kit' && r.fault && r.fault !== o.fault) tellBoss('kit', `Fault reported: ${r.name}`, r.fault, 'kit', op.key)
  }
  // the creator is told of what somebody else has made, and not of a quote that has gone again
  if (!me.boss && t === 'quotes' && op.do === 'add') {
    const q = d.all.quotes[op.key]
    tellBoss('quote', `Quote ${q.number} made by ${firstName(d, me.id)}`, [q.job_no, q.title].filter(Boolean).join(' · '), 'documents', q.id)
  }
  if (!me.boss && t === 'money' && d.all.money[op.key]?.invoiced_on && !(old as Tables['money'] | undefined)?.invoiced_on) {
    const j = d.all.jobs[op.key]
    tellBoss('invoice', `Invoice ${d.all.money[op.key].invoice_number || j?.number} made by ${firstName(d, me.id)}`, jobCalled(j), 'job', op.key)
  }
  return d.all
}

/** What somebody can see of it all: the same as the rules in the database. The creator sees everything but what others have been told, and what is private between them. */
export function visibleTo(all: All, me: Who): All {
  const out = { ...all }
  const keep = <T extends Table>(t: T, ok: (r: Tables[T]) => boolean) => {
    out[t] = Object.fromEntries(Object.entries(all[t]).filter(([, r]) => ok(r as Tables[T]))) as All[T]
  }
  keep('alerts', (r) => r.to_id === me.id)
  /** Whether they see all that is said and shown of a task. */
  const openTask = (id: ID | null) => isOpenTo(all.todos[id ?? ''], me)
  if (me.boss) {
    keep('todos', (r) => !r.private || openTask(r.id))
    for (const t of ['dones', 'passes'] as const) keep(t, ((r: Done) => r.staff_id === me.id || openTask(r.todo_id)) as never)
    keep('files', (r) => !r.todo_id || r.staff_id === me.id || openTask(r.todo_id))
    return out
  }
  const mine = new Set(Object.values(all.jobs).filter((j) => j.staff.includes(me.id)).map((j) => j.id))
  const clients = new Set([...mine].map((j) => all.jobs[j].client_id))
  const own = (r: { staff_id: ID | null }) => r.staff_id === me.id
  const onJob = (r: { job_id: ID | null }) => !!r.job_id && mine.has(r.job_id)
  const forMe = (r: { staff: ID[] }) => !r.staff.length || r.staff.includes(me.id)
  /** Without some of what is in each: it is not sent to them at all. */
  const without = <T extends Table>(t: T, not: (r: Tables[T]) => readonly string[]) => {
    out[t] = Object.fromEntries(Object.entries(out[t]).map(([id, r]) => [id, Object.fromEntries(Object.entries(r).filter(([k]) => !not(r as Tables[T]).includes(k)))])) as unknown as All[T]
  }
  keep('people', (r) => r.id === me.id)
  keep('pay', (r) => r.id === me.id && r.shown)
  // one from a day that is still to come is the creator’s to tell them of
  keep('rates', (r) => r.staff_id === me.id && !!all.pay[me.id]?.shown && r.from_on <= today())
  for (const t of ['pay', 'rates'] as const) without(t, () => ['cost_pence'])
  for (const t of ['links', 'client_notes', 'withheld'] as const) keep(t, () => false)
  // what is charged for a job is for whoever makes the quotes and the invoices, and not what the creator has noted of it
  for (const t of ['payments', 'charges'] as const) keep(t, ((r: { job_id: ID }) => !!me.papers && mine.has(r.job_id)) as never)
  keep('money', (r) => !!me.papers && mine.has(r.id))
  without('money', () => ['notes'])
  keep('quotes', (r) => !!me.papers && (r.by_id === me.id || (!!r.job_id && mine.has(r.job_id))))
  out.settings = Object.fromEntries(Object.entries(all.settings).map(([id, s]) => [id, { ...s, data: Object.fromEntries(Object.entries(s.data).filter(([k]) => k !== 'left')) }]))
  const shared = new Set(Object.values(all.bonuses).filter((b) => b.active && b.who === 'team' && forMe(b)).map((b) => b.id))
  for (const t of ['answers', 'ticks'] as const) keep(t, ((r: { staff_id: ID; bonus_id: ID }) => own(r) || shared.has(r.bonus_id)) as never)
  keep('jobs', (r) => mine.has(r.id))
  keep('clients', (r) => !!me.papers || clients.has(r.id))
  for (const t of ['tasks', 'scenes', 'materials', 'certs', 'log'] as const) keep(t, onJob as never)
  keep('visits', (r) => r.staff.includes(me.id))
  for (const t of ['times', 'leave', 'targets', 'counts', 'awards', 'seen', 'quals', 'costs', 'handovers'] as const) keep(t, own as never)
  for (const t of ['dones', 'passes'] as const) keep(t, ((r: Done) => own(r) || openTask(r.todo_id)) as never)
  keep('notes', (r) => !r.hidden && onJob(r))
  const told = Object.values(all.settings).some((s) => s.data.costs_seen)
  // a scan of an invoice or a receipt says what things cost as plainly as the figures do
  const scans = new Set([...Object.values(all.bills).filter((b) => b.by_id === me.id), ...Object.values(all.costs).filter(own)].flatMap((x) => [x.file_id, ...x.pages]))
  keep('files', (r) => !r.hidden && ((onJob(r) && (told || (r.kind !== 'invoice' && r.kind !== 'receipt') || r.by_id === me.id || scans.has(r.id))) || own(r) || openTask(r.todo_id) || (!r.job_id && !r.staff_id)))
  keep('bills', (r) => r.by_id === me.id || onJob(r))
  if (!told) for (const t of ['bills', 'materials'] as const) without(t, (r) => (r.by_id === me.id ? [] : PRICED[t]!.filter((k) => (r as unknown as Record<string, unknown>)[k] !== null)))
  keep('bonuses', (r) => r.active && forMe(r))
  keep('reviews', (r) => r.staff.includes(me.id))
  keep('todos', (r) => r.by_id === me.id || isFor(all, r, me.id))
  keep('posts', forMe)
  keep('kit', (r) => !r.retired)
  return out
}
export const tableList = TABLES
