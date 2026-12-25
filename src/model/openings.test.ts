import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { clearOfOpenings, fitOpening, openingAt, sizeLike } from './openings'
import { addLevel, addOpening, addRoom, addWall, newProject, removeRoom, removeWall } from './ops'
import type { Opening } from './types'

const S = Math.PI / 2

/** A room 4 m by 3 m with walls of its own. */
function job() {
  const p = newProject('Openings')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const room = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living')!
  const put = (o: Partial<Opening>) => addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.8, height: 2, sill: 0, ...o })!
  return { p, b, l, room, put }
}

describe('a door or a window in its wall', () => {
  it('is all on the wall, however near the corner it was put', () => {
    const { l } = job()
    const at = fitOpening(l, { x: 0.05, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })
    expect(at.x).toBeCloseTo(0.5)
    expect(at.y).toBeCloseTo(0)
  })

  it('is never wider than the wall is long', () => {
    const { l } = job()
    const at = fitOpening(l, { x: 1, y: 0, angle: 0, width: 24, height: 1.2, sill: 0.9 })
    expect(at.width).toBeCloseTo(4)
    expect(at.x).toBeCloseTo(2)
  })

  it('goes beside another at the same height, not over it', () => {
    const { l, put } = job()
    put({ x: 2 })
    const at = fitOpening(l, { x: 2.1, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })
    expect(at.x).toBeCloseTo(2.8)
  })

  it('may go over one that is lower down', () => {
    const { l, put } = job()
    put({ x: 2, height: 0.8 })
    expect(fitOpening(l, { x: 2, y: 0, angle: 0, width: 0.8, height: 0.5, sill: 1.5 }).x).toBeCloseTo(2)
  })

  it('goes with the wall when the wall is deleted, and leaves the others', () => {
    const p = newProject('Walls')
    const b = p.buildings[0]
    const l = b.levels[0]
    l.rooms = []
    const one = addWall(p, b.id, l.id, v(0, 0), v(4, 0))!
    addWall(p, b.id, l.id, v(4, 0), v(4, 3))
    const gone = addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })!
    const stays = addOpening(p, b.id, l.id, { kind: 'door', x: 4, y: 1.5, angle: S, width: 0.8, height: 2, sill: 0 })!
    removeWall(p, one.id)
    expect(l.openings.some((o) => o.id === gone.id)).toBe(false)
    expect(l.openings.some((o) => o.id === stays.id)).toBe(true)
  })

  it('stays in a wall the room next door still has', () => {
    const { p, b, l, room, put } = job()
    addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(8, 3)), 'kitchen')
    const between = put({ x: 4, y: 1.5, angle: S })
    const outside = put({ x: 0, y: 1.5, angle: S })
    removeRoom(p, room.id)
    expect(l.openings.map((o) => o.id)).toContain(between.id)
    expect(l.openings.map((o) => o.id)).not.toContain(outside.id)
  })
})

describe('something fixed to a wall', () => {
  it('goes beside a doorway, not in it', () => {
    const { l, put } = job()
    put({ x: 2 })
    expect(openingAt(l, v(2.1, 0), 0.45)).toBeTruthy()
    const at = clearOfOpenings(l, v(2.1, 0), 0.45)
    expect(at.x).toBeCloseTo(2.55)
    expect(openingAt(l, at, 0.45)).toBeUndefined()
  })

  it('may go over the door, or under the window', () => {
    const { l, put } = job()
    put({ x: 2 })
    put({ kind: 'window', x: 3.2, width: 1, sill: 1, height: 1.2 })
    expect(clearOfOpenings(l, v(2, 0), 2.2)).toEqual(v(2, 0))
    expect(clearOfOpenings(l, v(3.2, 0), 0.45)).toEqual(v(3.2, 0))
  })

  it('may be a fan let into the glass', () => {
    const { l, put } = job()
    put({ kind: 'window', x: 2, width: 1, sill: 1, height: 1.2 })
    expect(clearOfOpenings(l, v(2, 0), 2, 'extractor')).toEqual(v(2, 0))
    expect(clearOfOpenings(l, v(2, 0), 2, 'socket2')).not.toEqual(v(2, 0))
  })
})

describe('the size a new door or window starts at', () => {
  /** With a hall to the right of the room, so that there is a wall with a room on both sides of it. */
  const two = () => {
    const j = job()
    addRoom(j.p, j.b.id, j.l.id, rectPoly(v(4, 0), v(6, 3)), 'hall')
    return j
  }
  const door = { kind: 'door' as const, x: 4, y: 1, angle: S }
  const window = { kind: 'window' as const, x: 1, y: 0, angle: 0 }

  it('is the usual one to begin with', () => {
    const { p, l } = two()
    expect(sizeLike(p, l, door)).toEqual({ width: 0.76, height: 2, sill: 0 })
    expect(sizeLike(p, l, window)).toEqual({ width: 1.2, height: 1.2, sill: 0.9 })
  })

  it('is that of the last one put in', () => {
    const { p, l, put } = two()
    put({ kind: 'window', x: 1, width: 1.8, height: 1.35, sill: 0.75 })
    expect(sizeLike(p, l, window)).toEqual({ width: 1.8, height: 1.35, sill: 0.75 })
    put({ kind: 'window', x: 3, width: 0.6, height: 0.9, sill: 1.2 })
    expect(sizeLike(p, l, window).width).toBe(0.6)
  })

  it('keeps the front door apart from the doors between rooms, and leaves out patio doors', () => {
    const { p, l, put } = two()
    put({ x: 1, width: 0.95, height: 2.1 })
    expect(sizeLike(p, l, door).width).toBe(0.76)
    expect(sizeLike(p, l, { kind: 'door', x: 2, y: 3, angle: 0 })).toEqual({ width: 0.95, height: 2.1, sill: 0 })
    put({ x: 2, y: 3, width: 2.4, height: 2.1 })
    expect(sizeLike(p, l, { kind: 'door', x: 0, y: 2, angle: S }).width).toBe(0.95)
  })

  it('keeps bathroom windows apart from the rest', () => {
    const { p, b, l, put } = two()
    addRoom(p, b.id, l.id, rectPoly(v(0, 3), v(3, 5)), 'bathroom')
    put({ kind: 'window', x: 0, y: 4, angle: S, width: 0.6, height: 0.6, sill: 1.4 })
    expect(sizeLike(p, l, window).width).toBe(1.2)
    expect(sizeLike(p, l, { kind: 'window', x: 1, y: 5, angle: 0 })).toEqual({ width: 0.6, height: 0.6, sill: 1.4 })
  })

  it('is as on the other floors where this one has none, and no taller than there is room for', () => {
    const { p, b, put } = two()
    put({ kind: 'window', x: 1, width: 1.8, height: 1.35, sill: 0.75 })
    const up = addLevel(p, b.id, 'First floor')!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(4, 3)), 'bedroom')
    const first = b.levels.find((x) => x.id === up.id)!
    expect(sizeLike(p, first, window)).toEqual({ width: 1.8, height: 1.35, sill: 0.75 })
    first.height = 1.9
    expect(sizeLike(p, first, window).sill).toBeCloseTo(0.5)
    first.height = 1.2
    expect(sizeLike(p, first, window)).toMatchObject({ sill: 0 })
    expect(sizeLike(p, first, window).height).toBeCloseTo(1.15)
  })
})
