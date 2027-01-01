import { POINT_KIND } from '../model/catalog'
import type { Building, Facing, ID, Level, Opening, Room, Stair, StairTurn, Vec2, Vec3, WallMake } from '../model/types'
import { kept } from './still'

export const v = (x: number, y: number): Vec2 => ({ x, y })
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
export const mul = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s })
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y
export const len = (a: Vec2) => Math.hypot(a.x, a.y)
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export const norm = (a: Vec2): Vec2 => {
  const l = len(a) || 1
  return { x: a.x / l, y: a.y / l }
}
export const rot = (a: Vec2, rad: number): Vec2 => {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c }
}
export const round = (n: number, step = 0.05) => Math.round(n / step) * step
export const snapV = (p: Vec2, step = 0.05): Vec2 => ({ x: round(p.x, step), y: round(p.y, step) })
/** A place on a wall from `a` to `b`, to the nearest step along it: in line with the rest of the plan, or for a wall at a slant measured from the end of it. */
export function snapAlong(q: Vec2, a: Vec2, b: Vec2, step: number): Vec2 {
  const g = snapV(q, step)
  const between = (x: number, p: number, r: number) => Math.max(Math.min(p, r), Math.min(Math.max(p, r), x))
  if (Math.abs(a.y - b.y) < 1e-6) return v(between(g.x, a.x, b.x), a.y)
  if (Math.abs(a.x - b.x) < 1e-6) return v(a.x, between(g.y, a.y, b.y))
  return lerp(a, b, Math.min(1, round(dist(a, q), step) / dist(a, b)))
}
export const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

export function polyArea(poly: Vec2[]): number {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

export function centroid(poly: Vec2[]): Vec2 {
  const a = polyArea(poly)
  if (Math.abs(a) < 1e-9) {
    const s = poly.reduce((acc, p) => add(acc, p), v(0, 0))
    return mul(s, 1 / Math.max(1, poly.length))
  }
  let cx = 0
  let cy = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const f = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  return { x: cx / (6 * a), y: cy / (6 * a) }
}

export function pointInPoly(p: Vec2, poly: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/**
 * Where something on a line, or just beside it, is once the line has gone from `was` to `now`: as far off it, on the same side. Where one end has
 * stayed put it keeps its distance from that, and is only pushed along when the line becomes too short for it. `half`: how much room it takes up.
 */
export function goneWithLine(q: Vec2, was: { a: Vec2; b: Vec2 }, now: { a: Vec2; b: Vec2 }, half = 0): Vec2 | undefined {
  const L0 = dist(was.a, was.b)
  const L1 = dist(now.a, now.b)
  if (L0 < 0.05 || L1 < 0.05) return undefined
  const d0 = norm(sub(was.b, was.a))
  const d1 = norm(sub(now.b, now.a))
  const rel = sub(q, was.a)
  const s0 = rel.x * d0.x + rel.y * d0.y
  const off = rel.x * -d0.y + rel.y * d0.x
  const stayA = dist(was.a, now.a) < 1e-6
  const stayB = dist(was.b, now.b) < 1e-6
  let s = stayA ? s0 : stayB ? L1 - (L0 - s0) : (s0 / L0) * L1
  // room for all of a door; but nothing is moved that was already closer to the corner than that
  const lo = Math.min(half, s0)
  const hi = L1 - Math.min(half, L0 - s0)
  s = lo > hi ? L1 / 2 : Math.max(lo, Math.min(hi, s))
  return v(now.a.x + d1.x * s - d1.y * off, now.a.y + d1.y * s + d1.x * off)
}

/** Closest point on segment ab to p, with the parameter t in [0,1]. */
export function closestOnSeg(p: Vec2, a: Vec2, b: Vec2): { pt: Vec2; t: number; d: number } {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2))
  const pt = add(a, mul(ab, t))
  return { pt, t, d: dist(p, pt) }
}

export function bbox(points: Vec2[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 10, maxY: 10 }
  return { minX, minY, maxX, maxY }
}

