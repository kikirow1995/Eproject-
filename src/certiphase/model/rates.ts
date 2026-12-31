// What an hour of somebody's is worth: what they are paid for it, and what it costs the company. A rate holds from a day,
// so a new one changes nothing that has been worked already. The database goes by the same: private.cp_rate_on.

import { once } from './measure'
import type { All, Day, ID, Rate } from './types'

export type RateOf = 'hour_pence' | 'cost_pence'
const NONE: Rate[] = []

/**
 * The last that was put in from that day or before. Until either of the two has been put in at all it is the first that is, since that is
 * what was gone by before there were any. `list`: what one person has, the earliest first.
 */
export function rateOn(list: readonly Rate[], day: Day, of: RateOf): number {
  const then = list.filter((r) => r.from_on <= day)
  return Number((then.some((r) => r[of] > 0) ? then.at(-1) : list.find((r) => r[of] > 0))?.[of] ?? 0)
}
export const inTurn = (rates: Rate[]): Rate[] => [...rates].sort((a, b) => (a.from_on < b.from_on ? -1 : 1))
const byPerson = once((rates: Rate[]) => {
  const by = new Map<ID, Rate[]>()
  for (const r of inTurn(rates)) (by.get(r.staff_id) ?? by.set(r.staff_id, []).get(r.staff_id)!).push(r)
  return by
})
/** What somebody has, the earliest first. */
export const ratesOf = (all: Pick<All, 'rates'>, who: ID): Rate[] => byPerson(all.rates).get(who) ?? NONE
/** What an hour of theirs is worth on a day. With no rates, as in an account that has no place for them, it is whatever their profile says now. */
export function hourOn(all: Pick<All, 'rates' | 'pay'>, who: ID, day: Day, of: RateOf): number {
  const list = ratesOf(all, who)
  return list.length ? rateOn(list, day, of) : Number(all.pay[who]?.[of] ?? 0)
}
