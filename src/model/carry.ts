// What goes with a room or a wall when it is moved: the doors in it, what is
// fixed to it, the cables run in it, the walls that stop against it, and the
// room on the other side of it. A wall between two rooms is one wall, whichever
// of them it is moved from. What has its back to a wall is as good as fixed to it.
import { add, centroid, closestOnSeg, dist, goneWithLine, hasOwnWalls, interiorPoint, mul, norm, pointInPoly, polyArea, soundOutline, stairCount, stairLayout, stairRise, sub, v } from '../geom/geom'
import { pointKind } from './catalog'
import { shiftItem } from './notes'
import { uid } from './ops'
import type { Building, ID, Level, Project, Room, Vec2, Wall } from './types'
import { looksAlong, stoodOn } from './stand'

/** Something that is on a wall, or a corner of a cable run in one. */
interface Fixed {
  t: 'opening' | 'kept' | 'point' | 'board' | 'asset' | 'via' | 'bend'
  id: ID
  /** Which corner, of a cable ('via') or of a loose end ('bend'). */
  n?: number
  at: Vec2
  angle: number
  /** How much of the wall it takes up, either side of its middle. */
  half: number
  /** What is stood on it, and goes where it does. */
  on?: { id: ID; at: Vec2; angle: number }[]
}

export interface Carried {
  building: ID
  /** The outline as it was when the drag began. */
  poly: Vec2[]
  /** On one of its walls: which, or which corner if it is in one. */
  edges: (Fixed & { i: number; corner?: number })[]
  /** Standing inside: a drawn wall has two ends, and a room within the room or the name of a part of it an outline. */
  inside: { t: 'opening' | 'point' | 'board' | 'asset' | 'obs' | 'note' | 'stair' | 'wall' | 'room'; id: ID; at: Vec2; to?: Vec2; poly?: Vec2[] }[]
  /** Corners of hand-drawn cable runs and loose ends that belong to what is in the room. */
  vias: { t: 'via' | 'bend'; id: ID; n: number; at: Vec2 }[]
  /** Roofs that were chosen for it: which of the building's, and the place that says so. */
  roofs: { i: number; at: Vec2 }[]
}

/** Every corner of the cables routed by hand on a storey, and of its loose ends, with what they run from. */
function bendsOf(p: Project, b: Building, l: Level): { t: 'via' | 'bend'; id: ID; n: number; at: Vec2; from: ID[] }[] {
  const items = new Map([...p.boards, ...p.points].map((x) => [x.id, x]))
  const here = (id: ID) => items.get(id)?.levelId === l.id
  const out: ReturnType<typeof bendsOf> = []
  for (const k of p.cables) {
    // the corners are kept in the plan of the building it starts in
    if (!k.manual || !k.via.length || items.get(k.a.id)?.buildingId !== b.id || !(here(k.a.id) || here(k.b.id))) continue
    k.via.forEach((q, n) => {
      const on = k.legs?.[n]?.levelId
      if (!on || on === l.id) out.push({ t: 'via', id: k.id, n, at: { x: q.x, y: q.y }, from: [k.a.id, k.b.id] })
    })
  }
  for (const x of p.tails ?? []) if (here(x.from.id)) x.pts.forEach((q, n) => out.push({ t: 'bend', id: x.id, n, at: { x: q.at.x, y: q.at.y }, from: [x.from.id] }))
  return out
}

/** One room is inside another: a smaller one, no part of it outside. */
export function isWithin(big: Vec2[], small: Vec2[]): boolean {
  const on = (q: Vec2) => pointInPoly(q, big) || big.some((a, i) => closestOnSeg(q, a, big[(i + 1) % big.length]).d < 0.02)
  // one that fills a notch in the side of the other has all its corners on it too, but its middle is not in it
  return Math.abs(polyArea(small)) < Math.abs(polyArea(big)) - 0.01 && small.every(on) && pointInPoly(interiorPoint(small), big)
}

/** The back of a thing is against a wall when it is this near to the middle of that: half of the thickest there is, and a little more. */
const BACKED = 0.3

/** What has its back to one of these walls, and to which: a wardrobe or a picture. Of what does not say where its front is, nobody knows. */
function backedOn(p: Project, l: Level, walls: { a: Vec2; b: Vec2 }[], within?: (q: Vec2) => boolean): (Fixed & { i: number })[] {
  const here = p.assets.flatMap((a) => (a.levelId === l.id ? [{ ...a }] : []))
  const out = here.flatMap((a) => {
    if (!(a.lib || a.front) || a.pointId || a.boardId || (within && !within(a))) return []
    const looks = looksAlong(a)
    const back = v(a.x - (looks.x * a.d) / 2, a.y - (looks.y * a.d) / 2)
    let i = -1
    let near = BACKED
    walls.forEach((w, k) => {
      const q = closestOnSeg(back, w.a, w.b)
      const way = norm(sub(w.b, w.a))
      // it stands square to the wall, and that is behind it
      if (dist(w.a, w.b) < 0.05 || q.d > near || Math.abs(looks.x * way.x + looks.y * way.y) > 0.1 || (back.x - q.pt.x) * looks.x + (back.y - q.pt.y) * looks.y < -0.15) return
      near = q.d
      i = k
    })
    if (i < 0) return []
    const on = stoodOn({ assets: here, lib: p.lib }, a.id).map((x) => ({ id: x.id, at: v(x.x, x.y), angle: x.angle }))
    // clear of the wall that it comes to at the end of this one
    return [{ t: 'asset' as const, id: a.id, i, at: v(a.x, a.y), angle: a.angle, half: a.w / 2 + 0.08, ...(on.length ? { on } : {}) }]
  })
  const stood = new Set(out.flatMap((x) => (x.on ?? []).map((y) => y.id)))
  return out.filter((x) => !stood.has(x.id))
}

