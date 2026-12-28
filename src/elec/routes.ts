// World positions and modelled cable routes.
//
// World coordinates: x/z are site plan coordinates (metres), y is height above
// site datum. Indoors a cable rises (or drops) in the wall from each accessory
// to the void it is run in — over the ceiling or under the floor — and runs
// square to the building there, keeping to where there is a floor or ceiling
// to carry it and going round stairwell openings. Out of doors it is buried,
// drawn into a duct, slung from a catenary wire or clipped to a surface. A
// route can also be drawn by hand, corner to corner.

import { closestOnSeg, dist, dist3, fromSite, levelAbove, levelBelow, levelWalls, nearestWall, toSite, v } from '../geom/geom'
import { headAt, slopeBreaks, toEaves } from '../geom/attic'
import { merge, type Region } from '../geom/regions'
import { kept } from '../geom/still'
import { canRun, floorType, gapTo, inWell, joistsCrossed, nearestEdge, pieceAt, roomsOut, routeInVoid, voidAbove, voidUnder, wallRoute, type VoidSpace } from '../geom/voids'
import { CABLE_TYPE } from './bs7671'
import { cableSize } from './cables'
import { pointKind } from '../model/catalog'
import { isAway } from '../model/away'
import { groundHeight } from '../model/ground'
import { roadsCrossed } from '../model/site'
import type { Board, Building, Cable, CableTail, Circuit, ID, Leg, Level, NodeRef, OutsideRun, Placed, Point, Project, RouteMode, Road, Vec2, Vec3 } from '../model/types'

export function findLevel(p: Project, buildingId: ID, levelId: ID): { b: Building; l: Level } | undefined {
  const b = p.buildings.find((x) => x.id === buildingId)
  const l = b?.levels.find((x) => x.id === levelId)
  return b && l ? { b, l } : undefined
}

export function worldPos(p: Project, it: Placed): Vec3 {
  const loc = findLevel(p, it.buildingId, it.levelId)
  if (!loc) return { x: it.x, y: it.h, z: it.y }
  const s = toSite(loc.b, v(it.x, it.y))
  // out of doors things stand on the ground as it is there: up on a deck, down in a sunken garden
  const lift = loc.b.grounds && p.ground?.length ? groundHeight(p, s) : 0
  return { x: s.x, y: loc.l.elevation + it.h + lift, z: s.y }
}

export const nodeKey = (n: NodeRef) => `${n.t}:${n.id}`

// Boards and points are looked up by id for every cable, every time anything is
// drawn or worked out. A list that can no longer change (every saved state of a
// job is frozen) is indexed once and the index kept for as long as the list is.
const idIndex = new WeakMap<object, Map<ID, unknown>>()
function byId<T extends { id: ID }>(list: T[], id: ID): T | undefined {
  if (!Object.isFrozen(list)) return list.find((x) => x.id === id)
  let m = idIndex.get(list) as Map<ID, T> | undefined
  if (!m) {
    m = new Map<ID, T>()
    for (const x of list) if (!m.has(x.id)) m.set(x.id, x)
    idIndex.set(list, m)
  }
  return m.get(id)
}

export function nodeItem(p: Project, n: NodeRef): Board | Point | undefined {
  return n.t === 'b' ? byId(p.boards, n.id) : byId(p.points, n.id)
}

export function nodeName(p: Project, n: NodeRef): string {
  const it = nodeItem(p, n)
  if (!it) return '—'
  if (n.t === 'b') return (it as Board).name
  const pt = it as Point
  return pt.label || pointKind(pt.kind).label
}

type Item = Board | Point
type Indoor = Exclude<RouteMode, 'auto'>

const isBoard = (it: Item): it is Board => 'ways' in it
const mountOf = (it: Item) => (isBoard(it) ? 'wall' : pointKind(it.kind).mount)
const isCeiling = (it: Item) => mountOf(it) === 'ceiling'

// ───────────────────────── Where a cable is run ─────────────────────────

/** What a stretch of a route is. */
export type Where = 'drop' | 'ceiling' | 'floor' | 'wall' | 'direct' | OutsideRun

export interface RouteIssue {
  level: 'fail' | 'warn' | 'info'
  code: 'well' | 'solid' | 'blocked' | 'ask-outside' | 'armour' | 'shallow' | 'low' | 'sunlight' | 'road' | 'zone'
  text: string
}

/** What a remark on the way a cable is run is put away under. */
export const routeKey = (cable: ID, i: Pick<RouteIssue, 'code'>) => `r:${cable}:${i.code}`
export const routeKind = (i: Pick<RouteIssue, 'code'>) => `r:${i.code}`
/** The ones that have not been put away. */
export const routeIssues = (p: Pick<Project, 'away'>, cable: ID, list: RouteIssue[]) => (p.away ? list.filter((i) => !isAway(p, routeKey(cable, i), routeKind(i))) : list)

export interface Route {
  path: Vec3[]
  /** What each stretch is: `where[i]` runs from `path[i]` to `path[i + 1]`. */
  where: Where[]
  /** Where the indoor part is run. */
  mode: Indoor
  /** Metres run out of doors. */
  outdoor: number
  /** How the outdoor part is installed (buried until it has been decided). */
  outside: OutsideRun
  /** Joists the run crosses in timber floors and ceilings. */
  joists: number
  issues: RouteIssue[]
}

