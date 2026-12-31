// One roof over an outline that is not a plain rectangle: the same few slopes
// right across it, cut off at its walls, and the walls carried up to meet them.
// And the roof of a room that has one of its own, as a conservatory does.

import type { Level, Roof, RoofKind, Room, Vec2 } from '../model/types'
import { bbox, closestOnSeg, dist, dot, lerp, levelWalls, mul, norm, polyArea, sub, v } from './geom'
import { inRegions, moved, overlap, subtract, type Region } from './regions'
import type { Rect, RoofPt } from './roof'

/** The rooms of a storey with a roof of their own, which the others stop short of. */
export const roofedRooms = (l: Level): Room[] => l.rooms.filter((r) => r.roof && r.source !== 'zone' && r.poly.length > 2)
/** The storey as though they were not there: what the other roofs are over. */
export const plainly = (l: Level): Level => (l.rooms.some((r) => r.roof) ? { ...l, rooms: l.rooms.filter((r) => !r.roof) } : l)

/** Those that come with the app and can be seen through, by how their names start. Where cables go, and whether there is an attic, is worked out before the library has been fetched. */
const CLEAR = /^(glass|poly)(-|$)/
/** Whether a roof can be seen through. */
export const clearRoof = (r: Roof | undefined): boolean => !!r?.cover && (!!r.clear || CLEAR.test(r.cover))

/** How thick a post is that a roof stands on where there is no wall, and how far apart they are at the most. */
export const POST = 0.1
const APART = 3.3
/** Where the posts are under a roof with no walls: at each corner of it that is clear of the house, and along any side that is too long to go without. */
export function postsOf(l: Level, r: Room): Vec2[] {
  if (!r.open || !r.roof) return []
  const walls = levelWalls(l)
  const held = (q: Vec2) => walls.some((w) => closestOnSeg(q, w.a, w.b).d < w.thickness / 2 + POST)
  const n = r.poly.length
  // each of them is inside the outline, with its outer faces on that
  const corners = r.poly.map((q, i) => {
    const [a, c] = [norm(sub(r.poly[(i + n - 1) % n], q)), norm(sub(r.poly[(i + 1) % n], q))]
    return v(q.x + (a.x + c.x) * (POST / 2), q.y + (a.y + c.y) * (POST / 2))
  })
  return corners.flatMap((q, i) => {
    const next = corners[(i + 1) % n]
    const gaps = Math.ceil(dist(q, next) / APART)
    const between = Array.from({ length: gaps - 1 }, (_, k) => lerp(q, next, (k + 1) / gaps))
    return [q, ...between].filter((x) => !held(x))
  })
}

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
  /** Whether it is built up against anything. */
  leans?: boolean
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

/** Whether an outline goes round one way only, so that a slope can come down to each of its sides. */
const goesRound = (ring: Vec2[]): boolean => {
  const turn = Math.sign(polyArea(ring))
  return ring.every((b, i) => {
    const [a, c] = [ring[(i + ring.length - 1) % ring.length], ring[(i + 1) % ring.length]]
    return ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) * turn > -1e-6
  })
}

/** How far in from the walls the glass in the middle of a flat roof starts: further where there is the room for that. */
const LANTERN = [0.9, 0.6]
/** Where glass stands up out of a flat roof, on plan, if there is the room for any. */
export function lanternIn(area: Region): Vec2[] | undefined {
  if (area.length > 1) return undefined
  for (const d of LANTERN) {
    const all = moved([area], -d)
    if (all.length === 1 && goesRound(all[0][0]) && moved(all, -0.35).length) return all[0][0]
  }
  return undefined
}

/**
 * A roof that goes by the sides of an outline as they lie, and not by the four sides of the rectangle round it: over a bay, or a
 * room that is built out from a wall at a slant. `tall` is what goes up past it on the side it is built against, and `level` what stands
 * there no higher than its own storey: a hip has no slope to the first, and comes down to a gutter along the second. Nothing comes back
 * where a hip is asked for over an outline with a corner that goes in.
 */
