// Doors, windows and archways, and the walls they are in: keeping them on their
// wall, clear of its ends and of each other, and keeping fittings out of them.

import { closestOnSeg, dist, levelWalls, norm, roomAt, sub, v } from '../geom/geom'
import type { ID, Level, Opening, Project, RoomType, Vec2 } from './types'

/** A straight length of wall, however many stretches it is made up of. */
interface Run {
  from: Vec2
  dir: Vec2
  length: number
}

/** How far an opening may stand off the line of its wall and still be in it. */
const IN_WALL = 0.15

/** The whole straight length of wall at a place — of two that meet there, the one running the way of `angle`. */
function runAt(l: Level, at: Vec2, angle?: number, reach = IN_WALL): Run | undefined {
  const walls = levelWalls(l)
  let best: { a: Vec2; dir: Vec2; score: number } | undefined
  for (const w of walls) {
    const d = closestOnSeg(at, w.a, w.b).d
    if (d > reach) continue
    const dir = norm(sub(w.b, w.a))
    const along = angle === undefined ? 1 : Math.abs(Math.cos(angle) * dir.x + Math.sin(angle) * dir.y)
    const score = along - d * 0.01
    if (!best || score > best.score) best = { a: w.a, dir, score }
  }
  if (!best) return undefined
  const { a, dir } = best
  const on = (q: Vec2) => ({ s: (q.x - a.x) * dir.x + (q.y - a.y) * dir.y, off: Math.abs((q.x - a.x) * -dir.y + (q.y - a.y) * dir.x) })
  const spans = walls
    .map((w) => [on(w.a), on(w.b)] as const)
    .filter(([p, q]) => p.off < 0.02 && q.off < 0.02)
    .map(([p, q]) => [Math.min(p.s, q.s), Math.max(p.s, q.s)] as [number, number])
    .sort((p, q) => p[0] - q[0])
  const here = on(at).s
  let cur: [number, number] | undefined
  for (const sp of spans) {
    if (cur && sp[0] <= cur[1] + 0.02) cur[1] = Math.max(cur[1], sp[1])
    else {
      if (cur && here <= cur[1] + 0.02) break
      cur = [...sp]
    }
  }
  if (!cur) return undefined
  return { from: v(a.x + dir.x * cur[0], a.y + dir.y * cur[0]), dir, length: cur[1] - cur[0] }
}

const alongRun = (r: Run, q: Vec2) => (q.x - r.from.x) * r.dir.x + (q.y - r.from.y) * r.dir.y
const onRun = (r: Run, s: number): Vec2 => v(Math.round((r.from.x + r.dir.x * s) * 1000) / 1000, Math.round((r.from.y + r.dir.y * s) * 1000) / 1000)

/** The openings in a length of wall. */
const inRun = (l: Level, r: Run, except?: ID): { o: Opening; s: number }[] =>
  l.openings
    .filter((o) => o.id !== except && Math.abs((o.x - r.from.x) * -r.dir.y + (o.y - r.from.y) * r.dir.x) < IN_WALL && Math.abs(Math.cos(o.angle) * r.dir.x + Math.sin(o.angle) * r.dir.y) > 0.9)
    .map((o) => ({ o, s: alongRun(r, v(o.x, o.y)) }))
    .filter((x) => x.s > -x.o.width / 2 && x.s < r.length + x.o.width / 2)

/** The nearest place to `s` between `lo` and `hi` that is in none of the stretches given. */
function nearestClear(s: number, lo: number, hi: number, shut: [number, number][]): number | undefined {
  const at = Math.max(lo, Math.min(hi, s))
  const ok = (x: number) => x >= lo - 1e-6 && x <= hi + 1e-6 && !shut.some(([a, b]) => x > a + 1e-6 && x < b - 1e-6)
  if (ok(at)) return at
  return shut
    .flat()
    .filter(ok)
    .sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0]
}

/**
 * Where a door or window goes, asked for at a place on a wall: all of it on the
 * wall, never wider than the wall is long, and beside any other that is at the same
 * height rather than over it. Where there is no gap it would go in, it is put where
 * it was asked for.
 */
export function fitOpening(l: Level, o: Pick<Opening, 'x' | 'y' | 'angle' | 'width' | 'height' | 'sill'> & { id?: ID }): Pick<Opening, 'x' | 'y' | 'angle' | 'width'> {
  const r = runAt(l, v(o.x, o.y), o.angle)
  if (!r || r.length < 0.05) return { x: o.x, y: o.y, angle: o.angle, width: o.width }
  const width = Math.min(o.width, Math.round(r.length * 1000) / 1000)
  // a nib at the corner where there is the room for one
  const nib = Math.max(0, Math.min(0.1, (r.length - width) / 2))
  const lo = width / 2 + nib
  const hi = r.length - width / 2 - nib
  const shut = inRun(l, r, o.id)
    .filter((x) => x.o.sill < o.sill + o.height - 0.01 && x.o.sill + x.o.height > o.sill + 0.01)
    .map((x) => [x.s - (x.o.width + width) / 2, x.s + (x.o.width + width) / 2] as [number, number])
  const s0 = alongRun(r, v(o.x, o.y))
  const s = nearestClear(s0, lo, hi, shut) ?? Math.max(lo, Math.min(hi, s0))
  return { ...onRun(r, s), angle: keepWay(o.angle, r.dir), width }
}

