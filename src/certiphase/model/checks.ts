// The measures of a bonus that has several, and how each of them stands. One that can be counted is met once it
// comes to its number. The rest are said to be done by whoever is doing them, and are met only when the creator
// has ticked them off: once for the week or the month, or for each day that they are due. A day can be ticked
// off at any time afterwards.

import { idFor } from './ids'
import { type Period, periodOf } from './period'
import { daysIn, howOften, type Known } from './todos'
import type { All, Answer, Bonus, Check, Choices, Day, ID, Measure, Metric, Ticked } from './types'
import { brief, dayOf, DAYS, weekday } from './when'

/** open: nothing said yet. said: they say it is done. not: they say it is not. back: looked at and sent back. met: ticked off, or its number reached. */
export type Standing = 'open' | 'said' | 'not' | 'back' | 'met'
export interface Stand {
  check: Check
  state: Standing
  answer?: Answer
  tick?: Ticked
  /** Where it is counted: what it has come to. */
  value?: number
  /** Too few jobs for a percentage to mean anything yet. */
  tooFew?: boolean
  /** Where it is done every day: how it stands on each day that it is due. It is met once every one of them is. */
  days?: OnDay[]
}
export type OnDay = Omit<Stand, 'days'> & { day: Day }
export const STANDING: Record<Standing, { name: string; look?: 'good' | 'warn' | 'bad' | 'info' }> = {
  open: { name: 'Not started' },
  said: { name: 'Awaiting sign-off', look: 'info' },
  not: { name: 'Not completed', look: 'warn' },
  back: { name: 'Returned', look: 'bad' },
  met: { name: 'Signed off', look: 'good' },
}
export const isMany = (b: Pick<Bonus, 'checks'> | undefined): boolean => !!b?.checks.length
/** Done every day, and not once in the week or the month. */
export const isDaily = (c: Pick<Check, 'days' | 'metric'>): boolean => !c.metric && !!c.days?.length
/** So much for each day that everything due that day was done. */
export const perDay = (b: Pick<Bonus, 'pays' | 'checks'>): boolean => b.pays === 'per' && b.checks.some(isDaily)
/** Which days it is due on: "Every day", "Monday to Friday", "Mon, Wed and Fri". */
export const oftenOf = (c: Pick<Check, 'days'>): string => howOften({ every: 'days', days: c.days ?? [] })
const PERCENT: Metric[] = ['first_time', 'on_time', 'photos']

/** The mark that what somebody says about one of them goes by, and the creator's tick for it. */
export const markOf = (what: 'answer' | 'tick', b: ID, check: ID, who: ID, from: Day): ID => idFor(what, b, check, who, from)
/** One day, as a stretch of time of its own. */
export const onDay = (day: Day): Period => ({ from: day, to: day, name: `${DAYS[weekday(day) - 1]} ${brief(day)}` })
/** What an answer or a tick is for: its day, or the week or the month that it is in. */
export const spanOf = (b: Pick<Bonus, 'period' | 'checks'>, check: ID, from: Day): Period => (b.checks.some((c) => c.id === check && isDaily(c)) ? onDay(from) : periodOf(b.period, from))

