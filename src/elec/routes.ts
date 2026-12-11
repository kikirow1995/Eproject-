// World positions and modelled cable routes.
//
// World coordinates: x/z are site plan coordinates (metres), y is height above
// site datum. A cable route rises (or drops) vertically from each accessory to
// a horizontal running plane — ceiling void, floor void or trench — and runs
// square to the building, which is how cables are normally installed and gives
// a realistic length for design and for expected test readings.

import { dist3, fromSite, toSite, v } from '../geom/geom'
import { pointKind } from '../model/catalog'
import type { Board, Building, Cable, Circuit, ID, Level, NodeRef, Placed, Point, Project, RouteMode, Vec3 } from '../model/types'

export function findLevel(p: Project, buildingId: ID, levelId: ID): { b: Building; l: Level } | undefined {
  const b = p.buildings.find((x) => x.id === buildingId)
  const l = b?.levels.find((x) => x.id === levelId)
  return b && l ? { b, l } : undefined
}

export function worldPos(p: Project, it: Placed): Vec3 {
  const loc = findLevel(p, it.buildingId, it.levelId)
  if (!loc) return { x: it.x, y: it.h, z: it.y }
  const s = toSite(loc.b, v(it.x, it.y))
  return { x: s.x, y: loc.l.elevation + it.h, z: s.y }
}

export const nodeKey = (n: NodeRef) => `${n.t}:${n.id}`

export function nodeItem(p: Project, n: NodeRef): Board | Point | undefined {
  return n.t === 'b' ? p.boards.find((b) => b.id === n.id) : p.points.find((x) => x.id === n.id)
}

export function nodeName(p: Project, n: NodeRef): string {
  const it = nodeItem(p, n)
  if (!it) return '—'
  if (n.t === 'b') return (it as Board).name
  const pt = it as Point
  return pt.label || pointKind(pt.kind).label
}

function isCeiling(it: Board | Point): boolean {
  return 'kind' in it && typeof it.kind === 'string' && pointKind(it.kind).mount === 'ceiling' && !('ways' in it)
}

export function resolveRoute(p: Project, cable: Cable, circuit: Circuit | undefined, a: Board | Point, b: Board | Point): Exclude<RouteMode, 'auto'> {
  if (cable.route !== 'auto') return cable.route
  if (circuit && circuit.route !== 'auto') return circuit.route
  if (a.buildingId !== b.buildingId) return 'buried'
  if (isCeiling(a) || isCeiling(b)) return 'ceiling'
  const bld = p.buildings.find((x) => x.id === a.buildingId)
  const la = bld?.levels.find((l) => l.id === a.levelId)
  const lb = bld?.levels.find((l) => l.id === b.levelId)
  if (!bld || !la || !lb) return 'ceiling'
  const upper = la.elevation >= lb.elevation ? la : lb
  const lowest = bld.levels.reduce((m, l) => (l.elevation < m.elevation ? l : m), bld.levels[0])
  // Upper storeys are normally wired in the floor void below them.
  return upper.id === lowest.id ? 'ceiling' : 'floor'
}

/** Polyline of a cable in world coordinates. */
export function cablePath(p: Project, cable: Cable, circuit?: Circuit): Vec3[] {
  const a = nodeItem(p, cable.a)
  const b = nodeItem(p, cable.b)
  if (!a || !b) return []
  const A = worldPos(p, a)
  const B = worldPos(p, b)
  const mode = resolveRoute(p, cable, circuit, a, b)
  const la = findLevel(p, a.buildingId, a.levelId)
  const lb = findLevel(p, b.buildingId, b.levelId)
  if (!la || !lb) return [A, B]

  if (mode === 'direct') {
    const pts: Vec3[] = [A]
    for (const w of cable.via) {
      const s = toSite(la.b, w)
      pts.push({ x: s.x, y: (A.y + B.y) / 2, z: s.y })
    }
    pts.push(B)
    return pts
  }

  const upper = la.l.elevation >= lb.l.elevation ? la.l : lb.l
  let planeY: number
  if (mode === 'ceiling') planeY = upper.elevation + upper.height + 0.08
  else if (mode === 'floor') planeY = upper.elevation - 0.08
  else planeY = Math.min(la.l.elevation, lb.l.elevation, 0) - 0.5

  const pts: Vec3[] = [A]
  const push = (q: Vec3) => {
    const last = pts[pts.length - 1]
    if (dist3(last, q) > 0.01) pts.push(q)
  }
  push({ x: A.x, y: planeY, z: A.z })

  // Horizontal run: square to building A where both ends share a building.
  const sameBuilding = a.buildingId === b.buildingId
  const stops = [v(a.x, a.y), ...cable.via, sameBuilding ? v(b.x, b.y) : fromSite(la.b, v(B.x, B.z))]
  for (let i = 0; i < stops.length - 1; i++) {
    const s = stops[i]
    const e = stops[i + 1]
    const dx = Math.abs(e.x - s.x)
    const dy = Math.abs(e.y - s.y)
    if (sameBuilding && dx > 0.05 && dy > 0.05) {
      const corner = dx >= dy ? v(e.x, s.y) : v(s.x, e.y)
      const cw = toSite(la.b, corner)
      push({ x: cw.x, y: planeY, z: cw.y })
    }
    const ew = toSite(la.b, e)
    push({ x: ew.x, y: planeY, z: ew.y })
  }
  push(B)
  return pts
}

export function pathLength(pts: Vec3[]): number {
  let L = 0
  for (let i = 1; i < pts.length; i++) L += dist3(pts[i - 1], pts[i])
  return L
}

/** Installed length of a cable in metres, including the project slack allowance. */
export function cableLength(p: Project, cable: Cable, circuit?: Circuit): number {
  if (cable.lengthOverride !== undefined && cable.lengthOverride > 0) return cable.lengthOverride
  return pathLength(cablePath(p, cable, circuit)) * (1 + (p.slackPct ?? 0) / 100)
}
