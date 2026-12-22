// A drawing put under the plan of a storey to be traced over: where it lies,
// how big it is, and which way up.

import { v } from '../geom/geom'
import type { Level, Underlay, Vec2 } from './types'

/** A dot of the picture, counted from its middle, as a place on the plan. */
function offPicture(u: Underlay, q: Vec2): Vec2 {
  const t = ((u.turn ?? 0) * Math.PI) / 180
  return v(u.x + (q.x * Math.cos(t) - q.y * Math.sin(t)) * u.scale, u.y + (q.x * Math.sin(t) + q.y * Math.cos(t)) * u.scale)
}

/** The four corners of the drawing on the plan. */
export const traceCorners = (u: Underlay): Vec2[] =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => offPicture(u, v((x * u.w) / 2, (y * u.h) / 2)))

/** Put a drawing under a storey with its middle at a place, some metres across until its scale is set. */
export function layDrawing(l: Level, pic: { id: string; w: number; h: number; name?: string }, at: Vec2, across: number) {
  l.underlay = { photoId: pic.id, x: at.x, y: at.y, scale: across / Math.max(pic.w, pic.h), opacity: 0.6, w: pic.w, h: pic.h, ...(pic.name ? { name: pic.name } : {}) }
}

/**
 * Two places on the drawing are this many metres apart: make it that big. The
 * first of them stays where it is on the plan. From then on it stays put.
 */
export function setTraceScale(u: Underlay, a: Vec2, b: Vec2, metres: number): boolean {
  const now = Math.hypot(b.x - a.x, b.y - a.y)
  if (now < 1e-6 || !(metres > 0)) return false
  const by = metres / now
  u.scale *= by
  u.x = a.x + (u.x - a.x) * by
  u.y = a.y + (u.y - a.y) * by
  u.scaled = true
  delete u.loose
  return true
}

/** Turn it about its own middle, in degrees clockwise. */
export function turnTrace(u: Underlay, degrees: number) {
  const t = Math.round((((degrees % 360) + 360) % 360) * 10) / 10
  if (t) u.turn = t
  else delete u.turn
}

/** Put the drawing of one storey under another as well, free to be moved: a sheet often has two floors side by side. */
export function shareDrawing(from: Level, to: Level) {
  if (from.underlay) to.underlay = { ...from.underlay, loose: true, hidden: undefined }
}
