// Tasks: what the creator has asked somebody to do, once or again and again. From how often it comes round this
// works out each time it is due, and from what has been said and signed off, how each of those times stands.

import { choicesOf } from './choices'
import { daysOff } from './holidays'
import { idFor } from './ids'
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
/** todo: still to do. late: past its day. missed: past its day, and another has come round since. said: they say it is done. not: they say it is not. back: looked at and sent back. met: signed off, or one of the creator's own that is done. */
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
export const turnId = (what: 'done' | 'pass', t: Pick<Todo, 'id' | 'every'>, who: ID, due: Day): ID => idFor(what, t.id, who, t.every === 'once' ? 'once' : due)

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

/** Everybody it is for. One that is for every employee is not for the creator. */
export const peopleFor = (all: Pick<All, 'staff'>, t: Pick<Todo, 'staff'>): Staff[] => Object.values(all.staff).filter((s) => s.active && (t.staff.length ? t.staff.includes(s.id) : !s.boss))

const MONTHS: Partial<Record<Every, number>> = { month: 1, quarter: 3, year: 12 }
const WEEKS: Partial<Record<Every, number>> = { week: 7, fortnight: 14 }
/** The days between two that fall on certain days of the week, leaving out somebody's leave and the days that the company is shut. For the whole team, only the days that it is shut. */
export function daysIn(all: Pick<Known, 'leave' | 'settings'>, days: number[], who: ID, first: Day, last: Day): Day[] {
  if (first > last) return []
  const shut = daysOff(first, last, choicesOf(Object.values(all.settings)[0]))
  const off = who ? Object.values(all.leave).filter((l) => l.staff_id === who && l.state === 'agreed' && l.from_on <= last && l.to_on >= first) : []
  const away = (d: Day) => off.some((l) => l.from_on <= d && l.to_on >= d && !(d === l.from_on && l.from_half) && !(d === l.to_on && l.to_half))
  return range(first, last).filter((d) => days.includes(weekday(d)) && !shut.has(d) && !away(d))
}
/** The days between two that it is due on, for somebody. One for certain days of the week leaves out their leave, and the days that the company is shut. */
export function dueDays(all: Known, t: Todo, who: ID, from: Day, to: Day): Day[] {
  const here = t.staff.length ? undefined : all.staff[who] && dayOf(all.staff[who].created_at)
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
export const nextDue = (all: Known, t: Todo, day = today()): Day | undefined => (t.every === 'once' ? t.starts_on : dueDays({ ...all, leave: {} }, { ...t, staff: ['any'], since: {}, ends_on: null }, 'any', day, addMonths(day, 13))[0])

const kept = new WeakMap<object, Map<string, (Done | Pass)[]>>()
/** What has been said, or signed off, about one task by one person. */
function marks<T extends Done | Pass>(rows: Record<ID, T>, todo: ID, who: ID): T[] {
  let by = kept.get(rows)
  if (!by) {
    kept.set(rows, (by = new Map()))
    for (const r of Object.values(rows)) by.set(`${r.todo_id} ${r.staff_id}`, [...(by.get(`${r.todo_id} ${r.staff_id}`) ?? []), r])
  }
  return (by.get(`${todo} ${who}`) ?? []) as T[]
}
const on = <T extends Done | Pass>(rows: T[], t: Todo, due: Day): T | undefined => rows.find((r) => t.every === 'once' || r.due_on === due)
/** Another has come round since. */
const passedBy = (all: Known, t: Todo, who: ID, due: Day, day: Day) => t.every === 'days' || (t.every !== 'once' && dueDays(all, t, who, addDays(due, 1), day).length > 0)

/** How one of the times it is due stands. */
export function turnOn(all: Known, t: Todo, who: ID, due: Day, day = today()): Turn {
  const done = on(marks(all.dones, t.id, who), t, due)
  const pass = on(marks(all.passes, t.id, who), t, due)
  const as = (state: TurnState): Turn => ({ todo: t, who, due, state, ...(done ? { done } : {}), ...(pass ? { pass } : {}) })
  if (pass?.passed) return as('met')
  // the creator has nobody to sign theirs off, so it is over with once they say that it is done
  if (done?.said === 'done' && all.staff[who]?.boss) return as('met')
  // looked at after they last said anything about it
  if (pass && (!done || done.said_at <= pass.ticked_at)) return as('back')
  if (done) return as(done.said === 'done' ? 'said' : 'not')
  return as(due >= day ? 'todo' : passedBy(all, t, who, due, day) ? 'missed' : 'late')
}
/** Each time it is due between two days, for somebody, and whatever was said about it then, the first of them first. */
export function turnsBetween(all: Known, t: Todo, who: ID, from: Day, to: Day, day = today()): Turn[] {
  const days = new Set(dueDays(all, t, who, from, to))
  const said = [...marks(all.dones, t.id, who), ...marks(all.passes, t.id, who)]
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
  const days = new Set([...marks(all.dones, t.id, who), ...marks(all.passes, t.id, who)].map((r) => r.due_on))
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
  const s = all.staff[who]
  if (!s) return []
  return Object.values(all.todos)
    .filter((t) => (t.staff.length ? t.staff.includes(who) : !s.boss))
    .flatMap((t) => turnsNow(all, t, who, day))
    .sort((a, b) => Number(isPressing(b, day)) - Number(isPressing(a, day)) || byDue(a, b))
}
/** What is over and done with, one way or the other, the latest first. */
export function pastOf(all: Known, who: ID, since: Day, day = today()): Turn[] {
  return Object.values(all.todos)
    .flatMap((t) => turnsBetween(all, t, who, since, addDays(day, 400), day))
    .filter((x) => x.state === 'met' || x.state === 'missed' || (x.state === 'not' && x.due < day && passedBy(all, x.todo, who, x.due, day)))
    .sort((a, b) => -byDue(a, b))
}
/** Everything that somebody says is done and nobody has looked at yet, the longest waiting first. */
export function toSignOff(all: Known, day = today()): Turn[] {
  return Object.values(all.dones)
    .filter((d) => d.said === 'done' && all.todos[d.todo_id] && all.staff[d.staff_id]?.active)
    .map((d) => turnOn(all, all.todos[d.todo_id], d.staff_id, d.due_on, day))
    .filter((x) => x.state === 'said')
    .sort((a, b) => (a.done!.said_at < b.done!.said_at ? -1 : 1))
}
/** What nobody has done by the day it was due, across everybody. */
export const overdue = (all: Known, day = today()): Turn[] =>
  Object.values(all.todos).flatMap((t) => peopleFor(all, t).flatMap((s) => turnsNow(all, t, s.id, day).filter((x) => x.state === 'late' || (x.state === 'not' && x.due < day)))).sort(byDue)
/** The tasks that somebody has to have had signed off before a bonus is paid, for the week or the month it is for. */
export const neededFor = (all: Known, b: Pick<Bonus, 'id'>, who: ID, from: Day, to: Day, day = today()): Turn[] =>
  who ? Object.values(all.todos).filter((t) => t.bonus_id === b.id && (t.staff.length ? t.staff.includes(who) : !all.staff[who]?.boss)).flatMap((t) => turnsBetween(all, t, who, from, to, day)).sort(byDue) : []

/** "Due today", "Due Friday 8 January", "Overdue since 3 January". */
export function dueWords(t: Pick<Turn, 'due' | 'state'>, day = today()): string {
  if (t.state === 'late' || t.state === 'missed') return daysBetween(t.due, day) === 1 ? 'Was due yesterday' : `Was due ${brief(t.due)}`
  return `Due ${saying(t.due, day)}`
}
