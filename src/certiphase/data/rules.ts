// What happens when something is changed: the change itself, and whatever follows from it. Clocking on puts
// a job under way; booking somebody in puts them on the job; a job gets its number.
//
// The database does all of this for real, and is the only one whose word counts. This is so that the screen
// can show it at once, before there has been time to hear back or with no signal at all, and it is what the
// demo runs on.

import { choicesOf } from '../model/choices'
import { paidBy } from '../model/bonus'
import { goesOn, nextAt, numberAt } from '../model/jobs'
import { invoiced } from '../model/charge'
import { owed, paidInFull, pounds } from '../model/money'
import { howOften, peopleFor } from '../model/todos'
import { type Alert, type All, type AsFiled, type Client, type Done, type Handover, type ID, type Job, type Kit, type Pass, type Row, type Table, TABLES, type Tables, type Todo, type Visit } from '../model/types'
import { between, dayOf, short, timeOf, today } from '../model/when'

export interface Who {
  id: ID
  boss: boolean
}
/** One change. `at`: when it was made, so that what follows from it comes out the same however often it is worked out. */
export type Op = { id: string; t: Table; key: ID; at?: string } & ({ do: 'add' | 'set'; row: Record<string, unknown> } | { do: 'del' })

type Bare<T extends Table> = Omit<Tables[T], keyof Row>
const c = choicesOf(undefined)
/** A new one of each, before anything has been put in it: the same as the database starts them with. */
const BLANK: { [T in Table]: () => Bare<T> } = {
  settings: () => ({ job_prefix: 'CP-', job_year: true, job_digits: 4, job_next: 1, job_restart: true, job_counted: new Date().getFullYear(), data: {} }),
  staff: () => ({ name: '', title: '', phone: '', colour: 0, photo: null, boss: false, active: true }),
  people: () => ({ email: '', started_on: null, left_on: null, days: c.day.days, day_start: c.day.start, day_end: c.day.end, break_mins: c.day.break_mins, leave_days: c.leave.days, leave_extra: {}, address: '', postcode: '', kin_name: '', kin_phone: '', kin_is: '', sizes: {} }),
  pay: () => ({ hour_pence: 0, cost_pence: 0, shown: false }),
  clients: () => ({ name: '', kind: 'home', contact: '', phone: '', phone2: '', email: '', address: '', postcode: '', notes: '', archived: false }),
  jobs: () => ({ number: '', title: '', kind: '', status: 'new', urgent: false, client_id: null, site: '', address: '', postcode: '', contact: '', contact_phone: '', access: '', about: '', due_on: null, hours: null, staff: [], returns: 0, eproject: null, finished_at: null, finished_by: null, closed_at: null, filed: null, by_id: null }),
  money: () => ({ basis: 'price', quote_pence: null, rate_pence: null, markup: null, vat_rate: null, invoice_number: '', invoice_pence: null, vat_pence: null, invoiced_on: null, paid_on: null, po_number: '', notes: '' }),
  payments: () => ({ job_id: '', on_day: today(), pence: 0, how: 'bank', note: '', by_id: null }),
  charges: () => ({ job_id: '', on_day: today(), number: '', labour_pence: 0, material_pence: 0, other_pence: 0, other_for: '', vat_pence: 0, by_id: null }),
  tasks: () => ({ job_id: '', text: '', sort: 0, done_at: null, done_by: null, by_id: null }),
  visits: () => ({ job_id: null, kind: 'job', title: '', starts: '', ends: '', all_day: false, staff: [], notes: '', by_id: null }),
  times: () => ({ staff_id: '', job_id: null, kind: 'job', starts: '', ends: null, break_mins: 0, outcome: null, note: '', state: 'open', query: '', agreed_by: null, agreed_at: null }),
  notes: () => ({ job_id: '', text: '', outcome: null, hidden: false, by_id: null }),
  files: () => ({ job_id: null, staff_id: null, kind: 'photo', path: '', thumb: null, name: '', type: '', size: 0, caption: '', hidden: false, must_read: false, for_id: null, by_id: null }),
  bills: () => ({ supplier: '', number: '', dated: null, net_pence: null, vat_pence: null, state: 'new', card: false, note: '', job_id: null, file_id: null, pages: [], by_id: null }),
  materials: () => ({ job_id: '', bill_id: null, name: '', code: '', qty: 1, unit: '', pence: null, state: 'used', by_id: null }),
  certs: () => ({ job_id: null, client_id: null, kind: '', number: '', outcome: null, issued_on: null, next_on: null, file_id: null, eproject: null, superseded: false, by_id: null }),
  links: () => ({ kind: 'client', eproject: '', client_id: null, cert_id: null, said: {} }),
  leave: () => ({ staff_id: '', kind: 'holiday', from_on: '', to_on: '', from_half: false, to_half: false, days: null, note: '', state: 'asked', reply: '', decided_by: null, decided_at: null, file_id: null }),
  bonuses: () => ({ name: '', metric: 'jobs', period: 'month', who: 'each', staff: [], steps: [], pays: 'top', per_pence: 0, paid_by: 'wages', paid_how: '', unit: '', at_least: 0, note: '', icon: '', active: true, sort: 0, checks: [] }),
  targets: () => ({ bonus_id: '', staff_id: '', steps: [] }),
  counts: () => ({ bonus_id: '', staff_id: '', on_day: today(), value: 0, note: '' }),
  answers: () => ({ bonus_id: '', check_id: '', staff_id: '', from_on: today(), said: 'done', note: '', said_at: new Date().toISOString() }),
  ticks: () => ({ bonus_id: '', check_id: '', staff_id: '', from_on: today(), passed: true, reply: '', ticked_at: new Date().toISOString(), by_id: null }),
  awards: () => ({ staff_id: '', bonus_id: null, title: '', note: '', pence: 0, paid_by: 'wages', paid_how: '', from_on: null, to_on: null, paid_on: null, by_id: null }),
  reviews: () => ({ job_id: null, staff: [], stars: 5, text: '', who: '', place: '', on_day: today() }),
  todos: () => ({ title: '', about: '', staff: [], every: 'once', days: [], starts_on: today(), ends_on: null, since: {}, photo: true, bonus_id: null, pence: 0, paid_by: 'wages', paid_how: '', by_id: null }),
  dones: () => ({ todo_id: '', staff_id: '', due_on: today(), said: 'done', note: '', said_at: new Date().toISOString() }),
  passes: () => ({ todo_id: '', staff_id: '', due_on: today(), passed: true, reply: '', ticked_at: new Date().toISOString(), by_id: null }),
  posts: () => ({ title: '', text: '', staff: [], pinned: false, must_read: false, file_id: null, by_id: null }),
  seen: () => ({ what: '', staff_id: '' }),
  quals: () => ({ staff_id: '', name: '', number: '', got_on: null, until_on: null, file_id: null }),
  kit: () => ({ kind: 'tool', name: '', ident: '', staff_id: null, dates: [], note: '', fault: '', fault_by: null, fault_at: null, retired: false }),
  handovers: () => ({ staff_id: '', items: [], words: '', rev: 1, query: '', signed_name: '', signed_rev: null, signed_at: null, signed_by: null, sign_id: null, by_id: null }),
  costs: () => ({ staff_id: '', kind: 'other', on_day: today(), pence: 0, miles: null, job_id: null, note: '', file_id: null, pages: [], state: 'asked', reply: '', decided_at: null }),
  alerts: () => ({ to_id: '', kind: '', title: '', text: '', page: '', ref: null, at: new Date().toISOString(), read_at: null }),
  log: () => ({ job_id: '', by_id: null, what: 'made', detail: '' }),
}
/** These say who made them. */
const SIGNED = new Set<Table>(['jobs', 'payments', 'charges', 'tasks', 'visits', 'notes', 'files', 'bills', 'materials', 'certs', 'ticks', 'awards', 'todos', 'passes', 'handovers', 'posts'])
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
/** A row with nothing missing. One that came from an account that has not been brought up to date is without what came later. */
export const whole = <T extends Table>(t: T, row: Tables[T]): Tables[T] => ({ ...BLANK[t](), ...row }) as Tables[T]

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
/** The same for a task. One that is done once is signed off whatever day it was then due. */
const isPassed = (all: All, d: Told | undefined) => !!d && Object.values(all.passes).some((p) => p.passed && p.todo_id === d.todo_id && p.staff_id === d.staff_id && (p.due_on === d.due_on || all.todos[d.todo_id]?.every === 'once'))
const isTheirs = (t: Todo | undefined, who: ID) => !!t && (!t.staff.length || t.staff.includes(who))
const NOT_YOURS = 'You do not have permission to make that change, so it has been undone.'

