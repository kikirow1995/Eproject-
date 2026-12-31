import { describe, expect, it } from 'vitest'
import { headAt } from '../geom/attic'
import { closestOnSeg, fromSite, levelWalls, pointInPoly, toSite, v } from '../geom/geom'
import { defaultRoof } from '../geom/roof'
import { settleAttics } from '../model/attic'
import { asStyle } from '../model/openstyles'
import { addOpening, addRoom, newProject } from '../model/ops'
import type { Asset, Opening, Project, Vec2 } from '../model/types'
import { frontDoor, justInside, lookFrom, roomByWall, roomView, standBefore } from './look'
import { Viewer } from './viewer'
import { BODY, EYE, standingAt, wallsOf, type Barrier, type Spot } from './walk'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
const barriers = (p: Project): Barrier[] => p.buildings.flatMap((b) => b.levels.flatMap((l) => wallsOf(b, l)))
const opening = (o: Partial<Opening>): Omit<Opening, 'id'> => ({ kind: 'door', x: 0, y: 0, angle: 0, width: 0.9, height: 2, sill: 0, ...o })

/** A kitchen with doors to the garden, a hall and a living room in a row, and a door from the hall to each. */
function house(turn = 0) {
  const p = newProject('Test')
  const b = p.buildings[0]
  b.rotation = turn
  b.origin = v(20, 30)
  const l = b.levels[0]
  const kitchen = addRoom(p, b.id, l.id, box(0, 0, 4, 5), 'kitchen', 'Kitchen')!
  const hall = addRoom(p, b.id, l.id, box(4, 0, 6, 5), 'hall', 'Hall')!
  const living = addRoom(p, b.id, l.id, box(6, 0, 11, 5), 'living', 'Living room')!
  addOpening(p, b.id, l.id, opening({ x: 2, y: 5 }))
  addOpening(p, b.id, l.id, opening({ x: 4, y: 3, angle: Math.PI / 2 }))
  addOpening(p, b.id, l.id, opening({ x: 6, y: 3, angle: Math.PI / 2 }))
  const front = addOpening(p, b.id, l.id, opening({ x: 5, y: 0 }))!
  return { p, b, l, kitchen, hall, living, front }
}
/** The attic over that, under a roof with its ridge along the middle. */
function attic(turn: number) {
  const { p } = house(turn)
  p.buildings[0].roof = { ...defaultRoof('gable'), pitch: 45 }
  const done = settleAttics(p)
  const b = done.buildings[0]
  return { p: done, b, l: b.levels.find((x) => x.attic)! }
}
const across = (s: Spot) => {
  const L = Math.hypot(s.look.x - s.at.x, s.look.z - s.at.y)
  return v((s.look.x - s.at.x) / L, (s.look.z - s.at.y) / L)
}

describe('the front door', () => {
  it('is the one into the hall, and not the one from the kitchen to the garden', () => {
    const { b, front, hall } = house()
    const f = frontDoor(b)!
    expect(f.door.id).toBe(front.id)
    expect(f.room.id).toBe(hall.id)
    expect(f.into).toEqual({ x: expect.closeTo(0), y: expect.closeTo(1) })
  })
  it('is whichever door there is where there is only one, and never one between two rooms', () => {
    const { b, l, front, kitchen } = house()
    l.openings = l.openings.filter((o) => o.id !== front.id)
    expect(frontDoor(b)?.room.id).toBe(kitchen.id)
    l.openings = l.openings.filter((o) => o.angle)
    expect(frontDoor(b)).toBeUndefined()
  })
  it('is never the one that a car goes in by', () => {
    const { b, l, front, kitchen } = house()
    Object.assign(front, asStyle('sectional'))
    expect(frontDoor(b)?.room.id).toBe(kitchen.id)
    l.openings = [front]
    expect(frontDoor(b)).toBeUndefined()
  })
})

