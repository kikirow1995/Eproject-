// Where the cables go: across a doorway, up a wall with nothing to show that they are in it, through the middle of a room, under a
// building that has nothing to do with them. One that nobody has drawn keeps clear of all that by itself wherever it can, and is
// looked at just the same: the way that it is taken to go is what its length is worked out from.

import { headAt } from '../../geom/attic'
import { closestOnSeg, dist, fromSite, lerp, levelAbove, levelWalls, nearestWall, pointInPoly, roomsAt, toSite, v, type WallSeg } from '../../geom/geom'
import { hasBath, pointKind } from '../../model/catalog'
import { clearRoute } from '../../model/legs'
import { lettersOf, shelfNow } from '../../model/library'
import { BY_ITEM, inCorner, onGlass, openingAt } from '../../model/openings'
import { groundsOf } from '../../model/site'
import type { Asset, Board, Building, Cable, CableTypeId, Circuit, ID, Level, Opening, Point, RefMethod, Room, RoomType, Vec2, Vec3 } from '../../model/types'
import { CABLE_TYPE, CF_BS3036, factorCa, factorCg, tabulatedIt } from '../bs7671'
import { cableSize, ownSize } from '../cables'
import { isCharger, rcdOf, resultFor } from '../calc'
import { isSocket } from '../load'
import { findLevel, isIndoors, nodeItem, routeKey, routeKind, routeOf, tailPath, type Route, type RouteIssue } from '../routes'
import { circuitName, circuitsBut, circuitTitle, fromEdge, held, inOpening, look, metres, nameOf, near, onBoard, OPENING, roomsBy, some, the, thingsOf, whole, type Look, type Things } from './kit'
import { called, isDwelling } from './places'
import type { LookKind } from './table'

type Item = Point | Board

export const cableLooks = held(
  (p) => [p.cables, p.points, p.boards, p.assets, p.buildings, circuitsBut(p), p.switching, p.tails, p.roads, p.ground, p.premises, p.lib, shelfNow()],
  (p): Look[] => {
    const t = thingsOf(p)
    const runs = p.cables.map((k) => runOf(t, k))
    return [...runs.flatMap((x) => onItsWay(t, x)), ...byCircuit(t, runs), ...byBuilding(t, runs), ...onTwoCircuits(t), ...looseEnds(t)]
  },
)

// ───────────────────────── The way that one goes ─────────────────────────

/** A piece of a cable's way that is in a storey, and not in the ceiling or under the floor of it, in the plan of the building. */
interface Piece {
  l: Level
  a: Vec2
  b: Vec2
  /** How high up from the floor it starts and ends. */
  from: number
  to: number
  /** Straight up or down. */
  up: boolean
  /** How much of it is in this storey, metres. */
  long: number
  /** The wall that it goes along or up, where there is one, and the rooms that it is a wall of. */
  wall?: WallSeg
  by: Room[]
  /** On the outer face of an outside wall, where it can be seen. */
  outer: boolean
  /** Fixed to what it goes along, and not let into it: "clipped to the surface". */
  clipped: boolean
}
interface Way {
  pieces: Piece[]
  /** The doors and windows that it goes across. */
  across: { l: Level; o: Opening; at: Vec2; h: number; up: boolean }[]
  /** What is a step away from every wall of the room that it is in. */
  loose: (Piece & { at: Vec2 })[]
  /** What of it is in the ceiling of a storey, and how much of that has only a roof above it, metres, once that has been asked. */
  over: { l: Level; a: Vec2; b: Vec2 }[]
  top?: number
}

/** Kept with the route, which is made again only when something that it goes by has changed. */
const ways = new WeakMap<Route, WeakMap<Building, Way>>()
function wayOf(r: Route, b: Building): Way {
  let by = ways.get(r)
  if (!by) ways.set(r, (by = new WeakMap()))
  let way = by.get(b)
  if (!way || !Object.isFrozen(b)) by.set(b, (way = goThrough(r, b)))
  return way
}

/** Near enough to a wall to be fixed to it. */
const BY_WALL = 0.16
/** What goes no further in than this is only over the edge of an opening. */
const EDGE = 0.03

