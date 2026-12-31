import { describe, expect, it } from 'vitest'
import { addConservatory, makeGlass, USUAL } from '../model/conservatory'
import { addLevel, addRoom, newProject } from '../model/ops'
import type { Building, Level, RoofKind, Vec2 } from '../model/types'
import { atticLines, headTags, headUnder, slopeBreaks, underTiles } from './attic'
import { dist, pointInPoly, polyArea, v } from './geom'
import { cutOut, inRegions, levelFootprint, moved, overlap, regionArea } from './regions'
import { defaultRoof, endShown, OVERHANG, PITCH, pitchAsBuilt, ROOF_THICK, roofChoices, roofForm, type RoofForm, roofOver, setPartRoof, setRoofEach, slopeShown } from './roof'
import { planeOf, slopeOver } from './roofwindows'

type Box = [number, number, number, number]
const poly = ([x0, y0, x1, y1]: Box): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]

/** A building of so many rooms on the ground, and on the floor over it if there is one, with a roof for each part of it or the one over all of it. */
function built(kind: RoofKind, ground: Box[], first: Box[] = [], each = true): Building {
  const p = newProject('Test')
  const b = p.buildings[0]
  for (const r of ground) addRoom(p, b.id, b.levels[0].id, poly(r), 'living')
  if (first.length) {
    const up = addLevel(p, b.id, 'First')!
    for (const r of first) addRoom(p, b.id, up.id, poly(r), 'bedroom')
  }
  b.roof = defaultRoof(kind)
  if (each) b.roofEach = Object.fromEntries(b.levels.map((l) => [l.id, true]))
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

  it('the slope over a place is found though most of them are passed by, on the very edge of it too', () => {
    /** Every slope there is asked, one after the other. */
    const asked = (f: RoofForm, over: string, q: Vec2) => {
      const all = f.faces.flatMap((x, face) => {
        if (x.kind !== 'slope' || x.levelId !== over || !pointInPoly(q, x.pts) || (x.cover && !inRegions(q, x.cover))) return []
        const { x0, y0, x1, y1 } = x.within
        return [{ face, h: planeOf(x)!.at(q), own: q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1 }]
      })
      const best = all.sort((a, b) => Number(b.own) - Number(a.own) || b.h - a.h || a.face - b.face)[0]
      return best && [best.face, best.h]
    }
    let found = 0
    for (const kind of ['gable', 'hip', 'mono'] as const)
      for (const rooms of Object.values(SHAPES)) {
        const b = built(kind, rooms)
        const f = roofForm(b)!
        const over = b.levels[0].id
        const corners = f.faces.flatMap((x) => x.pts)
        const [xs, ys] = [[...new Set(corners.map((q) => q.x))], [...new Set(corners.map((q) => q.y))]]
        // every place where the edge of one comes level with the edge of another, a hair to each side of it, and some that are on no edge
        for (const x of [...xs.flatMap((k) => [k - 1e-7, k, k + 1e-7]), 3.21, 7.77])
          for (const y of [...ys.flatMap((k) => [k - 1e-7, k, k + 1e-7]), 2.13, 5.55]) {
            const on = slopeOver(f.faces, over, v(x, y))
            const here = asked(f, over, v(x, y))
            // on the very line between two of them it may be in neither, and then it is whichever is a hair away
            const between = !here && [v(1e-4, 0), v(0, 1e-4)].some((by) => asked(f, over, v(x - by.x, y - by.y)) && asked(f, over, v(x + by.x, y + by.y)))
            if (between) expect(on).toBeTruthy()
            else expect(on ? [on.face, on.h] : undefined).toEqual(here)
            if (on) found++
          }
      }
    expect(found).toBeGreaterThan(1000)
  })

  it('there is a slope over a place right under a ridge or a hip, whichever way the house lies', () => {
    let asked = 0
    for (let turn = 0; turn < 90; turn += 9)
      for (const kind of ['gable', 'hip'] as const) {
        const t = (turn * Math.PI) / 180
        const p = newProject('Test')
        const b = p.buildings[0]
        const l = b.levels[0]
        // a room of glass, whose roof lies as its walls do
        const r = addRoom(p, b.id, l.id, poly([0, 0, 6, 4]).map((q) => v(Math.round((q.x * Math.cos(t) - q.y * Math.sin(t)) * 1e5) / 1e5, Math.round((q.x * Math.sin(t) + q.y * Math.cos(t)) * 1e5) / 1e5)), 'conservatory')!
        makeGlass(b, l, r)
        r.roof = { ...r.roof!, kind }
        const f = deriveAgain(b)
        for (const { pts } of f.faces.filter((x) => x.kind === 'slope'))
          pts.forEach((a, i) => {
            const c = pts[(i + 1) % pts.length]
            // up from the gutter, or along the top
            if (Math.max(a.h, c.h) < f.parts[0].base + 0.3) return
            for (let k = 1; k < 30; k++) {
              const q = v(a.x + ((c.x - a.x) * k) / 30, a.y + ((c.y - a.y) * k) / 30)
              if (!pointInPoly(q, r.poly)) continue
              asked++
              expect(slopeOver(f.faces, l.id, q)?.h, `turned by ${turn}, ${kind}`).toBeCloseTo(a.h + ((c.h - a.h) * k) / 30, 2)
            }
          })
      }
    expect(asked).toBeGreaterThan(1000)
  })

  it('a conservatory leaves the end of the house shut and its tiles where they are, higher up as it may be than the eaves', () => {
    const [w, d] = [9, 7]
    /** How much brickwork there is to see at the ends of a bungalow, and how many of the tiles inside its walls. */
    const seen = (b: Building) => {
      const f = roofForm(b)!
      const walls = [[v(-0.15, -0.15), v(w + 0.15, -0.15), v(w + 0.15, d + 0.15), v(-0.15, d + 0.15)]]
      const sum = [0, 0]
      f.faces.forEach((x, i) => {
        if (!f.parts[x.part].main) return
        if (x.kind === 'wall') sum[0] += regionArea(endShown(f, i))
        else sum[1] += regionArea(overlap(slopeShown(f, i), [walls]))
      })
      return sum
    }
    const bare = seen(built('gable', [[0, 0, w, d]]))
    for (const at of [v(w + 0.3, 3), v(4, d + 0.3)])
      for (const style of ['gable', 'edwardian', 'victorian', 'leanto'] as const)
        for (const roof of ['glass', 'solid'] as const) {
          const p = newProject('Test')
          const b = p.buildings[0]
          addRoom(p, b.id, b.levels[0].id, poly([0, 0, w, d]), 'living')
          b.roof = defaultRoof('gable')
          expect(typeof addConservatory(p, { buildingId: b.id, levelId: b.levels[0].id, at }, { ...USUAL, style, roof })).toBe('object')
          const [bricks, tiles] = seen(b)
          expect(bricks, `${style}, ${roof}`).toBeCloseTo(bare[0], 2)
          // but for the very edge of them, where they come out over the wall
          expect(bare[1] - tiles, `${style}, ${roof}`).toBeLessThan(0.15)
        }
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

describe('one roof over all of it', () => {
  const at = (...q: [number, number][]) => q.map(([x, y]) => v(x, y))
  /** Outlines that no few boxes make. */
  const OUTLINES: Record<string, Vec2[]> = {
    'a front door set back in the wall': at([0, 0], [10, 0], [10, 6], [6, 6], [6, 5.2], [5, 5.2], [5, 6], [0, 6]),
    'a bay with splayed sides': at([0, 0], [8, 0], [8, 6], [5.5, 6], [5, 6.7], [3.5, 6.7], [3, 6], [0, 6]),
    'one wall at a slant': at([0, 0], [9, 0], [7, 6], [0, 6]),
    'a passage in from the front, too narrow for eaves': at([0, 0], [11, 0], [11, 8], [6, 8], [6, 3], [5.3, 3], [5.3, 8], [0, 8]),
    'five sides': at([0, 2], [5, 0], [10, 3], [8, 9], [1, 8]),
    'a wall a few centimetres out of line': at([0, 0], [8, 0], [8, 6], [3, 6], [3, 6.06], [0, 6.06]),
  }
  const whole = (kind: RoofKind, name: string, turn = 0): Building => {
    const p = newProject('Test')
    const b = p.buildings[0]
    if (SHAPES[name]) for (const r of SHAPES[name]) addRoom(p, b.id, b.levels[0].id, poly(r), 'living')
    else addRoom(p, b.id, b.levels[0].id, OUTLINES[name], 'living')
    b.roof = { ...defaultRoof(kind), turn }
    return b
  }

  for (const kind of ['gable', 'hip', 'mono'] as const)
    for (const name of [...Object.keys(SHAPES), ...Object.keys(OUTLINES)])
      it(`${kind}, ${name}: all of it is covered, out as far as the eaves and no further, and the walls go up to it`, () => {
        for (const turn of kind === 'mono' ? [0, 1, 2, 3] : kind === 'gable' ? [0, 1] : [0]) {
          const b = whole(kind, name, turn)
          const l = b.levels[0]
          const f = roofForm(b)!
          expect(f.parts).toHaveLength(1)
          expect(f.parts[0].title).toBe('Ground floor roof')
          const shown = f.faces.map((x, i) => (x.kind === 'slope' ? slopeShown(f, i) : []))
          const print = levelFootprint(l)
          const out = moved(print, 0.12 + 0.3 + 0.05)
          const attic = { ...l, attic: { over: l.id }, elevation: f.base, height: 20 } as unknown as Level
          const highest = (q: Vec2) => f.faces.flatMap((x, i) => (x.kind === 'slope' && inRegions(q, shown[i]) ? [planeOf(x)!.at(q)] : []))
          let places = 0
          const wrong: string[] = []
          for (let x = -1.063; x < 14; x += 0.37)
            for (let y = -1.081; y < 14; y += 0.39) {
              const q = v(x, y)
              const hs = highest(q)
              if (inRegions(q, print)) {
                places++
                // one covering, where the headroom says it is
                if (hs.length !== 1 || Math.abs(hs[0] - f.base - headUnder(f, attic, q)) > 0.002) wrong.push(`${x.toFixed(2)},${y.toFixed(2)}: ${hs.map((h) => h.toFixed(2))} and headroom ${headUnder(f, attic, q).toFixed(2)}`)
              } else if (hs.length && !inRegions(q, out) && !['a front door set back in the wall', 'a passage in from the front, too narrow for eaves'].includes(name)) wrong.push(`${x.toFixed(2)},${y.toFixed(2)}: a roof over nothing`)
            }
          expect(places).toBeGreaterThan(150)
          expect(wrong.slice(0, 5).join('\n')).toBe('')
          // from the top of each outside wall to the underside of the roof there is a wall, and it stops there
          const ends = f.faces.filter((x) => x.kind === 'wall')
          for (const ring of moved(print, 0.124).flat())
            ring.forEach((a, i) => {
              const c = ring[(i + 1) % ring.length]
              if (dist(a, c) < 0.3) return
              for (const s of [0.07, 0.31, 0.5, 0.77, 0.94]) {
                const q = v(a.x + (c.x - a.x) * s, a.y + (c.y - a.y) * s)
                const h = Math.min(...highest(q))
                const up = ends.flatMap((x) => {
                  const [p, r] = x.pts
                  const L = dist(p, r)
                  const [u, off] = [((q.x - p.x) * (r.x - p.x) + (q.y - p.y) * (r.y - p.y)) / L, Math.abs((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)) / L]
                  if (off > 0.02 || u < 0 || u > L) return []
                  // how high it is there: along the top of it
                  const top = x.pts.slice(2).map((k) => ({ u: ((k.x - p.x) * (r.x - p.x) + (k.y - p.y) * (r.y - p.y)) / L, h: k.h }))
                  const line = [...top, ...[0, L].filter((e) => !top.some((m) => Math.abs(m.u - e) < 1e-6)).map((e) => ({ u: e, h: f.base }))].sort((m, n) => m.u - n.u)
                  const k = line.findIndex((m) => m.u >= u)
                  return k < 1 ? [] : [line[k - 1].h + ((line[k].h - line[k - 1].h) * (u - line[k - 1].u)) / Math.max(1e-9, line[k].u - line[k - 1].u)]
                })
                if (h - f.base > 0.05 && !up.some((m) => Math.abs(m - h) < 0.03)) wrong.push(`${name}: wall at ${q.x.toFixed(2)},${q.y.toFixed(2)} should go up to ${h.toFixed(2)}, not ${up.map((m) => m.toFixed(2))}`)
              }
            })
          expect(wrong.slice(0, 5).join('\n')).toBe('')
        }
      })

  it('is what a building has until it is asked for a roof for each part, and each of those says which it is', () => {
    const b = whole('gable', 'L')
    b.levels[0].rooms[0].name = 'Living room'
    b.levels[0].rooms[1].name = 'Kitchen'
    const [c] = roofChoices(b)
    expect(roofChoices(b)).toHaveLength(1)
    expect(c).toMatchObject({ each: false, said: false })
    expect(c.level.id).toBe(b.levels[0].id)
    expect(c.parts.map((x) => x.over)).toEqual(['the Living room', 'the Kitchen'])
    setRoofEach(b, b.levels[0].id, true)
    const f = deriveAgain(b)
    expect(f.parts.map((x) => [x.title, x.over])).toEqual([
      ['Ground floor roof 1 of 2', 'the Living room'],
      ['Ground floor roof 2 of 2', 'the Kitchen'],
    ])
    // one of them changed, and then the one roof again: what was picked for it is not lost
    setPartRoof(b, f.parts[1], defaultRoof('flat'))
    expect(deriveAgain(b).parts[1].roof.kind).toBe('flat')
    setRoofEach(b, b.levels[0].id, false)
    expect(deriveAgain(b).parts).toHaveLength(1)
    setRoofEach(b, b.levels[0].id, true)
    expect(deriveAgain(b).parts[1].roof.kind).toBe('flat')
  })

  it('is spoken of by the rooms under it, as anybody would say them', () => {
    const said = (...names: string[]) => {
      const p = newProject('Test')
      const [b] = p.buildings
      // the first is the biggest, and each after it a little smaller
      names.forEach((n, i) => addRoom(p, b.id, b.levels[0].id, poly([i * 3, 0, i * 3 + 3, 4 - i * 0.01]), 'living', n))
      b.roof = defaultRoof('flat')
      return roofForm(b)!.parts[0].over
    }
    expect(said('Garage')).toBe('the Garage')
    expect(said('Kitchen', 'Utility')).toBe('the Kitchen and Utility')
    expect(said('Bedroom 2')).toBe('Bedroom 2')
    expect(said('Bedroom 2', 'Bathroom', 'Landing')).toBe('Bedroom 2, Bathroom and Landing')
    expect(said("Jo's room", 'Hall')).toBe("Jo's room and Hall")
    expect(said('Lounge', 'Kitchen', 'Hall', 'Utility')).toBe('the Lounge, Kitchen and 2 more rooms')
  })

  it('leaves a build that was given roofs of its own before there was the choice as it was', () => {
    const b = whole('gable', 'L')
    b.roofParts = [{ levelId: b.levels[0].id, at: v(8, 8), roof: defaultRoof('hip') }]
    const f = roofForm(b)!
    expect(f.parts.map((x) => x.roof.kind)).toEqual(['gable', 'hip'])
    expect(roofChoices(b)[0]).toMatchObject({ each: true, said: false })
    // and it stays with a roof for each part when the last of those picked by hand goes back to automatic
    setPartRoof(b, f.parts[1], null)
    expect(b.roofParts).toBeUndefined()
    expect(deriveAgain(b).parts.map((x) => x.roof.kind)).toEqual(['gable', 'gable'])
  })

  it('keeps the roof picked for an extension when that is made into another shape, and still has only the one over it', () => {
    const b = built('gable', [[0, 0, 8, 6], [8, 0, 12, 6]], [[0, 0, 8, 6]], false)
    const g = b.levels.find((l) => l.elevation === 0)!
    setPartRoof(b, roofForm(b)!.parts[1], defaultRoof('flat'))
    expect(deriveAgain(b).parts.map((x) => x.roof.kind)).toEqual(['gable', 'flat'])
    const p = newProject('Test')
    p.buildings = [b]
    addRoom(p, b.id, g.id, poly([8, 6, 10, 9]), 'utility')
    expect(deriveAgain(b).parts.map((x) => [x.title, x.roof.kind])).toEqual([['First roof', 'gable'], ['Ground floor roof', 'flat']])
    expect(roofChoices(b)).toMatchObject([{ each: false, said: false }])
  })

  it('says which floor each is over where one part is lower than another', () => {
    const b = built('gable', [[0, 0, 8, 6], [8, 0, 12, 6]], [[0, 0, 8, 6]], false)
    const g = b.levels.find((l) => l.elevation === 0)!
    g.rooms[1].name = 'Garage'
    const f = roofForm(b)!
    expect(f.parts.map((x) => [x.title, x.over])).toEqual([
      ['First roof', 'the Bedroom'],
      ['Ground floor roof', 'the Garage'],
    ])
    expect(roofOver(b, g.id, g.rooms[1].poly)?.title).toBe('Ground floor roof')
    // nothing to choose between: each floor has the one plain part
    expect(roofChoices(b)).toEqual([])
  })

  it('goes round the corner of a taller part, falling away from both sides of it', () => {
    // two storeys at 0 to 7 by 0 to 5, and a single one round the back and one side of it
    const b = built('gable', [[0, 0, 7, 5], [7, 0, 10, 8], [0, 5, 7, 8]], [[0, 0, 7, 5]], false)
    const f = roofForm(b)!
    expect(f.parts.map((x) => x.title)).toEqual(['First roof', 'Ground floor roof'])
    const part = f.parts[1]
    expect(part).toMatchObject({ lower: true, leans: true, all: true, several: true })
    const shown = f.faces.map((x, i) => (x.kind === 'slope' && x.part === 1 ? slopeShown(f, i) : []))
    const h = (x: number, y: number) => {
      const hs = f.faces.flatMap((g, i) => (inRegions(v(x, y), shown[i]) ? [planeOf(g)!.at(v(x, y))] : []))
      expect(hs).toHaveLength(1)
      return hs[0]
    }
    // high against the walls, low at the outside, and level all along each side
    expect(h(7.3, 2)).toBeGreaterThan(h(9.8, 2) + 0.4)
    expect(h(3, 5.3)).toBeGreaterThan(h(3, 7.8) + 0.4)
    expect(h(9.5, 1)).toBeCloseTo(h(9.5, 6), 3)
    expect(h(1, 7.5)).toBeCloseTo(h(6, 7.5), 3)
    expect(h(9.7, 7.4)).toBeLessThan(h(8, 6))
    // and none of it is in the rooms upstairs
    for (const reg of shown.flat()) expect(regionArea(overlap([reg], levelFootprint(b.levels.find((l) => l.name === 'First')!)))).toBeLessThan(0.01)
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

it('finds where the roof over a wall changes, however gently and however long the wall is', () => {
  // level for 55 m, and then down by 26 mm in every metre; and a ridge, with a step down to a lower roof
  const gentle = (q: Vec2) => (q.x < 55 ? 1.63 : 1.63 - (q.x - 55) * 0.026)
  const at = slopeBreaks(v(0, 0), v(100, 0), gentle).map((q) => q.x)
  expect(at).toHaveLength(3)
  expect(at[1]).toBeCloseTo(55, 0)
  const steep = (q: Vec2) => (q.x < 3 ? q.x * 0.7 : q.x < 6 ? 4.2 - q.x * 0.7 : -0.5)
  const all = slopeBreaks(v(0, 0), v(8, 0), steep)
  for (let i = 1; i < all.length; i++)
    for (const s of [0.25, 0.5, 0.75]) {
      const [a, c] = [all[i - 1], all[i]]
      if (c.x - a.x > 0.06) expect(steep(a) + (steep(c) - steep(a)) * s).toBeCloseTo(steep(v(a.x + (c.x - a.x) * s, 0)), 2)
    }
})

describe('how far a roof goes out over its walls', () => {
  /** The furthest its slopes come out past the wall face at the front, and how low they are there. */
  const eaves = (kind: RoofKind, overhang: number, pitch = 35) => {
    const b = built(kind, [[0, 0, 8, 6]])
    b.roof = { ...b.roof!, overhang, pitch }
    const f = roofForm(b)!
    const pts = kind === 'flat' ? f.flats.flatMap((x) => x.region[0].map((q) => ({ ...q, h: x.h }))) : f.faces.filter((x) => x.kind === 'slope').flatMap((x) => x.pts)
    const face = 0.11 + 0.014
    return { out: Math.max(...pts.map((q) => -q.y)) - face, low: Math.min(...pts.map((q) => q.h)) }
  }
  it('is as far as was asked for, up to five metres', () => {
    for (const kind of ['gable', 'hip', 'flat'] as const) for (const o of [0, 0.3, 1.5]) expect(eaves(kind, o).out, `${kind} ${o}`).toBeCloseTo(o)
    for (const o of [2, 4, 5]) expect(eaves('flat', o).out).toBeCloseTo(o)
    expect(eaves('gable', 3, 20).out).toBeCloseTo(3)
    expect(eaves('flat', 9).out).toBeCloseTo(OVERHANG)
  })
  it('is no further than a slope can go before it comes to the ground', () => {
    const far = eaves('gable', 5, 45)
    expect(far.out).toBeGreaterThan(1.5)
    expect(far.out).toBeLessThan(2.5)
    expect(far.low).toBeGreaterThan(0)
  })
  it('is built no flatter and no steeper than it says it can be', () => {
    const slope = (pitch: number) => {
      const b = built('gable', [[0, 0, 8, 6]])
      b.roof = { ...b.roof!, pitch }
      return Math.round((Math.atan(planeOf(roofForm(b)!.faces[0])!.t) * 180) / Math.PI)
    }
    expect([1, PITCH.least, 40, PITCH.most, 89].map(slope)).toEqual([PITCH.least, PITCH.least, 40, PITCH.most, PITCH.most])
    expect([1, 40, 89].map(pitchAsBuilt)).toEqual([PITCH.least, 40, PITCH.most])
  })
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
