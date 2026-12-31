import { describe, expect, it } from 'vitest'
import type { Bag } from './fields'
import { loadShelf, shelfNow, type LibThing } from './library'
import { SURFACES } from './surfaceList'
import { LAYERS, LOOKS, MOST_LAYERS, nearestFinish, readLook, readTexture, seedOf, surfaceOf, tileOf, USES, type Look, type TextureSpec } from './surfaces'

const read = (raw: unknown) => {
  const wrong: string[] = []
  const eased: string[] = []
  return { got: readTexture(raw, { wrong: (w) => void wrong.push(w), eased: (w) => void eased.push(w) }), wrong, eased }
}
const look = (raw: unknown) => {
  const wrong: string[] = []
  const eased: string[] = []
  return { got: readLook(raw, { wrong: (w) => void wrong.push(w), eased: (w) => void eased.push(w) }), wrong, eased }
}
const spec = (id: string) => SURFACES.find((s) => s.id === id)!.spec as TextureSpec
const plain = { use: ['floor'], base: '#a0a0a0', look: { kind: 'plain' } }

describe('the finishes that come with the app', () => {
  it('are each under what it is a sort of, and there are some for every use', () => {
    for (const group of ['Brick', 'Block', 'Render', 'Stone', 'Boards', 'Metal', 'Roofing', 'Glass', 'Wood floors', 'Tiles', 'Marble and concrete', 'Carpet', 'Ceilings', 'Paving']) expect(SURFACES.filter((s) => s.group === group).length, group).toBeGreaterThan(0)
    for (const u of USES) expect(SURFACES.filter((s) => (s.spec as TextureSpec).use.includes(u.id)).length, u.id).toBeGreaterThan(3)
  })
  it('are each of a colour from a way off, and only what is seen through says so', () => {
    const clear = SURFACES.filter((s) => (s.spec as TextureSpec).clear)
    expect(clear.map((s) => s.id)).toEqual(expect.arrayContaining(['glass-clear', 'poly']))
    expect(clear.filter((s) => !['Glass', 'Roofing'].includes(s.group)).map((s) => s.id)).toEqual([])
  })
})

