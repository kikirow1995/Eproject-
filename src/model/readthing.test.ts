import { describe, expect, it } from 'vitest'
import type { Bag } from './fields'
import type { LibThing, ModelSpec, PartSpec } from './library'
import type { Shape } from './look3'
import { PARTS, readThing } from './readthing'

const stool: Shape[] = [
  { s: 'rod', r: 0.17, h: 0.04, at: [0, 0.43, 0], tone: 't1' },
  { s: 'rod', r: 0.015, h: 0.41, at: [0, 0.205, 0.12], tone: '#333333', again: [{ n: 4, round: true }] },
]
const thing = (more: object = {}, spec: object = {}): Bag => ({ id: 'mine', v: 1, kind: 'item', name: 'My stool', group: 'Seating', spec: { t: 'model', stands: 'floor', code: 'STL', parts: stool, tints: [{ name: 'Seat', tone: '#b98a5a' }], ...spec }, ...more })
const part = (spec: object, more: object = {}): Bag => ({ id: 'part', v: 1, kind: 'part', name: 'A part', group: 'Parts', spec: { t: 'part', ...spec }, ...more })
/** As it comes from a file: nothing in it but what can be written down. */
const sent = (x: unknown) => readThing(JSON.parse(JSON.stringify(x)))
const model = (parts: unknown[], spec: object = {}) => sent(thing({}, { parts, tints: undefined, ...spec }))
const specOf = (x: { thing?: LibThing }) => x.thing?.spec as ModelSpec

