// Windows in the slopes of a roof, and dormers built out of them: what each one
// leaves open in the slope it is in, and the shape of what stands there.

import type { ID, Level, RoofWindow, Vec2 } from '../model/types'
import { bbox, pointInPoly, v } from './geom'
import { inRegions } from './regions'
import type { RoofFace } from './roof'

/** The plane a slope lies in: its height at a place on plan, and how it falls. */
export interface Plane {
  at: (q: Vec2) => number
  /** Down the slope on plan, and how much it drops in every metre. */
  down: Vec2
  t: number
}
const planes = new WeakMap<RoofFace, Plane | null>()
export function planeOf(f: RoofFace): Plane | null {
  let out = planes.get(f)
  if (out !== undefined) return out
  const [a, b] = f.pts
  // three of its corners that are not in a line
  const c = f.pts.slice(2).find((x) => Math.abs((b.x - a.x) * (x.y - a.y) - (b.y - a.y) * (x.x - a.x)) > 1e-6)
  if (!c) out = null
  else {
    const den = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    const gx = ((b.h - a.h) * (c.y - a.y) - (c.h - a.h) * (b.y - a.y)) / den
    const gy = ((c.h - a.h) * (b.x - a.x) - (b.h - a.h) * (c.x - a.x)) / den
    const t = Math.hypot(gx, gy)
    out = { at: (q) => a.h + gx * (q.x - a.x) + gy * (q.y - a.y), down: t > 1e-4 ? v(-gx / t, -gy / t) : v(0, 1), t }
  }
  planes.set(f, out)
  return out
}

export interface RoofHole {
  id: ID
  kind: RoofWindow['kind']
  /** The slope it is in, as its place in the list of them, and the storey that roof is on. */
  face: number
  over: ID
  plane: Plane
  across: Vec2
  /** What is left open in the slope, on plan. */
  foot: Vec2[]
  /** The middle of the front of a dormer (or of a window), and how wide it is. */
  at: Vec2
  width: number
  /** Heights above the site: the slope at the front of a dormer, the top of its walls, and its ridge. */
  h0: number
  eaves: number
  ridge: number
  /** How far back from the front the top of the walls, and the ridge, run into the slope. */
  back: number
  ridgeBack: number
}

/** The slope of a gabled dormer's own roof. */
const DORMER_PITCH = Math.tan((35 * Math.PI) / 180)
/** The least a dormer can stand up from the slope and be worth building. */
const LEAST = 0.3

const boxes = new WeakMap<RoofFace, ReturnType<typeof bbox>>()
/** Whether a place is anywhere near a slope. It is asked of every slope for every few centimetres of every wall in an attic, and most of them are nowhere near. */
function about(f: RoofFace, q: Vec2): boolean {
  let b = boxes.get(f)
  if (!b) boxes.set(f, (b = bbox(f.pts)))
  return q.x > b.minX - 1e-6 && q.x < b.maxX + 1e-6 && q.y > b.minY - 1e-6 && q.y < b.maxY + 1e-6
}

interface Over {
  face: number
  plane: Plane
  h: number
}
/** How far to either side to look from the very line where two slopes meet. */
const HAIR = 1e-4
/** The slope over a place, the highest where there is more than one: an overhang only where no roof has its own walls under there. */
export function slopeOver(faces: RoofFace[], over: ID, q: Vec2): Over | null {
  const on = slopeAt(faces, over, q)
  if (on || !faces.some((f) => f.kind === 'slope' && f.levelId === over && about(f, q))) return on
  // right under a ridge or a hip, which is where a light goes, it may be a hair outside the slopes on both sides of it, and there is a roof there for all that
  for (const [x, y] of [[HAIR, 0], [0, HAIR]]) {
    const [one, other] = [slopeAt(faces, over, v(q.x - x, q.y - y)), slopeAt(faces, over, v(q.x + x, q.y + y))]
    if (one && other) return one
  }
  return null
}
function slopeAt(faces: RoofFace[], over: ID, q: Vec2): Over | null {
  let best: (Over & { own: boolean }) | null = null
  for (let face = 0; face < faces.length; face++) {
    const f = faces[face]
    if (f.kind !== 'slope' || f.levelId !== over || !about(f, q) || !pointInPoly(q, f.pts) || (f.cover && !inRegions(q, f.cover))) continue
    const plane = planeOf(f)
    if (!plane) continue
    const h = plane.at(q)
    const { x0, y0, x1, y1 } = f.within
    const own = q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1
    if (!best || (own === best.own ? h > best.h : own)) best = { face, plane, h, own }
  }
  return best
}

