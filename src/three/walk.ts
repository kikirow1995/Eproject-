// Walking about a job: what there is to stand on at any place, what is in the way, and where to
// start from. All of it is worked out from the drawing alone, with no screen, so that it can be tested.

import { worldPos } from '../elec/routes'
import { headAt } from '../geom/attic'
import { collisionSegs } from '../geom/doors'
import {
  bbox,
  buildingBounds,
  centroid,
  closestOnSeg,
  dist,
  fromSite,
  levelBelow,
  levelWalls,
  norm,
  openingsOnWall,
  pointInPoly,
  polyArea,
  spotsIn,
  stairAt,
  stairCount,
  stairLayout,
  stairRise,
  stairTo,
  sub,
  toSite,
  v,
} from '../geom/geom'
import { enclosedRooms, onFloor } from '../geom/regions'
import { wellOf } from '../geom/stairs'
import { kept } from '../geom/still'
import { pointKind } from '../model/catalog'
import { GROUND_KIND, groundAt, groundHeight, isArea, isLine } from '../model/ground'
import { isGarageDoor } from '../model/openstyles'
import { showsAsset, withFurniture } from '../model/site'
import { libOf } from '../model/library'
import type { Building, Ground, ID, Level, Project, Stair, Vec2 } from '../model/types'

/** The height of the eye over the floor. */
export const EYE = 1.62
/** The least headroom in an attic that anyone would go into, on hands and knees. */
export const CRAWL = 0.75
/** The biggest change of floor height that can be walked over in one go. */
export const STEP = 0.55
/** How near a wall anyone gets, from the middle of it. */
export const BODY = 0.24
/** And how near the face of it, where it is a thick one. Any nearer and the eye is through that, and sees what is in the wall. */
const FACE = 0.13
/** How thick a flight of stairs is under each of its steps, as well as the depth of a step. */
export const FLIGHT = 0.18
/** With less room than this overhead nobody stands up straight. */
const UPRIGHT = 1.9
/** What is lower than a knee is stepped over, and what is above the head is walked under. */
const KNEE = 0.45
const HEAD = 1.6

export interface Standing {
  y: number
  levelId: ID
  buildingId: ID
  /** On a flight of stairs: how high each of its steps is. */
  rise?: number
  /** Out of doors, on the ground itself. */
  out?: boolean
  /** How much room there is overhead, where there is not enough to stand up in: under the slope of a roof, or a flight of stairs. */
  head?: number
}

/** Something that cannot be walked through, along a line on the site. */
export interface Barrier {
  a: Vec2
  b: Vec2
  y0: number
  y1: number
  /** How near its line anyone can get. */
  r: number
  /** Which ends of it are at a way through, where it is as near as to any wall: nobody would get through a narrow door in a thick one. */
  cut?: [boolean, boolean]
  /** A wall of a building, and the storey it is on. */
  buildingId?: ID
  levelId?: ID
}

/** The storey of a building that is at ground level. */
export const groundLevel = (b: Building): Level => b.levels.reduce((m, l) => (Math.abs(l.elevation) < Math.abs(m.elevation) ? l : m), b.levels[0])

export function nearest(list: Standing[], y: number): Standing | undefined {
  let best: Standing | undefined
  for (const c of list) if (!best || Math.abs(c.y - y) < Math.abs(best.y - y)) best = c
  return best
}

/** How much room there is under the flights of a storey over a place on its floor. Where no flight passes over it, there is no end to it. */
export function underFlight(b: Building, l: Level, local: Vec2): number {
  let head = Infinity
  for (const st of l.stairs ?? []) {
    const rise = stairRise(b, l, st)
    const lay = stairLayout(st, stairCount(st, rise))
    const t = stairAt(lay, local)
    if (t) head = Math.min(head, (t.i * rise) / lay.n - FLIGHT - rise / lay.n)
  }
  return head
}

/** How much room there is over a step of a flight, `y` up from the floor of its storey. Where the floor above is open for it, there is no end to that either. */
function overStep(b: Building, l: Level, st: Stair, local: Vec2, y: number): number {
  const up = stairTo(b, l, st)
  const well = up && wellOf(b, l, st)
  return !up || (well && pointInPoly(local, well)) ? Infinity : Math.min(l.height, up.elevation - l.elevation) - y
}

