import { produce } from 'immer'
import { beforeAll, describe, expect, it } from 'vitest'
import { headAt } from '../geom/attic'
import { levelWalls, pointInPoly, rectPoly, v } from '../geom/geom'
import { defaultRoof } from '../geom/roof'
import { wellOf } from '../geom/stairs'
import { settleAttics } from './attic'
import { alongIt, bodyFrom, goesWith, isClear, landing, stoodOn, swung, wallSide, type How, type Spot } from './landing'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from './library'
import { addAsset, addLevel, addRoom, addStair, addWall, newProject } from './ops'
import { footprint, looksAlong } from './stand'
import type { Asset, ID, Project, Vec2 } from './types'

beforeAll(async () => {
  await loadShelf()
})

const HALF = 0.11
const turned = (a: { angle: number }) => Math.round((a.angle * 180) / Math.PI)
const thing = (id: string) => shelfNow().get(id) as LibThing & { spec: ModelSpec }

/** One room, 6 by 4 metres unless it is said to be otherwise, with outside walls round it. */
function room(w = 6, d = 4) {
  const p = newProject('t')
  const b = p.buildings[0]
  const l = b.levels[0]
  const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(w, d)), 'living', 'Room')!
  return { p, b, l, r, on: { buildingId: b.id, levelId: l.id } }
}
/** Put one of the shelf's own on the job where a place is tapped for it. */
function put(p: Project, id: string, at: Partial<Spot> & Vec2, how: How = {}): Asset {
  const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
  const t = thing(id)
  const to = landing(p, bodyFrom(t), { buildingId: b.id, levelId: l.id, ...at }, how)
  if (!to) throw new Error(`nowhere for ${id}`)
  const { name, category, ...rest } = assetFrom(t)
  return addAsset(p, { buildingId: b.id, levelId: l.id, x: to.x, y: to.y, h: to.h, angle: to.angle }, name, category, rest)
}
/** Whether two things are in the same place, by more than a hair. */
function clash(a: Asset, b: Asset): boolean {
  if (Math.min(a.h + a.ht, b.h + b.ht) - Math.max(a.h, b.h) < 0.02) return false
  const [p, q] = [footprint(a), footprint(b)]
  return [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2].every((t) => {
    const [m, n] = [p, q].map((k) => k.map((o) => o.x * Math.cos(t) + o.y * Math.sin(t)))
    return Math.min(Math.max(...m), Math.max(...n)) - Math.max(Math.min(...m), Math.min(...n)) > 0.008
  })
}
const inside = (a: Asset, w: number, d: number, by = HALF) => footprint(a).every((q) => q.x > by - 0.002 && q.x < w - by + 0.002 && q.y > by - 0.002 && q.y < d - by + 0.002)

