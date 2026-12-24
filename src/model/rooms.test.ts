import { describe, expect, it } from 'vitest'
import { bbox, rectPoly, v } from '../geom/geom'
import { holdWalls, moveWalls } from './carry'
import { addPoint, addRoom, addWall, newProject, syncSpaces } from './ops'
import { roomSize, setRoomSize } from './rooms'

function blank() {
  const p = newProject('Sizes')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  return { p, b, l }
}

/** Two spaces side by side in 4 m by 3 m, with a partition between them. */
function pair(at: number) {
  const { p, b, l } = blank()
  const pts = [v(0, 0), v(4, 0), v(4, 3), v(0, 3)]
  pts.forEach((q, i) => addWall(p, b.id, l.id, q, pts[(i + 1) % 4]))
  const partition = addWall(p, b.id, l.id, v(at, 0), v(at, 3))!
  const [left, right] = [...l.rooms].sort((x, y) => bbox(x.poly).minX - bbox(y.poly).minX)
  const across = (r: { id: string }) => {
    const now = l.rooms.find((x) => x.id === r.id)
    return now && [bbox(now.poly).minX, bbox(now.poly).maxX].map((n) => Math.round(n * 100) / 100)
  }
  return { p, b, l, partition, left, right, across }
}

describe('a space goes with its own walls', () => {
  it('when a cupboard is made into a room in one go, and back again', () => {
    const { p, b, l, left, right, across } = pair(2)
    for (const n of [0.3, 2.4, 3.8, 0.4, 1.2]) {
      const r = l.rooms.find((x) => x.id === left.id)!
      expect(setRoomSize(p, b, l, r, 'x', n), `made ${n}`).toBe(true)
      expect(across(left), `the left one at ${n}`).toEqual([0, n])
      expect(across(right), `the right one at ${n}`).toEqual([n, 4])
      expect(l.rooms).toHaveLength(2)
    }
  })

  it('but a size that would take the wall past the next one is not taken, and nothing is moved', () => {
    const { p, b, l, left, right, across } = pair(1.5)
    const before = JSON.stringify(l)
    for (const n of [4, 4.6, 24, 240]) expect(setRoomSize(p, b, l, left, 'x', n), `made ${n}`).toBe(false)
    expect(JSON.stringify(l)).toBe(before)
    expect(setRoomSize(p, b, l, left, 'x', 2.4)).toBe(true)
    expect(across(left)).toEqual([0, 2.4])
    expect(across(right)).toEqual([2.4, 4])
    // the outside wall has nothing in its way
    expect(setRoomSize(p, b, l, l.rooms.find((r) => r.id === right.id)!, 'x', 24)).toBe(true)
    expect(across(right)).toEqual([2.4, 26.4])
    expect(across(left)).toEqual([0, 2.4])
  })

  it('when the wall between two is dragged a long way in one move', () => {
    const { p, l, left, right, across } = pair(0.4)
    left.name = 'Store'
    left.named = true
    const held = holdWalls(p, l, [v(0.4, 0), v(0.4, 3)], true)
    syncSpaces(l, moveWalls(p, l, held, [v(3.1, 0), v(3.1, 3)], true))
    expect(across(left)).toEqual([0, 3.1])
    expect(across(right)).toEqual([3.1, 4])
    expect(l.rooms.map((r) => r.source)).toEqual(['walls', 'walls'])
  })

  it('when a wall is swung round by one of its ends', () => {
    const { p, l, left, right, across } = pair(0.4)
    // its foot goes along the bottom wall to the far side
    syncSpaces(l, moveWalls(p, l, holdWalls(p, l, [v(0.4, 3)]), [v(3.9, 3)]))
    expect(across(left)).toEqual([0, 3.9])
    expect(across(right)).toEqual([0.4, 4])
  })

  it('and one that is squeezed out altogether is not left behind on top of the other', () => {
    const { p, l, left, right } = pair(2)
    syncSpaces(l, moveWalls(p, l, holdWalls(p, l, [v(2, 0), v(2, 3)], true), [v(4, 0), v(4, 3)], true))
    expect(l.rooms).toHaveLength(1)
    expect([left.id, right.id]).toContain(l.rooms[0].id)
  })
})

describe('typing the size of a room', () => {
  it('moves the right-hand wall of a drawn room, and what is on it', () => {
    const { p, b, l } = blank()
    const r = addRoom(p, b.id, l.id, rectPoly(v(1, 1), v(5, 4)), 'living')!
    const socket = addPoint(p, 'socket2', { buildingId: b.id, levelId: l.id, x: 5, y: 2, h: 0.45, angle: Math.PI })
    expect(roomSize(r)).toEqual({ width: 4, depth: 3 })
    expect(setRoomSize(p, b, l, r, 'x', 6.2)).toBe(true)
    expect(roomSize(r).width).toBeCloseTo(6.2)
    expect(roomSize(r).depth).toBeCloseTo(3)
    expect(bbox(r.poly).minX).toBe(1)
    expect(socket.x).toBeCloseTo(7.2)
  })

  it('moves the drawn walls of a space, and the partition that stops against them', () => {
    const { p, b, l } = blank()
    const pts = [v(0, 0), v(6, 0), v(6, 4), v(0, 4)]
    pts.forEach((q, i) => addWall(p, b.id, l.id, q, pts[(i + 1) % 4]))
    addWall(p, b.id, l.id, v(3, 0), v(3, 4))
    syncSpaces(l)
    expect(l.rooms).toHaveLength(2)
    const left = l.rooms.find((r) => bbox(r.poly).minX < 0.1)!
    expect(setRoomSize(p, b, l, left, 'y', 5)).toBe(true)
    // the back wall is one wall: both rooms are deeper, and the partition still divides them
    expect(l.rooms).toHaveLength(2)
    for (const r of l.rooms) expect(roomSize(r).depth).toBeCloseTo(5)
    const now = l.rooms.find((r) => bbox(r.poly).minX < 0.1)!
    expect(setRoomSize(p, b, l, now, 'x', 2)).toBe(true)
    expect(l.rooms.map((r) => roomSize(r).width!).sort((a, c) => a - c)[0]).toBeCloseTo(2)
  })

  it('does not make a room of next to nothing', () => {
    const { p, b, l } = blank()
    const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living')!
    expect(setRoomSize(p, b, l, r, 'x', 0.1)).toBe(false)
    expect(roomSize(r).width).toBe(4)
  })
})
