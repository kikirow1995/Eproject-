// Where an item goes when it is tapped into the 3D view, and what to tell the
// person holding it. Nothing here touches the app's state.

import { findLevel } from '../elec/routes'
import { dist, levelWalls, nearestWall, pointInPoly, round, snapV, v } from '../geom/geom'
import { OTHER, kindName, pointKind } from './catalog'
import { headAt } from '../geom/attic'
import { holding } from '../geom/glass'
import { isBuilt } from './fabric'
import { sidePlace, underBeam, underOf } from './fixings'
import { retypeRecord } from './site'
import type { Building, ID, Level, Placed, Point, Project, Vec2 } from './types'

/** Where a tap in the 3D view landed. */
export interface Hit3D {
  buildingId: ID
  levelId: ID
  /** Building-local plan position. */
  x: number
  y: number
  /** Height above that storey's floor, metres. */
  up: number
  surface: 'wall' | 'floor' | 'ceiling'
  /** On a wall: the way the side of it that is being looked at looks, in the building's own plan. */
  out?: { x: number; y: number }
  /** What it is on that is no wall of the house, and can have something fixed to it: a pillar, or a beam. */
  fixed?: ID
}

/** The height something fixed overhead goes at: the ceiling, or the slope of the roof in an attic. */
export const headOver = (b: Building, l: Level, q: { x: number; y: number }) => Math.max(0.05, Math.round(headAt(b, l, v(q.x, q.y)) * 1000) / 1000)

/**
 * Change what an item is. One that now belongs somewhere else — the ceiling and not the wall — goes to the usual height
 * there, and so does one that was still at the usual height for what it was. A height that was chosen is kept.
 */
export function swapKind(p: Project, pt: Point, kind: string) {
  const loc = findLevel(p, pt.buildingId, pt.levelId)
  const usual = (k: ReturnType<typeof pointKind>) => (k.mount === 'ceiling' && loc && !loc.b.grounds ? underBeam(p, loc.l, pt, headOver(loc.b, loc.l, pt)) : k.h)
  const [was, now] = [pointKind(pt.kind), pointKind(kind)]
  if (was.mount !== now.mount || Math.abs(pt.h - usual(was)) < 0.005) pt.h = usual(now)
  // nor does it look any more like what it was in the library
  if (pt.kind !== kind) delete pt.lib
  pt.kind = kind
  retypeRecord(p, pt, was.id)
}

/** What only ever goes on the outside of a building, and what is put on either side of its walls. All the rest belongs indoors. */
const OUT_OF_DOORS = new Set(['socket-out', 'outside-light', 'floodlight', 'bell-box'])
const EITHER_SIDE = new Set(['ev', 'cctv', 'photocell', 'pir', 'bulkhead', 'isolator', 'pv-isolator', 'inverter', 'battery', 'commando', 'doorbell', 'air-con', 'earth-bar', 'bond', 'meter'])

/**
 * The side of a wall that something goes on: the one it was tapped from. A tap right on the line of an outside wall says
 * which wall it is and not which side of it, so there what belongs indoors goes indoors, and an outside light outside.
 * `near`: how far from the line that still is.
 */
export function sideOf(level: Level, on: { pt: Vec2; normal: Vec2; d: number }, kind: string | undefined, near: number): Vec2 {
  const { pt, normal } = on
  if (on.d > near || (kind && EITHER_SIDE.has(kind))) return normal
  const room = (way: number) => [0.2, 0.45].some((d) => level.rooms.some((r) => pointInPoly(v(pt.x + normal.x * d * way, pt.y + normal.y * d * way), r.poly)))
  const [here, there] = [room(1), room(-1)]
  return here !== there && here === (!!kind && OUT_OF_DOORS.has(kind)) ? v(-normal.x, -normal.y) : normal
}

/**
 * Turn a tap in the 3D view into a place for an item, or say why it cannot go there. `high`: how high one of these goes at a
 * place on a wall, where that depends on the room it is in, and `near`: how far from that it can be tapped and still go there.
 */
