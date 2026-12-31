// The spaces cables are run through: the void between two storeys, the one
// over the top ceiling and the one under a suspended ground floor. Each has an
// area with structure to carry a cable, openings where there is none (the
// stairwells), and joists that run one way or the other.

import type { Building, JoistDir, Level, Room, Vec2 } from '../model/types'
import { bbox, closestOnSeg, dist, insetPoly, levelAbove, levelBelow, levelWalls, pointInPoly, v } from './geom'
import { lanternsOver, openRoof } from './glass'
import { enclosedRooms, inRegions, merge, type Region } from './regions'
import { stairWells } from './stairs'
import { kept, keptFor } from './still'

/** Joists are set out at 400 mm centres. */
export const JOIST_CENTRES = 0.4

export function floorType(b: Building, l: Level): 'timber' | 'solid' {
  if (l.floor) return l.floor
  return levelBelow(b, l) ? 'timber' : 'solid'
}

const spans = new WeakMap<Level, JoistDir>()
/** Joists span the shorter way across a building, so they run along its shorter side. */
const defaultJoists = (l: Level): JoistDir =>
  kept(spans, l, () => {
    const pts = enclosedRooms(l).flatMap((r) => r.poly)
    if (!pts.length) return 'y'
    const bb = bbox(pts)
    return bb.maxX - bb.minX <= bb.maxY - bb.minY ? 'x' : 'y'
  })
export const floorJoists = (l: Level): JoistDir => l.joists ?? defaultJoists(l)
export const roomJoists = (l: Level, r: Room | undefined): JoistDir => r?.joists ?? floorJoists(l)
export const ceilingJoists = (l: Level): JoistDir => l.ceilingJoists ?? floorJoists(l)

const grown = new WeakMap<Level, Vec2[][]>()
/**
 * The rooms of a storey taken out to the outside face of their walls, so that
 * rooms drawn a wall's thickness apart still make one floor.
 */
export function roomsOut(l: Level): Vec2[][] {
  return kept(grown, l, () => enclosedRooms(l).map((r) => insetPoly(r.poly, -0.15)))
}

export interface VoidSpace {
  key: string
  /** Where there is a floor or ceiling to carry a cable. */
  region: Region[]
  /** Openings through it, where a cable has nothing to be fixed to. */
  wells: Vec2[][]
  /** Rooms on the storey that have no ceiling, a conservatory or a greenhouse: a cable up there is along the frame of the roof. */
  open?: Vec2[][]
  /** A solid floor: nothing can be run through it. */
  solid: boolean
  /** The underside of a roof: cables are clipped along the rafters, not taken through them. */
  rafters?: boolean
  /** The storey whose floor joists these are; undefined where they are ceiling joists. */
  floorOf?: Level
  /** The storey whose ceiling this is the top of, if any. */
  ceilingOf?: Level
  grid?: Grid
}

const spaces = new WeakMap<Building, Map<string, VoidSpace>>()

function remember(b: Building, key: string, make: () => VoidSpace): VoidSpace {
  const at = keptFor(spaces, b)
  if (!at) return make()
  let m = at.get(b)
  if (!m) at.set(b, (m = new Map()))
  let s = m.get(key)
  if (!s) m.set(key, (s = make()))
  return s
}

/** The void over a storey: between it and the one above, or the loft over the top one. */
export function voidAbove(b: Building, l: Level): VoidSpace {
  return remember(b, `a:${l.id}`, () => {
    const up = levelAbove(b, l)
    // over a room with no ceiling there is only the roof: with nothing else on the storey to run a cable over, that is said by a hole
    const open = l.rooms.filter((r) => openRoof(b, l, r))
    const region = merge([...roomsOut(open.length ? { ...l, rooms: l.rooms.filter((r) => !open.includes(r)) } : l), ...(up ? roomsOut(up) : [])])
    return {
      key: `a:${l.id}`,
      region,
      wells: [...(up ? stairWells(b, l, 0) : []), ...lanternsOver(b, l), ...(region.length ? [] : open.map((r) => r.poly))],
      ...(open.length ? { open: open.map((r) => r.poly) } : {}),
      solid: up ? floorType(b, up) === 'solid' : false,
      floorOf: up,
      ceilingOf: l,
      ...(l.attic ? { rafters: true } : {}),
    }
  })
}