export const OUTSIDE_RUNS: { id: OutsideRun; label: string; short: string; at: number; atLabel: string; min: number; max: number; advice: string }[] = [
  {
    id: 'buried',
    label: 'Buried straight in the ground',
    short: 'Buried',
    at: 0.5,
    atLabel: 'Depth',
    min: 0.2,
    max: 1.5,
    advice: 'Armoured cable (SWA) or one with an earthed metal sheath, deep enough not to be disturbed — commonly 450–500 mm under a garden or path and 600 mm or more under a drive or where the ground is dug — on a bed of sand with warning tape about 150 mm above it. Reference method D2.',
  },
  {
    id: 'duct',
    label: 'In a buried duct or conduit',
    short: 'In a duct',
    at: 0.5,
    atLabel: 'Depth',
    min: 0.2,
    max: 1.5,
    advice: 'Drawn into a duct or heavy-gauge conduit at the same depths as a buried cable, with warning tape above. The duct has to give the same protection as armour would, or the cable is armoured as well. Reference method D1.',
  },
  {
    id: 'catenary',
    label: 'Overhead on a catenary wire',
    short: 'Overhead',
    at: 3.5,
    atLabel: 'Height',
    min: 2,
    max: 8,
    advice: 'Hung from a tensioned catenary wire fixed at both ends, in a cable that stands sunlight and weather. At least 3.5 m above ground where no vehicles can go and 5.2 m where they can (5.8 m over a road). Leave a drip loop at each end.',
  },
  {
    id: 'surface',
    label: 'Clipped to an outside wall or fence',
    short: 'On the surface',
    at: 0.5,
    atLabel: 'Height',
    min: 0,
    max: 4,
    advice: 'Clipped direct or in conduit where it will not get knocked, in a cable that stands sunlight and weather (armoured, or in conduit). Not along a fence that may be replaced or blown down. Reference method C, or B in conduit.',
  },
]
export const OUTSIDE_RUN = Object.fromEntries(OUTSIDE_RUNS.map((o) => [o.id, o])) as Record<OutsideRun, (typeof OUTSIDE_RUNS)[number]>

const indoors = new WeakMap<Level, Region[]>()
/** The indoor area of a storey, taken out to the outside face of its walls. */
export function indoorArea(l: Level): Region[] {
  return kept(indoors, l, () => merge(roomsOut(l)))
}

/** Whether a place on a storey is indoors (or on an outside wall), rather than out in the open. */
export function isIndoors(l: Level, at: Vec2): boolean {
  const area = indoorArea(l)
  // nothing drawn yet: there is no outdoors to be in
  return !area.length || pieceAt(area, at) >= 0
}

interface End {
  it: Item
  b: Building
  l: Level
  at: Vec2
  W: Vec3
  indoor: boolean
  piece: number
}

function endOf(p: Project, it: Item): End | undefined {
  const loc = findLevel(p, it.buildingId, it.levelId)
  if (!loc) return undefined
  const at = v(it.x, it.y)
  const area = indoorArea(loc.l)
  // the open ground of a site is out of doors everywhere
  const piece = loc.b.grounds ? -1 : area.length ? pieceAt(area, at) : 0
  return { it, b: loc.b, l: loc.l, at, W: worldPos(p, it), indoor: piece >= 0, piece }
}

interface Zone {
  mode: Indoor
  /** The void the run is in, for the two void modes. */
  space?: VoidSpace
  y: number
  /** Along the underside of a sloping roof, the height at each place (in the building's own plan). */
  yAt?: (q: Vec2) => number
  /** Under a solid floor: nothing can be run there. */
  solid?: boolean
  /** The building and storey the run is in, where that is not simply that of the cable's ends. */
  b?: Building
  l?: Level
  /** A surface run with no height given: it slopes evenly from one end of the cable to the other. */
  slope?: boolean
}

const CEILING_UP = 0.08
const FLOOR_DOWN = 0.08

/** How far under the slope of a roof a cable clipped to the rafters is. */
const RAFTER_DOWN = 0.03
/** The height of a cable along the rafters of an attic, at a place in it. */
const rafterY = (b: Building, l: Level, q: Vec2) => l.elevation + Math.max(0.02, headAt(b, l, q) - RAFTER_DOWN)

const above = (b: Building, l: Level): Zone =>
  l.attic
    ? // an attic has no ceiling void: overhead there means along the rafters, up and down the slope
      { mode: 'ceiling', space: voidAbove(b, l), y: l.elevation + l.height - RAFTER_DOWN, yAt: (q) => rafterY(b, l, q), b, l }
    : { mode: 'ceiling', space: voidAbove(b, l), y: l.elevation + l.height + CEILING_UP }
const under = (b: Building, l: Level): Zone => ({ mode: 'floor', space: voidUnder(b, l), y: l.elevation - FLOOR_DOWN, solid: floorType(b, l) === 'solid' })

/** Fixed to the wall over a door or a window: a cable up to it from the floor would hang in the opening. */
function overOpening(e: End): boolean {
  if (mountOf(e.it) !== 'wall') return false
  return e.l.openings.some((o) => {
    const [c, s] = [Math.cos(o.angle), Math.sin(o.angle)]
    const [dx, dy] = [e.at.x - o.x, e.at.y - o.y]
    return Math.abs(dx * c + dy * s) < o.width / 2 + 0.03 && Math.abs(dy * c - dx * s) < 0.3 && e.it.h > (o.sill ?? 0) + o.height - 0.05
  })
}
/** Up by the ceiling: an extractor, its isolator, a wall light. */
const upHigh = (e: End) => mountOf(e.it) === 'wall' && e.it.h > e.l.height * 0.7
/** Wired from overhead, whatever the floor is made of. */
const fromAbove = (e: End) => isCeiling(e.it) || overOpening(e)

