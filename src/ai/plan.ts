// A property put into words that can be built: which rooms, how big and where, the doors between them, the windows,
// the stairs, the roof, the garden, and the electrics. Whoever describes it (as a rule Claude, from photos and a floor
// plan) says it in metres on a page: x goes across it to the right and y DOWN it. What comes in is read loosely, and
// what cannot be made out is given back in words, so that it can be put right and sent again.

import { bbox, rectPoly, v } from '../geom/geom'
import { GROUND_KIND } from '../model/ground'
import { POINT_KIND, POINT_KINDS, ROOM_TYPE } from '../model/catalog'
import { isGarageDoor } from '../model/openstyles'
import { inWords } from '../model/ops'
import { ASSET_TYPE, ASSET_TYPES } from '../model/site'
import type { GroundKind, RoofKind, RoomType, Vec2 } from '../model/types'
import { archSaid, lookSaid, styleIn, type ArchSaid, type Look } from './doors'
import { glassAsked, type GlassSaid } from './glass'
import { partByName, readPart, type PlanPart as PlanBuilt } from './structure'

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
  /** What it is finished in, as it was said (see finishes.ts). */
  finish?: Partial<Record<'floor' | 'walls' | 'ceiling', string>>
}
/** What the outside walls are in, as it was said: all of them, and those along one side of the plan or another. */
export type WallsSaid = Partial<Record<Side | 'all', string>>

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
  /** The sort of door it is, its colour and the rest of how it is made, as far as that was said. */
  look: Look
  arch?: ArchSaid
}

export interface PlanWindow {
  room: string
  wall?: Side
  at?: Vec2
  along?: number
  width?: number
  height?: number
  sill?: number
  look: Look
  arch?: ArchSaid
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
  /** Fixed to the side of something that is no wall, a pillar as a rule: what it goes by, or what it is called. `wall` is then the side of it. */
  on?: string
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
  /** What it was called, for one that comes out of the library and is no type of equipment: a sofa, a kettle. */
  said?: string
  n: number
  /** Which way its front looks. */
  towards?: Side
  size?: { w?: number; d?: number; ht?: number }
  /** One for each part of it that can be coloured. */
  colours?: string[]
  name?: string
  make?: string
  model?: string
  serial?: string
  notes?: string
}

/** A conservatory, put up against a wall. */
export interface PlanGlass extends PlanSpot, GlassSaid {
  name?: string
}
/** Something ready-made, by the name that it has in the library: a porch, a garage, a front door. */
export interface PlanPart extends PlanSpot {
  part: string
  /** The two rooms that an inside door is between. */
  between?: [string, string]
  name?: string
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
  glass: PlanGlass[]
  parts: PlanPart[]
  /** Pillars, beams, sections of a wall, frames and open ceilings. */
  structure: PlanBuilt[]
  stairs: PlanStairs[]
  boards: PlanBoard[]
  items: PlanItem[]
  assets: PlanAsset[]
  /** The rooms to be given what a room of their kind usually has. */
  usual: string[] | 'all'
  /** And those to be furnished with what is usual. */
  furnish: string[] | 'all'
  /** What the outside of this floor is in, where that is not what the rest of the building is. */
  outside?: WallsSaid
}

export interface PlanBuilding {
  name?: string
  at?: Vec2
  turn?: number
  walls?: WallsSaid
  roof?: { kind: RoofKind | 'none'; pitch?: number; overhang?: number; ridge?: 'across' | 'down'; cover?: string }
  floors: PlanFloor[]
}

