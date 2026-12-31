import { beforeAll, describe, expect, it } from 'vitest'
import { loadShelf, shelfNow, type LibThing, type ModelSpec, type PartSpec } from './library'
import { bake, measure } from './look3'
import { agreed, boxesIn, builtSo, comesTo, drawnSo, freeLetters, inColour, isRound, laidIn, likeIt, ofPiece, partBoxes, pieceOf, relaid, sized, tonesIn, type Making } from './makeown'
import { readThing } from './readthing'
import { STYLES, asStyle } from './openstyles'
import type { TextureSpec } from './surfaces'

type Model = LibThing & { spec: ModelSpec }
let all: LibThing[]
const by = (id: string) => {
  const t = shelfNow().get(id)
  if (!t) throw new Error(`there is no ${id}`)
  return t
}
beforeAll(async () => {
  await loadShelf()
  all = [...shelfNow().values()]
}, 60_000)
const models = () => all.filter((t): t is Model => t.spec.t === 'model')
const made = (m: Making) => {
  const { thing, wrong } = comesTo(m)
  expect(wrong).toEqual([])
  return thing!
}

describe('another like one of them', () => {
  it('is a new one of their own, of the same look, and every one of the app’s own can be had so', () => {
    for (const t of all) {
      const m = likeIt(t)
      const x = made(m)
      expect(x.id).toMatch(/^[0-9a-f-]{36}$/)
      expect(x).toMatchObject({ v: 1, made: 'you', kind: t.kind, group: t.group, spec: t.spec })
      expect(x.name).toMatch(/ \(\d+\)$/)
    }
  })

  it('is the same one, a version later, where it is that one that is to be changed', () => {
    const t = { ...by('desk-1200'), id: 'theirs', v: 4, made: 'ai' as const }
    expect(made({ ...likeIt(t, true), name: 'Another name' })).toMatchObject({ id: 'theirs', v: 5, made: 'ai', name: 'Another name' })
  })

  it('takes nothing from the one that it is made from when it is changed', () => {
    const t = by('desk-1200')
    const before = JSON.stringify(t)
    const m = likeIt(t)
    made({ ...m, size: { w: 1.6, d: 0.7, ht: 0.8 }, tones: { [tonesIn(t.spec as ModelSpec)[0] ?? '']: '#112233' } })
    expect(JSON.stringify(t)).toBe(before)
  })

  it('says what is wrong with letters that something else goes by', () => {
    expect(freeLetters('OCH')).toBe(true)
    for (const no of ['APP', '', 'ab', 'LONGER', 'O1']) expect(freeLetters(no)).toBe(false)
  })
})

describe('in another size', () => {
  it('is as big as it was asked to be, whatever it is, and can be kept', () => {
    const out: string[] = []
    const all = models()
    const ways = [[1.5, 1.2, 1.1], [0.7, 0.8, 0.75], [1, 1, 1.6], [2, 1, 1], [0.6, 0.6, 0.6]]
    all.forEach((t, i) => {
      const { w, d, ht } = t.spec
      const [a, b, c] = ways[i % ways.length]
      const to = { w: w * a, d: isRound(t.spec) ? d * a : d * b, ht: ht * c }
      const { thing, wrong } = comesTo({ ...likeIt(t), size: to })
      expect([t.id, ...wrong]).toEqual([t.id])
      const got = thing!.spec as ModelSpec
      // to within a hair, or a fiftieth of it for what leans
      const near = (is: number, want: number) => Math.abs(is - want) < Math.max(0.005, want * 0.02)
      if (!near(got.w, to.w) || !near(got.d, to.d) || !near(got.ht, to.ht)) out.push(`${t.id} ${[to.w, to.d, to.ht].map((q) => q.toFixed(3))} came to ${[got.w, got.d, got.ht]}`)
    })
    // a drum on its side is as long as it is asked to be, and as round as it was
    expect(out.length / all.length, out.slice(0, 40).join('\n')).toBeLessThan(0.03)
  }, 60_000)

  it('has legs as thick as they were, at its corners', () => {
    const table: ModelSpec = {
      t: 'model', w: 1.2, d: 0.8, ht: 0.75, stands: 'floor', code: 'TBL',
      parts: [
        { s: 'box', size: [1.2, 0.04, 0.8], at: [0, 0.73, 0], tone: '#8a5a3c' },
        { s: 'box', size: [0.06, 0.71, 0.06], at: [-0.55, 0.355, -0.35], tone: '#8a5a3c', again: [{ n: 2, by: [1.1, 0, 0] }, { n: 2, by: [0, 0, 0.7] }] },
      ],
    }
    const t = sized(table, { w: 2.4, d: 1, ht: 0.9 })
    const [top, leg] = t.parts as Extract<ModelSpec['parts'][number], { s: 'box' }>[]
    expect(top.size.map((n) => +n.toFixed(4))).toEqual([2.4, 0.04, 1])
    expect(leg.size.map((n) => +n.toFixed(4))).toEqual([0.06, 0.86, 0.06])
    expect(leg.at.map((n) => +n.toFixed(4))).toEqual([-1.15, 0.43, -0.45])
    expect(leg.again).toEqual([{ n: 2, by: [expect.closeTo(2.3, 5), 0, 0] }, { n: 2, by: [0, 0, expect.closeTo(0.9, 5)] }])
    // and what touched before touches still: the legs reach the top
    expect(leg.at[1] + leg.size[1] / 2).toBeCloseTo(top.at[1] - top.size[1] / 2, 5)
  })

  it('stays round where it is round, however wide it is said to be', () => {
    const round = models().filter((t) => isRound(t.spec))
    expect(round.length).toBeGreaterThan(20)
    for (const t of round.slice(0, 40)) {
      const m = measure(bake(sized(t.spec, { w: t.spec.w * 1.4, d: t.spec.d * 0.5, ht: t.spec.ht })))
      expect(m.w / m.d).toBeCloseTo(t.spec.w / t.spec.d, 1)
    }
  })

  it('is as it was when it is put back', () => {
    const t = by('desk-1600') as Model
    expect(sized(t.spec, { w: t.spec.w, d: t.spec.d, ht: t.spec.ht })).toBe(t.spec)
  })
})

