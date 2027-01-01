import { beforeAll, describe, expect, it, vi } from 'vitest'
import { buildDemo } from '../model/demo'
import { loadShelf, thingsIn, type LibThing } from '../model/library'
import { anyLaid, quiet, tintsOf } from './tints'

const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))

describe('the colour of a finish on the plan', () => {
  beforeAll(() => loadShelf())

  it('is as light as the colours that rooms have, whatever it is, and no stronger', () => {
    for (const hex of ['#000000', '#ffffff', '#2f0f10', '#d01020', '#1030d0', '#7a5a35', '#808080', '#00ff00']) {
      const [r, g, b] = channels(quiet(hex)!)
      const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)]
      expect((most + least) / 510, hex).toBeGreaterThan(0.61)
      expect((most + least) / 510, hex).toBeLessThan(0.81)
      expect(most - least, hex).toBeLessThan(90)
    }
    // and is still the same colour: red is most of a red one, and there is no colour in a grey one
    const [r, g, b] = channels(quiet('#a01818')!)
    expect([r > g + 40, r > b + 40, Math.abs(g - b) < 3]).toEqual([true, true, true])
    expect(new Set(channels(quiet('#808080')!)).size).toBe(1)
  })

  it('is had without reading all that there is to choose from, whatever everybody has been given', async () => {
    vi.resetModules()
    const given = { id: 'given', v: 1, kind: 'texture', name: 'Our cork', group: 'Cork', spec: { t: 'texture', use: ['floor'], base: '#a0805a', look: { kind: 'plain' } } } as LibThing
    // there is no browser here to draw it in: as a page of text it is drawn once, with what there is by then
    vi.doMock('react', async (real) => ({ ...(await real<object>()), useSyncExternalStore: (_tell: unknown, now: () => unknown) => now() }))
    vi.doMock('../model/made', async (real) => ({ ...(await real<object>()), useEverybodys: () => [given] }))
    const [{ renderToStaticMarkup }, { createElement }, library, { useTints }] = await Promise.all([import('react-dom/server'), import('react'), import('../model/library'), import('./tints')])
    await library.loadShelf()
    const p = buildDemo()
    p.buildings[0].levels[0].rooms[0].floor = 'floor-oak'
    const read = vi.spyOn(JSON, 'parse')
    expect(renderToStaticMarkup(createElement(() => createElement('p', null, useTints(p, true)?.('floor-oak'))))).toMatch(/^<p>#[0-9a-f]{6}<\/p>$/)
    expect(read).toHaveBeenCalledTimes(1)
    read.mockRestore()
    vi.doUnmock('react')
    vi.doUnmock('../model/made')
  })

  it('is left as it was where there is none, or none that can be read', () => {
    const p = buildDemo()
    expect(anyLaid(p)).toBe(false)
    const tints = tintsOf(p)
    expect([tints(undefined), tints('no-such-thing'), tints('sofa-2'), quiet('red'), quiet('url(#x)')]).toEqual([undefined, undefined, undefined, undefined, undefined])
    p.buildings[0].levels[0].rooms[0].floor = 'floor-oak'
    expect(anyLaid(p)).toBe(true)
    expect(tints('floor-oak')).toMatch(/^#[\da-f]{6}$/)
  })

  it('is known for one that came with the job as well', () => {
    const own = { id: 'theirs', v: 1, kind: 'texture', name: 'Their floor', group: 'Carpet', spec: { t: 'texture', use: ['floor'], base: '#a01818', look: { w: 1, h: 1, layers: [{ t: 'fill', colour: '#a01818' }] } } }
    const lib = thingsIn([own])
    if (lib.length) expect(tintsOf({ lib })('theirs')).toBe(quiet('#a01818'))
    else expect(tintsOf({ lib: [own] as never })('theirs')).toBeUndefined()
  })
})