describe('a finish that came from outside', () => {
  it('says what is wrong with it in words that it can be put right by', () => {
    expect(read(undefined).wrong).toEqual(['base: a colour like #b06a4f, which is what it is from a way off', 'use: at least one of outside, inside, floor, ceiling, roof, ground, and nothing else', 'look.kind: one of plain, grains, units, boards, ribs, zigzag, clouds, layers'])
    expect(read({ ...plain, use: ['floor', 'moon'] }).wrong).toHaveLength(1)
    expect(read({ ...plain, clear: 0.9 }).wrong).toEqual(['clear: a number from 0.05 to 0.6'])
    expect(look({ kind: 'units', w: 0.2, h: 0.1, joint: 0.01, joints: '#ffffff', tones: ['#a05040'], bond: 'fancy' }).wrong).toEqual(['look.bond: one of stretcher, third, stack, header, flemish, english'])
    expect(look({ kind: 'grains', colours: ['#ffffff'], many: 90000, min: 0.01, max: 0.02 }).wrong).toEqual(['look.many: a number from 10 to 20000'])
  })

  it('has to go together', () => {
    const units = { kind: 'units', w: 0.02, h: 0.02, joint: 0.02, joints: '#ffffff', tones: ['#a05040'], bond: 'stack' }
    expect(look(units).wrong).toEqual(['look.joint: less than w, which is 0.02', 'look.joint: less than h, which is 0.02'])
    expect(look({ kind: 'grains', colours: ['#ffffff'], many: 100, min: 0.03, max: 0.02 }).wrong).toEqual(['look.min: no more than max, which is 0.02'])
    expect(look({ kind: 'ribs', every: 0.1, wide: 0.2, form: 'box', deep: 0.5 }).wrong).toEqual(['look.wide: no more than every, which is 0.1'])
    expect(look({ kind: 'zigzag', w: 0.1, long: 0.15, joint: 0, joints: '#ffffff', tones: ['#a05040'] }).wrong).toEqual(['look.long: from twice w to eight times'])
    expect(look({ kind: 'layers', tile: [1, 1], layers: [{ l: 'units', w: 0.02, h: 0.02, gap: 0.03, joint: '#ffffff', bond: 'half', tones: ['#ffffff'] }] }).wrong).toEqual(['look.layers 1, gap: less than w, which is 0.02', 'look.layers 1, gap: less than h, which is 0.02'])
    expect(look({ kind: 'layers', tile: [1, 1], layers: [{ l: 'speckle', tones: ['#ffffff'], n: 9, size: [0.02, 0.01], alpha: 1 }] }).wrong).toEqual(['look.layers 1, size: the smallest and then the biggest'])
  })

  it('has no more thrown on it than there is room for, or it would never be done drawing', () => {
    const speckle = (tile: number, n: number, size: number) => look({ kind: 'layers', tile: [tile, tile], layers: [{ l: 'speckle', tones: ['#ffffff'], n, size: [0.001, size], alpha: 1 }] })
    expect(speckle(0.05, 6000, 0.1).wrong).toEqual(['look.layers 1, n: 6000 of them up to 0.1 across would cover it 24000 times over, and 50 is the most'])
    expect(look({ kind: 'grains', colours: ['#ffffff'], many: 20000, min: 0.1, max: 0.3 }).wrong).toEqual(['look.many: 20000 of them up to 0.3 across would cover it 1800 times over, and 50 is the most'])
    // big flakes laid close, and more of the smallest than anybody could count, are neither of them that
    expect(speckle(1, 6000, 0.05).wrong).toEqual([])
    expect(speckle(0.05, 6000, 0.002).wrong).toEqual([])
    expect(look({ kind: 'grains', colours: ['#ffffff'], many: 20000, min: 0.001, max: 0.04 }).wrong).toEqual([])
    // and what is wrong about it in some other way is said by itself
    expect(look({ kind: 'layers', layers: [{ l: 'speckle', tones: ['#ffffff'], n: 6000, size: [0.001, 0.1], alpha: 1 }] }).wrong).toEqual(['look.tile: two numbers from 0.05 to 12'])
  })

  it('is made of what is known, with everything else left out and said', () => {
    const got = read(JSON.parse('{"t":"texture","use":["floor","inside","floor"],"base":"#ABCDEF","src":"https://example.com/x.png","look":{"kind":"plain","run":"alert(1)","__proto__":{"polluted":1}},"clear":null}'))
    expect(got).toEqual({ got: { t: 'texture', use: ['floor', 'inside'], base: '#abcdef', look: { kind: 'plain' } }, wrong: [], eased: ['look.run is not used', 'look.__proto__ is not used', 'src is not used'] })
    expect(({} as Bag).polluted).toBeUndefined()
  })

  it('has no colour that is anything but a colour, no size that is no number, and no more of anything than can be drawn', () => {
    for (const base of ['url(https://example.com)', 'red', '#fff', '#12345g', 0xffffff, null, '#ffffff;x']) expect(read({ ...plain, base }).got, String(base)).toBeUndefined()
    for (const w of [NaN, Infinity, '1', -1, 0, 1e-9, null]) expect(look({ kind: 'boards', w, gap: 0, gaps: '#000000', tones: ['#000000'] }).got, String(w)).toBeUndefined()
    expect(look({ kind: 'plain', tones: Array(1e5).fill('#000000') }).eased).toEqual(['look.tones is not used'])
    expect(look({ kind: 'grains', colours: Array(9).fill('#000000'), many: 100, min: 0.01, max: 0.02 }).got).toBeUndefined()
    const layer = { l: 'cloud', tone: '#000000', size: 0.1, alpha: 0.5 }
    expect(look({ kind: 'layers', tile: [1, 1], layers: Array(MOST_LAYERS).fill(layer) }).got).toBeDefined()
    expect(look({ kind: 'layers', tile: [1, 1], layers: Array(1e5).fill(layer) }).wrong).toEqual([`look.layers: a list of 1 to ${MOST_LAYERS}`])
    for (const layers of [[], 'x', undefined, [null], [{ l: 'code' }], [{ l: 'toString' }]]) expect(look({ kind: 'layers', tile: [1, 1], layers }).got, JSON.stringify(layers)).toBeUndefined()
    for (const kind of ['code', 'toString', '__proto__', 'constructor', 3, null]) expect(look({ kind }).wrong, String(kind)).toHaveLength(1)
  })

  it('may be of a picture, which is one that is kept with the photos and never a link', () => {
    expect(look({ kind: 'picture', pic: 'k3j9x0q2m1zz', w: 1.2, h: 0.6 }).got).toEqual({ kind: 'picture', pic: 'k3j9x0q2m1zz', w: 1.2, h: 0.6 })
    for (const pic of ['https://example.com/a.png', '//example.com/a', 'a.png', 'data:image/png;base64,xx', '', 3, undefined]) expect(look({ kind: 'picture', pic, w: 1, h: 1 }).got, String(pic)).toBeUndefined()
  })

  it('has a rule for every field that each sort of look has', () => {
    expect(Object.keys(LOOKS)).toEqual(['plain', 'grains', 'units', 'boards', 'ribs', 'zigzag', 'clouds'])
    expect(Object.keys(LAYERS)).toEqual(['units', 'grain', 'speckle', 'stripes', 'veins', 'cloud', 'weave'])
  })
})

