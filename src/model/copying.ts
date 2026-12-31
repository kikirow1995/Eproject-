// Making another of a room, of a whole storey or of a building, with everything
// that is in it — the other way round if it is wanted as a mirror image, as the
// flats on either side of a landing usually are, and a pair of semis.

import { findLevel } from '../elec/routes'
import { bbox, buildingBounds, fromSite, levelPoints, toSite, v } from '../geom/geom'
import { plainly, roofedRooms } from '../geom/oneroof'
import { overlap, regionArea } from '../geom/regions'
import { cutMirrored } from '../geom/stairs'
import { familyOf, joinCircuit, wireAuto } from './auto'
import { unread } from './assets'
import { carriedBy, isWithin } from './carry'
import { autoSwitch, isLighting, rewireLighting, tidySwitching } from './lighting'
import { faceStretch, facedRound } from './refacing'
import { openingAt } from './openings'
import { addBoard, addBuilding, addLevel, connect, duplicateCircuit, findRoom, roundRing, syncSpaces, uid, uniqueRoomName } from './ops'
import { isLinked, numbersFor, typeCode } from './site'
import type { Building, Cable, Circuit, ID, Level, NodeRef, Project, Roof, Room, Vec2, WallMake } from './types'

/** What is done about the electrics: put on the circuits they came from, given circuits of their own, or left out. */
export type CopyWiring = 'same' | 'new' | 'none'

export interface CopyOptions {
  mirror?: boolean
  wiring: CopyWiring
}

/** Where everything goes: moved along, and turned over left to right first if it is a mirror image. */
interface Shift {
  at: (q: Vec2) => Vec2
  /** The way something looks. */
  look: (angle: number) => number
  /** The way that the width of something runs. Its front is a quarter turn on from there, and comes out on the side that it should. */
  along: (angle: number) => number
}

/** Each storey that things are copied from, and the one they go on. */
type Storeys = Map<ID, { b: Building; l: Level }>

const mm = (n: number) => Math.round(n * 1000) / 1000

/** `axis`: the line it is turned over about, if it is. */
function shift(by: Vec2, axis?: number): Shift {
  return {
    at: (q) => v(mm((axis === undefined ? q.x : 2 * axis - q.x) + by.x), mm(q.y + by.y)),
    look: (a) => (axis === undefined ? a : Math.atan2(Math.sin(a), -Math.cos(a))),
    along: (a) => (axis === undefined ? a : 0 - a),
  }
}

/** A roof over the copy. */
const roofLike = (r: Roof, mirror: boolean): Roof => ({ ...r, ...(mirror && r.turn ? { turn: 4 - (r.turn % 4) } : {}) })
/** A room or a wall with what it is made of, and the roof it has of its own. */
const likeIt = <T extends { make?: WallMake; roof?: Roof }>(x: T, mirror: boolean): T => ({ ...x, ...(x.make && { make: { ...x.make } }), ...(x.roof && { roof: roofLike(x.roof, mirror) }) })

/**
 * What the copy of something is called. A name with the place in it takes the name of the new place ("Kitchen hob",
 * "Kitchen 2 hob"), and one that is in use on that storey already is numbered on.
 */
function calledAfter(places: Map<string, string>, name: string, taken: string[]): string {
  const said = [...places.keys()].filter((x) => x.trim()).sort((a, b) => b.length - a.length)
  const words = said.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const place = (x: string) => places.get(said.find((q) => q.toLowerCase() === x.toLowerCase())!)!
  const now = words && name ? name.replace(new RegExp(`(^|[^\\p{L}\\d])(${words})(?![\\p{L}\\d]| ?\\d)`, 'giu'), (_all, before: string, x: string) => before + place(x)) : name
  const used = new Set(taken.map((x) => x.toLowerCase()))
  if (!now || !used.has(now.toLowerCase())) return now
  const base = now.replace(/ \d+$/, '')
  let n = 2
  while (used.has(`${base} ${n}`.toLowerCase())) n++
  return `${base} ${n}`
}

function copyOpenings(from: Level, to: Level, ids: Set<ID>, s: Shift, mirror: boolean) {
  for (const o of from.openings.filter((x) => ids.has(x.id))) {
    const q = s.at(v(o.x, o.y))
    // a doorway in the wall the two rooms share is in it already
    if (openingAt(to, q, o.sill + o.height / 2)) continue
    const c = { ...o, id: uid(), x: q.x, y: q.y, angle: s.look(o.angle) }
    if (mirror && o.kind === 'door') {
      // turned over, the hinges are at the other end but it still opens into the same room
      if (c.swing) delete c.swing
      else c.swing = 'other'
    }
    to.openings.push(c)
  }
}

