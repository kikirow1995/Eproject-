// What every one of the rules in this folder is made with. They go through the drawing for what does not look right: a cable across
// a doorway, a socket by a bath, a room with no way in. The app has not seen the place, so all of it is only ever said, in
// words that say what is there and what is usual. Nothing is stopped by it, and nothing is changed.
//
// A rule is a plain sum on a saved job: it looks at no clock, no setting and nothing on the screen. The rules are kept in families
// by what they go by, and a family is only gone through again once some of that is another object than it was.

import { closestOnSeg, dist, levelWalls, pointInPoly, roomAt, roomForItem, roomsAt, v, type WallSeg } from '../../geom/geom'
import { enclosedRooms } from '../../geom/regions'
import { kept } from '../../geom/still'
import { BOARD_KIND_LABEL, kindName, ROOM_TYPE } from '../../model/catalog'
import { placeWords } from '../../model/notes'
import { circuitRef } from '../../model/ops'
import type { Target } from '../../model/store'
import type { Asset, Board, Building, Cable, Circuit, ID, Level, Opening, Point, Project, Room, Stair, Vec2 } from '../../model/types'
import type { LookKind } from './table'

/** Something in the drawing that does not look right. It is only ever said, never stopped: the app has not seen the place. */
export interface Look {
  /** `<kind>:<id>[:<id>]`: the rule and what it is about, for as long as it is there. Never a figure or a name in it. */
  key: string
  kind: LookKind
  /** To put right, to check, good to know. */
  level: 'fail' | 'warn' | 'info'
  /** What it is about, in a few words. */
  title: string
  /** One or two short sentences, at most about 170 letters: what is there, and what is usual. */
  text: string
  /** "Kitchen · Ground floor", as the other faults have it. */
  where: string
  /** What to go to; `at` for the exact place where that is not the thing itself. */
  target: Target
  /** Only one that has been checked: "522.6.202", or written out, "Approved Document K". */
  reg?: string
  /** It follows from the lengths drawn, and goes quiet where the drawing is not to scale. */
  measured?: boolean
  /** What it went by, where that is not simply the figures in the text: the things it was about, and the figures. */
  mark?: { of?: string[]; n?: number[] }
  circuitId?: ID
  color?: string
  cableIds?: ID[]
  /** One press that puts it right, and can be undone: only where there is one right way. */
  fix?: { label: string; do: (d: Project) => void }
}

/** A look with the key that its kind and what it is about make up: `look('kx', [cable, opening], { … })`. With nothing to name, as of the one supply that a job has, its kind is all of it. */
export const look = (kind: LookKind, about: ID | readonly ID[], says: Omit<Look, 'key' | 'kind'>): Look => ({ key: [kind, ...(typeof about === 'string' ? [about] : about)].join(':'), kind, ...says })

/**
 * One answer a family. It stands for as long as everything it goes by is the very same object, whatever else is done to the job: a
 * reading typed leaves the walls, the points and the cables as they were. `of` has to name all that `work` looks at.
 */
export const held = <T>(of: (p: Project) => readonly unknown[], work: (p: Project) => T): ((p: Project) => T) => {
  let was: { of: readonly unknown[]; is: T } | undefined
  return (p) => {
    // a job that is still being put together can change under us
    if (!Object.isFrozen(p)) return work(p)
    const now = of(p)
    if (!was || now.length !== was.of.length || now.some((x, i) => !Object.is(x, was!.of[i]))) was = { of: now, is: work(p) }
    return was.is
  }
}

/** What a rule about places, cables or boards may go by of the circuits, in place of the circuits themselves: everything about them but the readings and the notes, which are typed all day long. */
export const circuitsBut = (p: Project): string => {
  let s = plain.get(p.circuits)
  if (s === undefined) {
    s = p.circuits.map(({ test: _test, notes: _notes, ...c }) => JSON.stringify(c)).join()
    if (Object.isFrozen(p.circuits)) plain.set(p.circuits, s)
  }
  return s
}
const plain = new WeakMap<Circuit[], string>()

