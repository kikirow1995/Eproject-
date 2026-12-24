import { describe, expect, it } from 'vitest'
import { polyArea, rectPoly, v } from '../geom/geom'
import { carryAll, goesWith, holdWalls, moveWalls, reshapeRoom, takeHold } from './carry'
import { addBoard, addCircuit, addOpening, addPoint, addRoom, addWall, newProject, syncSpaces } from './ops'
import { setRoomSize } from './rooms'
import type { ID, Placed, Project, Room, Vec2 } from './types'

const E = 0
const W = Math.PI

/** Rooms drawn corner to corner: name → left, top, right, bottom. */
function plan(rooms: Record<string, [number, number, number, number]>) {
  const p: Project = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const id: Record<string, ID> = {}
  for (const [name, [x0, y0, x1, y1]] of Object.entries(rooms)) {
    const r = addRoom(p, b.id, l.id, rectPoly(v(x0, y0), v(x1, y1)), 'other')!
    r.name = name
    r.named = true
    id[name] = r.id
  }
  const get = (name: string): Room => l.rooms.find((r) => r.id === id[name])!
  const at = (x: number, y: number, angle: number, h = 0.45): Placed => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  const area = (name: string) => Math.round(Math.abs(polyArea(get(name).poly)) * 1000) / 1000
  const corners = (name: string) =>
    get(name)
      .poly.map((q) => `${Math.round(q.x * 1000) / 1000},${Math.round(q.y * 1000) / 1000}`)
      .sort()
      .join(' ')
  /** Drag the side of a room between these two corners by so much. */
  const drag = (name: string, on: (q: Vec2) => boolean, by: Vec2) => {
    const r = get(name)
    const i = r.poly.findIndex((q, k) => on(q) && on(r.poly[(k + 1) % r.poly.length]))
    const g = takeHold(p, b, l, r, [i])
    const n = r.poly.length
    reshapeRoom(
      p,
      l,
      g,
      r.poly.map((q, k) => (k === i || k === (i + 1) % n ? v(q.x + by.x, q.y + by.y) : q)),
    )
    syncSpaces(l)
  }
  const size = (name: string, axis: 'x' | 'y', n: number) => setRoomSize(p, b, l, get(name), axis, n)
  const wall = (x0: number, y0: number, x1: number, y1: number) => {
    const w = addWall(p, b.id, l.id, v(x0, y0), v(x1, y1))!
    syncSpaces(l)
    return w
  }
  return { p, b, l, get, at, area, corners, drag, size, wall }
}
const x = (n: number) => (q: Vec2) => Math.abs(q.x - n) < 1e-6
/** Nothing is in two rooms, and nothing has been lost between them. */
const floor = (l: { rooms: Room[] }) => Math.round(l.rooms.reduce((n, r) => n + Math.abs(polyArea(r.poly)), 0) * 1000) / 1000