function goThrough(r: Route, b: Building): Way {
  const out: Way = { pieces: [], across: [], loose: [], over: [] }
  const at = r.path.map((q) => fromSite(b, v(q.x, q.z)))
  const [least, most] = [Math.min(...r.path.map((q) => q.y)), Math.max(...r.path.map((q) => q.y))]
  for (const l of b.levels) {
    if (most < l.elevation || least > l.elevation + l.height + 0.4) continue
    const walls = levelWalls(l)
    if (!walls.length) continue
    for (let i = 1; i < at.length; i++) {
      const [A, B, where] = [at[i - 1], at[i], r.where[i - 1]]
      const [ha, hb] = [r.path[i - 1].y - l.elevation, r.path[i].y - l.elevation]
      const flat = dist(A, B)
      const mid = v((A.x + B.x) / 2, (A.y + B.y) / 2)
      if (where === 'ceiling' && !l.attic && ha > l.height - 0.05 && ha < l.height + 0.4) out.over.push({ l, a: A, b: B })
      if (Math.max(ha, hb) < 0.02 || Math.min(ha, hb) > l.height - 0.02) continue
      for (const o of l.openings) {
        if (Math.abs(o.x - mid.x) > flat / 2 + o.width / 2 + 0.2 || Math.abs(o.y - mid.y) > flat / 2 + o.width / 2 + 0.2 || out.across.some((x) => x.o === o)) continue
        const t = inside(o, A, B, ha, hb)
        if (t !== undefined) out.across.push({ l, o, at: v(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t), h: ha + (hb - ha) * t, up: flat < 0.05 })
      }
      const up = flat < 0.05
      const [from, to] = [ha, hb].map((h) => Math.max(0, Math.min(l.height, h)))
      const long = up ? Math.abs(to - from) : flat
      if (long < 0.05 || !isIndoors(l, mid)) continue
      const wall = nearestWall(walls, mid, up ? BY_WALL : 0.3)?.wall
      const by = roomsRound(l, mid)
      const outer = !by.some((x) => inOrOn(x, mid))
      const piece: Piece = { l, a: A, b: B, from, to, up, long, ...(wall && { wall }), by, outer, clipped: where === 'direct' }
      out.pieces.push(piece)
      if (outer) continue
      if (up && !wall) out.loose.push({ ...piece, at: A })
      // along the floor or just under the ceiling it is fixed to that
      if (where === 'direct' && !up && Math.min(from, to) < l.height - 0.15 && Math.max(from, to) > 0.05) out.loose.push(...inTheOpen(piece, walls))
    }
  }
  return out
}

/** It is only worked out for a cable that it makes a difference to, and most are big enough either way. */
const topOf = (b: Building, way: Way): number => (way.top ??= way.over.reduce((m, x) => m + dist(x.a, x.b) * underRoof(b, x.l, x.a, x.b), 0))
/** How much of a straight run over the ceiling of a storey has only a roof above it, from none of it to all of it (1): no storey, and no room in the roof. */
function underRoof(b: Building, l: Level, A: Vec2, B: Vec2): number {
  const over = levelAbove(b, l)
  const bare = (k: number): boolean => {
    const q = lerp(A, B, k)
    if (over && isIndoors(over, q) && (!over.attic || over.rooms.some((r) => !r.open && r.type !== 'loft'))) return false
    // over a conservatory there is glass, and nothing to lay on a cable
    return l.rooms.some((r) => !r.open && r.source !== 'zone' && !OF_BARE_WALLS.has(r.type) && r.type !== 'conservatory' && inOrOn(r, q))
  }
  const long = dist(A, B)
  if (long < 0.5) return bare(0.5) ? 1 : 0
  const most = [0.1, 0.5, 0.9].map(bare)
  if (most.every((x) => x === most[0])) return most[0] ? 1 : 0
  // from under the bedrooms out to an extension: as much as is out there, from the very place where it comes out
  const n = Math.ceil(long / 0.25)
  let much = 0
  for (let i = 0, was = bare(0); i < n; i++) {
    const is = bare((i + 1) / n)
    let [from, to] = [i / n, (i + 1) / n]
    for (let j = 0; j < 20 && is !== was; j++) {
      const k = (from + to) / 2
      if (bare(k) === was) from = k
      else to = k
    }
    if (was) much += (is ? to : from) - i / n
    else if (is) much += (i + 1) / n - to
    was = is
  }
  return much
}

/** Whether a place is in a room or on the wall of it: a cable that runs along the line between two of them is over both. */
const inOrOn = (r: Room, q: Vec2): boolean => pointInPoly(q, r.poly) || fromEdge(r.poly, q) < 0.06

/** How far along a straight run is the middle of what of it is in a doorway or a window, if any is to speak of. */
function inside(o: Opening, A: Vec2, B: Vec2, ha: number, hb: number): number | undefined {
  const [a, b] = [inOpening(o, A), inOpening(o, B)]
  const long = Math.hypot(b.u - a.u, b.w - a.w, hb - ha)
  let [t0, t1] = [0, 1]
  const sides: [number, number, number, number][] = [
    [a.u, b.u, EDGE - o.width / 2, o.width / 2 - EDGE],
    [a.w, b.w, -0.2, 0.2],
    [ha, hb, o.sill + EDGE, o.sill + o.height - EDGE],
  ]
  for (const [p, q, lo, hi] of sides) {
    if (Math.abs(q - p) < 1e-9) {
      if (p < lo || p > hi) return undefined
      continue
    }
    const [x, y] = [(lo - p) / (q - p), (hi - p) / (q - p)]
    t0 = Math.max(t0, Math.min(x, y))
    t1 = Math.min(t1, Math.max(x, y))
  }
  return (t1 - t0) * long >= 0.05 ? (t0 + t1) / 2 : undefined
}

/** The lengths of a straight run through a room that are a step away from any wall. */
function inTheOpen(x: Piece, walls: WallSeg[]): (Piece & { at: Vec2 })[] {
  const n = Math.max(1, Math.round(x.long / 0.2))
  const off = Array.from({ length: n }, (_, i) => (i + 0.5) / n)
    .map((t) => v(x.a.x + (x.b.x - x.a.x) * t, x.a.y + (x.b.y - x.a.y) * t))
    .filter((q) => !nearestWall(walls, q, 0.25))
  return off.length ? [{ ...x, long: (x.long * off.length) / n, at: off[Math.floor(off.length / 2)] }] : []
}

