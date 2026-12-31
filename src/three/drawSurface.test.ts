import { describe, expect, it } from 'vitest'
import { SURFACES } from '../model/surfaceList'
import { tileOf, type Look, type Surface, type TextureSpec } from '../model/surfaces'
import { course, Dots, dotsOf, drawSurface, surfaceDots } from './drawSurface'

const all: Surface[] = SURFACES.map((s) => ({ id: s.id, name: s.name, ...(s.spec as TextureSpec) }))
const one = (look: Look, base = '#808080'): Surface => ({ t: 'texture', id: 'one', name: 'One', use: ['floor'], base, look })
const LAYERED: Surface[] = [
  one({ kind: 'layers', tile: [1.2, 1.2], layers: [{ l: 'units', w: 0.6, h: 0.2, gap: 0.004, joint: '#4a3a2a', bond: 'half', tones: ['#b98d5b', '#c49a68'], vary: 0.1, edge: 0.4 }, { l: 'grain', tone: '#6b4a2a', fine: 0.012, alpha: 0.4 }] }),
  one({ kind: 'layers', tile: [0.6, 0.6], layers: [{ l: 'units', w: 0.3, h: 0.1, gap: 0.004, joint: '#4a3a2a', bond: 'herringbone', tones: ['#b98d5b', '#c49a68'] }] }),
  one({ kind: 'layers', tile: [0.6, 0.6], layers: [{ l: 'units', w: 0.3, h: 0.1, gap: 0.004, joint: '#4a3a2a', bond: 'basket', tones: ['#b98d5b', '#c49a68'] }] }),
  one({ kind: 'layers', tile: [0.9, 0.9], layers: [{ l: 'cloud', tone: '#5a3a2a', size: 0.3, alpha: 0.6 }, { l: 'veins', tone: '#202020', size: 0.3, wide: 0.01, alpha: 0.8 }, { l: 'speckle', tones: ['#ffffff', '#000000'], n: 400, size: [0.004, 0.02], alpha: 0.7 }] }),
  one({ kind: 'layers', tile: [0.2, 0.2], layers: [{ l: 'weave', tone: '#1c2c4c', every: 0.01, alpha: 0.8 }, { l: 'stripes', every: 0.05, wide: 0.004, tone: '#ffffff', alpha: 0.5, up: true }] }),
]

/** Every finish that there is takes a while to draw: each is drawn once, and looked at for whatever is to be asked of it. */
const had = new Map<Surface, Dots>()
const drawn = (s: Surface): Dots => had.get(s) ?? (had.set(s, surfaceDots(s, 256)), had.get(s)!)

/** How unlike two lines of dots are, across it or down it. */
const unlike = (d: Dots, a: number, b: number, down = false) => {
  const n = down ? d.h : d.w
  let sum = 0
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) sum += Math.abs(d.px[(down ? i * d.w + a : a * d.w + i) * 3 + c] - d.px[(down ? i * d.w + b : b * d.w + i) * 3 + c])
  return sum / (n * 3)
}
const worst = (d: Dots, down: boolean) => {
  const n = down ? d.w : d.h
  return Math.max(...Array.from({ length: n - 1 }, (_, i) => unlike(d, i, i + 1, down)))
}
const says = (s: Surface) => s.look.kind + (s.look.kind === 'layers' ? ` of ${s.look.layers.map((l) => l.l + ('bond' in l ? ` ${l.bond}` : '')).join(', ')}` : ` ${s.id}`)