export function placedIn3D(p: Project, kind: string, hit: Hit3D, high?: (at: Placed) => number, near = 0.45): Placed | { error: string } {
  const loc = findLevel(p, hit.buildingId, hit.levelId)
  if (!loc) return { error: 'Tap a wall, the floor or the ceiling inside a building.' }
  const base = { buildingId: hit.buildingId, levelId: hit.levelId }
  const local = v(hit.x, hit.y)
  const board = kind === 'board'
  const k = pointKind(kind)
  // out of doors there are no walls to go on: everything stands on the ground where it was tapped, as it does on the plan
  if (loc.b.grounds) {
    const at = { ...base, ...snapV(local, 0.05), h: board ? 0.6 : k.mount === 'ceiling' ? headOver(loc.b, loc.l, local) : k.h, angle: !board && k.mount === 'wall' ? Math.PI / 2 : 0 }
    return high && !board && k.mount === 'wall' ? { ...at, h: high(at) } : at
  }
  const pillar = hit.fixed && (board || k.mount === 'wall') ? p.assets.find((a) => a.id === hit.fixed) : undefined
  if (pillar) {
    const at = sidePlace(pillar, local, board ? 1.6 : k.h, hit.out)
    if (high) at.h = high(at)
    const up = round(hit.up, 0.05)
    if (Math.abs(up - at.h) > near) at.h = up
    // on what it is fixed to, and no higher than that goes
    at.h = Math.max(pillar.h + 0.05, Math.min(pillar.h + pillar.ht - 0.05, at.h))
    return at
  }
  if (board || k.mount === 'wall') {
    const walls = levelWalls(loc.l)
    const { out } = hit
    // near a corner it is the wall that was tapped, not the one it meets; and always on the side it was tapped from
    const alike = out && walls.filter((w) => Math.abs((w.b.y - w.a.y) * out.x - (w.b.x - w.a.x) * out.y) > 0.7 * dist(w.a, w.b))
    const on = (alike && nearestWall(alike, local, 0.7)) ?? nearestWall(walls, local, hit.surface === 'wall' ? 0.7 : 1.2)
    const nw = on?.wall.make ? holding(walls, on, local, board ? 1.6 : k.h, loc.l.height).on : on
    if (!nw) return { error: 'That goes on a wall — tap a wall, or the floor right beside one.' }
    const n = out && nw === on && nw.normal.x * out.x + nw.normal.y * out.y < -0.1 ? v(-nw.normal.x, -nw.normal.y) : nw.normal
    const at = { ...base, x: round(nw.pt.x, 0.01), y: round(nw.pt.y, 0.01), h: board ? 1.6 : k.h, angle: Math.atan2(n.y, n.x) }
    if (high) at.h = high(at)
    if (hit.surface === 'wall') {
      // the roof over a room of glass goes up to the wall of the house: as high as it is on that side of the wall
      const under = loc.l.attic ? nw.pt : v(nw.pt.x + n.x * 0.15, nw.pt.y + n.y * 0.15)
      // the standard height when tapped near it, else wherever was tapped (above a worktop, say)
      const up = round(hit.up, 0.05)
      if (Math.abs(up - at.h) > near) at.h = Math.max(0.05, Math.min(headAt(loc.b, loc.l, under) - 0.05, up))
    }
    if (nw.wall.make) at.h = holding(walls, nw, local, at.h, loc.l.height).h
    return at
  }
  // the side of a beam is as good as the underside of it, for what hangs from there
  const beam = k.mount === 'ceiling' ? p.assets.find((a) => a.id === hit.fixed && isBuilt(a, 'beam')) : undefined
  if (beam) return { ...base, ...underOf(beam, local), h: beam.h, angle: 0 }
  if (hit.surface === 'wall') return { error: k.mount === 'ceiling' ? 'That goes on the ceiling — tap the floor underneath where you want it.' : 'That stands on the floor — tap the floor where you want it.' }
  const g = snapV(local, 0.05)
  return { ...base, x: g.x, y: g.y, h: k.mount === 'ceiling' ? underBeam(p, loc.l, g, headOver(loc.b, loc.l, g)) : k.h, angle: 0 }
}

/** What to tell someone holding an item, in a line. `up`: how high it goes, where that is not as usual. */
export function placeHint(kind: string, in3d: boolean, outdoors = false, up?: number): string {
  if (kind === OTHER) return 'Tap the thing it is about, or the place'
  if (kind === 'board') return outdoors ? 'Tap the ground where the feeder pillar stands' : 'Tap a wall to mount the board there'
  const k = pointKind(kind)
  const name = kindName(kind)
  if (outdoors) return `${name}: tap the ground where it ${k.mount === 'floor' ? 'stands' : 'goes'}`
  if (k.mount === 'wall') return `${name}: tap a wall to fit it${in3d ? '' : ` — it goes on ${Math.round((up ?? k.h) * 1000)} mm up`}`
  if (k.mount === 'ceiling') return in3d ? `${name}: tap the floor under where it goes, or the ceiling` : `${name}: tap where it goes on the ceiling`
  return `${name}: tap the floor where it goes`
}
