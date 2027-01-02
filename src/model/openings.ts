// Doors, windows and archways, and the walls they are in: keeping them on their
// wall, clear of its ends and of each other, and keeping fittings out of them.

import { closestOnSeg, dist, type Length, levelWalls, norm, roomAt, sub, v } from '../geom/geom'
import { glassWalls as glassOf, lowWall } from '../geom/glass'
import { wallRoute } from '../geom/voids'
import { hasBath } from './catalog'
import { IN_WALL } from './inwall'
import type { ID, Level, Opening, OpeningStyle, Project, RoomType, Vec2 } from './types'

export { keepOpenings } from './inwall'

/** A straight length of wall, however many stretches it is made up of. */
interface Run {
  from: Vec2
  dir: Vec2
  length: number
}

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

/** How far to the side of a line a place is. */
const offRun = (r: Run, q: Vec2) => Math.abs((q.x - r.from.x) * -r.dir.y + (q.y - r.from.y) * r.dir.x)

/** The openings in a length of wall. */
const inRun = (l: Level, r: Run, except?: ID, off = IN_WALL): { o: Opening; s: number }[] =>
  l.openings
    .filter((o) => o.id !== except && offRun(r, v(o.x, o.y)) < off && Math.abs(Math.cos(o.angle) * r.dir.x + Math.sin(o.angle) * r.dir.y) > 0.9)
    .map((o) => ({ o, s: alongRun(r, v(o.x, o.y)) }))
    .filter((x) => x.s > -x.o.width / 2 && x.s < r.length + x.o.width / 2)

/** The nearer of two first, to the millimetre: of two that come to the same it is always the same one, however the building lies on its plot. */
const nearest = (p: number, q: number) => Math.round(p * 1000) - Math.round(q * 1000)

/** The places between `lo` and `hi` that are in none of the stretches given and as near to `s` as can be, the nearest first. */
function clearPlaces(s: number, lo: number, hi: number, shut: [number, number][]): number[] {
  const at = Math.max(lo, Math.min(hi, s))
  const ok = (x: number) => x >= lo - 1e-6 && x <= hi + 1e-6 && !shut.some(([a, b]) => x > a + 1e-6 && x < b - 1e-6)
  if (ok(at)) return [at]
  return shut
    .flat()
    .filter(ok)
    .sort((a, b) => nearest(Math.abs(a - s), Math.abs(b - s)))
}
const nearestClear = (s: number, lo: number, hi: number, shut: [number, number][]): number | undefined => clearPlaces(s, lo, hi, shut)[0]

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

type At = Pick<Opening, 'x' | 'y' | 'angle'> & { kind: 'door' | 'window' }

/** The last one of its sort on this storey, or else anywhere on the job. A plain one is only like another plain one, and one of a style like one of that. */
export function lastLike(p: Pick<Project, 'buildings'>, l: Level, o: At, style?: OpeningStyle): Opening | undefined {
  const sort = sortOf(l, o)
  const last = (lv: Level) => [...lv.openings].reverse().find((x) => x.kind === o.kind && x.style === style && !x.arch && (!!style || !(x.kind === 'door' && x.width > SINGLE)) && sortOf(lv, x) === sort)
  const others = p.buildings.flatMap((b) => b.levels.filter((x) => x.id !== l.id && !x.attic))
  let like = last(l)
  for (const lv of others.reverse()) like ??= last(lv)
  return like
}

