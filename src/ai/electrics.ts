// The electrics of a property that is built from a description: its boards and their circuits, what is on the walls and
// the ceilings, and what a room of its kind usually has. All of it wired to the circuits it belongs on, or put in place
// and left for somebody to wire.

import { setDevice } from '../elec/bs7671'
import { dist, pointInPoly, toSite, v } from '../geom/geom'
import { offGlass } from '../geom/glass'
import { placeAuto, familyOf, joinCircuit, loosePoints } from '../model/auto'
import { CIRCUIT_TEMPLATES, kindName, pointKind } from '../model/catalog'
import { faceAngle, fromFace } from '../model/faces'
import { backedTo } from '../model/fixings'
import { landing, type Body, type How } from '../model/landing'
import { count, said } from '../model/included'
import { clearOfOpenings } from '../model/openings'
import { isGarageDoor } from '../model/openstyles'
import { addBoard, addCircuit, addPoint, connect, feedBoard, inWords, plural, setCable } from '../model/ops'
import { headOver } from '../model/place'
import { ASSET_TYPE, addAssetOfType, drawnThere, groundsPlace, putOnRegister } from '../model/site'
import { addUsual, clearSpot, hasUsual, heightOf, jobOf, pointsByRoom, stillToGo, usualFor, usualHeight, usualPlaces } from '../model/usual'
import type { Asset, Board, Building, Circuit, Level, OcpdType, Placed, Point, Project, Room, Settings, Vec2 } from '../model/types'
import type { Plan, PlanBuilding, PlanCircuit, PlanFloor, PlanItem, PlanSpot } from './plan'
import { onThat } from './structure'
import { nameKey, onWall, outsideOf, roomNamed, sideOfRoom, whatIsOn } from './where'

/** A floor of a building that is being built, and what was asked for on it. */
export interface Site {
  of: PlanBuilding
  b: Building
  l: Level
  floor: PlanFloor
}
interface Words {
  made: string[]
  look: string[]
}

/** What goes on the outside of a wall unless it is said to be indoors. */
const OUTDOORS = new Set(['outside-light', 'socket-out', 'floodlight', 'bell-box'])

export const boardNamed = (p: Project, name?: string): Board | undefined => (name ? (p.boards.find((x) => nameKey(x.name) === nameKey(name)) ?? p.boards.find((x) => nameKey(x.name).includes(nameKey(name)))) : p.boards[0])
/**
 * A circuit by its name, or by a part of it that no other has. Two boards can each have their lighting: for something in a place it is that of
 * the board in the same building, and on the same storey before another.
 */
export function circuitNamed(p: Project, name: string, at?: Pick<Placed, 'buildingId' | 'levelId'>): Circuit | undefined {
  const same = p.circuits.filter((c) => nameKey(c.name) === nameKey(name))
  const part = same.length ? [] : p.circuits.filter((c) => nameKey(c.name).includes(nameKey(name)))
  if (!same.length) return part.length === 1 ? part[0] : undefined
  const far = (c: Circuit) => {
    const b = at && p.boards.find((q) => q.id === c.boardId)
    return !b ? 0 : b.buildingId !== at.buildingId ? 2 : b.levelId !== at.levelId ? 1 : 0
  }
  return same.reduce((m, c) => (far(c) < far(m) ? c : m))
}
/** What a circuit is called, and on which board where another has the same name. */
export const circuitSaid = (p: Project, c: Circuit): string =>
  p.circuits.some((q) => q.id !== c.id && nameKey(q.name) === nameKey(c.name)) ? `${c.name} on ${p.boards.find((b) => b.id === c.boardId)?.name ?? 'its board'}` : c.name