export function rectPoly(a: Vec2, b: Vec2): Vec2[] {
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  const y0 = Math.min(a.y, b.y)
  const y1 = Math.max(a.y, b.y)
  return [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
}

// ───────────────────────── Walls ─────────────────────────

export interface WallSeg {
  a: Vec2
  b: Vec2
  /** How many sides of it have the floor of a room against them: one is an outside wall, and two a partition. */
  shared: number
  /** The side of an outside wall that is out of doors: to the left of it going from `a` to `b` on the plan (−1), or to the right (1). */
  out?: 1 | -1
  thickness: number
  /** What it is made of, where that is not brick or block: glass, on top of a low wall or up from the floor. */
  make?: WallMake
  /** A wall of the house that a room of glass is built against: the side that has the glass room, said as `out` says it. It is still as it was when that side was out of doors. */
  faced?: 1 | -1
  /** What the outside of it is faced with, where that is not what the rest of the building has. */
  clad?: ID
}

/** Whether two stretches of wall are made alike, so that they are one length of it. */
const madeAlike = (a: WallMake | undefined, b: WallMake | undefined): boolean =>
  a === b || (!!a && !!b && (a.dwarf ?? 0) === (b.dwarf ?? 0) && a.tall === b.tall && a.pane === b.pane && a.colour === b.colour)

/** How thick glass is that stands on no wall: that much of a frame. */
export const GLASS_WALL = 0.1

const QA = 1e-3

/** An area open to the sky that has been walled off inside a room: a courtyard, or a lightwell. It is no part of the floor of the room round it. */
export const isYard = (rooms: Room[], r: Room): boolean =>
  !!r.open &&
  r.source === 'walls' &&
  rooms.some((x) => x !== r && !x.open && x.source !== 'zone' && x.poly.length >= 3 && Math.abs(polyArea(x.poly)) > Math.abs(polyArea(r.poly)) && r.poly.every((q) => pointInPoly(q, x.poly) || x.poly.some((a, i) => closestOnSeg(q, a, x.poly[(i + 1) % x.poly.length]).d < 0.02)))

/** True for rooms that build their own walls from their outline. */
export const hasOwnWalls = (r: Room) => !r.open && !r.source

const wallCache = new WeakMap<Level, WallSeg[]>()

/**
 * Derive the unique wall segments of a level from its room outlines and its
 * drawn walls. Collinear, overlapping stretches (party walls, a drawn wall
 * traced over a room edge) are merged so each stretch is emitted exactly once.
 */
export function levelWalls(level: Level): WallSeg[] {
  return kept(wallCache, level, () => deriveWalls(level))
}

/** How much of a line a facing lies along: from the end of a wall on it where it is as good as that. */
function facedAlong(f: Facing, dir: Vec2, base: Vec2, ends: number[]): { s: number; e: number; clad: ID } | undefined {
  if ([f.a, f.b].some((q) => Math.abs(dot(sub(q, base), v(-dir.y, dir.x))) > 0.02)) return undefined
  const [s, e] = [f.a, f.b].map((q) => dot(q, dir)).map((t) => ends.find((x) => Math.abs(x - t) < 0.02) ?? t).sort((p, q) => p - q)
  return e - s < 0.02 ? undefined : { s, e, clad: f.clad }
}

function deriveWalls(level: Level): WallSeg[] {
  interface Iv {
    s: number
    e: number
    /** 'room' builds a wall, 'wall' is a drawn wall, 'side' only says a space lies against it. */
    kind: 'room' | 'wall' | 'side'
    thickness?: number
    make?: WallMake
    clad?: ID
  }
  interface Line {
    // normalised direction and offset identify the infinite line
    dir: Vec2
    off: number
    ivs: Iv[]
  }
  const lines = new Map<string, Line>()
  const put = (a: Vec2, b: Vec2, kind: Iv['kind'], thickness?: number, make?: WallMake, clad?: ID) => {
    if (dist(a, b) < 1e-4) return
    let d = norm(sub(b, a))
    // canonical direction so opposite edges map to the same line
    if (d.x < -QA || (Math.abs(d.x) <= QA && d.y < 0)) d = mul(d, -1)
    const nrm = v(-d.y, d.x)
    const off = dot(a, nrm)
    const key = `${Math.round(Math.atan2(d.y, d.x) * 2000)}|${Math.round(off * 200)}`
    let line = lines.get(key)
    if (!line) {
      line = { dir: d, off, ivs: [] }
      lines.set(key, line)
    }
    const ta = dot(a, d)
    const tb = dot(b, d)
    line.ivs.push({ s: Math.min(ta, tb), e: Math.max(ta, tb), kind, thickness, make, clad })
  }
  for (const room of level.rooms) {
    if (room.open || room.source === 'zone') continue
    const kind = room.source === 'walls' ? 'side' : 'room'
    const n = room.poly.length
    for (let i = 0; i < n; i++) put(room.poly[i], room.poly[(i + 1) % n], kind, undefined, room.make)
  }
  for (const w of level.walls ?? []) put(w.a, w.b, 'wall', w.thickness, w.make, w.clad)

  const edges = (list: Room[]) => list.map((r) => ({ poly: r.poly, bb: bbox(r.poly) }))
  const closed = edges(level.rooms.filter((r) => !r.open && r.source !== 'zone' && r.poly.length >= 3))
  const yards = edges(level.rooms.filter((r) => isYard(level.rooms, r)))
  // what is built on to a house, a conservatory or a porch, is out of doors to the wall that it stands against
  const added = (r: Room) => !!(r.make || r.roof) && !r.open && r.source !== 'zone' && r.poly.length >= 3
  const extra = level.rooms.filter(added)
  const glassy = extra.length ? edges(extra) : undefined
  const within = (list: typeof closed, q: Vec2) => list.some(({ poly, bb }) => q.x > bb.minX && q.x < bb.maxX && q.y > bb.minY && q.y < bb.maxY && pointInPoly(q, poly))
  const indoors = (q: Vec2) => within(closed, q) && !within(yards, q)
  /** But for a bay, or an extension that has been thrown open to the room behind it: through an archway it is all the one room, and the wall that is left is plastered on both sides. */
  const thrown = edges(
    extra.filter(
      ({ poly, make }) =>
        !make &&
        level.openings.some((o) => {
          const n = v(-Math.sin(o.angle) * 0.3, Math.cos(o.angle) * 0.3)
          return o.kind === 'gap' && poly.some((a, i) => closestOnSeg(o, a, poly[(i + 1) % poly.length]).d < 0.06) && indoors(add(o, n)) && indoors(sub(o, n))
        }),
    ),
  )
  /** Where the floor beside a stretch of wall starts or stops: `beside` is how far to the side of it, each way. */
  const changes = (a: Vec2, b: Vec2, beside: Vec2[]): number[] => {
    const at: number[] = []
    for (const off of beside.flatMap((o) => [o, mul(o, -1)])) {
      const [p, q] = [add(a, off), add(b, off)]
      const [x0, x1, y0, y1] = [Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.y, q.y), Math.max(p.y, q.y)]
      for (const { poly, bb } of [...closed, ...yards]) {
        if (bb.minX > x1 || bb.maxX < x0 || bb.minY > y1 || bb.maxY < y0) continue
        poly.forEach((c, i) => {
          const t = crossing(p, q, c, poly[(i + 1) % poly.length])
          if (t !== undefined) at.push(t)
        })
      }
    }
    return at.sort((p, q) => p - q)
  }

  const out: WallSeg[] = []
  for (const line of lines.values()) {
    if (!line.ivs.some((iv) => iv.kind !== 'side')) continue
    const nrm = v(-line.dir.y, line.dir.x)
    const base = mul(nrm, line.off)
    const ends = line.ivs.flatMap((iv) => [iv.s, iv.e])
    const facings = level.facings?.flatMap((f) => facedAlong(f, line.dir, base, ends) ?? [])
    const cuts = Array.from(new Set((facings ? [...ends, ...facings.flatMap((f) => [f.s, f.e])] : ends).map((t) => Math.round(t * 1000) / 1000))).sort((p, q) => p - q)
    interface Stretch {
      t0: number
      t1: number
      shared: number
      out?: 1 | -1
      thickness: number
      make?: WallMake
      faced?: 1 | -1
      clad?: ID
    }
    const mk = (c: Stretch): WallSeg => ({
      a: add(base, mul(line.dir, c.t0)),
      b: add(base, mul(line.dir, c.t1)),
      shared: c.shared,
      ...(c.out && { out: c.out }),
      thickness: c.thickness,
      ...(c.make && { make: c.make }),
      ...(c.faced && { faced: c.faced }),
      ...(c.clad && { clad: c.clad }),
    })
    let cur: Stretch | null = null
    for (let i = 0; i < cuts.length - 1; i++) {
      const t0 = cuts[i]
      const t1 = cuts[i + 1]
      const mid = (t0 + t1) / 2
      const over = line.ivs.filter((iv) => iv.s - 1e-4 <= mid && mid <= iv.e + 1e-4)
      if (!over.some((iv) => iv.kind !== 'side')) {
        if (cur) out.push(mk(cur))
        cur = null
        continue
      }
      const lie = over.filter((iv) => iv.kind !== 'wall').length
      const set = over.filter((iv) => iv.kind === 'wall' && iv.thickness).map((iv) => iv.thickness!)
      const [drawn, rooms] = [over.filter((iv) => iv.kind === 'wall'), over.filter((iv) => iv.kind !== 'wall')]
      const at = (t: number) => add(base, mul(line.dir, t))
      // Floor on both sides of it is a partition, and on one side only an outside wall. How many rooms have a side along it
      // does not say which: a cupboard built in the corner of a room has two of them up against the same outside wall, and
      // a room in the middle of a bigger one has only its own. Hard by the wall is where to look, as another may meet it at a
      // slant; and a hand's breadth off, over the gap to a room that was drawn not quite up against this one.
      const beside = (lie > 1 ? [0.015, 0.04] : [0.015, 0.15]).map((o) => mul(nrm, o))
      const parts = [0, ...changes(at(t0), at(t1), beside), 1].map((t) => t0 + (t1 - t0) * t)
      let s0 = t0
      for (let k = 1; k < parts.length; k++) {
        const s1 = parts[k]
        // too short to be anything of its own: it goes with what comes next, or with what came before
        if (s1 - s0 < 0.06 && k < parts.length - 1) continue
        if (s1 - s0 < 0.06 && k > 1 && cur && Math.abs(cur.t1 - s0) < 2e-3) {
          cur.t1 = s1
          continue
        }
        const c = at((s0 + s1) / 2)
        const [right, left] = [beside.some((o) => indoors(add(c, o))), beside.some((o) => indoors(sub(c, o)))]
        const shared = Number(right) + Number(left)
        const side = right === left ? undefined : right ? -1 : 1
        // A wall that somebody drew says what it is. Any other is glass round the outside of a room of glass, and between two of them; what one is built against stays as it was
        const make = drawn.length ? drawn.find((iv) => iv.make)?.make : shared < 2 || rooms.every((iv) => iv.make) ? rooms.find((iv) => iv.make)?.make : undefined
        const [glassR, glassL] = glassy && !make && shared === 2 ? [beside.some((o) => within(glassy, add(c, o))), beside.some((o) => within(glassy, sub(c, o)))] : [false, false]
        const faced = glassR === glassL || (thrown.length && beside.some((o) => within(thrown, glassR ? add(c, o) : sub(c, o)))) ? undefined : glassR ? 1 : -1
        const thickness = make && !make.dwarf ? GLASS_WALL : set.length ? Math.max(...set) : shared === 1 || glassR !== glassL ? 0.22 : 0.1
        const clad = side || faced ? (drawn.find((iv) => iv.clad)?.clad ?? facings?.find((f) => f.s - 1e-4 <= mid && mid <= f.e + 1e-4)?.clad) : undefined
        if (cur && cur.shared === shared && cur.out === side && cur.thickness === thickness && cur.faced === faced && cur.clad === clad && madeAlike(cur.make, make) && Math.abs(cur.t1 - s0) < 2e-3) cur.t1 = s1
        else {
          if (cur) out.push(mk(cur))
          cur = { t0: cur && Math.abs(cur.t1 - s0) < 2e-3 ? cur.t1 : s0, t1: s1, shared, out: side, thickness, make, faced, clad }
        }
        s0 = s1
      }
    }
    if (cur) out.push(mk(cur))
  }
  return out
}