/** The size a new door or window starts at: that of the last one like it, and no taller than there is the height for. */
export function sizeLike(p: Pick<Project, 'buildings'>, l: Level, o: At): Pick<Opening, 'width' | 'height' | 'sill'> {
  const { width, sill, ...of } = lastLike(p, l, o) ?? STANDARD[o.kind]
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

// ───────────────────────── Room on a wall for a cable ─────────────────────────

/** A stretch of wall that is glass, and how high the low wall under it is. */
interface Glass {
  a: Vec2
  b: Vec2
  dwarf: number
}

/**
 * The walls of a storey that are glass. One that has been drawn says for itself what it is made of, whatever
 * room it goes round. The sides of a glass room are glass where they are outside walls: what it shares with
 * the house is the wall of the house.
 */
const glassWalls = (l: Level): Glass[] => glassOf(l).map((w) => ({ a: w.a, b: w.b, dwarf: lowWall(w.make!, l.height) }))

/** A place on a line, as near as it can be said. */
const along = (r: Run, s: number): Vec2 => v(r.from.x + r.dir.x * s, r.from.y + r.dir.y * s)

/** How much of a length of wall another one lies along, where it does. */
function overlap(r: Run, a: Vec2, b: Vec2, off: number): Length[] {
  if (offRun(r, a) > off || offRun(r, b) > off) return []
  const [p, q] = [alongRun(r, a), alongRun(r, b)].sort((x, y) => x - y)
  const [s, e] = [Math.max(0, p), Math.min(r.length, q)]
  return e - s > 0.01 ? [[s, e]] : []
}

/** How much of a length of wall is in reach of a door or a window that is in another one: one hard in the corner that the two make, or over the end of it. */
function besideOther(r: Run, o: Opening): Length[] {
  const [c, s] = [Math.cos(o.angle), Math.sin(o.angle)]
  const across = r.dir.y * c - r.dir.x * s
  // along its own wall it is in the way for as wide as it is, and that has been seen to
  if (Math.abs(across) < 0.4) return []
  const [dx, dy] = [r.from.x - o.x, r.from.y - o.y]
  const meets = (dx * s - dy * c) / across
  const u = dx * c + dy * s + meets * (r.dir.x * c + r.dir.y * s)
  return Math.abs(u) < o.width / 2 && meets > -0.2 && meets < r.length + 0.2 ? [[meets - 0.2, meets + 0.2]] : []
}

/** What a cable that goes up or down between two heights cannot cross, along a length of wall: doors and windows, and glass. `clear` is how far it keeps from that, and `nib` how near it may be in the bit of wall between a doorway and a corner. */
function inTheWay(l: Level, r: Run, lo: number, hi: number, off = IN_WALL): { from: number; to: number; clear: number; nib: number }[] {
  const there = (o: Opening) => o.sill < hi - 0.03 && o.sill + o.height > lo + 0.03
  return [
    ...inRun(l, r, undefined, off)
      .filter((x) => there(x.o))
      .map((x) => ({ from: x.s - x.o.width / 2, to: x.s + x.o.width / 2, clear: BESIDE, nib: 0.05 })),
    ...l.openings.filter(there).flatMap((o) => besideOther(r, o).map(([from, to]) => ({ from, to, clear: 0, nib: 0 }))),
    // the post at the end of a glass wall is no more of a place for one than the glass
    ...glassWalls(l).flatMap((g) => (g.dwarf < hi - 0.03 ? overlap(r, g.a, g.b, off).map(([from, to]) => ({ from, to, clear: 0.2, nib: 0.2 })) : [])),
  ]
}

/** Within this of a corner a cable in the wall is where one is looked for (522.6.202). */
export const BY_CORNER = 0.15

/** Where along a length of wall another one meets it. */
function cornersOn(l: Level, r: Run): number[] {
  const end = along(r, r.length)
  const out: number[] = []
  for (const w of levelWalls(l)) {
    const d = norm(sub(w.b, w.a))
    if (Math.abs(d.x * r.dir.x + d.y * r.dir.y) > 0.94) continue
    for (const q of [w.a, w.b]) if (offRun(r, q) < 0.12) out.push(alongRun(r, q))
    if (closestOnSeg(r.from, w.a, w.b).d < 0.12) out.push(0)
    if (closestOnSeg(end, w.a, w.b).d < 0.12) out.push(r.length)
  }
  return out.filter((s) => s > -0.12 && s < r.length + 0.12)
}

/** Whether a place on the walls of a storey is in a corner of them. */
export function inCorner(l: Level, at: Vec2): boolean {
  const r = runAt(l, at, undefined, IN_WALL + 0.01)
  const s = r && alongRun(r, at)
  return !!r && cornersOn(l, r).some((c) => Math.abs(c - s!) < BY_CORNER + 0.01)
}

/**
 * Where on a length of wall a cable can go up or down between two heights, the nearest to `s` first: clear of
 * the doors and windows, and in a corner where there is one, as that is where a cable in a wall with nothing
 * on it is looked for. `anywhere`: it is armoured, and need not be.
 */
function placesOn(l: Level, r: Run, s: number, lo: number, hi: number, anywhere: boolean): { s: number; corner: boolean }[] {
  const there = inTheWay(l, r, lo, hi)
  const shut = there.map((x) => [x.from - x.clear, x.to + x.clear] as [number, number])
  const open = (x: number) => x > 0.02 && x < r.length - 0.02 && !there.some((w) => x > w.from - w.nib + 1e-6 && x < w.to + w.nib - 1e-6)
  const corners = anywhere ? [] : cornersOn(l, r)
  if (open(s) && corners.some((c) => Math.abs(c - s) < BY_CORNER)) return [{ s, corner: true }]
  const by = corners.flatMap((c) => [c - 0.1, c + 0.1]).filter(open).sort((p, q) => nearest(Math.abs(p - s), Math.abs(q - s)))
  if (by.length) return by.map((x) => ({ s: x, corner: true }))
  const nib = Math.min(0.05, r.length / 2)
  return clearPlaces(s, nib, r.length - nib, shut).map((x) => ({ s: x, corner: false }))
}

/** Whether the wall at a place is glass at a height, and not the solid one that the glass stops against. */
export function onGlass(l: Level, at: Vec2, h: number): boolean {
  const d = glassWalls(l).reduce((m, g) => (h > g.dwarf + 0.03 ? Math.min(m, closestOnSeg(at, g.a, g.b).d) : m), IN_WALL)
  // right where the two meet it is the solid one that a thing is fixed to
  return d < IN_WALL && !levelWalls(l).some((w) => closestOnSeg(at, w.a, w.b).d < d + (w.make ? -1e-6 : 1e-6))
}

/** Whether a cable straight up or down a wall there, between two heights, goes across a door or a window, or up glass. */
export function acrossOpening(l: Level, at: Vec2, lo: number, hi: number): boolean {
  // asked for both ends of every cable, and most are nowhere near one
  if (!l.openings.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < o.width / 2 + IN_WALL) && !glassWalls(l).length) return false
  const r = runAt(l, at)
  const s = r && alongRun(r, at)
  return !!r && inTheWay(l, r, lo, hi).some((x) => s! > x.from + 1e-6 && s! < x.to - 1e-6)
}

