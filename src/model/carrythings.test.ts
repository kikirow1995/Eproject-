import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { carriedBy, carryAll, holdWalls, moveWalls, reshapeRoom, takeHold } from './carry'
import { addAsset, addRoom, addWall, newProject, syncSpaces } from './ops'
import { setRoomSize } from './rooms'
import { setStoreyHeight } from './storeys'
import type { Asset, Project } from './types'

/** Two rooms side by side, sharing the wall at x = 4, and furniture by its size, its place and the way that it looks: down, left, up or right on the page. */
function job() {
  const p: Project = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const room = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living')!
  const next = addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(8, 3)), 'kitchen')!
  const LOOKS = { down: 0, left: Math.PI / 2, up: Math.PI, right: -Math.PI / 2 }
  const put = (name: string, [w, d, ht]: [number, number, number], x: number, y: number, looks: keyof typeof LOOKS, more: Partial<Asset> = {}) => addAsset(p, { buildingId: b.id, levelId: l.id, x, y, h: more.h ?? 0, angle: LOOKS[looks] }, name, 'other', { w, d, ht, lib: name.toLowerCase(), plain: true, ...more })
  return { p, b, l, room, next, put }
}
const at = (a: Asset) => [a.x, a.y].map((n) => Math.round(n * 1000) / 1000 + 0)
/** The right-hand wall of the first room, which is the left-hand one of the second, to somewhere else. */
const push = (j: ReturnType<typeof job>, x: number) => {
  const g = takeHold(j.p, j.b, j.l, j.room, [1])
  return (to = x) => reshapeRoom(j.p, j.l, g, [v(0, 0), v(to, 0), v(to, 3), v(0, 3)])
}

