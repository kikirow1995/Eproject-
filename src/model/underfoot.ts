// What the floor of a room is laid with where nobody has chosen anything for it, by the kind of room it is. Out of doors it goes by the name.

import type { Room, RoomType } from './types'

/** What a floor is laid with, and the colour it is. */
export interface FloorFinish {
  pattern: 'boards' | 'tiles' | 'carpet' | 'concrete' | 'lawn' | 'patio' | 'decking' | 'paving' | 'gravel'
  tone: number
  /** The size of the pattern, where it is not the usual one: half gives small tiles. */
  size?: number
}

const PLAIN: FloorFinish = { pattern: 'concrete', tone: 0xd3d1cb }
const FLOORS: Record<RoomType, FloorFinish> = {
  living: { pattern: 'boards', tone: 0xffffff },
  dining: { pattern: 'boards', tone: 0xffffff },
  hall: { pattern: 'boards', tone: 0xffffff },
  cupboard: { pattern: 'boards', tone: 0xf2ede4 },
  loft: { pattern: 'boards', tone: 0xf4e9d6 },
  kitchen: { pattern: 'tiles', tone: 0xe0d9cd },
  utility: { pattern: 'tiles', tone: 0xd3d2cc, size: 0.5 },
  porch: { pattern: 'tiles', tone: 0xcfc3b2, size: 0.5 },
  conservatory: { pattern: 'tiles', tone: 0xe3dac9 },
  bathroom: { pattern: 'tiles', tone: 0xcddcde, size: 0.5 },
  ensuite: { pattern: 'tiles', tone: 0xcddcde, size: 0.5 },
  wc: { pattern: 'tiles', tone: 0xcddcde, size: 0.5 },
  bedroom: { pattern: 'carpet', tone: 0xcfc8bd },
  landing: { pattern: 'carpet', tone: 0xc8bfb0 },
  stairs: { pattern: 'carpet', tone: 0xc8bfb0 },
  corridor: { pattern: 'carpet', tone: 0xb9bbb9 },
  office: { pattern: 'carpet', tone: 0xa6b1bd },
  garage: { pattern: 'concrete', tone: 0xbfbeba },
  plant: { pattern: 'concrete', tone: 0xbfbeba },
  store: { pattern: 'concrete', tone: 0xc9c6bf },
  commercial: { pattern: 'concrete', tone: 0xd6d6d2 },
  outdoor: { pattern: 'lawn', tone: 0xffffff },
  other: PLAIN,
}

/** Words in the name of somewhere out of doors that say what is underfoot there. Anything else is grass. */
const UNDERFOOT: [RegExp, FloorFinish][] = [
  [/\b(deck|decking)\b/i, { pattern: 'decking', tone: 0xffffff }],
  [/\b(patio|terrace|balcony|slabs?)\b/i, { pattern: 'patio', tone: 0xffffff }],
  [/\b(gravel|shingle)\b/i, { pattern: 'gravel', tone: 0xffffff }],
  [/\b(drive|driveway|parking|car ?park|yard|courtyard|path|forecourt|paving|carport|loading|street|road|pavement)\b/i, { pattern: 'paving', tone: 0xd9d2cb }],
]

/** What there is underfoot in a room, by the kind of room it is — or, out of doors, by what it is called. */
export function floorOf(r: Pick<Room, 'type' | 'name'>): FloorFinish {
  if (r.type !== 'outdoor') return FLOORS[r.type] ?? PLAIN
  return UNDERFOOT.find(([say]) => say.test(r.name))?.[1] ?? FLOORS.outdoor
}
