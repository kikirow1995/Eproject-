// What puts furniture in and moves it comes with the menu that it is chosen from, and not with the first page: most of those who open a job
// have come for the wiring. Whatever may be the first to want it asks here, and does without it until it has come.

import { useEffect, useReducer } from 'react'
import { twice } from '../ui/lazy'
import { loadShelf } from './library'
import type { Asset } from './types'

export type Putting = typeof import('./putting')
let here: Putting | undefined
let coming: Promise<Putting> | undefined

/** What puts things in and moves them, if it is here yet. Asked for, it is on its way. */
export function putting(): Putting | undefined {
  if (!here) void getPutting().catch(() => {})
  return here
}

/** The same, for whoever can wait for it. The shelf comes along: nothing can be put in out of one that is not here. */
export function getPutting(): Promise<Putting> {
  return (coming ??= twice(() => Promise.all([import('./putting'), loadShelf()])).then(
    ([m]) => (here = m),
    (e: unknown) => {
      // asked for afresh the next time: the signal may be back
      coming = undefined
      throw e
    },
  ))
}

/** The same for what is on the screen, which is drawn again when it comes. It is not asked for until it is wanted. */
export function usePutting(wanted: boolean): Putting | undefined {
  const [, come] = useReducer((n: number) => n + 1, 0)
  const got = wanted ? putting() : undefined
  useEffect(() => {
    if (wanted && !got) void getPutting().then(come, () => {})
  }, [wanted, got])
  return got
}

/** The last one put in of what is in hand, which can be moved without the next having to be put down first. */
export const justPut = (): Asset | undefined => here?.lastPut()