/** How much room there is over somebody at a place on a storey, with their feet at a height: under the slope of a roof, a flight of stairs, or the floor above the foot of one. */
export function roomOverhead(b: Building, l: Level, local: Vec2, feet: number): number {
  const y = feet - l.elevation
  const roof = l.attic ? headAt(b, l, local) - y : Infinity
  if (Math.abs(y) < 0.05) return Math.min(roof, underFlight(b, l, local))
  const on = (l.stairs ?? []).find((st) => stairAt(stairLayout(st, stairCount(st, stairRise(b, l, st))), local))
  return Math.min(roof, on ? overStep(b, l, on, local, y) : Infinity)
}

/**
 * Every height someone could be standing at for a place on the site: the
 * ground outside, each floor that reaches that far, and any step or landing
 * of a flight that passes over it. A floor is left out where it is open for a
 * flight to come up through, and it and a step alike where there is not the
 * headroom to get there even on hands and knees — unless it is only being
 * asked what floor is down there.
 * The ground outside is reckoned to belong to the building being walked round.
 */
export function standingAt(p: Project, x: number, z: number, round: ID, anyHead = false): Standing[] {
  const out: Standing[] = []
  // indoors at ground height the building's own floor stands in for the ground
  let indoors = false
  for (const b of p.buildings) {
    // the garden — the grounds of a site — is no building: what is underfoot there is the ground itself
    if (b.grounds) continue
    const local = fromSite(b, v(x, z))
    let bounds: ReturnType<typeof buildingBounds> | undefined
    for (const l of b.levels) {
      const under = levelBelow(b, l)
      const underRise = under ? l.elevation - under.elevation : 0
      // floor to stand on: in or beside a room, where stairs from below arrive, or anywhere over the building while the storey is still bare
      let floor = onFloor(l, local)
      if (!floor && l.rooms.length === 0) {
        bounds ??= buildingBounds(b)
        floor = local.x > bounds.minX - 0.3 && local.x < bounds.maxX + 0.3 && local.y > bounds.minY - 0.3 && local.y < bounds.maxY + 0.3
      }
      let plain = true
      for (const st of under?.stairs ?? []) {
        if (stairTo(b, under!, st)?.id !== l.id) continue
        const lay = stairLayout(st, stairCount(st, underRise))
        const well = wellOf(b, under!, st)
        if (well && pointInPoly(local, well)) plain = false
        else if (!floor && dist(local, { x: lay.head.x + lay.headDir.x * 0.45, y: lay.head.y + lay.headDir.y * 0.45 }) < 1) floor = true
      }
      if (floor && Math.abs(l.elevation) < 0.6) indoors = true
      for (const st of l.stairs ?? []) {
        const rise = stairRise(b, l, st)
        const lay = stairLayout(st, stairCount(st, rise))
        const t = stairAt(lay, local)
        if (!t) continue
        if (Math.abs(l.elevation) < 0.6) indoors = true
        const f = t.i / lay.n
        const head = overStep(b, l, st, local, f * rise)
        if (head < CRAWL && !anyHead) continue
        out.push({ y: l.elevation + f * rise, levelId: f > 0.5 ? (stairTo(b, l, st)?.id ?? l.id) : l.id, buildingId: b.id, rise: rise / lay.n, ...(head < UPRIGHT ? { head } : {}) })
      }
      if (!plain || !floor) continue
      // in an attic, and in under the stairs, as far as there is room to crawl
      const head = Math.min(l.attic ? headAt(b, l, local) : Infinity, underFlight(b, l, local))
      if (head >= CRAWL || anyHead) out.push({ y: l.elevation, levelId: l.id, buildingId: b.id, ...(head < UPRIGHT ? { head } : {}) })
    }
  }
  if (!indoors) {
    const b = p.buildings.find((q) => q.id === round) ?? p.buildings[0]
    // out of doors: the ground as it has been laid there — up on a deck, down in a sunken garden, part-way up a flight of steps
    if (b) out.push({ y: p.ground?.length ? groundHeight(p, v(x, z)) : 0, levelId: groundLevel(b).id, buildingId: b.id, out: true })
  }
  return out
}

