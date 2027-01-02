// What of a building a tap in 3D can be meant for though it is no piece of its own there: a window in its wall, a door by its leaf or by
// what goes round it, a roof window in its slope, one of the roofs. Sums on a line and a few shapes, with nothing drawn, so that it can be tested.

import { riseOf } from '../geom/arch'
import { guardOf } from '../geom/banisters'
import { closestOnSeg, dist, dot, fromSite, less, levelBelow, levelWalls, nearestWall, norm, openingsOnWall, pointInPoly, roomsAt, sub, throughWall, v, type Length, type WallSeg } from '../geom/geom'
import { glassTop, glassWalls, lowWall } from '../geom/glass'
import { clearRoof } from '../geom/oneroof'
import { inRegions } from '../geom/regions'
import { FLAT_THICK, ROOF_THICK, roofForm, slopeShown } from '../geom/roof'
import { planeOf } from '../geom/roofwindows'
import { kept } from '../geom/still'
import { howOpen, STYLE, swings, wayThrough } from '../model/openstyles'
import type { Hit3D } from '../model/place'
import type { Building, ID, Level, Opening, Vec2, Vec3 } from '../model/types'
import { CUT, isWorked } from './doors'
import { along, intoBlock, type Ray } from './grip'
import { leavesOf } from './inside'
import { roomByWall } from './look'

/** A block stood on a storey: its middle in the plan of the building and over the floor, half its size each way, and how it is turned. */
export interface Block {
  at: Vec3
  half: Vec3
  turn: number
}
/** Something a line comes to, as the tools know it — `opening:<id>` — and how far along the line that is. `glass`: what is behind it is seen through it. */
export interface Part {
  hit: string
  far: number
  glass?: boolean
  /** The storey whose wall it is, and the building, where it is all glass. */
  level?: ID
  buildingId?: ID
}

/** How far to either side of the edge of a doorway a tap is still meant for the door, and how far out from the face of its wall. */
const ROUND = 0.1
const PROUD = 0.03

/** A line on the site as it goes through the plan of a building, its heights measured from the floor of a storey. */
export function within(b: Building, up: number, r: Ray): Ray {
  const from = fromSite(b, v(r.from.x, r.from.z))
  const to = fromSite(b, v(r.from.x + r.way.x, r.from.z + r.way.z))
  return { from: { x: from.x, y: r.from.y - up, z: from.y }, way: { x: to.x - from.x, y: r.way.y, z: to.y - from.y } }
}

/** An upright panel from one place to another. */
const panel = (a: Vec2, b: Vec2, y0: number, y1: number, deep: number): Block => ({
  at: { x: (a.x + b.x) / 2, y: (y0 + y1) / 2, z: (a.y + b.y) / 2 },
  half: { x: dist(a, b) / 2, y: (y1 - y0) / 2, z: deep },
  turn: -Math.atan2(b.y - a.y, b.x - a.x),
})

