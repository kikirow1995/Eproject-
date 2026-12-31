import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { headUnder } from '../geom/attic'
import { closestOnSeg, levelWalls, pointInPoly, rectPoly, v } from '../geom/geom'
import { defaultRoof, roofForm } from '../geom/roof'
import { settleAttics } from './attic'
import { POINT_KINDS } from './catalog'
import { buildDemo } from './demo'
import { furnishedWords, furnishing, leftWords, putIn, roomsOf } from './furnish'
import { bodyOf, isClear, stoodOn } from './landing'
import { assetFrom, loadShelf, onRegister, shelfNow } from './library'
import { addAsset, addBoard, addRoom, newProject } from './ops'
import { canFurnish, isHome, kindOfWork } from './roomuse'
import type { Model } from './space'
import { footprint, looksAlong } from './stand'
import type { Asset, Building, Level, Project, Room, RoomType } from './types'

beforeAll(async () => {
  await loadShelf()
})

interface Made {
  p: Project
  b: Building
  l: Level
  r: Room
}
/** One room with outside walls round it, a door at the bottom that opens into it and a window at the top. */
function room(type: RoomType, name: string, w: number, d: number, { work = false, ht = 2.4, door = w * d > 60 ? 1.6 : 0.84, drive = false }: { work?: boolean; ht?: number; door?: number; drive?: boolean } = {}): Made {
  const p = newProject('t')
  p.premises = work ? 'commercial' : 'domestic'
  const b = p.buildings[0]
  const l = b.levels[0]
  l.height = ht
  const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(w, d)), type, name)!
  l.openings.push({ id: 'door', kind: 'door', x: drive ? w / 2 : Math.max(door / 2 + 0.2, 0.7), y: d, angle: 0, width: door, height: 2.04, sill: 0, swing: 'other', ...(drive && { style: 'roller' as const }) })
  if (drive) l.openings.push({ id: 'side', kind: 'door', x: w, y: d - 1, angle: Math.PI / 2, width: 0.84, height: 2.04, sill: 0 })
  if (w > 1.5) l.openings.push({ id: 'window', kind: 'window', x: w / 2, y: 0, angle: 0, width: Math.min(1.8, w * 0.5), height: 1.2, sill: type === 'bathroom' ? 1.2 : 0.9 })
  return { p, b, l, r }
}
const furnish = ({ p, b, l, r }: Made) => {
  const got = furnishing(p, [{ b, l, r }])
  putIn(p, got.planned)
  return got
}
const names = (p: Project) => p.assets.map((a) => a.name.split(',')[0])
const called = (p: Project, name: string) => p.assets.filter((a) => a.name.startsWith(name))
const have = (p: Project, id: string) => p.assets.filter((a) => a.lib === id)

/** What is in something else, and not on it. */
const inTheWay = (p: Project) =>
  p.assets.filter((a) => a.lib && !isClear(p, bodyOf(p, a), a, new Set([a.id, ...stoodOn(p, a.id).map((x) => x.id), ...p.assets.filter((x) => stoodOn(p, x.id).some((y) => y.id === a.id)).map((x) => x.id)])))
/** Whether somebody half a metre wide can walk from the first of these places to the other, in what is left of a room. */
function walks({ p, l, r }: Made, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  const solid = [...levelWalls(l).map((w) => ({ line: [w.a, w.b], by: w.thickness / 2 + 0.25 })), ...p.assets.filter((a) => a.h < 1.2 && a.ht > 0.06).map((a) => ({ line: footprint(a), by: 0.25 }))]
  const free = (q: { x: number; y: number }) => pointInPoly(q, r.poly) && !solid.some((s) => (s.line.length > 2 && pointInPoly(q, s.line)) || s.line.some((a, i) => closestOnSeg(q, a, s.line[(i + 1) % s.line.length]).d < s.by - 0.02))
  const S = 0.1
  const key = (i: number, j: number) => `${i} ${j}`
  const cell = (q: { x: number; y: number }) => [Math.round(q.x / S), Math.round(q.y / S)] as const
  const near = (q: { x: number; y: number }) => {
    const [ci, cj] = cell(q)
    for (let far = 0; far < 5; far++) for (let i = ci - far; i <= ci + far; i++) for (let j = cj - far; j <= cj + far; j++) if (free({ x: i * S, y: j * S })) return [i, j] as const
    return undefined
  }
  const [a, b] = [near(from), near(to)]
  if (!a || !b) return false
  const seen = new Set([key(...a)])
  const list = [a]
  for (const [i, j] of list) {
    if (i === b[0] && j === b[1]) return true
    for (const q of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) if (!seen.has(key(...q)) && free({ x: q[0] * S, y: q[1] * S })) {
      seen.add(key(...q))
      list.push(q)
    }
  }
  return false
}

