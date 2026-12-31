// The banister that climbs with a staircase, and the rail round the opening for it upstairs. Worked out from the drawing alone, like the
// opening is, and only wanted where the stairs are stood up in 3D.

import type { Building, Level, Stair, Vec2 } from '../model/types'
import { add, dist, dot, lerp, less, levelWalls, mul, norm, openingsOnWall, pointInPoly, polyArea, stairCount, stairLayout, stairRise, stairTo, sub, v, type Length, type StairLayout, type WallSeg } from './geom'
import { onFloor } from './regions'
import { wellOf, steppedOver } from './stairs'

/** The top of a banister over the noses of the steps, and over a landing. */
export const RAIL = 0.9
/** From one spindle to the next, near enough. */
const SPACED = 0.12
/** How far in from the side of the stairs a banister stands, and how far back from the opening the rail upstairs does: both run into the same post at the top. */
const IN = 0.035
/** A wall with less of a gap than this beside the stairs is a wall beside the stairs. */
const BESIDE = 0.25

/** A side of the stairs, a stretch at a time going up: along the end of a step, the edge of a landing, or the long way round a winder. */
interface Flank {
  a: Vec2
  b: Vec2
  /** Square to it, in towards the stairs. */
  n: Vec2
  /** The step it is the end of. */
  i: number
  /** How high the line over the noses of the steps is at each end of it, in steps. */
  from: number
  to: number
}

/** The two sides of a staircase, left and right going up. */
function flanksOf(lay: StairLayout): [Flank[], Flank[]] {
  const sides: [Flank[], Flank[]] = [[], []]
  const put = (side: 0 | 1, pts: Vec2[], i: number, from: number, to: number) => {
    const all = pts.slice(1).reduce((m, q, k) => m + dist(pts[k], q), 0)
    let gone = 0
    for (let k = 0; k + 1 < pts.length; k++) {
      const [a, b] = [pts[k], pts[k + 1]]
      const L = dist(a, b)
      if (L < 1e-4) continue
      const d = norm(sub(b, a))
      const at = (s: number) => from + ((to - from) * s) / all
      sides[side].push({ a, b, n: side === 0 ? v(-d.y, d.x) : v(d.y, -d.x), i, from: at(gone), to: at(gone + L) })
      gone += L
    }
  }
  let turn = -1
  let left = 0
  for (const t of lay.treads) {
    const p = t.poly
    if (t.kind === 'step') {
      put(0, [p[0], p[3]], t.i, t.i, t.i + 1)
      put(1, [p[1], p[2]], t.i, t.i, t.i + 1)
      continue
    }
    if (left === 0) left = Math.max(1, lay.turns[++turn].steps)
    left--
    // round the outside of the turn: there is only a corner on the inside of it
    const toLeft = lay.turns[turn].dir === 'left'
    if (t.kind === 'landing') put(toLeft ? 1 : 0, toLeft ? [p[1], p[2], p[3]] : [p[0], p[3], p[2]], t.i, t.i, t.i)
    else put(toLeft ? 1 : 0, p.slice(1), t.i, t.i, t.i + 1)
  }
  return sides
}

/**
 * Where a wall runs along beside a line, as lengths of it. `n` is square to the line, away from the wall. With `l`, the
 * storey the walls are on, an opening left in one of them that goes up past `y` is no wall.
 */
function walled(a: Vec2, b: Vec2, n: Vec2, walls: WallSeg[], l?: Level, y = 0): Length[] {
  const L = dist(a, b)
  const d = norm(sub(b, a))
  return walls.flatMap((w): Length[] => {
    const wd = norm(sub(w.b, w.a))
    if (Math.abs(wd.x * d.y - wd.y * d.x) > 0.26) return []
    const [p, q] = [sub(w.a, a), sub(w.b, a)]
    const [s0, s1] = [dot(p, d), dot(q, d)]
    const half = w.thickness / 2
    const on: Length = [Math.max(0, Math.min(s0, s1) - half), Math.min(L, Math.max(s0, s1) + half)]
    if (on[1] - on[0] < 0.01) return []
    const [o0, o1] = [-dot(p, n), -dot(q, n)]
    const off = Math.abs(s1 - s0) < 1e-6 ? o0 : o0 + ((o1 - o0) * ((on[0] + on[1]) / 2 - s0)) / (s1 - s0)
    if (off < -half - 0.1 || off > half + BESIDE) return []
    if (!l) return [on]
    return less(
      on,
      openingsOnWall(l, w).flatMap(({ o }): Length[] => {
        if (o.kind !== 'gap' || o.sill > y + 0.3 || o.sill + o.height < y + 0.6) return []
        const s = dot(sub(o, a), d)
        return [[s - o.width / 2, s + o.width / 2]]
      }),
    )
  })
}