describe('against a wall', () => {
  it('goes with its back to the wall that was tapped near, and looks into the room, whichever of the four it is', () => {
    const { p } = room()
    for (const [x, y, sees, out] of [[3, 0.4, [0, 1], 0], [5.7, 2, [-1, 0], 90], [3, 3.6, [0, -1], 180], [0.4, 2, [1, 0], -90]] as const) {
      const a = put(p, 'wardrobe-2', { x, y })
      const at = looksAlong(a)
      expect([Math.round(at.x) + 0, Math.round(at.y) + 0]).toEqual(sees)
      expect(turned(a)).toBe(out)
      expect(inside(a, 6, 4)).toBe(true)
      // its back is on the face of the wall
      const back = footprint(a).slice(0, 2)
      expect(Math.min(...back.map((q) => Math.min(q.x, 6 - q.x, q.y, 4 - q.y)))).toBeCloseTo(HALF, 2)
      p.assets = []
    }
  })

  it('does so against a wall at a slant', () => {
    const p = newProject('t')
    const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
    const poly = [v(0, 0), v(4, 0), v(6, 2), v(6, 5), v(0, 5)]
    addRoom(p, b.id, l.id, poly, 'living', 'Bay')
    const a = put(p, 'sideboard', { x: 4.7, y: 1.3 })
    expect(turned(a)).toBe(45)
    expect(footprint(a).every((q) => pointInPoly(q, poly))).toBe(true)
  })

  it('is against a partition as far out as that is thick, and on either side of it', () => {
    const { p, b, l } = room()
    addWall(p, b.id, l.id, v(3, 0), v(3, 4))
    const [left, right] = [put(p, 'chest-3', { x: 2.7, y: 2 }), put(p, 'chest-3', { x: 3.3, y: 2 })]
    expect([turned(left), turned(right)]).toEqual([90, -90])
    expect(left.x).toBeCloseTo(3 - 0.05 - 0.21, 3)
    expect(right.x).toBeCloseTo(3 + 0.05 + 0.21, 3)
  })

  it('stays where it was tapped in the middle of a room, the way round of the last one', () => {
    const { p } = room(8, 8)
    expect(put(p, 'dining-table', { x: 4.02, y: 3.98 })).toMatchObject({ x: 4, y: 4, angle: 0, h: 0 })
    expect(turned(put(p, 'sofa-3', { x: 3, y: 6 }, { turn: Math.PI / 2 }))).toBe(90)
  })

  it('is square with the walls of a room that is not square with the page, where nothing has been said', () => {
    const p = newProject('t')
    const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
    const [c, s] = [Math.cos(0.4), Math.sin(0.4)]
    addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(9, 9)).map((q) => v(q.x * c - q.y * s, q.x * s + q.y * c)), 'living', 'Room')
    const at = v(4.5 * c - 4.5 * s, 4.5 * s + 4.5 * c)
    expect(put(p, 'dining-table', at).angle).toBeCloseTo(0.4, 6)
  })

  it('goes right into a corner that is near, and never through the wall that is there', () => {
    const { p } = room()
    const a = put(p, 'wardrobe-2', { x: 0.5, y: 0.3 })
    expect(inside(a, 6, 4)).toBe(true)
    const [x, y] = [Math.min(...footprint(a).map((q) => q.x)), Math.min(...footprint(a).map((q) => q.y))]
    expect([x, y].map((n) => Math.round(n * 100) / 100)).toEqual([0.11, 0.11])
  })

  it('lies along the sofa that it is put before, whichever way round the last thing went in', () => {
    const { p } = room(6, 5)
    const sofa = put(p, 'sofa-3', { x: 3, y: 4.6 })
    expect(turned(sofa)).toBe(180)
    const table = put(p, 'coffee-table', { x: 3, y: 3.3 }, { turn: -Math.PI / 2 })
    expect(turned(table) % 180).toBe(0)
    // turned by hand before it goes in, it is crosswise, for that was asked for
    p.assets.pop()
    expect(Math.abs(turned(put(p, 'coffee-table', { x: 3, y: 3.3 }, { turn: 0, quarter: 1 })))).toBe(90)
    // and a dining table at the other end of the room has nothing to do with it
    expect(turned(put(p, 'dining-table', { x: 3, y: 1.6 }, { turn: Math.PI / 2 }))).toBe(90)
  })

  it('leaves a doorway clear, and a window behind what is tall', () => {
    const { p, l } = room()
    l.openings.push({ id: 'door', kind: 'door', x: 3, y: 0, angle: 0, width: 0.9, height: 2.05, sill: 0 })
    l.openings.push({ id: 'win', kind: 'window', x: 3, y: 4, angle: 0, width: 1.6, height: 1.2, sill: 0.9 })
    const across = (a: Asset): [number, number] => [Math.min(...footprint(a).map((q) => q.x)), Math.max(...footprint(a).map((q) => q.x))]
    const [w0, w1] = across(put(p, 'wardrobe-2', { x: 3.4, y: 0.4 }))
    expect(w0 >= 3.449 || w1 <= 2.551).toBe(true)
    const [t0, t1] = across(put(p, 'wardrobe-2', { x: 2.6, y: 3.6 }))
    expect(t0 >= 3.79 || t1 <= 2.21).toBe(true)
    // a desk goes under one
    expect(put(p, 'desk-1200', { x: 3, y: 3.6 }).x).toBeCloseTo(3, 2)
  })

  it('goes on another wall, or out on the floor, where there is no room for it', () => {
    const { p } = room(1.5, 5)
    // a sofa of more than two metres does not go across a passage of 1.5
    const a = put(p, 'sofa-3', { x: 0.75, y: 0.5 })
    expect(Math.abs(turned(a))).toBe(90)
    expect(inside(a, 1.5, 5)).toBe(true)
  })

  it('is in among the other things sooner than in the wall, where there is no room for it at all', () => {
    const { p } = room(2.3, 2.8)
    put(p, 'pupil-table', { x: 0.7, y: 1.4 })
    for (const y of [0.9, 1.1, 1.3]) put(p, 'salt-lamp', { x: 2.15, y })
    expect(inside(put(p, 'high-table', { x: 2.1, y: 1.1 }), 2.3, 2.8)).toBe(true)
  })

  it('goes beside what stands askew when it is that which was tapped', () => {
    const { p } = room()
    const rail = put(p, 'clothes-rail', { x: 3, y: 2 }, { turn: 0.35 })
    const bin = put(p, 'clinical-waste-bin', { x: 3, y: 2 })
    expect(clash(rail, bin)).toBe(false)
    expect(Math.hypot(bin.x - 3, bin.y - 2)).toBeLessThan(0.7)
  })

  it('puts a car lengthways in a garage, whichever way round the last one was', () => {
    const { p } = room(3, 6)
    const car = [...shelfNow().values()].find((t): t is LibThing & { spec: ModelSpec } => t.group === 'Vehicles' && t.spec.t === 'model' && t.spec.d > 4 && t.spec.w < 2.2)!
    const a = put(p, car.id, { x: 1.5, y: 3 }, { turn: Math.PI / 2 })
    expect(inside(a, 3, 6)).toBe(true)
  })
})

