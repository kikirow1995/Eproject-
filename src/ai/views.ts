// Where a scene of a job is looked at from, for whoever says only what is to be seen in it: the plan over all of it, the wall that it is on, from
// above and in front of it in 3D, or stood in the room with it in sight. Sums only, so that it can be tested.

import { findLevel } from '../elec/routes'
import { bbox, centroid, dist, fromSite, interiorPoint, levelPoints, pointInPoly, roomForItem, toSite, v } from '../geom/geom'
import { pointKind } from '../model/catalog'
import { faceAngle, faceAt, faceFor, frame, onFace, roomSides, type WallFace } from '../model/faces'
import { cablesOf, planOf, spotOfPlace } from '../model/scenes'
import type { Target } from '../model/store'
import type { About, Building, ID, Level, Lit, Looked, NodeRef, Placed, Project, Room, Vec2 } from '../model/types'
import { closeTo, towards } from '../three/aim'
import { placeOf } from '../three/where'
import type { Side } from './plan'
import { sideOfRoom } from './where'

type V3 = [number, number, number]

/** Where something that is lit up is. `wall`: it is on one, and `angle` is the way that it looks out from that. */
export interface Spot extends Placed {
  wall?: boolean
}

/** The storey, and the room where one is meant. */
export interface Where {
  b: Building
  l: Level
  r?: Room
}
export interface Ask {
  view: 'plan' | 'wall' | '3d' | 'walk'
  /** Where that was said. */
  at?: Where
  /** Which of its walls is looked at, on foot or by itself. */
  way?: Side
  /** From which side of the plan, in 3D. */
  from?: Side
  /** The whole of the building in 3D, with its roof on. */
  whole?: boolean
}
export interface Look {
  /** Nothing, where the app stands in front of what is lit up by itself. */
  from?: Looked
  /** What it is of, where nothing in it is lit up. */
  on?: About
  name?: string
  /** What is to be known of it: something that is lit up and is not in it. */
  say?: string
}

const levelOf = (p: Project, x: { buildingId: ID; levelId: ID }) => findLevel(p, x.buildingId, x.levelId)
/** The room that it is in, or that it looks into from the wall that it is on: that wall has a room on both sides of it. */
const roomOf = (l: Level, q: Spot) => roomForItem(l, q, !!q.wall)

/** Everywhere that something is lit up. */
export function spotsOf(p: Project, lit: readonly Lit[]): Spot[] {
  const out: Spot[] = []
  const put = (q: Placed | undefined, wall = false) => void (q && out.push({ buildingId: q.buildingId, levelId: q.levelId, x: q.x, y: q.y, h: q.h, angle: q.angle, ...(wall ? { wall } : {}) }))
  const node = ({ t, id }: NodeRef) => {
    if (t === 'b') {
      const b = p.boards.find((x) => x.id === id)
      return put(b, b?.kind !== 'feeder-pillar')
    }
    const x = p.points.find((q) => q.id === id)
    put(x, !!x && pointKind(x.kind).mount === 'wall')
  }
  const cable = (id: ID) => {
    const c = p.cables.find((x) => x.id === id)
    if (c) for (const n of [c.a, c.b]) node(n)
  }
  for (const x of lit) {
    if (x.t === 'place') {
      const at = spotOfPlace(p, x)
      const l = levelOf(p, at)?.l
      const w = l && (!x.kind || pointKind(x.kind).mount === 'wall') ? faceAt(l, v(at.x, at.y), 0.25) : undefined
      put(w ? { ...at, angle: faceAngle(frame(w)) } : at, !!w)
      continue
    }
    if (x.t === 'leg') {
      node(x.a)
      node(x.b)
      for (const id of cablesOf(p, x)) cable(id)
      continue
    }
    const { t, id } = x.on
    if (!id) continue
    if (t === 'point') node({ t: 'p', id })
    else if (t === 'board') node({ t: 'b', id })
    else if (t === 'cable') cable(id)
    else if (t === 'circuit') {
      const c = p.circuits.find((q) => q.id === id)
      if (c) node({ t: 'b', id: c.boardId })
      for (const q of p.points) if (q.circuitId === id) node({ t: 'p', id: q.id })
    } else if (t === 'wall') {
      for (const b of p.buildings) for (const l of b.levels) for (const w of l.walls) if (w.id === id) put({ buildingId: b.id, levelId: l.id, x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, h: 1.2, angle: faceAngle(frame(w)) }, true)
    } else {
      const a = t === 'asset' ? p.assets.find((q) => q.id === id) : undefined
      if (a?.pointId) node({ t: 'p', id: a.pointId })
      else if (a?.boardId) node({ t: 'b', id: a.boardId })
      else {
        const at = placeOf(p, { t, id } as Target)
        const b = p.buildings.find((q) => q.id === at?.buildingId)
        const l = b?.levels.find((q) => q.id === at?.levelId)
        if (!at || !b || !l) continue
        const q = fromSite(b, v(at.pos.x, at.pos.z))
        put({ buildingId: b.id, levelId: l.id, x: q.x, y: q.y, h: Math.max(0, at.pos.y - l.elevation), angle: 0 })
      }
    }
  }
  return out
}