describe('a thing that came from outside', () => {
  it('is measured, whatever it says of itself, and is made of what is known', () => {
    const { thing: t, wrong, eased } = sent(thing({ words: 'low  seat', made: 'you', by: 'Sam Carter', updated: '2027-01-02T10:00:00.000Z' }, { w: 9, d: 0.34, ht: 'tall' }))
    expect(wrong).toEqual([])
    expect(eased).toEqual(['w: it measures 0.34', 'ht: it measures 0.45'])
    expect(t).toEqual({ id: 'mine', v: 1, kind: 'item', name: 'My stool', words: 'low seat', group: 'Seating', made: 'you', by: 'Sam Carter', updated: '2027-01-02T10:00:00.000Z', spec: { t: 'model', w: 0.34, d: 0.34, ht: 0.45, stands: 'floor', code: 'STL', parts: stool, tints: [{ name: 'Seat', tone: '#b98a5a' }] } })
    // and what has been read once comes through again as it is
    expect(sent(t)).toEqual({ thing: t, wrong: [], eased: [] })
  })

  it('says all that is wrong with it at once, and which part of it that is', () => {
    const got = model([
      { s: 'box', size: [1, 2], at: [0, 0, 0], tone: 'red' },
      { s: 'cone', at: [0, 0, 0], tone: '#ffffff' },
      { s: 'lathe', pts: [[0, 0]], tone: '#ffffff' },
      { s: 'push', pts: [[0, 0], [1, 1], [1, 0], [0, 1]], d: 0.1, tone: 't1' },
      { s: 'rod', r: 0.1, h: 1, tone: '#ffffff', again: [{ n: 1, by: [1, 0, 0] }] },
    ])
    expect(got).toEqual({
      wrong: [
        'part 1, size: three numbers from 0.001 to 30',
        'part 1, tone: a colour like #8a5a3c, or t1 to t4 for one that can be chosen',
        'part 2, s: one of box, rod, ball, lathe, push',
        'part 3, pts: a lathe needs at least two points',
        'part 4, tone: there is no colour 1 in tints',
        'part 4, pts: an outline goes round once, and does not cross or touch itself',
        'part 5, again, n: a whole number from 2 to 60',
      ],
      eased: [],
    })
    expect(sent({}).wrong).toEqual(['kind: one of item, asset, texture, part', 'id: letters and numbers, no more than 60 of them', 'name: what it is called', 'group: what it is filed under'])
    expect(sent(thing({}, { tints: { name: 'Seat', tone: '#ffffff' } })).wrong[0]).toBe('tints: a list of { name, tone }, or left out')
    expect(sent(thing({}, { tints: [{ name: 'Seat', tone: '#ffffff', price: 9 }] })).eased).toEqual(['tints 1, price is not used'])
    expect(sent(thing({}, { tints: [{ name: 'Seat' }, { tone: '#ffffff' }], code: undefined })).wrong).toEqual(['code: one to four capital letters for its number to start with, such as OCH for an office chair', 'tints 1, tone: a colour like #8a5a3c, which it is until somebody chooses', 'tints 2, name: what the colour is of, such as Seat'])
    expect(model(Array(80).fill({ s: 'x' })).wrong).toHaveLength(12)
  })

  it('is refused, and never a crash, whatever it is', () => {
    for (const x of [undefined, null, 3, 'x', [], [thing()], true, { spec: null }, { ...thing(), spec: [] }, { ...thing(), spec: 'box' }, new Map()]) expect(readThing(x).thing, String(x)).toBeUndefined()
    for (const kind of ['chair', 'toString', '__proto__', 3, null]) expect(sent(thing({ kind })).thing).toBeUndefined()
    for (const id of ['', '../x', '<img>', 'a b', 'x'.repeat(61), 7, null]) expect(sent(thing({ id })).wrong).toEqual(['id: letters and numbers, no more than 60 of them'])
    for (const v of [0, -1, 1.5, '2', NaN, 1e12]) expect(readThing(thing({ v })).wrong).toEqual(['v: a whole number, from 1 up'])
    expect(sent(thing({ kind: 'texture' })).wrong[0]).toBe('spec.t: texture, or left out')
  })

  it('is refused in words, and never a crash, when it was made to break whoever looks at it', () => {
    const not = 'it cannot be read: it has to be words, numbers and lists, and nothing else'
    const trap = new Proxy({}, { ownKeys: () => { throw new Error('caught') }, get: () => { throw new Error('caught') } })
    const gone = Proxy.revocable({}, {})
    gone.revoke()
    for (const x of [trap, gone.proxy, { ...thing(), spec: trap }, thing({}, { parts: [gone.proxy] }), Object.defineProperty(thing(), 'name', { enumerable: true, get: () => { throw new Error('caught') } })]) expect(readThing(x)).toEqual({ wrong: [not], eased: [] })
    // one inside another without end, and one that has itself in it
    let deep: unknown = 1
    for (let i = 0; i < 100_000; i++) deep = [deep]
    const loop = thing()
    loop.spec = { ...(loop.spec as Bag), parts: [loop, loop] }
    for (const x of [deep, loop, thing({}, { parts: deep })]) expect(readThing(x).wrong.length).toBeGreaterThan(0)
    expect(readThing(thing({ more: deep }))).toMatchObject({ wrong: [], eased: ['more is not used'] })
    // and what is neither a word nor a number where there ought to be one
    for (const w of [1n, Symbol('w'), () => 1, { valueOf: () => { throw new Error('caught') } }]) expect(readThing(thing({}, { w })).wrong).toEqual([])
  })

  it('has no gaps in any of its lists', () => {
    const box = { s: 'box', size: [1, 1, 1], at: [0, 0.5, 0], tone: '#ffffff' }
    const holed = (list: unknown[]) => (delete list[1], list)
    for (const parts of [Array(3), holed([box, box, box]), [{ ...box, size: Array(3) }], [{ ...box, size: holed([1, 1, 1]) }], [{ ...box, at: Array(3) }], [{ ...box, again: Array(1) }], [{ ...box, again: [{ n: 2, by: Array(3) }] }], [{ s: 'push', d: 1, tone: '#ffffff', pts: Array(4) }], [{ s: 'lathe', tone: '#ffffff', pts: [Array(2), [1, 1]] }]]) {
      const got = readThing(thing({}, { parts }))
      expect(got.thing, JSON.stringify(parts)).toBeUndefined()
      expect(got.wrong[0]).toMatch(/^part \d, /)
    }
    for (const more of [{ tints: Array(2) }, { above: Array(1) }, { above: [Array(4)] }]) expect(readThing(thing({}, { parts: [box], ...more })).thing).toBeUndefined()
    for (const more of [{ rooms: Array(1) }, { rooms: [{ name: 'A', type: 'hall', poly: Array(4) }] }]) expect(readThing(part({ of: 'piece', against: 'open', ...more })).thing).toBeUndefined()
  })

  it('has no link, no tag and no code in anything that it says', () => {
    for (const bad of ['<script>alert(1)</script>', 'Stool <img src=x onerror=alert(1)>', 'https://example.com', 'see www.example.com', 'javascript:alert(1)'])
      for (const k of ['name', 'words', 'group']) expect(sent(thing({ [k]: bad })).wrong[0], `${k}: ${bad}`).toBe(`${k}: only words, with no links and no code in them`)
    expect(sent(thing({}, { tints: [{ name: '<b>Seat</b>', tone: '#ffffff' }] })).thing).toBeUndefined()
    expect(sent(thing({ name: 'x'.repeat(61) })).wrong).toEqual(['name: 61 letters, and 60 is the most'])
  })

  it('has no field that is not known, and nothing gets into what every object has', () => {
    const got = readThing(JSON.parse(JSON.stringify(thing()).replace('{', '{"__proto__":{"evil":1},"onload":"alert(1)","constructor":{"prototype":{"evil":1}},').replace('"s":"rod"', '"s":"rod","href":"x","__proto__":{"evil":1}')))
    expect(got.wrong).toEqual([])
    expect(got.eased).toEqual(['__proto__ is not used', 'onload is not used', 'constructor is not used', 'part 1, href is not used', 'part 1, __proto__ is not used'])
    expect(JSON.stringify(got.thing)).not.toContain('evil')
    expect(Object.keys(got.thing!)).toEqual(['id', 'v', 'kind', 'name', 'group', 'spec'])
    expect(({} as Bag).evil).toBeUndefined()
  })

  it('has no number that is not one', () => {
    for (const n of [NaN, Infinity, -Infinity, '1', null, 1e308, {}, [1]]) {
      const box = { s: 'box', size: [n, 1, 1], at: [0, 0.5, 0], tone: '#ffffff' }
      expect(readThing(thing({}, { parts: [box] })).thing, String(n)).toBeUndefined()
      expect(readThing(thing({}, { parts: [{ ...box, size: [1, 1, 1], at: [0, n, 0] }] })).thing, String(n)).toBeUndefined()
      expect(readThing(thing({}, { parts: [{ s: 'lathe', pts: [[0, 0], [n, 1]], tone: '#ffffff' }] })).thing, String(n)).toBeUndefined()
    }
  })

  it('is never more than can be drawn', () => {
    const box = { s: 'box', size: [0.1, 0.1, 0.1], at: [0, 0.05, 0], tone: '#ffffff' }
    const start = performance.now()
    expect(model(Array(1000).fill(box)).wrong).toEqual(['parts: 1000 of them, and 80 is the most. Use again for what there are several of'])
    for (const parts of [Array(10_000).fill(box), Array(1_000_000).fill({})]) expect(readThing(thing({}, { parts })).wrong).toEqual(['there is far too much in it: 12000 letters is the most, all of it written down'])
    expect(model([{ ...box, again: [{ n: 60, by: [0.1, 0, 0] }, { n: 60, by: [0, 0, 0.1] }, { n: 60, by: [0, 0.1, 0] }] }]).wrong).toEqual(['parts: they come to 216000 with every row counted, and 240 is the most'])
    expect(model([{ s: 'ball', size: [0.1, 0.1, 0.1], at: [0, 0.05, 0], tone: '#ffffff', again: [{ n: 60, by: [0.1, 0, 0] }, { n: 4, by: [0, 0, 0.1] }] }]).wrong[0]).toMatch(/^parts: they come to \d+ corners, and 3000 is the most/)
    expect(model([{ s: 'push', pts: Array.from({ length: 5000 }, (_, i) => [i, i % 2]), d: 1, tone: '#ffffff' }]).wrong).toEqual(['part 1, pts: from 3 to 32 of [across, up]'])
    expect(model([{ ...box, again: [{ n: 60, by: [1, 0, 0] }] }]).wrong).toEqual(['parts: it is 59.1 m the longest way, and 30 is the most'])
    expect(performance.now() - start).toBeLessThan(5000)
    // and what is at the most of everything is taken
    expect(model(Array.from({ length: 80 }, (_, i) => ({ ...box, at: [i * 0.1, 0.05, 0] }))).wrong).toEqual([])
  })

  it('comes to the same every time that it is read, so that nothing on a job creeps or goes missing', () => {
    // how high it is was once worked out from two numbers that had each been brought to the millimetre
    const first = model([{ s: 'rod', r: 0.032, h: 1.975, at: [-1.871, -1.87, 0.97], tone: '#2eda2c' }, { s: 'ball', size: [1.589, 1.192, 0.487], at: [0.492, -0.332, -1.62], tone: '#eecdae' }], { above: [[[-2, -2], [1, -2], [1, 1]]] })
    expect(first.eased[0]).toMatch(/^parts: moved by /)
    expect(sent(first.thing)).toEqual({ thing: first.thing, wrong: [], eased: [] })
    // a millimetre out is not moved, and nor is its outline
    const near = model([{ s: 'box', size: [1.001, 0.5, 0.5], at: [0.001, 0.25, 0], tone: '#ffffff' }], { above: [[[-0.5, -0.2], [0.5, -0.2], [0, 0.2]]] })
    expect(specOf(near).above).toEqual([[[-0.5, -0.2], [0.5, -0.2], [0, 0.2]]])
    // drawn so far from its own middle that it could not be read again once it had been stood over it
    expect(model([{ s: 'push', pts: [[-30, 0], [-29, 0], [-29, 1]], d: 0.1, at: [30, 0, 0], tone: '#ffffff' }, { s: 'box', size: [1, 1, 1], at: [-10, 0.5, 0], tone: '#ffffff' }]).wrong).toEqual(['part 1, at: too far out, once the thing has its middle over its foot. Draw its pts about their own middle, and let at say where that is'])
  })

  it('is as thick as it needs to be to be seen, and to be given another size', () => {
    expect(model([{ s: 'lathe', pts: [[0, 0], [1, 0]], tone: '#ffffff' }]).wrong).toEqual(['parts: it is 2 across, 2 deep and 0 high, and nothing is less than 0.001 any way'])
    expect(model([{ s: 'rod', r: 1, h: 0.001, tone: '#ffffff' }]).wrong).toEqual([])
  })

  it('may have an outline that ends where it started, or has the same point twice', () => {
    const square = [[-1, 0], [1, 0], [1, 1], [-1, 1]]
    for (const pts of [[...square, square[0]], [square[0], ...square], [square[0], square[1], [1, 0.0004], square[2], square[3]]]) {
      const got = model([{ s: 'push', pts, d: 0.1, at: [0, 0, 0], tone: '#ffffff' }])
      expect(got.wrong).toEqual([])
      expect(specOf(got)).toMatchObject({ w: 2, d: 0.1, ht: 1 })
      expect(sent(got.thing)).toEqual({ thing: got.thing, wrong: [], eased: [] })
    }
    for (const pts of [[[0, 0], [1, 1], [1, 0], [0, 1]], [[0, 0], [1, 1], [2, 2]], [[-1, 0], [1, 0], [0, 0.5], [1, 1], [-1, 1], [0, 0.5]]]) expect(model([{ s: 'push', pts, d: 0.1, tone: '#ffffff' }]).wrong).toEqual(['part 1, pts: an outline goes round once, and does not cross or touch itself'])
  })

  it('has rows of the same again that go somewhere, and says which of them does not', () => {
    const box = { s: 'box', size: [0.1, 0.1, 0.1], at: [0, 0.05, 0], tone: '#ffffff' }
    const still = model([{ ...box, again: [{ n: 2, by: [1, 0, 0] }, { n: 9, by: [0, 0, 0] }], at: [-0.5, 0.05, 0] }])
    expect(still).toMatchObject({ wrong: [], eased: ['part 1, again 2, by: no further on each time, so there is only the one'] })
    expect(specOf(still).parts[0].again).toEqual([{ n: 2, by: [1, 0, 0] }])
    expect(model([{ ...box, again: [{ n: 2, by: [1, 0, 0] }, { n: 99, round: 360 }] }]).wrong).toEqual(['part 1, again 2, n: a whole number from 2 to 60', 'part 1, again 2, round: true, or left out', 'part 1, again 2, by: three numbers from -30 to 30'])
    // a row inside a row is written after it, and not in it
    const got = model([{ ...box, at: [-0.5, 0.05, 0], again: [{ n: 2, by: [1, 0, 0], again: [{ n: 2, by: [0, 1, 0] }] }] }, { ...box, again: { n: 4, round: true, by: [1, 0, 0] } }])
    expect(got).toMatchObject({ wrong: [], eased: ['part 1, again, again is not used', 'part 2, again, by is not used'] })
    expect(specOf(got).parts.map((q) => q.again)).toEqual([[{ n: 2, by: [1, 0, 0] }], [{ n: 4, round: true }]])
  })

  it('has an outline of its own on the plan only where it is itself', () => {
    const box = { s: 'box', size: [1, 1, 1], at: [0, 0.5, 0], tone: '#ffffff' }
    expect(model([box], { above: [[[-1, -1], [1, -1], [0, 1.4]]] }).wrong).toEqual([])
    expect(model([box], { above: [[[-1, -1], [25, -1], [0, 1.4]]] }).wrong).toEqual(['above: 25, -1 is more than a metre outside of it, which is 1 across and 1 deep'])
  })

  it('is stood on its foot with its middle over it, and that is said', () => {
    const got = model([{ s: 'box', size: [1, 0.5, 0.4], at: [2, 1, -3], tone: '#ffffff' }], { above: [[[1.5, -3.2], [2.5, -3.2], [2, -2.8]]] })
    expect(got.eased).toEqual(['parts: moved by -2, -0.75, 3, to have its foot at 0 and its middle over it'])
    expect(specOf(got)).toMatchObject({ w: 1, d: 0.4, ht: 0.5, parts: [{ at: [0, 0.25, 0] }], above: [[[-0.5, -0.2], [0.5, -0.2], [0, 0.2]]] })
  })

  it('is as big as it reaches from the middle, where that is what part of it goes round', () => {
    const got = model([{ s: 'box', size: [0.05, 0.05, 0.3], at: [0, 0.025, 0.15], tone: '#ffffff', again: [{ n: 4, round: true }] }, { s: 'box', size: [1, 0.05, 0.05], at: [0.5, 1, 0], tone: '#ffffff' }])
    expect(got.eased).toEqual([])
    expect(specOf(got)).toMatchObject({ w: 2, d: 0.6, ht: 1.025 })
  })

  it('is an asset, numbered with the rest of them, if it plugs in', () => {
    const got = sent(thing({}, { elec: { cls: 'II', fuse: 5, watts: 60, plug: true, lead: { m: 1.8, csa: 0.75 }, sort: 'movable', volts: 9 } }))
    expect(got.wrong).toEqual([])
    expect(got.eased).toEqual(['elec.volts is not used', 'code: all that plugs in is numbered under APP', 'kind: it plugs in, so it is an asset'])
    expect(got.thing).toMatchObject({ kind: 'asset', spec: { code: 'APP', elec: { cls: 'II', fuse: 5, watts: 60, plug: true, lead: { m: 1.8, csa: 0.75 }, sort: 'movable' } } })
    expect(sent(thing({}, { elec: { cls: 'I', plug: 'yes', lead: 'IEC' } })).wrong).toEqual(['elec.plug: true or false, or left out', 'elec.lead: { m, csa, detachable }, or left out'])
    expect(sent(thing({}, { elec: { fuse: 4, lead: { m: -1 }, sort: 'big' } })).wrong).toEqual(['elec.cls: one of I, II, III', 'elec.sort: one of hand-held, portable, movable, stationary, fixed, IT, lead', 'elec.fuse: one of 1, 2, 3, 5, 7, 10, 13, or left out', 'elec.lead.m: a number from 0.1 to 100'])
  })

  it('has letters for its number that nothing else goes by, and is like something that there is', () => {
    for (const code of ['sofa', 'SOFAS', '', 'S1', 'S-F', 7, undefined]) expect(sent(thing({}, { code })).wrong[0], String(code)).toMatch(/^code: one to four capital letters/)
    expect(readThing(thing({}, { code: 'EV' }), { codes: new Set(['EV']) }).wrong).toEqual(['code: EV is what other equipment goes by, so it has to be something else'])
    expect(readThing(thing({}, { like: 'light' }), { kinds: new Set(['light']) }).wrong).toEqual([])
    expect(readThing(thing({}, { like: 'torch' }), { kinds: new Set(['light']) }).wrong).toHaveLength(1)
    // one that can be plugged in or wired in is an asset until somebody says that it is wired
    expect(readThing(thing({}, { like: 'light', kw: 0.1, elec: { cls: 'II' } }), { kinds: new Set(['light']) })).toMatchObject({ thing: { kind: 'asset', spec: { like: 'light', kw: 0.1, elec: { cls: 'II' } } }, wrong: [] })
    // a job that has one is opened all the same: it was let in once
    expect(readThing(thing({}, { code: 'EV', like: 'torch' })).wrong).toEqual([])
  })

  it('says how it stands only where it is the account that says so', () => {
    const x = thing({ state: 'shared', answer: 'Good, see www.example.com' })
    expect(readThing(x)).toMatchObject({ eased: [], thing: { name: 'My stool' } })
    expect(readThing(x).thing).not.toHaveProperty('state')
    expect(readThing(x).thing).not.toHaveProperty('answer')
    expect(readThing(x, { account: true }).thing).toMatchObject({ state: 'shared', answer: 'Good, see www.example.com' })
    // none of it is a reason to turn the thing away: there may be a word for it one day that this copy of the app has never heard of
    expect(readThing(thing({ state: 'king', made: 'a robot', by: 'x'.repeat(99) }), { account: true })).toEqual({ thing: thing({}, { w: 0.34, d: 0.34, ht: 0.45 }), wrong: [], eased: ['made: one of app, ai, you', 'state: one of mine, offered, taken, no, shared', 'by: 99 letters, and 60 is the most'] })
  })
})

