// Where everybody is just now, what is waiting for the creator, and what has been going on.

import type { All, ID, Logged, Time, Visit } from './types'
import { LEAVE, needsFitNote, offOn } from './leave'
import { STATUS } from './jobs'
import { between, brief, dayOf, daysBetween, timeOf } from './when'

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
  const off = offOn(list(all.leave), day).find((l) => l.staff_id === who)
  if (off) return { off: true, words: LEAVE[off.kind].name, under: off.to_on > day ? `Until ${brief(off.to_on)}` : 'Today' }
  const next = list(all.visits).filter((v) => v.staff.includes(who) && v.ends > now && dayOf(v.starts) === day && v.job_id).sort((a, b) => (a.starts < b.starts ? -1 : 1))[0]
  if (next) return { job: next.job_id!, words: next.starts > now ? `Starts ${timeOf(next.starts)}` : 'Not clocked in', under: all.jobs[next.job_id!]?.title ?? '' }
  const last = times.filter((t) => dayOf(t.starts) === day).sort((a, b) => (a.ends! < b.ends! ? 1 : -1))[0]
  return last ? { words: `Finished ${timeOf(last.ends!)}`, under: '' } : { words: 'Not scheduled today', under: '' }
}

/** Dates to keep an eye on: cards, vans and testers, and certificates that are due again. */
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
export const dayFor = (all: All, who: ID, day: string): Visit[] => list(all.visits).filter((v) => v.staff.includes(who) && dayOf(v.starts) <= day && dayOf(v.ends) >= day).sort((a, b) => (a.starts < b.starts ? -1 : 1))
export { between, needsFitNote }
