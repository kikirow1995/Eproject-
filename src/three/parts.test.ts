import { describe, expect, it } from 'vitest'
import { levelWalls, toSite, v } from '../geom/geom'
import { defaultRoof, roofForm, setRoofEach } from '../geom/roof'
import { addAttic, addRoofWindow } from '../model/attic'
import { asStyle } from '../model/openstyles'
import { addLevel, addOpening, addRoom, addStair, addWall, newProject, syncSpaces } from '../model/ops'
import type { Building, Vec2 } from '../model/types'
import type { Ray } from './grip'
import { leavesOf } from './inside'
import { doorwayOn, partOn, roofOn, roofWindowOn, wallAlong, wallOn } from './parts'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
type P3 = [x: number, up: number, y: number]
/** A line from one place to another, each given on the plan of the building with its height. */
const from = (b: Building, a: P3, c: P3): Ray => {
  const [p, q] = [toSite(b, v(a[0], a[2])), toSite(b, v(c[0], c[2]))]
  const L = Math.hypot(q.x - p.x, c[1] - a[1], q.y - p.y)
  return { from: { x: p.x, y: a[1], z: p.y }, way: { x: (q.x - p.x) / L, y: (c[1] - a[1]) / L, z: (q.y - p.y) / L } }
}
const all = () => true

/** A house of one storey, 8 × 6 m, with a front door, a window beside it and an archway between its two rooms. */
function house() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, box(0, 0, 4, 6), 'living', 'Living room')
  addRoom(p, b.id, g.id, box(4, 0, 8, 6), 'kitchen', 'Kitchen')
  addOpening(p, b.id, g.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.9, height: 2, sill: 0 })
  addOpening(p, b.id, g.id, { kind: 'window', x: 6, y: 0, angle: 0, width: 1.2, height: 1.1, sill: 0.9 })
  addOpening(p, b.id, g.id, { kind: 'gap', x: 4, y: 3, angle: Math.PI / 2, width: 1.4, height: 2.1, sill: 0 })
  const [door, window, gap] = g.openings
  return { p, b, g, door, window, gap }
}