describe('the room whose wall is tapped', () => {
  const roomOf = (l: ReturnType<typeof house>['l'], q?: Vec2) => l.rooms.find((r) => q && pointInPoly(q, r.poly))?.name
  it('is the one the wall is seen from, on either side of it', () => {
    const { l } = house()
    expect(roomOf(l, roomByWall(l, v(3.95, 1), v(-1, 0)))).toBe('Kitchen')
    expect(roomOf(l, roomByWall(l, v(4.05, 1), v(1, 0)))).toBe('Hall')
  })
  it('is the one behind it where it is looked at from out of doors', () => {
    const { l } = house()
    expect(roomOf(l, roomByWall(l, v(2, 5.15), v(0, 1)))).toBe('Kitchen')
    expect(roomOf(l, roomByWall(l, v(8, -0.15), v(0, -1)))).toBe('Living room')
  })
  it('is the one in the corner where it is the very corner of the building', () => {
    const { l } = house()
    expect(roomOf(l, roomByWall(l, v(11.1, 5.15), v(0, 1)))).toBe('Living room')
    expect(roomOf(l, roomByWall(l, v(-0.15, -0.1), v(-1, 0)))).toBe('Kitchen')
  })
  it('is none where there is no room on either side, or only a patio', () => {
    const { l, kitchen } = house()
    expect(roomByWall(l, v(20, 0), v(0, -1))).toBeUndefined()
    l.rooms.find((r) => r.id === kitchen.id)!.open = true
    expect(roomByWall(l, v(2, 5.15), v(0, 1))).toBeUndefined()
  })
})

describe('coming in', () => {
  for (const turn of [0, 90, 215])
    it(`stands just inside the front door looking in, in a building turned ${turn}°`, () => {
      const { p, b, hall, front } = house(turn)
      const s = justInside(p, b, barriers(p))!
      expect(pointInPoly(fromSite(b, s.at), hall.poly)).toBe(true)
      const door = toSite(b, front)
      expect(Math.hypot(s.at.x - door.x, s.at.y - door.y)).toBeLessThan(1.2)
      // away from the door, and not at it
      const d = across(s)
      expect((s.at.x - door.x) * d.x + (s.at.y - door.y) * d.y).toBeGreaterThan(0.3)
      expect(s.look.y).toBeLessThan(s.y + EYE)
    })
  it('has nowhere to come in where there is no door', () => {
    const { p, b, l } = house()
    l.openings = []
    expect(justInside(p, b, barriers(p))).toBeUndefined()
  })
})

describe('which way to look', () => {
  const wall = (x0: number, y0: number, x1: number, y1: number) => ({ a: v(x0, y0), b: v(x1, y1) })
  it('is straight on where there is something to see', () => {
    expect(lookFrom(v(0, 0), 0, [])).toBe(0)
    expect(lookFrom(v(0, 0), 0, [wall(-5, 4.9, 5, 4.9)])).toBe(0)
  })
  it('is turned aside from a wall right in front', () => {
    const yaw = lookFrom(v(0, 0), 0, [wall(-1, 0.6, 1, 0.6)])
    expect(yaw).not.toBe(0)
    expect(Math.abs(yaw)).toBeLessThanOrEqual(1.3)
  })
  it('goes further round for somebody readier to turn', () => {
    const long = [wall(-9, 0.6, 9, 0.6)]
    expect(Math.abs(lookFrom(v(0, 0), 0, long))).toBeGreaterThan(Math.PI / 2)
    expect(Math.abs(lookFrom(v(0, 0), 0, long, 0.35))).toBeLessThan(Math.PI / 2)
  })
})

/** What stands on the floor, as something to walk into. */
const stood = (b: Project['buildings'][number], x: number, y: number, w: number, d: number, ht: number): Barrier => {
  const half = (Math.max(w, d) - Math.min(w, d)) / 2
  const [dx, dy] = w >= d ? [half, 0] : [0, half]
  return { a: toSite(b, v(x - dx, y - dy)), b: toSite(b, v(x + dx, y + dy)), y0: 0, y1: ht, r: Math.min(w, d) / 2 + 0.05 }
}