export interface PlanGround {
  kind: GroundKind | 'road' | 'path' | 'parking'
  pts: Vec2[]
  level?: number
  /** How high it is at the side that it goes towards, where it slopes. */
  to?: number
  towards?: Side
  width?: number
  name?: string
  finish?: string
  notes?: string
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
/** How high something is from the ground, above it or below. Nothing is thirty metres down a garden: a figure like that is in millimetres. */
export const highSaid = (x: unknown): number | undefined => ((n) => (n !== undefined && Math.abs(n) > 30 ? n / 1000 : n))(num(x))
const more = (x: unknown): number | undefined => {
  const n = num(x)
  return n !== undefined && n > 0 ? n : undefined
}
const yes = (x: unknown): boolean | undefined => (typeof x === 'boolean' ? x : x === 'true' || x === 'yes' ? true : x === 'false' || x === 'no' ? false : undefined)

/** What was said of something and could not be made out, for whoever said it to know that it is not there. `got`: what was made of each. */
function left(what: string, x: Bag, got: Record<string, unknown>, wrong: string[]) {
  const lost = Object.keys(got).filter((k) => got[k] === undefined && x[k] !== undefined && x[k] !== null && x[k] !== '')
  if (lost.length) wrong.push(`${what}: ${inWords(lost.map((k) => `${k} ${(JSON.stringify(x[k]) ?? '').slice(0, 60)}`))} ${lost.length === 1 ? 'was' : 'were'} not understood, and ${lost.length === 1 ? 'was' : 'were'} left out.`)
}
/** As many as can go in at once of one thing. */
const MANY = 200
function howMany(x: Bag, what: string, wrong: string[]): number {
  const n = Math.max(1, Math.round(num(x.count ?? x.n) ?? 1))
  if (n > MANY) wrong.push(`${n} of ${what} is more than goes in at once: ${MANY} did, or as many as there was room for.`)
  return Math.min(MANY, n)
}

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

/** What the outside walls are to be in: one thing all round, or each side of the plan its own. */
export function wallsSaid(x: unknown): WallsSaid | undefined {
  if (typeof x === 'string') return text(x) ? { all: text(x) } : undefined
  const out: WallsSaid = {}
  for (const [k, said] of Object.entries(bag(x))) {
    const side = /^(all|rest|walls|the rest|others?)$/i.test(k) ? 'all' : sideOf(k)
    if (side && typeof said === 'string' && said.trim()) out[side] = said.trim()
  }
  return Object.keys(out).length ? out : undefined
}
const roomSaid = (r: Bag): PlanRoom['finish'] => {
  const all = (['floor', 'walls', 'ceiling'] as const).flatMap((k) => (typeof r[k] === 'string' && text(r[k]) ? [[k, text(r[k])]] : []))
  return all.length ? Object.fromEntries(all) : undefined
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
/** The same, where that is all that was said: a spotlight is one of them, and a juice extractor only has the name of one in it. */
export function justItem(said: string): string | undefined {
  const p = plain(said).replace(/(?<=..)s$/, '')
  const kind = kindOf(p)
  return kind && ([kind, POINT_KIND[kind].label].some((x) => plain(x) === p) || ITEM_WORDS.some(([is]) => is.exec(p)?.[0] === p)) ? kind : undefined
}

/** The type of equipment that is meant, by the app's own word for it or by its name. */
export const ownType = (said: string): string | undefined => (ASSET_TYPE[said] ? said : ASSET_TYPES.find((t) => plain(t.id) === plain(said) || plain(t.label) === plain(said))?.id)
/** Or by a name that has that in it: a combi boiler. */
export const equipmentType = (said: string): string | undefined => ownType(said) ?? ASSET_TYPES.find((t) => t.id !== 'other' && ` ${plain(said)} `.includes(` ${plain(t.label)} `))?.id

/** Whether the library has something by a name: by that very name, by words that could mean it, or nobody can tell, as it has not come. */
export type OnShelf = (said: string) => 'named' | 'like' | 'unknown' | undefined
/** How big something is said to be: across, deep and high. */
function sizeSaid(x: unknown): PlanAsset['size'] {
  const [a, b, c] = Array.isArray(x) ? x.map(more) : [more(bag(x).w ?? bag(x).width), more(bag(x).d ?? bag(x).depth), more(bag(x).h ?? bag(x).ht ?? bag(x).height)]
  return a || b || c ? { ...(a && { w: a }), ...(b && { d: b }), ...(c && { ht: c }) } : undefined
}
/** What there is to say of a thing besides what it is. */
export const looksSaid = (x: Bag): Pick<PlanAsset, 'towards' | 'size' | 'colours'> => {
  const [towards, size, colours] = [sideOf(x.towards ?? x.facing), sizeSaid(x.size), list(x.colours ?? x.colour).flatMap((c) => text(c) ?? [])]
  return { ...(towards && { towards }), ...(size && { size }), ...(colours.length && { colours }) }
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
  if (text(x.on)) out.on = text(x.on)
  if (yes(x.outside) || /^(outside|garden|outdoors)$/i.test(room ?? '')) out.outside = true
  return out
}

const DOORS: Record<string, PlanDoor['kind']> = { door: 'door', single: 'door', double: 'double', pair: 'double', opening: 'opening', gap: 'opening', archway: 'opening', arch: 'opening', garage: 'garage', 'double garage': 'garage', patio: 'patio' }
/** The kind of door that was said, and how it is made. The sort that it is may be all that was said of it: "a roller shutter", "sliding doors". */
function doorSaid(d: Bag): Pick<PlanDoor, 'kind' | 'look' | 'width'> {
  const called = (text(d.kind)?.toLowerCase() ?? 'door').replace(/\W+doors?$/, '')
  const look = lookSaid(d, 'door')
  const style = look.style ?? (DOORS[called] ? undefined : styleIn(called, 'door'))
  if (style && style !== 'plain') look.style = style
  const kind = isGarageDoor({ kind: 'door', style: look.style }) ? 'garage' : (DOORS[called] ?? 'door')
  return { kind: kind === 'opening' && look.style ? 'door' : kind, look, width: more(d.width) ?? (called === 'double garage' ? 4.267 : undefined) }
}
/** What was made of the rest of what was said of how a door or a window looks. */
const lookLeft = (x: Bag, look: Look) => ({ [x.colour === undefined ? 'color' : 'colour']: /^(none|usual|plain)$/i.test(String(x.colour ?? x.color)) || look.colour, panels: look.panels, bars: num(x.bars) === 0 || look.bars, open: look.open })
/** An archway is an opening that has an arch, whichever of the two was said. */
const archOf = (x: Bag) => archSaid(x.arch, x.rise) ?? (/\barch(way|ed)?\b/i.test(text(x.kind) ?? '') ? { as: 'round' as const } : undefined)
const SHAPES = new Set(['straight', 'l-left', 'l-right', 'u-left', 'u-right'])
const OUTSIDE = /^(outside|outdoors|garden|street|front|back|exterior|drive|none)$/i

/** A room bigger than this both ways was given in millimetres, metres. */
const TOO_BIG = 400
const across = (r: PlanRoom) => ((q) => q.maxX - q.minX)(bbox(r.poly ?? []))
const down = (r: PlanRoom) => ((q) => q.maxY - q.minY)(bbox(r.poly ?? []))

/** Reads what was sent into a plan that can be built. `wrong`: what could not be made out, each in words that say how to put it right. */
export function readPlan(input: unknown, shelf?: OnShelf): { plan: Plan; wrong: string[] } {
  const x = bag(input)
  const wrong: string[] = []
  const wiring = text(x.wiring)
  const plan: Plan = {
    scale: yes(x.scale ?? x.to_scale),
    wiring: wiring === 'none' || wiring === 'items' ? wiring : 'wired',
    buildings: list(x.buildings).map((y) => readBuilding(bag(y), wrong, shelf)),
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
  if (!plan.buildings.length && list(x.floors).length) plan.buildings.push(readBuilding(x, wrong, shelf))
  if (!plan.buildings.length && !plan.outside.length && !plan.circuits.length) wrong.push('There is nothing to build: give at least one building with a floor and its rooms.')
  // no room is half a kilometre each way, and the smallest cupboard is as much in millimetres
  const huge = plan.buildings.flatMap((b) => b.floors.flatMap((f) => f.rooms)).find((r) => across(r) > TOO_BIG && down(r) > TOO_BIG)
  if (huge) return { plan: { ...plan, buildings: [], outside: [], circuits: [] }, wrong: [`Nothing was built: ${huge.name} would be ${Math.round(across(huge))} metres across. Sizes and places are in metres, 4.2 and not 4200: give all of it again like that.`] }
  return { plan, wrong }
}

function readBuilding(x: Bag, wrong: string[], shelf?: OnShelf): PlanBuilding {
  const roof = bag(x.roof)
  const kind = text(typeof x.roof === 'string' ? x.roof : roof.kind)?.toLowerCase()
  const kinds: Record<string, RoofKind | 'none'> = { gable: 'gable', pitched: 'gable', hip: 'hip', hipped: 'hip', flat: 'flat', mono: 'mono', 'lean-to': 'mono', none: 'none' }
  if (kind && !kinds[kind]) wrong.push(`There is no roof called "${kind}": it is gable, hip, flat, lean-to or none.`)
  const ridge = text(roof.ridge)
  return {
    name: text(x.name),
    at: spotOf(x.at),
    turn: num(x.turn),
    walls: wallsSaid(x.walls ?? x.finish),
    roof: kind && kinds[kind] ? { kind: kinds[kind], pitch: more(roof.pitch), overhang: num(roof.overhang), ridge: ridge === 'across' || ridge === 'down' ? ridge : undefined, cover: text(roof.cover) } : undefined,
    floors: list(x.floors).map((y, i) => readFloor(bag(y), i, wrong, shelf)),
  }
}

const FLOORS = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor']

function readFloor(x: Bag, n: number, wrong: string[], shelf?: OnShelf): PlanFloor {
  const name = text(x.name) ?? FLOORS[n] ?? `Level ${n}`
  const on = `on the ${name}`
  const rooms = (y: unknown) => (y === 'all' || y === true ? ('all' as const) : list(y).flatMap((q) => text(q) ?? []))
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
      const finish = roomSaid(r)
      return { name: called, type: roomTypeOf(r.type, called), poly, area: yes(r.area), notes: text(r.notes), ...(finish && { finish }) }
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
      const door = doorSaid(d)
      const called = text(d.kind)?.toLowerCase().replace(/\W+doors?$/, '')
      left(`The door between ${p} and ${q ?? 'outside'} ${on}`, d, { kind: called && !DOORS[called] ? styleIn(called, 'door') : true, style: styleIn(d.style, 'door'), ...lookLeft(d, door.look), arch: archOf(d), wall: sideOf(d.wall), hinge: sideOf(d.hinge) }, wrong)
      const arch = archOf(d)
      return [{ a: p, b: q, ...(arch && { arch }), at: spotOf(d.at), wall: sideOf(d.wall), ...door, height: more(d.height), into: text(d.opens_into), hinge: sideOf(d.hinge) }]
    }),
    windows: list(x.windows).flatMap((y, i): PlanWindow[] => {
      const w = bag(y)
      const room = text(w.room)
      if (!room) {
        wrong.push(`Window ${i + 1} ${on} does not say which room it is in.`)
        return []
      }
      const look = lookSaid(w, 'window')
      left(`The window in ${room} ${on}`, w, { style: styleIn(w.style, 'window'), ...lookLeft(w, look), arch: archOf(w), wall: sideOf(w.wall) }, wrong)
      const arch = archOf(w)
      return [{ room, ...(arch && { arch }), wall: sideOf(w.wall), at: spotOf(w.at), along: num(w.along), width: more(w.width), height: more(w.height), sill: num(w.sill), look }]
    }),
    glass: list(x.conservatories).flatMap((y): PlanGlass[] => {
      const [said, called] = [glassAsked(y), text(bag(y).name)]
      return said ? [{ ...placeSaid(bag(y)), ...said, ...(called && { name: called }) }] : []
    }),
    parts: list(x.parts).flatMap((y, i): PlanPart[] => {
      const c = typeof y === 'string' ? { part: y } : bag(y)
      const [part, called] = [text(c.part) ?? text(c.name), text(c.part) && text(c.name)]
      if (!part) wrong.push(`Part ${i + 1} ${on} does not say what it is: give part: its name in the library.`)
      // from a room to outside is a wall of that room, as it is for any other door
      const two = list(c.between).map(text).filter((n): n is string => !!n && !OUTSIDE.test(n))
      const where = two.length > 1 ? { between: [two[0], two[1]] as [string, string] } : two.length && !text(c.room) ? { room: two[0] } : {}
      return part ? [{ ...placeSaid(c), ...where, part, ...(called && { name: called }) }] : []
    }),
    stairs: list(x.stairs).map((y): PlanStairs => {
      const s = bag(y)
      const shape = text(s.shape)?.toLowerCase()
      left(`The stairs ${on}`, s, { shape: shape && SHAPES.has(shape) ? shape : undefined, towards: sideOf(s.towards) }, wrong)
      return { room: text(s.room), at: spotOf(s.at), towards: sideOf(s.towards), shape: shape && SHAPES.has(shape) ? (shape as PlanStairs['shape']) : undefined, width: more(s.width), steps: more(s.steps) }
    }),
    boards: list(x.boards).map((y): PlanBoard => {
      const b = bag(y)
      const [ways, main, phases] = [more(b.ways), more(b.main), num(b.phases) === 3 ? 3 : num(b.phases) === 1 ? 1 : undefined] as const
      left(`The board ${text(b.name) ?? ''} ${on}`.replace('  ', ' '), b, { ways, main, phases }, wrong)
      return { ...placeSaid(b), name: text(b.name), ways, make: text(b.make), main, phases, from: text(b.fed_by) }
    }),
    items: list(x.items).flatMap((y): PlanItem[] => {
      const it = bag(y)
      const kind = kindOf(it.kind)
      if (!kind) {
        wrong.push(`There is no item called "${text(it.kind) ?? ''}" (${on}): use one of the kinds listed.`)
        return []
      }
      return [{ ...placeSaid(it), kind, n: howMany(it, kind, wrong), label: text(it.label), circuit: text(it.circuit), kw: more(it.kw), notes: text(it.notes) }]
    }),
    assets: list(x.assets).flatMap((y): PlanAsset[] => {
      const a = bag(y)
      const called = text(a.name)
      const about = { ...placeSaid(a), ...looksSaid(a), n: howMany(a, called ?? text(a.type) ?? 'that', wrong), make: text(a.make), model: text(a.model), serial: text(a.serial), notes: text(a.notes) }
      const said = text(a.type)
      const own = said && ownType(said)
      // an appliance that is called Kettle is the one off the shelf, which has its looks, its class and its fuse
      // a pillar that was put among the equipment is a part of the building all the same
      if (partByName(said ?? called)) return []
      const thing = !said || own === 'appliance' || own === 'other' ? (called && shelf?.(called) === 'named' ? called : undefined) : own ? undefined : said
      const there = thing && shelf?.(thing)
      if (thing && there === 'named') return [{ ...about, type: 'other', said: thing, name: thing === called ? undefined : called }]
      const type = said ? (own ?? equipmentType(said)) : 'other'
      if (!type && there) return [{ ...about, type: 'other', said, name: called }]
      if (!type) wrong.push(`There is no type of equipment called "${said}" (${on}), and nothing of that name to put in: ${called ?? 'it'} went on the register as other equipment. Use one of the types listed, or a name that find gives.`)
      return [{ ...about, type: type ?? 'other', name: called ?? (type ? undefined : said) }]
    }),
    structure: [...list(x.structure ?? x.supports), ...list(x.assets).filter((y) => partByName(bag(y).type ?? bag(y).name))].flatMap((y) => readPart(typeof y === 'string' ? { kind: y } : bag(y), on, wrong)),
    usual: rooms(x.usual),
    furnish: rooms(x.furnish),
    outside: wallsSaid(x.outside_walls),
  }
}

