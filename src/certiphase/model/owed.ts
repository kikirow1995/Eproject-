// Bonuses that have been earned and not been given. Every week, month, quarter or year that has ended since a scheme
// began is looked at, and not only the last one, so that one which was missed is still there to be given.

import { isFor, marksOf, nextPeriod, type Period, periodOf, type Result, resultFor } from './bonus'
import { choicesOf } from './choices'
import { measure, once } from './measure'
import type { All, Award, Bonus, Choices, Day, ID, Settings, Staff, Withheld } from './types'
import { dayOf, today } from './when'

export interface Earned {
  b: Bonus
  p: Period
  s: Staff
  r: Result
  given?: Award
  /** The creator has said that it is not to be given. */
  left: boolean
}
/** What is left out with some more in it, or with them taken out again, for an account with no table for that. Kept short: everybody has it on their device, and there may be years of them. */
export function leaving(left: Choices['left'], some: Pick<Earned, 'b' | 's' | 'p'>[], out: boolean): NonNullable<Choices['left']> {
  const next = new Map(Object.entries(left ?? {}).map(([k, days]) => [k, new Set(days)]))
  for (const { b, s, p } of some) {
    const key = `${b.id} ${s.id}`
    const days = next.get(key) ?? new Set<Day>()
    if (out) days.add(p.from)
    else days.delete(p.from)
    next.set(key, days)
  }
  return Object.fromEntries([...next].filter(([, days]) => days.size).map(([k, days]) => [k, [...days].sort()]))
}

type Pause = { from: Day; to?: Day }
type Rested = Pick<Bonus, 'id' | 'active' | 'updated_at'> & Partial<Pick<Bonus, 'off_on'>>
/** When a scheme has been switched off, and on again. One that an older version of the app switched off has the day of that with it, or only the day that it was last changed. */
export function pausesOf(paused: Choices['paused'], b: Rested): Pause[] {
  const mine = paused?.[b.id] ?? []
  return b.active ? mine.filter((x) => x.to) : mine.some((x) => !x.to) ? mine : [...mine, { from: b.off_on ?? dayOf(b.updated_at) }]
}
/** The same as it is switched off, or on again: every month that one was rested for would be owed as soon as it was back on. */
export const switched = (pauses: Pause[], active: boolean, day: Day = today()): Pause[] =>
  active ? pauses.flatMap((x) => (x.to ? [x] : x.from === day ? [] : [{ ...x, to: day }])) : [...pauses, { from: day }]
const chosenIn = once((rows: Settings[]) => {
  const { left, paused } = choicesOf(rows[0])
  return { left: new Set(Object.entries(left ?? {}).flatMap(([k, days]) => days.map((d) => `${k} ${d}`))), paused }
})
/** What is left out has a table of its own. An older version of the app kept it with everybody's settings, and what is still there counts as well. */
const withheldIn = once((rows: Withheld[]) => new Set(rows.map((r) => `${r.bonus_id} ${r.staff_id} ${r.from_on}`)))

/** The periods of a scheme that have ended, the latest first, from the one it was made in: but for those it was switched off for the whole of. */
export function endedOf(b: Rested & Pick<Bonus, 'period' | 'created_at'>, day: Day = today(), paused?: Choices['paused']): Period[] {
  const out: Period[] = []
  const first = dayOf(b.created_at)
  const off = pausesOf(paused, b)
  for (let p = nextPeriod(b.period, periodOf(b.period, day), -1); p.to >= first; p = nextPeriod(b.period, p, -1)) if (!off.some((x) => p.from > x.from && (!x.to || p.to < x.to))) out.push(p)
  return out
}
const ended = (all: All, b: Bonus, day: Day) => endedOf(b, day, chosenIn(all.settings).paused)
/** Whether somebody worked here for any of it. What a whole team has earned is not for whoever joined later, or had gone by then. */
function wasHere(all: All, s: Staff, p: Period): boolean {
  const x = all.people[s.id]
  return (x?.started_on ?? dayOf(s.created_at)) <= p.to && (s.active || (x?.left_on ?? '') >= p.from)
}