describe('in a row', () => {
  it('goes edge to edge with the one beside it, all along the wall', () => {
    const { p } = room()
    const row = [0.5, 1.15, 1.7, 2.35, 2.9].map((x) => put(p, 'kitchen-base-600', { x, y: 0.5 }))
    expect(row.map((a) => a.x)).toEqual([0.41, 1.01, 1.61, 2.21, 2.81])
    expect(new Set(row.map((a) => a.y)).size).toBe(1)
  })

  it('goes on round the corner', () => {
    const { p } = room(3, 4)
    for (const x of [0.4, 1, 1.6, 2.2]) put(p, 'kitchen-base-600', { x, y: 0.5 })
    // there is no room for another along that wall, though that is the one that was tapped by
    for (const [y, from] of [[0.4, 0.71], [1.5, 1.31]]) {
      const next = put(p, 'kitchen-base-600', { x: 2.6, y })
      expect(turned(next)).toBe(90)
      // clear of the row along the other wall, and hard up to it
      expect(Math.min(...footprint(next).map((q) => q.y))).toBeCloseTo(from, 2)
    }
    for (const a of p.assets) for (const b of p.assets) if (a !== b) expect(clash(a, b)).toBe(false)
  })

  it('puts what is made for a corner into the corner', () => {
    for (const [id, x, y, sees] of [['kitchen-base-corner', 0.6, 0.6, 0], ['kitchen-base-corner', 5.4, 0.6, 90], ['kitchen-base-corner', 5.4, 3.5, 180], ['desk-corner-right', 5, 0.7, 0], ['corner-sofa-left', 1.5, 1.2, 0], ['bath-corner', 0.7, 3.4, -90]] as const) {
      const { p } = room()
      const a = put(p, id, { x, y })
      expect([id, turned(a), inside(a, 6, 4)]).toEqual([id, sees, true])
      const pts = footprint(a)
      expect(Math.min(...pts.map((q) => Math.min(q.x, 6 - q.x)))).toBeCloseTo(HALF, 2)
      expect(Math.min(...pts.map((q) => Math.min(q.y, 4 - q.y)))).toBeCloseTo(HALF, 2)
    }
  })

  it('puts a table before a corner sofa, in the crook of it', () => {
    const { p } = room()
    put(p, 'corner-sofa-left', { x: 1.5, y: 1.2 })
    const t = put(p, 'coffee-table-square', { x: 1.9, y: 1.65 })
    expect(Math.hypot(t.x - 1.9, t.y - 1.65)).toBeLessThan(0.35)
  })

  it('stands desks side by side and back to back out on the floor', () => {
    const { p } = room(12, 12)
    const a = put(p, 'desk-1600', { x: 5, y: 5 })
    const b = put(p, 'desk-1600', { x: 6.7, y: 5.1 })
    expect([b.x - a.x, b.y - a.y].map((n) => Math.round(n * 1000) / 1000)).toEqual([1.6, 0])
    const c = put(p, 'desk-1600', { x: 5.1, y: 4.1 }, { turn: Math.PI })
    expect([c.x - a.x, c.y - a.y].map((n) => Math.round(n * 1000) / 1000 + 0)).toEqual([0, -0.8])
  })

  it('joins the bays of racking', () => {
    const { p } = room(20, 20)
    const a = put(p, 'racking-2700-first', { x: 5, y: 10 })
    const b = put(p, 'racking-2700-next', { x: 7.9, y: 10.1 })
    expect(b.x - a.x).toBeCloseTo((a.w + b.w) / 2, 3)
    expect(b.y).toBe(a.y)
  })

  it('goes over what is in the way of nothing: a rug is under a table, and a wall cupboard over a worktop', () => {
    const { p } = room()
    const rug = put(p, 'rug-large', { x: 3, y: 2 })
    expect(put(p, 'dining-table', { x: 3, y: 2 })).toMatchObject({ x: 3, y: 2 })
    expect(rug).toMatchObject({ x: 3, y: 2, h: 0 })
    const base = put(p, 'kitchen-base-600', { x: 1.4, y: 0.4 })
    const over = put(p, 'kitchen-wall-600', { x: 1.45, y: 0.3 })
    expect(over.h).toBe(1.4)
    expect(Math.abs(over.x - base.x)).toBeLessThan(0.11)
    // the next one of them is up to the first
    expect(put(p, 'kitchen-wall-600', { x: 2.2, y: 0.3 }).x - over.x).toBeCloseTo(0.6, 3)
  })
})

describe('up to a table', () => {
  it('seats a chair at each place along the sides, facing the table and a little way in under it', () => {
    const { p } = room(8, 8)
    const t = put(p, 'dining-table', { x: 4, y: 4 })
    const seats = [v(3.6, 3.2), v(4.5, 3.3), v(3.5, 4.8), v(4.4, 4.7), v(2.9, 4), v(5.1, 4)].map((at) => put(p, 'dining-chair', at))
    for (const a of seats) {
      const see = looksAlong(a)
      // it looks at the table
      expect((t.x - a.x) * see.x + (t.y - a.y) * see.y).toBeGreaterThan(0.4)
    }
    for (const a of seats) for (const b of seats) if (a !== b) expect(clash(a, b)).toBe(false)
    expect(seats.map(turned)).toEqual([0, 0, 180, 180, -90, 90])
    expect(seats[0].x - t.x).toBeCloseTo(-(seats[1].x - t.x), 3)
  })

  it('goes all round a round one', () => {
    const { p } = room(8, 8)
    const t = put(p, 'dining-table-round', { x: 4, y: 4 })
    const seats = [v(4, 3), v(5, 4), v(4, 5), v(3, 4)].map((at) => put(p, 'dining-chair', at))
    for (const a of seats) {
      const see = looksAlong(a)
      const far = Math.hypot(t.x - a.x, t.y - a.y)
      expect(far).toBeCloseTo(0.6 + a.d / 2 - 0.15, 2)
      expect(((t.x - a.x) * see.x + (t.y - a.y) * see.y) / far).toBeCloseTo(1, 4)
    }
  })

  it('goes to the side of a desk that is sat at, though the desk itself was tapped', () => {
    const { p } = room()
    const desk = put(p, 'desk-1600', { x: 3, y: 0.5 })
    const chair = put(p, 'office-chair', { x: 3.1, y: 0.3, on: desk.id })
    expect(turned(chair)).toBe(180)
    expect(chair.y).toBeGreaterThan(desk.y + 0.4)
    expect(chair.x).toBeCloseTo(3, 1)
  })

  it('is against the wall where no table is near', () => {
    const { p } = room()
    put(p, 'dining-table', { x: 3, y: 2 })
    expect(turned(put(p, 'dining-chair', { x: 0.3, y: 0.9 }))).toBe(-90)
  })
})

