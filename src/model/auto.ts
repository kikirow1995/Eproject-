// Automatic wiring: which circuit a newly placed item belongs on, and how it
// joins it. Sockets go on a ring for their storey, lights and their switches on
// that storey's lighting circuit, each of them until that is full (fullup.ts),
// and a cooker or shower on a circuit of its own — so placing an item is one
// tap, with nothing to set up first.

import { graphOf, ringInfo } from '../elec/network'
import { findLevel, nodeItem, worldPos } from '../elec/routes'
import { storeys } from '../geom/attic'
import { bbox, closestOnSeg, dist, dist3, fromSite, levelBelow, pointInPoly, roomAt, roomForItem, round, toSite, v } from '../geom/geom'
import { CIRCUIT_TEMPLATES, kindName, POINT_KIND, pointKind } from './catalog'
import { legsOf } from './legs'
import { FEW, isFull } from './fullup'
import { autoSwitch, isLighting, isSwitch, rewireLighting, setSize, tidySwitching } from './lighting'
import { headOver } from './place'
import { addCircuit, addPoint, chainTail, connect, isAsLaid, isRingClosed, nextSlot, ringGap, takeOut, uid } from './ops'
import { outsideCalled } from './site'
import type { Board, Cable, Circuit, CircuitKind, ID, Leg, NodeRef, Placed, Point, Project, Vec2 } from './types'
import { uniqueName } from './ways'

export interface Family {
  id: string
  /** Template a new circuit of this family is made from. */
  template: string
  /** Circuit kinds that count as this family when looking for one to join. */
  kinds: CircuitKind[]
  /** What a new circuit is called. */
  name: string
  /** Names for circuits started by particular items, and templates where theirs is not the usual one. */
  names?: Record<string, string>
  templates?: Record<string, string>
  /** One circuit per storey, one for the building, or one for each appliance. */
  share: 'level' | 'building' | 'each'
  items: string[]
  /** Appliances of which a circuit only ever feeds one. */
  one?: string[]
}