/** A cable, with what the rules ask of it. */
interface Run {
  k: Cable
  c: Circuit | undefined
  r: Route
  type: CableTypeId | undefined
  ends: Item[]
  /** The buildings that it goes about in, and how it goes in each. */
  in: { b: Building; way: Way }[]
}

function runOf(t: Things, k: Cable): Run {
  const c = t.circuit(k.circuitId)
  const r = routeOf(t.p, k, c)
  const ends = [k.a, k.b].flatMap((n) => nodeItem(t.p, n) ?? [])
  const about = new Set(ends.map((x) => x.buildingId))
  // one drawn by hand can be taken through a storey of any other
  if (k.manual) for (const g of k.legs ?? []) if (g?.levelId) about.add(t.storey(g.levelId)?.b.id ?? '')
  const inn = [...about].flatMap((id) => t.building(id) ?? []).filter((b) => !b.grounds)
  return { k, c, r, type: c && cableSize(c, k).type, ends, in: inn.map((b) => ({ b, way: wayOf(r, b) })) }
}

/** Armour, or the ground that it is made for, looks after it: it can go anywhere in a wall, and needs no RCD for being there. */
const isTough = (type: CableTypeId | undefined) => !!type?.startsWith('swa')

// ───────────────────────── One cable ─────────────────────────

/** Which one it is, by what is at its two ends, and where on its way it is spoken of. */
function about(t: Things, x: Run, at?: { b: Building; l: Level; q: Vec2; h: number; room?: Room | string }): Pick<Look, 'title' | 'where' | 'target' | 'circuitId' | 'color' | 'cableIds'> {
  const s = at && t.storey(at.l.id)
  const [a, b] = [x.k.a, x.k.b].map((n) => {
    const end = nodeItem(t.p, n)
    return end ? nameOf(end) : '—'
  })
  return {
    title: `Cable: ${a} to ${b}`,
    where: [x.c && circuitName(t.p, x.c), s && t.whereIn(s, at.room ?? roomBy(at.l, at.q))].filter(Boolean).join(' · '),
    target: { t: 'cable', id: x.k.id, ...(at && { at: { buildingId: at.b.id, levelId: at.l.id, x: at.q.x, y: at.q.y, h: Math.max(0, at.h) } }) },
    ...(x.c && { circuitId: x.c.id, color: x.c.color }),
    cableIds: [x.k.id],
  }
}

/** The rooms with walls that a place is in, or is on a wall of. */
const roomsRound = (l: Level, q: Vec2): Room[] => l.rooms.filter((r) => !r.open && r.source !== 'zone' && (pointInPoly(q, r.poly) || fromEdge(r.poly, q) < 0.2))
const roomBy = (l: Level, q: Vec2): Room | undefined => roomsAt(l, q).find((r) => !r.open) ?? roomsRound(l, q)[0]

/**
 * What is said of one cable. One that was drawn by hand is put back to the app's own way for it with one press,
 * where that way has not the same the matter with it, nor anything else.
 */
function onItsWay(t: Things, x: Run): Look[] {
  const out = [...indoors(t, x), ...underABuilding(t, x), ...inTheHeat(t, x)]
  if (!x.k.manual || !out.length) return out
  const own = onItsWay(t, runOf(t, { ...x.k, manual: undefined, via: [], legs: undefined }))
  if (own.some((y) => !out.some((z) => z.key === y.key))) return out
  const fix: Look['fix'] = {
    label: 'Run it the usual way',
    do: (d) => {
      const k = d.cables.find((y) => y.id === x.k.id)
      if (k) clearRoute(k)
    },
  }
  return out.map((y) => (own.some((z) => z.key === y.key) ? y : { ...y, fix }))
}

/** What is said of the way that a cable is run out of doors. */
const OUT_OF_DOORS = new Set<RouteIssue['code']>(['armour', 'shallow', 'low', 'sunlight', 'road'])
/** What asks for it. The words themselves are older than the numbers are here. */
const REGS: Partial<Record<RouteIssue['code'], string>> = { armour: '522.8.10', shallow: '522.8.10', sunlight: '522.11.1', height: '522.6.202' }
/** That it is in the ground is only taken for so until somebody says how it is run, and that is the one thing to ask. */
const isAsked = (x: Run): boolean => x.r.issues.some((i) => i.code === 'ask-outside')