/** Where the wiring to one accessory is normally run. */
function zoneForEnd(e: End, forced: RouteMode): Zone {
  if (forced === 'ceiling') return above(e.b, e.l)
  if (forced === 'floor') return under(e.b, e.l)
  if (forced === 'wall' || forced === 'direct') return { mode: forced, y: e.W.y }
  if (fromAbove(e)) return above(e.b, e.l)
  // sockets and switches are wired from under a timber floor, and from the ceiling over a solid one
  return floorType(e.b, e.l) === 'solid' ? above(e.b, e.l) : under(e.b, e.l)
}

/** Where a cable between two accessories in the same building is normally run. */
function zoneForPair(a: End, b: End, forced: RouteMode): Zone {
  const hi = a.l.elevation >= b.l.elevation ? a : b
  const lo = hi === a ? b : a
  const same = a.l.id === b.l.id
  if (forced === 'ceiling') return above(hi.b, hi.l)
  if (forced === 'floor') return under(hi.b, hi.l)
  if (forced === 'direct') return { mode: 'direct', y: a.W.y }
  if (forced === 'wall' && same) return { mode: 'wall', y: a.W.y }
  if (same) {
    if (fromAbove(a) || fromAbove(b) || (upHigh(a) && upHigh(b))) return above(a.b, a.l)
    return zoneForEnd(a, 'auto')
  }
  // up into an attic: through the joists under its floor, whatever it is going to
  if (hi.l.attic) return under(hi.b, hi.l)
  // an attic over an extension is lower than the storey beside it: the same joists serve both
  if (lo.l.attic) return under(lo.b, lo.l)
  if (fromAbove(hi)) return above(hi.b, hi.l)
  if (isCeiling(lo.it)) return above(lo.b, lo.l)
  return floorType(hi.b, hi.l) === 'solid' ? above(hi.b, hi.l) : under(hi.b, hi.l)
}

const forcedMode = (cable: Cable, circuit: Circuit | undefined): RouteMode => {
  const legacy = (m: RouteMode | 'buried') => (m === 'buried' ? 'auto' : m)
  const own = legacy(cable.route)
  return own !== 'auto' ? own : legacy(circuit?.route ?? 'auto')
}

// ───────────────────────── Two runs at every accessory ─────────────────────────

interface Slot {
  /** Where in the row this cable lands, and how many there are. */
  i: number
  n: number
}

let slotCache: { cables: Cable[]; points: Point[]; boards: Board[]; map: Map<string, Slot> } | null = null

/** Each cable at an accessory gets its own place side by side, so an in and an out show as two runs. */
function slots(p: Project): Map<string, Slot> {
  if (slotCache && slotCache.cables === p.cables && slotCache.points === p.points && slotCache.boards === p.boards) return slotCache.map
  const at = new Map<string, { cable: Cable; end: 'a' | 'b'; key: number }[]>()
  p.cables.forEach((c, idx) => {
    const A = nodeItem(p, c.a)
    const B = nodeItem(p, c.b)
    if (!A || !B) return
    const add = (me: Item, other: Item, n: NodeRef, end: 'a' | 'b') => {
      // order along the wall by where each cable is heading, so the runs do not cross
      const tx = -Math.sin(me.angle)
      const ty = Math.cos(me.angle)
      const same = me.buildingId === other.buildingId
      const along = same ? (other.x - me.x) * tx + (other.y - me.y) * ty : 0
      const k = nodeKey(n)
      if (!at.has(k)) at.set(k, [])
      at.get(k)!.push({ cable: c, end, key: along + idx * 1e-6 })
    }
    add(A, B, c.a, 'a')
    add(B, A, c.b, 'b')
  })
  const map = new Map<string, Slot>()
  for (const list of at.values()) {
    list.sort((x, y) => x.key - y.key)
    list.forEach((e, i) => map.set(`${e.cable.id}:${e.end}`, { i, n: list.length }))
  }
  if (Object.isFrozen(p.cables)) slotCache = { cables: p.cables, points: p.points, boards: p.boards, map }
  return map
}

/** Where a cable meets the wall at an accessory, and where it sets off from in the void. */
function landing(e: End, slot: Slot | undefined, spread: number): { foot: Vec2; lane: Vec2 } {
  if (!slot || spread <= 0 || slot.n < 2) return { foot: e.at, lane: e.at }
  const board = isBoard(e.it)
  const gap = Math.min(spread, (board ? 0.4 : 0.5) / slot.n)
  const s = (slot.i - (slot.n - 1) / 2) * gap
  if (mountOf(e.it) !== 'wall') {
    const q = v(e.at.x + s, e.at.y + s)
    return { foot: q, lane: q }
  }
  const nx = Math.cos(e.it.angle)
  const ny = Math.sin(e.it.angle)
  const foot = v(e.at.x - ny * s, e.at.y + nx * s)
  const out = 0.06 + slot.i * Math.min(spread * 0.75, 0.5 / slot.n)
  return { foot, lane: v(foot.x + nx * out, foot.y + ny * out) }
}

// ───────────────────────── Building a route ─────────────────────────

interface Stretch {
  zone: Zone | 'out'
  /** Site plan coordinates. */
  pts: Vec2[]
}

/** How high a run in or on a wall is when a stretch does not say. */
export const WALL_H = 0.45