/** The storey that the most of them are on. */
function homeOf(p: Project, its: readonly Spot[]): { b: Building; l: Level } | undefined {
  const n = new Map<ID, number>()
  for (const q of its) n.set(q.levelId, (n.get(q.levelId) ?? 0) + 1)
  const id = [...n].sort((a, b) => b[1] - a[1])[0]?.[0]
  const q = its.find((x) => x.levelId === id)
  return q && levelOf(p, q)
}

/** All of these on the plan, with so much round them. */
function boxOf(b: Building, l: Level, pts: readonly Vec2[], more: number, least: number): Extract<Looked, { mode: '2d' }> | undefined {
  if (!pts.length) return undefined
  const q = bbox([...pts])
  return { mode: '2d', buildingId: b.id, levelId: l.id, x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2, w: Math.max(least, q.maxX - q.minX + more), h: Math.max(least * 0.8, q.maxY - q.minY + more) }
}

/** How many of them there are, said of what is not in sight. */
const some = (n: number, of: number, where: string) => (n ? `${n === of ? (of === 1 ? 'it is' : 'none of what is lit up is') : `${n} of the ${of} places that are lit up ${n === 1 ? 'is' : 'are'}`} not ${where}` : '')

/** The wall of a room that looks one way: of several, the one that has the most of them on it, and else the longest. */
function wallTo(r: Room, way: Side, its: readonly Spot[]): WallFace | undefined {
  const all = roomSides(r).map((s, side): WallFace => ({ ...s, roomId: r.id, side }))
  const has = (w: WallFace) => its.filter((q) => q.wall && onFace(frame(w), q) === 'front').length
  return all.filter((w) => sideOfRoom(frame(w)) === way).sort((x, y) => has(y) - has(x) || dist(y.a, y.b) - dist(x.a, x.b))[0]
}

/** The wall that one of them is on, as it is seen from where they look out to. */
function wallUnder(p: Project, lit: readonly Lit[], its: readonly Spot[], r?: Room): { at: { b: Building; l: Level }; w: WallFace } | undefined {
  // a door or a window is in a wall, and a wall that stands by itself is one
  for (const x of lit) {
    if (x.t === 'place' || x.t === 'leg' || (x.on.t !== 'opening' && x.on.t !== 'wall')) continue
    for (const b of p.buildings)
      for (const l of b.levels) {
        const alone = x.on.t === 'wall' ? l.walls.find((q) => q.id === x.on.id) : undefined
        if (alone) return { at: { b, l }, w: { a: alone.a, b: alone.b } }
        const o = x.on.t === 'opening' ? l.openings.find((q) => q.id === x.on.id) : undefined
        const w = o && faceAt(r ? { ...l, rooms: [r], walls: [] } : l, v(o.x, o.y), 0.5)
        // from inside, whichever side of the line it is down as being on
        if (w) return { at: { b, l }, w: w.roomId && w.out ? { a: w.b, b: w.a, roomId: w.roomId, side: w.side } : w }
      }
  }
  for (const q of its) {
    const at = q.wall ? levelOf(p, q) : undefined
    const w = at && faceFor(at.l, q)
    if (at && w) return { at, w }
  }
  return undefined
}

