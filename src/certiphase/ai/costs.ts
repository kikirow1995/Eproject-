// What was bought and what was spent, and what goes out to customers and comes in from them. An amount is never counted twice because of
// something done here: where a receipt and the prices of what is on it would both be added to a job, it is said.

import { onNow, takeOut } from '../data/acts'
import { addCharge, dueAfter, firstInvoice, invoiceIt, keptAtFirst, mayKeep, moved, type Paid, sameBill, saveReceipt, usualReverse, vatIn } from '../data/doing'
import { addFile } from '../data/files'
import { MORE_PAGES } from '../data/room'
import { add, change, choicesNow, del, listOf, set, useCp } from '../data/store'
import { bitsOf, isPutAway } from '../model/archive'
import { WANTED } from '../model/buying'
import { boughtFor, isHourly, nextFor, nextNumber, standingOf, sumOf, vatOn } from '../model/charge'
import { COST_KIND, MATERIAL_STATE } from '../model/choices'
import { howMany, onlyChanged } from '../model/jobs'
import { atRate, leftAfter, owed, pounds, rateOf, vatAt, vatOver } from '../model/money'
import type { All, Bill, Cost, CostKind, ID, Job, Material, MaterialState, Money, PayWay } from '../model/types'
import { short, today } from '../model/when'
import type { Did, Doing } from './doing'
import { billLine, chargeLine, costLine, many, materialLine, moneySaid, on, paymentLine } from './lines'
import { shows } from './made'
import { pictures } from './pics'
import { found, job as jobOf, jobHere, jobNamed, nameOf, person, ref, the } from './refs'
import { type Bag, bagOf, box, day, listOf as listSaid, named, need, no, number, oneOf, pence, text, textsOf, yes } from './said'
import { capital, charged, SAME, unless } from './time'

const me = () => useCp.getState().me

/** Which job something was bought for. Not said, it is the one that is open or the one that they are clocked in to, and it can be for none of them. */
function boughtOn(all: All, v: unknown): Job | undefined {
  const said = text(v)
  if (said && /^(none|no job|nothing|no)$/i.test(said)) return undefined
  return said ? jobOf(all, said) : (jobHere(all) ?? all.jobs[onNow(listOf(all, 'times'), me().id)?.job_id ?? ''])
}
/** A day that something was bought on, which is not one that is still to come. */
function boughtDay(v: unknown): string {
  const d = day(v, 'day') ?? today()
  return d > today() ? no(`${capital(on(d))} is still to come: give the date that is on it.`) : d
}
const amount = (v: unknown, what: string) => {
  const p = pence(v, what)
  return p !== undefined && p < 0 ? no(`${what} is not less than nothing.`) : p
}

// ── materials ──

const STATES: MaterialState[] = ['needed', 'ordered', 'got', 'used', 'spare']
/** One of what was bought, as it was said. Just the name of it will do. */
function itemSaid(v: unknown): Partial<Pick<Material, 'name' | 'code' | 'qty' | 'unit' | 'pence' | 'state'>> {
  const x: Bag = typeof v === 'string' ? { name: v } : bagOf(v)
  const qty = number(x.qty, 'qty')
  if (qty !== undefined && qty <= 0) no('qty is how many there are of it, and more than none.')
  const [name, code, unit, state, price] = [box(x, 'name'), box(x, 'code'), box(x, 'unit'), oneOf(x.state, STATES, 'state'), amount(x.price, 'price')]
  return { ...(name === undefined ? {} : { name }), ...(code === undefined ? {} : { code }), ...(unit === undefined ? {} : { unit: /^each$/i.test(unit) ? '' : unit }), ...(qty === undefined ? {} : { qty }), ...(price === undefined ? {} : { pence: price }), ...(state ? { state } : {}) }
}
function putItems(d: Doing, j: ID, items: unknown[], bill: ID | null): ID[] {
  const some = items.map((v) => ({ code: '', unit: '', qty: 1, pence: null, state: 'used' as const, ...itemSaid(v) }))
  if (some.some((m) => !m.name)) no('Each of the items needs a name.')
  const ids = some.map((m) => add('materials', { job_id: j, bill_id: bill, ...m }))
  d.back(() => ids.forEach((id) => del('materials', id)))
  return ids
}
/** What would be in the cost of a job twice: the amount of a receipt, and the prices of what was on it. */
function twice(all: All, j: ID, priced: boolean): string {
  if (!me().boss || !priced) return ''
  const some = boughtFor(all, j).counted.filter((p) => p.t === 'bills' || p.t === 'costs')
  return some.length ? ` ${capital(many(some.length, 'receipt'))} on this job ${some.length === 1 ? 'adds' : 'add'} to what it costs as well: ${some.map((p) => `${ref(all, p.t as 'bills' | 'costs', p.id)} ${p.name}, ${pounds(p.cost)}`).join('; ')}. If these were on ${some.length === 1 ? 'it' : 'one of them'} they are counted twice now: change the receipt to record_only, once they have said so.` : ''
}
function addMaterials(x: Bag, d: Doing): Did {
  const all = d.all()
  const j = boughtOn(all, x.job) ?? no('Say which job they are for, with job.')
  const bill = text(x.id) ? the(all, x.id, 'bills', 'receipt') : undefined
  if (bill && bill.job_id !== j.id) no('That receipt is for another job, or for none.')
  const items = listSaid(x.items)
  if (!items.length) no('Say what was bought, with items.')
  const ids = putItems(d, j.id, items, bill?.id ?? null)
  const now = d.all()
  return {
    text: `On ${jobNamed(all, j.id)}:\n${ids.map((id) => `- ${materialLine(now, now.materials[id])}`).join('\n')}\n${!bill ? twice(now, j.id, ids.some((id) => now.materials[id].pence !== null && ['used', 'got'].includes(now.materials[id].state))) : bill.record_only ? '' : ' They are listed on that receipt, and it is the amount of the receipt that counts.'}${charged(all, now, j.id)}`,
    did: `${ids.length === 1 ? `${howMany(now.materials[ids[0]])} ${now.materials[ids[0]].name}` : many(ids.length, 'material')} on ${j.number}`, made: shows('job', { id: j.id, tab: 'materials' }),
  }
}

