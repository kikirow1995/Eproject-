import { describe, expect, it } from 'vitest'
import { copyBuilding } from '../model/copying'
import { addLevel, addOpening, addRoom, addStair, addWall, newProject } from '../model/ops'
import type { Building, Level, Project, Stair, StairTurn, Vec2 } from '../model/types'
import { standingAt } from '../three/walk'
import { dist, pointInPoly, polyArea, rectPoly, stairCount, stairLayout, stairRise, v } from './geom'
import { regionArea, subtract } from './regions'
import { RAIL, banisterOf, guardOf } from './banisters'
import { cutOf, cutSize, pulledCut, steppedOver, stairWells, stepsIn, wayDown, wellOf } from './stairs'

/** One big room with another over it, and a staircase out in the middle of the lower one: 14 steps up 2.7 m, under a ceiling at 2.4 m. */
function house(turns: StairTurn[] = [], more: Partial<Stair> = {}, box = rectPoly(v(0, 0), v(10, 8))) {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, box, 'hall')
  const up = b.levels[1] ?? addLevel(p, b.id)!
  if (!up.rooms.length) addRoom(p, b.id, up.id, box, 'landing')
  const st = addStair(p, b.id, g.id, { x: 3, y: 4, angle: 0, width: 0.9, going: 0.23, turns, ...more })!
  return { p, b, g, up, st }
}
const layOf = (b: Building, l: Level, st: Stair) => stairLayout(st, stairCount(st, stairRise(b, l, st)))
/** Which steps have the opening over the middle of them. */
const under = (b: Building, l: Level, st: Stair) => {
  const w = wellOf(b, l, st)
  return layOf(b, l, st)
    .treads.filter((t) => w && pointInPoly(v(t.poly.reduce((m, q) => m + q.x, 0) / t.poly.length, t.poly.reduce((m, q) => m + q.y, 0) / t.poly.length), w))
    .map((t) => t.i)
}
const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

describe('the opening over a staircase', () => {
  it('starts where there would not be the headroom, and goes on to the top', () => {
    const { b, g, st } = house()
    expect(layOf(b, g, st).n).toBe(14)
    // 2.4 m of room downstairs: 2.01 over the second step, and 1.82 over the third
    expect(under(b, g, st)).toEqual(upTo(3, 13))
    expect(cutSize(b, g, st)!.long).toBeCloseTo(11 * 0.23)
    expect(cutSize(b, g, st)!.wide).toBeCloseTo(0.9)
  })

  it('leaves a turn at the foot of them under the room above', () => {
    for (const [turns, first] of [
      [[{ after: 0, dir: 'left', steps: 3 }], 4],
      [[{ after: 1, dir: 'left', steps: 3 }], 5],
      [[{ after: 1, dir: 'right', steps: 1 }], 3],
      [[{ after: 3, dir: 'right', steps: 1 }], 5],
    ] as [StairTurn[], number][]) {
      const { b, g, up, st } = house(turns)
      expect(under(b, g, st), JSON.stringify(turns)).toEqual(upTo(first, 13))
      // and what is over it is floor: just the one flight is taken out of the room up there
      const left = regionArea(subtract([[up.rooms[0].poly]], stairWells(b, g, 0).map((w) => [w])))
      expect(left).toBeCloseTo(80 - (14 - first) * 0.23 * 0.9, 3)
    }
  })

  it('opens over a turn that is too high up to get round under a ceiling', () => {
    const { b, g, st } = house([{ after: 6, dir: 'left', steps: 1 }])
    expect(under(b, g, st)).toEqual(upTo(3, 13))
    const w = wellOf(b, g, st)!
    // one opening, with a corner in it
    expect(w).toHaveLength(6)
    expect(Math.abs(polyArea(w))).toBeCloseTo((4 + 6) * 0.23 * 0.9 + 0.9 * 0.9)
  })

  it('is over the top of a flight up a tall storey, and no more', () => {
    const { b, g, up, st } = house()
    g.height = 5
    up.elevation = 5.3
    const lay = layOf(b, g, st)
    expect(lay.n).toBe(28)
    const steps = under(b, g, st)
    expect(steps[steps.length - 1]).toBe(27)
    expect(5 - (steps[0] * 5.3) / 28).toBeLessThan(1.9)
    expect(5 - ((steps[0] - 1) * 5.3) / 28).toBeGreaterThanOrEqual(1.9)
  })

  it('can be over all of them, from a step of your own choosing, or not there at all', () => {
    const { b, g, st } = house([{ after: 1, dir: 'left', steps: 3 }])
    const at = (cut: Stair['cut']) => under(b, g, { ...st, cut })
    expect(at('all')).toEqual(upTo(1, 13))
    expect(at({ from: 9 })).toEqual(upTo(9, 13))
    expect(at({ from: 2 })).toEqual(upTo(2, 13))
    // part-way round the turn is no place to start: after it, then
    expect(at({ from: 3 })).toEqual(upTo(5, 13))
    // more steps than there are now
    expect(at({ from: 40 })).toEqual([13])
    expect(at('none')).toEqual([])
    expect(stairWells(b, { ...g, stairs: [{ ...st, cut: 'none' }] })).toEqual([])
  })

  it('tells which step it starts over, and where it would have', () => {
    const { b, g, st } = house([{ after: 1, dir: 'left', steps: 3 }])
    const now = cutOf(b, g, st)
    // one step, the turn, and nine more
    expect(now.stages.map((s) => s.first)).toEqual([1, 2, ...upTo(5, 13)])
    expect([now.start, now.usual]).toEqual([2, 2])
    expect(cutOf(b, g, { ...st, cut: 'all' })).toMatchObject({ start: 0, usual: 2 })
    expect(cutOf(b, g, { ...st, cut: 'none' }).start).toBeUndefined()
  })

  it('takes a half landing, and winders, as one', () => {
    const { b, g, st } = house([{ after: 6, dir: 'left', steps: 1 }, { after: 0, dir: 'left', steps: 0 }])
    const turns = cutOf(b, g, st).stages.filter((s) => s.turn)
    expect(turns).toHaveLength(1)
    expect(turns[0].treads).toHaveLength(2)
    expect(under(b, g, { ...st, cut: { from: 8 } })).toEqual(upTo(8, 13))
  })
})

