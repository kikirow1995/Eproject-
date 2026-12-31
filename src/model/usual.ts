// The points a room usually has, put in together: the sockets for a living room of its size, a light with
// its switch beside the door, an alarm in the hall. What the room has already is counted, and nothing goes in
// a doorway, over a window or behind a door. A list is only a start: what somebody changes on it is kept, and
// that is what the next room of the kind is given.

import { headAt } from '../geom/attic'
import { hungOn, PAIR } from '../geom/doors'
import { bbox, closestOnSeg, dist, dot, interiorPoint, levelBelow, levelWalls, pointInPoly, polyArea, roomAt, roomForItem, stairCount, stairLayout, stairRise, v } from '../geom/geom'
import { glassWalls, solidTo } from '../geom/glass'
import { floorArea } from '../geom/regions'
import { stairWells } from '../geom/stairs'
import { placeAuto } from './auto'
import { POINT_KIND, POINT_KINDS, pointKind } from './catalog'
import { faceAngle, faceOpenings, frame, fromFace, onFace, roomSides, toFace, type Frame } from './faces'
import { count, said } from './included'
import { swings } from './openstyles'
import { addPoint, inWords } from './ops'
import { headOver } from './place'
import type { Board, Building, ID, Level, Opening, Placed, Point, Project, Room, RoomType, Settings, Vec2 } from './types'

/** How many: in a room up to 12 m², up to 25 m² and over that; one for every so many square metres; or as many as make rows about this far apart. */
type Many = number | [number, number, number] | { per: number; least?: number } | { apart: number }

/** One line of the list a room starts with. `off`: offered, but only put in if it is ticked. */
interface Start {
  kind: string
  n: Many
  h?: number
  off?: boolean
}

const some = (kind: string, n: Many = 1, more: Omit<Start, 'kind' | 'n'> = {}): Start => ({ kind, n, ...more })
const OFF = { off: true }
/** Over a worktop or a bench. */
const TOP = { h: 1.1 }

const PLAIN = [some('socket2', [3, 4, 5]), some('light', [1, 1, 2]), some('switch1')]
const BATH = [some('downlight', { apart: 1.3 }), some('pull-cord'), some('extractor'), some('fan-isolator'), some('shaver', 1, OFF), some('towel-rail', 1, OFF)]

/** At home, and anywhere that has no list of its own at work. Rooms that are not here are out of doors. */
const HOME: Partial<Record<RoomType, Start[]>> = {
  living: [some('socket2', [4, 6, 8]), some('light', [1, 1, 2]), some('switch1'), some('tv'), some('data'), some('wall-light', 2, OFF)],
  dining: PLAIN,
  conservatory: PLAIN,
  bedroom: [...PLAIN, some('tv', 1, OFF), some('data', 1, OFF)],
  kitchen: [
    some('socket2', [4, 6, 8], TOP),
    some('socket-appliance', 3),
    some('cooker-outlet'),
    some('cooker-switch'),
    some('downlight', { apart: 1.3 }),
    some('switch1'),
    some('extractor'),
    some('heat'),
    some('strip-light', 2, OFF),
  ],
  utility: [some('socket2', 2, TOP), some('socket-appliance', 2), some('light'), some('switch1'), some('extractor'), some('boiler', 1, OFF)],
  bathroom: BATH,
  ensuite: BATH,
  wc: [some('light'), some('switch1'), some('extractor'), some('fan-isolator')],
  hall: [some('socket2', [1, 2, 3]), some('light', [1, 2, 3]), some('switch1'), some('smoke')],
  landing: [some('socket2', [1, 1, 2]), some('light', [1, 2, 3]), some('switch1'), some('smoke')],
  porch: [some('light'), some('switch1')],
  cupboard: [some('light', 1, OFF), some('switch1', 1, OFF)],
  garage: [some('socket2', [2, 3, 4], TOP), some('batten', [1, 2, 3]), some('switch1'), some('ev', 1, OFF)],
  office: [some('socket2', [4, 5, 6]), some('data', 2), some('light', [1, 1, 2]), some('switch1')],
  loft: [some('socket2', [1, 2, 3]), some('batten', [1, 1, 2]), some('switch1')],
  stairs: [some('light', [1, 2, 2]), some('switch1')],
  corridor: [some('light', { per: 8 }), some('switch1'), some('emergency-light', { per: 25 }), some('smoke', { per: 60 }), some('socket2', { per: 30 }, OFF)],
  plant: [some('socket2', 2, TOP), some('batten', { per: 10 }), some('switch1'), some('emergency-light')],
  store: [some('batten', { per: 12 }), some('switch1'), some('socket2', 1, OFF), some('smoke', { per: 60 }, OFF)],
  commercial: [some('socket2', { per: 10, least: 2 }), some('panel-light', { apart: 2.4 }), some('switch1'), some('emergency-light', { per: 40 }), some('smoke', { per: 60 }), some('data', { per: 20 }, OFF)],
  other: PLAIN,
}
/** At work these go by how big the room is. */
const WORK: Partial<Record<RoomType, Start[]>> = {
  office: [some('socket2', { per: 5, least: 2 }), some('data', { per: 5, least: 2 }), some('panel-light', { apart: 2.4 }), some('switch1'), some('emergency-light', { per: 40 }), some('smoke', { per: 60 })],
  stairs: [some('light', [1, 2, 2]), some('switch1'), some('emergency-light')],
}
/** Rooms with worktops: what is plugged in over one is counted apart from what is plugged in under it. */
const TOPS = new Set<RoomType>(['kitchen', 'utility'])

