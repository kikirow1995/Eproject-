import { describe, expect, it } from 'vitest'
import { asked, bag, fields, isId, plain, words, type Bag, type Rule, type Say } from './fields'

const heard = () => {
  const wrong: string[] = []
  const eased: string[] = []
  const say: Say = { wrong: (w) => void wrong.push(w), eased: (w) => void eased.push(w) }
  return { wrong, eased, say }
}
const read = (x: unknown, rules: Record<string, Rule>) => {
  const { say, ...h } = heard()
  return { got: fields(bag(x), rules, 'x.', say), ...h }
}

describe('whatever came from outside', () => {
  it('is plain words, numbers and lists before anything is asked of it', () => {
    const sent = { a: 1, b: ['x', null, true, { c: -0.5 }], d: {} }
    expect(plain(sent)).toEqual(sent)
    expect(plain(sent)).not.toBe(sent)
    expect(plain('x')).toBe('x')
    // a gap in a list is something that is not there, and is not passed over
    expect(Object.keys(plain(Array(3)) as unknown[])).toEqual(['0', '1', '2'])
    expect(plain({ f: () => 1, big: 1n, mark: Symbol('x'), nothing: undefined })).toEqual({ f: undefined, big: undefined, mark: undefined, nothing: undefined })
    const own = plain(JSON.parse('{"__proto__":{"evil":1}}')) as Bag
    expect(Object.keys(own)).toEqual(['__proto__'])
    expect(own.evil).toBeUndefined()
  })
  it('comes to an end, however it was made', () => {
    for (const x of [Array(1e9), Array(30_000).fill(1), Object.fromEntries(Array.from({ length: 30_000 }, (_, i) => [i, i])), Array(200).fill(Array(200).fill(1)), new Proxy([], { get: (_, k) => (k === 'length' ? NaN : 1) })]) expect(() => plain(x)).toThrow(RangeError)
    const loop: Bag = {}
    loop.again = loop
    expect(JSON.stringify(plain(loop)).length).toBeLessThan(300)
  })
})

