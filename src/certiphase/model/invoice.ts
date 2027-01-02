// An invoice as it is sent to a customer: what it is for and what it comes to, what has been paid of it, when the rest is due, and how it
// is to be paid. One at an agreed price is kept with the job's own figures, and each one for a job by the hour is a row of its own: here
// they are all the same thing.

import { bitsOf } from './archive'
import { invoicesOf, isHourly, standingOf, sumOf, termsOf, type Visited, vatOn } from './charge'
import { howMany } from './jobs'
import { balance, owed, pounds, VAT_RATES, received } from './money'
import type { All, Charge, Choices, Day, ID, Job, Paying } from './types'
import { addDays, daysBetween, span } from './when'

// ── how it is to be paid ──

export const PAYING: Paying = { name: '', bank: '', sort: '', account: '', days: 14, vat_no: '', company_no: '', words: '' }
/** As it has been put in here and, for the rest, as it is in EProject. */
export const payOf = (c: Pick<Choices, 'pay'>, theirs?: Partial<Paying>): Paying => ({ ...PAYING, ...theirs, ...c.pay })
/** A sort code as it is written on a card. Anything else is left as it was typed. */
export const neatSort = (x: string): string => (/^[\d\s-]+$/.test(x) && x.replace(/\D/g, '').length === 6 ? x.replace(/\D/g, '').replace(/(..)(..)(..)/, '$1-$2-$3') : x.trim())
/** The account it is paid into: what each thing is, and what to put. */
export const bankLines = (p: Paying): [string, string][] =>
  ([['Account name', p.name], ['Bank', p.bank], ['Sort code', neatSort(p.sort)], ['Account number', p.account]] as const).flatMap(([name, x]) => (x.trim() ? [[name, x.trim()] as [string, string]] : []))
/** Whether an invoice says how it can be paid. */
export const saysHow = (p: Paying): boolean => !!p.account.trim() || !!p.words.trim()

// ── one invoice ──

export interface Line {
  words: string
  /** How it was worked out. */
  more?: string
  pence: number
}
export interface Invoice {
  job: ID
  /** Which one it is, for a job by the hour. */
  charge?: ID
  number: string
  on: Day
  due: Day
  /** What it is for, in as many lines as it was typed in. */
  words: string
  lines: Line[]
  net: number
  vat: number
  /** Out of a hundred. Nothing, where the VAT is an amount of its own. */
  rate?: number
  /** VAT that the customer accounts for themselves: it is told on the invoice, and is not in what they pay. */
  reverse?: { rate: number; pence: number }
  total: number
  paid: number
  /** What there is still to pay. */
  left: number
  /** Paid in full. */
  settled: boolean
  reminded: Day | null
}

/** What it says that it is for, where nothing else has been put: whose job it is need not be said again. */
export const usualWords = (j: Pick<Job, 'title' | 'kind'>): string => j.title || `Electrical work${j.kind ? `: ${j.kind.toLowerCase()}` : ''}`
/** The rate that an amount of VAT is at. */
const rateIn = (net: number, vat: number, usual: number | null): number | undefined => [usual, ...VAT_RATES].find((r): r is number => r !== null && vatOn(net, { vat: r }) === vat)
const inReverse = (net: number, vat: number, rate: number | null | undefined) => (!vat && Number(rate) > 0 ? { reverse: { rate: Number(rate), pence: vatOn(net, { vat: Number(rate) }) } } : {})

/** All of a job's invoices, the first of them first. `days`: how long there usually is to pay one, for any that nobody has put a day to. */
export function invoicesAt(all: All, job: ID, days: number): Invoice[] {
  const [j, m] = [all.jobs[job], all.money[job]]
  if (!j || !m) return []
  const bits = bitsOf(all)
  const payments = bits.payments.get(job) ?? []
  if (isHourly(m)) {
    const { rate, vat: usual } = termsOf(m)
    const charges = bits.charges.get(job) ?? []
    return invoicesOf(charges, payments).map(({ charge: c, total, paid }): Invoice => {
      const s = sumOf(c)
      const mins = daysIn(all, c)?.reduce((n, d) => n + d.mins, 0)
      const lines: Line[] = []
      // the hours are only said where they come to what was charged for them
      if (s.labour) lines.push({ words: 'Labour', ...(mins && rate ? { more: `${span(mins / 60)} at ${pounds(rate)} an hour` } : {}), pence: s.labour })
      if (s.materials) lines.push({ words: 'Materials', pence: s.materials })
      if (s.other) lines.push({ words: c.other_for || (s.other < 0 ? 'Discount' : 'Additional charge'), pence: s.other })
      const settled = !!m.paid_on || paid >= total
      return {
        job, charge: c.id, number: c.number, on: c.on_day, due: c.due_on ?? addDays(c.on_day, days), words: c.words || usualWords(j), lines, net: s.net, vat: s.vat, rate: rateIn(s.net, s.vat, usual),
        ...inReverse(s.net, s.vat, c.reverse_rate), total, paid: settled ? total : paid, left: settled ? 0 : total - paid, settled, reminded: c.reminded_on ?? null,
      }
    })
  }
  if (!m.invoiced_on) return []
  const [net, vat, total] = [Number(m.invoice_pence ?? 0), Number(m.vat_pence ?? 0), owed(m)]
  const [words, ...more] = (m.invoice_words || usualWords(j)).split('\n')
  const left = balance(m, payments)
  return [{
    job, number: m.invoice_number || j.number, on: m.invoiced_on, due: m.due_on ?? addDays(m.invoiced_on, days), words: m.invoice_words || usualWords(j), lines: [{ words, ...(more.join('').trim() ? { more: more.join('\n').trim() } : {}), pence: net }],
    net, vat, rate: rateIn(net, vat, null), ...inReverse(net, vat, m.reverse_rate), total, paid: m.paid_on ? total : Math.min(total, Math.max(0, received(payments))), left, settled: !!m.paid_on || (total > 0 && left <= 0), reminded: m.reminded_on ?? null,
  }]
}

