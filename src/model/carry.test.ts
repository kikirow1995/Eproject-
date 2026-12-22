import { describe, expect, it } from 'vitest'
import { add, rectPoly, v } from '../geom/geom'
import { carriedBy, carryAll, carryEdges } from './carry'
import { addAsset, addBoard, addCircuit, addOpening, addPoint, addRoom, newProject } from './ops'
import type { Placed, Project } from './types'

/** Two rooms side by side, sharing the wall at x = 4. */
function job() {
  const p: Project = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const room = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living')!
  const next = addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(8, 3)), 'kitchen')!
  const at = (x: number, y: number, angle: number, h = 0.45): Placed => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  return { p, b, l, room, next, at }
}
const E = 0
const S = Math.PI / 2
const W = Math.PI

describe('what goes with a room that is dragged', () => {
  it('takes the doors and sockets of the wall that is moved, and leaves those of the others', () => {
    const { p, b, l, room, at } = job()
    const left = addPoint(p, 'socket2', at(0, 1, E))
    const top = addPoint(p, 'socket2', at(1, 0, S))
    const lamp = addPoint(p, 'light', at(2, 1.5, 0, 2.4))
    const win = addOpening(p, b.id, l.id, { kind: 'window', x: 0, y: 2, angle: Math.PI / 2, width: 1, height: 1.2, sill: 0.9 })!
    const c = carriedBy(p, b, l, room)
    // the left-hand wall pulled out by a metre
    room.poly = room.poly.map((q) => (q.x === 0 ? v(-1, q.y) : q))
    carryEdges(p, l, c, room.poly)
    expect([left.x, left.y]).toEqual([-1, 1])
    expect(win.x).toBeCloseTo(-1)
    expect(win.y).toBeCloseTo(2)
    expect([top.x, top.y]).toEqual([1, 0])
    expect([lamp.x, lamp.y]).toEqual([2, 1.5])
  })

  it('pushes a socket along when its wall gets too short for it, and puts it back when the drag comes back', () => {
    const { p, b, l, room, at } = job()
    const top = addPoint(p, 'socket2', at(0.5, 0, S))
    const c = carriedBy(p, b, l, room)
    const was = room.poly
    room.poly = was.map((q) => (q.x === 0 ? v(1, q.y) : q))
    carryEdges(p, l, c, room.poly)
    expect(top.x).toBeCloseTo(1.05)
    expect(top.y).toBeCloseTo(0)
    room.poly = was
    carryEdges(p, l, c, room.poly)
    expect(top.x).toBeCloseTo(0.5)
  })

  it('leaves what faces the room next door on that room’s side of the wall', () => {
    const { p, b, l, room, at } = job()
    const mine = addPoint(p, 'socket2', at(4, 1, W))
    const theirs = addPoint(p, 'socket2', at(4, 2, E))
    const c = carriedBy(p, b, l, room)
    room.poly = room.poly.map((q) => (q.x === 4 ? v(3, q.y) : q))
    carryEdges(p, l, c, room.poly)
    expect(mine.x).toBeCloseTo(3)
    expect(theirs.x).toBe(4)
  })

  it('takes everything in it when the whole room is moved, with the corners of its cables', () => {
    const { p, b, l, room, next, at } = job()
    const board = addBoard(p, at(0, 0.5, E, 1.6))
    const circuit = addCircuit(p, board.id, 'radial', {})
    const sock = addPoint(p, 'socket2', at(0, 2, E), circuit.id)
    const lamp = addPoint(p, 'light', at(2, 1.5, 0, 2.4))
    const far = addPoint(p, 'socket2', at(8, 1, W))
    const box = addAsset(p, at(3, 2, 0, 0), 'Freezer', 'appliance')
    const k = p.cables.find((x) => x.b.id === sock.id)!
    k.manual = true
    k.via = [v(1, 0.5), v(1, 2)]
    const wall = { id: 'w1', a: v(1, 1), b: v(1.8, 1) }
    l.walls = [wall]
    const c = carriedBy(p, b, l, room)
    const by = v(0.5, -2)
    room.poly = c.poly.map((q) => add(q, by))
    carryAll(p, l, c, by)
    expect([board.x, board.y]).toEqual([0.5, -1.5])
    expect([sock.x, sock.y]).toEqual([0.5, 0])
    expect([lamp.x, lamp.y]).toEqual([2.5, -0.5])
    expect([box.x, box.y]).toEqual([3.5, 0])
    expect(k.via).toEqual([v(1.5, -1.5), v(1.5, 0)])
    expect(l.walls[0].a).toEqual(v(1.5, -1))
    expect([far.x, far.y]).toEqual([8, 1])
    expect(next.poly[0]).toEqual(v(4, 0))
  })
})
