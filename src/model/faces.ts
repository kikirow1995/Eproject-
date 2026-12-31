// Looking at one surface at a time.
//
// The plan looks down on a storey. A "face" is any other flat view of it: the
// ceiling (what is in the joist space over the storey), under the floor, or
// one wall of a room seen square-on from inside the room. A wall face has its
// own two measurements — how far along the wall from its left-hand end, and
// how high up from the floor — and everything on or in the wall is placed by
// those.

import { closestOnSeg, dist, dot, fromSite, mul, norm, pointInPoly, sub, v } from '../geom/geom'
import type { Route } from '../elec/routes'
import type { Building, ID, Level, Opening, Room, Vec2 } from './types'

export type Face = 'plan' | 'ceiling' | 'floor' | 'wall'

/** One side of a wall, seen from `a` on the left to `b` on the right. Plan coordinates of the building. */
export interface WallFace {
  a: Vec2
  b: Vec2
  /** The room it is a wall of, and which of that room's walls (see `roomSides`), so the view can follow the room if it is altered. */
  roomId?: ID
  side?: number
  /** Seen from outside the room: the other face of the same wall. */
  out?: boolean
}

export interface Frame {
  a: Vec2
  b: Vec2
  /** Along the wall, left to right. */
  d: Vec2
  /** Out of the wall, towards whoever is looking at it. */
  n: Vec2
  L: number
}

/** Plan y runs down the screen, so with `a` on the left the onlooker stands on this side. */
export function frame(w: { a: Vec2; b: Vec2 }): Frame {
  const d = norm(sub(w.b, w.a))
  return { a: w.a, b: w.b, d, n: v(-d.y, d.x), L: dist(w.a, w.b) }
}

/** A place in plan, as a distance along the wall and a distance out from it. */
export const toFace = (f: Frame, q: Vec2): { s: number; off: number } => {
  const r = sub(q, f.a)
  return { s: dot(r, f.d), off: dot(r, f.n) }
}
/** The place in plan a distance along the wall. */
export const fromFace = (f: Frame, s: number): Vec2 => v(f.a.x + f.d.x * s, f.a.y + f.d.y * s)
/** The way something mounted on this face looks: straight out of the wall. */
export const faceAngle = (f: Frame): number => Math.atan2(f.n.y, f.n.x)

/**
 * The walls of a room as someone standing in it sees them: each straight run
 * of its outline is one wall, however many corners of other rooms fall along
 * it, with the left-hand end first.
 */
export function roomSides(room: Room): { a: Vec2; b: Vec2 }[] {
  const pts = room.poly
  const n = pts.length
  if (n < 3) return []
  const dirAt = (i: number) => norm(sub(pts[(i + 1) % n], pts[i]))
  // start at a real corner, so that a run is not cut in two by where the outline happens to begin
  let start = 0
  for (let i = 0; i < n; i++) {
    const turn = Math.abs(dirAt((i + n - 1) % n).x * dirAt(i).y - dirAt((i + n - 1) % n).y * dirAt(i).x)
    if (turn > 0.02) {
      start = i
      break
    }
  }
  const runs: { a: Vec2; b: Vec2 }[] = []
  let a = pts[start]
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n
    const next = (i + 1) % n
    const turn = Math.abs(dirAt(i).x * dirAt(next).y - dirAt(i).y * dirAt(next).x)
    if (turn > 0.02 || k === n - 1) {
      const b = pts[next]
      if (dist(a, b) > 0.05) runs.push({ a, b })
      a = b
    }
  }
  // seen from inside: the room is on the onlooker's side of each wall
  return runs.map((r) => {
    const f = frame(r)
    const mid = v((r.a.x + r.b.x) / 2 + f.n.x * 0.05, (r.a.y + r.b.y) / 2 + f.n.y * 0.05)
    return pointInPoly(mid, pts) ? r : { a: r.b, b: r.a }
  })
}

const walled = (r: Room) => !r.open && r.source !== 'zone'

