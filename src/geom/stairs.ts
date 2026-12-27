// What goes with a staircase: the opening for it in the floor above, the banister that climbs with it, and the rail round
// the opening upstairs. Worked out from the drawing alone, so that the plan, the 3D view, anybody walking about and the
// cables in the floor all go by the same.

import type { Building, Level, Stair, Vec2 } from '../model/types'
import {
  add,
  bbox,
  dist,
  dot,
  insetPoly,
  lerp,
  less,
  levelWalls,
  mul,
  norm,
  openingsOnWall,
  pointInPoly,
  polyArea,
  soundOutline,
  stairCount,
  stairLayout,
  stairRise,
  stairTo,
  sub,
  v,
  type Length,
  type StairLayout,
  type StairTread,
  type WallSeg,
} from './geom'
import { merge, onFloor, overlap, straightened } from './regions'

// ───────────────────────── The opening in the floor above ─────────────────────────

/** With less than this over a step, the floor above is cut away from there on. */
const STAND = 1.9
/** A turn at the foot of the stairs is left under the floor above with rather less than that: the room up there nearly always carries on over it. */
const STOOP = 1.5

/** A part of a climb that is all under the opening or all clear of it: one step, or a turn with every step there is in it. */
export interface Stage {
  /** The first step of it and the last, counting from 1 at the bottom. */
  first: number
  last: number
  turn: boolean
  treads: StairTread[]
}

export function stagesOf(lay: StairLayout): Stage[] {
  const out: Stage[] = []
  let at = 0
  lay.runs.forEach((steps, k) => {
    for (let j = 0; j < steps; j++) {
      const t = lay.treads[at++]
      out.push({ first: t.i, last: t.i, turn: false, treads: [t] })
    }
    const turn = lay.turns[k]
    if (!turn) return
    const treads = lay.treads.slice(at, at + Math.max(1, turn.steps))
    at += treads.length
    const before = out[out.length - 1]
    // the second half of a half landing is the same landing
    if (turn.steps === 0 && steps === 0 && before?.turn) before.treads.push(...treads)
    else out.push({ first: treads[0].i, last: treads[treads.length - 1].i, turn: true, treads })
  })
  return out
}

/** Which stage of a climb the opening starts over when nobody has said: the first without the headroom. `under` is how high the ceiling is, and `each` how high a step. */
function usualStart(stages: Stage[], each: number, under: number): number {
  const over = (s: Stage) => under - s.last * each
  const turn = stages.findLastIndex((s) => s.turn && over(s) >= STOOP)
  const first = stages.findIndex((s, k) => k > turn && over(s) < STAND)
  return first < 0 ? stages.length - 1 : first
}

/** The stages of a staircase, and which of them the opening starts over: undefined where it has a shape of its own, or there is none. */
export function cutOf(b: Building, l: Level, st: Stair): { stages: Stage[]; start?: number; usual: number } {
  const rise = stairRise(b, l, st)
  const lay = stairLayout(st, stairCount(st, rise))
  const stages = stagesOf(lay)
  // where the floor above is no higher than the ceiling down here, that is what heads are knocked on
  const usual = usualStart(stages, rise / lay.n, Math.min(l.height, rise - 0.1))
  const cut = st.cut
  if (cut === 'none' || (typeof cut === 'object' && 'shape' in cut)) return { stages, usual }
  if (cut === 'all') return { stages, usual, start: 0 }
  if (!cut) return { stages, usual, start: usual }
  const at = stages.findIndex((s) => s.first >= cut.from)
  return { stages, usual, start: at < 0 ? stages.length - 1 : at }
}

/** A place set out from where the stairs arrive, on the plan; and one on the plan, from there. */
const fromHead = (lay: StairLayout, q: Vec2): Vec2 => add(lay.head, add(mul(lay.headDir, q.x), mul(v(-lay.headDir.y, lay.headDir.x), q.y)))
const toHead = (lay: StairLayout, q: Vec2): Vec2 => {
  const d = sub(q, lay.head)
  return v(dot(d, lay.headDir), dot(d, v(-lay.headDir.y, lay.headDir.x)))
}

const wells = new WeakMap<Stair, Map<string, Vec2[] | undefined>>()

