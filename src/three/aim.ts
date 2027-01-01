// Where to look from, for something that is asked for in words: a floor from above it, a building from one side, a room as somebody stood in it
// sees it, or something on a wall from in front of that. It is worked out for the shape of the view that it is to be seen in, so that all of what
// was asked for is in it, and as large as can be. Sums only, so that it can be tested.

import { sideOfRoom, wallsOf } from '../ai/where'
import { bbox, centroid, levelPoints, pointInPoly, roomForItem, toSite, v } from '../geom/geom'
import { roomMiddle } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { findOn, floorsOf, isSolid, type Look, type Side, type Which } from '../model/lessons'
import { defaultLayers, type Target } from '../model/store'
import type { Building, ID, Level, Placed, Project, Room, Vec2, Vec3 } from '../model/types'
import type { ViewOpts } from './viewer'
import { placeOf } from './where'

export type V3 = [number, number, number]
export interface Aim {
  mode: ViewOpts['mode']
  /** Stood in front of this, where the app itself would stand to look at it. */
  at?: Target
  /** Else from one place to another, as `shot` has it. */
  from?: V3
  to?: V3
  o: Pick<ViewOpts, 'layers' | 'whole' | 'buildingId' | 'levelId' | 'highlightCables'>
  /** The rooms that are named on it, each with how wide it is, in metres, and what is ringed. */
  names: { text: string; at: Vec3; wide: number }[]
  rings: Target[]
}

/** How much the view takes in from top to bottom: `LENS` in src/three/viewer.ts. */
const TALL = Math.tan((62 * Math.PI) / 360)
/** And how much of that is used, for nothing to be hard against the edge of it. */
const USED = 0.93

type Axis = [number, number, number]
const dot = (a: Axis, b: Axis) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: Axis): Axis => {
  const n = Math.hypot(...a) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}
/** The nearest place that all of these can be seen from, looking along `way`, in a view so many times as wide as it is high. */
export function nearestTo(pts: V3[], way: Axis, wide: number): { from: V3; to: V3 } {
  const f = unit(way)
  const r = unit([-f[2], 0, f[0]])
  const u: Axis = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const [tx, ty] = [TALL * wide * USED, TALL * USED]
  const q = pts.map((p) => ({ x: dot(p, r), y: dot(p, u), z: dot(p, f) }))
  const least = (n: (q: Vec3) => number) => Math.min(...q.map(n))
  // on each side there is a line that the eye cannot be in front of, and the place is where the two of them cross
  const [right, left] = [least((a) => a.z - a.x / tx), least((a) => a.z + a.x / tx)]
  const [up, down] = [least((a) => a.z - a.y / ty), least((a) => a.z + a.y / ty)]
  const z = Math.min((right + left) / 2, (up + down) / 2)
  const [x, y] = [((left - right) * tx) / 2, ((down - up) * ty) / 2]
  const mid = q.reduce((n, a) => n + a.z, 0) / q.length
  const at = (z: number): V3 => [0, 1, 2].map((i) => x * r[i] + y * u[i] + z * f[i]) as V3
  return { from: at(z), to: at(mid) }
}

const high = (pts: Vec2[], b: Building, ys: number[]): V3[] => pts.flatMap((q) => ys.map((y): V3 => [toSite(b, q).x, y, toSite(b, q).y]))
const cablesOf = (p: Project, on: Target[]): ID[] => on.flatMap((t) => (t.t === 'circuit' ? p.cables.filter((c) => c.circuitId === t.id).map((c) => c.id) : []))
const itemOf = (p: Project, t: Target): Placed | undefined => (t.t === 'point' ? p.points : t.t === 'board' ? p.boards : t.t === 'asset' ? p.assets : []).find((x) => x.id === t.id)
const WAY: Record<Side, number> = { bottom: Math.PI / 2, top: -Math.PI / 2, left: Math.PI, right: 0 }

