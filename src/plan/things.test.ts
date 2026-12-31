// What stands about in the rooms, as the plan draws it: which is over which, with how few lines, and what is written on them.
import { beforeAll, describe, expect, it } from 'vitest'
import { v } from '../geom/geom'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from '../model/library'
import type { P2 } from '../model/look3'
import { addAsset, addLevel, addRoom, newProject } from '../model/ops'
import type { Asset } from '../model/types'
import { EDGES, hasLines, lotsOf, outlines, pathsOf } from './outlines'
import { sayings, shortNumber, thingsOn, thinly } from './Things'

type Model = LibThing & { spec: ModelSpec }
const models = () => [...shelfNow().values()].filter((t): t is Model => t.spec.t === 'model')
const thing = (id: string): Model => models().find((t) => t.id === id)!

beforeAll(() => loadShelf())

function room() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, [v(0, 0), v(8, 0), v(8, 6), v(0, 6)], 'living')
  const put = (id: string, x: number, y: number, h = 0, more: Partial<Asset> = {}) => {
    const { name, category, ...rest } = assetFrom(thing(id))
    return addAsset(p, { buildingId: b.id, levelId: l.id, x, y, h, angle: 0 }, name, category, { ...rest, ...more })
  }
  return { p, b, l, put }
}
const names = (list: { a: Asset }[]) => list.map(({ a }) => a.lib)

describe('the things on a storey', () => {
  it('are drawn from the floor up, whatever order they were put in', () => {
    const { p, b, l, put } = room()
    put('vase-flowers', 2, 2, 0.75)
    put('dining-table', 2, 2)
    put('picture-large', 4, 0.1, 1.5)
    put('dining-chair', 2, 1.4)
    put('rug-large', 2, 2)
    expect(names(thingsOn(p, l.id))).toEqual(['rug-large', 'dining-chair', 'dining-table', 'vase-flowers', 'picture-large'])
    // what is on another storey is not on this one, nor is what is no furniture, nor the record of something wired
    const up = addLevel(p, b.id)!
    addAsset(p, { buildingId: b.id, levelId: up.id, x: 1, y: 1, h: 0, angle: 0 }, 'Sofa', 'other', { lib: 'sofa-3' })
    addAsset(p, { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0, angle: 0 }, 'Boiler', 'plant', {})
    addAsset(p, { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0, angle: 0 }, 'Lamp', 'lighting', { lib: 'table-lamp', pointId: 'x' })
    expect(thingsOn(p, l.id)).toHaveLength(5)
    expect(names(thingsOn(p, up.id))).toEqual(['sofa-3'])
  })

  it('have what is under them left to be seen where they are over everybody or lie on the floor', () => {
    const [shelf, rug] = ['kitchen-wall-600', 'rug-large'].map((id) => thing(id).spec)
    expect(thinly({ h: 1.45, ht: shelf.ht })).toBe('over')
    // a long one from the ceiling comes down lower than that, and is still over whatever is under it
    const plant = thing('plant-hanging').spec
    expect(thinly({ h: 1.2, ht: plant.ht }, plant)).toBe('over')
    expect(thinly({ h: 1.2, ht: shelf.ht }, shelf)).toBeUndefined()
    expect(thinly({ h: 0, ht: rug.ht })).toBe('flat')
    expect(thinly({ h: 0, ht: 0.75 })).toBeUndefined()
    // a thin thing that is stood on a table is no rug
    expect(thinly({ h: 0.75, ht: 0.03 })).toBeUndefined()
  })
})