describe('how much of a pattern there is before it comes round again', () => {
  const times = (a: number, b: number) => Math.abs(a / b - Math.round(a / b)) < 1e-6
  it('is a whole number of whatever it is made of, both ways, so that there is no seam', () => {
    for (const s of SURFACES) {
      const x = (s.spec as TextureSpec).look
      const [w, h] = tileOf(x)
      expect(w > 0 && h > 0 && Number.isFinite(w * h), s.id).toBe(true)
      if (x.kind === 'units') expect(times(w, x.bond === 'flemish' ? x.w * 1.5 : x.w) && times(h, x.h), s.id).toBe(true)
      if (x.kind === 'boards') expect(times(x.up ? w : h, x.w), s.id).toBe(true)
      if (x.kind === 'ribs') expect(times(x.up ? w : h, x.every), s.id).toBe(true)
    }
  })
  it('has the courses of a bond come round with it', () => {
    const units = (more: Partial<Extract<Look, { kind: 'units' }>>): Look => ({ kind: 'units', w: 0.225, h: 0.075, joint: 0.01, joints: '#ffffff', tones: ['#a05040'], bond: 'stretcher', ...more })
    const rows = (x: Look) => Math.round(tileOf(x)[1] / 0.075)
    expect([rows(units({})) % 2, rows(units({ bond: 'third' })) % 3, rows(units({ bond: 'english' })) % 2]).toEqual([0, 0, 0])
    expect(times(tileOf(units({ bond: 'flemish' }))[0], 0.225 * 1.5)).toBe(true)
    expect(tileOf(units({ w: 0.075, turns: true, tones: ['#ffffff', '#000000', '#888888'] })).map((n) => Math.round(n / 0.075) % 3)).toEqual([0, 0])
    expect(tileOf({ kind: 'picture', pic: 'x', w: 1.3, h: 0.4 })).toEqual([1.3, 0.4])
    expect(tileOf({ kind: 'layers', tile: [2, 1], layers: [] })).toEqual([2, 1])
  })
})

describe('which of the five there have always been a finish is most like', () => {
  it('is what an old copy of the app shows in its place', () => {
    const like = (id: string) => nearestFinish(spec(id))
    expect(SURFACES.filter((s) => s.group === 'Brick' && like(s.id) !== 'brick').map((s) => s.id)).toEqual([])
    expect(['block-grey', 'stone-ashlar', 'stone-rubble', 'stone-slate', 'floor-check', 'tile-metro'].map(like)).toEqual(Array(6).fill('stone'))
    expect(['render-white', 'pebbledash', 'floor-epoxy', 'floor-marble', 'glass-clear', 'tarmac'].map(like)).toEqual(Array(6).fill('render'))
    expect(['timber-lap', 'timber-cedar', 'panel-boards', 'floor-walnut'].map(like)).toEqual(Array(4).fill('timber'))
    expect(['metal-box', 'metal-corrugated', 'metal-seam', 'metal-panel', 'poly'].map(like)).toEqual(Array(5).fill('metal'))
  })
  it('goes by what one made of layers is made of', () => {
    const layers = (...l: Extract<Look, { kind: 'layers' }>['layers']) => nearestFinish({ look: { kind: 'layers', tile: [1, 1], layers: l } })
    const grain = { l: 'grain', tone: '#000000', fine: 0.01, alpha: 0.5 } as const
    const units = { l: 'units', w: 0.215, h: 0.065, gap: 0.01, joint: '#ffffff', bond: 'half', tones: ['#a05040'] } as const
    expect([layers(grain), layers({ ...units, w: 1.2, h: 0.15, tones: ['#a05040'] }, grain), layers({ ...units, tones: ['#a05040'] }), layers({ l: 'cloud', tone: '#000000', size: 1, alpha: 1 })]).toEqual(['metal', 'timber', 'brick', 'render'])
  })
})

describe('the finish that goes by an id', () => {
  it('is on the shelf, or is one that the job has with it, and is the same thing each time', async () => {
    const mine: LibThing = { id: 'mine', v: 1, kind: 'texture', name: 'My tiles', group: 'Tiles', spec: spec('floor-check') }
    const p = { lib: [mine] }
    expect([surfaceOf('floor-check'), surfaceOf('mine', p)]).toEqual([undefined, undefined])
    await loadShelf()
    expect(surfaceOf('mine', p)).toEqual({ id: 'mine', name: 'My tiles', ...spec('floor-check') })
    expect(surfaceOf('mine', p)).toBe(surfaceOf('mine', p))
    expect(surfaceOf('floor-check')).toMatchObject({ id: 'floor-check', name: 'Black and white tiles', use: ['floor'] })
    // a chair is no finish, and what is not there is not there
    expect(shelfNow().has('office-chair')).toBe(true)
    expect([surfaceOf('office-chair'), surfaceOf('gone', p), surfaceOf(undefined, p)]).toEqual([undefined, undefined, undefined])
  })
  it('is as mixed as it was the last time, on every device', () => {
    expect([seedOf('brick-flemish'), seedOf('a'), seedOf('')]).toEqual([seedOf('brick-flemish'), 7 * 31 + 98, 8])
    for (const s of SURFACES) expect(Number.isInteger(seedOf(s.id)) && seedOf(s.id) > 0 && seedOf(s.id) < 2147483647, s.id).toBe(true)
    expect(new Set(SURFACES.map((s) => seedOf(s.id))).size).toBe(SURFACES.length)
  })
})
