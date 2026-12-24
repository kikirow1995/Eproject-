// Where an item goes when it is tapped into the 3D view, and what to tell the
// person holding it. Nothing here touches the app's state.

import { findLevel } from '../elec/routes'
import { dist, levelWalls, nearestWall, round, snapV, v } from '../geom/geom'
import { kindName, pointKind } from './catalog'
import { headAt } from '../geom/attic'
import type { Building, ID, Level, Placed, Point, Project } from './types'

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
}

/** The height something fixed overhead goes at: the ceiling, or the slope of the roof in an attic. */
export const headOver = (b: Building, l: Level, q: { x: number; y: number }) => Math.max(0.05, Math.round(headAt(b, l, v(q.x, q.y)) * 1000) / 1000)

/**
 * Change what an item is. One that now belongs somewhere else — the ceiling and not the wall — goes to the usual height
 * there, and so does one that was still at the usual height for what it was. A height that was chosen is kept.
 */
export function swapKind(p: Project, pt: Point, kind: string) {
  const loc = findLevel(p, pt.buildingId, pt.levelId)
  const usual = (k: ReturnType<typeof pointKind>) => (k.mount === 'ceiling' && loc && !loc.b.grounds ? headOver(loc.b, loc.l, pt) : k.h)
  const [was, now] = [pointKind(pt.kind), pointKind(kind)]
  if (was.mount !== now.mount || Math.abs(pt.h - usual(was)) < 0.005) pt.h = usual(now)
  pt.kind = kind
}

/** Turn a tap in the 3D view into a place for an item, or say why it cannot go there. */
export function placedIn3D(p: Project, kind: string, hit: Hit3D): Placed | { error: string } {
  const loc = findLevel(p, hit.buildingId, hit.levelId)
  if (!loc) return { error: 'Tap a wall, the floor or the ceiling inside a building.' }
  const base = { buildingId: hit.buildingId, levelId: hit.levelId }
  const local = v(hit.x, hit.y)
  const board = kind === 'board'
  const k = pointKind(kind)
  if (board || k.mount === 'wall') {
    const std = board ? 1.6 : k.h
    const walls = levelWalls(loc.l)
    const { out } = hit
    // near a corner it is the wall that was tapped, not the one it meets; and always on the side it was tapped from
    const alike = out && walls.filter((w) => Math.abs((w.b.y - w.a.y) * out.x - (w.b.x - w.a.x) * out.y) > 0.7 * dist(w.a, w.b))
    const nw = (alike && nearestWall(alike, local, 0.7)) ?? nearestWall(walls, local, hit.surface === 'wall' ? 0.7 : 1.2)
    if (!nw) return { error: 'That goes on a wall — tap a wall, or the floor right beside one.' }
    const n = out && nw.normal.x * out.x + nw.normal.y * out.y < -0.1 ? v(-nw.normal.x, -nw.normal.y) : nw.normal
    let h = std
    if (hit.surface === 'wall') {
      // the standard height when tapped near it, else wherever was tapped (above a worktop, say)
      const up = round(hit.up, 0.05)
      h = Math.abs(up - std) <= 0.45 ? std : Math.max(0.05, Math.min(headAt(loc.b, loc.l, nw.pt) - 0.05, up))
    }
    return { ...base, x: round(nw.pt.x, 0.01), y: round(nw.pt.y, 0.01), h, angle: Math.atan2(n.y, n.x) }
  }
  if (hit.surface === 'wall') return { error: k.mount === 'ceiling' ? 'That goes on the ceiling — tap the floor underneath where you want it.' : 'That stands on the floor — tap the floor where you want it.' }
  const g = snapV(local, 0.05)
  return { ...base, x: g.x, y: g.y, h: k.mount === 'ceiling' ? headOver(loc.b, loc.l, g) : k.h, angle: 0 }
}

/** What to tell someone holding an item, in a line. */
export function placeHint(kind: string, in3d: boolean, outdoors = false): string {
  if (kind === 'board') return outdoors ? 'Tap the ground where the feeder pillar stands' : 'Tap a wall to mount the board there'
  const k = pointKind(kind)
  const name = kindName(kind)
  if (outdoors) return `${name}: tap the ground where it ${k.mount === 'floor' ? 'stands' : 'goes'}`
  if (k.mount === 'wall') return `${name}: tap a wall to fit it${in3d ? '' : ` — it goes on ${Math.round(k.h * 1000)} mm up`}`
  if (k.mount === 'ceiling') return in3d ? `${name}: tap the floor under where it goes, or the ceiling` : `${name}: tap where it goes on the ceiling`
  return `${name}: tap the floor where it goes`
}