function indoors(t: Things, x: Run): Look[] {
  const out: Look[] = []
  const { k, type } = x
  const asked = isAsked(x)
  for (const i of x.r.issues) {
    if (asked && OUT_OF_DOORS.has(i.code)) continue
    out.push({ ...look(routeKind(i) as LookKind, k.id, { ...about(t, x), level: i.code === 'ask-outside' ? 'info' : i.level, text: i.text, ...(REGS[i.code] && { reg: REGS[i.code] }) }), key: routeKey(k.id, i) })
  }

  let open = 0
  let stands: { b: Building; q: Piece & { at: Vec2 } } | undefined
  let hidden: { b: Building; l: Level; q: Vec2; h: number } | undefined
  let glass: { b: Building; l: Level; q: Vec2; h: number } | undefined
  const say = (kind: LookKind, id: ID | readonly ID[], says: Pick<Look, 'level' | 'text' | 'where' | 'title' | 'target'> & Partial<Look>) => out.push(look(kind, id, says))
  for (const { b, way } of x.in) {
    for (const o of way.across) {
      // what is in the doorway itself has a line of its own: the cable to it is not to blame
      if (x.ends.some((e) => e.levelId === o.l.id && openingAt(o.l, v(e.x, e.y), e.h) === o.o)) continue
      const by = roomsBy(o.l, o.o)
      const which = by.length > 1 ? `the ${OPENING[o.o.kind]} between ${nameOf(by[0])} and ${nameOf(by[1])}` : `${o.o.kind === 'gap' ? 'an' : 'a'} ${OPENING[o.o.kind]} of ${nameOf(by[0] ?? o.l)}`
      const instead = o.up ? 'Take it up beside it.' : o.o.kind === 'window' ? 'Take it round, over the top or under the floor.' : 'Take it over the top or under the floor.'
      say('kx', [k.id, o.o.id], {
        level: 'warn',
        ...about(t, x, { b, l: o.l, q: o.at, h: o.h, room: by.map(nameOf).join(' to ') }),
        text: o.up ? `This cable goes up or down across ${which}. ${instead}` : `This cable runs across ${which}, ${o.h.toFixed(2)} m up. ${instead}`,
      })
    }
    for (const q of way.loose) {
      // the last of the way to something that stands in the middle of the floor or hangs over it is its own
      if (q.up && x.ends.some((e) => e.levelId === q.l.id && near(v(e.x, e.y), q.at, BY_WALL))) continue
      if (!q.up && x.ends.length > 1 && x.ends.every((e) => !('ways' in e) && pointKind(e.kind).mount === 'ceiling')) continue
      // over everybody's heads in a workplace it is on a tray, and up a column or a machine it is fixed to that
      if (t.p.premises !== 'domestic' && Math.min(q.from, q.to) > 2.3) continue
      if (q.up && t.storey(q.l.id)?.assets.some((a) => isUp(a, q))) continue
      open += q.long
      if (!stands || q.long > stands.q.long) stands = { b, q }
    }
    for (const q of way.pieces) {
      if (!q.wall || q.outer) continue
      const mine = x.ends.filter((e) => e.levelId === q.l.id)
      if (onGlass(q.l, q.a, Math.max(q.from, q.to)) || (!q.up && onGlass(q.l, q.b, q.to))) {
        // something fixed to the glass has a line of its own as well
        if (!mine.some((e) => onGlass(q.l, v(e.x, e.y), e.h))) glass ??= { b, l: q.l, q: q.a, h: Math.max(q.from, q.to) }
        continue
      }
      // on the face of a bare wall it is there to be seen
      if (!q.up || hidden || isTough(type) || q.long < 0.3 || (q.by.length > 0 && q.by.every((r) => OF_BARE_WALLS.has(r.type)))) continue
      // at the eaves of an attic it comes up behind the low wall, and goes on along the rafters
      if (q.l.attic && headAt(b, q.l, q.a) < 1.5) continue
      const s = t.storey(q.l.id)
      if (!s || s.points.some((e) => near(v(e.x, e.y), q.a, BY_WALL)) || s.boards.some((e) => near(v(e.x, e.y), q.a, 0.3)) || inCorner(q.l, q.a)) continue
      // across an opening it has been spoken of, and so has what it goes to where that is in one. Beside the window over a socket the socket shows it
      if (way.across.some((o) => o.l === q.l && near(o.at, q.a, 0.05)) || mine.some((e) => near(v(e.x, e.y), q.a, BY_ITEM + 0.01) || beside(q.l, e, q.a))) continue
      hidden = { b, l: q.l, q: q.a, h: (q.from + q.to) / 2 }
    }
  }
  if (hidden)
    say('kz', k.id, {
      level: 'warn',
      ...about(t, x, hidden),
      text: 'Nothing on the wall shows that this cable goes up or down in it. In a corner of the room, or in line with a socket or a switch, is where one is looked for.',
      reg: '522.6.202',
    })
  if (stands && open > 0.5)
    say('ko', k.id, {
      level: 'warn',
      ...about(t, x, { b: stands.b, l: stands.q.l, q: stands.q.at, h: (stands.q.from + stands.q.to) / 2 }),
      text: `${metres(open)} of this cable ${stands.q.up ? 'stands in the middle of the room, with nothing to fix it to. Take it to a wall.' : 'is strung across the open room, with nothing to fix it to. Take it along a wall, over the ceiling or under the floor.'}`,
      reg: '522.8.4',
      measured: true,
    })
  if (glass) {
    const room = roomBy(glass.l, glass.q)
    say('kg', k.id, { level: 'warn', ...about(t, x, { ...glass, room }), text: `This cable runs up the glass of ${room ? nameOf(room) : 'the room'}. Take it up the frame, or bring it in at the low wall.` })
  }
  return out
}

/** Whether something stands where a cable goes up, as high as that goes, so that there is something to fix it to. */
function isUp(a: Asset, q: Piece): boolean {
  const at = inOpening(a, q.a)
  return Math.abs(at.u) < a.w / 2 + BY_WALL && Math.abs(at.w) < a.d / 2 + BY_WALL && a.h < Math.min(q.from, q.to) + 0.5 && a.h + a.ht > Math.max(q.from, q.to) - 0.5
}