describe('what of a building a tap is meant for', () => {
  for (const [how, turn] of [['', 0], [', on a building that has been turned and moved', 37]] as const)
    it(`is a window anywhere in it, but a door only by its leaf and what goes round it${how}`, () => {
      const { b, g, door, window, gap } = house()
      Object.assign(b, { rotation: turn, origin: turn ? v(30, -12) : v(0, 0) })
      const at = (a: P3, c: P3) => partOn(b, from(b, a, c), all)?.hit
      expect(at([6, 1.4, -5], [6, 1.4, 0])).toBe(`opening:${window.id}`)
      expect(at([5.5, 5, -6], [5.5, 1, 0])).toBe(`opening:${window.id}`)
      // over it, and to the side of it, there is only the wall
      expect(at([6, 2.2, -5], [6, 2.2, 0])).toBeUndefined()
      expect(at([7, 1.4, -5], [7, 1.4, 0])).toBeUndefined()
      // through the doorway is seen the floor of the room
      expect(at([2, 1.6, -3], [2, 0, 2.2])).toBeUndefined()
      expect(at([1.52, 1, -3], [1.52, 1, 0])).toBe(`opening:${door.id}`)
      expect(at([2, 2.05, -3], [2, 2.05, 0])).toBe(`opening:${door.id}`)
      const [leaf] = leavesOf(door, 0.3, levelWalls(g))
      const mid: P3 = [leaf.hinge.x + leaf.dir.x * 0.4, 1, leaf.hinge.y + leaf.dir.y * 0.4]
      expect(at([mid[0] + leaf.dir.y * 2, 1.2, mid[2] - leaf.dir.x * 2], mid)).toBe(`opening:${door.id}`)
      expect(at([1, 1, 2.3], [4, 1, 2.3])).toBe(`opening:${gap.id}`)
      expect(at([1, 1, 3], [4, 1, 3])).toBeUndefined()
    })
  it('is a door anywhere in it while that is shut, and what there is of it once it is open', () => {
    const { b, g, door } = house()
    const at = (o: object, a: P3, c: P3) => {
      Object.assign(door, { x: 2, width: 0.9, height: 2, style: undefined, panels: undefined, open: undefined, hinge: undefined }, o)
      return partOn({ ...b, levels: [{ ...g, openings: g.openings.map((x) => ({ ...x })) }] }, from(b, a, c), all)?.hit
    }
    const mine = `opening:${door.id}`
    const middle = [[2, 1, -3], [2, 1, 0]] as [P3, P3]
    expect(at({ open: 0 }, ...middle)).toBe(mine)
    expect(at({ open: 1 }, ...middle)).toBeUndefined()
    const roller = { ...asStyle('roller'), width: 2.4 }
    expect(at(roller, ...middle)).toBe(mine)
    expect(at({ ...roller, open: 1 }, ...middle)).toBeUndefined()
    // rolled up, it is over the way in; and what has folded or slid away stands at the side that it is hung on
    expect(at({ ...roller, open: 1 }, [2, 2, -3], [2, 2, 0])).toBe(mine)
    for (const style of ['bifold', 'sliding'] as const) {
      const o = { ...asStyle(style), width: 2.4, open: 1 }
      expect(at(o, [1, 1, -3], [1, 1, 0]), style).toBe(mine)
      expect(at(o, [2.6, 1, -3], [2.6, 1, 0]), style).toBeUndefined()
      expect(at({ ...o, hinge: 'other' }, [1.4, 1, -3], [1.4, 1, 0]), style).toBeUndefined()
    }
    // the upper half of a stable door is opened first, and there is no getting in by that alone
    const stable = { ...asStyle('stable'), width: 0.9, open: 0.5 }
    expect(at(stable, [2, 1.6, -3], [2, 1.6, 0])).toBeUndefined()
    expect(at(stable, [2, 0.6, -3], [2, 0.6, 0])).toBe(mine)
  })
  it('is the doorway itself for whoever has a door in hand, open or shut, and never a window', () => {
    const { b, door, gap } = house()
    Object.assign(b, { rotation: 37, origin: v(30, -12) })
    const at = (a: P3, c: P3, shown = all) => doorwayOn(b, from(b, a, c), shown)?.hit
    expect(at([2, 1.6, -3], [2, 0, 2.2])).toBe(`opening:${door.id}`)
    expect(at([1, 1, 3], [4, 1, 3])).toBe(`opening:${gap.id}`)
    // the nearest of two in a row; and none where it goes by on one side or over the top
    expect(at([1.2, 1.2, -0.5], [4.4, 1.2, 3.4])).toBe(`opening:${door.id}`)
    expect(at([2.4, 1.2, 0.95], [4.4, 1.2, 3.4])).toBe(`opening:${gap.id}`)
    expect(at([6, 1.4, -5], [6, 1.4, 0])).toBeUndefined()
    expect(at([2, 2.3, -3], [2, 2.3, 0])).toBeUndefined()
    expect(at([2, 1.6, -3], [2, 0, 2.2], () => false)).toBeUndefined()
  })
  it('is nothing on a storey that is not on show, and on one upstairs is as far up as that', () => {
    const { p, b } = house()
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, box(0, 0, 8, 6), 'bedroom', 'Bedroom')
    addOpening(p, b.id, up.id, { kind: 'window', x: 6, y: 0, angle: 0, width: 1.2, height: 1.1, sill: 0.9 })
    const y = up.elevation + 1.4
    const r = from(b, [6, y, -5], [6, y, 0])
    expect(partOn(b, r, all)?.hit).toBe(`opening:${up.openings[0].id}`)
    expect(partOn(b, r, (id) => id !== up.id)).toBeUndefined()
  })
  it('is the stairs, by the rail round the opening upstairs', () => {
    const { p, b, g } = house()
    addLevel(p, b.id)
    const up = b.levels[1]
    addRoom(p, b.id, up.id, box(0, 0, 8, 6), 'bedroom', 'Landing')
    const st = addStair(p, b.id, g.id, { x: 6, y: 1.5, angle: Math.PI / 2, width: 0.9, going: 0.22, turns: [] })!
    const hits = [5.4, 6.6].map((x) => partOn(b, from(b, [x < 6 ? 4.4 : 7.6, up.elevation + 0.6, 3], [6, up.elevation + 0.6, 3]), all)?.hit)
    expect(hits).toContain(`stair:${st.id}`)
  })
})

describe('which roof has been tapped', () => {
  /** A house of two storeys with an extension at the back of one, and a roof on each. */
  function two() {
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, box(0, 0, 8, 6), 'living', 'Living room')
    addRoom(p, b.id, g.id, box(2, 6, 6, 9), 'kitchen', 'Kitchen')
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, box(0, 0, 8, 6), 'bedroom', 'Bedroom')
    b.roof = defaultRoof('gable')
    return { p, b, up }
  }
  it('is told by where it was tapped, and how high', () => {
    const { b } = two()
    const form = roofForm(b)!
    expect(form.parts).toHaveLength(2)
    form.parts.forEach((part, i) => {
      const at = v(part.at.x + 0.7, part.at.y + 0.7)
      // half-way up it, on one of its slopes
      const y = [...Array(80)].map((_, k) => part.base + k * 0.05).find((h) => roofOn(b, at, h))
      expect(y).toBeDefined()
      expect(roofOn(b, at, y!)).toBe(`roof:${b.id}:${i}`)
    })
    expect(roofOn(b, v(4, 3), 1)).toBeUndefined()
    delete b.roof
    expect(roofOn({ ...b }, v(4, 3), 6)).toBeUndefined()
  })
  it('tells the roofs apart on one storey', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, [v(0, 0), v(12, 0), v(12, 5), v(5, 5), v(5, 11), v(0, 11)], 'living', 'L-shaped room')
    b.roof = defaultRoof('flat')
    setRoofEach(b, g.id, true)
    const parts = roofForm(b)!.parts
    expect(parts).toHaveLength(2)
    parts.forEach((x, i) => expect(roofOn(b, x.at, x.top)).toBe(`roof:${b.id}:${i}`))
  })
  it('is a window in the slope by looking through it, from outside and from under it', () => {
    const { p, b, up } = two()
    const attic = addAttic(b) ?? b.levels.find((l) => l.attic)!
    expect(attic).toBeDefined()
    const w = addRoofWindow(b, attic, 'window', v(3, 1.8))!
    expect(w).toBeTruthy()
    const hole = roofForm({ ...b })!.holes[0]
    const y = hole.plane.at(hole.at)
    const now = { ...b }
    expect(roofWindowOn(now, from(b, [hole.at.x, y + 4, hole.at.y - 4], [hole.at.x, y, hole.at.y]))?.hit).toBe(`roofwin:${w.id}`)
    expect(roofWindowOn(now, from(b, [hole.at.x, attic.elevation + 0.2, hole.at.y + 0.5], [hole.at.x, y, hole.at.y]))?.hit).toBe(`roofwin:${w.id}`)
    expect(roofWindowOn(now, from(b, [hole.at.x + 2, y + 4, hole.at.y - 4], [hole.at.x + 2, y, hole.at.y]))).toBeUndefined()
    expect(up.id).not.toBe(attic.id)
    expect(p.buildings).toHaveLength(1)
  })
})