describe('on top of something', () => {
  it('stands a lamp on the table that was tapped, as high as the top of it, and the way round of it', () => {
    const { p } = room()
    const t = put(p, 'sideboard', { x: 5.7, y: 2 })
    const lamp = put(p, 'table-lamp', { x: 5.7, y: 2.3 })
    expect(lamp.h).toBeCloseTo(t.ht, 1)
    expect(turned(lamp)).toBe(turned(t))
  })

  it('keeps it on the top, and clear of what is there', () => {
    const { p } = room()
    const t = put(p, 'desk-1600', { x: 3, y: 0.5 })
    const screens = [2.3, 3, 3.7, 3.1].map((x) => put(p, 'monitor', { x, y: 0.35 }))
    for (const a of screens) {
      expect(a.h).toBeCloseTo(0.73, 2)
      expect(footprint(a).every((q) => q.x > t.x - 0.801 && q.x < t.x + 0.801 && q.y > t.y - 0.401 && q.y < t.y + 0.401)).toBe(true)
    }
    expect(clash(screens[0], screens[1]) || clash(screens[1], screens[2]) || clash(screens[0], screens[2])).toBe(false)
  })

  it('is on the bench and not on the screen along the middle of it', () => {
    const { p } = room(8, 8)
    put(p, 'desk-bench-4', { x: 4, y: 4 })
    const a = put(p, 'laptop', { x: 3.4, y: 4 })
    expect(a.h).toBeLessThan(0.76)
    expect(Math.abs(a.y - 4)).toBeGreaterThan(a.d / 2)
  })

  it('stands on the floor where there is nothing for it to stand on', () => {
    const { p } = room()
    expect(put(p, 'table-lamp', { x: 3, y: 2 }).h).toBe(0)
  })

  it('goes with what it is on, and with what that is on', () => {
    const { p } = room()
    const t = put(p, 'desk-1600', { x: 3, y: 0.5 })
    const a = put(p, 'laptop', { x: 2.6, y: 0.5 })
    put(p, 'laptop', { x: 5, y: 3.5 })
    expect(stoodOn(p, t.id).map((x) => x.id)).toEqual([a.id])
    const to = goesWith(t, { x: 1, y: 3, angle: Math.PI / 2 }, a)
    // 400 mm to the left of its middle as it was, and so 400 up the page from it now
    expect(to.x).toBeCloseTo(1 - (a.y - t.y), 3)
    expect(to.y).toBeCloseTo(3 + (a.x - t.x), 3)
  })
})

describe('into what has a place for it', () => {
  /** How much of one thing is outside of another, on each side of it and in front. */
  const out = (a: Asset, of: Asset) => {
    const q = footprint(a).map((o) => ({ x: (o.x - of.x) * Math.cos(of.angle) + (o.y - of.y) * Math.sin(of.angle), y: (o.y - of.y) * Math.cos(of.angle) - (o.x - of.x) * Math.sin(of.angle) }))
    return { side: Math.max(...q.map((o) => Math.abs(o.x))) - of.w / 2, front: Math.max(...q.map((o) => o.y)) - of.d / 2, back: -of.d / 2 - Math.min(...q.map((o) => o.y)) }
  }

  it('puts an oven in the unit for one, low or high, whichever of the walls that is on', () => {
    for (const [x, y] of [[3, 0.4], [5.7, 2], [3, 3.6], [0.4, 2]]) {
      const { p } = room()
      const low = put(p, 'kitchen-base-oven', { x, y })
      const oven = put(p, 'oven', { x: low.x + 0.05, y: low.y - 0.1 })
      expect(turned(oven)).toBe(turned(low))
      expect(oven.h).toBeCloseTo(0.255, 2)
      expect(Math.hypot(oven.x - low.x, oven.y - low.y)).toBeLessThan(0.02)
      const by = out(oven, low)
      expect([by.side <= 0, by.back <= 0, by.front < 0.04]).toEqual([true, true, true])
      // and it goes where the unit goes, being in it
      expect(stoodOn(p, low.id).map((a) => a.id)).toEqual([oven.id])
    }
    const { p } = room()
    const tall = put(p, 'kitchen-tall-oven', { x: 3, y: 0.4 })
    expect(put(p, 'oven', { x: 3, y: 0.4 })).toMatchObject({ x: tall.x, h: 0.73 })
  })

  it('puts a microwave in a housing, a hob on the worktop and a sink in it, and drawers and a bin in under a desk', () => {
    const { p } = room(8, 5)
    const tall = put(p, 'kitchen-tall-oven', { x: 1, y: 0.4 })
    const micro = put(p, 'microwave', { x: 1, y: 0.4 })
    expect(micro).toMatchObject({ x: tall.x, h: 0.73 })
    expect(out(micro, tall).front).toBeCloseTo(0, 2)
    const base = put(p, 'kitchen-base-oven', { x: 2.5, y: 0.4 })
    put(p, 'oven', { x: 2.5, y: 0.4 })
    for (const id of ['hob-gas', 'sink-inset']) {
      const a = put(p, id, { x: 2.55, y: 0.52 })
      expect(a.h).toBeCloseTo(0.91, 2)
      // in the middle of it, wherever on it was tapped
      if (id === 'hob-gas') expect([a.x - base.x, a.y - base.y].map((n) => Math.abs(n) < 0.02)).toEqual([true, true])
    }
    const desk = put(p, 'desk-1600', { x: 6, y: 0.5 })
    const [drawers, bin] = [put(p, 'desk-pedestal', { x: 6.2, y: 0.5 }), put(p, 'waste-bin', { x: 5.7, y: 0.5 })]
    // one at each end, with room for a chair between them
    expect([drawers.h, bin.h]).toEqual([0, 0])
    expect(drawers.x).toBeGreaterThan(desk.x + 0.4)
    expect(bin.x).toBeLessThan(desk.x - 0.4)
    expect([drawers, bin].every((a) => out(a, desk).side < 0 && out(a, desk).front < 0.01)).toBe(true)
  })

  it('has one oven in a unit, and the next one beside it', () => {
    const { p } = room()
    const unit = put(p, 'kitchen-base-oven', { x: 3, y: 0.4 })
    put(p, 'oven', { x: 3, y: 0.4 })
    const next = put(p, 'oven', { x: 3, y: 0.4 })
    expect(Math.abs(next.x - unit.x)).toBeGreaterThan(0.55)
  })

  it('leaves alone what was never a place for it', () => {
    const { p } = room(8, 5)
    // a box under a table, an oven under a bed or in a chest of drawers: they go beside it
    for (const [host, id] of [['dining-table', 'storage-box'], ['bed-double', 'oven'], ['chest-5', 'oven'], ['kitchen-tall-oven', 'side-table']]) {
      const a = put(p, host, { x: 4, y: 2.5 })
      const b = put(p, id, { x: 4.1, y: 2.5 })
      expect(clash(a, b), `${id} at ${host}`).toBe(false)
      p.assets = []
    }
  })

  it('fills a bay of racking from the bottom, two to each pair of beams, and on the highest as well', () => {
    const { p, l } = room(8, 6)
    l.height = 6
    const bay = put(p, 'racking-2700-first', { x: 4, y: 0.5 })
    const loads = [0, 1, 2, 3, 4, 5].map((i) => put(p, 'pallet-boxes', { x: 3.4 + (i % 2) * 1.2, y: 0.5 }))
    expect(loads.map((a) => Math.round(a.h * 10) / 10)).toEqual([0, 0, 1.6, 1.6, 3.1, 3.1])
    expect(loads.every((a, i) => out(a, bay).side < 0 && loads.every((b, k) => k === i || !clash(a, b)))).toBe(true)
    // and when it is full, on the floor in front of it
    expect(clash(put(p, 'pallet-boxes', { x: 4, y: 0.5 }), bay)).toBe(false)
  })

  it('is not left hanging between two bars, nor lying on one', () => {
    const { p, l } = room(8, 6)
    l.height = 6
    // on the floor by a chair whose arms it was tapped between, and not between those
    const chair = put(p, 'meeting-chair', { x: 2, y: 2 })
    expect(put(p, 'conference-phone', { x: 2, y: 2.05, on: chair.id, up: 0.6, surface: 'wall' }).h).toBe(0)
    // two beams have a pallet on them, and a waste paper bin goes through between them
    const bay = put(p, 'racking-2700-first', { x: 5, y: 5.4 })
    const [pallet, bin] = ['pallet-boxes', 'waste-bin'].map((id) => put(p, id, { x: 5, y: 5.4, on: bay.id, up: 1.7, surface: 'wall' }))
    expect(pallet.h).toBeCloseTo(1.6, 1)
    expect(bin.h).toBe(0)
  })

  it('goes on the shelf that was tapped in 3D, and else on the handiest', () => {
    const { p } = room()
    const shelves = put(p, 'shelving-boltless', { x: 3, y: 0.4 })
    const at = (up?: number) => put(p, 'radio', { x: 3, y: 0.4, on: shelves.id, up })
    expect(at(0.25).h).toBeCloseTo(0.14, 1)
    expect(at(0.7).h).toBeCloseTo(0.54, 1)
    expect(at().h).toBeCloseTo(0.94, 1)
  })

  it('is let into a greenhouse, which has a door', () => {
    const { p } = room(8, 8)
    const g = put(p, 'greenhouse', { x: 4, y: 4 })
    const a = put(p, 'plant-snake', { x: 4.3, y: 4 })
    expect(isClear(p, bodyFrom(thing('plant-snake')), a, new Set([a.id, g.id]))).toBe(true)
    const by = out(a, g)
    expect([by.side < 0, by.front < 0, by.back < 0]).toEqual([true, true, true])
  })
})

