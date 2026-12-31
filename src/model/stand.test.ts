import { describe, expect, it } from 'vitest'
import { levelWalls, pointInPoly, rectPoly, v } from '../geom/geom'
import { setAssetType } from './assettype'
import { frame, roomSides } from './faces'
import { loadShelf, shelfNow, type ModelSpec } from './library'
import { addAsset, addRoom, addWall, newProject } from './ops'
import { addAssetOfType } from './site'
import { backing, besideDoors, byWall, footprint, hangs, keptOff, letDown, looksAlong, onThing, resized, restsAt, standBy, stoodOn, takeAlong, under, wallBy } from './stand'
import { setStoreyHeight } from './storeys'
import type { Vec2 } from './types'

/** Two rooms side by side, 5 by 4 and 3 by 4: a partition between them at x = 5, and outside walls round the two. */
function flat() {
  const p = newProject('t')
  const b = p.buildings[0]
  const l = b.levels[0]
  const left = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Left')!
  const right = addRoom(p, b.id, l.id, rectPoly(v(5, 0), v(8, 4)), 'office', 'Right')!
  return { p, b, l, left, right }
}
/** How far the nearest part of something is from the middle line of a wall, and whether all of it is in a room. */
const clear = (at: { x: number; y: number; angle: number }, w: number, d: number, poly: Vec2[]) => footprint({ ...at, w, d }).every((q) => pointInPoly(q, poly))

describe('standing something against a wall', () => {
  it('puts its back against the face of the wall, and not the middle of it, whichever wall it is', () => {
    const { l, left } = flat()
    for (const side of roomSides(left)) {
      const f = frame(side)
      const wall = backing(l, side, f.L / 2, 1.2)!
      const at = standBy(wall, f.L / 2, 0.6)
      const back = footprint({ ...at, w: 1.2, d: 0.6 }).slice(0, 2)
      // both corners of its back are half the wall out from where it is drawn: 110 mm for an outside wall and 50 for a partition
      const out = side.a.x === 5 && side.b.x === 5 ? 0.05 : 0.11
      for (const q of back) expect((q.x - f.a.x) * f.n.x + (q.y - f.a.y) * f.n.y).toBeCloseTo(out, 3)
      expect(clear(at, 1.2, 0.6, left.poly)).toBe(true)
    }
  })

  it('has it look into the room from every side of it', () => {
    const { l, left } = flat()
    for (const side of roomSides(left)) {
      const f = frame(side)
      const at = standBy(backing(l, side, 2, 1)!, 2, 0.5)
      expect(looksAlong(at).x).toBeCloseTo(f.n.x, 6)
      expect(looksAlong(at).y).toBeCloseTo(f.n.y, 6)
    }
  })

  it('goes by how far along it is said to be, from the left as somebody in the room sees it', () => {
    const { l, left } = flat()
    const top = roomSides(left).find((s) => s.a.y === 0 && s.b.y === 0)!
    expect(standBy(backing(l, top, 1)!, 1, 0.4)).toEqual({ x: 1, y: 0.31, angle: 0 })
    const foot = roomSides(left).find((s) => s.a.y === 4 && s.b.y === 4)!
    const at = standBy(backing(l, foot, 1)!, 1, 0.4)
    expect([at.x, at.y]).toEqual([4, 3.69])
    expect(Math.abs(at.angle)).toBeCloseTo(Math.PI, 6)
  })

  it('does so against a wall at a slant', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const l = b.levels[0]
    const r = addRoom(p, b.id, l.id, [v(0, 0), v(4, 0), v(6, 2), v(6, 5), v(0, 5)], 'living', 'Bay')!
    const side = roomSides(r).find((s) => s.a.x !== s.b.x && s.a.y !== s.b.y)!
    const f = frame(side)
    const at = standBy(backing(l, side, f.L / 2, 0.8)!, f.L / 2, 0.4)
    for (const q of footprint({ ...at, w: 0.8, d: 0.4 }).slice(0, 2)) expect((q.x - f.a.x) * f.n.x + (q.y - f.a.y) * f.n.y).toBeCloseTo(0.11, 2)
    expect(clear(at, 0.8, 0.4, r.poly)).toBe(true)
  })

  it('is clear of the thicker part of a wall that is thicker behind only some of it', () => {
    const { l, left } = flat()
    const top = { a: v(0, 0), b: v(8, 0) }
    addWallTo(l, v(3, 0), v(5, 0), 0.3)
    expect(backing(l, top, 1, 1)!.thickness).toBeCloseTo(0.22)
    expect(backing(l, top, 2.7, 1)!.thickness).toBeCloseTo(0.3)
    expect(backing(l, top, 4)!.thickness).toBeCloseTo(0.3)
    expect(left.poly).toHaveLength(4)
  })

  it('finds no wall where there is none', () => {
    const { l } = flat()
    expect(backing(l, { a: v(1, 2), b: v(4, 2) }, 1)).toBeUndefined()
    expect(wallBy(l, v(2.5, 2))).toBeUndefined()
  })
})
function addWallTo(l: ReturnType<typeof flat>['l'], a: Vec2, b: Vec2, thickness: number) {
  l.walls = [...(l.walls ?? []), { id: 'w', a, b, thickness }]
}