export const FAMILIES: Family[] = [
  { id: 'sockets', template: 'ring', kinds: ['ring', 'radial'], name: 'Sockets', share: 'level', items: ['socket1', 'socket2', 'socket-usb', 'socket-appliance', 'socket-floor', 'fcu', 'fcu-unsw', 'grid-switch', 'flex-outlet', 'socket-out', 'cooker-hood', 'hand-dryer', 'alarm-panel', 'data-cabinet'] },
  {
    id: 'lighting',
    template: 'lights',
    kinds: ['lighting'],
    name: 'Lighting',
    share: 'level',
    items: ['light', 'downlight', 'batten', 'panel-light', 'high-bay', 'strip-light', 'wall-light', 'bulkhead', 'ceiling-fan', 'ceiling-fan-light', 'fan-control', 'outside-light', 'floodlight', 'emergency-light', 'exit-sign', 'switch1', 'switch2', 'switch3', 'switch4', 'switch-2way', 'switch-int', 'dimmer', 'pull-cord', 'pir', 'photocell', 'fan-isolator', 'extractor', 'shaver', 'jb', 'spike-light', 'post-lantern', 'deck-light'],
  },
  { id: 'fire', template: 'smoke', kinds: ['fire'], name: 'Smoke alarms', share: 'building', items: ['smoke', 'heat', 'co', 'call-point', 'sounder', 'fire-panel'] },
  { id: 'heating', template: 'heating', kinds: ['heating'], name: 'Heating', share: 'building', items: ['boiler', 'thermostat', 'timer', 'heater', 'towel-rail', 'ufh', 'ufh-stat', 'cylinder-stat', 'wiring-centre', 'motor-valve', 'heating-pump'] },
  { id: 'cooker', template: 'cooker', kinds: ['cooker'], name: 'Cooker', share: 'each', items: ['cooker-switch', 'cooker-outlet', 'hob'] },
  { id: 'shower', template: 'shower', kinds: ['shower'], name: 'Shower', share: 'each', items: ['shower', 'pull-cord-45'] },
  { id: 'immersion', template: 'immersion', kinds: ['immersion'], name: 'Immersion heater', names: { 'water-heater': 'Water heater' }, share: 'each', items: ['immersion', 'water-heater'], one: ['immersion', 'water-heater'] },
  { id: 'ev', template: 'ev', kinds: ['ev'], name: 'EV charger', share: 'each', items: ['ev', 'ev-post'], one: ['ev', 'ev-post'] },
  { id: 'motor', template: 'motor', kinds: ['motor'], name: 'Motor', names: { 'heat-pump': 'Heat pump', 'gate-motor': 'Gate', pump: 'Pump', 'air-con': 'Air conditioning' }, templates: { 'heat-pump': 'heat-pump' }, share: 'each', items: ['contactor', 'motor', 'heat-pump', 'gate-motor', 'pump', 'air-con'], one: ['motor', 'heat-pump', 'gate-motor', 'pump', 'air-con'] },
  // columns and bollards are looped one to the next on a buried armoured radial
  { id: 'street', template: 'street', kinds: ['radial'], name: 'Site lighting', share: 'building', items: ['lamp-post', 'bollard-light', 'flood-mast', 'sign-light', 'cctv-column'] },
  { id: 'site-power', template: 'site-power', kinds: ['radial'], name: 'Site power', share: 'building', items: ['hook-up', 'pond-pump'] },
  { id: 'industrial', template: 'radial20', kinds: ['radial'], name: 'Industrial socket', share: 'each', items: ['commando'] },
  // for anything at all: with nothing beside them to switch off, they start a plain 20 A circuit, or use an empty one set up for the usual thing
  { id: 'isolator', template: 'radial20', kinds: ['motor'], name: 'Isolator', share: 'each', items: ['isolator'], one: ['isolator'] },
  { id: 'dp-switch', template: 'radial20', kinds: ['immersion'], name: '20 A switch', share: 'each', items: ['dp-switch'], one: ['dp-switch'] },
  { id: 'pv', template: 'solar', kinds: ['solar', 'radial'], name: 'Solar PV', names: { battery: 'Battery storage' }, templates: { battery: 'battery' }, share: 'each', items: ['inverter', 'battery', 'pv-isolator'], one: ['inverter', 'battery'] },
]

const FAMILY_OF = new Map<string, Family>()
for (const f of FAMILIES) for (const k of f.items) FAMILY_OF.set(k, f)

/** The kind of circuit an item goes on; nothing for data, TV and other extra-low-voltage points. */
export const familyOf = (kind: string): Family | undefined => FAMILY_OF.get(kind)

/** What can be put up beside anything to switch it off, and goes on the circuit of whatever that is. */
const ISOLATES = new Set(['isolator', 'dp-switch'])
/** Everything that stands in the cable to one thing, to switch it off. */
const LOCAL = new Set([...ISOLATES, 'cooker-switch', 'pull-cord-45', 'pv-isolator'])
/** Something with a circuit to itself, that is not there to switch another thing off. */
const hasOwn = (kind: string) => FAMILY_OF.get(kind)?.share === 'each' && !LOCAL.has(kind) && !pointKind(kind).control
/** Whether one of these is enough for what a circuit takes. */
const enough = (kind: string, rating: number) => kind !== 'dp-switch' || rating <= 20

type Where = { buildingId: ID; levelId: ID; x?: number; y?: number; angle?: number }

export interface AutoPlan {
  family?: Family
  /** A circuit already there that the item joins… */
  circuitId?: ID
  /** …which was started for the isolator beside it, and is made into what this wants. */
  as?: { template: string; name: string }
  /** …or the circuit that is started for it. */
  create?: { boardId: ID; template: string; name: string }
  /** Asked before there is a place for it: it goes on the circuit of whatever it is put beside. */
  beside?: boolean
  /** Why the item is left unwired. */
  none?: 'elv' | 'no-board'
}

