import { describe, expect, it } from 'vitest'
import { openingWord } from './inwall'
import { asStyle, isGarageDoor, sizesOf, STYLE, styleOf, STYLES, wayThrough } from './openstyles'
import type { Opening, OpeningStyle } from './types'

const door = (width = 0.838, height = 1.981, more: Partial<Opening> = {}): Opening => ({ id: 'd', kind: 'door', x: 0, y: 0, angle: 0, width, height, sill: 0, ...more })
const out = { outside: true, high: 2.4 }
const between = { outside: false, high: 2.4 }

describe('what a door or a window with nothing said of it has always been drawn as', () => {
  it('goes by its size and by whether it is a way out', () => {
    const cases: [string, Opening, Parameters<typeof styleOf>[1], OpeningStyle][] = [
      ['between two rooms', door(0.76, 2), between, 'panel'],
      ['a pair of doors between two rooms', door(1.6, 2), between, 'panel'],
      ['the front door', door(0.9, 2.1), { ...out, front: true }, 'panel'],
      ['a back door', door(0.9, 2.1), out, 'half'],
      ['as wide as a single door goes', door(1.25, 2), out, 'half'],
      ['any wider', door(1.26, 2), out, 'french'],
      ['a wide front door', door(1.6, 2.1), { ...out, front: true }, 'french'],
      ['as wide as a pair of glass doors goes', door(2.6, 2.1), out, 'french'],
      ['any wider than that', door(2.61, 2.1), out, 'steel'],
      ['a wide one indoors', door(3, 2.1), between, 'steel'],
      ['a wide front one', door(3, 2.1), { ...out, front: true }, 'steel'],
      ['as tall as they are for people', door(0.9, 2.35), { outside: true, high: 5 }, 'half'],
      ['any taller', door(0.9, 2.36), { outside: true, high: 5 }, 'steel'],
      ['tall, with the ceiling lower than that', door(0.9, 3), { outside: true, high: 2.37 }, 'half'],
      ['tall, and the ceiling not', door(0.9, 3), { outside: true, high: 2.38 }, 'steel'],
      ['set up off the floor, so that it ends high up', door(0.9, 2, { sill: 0.4 }), { outside: true, high: 5 }, 'steel'],
    ]
    for (const [what, o, where, is] of cases) expect(styleOf(o, where), what).toBe(is)
  })

  it('has every window a casement, whatever its size and wherever it is', () => {
    for (const w of [0.3, 1.2, 6]) for (const where of [out, between]) expect(styleOf({ ...door(w, 3), kind: 'window', sill: 0.1 }, where)).toBe('casement')
  })

  it('is what it was given, if it was given anything that it can be', () => {
    expect(styleOf(door(3, 2.1, { style: 'bifold' }), out)).toBe('bifold')
    expect(styleOf(door(0.8, 2, { style: 'roller' }), between)).toBe('roller')
    // a door that was a window once, and a sort that this copy of the app has not heard of
    expect(styleOf(door(0.9, 2.1, { style: 'bay' }), out)).toBe('half')
    expect(styleOf({ ...door(1.2, 1.2), kind: 'window', style: 'french' }, out)).toBe('casement')
    expect(styleOf(door(0.9, 2.1, { style: 'revolving' as OpeningStyle }), out)).toBe('half')
    expect(styleOf(door(0.9, 2.1, { kind: 'gap', style: 'panel' }), out)).toBeUndefined()
  })
})

