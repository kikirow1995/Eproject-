import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { clearOfOpenings, fitOpening, openingAt } from './openings'
import { addOpening, addRoom, addWall, newProject, removeRoom, removeWall } from './ops'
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
