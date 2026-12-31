// Hours worked: adding them up, and spotting what does not look right.

import type { Day, Moment, Person, Time, TimeState } from './types'
import { addDays, at, dayOf, meets, minutes, span, weekday, weekOf } from './when'

export const TIME_STATE: Record<TimeState, string> = { open: 'Not submitted', sent: 'Awaiting approval', queried: 'Query raised', agreed: 'Approved' }

/** Hours in it, less the break. One still running is counted up to now. To the minute, so that what is shown for each of them adds up to what is shown for them all. */
export const worked = (t: Pick<Time, 'starts' | 'ends' | 'break_mins'>, now = Date.now()): number =>
  Math.max(0, Math.round(((t.ends ? Date.parse(t.ends) : now) - Date.parse(t.starts)) / 60000) - (t.break_mins || 0)) / 60
export const total = (all: Pick<Time, 'starts' | 'ends' | 'break_mins'>[], now = Date.now()): number => all.reduce((n, t) => n + worked(t, now), 0)

/** Still clocked in from the day before, or for longer than anybody works: they may have forgotten to clock out, so it is not taken for granted that they have only just finished. A call-out that goes on past midnight is neither. */
export const leftOn = (starts: Moment, now = Date.now()): boolean => {
  const hours = (now - Date.parse(starts)) / 3600000
  return hours > 13 || (hours > 6 && dayOf(starts) !== dayOf(new Date(now)))
}

/** Hours somebody is expected to do in a week. None, for somebody with no days of their own, who comes in when they are asked to. */
export const expected = (p: Pick<Person, 'days' | 'day_start' | 'day_end' | 'break_mins'>): number => p.days.length * dayHours(p)
/** Somebody on nights finishes at an earlier time than they start. */
export const dayHours = (p: Pick<Person, 'day_start' | 'day_end' | 'break_mins'>): number => Math.max(0, (((minutes(p.day_end) - minutes(p.day_start) + 1440) % 1440) - p.break_mins) / 60)

/** The break to start with: what is usual for them, once it is long enough to have had one. */
export const breakFor = (hours: number, usually: number): number => (hours > 6 ? usually : 0)

export interface Week {
  /** `twice`: one of them is still going on when another begins. */
  days: { day: Day; times: Time[]; hours: number; twice: boolean }[]
  times: Time[]
  hours: number
  /** The state of all of it: agreed only when every bit is. */
  state: TimeState | 'none'
}
export function weekFor(all: Time[], who: string, day: Day, now = Date.now()): Week {
  const week = weekOf(day)
  // and the Monday after it, which a Sunday night can run into
  const by = new Map([...week, addDays(week[6], 1)].map((d): [Day, Time[]] => [d, []]))
  for (const t of all) if (t.staff_id === who) by.get(dayOf(t.starts))?.push(t)
  const near = [...by.values()].flatMap((some) => some.sort((a, b) => (a.starts < b.starts ? -1 : 1)))
  const days = week.map((d) => {
    const times = by.get(d)!
    return { day: d, times, hours: total(times, now), twice: times.some((t) => near.slice(near.indexOf(t) + 1).some((u) => meets(t, u, now))) }
  })
  const times = days.flatMap((d) => d.times)
  // one that is still going cannot have been sent in yet, and says nothing about the rest
  const ended = times.filter((t) => t.ends)
  const has = (s: TimeState) => (ended.length ? ended : times).some((t) => t.state === s)
  return { days, times, hours: total(times, now), state: !times.length ? 'none' : has('queried') ? 'queried' : has('open') ? 'open' : has('sent') ? 'sent' : 'agreed' }
}

/** What has been sent in is what is approved: the rest of a week that is still being worked is looked at when it has been. `own`: the creator's own hours, which there is nobody to send in to, so it is all of them that are over. */
export const sentIn = (w: Pick<Week, 'times'>, own = false): Time[] => w.times.filter((t) => (own ? !!t.ends && t.state !== 'agreed' : t.state === 'sent'))
/** What approving it leaves out, to be said beside it. */
export function leftOut(w: Pick<Week, 'times'>, own = false): string[] {
  if (own || !sentIn(w).length) return []
  return ([['open', 'not submitted yet'], ['queried', 'with a query raised']] as const).flatMap(([state, words]) => {
    const n = total(w.times.filter((t) => t.ends && t.state === state))
    return n ? [`${span(n)} ${words}`] : []
  })
}

/** Anything about a week that wants a second look. More than 48 hours is the most the law lets most people average. */
export function lookAt(w: Week, p?: Person): string[] {
  const out: string[] = []
  if (w.hours > 48) out.push('Over 48 hours')
  for (const d of w.days) {
    const name = new Date(at(d.day, '12:00')).toLocaleDateString('en-GB', { weekday: 'long' })
    const odd = [d.twice && 'overlapping entries', d.hours > 12 && 'over 12 hours', d.hours > 6 && !d.times.some((t) => t.break_mins) && d.times.length === 1 && 'no break recorded', p && d.hours > 0 && p.days.length > 0 && !p.days.includes(weekday(d.day)) && 'outside normal working days'].filter(Boolean)
    if (odd.length) out.push(`${name}: ${odd.join(', ')}`)
  }
  return out
}