describe('drawing a finish', () => {
  it('has no seam where the tile comes round again: it changes no more there than it does somewhere in the middle', () => {
    for (const s of [...all, ...LAYERED]) {
      const d = drawn(s)
      const most = [false, true].map((down) => worst(d, down))
      // boards as long as the tile end where it does, and nowhere else: the joint there is no plainer than the joints between them, but for
      // what comes of the lightest board of them lying next to the darkest
      const jointed = s.look.kind === 'layers' && s.look.layers.some((l) => l.l === 'units') ? Math.max(...most) * 1.3 : 0
      for (const down of [false, true]) expect(unlike(d, (down ? d.w : d.h) - 1, 0, down), `${says(s)}, ${down ? 'side to side' : 'top to bottom'}`).toBeLessThanOrEqual(Math.max(most[+down] * 1.15, jointed) + 1)
    }
  }, 120000)

  it('puts down only colours, in places, whatever the numbers are', () => {
    for (const s of [...all, ...LAYERED]) {
      const d = drawn(s)
      expect(d.px.every((n) => n >= -0.01 && n <= 255.01), says(s)).toBe(true)
    }
  })

  it('is the same every time, and something else for another of the same sort', () => {
    const brick = all.find((s) => s.id === 'brick-stock')!
    expect(surfaceDots(brick, 128).px).toEqual(surfaceDots(brick, 128).px)
    expect(surfaceDots({ ...brick, id: 'other' }, 128).px).not.toEqual(surfaceDots(brick, 128).px)
    expect(surfaceDots(LAYERED[0], 128).px).toEqual(surfaceDots(LAYERED[0], 128).px)
  })

  it('comes out near the colour that it is said to be from a way off', () => {
    for (const s of all) {
      const d = drawn(s)
      // in one go by hand: there are a hundred million numbers in all of them together
      const mean = [0, 0, 0]
      for (let i = 0; i < d.px.length; i++) mean[i % 3] += d.px[i] / (d.w * d.h)
      const said = [1, 3, 5].map((i) => Number.parseInt(s.base.slice(i, i + 2), 16))
      expect(Math.max(...mean.map((v, i) => Math.abs(v - said[i]))), `${s.id}: ${mean.map(Math.round)} where ${said} is said`).toBeLessThan(40)
    }
  })

  it('gives boards that are painted all one colour, and no two of bare wood the same', () => {
    const shades = (grain?: number) => {
      const s = one({ kind: 'boards', w: 0.1, up: true, gap: 0.004, gaps: '#b9beb5', tones: ['#e1e5de'], ...(grain ? { grain } : {}) })
      const d = surfaceDots(s, 256)
      const each = d.w / Math.round(tileOf(s.look)[0] / 0.1)
      // the mean of each board down the middle third of it, clear of the gaps
      return Array.from({ length: Math.round(d.w / each) }, (_, i) => {
        let [sum, n] = [0, 0]
        for (let y = 0; y < d.h; y++) for (let x = Math.ceil((i + 1 / 3) * each); x < (i + 2 / 3) * each; x++, n++) sum += d.px[(y * d.w + x) * 3]
        return Math.round(sum / n)
      })
    }
    expect(new Set(shades()).size).toBe(1)
    expect(new Set(shades(0.8)).size).toBeGreaterThan(4)
  })

  it('is quick to draw, however small what it is made of', () => {
    const small: Look[] = [
      { kind: 'units', w: 0.015, h: 0.015, joint: 0.002, joints: '#ffffff', tones: ['#a05040'], bond: 'flemish', vary: 1, edge: 1 },
      { kind: 'zigzag', w: 0.03, long: 0.06, joint: 0.002, joints: '#ffffff', tones: ['#a05040'], grain: 1 },
      { kind: 'boards', w: 0.02, long: 0.2, gap: 0.002, gaps: '#000000', tones: ['#a05040'], grain: 1 },
      { kind: 'grains', colours: ['#ffffff'], many: 20000, min: 0.0005, max: 0.3 },
      { kind: 'clouds', to: '#000000', deep: 1, size: 0.1, veins: '#ffffff' },
      { kind: 'ribs', every: 0.03, wide: 0.03, form: 'roll', deep: 1 },
    ]
    for (const look of small) {
      const s = one(look)
      const [w, h, k] = dotsOf(s)
      const d = new Dots(w, h)
      drawSurface(d, w, h, k, s)
      expect(d.n, look.kind).toBeLessThan(40000)
      expect(Math.max(w, h), look.kind).toBeLessThanOrEqual(512)
    }
  })

  it('is one colour where that is all it is, and where it is a picture that has not come', () => {
    for (const look of [{ kind: 'plain' }, { kind: 'picture', pic: 'x', w: 1, h: 1 }] as Look[]) expect([...new Set(surfaceDots(one(look, '#102030'), 64).px)]).toEqual([16, 32, 48])
    expect(dotsOf(one({ kind: 'plain' }))).toEqual([8, 8, 8])
  })
})

describe('how bricks are laid', () => {
  it('sets each course out as its bond has it', () => {
    expect([0, 1, 2].map((r) => course('stretcher', r).from)).toEqual([0, 0.5, 0])
    expect([0, 1, 2, 3].map((r) => course('third', r).from)).toEqual([0, 1 / 3, 2 / 3, 0])
    expect(course('stack', 1)).toEqual({ run: [1], from: 0 })
    expect(course('header', 1)).toEqual({ run: [0.5], from: 0.25 })
    expect([0, 1].map((r) => course('english', r).run)).toEqual([[1], [0.5]])
    // a long one and then a short one, with each short one over the middle of a long one
    expect([course('flemish', 0), course('flemish', 1)]).toEqual([{ run: [1, 0.5], from: 0 }, { run: [1, 0.5], from: 0.75 }])
  })
})