describe('the wall beside a place', () => {
  it('is the nearest one, seen from the side that the place is on', () => {
    const { l } = flat()
    const at = wallBy(l, v(1.5, 0.3))!
    expect(at.wall).toEqual({ a: v(0, 0), b: v(5, 0), thickness: 0.22 })
    expect(at.s).toBeCloseTo(1.5)
    expect(at.gap).toBeCloseTo(0.19)
    // either side of the partition
    expect(standBy(wallBy(l, v(4.8, 2))!.wall, 2, 0.4)).toMatchObject({ x: 4.75, y: 2 })
    expect(standBy(wallBy(l, v(5.2, 2))!.wall, 2, 0.4)).toMatchObject({ x: 5.25, y: 2 })
  })

  it('counts from the face of the wall, and not beyond as far as it is told', () => {
    const { l } = flat()
    expect(wallBy(l, v(2, 0.45))).toBeDefined()
    expect(wallBy(l, v(2, 0.5))).toBeUndefined()
    expect(wallBy(l, v(2, 0.9), 0.8)).toBeDefined()
  })

  it('is the inside of an outside wall when the place is in the thickness of that wall, and the outside from beyond it', () => {
    const { l } = flat()
    expect(standBy(wallBy(l, v(2, -0.05))!.wall, 2, 0.4).y).toBeCloseTo(0.31)
    const beyond = wallBy(l, v(2, -0.3))!
    expect(standBy(beyond.wall, beyond.s, 0.4)).toMatchObject({ x: 2, y: -0.31 })
  })

  it('is the one that looks the way it is told to, in a corner', () => {
    const { l } = flat()
    const at = v(0.2, 0.25)
    expect(wallBy(l, at, 0.35, { out: v(0, 1) })!.wall.a).toEqual(v(0, 0))
    expect(wallBy(l, at, 0.35, { out: v(1, 0) })!.wall.b).toEqual(v(0, 0))
  })

  it('may be one that closes nothing in', () => {
    const { p, b, l } = flat()
    addWall(p, b.id, l.id, v(10, 1), v(10, 4))
    const at = wallBy(l, v(10.2, 2))!
    const to = standBy(at.wall, at.s, 0.3)
    expect(to.x).toBeCloseTo(10 + levelWalls(l).find((w) => w.a.x === 10)!.thickness / 2 + 0.15)
    expect(looksAlong(to).x).toBeCloseTo(1)
  })
})