function howMany(n: Many, area: number, poly: Vec2[]): number {
  if (typeof n === 'number') return n
  if (Array.isArray(n)) return n[area <= 12.01 ? 0 : area <= 25.01 ? 1 : 2]
  if ('per' in n) return Math.max(n.least ?? 1, Math.round(area / n.per))
  const bb = bbox(poly)
  const [w, d] = [bb.maxX - bb.minX, bb.maxY - bb.minY]
  const rows = (long: number) => Math.max(1, Math.round(long / n.apart))
  // a room that is not square has only its share of them
  return Math.max(1, Math.round(rows(w) * rows(d) * Math.min(1, area / Math.max(0.01, w * d))))
}

/** One line of a room's list. */
export interface UsualLine {
  kind: string
  /** How many the room is to have in all, with those that are there already. */
  n: number
  on: boolean
  /** How high on the wall. Nothing: as such things are as a rule. */
  h?: number
  /** What the list starts with. A line of somebody's own has nothing here. */
  start?: { n: number; on: boolean }
}

/** What somebody has changed on the lists: for each kind of room, how many more or fewer of a thing, and whether it is ticked. */
export type UsualOwn = NonNullable<Settings['usual']>

/** A bay that came ready made is the end of the room that it opens off, and has no light or sockets to itself. */
const isBay = (r: Room) => !!r.built && r.type === 'other' && Math.abs(polyArea(r.poly)) < 3
/** Whether a room is one that has a list: not a garden or a yard. */
export const hasUsual = (r: Room) => !r.open && r.poly.length >= 3 && !!HOME[r.type] && !isBay(r)

/** The list for a room: what one of its kind and size usually has, with whatever has been changed for that kind before. */
export function usualFor(p: Pick<Project, 'premises' | 'points' | 'buildings'>, l: Level, r: Room, own?: UsualOwn): UsualLine[] {
  if (!hasUsual(r)) return []
  const starts = (p.premises !== 'domestic' && WORK[r.type]) || HOME[r.type]!
  const area = floorArea(l, r)
  const mine = own?.[r.type] ?? {}
  const lines = starts.map(({ kind, n, h, off }): UsualLine => {
    const start = { n: howMany(n, area, r.poly), on: !off }
    return { kind, n: Math.max(1, start.n + (mine[kind]?.by ?? 0)), on: mine[kind]?.on ?? start.on, h: h ?? highIn(p, l, r, kind), start }
  })
  for (const [kind, x] of Object.entries(mine)) if (POINT_KIND[kind] && !lines.some((s) => s.kind === kind)) lines.push({ kind, n: Math.max(1, x.by ?? 1), on: x.on ?? true, h: highIn(p, l, r, kind) })
  return lines
}

/** Keep a change to a line of a list, for every room of the kind from now on. Put back to how it started, there is nothing to keep. */
export function changeUsual(s: Pick<Settings, 'usual'>, type: RoomType, line: UsualLine, to: { n?: number; on?: boolean }) {
  const start = line.start ?? { n: 0, on: true }
  const by = Math.max(1, to.n ?? line.n) - start.n
  const on = to.on ?? line.on
  const all = { ...s.usual?.[type], [line.kind]: { ...(by ? { by } : {}), ...(on !== start.on ? { on } : {}) } }
  if (!by && on === start.on) delete all[line.kind]
  s.usual = { ...s.usual, [type]: all }
  if (!Object.keys(all).length) delete s.usual[type]
}

/** What else can be put on a list: anything that goes in a room. */
export const FOR_ROOMS = POINT_KINDS.filter((k) => k.group !== 'Site & outdoors' && !['outside-light', 'floodlight', 'bell-box', 'jb', 'earth-rod'].includes(k.id))

// ── What is there already ─────────────────────────────────────────

const SOCKETS = new Set(['socket1', 'socket2', 'socket-usb', 'socket-appliance', 'socket-floor'])
const SWITCHES = new Set(['switch1', 'switch2', 'switch3', 'switch4', 'switch-2way', 'switch-int', 'dimmer', 'pull-cord', 'pir'])
const isLight = (kind: string) => pointKind(kind).group === 'Lighting' && pointKind(kind).mount === 'ceiling' && kind !== 'emergency-light' && kind !== 'ceiling-fan'

/** What something is there to do, whichever of the things that do it it is: a dimmer is as good as a switch, and a spotlight is a light. */
export function jobOf(kind: string, h: number, type: RoomType): string {
  if (SOCKETS.has(kind)) return !TOPS.has(type) ? 'socket' : h > 0.8 ? 'over' : 'under'
  if (SWITCHES.has(kind)) return 'switch'
  if (isLight(kind)) return 'light'
  return kind === 'cooker-hood' ? 'extractor' : kind
}

