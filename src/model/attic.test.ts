import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { routeOf, worldPos } from '../elec/routes'
import { atticLines, atticOf, headAt, storeys, toEaves } from '../geom/attic'
import { levelAbove, levelTags, rectPoly, v } from '../geom/geom'
import { defaultRoof, roofForm, roofLevel } from '../geom/roof'
import { canHaveAttic, makeAttic, settleAttics } from './attic'
import { placeAuto } from './auto'
import { buildDemo } from './demo'
import { addBoard, addLevel, addRoom, addWall, newProject, removeLevel } from './ops'
import { headOver, placedIn3D } from './place'
import type { Project } from './types'

/** A change made the way the app makes one: then the attics are put right. */
const change = (p: Project, fn: (d: Project) => void) => settleAttics(produce(p, fn), p)

/** One storey, 8 m by 6 m, with a 35° gable: the ridge runs along x at y = 3. */
function bungalow(pitch = 35): Project {
  const p = newProject('Test')
  const b = p.buildings[0]
  addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'living', 'Living')
  return change(
    produce(p, () => undefined),
    (d) => void (d.buildings[0].roof = { ...defaultRoof('gable'), pitch }),
  )
}

describe('an attic', () => {
  it('comes with a pitched roof, as a storey with a room in it', () => {
    const p = bungalow()
    const b = p.buildings[0]
    const l = atticOf(b)!
    expect(l.name).toBe('Attic')
    expect(l.elevation).toBeCloseTo(2.6, 3)
    expect(l.rooms).toHaveLength(1)
    expect(l.rooms[0].type).toBe('loft')
    // to the ridge: half of 6 m (and the wall) at 35°, less the joists
    expect(l.height).toBeGreaterThan(1.8)
    expect(l.height).toBeLessThan(2.2)
    expect(levelTags(b).get(l.id)).toBe('A')
    // and the roof still sits on the storey below it
    expect(roofLevel(b)!.id).toBe(b.levels[0].id)
    expect(roofForm(b)!.base).toBeCloseTo(2.4, 6)
  })

  it('is not made under a flat roof, or one too shallow to get into', () => {
    expect(atticOf(change(bungalow(), (d) => void (d.buildings[0].roof = defaultRoof('flat'))).buildings[0])).toBeUndefined()
    const low = bungalow(15)
    expect(atticOf(low.buildings[0])).toBeUndefined()
    expect(canHaveAttic(low.buildings[0])).toBe(true)
  })

  it('has headroom that follows the slope', () => {
    const b = bungalow().buildings[0]
    const l = atticOf(b)!
    const mid = headAt(b, l, v(4, 3))
    expect(mid).toBeCloseTo(l.height, 2)
    expect(headAt(b, l, v(4, 1.5))).toBeCloseTo(mid - 1.5 * Math.tan((35 * Math.PI) / 180), 2)
    expect(headAt(b, l, v(4, 0.05))).toBe(0)
    const e = toEaves(b, l, v(4, 2))
    expect(e.x).toBeCloseTo(4, 3)
    expect(e.y).toBeLessThan(0.6)
    expect(atticLines(b, l, 1.5).ridges).toHaveLength(1)
    expect(atticLines(b, l, 1.5).head).toHaveLength(2)
  })

  it('goes up and down with the roof, and what hangs in it goes too', () => {
    let p = bungalow()
    const id = atticOf(p.buildings[0])!.id
    p = change(p, (d) => {
      const b = d.buildings[0]
      placeAuto(d, 'light', { buildingId: b.id, levelId: id, x: 4, y: 2, h: headOver(b, atticOf(b)!, v(4, 2)), angle: 0 })
    })
    const was = p.points[0].h
    p = change(p, (d) => void (d.buildings[0].roof!.pitch = 45))
    const b = p.buildings[0]
    expect(p.points[0].h).toBeGreaterThan(was + 0.3)
    expect(p.points[0].h).toBeCloseTo(headAt(b, atticOf(b)!, v(4, 2)), 2)
    // slid down towards the eaves, it comes down with the slope
    p = change(p, (d) => void (d.points[0].y = 1))
    expect(p.points[0].h).toBeCloseTo(headAt(b, atticOf(b)!, v(4, 1)), 2)
    p = change(p, (d) => void (d.buildings[0].levels[0].height = 3))
    expect(atticOf(p.buildings[0])!.elevation).toBeCloseTo(3.2, 3)
  })

  it('spreads with the walls below until it has been altered by hand', () => {
    let p = bungalow()
    p = change(p, (d) => void (d.buildings[0].levels[0].rooms[0].poly = rectPoly(v(0, 0), v(10, 6))))
    expect(Math.max(...atticOf(p.buildings[0])!.rooms[0].poly.map((q) => q.x))).toBeCloseTo(10, 3)
    p = change(p, (d) => {
      const b = d.buildings[0]
      const l = atticOf(b)!
      l.rooms[0].name = 'Studio'
      addWall(d, b.id, l.id, v(5, 0), v(5, 6))
    })
    const l = atticOf(p.buildings[0])!
    expect(l.rooms).toHaveLength(2)
    expect(l.rooms.map((r) => r.name)).toContain('Studio')
    p = change(p, (d) => void (d.buildings[0].levels[0].rooms[0].poly = rectPoly(v(0, 0), v(12, 6))))
    expect(atticOf(p.buildings[0])!.rooms).toHaveLength(2)
  })

  it('stays while there is anything in it, goes with the roof when there is not, and stays out once taken out', () => {
    let p = bungalow()
    const id = atticOf(p.buildings[0])!.id
    expect(atticOf(change(p, (d) => void delete d.buildings[0].roof).buildings[0])).toBeUndefined()
    const used = change(p, (d) => void (atticOf(d.buildings[0])!.rooms[0].name = 'Plant room'))
    expect(atticOf(change(used, (d) => void delete d.buildings[0].roof).buildings[0])).toBeDefined()
    p = change(p, (d) => removeLevel(d, d.buildings[0].id, id))
    expect(atticOf(p.buildings[0])).toBeUndefined()
    p = change(p, (d) => void (d.buildings[0].roof!.pitch = 45))
    expect(atticOf(p.buildings[0])).toBeUndefined()
    // the last real storey cannot be taken out from under it
    const q = change(bungalow(), (d) => removeLevel(d, d.buildings[0].id, d.buildings[0].levels[0].id))
    expect(storeys(q.buildings[0])).toHaveLength(1)
  })

  it('moves up when another storey goes on', () => {
    let p = bungalow()
    p = change(p, (d) => {
      const l = addLevel(d, d.buildings[0].id)!
      addRoom(d, d.buildings[0].id, l.id, rectPoly(v(0, 0), v(8, 6)), 'bedroom')
    })
    const b = p.buildings[0]
    expect(b.levels.map((l) => l.name)).toEqual(['Ground floor', 'Attic', 'First floor'])
    const up = b.levels[2]
    expect(atticOf(b)!.elevation).toBeGreaterThan(up.elevation + up.height)
    expect(levelAbove(b, up)!.id).toBe(atticOf(b)!.id)
  })

  it('can be made of a loft that was drawn as a storey, keeping what is in it', () => {
    const p0 = newProject('Loft')
    const b0 = p0.buildings[0]
    addRoom(p0, b0.id, b0.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'living')
    const l0 = addLevel(p0, b0.id, 'Loft')!
    addRoom(p0, b0.id, l0.id, rectPoly(v(1, 1), v(7, 5)), 'bedroom', 'Loft bedroom')
    b0.roof = defaultRoof('gable')
    let p = settleAttics(produce(p0, () => undefined))
    expect(atticOf(p.buildings[0])).toBeUndefined()
    p = change(p, (d) => void makeAttic(d.buildings[0], l0.id))
    const l = atticOf(p.buildings[0])!
    expect(l.id).toBe(l0.id)
    expect(l.rooms.map((r) => r.name)).toEqual(['Loft bedroom'])
    expect(l.elevation).toBeCloseTo(2.6, 3)
  })
})

