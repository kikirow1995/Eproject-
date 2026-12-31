// Walls that are glass, and what can be fixed to them; and rooms that are open right up to the roof over them: a conservatory, a carport,
// an extension that is roofed in glass. There is no ceiling in those, no attic over them, and nothing to run a cable on or to hide one in.

import type { Building, ID, Level, Room, Vec2, WallMake } from '../model/types'
import { add, closestOnSeg, dist, dot, lerp, levelWalls, mul, nearestWall, norm, roomsAt, sub, v, type Length, type WallSeg } from './geom'
import { clearRoof, postsOf } from './oneroof'
import { inRegions, roomMiddle, roomsIn, type Region } from './regions'
import { roofForm, type RoofPart } from './roof'
import { slopeOver } from './roofwindows'
import { kept } from './still'

/** How high the wall goes up that glass stands on: none of it may be more than the storey. */
export const lowWall = (make: WallMake, height: number): number => Math.max(0, Math.min(make.dwarf ?? 0, height))
/** And where the top of the glass is. */
export const glassTop = (make: WallMake, height: number): number => Math.max(lowWall(make, height) + 0.3, Math.min(make.tall ?? height, height + 3))

// ───────────────────────── Corners ─────────────────────────

/**
 * How far past each end of a wall it goes to close the corner, against how thick it is: as far as half its thickness where two meet
 * square, and less where they meet at a slant, or the end of the one would stand out of the face of the other. The side of a bay does
 * that to the wall of the house, which goes straight on from there both ways.
 */
export function mitres(walls: WallSeg[], w: WallSeg): Length {
  const at = (q: Vec2, away: Vec2): number => {
    const ways = walls.flatMap((x) => {
      if (x === w) return []
      const on = norm(sub(x.b, x.a))
      if (dist(x.a, q) < 0.012) return [on]
      if (dist(x.b, q) < 0.012) return [mul(on, -1)]
      return closestOnSeg(q, x.a, x.b).d < 0.012 ? [on, mul(on, -1)] : []
    })
    if (ways.length !== 1 && !(ways.length === 2 && dot(ways[0], ways[1]) < -0.999)) return 1
    const turn = Math.min(...ways.map((d) => Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(q, away)), d))))))
    return Math.max(0.1, Math.min(1, Math.tan(turn / 2)))
  }
  return [at(w.a, w.b), at(w.b, w.a)]
}
/** That for those of the walls of a storey which are glass, or came off the shelf. What somebody drew is as it always was. */
export function mitred(l: Level, walls: WallSeg[]): (w: WallSeg) => Length {
  const shelved = l.rooms.filter((r) => r.built && !r.open)
  return (w) => (w.make || shelved.some((r) => r.poly.some((c, k) => closestOnSeg(lerp(w.a, w.b, 0.5), c, r.poly[(k + 1) % r.poly.length]).d < 0.02)) ? mitres(walls, w) : [1, 1])
}
const drawn = new WeakMap<Level, WallSeg[]>()
/** The walls of a storey for a plan, where each is drawn as a line with a square end that goes on by half of how thick it is. */
export const wallsDrawn = (l: Level): WallSeg[] =>
  kept(drawn, l, () => {
    const walls = levelWalls(l)
    if (!l.rooms.some((r) => r.built && !r.open)) return walls
    const past = mitred(l, walls)
    return walls.map((w) => {
      const [m, n] = past(w).map((x) => ((1 - x) * w.thickness) / 2)
      if (m < 1e-6 && n < 1e-6) return w
      const d = norm(sub(w.b, w.a))
      return { ...w, a: add(w.a, mul(d, m)), b: sub(w.b, mul(d, n)) }
    })
  })

// ───────────────────────── Glass ─────────────────────────

/** The walls of a storey that are glass: none at all, and nothing worked out for it, where nobody has said that anything is. */
export const glassWalls = (l: Level): WallSeg[] => (l.rooms.some((r) => r.make) || l.walls?.some((w) => w.make) ? levelWalls(l).filter((w) => w.make) : [])

