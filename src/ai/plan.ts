// A property put into words that can be built: which rooms, how big and where, the doors between them, the windows,
// the stairs, the roof, the garden, and the electrics. Whoever describes it (as a rule Claude, from photos and a floor
// plan) says it in metres on a page: x goes across it to the right and y DOWN it. What comes in is read loosely, and
// what cannot be made out is given back in words, so that it can be put right and sent again.

import { bbox, rectPoly, v } from '../geom/geom'
import { GROUND_KIND } from '../model/ground'
import { POINT_KIND, POINT_KINDS, ROOM_TYPE } from '../model/catalog'
import { ASSET_TYPE } from '../model/site'
import type { GroundKind, RoofKind, RoomType, Vec2, WallFinish } from '../model/types'

/** The sides of a room, or of the page: the wall at the top of a room is the one along the top of it as it is drawn. */
export type Side = 'top' | 'right' | 'bottom' | 'left'
export const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left']

export interface PlanRoom {
  name: string
  type: RoomType
  poly?: Vec2[]
  /** Part of an open space with no walls of its own. */
  area?: boolean
  notes?: string
}

export interface PlanDoor {
  /** The two rooms it is between. With one, it is from there to outside. */
  a: string
  b?: string
  at?: Vec2
  wall?: Side
  kind: 'door' | 'double' | 'opening' | 'garage' | 'patio'
  width?: number
  height?: number
  /** The room it opens into. */
  into?: string
  hinge?: Side
}

export interface PlanWindow {
  room: string
  wall?: Side
  at?: Vec2
  along?: number
  width?: number
  height?: number
  sill?: number
}

export interface PlanStairs {
  room?: string
  /** The middle of the front edge of the bottom step. */
  at?: Vec2
  /** Which way on the page somebody faces as they start up them. */
  towards?: Side
  shape?: 'straight' | 'l-left' | 'l-right' | 'u-left' | 'u-right'
  width?: number
  steps?: number
}

/** Where something is put: on a wall of a room, overhead in it, or at a place on the page. */
export interface PlanSpot {
  room?: string
  wall?: Side
  /** Metres along that wall, from its left-hand end as drawn, or from its top end. */
  along?: number
  at?: Vec2
  h?: number
  /** On the outside face of the wall, or out in the garden. */
  outside?: boolean
}

export interface PlanBoard extends PlanSpot {
  name?: string
  ways?: number
  make?: string
  main?: number
  phases?: 1 | 3
  /** The board that feeds it. */
  from?: string
}

export interface PlanItem extends PlanSpot {
  kind: string
  n: number
  label?: string
  circuit?: string
  kw?: number
  notes?: string
}

export interface PlanAsset extends PlanSpot {
  type: string
  name?: string
  make?: string
  model?: string
  serial?: string
  notes?: string
}

export interface PlanFloor {
  name: string
  height?: number
  /** Take out what is drawn on this floor now, and start it again. */
  again?: boolean
  rooms: PlanRoom[]
  walls: [Vec2, Vec2][]
  doors: PlanDoor[]
  windows: PlanWindow[]
  stairs: PlanStairs[]
  boards: PlanBoard[]
  items: PlanItem[]
  assets: PlanAsset[]
  /** The rooms to be given what a room of their kind usually has. */
  usual: string[] | 'all'
}

export interface PlanBuilding {
  name?: string
  at?: Vec2
  turn?: number
  finish?: WallFinish
  roof?: { kind: RoofKind | 'none'; pitch?: number; overhang?: number; ridge?: 'across' | 'down' }
  floors: PlanFloor[]
}

export interface PlanGround {
  kind: GroundKind | 'road' | 'path' | 'parking'
  pts: Vec2[]
  level?: number
  width?: number
  name?: string
}

export interface PlanCircuit {
  name: string
  type: string
  board?: string
  way?: number
  rating?: number
  curve?: 'B' | 'C' | 'D'
  device?: string
  csa?: number
  cpc?: number
  rcd?: boolean
}

export interface Plan {
  /** Whether the lengths are the real ones. Not said: they are, or it is left as it was. */
  scale?: boolean
  /** Wired to its circuits; in place and left unwired; or no electrics at all. */
  wiring: 'wired' | 'items' | 'none'
  buildings: PlanBuilding[]
  outside: PlanGround[]
  circuits: PlanCircuit[]
}

