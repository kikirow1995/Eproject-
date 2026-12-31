import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { stoodOn, wallSide } from './landing'
import { loadShelf } from './library'
import { addOpening, addRoom, newProject } from './ops'
import { canBeWired, choose, coloursOf, dragThing, lastPut, letDown, paint, plugIn, putDown, putIn3D, putThing, recoloured, resize, sameAgain, setTurn, stretches, thingBy, turnHand, turnThing, turns, wireIn, wouldLand } from './putting'
import { swapKind } from './place'
import { readThing } from './readthing'
import { addAssetOfType } from './site'
import { footprint } from './stand'
import { useStore } from './store'
import type { Asset, ID, Project } from './types'

beforeAll(async () => {
  await loadShelf()
})
beforeEach(() => void vi.useFakeTimers())

const S = () => useStore.getState()
const base = S().ui
const deg = (a: { angle: number }) => Math.round((a.angle * 180) / Math.PI)

/** A room 6 by 4 metres unless it is said to be otherwise, and nothing in it. */
function open(w = 6, d = 4, more: (p: Project, at: { buildingId: ID; levelId: ID }) => void = () => {}) {
  const p = newProject('Putting')
  const b = p.buildings[0]
  const at = { buildingId: b.id, levelId: b.levels[0].id }
  addRoom(p, b.id, at.levelId, rectPoly(v(0, 0), v(w, d)), 'living', 'Living room')
  more(p, at)
  useStore.setState({ project: p, past: [], future: [], own: null, coalesceKey: undefined, said: undefined, settings: { ...S().settings, recentThings: undefined, myThings: undefined }, ui: { ...base, ...at } })
  putDown()
  return at
}
const all = () => S().project!.assets
const by = (id: ID | undefined): Asset => all().find((x) => x.id === id)!
/** Choose something and tap a place for it. */
function put(id: ID, x: number, y: number, more: object = {}): Asset {
  choose(id)
  const { buildingId, levelId } = S().ui
  return by(putThing({ buildingId, levelId, x, y, ...more }))
}
const apart = (a: Asset, b: Asset) => Math.hypot(a.x - b.x, a.y - b.y)