/** Glass as it is drawn on a plan: each run of it as one line, corners and all, and how thick that is. One that comes round to where it started is closed. */
export function glassRuns(walls: WallSeg[]): { pts: Vec2[]; t: number; closed: boolean }[] {
  const left = walls.filter((w) => w.make)
  const out: ReturnType<typeof glassRuns> = []
  for (let w = left.shift(); w; w = left.shift()) {
    const [pts, t] = [[w.a, w.b], w.thickness]
    for (const end of [0, 1])
      for (;;) {
        const tip = end ? pts[pts.length - 1] : pts[0]
        const met = left.filter((x) => Math.abs(x.thickness - t) < 1e-3 && (dist(x.a, tip) < 0.012 || dist(x.b, tip) < 0.012))
        if (met.length !== 1) break
        left.splice(left.indexOf(met[0]), 1)
        const next = dist(met[0].a, tip) < 0.012 ? met[0].b : met[0].a
        if (end) pts.push(next)
        else pts.unshift(next)
      }
    const closed = pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 0.012
    out.push({ pts: closed ? pts.slice(1) : pts, t, closed })
  }
  return out
}

/** About how far it is from one bar to the next, where nobody has said. */
const PANE = 0.7
/** How many panes there are in a length of it. */
export const panesIn = (L: number, make: WallMake | undefined): number => Math.max(1, Math.round(L / Math.max(0.3, make?.pane ?? PANE)))
/** Where a line on plan is inside an area, as distances along it from the first of its two places. */
export function runsIn(reg: Region[], a: Vec2, d: Vec2): Length[] {
  const across = (q: Vec2) => (q.x - a.x) * -d.y + (q.y - a.y) * d.x
  const cuts = reg.flatMap((r) =>
    r.flatMap((ring) =>
      ring.flatMap((p, i) => {
        const q = ring[(i + 1) % ring.length]
        const [s, t] = [across(p), across(q)]
        return s > 0 === t > 0 ? [] : [(p.x + ((q.x - p.x) * s) / (s - t) - a.x) * d.x + (p.y + ((q.y - p.y) * s) / (s - t) - a.y) * d.y]
      }),
    ),
  )
  cuts.sort((p, q) => p - q)
  return cuts.flatMap((c, i): Length[] => (i % 2 === 0 && cuts[i + 1] - c > 0.03 ? [[c, cuts[i + 1]]] : []))
}

/** A low wall is of use to fix things to from this height up, and they go no nearer to the glass than this. */
const CARRIES = 0.25
const CLEAR = 0.1
/** How high up something can be fixed to a wall: as high as anybody likes, but for one of glass, where it is as far as the glass starts. */
export const solidTo = (w: WallSeg, height: number): number => (w.make ? lowWall(w.make, height) : Infinity)

type On = NonNullable<ReturnType<typeof nearestWall>>
/**
 * What takes the weight of something that is to go at a height on a wall. A wall does, wherever it is asked for. Glass does not: it goes on
 * the low wall under that, as high as there is wall, and where the glass comes down to the floor on the nearest wall there is.
 */
export function holding(walls: WallSeg[], on: On, q: Vec2, h: number, height: number): { on: On; h: number } {
  const most = solidTo(on.wall, height)
  if (h <= most - CLEAR) return { on, h }
  if (most >= CARRIES) return { on, h: Math.round((most - CLEAR) * 100) / 100 }
  const other = nearestWall(walls.filter((w) => solidTo(w, height) >= CARRIES), q)
  return other ? { on: other, h: Math.min(h, Math.max(0.1, solidTo(other.wall, height) - CLEAR)) } : { on, h }
}