/** What is as often as not on the outside of a house, and may have been there before a porch or a conservatory was put up over it. */
const OUTSIDE = new Set(['socket-out', 'outside-light', 'bulkhead', 'floodlight', 'photocell', 'cctv', 'doorbell', 'bell-box', 'keypad', 'alarm-pir', 'ev', 'air-con', 'isolator', 'commando', 'bond', 'earth-bar', 'inverter', 'pv-isolator', 'battery', 'satellite', 'meter', 'feeder-pillar'])
/** A room that has been put up against the house, with walls or a roof that are its own: a conservatory, a porch, a garage built on. */
const builtOn = (r: Room) => !!(r.make || r.roof)
/** What is put by with a room of glass for when its walls are solid again: it goes where it would if it were in them. */
const keptOf = (r: Room) => [...(r.had?.windows ?? []), ...(r.had?.door ? [r.had.door] : [])]

/** Work out what belongs to a room, before it is moved. */
export function carriedBy(p: Project, b: Building, l: Level, room: Room): Carried {
  const poly = room.poly
  const out: Carried = { building: b.id, poly, edges: [], inside: [], vias: [], roofs: [] }
  const n = poly.length
  const others = l.rooms.filter((r) => r.id !== room.id && hasOwnWalls(r))
  /** Another room has a wall of its own at the same place: what faces that room stays with it. */
  const shared = (q: Vec2) => others.some((r) => r.poly.some((a, i) => closestOnSeg(q, a, r.poly[(i + 1) % r.poly.length]).d < 0.06)) || (l.walls ?? []).some((w) => closestOnSeg(q, w.a, w.b).d < 0.06)

  /** A conservatory or a porch is put up against a wall that was there before it: what is in that wall is the house's, and stays where it is. */
  const house = (q: Vec2) => builtOn(room) && shared(q)
  /** So is what may have been fixed to it out of doors. A socket or a switch has only been there since, and goes with the room that it faces. */
  const houses = (it: { kind: string; x: number; y: number }) => OUTSIDE.has(it.kind) && house(it)
  /** The same from inside of the house: what is on the other side of the wall and is left to it. */
  const left = (it: { kind: string }, faces: Vec2) => OUTSIDE.has(it.kind) && others.some((r) => builtOn(r) && pointInPoly(faces, r.poly))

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

  const bends = bendsOf(p, b, l)
  const held = new Set<ID>()
  if (hasOwnWalls(room)) {
    for (const [t, list] of [['opening', l.openings], ['kept', keptOf(room)]] as const)
      for (const o of list) {
        const i = onEdge(v(o.x, o.y), o.angle, 0.15, false)
        if (i < 0 || house(o)) continue
        out.edges.push({ t, id: o.id, i, at: v(o.x, o.y), angle: o.angle, half: o.width / 2 })
        held.add(o.id)
      }
    const fixed = (t: 'point' | 'board', it: { id: ID; kind: string; levelId: ID; x: number; y: number; angle: number }) => {
      if (it.levelId !== l.id) return
      const q = v(it.x, it.y)
      const i = onEdge(q, it.angle, 0.06, true)
      if (i < 0) return
      const faces = v(q.x + Math.cos(it.angle) * 0.12, q.y + Math.sin(it.angle) * 0.12)
      if (pointInPoly(faces, poly) ? houses(it) : shared(q) && !left(it, faces)) return
      out.edges.push({ t, id: it.id, i, at: q, angle: it.angle, half: 0.05 })
      held.add(it.id)
    }
    for (const pt of p.points) if (pointKind(pt.kind).mount === 'wall') fixed('point', pt)
    for (const bd of p.boards) fixed('board', bd)
    for (const x of backedOn(p, l, poly.map((a, k) => ({ a, b: poly[(k + 1) % n] })), (q) => pointInPoly(q, poly))) {
      out.edges.push(x)
      held.add(x.id)
    }
    for (const x of bends) {
      const i = nearestOf(poly.map((a, k) => ({ a, b: poly[(k + 1) % n] })), x.at)
      const corner = poly.findIndex((q) => dist(q, x.at) < IN_CORNER)
      if (i >= 0 && !house(x.at)) out.edges.push({ t: x.t, id: x.id, n: x.n, i, at: x.at, angle: 0, half: 0, ...(corner >= 0 ? { corner } : {}) })
    }
  }

  const within = (q: Vec2) => pointInPoly(q, poly)
  const on = (q: Vec2) => within(q) || poly.some((a, i) => closestOnSeg(q, a, poly[(i + 1) % n]).d < 0.02)
  const stand = (t: Carried['inside'][number]['t'], id: ID, levelId: ID | undefined, x: number | undefined, y: number | undefined) => {
    if (levelId !== l.id || x === undefined || y === undefined || held.has(id) || !within(v(x, y))) return
    out.inside.push({ t, id, at: v(x, y) })
    held.add(id)
  }
  const walls = (l.walls ?? []).filter((w) => on(w.a) && on(w.b) && within(v((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2)))
  for (const w of walls) out.inside.push({ t: 'wall', id: w.id, at: w.a, to: w.b })
  // a bathroom in the corner of a bedroom, or the name of its dressing area
  const rooms = l.rooms.filter((r) => r.id !== room.id && r.source !== 'walls' && isWithin(poly, r.poly))
  for (const r of rooms) out.inside.push({ t: 'room', id: r.id, at: r.poly[0], poly: r.poly.map((q) => v(q.x, q.y)) })
  const inner = (q: Vec2) => walls.some((w) => closestOnSeg(q, w.a, w.b).d < 0.15) || rooms.some((r) => hasOwnWalls(r) && r.poly.some((a, i) => closestOnSeg(q, a, r.poly[(i + 1) % r.poly.length]).d < 0.15))
  for (const o of l.openings) if (inner(v(o.x, o.y))) stand('opening', o.id, l.id, o.x, o.y)
  for (const st of l.stairs ?? []) {
    const c = centroid(stairLayout(st, stairCount(st, stairRise(b, l, st))).outline)
    if (within(c)) out.inside.push({ t: 'stair', id: st.id, at: v(st.x, st.y) })
  }
  for (const pt of p.points) {
    // one fixed to the far side of a wall it shares belongs to the room it faces
    if (pointKind(pt.kind).mount === 'wall' && (houses(pt) || !within(v(pt.x + Math.cos(pt.angle) * 0.12, pt.y + Math.sin(pt.angle) * 0.12)))) continue
    stand('point', pt.id, pt.levelId, pt.x, pt.y)
  }
  for (const bd of p.boards) if (!houses(bd)) stand('board', bd.id, bd.levelId, bd.x, bd.y)
  for (const a of p.assets) stand('asset', a.id, a.levelId, a.x, a.y)
  for (const o of p.observations) stand('obs', o.id, o.levelId, o.x, o.y)
  for (const n of p.notebook ?? []) if (n.at) stand('note', n.id, n.at.levelId, n.at.x, n.at.y)
  for (const x of bends) if (x.from.some((id) => held.has(id)) && on(x.at)) out.vias.push({ t: x.t, id: x.id, n: x.n, at: x.at })
  ;(b.roofParts ?? []).forEach((x, i) => x.levelId === l.id && within(x.at) && out.roofs.push({ i, at: v(x.at.x, x.at.y) }))
  return out
}

/** What goes with a room when the whole of it is dragged: not with the name of part of one, which is only a name. */
export const goesWith = (p: Project, b: Building, l: Level, room: Room): Carried => (room.source === 'zone' ? { building: b.id, poly: room.poly, edges: [], inside: [], vias: [], roofs: [] } : carriedBy(p, b, l, room))

const mm = (n: number) => Math.round(n * 1000) / 1000 + 0

/** A cable corner this near the corner of a room is in it. */
const IN_CORNER = 0.08

/** Which of these walls a cable corner is in, if any. */
function nearestOf(walls: { a: Vec2; b: Vec2 }[], q: Vec2): number {
  let best = -1
  let near = 0.06
  walls.forEach((w, i) => {
    const d = closestOnSeg(q, w.a, w.b).d
    if (d < near) {
      near = d
      best = i
    }
  })
  return best
}

const itemOf = (p: Project, l: Level, t: string, id: ID, n = 0): { x?: number; y?: number; angle?: number } | undefined => {
  if (t === 'via') return p.cables.find((x) => x.id === id)?.via[n]
  if (t === 'bend') return p.tails?.find((x) => x.id === id)?.pts[n]?.at
  if (t === 'note') return p.notebook?.find((x) => x.id === id)?.at
  const list: { id: ID }[] = t === 'opening' ? l.openings : t === 'kept' ? l.rooms.flatMap(keptOf) : t === 'point' ? p.points : t === 'board' ? p.boards : t === 'asset' ? p.assets : t === 'obs' ? p.observations : (l.stairs ?? [])
  return list.find((x) => x.id === id) as { x?: number; y?: number; angle?: number } | undefined
}

/** The whole room has been moved by `by`: everything of its goes too. */
export function carryAll(p: Project, l: Level, c: Carried, by: Vec2) {
  for (const it of [...c.edges, ...c.inside]) {
    // cables only go with what they run from
    if (it.t === 'via' || it.t === 'bend') continue
    if (it.t === 'room') {
      const r = l.rooms.find((x) => x.id === it.id)
      if (r) r.poly = (it as Carried['inside'][number]).poly!.map((q) => add(q, by))
      continue
    }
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
    const x = itemOf(p, l, q.t, q.id, q.n)
    if (x) Object.assign(x, add(q.at, by))
  }
  const parts = p.buildings.find((x) => x.id === c.building)?.roofParts
  for (const q of c.roofs) if (parts?.[q.i]) parts[q.i].at = add(q.at, by)
}

/** What has its back to a wall goes to another place, turned so far, and so does what is stood on it. */
function standAt(p: Project, it: Fixed, to: Vec2, turn: number) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  for (const x of [it, ...(it.on ?? [])]) {
    const a = p.assets.find((q) => q.id === x.id)
    if (!a) continue
    const q = sub(x.at, it.at)
    shiftItem(p, 'asset', a, v(mm(to.x + q.x * c - q.y * s), mm(to.y + q.x * s + q.y * c)))
    a.angle = x.angle + turn
  }
}