describe('putting something in', () => {
  it('is one tap for each, with a number, and stays in hand for the next', () => {
    open()
    const a = put('office-chair', 3, 2)
    const { buildingId, levelId } = S().ui
    const b = by(putThing({ buildingId, levelId, x: 4, y: 2.5 }))
    expect([a.tag, b.tag].map((x) => x.match(/OCH-\d+$/)?.[0])).toEqual(['OCH-001', 'OCH-002'])
    expect(a).toMatchObject({ lib: 'office-chair', plain: true, category: 'other', h: 0 })
    // nothing opens over the drawing
    expect(S().ui).toMatchObject({ tool: 'asset', placeLib: 'office-chair', selection: null })
    expect(S().said).toBeUndefined()
    expect(lastPut()?.id).toBe(b.id)
    expect(S().settings.recentThings).toEqual(['office-chair'])
    // and each is taken back by itself
    S().undo()
    expect(all().map((x) => x.id)).toEqual([a.id])
    S().undo()
    expect(all()).toEqual([])
    S().redo()
    S().redo()
    expect(all()).toHaveLength(2)
  })

  it('is there to be seen, though the furniture had been put out of sight', () => {
    open()
    const a = put('armchair', 3, 2)
    S().setLayers({ furniture: false })
    sameAgain(a.id)
    expect(S().ui.layers.furniture).toBe(true)
    S().setLayers({ furniture: false })
    choose('sofa-2')
    expect(S().ui.layers.furniture).toBe(true)
  })

  it('has what plugs in as equipment, and gives it the colours that were chosen', () => {
    open()
    const tv = put('kettle', 3, 2)
    expect(tv).toMatchObject({ category: 'appliance', kind: 'appliance' })
    expect(tv.plain).toBeUndefined()
    expect(tv.elec).toBeTruthy()
    choose('sofa-3', ['#123456'])
    const s = by(putThing({ ...S().ui, x: 3, y: 0.5 }))
    expect(s.tints).toEqual(['#123456'])
    expect(S().settings.recentThings).toEqual(['sofa-3', 'kettle'])
  })

  it('goes with the job, where it is one that somebody has made', () => {
    open()
    const own = { ...structuredClone(thingBy('stool')!), id: 'mine-1', name: 'My stool', v: 3 }
    S().setSettings((s) => void (s.myThings = [own]))
    expect(put('mine-1', 3, 2)).toMatchObject({ lib: 'mine-1', name: 'My stool' })
    expect(S().project!.lib?.map((x) => [x.id, x.v])).toEqual([['mine-1', 3]])
  })

  it('changes those that are there from before it was last changed along with it, all through, and says so', () => {
    open(9, 6)
    const stool = (v: number, name: string, h: number) =>
      readThing({ id: 'mine-1', v, made: 'you', kind: 'item', group: 'Seating', name, spec: { code: 'STL', parts: [{ s: 'box', size: [0.4, h, 0.4], at: [0, h / 2, 0], tone: '#aaaaaa' }] } }).thing!
    S().setSettings((s) => void (s.myThings = [stool(3, 'My stool', 0.5)]))
    const [a, b] = [put('mine-1', 2, 2), put('mine-1', 4, 2)]
    resize(b.id, { ht: 0.6 })
    expect(S().said).toBeUndefined()
    S().setSettings((s) => void (s.myThings = [stool(4, 'My tall stool', 0.8)]))
    // the job is as it was until one more of it goes in
    expect(by(a.id)).toMatchObject({ name: 'My stool', ht: 0.5 })
    const c = put('mine-1', 6, 2)
    expect([a, b, c].map((x) => [by(x.id).name, by(x.id).ht])).toEqual([['My tall stool', 0.8], ['My tall stool', 0.6], ['My tall stool', 0.8]])
    expect(S().said?.text).toBe('My tall stool has been changed since it was last put in here. The 2 that were here are now the same.')
    // one Undo takes back the lot
    S().undo()
    expect(all().map((x) => [x.id, x.name, x.ht])).toEqual([[a.id, 'My stool', 0.5], [b.id, 'My stool', 0.6]])
    expect(S().project!.lib?.map((x) => x.v)).toEqual([3])
    // and another the same beside one of them is in step with it
    const d = by(sameAgain(a.id))
    expect([by(a.id).ht, d.ht]).toEqual([0.8, 0.8])
    expect(S().said?.text).toContain('are now the same')
    // there is nothing more to say of the next
    useStore.setState({ said: undefined })
    put('mine-1', 6, 4)
    expect(S().said).toBeUndefined()
  })

  it('says where a thing for a wall goes, and does nothing, in the middle of a room', () => {
    open(14, 12)
    choose('wall-clock')
    expect(wouldLand({ ...S().ui, x: 7, y: 6 })).toBeUndefined()
    expect(putThing({ ...S().ui, x: 7, y: 6 })).toBeUndefined()
    expect(all()).toEqual([])
    expect(S().said?.text).toMatch(/goes on a wall/)
    expect(wouldLand({ ...S().ui, x: 7, y: 0.5 })).toMatchObject({ by: 'wall' })
  })

  it('goes in the way that the last one was turned, by a wall as well as out on the floor', () => {
    open()
    const a = put('bed-single', 1, 0.6)
    expect(deg(a)).toBe(0)
    turnThing(a.id)
    expect(deg(by(a.id))).toBe(90)
    const b = by(putThing({ ...S().ui, x: 4, y: 0.6 }))
    expect(deg(b)).toBe(90)
    expect(wallSide(S().project!, b)?.quarter).toBe(1)
    // another thing starts afresh, with its back to the wall
    expect(deg(put('wardrobe-2', 3, 3.7))).toBe(180)
  })
})