describe('what of a doorway can be walked through', () => {
  it('is all of a door that nothing is said of, and of an archway, and none of a window or a hatch', () => {
    expect(wayThrough(door(0.8))).toEqual([-0.4, 0.4])
    expect(wayThrough(door(0.8, 2, { kind: 'gap' }))).toEqual([-0.4, 0.4])
    expect(wayThrough(door(0.8, 1, { kind: 'gap', sill: 1 }))).toBeUndefined()
    expect(wayThrough(door(1.2, 2.2, { kind: 'window' }))).toBeUndefined()
  })
  it('is none of one that is shut, and all of one that is open', () => {
    expect(wayThrough(door(2.4, 2.1, { style: 'upover', open: 0 }))).toBeUndefined()
    expect(wayThrough(door(2.4, 2.1, { style: 'upover', open: 0.2 }))).toBeUndefined()
    expect(wayThrough(door(2.4, 2.1, { style: 'upover', open: 1 }))).toEqual([-1.2, 1.2])
  })
  it('is half of a sliding one at the most, on the side that it slides away from', () => {
    expect(wayThrough(door(2, 2.1, { style: 'sliding', open: 1 }))).toEqual([0, 1])
    expect(wayThrough(door(2, 2.1, { style: 'sliding', open: 1, hinge: 'other' }))).toEqual([-1, 0])
    expect(wayThrough(door(2, 2.1, { style: 'sliding', open: 0.5 }))).toEqual([0.5, 1])
    expect(wayThrough(door(2, 2.1, { style: 'sliding', open: 40 }))).toEqual([0, 1])
  })
  it('is none of one that is open so far as cannot be told', () => {
    for (const open of [NaN, 'wide', {}, null] as unknown as number[]) expect(wayThrough(door(2, 2.1, { style: 'sliding', open })), String(open)).toBeUndefined()
  })
})

describe('the table of them', () => {
  it('has every sort once, with a size that can be put in', () => {
    expect(new Set(STYLES.map((s) => s.id)).size).toBe(22)
    expect(new Set(STYLES.map((s) => s.label)).size).toBe(22)
    for (const s of STYLES) {
      expect(STYLE[s.id]).toBe(s)
      expect(s.sill, s.id).toBe(s.of === 'door' ? 0 : s.sill)
      const sizes = sizesOf(s.id)
      expect(sizes.some((x) => x.w === s.w && x.h === s.h && x.sill === s.sill && x.panels === s.panels), s.id).toBe(true)
      expect(new Set(sizes.map((x) => x.label)).size).toBe(sizes.length)
    }
    // one that this copy of the app has not heard of, on a job that has been opened in a later one
    for (const id of ['revolving', 'constructor'] as unknown as OpeningStyle[]) expect(sizesOf(id)).toEqual([])
  })
  it('puts one in with all that goes with it, and no taller than there is the height for', () => {
    expect(asStyle('bifold')).toEqual({ style: 'bifold', width: 3, height: 2.1, sill: 0, panels: 4 })
    expect(asStyle('upover', 2.4)).toEqual({ style: 'upover', width: 2.134, height: 2.134, sill: 0, open: 0 })
    expect(asStyle('bay', 2.4)).toEqual({ style: 'bay', width: 2.4, height: 1.5, sill: 0.6, out: 0.6 })
    expect(asStyle('shopfront', 2.4)).toEqual({ style: 'shopfront', width: 3, height: 1.95, sill: 0.4 })
    // under the eaves, where the wall is no higher than the sill would be
    expect(asStyle('louvre', 1.2)).toEqual({ style: 'louvre', width: 0.6, height: 0.3, sill: 0.85 })
    for (const s of STYLES) for (const high of [0.4, 1, 1.25, 1.5, 2, 2.4]) expect([asStyle(s.id, high).height >= 0.3, asStyle(s.id, high).sill >= 0], `${s.id} under ${high}`).toEqual([true, true])
    for (const id of ['revolving', 'constructor'] as unknown as OpeningStyle[]) expect(asStyle(id)).toEqual(asStyle('panel'))
  })
  it('knows a garage door from one that people come to', () => {
    expect(STYLES.filter((s) => isGarageDoor({ kind: 'door', style: s.id })).map((s) => s.id)).toEqual(['roller', 'upover', 'sectional', 'sidehung'])
    expect(isGarageDoor({ kind: 'door' })).toBe(false)
    // and so do the words that notes and the like have for them, which are written down apart from this table
    for (const s of STYLES) expect(/garage door|roller shutter/.test(openingWord({ kind: s.of, style: s.id })), s.id).toBe(isGarageDoor({ kind: s.of, style: s.id }))
    expect([openingWord({ kind: 'door', style: 'french' }), openingWord({ kind: 'window', style: 'roller' }), openingWord({ kind: 'gap' })]).toEqual(['door', 'window', 'archway'])
  })
})