/** The outline on plan of the opening a staircase has in the floor above; nothing where that carries on over all of it. */
export function wellOf(b: Building, l: Level, st: Stair): Vec2[] | undefined {
  const rise = stairRise(b, l, st)
  const key = `${rise}|${l.height}`
  const kept = Object.isFrozen(st) ? (wells.get(st) ?? wells.set(st, new Map()).get(st)!) : undefined
  if (kept?.has(key)) return kept.get(key)
  const lay = stairLayout(st, stairCount(st, rise))
  const make = (): Vec2[] | undefined => {
    if (typeof st.cut === 'object' && 'shape' in st.cut) return st.cut.shape.length > 2 ? st.cut.shape.map((q) => fromHead(lay, q)) : undefined
    const { stages, start } = cutOf(b, l, st)
    if (start === undefined) return undefined
    if (start === 0) return lay.outline
    // a flight that comes round over its own start leaves no island of floor in the middle
    const all = merge(stages.slice(start).flatMap((s) => s.treads.map((t) => t.poly))).map((reg) => reg[0])
    return all.length ? straightened(all.reduce((m, p) => (Math.abs(polyArea(p)) > Math.abs(polyArea(m)) ? p : m))) : lay.outline
  }
  const out = make()
  kept?.set(key, out)
  return out
}

/** The openings the stairs on a storey have in whatever is above them, each cut a touch small so that the floor meets the top step. */
export function stairWells(b: Building, l: Level, shrink = 0.02): Vec2[][] {
  return (l.stairs ?? []).flatMap((st) => {
    const w = wellOf(b, l, st)
    return w ? [insetPoly(w, shrink)] : []
  })
}

const seen = new WeakMap<StairLayout, { well: Vec2[]; steps: Vec2[][] }>()
/** The steps that can be seen down through the opening, or as much of each as can. */
export function stepsIn(lay: StairLayout, well: Vec2[]): Vec2[][] {
  let s = seen.get(lay)
  if (s?.well !== well) seen.set(lay, (s = { well, steps: lay.treads.flatMap((t) => overlap([[t.poly]], [[well]]).map((reg) => reg[0])) }))
  return s.steps
}

/** The way down from the top step, as far as it can be seen through the opening. */
export function wayDown(lay: StairLayout, well: Vec2[]): Vec2[] {
  const path = [...lay.path].reverse()
  const out = [path[0]]
  let gone = 0
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const n = Math.max(1, Math.ceil(dist(a, b) / 0.05))
    for (let j = 1; j <= n; j++) {
      const q = lerp(a, b, j / n)
      gone += dist(a, b) / n
      if (gone > 0.1 && !pointInPoly(q, well)) return [...out, lerp(a, b, (j - 1) / n)]
    }
    out.push(b)
  }
  return out
}

/** The stretch of a side of the opening that is stepped over on the way off the stairs. */
export function steppedOver(lay: StairLayout, width: number, a: Vec2, b: Vec2): Length | undefined {
  const d = norm(sub(b, a))
  // square to the way they are going, and at the top step
  if (Math.abs(dot(d, lay.headDir)) > 0.1 || Math.abs(dot(sub(a, lay.head), lay.headDir)) > 0.1) return undefined
  const s = dot(sub(lay.head, a), d)
  const on: Length = [Math.max(0, s - width / 2), Math.min(dist(a, b), s + width / 2)]
  return on[1] - on[0] > 0.05 ? on : undefined
}

/** The opening with one of its sides taken out by so much (or in, for less than nothing), as a shape of its own for the stairs to keep. Nothing where that would leave no opening. */
export function pulledCut(b: Building, l: Level, st: Stair, well: Vec2[], side: number, by: number): { shape: Vec2[] } | undefined {
  const [p, q] = [well[side], well[(side + 1) % well.length]]
  const d = norm(sub(q, p))
  const out = mul(polyArea(well) > 0 ? v(d.y, -d.x) : v(-d.y, d.x), by)
  const made = well.map((x, i) => (i === side || i === (side + 1) % well.length ? add(x, out) : x))
  if (!soundOutline(made, well)) return undefined
  const lay = stairLayout(st, stairCount(st, stairRise(b, l, st)))
  return { shape: made.map((x) => toHead(lay, x)).map((x) => v(Math.round(x.x * 1000) / 1000, Math.round(x.y * 1000) / 1000)) }
}

/** The same opening for stairs that turn the other way. */
export const cutMirrored = (cut: Stair['cut']): Stair['cut'] => (typeof cut === 'object' && 'shape' in cut ? { shape: cut.shape.map((q) => v(q.x, -q.y)).reverse() } : cut)

/** How long the opening is, along the way the stairs are going at the top, and how wide. */
export function cutSize(b: Building, l: Level, st: Stair): { long: number; wide: number } | undefined {
  const w = wellOf(b, l, st)
  if (!w) return undefined
  const lay = stairLayout(st, stairCount(st, stairRise(b, l, st)))
  const bb = bbox(w.map((q) => toHead(lay, q)))
  return { long: bb.maxX - bb.minX, wide: bb.maxY - bb.minY }
}

// ───────────────────────── Banisters ─────────────────────────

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
