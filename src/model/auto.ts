// Automatic wiring: which circuit a newly placed item belongs on, and how it
// joins it. Sockets go on a ring for their storey, lights and their switches on
// that storey's lighting circuit, a cooker or shower on a circuit of its own —
// so placing an item is one tap, with nothing to set up first.

import { findLevel, nodeKey, worldPos } from '../elec/routes'
import { storeys } from '../geom/attic'
import { bbox, dist3, levelBelow, pointInPoly, roomForItem, round } from '../geom/geom'
import { POINT_KIND, pointKind } from './catalog'
import { autoSwitch, isLighting, rewireLighting } from './lighting'
import { headOver } from './place'
import { addCircuit, addPoint, chainTail, connect, sameNode, uid } from './ops'
import type { Board, Cable, Circuit, CircuitKind, ID, NodeRef, Placed, Point, Project, Vec2 } from './types'

export interface Family {
  id: string
  /** Template a new circuit of this family is made from. */
  template: string
  /** Circuit kinds that count as this family when looking for one to join. */
  kinds: CircuitKind[]
  /** What a new circuit is called. */
  name: string
  /** Names for circuits started by particular items. */
  names?: Record<string, string>
  /** One circuit per storey, one for the building, or one for each appliance. */
  share: 'level' | 'building' | 'each'
  items: string[]
  /** Appliances of which a circuit only ever feeds one. */
  one?: string[]
}

export const FAMILIES: Family[] = [
  { id: 'sockets', template: 'ring', kinds: ['ring', 'radial'], name: 'Sockets', share: 'level', items: ['socket1', 'socket2', 'socket-floor', 'fcu', 'fcu-unsw', 'flex-outlet', 'socket-out'] },
  {
    id: 'lighting',
    template: 'lights',
    kinds: ['lighting'],
    name: 'Lighting',
    share: 'level',
    items: ['light', 'downlight', 'batten', 'wall-light', 'ceiling-fan', 'ceiling-fan-light', 'fan-control', 'outside-light', 'floodlight', 'emergency-light', 'exit-sign', 'switch1', 'switch2', 'switch3', 'switch-2way', 'dimmer', 'pull-cord', 'pir', 'fan-isolator', 'extractor', 'shaver', 'jb', 'spike-light', 'post-lantern', 'deck-light'],
  },
  { id: 'fire', template: 'smoke', kinds: ['fire'], name: 'Smoke alarms', share: 'building', items: ['smoke', 'heat', 'co', 'call-point', 'sounder'] },
  { id: 'heating', template: 'heating', kinds: ['heating'], name: 'Heating', share: 'building', items: ['boiler', 'thermostat', 'timer', 'heater', 'towel-rail'] },
  { id: 'cooker', template: 'cooker', kinds: ['cooker'], name: 'Cooker', share: 'each', items: ['cooker-switch', 'cooker-outlet', 'hob'] },
  { id: 'shower', template: 'shower', kinds: ['shower'], name: 'Shower', share: 'each', items: ['shower'] },
  { id: 'immersion', template: 'immersion', kinds: ['immersion'], name: 'Immersion heater', share: 'each', items: ['dp-switch', 'immersion'] },
  { id: 'ev', template: 'ev', kinds: ['ev'], name: 'EV charger', share: 'each', items: ['ev', 'ev-post'], one: ['ev', 'ev-post'] },
  { id: 'motor', template: 'motor', kinds: ['motor'], name: 'Motor', names: { 'heat-pump': 'Heat pump', 'gate-motor': 'Gate', pump: 'Pump' }, share: 'each', items: ['isolator', 'contactor', 'motor', 'heat-pump', 'gate-motor', 'pump'], one: ['motor', 'heat-pump', 'gate-motor', 'pump'] },
  // columns and bollards are looped one to the next on a buried armoured radial
  { id: 'street', template: 'street', kinds: ['radial'], name: 'Site lighting', share: 'building', items: ['lamp-post', 'bollard-light', 'flood-mast', 'sign-light', 'cctv-column'] },
  { id: 'site-power', template: 'site-power', kinds: ['radial'], name: 'Site power', share: 'building', items: ['hook-up', 'pond-pump'] },
  { id: 'industrial', template: 'radial20', kinds: ['radial'], name: 'Industrial socket', share: 'each', items: ['commando'] },
  { id: 'pv', template: 'radial20', kinds: ['radial'], name: 'Solar PV', names: { battery: 'Battery storage' }, share: 'each', items: ['inverter', 'battery'], one: ['inverter', 'battery'] },
]

