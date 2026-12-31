// The one of their own that somebody is making, by hand. It stays as it is while they go and look at something else, and can be gone on with
// when they come back: it is only in the library once it has been kept.

import { create } from 'zustand'
import { useAccount } from '../../account/state'
import type { LibThing } from '../../model/library'
import { cannotChange, cannotKeep } from '../../model/made'
import { likeIt, type Making } from '../../model/makeown'
import { useStore } from '../../model/store'
import { confirmDialog } from '../../ui/kit'

interface Now {
  now?: Making
  /** As it was before each thing that has been changed about it, the last one last. */
  past: Making[]
}
export const useMaking = create<Now>(() => ({ past: [] }))

/** What `ui.thingId` is while one is being made: no thing has an id like it. */
export const MAKING = '+'

/** What was changed last, and when: a name that is typed is one change, and not one for each letter. */
let last = { what: '', at: 0 }
const SAME = 1200

/** Change something about the one that is being made. */
export function change(what: string, to: (m: Making) => Partial<Making>): void {
  const { now, past } = useMaking.getState()
  if (!now) return
  const at = Date.now()
  const same = past.length > 0 && what === last.what && at - last.at < SAME
  last = { what, at }
  useMaking.setState({ now: { ...now, ...to(now) }, past: same ? past : [...past.slice(-60), now] })
}
/** The last thing that was changed about it, as it was before. */
export function back(): void {
  last = { what: '', at: 0 }
  useMaking.setState(({ now, past }) => (past.length ? { now: past.at(-1), past: past.slice(0, -1) } : { now, past }))
}
export const put = (): void => useMaking.setState({ now: undefined, past: [] })
// what one person has half made is not for whoever comes after them at the same device
useAccount.subscribe((s, was) => was.me && s.me?.id !== was.me.id && put())

/** Make another like one of them, or change that one. If there is something else on the go, they say first whether that is to be thrown away. */
export async function begin(t: LibThing, same?: true): Promise<void> {
  const { setUi, toast } = useStore.getState()
  // better said now than when they have filled it all in
  const no = same ? cannotChange() : cannotKeep()
  if (no) return toast(no, 6000)
  const { now, past } = useMaking.getState()
  if (now && past.length && !(now.from === t && now.same === same)) {
    if (!(await confirmDialog(`Throw away ${now.name.trim() || 'what you were making'}?`, 'You have not kept it yet.', 'Throw it away'))) return setUi({ thingId: MAKING })
  }
  if (!(now?.from === t && now.same === same)) useMaking.setState({ now: likeIt(t, same), past: [] })
  setUi({ thingId: MAKING })
}