/** A wall has gone from `a0`–`b0` to `a1`–`b1`: what is fixed to it goes too. */
function follow(p: Project, l: Level, it: Fixed, a0: Vec2, b0: Vec2, a1: Vec2, b1: Vec2) {
  const x = itemOf(p, l, it.t, it.id, it.n)
  const to = x && goneWithLine(it.at, { a: a0, b: b0 }, { a: a1, b: b1 }, it.half)
  if (!to) return
  const turn = Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)
  if (it.t === 'asset') return standAt(p, it, to, turn)
  if (it.t === 'point' || it.t === 'board') shiftItem(p, it.t, x as { id: ID; x: number; y: number }, to)
  else Object.assign(x, to)
  if (it.t !== 'via' && it.t !== 'bend') x.angle = it.angle + turn
}

/** The outline of a hand-drawn room has changed shape: what is fixed to its walls goes with them. */
export function carryEdges(p: Project, l: Level, c: Carried, poly: Vec2[]) {
  const n = c.poly.length
  if (poly.length !== n) return
  for (const it of c.edges) {
    const x = it.corner === undefined ? undefined : itemOf(p, l, it.t, it.id, it.n)
    if (x) Object.assign(x, add(it.at, sub(poly[it.corner!], c.poly[it.corner!])))
    else follow(p, l, it, c.poly[it.i], c.poly[(it.i + 1) % n], poly[it.i], poly[(it.i + 1) % n])
  }
}