/** Nearest wall to a plan position, with the unit normal facing the position. */
export function nearestWall(
  walls: WallSeg[],
  p: Vec2,
  maxDist = Infinity,
): { wall: WallSeg; pt: Vec2; t: number; d: number; normal: Vec2; dir: Vec2 } | null {
  let best: ReturnType<typeof nearestWall> = null
  for (const w of walls) {
    const c = closestOnSeg(p, w.a, w.b)
    if (c.d <= maxDist && (!best || c.d < best.d)) {
      const dir = norm(sub(w.b, w.a))
      let normal = v(-dir.y, dir.x)
      if (dot(sub(p, c.pt), normal) < 0) normal = mul(normal, -1)
      best = { wall: w, pt: c.pt, t: c.t, d: c.d, normal, dir }
    }
  }
  return best
}

/** How thick the wall is that a door or a window is in: the gap for it goes right through. */
export const throughWall = (walls: WallSeg[], o: Vec2): number => walls.reduce((t, w) => (w.thickness > t && closestOnSeg(o, w.a, w.b).d < 0.06 ? w.thickness : t), 0)

/** Every room that a place is inside, the one it is properly in first: closed in before open, and a smaller one before the bigger one round it. */
export const roomsAt = (level: Level, p: Vec2): Room[] => {
  const hits = level.rooms.filter((r) => pointInPoly(p, r.poly))
  const last = (r: Room) => Number(!!r.open && !isYard(level.rooms, r))
  return hits.length < 2 ? hits : hits.sort((a, b) => last(a) - last(b) || Math.abs(polyArea(a.poly)) - Math.abs(polyArea(b.poly)))
}