/** The walls, rooms, doors and windows of a storey, and what it is built of, on one with nothing on it yet. */
function copyFabric(l: Level, n: Level, s: Shift, mirror: boolean) {
  n.height = l.height
  if (l.floor) n.floor = l.floor
  if (l.joists) n.joists = l.joists
  if (l.ceilingJoists) n.ceilingJoists = l.ceilingJoists
  n.walls = l.walls.map((w) => ({ ...likeIt(w, mirror), id: uid(), a: s.at(w.a), b: s.at(w.b) }))
  if (l.facings) n.facings = l.facings.map((f) => ({ ...f, a: s.at(f.a), b: s.at(f.b) }))
  n.rooms = l.rooms.map((r) => {
    const { notes: _notes, ...rest } = r
    return { ...likeIt(rest, mirror), id: uid(), poly: mirror ? r.poly.map(s.at).reverse() : r.poly.map(s.at) }
  })
  copyOpenings(l, n, new Set(l.openings.map((x) => x.id)), s, mirror)
}

/** Copy the things with these ids to a place on the same storey or another. `place`: what the copy is of now; `places`: what each place was called, and what its copy is. */
function copyThings(p: Project, to: Storeys, ids: Set<ID>, s: Shift, wiring: CopyWiring, place: string, places: Map<string, string>) {
  const here = (x: { levelId: ID }) => ({ buildingId: to.get(x.levelId)!.b.id, levelId: to.get(x.levelId)!.l.id })
  const on = <T extends { levelId: ID }>(list: T[], levelId: ID) => list.filter((x) => x.levelId === levelId)
  const next = numbersFor(p)
  for (const a of p.assets.filter((x) => ids.has(x.id) && !isLinked(x))) {
    const q = s.at(v(a.x, a.y))
    const at = here(a)
    // six of the same chair are told apart by their numbers, and go on being called a chair
    const name = a.lib ? a.name : calledAfter(places, a.name, on(p.assets, at.levelId).map((x) => x.name))
    const c = { ...a, ...at, id: uid(), name, tag: next(at.buildingId, typeCode(a, p)), x: q.x, y: q.y, angle: s.along(a.angle), serial: '', installed: '', lastService: '', nextDue: '', circuitId: undefined, pat: [] }
    delete c.missed
    if (c.elec) c.elec = unread(c.elec)
    p.assets.push(c)
  }
  if (wiring === 'none') return

  const now = new Map<ID, ID>()
  if (wiring === 'new')
    for (const b of p.boards.filter((x) => ids.has(x.id))) {
      const at = { ...here(b), ...s.at(v(b.x, b.y)), h: b.h, angle: s.look(b.angle) }
      // what was read or looked at on the one board has not been on the other
      const { id: _id, zdb: _zdb, ipf: _ipf, name: _name, spdOk: _spd, phaseSeq: _seq, polarity: _polarity, ...rest } = b
      // supplied from the same place: put right below where that is a circuit of its own
      now.set(b.id, addBoard(p, at, { ...rest, ...at, fedBy: 'origin' }).id)
    }
  const points = p.points.filter((x) => ids.has(x.id))
  for (const x of points) {
    const at = { ...here(x), ...s.at(v(x.x, x.y)), angle: s.look(x.angle) }
    const label = calledAfter(places, x.label, on(p.points, at.levelId).map((o) => o.label))
    const c = { ...x, ...at, id: uid(), label, circuitId: undefined, test: {}, notes: '' }
    delete c.joins
    now.set(x.id, c.id)
    p.points.push(c)
  }
  const live = (id: ID) => p.points.find((x) => x.id === now.get(id))!
  /** What works what, as far as both the switch and the light came. Done once they are on their circuits: a set is only kept for things that are on one. */
  const sets = new Map<ID, ID>()
  const copySets = () => {
    for (const g of [...p.switching]) {
      const lights = g.lights.flatMap((id) => now.get(id) ?? [])
      const switches = g.switches.flatMap((id) => now.get(id) ?? [])
      const fans = g.fans?.flatMap((id) => now.get(id) ?? [])
      if (!switches.length || !(lights.length || fans?.length)) continue
      const c = { id: uid(), lights, switches, ...(fans?.length ? { fans } : {}) }
      sets.set(g.id, c.id)
      p.switching.push(c)
    }
  }
  const circuitOf = (id: ID | undefined) => p.circuits.find((q) => q.id === id)

  if (wiring === 'same') {
    const lit = points.filter((x) => isLighting(circuitOf(x.circuitId)))
    for (const x of lit) live(x.id).circuitId = x.circuitId
    for (const x of points) {
      const c = circuitOf(x.circuitId)
      if (!c || isLighting(c)) continue
      // a second cooker or shower wants a circuit of its own
      if (familyOf(x.kind)?.share === 'each') wireAuto(p, live(x.id))
      else joinCircuit(p, live(x.id), c)
    }
    copySets()
    // anything whose switch or light did not come finds itself one where it is
    for (const x of lit) autoSwitch(p, live(x.id))
    tidySwitching(p)
    for (const id of new Set(lit.map((x) => x.circuitId!))) rewireLighting(p, id)
    return
  }
  const wanted = new Set(points.flatMap((x) => x.circuitId ?? []))
  for (const b of p.boards) if (now.has(b.id) && b.fedBy !== 'origin') wanted.add(b.fedBy)
  const made = [...wanted].flatMap((id) => {
    const c = circuitOf(id)
    const nc = c && startCopy(p, c, now, points, place)
    return nc ? [{ c, nc }] : []
  })
  copySets()
  for (const x of made) copyCables(p, x.c, x.nc, now, sets, points, to, s)
}

