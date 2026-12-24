// Making another of a room, or of a whole storey, with everything that is in
// it — the other way round if it is wanted as a mirror image, as the flats on
// either side of a landing usually are.

import { findLevel } from '../elec/routes'
import { bbox, v } from '../geom/geom'
import { overlap, regionArea } from '../geom/regions'
import { familyOf, joinCircuit, wireAuto } from './auto'
import { carriedBy, isWithin } from './carry'
import { autoSwitch, isLighting, rewireLighting, tidySwitching } from './lighting'
import { openingAt } from './openings'
import { addBoard, addLevel, connect, duplicateCircuit, findRoom, roundRing, syncSpaces, uid, uniqueRoomName } from './ops'
import { ASSET_TYPE, isLinked, nextAssetCode, typeCode } from './site'
import type { Building, Cable, Circuit, ID, Level, NodeRef, Project, Room, Vec2 } from './types'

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
}

const mm = (n: number) => Math.round(n * 1000) / 1000

/** `axis`: the line it is turned over about, if it is. */
function shift(by: Vec2, axis?: number): Shift {
  return {
    at: (q) => v(mm((axis === undefined ? q.x : 2 * axis - q.x) + by.x), mm(q.y + by.y)),
    look: (a) => (axis === undefined ? a : Math.atan2(Math.sin(a), -Math.cos(a))),
  }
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

/** Copy the things with these ids from one storey to a place on the same one or another. */
function copyThings(p: Project, from: { b: Building; l: Level }, to: { b: Building; l: Level }, ids: Set<ID>, s: Shift, wiring: CopyWiring, place: string) {
  const here = { buildingId: to.b.id, levelId: to.l.id }
  for (const a of p.assets.filter((x) => ids.has(x.id) && !isLinked(x))) {
    const q = s.at(v(a.x, a.y))
    const c = { ...a, ...here, id: uid(), x: q.x, y: q.y, angle: s.look(a.angle), serial: '', installed: '', lastService: '', nextDue: '', circuitId: undefined, pat: [] }
    p.assets.push(c)
    c.tag = nextAssetCode(p, to.b.id, (a.kind && ASSET_TYPE[a.kind]?.code) || typeCode(a), c.id)
  }
  if (wiring === 'none') return

  const now = new Map<ID, ID>()
  if (wiring === 'new')
    for (const b of p.boards.filter((x) => ids.has(x.id))) {
      const q = s.at(v(b.x, b.y))
      const { id: _id, zdb: _zdb, ipf: _ipf, name: _name, ...rest } = b
      // supplied from the same place: put right below where that is a circuit of its own
      now.set(b.id, addBoard(p, { ...here, x: q.x, y: q.y, h: b.h, angle: s.look(b.angle) }, { ...rest, ...here, x: q.x, y: q.y, angle: s.look(b.angle), fedBy: 'origin' }).id)
    }
  const points = p.points.filter((x) => ids.has(x.id))
  for (const x of points) {
    const q = s.at(v(x.x, x.y))
    const c = { ...x, ...here, id: uid(), x: q.x, y: q.y, angle: s.look(x.angle), circuitId: undefined, test: {}, notes: '' }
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
  for (const x of made) copyCables(p, x.c, x.nc, now, sets, points, from.l.id, to.l.id, s)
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
function copyCables(p: Project, c: Circuit, nc: Circuit, now: Map<ID, ID>, sets: Map<ID, ID>, points: Project['points'], fromLevel: ID, toLevel: ID, s: Shift) {
  const home: NodeRef = { t: 'b', id: nc.boardId }
  const isBoard = (n: NodeRef) => n.t === 'b' && n.id === c.boardId
  const to = (n: NodeRef): NodeRef | undefined => (now.has(n.id) ? { t: n.t, id: now.get(n.id)! } : undefined)
  const entries: NodeRef[] = []
  for (const k of p.cables.filter((x) => x.circuitId === c.id)) {
    const a = to(k.a)
    const b = to(k.b)
    if (a && b) {
      p.cables.push(copyCable(k, nc.id, a, b, sets, fromLevel, toLevel, s))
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

/** The same cable between the copies of its ends. A run drawn by hand is copied as it was drawn, where all of it is on this storey. */
function copyCable(k: Cable, circuitId: ID, a: NodeRef, b: NodeRef, sets: Map<ID, ID>, fromLevel: ID, toLevel: ID, s: Shift): Cable {
  const { measured: _measured, test: _test, group, ...rest } = k
  const c: Cable = { ...rest, id: uid(), circuitId, a, b, via: k.via.map(s.at) }
  if (group && sets.has(group)) c.group = sets.get(group)
  if (k.legs) c.legs = k.legs.map((l) => l && { ...l, ...(l.levelId ? { levelId: l.levelId === fromLevel ? toLevel : l.levelId } : {}) })
  if (k.manual && k.legs?.some((l) => l?.levelId && l.levelId !== fromLevel)) {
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
    return { ...rest, id: uid(), name: uniqueRoomName(l, x.name.replace(/ \d+$/, '')), poly: o.mirror ? outline.reverse() : outline }
  }
  // it stands on walls of its own, so that it can be dragged to where it is wanted
  const room: Room = { ...again(r), poly, source: r.source === 'zone' ? 'zone' : undefined }
  const within = l.rooms.filter((x) => x.id !== r.id && isWithin(r.poly, x.poly))
  l.rooms.push(room)
  // a cupboard or a bathroom inside it, the names of parts of it, and any walls that stand in it
  for (const x of within) l.rooms.push(again(x))
  for (const w of l.walls.filter((x) => mine.walls.has(x.id))) l.walls.push({ ...w, id: uid(), a: s.at(w.a), b: s.at(w.b) })
  for (const i of mine.roofs) {
    const x = b.roofParts![i]
    b.roofParts!.push({ ...x, at: s.at(x.at), roof: { ...x.roof, ...(o.mirror && x.roof.turn ? { turn: 4 - (x.roof.turn % 4) } : {}) } })
  }
  copyOpenings(l, l, mine.openings, s, !!o.mirror)
  copyThings(p, f, f, mine.things, s, o.wiring, room.name)
  if (room.source !== 'zone') syncSpaces(l)
  return room.id
}

/** Another storey the same, on top of the others. Stairs are left out: they lead to the storey that is there already. */
export function copyFloor(p: Project, buildingId: ID, levelId: ID, o: CopyOptions): ID | undefined {
  const f = findLevel(p, buildingId, levelId)
  if (!f || f.l.attic) return undefined
  const made = addLevel(p, buildingId)
  const to = made && findLevel(p, buildingId, made.id)
  if (!to) return undefined
  const { l } = f
  const pts = [...l.rooms.flatMap((r) => r.poly), ...l.walls.flatMap((w) => [w.a, w.b])]
  const bb = pts.length ? bbox(pts) : undefined
  const s = shift(v(0, 0), o.mirror && bb ? (bb.minX + bb.maxX) / 2 : undefined)
  const n = to.l
  n.height = l.height
  if (l.floor) n.floor = l.floor
  if (l.joists) n.joists = l.joists
  if (l.ceilingJoists) n.ceilingJoists = l.ceilingJoists
  n.walls = l.walls.map((w) => ({ ...w, id: uid(), a: s.at(w.a), b: s.at(w.b) }))
  n.rooms = l.rooms.map((r) => {
    const { notes: _notes, ...rest } = r
    return { ...rest, id: uid(), poly: o.mirror ? r.poly.map(s.at).reverse() : r.poly.map(s.at) }
  })
  copyOpenings(l, n, new Set(l.openings.map((x) => x.id)), s, !!o.mirror)
  copyThings(p, f, to, new Set([...p.points, ...p.boards, ...p.assets].filter((x) => x.levelId === levelId).map((x) => x.id)), s, o.wiring, n.name)
  syncSpaces(n)
  return n.id
}