describe('stairs in a file from somewhere else', () => {
  it('have a flat landing at a turn that does not say how it is made', () => {
    const { b, g, st } = house([{ after: 3, dir: 'left' } as StairTurn])
    expect(layOf(b, g, st).turns).toEqual([{ after: 3, dir: 'left', steps: 1 }])
    expect(under(b, g, st)).toEqual(upTo(5, 13))
    expect(banisterOf(b, g, st).rails.length).toBeGreaterThan(0)
  })
})

describe('an opening of your own', () => {
  it('has one side of it moved, and stays where the stairs arrive whatever is done to the foot of them', () => {
    const { b, g, st } = house()
    const well = wellOf(b, g, st)!
    const lay = layOf(b, g, st)
    const side = well.findIndex((a, i) => well[(i + 1) % 4] && Math.abs(a.y - 4.45) < 1e-6 && Math.abs(well[(i + 1) % 4].y - 4.45) < 1e-6)
    const cut = pulledCut(b, g, st, well, side, 0.5)!
    const mine: Stair = { ...st, cut }
    const now = wellOf(b, g, mine)!
    expect(Math.max(...now.map((q) => q.y))).toBeCloseTo(4.95)
    expect(Math.min(...now.map((q) => q.y))).toBeCloseTo(3.55)
    expect(cutSize(b, g, mine)!.wide).toBeCloseTo(1.4)
    // fewer, deeper steps: they arrive somewhere else, and it is there
    const next: Stair = { ...mine, steps: 11, going: 0.3 }
    const head = layOf(b, g, next).head
    expect(head.x).not.toBeCloseTo(lay.head.x)
    expect(Math.max(...wellOf(b, g, next)!.map((q) => q.x))).toBeCloseTo(head.x)
    // and it goes round with them
    const round: Stair = { ...mine, angle: Math.PI / 2 }
    expect(Math.max(...wellOf(b, g, round)!.map((q) => q.y))).toBeCloseTo(layOf(b, g, round).head.y)
  })

  it('is never pushed in on itself', () => {
    const { b, g, st } = house()
    const well = wellOf(b, g, st)!
    expect(well.map((_, i) => pulledCut(b, g, st, well, i, -5))).toEqual([undefined, undefined, undefined, undefined])
  })

  it('is turned over with a building that is copied the other way round', () => {
    const { p, b, g, st } = house()
    const well = wellOf(b, g, st)!
    const side = well.findIndex((a, i) => a.y > 4.4 && well[(i + 1) % 4].y > 4.4)
    st.cut = pulledCut(b, g, st, well, side, 0.5)
    const size = (x: Building) => cutSize(x, x.levels[0], x.levels[0].stairs[0])!
    const off = (x: Building) => {
      const s = x.levels[0].stairs[0]
      const lay = layOf(x, x.levels[0], s)
      const w = wellOf(x, x.levels[0], s)!
      const right = v(-lay.headDir.y, lay.headDir.x)
      return Math.max(...w.map((q) => (q.x - lay.head.x) * right.x + (q.y - lay.head.y) * right.y))
    }
    expect(off(b)).toBeCloseTo(0.95)
    const id = copyBuilding(p, b.id, { mirror: true, wiring: 'none' })
    const made = p.buildings.find((x) => x.id === id)!
    expect(size(made)).toEqual({ long: expect.closeTo(size(b).long), wide: expect.closeTo(1.4) })
    // what was wider on the right is wider on the left
    expect(off(made)).toBeCloseTo(0.45)
  })
})