describe('in other colours', () => {
  it('has each of its own changed for another wherever there is any of it, and its glass left alone', () => {
    const t = models().find((x) => tonesIn(x.spec).length > 2 && x.spec.parts.some((q) => q.tone === '#b9cdd6'))!
    const [first] = tonesIn(t.spec)
    const x = made({ ...likeIt(t), tones: { [first]: '#123456' } })
    const tones = (x.spec as ModelSpec).parts.map((q) => q.tone)
    expect(tones).not.toContain(first)
    expect(tones.filter((c) => c === '#123456')).toHaveLength(t.spec.parts.filter((q) => q.tone === first).length)
    expect(tonesIn(t.spec)).not.toContain('#b9cdd6')
  })
})

const finishes = () => all.filter((t): t is LibThing & { spec: TextureSpec } => t.spec.t === 'texture')
const reads = (spec: TextureSpec | PartSpec, of: LibThing) => {
  const { thing, wrong } = readThing({ id: 'x', v: 1, kind: of.kind, name: of.name, group: of.group, spec })
  expect([of.id, ...wrong]).toEqual([of.id])
  return thing!.spec
}

describe('a finish', () => {
  it('can be had in any other colour, all of them together', () => {
    for (const t of finishes()) for (const to of ['#000000', '#ffffff', '#7a4a32']) expect(reads(inColour(t.spec, to), t)).toMatchObject({ base: to })
    // the differences between the bricks are still there
    const brick = finishes().find((t) => laidIn(t.spec.look) && 'tones' in laidIn(t.spec.look)! && (laidIn(t.spec.look) as { tones: string[] }).tones.length > 2)!
    const now = laidIn(inColour(brick.spec, '#808080').look) as { tones: string[] }
    expect(new Set(now.tones).size).toBeGreaterThan(1)
  })

  it('can have what it is laid in made another size, and a joint of another width, and still be one', () => {
    const laid = finishes().filter((t) => laidIn(t.spec.look))
    expect(laid.length).toBeGreaterThan(40)
    for (const t of laid) {
      const x = laidIn(t.spec.look)!
      const { w, h } = pieceOf(x)
      for (const to of [{ w: w * 2 }, { w: w * 0.6 }, { joint: 0.02 }, { joint: 0 }, ...(h ? [{ h: h * 1.7 }] : [])]) {
        const spec = reads(relaid(t.spec, ofPiece(x, to)), t) as TextureSpec
        const now = pieceOf(laidIn(spec.look)!)
        // as near to it as there can be any of
        if ('w' in to && !('kind' in x && x.kind === 'zigzag') && to.w! < 1.4) expect([t.id, now.w]).toEqual([t.id, expect.closeTo(to.w!, 3)])
        if ('joint' in to && to.joint! < Math.min(w, h ?? w)) expect(now.joint).toBeCloseTo(to.joint!, 3)
      }
    }
  })

  it('keeps bricks the size that they are when the joint between them is made wider', () => {
    const brick: TextureSpec = { t: 'texture', use: ['outside'], base: '#aa5544', look: { kind: 'units', w: 0.225, h: 0.075, joint: 0.01, joints: '#cccccc', tones: ['#aa5544'], bond: 'stretcher' } }
    expect(pieceOf(laidIn(brick.look)!)).toEqual({ w: expect.closeTo(0.215, 6), h: expect.closeTo(0.065, 6), joint: 0.01 })
    const now = relaid(brick, ofPiece(laidIn(brick.look)!, { joint: 0.015 }))
    expect(now.look).toMatchObject({ w: expect.closeTo(0.23, 6), h: expect.closeTo(0.08, 6), joint: 0.015 })
  })

  it('is as it is laid from a way off too, once the colours in it are others', () => {
    const t = finishes().find((x) => laidIn(x.spec.look))!
    expect(relaid(t.spec, { tones: ['#101010', '#303030'] }).base).toBe('#202020')
  })

  it('has something to fill in for all but one of a photo, and whatever is put there can be kept', () => {
    for (const t of finishes()) {
      for (const { at, boxes } of boxesIn(t.spec.look))
        for (const b of boxes) {
          const some = b.as === 'colour' ? ['#445566'] : b.as === 'colours' ? [['#445566', '#667788']] : b.as === 'yes' ? [true, undefined] : b.as === 'part' ? [0, 1] : b.as === 'pick' ? b.of.map((o) => o.value) : [b.least, b.most, ...(b.may ? [undefined] : [])]
          for (const v of some) reads(drawnSo(t.spec, at, b.k, v), t)
        }
    }
    expect(boxesIn({ kind: 'picture', pic: 'x', w: 1, h: 1 })).toEqual([])
  })

  it('has a biggest grain no smaller than its smallest, and no more of them than there is room for', () => {
    const now = agreed({ kind: 'grains', colours: ['#000000'], many: 20000, min: 0.1, max: 0.05 }) as { max: number; many: number }
    expect(now.max).toBe(0.1)
    expect(now.many).toBeLessThanOrEqual(4900)
    expect(now.many).toBeGreaterThan(4800)
  })
})

