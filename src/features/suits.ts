// What each sort of place is done in most. The shelf comes in the order of its files, and what is likeliest for the place in hand is to be
// the first that is seen: tiles for a bathroom, carpet for a bedroom, grass for a lawn.

import { clearRoof } from '../geom/oneroof'
import { roofForm } from '../geom/roof'
import { usedFor, type FinishOn } from '../model/finishing'
import type { LibThing } from '../model/library'
import { findRoom } from '../model/ops'
import type { SurfaceUse } from '../model/surfaces'
import type { GroundKind, Project, Road, RoomType } from '../model/types'
import { floorOf } from '../model/underfoot'

export interface Suits {
  /** The groups that come first, in their order. The rest come after, by name. */
  first: string[]
  /** Some out of any of them that this is nearly always done in, to be put together over all the groups. */
  best?: { name: string; is: (t: LibThing) => boolean }
}

const FIRST: Record<SurfaceUse, string[]> = {
  outside: ['Brick', 'Render', 'Stone', 'Boards', 'Metal', 'Block', 'Paint'],
  inside: ['Paint', 'Tiles', 'Wallpaper', 'Wall panels', 'Boards', 'Render', 'Brick', 'Stone', 'Marble and concrete'],
  floor: ['Wood floors', 'Carpet', 'Tiles', 'Vinyl and rubber', 'Marble and concrete', 'Paving'],
  ceiling: ['Paint', 'Ceilings', 'Boards', 'Wall panels', 'Render'],
  roof: ['Roofing', 'Metal', 'Glass'],
  ground: ['Paving', 'Stone', 'Brick', 'Tiles'],
}
/** A fence is boards before it is anything else. */
const STANDING = ['Boards', 'Metal', 'Brick', 'Stone', 'Block', 'Render']

const FLOORS: [RoomType[], string[]][] = [
  [['bathroom', 'ensuite', 'wc'], ['Tiles', 'Vinyl and rubber', 'Marble and concrete', 'Wood floors']],
  [['kitchen', 'utility', 'conservatory', 'porch'], ['Tiles', 'Marble and concrete', 'Wood floors', 'Vinyl and rubber']],
  [['bedroom', 'landing', 'stairs', 'office', 'corridor'], ['Carpet', 'Wood floors', 'Vinyl and rubber', 'Tiles']],
  [['garage', 'plant', 'store', 'commercial'], ['Marble and concrete', 'Vinyl and rubber', 'Tiles', 'Paving', 'Carpet', 'Metal']],
]
const WALLS: [RoomType[], string[]][] = [
  [['bathroom', 'ensuite', 'wc'], ['Tiles', 'Paint', 'Wall panels', 'Marble and concrete', 'Wallpaper']],
  [['garage', 'plant', 'store'], ['Paint', 'Block', 'Brick', 'Metal', 'Marble and concrete']],
]
const CEILINGS: [RoomType[], string[]][] = [[['office', 'corridor', 'commercial', 'plant', 'store'], ['Ceilings', 'Paint', 'Marble and concrete']]]

const called = (name: string, say: RegExp): Suits['best'] => ({ name, is: (t) => say.test(`${t.name} ${t.words ?? ''}`) })
const SLABS = called('Slabs and flags', /\b(slabs?|flags?)\b/i)
const GROUND: Partial<Record<GroundKind, Suits['best']>> = {
  lawn: called('Grass', /\b(grass|lawn|turf)\b/i),
  patio: SLABS,
  steps: SLABS,
  decking: called('Decking', /\bdecking\b/i),
  paving: called('Blocks and setts', /\b(block paving|pavers|setts|cobbles|printed)\b/i),
  gravel: called('Gravel and chippings', /\b(gravel|shingle|chips|chippings)\b/i),
  bed: called('Soil and bark', /\b(soil|bark|mulch|earth)\b/i),
  fence: called('For a fence', /\bfence\b/i),
  gwall: called('For a garden wall', /\bgarden wall\b/i),
}
const ROADS: Record<Road['kind'], Suits['best']> = {
  road: called('For a road', /\b(tarmac|asphalt|road)\b/i),
  path: called('For a path', /\bpath\b/i),
  parking: called('For parking on', /\b(car park|driveway)\b/i),
}
/** By the words that one goes by, and not by its name: a flat tile is not for a flat roof. */
const FLAT: Suits['best'] = { name: 'For a flat roof', is: (t) => /\bflat\b/i.test(t.words ?? '') }

export function suits(p: Project, on: FinishOn): Suits {
  const use = usedFor(p, on)
  const first = FIRST[use]
  if (on.t === 'room') {
    const r = findRoom(p, on.id)?.r
    const type = r?.type
    if (use === 'ground') return { first, best: r && GROUND[floorOf(r).pattern as GroundKind] }
    const own = (on.part === 'floor' ? FLOORS : on.part === 'walls' ? WALLS : CEILINGS).find(([kinds]) => type && kinds.includes(type))?.[1] ?? []
    return { first: [...own, ...first.filter((g) => !own.includes(g))] }
  }
  if (on.t === 'ground') return { first: use === 'outside' ? STANDING : first, best: GROUND[p.ground?.find((g) => g.id === on.id)?.kind ?? 'lawn'] }
  if (on.t === 'road') return { first, best: ROADS[p.roads?.find((r) => r.id === on.id)?.kind ?? 'road'] }
  if (on.t !== 'roof') return { first }
  const b = p.buildings.find((x) => x.id === on.id)
  const roof = b && roofForm(b)?.parts[on.part]?.roof
  if (roof && clearRoof(roof)) return { first: ['Glass', 'Roofing', 'Metal'] }
  return { first, ...(roof?.kind === 'flat' && { best: FLAT }) }
}
