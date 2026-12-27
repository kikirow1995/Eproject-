import { describe, expect, it } from 'vitest'
import { levelWalls, v } from '../geom/geom'
import { faceAt, faceLooks, frame } from '../model/faces'
import { addAsset, addBoard, addLevel, addOpening, addPoint, addRoom, addStair, addWall, connect, newProject } from '../model/ops'
import { addBasement } from '../model/storeys'
import type { Vec2 } from '../model/types'
import { facingWall, homeOf, picked, placeOf, roomAt, roundOf, sayWhat, wallAt, whatIsIn } from './where'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]

/** Living room, hall and kitchen in a row; a bedroom over them. */
function house() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  const living = addRoom(p, b.id, g.id, box(0, 0, 4, 4), 'living', 'Living room')!
  const kitchen = addRoom(p, b.id, g.id, box(6, 0, 10, 4), 'kitchen', 'Kitchen')!
  const hall = addRoom(p, b.id, g.id, box(4, 0, 6, 4), 'hall', 'Hall')!
  const up = b.levels[1] ?? addLevel(p, b.id)!
  const bed = addRoom(p, b.id, up.id, box(0, 0, 4, 4), 'bedroom', 'Bedroom')!
  return { p, b, g, up, living, kitchen, hall, bed }
}

describe('showing somebody round', () => {
  it('starts in the hall and takes in every room once, upstairs after down', () => {
    const { p } = house()
    const names = roundOf(p).map((s) => s.r.name)
    expect(names[0]).toBe('Hall')
    expect([...names.slice(1, 3)].sort()).toEqual(['Kitchen', 'Living room'])
    expect(names[3]).toBe('Bedroom')
    expect(names).toHaveLength(4)
  })
  it('starts in the room the front door opens into, where that is not the hall', () => {
    const { p, b, g } = house()
    // the hall leads nowhere but between the other two
    addOpening(p, b.id, g.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.9, height: 2, sill: 0 })
    expect(roundOf(p).map((s) => s.r.name)).toEqual(['Living room', 'Hall', 'Kitchen', 'Bedroom'])
  })
  it('leaves the cellar until last', () => {
    const { p, b } = house()
    const cellar = addBasement(b)!
    addRoom(p, b.id, cellar.id, box(0, 0, 4, 4), 'store', 'Cellar')
    expect(roundOf(p).at(-1)?.r.name).toBe('Cellar')
  })
  it('counts what is in the room, and nothing from the room next door or overhead', () => {
    const { p, b, g, up } = house()
    const at = (x: number, y: number, levelId = g.id) => ({ buildingId: b.id, levelId, x, y, h: 0.45, angle: 0 })
    addPoint(p, 'socket2', at(1, 0.1))
    addPoint(p, 'socket2', at(3, 0.1))
    addPoint(p, 'light', at(2, 2))
    addPoint(p, 'socket2', at(8, 0.1))
    addPoint(p, 'socket2', at(1, 0.1, up.id))
    const stop = roundOf(p).find((s) => s.r.name === 'Living room')!
    const list = whatIsIn(p, stop)
    expect(list).toHaveLength(2)
    expect(list[0]).toMatch(/^2 × /)
    expect(list[1]).not.toMatch(/×/)
  })
})

describe('what is under the cross in the middle', () => {
  it('gives the name, the circuit and the height of something on a wall', () => {
    const { p, b, g } = house()
    const pt = addPoint(p, 'socket2', { buildingId: b.id, levelId: g.id, x: 1, y: 0.1, h: 0.45, angle: Math.PI / 2 })
    pt.label = 'By the telly'
    expect(sayWhat(p, { t: 'point', id: pt.id })).toBe('By the telly · 0.45 m')
  })
  it('says nothing of what is no longer there', () => {
    const { p } = house()
    expect(sayWhat(p, { t: 'point', id: 'gone' })).toBeUndefined()
    expect(placeOf(p, { t: 'point', id: 'gone' })).toBeNull()
  })
})

describe('the wall in front', () => {
  it('is the one of the room stood in, just this side of it', () => {
    const { b, g } = house()
    // up the plan, down it and across it
    expect(facingWall(b, g, { x: 2, z: 2 }, Math.PI)!.at.y).toBeCloseTo(0.3)
    expect(facingWall(b, g, { x: 2, z: 2 }, 0)!.at.y).toBeCloseTo(3.7)
    expect(facingWall(b, g, { x: 2, z: 2 }, Math.PI / 2)!.at.x).toBeCloseTo(3.7)
  })
  it('is the wall a doorway is in, not whatever is seen through it', () => {
    const { p, b, g } = house()
    addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 2, angle: Math.PI / 2, width: 0.8, height: 2, sill: 0 })
    expect(facingWall(b, g, { x: 2, z: 2 }, Math.PI / 2)!.at.x).toBeCloseTo(3.7)
  })
  it('is found in a building that has been turned round', () => {
    const { b, g } = house()
    b.origin = v(20, 10)
    b.rotation = 90
    // the room's own middle is at (2, 2): turned a quarter round it is at (18, 12) on the site
    expect(roomAt(b, g, { x: 18, z: 12 })?.name).toBe('Living room')
    const q = facingWall(b, g, { x: 18, z: 12 }, 0)!.at
    expect(q.x).toBeCloseTo(3.7)
    expect(q.y).toBeCloseTo(2)
  })
  it('is none too far off to be the one meant', () => {
    const { b, g } = house()
    expect(facingWall(b, g, { x: -30, z: 2 }, Math.PI / 2)).toBeUndefined()
  })
})

