// How the cables of the builds are laid, where the app would not lay them as somebody at work there would: which thing is joined to
// which, and by way of where. Left to itself a cable goes out of doors in a straight line, under a lawn, a car park or a house.

import { v } from '../../geom/geom'
import { connect } from '../ops'
import type { Cable, ID, Leg, NodeRef, Project } from '../types'
import { finder } from './finish'

/** A circuit joined up again: these from the board on in this order, for a ring back to it, and then what branches off one of them and is on the end of a cable of its own. */
export function inOrder(p: Project, circuitId: ID, labels: readonly string[], spurs: readonly (readonly [from: string, to: string])[] = [], ring = false): void {
  const { point } = finder(p)
  const at = (label: string): NodeRef => ({ t: 'p', id: point(label).id })
  const board: NodeRef = { t: 'b', id: p.circuits.find((c) => c.id === circuitId)!.boardId }
  const way = [board, ...labels.map(at), ...(ring ? [board] : [])]
  p.cables = p.cables.filter((k) => k.circuitId !== circuitId)
  for (const [a, b] of [...way.slice(1).map((n, i) => [way[i], n]), ...spurs.map(([from, to]) => [at(from), at(to)])]) connect(p, circuitId, a, b)
}

/** How far it is from the line of an outside wall, which is the middle of it, to just off its face. */
export const FACE = 0.13
export type Corner = readonly [x: number, y: number]

/**
 * A cable laid by way of these places, straight from one to the next, and kept so. They are on the plan of the building that it starts from. One that comes
 * out of a building, or goes into one, does so at the first of them or the last, which is on the outside of a wall: `from` and `to` say how it is run up to
 * there, over the ceiling (`null`) or straight through the wall behind what it is on. Where they are left out, it goes down where that is, and under the floor.
 */
export function byWayOf(p: Project, k: Cable, corners: readonly Corner[], { from, to }: { from?: Leg | null; to?: Leg | null } = {}): void {
  const grounds = p.buildings.find((b) => b.grounds)!
  const indoors = [k.a, k.b].some((n) => (n.t === 'b' ? p.boards : p.points).find((x) => x.id === n.id)!.buildingId !== grounds.id)
  const out: Leg = { in: 'direct', levelId: grounds.levels[0].id }
  const legs = [from === undefined ? out : from, ...corners.slice(1).map(() => ({ ...out })), to === undefined ? out : to]
  Object.assign(k, { manual: true, drawn: true, via: corners.map(([x, y]) => v(x, y)), ...(indoors ? { legs } : {}) } satisfies Partial<Cable>)
}
