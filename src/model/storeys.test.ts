import { describe, expect, it } from 'vitest'
import { goingUp, levelAbove, levelBelow, levelTags, levelWalls, rectPoly, stairTo, toSite, v } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { settleAttics } from './attic'
import { buildDemo } from './demo'
import { addAsset, addBoard, addBuilding, addCircuit, addLevel, addOpening, addPoint, addRoom, addStair, addWall, connect, fedFrom, newProject, outsideLike, removeBoard, removeBuilding, removeCircuit, removeLevel, removePoint, wallsLike } from './ops'
import type { Project } from './types'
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

  it('takes glass that went right up to the ceiling with it, and leaves a door as it was', () => {
    const { p, b, ground } = house()
    const put = (kind: 'door' | 'window', height: number, sill: number) => addOpening(p, b.id, ground.id, { kind, x: 3, y: 0, angle: 0, width: 1, height, sill })!
    const front = put('window', ground.height, 0)
    const over = put('window', 0.5, ground.height - 0.52)
    const lift = put('door', ground.height, 0)
    const plain = put('window', 1.2, 0.9)
    setStoreyHeight(p, b, ground, 3)
    expect(front.height).toBeCloseTo(3)
    expect(over.sill + over.height).toBeCloseTo(3)
    expect(lift.height).toBeCloseTo(3)
    expect(plain.height).toBe(1.2)
    // under a low ceiling it is an ordinary door, that only just went in
    setStoreyHeight(p, b, ground, 2)
    const low = put('door', 2, 0)
    setStoreyHeight(p, b, ground, 2.6)
    expect(low.height).toBe(2)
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

  it('leaves the rest as it would be with each thing taken out by itself first, though it is not done like that', () => {
    const demo = buildDemo()
    // and as it is where a circuit that stays goes by way of a socket on one that does not
    const mixed = structuredClone(demo)
    const near = mixed.points.find((x) => x.levelId === mixed.boards[0].levelId && /socket/.test(x.kind) && x.circuitId)!
    const up = { ...near, levelId: mixed.buildings[0].levels.find((l) => l.id !== near.levelId)!.id }
    const other = addBoard(mixed, { buildingId: up.buildingId, levelId: up.levelId, x: up.x, y: up.y, angle: 0, h: 1.4 })
    const its = addCircuit(mixed, other.id, 'radial')
    const far = addPoint(mixed, 'socket2', { buildingId: up.buildingId, levelId: up.levelId, x: up.x + 1, y: up.y, angle: up.angle, h: 0.45 }, its.id)
    connect(mixed, its.id, { t: 'b', id: other.id }, { t: 'p', id: near.id })
    connect(mixed, its.id, { t: 'p', id: near.id }, { t: 'p', id: far.id })
    let left = 0
    for (const from of [demo, mixed])
      for (const { id: levelId, buildingId } of from.buildings.flatMap((b) => b.levels.map((l) => ({ id: l.id, buildingId: b.id }))))
        for (const keep of [false, true]) {
          const go = (first: (p: Project) => void) => {
            const p = structuredClone(from)
            first(p)
            removeLevel(p, buildingId, levelId, keep)
            // a cable that has been put in afresh has an id of its own every time
            return { ...p, cables: p.cables.map((k) => ({ ...k, id: from.cables.some((q) => q.id === k.id) ? k.id : 'new' })) }
          }
          const at = go(() => {})
          left += at.cables.length
          expect(at).toEqual(
            go((p) => {
              if (p.buildings.find((b) => b.id === buildingId)!.levels.filter((l) => !l.attic).length < 2) return
              for (const x of p.points.filter((q) => q.levelId === levelId)) removePoint(p, x.id)
              for (const x of p.boards.filter((q) => q.levelId === levelId)) removeBoard(p, x.id, keep)
            }),
          )
        }
    expect(left).toBeGreaterThan(50)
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
  const wall = (p: ReturnType<typeof newProject>, levelId: string, x0: number, y0: number, x1: number, y1: number) => addWall(p, p.buildings[0].id, levelId, v(x0, y0), v(x1, y1))

  it('can be given just the outside walls of another, with one open space inside to divide up', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    // an L of three rooms, one of them drawn a few centimetres off the others
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(5, 4)), 'living')
    addRoom(p, b.id, g.id, rectPoly(v(5, 0), v(9, 4)), 'kitchen')
    addRoom(p, b.id, g.id, rectPoly(v(0, 4.08), v(3, 7)), 'hall')
    addRoom(p, b.id, g.id, rectPoly(v(1, 1), v(2, 2)), 'store', 'Cupboard')
    addOpening(p, b.id, g.id, { kind: 'window', x: 3, y: 0, angle: 0, width: 1.2, height: 1.2, sill: 0.9 })
    const up = addLevel(p, b.id)!
    expect([up.rooms, up.walls, up.openings]).toEqual([[], [], []])
    outsideLike(g, up)
    expect(up.walls).toHaveLength(6)
    expect(up.rooms.map((r) => r.name)).toEqual(['Space 1'])
    expect(floorArea(up, up.rooms[0])).toBeCloseTo(9 * 4 + 3 * 3, 1)
    expect(up.openings).toEqual([])
    for (const w of levelWalls(up)) expect([w.shared, w.thickness]).toEqual([1, 0.22])
    // and a wall across it makes two of it
    wall(p, up.id, 4, 0, 4, 4)
    expect(up.rooms).toHaveLength(2)
  })

  it('has its walls as thick as the ones they stand on, and goes round a courtyard', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(10, 3)), 'living')
    addRoom(p, b.id, g.id, rectPoly(v(0, 7), v(10, 10)), 'living')
    addRoom(p, b.id, g.id, rectPoly(v(0, 3), v(3, 7)), 'hall')
    addRoom(p, b.id, g.id, rectPoly(v(7, 3), v(10, 7)), 'hall')
    g.walls.push({ id: 'w', a: v(0, 0), b: v(10, 0), thickness: 0.3 })
    const up = addLevel(p, b.id)!
    outsideLike(g, up)
    expect(up.walls).toHaveLength(8)
    const at = (y: number) => levelWalls(up).find((w) => Math.abs(w.a.y - y) < 1e-6 && Math.abs(w.b.y - y) < 1e-6)!
    expect(at(0).thickness).toBe(0.3)
    expect(at(10).thickness).toBe(0.22)
    expect(at(3).thickness).toBe(0.22)
    expect(up.rooms.map((r) => [r.name, r.open])).toEqual([['Space 1', undefined], ['Courtyard', true]])
    expect(floorArea(up, up.rooms[0])).toBeCloseTo(100 - 16)
  })

  it('goes on under the attic, which is always the last of them', () => {
    let p = newProject('t')
    addRoom(p, p.buildings[0].id, p.buildings[0].levels[0].id, rectPoly(v(0, 0), v(9, 7)), 'living')
    p.buildings[0].roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    p = structuredClone(settleAttics(p))
    let b = p.buildings[0]
    const attic = () => b.levels.find((l) => l.attic)!
    // something has been put in it, so it stays there whatever is added
    addPoint(p, 'light', { buildingId: b.id, levelId: attic().id, x: 4, y: 3.5, angle: 0, h: 1 })
    addLevel(p, b.id)
    p = structuredClone(settleAttics(p))
    b = p.buildings[0]
    const [g, up] = b.levels.filter((l) => !l.attic)
    expect(up.rooms).toEqual([])
    expect([...b.levels].sort(goingUp).map((l) => levelTags(b).get(l.id))).toEqual(['G', '1', 'A'])
    expect(levelAbove(b, g)?.id).toBe(up.id)
    expect(levelBelow(b, up)?.id).toBe(g.id)
    expect(levelAbove(b, attic())).toBeUndefined()
    // stairs put in now are for the storey that is about to be drawn
    const st = addStair(p, b.id, g.id, { x: 2, y: 5, angle: -Math.PI / 2, width: 0.9, going: 0.22 })!
    expect(stairTo(b, g, st)?.id).toBe(up.id)
    // and once there is something on it the roof and its attic are over that
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(9, 7)), 'bedroom')
    b = settleAttics(p).buildings[0]
    expect(attic().elevation).toBeGreaterThan(up.elevation + up.height)
  })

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