/** Which items are in which room of a storey. */
export function pointsByRoom(p: Pick<Project, 'points'>, l: Level): Map<ID, Point[]> {
  const out = new Map<ID, Point[]>()
  for (const x of p.points) {
    const r = x.levelId === l.id ? roomForItem(l, x) : undefined
    if (!r) continue
    const at = out.get(r.id)
    if (at) at.push(x)
    else out.set(r.id, [x])
  }
  return out
}
export const heightOf = (line: UsualLine) => line.h ?? pointKind(line.kind).h

/** The height that most of these are at, where there are two or more that agree. */
function mostAt(of: readonly Point[]): number | undefined {
  const n = new Map<number, number>()
  for (const x of of) n.set(Math.round(x.h * 100) / 100, (n.get(Math.round(x.h * 100) / 100) ?? 0) + 1)
  const [h, k] = [...n].sort((a, b) => b[1] - a[1])[0] ?? []
  return h !== undefined && k! > 1 && k! > of.length / 2 ? h : undefined
}

const heights = new WeakMap<readonly Point[], Map<string, number>>()
/**
 * How high one of these goes in a room before anybody has said: as high as most of those in it are, or most of those
 * in the rooms like it; otherwise what is usual for the kind of room, which over a worktop is not what it is by the floor.
 */
function highIn(p: Pick<Project, 'points' | 'buildings'>, l: Level, r: Room | undefined, kind: string): number {
  if (!r || r.open || pointKind(kind).mount !== 'wall') return pointKind(kind).h
  const work = () => {
    const same = p.points.filter((x) => x.kind === kind)
    const inRoom = same.filter((x) => x.levelId === l.id && roomForItem(l, x)?.id === r.id)
    const levels = new Map(p.buildings.flatMap((b) => b.levels.map((x) => [x.id, x])))
    const alike = () => same.filter((x) => roomForItem(levels.get(x.levelId), x)?.type === r.type)
    return mostAt(inRoom) ?? mostAt(alike()) ?? HOME[r.type]?.find((s) => s.kind === kind)?.h ?? pointKind(kind).h
  }
  if (!Object.isFrozen(p.points)) return work()
  const known = heights.get(p.points) ?? new Map<string, number>()
  heights.set(p.points, known)
  const key = `${r.id} ${r.type} ${kind}`
  if (!known.has(key)) known.set(key, work())
  return known.get(key)!
}

/** How high the next one goes at a place on a wall: the same as the one it is to be `like`, or as is usual in that room. Under the slope of a roof it is no higher than the wall there. */
export function usualHeight(p: Pick<Project, 'points' | 'buildings'>, at: Omit<Placed, 'h'>, kind: string, like?: { kind: string; h: number }): number {
  const b = p.buildings.find((x) => x.id === at.buildingId)
  const l = b?.levels.find((x) => x.id === at.levelId)
  const h = like?.kind === kind ? like.h : l ? highIn(p, l, roomForItem(l, { ...at, kind }), kind) : pointKind(kind).h
  return b && l?.attic ? Math.max(0.1, Math.min(h, headAt(b, l, v(at.x + Math.cos(at.angle) * 0.1, at.y + Math.sin(at.angle) * 0.1)) - 0.1)) : h
}

export interface StillToGo {
  line: UsualLine
  /** How many there are that count towards it. */
  there: number
  add: number
}

/** What each line of a list still wants, once everything in the room (`inIt`) that does the same job has been counted. */
export function stillToGo(r: Pick<Room, 'type'>, lines: UsualLine[], inIt: readonly Point[] = []): StillToGo[] {
  const left = [...inIt]
  const out = lines.map((line) => ({ line, there: 0, add: 0 }))
  const tally = (x: StillToGo, is: (o: Point) => boolean) => {
    for (let i = 0; i < left.length && x.there < x.line.n; ) {
      if (is(left[i])) {
        left.splice(i, 1)
        x.there++
      } else i++
    }
  }
  const job = (x: StillToGo) => jobOf(x.line.kind, heightOf(x.line), r.type)
  const wanted = out.filter((x) => x.line.on)
  // the very thing first, and then anything that does as well
  for (const x of wanted) tally(x, (o) => o.kind === x.line.kind && jobOf(o.kind, o.h, r.type) === job(x))
  for (const x of wanted) tally(x, (o) => jobOf(o.kind, o.h, r.type) === job(x))
  for (const x of wanted) x.add = x.line.n - x.there
  return out
}

/** "4 double sockets, 1 ceiling light and 1 light switch". */
export const usualWords = (of: { kind: string; n: number }[]) => inWords(of.filter((x) => x.n > 0).map((x) => count(x.n, said(x.kind))))

// ── Where it all goes ─────────────────────────────────────────────

/** Metres: how near a corner things are put, how near each other, how near the edge of a door or a window, and how finely a wall is gone along. */
const CORNER = 0.35
const APART = 0.3
const BESIDE = 0.15
const STEP = 0.05

