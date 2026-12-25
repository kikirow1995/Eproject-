// Who is signed in, and where they stand. Small, because every screen may ask: the work of finding
// out is in api.ts, which is only fetched where there are accounts.

import { create } from 'zustand'
import type { ID, Settings } from '../model/types'
import type { Asking } from './requests'
import type { LinkTo } from './SendLink'

export type Role = 'creator' | 'engineer' | 'customer'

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
  membership: { status: string; seats: number; monthly: number; until: string | null; ending: boolean } | null
}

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
  /** Jobs that engineers in other companies have sent, waiting to be added or turned down. */
  offers?: Offer[]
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

/** Pounds and pence: £10, £12.50. */
export const pounds = (pence: number) => `£${pence % 100 ? (pence / 100).toFixed(2) : (pence / 100).toLocaleString('en-GB')}`

export const paidUp = (status: string | undefined | null) => status === 'active' || status === 'trialing' || status === 'past_due'