describe('under a ceiling', () => {
  /** A bungalow with a roof over it that comes down to the floor of its loft along the two long sides. */
  function loft() {
    const { p } = room(9, 7)
    const q = settleAttics(produce(p, (d) => void (d.buildings[0].roof = { ...defaultRoof('gable'), pitch: 38 })), p)
    const b = q.buildings[0]
    const l = b.levels.find((x) => x.attic)!
    const on = (id: string, at: Partial<Spot> & Vec2, how: How = {}) => {
      const to = landing(q, bodyFrom(thing(id)), { buildingId: b.id, levelId: l.id, ...at }, how)
      return to && ({ ...to, w: thing(id).spec.w, d: thing(id).spec.d, ht: thing(id).spec.ht } as Asset)
    }
    const under = (a: Asset) => Math.min(...footprint(a).map((c) => headAt(b, l, c))) - a.h - a.ht
    return { q, b, l, on, under }
  }

  it('stands under the slope of a roof only as far in as there is the height for it, and looks out from there', () => {
    const { on, under } = loft()
    for (const id of ['wardrobe-1', 'bed-double', 'desk-1600', 'storage-box', 'armchair'])
      for (const [x, y] of [[0.3, 0.3], [0.3, 1.2], [4, 0.2], [4, 1.5], [8.8, 6.7], [5, 6.6], [2, 5]]) {
        const a = on(id, { x, y })!
        expect(under(a), `${id} at ${x},${y}`).toBeGreaterThan(-0.03)
        // what has its back to nothing else has it to the eaves
        if (x > 2 && x < 8 && (y < 0.5 || y > 6.5) && id !== 'storage-box') expect(looksAlong(a).y, id).toBeCloseTo(y < 3 ? 1 : -1, 2)
      }
    // what is low goes a good deal further in than what is tall
    expect(on('storage-box', { x: 4, y: 0.2 })!.y).toBeLessThan(on('wardrobe-1', { x: 4, y: 0.2 })!.y - 1)
  })

  it('stays under it while it is dragged about, and hangs on no wall that is not there', () => {
    const { on, under } = loft()
    for (let x = 0.4; x < 9; x += 0.8) for (let y = 0.2; y < 7; y += 0.8) expect(under(on('desk-1600', { x, y }, { held: true, turn: 0 })!), `${x},${y}`).toBeGreaterThan(-0.03)
    expect(on('picture-large', { x: 4, y: 0.4 })).toBeUndefined()
    const pic = on('picture-large', { x: 0.3, y: 2.2 })!
    expect(under(pic)).toBeGreaterThan(-0.03)
  })

  it('goes on a table only where it is not in the ceiling there', () => {
    const { p, l } = room()
    const desk = put(p, 'desk-1600', { x: 3, y: 0.5 })
    expect(put(p, 'table-lamp', { x: 2.5, y: 0.5 }).h).toBeCloseTo(desk.ht, 1)
    p.assets = [desk]
    // in a loft with a metre to stand in, on the floor beside it
    l.height = 1.1
    expect(put(p, 'table-lamp', { x: 2.5, y: 0.5 }).h).toBe(0)
  })

  it('goes on racking only as high as the ceiling lets it, though the racking goes up through that', () => {
    const { p, l } = room(8, 6)
    const bay = put(p, 'racking-2700-first', { x: 4, y: 0.5 })
    expect(bay.ht).toBeGreaterThan(l.height)
    for (const id of ['pallet-boxes', 'storage-box', 'table-lamp'])
      for (const up of [undefined, 0.2, 1.7, bay.ht - 0.1, bay.ht]) {
        const a = put(p, id, { x: 4, y: 0.5, on: bay.id, up })
        expect(a.h + a.ht, `${id} at ${up}`).toBeLessThan(l.height + 0.03)
        p.assets = [bay]
      }
    // what there is the height for is on the beams that were tapped
    expect(put(p, 'pallet', { x: 4, y: 0.5, on: bay.id, up: 1.7 }).h).toBeCloseTo(1.6, 1)
  })
})