/** A circuit of its own for the copy, with the things on it but none of its cables yet. */
function startCopy(p: Project, c: Circuit, now: Map<ID, ID>, points: Project['points'], place: string): Circuit | undefined {
  const made = duplicateCircuit(p, c.id)
  if (!made) return undefined
  const nc = p.circuits.find((x) => x.id === made.id)!
  const board = now.get(c.boardId)
  if (board) Object.assign(nc, { boardId: board, way: c.way, phase: c.phase, name: c.name })
  else {
    const taken = new Set(p.circuits.filter((x) => x.id !== nc.id).map((x) => x.name.toLowerCase()))
    const base = `${c.name}, ${place}`
    nc.name = base
    for (let n = 2; taken.has(nc.name.toLowerCase()); n++) nc.name = `${base} ${n}`
  }
  for (const b of p.boards) if (now.get(b.id) && b.fedBy === c.id) p.boards.find((x) => x.id === now.get(b.id))!.fedBy = nc.id
  for (const x of points) if (x.circuitId === c.id) p.points.find((q) => q.id === now.get(x.id))!.circuitId = nc.id
  return nc
}

/** The same cables between the same things as on the circuit it is a copy of. */
function copyCables(p: Project, c: Circuit, nc: Circuit, now: Map<ID, ID>, sets: Map<ID, ID>, points: Project['points'], storeys: Storeys, s: Shift) {
  const home: NodeRef = { t: 'b', id: nc.boardId }
  const isBoard = (n: NodeRef) => n.t === 'b' && n.id === c.boardId
  const to = (n: NodeRef): NodeRef | undefined => (now.has(n.id) ? { t: n.t, id: now.get(n.id)! } : undefined)
  const entries: NodeRef[] = []
  for (const k of p.cables.filter((x) => x.circuitId === c.id)) {
    const a = to(k.a)
    const b = to(k.b)
    if (a && b) {
      p.cables.push(copyCable(k, nc.id, a, b, sets, storeys, s))
      continue
    }
    const end = a ?? b
    if (!end) continue
    entries.push(end)
    // it came from the board: so does this one, by its own way
    if (isBoard(a ? k.b : k.a)) {
      const { via: _via, manual: _manual, legs: _legs, lengthOverride: _length, measured: _measured, test: _test, group, ...rest } = k
      p.cables.push({ ...rest, id: uid(), circuitId: nc.id, a: a ?? home, b: b ?? home, via: [], ...(group && sets.has(group) ? { group: sets.get(group)! } : {}) })
    }
  }
  if (isLighting(nc) && nc.lightWiring !== 'hand') return rewireLighting(p, nc.id)
  // whatever came by way of something that was not copied is brought from the board instead
  const mine = [...points.filter((x) => x.circuitId === c.id).map((x): NodeRef => ({ t: 'p', id: now.get(x.id)! })), ...p.boards.filter((x) => x.fedBy === nc.id).map((x): NodeRef => ({ t: 'b', id: x.id }))]
  const cables = () => p.cables.filter((x) => x.circuitId === nc.id)
  const reached = () => {
    const seen = new Set([home.id])
    for (let grew = true; grew; ) {
      grew = false
      for (const k of cables())
        if (seen.has(k.a.id) !== seen.has(k.b.id)) {
          seen.add(k.a.id).add(k.b.id)
          grew = true
        }
    }
    return seen
  }
  joinRound(p, c, nc, to)
  for (let guard = mine.length; guard >= 0; guard--) {
    const seen = reached()
    const next = entries.find((n) => !seen.has(n.id)) ?? mine.find((n) => !seen.has(n.id))
    if (!next || !connect(p, nc.id, home, next)) break
  }
}