const TEMPLATE_WORDS: [RegExp, string][] = [
  [/\bring\b/, 'ring'],
  [/cooker|oven|hob/, 'cooker'],
  [/shower/, 'shower'],
  [/immersion|water heat/, 'immersion'],
  [/smoke|fire|alarm/, 'smoke'],
  [/heat ?pump/, 'heat-pump'],
  [/boiler|heating/, 'heating'],
  [/\bev\b|car ?charg|charge ?point/, 'ev'],
  [/solar|\bpv\b/, 'solar'],
  [/battery/, 'battery'],
  [/sub.?main|distribution|garage board|feed to/, 'submain'],
  [/emergency/, 'emergency'],
  [/garden light/, 'garden'],
  [/outside light/, 'outside'],
  [/garden|outside|shed/, 'garden-power'],
  [/light/, 'lights'],
  [/motor|plant|air.?con/, 'motor'],
  [/socket|radial|kitchen|spur|fridge|freezer|garage/, 'radial20'],
]
/** The sort of circuit that is meant, by its own word for it or by its name. */
export function templateOf(type: string, name: string, rating?: number): string {
  const has = (t: string) => CIRCUIT_TEMPLATES.some((x) => x.id === t)
  if (has(type)) return type
  for (const w of [type.toLowerCase(), name.toLowerCase()])
    if (w) for (const [is, t] of TEMPLATE_WORDS) if (is.test(w)) return t === 'radial20' && rating && rating > 25 ? (/ring|socket/.test(name.toLowerCase()) && rating === 32 && !/radial/.test(w) ? 'ring' : 'radial32') : t
  return 'radial20'
}
const DEVICES: OcpdType[] = ['MCB', 'RCBO', 'MCCB', 'BS88-2', 'BS88-3', 'BS3036', 'BS1362', 'BS3871', 'BS1361']

/** Makes a circuit, or changes the one by that name to what is said of it. */
export function setCircuit(p: Project, x: PlanCircuit, board: Board): { c: Circuit; made: boolean } {
  const there = p.circuits.find((c) => c.boardId === board.id && nameKey(c.name) === nameKey(x.name))
  const c = there ?? addCircuit(p, board.id, templateOf(x.type, x.name, x.rating), { name: x.name })
  if (x.way && !p.circuits.some((o) => o.id !== c.id && o.boardId === board.id && o.way === x.way && (board.phases !== 3 || o.phase === c.phase || o.phase === '3P'))) c.way = x.way
  const device = DEVICES.find((d) => d === x.device || d.replace(/[^A-Z0-9]/g, '') === x.device?.replace(/[^A-Z0-9]/g, ''))
  if (device) setDevice(c.ocpd, { type: device })
  if (device === 'RCBO') c.rcd = true
  if (x.rating || x.curve) setDevice(c.ocpd, { ...(x.rating ? { rating: x.rating } : {}), ...(x.curve ? { curve: x.curve } : {}) })
  if (x.csa || x.cpc) setCable(c, { ...(x.csa ? { csa: x.csa } : {}), ...(x.cpc ? { cpc: x.cpc } : {}) })
  if (x.rcd !== undefined) c.rcd = x.rcd
  return { c, made: !there }
}