describe('a field that came from outside', () => {
  it('is what its rule says, and nothing is brought within bounds without a word', () => {
    const rules: Record<string, Rule> = { w: [0.1, 3], n: { whole: [1, 8] }, at: { many: 3, of: [-1, 1] }, tone: 'colour', tones: 'colours', of: ['door', 'window'], lib: 'id?', solid: 'yes' }
    const good = { w: 1.23456, n: 3, at: [0, -0.5, 1], tone: '#AABBCC', tones: ['#000000'], of: 'door', lib: 'office-chair', solid: true }
    expect(read(good, rules)).toEqual({ got: { ...good, w: 1.235, tone: '#aabbcc' }, wrong: [], eased: [] })
    expect(read({ w: 3.1, n: 2.5, at: [0, 0, 1.1], tone: 'red', tones: [], of: 'gate', lib: 'a b', solid: 1 }, rules).wrong).toEqual([
      'x.w: a number from 0.1 to 3',
      'x.n: a whole number from 1 to 8',
      'x.at: three numbers from -1 to 1',
      'x.tone: a colour like #8a5a3c',
      'x.tones: a list of 1 to 8 colours like #8a5a3c',
      'x.of: one of door, window',
      'x.lib: the id of something in the library',
      'x.solid: true, or left out',
    ])
  })

  it('is never a word for a number, a number that is none, or one that never ends', () => {
    for (const w of ['3', NaN, Infinity, -Infinity, null, undefined, [], {}, true, new Date(), 10n]) expect(read({ w }, { w: [0, 5] }), String(w)).toMatchObject({ got: {}, wrong: ['x.w: a number from 0 to 5'] })
    for (const at of [[1, 2], [1, 2, 3, 4], [1, 2, NaN], ['1', 2, 3], { 0: 1, 1: 2, 2: 3, length: 3 }, '123']) expect(read({ at }, { at: { many: 3, of: [0, 5] } }).wrong).toHaveLength(1)
    // nothing less than nothing: what is written down is the same number everywhere
    expect(Object.is(read({ w: -0 }, { w: [-1, 1] }).got.w, 0)).toBe(true)
  })

  it('may be left out where its rule says so, or said to be nothing, but is not something else', () => {
    const may: Record<string, Rule> = { w: [0, 1, '?'], n: { whole: [1, 2], may: true }, at: { many: 2, of: [0, 1], may: true }, tone: 'colour?', of: ['?', 'a'], lib: 'id?', yes: 'yes' }
    expect(read({}, may)).toEqual({ got: {}, wrong: [], eased: [] })
    expect(read(Object.fromEntries(Object.keys(may).map((k) => [k, null])), may)).toEqual({ got: {}, wrong: [], eased: [] })
    expect(read({ yes: false }, may)).toEqual({ got: {}, wrong: [], eased: [] })
    expect(read(Object.fromEntries(Object.keys(may).map((k) => [k, 'x'])), may).wrong).toHaveLength(6)
    expect(read({ of: '?' }, may).wrong).toEqual(['x.of: one of a'])
  })

  it('is left out and said where there is no such field, however it was put in', () => {
    const got = read(JSON.parse('{"w":1,"__proto__":{"w":9},"constructor":{"prototype":{"w":9}},"onload":"alert(1)","toString":1}'), { w: [0, 5] })
    expect(got).toEqual({ got: { w: 1 }, wrong: [], eased: ['x.__proto__ is not used', 'x.constructor is not used', 'x.onload is not used', 'x.toString is not used'] })
    expect(Object.getPrototypeOf(got.got)).toBe(Object.prototype)
    expect(({} as Bag).w).toBeUndefined()
    // and what every object has is not taken for a field of it
    expect(read({}, Object.fromEntries(['toString', 'constructor'].map((k) => [k, 'yes'] as const)))).toEqual({ got: {}, wrong: [], eased: [] })
    expect(read({ ['x'.repeat(500)]: 1 }, {}).eased[0].length).toBeLessThan(60)
  })

  it('is part of something, or there is nothing there', () => {
    for (const x of [undefined, null, 3, 'x', [1, 2], true]) expect(bag(x)).toEqual({})
  })

  it('has every sort of rule said in words that somebody could go by', () => {
    for (const r of [[0, 1], [0, 1, '?'], ['a', 'b'], ['?', 'a'], { whole: [0, 1] }, { many: 2, of: [0, 1] }, 'colour', 'colour?', 'colours', 'id?', 'yes'] as Rule[]) expect(asked(r)).toMatch(/^[a-z][\w ,#.-]+$/)
  })
})

describe('words that came from outside', () => {
  const said = (v: unknown, most = 60) => {
    const { say, ...h } = heard()
    return { got: words(v, most, 'name', say), ...h }
  }
  it('are words, tidied, in any language', () => {
    expect(said('  Office \n\t chair ').got).toBe('Office chair')
    expect(said('Fauteuil Ã  bascule, 0.9 m × 1.2 m (3 seats) & table').wrong).toEqual([])
    expect(said("Sam's chair – No. 3/4, 50% off #2 @ home").wrong).toEqual([])
    expect(said('B&Q; two doors, 2@1.2m; tables & chairs; 1:50').wrong).toEqual([])
    expect(said('Кресло 椅子').got).toBe('Кресло 椅子')
    expect(said(undefined)).toEqual({ got: '', wrong: [], eased: [] })
  })
  it('have nothing in them that cannot be seen, or that turns the rest about', () => {
    expect(said('Chair\u202E\u200B\u0000\uFEFFs').got).toBe('Chair s')
    // half of a letter that is written in two halves: the account cannot keep one
    expect(said('Chair \uD83E').got).toBe('Chair')
    expect(said('Chair \u{1FA91}').got).toBe('Chair \u{1FA91}')
  })
  it('have no links and no code', () => {
    for (const v of ['<script>alert(1)</script>', 'Chair <b>', 'see www.example.com', 'https://example.org/x', 'http:x', 'chair.example.co.uk', 'example.com', '[here](x)', 'javascript:alert(1)', 'data:text/html,x', '`rm`', '{{x}}', '${x}', 'a\\b', '//x://y', 'mailto:x', 'sam@carter.example', '&lt;b&gt;', '&#60;b', '\uFF1Cb\uFF1E', '\uFF48\uFF54\uFF54\uFF50\uFF53\uFF1A//x', 'chair\uFF0Ecom'])
      expect(said(v), v).toEqual({ got: '', wrong: ['name: only words, with no links and no code in them'], eased: [] })
  })
  it('may have a link in them where they are from somebody who may say so, and are still tidied and held to their length', () => {
    const { say, wrong } = heard()
    expect(words(' See  www.example.com ', 60, 'answer', say, true)).toBe('See www.example.com')
    expect(words('x'.repeat(61), 60, 'answer', say, true)).toBe('')
    expect(wrong).toEqual(['answer: 61 letters, and 60 is the most'])
  })
  it('are no longer than there is room for, and are not cut short without a word', () => {
    expect(said('x'.repeat(60)).got).toHaveLength(60)
    expect(said('x'.repeat(61))).toEqual({ got: '', wrong: ['name: 61 letters, and 60 is the most'], eased: [] })
    expect(said('x'.repeat(5_000_000)).wrong).toEqual(['name: 5000000 letters, and 60 is the most'])
    for (const v of [3, {}, ['a'], true]) expect(said(v).wrong).toEqual(['name: words'])
  })
})

describe('an id', () => {
  it('is letters and numbers, whoever made it', () => {
    for (const x of ['office-chair', 'a', '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e', 'k3j9x0q2m1zz', 'tv_55']) expect(isId(x), x).toBe(true)
    for (const x of ['', '-a', 'a b', '../a', 'a/b', 'a.b', '<a>', 'é', 'a'.repeat(61), 3, null, undefined, ['a']]) expect(isId(x), String(x)).toBe(false)
  })
})