/** Make a ring of what was copied from one: the same things in the same order, past whatever was not copied, and back to the board. */
function joinRound(p: Project, c: Circuit, nc: Circuit, to: (n: NodeRef) => NodeRef | undefined) {
  const round = roundRing(p, c.id)
  if (!round.length) return
  const old = p.cables.filter((x) => x.circuitId === c.id)
  const on = new Set(round.map((n) => n.id).concat(c.boardId))
  // in place of a socket that did not come: whatever was fed off it that did
  const off = (n: NodeRef) => {
    const out: NodeRef[] = []
    const queue = [n]
    const seen = new Set(on)
    while (queue.length) {
      const at = queue.shift()!
      for (const k of old) {
        const next = k.a.id === at.id ? k.b : k.b.id === at.id ? k.a : undefined
        if (!next || seen.has(next.id)) continue
        seen.add(next.id)
        const made = to(next)
        if (made) out.push(made)
        else queue.push(next)
      }
    }
    return out
  }
  const list = round.flatMap((n) => to(n) ?? off(n))
  if (!list.length) return
  const home: NodeRef = { t: 'b', id: nc.boardId }
  const used = new Set<ID>()
  const stops = [home, ...list, home]
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]]
    const k = p.cables.find((x) => x.circuitId === nc.id && !used.has(x.id) && ((x.a.id === a.id && x.b.id === b.id) || (x.a.id === b.id && x.b.id === a.id))) ?? connect(p, nc.id, a, b, 'feed', true)
    if (k) used.add(k.id)
  }
}

/** The same cable between the copies of its ends. A run drawn by hand is copied as it was drawn, where all of it is on what is copied. */
function copyCable(k: Cable, circuitId: ID, a: NodeRef, b: NodeRef, sets: Map<ID, ID>, storeys: Storeys, s: Shift): Cable {
  const { measured: _measured, test: _test, group, ...rest } = k
  const c: Cable = { ...rest, id: uid(), circuitId, a, b, via: k.via.map(s.at) }
  if (group && sets.has(group)) c.group = sets.get(group)
  if (k.legs) c.legs = k.legs.map((l) => l && { ...l, ...(l.levelId ? { levelId: storeys.get(l.levelId)?.l.id ?? l.levelId } : {}) })
  if (k.manual && k.legs?.some((l) => l?.levelId && !storeys.has(l.levelId))) {
    delete c.manual
    delete c.legs
    c.via = []
  }
  return c
}

/** Everything that belongs to a room, whichever way its walls are kept. */
function ofRoom(p: Project, b: Building, l: Level, r: Room) {
  const c = carriedBy(p, b, l, r.source === 'walls' ? { ...r, source: undefined } : r)
  const all = [...c.edges, ...c.inside]
  const ids = (...t: string[]) => new Set(all.filter((x) => t.includes(x.t)).map((x) => x.id))
  return { openings: ids('opening'), things: ids('point', 'board', 'asset'), walls: ids('wall'), roofs: c.roofs.map((x) => x.i) }
}