/** Where on a drawing something goes. In place of that, the words for why it cannot. */
export function placeOf(p: Project, b: Building, l: Level, x: PlanSpot, kind: string, h?: number): Placed | string {
  const k = pointKind(kind)
  const on = { buildingId: b.id, levelId: l.id }
  if (x.on && k.mount !== 'floor') {
    const to = onThat(p, l, { ...x, on: x.on }, x.h ?? h ?? k.h)
    if (typeof to === 'string') return to
    const { host, out: _out, ...at } = to
    // what hangs from a ceiling hangs from the underside of a beam
    return k.mount === 'ceiling' ? { ...on, x: cm(x.at?.x ?? host.x), y: cm(x.at?.y ?? host.y), h: host.h, angle: 0 } : at
  }
  const out = x.outside || (OUTDOORS.has(kind) && x.outside !== false)
  if (!x.room || nameKey(x.room) === 'outside' || nameKey(x.room) === 'garden') {
    if (!x.at) return `say which room it is in, or where it is outside with at: [x, y]`
    // out in the garden, or on the outside of the building where it is right up against it
    const r = l.rooms.find((q) => pointInPoly(x.at!, q.poly)) ?? l.rooms.find((q) => k.mount === 'wall' && (onWall(q, { at: x.at })?.f && dist(fromFace(onWall(q, { at: x.at })!.f, onWall(q, { at: x.at })!.s), x.at!) < 0.6))
    if (!r) return groundsPlace(p, toSite(b, x.at), x.h ?? h ?? k.h)
    return placeOf(p, b, l, { ...x, room: r.name, outside: out && !pointInPoly(x.at, r.poly) ? true : x.outside }, kind, h)
  }
  const r = roomNamed(l, x.room)
  if (!r) return `there is no room called "${x.room}" on the ${l.name} (it has ${inWords(l.rooms.map((q) => q.name)) || 'none'})`
  if (k.mount !== 'wall') {
    const at = x.at ?? (x.wall ? wallPlace(r, x) : undefined)
    if (!at) return 'usual'
    if (!pointInPoly(at, r.poly)) return `[${at.x}, ${at.y}] is not in ${r.name}`
    return { ...on, x: cm(at.x), y: cm(at.y), h: k.mount === 'ceiling' ? headOver(b, l, at) : k.h, angle: 0 }
  }
  if (out) {
    const lengths = outsideOf(l, r)
    const pick = x.wall || x.at ? onWall(r, x) : undefined
    const free = pick && (x.wall ? sideOfRoom(pick.f) === x.wall : true) && lengths.some((s) => s.f.a === pick.f.a || (dist(s.f.a, pick.f.a) < 0.01 && dist(s.f.b, pick.f.b) < 0.01)) ? pick : undefined
    // beside the door that goes outside, where there is one: the one for people before one for a car
    const doors = l.openings.filter((o) => o.kind !== 'window' && lengths.some((s) => dist(fromFace(s.f, Math.max(s.s0, Math.min(s.s1, (o.x - s.f.a.x) * s.f.d.x + (o.y - s.f.a.y) * s.f.d.y))), o) < 0.15))
    const door = doors.find((o) => !isGarageDoor(o)) ?? doors[0]
    const long = lengths.length ? lengths.reduce((a, c) => (c.s1 - c.s0 > a.s1 - a.s0 ? c : a)) : undefined
    const to = free ?? (door ? onWall(r, { at: v(door.x, door.y) }) : undefined) ?? (long && { f: long.f, s: (long.s0 + long.s1) / 2 })
    if (!to) return `${r.name} has no outside wall`
    const at = offGlass(l, { ...on, ...fromFace(to.f, to.s), h: x.h ?? h ?? k.h, angle: Math.atan2(-to.f.n.y, -to.f.n.x) })
    const q = clearOfOpenings(l, at, at.h, kind)
    return { ...at, x: cm(q.x), y: cm(q.y) }
  }
  const to = onWall(r, x)
  if (!to) return 'usual'
  const where = { ...on, x: fromFace(to.f, to.s).x, y: fromFace(to.f, to.s).y, angle: faceAngle(to.f) }
  const at = offGlass(l, { ...where, h: x.h ?? h ?? usualHeight(p, where, kind) })
  const q = clearOfOpenings(l, at, at.h, kind)
  return { ...at, x: cm(q.x), y: cm(q.y) }
}
const cm = (n: number) => Math.round(n * 1000) / 1000

/**
 * Where a piece of equipment or a thing goes: with its back to the wall that is said, or to the one that it is beside, and out on the floor
 * where it is said to be if it is by none. Only a room said, it is by a wall of that with nothing on it. It is stood there as it is by a
 * tap, so that it is never half in the wall. In place of that, the words for why it cannot.
 */