export function faceted(
  area: Region,
  o: { H: number; out: number; over: number; kind: Exclude<RoofKind, 'flat'>; turn: number; tall: Region[]; level: Region[]; t: number; hold: (up: (q: Vec2) => number, full: number, under: boolean) => number },
): Spanning | undefined {
  const { H, kind } = o
  const walls = moved([area], o.out)
  const ring = walls[0]?.[0]
  if (!ring || (kind === 'hip' && !goesRound(ring))) return undefined
  const turn = Math.sign(polyArea(ring))
  const sides = ring.flatMap((a, i) => {
    const c = ring[(i + 1) % ring.length]
    const L = dist(a, c)
    if (L < 0.05) return []
    // the way it looks: out of the outline
    const n = v(((c.y - a.y) / L) * turn, (-(c.x - a.x) / L) * turn)
    const beyond = (what: Region[]) => (what.length ? [0.1, 0.3, 0.5, 0.7, 0.9].filter((k) => inRegions(v(a.x + (c.x - a.x) * k + n.x * 0.3, a.y + (c.y - a.y) * k + n.y * 0.3), what)).length / 5 : 0)
    return [{ L, n, tall: beyond(o.tall), level: beyond(o.level), from: (q: Vec2) => -dot(sub(q, a), n) }]
  })
  if (!sides.length) return undefined
  const longest = (of: (s: (typeof sides)[number]) => number) => sides.reduce((m, s) => (of(s) > of(m) ? s : m))
  // what it is built against: the taller part of the building for choice
  const wall = longest((s) => s.L * s.tall)
  const beside = longest((s) => s.L * s.level)
  const back = wall.tall > 0.5 ? wall : beside.level > 0.5 ? beside : undefined
  /** How far a place is from the furthest that the outline goes some way. */
  const run = (w: Vec2) => {
    const most = Math.max(...ring.map((q) => dot(q, w)))
    return (q: Vec2) => most - dot(q, w)
  }
  // out from the wall behind it; or for one that stands by itself across it, the shorter way
  let way = mul((back ?? longest((s) => s.L)).n, -1)
  for (let k = 0; k < o.turn; k++) way = v(-way.y, way.x)
  const across = v(-way.y, way.x)
  const falls =
    kind === 'mono'
      ? [run(way)]
      : kind === 'gable'
        ? back
          ? [run(across), run(mul(across, -1))]
          : [run(way), run(mul(way, -1))]
        : sides.filter((s) => s.tall < 0.5).map((s) => s.from)
  if (!falls.length) return undefined
  const above = [...o.tall, ...o.level]
  const own = above.length ? subtract(walls, above) : walls
  const cover = roofed(area, o.out + o.over)
  const [bb, all] = [bbox((own.length ? own : walls).flatMap((r) => r[0])), bbox(cover.flatMap((r) => r[0]))]
  const up = (q: Vec2) => Math.min(...falls.map((f) => f(q)))
  const plans = falls.flatMap((f) => {
    const poly = cornersOf(falls.reduce((p, g) => (g === f || !p.length ? p : sideOf(p, (q) => g(q) - f(q))), [v(all.minX, all.minY), v(all.maxX, all.minY), v(all.maxX, all.maxY), v(all.minX, all.maxY)]))
    return poly.length > 2 && Math.abs(polyArea(poly)) > 1e-4 ? [{ f, poly }] : []
  })
  const full = Math.max(0.01, ...plans.flatMap(({ f, poly }) => overlap([[poly]], own).flatMap((r) => r[0].map(f))))
  const t = o.hold(up, full, kind === 'mono' && !!back && wall.tall <= 0.5)
  // the walls carried up to meet it: those of its ends, and the one behind it, which is cut away again wherever the house is taller
  const ends = ring.flatMap((a, i): RoofPt[][] => {
    const c = ring[(i + 1) % ring.length]
    const turns = falls
      .flatMap((f, n) => falls.slice(n + 1).map((g) => [f(a) - g(a), f(c) - g(c)]))
      .flatMap(([p, q]) => (p > 0 !== q > 0 ? [p / (p - q)] : []))
      .filter((s) => s > 0.001 && s < 0.999)
      .sort((p, q) => q - p)
    const tops = [c, ...turns.map((s) => lerp(a, c, s)), a].map((q) => ({ x: q.x, y: q.y, h: H + t * up(q) })).filter((q) => q.h > H + 0.004)
    return tops.some((q) => q.h > H + 0.02) ? [[{ x: a.x, y: a.y, h: H }, { x: c.x, y: c.y, h: H }, ...tops]] : []
  })
  return {
    slopes: plans.map(({ f, poly }) => poly.map((q) => ({ x: q.x, y: q.y, h: H + t * f(q) }))),
    walls: ends,
    top: H + t * full,
    cover,
    edge: { x0: bb.minX, y0: bb.minY, x1: bb.maxX, y1: bb.maxY },
    t,
    leans: !!back,
  }
}
