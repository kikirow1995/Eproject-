// What is charged for work and how it is paid, as the creator has it in EProject. They have that there themselves. An engineer's own settings
// in EProject are theirs and not the company's, so for the quotes and invoices that they make here it is the creator's that count, which the
// creator's device keeps with the settings here. What an hour costs is not in that: nobody but the creator charges for a job by the hour.

import type { Host, Rates } from '../host'
import { neatSort } from '../model/invoice'
import type { Choices, Paying } from '../model/types'
import { choicesNow, putChoices, theHost, useCp } from './store'

const of = (host: Host | undefined, x: Pick<Choices, 'usual'>): { rates?: Rates; paying?: Partial<Paying> } => {
  const there = host?.eproject
  if (there?.rates || !x.usual) return { rates: there?.rates?.(), paying: there?.paying?.() }
  const { pay, vat_rate, reverse, own } = x.usual
  return { rates: { rate_pence: 0, markup: 0, vat_rate, own, ...(reverse ? { reverse } : {}) }, paying: pay }
}
export const ratesThere = (x: Pick<Choices, 'usual'> = choicesNow()): Rates | undefined => of(theHost(), x).rates
export const payingThere = (x: Pick<Choices, 'usual'> = choicesNow()): Partial<Paying> | undefined => of(theHost(), x).paying

/** What the creator has there, put here for the engineers. Nothing is sent where it is the same as it was. */
export function keepUsual(): void {
  const { me, has, phase, heard } = useCp.getState()
  const there = theHost()?.eproject
  // not before the account has been heard from: the settings here may have been changed since on another device
  if (!me.boss || phase !== 'ready' || !heard || !has.includes('numbers') || !there?.rates) return
  const r = there.rates()
  const pay = there.paying?.() ?? {}
  // with nothing set there, there is nothing to pass on
  if (!r?.own && !choicesNow().usual) return
  const usual: NonNullable<Choices['usual']> = { pay: Object.fromEntries(Object.entries(pay).map(([k, v]) => [k, k === 'sort' ? neatSort(String(v)) : v])), vat_rate: r?.vat_rate ?? null, ...(r?.reverse ? { reverse: r.reverse } : {}), own: !!r?.own }
  const sorted = (x: unknown) => JSON.stringify(x, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))
  if (sorted(usual) !== sorted(choicesNow().usual)) putChoices({ usual })
}
