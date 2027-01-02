// Where things go on a day that is drawn by the hour: what part of it each takes up, and which of them have to go side by side.

import type { Day, Visit } from './types'
import { dayOf, minutes, timeOf } from './when'

/** No less than this is drawn of anything, or there would be nothing to read or to press. */
export const LEAST = 30
/** What part of a day a visit takes up, in minutes from midnight. One that began the day before is there from the start of it. */
export const spanOn = (v: Pick<Visit, 'starts' | 'ends' | 'all_day'>, day: Day): [number, number] => {
  const from = v.all_day || dayOf(v.starts) < day ? 0 : minutes(timeOf(v.starts))
  const to = v.all_day || dayOf(v.ends) > day ? 1440 : minutes(timeOf(v.ends))
  return [from, Math.max(to, Math.min(1440, from + LEAST))]
}

export interface Placed<T> {
  x: T
  from: number
  to: number
  /** Which place it has among those that go side by side with it, how many places there are, and how many of them it has room to take. */
  lane: number
  of: number
  wide: number
}
/** Those that share any time go side by side, each in the first place that is free, and as wide as what is beside it lets it be. */
export function sideBySide<T>(all: { x: T; from: number; to: number }[]): Placed<T>[] {
  const out: Placed<T>[] = []
  let group: Placed<T>[] = []
  let end = -1
  const close = () => {
    const of = Math.max(0, ...group.map((p) => p.lane + 1))
    for (const p of group) {
      const beside = group.filter((q) => q.lane > p.lane && q.from < p.to && q.to > p.from).map((q) => q.lane)
      Object.assign(p, { of, wide: Math.min(of, ...beside) - p.lane })
    }
    out.push(...group)
    group = []
  }
  for (const one of [...all].sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (one.from >= end) close()
    let lane = 0
    while (group.some((p) => p.lane === lane && p.to > one.from)) lane++
    group.push({ ...one, lane, of: 1, wide: 1 })
    end = Math.max(end, one.to)
  }
  close()
  return out
}

/** From which hour to which a day is drawn: the usual ones, and as many more as there is something in. */
export function hoursFor(spans: [number, number][], usually: [number, number] = [420, 1080]): [number, number] {
  return [Math.min(usually[0], ...spans.map(([a]) => Math.floor(a / 60) * 60)), Math.max(usually[1], ...spans.map(([, z]) => Math.ceil(z / 60) * 60))]
}