describe('electrics in an attic', () => {
  const wired = () => {
    let p = bungalow()
    p = change(p, (d) => {
      const b = d.buildings[0]
      addBoard(d, { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 5, h: 1.6, angle: 0 })
      placeAuto(d, 'light', { buildingId: b.id, levelId: b.levels[0].id, x: 4, y: 3, h: 2.4, angle: 0 })
    })
    const b = p.buildings[0]
    const l = atticOf(b)!
    const at = placedIn3D(p, 'light', { buildingId: b.id, levelId: l.id, x: 2, y: 2, up: 0, surface: 'floor' })
    if ('error' in at) throw new Error(at.error)
    return change(p, (d) => void placeAuto(d, 'light', at))
  }

  it('puts a light on the slope, off the lights of the storey below', () => {
    const p = wired()
    const b = p.buildings[0]
    const l = atticOf(b)!
    const pt = p.points.find((x) => x.levelId === l.id)!
    expect(pt.h).toBeCloseTo(headAt(b, l, pt), 2)
    expect(p.circuits.filter((c) => c.kind === 'lighting')).toHaveLength(1)
  })

  it('brings the cable up at the eaves and along the rafter, never through the tiles', () => {
    const p = wired()
    const b = p.buildings[0]
    const l = atticOf(b)!
    const pt = p.points.find((x) => x.levelId === l.id)!
    const k = p.cables.find((c) => (c.a.id === pt.id || c.b.id === pt.id) && c.role === 'feed')!
    const r = routeOf(p, k, p.circuits.find((c) => c.id === k.circuitId))
    expect(r.issues).toEqual([])
    expect(r.where).toContain('floor')
    expect(r.where).toContain('ceiling')
    for (const q of r.path) if (q.y > l.elevation) expect(q.y - l.elevation).toBeLessThanOrEqual(headAt(b, l, v(q.x, q.z)) + 0.011)
    // no upright standing in the middle of the room: anything that rises does it on a slope or at the eaves
    r.path.forEach((q, i) => {
      if (!i || r.where[i - 1] !== 'drop') return
      const lo = Math.max(Math.min(q.y, r.path[i - 1].y), l.elevation)
      expect(Math.max(q.y, r.path[i - 1].y) - lo).toBeLessThan(0.35)
    })
    expect(worldPos(p, pt).y).toBeCloseTo(l.elevation + pt.h, 6)
  })

  it('goes over the ridge between two lights on either side of it', () => {
    let p = wired()
    const b = p.buildings[0]
    const l = atticOf(b)!
    p = change(p, (d) => void placeAuto(d, 'light', { buildingId: b.id, levelId: l.id, x: 2, y: 4, h: headOver(b, l, v(2, 4)), angle: 0 }))
    const [one, two] = p.points.filter((x) => x.levelId === l.id)
    const k = p.cables.find((c) => [c.a.id, c.b.id].includes(one.id) && [c.a.id, c.b.id].includes(two.id))!
    const r = routeOf(p, k, p.circuits[0])
    expect(r.where).not.toContain('floor')
    expect(Math.max(...r.path.map((q) => q.y))).toBeGreaterThan(l.elevation + l.height - 0.1)
  })
})

describe('the example house', () => {
  it('has an attic over the first floor and none over the garage', () => {
    const p = settleAttics(produce(buildDemo(), () => undefined))
    expect(atticOf(p.buildings[0])?.rooms).toHaveLength(1)
    expect(atticOf(p.buildings[1])).toBeUndefined()
  })
})