/** Whether a place is just beside the doorway or the window that something is in. */
function beside(l: Level, e: Item, q: Vec2): boolean {
  const o = openingAt(l, v(e.x, e.y), e.h)
  return !!o && Math.hypot(o.x - q.x, o.y - q.y) < o.width / 2 + 0.35
}

/** The storey of a building that stands on the ground, and how far it goes from the middle of it: most cables are nowhere near. */
const stood = new WeakMap<Building, { l: Level; mid: Vec2; far: number } | null>()
function standsOn(b: Building): { l: Level; mid: Vec2; far: number } | null {
  let s = stood.get(b)
  if (s === undefined || !Object.isFrozen(b)) {
    const l = b.levels.find((y) => !y.attic && Math.abs(y.elevation) < 0.6)
    const all = (l?.rooms ?? []).filter((r) => !r.open).flatMap((r) => r.poly.map((q) => toSite(b, q)))
    const mid = all.reduce((m, q) => v(m.x + q.x / all.length, m.y + q.y / all.length), v(0, 0))
    s = l && all.length ? { l, mid, far: Math.max(...all.map((q) => dist(q, mid))) } : null
    stood.set(b, s)
  }
  return s
}

function underABuilding(t: Things, x: Run): Look[] {
  if (x.r.outdoor < 0.6 || (x.r.outside !== 'buried' && x.r.outside !== 'duct') || isAsked(x)) return []
  const out: Look[] = []
  for (const b of t.p.buildings) {
    const g = b.grounds || x.ends.some((e) => e.buildingId === b.id) ? null : standsOn(b)
    if (!g) continue
    let under = 0
    let at: Vec2 | undefined
    for (let i = 1; i < x.r.path.length; i++) {
      if (x.r.where[i - 1] !== x.r.outside) continue
      const [A, B] = [i - 1, i].map((n) => v(x.r.path[n].x, x.r.path[n].z))
      if (closestOnSeg(g.mid, A, B).d > g.far) continue
      const n = Math.ceil(dist(A, B) / 0.25)
      for (let j = 0; j < n; j++) {
        const q = fromSite(b, v(A.x + ((B.x - A.x) * (j + 0.5)) / n, A.y + ((B.y - A.y) * (j + 0.5)) / n))
        if (!isIndoors(g.l, q)) continue
        under += dist(A, B) / n
        at ??= q
      }
    }
    if (!at || under < 0.6) continue
    // on the plan of the grounds, where the cable is drawn: on that of the building over it there is nothing of it to be seen
    const yard = groundsOf(t.p)
    const spot = yard ? { b: yard, l: yard.levels[0], q: fromSite(yard, toSite(b, at)), h: 0 } : { b, l: g.l, q: at, h: 0 }
    out.push(look('ub', [x.k.id, b.id], { level: 'warn', ...about(t, x, spot), where: [x.c && circuitName(t.p, x.c), nameOf(b)].filter(Boolean).join(' · '), text: `This cable goes under ${nameOf(b)}. Take it round: in the ground under a building it can never be dug up.` }))
  }
  return out
}

/** Past a fire, or on the face of the wall over a hob. */
function inTheHeat(t: Things, x: Run): Look[] {
  const out: Look[] = []
  for (const { b, way } of x.in)
    for (const q of way.pieces) {
      if (q.outer || q.long < 0.1) continue
      const s = t.storey(q.l.id)
      if (!s) continue
      const [lo, hi] = [Math.min(q.from, q.to), Math.max(q.from, q.to)]
      const at = { b, l: q.l, q: v((q.a.x + q.b.x) / 2, (q.a.y + q.b.y) / 2), h: (lo + hi) / 2 }
      for (const a of s.assets)
        if (lettersOf(a, t.p) === 'FIR' && !out.some((y) => y.key.endsWith(a.id)) && lo < a.h + a.ht && hi > a.h && passes(a, q))
          out.push(look('kc', [x.k.id, a.id], { level: 'warn', ...about(t, x, at), text: `This cable goes through ${the(called(a))} or right behind it, where it gets hot. Take it round.`, reg: '528.3.1' }))
      // under the plaster it is out of the heat, and what the hob itself is wired with has to get to it
      if (!q.clipped || q.up) continue
      const hob = s.points.find((y) => y.kind === 'hob' && lo > y.h + 0.02 && lo < y.h + 1 && closestOnSeg(v(y.x, y.y), q.a, q.b).d < 0.3 && !x.ends.includes(y))
      if (hob) out.push(look('kh', [x.k.id, hob.id], { level: 'warn', ...about(t, x, { ...at, q: v(hob.x, hob.y) }), text: `This cable is on the face of the wall ${metres(lo - hob.h)} over ${the(nameOf(hob))}, in the heat of it. Take it round.`, reg: '522.2.1' }))
    }
  return out
}

/** Whether a piece of a cable goes through what something fills, or through the wall right behind it. */
function passes(a: Asset, q: Piece): boolean {
  const n = Math.max(1, Math.ceil(dist(q.a, q.b) / 0.1))
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  let hit = 0
  for (let i = 0; i <= n; i++) {
    const [dx, dy] = [q.a.x + ((q.b.x - q.a.x) * i) / n - a.x, q.a.y + ((q.b.y - q.a.y) * i) / n - a.y]
    if (Math.abs(dx * c + dy * s) < a.w / 2 - EDGE && Math.abs(dy * c - dx * s) < a.d / 2 + 0.12) hit++
  }
  return q.up ? hit > 0 : hit > 1
}