export function standPlace(p: Project, b: Building, l: Level, x: PlanSpot, body: Body, how: How = {}): Placed | string {
  const on = { buildingId: b.id, levelId: l.id }
  if (x.on) {
    const to = onThat(p, l, { ...x, on: x.on }, x.h ?? body.h ?? 1.2)
    if (typeof to === 'string') return to
    const back = backedTo(to.host, x.at ?? to.host, body.d, to.out)
    return { ...on, ...back, h: Math.max(0, x.h ?? body.h ?? to.host.h) }
  }
  const r = x.room && nameKey(x.room) !== 'outside' && nameKey(x.room) !== 'garden' ? roomNamed(l, x.room) : undefined
  const inside = !!x.at && (r ? [r] : x.room ? [] : l.rooms).some((q) => pointInPoly(x.at!, q.poly))
  const h = x.h ?? body.h ?? 0
  const stood = (me: Body, spot: Placed & { surface?: 'wall'; out?: Vec2 }): Placed | string => {
    const to = landing(p, me, spot, how)
    return to ? { buildingId: spot.buildingId, levelId: spot.levelId, x: to.x, y: to.y, h: to.h, angle: to.angle } : 'it goes on a wall, and there is none there'
  }
  if (inside && !x.wall && !x.outside) return stood({ ...body, h: x.h ?? body.h }, { ...on, x: x.at!.x, y: x.at!.y, h, angle: 0 })
  // by the wall that something fixed to it would be on; and what is said to be outside of every room is outside
  let at = placeOf(p, b, l, x.at && !inside && !r ? { ...x, outside: true } : x, 'boiler', h)
  if (at === 'usual' && r) {
    const q = clearSpot(p, b, l, r, Math.max(h, 0.4))
    at = q ? { ...on, ...q, h } : 'there was no clear place for it'
  }
  if (typeof at === 'string') return at
  return stood({ ...body, h: x.h ?? body.h }, at.levelId === l.id && !b.grounds ? { ...at, surface: 'wall', out: v(Math.cos(at.angle), Math.sin(at.angle)) } : at)
}

/** For something overhead that was said to be by a wall: half a metre in from it. */
const wallPlace = (r: Room, x: PlanSpot) => {
  const to = onWall(r, x)
  return to && v(fromFace(to.f, to.s).x + to.f.n.x * 0.5, fromFace(to.f, to.s).y + to.f.n.y * 0.5)
}

/** The places for one line of a plan: where it says, or else where one of its kind usually goes in that room. */
export function placesFor(p: Project, b: Building, l: Level, x: PlanItem): Placed[] | string {
  const h = x.h
  // one on each side of a pillar, in turn
  if (x.on && x.n > 1 && !x.wall && !x.at && pointKind(x.kind).mount === 'wall') {
    const all = Array.from({ length: x.n }, (_, i) => placeOf(p, b, l, { ...x, wall: (['top', 'bottom', 'left', 'right'] as const)[i % 4] }, x.kind, h))
    return all.every((q): q is Placed => typeof q !== 'string') ? all : (all.find((q) => typeof q === 'string') as string)
  }
  if (x.n > 1 && pointKind(x.kind).mount === 'wall' && x.wall && x.along === undefined && !x.at && !x.outside) {
    // so many along one wall, evenly, each clear of the doors and windows
    const r = roomNamed(l, x.room ?? '')
    const to = r && onWall(r, { wall: x.wall })
    if (to) return Array.from({ length: x.n }, (_, i) => placeOf(p, b, l, { ...x, wall: undefined, at: fromFace(to.f, ((i + 0.5) / x.n) * to.f.L) }, x.kind, h)).filter((q): q is Placed => typeof q !== 'string')
  }
  const first = placeOf(p, b, l, x, x.kind, h)
  if (typeof first !== 'string') {
    if (x.n === 1) return [first]
    // more than one at a place are side by side
    const d = pointKind(x.kind).mount === 'wall' ? v(-Math.sin(first.angle), Math.cos(first.angle)) : v(1, 0)
    return Array.from({ length: x.n }, (_, i) => ({ ...first, x: cm(first.x + d.x * 0.2 * i), y: cm(first.y + d.y * 0.2 * i) }))
  }
  if (first !== 'usual') return first
  const r = roomNamed(l, x.room!)!
  const inIt = pointsByRoom(p, l).get(r.id) ?? []
  const line = { kind: x.kind, n: 999, on: true, ...(h !== undefined ? { h } : {}) }
  const there = stillToGo(r, [line], inIt)[0].there
  const { places } = usualPlaces(p, b, l, r, [{ ...line, h: h ?? usualHeight(p, { buildingId: b.id, levelId: l.id, x: r.poly[0].x, y: r.poly[0].y, angle: 0 }, x.kind), n: there + x.n }], inIt)
  if (!places.length) return `there was no clear place for it in ${r.name}`
  return places.map(({ kind: _kind, ...q }) => ({ buildingId: b.id, levelId: l.id, ...q }))
}

/** What is wired first: the lights before the switch that works them, and an isolator after what it turns off. */
const turn = (kind: string): number => {
  const k = pointKind(kind)
  if (/^switch|^dimmer|pull-cord$|^pir$|fan-control/.test(kind)) return 1
  if (k.group === 'Lighting' || kind === 'extractor') return 0
  return /cooker-switch|pull-cord-45|isolator|dp-switch/.test(kind) ? 3 : 2
}

