// Pieces of a building off the shelf: a porch, a bay, a garage, a garden room. Each is set out as a room or more with what is in their walls
// and a roof over them, and goes up against a wall of the house, or by itself as a building of its own. Once it is there it is like
// anything that was drawn by hand, and all of it can be altered.

import { closestOnSeg, dist, dot, fromSite, levelAbove, levelWalls, norm, rot, sub, v, type Length, type WallSeg } from '../geom/geom'
import { inRegions, levelFootprint, overlap, regionArea } from '../geom/regions'
import { besides, faceNear, groundOf, isBare, onFace, roomInFront, standingOn, startOn, type Face } from './conservatory'
import { faceStretch } from './refacing'
import type { PiecePart } from './library'
import { fitOpening } from './openings'
import { isGarageDoor } from './openstyles'
import { addBuilding, addOpening, addRoom, getLevel, syncSpaces, uid, uniqueRoomName } from './ops'
import { ofStyle } from './setin'
import type { Building, ID, Level, Opening, Project, Roof, Vec2 } from './types'

export type Piece = Omit<PiecePart, 'of'>
/** What has been put up: a room of the house, or a building of its own. */
export interface Up {
  t: 'room' | 'building'
  id: ID
  name: string
}

/** It is made this much smaller, and no more, to go where there is not quite the room for it. */
const LEAST = 0.6
/** The gentlest slope that lets the rain run off, for a roof that has to get in under the eaves of the house. */
const FALL = Math.tan((5 * Math.PI) / 180)
const mm = (n: number) => Math.round(n * 1000) / 1000
const cm = (n: number) => Math.round(n * 100) / 100

