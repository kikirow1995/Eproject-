// Areas on plan with holes in them: floors with stairwells cut out, the
// footprint of a storey, and the part of a storey that has nothing built over it.

import { difference, intersection, union } from 'polyclip-ts'
import type { Building, Level, Vec2 } from '../model/types'
import { closestOnSeg, insetPoly, levelAbove, pointInPoly, polyArea, stairCount, stairLayout, stairRise } from './geom'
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
    return fromGeom(union(list.map((q) => [ring(q)])))
  } catch {
    return list.map((q) => [q])
  }
}

/** Where two sets of areas overlap. */
export function overlap(a: Region[], b: Region[]): Region[] {
  if (!a.length || !b.length) return []
  try {
    return fromGeom(intersection(toGeom(a), toGeom(b)), 0.002)
  } catch {
    return []
  }
}

/** What is left of some areas once others are taken away. */
export function subtract(from: Region[], take: Region[]): Region[] {
  if (!from.length || !take.length) return from
  try {
    return fromGeom(difference(toGeom(from), toGeom(take)))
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
    return fromGeom(difference([ring(poly)], ...cuts.map((h) => [ring(h)])))
  } catch {
    return [[poly]]
  }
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

/** The openings the stairs on a storey need in whatever is above them. */
export function stairWells(b: Building, l: Level, shrink = 0.02): Vec2[][] {
  const rise = stairRise(b, l)
  return (l.stairs ?? []).map((st) => insetPoly(stairLayout(st, stairCount(st, rise)).outline, shrink))
}

/** The part of a storey with nothing built over it — where a lower roof goes. */
export function uncovered(b: Building, l: Level): Region[] {
  const up = levelAbove(b, l)
  const own = levelFootprint(l)
  if (!up) return own
  // grow what is above a touch, so walls that line up leave no sliver behind
  const above = levelFootprint(up).map((reg) => [insetPoly(reg[0], -0.06)])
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