// ───────────────────────── The other side of the wall ─────────────────────────

/** Ends of walls this close together are one corner. */
const JOINED = 0.012

/** A stretch of wall, and where it has gone. */
interface Shift {
  a0: Vec2
  b0: Vec2
  a1: Vec2
  b1: Vec2
}

/** Moved any way but along its own line, in which case what is beside it has nothing to follow. */
const aside = (x: Shift) => {
  const d = norm(sub(x.b0, x.a0))
  const off = (q: Vec2) => Math.abs((q.x - x.a0.x) * -d.y + (q.y - x.a0.y) * d.x)
  return off(x.a1) > 1e-6 || off(x.b1) > 1e-6
}

/** The part of p–q that lies along a–b, measured from p, with where a and b are on it. */
function along(p: Vec2, q: Vec2, a: Vec2, b: Vec2): { lo: number; hi: number; a: number; b: number } | undefined {
  const L = dist(p, q)
  if (L < 0.05 || dist(a, b) < 0.05) return undefined
  const d = norm(sub(q, p))
  const off = (x: Vec2) => Math.abs((x.x - p.x) * -d.y + (x.y - p.y) * d.x)
  if (off(a) > JOINED || off(b) > JOINED) return undefined
  const at = (x: Vec2) => (x.x - p.x) * d.x + (x.y - p.y) * d.y
  const lo = Math.max(0, Math.min(at(a), at(b)))
  const hi = Math.min(L, Math.max(at(a), at(b)))
  return hi - lo < 0.02 ? undefined : { lo: lo < JOINED ? 0 : lo, hi: hi > L - JOINED ? L : hi, a: at(a), b: at(b) }
}

/** Which side of a line in the direction `d` an outline is on, at a place on it: 1, −1, or 0 if both or neither. */
const sideAt = (poly: Vec2[], q: Vec2, d: Vec2) => Number(pointInPoly(v(q.x - d.y * 0.03, q.y + d.x * 0.03), poly)) - Number(pointInPoly(v(q.x + d.y * 0.03, q.y - d.x * 0.03), poly))

/** A hand-drawn room that has a wall which is being moved, or part of it, as one of its own. */
export interface Beside {
  id: ID
  c: Carried
}

/** The hand-drawn rooms along any of these walls. Of a room's own walls (`of`), only those on the other side: not a cupboard in its corner. */
function roomsAlong(p: Project, b: Building, l: Level, walls: { a: Vec2; b: Vec2 }[], of?: Room): Beside[] {
  return l.rooms
    .filter(
      (r) =>
        r.id !== of?.id &&
        hasOwnWalls(r) &&
        r.poly.some((q, i) => {
          const e = r.poly[(i + 1) % r.poly.length]
          return walls.some((w) => {
            const x = along(q, e, w.a, w.b)
            if (!x || !of) return !!x
            const d = norm(sub(e, q))
            const m = add(q, mul(d, (x.lo + x.hi) / 2))
            return sideAt(r.poly, m, d) === -sideAt(of.poly, m, d)
          })
        }),
    )
    .map((r) => ({ id: r.id, c: carriedBy(p, b, l, { ...r, poly: r.poly.map((q) => v(q.x, q.y)) }) }))
}

