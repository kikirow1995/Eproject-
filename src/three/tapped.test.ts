import { describe, expect, it } from 'vitest'
import { roofForm } from '../geom/roof'
import { v } from '../geom/geom'
import { addAttic } from '../model/attic'
import { buildDemo } from '../model/demo'
import { addGround } from '../model/ground'
import type { Project } from '../model/types'
import { addAsset } from '../model/ops'
import { surfaceTapped } from './tapped'
import type { Found } from './viewer'

const home = () => {
  const p = buildDemo()
  const [b, garage] = p.buildings
  const attic = addAttic(b)!
  const [ground, first] = b.levels
  return { p, b, garage, ground, first, attic, room: (name: string) => b.levels.flatMap((l) => l.rooms).find((r) => r.name === name)! }
}
type Hit = NonNullable<Found['on']>
const wallHit = (b: { id: string }, l: { id: string }, x: number, y: number, out: [number, number], hit: string | null = null): Found => ({
  hit,
  on: { surface: 'wall', buildingId: b.id, levelId: l.id, x, y, up: 1.2, out: v(...out) } as Hit,
  wall: { buildingId: b.id, levelId: l.id, at: v(x, y), out: v(...out) },
})
const flatHit = (surface: 'floor' | 'ceiling', b: { id: string }, l: { id: string }, x: number, y: number, hit: string | null = null): Found => ({ hit, on: { surface, buildingId: b.id, levelId: l.id, x, y, up: 0 } as Hit })

describe('what is meant by pressing the building itself', () => {
  it('is the side of a wall that is looked at: the outside of the house, or the walls of a room', () => {
    const { p, b, ground, room } = home()
    expect(surfaceTapped(p, wallHit(b, ground, 2, 0, [0, -1]))).toEqual({ t: 'side', buildingId: b.id, levelId: ground.id, a: v(0, 0), b: v(9, 0) })
    expect(surfaceTapped(p, wallHit(b, ground, 2, 0, [0, 1]))).toEqual({ t: 'room', id: room('Living room').id, part: 'walls' })
    // one between two rooms has two sides, and no outside
    expect(surfaceTapped(p, wallHit(b, ground, 4.5, 2, [1, 0]))).toEqual({ t: 'room', id: room('Hall').id, part: 'walls' })
    expect(surfaceTapped(p, wallHit(b, ground, 4.5, 2, [-1, 0]))).toEqual({ t: 'room', id: room('Living room').id, part: 'walls' })
  })

  it('is the floor or the ceiling of the room that is there', () => {
    const { p, b, ground, attic, room } = home()
    expect(surfaceTapped(p, flatHit('floor', b, ground, 2, 2))).toEqual({ t: 'room', id: room('Living room').id, part: 'floor' })
    expect(surfaceTapped(p, flatHit('ceiling', b, ground, 2, 5))).toEqual({ t: 'room', id: room('Kitchen / diner').id, part: 'ceiling' })
    // there is no ceiling under the slope of a roof to put anything on
    const loft = attic.rooms[0]
    const mid = loft.poly.reduce((s, q) => v(s.x + q.x / loft.poly.length, s.y + q.y / loft.poly.length), v(0, 0))
    expect(surfaceTapped(p, flatHit('ceiling', b, attic, mid.x, mid.y))).toBeUndefined()
    // nor any outside to the storey where there is no room at all
    expect(surfaceTapped(p, flatHit('floor', b, ground, 40, 40))).toBeUndefined()
  })

  it('is a roof, and on the end of one the wall that it goes up from', () => {
    const { p, b, first } = home()
    const main = roofForm(b)!.parts.findIndex((x) => x.main)
    const hit = `roof:${b.id}:${main}`
    expect(surfaceTapped(p, { hit, on: null, at: { x: 1, y: 7, z: 1 } })).toEqual({ t: 'roof', id: b.id, part: main })
    const end = { at: v(0, 3.5), up: 6.4, out: v(-1, 0) }
    expect(surfaceTapped(p, { hit, on: null, at: { x: 0, y: 6.4, z: 3.5 }, end })).toEqual({ t: 'side', buildingId: b.id, levelId: first.id, a: v(0, 0), b: v(0, 7) })
  })

  it('is a piece of the garden, and nothing where what is pressed is in front of the wall', () => {
    const { p, b, ground } = home()
    const fence = p.ground!.find((g) => g.kind === 'fence')!
    expect(surfaceTapped(p, { hit: `ground:${fence.id}`, on: null })).toEqual({ t: 'ground', id: fence.id })
    expect(surfaceTapped(p, { hit: `ground:${addGround(p, 'patio', [v(20, 20), v(24, 20), v(24, 24)]).id}`, on: null })).toMatchObject({ t: 'ground' })
    for (const hit of [`point:${p.points[0].id}`, `board:${p.boards[0].id}`, `opening:${ground.openings[0].id}`]) expect(surfaceTapped(p, { ...wallHit(b, ground, 2, 0, [0, -1]), hit, wall: undefined })).toBeUndefined()
    // the wall that a window is in will do, once it is a finish that is being looked for
    expect(surfaceTapped(p, { ...wallHit(b, ground, 2, 0, [0, -1], `opening:${ground.openings[0].id}`), wall: undefined }, true)).toMatchObject({ t: 'side', levelId: ground.id })
  })

  it('is a pillar, or a section of a wall, where a finish is being looked for, and no chair', () => {
    const { p, b, ground } = home()
    const at = { buildingId: b.id, levelId: ground.id, x: 2, y: 2, h: 0, angle: 0 }
    const a = addAsset(p, at, 'Square pillar', 'other', { lib: 'pillar-square', w: 0.3, d: 0.3, ht: 2.4 })
    const chair = addAsset(p, at, 'Chair', 'other', { w: 0.5, d: 0.5, ht: 0.9, plain: true })
    expect(surfaceTapped(p, { hit: `asset:${a.id}`, on: null }, true)).toEqual({ t: 'asset', id: a.id })
    expect(surfaceTapped(p, { hit: `asset:${chair.id}`, on: null }, true)).toBeUndefined()
  })

  it('is nothing once what was there has gone, and nothing for the sky', () => {
    const { p } = home()
    const none: Project = { ...p, ground: [] }
    expect(surfaceTapped(none, { hit: `ground:${p.ground![0].id}`, on: null })).toBeUndefined()
    expect(surfaceTapped(p, { hit: null, on: null })).toBeUndefined()
  })
})