/** The storey a stretch is in: the one it names, or else the one the cable sets off from. */
function legHome(p: Project, leg: Leg | null | undefined, home: { b: Building; l: Level }): { b: Building; l: Level } {
  if (leg?.levelId) for (const b of p.buildings) for (const l of b.levels) if (l.id === leg.levelId) return { b, l }
  return home
}

/** The height a stretch drawn by hand is run at. One with nothing said is shown in the ceiling. */
export function legY(p: Project, leg: Leg | null | undefined, home: { b: Building; l: Level }, itemH = WALL_H, at?: Vec2): number {
  const { b, l } = legHome(p, leg, home)
  if (l.attic && at && leg?.in !== 'floor') {
    const top = rafterY(b, l, at)
    return !leg || leg.in === 'ceiling' ? top : Math.min(top, l.elevation + Math.max(0, leg.h ?? itemH))
  }
  if (!leg || leg.in === 'ceiling') return l.elevation + l.height + CEILING_UP
  if (leg.in === 'floor') return l.elevation - FLOOR_DOWN
  return l.elevation + Math.max(0, Math.min(l.height, leg.h ?? itemH))
}

/**
 * The heights between which the joist space over a storey's ceiling (or under
 * its floor) lies. The floor void of one storey and the ceiling void of the
 * one below are the same space, so either way of saying it falls in the band.
 */
export function voidBand(b: Building, l: Level, which: 'ceiling' | 'floor'): [number, number] {
  // the slopes of an attic come all the way down to its floor
  if (which === 'ceiling' && l.attic) return [l.elevation + 0.015, l.elevation + l.height + 0.3]
  if (which === 'ceiling') {
    const up = levelAbove(b, l)
    const lo = l.elevation + l.height - 0.01
    return [lo, up ? up.elevation + 0.01 : lo + 0.6]
  }
  const dn = levelBelow(b, l)
  const hi = l.elevation + 0.01
  return [dn ? dn.elevation + dn.height - 0.01 : hi - 0.6, hi]
}

/**
 * The run of a loose end, lifted into 3D the way a cable's is: from its item,
 * each stretch at its own height with a rise or drop at the corners, to where
 * it has been left.
 */
export function tailPath(p: Project, t: CableTail): Vec3[] {
  const it = nodeItem(p, t.from)
  const loc = it ? findLevel(p, it.buildingId, it.levelId) : undefined
  if (!it || !loc) return []
  const path: Vec3[] = [worldPos(p, it)]
  const push = (q: Vec3) => {
    if (dist3(path[path.length - 1], q) > 0.004) path.push(q)
  }
  let cur = toSite(loc.b, v(it.x, it.y))
  for (const c of t.pts) {
    const q = toSite(loc.b, c.at)
    if (loc.l.attic) {
      const y = (s: Vec2) => legY(p, c.leg, loc, it.h, fromSite(loc.b, s))
      for (const s of slopeBreaks(cur, q, y)) push({ x: s.x, y: y(s), z: s.y })
    } else {
      const y = legY(p, c.leg, loc, it.h)
      push({ x: cur.x, y, z: cur.y })
      push({ x: q.x, y, z: q.y })
    }
    cur = q
  }
  push({ x: cur.x, y: legY(p, t.end, loc, it.h, fromSite(loc.b, cur)), z: cur.y })
  return path
}

/** The zone a stretch drawn by hand is run in. The same stretch asked for twice gives the one zone, so that runs join up. */
function legZones(p: Project, cable: Cable, a: End): (i: number) => Zone | undefined {
  const made = new Map<string, Zone>()
  return (i) => {
    const leg: Leg | null | undefined = cable.legs?.[i]
    if (!leg) return undefined
    const key = `${leg.in}|${leg.levelId ?? ''}|${leg.h ?? ''}`
    const hit = made.get(key)
    if (hit) return hit
    let b = a.b
    let l = a.l
    if (leg.levelId) {
      for (const bb of p.buildings) {
        const ll = bb.levels.find((x) => x.id === leg.levelId)
        if (ll) {
          b = bb
          l = ll
        }
      }
    }
    let z: Zone
    if (leg.in === 'ceiling') z = { ...above(b, l), b, l }
    else if (leg.in === 'floor') z = { ...under(b, l), b, l }
    else z = { mode: leg.in, y: l.elevation + Math.max(0, Math.min(l.height, leg.h ?? WALL_H)), b, l, slope: leg.in === 'direct' && leg.h === undefined }
    made.set(key, z)
    return z
  }
}

const near = (z: Zone, b: Building, site: Vec2): boolean => {
  // the grounds have no ceiling or floor to run a cable in: all of them is out of doors
  if (b.grounds) return false
  const q = fromSite(b, site)
  if (z.space) return !z.space.region.length || gapTo(z.space.region, q) <= 0.2
  return false
}