// ───────────────────────── The job, sorted ─────────────────────────

/** A storey, with what there is on it. The open ground of a site is none. */
export interface Storey {
  b: Building
  l: Level
  /** The spaces with walls round them. An area that was only marked out, a lawn, or a room whose walls are gone is not judged as a room. */
  rooms: Room[]
  walls: WallSeg[]
  points: Point[]
  boards: Board[]
  assets: Asset[]
}

/** The job once sorted, so that no rule has to look for anything: made once for each state of it, and handed to every rule. */
export interface Things {
  p: Project
  storeys: Storey[]
  storey: (levelId: ID) => Storey | undefined
  building: (id: ID) => Building | undefined
  point: (id: ID) => Point | undefined
  board: (id: ID) => Board | undefined
  asset: (id: ID) => Asset | undefined
  circuit: (id: ID | undefined) => Circuit | undefined
  /** What is on a circuit, and the cables of it. */
  pointsOn: (circuitId: ID) => readonly Point[]
  cablesOn: (circuitId: ID) => readonly Cable[]
  /** The circuits of a board. */
  circuitsOn: (boardId: ID) => readonly Circuit[]
  /** The room that something is in: for what is on a wall, the one it looks into. None on the outer face of an outside wall. */
  room: (x: Point | Board | Asset) => Room | undefined
  /** "Kitchen · Ground floor": where something is, or a room, or a storey by itself. */
  where: (x: Point | Board | Asset) => string
  whereIn: (s: Storey, room?: Room | string) => string
  /** Somebody lives in it: a home, and not the garage of one. */
  home: (b: Building) => boolean
  /** Its wiring has been started, so that what is not there yet can be spoken of. */
  begun: (b: Building) => boolean
}

/** Kept by the list itself: a saved list never changes, so a job that has the same points as the last one has them sorted already. */
function sorted<T extends object, V>(store: WeakMap<readonly T[], Map<ID, V>>, list: readonly T[], sort: (m: Map<ID, V>, x: T) => void): Map<ID, V> {
  let m = store.get(list)
  if (!m) {
    m = new Map<ID, V>()
    for (const x of list) sort(m, x)
    if (Object.isFrozen(list)) store.set(list, m)
  }
  return m
}
const ids = new WeakMap<readonly { id: ID }[], Map<ID, { id: ID }>>()
const byId = <T extends { id: ID }>(list: readonly T[]) => sorted(ids, list, (m, x) => void (m.has(x.id) || m.set(x.id, x))) as Map<ID, T>
/** One for each way of sorting: the same list of points is sorted by storey and by circuit. */
const lots = () => {
  const store = new WeakMap<readonly object[], Map<ID, object[]>>()
  return <T extends object>(list: readonly T[], of: (x: T) => ID | undefined) =>
    sorted(store, list, (m, x: object) => {
      const k = of(x as T)
      if (k === undefined) return
      const had = m.get(k)
      if (had) had.push(x)
      else m.set(k, [x])
    }) as unknown as Map<ID, T[]>
}
const [byLevel, byCircuit, byBoard, byRun] = [lots(), lots(), lots(), lots()]
const NONE: never[] = []

const roomsOf = new WeakMap<object, { l: Level; room: Room | undefined }>()
const LIVED_IN = new Set(['bedroom', 'living', 'kitchen', 'dining'])

const jobs = new WeakMap<Project, Things>()
export function thingsOf(p: Project): Things {
  const was = jobs.get(p)
  if (was) return was
  const t = sortOut(p)
  if (Object.isFrozen(p)) jobs.set(p, t)
  return t
}