const ROOMS: [RoomType, string, number, number, Parameters<typeof room>[4]?][] = [
  ['living', 'Living room', 4.6, 6], ['living', 'Lounge', 3.4, 3.6], ['dining', 'Dining room', 3.6, 3.6], ['kitchen', 'Kitchen', 2.4, 3.4], ['kitchen', 'Kitchen diner', 6.5, 5], ['utility', 'Utility', 1.8, 2.2],
  ['bedroom', 'Main bedroom', 4.4, 4], ['bedroom', 'Nursery', 2.6, 3], ['bathroom', 'Bathroom', 1.9, 2.3], ['bathroom', 'Bathroom', 3, 3.2], ['wc', 'WC', 1, 1.9], ['hall', 'Hall', 2.4, 4.5], ['office', 'Study', 3, 3.4], ['garage', 'Garage', 3.4, 5.8, { door: 2.4, drive: true }],
  ['office', 'Office', 3.2, 3.6, { work: true }], ['office', 'Open plan office', 11, 8, { work: true }], ['office', 'Meeting room', 4.2, 5.4, { work: true }], ['hall', 'Reception', 6, 5, { work: true }], ['commercial', 'Classroom', 8, 7, { work: true }],
  ['commercial', 'Shop floor', 9, 12, { work: true }], ['commercial', 'Café', 7, 9, { work: true }], ['commercial', 'Bar', 9, 8, { work: true }], ['dining', 'Canteen', 9, 7, { work: true }], ['kitchen', 'Restaurant kitchen', 6, 5, { work: true }],
  ['store', 'Warehouse', 18, 24, { work: true, ht: 6, door: 3.6, drive: true }], ['store', 'Stores', 5, 6, { work: true }], ['commercial', 'Packing', 7, 8, { work: true, ht: 4 }], ['garage', 'MOT bay', 9, 10, { work: true, ht: 4.5, door: 3.5, drive: true }], ['commercial', 'Gym', 9, 10, { work: true }],
  ['commercial', 'Hair salon', 6, 7, { work: true }], ['commercial', 'Treatment room', 3.2, 4, { work: true }], ['commercial', 'Dental surgery', 3.8, 4.2, { work: true }], ['wc', 'Gents toilets', 4, 4.4, { work: true }], ['wc', 'Accessible WC', 1.7, 2.3, { work: true }],
  ['commercial', 'Changing room', 4, 5, { work: true }], ['commercial', 'Village hall', 10, 14, { work: true }], ['commercial', 'Church', 9, 18, { work: true }], ['commercial', 'Waiting room', 5, 5, { work: true }],
]