/** What circuits start at. A switch-fuse has a way or two, for a sub-main; a meter and an isolator only stand on the way to a board. */
const LESS: Partial<Record<Board['kind'], number>> = { 'switch-fuse': 1, isolator: 2, meter: 2 }

/** The board a new circuit for something at `at` comes from: one made to hold circuits in the same building, on the same storey for choice, else the first there is anywhere. */
export function boardFor(p: Project, at: Pick<Where, 'buildingId' | 'levelId'>): Board | undefined {
  const less = (b: Board) => LESS[b.kind] ?? 0
  const real = p.boards.filter((b) => less(b) < 2)
  const all = real.length ? real : p.boards
  const here = all.filter((b) => b.buildingId === at.buildingId)
  const off = (b: Board) => less(b) * 2 + (b.levelId === at.levelId ? 0 : 1)
  return [...(here.length ? here : all)].sort((a, b) => off(a) - off(b))[0]
}

const lowerFirst = (s: string) => s.replace(/^./, (m) => m.toLowerCase())

function nameFor(p: Project, fam: Family, kind: string, at: Where, board: Board): string {
  let name = fam.names?.[kind] ?? fam.name
  const loc = findLevel(p, at.buildingId, at.levelId)
  if (loc && fam.share !== 'each') {
    const bits: string[] = []
    if (loc.b.id !== board.buildingId) bits.push(loc.b.name)
    if (fam.share === 'level' && (loc.l.attic || storeys(loc.b).length > 1)) bits.push(loc.l.name)
    if (bits.length) name += ', ' + lowerFirst(bits.join(' '))
  }
  return uniqueName(p, name)
}

/** How near one thing is to another that it is put beside, metres. */
const BESIDE = 4

/** The nearest of these within a few steps of where something is put, in the same room or both of them out of doors. The outside of a wall is out of doors. */
function nearestTo(p: Project, kind: string, at: Where, of: Point[]): Point | undefined {
  if (at.x === undefined || at.y === undefined) return undefined
  const site = (x: Where) => {
    const b = p.buildings.find((q) => q.id === x.buildingId)
    return b ? toSite(b, v(x.x!, x.y!)) : v(Infinity, 0)
  }
  const room = (k: string, x: Where) => {
    const out = pointKind(k).mount === 'wall' ? 0.15 : 0
    const q = v(x.x! + Math.cos(x.angle ?? 0) * out, x.y! + Math.sin(x.angle ?? 0) * out)
    const r = roomAt(findLevel(p, x.buildingId, x.levelId)?.l, q)
    return r && !r.open && pointInPoly(q, r.poly) ? r.id : undefined
  }
  const [here, mine] = [site(at), room(kind, at)]
  return of
    .map((o) => ({ o, d: dist(site(o), here) }))
    .filter(({ o, d }) => d <= BESIDE && room(o.kind, o) === mine)
    .sort((a, b) => a.d - b.d)[0]?.o
}