/** Where something goes that has been given a place on a wall already: there, unless that is on glass. */
export function offGlass<T extends Vec2 & { h: number; angle: number }>(l: Level, at: T): T {
  if (!glassWalls(l).length) return at
  const walls = levelWalls(l)
  const near = nearestWall(walls, at, 0.3)
  if (!near?.wall.make) return at
  // which side of a wall something on the middle of it is on is said by the way that it looks
  const { on, h } = holding(walls, near, v(at.x + Math.cos(at.angle) * 0.1, at.y + Math.sin(at.angle) * 0.1), at.h, l.height)
  return on === near ? { ...at, h } : { ...at, x: on.pt.x, y: on.pt.y, h, angle: Math.atan2(on.normal.y, on.normal.x) }
}

const seen = new WeakMap<Building, Map<ID, RoofPart | undefined>>()
/** Nearly every building has nothing of the kind, and is asked about often: no roof is worked out for that. */
const any = (b: Building) => clearRoof(b.roof) || !!b.roofParts?.some((x) => clearRoof(x.roof))
const lit = (b: Building) => !!b.roof?.lantern || !!b.roofParts?.some((x) => x.roof.lantern) || b.levels.some((l) => l.rooms.some((r) => r.roof?.lantern))
/** Where glass stands up out of the flat roof over a storey, on plan: it is open up to that from the room below. */
export const lanternsOver = (b: Building, l: Level): Vec2[][] => (lit(b) ? (roofForm(b)?.parts ?? []).flatMap((x) => (x.lantern !== undefined && x.levelId === l.id ? [x.area[0]] : [])) : [])
/** What the walls are made of that a part of a roof stands on, where they are glass: those of the room that it is over, or under the one roof of a greenhouse those of everything there is on that floor. */
export function makeUnder(b: Building, x: Pick<RoofPart, 'room' | 'levelId'>): WallMake | undefined {
  const rooms = b.levels.find((l) => l.id === x.levelId)?.rooms.filter((r) => (x.room ? r.id === x.room : !r.open && r.source !== 'zone')) ?? []
  return rooms.every((r) => r.make) ? rooms[0]?.make : undefined
}
/** What there is on a plan of a roof that nothing closes in under: the posts that it stands on. And the lines of a lantern in a flat one, which is looked up into. */
export function overheadOf(b: Building, l: Level): { posts: Vec2[]; lines: Vec2[][] } | undefined {
  const posts = l.rooms.flatMap((r) => (r.open && r.roof ? postsOf(l, r) : []))
  const form = lit(b) ? roofForm(b) : undefined
  const lines = form?.faces.flatMap((f) => (form.parts[f.part].lantern !== undefined && form.parts[f.part].levelId === l.id ? [f.pts.map(({ x, y }) => ({ x, y }))] : [])) ?? []
  return posts.length || lines.length ? { posts, lines } : undefined
}
/** Whether there may be a room in a building that is open up to its roof. */
export const mayOpen = (b: Building): boolean => any(b) || lit(b) || b.levels.some((l) => l.rooms.some((r) => r.roof))

/** The roof that a room is open up to, or nothing where it has a ceiling. */
export function openRoof(b: Building, l: Level, r: Room): RoofPart | undefined {
  if (l.attic || r.source === 'zone' || (!r.roof && !any(b))) return undefined
  const known = kept(seen, b, () => new Map<ID, RoofPart | undefined>())
  if (!known.has(r.id)) known.set(r.id, find(b, l, r))
  return known.get(r.id)
}

function find(b: Building, l: Level, r: Room): RoofPart | undefined {
  const form = roofForm(b)
  if (!form) return undefined
  // a porch of brick has a ceiling like any other room, and tiles over that
  if (r.roof) return r.make || r.open || clearRoof(r.roof) ? form.parts.find((x) => x.room === r.id) : undefined
  if (r.open || b.levels.some((x) => x.attic && (x.attic.over ?? form.levelId) === l.id)) return undefined
  // and so has an office that stands in a hall
  if (l.rooms.some((x) => x !== r && roomsIn(l.rooms, x).includes(r))) return undefined
  const mid = roomMiddle(l, r)
  return form.parts.find((x) => !x.room && x.lantern === undefined && x.levelId === l.id && clearRoof(x.roof) && inRegions(mid, [x.area]))
}

