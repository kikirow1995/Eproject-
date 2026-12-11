import { describe, expect, it } from 'vitest'
import { detectFaces, levelWalls, polyArea, rectPoly, stairFraction, v } from '../geom/geom'
import { addBuilding, addRoom, addStair, addWall, enclosureAt, newProject, removeWall } from './ops'
import type { Stair, Vec2 } from './types'

const seg = (x0: number, y0: number, x1: number, y1: number) => ({ a: v(x0, y0), b: v(x1, y1) })
const box = (x0: number, y0: number, x1: number, y1: number) => [seg(x0, y0, x1, y0), seg(x1, y0, x1, y1), seg(x1, y1, x0, y1), seg(x0, y1, x0, y0)]
const areas = (faces: Vec2[][]) => faces.map((f) => Math.round(Math.abs(polyArea(f)) * 100) / 100).sort((a, b) => a - b)

describe('finding the spaces that walls close in', () => {
  it('finds one space in a plain box, wound like a hand-drawn room', () => {
    const faces = detectFaces(box(0, 0, 4, 3))
    expect(areas(faces)).toEqual([12])
    expect(Math.sign(polyArea(faces[0]))).toBe(Math.sign(polyArea(rectPoly(v(0, 0), v(4, 3)))))
  })

  it('finds nothing until the last wall closes the loop', () => {
    expect(detectFaces(box(0, 0, 4, 3).slice(0, 3))).toEqual([])
  })

  it('splits a box with a partition that stops on the walls part-way along', () => {
    expect(areas(detectFaces([...box(0, 0, 6, 3), seg(4, 0, 4, 3)]))).toEqual([6, 12])
  })

  it('handles walls that cross each other', () => {
    expect(areas(detectFaces([...box(0, 0, 4, 4), seg(2, -1, 2, 5), seg(-1, 2, 5, 2)]))).toEqual([4, 4, 4, 4])
  })

  it('ignores a wall that stops short', () => {
    expect(areas(detectFaces([...box(0, 0, 6, 3), seg(4, 0, 4, 2)]))).toEqual([18])
  })

  it('copes with corners drawn a few millimetres apart', () => {
    expect(areas(detectFaces([seg(0, 0, 4, 0), seg(4.004, 0.003, 4, 3), seg(4, 3, 0, 3.005), seg(0, 3, 0, 0)])).length).toBe(1)
  })
})

