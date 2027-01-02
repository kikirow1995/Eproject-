// What is meant by pressing the building itself, in 3D or on foot, when it is what something is finished in that is wanted: this side of a
// wall, the floor, the ceiling, a roof, a piece of the garden.

import { roomsAt, v } from '../geom/geom'
import { roofForm } from '../geom/roof'
import { takesFinish } from '../model/fabric'
import { isThere, sideAt, type FinishOn } from '../model/finishing'
import { findLevel } from '../elec/routes'
import type { Building, Level, Project, Room, Vec2 } from '../model/types'
import type { Found } from './viewer'

const closed = (l: Level, q: Vec2): Room | undefined => roomsAt(l, q).find((r) => !r.open && r.source !== 'zone')

/** One side of a wall: the walls of the room that it looks into, or the outside of the house. */
function wallFrom(p: Project, b: Building, l: Level, at: Vec2, out: Vec2): FinishOn | undefined {
  const r = [0.3, 0.6].map((k) => closed(l, v(at.x + out.x * k, at.y + out.y * k))).find((x) => x)
  if (r) return { t: 'room', id: r.id, part: 'walls' }
  const on = sideAt(b, l, at, out)
  return on && isThere(p, on) ? on : undefined
}

/** The surface that a tap has come to. Nothing, where it came to something in front of that: a socket, a chair, or a door, unless the wall that is in will do. */
export function surfaceTapped(p: Project, f: Found, through = false): FinishOn | undefined {
  const there = (on: FinishOn) => (isThere(p, on) ? on : undefined)
  const [t, id, part] = f.hit?.split(':') ?? []
  if (t === 'ground' || t === 'road') return there({ t, id })
  if (t === 'building' && !f.at) return there({ t, id })
  // a pillar, a beam or a section of a wall is finished as the rest of the house is, and is what is meant where it was pressed
  if (through && t === 'asset') {
    const a = p.assets.find((x) => x.id === id)
    return takesFinish(a) ? { t, id } : undefined
  }
  const { on } = f
  if (through && t === 'opening' && on?.surface === 'wall') {
    const loc = findLevel(p, on.buildingId, on.levelId)
    return loc && on.out && wallFrom(p, loc.b, loc.l, v(on.x, on.y), on.out)
  }
  if (t && t !== 'room' && t !== 'wall' && t !== 'roof' && t !== 'building') return undefined
  if ((t === 'roof' || t === 'building') && on?.surface !== 'ceiling') {
    const b = p.buildings.find((x) => x.id === id)
    if (!b || !f.end) return t === 'roof' ? there({ t, id, part: Number(part) }) : undefined
    const { at, out, up } = f.end
    // the end of a roof is the outside of the storey that the roof is on; or, from in there, it is a wall of the attic
    const inside = b.levels.find((l) => l.attic && up > l.elevation && closed(l, v(at.x + out.x * 0.3, at.y + out.y * 0.3)))
    const l = inside ?? b.levels.find((x) => x.id === roofForm(b)?.parts[Number(part)]?.levelId)
    return l && wallFrom(p, b, l, at, out)
  }
  const wall = f.wall && findLevel(p, f.wall.buildingId, f.wall.levelId)
  if (wall && f.wall?.out) return wallFrom(p, wall.b, wall.l, f.wall.at, f.wall.out)
  // the name of a room is written over its floor
  if (!on) return t === 'room' ? there({ t, id, part: 'floor' }) : undefined
  const loc = findLevel(p, on.buildingId, on.levelId)
  if (!loc || loc.b.grounds) return undefined
  if (on.surface === 'floor') {
    const r = roomsAt(loc.l, v(on.x, on.y))[0]
    return r && there({ t: 'room', id: r.id, part: 'floor' })
  }
  const r = closed(loc.l, v(on.x, on.y))
  // under the slope of a roof there is no ceiling, and what is done to the walls goes no further than those
  return on.surface === 'ceiling' && r ? there({ t: 'room', id: r.id, part: 'ceiling' }) : undefined
}
