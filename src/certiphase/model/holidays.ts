// Bank holidays, worked out rather than looked up, so that they are there with no signal and for years to
// come. One that is announced as a one-off, for a coronation say, is added by the creator under Settings.

import type { Choices, Day } from './types'
import { addDays, dateOf, dayOf, weekday } from './when'

/** Easter Sunday. The Anonymous Gregorian method, good for every year there will be an app for. */
export function easter(y: number): Day {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return dayOf(new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1, 12))
}

const firstMonday = (y: number, m: number): Day => {
  const d = dayOf(new Date(y, m - 1, 1, 12))
  return addDays(d, (8 - weekday(d)) % 7)
}
const lastMonday = (y: number, m: number): Day => {
  const d = dayOf(new Date(y, m, 0, 12))
  return addDays(d, 1 - weekday(d))
}

const kept = new Map<string, { on: Day; name: string }[]>()

/** The bank holidays of a year. One that falls at a weekend is taken on the next working day that is not one already. */
export function bankHolidays(y: number, where: Choices['leave']['where'] = 'england'): { on: Day; name: string }[] {
  const key = `${y}${where}`
  const had = kept.get(key)
  if (had) return had
  const e = easter(y)
  const fixed: [Day, string][] = [[`${y}-01-01`, 'New Year’s Day']]
  const moving: [Day, string][] = [[addDays(e, -2), 'Good Friday']]
  if (where === 'scotland') fixed.push([`${y}-01-02`, '2 January'], [`${y}-11-30`, 'St Andrew’s Day'])
  else moving.push([addDays(e, 1), 'Easter Monday'])
  if (where === 'ireland') fixed.push([`${y}-03-17`, 'St Patrick’s Day'], [`${y}-07-12`, 'Battle of the Boyne'])
  moving.push([firstMonday(y, 5), 'Early May bank holiday'], [lastMonday(y, 5), 'Spring bank holiday'])
  moving.push(where === 'scotland' ? [firstMonday(y, 8), 'Summer bank holiday'] : [lastMonday(y, 8), 'Summer bank holiday'])
  fixed.push([`${y}-12-25`, 'Christmas Day'], [`${y}-12-26`, 'Boxing Day'])
  const taken = new Set(moving.map(([d]) => d))
  // the ones that keep their own day first, so that the ones moved on step over them
  for (const [d] of fixed) if (weekday(d) < 6) taken.add(d)
  const out = moving.map(([on, name]) => ({ on, name }))
  for (const [d, name] of fixed) {
    if (weekday(d) < 6) {
      out.push({ on: d, name })
      continue
    }
    let on = d
    while (weekday(on) > 5 || taken.has(on)) on = addDays(on, 1)
    taken.add(on)
    out.push({ on, name: `${name} (in place of ${dateOf(d).toLocaleDateString('en-GB', { weekday: 'long' })})` })
  }
  out.sort((a, b) => (a.on < b.on ? -1 : 1))
  kept.set(key, out)
  return out
}

export interface Closure {
  from: Day
  to: Day
  name: string
  counts: boolean
}
/** The company's own days off as they are spoken of: days one after another that go by the same name are one closure. */
export function closures(shut: Choices['shut']): Closure[] {
  const out: Closure[] = []
  for (const { on, name, counts } of [...shut].sort((a, b) => (a.on < b.on ? -1 : 1))) {
    const last = out.findLast((x) => x.name === name && x.counts === counts)
    if (last && addDays(last.to, 1) === on) last.to = on
    else out.push({ from: on, to: on, name, counts })
  }
  return out
}

/** Which of their days are of one of them. Two can be on the same day, and taking one of them out leaves the other. */
export const ofClosure = (x: Closure) => (y: Choices['shut'][number]): boolean => y.on >= x.from && y.on <= x.to && y.name === x.name && y.counts === x.counts

/** The days nobody works: bank holidays, and the company's own days off. */
export function daysOff(from: Day, to: Day, choices: Pick<Choices, 'leave' | 'shut'>): Map<Day, { name: string; bank: boolean; counts: boolean }> {
  const out = new Map<Day, { name: string; bank: boolean; counts: boolean }>()
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++)
    for (const b of bankHolidays(y, choices.leave.where)) if (b.on >= from && b.on <= to) out.set(b.on, { name: b.name, bank: true, counts: choices.leave.banks })
  for (const s of choices.shut) if (s.on >= from && s.on <= to && !out.has(s.on)) out.set(s.on, { name: s.name || 'Closed', bank: false, counts: s.counts })
  return out
}

/** So many days of work in a row from a day on, stepping over the days that somebody does not work and the ones that nobody does. Somebody with no days of their own comes in when they are asked to, so any day will do. */
export function daysOfWork(from: Day, many: number, works: number[], choices: Pick<Choices, 'leave' | 'shut'>): Day[] {
  const off = daysOff(from, addDays(from, many * 7 + 60), choices)
  const out = [from]
  for (let d = addDays(from, 1); out.length < many; d = addDays(d, 1)) if ((!works.length || works.includes(weekday(d))) && !off.has(d)) out.push(d)
  return out
}