/** The wall being looked at as it is now: from its room if that is still there, otherwise as it was when chosen. */
export function faceOf(level: Level, w: WallFace | undefined): WallFace | undefined {
  if (!w) return undefined
  const room = w.roomId ? level.rooms.find((r) => r.id === w.roomId) : undefined
  if (room && w.side !== undefined) {
    const sides = roomSides(room)
    if (sides.length) {
      const i = ((w.side % sides.length) + sides.length) % sides.length
      return w.out ? { a: sides[i].b, b: sides[i].a, roomId: room.id, side: i, out: true } : { ...sides[i], roomId: room.id, side: i }
    }
  }
  return dist(w.a, w.b) > 0.05 ? { a: w.a, b: w.b } : undefined
}

/**
 * The wall nearest a place on the plan, seen from the side that place is on —
 * so tapping just inside a room's wall looks at that wall from inside the room.
 * `out` says which way the side wanted looks, where that is known: in a corner two walls are as near as each other.
 */
export function faceAt(level: Level, at: Vec2, max = 0.8, out?: Vec2): WallFace | undefined {
  const looks = (w: { a: Vec2; b: Vec2 }) => !out || dot(frame(w).n, out) > 0.7
  let best: { w: WallFace; d: number } | undefined
  const rooms = level.rooms.filter(walled)
  // the room the place is in comes first, so a party wall is seen from the side that was tapped
  const inside = rooms.filter((r) => pointInPoly(at, r.poly))
  for (const r of inside.length ? inside : rooms) {
    roomSides(r).forEach((sd, i) => {
      const c = closestOnSeg(at, sd.a, sd.b)
      if (c.d > max || (best && c.d >= best.d - 1e-6)) return
      // from in no room at all, it is the outside of the wall that is seen
      const w: WallFace = inside.length ? { ...sd, roomId: r.id, side: i } : { a: sd.b, b: sd.a, roomId: r.id, side: i, out: true }
      if (looks(w)) best = { w, d: c.d }
    })
  }
  if (best) return best.w
  // a wall that closes nothing in: seen from whichever side was tapped
  for (const w of level.walls ?? []) {
    const c = closestOnSeg(at, w.a, w.b)
    if (c.d > max || (best && c.d >= best.d)) continue
    const f = frame(w)
    const front = dot(sub(at, c.pt), f.n) >= 0
    const side = front ? { a: w.a, b: w.b } : { a: w.b, b: w.a }
    if (looks(side)) best = { w: side, d: c.d }
  }
  return best?.w
}

/** The same wall from its other side: the room next door, the outside of the building, or back in. */
export function faceBehind(level: Level, w: WallFace): WallFace | undefined {
  if (w.out && w.roomId !== undefined && w.side !== undefined) return faceOf(level, { ...w, out: false })
  const f = frame(w)
  if (w.roomId === undefined) return { a: w.b, b: w.a }
  const m = v((f.a.x + f.b.x) / 2 - f.n.x * 0.3, (f.a.y + f.b.y) / 2 - f.n.y * 0.3)
  const other = faceAt(level, m, 0.45)
  return other && (other.roomId !== w.roomId || other.side !== w.side || !!other.out !== !!w.out) ? other : undefined
}

/** The wall face something mounted on a wall is on: the wall under it, seen from the side it faces. */
export function faceFor(level: Level, it: { x: number; y: number; angle: number }): WallFace | undefined {
  const out = v(Math.cos(it.angle), Math.sin(it.angle))
  return faceAt(level, v(it.x + out.x * 0.12, it.y + out.y * 0.12), 0.45)
}

/** Whether something is on this face of the wall ('front'), on the other side of the same wall ('back'), or not on it at all. */
export function onFace(f: Frame, it: { x: number; y: number; angle: number }, tol = 0.13): 'front' | 'back' | null {
  const q = toFace(f, v(it.x, it.y))
  if (Math.abs(q.off) > tol || q.s < -0.02 || q.s > f.L + 0.02) return null
  const facing = Math.cos(it.angle) * f.n.x + Math.sin(it.angle) * f.n.y
  return facing >= -0.2 ? 'front' : 'back'
}

