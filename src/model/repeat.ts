// More of the same along a wall: a row of sockets over a bench, or data points
// round an office, at an even spacing from one that is there already.

import { findLevel } from '../elec/routes'
import { v } from '../geom/geom'
import { addPoint } from './ops'
import { placeAuto } from './auto'
import { pointKind } from './catalog'
import { faceAngle, faceFor, frame, fromFace, onFace, toFace } from './faces'
import { openingAt } from './openings'
import type { ID, Point, Project, Vec2 } from './types'

export type Way = 'left' | 'right' | 'both'

/** How near the end of the wall, or to something at the same height, one is still put. */
const END = 0.1
const CLEAR = 0.12

/** Where more of an item would go along its wall, nearest to it first. Doors, windows and what is there already are stepped over. */
export function repeatPlaces(p: Project, pt: Point, gap: number, way: Way): Vec2[] {
  const l = findLevel(p, pt.buildingId, pt.levelId)?.l
  if (!l || !(gap >= 0.05) || pointKind(pt.kind).mount !== 'wall') return []
  const face = faceFor(l, pt)
  if (!face) return []
  const f = frame(face)
  if (onFace(f, pt) !== 'front') return []
  const { s } = toFace(f, v(pt.x, pt.y))
  const there = [...p.points, ...p.boards]
    .filter((x) => x.levelId === l.id && Math.abs(x.h - pt.h) < CLEAR && onFace(f, x) === 'front')
    .map((x) => toFace(f, v(x.x, x.y)).s)
  const out: Vec2[] = []
  for (let n = 1; n * gap < f.L; n++)
    for (const side of [way !== 'left' && 1, way !== 'right' && -1]) {
      if (!side) continue
      const at = s + side * n * gap
      if (at < END - 1e-6 || at > f.L - END + 1e-6 || there.some((x) => Math.abs(x - at) < CLEAR)) continue
      const q = fromFace(f, at)
      if (openingAt(l, q, pt.h)) continue
      out.push(v(Math.round(q.x * 1000) / 1000, Math.round(q.y * 1000) / 1000))
    }
  return out
}

/** Put in as many as are asked for, each wired like anything else that is placed. */
export function repeatPoint(p: Project, id: ID, gap: number, way: Way, count: number, wire: boolean): number {
  const pt = p.points.find((x) => x.id === id)
  const l = pt && findLevel(p, pt.buildingId, pt.levelId)?.l
  const face = pt && l && faceFor(l, pt)
  if (!pt || !face) return 0
  const { kind, buildingId, levelId, h } = pt
  const angle = faceAngle(frame(face))
  const places = repeatPlaces(p, pt, gap, way).slice(0, count)
  for (const q of places) {
    const at = { buildingId, levelId, x: q.x, y: q.y, h, angle }
    if (wire) placeAuto(p, kind, at)
    else addPoint(p, kind, at)
  }
  return places.length
}
