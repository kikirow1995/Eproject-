// Who is signed in, and where they stand. Small, because every screen may ask: the work of finding
// out is in api.ts, which is only fetched where there are accounts.

import { create } from 'zustand'
import type { ID, Settings } from '../model/types'
import type { Asking } from './requests'
import type { LinkTo } from './SendLink'

/** `employee`: works for the creator, and is only let into the Certiphase part of the app. */
export type Role = 'creator' | 'engineer' | 'customer' | 'employee'

/** What the number of everything in a made-up account begins with. The real one never gives out a number like it, so none of it can be taken for anybody's or be sent there. */
export const MADE_UP = '00000000-0000-4000-8000-'

/** The card that somebody pays by. The card company has it: this is all that is known of it here. */
export interface PayCard {
  brand: string
  last4: string
  month: number
  year: number
}
export interface Standing {
  id: string
  role: Role
  email: string
  name: string
  phone: string
  status: 'active' | 'removed'
  agreed: boolean
  /** Has nothing to pay. */
  free: boolean
  /** Paid up, or let in free: may work, or for a customer, may look. */
  may: boolean
  /** `badge`: a mark that changes when the company's badge does. The badge itself is only fetched then. */
  firm: { id: ID; name: string; owner: boolean; company: Partial<Settings['company']>; badge?: string } | null
  membership: { status: string; seats: number; monthly: number; until: string | null; ending: boolean; card?: PayCard | null } | null
  /** On the team at Certiphase. */
  team?: boolean
  /** The company they are in is the creator's own, whose jobs are the ones in Certiphase. */
  ours?: boolean
  /** Whether the creator lets them have the AI, in each of the two. `mark` is another whenever anything about what it does for them is. */
  ai?: { eproject: boolean; certiphase: boolean; mark: string }
  /** Somebody in a demo. There is no Certiphase part in one: it holds only real records. */
  madeUp?: boolean
}

/** Whether the Certiphase part is theirs to go into. The creator always can: before it has been set up, it says there how to. */
export const onTeam = (me: Standing | undefined): boolean => !!me && !me.madeUp && (me.role === 'creator' || me.role === 'employee' || !!me.team)

/** Whether the lessons are for them: the creator, and whoever works with him. Nobody else is told that there are any. */
export const learns = (me: Standing | undefined): boolean => !!me && me.role !== 'customer' && (me.role === 'creator' || !!me.ours || !!me.team)

/** An electrician who has not paid can look at and print all they have, and change none of it. */
export const onlyLooks = (me: Pick<Standing, 'role' | 'may'>): boolean => me.role !== 'customer' && me.role !== 'employee' && !me.may

/** Whether the pages of EProject are theirs to go into. A customer who has not paid has only the one page that says so. */
export const inEProject = (me: Pick<Standing, 'role' | 'may'> | undefined): boolean => !!me && me.role !== 'employee' && (me.role !== 'customer' || me.may)
/** Whether they have both. To everybody else there is only the one that they have, and nothing is said of another. */
export const twoApps = (me: Standing | undefined): boolean => onTeam(me) && inEProject(me)

export interface Prices {
  engineer_first: number
  engineer_extra: number
  customer: number
  request: number
  trial_days: number
}

export interface Offer {
  id: ID
  name: string
  by_name: string
  by_firm: string
  by_email: string
  sent_at: string
}

export interface AccountState {
  /** `new`: here from an email, and has to choose a password. `link`: here from a link that the creator sent them. `closed`: the account has been closed. */
  phase: 'loading' | 'out' | 'link' | 'new' | 'closed' | 'in'
  me?: Standing
  prices?: Prices
  /** Working from what is on the device, with no way to reach the account just now. */
  offline: boolean
  sync: 'idle' | 'busy' | 'waiting'
  /** What the account would not take the last time, by name, though there is a connection. */
  stuck?: string[]
  /** Requests that are waiting for the person signed in to do something. */
  asks?: number
  /** Things said about the app with something on them that the person signed in has not seen. */
  told?: number
  /** What has happened in the Certiphase part that the person signed in has not read. */
  news?: number
  /** Jobs that engineers in other companies have sent, waiting to be added or turned down. */
  offers?: Offer[]
  /** Notes and explained jobs that somebody has shared with whoever is signed in, and that have not been looked at. */
  shown?: number
  /** For the creator: notes and explained jobs that somebody else has written since they last looked at everybody's. */
  written?: number
  /** For the creator, how many things out of somebody's library everybody is to have, if the creator says so. For anybody else, how many of theirs there is an answer about that they have not read. */
  things?: number
  /** For the creator: lessons that somebody has sent and that wait for a yes or a no. For anybody else, what has been said to one of theirs that they have not seen. */
  lessons?: number
  /** When everything here was last the same as in the account. */
  synced?: number
  /** Something to send to somebody yourself, that is up over the page now. */
  words?: LinkTo
  /** What a customer is about to ask their electrician for, that is up over the page now. */
  asking?: Asking
}

export const doneSaying = (): void => useAccount.setState({ words: undefined })
export const doneAsking = (): void => useAccount.setState({ asking: undefined })
export const useAccount = create<AccountState>(() => ({ phase: 'loading', offline: false, sync: 'idle' }))

export const useRole = (): Role | undefined => useAccount((s) => s.me?.role)

/** How whoever is signed in signs off: their name, and their company's where that is another. */
export const signedBy = (me?: Standing): string => [me?.name, me?.firm?.name === me?.name ? '' : me?.firm?.name].filter(Boolean).join(', ')

/** Pounds and pence: £10, £12.50. */
export const pounds = (pence: number) => `£${pence % 100 ? (pence / 100).toFixed(2) : (pence / 100).toLocaleString('en-GB')}`

export const paidUp = (status: string | undefined | null) => status === 'active' || status === 'trialing' || status === 'past_due'