// ── receipts, and what they paid for themselves ──

const PAID: Paid[] = ['account', 'card', 'own']
const KINDS = Object.keys(COST_KIND) as CostKind[]
/** How a receipt goes with what its job costs. */
const inCost = (kept: boolean, j: Job | undefined): string => (!me().boss || !j ? '' : kept ? ` It is kept with the job as a record only, so its amount is not added to what the job costs${boughtFor(useCp.getState().all, j.id).counted.some((p) => p.t === 'materials') ? ', where the materials have their own prices' : ''}.` : ' Its amount is added to what the job costs.')
async function addReceipt(x: Bag, d: Doing): Promise<Did> {
  const all = d.all()
  const paid = need(oneOf(x.paid, PAID, 'paid'), 'Say how it was paid for, with paid: account, card or own. Ask them, if they have not said and it is not on the receipt.')
  const own = paid === 'own'
  const j = boughtOn(all, x.job)
  const kind = own ? (oneOf(x.kind, KINDS, 'kind') ?? (j ? 'materials' : 'other')) : 'materials'
  if (kind === 'mileage') no('Mileage has no receipt: put it in as an expense.')
  const total = pence(x.total, 'total')
  const [supplier, number_] = [text(x.supplier) ?? '', text(x.number) ?? '']
  if (own && !(total! > 0)) no('Say how much it came to, with total: it is money to give back.')
  if (!own && !supplier && !textsOf(x.photos).length) no('A receipt needs its supplier, or a picture of it.')
  const said = amount(x.vat, 'vat')
  const vat = own ? (useCp.getState().latest ? (said ?? null) : null) : (said ?? (total === undefined ? null : vatIn(total)))
  if (vatOver(vat, total ?? null)) no('There is more VAT than the whole of it comes to.')
  const on_ = boughtDay(x.day)
  const same = own ? undefined : sameBill(listOf(all, 'bills'), supplier, number_)
  unless(x, [same && `number ${same.number} from ${same.supplier} is there already: ${billLine(all, same)}`])
  const items = listSaid(x.items)
  if (items.length && own) no('What is listed on a receipt goes with a supplier’s. For one paid with their own money, put the materials in by themselves if they are wanted.')
  if (items.length && !j) no('Say which job it is for: what is on it is listed on a job.')
  const pages = (await pictures(d, x.photos)).map((p) => p.blob)
  if (pages.length > 1 + MORE_PAGES) no(`One receipt has up to ${1 + MORE_PAGES} pages.`)
  const may = mayKeep(j?.id ?? null, paid, kind as CostKind)
  const kept = may && (yes(x.record_only) ?? keptAtFirst(j!.id))
  const made = await saveReceipt({ pages, paid, supplier, number: number_, day: on_, total: total ?? null, vat, kind: kind as Exclude<CostKind, 'mileage'>, job: j?.id ?? null, note: text(x.note) ?? '', kept })
  d.back(made.back)
  const ids = items.length ? putItems(d, j!.id, items, made.id) : []
  const now = d.all()
  const line = made.t === 'bills' ? billLine(now, now.bills[made.id]) : costLine(now, now.costs[made.id])
  return {
    text: `${made.t === 'bills' ? 'Put in' : me().boss ? 'Put in as an expense' : 'Sent in to be approved, and given back once it is'}: ${line}.${pages.length ? ` ${capital(many(pages.length, 'picture'))} kept with it.` : ''}${ids.length ? `\nListed on it:\n${ids.map((id) => `- ${materialLine(now, now.materials[id])}`).join('\n')}\n` : ''}${may ? inCost(kept, j) : ''}${!me().boss && made.t === 'bills' ? ' Their manager checks it.' : ''}${!j ? ' It is for no job.' : ''}${total === undefined ? ' It has no amount yet.' : ''}${charged(all, now, j?.id ?? null)}`,
    did: `${own ? 'Expense' : paid === 'card' ? 'Receipt' : 'Supplier invoice'}${total === undefined ? '' : ` of ${pounds(total)}`}${supplier ? ` from ${supplier}` : ''}${j ? ` on ${j.number}` : ''}`,
    made: j && me().boss && !own ? shows('job', { id: j.id, tab: 'materials' }) : shows('costs'),
  }
}
async function addExpense(x: Bag, d: Doing): Promise<Did> {
  const all = d.all()
  const { boss } = me()
  const who = boss && text(x.who) ? person(all, x.who).id : me().id
  const kind = need(oneOf(x.kind, KINDS, 'kind'), 'Say what sort of expense it is, with kind.')
  const far = kind === 'mileage'
  const miles = number(x.miles, 'miles')
  if (far && !(miles! > 0)) no('Say how many miles it was, with miles.')
  const total = far ? atRate(miles!, choicesNow().mile_pence) : pence(x.total, 'total')
  if (!(total! > 0)) no('Say how much it came to, with total.')
  const vat = far || !useCp.getState().latest ? null : (amount(x.vat, 'vat') ?? null)
  if (vatOver(vat, total!)) no('There is more VAT than the whole of it comes to.')
  const j = boughtOn(all, x.job)
  const on_ = boughtDay(x.day)
  const may = mayKeep(j?.id ?? null, 'own', kind)
  const kept = may && (yes(x.record_only) ?? keptAtFirst(j!.id))
  const ids: ID[] = []
  for (const p of await pictures(d, x.photos)) ids.push(await addFile(p.blob, { staff_id: who }, 'receipt'))
  const id = add('costs', { staff_id: who, kind, on_day: on_, pence: total!, vat_pence: vat, miles: far ? miles! : null, job_id: j?.id ?? null, ...(kept ? { record_only: true } : {}), note: [text(x.supplier), text(x.note)].filter(Boolean).join(', '), file_id: ids[0] ?? null, pages: ids.slice(1), ...(boss ? { state: 'agreed' as const } : {}) })
  d.back(() => del('costs', id))
  const now = d.all()
  return {
    text: `${boss ? 'Put in, and approved' : 'Sent in to be approved'}: ${costLine(now, now.costs[id])}${far ? `, at ${pounds(choicesNow().mile_pence)} a mile` : ''}.${may ? inCost(kept, j) : ''}${ids.length ? ` ${capital(many(ids.length, 'picture'))} kept with it.` : ''}${charged(all, now, j?.id ?? null)}`,
    did: `${COST_KIND[kind]} of ${pounds(total!)}${who === me().id ? '' : ` for ${nameOf(all, who)}`}, ${short(on_)}`, made: shows('costs'),
  }
}