describe('the lines of a thing', () => {
  const box = (x: number, y: number, w = 1): P2[] => [[x, y], [x + w, y], [x + w, y + w], [x, y + w]]

  it('come in as few lots as there are things over one another', () => {
    const [far, near] = [box(0, 0), box(5, 0)]
    // two that are nowhere near each other are drawn at once, and one that is over both of them after
    expect(lotsOf([far, near])).toEqual([[far, near]])
    const over = box(0.5, 0, 5)
    expect(lotsOf([far, near, over])).toEqual([[far, near], [over]])
    // edge to edge is not over
    expect(lotsOf([box(0, 0), box(1, 0)])).toHaveLength(1)
    // what comes last is over what it is over, and has nothing to do with the rest
    expect(lotsOf([far, over, box(20, 0)])).toEqual([[far, box(20, 0)], [over]])
    expect(lotsOf([])).toEqual([])
  })

  it('has every ring of it once, and each lot free of itself', () => {
    let [lots, all] = [0, 0]
    for (const t of models().filter((_, i) => i % 25 === 0)) {
      const rings = outlines(t.spec, 'above')
      const by = lotsOf(rings)
      expect(by.flat()).toHaveLength(rings.length)
      expect(new Set(by.flat()).size).toBe(rings.length)
      // none is drawn before one that was behind it and that it is over
      for (const [i, r] of rings.entries())
        for (const q of rings.slice(0, i)) {
          const [a, b] = [r, q].map((x) => [Math.min(...x.map((c) => c[0])), Math.max(...x.map((c) => c[0])), Math.min(...x.map((c) => c[1])), Math.max(...x.map((c) => c[1]))])
          if (b[0] < a[1] && b[1] > a[0] && b[2] < a[3] && b[3] > a[2]) expect(by.findIndex((l) => l.includes(q))).toBeLessThan(by.findIndex((l) => l.includes(r)))
        }
      lots += by.length
      all += rings.length
    }
    expect(lots).toBeLessThan(all * 0.7)
  })

  it('are worked out once, and up is up on a wall', () => {
    const { spec } = thing('sofa-3')
    const again = pathsOf(spec, 'above')
    expect(hasLines(spec, 'above')).toBe(true)
    expect(pathsOf(spec, 'above')).toBe(again)
    const ys = pathsOf(spec, 'front').join('').match(/-?[\d.]+(?=[LZ])/g)!.map(Number)
    expect(Math.max(...ys)).toBeLessThanOrEqual(0.0001)
    expect(Math.min(...ys)).toBeCloseTo(-spec.ht, 1)
    // of a rug there is the edge and the border, whatever is woven in it
    expect(pathsOf(thing('rug-large').spec, 'above', 'edges').join('').split('M').length - 1).toBeLessThanOrEqual(EDGES)
  })
})

describe('what is written on them', () => {
  it('is the number, and the name where that goes in as well', () => {
    const { p, l, put } = room()
    const sofa = put('sofa-3', 2, 2)
    sofa.tag = 'B01-SOF-003'
    expect(shortNumber(sofa)).toBe('SOF-003')
    const list = thingsOn(p, l.id)
    expect(sayings(list, 20)).toEqual([])
    expect(sayings(list, 200)).toEqual([{ id: sofa.id, number: 'SOF-003', name: sofa.name, x: 2, y: 2 }])
    // one that its name is too long for has the number by itself
    sofa.name = 'The long green one that came from the other house in the summer'
    expect(sayings(list, 40)).toEqual([{ id: sofa.id, number: 'SOF-003', name: undefined, x: 2, y: 2 }])
  })

  it('is never over anything that is stood on it, nor over another number', () => {
    const { p, l, put } = room()
    const table = put('dining-table', 3, 3)
    const vase = put('vase-flowers', 3, 3, 0.75)
    const said = sayings(thingsOn(p, l.id), 300)
    const [on, under] = [vase, table].map((a) => said.find((x) => x.id === a.id)!)
    expect(on).toMatchObject({ x: 3, y: 3 })
    expect(under).toBeDefined()
    const [w, d] = [vase.w / 2, vase.d / 2]
    expect(Math.abs(under.x - 3) > w || Math.abs(under.y - 3) > d).toBe(true)
    // and nothing is said of what is over everybody's heads
    const high = put('kitchen-wall-600', 6, 1, 1.45)
    expect(sayings(thingsOn(p, l.id), 300).some((x) => x.id === high.id)).toBe(false)
  })
})
