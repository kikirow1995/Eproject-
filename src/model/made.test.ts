// What somebody has made of their own, with no account: it is kept with the settings, and everything that is chosen from finds it there.

import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadShelf, type LibThing } from './library'
import { anotherName, cannotKeep, dropMine, keepMine, madeBy, madeNow, mineNow, MOST, useMade } from './made'
import { defaultSettings, STOPPED, useStore } from './store'

const S = () => useStore.getState()
const thing = (id: string, more: Partial<LibThing> = {}): LibThing => ({ id, v: 1, kind: 'item', name: `Stool ${id}`, group: 'Seating', made: 'you', spec: { t: 'model', w: 1, d: 1, ht: 1, stands: 'floor', code: 'STL', parts: [{ s: 'box', size: [1, 1, 1], at: [0, 0.5, 0], tone: '#8a5a3c' }] }, ...more })
const NONE = useMade.getState()
beforeAll(() => loadShelf())
beforeEach(() => {
  useStore.setState({ settings: defaultSettings(), locked: false })
  useMade.setState(NONE, true)
})

describe('with no account', () => {
  it('is kept, changed and taken out again with the settings', () => {
    keepMine(thing('a'))
    keepMine(thing('b'))
    keepMine({ ...thing('a'), v: 2, name: 'Tall stool' })
    expect(S().settings.myThings?.map((t) => t.name)).toEqual(['Tall stool', 'Stool b'])
    expect(madeBy('a')).toMatchObject({ v: 2, name: 'Tall stool', updated: expect.any(String) })
    dropMine('a')
    dropMine('b')
    expect(S().settings).not.toHaveProperty('myThings')
    expect([madeBy('a'), mineNow()]).toEqual([undefined, []])
  })

  it('is one list for as long as nothing in it changes, so that it is not read again each time that it is asked for', () => {
    keepMine(thing('a'))
    useMade.setState({ own: Object.freeze([thing('c')]) as LibThing[] })
    const was = mineNow()
    expect(was.map((t) => t.id)).toEqual(['c', 'a'])
    expect(mineNow()).toBe(was)
    expect(madeBy('a')).toBe(madeBy('a'))
    keepMine(thing('b'))
    expect(mineNow().map((t) => t.id)).toEqual(['c', 'a', 'b'])
  })

  it('and nothing else that has got in there does any harm', () => {
    useStore.setState({ settings: { ...defaultSettings(), myThings: [null, 7, 'x', { id: 'bad' }, { ...thing('worse'), spec: { t: 'model', parts: '<script>' } }, thing('a')] as unknown as LibThing[] } })
    expect(madeNow().map((t) => t.id)).toEqual(['a'])
    dropMine('a')
    expect(madeNow()).toEqual([])
    useStore.setState({ settings: { ...defaultSettings(), myThings: 'nothing like it' as unknown as LibThing[] } })
    expect([madeNow(), cannotKeep()]).toEqual([[], undefined])
    // and it is not in the way of what they make from then on
    dropMine('a')
    keepMine(thing('b'))
    expect(madeNow().map((t) => t.id)).toEqual(['b'])
  })

  it('stops at so many, and where nothing can be changed at all', () => {
    useMade.setState({ own: Array.from({ length: MOST }, (_, i) => thing(String(i))) })
    expect(cannotKeep()).toBe('Your library is full: 500 is the most. Take out what you do not use.')
    useMade.setState(NONE, true)
    useStore.setState({ locked: true })
    expect(cannotKeep()).toBe(STOPPED)
  })
})

describe('the name of another like one', () => {
  it('has the next number after it, and still fits', () => {
    keepMine(thing('a', { name: 'Round stool' }))
    expect(anotherName('Round stool')).toBe('Round stool (2)')
    keepMine(thing('b', { name: 'round stool (2)' }))
    expect([anotherName('Round stool'), anotherName('Round stool (2)')]).toEqual(['Round stool (3)', 'Round stool (3)'])
    const long = 'x'.repeat(60)
    expect(anotherName(long)).toBe(`${'x'.repeat(56)} (2)`)
    // a letter that is written as two is left whole
    expect(anotherName(`${'x'.repeat(55)}😀yyy`)).toBe(`${'x'.repeat(55)} (2)`)
  })
})
