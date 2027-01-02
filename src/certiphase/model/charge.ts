// A job that is charged by the hour, with the materials on top: what it comes to so far, visit by visit, what of that
// has been invoiced, and what there is to charge now. And what any job is worth, however it is charged.

import { bitsOf, isPutAway } from './archive'
import { isLive } from './jobs'
import { balance, owed, received } from './money'
import type { All, Charge, Cost, Day, ID, Job, Material, Money, Payment, Time } from './types'
import { dayOf } from './when'

/** What is charged for the time and added to the materials. In pence, and out of a hundred. */
export interface Terms {
  rate: number
  markup: number
  /** Nothing: the company is not registered for VAT, so what it pays on materials is part of their cost. */
  vat: number | null
}
/** One thing that is charged for: somebody's time on a day, or something that was bought. */
export interface Piece {
  t: 'times' | 'bills' | 'materials' | 'costs'
  id: ID
  day: Day
  /** What was bought, or whose time it is. */
  name: string
  mins: number
  /** What it cost, before the mark-up. Nothing for time. */
  cost: number
  /** What is charged for it, before VAT. */
  pence: number
}
export interface Visited {
  day: Day
  pieces: Piece[]
  mins: number
  labour: number
  materials: number
}
export interface Sums {
  labour: number
  materials: number
  /** Anything else that was charged for, less any discount. */
  other: number
  net: number
  vat: number
  total: number
}
export interface Standing {
  terms: Terms
  /** Each day that somebody was there or something was bought, the first of them first. */
  days: Visited[]
  mins: number
  /** What the materials cost, before the mark-up. */
  cost: number
  /** All of it up to now. */
  sofar: Sums
  /** What has been invoiced. */
  sent: Sums
  /** What has not. Less than nothing, where more has been invoiced than there is work to show for it. */
  due: Sums
  /** Somebody is there now: it is counted once they clock out. */
  running: Time[]
  /** On the job with no price put to it, so that it is in none of these. */
  bare: Piece[]
  /** Receipts that are only kept with the job, so that they are in none of these either. */
  kept: Piece[]
}

/** To the nearest whole one, and the same way for less than nothing as for more: as the database does it. */
const round = (n: number) => Math.sign(n) * Math.round(Math.abs(n))
/** Out of a hundred, without the crumbs that a fraction leaves. */
const share = (pence: number, percent: number) => round((pence * Math.round(percent * 100)) / 10000)
export const isHourly = (m: Pick<Money, 'basis'> | undefined): boolean => m?.basis === 'hourly'
export const termsOf = (m: Partial<Pick<Money, 'rate_pence' | 'markup' | 'vat_rate'>> | undefined): Terms => ({ rate: Number(m?.rate_pence ?? 0), markup: Number(m?.markup ?? 0), vat: m?.vat_rate === null || m?.vat_rate === undefined ? null : Number(m.vat_rate) })
export const vatOn = (net: number, terms: Pick<Terms, 'vat'>): number => share(net, terms.vat ?? 0)
/** Whole minutes, less the break. */
export const minsOf = (t: Pick<Time, 'starts' | 'ends' | 'break_mins'>, now = Date.now()): number => Math.max(0, round(((t.ends ? Date.parse(t.ends) : now) - Date.parse(t.starts)) / 60000) - (t.break_mins || 0))
/** What so many minutes come to at so much an hour. */
export const forTime = (mins: number, rate: number): number => round((mins * rate) / 60)
/** What so many of a thing cost, to the penny as it is on paper: 2.3 metres at 45p is 103.5, which goes up, as it does in the database, and comes out of a computer as a hair under. */
export const costOf = (m: Pick<Material, 'pence' | 'qty'>): number => round(Number((Number(m.pence ?? 0) * Number(m.qty)).toFixed(6)))
export const withMarkup = (cost: number, markup: number): number => round((cost * (10000 + Math.round(markup * 100))) / 10000)

/** What was bought with a receipt is part of what the job has cost with the receipt, unless that is only kept with the job: then it goes by its own price. */
export const byItself = (all: All, m: Pick<Material, 'bill_id'>): boolean => !m.bill_id || !!all.bills[m.bill_id]?.record_only
/** What somebody bought for a job out of their own pocket. Anything else that they paid for is not charged to whoever it is for. */
export const isBought = (c: Pick<Cost, 'kind' | 'state'>): boolean => c.kind === 'materials' && c.state !== 'declined'