describe('a piece of a building that came from outside', () => {
  const read = (spec: object) => sent(part(spec))
  it('is a form filled in, with the size that goes with its style where none is said', () => {
    expect(read({ of: 'door', style: 'upover' })).toEqual({ thing: part({ of: 'door', style: 'upover', width: 2.134, height: 2.134, sill: 0, open: 0 }), wrong: [], eased: [] })
    expect(read({ of: 'door', style: 'bifold', width: 4, colour: '#334455', bars: 2, frosted: true }).thing!.spec).toEqual({ t: 'part', of: 'door', style: 'bifold', width: 4, height: 2.1, sill: 0, bars: 2, colour: '#334455', frosted: true })
    expect(read({ of: 'window', style: 'bay' }).thing!.spec).toEqual({ t: 'part', of: 'window', style: 'bay', width: 2.4, height: 1.5, sill: 0.6, out: 0.6 })
    expect(read({ of: 'wall', dwarf: 0.6 }).thing!.spec).toEqual({ t: 'part', of: 'wall', glass: true, dwarf: 0.6 })
    expect(read({ of: 'conservatory', style: 'victorian', width: 4.5 }).thing!.spec).toEqual({ t: 'part', of: 'conservatory', style: 'victorian', width: 4.5, depth: 3, dwarf: 0.6, top: 2.1, doors: 'french', roof: 'glass' })
  })
  it('is held to what there is of each', () => {
    expect(read({ of: 'door', style: 'bay' }).wrong[0]).toMatch(/^style: one of panel, flush/)
    expect(read({ of: 'door', style: 'french', width: 40, open: 2, panels: 1.5 }).wrong).toEqual(['width: a number from 0.4 to 8', 'open: a number from 0 to 1', 'panels: a whole number from 1 to 8'])
    expect(read({ of: 'door', style: 'french', out: 1, run: 'x' }).eased).toEqual(['out is not used', 'run is not used'])
    expect(read({ of: 'conservatory', roof: 'thatch', width: 90 }).wrong).toEqual(['width: a number from 1.5 to 12', 'roof: one of glass, poly, solid'])
    expect(read({ of: 'conservatory', width: 5, dwarf: null, colour: null }).thing!.spec).toEqual({ t: 'part', of: 'conservatory', style: 'edwardian', width: 5, depth: 3, dwarf: 0.6, top: 2.1, doors: 'french', roof: 'glass' })
    // one that says that it is not glass is not to come out as glass, and there has to be some glass to one that is
    expect(read({ of: 'wall', glass: false }).wrong).toEqual(['glass: true. A wall that is not glass is an ordinary one, with nothing said of what it is made of'])
    expect(read({ of: 'wall', dwarf: 1.5, tall: 1 }).wrong).toEqual(['dwarf: lower than tall by 0.2 at least, or there is no glass over it'])
    expect(read({ of: 'moat' }).wrong).toEqual(['of: one of door, window, wall, conservatory, piece'])
    expect(PARTS.door.style).toHaveLength(14)
    expect(PARTS.window.style).toHaveLength(8)
  })
  it('may be a few rooms with their walls, doors and roof', () => {
    const porch: PartSpec = {
      t: 'part',
      of: 'piece',
      against: 'wall',
      rooms: [{ name: 'Porch', type: 'hall', poly: [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1.2 }, { x: -1, y: 1.2 }], floor: 'floor-check', make: { glass: true, dwarf: 0.6 } }],
      walls: [{ a: { x: -1, y: 0.6 }, b: { x: 1, y: 0.6 }, thickness: 0.1, clad: 'brick-buff' }],
      openings: [
        { kind: 'door', x: 0, y: 1.2, angle: 0, width: 0.9, height: 2.1, sill: 0, style: 'half', hinge: 'other' },
        { kind: 'door', x: -1, y: 0.6, angle: 1.570796, width: 0.8, height: 2, sill: 0 },
        { kind: 'gap', x: 1, y: 0.6, angle: 1.570796, width: 0.8, height: 2, sill: 0 },
      ],
      roof: { kind: 'mono', pitch: 15, overhang: 0.2, turn: 2, cover: 'roof-slate' },
    }
    expect(sent(part(porch))).toEqual({ thing: part(porch), wrong: [], eased: [] })
  })
  it('has rooms that are rooms, and no more than a few of them', () => {
    const room = { name: 'A', type: 'hall', poly: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }
    const wrong = (more: object) => read({ of: 'piece', against: 'open', rooms: [room], ...more }).wrong
    expect(wrong({})).toEqual([])
    expect(wrong({ rooms: [] })).toEqual(['rooms: a list of 1 to 6'])
    expect(wrong({ rooms: Array(1000).fill(room) })).toEqual(['rooms: a list of 1 to 6'])
    expect(wrong({ rooms: [{ ...room, type: 'dungeon' }] })[0]).toMatch(/^rooms 1, type: one of/)
    for (const poly of [undefined, [], [{ x: 0, y: 0 }], [[0, 0], [1, 1], [1, 0], [0, 1]], [{ x: 0, y: 0 }, { x: 1, y: NaN }, { x: 1, y: 1 }], Array(1e3).fill({ x: 0, y: 0 })]) expect(wrong({ rooms: [{ ...room, poly }] })[0]).toMatch(/^rooms 1, poly: its outline/)
    expect(wrong({ rooms: [{ ...room, name: '<b>' }] })).toEqual(['rooms 1, name: only words, with no links and no code in them'])
    expect(wrong({ rooms: [{ ...room, name: ' ' }] })).toEqual(['rooms 1, name: what it is called'])
    expect(wrong({ walls: [{ a: { x: 0, y: 0 }, b: { x: 0, y: 0 } }] })).toEqual(['walls 1, a and b: where it starts and ends, each { x, y }'])
    expect(wrong({ openings: [{ kind: 'door', x: 0, y: 0, angle: 0 }] })).toEqual(['openings 1, width: a number from 0.4 to 8', 'openings 1, height: a number from 1.2 to 6', 'openings 1, sill: a number from 0 to 12'])
    expect(wrong({ against: 'the wind' })).toEqual(['against: one of wall, open'])
  })
})
