import { describe, expect, it } from 'vitest'
import { addConservatory, USUAL, type Conservatory } from '../model/conservatory'
import { addLevel, addRoom, addWall, newProject, outsideLike, syncSpaces, wallsLike } from '../model/ops'
import type { Level, Vec2 } from '../model/types'
import { levelWalls, nearestWall, rectPoly, v } from './geom'
import { collisionSegs } from './doors'
import { fixesTo, glassAlong, glassRuns, glassWalls, headAlong, holding, makeUnder, offGlass, openHead, openRoof, overheadOf, runsIn, solidTo, underGlass, wallsDrawn } from './glass'
import { postsOf } from './oneroof'
import { roofForm } from './roof'

/** A house 8 m by 6 m of two storeys, with a conservatory on the back of it, 4 m by 3 m. */
function house(o: Partial<Conservatory> = {}) {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  addLevel(p, b.id, 'First')
  for (const x of b.levels) addRoom(p, b.id, x.id, rectPoly(v(0, 0), v(8, 6)), 'living')
  b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
  const r = addConservatory(p, { buildingId: b.id, levelId: l.id, at: v(4, 6.2) }, { ...USUAL, ...o })
  if (typeof r === 'string') throw new Error(r)
  return { p, b, l, r }
}

describe('walls of glass', () => {
  it('are none at all where nobody has said so', () => {
    const p = newProject('Test')
    const l = p.buildings[0].levels[0]
    addRoom(p, p.buildings[0].id, l.id, rectPoly(v(0, 0), v(8, 6)), 'living')
    expect(glassWalls(l)).toEqual([])
    expect(levelWalls(l).some((w) => w.make || w.faced)).toBe(false)
    expect(glassAlong(l, v(0, 0), v(8, 0))).toEqual([])
    expect(openRoof(p.buildings[0], l, l.rooms[0])).toBeUndefined()
  })

  it('are drawn on a plan as one line round their corners', () => {
    const { l } = house()
    const [run, ...more] = glassRuns(levelWalls(l))
    expect(more).toEqual([])
    expect(run.closed).toBe(false)
    expect(run.pts.map((q) => [q.x, q.y])).toEqual(expect.arrayContaining([[2, 9], [6, 9]]))
    expect(run.pts).toHaveLength(4)
  })

  it('leave the wall of the house behind them as it is outside, until it is opened up', () => {
    const { l, r } = house()
    const behind = () => levelWalls(l).filter((w) => w.shared === 2)
    expect(behind()).toMatchObject([{ faced: 1, thickness: 0.22 }])
    const [a, b] = [r.poly[0], r.poly[1]]
    l.openings = [{ id: 'g', kind: 'gap', x: (a.x + b.x) / 2, y: 6, angle: 0, width: 2.4, height: 2.1, sill: 0 }]
    // a conservatory still has it to look at then; but an extension is all one room with the one behind it, with plaster on both sides of a wall that is as thick as it was
    expect(behind()).toMatchObject([{ faced: 1 }])
    const { make } = r
    delete r.make
    expect(behind()).toHaveLength(1)
    expect(behind()[0].faced).toBeUndefined()
    expect(behind()[0].thickness).toBe(0.22)
    // a way in from the garden with no door in it opens up nothing
    l.openings = [{ id: 'g', kind: 'gap', x: (a.x + b.x) / 2, y: 9, angle: 0, width: 1, height: 2, sill: 0 }]
    expect(behind()).toMatchObject([{ faced: 1 }])
    r.make = make
    expect(behind()).toMatchObject([{ faced: 1 }])
  })
  it('close where they go all the way round, and stop where they meet another wall', () => {
    const p = newProject('Test')
    const l = p.buildings[0].levels[0]
    addRoom(p, p.buildings[0].id, l.id, rectPoly(v(0, 0), v(4, 4)), 'conservatory')!.make = { glass: true }
    syncSpaces(l)
    expect(glassRuns(levelWalls(l))).toMatchObject([{ closed: true }])
  })

  it('are not copied to the storey over them, and neither is what has a roof of its own', () => {
    const { p, b, l } = house()
    const w = addWall(p, b.id, l.id, v(12, 0), v(12, 5))!
    w.make = { glass: true }
    const up = (): Level => ({ ...l, id: 'up', rooms: [], walls: [], openings: [] })
    for (const like of [wallsLike, outsideLike]) {
      const made = like(l, up())
      expect(glassWalls(made)).toEqual([])
      expect(made.rooms.length + made.walls.length).toBeGreaterThan(0)
      expect(Math.max(...levelWalls(made).flatMap((x) => (x.a.x < 10 ? [x.a.y, x.b.y] : [])))).toBeLessThan(6.2)
    }
  })
})