function build(p: Project, cable: Cable, circuit: Circuit | undefined, spread: number): Route {
  const none: Route = { path: [], where: [], mode: 'ceiling', outdoor: 0, outside: 'buried', joists: 0, issues: [] }
  const ia = nodeItem(p, cable.a)
  const ib = nodeItem(p, cable.b)
  if (!ia || !ib) return none
  const a = endOf(p, ia)
  const b = endOf(p, ib)
  if (!a || !b) return { ...none, path: [worldPos(p, ia), worldPos(p, ib)], where: ['direct'] }

  const issues: RouteIssue[] = []
  const forced = forcedMode(cable, circuit)
  const sameBuilding = a.b.id === b.b.id
  const together = sameBuilding && a.indoor && b.indoor && (a.l.id !== b.l.id || a.piece === b.piece)
  const zoneA = sameBuilding && a.indoor && b.indoor ? zoneForPair(a, b, forced) : zoneForEnd(a, forced)
  const zoneB = sameBuilding && a.indoor && b.indoor ? zoneA : zoneForEnd(b, forced)
  const sl = spread > 0 ? slots(p) : undefined
  const la = landing(a, sl?.get(`${cable.id}:a`), spread)
  const lb = landing(b, sl?.get(`${cable.id}:b`), spread)
  // a run in or on the wall stays on the wall: it does not step out into the room
  const legIn = (i: number) => (cable.manual ? cable.legs?.[i]?.in : undefined)
  const firstIn = legIn(0) ?? zoneA.mode
  const lastIn = legIn(cable.via.length) ?? zoneB.mode
  if (firstIn === 'wall' || firstIn === 'direct') la.lane = la.foot
  if (lastIn === 'wall' || lastIn === 'direct') lb.lane = lb.foot
  const siteA = (q: Vec2) => toSite(a.b, q)
  const siteB = (q: Vec2) => toSite(b.b, q)
  let blocked = false

  /** A run inside one building from one place to another, in that end's zone. */
  const inside = (e: End, z: Zone, from: Vec2, to: Vec2): Vec2[] => {
    if (z.space && !z.solid) {
      const r = routeInVoid(z.space, from, to)
      if (r.blocked) blocked = true
      return r.pts
    }
    if (z.mode === 'wall') return wallRoute(e.l, from, to) ?? [from, to]
    if (z.space) {
      // a solid floor: shown where it was asked for, and flagged
      const dx = Math.abs(to.x - from.x)
      const dy = Math.abs(to.y - from.y)
      return dx < 0.05 || dy < 0.05 ? [from, to] : [from, dx >= dy ? v(to.x, from.y) : v(from.x, to.y), to]
    }
    return [from, to]
  }

  const stretches: Stretch[] = []
  if (cable.manual) {
    // drawn by hand: straight from corner to corner, indoors wherever there is a building under it
    const corners = [siteA(la.foot), ...(la.lane !== la.foot ? [siteA(la.lane)] : []), ...cable.via.map(siteA), ...(lb.lane !== lb.foot ? [siteB(lb.lane)] : []), siteB(lb.foot)]
    const legZone = legZones(p, cable, a)
    // which stretch each corner-to-corner step belongs to: the steps to and from the accessories go with the first and last
    const lead = la.lane !== la.foot ? 1 : 0
    const stepLeg = (i: number) => Math.max(0, Math.min(cable.via.length, i - 1 - lead))
    let leg: Zone | undefined
    const tagAt = (q: Vec2): Zone | 'out' => {
      if (leg) {
        // a stretch with its own place to run: there, wherever there is a building to carry it
        const lb2 = leg.b ?? a.b
        const ll2 = leg.l ?? a.l
        if (lb2.grounds) return 'out'
        return (leg.space ? near(leg, lb2, q) : isIndoors(ll2, fromSite(lb2, q))) ? leg : 'out'
      }
      if (zoneA.space ? near(zoneA, a.b, q) : a.indoor && isIndoors(a.l, fromSite(a.b, q))) return zoneA
      if (zoneB !== zoneA && (zoneB.space ? near(zoneB, b.b, q) : b.indoor && isIndoors(b.l, fromSite(b.b, q)))) return zoneB
      return 'out'
    }
    let cur: Stretch | null = null
    const put = (tag: Zone | 'out', q: Vec2) => {
      if (!cur || cur.zone !== tag) {
        const last = cur ? cur.pts[cur.pts.length - 1] : undefined
        cur = { zone: tag, pts: last ? [last] : [] }
        stretches.push(cur)
      }
      const end = cur.pts[cur.pts.length - 1]
      if (!end || dist(end, q) > 0.005) cur.pts.push(q)
    }
    leg = legZone(0)
    let tag = leg ? tagAt(corners[0]) : a.indoor ? zoneA : tagAt(corners[0])
    put(tag, corners[0])
    for (let i = 1; i < corners.length; i++) {
      const s = corners[i - 1]
      const e = corners[i]
      const L = dist(s, e)
      const n = Math.max(1, Math.ceil(L / 0.2))
      let prevT = 0
      const was = leg
      leg = legZone(stepLeg(i))
      if (leg !== was) {
        // a new stretch: it starts where the last one stopped, in its own place
        const first = tagAt(s)
        if (first !== tag) {
          tag = first
          put(tag, s)
        }
      }
      for (let k = 1; k <= n; k++) {
        const t = k / n
        const q = v(s.x + (e.x - s.x) * t, s.y + (e.y - s.y) * t)
        const last = i === corners.length - 1 && k === n
        const here = last && b.indoor && !leg ? zoneB : tagAt(q)
        if (here !== tag) {
          // find where along this step the run goes in or out
          let lo = prevT
          let hi = t
          for (let it = 0; it < 12; it++) {
            const m = (lo + hi) / 2
            if (tagAt(v(s.x + (e.x - s.x) * m, s.y + (e.y - s.y) * m)) === tag) lo = m
            else hi = m
          }
          const edge = v(s.x + (e.x - s.x) * hi, s.y + (e.y - s.y) * hi)
          put(tag, edge)
          tag = here
          put(tag, edge)
        }
        prevT = t
      }
      put(tag, e)
    }
  } else if (together) {
    // something hung from the slope of an attic, fed through its floor: the cable comes up at the eaves and
    // is clipped along the rafter to it, rather than standing up through the middle of the room
    const slung = (e: End) => !!e.l.attic && isCeiling(e.it) && zoneA.mode === 'floor'
    const footA = slung(a) ? toEaves(a.b, a.l, la.lane) : undefined
    const footB = slung(b) ? toEaves(b.b, b.l, lb.lane) : undefined
    if (footA) stretches.push({ zone: above(a.b, a.l), pts: [la.foot, footA].map(siteA) })
    const mid = inside(a, zoneA, footA ?? la.lane, footB ?? lb.lane)
    stretches.push({ zone: zoneA, pts: [...(!footA && la.lane !== la.foot ? [la.foot] : []), ...mid, ...(!footB && lb.lane !== lb.foot ? [lb.foot] : [])].map(siteA) })
    if (footB) stretches.push({ zone: above(b.b, b.l), pts: [footB, lb.foot].map(siteB) })
  } else {
    // out of one building (or piece of one) and into another
    const areaA = indoorArea(a.l)
    const areaB = indoorArea(b.l)
    const exitA = a.indoor && areaA.length ? siteA(nearestEdge(areaA[a.piece], fromSite(a.b, siteB(b.at)))) : undefined
    const exitB = b.indoor && areaB.length ? siteB(nearestEdge(areaB[b.piece], fromSite(b.b, exitA ?? siteA(a.at)))) : undefined
    if (exitA) stretches.push({ zone: zoneA, pts: [...(la.lane !== la.foot ? [la.foot] : []), ...inside(a, zoneA, la.lane, fromSite(a.b, exitA))].map(siteA) })
    stretches.push({ zone: 'out', pts: [exitA ?? siteA(a.at), exitB ?? siteB(b.at)] })
    if (exitB) stretches.push({ zone: zoneB, pts: [...inside(b, zoneB, fromSite(b.b, exitB), lb.lane), ...(lb.lane !== lb.foot ? [lb.foot] : [])].map(siteB) })
  }

  // lift the plan route into 3D
  const outside: OutsideRun = cable.outside ?? 'buried'
  const info = OUTSIDE_RUN[outside]
  const at = Math.max(info.min, Math.min(info.max, cable.outsideAt ?? info.at))
  const outY = outside === 'buried' || outside === 'duct' ? -at : at
  let planTotal = 0
  for (const s of stretches) for (let i = 1; i < s.pts.length; i++) planTotal += dist(s.pts[i - 1], s.pts[i])
  const path: Vec3[] = [a.W]
  const where: Where[] = []
  const push = (q: Vec3, w: Where) => {
    const last = path[path.length - 1]
    if (dist3(last, q) < 0.004) return
    const flat = Math.hypot(q.x - last.x, q.z - last.z) < 0.004
    where.push(flat ? 'drop' : w)
    path.push(q)
  }
  let run = 0
  let outdoor = 0
  let joists = 0
  let well = false
  let solid = false
  let offWall = false
  let offZone: number | undefined
  const crossed = new Set<Road>()
  // a run set to one side of an accessory steps across to it at the accessory's own height
  const first = stretches[0]?.pts[0]
  if (first) push({ x: first.x, y: a.W.y, z: first.y }, 'drop')
  for (const s of stretches) {
    const z = s.zone
    const w: Where = z === 'out' ? outside : z.mode
    if (z !== 'out' && z.space) {
      const bld = z.b ?? (z === zoneA ? a.b : b.b)
      const local = s.pts.map((q) => fromSite(bld, q))
      if (z.solid) solid = true
      else joists += joistsCrossed(z.space, local)
      // only the run itself is checked, not the last step to an accessory on the edge of an opening
      for (let i = 1; i < local.length && !well; i++) {
        const L = dist(local[i - 1], local[i])
        const n = Math.max(1, Math.ceil(L / 0.15))
        for (let k = 0; k <= n; k++) {
          const q = v(local[i - 1].x + ((local[i].x - local[i - 1].x) * k) / n, local[i - 1].y + ((local[i].y - local[i - 1].y) * k) / n)
          if (dist(q, local[0]) < 0.3 || dist(q, local[local.length - 1]) < 0.3) continue
          if (inWell(z.space, q)) well = true
        }
      }
    }
    if (z !== 'out' && z.mode === 'wall' && z.b && z.l && s.pts.length > 1) {
      // a stretch put in the wall by hand: it has to be along a wall, and in a zone where a cable is expected
      const ws = levelWalls(z.l)
      const h = z.y - z.l.elevation
      let len = 0
      for (let i = 1; i < s.pts.length; i++) {
        const m = fromSite(z.b, v((s.pts[i - 1].x + s.pts[i].x) / 2, (s.pts[i - 1].y + s.pts[i].y) / 2))
        len += dist(s.pts[i - 1], s.pts[i])
        if (ws.length && dist(s.pts[i - 1], s.pts[i]) > 0.4 && !nearestWall(ws, m, 0.4)) offWall = true
      }
      const inLine = [a, b].some((e) => e.l.id === z.l!.id && Math.abs(e.it.h - h) <= 0.08)
      if (len > 0.3 && !inLine && z.l.height - h > 0.15 + 1e-6) offZone = h
    }
    let s0: Vec2 | undefined
    s.pts.forEach((q, i) => {
      if (i > 0) {
        const d = dist(s.pts[i - 1], q)
        run += d
        if (z === 'out') {
          outdoor += d
          for (const r of roadsCrossed(p, s.pts[i - 1], q)) crossed.add(r)
        }
      }
      let y: number
      if (z === 'out') y = outY
      else if (z.mode === 'direct' && (z.slope || !z.b)) y = a.W.y + (b.W.y - a.W.y) * (planTotal > 0 ? run / planTotal : 0)
      else if (z.mode === 'wall' && !z.b) y = z === zoneA ? a.W.y : b.W.y
      else y = z.y
      const bld = z === 'out' ? undefined : (z.b ?? (z === zoneA ? a.b : b.b))
      const lvl = z === 'out' ? undefined : (z.l ?? (z === zoneA ? a.l : b.l))
      if (z !== 'out' && z.yAt && bld) {
        // up and over with the roof
        const h = (s: Vec2) => z.yAt!(fromSite(bld, s))
        for (const s of i > 0 ? slopeBreaks(s0!, q, h) : [q]) push({ x: s.x, y: h(s), z: s.y }, w)
      } else {
        if (lvl?.attic && bld && z !== 'out' && z.mode !== 'floor') y = Math.min(y, rafterY(bld, lvl, fromSite(bld, q)))
        push({ x: q.x, y, z: q.y }, w)
      }
      s0 = q
    })
  }
  const lastStretch = stretches[stretches.length - 1]
  const last = lastStretch?.pts[lastStretch.pts.length - 1]
  if (last) push({ x: last.x, y: b.W.y, z: last.y }, 'drop')
  push(b.W, 'drop')

  const mode = zoneA.mode
  if (solid) issues.push({ level: 'fail', code: 'solid', text: 'This is set to run under a solid floor. Nothing can be run through concrete — use the ceiling void or the wall, or change the floor to timber if it is a suspended one.' })
  if (well) issues.push({ level: 'fail', code: 'well', text: 'This crosses a stairwell opening, where there is no floor or ceiling to carry a cable. Take it round the opening.' })
  else if (blocked) issues.push({ level: 'warn', code: 'blocked', text: 'No way round was found within the floor or ceiling, so this is shown going straight across. Route it by hand.' })
  if (offWall) issues.push({ level: 'warn', code: 'zone', text: 'Part of this is set to run in the wall, but it is not drawn along one. Move its corners onto the wall, or run that stretch in the ceiling or under the floor.' })
  if (offZone !== undefined)
    issues.push({
      level: 'warn',
      code: 'zone',
      text: `A stretch runs along in the wall ${offZone.toFixed(2)} m up, which is not level with the accessory at either end or within 150 mm of the ceiling. A cable buried less than 50 mm deep has to keep to those zones, or be protected (earthed metal conduit or the like).`,
    })
  if (outdoor > 0.3) {
    if (!cable.outside) issues.push({ level: 'warn', code: 'ask-outside', text: `${outdoor.toFixed(1)} m of this cable is out of doors. Choose how it is run — until then it is taken as buried.` })
    const made = circuit ? cableSize(circuit, cable).type : undefined
    const type = made ? CABLE_TYPE[made] : undefined
    const armoured = made ? made === 'swa70' || made === 'swa90' : true
    if (outside === 'buried' && !armoured) issues.push({ level: 'fail', code: 'armour', text: `${type?.short ?? 'This cable'} must not be buried straight in the ground. Use armoured cable (SWA), or run it in a duct.` })
    if ((outside === 'buried' || outside === 'duct') && at < 0.45) issues.push({ level: 'warn', code: 'shallow', text: `${Math.round(at * 1000)} mm is shallow. A buried cable has to be deep enough not to be disturbed — commonly at least 450 mm, and 600 mm or more under a drive or dug ground.` })
    if (outside === 'catenary' && at < 3.5) issues.push({ level: 'warn', code: 'low', text: `${at.toFixed(1)} m is low for an overhead span. Allow at least 3.5 m where there are no vehicles and 5.2 m where there are.` })
    // where it crosses a road or a yard that vehicles use
    const driven = [...crossed].filter((r) => r.kind !== 'path')
    if (driven.length) {
      const names = driven.map((r) => r.name).join(', ')
      const road = driven.some((r) => r.kind === 'road')
      const need = road ? 5.8 : 5.2
      if ((outside === 'buried' || outside === 'duct') && at >= 0.45 && at < 0.6) issues.push({ level: 'warn', code: 'road', text: `This goes under ${names} at ${Math.round(at * 1000)} mm. Under anything vehicles use, allow 600 mm or more — and a duct, so it can be replaced without digging up the surface.` })
      else if (outside === 'catenary' && at >= 3.5 && at < need) issues.push({ level: 'warn', code: 'road', text: `This goes over ${names} at ${at.toFixed(1)} m. Overhead, allow at least ${need} m ${road ? 'across a road' : 'where vehicles can get to'}.` })
      else if (outside === 'surface') issues.push({ level: 'warn', code: 'road', text: `This is set to run on the surface, but it crosses ${names}. Take it under in a duct, or overhead.` })
    }
    if ((outside === 'catenary' || outside === 'surface' || outside === 'duct') && made === 'te') issues.push({ level: 'warn', code: 'sunlight', text: outside === 'duct' ? 'Twin & earth in a buried duct is only acceptable if the duct gives the protection armour would. Armoured cable is the usual choice.' : 'Twin & earth does not stand sunlight and weather. Use a cable made for outdoors (armoured, or a rubber-sheathed flex), or run it in conduit.' })
  }
  return { path, where, mode, outdoor, outside, joists, issues }
}

