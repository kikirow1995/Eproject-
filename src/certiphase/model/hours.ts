// Hours worked: adding them up, and spotting what does not look right.

import type { Day, Person, Time, TimeState } from './types'
import { at, dayOf, minutes, weekday, weekOf } from './when'

export const TIME_STATE: Record<TimeState, string> = { open: 'Not submitted', sent: 'Awaiting approval', queried: 'Query raised', agreed: 'Approved' }

/** Hours in it, less the break. One still running is counted up to now. */
export const worked = (t: Pick<Time, 'starts' | 'ends' | 'break_mins'>, now = Date.now()): number =>
  Math.max(0, ((t.ends ? Date.parse(t.ends) : now) - Date.parse(t.starts)) / 3600000 - (t.break_mins || 0) / 60)
export const total = (all: Pick<Time, 'starts' | 'ends' | 'break_mins'>[], now = Date.now()): number => all.reduce((n, t) => n + worked(t, now), 0)

/** Hours somebody is expected to do in a week. */
export const expected = (p: Pick<Person, 'days' | 'day_start' | 'day_end' | 'break_mins'>): number => p.days.length * dayHours(p)
export const dayHours = (p: Pick<Person, 'day_start' | 'day_end' | 'break_mins'>): number => Math.max(0, (minutes(p.day_end) - minutes(p.day_start) - p.break_mins) / 60)

export interface Week {
  days: { day: Day; times: Time[]; hours: number }[]
  times: Time[]
  hours: number
  /** The state of all of it: agreed only when every bit is. */
  state: TimeState | 'none'
}
export function weekFor(all: Time[], who: string, day: Day, now = Date.now()): Week {
  const days = weekOf(day).map((d) => {
    const times = all.filter((t) => t.staff_id === who && dayOf(t.starts) === d).sort((a, b) => (a.starts < b.starts ? -1 : 1))
    return { day: d, times, hours: total(times, now) }
  })
  const times = days.flatMap((d) => d.times)
  const has = (s: TimeState) => times.some((t) => t.state === s)
  return { days, times, hours: total(times, now), state: !times.length ? 'none' : has('queried') ? 'queried' : has('open') ? 'open' : has('sent') ? 'sent' : 'agreed' }
}

/** Anything about a week that wants a second look. More than 48 hours is the most the law lets most people average. */
export function lookAt(w: Week, p?: Person): string[] {
  const out: string[] = []
  if (w.hours > 48) out.push('Over 48 hours')
  for (const d of w.days) {
    const over = d.times.some((t, i) => d.times.some((u, j) => j > i && t.ends && u.starts < t.ends && t.starts < (u.ends ?? '9')))
    const name = new Date(at(d.day, '12:00')).toLocaleDateString('en-GB', { weekday: 'long' })
    if (over) out.push(`${name}: overlapping entries`)
    if (d.hours > 12) out.push(`${name}: over 12 hours`)
    if (d.hours > 6 && !d.times.some((t) => t.break_mins) && d.times.length === 1) out.push(`${name}: no break recorded`)
    if (p && d.hours && !p.days.includes(weekday(d.day))) out.push(`${name}: outside normal working days`)
  }
  return out
}