// ── putting one of them right ──

/** Several materials that stand another way now: ordered, or come. Anybody on the job can say so, whoever put them down. */
function standNow(x: Bag, d: Doing): Did {
  const all = d.all()
  const state = need(oneOf(x.state, STATES, 'state'), 'Say how they stand now, with state. What else there is about one of them is changed with its reference in id.')
  const some = textsOf(x.ids).map((v) => oneSaid(all, v, ['materials']).row as Material)
  notShut(all, some)
  const fresh = some.filter((m) => m.state !== state)
  if (!fresh.length) return { text: SAME }
  for (const m of fresh) d.back(change('materials', m.id, { state }))
  const now = d.all()
  return {
    text: `${capital(MATERIAL_STATE[state])} now:\n${fresh.map((m) => `- ${materialLine(now, now.materials[m.id])}, on ${jobNamed(now, m.job_id)}, which was ${MATERIAL_STATE[m.state].toLowerCase()}`).join('\n')}${[...new Set(fresh.map((m) => m.job_id))].map((j) => charged(all, now, j)).join('')}`,
    did: `${many(fresh.length, 'material')}: ${MATERIAL_STATE[state].toLowerCase()}`, made: wherever(fresh, state),
  }
}
/** The same of several that are not there any more, such as what has gone back to the supplier. */
function takeSome(x: Bag, d: Doing): Did {
  const all = d.all()
  const some = textsOf(x.ids).map((v) => oneSaid(all, v, ['materials']).row as Material)
  notShut(all, some)
  for (const row of some) mine({ t: 'materials', row })
  for (const m of some) del('materials', m.id)
  d.back(() => some.forEach((m) => void add('materials', m)))
  const now = d.all()
  return { text: `Taken out:\n${some.map((m) => `- ${materialLine(all, m)}, on ${jobNamed(all, m.job_id)}`).join('\n')}${[...new Set(some.map((m) => m.job_id))].map((j) => charged(all, now, j)).join('')}`, did: `Took out ${many(some.length, 'material')}`, made: wherever(some) }
}
/** What is on a job that has been put away is only the creator's to change. */
function notShut(all: All, some: Material[]): void {
  const shut = me().boss ? undefined : some.map((m) => all.jobs[m.job_id]).find(isPutAway)
  if (shut) no(`${shut.number} has been archived, so only their manager can change what is on it.`)
}
/** The job that they are all on, or else the list of every job's. */
const wherever = (some: Material[], state?: MaterialState): string => (new Set(some.map((m) => m.job_id)).size === 1 ? shows('job', { id: some[0].job_id, tab: 'materials' }) : shows('materials', { tab: WANTED.find((w) => w === state) }))