/** How far it is from there to the next wall, going that way, or as much of that as matters. */
function reach(l: Level, q: Vec2, way: number): number {
  const at = (k: number) => v(q.x + Math.cos(way) * k, q.y + Math.sin(way) * k)
  const r = l.rooms.find((x) => !x.open && pointInPoly(at(0.02), x.poly))
  if (!r) return 6
  for (let k = 0.1; k < 6; k += 0.05) if (!pointInPoly(at(k), r.poly)) return k
  return 6
}
const WAY: Record<Side, number> = { bottom: Math.PI / 2, top: -Math.PI / 2, left: Math.PI, right: 0 }

/** From above and to one side: in front of what is on a wall, and from where no wall stands in the way of it. */
function solid(p: Project, at: { b: Building; l: Level }, its: readonly Spot[], a: Ask): Looked | undefined {
  const { b, l } = at
  const whole = !!a.whole || !!b.grounds || its.some((q) => q.levelId !== l.id)
  const r = a.at?.r
  const spots = its.flatMap((q) => {
    const w = levelOf(p, q)
    const s = w && toSite(w.b, q)
    return s ? [{ x: s.x, y: w.l.elevation + q.h, z: s.y }] : []
  })
  const shape = (pts: readonly Vec2[], y: number) => pts.map((q) => ({ x: toSite(b, q).x, y, z: toSite(b, q).y }))
  const ends = a.whole && !b.grounds ? b.levels.flatMap((x) => shape(levelPoints(x), x.elevation + x.height / 2)) : r ? shape(r.poly, l.elevation) : spots.length ? [] : shape(levelPoints(l), l.elevation)
  const all = [...spots, ...ends]
  if (!all.length) return undefined
  const side = (f: (q: { x: number; y: number; z: number }) => number) => [Math.min(...all.map(f)), Math.max(...all.map(f))]
  const [x, y, z] = [side((q) => q.x), side((q) => q.y), side((q) => q.z)]
  const wide = Math.hypot(x[1] - x[0], z[1] - z[0])
  // the way that most of them look out. Where there is none it can be any, and the front is the first to be tried
  const faces = its.filter((q) => q.wall && q.levelId === l.id)
  const out = faces.reduce((n, q) => v(n.x + Math.cos(q.angle), n.y + Math.sin(q.angle)), v(0, 0))
  const sides = a.from ? [WAY[a.from]] : Math.hypot(out.x, out.y) > faces.length * 0.35 ? [Math.atan2(out.y, out.x)] : whole ? [WAY.bottom] : [WAY.bottom, WAY.right, WAY.left, WAY.top]
  // what there is to see: what is lit up on that floor, or the middle of the room
  const on = its.filter((q) => q.levelId === l.id)
  const see = on.length || !r ? on.map((q) => ({ ...q, ...(q.wall ? { x: q.x + Math.cos(q.angle) * 0.06, y: q.y + Math.sin(q.angle) * 0.06 } : {}) })) : [{ ...interiorPoint(r.poly), h: 0, angle: 0, wall: false }]
  const from = (way: number) => {
    const shown = see.filter((q) => !q.wall || Math.cos(q.angle - way) > 0.1)
    // how steeply it has to be looked down at, for the nearest wall not to hide it
    return { way, steep: Math.max(0, ...shown.map((q) => (l.height - q.h) / Math.max(0.5, reach(l, q, way)))), lost: see.length - shown.length }
  }
  // turned a little, so that it is not seen square on: to whichever side there is the more room
  const ways = sides.flatMap((w) => [from(w + 0.4), from(w - 0.4)])
  const best = ways.find((x) => !x.lost && x.steep <= 1.2) ?? ways.reduce((n, x) => (x.lost - n.lost || x.steep - n.steep + 0.1) < 0 ? x : n)
  const turn = (b.rotation * Math.PI) / 180 + best.way
  const up = whole ? 0.6 : Math.min(3.4, Math.max(1.45, best.steep + 0.25))
  const to: V3 = [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2]
  const more = r || !spots.length ? 1 : 2.4
  return { mode: '3d', buildingId: b.id, levelId: l.id, eye: [to[0] + Math.cos(turn) * 5, to[1] + up * 5, to[2] + Math.sin(turn) * 5], to, w: Math.max(3.6, wide + more), h: Math.max(3, wide * 0.72 + (y[1] - y[0]) + more), ...(whole ? { whole: true } : {}) }
}

