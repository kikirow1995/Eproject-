// Where things stand: with their backs against a wall, and on the ground that they take up. The plan, the view of a wall, 3D and the AI
// all go by this, so that a wardrobe is as far out from its wall whichever of them put it there.
//
// `angle` is the way that the WIDTH of a thing runs. It looks a quarter turn on from that: straight down the page at nothing. (Of a socket
// or a board it is the way that it looks.)

import { add, closestOnSeg, dist, levelWalls, mul, roomsAt, round, v } from '../geom/geom'
import { kept } from '../geom/still'
import { faceAt, faceBehind, frame, type Frame, fromFace, roomSides, toFace } from './faces'
import { libOf } from './library'
import { shiftItem } from './notes'
import type { Asset, ID, Level, Project, Vec2 } from './types'

const mm = (n: number) => Math.round(n * 1000) / 1000 + 0

/** A wall to stand something against, as it is seen from the side that it is to stand on: from `a` on the left to `b` on the right, along the middle of the wall, which is where a wall is drawn. */
export interface Backing {
  a: Vec2
  b: Vec2
  thickness: number
}

/** Where something `d` deep goes with its back against a wall and its middle `s` along it from the left, and how it is turned for that. */
export function standBy(wall: Backing, s: number, d: number): { x: number; y: number; angle: number } {
  const f = frame(wall)
  const at = add(fromFace(f, s), mul(f.n, (wall.thickness + d) / 2))
  return { x: mm(at.x), y: mm(at.y), angle: Math.atan2(f.d.y, f.d.x) }
}

/** One side of a wall with how thick it is there. A length of it may be a partition and the next an outside wall: something `w` wide stands clear of both. Nothing, where there is no wall. */
export function backing(level: Level, side: { a: Vec2; b: Vec2 }, s: number, w = 0): Backing | undefined {
  const f = frame(side)
  const half = Math.max(0.02, w / 2)
  let thickness = 0
  for (const x of levelWalls(level)) {
    const [p, q] = [toFace(f, x.a), toFace(f, x.b)]
    if (Math.abs(p.off) > 0.06 || Math.abs(q.off) > 0.06) continue
    if (Math.min(Math.max(p.s, q.s), s + half) - Math.max(Math.min(p.s, q.s), s - half) > 0.01) thickness = Math.max(thickness, x.thickness)
  }
  return thickness ? { a: side.a, b: side.b, thickness } : undefined
}

/**
 * The wall that a place is beside, seen from there: how far along it that is from the left, and how far out from its face. `near`: as far
 * out as still counts. `out`: the way the side wanted looks, where that is known, since in a corner two walls are as near as each other.
 * `w`: how wide whatever is to go there is. In the thickness of an outside wall it is the inside that is meant.
 */
export function wallBy(level: Level, at: Vec2, near = 0.35, { out, w = 0 }: { out?: Vec2; w?: number } = {}): { wall: Backing; s: number; gap: number } | undefined {
  const by = (side: { a: Vec2; b: Vec2 } | undefined) => {
    if (!side) return undefined
    const f = frame(side)
    const q = toFace(f, at)
    const s = Math.max(0, Math.min(f.L, q.s))
    const wall = backing(level, side, s, w)
    return wall && { wall, s, gap: q.off - wall.thickness / 2 }
  }
  const side = faceAt(level, at, near + 0.2, out)
  const here = by(side)
  const met = (here && here.gap < 0 && side?.out && !out && by(faceBehind(level, side))) || here
  return met && met.gap <= near + 1e-6 ? met : undefined
}

/** How far along its wall something `w` wide can go: not into the walls at either end of that. In the middle, where there is not the room for it. */
export function keptOff(level: Level, wall: Backing, s: number, w: number): number {
  const f = frame(wall)
  /** What comes out from this end of it: half the thickness of whatever meets it there. */
  const corner = (end: Vec2) =>
    levelWalls(level).reduce((most, x) => {
      const [dx, dy] = [x.b.x - x.a.x, x.b.y - x.a.y]
      const square = Math.abs(dx * f.d.y - dy * f.d.x) / (Math.hypot(dx, dy) || 1)
      return square > 0.3 && closestOnSeg(end, x.a, x.b).d < 0.06 ? Math.max(most, x.thickness / 2 / square) : most
    }, 0)
  const [from, to] = [corner(f.a) + w / 2, f.L - corner(f.b) - w / 2]
  return from > to ? (from + to) / 2 : Math.max(from, Math.min(to, s))
}