/** Beside the room if there is space there — to the right for choice — and clear of the whole storey if there is not. */
function besides(l: Level, r: Room, mirror: boolean): Shift {
  const bb = bbox(r.poly)
  const w = bb.maxX - bb.minX
  const h = bb.maxY - bb.minY
  const axis = mirror ? (bb.minX + bb.maxX) / 2 : undefined
  const tries = [v(w, 0), v(-w, 0), v(0, h), v(0, -h)].map((by) => shift(by, axis))
  const free = (s: Shift) => {
    const poly = r.poly.map(s.at)
    return l.rooms.every((x) => x.open || x.source === 'zone' || regionArea(overlap([[poly]], [[x.poly]])) < 0.05)
  }
  const all = bbox(l.rooms.flatMap((x) => x.poly))
  return tries.find(free) ?? shift(v(all.maxX - bb.minX + 0.5, 0), axis)
}

/** Another room the same, beside it. */
export function copyRoom(p: Project, id: ID, o: CopyOptions): ID | undefined {
  const f = findRoom(p, id)
  if (!f) return undefined
  const { b, l, r } = f
  const s = besides(l, r, !!o.mirror)
  const mine = ofRoom(p, b, l, r)
  const poly = r.poly.map(s.at)
  if (o.mirror) poly.reverse()
  const again = (x: Room): Room => {
    const { id: _id, notes: _notes, unwalled: _unwalled, ...rest } = x
    const outline = x.poly.map(s.at)
    return { ...likeIt(rest, !!o.mirror), id: uid(), name: uniqueRoomName(l, x.name.replace(/ \d+$/, '')), poly: o.mirror ? outline.reverse() : outline }
  }
  // it stands on walls of its own, so that it can be dragged to where it is wanted
  const room: Room = { ...again(r), poly, source: r.source === 'zone' ? 'zone' : undefined }
  const within = l.rooms.filter((x) => x.id !== r.id && isWithin(r.poly, x.poly))
  const places = new Map([[r.name, room.name]])
  l.rooms.push(room)
  // a cupboard or a bathroom inside it, the names of parts of it, and any walls that stand in it
  for (const x of within) {
    const c = again(x)
    l.rooms.push(c)
    places.set(x.name, c.name)
  }
  for (const w of l.walls.filter((x) => mine.walls.has(x.id))) l.walls.push({ ...likeIt(w, !!o.mirror), id: uid(), a: s.at(w.a), b: s.at(w.b) })
  for (const f of facedRound(l, r)) faceStretch(l, { a: s.at(f.a), b: s.at(f.b) }, f.clad)
  for (const i of mine.roofs) {
    const x = b.roofParts![i]
    b.roofParts!.push({ ...x, at: s.at(x.at), roof: roofLike(x.roof, !!o.mirror) })
  }
  copyOpenings(l, l, mine.openings, s, !!o.mirror)
  copyThings(p, new Map([[l.id, f]]), mine.things, s, o.wiring, room.name, places)
  if (room.source !== 'zone') syncSpaces(l)
  return room.id
}

/** Another storey the same, on top of the others. Stairs are left out: they lead to the storey that is there already. So is what has a roof of its own, a conservatory or a porch, and all that is in it: nothing goes on top of those. */
export function copyFloor(p: Project, buildingId: ID, levelId: ID, o: CopyOptions): ID | undefined {
  const f = findLevel(p, buildingId, levelId)
  if (!f || f.l.attic) return undefined
  const made = addLevel(p, buildingId)
  const to = made && findLevel(p, buildingId, made.id)
  if (!to) return undefined
  const low = roofedRooms(f.l).map((r) => ofRoom(p, f.b, f.l, r))
  const [holes, things] = [new Set(low.flatMap((x) => [...x.openings])), new Set(low.flatMap((x) => [...x.things]))]
  const l = low.length ? { ...plainly(f.l), openings: f.l.openings.filter((x) => !holes.has(x.id)) } : f.l
  const pts = [...l.rooms.flatMap((r) => r.poly), ...l.walls.flatMap((w) => [w.a, w.b])]
  const bb = pts.length ? bbox(pts) : undefined
  const s = shift(v(0, 0), o.mirror && bb ? (bb.minX + bb.maxX) / 2 : undefined)
  const n = to.l
  copyFabric(l, n, s, !!o.mirror)
  copyThings(p, new Map([[levelId, to]]), new Set([...p.points, ...p.boards, ...p.assets].filter((x) => x.levelId === levelId && !things.has(x.id)).map((x) => x.id)), s, o.wiring, n.name, new Map([[l.name, n.name]]))
  syncSpaces(n)
  return n.id
}

/** How far off its neighbour a copied building is put. The other way round it is joined on, as a pair of semis is. */
const APART = 2