/** Stood in a room with all of these in sight, not too near to them nor too far off, looking at the middle of them. */
export function stoodFor(b: Building, l: Level, r: Room, its: readonly Spot[]): { from: V3; to: V3 } {
  const mid = v(its.reduce((n, q) => n + q.x, 0) / its.length, its.reduce((n, q) => n + q.y, 0) / its.length)
  const h = Math.max(0.5, Math.min(1.9, its.reduce((n, q) => n + q.h, 0) / its.length))
  const c = centroid(r.poly)
  // a step in from the corners and from the middle of each wall, and the middle of the floor
  const spots = [
    ...r.poly.flatMap((q, i) => {
      const n = r.poly[(i + 1) % r.poly.length]
      return [q, v((q.x + n.x) / 2, (q.y + n.y) / 2)].map((s) => {
        const d = dist(s, c) || 1
        return v(s.x + ((c.x - s.x) / d) * Math.min(0.6, d), s.y + ((c.y - s.y) / d) * Math.min(0.6, d))
      })
    }),
    c,
  ].filter((q) => pointInPoly(q, r.poly))
  const off = (at: Vec2) => {
    const way = Math.atan2(mid.y - at.y, mid.x - at.x)
    const turned = its.map((q) => Math.abs(((Math.atan2(q.y - at.y, q.x - at.x) - way + 3 * Math.PI) % (2 * Math.PI)) - Math.PI))
    const near = Math.min(...its.map((q) => dist(at, q)))
    return Math.max(...turned) + Math.abs(dist(at, mid) - 1.8) * 0.15 + (near < 0.7 ? 2 : 0)
  }
  const at = spots.length ? spots.reduce((best, q) => (off(q) < off(best) ? q : best)) : c
  const [s, t] = [toSite(b, at), toSite(b, mid)]
  return { from: [s.x, l.elevation, s.y], to: [t.x, l.elevation + h, t.y] }
}