/** What is left clear of a door: the frame at each side of it, and so far before it from the middle of its wall. */
const FRAME = 0.05
const STEP = 0.5
/** Whether something stands in a doorway or right before one, its foot `h` up: what is hung over a door is in nobody's way. */
function barsDoor(level: Level, a: Footed, h: number): boolean {
  return level.openings.some((o) => {
    if (o.kind === 'window' || h > o.height - 0.05) return false
    const { s, off, wide, deep } = byWall(frame({ a: o, b: add(o, v(Math.cos(o.angle), Math.sin(o.angle))) }), a)
    return Math.abs(s) < (o.width + wide) / 2 + FRAME - 1e-6 && Math.abs(off) < deep / 2 + STEP
  })
}
/** How far along its wall something can stand, its foot `h` up, and not be before a door: as near as can be to where it is wanted, and nowhere, where there is no room for it beside them. */
export function besideDoors(level: Level, wall: Backing, s: number, { w, d }: { w: number; d: number }, h = 0): number | undefined {
  const [lo, hi] = [keptOff(level, wall, -1e6, w), keptOff(level, wall, 1e6, w)]
  const from = Math.max(lo, Math.min(hi, s))
  for (let by = 0; by <= hi - lo; by += 0.05)
    for (const x of by ? [from - by, from + by] : [from]) if (x > lo - 1e-6 && x < hi + 1e-6 && !barsDoor(level, { ...standBy(wall, x, d), w, d }, h)) return x
  return undefined
}

/**
 * Where something put down at a place goes: with its back to the wall that it is beside, clear of the corners of the room and of the
 * doors, or right there, where it is by none. `angle`: the way round it is then, and `h` how high its foot is. Said by a finger or a
 * mouse, it is as near as 50 mm.
 */
export function restsAt(level: Level, at: Vec2, size: { w: number; d: number }, { angle = 0, near = 0.35, out, h }: { angle?: number; near?: number; out?: Vec2; h?: number } = {}): { x: number; y: number; angle: number; wall?: Backing } {
  // a deep thing is by a wall when its back is, wherever on it the finger was
  const met = wallBy(level, at, Math.max(near, Math.min(size.d, 0.7)), { out, w: size.w })
  if (!met) return { x: mm(round(at.x)), y: mm(round(at.y)), angle }
  const against = (wall: Backing, s: number | undefined) => (s === undefined ? undefined : { ...standBy(wall, s, size.d), wall })
  const s = round(met.s, 0.05)
  const here = against(met.wall, besideDoors(level, met.wall, s, size, h))
  if (here && dist(here, at) < 1.2) return here
  // a hall may be all door on that side: it goes round the corner then, against whichever wall of that room is the nearest
  const f = frame(met.wall)
  const room = roomsAt(level, add(fromFace(f, met.s), mul(f.n, met.wall.thickness / 2 + 0.1)))[0]
  const others = (room ? roomSides(room) : []).flatMap((side) => {
    const k = Math.max(0, Math.min(dist(side.a, side.b), toFace(frame(side), at).s))
    const wall = backing(level, side, k, size.w)
    const to = wall && dist(side.a, side.b) > size.w + wall.thickness && against(wall, besideDoors(level, wall, round(k, 0.05), size, h))
    return to ? [to] : []
  })
  return others.sort((a, b) => dist(a, at) - dist(b, at))[0] ?? here ?? against(met.wall, keptOff(level, met.wall, s, size.w))!
}

type Laid = Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle'>
const fronts = new WeakMap<Level, WeakMap<Laid, number>>()
/**
 * Which way round a piece of equipment stands that does not say: its front away from the nearest wall, or else into the room. Only its
 * footprint was drawn on the plan, so it may be either way round in that; a square one can face any of four ways. How far it is turned
 * for that in 3D from the way its angle says.
 */