/** Decide, without changing anything, which circuit an item placed at `at` goes on. */
export function planFor(p: Project, kind: string, at: Where, exceptPoint?: ID): AutoPlan {
  const family = familyOf(kind)
  if (!family) return { none: 'elv' }
  // a bollard or a lantern on a post is street lighting on a site, but in the garden of a house it is garden lighting like any other
  const garden = p.kind !== 'site' && !!p.buildings.find((x) => x.id === at.buildingId)?.grounds
  const isGardenLight = (k: string) => familyOf(k)?.id === 'street' || familyOf(k)?.id === 'lighting'
  const board = boardFor(p, at)
  if (!board) return { family, none: 'no-board' }

  const home = findLevel(p, at.buildingId, at.levelId)
  const level = home?.l
  // with nothing of its own yet, an attic is fed from the storey it is over: the loft light is off the upstairs lights
  const next = home?.l.attic ? levelBelow(home.b, home.l)?.id : undefined
  const room = at.x !== undefined && at.y !== undefined ? roomForItem(level, { ...at, x: at.x, y: at.y, kind }) : undefined
  const pointsOf = (c: Circuit) => p.points.filter((o) => o.circuitId === c.id && o.id !== exceptPoint)
  const circuitOf = (o: Point) => p.circuits.find((c) => c.id === o.circuitId)
  if (ISOLATES.has(kind)) {
    const load = nearestTo(
      p,
      kind,
      at,
      p.points.filter((o) => {
        const c = hasOwn(o.kind) ? circuitOf(o) : undefined
        return c && enough(kind, c.ocpd.rating) && !pointsOf(c).some((x) => LOCAL.has(x.kind))
      }),
    )
    if (load) return { family, circuitId: load.circuitId }
  }
  // circuits of the right kind that hold nothing from another family
  const cands = p.circuits
    .filter((c) => family.kinds.includes(c.kind) || (garden && isGardenLight(kind) && (c.kind === 'lighting' || c.kind === 'radial')))
    .map((c) => ({ c, pts: pointsOf(c) }))
    .filter((x) => x.pts.every((o) => familyOf(o.kind) === family || (hasOwn(kind) && x.c.kind !== 'radial' && ISOLATES.has(o.kind)) || (garden && isGardenLight(kind) && isGardenLight(o.kind) && o.buildingId === at.buildingId)))
  const byWay = (a: { c: Circuit }, b: { c: Circuit }) => a.c.way - b.c.way
  // one set up beforehand and still empty: on this board, or on another in the same building, never on somebody else's
  const near = new Set(p.boards.filter((b) => b.buildingId === board.buildingId).map((b) => b.id))
  const empty = () => {
    // solar on an older job is on a radial, but a radial with nothing on it yet is there for sockets
    const free = cands.filter((x) => x.pts.length === 0 && near.has(x.c.boardId) && (family.id !== 'pv' || x.c.kind === 'solar')).sort(byWay)
    return free.find((x) => x.c.boardId === board.id) ?? free[0]
  }

  let pick: { c: Circuit } | undefined
  if (family.share === 'level') {
    const scored = cands
      .map((x) => {
        const here = x.pts.filter((o) => o.levelId === at.levelId)
        const inRoom = room ? here.filter((o) => roomForItem(level, o)?.id === room.id).length : 0
        const under = !here.length && next ? x.pts.filter((o) => o.levelId === next).length : 0
        return { ...x, score: here.length ? (inRoom ? 2 : 1) : under ? 0.5 : 0, n: here.length || under }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.n - a.n || byWay(a, b))
    // one with as much on it as there should be is left at that, and the next goes on another like it, or starts one if the board has a way for it. The lights of a room stay together, with their switch
    const full = (x: (typeof scored)[number]) => !pointKind(kind).control && !(isLighting(x.c) && x.score === 2) && isFull(p, x.c, x.pts, kind, at, level)
    const [best] = scored
    pick = scored.find((x) => x.c.kind === best.c.kind && !full(x)) ?? empty()
    if (!pick && best && (best.pts.length < FEW || nextSlot(p, board.id).way > board.ways)) pick = best
  } else if (family.share === 'building') {
    pick = cands.filter((x) => x.pts.some((o) => o.buildingId === at.buildingId)).sort(byWay)[0] ?? empty()
  } else {
    // solar has an isolator either side of its inverter
    const full = (pts: Point[]) => pts.filter((o) => o.kind === kind).length > (kind === 'pv-isolator' ? 1 : 0) || (!!family.one?.includes(kind) && pts.some((o) => family.one!.includes(o.kind)))
    const near = (x: { pts: Point[] }) => (x.pts.some((o) => o.levelId === at.levelId && roomForItem(level, o)?.id === room?.id) ? 0 : 1)
    pick = cands.filter((x) => x.pts.length > 0 && x.pts.some((o) => o.buildingId === at.buildingId) && !full(x.pts)).sort((a, b) => near(a) - near(b) || byWay(a, b))[0] ?? empty()
  }
  if (pick) return { family, circuitId: pick.c.id }
  // out in a garden a new circuit is a small buried armoured one, not the house's twin and earth or a site's street lighting
  const template = garden && family.id === 'lighting' ? 'garden' : garden && (family.id === 'site-power' || family.id === 'street') ? (family.id === 'street' ? 'garden' : 'garden-power') : (family.templates?.[kind] ?? family.template)
  const made = { boardId: board.id, template, name: nameFor(p, family, kind, at, board) }
  if (garden && (family.id === 'site-power' || family.id === 'street' || family.id === 'lighting')) made.name = uniqueName(p, `${outsideCalled(p)} ${family.id === 'site-power' ? 'power' : 'lighting'}`)
  if (hasOwn(kind)) {
    // its isolator was put up first: the plain circuit started for that and nothing else is this one's
    const rating = CIRCUIT_TEMPLATES.find((t) => t.id === template)?.ocpd.rating ?? 0
    const lone = nearestTo(
      p,
      kind,
      at,
      p.points.filter((o) => {
        const c = ISOLATES.has(o.kind) && enough(o.kind, rating) ? circuitOf(o) : undefined
        return c?.kind === 'radial' && c.name.replace(/ \d+$/, '') === familyOf(o.kind)!.name && pointsOf(c).length === 1
      }),
    )
    if (lone) return { family, circuitId: lone.circuitId, as: { template, name: made.name } }
  }
  return { family, create: made, ...(ISOLATES.has(kind) && at.x === undefined ? { beside: true } : {}) }
}

const itemOf = (p: Project, n: NodeRef): Placed | undefined => (n.t === 'b' ? p.boards.find((b) => b.id === n.id) : p.points.find((o) => o.id === n.id))

/** Put a point on a ring and leave the ring closed: it goes into whichever leg it lengthens least. */
function joinRing(p: Project, c: Circuit, pt: Point) {
  const me: NodeRef = { t: 'p', id: pt.id }
  const board: NodeRef = { t: 'b', id: c.boardId }
  const feeds = p.cables.filter((x) => x.circuitId === c.id && x.role === 'feed')
  const g = graphOf(c.id, c.boardId, feeds, () => 1, [])
  const ring = ringInfo(g)
  if (!ring) {
    // a gap part-way round is where it goes
    const gap = ringGap(p, c.id)
    if (gap) {
      connect(p, c.id, gap.a, me, 'feed')
      connect(p, c.id, me, gap.b, 'feed')
      return
    }
    // carry on from the far end, and bring the return leg back to the board
    const tail = chainTail(p, c.id) ?? board
    connect(p, c.id, tail, me, 'feed')
    connect(p, c.id, me, board, 'feed', true)
    return
  }
  const at = worldPos(p, pt)
  const span = (n: NodeRef) => {
    const it = itemOf(p, n)
    return it ? dist3(worldPos(p, it), at) : Infinity
  }
  // the legs of the ring itself, with spurs left out
  const legs = new Set([...ring.ringEdges].map((i) => g.edges[i].cable))
  // of two that come to the same, as those to the only socket there is do, it is not the one that somebody has drawn that is cut
  const loop = feeds.filter((k) => legs.has(k)).sort((a, b) => Number(isAsLaid(b)) - Number(isAsLaid(a)))
  let best = loop[0]
  let bestCost = Infinity
  for (const x of loop) {
    const a = itemOf(p, x.a)
    const b = itemOf(p, x.b)
    if (!a || !b) continue
    const cost = span(x.a) + span(x.b) - dist3(worldPos(p, a), worldPos(p, b))
    if (cost < bestCost) {
      bestCost = cost
      best = x
    }
  }
  p.cables.splice(p.cables.indexOf(best), 1, ...cutInto(p, best, me))
}

/**
 * The two cables there are in place of one that something has been put into: each of the same sort as it was, and run
 * the same way. A route drawn by hand keeps its corners, those before the item on one of them and the rest on the other.
 */
function cutInto(p: Project, k: Cable, me: NodeRef): [Cable, Cable] {
  const { lengthOverride: _length, measured: _measured, test: _test, legs: _legs, ...rest } = k
  const first: Cable = { ...rest, id: uid(), b: me, via: [] }
  const second: Cable = { ...rest, id: uid(), a: me, via: [] }
  const home = (n: NodeRef) => p.buildings.find((b) => b.id === nodeItem(p, n)?.buildingId)
  const [from, mine] = [home(k.a), home(me)]
  if (!k.manual || !k.via.length || !from || !mine) {
    delete first.manual
    delete second.manual
    return [first, second]
  }
  // the corners are in the plan of the building that the cable starts in
  const at = (n: NodeRef) => fromSite(from, toSite(home(n) ?? from, nodeItem(p, n)!))
  const line = [at(k.a), ...k.via, at(k.b)]
  const here = at(me)
  let i = 0
  for (let n = 1; n < line.length - 1; n++) if (closestOnSeg(here, line[n], line[n + 1]).d < closestOnSeg(here, line[i], line[i + 1]).d) i = n
  const legs = legsOf(k)
  const own = nodeItem(p, k.a)!.levelId
  const keep = (list: (Leg | null)[]) => (list.some(Boolean) ? { legs: list.map((l) => l && { ...l, levelId: l.levelId ?? own }) } : {})
  Object.assign(first, { via: k.via.slice(0, i).map((q) => ({ ...q })) }, keep(legs.slice(0, i + 1)))
  Object.assign(second, { via: k.via.slice(i).map((q) => fromSite(mine, toSite(from, q))) }, keep(legs.slice(i)))
  return [first, second]
}

/**
 * Move a point onto another circuit, or off all of them. It is wired on from the end of that circuit, or put into a
 * ring that is whole or only just begun — unless `wire` is false, when there is a cable being drawn to it.
 */
export function assignCircuit(p: Project, pointId: ID, circuitId: ID | undefined, wire = true) {
  const pt = p.points.find((x) => x.id === pointId)
  if (!pt || pt.circuitId === circuitId) return
  const me: NodeRef = { t: 'p', id: pointId }
  const old = p.circuits.find((c) => c.id === pt.circuitId)
  takeOut(p, me, !isLighting(old))
  pt.circuitId = circuitId
  tidySwitching(p)
  // a switch whose lights have stayed behind is free to work whatever is waiting for one where it has come to
  if (isSwitch(pt.kind)) p.switching = p.switching.filter((g) => setSize(g) || g.switches.length > 1 || g.switches[0] !== pt.id)
  if (old && isLighting(old)) rewireLighting(p, old.id)
  const next = p.circuits.find((c) => c.id === circuitId)
  if (!next) return
  if (isLighting(next)) {
    autoSwitch(p, pt)
    rewireLighting(p, next.id)
    return
  }
  if (!wire) return
  const control = pointKind(pt.kind).control
  // the first two things on a ring make it one, out to them and back: what comes after is put into it
  const others = p.points.filter((o) => o.circuitId === next.id && o.id !== pt.id).length
  if (next.kind === 'ring' && !control && (others < 2 || isRingClosed(p, next.id) || ringGap(p, next.id))) return joinRing(p, next, pt)
  const tail = chainTail(p, next.id)
  if (tail) connect(p, next.id, tail, me, control ? 'switch' : 'feed')
}

/** The cable that brings the supply to something on a circuit: the last of the way from the board. */
function feedTo(p: Project, c: Circuit, id: ID): Cable | undefined {
  const feeds = p.cables.filter((x) => x.circuitId === c.id && x.role === 'feed')
  const by = new Map<ID, Cable>()
  const queue = [c.boardId]
  while (queue.length) {
    const at = queue.shift()!
    for (const k of feeds) {
      const next = k.a.id === at ? k.b.id : k.b.id === at ? k.a.id : c.boardId
      if (next === c.boardId || by.has(next)) continue
      by.set(next, k)
      queue.push(next)
    }
  }
  return by.get(id)
}

/** What something is called in the middle of a sentence: "heat pump", but "EV charger". */
const inSentence = (kind: string) => (/^[A-Z]{2}/.test(kindName(kind)) ? kindName(kind) : lowerFirst(kindName(kind)))

/** Connect a point into a circuit the way an electrician would run it. */
export function joinCircuit(p: Project, pt: Point, c: Circuit): string | undefined {
  pt.circuitId = c.id
  const me: NodeRef = { t: 'p', id: pt.id }
  const k = pointKind(pt.kind)
  if (c.kind === 'ring' && !k.control) return void joinRing(p, c, pt)
  if (isLighting(c)) {
    // lights and switches: decide what works what, then lay the cables out to suit
    const note = autoSwitch(p, pt)
    rewireLighting(p, c.id)
    return note
  }

  const at = worldPos(p, pt)
  const near = (pool: Point[]) => pool.reduce((m, o) => (dist3(worldPos(p, o), at) < dist3(worldPos(p, m), at) ? o : m), pool[0])
  // whatever a cable can be taken on from
  const mates = p.points.filter((o) => o.id !== pt.id && o.circuitId === c.id && !pointKind(o.kind).control)
  const level = findLevel(p, pt.buildingId, pt.levelId)?.l

  // what switches one thing off goes in the cable that feeds it
  const loads = LOCAL.has(pt.kind) && !mates.some((o) => o.kind === pt.kind) ? mates.filter((o) => hasOwn(o.kind)) : []
  const feed = loads.length ? feedTo(p, c, near(loads).id) : undefined
  if (feed) {
    p.cables.splice(p.cables.indexOf(feed), 1, ...cutInto(p, feed, me))
    return `In the supply to the ${inSentence(near(loads).kind)}`
  }

  if (k.control) {
    // a switch drops from the thing it controls: the nearest in its room, else on its storey
    const works = c.kind === 'lighting' ? mates.filter((o) => POINT_KIND[o.kind]?.group === 'Lighting') : mates
    const here = works.filter((o) => o.levelId === pt.levelId)
    const room = roomForItem(level, pt)
    const inRoom = here.filter((o) => roomForItem(level, o)?.id === room?.id)
    const pool = inRoom.length ? inRoom : here.length ? here : works
    if (pool.length) {
      connect(p, c.id, { t: 'p', id: near(pool).id }, me, 'switch')
      return undefined
    }
  } else if (familyOf(pt.kind)?.share !== 'each' && mates.length) {
    // alarms and the like loop on from the nearest one already there
    const here = mates.filter((o) => o.levelId === pt.levelId)
    connect(p, c.id, { t: 'p', id: near(here.length ? here : mates).id }, me, 'feed')
    return undefined
  }
  const tail = chainTail(p, c.id)
  if (tail) connect(p, c.id, tail, me, 'feed')
  return undefined
}

export interface AutoResult {
  plan: AutoPlan
  circuitId?: ID
  circuitName?: string
  /** A new circuit was started for it. */
  created: boolean
  /** What it was set to switch, or be switched by, in words. */
  note?: string
}

/** Make a circuit started for something else what a new one of this sort would be, on the way that it has. */
function become(c: Circuit, { template, name }: { template: string; name: string }) {
  const t = CIRCUIT_TEMPLATES.find((x) => x.id === template)
  if (t) Object.assign(c, { name, kind: t.kind, ocpd: { ...t.ocpd }, rcd: t.rcd, cable: t.cable, csa: t.csa, cpc: t.cpc, method: t.method, ib: t.ib })
}

/** Wire an unwired point to wherever it belongs, starting a circuit for it if there is none. */
export function wireAuto(p: Project, pt: Point): AutoResult {
  const plan = planFor(p, pt.kind, pt, pt.id)
  if (plan.none) return { plan, created: false }
  const c = plan.circuitId ? p.circuits.find((x) => x.id === plan.circuitId) : addCircuit(p, plan.create!.boardId, plan.create!.template, { name: plan.create!.name })
  if (!c) return { plan, created: false }
  if (plan.as) become(c, plan.as)
  // a new lighting circuit is wired the way the last one was
  if (!plan.circuitId && isLighting(c)) {
    const last = [...p.circuits].reverse().find((x) => x.id !== c.id && isLighting(x) && x.lightWiring)
    if (last) c.lightWiring = last.lightWiring
  }
  const note = joinCircuit(p, pt, c) ?? (plan.as && `Wired after its isolator, whose circuit is now ${c.name}`)
  return { plan, circuitId: c.id, circuitName: c.name, created: !plan.circuitId, note }
}

/** Place an item and wire it automatically. */
export function placeAuto(p: Project, kind: string, at: Placed, opts: Partial<Point> = {}): AutoResult & { pointId: ID } {
  const pt = addPoint(p, kind, at, undefined, undefined, opts)
  // the store hands back a draft: look the point up again so that edits land on it
  const live = p.points.find((o) => o.id === pt.id) ?? pt
  return { ...wireAuto(p, live), pointId: pt.id }
}

/** Items that belong on a circuit but are not on one yet. */
export const loosePoints = (p: Project): Point[] => p.points.filter((o) => !o.circuitId && !!familyOf(o.kind))

/** Wire every loose item — used when the first board arrives after the items. */
export function wireLoose(p: Project): { wired: number; circuits: number } {
  let wired = 0
  let circuits = 0
  for (const pt of loosePoints(p)) {
    const r = wireAuto(p, pt)
    if (r.circuitId) wired++
    if (r.created) circuits++
  }
  return { wired, circuits }
}

/**
 * Lay a ceiling item out evenly over a room, in rows along its longer side, and
 * wire each one. Spots that fall outside an L-shaped room are left out.
 */
export function addGrid(p: Project, buildingId: ID, levelId: ID, poly: Vec2[], kind: string, rows: number, perRow: number, wire = true): { placed: number; circuitName?: string } {
  const loc = findLevel(p, buildingId, levelId)
  const level = loc?.l
  if (!level || poly.length < 3) return { placed: 0 }
  const bb = bbox(poly)
  const w = bb.maxX - bb.minX
  const h = bb.maxY - bb.minY
  const wide = w >= h
  let placed = 0
  let circuitName: string | undefined
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < perRow; i++) {
      // back and forth, so that each light loops on from its neighbour
      const c = r % 2 ? perRow - 1 - i : i
      const along = (c + 0.5) / perRow
      const across = (r + 0.5) / rows
      const at = wide ? { x: bb.minX + along * w, y: bb.minY + across * h } : { x: bb.minX + across * w, y: bb.minY + along * h }
      if (!pointInPoly(at, poly)) continue
      const where: Placed = { buildingId, levelId, x: round(at.x, 0.01), y: round(at.y, 0.01), h: pointKind(kind).mount === 'ceiling' ? headOver(loc.b, level, at) : pointKind(kind).h, angle: 0 }
      if (wire) circuitName = placeAuto(p, kind, where).circuitName ?? circuitName
      else addPoint(p, kind, where)
      placed++
    }
  return { placed, circuitName }
}
