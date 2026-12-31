import { produce } from 'immer'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { assetFrom, finishPictures, isPlain, joinThings, lettersOf, libIn, libOf, loadShelf, onRegister, shelfNow, SHELVES, sweepLib, thingsIn, addLib, usesOf, type LibThing, type ModelSpec } from './library'
import type { Shape } from './look3'
import { newProject } from './ops'
import { readThing } from './readthing'
import type { Asset, Opening, Point, Project, Room } from './types'

type Model = LibThing & { spec: ModelSpec }

describe('the shelf, with no signal', () => {
  it('is empty, and is fetched by itself once there is one', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    let signal = false
    vi.doMock('./shelf', async (real) => {
      if (!signal) throw new Error('no signal')
      return real()
    })
    const waiting: (() => void)[] = []
    vi.stubGlobal('addEventListener', (what: string, then: () => void) => void (what === 'online' && waiting.push(then)))
    const lib = await import('./library')
    const told = vi.fn()
    lib.onShelf(told)
    const first = lib.loadShelf()
    await vi.advanceTimersByTimeAsync(1000)
    await first
    expect([lib.shelfNow().size, waiting.length]).toEqual([0, 1])
    vi.useRealTimers()
    signal = true
    waiting[0]()
    await vi.waitFor(() => expect(told).toHaveBeenCalled(), 20000)
    expect(lib.shelfNow().size).toBeGreaterThan(1000)
    vi.doUnmock('./shelf')
    vi.unstubAllGlobals()
    vi.resetModules()
  })
})
const seat: Shape = { s: 'rod', r: 0.17, h: 0.45, at: [0, 0.225, 0], tone: 't1' }
/** A stool that somebody has made, as it was read. `skin`: what it is covered with. */
const stool = (id: string, more: Partial<LibThing> = {}, skin?: string): Model => ({
  id,
  v: 1,
  kind: 'item',
  name: 'My stool',
  group: 'Seating',
  spec: { t: 'model', w: 0.34, d: 0.34, ht: 0.45, stands: 'floor', code: 'STL', parts: [{ ...seat, ...(skin ? { skin } : {}) }], tints: [{ name: 'Seat', tone: '#b98a5a' }] },
  ...more,
}) as Model
const paint = (id: string, look: object = { kind: 'plain' }): LibThing => ({ id, v: 1, kind: 'texture', name: 'Paint', group: 'Paint', spec: { t: 'texture', use: ['inside'], base: '#a0b0c0', look } }) as LibThing
const job = (more: Partial<Project> = {}): Project => ({ ...newProject('Job'), ...more })
const asset = (more: Partial<Asset>): Asset => ({ id: 'a', name: 'Stool', tag: 'B01-STL-001', category: 'other', ...more }) as Asset
const ids = (list: LibThing[] | undefined) => list?.map((t) => t.id)
/** What came from outside with no good in it. */
const BAD: unknown[] = [null, 7, 'x', [], {}, { id: 'bad' }, { id: { toString: 'x' } }, { id: 'evil', kind: 'item', name: '<script>', group: 'x', spec: {} }]
const with3 = (lib: unknown[]) => job({ assets: ['good', 'bad', 'evil', 'gone'].map((id) => asset({ id, lib: id })), lib: lib as LibThing[] })

describe('until what reads them is here', () => {
  it('nothing that came from outside is given to anybody, and none of what a job uses is lost', () => {
    const p = with3([...BAD, stool('good'), stool('unused')])
    expect(['good', 'bad', 'evil', 'gone'].map((id) => libOf(p, id))).toEqual([undefined, undefined, undefined, undefined])
    expect(thingsIn([stool('good')])).toEqual([])
    expect(libIn(p)).toEqual([{ id: 'bad' }, BAD[7], stool('good')])
    // what covers a chair is known of before the chair has been read
    const chair = job({ assets: [asset({ lib: 'chair' })], lib: [paint('red'), paint('blue'), stool('chair', {}, 'red')] })
    expect(ids(libIn(chair))).toEqual(['red', 'chair'])
    sweepLib(chair)
    expect(ids(chair.lib)).toEqual(['red', 'chair'])
  })
})