// ───────────────────────── All that is on a circuit ─────────────────────────

const ofCircuit = (t: Things, c: Circuit): Pick<Look, 'title' | 'where' | 'target' | 'circuitId' | 'color'> => ({
  title: circuitTitle(t.p, c),
  where: onBoard(t.board(c.boardId)),
  target: { t: 'circuit', id: c.id },
  circuitId: c.id,
  color: c.color,
})

/** Rooms where a cable is fixed to the face of the wall, as often as not, and nothing is plastered over it. */
const OF_BARE_WALLS = new Set<RoomType>(['garage', 'plant', 'store', 'loft', 'cupboard'])

/** Whether a piece of a cable is let into a wall, and not on the face of it. */
function isLetIn(t: Things, x: Run, q: Piece): boolean {
  if (!q.wall || q.outer || q.clipped || q.long < 0.3) return false
  const end = x.ends.find((e) => e.levelId === q.l.id && near(v(e.x, e.y), q.a, BY_WALL) && near(v(e.x, e.y), q.b, BY_WALL))
  const room = end ? t.room(end) : undefined
  return (room ? [room] : q.by).some((r) => !OF_BARE_WALLS.has(r.type))
}

/** Whether the checks of a circuit with no 30 mA RCD (calc.ts) say so already: for its sockets, its lights, a charge point, or what is in a bathroom. */
const isTold = (t: Things, c: Circuit): boolean =>
  c.kind === 'ev' ||
  (c.kind === 'lighting' && t.p.premises === 'domestic') ||
  t.pointsOn(c.id).some((x) => isCharger(x.kind) || (isSocket(x.kind) && c.ocpd.rating <= 32) || hasBath(t.room(x)?.type))

/** Whether a board is that of a place where somebody lives. */
const isHome = (t: Things, boardId: ID): boolean => {
  const b = t.building(t.board(boardId)?.buildingId ?? '')
  return b ? isDwelling(t, b) : t.p.premises === 'domestic'
}

function byCircuit(t: Things, runs: Run[]): Look[] {
  const { p } = t
  const out: Look[] = []
  const mine = new Map<ID, Run[]>()
  for (const x of runs) if (x.c) mine.set(x.c.id, [...(mine.get(x.c.id) ?? []), x])
  const bare = new Map<ID, { c: Circuit; of: ID[] }[]>()
  for (const [id, own] of mine) {
    const c = own[0].c!
    const base = ofCircuit(t, c)
    const lives = isHome(t, c.boardId)
    if (c.kind === 'fire' && !lives) {
      const not = own.filter((x) => x.type !== 'fp' && !isTough(x.type))
      if (not.length)
        out.push(look('cf', id, { ...base, level: 'warn', text: 'The cable of a fire alarm has to go on working in a fire. Use fire-resisting cable, fixed with metal clips.', reg: 'BS 5839-1', cableIds: not.map((x) => x.k.id), mark: { of: not.map((x) => x.k.id) } }))
    }
    const rcd = rcdOf(c, t.board(c.boardId), p)
    // the alarm of a workplace is kept off an RCD on purpose, so that nothing else can turn it off
    if ((rcd?.idn && rcd.idn <= 30) || (c.kind === 'fire' && !lives) || isTold(t, c)) continue
    // through the wall of a bathroom that it does nothing for
    const wet = new Map<ID, { room: Room; at: { b: Building; l: Level; q: Vec2 }; of: Run[] }>()
    const walls = new Set<ID>()
    for (const x of own) {
      if (isTough(x.type)) continue
      for (const { b, way } of x.in)
        for (const q of way.pieces) {
          if (!isLetIn(t, x, q)) continue
          walls.add(x.k.id)
          if (Math.min(q.from, q.to) > 2.25) continue
          for (const r of q.by) {
            if (!hasBath(r.type) || !byTheBath(t, q.l, r, q)) continue
            const had = wet.get(r.id)
            if (had) had.of.push(x)
            else wet.set(r.id, { room: r, at: { b, l: q.l, q: q.a }, of: [x] })
          }
        }
    }
    for (const { room, at, of } of wet.values())
      out.push(
        look('kb', [id, room.id], {
          ...base,
          level: 'warn',
          target: about(t, of[0], { ...at, h: 1.2 }).target,
          text: `A cable of this circuit runs in a wall of ${nameOf(room)}, and has no 30 mA RCD. Near a bath or a shower it needs one, even when it only passes through.`,
          reg: '701.411.3.3',
          cableIds: [...new Set(of.map((x) => x.k.id))],
        }),
      )
    if (walls.size && !wet.size) bare.set(c.boardId, [...(bare.get(c.boardId) ?? []), { c, of: [...walls] }])
  }
  // an old board has none for any of them, and that is one thing to say
  for (const [id, list] of bare) {
    const board = t.board(id)
    const [one, home] = [list.length === 1, isHome(t, id)]
    const [who, names] = [one ? 'Its cables' : `${list.length} circuits here`, one ? '' : `: ${some(list.map((x) => circuitName(t.p, x.c)), 2)}`]
    // in a workplace they are as often in trunking as in the plaster
    const text = home
      ? `${who} go in the walls with no 30 mA RCD${names}. They need one unless they are over 50 mm deep, armoured, or in earthed metal conduit.`
      : `${who} have no 30 mA RCD${names}. Where the cable is less than 50 mm deep in a wall it needs one, or armour, or earthed metal conduit.`
    out.push(look('cr', id, { ...(one || !board ? ofCircuit(t, list[0].c) : { title: nameOf(board), where: t.where(board), target: { t: 'board' as const, id } }), level: home ? 'warn' : 'info', text, reg: '522.6.202', cableIds: list.flatMap((x) => x.of), mark: { of: list.map((x) => x.c.id) } }))
  }
  return out
}