describe('what is picked by tapping a wall', () => {
  it('is the wall where it was drawn as one, and otherwise the room it goes round', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, box(0, 0, 4, 4), 'living', 'Living room')
    addRoom(p, b.id, g.id, box(4, 0, 8, 4), 'kitchen', 'Kitchen')
    const wall = addWall(p, b.id, g.id, v(0, 6), v(8, 6))!
    syncSpaces(g)
    const [left, right] = g.rooms
    expect(wallOn(g, v(3, 5.9), v(0, -1))).toBe(`wall:${wall.id}`)
    expect(wallOn(g, v(3, 6.1), v(0, 1))).toBe(`wall:${wall.id}`)
    // from outside, the room behind it; of the wall between two rooms, the one it is looked at from
    expect(wallOn(g, v(2, -0.2), v(0, -1))).toBe(`room:${left.id}`)
    expect(wallOn(g, v(3.9, 2), v(-1, 0))).toBe(`room:${left.id}`)
    expect(wallOn(g, v(4.1, 2), v(1, 0))).toBe(`room:${right.id}`)
    expect(wallOn(g, v(2, 2), v(1, 0))).toBeUndefined()
  })
})

describe('where along a wall something is slid to', () => {
  const rounded = (h: ReturnType<typeof wallAlong>) => h && [Number(h.x.toFixed(2)), Number(h.y.toFixed(2)), Number(h.up.toFixed(2)), Math.round(h.out!.x) + 0, Math.round(h.out!.y) + 0]
  for (const [how, turn] of [['', 0], [', on a building that has been turned and moved', 37]] as const)
    it(`is on the face that is looked at, as high as it is pointed at${how}`, () => {
      const { b, g } = house()
      Object.assign(b, { rotation: turn, origin: turn ? v(30, -12) : v(0, 0) })
      const at = (a: P3, c: P3, own?: Vec2) => rounded(wallAlong(b, g, from(b, a, c), own))
      const half = levelWalls(g).find((w) => w.a.y === 0 && w.b.y === 0)!.thickness / 2
      // the front wall, from out in front of it and from inside the room, through the doorway as anywhere else
      expect(at([1, 1.2, -5], [1, 1.2, 0])).toEqual([1, Number((-half).toFixed(2)), 1.2, 0, -1])
      expect(at([1, 1.2, 3], [1, 1.2, 0])).toEqual([1, Number(half.toFixed(2)), 1.2, 0, 1])
      expect(at([2, 1, 3], [2, 1, 0])?.[0]).toBe(2)
      // the nearest of them, where there is one behind another
      expect(at([1, 1, 3], [9, 1, 3])?.[3]).toBe(-1)
      expect(at([1, 1, 3], [9, 1, 3])![0]).toBeLessThan(4)
      // up over the top of it there is no wall
      expect(at([1, 5, -5], [1, 5, 0])).toBeUndefined()
    })
  it('goes on along the wall that it is on past the end and over the top of that, and whatever is in front of it', () => {
    const { p, b, g } = house()
    addWall(p, b.id, g.id, v(5, 2), v(5, 4))
    // the back wall of the kitchen, seen past the short wall that stands in the room
    const own = v(6, 6)
    const past = wallAlong(b, g, from(b, [4.5, 1.2, 1], [5.6, 1.2, 5.9]), own)!
    expect(past.y).toBeGreaterThan(5.7)
    // held a little too high or too far along, it stays at the top and at the end
    const high = wallAlong(b, g, from(b, [6, 1.2, 1], [6, g.height + 0.2, 5.9]), own)!
    expect(high.up).toBeCloseTo(g.height)
    expect(high.y).toBeGreaterThan(5.7)
  })
})