describe('moving it', () => {
  const drag = (id: ID, path: [number, number][], key = 'drag:1') => {
    for (const [x, y] of path) dragThing(id, key, { at: v(x, y) })
  }

  it('goes with its back to whatever wall it is taken to, as one step of Undo', () => {
    open()
    const a = put('wardrobe-2', 1.5, 0.4)
    drag(a.id, [[2, 0.5], [4, 1.5], [5.5, 2]])
    expect(deg(by(a.id))).toBe(90)
    expect(wallSide(S().project!, by(a.id))?.quarter).toBe(0)
    S().undo()
    expect(by(a.id)).toMatchObject({ x: a.x, y: a.y, angle: a.angle })
    expect(S().past).toHaveLength(1)
  })

  it('takes what is stood on it along, turned with it, and back again', () => {
    open()
    const t = put('desk', 3, 0.5)
    const m = put('monitor', t.x + 0.2, t.y)
    expect(m.h).toBeGreaterThan(0.7)
    const was = { ...m }
    drag(t.id, [[4, 1.2], [5.6, 2]])
    const [t2, m2] = [by(t.id), by(m.id)]
    expect(deg(t2)).toBe(90)
    expect(deg(m2)).toBe(deg(was) + 90)
    expect(m2.h).toBe(was.h)
    // as far along it and out from the middle of it as it was
    expect(apart(m2, t2)).toBeCloseTo(apart(was, t), 2)
    // the same drag, brought back to where it began
    drag(t.id, [[t.x, t.y]])
    expect(by(m.id)).toMatchObject({ x: was.x, y: was.y, h: was.h })
    expect(by(m.id).angle).toBeCloseTo(was.angle)
  })

  it('is held by where it was taken hold of, in the room that the finger is in', () => {
    open(6, 4, (p, at) => void addRoom(p, at.buildingId, at.levelId, rectPoly(v(6, 0), v(10, 4)), 'bedroom', 'Bedroom'))
    const a = put('wardrobe-3', 2, 0.4)
    const grab = v(-(a.w / 2) + 0.1, 0)
    const hold = (x: number, y: number) => dragThing(a.id, 'g', { at: v(x, y), grab })
    hold(a.x + grab.x + 0.5, 0.4)
    expect(by(a.id).x).toBeCloseTo(a.x + 0.5, 1)
    // the finger is by the wall between the rooms, and the middle of the thing would be through it
    hold(5.6, 2.4)
    expect(by(a.id).x).toBeLessThan(6)
    expect(deg(by(a.id))).toBe(90)
    // and through it goes the thing, once the finger does
    hold(6.6, 2.4)
    expect(by(a.id).x).toBeGreaterThan(6)
  })

  it('takes a lamp from one table to another, and down to the floor between them', () => {
    open(8, 5)
    const t = put('coffee-table', 2, 2.5)
    const u = put('dining-table', 6, 2.5)
    const l = put('table-lamp', t.x, t.y)
    expect(l.h).toBeGreaterThan(0.3)
    drag(l.id, [[4, 2.5]])
    expect(by(l.id).h).toBe(0)
    drag(l.id, [[u.x, u.y]])
    expect(by(l.id).h).toBeGreaterThan(0.65)
  })

  it('keeps to its wall and its height, and goes up and down once the finger does', () => {
    open()
    const a = put('wall-clock', 2, 0.3)
    dragThing(a.id, 'k', { at: v(4, 0.3) })
    expect(by(a.id)).toMatchObject({ h: a.h, y: a.y })
    expect(by(a.id).x).toBeCloseTo(4, 1)
    const on = (x: number, up: number) => ({ ...S().ui, x, y: 0.11, up, surface: 'wall', out: v(0, 1) }) as never
    dragThing(a.id, 'k2', { at: v(4, 0.3), on: on(4, 1.8) })
    expect(by(a.id).h).toBe(a.h)
    dragThing(a.id, 'k2', { at: v(4, 0.3), on: on(4, 1.2) })
    expect(by(a.id).h).toBeCloseTo(a.h - 0.48, 1)
  })
})

