// The jobs that money is still to come for, each with why it is there: the invoice has gone and has not been paid, or not all of it; the work
// is done and has not been invoiced; or there is time or materials on it already and it is not finished yet. What each of them comes to is
// what the dashboard adds up under Expected income, so the two always say the same.

import { bitsOf } from './archive'
import { type Coming, comingIn, hasBegun, isHourly, standingOf } from './charge'
import { isLive } from './jobs'
import { lateSaid, type Owing, owing } from './invoice'
import { pounds, received } from './money'
import type { All, Day, ID } from './types'
import { dated, dayOf } from './when'

/** Invoiced, finished and not invoiced, and not finished. */
export type Waits = 'owed' | 'ready' | 'going'
export const WAITS: readonly Waits[] = ['owed', 'ready', 'going']
export interface Unpaid {
  job: ID
  /** Where it stands. It can be in two at once: some of it invoiced, and more done since. */
  in: Partial<Record<Waits, number>>
  /** All that is still to come for it, with the VAT. */
  pence: number
  /** Why it is here, in words. */
  why: string
  /** The rest of it, where there is more to say. */
  also?: string
  /** How many days late it is to be paid, where it has been invoiced. */
  late?: number
}

/** An agreed price of nothing, as for work under a guarantee: nobody is to pay for it. */
export const isFree = (all: All, job: ID): boolean => {
  const m = all.money[job]
  return !!m && !isHourly(m) && Number(m.invoice_pence ?? m.quote_pence ?? NaN) === 0
}

/** Every one of them: what is late first, then what has been invoiced, what is to be invoiced, and what is still being done. `usual`: the VAT that goes on an agreed price. `days`: how long there usually is to pay. */
export function unpaidJobs(all: All, usual: number | null, days: number, on: Day, is: Coming = comingIn(all, usual)): Unpaid[] {
  const out = new Map<ID, Unpaid>()
  const at = (job: ID) => out.get(job) ?? out.set(job, { job, in: {}, pence: 0, why: '' }).get(job)!
  for (const w of WAITS) for (const x of is.at[w]) Object.assign(at(x.job).in, { [w]: x.pence })
  for (const j of Object.values(all.jobs)) {
    const m = all.money[j.id]
    // invoiced with nothing left to pay, and nobody has said that it is paid
    if (m?.invoiced_on && !m.paid_on) at(j.id).in.owed ??= 0
    if (m?.invoiced_on || m?.paid_on || isFree(all, j.id)) continue
    // with no price on it, or nothing put down to it, there is nothing to add up: it is not paid for, all the same
    const bare = isHourly(m) ? !standingOf(all, j.id)?.sofar.net : (m?.invoice_pence ?? m?.quote_pence ?? null) === null
    if (bare && j.status === 'finished') at(j.id).in.ready ??= 0
    if (bare && isLive(j) && hasBegun(all, j)) at(j.id).in.going ??= 0
  }
  const dues = new Map<ID, Owing>()
  for (const x of owing(all, days, on)) if (!dues.has(x.job)) dues.set(x.job, x)
  for (const x of out.values()) {
    x.pence = WAITS.reduce((n, w) => n + (x.in[w] ?? 0), 0)
    Object.assign(x, saidOf(all, x, dues.get(x.job)))
  }
  const group = (x: Unpaid) => (x.in.owed !== undefined ? 0 : x.in.ready !== undefined ? 1 : 2)
  const since = (x: Unpaid) => all.jobs[x.job].finished_at ?? all.jobs[x.job].created_at
  return [...out.values()].sort((a, b) => group(a) - group(b) || (b.late ?? -9999) - (a.late ?? -9999) || (since(a) < since(b) ? -1 : 1))
}
/** Those that were put in the archive with no invoice and nobody saying that they were paid. Nothing is expected for them, so they are kept apart from the rest and are in none of the sums. */
export function neverInvoiced(all: All): Unpaid[] {
  return Object.values(all.jobs)
    .filter((j) => j.status === 'closed' && !all.money[j.id]?.invoiced_on && !all.money[j.id]?.paid_on && !isFree(all, j.id))
    .sort((a, b) => ((a.closed_at ?? a.created_at) < (b.closed_at ?? b.created_at) ? 1 : -1))
    .map((j) => ({ job: j.id, in: {}, pence: 0, why: `${j.finished_at ? `Completed ${dated(dayOf(j.finished_at))}, a` : 'A'}rchived with no invoice` }))
}
function saidOf(all: All, { job, in: x }: Unpaid, due: Owing | undefined): Pick<Unpaid, 'why' | 'also' | 'late'> {
  const [j, m, is] = [all.jobs[job], all.money[job], standingOf(all, job)]
  const more = (x.ready ?? 0) + (x.going ?? 0)
  if (x.owed !== undefined) {
    const some = x.owed > 0 && received(bitsOf(all).payments.get(job) ?? []) > 0
    return {
      why: !due ? `Invoiced ${m.invoiced_on ? dated(m.invoiced_on) : ''}, and not marked as paid`.replace('  ', ' ') : `${some ? 'Part paid' : 'Invoice sent'}, ${lateSaid(due.late).replace(/^Due/, 'due')}`,
      ...(more > 0 ? { also: `${pounds(more)} more to invoice` } : {}),
      ...(due ? { late: due.late } : {}),
    }
  }
  if (x.ready !== undefined) {
    const when = j.finished_at ? `Completed ${dated(dayOf(j.finished_at))}` : 'Completed'
    return { why: `${when}, not invoiced yet`, ...(x.ready ? {} : { also: is ? 'No time or materials recorded' : 'No price entered' }) }
  }
  return { why: !x.going ? (is ? 'Work started, nothing to charge yet' : 'Work started, no price entered') : is ? `Part done, ${pounds(is.due.net)} before VAT so far` : 'Part done, at an agreed price', also: 'Not invoiced yet' }
}