export function roomAt(level: Level | undefined, p: Vec2): Room | undefined {
  if (!level) return undefined
  const hits = roomsAt(level, p)
  if (hits.length === 0) {
    // Wall-mounted items sit exactly on an edge: accept a small tolerance.
    let best: { r: Room; d: number } | null = null
    for (const r of level.rooms) {
      for (let i = 0; i < r.poly.length; i++) {
        const c = closestOnSeg(p, r.poly[i], r.poly[(i + 1) % r.poly.length])
        if (c.d < 0.2 && (!best || c.d < best.d)) best = { r, d: c.d }
      }
    }
    return best?.r
  }
  return hits[0]
}

/** What is put somewhere on a plan and, if it is fixed to a wall, turned to look out of that side of it. */
export interface Put {
  x: number
  y: number
  angle?: number
  kind?: string
  /** A board has ways. */
  ways?: number
  /** An asset has a category, and may be the record of something that is drawn. */
  category?: string
  pointId?: ID
  boardId?: ID
}

/** Fixed to a wall, so that the way it is turned says which side of the wall it is on. Nothing else is turned any way. */
const onWall = (it: Put) => (it.ways !== undefined ? it.kind !== 'feeder-pillar' : it.category ? !!(it.pointId || it.boardId) : POINT_KIND[it.kind ?? '']?.mount === 'wall')

const fromEdge = (poly: Vec2[], q: Vec2) => poly.reduce((m, c, i) => Math.min(m, closestOnSeg(q, c, poly[(i + 1) % poly.length]).d), Infinity)

/** The room an item is in: for one on a wall, the room it looks into. On the outer face of an outside wall it is in none. `wall`: whether it is on one, where that is known already. */
export function roomForItem(level: Level | undefined, it: Put, wall = onWall(it)): Room | undefined {
  if (!level) return undefined
  const a = it.angle ?? 0
  const ahead = (d: number) => v(it.x + Math.cos(a) * d, it.y + Math.sin(a) * d)
  const here = ahead(0)
  const own = roomAt(level, here)
  if (!wall) return own
  const front = roomAt(level, ahead(0.15))
  if (front && pointInPoly(ahead(0.15), front.poly)) return front
  // well inside a room it is in that, whichever way it happens to be turned
  if (own && pointInPoly(here, own.poly) && fromEdge(own.poly, here) > 0.03) return own
  const by = front ?? own
  if (!by) return undefined
  // on the line of a wall it looks into whatever is in front of it, further out where the wall is a thick one
  const far = [ahead(0.3), ahead(0.5)]
  const on = roomsAt(level, far[0])[0] ?? roomsAt(level, far[1])[0]
  // turned along the wall, or on the edge of a lawn, it does not look out of a building
  return on ?? (by.open || fromEdge(by.poly, far[1]) < 0.25 ? by : undefined)
}

/** The same, but for something on the outer face of a wall the room that is behind it. */
export const roomBehind = (level: Level | undefined, it: Put): Room | undefined => roomForItem(level, it) ?? roomAt(level, v(it.x, it.y))

/** The name of the room an item is in, or that it is outside. */
export const roomNameAt = (level: Level | undefined, it: Put): string | undefined => roomForItem(level, it)?.name ?? (roomAt(level, v(it.x, it.y)) ? 'Outside' : undefined)

// ───────────────────────── Site transforms ─────────────────────────

export function toSite(b: Building, p: Vec2): Vec2 {
  return add(rot(p, (b.rotation * Math.PI) / 180), b.origin)
}
export function fromSite(b: Building, p: Vec2): Vec2 {
  return rot(sub(p, b.origin), (-b.rotation * Math.PI) / 180)
}

/** Every outline point of a level: room corners, wall ends and stair corners. */
export function levelPoints(l: Level | undefined, b?: Building): Vec2[] {
  if (!l) return []
  const pts: Vec2[] = []
  for (const r of l.rooms) pts.push(...r.poly)
  for (const w of l.walls ?? []) pts.push(w.a, w.b)
  for (const st of l.stairs ?? []) pts.push(...stairLayout(st, stairCount(st, b ? stairRise(b, l, st) : l.height + 0.3)).outline)
  return pts
}

export function buildingBounds(b: Building): { minX: number; minY: number; maxX: number; maxY: number } {
  return bbox(b.levels.flatMap((l) => levelPoints(l, b)))
}

export function buildingFootprint(b: Building): Vec2[][] {
  const ground = b.levels[0]
  return ground ? ground.rooms.filter((r) => !r.open).map((r) => r.poly) : []
}

/**
 * The stretch of a wall that an opening takes out, as distances along it from its first end — or nothing
 * if the opening is not in this wall. One line of wall comes as several stretches wherever its thickness
 * or what it separates changes, so a door beside such a change is part in one stretch and part in the
 * next: it is found by how much of it lies over the stretch, not by where its middle falls, and the
 * distances returned can run off either end.
 */
export function spanOnWall(o: Opening, w: WallSeg, dir: Vec2, L: number): [number, number] | undefined {
  const rel = v(o.x - w.a.x, o.y - w.a.y)
  if (Math.abs(rel.x * dir.y - rel.y * dir.x) > 0.15) return undefined
  const t = dot(rel, dir)
  const s0 = t - o.width / 2
  const s1 = t + o.width / 2
  return s1 > 0.005 && s0 < L - 0.005 ? [s0, s1] : undefined
}