/** Stood close enough in front of what is on a wall to see it well, with all of them in view. Nothing, where that is not in the room, or they are not on the one wall. */
export function closeTo(b: Building, l: Level, r: Room, its: readonly Placed[], wide: number): { from: V3; to: V3 } | undefined {
  const [first] = its
  const n = first && v(Math.cos(first.angle), Math.sin(first.angle))
  if (!n || its.some((x) => Math.cos(x.angle - first.angle) < 0.98 || Math.abs((x.x - first.x) * n.x + (x.y - first.y) * n.y) > 0.3)) return undefined
  const along = its.map((x) => (x.x - first.x) * -n.y + (x.y - first.y) * n.x)
  const hs = its.map((x) => x.h)
  const mid = v(first.x - (n.y * (Math.min(...along) + Math.max(...along))) / 2, first.y + (n.x * (Math.min(...along) + Math.max(...along))) / 2)
  const h = (Math.min(...hs) + Math.max(...hs)) / 2
  const across = Math.max(...along) - Math.min(...along)
  // nearer than an arm's length nobody would stand, and a wall further off than this is seen better from where the app would stand
  for (const back of [1.05, 0.8].map((d) => Math.max(d, (across + 0.5) / (2 * TALL * Math.min(wide, 1.7))))) {
    const at = v(mid.x + n.x * back, mid.y + n.y * back)
    if (!pointInPoly(v(at.x + n.x * 0.15, at.y + n.y * 0.15), r.poly)) continue
    const [s, t] = [toSite(b, at), toSite(b, mid)]
    return { from: [s.x, l.elevation, s.y], to: [t.x, l.elevation + Math.max(h, 0.5), t.y] }
  }
}

/** The outside of a wall is further out than the room is. */
const out = (pts: Vec2[]) => pts.flatMap((q) => [-0.35, 0.35].flatMap((x) => [-0.35, 0.35].map((y) => v(q.x + x, q.y + y))))
/** The whole of a building, from the ground to the top of its roof. */
const allOf = (b: Building): V3[] => high(b.levels.flatMap((x) => out(levelPoints(x))), b, [0, Math.max(roofForm(b)?.top ?? 0, ...b.levels.map((x) => x.elevation + x.height))])
/** The open ground, which has no rooms and no walls of its own: what is laid and stands on it, what has been put out there, and the buildings that it goes round. */
const groundOf = (p: Project, g: Building): V3[] => [
  ...(p.ground ?? []).flatMap((x) => x.pts.map((q): V3 => [q.x, 0, q.y])),
  ...[...p.points, ...p.boards, ...p.assets].filter((x) => x.buildingId === g.id).map((x): V3 => [toSite(g, x).x, x.h, toSite(g, x).y]),
  ...p.buildings.filter((b) => !b.grounds).flatMap(allOf),
]

/** One look of a lesson. What cannot be found is not ringed, and there is always somewhere to look from, but for a building with nothing in it. */
export function aimOf(p: Project, look: Look | undefined, on: Which[] = [], wide = 1.5): Aim | undefined {
  if (!isSolid(look)) return undefined
  const found = on.map((w) => findOn(p, w)).filter((t): t is Target => typeof t !== 'string')
  const at = floorsOf(p, look)
  const place = { building: look.building, floor: look.floor }
  const q = 'room' in look && look.room ? findOn(p, { t: 'room', name: look.room, ...place }) : undefined
  const home = p.buildings.filter((b) => !b.grounds).flatMap((b) => b.levels.map((l) => ({ b, l })))
  const all = typeof at === 'string' ? home : look.building || look.floor ? at : home
  const inRoom = q && typeof q !== 'string' ? all.flatMap(({ b, l }) => l.rooms.filter((r) => r.id === q.id).map((r) => ({ b, l, r })))[0] : undefined
  // with no floor said, it is the one that has the most of what is ringed on it, and else the ground floor
  const has = (l: Level) => found.filter((t) => itemOf(p, t)?.levelId === l.id || l.rooms.some((r) => r.id === t.id)).length
  const best = inRoom ?? [...all].sort((a, b) => has(b.l) - has(a.l) || Math.abs(a.l.elevation) - Math.abs(b.l.elevation))[0]
  if (!best) return undefined
  const { b, l } = best
  const r = inRoom?.r
  const o = { buildingId: b.id, levelId: l.id, highlightCables: cablesOf(p, found) }
  const rings = found.filter((t) => t.t !== 'circuit')
  // seen from one side, the floor of a room is behind the wall in front of it, and the top of it never is
  const named = (rooms: Room[], up = 0.05) => rooms.filter((x) => x.source !== 'zone').map((x) => ({ text: x.name, at: { ...flat(toSite(b, roomMiddle(l, x))), y: l.elevation + up }, wide: bbox(x.poly).maxX - bbox(x.poly).minX }))
  if (look.view === 'room' && r) {
    const layers = { ...defaultLayers, plain: true }
    const its = rings.map((t) => itemOf(p, t)).filter((x): x is Placed => !!x && roomForItem(l, x)?.id === r.id)
    if (look.towards) return { mode: 'walk', ...towards(b, l, r, look.towards), o: { ...o, layers, whole: false }, names: [], rings }
    const near = its.length ? closeTo(b, l, r, its, wide) : undefined
    const first = rings.find((t) => t.t !== 'room')
    return { mode: 'walk', ...(near ?? { at: first ?? { t: 'room', id: r.id } }), o: { ...o, layers, whole: false }, names: [], rings: rings.filter((t) => t.t !== 'room' || t.id !== r.id) }
  }
  // out of doors there is no floor to take the lid off, and what is there is only seen with everything else that is
  const whole = !!b.grounds || (look.view === '3d' && !!look.whole)
  const layers = { ...defaultLayers, plain: true, allLevels: whole, roof: whole, outside: whole, ceilings: whole, obs: false }
  const turn = (b.rotation * Math.PI) / 180
  // and it goes up nearly to the top of the floor
  const tops = l.elevation + l.height * 0.9
  if (look.view === 'plan') {
    const pts = b.grounds ? groundOf(p, b) : high(out(r ? r.poly : levelPoints(l)), b, [l.elevation, tops])
    if (!pts.length) return undefined
    // a hair off the upright, or there is no telling which way up the page is
    return { mode: '3d', ...nearestTo(pts, [-Math.cos(turn + Math.PI / 2) * 0.015, -1, -Math.sin(turn + Math.PI / 2) * 0.015], wide), o: { ...o, layers, whole }, names: named(r ? [r] : l.rooms), rings }
  }
  const from = look.view === '3d' ? (look.from ?? 'bottom') : 'bottom'
  const a = WAY[from] + turn + 0.4
  const up = whole ? 0.55 : 1.35
  const pts = b.grounds ? groundOf(p, b) : whole ? allOf(b) : high(out(levelPoints(l)), b, [l.elevation, tops])
  if (!pts.length) return undefined
  return { mode: '3d', ...nearestTo(pts, [-Math.cos(a), -up, -Math.sin(a)], wide), o: { ...o, layers, whole }, names: whole ? [] : named(l.rooms, l.height * 0.8), rings }
}
const flat = (q: Vec2) => ({ x: q.x, z: q.y })

