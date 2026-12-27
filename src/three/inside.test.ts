import { describe, expect, it } from 'vitest'
import { dist, less, levelWalls, openingsOnWall, v } from '../geom/geom'
import { addOpening, addRoom, newProject } from '../model/ops'
import type { Opening, Vec2 } from '../model/types'
import { facesOf, gapsIn, leavesOf, overWell, tooLow, type Face } from './inside'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
const door = (o: Partial<Opening> = {}): Opening => ({ id: 'd', kind: 'door', x: 4, y: 0, angle: 0, width: 0.9, height: 2, sill: 0, ...o })

function room(poly = box(0, 0, 8, 6)) {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  const r = addRoom(p, b.id, l.id, poly, 'living')!
  return { p, b, l, r, faces: () => facesOf(levelWalls(l), r.poly) }
}

describe('the plaster round a room', () => {
  it('is on the inside of each wall, looks into the room, and meets in the corners', () => {
    const { l, faces } = room()
    const half = levelWalls(l)[0].thickness / 2
    const all = faces()
    expect(all).toHaveLength(4)
    for (const f of all) {
      expect(f.ends).toEqual(['in', 'in'])
      expect((4 - (f.a.x + f.b.x) / 2) * f.n.x + (3 - (f.a.y + f.b.y) / 2) * f.n.y).toBeGreaterThan(0)
    }
    expect(all.map((f) => Math.round(dist(f.a, f.b) * 1000) / 1000).sort()).toEqual([6 - 2 * half, 6 - 2 * half, 8 - 2 * half, 8 - 2 * half].map((x) => Math.round(x * 1000) / 1000))
    all.forEach((f, i) => expect(dist(f.b, all[(i + 1) % 4].a)).toBeLessThan(1e-6))
  })
  it('knows a corner that sticks out into the room', () => {
    const { faces } = room([v(0, 0), v(8, 0), v(8, 3), v(4, 3), v(4, 6), v(0, 6)])
    const all = faces()
    expect(all).toHaveLength(6)
    expect(all.flatMap((f) => f.ends).filter((e) => e === 'out')).toHaveLength(2)
  })
  it('goes the same way about it whichever way round the room was drawn', () => {
    const { faces } = room(box(0, 0, 8, 6).reverse())
    for (const f of faces()) expect((4 - (f.a.x + f.b.x) / 2) * f.n.x + (3 - (f.a.y + f.b.y) / 2) * f.n.y).toBeGreaterThan(0)
  })
  it('goes round the outside of something standing in the room as well', () => {
    const { p, b, l } = room()
    const inner = addRoom(p, b.id, l.id, box(3, 2, 5, 4), 'store')!
    const all = facesOf(levelWalls(l), inner.poly, true)
    expect(all).toHaveLength(4)
    for (const f of all) {
      // out into the room, and past the corner at both ends
      expect((4 - (f.a.x + f.b.x) / 2) * f.n.x + (3 - (f.a.y + f.b.y) / 2) * f.n.y).toBeLessThan(0)
      expect(f.ends).toEqual(['out', 'out'])
      expect(dist(f.a, f.b)).toBeCloseTo(2.1)
    }
  })
  it('is broken by a doorway where the doorway is', () => {
    const { p, b, l, faces } = room()
    addOpening(p, b.id, l.id, door())
    const f = faces().find((x) => x.n.y > 0.9)!
    const [[s0, s1]] = gapsIn(l, f, (o) => o.kind === 'door', 0.05)
    expect(s1 - s0).toBeCloseTo(1)
    const at = f.a.x + (Math.sign(f.b.x - f.a.x) * (s0 + s1)) / 2
    expect(at).toBeCloseTo(4)
    expect(gapsIn(l, f, (o) => o.kind === 'window')).toEqual([])
  })
})

describe('lengths along a wall', () => {
  it('leaves what is between the gaps, and no slivers', () => {
    expect(less([0, 5], [[1, 2], [3, 4]])).toEqual([[0, 1], [2, 3], [4, 5]])
    expect(less([0, 5], [[-1, 1], [1, 2], [2.005, 9]])).toEqual([])
    expect(less([0, 5], [])).toEqual([[0, 5]])
  })
  it('leaves out where the roof is down at the floor', () => {
    // a gable: no height at either end, and plenty in the middle
    const low = tooLow(8, (at) => Math.min(at, 8 - at))
    const [left] = [less([0, 8], low)]
    expect(left).toHaveLength(1)
    expect(left[0][0]).toBeGreaterThanOrEqual(0.3)
    expect(left[0][0]).toBeLessThan(0.5)
    expect(left[0][1]).toBeCloseTo(8 - left[0][0])
    expect(tooLow(8, () => 2.4)).toEqual([])
    expect(less([0, 8], tooLow(8, () => 0))).toEqual([])
  })
  it('leaves out where it runs along over the stairs', () => {
    const f = { a: v(0, 0), b: v(4, 0), n: v(0, 1) } as Face
    const [[s0, s1]] = overWell(f, [box(1, -0.1, 2, 1)])
    expect([s0, s1]).toEqual([1, 2])
    expect(overWell(f, [box(1, 0.5, 2, 1)])).toEqual([])
  })
})

describe('a door standing open', () => {
  it('is hung and swung as it is drawn on the plan', () => {
    const [plain] = leavesOf(door(), 0.1, [])
    expect(plain.hinge.x).toBeLessThan(4)
    expect(plain.hinge.y).toBeGreaterThan(0)
    expect(plain.dir).toEqual({ x: expect.closeTo(0), y: expect.closeTo(1) })
    expect(plain.long).toBeLessThan(0.9)
    const [hung] = leavesOf(door({ hinge: 'other' }), 0.1, [])
    expect(hung.hinge.x).toBeGreaterThan(4)
    const [swung] = leavesOf(door({ swing: 'other' }), 0.1, [])
    expect(swung.hinge.y).toBeLessThan(0)
    expect(swung.dir.y).toBeCloseTo(-1)
  })
  it('is a pair where the doorway is a wide one', () => {
    const [a, b, ...more] = leavesOf(door({ width: 1.8 }), 0.1, [])
    expect(more).toEqual([])
    expect(a.long + b.long).toBeLessThan(1.8)
    expect([a.hinge.x, b.hinge.x].sort()).toEqual([expect.closeTo(3.14), expect.closeTo(4.86)])
    expect(a.dir.y).toBeCloseTo(b.dir.y)
  })
  it('stops short of a wall in its way', () => {
    const { p, b, l } = room(box(0, 0, 8, 6))
    addRoom(p, b.id, l.id, box(0, -0.7, 8, 0), 'hall')
    addOpening(p, b.id, l.id, door({ swing: 'other' }))
    const walls = levelWalls(l)
    const own = walls.find((w) => openingsOnWall(l, w).length)!
    const [leaf] = leavesOf(l.openings[0], own.thickness, walls)
    const end = leaf.hinge.y + leaf.dir.y * leaf.long
    expect(end).toBeGreaterThan(-0.7)
    expect(end).toBeLessThan(-0.3)
    expect(Math.hypot(leaf.dir.x, leaf.dir.y)).toBeCloseTo(1)
  })
})
