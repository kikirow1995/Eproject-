// The builds that lessons are shown on: the app's own examples, made the first time that one is wanted and kept while lessons are being gone
// through. Nothing in them is ever changed, and saying so lets everything that is worked out from them be worked out once. What the made-up client
// has asked for is left off: a lesson is about what is there.

import { freeze } from 'immer'
import { useEffect, useState } from 'react'
import { exampleOf, type Example } from '../model/examples'
import { theirs } from '../model/examples/open'
import type { Project } from '../model/types'

const made = new Map<Example['id'], Promise<Project>>()
export function buildOf(id: Example['id']): Promise<Project> {
  const had = made.get(id)
  if (had) return had
  const now = exampleOf(id).make().then(({ p }) => freeze({ ...theirs(p), wishes: [] }, true))
  // one that could not be had is looked for again the next time
  now.catch(() => made.delete(id))
  made.set(id, now)
  return now
}

/** Once nothing else is going on, or before long anyway. */
export const idle = () => new Promise<void>((done) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => done(), { timeout: 1500 }) : setTimeout(done, 120)))

/** The build that a lesson is on. Undefined until it is here; `false` where it cannot be had. */
export function useBuild(id: Example['id']): Project | undefined | false {
  const [got, set] = useState<{ id: string; p: Project | false }>()
  useEffect(() => {
    let live = true
    buildOf(id).then(
      (p) => live && set({ id, p }),
      () => live && set({ id, p: false }),
    )
    return () => void (live = false)
  }, [id])
  return got?.id === id ? got.p : undefined
}
