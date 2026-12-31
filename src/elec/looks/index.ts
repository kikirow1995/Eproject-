// Everything in the drawing that does not look right, in one list. Each family is gone through again only when something that it
// goes by has changed, so asking for the list again costs next to nothing.

import type { Cable, Project } from '../../model/types'
import { routeOf } from '../routes'
import { alarmLooks } from './alarms'
import { bathLooks } from './baths'
import { boardLooks } from './boards'
import { cableLooks } from './cables'
import { circuitLooks } from './circuits'
import { itemLooks } from './items'
import type { Look } from './kit'
import { roomLooks } from './rooms'
import { thingLooks } from './things'

export type { Look } from './kit'
export { LOOK, type LookKind } from './table'

/** How one cable goes, as every family that asks for it has it. */
export const wayOf = (p: Project, k: Cable) => void routeOf(p, k, p.circuits.find((c) => c.id === k.circuitId))
/** The families, by name, for whatever has to go through them one at a time. */
export const FAMILIES: Record<string, (p: Project) => Look[]> = { cables: cableLooks, items: itemLooks, baths: bathLooks, things: thingLooks, rooms: roomLooks, alarms: alarmLooks, circuits: circuitLooks, boards: boardLooks }

const RANK: Record<Look['level'], number> = { fail: 0, warn: 1, info: 2 }
const all = new WeakMap<Project, Look[]>()

/** Everything, those to put right first, then to check, then good to know. Nothing for a job with no drawing, nor in a customer's copy of one: what a customer has is what the certificate says. */
export function looksOf(p: Project): Look[] {
  if (p.only || p.shared) return []
  const was = all.get(p)
  if (was) return was
  const out = Object.values(FAMILIES)
    .flatMap((f) => f(p))
    .sort((a, b) => RANK[a.level] - RANK[b.level])
  if (Object.isFrozen(p)) all.set(p, out)
  return out
}
