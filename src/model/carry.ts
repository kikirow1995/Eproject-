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

/** What is fixed to a wall, and where along it. */
interface Fixed {
  t: 'opening' | 'point' | 'board'
  id: ID
  at: Vec2
  angle: number
  half: number
}

/**
 * A wall has gone from `a0`–`b0` to `a1`–`b1`: what is fixed to it goes too.
 * Where one end has stayed put, things keep their distance from it, and are only
 * pushed along when the wall becomes too short for them.
 */
function follow(p: Project, l: Level, it: Fixed, a0: Vec2, b0: Vec2, a1: Vec2, b1: Vec2) {
  const x = itemOf(p, l, it.t, it.id)
  if (!x) return
  const L0 = dist(a0, b0)
  const L1 = dist(a1, b1)
  if (L0 < 0.05 || L1 < 0.05) return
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

/** The outline of a hand-drawn room has changed shape: what is fixed to its walls goes with them. */
export function carryEdges(p: Project, l: Level, c: Carried, poly: Vec2[]) {
  const n = c.poly.length
  if (poly.length !== n) return
  for (const it of c.edges) follow(p, l, it, c.poly[it.i], c.poly[(it.i + 1) % n], poly[it.i], poly[(it.i + 1) % n])
}

// ───────────────────────── Walls drawn one by one ─────────────────────────

/** Ends of walls this close together are one corner. */
const JOINED = 0.012

type End = 'a' | 'b'

/** Walls taken hold of, and all that has to go with them, as it was when they were. */
export interface Held {
  /** Every wall with an end in hand, or resting on one that has. */
  walls: { id: ID; a: Vec2; b: Vec2 }[]
  /** The corners in hand: which wall ends meet at each. */
  corners: { at: Vec2; ends: { id: ID; end: End }[] }[]
  /** Wall ends that butt into another wall part-way along, and which: a partition goes with the wall it stops against. */
  rests: { id: ID; end: End; on: { id: ID; a: Vec2; b: Vec2 } }[]
  fixed: (Fixed & { wall: ID })[]
}

/** Take hold of the walls that meet at each of these corners. */
export function holdWalls(p: Project, l: Level, at: Vec2[]): Held {
  const all = l.walls ?? []
  const corners: Held['corners'] = at.map((q) => ({ at: { ...q }, ends: [] }))
  for (const c of corners)
    for (const w of all) {
      if (dist(w.a, c.at) < JOINED) c.ends.push({ id: w.id, end: 'a' })
      else if (dist(w.b, c.at) < JOINED) c.ends.push({ id: w.id, end: 'b' })
    }
  const inHand = new Set(corners.flatMap((c) => c.ends.map((e) => e.id)))
  const rests: Held['rests'] = []
  for (const w of all)
    for (const end of ['a', 'b'] as const)
      for (const on of all) {
        // only where one of the two is on the move
        if (on === w || (!inHand.has(on.id) && !inHand.has(w.id))) continue
        if (dist(w[end], on.a) < JOINED || dist(w[end], on.b) < JOINED || closestOnSeg(w[end], on.a, on.b).d > JOINED) continue
        rests.push({ id: w.id, end, on: { id: on.id, a: { ...on.a }, b: { ...on.b } } })
        break
      }
  const goes = new Set([...inHand, ...rests.filter((r) => inHand.has(r.on.id)).map((r) => r.id)])

  // each thing is on one wall only: at a corner or a T, the one it faces out of (or runs along)
  const fixed: Held['fixed'] = []
  const find = (t: Fixed['t'], id: ID, q: Vec2, angle: number, tol: number, half: number) => {
    let best: ID | undefined
    let square = 0.5
    for (const w of all) {
      if (dist(w.a, w.b) < 0.05 || closestOnSeg(q, w.a, w.b).d > tol) continue
      const d = norm(sub(w.b, w.a))
      const s = Math.abs(t === 'opening' ? Math.cos(angle) * d.x + Math.sin(angle) * d.y : Math.cos(angle) * -d.y + Math.sin(angle) * d.x)
      if (s > square + 1e-6) {
        square = s
        best = w.id
      }
    }
    if (best && goes.has(best)) fixed.push({ t, id, at: { ...q }, angle, half, wall: best })
  }
  for (const o of l.openings) find('opening', o.id, v(o.x, o.y), o.angle, 0.15, o.width / 2)
  for (const pt of p.points) if (pt.levelId === l.id && pointKind(pt.kind).mount === 'wall') find('point', pt.id, v(pt.x, pt.y), pt.angle, 0.06, 0.05)
  for (const bd of p.boards) if (bd.levelId === l.id) find('board', bd.id, v(bd.x, bd.y), bd.angle, 0.06, 0.05)

  return { walls: all.filter((w) => goes.has(w.id)).map((w) => ({ id: w.id, a: { ...w.a }, b: { ...w.b } })), corners, rests, fixed }
}

/** Where a line through `q` in the direction `d` crosses the line of `a`–`b`: how far along that is (0 at a, 1 at b). */
function crossing(q: Vec2, d: Vec2, a: Vec2, b: Vec2): { at: Vec2; t: number } | undefined {
  const e = sub(b, a)
  const L = Math.hypot(e.x, e.y)
  const det = d.x * e.y - d.y * e.x
  // as good as in line with it: they never properly meet
  if (L < 0.05 || Math.abs(det) < L * 0.17) return undefined
  const r = sub(a, q)
  const s = (r.x * e.y - r.y * e.x) / det
  const t = (r.x * d.y - r.y * d.x) / det
  return { at: v(q.x + d.x * s, q.y + d.y * s), t }
}

/**
 * Put the corners in hand somewhere new. Partitions that stop against a wall that
 * moves grow or shrink to stay against it, and doors and fittings go with their
 * walls. With `slide`, the ends of a wall being moved bodily that stop against
 * another wall stay against that one.
 */
export function moveWalls(p: Project, l: Level, h: Held, to: Vec2[], slide = false) {
  const was = new Map(h.walls.map((w) => [w.id, w]))
  const now = new Map(h.walls.map((w) => [w.id, { a: { ...w.a }, b: { ...w.b } }]))
  const inHand = new Set<string>()
  h.corners.forEach((c, i) => {
    for (const e of c.ends) {
      now.get(e.id)![e.end] = { ...to[i] }
      inHand.add(e.id + e.end)
    }
  })
  const other = (end: End): End => (end === 'a' ? 'b' : 'a')
  const along = (id: ID) => norm(sub(was.get(id)!.b, was.get(id)!.a))
  if (slide)
    for (const c of h.corners)
      for (const r of h.rests) {
        // the wall itself, both of whose ends are in hand, says where its corner goes; what joins it there follows
        if (was.has(r.on.id) || !c.ends.some((e) => e.id === r.id && e.end === r.end) || !inHand.has(r.id + other(r.end))) continue
        const x = crossing(now.get(r.id)![r.end], along(r.id), r.on.a, r.on.b)
        if (!x || x.t < -1e-6 || x.t > 1 + 1e-6) continue
        for (const e of c.ends) now.get(e.id)![e.end] = { ...x.at }
        break
      }
  // walls that stop at the same place on the wall that moves go to the same place on it
  const spots: { from: Vec2; to: Vec2 }[] = []
  for (const r of h.rests) {
    const on = now.get(r.on.id)
    const w = now.get(r.id)
    if (inHand.has(r.id + r.end) || !on || !w) continue
    const from = was.get(r.id)![r.end]
    const had = spots.find((x) => dist(x.from, from) < JOINED)
    if (had) {
      w[r.end] = { ...had.to }
      continue
    }
    const d = along(r.id)
    const far = w[other(r.end)]
    const x = crossing(far, d, on.a, on.b)
    // past the end of the wall, or past the partition's own other end: there is nothing left for it to stop against
    if (!x || x.t < -1e-6 || x.t > 1 + 1e-6) continue
    const out = r.end === 'b' ? 1 : -1
    if (((x.at.x - far.x) * d.x + (x.at.y - far.y) * d.y) * out < 0.05) continue
    w[r.end] = x.at
    spots.push({ from, to: x.at })
  }
  for (const w of l.walls ?? []) {
    const n = now.get(w.id)
    if (!n) continue
    const o = was.get(w.id)!
    if (dist(n.a, o.a) > 1e-9 || dist(w.a, o.a) > 1e-9) w.a = n.a
    if (dist(n.b, o.b) > 1e-9 || dist(w.b, o.b) > 1e-9) w.b = n.b
  }
  for (const it of h.fixed) {
    const o = was.get(it.wall)!
    const n = now.get(it.wall)!
    if (dist(o.a, n.a) > 1e-9 || dist(o.b, n.b) > 1e-9) follow(p, l, it, o.a, o.b, n.a, n.b)
    else {
      const x = itemOf(p, l, it.t, it.id)
      if (x && (x.x !== it.at.x || x.y !== it.at.y || x.angle !== it.angle)) Object.assign(x, { x: it.at.x, y: it.at.y, angle: it.angle })
    }
  }
}
