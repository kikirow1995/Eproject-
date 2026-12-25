// How far somebody has got with each demo, to carry on from another day. It is kept with their own things, not
// with the demo's: those are gone when it is.

import type { KV } from '../platform/storage'
import type { ShowId } from './step'

export interface Mark {
  /** The one watched last, and the step it had got to. Not set: it was watched to the end. */
  show?: ShowId
  step?: number
  /** The ones that have been watched to the end. */
  seen?: ShowId[]
}

const KEY = 'tour'

export async function readMark(kv: KV): Promise<Mark> {
  const m = await kv.get<Mark>(KEY).catch(() => undefined)
  if (!m || typeof m !== 'object') return {}
  // from when there was only the one
  return { show: m.show ?? (m.step ? 'job' : undefined), step: typeof m.step === 'number' ? m.step : undefined, seen: Array.isArray(m.seen) ? m.seen : [] }
}
export const writeMark = (kv: KV, m: Mark): Promise<void> => kv.set(KEY, m).catch(() => undefined)
