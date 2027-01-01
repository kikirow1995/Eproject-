// Trying the app out as anybody it is for, among people who are all made up: who they are at the moment, and what they have
// tried. Small, because the door to the app asks: the made-up world itself is only fetched when somebody goes in (world.ts).

import { create } from 'zustand'
import type { PayCard } from '../account/state'

/** Everybody there is to be. Who each of them is, is in people.ts. */
export type PersonId = 'boss' | 'owner' | 'staff' | 'free' | 'unpaid' | 'customer' | 'package' | 'let-in' | 'not-paid' | 'asked' | 'home' | 'trade' | 'site' | 'work' | 'employee' | 'certiphase'

/** Something to pay, on a page that stands in for the card company's. */
export interface ToPay {
  /** What for. */
  what: string
  /** In pounds. */
  pounds: number
  monthly?: boolean
  /** How many days there are before any of it is asked for. */
  free?: number
  /** Paid, or gone back from without paying. */
  done: (paid: boolean) => void
}

/** What can happen on the card company's own page. `stop`: at the end of what is paid for. `carry on`: not after all. `stopped`: that day has come. `refused`: how it went when the next payment was asked for. */
export type AtTheirPage = 'stop' | 'carry on' | 'stopped' | 'refused'
/** The page with their receipts, where they can stop: it stands in for the card company's as well. */
export interface TheirPage {
  /** What they pay for. */
  what: string
  /** A month, in pounds. */
  pounds: number
  /** The day that it is paid up to, yyyy-mm-dd. */
  until?: string
  /** They have asked for it to stop on that day. */
  ending: boolean
  /** The last payment did not go through. */
  refused: boolean
  /** Back to the app, with what happened there, if anything did. */
  done: (what?: AtTheirPage) => void
}

/** And the one where somebody gives the card that pays from then on. */
export interface GiveCard {
  /** The one that pays now, in words. */
  now?: string
  /** What they say yes to by giving one. */
  terms?: string
  /** Back to the app, with the card that they gave, if they did. */
  done: (card?: PayCard) => void
}

export interface TryState {
  /** Who they are now. Not set: themselves, with everything of their own. */
  on?: PersonId
  /** What is being got ready, in words, while they wait. */
  busy?: string
  pay?: ToPay
  card?: TheirPage
  give?: GiveCard
  /** What there is to try is up over the page. */
  list?: boolean
  /** What has been tried, by the name of the task: it worked, or what was missing or what they wrote about it. */
  done: Record<string, true | string>
}
export const useTry = create<TryState>(() => ({ done: {} }))

/** For what takes a while to make: called at the start, it gives back what says whether whoever asked for it is still the one who is there. */
export const whoAsked = (): (() => boolean) => {
  const { on } = useTry.getState()
  return () => useTry.getState().on === on
}

/** Tick something off by hand, write down what is wrong with it, or with nothing given take either away again. */
export const say = (task: string, how?: true | string): void =>
  useTry.setState((s) => {
    const { [task]: _was, ...rest } = s.done
    return { done: how ? { ...rest, [task]: how } : rest }
  })
