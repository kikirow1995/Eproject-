// How much of the AI has been used and how that is paid for, as far as whoever is signed in is to know it. Home asks for it, and the Account page.

import { create } from 'zustand'
import type { Why } from '../../supabase/functions/_shared/chatSay'
import { db, whichAccount } from '../account/api'
import { type PayCard, useAccount } from '../account/state'
import { isAside, useStore } from '../model/store'
import { keep, kept } from '../platform/kept'
import { useAi } from './state'
import { pounds2 } from './text'

/** One day or one week of it, in pence. */
export interface Sum {
  /** The day, or the Monday. */
  d: string
  /** For whoever pays, what was charged. For the creator, what it cost: their own, and that of those they pay for. */
  p: number
  /** How much of that was their own. */
  me: number
  /** For the creator: what it cost to answer those who pay for themselves, and what they were charged for it. */
  others: number
  charged: number
}
interface Sums {
  monday: string
  /** Last week and this one, Monday to Sunday. */
  days: Sum[]
  /** Twelve of them, the last being this one. */
  weeks: Sum[]
  /** Who it was this week. */
  who: { name: string; p: number }[]
}
export interface Pays extends Sums {
  kind: 'pays'
  owner: boolean
  used: number
  limit: number
  /** What has been put in and not used. Below nothing: what has been used and not paid for yet. */
  left: number
  card_on: boolean
  why: Why | null
  /** They have said yes to its being taken as it is used. */
  agreed: boolean
  /** The rest is only for whoever pays. */
  card?: PayCard | null
  stuck?: { why: string; bank: boolean; at: string } | null
  paid?: { at: string; pence: number }[]
}
export type Spend = ({ kind: 'creator' } & Sums) | Pays | { kind: 'ours'; part: number }

/** It is taken each time that so much has been used. */
export const EACH = 1000

interface State {
  /** Whose it is: it is not to be seen by the next to sign in. */
  of?: number
  it?: Spend | null
  wrong?: boolean
  /** They asked to be taken to it on the Account page. */
  go?: number
}
export const useSpend = create<State>(() => ({}))

/** As it was the last time it was asked for, where that was for whoever is signed in now. */
export const spendNow = (): Spend | null | undefined => {
  const { of, it } = useSpend.getState()
  return of === whichAccount() ? it : undefined
}

/** It is said once when a payment has been taken, wherever they are. In the chat it is said there. */
function sayPaid(it: Spend | null): void {
  const me = useAccount.getState().me
  if (it?.kind !== 'pays' || !it.paid || !me || isAside()) return
  const key = `ai-paid:${me.id}`
  const last = it.paid[0]?.at ?? ''
  const was = kept<string>(key)
  if (was === last) return
  keep(key, last)
  // the first time on this device there is nothing to say: it may have been months ago
  if (was === undefined || last < was || useAi.getState().up === 'open') return
  const sum = it.paid.filter((x) => x.at > was).reduce((n, x) => n + x.pence, 0)
  if (sum > 0) useStore.getState().toast(`${pounds2(sum)} of the AI has been used, so ${pounds2(sum)} has been taken from your card.`, 9000)
}

let asking: Promise<void> | undefined
/** Ask how it stands. Asked for twice at once, it is asked once. */
export const lookAtSpend = (): Promise<void> =>
  (asking ??= (async () => {
    const of = whichAccount()
    try {
      const { data, error } = await db.rpc('ai_spending')
      if (error) throw new Error(error.message)
      if (of !== whichAccount()) return
      const it = data as Spend | null
      useSpend.setState({ of, it, wrong: false })
      sayPaid(it)
    } catch (e) {
      // no signal, or the account system is from before this: what was there stays, and there is nothing where there was nothing
      console.warn('What has been spent on the AI could not be looked for:', e)
      if (of === whichAccount()) useSpend.setState((s) => ({ wrong: true, ...(s.of === of ? {} : { of, it: undefined }) }))
    }
  })().finally(() => (asking = undefined)))

/** What an amount is, for the creator, and what others had of it this week who pay for their own. */
export function atCost(it: Extract<Spend, { kind: 'creator' }>): string {
  const week = it.weeks.at(-1)
  return week && week.others > 0 ? `At what Anthropic charge. Others used ${pounds2(week.others)} and were charged ${pounds2(week.charged)}.` : 'At what Anthropic charge, for you and those you pay for. There is no limit on it.'
}

/** To where it is on the Account page. */
export function openMySpend(): void {
  useSpend.setState({ go: Date.now() })
  useStore.getState().jump({ screen: 'account' })
}

/** Whether there is anything to show somebody of it on their front page: the creator always has it, and anybody else once they have used some. */
export const worthShowing = (it: Spend | null | undefined): it is Exclude<Spend, { kind: 'ours' }> => !!it && (it.kind === 'creator' || (it.kind === 'pays' && (it.used > 0 || it.agreed || it.weeks.some((w) => w.p > 0))))
