import { describe, expect, it } from 'vitest'
import { collisionSegs } from './doors'
import { centroid, crossesItself, interiorPoint, levelWalls, openingsOnWall, pointInPoly, rectPoly, roomAt, roomBehind, roomForItem, roomNameAt, snapAlong, soundOutline, spotsIn, v } from './geom'
import { floorArea, roomMiddle } from './regions'
import { addBuilding, addOpening, addRoom, addWall, newProject } from '../model/ops'

describe('somewhere inside a room', () => {
  // a thin L: the middle of its outline falls in the corner it wraps round, outside the room
  const L = [v(0, 0), v(4, 0), v(4, 1), v(1, 1), v(1, 4), v(0, 4)]

  it('is not the centroid of an L-shaped room, which lies outside it', () => {
    expect(pointInPoly(centroid(L), L)).toBe(false)
    expect(pointInPoly(interiorPoint(L), L)).toBe(true)
  })

  it('offers places that are all inside, the most central first', () => {
    const spots = spotsIn(L)
    expect(spots.length).toBeGreaterThan(4)
    expect(spots[0]).toEqual(interiorPoint(L))
    for (const q of spots) expect(pointInPoly(q, L)).toBe(true)
    // both arms of the L are offered, so one of them will do if the other will not
    expect(spots.some((q) => q.x > 2 && q.y < 1)).toBe(true)
    expect(spots.some((q) => q.x < 1 && q.y > 2)).toBe(true)
  })

  it('starts from the middle of a plain room', () => {
    const box = rectPoly(v(0, 0), v(4, 3))
    expect(spotsIn(box)[0]).toEqual(v(2, 1.5))
    expect(spotsIn([])).toEqual([])
  })
})

describe('a place picked along a wall', () => {
  const at = (q: { x: number; y: number }) => [Number(q.x.toFixed(4)), Number(q.y.toFixed(4))]
  it('goes by the same 5 cm as the rest of the plan, and stays on the wall', () => {
    expect(at(snapAlong(v(1.23, 0.12), v(0.12, 0.12), v(4, 0.12), 0.05))).toEqual([1.25, 0.12])
    expect(at(snapAlong(v(3.01, 2.18), v(3.01, 4), v(3.01, 0), 0.05))).toEqual([3.01, 2.2])
    // never past either end of it, wherever those are
    expect(at(snapAlong(v(0.13, 0), v(0.12, 0), v(4, 0), 0.05))).toEqual([0.15, 0])
    expect(at(snapAlong(v(3.98, 0), v(0, 0), v(3.98, 0), 0.05))).toEqual([3.98, 0])
  })
  it('is measured from the end of a wall at a slant', () => {
    const q = snapAlong(v(1.02, 1.02), v(0, 0), v(3, 3), 0.05)
    expect(q.x).toBeCloseTo(q.y)
    expect(Math.hypot(q.x, q.y) / 0.05).toBeCloseTo(Math.round(Math.hypot(q.x, q.y) / 0.05))
    expect(at(snapAlong(v(3, 3), v(0, 0), v(3, 3), 0.05))).toEqual([3, 3])
  })
})

describe('a door beside a change in the wall', () => {
  // two rooms meeting along y = 3: the wall there is an outside wall from x = 0 to 2 and a partition from 2 to 5
  const plan = (doorX: number, width = 0.76) => {
    const p = newProject('t')
    const b = addBuilding(p, 'House')
    const l = b.levels[0]
    addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(5, 3)), 'living')
    addRoom(p, b.id, l.id, rectPoly(v(2, 3), v(5, 6)), 'kitchen')
    addOpening(p, b.id, l.id, { kind: 'door', x: doorX, y: 3, angle: 0, width, height: 2, sill: 0 })
    return l
  }
  /** What is still solid along y = 3, as stretches of x. */
  const solid = (l: ReturnType<typeof plan>) =>
    collisionSegs(l)
      .filter((s) => Math.abs(s.a.y - 3) < 1e-6 && Math.abs(s.b.y - 3) < 1e-6)
      .map((s) => [Math.min(s.a.x, s.b.x), Math.max(s.a.x, s.b.x)])
      .sort((p, q) => p[0] - q[0])

  it('has the wall in two stretches there', () => {
    const along = levelWalls(plan(3.5)).filter((w) => Math.abs(w.a.y - 3) < 1e-6 && Math.abs(w.b.y - 3) < 1e-6)
    expect(along).toHaveLength(2)
  })

  it('is clear right across when it straddles the change', () => {
    // 0.76 m wide at x = 2.25: from 1.87 to 2.63, the first 130 mm of it in the other stretch of wall
    const l = plan(2.25)
    const s = solid(l)
    expect(s).toHaveLength(2)
    expect(s[0][0]).toBeCloseTo(0, 6)
    expect(s[0][1]).toBeCloseTo(1.87, 6)
    expect(s[1][0]).toBeCloseTo(2.63, 6)
    expect(s[1][1]).toBeCloseTo(5, 6)
  })

  it('is cut out of both stretches of the wall when the wall is built', () => {
    const l = plan(2.25)
    const walls = levelWalls(l).filter((w) => Math.abs(w.a.y - 3) < 1e-6 && Math.abs(w.b.y - 3) < 1e-6)
    for (const w of walls) {
      const ops = openingsOnWall(l, w)
      expect(ops).toHaveLength(1)
      // measured from that stretch's own first end, the door covers the same 1.87 to 2.63 of the building
      const x0 = Math.min(w.a.x, w.b.x)
      const dirX = Math.sign(w.b.x - w.a.x)
      const mid = w.a.x + dirX * ops[0].t
      expect(mid).toBeCloseTo(2.25, 6)
      expect(x0).toBeLessThan(2.63)
    }
  })

  it('is left alone by a stretch of wall it does not reach', () => {
    const l = plan(3.5)
    const walls = levelWalls(l).filter((w) => Math.abs(w.a.y - 3) < 1e-6 && Math.abs(w.b.y - 3) < 1e-6)
    const counts = walls.map((w) => openingsOnWall(l, w).length).sort()
    expect(counts).toEqual([0, 1])
    expect(solid(l)).toHaveLength(3)
  })

  it('still opens the wall when it is set right on the change', () => {
    const s = solid(plan(2, 0.8))
    expect(s[0][1]).toBeCloseTo(1.6, 6)
    expect(s[1][0]).toBeCloseTo(2.4, 6)
  })

  it('does not open a wall that only runs past its end', () => {
    // the door is in the wall along y = 3; the wall up the side at x = 5 passes its line but is not cut
    const l = plan(4.5)
    const side = collisionSegs(l).filter((s) => Math.abs(s.a.x - 5) < 1e-6 && Math.abs(s.b.x - 5) < 1e-6)
    const total = side.reduce((n, s) => n + Math.abs(s.b.y - s.a.y), 0)
    expect(total).toBeCloseTo(6, 6)
  })
})