describe('what can be fixed to a wall', () => {
  it('is anything on a solid one, and only what goes on the low wall under glass', () => {
    const { l } = house({ dwarf: 0.9 })
    const walls = levelWalls(l)
    const at = v(4, 8.9)
    const on = nearestWall(walls, at)!
    expect(solidTo(on.wall, l.height)).toBe(0.9)
    expect(holding(walls, on, at, 0.45, l.height)).toMatchObject({ h: 0.45 })
    // a switch asked for at 1.2 m goes on the wall there is
    expect(holding(walls, on, at, 1.2, l.height)).toMatchObject({ on, h: 0.8 })
    const inside = nearestWall(walls, v(4, 0.2))!
    expect(solidTo(inside.wall, l.height)).toBe(Infinity)
    expect(holding(walls, inside, v(4, 0.2), 1.2, l.height)).toMatchObject({ on: inside, h: 1.2 })
  })

  it('goes to the nearest solid wall where the glass comes down to the floor', () => {
    const { l } = house({ dwarf: 0 })
    const walls = levelWalls(l)
    const at = v(2.1, 7)
    const { on, h } = holding(walls, nearestWall(walls, at)!, at, 0.45, l.height)
    expect(on.wall.make).toBeUndefined()
    expect(on.pt.y).toBeCloseTo(6, 3)
    expect(h).toBe(0.45)
    // and so does one that somebody else has found a place for: it looks into the same room from there
    const moved = offGlass(l, { x: 2, y: 7, h: 0.45, angle: 0 })
    expect(moved).toMatchObject({ y: 6, h: 0.45 })
    expect(moved.angle).toBeCloseTo(Math.PI / 2, 6)
    const stays = { x: 4, y: 0, h: 1.2, angle: Math.PI / 2 }
    expect(offGlass(l, stays)).toBe(stays)
  })
})

describe('a wall looked at square on', () => {
  it('is glass from the low wall up, with a bar about every 700 mm', () => {
    const { l } = house()
    const [g, ...more] = glassAlong(l, v(6, 9), v(2, 9))
    expect(more).toEqual([])
    expect(g).toMatchObject({ s0: 0, s1: 4, low: 0.6, top: 2.1 })
    expect(g.bars).toHaveLength(5)
    expect(fixesTo([g], 1)).toBeCloseTo(0.5)
    expect(fixesTo([g], 9)).toBe(Infinity)
  })

  it('goes up to the roof in a room that is open to that, and to the ceiling in any other', () => {
    const { b, l, r } = house({ style: 'gable' })
    const front = { a: v(6, 9), b: v(2, 9), roomId: r.id }
    for (const out of [false, true]) {
      const up = headAlong(b, l, out ? { a: front.b, b: front.a, roomId: r.id, out } : front)!
      expect(up(0)).toBeCloseTo(2.1, 1)
      expect(up(2)).toBeGreaterThan(2.9)
      expect(up(4)).toBeCloseTo(up(0), 3)
    }
    expect(headAlong(b, l, { a: v(0, 0), b: v(8, 0), roomId: l.rooms[0].id })).toBeUndefined()
  })
})

