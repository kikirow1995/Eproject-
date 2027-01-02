// Parts of the section that are fetched once it is up, so that what is on the screen first is there first. Each of them is there
// with no signal all the same: the rest are fetched as soon as there is nothing else to do, those that whoever is here can open.

import { type ComponentType, createElement, type FunctionComponent, useEffect, useState } from 'react'
import { close } from './nav'

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

export interface Piece<M> {
  /** It, once it is here. */
  has: () => M | undefined
  get: () => Promise<M>
  /** With nothing in it that anybody but the creator can open. 'makes': whoever can make quotes and invoices can open it as well. */
  boss: boolean | 'makes'
}
const all: Piece<unknown>[] = []

/** Fetched once however often it is wanted, and tried a second time before it is given up. */
export function piece<M>(load: () => Promise<M>, boss: Piece<M>['boss'] = false, pause = 900): Piece<M> {
  let here: M | undefined
  let coming: Promise<M> | undefined
  const made: Piece<M> = {
    boss,
    has: () => here,
    get: () =>
      (coming ??= load()
        .catch(() => wait(pause).then(load))
        .then(
          (m) => (here = m),
          (e: unknown) => {
            // asked for afresh the next time it is opened: the signal may be back
            coming = undefined
            throw e
          },
        )),
  }
  all.push(made)
  return made
}

/** Something that is in one of them: drawn at once if that is here already, and the moment it comes if it is not. */
function from<M, P extends object>(of: Piece<M>, pick: (m: M) => ComponentType<P>, over: boolean): FunctionComponent<P> {
  return function Later(props: P) {
    const [m, set] = useState(of.has)
    const [wrong, setWrong] = useState<{ why: unknown }>()
    useEffect(() => {
      if (m) return
      let mine = true
      of.get().then(
        (got) => mine && set(() => got),
        (why: unknown) => mine && setWrong({ why }),
      )
      return () => void (mine = false)
    }, [m])
    // whatever is round it says that it could not be had, with a way to try again
    if (wrong) throw wrong.why
    if (m) return createElement(pick(m), props)
    return createElement('div', { className: over ? 'cp-over cp-coming' : 'cp-coming', role: 'status', onClick: over ? close : undefined }, 'Loading…')
  }
}
export const page = <M>(of: Piece<M>, pick: (m: M) => ComponentType): ComponentType => from(of, pick, false)
/** Something on a page that is in another piece than the page is. */
export const part = <M, P extends object>(of: Piece<M>, pick: (m: M) => ComponentType<P>): FunctionComponent<P> => from(of, pick, false)
export const sheet = <M, P extends object>(of: Piece<M>, pick: (m: M) => ComponentType<P>): FunctionComponent<P> => from(of, pick, true)

const idle = () => new Promise<void>((done) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => done(), { timeout: 2000 }) : setTimeout(done, 60)))

let fetching = false
/** The rest of them, one at a time, in the order they were named. */
export async function fetchPieces(boss: Piece<unknown>['boss'], some = all): Promise<void> {
  if (fetching) return
  fetching = true
  try {
    for (const x of some) {
      if ((x.boss && boss !== true && x.boss !== boss) || x.has()) continue
      await idle()
      try {
        await x.get()
      } catch {
        // with no signal the next would go the same way: they are asked for again when it is back
        if (navigator.onLine === false) return
      }
    }
  } finally {
    fetching = false
  }
}