/** How a window or a dormer is built in the roof as it stands, or null where there is no slope for it. */
export function roofHole(faces: RoofFace[], l: Level, over: ID, w: RoofWindow): RoofHole | null {
  const at = v(w.x, w.y)
  const on = slopeOver(faces, over, at)
  if (!on || on.plane.t < 0.05) return null
  const { plane } = on
  const { down } = plane
  const across = v(-down.y, down.x)
  const half = Math.max(0.1, w.width / 2)
  const put = (u: number, s: number) => v(at.x + across.x * u - down.x * s, at.y + across.y * u - down.y * s)
  const h0 = plane.at(at)
  const base = { id: w.id, kind: w.kind, face: on.face, over, plane, across, at, width: half * 2 }
  if (w.kind === 'window') {
    const s = Math.max(0.1, w.height / 2) / Math.hypot(1, plane.t)
    return { ...base, foot: [put(-half, -s), put(half, -s), put(half, s), put(-half, s)], h0, eaves: h0, ridge: h0, back: s, ridgeBack: s }
  }
  // it cannot stand higher than the slope it runs back into
  let top = h0
  for (let s = 0.05; s < 30; s += 0.05) {
    const q = put(0, s)
    if (!pointInPoly(q, faces[on.face].pts)) break
    top = plane.at(q)
  }
  const eaves = Math.min(l.elevation + w.height, top - 0.04)
  if (eaves - h0 < LEAST) return null
  const ridge = w.roof === 'gable' ? Math.min(eaves + half * DORMER_PITCH, top - 0.02) : eaves
  const back = (eaves - h0) / plane.t
  const ridgeBack = (ridge - h0) / plane.t
  const foot = [put(-half, 0), put(half, 0), put(half, back), ...(ridge > eaves + 0.01 ? [put(0, ridgeBack)] : []), put(-half, back)]
  return { ...base, foot, h0, eaves, ridge, back, ridgeBack }
}

/** The height of a dormer's ceiling at a place under it, or undefined where it is not over it. */
export function dormerOver(h: RoofHole, q: Vec2): number | undefined {
  if (h.kind !== 'dormer' || !pointInPoly(q, h.foot)) return undefined
  const u = Math.abs((q.x - h.at.x) * h.across.x + (q.y - h.at.y) * h.across.y)
  return h.ridge - (Math.min(1, u / (h.width / 2)) * (h.ridge - h.eaves))
}

/** What a new one is, until it is changed. */
export function newRoofWindow(kind: RoofWindow['kind'], l: Level): Omit<RoofWindow, 'id' | 'x' | 'y'> {
  if (kind === 'window') return { kind, width: 0.78, height: 1.18 }
  // a roof of its own only where there is the height for one under the ridge of the house
  const gable = l.height > 2.4
  return { kind, width: 1.6, height: Math.round(Math.max(0.6, Math.min(2.1, l.height - (gable ? 0.6 : 0.1))) * 100) / 100, roof: gable ? 'gable' : 'flat' }
}

/**
 * The nearest place to the one asked for where a window or a dormer sits wholly in its slope and
 * inside the walls, or null where there is no slope there at all.
 */
export function fitRoofWindow(faces: RoofFace[], l: Level, over: ID, w: RoofWindow, inside: (q: Vec2) => boolean): Vec2 | null {
  const from = v(w.x, w.y)
  const on = slopeOver(faces, over, from)
  if (!on || on.plane.t < 0.05) return null
  const pts = faces[on.face].pts
  const { down } = on.plane
  const across = v(-down.y, down.x)
  const fits = (q: Vec2) => {
    const h = roofHole(faces, l, over, { ...w, x: q.x, y: q.y })
    if (!h || h.face !== on.face) return false
    const mid = v(h.foot.reduce((s, c) => s + c.x, 0) / h.foot.length, h.foot.reduce((s, c) => s + c.y, 0) / h.foot.length)
    return h.foot.every((c) => {
      const k = v(mid.x + (c.x - mid.x) * 1.04, mid.y + (c.y - mid.y) * 1.04)
      // all of it in the one slope, and none of it under another roof that runs into this one
      return pointInPoly(k, pts) && slopeOver(faces, over, k)?.face === on.face && inside(v(mid.x + (c.x - mid.x) * 0.98, mid.y + (c.y - mid.y) * 0.98))
    })
  }
  for (let r = 0; r < 5; r += 0.05) {
    if (r === 0) {
      if (fits(from)) return from
      continue
    }
    // up and down the slope first, then sideways, then both
    for (const [a, s] of [[0, r], [0, -r], [r, 0], [-r, 0], [r, r], [r, -r], [-r, r], [-r, -r]]) {
      const q = v(from.x + across.x * a - down.x * s, from.y + across.y * a - down.y * s)
      if (fits(q)) return q
    }
  }
  return null
}