describe('what a job has of its own', () => {
  beforeAll(loadShelf)

  it('is read before anybody has it, once, and nobody is given what does not read', () => {
    const p = with3([...BAD, stool('good', { evil: '<script>' } as object), stool('good', { name: 'Again' })])
    expect(libOf(p, 'good')).toEqual(stool('good'))
    expect(libOf(p, 'good')).toBe(libOf(p, 'good'))
    expect(['bad', 'evil', 'gone', '', undefined].map((id) => libOf(p, id))).toEqual([undefined, undefined, undefined, undefined, undefined])
    for (const lib of [null, 'x', 7, {}, { length: 3 }, new Map()]) {
      expect(libOf({ lib: lib as unknown as LibThing[] }, 'good')).toBeUndefined()
      expect(libIn(job({ lib: lib as unknown as LibThing[] }))).toEqual([])
    }
  })

  it('comes with it when it is opened: what is used, each once, and the same list where there is nothing to take out', () => {
    const p = with3([...BAD, stool('good'), stool('good', { name: 'Again' }), stool('unused')])
    const got = libIn(p)
    expect(got).toEqual([{ id: 'bad' }, BAD[7], stool('good')])
    expect(libIn({ ...p, lib: got })).toBe(got)
    expect(libIn(job())).toEqual([])
    // a job that was made to do harm is opened all the same
    const many = Array.from({ length: 3000 }, (_, i) => paint(`p${i}`))
    expect(libIn(job({ assets: many.map((t) => asset({ lib: t.id })), lib: many }))).toHaveLength(1000)
  })

  it('is left as it came where a later copy of the app made more of it than this one knows, and nobody here is given it', () => {
    const later = [stool('good', { shine: 0.4 } as object), stool('gone', { spec: { ...stool('gone').spec, parts: [{ s: 'cone', r: 0.2, h: 0.4 }] } as unknown as ModelSpec })]
    const p = with3(structuredClone(later))
    expect([libOf(p, 'good'), libOf(p, 'gone')]).toEqual([stool('good'), undefined])
    sweepLib(p)
    expect(p.lib).toEqual(later)
    // unless it is put in again here, out of the library of whoever made it
    addLib(p, stool('gone'))
    expect(libOf(p, 'gone')).toEqual(stool('gone'))
  })

  it('is the one that reads, where what is no good goes by the same id', () => {
    const p = job({ assets: [asset({ lib: 'good' })], lib: [{ id: 'good' }, stool('good'), { id: 'good', v: 9 }] as LibThing[] })
    for (const q of [p, produce(p, () => undefined)]) expect(libOf(q, 'good')).toEqual(stool('good'))
    expect(libIn(p)).toEqual([stool('good')])
  })

  it('is found in a job that is being changed as well, and is the same one there', () => {
    const p = produce(with3([stool('good')]), () => undefined)
    produce(p, (d) => {
      expect(libOf(d, 'good')).toBe(libOf(p, 'good'))
      addLib(d, stool('new'))
      expect(libOf(d, 'new')).toEqual(stool('new'))
    })
  })

  it('never stands in the way of what comes with the app', () => {
    const p = { lib: [stool('office-chair', { name: 'Not that one' })] }
    expect(libOf(p, 'office-chair')).toBe(shelfNow().get('office-chair'))
    expect(libOf(undefined, 'office-chair')?.name).toBe('Office chair')
  })
})

