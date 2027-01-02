// Tasks: what somebody has been asked to do, once or again and again, and what they have put down for themselves. From how
// often it comes round this works out each time it is due, and from what has been said and signed off, how each of those
// times stands.
//
// One that has been given out is for each person by themselves. One that is private is one thing to do for everybody who is
// in on it, so what has been said of it is the same for all of them, whoever said it.

import { choicesOf } from './choices'
import { daysOff } from './holidays'
import { idFor } from './ids'
import { covers } from './leave'
import type { All, Bonus, Day, Done, Every, ID, Pass, Staff, Todo } from './types'
import { addDays, addMonths, brief, dayOf, DAYS, daysBetween, range, saying, today, weekday } from './when'

export const EVERY: Record<Every, { name: string; each: string }> = {
  once: { name: 'Once', each: 'One-off' },
  days: { name: 'Certain days of the week', each: 'Certain days' },
  week: { name: 'Every week', each: 'Every week' },
  fortnight: { name: 'Every two weeks', each: 'Every two weeks' },
  month: { name: 'Every month', each: 'Every month' },
  quarter: { name: 'Every three months', each: 'Every three months' },
  year: { name: 'Every year', each: 'Every year' },
}
/** todo: still to do. late: past its day. missed: past its day, and another has come round since. said: they say it is done. not: they say it is not. back: looked at and sent back. met: signed off, or one of their own that is done. */
export type TurnState = 'todo' | 'late' | 'missed' | 'said' | 'not' | 'back' | 'met'
/** One task, for one person, for one of the times it is due. */
export interface Turn {
  todo: Todo
  who: ID
  due: Day
  state: TurnState
  done?: Done
  pass?: Pass
}
export const TURN: Record<TurnState, { name: string; look?: 'good' | 'warn' | 'bad' | 'info' }> = {
  todo: { name: 'To do' },
  late: { name: 'Overdue', look: 'bad' },
  missed: { name: 'Missed', look: 'bad' },
  said: { name: 'Awaiting sign-off', look: 'info' },
  not: { name: 'Not completed', look: 'warn' },
  back: { name: 'Returned', look: 'bad' },
  met: { name: 'Signed off', look: 'good' },
}
/** What all of this is worked out from. */
export type Known = Pick<All, 'todos' | 'dones' | 'passes' | 'staff' | 'leave' | 'settings'>

/** The marks that what is said about it, and the sign-off, go by. One that is only done once keeps the same ones if its day is changed. */
export const turnId = (what: 'done' | 'pass', t: Pick<Todo, 'id' | 'every' | 'private'>, who: ID, due: Day): ID => idFor(what, t.id, t.private ? 'all' : who, t.every === 'once' ? 'once' : due)
/** How it stands, in a word or two. What nobody had to sign off was not. */
export const stands = (t: Pick<Turn, 'state' | 'pass'>): string => (t.state === 'met' && !t.pass?.passed ? 'Completed' : TURN[t.state].name)

