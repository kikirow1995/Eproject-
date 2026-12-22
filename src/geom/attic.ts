// The space under a pitched roof. It is a storey of the building like any
// other — rooms, walls, stairs up to it, electrics — but its floor and its
// headroom are the roof's to say: it lies on the ceiling joists of the top
// storey and runs up to the underside of the slopes.

import type { Building, Level, Vec2 } from '../model/types'
import { dist, pointInPoly, sideAttic, v } from './geom'
import { inRegions, levelFootprint, merge, subtract, type Region } from './regions'
import { ROOF_THICK, roofForm, roofLevel, type RoofForm, type RoofPart, type RoofPt } from './roof'
import { dormerOver, planeOf } from './roofwindows'

/** Depth of the joists between the top ceiling and the attic floor. */
export const ATTIC_FLOOR = 0.2
/** Less room than this under the ridge is a void, not an attic, unless one is asked for. */
export const ATTIC_HEAD = 1.2
/** The least that can be made an attic at all. */
export const ATTIC_LEAST = 0.4

/** The attic under a building's main roof. */
export const atticOf = (b: Building): Level | undefined => b.levels.find((l) => l.attic && !sideAttic(l))
/** Every attic of a building, those over its lower roofs included. */
export const atticsOf = (b: Building): Level[] => b.levels.filter((l) => l.attic)
/** The storey whose roof an attic is under. */
export const atticUnder = (form: RoofForm, l: Level): string => l.attic?.over ?? form.levelId
/** What to say after the number of storeys. */
export const andAttics = (b: Building): string => {
  const n = atticsOf(b).length
  return n ? (n > 1 ? ` and ${n} attics` : ' and an attic') : ''
}
/** The storeys of a building proper, leaving out the attic. */
export const storeys = (b: Building): Level[] => b.levels.filter((l) => !l.attic)

/** Height above the site of the underside of the roof of a storey over a place, or undefined where there is none over it. */
export function roofAt(form: RoofForm, q: Vec2, over = form.levelId): number | undefined {
  let best: number | undefined
  for (const f of form.faces) {
    if (f.kind !== 'slope' || f.levelId !== over || !pointInPoly(q, f.pts)) continue
    const h = planeOf(f)?.at(q)
    if (h !== undefined && (best === undefined || h > best)) best = h
  }
  for (const f of form.flats) if (f.levelId === over && (best === undefined || f.h > best) && inRegions(q, [f.region])) best = f.h
  for (const d of form.holes) {
    if (d.over !== over) continue
    const h = dormerOver(d, q)
    if (h !== undefined && (best === undefined || h > best)) best = h
  }
  return best
}

/** Headroom at a place on a storey: to the ceiling, or in an attic to the slope of the roof there. */
export function headAt(b: Building, l: Level, q: Vec2): number {
  return l.attic ? headUnder(roofForm(b), l, q) : l.height
}

/** Headroom in an attic under a roof already worked out: for asking about many places at once. */
export function headUnder(form: RoofForm | null, l: Level, q: Vec2): number {
  if (!form) return l.height
  const h = roofAt(form, q, atticUnder(form, l))
  return h === undefined ? 0 : Math.max(0, Math.min(l.height, h - l.elevation))
}

/** The way down the slope at a place in an attic, to where the roof meets the floor. */
export function toEaves(b: Building, l: Level, q: Vec2, head = 0.15): Vec2 {
  const e = 0.02
  const gx = headAt(b, l, v(q.x + e, q.y)) - headAt(b, l, v(q.x - e, q.y))
  const gy = headAt(b, l, v(q.x, q.y + e)) - headAt(b, l, v(q.x, q.y - e))
  const g = Math.hypot(gx, gy)
  // right under a ridge, or a flat: either way down is as good
  const d = g > 1e-4 ? v(-gx / g, -gy / g) : v(0, 1)
  const area = levelFootprint(l)
  let at = q
  for (let i = 1; i < 400; i++) {
    const n = v(q.x + d.x * i * 0.05, q.y + d.y * i * 0.05)
    if ((area.length && !inRegions(n, area)) || headAt(b, l, n) < head) break
    at = n
  }
  return at
}

/** Places along a straight line on plan where the slope overhead changes: a ridge, a valley, a hip. The two ends are included. */
export function slopeBreaks(a: Vec2, b: Vec2, height: (q: Vec2) => number, step = 0.05): Vec2[] {
  const L = dist(a, b)
  const n = Math.max(1, Math.ceil(L / step))
  const at = (i: number) => v(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)
  const h: number[] = []
  for (let i = 0; i <= n; i++) h.push(height(at(i)))
  const out = [a]
  let from = 0
  for (let i = 1; i < n; i++) {
    // still in line with where this stretch set off from?
    const want = h[from] + ((h[i + 1] - h[from]) * (i - from)) / (i + 1 - from)
    if (Math.abs(want - h[i]) < 0.004) continue
    out.push(at(i))
    from = i
  }
  out.push(b)
  return out
}

/** The parts of an attic floor that the roof has already come down through, along the eaves: there is no floor to see there. */
export function underTiles(b: Building, l: Level): Vec2[][] {
  const form = roofForm(b)
  if (!form || !l.attic) return []
  const y = l.elevation + 0.015
  const side = (pts: RoofPt[], low: boolean): Vec2[] => {
    const out: Vec2[] = []
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]
      const inP = p.h <= y === low
      if (inP) out.push(v(p.x, p.y))
      if (inP !== (q.h <= y === low)) {
        const t = (y - p.h) / (q.h - p.h)
        out.push(v(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t))
      }
    })
    return out
  }
  const over = atticUnder(form, l)
  const slopes = form.faces.filter((f) => f.kind === 'slope' && f.levelId === over)
  const low = merge(slopes.map((f) => side(f.pts, true)))
  const high = merge(slopes.map((f) => side(f.pts, false)))
  return subtract(low, high).map((reg) => reg[0])
}