// ───────────────────────── What is in the way ─────────────────────────

/** The walls of one storey, less the doorways. */
export const wallsOf = (b: Building, l: Level): Barrier[] =>
  collisionSegs(l).map(({ a, b: z, thick = 0, cut }) => {
    const r = Math.max(BODY, thick / 2 + FACE)
    return { a: toSite(b, a), b: toSite(b, z), y0: l.elevation, y1: l.elevation + l.height, r, ...(r > BODY && cut?.some(Boolean) && { cut }), buildingId: b.id, levelId: l.id }
  })

/** How near one gets to it at so many metres from the one end of it and from the other: nearer and nearer, towards a way through. */
const nearTo = (s: Barrier, from: number, to: number) => Math.min(s.r, s.cut?.[0] ? BODY + from : Infinity, s.cut?.[1] ? BODY + to : Infinity)

export interface Bay {
  a: Vec2
  b: Vec2
  base: number
  top: number
  /** The last one of a straight run. */
  last: boolean
}
/** A fence, hedge or garden wall in short lengths, so that a run over sloping or stepped ground follows it. */
export function fenceBays(p: Pick<Project, 'ground'>, g: Ground): Bay[] {
  const out: Bay[] = []
  const tall = Math.max(0.05, g.level)
  for (let i = 1; i < g.pts.length; i++) {
    const a = g.pts[i - 1]
    const b = g.pts[i]
    const L = dist(a, b)
    if (L < 0.02) continue
    const n = Math.max(1, Math.round(L / 1.8))
    const at = (t: number) => v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
    for (let k = 0; k < n; k++) {
      const s0 = at(k / n)
      const s1 = at((k + 1) / n)
      const ys = [groundHeight(p, s0), groundHeight(p, s1), groundHeight(p, at((k + 0.5) / n))]
      out.push({ a: s0, b: s1, base: Math.min(...ys), top: Math.max(...ys) + tall, last: k === n - 1 })
    }
  }
  return out
}

const fences = new WeakMap<Ground[], Barrier[]>()
/** They go by the ground alone, and are asked for each time that anything has been moved. */
export const fencesOf = ({ ground }: Pick<Project, 'ground'>): Barrier[] =>
  ground
    ? kept(fences, ground, () =>
        ground.filter((g) => isLine(g) && g.pts.length >= 2).flatMap((g) => fenceBays({ ground }, g).map((s) => ({ a: s.a, b: s.b, y0: s.base, y1: s.top, r: (GROUND_KIND[g.kind].thick ?? 0.1) / 2 + 0.2 }))),
      )
    : []

/** Something with a foot so wide and so deep, to walk into: along its longer side, as thick as the shorter, and `room` all round. */
function round(x: number, z: number, y0: number, tall: number, w: number, d: number, turn: number, room: number): Barrier {
  const long = Math.max(w, d)
  const half = (long - Math.min(w, d)) / 2
  const a = w >= d ? turn : turn + Math.PI / 2
  const dx = Math.cos(a) * half
  const dz = Math.sin(a) * half
  return { a: v(x - dx, z - dz), b: v(x + dx, z + dz), y0, y1: y0 + tall, r: Math.min(w, d) / 2 + room }
}

/** All that stands on a storey and is more than ankle high, and what hangs there no higher than a head: a chair can be walked through, and nobody is to be set down in one. */
export const standsAbout = (p: Project, b: Building, l: Level): Barrier[] =>
  p.assets
    .filter((a) => a.levelId === l.id && a.h < EYE && a.h + a.ht > 0.25)
    .map((a) => {
      const w = worldPos(p, a)
      return round(w.x, w.z, w.y, a.ht, a.w, a.d, (b.rotation * Math.PI) / 180 + a.angle, 0.05)
    })

