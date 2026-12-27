// How the marks of the tools — a wall half drawn, the handles on a room — are put on whatever is being drawn on: the plan, which
// is flat and seen from straight above, or the building stood up in 3D and seen from anywhere. Places are given on the site, with
// how high over it where that matters, and come out on the drawing.

import type { Vec2 } from '../model/types'

export interface Ink {
  /** It is seen from straight above, to scale: so much of a metre is so many dots all over it. */
  flat?: boolean
  /** So many dots on the screen, in the drawing's own measure. */
  px(n: number): number
  /** Where a place is on the drawing; nothing where it cannot be seen. With no height, it is on the floor being worked on. */
  at(q: Vec2, high?: number): Vec2 | undefined
  /** A line through places as the `d` of a path: as much of it as can be seen. `high` is one height for all of them, or one for each. */
  path(pts: Vec2[], closed?: boolean, high?: number | number[]): string
  /** How far apart two places look, in dots on the screen. */
  far(a: Vec2, b: Vec2, high?: number): number
}

/** The plan, `k` dots to the metre. */
export const flatInk = (k: number): Ink => ({
  flat: true,
  px: (n) => n / k,
  at: (q) => q,
  path: (pts, closed) => (pts.length ? `M ${pts.map((q) => `${q.x} ${q.y}`).join(' L ')}${closed ? ' Z' : ''}` : ''),
  far: (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * k,
})