describe('something put down at a place', () => {
  it('goes against the wall beside it, and otherwise stays where it was put, the way round that it was', () => {
    const { l } = flat()
    expect(restsAt(l, v(2, 0.4), { w: 1, d: 0.5 })).toMatchObject({ x: 2, y: 0.36, angle: 0 })
    expect(restsAt(l, v(2.52, 2.03), { w: 1, d: 0.5 }, { angle: 1 })).toEqual({ x: 2.5, y: 2.05, angle: 1 })
  })

  it('is by the wall when it is deep and its back would be', () => {
    const { l } = flat()
    expect(restsAt(l, v(2, 0.7), { w: 1, d: 0.3 }).wall).toBeUndefined()
    expect(restsAt(l, v(2, 0.7), { w: 1.5, d: 2 }).y).toBeCloseTo(1.11)
  })

  it('keeps out of the walls at the ends of that wall', () => {
    const { l, left } = flat()
    const at = restsAt(l, v(0.2, 0.3), { w: 1, d: 0.5 }, { out: v(0, 1) })
    expect(at.x).toBeCloseTo(0.61)
    // up against the partition, which is thinner
    expect(restsAt(l, v(4.9, 0.3), { w: 1, d: 0.5 }, { out: v(0, 1) }).x).toBeCloseTo(4.45)
    expect(clear(at, 1, 0.5, left.poly)).toBe(true)
  })

  it('is in the middle of a wall that is too short for it', () => {
    const { l } = flat()
    const wall = { a: v(5, 0), b: v(8, 0), thickness: 0.22 }
    expect(keptOff(l, wall, 0.2, 4)).toBeCloseTo((0.05 + 3 - 0.11) / 2)
  })
})

describe('something put down at a door', () => {
  const door = (l: { openings: unknown[] }, x: number, kind: 'door' | 'gap' | 'window' = 'door', y = 0) => l.openings.push({ id: `o${x}`, kind, x, y, angle: 0, width: 0.8, height: 2, sill: kind === 'window' ? 0.9 : 0 })

  it('goes beside it, on whichever side is the nearer', () => {
    const { l } = flat()
    door(l, 2.5)
    const size = { w: 0.5, d: 0.2 }
    expect(restsAt(l, v(2.4, 0.2), size)).toMatchObject({ x: 1.8, y: 0.21, angle: 0 })
    expect(restsAt(l, v(2.6, 0.2), size).x).toBeCloseTo(3.2)
    // and stays where it was put when it is not in the way of anybody
    expect(restsAt(l, v(1.7, 0.2), size).x).toBeCloseTo(1.7)
  })

  it('goes over it when that is how high it is, and in front of a window wherever it was put', () => {
    const { l } = flat()
    door(l, 2.5)
    door(l, 4, 'window')
    expect(restsAt(l, v(2.5, 0.2), { w: 0.4, d: 0.1 }, { h: 2.05 }).x).toBeCloseTo(2.5)
    expect(restsAt(l, v(2.5, 0.2), { w: 0.4, d: 0.1 }, { h: 1.7 }).x).not.toBeCloseTo(2.5)
    expect(restsAt(l, v(4, 0.2), { w: 0.4, d: 0.1 }).x).toBeCloseTo(4)
  })

  it('is not put in the next doorway for that, nor in the corner of the room', () => {
    const { l } = flat()
    door(l, 0.6)
    door(l, 1.7, 'gap')
    // half a metre does not go between the corner and the first, nor between the two
    expect(besideDoors(l, { a: v(0, 0), b: v(5, 0), thickness: 0.22 }, 0.6, { w: 0.5, d: 0.2 })).toBeCloseTo(1.7 + 0.4 + 0.05 + 0.25)
    // nor does a door in the wall across the room have anything to do with it
    door(l, 3, 'door', 4)
    expect(restsAt(l, v(3, 0.2), { w: 0.5, d: 0.2 }).x).toBeCloseTo(3)
  })

  it('goes round the corner when there is no room beside it, and not before the door from there', () => {
    const { l, right } = flat()
    door(l, 6.5)
    const at = restsAt(l, v(6.5, 0.2), { w: 1.2, d: 0.4 })
    expect(at.x).toBeCloseTo(8 - 0.11 - 0.2)
    expect(at.y).toBeCloseTo(0.11 + 0.6)
    expect(clear(at, 1.2, 0.4, right.poly)).toBe(true)
    // what is as deep as that would be half in the doorway there, and is further down the wall
    const deep = restsAt(l, v(6.5, 0.2), { w: 1.2, d: 1.2 })
    expect(deep.y - 0.6).toBeGreaterThan(0.5)
    expect(clear(deep, 1.2, 1.2, right.poly)).toBe(true)
  })

  it('is left where it was wanted when there is no room for it anywhere', () => {
    const { l } = flat()
    door(l, 2.5)
    const size = { w: 4.7, d: 3.6 }
    expect(besideDoors(l, { a: v(0, 0), b: v(5, 0), thickness: 0.22 }, 2.4, size)).toBeUndefined()
    expect(restsAt(l, v(2.4, 0.2), size)).toMatchObject({ x: 2.46, angle: 0 })
  })
})