/** Stood across the room from one of its walls. */
export function towards(b: Building, l: Level, r: Room, way: Side): { from: V3; to: V3 } {
  const bb = bbox(r.poly)
  const wall = wallsOf(r).filter((f) => sideOfRoom(f) === way).sort((q, w) => w.L - q.L)[0]
  const d = { top: v(0, -1), bottom: v(0, 1), left: v(-1, 0), right: v(1, 0) }[way]
  const c = wall ? v((wall.a.x + wall.b.x) / 2, (wall.a.y + wall.b.y) / 2) : centroid(r.poly)
  const deep = Math.abs(d.x) > 0.5 ? bb.maxX - bb.minX : bb.maxY - bb.minY
  // as far back as the room lets somebody stand, on a line straight out from the middle of the wall
  const back = Array.from({ length: 24 }, (_, i) => deep - 0.4 - i * 0.12).find((k) => k > 0.6 && pointInPoly(v(c.x - d.x * k, c.y - d.y * k), r.poly)) ?? 0.6
  const [s, t] = [toSite(b, v(c.x - d.x * back, c.y - d.y * back)), toSite(b, c)]
  return { from: [s.x, l.elevation, s.y], to: [t.x, l.elevation + 1.15, t.y] }
}

/** Where something is seen, as something to put a ring round: its shape on the floor, or its middle and how far round it a ring goes. */
export type Ring = { t: Target; poly: Vec2[] } | { t: Target; x: number; y: number; r: number }
/** What a view has to say of itself for that: where a place is on it, and how large a metre is there. */
export interface Eye {
  at(place: Vec3): Vec2 | undefined
  metre(place: Vec3): number
}
const ROUND: Partial<Record<Target['t'], number>> = { point: 0.13, board: 0.3, asset: 0.4, opening: 0.55, stair: 0.7 }
export function ringsOn(p: Project, eye: Eye, on: Target[]): Ring[] {
  return on.flatMap((t): Ring[] => {
    if (t.t === 'room') {
      const poly = p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms.filter((r) => r.id === t.id).map((r) => r.poly.map((q) => eye.at({ ...flat(toSite(b, q)), y: l.elevation + 0.03 })))))[0]
      return poly?.every(Boolean) ? [{ t, poly: poly as Vec2[] }] : []
    }
    const at = placeOf(p, t)?.pos
    const seen = at && eye.at(at)
    if (!at || !seen) return []
    return [{ t, ...seen, r: Math.max(15, Math.min(90, eye.metre(at) * (ROUND[t.t] ?? 0.3) * 1.35)) }]
  })
}