/**
 * The openings in a stretch of wall, in order along it. `t` is the middle of each, measured from the
 * wall's first end: for an opening that only reaches into this stretch from the next one, it lies off the end.
 */
export function openingsOnWall(level: Level, w: WallSeg): { o: Opening; t: number }[] {
  const L = dist(w.a, w.b)
  const dir = norm(sub(w.b, w.a))
  const res: { o: Opening; t: number }[] = []
  for (const o of level.openings) {
    const span = spanOnWall(o, w, dir, L)
    if (span) res.push({ o, t: (span[0] + span[1]) / 2 })
  }
  return res.sort((p, q) => p.t - q.t)
}

/** A length of something, from one distance along it to another. */
export type Length = [number, number]

/** What is left of a length once some others are taken out of it. */
export function less(whole: Length, gaps: Length[]): Length[] {
  let left: Length[] = [whole]
  for (const [g0, g1] of gaps) left = left.flatMap(([s, e]) => (g1 <= s || g0 >= e ? [[s, e] as Length] : ([[s, g0], [g1, e]] as Length[]).filter(([x, y]) => y - x > 0.01)))
  return left
}

export function fmtM(n: number, dp = 2): string {
  return `${n.toFixed(dp)} m`
}

// ───────────────────────── Stairs ─────────────────────────

export interface StairTread {
  /** Outline on plan, building-local. */
  poly: Vec2[]
  /** Which step this is, counting from 1 at the bottom: its top is `i` rises above the floor. */
  i: number
  kind: 'step' | 'landing' | 'winder'
}

export interface StairLayout {
  /** Rises from floor to floor. The top one lands on the floor above, so there are n - 1 treads. */
  n: number
  treads: StairTread[]
  /** The whole footprint as one outline. */
  outline: Vec2[]
  /** Line of travel from the bottom step to the top. */
  path: Vec2[]
  /** Ordinary steps in each straight run, bottom to top; one more entry than there are turns made. */
  runs: number[]
  /** The turns that fitted, with the steps each really takes. */
  turns: StairTurn[]
  /** Where the stair arrives, and the direction of travel there. */
  head: Vec2
  headDir: Vec2
}

const layouts = new WeakMap<Stair, Map<number, StairLayout>>()

/**
 * Work a staircase out step by step: straight runs of ordinary steps, with a
 * square at each turn that is either one flat landing or two or three winders
 * fanning round the inside corner.
 */
export function stairLayout(s: Stair, n: number): StairLayout {
  const frozen = Object.isFrozen(s)
  const hit = frozen ? layouts.get(s)?.get(n) : undefined
  if (hit) return hit
  const out = buildStair(s, n)
  if (frozen) {
    const m = layouts.get(s) ?? new Map<number, StairLayout>()
    m.set(n, out)
    layouts.set(s, m)
  }
  return out
}

function buildStair(s: Stair, n: number): StairLayout {
  const w = Math.max(0.3, s.width)
  const hw = w / 2
  const g = Math.max(0.1, s.going)
  let c = v(s.x, s.y)
  let d = v(Math.cos(s.angle), Math.sin(s.angle))
  let r = v(-d.y, d.x)
  let i = 0
  let left = Math.max(1, Math.round(n) - 1)
  const L: Vec2[] = [sub(c, mul(r, hw))]
  const R: Vec2[] = [add(c, mul(r, hw))]
  const path: Vec2[] = [c]
  const treads: StairTread[] = []
  const runs: number[] = []
  const turns: StairTurn[] = []

  const straight = (k: number) => {
    for (let j = 0; j < k; j++) {
      const a = add(c, mul(d, g * j))
      const b = add(c, mul(d, g * (j + 1)))
      treads.push({ poly: [sub(a, mul(r, hw)), add(a, mul(r, hw)), add(b, mul(r, hw)), sub(b, mul(r, hw))], i: ++i, kind: 'step' })
    }
    if (k > 0) {
      c = add(c, mul(d, g * k))
      L.push(sub(c, mul(r, hw)))
      R.push(add(c, mul(r, hw)))
    }
    runs.push(k)
    left -= k
  }

  for (const t of s.turns ?? []) {
    if (left <= 0 || turns.length >= 3) break
    const k = Math.min(Math.max(0, Math.round(t.after)), left)
    // a turn that takes steps needs at least one left to take
    if (t.steps > 0 && left - k <= 0) break
    straight(k)
    // a turn that does not say, in a file from somewhere else, is one flat landing
    const ts = Math.min(t.steps ?? 1, left) as StairTurn['steps']
    const A = sub(c, mul(r, hw))
    const B = add(c, mul(r, hw))
    const C = add(B, mul(d, w))
    const D = add(A, mul(d, w))
    const isLeft = t.dir === 'left'
    // the inside corner the turn swings round, then the three outer corners in the order they are passed
    const [pivot, near, far, exit] = isLeft ? [A, B, C, D] : [B, A, D, C]
    if (ts <= 1) {
      if (ts === 1) i++
      treads.push({ poly: [A, B, C, D], i, kind: 'landing' })
    } else {
      const at = (deg: number): Vec2 => (deg <= 45 ? lerp(near, far, Math.tan((deg * Math.PI) / 180)) : lerp(exit, far, Math.tan(((90 - deg) * Math.PI) / 180)))
      for (let j = 0; j < ts; j++) {
        const a0 = (j * 90) / ts
        const a1 = ((j + 1) * 90) / ts
        const poly = [pivot, at(a0)]
        if (a0 < 45 - 1e-6 && a1 > 45 + 1e-6) poly.push(far)
        poly.push(at(a1))
        treads.push({ poly, i: ++i, kind: 'winder' })
      }
    }
    left -= ts
    turns.push({ after: k, dir: t.dir, steps: ts })
    path.push(add(c, mul(d, hw)))
    if (isLeft) {
      R.push(C, D)
      c = add(A, mul(d, hw))
      d = mul(r, -1)
    } else {
      L.push(D, C)
      c = add(B, mul(d, hw))
      d = r
    }
    r = v(-d.y, d.x)
    path.push(c)
  }
  straight(Math.max(0, left))
  if (dist(path[path.length - 1], c) > 1e-6) path.push(c)

  const outline: Vec2[] = []
  for (const q of [...L, ...R.reverse()]) {
    const last = outline[outline.length - 1]
    if (!last || dist(last, q) > 1e-6) outline.push(q)
  }
  if (outline.length > 1 && dist(outline[0], outline[outline.length - 1]) < 1e-6) outline.pop()
  return { n, treads, outline, path, runs, turns, head: c, headDir: d }
}