export const frontOf = (l: Level, a: Laid): number => kept(kept(fronts, l, () => new WeakMap<Laid, number>()), a, () => front(l, a))
function front(l: Level, a: Laid): number {
  const square = Math.abs(a.w - a.d) < 0.15 * Math.max(a.w, a.d)
  const room = roomsAt(l, v(a.x, a.y))[0]
  const mid = room && room.poly.reduce((m, q) => v(m.x + q.x / room.poly.length, m.y + q.y / room.poly.length), v(0, 0))
  const walls = levelWalls(l)
  let best = { turn: 0, k: -Infinity }
  for (const quarter of square ? [0, 2, 1, 3] : [0, 2]) {
    // the way its front would look on plan: straight down the page before it is turned
    const at = a.angle + Math.PI / 2 - (quarter * Math.PI) / 2
    const n = v(Math.cos(at), Math.sin(at))
    const deep = (quarter % 2 ? a.w : a.d) / 2
    const near = (side: number) => walls.reduce((m, w) => Math.min(m, closestOnSeg(v(a.x + n.x * side * deep, a.y + n.y * side * deep), w.a, w.b).d - w.thickness / 2), 2)
    // a wall close at its back is a good sign, one in front of it a bad one; failing both, it looks to the middle of the room
    const inward = mid ? ((mid.x - a.x) * n.x + (mid.y - a.y) * n.y) / 20 : 0
    const k = Math.min(1, near(1)) - Math.min(1, near(-1)) + Math.max(-0.2, Math.min(0.2, inward))
    if (k > best.k + 1e-6) best = { turn: (quarter * Math.PI) / 2, k }
  }
  return best.turn
}

/** A thing with its front where its angle says, just as it is drawn. One that says it already, or is out of the library, is itself; of another a quarter turn round, what was its width is its depth. */
export function asDrawn(l: Level, a: Asset): Asset {
  if (a.front || a.lib) return a
  const round = frontOf(l, a)
  const [w, d] = Math.round(round / (Math.PI / 2)) % 2 ? [a.d, a.w] : [a.w, a.d]
  return { ...a, w, d, angle: a.angle - round, front: true }
}

/** Where a thing that is to be another size has its middle then: its back stays against the wall that it is against, and it is its front that comes further out. */
export function resized(l: Level, a: Asset, size: { w: number; d: number }): Vec2 {
  const is = asDrawn(l, a)
  const met = wallBy(l, a, is.d / 2 + 0.06, { out: looksAlong(is), w: size.w })
  if (!met || Math.abs(met.gap - is.d / 2) > 0.06) return v(a.x, a.y)
  const { x, y } = standBy(met.wall, keptOff(l, met.wall, met.s, size.w), size.d)
  return v(x, y)
}

// ───────────────────────── The ground a thing takes up ─────────────────────────

type Footed = Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle'>

/** Whether it is up at the ceiling and not on the floor: a camera, and not a wardrobe that goes all the way up. */
export const hangs = (a: Pick<Asset, 'h' | 'ht'>, level: Pick<Level, 'height'>): boolean => a.h > 1.4 && a.h + a.ht > level.height - 0.25

/** The way a thing looks on the plan: out of its front. */
export const looksAlong = (a: Pick<Asset, 'angle'>): Vec2 => v(-Math.sin(a.angle), Math.cos(a.angle))

/** A place on the plan as the thing has it: so far along its width from its middle, and so far out to its front. */
export function onThing(a: Footed, q: Vec2): Vec2 {
  const [c, s, x, y] = [Math.cos(a.angle), Math.sin(a.angle), q.x - a.x, q.y - a.y]
  return v(x * c + y * s, y * c - x * s)
}

/**
 * A thing as somebody has it who looks at a wall: its middle so far along the wall and so far out from the middle of it, and how far along
 * and out it goes, turned as it is. `square`: it has its back to this wall, and it is its front that is seen.
 */