/** The line that a road or a path runs along, and how wide it is. One given as a box runs along the middle of that. */
export function roadLine(x: Bag): { pts: Vec2[]; width?: number } | undefined {
  const line = spots(x.line)
  if (line.length > 1) return { pts: line, width: more(x.width) }
  const poly = outlineOf(x)
  if (!poly) return undefined
  const bb = bbox(poly)
  const [w, d] = [bb.maxX - bb.minX, bb.maxY - bb.minY]
  const mid = w >= d ? [v(bb.minX, (bb.minY + bb.maxY) / 2), v(bb.maxX, (bb.minY + bb.maxY) / 2)] : [v((bb.minX + bb.maxX) / 2, bb.minY), v((bb.minX + bb.maxX) / 2, bb.maxY)]
  return { pts: mid, width: Math.min(w, d) }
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
  // above the ground or below it, or how tall a fence is
  const [level, to, towards] = [highSaid(x.level ?? x.height ?? x.elevation), highSaid(x.slope_to), sideOf(x.towards ?? x.climbs)]
  left(`The ${text(x.name) ?? kind} outside`, x, { level, slope_to: to, towards, width: more(x.width) }, wrong)
  const about = { name: text(x.name), finish: text(x.finish), level, ...(to !== undefined && { to }), ...(towards && { towards }), ...(text(x.notes) && { notes: text(x.notes) }) }
  if ((kind === 'road' || kind === 'path') && !list(x.line).length) return [{ kind, ...roadLine(x)!, ...about }]
  return [{ kind: kind as PlanGround['kind'], pts, width: more(x.width), ...about }]
}
