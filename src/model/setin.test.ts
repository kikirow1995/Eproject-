import { describe, expect, it } from 'vitest'
import { headAt } from '../geom/attic'
import { levelWalls, rectPoly, v } from '../geom/geom'
import { addAttic } from './attic'
import { sideOut } from './doormarks'
import { asStyle, lightsOf, sizesOf, STYLES } from './openstyles'
import { addOpening, addRoom, newProject } from './ops'
import { nextOpening, ofStyle, restyle, retype } from './setin'
import type { Opening } from './types'

const N = Math.PI / 2

/** Two rooms side by side, 6 m and 4 m wide and 5 m deep, under a ceiling at 2.4 m. */
function job() {
  const p = newProject('Doors')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(6, 5)), 'living')
  addRoom(p, b.id, l.id, rectPoly(v(6, 0), v(10, 5)), 'kitchen')
  const put = (o: Omit<Opening, 'id'>) => addOpening(p, b.id, l.id, o)!
  /** Whether it opens out of doors. */
  const opensOut = (o: Omit<Opening, 'id'>) => sideOut(levelWalls(l), o) * (o.swing ? -1 : 1) > 0
  return { p, b, l, put, opensOut }
}
const FRONT = { x: 3, y: 0, angle: 0 }
const BACK = { x: 3, y: 5, angle: 0 }
const BETWEEN = { x: 6, y: 2.5, angle: N }