describe('turning it', () => {
  it('stays against the wall that it is against, all the way round', () => {
    open()
    const a = put('bed-single', 3, 0.5)
    const seen = [1, 2, 3, 4].map(() => {
      turnThing(a.id)
      const b = by(a.id)
      expect(Math.min(...footprint(b).map((q) => q.y))).toBeCloseTo(0.11, 2)
      return deg(b)
    })
    expect(seen).toEqual([90, 180, -90, 0])
    expect(by(a.id)).toMatchObject({ x: a.x, y: a.y })
    // pressed one after another it is taken back in one
    S().undo()
    expect(by(a.id)).toMatchObject({ x: a.x, y: a.y, angle: a.angle })
    expect(S().past).toHaveLength(1)
  })

  it('goes round on the spot out on the floor, with what is on it, and does not turn what hangs on a wall', () => {
    open()
    const t = put('dining-table', 3, 2)
    const l = put('table-lamp', t.x + 0.5, t.y)
    turnThing(t.id)
    expect(by(t.id)).toMatchObject({ x: t.x, y: t.y })
    expect(by(l.id).x).toBeCloseTo(t.x, 1)
    expect(by(l.id).y - t.y).toBeCloseTo(l.x - t.x, 2)
    setTurn(t.id, 30)
    expect(deg(by(t.id))).toBe(30)
    const c = put('wall-clock', 2, 0.3)
    expect(turns(S().project!, c)).toBe(false)
    turnThing(c.id)
    expect(by(c.id).angle).toBe(c.angle)
  })
})

describe('the key for turning', () => {
  it('turns what is picked, and back with the other way', () => {
    open()
    const a = put('dining-table', 3, 2)
    putDown()
    S().select({ t: 'asset', id: a.id })
    turnHand()
    turnHand()
    expect(deg(by(a.id))).toBe(180)
    turnHand(-1)
    expect(deg(by(a.id))).toBe(90)
    S().select(null)
    turnHand()
    expect(deg(by(a.id))).toBe(90)
  })

  it('turns the last one put in, until the mouse has gone on to where the next is to be', () => {
    open()
    const a = put('dining-table', 2, 2)
    // the mouse is where it was: there is no outline of another over it
    expect(wouldLand({ ...S().ui, x: 2, y: 2 })).toBeUndefined()
    turnHand()
    expect(deg(by(a.id))).toBe(90)
    expect(deg(wouldLand({ ...S().ui, x: 4.5, y: 2 })!)).toBe(90)
    turnHand()
    expect(deg(by(a.id))).toBe(90)
    expect(deg(wouldLand({ ...S().ui, x: 4.5, y: 2 })!)).toBe(180)
    const b = by(putThing({ ...S().ui, x: 4.5, y: 2 }))
    expect(deg(b)).toBe(180)
    turnHand(-1)
    expect([deg(by(a.id)), deg(by(b.id))]).toEqual([90, 90])
  })
})

describe('the last one that was put in', () => {
  it('is the one before it once that has been taken back, and none when there is nothing in hand', () => {
    open()
    const a = put('office-chair', 2, 2)
    const b = by(putThing({ ...S().ui, x: 4, y: 2 }))
    expect(lastPut()?.id).toBe(b.id)
    S().undo()
    expect(lastPut()?.id).toBe(a.id)
    S().redo()
    expect(lastPut()?.id).toBe(b.id)
    // the same one taken up again is still in hand; another starts afresh
    choose('office-chair', ['#101010'])
    expect(lastPut()?.id).toBe(b.id)
    choose('stool')
    expect(lastPut()).toBeUndefined()
    put('stool', 3, 3)
    putDown(true)
    expect(S().ui).toMatchObject({ tool: 'select', placeLib: undefined, panel: 'things' })
    expect(lastPut()).toBeUndefined()
    putDown()
    expect(S().ui.panel).toBe('none')
  })
})