// ── the days that one for a job by the hour is for ──

/** As far into the days of a job as so much money goes, where it goes to the end of one of them: how many of them that is. */
function upTo(days: Visited[], of: (d: Visited) => number, pence: number): [least: number, most: number] | undefined {
  let sum = 0
  let least = pence === 0 ? 0 : -1
  let most = least
  days.forEach((d, i) => {
    sum += of(d)
    if (sum !== pence) return
    if (least < 0) least = i + 1
    most = i + 1
  })
  return least < 0 ? undefined : [least, most]
}
/**
 * The days of the work that an invoice for a job by the hour is for, where it is for whole days and nothing else: what was charged before it comes to the
 * end of one of them, and so does this. Nothing, where the amounts do not say, as where some of a day was left for the next one or what was there has been changed since.
 */
export function daysIn(all: All, c: Charge): Visited[] | undefined {
  const is = standingOf(all, c.job_id)
  if (!is?.days.length) return undefined
  const before = invoicesOf((bitsOf(all).charges.get(c.job_id) ?? []), []).map((x) => x.charge)
  const here = before.findIndex((x) => x.id === c.id)
  if (here < 0) return undefined
  const sum = (list: Charge[], of: 'labour_pence' | 'material_pence') => list.reduce((n, x) => n + Number(x[of]), 0)
  const ends = [here, here + 1].map((n) => {
    const some = before.slice(0, n)
    const time = upTo(is.days, (d) => d.labour, sum(some, 'labour_pence'))
    const things = upTo(is.days, (d) => d.materials, sum(some, 'material_pence'))
    // both of them have to come to the end of the same day
    return time && things && Math.max(time[0], things[0]) <= Math.min(time[1], things[1]) ? Math.max(time[0], things[0]) : undefined
  })
  const [from, to] = ends
  return from === undefined || to === undefined || to <= from ? undefined : is.days.slice(from, to)
}

/** What was done and what was used on each of those days, as it is told to whoever pays for it: nobody's name, and not which supplier it came from. */
export interface Worked {
  day: Day
  mins: number
  labour: number
  materials: { name: string; qty: string; pence: number }[]
}
export function toldOn(all: All, c: Charge): Worked[] | undefined {
  return daysIn(all, c)?.map((d) => ({
    day: d.day,
    mins: d.mins,
    labour: d.labour,
    materials: d.pieces.flatMap((p) => {
      if (p.t === 'times') return []
      const m = p.t === 'materials' ? all.materials[p.id] : undefined
      // what was on a receipt goes by what is listed with it, if anything is
      const on = p.t === 'bills' ? (bitsOf(all).materials.get(c.job_id) ?? []).filter((x) => x.bill_id === p.id) : []
      return [{ name: m?.name || on.map((x) => [x.name, howMany(x)].filter(Boolean).join(', ')).join('\n') || 'Materials', qty: m ? howMany(m) : '', pence: p.pence }]
    }),
  }))
}

// ── what is still to be paid, and how late it is ──

export interface Owing extends Pick<Invoice, 'job' | 'charge' | 'number' | 'on' | 'due' | 'left' | 'total' | 'reminded'> {
  /** How many days past the day that it was to be paid by. Less than nothing, where there is time yet. */
  late: number
}
let last: { all?: All; days?: number; on?: Day; list: Owing[] } = { list: [] }
/** Every invoice that has not been paid, the one that has been due for the longest first. */
export function owing(all: All, days: number, on: Day): Owing[] {
  if (last.all === all && last.days === days && last.on === on) return last.list
  const list: Owing[] = []
  for (const m of Object.values(all.money)) {
    if (!m.invoiced_on || m.paid_on) continue
    for (const x of invoicesAt(all, m.id, days)) if (x.left > 0) list.push({ job: x.job, ...(x.charge ? { charge: x.charge } : {}), number: x.number, on: x.on, due: x.due, left: x.left, total: x.total, reminded: x.reminded, late: daysBetween(x.due, on) })
  }
  list.sort((a, b) => b.late - a.late || b.left - a.left)
  last = { all, days, on, list }
  return list
}
/** The ones that should have been paid by now. */
export const overdue = (all: All, days: number, on: Day): Owing[] => owing(all, days, on).filter((x) => x.late > 0)
/** How late one is, or how long there is yet. */
export const lateSaid = (late: number): string => (late > 0 ? `${late} ${late === 1 ? 'day' : 'days'} overdue` : late === 0 ? 'Due today' : late === -1 ? 'Due tomorrow' : `Due in ${-late} days`)

/** How many days a client has to pay in: as many as they had the last time that a day was put to one of theirs, and otherwise as many as is usual. */
export function daysFor(all: All, client: ID | null, usual: number): number {
  if (!client) return usual
  const theirs = (job: ID) => all.jobs[job]?.client_id === client
  const had = [
    ...Object.values(all.money).flatMap((m) => (!isHourly(m) && m.invoiced_on && m.due_on && theirs(m.id) ? [{ on: m.invoiced_on, due: m.due_on, at: m.updated_at }] : [])),
    ...Object.values(all.charges).flatMap((c) => (c.due_on && theirs(c.job_id) ? [{ on: c.on_day, due: c.due_on, at: c.created_at }] : [])),
  ].sort((a, b) => (`${a.on} ${a.at}` < `${b.on} ${b.at}` ? 1 : -1))[0]
  return had ? Math.max(0, daysBetween(had.on, had.due)) : usual
}
