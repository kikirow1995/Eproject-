// All that the AI has hold of when it makes something: what there is in the library besides what comes with the app, and the few things
// that can be done to what is theirs (model/made.ts). Nothing goes from here to a job, and what everybody has is not decided here.

import { thingsIn, type LibThing } from '../model/library'
import { useAccount } from '../account/state'
import { cannotChange, cannotKeep, dropMine, keepMine, madeBy, mineNow, useMade } from '../model/made'
import { words } from '../model/settle'
import { STOPPED, useStore } from '../model/store'
import type { ID } from '../model/types'
import type { Keeper } from './making'

/** Those that have been taken out from the chat since the app was opened, by the AI or with the button there, so that one can be put back. */
export const taken = new Map<ID, LibThing>()
export function takeOut(id: ID): void {
  const t = madeBy(id)
  if (t) taken.set(id, t)
  dropMine(id)
}

/** Those that the AI has made or changed since the app was opened: each as it has left it, and as it was before that. One that it made itself was nothing before: it puts right what it has just made, and nobody wants to go back to that. */
const left = new Map<ID, { was?: LibThing; now: LibThing }>()
const isAs = (a: LibThing, b: LibThing): boolean => words([a.name, a.words ?? '', a.group, a.spec]) === words([b.name, b.words ?? '', b.group, b.spec])
/** One that it has changed as it was before. Nothing, where somebody has changed it since: what it is now is their own doing. */
export function wasBefore(t: LibThing): LibThing | undefined {
  const x = left.get(t.id)
  return x?.was && isAs(x.now, t) && !isAs(x.was, t) ? x.was : undefined
}
/** Have it like that again. */
export function asItWas(t: LibThing): void {
  const was = wasBefore(t)
  const no = cannotChange()
  if (!was || no) return void (no && useStore.getState().toast(no, 6000))
  keepMine({ ...was, v: t.v + 1 })
  useStore.getState().toastWith(`${was.name} is as it was.`, { label: 'Undo', run: () => keepMine({ ...t, v: t.v + 2 }) })
}

export const keeper: Keeper = {
  theirs: () => thingsIn(mineNow()),
  everybodys: () => thingsIn(useMade.getState().everybody),
  standOf: (id) => useMade.getState().stands.get(id)?.state,
  keep: (t) => {
    const is = madeBy(t.id)
    const had = left.get(t.id)
    left.set(t.id, { was: had && is && isAs(had.now, is) ? had.was : is, now: t })
    keepMine(t)
  },
  drop: takeOut,
  decides: () => useAccount.getState().me?.role === 'creator',
  offer: async (id) => {
    const { ways } = useMade.getState()
    if (!ways) throw new Error('there is no account here for it to go from.')
    await ways.offer(id)
  },
  stopped: () => (useStore.getState().locked ? STOPPED : undefined),
  cannotKeep,
}