describe('a room built inside another', () => {
  const plan = (...rooms: [number, number, number, number][]) => {
    const p = newProject('t')
    const b = addBuilding(p, 'House')
    for (const [x0, y0, x1, y1] of rooms) addRoom(p, b.id, b.levels[0].id, rectPoly(v(x0, y0), v(x1, y1)))
    return b.levels[0]
  }
  const thick = (l: ReturnType<typeof plan>) => [...new Set(levelWalls(l).map((w) => `${w.thickness} ${w.a.x > 0.5 && w.a.x < 7.5 && w.a.y > 0.5 && w.a.y < 5.5 ? 'inner' : 'outer'}`))].sort()

  it('has thin walls round it, as there is floor both sides of them, and the house has its thick ones', () => {
    expect(thick(plan([0, 0, 8, 6], [3, 2, 5, 4]))).toEqual(['0.1 inner', '0.22 outer'])
    // whichever of them was drawn first
    expect(thick(plan([3, 2, 5, 4], [0, 0, 8, 6]))).toEqual(['0.1 inner', '0.22 outer'])
  })

  it('in the corner of it has thick walls where it is against the outside', () => {
    const walls = levelWalls(plan([0, 0, 8, 6], [0, 0, 2, 1.5]))
    for (const w of walls) {
      const out = [0, 8].some((x) => Math.abs(w.a.x - x) < 1e-6 && Math.abs(w.b.x - x) < 1e-6) || [0, 6].some((y) => Math.abs(w.a.y - y) < 1e-6 && Math.abs(w.b.y - y) < 1e-6)
      expect(w.thickness).toBe(out ? 0.22 : 0.1)
    }
  })

  it('half outside it has thick walls only where it is outside', () => {
    const walls = levelWalls(plan([0, 0, 8, 6], [6, 2, 10, 4]))
    const at = (x: number, y: number) => walls.find((w) => Math.min(w.a.x, w.b.x) - 1e-6 <= x && x <= Math.max(w.a.x, w.b.x) + 1e-6 && Math.min(w.a.y, w.b.y) - 1e-6 <= y && y <= Math.max(w.a.y, w.b.y) + 1e-6)!.thickness
    expect([at(7, 2), at(9, 2), at(6, 3), at(10, 3)]).toEqual([0.1, 0.22, 0.1, 0.22])
  })

  it('or a few centimetres from the next one is outside wherever there is nothing beside it', () => {
    for (const gap of [0.03, 0.1, 0.14, 0.2]) {
      // a long wall with a small room along the middle of it: thin or thick there, and an outside wall past both ends of it
      const walls = levelWalls(plan([0, 0, 8, 4], [3, 4 + gap, 5, 6])).filter((w) => Math.abs(w.a.y - 4) < 1e-6 && Math.abs(w.b.y - 4) < 1e-6)
      const at = (x: number) => walls.find((w) => Math.min(w.a.x, w.b.x) < x && x < Math.max(w.a.x, w.b.x))!
      for (const x of [0.5, 2.8, 5.2, 7.5]) expect(at(x), `${gap} at ${x}`).toMatchObject({ shared: 1, thickness: 0.22, out: 1 })
      if (gap < 0.15) expect(at(4)).toMatchObject({ shared: 2, thickness: 0.1 })
    }
  })

  it('knows an outside wall at a slant, where the corners worked out from it are a hair to one side', () => {
    const p = newProject('t')
    const b = addBuilding(p, 'House')
    const l = b.levels[0]
    const wall = (x0: number, y0: number, x1: number, y1: number) => addWall(p, b.id, l.id, v(x0, y0), v(x1, y1))
    // a triangle, and a wall across it that meets the slope between whole millimetres
    wall(0, 0, 9, 0)
    wall(9, 0, 0, 7)
    wall(0, 7, 0, 0)
    wall(0, 3, 5.143, 3)
    expect(l.rooms).toHaveLength(2)
    for (const w of levelWalls(l)) expect([w.shared, w.thickness]).toEqual(Math.abs(w.a.y - 3) < 1e-3 && Math.abs(w.b.y - 3) < 1e-3 ? [2, 0.1] : [1, 0.22])
  })

  it('is the one an item in it is in, and has the middle of its own floor to itself', () => {
    const l = plan([0, 0, 8, 6], [3, 2, 5, 4])
    const [big, small] = l.rooms
    expect(roomAt(l, v(4, 3))).toBe(small)
    expect(roomAt(l, v(1, 1))).toBe(big)
    expect(roomMiddle(l, small)).toEqual(v(4, 3))
    expect(roomAt(l, roomMiddle(l, big))).toBe(big)
    expect([floorArea(l, big), floorArea(l, small)]).toEqual([44, 4])
  })
})