/** The void under a storey's floor. */
export function voidUnder(b: Building, l: Level): VoidSpace {
  const down = levelBelow(b, l)
  if (down) return voidAbove(b, down)
  return remember(b, `u:${l.id}`, () => ({
    key: `u:${l.id}`,
    region: merge(roomsOut(l)),
    wells: [],
    solid: floorType(b, l) === 'solid',
    floorOf: l,
  }))
}

/** Which way the joists run at a place in a void. */
function joistsAt(s: VoidSpace, q: Vec2): JoistDir {
  if (s.floorOf) {
    const room = enclosedRooms(s.floorOf).find((r) => pointInPoly(q, r.poly))
    return roomJoists(s.floorOf, room)
  }
  return s.ceilingOf ? ceilingJoists(s.ceilingOf) : 'y'
}

/** How far a place is from the edge of an area; 0 inside it. */
export function gapTo(regions: Region[], q: Vec2): number {
  if (inRegions(q, regions)) return 0
  let best = Infinity
  for (const reg of regions)
    for (const ringPts of reg)
      for (let i = 0; i < ringPts.length; i++) {
        const d = closestOnSeg(q, ringPts[i], ringPts[(i + 1) % ringPts.length]).d
        if (d < best) best = d
      }
  return best
}

const HAIR = 1e-6
/** Whether a place is in an area, or no further than that from the edge of it. It is asked hundreds of times over for every cable, so nothing is made on the way. */
function within(regions: Region[], q: Vec2, slack: number): boolean {
  if (inRegions(q, regions)) return true
  for (const reg of regions)
    for (const ring of reg)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = [ring[j], ring[i]]
        // what is further than that from the box round an edge is further from the edge
        if (q.x < Math.min(a.x, b.x) - slack - HAIR || q.x > Math.max(a.x, b.x) + slack + HAIR || q.y < Math.min(a.y, b.y) - slack - HAIR || q.y > Math.max(a.y, b.y) + slack + HAIR) continue
        if (closestOnSeg(q, a, b).d <= slack) return true
      }
  return false
}

/** The piece of an area a place is in, or right up against. */
export function pieceAt(regions: Region[], q: Vec2, slack = 0.25): number {
  for (let i = 0; i < regions.length; i++) if (inRegions(q, [regions[i]])) return i
  let best = -1
  let bd = slack
  for (let i = 0; i < regions.length; i++) {
    const d = gapTo([regions[i]], q)
    if (d <= bd) {
      bd = d
      best = i
    }
  }
  return best
}

/** The nearest place on the outside edge of a piece of an area. */
export function nearestEdge(reg: Region, q: Vec2): Vec2 {
  let best = reg[0][0]
  let bd = Infinity
  const outer = reg[0]
  for (let i = 0; i < outer.length; i++) {
    const c = closestOnSeg(q, outer[i], outer[(i + 1) % outer.length])
    if (c.d < bd) {
      bd = c.d
      best = c.pt
    }
  }
  return best
}

const WELL_EDGE = 0.12
const EDGE_SLACK = 0.2

const insets = new WeakMap<Vec2[], Vec2[]>()
function wellCore(w: Vec2[]): Vec2[] {
  let c = insets.get(w)
  if (!c) insets.set(w, (c = insetPoly(w, WELL_EDGE)))
  return c
}

/** Whether a place in a void is in an opening: there is no floor or ceiling there to run a cable on. */
export const inWell = (s: VoidSpace, q: Vec2): boolean => s.wells.some((w) => pointInPoly(q, wellCore(w)))

/** Whether a cable can lie at this place in a void. */
export function canRun(s: VoidSpace, q: Vec2, slack = EDGE_SLACK): boolean {
  if (inWell(s, q)) return false
  // nothing drawn yet: there are no edges to keep within
  return !s.region.length || within(s.region, q, slack)
}