/** Where an opening can be tapped: all of a window or of a door that is shut; and of a door that is open, or an archway, only its leaf and what goes round it, as through the rest of it is seen what is beyond. */
export function openingBlocks(l: Level, o: Opening, walls: WallSeg[]): Block[] {
  const thick = throughWall(walls, o) || 0.1
  const d = v(Math.cos(o.angle), Math.sin(o.angle))
  const on = (s: number) => v(o.x + d.x * s, o.y + d.y * s)
  const [w, y0, y1] = [o.width / 2, o.sill, Math.min(l.height, o.sill + o.height)]
  const block = (s0: number, s1: number, a0: number, a1: number) => panel(on(s0), on(s1), a0, a1, thick / 2 + PROUD)
  if (o.kind === 'window') return [block(-w, w, y0, y1)]
  const edge = Math.min(ROUND, w / 2)
  // all of what an arch takes up is it
  const spring = y1 - riseOf(o)
  const round = [block(-w - ROUND, -w + edge, y0, y1 + ROUND), block(w - edge, w + ROUND, y0, y1 + ROUND), block(-w, w, spring - 0.02, y1 + ROUND)]
  if (o.kind === 'gap') return round
  const leaves = (open: number | undefined, a0 = 0, a1 = spring) => leavesOf(o, thick, walls, open).map((f) => panel(f.hinge, v(f.hinge.x + f.dir.x * f.long, f.hinge.y + f.dir.y * f.long), a0, a1, 0.05))
  if (!swings(o)) {
    // one that has gone up is over the opening, and of one that folds or slides there is what stands at the side
    const way = wayThrough(o)
    if (!way) return [block(-w, w, y0, y1)]
    return [...round, ...(STYLE[o.style!].moves === 'up' ? [block(-w, w, y1 - 0.3, y1)] : [block(-w, way[0], y0, y1), block(way[1], w, y0, y1)].filter((x) => x.half.x > 0.02))]
  }
  if (!isWorked(o)) return [...round, ...leaves(undefined)]
  const open = howOpen(o)
  return [...round, ...(o.style === 'stable' ? [...leaves(Math.max(0, open - 0.5) * 2, 0, CUT), ...leaves(Math.min(1, open * 2), CUT, y1)] : leaves(open))]
}
/** Whether what is behind one is seen through it: through every window, and a door that is glass for the most part. */
const seenThrough = (o: Opening): boolean => o.kind === 'window' || (o.kind === 'door' && !!o.style && !!STYLE[o.style]?.glass && !o.frosted)

/** The glass of the walls round a room, and in any wall that was drawn as glass: what is not a door or a window in it. */
function panesOf(l: Level): Made[] {
  return glassWalls(l).flatMap((w): Made[] => {
    const L = dist(w.a, w.b)
    const d = norm(sub(w.b, w.a))
    const on = (s: number) => v(w.a.x + d.x * s, w.a.y + d.y * s)
    // of two rooms of glass with a wall between them, either
    const hit = wallOn(l, on(L / 2), v(-d.y, d.x))
    const gaps = openingsOnWall(l, w).map(({ o, t }): Length => [t - o.width / 2, t + o.width / 2])
    return hit ? [{ hit, glass: true, blocks: less([0, L], gaps).map(([s0, s1]) => panel(on(s0), on(s1), lowWall(w.make!, l.height), glassTop(w.make!, l.height), 0.05)) }] : []
  })
}

interface Made {
  hit: string
  blocks: Block[]
  glass?: boolean
}
const parts = new WeakMap<Building, Map<ID, Made[]>>()
/** Everything of the kind on each storey: its openings, and the rails round the stairs that come up to it. */
const partsOf = (b: Building) =>
  kept(
    parts,
    b,
    () =>
      new Map(
        b.levels.map((l) => {
          const walls = levelWalls(l)
          const under = levelBelow(b, l)
          const rails = (under?.stairs ?? []).map((st): Made => ({ hit: `stair:${st.id}`, blocks: guardOf(b, under!, st).rails.map((r) => panel(r.a, r.b, 0, Math.max(r.ya, r.yb), 0.06)) }))
          return [l.id, [...l.openings.map((o): Made => ({ hit: `opening:${o.id}`, blocks: openingBlocks(l, o, walls), glass: seenThrough(o) })), ...panesOf(l), ...rails.filter((x) => x.blocks.length > 0)]]
        }),
      ),
  )

/** The first window, door or rail upstairs that a line comes to, of those storeys that are on show. */
export function partOn(b: Building, r: Ray, shown: (levelId: ID) => boolean): Part | undefined {
  let best: Part | undefined
  for (const l of b.levels) {
    const list = shown(l.id) ? partsOf(b).get(l.id) : undefined
    if (!list?.length) continue
    const own = within(b, l.elevation, r)
    for (const { hit, blocks, glass } of list)
      for (const x of blocks) {
        const far = intoBlock(own, x.at, x.half, x.turn)
        if (far !== undefined && (!best || far < best.far)) best = { hit, far, glass, ...(glass && !hit.startsWith('opening') && { level: l.id, buildingId: b.id }) }
      }
  }
  return best
}

