// Changes to a whole storey or a whole building: how high it is, one dug out
// underneath, and which way the building is turned.

import { bbox, levelPoints, storeyName, toSite, v } from '../geom/geom'
import { openHead } from '../geom/glass'
import { whileStill } from '../geom/still'
import { pointKind } from './catalog'
import { libOf } from './library'
import { newLevel } from './ops'
import type { Asset, Building, ID, Level, Project } from './types'

const mm = (n: number) => Math.round(n * 1000) / 1000

/** What there is between the ceiling of one storey and the floor of the next. */
const FLOOR_DEPTH = 0.3

/** A door that is taller than this was made to go from the floor to the ceiling. */
const FULL = 2.3
/** Whether it hangs from the ceiling: what is out of the library says so itself, however far down it comes, and a cupboard on the wall that goes right up does not. Equipment does where it is over everybody's heads. */
function hangsUp(p: Project, a: Asset): boolean {
  const looks = libOf(p, a.lib)?.spec
  return looks?.t === 'model' ? looks.stands === 'ceiling' : a.h > 1.4
}

/** Give a storey a new height. The storeys over it go up or down with its ceiling, and so does what is fixed to it. */
export function setStoreyHeight(p: Project, b: Building, l: Level, height: number) {
  const by = height - l.height
  if (!by || l.attic) return
  const was = l.height
  const lights = p.points.filter((x) => x.levelId === l.id && pointKind(x.kind).mount === 'ceiling')
  const things = p.assets.filter((x) => x.levelId === l.id && hangsUp(p, x))
  // a conservatory keeps the roof that it has, and what hangs in there keeps to that
  const over = () => whileStill(() => [...lights, ...things].map((x) => openHead(b, l, x) ?? l.height))
  const before = over()
  l.height = height
  for (const x of b.levels) if (!x.attic && x.elevation > l.elevation + 0.01) x.elevation = mm(x.elevation + by)
  over().forEach((up, i) => {
    const thing = things[i - lights.length]
    if (thing && Math.abs(thing.h + thing.ht - before[i]) >= 0.03) return
    const x = thing ?? lights[i]
    x.h = Math.max(0, mm(x.h + up - before[i]))
  })
  // an archway that went right up still does, and so does glass: a door that only just went in under a low ceiling stays the door that it was
  const follows = (o: Level['openings'][number]) => o.kind !== 'door' || o.height > FULL
  for (const o of l.openings) if (follows(o) && Math.abs(o.sill + o.height - was) < 0.025) o.height = Math.max(0.3, mm(height - o.sill))
}

/** Add a storey under all the others, with its ceiling under the lowest floor. */
export function addBasement(b: Building): Level {
  const own = b.levels.filter((l) => !l.attic)
  const low = own.reduce((m, l) => (l.elevation < m.elevation ? l : m), own[0])
  const height = low?.height ?? 2.4
  const elevation = mm((low?.elevation ?? 0) - height - FLOOR_DEPTH)
  const l = newLevel(storeyName(b, elevation), elevation, height)
  b.levels.push(l)
  return l
}

/** Turn a building about its own middle, so that it stays where it stands. */
export function turnBuilding(b: Building, degrees: number) {
  const pts = b.levels.flatMap((l) => levelPoints(l, b))
  const turned = ((degrees % 360) + 360) % 360
  if (pts.length) {
    const bb = bbox(pts)
    const mid = v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2)
    const stood = toSite(b, mid)
    b.rotation = turned
    const now = toSite(b, mid)
    b.origin = v(mm(b.origin.x + stood.x - now.x), mm(b.origin.y + stood.y - now.y))
  } else b.rotation = turned
}

export const levelOf = (p: Project, buildingId: ID, levelId: ID): { b: Building; l: Level } | undefined => {
  const b = p.buildings.find((x) => x.id === buildingId)
  const l = b?.levels.find((x) => x.id === levelId)
  return b && l && { b, l }
}