describe('equipment out of the list', () => {
  /** A workshop's machine, as an old job has it: how big it is on the plan, and not where its front is. */
  const machine = () => {
    open()
    let id = ''
    S().mutate((d) => {
      const a = addAssetOfType(d, { ...S().ui, x: 3, y: 0.45, h: 0, angle: 0 }, 'machine')
      Object.assign(a, { w: 1.2, d: 0.6 })
      delete a.front
      id = a.id
    })
    return by(id)
  }

  it('says where its front is from the first time that it is turned', () => {
    const a = machine()
    turnThing(a.id)
    const t = by(a.id)
    expect(t).toMatchObject({ front: true, w: 1.2, d: 0.6 })
    expect(Math.abs(deg(t))).toBe(90)
    // its end is against the wall now
    expect(t.y).toBeCloseTo(0.11 + 0.6, 2)
    S().undo()
    expect(by(a.id)).toMatchObject({ x: 3, y: 0.45, angle: 0 })
    expect(by(a.id).front).toBeUndefined()
  })

  it('goes with its back to the wall that it is taken to, and has another the same beside it', () => {
    const a = machine()
    dragThing(a.id, 'm', { at: v(5.6, 2) })
    expect(deg(by(a.id))).toBe(90)
    expect(by(a.id).x).toBeCloseTo(6 - 0.11 - 0.3, 2)
    const b = by(sameAgain(a.id))
    expect(b).toMatchObject({ kind: a.kind, category: a.category, front: true, w: 1.2, d: 0.6, x: by(a.id).x })
    expect(b.lib).toBeUndefined()
    expect(apart(b, by(a.id))).toBeCloseTo(1.2, 2)
    expect(b.tag).not.toBe(a.tag)
  })
})

describe('plugged in, or wired in', () => {
  const oven = () => ({ ...structuredClone(thingBy('microwave')!), id: 'mine-oven', name: 'My oven' })
  const open2 = () => {
    open()
    const t = oven()
    S().setSettings((s) => void (s.myThings = [{ ...t, spec: { ...t.spec, like: 'oven', kw: 3.6, stands: 'floor', elec: { cls: 'I', fuse: 13, watts: 3000 } } }]))
    return put('mine-oven', 3, 0.4)
  }

  it('is an item once it is wired in, with its looks, and what was kept of it as its record', () => {
    const a = open2()
    expect(canBeWired(thingBy('mine-oven'))).toBe(true)
    expect(canBeWired(thingBy('kettle'))).toBe(false)
    S().mutate((d) => void (d.assets[0].serial = 'SN 1'))
    const id = wireIn(a.id)!
    const pt = S().project!.points.find((x) => x.id === id)!
    expect(pt).toMatchObject({ kind: 'oven', lib: 'mine-oven', kw: 3.6 })
    expect(by(a.id)).toMatchObject({ pointId: id, serial: 'SN 1' })
    expect(S().ui.selection).toEqual({ t: 'point', id })
    // nothing to choose between for a sofa
    expect(wireIn(put('sofa-2', 2, 2).id)).toBeUndefined()
  })

  it('is on the register no more once the item has been made into something else, but for what was written down of it', () => {
    const a = open2()
    const pt = wireIn(a.id)!
    S().mutate((d) => swapKind(d, d.points.find((x) => x.id === pt)!, 'socket2'))
    expect(all()).toEqual([])
    S().undo()
    expect(by(a.id)).toMatchObject({ name: 'My oven', lib: 'mine-oven', pointId: pt })
    S().mutate((d) => void (d.assets[0].serial = 'SN 1'))
    S().mutate((d) => swapKind(d, d.points.find((x) => x.id === pt)!, 'socket2'))
    // whatever is there now, it is not an oven, nor does it look or plug in like one
    expect(by(a.id)).toMatchObject({ name: 'Double socket', kind: 'other', serial: 'SN 1', pointId: pt })
    expect([by(a.id).lib, by(a.id).elec, by(a.id).tints]).toEqual([undefined, undefined, undefined])
  })

  it('has its plug back again, where it stands, in one step each way', () => {
    const a = open2()
    const was = { ...by(a.id) }
    const id = wireIn(a.id)!
    expect(plugIn(id)).toBe(a.id)
    expect(S().project!.points).toEqual([])
    expect(by(a.id).pointId).toBeUndefined()
    expect(by(a.id)).toMatchObject({ x: was.x, h: 0, tag: was.tag, category: 'appliance' })
    expect(by(a.id).y).toBeCloseTo(was.y, 1)
    S().undo()
    expect(by(a.id).pointId).toBe(id)
    S().undo()
    expect(S().project!.points).toEqual([])
    expect(by(a.id).pointId).toBeUndefined()
  })
})

