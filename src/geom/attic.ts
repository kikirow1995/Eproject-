// The space under a pitched roof. It is a storey of the building like any
// other — rooms, walls, stairs up to it, electrics — but its floor and its
// headroom are the roof's to say: it lies on the ceiling joists of the top
// storey and runs up to the underside of the slopes.

import type { Building, Level, Vec2 } from '../model/types'
import { dist, pointInPoly, v } from './geom'
import { inRegions, levelFootprint, merge, subtract, type Region } from './regions'
import { roofForm, roofLevel, type RoofForm, type RoofPt } from './roof'

/** Depth of the joists between the top ceiling and the attic floor. */
export const ATTIC_FLOOR = 0.2
/** Less room than this under the ridge is a void, not an attic, unless one is asked for. */
export const ATTIC_HEAD = 1.2
/** The least that can be made an attic at all. */
export const ATTIC_LEAST = 0.4

export const atticOf = (b: Building): Level | undefined => b.levels.find((l) => l.attic)
/** The storeys of a building proper, leaving out the attic. */
export const storeys = (b: Building): Level[] => b.levels.filter((l) => !l.attic)

/** Height above the site of the underside of the roof over a place, or undefined where there is none over it. */
export function roofAt(form: RoofForm, q: Vec2): number | undefined {
  let best: number | undefined
  for (const f of form.faces) {
    if (f.kind !== 'slope' || !pointInPoly(q, f.pts)) continue
    // the plane through three of its corners that are not in a line
    const [a, b] = f.pts
    const c = f.pts.slice(2).find((x) => Math.abs((b.x - a.x) * (x.y - a.y) - (b.y - a.y) * (x.x - a.x)) > 1e-6)
    if (!c) continue
    const den = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    const s = ((q.x - a.x) * (c.y - a.y) - (q.y - a.y) * (c.x - a.x)) / den
    const t = ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / den
    const h = a.h + (b.h - a.h) * s + (c.h - a.h) * t
    if (best === undefined || h > best) best = h
  }
  for (const f of form.flats) if ((best === undefined || f.h > best) && inRegions(q, [f.region])) best = f.h
  return best
}

/** Headroom at a place on a storey: to the ceiling, or in an attic to the slope of the roof there. */
export function headAt(b: Building, l: Level, q: Vec2): number {
  return l.attic ? headUnder(roofForm(b), l, q) : l.height
}

/** Headroom in an attic under a roof already worked out: for asking about many places at once. */
export function headUnder(form: RoofForm | null, l: Level, q: Vec2): number {
  if (!form) return l.height
  const h = roofAt(form, q)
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
  const slopes = form.faces.filter((f) => f.kind === 'slope')
  const low = merge(slopes.map((f) => side(f.pts, true)))
  const high = merge(slopes.map((f) => side(f.pts, false)))
  return subtract(low, high).map((reg) => reg[0])
}

/** The outlines a roof has room under, on the middle of the walls it sits on; and how high it goes. */
export function roofSpace(b: Building): { outlines: Vec2[][]; elevation: number; height: number } | null {
  const form = roofForm(b)
  const lv = roofLevel(b)
  if (!form || !lv) return null
  const parts = form.parts.filter((x) => x.levelId === lv.id && x.roof.kind !== 'flat')
  if (!parts.length) return null
  const print = levelFootprint(lv)
  const rects = parts.map((x) => [v(x.rect.x0, x.rect.y0), v(x.rect.x1, x.rect.y0), v(x.rect.x1, x.rect.y1), v(x.rect.x0, x.rect.y1)])
  // one roof over an awkward outline spans past it: the attic keeps to the walls
  const area: Region[] = merge(rects).flatMap((reg) => {
    const own = print.filter((q) => q[0].every((c) => c.x > Math.min(...reg[0].map((k) => k.x)) - 0.02 && c.x < Math.max(...reg[0].map((k) => k.x)) + 0.02 && c.y > Math.min(...reg[0].map((k) => k.y)) - 0.02 && c.y < Math.max(...reg[0].map((k) => k.y)) + 0.02))
    return own.length ? own : [reg]
  })
  const outlines = area.map((reg) => reg[0].map((q) => v(Math.round(q.x * 1000) / 1000, Math.round(q.y * 1000) / 1000)))
  const base = lv.elevation + lv.height
  // a storey that has been added but not drawn yet is still underneath the attic
  const over = Math.max(base, ...storeys(b).map((l) => l.elevation + l.height))
  const elevation = Math.round((over + ATTIC_FLOOR) * 1000) / 1000
  const top = Math.max(...parts.flatMap(() => form.faces.filter((f) => f.kind === 'slope').flatMap((f) => f.pts.map((q) => q.h))))
  return { outlines, elevation, height: Math.round((top - over - ATTIC_FLOOR) * 1000) / 1000 }
}

/** The ridges, hips and valleys of a roof, and where the headroom is a given height: for drawing an attic on plan. */
export function atticLines(b: Building, l: Level, head: number): { ridges: [Vec2, Vec2][]; head: [Vec2, Vec2][] } {
  const form = roofForm(b)
  const ridges: [Vec2, Vec2][] = []
  const line: [Vec2, Vec2][] = []
  if (!form) return { ridges, head: line }
  const slopes = form.faces.filter((f) => f.kind === 'slope')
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
    if (cut.length === 2 && dist(cut[0], cut[1]) > 0.05) line.push([cut[0], cut[1]])
  }
  return { ridges, head: line }
}