const boxOf = (o: Pick<Piece, 'rooms' | 'walls'>) => {
  const pts = [...o.rooms.flatMap((r) => r.poly), ...(o.walls ?? []).flatMap((w) => [w.a, w.b])]
  const [xs, ys] = [pts.map((q) => q.x), pts.map((q) => q.y)]
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
/** Whether an opening of it is in the wall of the house and not in one of its own. */
const inHouse = (o: Pick<Opening, 'y'>) => Math.abs(o.y) < 0.01

/** How near to a door or a window a wall may come down. */
const CLEAR = 0.08
/**
 * Where along a wall of the house a piece goes, and how much of its width there is the room for. A porch goes over the door that it is
 * for, and a bay takes the place of a window. Neither has a wall that comes down on another door or window if there is any way round it:
 * the one is moved along by as much as leaves its door inside it, and the other goes beside a door, a little smaller where it has to be.
 */
function placeOn(l: Level, f: Face, o: Piece): { start: number; k: number } | undefined {
  const box = boxOf(o)
  const full = box.x1 - box.x0
  const most = Math.min(1, f.length / full)
  if (most < LEAST) return undefined
  const arch = o.openings?.find(inHouse)
  const kind = o.rooms.some((r) => r.type === 'porch') ? 'door' : arch ? 'window' : undefined
  const holes = l.openings.flatMap((x) => {
    const [s, t] = [dot(sub(x, f.from), f.along), dot(sub(x, f.from), f.out)]
    return Math.abs(t) < 0.15 && s > -x.width / 2 && s < f.length + x.width / 2 ? [{ x, s, a: s - x.width / 2 - CLEAR, c: s + x.width / 2 + CLEAR }] : []
  })
  const near = holes.filter(({ x, s }) => x.kind === kind && !isGarageDoor(x) && Math.abs(s - f.at) < (kind === 'door' ? 2.5 : 1) + x.width / 2).sort((p, q) => Math.abs(p.s - f.at) - Math.abs(q.s - f.at))[0]
  if (!near && !arch) return { start: startOn(l, f, mm(full * most)), k: most }
  const middle = near?.s ?? f.at
  /** The nearest that it can be to there, so wide, and no farther off than that. */
  const find = (wide: number, reach: number, fits: (start: number) => boolean): number | undefined => {
    const from = Math.max(0, Math.min(f.length - wide, middle - wide / 2))
    for (let by = 0; by <= f.length; by += 0.05)
      for (const s of [from + by, from - by]) if (s >= -1e-6 && s <= f.length - wide + 1e-6 && Math.abs(s + wide / 2 - middle) <= reach && fits(s)) return s
    return undefined
  }
  const sides = (wide: number) => (s: number) => !holes.some(({ a, c }) => [s, s + wide].some((e) => e > a && e < c))
  if (arch)
    for (const far of [0, 2.5])
      for (let k = most; k > LEAST - 1e-6; k -= 0.05) {
        const [wide, half] = [full * k, (arch.width * k) / 2 - 0.1]
        const start = find(wide, far || half, (s) => holes.every(({ x, s: at, a, c }) => c <= s || a >= s + wide || (x.kind === 'window' && Math.abs(at - s - (arch.x - box.x0) * k) < half)))
        if (start !== undefined) return { start, k }
      }
  const wide = mm(full * most)
  const centred = Math.max(0, Math.min(f.length - wide, middle - wide / 2))
  const slack = near && o.rooms.some((r) => !r.unwalled) ? (wide - near.x.width) / 2 - 0.2 : arch ? 2 : 0
  return { start: find(wide, slack, sides(wide)) ?? centred, k: most }
}

/** Everything of a piece on a storey, once it is known where each place of it goes, how much smaller it is made each way, and which way round it is turned. */
function setOut(p: Project, b: Building, l: Level, o: Piece, to: (q: Vec2) => Vec2, [kx, ky]: Length, turn: number, built?: ID): { id: ID; name: string }[] {
  const rooms = o.rooms.map((r) => {
    const { name, type, poly, unwalled, make, floor, walls, ceiling } = r
    const room = addRoom(p, b.id, l.id, poly.map(to), type, uniqueRoomName(l, name))!
    if (unwalled) room.open = true
    else delete room.open
    Object.assign(room, { ...(make && { make: { ...make } }), ...(floor && { floor }), ...(walls && { walls }), ...(ceiling && { ceiling }), ...(built && { built }) })
    return room
  })
  for (const w of o.walls ?? []) (l.walls ??= []).push({ ...structuredClone(w), id: uid(), a: to(w.a), b: to(w.b) })
  syncSpaces(l)
  for (const x of o.openings ?? []) {
    // one in a side that is at a slant is still in line with it
    const at = { ...to(x), angle: (kx === ky ? x.angle : Math.atan2(Math.sin(x.angle) * ky, Math.cos(x.angle) * kx)) + turn }
    const inIt = inHouse(x) && o.against === 'wall'
    if (inIt) {
      // it is where a window was, but nobody loses a door by it: that is the way through already
      const mine = (q: Opening) => dist(q, closestOnSeg(q, to({ x: x.x - x.width / 2, y: x.y }), to({ x: x.x + x.width / 2, y: x.y })).pt) < 0.15
      if (l.openings.some((q) => q.kind !== 'window' && mine(q))) continue
      l.openings = l.openings.filter((q) => !mine(q))
    }
    const { kind, style, x: _x, y: _y, angle: _angle, ...rest } = x
    // a window is as much smaller as the wall that it is in. Nobody makes a door to go through any narrower
    const less = inIt ? kx : kind === 'window' ? Math.hypot(Math.cos(x.angle) * kx, Math.sin(x.angle) * ky) : 1
    const made = { ...rest, width: mm(x.width * less) }
    if (style) addOpening(p, b.id, l.id, ofStyle(l, at, style, structuredClone(made)))
    else {
      const height = Math.min(x.height, l.height - (kind === 'gap' ? 0 : 0.05))
      const one = { ...made, kind, ...at, height, sill: Math.max(0, Math.min(x.sill, l.height - height)) }
      addOpening(p, b.id, l.id, { ...one, ...fitOpening(l, one) })
    }
  }
  return rooms
}

/** The walls round some rooms that are out of doors on one side. */
const outsideOf = (l: Level, ids: ReadonlySet<ID>): WallSeg[] => {
  const sides = l.rooms.filter((r) => ids.has(r.id)).flatMap((r) => r.poly.map((a, i) => ({ a, b: r.poly[(i + 1) % r.poly.length] })))
  return levelWalls(l).filter((w) => {
    const c = v((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2)
    return !!w.out && !w.make && sides.some((s) => closestOnSeg(c, s.a, s.b).d < 0.02)
  })
}

/** The roof over it, and how high its posts or its glass go: beside a house with nothing on top of that wall it starts low enough to get in under the eaves with a slope to it. */
function lowEnough(b: Building, l: Level, behind: Vec2, deep: number, roof: Roof | undefined): number | undefined {
  const up = levelAbove(b, l)
  if (!roof || (up && inRegions(behind, levelFootprint(up)))) return undefined
  return Math.max(1.8, cm(l.height - 0.055 - (roof.kind === 'flat' ? 0.1 : deep * FALL)))
}

function against(p: Project, b: Building, l: Level, at: Vec2, o: Piece, built?: ID): Up | string {
  const face = faceNear(l, at)
  if (!face) return isBare(l) ? 'There is no wall yet for it to go against' : 'Tap the outside wall that it goes against'
  const box = boxOf(o)
  const place = placeOn(l, face, o)
  if (!place) return 'That wall is too short for it'
  const { start, k: kx } = place
  const wide = mm((box.x1 - box.x0) * kx)
  const ky = Math.min(1, roomInFront(l, face, start, start + wide, besides(p, b, l)) / box.y1)
  if (ky < LEAST) return 'There is not the room for it there'
  const to = (q: Vec2) => onFace(face, start + (q.x - box.x0) * kx, q.y * ky)
  const low = lowEnough(b, l, onFace(face, start + wide / 2, -0.4), box.y1 * ky, o.roof)
  const rooms = o.rooms.map((r) => {
    // only what stands on posts, or is of glass, can be lower than the storey is
    if (low === undefined || (!r.make && !r.unwalled)) return r
    return { ...r, make: { glass: true as const, ...r.make, tall: Math.min(low, r.make?.tall ?? low) } }
  })
  const made = setOut(p, b, l, { ...o, rooms }, to, [kx, ky], Math.atan2(face.along.y, face.along.x), built)
  const ids = new Set(made.map((r) => r.id))
  for (const r of l.rooms) if (ids.has(r.id) && o.roof) r.roof = { ...o.roof }
  if (o.clad) for (const w of outsideOf(l, ids)) faceStretch(l, { a: { x: w.a.x, y: w.a.y }, b: { x: w.b.x, y: w.b.y } }, o.clad)
  return { t: 'room', ...made[0] }
}

// ───────────────────────── By itself ─────────────────────────

/** A building that has nothing in it yet and is waiting to be drawn: the one that is being drawn on, or the only one of a job. It is as good as none. */
function waiting(p: Project, on?: ID): Building | undefined {
  const all = p.buildings.filter((x) => !x.grounds)
  const b = all.find((x) => x.id === on) ?? (all.length === 1 ? all[0] : undefined)
  const bare = b?.levels.length === 1 && !b.levels[0].rooms.length && !b.levels[0].walls?.length && !b.levels[0].openings.length && !b.levels[0].stairs?.length && !b.levels[0].underlay
  return bare && ![...p.points, ...p.boards, ...p.assets].some((x) => x.buildingId === b.id) ? b : undefined
}

/** The outside wall of some buildings that is the nearest to a place on the site, and the way out from it. Off a corner, where two are as near as each other, it is the one that the place is more in front of. */
function wallNear(list: Building[], site: Vec2): { b: Building; out: Vec2; d: number; off: number } | undefined {
  let best: { b: Building; out: Vec2; d: number; off: number } | undefined
  for (const b of list) {
    const l = b.grounds ? undefined : groundOf(b)
    for (const w of l ? levelWalls(l) : []) {
      if (!w.out) continue
      const at = fromSite(b, site)
      const { d, pt } = closestOnSeg(at, w.a, w.b)
      const n = norm(sub(w.b, w.a))
      const out = w.out === 1 ? v(-n.y, n.x) : v(n.y, -n.x)
      const off = dot(sub(at, pt), out)
      if (best && (d > best.d + 0.005 || (d > best.d - 0.005 && off <= best.off))) continue
      best = { b, out: rot(out, (b.rotation * Math.PI) / 180), d, off }
    }
  }
  return best
}

/** The way that the front of the nearest house looks: a garage stands with its door that way as well. */
function frontOf(b: Building): Vec2 | undefined {
  const l = groundOf(b)
  if (!l) return undefined
  for (const w of levelWalls(l)) {
    if (w.shared !== 1 || !w.out) continue
    const n = norm(sub(w.b, w.a))
    if (l.openings.some((o) => o.kind === 'door' && !isGarageDoor(o) && o.width < 1.3 && closestOnSeg(o, w.a, w.b).d < 0.1 && l.rooms.some((r) => (r.type === 'hall' || r.type === 'porch') && r.poly.some((_, i) => closestOnSeg(o, r.poly[i], r.poly[(i + 1) % r.poly.length]).d < 0.1))))
      return rot(w.out === 1 ? v(-n.y, n.x) : v(n.y, -n.x), (b.rotation * Math.PI) / 180)
  }
  return undefined
}

function byItself(p: Project, site: Vec2, o: Piece, name: string, built?: ID, on?: ID): Up | string {
  const box = boxOf(o)
  const [wide, deep] = [box.x1 - box.x0, box.y1 - box.y0]
  const near = wallNear(p.buildings, site)
  // what is in the garden is walked to from the house, not from the shed beside it, and has its doors that way; a garage is driven to from the road
  const home = wallNear(p.buildings.filter((b) => (groundOf(b)?.rooms.length ?? 0) > 1), site) ?? near
  const drive = o.openings?.some(isGarageDoor)
  const look = home ? ((drive && frontOf(home.b)) || (drive ? home.out : v(-home.out.x, -home.out.y))) : v(0, 1)
  const turn = Math.atan2(look.y, look.x) - Math.PI / 2
  const ring = (c: Vec2, by = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = rot(v(i * (wide / 2 + by), j * (deep / 2 + by)), turn); return v(c.x + q.x, c.y + q.y) })
  const others = standingOn(p.buildings)
  const free = (c: Vec2) => regionArea(overlap([[ring(c, 0.45)]], others)) < 0.02
  // asked for on a building, or right up against one, it is moved straight out from the wall there until it is clear of them all
  let middle: Vec2 | undefined
  for (let by = 0; by <= 15 && !middle; by += 0.1) {
    const c = v(site.x + (near?.out.x ?? 0) * by, site.y + (near?.out.y ?? 0) * by)
    if (free(c)) middle = c
  }
  if (!middle) return 'There is not the room for it there'
  const first = waiting(p, on)
  const taken = new Set(p.buildings.flatMap((b) => (b === first ? [] : [b.name])))
  let called = name
  for (let n = 2; taken.has(called); n++) called = `${name} ${n}`
  const b = first ?? addBuilding(p, called)
  b.name = called
  const l = b.levels[0]
  b.rotation = (Math.round((turn * 180) / Math.PI * 100) / 100 + 360) % 360
  const corner = rot(v(-wide / 2, -deep / 2), turn)
  b.origin = v(cm(middle.x + corner.x), cm(middle.y + corner.y))
  l.height = o.high ?? 2.4
  if (o.roof) b.roof = { ...o.roof }
  if (o.clad) b.clad = o.clad
  setOut(p, b, l, o, (q) => v(mm(q.x - box.x0), mm(q.y - box.y0)), [1, 1], 0, built)
  // what stands on posts has no walls for the roof of a building to go out to: each part of it has its own
  if (o.roof && l.rooms.every((r) => r.open)) for (const r of l.rooms) r.roof = { ...o.roof }
  return { t: 'building', id: b.id, name: called }
}

/**
 * Put a piece up where it is asked for. `at` is in the building that it goes against, and `site` the same place on the site, for one that
 * stands by itself. `built`: what it is on the shelf. What cannot be done is said in words, and then nothing has been changed.
 */
export function addPiece(p: Project, where: { buildingId?: ID; levelId?: ID; at?: Vec2; site: Vec2 }, o: Piece, name: string, built?: ID): Up | string {
  if (o.against === 'open') return byItself(p, where.site, o, name, built, where.buildingId)
  const b = p.buildings.find((x) => x.id === where.buildingId)
  const l = b && where.levelId ? getLevel(p, b.id, where.levelId) : undefined
  if (!b || !l || b.grounds || l.attic) return 'Tap the outside wall that it goes against'
  return against(p, b, l, where.at ?? fromSite(b, where.site), o, built)
}