const BY_DOOR = new Set(['switch1', 'switch2', 'switch3', 'switch4', 'switch-2way', 'switch-int', 'dimmer', 'fan-control', 'call-point', 'keypad'])
const CORDS = new Set(['pull-cord', 'pull-cord-45'])
const OVER_DOOR = new Set(['fan-isolator', 'exit-sign'])
const BY_SOCKET = new Set(['tv', 'data', 'satellite', 'hdmi', 'phone'])
const COOKING = new Set(['cooker-outlet', 'hob', 'cooker-switch', 'extractor', 'cooker-hood'])
/** Let into the cable to something else, once that is there. */
const LAST = new Set(['cooker-switch', 'pull-cord-45', 'isolator', 'dp-switch', 'fan-isolator'])
const overhead = (o: { kind: string }) => pointKind(o.kind).mount === 'ceiling'
/** Rooms that others are got to through. */
const WAYS = new Set<RoomType>(['hall', 'landing', 'corridor', 'stairs', 'porch'])
/** Rooms that are only got to through another. */
const INNER = new Set<RoomType>(['ensuite', 'cupboard', 'wc', 'store'])

/** A place on a wall of a room: how far along the wall, and how far round the room from the door. */
export interface Spot {
  side: number
  s: number
  t: number
  x: number
  y: number
}

/** Room that is taken up: nothing else goes within `r` of it between these two heights. */
interface Taken {
  x: number
  y: number
  lo: number
  hi: number
  r: number
}

const takes = (it: { kind?: string; x: number; y: number; h: number }): Taken => {
  const near = (up: number, r: number) => ({ x: it.x, y: it.y, lo: it.h - up, hi: it.h + up, r })
  if (it.kind === 'board') return near(0.5, 0.55)
  // the cooker itself, and what is safe to plug in beside it
  if (it.kind === 'cooker-outlet' || it.kind === 'hob') return { x: it.x, y: it.y, lo: 0, hi: 1.6, r: 0.6 }
  if (pointKind(it.kind ?? '').group === 'Equipment') return near(0.4, 0.5)
  return near(0.2, APART)
}

interface Door {
  o: Opening
  side: number
  s: number
  at: Vec2
  /** The edges of it a hand reaches for: where the handle is, or either side of an archway or a pair of doors. */
  edges: Vec2[]
  /** The door that is come in by has the lowest. */
  rank: number
}

const least = <T>(xs: readonly T[], cost: (x: T) => number): T | undefined => {
  let best: { x: T; c: number } | undefined
  for (const x of xs) {
    const c = cost(x)
    if (!best || c < best.c - 1e-9) best = { x, c }
  }
  return best?.x
}

/** The nearest of these to where the `want`th would be that will do, looking outwards from there: round a big hall there are thousands. */
const nearest = <T>(xs: readonly T[], want: number, will: (x: T) => boolean): T | undefined => {
  for (let back = Math.floor(want), on = back + 1; back >= 0 || on < xs.length; ) {
    const x = back >= 0 && (on >= xs.length || want - back <= on - want + 1e-9) ? xs[back--] : xs[on++]
    if (will(x)) return x
  }
}

