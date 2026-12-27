import { describe, expect, it } from 'vitest'
import { acrossOf, clearMiddle, detectFaces, insetPoly, interiorPoint, levelWalls, pointInPoly, polyArea, rectPoly, reverseStair, roomAt, shapeTurns, stairAt, stairLayout, stairShape, v } from '../geom/geom'
import { floorArea, levelFootprint, regionArea } from '../geom/regions'
import { addBuilding, addLevel, addRoom, addStair, addWall, carryUp, enclosureAt, newProject, removeWall, rotateStair, syncSpaces, upgradeStair } from './ops'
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

describe('walls that do not quite meet', () => {
  const storey = (w = 10, h = 8) => {
    const p = newProject('t')
    const b = p.buildings[0]
    const l = b.levels[0]
    const wall = (x0: number, y0: number, x1: number, y1: number) => addWall(p, b.id, l.id, v(x0, y0), v(x1, y1))
    for (const s of box(0, 0, w, h)) addWall(p, b.id, l.id, s.a, s.b)
    return { p, b, l, wall }
  }

  it('three walls drawn up to an outside wall make a space, stopping at its face, at its far side or a hand short of it', () => {
    for (const off of [0, 0.05, 0.11, 0.2, 0.3, -0.05, -0.14])
      for (const own of ['walls', 'room'] as const) {
        const { p, b, l, wall } = storey()
        if (own === 'room') {
          l.walls = []
          l.rooms = []
          addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(10, 8)), 'other', 'Landing')
        }
        wall(3, off, 3, 3)
        wall(3, 3, 6, 3)
        expect(l.rooms).toHaveLength(1)
        wall(6, 3, 6, off)
        expect(areas(l.rooms.map((r) => r.poly)), `${own} ${off}`).toEqual([9, 71])
        // and they are built right up to it
        for (const w of l.walls.slice(-3)) for (const q of [w.a, w.b]) if (q.y < 1) expect(q.y).toBe(0)
      }
  })

  it('a wall is left where it was drawn to when there is nothing just in front of it', () => {
    const { l, wall } = storey()
    wall(3, 0, 3, 7.4)
    wall(5, 0.6, 5, 4)
    expect(l.walls.slice(-2).map((w) => [w.a.y, w.b.y])).toEqual([[0, 7.4], [0.6, 4]])
    expect(l.rooms).toHaveLength(1)
  })

  it('the last wall goes to the loose ends of the others, and they to it', () => {
    const { l, wall } = storey()
    wall(3, 0, 3, 2.9)
    wall(6, 0, 6, 2.85)
    // short of one at one end, and past the line of the other
    wall(3.1, 3, 5.8, 3)
    expect(areas(l.rooms.map((r) => r.poly))).toEqual([9, 71])
  })

  it('walls drawn before now that stop just short close a space in too, once anything is done there', () => {
    const { l, wall } = storey()
    for (const [a, c] of [[v(3, 0.2), v(3, 3)], [v(3, 3), v(6, 3)], [v(6, 3), v(6, 0.12)]]) l.walls.push({ id: `${a.x}${c.y}`, a, b: c })
    expect(enclosureAt(l, v(4, 1))).toBeDefined()
    wall(8, 8, 8, 6)
    expect(areas(l.rooms.map((r) => r.poly))).toEqual([9, 71])
  })

  it('a duct or a riser is a space, and the gap between two walls back to back is not', () => {
    const { l, wall } = storey()
    wall(0.3, 0, 0.3, 0.3)
    wall(0.3, 0.3, 0, 0.3)
    expect(areas(l.rooms.map((r) => r.poly))).toEqual([0.09, 79.91])
    wall(5, 0, 5, 8)
    wall(5.12, 0, 5.12, 8)
    expect(l.rooms).toHaveLength(3)
  })
})