type One = { t: 'materials'; row: Material } | { t: 'bills'; row: Bill } | { t: 'costs'; row: Cost }
function oneSaid(all: All, v: unknown, only: ('materials' | 'bills' | 'costs')[] = ['materials', 'bills', 'costs']): One {
  const got = found(all, v, only) ?? no(text(v) ? `There is nothing ${String(v)} there. Read it again, and give its reference as it is there.` : 'Say which, with its reference in id.')
  return { t: got.t, row: all[got.t as 'materials'][got.id] } as One
}
const lineOf = (all: All, { t, row }: One): string => (t === 'materials' ? materialLine(all, all.materials[row.id]) : t === 'bills' ? billLine(all, all.bills[row.id]) : costLine(all, all.costs[row.id]))
/** Where somebody who works there can no longer put it right themselves. */
function mine({ t, row }: One): void {
  if (me().boss) return
  if (t === 'materials') return row.by_id === me().id ? undefined : no('Somebody else put that down, so it is not theirs to change.')
  if (t === 'bills') return row.by_id === me().id && row.state === 'new' ? undefined : no('That has been checked already, or is somebody else’s, so only their manager can change it. Offer the words of a message to them.')
  if (row.state === 'agreed' || row.state === 'paid') no('That has been approved already, so only their manager can change it. Offer the words of a message to them.')
}
const pageOf = (o: One): string => (o.t === 'costs' ? shows('costs') : o.row.job_id ? shows('job', { id: o.row.job_id, tab: 'materials' }) : shows(me().boss ? 'bills' : 'costs'))
/** VAT that goes along with a total that has been changed: none where there was none, a sixth of it where that is what it was. */
function vatWith(total: number, was: Bill): number {
  const [net, vat] = [Number(was.net_pence ?? 0), Number(was.vat_pence ?? 0)]
  if (was.net_pence === null || Math.abs(vat - net / 5) <= 1) return vatIn(total)
  return vat === 0 ? 0 : no('Say how much of it is VAT now, with vat: it was not at 20% before.')
}
async function changeOne(x: Bag, d: Doing): Promise<Did> {
  const all = d.all()
  const o = oneSaid(all, x.id)
  if (o.t !== 'materials') mine(o)
  const { boss } = me()
  const can = boss && useCp.getState().has.includes('record_only')
  const was = lineOf(all, o)
  const done = (way: () => void, more = ''): Did => {
    d.back(way)
    const now = d.all()
    const jobs = [...new Set([o.row.job_id, (now[o.t] as Record<ID, { job_id: ID | null }>)[o.row.id].job_id])]
    return { text: `Changed. It was: ${was}\nIt is now: ${lineOf(now, o)}.${more}${jobs.map((j) => charged(all, now, j)).join('')}`, did: `Changed ${o.t === 'materials' ? o.row.name : o.t === 'bills' ? `a receipt${o.row.supplier ? ` from ${o.row.supplier}` : ''}` : 'an expense'}`, made: pageOf(o) }
  }
  if (o.t === 'materials') {
    const items = listSaid(x.items)
    if (items.length > 1) no('One of them at a time is changed: give the one, with what is different.')
    const to = onlyChanged(items.length ? itemSaid(items[0]) : itemSaid({ ...x, price: x.price ?? x.total }), o.row)
    if (to.name === '') no('It needs a name.')
    notShut(all, [o.row])
    // that it has been ordered or has come is for anybody who is on the job to say
    if (Object.keys(to).some((k) => k !== 'state')) mine(o)
    return Object.keys(to).length ? done(change('materials', o.row.id, to)) : { text: SAME }
  }
  const j = named(x, 'job') ? (boughtOn(all, x.job)?.id ?? null) : undefined
  const on_ = text(x.day) ? boughtDay(x.day) : undefined
  const total = pence(x.total, 'total')
  const pages = await pictures(d, x.photos)
  const more: ID[] = []
  if (o.t === 'bills') {
    const b = o.row
    const paid = oneOf(x.paid, PAID, 'paid')
    if (paid === 'own') no('What was paid for with their own money is an expense and not a supplier’s: take this out, and put it in again like that.')
    const vat = amount(x.vat, 'vat') ?? (total === undefined ? undefined : vatWith(total, b))
    const all_ = total ?? (b.net_pence === null ? undefined : Number(b.net_pence) + Number(b.vat_pence ?? 0))
    if (vat !== undefined && all_ === undefined) no('Say what it comes to as well, with total.')
    if (vatOver(vat ?? null, all_ ?? null)) no('There is more VAT than the whole of it comes to.')
    for (const p of pages) more.push(await addFile(p.blob, (j ?? b.job_id) ? { job_id: (j ?? b.job_id)! } : boss ? { boss: true } : { staff_id: me().id }, 'invoice'))
    const had = [b.file_id, ...b.pages].filter((p) => p !== null)
    const to = onlyChanged<Partial<Bill>>({
      ...(named(x, 'supplier') ? { supplier: box(x, 'supplier')! } : {}), ...(named(x, 'number') ? { number: box(x, 'number')! } : {}), ...(named(x, 'note') ? { note: box(x, 'note')! } : {}), ...(on_ ? { dated: on_ } : {}),
      ...(vat === undefined ? {} : { net_pence: all_! - vat, vat_pence: vat }), ...(j === undefined ? {} : { job_id: j }), ...(paid ? { card: paid === 'card', ...(paid === 'card' && b.state === 'checked' ? { state: 'paid' as const } : {}) } : {}),
      ...(can && yes(x.record_only) !== undefined ? { record_only: yes(x.record_only)! } : can && j && !b.job_id ? { record_only: keptAtFirst(j) } : {}),
      ...(more.length ? { file_id: had[0] ?? more[0], pages: [...had.slice(1), ...(had.length ? more : more.slice(1))].slice(0, MORE_PAGES) } : {}),
    }, b)
    if (!Object.keys(to).length) return { text: SAME }
    const way = change('bills', b.id, to)
    const is = d.all().bills[b.id]
    return done(way, 'record_only' in to || 'job_id' in to ? inCost(is.record_only, all.jobs[is.job_id ?? '']) : '')
  }
  const c = o.row
  if (c.state === 'paid') no('That has been paid, so it is left as it is. If it was not, set that right on its page first.')
  const kind = oneOf(x.kind, KINDS, 'kind') ?? c.kind
  const far = kind === 'mileage'
  const miles = number(x.miles, 'miles')
  if (far && c.kind !== 'mileage' && !(miles! > 0)) no('Say how many miles it was, with miles.')
  const vat = amount(x.vat, 'vat')
  for (const p of pages) more.push(await addFile(p.blob, { staff_id: c.staff_id }, 'receipt'))
  const had = [c.file_id, ...c.pages].filter((p) => p !== null)
  const row: Partial<Cost> = {
    kind, ...(far ? (miles !== undefined ? { miles, pence: atRate(miles, choicesNow().mile_pence), vat_pence: null } : {}) : { ...(c.kind === 'mileage' ? { miles: null } : {}), ...(total === undefined ? {} : { pence: total }), ...(vat === undefined ? {} : { vat_pence: vat }) }),
    ...(on_ ? { on_day: on_ } : {}), ...(j === undefined ? {} : { job_id: j }), ...(named(x, 'note') ? { note: box(x, 'note')! } : {}),
    ...(can && yes(x.record_only) !== undefined ? { record_only: yes(x.record_only)! } : can && j && !c.job_id && kind === 'materials' ? { record_only: keptAtFirst(j) } : {}),
    ...(more.length ? { file_id: had[0] ?? more[0], pages: [...had.slice(1), ...(had.length ? more : more.slice(1))] } : {}),
  }
  if (!((row.pence ?? c.pence) > 0)) no('Say how much it came to, with total.')
  if (!far && vatOver(row.vat_pence === undefined ? c.vat_pence : row.vat_pence, row.pence ?? c.pence)) no('There is more VAT than the whole of it comes to.')
  const to = onlyChanged(row, c, boss ? [] : (['kind', 'miles', 'pence'] as const).filter((k) => k in row))
  if (!Object.keys(to).length) return { text: SAME }
  // whatever they change is sent in to be looked at again
  return done(change('costs', c.id, boss ? to : { ...to, state: 'asked', reply: '' }), boss ? '' : ' It is waiting to be approved.')
}

