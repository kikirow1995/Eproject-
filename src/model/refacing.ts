// Putting something on a stretch of the outside of a house, taking it off again, and what the walls of one room are faced with. What is
// here is only wanted once somebody does that; how it goes along when walls are moved is in facings.ts, which every job has with it.

import { dist } from '../geom/geom'
import { at, bare, closed, facedOn, joined, partOf, shares, sideOf, type Line } from './facings'
import type { Facing, Level, Room } from './types'

/** What there is on the walls round one of the rooms of a storey. */
export const facedRound = (l: Level, r: Room): Facing[] => (closed(r) ? facedOn(l).flatMap((f) => r.poly.flatMap((_, i) => partOf(f, sideOf(r.poly, i)))) : [])

/** Take a stretch out of what there is, and with `clad` face that with something else. */
export function faceStretch(l: Pick<Level, 'facings'>, on: Line, clad?: Facing['clad']) {
  const left = (l.facings ?? []).flatMap((f): Facing[] => {
    const o = shares(f, on)
    if (!o) return [f]
    const L = dist(f.a, f.b)
    return ([[0, o[0]], [o[1], L]] as const).filter(([s, e]) => e - s > 0.05).map(([s, e]) => ({ a: bare(at(f, s)), b: bare(at(f, e)), clad: f.clad }))
  })
  const all = joined(clad ? [...left, { ...on, clad }] : left)
  if (all.length) l.facings = all
  else delete l.facings
}