describe('every area closed in is a space of its own', () => {
  it('whatever is drawn over what', () => {
    // the same every time, but as mixed as it comes
    let seed = 7
    const rnd = (n: number) => ((seed = (seed * 48271) % 2147483647) / 2147483647) * n
    for (let go = 0; go < 60; go++) {
      const p = newProject('t')
      const b = p.buildings[0]
      const l = b.levels[0]
      const step = () => Math.round(rnd(12) * 2) / 2
      for (let i = 0; i < 9; i++) {
        const [x, y, w, h] = [step(), step(), 1 + Math.round(rnd(6)), 1 + Math.round(rnd(5))]
        if (rnd(1) < 0.5) {
          addRoom(p, b.id, l.id, rectPoly(v(x, y), v(x + w, y + h)))
          syncSpaces(l)
        } else addWall(p, b.id, l.id, v(x, y), rnd(1) < 0.5 ? v(x + w, y) : v(x, y + h))
      }
      const sides = l.rooms.filter((r) => !r.source).flatMap((r) => r.poly.map((a, i) => ({ a, b: r.poly[(i + 1) % r.poly.length] })))
      const faces = detectFaces([...l.walls, ...sides]).filter((f) => acrossOf(f) > 0.41)
      // somewhere in each that is not in another built inside it
      const size = (f: Vec2[]) => Math.abs(polyArea(f))
      const own = faces.map((f) => roomAt(l, clearMiddle(f, faces.filter((g) => size(g) < size(f) && pointInPoly(interiorPoint(g), f))))!.id)
      expect(new Set(own).size, `layout ${go}`).toBe(faces.length)
      expect(l.rooms.reduce((s, r) => s + (r.source === 'zone' ? 0 : floorArea(l, r)), 0)).toBeCloseTo(regionArea(levelFootprint(l)), 1)
    }
  })
})

describe('walls drawn up to the line of the storey below', () => {
  const house = () => {
    const p = newProject('t')
    const b = p.buildings[0]
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(10, 8)), 'living')
    const l = addLevel(p, b.id)!
    const wall = (x0: number, y0: number, x1: number, y1: number) => carryUp(p, b.id, l.id, addWall(p, b.id, l.id, v(x0, y0), v(x1, y1))!.id)
    return { p, b, l, wall }
  }

  it('have the outside wall between them carried up', () => {
    const { l, wall } = house()
    expect(wall(3, 0, 3, 3)).toEqual([])
    expect(wall(3, 3, 6, 3)).toEqual([])
    const [up, ...more] = wall(6, 3, 6, 0)
    expect(more).toEqual([])
    expect([up.a.y, up.b.y, Math.abs(up.a.x - up.b.x)]).toEqual([0, 0, 3])
    expect(areas(l.rooms.map((r) => r.poly))).toEqual([9])
  })

  it('go round a corner of it as well', () => {
    const { l, wall } = house()
    wall(0, 3, 4, 3)
    expect(wall(4, 3, 4, 0)).toHaveLength(2)
    expect(areas(l.rooms.map((r) => r.poly))).toEqual([12])
  })

  it('go on from a room that is up there already', () => {
    const { p, b, l, wall } = house()
    addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 4)), 'bedroom')
    expect(wall(4, 4, 7, 4)).toEqual([])
    expect(wall(7, 4, 7, 0)).toHaveLength(1)
    expect(areas(l.rooms.map((r) => r.poly))).toEqual([12, 16])
  })

  it('are left alone where it could be either side that was meant', () => {
    const { l, wall } = house()
    expect(wall(5, 0, 5, 8)).toEqual([])
    // the outside of a storey smaller than the one below, a wall at a time: nothing is put in on the wrong side of it
    const two = house()
    expect(two.wall(0, 0, 7, 0)).toEqual([])
    expect(two.wall(7, 0, 7, 4)).toEqual([])
    expect(two.wall(7, 4, 10, 4)).toEqual([])
    expect(two.wall(10, 4, 10, 8)).toEqual([])
    expect(two.wall(10, 8, 0, 8)).toHaveLength(1)
    expect(areas(two.l.rooms.map((r) => r.poly))).toEqual([68])
    expect(l.rooms).toHaveLength(0)
  })
})

