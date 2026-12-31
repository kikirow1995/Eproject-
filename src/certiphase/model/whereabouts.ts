// Where everybody is just now, what is waiting for the creator, and what has been going on.

import type { All, Day, ID, Kit, Logged, Time, Visit } from './types'
import { covers, LEAVE, needsFitNote, offOn } from './leave'
import { isLive, STATUS } from './jobs'
import { addDays, addMonths, between, brief, dayOf, daysBetween, isOn, timeOf } from './when'

const list = <T>(rows: Record<ID, T>): T[] => Object.values(rows)

export interface Whereabouts {
  on?: Time
  words: string
  under: string
  job?: ID
  off?: boolean
}
export function whereIs(all: All, who: ID, now: string): Whereabouts {
  const day = dayOf(now)
  const times = list(all.times).filter((t) => t.staff_id === who)
  const on = times.find((t) => !t.ends)
  if (on) {
    const j = on.job_id ? all.jobs[on.job_id] : undefined
    return { on, job: j?.id, words: j ? j.number : { job: 'On a job', travel: 'Travelling', yard: 'Yard / office', training: 'Training', other: 'Working' }[on.kind], under: j ? j.title : `Since ${timeOf(on.starts)}` }
  }
  // one that began last night, or some days ago, and is not over is where they are due as well. One that is finished already, or has been cancelled, is not
  const next = list(all.visits).filter((v) => v.staff.includes(who) && v.ends > now && dayOf(v.starts) <= day && v.job_id && all.jobs[v.job_id] && isLive(all.jobs[v.job_id])).sort((a, b) => (a.starts < b.starts ? -1 : 1))[0]
  const off = offOn(list(all.leave), day).find((l) => l.staff_id === who)
  const half = !!off && covers(off, day) === 'half'
  if (off && !(half && next)) return { off: true, words: LEAVE[off.kind].name, under: off.to_on > day ? `Until ${brief(off.to_on)}` : half ? 'Half day' : 'Today' }
  if (next) return { job: next.job_id!, words: next.starts > now ? `Starts ${timeOf(next.starts)}` : 'Not clocked in', under: all.jobs[next.job_id!]?.title ?? '' }
  const last = times.filter((t) => dayOf(t.ends!) === day).sort((a, b) => (a.ends! < b.ends! ? 1 : -1))[0]
  return last ? { words: `Finished ${timeOf(last.ends!)}`, under: '' } : { words: 'Not scheduled today', under: '' }
}

/** Visits still to come that nobody will be at, as everybody they are booked for has left: somebody else has to go, or a customer waits in for nobody. Soonest first. */
export const nobodyAt = (all: All, now: string): Visit[] =>
  list(all.visits).filter((v) => v.ends > now && !v.staff.some((s) => all.staff[s]?.active) && (v.job_id ? !!all.jobs[v.job_id] && isLive(all.jobs[v.job_id]) : v.kind === 'quote')).sort((a, b) => (a.starts < b.starts ? -1 : 1))

/** Dates to keep an eye on: cards, and vans, testers and tools that are due again. */
export interface Coming {
  key: string
  on: string
  what: string
  whose: string
  page: 'person' | 'kit' | 'certs'
  id?: ID
}
export function comingUp(all: All, day: string, within = 42): Coming[] {
  const out: Coming[] = []
  const soon = (d: string | null) => !!d && daysBetween(day, d) <= within
  for (const q of list(all.quals)) if (soon(q.until_on) && all.staff[q.staff_id]?.active) out.push({ key: q.id, on: q.until_on!, what: q.name, whose: all.staff[q.staff_id].name, page: 'person', id: q.staff_id })
  for (const k of list(all.kit)) if (!k.retired) for (const d of k.dates) if (soon(d.on)) out.push({ key: k.id + d.name, on: d.on, what: d.name, whose: [k.name, k.ident].filter(Boolean).join(' '), page: 'kit', id: k.id })
  return out.sort((a, b) => (a.on < b.on ? -1 : 1))
}

