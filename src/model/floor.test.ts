import { describe, expect, it } from 'vitest'
import { polyArea, rectPoly, roomAt, v } from '../geom/geom'
import { floorArea, levelFootprint, regionArea, roomMiddle } from '../geom/regions'
import { addRoom, addWall, newProject, removeWall, syncSpaces } from './ops'
import { setRoomSize } from './rooms'
import type { Room } from './types'

/** A storey with nothing on it, and quick ways to draw on it. */
function storey() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const wall = (x0: number, y0: number, x1: number, y1: number) => addWall(p, b.id, l.id, v(x0, y0), v(x1, y1))!
  const box = (x0: number, y0: number, x1: number, y1: number, name?: string) => {
    const had = new Set(l.rooms.map((r) => r.id))
    const walls = [wall(x0, y0, x1, y0), wall(x1, y0, x1, y1), wall(x1, y1, x0, y1), wall(x0, y1, x0, y0)]
    const r = l.rooms.find((x) => !had.has(x.id))!
    if (name) Object.assign(r, { name, named: true })
    return { r, walls }
  }
  const drag = (x0: number, y0: number, x1: number, y1: number, name: string) => {
    const r = addRoom(p, b.id, l.id, rectPoly(v(x0, y0), v(x1, y1)), 'other', name)!
    syncSpaces(l)
    return r
  }
  const m2 = (n: number) => Math.round(n * 100) / 100
  /** Every space and its floor, and what the whole storey comes to: the two have to agree. */
  const floors = () => {
    const each = Object.fromEntries(l.rooms.filter((r) => r.source !== 'zone').map((r) => [r.name, m2(floorArea(l, r))]))
    expect(m2(Object.values(each).reduce((a, n) => a + n, 0))).toBe(m2(regionArea(levelFootprint(l))))
    return each
  }
  return { p, b, l, wall, box, drag, floors, zones: () => l.rooms.filter((r) => r.source === 'zone').map((r: Room) => `${r.name} ${m2(Math.abs(polyArea(r.poly)))}`) }
}

describe('a room of drawn walls made smaller', () => {
  it('is still the same room, however small, named or not', () => {
    for (const name of ['Kitchen', undefined])
      for (const n of [0.5, 1, 1.2, 1.9, 3, 9]) {
        const { p, b, l, box } = storey()
        const { r } = box(0, 0, 4, 3, name)
        expect(setRoomSize(p, b, l, r, 'x', n)).toBe(true)
        expect(l.rooms.map((x) => [x.id, Math.round(Math.abs(polyArea(x.poly)) * 100) / 100])).toEqual([[r.id, Math.round(n * 300) / 100]])
      }
  })

  it('leaves the room next door with its own name', () => {
    for (const to of [0.5, 1, 2.9, 3.1, 5, 5.5]) {
      const { p, b, l, box, wall, floors } = storey()
      const { r } = box(0, 0, 6, 4, 'Left')
      wall(3, 0, 3, 4)
      const right = l.rooms.find((x) => x.id !== r.id)!
      Object.assign(right, { name: 'Right', named: true })
      const left = r.poly.some((q) => q.x === 0) ? r : right
      Object.assign(left, { name: 'Left' })
      Object.assign(left === r ? right : r, { name: 'Right' })
      expect(setRoomSize(p, b, l, left, 'x', to)).toBe(true)
      expect(floors()).toEqual({ Left: to * 4, Right: (6 - to) * 4 })
    }
  })
})

