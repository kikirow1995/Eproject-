// The walls of a room as they are seen from inside it: where the plaster is, what is cut out of it, and how a door stands
// open. Skirting, shadows and door frames all go by these. Worked out from the drawing alone, so that it can be tested.

import { closestOnSeg, dist, dot, norm, openingsOnWall, polyArea, sub, v, type Length, type WallSeg } from '../geom/geom'
import { hungOn } from '../geom/doors'
import type { Level, Opening, Vec2 } from '../model/types'

/** A stretch of wall seen from inside a room: from one end to the other along the plaster, and the way it looks, into the room. */
export interface Face {
  a: Vec2
  b: Vec2
  n: Vec2
  wall: WallSeg
  /** What is at each end: another wall coming in, a corner that sticks out into the room, or the end of the wall. */
  ends: [End, End]
}
export type End = 'in' | 'out' | 'free'

/**
 * The faces of the walls round a room, in order round it. Where a side of it is open there is none. With `round`, the
 * outline is that of something standing in the room, and they are the faces that look out from it.
 */
export function facesOf(walls: WallSeg[], poly: Vec2[], round = false): Face[] {
  interface Run {
    at: Vec2
    d: Vec2
    n: Vec2
    s0: number
    s1: number
    L: number
    side: number
    wall: WallSeg
  }
  const turn = (Math.sign(polyArea(poly)) || 1) * (round ? -1 : 1)
  const runs: Run[] = []
  poly.forEach((at, side) => {
    const to = poly[(side + 1) % poly.length]
    const L = dist(at, to)
    if (L < 0.02) return
    const d = norm(sub(to, at))
    const n = turn > 0 ? v(-d.y, d.x) : v(d.y, -d.x)
    const mine: Run[] = []
    for (const wall of walls) {
      const [p, q] = [sub(wall.a, at), sub(wall.b, at)]
      if (Math.abs(dot(p, n)) > 0.02 || Math.abs(dot(q, n)) > 0.02) continue
      const [s0, s1] = [Math.max(0, Math.min(dot(p, d), dot(q, d))), Math.min(L, Math.max(dot(p, d), dot(q, d)))]
      if (s1 - s0 > 0.02) mine.push({ at, d, n, s0, s1, L, side, wall })
    }
    runs.push(...mine.sort((x, y) => x.s0 - y.s0))
  })
  const half = (r: Run) => r.wall.thickness / 2
  /** Where one run gives way to the next: how much further along each of them goes than where they are drawn to meet, and what is there. */
  const joint = (r: Run, q: Run): [number, number, End] | undefined => {
    if (r.side === q.side) return Math.abs(r.s1 - q.s0) < 0.02 ? [0, 0, 'in'] : undefined
    if (r.s1 < r.L - 0.02 || q.s0 > 0.02 || dist(v(r.at.x + r.d.x * r.L, r.at.y + r.d.y * r.L), q.at) > 0.02) return undefined
    const bend = r.d.x * q.d.y - r.d.y * q.d.x
    if (Math.abs(bend) < 0.02) return [0, 0, 'in']
    // the two lines of plaster cross at this place
    const [mx, my] = [q.n.x * half(q) - r.n.x * half(r), q.n.y * half(q) - r.n.y * half(r)]
    const far = (t: number) => Math.max(-1, Math.min(1, t))
    return [far((mx * q.d.y - my * q.d.x) / bend), far((mx * r.d.y - my * r.d.x) / bend), bend * turn > 0 ? 'in' : 'out']
  }
  return runs.flatMap((r, i) => {
    const before = runs.length > 1 ? joint(runs[(i + runs.length - 1) % runs.length], r) : undefined
    const after = runs.length > 1 ? joint(r, runs[(i + 1) % runs.length]) : undefined
    const s0 = r.s0 + (before ? before[1] : -half(r))
    const s1 = r.s1 + (after ? after[0] : half(r))
    if (s1 - s0 < 0.01) return []
    const on = (s: number) => v(r.at.x + r.d.x * s + r.n.x * half(r), r.at.y + r.d.y * s + r.n.y * half(r))
    return [{ a: on(s0), b: on(s1), n: r.n, wall: r.wall, ends: [before ? before[2] : 'free', after ? after[2] : 'free'] }]
  })
}