type Bag = Record<string, unknown>
const bag = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bag) : {})
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === null || x === '' ? [] : [x])
export const text = (x: unknown): string | undefined => (typeof x === 'string' && x.trim() ? x.trim() : typeof x === 'number' ? String(x) : undefined)
export const num = (x: unknown): number | undefined => {
  const n = typeof x === 'number' ? x : typeof x === 'string' ? Number(x.replace(/\s*(m|metres?|mm|kw|a|amps?)\s*$/i, '')) * (/\dmm\s*$/i.test(x.replace(/\s/g, '')) ? 0.001 : 1) : NaN
  return Number.isFinite(n) ? n : undefined
}
const more = (x: unknown): number | undefined => {
  const n = num(x)
  return n !== undefined && n > 0 ? n : undefined
}
const yes = (x: unknown): boolean | undefined => (typeof x === 'boolean' ? x : x === 'true' || x === 'yes' ? true : x === 'false' || x === 'no' ? false : undefined)

/** A place: [x, y], or {x, y}. */
export function spotOf(x: unknown): Vec2 | undefined {
  const [a, b] = Array.isArray(x) ? [num(x[0]), num(x[1])] : [num(bag(x).x), num(bag(x).y)]
  return a === undefined || b === undefined ? undefined : v(a, b)
}
const spots = (x: unknown): Vec2[] => list(x).flatMap((q) => spotOf(q) ?? [])

/** A side of the page in any of the words for it. */
export const sideOf = (x: unknown): Side | undefined => {
  const w = text(x)?.toLowerCase()
  if (!w) return undefined
  if (/^(top|north|n|up|back of page)$/.test(w)) return 'top'
  if (/^(bottom|south|s|down)$/.test(w)) return 'bottom'
  if (/^(left|west|w)$/.test(w)) return 'left'
  if (/^(right|east|e)$/.test(w)) return 'right'
  return undefined
}

/** The outline somebody gave: a box of [left, top, width, depth], or the corners one after another. */
export function outlineOf(x: Bag): Vec2[] | undefined {
  const box = list(x.box).map(num)
  if (box.length === 4 && box.every((n) => n !== undefined)) {
    const [l, t, w, d] = box as number[]
    return w > 0.05 && d > 0.05 ? rectPoly(v(l, t), v(l + w, t + d)) : undefined
  }
  const pts = spots(x.corners)
  // the first corner said again at the end is the same corner
  if (pts.length > 3 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.01) pts.pop()
  return pts.length >= 3 ? pts : undefined
}