/** "Every week", "Mon, Wed and Fri", "One-off". */
export function howOften(t: Pick<Todo, 'every' | 'days'>): string {
  if (t.every !== 'days') return EVERY[t.every].each
  const d = [...t.days].sort()
  if (d.length === 7) return 'Every day'
  if (d.join() === '1,2,3,4,5') return 'Monday to Friday'
  if (d.length === 1) return `Every ${DAYS[d[0] - 1]}`
  const names = d.map((n) => DAYS[n - 1].slice(0, 3))
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
/** It has been brought to an end, or was only for so long. One that is done once has not ended until it has been taken away. */
export const isOver = (t: Pick<Todo, 'every' | 'starts_on' | 'ends_on'>, day = today()): boolean => !!t.ends_on && (t.every === 'once' ? t.ends_on < t.starts_on : t.ends_on < day)

/** Whether it is for somebody: it was given to them, or it is private and they are in on it. */
export const isFor = (all: Pick<All, 'staff'>, t: Pick<Todo, 'staff' | 'private' | 'by_id'>, who: ID): boolean => (t.private ? t.by_id === who || t.staff.includes(who) : t.staff.length ? t.staff.includes(who) : !!all.staff[who] && !all.staff[who].boss)
/** Everybody it is for. One that is for every employee is not for the creator. */
export const peopleFor = (all: Pick<All, 'staff'>, t: Pick<Todo, 'staff' | 'private' | 'by_id'>): Staff[] => Object.values(all.staff).filter((s) => s.active && isFor(all, t, s.id))
/** Nobody is in on it but whoever made it. */
export const isAlone = (t: Pick<Todo, 'private' | 'staff'>): boolean => t.private && !t.staff.length
/** What is wanted of whoever does it: a photo, a word of what was done or a photo, or nothing. Somebody's own list, which nobody else is in on, is theirs to tick off. */
export const wants = (t: Pick<Todo, 'photo' | 'told' | 'private' | 'staff'>): 'photo' | 'told' | undefined => (t.photo ? 'photo' : t.told && !isAlone(t) ? 'told' : undefined)

const byCreator = (all: Pick<All, 'staff'>, t: Pick<Todo, 'by_id'>) => !t.by_id || !all.staff[t.by_id] || all.staff[t.by_id].boss
/** Whether somebody can sign it off: whoever asked for it, and the creator, unless it is private and they are not in on it. */
export const canSign = (all: Pick<All, 'staff'>, t: Todo, who: ID): boolean => t.by_id === who || (!!all.staff[who]?.boss && (!t.private || t.staff.includes(who)))
/** And whether it waits for them to. It is for whoever asked, and where they have left, for the creator. */
export const isTheirsToSign = (all: Pick<All, 'staff'>, t: Todo, who: ID): boolean =>
  t.by_id === who || (canSign(all, t, who) && ((!t.private && byCreator(all, t)) || !all.staff[t.by_id ?? '']?.active))
/** Whether somebody can change it, share it and take it away. */
export const canChange = (all: Pick<All, 'staff'>, t: Todo, who: ID): boolean => t.by_id === who || (!!all.staff[who]?.boss && !t.private)

const MONTHS: Partial<Record<Every, number>> = { month: 1, quarter: 3, year: 12 }
const WEEKS: Partial<Record<Every, number>> = { week: 7, fortnight: 14 }
/** The days between two that fall on certain days of the week, leaving out somebody's leave and the days that the company is shut. For the whole team, only the days that it is shut. */
export function daysIn(all: Pick<Known, 'leave' | 'settings'>, days: number[], who: ID, first: Day, last: Day): Day[] {
  if (first > last) return []
  const shut = daysOff(first, last, choicesOf(Object.values(all.settings)[0]))
  const off = who ? Object.values(all.leave).filter((l) => l.staff_id === who && l.state === 'agreed' && l.from_on <= last && l.to_on >= first) : []
  // half a day off leaves the other half to do it in
  return range(first, last).filter((d) => days.includes(weekday(d)) && !shut.has(d) && !off.some((l) => covers(l, d) === 'whole'))
}
/** The days between two that it is due on, for somebody. One for certain days of the week leaves out their leave, and the days that the company is shut. */
export function dueDays(all: Known, t: Todo, who: ID, from: Day, to: Day): Day[] {
  // for somebody's own list it goes by their own leave. With others in on it, it is the same days for all of them
  if (t.private) who = t.staff.length ? '' : (t.by_id ?? '')
  const here = t.staff.length || t.private ? undefined : all.staff[who] && dayOf(all.staff[who].created_at)
  if (t.every === 'once') return t.starts_on >= from && t.starts_on <= to && !(here && here > t.starts_on) && !isOver(t) ? [t.starts_on] : []
  // nothing is asked of anybody from before they were put on it
  const first = [t.starts_on, t.since[who], here].reduce<Day>((a, b) => (b && b > a ? b : a), from)
  const last = t.ends_on && t.ends_on < to ? t.ends_on : to
  if (first > last) return []
  if (t.every === 'days') return daysIn(all, t.days, who, first, last)
  const [weeks, months] = [WEEKS[t.every], MONTHS[t.every]]
  const nth = (n: number): Day => (weeks ? addDays(t.starts_on, weeks * n) : addMonths(t.starts_on, months! * n))
  let n = Math.max(0, Math.floor(daysBetween(t.starts_on, first) / (weeks ?? months! * 31)) - 1)
  const out: Day[] = []
  for (let d = nth(n); d <= last; d = nth(++n)) if (d >= first) out.push(d)
  return out
}

/** The next day that one is due, whoever it is for. */
export const nextDue = (all: Known, t: Todo, day = today()): Day | undefined => (t.every === 'once' ? t.starts_on : dueDays({ ...all, leave: {} }, { ...t, private: false, staff: ['any'], since: {}, ends_on: null }, 'any', day, addMonths(day, 13))[0])

const kept = new WeakMap<object, Map<string, (Done | Pass)[]>>()
/** What has been said, or signed off, about one task by one person. Of a private one: by anybody, the latest first. */
function marks<T extends Done | Pass>(rows: Record<ID, T>, t: Pick<Todo, 'id' | 'private'>, who: ID): T[] {
  let by = kept.get(rows)
  if (!by) {
    kept.set(rows, (by = new Map()))
    for (const r of Object.values(rows)) for (const k of [`${r.todo_id} ${r.staff_id}`, r.todo_id]) by.set(k, [...(by.get(k) ?? []), r])
  }
  return (by.get(t.private ? t.id : `${t.id} ${who}`) ?? []) as T[]
}
const at = (r: Done | Pass) => ('said_at' in r ? r.said_at : r.ticked_at)
const on = <T extends Done | Pass>(rows: T[], t: Todo, due: Day): T | undefined => {
  const some = rows.filter((r) => t.every === 'once' || r.due_on === due)
  return some.length > 1 ? some.reduce((a, b) => (at(b) > at(a) ? b : a)) : some[0]
}
/** Another has come round since. */
const passedBy = (all: Known, t: Todo, who: ID, due: Day, day: Day) => t.every === 'days' || (t.every !== 'once' && dueDays(all, t, who, addDays(due, 1), day).length > 0)

/** How one of the times it is due stands. */
export function turnOn(all: Known, t: Todo, who: ID, due: Day, day = today()): Turn {
  const done = on(marks(all.dones, t, who), t, due)
  const pass = on(marks(all.passes, t, who), t, due)
  if (t.private) who = done?.staff_id ?? who
  const as = (state: TurnState): Turn => ({ todo: t, who, due, state, ...(done ? { done } : {}), ...(pass ? { pass } : {}) })
  if (pass?.passed) return as('met')
  // what somebody asked of themselves has nobody else to sign it off, and nor has what the creator does. It is over with once they say that it is done
  if (done?.said === 'done' && (who === t.by_id || (!t.private && all.staff[who]?.boss))) return as('met')
  // looked at after they last said anything about it
  if (pass && (!done || done.said_at <= pass.ticked_at)) return as('back')
  if (done) return as(done.said === 'done' ? 'said' : 'not')
  return as(due >= day ? 'todo' : passedBy(all, t, who, due, day) ? 'missed' : 'late')
}
/** Each time it is due between two days, for somebody, and whatever was said about it then, the first of them first. */
export function turnsBetween(all: Known, t: Todo, who: ID, from: Day, to: Day, day = today()): Turn[] {
  const days = new Set(dueDays(all, t, who, from, to))
  const said = [...marks(all.dones, t, who), ...marks(all.passes, t, who)]
  if (t.every === 'once') {
    if (said.length && t.starts_on >= from && t.starts_on <= to) days.add(t.starts_on)
  } else for (const r of said) if (r.due_on >= from && r.due_on <= to) days.add(r.due_on)
  return [...days].sort().map((d) => turnOn(all, t, who, d, day))
}
/** What there is to do about it now: whatever is waiting on somebody, what is late, and the next time it is due. */
export function turnsNow(all: Known, t: Todo, who: ID, day = today()): Turn[] {
  if (t.every === 'once') return turnsBetween(all, t, who, t.starts_on, t.starts_on, day).filter((x) => x.state !== 'met')
  const back = { days: 1, week: 8, fortnight: 15, month: 32, quarter: 93, year: 367 }[t.every]
  const next = dueDays(all, t, who, day, addDays(day, Math.max(35, back)))[0]
  const last = dueDays(all, t, who, addDays(day, -back), addDays(day, -1)).at(-1)
  const days = new Set([...marks(all.dones, t, who), ...marks(all.passes, t, who)].map((r) => r.due_on))
  if (last) days.add(last)
  if (next) days.add(next)
  return [...days].sort().map((d) => turnOn(all, t, who, d, day)).filter((x) => x.state !== 'met' && x.state !== 'missed' && !(x.state === 'not' && x.due < day && passedBy(all, t, who, x.due, day)))
}

const byDue = (a: Turn, b: Turn) => (a.due === b.due ? a.todo.title.localeCompare(b.todo.title) : a.due < b.due ? -1 : 1)
/** It is for whoever has been asked to do it to do something about. */
export const isOpen = (t: Turn): boolean => t.state === 'todo' || t.state === 'late' || t.state === 'back' || t.state === 'not'
/** And today, if not before. */
export const isPressing = (t: Turn, day = today()): boolean => t.state === 'late' || t.state === 'back' || (isOpen(t) && t.due <= day)
/** Everything somebody has been asked to do, that matters now. What they are waited on for comes first. */
export function tasksOf(all: Known, who: ID, day = today()): Turn[] {
  if (!all.staff[who]) return []
  return Object.values(all.todos)
    .filter((t) => isFor(all, t, who))
    .flatMap((t) => turnsNow(all, t, who, day))
    .sort((a, b) => Number(isPressing(b, day)) - Number(isPressing(a, day)) || byDue(a, b))
}
/** What is over and done with, one way or the other, the latest first. */
export function pastOf(all: Known, who: ID, since: Day, day = today()): Turn[] {
  return Object.values(all.todos)
    // somebody who has been taken off one is left with what they did
    .flatMap((t) => turnsBetween(all, t, who, since, addDays(day, 400), day).filter((x) => isFor(all, t, who) || (!t.private && (x.done ?? x.pass))))
    .filter((x) => x.state === 'met' || x.state === 'missed' || (x.state === 'not' && x.due < day && passedBy(all, x.todo, who, x.due, day)))
    .sort((a, b) => -byDue(a, b))
}
/** Everything that is said to be done and nobody has looked at yet, the longest waiting first: what waits for `me`, or, with `others`, what they can sign off and somebody else has asked for. */
export function toSignOff(all: Known, me: ID, day = today(), others = false): Turn[] {
  return Object.values(all.dones)
    .filter((d) => {
      const t = all.todos[d.todo_id]
      return d.said === 'done' && !!t && !!all.staff[d.staff_id]?.active && isTheirsToSign(all, t, me) !== others && canSign(all, t, me)
    })
    .map((d) => turnOn(all, all.todos[d.todo_id], d.staff_id, d.due_on, day))
    .filter((x) => x.state === 'said')
    .sort((a, b) => (a.done!.said_at < b.done!.said_at ? -1 : 1))
}
/** What nobody has done by the day it was due, across everybody that somebody has given something to. The creator hears of all of it. What is private is on the list of whoever is in on it. */
export const overdue = (all: Known, me: ID, day = today()): Turn[] =>
  Object.values(all.todos)
    .filter((t) => !t.private && (t.by_id === me || all.staff[me]?.boss))
    .flatMap((t) => peopleFor(all, t).flatMap((s) => turnsNow(all, t, s.id, day).filter((x) => x.state === 'late' || (x.state === 'not' && x.due < day))))
    .sort(byDue)
/** The tasks that somebody has to have had signed off before a bonus is paid, for the week or the month it is for. */
export const neededFor = (all: Known, b: Pick<Bonus, 'id'>, who: ID, from: Day, to: Day, day = today()): Turn[] =>
  who ? Object.values(all.todos).filter((t) => t.bonus_id === b.id && !t.private && isFor(all, t, who)).flatMap((t) => turnsBetween(all, t, who, from, to, day)).sort(byDue) : []

/** "Due today", "Due Friday 8 January", "Overdue since 3 January". */
export function dueWords(t: Pick<Turn, 'due' | 'state'>, day = today()): string {
  if (t.state === 'late' || t.state === 'missed') return daysBetween(t.due, day) === 1 ? 'Was due yesterday' : `Was due ${brief(t.due)}`
  return `Due ${saying(t.due, day)}`
}