// ───────────────────────── Remembered routes ─────────────────────────

interface Memo {
  a: Item | undefined
  b: Item | undefined
  circuit: Circuit | undefined
  /** The buildings the two ends are in — all a modelled run depends on. */
  ba: Building | undefined
  bb: Building | undefined
  /** Every building, for a run drawn by hand: its stretches can be put in any of them. */
  buildings: Building[] | undefined
  roads: Road[] | undefined
  /** The lie of the ground, where an end stands out on it. */
  ground: Project['ground']
  onGround: boolean
  routes: Map<string, Route>
}
const memo = new WeakMap<Cable, Memo>()

/** Whether two states of a board or point are the same as far as a route goes: where it is and what it is, not its name, notes or readings. */
const samePlace = (x: Item | undefined, y: Item | undefined): boolean => {
  if (x === y) return true
  if (!x || !y) return false
  if (x.buildingId !== y.buildingId || x.levelId !== y.levelId || x.x !== y.x || x.y !== y.y || x.h !== y.h || x.angle !== y.angle) return false
  const bx = isBoard(x)
  return bx === isBoard(y) && (bx || (x as Point).kind === (y as Point).kind)
}
/** A route asks only two things of its circuit: where it is to be run, and what the cable is. */
const sameRun = (x: Circuit | undefined, y: Circuit | undefined): boolean => x === y || (!!x && !!y && x.route === y.route && x.cable === y.cable)

