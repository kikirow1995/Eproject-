// Giving a room a size by typing it.

import { bbox, dist, soundOutline, v } from '../geom/geom'
import { holdWalls, moveWalls, reshapeRoom, takeHold } from './carry'
import { syncSpaces } from './ops'
import type { Building, Level, Project, Room, Vec2 } from './types'

/** What a wall can be, as it is offered wherever one is drawn or altered. */
export const WALL_THICKNESS = [
  { value: 0, label: 'Automatic — outside 225, inside 100 mm' },
  { value: 0.075, label: '75 mm — thin partition' },
  { value: 0.1, label: '100 mm — stud or single block' },
  { value: 0.15, label: '150 mm' },
  { value: 0.225, label: '225 mm — one-brick solid' },
  { value: 0.3, label: '300 mm — cavity wall' },
  { value: 0.45, label: '450 mm — thick stone' },
]

type Axis = 'x' | 'y'
const NEAR = 0.012

/** The far side of a room — the right, or the bottom — where that is a straight wall square to the building. */
function farSide(r: Room, axis: Axis): { at: number; lo: number; hi: number } | undefined {
  const other: Axis = axis === 'x' ? 'y' : 'x'
  const at = Math.max(...r.poly.map((q) => q[axis]))
  const edge = r.poly.map((a, i) => [a, r.poly[(i + 1) % r.poly.length]] as const).filter(([a, b]) => Math.abs(a[axis] - at) < NEAR && Math.abs(b[axis] - at) < NEAR && dist(a, b) > 0.05)
  if (!edge.length) return undefined
  const along = edge.flatMap(([a, b]) => [a[other], b[other]])
  return { at, lo: Math.min(...along), hi: Math.max(...along) }
}

/** How wide (across the drawing) and deep (down it) a room is, where it has sides that can be moved to change that. */
export function roomSize(r: Room): { width?: number; depth?: number } {
  const bb = bbox(r.poly)
  return { width: farSide(r, 'x') && bb.maxX - bb.minX, depth: farSide(r, 'y') && bb.maxY - bb.minY }
}

/** Give a room a width or a depth: its right-hand or its bottom wall is moved, and all that is on it. False when it cannot be, and nothing has been. */
export function setRoomSize(p: Project, b: Building, l: Level, r: Room, axis: Axis, size: number): boolean {
  const side = farSide(r, axis)
  if (!side || size < 0.3) return false
  const from = Math.min(...r.poly.map((q) => q[axis]))
  const to = from + size
  const by = to - side.at
  if (Math.abs(by) < 1e-6) return false
  const shift = (q: Vec2): Vec2 => (axis === 'x' ? v(q.x + by, q.y) : v(q.x, q.y + by))
  if (r.source !== 'walls') {
    const poly = r.poly.map((q) => (Math.abs(q[axis] - side.at) < NEAR ? shift(q) : { ...q }))
    if (!soundOutline(poly, r.poly)) return false
    const on = (q: Vec2) => Math.abs(q[axis] - side.at) < NEAR
    const sides = r.poly.flatMap((q, i) => (on(q) && on(r.poly[(i + 1) % r.poly.length]) ? [i] : []))
    const went = reshapeRoom(p, l, takeHold(p, b, l, r, sides), poly)
    if (!r.source) syncSpaces(l, went)
    return true
  }
  // a space traced from its walls: the drawn walls along that side are what moves
  const other: Axis = axis === 'x' ? 'y' : 'x'
  const ends: Vec2[] = []
  for (const w of l.walls) {
    if (Math.abs(w.a[axis] - side.at) > NEAR || Math.abs(w.b[axis] - side.at) > NEAR) continue
    if (Math.max(w.a[other], w.b[other]) < side.lo + NEAR || Math.min(w.a[other], w.b[other]) > side.hi - NEAR) continue
    for (const q of [w.a, w.b]) if (!ends.some((e) => dist(e, q) < NEAR)) ends.push({ ...q })
  }
  if (!ends.length) return false
  const move = (p: Project, l: Level) => syncSpaces(l, moveWalls(p, l, holdWalls(p, l, ends, true), ends.map(shift), true))
  // tried first on the walls alone: one that would go past the wall it stops against, or right across the space on its
  // other side, stays where it is. On the way to 2400 mm there is a "24", which is no reason to lose the room
  const closed = (l: Level) => l.rooms.filter((x) => x.source === 'walls' && !x.unwalled).length
  const bare = bareOf(l)
  const had = closed(bare)
  move({ ...p, points: [], boards: [], cables: [], tails: [], assets: [], buildings: [{ ...b, levels: [bare] }] }, bare)
  const now = bare.rooms.find((x) => x.id === r.id)
  if (!now || now.unwalled || closed(bare) < had) return false
  move(p, l)
  return true
}

/** The walls and rooms of a level by themselves, to try something out on. */
const bareOf = (l: Level): Level => ({
  id: l.id,
  name: l.name,
  elevation: l.elevation,
  height: l.height,
  walls: (l.walls ?? []).map((w) => ({ ...w, a: v(w.a.x, w.a.y), b: v(w.b.x, w.b.y) })),
  rooms: l.rooms.map((x) => ({ ...x, poly: x.poly.map((q) => v(q.x, q.y)) })),
  openings: [],
  stairs: [],
})
