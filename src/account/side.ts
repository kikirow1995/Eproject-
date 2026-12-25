// Which side of the app is wanted: EProject, or the Certiphase part of it, for the creator and the people who
// work for the company. That has a way in of its own, at #certiphase. While the app is open it stays on the side
// it is on, however often it is loaded again; and the sign-in page is the one that was used here last.

import { create } from 'zustand'

export type Side = 'certiphase' | 'eproject'
const KEY = 'certiphase-side'
export const ADDRESS = '#certiphase'

const read = (where: () => Storage): Side | undefined => {
  try {
    return (where().getItem(KEY) as Side | null) ?? undefined
  } catch {
    return undefined
  }
}
const asked = (): Side | undefined => (typeof location !== 'undefined' && location.hash === ADDRESS ? 'certiphase' : undefined)
/** It has been read, and is taken off, or it would be asked for again each time the page is loaded. */
const done = () => history.replaceState(history.state, '', location.pathname + location.search)

const start = asked() ?? read(() => sessionStorage)
/** `side`: what to open on. `door`: which sign-in page. */
export const useSide = create<{ side: Side; door: Side }>(() => ({ side: start ?? 'eproject', door: start ?? read(() => localStorage) ?? 'eproject' }))

export function setSide(side: Side): void {
  try {
    sessionStorage.setItem(KEY, side)
    localStorage.setItem(KEY, side)
  } catch {
    // only for next time
  }
  const s = useSide.getState()
  if (s.side !== side || s.door !== side) useSide.setState({ side, door: side })
}

/** Look at the address now, and whenever it changes: a link to that side may be followed while the app is open. */
export function watchAddress(): void {
  const look = () => {
    if (!asked()) return
    setSide('certiphase')
    done()
  }
  look()
  addEventListener('hashchange', look)
}