describe('a door or a window that is put in', () => {
  it('is a plain one the size of the last plain one, with nothing else written on it', () => {
    const { p, l, put } = job()
    expect(nextOpening(p, l, BACK, 'window')).toEqual({ kind: 'window', ...BACK, width: 1.2, height: 1.2, sill: 0.9 })
    put({ kind: 'window', ...FRONT, width: 0.7, height: 1, sill: 1.1 })
    // the last one is of a style of its own, and no plain one is like it
    put(nextOpening(p, l, { ...FRONT, x: 1 }, 'window', 'sash'))
    expect(nextOpening(p, l, BACK, 'window')).toEqual({ kind: 'window', ...BACK, width: 0.7, height: 1, sill: 1.1 })
  })
  it('is as one of its style usually is, and then as the last one of that was made', () => {
    const { p, l, put } = job()
    expect(nextOpening(p, l, BACK, 'door', 'roller')).toEqual({ kind: 'door', ...BACK, ...asStyle('roller') })
    put({ ...nextOpening(p, l, BACK, 'door', 'roller'), width: 3, colour: '#2c463a', open: 1, hinge: 'other' })
    // its size and its colour, and not how it was left standing
    expect(nextOpening(p, l, { x: 8, y: 5, angle: 0 }, 'door', 'roller')).toEqual({ kind: 'door', x: 8, y: 5, angle: 0, ...asStyle('roller'), width: 3, colour: '#2c463a' })
    expect(nextOpening(p, l, FRONT, 'door', 'roller', { width: 2.438 })).toMatchObject({ width: 2.438, colour: '#2c463a' })
    // one from the library is as it is there
    expect(nextOpening(p, l, FRONT, 'door', 'roller', { lib: 'x' })).toEqual({ kind: 'door', ...FRONT, ...asStyle('roller'), lib: 'x' })
  })
  it('goes right up to the ceiling where it is a garage door that was asked for so high, and so does the next', () => {
    const { p, l, put } = job()
    const full = sizesOf('roller').find((x) => x.full)!
    expect(full.label).toBe('Floor to ceiling')
    const o = nextOpening(p, l, FRONT, 'door', 'roller', { height: full.h, sill: full.sill })
    expect(o).toMatchObject({ height: 2.4, sill: 0, width: 2.438 })
    put(o)
    expect(nextOpening(p, l, BACK, 'door', 'roller')).toMatchObject({ height: 2.4, sill: 0 })
    // one taller than the room is as tall as the room, and nobody has to know how high that is
    expect(ofStyle(l, BACK, 'roller', { height: 3.6 }).height).toBe(2.4)
    expect(ofStyle(l, BACK, 'sectional', { height: 2.4 }).height).toBe(2.4)
    // where nobody has said, and for every other sort, there is a bit of the wall over it
    l.height = 2.1
    expect(ofStyle(l, BACK, 'roller').height).toBeCloseTo(2.05)
    expect(ofStyle(l, BACK, 'french', { height: 3 }).height).toBeCloseTo(2.05)
  })
  it('is just like one that is there where it is to be another of that, whatever the last one was like', () => {
    const { p, l, put } = job()
    const red = put({ ...nextOpening(p, l, FRONT, 'door', 'roller'), width: 3, colour: '#8c2f2b', lib: 'red-one' })
    put({ ...nextOpening(p, l, { ...FRONT, x: 9 }, 'door', 'roller'), width: 1.8, colour: '#2c4a6e' })
    const made = { width: red.width, height: red.height, sill: red.sill, colour: red.colour, lib: red.lib }
    expect(nextOpening(p, l, BACK, 'door', 'roller', made, true)).toEqual({ kind: 'door', ...BACK, ...asStyle('roller'), ...made })
    // one that was left white is white, though the last was blue
    delete made.colour
    expect(nextOpening(p, l, BACK, 'door', 'roller', { ...made, lib: undefined }, true).colour).toBeUndefined()
    // and a plain one from a taller room goes under the ceiling of this
    expect(nextOpening(p, l, BACK, 'door', undefined, { width: 1, height: 2.6, sill: 0 }, true)).toMatchObject({ width: 1, height: 2.35, sill: 0 })
  })
  it('is all of it in its wall and under the ceiling, whatever style it is', () => {
    const { p, l } = job()
    l.height = 1.9
    for (const s of STYLES) {
      const o = nextOpening(p, l, { x: 9.9, y: 5, angle: 0 }, s.of, s.id)
      expect(o.x + o.width / 2, s.id).toBeLessThan(10)
      expect(o.sill + o.height, s.id).toBeLessThanOrEqual(1.85 + 1e-9)
      expect(o.sill, s.id).toBeGreaterThanOrEqual(0)
    }
  })
  it('is under the slopes of the roof in the end wall of an attic, plain or of any style', () => {
    const { p, b } = job()
    b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    const l = addAttic(b)!
    const end = levelWalls(l).find((w) => Math.abs(w.a.x - w.b.x) < 0.01)!
    const at = { x: end.a.x, y: 2.5, angle: N }
    for (const s of [undefined, ...STYLES.filter((x) => x.moves !== 'up')]) {
      const o = nextOpening(p, l, at, s?.of ?? 'window', s?.id)
      for (const y of [o.y - o.width / 2, o.y + o.width / 2]) expect(headAt(b, l, v(o.x, y)), s?.id ?? 'plain').toBeGreaterThanOrEqual(o.sill + o.height)
      expect(o.height, s?.id ?? 'plain').toBeGreaterThan(o.kind === 'door' ? 1.6 : 0.4)
    }
    // where the roof is down at the floor nothing would go under it: that is left as it was asked for
    expect(nextOpening(p, l, { x: 3, y: 0, angle: 0 }, 'window')).toMatchObject({ width: 1.2, height: 1.2 })
  })
  it('has as many leaves as there is the width for', () => {
    const { l } = job()
    const n = (o: Omit<Opening, 'id'>) => lightsOf(o)
    expect(n(ofStyle(l, BACK, 'bifold'))).toBe(4)
    expect(n(ofStyle(l, BACK, 'bifold', { width: 4.5 }))).toBe(6)
    expect(n(ofStyle(l, BACK, 'bifold', { width: 4.5, panels: 5 }))).toBe(5)
    // cut down to the 5 m that there is of that wall
    expect(ofStyle(l, { x: 10, y: 2.5, angle: N }, 'bifold', { width: 6, panels: 8 }).width).toBe(5)
    expect(n(ofStyle(l, { x: 10, y: 2.5, angle: N }, 'bifold', { width: 6, panels: 8 }))).toBe(7)
  })
  it('opens the way that those of its style do, whichever wall it is in', () => {
    const { l, opensOut } = job()
    for (const at of [FRONT, BACK, { x: 0, y: 2, angle: N }, { x: 10, y: 2, angle: N }]) {
      for (const id of ['french', 'bifold', 'steel', 'sidehung'] as const) expect(opensOut(ofStyle(l, at, id)), id).toBe(true)
      for (const id of ['panel', 'half', 'glazed', 'stable', 'shopdoor'] as const) expect(opensOut(ofStyle(l, at, id)), id).toBe(false)
    }
    // between two rooms nobody has said which
    expect(ofStyle(l, BETWEEN, 'french')).not.toHaveProperty('swing')
    expect(opensOut(ofStyle(l, FRONT, 'panel', { swing: 'other' }))).toBe(true)
  })
})