describe('the wall that was tapped', () => {
  it('is the one the tap is on, however close to the corner', () => {
    const { b, g } = house()
    const [across, along] = [levelWalls(g).find((w) => Math.abs(w.a.x - 4) < 0.01 && Math.abs(w.b.x - 4) < 0.01)!, levelWalls(g).find((w) => Math.abs(w.a.y) < 0.01 && Math.abs(w.b.y) < 0.01)!]
    const eye = v(2, 2)
    for (const near of [0.01, 0.04, 0.2, 1]) {
      // on the wall across, a hand's breadth or less from the other
      const q = wallAt(g, v(4 - across.thickness / 2, along.thickness / 2 + near), v(-1, 0), eye)
      expect(q.out.x).toBeCloseTo(-1)
      expect(q.at.x).toBeCloseTo(4 - across.thickness / 2 - 0.05)
      const face = faceAt(g, q.at, 1, q.out)!
      expect(faceLooks(frame(face)), `${near}`).toBe('east')
      // and on the other, as near the one across
      const r = wallAt(g, v(4 - across.thickness / 2 - near, along.thickness / 2), v(0, 1), eye)
      expect(faceLooks(frame(faceAt(g, r.at, 1, r.out)!)), `${near}`).toBe('north')
    }
    expect(b.levels).toHaveLength(2)
  })

  it('is the wall a doorway goes through when the side of the doorway is tapped, on the side it is seen from', () => {
    const { g } = house()
    // the reveal of a doorway in the wall across, which looks along the wall: tapped past the middle of it
    for (const x of [3.98, 4, 4.02])
      for (const eye of [v(2, 2.3), v(6, 2.3)]) {
        const q = wallAt(g, v(x, 1.6), v(0, 1), eye)
        expect(Math.sign(q.out.x)).toBe(eye.x < 4 ? -1 : 1)
        expect(Math.sign(q.at.x - 4)).toBe(eye.x < 4 ? -1 : 1)
      }
  })
})

describe('where things are', () => {
  it('puts an asset at its own place on the site', () => {
    const { p, b, g } = house()
    b.origin = v(5, 0)
    const a = addAsset(p, { buildingId: b.id, levelId: g.id, x: 1, y: 1, h: 1, angle: 0 }, 'Boiler', 'hvac')
    expect(placeOf(p, { t: 'asset', id: a.id })?.pos.x).toBeCloseTo(6)
  })
})

describe('something picked in 3D', () => {
  it('is what can be selected, and which part of it', () => {
    expect(picked('point:abc')).toEqual({ t: 'point', id: 'abc' })
    expect(picked('roof:abc:2')).toEqual({ t: 'roof', id: 'abc', part: 2 })
  })
  it('is changed on the storey that it is on', () => {
    const { p, b, g, up, hall, bed } = house()
    const on = (levelId: string) => ({ buildingId: b.id, levelId })
    const upstairs = { ...on(up.id), x: 0, y: 1, h: 0.45, angle: 0 }
    expect(homeOf(p, { t: 'room', id: hall.id })).toEqual(on(g.id))
    expect(homeOf(p, { t: 'room', id: bed.id })).toEqual(on(up.id))
    const socket = addPoint(p, 'socket2', upstairs)
    expect(homeOf(p, { t: 'point', id: socket.id })).toEqual(on(up.id))
    const board = addBoard(p, { ...upstairs, ...on(g.id) })
    expect(homeOf(p, { t: 'board', id: board.id })).toEqual(on(g.id))
    const window = addOpening(p, b.id, up.id, { kind: 'window', x: 2, y: 0, angle: 0, width: 1.2, height: 1.2, sill: 0.9 })!
    expect(homeOf(p, { t: 'opening', id: window.id })).toEqual(on(up.id))
    const wall = addWall(p, b.id, up.id, v(0, 2), v(4, 2))!
    expect(homeOf(p, { t: 'wall', id: wall.id })).toEqual(on(up.id))
    const stairs = addStair(p, b.id, g.id, { x: 5, y: 0.5, angle: Math.PI / 2 })!
    expect(homeOf(p, { t: 'stair', id: stairs.id })).toEqual(on(g.id))
    // a cable may go through any number of them
    const cable = connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: socket.id })!
    expect(homeOf(p, { t: 'cable', id: cable.id })).toBeUndefined()
    expect(homeOf(p, { t: 'room', id: 'gone' })).toBeUndefined()
  })
})
