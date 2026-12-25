// How many days off somebody has had, has booked, and has left.

import { daysOff } from './holidays'
import type { Choices, Day, Leave, LeaveKind, LeaveState, Person } from './types'
import { addDays, addMonths, daysBetween, range, today, weekday } from './when'

export const LEAVE: Record<LeaveKind, { name: string; ask: string; counts: boolean }> = {
  holiday: { name: 'Holiday', ask: 'Holiday', counts: true },
  sick: { name: 'Sickness', ask: 'Sickness', counts: false },
  appointment: { name: 'Appointment', ask: 'Appointment', counts: false },
  family: { name: 'Family leave', ask: 'Family leave', counts: false },
  compassionate: { name: 'Compassionate leave', ask: 'Compassionate leave', counts: false },
  unpaid: { name: 'Unpaid leave', ask: 'Unpaid leave', counts: false },
  other: { name: 'Other', ask: 'Other', counts: false },
}
/** How it stands, in words. Sickness is noted, not agreed to. */
export const leaveState = (l: Pick<Leave, 'kind' | 'state'>): string => (l.kind === 'sick' && l.state === 'agreed' ? 'Recorded' : LEAVE_STATE[l.state])
const LEAVE_STATE: Record<LeaveState, string> = { asked: 'Awaiting approval', agreed: 'Approved', declined: 'Declined', cancelled: 'Cancelled' }

type Span = Pick<Leave, 'from_on' | 'to_on' | 'from_half' | 'to_half'>
type Pattern = Pick<Person, 'days'>

/** The working days in it: not the weekend, or whatever days they do not work, and not a bank holiday. */
export function workingDays(l: Span, who: Pattern, choices: Pick<Choices, 'leave' | 'shut'>): number {
  if (l.to_on < l.from_on) return 0
  const off = daysOff(l.from_on, l.to_on, choices)
  const works = (d: Day) => who.days.includes(weekday(d)) && !off.has(d)
  let n = range(l.from_on, l.to_on).filter(works).length
  if (l.from_half && works(l.from_on)) n -= 0.5
  if (l.to_half && works(l.to_on) && !(l.from_on === l.to_on && l.from_half)) n -= 0.5
  return Math.max(0, n)
}

/** The leave year that a day is in: from one, to the other, and what it goes by. */
export function leaveYear(day: Day, starts: string): { from: Day; to: Day; key: string; name: string } {
  const y = Number(day.slice(0, 4))
  const from = day.slice(5) >= starts ? `${y}-${starts}` : `${y - 1}-${starts}`
  const key = from.slice(0, 4)
  return { from, to: addDays(addMonths(from, 12), -1), key, name: starts === '01-01' ? key : `${key}/${String((Number(key) + 1) % 100).padStart(2, '0')}` }
}

/** The part of some leave that is inside a leave year: one over the new year is part of each. */
const inside = (l: Span, from: Day, to: Day): Span => ({
  from_on: l.from_on < from ? from : l.from_on,
  to_on: l.to_on > to ? to : l.to_on,
  from_half: l.from_on >= from && l.from_half,
  to_half: l.to_on <= to && l.to_half,
})

export interface Balance {
  year: ReturnType<typeof leaveYear>
  /** Everything there is for the year, with anything added or taken off. */
  whole: number
  /** Bank holidays and days the company is shut that come out of it. */
  banks: number
  taken: number
  booked: number
  asked: number
  left: number
}

/** Where somebody stands with their holidays in the leave year that a day is in. */
export function balance(who: Person | undefined, theirs: Leave[], choices: Choices, on = today()): Balance {
  const year = leaveYear(on, choices.leave.starts)
  const p: Pick<Person, 'days' | 'leave_days' | 'leave_extra' | 'started_on' | 'left_on'> = who ?? { days: choices.day.days, leave_days: choices.leave.days, leave_extra: {}, started_on: null, left_on: null }
  const extra = Number(p.leave_extra[year.key]) || 0
  let whole = Number(p.leave_days) + extra
  // somebody who starts or goes part way through the year has that much of it, to the nearest half day
  const from = p.started_on && p.started_on > year.from ? p.started_on : year.from
  const to = p.left_on && p.left_on < year.to ? p.left_on : year.to
  if (from > year.to || to < year.from) whole = 0
  else if (from > year.from || to < year.to) whole = Math.ceil((Number(p.leave_days) * (daysBetween(from, to) + 1) * 2) / (daysBetween(year.from, year.to) + 1)) / 2 + extra
  // somebody who starts just before Christmas has not earned the bank holidays there are then, and does not owe them back
  const banks = Math.min(Math.max(0, whole), [...daysOff(from, to, choices)].filter(([d, x]) => x.counts && p.days.includes(weekday(d))).length)
  let taken = 0
  let booked = 0
  let asked = 0
  for (const l of theirs) {
    if (l.kind !== 'holiday' || l.to_on < year.from || l.from_on > year.to || (l.state !== 'agreed' && l.state !== 'asked')) continue
    const whole_of_it = l.from_on >= year.from && l.to_on <= year.to
    const part = inside(l, year.from, year.to)
    // once it is agreed it is what it was agreed as, whatever hours they work now
    const n = l.state === 'agreed' && l.days !== null && whole_of_it ? Number(l.days) : workingDays(part, p, choices)
    if (l.state === 'asked') asked += n
    else if (l.to_on < on) taken += n
    else if (l.from_on > on) booked += n
    else {
      const so_far = Math.min(n, workingDays({ ...part, to_on: on, to_half: false }, p, choices))
      taken += so_far
      booked += n - so_far
    }
  }
  return { year, whole, banks, taken, booked, asked, left: whole - banks - taken - booked }
}

/** Days in a row off sick, weekends and all, which is how it is counted for a fit note. */
export const daysIll = (l: Span): number => daysBetween(l.from_on, l.to_on) + 1
/** A doctor's note is needed for more than seven days in a row. */
export const needsFitNote = (l: Pick<Leave, 'kind' | 'from_on' | 'to_on' | 'file_id' | 'from_half' | 'to_half' | 'state'>): boolean => l.kind === 'sick' && l.state === 'agreed' && daysIll(l) > 7 && !l.file_id

/** Whoever is off on a day. */
export const offOn = (all: Leave[], day: Day): Leave[] => all.filter((l) => l.state === 'agreed' && l.from_on <= day && l.to_on >= day)
export const half = (n: number): string => (n % 1 ? `${Math.floor(n) || ''}½` : String(n))
export const days = (n: number): string => `${half(n)} ${n === 1 || n === 0.5 ? 'day' : 'days'}`
/** What is left, so that it also reads right when there is none, or when more has been had than there was. */
export const holidayLeft = (n: number): string => (n > 0 ? `${days(n)} of holiday remaining` : n < 0 ? `${days(-n)} over holiday allowance` : 'No holiday remaining')