/** Where to look from for a scene. In place of that, the words for why there is nowhere. */
export function lookAt(p: Project, lit: readonly Lit[], a: Ask): Look | string {
  const its = spotsOf(p, lit)
  const r = a.at?.r
  // with a room said it is that one, whatever is lit up; and else it is where that is
  const at = (r && a.at) || homeOf(p, its) || a.at
  if (!at) return 'say what is to be seen in it: light something up, or say which room or which floor'
  const { b, l } = at
  const here = its.filter((q) => q.levelId === l.id)
  const away = some(its.length - here.length, its.length, `on ${l.name}, which is what is shown`)
  // with nothing lit up it is called after what is looked at
  const of: Look = lit.length ? {} : r ? { on: { t: 'room', id: r.id }, name: r.name } : { on: { t: 'level', id: l.id }, name: l.name }
  const on = { buildingId: b.id, levelId: l.id }

  if (a.view === 'plan') {
    const from = r ? boxOf(b, l, [...r.poly, ...here], 1.6, 3.5) : (planOf(p, lit) ?? (here.length ? boxOf(b, l, here, 3, 5) : boxOf(b, l, levelPoints(l), 1.6, 5)))
    return from ? { ...of, from, ...(away ? { say: away } : {}) } : 'nothing is drawn there'
  }

  if (a.view === 'wall') {
    if (b.grounds) return 'there is no wall out there: show it on the plan, in 3D or on foot'
    const way = a.way && r ? wallTo(r, a.way, here) : undefined
    const under = way ? { at: { b, l }, w: way } : wallUnder(p, lit, its, r)
    if (!under) return a.way && r ? `${r.name} has no wall on that side` : 'say which wall with room and towards: nothing that is lit up is on one'
    const f = frame(under.w)
    const not = its.filter((q) => q.levelId !== under.at.l.id || !(q.wall ? onFace(f, q) === 'front' : Math.abs((q.x - f.a.x) * f.n.x + (q.y - f.a.y) * f.n.y) < 0.4))
    const say = some(not.length, its.length, 'on the wall that is shown')
    return { ...of, from: { mode: 'wall', buildingId: under.at.b.id, levelId: under.at.l.id, wall: under.w }, ...(say ? { say } : {}) }
  }

  if (a.view === '3d') {
    const from = solid(p, at, its, a)
    return from ? { ...of, from } : 'nothing is built there'
  }

  const stood = (x: { from: V3; to: V3 }, say?: string): Look => ({ ...of, from: { mode: 'walk', ...on, eye: x.from, to: x.to }, ...(say ? { say } : {}) })
  if (!lit.length) return r ? (a.way ? stood(towards(b, l, r, a.way)) : of) : 'say which room to stand in'
  const rooms = here.map((q) => roomOf(l, q)?.id)
  const room = r ?? l.rooms.find((q) => q.id === rooms.find(Boolean))
  if (room && a.way) return stood(towards(b, l, room, a.way))
  // the app knows where to stand for one thing by itself, clear of what stands in front of it
  if (lit.length === 1 && lit[0].t !== 'place' && (lit[0].t !== 'leg' || here.length < 2)) return {}
  if (!room || b.grounds) {
    const q = here[0] ?? its[0]
    if (!q?.wall) return q && lit[0].t === 'place' ? stood({ from: [toSite(b, v(q.x, q.y + 2)).x, l.elevation, toSite(b, v(q.x, q.y + 2)).y], to: [toSite(b, q).x, l.elevation + q.h, toSite(b, q).y] }) : {}
    // on the outside of a wall: stood in front of that
    const [s, t] = [toSite(b, v(q.x + Math.cos(q.angle) * 2, q.y + Math.sin(q.angle) * 2)), toSite(b, q)]
    return stood({ from: [s.x, l.elevation, s.y], to: [t.x, l.elevation + Math.max(0.5, q.h), t.y] })
  }
  const inIt = here.filter((_, i) => rooms[i] === room.id)
  const say = some(its.length - inIt.length, its.length, `in ${room.name}, which is where it is seen from`)
  if (!inIt.length) return r ? stood(towards(b, l, room, 'top'), say) : {}
  return stood((inIt.every((q) => q.wall) ? closeTo(b, l, room, inIt, 0.75) : undefined) ?? stoodFor(b, l, room, inIt), say)
}

/** Whether all of it is in sight already, from where something was looked at before. */
export function sees(p: Project, from: Looked | undefined, lit: readonly Lit[]): boolean {
  const its = spotsOf(p, lit)
  if (!from || !its.length) return false
  if (from.mode === '2d') return its.every((q) => q.levelId === from.levelId && Math.abs(q.x - from.x) < from.w * 0.47 && Math.abs(q.y - from.y) < (from.h ?? from.w * 0.5) * 0.47)
  if (from.mode === 'wall') return its.every((q) => q.levelId === from.levelId && !!q.wall && onFace(frame(from.wall), q) === 'front')
  return its.every((q) => {
    const at = levelOf(p, q)
    if (!at || (q.levelId !== from.levelId && !from.whole)) return false
    const s = toSite(at.b, q)
    if (from.mode === '3d') return Math.hypot(s.x - from.to[0], s.y - from.to[2]) < (from.w ?? 4) * 0.42
    const way = (x: number, z: number) => Math.atan2(z - from.eye[2], x - from.eye[0])
    const off = Math.abs(((way(s.x, s.y) - way(from.to[0], from.to[2]) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
    const far = Math.hypot(s.x - from.eye[0], s.y - from.eye[2])
    // through a wall it is not seen
    return off < 0.45 && far > 0.5 && far < 5 && roomOf(at.l, q)?.id === roomForItem(at.l, { ...fromSite(at.b, v(from.eye[0], from.eye[2])), angle: 0 })?.id
  })
}