/** What has become of each side of an outline, stretch by stretch, once some walls have moved. Nothing if none of it is along them. */
function sidesAfter(poly: Vec2[], shifts: Shift[], corner?: { from: Vec2; to: Vec2 }): (Shift & { went: boolean })[][] | undefined {
  const n = poly.length
  let any = false
  const sides = poly.map((p, i) => {
    const q = poly[(i + 1) % n]
    const L = dist(p, q)
    const on = (s: number) => (s <= 0 ? p : s >= L ? q : add(p, mul(norm(sub(q, p)), s)))
    const out: (Shift & { went: boolean })[] = []
    const stay = (from: number, to: number) => out.push({ a0: on(from), b0: on(to), a1: on(from), b1: on(to), went: false })
    let s = 0
    const went = shifts.flatMap((x) => {
      const o = along(p, q, x.a0, x.b0)
      const to = (at: number) => add(x.a1, mul(sub(x.b1, x.a1), Math.max(0, Math.min(1, (at - o!.a) / (o!.b - o!.a)))))
      return o ? [{ ...o, to }] : []
    })
    for (const g of went.sort((x, y) => x.lo - y.lo)) {
      if (g.hi <= s + JOINED) continue
      const from = Math.max(s, g.lo)
      if (from > s + JOINED) stay(s, from)
      out.push({ a0: on(from), b0: on(g.hi), a1: g.to(from), b1: g.to(g.hi), went: true })
      s = g.hi
      any = true
    }
    if (s < L - JOINED || !out.length) stay(s, L)
    return out
  })
  for (let i = 0; i < n; i++) {
    const before = sides[(i + n - 1) % n].at(-1)!
    const after = sides[i][0]
    if (corner && !before.went && !after.went && dist(poly[i], corner.from) < JOINED) {
      before.b1 = after.a1 = corner.to
      any = true
    }
    if (before.went === after.went) continue
    // the wall that meets the one that has gone still meets it; but one in line with it stays, and there is a step between them
    const d = norm(sub(before.b0, before.a0))
    const e = norm(sub(after.b0, after.a0))
    if (Math.abs(d.x * e.y - d.y * e.x) < 0.02) continue
    if (before.went) after.a1 = before.b1
    else before.b1 = after.a1
  }
  return any ? sides : undefined
}

const straight = (a: Vec2, q: Vec2, b: Vec2) => closestOnSeg(q, a, b).d < 0.002

/** An outline with the corners that have been flattened out taken away, but not one that was put in a straight wall on purpose. */
function tidied(pts: Vec2[], was: Vec2[]): Vec2[] {
  const meant = was.filter((q, i) => straight(was[(i + was.length - 1) % was.length], q, was[(i + 1) % was.length]))
  const out = pts.filter((q, i) => dist(q, pts[(i + pts.length - 1) % pts.length]) > 1e-4)
  for (let i = 0; i < out.length && out.length > 3; ) {
    const q = out[i]
    if (straight(out[(i + out.length - 1) % out.length], q, out[(i + 1) % out.length]) && !meant.some((x) => dist(x, q) < 1e-4)) out.splice(i, 1)
    else i++
  }
  return out.map((q) => v(q.x, q.y))
}

/** Walls have moved: the rooms that had them as their own have changed shape to match, with what is on those walls. */
function pushAside(p: Project, l: Level, beside: Beside[], shifts: Shift[], corner?: { from: Vec2; to: Vec2 }) {
  for (const x of beside) {
    const r = l.rooms.find((q) => q.id === x.id)
    const sides = r && sidesAfter(x.c.poly, shifts, corner)
    if (!r || !sides) continue
    const poly = tidied(
      sides.flat().flatMap((s) => [s.a1, s.b1]),
      x.c.poly,
    )
    // pushed right through it: it is left where it was
    if (!soundOutline(poly, x.c.poly)) continue
    r.poly = poly
    for (const it of x.c.edges) {
      const bend = it.corner === undefined ? undefined : itemOf(p, l, it.t, it.id, it.n)
      if (bend) {
        const to = it.i === it.corner ? sides[it.i][0].a1 : sides[it.i].at(-1)!.b1
        Object.assign(bend, add(it.at, sub(to, x.c.poly[it.corner!])))
        continue
      }
      const at = dist(it.at, x.c.poly[it.i])
      const s = sides[it.i].find((q) => at <= dist(q.b0, x.c.poly[it.i]) + 1e-6) ?? sides[it.i].at(-1)!
      if (dist(s.a0, s.a1) > 1e-9 || dist(s.b0, s.b1) > 1e-9) follow(p, l, it, s.a0, s.b0, s.a1, s.b1)
    }
  }
}

/** A hand-drawn room taken hold of by some of its sides. */
export interface Grasp {
  id: ID
  c: Carried
  beside: Beside[]
  /** Drawn walls that lie along those sides, or stop against them. */
  walls: Held
  /** The one corner that is in hand, if it is by a corner. */
  corner?: number
  /** Everything that will be on the move. */
  moving: Set<ID>
}

/** Take hold of a hand-drawn room by some of its sides — or by the corner between two of them. */
export function takeHold(p: Project, b: Building, l: Level, room: Room, sides: number[], corner?: number): Grasp {
  const r = { ...room, poly: room.poly.map((q) => v(q.x, q.y)) }
  const c = carriedBy(p, b, l, r)
  const none: Held = { walls: [], corners: [], rests: [], fixed: [], beside: [], steps: [], cuts: [] }
  if (!hasOwnWalls(room)) return { id: room.id, c, beside: [], walls: none, corner, moving: new Set([room.id]) }
  const mine = sides.map((i) => ({ a: r.poly[i], b: r.poly[(i + 1) % r.poly.length] }))
  const walls = l.walls?.length ? holdSides(p, b, l, mine) : none
  const at = corner === undefined ? undefined : r.poly[corner]
  const beside = roomsAlong(p, b, l, mine, r)
  const seen = new Set([room.id, ...beside.map((x) => x.id)])
  for (const x of walls.beside) if (!seen.has(x.id)) beside.push(x)
  // rooms that meet at a corner go on meeting there, though they share no wall
  if (at)
    for (const x of l.rooms) if (!seen.has(x.id) && hasOwnWalls(x) && !beside.some((q) => q.id === x.id) && x.poly.some((q) => dist(q, at) < JOINED)) beside.push({ id: x.id, c: carriedBy(p, b, l, { ...x, poly: x.poly.map((q) => v(q.x, q.y)) }) })
  return { id: room.id, c, beside, walls, corner, moving: new Set([room.id, ...beside.map((x) => x.id), ...walls.walls.map((w) => w.id)]) }
}