/** The walls of a room as somebody standing in it turns from the door, with what is in them and in front of them. */
function lookRound(b: Building, l: Level, r: Room) {
  const runs = roomSides(r).map(frame)
  const onward = runs.length > 1 && dist(runs[0].b, runs[1].a) <= dist(runs[0].a, runs[1].b)
  let round = 0
  const sides = (onward ? runs : runs.reverse()).map((f) => {
    const from = round
    round += f.L
    return { f, from, ways: faceOpenings(l, f) }
  })
  /** What is on the other side of a wall. */
  const beyond = (f: Frame, q: Vec2) => {
    const x = roomAt(l, v(q.x - f.n.x * 0.35, q.y - f.n.y * 0.35))
    return x && !x.open ? x : undefined
  }
  const doors: Door[] = []
  const leaves: { a: Vec2; b: Vec2 }[] = []
  sides.forEach(({ f, ways }, side) => {
    for (const { o, s } of ways) {
      if (o.kind === 'window') continue
      const at = fromFace(f, s)
      const on = beyond(f, at)
      const rank = (on ? (WAYS.has(on.type) ? 0 : INNER.has(on.type) ? 3 : 1) : WAYS.has(r.type) ? -1 : 2) + (o.width > PAIR ? 1.5 : 0) + (o.kind === 'gap' ? 0.2 : 0)
      // from its hinges to its handle, and the way it opens, as it is drawn
      const u = v(Math.cos(o.angle) * (o.hinge ? -1 : 1), Math.sin(o.angle) * (o.hinge ? -1 : 1))
      const w = v(-Math.sin(o.angle) * (o.swing ? -1 : 1), Math.cos(o.angle) * (o.swing ? -1 : 1))
      // one that slides, folds or goes up has no side that its handle is on, and nothing is ever behind it
      const pair = !swings(o) || hungOn(o).length > 1
      const edge = (k: number) => v(at.x + u.x * k * o.width, at.y + u.y * k * o.width)
      doors.push({ o, side, s, at, edges: o.kind === 'door' && !pair ? [edge(0.5)] : [edge(-0.5), edge(0.5)], rank })
      if (swings(o) && dot(w, f.n) > 0) for (const k of pair ? [-0.5, 0.5] : [-0.5]) leaves.push({ a: edge(k), b: v(edge(k).x + w.x * o.width * (pair ? 0.5 : 1), edge(k).y + w.y * o.width * (pair ? 0.5 : 1)) })
    }
  })
  doors.sort((x, y) => x.rank - y.rank)
  const first = doors[0] ? sides[doors[0].side].from + doors[0].s : 0
  // stairs stand against a wall, and where the floor is open for the ones that come up from below there is nothing to stand on
  const under = levelBelow(b, l)
  const flights = (lv: Level | undefined) => (lv?.stairs ?? []).map((st) => stairLayout(st, stairCount(st, stairRise(b, lv!, st))))
  const below = flights(under)
  const stairs = [...flights(l).map((x) => x.outline), ...(under ? stairWells(b, under, 0) : [])]
  /** Where somebody coming up the stairs gets to, in a room that has no hall or front door to come in by. */
  const landing = doors[0] && doors[0].rank <= 0 ? undefined : below.map((x) => x.head).find((q) => pointInPoly(q, r.poly) || r.poly.some((a, i) => closestOnSeg(q, a, r.poly[(i + 1) % r.poly.length]).d < 0.1))
  // a label over part of an open space has walls on some of its sides only
  const walls = r.source === 'zone' ? levelWalls(l) : undefined
  // and nothing is fixed to glass, only to the wall that is under it
  const glass = glassWalls(l)

  const open = (side: number, s: number, h: number, taken: readonly Taken[]): boolean => {
    const { f, ways } = sides[side]
    if (ways.some(({ o, s: at }) => Math.abs(s - at) < o.width / 2 + BESIDE - 1e-6 && h > o.sill - 0.1 && h < o.sill + o.height + 0.1)) return false
    const q = fromFace(f, s)
    if (h < 2 && leaves.some((x) => closestOnSeg(q, x.a, x.b).d < 0.3)) return false
    const inside = v(q.x + f.n.x * 0.15, q.y + f.n.y * 0.15)
    if (stairs.some((x) => pointInPoly(inside, x))) return false
    if (l.attic && headAt(b, l, inside) < h + 0.15) return false
    if (walls && !walls.some((w) => closestOnSeg(q, w.a, w.b).d < 0.12)) return false
    if (glass.some((w) => h > solidTo(w, l.height) - 0.1 && closestOnSeg(q, w.a, w.b).d < 0.12)) return false
    return !taken.some((x) => h > x.lo && h < x.hi && dist(q, x) < x.r - 1e-6)
  }
  const spots = (h: number, taken: readonly Taken[], corner = CORNER): Spot[] =>
    sides
      .flatMap(({ f, from, ways }, side) => {
        const along: number[] = []
        for (let s = corner; s <= f.L - corner + 1e-6; s += STEP) along.push(s)
        // right beside each door and window, as well as every few centimetres
        for (const { o, s } of ways) along.push(s - o.width / 2 - BESIDE, s + o.width / 2 + BESIDE)
        return along.filter((s) => s >= corner - 1e-6 && s <= f.L - corner + 1e-6 && open(side, s, h, taken)).map((s): Spot => ({ side, s, t: (from + s - first + round) % round, ...fromFace(f, s) }))
      })
      .sort((x, y) => x.t - y.t)
  /** How far round the room something on one of its walls is. */
  const along = (it: { x: number; y: number; angle: number }): number | undefined => {
    const side = sides.findIndex(({ f }) => onFace(f, it) === 'front')
    return side < 0 ? undefined : (sides[side].from + toFace(sides[side].f, v(it.x, it.y)).s - first + round) % round
  }
  return { sides, doors, spots, along, beyond, stairs, landing }
}

/** So many of these places, as far apart as they will go round the room, in between those that are taken up already. */
export function spread(spots: readonly Spot[], n: number, there: readonly number[] = []): Spot[] {
  const cuts = [...there].sort((a, b) => a - b)
  // each stretch between two that are there, the last of them past the door; or all the way round
  const gaps = cuts.length ? cuts.map((t, i) => (i + 1 < cuts.length ? spots.filter((x) => x.t > t && x.t < cuts[i + 1]) : [...spots.filter((x) => x.t > t), ...spots.filter((x) => x.t < cuts[0])])) : [[...spots]]
  const share = gaps.map(() => 0)
  // one at a time to wherever they are furthest apart
  for (let k = 0; k < n; k++) {
    const i = least(gaps.map((_, j) => j), (j) => -gaps[j].length / (share[j] + 1))
    if (i !== undefined) share[i]++
  }
  const out: Spot[] = []
  const clear = (x: Spot) => out.every((o) => dist(o, x) >= APART - 1e-6)
  gaps.forEach((g, i) => {
    for (let j = 0; j < share[i]; j++) {
      const want = (cuts.length ? (j + 1) / (share[i] + 1) : (j + 0.5) / share[i]) * (g.length - 1)
      const at = nearest(g, want, clear)
      if (at) out.push(at)
    }
  })
  // where a stretch was too short for its share, anywhere there is still room
  for (const x of spots) if (out.length < n && clear(x)) out.push(x)
  return out
}