describe('what shows of the stairs from the floor above', () => {
  it('is the steps under the opening, and the way down as far as that', () => {
    const { b, g, st } = house([{ after: 1, dir: 'left', steps: 3 }])
    const lay = layOf(b, g, st)
    const w = wellOf(b, g, st)!
    expect(stepsIn(lay, w)).toHaveLength(9)
    const path = wayDown(lay, w)
    expect(path[0]).toEqual(lay.head)
    expect(dist(path[0], path[path.length - 1])).toBeCloseTo(9 * 0.23, 1)
    expect(wayDown(lay, lay.outline)[wayDown(lay, lay.outline).length - 1]).toEqual(lay.path[0])
  })
})

describe('the banister', () => {
  const slope = (r: { a: Vec2; b: Vec2; ya: number; yb: number }) => (r.yb - r.ya) / dist(r.a, r.b)

  it('goes up both sides of stairs in the middle of a room, in line with the steps', () => {
    const { b, g, st } = house()
    const { rails, spindles, posts } = banisterOf(b, g, st)
    const each = 2.7 / 14
    expect(rails).toHaveLength(2)
    for (const r of rails) {
      // from the front of the first step to the top one, a rail's height over the line of their noses all the way
      expect(dist(r.a, r.b)).toBeCloseTo(13 * 0.23)
      expect(slope(r)).toBeCloseTo(each / 0.23)
      expect(r.ya).toBeCloseTo(each + RAIL)
      expect(r.yb).toBeCloseTo(2.7 + RAIL)
    }
    // a post at each end of each
    expect(posts).toHaveLength(4)
    expect(posts.filter((q) => q.foot === 0)).toHaveLength(2)
    // every spindle stands on a step, and none is left short of the rail
    for (const s of spindles) {
      expect((s.foot / each) % 1).toBeCloseTo(0)
      expect(s.top - s.foot).toBeGreaterThan(RAIL - 0.05)
      expect(s.top - s.foot).toBeLessThan(RAIL + each)
    }
  })

  it('is left off a side that has a wall', () => {
    const { p, b, g, st } = house()
    // hard up against the left side of them, going up
    addWall(p, b.id, g.id, v(0, 3.5), v(10, 3.5))
    const { rails, posts } = banisterOf(b, g, st)
    expect(rails).toHaveLength(1)
    expect(rails[0].a.y).toBeCloseTo(4.45 - 0.035)
    expect(posts.every((q) => Math.abs(q.at.y - 4.45) < 1e-6)).toBe(true)
    // a wall on the other side too, and there is none at all
    addWall(p, b.id, g.id, v(0, 4.55), v(10, 4.55))
    expect(banisterOf(b, g, st)).toEqual({ rails: [], spindles: [], posts: [] })
  })

  it('is there where the wall beside them stops, and where it has an opening in it', () => {
    const { p, b, g, st } = house()
    addWall(p, b.id, g.id, v(3.5, 3.5), v(10, 3.5))
    const half = banisterOf(b, g, st).rails.filter((r) => r.a.y < 4)
    expect(half).toHaveLength(1)
    expect(half[0].a.x).toBeCloseTo(3)
    // as far as the end of the wall
    expect(half[0].b.x).toBeCloseTo(3.5 - 0.05, 1)
    expect(slope(half[0])).toBeCloseTo(2.7 / 14 / 0.23)
    addOpening(p, b.id, g.id, { kind: 'gap', x: 4.2, y: 3.5, angle: 0, width: 0.6, height: 2.2, sill: 0 })
    const more = banisterOf(b, g, st).rails.filter((r) => r.a.y < 4)
    expect(more).toHaveLength(2)
    expect([more[1].a.x, more[1].b.x]).toEqual([expect.closeTo(3.9), expect.closeTo(4.5)])
    // a door in it is as good as a wall
    g.openings[0].kind = 'door'
    expect(banisterOf(b, g, st).rails.filter((r) => r.a.y < 4)).toHaveLength(1)
  })

  it('turns the corner with them: level round a landing, and up from post to post', () => {
    const { b, g, st } = house([{ after: 6, dir: 'left', steps: 1 }])
    const each = 2.7 / 14
    const { rails, posts } = banisterOf(b, g, st)
    const level = rails.filter((r) => Math.abs(slope(r)) < 1e-6)
    // two sides of the landing are open, and it is seven steps up
    expect(level).toHaveLength(2)
    for (const r of level) expect(r.ya).toBeCloseTo(7 * each + RAIL)
    expect(rails.filter((r) => slope(r) > 0.1)).toHaveLength(4)
    // one post at the inside corner, for the rail that comes up to it and the one that goes on from it
    const inside = v(3 + 6 * 0.23, 3.55)
    const there = posts.filter((q) => dist(q.at, inside) < 0.01)
    expect(there).toHaveLength(1)
    expect(there[0].foot).toBe(0)
    expect(there[0].top).toBeGreaterThan(8 * each + RAIL)
  })

  it('goes round the outside of winders without a break', () => {
    const { b, g, st } = house([{ after: 2, dir: 'right', steps: 3 }])
    const { rails } = banisterOf(b, g, st)
    const outer = rails.filter((r) => r.a.y < 3.7 || r.a.x > 3 + 2 * 0.23 + 0.8)
    for (let i = 1; i < outer.length; i++) if (dist(outer[i - 1].b, outer[i].a) < 0.08) expect(outer[i].ya).toBeCloseTo(outer[i - 1].yb, 1)
    expect(Math.max(...rails.map((r) => r.yb))).toBeCloseTo(2.7 + RAIL)
  })

  it('stops at the ceiling where there is a wall on the floor above, or floor right over it', () => {
    const { p, b, g, up, st } = house()
    addWall(p, b.id, up.id, v(0, 3.5), v(10, 3.5))
    const [walled, open] = [0, 1].map((k) => banisterOf(b, g, st).rails.filter((r) => (r.a.y < 4 ? 0 : 1) === k)[0])
    expect(walled.yb).toBeCloseTo(2.38)
    expect(open.yb).toBeCloseTo(2.7 + RAIL)
    // the spindles go on, up to the ceiling, as long as there is a gap to fall through
    const mine = banisterOf(b, g, st).spindles.filter((s) => s.at.y < 4)
    expect(Math.max(...mine.map((s) => s.top))).toBeCloseTo(2.38)
    expect(mine[mine.length - 1].at.x).toBeGreaterThan(walled.b.x + 0.5)
    const none = banisterOf(b, g, { ...st, cut: 'none' })
    for (const x of [...none.spindles, ...none.posts]) expect(x.top).toBeLessThan(2.4 + 0.07)
  })

  it('can be done without', () => {
    const { b, g, st } = house()
    expect(banisterOf(b, g, { ...st, noBanister: true })).toEqual({ rails: [], spindles: [], posts: [] })
    expect(guardOf(b, g, { ...st, noGuard: true })).toEqual({ rails: [], spindles: [], posts: [] })
  })
})