/** Puts one thing in, wired to its circuit or not. `lost`: the name of a circuit that there is none of. `two`: that of one that another board has as well. */
export function putItem(p: Project, at: Placed, x: Pick<PlanItem, 'kind' | 'label' | 'kw' | 'notes' | 'circuit'>, wired: boolean): { point: Point; circuit?: string; lost?: string; two?: string } {
  const opts: Partial<Point> = { ...(x.label ? { label: x.label } : {}), ...(x.kw ? { kw: x.kw } : {}), ...(x.notes ? { notes: x.notes } : {}) }
  const named = x.circuit ? circuitNamed(p, x.circuit, at) : undefined
  const lost = x.circuit && !named && wired ? x.circuit : undefined
  if (named && wired) {
    const pt = addPoint(p, x.kind, at, undefined, undefined, opts)
    const live = p.points.find((o) => o.id === pt.id) ?? pt
    joinCircuit(p, live, named)
    return { point: live, circuit: named.name, ...(circuitSaid(p, named) !== named.name ? { two: named.name } : {}) }
  }
  if (!wired) return { point: addPoint(p, x.kind, at, undefined, undefined, opts) }
  const r = placeAuto(p, x.kind, at, opts)
  return { point: p.points.find((o) => o.id === r.pointId)!, circuit: r.circuitName, lost }
}

/** Where a consumer unit is put when nobody has said: the sort of place one is found in. */
const BOARD_ROOMS = ['utility', 'garage', 'plant', 'cupboard', 'store', 'hall', 'porch', 'corridor', 'kitchen']

/** What a board that hangs on no other is said to be fed from. */
export const isSupply = (by: string): boolean => /^((the )?(supply|origin|meter|mains|tails|incomer|none|off))?$/i.test(by.trim())

/** The board that another is fed from: by its whole name, or by a part of it where that is no circuit's whole name. Main is the main board, before it is the sub-main that goes to the garage. */
export function boardBefore(p: Project, b: Board, by: string, circuits: readonly { name: string }[] = p.circuits): Board | undefined {
  const others = p.boards.filter((q) => q.id !== b.id)
  const called = (x: { name: string }) => nameKey(x.name) === nameKey(by)
  return others.find(called) ?? (isSupply(by) || circuits.some(called) ? undefined : boardNamed({ ...p, boards: others }, by))
}
/** The circuit that feeds a board, where it is on no board called that. One that goes to another board is meant by its whole name alone. */
export function feederNamed(p: Project, b: Board, by: string): Circuit | undefined {
  const c = circuitNamed(p, by)
  return c && nameKey(c.name) !== nameKey(by) && p.boards.some((q) => q.id !== b.id && q.fedBy === c.id) ? undefined : c
}

/** A board fed from another one, on a circuit of that made for it. Not where that one is fed from it. */
export function subMain(p: Project, b: Board, from: Board, wired: boolean): boolean {
  const c = addCircuit(p, from.id, 'submain', { name: `Sub-main to ${b.name}` })
  if (!feedBoard(p, b.id, c.id)) {
    p.circuits = p.circuits.filter((x) => x.id !== c.id)
    return false
  }
  if (wired) connect(p, c.id, { t: 'b', id: from.id }, { t: 'b', id: b.id }, 'feed')
  return true
}

