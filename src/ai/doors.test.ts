import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { asStyle, STYLES } from '../model/openstyles'
import type { Opening, Project } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { describeFloor } from './describe'
import { colourSaid, garageDoor, lookOf, openSaid, patioDoor, styleIn } from './doors'
import { readPlan } from './plan'
import { refsOf } from './refs'

/** A house with a garage on the side of it, and whatever doors and windows it is asked for with. */
function house(doors: object[], windows: object[] = []) {
  const p = newProject('Doors')
  const { plan, wrong } = readPlan({ wiring: 'none', buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'Hall', box: [0, 0, 2, 6] }, { name: 'Kitchen', box: [2.1, 0, 5, 6] }, { name: 'Garage', box: [7.2, 0, 5.4, 6] }], doors, windows }] }] })
  expect(wrong).toEqual([])
  const { look } = buildPlan(p, plan)
  const [b] = p.buildings
  return { p, b, l: b.levels[0], look }
}
const garage = (more: object) => house([{ between: ['Garage', 'outside'], wall: 'bottom', ...more }])
const one = (l: { openings: Opening[] }): Opening => {
  expect(l.openings).toHaveLength(1)
  return l.openings[0]
}
const tell = (p: Project, o: Opening, set: object) => applyChanges(p, [{ id: refsOf(p)('opening', o.id), set }])

describe('a door in words', () => {
  it('is the sort that it says', () => {
    const of = (x: string) => styleIn(x, 'door')
    for (const s of STYLES) expect(styleIn(s.id, s.of), s.id).toBe(s.id)
    // and by the name that is on its picture
    for (const s of STYLES) expect(styleIn(s.label, s.of), s.label).toBe(s.id)
    expect(['Up and over', 'up & over door', 'roller garage door', 'electric roller shutter', 'bi-fold', 'folding doors', 'Patio door', 'half glazed', 'a garage door'].map(of)).toEqual(['upover', 'upover', 'roller', 'roller', 'bifold', 'bifold', 'sliding', 'half', 'upover'])
    expect(of('plain')).toBe('plain')
    for (const x of ['', 'portcullis', 7, null, undefined, {}, ['upover']]) expect(styleIn(x, 'door')).toBeUndefined()
    expect(styleIn('sash', 'door')).toBeUndefined()
  })
  it('has the colour that it says, by number or by name', () => {
    expect([colourSaid('#383E42'), colourSaid('anthracite'), colourSaid('Red')]).toEqual(['#383e42', '#383e42', '#8c2f2b'])
    for (const x of ['url(#x)', 'mauve', '#fff', 12, null]) expect(colourSaid(x)).toBeUndefined()
  })
  it('stands as far open as it says', () => {
    expect([0, 1, 0.4, '0.5', 'shut', 'Closed', 'open', 'half open', true, false].map(openSaid)).toEqual([0, 1, 0.4, 0.5, 0, 0, 1, 0.5, 1, 0])
    for (const x of [2, -1, NaN, 'wide', null, undefined]) expect(openSaid(x)).toBeUndefined()
  })
  it('is one for two cars if it is that wide, and glass that slides if it is too wide to be a pair', () => {
    expect([garageDoor(), garageDoor(2.4), garageDoor(4.27)]).toEqual(['upover', 'upover', 'sectional'])
    expect([patioDoor(), patioDoor(1.8), patioDoor(3)]).toEqual(['french', 'french', 'sliding'])
  })
})

describe('doors and windows that the AI builds', () => {
  it('a garage door is one, shut, and in the outside wall that was said', () => {
    for (const kind of ['garage', 'garage door', 'Garage doors']) expect(one(garage({ kind }).l)).toMatchObject({ kind: 'door', style: 'upover', open: 0, width: 2.134, height: 2.134, y: 6 })
    expect(one(garage({ kind: 'garage', width: 4.2 }).l)).toMatchObject({ style: 'sectional', width: 4.2 })
    expect(one(garage({ kind: 'double garage door' }).l)).toMatchObject({ style: 'sectional', width: 4.267 })
    expect(one(garage({ kind: 'door', style: 'roller', colour: '#383e42', open: 1 }).l)).toMatchObject({ style: 'roller', open: 1, colour: '#383e42', width: 2.438 })
    expect(one(garage({ kind: 'roller shutter' }).l)).toMatchObject({ style: 'roller', open: 0 })
  })
  it('a light outside a garage goes by the door that people use, and by the garage door if there is no other', () => {
    const light = (doors: object[]) => {
      const p = newProject('Light')
      const { plan, wrong } = readPlan({ wiring: 'items', buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'Garage', box: [0, 0, 6, 5] }], doors, items: [{ kind: 'floodlight', room: 'Garage', outside: true }] }] }] })
      expect(wrong).toEqual([])
      buildPlan(p, plan)
      return p.points.find((x) => x.kind === 'floodlight')!
    }
    const [car, people] = [{ between: ['Garage', 'outside'], wall: 'bottom', kind: 'garage' }, { between: ['Garage', 'outside'], wall: 'right' }]
    expect(light([car, people]).x).toBeGreaterThan(5.9)
    expect(light([car]).y).toBeGreaterThan(4.9)
  })
  it('a plain one is as it always was', () => {
    const { l } = house([{ between: ['Hall', 'Kitchen'] }, { between: ['Hall', 'outside'] }, { between: ['Kitchen', 'outside'], kind: 'double' }, { between: ['Hall', 'Kitchen'], kind: 'opening' }], [{ room: 'Kitchen' }])
    for (const o of l.openings) for (const k of ['style', 'colour', 'open', 'panels', 'bars', 'frosted', 'out']) expect(o, o.kind).not.toHaveProperty(k)
    expect(l.openings.map((o) => o.kind).sort()).toEqual(['door', 'door', 'door', 'gap', 'window'])
  })
  it('a pair out to the garden opens out, unless it was said to open in', () => {
    const [out, into] = [undefined, 'Kitchen'].map((opens_into) => one(house([{ between: ['Kitchen', 'outside'], wall: 'bottom', style: 'french', opens_into }]).l))
    // in the wall along the bottom, the side that a door opens to if nothing is said is down the page, and out of doors
    const goes = (o: Opening) => Math.cos(o.angle) * (o.swing ? -1 : 1)
    expect([goes(out), goes(into)].map(Math.sign)).toEqual([1, -1])
    expect(out).toMatchObject({ style: 'french', panels: 2, width: 1.5 })
    expect(one(house([{ between: ['Kitchen', 'outside'], kind: 'patio', width: 3.2 }]).l)).toMatchObject({ style: 'sliding', width: 3.2 })
    expect(one(house([{ between: ['Kitchen', 'outside'], kind: 'bifold' }]).l)).toMatchObject({ style: 'bifold', width: 3 })
  })
  it('a door of a sort between two rooms opens into the room, and not out into the hall', () => {
    const o = one(house([{ between: ['Hall', 'Kitchen'], style: 'half' }]).l)
    expect(o).toMatchObject({ style: 'half', width: 0.838 })
    // the kitchen is to the right of the hall
    expect(-Math.sin(o.angle) * (o.swing ? -1 : 1)).toBeCloseTo(1)
  })
  it('a window of a sort is as those are, in the colour that was said', () => {
    const { l } = house([], [{ room: 'Kitchen', wall: 'top', style: 'bay', colour: 'white' }, { room: 'Hall', wall: 'top', style: 'sash', frosted: true, bars: 2 }, { room: 'Garage', wall: 'top', frosted: true }])
    expect(l.openings.map((o) => o.style)).toEqual(['bay', 'sash', undefined])
    expect(l.openings[0]).toMatchObject({ kind: 'window', width: 2.4, sill: 0.6, out: 0.6, colour: '#f3f3f0' })
    expect(l.openings[1]).toMatchObject({ frosted: true, bars: 2, width: 0.9 })
    expect(l.openings[2]).toMatchObject({ frosted: true, width: 1.2, sill: 0.9 })
  })
})