/**
 * Give a room that has been taken hold of another outline, corner for corner. Its walls go, with what is on them and what
 * is on the other side. Gives back where the spaces between drawn walls have gone, for `syncSpaces` to know them by.
 */
export function reshapeRoom(p: Project, l: Level, g: Grasp, poly: Vec2[]): Went | undefined {
  const r = l.rooms.find((x) => x.id === g.id)
  const was = g.c.poly
  const n = was.length
  if (!r || poly.length !== n || poly.every((q, i) => dist(q, was[i]) < 1e-9)) return undefined
  const shifts = was.map((q, i): Shift => ({ a0: q, b0: was[(i + 1) % n], a1: poly[i], b1: poly[(i + 1) % n] })).filter(aside)
  const to = (q: Vec2): Vec2 => {
    const k = was.findIndex((x) => dist(x, q) < JOINED)
    if (k >= 0) return poly[k]
    const s = shifts.find((x) => closestOnSeg(q, x.a0, x.b0).d < JOINED)
    return s ? add(s.a1, mul(sub(s.b1, s.a1), dist(q, s.a0) / dist(s.a0, s.b0))) : q
  }
  const drawn = shiftWalls(
    p,
    l,
    g.walls,
    g.walls.corners.map((c) => to(c.at)),
    false,
  )
  pushAside(p, l, g.beside, [...shifts, ...drawn.shifts], g.corner === undefined ? undefined : { from: was[g.corner], to: poly[g.corner] })
  r.poly = tidied(poly, was)
  carryEdges(p, l, g.c, poly)
  // a wall that stopped against a side which no longer reaches it is joined to the corner where that side ends now
  const short = was.flatMap((q, i) => {
    const e = was[(i + 1) % n]
    if (shifts.some((s) => s.a0 === q)) return []
    return [i, (i + 1) % n].flatMap((k) => {
      const to = poly[k]
      if (dist(was[k], to) < JOINED || closestOnSeg(to, q, e).d > JOINED) return []
      const ends = l.walls.flatMap((w) => [w.a, w.b]).filter((x) => dist(x, to) > JOINED && closestOnSeg(x, was[k], to).d < JOINED)
      return ends.length ? [{ id: uid(), a: ends.reduce((x, y) => (dist(y, to) > dist(x, to) ? y : x)), b: to }] : []
    })
  })
  addSteps(l, [...drawn.steps, ...short])
  return drawn.went
}

// ───────────────────────── Walls drawn one by one ─────────────────────────

/** Where the outline of each space that is traced from its walls goes when they do. */
export type Went = Map<ID, Vec2[]>

type End = 'a' | 'b'
interface Line {
  id: ID
  a: Vec2
  b: Vec2
}
/** What a wall is, apart from where it runs: how thick, and what it is made of and faced with. Each piece of one that is cut is still that. */
type Made = Omit<Wall, keyof Line>
const madeOf = ({ thickness, make, clad }: Made): Made => ({ ...(thickness ? { thickness } : {}), ...(make ? { make: { ...make } } : {}), ...(clad ? { clad } : {}) })

/** Walls taken hold of, and all that has to go with them, as it was when they were. */
export interface Held {
  /** Every wall with an end in hand, or resting on one that has. */
  walls: Line[]
  /** The corners in hand: which wall ends meet at each. */
  corners: { at: Vec2; ends: { id: ID; end: End }[] }[]
  /** Wall ends that butt into another wall part-way along, and which: a partition goes with the wall it stops against. */
  rests: { id: ID; end: End; on: Line }[]
  fixed: (Fixed & { wall: ID; corner?: number })[]
  /** Hand-drawn rooms along them. */
  beside: Beside[]
  /** Corners where a wall goes on in the same line and stays where it is: once the other has gone, a wall joins them. */
  steps: ({ corner: number; id: ID } & Made)[]
  /** Walls that go on past the end of a room's side: cut there, so that only what is along it goes. */
  cuts: { id: ID; a: Vec2; b: Vec2; rest: (Line & Made)[] }[]
}

const plainly = (q: Vec2): Vec2 => ({ x: q.x, y: q.y })
const inLine = (x: { a: Vec2; b: Vec2 }, y: { a: Vec2; b: Vec2 }) => {
  const d = norm(sub(x.b, x.a))
  const e = norm(sub(y.b, y.a))
  return Math.abs(d.x * e.y - d.y * e.x) < 0.02
}

/** Take hold of the walls that meet at each of these corners. `bodily`: the ones between them are to be moved as they are, not swung. */
export function holdWalls(p: Project, l: Level, at: Vec2[], bodily = false): Held {
  const b = p.buildings.find((x) => x.levels.some((y) => y.id === l.id))!
  return hold(p, b, l, l.walls ?? [], at, bodily)
}