const givenIn = once((awards: Award[]) => {
  const at = new Map<string, Award>()
  const by = new Map<ID, Award[]>()
  for (const a of awards) {
    if (!a.bonus_id || !a.from_on) continue
    const key = `${a.bonus_id} ${a.staff_id} ${a.from_on}`
    if (!at.has(key)) at.set(key, a)
    const had = by.get(a.bonus_id)
    if (had) had.push(a)
    else by.set(a.bonus_id, [a])
  }
  const kept = new Map<string, Award[]>()
  /** What was given for some other length of time than a scheme goes by now, from before it was changed. */
  const others = (b: Bonus): Award[] => {
    const key = `${b.id} ${b.period}`
    let some = kept.get(key)
    if (!some) kept.set(key, (some = (by.get(b.id) ?? []).filter((a) => { const p = periodOf(b.period, a.from_on!); return p.from !== a.from_on || p.to !== (a.to_on ?? a.from_on) })))
    return some
  }
  return { at, others }
})
/** What has been earned in some periods of a scheme, whoever by. `owing`: only what has been neither given nor left out, so that nothing is worked out for the rest. */
function earned(all: All, b: Bonus, periods: Period[], owing = false): Earned[] {
  const team = Object.values(all.staff).filter((s) => isFor(b, s)).sort((x, y) => x.name.localeCompare(y.name))
  const { at, others } = givenIn(all.awards)
  const [{ left }, kept] = [chosenIn(all.settings), withheldIn(all.withheld)]
  const [odd, marks] = [others(b), marksOf(all)]
  return periods.flatMap((p) => {
    // one that has been changed from every month to every week has been paid for the weeks of a month that was given
    const over = odd.filter((a) => a.from_on! <= p.to && (a.to_on ?? a.from_on!) >= p.from)
    return team.flatMap((s): Earned[] => {
      const key = `${b.id} ${s.id} ${p.from}`
      const [given, out] = [at.get(key), left.has(key) || kept.has(key)]
      if (given ? owing : (owing && out) || over.some((a) => a.staff_id === s.id)) return []
      const r = resultFor(b, s.id, measure(all, p.from, p.to), marks, p)
      if (!given && (b.who === 'team' || !r.value) && !wasHere(all, s, p)) return []
      return r.pence || given || r.held?.pence ? [{ b, p, s, r, given, left: out }] : []
    })
  })
}
const schemes = (all: All): Bonus[] => Object.values(all.bonuses).sort((x, y) => x.sort - y.sort || (x.created_at < y.created_at ? -1 : 1))
/** Everything earned in one stretch of time, whichever scheme it is of, with whether it has been given. */
export const earnedIn = (all: All, p: Pick<Period, 'from' | 'to'>, day: Day = today()): Earned[] =>
  schemes(all).flatMap((b) => earned(all, b, ended(all, b, day).filter((x) => x.from === p.from && x.to === p.to)))
/** Every period there is to look back at, whichever scheme it is of, the latest first. */
export function periodsOf(all: All, day: Day = today()): Period[] {
  const by = new Map<string, Period>()
  for (const b of Object.values(all.bonuses)) for (const p of ended(all, b, day)) by.set(`${p.from}/${p.to}`, p)
  return [...by.values()].sort((x, y) => (x.to !== y.to ? (x.to < y.to ? 1 : -1) : x.from < y.from ? 1 : -1))
}
/** What has been earned and neither given nor left out, the latest period first. With what is only waiting for a task to be signed off. */
export const owedBonuses = (all: All, day: Day = today()): Earned[] =>
  schemes(all)
    .flatMap((b) => earned(all, b, ended(all, b, day), true))
    .sort((x, y) => (x.p.to !== y.p.to ? (x.p.to < y.p.to ? 1 : -1) : x.p.from < y.p.from ? 1 : x.p.from > y.p.from ? -1 : 0))