function sortOut(p: Project): Things {
  const still = Object.isFrozen(p)
  const [points, boards, assets] = [byLevel(p.points, (x) => x.levelId), byLevel(p.boards, (x) => x.levelId), byLevel(p.assets, (x) => x.levelId)]
  const storeys = p.buildings
    .filter((b) => !b.grounds)
    .flatMap((b) => b.levels.map((l): Storey => ({ b, l, rooms: enclosedRooms(l).filter((r) => r.type !== 'outdoor'), walls: levelWalls(l), points: points.get(l.id) ?? NONE, boards: boards.get(l.id) ?? NONE, assets: assets.get(l.id) ?? NONE })))
  const at = new Map(storeys.map((s) => [s.l.id, s]))
  const grounds = new Map(p.buildings.filter((b) => b.grounds).flatMap((b) => b.levels.map((l) => [l.id, { b, l }] as const)))
  const loc = (levelId: ID) => at.get(levelId) ?? grounds.get(levelId)
  const lived = new Set(p.premises === 'domestic' ? p.buildings.filter((b) => !b.grounds && b.levels.some((l) => l.rooms.some((r) => LIVED_IN.has(r.type)))).map((b) => b.id) : [])
  const wired = new Set(p.points.filter((x) => x.circuitId).map((x) => x.buildingId))
  const room = (x: Point | Board | Asset) => {
    const on = loc(x.levelId)?.l
    if (!on) return undefined
    const had = roomsOf.get(x)
    if (had?.l === on) return had.room
    const r = roomForItem(on, x)
    if (still) roomsOf.set(x, { l: on, room: r })
    return r
  }
  return {
    p,
    storeys,
    storey: (id) => at.get(id),
    building: (id) => byId(p.buildings).get(id),
    point: (id) => byId(p.points).get(id),
    board: (id) => byId(p.boards).get(id),
    asset: (id) => byId(p.assets).get(id),
    circuit: (id) => (id === undefined ? undefined : byId(p.circuits).get(id)),
    pointsOn: (id) => byCircuit(p.points, (x) => x.circuitId).get(id) ?? NONE,
    cablesOn: (id) => byRun(p.cables, (k) => k.circuitId).get(id) ?? NONE,
    circuitsOn: (id) => byBoard(p.circuits, (x) => x.boardId).get(id) ?? NONE,
    room,
    where: (x) => {
      const on = loc(x.levelId)
      const r = room(x)
      return placeWords(p, on?.b, on?.l, r ? nameOf(r) : roomAt(on?.l, v(x.x, x.y)) ? 'Outside' : undefined)
    },
    whereIn: (s, r) => placeWords(p, s.b, s.l, typeof r === 'string' ? r : r && nameOf(r)),
    home: (b) => lived.has(b.id),
    begun: (b) => wired.has(b.id),
  }
}

// ───────────────────────── Doors, windows and what is by them ─────────────────────────

/** A place as a door or a window has it: along it from its middle, and out from the wall it is in. */
export const inOpening = (o: Pick<Opening, 'x' | 'y' | 'angle'>, q: Vec2) => {
  const [c, s] = [Math.cos(o.angle), Math.sin(o.angle)]
  const [dx, dy] = [q.x - o.x, q.y - o.y]
  return { u: dx * c + dy * s, w: dy * c - dx * s }
}
/** The other way about: the place on the plan that is so far along it and so far out from it. */
export const outOf = (o: Pick<Opening, 'x' | 'y' | 'angle'>, u: number, w: number): Vec2 => v(o.x + Math.cos(o.angle) * u - Math.sin(o.angle) * w, o.y + Math.sin(o.angle) * u + Math.cos(o.angle) * w)

/** What each is called where it is spoken of: "in the doorway". */
export const OPENING: Record<Opening['kind'], string> = { door: 'doorway', gap: 'archway', window: 'window' }
export const DOOR: Record<Opening['kind'], string> = { door: 'door', gap: 'archway', window: 'window' }

/** The rooms that a door or a window is between: one of them where the other side is out of doors. */
export const roomsBy = (l: Level, o: Opening): Room[] =>
  kept(kept(besides, l, () => new WeakMap<Opening, Room[]>()), o, () => [...new Set([1, -1].map((k) => roomsAt(l, outOf(o, 0, 0.35 * k)).find((r) => !r.open && r.source !== 'zone')).filter((r): r is Room => !!r))])
const besides = new WeakMap<Level, WeakMap<Opening, Room[]>>()

