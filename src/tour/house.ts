// The house that the demo of a whole job builds. While it plays, the house is on a table of its own and nowhere
// near the person's jobs. Kept, it becomes one of theirs under an id of its own.

import { DEMO_ID } from '../model/demoid'
import { useStore } from '../model/store'
import { storage } from '../platform/storage'

export { DEMO_ID }
export const DEMO_NAME = 'Guided demo — three-bed house'

/** A name for a house that is kept, not already taken by another. */
export function keptName(as: string, taken: Iterable<string>): string {
  const all = new Set(taken)
  if (!all.has(as)) return as
  for (let n = 2; ; n++) if (!all.has(`${as} ${n}`)) return `${as} ${n}`
}

/**
 * Earlier versions built the house in with the person's own jobs, and one may have been left there when the app was
 * closed part-way. It goes, if nobody has touched it since; if somebody has, or it may have been kept, it is made a
 * job of theirs like any other.
 */
export async function settleOld(): Promise<void> {
  const st = useStore.getState()
  const job = st.index.find((m) => m.id === DEMO_ID)
  if (!job) return
  const kv = await storage()
  const had = await kv.get<{ step?: number; updated?: string }>('tour').catch(() => undefined)
  const open = (st.own ?? st.project)?.id === DEMO_ID
  if (!open && job.name === DEMO_NAME && had?.updated && job.updated <= had.updated) await st.deleteProject(DEMO_ID)
  else await st.moveProject(DEMO_ID, job.name === DEMO_NAME ? keptName('Demo house', st.index.map((m) => m.name)) : undefined)
  await kv.set('tour', { step: had?.step })
}