describe('what stands against a wall that is moved', () => {
  it('goes with it, on both sides of it, and what stands in the middle or against another stays', () => {
    const j = job()
    const wardrobe = j.put('Wardrobe', [1, 0.6, 2], 3.65, 1.5, 'left')
    const cooker = j.put('Cooker', [0.6, 0.6, 0.9], 4.35, 1, 'right')
    const picture = j.put('Picture', [0.6, 0.03, 0.8], 3.93, 2.5, 'left', { h: 1.4 })
    const table = j.put('Table', [1.2, 0.8, 0.75], 2, 1.5, 'down')
    const bed = j.put('Bed', [1.4, 2, 0.6], 1, 1.05, 'down')
    push(j, 3)()
    expect(at(wardrobe)).toEqual([2.65, 1.5])
    expect(at(cooker)).toEqual([3.35, 1])
    expect(at(picture)).toEqual([2.93, 2.5])
    expect(at(table)).toEqual([2, 1.5])
    expect(at(bed)).toEqual([1, 1.05])
    expect(j.next.poly.map((q) => q.x).sort()).toEqual([3, 3, 8, 8])
  })

  it('takes along what is stood on it, and comes back when the drag does', () => {
    const j = job()
    const sideboard = j.put('Sideboard', [1.5, 0.45, 0.8], 3.7, 1.5, 'left')
    const lamp = j.put('Lamp', [0.3, 0.3, 0.5], 3.75, 1.1, 'left', { h: 0.8 })
    const cat = j.put('Ornament', [0.1, 0.1, 0.1], 3.7, 2, 'left', { h: 0.8 })
    const go = push(j, 5)
    go()
    expect([at(sideboard), at(lamp), at(cat)]).toEqual([
      [4.7, 1.5],
      [4.75, 1.1],
      [4.7, 2],
    ])
    expect([lamp.h, cat.h]).toEqual([0.8, 0.8])
    go(4.001)
    go(4.002)
    expect(at(lamp)).toEqual([3.752, 1.1])
  })

  it('is pushed along a wall that gets too short for it, and else keeps its place on that', () => {
    const j = job()
    const wardrobe = j.put('Wardrobe', [1, 0.6, 2], 3.4, 0.35, 'down')
    const desk = j.put('Desk', [1.2, 0.6, 0.75], 0.9, 0.35, 'down')
    push(j, 3)()
    // half of it, and the thickness of the wall that it comes to
    expect(at(wardrobe)).toEqual([2.42, 0.35])
    expect(at(desk)).toEqual([0.9, 0.35])
  })

  it('turns with a wall that is swung round', () => {
    const j = job()
    const shelf = j.put('Bookcase', [0.8, 0.3, 2], 3.8, 1.5, 'left')
    const vase = j.put('Vase', [0.1, 0.1, 0.3], 3.8, 1.8, 'left', { h: 2 })
    // the top right-hand corner in as far as the wall is long
    const g = takeHold(j.p, j.b, j.l, j.room, [0, 1], 1)
    reshapeRoom(j.p, j.l, g, [v(0, 0), v(1, 0), v(4, 3), v(0, 3)])
    expect(shelf.angle).toBeCloseTo(Math.PI / 4)
    // as far off the wall as before, and the vase as far along on top of it
    const line = (a: Asset) => Math.abs(a.x - a.y - 1) / Math.SQRT2
    expect(line(shelf)).toBeCloseTo(0.2, 2)
    expect(line(vase)).toBeCloseTo(0.2, 2)
    expect(Math.hypot(vase.x - shelf.x, vase.y - shelf.y)).toBeCloseTo(0.3, 2)
  })

  it('counts only what has its back to the wall, and says where its front is', () => {
    const j = job()
    // the end of a sofa, the front of a chair, and a boiler off an old job
    const sofa = j.put('Sofa', [2, 0.9, 0.8], 2.9, 1.5, 'down')
    const chair = j.put('Chair', [0.5, 0.5, 0.9], 3.6, 2.4, 'right')
    const boiler = j.put('Boiler', [0.4, 0.3, 0.7], 3.8, 0.6, 'left', { lib: undefined, plain: undefined, h: 1.2 })
    const newer = j.put('Cylinder', [0.5, 0.5, 1.5], 3.7, 0.6, 'left', { lib: undefined, plain: undefined, front: true })
    push(j, 3.5)()
    expect([at(sofa), at(chair), at(boiler), at(newer)]).toEqual([
      [2.9, 1.5],
      [3.6, 2.4],
      [3.8, 0.6],
      [3.2, 0.6],
    ])
  })

  it('goes with a wall that is drawn by itself, whichever side of it it is on', () => {
    const { p, b, l, put } = job()
    l.rooms = []
    const wall = (ax: number, ay: number, bx: number, by: number) => addWall(p, b.id, l.id, v(ax, ay), v(bx, by), 0.1)!
    wall(0, 0, 8, 0)
    wall(8, 0, 8, 3)
    wall(8, 3, 0, 3)
    wall(0, 3, 0, 0)
    const middle = wall(4, 0, 4, 3)
    syncSpaces(l)
    const [left, right] = [put('Wardrobe', [1, 0.6, 2], 3.65, 1.5, 'left'), put('Desk', [1.2, 0.6, 0.75], 4.35, 1.5, 'right')]
    const screen = put('Screen', [0.6, 0.2, 0.5], 4.2, 1.5, 'right', { h: 0.75 })
    const far = put('Sideboard', [1.5, 0.45, 0.8], 7.7, 1.5, 'left')
    syncSpaces(l, moveWalls(p, l, holdWalls(p, l, [middle.a, middle.b], true), [v(5, 0), v(5, 3)], true))
    expect([at(left), at(right), at(screen), at(far)]).toEqual([
      [4.65, 1.5],
      [5.35, 1.5],
      [5.2, 1.5],
      [7.7, 1.5],
    ])
  })

  it('goes along with the whole room, and with a size that is typed in', () => {
    const j = job()
    j.p.buildings[0].levels[0].rooms = [j.room]
    const [sideboard, lamp] = [j.put('Sideboard', [1.5, 0.45, 0.8], 3.7, 1.5, 'left'), j.put('Lamp', [0.3, 0.3, 0.5], 3.75, 1.1, 'left', { h: 0.8 })]
    const c = carriedBy(j.p, j.b, j.l, j.room)
    carryAll(j.p, j.l, c, v(1, 2))
    expect([at(sideboard), at(lamp)]).toEqual([
      [4.7, 3.5],
      [4.75, 3.1],
    ])
    carryAll(j.p, j.l, c, v(0, 0))
    setRoomSize(j.p, j.b, j.l, j.room, 'x', 5)
    expect(Math.max(...j.room.poly.map((q) => q.x)) - sideboard.x).toBeCloseTo(0.3)
    expect(lamp.x - sideboard.x).toBeCloseTo(0.05)
  })
})

describe('what hangs from a ceiling', () => {
  it('goes up and down with it, and a cupboard on the wall stays', () => {
    const { p, b, l, put } = job()
    const fan = put('Ceiling fan', [1.2, 1.2, 0.4], 2, 1.5, 'down', { h: 2 })
    const cupboard = put('Kitchen wall unit', [0.6, 0.3, 0.7], 2, 0.2, 'down', { h: 1.45 })
    const tall = put('Wardrobe', [1, 0.6, 2.4], 1, 0.35, 'down')
    setStoreyHeight(p, b, l, 3)
    expect([fan.h, cupboard.h, tall.h]).toEqual([2.6, 1.45, 0])
  })
})
