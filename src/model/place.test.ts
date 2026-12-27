import { describe, expect, it } from 'vitest'
import { levelWalls, nearestWall, rectPoly, v } from '../geom/geom'
import { pointKind } from './catalog'
import { addLevel, addRoom, newProject } from './ops'
import { headOver, placedIn3D, sideOf, type Hit3D } from './place'
import { ensureGrounds } from './site'
import type { Placed } from './types'

/** Two rooms side by side, the wall between them at x = 4. */
function house() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(4, 3)), 'living', 'Living room')
  addRoom(p, b.id, g.id, rectPoly(v(4, 0), v(7, 3)), 'kitchen', 'Kitchen')
  addLevel(p, b.id, 'First')
  const hit = (x: number, y: number, out?: Hit3D['out'], up = 0.5): Hit3D => ({ buildingId: b.id, levelId: g.id, x, y, up, surface: 'wall', out })
  return { p, g, hit }
}
const side = (at: Placed | { error: string }) => ('error' in at ? at.error : [Math.round(Math.cos(at.angle)) + 0, Math.round(Math.sin(at.angle)) + 0])

describe('an item tapped onto a wall in 3D', () => {
  it('goes on the wall that was tapped, right up in the corner', () => {
    const { p, g, hit } = house()
    const half = (at: number, k: 'x' | 'y') => levelWalls(g).find((w) => Math.abs(w.a[k] - at) < 0.01 && Math.abs(w.b[k] - at) < 0.01)!.thickness / 2
    // on the wall between, a finger's breadth from the outside wall
    const at = placedIn3D(p, 'socket2', hit(4 - half(4, 'x'), half(0, 'y') + 0.02, v(-1, 0))) as Placed
    expect(at.x).toBeCloseTo(4)
    expect(side(at)).toEqual([-1, 0])
    const on = placedIn3D(p, 'socket2', hit(4 - half(4, 'x') - 0.02, half(0, 'y'), v(0, 1))) as Placed
    expect(on.y).toBeCloseTo(0)
    expect(side(on)).toEqual([0, 1])
  })

  it('goes on the side it is seen from when the side of a doorway is tapped, past the middle of the wall', () => {
    const { p, hit } = house()
    for (const x of [3.97, 4, 4.03]) {
      expect(side(placedIn3D(p, 'switch1', hit(x, 1.5, v(-1, 0), 1.2)))).toEqual([-1, 0])
      expect(side(placedIn3D(p, 'switch1', hit(x, 1.5, v(1, 0), 1.2)))).toEqual([1, 0])
    }
  })

  it('goes at its usual height when tapped near it, and where it was tapped when not', () => {
    const { p, hit } = house()
    expect((placedIn3D(p, 'socket2', hit(2, 0.05, v(0, 1), 0.7)) as Placed).h).toBeCloseTo(0.45)
    expect((placedIn3D(p, 'socket2', hit(2, 0.05, v(0, 1), 1.12)) as Placed).h).toBeCloseTo(1.1)
  })

  it('goes by the height that is usual in the room, where there is one', () => {
    const { p, hit } = house()
    const at = (up: number) => (placedIn3D(p, 'socket2', hit(2, 0.05, v(0, 1), up), () => 1.1) as Placed).h
    expect(at(1.3)).toBeCloseTo(1.1)
    expect(at(0.4)).toBeCloseTo(0.4)
    expect((placedIn3D(p, 'board', hit(2, 0.05, v(0, 1), 1.5)) as Placed).h).toBeCloseTo(1.6)
  })

  it('is slid along a wall at the height it was at, unless it is taken well up or down', () => {
    const { p, hit } = house()
    const to = (kind: string, h: number, up: number) => (placedIn3D(p, kind, hit(2, 0.05, v(0, 1), up), () => h, 0.12) as Placed).h
    expect(to('socket2', 1.12, 1.03)).toBeCloseTo(1.12)
    expect(to('socket2', 1.12, 0.9)).toBeCloseTo(0.9)
    expect(to('board', 1.45, 1.52)).toBeCloseTo(1.45)
    expect(to('board', 1.45, 2)).toBeCloseTo(2)
  })

  it('says so where it cannot go', () => {
    const { p, hit } = house()
    expect(placedIn3D(p, 'downlight', hit(2, 0.05, v(0, 1)))).toHaveProperty('error')
    expect(placedIn3D(p, 'socket2', { ...hit(2, 1.5), surface: 'floor' })).toHaveProperty('error')
  })
})

describe('an item tapped down out of doors, or up under a roof', () => {
  it('stands on the ground where it was tapped, at the height it stands at', () => {
    const { p } = house()
    const g = ensureGrounds(p)
    const at = placedIn3D(p, 'lamp-post', { buildingId: g.id, levelId: g.levels[0].id, x: 12.02, y: -3.01, up: 0, surface: 'floor' })
    expect(at).toMatchObject({ buildingId: g.id, x: 12, y: -3, h: pointKind('lamp-post').h })
    // what goes on a wall indoors has none to look for
    expect(placedIn3D(p, 'socket-out', { buildingId: g.id, levelId: g.levels[0].id, x: 3, y: 9, up: 0, surface: 'floor' })).toMatchObject({ x: 3, y: 9 })
  })
  it('goes on the ceiling over the floor that was tapped', () => {
    const { p, g, hit } = house()
    expect(placedIn3D(p, 'light', { ...hit(2, 1.5), up: 0, surface: 'floor' })).toMatchObject({ x: 2, y: 1.5, h: headOver(p.buildings[0], g, v(2, 1.5)) })
    expect(placedIn3D(p, 'light', { ...hit(2, 1.5), up: g.height, surface: 'ceiling' })).toMatchObject({ h: headOver(p.buildings[0], g, v(2, 1.5)) })
  })
})

describe('the side of a wall that something tapped on the plan goes on', () => {
  const { g } = house()
  const to = (kind: string | undefined, x: number, y: number, near = 0.2) => {
    const n = sideOf(g, nearestWall(levelWalls(g), v(x, y))!, kind, near)
    return [Math.round(n.x) + 0, Math.round(n.y) + 0]
  }

  it('is indoors for a socket tapped a hair outside, and outdoors for an outside light tapped a hair inside', () => {
    expect(to('socket2', 7.1, 1)).toEqual([-1, 0])
    expect(to('socket2', 6.9, 1)).toEqual([-1, 0])
    expect(to(undefined, 7.1, 1)).toEqual([-1, 0])
    expect(to('outside-light', 6.9, 1)).toEqual([1, 0])
    expect(to('socket-out', 7.1, 1)).toEqual([1, 0])
  })

  it('is the side it was tapped from when that is plain to see, or when it goes on either', () => {
    expect(to('socket2', 7.4, 1)).toEqual([1, 0])
    expect(to('outside-light', 6.6, 1)).toEqual([-1, 0])
    expect(to('ev', 7.1, 1)).toEqual([1, 0])
    expect(to('ev', 6.9, 1)).toEqual([-1, 0])
    // between two rooms there is no outside
    expect(to('socket2', 4.1, 1)).toEqual([1, 0])
    expect(to('outside-light', 3.9, 1)).toEqual([-1, 0])
  })
})
