// Areas on plan with holes in them: floors with stairwells cut out, the
// footprint of a storey, and the part of a storey that has nothing built over it.

import { difference, intersection, union } from 'polyclip-ts'
import type { Building, Level, Room, Vec2 } from '../model/types'
import { bbox, clearMiddle, closestOnSeg, dist, insetPoly, isYard, levelAbove, pointInPoly, polyArea, rectPoly, v } from './geom'
import { kept } from './still'

/** One piece of floor: its outline first, then any holes in it. */
export type Region = Vec2[][]

type Ring = [number, number][]

const ring = (poly: Vec2[]): Ring => {
  const r = poly.map((q) => [q.x, q.y] as [number, number])
  if (r.length) r.push([r[0][0], r[0][1]])
  return r
}
const unring = (r: Ring): Vec2[] => {
  const out = r.map(([x, y]) => ({ x, y }))
  const a = out[0]
  const b = out[out.length - 1]
  if (out.length > 1 && Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) out.pop()
  return out
}
const toGeom = (regions: Region[]) => regions.map((reg) => reg.map(ring))
export type Shape = Ring[][]

const WORK = { join: union, cut: difference, cross: intersection }
/** What each lot of shapes has come to: those asked for lately, and those before them. */
let lately = new Map<string, Shape>()
let before = new Map<string, Shape>()
/** How many letters of corners are held in the first of the two, and how many it takes to start another. */
let held = 0
const HOLD = 300_000
/** Shapes that could not be done. */
const CANNOT: Shape = []

/**
 * Shapes cut or joined. That is far slower than anything else there is to work out about a drawing, and most of what is done to a
 * building — a door moved, a room named, one of its corners pulled out — leaves nearly all of its shapes as they were. So what they
 * come to is remembered, by their corners and nothing else: it holds however the drawing came to have them.
 * What is given back is to be read, never changed.
 */
export function shaped(how: keyof typeof WORK, first: Shape, ...rest: Shape[]): Shape {
  const key = how + JSON.stringify([first, ...rest])
  let out = lately.get(key) ?? before.get(key)
  if (!out) {
    try {
      out = WORK[how](first, ...rest)
    } catch {
      out = CANNOT
    }
  }
  if (!lately.has(key)) {
    if (held > HOLD) [before, lately, held] = [lately, new Map(), 0]
    lately.set(key, out)
    held += key.length
  }
  if (out === CANNOT) throw new Error('These shapes cannot be cut')
  return out
}

const snapped = (g: Shape, to: number): Shape => g.map((poly) => poly.map((r) => r.map(([x, y]) => [Math.round(x / to) * to, Math.round(y / to) * to] as [number, number])))

/**
 * One shape cut by, or joined to, others. Corners that are all but the same trip the cutting up — the slopes of a
 * hipped roof meeting along a hip, each worked out on its own — so if it cannot be done with them as they are,
 * it is done again with each put on the nearest hundredth of a millimetre, and then the nearest half.
 */
function cutting(how: keyof typeof WORK, first: Shape, ...rest: Shape[]): Shape {
  for (const to of [0, 1e-5]) {
    try {
      return to ? shaped(how, snapped(first, to), ...rest.map((g) => snapped(g, to))) : shaped(how, first, ...rest)
    } catch {
      // on to the next way of doing it
    }
  }
  return shaped(how, snapped(first, 5e-4), ...rest.map((g) => snapped(g, 5e-4)))
}
const fromGeom = (g: Ring[][], minArea = 0.01): Region[] =>
  g
    .map((poly) => poly.map(unring).filter((r) => r.length >= 3))
    .filter((reg) => reg.length > 0 && Math.abs(polyArea(reg[0])) > minArea)
    .map((reg) => [reg[0], ...reg.slice(1).filter((h) => Math.abs(polyArea(h)) > 0.002)])

const usable = (poly: Vec2[]) => poly.length >= 3 && Math.abs(polyArea(poly)) > 1e-4

/** Several outlines merged into the area they cover between them. */
export function merge(polys: Vec2[][]): Region[] {
  const list = polys.filter(usable)
  if (!list.length) return []
  try {
    return fromGeom(cutting('join', list.map((q) => [ring(q)])))
  } catch {
    return list.map((q) => [q])
  }
}

/** Where two sets of areas overlap. */
export function overlap(a: Region[], b: Region[]): Region[] {
  if (!a.length || !b.length) return []
  try {
    return fromGeom(cutting('cross', toGeom(a), toGeom(b)), 0.002)
  } catch {
    return []
  }
}

/** What is left of some areas once others are taken away. */
export function subtract(from: Region[], take: Region[]): Region[] {
  if (!from.length || !take.length) return from
  try {
    return fromGeom(cutting('cut', toGeom(from), toGeom(take)))
  } catch {
    return from
  }
}