/** What has been said, and ticked off. */
export interface Said {
  answers: Answer[]
  ticks: Ticked[]
  /** What the days that somebody is off are worked out from. */
  known?: Known
}
const listed = new WeakMap<object, unknown[]>()
/** Everything in a table as a list: the same list for as long as nothing in it changes, so that it is only looked through once. */
export function rowsOf<T>(table: Record<ID, T>): T[] {
  let rows = listed.get(table)
  if (!rows) listed.set(table, (rows = Object.values(table)))
  return rows as T[]
}
const filed = new WeakMap<object, Map<string, (Answer | Ticked)[]>>()
/** Those about one measure, and for one day or stretch of time where that is given. Looked up, as with one for each day there are soon thousands. */
function about<T extends Answer | Ticked>(rows: T[], b: ID, check: ID, from?: Day): T[] {
  let by = filed.get(rows)
  if (!by) {
    filed.set(rows, (by = new Map()))
    for (const r of rows) for (const k of [`${r.bonus_id} ${r.check_id}`, `${r.bonus_id} ${r.check_id} ${r.from_on}`]) {
      const had = by.get(k)
      if (had) had.push(r)
      else by.set(k, [r])
    }
  }
  return (by.get(from ? `${b} ${check} ${from}` : `${b} ${check}`) ?? []) as T[]
}
/** How one that is ticked off stands, for the stretch of time or the day that starts on `from`. */
export function standOn(b: Pick<Bonus, 'id' | 'who'>, check: Check, who: ID, from: Day, { answers, ticks }: Said): Omit<Stand, 'days'> {
  const theirs = <T extends Answer | Ticked>(rows: T[]) => about(rows, b.id, check.id, from).filter((r) => b.who === 'team' || r.staff_id === who)
  const said = theirs(answers).sort((x, y) => (x.said_at < y.said_at ? 1 : -1))
  const done = theirs(ticks)
  const passed = done.find((t) => t.passed)
  if (passed) return { check, state: 'met', tick: passed, answer: said.find((a) => a.staff_id === passed.staff_id) ?? said[0] }
  const answer = said[0]
  const tick = answer ? done.find((t) => t.staff_id === answer.staff_id) : done[0]
  // looked at after they last said anything about it
  if (tick && (!answer || answer.said_at <= tick.ticked_at)) return { check, state: 'back', tick, answer }
  return { check, answer, tick, state: !answer ? 'open' : answer.said === 'done' ? 'said' : 'not' }
}
/** The days that one is due on, for one person or for the team. Any that something was said about, or that was ticked off, is kept whatever has changed since. */
function dueIn(b: Pick<Bonus, 'id' | 'who' | 'staff'>, check: Check, who: ID, p: Pick<Period, 'from' | 'to'>, { answers, ticks, known }: Said): Day[] {
  const team = b.who === 'team'
  const joined = !team && known?.staff[who] ? dayOf(known.staff[who].created_at) : ''
  const start = check.since && check.since > p.from ? check.since : p.from
  const days = new Set(daysIn(known ?? { leave: {}, settings: {} }, check.days!, team ? '' : who, joined > start ? joined : start, p.to))
  for (const rows of [answers, ticks]) for (const r of about<Answer | Ticked>(rows, b.id, check.id)) if (r.from_on >= start && r.from_on <= p.to && (team || r.staff_id === who)) days.add(r.from_on)
  return [...days].sort()
}

/** How each of them stands, for one person or for the whole team, over a week or a month. */
export function stands(b: Pick<Bonus, 'id' | 'who' | 'staff' | 'checks' | 'at_least'>, who: ID, p: Pick<Period, 'from' | 'to'>, measures: Measure[], said: Said): Stand[] {
  return b.checks.map((check): Stand => {
    if (check.metric) {
      const m = measures.find((x) => x.metric === check.metric && x.staff_id === (b.who === 'team' ? null : who))
      const value = Number(m?.value ?? 0)
      const tooFew = PERCENT.includes(check.metric) && Number(m?.of ?? 0) < Math.max(1, b.at_least)
      return { check, value, tooFew, state: !tooFew && value >= Number(check.at ?? 1) ? 'met' : 'open' }
    }
    if (!isDaily(check)) return standOn(b, check, who, p.from, said)
    const days = dueIn(b, check, who, p, said).map((day): OnDay => ({ ...standOn(b, check, who, day, said), day }))
    return { check, days, state: days.length && days.every((d) => d.state === 'met') ? 'met' : 'open' }
  })
}
const count = (days: OnDay[] | undefined, state: Standing) => days?.filter((d) => d.state === state).length ?? 0
/** How many of them the creator has still to look at: one, or one for each day. */
export const toLookAt = (s: Stand): number => (s.days ? count(s.days, 'said') : Number(s.state === 'said'))
/** How far on it is, from nothing to all of it. */
export const doneOf = (s: Stand): number => (s.days ? count(s.days, 'met') / Math.max(1, s.days.length) : Number(s.state === 'met'))