describe('a room with furniture in it', () => {
  // a wardrobe in one corner, a bed in another, and units along the wall with the rest
  const full = (b: Project['buildings'][number]) => [stood(b, 6.9, 0.4, 1.2, 0.6, 2.1), stood(b, 10, 1.1, 1.5, 2, 0.6), stood(b, 8.5, 4.6, 4.8, 0.6, 0.9)]
  for (const turn of [0, 130])
    it(`is seen from where there is room to stand, in a building turned ${turn}°`, () => {
      const { p, b, l, living } = house(turn)
      const all = [...barriers(p), ...full(b)]
      const s = roomView(p, b, l, living, all)!
      expect(pointInPoly(fromSite(b, s.at), living.poly)).toBe(true)
      for (const x of all) expect(closestOnSeg(s.at, x.a, x.b).d).toBeGreaterThan(x.r)
      // and it is not the back of the wardrobe that is looked at
      const d = across(s)
      const mid = toSite(b, v(8.5, 2.5))
      expect((mid.x - s.at.x) * d.x + (mid.y - s.at.y) * d.y).toBeGreaterThan(1)
    })
  it('is not seen from the middle of a chair, though anybody can walk through one', () => {
    const { p, b, l, living } = house()
    const bare = roomView(p, b, l, living, barriers(p))!
    const at = fromSite(b, bare.at)
    p.assets.push({ id: 'c', tag: 'B01-CHR-001', name: 'Chair', buildingId: b.id, levelId: l.id, x: at.x + 0.1, y: at.y, h: 0, w: 0.45, d: 0.5, ht: 0.9, angle: 0 } as unknown as Asset)
    const s = fromSite(b, roomView(p, b, l, living, barriers(p))!.at)
    expect(Math.hypot(s.x - at.x, s.y - at.y)).toBeGreaterThan(0.25)
    // a rug is stood on, and a picture is over the head of nobody who stands a foot off the wall
    p.assets = [{ ...p.assets[0], w: 3, d: 2, ht: 0.02 }]
    expect(roomView(p, b, l, living, barriers(p))!.at).toEqual(bare.at)
  })
  it('is seen over a table, which is not in the way of looking', () => {
    const { p, b, l, living } = house()
    const bare = roomView(p, b, l, living, barriers(p))!
    const s = roomView(p, b, l, living, [...barriers(p), stood(b, 8.5, 2.5, 1.6, 0.9, 0.75)])!
    expect(s.at).toEqual(bare.at)
  })
})

describe('going to a thing', () => {
  const thing = (b: Project['buildings'][number], x: number, y: number, w: number, d: number, ht: number, angle = 0) => ({ id: 'a', tag: 'B01-WRD-001', type: 'other', name: 'Thing', buildingId: b.id, levelId: b.levels[0].id, x, y, h: 0, w, d, ht, angle }) as unknown as Asset
  for (const turn of [0, 130])
    it(`stands before the front of it, in a building turned ${turn}°`, () => {
      const { p, b, l } = house(turn)
      const at = fromSite(b, standBefore(p, b, l, thing(b, 8.5, 0.35, 1.2, 0.6, 2), [...barriers(p), stood(b, 8.5, 0.35, 1.2, 0.6, 2)])!)
      expect(at.x).toBeCloseTo(8.5, 2)
      expect(at.y).toBeCloseTo(0.65 + 1.1, 2)
    })
  it('goes round to where there is room, and never into the next thing', () => {
    const { p, b, l, living } = house()
    const all = [...barriers(p), stood(b, 8.5, 0.35, 1.2, 0.6, 2), stood(b, 8.5, 1.9, 2, 2, 0.6)]
    const at = standBefore(p, b, l, thing(b, 8.5, 0.35, 1.2, 0.6, 2), all)!
    expect(pointInPoly(fromSite(b, at), living.poly)).toBe(true)
    for (const x of all) expect(closestOnSeg(at, x.a, x.b).d).toBeGreaterThan(x.r)
  })
  it('stands as far from the end of a van as from a chair, and not in it', () => {
    const { p, b, l } = house()
    const van = thing(b, 8.5, 2.5, 2, 4.4, 2)
    const at = fromSite(b, standBefore(p, b, l, van, [...barriers(p), stood(b, 8.5, 2.5, 2, 4.4, 2)])!)
    expect(Math.abs(at.x - 8.5)).toBeGreaterThan(1 + BODY)
  })
  it('looks at what is on a table from beside the table', () => {
    const { p, b, l } = house()
    const all = [...barriers(p), stood(b, 8.5, 2.5, 1.6, 0.9, 0.75)]
    const at = standBefore(p, b, l, { ...thing(b, 8.5, 2.5, 0.2, 0.2, 0.3), h: 0.75 }, all)!
    for (const x of all) expect(closestOnSeg(at, x.a, x.b).d).toBeGreaterThan(x.r)
  })
})

