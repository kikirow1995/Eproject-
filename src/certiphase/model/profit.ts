// What each job is worth, what it has cost, and what is left of it.

import { byItself, costOf, forTime, isBought, minsOf, worthOf } from './charge'
import { worked } from './hours'
import { hourOn } from './rates'
import type { All, ID } from './types'
import { dayOf } from './when'

export interface Profit {
  worth: number
  labour: number
  parts: number
  costs: number
  left: number
  hours: number
  /** Some of the time on it is by somebody with no cost an hour put in, so it looks better than it is. */
  short: boolean
}
let last: { all?: All; are: Map<ID, Profit> } = { are: new Map() }

/** For every job, worked out in one go. */
export function profits(all: All): Map<ID, Profit> {
  if (last.all === all) return last.are
  const are = new Map<ID, Profit>()
  for (const j of Object.values(all.jobs)) {
    are.set(j.id, { worth: worthOf(all, j.id) ?? 0, labour: 0, parts: 0, costs: 0, left: 0, hours: 0, short: false })
  }
  for (const t of Object.values(all.times)) {
    const p = t.job_id && t.ends ? are.get(t.job_id) : undefined
    if (!p) continue
    // what they cost on the day, so that a rise does not change what a job from before it made
    const rate = hourOn(all, t.staff_id, dayOf(t.starts), 'cost_pence')
    const h = worked(t)
    p.hours += h
    // each line in whole pence, so that what is shown of them adds up
    p.labour += forTime(minsOf(t), rate)
    if (!rate) p.short = true
  }
  for (const b of Object.values(all.bills)) {
    const p = b.job_id && !b.record_only ? are.get(b.job_id) : undefined
    if (p) p.parts += Number(b.net_pence ?? 0)
  }
  // anything put on a job with a price but not on an invoice, such as from the van, or on one that is only kept with the job
  for (const m of Object.values(all.materials)) {
    const p = are.get(m.job_id)
    if (p && byItself(all, m) && m.state !== 'needed' && m.state !== 'spare') p.parts += costOf(m)
  }
  for (const c of Object.values(all.costs)) {
    const p = c.job_id && c.state !== 'declined' && !(c.record_only && isBought(c)) ? are.get(c.job_id) : undefined
    if (p) p.costs += Number(c.pence)
  }
  for (const p of are.values()) p.left = p.worth - p.labour - p.parts - p.costs
  last = { all, are }
  return are
}
export const NONE: Profit = { worth: 0, labour: 0, parts: 0, costs: 0, left: 0, hours: 0, short: false }