describe('end to end', () => {
  const garden = () => ({ ...room(3, 3), at: (x: number, y: number) => ({ x: 10 + x, y: 10 + y }) })

  it('goes on from the last hedge, fence or barrier in a line, from a tap that is only about there', () => {
    for (const id of ['hedge-1m', 'hedge-2m', 'hedge-low', 'fence-panel', 'hoarding', 'trellis', 'crash-barrier', 'guard-barrier', 'queue-barrier', 'conveyor', 'racking-2700-first', 'office-planter', 'flower-bed', 'glass-partition']) {
      const { p, at } = garden()
      const a = put(p, id, at(0, 0), { turn: 0 })
      const b = put(p, id, at(a.w + 0.3, 0.2), { turn: 0 })
      // right at the end of the last one, as somebody taps who thinks of where the next begins
      const c = put(p, id, at(a.w * 1.5 + 0.1, -0.15), { turn: 0 })
      for (const [x, n] of [[b, 1], [c, 2]] as const) {
        expect(x.x - a.x, id).toBeCloseTo(a.w * n, 2)
        expect(x.y - a.y, id).toBeCloseTo(0, 2)
        expect(turned(x), id).toBe(0)
      }
    }
  })

  it('goes on at a slant as well, and with one that is turned', () => {
    const { p, at } = garden()
    const a = put(p, 'fence-panel', at(0, 0), { turn: 0.5 })
    const b = put(p, 'fence-panel', at(3.5 * Math.cos(0.5) + 0.2, 3.5 * Math.sin(0.5)), { turn: 0 })
    expect(b.angle).toBeCloseTo(0.5, 6)
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(3.5, 2)
  })

  it('goes round the corner where the tap is round it, and leaves a gap that is meant', () => {
    const { p, at } = garden()
    put(p, 'hedge-2m', at(0, 0), { turn: 0 })
    const down = put(p, 'hedge-2m', at(0.8, 1.4), { turn: 0 })
    expect(Math.abs(turned(down))).toBe(90)
    // the outside of it is where the end of the first one is, and its own end is at the side of that
    expect(Math.max(...footprint(down).map((q) => q.x))).toBeCloseTo(11, 1)
    expect(Math.min(...footprint(down).map((q) => q.y))).toBeCloseTo(10.33, 1)
    // another row beside the first, and one beyond a gateway, are where they were asked for
    expect(put(p, 'hedge-2m', at(-0.4, -1.3), { turn: 0 })).toMatchObject({ angle: 0, y: 8.7 })
    expect(put(p, 'hedge-2m', at(-3.5, 0), { turn: 0 }).x).toBeCloseTo(6.5, 2)
  })

  it('has the bend of a conveyor on the end of a straight one, to the side that was tapped, and the next on the end of that', () => {
    const { p, at } = garden()
    const first = put(p, 'conveyor', at(0, 0), { turn: 0 })
    const bend = put(p, 'conveyor-bend', at(2.3, 0.5), { turn: 0 })
    // the way in to it is 400 mm to the one side of its middle, and the way out to the other
    expect(bend.x - bend.w / 2).toBeCloseTo(first.x + 1.5, 2)
    expect(bend.y).toBeCloseTo(first.y + 0.4, 2)
    const on = put(p, 'conveyor', at(2.7, 2.6), { turn: 0 })
    expect(Math.abs(turned(on))).toBe(90)
    expect(on.x).toBeCloseTo(bend.x + 0.4, 2)
    expect(on.y - 1.5).toBeCloseTo(bend.y + bend.d / 2, 2)
    // round the other way, it goes up the page
    p.assets.splice(1)
    const up = put(p, 'conveyor-bend', at(2.3, -0.5), { turn: 0 })
    expect(up.y).toBeCloseTo(first.y - 0.4, 2)
    // and it is turned from the one to the other, still on the end that it is on
    const other = swung(p, bodyFrom(thing('conveyor-bend')), up, 1)!
    expect(other.y).toBeCloseTo(first.y + 0.4, 2)
    expect(swung(p, bodyFrom(thing('conveyor-bend')), { ...up, ...other }, 1)).toMatchObject({ x: up.x, y: up.y })
  })

  it('leaves sofas, desks and pots where they were put', () => {
    const { p, at } = garden()
    for (const id of ['sofa-3', 'desk-1600', 'garden-bench', 'pot-large', 'dining-table']) {
      const a = put(p, id, at(0, 0), { turn: 0 })
      const b = put(p, id, at(a.w + 0.5, 0.2), { turn: 0 })
      expect(b, id).toMatchObject({ x: Math.round((10 + a.w + 0.5) * 20) / 20, y: 10.2 })
      p.assets = []
    }
  })
})