describe('on a job', () => {
  it('goes in as an asset of a sort that every copy of the app knows, with all that is known of it', () => {
    expect(assetFrom(stool('mine'), ['#111111'])).toEqual({ lib: 'mine', kind: 'other', category: 'other', name: 'My stool', w: 0.34, d: 0.34, ht: 0.45, plain: true, tints: ['#111111'] })
    const lamp = stool('lamp', { kind: 'asset', name: 'Lamp' })
    lamp.spec.elec = { cls: 'I', fuse: 3 }
    expect(assetFrom(lamp)).toEqual({ lib: 'lamp', kind: 'appliance', category: 'appliance', name: 'Lamp', w: 0.34, d: 0.34, ht: 0.45, elec: { cls: 'I', fuse: 3 } })
    // what is found out about the one on the job is not written on the one in the library
    expect(assetFrom(lamp).elec).not.toBe(lamp.spec.elec)
  })

  it('knows furniture from equipment', () => {
    expect([isPlain({ plain: true }), onRegister({ plain: true }), isPlain({}), onRegister({})]).toEqual([true, false, false, true])
    expect(SHELVES.map((s) => s.label)).toEqual(['Items', 'Assets', 'Finishes', 'Building parts'])
  })

  it('finds all that a job uses out of the library, wherever it is used', () => {
    const p = job({
      assets: [asset({ lib: 'a1' }), asset({})],
      points: [{ id: 'p', lib: 'p1' } as Point],
      roads: [{ id: 'd', kind: 'path', name: '', pts: [], width: 3, look: 'd1' }],
      ground: [{ id: 'g', kind: 'patio', name: '', poly: [], look: 'g1' }] as unknown as Project['ground'],
      lib: [stool('a1'), stool('p1', {}, 's1')],
    })
    const b = p.buildings[0]
    Object.assign(b, { clad: 'c1', roof: { kind: 'hip', pitch: 30, overhang: 0.3, cover: 'c2' }, roofParts: [{ id: 'x', roof: { kind: 'flat', pitch: 0, overhang: 0, cover: 'c3' } }] })
    const l = b.levels[0]
    l.rooms = [{ id: 'r', name: 'Lounge', type: 'living', poly: [], floor: 'f1', walls: 'f2', ceiling: 'f3', built: 'f4', had: { windows: [{ id: 'q', kind: 'window', lib: 'o2' }] } } as unknown as Room]
    l.walls = [{ id: 'w', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, clad: 'w1' }]
    l.openings = [{ id: 'o', kind: 'door', lib: 'o1' } as Opening]
    expect([...usesOf(p)].sort()).toEqual(['a1', 'c1', 'c2', 'c3', 'd1', 'f1', 'f2', 'f3', 'f4', 'g1', 'o1', 'o2', 'p1', 's1', 'w1'])
    expect([...usesOf(job())]).toEqual([])
    expect([...usesOf({})]).toEqual([])
    // a job that somebody else's program wrote can have anything there, and nothing is fetched for that
    const odd = [null, 7, '', true, {}, ['a1'], 'a1'] as unknown as string[]
    expect([...usesOf(job({ assets: odd.map((lib) => asset({ lib })), points: odd.map((lib) => ({ id: 'p', lib }) as Point) }))]).toEqual(['a1'])
  })

  it('takes a copy of what is not the app’s own, a later one in place of an earlier, and never an earlier', () => {
    const p = job()
    addLib(p, shelfNow().get('office-chair')!)
    expect(p.lib).toBeUndefined()
    // how it stands in the account is nobody's business on the job
    addLib(p, stool('mine', { v: 2, state: 'offered', answer: 'Yes', updated: '2027-01-01T00:00:00Z' }))
    expect(p.lib).toEqual([stool('mine', { v: 2, updated: '2027-01-01T00:00:00Z' })])
    addLib(p, stool('mine', { name: 'Older' }))
    expect(p.lib).toMatchObject([{ v: 2, name: 'My stool' }])
    addLib(p, stool('mine', { v: 3, name: 'Newer' }))
    addLib(p, stool('other'))
    expect(p.lib).toEqual([stool('mine', { v: 3, name: 'Newer' }), stool('other')])
  })

  it('takes what a thing is covered with as well, from whoever has it', () => {
    const p = job()
    addLib(p, stool('covered', {}, 'red'), [paint('blue'), paint('red'), stool('other')])
    expect(ids(p.lib)).toEqual(['red', 'covered'])
    // with nobody to have it from, the thing is drawn in the colours that it has without
    const q = job()
    addLib(q, stool('covered', {}, 'red'))
    expect(ids(q.lib)).toEqual(['covered'])
  })

  it('loses the copies that nothing uses, and no others', () => {
    const p = job({ assets: [asset({ lib: 'a1' })], lib: [stool('a1'), stool('a2')] })
    sweepLib(p)
    expect(ids(p.lib)).toEqual(['a1'])
    const swept = p.lib
    sweepLib(p)
    expect(p.lib).toBe(swept)
    p.assets = []
    sweepLib(p)
    expect(p).not.toHaveProperty('lib')
    sweepLib(p)
    // a job that is being changed is read as it stood when the change was done, and one that is as it should be is left as it is
    const q = produce(job({ assets: [asset({ lib: 'a1' })], lib: [stool('a1'), stool('a2')] }), () => undefined)
    const after = produce(q, (d) => void sweepLib(d, q))
    expect([ids(after.lib), after.lib![0] === q.lib![0]]).toEqual([['a1'], true])
    expect(produce(after, (d) => void sweepLib(d, after))).toBe(after)
  })

  it('knows what a number starts with, even where the thing itself is not here', () => {
    const p = job({ lib: [stool('a1')] })
    expect(lettersOf({ lib: 'a1', tag: 'B01-XYZ-003' }, p)).toBe('STL')
    expect(lettersOf({ lib: 'office-chair' })).toBe('OCH')
    expect(lettersOf({ lib: 'gone', tag: 'B01-SOF-003' }, p)).toBe('SOF')
    expect([lettersOf({ lib: 'gone', tag: 'My sofa' }, p), lettersOf({ lib: 'gone' }), lettersOf({ tag: 'B01-SOF-003' }), lettersOf({ lib: 'floor-check', tag: '' })]).toEqual([undefined, undefined, undefined, undefined])
  })

  it('knows the pictures that its finishes are made of, read or not', () => {
    expect(finishPictures([paint('a'), paint('b', { kind: 'picture', pic: 'abc123', w: 1, h: 1 }), stool('c'), ...BAD, { spec: { look: { kind: 'picture', pic: 7 } } }])).toEqual(['abc123'])
    for (const x of [undefined, null, 'x', {}]) expect(finishPictures(x)).toEqual([])
  })
})