/** Which door or window it is, by the rooms on either side of it: "Hall to Kitchen", or the one room that it is in. */
export const openingName = (l: Level, o: Opening): string =>
  roomsBy(l, o)
    .map(nameOf)
    .join(' to ') || nameOf(l)

/** Places spread evenly over the floor of a room, for how much of it something is true of. */
export const floorSpots = (r: Room): Vec2[] => kept(spots, r, () => spread(r))
const spots = new WeakMap<Room, Vec2[]>()
function spread(r: Room): Vec2[] {
  const [xs, ys] = [r.poly.map((q) => q.x), r.poly.map((q) => q.y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const step = Math.max(0.3, Math.max(x1 - x0, y1 - y0) / 14)
  const out: Vec2[] = []
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) if (pointInPoly(v(x, y), r.poly)) out.push(v(x, y))
  if (!out.length) out.push(v((x0 + x1) / 2, (y0 + y1) / 2))
  return out
}

/** How far a place is from the outline of something. */
export const fromEdge = (poly: readonly Vec2[], q: Vec2): number => poly.reduce((m, c, i) => Math.min(m, closestOnSeg(q, c, poly[(i + 1) % poly.length]).d), Infinity)
/** Whether two places are nearer than that to each other. Most things on a storey are not, and that much is found out without a square root. */
export const near = (a: Vec2, b: Vec2, by: number): boolean => Math.abs(a.x - b.x) < by && Math.abs(a.y - b.y) < by && dist(a, b) < by

// ───────────────────────── Words ─────────────────────────

type Named = Point | Board | Asset | Room | Level | Building | Stair
const isPoint = (x: Named): x is Point => !('name' in x) && 'kind' in x
/** What something is, where it has no name to go by. */
const whatIs = (x: Named): string =>
  'ways' in x ? BOARD_KIND_LABEL[x.kind] : 'category' in x ? 'Item' : 'poly' in x ? ROOM_TYPE[x.type].label : 'levels' in x ? 'Building' : 'rooms' in x ? 'Floor' : 'going' in x ? 'Stairs' : kindName(x.kind)
/** What something is called: its own name, or what it is, for one that has none or has had it rubbed out. */
export const nameOf = (x: Named): string => (isPoint(x) ? x.label : x.name)?.trim() || whatIs(x)
/** Where a circuit is: the board that it is on. */
export const onBoard = (b: Board | undefined): string => (b ? nameOf(b) : '')
/** What a circuit is called: its own name, or its number where that has been rubbed out. */
export const circuitName = (p: Project, c: Circuit): string => c.name?.trim() || `Circuit ${circuitRef(p, c)}`
/** The same for the heading of a line, which has the number in front of the name: "4. Cooker". */
export const circuitTitle = (p: Project, c: Circuit): string => (c.name?.trim() ? `${circuitRef(p, c)}. ${c.name.trim()}` : circuitName(p, c))
/** "a, b and c", and no more of them than can be taken in: "a, b, c, d and 5 more". */
export const some = (names: readonly string[], most = 4): string => {
  const each = [...new Set(names)]
  const left = each.length - most
  // one more is as short as its name is
  return left > 1 ? `${each.slice(0, most).join(', ')} and ${left} more` : each.length > 1 ? `${each.slice(0, -1).join(', ')} and ${each[each.length - 1]}` : (each[0] ?? '')
}
/** A name in the middle of a sentence: "the kitchen sink", and not "the Kitchen sink". */
export const the = (name: string): string => `the ${/^[A-Z][a-z]+(-[a-z]+)*( |$)/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`
/** The nearest whole one, and to a tenth. What lies half way between two goes up, however the building lies on its plot. */
export const whole = (n: number): number => Math.round(n + 1e-6)
export const tenth = (n: number): number => whole(n * 10) / 10
/** To the nearest centimetre, which is as near as a drawing says: "120 mm", "1.35 m". */
export const mm = (m: number): string => `${whole(m * 100) * 10} mm`
export const metres = (m: number): string => (whole(m * 100) < 100 ? mm(m) : `${(whole(m * 20) / 20).toFixed(2)} m`)