/** What a kind of room or item might be called in place of its own name. */
const ROOM_WORDS: [RegExp, RoomType][] = [
  [/en.?suite/, 'ensuite'],
  [/bath|shower|wet ?room/, 'bathroom'],
  [/\bw\.?c\b|cloak|toilet|loo\b/, 'wc'],
  [/kitchen/, 'kitchen'],
  [/living|lounge|sitting|snug|family|reception|front room|tv room|playroom/, 'living'],
  [/dining|diner/, 'dining'],
  [/conservatory|orangery|sun ?room|garden room/, 'conservatory'],
  [/bed|nursery|dressing/, 'bedroom'],
  [/landing/, 'landing'],
  [/hall|entrance|lobby|foyer/, 'hall'],
  [/porch|vestibule/, 'porch'],
  [/utility|laundry|boot room/, 'utility'],
  [/cupboard|wardrobe|airing|larder|pantry/, 'cupboard'],
  [/garage|car ?port|workshop/, 'garage'],
  [/study|office|meeting|board ?room/, 'office'],
  [/plant|switch ?room|boiler ?room|riser/, 'plant'],
  [/store|storage|shed|cellar|bin/, 'store'],
  [/corridor|passage/, 'corridor'],
  [/stair/, 'stairs'],
  [/loft|attic|eaves/, 'loft'],
  [/shop|retail|warehouse|unit|workspace|open.?plan|caf|bar\b|restaurant|ward|class/, 'commercial'],
  [/garden|yard|terrace|balcony|car ?park|drive/, 'outdoor'],
]
/** What kind of room it is: as it was said, or else by its name. */
export function roomTypeOf(said: unknown, name: string): RoomType {
  const w = text(said)?.toLowerCase()
  if (w && ROOM_TYPE[w as RoomType]) return w as RoomType
  for (const t of [w, name.toLowerCase()]) if (t) for (const [is, type] of ROOM_WORDS) if (is.test(t)) return type
  return 'other'
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const ITEM_WORDS: [RegExp, string][] = [
  [/fuse ?board|consumer unit/, ''],
  [/usb/, 'socket-usb'],
  [/outdoor socket|outside socket|garden socket|weatherproof socket/, 'socket-out'],
  [/floor (socket|box)/, 'socket-floor'],
  [/(washing machine|dishwasher|fridge|freezer|appliance|tumble|dryer) ?(socket)?$/, 'socket-appliance'],
  [/single socket/, 'socket1'],
  [/socket|plug/, 'socket2'],
  [/spur|fcu/, 'fcu'],
  [/spot ?light|down ?light/, 'downlight'],
  [/pendant|ceiling light|ceiling rose/, 'light'],
  [/dimmer/, 'dimmer'],
  [/two.?way|2.?way/, 'switch-2way'],
  [/(double|two|2).?(gang)? ?(light)? ?switch/, 'switch2'],
  [/(triple|three|3).?(gang)? ?(light)? ?switch/, 'switch3'],
  [/light switch|^switch$/, 'switch1'],
  [/smoke/, 'smoke'],
  [/heat (alarm|detector)/, 'heat'],
  [/carbon monoxide/, 'co'],
  [/aerial|television/, 'tv'],
  [/ethernet|network|cat ?[56]|rj45/, 'data'],
  [/router|access point|wi.?fi/, 'wap'],
  [/camera/, 'cctv'],
  [/cooker (switch|control)/, 'cooker-switch'],
  [/cooker|oven/, 'cooker-outlet'],
  [/extractor|\bfan\b/, 'extractor'],
  [/ev |car charger|charge ?point/, 'ev'],
  [/radiator|storage heater|panel heater/, 'heater'],
  [/immersion/, 'immersion'],
  [/door ?bell/, 'doorbell'],
]
/** Which of the app's own kinds of item is meant. */
export function kindOf(said: unknown): string | undefined {
  const w = text(said)
  if (!w) return undefined
  if (POINT_KIND[w]) return w
  const p = plain(w)
  const same = POINT_KINDS.find((k) => plain(k.label) === p || plain(k.id) === p)
  if (same) return same.id
  for (const [is, kind] of ITEM_WORDS) if (is.test(p)) return kind || undefined
  return POINT_KINDS.find((k) => plain(k.label).includes(p) || (p.length > 4 && p.includes(plain(k.label))))?.id
}

/** Where something is said to go. */
export const placeSaid = (x: Bag): PlanSpot => {
  const out: PlanSpot = {}
  const [room, wall, along, at, h] = [text(x.room), sideOf(x.wall), num(x.along), spotOf(x.at), num(x.h ?? x.height)]
  if (room) out.room = room
  if (wall) out.wall = wall
  if (along !== undefined) out.along = along
  if (at) out.at = at
  if (h !== undefined && h >= 0) out.h = h
  if (yes(x.outside) || /^(outside|garden|outdoors)$/i.test(room ?? '')) out.outside = true
  return out
}

const DOORS: Record<string, PlanDoor['kind']> = { door: 'door', single: 'door', double: 'double', pair: 'double', opening: 'opening', gap: 'opening', archway: 'opening', arch: 'opening', garage: 'garage', patio: 'patio', sliding: 'patio', bifold: 'patio', french: 'double' }
const SHAPES = new Set(['straight', 'l-left', 'l-right', 'u-left', 'u-right'])
const OUTSIDE = /^(outside|outdoors|garden|street|front|back|exterior|drive|none)$/i

/** Reads what was sent into a plan that can be built. `wrong`: what could not be made out, each in words that say how to put it right. */
export function readPlan(input: unknown): { plan: Plan; wrong: string[] } {
  const x = bag(input)
  const wrong: string[] = []
  const wiring = text(x.wiring)
  const plan: Plan = {
    scale: yes(x.scale ?? x.to_scale),
    wiring: wiring === 'none' || wiring === 'items' ? wiring : 'wired',
    buildings: list(x.buildings).map((y) => readBuilding(bag(y), wrong)),
    outside: list(x.outside).flatMap((y) => readGround(bag(y), wrong)),
    circuits: list(x.circuits).flatMap((y, i) => {
      const c = bag(y)
      const name = text(c.name)
      if (!name) {
        wrong.push(`Circuit ${i + 1} has no name.`)
        return []
      }
      const curve = text(c.curve)?.toUpperCase()
      return { name, type: text(c.type) ?? '', board: text(c.board), way: more(c.way), rating: more(c.rating), curve: curve === 'B' || curve === 'C' || curve === 'D' ? curve : undefined, device: text(c.device)?.toUpperCase(), csa: more(c.csa), cpc: more(c.cpc), rcd: yes(c.rcd) }
    }),
  }
  // the floors given by themselves are those of the one building there is
  if (!plan.buildings.length && list(x.floors).length) plan.buildings.push(readBuilding(x, wrong))
  if (!plan.buildings.length && !plan.outside.length && !plan.circuits.length) wrong.push('There is nothing to build: give at least one building with a floor and its rooms.')
  return { plan, wrong }
}

function readBuilding(x: Bag, wrong: string[]): PlanBuilding {
  const roof = bag(x.roof)
  const kind = text(typeof x.roof === 'string' ? x.roof : roof.kind)?.toLowerCase()
  const kinds: Record<string, RoofKind | 'none'> = { gable: 'gable', pitched: 'gable', hip: 'hip', hipped: 'hip', flat: 'flat', mono: 'mono', 'lean-to': 'mono', none: 'none' }
  if (kind && !kinds[kind]) wrong.push(`There is no roof called "${kind}": it is gable, hip, flat, lean-to or none.`)
  const finish = text(x.walls ?? x.finish)?.toLowerCase()
  const ridge = text(roof.ridge)
  return {
    name: text(x.name),
    at: spotOf(x.at),
    turn: num(x.turn),
    finish: finish && ['brick', 'render', 'stone', 'timber', 'metal'].includes(finish) ? (finish as WallFinish) : undefined,
    roof: kind && kinds[kind] ? { kind: kinds[kind], pitch: more(roof.pitch), overhang: num(roof.overhang), ridge: ridge === 'across' || ridge === 'down' ? ridge : undefined } : undefined,
    floors: list(x.floors).map((y, i) => readFloor(bag(y), i, wrong)),
  }
}

const FLOORS = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor']

function readFloor(x: Bag, n: number, wrong: string[]): PlanFloor {
  const name = text(x.name) ?? FLOORS[n] ?? `Level ${n}`
  const on = `on the ${name}`
  const usual = x.usual === 'all' || x.usual === true ? 'all' : list(x.usual).flatMap((y) => text(y) ?? [])
  return {
    name,
    height: more(x.height),
    again: yes(x.replace),
    rooms: list(x.rooms).flatMap((y, i) => {
      const r = bag(y)
      const called = text(r.name)
      const poly = outlineOf(r)
      if (!called || !poly) {
        wrong.push(`${called ?? `Room ${i + 1}`} ${on} ${called ? 'has no size: give it a box [left, top, width, depth] or its corners' : 'has no name'}.`)
        return []
      }
      return { name: called, type: roomTypeOf(r.type, called), poly, area: yes(r.area), notes: text(r.notes) }
    }),
    walls: list(x.inside_walls ?? x.walls).flatMap((y): [Vec2, Vec2][] => {
      const q = Array.isArray(y) && y.length === 4 ? [v(num(y[0]) ?? NaN, num(y[1]) ?? NaN), v(num(y[2]) ?? NaN, num(y[3]) ?? NaN)] : spots(y)
      return q.length === 2 && q.every((p) => Number.isFinite(p.x + p.y)) ? [[q[0], q[1]]] : []
    }),
    doors: list(x.doors).flatMap((y, i): PlanDoor[] => {
      const d = bag(y)
      const [a, b] = list(d.between ?? d.rooms ?? [d.from ?? d.room, d.to]).map(text)
      const [p, q] = a && OUTSIDE.test(a) && b ? [b, undefined] : [a, b && !OUTSIDE.test(b) ? b : undefined]
      if (!p) {
        wrong.push(`Door ${i + 1} ${on} does not say which rooms it is between: give between: ["Hall", "Kitchen"], or ["Hall", "outside"].`)
        return []
      }
      return [{ a: p, b: q, at: spotOf(d.at), wall: sideOf(d.wall), kind: DOORS[text(d.kind)?.toLowerCase() ?? 'door'] ?? 'door', width: more(d.width), height: more(d.height), into: text(d.opens_into), hinge: sideOf(d.hinge) }]
    }),
    windows: list(x.windows).flatMap((y, i): PlanWindow[] => {
      const w = bag(y)
      const room = text(w.room)
      if (!room) {
        wrong.push(`Window ${i + 1} ${on} does not say which room it is in.`)
        return []
      }
      return [{ room, wall: sideOf(w.wall), at: spotOf(w.at), along: num(w.along), width: more(w.width), height: more(w.height), sill: num(w.sill) }]
    }),
    stairs: list(x.stairs).map((y): PlanStairs => {
      const s = bag(y)
      const shape = text(s.shape)?.toLowerCase()
      return { room: text(s.room), at: spotOf(s.at), towards: sideOf(s.towards), shape: shape && SHAPES.has(shape) ? (shape as PlanStairs['shape']) : undefined, width: more(s.width), steps: more(s.steps) }
    }),
    boards: list(x.boards).map((y): PlanBoard => {
      const b = bag(y)
      return { ...placeSaid(b), name: text(b.name), ways: more(b.ways), make: text(b.make), main: more(b.main), phases: num(b.phases) === 3 ? 3 : num(b.phases) === 1 ? 1 : undefined, from: text(b.fed_by) }
    }),
    items: list(x.items).flatMap((y): PlanItem[] => {
      const it = bag(y)
      const kind = kindOf(it.kind)
      if (!kind) {
        wrong.push(`There is no item called "${text(it.kind) ?? ''}" (${on}): use one of the kinds listed.`)
        return []
      }
      return [{ ...placeSaid(it), kind, n: Math.max(1, Math.min(200, Math.round(num(it.count ?? it.n) ?? 1))), label: text(it.label), circuit: text(it.circuit), kw: more(it.kw), notes: text(it.notes) }]
    }),
    assets: list(x.assets).flatMap((y): PlanAsset[] => {
      const a = bag(y)
      const type = text(a.type) ?? 'other'
      return [{ ...placeSaid(a), type: ASSET_TYPE[type] ? type : 'other', name: text(a.name), make: text(a.make), model: text(a.model), serial: text(a.serial), notes: text(a.notes) }]
    }),
    usual,
  }
}

function readGround(x: Bag, wrong: string[]): PlanGround[] {
  const kind = text(x.kind)?.toLowerCase()
  const road = kind === 'road' || kind === 'path' || kind === 'parking'
  if (!kind || (!road && !GROUND_KIND[kind as GroundKind])) {
    wrong.push(`There is no piece of garden called "${kind ?? ''}".`)
    return []
  }
  const pts = list(x.line).length ? spots(x.line) : outlineOf(x)
  if (!pts || pts.length < 2) {
    wrong.push(`The ${kind} has no shape: give it a box [left, top, width, depth], its corners, or for a fence, hedge, wall, road or path the line it runs along.`)
    return []
  }
  // a path given as a box runs along the middle of it
  if ((kind === 'road' || kind === 'path') && !list(x.line).length) {
    const bb = bbox(pts)
    const [w, d] = [bb.maxX - bb.minX, bb.maxY - bb.minY]
    const mid = w >= d ? [v(bb.minX, (bb.minY + bb.maxY) / 2), v(bb.maxX, (bb.minY + bb.maxY) / 2)] : [v((bb.minX + bb.maxX) / 2, bb.minY), v((bb.minX + bb.maxX) / 2, bb.maxY)]
    return [{ kind, pts: mid, width: Math.min(w, d), name: text(x.name) }]
  }
  return [{ kind: kind as PlanGround['kind'], pts, level: num(x.level), width: more(x.width), name: text(x.name) }]
}