describe('a door or a window made another style', () => {
  it('stays where it is, as big as it was and hung as it was, if those are had that big', () => {
    const { p, l, put } = job()
    const o = put({ kind: 'door', ...BACK, width: 0.9, height: 2.02, sill: 0, hinge: 'other', swing: 'other', notes: 'x' } as never)
    const was = { ...o }
    restyle(l, o, 'half')
    expect(o).toEqual({ ...was, style: 'half' })
    restyle(l, o, undefined)
    expect(o).toEqual(was)
    expect(p.buildings[0].levels[0].openings).toHaveLength(1)
  })
  it('is given the usual size where they are not, all of it in its wall', () => {
    const { l, put } = job()
    const o = put({ kind: 'door', x: 0.6, y: 5, angle: 0, width: 0.8, height: 2, sill: 0 })
    restyle(l, o, 'upover')
    expect(o).toMatchObject({ style: 'upover', width: 2.134, height: 2.134, open: 0 })
    expect(o.x - o.width / 2).toBeGreaterThanOrEqual(0)
    // another of the same width stays that wide, and shut, or open if it was open
    o.width = 2.6
    o.open = 1
    restyle(l, o, 'sectional')
    expect(o).toMatchObject({ width: 2.6, open: 1 })
    restyle(l, o, 'half')
    expect(o).toMatchObject({ width: 0.838, height: 1.981 })
    expect(o).not.toHaveProperty('open')
  })
  it('keeps nothing of what it was only for being the style that it was', () => {
    const { l, put } = job()
    const o = put({ ...ofStyle(l, BACK, 'bay'), colour: '#383e42', bars: 2, frosted: true })
    restyle(l, o, 'sash')
    expect(o).toMatchObject({ style: 'sash', colour: '#383e42', bars: 2, frosted: true })
    expect(o).not.toHaveProperty('out')
    restyle(l, o, undefined)
    expect(Object.keys(o).sort()).toEqual(['angle', 'height', 'id', 'kind', 'sill', 'width', 'x', 'y'])
  })
  it('is turned to open out if those do, and left as it was hung if it did already', () => {
    const { l, put, opensOut } = job()
    const o = put({ kind: 'door', ...FRONT, width: 1.6, height: 2.1, sill: 0 })
    expect(opensOut(o)).toBe(false)
    restyle(l, o, 'french')
    expect(opensOut(o)).toBe(true)
    delete o.swing
    restyle(l, o, 'bifold')
    expect(opensOut(o)).toBe(false)
  })
})

describe('a door made a window, and an archway filled', () => {
  it('is where it was, with nothing left of what it was', () => {
    const { l, put } = job()
    const o = put({ ...ofStyle(l, BACK, 'stable'), colour: '#383e42', open: 0.5 })
    retype(l, o, 'window')
    expect(o).toMatchObject({ kind: 'window', x: 3, y: 5, width: 0.838, height: 1.2, sill: 0.9 })
    for (const k of ['style', 'colour', 'open']) expect(o).not.toHaveProperty(k)
    retype(l, o, 'gap')
    expect(o).toMatchObject({ kind: 'gap', sill: 0, height: 2.4 })
    // up to the ceiling there is the height for a door of the usual height, and no more
    retype(l, o, 'door')
    expect(o).toMatchObject({ kind: 'door', sill: 0, height: 2 })
    Object.assign(o, { kind: 'gap', height: 2.1 })
    retype(l, o, 'door')
    expect(o.height).toBe(2.1)
  })
})
