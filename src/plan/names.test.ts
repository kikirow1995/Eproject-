import { describe, expect, it } from 'vitest'
import { pointInPoly } from '../geom/geom'
import { addRoom, newProject } from '../model/ops'
import type { Point, Room, Vec2 } from '../model/types'
import { equipAt, faceOut, letterAt, offWall, spanOf, standOff } from './marks'
import { kitBlots, kitSides, letterSides, onOrBy, placeName, roomNames, roughWidth, rowsOf, shorter, type Blot, type Lettering } from './names'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
/** Letters of 10 pixels at so many pixels to the metre. */
const at = (k: number): Lettering[] => [{ size: 10 / k, sub: 8 / k, wide: roughWidth }]
const spot = (x: number, y: number, r = 0.25, cost = 10): Blot => ({ of: {}, pts: [{ x, y }], r, cost })
const line = (...pts: Vec2[]): Blot => ({ of: {}, pts, r: 0.02, cost: 1 })
const room = (name: string, poly: Vec2[], more: Partial<Room> = {}): Room => ({ id: name, name, type: 'other', poly, ...more })

describe('where the name of a room is written', () => {
  it('goes in the middle of an empty room, with its size under it', () => {
    const n = placeName(box(0, 0, 4, 3), 'Lounge', '12.0 m²', at(60), [])!
    expect(n).toMatchObject({ lines: ['Lounge'], sub: '12.0 m²' })
    expect(n.x).toBeCloseTo(2)
    expect(n.y).toBeCloseTo(1.5)
  })

  it('keeps clear of a light in the middle, and of what is on the walls', () => {
    const blots = [spot(2, 1.5), spot(0.2, 1), spot(3.8, 1)]
    const [t] = at(60)
    const n = placeName(box(0, 0, 4, 3), 'Lounge', undefined, [t], blots)!
    const hw = t.wide('Lounge', t.size) / 2
    for (const b of blots) expect(Math.abs(b.pts[0].x - n.x) > hw + b.r || Math.abs(b.pts[0].y - n.y) > t.size * 0.56 + b.r).toBe(true)
  })

  it('goes between the cables where there is room between them', () => {
    const across = (y: number) => line({ x: 0, y }, { x: 6, y })
    const n = placeName(box(0, 0, 6, 4), 'Office', undefined, at(60), [across(2), across(2.1), across(1.9)])!
    expect(Math.abs(n.y - 2)).toBeGreaterThan(0.18)
  })

  it('is written over a cable sooner than over an item, where it cannot miss both', () => {
    const n = placeName(box(0, 0, 1.2, 1.6), 'Hall', undefined, at(40), [spot(0.6, 0.45, 0.35), line({ x: 0, y: 1.15 }, { x: 1.2, y: 1.15 })])!
    expect(n.y).toBeGreaterThan(0.8)
  })

  it('keeps clear of the single letters by switches and lights', () => {
    const letter: Blot = { of: {}, pts: box(1.62, 1.42, 1.78, 1.58), r: 0, closed: true, cost: 5 }
    const [t] = at(60)
    const n = placeName(box(0, 0, 4, 3), 'Cloakroom', undefined, [t], [letter])!
    expect(Math.abs(n.y - 1.5)).toBeGreaterThan(t.size * 0.56)
  })

  it('keeps off the stairs', () => {
    const stairs: Blot = { of: {}, pts: box(0, 0, 1, 4), r: 0, closed: true, cost: 8 }
    const n = placeName(box(0, 0, 2.4, 4), 'Hall', '9.6 m²', at(60), [stairs])!
    expect(n.x - roughWidth('9.6 m²', 8 / 60) / 2).toBeGreaterThan(0.95)
  })

  it('stays inside a room that turns a corner', () => {
    const l = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 1.2 }, { x: 1.2, y: 1.2 }, { x: 1.2, y: 6 }, { x: 0, y: 6 }]
    const [t] = at(60)
    const n = placeName(l, 'Landing', '13.0 m²', [t], [])!
    const hw = t.wide('Landing', t.size) / 2
    for (const x of [n.x - hw, n.x + hw]) for (const y of [n.y - t.size, n.y + t.size]) expect(pointInPoly({ x, y }, l)).toBe(true)
  })

  it('is written round a room built inside it, and not over that', () => {
    const [t] = at(60)
    for (const inner of [box(3, 2, 5, 4), box(1.5, 1, 6.5, 5), box(0, 0, 8, 3)]) {
      const n = placeName(box(0, 0, 8, 6), 'Barn', '40.0 m²', [t], [], undefined, [inner])!
      const hw = Math.max(t.wide('Barn', t.size), t.wide('40.0 m²', t.sub)) / 2
      for (const x of [n.x - hw, n.x, n.x + hw]) for (const y of [n.y - t.size / 2, n.y, n.y + t.size + t.sub]) {
        expect(pointInPoly({ x, y }, inner)).toBe(false)
        expect(pointInPoly({ x, y }, box(0, 0, 8, 6))).toBe(true)
      }
    }
  })

  it('takes two lines in a narrow room, then is shortened, and is left out when it cannot be read', () => {
    const narrow = box(0, 0, 1.2, 3)
    expect(placeName(narrow, 'Dining room', undefined, at(60), [])!.lines).toEqual(['Dining room'])
    expect(placeName(narrow, 'Dining room', undefined, at(45), [])!.lines).toEqual(['Dining', 'room'])
    expect(placeName(box(0, 0, 0.9, 0.9), 'Cupboard', undefined, at(35), [])!.lines).toEqual(['Cpd'])
    expect(placeName(narrow, 'Workshop', undefined, at(38), [])!.lines[0]).toMatch(/^Work.*…$/)
    expect(placeName(narrow, 'Workshop', undefined, at(10), [])).toBeNull()
  })

  it('is left out sooner than hide what the room is full of', () => {
    const full = [0.3, 0.9, 1.5].flatMap((x) => [0.3, 0.9, 1.5].map((y) => spot(x, y, 0.35)))
    expect(placeName(box(0, 0, 1.8, 1.8), 'Bathroom', undefined, at(30), full)).toBeNull()
    expect(placeName(box(0, 0, 1.8, 1.8), 'Bathroom', undefined, at(60), full.slice(0, 5))).not.toBeNull()
  })

  it('is written smaller before it is shortened, where there are smaller letters to choose from', () => {
    const [big] = at(35)
    const [small] = at(60)
    const n = placeName(box(0, 0, 1.2, 0.9), 'Cupboard', undefined, [big, small], [])!
    expect(n).toMatchObject({ lines: ['Cupboard'], t: small })
    expect(placeName(box(0, 0, 4, 3), 'Cupboard', undefined, [big, small], [])!.t).toBe(big)
  })

  it('leaves the size out before the name', () => {
    expect(placeName(box(0, 0, 2, 0.4), 'Porch', '0.8 m²', at(60), [])).toMatchObject({ lines: ['Porch'] })
    expect(placeName(box(0, 0, 2, 0.4), 'Porch', '0.8 m²', at(60), [])!.sub).toBeUndefined()
  })

  it('shortens names as they are on drawings', () => {
    expect(shorter('Bedroom 1')).toEqual(['Bed 1'])
    expect(shorter('Living room')).toEqual(['Living'])
    expect(shorter('Kitchen / diner')).toEqual(['Kitchen', 'Kit'])
    expect(shorter('Hall')).toEqual([])
  })

  it('does not hop about while something is moved through the room', () => {
    const poly = box(0, 0, 5, 4)
    const first = placeName(poly, 'Lounge', undefined, at(60), [spot(2.5, 2)])!
    // the light goes away: the middle is a little better now, but not enough to move for
    expect(placeName(poly, 'Lounge', undefined, at(60), [spot(4.8, 3.8)], first)).toMatchObject({ x: first.x, y: first.y })
    // something is put right on it
    const moved = placeName(poly, 'Lounge', undefined, at(60), [spot(first.x, first.y)], first)!
    expect(Math.hypot(moved.x - first.x, moved.y - first.y)).toBeGreaterThan(0.2)
  })
})