export function electrics(p: Project, plan: Plan, sites: Site[], out: Words, own?: Settings['usual']) {
  const wired = plan.wiring === 'wired'
  const before = { points: p.points.length, circuits: new Set(p.circuits.map((c) => c.id)) }
  const wanted = sites.some((s) => s.floor.items.length || s.floor.usual.length)
  const boards: string[] = []
  const fed: { b: Board; by: string }[] = []

  for (const { b, l, floor } of sites)
    for (const x of floor.boards) {
      const there = x.name ? p.boards.find((q) => nameKey(q.name) === nameKey(x.name!)) : undefined
      const h = x.h ?? 1.6
      let at: Placed | string = x.room || x.at ? placeOf(p, b, l, x, 'keypad', h) : 'usual'
      if (at === 'usual') {
        const r = x.room ? roomNamed(l, x.room) : bestRoom(l)
        const q = r && clearSpot(p, b, l, r, h)
        at = q ? { buildingId: b.id, levelId: l.id, ...q, h } : `say which room it is in`
      }
      if (typeof at === 'string') {
        out.look.push(`${x.name ?? 'The consumer unit'} was not put in: ${at}.`)
        continue
      }
      const about: Partial<Board> = { ...(x.ways ? { ways: Math.round(x.ways) } : {}), ...(x.make ? { make: x.make } : {}), ...(x.main ? { mainRating: x.main } : {}), ...(x.phases ? { phases: x.phases } : {}) }
      if (there) Object.assign(there, at, about)
      const made = there ?? addBoard(p, at, { ...(x.name ? { name: x.name } : {}), ...about })
      boards.push(made.name)
      if (x.from && made.fedBy === 'origin') fed.push({ b: made, by: x.from })
    }
  // it may be said by the name of the circuit that goes there, and that may be one of those that are still to be made
  const byCircuit = fed.filter(({ b, by }) => {
    const from = boardBefore(p, b, by, [...plan.circuits, ...p.circuits])
    return from ? !subMain(p, b, from, wired) : !isSupply(by)
  })

  const carry = plan.circuits.length > 0 || (wired && wanted)
  if (carry && !p.boards.length) {
    const home = sites.flatMap((s) => (s.l.attic ? [] : [s])).sort((x, y) => x.l.elevation - y.l.elevation)
    for (const { b, l } of home) {
      const r = bestRoom(l)
      const q = r && clearSpot(p, b, l, r, 1.6)
      if (!q || !r) continue
      const made = addBoard(p, { buildingId: b.id, levelId: l.id, ...q, h: 1.6 })
      boards.push(made.name)
      out.look.push(`Nobody said where the consumer unit is, so one was put in ${r.name}: move it if it is somewhere else.`)
      break
    }
  }
  if (boards.length) out.made.push(`Boards: ${inWords(boards)}`)

  for (const x of plan.circuits) {
    const board = boardNamed(p, x.board)
    if (!board) out.look.push(`The circuit ${x.name} was not made: there is no board${x.board ? ` called "${x.board}"` : ''} to put it on.`)
    else {
      const { c } = setCircuit(p, x, board)
      if (x.way && c.way !== x.way) out.look.push(`${c.name} is on way ${c.way}: way ${x.way} of ${board.name} is taken.`)
      if (c.way > board.ways) board.ways = c.way
    }
  }
  for (const { b, by } of byCircuit) {
    const c = feederNamed(p, b, by)
    if (!c || !feedBoard(p, b.id, c.id)) out.look.push(`${b.name} is straight off the supply: ${c ? `${c.name} is on that board itself, or on one that it feeds` : `there is no circuit or board called "${by}"`}. What is on it is worked out as if it were at the meter.`)
    else if (wired) connect(p, c.id, { t: 'b', id: c.boardId }, { t: 'b', id: b.id }, 'feed')
  }

  const lost = new Set<string>()
  const two = new Set<string>()
  for (const { b, l, floor } of sites) {
    const from = p.points.length
    for (const x of [...floor.items].map((x, i) => ({ x, i })).sort((p1, q) => turn(p1.x.kind) - turn(q.x.kind) || p1.i - q.i).map((q) => q.x)) {
      const at = placesFor(p, b, l, x)
      if (typeof at === 'string') {
        out.look.push(`${kindName(x.kind)}${x.room ? ` in ${x.room}` : ''} on the ${l.name} was not put in: ${at}.`)
        continue
      }
      if (at.length < x.n) out.look.push(`Only ${at.length} of the ${x.n} ${kindName(x.kind).toLowerCase()} asked for in ${x.room ?? 'there'} had a clear place to go.`)
      at.forEach((q, i) => {
        const r = putItem(p, q, { ...x, label: x.label && at.length > 1 ? `${x.label} ${i + 1}` : x.label }, wired)
        if (r.lost) lost.add(r.lost)
        if (r.two) two.add(r.two)
      })
    }
    const usual = floor.usual === 'all' ? l.rooms.filter(hasUsual) : floor.usual.flatMap((name) => roomNamed(l, name) ?? (out.look.push(`There is no room called "${name}" on the ${l.name} to put the usual items in.`), []))
    // so many sockets asked for in a room is how many it gets: what is usual makes up only what nothing was said of
    const asked = pointsByRoom({ points: p.points.slice(from) }, l)
    for (const r of usual) {
      if (!hasUsual(r)) continue
      const jobs = new Set(asked.get(r.id)?.map((o) => jobOf(o.kind, o.h, r.type)))
      const lines = usualFor(p, l, r, own).filter((x) => !jobs.has(jobOf(x.kind, heightOf(x), r.type)))
      const { places } = usualPlaces(p, b, l, r, lines, pointsByRoom(p, l).get(r.id))
      addUsual(p, b.id, l.id, places, wired)
    }
  }
  if (lost.size) out.look.push(`There is no circuit called ${inWords([...lost].map((n) => `"${n}"`))}: what was to go on it was wired to the circuit it would usually be on.`)
  for (const name of two) out.look.push(`More than one board has a circuit called "${name}": each thing went on that of the board in its own building.`)

  const added = p.points.slice(before.points)
  if (added.length) {
    const kinds = new Map<string, number>()
    for (const x of added) kinds.set(said(x.kind), (kinds.get(said(x.kind)) ?? 0) + 1)
    out.made.push(`${plural(added.length, 'item')} put in: ${inWords([...kinds].sort((x, y) => y[1] - x[1]).map(([k, n]) => count(n, k)))}`)
  }
  const circuits = p.circuits.filter((c) => !before.circuits.has(c.id))
  if (circuits.length) out.made.push(`${plural(circuits.length, 'circuit')} made: ${inWords(circuits.map((c) => `${c.name} (way ${c.way}, ${c.ocpd.rating} A, ${whatIsOn(p, c)})`))}`)
  const loose = loosePoints(p).filter((x) => familyOf(x.kind)).length
  if (loose) out.made.push(`${plural(loose, 'item')} left unwired${wired ? '' : ', as asked'}`)
}

