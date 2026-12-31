import { describe, expect, it } from 'vitest'
import { tileOf, type Layer, type Look, type Surface } from '../model/surfaces'
import { SURFACES } from '../model/surfaceList'
import { sampleWidth, surfaceDots, surfacePart, surfaceSample, type Dots } from './drawSurface'

const one = (look: Look, base = '#ffffff', id = 'one'): Surface => ({ t: 'texture', id, name: 'One', use: ['floor'], base, look })
const layers = (side: number, ...list: Layer[]): Look => ({ kind: 'layers', tile: [side, side], layers: list })
const units = (w: number, h: number, more: Partial<Extract<Layer, { l: 'units' }>> = {}): Layer => ({ l: 'units', w, h, gap: 0, joint: '#000000', bond: 'stack', tones: ['#ffffff'], vary: 0, edge: 0, ...more })
/** How light a dot is, from 0 to 255. */
const light = (d: Dots, x: number, y: number) => (d.px[(y * d.w + x) * 3] + d.px[(y * d.w + x) * 3 + 1] + d.px[(y * d.w + x) * 3 + 2]) / 3
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i)
/** How much changes from each dot to the next one across, and to the next one down. */
const changes = (d: Dots) => {
  let [across, down] = [0, 0]
  for (let y = 1; y < d.h; y++)
    for (let x = 1; x < d.w; x++) {
      across += Math.abs(light(d, x, y) - light(d, x - 1, y))
      down += Math.abs(light(d, x, y) - light(d, x, y - 1))
    }
  return { across, down }
}