/** So many places spread evenly over a room, whatever its shape, in rows along the length of it. */
export function evenly(poly: Vec2[], n: number): Vec2[] {
  if (n <= 1) return n === 1 ? [interiorPoint(poly)] : []
  const bb = bbox(poly)
  const wide = bb.maxX - bb.minX >= bb.maxY - bb.minY
  const [x0, long, y0, deep] = wide ? [bb.minX, bb.maxX - bb.minX, bb.minY, bb.maxY - bb.minY] : [bb.minY, bb.maxY - bb.minY, bb.minX, bb.maxX - bb.minX]
  // as near as it comes to the same gap both ways, with the same number in each row for choice
  const rows = least(Array.from({ length: n }, (_, i) => i + 1), (k) => Math.abs(Math.log((long * k * k) / (n * deep))) + (n % k ? 0.35 : 0))!
  const lines = Array.from({ length: rows }, (_, j) => {
    const y = y0 + ((j + 0.5) / rows) * deep
    const xs: number[] = []
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]
      const [ax, ay, bx, by] = wide ? [a.x, a.y, b.x, b.y] : [a.y, a.x, b.y, b.x]
      if (ay > y !== by > y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax))
    })
    xs.sort((a, b) => a - b)
    const parts: [number, number][] = []
    for (let i = 0; i + 1 < xs.length; i += 2) parts.push([xs[i], xs[i + 1]])
    return { y, parts, len: parts.reduce((sum, [a, b]) => sum + b - a, 0) }
  })
  // where the room is narrower there are fewer in the row
  const share = lines.map(() => 0)
  for (let k = 0; k < n; k++) share[least(lines.map((_, j) => j), (j) => -lines[j].len / (share[j] + 1))!]++
  return lines.flatMap(({ y, parts, len }, j) => {
    const at = Array.from({ length: share[j] }, (_, i) => {
      let left = ((i + 0.5) / share[j]) * len
      for (const [a, b] of parts) {
        if (left <= b - a) return a + left
        left -= b - a
      }
      return parts[parts.length - 1]?.[1] ?? x0
    })
    // back and forth, so that each light loops on from its neighbour
    return (j % 2 ? at.reverse() : at).map((x) => (wide ? v(x, y) : v(y, x)))
  })
}

/** What goes in, and where in the building. */
export interface UsualPlace {
  kind: string
  x: number
  y: number
  h: number
  angle: number
}

const cm = (n: number) => Math.round(n * 100) / 100