/** A handrail from one place to another, and how high the top of it is at each end. */
export interface Rail {
  a: Vec2
  b: Vec2
  ya: number
  yb: number
}
/** A spindle or a post, from its foot to its top. `angle` is the way the rail over it runs. */
export interface Upright {
  at: Vec2
  angle: number
  foot: number
  top: number
}
/** Heights are over the floor of the storey it is measured from: the one the stairs are on for a banister, the one they come up to for the rail there. */
export interface Banister {
  rails: Rail[]
  spindles: Upright[]
  posts: Upright[]
}

const along = (a: Vec2, d: Vec2, n: Vec2, s: number, off: number): Vec2 => v(a.x + d.x * s + n.x * off, a.y + d.y * s + n.y * off)
const spaced = ([s0, s1]: Length): number[] => {
  const n = Math.max(1, Math.min(40, Math.round((s1 - s0) / SPACED)))
  return Array.from({ length: n }, (_, j) => s0 + ((j + 0.5) / n) * (s1 - s0))
}

/** The banister of a staircase: up each side of it, with the steps, wherever that has no wall beside it. */
export function banisterOf(b: Building, l: Level, st: Stair): Banister {
  const out: Banister = { rails: [], spindles: [], posts: [] }
  if (st.noBanister) return out
  const rise = stairRise(b, l, st)
  const lay = stairLayout(st, stairCount(st, rise))
  const each = rise / lay.n
  const up = stairTo(b, l, st)
  const well = up && wellOf(b, l, st)
  const [here, over] = [levelWalls(l), up ? levelWalls(up) : []]

  interface Bit {
    f: Flank
    k: number
    d: Vec2
    s: Length
    /** Whether it is all of the stretch, as far as each end. */
    ends: [boolean, boolean]
    /** The rail along it, if there is any: as far as it goes before it is up against the ceiling. */
    rail?: Rail
    cut: boolean
  }
  for (const side of flanksOf(lay)) {
    const runs: Bit[][] = []
    side.forEach((f, k) => {
      const L = dist(f.a, f.b)
      const d = norm(sub(f.b, f.a))
      const foot = f.i * each
      const top = (s: number) => (f.from + ((f.to - f.from) * s) / L) * each + RAIL
      // with the floor above over it, or a wall up there beside it, it goes up as far as the ceiling and no further
      const open = !!well && pointInPoly(add(lerp(f.a, f.b, 0.5), mul(f.n, 0.1)), well) && !walled(f.a, f.b, f.n, over).length
      const lid = open ? Infinity : l.height - 0.02
      for (const s of less([0, L], walled(f.a, f.b, f.n, here, l, foot))) {
        if (foot > lid - 0.1) continue
        const [y0, y1] = [top(s[0]), top(s[1])]
        const to = y1 <= lid ? s[1] : y1 > y0 && y0 < lid ? s[0] + ((s[1] - s[0]) * (lid - y0)) / (y1 - y0) : s[0]
        const bit: Bit = {
          f,
          k,
          d,
          s,
          ends: [s[0] === 0, s[1] === L],
          cut: to < s[1],
          ...(to - s[0] > 0.01 ? { rail: { a: along(f.a, d, f.n, s[0], IN), b: along(f.a, d, f.n, to, IN), ya: y0, yb: top(to) } } : {}),
        }
        const angle = Math.atan2(d.y, d.x)
        for (const x of spaced(s)) out.spindles.push({ at: along(f.a, d, f.n, x, IN), angle, foot, top: Math.min(top(x) - 0.04, lid) })
        const run = runs[runs.length - 1]
        const last = run?.[run.length - 1]
        if (last && last.k === k - 1 && last.ends[1] && bit.ends[0]) run.push(bit)
        else runs.push([bit])
      }
    })
    /** Whether a side goes round a corner at the start of a stretch of it, or up in one go: the foot of the stairs, a turn, or the top of them. */
    const turns = (k: number) => {
      const [p, q] = [side[k - 1], side[k]]
      return !p || !q || Math.abs(dot(p.n, q.n)) < 0.99 || Math.abs(p.to - q.from) > 1e-6
    }
    const post = (at: Vec2, d: Vec2, top: number, foot: number) => out.posts.push({ at, angle: Math.atan2(d.y, d.x), foot: Math.max(0, foot), top: top + 0.06 })
    for (const run of runs) {
      let rail: Rail | undefined
      run.forEach((x, j) => {
        const last = run[j - 1]
        if (x.rail) {
          const start = x.rail.ya
          // down to the ground at the foot of the stairs and at every turn; on the step where a wall gives way to it
          if (!last || turns(x.k)) post(along(x.f.a, x.d, x.f.n, x.s[0], 0), x.d, Math.max(start, last?.rail && !last.cut ? last.rail.yb : 0), x.ends[0] && turns(x.k) ? 0 : x.f.i * each - 0.1)
          const slope = (r: Rail) => (r.yb - r.ya) / Math.max(1e-6, dist(r.a, r.b))
          if (rail && last && !last.cut && !turns(x.k) && Math.abs(slope(rail) - slope(x.rail)) < 1e-3) [rail.b, rail.yb] = [x.rail.b, x.rail.yb]
          else out.rails.push((rail = { ...x.rail }))
        }
        if (j === run.length - 1 && x.rail && !x.cut) post(along(x.f.a, x.d, x.f.n, x.s[1], 0), x.d, x.rail.yb, x.ends[1] && turns(x.k + 1) && side[x.k + 1] ? 0 : x.f.i * each - 0.15)
      })
    }
  }
  return out
}