/** The modelled route of a cable. `spread` sets the runs at each accessory side by side for drawing. */
export function routeOf(p: Project, cable: Cable, circuit?: Circuit, spread = 0): Route {
  if (!Object.isFrozen(cable)) return build(p, cable, circuit, spread)
  const a = nodeItem(p, cable.a)
  const b = nodeItem(p, cable.b)
  const ba = a && p.buildings.find((x) => x.id === a.buildingId)
  const bb = b && p.buildings.find((x) => x.id === b.buildingId)
  let m = memo.get(cable)
  // A route is kept until something it was worked out from changes: the two
  // ends being somewhere else, the buildings they are in, the roads, the ground
  // an outdoor end stands on. Naming a point, noting something against it or
  // putting a reading in changes none of those.
  const kept =
    !!m &&
    samePlace(m.a, a) &&
    samePlace(m.b, b) &&
    sameRun(m.circuit, circuit) &&
    m.roads === p.roads &&
    (cable.manual ? m.buildings === p.buildings : m.ba === ba && m.bb === bb) &&
    (!m.onGround || m.ground === p.ground)
  if (!m || !kept) {
    m = { a, b, circuit, ba, bb, buildings: p.buildings, roads: p.roads, ground: p.ground, onGround: !!ba?.grounds || !!bb?.grounds, routes: new Map() }
    memo.set(cable, m)
  } else if (m.a !== a || m.b !== b || m.circuit !== circuit || m.buildings !== p.buildings || m.ground !== p.ground) {
    // the same as far as the route goes: remember these so the next look is a quick one
    m.a = a
    m.b = b
    m.circuit = circuit
    m.ba = ba
    m.bb = bb
    m.buildings = p.buildings
    m.ground = p.ground
  }
  let key = '0'
  if (spread > 0) {
    const s = slots(p)
    const sa = s.get(`${cable.id}:a`)
    const sb = s.get(`${cable.id}:b`)
    key = `${spread}|${sa?.i}/${sa?.n}|${sb?.i}/${sb?.n}`
  }
  let r = m.routes.get(key)
  if (!r) m.routes.set(key, (r = build(p, cable, circuit, spread)))
  return r
}