/** A space under a roof that an attic could be made of. */
export interface RoofSpace {
  outlines: Vec2[][]
  elevation: number
  height: number
}

/** The outlines a roof has room under, on the middle of the walls it sits on; and how high it goes. */
export function roofSpace(b: Building): RoofSpace | null {
  const form = roofForm(b)
  const lv = roofLevel(b)
  if (!form || !lv) return null
  const parts = form.parts.filter((x) => x.levelId === lv.id && x.roof.kind !== 'flat')
  if (!parts.length) return null
  // a storey that has been added but not drawn yet is still underneath the attic
  const over = Math.max(lv.elevation + lv.height, ...storeys(b).map((l) => l.elevation + l.height))
  return spaceUnder(form, lv, parts, over)
}

/** The same over the parts of a lower storey that nothing else is built on, where the roof leaves at least so much headroom. */
export function sideSpace(b: Building, lv: Level, least: number): RoofSpace | null {
  const form = roofForm(b)
  if (!form || lv.attic || lv.id === form.levelId) return null
  const base = lv.elevation + lv.height
  const parts = form.parts.filter((x) => x.levelId === lv.id && x.lower && x.roof.kind !== 'flat' && !x.fixed && x.top - ROOF_THICK - base - ATTIC_FLOOR >= least)
  return parts.length ? spaceUnder(form, lv, parts, base) : null
}

function spaceUnder(form: RoofForm, lv: Level, parts: RoofPart[], base: number): RoofSpace {
  const print = levelFootprint(lv)
  const rects = parts.map((x) => [v(x.rect.x0, x.rect.y0), v(x.rect.x1, x.rect.y0), v(x.rect.x1, x.rect.y1), v(x.rect.x0, x.rect.y1)])
  // one roof over an awkward outline spans past it: the attic keeps to the walls
  const area: Region[] = merge(rects).flatMap((reg) => {
    const own = print.filter((q) => q[0].every((c) => c.x > Math.min(...reg[0].map((k) => k.x)) - 0.02 && c.x < Math.max(...reg[0].map((k) => k.x)) + 0.02 && c.y > Math.min(...reg[0].map((k) => k.y)) - 0.02 && c.y < Math.max(...reg[0].map((k) => k.y)) + 0.02))
    return own.length ? own : [reg]
  })
  const mm = (x: number) => Math.round(x * 1000) / 1000
  const top = Math.max(...parts.map((x) => x.top)) - ROOF_THICK
  return { outlines: area.map((reg) => reg[0].map((q) => v(mm(q.x), mm(q.y)))), elevation: mm(base + ATTIC_FLOOR), height: mm(top - base - ATTIC_FLOOR) }
}

/** The stretches of a line outside a few shapes. */
function clearOf(a: Vec2, b: Vec2, shapes: Vec2[][]): [Vec2, Vec2][] {
  const L = dist(a, b)
  const n = Math.max(1, Math.ceil(L / 0.05))
  const at = (i: number) => v(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)
  const out: [Vec2, Vec2][] = []
  let from = -1
  for (let i = 0; i <= n; i++) {
    const free = !shapes.some((s) => pointInPoly(at(i), s))
    if (free && from < 0) from = i
    if (from >= 0 && (!free || i === n)) {
      if (i - from > 1) out.push([at(from), at(free ? i : i - 1)])
      from = -1
    }
  }
  return out
}

/** The ridges, hips and valleys of a roof, and where the headroom is a given height: for drawing an attic on plan. */
export function atticLines(b: Building, l: Level, head: number): { ridges: [Vec2, Vec2][]; head: [Vec2, Vec2][] } {
  const form = roofForm(b)
  const ridges: [Vec2, Vec2][] = []
  const line: [Vec2, Vec2][] = []
  if (!form) return { ridges, head: line }
  const over = atticUnder(form, l)
  const slopes = form.faces.filter((f) => f.kind === 'slope' && f.levelId === over)
  const seen: { a: Vec2; b: Vec2 }[] = []
  for (const f of slopes) {
    const cut: Vec2[] = []
    f.pts.forEach((p, i) => {
      const q = f.pts[(i + 1) % f.pts.length]
      // an edge two slopes share
      if (seen.some((s) => dist(s.a, q) < 0.02 && dist(s.b, p) < 0.02) || seen.some((s) => dist(s.a, p) < 0.02 && dist(s.b, q) < 0.02)) {
        if (Math.max(p.h, q.h) > l.elevation) ridges.push([v(p.x, p.y), v(q.x, q.y)])
      } else seen.push({ a: p, b: q })
      const y = l.elevation + head
      if (p.h > y !== q.h > y) {
        const t = (y - p.h) / (q.h - p.h)
        cut.push(v(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t))
      }
    })
    if (cut.length === 2) line.push(...clearOf(cut[0], cut[1], form.holes.filter((x) => x.over === over && x.kind === 'dormer' && x.eaves > l.elevation + head - 0.01).map((x) => x.foot)))
  }
  return { ridges, head: line }
}