const FAMILY_OF = new Map<string, Family>()
for (const f of FAMILIES) for (const k of f.items) FAMILY_OF.set(k, f)

/** The kind of circuit an item goes on; nothing for data, TV and other extra-low-voltage points. */
export const familyOf = (kind: string): Family | undefined => FAMILY_OF.get(kind)

type Where = { buildingId: ID; levelId: ID; x?: number; y?: number }

export interface AutoPlan {
  family?: Family
  /** A circuit already there that the item joins… */
  circuitId?: ID
  /** …or the circuit that is started for it. */
  create?: { boardId: ID; template: string; name: string }
  /** Why the item is left unwired. */
  none?: 'elv' | 'no-board'
}

/** The board a new circuit for something at `at` comes from: one on the same storey, else in the same building, else the first. */
export function boardFor(p: Project, at: Where): Board | undefined {
  const here = p.boards.filter((b) => b.buildingId === at.buildingId)
  return here.find((b) => b.levelId === at.levelId) ?? here[0] ?? p.boards[0]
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
  const taken = new Set(p.circuits.map((c) => c.name.trim().toLowerCase()))
  if (!taken.has(name.toLowerCase())) return name
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`
}

function uniqueName(p: Project, name: string): string {
  const taken = new Set(p.circuits.map((c) => c.name.trim().toLowerCase()))
  if (!taken.has(name.toLowerCase())) return name
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`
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
  const room = at.x !== undefined && at.y !== undefined ? roomForItem(level, { x: at.x, y: at.y, angle: 0 }) : undefined
  const pointsOf = (c: Circuit) => p.points.filter((o) => o.circuitId === c.id && o.id !== exceptPoint)
  // circuits of the right kind that hold nothing from another family
  const cands = p.circuits
    .filter((c) => family.kinds.includes(c.kind) || (garden && isGardenLight(kind) && (c.kind === 'lighting' || c.kind === 'radial')))
    .map((c) => ({ c, pts: pointsOf(c) }))
    .filter((x) => x.pts.every((o) => familyOf(o.kind) === family || (garden && isGardenLight(kind) && isGardenLight(o.kind) && o.buildingId === at.buildingId)))
  const byWay = (a: { c: Circuit }, b: { c: Circuit }) => a.c.way - b.c.way
  const empty = () => {
    const free = cands.filter((x) => x.pts.length === 0).sort(byWay)
    return free.find((x) => x.c.boardId === board.id) ?? free[0]
  }

  let pick: { c: Circuit } | undefined
  if (family.share === 'level') {
    const scored = cands
      .map((x) => {
        const here = x.pts.filter((o) => o.levelId === at.levelId)
        const inRoom = room ? here.filter((o) => roomForItem(level, o)?.id === room.id).length : 0
        const near = !here.length && next ? x.pts.filter((o) => o.levelId === next).length : 0
        return { ...x, score: here.length ? (inRoom ? 2 : 1) : near ? 0.5 : 0, n: here.length || near }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.n - a.n || byWay(a, b))
    pick = scored[0] ?? empty()
  } else if (family.share === 'building') {
    pick = cands.filter((x) => x.pts.some((o) => o.buildingId === at.buildingId)).sort(byWay)[0] ?? empty()
  } else {
    const full = (pts: Point[]) => pts.some((o) => o.kind === kind) || (!!family.one?.includes(kind) && pts.some((o) => family.one!.includes(o.kind)))
    pick = cands.filter((x) => x.pts.length > 0 && x.pts.some((o) => o.buildingId === at.buildingId) && !full(x.pts)).sort(byWay)[0] ?? empty()
  }
  if (pick) return { family, circuitId: pick.c.id }
  // out in a garden a new circuit is a small buried armoured one, not the house's twin and earth or a site's street lighting
  const template = garden && family.id === 'lighting' ? 'garden' : garden && (family.id === 'site-power' || family.id === 'street') ? (family.id === 'street' ? 'garden' : 'garden-power') : family.template
  const made = { boardId: board.id, template, name: nameFor(p, family, kind, at, board) }
  if (garden && (family.id === 'site-power' || family.id === 'street' || family.id === 'lighting')) made.name = uniqueName(p, family.id === 'site-power' ? 'Garden power' : 'Garden lighting')
  return { family, create: made }
}

/** The cables that make up the ring itself, with spurs left out. */
function loopCables(cables: Cable[]): Cable[] {
  let live = cables
  for (;;) {
    const deg = new Map<string, number>()
    for (const c of live) for (const n of [c.a, c.b]) deg.set(nodeKey(n), (deg.get(nodeKey(n)) ?? 0) + 1)
    const next = live.filter((c) => deg.get(nodeKey(c.a))! > 1 && deg.get(nodeKey(c.b))! > 1)
    if (next.length === live.length) return live
    live = next
  }
}

const itemOf = (p: Project, n: NodeRef): Placed | undefined => (n.t === 'b' ? p.boards.find((b) => b.id === n.id) : p.points.find((o) => o.id === n.id))

/** Put a point on a ring and leave the ring closed: it goes into whichever leg it lengthens least. */
function joinRing(p: Project, c: Circuit, pt: Point) {
  const me: NodeRef = { t: 'p', id: pt.id }
  const board: NodeRef = { t: 'b', id: c.boardId }
  const feeds = p.cables.filter((x) => x.circuitId === c.id && x.role === 'feed')
  const loop = loopCables(feeds)
  const closed = loop.filter((x) => sameNode(x.a, board) || sameNode(x.b, board)).length >= 2
  if (!closed) {
    // carry on from the far end, and bring the return leg back to the board
    const tail = chainTail(p, c.id) ?? board
    connect(p, c.id, tail, me, 'feed')
    connect(p, c.id, me, board, 'feed')
    return
  }
  const at = worldPos(p, pt)
  const span = (n: NodeRef) => {
    const it = itemOf(p, n)
    return it ? dist3(worldPos(p, it), at) : Infinity
  }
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
  const mk = (a: NodeRef, b: NodeRef): Cable => ({ id: uid(), circuitId: c.id, a, b, route: 'auto', via: [], role: 'feed' })
  p.cables.splice(p.cables.indexOf(best), 1, mk(best.a, me), mk(me, best.b))
}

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

  if (k.control) {
    // a switch drops from the thing it controls: the nearest in its room, else on its storey
    const loads = c.kind === 'lighting' ? mates.filter((o) => POINT_KIND[o.kind]?.group === 'Lighting') : mates
    const here = loads.filter((o) => o.levelId === pt.levelId)
    const room = roomForItem(level, pt)
    const inRoom = here.filter((o) => roomForItem(level, o)?.id === room?.id)
    const pool = inRoom.length ? inRoom : here.length ? here : loads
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

/** Wire an unwired point to wherever it belongs, starting a circuit for it if there is none. */
export function wireAuto(p: Project, pt: Point): AutoResult {
  const plan = planFor(p, pt.kind, pt, pt.id)
  if (plan.none) return { plan, created: false }
  const c = plan.circuitId ? p.circuits.find((x) => x.id === plan.circuitId) : addCircuit(p, plan.create!.boardId, plan.create!.template, { name: plan.create!.name })
  if (!c) return { plan, created: false }
  // a new lighting circuit is wired the way the last one was
  if (!plan.circuitId && isLighting(c)) {
    const last = [...p.circuits].reverse().find((x) => x.id !== c.id && isLighting(x) && x.lightWiring)
    if (last) c.lightWiring = last.lightWiring
  }
  const note = joinCircuit(p, pt, c)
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