describe('the rail upstairs', () => {
  it('is round three sides of the opening, and never across the top of the stairs', () => {
    const { b, g, st } = house()
    const { rails } = guardOf(b, g, st)
    const head = layOf(b, g, st).head
    expect(rails).toHaveLength(3)
    for (const r of rails) {
      expect([r.ya, r.yb]).toEqual([RAIL, RAIL])
      const mid = v((r.a.x + r.b.x) / 2, (r.a.y + r.b.y) / 2)
      expect(dist(mid, head)).toBeGreaterThan(0.45)
    }
    // the way off the stairs is as wide as they are
    const well = wellOf(b, g, st)!
    const ways = well.map((a, i) => steppedOver(layOf(b, g, st), 0.9, a, well[(i + 1) % 4])).filter(Boolean)
    expect(ways).toEqual([[expect.closeTo(0), expect.closeTo(0.9)]])
  })

  it('is left off where there is a wall, and where the floor does not come up to it', () => {
    const { p, b, g, up, st } = house()
    addWall(p, b.id, up.id, v(0, 3.5), v(10, 3.5))
    expect(guardOf(b, g, st).rails).toHaveLength(2)
    // the room upstairs is only on the far side of them, and has no wall of its own
    up.walls = []
    up.rooms = [{ ...up.rooms[0], poly: rectPoly(v(0, 4.45), v(10, 8)), open: true }]
    const { rails } = guardOf(b, g, st)
    expect(rails).toHaveLength(1)
    expect(rails[0].a.y).toBeCloseTo(4.45 + 0.035)
  })

  it('goes all round one that is wider than the stairs, leaving the way off them clear', () => {
    const { b, g, st } = house()
    const well = wellOf(b, g, st)!
    const side = well.findIndex((a, i) => a.y > 4.4 && well[(i + 1) % 4].y > 4.4)
    const mine: Stair = { ...st, cut: pulledCut(b, g, st, well, side, 0.6) }
    const { rails } = guardOf(b, g, mine)
    expect(rails).toHaveLength(4)
    // beside the top step, for as much of that end as is not stepped over
    const head = layOf(b, g, st).head
    const beside = rails.find((r) => Math.abs(r.a.x - head.x) < 0.05 && Math.abs(r.b.x - head.x) < 0.05)!
    expect(dist(beside.a, beside.b)).toBeCloseTo(0.6)
  })
})