describe('the same again', () => {
  it('goes on along the wall edge to edge, and round the corner when the wall runs out', () => {
    open(6, 4)
    let a = put('kitchen-base-600', 1.2, 0.3)
    S().setUi({ tool: 'select' })
    for (let i = 0; i < 6; i++) {
      const id = sameAgain(a.id)!
      const b = by(id)
      expect(S().ui.selection).toEqual({ t: 'asset', id })
      expect(apart(a, b)).toBeCloseTo(0.6, 2)
      expect(b.y).toBeCloseTo(a.y)
      a = b
    }
    // there is less than one of them left: it is round the corner, or the other way along
    const more = by(sameAgain(a.id))
    expect(more).toBeTruthy()
    expect(new Set(all().map((x) => x.tag)).size).toBe(all().length)
  })

  it('goes the way that the row is going', () => {
    open(8, 4)
    const a = put('filing-cabinet-4', 6, 0.3)
    const b = put('filing-cabinet-4', 6 - a.w, 0.3)
    expect(apart(a, b)).toBeCloseTo(a.w, 2)
    const c = by(sameAgain(b.id))
    expect(c.x).toBeLessThan(b.x)
  })

  it('is beside the first on what it stands on, though the back of that is higher than its top', () => {
    open(6, 5)
    const bench = put('steel-bench-1800', 3, 0.4)
    const a = put('kettle', bench.x, bench.y, { on: bench.id })
    expect(a.h).toBeLessThan(bench.ht - 0.05)
    const b = by(sameAgain(a.id))
    expect(b.h).toBeCloseTo(a.h, 2)
    expect(apart(a, b)).toBeLessThan(0.4)
  })

  it('goes on to the top beside it where the first is full, as high as that and no higher', () => {
    open()
    for (const x of [2, 2.6, 3.2]) put('kitchen-base-600', x, 0.4)
    const units = all().map((x) => x.id)
    const one = put('mini-oven', units.length ? by(units[0]).x : 2, by(units[0]).y)
    const next = by(sameAgain(one.id))
    expect(next.h).toBeCloseTo(one.h, 3)
    expect(stoodOn(S().project!, units[1]).map((x) => x.id)).toEqual([next.id])
    // and nothing is put on a cupboard that is higher, or down on the floor
    open()
    const base = put('kitchen-base-600', 2, 0.4)
    const oven = put('mini-oven', base.x, base.y)
    expect(sameAgain(oven.id)).toBeUndefined()
    expect(all()).toHaveLength(2)
  })

  it('is the next pallet in the racking, and then on the beams over that', () => {
    open(8, 6, (p) => void (p.buildings[0].levels[0].height = 6))
    const bay = put('racking-2700-first', 4, 0.5)
    let a = put('pallet-boxes', 3.4, bay.y)
    const highs = [a.h]
    for (let i = 0; i < 5; i++) highs.push((a = by(sameAgain(a.id))).h)
    expect(highs.map((h) => Math.round(h * 10) / 10).sort()).toEqual([0, 0, 1.6, 1.6, 3.1, 3.1])
    // all of what hangs over is at the front, for there is a wall behind
    expect(all().slice(1).every((x) => Math.abs(x.y - x.d / 2 - (bay.y - bay.d / 2)) < 0.01)).toBe(true)
  })

  it('goes on with a hedge the way that it is going, and stays in the line of it', () => {
    open(3, 3)
    S().setUi({ placeTurn: 0.3 })
    let a = put('hedge-2m', 12, 9)
    const first = a
    for (let i = 0; i < 4; i++) a = by(sameAgain(a.id))
    expect(deg(a)).toBe(deg(first))
    expect(apart(a, first)).toBeCloseTo(8, 2)
  })

  it('fills the places round a table, and then says that there is no more room there', () => {
    open(6, 5)
    put('dining-table', 3, 2.5)
    let a = put('dining-chair', 3, 1.7)
    let n = 1
    for (; n < 12; n++) {
      const id = sameAgain(a.id)
      if (!id) break
      a = by(id)
    }
    expect(n).toBeGreaterThanOrEqual(4)
  })

  it('puts the next bay of racking on the end of the first, sharing its post', () => {
    open(14, 10)
    const first = 'racking-2700-first'
    const a = put(first, 4, 5)
    const b = by(sameAgain(a.id))
    expect(b.lib).toBe(first.replace('-first', '-next'))
    expect(apart(a, b)).toBeCloseTo((a.w + b.w) / 2, 2)
    const c = by(sameAgain(b.id))
    expect(c.lib).toBe(b.lib)
    expect(apart(b, c)).toBeCloseTo(b.w, 2)
  })

  it('is the same size, colour and height as the one that it is of', () => {
    open(9, 6)
    const a = put('bookcase-tall', 2, 0.3)
    resize(a.id, { w: 1.4 })
    paint(a.id, ['#445566'])
    const b = by(sameAgain(a.id))
    expect(b).toMatchObject({ w: 1.4, tints: ['#445566'], h: 0 })
    const pic = put('picture-medium', 6, 0.3)
    S().propose((d) => void (d.assets.find((x) => x.id === pic.id)!.h = 1.1))
    expect(by(sameAgain(pic.id)).h).toBe(1.1)
  })
})