/** Whether a straight run between two places stays where a cable can lie. */
function clearRun(s: VoidSpace, a: Vec2, b: Vec2): boolean {
  const L = dist(a, b)
  const n = Math.max(1, Math.ceil(L / 0.1))
  for (let i = 0; i <= n; i++) {
    const q = v(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)
    if (!canRun(s, q)) return false
  }
  return true
}

// ───────────────────────── Finding a way round ─────────────────────────

interface Grid {
  x0: number
  y0: number
  nx: number
  ny: number
  ok: Uint8Array
}
const CELL = 0.2

/** By the corners of what they are of. The same floor in the next house has the same one, and so has the floor upstairs when a wall down here is moved. */
const grids = new Map<string, Grid>()

function gridOf(s: VoidSpace): Grid {
  if (s.grid) return s.grid
  const key = JSON.stringify([s.region, s.wells])
  const had = grids.get(key)
  if (had) return (s.grid = had)
  const pts = s.region.flatMap((reg) => reg[0])
  const bb = pts.length ? bbox(pts) : { minX: 0, minY: 0, maxX: 1, maxY: 1 }
  const x0 = bb.minX - CELL * 2
  const y0 = bb.minY - CELL * 2
  const nx = Math.max(1, Math.ceil((bb.maxX - bb.minX) / CELL) + 5)
  const ny = Math.max(1, Math.ceil((bb.maxY - bb.minY) / CELL) + 5)
  const ok = new Uint8Array(nx * ny)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) ok[j * nx + i] = canRun(s, v(x0 + i * CELL, y0 + j * CELL), 0.12) ? 1 : 0
  if (grids.size > 40) grids.clear()
  const g = { x0, y0, nx, ny, ok }
  grids.set(key, g)
  return (s.grid = g)
}

function nearestCell(g: Grid, q: Vec2): number {
  let best = -1
  let bd = Infinity
  for (let j = 0; j < g.ny; j++) {
    const dy = g.y0 + j * CELL - q.y
    // as far off one way alone as the nearest so far is in all
    if (Math.abs(dy) >= bd) continue
    for (let i = 0; i < g.nx; i++) {
      const dx = g.x0 + i * CELL - q.x
      if (!g.ok[j * g.nx + i] || Math.abs(dx) >= bd) continue
      const d = Math.hypot(dx, dy)
      if (d < bd) {
        bd = d
        best = j * g.nx + i
      }
    }
  }
  return best
}

/** A* over the grid, four ways, with a charge for every corner so runs stay straight. */
function search(g: Grid, from: number, to: number): number[] | null {
  if (from < 0 || to < 0) return null
  const N = g.nx * g.ny
  // state: cell × direction arrived from (0-3), plus a start state
  const cost = new Float32Array(N * 5).fill(Infinity)
  const prev = new Int32Array(N * 5).fill(-1)
  const tx = to % g.nx
  const ty = Math.floor(to / g.nx)
  const h = (c: number) => Math.abs((c % g.nx) - tx) + Math.abs(Math.floor(c / g.nx) - ty)
  // the ones still to be looked at, the most promising on top, each with how long the way through it would be at best
  const open: number[] = []
  const best: number[] = []
  const swap = (i: number, j: number) => {
    const [s, f] = [open[i], best[i]]
    open[i] = open[j]
    best[i] = best[j]
    open[j] = s
    best[j] = f
  }
  const push = (s: number, f: number) => {
    let i = open.push(s) - 1
    best.push(f)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (best[parent] <= best[i]) break
      swap(parent, i)
      i = parent
    }
  }
  const pop = () => {
    const top = open[0]
    swap(0, open.length - 1)
    open.pop()
    best.pop()
    for (let i = 0; ; ) {
      const l = i * 2 + 1
      const r = l + 1
      let m = i
      if (l < open.length && best[l] < best[m]) m = l
      if (r < open.length && best[r] < best[m]) m = r
      if (m === i) break
      swap(m, i)
      i = m
    }
    return top
  }
  const start = from * 5 + 4
  cost[start] = 0
  push(start, h(from))
  const DX = [1, -1, 0, 0]
  const DY = [0, 0, 1, -1]
  while (open.length) {
    const s = pop()
    const c = Math.floor(s / 5)
    const d = s % 5
    if (c === to) {
      const out: number[] = []
      let cur = s
      while (cur >= 0) {
        out.push(Math.floor(cur / 5))
        cur = prev[cur]
      }
      return out.reverse()
    }
    const cx = c % g.nx
    const cy = Math.floor(c / g.nx)
    for (let k = 0; k < 4; k++) {
      const x = cx + DX[k]
      const y = cy + DY[k]
      if (x < 0 || y < 0 || x >= g.nx || y >= g.ny) continue
      const n = y * g.nx + x
      if (!g.ok[n]) continue
      const ns = n * 5 + k
      const nc = cost[s] + 1 + (d !== 4 && d !== k ? 1.5 : 0)
      if (nc < cost[ns]) {
        cost[ns] = nc
        prev[ns] = s
        push(ns, nc + h(n))
      }
    }
  }
  return null
}