const STANDS = { approve: 'agreed', decline: 'declined', paid: 'paid' } as const
function decideOn(x: Bag, d: Doing, todo: keyof typeof STANDS): Did {
  const all = d.all()
  const ids = textsOf(x.id)
  if (!ids.length) no('Say which, with its reference in id.')
  const some = ids.map((v) => oneSaid(all, v, ['bills', 'costs']))
  const words = text(x.note) ?? ''
  if (todo === 'decline' && some.some((o) => o.t === 'bills')) no('A supplier’s invoice is checked or paid and not declined. If it is not theirs, take it out.')
  if (todo === 'decline' && !words) no('Say why, with note: whoever put it in is told.')
  const sum = some.reduce((n, o) => n + (o.t === 'bills' ? Number(o.row.net_pence ?? 0) + Number(o.row.vat_pence ?? 0) : Number((o.row as Cost).pence)), 0)
  for (const o of some) {
    if (o.t === 'bills') {
      if (o.row.state === 'paid') no(`${billLine(all, o.row)} is down as paid already.`)
      // what went on the company's card has been paid, and is only looked at
      d.back(change('bills', o.row.id, { state: todo === 'paid' || o.row.card ? 'paid' : 'checked' }))
    } else {
      const c = o.row as Cost
      if (todo !== 'paid' && c.state === 'paid') no(`${costLine(all, c)} has been paid already.`)
      set('costs', c.id, { state: STANDS[todo], reply: words })
      d.back(() => set('costs', c.id, { state: c.state, reply: c.reply, ...(c.state === 'paid' ? { paid_on: c.paid_on } : {}) }))
    }
  }
  const now = d.all()
  const done = todo === 'approve' ? 'Approved' : todo === 'decline' ? 'Declined' : 'Marked as paid'
  return { text: `${done}, ${pounds(sum)} in all:\n${some.map((o) => `- ${lineOf(now, o)}`).join('\n')}${todo === 'paid' ? '\nThat is only written down here: no money has been sent to anybody.' : ''}`, did: `${done}: ${some.length === 1 ? (some[0].t === 'bills' ? some[0].row.supplier || 'an invoice' : `${nameOf(all, (some[0].row as Cost).staff_id)}’s expense`) : many(some.length, 'entry', 'entries')}, ${pounds(sum)}`, made: shows(some.every((o) => o.t === 'bills') ? 'bills' : 'costs') }
}