/** What the ones that are met pay, and all of them together. */
export function pays(b: Pick<Bonus, 'checks' | 'steps' | 'pays' | 'per_pence'>, all: Stand[]): { met: number; pence: number; most: number; days?: { met: number; of: number } } {
  const met = all.filter((s) => s.state === 'met').length
  const extra = Number(b.steps[0]?.pence ?? 0)
  const sum = (times: (s: Stand) => number) => all.reduce((n, s) => n + Number(s.check.pence || 0) * times(s), 0)
  const daily = all.filter((s) => s.days)
  // each day that anything is due, and those that all of it was done on
  const missed = new Set(daily.flatMap((s) => s.days!.filter((d) => d.state !== 'met').map((d) => d.day)))
  const each = new Set(daily.flatMap((s) => s.days!.map((d) => d.day)))
  const by = perDay(b)
  const days = !daily.length ? undefined : by ? { met: each.size - missed.size, of: each.size } : { met: all.reduce((n, s) => n + (s.days ? count(s.days, 'met') : Number(s.state === 'met')), 0), of: all.reduce((n, s) => n + (s.days?.length ?? 1), 0) }
  return {
    met,
    pence: sum((s) => (s.days ? count(s.days, 'met') : Number(s.state === 'met'))) + (by ? days!.met * Number(b.per_pence) : 0) + (all.length && met === all.length ? extra : 0),
    most: sum((s) => (s.days ? s.days.length : 1)) + (by ? days!.of * Number(b.per_pence) : 0) + extra,
    ...(days ? { days } : {}),
  }
}

/** What there is in the list to pick from, once these have been put in or changed. What one pays, and since when, belongs to the bonus and not to the list. */
export function keepMeasures(list: Choices['measures'], add: Omit<Check, 'pence'>[]): Choices['measures'] {
  const bare = ({ id, name, about, photo, metric, at, days }: Omit<Check, 'pence'>) => ({ id, name, about, photo, ...(metric ? { metric, at } : days?.length ? { days } : {}) })
  const next = list.map((m) => bare(add.find((a) => a.id === m.id) ?? m))
  return [...next, ...add.filter((a) => !list.some((m) => m.id === a.id)).map(bare)]
}
/** The same measure in another bonus, put right as well. The number to reach, how often it is due and what it pays are that bonus's own. */
export const putRight = (checks: Check[], now: Omit<Check, 'pence'>[]): Check[] =>
  checks.map((c) => {
    const n = now.find((x) => x.id === c.id)
    if (!n) return c
    const { metric: _m, at, days, since, ...rest } = c
    return { ...rest, ...(days && !n.metric ? { days, since } : {}), name: n.name, about: n.about, photo: n.photo, ...(n.metric ? { metric: n.metric, at: n.metric === c.metric ? (at ?? n.at) : n.at } : {}) }
  })

export interface Waiting {
  b: Bonus
  s: Stand
  who: ID
  from: Day
}
/** Everything that somebody says is done and nobody has looked at yet, whichever bonus and whichever month it is for, the longest waiting first. */
export function waitingFor(all: Pick<All, 'bonuses' | 'answers' | 'ticks' | 'staff'>): Waiting[] {
  const said: Said = { answers: rowsOf(all.answers), ticks: rowsOf(all.ticks) }
  const out = new Map<string, Waiting>()
  for (const a of said.answers) {
    const b = all.bonuses[a.bonus_id]
    if (!b?.active || a.said !== 'done' || !all.staff[a.staff_id]?.active) continue
    const check = b.checks.find((c) => c.id === a.check_id && !c.metric)
    // one from before it was changed to be done every day, or once, or over another stretch of time, counts for nothing now
    if (!check || (isDaily(check) ? a.from_on < (check.since ?? '') : periodOf(b.period, a.from_on).from !== a.from_on)) continue
    const s = standOn(b, check, a.staff_id, a.from_on, said)
    if (s.state === 'said') out.set([b.id, a.check_id, b.who === 'team' ? '' : a.staff_id, a.from_on].join(), { b, s, who: s.answer!.staff_id, from: a.from_on })
  }
  return [...out.values()].sort((x, y) => (x.s.answer!.said_at < y.s.answer!.said_at ? -1 : 1))
}

/** One that is due every day, for one person on one of those days. */
export interface Due {
  b: Bonus
  s: OnDay
}
/**
 * What somebody has to do today, and any of the days before it, up to a week back, that they have said nothing about
 * or have been sent back. The latest first.
 */
export function dueNow(all: All, bonuses: Bonus[], who: ID, from: Day, day: Day): Due[] {
  const said: Said = { answers: rowsOf(all.answers), ticks: rowsOf(all.ticks), known: all }
  return bonuses
    .flatMap((b) => b.checks.filter(isDaily).flatMap((c) => stands({ ...b, checks: [c] }, who, { from, to: day }, [], said)[0].days!.map((s) => ({ b, s }))))
    .filter(({ s }) => s.day === day || s.state === 'open' || s.state === 'back')
    .sort((x, y) => (x.s.day < y.s.day ? 1 : x.s.day > y.s.day ? -1 : 0))
}