/** Whether a piece of a cable is in the wall of a room by the bath or the shower in it, where the RCD is asked for, or anywhere in its walls where none is drawn. */
function byTheBath(t: Things, l: Level, room: Room, q: Piece): boolean {
  const s = t.storey(l.id)
  // round the corner from it is the wall of the room next door
  if (!s || fromEdge(room.poly, v((q.a.x + q.b.x) / 2, (q.a.y + q.b.y) / 2)) > 0.09) return false
  const tubs = s.assets.filter((a) => /^(BTH|SHR)$/.test(lettersOf(a, t.p) ?? '') && pointInPoly(v(a.x, a.y), room.poly))
  const heads = s.points.filter((y) => y.kind === 'shower' && t.room(y)?.id === room.id)
  if (!tubs.length && !heads.length) return true
  const mid = v((q.a.x + q.b.x) / 2, (q.a.y + q.b.y) / 2)
  const from = [q.a, mid, q.b]
  return (
    heads.some((y) => closestOnSeg(v(y.x, y.y), q.a, q.b).d < 1.2) ||
    tubs.some((a) =>
      from.some((w) => {
        const at = inOpening(a, w)
        return Math.hypot(Math.max(0, Math.abs(at.u) - a.w / 2), Math.max(0, Math.abs(at.w) - a.d / 2)) < 0.6
      }),
    )
  )
}

// ───────────────────────── All that is in a building ─────────────────────────

/** A circuit with a cable that would carry less than is asked of it if there were insulation round it, amps, and how much of that there is, metres. */
interface Small {
  c: Circuit
  carries: number
  asked: number
  long: number
  /** Some of that was drawn there, and not only laid there by the app. */
  drawn: boolean
}

/**
 * Whether what is worked out as clipped to a wall, or let into the plaster of one, would be too small by another method. The drawing
 * does not show what is round a cable, and one that carries enough either way is nothing to look at.
 */
function smallBy(t: Things, c: Circuit, method: RefMethod): Pick<Small, 'c' | 'carries' | 'asked'> | undefined {
  if (c.method !== 'C' || c.insulationMm > 0) return undefined
  let asked = c.kind === 'ring' ? 20 : c.ocpd.rating
  const by = (m: RefMethod) => (tabulatedIt(c.cable, m, c.csa, c.phase === '3P' ? 3 : 1) ?? NaN) * factorCa(CABLE_TYPE[c.cable].temp, c.ambient) * factorCg(m, c.grouped) * (c.ocpd.type === 'BS3036' && c.kind !== 'ring' ? CF_BS3036 : 1)
  const carries = by(method)
  // where it is too small as it is, the circuit has been told
  if (!(carries < asked) || by('C') < asked) return undefined
  // out from the board and back to it is a ring, whatever it was put in as
  if (c.kind === 'radial' && resultFor(t.p, c).looped) asked = 20
  return carries < asked ? { c, carries, asked } : undefined
}

