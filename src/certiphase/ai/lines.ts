// A line about each sort of thing there is, with its reference, as Claude reads it. What an employee may not see never reaches their device, so
// what is here for them is theirs to see. What is left out is left out for everybody: pay, what somebody's time costs, their personal
// details, what the creator has written about a client for themselves, and why anybody is off.

import { bitsOf, isPaper, isSnap } from '../model/archive'
import { standingOf } from '../model/charge'
import type { Invoice, Owing } from '../model/invoice'
import { CLIENT_KIND, COST_KIND, FILE_KIND, KIT_KIND, MATERIAL_STATE, PAY_WAY, TIME_KIND, VISIT_KIND } from '../model/choices'
import { TIME_STATE, worked } from '../model/hours'
import { certName, clientOf, howMany, inOneLine, nextVisit, placeOf, STATUS, town } from '../model/jobs'
import { covers, days as daysSaid, LEAVE, leaveState } from '../model/leave'
import { balance, pounds } from '../model/money'
import { lineSum, quoteSaid, quoteSum, quoteTitle } from '../model/quote'
import { sceneCalled } from '../model/scenes'
import { dueWords, howOften, isAlone, stands, type Turn, wants } from '../model/todos'
import type { All, Bill, Cert, Charge, Client, Cost, Day, Filed, Job, Kit, Leave, LeaveState, Material, Moment, Note, Payment, Post, Quote, Scene, Task, Time, Todo, Visit } from '../model/types'
import { dayOf, daysBetween, lastOn, short, span, timeOf, timesSaid, today } from '../model/when'
import { listOf, useCp } from '../data/store'
import { jobNamed, jobWords, nameOf, namesOf, ref } from './refs'

