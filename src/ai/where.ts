// Finding the place that is meant: the wall along the top of the Kitchen, a metre and a half from its left-hand end; the
// wall between the Hall and the Kitchen; the side of the Living room that is an outside wall.

import { dist, roomAt, v } from '../geom/geom'
import { frame, fromFace, roomSides, toFace, type Frame } from '../model/faces'
import { plural } from '../model/ops'
import type { Board, Circuit, Level, Opening, Project, Room, Vec2 } from '../model/types'
import type { Side } from './plan'

/** Which side of its room a wall is, as it is drawn. One at a slant is on the side that it is nearest to being. */
export const sideOfRoom = (f: Frame): Side => (Math.abs(f.n.y) >= Math.abs(f.n.x) ? (f.n.y > 0 ? 'top' : 'bottom') : f.n.x > 0 ? 'left' : 'right')

export const wallsOf = (r: Room): Frame[] => roomSides(r).map(frame)

/** A length of one of a room's walls. */
export interface Stretch {
  f: Frame
  s0: number
  s1: number
}

export const nameKey = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** The room that goes by a name, however it was written: the very name first, then one that is alone in having it as part of its name. */
export function roomNamed(l: Level, name: string): Room | undefined {
  const k = nameKey(name)
  const same = l.rooms.filter((r) => nameKey(r.name) === k)
  if (same.length) return same[0]
  const like = l.rooms.filter((r) => nameKey(r.name).includes(k) || k.includes(nameKey(r.name)))
  return like.length === 1 ? like[0] : undefined
}

/** The lengths of wall that two rooms have between them. A room built inside another has all of its walls between them that are not the other's own. */
export function between(l: Level, a: Room, b: Room): Stretch[] {
  const shared = (x: Room, y: Room) =>
    wallsOf(x).flatMap((f) =>
      wallsOf(y).flatMap((g): Stretch[] => {
        const [p, q] = [toFace(f, g.a), toFace(f, g.b)]
        // the same line, and seen from the other side of it
        if (Math.abs(p.off) > 0.06 || Math.abs(q.off) > 0.06 || f.n.x * g.n.x + f.n.y * g.n.y > -0.9) return []
        const [s0, s1] = [Math.max(0, Math.min(p.s, q.s)), Math.min(f.L, Math.max(p.s, q.s))]
        return s1 - s0 > 0.3 ? [{ f, s0, s1 }] : []
      }),
    )
  const side = shared(a, b)
  if (side.length) return side
  const within = (x: Room, y: Room) => wallsOf(x).flatMap((f): Stretch[] => (roomAt(l, fromFace({ ...f, a: v(f.a.x - f.n.x * 0.3, f.a.y - f.n.y * 0.3) }, f.L / 2))?.id === y.id ? [{ f, s0: 0, s1: f.L }] : []))
  return [...within(a, b), ...within(b, a)]
}

/** The lengths of a room's walls that have nothing built on the other side of them. */
export function outsideOf(l: Level, r: Room): Stretch[] {
  return wallsOf(r).flatMap((f) => {
    const out: Stretch[] = []
    const n = Math.max(1, Math.round(f.L / 0.05))
    let from: number | undefined
    for (let i = 0; i <= n; i++) {
      const s = ((i + 0.5) / n) * f.L
      const q = fromFace(f, s)
      const beyond = i < n ? l.rooms.find((x) => !x.open && x.source !== 'zone' && x.id !== r.id && holds(x, v(q.x - f.n.x * 0.3, q.y - f.n.y * 0.3))) : r
      if (!beyond) from ??= s - f.L / n / 2
      else if (from !== undefined) {
        const to = (i / n) * f.L
        if (to - from > 0.3) out.push({ f, s0: from, s1: to })
        from = undefined
      }
    }
    return out
  })
}
const holds = (r: Room, q: Vec2) => {
  let inside = false
  for (let i = 0, j = r.poly.length - 1; i < r.poly.length; j = i++) {
    const [a, b] = [r.poly[i], r.poly[j]]
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** A place on one of a room's walls: the nearest to `at`; or so far along the wall on that side, from the left-hand or the top end of the room. */
export function onWall(r: Room, want: { wall?: Side; along?: number; at?: Vec2 }): { f: Frame; s: number } | undefined {
  const walls = wallsOf(r).filter((f) => !want.wall || sideOfRoom(f) === want.wall)
  if (!walls.length) return undefined
  const near = (q: Vec2) => {
    const all = walls.map((f) => {
      const t = toFace(f, q)
      const s = Math.max(0, Math.min(f.L, t.s))
      return { f, s, d: dist(fromFace(f, s), q) }
    })
    return all.reduce((m, x) => (x.d < m.d ? x : m))
  }
  if (want.at) return near(want.at)
  if (!want.wall) return undefined
  const long = walls.reduce((m, f) => (f.L > m.L ? f : m))
  if (want.along === undefined) return { f: long, s: long.L / 2 }
  const [x0, y0] = [Math.min(...r.poly.map((q) => q.x)), Math.min(...r.poly.map((q) => q.y))]
  const across = want.wall === 'top' || want.wall === 'bottom'
  // of two walls on the one side, the one that comes that far along; and of two that do, the longer
  const reach = walls
    .map((f) => {
      const c = across ? x0 + want.along! : y0 + want.along!
      const [p, q] = across ? [f.a.x, f.b.x] : [f.a.y, f.b.y]
      const t = Math.abs(q - p) < 1e-6 ? 0.5 : (c - p) / (q - p)
      const s = Math.max(0, Math.min(1, t)) * f.L
      return { f, s, miss: Math.abs(t - s / f.L) * f.L }
    })
    .sort((a, b) => (Math.abs(a.miss - b.miss) > 0.01 ? a.miss - b.miss : b.f.L - a.f.L))
  return { f: reach[0].f, s: reach[0].s }
}

/** Which way a wall runs, for what is let into it: left to right across the page, or down it. */
export function runOf(f: Frame): number {
  let a = Math.atan2(f.d.y, f.d.x)
  if (a > Math.PI / 2 + 1e-6) a -= Math.PI
  if (a <= -Math.PI / 2 + 1e-6) a += Math.PI
  return Math.abs(a) < 1e-9 ? 0 : a
}

/** The openings in the line of a wall, by how far along it each is. */
export const openingsIn = (l: Level, f: Frame): { o: Opening; s: number }[] =>
  l.openings.flatMap((o) => {
    const q = toFace(f, v(o.x, o.y))
    return Math.abs(q.off) < 0.16 && q.s > -o.width / 2 && q.s < f.L + o.width / 2 ? [{ o, s: q.s }] : []
  })

/** The boards that a circuit goes to. */
export const goesTo = (p: Project, c: Circuit): Board[] => p.boards.filter((b) => b.fedBy === c.id)

/** What is on a circuit, in a word or two: how many things, and the boards that it goes to. A sub-main has nothing else on it. */
export function whatIsOn(p: Project, c: Circuit): string {
  const to = goesTo(p, c)
  const n = p.points.filter((x) => x.circuitId === c.id).length
  return [...(n || !to.length ? [plural(n, 'item')] : []), ...to.map((b) => `goes to ${b.name}`)].join(', ')
}