/** Things that stand on the floor or the ground and are big enough to walk into: lamp posts, pillars, machines, cylinders, and the furniture that is walked round and not over or under. */
export function solidsOf(p: Project, show: { points: boolean; assets: boolean; furniture: boolean }, seen: (levelId: ID, circuitId?: ID) => boolean): Barrier[] {
  const out: Barrier[] = []
  const add = (x: number, z: number, y0: number, tall: number, w: number, d: number, turn: number, room = 0.2) => {
    if (tall >= KNEE + 0.05) out.push(round(x, z, y0, tall, w, d, turn, room))
  }
  const turned = (it: { buildingId: ID; angle: number }) => (((p.buildings.find((b) => b.id === it.buildingId)?.rotation ?? 0) * Math.PI) / 180) + it.angle
  if (show.points)
    for (const pt of p.points) {
      const k = pointKind(pt.kind)
      if (k.mount !== 'floor' || !seen(pt.levelId, pt.circuitId)) continue
      const w = worldPos(p, pt)
      if (k.tall) add(w.x, w.z, w.y - pt.h, k.tall, 0.2, 0.2, 0)
      else if (pt.h < 0.5) add(w.x, w.z, w.y - pt.h, pt.h + 0.3, 0.35, 0.3, turned(pt))
    }
  for (const b of p.boards) {
    if (b.kind !== 'feeder-pillar' || !seen(b.levelId)) continue
    const w = worldPos(p, b)
    add(w.x, w.z, w.y - b.h, 1.17, 0.9, 0.45, turned(b))
  }
  for (const a of p.assets) {
    if (a.h > 0.3 || !showsAsset(a, show) || !seen(a.levelId)) continue
    // one that nobody knows the looks of, as they are all for a moment on a slow line, may be a rug: it stops nobody
    const spec = a.lib ? libOf(p, a.lib)?.spec : undefined
    if (a.lib && !(spec?.t === 'model' && spec.solid)) continue
    const w = worldPos(p, a)
    // furniture stands close together, and there is a way between two desks for anybody
    add(w.x, w.z, w.y, a.ht, a.w, a.d, turned(a), withFurniture(a) ? 0.05 : 0.2)
  }
  return out
}

export interface Walker {
  x: number
  z: number
  /** Height of whatever is underfoot. */
  y: number
  buildingId: ID
  levelId: ID
}

/** Whether something is at the height of whoever is walking. In their own building it is the walls of the storey they are on. */
export function inTheWay(s: Barrier, w: Pick<Walker, 'y' | 'buildingId' | 'levelId'>): boolean {
  if (s.levelId && s.buildingId === w.buildingId) return s.levelId === w.levelId
  return s.y0 < w.y + HEAD && s.y1 > w.y + KNEE
}

/** Whether the way from one place to another goes across a line. */
export function crosses(px: number, pz: number, qx: number, qz: number, a: Vec2, b: Vec2): boolean {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const s1 = abx * (pz - a.y) - aby * (px - a.x)
  const s2 = abx * (qz - a.y) - aby * (qx - a.x)
  if (s1 * s2 >= 0) return false
  const dx = qx - px
  const dz = qz - pz
  const t1 = dx * (a.y - pz) - dz * (a.x - px)
  const t2 = dx * (b.y - pz) - dz * (b.x - px)
  return t1 * t2 <= 0
}

/**
 * One short step to a place, going round whatever is in the way and following what is underfoot.
 * `ghost` walks through everything. Nothing comes back where there is no way to go.
 */