describe('stairs, and what there is outside upstairs', () => {
  /** A hall with a flight going up it, and a landing over that. */
  function flight() {
    const { p, b, l } = room(6, 5)
    addLevel(p, b.id)
    const up = b.levels.find((x) => x.id !== l.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(6, 5)), 'landing', 'Landing')
    addStair(p, b.id, l.id, { x: 1.2, y: 2.5, angle: 0, width: 0.9, going: 0.23, turns: [] })
    const well = { x0: 1.2, x1: 1.2 + 0.23 * 14, y0: 2.05, y1: 2.95 }
    const on = (id: string, at: Partial<Spot> & Vec2) => {
      const to = landing(p, bodyFrom(thing(id)), { buildingId: b.id, levelId: up.id, ...at })
      return to && { ...to, w: thing(id).spec.w, d: thing(id).spec.d }
    }
    return { p, b, l, up, well, on }
  }
  const off = (a: Parameters<typeof footprint>[0], w: { x0: number; x1: number; y0: number; y1: number }) => {
    const q = footprint(a)
    return Math.max(...q.map((o) => o.x)) < w.x0 + 0.01 || Math.min(...q.map((o) => o.x)) > w.x1 - 0.01 || Math.max(...q.map((o) => o.y)) < w.y0 + 0.01 || Math.min(...q.map((o) => o.y)) > w.y1 - 0.01
  }

  it('stands nothing on a flight of stairs, nor over the hole that it comes up through', () => {
    const { p, b, l, on, well } = flight()
    for (const id of ['console-table', 'plant-snake', 'armchair']) {
      expect(off(put(p, id, { x: 2, y: 2.5 }), well), id).toBe(true)
      p.assets = []
    }
    // up on the landing it is the opening in the floor that is kept clear, and that is over the upper steps
    const open = wellOf(b, l, l.stairs[0])!
    for (const id of ['console-table', 'plant-snake', 'armchair']) expect(off(on(id, { x: 3.8, y: 2.5 })!, { ...well, x0: Math.min(...open.map((q) => q.x)), x1: Math.max(...open.map((q) => q.x)) }), id).toBe(true)
  })

  it('puts what is low enough in under the top of them', () => {
    const { p } = flight()
    const low = put(p, 'storage-box', { x: 4, y: 2.5 })
    expect(Math.hypot(low.x - 4, low.y - 2.5)).toBeLessThan(0.1)
    expect(Math.hypot(...((a) => [a.x - 4, a.y - 2.5] as const)(put(p, 'wardrobe-2', { x: 4, y: 2.5 })))).toBeGreaterThan(0.5)
  })

  it('goes in the room behind the wall that was tapped from outside, where there is nothing out there to stand on', () => {
    const { p, on } = flight()
    const wc = on('wc', { x: 2, y: 5.12, surface: 'wall', out: v(0, 1), up: 1 })!
    expect(inside({ ...wc, ht: 1 } as Asset, 6, 5)).toBe(true)
    expect(turned(wc)).toBe(180)
    expect(wc.x).toBeCloseTo(2, 1)
    // further off there is no telling what was meant
    expect(on('wc', { x: 2, y: 7 })).toBeUndefined()
    expect(on('pendant-plug', { x: 2, y: 7 })).toBeUndefined()
    // down on the ground there is the ground, and a picture or a light goes on the outside of any wall
    expect(put(p, 'wheelie-bin', { x: 2, y: 5.6 }).y).toBeGreaterThan(5)
    expect(on('wall-lamp-plug', { x: 2, y: 5.12, surface: 'wall', out: v(0, 1), up: 1 })!.y).toBeGreaterThan(5)
  })

  it('stands on the flat roof of a lower storey, which is there to be stood on', () => {
    const { p, b, l, on } = flight()
    addRoom(p, b.id, l.id, rectPoly(v(6, 0), v(9, 5)), 'store', 'Extension')
    expect(on('garden-bench', { x: 7.5, y: 2.5 })).toMatchObject({ h: 0 })
  })
})

