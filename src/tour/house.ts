// The demo builds a house of its own, always under the same id so that it can be cleared away and
// built again. This is how that house is told from one somebody has kept: theirs is given an id of
// its own before the demo goes near it, so nothing the demo does can ever reach it.

import { DEMO_ID } from '../model/demoid'
import { useStore, type UI } from '../model/store'
import type { ID, Project } from '../model/types'
import { storage } from '../platform/storage'

export { DEMO_ID }
export const DEMO_NAME = 'Guided demo — three-bed house'
/** What a demo house is called once it is kept. */
export const KEPT_NAME = 'Demo house'

/** Where the demo had got to, written down as it plays so that it can be picked up after the app has been closed. */
export interface Mark {
  step: number
  /** When the demo itself last changed its house. Changed any later than this, it was somebody else. Not set: the house is no longer the demo's. */
  updated?: string
  /** The job that was open before, and the screen it was on. */
  origin?: ID
  view?: Partial<UI>
}

const KEY = 'tour'

export async function readMark(): Promise<Mark | undefined> {
  const kv = await storage()
  const m = await kv.get<Mark>(KEY).catch(() => undefined)
  return m && typeof m.step === 'number' ? m : undefined
}
export async function writeMark(m: Mark | undefined): Promise<void> {
  const kv = await storage()
  await (m ? kv.set(KEY, m) : kv.del(KEY))
}

type Seen = Pick<Project, 'id' | 'name' | 'updated'>

/**
 * Whether the job under the demo's id is still the demo's own: as the demo left it, under the name
 * the demo gave it. One with a new name, one changed by hand, and one from before this was written
 * down might all have been kept, so they are taken as theirs.
 */
export const isDemos = (job: Seen, mark: Mark | undefined): boolean => job.id === DEMO_ID && job.name === DEMO_NAME && !!mark?.updated && job.updated <= mark.updated

/** The job under the demo's id, open or not. */
export const demoJob = (): Seen | undefined => {
  const st = useStore.getState()
  const open = st.own ?? st.project
  return open?.id === DEMO_ID ? open : st.index.find((m) => m.id === DEMO_ID)
}

/** A name for a house that is kept, not already taken by another. */
export function keptName(taken: Iterable<string>): string {
  const all = new Set(taken)
  if (!all.has(KEPT_NAME)) return KEPT_NAME
  for (let n = 2; ; n++) if (!all.has(`${KEPT_NAME} ${n}`)) return `${KEPT_NAME} ${n}`
}

/** Make the house under the demo's id a job like any other. Gives back what it is called, or nothing if there was none. */
export async function makeTheirs(rename = true): Promise<string | undefined> {
  const job = demoJob()
  if (!job) return undefined
  const st = useStore.getState()
  const name = rename && job.name === DEMO_NAME ? keptName(st.index.map((m) => m.name)) : undefined
  const to = await st.moveProject(DEMO_ID, name)
  if (!to) throw new Error('The house could not be kept')
  return name ?? job.name
}