describe('an outline that can be a room', () => {
  const was = rectPoly(v(0, 0), v(4, 3))

  it('may be any shape that does not cross itself', () => {
    expect(soundOutline(was, was)).toBe(true)
    expect(soundOutline([v(0, 0), v(4, 0), v(4, 1), v(1, 1), v(1, 4), v(0, 4)], was)).toBe(true)
    expect(crossesItself(was)).toBe(false)
  })

  it('is not a bow tie, not flat, and not inside out', () => {
    const tie = [v(0, 0), v(4, 3), v(4, 0), v(0, 3)]
    expect(crossesItself(tie)).toBe(true)
    expect(soundOutline(tie, was)).toBe(false)
    expect(soundOutline([v(0, 0), v(4, 0), v(4, 0.01), v(0, 0.01)], was)).toBe(false)
    // the left-hand wall dragged past the right-hand one
    expect(soundOutline([v(6, 0), v(4, 0), v(4, 3), v(6, 3)], was)).toBe(false)
  })
})

describe('the room an item is in', () => {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living', 'Living room')
  addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(7, 3)), 'kitchen', 'Kitchen')
  const [east, south, west, north] = [0, Math.PI / 2, Math.PI, -Math.PI / 2]
  const socket = (x: number, y: number, angle: number) => ({ x, y, angle, kind: 'socket2' })

  it('is the one it looks into, on a wall between two', () => {
    expect(roomNameAt(l, socket(4, 1, west))).toBe('Living room')
    expect(roomNameAt(l, socket(4, 1, east))).toBe('Kitchen')
    expect(roomNameAt(l, socket(2, 0, south))).toBe('Living room')
  })

  it('is none on the outer face of an outside wall, which is outside with a room behind it', () => {
    for (const it of [socket(7, 1, east), socket(5, 0, north), socket(5, 3, south)]) {
      expect(roomForItem(l, it)).toBeUndefined()
      expect(roomNameAt(l, it)).toBe('Outside')
      expect(roomBehind(l, it)?.name).toBe('Kitchen')
    }
    // a board and the record of a charger go by the way they look as well
    expect(roomNameAt(l, { x: 7, y: 1, angle: east, ways: 6, kind: 'meter' })).toBe('Outside')
    expect(roomNameAt(l, { x: 7, y: 1, angle: east, category: 'ev', kind: 'ev-charger', pointId: 'x' })).toBe('Outside')
  })

  it('does not go by the way something is turned that is not on a wall', () => {
    // right up to a wall, with another room on the far side of it
    expect(roomNameAt(l, { x: 3.95, y: 1, angle: east, kind: 'light' })).toBe('Living room')
    expect(roomNameAt(l, { x: 6.98, y: 1, angle: east, kind: 'light' })).toBe('Kitchen')
    expect(roomNameAt(l, { x: 7, y: 1, angle: east, category: 'appliance', kind: 'fridge' })).toBe('Kitchen')
    expect(roomNameAt(l, { x: 7, y: 1 })).toBe('Kitchen')
  })

  it('is still the room it is on the wall of when it is turned along that wall', () => {
    expect(roomNameAt(l, socket(1, 3, east))).toBe('Living room')
    expect(roomNameAt(l, socket(6, 1.5, east))).toBe('Kitchen')
  })

  it('is nowhere for what is nowhere near', () => {
    expect(roomNameAt(l, socket(12, 1, west))).toBeUndefined()
    expect(roomNameAt(undefined, socket(1, 1, west))).toBeUndefined()
  })
})
