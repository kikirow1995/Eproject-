// How much of a plan is drawn, and how often while it is being zoomed. What is well outside what can be seen is left out: on a site
// or in a big building most of it is, once somebody is close enough to work on a room.

import type { Vec2 } from '../model/types'
import type { View } from './clear'

/** A part of the site, in metres, square with the screen. */
export interface Area {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** What can be seen of the site in a drawing `w` wide and `h` high, and `more` times as much beyond each edge of it. */
export const areaOf = (vw: View, w: number, h: number, more = 0): Area => {
  const [dx, dy] = [((0.5 + more) * w) / vw.k, ((0.5 + more) * h) / vw.k]
  return { x0: vw.cx - dx, y0: vw.cy - dy, x1: vw.cx + dx, y1: vw.cy + dy }
}

export const holds = (a: Area, b: Area): boolean => a.x0 <= b.x0 && a.y0 <= b.y0 && a.x1 >= b.x1 && a.y1 >= b.y1

/** Whether any of what lies between these places, or within `more` metres of it, is in an area. */
export function reaches(a: Area, pts: Vec2[], more = 0): boolean {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const q of pts) {
    if (q.x < x0) x0 = q.x
    if (q.x > x1) x1 = q.x
    if (q.y < y0) y0 = q.y
    if (q.y > y1) y1 = q.y
  }
  return x1 >= a.x0 - more && x0 <= a.x1 + more && y1 >= a.y0 - more && y0 <= a.y1 + more
}

/**
 * The part of the site to draw: a screenful beyond every edge of what can be seen, for it to be moved about in without a gap. It is
 * the same one as last time for as long as that will do, so that a small move puts nothing in and takes nothing out.
 */
export function drawnArea(was: Area | undefined, vw: View, w: number, h: number): Area {
  const near = areaOf(vw, w, h, 0.5)
  return was && holds(was, near) && was.x1 - was.x0 <= 2.5 * (near.x1 - near.x0) ? was : areaOf(vw, w, h, 1)
}

/**
 * While a plan is being zoomed its letters and symbols are put back to their proper size every so often, and once it has rested. A
 * big one takes a phone long enough for that to be felt, so the wait goes by how long it `took` last time. In milliseconds.
 */
export const zoomWaits = (took: number): { rest: number; most: number } => {
  const most = Math.max(90, Math.min(400, 3 * took))
  return { most, rest: Math.max(90, Math.min(most, took)) }
}
