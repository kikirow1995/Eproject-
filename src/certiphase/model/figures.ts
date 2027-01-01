// The hours and the costs of a job put right in one go: what has been typed, what the job would then come to, and what an invoice for it would be for.
// What is there is changed, and nothing is added to it: somebody who puts ten hours down as six has six, and not sixteen.

import { bitsOf } from './archive'
import { isHourly, vatOn, wouldStand } from './charge'
import { rateOf, vatAt } from './money'
import type { All, Charge, Day, ID, Material, Moment, Money, Time } from './types'
import { dayOf } from './when'

export interface Fixes {
  /** Minutes worked, by the entry on the timesheet. */
  times: Record<ID, number>
  materials: Record<ID, Pick<Material, 'qty' | 'pence'>>
  /** Whether each of these receipts is only kept with the job. */
  bills: Record<ID, boolean>
  costs: Record<ID, boolean>
  money: Partial<Pick<Money, 'quote_pence' | 'rate_pence' | 'markup'>>
  /** To be taken out altogether, whichever of them it is. */
  out: ID[]
}
export const nothingPut = (): Fixes => ({ times: {}, materials: {}, bills: {}, costs: {}, money: {}, out: [] })

/** The longest that one entry can be. More is a slip of the finger: 75 for 7.5. */
export const LONGEST = 18 * 60
/** Hours as anybody might type them, in minutes: 7.5, 7:30, 7h30, 7 h 30 min, or 45 min. Undefined: it is none of those. */
export function minsTyped(v: string): number | undefined {
  const t = v.trim().toLowerCase().replace(',', '.')
  const only = /^(\d{1,4})\s*m(?:in(?:ute)?s?)?$/.exec(t)
  if (only) return Number(only[1])
  const both = /^(\d{1,3})\s*(?::|h(?:(?:ou)?rs?)?)\s*(?:(\d{1,2})\s*(?:m(?:in(?:ute)?s?)?)?)?$/.exec(t)
  if (both) return Number(both[2] ?? 0) < 60 ? Number(both[1]) * 60 + Number(both[2] ?? 0) : undefined
  return /^(\d{1,3}(\.\d*)?|\.\d+)\s*(h(?:(?:ou)?rs?)?)?$/.test(t) ? Math.round(parseFloat(t) * 60) : undefined
}
/** What goes in the box for it: 7.5, 7.25 or 7.33, each of which is read back as the same minutes. */
export const hoursOf = (mins: number): string => String(Math.round((mins / 60) * 100) / 100)
/** When an entry is, at so many minutes worked. It starts when it did, with the same break. Where that would run on past now, it ends when it did and starts sooner. */
export function timesFor(t: Pick<Time, 'starts' | 'ends' | 'break_mins'>, mins: number, now = Date.now()): { starts: Moment; ends: Moment } {
  const long = (mins + (t.break_mins || 0)) * 60000
  const said = (ms: number): Moment => new Date(ms).toISOString()
  const ends = Date.parse(t.starts) + long
  if (ends <= now) return { starts: t.starts, ends: said(ends) }
  const last = Math.min(now, t.ends ? Date.parse(t.ends) : now)
  return { starts: said(last - long), ends: said(last) }
}

/** The account with nothing on it but one job, as it would be with these put right. What goes by who somebody is, or what they are paid, is there as well. */
export function withFixes(all: All, job: ID, f: Fixes): All {
  const bits = bitsOf(all)
  const out = new Set(f.out)
  const on = <T extends 'times' | 'materials' | 'bills' | 'costs' | 'charges' | 'payments'>(t: T, put: (r: All[T][ID]) => object = () => ({})) =>
    Object.fromEntries(((bits[t].get(job) ?? []) as All[T][ID][]).filter((r) => !out.has(r.id)).map((r) => [r.id, { ...r, ...put(r) }])) as unknown as All[T]
  return {
    ...all,
    jobs: all.jobs[job] ? { [job]: all.jobs[job] } : {},
    money: all.money[job] ? { [job]: { ...all.money[job], ...f.money } } : {},
    times: on('times', (t) => (t.id in f.times ? timesFor(t, f.times[t.id]) : {})),
    materials: on('materials', (m) => f.materials[m.id] ?? {}),
    bills: on('bills', (b) => (b.id in f.bills ? { record_only: f.bills[b.id] } : {})),
    costs: on('costs', (c) => (c.id in f.costs ? { record_only: f.costs[c.id] } : {})),
    charges: on('charges'),
    payments: on('payments'),
  }
}

/** An invoice that has gone out for a job brought into line with what is on the job. */
export interface InLine {
  /** Which one. Nothing for a job at an agreed price, which has one of its own. */
  charge?: ID
  number: string
  row: Partial<Pick<Charge, 'labour_pence' | 'material_pence' | 'vat_pence'> & Pick<Money, 'invoice_pence'>>
  /** With the VAT, as it is and as it would be. */
  was: number
  now: number
  /** Something has been paid towards it. */
  paid: boolean
}
/** `all`: with what has been put right. Nothing where there is not exactly one invoice, or it comes to that already. */
export function inLine(before: All, all: All, job: ID): InLine | undefined {
  const m = all.money[job]
  const had = before.money[job]
  if (!m?.invoiced_on) return undefined
  const paid = !!m.paid_on || Object.values(all.payments).some((p) => p.job_id === job && Number(p.pence) > 0)
  if (isHourly(m)) {
    const some = Object.values(all.charges).filter((c) => c.job_id === job)
    const is = wouldStand(all, job)
    if (some.length !== 1 || !is) return undefined
    const [c] = some
    const [labour, materials, other] = [is.sofar.labour, is.sofar.materials, Number(c.other_pence)]
    if (labour === Number(c.labour_pence) && materials === Number(c.material_pence)) return undefined
    const vat = vatOn(labour + materials + other, is.terms)
    const sum = (a: number, b: number, v: number) => a + b + other + v
    return { charge: c.id, number: c.number, row: { labour_pence: labour, material_pence: materials, vat_pence: vat }, was: sum(Number(c.labour_pence), Number(c.material_pence), Number(c.vat_pence)), now: sum(labour, materials, vat), paid }
  }
  // one that was invoiced for something else than the price was meant to be
  if (m.quote_pence === null || Number(had?.quote_pence) === Number(m.quote_pence) || Number(m.invoice_pence) !== Number(had?.quote_pence)) return undefined
  const rate = rateOf(m)
  const vat = m.vat_pence === null || m.vat_pence === undefined ? null : rate === undefined ? Number(m.vat_pence) : vatAt(Number(m.quote_pence), rate)
  return { number: m.invoice_number, row: { invoice_pence: Number(m.quote_pence), ...(vat === null ? {} : { vat_pence: vat }) }, was: Number(m.invoice_pence) + Number(m.vat_pence ?? 0), now: Number(m.quote_pence) + (vat ?? 0), paid }
}

/** What somebody has down already for the same job on the same day, which is as likely to be what was meant to be changed as to have been the first of two. The last first. */
export const sameDay = (times: Time[], who: ID, job: ID, day: Day, but?: ID): Time[] =>
  times.filter((t) => t.id !== but && t.staff_id === who && t.job_id === job && !!t.ends && dayOf(t.starts) === day).sort((a, b) => (a.starts < b.starts ? 1 : -1))