/** What was bought for a job, each at what it cost. */
export interface Bought {
  /** Part of what the job has cost. */
  counted: Piece[]
  /** With no price put to it, so that it adds nothing. */
  bare: Piece[]
  /** Receipts that are only kept with the job. */
  kept: Piece[]
  /** Materials with a price, listed on a receipt that is counted, so that the price is not counted as well. */
  listed: Piece[]
}
/** `own`: the company claims no VAT back, so what it paid of it is part of the cost. */
export function boughtFor(all: All, job: ID, own = false): Bought {
  const is: Bought = { counted: [], bare: [], kept: [], listed: [] }
  const bits = bitsOf(all)
  const put = (t: Piece['t'], id: ID, day: Day, name: string, cost: number | null, record = false) =>
    (record ? is.kept : cost === null ? is.bare : is.counted).push({ t, id, day, name, mins: 0, cost: cost ?? 0, pence: cost ?? 0 })
  for (const b of bits.bills.get(job) ?? []) put('bills', b.id, b.dated ?? dayOf(b.created_at), [b.supplier || 'Supplier invoice', b.number].filter(Boolean).join(' '), b.net_pence === null ? null : Number(b.net_pence) + (own ? Number(b.vat_pence ?? 0) : 0), b.record_only)
  // what is on a supplier's invoice is counted with the invoice, and what has not come yet is not charged for yet
  for (const m of bits.materials.get(job) ?? []) {
    if (m.state !== 'used' && m.state !== 'got') continue
    const day = dayOf(m.created_at)
    if (byItself(all, m)) put('materials', m.id, day, m.name, m.pence === null ? null : costOf(m))
    else if (m.pence !== null) is.listed.push({ t: 'materials', id: m.id, day, name: m.name, mins: 0, cost: costOf(m), pence: costOf(m) })
  }
  // what somebody bought for it out of their own pocket, which is put in with the VAT: as much as they said, or a fifth on top where nobody has
  for (const c of bits.costs.get(job) ?? []) if (isBought(c)) put('costs', c.id, c.on_day, c.note || 'Materials', own ? Number(c.pence) : typeof c.vat_pence === 'number' ? Number(c.pence) - c.vat_pence : round(Number(c.pence) / 1.2), c.record_only)
  return is
}
/** A receipt for a job where the materials have prices of their own starts as only kept with it: added up as well, what was bought would be in the cost twice. */
export const startsKept = (all: All, job: ID): boolean => boughtFor(all, job).counted.some((p) => p.t === 'materials')

const sums = (labour: number, materials: number, other: number, vat: number): Sums => ({ labour, materials, other, net: labour + materials + other, vat, total: labour + materials + other + vat })
export const sumOf = (c: Pick<Charge, 'labour_pence' | 'material_pence' | 'other_pence' | 'vat_pence'>): Sums => sums(Number(c.labour_pence), Number(c.material_pence), Number(c.other_pence), Number(c.vat_pence))
const inOrder = (a: Charge, b: Charge) => (`${a.on_day} ${a.created_at} ${a.id}` < `${b.on_day} ${b.created_at} ${b.id}` ? -1 : 1)

function work(all: All, job: ID): Standing {
  const bits = bitsOf(all)
  const terms = termsOf(all.money[job])
  const pieces: Piece[] = []
  const running: Time[] = []
  for (const t of bits.times.get(job) ?? []) {
    if (!t.ends) running.push(t)
    else pieces.push({ t: 'times', id: t.id, day: dayOf(t.starts), name: t.staff_id, mins: minsOf(t), cost: 0, pence: forTime(minsOf(t), terms.rate) })
  }
  // with no VAT to claim back, what was paid is what it cost
  const { counted, bare, kept } = boughtFor(all, job, terms.vat === null)
  for (const p of counted) pieces.push({ ...p, pence: withMarkup(p.cost, terms.markup) })

  const days = new Map<Day, Visited>()
  for (const p of pieces.sort((a, b) => (a.day === b.day ? Number(b.t === 'times') - Number(a.t === 'times') : a.day < b.day ? -1 : 1))) {
    const d = days.get(p.day) ?? { day: p.day, pieces: [], mins: 0, labour: 0, materials: 0 }
    d.pieces.push(p)
    d.mins += p.mins
    if (p.t === 'times') d.labour += p.pence
    else d.materials += p.pence
    days.set(p.day, d)
  }
  const add = (of: (d: Visited) => number) => [...days.values()].reduce((n, d) => n + of(d), 0)
  const [labour, materials] = [add((d) => d.labour), add((d) => d.materials)]
  const sent = (bits.charges.get(job) ?? []).map(sumOf).reduce((a, b) => sums(a.labour + b.labour, a.materials + b.materials, a.other + b.other, a.vat + b.vat), sums(0, 0, 0, 0))
  const left = labour + materials - sent.labour - sent.materials
  const due = sums(labour - sent.labour, materials - sent.materials, 0, vatOn(left, terms))
  return { terms, days: [...days.values()], mins: add((d) => d.mins), cost: pieces.reduce((n, p) => n + p.cost, 0), sofar: sums(labour, materials, sent.other, sent.vat + due.vat), sent, due, running, bare, kept }
}