/** The openings in a face, as lengths along it. `reach` is how much wider than the opening each is to be taken for. */
export function gapsIn(l: Level, f: Face, which: (o: Opening) => boolean, reach = 0): Length[] {
  const d = norm(sub(f.b, f.a))
  return openingsOnWall(l, f.wall).flatMap(({ o }) => {
    if (!which(o)) return []
    const s = dot(sub(o, f.a), d)
    return [[s - o.width / 2 - reach, s + o.width / 2 + reach] as Length]
  })
}

/** The lengths along a wall where the roof is down too near the floor for there to be a wall to speak of. `head` is the height under it, at a distance along. */
export function tooLow(L: number, head: (at: number) => number): Length[] {
  const n = Math.max(2, Math.ceil(L / 0.15))
  const heads = Array.from({ length: n + 1 }, (_, i) => head((L * i) / n))
  return Array.from({ length: n }, (_, i) => [(L * i) / n, (L * (i + 1)) / n] as Length).filter((_, i) => Math.min(heads[i], heads[i + 1]) < 0.3)
}

/** Where a face runs along over a hole in the floor: the well the stairs come up through. */
export function overWell(f: Face, wells: Vec2[][]): Length[] {
  const L = dist(f.a, f.b)
  const d = norm(sub(f.b, f.a))
  const at = v(f.a.x + f.n.x * 0.04, f.a.y + f.n.y * 0.04)
  const out: Length[] = []
  for (const w of wells) {
    const cuts: number[] = []
    w.forEach((p, i) => {
      const q = w[(i + 1) % w.length]
      const [a, b] = [dot(sub(p, at), f.n), dot(sub(q, at), f.n)]
      if (a > 0 === b > 0) return
      const t = a / (a - b)
      cuts.push(dot(sub(v(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t), at), d))
    })
    cuts.sort((a, b) => a - b)
    for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] > 0 && cuts[i] < L) out.push([cuts[i], cuts[i + 1]])
  }
  return out
}

/** A door, or half of one, standing open: where it is hung, the way it points, and how long it is. */
export interface Leaf {
  hinge: Vec2
  dir: Vec2
  long: number
  /** The way along the wall that its frame is from it. */
  back: Vec2
}

/**
 * How a door stands open, just as it is drawn on the plan: hung on the side and swung the way it is shown there. A wide
 * one is a pair, half each. One without the room to stand right open is left part of the way. `open`: how much of that way
 * one that can be worked has gone, from 0 to 1.
 */
export function leavesOf(o: Opening, thick: number, walls: WallSeg[], open?: number): Leaf[] {
  const along = v(Math.cos(o.angle), Math.sin(o.angle))
  const side = o.swing === 'other' ? -1 : 1
  const out = v(-along.y * side, along.x * side)
  const all = hungOn(o)
  return all.map(({ end: s, long: whole }) => {
    // it is in its frame, and stops short of the one across from it, or of the other side of the frame where it can be shut
    const long = whole - (open === undefined || all.length > 1 ? 0.045 : 0.083)
    const edge = s * (o.width / 2 - 0.04)
    const hinge = v(o.x + along.x * edge + out.x * (thick / 2), o.y + along.y * edge + out.y * (thick / 2))
    const back = v(along.x * -s, along.y * -s)
    // how far it can go before the end of it meets a wall
    let free = long + 0.03
    for (const w of walls) {
      if (closestOnSeg(o, w.a, w.b).d < 0.06) continue
      const far = meets(hinge, out, w.a, w.b)
      if (far !== undefined && far > 0) free = Math.min(free, far - w.thickness / 2)
    }
    const most = Math.max(0.35, Math.min(1, (free - 0.03) / long))
    const lift = open === undefined ? most : Math.sin(Math.asin(most) * Math.max(0, Math.min(1, open || 0)))
    const flat = Math.sqrt(1 - lift * lift)
    return { hinge, dir: v(out.x * lift + back.x * flat, out.y * lift + back.y * flat), long, back }
  })
}

/** How far along a line from a place it is to where it crosses a wall. */
export function meets(p: Vec2, d: Vec2, a: Vec2, b: Vec2): number | undefined {
  const e = sub(b, a)
  const den = d.x * e.y - d.y * e.x
  if (Math.abs(den) < 1e-6) return undefined
  const w = sub(a, p)
  const t = (w.x * e.y - w.y * e.x) / den
  const u = (w.x * d.y - w.y * d.x) / den
  return u >= -0.001 && u <= 1.001 ? t : undefined
}
