import { describe, expect, it } from 'vitest'
import { addLevel, addRoom, newProject } from '../model/ops'
import type { Building, Level, RoofKind, Vec2 } from '../model/types'
import { atticLines, headTags, headUnder, underTiles } from './attic'
import { dist, polyArea, v } from './geom'
import { cutOut, inRegions, levelFootprint, overlap, regionArea } from './regions'
import { ROOF_THICK, defaultRoof, endShown, roofForm, setPartRoof, slopeShown, type RoofForm } from './roof'
import { planeOf } from './roofwindows'

type Box = [number, number, number, number]
const poly = ([x0, y0, x1, y1]: Box): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]

/** A building of so many rooms on the ground, and on the floor over it if there is one. */
function built(kind: RoofKind, ground: Box[], first: Box[] = []): Building {
  const p = newProject('Test')
  const b = p.buildings[0]
  for (const r of ground) addRoom(p, b.id, b.levels[0].id, poly(r), 'living')
  if (first.length) {
    const up = addLevel(p, b.id, 'First')!
    for (const r of first) addRoom(p, b.id, up.id, poly(r), 'bedroom')
  }
  b.roof = defaultRoof(kind)
  return b
}

/** The roof again, after something about it has been changed: what is worked out is kept for as long as the building is the same one. */
const deriveAgain = (b: Building) => roofForm({ ...b })!

/** Every slope there is to see over a place, inside the walls it stands on, and how high each is there. */
const seen = (f: RoofForm, shown: ReturnType<typeof slopeShown>[], q: Vec2) =>
  f.faces.flatMap((x, i) => {
    const { x0, y0, x1, y1 } = x.within
    return x.kind === 'slope' && q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1 && inRegions(q, shown[i]) ? [planeOf(x)!.at(q)] : []
  })

const SHAPES: Record<string, Box[]> = {
  L: [[0, 0, 10, 6], [6, 6, 10, 10]],
  T: [[0, 0, 10, 6], [3, 6, 7, 10]],
  'T with a wide leg': [[0, 0, 12, 5], [2, 5, 9, 8]],
  'one long roof with a step out at each side': [[0, 0, 8, 6], [0.5, 6, 7.5, 12]],
  U: [[0, 0, 12, 5], [0, 5, 4, 10], [8, 5, 12, 10]],
  cross: [[0, 3, 11, 8], [4, 0, 7, 3], [3, 8, 8, 12]],
  'one room on the end': [[0, 0, 8, 6], [8, 1, 12, 5]],
  'one room on the end, to one side': [[0, 0, 8, 6], [8, 0, 12, 4]],
  'a step in the front': [[0, 0, 7, 7], [7, 0, 12, 5.5]],
  'a wider room on the end': [[0, 1, 9, 6], [9, 0, 12.5, 7]],
  'a courtyard': [[0, 0, 12, 4], [0, 8, 12, 12], [0, 4, 4, 8], [8, 4, 12, 8]],
  'a small light well': [[0, 0, 12, 3.4], [0, 3.4, 5, 9], [7, 3.4, 12, 9], [5, 5.6, 7, 9]],
  H: [[0, 0, 4, 11], [4, 4, 9, 8], [9, 1, 12.5, 11]],
  'rooms in steps': [[0, 0, 6, 6], [6, 1, 9.5, 5], [9.5, 1.5, 12, 4]],
}