/** Whether a room has a roof over it that is seen through: nothing goes across above it, and it is as light and as hot in there as it is out of doors. */
export const underGlass = (b: Building, l: Level, r: Room): boolean => clearRoof(openRoof(b, l, r)?.roof)

/** How high the underside of such a roof is over the floor, at a place in the room. */
export function underRoof(b: Building, l: Level, part: RoofPart, q: Vec2): number {
  const form = roofForm(b)!
  const n = form.parts.findIndex((x) => x.key === part.key)
  const h = slopeOver(form.faces.filter((f) => f.part === n), l.id, q)?.h ?? form.flats.find((f) => f.part === n && inRegions(q, [f.region]))?.h
  return Math.max(0.05, (h ?? part.base) - l.elevation)
}

/** A wall looked at square on, from its left-hand end to its right: where it is glass, how high the solid wall is under that, how high it goes, and where the bars are. */
export interface Glazed {
  s0: number
  s1: number
  low: number
  top: number
  bars: number[]
}
export function glassAlong(l: Level, a: Vec2, b: Vec2): Glazed[] {
  const [d, L] = [norm(sub(b, a)), dist(a, b)]
  return glassWalls(l).flatMap((w) => {
    const [p, q] = [w.a, w.b].map((x) => ({ s: dot(sub(x, a), d), off: Math.abs((x.x - a.x) * -d.y + (x.y - a.y) * d.x) }))
    const [s0, s1] = [Math.max(0, Math.min(p.s, q.s)), Math.min(L, Math.max(p.s, q.s))]
    if (Math.max(p.off, q.off) > 0.05 || s1 - s0 < 0.02) return []
    const n = panesIn(dist(w.a, w.b), w.make)
    const bars = Array.from({ length: n - 1 }, (_, i) => p.s + ((q.s - p.s) * (i + 1)) / n).filter((s) => s > s0 && s < s1)
    return [{ s0, s1, low: lowWall(w.make!, l.height), top: glassTop(w.make!, l.height), bars }]
  })
}

/** How high up a wall somebody can fix something, looked at the same way: up to the glass, where there is any, and low down on what that stands on. */
export const fixesTo = (glass: Glazed[], s: number): number => {
  const on = glass.find((g) => s > g.s0 - 0.001 && s < g.s1 + 0.001)
  return on ? (on.low >= CARRIES ? on.low - CLEAR : 0) : Infinity
}

/** How high a wall goes at each distance along it, where the room there is open up to its roof: to the underside of that. Nothing, for a wall under a ceiling. `out`: it is the outside of it that is looked at. */
export function headAlong(b: Building, l: Level, w: { a: Vec2; b: Vec2; roomId?: ID; out?: boolean } | undefined): ((s: number) => number) | undefined {
  const r = w?.roomId ? l.rooms.find((x) => x.id === w.roomId) : undefined
  const part = r && openRoof(b, l, r)
  if (!w || !part) return undefined
  const d = norm(sub(w.b, w.a))
  const L = dist(w.a, w.b)
  // just inside the room, and not out under the gutter
  const by = w.out ? -0.05 : 0.05
  return (s) => {
    const t = Math.max(by * by, Math.min(L - by * by, s))
    return underRoof(b, l, part, v(w.a.x + d.x * t - d.y * by, w.a.y + d.y * t + d.x * by))
  }
}

/** How high it is over the floor to the roof at a place on a storey, where the room there is open up to that. */
export function openHead(b: Building, l: Level, q: Vec2): number | undefined {
  if (l.attic || !(l.rooms.some((r) => r.roof) || any(b) || lit(b))) return undefined
  const lantern = lit(b) ? roofForm(b)?.parts.find((x) => x.lantern !== undefined && x.levelId === l.id && inRegions(q, [x.area])) : undefined
  if (lantern) return underRoof(b, l, lantern, q)
  const r = roomsAt(l, q)[0]
  const part = r && openRoof(b, l, r)
  return part && underRoof(b, l, part, q)
}