/** The doorway that a line goes through, on a storey that is on show: whether a door stands open in it or there is none, for whoever has one in hand to put there. */
export function doorwayOn(b: Building, r: Ray, shown: (levelId: ID) => boolean): Part | undefined {
  let best: Part | undefined
  for (const l of b.levels) {
    const ways = shown(l.id) ? l.openings.filter((o) => o.kind !== 'window') : []
    const own = ways.length ? within(b, l.elevation, r) : undefined
    for (const o of ways) {
      const d = v((Math.cos(o.angle) * o.width) / 2, (Math.sin(o.angle) * o.width) / 2)
      const x = panel(sub(o, d), v(o.x + d.x, o.y + d.y), o.sill, Math.min(l.height, o.sill + o.height), 0.01)
      const far = intoBlock(own!, x.at, x.half, x.turn)
      if (far !== undefined && (!best || far < best.far)) best = { hit: `opening:${o.id}`, far }
    }
  }
  return best
}

const nearPoly = (q: Vec2, poly: Vec2[], by: number) => pointInPoly(q, poly) || poly.some((a, i) => closestOnSeg(q, a, poly[(i + 1) % poly.length]).d < by)

/** The window in a slope of the roof that a line goes through, from outside or from the attic. */
export function roofWindowOn(b: Building, r: Ray): Part | undefined {
  const own = within(b, 0, r)
  let best: Part | undefined
  for (const h of roofForm(b)?.holes ?? []) {
    if (h.kind !== 'window') continue
    // how high the line is over the slope, at the eye and a metre on
    const over = (s: number) => {
      const q = along(own, s)
      return q.y - h.plane.at(v(q.x, q.z)) - ROOF_THICK
    }
    const [o0, o1] = [over(0), over(1)]
    const far = o0 / (o0 - o1)
    if (!Number.isFinite(far) || far <= 0) continue
    const q = along(own, far)
    if (nearPoly(v(q.x, q.z), h.foot, 0.06) && (!best || far < best.far)) best = { hit: `roofwin:${h.id}`, far, glass: true }
  }
  return best
}

/** The glass of a roof that a line goes through: the room that has it for its own, or that part of the roof. `shown`: whether those over a storey are, by themselves or with the roof of the house. */
export function roofGlassOn(b: Building, r: Ray, shown: (levelId: ID, own: boolean) => boolean): Part | undefined {
  const form = roofForm(b)
  if (!form?.parts.some((x) => clearRoof(x.roof))) return undefined
  const own = within(b, 0, r)
  let best: Part | undefined
  form.faces.forEach((f, i) => {
    const part = form.parts[f.part]
    const plane = f.kind === 'slope' && clearRoof(part.roof) && shown(part.levelId, !!part.room && part.lantern === undefined) ? planeOf(f) : undefined
    if (!plane) return
    const over = (s: number) => {
      const q = along(own, s)
      return q.y - plane.at(v(q.x, q.z))
    }
    const [o0, o1] = [over(0), over(1)]
    const far = o0 / (o0 - o1)
    if (!Number.isFinite(far) || far <= 0 || (best && far > best.far)) return
    const q = along(own, far)
    if (inRegions(v(q.x, q.z), slopeShown(form, i))) best = { hit: part.room ? `room:${part.room}` : `roof:${b.id}:${part.lantern ?? f.part}`, far, glass: true }
  })
  return best
}

/**
 * Which of a building's roofs a place on it belongs to — as its place in the list of them — or which dormer. `q` is on the plan of the
 * building and `y` over the site.
 */
export function roofOn(b: Building, q: Vec2, y: number): string | undefined {
  const form = roofForm(b)
  if (!form) return undefined
  const dormer = form.holes.find((h) => h.kind === 'dormer' && nearPoly(q, h.foot, 0.12) && y > h.h0 - 0.1)
  if (dormer) return `roofwin:${dormer.id}`
  let best: { part: number; off: number } | undefined
  const meant = (part: number, off: number, most: number) => {
    if (off < most && (!best || off < best.off)) best = { part, off }
  }
  for (const f of form.faces) {
    if (f.kind === 'wall') {
      const c = closestOnSeg(q, f.pts[0], f.pts[1]).d
      // the triangle of wall under a slope: as good as any slope, right on the face of it
      if (y > Math.min(...f.pts.map((p) => p.h)) - 0.1) meant(f.part, c, 0.3)
      continue
    }
    const plane = planeOf(f)
    if (plane && nearPoly(q, f.pts, 0.15)) meant(f.part, Math.abs(y - plane.at(q) - ROOF_THICK / 2), 0.3)
  }
  for (const f of form.flats) if (inRegions(q, [f.region]) || f.region.some((ring) => nearPoly(q, ring, 0.05) && !pointInPoly(q, ring))) meant(f.part, Math.max(0, f.h - y, y - f.h - FLAT_THICK), 0.1)
  return best && `roof:${b.id}:${best.part}`
}