/** Whether two places are on one straight length of wall with no door, window or glass between them at a height. */
export function clearAlong(l: Level, p: Vec2, q: Vec2, h: number): boolean {
  const r = runAt(l, p, Math.atan2(q.y - p.y, q.x - p.x))
  if (!r || offRun(r, q) > IN_WALL) return false
  const [lo, hi] = [alongRun(r, p), alongRun(r, q)].sort((x, y) => x - y)
  return lo > -0.05 && hi < r.length + 0.05 && !inTheWay(l, r, h - 0.06, h + 0.06).some((x) => x.to > lo && x.from < hi)
}

/** The way level along the walls from one place to another, or nothing where there is something in the way of it. */
export function levelWay(l: Level, p: Vec2, q: Vec2, h: number): Vec2[] | undefined {
  if (clearAlong(l, p, q, h)) return [p, q]
  const way = wallRoute(l, p, q)
  return way?.every((c, i) => !i || dist(way[i - 1], c) < 0.2 || clearAlong(l, way[i - 1], c, h)) ? way : undefined
}

/** How long a cable is from one place to another, run square to the building. */
const square = (p: Vec2, q: Vec2) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y)

/** Within this of a socket or a switch, beside the window that is over it, the cable to it is still looked for. */
export const BY_ITEM = 0.3

/**
 * Where a cable goes up or down to something on a wall that has a door or a window over or under it: clear of
 * that, and level along the wall from there. Given as the way there from the thing itself, or nothing where
 * there is no such place. Along a glass wall it goes round by the low wall under it to the nearest solid one.
 * `far`: where the cable comes from, so that it is not taken to the corner that is the longer way round.
 */