describe('getting about on them', () => {
  const at = (p: Project, b: Building, x: number, y: number) => standingAt(p, x + b.origin.x, y + b.origin.y, b.id)
  it('has floor over a turn at the foot of them, and none over the flight', () => {
    const { p, b, g, up } = house([{ after: 3, dir: 'left', steps: 1 }])
    const turn = v(3 + 3 * 0.23 + 0.45, 4)
    expect(at(p, b, turn.x, turn.y).some((s) => s.levelId === up.id && Math.abs(s.y - 2.7) < 1e-6)).toBe(true)
    // on it, there is the ceiling to mind
    expect(at(p, b, turn.x, turn.y).find((s) => s.rise)?.head).toBeCloseTo(2.4 - (4 * 2.7) / 14)
    const flight = v(turn.x, 2.6)
    expect(at(p, b, flight.x, flight.y).some((s) => Math.abs(s.y - 2.7) < 1e-6)).toBe(false)
    expect(at(p, b, flight.x, flight.y).find((s) => s.rise)?.head).toBeUndefined()
    expect(g.stairs).toHaveLength(1)
  })

  it('goes no further up than there is room to crawl, with the floor above left whole', () => {
    const { p, b, st } = house()
    st.cut = 'none'
    expect(at(p, b, 3.1, 4).some((s) => s.rise)).toBe(true)
    expect(at(p, b, 3 + 11.5 * 0.23, 4).some((s) => s.rise)).toBe(false)
    expect(at(p, b, 3 + 11.5 * 0.23, 4).some((s) => Math.abs(s.y - 2.7) < 1e-6)).toBe(true)
  })
})
