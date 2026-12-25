// What happens when something is changed: the change itself, and whatever follows from it. Clocking on puts
// a job under way; booking somebody in puts them on the job; a job gets its number.
//
// The database does all of this for real, and is the only one whose word counts. This is so that the screen
// can show it at once, before there has been time to hear back or with no signal at all, and it is what the
// demo runs on.

import { choicesOf } from '../model/choices'
import { paidBy } from '../model/bonus'
import { goesOn, nextNumber } from '../model/jobs'
import { pounds } from '../model/money'
import { type Alert, type All, type ID, type Job, type Row, type Table, TABLES, type Tables, type Visit } from '../model/types'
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
  jobs: () => ({ number: '', title: '', kind: '', status: 'new', urgent: false, client_id: null, site: '', address: '', postcode: '', contact: '', contact_phone: '', access: '', about: '', due_on: null, hours: null, staff: [], returns: 0, eproject: null, finished_at: null, finished_by: null, closed_at: null, by_id: null }),
  money: () => ({ quote_pence: null, invoice_number: '', invoice_pence: null, invoiced_on: null, paid_on: null, po_number: '', notes: '' }),
  tasks: () => ({ job_id: '', text: '', sort: 0, done_at: null, done_by: null, by_id: null }),
  visits: () => ({ job_id: null, kind: 'job', title: '', starts: '', ends: '', all_day: false, staff: [], notes: '', by_id: null }),
  times: () => ({ staff_id: '', job_id: null, kind: 'job', starts: '', ends: null, break_mins: 0, outcome: null, note: '', state: 'open', query: '', agreed_by: null, agreed_at: null }),
  notes: () => ({ job_id: '', text: '', outcome: null, hidden: false, by_id: null }),
  files: () => ({ job_id: null, staff_id: null, kind: 'photo', path: '', thumb: null, name: '', type: '', size: 0, caption: '', hidden: false, must_read: false, by_id: null }),
  bills: () => ({ supplier: '', number: '', dated: null, net_pence: null, vat_pence: null, state: 'new', card: false, note: '', job_id: null, file_id: null, pages: [], by_id: null }),
  materials: () => ({ job_id: '', bill_id: null, name: '', code: '', qty: 1, unit: '', pence: null, state: 'used', by_id: null }),
  certs: () => ({ job_id: '', kind: '', number: '', outcome: null, issued_on: null, next_on: null, file_id: null, eproject: null, by_id: null }),
  leave: () => ({ staff_id: '', kind: 'holiday', from_on: '', to_on: '', from_half: false, to_half: false, days: null, note: '', state: 'asked', reply: '', decided_by: null, decided_at: null, file_id: null }),
  bonuses: () => ({ name: '', metric: 'jobs', period: 'month', who: 'each', staff: [], steps: [], pays: 'top', per_pence: 0, paid_by: 'wages', paid_how: '', unit: '', at_least: 0, note: '', icon: '', active: true, sort: 0 }),
  targets: () => ({ bonus_id: '', staff_id: '', steps: [] }),
  counts: () => ({ bonus_id: '', staff_id: '', on_day: today(), value: 0, note: '' }),
  awards: () => ({ staff_id: '', bonus_id: null, title: '', note: '', pence: 0, paid_by: 'wages', paid_how: '', from_on: null, to_on: null, paid_on: null, by_id: null }),
  reviews: () => ({ job_id: null, staff: [], stars: 5, text: '', who: '', place: '', on_day: today() }),
  posts: () => ({ title: '', text: '', staff: [], pinned: false, must_read: false, file_id: null, by_id: null }),
  seen: () => ({ what: '', staff_id: '' }),
  quals: () => ({ staff_id: '', name: '', number: '', got_on: null, until_on: null, file_id: null }),
  kit: () => ({ kind: 'tool', name: '', ident: '', staff_id: null, dates: [], note: '', fault: '', fault_by: null, fault_at: null, retired: false }),
  costs: () => ({ staff_id: '', kind: 'other', on_day: today(), pence: 0, miles: null, job_id: null, note: '', file_id: null, pages: [], state: 'asked', reply: '', decided_at: null }),
  alerts: () => ({ to_id: '', kind: '', title: '', text: '', page: '', ref: null, at: new Date().toISOString(), read_at: null }),
  log: () => ({ job_id: '', by_id: null, what: 'made', detail: '' }),
}
/** These say who made them. */
const SIGNED = new Set<Table>(['jobs', 'tasks', 'visits', 'notes', 'files', 'bills', 'materials', 'certs', 'awards', 'posts'])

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
      returns: status === 'unfinished' ? j.returns + 1 : j.returns,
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

  const t = op.t
  const old = from[t][op.key] as Tables[Table] | undefined
  if (op.do === 'del') {
    d.drop(t, op.key)
    if (t === 'jobs') {
      for (const x of ['tasks', 'visits', 'notes', 'files', 'materials', 'certs', 'log'] as const) for (const r of d.list(x)) if (r.job_id === op.key) d.drop(x, r.id)
      d.drop('money', op.key)
      for (const x of ['times', 'bills', 'costs', 'reviews'] as const) for (const r of d.list(x)) if (r.job_id === op.key) d.change(x, r.id, { job_id: null })
    }
    if (t === 'bonuses') for (const x of ['targets', 'counts'] as const) for (const r of d.list(x)) if (r.bonus_id === op.key) d.drop(x, r.id)
  } else if (op.do === 'add') {
    const row = { ...BLANK[t](), id: op.key, created_at: now, ...op.row, updated_at: now } as Record<string, unknown>
    if (SIGNED.has(t) && (!row.by_id || !me.boss)) row.by_id = me.id
    if (t === 'jobs' && !row.number) {
      const s = d.list('settings')[0]
      row.number = nextNumber(s)
      if (s) d.put('settings', { ...s, job_next: (s.job_year && s.job_restart && s.job_counted !== new Date().getFullYear() ? 1 : s.job_next) + 1, job_counted: new Date().getFullYear() })
    }
    if (t === 'leave' && !me.boss) row.state = row.kind === 'sick' ? 'agreed' : 'asked'
    if (t === 'bills' && !me.boss) row.state = 'new'
    d.put(t, row as unknown as Tables[Table])
  } else {
    if (!old) return from
    let patch = op.row
    if (t === 'jobs' && !me.boss) patch = 'status' in patch ? { status: patch.status } : {}
    if (t === 'tasks' && 'done_at' in patch) patch = { ...patch, done_by: patch.done_at ? me.id : null }
    if (t === 'times' && patch.state === 'agreed') patch = { agreed_by: me.id, agreed_at: now, query: '', ...patch }
    if (t === 'leave' && me.boss && (patch.state === 'agreed' || patch.state === 'declined')) patch = { decided_by: me.id, decided_at: now, ...patch }
    if (t === 'jobs' && 'status' in patch) {
      const { status, ...rest } = patch as Partial<Job>
      d.change('jobs', op.key, rest)
      stand(op.key, status!, rest.finished_at ? { finished_at: rest.finished_at } : {})
    } else d.change(t, op.key, patch as never)
  }

  // ── what follows ──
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
    if (t === 'awards') tell(r.staff_id, 'award', `Bonus awarded: ${pounds(r.pence)}`, `${r.title} · ${paidBy(r as never)}`, 'bonus', op.key)
    if (t === 'reviews') (r.staff as ID[]).forEach((s) => tell(s, 'review', `${r.stars}-star review from ${r.who}`, r.text, 'bonus', op.key))
    if (t === 'posts') d.list('staff').forEach((s) => s.active && (!(r.staff as ID[]).length || (r.staff as ID[]).includes(s.id)) && tell(s.id, 'post', r.title || 'New announcement', r.text, 'board', op.key))
    if (t === 'files' && r.staff_id) tell(r.staff_id, 'paper', r.kind === ('payslip' as never) ? 'New payslip' : 'New document', r.name, 'papers', op.key)
  }
  if (aloud && op.do === 'set') {
    const r = d.all[t][op.key] as never as Record<string, never>
    const o = old as never as Record<string, never>
    if ((t === 'leave' || t === 'costs') && r.state !== o.state) {
      const what = t === 'leave' ? 'Leave request' : 'Expense'
      const how = r.state === ('agreed' as never) ? 'approved' : r.state === ('paid' as never) ? 'paid' : 'declined'
      if (me.boss) tell(r.staff_id, t === 'leave' ? 'leave' : 'cost', `${what} ${how}`, [t === 'leave' ? between(r.from_on, r.to_on) : pounds(r.pence), r.reply].filter(Boolean).join(' · '), t, op.key)
      else if (t === 'leave') tellBoss('leave', `${firstName(d, me.id)} cancelled a leave request`, between(r.from_on, r.to_on), 'leave', op.key)
    }
    if (t === 'jobs') for (const s of (r as unknown as Job).staff) if (!(o as unknown as Job).staff.includes(s)) tell(s, 'job', `You have been assigned to ${(r as unknown as Job).number}`, (r as unknown as Job).title, 'job', op.key)
    if (t === 'awards' && r.paid_on && !o.paid_on) tell(r.staff_id, 'award', `Bonus paid: ${pounds(r.pence)}`, `${r.title} · ${paidBy(r as never)}`, 'bonus', op.key)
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
  keep('money', () => false)
  keep('jobs', (r) => mine.has(r.id))
  keep('clients', (r) => clients.has(r.id))
  for (const t of ['tasks', 'materials', 'certs', 'log'] as const) keep(t, onJob as never)
  keep('visits', (r) => r.staff.includes(me.id))
  for (const t of ['times', 'leave', 'targets', 'counts', 'awards', 'seen', 'quals', 'costs'] as const) keep(t, own as never)
  keep('notes', (r) => !r.hidden && onJob(r))
  keep('files', (r) => !r.hidden && (onJob(r) || own(r) || (!r.job_id && !r.staff_id)))
  keep('bills', (r) => r.by_id === me.id || onJob(r))
  keep('bonuses', (r) => r.active && forMe(r))
  keep('reviews', (r) => r.staff.includes(me.id))
  keep('posts', forMe)
  keep('kit', (r) => !r.retired)
  return out
}
export const tableList = TABLES
