// What the page of the library was showing when it was last looked at, so that coming back to it is coming back to the same place. And the
// ways there from other pages.

import { useEffect } from 'react'
import { create } from 'zustand'
import { useAccount } from '../../account/state'
import type { LibKind } from '../../model/library'
import { useMade, type Asked } from '../../model/made'
import { useStore } from '../../model/store'
import type { ID } from '../../model/types'

/** Which of them: all, only their own, only what everybody has been given, or what the creator has been asked to give everybody. */
export type Whose = 'all' | 'mine' | 'everybody' | 'asked'
interface Shown {
  shelf: LibKind
  whose: Whose
  typed: string
  /** How far down it had been pushed. */
  top: number
}
const START: Shown = { shelf: 'item', whose: 'all', typed: '', top: 0 }
export const useShown = create<Shown>(() => START)
// somebody else at the same device begins at the beginning: what the last one was looking at may not be there for them at all
useAccount.subscribe((s, was) => was.me && s.me?.id !== was.me.id && useShown.setState(START))

/** Go to the library, at some of them. */
export function toLibrary(whose: Whose): void {
  useShown.setState({ whose, typed: '', top: 0 })
  useStore.getState().setUi({ screen: 'things', thingId: undefined })
}
/** Go to the page of one of them. */
export const toThing = (id: ID): void => useStore.getState().setUi({ screen: 'things', thingId: id })

/** One more look at what there is in the account while one of these pages is up: what somebody else has made since is there without the app being opened again. */
export function useLook(): void {
  const ways = useMade((s) => s.ways)
  useEffect(() => void ways?.look().catch(() => {}), [ways])
}
/** Who made one that is to be looked at. Only whoever runs the app is told. */
export const whoMade = ({ name, firm, email }: Asked): string => [name, firm === name ? '' : firm, email].filter(Boolean).join(', ')