export async function cost(x: Bag, d: Doing): Promise<Did> {
  const { boss } = me()
  const todo = need(oneOf(x.do, boss ? (['add', 'change', 'remove', 'approve', 'decline', 'paid'] as const) : (['add', 'change', 'remove'] as const), 'do'), 'Say what to do.')
  if (todo === 'add') {
    const what = need(oneOf(x.what, ['materials', 'receipt', 'expense'] as const, 'what'), 'Say what it is, with what: materials, receipt or expense.')
    return what === 'materials' ? addMaterials(x, d) : what === 'receipt' ? addReceipt(x, d) : addExpense(x, d)
  }
  const several = textsOf(x.ids).length > 0
  if (todo === 'change') return several ? standNow(x, d) : changeOne(x, d)
  if (todo === 'remove' && several) return takeSome(x, d)
  if (todo !== 'remove') return decideOn(x, d, todo)
  const all = d.all()
  const o = oneSaid(all, x.id)
  mine(o)
  const line = lineOf(all, o)
  if (o.t === 'bills') d.back(takeOut('bills', o.row))
  else if (o.t === 'materials') {
    del('materials', o.row.id)
    d.back(() => void add('materials', o.row))
  } else {
    del('costs', o.row.id)
    d.back(() => void add('costs', o.row))
  }
  return { text: `Taken out: ${line}.${charged(all, d.all(), o.row.job_id)}`, did: `Took out ${o.t === 'materials' ? o.row.name : o.t === 'bills' ? `a receipt${o.row.supplier ? ` from ${o.row.supplier}` : ''}` : 'an expense'}`, made: pageOf(o) }
}

// ── invoices and payments ──

const WAYS: PayWay[] = ['bank', 'card', 'cash', 'cheque', 'other']
/** What a job's money comes to after it. */
const stands = (all: All, j: Job): string => ` ${j.number} now: ${moneySaid(all, j)}.`
/** What its one invoice comes to. VAT is only named where some was put to it. */
const sumSaid = (m: Money): string => `${pounds(owed(m))}${Number(m.vat_pence) ? ' with VAT' : ', with no VAT put to it'}`
const by = (due: string | null | undefined) => `to be paid by ${on(due)}`
const taken = (all: All, j: ID, n: string, but?: ID) => listOf(all, 'charges').some((c) => c.job_id === j && c.id !== but && c.number.trim().toUpperCase() === n.trim().toUpperCase())