/** Where another building the same goes: to the right of it for choice, clear of the others; or else past all of them. */
function beside(p: Project, b: Building, past: Vec2, gap: number): Vec2 {
  const bb = buildingBounds(b)
  const [w, h] = [bb.maxX - bb.minX + gap, bb.maxY - bb.minY + gap]
  const others = p.buildings.filter((x) => x.id !== b.id && !x.grounds).map((x) => x.levels.flatMap((l) => levelPoints(l, x).map((q) => fromSite(b, toSite(x, q)))))
  const clear = (by: Vec2) =>
    others.every((pts) => {
      if (!pts.length) return true
      const o = bbox(pts)
      return o.minX >= bb.maxX + by.x - 0.05 || o.maxX <= bb.minX + by.x + 0.05 || o.minY >= bb.maxY + by.y - 0.05 || o.maxY <= bb.minY + by.y + 0.05
    })
  const by = [v(w, 0), v(-w, 0), v(0, h), v(0, -h)].find(clear)
  const at = by && toSite(b, by)
  return at ? v(mm(at.x), mm(at.y)) : past
}

/** Another building the same, beside it: every storey, its stairs and the roof, and boards and circuits of its own if its electrics are to come too. */
export function copyBuilding(p: Project, id: ID, o: CopyOptions): ID | undefined {
  const b = p.buildings.find((x) => x.id === id)
  if (!b || b.grounds) return undefined
  const mirror = !!o.mirror
  const base = b.name.replace(/ \d+$/, '')
  const used = new Set(p.buildings.map((x) => x.name.toLowerCase()))
  let k = 2
  while (used.has(`${base} ${k}`.toLowerCase())) k++
  const nid = addBuilding(p, `${base} ${k}`).id
  // looked up again: inside an edit, what was put in is not what comes out
  const made = p.buildings.find((x) => x.id === nid)!
  const bb = buildingBounds(b)
  const s = shift(v(0, 0), mirror ? (bb.minX + bb.maxX) / 2 : undefined)
  const { id: _id, name: _name, code: _code, notes: _notes, origin: _origin, levels, roof, roofParts, roofEach, noAtticOver, ...rest } = b
  Object.assign(made, rest, { origin: beside(p, b, made.origin, mirror ? 0 : APART) })
  const to: Storeys = new Map()
  made.levels = levels.map((l) => ({ id: uid(), name: l.name, elevation: l.elevation, height: l.height, rooms: [], openings: [], walls: [], stairs: [] }))
  levels.forEach((l, i) => to.set(l.id, { b: made, l: made.levels[i] }))
  const over = (x: ID) => to.get(x)?.l.id ?? x
  for (const l of levels) {
    const n = to.get(l.id)!.l
    copyFabric(l, n, s, mirror)
    n.stairs = l.stairs.map((x) => {
      const { notes: _said, ...stair } = x
      const turns = x.turns.map((t) => ({ ...t, dir: mirror ? (t.dir === 'left' ? 'right' : 'left') : t.dir }) as const)
      return { ...stair, id: uid(), ...s.at(v(x.x, x.y)), angle: s.look(x.angle), turns: [...turns], ...(mirror && x.cut ? { cut: cutMirrored(x.cut) } : {}) }
    })
    if (l.attic) n.attic = { ...l.attic, laid: l.attic.laid.map((poly) => (mirror ? poly.map(s.at).reverse() : poly.map(s.at))), ...(l.attic.over ? { over: over(l.attic.over) } : {}) }
    if (l.roofWindows) n.roofWindows = l.roofWindows.map((x) => ({ ...x, id: uid(), ...s.at(v(x.x, x.y)) }))
  }
  if (roof) made.roof = roofLike(roof, mirror)
  if (roofParts) made.roofParts = roofParts.map((x) => ({ ...x, levelId: over(x.levelId), at: s.at(x.at), roof: roofLike(x.roof, mirror) }))
  if (roofEach) made.roofEach = Object.fromEntries(Object.entries(roofEach).map(([x, each]) => [over(x), each]))
  if (noAtticOver) made.noAtticOver = noAtticOver.map(over)
  copyThings(p, to, new Set([...p.points, ...p.boards, ...p.assets].filter((x) => x.buildingId === id).map((x) => x.id)), s, o.wiring, made.name, new Map([[b.name, made.name]]))
  for (const l of made.levels) syncSpaces(l)
  return made.id
}

