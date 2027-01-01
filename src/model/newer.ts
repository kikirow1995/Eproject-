// A job has a copy with it of each thing that somebody has made and that it uses, so that it looks the same wherever it goes. When the thing
// is changed afterwards the job is left as it was: until somebody says that it is to have it as it is now, which is done here.

import { addLib, assetFrom, libOf, usesOf, type LibThing, type ModelSpec } from './library'
import type { ID, Project } from './types'

const isModel = (t: LibThing | undefined): t is LibThing & { spec: ModelSpec } => t?.spec.t === 'model'

type Has = Pick<Project, 'lib'> | null | undefined
const hasBefore = (p: Has, t: LibThing): boolean => Array.isArray(p?.lib) && p.lib.some((x) => x?.id === t.id && x.v < t.v)
/** Whether a job has one as it was before it was last changed. A door or a room that has been put up is there to be altered itself, and nothing on the shelf has to do with it any more. */
export const isOlder = (p: Has, t: LibThing): boolean => t.kind !== 'part' && hasBefore(p, t)
/** Whether it is such a door or such a room, and one was put up on a job before it was last changed. */
export const isPutUp = (p: Has, t: LibThing): boolean => t.kind === 'part' && hasBefore(p, t)

/** How many of one there are on a job: of what stands about, each of them, and of a finish the one. */
export function howMany(p: Project, id: ID): number {
  const n = [...p.assets, ...p.points].filter((x) => x.lib === id).length
  return n || (usesOf(p).has(id) ? 1 : 0)
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.0015
const alike = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * Give a job one of them as it is now. What stands there as it came goes along with it, in its size, its name and what is on its plate; and
 * whatever somebody has said of one of them themselves stays said. `others`: where a finish that it is covered with is to be had.
 * Gives back how many there are of it, and none where the job had no older one.
 */
export function bringNewer(d: Project, t: LibThing, others: Iterable<LibThing> = []): number {
  if (!isOlder(d, t)) return 0
  const was = libOf(d, t.id)
  addLib(d, t, others)
  if (isModel(t))
    for (const a of d.assets) {
      if (a.lib !== t.id) continue
      const now = assetFrom(t, a.tints)
      if (a.name === was?.name) a.name = t.name
      if (!isModel(was)) continue
      if (near(a.w, was.spec.w) && near(a.d, was.spec.d) && near(a.ht, was.spec.ht)) Object.assign(a, { w: now.w, d: now.d, ht: now.ht })
      if (alike(a.elec, was.spec.elec)) {
        if (now.elec) a.elec = now.elec
        else delete a.elec
      }
      // one that has been tested stays where its tests are to be found
      if (now.plain && !a.pat.length) a.plain = true
      else delete a.plain
      if (a.kind === 'other' || a.kind === 'appliance') Object.assign(a, { kind: now.kind, category: now.category })
    }
  return howMany(d, t.id)
}

/** What there is to say when one more of it goes in, and the job has some from before it was last changed: a job has one copy of a thing, so those are changed along with it. Asked before it is put in. */
export function alongWith(p: Project, t: LibThing): string | undefined {
  const n = isOlder(p, t) ? howMany(p, t.id) : 0
  if (!n) return undefined
  return `${t.name} has been changed since it was last put in here. ${!isModel(t) ? 'Wherever it is on this build it is now the same.' : n === 1 ? 'The one that was here is now the same.' : `The ${n} that were here are now the same.`}`
}
