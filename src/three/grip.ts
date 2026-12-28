// Telling what a tap is meant for. Things are made easier to tap than they look, so each has a grip: a ball round its
// middle, or a block of its own shape. All of it is sums on a line and a few shapes, with nothing drawn, so that it can be tested.

import type { ID, Vec3 } from '../model/types'

export interface Grip {
  t: 'point' | 'board' | 'asset' | 'obs' | 'note' | 'wish'
  id: ID
  at: Vec3
  /** How far from its middle a tap still picks it, metres. */
  r: number
  /** Half its own size each way, where it is big enough to have a shape worth going by, and how it is turned about the upright. */
  half?: Vec3
  turn?: number
  /** Fixed to something, and no bigger than a hand: with its middle out of sight, all of it is. */
  small?: boolean
  /** Measured from its middle, wherever it is tapped. */
  mid?: boolean
  /** The way it looks, for something fixed to a wall. */
  front?: Vec3
}

/** A line from the eye, as far as it goes. The way it points is one metre long. */
export interface Ray {
  from: Vec3
  way: Vec3
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const less = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
export const along = (r: Ray, d: number): Vec3 => ({ x: r.from.x + r.way.x * d, y: r.from.y + r.way.y * d, z: r.from.z + r.way.z * d })

/** How far a place is from the line, and how far along the line it is passed. */
export function passes(r: Ray, at: Vec3): { off: number; far: number } {
  const to = less(at, r.from)
  const far = Math.max(0, dot(to, r.way))
  const near = less(to, { x: r.way.x * far, y: r.way.y * far, z: r.way.z * far })
  return { off: Math.sqrt(dot(near, near)), far }
}

/** Where the line goes into a ball, if it does. From inside of it, it does not. */
function intoBall(r: Ray, at: Vec3, radius: number): number | undefined {
  const to = less(at, r.from)
  const b = dot(to, r.way)
  const c = dot(to, to) - radius * radius
  if (c < 0 || b < 0) return undefined
  const d = b * b - c
  return d < 0 ? undefined : b - Math.sqrt(d)
}

/** Where the line goes into a block that has been turned about the upright, if it does. From inside of it, it does not. */
export function intoBlock(r: Ray, at: Vec3, half: Vec3, turn = 0): number | undefined {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const to = less(r.from, at)
  // looked at from the block's own side
  const from = [to.x * c - to.z * s, to.y, to.x * s + to.z * c]
  const way = [r.way.x * c - r.way.z * s, r.way.y, r.way.x * s + r.way.z * c]
  const h = [half.x, half.y, half.z]
  let near = -Infinity
  let far = Infinity
  for (let i = 0; i < 3; i++) {
    if (Math.abs(way[i]) < 1e-9) {
      if (Math.abs(from[i]) > h[i]) return undefined
      continue
    }
    const a = (-h[i] - from[i]) / way[i]
    const b = (h[i] - from[i]) / way[i]
    near = Math.max(near, Math.min(a, b))
    far = Math.min(far, Math.max(a, b))
  }
  return near > far || near < 0 ? undefined : near
}

/** How near the line comes to a stretch of cable, and how far along the line that is. */
export function pastRun(r: Ray, a: Vec3, b: Vec3): { off: number; far: number } {
  const u = less(b, a)
  const w = less(r.from, a)
  const uu = dot(u, u)
  const uw = dot(u, w)
  const ur = dot(u, r.way)
  const rw = dot(r.way, w)
  const den = uu - ur * ur
  // how far along the cable the two are nearest: anywhere, where they run side by side
  let k = den > 1e-9 ? (uw - ur * rw) / den : 0
  k = Math.max(0, Math.min(1, k))
  const q = { x: a.x + u.x * k, y: a.y + u.y * k, z: a.z + u.z * k }
  return passes(r, q)
}

/** The least size of a block to tap, each way from its middle. */
const LEAST = 0.15

/** Something the line comes to. */
export interface Met<G> {
  it: G
  /** Where, and how far off. */
  at: Vec3
  far: number
  /** It was tapped right on, and not merely near enough. */
  on: boolean
  /** How far off its middle the tap is, as it is seen. */
  off: number
}

/** Stairs are big, and are met wherever they are seen: a cable that runs in front of them and is tapped right on is what was meant. */
export const beforeStairs = (met: { it: { t: string }; far: number } | undefined, cable: { far: number } | undefined): boolean => met?.it.t === 'stair' && !!cable && cable.far < met.far

/**
 * What a tap is meant for, of all that can be picked along the way it points. Two side by side are each partly in front
 * of the other: the one that is tapped right on counts first, the nearest of those, and failing that the one whose
 * middle the tap is closest to as it is seen. `reach` is as far as anything in the way lets it go, `wall` how far off
 * the first wall is, `rest` is anything else that has been met already, and `hidden` says whether something small is out of sight.
 * `slack` is how wide of something small a tap may land for each metre that it is away: across a room it is too small to be hit by a finger.
 */
export function meantOf<G extends Grip, R>(r: Ray, grips: Iterable<G>, reach: number, wall: number, rest: Met<R>[], hidden: (g: G) => boolean, slack = 0): Met<G | R> | undefined {
  const list: Met<G | R>[] = [...rest]
  const small = new Set<Met<G | R>>()
  for (const g of grips) {
    const least = g.half && { x: Math.max(g.half.x, LEAST), y: Math.max(g.half.y, LEAST), z: Math.max(g.half.z, LEAST) }
    const mid = passes(r, g.at)
    const far = least ? intoBlock(r, g.at, least, g.turn) : intoBall(r, g.at, g.small ? Math.max(g.r, mid.far * slack) : g.r)
    if (far === undefined || far >= reach) continue
    const m: Met<G | R> = { it: g, at: along(r, far), far, on: mid.off < g.r / 2, off: mid.off / Math.max(0.2, mid.far) }
    if (g.half) {
      const own = intoBlock(r, g.at, g.half, g.turn)
      m.on = own !== undefined
      // one that stands behind a wall, however thin the wall, is behind it
      if (g.t === 'asset' && (own ?? mid.far) > wall + 0.03) continue
    }
    if (g.small) small.add(m)
    list.push(m)
  }
  list.sort((a, b) => a.far - b.far)
  while (list.length) {
    const best = list.find((x) => x.on) ?? list.reduce((m, x) => (x.off < m.off ? x : m))
    if (!small.has(best) || !hidden(best.it as G)) return best
    list.splice(list.indexOf(best), 1)
  }
  return undefined
}