describe('the names of a storey', () => {
  const a = room('Lounge', box(0, 0, 4, 4))
  const b = room('Kitchen', box(4, 0, 8, 4))
  const light = spot(2, 2)

  it('are worked out again only for a room where something has changed', () => {
    const one = roomNames([a, b], () => undefined, at(60), [light], 1)
    const two = roomNames([a, b], () => undefined, at(60), [light, spot(6, 2)], 1)
    expect(two.get('Lounge')).toBe(one.get('Lounge'))
    expect(two.get('Kitchen')).not.toBe(one.get('Kitchen'))
    // zoomed far enough for it to come out differently
    expect(roomNames([a, b], () => undefined, at(30), [light], 2).get('Lounge')).not.toBe(one.get('Lounge'))
  })

  it('keep clear of one another where one space is inside another', () => {
    const inside = room('Dining', box(0.5, 0.5, 3.5, 3.5), { source: 'zone' })
    const names = roomNames([inside, a], () => undefined, at(60), [], 1)
    const [x, y] = [names.get('Lounge')!, names.get('Dining')!]
    expect(Math.abs(x.y - y.y) > 0.15 || Math.abs(x.x - y.x) > 0.6).toBe(true)
  })
})

describe('the letters by the items', () => {
  const p = newProject('House')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, box(0, 0, 4, 4), 'hall', 'Hall')
  const put = (id: string, kind: string, x: number, y: number, angle = 0) => ({ id, kind, x, y, angle, h: 1.2, buildingId: b.id, levelId: l.id, label: '' }) as Point
  const beside = { letter: () => ({ w: 0.12, h: 0.16 }) }
  const sides = (...items: Point[]) => letterSides(l, items, [], 0.14, beside)

  it('keep to the usual side while there is nothing there', () => {
    expect(sides(put('a', 'light', 2, 2), put('s', 'switch1', 2, 0, Math.PI / 2)).size).toBe(0)
  })

  it('go to another side of a light sooner than over what is beside it', () => {
    const light = put('a', 'light', 2, 2)
    const at = letterAt('light', 0, 0.14)
    const near = put('n', 'smoke', 2 + at.x + 0.06, 2 + at.y - 0.08)
    const to = sides(light, near).get('a')!
    expect(to).toBeGreaterThan(0)
    const now = letterAt('light', 0, 0.14, to)
    expect(Math.hypot(now.x - at.x, now.y - at.y)).toBeGreaterThan(0.2)
    // and out of a wall
    expect(sides(put('b', 'light', 3.72, 2)).get('b')).toBeGreaterThan(1)
  })

  it('go along the wall from a switch with something in front of it, and are clear of the wall there', () => {
    const s = put('s', 'switch2', 2, 0, Math.PI / 2)
    const far = 0.14 * standOff('switch2', Math.PI / 2) + faceOut(l, s)
    const to = sides(s, put('n', 'smoke', 2, far + letterAt('switch2', Math.PI / 2, 0.14).y + 0.05)).get('s')!
    expect([1, 2]).toContain(to)
    expect(letterAt('switch2', Math.PI / 2, 1, to)).toMatchObject({ dominantBaseline: 'middle' })
    expect(Math.abs(letterAt('switch2', Math.PI / 2, 1, to).y)).toBeLessThan(0.01)
    // on a wall up and down the sheet they are over it or under it, and start from the wall
    expect(letterAt('switch2', 0, 1, 1)).toMatchObject({ textAnchor: 'start', x: -0.6 })
    expect(letterAt('switch2', Math.PI, 1, 1)).toMatchObject({ textAnchor: 'end', x: 0.6 })
  })

  it('keep out of a wide box, and not only out of the middle of it', () => {
    const [w] = spanOf('shower')!
    expect(w).toBeGreaterThan(1.1)
    expect(spanOf('switch1')).toBeUndefined()
    const at = letterAt('downlight', 0, 0.14)
    // its left end just reaches the letter by the light
    const box = put('w', 'air-con', 2 + at.x + 0.12 + spanOf('air-con')![0] * 0.14 - 0.02, 2 + at.y - 0.08)
    const held = offWall('air-con', 0, 0.14, faceOut(l, box))
    expect(sides(put('a', 'downlight', 2, 2), { ...box, x: box.x - held.x, y: box.y - held.y }).get('a')).toBeGreaterThan(0)
  })

  it('are not written over one another', () => {
    // two lights near together, each with room for its own letter but not for both on the same side
    const two = [put('a', 'light', 2, 2), put('b', 'light', 2, 2.3)]
    const wide = { letter: () => ({ w: 0.6, h: 0.4 }) }
    expect([...letterSides(l, two, [], 0.14, wide).keys()]).toEqual(['b'])
    expect(sides(...two).size).toBe(0)
  })
})