/** The way a wall runs, taken in whichever direction is nearer to how the opening already faces: its hinges stay where they are. */
function keepWay(angle: number, dir: Vec2): number {
  const flip = Math.cos(angle) * dir.x + Math.sin(angle) * dir.y < -1e-9
  return Math.atan2(flip ? -dir.y : dir.y, flip ? -dir.x : dir.x)
}

const STANDARD = { door: { width: 0.76, height: 2, sill: 0 }, window: { width: 1.2, height: 1.2, sill: 0.9 } }
/** Wider than this it is patio doors or a garage door, and the next one is not like it. */
const SINGLE = 1.25
const WET = new Set<RoomType>(['bathroom', 'ensuite', 'wc'])

/** Doors out of doors are not the size of those between rooms, and nor are bathroom windows that of the rest. */
function sortOf(l: Level, o: Pick<Opening, 'kind' | 'x' | 'y' | 'angle'>): boolean {
  const n = v(-Math.sin(o.angle) * 0.3, Math.cos(o.angle) * 0.3)
  const sides = [roomAt(l, v(o.x + n.x, o.y + n.y)), roomAt(l, v(o.x - n.x, o.y - n.y))].filter((r) => r && !r.open)
  return o.kind === 'door' ? sides.length > 1 : sides.some((r) => WET.has(r!.type))
}

/** The size a new door or window starts at: that of the last one of its sort on this storey, or else anywhere on the job; and no taller than there is the height for. */
export function sizeLike(p: Pick<Project, 'buildings'>, l: Level, o: Pick<Opening, 'x' | 'y' | 'angle'> & { kind: 'door' | 'window' }): Pick<Opening, 'width' | 'height' | 'sill'> {
  const sort = sortOf(l, o)
  const last = (lv: Level) => [...lv.openings].reverse().find((x) => x.kind === o.kind && !(x.kind === 'door' && x.width > SINGLE) && sortOf(lv, x) === sort)
  const others = p.buildings.flatMap((b) => b.levels.filter((x) => x.id !== l.id && !x.attic))
  let like = last(l)
  for (const lv of others.reverse()) like ??= last(lv)
  const { width, sill, ...of } = like ?? STANDARD[o.kind]
  const height = Math.min(of.height, l.height - 0.05)
  return { width, height, sill: Math.max(0, Math.min(sill, l.height - 0.05 - height)) }
}

/** The opening a place on a wall falls within, if it does. */
export function openingAt(l: Level, at: Vec2, h?: number): Opening | undefined {
  const r = runAt(l, at)
  if (!r) return undefined
  const s = alongRun(r, at)
  return inRun(l, r).find((x) => Math.abs(x.s - s) < x.o.width / 2 && (h === undefined || (h > x.o.sill && h < x.o.sill + x.o.height)))?.o
}

/** How far from the edge of a door or a window something is fitted that would otherwise have been in it. */
const BESIDE = 0.15

/** Where something fixed to a wall at a height goes: beside a doorway or a window, not in it. */
export function clearOfOpenings(l: Level, at: Vec2, h: number, kind?: string): Vec2 {
  // a fan is let into the glass
  if (kind === 'extractor' || !openingAt(l, at, h)) return at
  const r = runAt(l, at)!
  const s = alongRun(r, at)
  const shut = inRun(l, r)
    .filter((x) => h > x.o.sill && h < x.o.sill + x.o.height)
    .map((x) => [x.s - x.o.width / 2 - BESIDE, x.s + x.o.width / 2 + BESIDE] as [number, number])
  const to = nearestClear(s, Math.min(0.05, r.length / 2), Math.max(r.length - 0.05, r.length / 2), shut)
  return to === undefined ? at : onRun(r, to)
}

/** Make a change to the walls of a storey, and take out the doors and windows it leaves with no wall round them. */
export function keepOpenings(l: Level, edit: () => void) {
  const inWall = () => {
    const walls = levelWalls(l)
    return new Set(l.openings.filter((o) => walls.some((w) => dist(w.a, w.b) > 0.01 && closestOnSeg(v(o.x, o.y), w.a, w.b).d < IN_WALL)).map((o) => o.id))
  }
  const before = inWall()
  edit()
  if (!before.size) return
  const after = inWall()
  // one that had no wall to begin with was put there, or left there, some other way: it is not this change's to remove
  if ([...before].some((id) => !after.has(id))) l.openings = l.openings.filter((o) => !before.has(o.id) || after.has(o.id))
}
