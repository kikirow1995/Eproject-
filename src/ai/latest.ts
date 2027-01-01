// What the AI knows something in the library by, where that did not come with the app; and a job that has one of them as it was before it was
// last changed, brought up to date when it asks for that.

import type { LibThing } from '../model/library'
import { bringNewer } from '../model/newer'
import type { Project } from '../model/types'

/** The start of its id, which is as good as all of it. Letters like those of the other references, so that it is seen which is which. */
export const refOf = (t: Pick<LibThing, 'id'>): string => `l:${t.id.slice(0, 8)}`
const IS_ONE = /^\[?l:/i

/** The one that goes by such a reference, or by all of its id. */
export function byRef(said: string, list: readonly LibThing[]): LibThing | undefined {
  const id = said.trim().replace(/^\[?l:\s*/i, '').replace(/\]$/, '').toLowerCase()
  const got = id.length < 4 ? [] : list.filter((t) => t.id.toLowerCase().startsWith(id))
  return list.find((t) => t.id.toLowerCase() === id) ?? (got.length === 1 ? got[0] : undefined)
}

export interface Latest {
  /** Those of the changes that are about something on the job. */
  rest: unknown[]
  done: string[]
  wrong: string[]
}
/** Out of a list of changes, those that are about something in the library: all that there is to do about one on a job is to have it as it is now. */
export function toLatest(d: Project, list: unknown, made: readonly LibThing[]): Latest {
  const out: Latest = { rest: [], done: [], wrong: [] }
  for (const one of Array.isArray(list) ? (list as unknown[]) : [list]) {
    const { id, set } = (one && typeof one === 'object' ? one : {}) as { id?: unknown; set?: { latest?: unknown } }
    if (typeof id !== 'string' || !IS_ONE.test(id)) {
      out.rest.push(one)
      continue
    }
    const t = byRef(id, made)
    if (!t) out.wrong.push(`There is nothing in the library called "${id}": make { do: "list" } gives what there is.`)
    else if (set?.latest !== true) out.wrong.push(`${t.name} is in the library, and not on the build: make { do: "change" } changes it there, and what stands on the build goes by its own reference.`)
    else if (t.kind === 'part') out.wrong.push(`${t.name}: one that is put up is altered where it stands, by the reference of the room, the door or the window that it is there, and not from the library.`)
    else {
      const n = bringNewer(d, t, made)
      if (n) out.done.push(`${t.name} is as it is in the library now, ${n === 1 ? 'where it is' : `all ${n} of them`} on the build`)
      else out.wrong.push(`${t.name}: this build has it as it is in the library, or has none of it.`)
    }
  }
  return out
}