describe('the wall between two rooms', () => {
  it('is one wall: dragged from either room it moves for both, with the door in it and the sockets either side', () => {
    for (const from of ['Living', 'Kitchen']) {
      const { p, b, l, at, corners, drag } = plan({ Living: [0, 0, 4, 3], Kitchen: [4, 0, 7, 3] })
      const mine = addPoint(p, 'socket2', at(4, 1, W))
      const theirs = addPoint(p, 'socket2', at(4, 2, E))
      const far = addPoint(p, 'socket2', at(7, 2, W))
      const door = addOpening(p, b.id, l.id, { kind: 'door', x: 4, y: 1.5, angle: Math.PI / 2, width: 0.8, height: 2, sill: 0 })!
      drag(from, x(4), v(1, 0))
      expect([corners('Living'), corners('Kitchen')]).toEqual(['0,0 0,3 5,0 5,3', '5,0 5,3 7,0 7,3'])
      expect([mine, theirs, far, door].map((q) => [q.x, q.y])).toEqual([
        [5, 1],
        [5, 2],
        [7, 2],
        [5, 1.5],
      ])
      expect(floor(l)).toBe(21)
    }
  })

  it('moves for both when a size is typed, and what is beyond stays', () => {
    const { l, corners, size } = plan({ Living: [0, 0, 4, 3], Kitchen: [4, 0, 7, 3], Hall: [0, 3, 7, 4] })
    expect(size('Living', 'x', 5)).toBe(true)
    expect([corners('Living'), corners('Kitchen'), corners('Hall')]).toEqual(['0,0 0,3 5,0 5,3', '5,0 5,3 7,0 7,3', '0,3 0,4 7,3 7,4'])
    // the hall is as long as both rooms: only the part of its wall that is theirs goes
    expect(size('Kitchen', 'y', 2.5)).toBe(true)
    expect(corners('Hall')).toBe('0,3 0,4 5,2.5 5,3 7,2.5 7,4')
    expect(floor(l)).toBe(28)
    // and back again, with no corner left behind
    expect(size('Kitchen', 'y', 3)).toBe(true)
    expect(corners('Hall')).toBe('0,3 0,4 7,3 7,4')
  })

  it('goes with every room along it, and only as much of a longer wall as is shared', () => {
    const { l, corners, drag } = plan({ Living: [0, 0, 4, 6], Kitchen: [4, 0, 7, 3], Utility: [4, 3, 7, 6] })
    drag('Living', x(4), v(0.5, 0))
    expect([corners('Kitchen'), corners('Utility')]).toEqual(['4.5,0 4.5,3 7,0 7,3', '4.5,3 4.5,6 7,3 7,6'])
    drag('Kitchen', x(4.5), v(-1.5, 0))
    expect([corners('Living'), corners('Kitchen'), corners('Utility')]).toEqual(['0,0 0,6 3,0 3,3 4.5,3 4.5,6', '3,0 3,3 7,0 7,3', '4.5,3 4.5,6 7,3 7,6'])
    expect(floor(l)).toBe(42)
    drag('Kitchen', x(3), v(1.5, 0))
    expect(corners('Living')).toBe('0,0 0,6 4.5,0 4.5,6')
  })

  it('leaves a room alone that would be squashed flat, and a cupboard in the corner of the one that is moved', () => {
    const { corners, drag } = plan({ Living: [0, 0, 4, 3], Kitchen: [4, 0, 7, 3], Cupboard: [3, 0, 4, 1] })
    drag('Living', x(4), v(5, 0))
    expect([corners('Kitchen'), corners('Cupboard')]).toEqual(['4,0 4,3 7,0 7,3', '3,0 3,1 4,0 4,1'])
  })

  it('has rooms that meet at a corner go on meeting there', () => {
    const { p, b, l, get, corners } = plan({ A: [0, 0, 4, 3], B: [4, 0, 8, 3], C: [0, 3, 4, 6], D: [4, 3, 8, 6] })
    const r = get('A')
    const i = r.poly.findIndex((q) => q.x === 4 && q.y === 3)
    const g = takeHold(p, b, l, r, [(i + 3) % 4, i], i)
    reshapeRoom(
      p,
      l,
      g,
      r.poly.map((q, k) => (k === i ? v(4.5, 3.5) : q)),
    )
    for (const n of ['A', 'B', 'C', 'D']) expect(corners(n)).toContain('4.5,3.5')
    expect(floor(l)).toBe(48)
  })

  it('stays put when the room is dragged off whole, with what is in it', () => {
    const { p, b, l, get, at, corners } = plan({ Bedroom: [0, 0, 4, 4], Shower: [3, 0, 4, 1.5], Next: [4, 0, 7, 4] })
    b.roofParts = [{ levelId: l.id, at: v(2, 2), roof: { kind: 'gable', pitch: 30, overhang: 0.2 } }]
    l.rooms.push({ id: 'z', name: 'Dressing', type: 'other', poly: rectPoly(v(0, 3), v(2, 4)), source: 'zone' })
    const board = addBoard(p, at(0, 0.5, E, 1.6))
    const c = addCircuit(p, board.id, 'radial', {})
    const lamp = addPoint(p, 'light', at(3.5, 0.7, 0, 2.4), c.id)
    p.tails = [{ id: 't', from: { t: 'p', id: lamp.id }, pts: [{ at: v(2, 1), leg: null }], end: null }]
    const held = goesWith(p, b, l, get('Bedroom'))
    get('Bedroom').poly = held.poly.map((q) => v(q.x, q.y + 5))
    carryAll(p, l, held, v(0, 5))
    expect([corners('Shower'), corners('Next')]).toEqual(['3,5 3,6.5 4,5 4,6.5', '4,0 4,4 7,0 7,4'])
    expect(l.rooms.find((r) => r.id === 'z')!.poly[0]).toEqual(v(0, 8))
    expect([lamp.y, p.tails[0].pts[0].at.y, b.roofParts[0].at.y]).toEqual([5.7, 6, 7])
  })

  it('does not take anything with it when it is only the name of an area', () => {
    const { p, b, l, at } = plan({ Kitchen: [0, 0, 6, 4] })
    l.rooms.push({ id: 'z', name: 'Dining area', type: 'other', poly: rectPoly(v(3, 0), v(6, 4)), source: 'zone' })
    const s = addPoint(p, 'socket2', at(6, 1, W))
    const lamp = addPoint(p, 'light', at(4.5, 2, 0, 2.4))
    const held = goesWith(p, b, l, l.rooms.find((r) => r.id === 'z')!)
    carryAll(p, l, held, v(-1, 0.5))
    expect([s.x, s.y, lamp.x, lamp.y]).toEqual([6, 1, 4.5, 2])
  })
})

