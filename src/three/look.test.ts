import { describe, expect, it } from 'vitest'
import { closestOnSeg, fromSite, levelWalls, pointInPoly, toSite, v } from '../geom/geom'
import { addOpening, addRoom, newProject } from '../model/ops'
import type { Opening, Project, Vec2 } from '../model/types'
import { frontDoor, justInside, lookFrom, roomByWall, roomView } from './look'
import { EYE, wallsOf, type Barrier, type Spot } from './walk'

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

describe('seeing a room', () => {
  for (const turn of [0, 130])
    it(`stands in the room, clear of its walls, and looks across it, in a building turned ${turn}°`, () => {
      const { p, b, l, living } = house(turn)
      const s = roomView(p, b, l, living.poly, barriers(p))!
      const at = fromSite(b, s.at)
      expect(pointInPoly(at, living.poly)).toBe(true)
      for (const w of levelWalls(l)) expect(closestOnSeg(at, w.a, w.b).d).toBeGreaterThan(0.25)
      // most of it is in front, and none of the best of it behind
      const d = across(s)
      const mid = toSite(b, v(8.5, 2.5))
      expect((mid.x - s.at.x) * d.x + (mid.y - s.at.y) * d.y).toBeGreaterThan(1)
      expect(s.levelId).toBe(l.id)
    })
  it('gives nothing for a cupboard there is no standing in', () => {
    const { p, b, l } = house()
    const small = addRoom(p, b.id, l.id, box(11, 0, 11.4, 0.5), 'cupboard')!
    expect(roomView(p, b, l, small.poly, barriers(p))).toBeUndefined()
  })
})