/** Polyline of a cable in world coordinates. */
export function cablePath(p: Project, cable: Cable, circuit?: Circuit, spread = 0): Vec3[] {
  return routeOf(p, cable, circuit, spread).path
}

export function pathLength(pts: Vec3[]): number {
  let L = 0
  for (let i = 1; i < pts.length; i++) L += dist3(pts[i - 1], pts[i])
  return L
}

/** How high a run is at a place that it passes, seen from above: where it turns down a wall there, as high as it was when it came to it. */
export function highOn(path: Vec3[], at: Vec2): number {
  let best = { off: Infinity, y: path[0]?.y ?? 0 }
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const c = closestOnSeg(at, v(a.x, a.z), v(b.x, b.z))
    if (c.d < best.off - 0.005) best = { off: c.d, y: a.y + (b.y - a.y) * c.t }
  }
  return best.y
}

/** Installed length of a cable in metres, including the project slack allowance. */
export function cableLength(p: Project, cable: Cable, circuit?: Circuit): number {
  if (cable.lengthOverride !== undefined && cable.lengthOverride > 0) return cable.lengthOverride
  const r = routeOf(p, cable, circuit)
  // measured once for each route that is kept
  let L = runLength.get(r)
  if (L === undefined) runLength.set(r, (L = pathLength(r.path)))
  return L * (1 + (p.slackPct ?? 0) / 100)
}
const runLength = new WeakMap<Route, number>()

/** The corners of a cable's present route on plan, in the 'a' end's building coordinates: what a hand-drawn route starts from. */
export function routeCorners(p: Project, cable: Cable, circuit?: Circuit): Vec2[] {
  const a = nodeItem(p, cable.a)
  const loc = a && findLevel(p, a.buildingId, a.levelId)
  if (!loc) return []
  const path = routeOf(p, cable, circuit).path
  const flat: Vec2[] = []
  for (const q of path) {
    const s = v(q.x, q.z)
    if (!flat.length || dist(flat[flat.length - 1], s) > 0.02) flat.push(s)
  }
  return flat.slice(1, -1).map((q) => fromSite(loc.b, q))
}

/** Whether a place in a void can carry a cable — used while a route is being drawn. */
export { canRun }
