// What is still to be bought for every job there is, what is on its way, and what goes back: by job, or by what it is.

import { bitsOf } from './archive'
import { costOf } from './charge'
import { daysOfWork } from './holidays'
import { howMany, isLive, nextVisit, plain } from './jobs'
import type { All, Choices, Day, ID, Job, Material, Visit } from './types'
import { dayOf } from './when'

/** Which of them: what is in each list has that for its state. */
export type Wanted = 'needed' | 'ordered' | 'spare'
export const WANTED = ['needed', 'ordered', 'spare'] as const
/** Nothing is to be bought for a job that is over with. What is on its way can come after that, and what was not used goes back whatever became of the job. */
const SHOWN: Record<Wanted, (j: Job) => boolean> = { needed: isLive, ordered: (j) => isLive(j) || j.status === 'finished', spare: () => true }

export interface JobLot {
  job: Job
  /** When somebody is there next. */
  visit?: Visit
  /** The day that it is wanted by: that of the next visit, or else the day that the job is to be done by. */
  by: Day | null
  list: Material[]
}
/** By job, the one that is wanted the soonest first. Those that nobody has put a day to come after them. */
export function byJob(all: All, which: Wanted, now: string): JobLot[] {
  const visits = Object.values(all.visits)
  const out: JobLot[] = []
  for (const [id, some] of bitsOf(all).materials) {
    const job = all.jobs[id]
    if (!job || !SHOWN[which](job)) continue
    const list = some.filter((m) => m.state === which).sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1))
    if (!list.length) continue
    const visit = isLive(job) ? nextVisit(visits, id, now) : undefined
    out.push({ job, visit, by: visit ? dayOf(visit.starts) : isLive(job) ? job.due_on : null, list })
  }
  const on = (x: JobLot) => `${x.by ?? '9999'} ${x.visit?.starts ?? '~'} ${x.job.number}`
  return out.sort((a, b) => (on(a) < on(b) ? -1 : 1))
}

/** The next day of work after this one. On a Friday that is Monday, as what is wanted then has to be got before the weekend. */
export const nextWork = (day: Day, choices: Pick<Choices, 'leave' | 'shut'>): Day => daysOfWork(day, 2, [1, 2, 3, 4, 5], choices)[1]
/** What is still to be got for the visits up to then. `who`: only where that person goes. */
export function shortFor(all: All, now: string, choices: Pick<Choices, 'leave' | 'shut'>, who?: ID): JobLot[] {
  const by = nextWork(dayOf(now), choices)
  return byJob(all, 'needed', now).filter((x) => x.visit && x.by! <= by && (!who || x.visit.staff.includes(who)))
}

export interface ItemLot {
  key: string
  name: string
  code: string
  qty: number
  unit: string
  list: Material[]
}
const sameUnit = (m: Pick<Material, 'unit'>) => plain(m.unit).replace(/^each$|\s+/g, '').replace(/s$/, '')
const sameName = (m: Pick<Material, 'name'>) => plain(m.name).replace(/\s+/g, ' ').trim()
const sameCode = (m: Pick<Material, 'code'>) => plain(m.code).replace(/[\s-]+/g, '')
/** By what it is: the same thing for several jobs is one line, with how many there are in all. It is the same by its code, or by its name where only one of them has a code. */
export function byItem(list: readonly Material[]): ItemLot[] {
  const coded = new Map<string, ItemLot>()
  const named = new Map<string, ItemLot>()
  const out: ItemLot[] = []
  // those with a code first, so that one without finds it whichever was put down first
  for (const m of [...list].sort((a, b) => Number(!!sameCode(b)) - Number(!!sameCode(a)))) {
    const [code, name] = [sameCode(m), sameName(m)].map((x) => x && `${x}|${sameUnit(m)}`)
    let is = (code && coded.get(code)) || (code ? undefined : named.get(name))
    if (!is) out.push((is = { key: code || name, name: m.name, code: m.code, qty: 0, unit: m.unit, list: [] }))
    is.qty = Math.round((is.qty + Number(m.qty)) * 100) / 100
    is.list.push(m)
    if (code) coded.set(code, is)
    if (!named.has(name)) named.set(name, is)
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'en-GB', { numeric: true }))
}
/** What they come to before VAT, going by the prices that have been put to them, and how many have none. */
export function comesTo(list: readonly Material[], sees: (m: Material) => boolean = () => true): { pence: number; bare: number } {
  let [pence, bare] = [0, 0]
  for (const m of list) {
    if (m.pence === null || m.pence === undefined || !sees(m)) bare++
    else pence += costOf(m)
  }
  return { pence, bare }
}

/** One of them as it is asked for: 4 x RCBO 32 A (RB32), or 50 m of 2.5 mm² twin and earth. */
export const asked = (x: Pick<ItemLot, 'name' | 'code' | 'qty' | 'unit'>): string => {
  const many = howMany(x)
  return `${many}${/\D$/.test(many) ? ' of' : ' x'} ${x.name}${x.code ? ` (${x.code})` : ''}`
}
/** An order, in parts: each under the number of the job that it is for, where it was put together by job. */
export type Parts = { number?: string; items: ItemLot[] }[]
/** The numbers of the jobs that an order is for, as the wholesaler is to have them. `of`: the number of a job, for what was put together by what it is. */
export const numbersOn = (parts: Parts, of: (job: ID) => string | undefined): string[] => [...new Set(parts.flatMap((p) => (!p.items.length ? [] : p.number ? [p.number] : p.items.flatMap((x) => x.list.map((m) => of(m.job_id)?.trim() ?? '')))))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
const and = (list: readonly string[]) => (list.length < 2 ? list.join() : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`)
/** What is sent to whoever it is bought from. The number of each job is on it, and is asked for on what comes back, so that a delivery and its invoice are known for what they are for. */
export function orderWords(parts: Parts, from: { me: string; company: string; phone: string }, of: (job: ID) => string | undefined = () => undefined): string {
  const some = parts.filter((p) => p.items.length)
  const numbers = numbersOn(some, of)
  /** Which of several jobs so many of one thing are for. */
  const split = (x: ItemLot) => {
    const by = new Map<string, number>()
    for (const m of x.list) by.set(of(m.job_id) ?? '', Math.round(((by.get(of(m.job_id) ?? '') ?? 0) + Number(m.qty)) * 100) / 100)
    return numbers.length < 2 || by.has('') ? '' : by.size < 2 ? `, for ${[...by.keys()][0]}` : `, ${and([...by].map(([no, n]) => `${n} for ${no}`))}`
  }
  return [
    'Hello, please could you supply the following:',
    ...some.map((p) => [p.number && `For job ${p.number}:`, ...p.items.map((x) => asked(x) + (p.number ? '' : split(x)))].filter(Boolean).join('\n')),
    numbers.length > 0 && `Our job ${numbers.length === 1 ? 'number is' : 'numbers are'} ${and(numbers)}. Please put ${numbers.length === 1 ? 'it' : 'them'} on the delivery note and the invoice.`,
    [from.me, from.company, from.phone].map((x) => x.trim()).filter(Boolean).join(', '),
  ].filter(Boolean).join('\n\n')
}