describe('the corners of a bay on the plan', () => {
  it('are drawn to meet, where it came off the shelf, and what somebody drew is left as it was', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const l = b.levels[0]
    addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(9, 7)), 'living')
    const r = addRoom(p, b.id, l.id, [v(3, 7), v(4, 8), v(6, 8), v(7, 7)], 'other')!
    expect(wallsDrawn(l)).toEqual(levelWalls(l))
    r.built = 'bay-splayed'
    const [was, now] = [levelWalls(l), wallsDrawn(l)]
    const far = (w: { a: Vec2; b: Vec2 }) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)
    was.forEach((w, i) => {
      const slant = Math.abs(w.a.x - w.b.x) > 0.1 && Math.abs(w.a.y - w.b.y) > 0.1
      const front = Math.abs(w.a.y - 8) < 0.01 && Math.abs(w.b.y - 8) < 0.01
      // half as thick as it is, but for the 0.414 of that which a corner of 45 degrees takes up
      expect(far(w) - far(now[i]), `${w.a.x},${w.a.y}`).toBeCloseTo(slant || front ? 2 * 0.11 * (1 - Math.tan(Math.PI / 8)) : 0, 6)
    })
  })
})

describe('a roof with no walls under it', () => {
  it('has posts, which are on the plan and in the way of whoever walks', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const l = b.levels[0]
    addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(9, 7)), 'living')
    const walls = collisionSegs(l).length
    expect(overheadOf(b, l)).toBeUndefined()
    const r = addRoom(p, b.id, l.id, rectPoly(v(3, 7), v(6, 10)), 'other')!
    Object.assign(r, { open: true, roof: { kind: 'mono', pitch: 5, overhang: 0.1 } })
    const posts = postsOf(l, r)
    expect(posts).toHaveLength(2)
    expect(overheadOf(b, l)!.posts).toEqual(posts)
    // with nothing between them to stop anybody
    expect(collisionSegs(l)).toHaveLength(walls + 2)
    delete r.roof
    expect(collisionSegs(l)).toHaveLength(walls)
  })
  it('is of glass at the ends as well, where there is nothing but glass under it', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const l = b.levels[0]
    const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(2.6, 3.8)), 'store')!
    b.roof = { kind: 'gable', pitch: 30, overhang: 0.05, cover: 'glass-clear' }
    const under = () => roofForm(b)!.parts.map((x) => makeUnder(b, x))
    expect(under()).toEqual([undefined])
    r.make = { glass: true, dwarf: 0.45 }
    expect(under()).toEqual([r.make])
    // half of it brick, and the gable is as well
    addRoom(p, b.id, l.id, rectPoly(v(0, 3.8), v(2.6, 6)), 'store')
    expect(under()).toEqual([undefined])
  })
})

describe('a room under a roof of glass', () => {
  it('is known for one, and how high it is there', () => {
    const { b, l, r } = house({ style: 'leanto' })
    expect(underGlass(b, l, r)).toBe(true)
    expect(underGlass(b, l, l.rooms[0])).toBe(false)
    const [low, high] = [openHead(b, l, v(4, 8.9))!, openHead(b, l, v(4, 6.2))!]
    expect(low).toBeGreaterThan(2)
    expect(high - low).toBeGreaterThan(0.6)
    expect(openHead(b, l, v(4, 3))).toBeUndefined()
  })

  it('is not so where the roof is tiled, though it is still open up to it', () => {
    const { b, l, r } = house({ roof: 'solid' })
    expect(underGlass(b, l, r)).toBe(false)
    expect(openRoof(b, l, r)?.room).toBe(r.id)
  })
})

it('finds where a line is inside an area, hole and all', () => {
  const area = [[rectPoly(v(0, 0), v(10, 4)), rectPoly(v(4, 1), v(6, 3)).reverse()]]
  expect(runsIn(area, v(-1, 2), v(1, 0))).toEqual([[1, 5], [7, 11]])
  expect(runsIn(area, v(-1, 0.5), v(1, 0))).toEqual([[1, 11]])
  expect(runsIn(area, v(0, 9), v(1, 0))).toEqual([])
})