function byBuilding(t: Things, runs: Run[]): Look[] {
  const out: Look[] = []
  const sums = new Map<ID, { walls: Map<ID, Small>; top: Map<ID, Small>; garage: Run[] }>()
  const small = new Map<Circuit, Partial<Record<RefMethod, ReturnType<typeof smallBy>>>>()
  for (const x of runs) {
    const { c } = x
    if (c && !small.has(c)) small.set(c, { A: smallBy(t, c, 'A'), '101': smallBy(t, c, '101') })
    const is = c && !ownSize(c, x.k) ? small.get(c) : undefined
    for (const { b, way } of x.in) {
      let s = sums.get(b.id)
      if (!s) sums.set(b.id, (s = { walls: new Map(), top: new Map(), garage: [] }))
      const count = (to: Map<ID, Small>, of: ReturnType<typeof smallBy>, long: number) => {
        if (!of || long <= 0.05) return
        const had = to.get(of.c.id)
        to.set(of.c.id, { ...of, long: (had?.long ?? 0) + long, drawn: !!had?.drawn || !!x.k.manual })
      }
      if (is?.A) count(s.walls, is.A, way.pieces.reduce((m, q) => (q.wall?.shared === 1 && !q.outer && !q.clipped && !q.by.every((r) => OF_BARE_WALLS.has(r.type)) ? m + q.long : m), 0))
      if (is?.['101'] && t.home(b)) count(s.top, is['101'], topOf(b, way))
      if (x.ends.length === 2 && x.ends.every((e) => e.buildingId === b.id) && b.levels.some((l) => l.rooms.some((r) => r.type === 'garage'))) {
        const [A, B] = x.ends.map((e) => t.room(e)?.type)
        if (A && B && (A === 'garage') !== (B === 'garage')) s.garage.push(x)
      }
    }
  }
  for (const [id, s] of sums) {
    const b = t.building(id)!
    const base = { title: nameOf(b), where: '', target: { t: 'building' as const, id } }
    const say = (kind: 'ki' | 'kl', of: Map<ID, Small>, least: number, place: string, then: string, instead: string) => {
      const list = [...of.values()]
      const long = list.reduce((m, x) => m + x.long, 0)
      // one that is that long to the millimetre is, however the building lies on its plot
      if (long < least - 0.005) return
      const one = list.length === 1 ? list[0] : undefined
      const whose = one ? 'its cable' : `the cable of ${some(list.map((x) => circuitName(t.p, x.c)), 2)}`
      const enough = one ? `${Math.floor(one.carries * 10) / 10} A, less than ${one.asked === one.c.ocpd.rating ? `its ${one.asked} A ${/^BS(88|3036|136)/.test(one.c.ocpd.type) ? 'fuse' : 'breaker'}` : `the ${one.asked} A a ring needs`}` : 'too little'
      // up there is where the app lays it by itself: how it is to lie is something to know then, and nothing that anybody has done wrong
      const level = kind === 'kl' && !list.some((x) => x.drawn) ? 'info' : 'warn'
      out.push(look(kind, id, { ...(one ? ofCircuit(t, one.c) : base), level, text: `About ${Math.max(1, whole(long))} m of ${whose} is ${place}. ${then} it carries ${enough}. ${instead}`, reg: '523.9', measured: true, mark: { of: list.map((x) => x.c.id) } }))
    }
    say('ki', s.walls, 1, 'in outside walls', 'With insulation round it (method A)', 'See what is in them.')
    if (!t.home(b)) continue
    say('kl', s.top, 3, 'over the top ceiling', 'Under more than 100 mm of insulation (method 101)', 'Lay it on top of that.')
    const n = s.garage.length
    if (n) out.push(look('fz', id, { ...base, level: 'info', target: { t: 'cable', id: s.garage[0].k.id }, text: `${n} cable${n > 1 ? 's go' : ' goes'} between the garage and the house. Seal round ${n > 1 ? 'them where they go' : 'it where it goes'} through, with something that stops fire.`, reg: '527.2.1', cableIds: s.garage.map((x) => x.k.id), mark: { of: s.garage.map((x) => x.k.id) } }))
  }
  return out
}

// ───────────────────────── Lights on two circuits, and cables that stop ─────────────────────────

function onTwoCircuits(t: Things): Look[] {
  return (t.p.switching ?? []).flatMap((g) => {
    const lights = [...g.lights, ...(g.fans ?? [])].flatMap((id) => t.point(id) ?? [])
    const plates = g.switches.flatMap((id) => t.point(id) ?? [])
    const lit = new Set(lights.flatMap((x) => x.circuitId ?? []))
    // a plate at the top of the stairs for the lights of two floors is on one of them, and is meant to be
    const shared = (x: Point) => t.p.switching.some((o) => o !== g && o.switches.includes(x.id) && o.lights.some((id) => t.point(id)?.circuitId === x.circuitId))
    const both = new Set([...lit, ...plates.flatMap((x) => (x.circuitId && !shared(x) ? x.circuitId : []))])
    if (!lights.length || both.size < 2) return []
    const names = [...both].flatMap((id) => t.circuit(id) ?? []).map((c) => circuitName(t.p, c))
    return [
      look('cb', g.id, {
        level: 'warn',
        title: some(lights.map(nameOf), 2),
        where: t.where(lights[0]),
        target: { t: 'point', id: lights[0].id },
        text: `${lights.length > 1 ? 'These lights and their' : 'This light and its'} switches are on ${both.size} circuits: ${some(names, 2)}. With one off, the switch or a borrowed neutral can still be live.`,
        reg: '314.4',
        mark: { of: [...both] },
      }),
    ]
  })
}

function looseEnds(t: Things): Look[] {
  return (t.p.tails ?? []).flatMap((x) => {
    const from = nodeItem(t.p, x.from)
    const loc = from && findLevel(t.p, from.buildingId, from.levelId)
    if (!from || !loc) return []
    const end: Vec3 | undefined = tailPath(t.p, x).at(-1)
    const q = end && fromSite(loc.b, v(end.x, end.z))
    const on = end && loc.b.levels.find((l) => end.y > l.elevation - 0.15 && end.y < l.elevation + l.height + 0.15)
    return [
      look('kt', x.id, {
        level: 'info',
        title: `Cable from ${nameOf(from)}`,
        where: t.where(from),
        target: { t: x.from.t === 'b' ? 'board' : 'point', id: from.id, ...(end && q && { at: { buildingId: loc.b.id, levelId: (on ?? loc.l).id, x: q.x, y: q.y, h: Math.max(0, end.y - (on ?? loc.l).elevation) } }) },
        text: 'This cable stops in mid-air: nothing is on the end of it. Carry it on, or take it away.',
      }),
    ]
  })
}