/** An outline with openings cut out of it, wherever they fall: inside, across an edge or over a corner. */
export function cutOut(poly: Vec2[], holes: Vec2[][]): Region[] {
  if (!usable(poly)) return []
  const cuts = holes.filter(usable)
  if (!cuts.length) return [[poly]]
  try {
    return fromGeom(cutting('cut', [[ring(poly)]], ...cuts.map((h) => [[ring(h)]])))
  } catch {
    return [[poly]]
  }
}

/** An outline without the corners it goes straight on at, and without steps in it too small to see. */
export const straightened = (poly: Vec2[]): Vec2[] => {
  let out = poly.filter((q, i) => dist(q, poly[(i + poly.length - 1) % poly.length]) > 0.005)
  for (let n = 0; n < out.length && out.length > 3; ) {
    const [a, b] = [out[(n + out.length - 1) % out.length], out[(n + 1) % out.length]]
    if (closestOnSeg(out[n], a, b).d < 0.004) out = out.filter((_, i) => i !== n)
    else n++
  }
  return out
}

/**
 * Areas taken out by so much all round (or in, for less than nothing), with square corners. However tight it is anywhere:
 * a gap that closes up on the way out is filled, and a neck too thin for it on the way in is gone.
 */
export function moved(area: Region[], d: number): Region[] {
  if (Math.abs(d) < 1e-6 || !area.length) return area
  const strips: Vec2[][] = []
  for (const reg of area)
    reg.forEach((ring, k) => {
      // which side of each edge the strip goes on
      const s = Math.sign(polyArea(ring)) * (k ? -1 : 1) * d
      const sides = ring.map((a, i) => {
        const c = ring[(i + 1) % ring.length]
        const L = Math.max(1e-9, dist(a, c))
        return { x: ((c.y - a.y) / L) * s, y: (-(c.x - a.x) / L) * s }
      })
      ring.forEach((p, i) => {
        const c = ring[(i + 1) % ring.length]
        const [m, n] = [sides[(i + ring.length - 1) % ring.length], sides[i]]
        strips.push([p, c, { x: c.x + n.x, y: c.y + n.y }, { x: p.x + n.x, y: p.y + n.y }])
        // the corner between it and the one before, where they leave one open: no further than a very sharp one would need
        if ((m.x * n.y - m.y * n.x) * s <= 1e-9) return
        const by = 1 + (m.x * n.x + m.y * n.y) / (d * d)
        const tip = by > 0.06 ? [{ x: p.x + (m.x + n.x) / by, y: p.y + (m.y + n.y) / by }] : []
        strips.push([p, { x: p.x + m.x, y: p.y + m.y }, ...tip, { x: p.x + n.x, y: p.y + n.y }])
      })
    })
  try {
    const [whole, parts] = [toGeom(area), strips.filter((q) => Math.abs(polyArea(q)) > 1e-9).map((q) => [[ring(q)]] as Shape)]
    const out = fromGeom(cutting(d > 0 ? 'join' : 'cut', whole, ...parts))
    return out.map((reg) => reg.map((r) => straightened(r.map((q) => ({ x: Math.round(q.x * 1e4) / 1e4, y: Math.round(q.y * 1e4) / 1e4 })))).filter((r) => r.length > 2))
  } catch {
    return area.map((reg) => [insetPoly(reg[0], -d), ...reg.slice(1)])
  }
}