const tidy = (pts: Vec2[]): Vec2[] => {
  const out: Vec2[] = []
  for (const q of pts) {
    if (out.length && dist(out[out.length - 1], q) < 0.02) continue
    // drop the middle of three in a line
    while (out.length >= 2) {
      const a = out[out.length - 2]
      const b = out[out.length - 1]
      const cross = (b.x - a.x) * (q.y - b.y) - (b.y - a.y) * (q.x - b.x)
      const along = (b.x - a.x) * (q.x - b.x) + (b.y - a.y) * (q.y - b.y)
      if (Math.abs(cross) < 1e-4 && along >= 0) out.pop()
      else break
    }
    out.push(q)
  }
  return out
}

/**
 * A square route between two places in a void that stays on the floor or
 * ceiling structure and goes round any opening. `blocked` is set when there is
 * no such way and the straight run is given instead.
 */
export function routeInVoid(s: VoidSpace, a: Vec2, b: Vec2): { pts: Vec2[]; blocked: boolean } {
  const dx = Math.abs(b.x - a.x)
  const dy = Math.abs(b.y - a.y)
  if (dx < 0.05 || dy < 0.05) {
    if (clearRun(s, a, b)) return { pts: [a, b], blocked: false }
  } else {
    // one corner, long leg first; the other way round if that one is in the way
    const c1 = dx >= dy ? v(b.x, a.y) : v(a.x, b.y)
    const c2 = dx >= dy ? v(a.x, b.y) : v(b.x, a.y)
    for (const c of [c1, c2]) if (clearRun(s, a, c) && clearRun(s, c, b)) return { pts: [a, c, b], blocked: false }
  }
  const g = gridOf(s)
  const cells = search(g, nearestCell(g, a), nearestCell(g, b))
  if (!cells) return { pts: dx < 0.05 || dy < 0.05 ? [a, b] : [a, dx >= dy ? v(b.x, a.y) : v(a.x, b.y), b], blocked: true }
  const mid = cells.map((c) => v(g.x0 + (c % g.nx) * CELL, g.y0 + Math.floor(c / g.nx) * CELL))
  // line the first and last legs up with the two ends, so the run leaves and arrives square
  const align = (list: Vec2[], end: Vec2) => {
    if (list.length < 2) return
    const alongX = Math.abs(list[1].x - list[0].x) > Math.abs(list[1].y - list[0].y)
    let n = 1
    while (n < list.length && (alongX ? Math.abs(list[n].y - list[0].y) < 1e-6 : Math.abs(list[n].x - list[0].x) < 1e-6)) n++
    const moved = list.slice(0, n).map((q) => (alongX ? v(q.x, end.y) : v(end.x, q.y)))
    if (moved.every((q) => canRun(s, q)) && (n >= list.length || clearRun(s, moved[n - 1], list[n]))) for (let i = 0; i < n; i++) list[i] = moved[i]
  }
  align(mid, a)
  mid.reverse()
  align(mid, b)
  mid.reverse()
  return { pts: tidy([a, ...mid, b]), blocked: false }
}

