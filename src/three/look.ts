// Where to stand so as to see something at its best, and which way to look: on coming in at the front door, in a room that
// somebody is being shown, and at a place that has been picked out from above.

import { centroid, clearMiddle, closestOnSeg, dist, fromSite, levelWalls, norm, openingsOnWall, pointInPoly, roomForItem, sub, toSite, v } from '../geom/geom'
import { enclosedRooms, roomsIn } from '../geom/regions'
import { isGarageDoor, swings } from '../model/openstyles'
import type { Asset, Building, Level, Opening, Project, Room, RoomType, Vec2 } from '../model/types'
import { leavesOf, meets } from './inside'
import { BODY, EYE, groundLevel, inTheWay, standingAt, standsAbout, type Barrier, type Spot } from './walk'

/** The kinds of room a front door opens into, the likeliest first. Into any other it is more likely the back door. */
const WAY_IN: RoomType[] = ['hall', 'porch', 'corridor', 'stairs', 'commercial', 'office', 'living', 'dining', 'other', 'landing', 'bedroom', 'store', 'kitchen']

/** The front door of a building: of all the doors that lead outside from the storey at ground level, the one most like it. */
export function frontDoor(b: Building): { door: Opening; level: Level; room: Room; into: Vec2; thick: number } | undefined {
  const level = groundLevel(b)
  if (b.grounds || !level) return undefined
  const indoors = enclosedRooms(level)
  let best: { door: Opening; level: Level; room: Room; into: Vec2; thick: number } | undefined
  let least = Infinity
  for (const w of levelWalls(level)) {
    if (w.shared !== 1) continue
    const d = norm(sub(w.b, w.a))
    for (const { o } of openingsOnWall(level, w)) {
      if (o.kind !== 'door' || isGarageDoor(o)) continue
      const beyond = (k: number) => v(o.x - d.y * k * (w.thickness / 2 + 0.15), o.y + d.x * k * (w.thickness / 2 + 0.15))
      const at = (k: number) => indoors.find((r) => pointInPoly(beyond(k), r.poly))
      const [one, two] = [at(1), at(-1)]
      const room = one ?? two
      if (!room || (one && two)) continue
      const kind = WAY_IN.indexOf(room.type)
      // a pair of doors wide enough for a car or a view of the garden is not the way in where there is another
      const rank = (kind < 0 ? WAY_IN.length : kind) + (o.width > 1.4 ? 6 : 0)
      if (rank >= least) continue
      least = rank
      best = { door: o, level, room, into: one ? v(-d.y, d.x) : v(d.y, -d.x), thick: w.thickness }
    }
  }
  return best
}

/** Something that stops the eye. */
type Screen = Pick<Barrier, 'a' | 'b'>

/** How far there is to see from a place, looking along `n`, up to `most` metres. */
const sight = (at: Vec2, n: Vec2, screens: Screen[], most: number) =>
  screens.reduce((m, s) => {
    const far = meets(at, n, s.a, s.b)
    return far !== undefined && far > 0 && far < m ? far : m
  }, most)

/** The way somebody turned to `yaw` is looking, across the site. */
const facing = (yaw: number) => v(Math.sin(yaw), Math.cos(yaw))

/**
 * Which way to look from a place: as near as may be to the way it was going to be, but turned aside from a wall not two
 * paces off to where there is more to see. The more `ready` it is to turn, the further round it will go for that.
 */
export function lookFrom(at: Vec2, yaw: number, screens: Screen[], ready = 1.3): number {
  let best = { yaw, k: -Infinity }
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3]) {
    const worth = ready + Math.cos(off)
    if (worth <= 0) continue
    const k = sight(at, facing(yaw + off), screens, 5) * worth
    if (k > best.k + 0.01) best = { yaw: yaw + off, k }
  }
  return best.yaw
}

/**
 * Somewhere in the room whose wall has been tapped: a pace in front of the wall or, where it is looked at from out of doors,
 * a pace behind it — and at the very corner of a building, where there is only the end of the next wall behind, a little to
 * one side. `out` is the way the wall faces.
 */
export const roomByWall = (l: Level, at: Vec2, out: Vec2): Vec2 | undefined =>
  [0, 0.5, -0.5]
    .flatMap((s) => [0.9, 0.6, 0.35, -1.2, -0.9, -0.6].map((k) => v(at.x + out.x * k - out.y * s, at.y + out.y * k + out.x * s)))
    .find((q) => l.rooms.some((r) => !r.open && pointInPoly(q, r.poly)))