describe('what somebody has made', () => {
  it('is put together with what a backup or another device has of it: the later of two that are the same', () => {
    const mine = [stool('a', { updated: '2027-01-02' }), stool('b', { updated: '2027-01-02' })]
    const theirs = [stool('a', { name: 'Later', updated: '2027-01-03' }), stool('b', { name: 'Earlier', updated: '2027-01-01' }), stool('c'), ...BAD]
    expect(joinThings(mine, theirs).map((t) => [t.id, t.name])).toEqual([['a', 'Later'], ['b', 'My stool'], ['c', 'My stool']])
    expect(joinThings(undefined, [stool('c')])).toEqual([stool('c')])
    for (const x of [undefined, null, 'x', {}]) expect(joinThings(mine, x)).toEqual(mine)
    for (const x of [null, 'x', {}, 7]) expect(joinThings(x as unknown as LibThing[], [stool('c')])).toEqual([stool('c')])
    const odd = { ...stool('a'), updated: { toString: 'x' } } as unknown as LibThing
    expect(joinThings([odd], theirs)[0].name).toBe('Later')
    expect(joinThings([], Array.from({ length: 5000 }, (_, i) => paint(`p${i}`)))).toHaveLength(1000)
  })
  it('is read before it is shown to choose from', () => {
    const list = [...BAD, stool('a')]
    expect(thingsIn(list)).toEqual([stool('a')])
    list.push(stool('b'))
    expect(ids(thingsIn(list))).toEqual(['a', 'b'])
    // as it stands in the settings it is the same list each time that it is asked for, so that nothing is drawn again for it
    const set = produce(list, () => undefined)
    expect(thingsIn(set)).toBe(thingsIn(set))
    for (const x of [undefined, null, 'x', {}]) expect(thingsIn(x)).toEqual([])
    expect(readThing(thingsIn(list)[0])).toEqual({ thing: stool('a'), wrong: [], eased: [] })
  })
})

describe('the first page', () => {
  it('brings in this file alone of all there is to the library, and nothing of three.js', () => {
    const files = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*'], { query: '?raw', eager: true, import: 'default' })
    const from = (file: string, what: string) => new URL(what, new URL(file, 'file:///src/model/')).pathname
    const text = new Map(Object.entries(files).map(([f, t]) => [from(f, ''), t]))
    // what a file asks for at the top of it comes with it. What is only a type is gone by then, and what it asks for with import() comes later
    const first = new Set(['/src/main.tsx', '/src/account/Gate.tsx', '/src/App.tsx'])
    for (const file of first)
      for (const [, one, two] of text.get(file)!.matchAll(/^(?:import|export)\s(?!type\s)[^'"();]*?\sfrom\s'([^']+)'|^import\s'([^']+)'/gm)) {
        const what = one ?? two
        expect(what, file).not.toMatch(/^three(\/|$)/)
        const found = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((x) => from(file, what) + x).find((f) => text.has(f))
        if (found && what.startsWith('.')) first.add(found)
      }
    expect(first.size).toBeGreaterThan(80)
    const library = /^\/src\/(model\/(library|readthing|fields|look3|surfaces|surfaceList|openstyles|thingsearch|shelf\/.*)|features\/useShelf|three\/.*)\.tsx?$/
    expect([...first].filter((f) => library.test(f))).toEqual(['/src/model/library.ts'])
  })
})