describe('a finish, looked at closely', () => {
  it('has painted boards all of the one colour, and no two of bare wood alike', () => {
    const boards = (grain?: number) => {
      const look: Look = { kind: 'boards', w: 0.15, gap: 0.004, gaps: '#445566', tones: ['#8899aa'], lap: true, ...(grain && { grain }) }
      const d = surfaceDots(one(look), 256)
      const n = Math.round(tileOf(look)[1] / 0.15)
      return new Set(upTo(n).map((i) => Math.round(light(d, 5, Math.floor(((i + 0.6) * d.h) / n)))))
    }
    expect(boards().size).toBe(1)
    expect(boards(0.5).size).toBeGreaterThan(3)
  })

  it('has every joint and every line there, as strong in one place as in the next, though they are thinner than a dot', () => {
    // twelve to the tile, and 512 dots: no two of them fall at the same place on a dot
    const joints = surfaceDots(one(layers(1.3, units(1.3 / 12, 1.3 / 2, { gap: 0.0015 }))))
    const lines = surfaceDots(one(layers(1.3, { l: 'stripes', every: 1.3 / 12, wide: 0.0015, tone: '#000000', alpha: 1, up: true })))
    for (const d of [joints, lines]) {
      const dark = upTo(12).map((i) => {
        const from = Math.round(((i - 0.5) * d.w) / 12)
        return upTo(Math.floor(d.w / 12)).reduce((sum, x) => sum + 255 - light(d, (from + x + d.w) % d.w, 40), 0) / 255
      })
      // each is as dark, one dot with another, as the part of a dot that it is wide
      const wide = (0.0015 / 1.3) * d.w
      for (const x of dark) expect(x).toBeCloseTo(wide, 2)
    }
  })

  it('has the grain of a board the long way of it, whether the board lies down or stands up, and upwards in shingles, which are split', () => {
    const grain: Layer = { l: 'grain', tone: '#000000', fine: 0.012, alpha: 0.8 }
    const lying = changes(surfaceDots(one(layers(1.2, units(1.2, 0.15), grain)), 256))
    const standing = changes(surfaceDots(one(layers(1.2, units(0.15, 1.2), grain)), 256))
    expect(lying.down).toBeGreaterThan(lying.across * 3)
    expect(standing.across).toBeGreaterThan(standing.down * 3)
    const split = changes(surfaceDots(one(layers(1.2, units(0.3, 0.15), { ...grain, up: true })), 256))
    expect(split.across).toBeGreaterThan(split.down * 2)
  })

  it('has boards of any length in a row that is laid as they come, and bricks that are all of one', () => {
    const lengths = (bond: 'random' | 'half') => {
      const d = surfaceDots(one(layers(2, units(0.5, 0.2, { gap: 0.018, bond }))), 256)
      // along the middle of the third row: it is dark where one ends
      const y = Math.floor(d.h / 4)
      const ends = upTo(d.w).filter((x) => light(d, x, y) < 128 && light(d, (x + d.w - 1) % d.w, y) >= 128)
      return ends.map((x, i) => (ends[(i + 1) % ends.length] - x + d.w) % d.w)
    }
    const [boards, bricks] = [lengths('random'), lengths('half')]
    expect([boards.length, bricks.length]).toEqual([4, 4])
    expect(Math.max(...bricks) - Math.min(...bricks)).toBeLessThan(3)
    expect(Math.max(...boards) - Math.min(...boards)).toBeGreaterThan(8)
  })

  it('has stones that are left rough in rows of no one height, with edges that waver, and those are the ones with the wide joints', () => {
    const rows = (gap: number) => {
      const d = surfaceDots(one(layers(2, units(0.4, 0.2, { gap, bond: 'random' }))), 256)
      // where each of the ten joints begins, down every line of dots that is nowhere in a joint between two of a row
      const begins = upTo(d.w).map((x) => upTo(d.h).filter((y) => light(d, x, y) < 128 && light(d, x, (y + d.h - 1) % d.h) >= 128)).filter((ys) => ys.length === 10)
      const heights = begins[0].map((y, i) => (begins[0][(i + 1) % 10] - y + d.h) % d.h)
      return { uneven: Math.max(...heights) - Math.min(...heights), places: new Set(begins.map((ys) => ys[4])).size }
    }
    const [cut, rough] = [rows(0.018), rows(0.03)]
    expect(cut.uneven).toBeLessThan(2)
    expect(cut.places).toBe(1)
    expect(rough.uneven).toBeGreaterThan(5)
    expect(rough.places).toBeGreaterThan(1)
  })

  it('has studs that are round, and tiles that are square at the corners', () => {
    // one of them to the tile, a little way in from two of its edges at once, and from one of them only
    const at = (gap: number) => {
      const d = surfaceDots(one(layers(0.1, units(0.1, 0.1, { gap }))), 256)
      const near = Math.round(((gap / 2 + 0.004) / 0.1) * d.w)
      return [light(d, near, near), light(d, near, d.h / 2)].map((x) => (x > 200 ? 'tile' : x < 50 ? 'joint' : x))
    }
    expect(at(0.01)).toEqual(['tile', 'tile'])
    expect(at(0.035)).toEqual(['joint', 'tile'])
  })

  it('has nothing but joint where four round ones meet, however far that is from every one of them', () => {
    const d = surfaceDots(one(layers(0.2, units(0.1, 0.1, { gap: 0.035 }))), 256)
    for (const [x, y] of [[0, 0], [d.w / 2, 0], [0, d.h / 2], [d.w / 2, d.h / 2]]) expect(light(d, x, y)).toBeLessThan(1)
  })

  it('has no end to boards that stand side by side right up it, or there would be a line across the wall at the top of every one', () => {
    const d = surfaceDots(one(layers(2.4, units(0.15, 2.4, { gap: 0.01 }))), 256)
    const middle = Math.floor(d.w / 32)
    expect(upTo(d.h).filter((y) => light(d, middle, y) < 250)).toEqual([])
    // sheets are another thing: they are twice as high as they are wide, and they meet
    const sheets = surfaceDots(one(layers(2, units(1, 2, { gap: 0.02 }))), 256)
    expect(light(sheets, Math.floor(sheets.w / 4), 0)).toBeLessThan(5)
  })

  it('has veins that go right across it, and none that comes round upon itself', () => {
    for (const id of ['one', 'two', 'three']) {
      const d = surfaceDots(one(layers(1.2, { l: 'veins', tone: '#000000', size: 0.4, wide: 0.02, alpha: 1 }), '#ffffff', id), 256)
      const free = (n: number) => light(d, n % d.w, Math.floor(n / d.w)) >= 245
      for (const y of upTo(d.h)) expect(upTo(d.w).every((x) => free(y * d.w + x)), `${id}: nothing crosses it ${y} down`).toBe(false)
      // from a place that has no vein on it, every other such place is come to without stepping on one: they shut nothing in
      const been = new Set<number>()
      const next = [upTo(d.w * d.h).find(free)!]
      while (next.length) {
        const n = next.pop()!
        if (been.has(n) || !free(n)) continue
        been.add(n)
        const [x, y] = [n % d.w, Math.floor(n / d.w)]
        for (const [i, j] of [[1, 0], [d.w - 1, 0], [0, 1], [0, d.h - 1]]) next.push(((y + j) % d.h) * d.w + ((x + i) % d.w))
      }
      expect(been.size, id).toBe(upTo(d.w * d.h).filter(free).length)
    }
  })

  it('has veins that are as thin where they bend as where they run straight, and nowhere a smudge', () => {
    for (const i of upTo(12)) {
      const d = surfaceDots(one(layers(1.6, { l: 'veins', tone: '#000000', size: 0.5, wide: 0.014, alpha: 1 }), '#ffffff', `v${i}`), 256)
      // the side of the biggest square there is with nothing but vein in it: four dots where a vein of this size is at its thickest, and five in the crook of a bend
      const side = new Int32Array(d.w * d.h)
      for (const y of upTo(d.h))
        for (const x of upTo(d.w)) {
          const n = y * d.w + x
          if (light(d, x, y) < 178) side[n] = x && y ? 1 + Math.min(side[n - 1], side[n - d.w], side[n - d.w - 1]) : 1
        }
      expect(Math.max(...side), `v${i}`).toBeLessThan(6)
    }
  })

  it('has no two chips of a shape', () => {
    const chip = (id: string) => {
      const d = surfaceDots(one(layers(0.1, { l: 'speckle', tones: ['#000000'], n: 1, size: [0.03, 0.03], alpha: 1 }), '#ffffff', id), 256)
      const widest = Math.max(...upTo(d.h).map((y) => upTo(d.w).reduce((sum, x) => sum + 255 - light(d, x, y), 0)))
      const highest = Math.max(...upTo(d.w).map((x) => upTo(d.h).reduce((sum, y) => sum + 255 - light(d, x, y), 0)))
      return widest / highest
    }
    const shapes = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(chip)
    expect(Math.min(...shapes)).toBeLessThan(0.9)
    expect(Math.max(...shapes)).toBeGreaterThan(1.1)
  })

  it('has what is laid over bricks on the bricks alone, and none of it whiter than white', () => {
    const d = surfaceDots(one(layers(0.4, units(0.2, 0.1, { gap: 0.02, joint: '#204060', vary: 1 }), { l: 'cloud', tone: '#ff0000', size: 0.1, alpha: 1 })), 256)
    // all along the middle of a joint
    for (const x of upTo(d.w)) expect([...d.px.slice(x * 3, x * 3 + 3)]).toEqual([0x20, 0x40, 0x60])
    expect(d.px.every((n) => n >= 0 && n <= 255)).toBe(true)
  })

  it('is seen from further off where it is asked for at less than half of its size, with nothing left out', () => {
    // threads and specks that are finer than a dot of the small one: to pick a dot here and there would find some of them and miss the rest
    const look = layers(1.6, { l: 'veins', tone: '#000000', size: 0.4, wide: 0.004, alpha: 1 }, { l: 'speckle', tones: ['#ff0000', '#ffffff'], n: 3000, size: [0.003, 0.006], alpha: 1 })
    const [near, far] = [surfaceDots(one(look, '#8090a0')), surfaceDots(one(look, '#8090a0'), 128)]
    expect([near.w, near.h, far.w, far.h]).toEqual([512, 512, 128, 128])
    for (const [x, y] of [[0, 0], [17, 90], [64, 64], [127, 127]])
      for (const c of [0, 1, 2]) {
        // it is light that is put together, which goes by the square
        const sum = upTo(16).reduce((n, i) => n + near.px[((y * 4 + (i >> 2)) * 512 + x * 4 + (i % 4)) * 3 + c] ** 2, 0)
        expect(far.px[(y * 128 + x) * 3 + c]).toBeCloseTo(Math.sqrt(sum / 16), 1)
      }
  })

  it('is the same through a small window as it is in the whole of a tile, though no more is drawn than is seen', () => {
    // a tile of 512 dots, and a window as wide as a hundred of those: 60 of them up from its foot. Then one that is wider than the tile, which goes round again
    const kinds: Record<string, Layer[]> = {
      boards: [units(0.8, 0.1, { gap: 0.004, bond: 'random', tones: ['#a08060', '#806040'], vary: 0.1 }), { l: 'grain', tone: '#402010', fine: 0.01, alpha: 0.6 }],
      blocks: [units(0.2, 0.05, { gap: 0.004, bond: 'herringbone', tones: ['#a08060', '#806040'] }), { l: 'cloud', tone: '#ffffff', size: 0.3, alpha: 0.4 }],
      stones: [units(0.4, 0.2, { gap: 0.03, bond: 'random', tones: ['#a0a0a0', '#808080'], edge: 0.5 }), { l: 'speckle', tones: ['#000000', '#ffffff'], n: 900, size: [0.004, 0.03], alpha: 0.7 }],
      cloth: [{ l: 'weave', tone: '#203040', every: 0.02, alpha: 0.5 }, { l: 'grain', tone: '#203040', fine: 0.02, alpha: 0.5, up: true }, { l: 'stripes', tone: '#902020', every: 0.2, wide: 0.03, alpha: 0.8, up: true }],
    }
    for (const [name, list] of Object.entries(kinds)) {
      const s = one(layers(1.6, ...list), '#c0b0a0', name)
      const all = surfaceDots(s)
      expect([all.w, all.h], name).toEqual([512, 512])
      for (const wide of [100, 600]) {
        const part = surfacePart(s, (wide / 512) * 1.6, wide, 60)
        let most = 0
        for (let y = 0; y < 60; y++) for (let x = 0; x < wide; x++) for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs(part.px[(y * wide + x) * 3 + c] - all.px[((452 + y) * 512 + (x % 512)) * 3 + c]))
        expect(most, `${name}, ${wide} wide`).toBeLessThan(0.1)
      }
    }
  })

  it('has a few of what it is made of in a small picture, whatever size that is, and never the coat of colour that is under the rest', () => {
    const across = (x: number, h: number) => sampleWidth(layers(2.4, units(x, h))) / x
    // two bricks and a bit, and three paving slabs
    expect([across(0.225, 0.075), across(0.6, 0.6)].map(Math.round)).toEqual([2, 3])
    const coat: Layer = { l: 'stripes', tone: '#ffffff', every: 1.2, wide: 1.2, alpha: 1, up: true }
    const fine: Layer = { l: 'cloud', tone: '#000000', size: 0.006, alpha: 0.3 }
    expect(sampleWidth(layers(1.2, coat, fine))).toBe(sampleWidth(layers(1.2, fine)))
    expect(sampleWidth(layers(1.2, fine))).toBeLessThan(0.5)
    for (const t of SURFACES) {
      if (t.spec.t !== 'texture') continue
      // from the mesh of a chair to the beams of a ceiling
      expect(sampleWidth(t.spec.look), t.id).toBeGreaterThan(0.05)
      expect(sampleWidth(t.spec.look), t.id).toBeLessThan(5)
    }
    const d = surfaceSample(one(layers(2.4, units(0.225, 0.075, { gap: 0.01 }))), 112, 78)
    expect([d.w, d.h]).toEqual([112, 78])
  })
})