describe('roofs that run into each other', () => {
  for (const kind of ['gable', 'hip', 'mono'] as const)
    for (const [name, rooms] of Object.entries(SHAPES))
      it(`${kind}, ${name}: only the one on top is there, everywhere`, () => {
        const b = built(kind, rooms)
        const l = b.levels[0]
        const f = roofForm(b)!
        const shown = f.faces.map((x, i) => (x.kind === 'slope' ? slopeShown(f, i) : []))
        const attic = { ...l, attic: { over: l.id }, elevation: f.base, height: 20 } as unknown as Level
        let places = 0
        const wrong: string[] = []
        for (let x = 0.137; x < 13; x += 0.47)
          for (let y = 0.119; y < 13; y += 0.43) {
            const q = v(x, y)
            if (!inRegions(q, levelFootprint(l))) continue
            places++
            const hs = seen(f, shown, q)
            const head = headUnder(f, attic, q) + f.base
            // nothing hangs in the space under the roof, there is no hole in it, and it is where the headroom says it is
            if (hs.some((h) => h < head - 0.03) || !hs.length || Math.max(...hs) > head + 0.001) wrong.push(`${x.toFixed(2)},${y.toFixed(2)}: ${hs.map((h) => h.toFixed(2))} under ${head.toFixed(2)}`)
          }
        expect(places).toBeGreaterThan(200)
        expect(wrong).toEqual([])
      })

  for (const kind of ['gable', 'hip', 'mono'] as const)
    it(`${kind}: no overhang comes down through the ceiling of the room next door, whatever roof that has`, () => {
      const wrong: string[] = []
      for (const [name, rooms] of Object.entries(SHAPES))
        for (const next of [undefined, 'flat', 'mono'] as const) {
          const b = built(kind, rooms)
          if (next) for (const x of roofForm(b)!.parts.slice(1)) setPartRoof(b, x, { ...defaultRoof(next), overhang: 0.3 })
          const l = b.levels[0]
          const f = deriveAgain(b)
          const shown = f.faces.map((x, i) => (x.kind === 'slope' ? slopeShown(f, i) : []))
          for (const { rect: r } of f.parts)
            for (let s = 0.1; s < 13; s += 0.3)
              for (const q of [v(r.x0 - 0.25, r.y0 + s), v(r.x1 + 0.25, r.y0 + s), v(r.x0 + s, r.y0 - 0.25), v(r.x0 + s, r.y1 + 0.25)]) {
                if (q.x > r.x1 + 0.3 || q.y > r.y1 + 0.3 || !inRegions(q, levelFootprint(l))) continue
                const low = f.faces.flatMap((g, i) => (g.kind === 'slope' && inRegions(q, shown[i]) ? [planeOf(g)!.at(q)] : [])).filter((h) => h < f.base - 0.02)
                if (low.length) wrong.push(`${name}, ${next ?? 'as it comes'}, at ${q.x.toFixed(2)},${q.y.toFixed(2)}: down to ${low.map((h) => h.toFixed(2))}, below ${f.base}`)
              }
        }
      expect(wrong).toEqual([])
    })

  it('the way is open from one to the next where one runs into the end of the other', () => {
    const b = built('gable', SHAPES['one room on the end'])
    const f = roofForm(b)!
    // the brickwork under the end of the bigger one: all of it but what is under the smaller
    const ends = f.faces.flatMap((x, i) => (x.kind === 'wall' ? [{ x, whole: Math.abs(polyArea(x.pts.map((q) => v(q.x === x.pts[0].x && x.pts[0].x === x.pts[1].x ? q.y : q.x, q.h)))), left: regionArea(endShown(f, i)) }] : []))
    const main = ends.filter((e) => e.x.part === 0)
    const t = Math.tan((35 * Math.PI) / 180)
    const shut = main.filter((e) => e.left > e.whole - 0.01)
    const open = main.filter((e) => e.left < e.whole - 0.01)
    expect([shut.length, open.length]).toEqual([1, 1])
    expect(open[0].whole - open[0].left).toBeCloseTo(((4.3 / 2) ** 2) * t, 0)
    // and the smaller has nothing across its own end there, but still has one at the far end
    const side = ends.filter((e) => e.x.part === 1).map((e) => Math.round((e.left / e.whole) * 100))
    expect(side.sort((p, q) => p - q)).toEqual([0, 100])
  })

  it('the floor of the attic stops at the tiles of the lower one, under the overhang of the higher as anywhere else', () => {
    const b = built('gable', SHAPES['one room on the end'])
    const l = b.levels[0]
    const f = roofForm(b)!
    const attic = { ...l, id: 'attic', attic: { over: l.id }, elevation: f.base + 0.2, height: 3 } as unknown as Level
    const none = underTiles(b, attic)
    // the smaller room is 1 to 5: its eaves run along 5, and the bigger roof hangs over it as far as 8.4
    for (const x of [8.2, 8.35, 8.6, 10]) {
      expect(inRegions(v(x, 4.95), none)).toBe(true)
      expect(inRegions(v(x, 4.5), none)).toBe(false)
    }
  })

  it('one wide enough to stand up over the ridge it runs into is closed at the back, above that ridge', () => {
    const b = built('gable', SHAPES['T with a wide leg'])
    const f = roofForm(b)!
    const back = f.faces.flatMap((x, i) => (x.kind === 'wall' && x.part === 1 ? [{ x, left: endShown(f, i) }] : []))
    const inner = back.find((e) => e.x.pts[0].y < 5)!
    // only the piece that shows
    const ridge = Math.max(...f.faces.filter((x) => x.part === 0 && x.kind === 'slope').flatMap((x) => x.pts.map((q) => q.h)))
    expect(inner.left).toHaveLength(1)
    for (const q of inner.left[0][0]) expect(q.y).toBeGreaterThan(ridge - 0.02)
    expect(regionArea(inner.left)).toBeGreaterThan(0.05)
  })

  it('every side of a courtyard has a roof of its own, with its ridge down the middle', () => {
    for (const [kind, name] of [['hip', 'a courtyard'], ['gable', 'a courtyard'], ['gable', 'a small light well']] as const) {
      const b = built(kind, SHAPES[name])
      const l = b.levels[0]
      const f = roofForm(b)!
      const attic = { ...l, attic: { over: l.id }, elevation: f.base, height: 20 } as unknown as Level
      // from one side to the other, through the yard: the same from either end
      const half = name === 'a courtyard' ? 2 : 2.5
      const high = (x: number) => headUnder(f, attic, v(x, name === 'a courtyard' ? 6 : 4.5))
      expect(high(half)).toBeCloseTo((half + 0.12) * Math.tan((35 * Math.PI) / 180), 1)
      for (const x of [0.4, 1, half, half + 0.7, half + 1.4]) expect(high(12 - x)).toBeCloseTo(high(x), 2)
    }
  })

  it('the attic on plan has a line along each ridge, hip and valley, and none where the roof goes on past in the same plane', () => {
    const lines = (name: string) => {
      const b = built('hip', SHAPES[name])
      const l = b.levels[0]
      const f = roofForm(b)!
      return atticLines(b, { ...l, attic: { over: l.id }, elevation: f.base, height: 3 } as unknown as Level, 0.7).ridges.filter(([a, c]) => dist(a, c) > 0.1)
    }
    // four ridges, and at each corner a hip on the outside and a valley on the inside
    const yard = lines('a courtyard')
    expect(yard).toHaveLength(12)
    for (const [a, c] of yard) expect(Math.abs(a.x - c.x) < 0.05 || Math.abs(a.y - c.y) < 0.05 || Math.abs(Math.abs(a.x - c.x) - Math.abs(a.y - c.y)) < 0.05).toBe(true)
    expect(yard.filter(([a, c]) => Math.abs(a.x - c.x) < 0.05 || Math.abs(a.y - c.y) < 0.05)).toHaveLength(4)
  })

  it('the attic on plan shows the valleys, and no line where one roof is under another', () => {
    const b = built('gable', SHAPES.T)
    const l = b.levels[0]
    const f = roofForm(b)!
    const attic = { ...l, attic: { over: l.id }, elevation: f.base, height: 3 } as unknown as Level
    const lines = atticLines(b, attic, 0.7)
    // two valleys, from where the walls meet to where the ridge of the leg runs out
    const valleys = lines.ridges.filter(([a, c]) => Math.abs(a.x - c.x) > 0.5 && Math.abs(a.y - c.y) > 0.5)
    expect(valleys).toHaveLength(2)
    for (const [a, c] of valleys) expect(dist(a, c)).toBeGreaterThan(2.5)
    // the 0.7 m line of the main roof stops at the leg, on either side of the way through
    const t = Math.tan((35 * Math.PI) / 180)
    const along = lines.head.filter(([a, c]) => Math.abs(a.y - c.y) < 0.02 && a.y > 4)
    expect(along).toHaveLength(2)
    for (const [a, c] of along) {
      expect(a.y).toBeCloseTo(6.164 - 0.7 / t, 1)
      expect(Math.min(Math.abs(a.x - 5), Math.abs(c.x - 5))).toBeCloseTo(2.164 - 0.7 / t, 1)
    }
  })
})