/** How it would stand with something changed on it that has not been saved. */
export const wouldStand = (all: All, job: ID): Standing | undefined => (isHourly(all.money[job]) ? work(all, job) : undefined)
let last: { all?: All; are: Map<ID, Standing> } = { are: new Map() }
/** How a job that is charged by the hour stands. Nothing for one that is not. */
export function standingOf(all: All, job: ID): Standing | undefined {
  if (!isHourly(all.money[job])) return undefined
  if (last.all !== all) last = { all, are: new Map() }
  let is = last.are.get(job)
  if (!is) last.are.set(job, (is = work(all, job)))
  return is
}

/** What a job is worth before VAT. Nothing, where no price has been put to it. The database works it out the same way for bonuses: private.cp_worth. */
export function worthOf(all: All, job: ID): number | null {
  const m = all.money[job]
  const is = standingOf(all, job)
  const j = all.jobs[job]
  if (is && !(j && isPutAway(j) && bitsOf(all).charges.get(job)?.length)) return is.sofar.net
  const pence = m?.invoice_pence ?? m?.quote_pence
  return pence === null || pence === undefined ? null : Number(pence)
}
/** What there is still to invoice for a job, before VAT. */
export function toInvoice(all: All, job: ID): number {
  const is = standingOf(all, job)
  if (is) return Math.max(0, is.due.net)
  const m = all.money[job]
  // an amount that has been put in for the invoice is what it will be for, whatever was agreed
  return m?.invoiced_on ? 0 : Number(m?.invoice_pence ?? m?.quote_pence ?? 0)
}
/** Whether there is anything on a job to invoice, or it has not been said that it has been. */
export const isToInvoice = (all: All, job: ID): boolean => (standingOf(all, job)?.sent.net ? toInvoice(all, job) > 0 : !all.money[job]?.invoiced_on)
/** How far a job has been invoiced. By the hour, more may have been put down to it since the last invoice. */
export const sentFor = (all: All, job: ID): 'none' | 'part' | 'all' => (!isToInvoice(all, job) ? 'all' : standingOf(all, job)?.sent.net ? 'part' : 'none')

// ── what is still to come in ──

/** How far along the money for a job is: agreed for work that nobody has begun, done or agreed on work that is under way, finished and not invoiced, and invoiced and not paid. */
export type Step = 'agreed' | 'going' | 'ready' | 'owed'
export const STEPS: readonly Step[] = ['agreed', 'going', 'ready', 'owed']
export interface Due {
  /** With the VAT. */
  pence: number
  /** As much of it as is VAT. */
  vat: number
}
export interface Coming {
  /** Every job there is anything to come for, under each of the steps, the most first. One can be under two: some of it invoiced, and more done since. */
  at: Record<Step, ({ job: ID } & Due)[]>
  /** What each of them comes to, and all of them. */
  sum: Record<Step, Due>
  all: Due
}
/** Somebody has been there: it is under way, or there is time or something that was used on it already. */
export const hasBegun = (all: All, j: Job): boolean => j.status === 'going' || j.status === 'unfinished' || !!bitsOf(all).times.get(j.id)?.length || !!bitsOf(all).materials.get(j.id)?.some((m) => m.state === 'used')
/**
 * All the money that is still to come from customers. A job by the hour counts for what has been put down on it up to now, and one at an agreed price for the
 * whole of it, less what has been paid already. `usual`: the VAT that goes on an agreed price, which has none of its own until it is invoiced. One that was put
 * in the archive, or cancelled, without an invoice is not expected to bring anything in.
 */
