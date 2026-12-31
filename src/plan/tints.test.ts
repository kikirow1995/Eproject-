import { beforeAll, describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { loadShelf, thingsIn } from '../model/library'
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
