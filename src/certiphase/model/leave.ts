// How many days off somebody has had, has booked, and has left.

import { daysOff } from './holidays'
import type { Choices, Day, ID, Leave, LeaveKind, LeaveState, Person, Visit } from './types'
import { addDays, addMonths, dayOf, daysBetween, lastOn, range, today, weekday } from './when'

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
/** What some leave comes to. Once it is agreed it is what it was agreed as, whatever hours they work now. Sickness goes on until they are back, so it is always counted. */
export const comesTo = (l: Pick<Leave, 'from_on' | 'to_on' | 'from_half' | 'to_half' | 'kind' | 'state' | 'days'>, who: Pattern, choices: Pick<Choices, 'leave' | 'shut'>): number =>
  l.kind !== 'sick' && l.state === 'agreed' && l.days !== null ? Number(l.days) : workingDays(l, who, choices)
/** How much of a day it takes: all of it, half of it, or none. */
export const covers = (l: Span, day: Day): 'whole' | 'half' | undefined =>
  day < l.from_on || day > l.to_on ? undefined : (day === l.from_on && l.from_half) || (day === l.to_on && l.to_half) ? 'half' : 'whole'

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

/** What some leave comes to inside a stretch of time, such as a leave year, or the month that somebody is being paid for. */
export const within = (l: Leave, from: Day, to: Day, who: Pattern, choices: Pick<Choices, 'leave' | 'shut'>): number =>
  l.from_on >= from && l.to_on <= to ? comesTo(l, who, choices) : workingDays(inside(l, from, to), who, choices)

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

/** Where somebody stands with their holidays in the leave year that a day is in. `now`: what is over by then has been taken and the rest is booked, whichever year it is that is looked at. */
export function balance(who: Person | undefined, theirs: Leave[], choices: Choices, on = today(), now = on): Balance {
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
    // what was booked for after somebody has left is not had
    if (l.kind !== 'holiday' || l.to_on < year.from || l.from_on > to || (l.state !== 'agreed' && l.state !== 'asked')) continue
    const n = within(l, year.from, to, p, choices)
    if (l.state === 'asked') asked += n
    else if (l.to_on < now) taken += n
    else if (l.from_on > now) booked += n
    else {
      const so_far = Math.min(n, workingDays({ ...inside(l, year.from, to), to_on: now, to_half: false }, p, choices))
      taken += so_far
      booked += n - so_far
    }
  }
  return { year, whole, banks, taken, booked, asked, left: whole - banks - taken - booked }
}
/** What some holiday would take out of each leave year that it is in, and what there would then be left of it. `theirs`: the rest of what they have. */
export function takes(l: Span, who: Person | undefined, theirs: Leave[], choices: Choices): { year: Balance['year']; days: number; left: number }[] {
  const out: { year: Balance['year']; days: number; left: number }[] = []
  for (let day = l.from_on; day <= l.to_on && out.length < 5; ) {
    const b = balance(who, theirs, choices, day)
    const days = workingDays(inside(l, b.year.from, b.year.to), who ?? { days: choices.day.days }, choices)
    if (days) out.push({ year: b.year, days, left: b.left - b.asked - days })
    day = addDays(b.year.to, 1)
  }
  return out
}
/** What is in the way of saying yes to some leave: what they are booked for, whoever else is off, and holiday that they do not have. */
export function inTheWay(l: Span & Pick<Leave, 'id' | 'staff_id' | 'kind'>, visits: Visit[], leave: Leave[], who: Person | undefined, choices: Choices): { visits: Visit[]; off: ID[]; over: number } {
  return {
    // something that they put in their calendar for themselves is their own affair
    visits: visits.filter((v) => v.kind !== 'own' && v.staff.includes(l.staff_id) && dayOf(v.starts) <= l.to_on && lastOn(v.starts, v.ends) >= l.from_on).sort((a, b) => (a.starts < b.starts ? -1 : 1)),
    off: [...new Set(leave.filter((x) => x.id !== l.id && x.staff_id !== l.staff_id && x.state === 'agreed' && x.from_on <= l.to_on && x.to_on >= l.from_on).map((x) => x.staff_id))],
    over: l.kind === 'holiday' ? takes(l, who, leave.filter((x) => x.staff_id === l.staff_id && x.id !== l.id && x.state === 'agreed'), choices).reduce((n, x) => n + Math.max(0, -x.left), 0) : 0,
  }
}

/** Days in a row off sick, weekends and all, which is how it is counted for a fit note. */
export const daysIll = (l: Span): number => daysBetween(l.from_on, l.to_on) + 1
/** The same for all of somebody's sickness in a leave year: only the days that are in it, and each of them once. */
export const illIn = (theirs: Leave[], from: Day, to: Day): number => new Set(theirs.filter((l) => l.kind === 'sick' && l.state === 'agreed' && l.from_on <= to && l.to_on >= from).flatMap((l) => range(l.from_on < from ? from : l.from_on, l.to_on > to ? to : l.to_on))).size
/** A doctor's note is needed for more than seven days in a row. */
export const needsFitNote = (l: Pick<Leave, 'kind' | 'from_on' | 'to_on' | 'file_id' | 'from_half' | 'to_half' | 'state'>): boolean => l.kind === 'sick' && l.state === 'agreed' && daysIll(l) > 7 && !l.file_id

/** Whoever is off on a day. */
export const offOn = (all: Leave[], day: Day): Leave[] => all.filter((l) => l.state === 'agreed' && l.from_on <= day && l.to_on >= day)
export const half = (n: number): string => (n % 1 ? `${Math.floor(n) || ''}½` : String(n))
export const days = (n: number): string => `${half(n)} ${n === 1 || n === 0.5 ? 'day' : 'days'}`
/** What is left, so that it also reads right when there is none, or when more has been had than there was. */
export const holidayLeft = (n: number): string => (n > 0 ? `${days(n)} of holiday remaining` : n < 0 ? `${days(-n)} over holiday allowance` : 'No holiday remaining')