/** What there is on a storey that nobody can stand in: its walls, and whatever stands about on it. */
export const inWay = (p: Project, b: Building, l: Level, barriers: Barrier[]) => [
  ...barriers.filter((s) => (s.levelId ? s.levelId === l.id : inTheWay(s, { y: l.elevation, buildingId: b.id, levelId: l.id }))),
  ...standsAbout(p, b, l),
]
/** Of that, what cannot be seen over: the walls, and a wardrobe but not a table. */
const screening = (way: Barrier[], y: number) => way.filter((s) => s.levelId || s.y1 > y + EYE - 0.3)
const spot = (at: Vec2, y: number, yaw: number, b: Building, l: Level): Spot => ({ at, y, look: { x: at.x + Math.sin(yaw) * 3, y: y + EYE - 0.25, z: at.y + Math.cos(yaw) * 3 }, buildingId: b.id, levelId: l.id })
/** Whether there is a floor to stand up straight on at a place, and room for somebody. */
const roomFor = (p: Project, b: Building, l: Level, at: Vec2, walls: Barrier[], clear = 0) =>
  standingAt(p, at.x, at.y, b.id).some((c) => c.levelId === l.id && Math.abs(c.y - l.elevation) < 0.02 && !c.head) && walls.every((s) => closestOnSeg(at, s.a, s.b).d >= s.r + clear)

/** Just inside the front door, looking in: where anybody being shown round would begin. */
export function justInside(p: Project, b: Building, barriers: Barrier[]): Spot | undefined {
  const f = frontDoor(b)
  if (!f) return undefined
  const { level, into } = f
  const way = inWay(p, b, level, barriers)
  for (const d of [0.7, 0.55, 0.9, 0.4]) {
    const at = toSite(b, v(f.door.x + into.x * (f.thick / 2 + d), f.door.y + into.y * (f.thick / 2 + d)))
    // straight in — unless that is a wall not two paces off, and there is more to see to one side
    if (roomFor(p, b, level, at, way)) return spot(at, level.elevation, lookFrom(at, Math.atan2(into.x, into.y) - (b.rotation * Math.PI) / 180, screening(way, level.elevation), 0.35), b, level)
  }
  return undefined
}

/**
 * Where to stand to see most of a room, and which way to look: in one of its corners or just inside a doorway, looking
 * across. A door standing open is in the way of that as much as a wall is, and nobody stands where there is a wardrobe. Nothing,
 * where the room is too small, too full or too odd for it.
 */
export function roomView(p: Project, b: Building, l: Level, room: Room, barriers: Barrier[]): Spot | undefined {
  const { poly } = room
  if (poly.length < 3) return undefined
  // whoever is in a smaller room that stands inside it is not in this one
  const inner = roomsIn(l.rooms, room).map((x) => x.poly)
  const near = inWay(p, b, l, barriers)
  const own = levelWalls(l)
  const spots: { q: Vec2; k: number }[] = []
  poly.forEach((c, i) => {
    const [to, from] = [norm(sub(poly[(i + 1) % poly.length], c)), norm(sub(poly[(i + poly.length - 1) % poly.length], c))]
    // further out as well, where there is something in the corner itself
    for (const k of [0.75, 0.55, 1.05, 1.4]) spots.push({ q: v(c.x + (to.x + from.x) * k, c.y + (to.y + from.y) * k), k: 1 })
    // under a roof nobody can stand in the corners, but at either end of it, to look along the ridge
    if (l.attic) for (const k of [0.75, 1.4]) for (const side of [-k, k]) spots.push({ q: v((c.x + poly[(i + 1) % poly.length].x) / 2 - to.y * side, (c.y + poly[(i + 1) % poly.length].y) / 2 + to.x * side), k: 1 })
  })
  const leaves: Screen[] = []
  for (const w of own)
    for (const { o } of openingsOnWall(l, w)) {
      if (o.kind === 'window') continue
      const n = v(-Math.sin(o.angle), Math.cos(o.angle))
      // the way anybody would come in is the best of all to see it from, or near enough
      for (const side of [-1, 1]) spots.push({ q: v(o.x + n.x * side * (w.thickness / 2 + 0.5), o.y + n.y * side * (w.thickness / 2 + 0.5)), k: 1.1 })
      if (swings(o)) for (const f of leavesOf(o, w.thickness, own, typeof o.open === 'number' ? o.open : undefined)) leaves.push({ a: toSite(b, f.hinge), b: toSite(b, v(f.hinge.x + f.dir.x * f.long, f.hinge.y + f.dir.y * f.long)) })
    }
  const mid = toSite(b, inner.length ? clearMiddle(poly, inner) : centroid(poly))
  const screens = [...screening(near, l.elevation), ...leaves]
  let best: { at: Vec2; yaw: number } | undefined
  let most = 0
  for (const { q, k } of spots) {
    const at = toSite(b, q)
    if (!pointInPoly(q, poly) || inner.some((o) => pointInPoly(q, o)) || dist(at, mid) < 0.4 || !roomFor(p, b, l, at, near, 0.08) || leaves.some((s) => closestOnSeg(at, s.a, s.b).d < BODY)) continue
    const yaw = Math.atan2(mid.x - at.x, mid.y - at.y)
    let seen = 0
    for (let i = -4; i <= 4; i++) seen += sight(at, facing(yaw + i * 0.17), screens, 8)
    if (seen * k <= most + 0.01) continue
    most = seen * k
    best = { at, yaw }
  }
  return best && spot(best.at, l.elevation, best.yaw, b, l)
}