describe('a lower roof beside a taller part', () => {
  // a house, a wing two storeys high at the back of it, and between them a long extension of one
  const GROUND: Box[] = [[0, 0, 6, 4], [0, 4, 2.5, 7.5], [2.5, 4, 6, 12]]
  const FIRST: Box[] = [[0, 0, 6, 4], [0, 4, 2.5, 7.5]]

  for (const kind of ['gable', 'hip', 'flat'] as const)
    it(`${kind}: none of it is in the rooms upstairs`, () => {
      const b = built(kind, GROUND, FIRST)
      const up = b.levels.find((l) => l.name === 'First')!
      for (const own of ['mono', 'gable', 'hip', 'flat'] as const) {
        const lower = roofForm(b)!.parts.filter((x) => x.lower)
        b.roofParts = lower.map((x) => ({ levelId: x.levelId, at: x.at, roof: { ...defaultRoof(own), overhang: 0.5 } }))
        const c = structuredClone(b)
        const f = roofForm(c)!
        const print = levelFootprint(c.levels.find((l) => l.id === up.id)!)
        let covered = 0
        f.faces.forEach((x, i) => {
          if (!f.parts[x.part].lower || x.kind !== 'slope') return
          const left = slopeShown(f, i)
          covered += regionArea(left)
          expect(regionArea(overlap(left, print))).toBeLessThan(0.01)
        })
        for (const x of f.flats) if (f.parts.some((q) => q.lower && q.levelId === x.levelId)) (covered += regionArea([x.region])), expect(regionArea(overlap([x.region], print))).toBeLessThan(0.01)
        // and it still covers all of what is under it
        expect(covered).toBeGreaterThan(3.5 * 8)
        // the brickwork at its sides stops at the wall of the wing too
        f.faces.forEach((x, i) => {
          if (!f.parts[x.part].lower || x.kind !== 'wall') return
          const [p, q] = x.pts
          const L = dist(p, q)
          for (const reg of endShown(f, i)) for (const s of [0.2, 0.5, 0.8].map((k) => Math.min(...reg[0].map((c) => c.x)) + (Math.max(...reg[0].map((c) => c.x)) - Math.min(...reg[0].map((c) => c.x))) * k)) expect(inRegions(v(p.x + ((q.x - p.x) * s) / L, p.y + ((q.y - p.y) * s) / L), print)).toBe(false)
        })
      }
    })

  it('stays under a window beside it, by as much as it has to and no more', () => {
    const at = (y: number | null) => {
      const b = built('gable', GROUND, FIRST)
      const up = b.levels.find((l) => l.name === 'First')!
      if (y !== null) up.openings.push({ id: 'w', kind: 'window', x: 2.5, y, angle: Math.PI / 2, width: 1, height: 1.1, sill: 0.9 })
      const f = roofForm(b)!
      const part = f.parts.find((x) => x.lower)!
      const over = (q: Vec2) => Math.max(...f.faces.filter((x) => x.kind === 'slope' && f.parts[x.part] === part).map((x) => planeOf(x)!.at(q)))
      return { part, sill: up.elevation + 0.9, over, top: part.top - ROOF_THICK }
    }
    const none = at(null)
    expect(none.part.held).toBeUndefined()
    // near the low end there is room under it already; near the high end the roof is let down to it
    const high = at(5)
    expect(high.part.held).toBeLessThan(15)
    expect(high.over(v(2.7, 4.5))).toBeLessThan(high.sill)
    expect(high.over(v(2.7, 4.5))).toBeGreaterThan(high.sill - 0.2)
    // held for that one place, not for the whole of its height
    const low = at(7)
    expect(low.over(v(2.7, 6.5))).toBeLessThan(low.sill)
    expect(low.top).toBeGreaterThan(high.top)
  })
})