/** A piece of floor with a hole in it — a house round a courtyard — as outlines with none: cut across at the middle of the hole, the shorter way. */
export function inPieces(reg: Region): Vec2[][] {
  if (reg.length < 2) return reg
  const [o, h] = [bbox(reg[0]), bbox(reg[1])]
  const across = o.maxY - o.minY - (h.maxY - h.minY) <= o.maxX - o.minX - (h.maxX - h.minX)
  const [x, y] = [(h.minX + h.maxX) / 2, (h.minY + h.maxY) / 2]
  const box = (x0: number, y0: number, x1: number, y1: number): Region => [[{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]]
  const halves = across ? [box(o.minX - 1, o.minY - 1, x, o.maxY + 1), box(x, o.minY - 1, o.maxX + 1, o.maxY + 1)] : [box(o.minX - 1, o.minY - 1, o.maxX + 1, y), box(o.minX - 1, y, o.maxX + 1, o.maxY + 1)]
  const out = halves.flatMap((half) => overlap([reg], [half]))
  // each cut leaves a hole less than there was
  return out.length && out.every((r) => r.length < reg.length) ? out.flatMap(inPieces) : [reg[0]]
}

export const regionArea = (regions: Region[]) => regions.reduce((s, reg) => s + Math.abs(polyArea(reg[0])) - reg.slice(1).reduce((t, h) => t + Math.abs(polyArea(h)), 0), 0)

export function inRegions(p: Vec2, regions: Region[]): boolean {
  return regions.some((reg) => pointInPoly(p, reg[0]) && !reg.slice(1).some((h) => pointInPoly(p, h)))
}

/** The rooms of a storey that are properly indoors: closed in, not just a labelled patch. */
export const enclosedRooms = (l: Level) => l.rooms.filter((r) => !r.open && r.source !== 'zone' && r.poly.length >= 3)

const prints = new WeakMap<Level, Region[]>()
/** The indoor area of a storey as one shape. */
export function levelFootprint(l: Level): Region[] {
  return kept(prints, l, () => subtract(merge(enclosedRooms(l).map((r) => r.poly)), l.rooms.filter((r) => isYard(l.rooms, r)).map((r) => [r.poly])))
}

const areas = new WeakMap<Level, Region[]>()
/** The indoor area of a storey as it is built: rooms that were drawn a hand's breadth apart are the one building, with no gap between them. */
export function builtArea(l: Level): Region[] {
  return kept(areas, l, () => {
    const own = levelFootprint(l)
    return own.length === 1 && own[0].length === 1 && own[0][0].length <= 4 ? own : moved(moved(own, 0.15), -0.15)
  })
}

/** The smaller closed-in rooms that take up some of the floor of a bigger one: a cupboard in its corner, or an office or a courtyard in the middle of it. Of two the same size, the one drawn first. */
export function roomsIn(rooms: Room[], r: Room): Room[] {
  if (r.open || r.source === 'zone' || r.poly.length < 3) return []
  const area = Math.abs(polyArea(r.poly))
  const bb = bbox(r.poly)
  const own = rooms.findIndex((x) => x.id === r.id)
  return rooms.filter((x, i) => {
    if (i === own || (x.open && !isYard(rooms, x)) || x.source === 'zone' || x.poly.length < 3) return false
    const size = Math.abs(polyArea(x.poly))
    if (size > area || (size === area && i > own)) return false
    const o = bbox(x.poly)
    return Math.min(bb.maxX, o.maxX) - Math.max(bb.minX, o.minX) > 0.01 && Math.min(bb.maxY, o.maxY) - Math.max(bb.minY, o.minY) > 0.01
  })
}

const floors = new WeakMap<Level, Map<string, Region[]>>()
/** The floor that is a room's own. What is also a smaller room within it is that room's: each bit of floor is in one room, and only one. */
export function roomFloor(l: Level, r: Room): Region[] {
  const seen = kept(floors, l, () => new Map<string, Region[]>())
  if (!seen.has(r.id)) {
    const within = roomsIn(l.rooms, r)
    seen.set(r.id, within.length ? subtract([[r.poly]], within.map((x) => [x.poly])) : [[r.poly]])
  }
  return seen.get(r.id)!
}
/** The size of it, m²: a bathroom in the corner of a bedroom is counted once. */
export const floorArea = (l: Level, r: Room): number => regionArea(roomFloor(l, r))
/** The middle of a room, or as near that as its own floor goes where another room stands there. */
export const roomMiddle = (l: Level, r: Room): Vec2 => clearMiddle(r.poly, roomsIn(l.rooms, r).map((x) => x.poly))

/** The part of a storey with nothing built over it — where a lower roof goes. */
export function uncovered(b: Building, l: Level): Region[] {
  const up = levelAbove(b, l)
  const own = builtArea(l)
  if (!up) return own
  // grow what is above a touch, so walls that line up leave no sliver behind. A hole in it, a lightwell or a courtyard, is open to the sky
  const above = builtArea(up).map((reg) => [reg[0], ...reg.slice(1).filter((h) => regionArea([[h]]) > 0.6)])
  return subtract(own, moved(above, 0.06)).filter((reg) => regionArea([reg]) > 0.6)
}

const opens = new WeakMap<Level, { floor?: Vec2[] }>()
/** The floor of a storey where areas have been marked out and nothing is closed in: one that goes under them all, and a little further. */
export const openFloor = (l: Level): Vec2[] | undefined =>
  kept(opens, l, () => {
    const pts = enclosedRooms(l).length ? [] : l.rooms.filter((r) => r.source === 'zone' && r.type !== 'outdoor').flatMap((r) => r.poly)
    if (!pts.length) return {}
    const o = bbox(pts)
    return { floor: rectPoly(v(o.minX - 0.8, o.minY - 0.8), v(o.maxX + 0.8, o.maxY + 0.8)) }
  }).floor

/** Whether a place on a storey has floor under it: in one of its rooms, or within a stride of one. */
export function onFloor(l: Level, p: Vec2, slack = 0.3): boolean {
  const open = openFloor(l)
  if (open && pointInPoly(p, open)) return true
  for (const r of l.rooms) {
    if (r.poly.length < 3) continue
    if (pointInPoly(p, r.poly)) return true
    for (let i = 0; i < r.poly.length; i++) if (closestOnSeg(p, r.poly[i], r.poly[(i + 1) % r.poly.length]).d <= slack) return true
  }
  return false
}