describe('something that is made another size', () => {
  it('keeps its back against its wall', () => {
    const { p, b, l } = flat()
    const at = { buildingId: b.id, levelId: l.id, h: 0 }
    const by = addAsset(p, { ...at, ...restsAt(l, v(3, 3.8), { w: 1, d: 0.4 }) }, 'Cabinet', 'other', { w: 1, d: 0.4, ht: 1, front: true })
    expect(by.y).toBeCloseTo(4 - 0.11 - 0.2)
    expect(resized(l, by, { w: 1, d: 0.8 })).toEqual({ x: 3, y: 3.49 })
    // and not further along than the corner of the room lets it
    expect(resized(l, { ...by, x: 4.45 }, { w: 2, d: 0.4 }).x).toBeCloseTo(3.95)
    const out = addAsset(p, { ...at, x: 2.5, y: 2, angle: 0 }, 'Table', 'other', { w: 1, d: 0.4, ht: 1, front: true })
    expect(resized(l, out, { w: 1, d: 0.8 })).toEqual({ x: 2.5, y: 2 })
  })

  it('is as big as what it is said to be now, unless its size was somebody’s own', () => {
    const { p, b, l } = flat()
    const a = addAssetOfType(p, { buildingId: b.id, levelId: l.id, h: 0, ...restsAt(l, v(2, 0.3), { w: 0.45, d: 0.12 }) }, 'fire-panel', { front: true })
    setAssetType(p, a, 'heat-pump')
    expect([a.w, a.d, a.ht, a.x, a.y]).toEqual([1, 0.4, 0.9, 2, 0.31])
    a.w = 1.3
    setAssetType(p, a, 'boiler')
    expect([a.kind, a.w, a.d]).toEqual(['boiler', 1.3, 0.4])
  })
})

describe('what is stood on something', () => {
  const at = { buildingId: 'b', levelId: 'l' }
  it('goes along with it and round with it', () => {
    const { p } = flat()
    const was = { ...at, x: 2, y: 2, w: 1.6, d: 0.8, h: 0, angle: 0 }
    const lamp = addAsset(p, { ...at, x: 2.6, y: 2.1, h: 0.75, angle: 0 }, 'Lamp', 'other', { w: 0.2, d: 0.2, ht: 0.4 })
    takeAlong(p, was, { ...was, x: 5, y: 1, h: 0.1, angle: Math.PI / 2, levelId: 'up' }, [lamp])
    // its width runs down the page now, and its front is to the left
    expect([lamp.x, lamp.y, lamp.h, lamp.levelId]).toEqual([4.9, 1.6, 0.85, 'up'])
    expect(lamp.angle).toBeCloseTo(Math.PI / 2)
  })
  it('comes down when that is taken away, and what is on it as well', () => {
    const { p } = flat()
    const table = addAsset(p, { ...at, x: 2, y: 2, h: 0, angle: 0 }, 'Table', 'other', { w: 1, d: 1, ht: 0.75 })
    const on = [0.75, 0.75, 1.15].map((h) => addAsset(p, { ...at, x: 2, y: 2, h, angle: 0 }, 'x', 'other'))
    letDown(p, table, on)
    expect(on.map((x) => x.h)).toEqual([0, 0, 0.4])
    letDown(p, table, [])
  })
  it('comes down onto what is under a shelf or a worktop, and to the floor where there is nothing', async () => {
    await loadShelf()
    const { p } = flat()
    const put = (id: string, x: number, h: number) => {
      const { w, d, ht } = shelfNow().get(id)!.spec as ModelSpec
      return addAsset(p, { ...at, x, y: 2, h, angle: 0 }, id, 'other', { lib: id, w, d, ht })
    }
    const [desk, shelf] = [put('desk', 1, 0), put('worktop-1', 1, 1.4)]
    const [books, far] = [put('books', 1, 1.4 + shelf.ht), put('books', 1.3, 1.4 + shelf.ht)]
    far.x = 1 + shelf.w / 2 - 0.05
    // however thin it is
    expect(stoodOn(p, shelf.id)).toEqual([books, far])
    letDown(p, shelf, [books])
    expect(books.h).toBeCloseTo(desk.ht, 3)
    p.assets = p.assets.filter((x) => x !== desk)
    books.h = 1.4 + shelf.ht
    letDown(p, shelf, [books, far])
    expect([books.h, far.h]).toEqual([0, 0])
  })
})