export function besideIt(l: Level, at: Vec2, h: number, lo: number, hi: number, anywhere = false, far?: Vec2): Vec2[] | undefined {
  const r = runAt(l, at)
  if (!r) return undefined
  const s = alongRun(r, at)
  const own = placesOn(l, r, s, lo, hi, true)
  const level = inTheWay(l, r, h - 0.06, h + 0.06)
  const long = (x: number) => Math.abs(x - s) + (far ? square(along(r, x), far) : 0)
  const corners = anywhere || (own.length > 0 && Math.abs(own[0].s - s) < BY_ITEM) ? [] : placesOn(l, r, s, lo, hi, false).sort((x, y) => nearest(long(x.s), long(y.s)))
  // what is in the doorway or the window itself has to come out of it whichever way it goes
  const near = [...corners, ...own].find((x) => !level.some((w) => w.to > Math.min(s, x.s) && w.from < Math.max(s, x.s))) ?? own[0]
  if (near) return [at, v(at.x + r.dir.x * (near.s - s), at.y + r.dir.y * (near.s - s))]
  if (!onGlass(l, at, hi)) return undefined
  let best: { way: Vec2[]; long: number } | undefined
  for (const w of levelWalls(l)) {
    const by: Run = { from: w.a, dir: norm(sub(w.b, w.a)), length: dist(w.a, w.b) }
    const t = by.length < 0.1 ? undefined : placesOn(l, by, alongRun(by, at), lo, hi, anywhere)[0]?.s
    if (t === undefined || (best && dist(along(by, t), at) > best.long)) continue
    const way = levelWay(l, at, along(by, t), h)
    const long = way?.reduce((m, q, i) => (i ? m + dist(way[i - 1], q) : 0), 0) ?? Infinity
    if (way && (!best || long < best.long)) best = { way, long }
  }
  return best?.way
}

/**
 * Where a cable goes right up through a storey: the corner of its walls that makes the least of a way round to
 * where it is going, `far`, and has neither a door nor a window in the way from floor to ceiling, nor is glass.
 * Of two that come to the same it is the nearer. `ok` says whether it can get there in the floor. The walls of
 * a bathroom are left alone where another is no more than a metre further. Where it could go up as it is, it
 * stays exactly there.
 */
export function upWall(l: Level, at: Vec2, far: Vec2, ok: (q: Vec2) => boolean, anywhere = false): { at: Vec2; dir: Vec2 } | undefined {
  const found: { at: Vec2; dir: Vec2; cost: number }[] = []
  for (const w of levelWalls(l)) {
    const r: Run = { from: w.a, dir: norm(sub(w.b, w.a)), length: dist(w.a, w.b) }
    if (r.length < 0.1) continue
    const s = alongRun(r, at)
    for (const x of placesOn(l, r, s, 0, l.height, anywhere)) {
      const q = Math.abs(x.s - s) < 1e-6 && offRun(r, at) < IN_WALL ? at : onRun(r, x.s)
      const wet = [-0.2, 0.2].some((o) => hasBath(roomAt(l, v(q.x - r.dir.y * o, q.y + r.dir.x * o))?.type))
      found.push({ at: q, dir: r.dir, cost: square(at, q) + square(q, far) + dist(at, q) * 0.05 + (wet ? 1 : 0) + (x.corner || anywhere ? 0 : 100) })
    }
  }
  return found.sort((p, q) => nearest(p.cost, q.cost)).find((x) => ok(x.at))
}

/**
 * Where a cable goes out through an outside wall and up or down the face of it: the nearest place to `to` on
 * the outline that is beside the doors and windows of every storey it passes, each between the heights given
 * with it, and on the side of them that it comes from. `ok` says which places are to be had before others, the
 * best of them first.
 */
export function wayOut(faces: { l: Level; lo: number; hi: number }[], outline: Vec2[], from: Vec2, to: Vec2, ok: ((q: Vec2) => boolean)[]): Vec2 | undefined {
  const all = (q: Vec2) => Math.abs(q.x - from.x) + Math.abs(q.y - from.y) + dist(q, to) * 1.5
  const found = outline.flatMap((a, i) => {
    const b = outline[(i + 1) % outline.length]
    const r: Run = { from: a, dir: norm(sub(b, a)), length: dist(a, b) }
    if (r.length < 0.01) return []
    const s0 = alongRun(r, to)
    const places = clearPlaces(s0, 0, r.length, faces.flatMap((f) => inTheWay(f.l, r, f.lo, f.hi, 0.35)).map((x) => [x.from - x.clear, x.to + x.clear]))
    const either = [places.find((s) => s <= s0), places.find((s) => s > s0)].flatMap((s) => (s === undefined ? [] : [along(r, s)]))
    return either.sort((p, q) => all(p) - all(q)).slice(0, 1)
  })
  found.sort((p, q) => {
    const d = dist(p, to) - dist(q, to)
    return Math.abs(d) < 1e-6 ? all(p) - all(q) : d
  })
  for (const good of ok) {
    const q = found.find(good)
    if (q) return q
  }
  return found[0]
}