export function stepTo(p: Project, w: Walker, x: number, z: number, barriers: Barrier[], ghost = false): Walker | undefined {
  let nx = x
  let nz = z
  if (!ghost)
    for (let pass = 0; pass < 2; pass++)
      for (const s of barriers) {
        if (!inTheWay(s, w)) continue
        // written out in full: this is done for every wall, several times a frame
        const ax = s.b.x - s.a.x
        const az = s.b.y - s.a.y
        const l2 = ax * ax + az * az
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((nx - s.a.x) * ax + (nz - s.a.y) * az) / l2))
        const px = s.a.x + ax * t
        const pz = s.a.y + az * t
        const d = Math.hypot(nx - px, nz - pz)
        if (d >= s.r || d < 1e-6) continue
        const L = s.cut ? Math.sqrt(l2) : 0
        const r = s.cut ? nearTo(s, t * L, (1 - t) * L) : s.r
        if (d >= r) continue
        // put down in the middle of something that is not a wall: free to walk out of it
        if (!s.levelId && closestOnSeg(v(w.x, w.z), s.a, s.b).d < s.r - 0.02) continue
        nx = px + ((nx - px) / d) * r
        nz = pz + ((nz - pz) / d) * r
      }
  // squeezed between a wall and something stood by it, each pushes the other way: never out through the wall
  if (!ghost && barriers.some((s) => s.levelId && inTheWay(s, w) && crosses(w.x, w.z, nx, nz, s.a, s.b))) return undefined
  // floors, steps and stairwells: follow whatever is underfoot, and stop at a drop or a climb too big to step
  const here = nearest(standingAt(p, w.x, w.z, w.buildingId), w.y)
  const reach = (qx: number, qz: number) => {
    const c = nearest(standingAt(p, qx, qz, w.buildingId), w.y)
    // the steps of a flight are walked however steep it has been drawn
    return c && Math.abs(c.y - w.y) <= Math.max(STEP, here?.rise ?? 0, c.rise ?? 0) + 0.02 ? c : undefined
  }
  // somewhere that cannot be stood on (dropped in from elsewhere, say): let the next step sort it out
  const lost = !here || Math.abs(here.y - w.y) > Math.max(STEP, here.rise ?? 0) + 0.02
  let on = reach(nx, nz)
  if (!on && !ghost && !lost) {
    const alongX = reach(nx, w.z)
    const alongZ = alongX ? undefined : reach(w.x, nz)
    if (alongX) nz = w.z
    else if (alongZ) nx = w.x
    else return undefined
    on = alongX ?? alongZ
  }
  if (!on && lost) on = nearest(standingAt(p, nx, nz, w.buildingId), w.y)
  return on ? { x: nx, z: nz, y: on.y, buildingId: on.buildingId, levelId: on.levelId } : { ...w, x: nx, z: nz }
}

// ───────────────────────── Where to stand to begin with ─────────────────────────

/** Out of doors at a place, with nothing in the way of standing there. */
function openAt(p: Project, q: Vec2, round: ID, barriers: Barrier[]): Standing | undefined {
  const on = standingAt(p, q.x, q.y, round)
  const c = on.find((s) => s.out)
  if (!c || on.some((s) => !s.out && Math.abs(s.y - c.y) < 1.5)) return undefined
  // a storey reaches a little way out from its walls: anywhere under a building is not outside it
  if (p.buildings.some((b) => !b.grounds && enclosedRooms(groundLevel(b)).some((r) => pointInPoly(fromSite(b, q), r.poly)))) return undefined
  return barriers.some((s) => s.y0 < c.y + HEAD && s.y1 > c.y + KNEE && closestOnSeg(q, s.a, s.b).d < s.r + 0.06) ? undefined : c
}

export interface Spot {
  at: Vec2
  y: number
  look: { x: number; y: number; z: number }
  buildingId: ID
  levelId: ID
}

/** Somewhere out of doors to stand and look at a building from, square on to a side with a way in where there is one. */
export function outsideOf(p: Project, b: Building, barriers: Barrier[]): Spot | undefined {
  const ground = groundLevel(b)
  const bb = buildingBounds(b)
  if (!ground || !isFinite(bb.minX)) return undefined
  const mid = v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2)
  const dirs: Vec2[] = []
  /** The sides that have nothing but a way in for a car: looked at from there only where there is no door to come to. */
  const drives: Vec2[] = []
  for (const w of levelWalls(ground)) {
    const doors = w.out ? openingsOnWall(ground, w).filter((x) => x.o.kind === 'door') : []
    if (!w.out || !doors.length) continue
    const along = norm(sub(w.b, w.a))
    ;(doors.every((x) => isGarageDoor(x.o)) ? drives : dirs).push(v(-along.y * w.out, along.x * w.out))
  }
  dirs.push(...drives)
  // with no way in drawn yet, the bottom edge of the plan; the other sides only if there is no room there
  dirs.push(v(0, 1), v(0, -1), v(1, 0), v(-1, 0))
  const top = b.levels.reduce((m, l) => Math.max(m, l.elevation + l.height), 0)
  const w = bb.maxX - bb.minX
  const h = bb.maxY - bb.minY
  let any: Spot | undefined
  for (const f of [1, 0.7, 0.45, 1.4])
    for (const dir of dirs) {
      const half = (Math.abs(dir.x) * w + Math.abs(dir.y) * h) / 2
      const wide = Math.abs(dir.y) * w + Math.abs(dir.x) * h
      const back = half + Math.max(7, wide * 0.75, top * 1.5) * f
      const at = toSite(b, v(mid.x + dir.x * back, mid.y + dir.y * back))
      const c = toSite(b, mid)
      const on = openAt(p, at, b.id, barriers)
      const y = on?.y ?? groundHeight(p, at)
      const spot = { at, y, look: { x: c.x, y: y + Math.max(EYE, top * 0.45), z: c.y }, buildingId: b.id, levelId: ground.id }
      if (on) return spot
      any ??= spot
    }
  return any
}

