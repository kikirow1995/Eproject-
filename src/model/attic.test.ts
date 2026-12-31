import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { routeOf, worldPos } from '../elec/routes'
import { atticLines, atticOf, headAt, storeys, toEaves, underTiles } from '../geom/attic'
import { levelAbove, levelBelow, levelTags, rectPoly, stairTo, v } from '../geom/geom'
import { cutOut, inRegions, regionArea, subtract, uncovered } from '../geom/regions'
import { defaultRoof, roofForm, roofLevel } from '../geom/roof'
import { addRoofWindow, addSideAttic, canHaveAttic, canHaveSideAttic, makeAttic, settleAttics } from './attic'
import { placeAuto } from './auto'
import { buildDemo } from './demo'
import { addBoard, addLevel, addRoom, addStair, addWall, newProject, removeLevel } from './ops'
import { headOver, placedIn3D } from './place'
import type { Level, Project, Roof } from './types'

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

  it('has a floor under a hipped roof, in from the eaves all the way round', () => {
    for (const [w, d, pitch] of [[8, 6, 35], [6, 6, 45], [15, 9, 30], [7.43, 5.21, 38], [9.1, 6.37, 33.3]]) {
      const p = newProject('Hipped')
      addRoom(p, p.buildings[0].id, p.buildings[0].levels[0].id, rectPoly(v(0, 0), v(w, d)), 'living', 'Living')
      const b = change(p, (x) => void (x.buildings[0].roof = { ...defaultRoof('hip'), pitch })).buildings[0]
      const l = atticOf(b)!
      const floor = subtract(cutOut(l.rooms[0].poly, []), underTiles(b, l))
      expect(regionArea(floor)).toBeGreaterThan(w * d * 0.7)
      expect(inRegions(v(w / 2, d / 2), floor)).toBe(true)
      for (const q of [v(0.02, d / 2), v(w - 0.02, d / 2), v(w / 2, 0.02), v(w / 2, d - 0.02)]) expect(inRegions(q, floor)).toBe(false)
    }
  })

  it('goes round a courtyard, not over it', () => {
    const p = newProject('Courtyard')
    const b0 = p.buildings[0]
    for (const [x0, y0, x1, y1] of [[0, 0, 15, 5], [0, 5, 5, 10], [10, 5, 15, 10], [0, 10, 15, 15]]) addRoom(p, b0.id, b0.levels[0].id, rectPoly(v(x0, y0), v(x1, y1)), 'office')
    const b = change(p, (x) => void (x.buildings[0].roof = { ...defaultRoof('gable'), pitch: 40 })).buildings[0]
    const l = atticOf(b)!
    const areas = l.rooms.map((r) => [r.poly])
    expect(regionArea(areas)).toBeCloseTo(200, 0)
    expect(inRegions(v(7.5, 7.5), areas)).toBe(false)
    for (const q of [v(7, 2), v(2, 7), v(13, 7), v(8, 13)]) expect(inRegions(q, areas)).toBe(true)
  })

  it('leaves the foot of a lightwell open to the sky, with a roof of its own to have', () => {
    const p = newProject('Lightwell')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(12, 12)), 'office')
    const up = addLevel(p, b.id, 'First')!
    for (const [x0, y0, x1, y1] of [[0, 0, 12, 4], [0, 4, 4, 8], [8, 4, 12, 8], [0, 8, 12, 12]]) addRoom(p, b.id, up.id, rectPoly(v(x0, y0), v(x1, y1)), 'office')
    const open = uncovered(b, g)
    expect(regionArea(open)).toBeCloseTo(3.88 * 3.88, 1)
    expect(inRegions(v(6, 6), open)).toBe(true)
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

  it('stays where somebody has chosen its finishes, taken a photo of it or been asked for something up there', () => {
    const flat = (d: Project) => void (d.buildings[0].roof = defaultRoof('flat'))
    const some: [string, (d: Project, l: Level) => void][] = [
      ['floor', (_, l) => void (l.rooms[0].floor = 'oak-boards')],
      ['walls', (_, l) => void (l.rooms[0].walls = 'own-paint')],
      ['ceiling', (_, l) => void (l.rooms[0].ceiling = 'own-paint')],
      ['what it is', (_, l) => void (l.rooms[0].type = 'bedroom')],
      ['a photo', (d, l) => void (d.photos = [{ id: 'pic1', on: { t: 'room', id: l.rooms[0].id }, created: '', w: 1, h: 1 }])],
      ['something asked for', (d, l) => void (d.wishes = [{ id: 'w1', kind: 'socket', buildingId: d.buildings[0].id, levelId: l.id, x: 3, y: 3, h: 0.45, angle: 0, ask: 'r1' }])],
    ]
    for (const [what, put] of some) {
      const p = change(bungalow(), (d) => put(d, atticOf(d.buildings[0])!))
      const was = atticOf(p.buildings[0])!
      expect(atticOf(change(p, flat).buildings[0]), what).toEqual(was)
    }
    expect(atticOf(change(bungalow(), flat).buildings[0])).toBeUndefined()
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

/** Two storeys, 6 m by 6 m, with a garage on the side 5 m wide and 6 m deep that nothing is built on. */
function withGarage(roof: Partial<Roof> = {}): Project {
  const p0 = newProject('Side')
  const b = p0.buildings[0]
  addRoom(p0, b.id, b.levels[0].id, rectPoly(v(0, 0), v(6, 6)), 'living', 'Living')
  addRoom(p0, b.id, b.levels[0].id, rectPoly(v(6, 0), v(11, 6)), 'garage', 'Garage')
  const up = addLevel(p0, b.id)!
  addRoom(p0, b.id, up.id, rectPoly(v(0, 0), v(6, 6)), 'bedroom', 'Bedroom')
  return change(p0, (d) => {
    const x = d.buildings[0]
    x.roof = defaultRoof('gable')
    x.roofParts = [{ levelId: x.levels[0].id, at: v(8.5, 3), roof: { kind: 'gable', pitch: 40, overhang: 0.2, ...roof } }]
  })
}
const sideOf = (p: Project) => p.buildings[0].levels.find((l) => l.attic?.over)

describe('an attic over a lower roof', () => {
  it('comes with a pitched roof over a garage, beside the storey above and not under it', () => {
    const p = withGarage()
    const b = p.buildings[0]
    const [g, f] = b.levels
    const l = sideOf(p)!
    expect(l.name).toBe('Garage attic')
    expect(l.rooms.map((r) => r.name)).toEqual(['Garage attic'])
    expect(l.elevation).toBeCloseTo(g.height + 0.2, 3)
    expect(l.height).toBeGreaterThan(1.5)
    expect(atticOf(b)!.id).not.toBe(l.id)
    // the storeys are still one over the other
    expect(levelAbove(b, g)!.id).toBe(f.id)
    expect(levelBelow(b, f)!.id).toBe(g.id)
    expect(levelBelow(b, l)!.id).toBe(g.id)
    expect(levelAbove(b, l)).toBeUndefined()
    expect(storeys(b)).toHaveLength(2)
    expect([...levelTags(b).values()].sort()).toEqual(['1', 'A', 'G', 'GA'])
    // its headroom is that of its own roof: full height in the middle, even hard against the house
    expect(headAt(b, l, v(8.5, 3))).toBeCloseTo(l.height, 1)
    expect(headAt(b, l, v(6.1, 0.4))).toBeLessThan(0.7)
    expect(headAt(b, l, v(3, 3))).toBe(0)
  })

  it('has its own stairs up to it, and the ones in the house still go to the floor above', () => {
    let p = withGarage()
    p = change(p, (d) => {
      const [b, g] = [d.buildings[0], d.buildings[0].levels[0]]
      addStair(d, b.id, g.id, { x: 7, y: 3, angle: 0, width: 0.7, going: 0.18, turns: [] })
      addStair(d, b.id, g.id, { x: 1, y: 3, angle: 0, width: 0.8, going: 0.2, turns: [] })
    })
    const b = p.buildings[0]
    const g = b.levels[0]
    expect(stairTo(b, g, g.stairs[0])!.id).toBe(sideOf(p)!.id)
    expect(stairTo(b, g, g.stairs[1])!.name).toBe('First floor')
  })

  it('holds the roof under a window that looks out over it, and lets it up to the eaves where there is none', () => {
    const free = roofForm(withGarage().buildings[0])!.parts.find((x) => x.name === 'Garage')!
    expect(free.held).toBeUndefined()
    const p = change(withGarage(), (d) => {
      const f = d.buildings[0].levels[1]
      f.openings.push({ id: 'w', kind: 'window', x: 6, y: 3, angle: Math.PI / 2, width: 1.2, height: 1.2, sill: 0.9 })
    })
    const b = p.buildings[0]
    const part = roofForm(b)!.parts.find((x) => x.name === 'Garage')!
    expect(part.held).toBeDefined()
    expect(part.top).toBeLessThan(b.levels[1].elevation + 0.9)
    // too low now to be given an attic unasked
    expect(sideOf(p)).toBeUndefined()
    expect(canHaveSideAttic(b, b.levels[0].id)).toBe(true)
    // but it can still have one
    const q = change(p, (d) => void addSideAttic(d.buildings[0], d.buildings[0].levels[0].id))
    expect(sideOf(q)!.height).toBeGreaterThan(0.4)
    // and it is still there after the next change
    expect(sideOf(change(q, (d) => void (d.name = 'x')))).toBeDefined()
    expect(sideOf(change(q, (d) => void (d.buildings[0].name = 'x')))).toBeDefined()
  })

  it('stays out once taken out, and goes with the storey it is over', () => {
    const p = withGarage()
    const q = change(p, (d) => removeLevel(d, d.buildings[0].id, sideOf(d)!.id))
    expect(sideOf(q)).toBeUndefined()
    expect(sideOf(change(q, (d) => void (d.buildings[0].roofParts![0].roof.pitch = 45)))).toBeUndefined()
    expect(atticOf(q.buildings[0])).toBeDefined()
    // with the upper storey gone the garage roof is part of the main one: what was over it moves to the attic there
    const used = change(p, (d) => {
      const l = sideOf(d)!
      d.assets = []
      placeAuto(d, 'light', { buildingId: d.buildings[0].id, levelId: l.id, x: 8.5, y: 3, h: 1.5, angle: 0 })
    })
    const r = change(used, (d) => removeLevel(d, d.buildings[0].id, d.buildings[0].levels[1].id))
    expect(sideOf(r)).toBeUndefined()
    expect(r.points[0].levelId).toBe(atticOf(r.buildings[0])!.id)
  })

  it('is wired through the joists of the ceiling it lies on', () => {
    let p = withGarage()
    p = change(p, (d) => {
      const b = d.buildings[0]
      addBoard(d, { buildingId: b.id, levelId: b.levels[0].id, x: 11, y: 5, h: 1.6, angle: Math.PI })
      placeAuto(d, 'light', { buildingId: b.id, levelId: b.levels[0].id, x: 8.5, y: 3, h: 2.4, angle: 0 })
    })
    p = change(p, (d) => {
      const b = d.buildings[0]
      placeAuto(d, 'light', { buildingId: b.id, levelId: sideOf(d)!.id, x: 8.5, y: 2, h: headOver(b, sideOf(d)!, v(8.5, 2)), angle: 0 })
    })
    const l = sideOf(p)!
    const pt = p.points.find((x) => x.levelId === l.id)!
    const k = p.cables.find((c) => c.a.id === pt.id || c.b.id === pt.id)!
    const r = routeOf(p, k, p.circuits.find((c) => c.id === k.circuitId))
    expect(r.issues).toEqual([])
    expect(p.circuits.filter((c) => c.kind === 'lighting')).toHaveLength(1)
    for (const q of r.path) if (q.y > l.elevation) expect(q.y - l.elevation).toBeLessThanOrEqual(headAt(p.buildings[0], l, v(q.x, q.z)) + 0.011)
  })
})

describe('roof windows and dormers', () => {
  const loft = (pitch = 45) => {
    const p = bungalow(pitch)
    return { p, l: atticOf(p.buildings[0])! }
  }
  const put = (p: Project, kind: 'window' | 'dormer', x: number, y: number) =>
    change(p, (d) => {
      const b = d.buildings[0]
      addRoofWindow(b, atticOf(b)!, kind, v(x, y))
    })

  it('lets a window into the slope, wholly inside it', () => {
    const { p } = loft()
    const q = put(p, 'window', 4, 1.5)
    const h = roofForm(q.buildings[0])!.holes[0]
    expect(h.kind).toBe('window')
    // up the slope it is foreshortened on plan
    const ys = h.foot.map((c) => c.y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1.18 * Math.cos(Math.PI / 4), 2)
    // asked for astride the ridge or off the end, it is moved to where it fits
    for (const at of [v(4, 2.95), v(0.05, 1.5)]) {
      const r = put(p, 'window', at.x, at.y)
      const l = atticOf(r.buildings[0])!
      const foot = roofForm(r.buildings[0])!.holes[0].foot
      expect(l.roofWindows).toHaveLength(1)
      expect(foot.every((c) => c.x > -0.01 && c.x < 8.01 && c.y > -0.01 && c.y < 3.01)).toBe(true)
    }
    // and not where there is no roof
    expect(atticOf(put(p, 'window', 20, 20).buildings[0])!.roofWindows).toBeUndefined()
  })

  it('gives a dormer headroom the slope did not have, and takes it back when it is taken out', () => {
    const { p, l } = loft()
    const before = headAt(p.buildings[0], l, v(4, 1.2))
    const q = put(p, 'dormer', 4, 1)
    const b = q.buildings[0]
    const w = atticOf(b)!.roofWindows![0]
    expect(headAt(b, atticOf(b)!, v(4, 1.2))).toBeGreaterThan(before + 0.6)
    expect(headAt(b, atticOf(b)!, v(4 + w.width, 1.2))).toBeCloseTo(before, 3)
    // never higher than the ridge behind it
    const tall = change(q, (d) => void (atticOf(d.buildings[0])!.roofWindows![0].height = 9))
    const h = roofForm(tall.buildings[0])!.holes[0]
    expect(h.ridge).toBeLessThan(roofForm(tall.buildings[0])!.top)
    // the line of 1.5 m headroom stops at it
    expect(atticLines(b, atticOf(b)!, 1.5).head.length).toBeGreaterThan(atticLines(p.buildings[0], l, 1.5).head.length)
  })

  it('counts as something in the attic, and waits when the roof is changed to one it does not fit', () => {
    const q = put(loft().p, 'dormer', 4, 1)
    const flat = change(q, (d) => void (d.buildings[0].roof = defaultRoof('flat')))
    expect(atticOf(flat.buildings[0])!.roofWindows).toHaveLength(1)
    expect(roofForm(flat.buildings[0])!.holes).toHaveLength(0)
    const back = change(flat, (d) => void (d.buildings[0].roof = { ...defaultRoof('gable'), pitch: 45 }))
    expect(roofForm(back.buildings[0])!.holes).toHaveLength(1)
  })
})