describe('a piece of a building', () => {
  const opening = (of: 'door' | 'window', style: string): LibThing => ({ id: 'x', v: 1, kind: 'part', name: 'One', group: 'Doors', spec: { t: 'part', of, ...asStyle(style as never) } as PartSpec })
  it('can be filled in otherwise from one end to the other, and still be put up', () => {
    const some: LibThing[] = [
      ...STYLES.map((s) => opening(s.of, s.id)),
      { id: 'x', v: 1, kind: 'part', name: 'One', group: 'Walls', spec: { t: 'part', of: 'wall', glass: true, dwarf: 0.6 } },
      { id: 'x', v: 1, kind: 'part', name: 'One', group: 'Conservatories', spec: { t: 'part', of: 'conservatory', style: 'edwardian', width: 4, depth: 3, dwarf: 0.6, top: 2.1, doors: 'french', roof: 'glass' } },
    ]
    for (const t of some) {
      const spec = t.spec as PartSpec
      const boxes = partBoxes(spec)
      expect(boxes.length).toBeGreaterThan(3)
      for (const b of boxes) {
        const list = b.as === 'colour' ? ['#445566', undefined] : b.as === 'yes' ? [true, undefined] : b.as === 'pick' ? b.of.map((o) => o.value) : b.as === 'm' || b.as === 'whole' ? [b.least, b.most, ...(b.may ? [undefined] : [])] : []
        expect(list.length).toBeGreaterThan(0)
        for (const v of list) reads(builtSo(spec, b.k, v), t)
      }
    }
  })
  it('is as big as those of its style are when it is given another, and keeps its colour', () => {
    const red = builtSo({ t: 'part', of: 'door', ...asStyle('panel'), colour: '#8c2f2b' } as PartSpec, 'style', 'upover')
    expect(red).toMatchObject({ of: 'door', style: 'upover', width: 2.134, colour: '#8c2f2b' })
  })
  it('has nothing to fill in where it is made of rooms: those are altered once they are up', () => {
    expect(partBoxes({ t: 'part', of: 'piece', against: 'open', rooms: [] })).toEqual([])
  })
})
