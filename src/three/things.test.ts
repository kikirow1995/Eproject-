import { describe, expect, it } from 'vitest'
import { POINT_KINDS } from '../model/catalog'
import type { AssetCategory } from '../model/types'
import { assetLooks, assetThing, boardThing, hasShape, thingOf, type Piece } from './things'

/** How far the pieces of something reach each way. */
function reach(pieces: Piece[]) {
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]
  for (const { form } of pieces) form.at.forEach((q, i) => ((lo[i % 3] = Math.min(lo[i % 3], q)), (hi[i % 3] = Math.max(hi[i % 3], q))))
  return { lo, hi }
}
const rockers = (kind: string) => thingOf(kind).pieces.filter((x) => x.is === 'rocker')

describe('every kind of item', () => {
  it('has a shape of its own in 3D, or is said to be like one that has', () => {
    expect(POINT_KINDS.filter((k) => !hasShape(k.id)).map((k) => k.id)).toEqual([])
  })
  for (const k of POINT_KINDS)
    it(`${k.id} is on its wall, under its ceiling or on its floor, and not in it`, () => {
      const t = thingOf(k.id, k.h)
      const { lo, hi } = reach([...t.pieces, ...(t.turns?.pieces ?? [])])
      if (k.tall || k.mount === 'floor') expect(lo[1]).toBeGreaterThan(-0.02)
      else if (k.mount === 'ceiling') expect(hi[1]).toBeLessThan(0.02)
      else expect(lo[2]).toBeGreaterThan(-0.02)
      // no taller than it is said to be, but for a cap
      if (k.tall) expect(hi[1]).toBeLessThan(k.tall + 0.25)
      // the way it goes when it is pressed is the same rocker, tipped: it is written over the other
      for (const x of t.pieces) if (x.is === 'rocker') expect(x.on!.at.length).toBe(x.form.at.length)
    })
  it('shines, if it is a light', () => {
    // a ceiling fan goes with the lights, and one kind of it has none
    const dark = POINT_KINDS.filter((k) => k.group === 'Lighting' && !k.control && !thingOf(k.id).pieces.some((x) => x.is === 'lamp'))
    expect(dark.map((k) => k.id)).toEqual(['ceiling-fan'])
  })
  it('is still there with the colour of its circuit left out', () => {
    // but for a heating mat, which is under the floor when the job is done
    const gone = POINT_KINDS.filter((k) => thingOf(k.id).pieces.every((x) => x.is === 'mark'))
    expect(gone.map((k) => k.id)).toEqual(['ufh'])
  })
})

describe('one nobody has drawn yet', () => {
  it('still gets something plain', () => {
    expect(hasShape('no-such-thing')).toBe(false)
    expect(thingOf('no-such-thing').pieces.length).toBeGreaterThan(0)
  })
})

describe('a light switch', () => {
  it('has a rocker for each gang, from left to right', () => {
    for (const [kind, n] of [['switch1', 1], ['switch2', 2], ['switch3', 3], ['switch4', 4]] as const) {
      const list = rockers(kind)
      expect(list.map((x) => x.way ?? 0)).toEqual(Array.from({ length: n }, (_, i) => i))
      const mids = list.map((x) => reach([x])).map(({ lo, hi }) => (lo[0] + hi[0]) / 2)
      // two gangs up and two down is as good as four in a row
      if (n < 4) expect([...mids].sort((a, b) => a - b)).toEqual(mids)
      expect(new Set(list.map((x) => JSON.stringify(reach([x])))).size).toBe(n)
    }
  })
})

describe('a board', () => {
  const ways = (...on: number[]) => Array.from({ length: 10 }, (_, i) => on.includes(i))
  const marked = (t: { pieces: Piece[] }) => t.pieces.filter((x) => x.is === 'mark').map((x) => x.way)
  it('has a breaker with a dab of colour on each way that has a circuit, on one phase or three', () => {
    expect(marked(boardThing({ kind: 'consumer-unit', ways: 10, phases: 1 }, ways(0, 1, 4)))).toEqual([0, 1, 4])
    expect(marked(boardThing({ kind: 'distribution-board', ways: 10, phases: 3 }, ways(2)))).toEqual([2])
    expect(marked(boardThing({ kind: 'consumer-unit', ways: 10, phases: 1 }, ways()))).toEqual([])
  })
  it('grows with the number of its ways', () => {
    const wide = (n: number) => boardThing({ kind: 'consumer-unit', ways: n, phases: 1 }, []).size![0]
    expect(wide(18)).toBeGreaterThan(wide(6))
  })
  it('is only a case, for one without ways', () => {
    for (const kind of ['meter', 'isolator', 'switch-fuse'] as const) expect(marked(boardThing({ kind, ways: 0, phases: 1 }, []))).toEqual([])
  })
})