describe('what it looks like', () => {
  it('is any of its colours, one at a time, and as it came again', () => {
    open()
    const t = thingBy('sofa-3')!
    expect(coloursOf(t, undefined)).toEqual(t.spec.tints!.map((x) => x.tone))
    const c = recoloured(t, undefined, 0, '#ABCDEF')!
    expect(c[0]).toBe('#abcdef')
    expect(recoloured(t, c, 0, t.spec.tints![0].tone)).toBeUndefined()
    // a colour that is no colour never gets as far as a style
    expect(coloursOf(t, ['url(x)'])[0]).toBe(t.spec.tints![0].tone)
    const [a, b] = [put('sofa-3', 2, 0.5), put('sofa-3', 2, 3.5)]
    paint(a.id, c)
    expect([by(a.id).tints, by(b.id).tints]).toEqual([c, undefined])
    paint(a.id, c, true)
    expect(by(b.id).tints).toEqual(c)
    paint(a.id, undefined, true)
    expect([by(a.id).tints, by(b.id).tints]).toEqual([undefined, undefined])
  })

  it('is stretched where that makes sense, with its back still on the wall', () => {
    open()
    const a = put('desk', 3, 0.5)
    const m = put('monitor', a.x, a.y)
    resize(a.id, { d: a.d + 0.4, ht: a.ht + 0.1 })
    expect(Math.min(...footprint(by(a.id)).map((q) => q.y))).toBeCloseTo(0.11, 2)
    expect(by(m.id).h).toBeCloseTo(m.h + 0.1, 3)
    resize(a.id, undefined)
    expect(by(a.id)).toMatchObject({ d: a.d, ht: a.ht, y: a.y })
    // never to nothing, and never as long as a street
    resize(a.id, { w: 90 })
    expect(by(a.id).w).toBeCloseTo(a.w * 4)
  })

  it('has a WC, a kettle and a chair the size that they are', () => {
    for (const id of ['wc', 'kettle', 'office-chair', 'dining-chair']) expect(stretches(thingBy(id)).dims, id).toEqual([])
    for (const id of ['dining-table', 'desk', 'bookcase-tall']) expect(stretches(thingBy(id)).dims, id).toEqual(['w', 'd', 'ht'])
  })
})

