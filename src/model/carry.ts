// What goes with a hand-drawn room when its outline is dragged: the doors in
// its walls, what is fixed to them, and — when the whole room is moved — all
// that stands in it.
import { add, centroid, closestOnSeg, dist, hasOwnWalls, norm, pointInPoly, stairCount, stairLayout, stairRise, sub, v } from '../geom/geom'
import { pointKind } from './catalog'
import type { Building, ID, Level, Project, Room, Vec2 } from './types'

type Kind = 'opening' | 'point' | 'board' | 'asset' | 'obs' | 'stair' | 'wall'

export interface Carried {
  /** The outline as it was when the drag began. */
  poly: Vec2[]
  /** Fixed to one of its walls: which, how far along from its first corner, and which way it faced. */
  edges: { t: 'opening' | 'point' | 'board'; id: ID; i: number; at: Vec2; angle: number; half: number }[]
  /** Standing inside. */
  inside: { t: Kind; id: ID; at: Vec2; to?: Vec2 }[]
  /** Corners of hand-drawn cable runs that belong to what is in the room. */
  vias: { id: ID; i: number; at: Vec2 }[]
}

/** Work out what belongs to a room, before it is moved. */
export function carriedBy(p: Project, b: Building, l: Level, room: Room): Carried {
  const poly = room.poly
  const out: Carried = { poly, edges: [], inside: [], vias: [] }
  const n = poly.length
  const others = l.rooms.filter((r) => r.id !== room.id && hasOwnWalls(r))
  /** Another room has a wall of its own at the same place: what faces that room stays with it. */
  const shared = (q: Vec2) => others.some((r) => r.poly.some((a, i) => closestOnSeg(q, a, r.poly[(i + 1) % r.poly.length]).d < 0.06)) || (l.walls ?? []).some((w) => closestOnSeg(q, w.a, w.b).d < 0.06)

  const onEdge = (q: Vec2, angle: number, tol: number, faces: boolean): number => {
    let best = -1
    let square = -1
    for (let i = 0; i < n; i++) {
      const a = poly[i]
      const e = poly[(i + 1) % n]
      if (dist(a, e) < 0.05 || closestOnSeg(q, a, e).d > tol) continue
      const d = norm(sub(e, a))
      // at a corner two walls are as near as each other: it is on the one it faces out of (or runs along)
      const s = Math.abs(faces ? Math.cos(angle) * -d.y + Math.sin(angle) * d.x : Math.cos(angle) * d.x + Math.sin(angle) * d.y)
      if (s > square) {
        square = s
        best = i
      }
    }
    return best
  }

  const held = new Set<ID>()
  if (hasOwnWalls(room)) {
    for (const o of l.openings) {
      const i = onEdge(v(o.x, o.y), o.angle, 0.15, false)
      if (i < 0) continue
      out.edges.push({ t: 'opening', id: o.id, i, at: v(o.x, o.y), angle: o.angle, half: o.width / 2 })
      held.add(o.id)
    }
    const fixed = (t: 'point' | 'board', it: { id: ID; levelId: ID; x: number; y: number; angle: number }) => {
      if (it.levelId !== l.id) return
      const q = v(it.x, it.y)
      const i = onEdge(q, it.angle, 0.06, true)
      if (i < 0) return
      const inward = pointInPoly(v(q.x + Math.cos(it.angle) * 0.12, q.y + Math.sin(it.angle) * 0.12), poly)
      if (!inward && shared(q)) return
      out.edges.push({ t, id: it.id, i, at: q, angle: it.angle, half: 0.05 })
      held.add(it.id)
    }
    for (const pt of p.points) if (pointKind(pt.kind).mount === 'wall') fixed('point', pt)
    for (const bd of p.boards) fixed('board', bd)
  }

  const within = (q: Vec2) => pointInPoly(q, poly)
  const on = (q: Vec2) => within(q) || poly.some((a, i) => closestOnSeg(q, a, poly[(i + 1) % n]).d < 0.02)
  const stand = (t: Kind, id: ID, levelId: ID | undefined, x: number | undefined, y: number | undefined) => {
    if (levelId !== l.id || x === undefined || y === undefined || held.has(id) || !within(v(x, y))) return
    out.inside.push({ t, id, at: v(x, y) })
    held.add(id)
  }
  const walls = (l.walls ?? []).filter((w) => on(w.a) && on(w.b) && within(v((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2)))
  for (const w of walls) out.inside.push({ t: 'wall', id: w.id, at: w.a, to: w.b })
  for (const o of l.openings) if (walls.some((w) => closestOnSeg(v(o.x, o.y), w.a, w.b).d < 0.15)) stand('opening', o.id, l.id, o.x, o.y)
  for (const st of l.stairs ?? []) {
    const c = centroid(stairLayout(st, stairCount(st, stairRise(b, l, st))).outline)
    if (within(c)) out.inside.push({ t: 'stair', id: st.id, at: v(st.x, st.y) })
  }
  for (const pt of p.points) {
    // one fixed to the far side of a wall it shares belongs to the room it faces
    if (pointKind(pt.kind).mount === 'wall' && !within(v(pt.x + Math.cos(pt.angle) * 0.12, pt.y + Math.sin(pt.angle) * 0.12))) continue
    stand('point', pt.id, pt.levelId, pt.x, pt.y)
  }
  for (const bd of p.boards) stand('board', bd.id, bd.levelId, bd.x, bd.y)
  for (const a of p.assets) stand('asset', a.id, a.levelId, a.x, a.y)
  for (const o of p.observations) stand('obs', o.id, o.levelId, o.x, o.y)

  for (const k of p.cables) {
    if (!k.manual || !k.via.length || !(held.has(k.a.id) || held.has(k.b.id))) continue
    const from = k.a.t === 'b' ? p.boards.find((x) => x.id === k.a.id) : p.points.find((x) => x.id === k.a.id)
    if (from?.buildingId !== b.id) continue
    k.via.forEach((q, i) => on(q) && out.vias.push({ id: k.id, i, at: q }))
  }
  return out
}

const itemOf = (p: Project, l: Level, t: Kind, id: ID): { x?: number; y?: number; angle?: number } | undefined => {
  const list: { id: ID }[] = t === 'opening' ? l.openings : t === 'point' ? p.points : t === 'board' ? p.boards : t === 'asset' ? p.assets : t === 'obs' ? p.observations : (l.stairs ?? [])
  return list.find((x) => x.id === id) as { x?: number; y?: number; angle?: number } | undefined
}

/** The whole room has been moved by `by`: everything of its goes too. */
export function carryAll(p: Project, l: Level, c: Carried, by: Vec2) {
  for (const it of [...c.edges, ...c.inside]) {
    if (it.t === 'wall') {
      const w = (l.walls ?? []).find((x) => x.id === it.id)
      const to = (it as Carried['inside'][number]).to
      if (!w || !to) continue
      w.a = add(it.at, by)
      w.b = add(to, by)
      continue
    }
    const x = itemOf(p, l, it.t, it.id)
    if (!x) continue
    x.x = it.at.x + by.x
    x.y = it.at.y + by.y
  }
  for (const q of c.vias) {
    const k = p.cables.find((x) => x.id === q.id)
    if (k?.via[q.i]) k.via[q.i] = add(q.at, by)
  }
}

/**
 * The outline has changed shape: what is fixed to its walls goes with them.
 * Where one end of a wall has stayed put, things keep their distance from it,
 * and are only pushed along when the wall becomes too short for them.
 */
export function carryEdges(p: Project, l: Level, c: Carried, poly: Vec2[]) {
  const n = c.poly.length
  if (poly.length !== n) return
  for (const it of c.edges) {
    const x = itemOf(p, l, it.t, it.id)
    if (!x) continue
    const [a0, b0] = [c.poly[it.i], c.poly[(it.i + 1) % n]]
    const [a1, b1] = [poly[it.i], poly[(it.i + 1) % n]]
    const L0 = dist(a0, b0)
    const L1 = dist(a1, b1)
    if (L1 < 0.05) continue
    const d0 = norm(sub(b0, a0))
    const d1 = norm(sub(b1, a1))
    const rel = sub(it.at, a0)
    const s0 = rel.x * d0.x + rel.y * d0.y
    const off = rel.x * -d0.y + rel.y * d0.x
    const stayA = dist(a0, a1) < 1e-6
    const stayB = dist(b0, b1) < 1e-6
    let s = stayA ? s0 : stayB ? L1 - (L0 - s0) : (s0 / L0) * L1
    // room for all of a door; but nothing is moved that was already closer to the corner than that
    const lo = Math.min(it.half, s0)
    const hi = L1 - Math.min(it.half, L0 - s0)
    s = lo > hi ? L1 / 2 : Math.max(lo, Math.min(hi, s))
    x.x = a1.x + d1.x * s - d1.y * off
    x.y = a1.y + d1.y * s + d1.x * off
    x.angle = it.angle + Math.atan2(d1.y, d1.x) - Math.atan2(d0.y, d0.x)
  }
}