function invoiceByHour(x: Bag, d: Doing, j: Job): Did {
  const all = d.all()
  const is = standingOf(all, j.id)!
  if (named(x, 'pounds')) no(`${j.number} is charged by the hour, so say how much is for labour, materials and other. Left out, each is all that has not been invoiced yet.`)
  const could = nextFor(is.due)
  const row = { labour_pence: pence(x.labour, 'labour') ?? could.labour, material_pence: pence(x.materials, 'materials') ?? could.materials, other_pence: pence(x.other, 'other') ?? 0 }
  const net = row.labour_pence + row.material_pence + row.other_pence
  const vat = amount(x.vat, 'vat') ?? vatOn(net, is.terms)
  if (row.labour_pence < 0 || row.material_pence < 0) no('labour and materials are not less than nothing. A discount goes in other.')
  if (net < 0) no('The discount is more than the invoice.')
  if (net + vat === 0) no(`There is nothing on ${jobNamed(all, j.id)} to invoice: ${moneySaid(all, j)}.${is.running.length ? ' Somebody is clocked in to it, and their time counts once they have clocked out.' : ''}`)
  const others = listOf(all, 'charges').filter((c) => c.job_id === j.id)
  const number_ = text(x.number) ?? nextNumber(j.number, others)
  if (taken(all, j.id, number_)) no(`There is an invoice ${number_} on this job already.`)
  const due_on = day(x.due, 'due')
  const id = addCharge({ job_id: j.id, ...row, vat_pence: vat, other_for: row.other_pence ? (text(x.other_for) ?? '') : '', on_day: day(x.day, 'day') ?? today(), number: number_, words: box(x, 'words') ?? '', ...(due_on ? { due_on } : {}) })
  d.back(() => del('charges', id))
  const now = d.all()
  const left = could.labour + could.materials - row.labour_pence - row.material_pence
  return {
    text: `Invoice written down, and nothing has been sent to anybody: ${chargeLine(now, now.charges[id])}, ${by(now.charges[id].due_on)}.${left > 0 ? ` ${pounds(left)} before VAT is left for the next one.` : left < 0 ? ` That is ${pounds(-left)} more than the time and materials put down on it.` : ''}${is.bare.length ? ` No price has been put to ${is.bare.map((p) => p.name).join(', ')}, so nothing is charged for that.` : ''}${is.running.length ? ' Somebody is still clocked in to it, and that time is not on it.' : ''}${stands(now, j)}`,
    did: `Invoice ${number_} for ${pounds(net + vat)}`, made: shows('job', { id: j.id, tab: 'money' }),
  }
}
function invoice(x: Bag, d: Doing): Did {
  const all = d.all()
  const j = jobOf(all, x.job)
  const m = all.money[j.id]
  if (isHourly(m)) return invoiceByHour(x, d, j)
  if (['labour', 'materials', 'other'].some((k) => named(x, k))) no(`${j.number} is at an agreed price, so its invoice is one amount: give it in pounds.`)
  if (m?.invoiced_on) no(`${j.number} was invoiced on ${on(m.invoiced_on)}: number ${m.invoice_number || 'not put in'}, ${sumSaid(m)}. Change that one, with id "invoice", if it is not right.`)
  const { row, rate } = firstInvoice(j)
  const sum = amount(x.pounds, 'pounds') ?? row.invoice_pence
  if (!sum) no(`No price has been put to ${j.number}. Say what the invoice is for, in pounds before VAT.`)
  const said = amount(x.vat, 'vat')
  const at = rate ?? rateOf(m)
  const vat = said ?? (at === undefined ? undefined : vatAt(Number(sum), at))
  const invoiced_on = day(x.day, 'day') ?? today()
  const way = invoiceIt(j.id, {
    invoice_number: text(x.number) ?? row.invoice_number, invoice_pence: sum, ...(vat === undefined ? {} : { vat_pence: vat }), invoiced_on, due_on: day(x.due, 'due') ?? dueAfter(j.id, invoiced_on),
    ...usualReverse(vat ?? m?.vat_pence), ...(named(x, 'words') ? { invoice_words: box(x, 'words')! } : {}),
  })
  d.back(way)
  const now = d.all()
  const is = now.money[j.id]
  return {
    text: `Invoice written down, and nothing has been sent to anybody: number ${is.invoice_number}, ${on(is.invoiced_on)}, ${pounds(is.invoice_pence)}${is.vat_pence === null ? ' with no VAT put to it: say so, in case there should be' : ` and ${pounds(is.vat_pence)} VAT, ${pounds(owed(is))} in all`}, ${by(is.due_on)}.${stands(now, j)}`,
    did: `Invoice ${is.invoice_number} for ${pounds(owed(is))}`, made: shows('job', { id: j.id, tab: 'money' }),
  }
}
const how = (x: Bag) => oneOf(x.how, WAYS, 'how')
function payment(x: Bag, d: Doing): Did {
  const all = d.all()
  const j = jobOf(all, x.job)
  const m = all.money[j.id]
  const had = bitsOf(all).payments.get(j.id) ?? []
  const left = m?.paid_on ? 0 : Math.max(0, leftAfter(m, had, 0))
  const sum = pence(x.pounds, 'pounds') ?? (left || no(m?.paid_on ? `${j.number} is paid in full already. Say how much more came in, in pounds.` : m?.invoiced_on ? `Nothing is owed on ${j.number}. Say how much came in, in pounds.` : `${j.number} has not been invoiced, so say how much came in, in pounds.`))
  if (!sum) no('A payment is of something: say how much, in pounds.')
  const on_ = boughtDay(x.day)
  const id = add('payments', { job_id: j.id, on_day: on_, pence: sum, how: how(x) ?? 'bank', note: text(x.note) ?? '' })
  d.back(() => del('payments', id))
  const now = d.all()
  const after = leftAfter(now.money[j.id], [...had, now.payments[id]], 0)
  return {
    text: `Written down: ${paymentLine(now, now.payments[id])}.${m?.invoiced_on ? (after > 0 ? ` ${pounds(after)} is still owed.` : after < 0 ? ` That is ${pounds(-after)} more than the invoice comes to.` : ' That is all of it.') : ' It has not been invoiced yet.'}${stands(now, j)}`,
    did: `${sum < 0 ? 'Refund' : 'Payment'} of ${pounds(Math.abs(sum))} on ${j.number}`, made: shows('job', { id: j.id, tab: 'money' }),
  }
}
/** Which invoice or payment is meant. `money`: the one of a job at an agreed price, which goes with the job. */
function which(all: All, x: Bag): { t: 'money' | 'charges' | 'payments'; id: ID } {
  const got = found(all, x.id, ['charges', 'payments'])
  if (got) return got as { t: 'charges' | 'payments'; id: ID }
  if (!/^invoice$/i.test(text(x.id) ?? '')) no('Say which, with id: its reference as cp_read job has it, or "invoice" for the one invoice of a job at an agreed price.')
  const j = jobOf(all, x.job)
  if (!isHourly(all.money[j.id])) return all.money[j.id]?.invoiced_on ? { t: 'money', id: j.id } : no(`${j.number} has not been invoiced.`)
  const some = listOf(all, 'charges').filter((c) => c.job_id === j.id)
  return some.length === 1 ? { t: 'charges', id: some[0].id } : no(some.length ? `${j.number} has more than one invoice: ${some.map((c) => chargeLine(all, c)).join('; ')}. Say which.` : `${j.number} has not been invoiced.`)
}
function changeMoney(x: Bag, d: Doing): Did {
  const all = d.all()
  const { t, id } = which(all, x)
  const on_ = day(x.day, 'day')
  const due = day(x.due, 'due')
  const vat = amount(x.vat, 'vat')
  if (t === 'money') {
    const [m, j] = [all.money[id], all.jobs[id]]
    const sum = amount(x.pounds, 'pounds')
    const rate = rateOf(m)
    if (sum !== undefined && vat === undefined && Number(m.vat_pence ?? 0) > 0 && rate === undefined) no('Say how much VAT there is on it now, with vat: it is not at one of the usual rates.')
    const to = onlyChanged({ ...(sum === undefined ? {} : { invoice_pence: sum, ...(rate === undefined ? {} : { vat_pence: vatAt(sum, rate) }) }), ...(vat === undefined ? {} : { vat_pence: vat }), ...(text(x.number) ? { invoice_number: text(x.number)! } : {}), ...(on_ ? { invoiced_on: on_, ...moved(m.invoiced_on, m.due_on, on_) } : {}), ...(due ? { due_on: due } : {}), ...(named(x, 'words') ? { invoice_words: box(x, 'words')! } : {}) }, m)
    if (!Object.keys(to).length) return { text: SAME }
    d.back(change('money', id, to))
    const is = d.all().money[id]
    return { text: `Changed. The invoice was number ${m.invoice_number}, ${on(m.invoiced_on)}, ${sumSaid(m)}. It is now number ${is.invoice_number}, ${on(is.invoiced_on)}, ${pounds(is.invoice_pence)} and ${pounds(is.vat_pence)} VAT, ${pounds(owed(is))} in all${is.due_on ? `, ${by(is.due_on)}` : ''}.${stands(d.all(), j)}`, did: `Changed invoice ${is.invoice_number} to ${pounds(owed(is))}`, made: shows('job', { id, tab: 'money' }) }
  }
  if (t === 'payments') {
    const p = all.payments[id]
    const to = onlyChanged({ ...(named(x, 'pounds') ? { pence: pence(x.pounds, 'pounds') || no('A payment is of something. To take it out, remove it.') } : {}), ...(on_ ? { on_day: on_ } : {}), ...(how(x) ? { how: how(x)! } : {}), ...(named(x, 'note') ? { note: box(x, 'note')! } : {}) }, p)
    if (!Object.keys(to).length) return { text: SAME }
    d.back(change('payments', id, to))
    const now = d.all()
    return { text: `Changed. It was: ${paymentLine(all, p)}\nIt is now: ${paymentLine(now, now.payments[id])}.${stands(now, now.jobs[p.job_id])}`, did: `Changed a payment on ${jobNamed(all, p.job_id)}`, made: shows('job', { id: p.job_id, tab: 'money' }) }
  }
  const c = all.charges[id]
  const j = all.jobs[c.job_id]
  if (named(x, 'pounds')) no('This invoice is by the hour: say what is different of labour, materials or other.')
  const row = { labour_pence: pence(x.labour, 'labour') ?? Number(c.labour_pence), material_pence: pence(x.materials, 'materials') ?? Number(c.material_pence), other_pence: pence(x.other, 'other') ?? Number(c.other_pence) }
  const net = row.labour_pence + row.material_pence + row.other_pence
  const tax = vat ?? (net === sumOf(c).net ? Number(c.vat_pence) : vatOn(net, standingOf(all, j.id)?.terms ?? { vat: 0 }))
  if (net < 0 || net + tax === 0) no('That would leave nothing to pay. To take the invoice out, remove it.')
  const number_ = text(x.number)
  if (number_ && taken(all, j.id, number_, id)) no(`There is an invoice ${number_} on this job already.`)
  const to = onlyChanged({ ...row, vat_pence: tax, ...(number_ ? { number: number_ } : {}), ...(on_ ? { on_day: on_, ...moved(c.on_day, c.due_on, on_) } : {}), ...(due ? { due_on: due } : {}), ...(named(x, 'other_for') ? { other_for: box(x, 'other_for')! } : {}), ...(named(x, 'words') ? { words: box(x, 'words')! } : {}) }, c)
  if (!Object.keys(to).length) return { text: SAME }
  d.back(change('charges', id, to))
  const now = d.all()
  return { text: `Changed. It was: ${chargeLine(all, c)}${c.due_on ? `, ${by(c.due_on)}` : ''}\nIt is now: ${chargeLine(now, now.charges[id])}${now.charges[id].due_on ? `, ${by(now.charges[id].due_on)}` : ''}.${stands(now, j)}`, did: `Changed invoice ${now.charges[id].number} to ${pounds(net + tax)}`, made: shows('job', { id: j.id, tab: 'money' }) }
}
function removeMoney(x: Bag, d: Doing): Did {
  const all = d.all()
  const { t, id } = which(all, x)
  if (t === 'money') {
    const [m, j] = [all.money[id], all.jobs[id]]
    const way = change('money', id, { invoiced_on: null, invoice_number: '', invoice_pence: null, vat_pence: null, due_on: null, invoice_words: '', reverse_rate: null, reminded_on: null })
    // taking the invoice away can take the day that it was paid as well
    d.back(() => (way(), set('money', id, { paid_on: m.paid_on })))
    return { text: `The invoice is taken out: it was number ${m.invoice_number}, ${on(m.invoiced_on)}, ${sumSaid(m)}. Payments that were written down are kept.${stands(d.all(), j)}`, did: `Took out the invoice of ${j.number}`, made: shows('job', { id, tab: 'money' }) }
  }
  if (t === 'payments') {
    const p = all.payments[id]
    del('payments', id)
    d.back(() => void add('payments', p))
    return { text: `Taken out: ${paymentLine(all, p)}.${stands(d.all(), all.jobs[p.job_id])}`, did: `Took out a payment on ${jobNamed(all, p.job_id)}`, made: shows('job', { id: p.job_id, tab: 'money' }) }
  }
  const c = all.charges[id]
  const m = all.money[c.job_id]
  del('charges', id)
  d.back(() => (void add('charges', c), m?.paid_on && set('money', c.job_id, { paid_on: m.paid_on })))
  return { text: `Taken out: ${chargeLine(all, c)}. What it was for goes back to being charged, and payments that were written down are kept.${stands(d.all(), all.jobs[c.job_id])}`, did: `Took out invoice ${c.number}`, made: shows('job', { id: c.job_id, tab: 'money' }) }
}
export function money(x: Bag, d: Doing): Did {
  const todo = need(oneOf(x.do, ['invoice', 'payment', 'change', 'remove'] as const, 'do'), 'Say what to do.')
  if (!useCp.getState().full && todo !== 'invoice') no('Payments are kept once the account has been brought up to date.')
  return todo === 'invoice' ? invoice(x, d) : todo === 'payment' ? payment(x, d) : todo === 'change' ? changeMoney(x, d) : removeMoney(x, d)
}