/** Where everything a room's list still wants would go, in the order it is wired in. `short`: how many there is no room for. */
export function usualPlaces(p: Project, b: Building, l: Level, r: Room, lines: UsualLine[], there: readonly Point[] = pointsByRoom(p, l).get(r.id) ?? []): { places: UsualPlace[]; short: number } {
  const wanted = stillToGo(r, lines, there).filter((x) => x.add > 0)
  if (!wanted.length) return { places: [], short: 0 }
  const boards = p.boards.filter((x: Board) => x.levelId === l.id && roomForItem(l, x)?.id === r.id)
  const { sides, doors, spots, along, beyond, stairs, landing } = lookRound(b, l, r)
  const taken: Taken[] = [...there.map(takes), ...boards.map((x) => takes({ kind: 'board', x: x.x, y: x.y, h: x.h }))]
  const places: UsualPlace[] = []
  const all = () => [...there, ...places]
  let short = 0
  const put = (kind: string, q: Vec2 | undefined, h: number, angle = 0) => {
    if (!q) return void short++
    const it = { kind, x: cm(q.x), y: cm(q.y), h: Math.round(h * 1000) / 1000, angle }
    places.push(it)
    taken.push(takes(it))
  }
  const onWall = (kind: string, x: Spot | undefined, h: number) => put(kind, x, h, x && faceAngle(sides[x.side].f))
  /** The door for the next of these: the one that is come in by, then the others that have none beside them. */
  const doorFor = (is: (kind: string) => boolean) => doors.find((d) => (d.rank < 3 || d === doors[0]) && !all().some((o) => is(o.kind) && dist(o, d.at) < d.o.width / 2 + 0.6)) ?? doors[0]
  const lots = (is: (kind: string) => boolean) => wanted.filter((x) => is(x.line.kind))
  const each = (is: (kind: string) => boolean, one: (line: UsualLine) => void) => {
    for (const x of lots(is)) for (let i = 0; i < x.add; i++) one(x.line)
  }

  /** Overhead or on the floor, evenly over the room. The places nearest to what is there already are its own. */
  const over = (x: StillToGo) => {
    const { kind } = x.line
    const job = jobOf(kind, heightOf(x.line), r.type)
    const at = evenly(r.poly, x.there + x.add)
    for (const o of all().filter((q) => jobOf(q.kind, q.h, r.type) === job)) {
      const near = least(at, (q) => dist(q, o))
      if (near && at.length > x.add) at.splice(at.indexOf(near), 1)
    }
    const floor = pointKind(kind).mount === 'floor'
    // an alarm goes 300 mm or more from a wall, or 500 mm at work, and the edge of a room is the middle of its walls
    const wall = isLight(kind) || floor ? 0 : p.premises === 'domestic' ? 0.42 : 0.62
    const others = all().filter((o) => pointKind(o.kind).mount === pointKind(kind).mount)
    for (const q of at) {
      const to = clearOf(q, { others, poly: r.poly, wall, apart: isLight(kind) ? 0.3 : 0.45, stairs })
      put(kind, to, floor ? pointKind(kind).h : headOver(b, l, to))
    }
  }
  const onCeiling = (k: string) => pointKind(k).mount !== 'wall' && !CORDS.has(k)

  // the lights are set out first: everything else overhead keeps out of their way
  for (const x of lots((k) => onCeiling(k) && isLight(k))) over(x)
  each((k) => BY_DOOR.has(k), ({ kind, ...line }) => {
    const h = line.h ?? pointKind(kind).h
    const first = landing && !all().some((o) => BY_DOOR.has(o.kind) && dist(o, landing) < 1.2) ? [landing] : undefined
    const edges = first ?? doorFor((k) => BY_DOOR.has(k) || CORDS.has(k))?.edges ?? [sides[0].f.a]
    onWall(kind, least(spots(h, taken, 0.2), (x) => Math.min(...edges.map((e) => dist(e, x)))), h)
  })
  each((k) => CORDS.has(k), ({ kind }) => {
    const d = doorFor((k) => BY_DOOR.has(k) || CORDS.has(k))
    const n = d && sides[d.side].f.n
    // just inside, on the side the door does not swing across
    const e = d?.edges[0]
    const out = d && e && v((e.x - d.at.x) * 1.3, (e.y - d.at.y) * 1.3)
    const at = d && n && out ? [v(d.at.x + out.x + n.x * 0.35, d.at.y + out.y + n.y * 0.35), v(d.at.x + n.x * 0.4, d.at.y + n.y * 0.4)].find((q) => pointInPoly(q, r.poly)) : undefined
    const q = clearOf(at ?? interiorPoint(r.poly), { others: all().filter(overhead), poly: r.poly, wall: 0.15, apart: 0.25 })
    put(kind, q, headOver(b, l, q))
  })
  each((k) => OVER_DOOR.has(k), ({ kind }) => {
    const d = doorFor((k) => k === kind)
    const f = d && sides[d.side].f
    const h = Math.max(pointKind(kind).h, d ? d.o.sill + d.o.height + 0.12 : 0)
    const fits = d && f && headAt(b, l, v(d.at.x + f.n.x * 0.1, d.at.y + f.n.y * 0.1)) >= h + 0.1 && !taken.some((x) => h > x.lo && h < x.hi && dist(d.at, x) < x.r)
    if (fits) put(kind, d.at, h, faceAngle(f))
    else onWall(kind, least(spots(pointKind(kind).h, taken, 0.2), (x) => dist(x, d?.at ?? sides[0].f.a)), pointKind(kind).h)
  })

  // the cooker has the middle of the longest clear length of wall, and its switch is to one side of it, not over the hob
  const cooker = () => all().find((o) => o.kind === 'cooker-outlet' || o.kind === 'hob')
  each((k) => k === 'cooker-outlet' || k === 'hob', ({ kind }) => {
    const h = pointKind(kind).h
    const sw = all().find((o) => o.kind === 'cooker-switch')
    const low = spots(h, taken, 0.5)
    if (sw) return onWall(kind, least(low, (x) => Math.abs(dist(x, sw) - 0.5)), h)
    const high = new Set(spots(1.2, taken, 0.5).map((x) => `${x.side}:${cm(x.s)}`))
    const free = low.filter((x) => high.has(`${x.side}:${cm(x.s)}`))
    onWall(kind, middleOf(free.length ? free : low), h)
  })
  each((k) => k === 'cooker-switch', ({ kind }) => {
    const h = pointKind(kind).h
    const c = cooker()
    const free = spots(h, taken.filter((x) => !c || x.x !== c.x || x.y !== c.y), 0.2)
    onWall(kind, c ? least(free, (x) => Math.abs(dist(x, c) - 0.5)) : middleOf(free), h)
  })
  // a fan goes through an outside wall, well away from the door the air comes in by, or near the cooker
  each((k) => k === 'extractor' || k === 'cooker-hood', ({ kind }) => {
    const h = Math.min(pointKind(kind).h, l.height - 0.25)
    const c = cooker()
    const free = spots(h, taken, 0.3)
    const outside = free.filter((x) => !beyond(sides[x.side].f, x))
    onWall(kind, least(outside.length ? outside : free, (x) => (c ? dist(x, c) : doors[0] ? -dist(x, doors[0].at) : -x.t)), h)
  })

  const aroundRoom = (x: StillToGo) => {
    const { kind } = x.line
    const h = heightOf(x.line)
    const job = jobOf(kind, h, r.type)
    const same = all().filter((o) => jobOf(o.kind, o.h, r.type) === job).flatMap((o) => along(o) ?? [])
    const roomy = spots(h, taken)
    const at = spread(roomy.length >= x.add ? roomy : spots(h, taken, 0.2), x.add, same)
    for (let i = 0; i < x.add; i++) onWall(kind, at[i], h)
  }
  for (const x of lots((k) => SOCKETS.has(k) && pointKind(k).mount === 'wall')) aroundRoom(x)
  each((k) => BY_SOCKET.has(k), ({ kind, ...line }) => {
    const h = line.h ?? pointKind(kind).h
    const free = spots(h, taken)
    const door = doors[0]?.at ?? sides[0].f.a
    const same = all().filter((o) => o.kind === kind)
    // beside a socket that has none yet, the furthest from the door first
    const plugs = all().filter((o) => SOCKETS.has(o.kind) && Math.abs(o.h - h) < 0.3 && !same.some((s) => dist(s, o) < 0.6)).sort((x, y) => dist(y, door) - dist(x, door))
    for (const o of plugs) {
      const at = least(free.filter((x) => dist(x, o) < 0.5), (x) => dist(x, o))
      if (at) return onWall(kind, at, h)
    }
    onWall(kind, least(free, (x) => -dist(x, door)), h)
  })
  for (const x of lots((k) => pointKind(k).mount === 'wall' && ![SOCKETS, BY_DOOR, OVER_DOOR, BY_SOCKET, COOKING].some((own) => own.has(k)))) aroundRoom(x)

  for (const x of lots((k) => onCeiling(k) && !isLight(k))) over(x)

  // lights before the switch that is to work them, and the cooker before what turns it off
  const turn = (k: string) => (SWITCHES.has(k) || k === 'fan-control' ? 1 : pointKind(k).group === 'Lighting' || k === 'extractor' ? 0 : LAST.has(k) ? 3 : 2)
  return { places: places.map((x, i) => ({ x, i })).sort((x, y) => turn(x.x.kind) - turn(y.x.kind) || x.i - y.i).map(({ x }) => x), short }
}