describe('cables run in a wall', () => {
  it('keep to it when it moves, however it is moved', () => {
    const job = () => {
      const a = plan({ Living: [0, 0, 4, 4] })
      const board = addBoard(a.p, a.at(0, 2, E, 1.6))
      const c = addCircuit(a.p, board.id, 'radial', {})
      const [s1, s2] = [1, 3].map((n) => addPoint(a.p, 'socket2', a.at(4, n, W), c.id))
      const k = a.p.cables.find((q) => q.a.id === s1.id && q.b.id === s2.id)!
      k.manual = true
      k.via = [v(4, 1.5), v(4, 2.5)]
      return { ...a, k, s1 }
    }
    const one = job()
    one.drag('Living', x(4), v(1, 0))
    expect([one.s1.x, one.k.via]).toEqual([5, [v(5, 1.5), v(5, 2.5)]])
    const two = job()
    two.size('Living', 'x', 3)
    expect(two.k.via).toEqual([v(3, 1.5), v(3, 2.5)])
    // and where the room has been divided, so that its walls are drawn ones
    const three = job()
    three.wall(0, 3.5, 4, 3.5)
    three.k.via.push(v(4, 3.98))
    three.size('Living', 'x', 5)
    expect(three.k.via.map((q) => [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100])).toEqual([
      [5, 1.5],
      [5, 2.5],
      [5, 3.98],
    ])
  })
})

describe('walls drawn one by one', () => {
  it('take the hand-drawn room on the other side with them', () => {
    const { l, get, corners, wall, area } = plan({ Living: [0, 0, 4, 4], Kitchen: [4, 0, 8, 4] })
    wall(0, 2, 4, 2)
    expect([get('Living').source, get('Kitchen').source]).toEqual(['walls', undefined])
    const w = l.walls.find((q) => q.a.x === 4 && q.b.x === 4)!
    const p2 = { buildings: [{ id: 'b', levels: [l] }], points: [], boards: [], cables: [], assets: [], observations: [] } as unknown as Project
    moveWalls(p2, l, holdWalls(p2, l, [w.a, w.b], true), [w.a, w.b].map((q) => v(4.5, q.y)), true)
    syncSpaces(l)
    expect(l.rooms).toHaveLength(3)
    expect(corners('Kitchen')).toBe('4.5,0 4.5,4 8,0 8,4')
    expect([area('Living'), floor(l)]).toEqual([9, 32])
  })

  it('go with the side of a hand-drawn room, cut where they carry on past it', () => {
    const { l, corners, wall, drag } = plan({ Living: [0, 0, 4, 6], Kitchen: [4, 0, 7, 3] })
    wall(0, 5, 4, 5)
    // into the living room
    drag('Kitchen', x(4), v(-1, 0))
    expect(corners('Kitchen')).toBe('3,0 3,3 7,0 7,3')
    expect(corners('Living')).toBe('0,0 0,5 3,0 3,3 4,3 4,5')
    expect(l.rooms).toHaveLength(3)
    expect(floor(l)).toBe(33)
    // and back out past where it began
    drag('Kitchen', x(3), v(1.5, 0))
    expect(corners('Living')).toBe('0,0 0,5 4,3 4,5 4.5,0 4.5,3')
    expect(floor(l)).toBe(33)
    drag('Kitchen', x(4.5), v(-0.5, 0))
    expect(corners('Living')).toBe('0,0 0,5 4,0 4,5')
  })

  it('leave the rest of a longer wall where it is, with a step between, rather than slanting it', () => {
    const { l, area, wall, size } = plan({ Bed: [0, 0, 4, 3], Study: [0, 3, 4, 6] })
    // both divided, so that each has walls of its own along the right-hand side
    wall(2, 0, 2, 3)
    wall(2, 3, 2, 6)
    expect(size('Bed', 'x', l.rooms.find((r) => r.name === 'Bed')!.poly.some((q) => q.x === 0) ? 2.5 : 3)).toBe(true)
    for (const w of l.walls) expect(Math.min(Math.abs(w.a.x - w.b.x), Math.abs(w.a.y - w.b.y))).toBeLessThan(1e-6)
    expect(area('Study')).toBe(6)
  })
})