describe('in 3D', () => {
  const on = (x: number, y: number, up: number, surface: string, out?: object) => ({ buildingId: S().ui.buildingId, levelId: S().ui.levelId, x, y, up, surface, out }) as never
  const gone: string[] = []
  const tap = (at: object) => by(putIn3D(at as never, (b, l) => void gone.push(`${b}:${l}`)))

  it('goes where it was tapped: on the floor, against the wall, or on the table', () => {
    open()
    choose('desk')
    const d = tap({ on: on(3, 0.11, 1.4, 'wall', v(0, 1)), site: v(3, 0.11), high: 1.4 })
    expect(d).toMatchObject({ h: 0, angle: 0 })
    expect(gone.pop()).toBe(`${S().ui.buildingId}:${S().ui.levelId}`)
    choose('monitor')
    // the top of the desk was tapped, with the wall behind it
    const m = tap({ hit: `asset:${d.id}`, on: on(3.2, 0.11, 0.7, 'wall', v(0, 1)), site: v(3.2, 0.5), high: 0.74 })
    expect(m.h).toBeGreaterThan(0.7)
    // and a clock goes on the wall behind the desk
    choose('wall-clock')
    const c = tap({ hit: `asset:${d.id}`, on: on(3.2, 0.11, 1.9, 'wall', v(0, 1)), site: v(3.2, 0.5), high: 1.1 })
    expect(c.h).toBeGreaterThan(1.2)
    expect(c.y).toBeLessThan(0.2)
  })

  it('makes the garden the first time that something is put out in it, and takes back the two together', () => {
    open()
    choose('garden-bench')
    const a = tap({ on: null, hit: null, site: v(12, 3), high: 0 })
    expect(S().project!.buildings.find((b) => b.id === a.buildingId)?.grounds).toBe(true)
    expect(a).toMatchObject({ x: 12, y: 3, h: 0 })
    S().undo()
    expect(S().project!.buildings.some((b) => b.grounds)).toBe(false)
    expect(all()).toEqual([])
    // up on the roof there is nowhere for it
    expect(putIn3D({ on: null, hit: null, site: v(3, 3), high: 5 }, () => {})).toBeUndefined()
    expect(S().said?.text).toMatch(/Tap the floor/)
  })
})

describe('a worktop', () => {
  it('takes what is on it and let into it along, and leaves it on what is under it when it is taken away', () => {
    open(6, 4)
    const washer = put('washing-machine', 2, 0.4)
    const top = put('worktop-2', 2, 0.4)
    const [hob, kettle, toaster] = [put('hob-induction', 2, 0.4), put('kettle', 2, 0.4), put('toaster-2', 2, 0.4)]
    // each beside the others, though the hob is as thin as its glass and all of them were put in the one place
    expect(Math.abs(kettle.x - hob.x)).toBeGreaterThan((kettle.w + hob.w) / 2 - 0.005)
    expect(Math.abs(toaster.x - hob.x)).toBeGreaterThan((toaster.w + hob.w) / 2 - 0.005)
    expect(Math.sign(toaster.x - hob.x)).toBe(-Math.sign(kettle.x - hob.x))
    const off = [hob, kettle, toaster].map((a) => a.x - top.x)
    dragThing(top.id, 'a', { at: v(4.4, 0.4) })
    expect(by(top.id).x).toBeGreaterThan(4)
    expect([hob, kettle, toaster].map((a) => by(a.id).x - by(top.id).x)).toEqual(off.map((n) => expect.closeTo(n, 3)))
    S().undo()
    S().mutate((d) => {
      letDown(d, top.id)
      d.assets = d.assets.filter((x) => x.id !== top.id)
    })
    // the hob is over the washing machine, and there is nothing but floor under the other two
    expect([hob, kettle, toaster].map((a) => by(a.id).h)).toEqual([washer.ht, 0, 0])
  })
})

describe('taking it away', () => {
  it('lets down what was stood on it', () => {
    open()
    const t = put('desk', 3, 0.5)
    const m = put('monitor', t.x, t.y)
    S().mutate((d) => {
      letDown(d, t.id)
      d.assets = d.assets.filter((x) => x.id !== t.id)
    })
    expect(by(m.id).h).toBe(0)
  })
})

describe('by a door', () => {
  it('keeps out of the way of it when it is put in, and goes there if it is dragged there', () => {
    open(6, 4, (p, at) => void addOpening(p, at.buildingId, at.levelId, { kind: 'door', x: 3, y: 0, angle: 0, width: 0.9, height: 2, sill: 0 }))
    const a = put('chest-3', 3.2, 0.4)
    expect(Math.abs(a.x - 3)).toBeGreaterThanOrEqual(0.45 + a.w / 2 - 0.01)
    dragThing(a.id, 'd', { at: v(3, 0.4) })
    expect(by(a.id).x).toBeCloseTo(3, 1)
  })
})