describe('on a wall, and overhead', () => {
  it('hangs at its own height on the wall that is nearest, from anywhere in the room', () => {
    const { p } = room()
    const a = put(p, 'tv-wall-55', { x: 3, y: 1.4 })
    expect(a.h).toBe(0.9)
    expect(turned(a)).toBe(0)
    expect(a.y).toBeCloseTo(HALF + a.d / 2, 2)
  })

  it('goes where it was tapped on the wall in 3D, if that is well away from its own height', () => {
    const { p } = room()
    const at = { surface: 'wall', out: v(0, 1), x: 2, y: 0 } as const
    expect(put(p, 'picture-small', { ...at, up: 1.5 }).h).toBe(1.35)
    expect(put(p, 'picture-small', { ...at, x: 3, up: 2.1 }).h).toBeCloseTo(1.9, 2)
    // a wall cupboard is for over a worktop, wherever the wall was tapped
    expect(put(p, 'kitchen-wall-600', { ...at, x: 4.5, up: 0.4 }).h).toBe(1.4)
  })

  it('is on the side of the wall that was tapped', () => {
    const { p, b, l } = room()
    addWall(p, b.id, l.id, v(3, 0), v(3, 4))
    const at = { surface: 'wall', up: 1.5, x: 3, y: 2 } as const
    expect([put(p, 'picture-small', { ...at, out: v(1, 0) }), put(p, 'picture-small', { ...at, out: v(-1, 0) })].map((a) => a.x > 3)).toEqual([true, false])
  })

  it('hangs curtains over the window', () => {
    const { p, l } = room()
    l.openings.push({ id: 'win', kind: 'window', x: 2.6, y: 0, angle: 0, width: 1.6, height: 1.2, sill: 0.9 })
    expect(put(p, 'curtains-1800', { x: 2.3, y: 0.5 }).x).toBeCloseTo(2.6, 3)
    // and nothing else
    const a = put(p, 'picture-medium', { x: 2.3, y: 0.5 })
    expect(a.x + a.w / 2 <= 1.801 || a.x - a.w / 2 >= 3.399).toBe(true)
  })

  it('hangs from the ceiling', () => {
    const { p, l } = room()
    const a = put(p, 'projector-ceiling', { x: 3.1, y: 2.1 })
    expect(a.h + a.ht).toBeCloseTo(l.height, 3)
    expect([a.x, a.y]).toEqual([3, 2])
  })
})

describe('being moved', () => {
  it('knows which side of it is to the wall', () => {
    const { p } = room()
    const a = put(p, 'bed-single', { x: 3, y: 0.8 })
    expect(wallSide(p, a)?.quarter).toBe(0)
    const to = landing(p, bodyFrom(thing('bed-single')), { buildingId: a.buildingId, levelId: a.levelId, x: 3, y: 0.6 }, { quarter: 1, not: new Set([a.id]) })!
    expect(turned(to)).toBe(90)
    expect(wallSide(p, { ...a, ...to })?.quarter).toBe(1)
    expect(to.y).toBeCloseTo(HALF + a.w / 2, 3)
  })

  it('is not in its own way, and goes to nothing in the middle of a room', () => {
    const { p } = room(8, 8)
    const a = put(p, 'sofa-3', { x: 4, y: 4 })
    const to = landing(p, bodyFrom(thing('sofa-3')), { buildingId: a.buildingId, levelId: a.levelId, x: 4.2, y: 4.1 }, { turn: a.angle, not: new Set([a.id]), held: true })
    expect(to).toMatchObject({ x: 4.2, y: 4.1, angle: 0 })
  })

  it('says where the next one along is', () => {
    expect(alongIt({ x: 1, y: 1, angle: 0 }, 0.6)).toEqual({ x: 1.6, y: 1 })
    const q = alongIt({ x: 1, y: 1, angle: Math.PI / 2 }, 0.6, 0.2)
    expect([q.x, q.y].map((n) => Math.round(n * 1000) / 1000)).toEqual([0.8, 1.6])
  })
})

describe('everything there is', () => {
  it('goes somewhere sensible, whatever it is and wherever it is tapped', () => {
    const { p, l } = room(14, 12)
    const wrong: string[] = []
    const walls = levelWalls(l)
    expect(walls.length).toBe(4)
    const spots: Vec2[] = [v(7, 0.4), v(0.4, 0.5), v(13.7, 6), v(7, 6), v(4, 11.8)]
    for (const t of shelfNow().values()) {
      if (t.spec.t !== 'model' || Math.max(t.spec.w, t.spec.d) > 10) continue
      for (const at of spots) {
        // six metres from any wall is no place for what hangs on one
        if (t.spec.stands === 'wall' && at.x === 7 && at.y === 6) {
          expect(() => put(p, t.id, at)).toThrow()
          continue
        }
        const a = put(p, t.id, at)
        const ok = footprint(a).every((q) => q.x > 0.1 && q.x < 13.9 && q.y > 0.1 && q.y < 11.9) && a.h >= 0 && [a.x, a.y, a.h, a.angle].every(Number.isFinite)
        if (!ok) wrong.push(`${t.id} at ${at.x},${at.y}: ${a.x},${a.y},${a.h} turned ${turned(a)}`)
        p.assets = []
      }
    }
    expect(wrong).toEqual([])
  })

  it('is somewhere, whatever it was tapped on in 3D and however high up that', () => {
    const { p } = room(14, 12)
    const wrong: string[] = []
    const tapped = ['meeting-chair', 'dining-set-4', 'desk', 'tv-unit-tall', 'hall-seat', 'meeting-table-high', 'table-football', 'fire-guard', 'clothes-airer', 'shop-rail-round', 'display-table', 'shop-trolley', 'booth', 'bar-counter', 'steel-sink', 'racking-2700-next', 'scaffold-tower', 'football-goal']
    for (const host of tapped) {
      const a = put(p, host, { x: 7, y: 6 })
      for (const id of ['conference-phone', 'waste-bin', 'packing-boxes'])
        for (const up of [0.1, 0.3, 0.5, 0.74, 1.1, 1.6].filter((n) => n < a.ht + 0.05))
          for (const [x, y] of [[0, 0], [0.3, 0.2], [-0.3, -0.2]]) {
            const to = put(p, id, { x: 7 + x * a.w, y: 6 + y * a.d, on: a.id, up, surface: 'wall' })
            if (![to.x, to.y, to.h, to.angle].every(Number.isFinite) || to.h < 0) wrong.push(`${id} on ${host} at ${up}: ${to.x},${to.y},${to.h}`)
            p.assets.pop()
          }
      p.assets = []
    }
    expect(wrong).toEqual([])
  })
})

export type { ID }