/** Why something cannot be done, in the words that the database would use. The demo and the tests go by it: for real the database says so itself. */
export function refusal(all: All, op: Op, me: Who): string | undefined {
  const old = all[op.t][op.key] as never as Record<string, never> | undefined
  if (op.do === 'del' && op.t === 'jobs' && all.jobs[op.key]?.status === 'closed') return 'This job is in the archive. Restore it before deleting it.'
  if (op.do === 'del' && op.t === 'clients' && (Object.values(all.jobs).some((j) => j.client_id === op.key) || Object.values(all.certs).some((c) => c.client_id === op.key))) return 'This client has jobs or certificates on record, so they cannot be deleted. Archive the client instead.'
  if (op.t === 'handovers' && op.do !== 'add') {
    const h = all.handovers[op.key]
    if (h?.signed_at) return op.do === 'del' ? 'A signed equipment list is kept as a record, so it cannot be deleted.' : 'This equipment list has been signed, so it can no longer be changed. Make a new version of it instead.'
    if (h && op.do === 'set' && op.row.sign_id && op.row.signed_rev !== h.rev) return 'This equipment list was changed before it was signed. Check the latest version and sign it again.'
  }
  if (op.t === 'files' && op.do !== 'add' && Object.values(all.handovers).some((h) => h.signed_at && h.sign_id === op.key)) return 'This signature belongs to a signed equipment list, so it can no longer be changed.'
  if (me.boss) return undefined
  if (op.t === 'todos' || op.t === 'passes' || (op.t === 'handovers' && (op.do !== 'set' || all.handovers[op.key]?.staff_id !== me.id))) return NOT_YOURS
  if (op.t === 'dones') {
    const d = { ...old, ...(op.do === 'del' ? {} : op.row) } as never as Tables['dones']
    if (op.do === 'del' || d.staff_id !== me.id || !isTheirs(all.todos[d.todo_id], me.id)) return NOT_YOURS
    if (isPassed(all, d)) return 'This task has been signed off, so it can no longer be changed.'
    if (d.said === 'done' && all.todos[d.todo_id].photo && !Object.values(all.files).some((f) => f.for_id === op.key && f.staff_id === me.id)) return 'This task needs a photo before it can be sent as completed.'
  }
  if (op.t === 'ticks' || op.t === 'payments' || op.t === 'charges' || op.t === 'links') return NOT_YOURS
  if (op.do !== 'add' && ['tasks', 'notes', 'files', 'materials', 'certs', 'bills'].includes(op.t) && old?.job_id && all.jobs[old.job_id]?.status === 'closed') return 'This job has been archived, so its records can no longer be changed. Speak to your manager if something needs correcting.'
  if (op.do !== 'add' && op.t === 'files' && (isTicked(all, old?.for_id ?? null) || isPassed(all, all.dones[old?.for_id ?? '']))) return 'This has been signed off, so its photos can no longer be changed.'
  if (op.t === 'answers' && op.do !== 'del') {
    const a = { ...old, ...op.row } as never as Tables['answers']
    if (Object.values(all.ticks).some((t) => t.passed && sameMark(t, a))) return 'This measure has been signed off, so it can no longer be changed.'
    if (!all.bonuses[a.bonus_id]?.checks.some((c) => c.id === a.check_id && !c.metric)) return 'That measure is no longer part of the bonus scheme.'
  }
  return undefined
}

