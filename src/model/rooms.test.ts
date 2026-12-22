import { describe, expect, it } from 'vitest'
import { bbox, rectPoly, v } from '../geom/geom'
import { addPoint, addRoom, addWall, newProject, syncSpaces } from './ops'
import { roomSize, setRoomSize } from './rooms'

function blank() {
  const p = newProject('Sizes')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  return { p, b, l }
}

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