/** How many joists a run crosses. */
export function joistsCrossed(s: VoidSpace, pts: Vec2[]): number {
  if (s.solid || s.rafters) return 0
  let across = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const dir = joistsAt(s, v((a.x + b.x) / 2, (a.y + b.y) / 2))
    across += dir === 'x' ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x)
  }
  return Math.round(across / JOIST_CENTRES)
}

// ───────────────────────── Along the walls ─────────────────────────

/** The shortest way between two places on the walls of a storey, keeping to the walls. */
export function wallRoute(l: Level, a: Vec2, b: Vec2): Vec2[] | null {
  const walls = levelWalls(l)
  if (!walls.length) return null
  const key = (q: Vec2) => `${Math.round(q.x * 10)}:${Math.round(q.y * 10)}`
  const nodes = new Map<string, { q: Vec2; next: { k: string; d: number }[] }>()
  const node = (q: Vec2) => {
    const k = key(q)
    if (!nodes.has(k)) nodes.set(k, { q, next: [] })
    return k
  }
  const ends = walls.flatMap((w) => [w.a, w.b])
  let ka = ''
  let kb = ''
  const onWall = (q: Vec2) => {
    let best: { i: number; t: number; d: number; pt: Vec2 } | null = null
    walls.forEach((w, i) => {
      const c = closestOnSeg(q, w.a, w.b)
      if (!best || c.d < best.d) best = { i, t: c.t, d: c.d, pt: c.pt }
    })
    return best as { i: number; t: number; d: number; pt: Vec2 } | null
  }
  const wa = onWall(a)
  const wb = onWall(b)
  if (!wa || !wb || wa.d > 0.4 || wb.d > 0.4) return null
  walls.forEach((w, i) => {
    const on: { t: number; q: Vec2 }[] = [
      { t: 0, q: w.a },
      { t: 1, q: w.b },
    ]
    for (const e of ends) {
      const c = closestOnSeg(e, w.a, w.b)
      if (c.d < 0.12 && c.t > 0.001 && c.t < 0.999) on.push({ t: c.t, q: c.pt })
    }
    if (wa.i === i) on.push({ t: wa.t, q: wa.pt })
    if (wb.i === i) on.push({ t: wb.t, q: wb.pt })
    on.sort((p, q) => p.t - q.t)
    for (let j = 0; j < on.length; j++) {
      const k = node(on[j].q)
      if (wa.i === i && on[j].q === wa.pt) ka = k
      if (wb.i === i && on[j].q === wb.pt) kb = k
      if (j === 0) continue
      const pk = node(on[j - 1].q)
      if (pk === k) continue
      const d = dist(on[j - 1].q, on[j].q)
      nodes.get(pk)!.next.push({ k, d })
      nodes.get(k)!.next.push({ k: pk, d })
    }
  })
  if (!ka || !kb) return null
  const best = new Map<string, number>([[ka, 0]])
  const from = new Map<string, string>()
  const todo = new Set<string>([ka])
  while (todo.size) {
    let cur = ''
    let cd = Infinity
    for (const k of todo) {
      const d = best.get(k) ?? Infinity
      if (d < cd) {
        cd = d
        cur = k
      }
    }
    todo.delete(cur)
    if (cur === kb) break
    for (const e of nodes.get(cur)!.next) {
      const nd = cd + e.d
      if (nd < (best.get(e.k) ?? Infinity)) {
        best.set(e.k, nd)
        from.set(e.k, cur)
        todo.add(e.k)
      }
    }
  }
  if (!best.has(kb)) return null
  const out: Vec2[] = []
  for (let k: string | undefined = kb; k; k = from.get(k)) out.push(nodes.get(k)!.q)
  out.reverse()
  return tidy([a, ...out, b])
}
