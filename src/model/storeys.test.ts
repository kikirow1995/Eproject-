import { describe, expect, it } from 'vitest'
import { rectPoly, toSite, v } from '../geom/geom'
import { addBuilding, addLevel, addPoint, addRoom, newProject, removeLevel } from './ops'
import { addBasement, setStoreyHeight, turnBuilding } from './storeys'

function house() {
  const p = newProject('Storeys')
  const b = p.buildings[0]
  const ground = b.levels[0]
  ground.rooms = []
  addRoom(p, b.id, ground.id, rectPoly(v(0, 0), v(6, 4)), 'living')
  const first = addLevel(p, b.id)!
  const second = addLevel(p, b.id)!
  return { p, b, ground, first, second }
}

describe('the height of a storey', () => {
  it('takes the storeys over it up and down with its ceiling', () => {
    const { p, b, ground, first, second } = house()
    const was = [first.elevation, second.elevation]
    setStoreyHeight(p, b, ground, ground.height + 0.6)
    expect(first.elevation).toBeCloseTo(was[0] + 0.6)
    expect(second.elevation).toBeCloseTo(was[1] + 0.6)
    setStoreyHeight(p, b, first, first.height - 0.2)
    expect(first.elevation).toBeCloseTo(was[0] + 0.6)
    expect(second.elevation).toBeCloseTo(was[1] + 0.4)
  })

  it('takes the lights on its ceiling with it, and leaves the sockets', () => {
    const { p, b, ground } = house()
    const at = { buildingId: b.id, levelId: ground.id, x: 2, y: 2, angle: 0 }
    const lamp = addPoint(p, 'light', { ...at, h: ground.height })
    const socket = addPoint(p, 'socket2', { ...at, h: 0.45 })
    setStoreyHeight(p, b, ground, 3)
    expect(lamp.h).toBeCloseTo(3)
    expect(socket.h).toBeCloseTo(0.45)
  })

  it('closes up when a storey in the middle is taken out, by as much as it took up', () => {
    const { p, b, ground, first, second } = house()
    const gap = second.elevation - first.elevation
    const was = second.elevation
    removeLevel(p, b.id, first.id)
    expect(b.levels.find((l) => l.id === second.id)!.elevation).toBeCloseTo(was - gap)
    expect(ground.elevation).toBe(0)
  })

  it('leaves the rest alone when it is the top one that goes', () => {
    const { p, b, first, second } = house()
    const was = first.elevation
    removeLevel(p, b.id, second.id)
    expect(first.elevation).toBe(was)
  })
})

describe('what a new storey is called', () => {
  it('goes by how many are under it', () => {
    const { first, second } = house()
    expect(first.name).toBe('First floor')
    expect(second.name).toBe('Second floor')
  })

  it('is not thrown out by a basement, which goes under the lowest floor', () => {
    const { p, b, ground } = house()
    const low = addBasement(b)
    expect(low.name).toBe('Basement')
    expect(low.elevation + low.height).toBeLessThan(ground.elevation)
    expect(addBasement(b).name).toBe('Basement 2')
    expect(addLevel(p, b.id)!.name).toBe('Third floor')
  })
})

describe('turning a building', () => {
  it('is done about its own middle, so it stays where it stands', () => {
    const { b } = house()
    b.origin = v(20, 10)
    const mid = toSite(b, v(3, 2))
    turnBuilding(b, 90)
    expect(b.rotation).toBe(90)
    const now = toSite(b, v(3, 2))
    expect(now.x).toBeCloseTo(mid.x, 2)
    expect(now.y).toBeCloseTo(mid.y, 2)
    turnBuilding(b, -15)
    expect(b.rotation).toBe(345)
  })

  it('leaves room for the next one beside it as it stands, not as it was drawn', () => {
    const { p, b } = house()
    turnBuilding(b, 90)
    const right = Math.max(...b.levels[0].rooms[0].poly.map((q) => toSite(b, q).x))
    const next = addBuilding(p, 'Garage')
    expect(next.origin.x).toBeGreaterThan(right)
    expect(next.origin.x).toBeLessThan(right + 12)
  })
})