describe('the names by the equipment', () => {
  const p = newProject('House')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, box(0, 0, 4, 4), 'utility', 'Utility')
  const kit = (id: string, x: number, y: number, name = 'Washing machine') => ({ id, x, y, w: 0.6, d: 0.6, name })
  const named = (name: string) => ({ w: roughWidth(name, 0.13), h: 0.14 })
  const wide = named('Washing machine').w
  const boxOf = (a: { x: number; y: number }, side = 0) => {
    const at = equipAt(0.14, side)
    const x = a.x + at.x + (at.textAnchor === 'start' ? wide / 2 : at.textAnchor === 'end' ? -wide / 2 : 0)
    const y = a.y + at.y + (at.dominantBaseline === 'hanging' ? 0.07 : at.dominantBaseline === 'auto' ? -0.07 : 0)
    return [x - wide / 2, y - 0.07, x + wide / 2, y + 0.07]
  }
  const over = (p: number[], q: number[]) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]

  it('go under it while there is nothing there', () => {
    expect(kitSides(l, [kit('a', 2, 2)], [], 0.14, named).size).toBe(0)
    expect(equipAt(1)).toMatchObject({ x: 0, textAnchor: 'middle', dominantBaseline: 'hanging' })
  })

  it('go beside it sooner than over what is under it', () => {
    expect(kitSides(l, [kit('a', 2, 2)], [spot(2, 2.25, 0.12)], 0.14, named).get('a')).toBe(1)
    // and to the left where there is something on the right as well
    expect(kitSides(l, [kit('a', 2, 2)], [spot(2, 2.25, 0.12), spot(2.5, 2, 0.12)], 0.14, named).get('a')).toBe(2)
  })

  it('come away from the walls of a corner', () => {
    const a = kit('a', 3.7, 3.75)
    expect(kitSides(l, [a], [], 0.14, named).get('a')).toBe(2)
    expect(boxOf(a, 2)[2]).toBeLessThan(3.6)
  })

  it('are not written over one another, or over the next one along', () => {
    const [a, c] = [kit('a', 2, 2), kit('b', 2, 2.35)]
    const sides = kitSides(l, [a, c], [], 0.14, named)
    expect(over(boxOf(a, sides.get('a')), boxOf(c, sides.get('b')))).toBe(false)
    expect(sides.get('a')).toBe(1)
  })

  it('are kept clear of by the name of the room, wherever they are', () => {
    const a = kit('a', 2, 2)
    const [, words] = kitBlots([a], 0.14, named, new Map([['a', 2]]))
    expect(words.pts[0].x).toBeCloseTo(boxOf(a, 2)[0])
    expect(kitBlots([a], 0.14)).toHaveLength(1)
  })

  it('go on it on paper where it is big enough, or else beside it where that hides the least, and are left out where they would only be in the way', () => {
    const [mid, words] = [{ x: 2, y: 2 }, { w: 0.8, h: 0.1 }]
    const spanOfBox = (pts: Vec2[]) => [pts[0].x, pts[0].y, pts[2].x, pts[2].y].map((n) => Math.round(n * 1000) / 1000)
    expect(spanOfBox(onOrBy(l, mid, [1.2, 0.8], words, 0.03, [])!.pts)).toEqual([1.6, 1.95, 2.4, 2.05])
    // too narrow for them: under it, and to the right where there is something under it
    expect(spanOfBox(onOrBy(l, mid, [0.6, 0.8], words, 0.03, [])!.pts)).toEqual([1.6, 2.43, 2.4, 2.53])
    expect(spanOfBox(onOrBy(l, mid, [0.6, 0.8], words, 0.03, [spot(2, 2.5)])!.pts)).toEqual([2.33, 1.95, 3.13, 2.05])
    const crowd = [spot(2, 2.5, 0.4), spot(2.8, 2, 0.4), spot(1.2, 2, 0.4), spot(2, 1.5, 0.4)]
    expect(onOrBy(l, mid, [0.6, 0.8], words, 0.03, crowd)).toBeUndefined()
  })
})

it('writes the lines of a name about its middle, whatever the size of the letters', () => {
  const rows = rowsOf({ x: 0, y: 10, lines: ['Dining', 'room'], sub: '12 m²' }, 1, 0.8)
  expect(rows.map((r) => r.text)).toEqual(['Dining', 'room', '12 m²'])
  expect(rows[0].y).toBeLessThan(rows[1].y)
  expect(rows[0].y - 0.92 + (rows[2].y + 0.8 * 0.2)).toBeCloseTo(20, 1)
})
