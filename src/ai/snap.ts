// Rooms read off a floor plan are given by what they measure inside, with the thickness of a wall between one and the
// next, or a touch out of line. Here they are brought together on the line of the wall between them, so that two rooms
// side by side share the one wall.

import { polyArea, v } from '../geom/geom'
import { straightened } from '../geom/regions'
import type { Vec2 } from '../model/types'

/** The thickest wall that is left between two rooms, and how far they may lap over each other by mistake. */
const WALL = 0.36
const LAP = 0.16
/** How far out of line two walls that run on from each other can be, and be meant as one. */
const LINE = 0.07

interface Edge {
  /** Which outline it is of, and which of its corners it starts from. */
  of: number
  i: number
  /** Where it is, across; and from where to where it runs. */
  at: number
  lo: number
  hi: number
  /** Which side of it the room is on: 1 where that is the greater way. */
  in: 1 | -1
}

const cm = (n: number) => Math.round(n * 100) / 100

/** Outlines brought together. The last `fixed` of them are there already: they stay as they are, and the others come to them. */
export function snapTogether(outlines: readonly Vec2[][], fixed = 0): Vec2[][] {
  const polys = outlines.map((q, i) => (i < outlines.length - fixed ? straightened(q) : q.map((x) => v(x.x, x.y))))
  const still = (of: number) => of >= polys.length - fixed
  const across = { x: settle(polys, 'x', still), y: settle(polys, 'y', still) }
  return polys.map((poly, of) =>
    still(of)
      ? poly
      : poly.map((q, i) => {
          const before = (i + poly.length - 1) % poly.length
          return v(across.x.get(`${of} ${i}`) ?? across.x.get(`${of} ${before}`) ?? q.x, across.y.get(`${of} ${i}`) ?? across.y.get(`${of} ${before}`) ?? q.y)
        }),
  )
}

/** Where each wall that is square to `axis` goes. */
function settle(polys: Vec2[][], axis: 'x' | 'y', still: (of: number) => boolean): Map<string, number> {
  const other = axis === 'x' ? 'y' : 'x'
  const edges: Edge[] = polys.flatMap((poly, of) => {
    // going round one way the inside is always on the same hand
    const round = Math.sign(polyArea(poly)) || 1
    return poly.flatMap((a, i): Edge[] => {
      const b = poly[(i + 1) % poly.length]
      if (Math.abs(a[axis] - b[axis]) > 1e-6 || Math.abs(a[other] - b[other]) < 1e-6) return []
      const down = Math.sign(b[other] - a[other]) * round * (axis === 'x' ? -1 : 1)
      return [{ of, i, at: a[axis], lo: Math.min(a[other], b[other]), hi: Math.max(a[other], b[other]), in: down > 0 ? 1 : -1 }]
    })
  })
  const root = edges.map((_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  const members = edges.map((_, i) => [i])
  const pairs: { i: number; j: number; cost: number }[] = []
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const [a, b] = [edges[i], edges[j]]
      if (a.of === b.of) continue
      const beside = Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo)
      if (a.in !== b.in) {
        // back to back: what is between them is the wall
        const [left, right] = a.in < 0 ? [a, b] : [b, a]
        const gap = right.at - left.at
        if (gap <= WALL && gap >= -LAP && beside > 0.25) pairs.push({ i, j, cost: Math.abs(gap) })
      } else if (Math.abs(a.at - b.at) <= LINE && beside > -0.5) pairs.push({ i, j, cost: Math.abs(a.at - b.at) + 0.001 })
    }
  pairs.sort((p, q) => p.cost - q.cost)
  for (const { i, j } of pairs) {
    const [a, b] = [find(i), find(j)]
    if (a === b) continue
    // a room is never closed up: two of its walls that stand apart stay apart. And what is there already stays where it is
    const apart = members[a].some((m) => members[b].some((n) => (edges[m].of === edges[n].of || (still(edges[m].of) && still(edges[n].of))) && Math.abs(edges[m].at - edges[n].at) > 0.02))
    if (apart) continue
    root[b] = a
    members[a].push(...members[b])
  }
  const out = new Map<string, number>()
  edges.forEach((e, i) => {
    const all = members[find(i)].map((m) => edges[m])
    const there = all.find((x) => still(x.of))
    const [lo, hi] = [Math.min(...all.map((x) => x.at)), Math.max(...all.map((x) => x.at))]
    out.set(`${e.of} ${e.i}`, there ? there.at : cm((lo + hi) / 2))
  })
  return out
}