type Bit = string | number | false | null | undefined
export const bits = (...some: Bit[]): string => some.filter((x) => x !== '' && x !== false && x !== null && x !== undefined).join(' · ')
/** No more than so much of something long, and that there is more of it. */
export const clip = (s: string, most = 300): string => {
  const one = s.trim().replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n')
  return one.length > most ? `${one.slice(0, most).trimEnd()} … (there is more of it)` : one
}
/** The same on one line. */
const flat = (s: string, most = 300) => clip(s.replace(/\s*\n\s*/g, ' / '), most)
/** Tue 5 Jan, and the year where it could be taken for another. */
export const on = (d: Day | null | undefined): string => (d ? `${short(d)}${Math.abs(daysBetween(today(), d)) > 150 ? ` ${d.slice(0, 4)}` : ''}` : 'no date')
const when = (m: Moment) => `${on(dayOf(m))} ${timeOf(m)}`
const boss = () => useCp.getState().me.boss
export const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`

// ── jobs ──

/** How a job is charged and how far that has got. */
export function moneySaid(all: All, j: Job): string {
  const m = all.money[j.id]
  const is = standingOf(all, j.id)
  const left = balance(m, bitsOf(all).payments.get(j.id) ?? [])
  const price = is ? `by the hour, ${pounds(is.sofar.net)} so far${is.due.net > 0 ? `, ${pounds(is.due.net)} of it to invoice` : ''}` : m && m.quote_pence !== null ? `price ${pounds(m.quote_pence)}` : 'no price'
  return [price, m?.paid_on ? 'paid' : left > 0 ? `${pounds(left)} owed` : m?.invoiced_on ? 'invoiced' : is ? '' : 'not invoiced'].filter(Boolean).join(', ')
}
export function jobLine(all: All, j: Job): string {
  const next = nextVisit(Object.values(all.visits), j.id)
  return bits(
    jobWords(all, j), STATUS[j.status].name, j.urgent && 'URGENT', j.due_on && `due ${on(j.due_on)}`, j.finished_at && j.status !== 'cancelled' && !next && `completed ${on(dayOf(j.finished_at))}`,
    next && `next visit ${on(dayOf(next.starts))}${next.all_day ? '' : ` ${timesSaid(next)}`}`, j.staff.length > 0 ? namesOf(all, j.staff) : boss() && 'nobody on it', boss() && moneySaid(all, j),
  )
}
/** `day`: it is under that day already. `own`: it is under its job already. */
export const visitLine = (all: All, v: Visit, { day, own }: { day?: Day; own?: boolean } = {}): string => {
  const j = all.jobs[v.job_id ?? '']
  const c = clientOf(j, all.clients)
  const last = lastOn(v.starts, v.ends)
  return bits(
    `${ref(all, 'visits', v.id)} ${day ? '' : `${on(dayOf(v.starts))} `}${v.all_day ? 'all day' : timesSaid(v, day)}${last > dayOf(v.starts) && v.all_day ? ` until ${on(last)}` : ''}`,
    ...(own && j ? [] : j ? [j.number, j.title || j.kind, c?.name, inOneLine(placeOf(j, c))] : [v.job_id ? 'a job' : [VISIT_KIND[v.kind], v.title].filter(Boolean).join(': ')]), namesOf(all, v.staff), v.notes && flat(v.notes),
  )
}
export const timeLine = (all: All, t: Time, who = false, own = false): string =>
  bits(
    `${ref(all, 'times', t.id)} ${who ? `${nameOf(all, t.staff_id)}, ` : ''}${on(dayOf(t.starts))} ${timeOf(t.starts)} to ${t.ends ? timeOf(t.ends) : 'now, still clocked in'}${t.break_mins ? ` less ${t.break_mins} min` : ''}`,
    span(worked(t)), !own && (t.job_id ? jobNamed(all, t.job_id) : TIME_KIND[t.kind]), t.ends && TIME_STATE[t.state], t.outcome && (t.outcome === 'finished' ? 'left it completed' : 'left it needing another visit'), t.note && `"${flat(t.note, 200)}"`, t.state === 'queried' && `asked: "${flat(t.query, 200)}"`,
  )
export const noteLine = (all: All, n: Note): string => `${ref(all, 'notes', n.id)} ${nameOf(all, n.by_id)}, ${when(n.created_at)}${n.hidden ? ' (private)' : ''}: ${clip(n.text, 1500)}`
export const taskLine = (all: All, t: Task): string => `${ref(all, 'tasks', t.id)} ${t.done_at ? `[done, ${nameOf(all, t.done_by)}]` : '[ ]'} ${flat(t.text)}`
export const sceneLine = (all: All, s: Scene, n: number): string => `${ref(all, 'scenes', s.id)} ${s.done_at ? `[done, ${nameOf(all, s.done_by)}]` : '[ ]'} ${sceneCalled(s, n)}${s.words.trim().length > 110 ? `\n  ${flat(s.words, 900)}` : ''}`

// ── what was bought, and what is charged ──

/** A price on a material is only on an employee's list where the company shows them, or it is their own. */
export const materialLine = (all: All, m: Material): string => {
  const b = m.bill_id ? all.bills[m.bill_id] : undefined
  return bits(`${ref(all, 'materials', m.id)} ${howMany(m)} ${flat(m.name, 160)}`, m.code, MATERIAL_STATE[m.state], m.pence !== null ? `${pounds(m.pence)} each` : m.untold ? '' : 'no price', b && `on ${b.supplier || 'a receipt'} ${b.number}`.trim())
}
export const BILL: Record<Bill['state'], string> = { new: 'To check', checked: 'Checked', paid: 'Paid' }
export const billLine = (all: All, b: Bill, job = true): string =>
  bits(
    `${ref(all, 'bills', b.id)} ${b.supplier || 'No supplier'} ${b.number}`.trim(), on(b.dated ?? dayOf(b.created_at)), b.net_pence === null ? (b.untold ? '' : 'no amount') : `${pounds(Number(b.net_pence) + Number(b.vat_pence))} with ${pounds(b.vat_pence)} VAT`,
    b.card ? 'paid by card' : BILL[b.state], job && (b.job_id ? jobNamed(all, b.job_id) : 'on no job'), b.record_only && 'record only', b.note && `"${flat(b.note, 200)}"`, b.file_id ? '' : 'no picture of it',
  )
export const COST: Record<Cost['state'], string> = { asked: 'Awaiting approval', agreed: 'Approved', declined: 'Declined', paid: 'Paid' }
export const costLine = (all: All, c: Cost, who = true): string =>
  bits(
    `${ref(all, 'costs', c.id)} ${who ? `${nameOf(all, c.staff_id)}, ` : ''}${COST_KIND[c.kind]}`, on(c.on_day), pounds(c.pence), c.kind === 'mileage' && c.miles !== null && many(Number(c.miles), 'mile'), typeof c.vat_pence === 'number' && `${pounds(c.vat_pence)} of it VAT`, COST[c.state],
    c.job_id && jobNamed(all, c.job_id), c.record_only && 'record only', c.note && `"${flat(c.note, 200)}"`, c.reply && `answered: "${flat(c.reply, 200)}"`,
  )
export const chargeLine = (all: All, c: Charge): string =>
  bits(`${ref(all, 'charges', c.id)} Invoice ${c.number || 'with no number'}`, on(c.on_day), `labour ${pounds(c.labour_pence)}`, `materials ${pounds(c.material_pence)}`, Number(c.other_pence) !== 0 && `${Number(c.other_pence) < 0 ? 'discount' : 'other'} ${pounds(c.other_pence)}${c.other_for ? ` for ${flat(c.other_for, 100)}` : ''}`, `VAT ${pounds(c.vat_pence)}`, `${pounds(Number(c.labour_pence) + Number(c.material_pence) + Number(c.other_pence) + Number(c.vat_pence))} in all`)
/** When one is to be paid by, how late that is, and when its customer was last reminded. */
export const payBy = (x: Pick<Invoice, 'due' | 'left' | 'reminded'>): string => {
  const late = daysBetween(x.due, today())
  return x.left > 0 ? `to be paid by ${on(x.due)}${late > 0 ? `, ${many(late, 'day')} overdue` : ''}${x.reminded ? `, last reminded ${on(x.reminded)}` : ''}` : 'paid'
}
export const owingLine = (all: All, x: Owing): string => bits(`Invoice ${x.number || 'with no number'}`, jobNamed(all, x.job), clientOf(all.jobs[x.job], all.clients)?.name, `${pounds(x.left)}${x.left < x.total ? ` of ${pounds(x.total)}` : ''}`, payBy(x))
export const paymentLine = (all: All, p: Payment): string => bits(`${ref(all, 'payments', p.id)} ${Number(p.pence) < 0 ? 'Refund' : 'Payment'} ${pounds(Math.abs(Number(p.pence)))}`, on(p.on_day), PAY_WAY[p.how], p.note && `"${flat(p.note, 200)}"`)

/** `own`: it is under whoever it is for already. */
export const quoteLine = (all: All, q: Quote, own = false): string => {
  const sum = quoteSum(q)
  return bits(
    `${ref(all, 'quotes', q.id)} Quote ${q.number}`, flat(quoteTitle(q), 160), !own && (all.clients[q.client_id ?? '']?.name ?? 'for nobody yet'), `${pounds(sum.net)} before VAT${sum.vat ? `, ${pounds(sum.total)} with it` : sum.reverse ? ', reverse charge' : ', no VAT'}`, quoteSaid(q, today()).name,
    on(q.made_on), q.until_on && (q.state === 'draft' || q.state === 'sent') && `holds until ${on(q.until_on)}`, q.job_id && all.jobs[q.job_id] && `job ${all.jobs[q.job_id].number}`,
  )
}
/** What is on one, line by line. */
export const quoteLines = (q: Quote): string[] => q.lines.map((l) => bits(`${Number(l.qty)} × ${flat(l.words, 400) || (l.pence < 0 ? 'discount' : 'work')}`, `${pounds(l.pence)} each`, Number(l.qty) !== 1 && pounds(lineSum(l))))

// ── the rest ──

export const clientLine = (all: All, c: Client, jobs: number): string => bits(`${ref(all, 'clients', c.id)} ${c.name}`, town(c), CLIENT_KIND[c.kind], c.phone || c.phone2, many(jobs, 'job'), c.archived && 'archived')
/** Who a certificate is for: whoever its job is for, or whoever it is filed under. */
export const ownerOf = (all: All, x: Cert): Client | undefined => (x.job_id ? clientOf(all.jobs[x.job_id], all.clients) : all.clients[x.client_id ?? ''])
export function certLine(all: All, x: Cert, own = false): string {
  const j = all.jobs[x.job_id ?? '']
  const c = ownerOf(all, x)
  const p = j ? placeOf(j, c) : c
  return bits(
    `${ref(all, 'certs', x.id)} ${certName(x)}`, !own && c?.name, !own && p && inOneLine(p), x.issued_on && `issued ${on(x.issued_on)}`, x.outcome, x.next_on && `due again ${on(x.next_on)}${x.next_on < today() && !x.superseded ? ', which has gone' : ''}`, x.superseded && 'superseded', !own && j && j.number,
  )
}
export const halvesOf = (l: Pick<Leave, 'from_on' | 'to_on' | 'from_half' | 'to_half'>): string => (l.from_on === l.to_on ? (covers(l, l.from_on) === 'half' ? 'half of it' : '') : [l.from_half && 'first day is half', l.to_half && 'last day is half'].filter(Boolean).join(', '))
/** How it stands. Sickness is only ever noted, which is a word that gives it away: that is for whoever it is of (leaveState). */
export const LEAVE_SAID: Record<LeaveState, string> = { asked: 'Awaiting approval', agreed: 'Approved', declined: 'Declined', cancelled: 'Cancelled' }
/** Why somebody else is off is between them and whoever they told. Only their own says what it is. */
export function leaveLine(all: All, l: Leave, days: number): string {
  const own = l.staff_id === useCp.getState().me.id
  return bits(
    `${ref(all, 'leave', l.id)} ${own ? '' : `${nameOf(all, l.staff_id)}, `}${l.from_on === l.to_on ? on(l.from_on) : `${on(l.from_on)} to ${on(l.to_on)}`}`, halvesOf(l), daysSaid(days), own && LEAVE[l.kind].name, own ? leaveState(l) : LEAVE_SAID[l.state], own && l.note && `"${flat(l.note, 200)}"`, l.reply && own && `answered: "${flat(l.reply, 200)}"`,
  )
}
/** The day by its name as well, where it is only said as "today" or "tomorrow", or without the day of the week. */
const dueSaid = (t: Turn): string => {
  const words = dueWords(t)
  return words.includes(on(t.due)) ? words : `${words} (${on(t.due)})`
}
/** Who can see a private one, and who asked for what did not come from the creator. */
export function keptSaid(all: All, t: Todo): string {
  const me = useCp.getState().me.id
  if (t.private) return isAlone(t) ? 'private, only they can see it' : `private, ${t.by_id === me ? 'shared' : `from ${nameOf(all, t.by_id)}, shared`} with ${t.staff.map((s) => (s === me ? 'them' : nameOf(all, s))).join(', ')}`
  return t.by_id && t.by_id !== me && !all.staff[t.by_id]?.boss ? `from ${nameOf(all, t.by_id)}` : ''
}
/** What whoever does it has to show for it. */
export const wantSaid = (t: Todo): string => ({ photo: 'asks for a photo', told: 'asks for what was done, in words or a photo', '': '' })[wants(t) ?? '']
export const turnLine = (all: All, t: Turn, who = false): string =>
  bits(
    `${ref(all, 'todos', t.todo.id)} ${flat(t.todo.title, 200)}`, who && nameOf(all, t.who), dueSaid(t), stands(t), t.todo.every !== 'once' && howOften(t.todo), keptSaid(all, t.todo), t.state !== 'met' && wantSaid(t.todo), t.todo.about && `"${flat(t.todo.about, 600)}"`,
    t.done && `${t.done.said === 'done' ? 'done' : 'answered'} by ${nameOf(all, t.done.staff_id)} ${when(t.done.said_at)}${t.done.note ? `: "${flat(t.done.note, 300)}"` : ''}`, t.done && photosOf(all, t.done.id) > 0 && many(photosOf(all, t.done.id), 'photo'), t.pass?.reply && `answered: "${flat(t.pass.reply, 300)}"`,
  )
const photosOf = (all: All, id: string) => listOf(all, 'files').filter((f) => f.for_id === id).length
export const postLine = (all: All, p: Post, seen: string): string => `${bits(`${ref(all, 'posts', p.id)} ${flat(p.title, 200)}`, on(dayOf(p.created_at)), nameOf(all, p.by_id), p.pinned && 'pinned', p.must_read && 'has to be read', p.staff.length > 0 && boss() && `for ${namesOf(all, p.staff)}`, seen)}${p.text.trim() ? `\n  ${flat(p.text, 900)}` : ''}`
export const fileLine = (all: All, f: Filed): string => bits(`${ref(all, 'files', f.id)} ${FILE_KIND[f.kind]}`, f.name && flat(f.name, 120), f.caption && `"${flat(f.caption, 200)}"`, nameOf(all, f.by_id), on(dayOf(f.created_at)))
export const kitLine = (all: All, k: Kit): string =>
  bits(`${ref(all, 'kit', k.id)} ${flat(k.name, 120)}`, KIT_KIND[k.kind], k.ident, k.staff_id ? nameOf(all, k.staff_id) : 'with nobody', ...k.dates.filter((d) => d.on).map((d) => `${d.name} ${d.on < today() ? 'was due' : 'due'} ${on(d.on)}`), k.fault && `FAULT: ${flat(k.fault, 300)}${k.fault_by ? ` (${nameOf(all, k.fault_by)})` : ''}`, k.retired && 'not used any more', k.note && `"${flat(k.note, 200)}"`)
/** The photos on a job by the stage they were taken at, and its documents. */
export function filesOn(all: All, job: string): { photos: Filed[]; papers: Filed[] } {
  const some = [...(bitsOf(all).files.get(job) ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  return { photos: some.filter(isSnap), papers: some.filter(isPaper) }
}
export { when as momentSaid, flat }