const firstName = (d: Draft, id: ID | null) => d.all.staff[id ?? '']?.name.trim().split(' ')[0] || 'An employee'
const jobCalled = (j: Job | undefined) => (j ? `${j.number} ${j.title}`.trim() : 'a job')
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
  const noteDown = (job: ID, what: 'made' | 'status' | 'booked' | 'moved' | 'unbooked', detail = '') => {
    if (!aloud || !d.all.jobs[job]) return
    const last = what === 'moved' ? d.list('log').filter((l) => l.job_id === job && (l.what === 'moved' || l.what === 'booked')).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] : undefined
    if (last && last.by_id === me.id && Date.parse(now) - Date.parse(last.created_at) < 600000) d.put('log', { ...last, detail })
    else d.make('log', { job_id: job, by_id: me.id, what, detail })
  }
  /** A job's status, with the dates that go with it. */
  const stand = (id: ID, status: Job['status'], more: Partial<Job> = {}) => {
    const j = d.all.jobs[id]
    if (!j || j.status === status) return
    const done = status === 'finished' || status === 'closed'
    d.change('jobs', id, {
      finished_at: done ? (j.finished_at ?? now) : null,
      finished_by: done ? (j.finished_by ?? me.id) : null,
      closed_at: status === 'closed' ? now : null,
      // said to need another visit by mistake, and put right soon after: nobody had to go back
      returns: status === 'unfinished' ? j.returns + 1 : status === 'finished' && j.status === 'unfinished' && j.returns && d.list('log').some((l) => l.job_id === id && l.what === 'status' && l.detail === 'unfinished' && Date.parse(now) - Date.parse(l.created_at) < 7200000) ? j.returns - 1 : j.returns,
      ...more,
      status,
    })
    noteDown(id, 'status', status)
    if (me.boss) return
    // what they said as they did it goes in with it, rather than in a message of its own
    const told = aloud ? d.list('alerts').filter((a) => a.kind === 'note' && a.ref === id && !a.read_at && Date.parse(now) - Date.parse(a.at) < 300000) : []
    const said = d.list('notes').find((n) => n.job_id === id && n.by_id === me.id && n.outcome === status && told.some((a) => a.text === n.text))?.text
    told.forEach((a) => a.text === said && d.drop('alerts', a.id))
    if (status === 'finished') tellBoss('finished', `${j.number} completed by ${firstName(d, me.id)}`, [j.title, said].filter(Boolean).join(' · '), 'job', id)
    if (status === 'unfinished') tellBoss('unfinished', `${j.number} needs a return visit`, [j.title, said ?? 'another visit is needed'].filter(Boolean).join(' · '), 'job', id)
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
  const didIt = (x: Done) => tellBoss('task', `${firstName(d, x.staff_id)} ${x.said === 'done' ? 'completed' : 'did not complete'}: ${todoCalled(x.todo_id)}`, x.note || (x.said === 'done' ? 'Ready for you to check and sign off' : 'No reason was given'), 'tasks', x.id)
  const passed = (x: Pass) => tell(x.staff_id, 'task', `${x.passed ? 'Signed off' : 'Returned to you'}: ${todoCalled(x.todo_id)}`, x.reply, 'tasks', x.id)
  /** Not told of by itself where it is on the list that they are to sign. */
  const given = (k: Kit) => {
    if (k.staff_id && !d.list('handovers').some((h) => h.staff_id === k.staff_id && h.items.some((i) => i.kit_id === k.id))) tell(k.staff_id, 'kit', `Assigned to you: ${k.name}`, k.ident, 'kit', k.id)
  }
  const held = (x: Handover) => {
    const n = x.items.filter((i) => !i.back_on).length
    return n === 1 ? '1 item' : `${n} items`
  }

  const t = op.t
  const old = from[t][op.key] as Tables[Table] | undefined
  if (op.do === 'del') {
    if (t in GOES_BY) for (const x of goingBy(d.all, t as keyof typeof GOES_BY, op.key)) d.change(x.t, x.id, { [x.box]: null } as never)
    d.drop(t, op.key)
    if (t === 'jobs') {
      for (const x of ['tasks', 'visits', 'notes', 'files', 'materials', 'certs', 'payments', 'charges', 'log'] as const) for (const r of d.list(x)) if (r.job_id === op.key) d.drop(x, r.id)
      d.drop('money', op.key)
      for (const x of ['times', 'bills', 'costs', 'reviews'] as const) for (const r of d.list(x)) if (r.job_id === op.key) d.change(x, r.id, { job_id: null })
      for (const l of d.list('links')) if (l.cert_id && !d.all.certs[l.cert_id]) d.change('links', l.id, { cert_id: null })
    }
    if (t === 'bonuses') for (const x of ['targets', 'counts', 'answers', 'ticks'] as const) for (const r of d.list(x)) if (r.bonus_id === op.key) d.drop(x, r.id)
    if (t === 'bonuses') for (const r of d.list('todos')) if (r.bonus_id === op.key) d.change('todos', r.id, { bonus_id: null })
    if (t === 'todos') for (const x of ['dones', 'passes'] as const) for (const r of d.list(x)) if (r.todo_id === op.key) d.drop(x, r.id)
  } else if (op.do === 'add') {
    const row = { ...BLANK[t](), id: op.key, created_at: now, ...op.row, updated_at: now } as Record<string, unknown>
    if (SIGNED.has(t) && (!row.by_id || !me.boss)) row.by_id = me.id
    if (t === 'jobs' && !row.number) {
      const s = d.list('settings')[0]
      const n = s && nextAt(s, d.list('jobs'))
      row.number = s && n ? numberAt(s, n) : ''
      if (s && n) d.put('settings', { ...s, job_next: n + 1, job_counted: new Date().getFullYear() })
    }
    if (t === 'leave' && !me.boss) row.state = row.kind === 'sick' ? 'agreed' : 'asked'
    if (t === 'times' && !me.boss) Object.assign(row, { state: row.state === 'sent' ? 'sent' : 'open', query: '', agreed_by: null, agreed_at: null })
    if (t === 'times' && row.state === 'agreed') Object.assign(row, { query: '', agreed_by: me.id, agreed_at: now })
    if (t === 'bills' && !me.boss) row.state = 'new'
    if (t === 'answers') row.said_at = now
    if (t === 'ticks' || t === 'passes') row.ticked_at = now
    if (t === 'dones') row.said_at = now
    if (t === 'todos') row.since = {}
    if (t === 'handovers') Object.assign(row, { rev: 1, query: '', signed_name: '', signed_rev: null, signed_at: null, signed_by: null, sign_id: null })
    d.put(t, row as unknown as Tables[Table])
  } else {
    if (!old) return from
    let patch = op.row
    if (t === 'jobs' && !me.boss) patch = 'status' in patch ? { status: patch.status } : {}
    if (t === 'tasks' && 'done_at' in patch) patch = { ...patch, done_by: patch.done_at ? me.id : null }
    if (t === 'answers') patch = { ...patch, said_at: now }
    if (t === 'ticks' || t === 'passes') patch = { ...patch, ticked_at: now }
    if (t === 'dones') patch = { ...patch, said_at: now }
    if (t === 'todos' && patch.staff) {
      const was = peopleFor(from, old as Todo).map((s) => s.id)
      const more = peopleFor(from, { staff: patch.staff as ID[] }).filter((s) => !was.includes(s.id))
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
      stand(op.key, status!, rest.finished_at ? { finished_at: rest.finished_at } : {})
    } else d.change(t, op.key, patch as never)
  }

  // ── what follows ──
  // a job that is put away takes its client's details with it, and gives them up when it is brought back out
  if (t === 'jobs' && d.all.jobs[op.key]) {
    const was = old as Job | undefined
    const is = d.all.jobs[op.key]
    const filed = !putAway(is) ? null : was?.filed && putAway(was) && was.client_id === is.client_id ? was.filed : asFiled(d.all.clients[is.client_id ?? ''])
    if (JSON.stringify(filed) !== JSON.stringify(is.filed ?? null)) d.change('jobs', op.key, { filed })
  }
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
  // a task that pays something by itself: that is given as it is signed off, and taken back with it unless it has been paid
  if (t === 'passes') {
    const x = d.all.passes[op.key] as Pass | undefined
    const todo = x && d.all.todos[x.todo_id]
    const award = d.all.awards[op.key]
    if (!x?.passed && award && !award.paid_on) d.drop('awards', op.key)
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
  // what the company's card has paid for is not waiting to be paid
  if (t === 'bills' && d.all.bills[op.key]?.card && d.all.bills[op.key].state === 'checked') d.change('bills', op.key, { state: 'paid' })
  if (t === 'visits') {
    const was = old as Visit | undefined
    const is = d.all.visits[op.key] as Visit | undefined
    const moved = !!was && !!is && (was.starts !== is.starts || was.ends !== is.ends || was.all_day !== is.all_day || was.job_id !== is.job_id)
    if (is?.job_id && d.all.jobs[is.job_id]) {
      const j = d.all.jobs[is.job_id]
      if (!is.staff.every((s) => j.staff.includes(s))) d.change('jobs', j.id, { staff: [...new Set([...j.staff, ...is.staff])] })
      if (j.status === 'new' || (j.status === 'unfinished' && is.starts > now)) stand(j.id, 'booked')
    }
    if (was?.job_id && (!is || is.job_id !== was.job_id)) {
      const j = d.all.jobs[was.job_id]
      if (j?.status === 'booked' && !d.list('visits').some((v) => v.job_id === j.id)) stand(j.id, j.returns ? 'unfinished' : 'new', { returns: j.returns })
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
      for (const s of was?.staff ?? []) if (!is?.staff.includes(s)) tell(s, 'booked', `${what} removed from your calendar`, `Was ${when(was!)}`, 'calendar', v.id)
    }
  }
  if (t === 'times') {
    const was = old as Tables['times'] | undefined
    const is = d.all.times[op.key] as Tables['times'] | undefined
    const j = is?.job_id ? d.all.jobs[is.job_id] : undefined
    if (is && j) {
      if (!is.ends && (!was || was.job_id !== is.job_id) && (j.status === 'new' || j.status === 'booked' || j.status === 'unfinished')) stand(j.id, 'going')
      const later = d.list('times').some((x) => x.job_id === j.id && x.id !== is.id && x.starts > is.starts && x.outcome)
      if (is.outcome && is.ends && !later && (!was || was.outcome !== is.outcome || !was.ends) && j.status !== 'closed' && j.status !== 'cancelled') {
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
      for (const s of (r as unknown as Job).staff) tell(s, 'job', `You have been assigned to ${(r as unknown as Job).number}`, (r as unknown as Job).title, 'job', op.key)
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
    if (t === 'todos') for (const s of peopleFor(d.all, d.all.todos[op.key])) tell(s.id, 'task', `New task: ${todoCalled(op.key)}`, todoWhen(d.all.todos[op.key]), 'tasks', op.key)
    if (t === 'dones' && !me.boss) didIt(d.all.dones[op.key])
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
    } else if (t === 'leave' && !me.boss && (r.from_on !== o.from_on || r.to_on !== o.to_on)) tellBoss('leave', `${firstName(d, me.id)} ${r.kind === ('sick' as never) ? 'updated a sickness record' : 'changed the dates of a leave request'}`, between(r.from_on, r.to_on), 'leave', op.key)
    if (t === 'answers' && !me.boss && (r.said !== o.said || r.note !== o.note)) answered(d.all.answers[op.key])
    if (t === 'ticks' && (r.passed !== o.passed || r.reply !== o.reply)) ticked(d.all.ticks[op.key])
    if (t === 'todos') {
      const [is, was] = [d.all.todos[op.key], old as Todo]
      const before = peopleFor(from, was).map((s) => s.id)
      const other = (['title', 'about', 'every', 'days', 'starts_on', 'photo'] as const).some((k) => JSON.stringify(is[k]) !== JSON.stringify(was[k]))
      for (const s of peopleFor(d.all, is)) {
        if (!before.includes(s.id)) tell(s.id, 'task', `New task: ${is.title}`, todoWhen(is), 'tasks', is.id)
        else if (other) tell(s.id, 'task', `Task updated: ${is.title}`, todoWhen(is), 'tasks', is.id)
      }
    }
    if (t === 'dones' && !me.boss && (r.said !== o.said || r.note !== o.note)) didIt(d.all.dones[op.key])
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
  return d.all
}

/** What somebody can see of it all: the same as the rules in the database. The creator sees everything but what others have been told. */
export function visibleTo(all: All, me: Who): All {
  const out = { ...all }
  const keep = <T extends Table>(t: T, ok: (r: Tables[T]) => boolean) => {
    out[t] = Object.fromEntries(Object.entries(all[t]).filter(([, r]) => ok(r as Tables[T]))) as All[T]
  }
  keep('alerts', (r) => r.to_id === me.id)
  if (me.boss) return out
  const mine = new Set(Object.values(all.jobs).filter((j) => j.staff.includes(me.id)).map((j) => j.id))
  const clients = new Set([...mine].map((j) => all.jobs[j].client_id))
  const own = (r: { staff_id: ID | null }) => r.staff_id === me.id
  const onJob = (r: { job_id: ID | null }) => !!r.job_id && mine.has(r.job_id)
  const forMe = (r: { staff: ID[] }) => !r.staff.length || r.staff.includes(me.id)
  keep('people', (r) => r.id === me.id)
  keep('pay', (r) => r.id === me.id && r.shown)
  for (const t of ['money', 'payments', 'charges', 'links'] as const) keep(t, () => false)
  const shared = new Set(Object.values(all.bonuses).filter((b) => b.active && b.who === 'team' && forMe(b)).map((b) => b.id))
  for (const t of ['answers', 'ticks'] as const) keep(t, ((r: { staff_id: ID; bonus_id: ID }) => own(r) || shared.has(r.bonus_id)) as never)
  keep('jobs', (r) => mine.has(r.id))
  keep('clients', (r) => clients.has(r.id))
  for (const t of ['tasks', 'materials', 'certs', 'log'] as const) keep(t, onJob as never)
  keep('visits', (r) => r.staff.includes(me.id))
  for (const t of ['times', 'leave', 'targets', 'counts', 'awards', 'seen', 'quals', 'costs', 'dones', 'passes', 'handovers'] as const) keep(t, own as never)
  keep('notes', (r) => !r.hidden && onJob(r))
  keep('files', (r) => !r.hidden && (onJob(r) || own(r) || (!r.job_id && !r.staff_id)))
  keep('bills', (r) => r.by_id === me.id || onJob(r))
  keep('bonuses', (r) => r.active && forMe(r))
  keep('reviews', (r) => r.staff.includes(me.id))
  keep('todos', forMe)
  keep('posts', forMe)
  keep('kit', (r) => !r.retired)
  return out
}
export const tableList = TABLES