/** What somebody has been given that is due for something, soonest first: the MOT on their van, the calibration of their tester. */
export const dueOf = (kit: Kit[], who: ID, day: Day, within = 30): { kit: Kit; name: string; on: Day }[] =>
  kit.filter((k) => !k.retired && k.staff_id === who).flatMap((k) => k.dates.filter((d) => d.on && daysBetween(day, d.on) <= within).map((d) => ({ kit: k, name: d.name, on: d.on }))).sort((a, b) => (a.on < b.on ? -1 : 1))
/**
 * When something is due again once it has been done. A test, a calibration or a service is good for a year from the day it is done, and
 * insurance and road tax run on from the day they were due. An MOT keeps its day when it is done in the last month of the old one: done
 * any earlier, or when that has run out, it is for a year from then, and its last day is the one before.
 */
export function dueAgain(kind: Kit['kind'], name: string, on: Day, day: Day): Day {
  if (kind === 'van' && /\bmot\b/i.test(name)) return on >= day && on < addMonths(day, 1) ? addMonths(on, 12) : addDays(addMonths(day, 12), -1)
  return addMonths(kind === 'van' && /insur|tax/i.test(name) && on > day ? on : day, 12)
}

export interface Happened {
  key: string
  at: string
  who: ID | null
  words: string
  job?: ID
  look: 'made' | 'booked' | 'status' | 'note' | 'photo' | 'leave'
  status?: string
  text?: string
}
const SAID: Record<Logged['what'], (l: Logged) => string> = {
  made: () => 'created the job',
  booked: (l) => `scheduled a visit: ${l.detail}`,
  moved: (l) => `rescheduled the visit: ${l.detail}`,
  unbooked: (l) => `removed the visit: ${l.detail}`,
  status: (l) => ({ booked: 'scheduled the job', going: 'started', unfinished: 'marked the job as needing a return visit', finished: 'completed the job', closed: 'closed the job', cancelled: 'cancelled the job', new: 'returned the job to unscheduled' })[l.detail] ?? STATUS[l.detail as keyof typeof STATUS]?.name ?? 'updated the job',
}
/** What has happened lately, on one job or on all of them, newest first. */
export function happened(all: All, job?: ID, most = 60): Happened[] {
  const out: Happened[] = []
  for (const l of list(all.log)) if (!job || l.job_id === job) out.push({ key: l.id, at: l.created_at, who: l.by_id, words: SAID[l.what](l), job: l.job_id, look: l.what === 'status' ? 'status' : l.what === 'made' ? 'made' : 'booked', status: l.detail })
  for (const n of list(all.notes)) if (!job || n.job_id === job) out.push({ key: n.id, at: n.created_at, who: n.by_id, words: 'added a note', text: n.text, job: n.job_id, look: 'note' })
  // photos sent in one go are one thing
  const shots = list(all.files).filter((f) => f.job_id && (!job || f.job_id === job) && f.type.startsWith('image/') && f.kind !== 'invoice').sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  let last: (Happened & { n: number }) | undefined
  for (const f of shots) {
    if (last && last.job === f.job_id && last.who === f.by_id && Date.parse(f.created_at) - Date.parse(last.at) < 1800000) {
      last.n++
      last.at = f.created_at
      last.words = `added ${last.n} photos`
    } else {
      last = { key: f.id, at: f.created_at, who: f.by_id, words: 'added a photo', job: f.job_id!, look: 'photo', n: 1 }
      out.push(last)
    }
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, most)
}

/** What somebody has on for a day, for a line across the page. */
export const dayFor = (all: All, who: ID, day: string): Visit[] => list(all.visits).filter((v) => v.staff.includes(who) && isOn(v, day)).sort((a, b) => (a.starts < b.starts ? -1 : 1))
export { between, needsFitNote }