describe('what goes in which room', () => {
  it('names nothing that is not on the shelf', () => {
    const kinds = new Set<string>(POINT_KINDS.map((k) => k.id))
    const src = ['furnish', 'workrooms', 'fitout'].map((f) => readFileSync(new URL(`./${f}.ts`, import.meta.url), 'utf8').replace(/^import .*$/gm, '')).join('\n')
    const asked = [...src.matchAll(/\bd\.(?:t|any)\('([^']+)'\)/g), ...src.matchAll(/\bid: '([^']+)'/g), ...src.matchAll(/'([a-z0-9]+(?:-[a-z0-9]+)+)'/g)].map((m) => m[1])
    expect(asked.length).toBeGreaterThan(200)
    expect([...new Set(asked)].filter((id) => !shelfNow().has(id) && !kinds.has(id) && !['kitchen-base', 'kitchen-drawers'].includes(id))).toEqual([])
    for (const w of [300, 400, 500, 600, 800, 1000]) for (const id of [`kitchen-base-${w}`, `kitchen-wall-${w}`, ...(w > 400 ? [`kitchen-drawers-${w}`] : [])]) expect(shelfNow().has(id), id).toBe(true)
    for (const x of ['first', 'next']) expect(shelfNow().has(`racking-2700-${x}-loaded`)).toBe(true)
  })

  it.each(ROOMS)('furnishes a %s called %s, %s by %s metres: nothing in anything else or in a doorway, the door is got to, and asked for twice it does it once', (type, name, w, d, how) => {
    const at = room(type, name, w, d, how)
    const { p, b, l, r } = at
    expect(canFurnish(p, b, r)).toBe(true)
    const { planned } = furnish(at)
    expect(planned.length).toBeGreaterThan(1)
    expect(inTheWay(p).map((a) => a.name)).toEqual([])
    // under the ceiling, and inside of the walls by more than a hair
    for (const a of p.assets) expect(a.h + a.ht, a.name).toBeLessThanOrEqual(l.height + 0.01)
    for (const a of p.assets) for (const q of footprint(a)) expect(q.x > 0.04 && q.x < w - 0.04 && q.y > 0.04 && q.y < d - 0.04, a.name).toBe(true)
    // the first half metre inside each door is clear, right across it: a car is left where it was driven in by
    for (const o of l.openings) {
      if (o.kind !== 'door') continue
      const n = o.id === 'side' ? v(-1, 0) : v(0, -1)
      const mat = { x: o.x + n.x * 0.36, y: o.y + n.y * 0.36, w: o.width, d: 0.5, angle: o.angle }
      for (const a of p.assets) if (a.h < 1.2 && a.ht > 0.06 && !a.name.startsWith('Car')) for (const q of [...footprint(a), { x: a.x, y: a.y }]) expect(pointInPoly(q, footprint({ ...mat, w: mat.w - 0.02, d: mat.d - 0.02 })), `${a.name} in the doorway`).toBe(false)
    }
    // whoever comes in can get to the middle of what is used
    const door = l.openings.find((o) => o.id === (type === 'garage' && !how?.work ? 'side' : 'door'))!
    const come = door.id === 'side' ? { x: w - 0.7, y: door.y } : { x: door.x, y: d - 0.6 }
    for (const a of p.assets.filter((x) => /^(Sofa|Bed\b|Toilet|Bath\b|Sink unit|Wardrobe|Desk|Fridge|Workbench|Till counter|Treatment couch|Photocopier)/.test(x.name) && x.h < 0.2)) {
      const f = looksAlong(a)
      const front = [0, 0.3, -0.3].map((k) => ({ x: a.x + f.x * (a.d / 2 + 0.4) + f.y * k * a.w, y: a.y + f.y * (a.d / 2 + 0.4) - f.x * k * a.w }))
      if (w * d > 8) expect(front.some((q) => walks(at, come, q)), `no way to the ${a.name}`).toBe(true)
    }
    expect(furnishing(p, [{ b, l, r }]).planned.map((x) => x.thing.id)).toEqual([])
  })

  it('puts the sofa in front of the television, the sink under the window and chairs up to the table', () => {
    const lounge = room('living', 'Lounge', 4.6, 6)
    furnish(lounge)
    const [sofa, tv] = [called(lounge.p, 'Sofa')[0], called(lounge.p, 'TV,')[0]]
    const f = looksAlong(sofa)
    const to = v(tv.x - sofa.x, tv.y - sofa.y)
    expect((to.x * f.x + to.y * f.y) / Math.hypot(to.x, to.y)).toBeGreaterThan(0.85)

    const kitchen = room('kitchen', 'Kitchen', 3.6, 3.6)
    furnish(kitchen)
    const sink = called(kitchen.p, 'Sink')[0]
    expect(Math.abs(sink.x - 1.8)).toBeLessThan(0.35)
    expect(sink.y).toBeLessThan(0.6)
    for (const x of ['cooker-gas', 'fridge-freezer', 'washing-machine', 'dishwasher', 'kettle']) expect(have(kitchen.p, x).length, x).toBe(1)

    const dining = room('dining', 'Dining room', 3.6, 3.6)
    furnish(dining)
    const table = called(dining.p, 'Dining table')[0]
    const chairs = called(dining.p, 'Dining chair')
    expect(chairs.length).toBeGreaterThan(3)
    for (const c of chairs) {
      const g = looksAlong(c)
      expect((table.x - c.x) * g.x + (table.y - c.y) * g.y).toBeGreaterThan(0.2)
    }
  })

  it('has everything that a small kitchen needs before it has cupboards, and leaves the washing machine to a utility room', () => {
    const small = room('kitchen', 'Kitchen', 2.4, 3.4)
    expect(furnish(small).left).toEqual([])
    expect(called(small.p, 'Sink unit').length).toBe(1)
    for (const x of ['cooker-gas', 'fridge-freezer', 'washing-machine']) expect(have(small.p, x).length, x).toBe(1)
    const two = room('kitchen', 'Kitchen', 3.6, 3.6)
    addRoom(two.p, two.b.id, two.l.id, rectPoly(v(3.6, 0), v(5.6, 2.4)), 'utility', 'Utility')
    furnish(two)
    expect(have(two.p, 'washing-machine')).toEqual([])
  })

  it('stands the cooker where it is wired for one, and says what it is', () => {
    const at = room('kitchen', 'Kitchen', 3.6, 3.6)
    at.p.points.push({ id: 'cop', kind: 'cooker-outlet', buildingId: at.b.id, levelId: at.l.id, x: 3.49, y: 2.2, h: 0.4, angle: Math.PI, label: '', circuitId: '' } as never)
    furnish(at)
    const [cooker] = called(at.p, 'Electric cooker')
    expect(Math.hypot(cooker.x - 3.2, cooker.y - 2.2)).toBeLessThan(0.35)
    expect(cooker.lib).toBeUndefined()
    expect(have(at.p, 'cooker-gas')).toEqual([])
  })

  it('has nothing in front of a board, and leaves what is there where it is', () => {
    const at = room('store', 'Stores', 4, 4, { work: true })
    const board = addBoard(at.p, { buildingId: at.b.id, levelId: at.l.id, x: 3.89, y: 1.8, angle: Math.PI, h: 1.5 } as never)
    const own = addAsset(at.p, { buildingId: at.b.id, levelId: at.l.id, x: 0.5, y: 1.2, h: 0, angle: -Math.PI / 2 }, 'Old cabinet', 'other', { w: 0.8, d: 0.4, ht: 1.9, plain: true })
    const was = { ...own }
    furnish(at)
    expect(at.p.assets.length).toBeGreaterThan(2)
    expect(at.p.assets.find((a) => a.id === own.id)).toEqual(was)
    expect(board).toBeTruthy()
    const before = { x: 3.4, y: 1.8, w: 0.8, d: 0.8, angle: 0 }
    for (const a of at.p.assets) if (!a.boardId && a.id !== own.id) for (const q of footprint(a)) expect(pointInPoly(q, footprint({ ...before, w: 0.78, d: 0.78 })), a.name).toBe(false)
  })

  it('goes on from what somebody has put in by itself: a sofa has a television to look at, a table its chairs and a desk its computer', () => {
    const with1 = (type: RoomType, name: string, w: number, d: number, id: string, at: { x: number; y: number; angle: number }, work = false) => {
      const m = room(type, name, w, d, { work })
      const { name: own, category, ...rest } = assetFrom(shelfNow().get(id) as Model)
      const one = addAsset(m.p, { buildingId: m.b.id, levelId: m.l.id, h: 0, ...at }, own, category, rest)
      furnish(m)
      expect(m.p.assets.filter((a) => a.lib === id)).toHaveLength(1)
      expect(m.p.assets[0]).toMatchObject(at)
      expect(inTheWay(m.p).map((a) => a.name)).toEqual([])
      const n = m.p.assets.length
      furnish(m)
      expect(m.p.assets).toHaveLength(n)
      return { p: m.p, one, sorts: names(m.p) }
    }
    const lounge = with1('living', 'Living room', 3.6, 4.2, 'sofa-2', { x: 0.56, y: 2.1, angle: -Math.PI / 2 })
    for (const x of ['TV unit', 'TV', 'Coffee table']) expect(lounge.sorts).toContain(x)
    const tv = called(lounge.p, 'TV,')[0]
    expect(looksAlong(tv).x).toBeCloseTo(-1)
    expect(lounge.sorts.filter((x) => /sofa/i.test(x))).toEqual(['Sofa'])
    // a stand for a television is given one, and a sofa across from it
    const stand = with1('living', 'Living room', 4.6, 5, 'tv-unit-low', { x: 0.36, y: 2.4, angle: -Math.PI / 2 })
    expect(stoodOn(stand.p, stand.one.id).map((a) => a.name)).toEqual(['TV, 55 inch'])
    expect(looksAlong(called(stand.p, 'Sofa')[0]).x).toBeCloseTo(-1)
    const diner = with1('dining', 'Dining room', 3.4, 4, 'dining-table', { x: 1.7, y: 1.9, angle: 0 })
    expect(called(diner.p, 'Dining chair')).toHaveLength(4)
    const study = with1('office', 'Study', 3, 3.4, 'desk-1400', { x: 0.51, y: 1.4, angle: -Math.PI / 2 })
    expect(called(study.p, 'Office chair')).toHaveLength(1)
    expect(stoodOn(study.p, study.one.id).length).toBeGreaterThan(1)
    const office = with1('office', 'Office', 3.4, 4, 'desk-1400', { x: 0.51, y: 1.4, angle: -Math.PI / 2 }, true)
    expect(called(office.p, 'Office chair')).toHaveLength(1)
    const meeting = with1('office', 'Meeting room', 4.2, 5.4, 'meeting-table-6', { x: 2.1, y: 2.5, angle: Math.PI / 2 }, true)
    expect(meeting.sorts.filter((x) => /chair/i.test(x)).length).toBeGreaterThan(3)
    const wash = with1('bathroom', 'Bathroom', 2.2, 2.6, 'basin-pedestal', { x: 0.36, y: 1, angle: -Math.PI / 2 })
    expect(wash.sorts).toContain('Bathroom mirror')
    const kitchen = with1('kitchen', 'Kitchen', 4.6, 4.4, 'dining-table', { x: 3.1, y: 2.9, angle: 0 })
    expect(called(kitchen.p, 'Dining chair').length).toBeGreaterThan(1)
    expect(kitchen.sorts).toContain('Sink unit')
  })
  it('leaves a room alone that nobody can tell the use of, and a corridor', () => {
    for (const [type, name] of [['commercial', 'Unit 4'], ['other', 'Area B'], ['corridor', 'Corridor'], ['stairs', 'Stairs'], ['plant', 'Plant room']] as const) {
      const at = room(type, name, 6, 6, { work: true })
      expect(canFurnish(at.p, at.b, at.r), name).toBe(false)
      expect(furnish(at).planned).toEqual([])
    }
  })

  it('goes by what a room is called before what sort it is, and knows a home from a place of work', () => {
    const use = (name: string, type: RoomType, home = false) => kindOfWork({ name, type }, home)
    expect(use('Meeting room 2', 'office')).toBe('meeting')
    expect(use('Workshop office', 'office')).toBe('desks')
    expect(use('Shop store', 'store')).toBe('stores')
    expect(use('Room 3', 'office')).toBe('desks')
    expect(use('Bar kitchen', 'kitchen')).toBe('caterer')
    expect(use('Staff kitchen', 'kitchen')).toBe('tea')
    expect(use('Reception room', 'living', true)).toBeUndefined()
    expect(use('Home gym', 'other', true)).toBe('gym')
  })

  it('does not take a building for a home because its reception is called one, nor a home for offices', () => {
    const home = (...rooms: [string, RoomType][]) => {
      const p = newProject('t')
      rooms.forEach(([name, type], i) => addRoom(p, p.buildings[0].id, p.buildings[0].levels[0].id, rectPoly(v(i * 4, 0), v(i * 4 + 4, 4)), type, name))
      return isHome(p, p.buildings[0])
    }
    expect(home(['Reception', 'living'], ['Meeting room', 'office'], ['Desks', 'other'])).toBe(false)
    expect(home(['Reception', 'living'], ['Kitchen', 'kitchen'], ['Hall', 'hall'])).toBe(true)
    expect(home(['Reception', 'living'], ['Office', 'office'], ['Bedroom 1', 'bedroom'])).toBe(true)
    expect(home(['Office', 'office'], ['WC', 'wc'])).toBe(true)
  })

  it('stands a table out in an area that has no walls of its own, and leaves the way through it', () => {
    const at = room('other', 'Upstairs', 10.6, 5)
    const area = (name: string, type: RoomType, x: number, w: number): Room => {
      const r: Room = { id: name, name, type, poly: rectPoly(v(x, 0), v(x + w, 5)), source: 'zone' }
      at.l.rooms.push(r)
      return r
    }
    const [living, dining, kitchen] = [area('Living area', 'living', 0, 4.4), area('Dining area', 'dining', 4.4, 3), area('Kitchen area', 'kitchen', 7.4, 3.2)]
    putIn(at.p, furnishing(at.p, roomsOf(at.b)).planned)
    const table = called(at.p, 'Dining table')[0]
    expect(at.p.assets.filter((a) => pointInPoly(a, dining.poly) && a.name.startsWith('Dining chair')).length).toBeGreaterThan(3)
    // out from the wall, with somebody sat on both sides of it
    expect(table.y).toBeGreaterThan(1.2)
    expect(table.y).toBeLessThan(3.8)
    expect(walks({ ...at, r: at.r }, v(3.6, 2.5), v(8.2, 2.5))).toBe(true)
    // the kitchen is one for all that stands at the edge of the area beside it
    expect(at.p.assets.some((a) => pointInPoly(a, kitchen.poly) && a.name.startsWith('Sink'))).toBe(true)
    expect(at.p.assets.some((a) => pointInPoly(a, living.poly) && a.name.startsWith('Sofa'))).toBe(true)
    expect(inTheWay(at.p).map((a) => a.name)).toEqual([])
  })
})

describe('putting it in', () => {
  it('furnishes the example house in one go, with a number of its own for each and nothing in anything else', () => {
    const p = buildDemo()
    const b = p.buildings[0]
    const got = furnishing(p, roomsOf(b))
    expect(got.rooms).toBeGreaterThan(9)
    expect(p.assets.length).toBeLessThan(12)
    const was = p.assets.length
    putIn(p, got.planned)
    expect(p.assets.length).toBe(was + got.planned.length)
    const tags = p.assets.map((a) => a.tag)
    expect(new Set(tags).size).toBe(tags.length)
    expect(tags.filter((t) => t.includes('-DCH-') || /-CHR-\d{3}$/.test(t)).length).toBeGreaterThan(2)
    expect(inTheWay(p).map((a) => a.name)).toEqual([])
    // what is the app's own is not carried in the job
    expect(Object.keys(p.lib ?? {})).toEqual([])
    expect(furnishing(p, roomsOf(b)).planned).toEqual([])
  })

  it('says how much has gone in and what there was no room for', () => {
    const at = room('bedroom', 'Box room', 1.6, 2)
    const { planned, left } = furnish(at)
    expect(leftWords(left)).toBe('There was no room for a bed or a wardrobe in Box room.')
    expect(leftWords(left, true)).toBe('There was no room for a bed or a wardrobe.')
    expect(leftWords([])).toBe('')
    expect(planned.every((x) => !onRegister(x.asset))).toBe(true)
    const office = room('office', 'Office', 3.2, 3.6, { work: true })
    const words = furnishedWords(furnish(office).planned)
    expect(words).toMatch(/^\d+ pieces of furniture and \d+ appliances$/)
    const real = (list: Asset[]) => list.filter(onRegister).length
    expect(words).toBe(`${office.p.assets.length - real(office.p.assets)} pieces of furniture and ${real(office.p.assets)} appliances`)
  })

  it('goes by where the walls turn: an L-shaped room has nothing in the corner that is not there', () => {
    const p = newProject('t')
    p.premises = 'domestic'
    const b = p.buildings[0]
    const l = b.levels[0]
    const poly = [v(0, 0), v(6, 0), v(6, 3.2), v(3.4, 3.2), v(3.4, 6), v(0, 6)]
    const r = addRoom(p, b.id, l.id, poly, 'living', 'Lounge')!
    l.openings.push({ id: 'door', kind: 'door', x: 0.9, y: 6, angle: 0, width: 0.84, height: 2.04, sill: 0, swing: 'other' })
    const at = { p, b, l, r }
    furnish(at)
    expect(names(p)).toContain('Sofa')
    for (const a of p.assets) for (const q of [...footprint(a), { x: a.x, y: a.y }]) expect(pointInPoly(q, r.poly), a.name).toBe(true)
    expect(inTheWay(p)).toEqual([])
  })

  it('keeps what stands up in a loft to where there is the height for it under the roof', () => {
    const was = newProject('t')
    was.premises = 'domestic'
    addRoom(was, was.buildings[0].id, was.buildings[0].levels[0].id, rectPoly(v(0, 0), v(8, 8)), 'living', 'Living room')
    const p = settleAttics({ ...was, buildings: [{ ...was.buildings[0], roof: { ...defaultRoof('gable'), pitch: 42 } }] }, was)
    const b = p.buildings[0]
    const l = b.levels.find((x) => x.attic)!
    const r: Room = { ...l.rooms[0], type: 'bedroom', name: 'Loft bedroom' }
    const { planned } = furnishing(p, [{ b, l, r }])
    expect(planned.some((x) => x.asset.name.startsWith('Double bed') || x.asset.name.startsWith('Bed'))).toBe(true)
    const form = roofForm(b)
    for (const { asset: a } of planned) {
      expect(a.h + a.ht, a.name).toBeLessThanOrEqual(l.height)
      for (const q of footprint(a)) expect(headUnder(form, l, q), a.name).toBeGreaterThan(a.h + a.ht - 0.05)
    }
  })
})

