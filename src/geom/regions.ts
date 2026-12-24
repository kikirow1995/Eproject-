// Areas on plan with holes in them: floors with stairwells cut out, the
// footprint of a storey, and the part of a storey that has nothing built over it.

import { difference, intersection, union } from 'polyclip-ts'
import type { Building, Level, Room, Vec2 } from '../model/types'
import { bbox, closestOnSeg, insetPoly, levelAbove, pointInPoly, polyArea, stairCount, stairLayout, stairRise } from './geom'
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
type Shape = Ring[][]
const snapped = (g: Shape, to: number): Shape => g.map((poly) => poly.map((r) => r.map(([x, y]) => [Math.round(x / to) * to, Math.round(y / to) * to] as [number, number])))

/**
 * One shape cut by, or joined to, others. Corners that are all but the same trip the cutting up — the slopes of a
 * hipped roof meeting along a hip, each worked out on its own — so if it cannot be done with them as they are,
 * it is done again with each put on the nearest hundredth of a millimetre, and then the nearest half.
 */
function cutting(work: (first: Shape, ...rest: Shape[]) => Shape, first: Shape, ...rest: Shape[]): Shape {
  for (const to of [0, 1e-5]) {
    try {
      return to ? work(snapped(first, to), ...rest.map((g) => snapped(g, to))) : work(first, ...rest)
    } catch {
      // on to the next way of doing it
    }
  }
  return work(snapped(first, 5e-4), ...rest.map((g) => snapped(g, 5e-4)))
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
    return fromGeom(cutting(union, list.map((q) => [ring(q)])))
  } catch {
    return list.map((q) => [q])
  }
}

/** Where two sets of areas overlap. */
export function overlap(a: Region[], b: Region[]): Region[] {
  if (!a.length || !b.length) return []
  try {
    return fromGeom(cutting(intersection, toGeom(a), toGeom(b)), 0.002)
  } catch {
    return []
  }
}

/** What is left of some areas once others are taken away. */
export function subtract(from: Region[], take: Region[]): Region[] {
  if (!from.length || !take.length) return from
  try {
    return fromGeom(cutting(difference, toGeom(from), toGeom(take)))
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
    return fromGeom(cutting(difference, [[ring(poly)]], ...cuts.map((h) => [[ring(h)]])))
  } catch {
    return [[poly]]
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
  return kept(prints, l, () => merge(enclosedRooms(l).map((r) => r.poly)))
}

const floors = new WeakMap<Level, Map<string, number>>()
/** The floor of a room, m². What is also a smaller room within it is that room's: a bathroom in the corner of a bedroom is counted once. */
export function floorArea(l: Level, r: Room): number {
  const work = () => {
    const area = Math.abs(polyArea(r.poly))
    if (r.open || r.source === 'zone') return area
    const bb = bbox(r.poly)
    const within = enclosedRooms(l).filter((x) => {
      if (x.id === r.id || Math.abs(polyArea(x.poly)) > area - 0.01) return false
      const o = bbox(x.poly)
      return Math.min(bb.maxX, o.maxX) - Math.max(bb.minX, o.minX) > 0.01 && Math.min(bb.maxY, o.maxY) - Math.max(bb.minY, o.minY) > 0.01
    })
    return within.length
      ? regionArea(
          subtract(
            [[r.poly]],
            within.map((x) => [x.poly]),
          ),
        )
      : area
  }
  const seen = kept(floors, l, () => new Map<string, number>())
  if (!seen.has(r.id)) seen.set(r.id, work())
  return seen.get(r.id)!
}

/** The openings the stairs on a storey need in whatever is above them. */
export function stairWells(b: Building, l: Level, shrink = 0.02): Vec2[][] {
  return (l.stairs ?? []).map((st) => insetPoly(stairLayout(st, stairCount(st, stairRise(b, l, st))).outline, shrink))
}

/** The part of a storey with nothing built over it — where a lower roof goes. */
export function uncovered(b: Building, l: Level): Region[] {
  const up = levelAbove(b, l)
  const own = levelFootprint(l)
  if (!up) return own
  // grow what is above a touch, so walls that line up leave no sliver behind. A hole in it, a lightwell or a courtyard, is open to the sky
  const above = levelFootprint(up).map((reg) => [insetPoly(reg[0], -0.06), ...reg.slice(1).filter((h) => regionArea([[h]]) > 0.6).map((h) => insetPoly(h, 0.06))])
  return subtract(own, above).filter((reg) => regionArea([reg]) > 0.6)
}

/** Whether a place on a storey has floor under it: in one of its rooms, or within a stride of one. */
export function onFloor(l: Level, p: Vec2, slack = 0.3): boolean {
  for (const r of l.rooms) {
    if (r.poly.length < 3) continue
    if (pointInPoly(p, r.poly)) return true
    for (let i = 0; i < r.poly.length; i++) if (closestOnSeg(p, r.poly[i], r.poly[(i + 1) % r.poly.length]).d <= slack) return true
  }
  return false
}