describe('a door that the AI changes', () => {
  it('is another sort where it stands, and can be opened, shut and painted', () => {
    const { p, l } = garage({ kind: 'garage' })
    const o = one(l)
    const at = [o.x, o.y]
    expect(tell(p, o, { style: 'roller shutter', colour: 'Anthracite', open: 'open' }).wrong).toEqual([])
    expect(o).toMatchObject({ style: 'roller', colour: '#383e42', open: 1 })
    expect([o.x, o.y]).toEqual(at)
    expect(tell(p, o, { open: 0 }).done[0]).toContain('roller shutter (style roller), shut')
    expect(tell(p, o, { style: 'plain', colour: 'none' }).wrong).toEqual([])
    for (const k of ['style', 'open', 'colour']) expect(o).not.toHaveProperty(k)
  })
  it('is made of a window, or of an archway, by its sort alone', () => {
    const { p, l } = house([{ between: ['Garage', 'outside'], wall: 'bottom', kind: 'opening', width: 2.4, height: 2.1 }], [{ room: 'Kitchen', wall: 'bottom' }])
    const [gap, win] = [l.openings.find((o) => o.kind === 'gap')!, l.openings.find((o) => o.kind === 'window')!]
    expect(tell(p, gap, { kind: 'garage door' }).wrong).toEqual([])
    expect(gap).toMatchObject({ kind: 'door', style: 'upover', width: 2.4, height: 2.1, open: 0 })
    expect(tell(p, win, { style: 'french' }).wrong).toEqual([])
    expect(win).toMatchObject({ kind: 'door', style: 'french', sill: 0 })
    expect(tell(p, win, { kind: 'window', style: 'sash', height: 1.5 }).wrong).toEqual([])
    expect(win).toMatchObject({ kind: 'window', style: 'sash', height: 1.5 })
  })
  it('says what it could not make out, and does the rest', () => {
    const { p, l } = garage({ kind: 'garage' })
    const o = one(l)
    const { wrong } = tell(p, o, { style: 'portcullis', colour: 'mauve', panels: 99, width: 2.3 })
    expect(wrong.join('\n')).toContain('no style of door or window called "portcullis"')
    expect(wrong.join('\n')).toMatch(/colour.*panels|panels.*colour/s)
    expect(o).toMatchObject({ style: 'upover', width: 2.3 })
    expect(o).not.toHaveProperty('panels')
  })
})

describe('what the AI is told of a door', () => {
  it('is its sort and how it stands, and nothing more of a plain one', () => {
    const { p, b, l } = garage({ kind: 'garage', colour: '#2c4a6e' })
    expect(describeFloor(p, b, l)).toMatch(/DOOR \S+ in the bottom outside wall of Garage at \[[\d., ]+\], 2\.13 × 2\.13, up-and-over garage door \(style upover\), shut, colour #2c4a6e$/m)
    const at = { id: 'x', x: 0, y: 0, angle: 0 }
    expect(lookOf({ ...at, kind: 'door', width: 0.8, height: 2, sill: 0 })).toBe('')
    expect(lookOf({ ...at, kind: 'door', ...asStyle('sliding'), open: 0.5 })).toBe(', sliding doors (style sliding), open 50%, 2 panels')
    // what is not a number, or a colour, is no part of it
    expect(lookOf({ ...at, kind: 'window', width: 1, height: 1, sill: 1, colour: 'red" onload', panels: 'x' as never })).toBe('')
  })
})