/** The step, landing or winder under a plan position, if the position is on the staircase. */
export function stairAt(lay: StairLayout, p: Vec2): StairTread | undefined {
  // the highest wins where two overlap, e.g. a flight that passes back over its own start
  let best: StairTread | undefined
  for (const t of lay.treads) if ((!best || t.i > best.i) && pointInPoly(p, t.poly)) best = t
  return best
}

/** Move every edge of an outline inwards by `d` (outwards when negative). Corners stay sharp. */
export function insetPoly(poly: Vec2[], d: number): Vec2[] {
  const make = (sgn: number) =>
    poly.map((p1, k) => {
      const p0 = poly[(k + poly.length - 1) % poly.length]
      const p2 = poly[(k + 1) % poly.length]
      const e1 = norm(sub(p1, p0))
      const e2 = norm(sub(p2, p1))
      const n1 = v(-e1.y * sgn, e1.x * sgn)
      const n2 = v(-e2.y * sgn, e2.x * sgn)
      const den = 1 + dot(n1, n2)
      return den < 1e-6 ? add(p1, mul(n1, d)) : add(p1, mul(add(n1, n2), d / den))
    })
  const a = make(1)
  const b = make(-1)
  const smaller = Math.abs(polyArea(a)) < Math.abs(polyArea(b))
  return (d >= 0) === smaller ? a : b
}

/** Number of rises for a climb, at a comfortable 190 mm or so each. */
export const stairSteps = (rise: number) => Math.max(2, Math.round(rise / 0.19))
/** The most steps one staircase can have: generous, so that a build need not be to scale. */
export const STAIR_MAX_STEPS = 200
/** Rises on this staircase: what was set for it, or else worked out from the height it climbs. */
export const stairCount = (s: Stair, rise: number) => Math.max(2, Math.min(STAIR_MAX_STEPS, Math.round(s.steps ?? stairSteps(rise))))

/** Whether the shape is one of the everyday ones. */
export type StairShape = 'straight' | 'l-left' | 'l-right' | 'u-left' | 'u-right' | 'custom'
export function stairShape(s: Stair): StairShape {
  const t = s.turns ?? []
  if (t.length === 0) return 'straight'
  if (t.length === 1) return t[0].dir === 'left' ? 'l-left' : 'l-right'
  if (t.length === 2 && t[0].dir === t[1].dir && t[1].after === 0) return t[0].dir === 'left' ? 'u-left' : 'u-right'
  return 'custom'
}
/** Turns for an everyday shape on a stair of `n` rises. */
export function shapeTurns(shape: Exclude<StairShape, 'custom'>, n: number): StairTurn[] {
  const treads = Math.max(1, n - 1)
  const dir = shape.endsWith('left') ? 'left' : 'right'
  if (shape === 'straight') return []
  if (shape.startsWith('l')) return [{ after: Math.min(3, Math.max(0, treads - 2)), dir, steps: 1 }]
  // half turn: up half way, a half landing, and back alongside
  return [
    { after: Math.max(1, Math.ceil((treads - 1) / 2)), dir, steps: 1 },
    { after: 0, dir, steps: 0 },
  ]
}

/** The same staircase climbed from its other end: what was the top becomes the bottom. */
export function reverseStair(s: Stair, n: number): Pick<Stair, 'x' | 'y' | 'angle' | 'turns'> {
  const lay = stairLayout(s, n)
  const runs = [...lay.runs].reverse()
  const made = [...lay.turns].reverse()
  // a flat second half of a landing has to follow the half that takes the step
  const turns: StairTurn[] = made.map((t, k) => ({ after: runs[k] ?? 0, dir: t.dir === 'left' ? 'right' : 'left', steps: t.steps }))
  for (let k = 0; k + 1 < turns.length; k++)
    if (turns[k].steps === 0 && turns[k + 1].after === 0 && turns[k + 1].steps === 1) {
      turns[k].steps = 1
      turns[k + 1].steps = 0
    }
  return { x: lay.head.x, y: lay.head.y, angle: Math.atan2(-lay.headDir.y, -lay.headDir.x), turns }
}

/** An attic over a lower roof — an extension, a porch, a garage: beside the storeys above, not one of them. */
export const sideAttic = (l: Level): boolean => l.attic?.over !== undefined
/** The attic over the parts of a storey that have nothing else built on them. */
export const sideAtticOver = (b: Building, l: Level): Level | undefined => b.levels.find((x) => x.attic?.over === l.id)

/** Storeys from the bottom of a building up. The attic is always the last: one just added, with nothing on it yet for the roof to go over, can have its floor the higher of the two. */
export const goingUp = (p: Level, q: Level): number => Number(!!p.attic && !sideAttic(p)) - Number(!!q.attic && !sideAttic(q)) || p.elevation - q.elevation

/** The storey over this one, if the building has one. */
export function levelAbove(b: Building, level: Level): Level | undefined {
  if (level.attic) return undefined
  return b.levels.filter((l) => !sideAttic(l) && l.elevation > level.elevation + 0.01).sort(goingUp)[0]
}
/** The storey a stair on `level` climbs to: the attic over a lower roof where that is what it comes up in. */
export function stairTo(b: Building, level: Level, st: Stair): Level | undefined {
  const up = levelAbove(b, level)
  const side = sideAtticOver(b, level)
  if (!side) return up
  const { head } = stairLayout(st, stairCount(st, stairRise(b, level)))
  return side.rooms.some((r) => pointInPoly(head, r.poly)) ? side : up
}
/** Height a stair on this level climbs: to the level above, or one storey when there is none yet. */
export function stairRise(b: Building, level: Level, st?: Stair): number {
  const up = st ? stairTo(b, level, st) : levelAbove(b, level)
  return up ? up.elevation - level.elevation : level.height + 0.3
}