describe('floor is counted once', () => {
  it('with a room dragged out in the corner of another, and a wall drawn somewhere else', () => {
    const { l, drag, wall, floors } = storey()
    drag(0, 0, 5, 4, 'Kitchen')
    drag(4, 0, 5, 3, 'WC')
    expect(floors()).toEqual({ Kitchen: 17, WC: 3 })
    wall(20, 0, 22, 0)
    expect(floors()).toEqual({ Kitchen: 17, WC: 3 })
    // neither has been cut by a wall, so both can still be pulled about by their own corners
    expect(l.rooms.map((r) => r.source)).toEqual([undefined, undefined])
    // a wall across the kitchen divides what is left of it
    wall(2, 0, 2, 4)
    expect(floors()).toEqual({ Kitchen: 9, WC: 3, 'Space 1': 8 })
  })

  it('with a hall dragged out from one side of a room to the other: what is cut off by it is a space of its own', () => {
    const { l, drag, floors } = storey()
    const kitchen = drag(0, 0, 6, 4, 'Kitchen')
    drag(2, 0, 3, 4, 'Hall')
    expect(floors()).toEqual({ Kitchen: 12, Hall: 4, 'Space 1': 8 })
    // it was drawn as a room and still is one, to be pulled about by its corners
    expect(l.rooms.find((r) => r.id === kitchen.id)!.source).toBeUndefined()
  })

  it('with two rooms lapping over each other, unless that is only a slip', () => {
    const one = storey()
    one.drag(0, 0, 5, 4, 'Lounge')
    one.drag(3, 3, 7, 7, 'Study')
    expect(one.floors()).toEqual({ Lounge: 18, Study: 14, 'Space 1': 2 })
    const two = storey()
    two.drag(0, 0, 5, 4, 'Lounge')
    two.drag(4.8, 0, 8, 4, 'Study')
    expect(two.floors()).toEqual({ Lounge: 19.2, Study: 12.8 })
  })

  it('with a room built right inside another, and one inside that', () => {
    const { l, drag, floors } = storey()
    const names = ['Barn', 'Office', 'Store']
    names.forEach((n, i) => drag(i * 2, i * 2, 14 - i * 2, 10 - i * 2, n))
    expect(floors()).toEqual({ Barn: 140 - 60, Office: 60 - 12, Store: 12 })
    // each is where it says it is, and not in the one inside it
    for (const r of l.rooms) expect(roomAt(l, roomMiddle(l, r))?.name).toBe(r.name)
  })

  it('with a room dragged out in the corner of one made of walls, over the middle of it', () => {
    const { l, drag, box, floors } = storey()
    const { r } = box(0, 0, 8, 6, 'Workshop')
    drag(0, 0, 5, 4, 'Office')
    expect(floors()).toEqual({ Workshop: 28, Office: 20 })
    expect(l.rooms.find((x) => x.name === 'Workshop')!.id).toBe(r.id)
  })

  it('with a small office walled off in the corner of a big store, or built in the middle of it', () => {
    const one = storey()
    one.drag(0, 0, 50, 30, 'Store')
    one.wall(8, 0, 8, 7)
    one.wall(8, 7, 0, 7)
    expect(one.floors()).toEqual({ Store: 1444, 'Space 1': 56 })
    for (const how of ['drag', 'box'] as const) {
      const two = storey()
      two[how](0, 0, 50, 30, 'Store')
      two.box(20, 10, 30, 20)
      expect(two.floors()).toEqual({ Store: 1400, 'Space 1': 100 })
    }
  })

  it('with two rooms knocked into one: the smaller is a named part of it, until it is walled off again', () => {
    const { p, l, box, wall, floors, zones } = storey()
    const { r } = box(0, 0, 9, 4, 'Kitchen')
    const across = wall(6, 0, 6, 4)
    const other = l.rooms.find((x) => x.id !== r.id)!
    Object.assign(other, { name: 'Dining', named: true })
    const size = floors()
    const [big, small] = size.Kitchen > size.Dining ? ['Kitchen', 'Dining'] : ['Dining', 'Kitchen']
    removeWall(p, across.id)
    expect(floors()).toEqual({ [big]: 36 })
    expect(zones()).toEqual([`${small} 12`])
    wall(6, 0, 6, 4)
    expect(floors()).toEqual(size)
    expect(zones()).toEqual([])
    expect(l.rooms.map((x) => x.id).sort()).toEqual([r.id, other.id].sort())
    // walls going round something else altogether do not bring it back
    removeWall(p, l.walls.at(-1)!.id)
    wall(1, 0, 1, 4)
    expect(Object.keys(floors())).toHaveLength(2)
    expect(zones()).toHaveLength(1)
  })

  it('keeps a name that was given over one that was not, whichever is bigger', () => {
    const { p, l, box, wall, floors, zones } = storey()
    box(0, 0, 9, 4)
    const across = wall(8, 0, 8, 4)
    const small = l.rooms.reduce((m, x) => (floorArea(l, x) < floorArea(l, m) ? x : m))
    Object.assign(small, { name: 'Pantry', named: true })
    expect(floors().Pantry).toBe(4)
    removeWall(p, across.id)
    expect([floors(), zones()]).toEqual([{ Pantry: 36 }, []])
  })
})

describe('a named space whose wall has been taken away', () => {
  it('stays where it was, and does not jump into a cupboard built there', () => {
    const { p, l, box, wall, zones } = storey()
    const { r, walls } = box(0, 0, 4, 3, 'Kitchen')
    removeWall(p, walls[2].id)
    expect(l.rooms.map((x) => [x.name, x.unwalled, Math.abs(polyArea(x.poly))])).toEqual([['Kitchen', true, 12]])
    wall(1, 0, 1, 1)
    wall(1, 1, 0, 1)
    expect(l.rooms.find((x) => x.id === r.id)).toMatchObject({ name: 'Kitchen', source: 'walls' })
    expect(l.rooms).toHaveLength(2)
    expect(zones()).toEqual([])
    // and follows its walls again once it has them
    wall(4, 3, 0, 3)
    expect(l.rooms.find((x) => x.id === r.id)!.unwalled).toBeUndefined()
    expect(Math.abs(polyArea(l.rooms.find((x) => x.id === r.id)!.poly))).toBe(11)
  })
})