/** Take hold of the drawn walls along the sides of a hand-drawn room, and of what stops against them. */
function holdSides(p: Project, b: Building, l: Level, sides: { a: Vec2; b: Vec2 }[]): Held {
  const cuts: Held['cuts'] = []
  const at: Vec2[] = sides.flatMap((s) => [s.a, s.b])
  const walls = (l.walls ?? []).flatMap((w): Held['cuts'][number]['rest'] => {
    const me = { id: w.id, a: plainly(w.a), b: plainly(w.b), ...madeOf(w) }
    const s = sides.find((x) => along(me.a, me.b, x.a, x.b))
    if (!s) return [me]
    const o = along(me.a, me.b, s.a, s.b)!
    const L = dist(me.a, me.b)
    const on = (k: number) => (k <= 0 ? me.a : k >= L ? me.b : add(me.a, mul(norm(sub(me.b, me.a)), k)))
    const rest = [
      ...(o.lo > 0 ? [{ ...me, id: uid(), b: on(o.lo) }] : []),
      ...(o.hi < L ? [{ ...me, id: uid(), a: on(o.hi) }] : []),
    ]
    const kept = { ...me, a: on(o.lo), b: on(o.hi) }
    if (rest.length) cuts.push({ id: w.id, a: kept.a, b: kept.b, rest })
    at.push(kept.a, kept.b)
    return [kept, ...rest]
  })
  const own = sides.map((s, i) => ({ id: `side ${i}`, a: s.a, b: s.b }))
  const spots = at.filter((q, i) => at.findIndex((x) => dist(x, q) < JOINED) === i)
  return { ...hold(p, b, l, [...walls, ...own], spots, true), cuts }
}