describe('stairs', () => {
  // bottom step at the origin, climbing towards +x; the right-hand side is +y on a plan with y down
  const straight: Stair = { id: 's', name: 'Stairs', x: 0, y: 0, angle: 0, width: 1, going: 0.25, turns: [] }
  const stepAt = (s: Stair, n: number, x: number, y: number) => stairAt(stairLayout(s, n), v(x, y))?.i

  it('has one tread fewer than rises, each one step higher than the last', () => {
    const lay = stairLayout(straight, 13)
    expect(lay.treads).toHaveLength(12)
    expect(lay.treads.map((t) => t.i)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(lay.head.x).toBeCloseTo(3)
    expect(areas([lay.outline])).toEqual([3])
  })

  it('knows which step is underfoot, and when a position is off the stairs', () => {
    expect(stepAt(straight, 13, 0.1, 0)).toBe(1)
    expect(stepAt(straight, 13, 1.6, 0.3)).toBe(7)
    expect(stepAt(straight, 13, 2.9, -0.4)).toBe(12)
    expect(stepAt(straight, 13, 1.6, 0.6)).toBeUndefined()
    expect(stepAt(straight, 13, 3.1, 0)).toBeUndefined()
    expect(stepAt(straight, 13, -0.1, 0)).toBeUndefined()
  })

  it('follows the direction it was drawn in', () => {
    const down: Stair = { ...straight, angle: Math.PI / 2 }
    expect(stepAt(down, 13, 0, 0.1)).toBe(1)
    expect(stepAt(down, 13, 0, 2.9)).toBe(12)
  })

  it('makes one step, a landing to turn on, then carries straight on from the third step', () => {
    const s: Stair = { ...straight, turns: [{ after: 1, dir: 'left', steps: 1 }] }
    const lay = stairLayout(s, 13)
    expect(lay.treads.map((t) => t.kind).slice(0, 4)).toEqual(['step', 'landing', 'step', 'step'])
    expect(lay.runs).toEqual([1, 10])
    expect(lay.treads).toHaveLength(12)
    // step 1 ahead of the start, the landing beyond it, then off to the left (-y)
    expect(stepAt(s, 13, 0.1, 0)).toBe(1)
    expect(stepAt(s, 13, 0.75, 0)).toBe(2)
    expect(stepAt(s, 13, 0.75, -0.6)).toBe(3)
    expect(stepAt(s, 13, 0.75, -2.9)).toBe(12)
    expect(lay.headDir.x).toBeCloseTo(0)
    expect(lay.headDir.y).toBeCloseTo(-1)
    // 1 step + landing + 10 steps
    expect(areas([lay.outline])).toEqual([0.25 + 1 + 2.5])
  })

  it('turns the other way when told to', () => {
    const s: Stair = { ...straight, turns: [{ after: 1, dir: 'right', steps: 1 }] }
    expect(stepAt(s, 13, 0.75, 0.6)).toBe(3)
    expect(stepAt(s, 13, 0.75, -0.6)).toBeUndefined()
  })

  it('fans winders round the inside corner, one step up each', () => {
    const s: Stair = { ...straight, turns: [{ after: 2, dir: 'left', steps: 3 }] }
    const lay = stairLayout(s, 13)
    const winders = lay.treads.filter((t) => t.kind === 'winder')
    expect(winders.map((t) => t.i)).toEqual([3, 4, 5])
    // together they fill the square at the corner exactly
    expect(winders.reduce((m, t) => m + Math.abs(polyArea(t.poly)), 0)).toBeCloseTo(1)
    // every winder touches the inside corner
    for (const t of winders) expect(t.poly.some((q) => Math.abs(q.x - 0.5) < 1e-9 && Math.abs(q.y + 0.5) < 1e-9)).toBe(true)
    expect(lay.runs).toEqual([2, 7])
  })

  it('makes a half landing for a U-turn and comes back alongside', () => {
    const s: Stair = { ...straight, turns: shapeTurns('u-left', 14) }
    const lay = stairLayout(s, 14)
    expect(stairShape(s)).toBe('u-left')
    expect(lay.treads).toHaveLength(14) // 13 treads, the landing drawn as two squares
    expect(lay.runs).toEqual([6, 0, 6])
    const squares = lay.treads.filter((t) => t.kind === 'landing')
    expect(squares.map((t) => t.i)).toEqual([7, 7])
    expect(lay.headDir.x).toBeCloseTo(-1)
    // the top is level with the bottom step, one width to the left
    expect(lay.head.x).toBeCloseTo(0)
    expect(lay.head.y).toBeCloseTo(-1)
  })

  it('drops a turn there are no steps left for rather than breaking', () => {
    const s: Stair = { ...straight, turns: [{ after: 9, dir: 'left', steps: 1 }, { after: 5, dir: 'right', steps: 1 }] }
    const lay = stairLayout(s, 8)
    expect(lay.treads).toHaveLength(7)
    expect(lay.turns).toHaveLength(0)
    expect(lay.treads[lay.treads.length - 1].i).toBe(7)
  })

  it('can be climbed from the other end without moving', () => {
    const s: Stair = { ...straight, turns: [{ after: 1, dir: 'left', steps: 1 }] }
    const there = stairLayout(s, 13)
    const back = stairLayout({ ...s, ...reverseStair(s, 13) }, 13)
    expect(back.runs).toEqual([10, 1])
    expect(back.turns[0].dir).toBe('right')
    expect(back.head.x).toBeCloseTo(0)
    expect(back.head.y).toBeCloseTo(0)
    expect(areas([back.outline])).toEqual(areas([there.outline]))
    // the same spot is now near the top instead of the bottom
    expect(stairAt(back, v(0.1, 0))?.i).toBe(12)
  })

  it('rotates about its middle', () => {
    const s: Stair = { ...straight }
    const mid = (x: Stair) => {
      const o = stairLayout(x, 13).outline
      return v(o.reduce((m, q) => m + q.x, 0) / o.length, o.reduce((m, q) => m + q.y, 0) / o.length)
    }
    const before = mid(s)
    rotateStair(s, 13)
    expect(s.angle).toBeCloseTo(Math.PI / 2)
    expect(mid(s).x).toBeCloseTo(before.x, 1)
    expect(mid(s).y).toBeCloseTo(before.y, 1)
  })

  it('shrinks an outline evenly for the opening in the floor above', () => {
    const lay = stairLayout({ ...straight, turns: [{ after: 1, dir: 'left', steps: 1 }] }, 13)
    const inner = insetPoly(lay.outline, 0.02)
    expect(inner).toHaveLength(lay.outline.length)
    expect(Math.abs(polyArea(inner))).toBeLessThan(Math.abs(polyArea(lay.outline)))
    expect(Math.abs(polyArea(inner))).toBeGreaterThan(Math.abs(polyArea(lay.outline)) - 0.25)
  })

  it('is added to a level with sensible defaults', () => {
    const p = newProject('t')
    const b = p.buildings[0] ?? addBuilding(p)
    const st = addStair(p, b.id, b.levels[0].id, { x: 2, y: 2 })!
    expect(b.levels[0].stairs).toHaveLength(1)
    expect(st.turns).toEqual([])
    expect(st.going).toBeGreaterThan(0.15)
  })

  it('brings stairs saved by the earlier version up to date in the same place', () => {
    // a 3 m straight flight centred on the origin, and a dog-leg 2.5 m long and 2 m wide
    const s = upgradeStair({ id: 'a', name: 'Old', x: 0, y: 0, angle: 0, run: 3, width: 1, kind: 'straight' }, 2.7)
    const n = 14
    expect(s.x).toBeCloseTo(-1.5)
    expect(s.turns).toEqual([])
    const lay = stairLayout(s, n)
    expect(lay.head.x).toBeCloseTo(1.5)
    const dog = upgradeStair({ id: 'b', name: 'Old', x: 0, y: 0, angle: 0, run: 2.5, width: 2, kind: 'dogleg' }, 2.7)
    const dl = stairLayout(dog, n)
    expect(stairShape(dog)).toBe('u-left')
    const xs = dl.outline.map((q) => q.x)
    const ys = dl.outline.map((q) => q.y)
    expect(Math.min(...xs)).toBeCloseTo(-1.25)
    expect(Math.max(...xs)).toBeCloseTo(1.25, 1)
    expect(Math.min(...ys)).toBeCloseTo(-1)
    expect(Math.max(...ys)).toBeCloseTo(1)
    // up the right-hand side first
    expect(stairAt(dl, v(-1.2, 0.5))?.i).toBe(1)
    expect(stairAt(dl, v(-1.2, -0.5))?.i).toBe(n - 1)
  })
})
