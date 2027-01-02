import { beforeEach, beforeAll, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { fabricOf, halfOut, onSide } from './fabric'
import { fitted, overhangs } from './fabricplace'
import { addGround } from './ground'
import { loadShelf } from './library'
import { addLevel, addRoom, newProject } from './ops'
import { choose, dragThing, makeFit, putThing, resize, setTurn, turnThing } from './putting'
import { footprint } from './stand'
import { useStore } from './store'
import type { Asset, Project } from './types'

beforeAll(async () => {
  await loadShelf()
})
const S = () => useStore.getState()

/** A house 6 by 5, with a first floor that goes out 2 metres past it over the drive. */
function extended(): Project {
  const p = newProject('t')
  const b = p.buildings[0]
  addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(6, 5)), 'living', 'Lounge')
  const up = addLevel(p, b.id)!
  addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(8, 5)), 'bedroom', 'Bedroom')
  return p
}
let p: Project
const levels = () => S().project!.buildings[0].levels
const at = (x: number, y: number, n = 0, more = {}) => ({ buildingId: p.buildings[0].id, levelId: levels()[n].id, x, y, ...more })
const asset = (id: string | undefined): Asset => S().project!.assets.find((a) => a.id === id)!
const put = (lib: string, spot: ReturnType<typeof at>): Asset => {
  choose(lib)
  return asset(putThing(spot))
}
beforeEach(() => {
  p = extended()
  S().setUi({ placeLooks: undefined, placeTurn: 0 })
  useStore.setState({ project: p })
})

describe('a pillar', () => {
  it('goes in under the corner of a storey that goes out over the ground, level with the outside of it, and up to the underside', () => {
    const l = levels()
    const a = put('pillar-square', at(7.8, 4.9))
    const pts = footprint(a)
    const ext = Math.max(...pts.map((q) => q.x)) - 8
    expect(ext).toBeGreaterThan(0.05)
    expect(Math.max(...pts.map((q) => q.y)) - 5).toBeCloseTo(ext, 3)
    expect(a.h).toBe(0)
    expect(a.ht).toBeCloseTo(l[0].height, 3)
    expect(overhangs(S().project!.buildings[0], l[0])).toHaveLength(1)
  })
  it('stands on the ground as that is there, and is as tall as that makes it', () => {
    addGround(p, 'paving', rectPoly(v(6.2, -1), v(12, 7)), { level: -0.2 })
    useStore.setState({ project: p })
    const a = put('pillar-round', at(7.7, 0.1))
    expect(a.h).toBeCloseTo(-0.2, 3)
    expect(a.h + a.ht).toBeCloseTo(levels()[0].height, 3)
  })
  it('is for the ground floor where it is put in from upstairs, outside', () => {
    const a = put('pillar-steel', at(10, 2, 1))
    expect(a.levelId).toBe(levels()[0].id)
    expect(a.ht).toBe(2.4)
  })
  it('goes up to the ceiling indoors, and can be any size', () => {
    const a = put('post-timber', at(3, 2.5))
    expect(a.h + a.ht).toBeCloseTo(levels()[0].height, 3)
    resize(a.id, { w: 1.25, d: 0.8 })
    resize(a.id, { ht: 9 })
    expect(asset(a.id)).toMatchObject({ w: 1.25, d: 0.8, ht: 9 })
    makeFit(a.id, 'up')
    expect(asset(a.id).ht).toBeCloseTo(levels()[0].height, 3)
  })
  it('is as big as was asked for before it goes in, and stays flush when it is made bigger', () => {
    S().setUi({ placeLooks: { 'pillar-square': { w: 0.45, d: 0.45, faced: 'render-white' } } })
    const a = put('pillar-square', at(7.8, 4.9))
    expect(a).toMatchObject({ w: 0.45, d: 0.45, faced: 'render-white' })
    const edge = a.x + a.w / 2
    resize(a.id, { w: 0.6 })
    const b = asset(a.id)
    expect(b.x + b.w / 2).toBeCloseTo(edge, 3)
  })
  it('can be dragged and turned', () => {
    const a = put('pillar-square', at(7.8, 4.9))
    dragThing(a.id, 'k', { at: v(7.05, 2.5) })
    expect(asset(a.id).y).toBeCloseTo(2.5, 2)
    setTurn(a.id, 45)
    expect(asset(a.id).angle).toBeCloseTo(Math.PI / 4)
  })
})