/** What is on the other side of the doorway that a room is come into by, the likeliest first. */
const WAY_THROUGH: RoomType[] = ['hall', 'landing', 'corridor', 'porch', 'stairs']
/**
 * In the doorway of a room, or as near in it as there is somewhere to stand, looking in: the one from the hall or the landing for choice, then
 * from any other room, and then from outside. The front door is the way into the hall. Nothing, where there is no way in or nowhere to stand by it.
 */
export function atDoorway(p: Project, b: Building, l: Level, room: Room, barriers: Barrier[]): Spot | undefined {
  if (b.grounds || room.poly.length < 3) return undefined
  const way = inWay(p, b, l, barriers)
  const screens = screening(way, l.elevation)
  const inner = roomsIn(l.rooms, room).map((x) => x.poly)
  const own = (q: Vec2) => pointInPoly(q, room.poly) && !inner.some((o) => pointInPoly(q, o))
  const mid = toSite(b, inner.length ? clearMiddle(room.poly, inner) : centroid(room.poly))
  const indoors = enclosedRooms(l)
  const front = frontDoor(b)
  let best: { at: Vec2; yaw: number } | undefined
  let most = -Infinity
  for (const w of levelWalls(l)) {
    const d = norm(sub(w.b, w.a))
    for (const { o } of openingsOnWall(l, w)) {
      if (o.kind === 'window') continue
      for (const side of [-1, 1]) {
        const off = (k: number) => v(o.x - d.y * side * (w.thickness / 2 + k), o.y + d.x * side * (w.thickness / 2 + k))
        if (!own(off(0.1))) continue
        const from = indoors.find((r) => r.id !== room.id && pointInPoly(off(-w.thickness - 0.1), r.poly))
        const rank = front?.door.id === o.id ? 1 : isGarageDoor(o) ? 4 : !from ? 3 : WAY_THROUGH.includes(from.type) ? 0 : 2
        const at = [0.3, 0.45, 0.6, 0.8].map((k) => toSite(b, off(k))).find((q) => roomFor(p, b, l, q, way))
        if (!at) continue
        const yaw = lookFrom(at, Math.atan2(mid.x - at.x, mid.y - at.y), screens, 0.35)
        // of two that are as good as each other, the one with more to be seen from it
        let seen = 0
        for (let i = -3; i <= 3; i++) seen += sight(at, facing(yaw + i * 0.2), screens, 8)
        const worth = seen - rank * 1000
        if (worth <= most) continue
        most = worth
        best = { at, yaw }
      }
    }
  }
  return best && spot(best.at, l.elevation, best.yaw, b, l)
}

/** The ways off from a thing that it may be looked at from, going by its front: the front itself, and then further and further round. */
const ROUND = [[0, 0.6, -0.6], [1.2, -1.2, Math.PI / 2, -Math.PI / 2], [2.4, -2.4, Math.PI]]

/**
 * Where to stand to look at a thing: a pace before the front of it for choice, and then round it; on the floor that it stands on, in the same
 * room, clear of the walls and of whatever else is there, and with nothing between that cannot be seen over. Nothing, where it is hemmed in.
 */
export function standBefore(p: Project, b: Building, l: Level, a: Asset, barriers: Barrier[]): Vec2 | undefined {
  const at = toSite(b, a)
  const front = a.angle + (b.rotation * Math.PI) / 180 + Math.PI / 2
  const room = roomForItem(l, a)
  const way = inWay(p, b, l, barriers)
  // what it is on or in does not hide it, nor does it hide itself
  const screens = screening(way, l.elevation).filter((s) => s.levelId || closestOnSeg(at, s.a, s.b).d >= s.r)
  // out of the room that it is in only where it is in none: a lamp on the outside of a wall
  const inside = (q: Vec2) => !room || b.grounds || pointInPoly(fromSite(b, q), room.poly)
  const stands = (q: Vec2) => (b.grounds ? standingAt(p, q.x, q.y, b.id).length > 0 && way.every((s) => closestOnSeg(q, s.a, s.b).d >= s.r) : roomFor(p, b, l, q, way))
  for (const ways of ROUND)
    for (const off of [1.1, 0.8, 0.5])
      for (const turn of ways) {
        // from the edge of it, whichever way that is, and not from the middle: a car is longer than it is wide
        const edge = Math.min(a.w / 2 / Math.max(1e-6, Math.abs(Math.sin(turn))), a.d / 2 / Math.max(1e-6, Math.abs(Math.cos(turn))))
        const k = edge + off
        const q = v(at.x + Math.cos(front + turn) * k, at.y + Math.sin(front + turn) * k)
        const n = v(-Math.cos(front + turn), -Math.sin(front + turn))
        if (inside(q) && stands(q) && sight(q, n, screens, k) >= k - edge - 0.01) return q
      }
  return undefined
}
