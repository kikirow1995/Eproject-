import type { Building, Level, Opening, Room, Vec2, Vec3 } from '../model/types'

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
  /** Number of rooms sharing this stretch of wall (1 = external). */
  shared: number
  thickness: number
}

const QA = 1e-3

/**
 * Derive unique wall segments for a level from its room polygons. Collinear,
 * overlapping room edges (party walls) are merged so each stretch of wall is
 * emitted exactly once.
 */
export function levelWalls(level: Level): WallSeg[] {
  interface Line {
    // normalised direction and offset identify the infinite line
    dir: Vec2
    off: number
    ivs: [number, number][]
  }
  const lines = new Map<string, Line>()
  for (const room of level.rooms) {
    if (room.open) continue
    const n = room.poly.length
    for (let i = 0; i < n; i++) {
      const a = room.poly[i]
      const b = room.poly[(i + 1) % n]
      if (dist(a, b) < 1e-4) continue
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
      line.ivs.push([Math.min(ta, tb), Math.max(ta, tb)])
    }
  }
  const out: WallSeg[] = []
  for (const line of lines.values()) {
    const cuts = Array.from(new Set(line.ivs.flat().map((t) => Math.round(t * 1000) / 1000))).sort((p, q) => p - q)
    const nrm = v(-line.dir.y, line.dir.x)
    const base = mul(nrm, line.off)
    let cur: { t0: number; t1: number; shared: number } | null = null
    for (let i = 0; i < cuts.length - 1; i++) {
      const t0 = cuts[i]
      const t1 = cuts[i + 1]
      const mid = (t0 + t1) / 2
      const shared = line.ivs.filter(([s, e]) => s - 1e-4 <= mid && mid <= e + 1e-4).length
      if (shared === 0) {
        if (cur) out.push(mk(cur))
        cur = null
        continue
      }
      if (cur && cur.shared === shared && Math.abs(cur.t1 - t0) < 1e-6) cur.t1 = t1
      else {
        if (cur) out.push(mk(cur))
        cur = { t0, t1, shared }
      }
    }
    if (cur) out.push(mk(cur))
    function mk(c: { t0: number; t1: number; shared: number }): WallSeg {
      return {
        a: add(base, mul(line.dir, c.t0)),
        b: add(base, mul(line.dir, c.t1)),
        shared: c.shared,
        thickness: c.shared > 1 ? 0.1 : 0.22,
      }
    }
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

export function roomAt(level: Level | undefined, p: Vec2): Room | undefined {
  if (!level) return undefined
  // Prefer enclosed rooms over open zones, and smaller rooms over larger.
  const hits = level.rooms.filter((r) => pointInPoly(p, r.poly))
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
  hits.sort((a, b) => Number(!!a.open) - Number(!!b.open) || Math.abs(polyArea(a.poly)) - Math.abs(polyArea(b.poly)))
  return hits[0]
}

/** Room for an item that may sit on a wall: nudge along its facing direction. */
export function roomForItem(level: Level | undefined, it: { x: number; y: number; angle: number }): Room | undefined {
  if (!level) return undefined
  const inward = v(it.x + Math.cos(it.angle) * 0.15, it.y + Math.sin(it.angle) * 0.15)
  return roomAt(level, inward) ?? roomAt(level, v(it.x, it.y))
}

// ───────────────────────── Site transforms ─────────────────────────

export function toSite(b: Building, p: Vec2): Vec2 {
  return add(rot(p, (b.rotation * Math.PI) / 180), b.origin)
}
export function fromSite(b: Building, p: Vec2): Vec2 {
  return rot(sub(p, b.origin), (-b.rotation * Math.PI) / 180)
}

export function buildingBounds(b: Building): { minX: number; minY: number; maxX: number; maxY: number } {
  const pts: Vec2[] = []
  for (const l of b.levels) for (const r of l.rooms) pts.push(...r.poly)
  return bbox(pts)
}

export function buildingFootprint(b: Building): Vec2[][] {
  const ground = b.levels[0]
  return ground ? ground.rooms.filter((r) => !r.open).map((r) => r.poly) : []
}

/** Wall segments with door/gap openings removed (for walk-through collision). */
export function collisionSegs(level: Level): { a: Vec2; b: Vec2 }[] {
  const out: { a: Vec2; b: Vec2 }[] = []
  for (const w of levelWalls(level)) {
    const dir = norm(sub(w.b, w.a))
    const L = dist(w.a, w.b)
    const gaps: [number, number][] = []
    for (const o of level.openings) {
      if (o.kind === 'window') continue
      const c = closestOnSeg(v(o.x, o.y), w.a, w.b)
      if (c.d > 0.15) continue
      const t = c.t * L
      gaps.push([t - o.width / 2, t + o.width / 2])
    }
    gaps.sort((p, q) => p[0] - q[0])
    let cur = 0
    for (const [g0, g1] of gaps) {
      if (g0 > cur + 0.01) out.push({ a: add(w.a, mul(dir, cur)), b: add(w.a, mul(dir, Math.min(L, g0))) })
      cur = Math.max(cur, g1)
    }
    if (cur < L - 0.01) out.push({ a: add(w.a, mul(dir, cur)), b: w.b })
  }
  return out
}

export function openingsOnWall(level: Level, w: WallSeg): { o: Opening; t: number }[] {
  const L = dist(w.a, w.b)
  const res: { o: Opening; t: number }[] = []
  for (const o of level.openings) {
    const c = closestOnSeg(v(o.x, o.y), w.a, w.b)
    if (c.d <= 0.15 && c.t > 0 && c.t < 1) res.push({ o, t: c.t * L })
  }
  return res.sort((p, q) => p.t - q.t)
}

export function fmtM(n: number, dp = 2): string {
  return `${n.toFixed(dp)} m`
}
