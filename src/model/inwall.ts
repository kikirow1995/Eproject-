// Which doors and windows have a wall round them. It is apart from the rest that there is about them (openings.ts), because
// whatever changes a storey needs it, and the first page is not to wait for what is only wanted once one is being put in.

import { closestOnSeg, dist, levelWalls, v } from '../geom/geom'
import type { Level, Opening } from './types'

/** How far an opening may stand off the line of its wall and still be in it. */
export const IN_WALL = 0.15

/** What something in a wall is called in the middle of a sentence. A garage door is that, and not a door that anybody walks in by. */
export function openingWord({ kind, style }: Pick<Opening, 'kind' | 'style'>): string {
  if (kind === 'gap') return 'archway'
  if (kind === 'door' && style === 'roller') return 'roller shutter'
  return kind === 'door' && (style === 'upover' || style === 'sectional' || style === 'sidehung') ? 'garage door' : kind
}

/** Make a change to the walls of a storey, and take out the doors and windows it leaves with no wall round them. */
export function keepOpenings(l: Level, edit: () => void) {
  const inWall = () => {
    const walls = levelWalls(l)
    return new Set(l.openings.filter((o) => walls.some((w) => dist(w.a, w.b) > 0.01 && closestOnSeg(v(o.x, o.y), w.a, w.b).d < IN_WALL)).map((o) => o.id))
  }
  const before = inWall()
  edit()
  if (!before.size) return
  const after = inWall()
  // one that had no wall to begin with was put there, or left there, some other way: it is not this change's to remove
  if ([...before].some((id) => !after.has(id))) l.openings = l.openings.filter((o) => !before.has(o.id) || after.has(o.id))
}