/** Doors, windows and gaps in the wall, by how far along it their middle is. */
export function faceOpenings(level: Level, f: Frame): { o: Opening; s: number }[] {
  const out: { o: Opening; s: number }[] = []
  for (const o of level.openings) {
    const q = toFace(f, v(o.x, o.y))
    if (Math.abs(q.off) <= 0.16 && q.s > 0 && q.s < f.L) out.push({ o, s: q.s })
  }
  return out.sort((x, y) => x.s - y.s)
}

/** A point of a cable's run as the wall sees it: along, and up from the storey's floor. */
export interface FacePt {
  s: number
  z: number
}

export interface FaceRun {
  pts: FacePt[]
  /** Where the run carries on out of the wall at each end: up into the ceiling, down under the floor, or out into the room. */
  from?: 'up' | 'down' | 'out'
  to?: 'up' | 'down' | 'out'
}

type OffPt = FacePt & { off: number }
/** A run with a corner put in wherever it goes through the roof: one that comes down from over that is in the wall below it, and is to be seen there. */
function underRoof(pts: OffPt[], head: (s: number) => number): OffPt[] {
  const over = (q: OffPt) => q.z > head(q.s)
  const between = (p: OffPt, q: OffPt, t: number): OffPt => ({ s: p.s + (q.s - p.s) * t, off: p.off + (q.off - p.off) * t, z: p.z + (q.z - p.z) * t })
  return pts.flatMap((q, i) => {
    const p = pts[i - 1]
    if (!p || over(p) === over(q)) return [q]
    // a roof is not straight from end to end, so the place is closed in on from both sides
    let [low, high] = over(p) ? [1, 0] : [0, 1]
    for (let n = 0; n < 16; n++) {
      const t = (low + high) / 2
      if (over(between(p, q, t))) high = t
      else low = t
    }
    return [between(p, q, low), q]
  })
}

/**
 * The parts of a 3D run that are in (or on) this wall, flattened onto it. A
 * run through the joists right over the wall, or under the floor at its foot,
 * counts: it is drawn in the strip above the ceiling line or below the floor.
 *
 * `head`: how high the wall goes at a place along it, where the room has no
 * ceiling and is open up to its roof. Up there it is a wall like the rest of it.
 * What is over the ceiling of the room behind is hidden by it, up to where the
 * cable comes through.
 */
export function faceRuns(path: Route['path'], b: Building, l: Level, f: Frame, tol = 0.2, head?: (s: number) => number): FaceRun[] {
  const H = l.height
  const flat = path.map((q) => ({ ...toFace(f, fromSite(b, v(q.x, q.z))), z: q.y - l.elevation }))
  const pts = (head ? underRoof(flat, head) : flat).map(({ s, off, z }) => {
    const hidden = !!head && off < -0.05 && z > H - 0.03
    return { s, z, on: !hidden && Math.abs(off) <= tol && s >= -0.06 && s <= f.L + 0.06 && z >= -0.3 && z <= (head ? head(s) + 0.1 : H + 0.3) }
  })
  const how = ({ s, z }: FacePt): 'up' | 'down' | 'out' => (z >= (head ? head(s) - 0.1 : H - 0.03) ? 'up' : z <= 0.03 ? 'down' : 'out')
  const runs: FaceRun[] = []
  let cur: FaceRun | null = null
  pts.forEach((q, i) => {
    if (!q.on) {
      if (cur) cur.to = how(cur.pts[cur.pts.length - 1])
      cur = null
      return
    }
    if (!cur) {
      cur = { pts: [], from: i > 0 ? how(q) : undefined }
      runs.push(cur)
    }
    const last = cur.pts[cur.pts.length - 1]
    if (!last || Math.hypot(last.s - q.s, last.z - q.z) > 0.004) cur.pts.push({ s: q.s, z: q.z })
  })
  return runs.filter((r) => r.pts.length > 1 || r.from || r.to)
}

/** Which way a wall face looks, as a compass point of the plan (north is up the screen). */
export function faceLooks(f: Frame): string {
  // the onlooker faces the wall: the way they look is the opposite of the wall's way out
  const dir = mul(f.n, -1)
  const deg = (Math.atan2(dir.x, -dir.y) * 180) / Math.PI
  const names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
  return names[((Math.round(deg / 45) % 8) + 8) % 8]
}