/**
 * The wall of a storey that a line comes to, whole, as though nothing had been let into it: where on the face of it, how high, and the way
 * that face looks. `own` is somewhere on the wall that something is on already: that goes on being the wall a little way past its ends and its
 * top, whatever stands in front of it, so that what is slid along it does not jump to another on the way past.
 */
export function wallAlong(b: Building, l: Level, r: Ray, own?: Vec2): Hit3D | undefined {
  const line = within(b, l.elevation, r)
  const eye = v(line.from.x, line.from.z)
  const way = v(line.way.x, line.way.z)
  const walls = levelWalls(l)
  const mine = own && nearestWall(walls, own, 0.7)?.wall
  const on = (w: WallSeg, past: number): (Hit3D & { far: number }) | undefined => {
    const len = dist(w.a, w.b)
    const d = norm(sub(w.b, w.a))
    // the side of it that is looked at, and the face on that side
    const n = dot(sub(eye, w.a), v(-d.y, d.x)) < 0 ? v(d.y, -d.x) : v(-d.y, d.x)
    const a = v(w.a.x + (n.x * w.thickness) / 2, w.a.y + (n.y * w.thickness) / 2)
    const far = dot(sub(a, eye), n) / dot(way, n)
    if (!(far > 0)) return undefined
    const q = along(line, far)
    const s = dot(sub(v(q.x, q.z), a), d)
    if (s < -past || s > len + past || q.y < -past || q.y > l.height + past) return undefined
    const t = Math.max(0, Math.min(len, s))
    return { buildingId: b.id, levelId: l.id, x: a.x + d.x * t, y: a.y + d.y * t, up: Math.max(0, Math.min(l.height, q.y)), surface: 'wall', out: n, far }
  }
  const kept = mine && on(mine, 0.4)
  if (kept) return kept
  return walls.flatMap((w) => on(w, 0.02) ?? []).sort((x, y) => x.far - y.far)[0]
}

/**
 * What a wall is to the tools, tapped at a place just off the face of it with that face looking `out`: the wall itself, where it was
 * drawn as one, and otherwise the room that it goes round — of two, the one it was tapped from, or the one right behind it.
 */
export function wallOn(l: Level, at: Vec2, out: Vec2): string | undefined {
  const seg = levelWalls(l)
    .map((w) => ({ w, c: closestOnSeg(at, w.a, w.b) }))
    .filter(({ w, c }) => c.d < w.thickness / 2 + 0.2 && Math.abs(dot(norm(sub(w.b, w.a)), out)) < 0.7)
    .sort((x, y) => x.c.d - y.c.d)[0]
  if (!seg) return undefined
  // a length of wall may be made up of the sides of several rooms: the one it is part of just here
  const way = norm(sub(seg.w.b, seg.w.a))
  const on = (a: Vec2, b: Vec2) => closestOnSeg(seg.c.pt, a, b).d < 0.02 && Math.abs(dot(norm(sub(b, a)), way)) > 0.99
  const own = (l.walls ?? []).find((w) => on(w.a, w.b))
  if (own) return `wall:${own.id}`
  const round = l.rooms.filter((r) => !r.open && !r.source && r.poly.some((a, i) => on(a, r.poly[(i + 1) % r.poly.length])))
  const q = roomByWall(l, at, out)
  const r = (q && roomsAt(l, q).find((x) => round.includes(x))) ?? round[0]
  return r && `room:${r.id}`
}
