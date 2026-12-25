import { describe, expect, it } from 'vitest'
import { rectPoly, toSite, v } from '../geom/geom'
import { addAsset, addBoard, addBuilding, addCircuit, addLevel, addOpening, addPoint, addRoom, fedFrom, newProject, removeBoard, removeBuilding, removeCircuit, removeLevel, wallsLike } from './ops'
import { addGround, laidOut } from './ground'
import { ensureGrounds } from './site'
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

describe('what is only wired from what is going', () => {
  /** The board downstairs, with a socket beside it and two upstairs on a ring. */
  function wired() {
    const { p, b, ground, first } = house()
    const at = (levelId: string, x: number) => ({ buildingId: b.id, levelId, x, y: 0.1, h: 0.45, angle: Math.PI / 2 })
    const board = addBoard(p, at(ground.id, 1))
    const c = addCircuit(p, board.id, 'ring')
    const [down, up, end] = [addPoint(p, 'socket2', at(ground.id, 2), c.id), addPoint(p, 'socket2', at(first.id, 2), c.id), addPoint(p, 'socket2', at(first.id, 4), c.id)]
    return { p, b, ground, first, board, c, down, up, end }
  }

  it('counts the items on the board that are not going themselves', () => {
    const { p, ground, board, up, end } = wired()
    expect(fedFrom(p, [board], new Set([ground.id])).map((x) => x.id)).toEqual([up.id, end.id])
    expect(fedFrom(p, [board])).toHaveLength(3)
  })

  it('goes with the storey its board is on, or stays where it is, waiting to be wired', () => {
    const gone = wired()
    removeLevel(gone.p, gone.b.id, gone.ground.id)
    expect(gone.p.points).toEqual([])
    const kept = wired()
    removeLevel(kept.p, kept.b.id, kept.ground.id, true)
    expect(kept.p.points.map((x) => [x.id, x.circuitId])).toEqual([
      [kept.up.id, undefined],
      [kept.end.id, undefined],
    ])
    expect(kept.p.boards).toEqual([])
    expect(kept.p.circuits).toEqual([])
    expect(kept.p.cables).toEqual([])
  })

  it('stays when only the board goes, or only the circuit', () => {
    const a = wired()
    removeBoard(a.p, a.board.id, true)
    expect(a.p.points).toHaveLength(3)
    expect(a.p.circuits).toEqual([])
    const b = wired()
    removeCircuit(b.p, b.c.id, false)
    expect(b.p.points.every((x) => !x.circuitId)).toBe(true)
    expect(b.p.boards).toHaveLength(1)
    expect(b.p.cables).toEqual([])
  })
})

describe('a garden', () => {
  it('says what is laid out in it, and leaves nothing behind when it goes', () => {
    const { p } = house()
    const g = ensureGrounds(p)
    expect(laidOut(p)).toEqual([])
    addGround(p, 'lawn', rectPoly(v(0, 10), v(6, 4)))
    addGround(p, 'patio', rectPoly(v(0, 5), v(6, 4)))
    addGround(p, 'fence', [v(0, 20), v(6, 20)])
    expect(laidOut(p)).toEqual(['2 surfaces', '1 fence or wall'])
    addPoint(p, 'spike-light', { buildingId: g.id, levelId: g.levels[0].id, x: 2, y: 12, h: 0.3, angle: 0 })
    addAsset(p, { buildingId: g.id, levelId: g.levels[0].id, x: 3, y: 12, h: 0, angle: 0 }, 'Pump', 'other')
    removeBuilding(p, g.id)
    expect(p.buildings.some((b) => b.grounds)).toBe(false)
    expect(p.ground ?? []).toEqual([])
    expect(p.points).toEqual([])
    expect(p.assets).toEqual([])
    // on a site they stay
    p.kind = 'site'
    const again = ensureGrounds(p)
    removeBuilding(p, again.id)
    expect(p.buildings.some((b) => b.grounds)).toBe(true)
  })
})

describe('an empty storey', () => {
  it('can be given the walls and windows of another, with nothing named', () => {
    const { p, b, ground, first } = house()
    addOpening(p, b.id, ground.id, { kind: 'window', x: 3, y: 0, angle: 0, width: 1.2, height: 1.2, sill: 0.9 })
    addOpening(p, b.id, ground.id, { kind: 'door', x: 6, y: 2, angle: Math.PI / 2, width: 0.8, height: 2, sill: 0 })
    const h = first.height
    wallsLike(ground, first)
    expect(first.rooms).toHaveLength(1)
    expect(first.rooms[0]).toMatchObject({ name: 'Space 1', type: 'other' })
    expect(first.rooms[0].id).not.toBe(ground.rooms[0].id)
    expect(first.openings.map((o) => o.kind)).toEqual(['window'])
    expect(first.height).toBe(h)
  })
})