it('an outline with nothing to cut out of it comes back whole', () => {
  const q = poly([0, 0, 2, 3])
  expect(cutOut(q, [])).toEqual([[q]])
})

describe('saying what the headroom lines are', () => {
  const line = (x0: number, y0: number, x1: number, y1: number): [Vec2, Vec2] => [v(x0, y0), v(x1, y1)]
  it('is done once along each, on its longest run', () => {
    // the lower line is broken by a dormer
    const tags = headTags([line(0, 2, 10, 2), line(0, 5, 3, 5), line(4.5, 5, 10, 5)], 1.5, 0.2)
    expect(tags.map((t) => [Number(t.at.x.toFixed(2)), Math.round(t.at.y), t.up])).toEqual([
      [2.5, 2, false],
      [5.88, 5, false],
    ])
  })
  it('leaves out one that would be on top of another, and any with no room for it', () => {
    expect(headTags([line(0, 2, 10, 2), line(0, 2.1, 10, 2.1), line(0, 4, 1.2, 4)], 1.5, 0.2)).toHaveLength(1)
    expect(headTags([line(0, 2, 10, 2), line(0, 2.5, 10, 2.5)], 1.5, 0.2)).toHaveLength(2)
  })
  it('keeps off a window or a dormer, and says nothing where they take up the whole of the line', () => {
    const box = (x0: number, y0: number, x1: number, y1: number) => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
    const [tag] = headTags([line(0, 2, 10, 2)], 1.5, 0.2, [box(1.5, 1, 3, 2.4)])
    // it would have gone at 2.5, over the window: as near to that as is clear of it
    expect(tag.at.x - 0.75).toBeGreaterThanOrEqual(3)
    expect(tag.at.x).toBeLessThan(4.5)
    expect(headTags([line(0, 2, 10, 2)], 1.5, 0.2, [box(0, 1, 5, 2.4), box(5.5, 1, 10, 2.4)])).toHaveLength(0)
    // one lower down the slope is not in the way
    expect(headTags([line(0, 2, 10, 2)], 1.5, 0.2, [box(1.5, 3, 3, 4)])[0].at.x).toBeCloseTo(2.5)
  })
  it('goes up the drawing where all of the lines do', () => {
    const tags = headTags([line(2, 0, 2, 8), line(5, 8, 5, 0)], 1.5, 0.2)
    expect(tags.map((t) => [Math.round(t.at.x), t.at.y, t.up])).toEqual([
      [2, 6, true],
      [5, 6, true],
    ])
  })
})