/** The rail upstairs round the opening: along each side of it that has floor to walk off and no wall, but not across where the stairs arrive. */
export function guardOf(b: Building, l: Level, st: Stair): Banister {
  const out: Banister = { rails: [], spindles: [], posts: [] }
  const up = stairTo(b, l, st)
  const well = up && !st.noGuard ? wellOf(b, l, st) : undefined
  if (!up || !well) return out
  const lay = stairLayout(st, stairCount(st, stairRise(b, l, st)))
  const walls = levelWalls(up)
  const turn = polyArea(well) > 0 ? 1 : -1
  well.forEach((a, i) => {
    const c = well[(i + 1) % well.length]
    const L = dist(a, c)
    if (L < 0.05) return
    const d = norm(sub(c, a))
    // square to it, in over the opening
    const n = v(-d.y * turn, d.x * turn)
    const parts = Math.ceil(L / 0.15)
    const bare = Array.from({ length: parts }, (_, k): Length => [(L * k) / parts, (L * (k + 1)) / parts]).filter(([s0, s1]) => !onFloor(up, along(a, d, n, (s0 + s1) / 2, -0.12), 0.02))
    const over = steppedOver(lay, st.width, a, c)
    for (const s of less([0, L], [...walled(a, c, n, walls), ...bare, ...(over ? [over] : [])])) {
      if (s[1] - s[0] < 0.12) continue
      const angle = Math.atan2(d.y, d.x)
      out.rails.push({ a: along(a, d, n, s[0], -IN), b: along(a, d, n, s[1], -IN), ya: RAIL, yb: RAIL })
      for (const x of spaced(s)) out.spindles.push({ at: along(a, d, n, x, -IN), angle, foot: 0, top: RAIL - 0.04 })
      for (const x of s) {
        const at = along(a, d, n, x, 0)
        if (!out.posts.some((q) => dist(q.at, at) < 0.06)) out.posts.push({ at, angle, foot: 0, top: RAIL + 0.06 })
      }
    }
  })
  return out
}