export function byWall(f: Frame, a: Footed): { s: number; off: number; wide: number; deep: number; square: boolean } {
  const [c, k] = [Math.cos(a.angle) * f.d.x + Math.sin(a.angle) * f.d.y, Math.abs(Math.cos(a.angle) * f.d.y - Math.sin(a.angle) * f.d.x)]
  return { ...toFace(f, a), wide: a.w * Math.abs(c) + a.d * k, deep: a.w * k + a.d * Math.abs(c), square: c > 0.99 }
}

/** The four corners of a thing on the plan: its back left as it is seen from its front, and round from there. */
export function footprint(a: Footed): Vec2[] {
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => v(a.x + (i * a.w * c - j * a.d * s) / 2, a.y + (i * a.w * s + j * a.d * c) / 2))
}

type Held = Pick<Asset, 'buildingId' | 'levelId' | 'x' | 'y' | 'w' | 'd' | 'h' | 'angle'>
/** What is stood on a thing goes where that goes, and round with it, to another floor as well. `was`: how it was before, with `on` standing on it. */
export function takeAlong(p: Project, was: Held, now: Held, on: readonly Asset[]) {
  const [c, s] = [Math.cos(now.angle), Math.sin(now.angle)]
  for (const a of on) {
    const q = onThing(was, a)
    shiftItem(p, 'asset', a, v(mm(now.x + q.x * c - q.y * s), mm(now.y + q.x * s + q.y * c)))
    const turned = a.angle + now.angle - was.angle
    Object.assign(a, { h: mm(a.h + now.h - was.h), angle: turned - Math.round(turned / (2 * Math.PI)) * 2 * Math.PI, buildingId: now.buildingId, levelId: now.levelId })
  }
}

/** What is stood on a thing, and what is stood on that. The thing can be as thin as a shelf or a worktop. */
export function stoodOn(p: Pick<Project, 'assets' | 'lib'>, id: ID): Asset[] {
  const out: Asset[] = []
  const seen = new Set<ID>([id])
  const go = (a: Asset) => {
    for (const x of p.assets) {
      if (seen.has(x.id) || x.levelId !== a.levelId || x.pointId || x.boardId || x.h <= a.h + Math.min(0.08, a.ht / 2) || x.h > a.h + a.ht + 0.03 || !under(a, x)) continue
      const t = libOf(p, x.lib)
      // what hangs on the wall behind a desk is not on the desk, whatever height it is at; nor is a worktop that lies over a row of units, though an oven is in the one that it is in
      if (t?.spec.t === 'model' ? t.spec.stands === 'wall' || t.spec.stands === 'ceiling' || (t.spec.h === x.h && x.h + x.ht > a.h + a.ht - 0.01) : !x.lib) continue
      seen.add(x.id)
      out.push(x)
      go(x)
    }
  }
  const a = p.assets.find((x) => x.id === id)
  if (a) go(a)
  return out
}

/** What stood on a thing that is taken away comes down: onto what is under it, as the units under a worktop are, or to the floor where a shelf had nothing under it. */
export function letDown(p: Pick<Project, 'assets' | 'lib'>, was: Asset, on: readonly Asset[]) {
  const low = Math.min(...on.map((a) => a.h))
  const gone = new Set([was.id, ...on.map((a) => a.id)])
  const holds = (x: Asset) => {
    const spec = libOf(p, x.lib)?.spec
    // what the thing itself lay on holds the rest as well, whether or not it has a top of its own
    return Math.abs(x.h + x.ht - was.h) < 0.02 || (spec?.t === 'model' && !!spec.top)
  }
  const below = p.assets.filter((x) => !gone.has(x.id) && x.levelId === was.levelId && x.ht > 0 && x.h + x.ht <= was.h + 0.02 && holds(x))
  for (const a of on) a.h = mm(Math.max(0, ...below.filter((x) => under(x, a)).map((x) => x.h + x.ht)) + a.h - low)
}

/** Whether a place on the plan is on the ground that a thing takes up. `over`: that much round it as well. */
export function under(a: Footed, q: Vec2, over = 0): boolean {
  const at = onThing(a, q)
  return Math.abs(at.x) <= a.w / 2 + over && Math.abs(at.y) <= a.d / 2 + over
}