/** Lift-button names for a building's levels: G for the one at ground, 1, 2… above it and B1, B2… below. */
export function levelTags(b: Building): Map<string, string> {
  const sorted = b.levels.filter((l) => !sideAttic(l)).sort(goingUp)
  const g = sorted.reduce((best, l, i) => (Math.abs(l.elevation) < Math.abs(sorted[best].elevation) ? i : best), 0)
  const tags = new Map(sorted.map((l, i) => [l.id, l.attic ? 'A' : i === g ? 'G' : i > g ? String(i - g) : `B${g - i}`]))
  // over a lower roof: GA is the attic over part of the ground floor
  for (const l of b.levels) if (sideAttic(l)) tags.set(l.id, `${tags.get(l.attic!.over!) ?? ''}A`)
  return tags
}

const STOREYS = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor', 'Sixth floor']
/** Half a metre down is a step down to the kitchen; further than that is below ground. */
export const BELOW_GROUND = -0.5

/** What a storey at this height is called unless it is given a name: by how many are under it, above ground or below. */
export function storeyName(b: Building, elevation: number, exceptId?: string): string {
  const own = b.levels.filter((l) => !l.attic && l.id !== exceptId)
  if (elevation < BELOW_GROUND) {
    const over = own.filter((l) => l.elevation < BELOW_GROUND && l.elevation > elevation + 0.01).length
    return over ? `Basement ${over + 1}` : 'Basement'
  }
  const n = own.filter((l) => l.elevation >= BELOW_GROUND && l.elevation < elevation - 0.01).length
  return STOREYS[n] ?? `Level ${n}`
}

/** A storey as it is spoken of in the middle of a sentence: the ground floor, or Flat 2 where it has been given a name of its own. */
export const theStorey = (l: Pick<Level, 'name'>): string => (/^((ground|first|second|third|fourth|fifth|sixth) floor|basement|attic)$/i.test(l.name.trim()) ? `the ${l.name.trim().toLowerCase()}` : l.name)

export function levelBelow(b: Building, level: Level): Level | undefined {
  if (sideAttic(level)) return b.levels.find((l) => l.id === level.attic!.over)
  return b.levels.filter((l) => !l.attic && l.elevation < level.elevation - 0.01).sort((p, q) => q.elevation - p.elevation)[0]
}

/** Whether two stretches cross, other than by meeting at an end. */
function cross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const side = (p: Vec2, q: Vec2, r: Vec2) => {
    const n = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
    return Math.abs(n) < 1e-9 ? 0 : Math.sign(n)
  }
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}

/** Whether an outline crosses over itself, like a bow tie. */
export function crossesItself(poly: Vec2[]): boolean {
  const n = poly.length
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1) && cross(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return true
  return false
}

/** Whether an outline can be a room: it has some floor to it, is the same way round as it was, and does not cross itself. */
export function soundOutline(poly: Vec2[], was: Vec2[]): boolean {
  const a = polyArea(poly)
  return Math.abs(a) >= 0.1 && Math.sign(a) === Math.sign(polyArea(was)) && !crossesItself(poly)
}

// ───────────────────────── Enclosed spaces ─────────────────────────

/** A point that is certainly inside the polygon (the centroid of an L-shape may not be). */
export function interiorPoint(poly: Vec2[]): Vec2 {
  const c = centroid(poly)
  if (pointInPoly(c, poly)) return c
  const bb = bbox(poly)
  let best: { p: Vec2; w: number } | null = null
  for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const y = bb.minY + (bb.maxY - bb.minY) * f
    const xs: number[] = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
    }
    xs.sort((p, q) => p - q)
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const w = xs[i + 1] - xs[i]
      if (!best || w > best.w) best = { p: v((xs[i] + xs[i + 1]) / 2, y), w }
    }
    if (best && best.w > 0.2) break
  }
  return best?.p ?? c
}

/**
 * Places inside an outline to try in turn, the most central first: its middle, then others set out on a
 * grid across it, nearest the middle first. For choosing somewhere in a room that will do — to stand, say —
 * when the middle itself will not.
 */
export function spotsIn(poly: Vec2[], across = 8): Vec2[] {
  if (poly.length < 3) return poly.length ? [poly[0]] : []
  const mid = interiorPoint(poly)
  const bb = bbox(poly)
  const n = Math.max(2, Math.round(across))
  const grid: Vec2[] = []
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const q = v(bb.minX + ((bb.maxX - bb.minX) * (i + 0.5)) / n, bb.minY + ((bb.maxY - bb.minY) * (j + 0.5)) / n)
      if (pointInPoly(q, poly)) grid.push(q)
    }
  grid.sort((p, q) => dist(p, mid) - dist(q, mid))
  return [mid, ...grid]
}

/** Parameter along ab where it properly crosses cd, if it does. */
function crossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number | undefined {
  const r = sub(b, a)
  const q = sub(d, c)
  const den = r.x * q.y - r.y * q.x
  if (Math.abs(den) < 1e-9) return undefined
  const ac = sub(c, a)
  const t = (ac.x * q.y - ac.y * q.x) / den
  const u = (ac.x * r.y - ac.y * r.x) / den
  return t > 1e-6 && t < 1 - 1e-6 && u > -1e-6 && u < 1 + 1e-6 ? t : undefined
}

/**
 * Somewhere in the middle of an outline that is in none of the smaller ones inside it: the middle itself where that is
 * clear of them, and otherwise the place with the most room round it. For the name of a room with another inside it,
 * and for somewhere to stand in it.
 */
