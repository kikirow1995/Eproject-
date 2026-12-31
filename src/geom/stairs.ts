// What goes with a staircase: the opening for it in the floor above. Worked out from the drawing alone, so that the plan, the
// 3D view, anybody walking about and the cables in the floor all go by the same. The banister and the rail are in banisters.ts.

import type { Building, Level, Stair, Vec2 } from '../model/types'
import { add, bbox, dist, dot, insetPoly, lerp, mul, norm, pointInPoly, polyArea, soundOutline, stairCount, stairLayout, stairRise, sub, v, type Length, type StairLayout, type StairTread } from './geom'
import { merge, overlap, straightened } from './regions'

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