describe('a beam', () => {
  it('goes the shorter way from wall to wall, up against the ceiling, and the other way when it is turned', () => {
    const a = put('beam-timber', at(2, 2.4))
    expect(a.w).toBeGreaterThan(4.5)
    expect(a.w).toBeLessThan(5)
    expect(a.h + a.ht).toBeCloseTo(levels()[0].height, 3)
    turnThing(a.id)
    expect(asset(a.id).w).toBeGreaterThan(5.5)
    resize(a.id, { ht: 0.3 })
    expect(asset(a.id).h + 0.3).toBeCloseTo(levels()[0].height, 3)
  })
  it('goes across from one pillar to the next out in the open', () => {
    put('pillar-square', at(10, 1))
    put('pillar-square', at(10, 4))
    const a = put('beam-timber', at(10.1, 2.5))
    expect(a.w).toBeCloseTo(3.33, 1)
    expect(a.h).toBeCloseTo(2.4, 2)
  })
})

describe('a section of a wall', () => {
  it('goes on the side of the wall that is tapped, at the height it is tapped at, and no further than the wall does', () => {
    const a = put('wall-section', at(3, -0.3, 0, { up: 1.5 }))
    expect(a.y).toBeLessThan(-0.05)
    expect(a.h + a.ht / 2).toBeCloseTo(1.5, 1)
    makeFit(a.id, 'wall')
    const b = asset(a.id)
    expect(b.w).toBeGreaterThan(6.1)
    makeFit(a.id, 'tall')
    expect(asset(a.id).h).toBe(0)
    expect(asset(a.id).ht).toBeCloseTo(levels()[1].elevation, 2)
  })
  it('goes indoors between the faces of the other walls', () => {
    const a = put('wall-section', at(3, 0.3))
    expect(a.y).toBeGreaterThan(0.05)
    const to = fitted(S().project!, a, 'wall')!
    expect(to.w).toBeLessThan(6)
    expect(to.w).toBeGreaterThan(5.5)
  })
  it('has its back to the wall however far it stands out', () => {
    const a = put('wall-frame', at(3, -0.3))
    expect(a).toMatchObject({ frame: 0.215, d: 0.215 })
    const back = a.y + a.d / 2
    resize(a.id, { d: 0.103 })
    const b = asset(a.id)
    expect(b.y + b.d / 2).toBeCloseTo(back, 3)
  })
})

describe('an open ceiling', () => {
  it('stays inside the room, and can be all of it', () => {
    const a = put('open-ceiling', at(0.3, 0.3))
    expect(Math.min(...footprint(a).map((q) => q.x))).toBeGreaterThan(0.04)
    makeFit(a.id, 'room')
    expect(asset(a.id).w).toBeGreaterThan(5.5)
    choose('open-ceiling')
    expect(putThing(at(12, 12))).toBeUndefined()
  })
})

describe('the sides of a pillar', () => {
  const a = { lib: 'pillar-square', x: 2, y: 3, w: 0.4, d: 0.2, angle: 0 } as Asset
  it('are as far from the middle as it is broad that way', () => {
    expect(halfOut(a, 0)).toBeCloseTo(0.2)
    expect(halfOut(a, Math.PI / 2)).toBeCloseTo(0.1)
    expect(fabricOf(a)?.built).toBe('pillar')
  })
  it('take what is put on the one that is tapped', () => {
    expect(onSide(a, { x: 2.3, y: 3.02 })).toMatchObject({ x: 2, y: 3, angle: 0 })
    expect(onSide(a, { x: 1.9, y: 2.7 })).toMatchObject({ y: 3, angle: -Math.PI / 2 })
    expect(onSide(a, { x: 2, y: 3.1 }, { x: 0, y: 1 }).angle).toBeCloseTo(Math.PI / 2)
  })
})