/** The equipment that goes on the register, whether or not the wiring is to be drawn as well. What comes out of the library is put in after it: see things.ts. */
export function equip(p: Project, sites: Site[], out: Words) {
  const way = { top: Math.PI, right: -Math.PI / 2, bottom: 0, left: Math.PI / 2 }
  for (const { b, l, floor } of sites)
    for (const x of floor.assets.flatMap((x) => (x.said ? [] : Array.from({ length: x.n }, (_, i) => nextTo(x, i * (ASSET_TYPE[x.type].w + 0.1)))))) {
      const t = ASSET_TYPE[x.type]
      const at = standPlace(p, b, l, x, { name: x.name ?? t.label, w: t.w, d: t.d, ht: t.ht, stands: 'floor', code: '' }, x.towards ? { turn: way[x.towards] } : {})
      if (typeof at === 'string') {
        out.look.push(`${x.name ?? t.label} was not put on the register: ${at}.`)
        continue
      }
      const about: Partial<Asset> = { ...(x.name ? { name: x.name } : {}), ...(x.make ? { make: x.make } : {}), ...(x.model ? { model: x.model } : {}), ...(x.serial ? { serial: x.serial } : {}), ...(x.notes ? { notes: x.notes } : {}) }
      // what is drawn there already is that very thing, and gets the record
      const it = drawnThere(p, x.type, at)
      const a = it && putOnRegister(p, it)
      if (a) Object.assign(a, about)
      else addAssetOfType(p, at, x.type, { ...about, front: true })
    }
}

/** The same, so much further along for the next of several. */
const nextTo = <T extends PlanSpot>(x: T, by: number): T => (!by ? x : x.at ? { ...x, at: v(x.at.x + by, x.at.y) } : x.along !== undefined ? { ...x, along: x.along + by } : x)

const bestRoom = (l: Level): Room | undefined => {
  const rooms = l.rooms.filter((r) => !r.open && r.source !== 'zone')
  for (const t of BOARD_ROOMS) {
    const r = rooms.find((x) => x.type === t)
    if (r) return r
  }
  return rooms[0]
}
