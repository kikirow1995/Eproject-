import { beforeEach, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { asItStands, inHand, sizesSaid, takesLike, workDoor } from './doorway'
import { asStyle, sizesOf, STYLES } from './openstyles'
import { operateAt, setOperate } from './operate'
import { addLevel, addOpening, addRoom, findOpening, newProject } from './ops'
import { nextOpening } from './setin'
import { useStore } from './store'
import type { Opening, Project } from './types'

/** A house of two storeys with a door on each, and a window. */
function house() {
  const p = newProject('Doors')
  const b = p.buildings[0]
  const g = b.levels[0]
  const f = addLevel(p, b.id)!
  for (const l of [g, f]) addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living')
  const put = (l: string, kind: 'door' | 'window', x: number) => addOpening(p, b.id, l, { kind, x, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })!.id
  return { p, ids: { down: put(g.id, 'door', 1), window: put(g.id, 'window', 3), up: put(f.id, 'door', 1) } }
}
const open = (p: Project) => useStore.setState((s) => ({ project: p, own: null, past: [], future: [], ui: { ...s.ui, operate: false, doors: undefined, viewAs: false } }))
const st = () => useStore.getState()
const stands = (id: string) => findOpening(st().project!, id)!.o.open

describe('opening and shutting a door', () => {
  beforeEach(() => open(house().p))
  const [down, window] = [() => st().project!.buildings[0].levels[0].openings[0].id, () => st().project!.buildings[0].levels[0].openings[1].id]

  it('changes the job, and can be taken back', () => {
    const id = down()
    // one of which nothing has been said stands open
    expect(workDoor(id)).toBe(true)
    expect(stands(id)).toBe(0)
    workDoor(id)
    expect(stands(id)).toBe(1)
    workDoor(id, 0.5)
    expect(stands(id)).toBe(0.5)
    workDoor(id)
    expect(stands(id)).toBe(0)
    while (st().past.length) st().undo()
    expect(stands(id)).toBeUndefined()
  })
  it('is for doors only', () => {
    const was = st().project
    expect([workDoor(window()), workDoor('nothing')]).toEqual([false, false])
    expect(st().project).toBe(was)
  })
  it('is on the screen alone for whoever may change nothing, or is working the switches', () => {
    const id = down()
    const was = st().project
    st().setUi({ viewAs: true })
    workDoor(id)
    expect(st().ui.doors).toEqual({ [id]: 0 })
    workDoor(id)
    expect(st().ui.doors).toEqual({ [id]: 1 })
    st().setUi({ viewAs: false })
    // taken up afresh, everything is as it was drawn
    setOperate(true)
    expect(st().ui.doors).toBeUndefined()
    operateAt({ t: 'opening', id })
    expect(st().ui.doors).toEqual({ [id]: 0 })
    // a double tap is one tap
    operateAt({ t: 'opening', id })
    expect(st().ui.doors).toEqual({ [id]: 0 })
    expect(st().project).toBe(was)
    expect(st().past).toHaveLength(0)
  })
})

describe('the job as its doors stand on the screen', () => {
  it('is the very same job where none of them has been moved, and the same storeys where none is on them', () => {
    const { p, ids } = house()
    expect(asItStands(p, undefined)).toBe(p)
    expect(asItStands(p, {})).toBe(p)
    expect(asItStands(p, { [ids.window]: 0, gone: 1 })).toBe(p)
    const now = asItStands(p, { [ids.down]: 0 })
    expect(findOpening(now, ids.down)!.o.open).toBe(0)
    expect(findOpening(p, ids.down)!.o).not.toHaveProperty('open')
    expect(now.buildings[0].levels[1]).toBe(p.buildings[0].levels[1])
    expect(now.buildings[0].levels[0].rooms).toBe(p.buildings[0].levels[0].rooms)
    // asked for again, it is the same as it was the last time: nothing is drawn afresh for it
    expect(asItStands(p, { [ids.down]: 0 }).buildings[0]).toBe(now.buildings[0])
    expect(asItStands(p, { [ids.down]: 1 }).buildings[0]).not.toBe(now.buildings[0])
  })
})

describe('what the tool in hand puts in', () => {
  it('is a plain one until a style is chosen, but a garage door is always of some sort', () => {
    expect(inHand({ tool: 'select' })).toBeUndefined()
    expect(inHand({ tool: 'door' })).toEqual({ kind: 'door', style: undefined })
    expect(inHand({ tool: 'garage', doorStyle: 'half' })).toEqual({ kind: 'door', style: 'upover' })
    expect(inHand({ tool: 'window', windowStyle: 'sash', doorStyle: 'half' })).toEqual({ kind: 'window', style: 'sash' })
  })
  it('is of the size that was chosen, for as long as it is that style', () => {
    const size = { style: 'roller', at: 7 } as const
    expect(inHand({ tool: 'garage', garageStyle: 'roller', openingSize: size })?.made).toEqual({ width: 4.267, height: 2.134, sill: 0 })
    expect(inHand({ tool: 'garage', garageStyle: 'upover', openingSize: size })?.made).toBeUndefined()
    expect(inHand({ tool: 'garage', garageStyle: 'roller', openingSize: { style: 'roller', at: 99 } })?.made).toBeUndefined()
    // from the floor to the ceiling it is as wide as it would have been
    expect(inHand({ tool: 'garage', garageStyle: 'roller', openingSize: { style: 'roller', at: 0 } })?.made).toEqual({ height: Infinity, sill: 0 })
  })
  it('is as the last one of its style was made, and the list of sizes says so and has the usual one to choose', () => {
    const { p } = house()
    const l = p.buildings[0].levels[0]
    const next = (at?: number) => {
      const { kind, style, made, alone } = inHand({ tool: 'door', doorStyle: 'french', openingSize: at === undefined ? undefined : { style: 'french', at } })!
      return nextOpening(p, l, { x: 2, y: 3, angle: 0 }, kind, style, made, alone)
    }
    const { width, height } = asStyle('french')
    expect(sizesSaid(p, 'door', 'french')).toEqual({ first: 'Usual size', usual: -1 })
    expect(next()).toMatchObject({ width, height })
    addOpening(p, p.buildings[0].id, l.id, { ...next(), width: 1.35, height: 2.3, colour: '#8c2f2b' })
    const said = sizesSaid(p, 'door', 'french')
    expect(said.first).toBe('The same as the last')
    expect(next()).toMatchObject({ width: 1.35, height: 2.3, colour: '#8c2f2b' })
    // the usual one is as big as it always was, and is still painted as the last was
    expect(next(said.usual)).toMatchObject({ width, height, colour: '#8c2f2b' })
    // the usual size of each is among those that it is sold in
    for (const s of STYLES.filter((x) => sizesOf(x.id).length > 1)) {
      addOpening(p, p.buildings[0].id, l.id, { kind: s.of, x: 1, y: 3, angle: 0, ...asStyle(s.id) })
      expect(sizesSaid(p, s.of, s.id).usual, s.id).toBeGreaterThanOrEqual(0)
    }
  })
  it('is the same again as the one that is picked out, and not only the same style', () => {
    const at = { id: 'x', x: 1, y: 0, angle: 0 }
    const size = { width: 0.838, height: 1.981, sill: 0 }
    const red: Opening = { ...at, ...size, kind: 'door', style: 'panel', colour: '#8c2f2b', lib: 'red-front-door', open: 0, hinge: 'other', swing: 'other' }
    expect(takesLike(red)).toEqual({ openingSize: undefined, doorStyle: 'panel', openingLike: { ...size, colour: '#8c2f2b', lib: 'red-front-door' } })
    expect(inHand({ tool: 'door', ...takesLike(red) })).toEqual({ kind: 'door', style: 'panel', made: { ...size, colour: '#8c2f2b', lib: 'red-front-door' }, alone: true })
    expect(takesLike({ ...at, ...size, kind: 'door', style: 'sectional', bars: 4 })).toEqual({ openingSize: undefined, garageStyle: 'sectional', openingLike: { ...size, bars: 4 } })
    expect(takesLike({ ...at, ...size, kind: 'window', frosted: true })).toEqual({ openingSize: undefined, windowStyle: undefined, openingLike: { ...size, frosted: true } })
  })
})