function hold(p: Project, b: Building, l: Level, from: (Line & Made)[], at: Vec2[], bodily: boolean): Held {
  const all = from.map((w) => ({ id: w.id, a: plainly(w.a), b: plainly(w.b), ...madeOf(w) }))
  const corners: Held['corners'] = at.map((q) => ({ at: plainly(q), ends: [] }))
  for (const c of corners)
    for (const w of all) {
      if (dist(w.a, c.at) < JOINED) c.ends.push({ id: w.id, end: 'a' })
      else if (dist(w.b, c.at) < JOINED) c.ends.push({ id: w.id, end: 'b' })
    }
  const steps: Held['steps'] = []
  if (bodily) {
    const wall = new Map(all.map((w) => [w.id, w]))
    const ends = corners.flatMap((c) => c.ends.map((e) => e.id))
    const both = new Set(ends.filter((id, i) => ends.indexOf(id) !== i))
    corners.forEach((c, corner) => {
      const goes = c.ends.filter((e) => both.has(e.id))
      const on = c.ends.find((e) => !both.has(e.id) && goes.some((g) => inLine(wall.get(g.id)!, wall.get(e.id)!)))
      // the wall goes on past here: that part stays, with whatever else meets it
      if (!on || !goes.length) return
      c.ends = goes
      if (goes.every((e) => e.id.startsWith('side '))) return
      steps.push({ corner, id: uid(), ...madeOf(wall.get(on.id)!) })
    })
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
  // what is on the side of a room is looked after with the room
  const real = all.filter((w) => !w.id.startsWith('side '))
  const find = (t: 'opening' | 'kept' | 'point' | 'board', id: ID, q: Vec2, angle: number, tol: number, half: number) => {
    let best: ID | undefined
    let square = 0.5
    for (const w of real) {
      if (dist(w.a, w.b) < 0.05 || closestOnSeg(q, w.a, w.b).d > tol) continue
      const d = norm(sub(w.b, w.a))
      const s = Math.abs(t === 'opening' || t === 'kept' ? Math.cos(angle) * d.x + Math.sin(angle) * d.y : Math.cos(angle) * -d.y + Math.sin(angle) * d.x)
      if (s > square + 1e-6) {
        square = s
        best = w.id
      }
    }
    if (best && goes.has(best)) fixed.push({ t, id, at: { ...q }, angle, half, wall: best })
  }
  for (const o of l.openings) find('opening', o.id, v(o.x, o.y), o.angle, 0.15, o.width / 2)
  for (const o of l.rooms.flatMap(keptOf)) find('kept', o.id, v(o.x, o.y), o.angle, 0.15, o.width / 2)
  for (const pt of p.points) if (pt.levelId === l.id && pointKind(pt.kind).mount === 'wall') find('point', pt.id, v(pt.x, pt.y), pt.angle, 0.06, 0.05)
  for (const bd of p.boards) if (bd.levelId === l.id) find('board', bd.id, v(bd.x, bd.y), bd.angle, 0.06, 0.05)
  for (const { i, ...x } of backedOn(p, l, real)) if (goes.has(real[i].id)) fixed.push({ ...x, wall: real[i].id })
  for (const x of bendsOf(p, b, l)) {
    const corner = corners.findIndex((c) => dist(c.at, x.at) < IN_CORNER)
    const i = nearestOf(real, x.at)
    if (i >= 0 && (corner >= 0 || goes.has(real[i].id))) fixed.push({ t: x.t, id: x.id, n: x.n, at: x.at, angle: 0, half: 0, wall: real[i].id, ...(corner >= 0 ? { corner } : {}) })
  }

  const walls = all.filter((w) => goes.has(w.id)).map((w) => ({ id: w.id, a: w.a, b: w.b }))
  return {
    walls,
    corners,
    rests,
    fixed,
    beside: roomsAlong(
      p,
      b,
      l,
      walls.filter((w) => !w.id.startsWith('side ')),
    ),
    steps,
    cuts: [],
  }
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
 * walls, as do the rooms either side. With `slide`, the ends of a wall being moved
 * bodily that stop against another wall stay against that one. Gives back where the
 * spaces between drawn walls have gone, for `syncSpaces` to know them by.
 */
export function moveWalls(p: Project, l: Level, h: Held, to: Vec2[], slide = false): Went {
  const { shifts, steps, went } = shiftWalls(p, l, h, to, slide)
  pushAside(p, l, h.beside, shifts)
  addSteps(l, steps)
  return went
}

/** The outline of a space once its walls have moved: each corner is where the two walls that make it meet now. */
function goneWith(poly: Vec2[], h: Held, now: Map<ID, { a: Vec2; b: Vec2 }>): Vec2[] {
  return poly.map((q, i) => {
    const sides = [poly[(i + poly.length - 1) % poly.length], poly[(i + 1) % poly.length]].map((far): { w?: Line; a: Vec2; b: Vec2 } => {
      const w = h.walls.find((x) => closestOnSeg(q, x.a, x.b).d < JOINED && along(q, far, x.a, x.b))
      const to = w && now.get(w.id)
      return w && to && (dist(w.a, to.a) > 1e-9 || dist(w.b, to.b) > 1e-9) ? { w, ...to } : { a: q, b: far }
    })
    const moved = sides.find((s) => s.w)
    if (!moved?.w) return q
    const [s, t] = sides
    // two walls in line with one another do not cross: the corner is as far along the one that went as it was
    return crossing(s.a, norm(sub(s.b, s.a)), t.a, t.b)?.at ?? add(moved.a, mul(sub(moved.b, moved.a), dist(moved.w.a, q) / dist(moved.w.a, moved.w.b)))
  })
}

/** Move the walls themselves. Gives back which of them have gone anywhere, and the walls it takes to join what went to what stayed. */
function shiftWalls(p: Project, l: Level, h: Held, to: Vec2[], slide: boolean): { shifts: Shift[]; steps: (Line & Made)[]; went: Went } {
  for (const c of h.cuts) {
    const w = l.walls.find((x) => x.id === c.id)
    if (!w) continue
    w.a = plainly(c.a)
    w.b = plainly(c.b)
    l.walls.push(...c.rest.map((x) => ({ ...x, a: plainly(x.a), b: plainly(x.b) })))
  }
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
  const way = (id: ID) => norm(sub(was.get(id)!.b, was.get(id)!.a))
  if (slide)
    for (const c of h.corners)
      for (const r of h.rests) {
        // the wall itself, both of whose ends are in hand, says where its corner goes; what joins it there follows
        if (was.has(r.on.id) || !c.ends.some((e) => e.id === r.id && e.end === r.end) || !inHand.has(r.id + other(r.end))) continue
        const x = crossing(now.get(r.id)![r.end], way(r.id), r.on.a, r.on.b)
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
    const d = way(r.id)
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
  // one that has been closed up to nothing is not there any more
  const shut = (w: { id: ID; a: Vec2; b: Vec2 }) => now.has(w.id) && dist(w.a, w.b) < JOINED && dist(was.get(w.id)!.a, was.get(w.id)!.b) >= JOINED
  if (l.walls?.some(shut)) l.walls = l.walls.filter((w) => !shut(w))
  const gone = (i: number) => {
    const e = h.corners[i].ends[0]
    return e ? now.get(e.id)![e.end] : to[i]
  }
  for (const it of h.fixed) {
    const o = was.get(it.wall)
    const n = now.get(it.wall)
    const x = itemOf(p, l, it.t, it.id, it.n)
    if (it.corner !== undefined) {
      if (x) Object.assign(x, add(it.at, sub(gone(it.corner), h.corners[it.corner].at)))
    } else if (o && n && (dist(o.a, n.a) > 1e-9 || dist(o.b, n.b) > 1e-9)) follow(p, l, it, o.a, o.b, n.a, n.b)
    else if (it.t === 'asset') standAt(p, it, it.at, 0)
    else if (x && (x.x !== it.at.x || x.y !== it.at.y || (x.angle ?? it.angle) !== it.angle)) Object.assign(x, { x: it.at.x, y: it.at.y, ...(it.t === 'via' || it.t === 'bend' ? {} : { angle: it.angle }) })
  }
  return {
    shifts: h.walls.flatMap((w) => {
      const n = now.get(w.id)!
      const x: Shift = { a0: w.a, b0: w.b, a1: n.a, b1: n.b }
      return !w.id.startsWith('side ') && aside(x) ? [x] : []
    }),
    steps: h.steps.map(({ corner, ...rest }) => ({ ...rest, a: h.corners[corner].at, b: gone(corner) })),
    went: new Map(
      l.rooms.flatMap((r) => {
        if (r.source !== 'walls' || r.unwalled) return []
        const poly = goneWith(r.poly, h, now)
        return soundOutline(poly, r.poly) ? [[r.id, poly]] : []
      }),
    ),
  }
}

/** A wall from the end of the part that stayed to the end of the part that went, unless there is one all that way already. */
function addSteps(l: Level, steps: (Line & Made)[]) {
  const covers = (a: Vec2, b: Vec2, s: Line) => closestOnSeg(s.a, a, b).d < JOINED && closestOnSeg(s.b, a, b).d < JOINED
  for (const s of steps) {
    if (dist(s.a, s.b) < JOINED || l.walls.some((w) => covers(w.a, w.b, s)) || l.rooms.some((r) => hasOwnWalls(r) && r.poly.some((q, i) => covers(q, r.poly[(i + 1) % r.poly.length], s)))) continue
    l.walls.push({ ...s, a: plainly(s.a), b: plainly(s.b) })
  }
}
