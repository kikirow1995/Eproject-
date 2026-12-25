// How a door is hung, for every view of it: on the plan, on its wall, on paper and in 3D.

import type { Opening, Vec2 } from '../model/types'

/** Wider than this, a doorway has a pair of doors. */
export const PAIR = 1.25

export interface Hung {
  /** Which end of the doorway it is hung on: -1 is where it starts, 1 where it ends. */
  end: -1 | 1
  long: number
}
/** The leaves of a door. One is hung on the side it is shown on, and of a pair there is one on each. */
export const hungOn = (o: Pick<Opening, 'width' | 'hinge'>): Hung[] =>
  o.width > PAIR
    ? [
        { end: -1, long: o.width / 2 },
        { end: 1, long: o.width / 2 },
      ]
    : [{ end: o.hinge ? 1 : -1, long: o.width }]

/** How far out into the room it comes, standing open: the end of each leaf. */
export const doorOpen = (o: Opening): Vec2[] =>
  hungOn(o).map(({ end, long }) => {
    const [u, w] = [(end * o.width) / 2, (o.swing ? -1 : 1) * long]
    return { x: o.x + Math.cos(o.angle) * u - Math.sin(o.angle) * w, y: o.y + Math.sin(o.angle) * u + Math.cos(o.angle) * w }
  })