export function clearMiddle(poly: Vec2[], inner: Vec2[][] = []): Vec2 {
  const mid = interiorPoint(poly)
  if (!inner.length) return mid
  const space = (q: Vec2) => (inner.some((o) => pointInPoly(q, o)) ? -1 : Math.min(...[poly, ...inner].map((o) => Math.min(...o.map((a, i) => closestOnSeg(q, a, o[(i + 1) % o.length]).d)))))
  if (space(mid) > 0.6) return mid
  let best = { q: mid, worth: 0 }
  for (const q of spotsIn(poly, 16)) {
    const worth = Math.min(space(q), 1.5) - dist(q, mid) * 0.02
    if (worth > best.worth) best = { q, worth }
  }
  return best.q
}

/** About how far it is across an outline the narrow way: exactly that for a box, whatever its length. Less than the thickness of a wall or so, it is the gap between two walls and not somewhere. */
export function acrossOf(poly: Vec2[]): number {
  const half = poly.reduce((s, a, i) => s + dist(a, poly[(i + 1) % poly.length]), 0) / 2
  return (half - Math.sqrt(Math.max(0, half * half - 4 * Math.abs(polyArea(poly))))) / 2
}

/**
 * Find every area that a set of wall lines closes in. Walls may cross, meet
 * part-way along each other, overlap or stop short; loose ends are ignored.
 * Each area comes back as a polygon wound the same way as a hand-drawn room.
 * However small it is it counts, down to the boxing round a pipe.
 */
export function detectFaces(input: { a: Vec2; b: Vec2 }[], narrowest = 0.15): Vec2[][] {
  const Q = 0.012 // ends closer than this are the same corner
  const segs = input.filter((s) => dist(s.a, s.b) > Q)

  // 1. corners, merging any that sit on top of each other
  const nodes: Vec2[] = []
  const grid = new Map<string, number[]>()
  const cell = (n: number) => Math.floor(n / Q)
  const nodeOf = (p: Vec2): number => {
    const cx = cell(p.x)
    const cy = cell(p.y)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const i of grid.get(`${cx + dx},${cy + dy}`) ?? []) if (dist(nodes[i], p) <= Q) return i
    const i = nodes.push(p) - 1
    const k = `${cx},${cy}`
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k)!.push(i)
    return i
  }

  // 2. cut every line wherever another one touches or crosses it
  const edges = new Map<string, [number, number]>()
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    const L = dist(s.a, s.b)
    const ts = [0, 1]
    for (let j = 0; j < segs.length; j++) {
      if (i === j) continue
      const o = segs[j]
      for (const q of [o.a, o.b]) {
        const c = closestOnSeg(q, s.a, s.b)
        if (c.d < Q * 0.8) ts.push(c.t)
      }
      const t = crossing(s.a, s.b, o.a, o.b)
      if (t !== undefined) ts.push(t)
    }
    ts.sort((p, q) => p - q)
    let prev = nodeOf(s.a)
    for (let k = 1; k < ts.length; k++) {
      if ((ts[k] - ts[k - 1]) * L < Q * 0.5 && k < ts.length - 1) continue
      const n = nodeOf(lerp(s.a, s.b, ts[k]))
      if (n !== prev) {
        const key = n < prev ? `${n}-${prev}` : `${prev}-${n}`
        edges.set(key, [prev, n])
      }
      prev = n
    }
  }

  // 3. drop loose ends: a wall that stops short encloses nothing
  const adj = new Map<number, Set<number>>()
  const link = (a: number, b: number) => {
    if (!adj.has(a)) adj.set(a, new Set())
    adj.get(a)!.add(b)
  }
  for (const [a, b] of edges.values()) {
    link(a, b)
    link(b, a)
  }
  let pruned = true
  while (pruned) {
    pruned = false
    for (const [n, set] of adj) {
      if (set.size !== 1) continue
      const other = [...set][0]
      adj.get(other)?.delete(n)
      adj.delete(n)
      pruned = true
    }
  }

  // 4. walk round each area, always taking the sharpest turn to the same side
  const ring = new Map<number, number[]>()
  for (const [n, set] of adj) {
    if (set.size < 2) continue
    const p = nodes[n]
    ring.set(n, [...set].sort((a, b) => Math.atan2(nodes[a].y - p.y, nodes[a].x - p.x) - Math.atan2(nodes[b].y - p.y, nodes[b].x - p.x)))
  }
  const seen = new Set<string>()
  const faces: Vec2[][] = []
  for (const [start, list] of ring)
    for (const first of list) {
      if (seen.has(`${start}>${first}`)) continue
      const loop: number[] = []
      let u = start
      let w = first
      let guard = 0
      while (!seen.has(`${u}>${w}`) && guard++ < 20000) {
        seen.add(`${u}>${w}`)
        loop.push(u)
        const around = ring.get(w)
        if (!around) break
        const next = around[(around.indexOf(u) + 1) % around.length]
        u = w
        w = next
      }
      if (loop.length < 3 || u !== start) continue
      let poly = loop.map((i) => nodes[i])
      // the walk goes the "wrong" way round real areas and the right way round the outside
      const area = polyArea(poly)
      if (area >= 0 || acrossOf(poly) < narrowest) continue
      poly = poly.reverse()
      // drop corners that are only a junction on a straight run
      const clean = poly.filter((q, i) => {
        const a = poly[(i + poly.length - 1) % poly.length]
        const b = poly[(i + 1) % poly.length]
        const cr = (q.x - a.x) * (b.y - q.y) - (q.y - a.y) * (b.x - q.x)
        return Math.abs(cr) > 1e-4 * Math.max(1, dist(a, q) * dist(q, b))
      })
      if (clean.length >= 3) faces.push(clean.map((q) => v(round(q.x, 0.001), round(q.y, 0.001))))
    }
  return faces
}
