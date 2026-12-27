// One roof over an outline that is not a plain rectangle: the same few slopes
// right across it, cut off at its walls, and the walls carried up to meet them.

import type { Vec2 } from '../model/types'
import { bbox, dist, lerp, polyArea, v } from './geom'
import { inRegions, moved, overlap, subtract, type Region } from './regions'
import type { Rect, RoofPt } from './roof'

/** Part of a convex outline: as much of it as is on the side of a line where `f`, which goes evenly across it, is not less than nothing. */
export function sideOf(poly: Vec2[], f: (q: Vec2) => number): Vec2[] {
  const out: Vec2[] = []
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]
    const [a, b] = [f(p), f(q)]
    if (a >= 0) out.push(p)
    // a corner that is on the line itself is not put down twice
    if (a * b < 0) out.push(v(p.x + ((q.x - p.x) * a) / (a - b), p.y + ((q.y - p.y) * a) / (a - b)))
  })
  return out
}

/** An outline with no two of its corners in the one place. */
const cornersOf = (poly: Vec2[]): Vec2[] => poly.filter((q, i) => dist(q, poly[(i + 1) % poly.length]) > 1e-4)

/** A recess with less than this between the eaves at each side of it, a front door set back in the wall for one, has the roof go straight over it. */
const SLOT = 0.8
/** An area taken out by so much all round, the way a roof goes out over its walls. A hole in it closes up by the same, and is gone if there is nothing left of it. */
export function roofed(area: Region, d: number): Region[] {
  const outline = moved(moved([[area[0]]], d + SLOT / 2), -SLOT / 2)
  // a yard in the middle stays open to the sky however small it is
  const yards = moved(area.slice(1).map((h) => [h]), -d)
  return yards.length ? subtract(outline, yards) : outline
}

/** How far a place is in from each side of a rectangle: 0 is its y0 side, 1 its x1, 2 its y1 and 3 its x0. */
const inFrom = (r: Rect, k: number, q: Vec2): number => (k === 0 ? q.y - r.y0 : k === 1 ? r.x1 - q.x : k === 2 ? r.y1 - q.y : q.x - r.x0)

/** How much of the outline of an area has something taller built on past it, in metres, by which way it faces. */
export function tallSides(area: Region, above: Region[]): number[] {
  const out = [0, 0, 0, 0]
  if (!above.length) return out
  for (const ring of area)
    ring.forEach((a, i) => {
      const c = ring[(i + 1) % ring.length]
      const L = dist(a, c)
      if (L < 0.02) return
      const n = Math.max(1, Math.round(L / 0.2))
      const side = v(((c.y - a.y) / L) * 0.25, (-(c.x - a.x) / L) * 0.25)
      for (let j = 0; j < n; j++) {
        const q = lerp(a, c, (j + 0.5) / n)
        for (const s of [1, -1]) {
          const at = v(q.x + side.x * s, q.y + side.y * s)
          if (inRegions(at, [area]) || !inRegions(at, above)) continue
          out[Math.abs(side.x) > Math.abs(side.y) ? (side.x * s > 0 ? 1 : 3) : side.y * s > 0 ? 2 : 0] += L / n
        }
      }
    })
  return out
}

export interface Spanning {
  slopes: RoofPt[][]
  walls: RoofPt[][]
  /** Height of its highest point, to the underside. */
  top: number
  /** As far as it goes, overhang and all. */
  cover: Region[]
  /** The rectangle its slopes are set out on. */
  edge: Rect
  /** How steep it is. */
  t: number
}

/**
 * Such a roof, over an area drawn to the middle of its walls. `H` is the top of the walls and `out` how far their outer
 * face is from the middle; `falls` are the sides the slopes fall to, and `above` whatever is built higher up beside it.
 * `hold` says how steep it can be: it is given how far up the slope any place is, and how far that goes in all.
 */
export function spanning(area: Region, o: { H: number; out: number; over: number; falls: number[]; above: Region[]; t: number; hold: (up: (q: Vec2) => number, full: number) => number }): Spanning {
  const { H, falls } = o
  const walls = moved([area], o.out)
  const own = o.above.length ? subtract(walls, o.above) : walls
  const cover = roofed(area, o.out + o.over)
  const [bb, all] = [bbox((own.length ? own : walls).flatMap((r) => r[0])), bbox(cover.flatMap((r) => r[0]))]
  const edge: Rect = { x0: bb.minX, y0: bb.minY, x1: bb.maxX, y1: bb.maxY }
  /** Each slope rises from the side it falls to, and what is seen of it is where it is the lowest of them. */
  const up = (q: Vec2) => Math.min(...falls.map((k) => inFrom(edge, k, q)))
  const plans = falls.flatMap((k) => {
    const poly = cornersOf(falls.reduce((p, j) => (j === k || !p.length ? p : sideOf(p, (q) => inFrom(edge, j, q) - inFrom(edge, k, q))), [v(all.minX, all.minY), v(all.maxX, all.minY), v(all.maxX, all.maxY), v(all.minX, all.maxY)]))
    return poly.length > 2 && Math.abs(polyArea(poly)) > 1e-4 ? [{ k, poly }] : []
  })
  const full = Math.max(0.01, ...plans.flatMap(({ k, poly }) => overlap([[poly]], own).flatMap((r) => r[0].map((q) => inFrom(edge, k, q)))))
  const t = o.hold(up, full)
  const at = (q: Vec2) => H + t * up(q)
  const ends = walls.flat().flatMap((ring) =>
    ring.flatMap((a, i): RoofPt[][] => {
      const c = ring[(i + 1) % ring.length]
      // where it goes over from one slope to the next on its way along the wall
      const turns = falls
        .flatMap((j, n) => falls.slice(n + 1).map((k) => [inFrom(edge, j, a) - inFrom(edge, k, a), inFrom(edge, j, c) - inFrom(edge, k, c)]))
        .flatMap(([p, q]) => (p > 0 !== q > 0 ? [p / (p - q)] : []))
        .filter((s) => s > 0.001 && s < 0.999)
        .sort((p, q) => q - p)
      const tops = [c, ...turns.map((s) => lerp(a, c, s)), a].map((q) => ({ x: q.x, y: q.y, h: at(q) })).filter((q) => q.h > H + 0.004)
      return tops.some((q) => q.h > H + 0.02) ? [[{ x: a.x, y: a.y, h: H }, { x: c.x, y: c.y, h: H }, ...tops]] : []
    }),
  )
  return { slopes: plans.map(({ k, poly }) => poly.map((q) => ({ x: q.x, y: q.y, h: H + t * inFrom(edge, k, q) }))), walls: ends, top: H + t * full, cover, edge, t }
}