export function comingIn(all: All, usual: number | null): Coming {
  const at: Coming['at'] = { agreed: [], going: [], ready: [], owed: [] }
  const bits = bitsOf(all)
  for (const j of Object.values(all.jobs)) {
    const m = all.money[j.id]
    if (!m) continue
    const paid = bits.payments.get(j.id) ?? []
    const whole = owed(m)
    const left = balance(m, paid)
    if (left > 0) at.owed.push({ job: j.id, pence: left, vat: round((Number(m.vat_pence ?? 0) * left) / whole) })
    if (!isLive(j) && j.status !== 'finished') continue
    const is = standingOf(all, j.id)
    const net = toInvoice(all, j.id)
    const vat = is ? Math.max(0, is.due.vat) : m.invoice_pence !== null && typeof m.vat_pence === 'number' ? Number(m.vat_pence) : vatOn(net, { vat: usual })
    // what was paid before it was invoiced, such as a deposit, is not still to come
    const ahead = Math.max(0, received(paid) - (m.invoiced_on ? whole : 0))
    const more = net > 0 && (is || !m.paid_on) ? net + vat - ahead : 0
    if (more <= 0) continue
    at[j.status === 'finished' ? 'ready' : hasBegun(all, j) ? 'going' : 'agreed'].push({ job: j.id, pence: more, vat: round((vat * more) / (net + vat)) })
  }
  const add = (list: Due[]): Due => ({ pence: list.reduce((n, x) => n + x.pence, 0), vat: list.reduce((n, x) => n + x.vat, 0) })
  for (const s of STEPS) at[s].sort((a, b) => b.pence - a.pence)
  const sum = Object.fromEntries(STEPS.map((s) => [s, add(at[s])])) as Coming['sum']
  return { at, sum, all: add(Object.values(sum)) }
}

/** What the job itself says once it has these invoices. The database fills it in the same way: private.cp_charge_after. */
export function invoiced(charges: Charge[]): Pick<Money, 'invoice_pence' | 'vat_pence' | 'invoiced_on' | 'invoice_number'> {
  if (!charges.length) return { invoice_pence: null, vat_pence: null, invoiced_on: null, invoice_number: '' }
  const list = [...charges].sort(inOrder)
  return { invoice_pence: list.reduce((n, c) => n + sumOf(c).net, 0), vat_pence: list.reduce((n, c) => n + Number(c.vat_pence), 0), invoiced_on: list.at(-1)!.on_day, invoice_number: list.map((c) => c.number).filter(Boolean).join(', ').slice(0, 60) }
}

export interface Sent {
  charge: Charge
  total: number
  /** What has been paid towards it: whatever comes in goes to the oldest first. */
  paid: number
}
export function invoicesOf(charges: Charge[], payments: Pick<Payment, 'pence'>[]): Sent[] {
  let got = received(payments)
  return [...charges].sort(inOrder).map((charge) => {
    const { total } = sumOf(charge)
    const paid = Math.max(0, Math.min(total, got))
    got -= paid
    return { charge, total, paid }
  })
}
/** The day of the oldest invoice that has not been paid in full, which is how long the money has been waited for. */
export function waitingFrom(all: All, job: ID): Day | null {
  const { charges, payments } = bitsOf(all)
  const list = invoicesOf(charges.get(job) ?? [], payments.get(job) ?? [])
  return (list.find((x) => x.paid < x.total) ?? list.at(-1))?.charge.on_day ?? all.money[job]?.invoiced_on ?? null
}
/** The job's own number for the first, and then the same with a number after it. */
export function nextNumber(job: string, charges: Pick<Charge, 'number'>[]): string {
  const had = new Set(charges.map((c) => c.number.trim().toUpperCase()))
  for (let n = charges.length + 1; ; n++) {
    const name = n === 1 ? job : `${job}-${n}`
    if (!had.has(name.toUpperCase())) return name
  }
}
/** What the next invoice is for. Where too much has gone out for one of the two, it comes off the other. */
export function nextFor(due: Pick<Sums, 'labour' | 'materials'>): Pick<Sums, 'labour' | 'materials'> {
  const { labour, materials } = due
  return { labour: Math.max(0, labour + Math.min(0, materials)), materials: Math.max(0, materials + Math.min(0, labour)) }
}
/** An amount that was charged in one figure, put against the materials there are and then the time, which the rest of it is taken to have been for
 *  as well: the hours for it may be put in afterwards, and are not to be charged for again. */
export function putAgainst(net: number, due: Pick<Sums, 'labour' | 'materials'>): Pick<Charge, 'labour_pence' | 'material_pence'> {
  const material_pence = Math.max(0, Math.min(net - Math.max(0, Math.min(net, due.labour)), due.materials))
  return { labour_pence: net - material_pence, material_pence }
}