/** Where to begin a walk round the garden or the grounds of a site: on the road in, or else on the biggest piece of ground that has been laid. */
export function startOnGrounds(p: Project, g: Building, barriers: Barrier[]): Spot | undefined {
  const levelId = g.levels[0]?.id
  if (!levelId) return undefined
  const main = p.buildings.find((b) => !b.grounds && b.levels.some((l) => l.rooms.length)) ?? p.buildings.find((b) => !b.grounds)
  const own = (at: Vec2, y: number, look: Vec2): Spot => ({ at, y, look: { x: look.x, y: y + EYE - 0.1, z: look.y }, buildingId: g.id, levelId })
  for (const r of p.roads ?? []) {
    const [a, b] = r.pts
    if (!a) continue
    if (r.kind === 'parking') {
      const c = centroid(r.pts)
      return own(c, groundHeight(p, c), b ?? v(c.x, c.y + 5))
    }
    return own(a, groundHeight(p, a), b ?? v(a.x, a.y + 5))
  }
  const middle = () => {
    const bb = buildingBounds(main!)
    return toSite(main!, isFinite(bb.minX) ? v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2) : v(0, 0))
  }
  const areas = (p.ground ?? []).filter((x) => isArea(x) && x.kind !== 'pond' && x.kind !== 'bed' && x.kind !== 'steps').sort((x, y) => Math.abs(polyArea(y.pts)) - Math.abs(polyArea(x.pts)))
  for (const a of areas) {
    // well out in the open, to see round, rather than squeezed in beside the house
    let best: { q: Vec2; y: number; clear: number } | undefined
    for (const q of spotsIn(a.pts)) {
      const on = groundAt(p, q)?.g === a ? openAt(p, q, g.id, barriers) : undefined
      if (!on) continue
      const clear = barriers.reduce((m, s) => Math.min(m, closestOnSeg(q, s.a, s.b).d), 6)
      if (!best || clear > best.clear + 0.01) best = { q, y: on.y, clear }
      if (clear >= 6) break
    }
    if (best) {
      const c = main ? middle() : centroid(a.pts)
      return own(best.q, best.y, dist(c, best.q) > 0.1 ? c : v(best.q.x, best.q.y - 5))
    }
  }
  if (main) {
    const s = outsideOf(p, main, barriers)
    if (s) return { ...s, buildingId: g.id, levelId }
  }
  return own(v(g.origin.x + 2, g.origin.y + 2), groundHeight(p, v(g.origin.x + 2, g.origin.y + 2)), v(g.origin.x + 2, g.origin.y - 3))
}

/** The rooms of a storey to start in: the biggest first, closed-in ones before labelled patches. */
export function roomsBySize(l: Level) {
  const size = (poly: Vec2[]) => {
    const b = bbox(poly)
    return (b.maxX - b.minX) * (b.maxY - b.minY)
  }
  const inside = enclosedRooms(l)
  return (inside.length ? inside : l.rooms).slice().sort((x, y) => size(y.poly) - size(x.poly))
}

// ───────────────────────── Where somebody was ─────────────────────────

export interface Stood extends Walker {
  yaw: number
  pitch: number
}
/** Where each job was last being walked round, for as long as the app is open: gone back to after a look at the plan, or another screen. */
const stood = new Map<ID, Stood>()
export const remember = (project: ID, at: Stood) => void stood.set(project, at)
export const recall = (project: ID): Stood | undefined => stood.get(project)