describe('seeing a room', () => {
  for (const turn of [0, 130])
    it(`stands in the room, clear of its walls, and looks across it, in a building turned ${turn}°`, () => {
      const { p, b, l, living } = house(turn)
      const s = roomView(p, b, l, living, barriers(p))!
      const at = fromSite(b, s.at)
      expect(pointInPoly(at, living.poly)).toBe(true)
      for (const w of levelWalls(l)) expect(closestOnSeg(at, w.a, w.b).d).toBeGreaterThan(0.25)
      // most of it is in front, and none of the best of it behind
      const d = across(s)
      const mid = toSite(b, v(8.5, 2.5))
      expect((mid.x - s.at.x) * d.x + (mid.y - s.at.y) * d.y).toBeGreaterThan(1)
      expect(s.levelId).toBe(l.id)
    })
  for (const turn of [0, 40])
    it(`looks along the ridge of an attic from one end of it, in a building turned ${turn}°`, () => {
      const { p, b, l } = attic(turn)
      const s = roomView(p, b, l, l.rooms[0], barriers(p))!
      const [at, to] = [fromSite(b, s.at), fromSite(b, v(s.look.x, s.look.z))]
      expect(headAt(b, l, at)).toBeGreaterThan(2)
      // 11 metres long and 5 wide, with the ridge along the middle of it
      expect(Math.min(at.x, 11 - at.x)).toBeLessThan(2)
      expect([at.y, to.y]).toEqual([expect.closeTo(2.5, 1), expect.closeTo(2.5, 1)])
    })

  it('is set down on another storey straight up from here only where there is the height to stand', () => {
    const { p, b, l } = attic(40)
    const went: string[] = []
    const as = (at: Vec2) => {
      const { x, y } = toSite(b, at)
      const standing = (x: number, z: number) => standingAt(p, x, z, b.id)
      const me = { p, opts: { mode: 'walk' }, pos: { x, z: y }, standing, dropAim() {}, applyWalkCamera() {}, put: () => went.push('straight'), start: () => went.push('start') }
      for (const to of [l, b.levels[0]]) Viewer.prototype.setLevel.call(me as unknown as Viewer, b.id, to.id)
      return went.splice(0)
    }
    expect(as(v(3, 2.5))).toEqual(['straight', 'straight'])
    // under the slope upstairs, and in the middle of the floor downstairs
    expect(as(v(3, 0.9))).toEqual(['start', 'straight'])
  })

  it('gives nothing for a cupboard there is no standing in', () => {
    const { p, b, l } = house()
    const small = addRoom(p, b.id, l.id, box(11, 0, 11.4, 0.5), 'cupboard')!
    expect(roomView(p, b, l, small, barriers(p))).toBeUndefined()
  })
})
