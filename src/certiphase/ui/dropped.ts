// Taking something off a list with a way back, for what cannot be put back once it has been deleted: what somebody
// was told, which only the database can write, and a record that would be news to whoever it is about if it were
// added again. It is out of sight at once, and deleted when the chance to undo it has passed.

import { create } from 'zustand'
import { del, useCp } from '../data/store'
import type { ID, Table } from '../model/types'
import { say } from './nav'

/** A little longer than the words with the press on them stay. */
const WAIT = 8000
const useGone = create<{ ids: ReadonlySet<ID> }>(() => ({ ids: new Set() }))
/** What is not to be shown any more, though it is still there. */
export const useDropped = (): ReadonlySet<ID> => useGone((s) => s.ids)

export function dropLater(t: Table, ids: ID[], words: string): void {
  const who = useCp.getState().me.id
  let over = false
  const end = (really: boolean) => {
    if (over) return
    over = true
    clearTimeout(timer)
    removeEventListener('pagehide', now)
    // somebody else may have signed in since
    const { all, me } = useCp.getState()
    if (really && me.id === who) for (const id of ids) if (all[t][id]) del(t, id)
    useGone.setState((s) => ({ ids: new Set([...s.ids].filter((id) => !ids.includes(id))) }))
  }
  const now = () => end(true)
  const timer = setTimeout(now, WAIT)
  addEventListener('pagehide', now)
  useGone.setState((s) => ({ ids: new Set([...s.ids, ...ids]) }))
  say(words, { name: 'Undo', act: () => end(false) })
}