describe('something on the asset register', () => {
  const asset = (name: string, category: AssetCategory = 'other', kind?: string) => ({ name, category, kind, w: 0.6, d: 0.6, ht: 0.85 })
  /** Those that go by their kind alone. */
  const KIND: Record<string, string> = { 'Fire extinguisher': 'fire-extinguisher', 'Fire blanket': 'fire-blanket' }
  it('is drawn as what it is called, or by the type it was given', () => {
    expect(assetLooks(asset('Washing machine'))).toBe('washer')
    expect(assetLooks(asset('Gas combi boiler', 'hvac'))).toBe('boiler')
    expect(assetLooks(asset('Fire alarm panel', 'fire'))).toBe('fire')
    expect(assetLooks(asset('Bay 4', 'ev', 'ev-post'))).toBe('ev')
    expect(['fire-extinguisher', 'fire-blanket'].map((kind) => assetLooks(asset('By the door', 'fire', kind)))).toEqual(['extinguisher', 'blanket'])
    expect(assetLooks(asset('Something else'))).toBe('plain')
  })
  it('goes by whole words, and by the type before the name', () => {
    const looks = (names: string[]) => Object.fromEntries(names.map((n) => [n, assetLooks(asset(n))]))
    expect(looks(['Dishwasher', 'Glasswasher', 'Washer-dryer', 'Tumble dryer 2', 'Fridge freezer', 'Range cooker', 'Combi boiler', 'Combi drill', 'Pillar drill', 'Hot water tank', 'Comms cabinet', 'Rack 2', 'Extractor fan', 'Car charger'])).toEqual({
      Dishwasher: 'dishwasher', Glasswasher: 'dishwasher', 'Washer-dryer': 'washer', 'Tumble dryer 2': 'washer', 'Fridge freezer': 'fridge', 'Range cooker': 'cooker', 'Combi boiler': 'boiler', 'Combi drill': 'drill', 'Pillar drill': 'drill', 'Hot water tank': 'cylinder', 'Comms cabinet': 'cabinet', 'Rack 2': 'cabinet', 'Extractor fan': 'air', 'Car charger': 'ev',
    })
    // each has a word in it that says something else, or part of one
    for (const n of ['Orange chair', 'Filing cabinet', 'Fish tank', 'Hand dryer', 'Tracking unit', 'Shoe rack', 'Battery charger', 'Hobby table', 'Microwave oven', 'Trouser press', 'Seesaw', 'Fantastic lamp', 'Pressure washer']) expect(assetLooks(asset(n)), n).toBe('plain')
    expect(assetLooks(asset('Kitchen', 'fire', 'alarm'))).toBe('alarm')
    expect(assetLooks(asset('Tank room', 'fire', 'fire-panel'))).toBe('fire')
  })
  it('is no bigger than it was drawn on the plan, whatever it is', () => {
    for (const name of ['Washing machine', 'Dishwasher', 'Fridge', 'Oven', 'Boiler', 'EV charger', 'Compressor', 'Heat pump', 'Hot water cylinder', 'Inverter', 'Server rack', 'Generator', 'Extract fan', 'Pillar drill', 'Fire alarm panel', 'Fire extinguisher', 'Fire blanket', 'Box'])
      for (const [w, d, ht] of [[0.6, 0.6, 0.85], [1.4, 0.4, 1.9]]) {
        const { lo, hi } = reach(assetThing({ ...asset(name, 'other', KIND[name]), w, d, ht }).pieces)
        expect(lo[1]).toBeGreaterThan(-0.02)
        expect(hi[1]).toBeLessThan(ht + 0.3)
        expect(hi[0] - lo[0]).toBeLessThan(w + 0.12)
        expect(hi[2] - lo[2]).toBeLessThan(d + 0.16)
      }
  })
})
