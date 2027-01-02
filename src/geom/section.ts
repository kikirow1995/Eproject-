// The shape of a section of a wall square-on: what there is of it once the doors and windows that are in the wall have been left open, and
// the middle of it as well where it is only a frame. It is made to this in 3D, and drawn to it on the wall.

import type { Asset, Level } from '../model/types'
import { outline } from './arch'
import { v } from './geom'
import { cutOut, type Region } from './regions'

/** Lower than this it stands on the floor. */
const LOW = 0.1

/** Along it from its middle, and up from its foot. */
export function sectionFace(l: Pick<Level, 'openings'>, a: Asset): Region[] {
  const half = a.w / 2
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  const holes = l.openings.flatMap((o) => {
    const [dx, dy] = [o.x - a.x, o.y - a.y]
    const [along, out] = [dx * c + dy * s, dy * c - dx * s]
    // the wall is behind it: as far as the middle of a thick one
    const on = Math.abs(Math.sin(o.angle - a.angle)) < 0.05 && out < 0.02 && out > -a.d / 2 - 0.35
    return on && Math.abs(along) < half + o.width / 2 && o.sill < a.h + a.ht && o.sill + o.height > a.h ? [outline(o, along).map((q) => v(q.x, q.y - a.h))] : []
  })
  const f = a.frame && a.frame < half - 0.01 ? a.frame : 0
  // one that stands on the floor is open at the foot, and any other goes all the way round
  const foot = a.h < LOW ? -1 : f
  if (f && a.ht - f > Math.max(0, foot) + 0.01) holes.push([v(f - half, foot), v(half - f, foot), v(half - f, a.ht - f), v(f - half, a.ht - f)])
  return cutOut([v(-half, 0), v(half, 0), v(half, a.ht), v(-half, a.ht)], holes)
}