describe('a thing as somebody has it who looks at a wall', () => {
  const f = frame({ a: v(0, 0), b: v(5, 0) })
  it('is as wide as it is from there, and shows its front only with its back to it', () => {
    expect(byWall(f, { x: 2, y: 0.4, w: 1, d: 0.5, angle: 0 })).toMatchObject({ s: 2, off: 0.4, wide: 1, deep: 0.5, square: true })
    const end = byWall(f, { x: 2, y: 0.6, w: 1, d: 0.5, angle: Math.PI / 2 })
    expect([end.wide, end.deep, end.square]).toEqual([expect.closeTo(0.5), expect.closeTo(1), false])
    expect(byWall(f, { x: 2, y: 0.4, w: 1, d: 0.5, angle: Math.PI }).square).toBe(false)
  })
  it('hangs from the ceiling only where it is up there and not on the floor', () => {
    expect(hangs({ h: 2.2, ht: 0.15 }, { height: 2.4 })).toBe(true)
    expect(hangs({ h: 0, ht: 2.3 }, { height: 2.4 })).toBe(false)
    expect(hangs({ h: 1.5, ht: 0.5 }, { height: 2.4 })).toBe(false)
  })
})

describe('what hangs from a ceiling that is put up higher', () => {
  it('goes with it however far down it comes, and what is on the wall stays where it is', async () => {
    await loadShelf()
    const p = newProject('Hanging')
    const b = p.buildings[0]
    const l = b.levels[0]
    const put = (id: string, foot: (ht: number) => number) => {
      const s = shelfNow().get(id)!.spec
      if (s.t !== 'model') throw new Error(id)
      return addAsset(p, { buildingId: b.id, levelId: l.id, x: 2, y: 2, h: foot(s.ht), angle: 0 }, id, 'other', { lib: id, w: s.w, d: s.d, ht: s.ht })
    }
    const up = (ht: number) => l.height - ht
    const hung = ['plant-hanging', 'pendant-plug', 'projector-ceiling', 'mirror-ball'].map((id) => put(id, up))
    const cupboard = put('kitchen-wall-600', up)
    const [was, stays] = [hung.map((a) => a.h), cupboard.h]
    // the plant comes down to where somebody could walk into it, and is still no thing on the floor
    expect(Math.min(...was)).toBeLessThan(1.4)
    setStoreyHeight(p, b, l, l.height + 0.6)
    expect(hung.map((a, i) => a.h - was[i])).toEqual(hung.map(() => expect.closeTo(0.6)))
    expect(cupboard.h).toBe(stays)
  })
})

describe('the ground a thing takes up', () => {
  const a = { x: 2, y: 3, w: 2, d: 1, angle: Math.PI / 2 }
  it('turns with it', () => {
    const at = footprint(a)
    expect(Math.max(...at.map((q) => q.y)) - Math.min(...at.map((q) => q.y))).toBeCloseTo(2)
    expect(Math.max(...at.map((q) => q.x)) - Math.min(...at.map((q) => q.x))).toBeCloseTo(1)
    // turned a quarter to the right, its front looks left
    expect(looksAlong(a).x).toBeCloseTo(-1)
    expect(onThing(a, v(1.5, 3)).y).toBeCloseTo(0.5)
  })
  it('has what is on it, and not what is beside it', () => {
    expect(under(a, v(2, 3.9))).toBe(true)
    expect(under(a, v(2.9, 3))).toBe(false)
    expect(under(a, v(2.55, 3), 0.1)).toBe(true)
  })
})