describe('walls and spaces on a level', () => {
  const setup = () => {
    const p = newProject('t')
    const b = p.buildings[0] ?? addBuilding(p)
    const l = b.levels[0]
    const wall = (x0: number, y0: number, x1: number, y1: number) => addWall(p, b.id, l.id, v(x0, y0), v(x1, y1))
    return { p, b, l, wall }
  }

  it('makes a space as soon as walls close one in, and removes it when a wall goes', () => {
    const { p, l, wall } = setup()
    wall(0, 0, 5, 0)
    wall(5, 0, 5, 4)
    wall(5, 4, 0, 4)
    expect(l.rooms.length).toBe(0)
    const last = wall(0, 4, 0, 0)!
    expect(l.rooms.length).toBe(1)
    expect(l.rooms[0].source).toBe('walls')
    expect(Math.abs(polyArea(l.rooms[0].poly))).toBeCloseTo(20)
    expect(levelWalls(l).length).toBe(4)
    removeWall(p, last.id)
    expect(l.rooms.length).toBe(0)
  })

  it('keeps a named space when its walls are redrawn, and follows the new shape', () => {
    const { p, l, wall } = setup()
    wall(0, 0, 5, 0)
    wall(5, 0, 5, 4)
    wall(5, 4, 0, 4)
    wall(0, 4, 0, 0)
    l.rooms[0].name = 'Workshop'
    l.rooms[0].named = true
    const id = l.rooms[0].id
    wall(3, 0, 3, 4)
    expect(l.rooms.length).toBe(2)
    const kept = l.rooms.find((r) => r.id === id)!
    expect(kept.name).toBe('Workshop')
    expect([6, 12]).toContain(Math.round(Math.abs(polyArea(kept.poly))))
    removeWall(p, l.walls[4].id)
    expect(l.rooms.length).toBe(1)
    expect(l.rooms[0].name).toBe('Workshop')
    expect(Math.abs(polyArea(l.rooms[0].poly))).toBeCloseTo(20)
  })

  it('splits a hand-drawn room when a wall is drawn across it, keeping its name on one side', () => {
    const { p, b, l, wall } = setup()
    const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(6, 4)), 'living', 'Lounge')!
    wall(4, 0, 4, 4)
    expect(l.rooms.length).toBe(2)
    expect(l.rooms.map((x) => x.name)).toContain('Lounge')
    expect(l.rooms.find((x) => x.id === r.id)?.source).toBe('walls')
    expect(areas(l.rooms.map((x) => x.poly))).toEqual([8, 16])
    // the outline is still walled all the way round, plus the new partition
    const len = levelWalls(l).reduce((a, w) => a + Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), 0)
    expect(len).toBeCloseTo(6 + 4 + 6 + 4 + 4)
  })

  it('leaves hand-drawn rooms alone when a wall is drawn outside them', () => {
    const { p, b, l, wall } = setup()
    const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'kitchen')!
    wall(4, 0, 7, 0)
    wall(7, 0, 7, 3)
    expect(l.rooms.length).toBe(1)
    wall(7, 3, 4, 3)
    expect(l.rooms.length).toBe(2)
    expect(l.rooms.find((x) => x.id === r.id)?.source).toBeUndefined()
    expect(l.rooms.find((x) => x.id !== r.id)?.source).toBe('walls')
  })

  it('finds the area around a tap only where something closes it in', () => {
    const { l, wall } = setup()
    wall(0, 0, 5, 0)
    wall(5, 0, 5, 4)
    wall(5, 4, 0, 4)
    expect(enclosureAt(l, v(2, 2))).toBeUndefined()
    wall(0, 4, 0, 0)
    expect(enclosureAt(l, v(2, 2))).toBeDefined()
    expect(enclosureAt(l, v(8, 2))).toBeUndefined()
  })
})

describe('stairs', () => {
  const straight: Stair = { id: 's', name: 'Stairs', x: 0, y: 0, angle: 0, run: 3, width: 1, kind: 'straight' }

  it('climbs evenly from the bottom step to the top', () => {
    expect(stairFraction(straight, v(-1.5, 0))).toBeCloseTo(0)
    expect(stairFraction(straight, v(0, 0.3))).toBeCloseTo(0.5)
    expect(stairFraction(straight, v(1.5, 0))).toBeCloseTo(1)
    expect(stairFraction(straight, v(0, 0.6))).toBeUndefined()
    expect(stairFraction(straight, v(1.6, 0))).toBeUndefined()
  })

  it('follows the direction the flight was drawn in', () => {
    const down: Stair = { ...straight, angle: Math.PI / 2 }
    expect(stairFraction(down, v(0, -1.4))).toBeLessThan(0.1)
    expect(stairFraction(down, v(0, 1.4))).toBeGreaterThan(0.9)
  })

  it('goes up one side of a dog-leg, across the half landing and back down the other', () => {
    const dog: Stair = { ...straight, kind: 'dogleg', run: 2.5, width: 2 }
    expect(stairFraction(dog, v(-1.25, 0.5))).toBeCloseTo(0)
    expect(stairFraction(dog, v(1.2, 0.5))).toBeCloseTo(0.5)
    expect(stairFraction(dog, v(1.2, -0.5))).toBeCloseTo(0.5)
    expect(stairFraction(dog, v(-1.25, -0.5))).toBeCloseTo(1)
  })

  it('is added to a level with sensible defaults', () => {
    const p = newProject('t')
    const b = p.buildings[0] ?? addBuilding(p)
    const st = addStair(p, b.id, b.levels[0].id, { x: 2, y: 2 })!
    expect(b.levels[0].stairs).toHaveLength(1)
    expect(st.run).toBeGreaterThan(2)
    expect(st.kind).toBe('straight')
  })
})