/**
 * The nearest clear place to `near`, on a wall of a room, for one thing at a height: on any wall, or on those that `on`
 * picks out. With nowhere in particular wanted, it is the middle of the longest clear length there is.
 */
export function clearSpot(p: Pick<Project, 'points' | 'boards'>, b: Building, l: Level, r: Room, h: number, { near, on, ends }: { near?: Vec2; on?: (f: Frame) => boolean; ends?: number } = {}): { x: number; y: number; angle: number } | undefined {
  const { sides, spots } = lookRound(b, l, r)
  const boards = p.boards.filter((x) => x.levelId === l.id && roomForItem(l, x)?.id === r.id)
  const taken = [...(pointsByRoom(p, l).get(r.id) ?? []).map(takes), ...boards.map((x) => takes({ kind: 'board', x: x.x, y: x.y, h: x.h }))]
  const free = spots(h, taken, ends).filter((x) => !on || on(sides[x.side].f))
  const at = near ? least(free, (x) => dist(x, near)) : middleOf(free)
  return at && { x: cm(at.x), y: cm(at.y), angle: faceAngle(sides[at.side].f) }
}

/** The middle of the longest length of wall with nothing in it. */
function middleOf(spots: readonly Spot[]): Spot | undefined {
  let best: Spot[] = []
  let run: Spot[] = []
  for (const x of spots) {
    const last = run[run.length - 1]
    run = last && last.side === x.side && x.s - last.s < STEP * 1.5 ? [...run, x] : [x]
    if (run.length > best.length) best = run
  }
  return best[Math.floor((best.length - 1) / 2)]
}

/** The nearest place to `q` that is this far from the walls and from the others and not over the stairs, or `q` itself where there is none. */
function clearOf(q: Vec2, { others, poly, wall, apart, stairs = [] }: { others: readonly Vec2[]; poly: Vec2[]; wall: number; apart: number; stairs?: Vec2[][] }): Vec2 {
  const off = (x: Vec2, ring: Vec2[]) => Math.min(...ring.map((a, i) => closestOnSeg(x, a, ring[(i + 1) % ring.length]).d))
  const ok = (x: Vec2, by: number, over: boolean) => pointInPoly(x, poly) && others.every((o) => dist(o, x) >= apart * (by < 1 ? 0.7 : 1) - 1e-6) && off(x, poly) >= wall * by - 1e-6 && (over || stairs.every((st) => !pointInPoly(x, st) && off(x, st) >= 0.4))
  const bb = bbox(poly)
  // along the length of the room for choice
  const long = bb.maxX - bb.minX >= bb.maxY - bb.minY
  // where the stairs take up all there is, over them it has to be; and in a small place, nearer to all of it
  for (const by of wall ? [1, 0.95, 0.85, 0.7, 0.35] : [1])
    for (const over of stairs.length ? [false, true] : [true])
      for (let r = 0; r <= 30; r++) {
        const ring: Vec2[] = []
        for (let i = -r; i <= r; i++) for (const j of Math.abs(i) === r ? Array.from({ length: 2 * r + 1 }, (_, k) => k - r) : [-r, r]) ring.push(v(q.x + i * 0.1, q.y + j * 0.1))
        const at = least(ring.filter((x) => ok(x, by, over)), (x) => dist(x, q) + (long ? Math.abs(x.y - q.y) : Math.abs(x.x - q.x)) * 0.01)
        if (at) return at
      }
  return q
}

/** Put them in, each wired like anything else that is placed, or left for somebody to wire. Gives back the circuits they went on. */
export function addUsual(p: Project, buildingId: ID, levelId: ID, places: readonly UsualPlace[], wire = true): string[] {
  const on = new Set<string>()
  for (const { kind, ...at } of places) {
    const where: Placed = { buildingId, levelId, ...at }
    if (!wire) addPoint(p, kind, where)
    else {
      const { circuitName } = placeAuto(p, kind, where)
      if (circuitName) on.add(circuitName)
    }
  }
  return [...on]
}
