import { describe, expect, it } from 'vitest'
import { levelWalls, rectPoly, v } from '../geom/geom'
import { doorFace, doorMarks, marksOver, sideOut, sweepOf, type Mark } from './doormarks'
import { asStyle, STYLES } from './openstyles'
import { addRoom, newProject } from './ops'
import type { Opening, Vec2 } from './types'

const N = Math.PI / 2
const HALF = 0.11
const at = { id: 'o', x: 0, y: 0, angle: 0 }
const of = (style: (typeof STYLES)[number]['id'], more: Partial<Opening> = {}): Opening => ({ ...at, kind: STYLES.find((s) => s.id === style)!.of, ...asStyle(style), ...more })
const plain: Opening[] = [
  { ...at, kind: 'door', width: 0.8, height: 2, sill: 0 },
  { ...at, kind: 'door', width: 1.8, height: 2.1, sill: 0, swing: 'other' },
  { ...at, kind: 'window', width: 1.2, height: 1.2, sill: 0.9 },
  { ...at, kind: 'gap', width: 1, height: 2.1, sill: 0 },
]
const all = (marks: Mark[] | undefined) => marks!.flatMap((m) => (m.round ? [...m.pts, m.round] : m.pts))
const leaves = (o: Opening, out: -1 | 0 | 1 = 1) => doorMarks(o, HALF, out)!.filter((m) => m.as === 'leaf')
/** The box round them: from the left, from the top, to the right and to the bottom. */
const round = (pts: Vec2[]) => [Math.min(...pts.map((q) => q.x)), Math.min(...pts.map((q) => q.y)), Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y))].map((n) => Math.round(n * 1000) / 1000)

describe('which side of a wall is out of doors', () => {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living')
  addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(8, 3)), 'kitchen')
  const side = (x: number, y: number, angle: number) => sideOut(levelWalls(l), { x, y, angle })
  it('is told from the way that the opening faces, whichever way the wall was drawn', () => {
    // along the top and the bottom, x to the right: the side that a door opens to until it is turned round is down the page
    expect([side(2, 0, 0), side(2, 3, 0)]).toEqual([-1, 1])
    expect([side(2, 0, Math.PI), side(2, 3, Math.PI)]).toEqual([1, -1])
    // up the left and the right, and that side is to the left
    expect([side(0, 1.5, N), side(8, 1.5, N)]).toEqual([1, -1])
  })
  it('is neither, between two rooms and where there is no wall', () => {
    expect([side(4, 1.5, N), side(2, 1.5, 0)]).toEqual([0, 0])
  })
})

describe('a door or a window from above', () => {
  it('is drawn as it always was, where nothing has been said of it', () => {
    for (const o of plain) for (const out of [-1, 0, 1] as const) expect(doorMarks(o, HALF, out)).toBeUndefined()
    for (const id of ['panel', 'flush', 'half', 'glazed', 'french', 'steel', 'shopdoor'] as const) expect(doorMarks(of(id), HALF, 1), id).toBeUndefined()
    // and so is one that is written down as something it cannot be
    expect(doorMarks({ ...plain[2], style: 'roller' }, HALF, 1)).toBeUndefined()
  })
  it('is made of lines that are all there, however it is hung and whatever is written on it', () => {
    for (const { id } of STYLES)
      for (const more of [{}, { hinge: 'other' }, { swing: 'other' }, { open: 0 }, { open: 0.5 }, { open: 1 }, { panels: 7 }, { width: 0.31 }, { width: 9 }, { panels: NaN, open: 'x' as never, out: -3 }] as Partial<Opening>[])
        for (const out of [-1, 0, 1] as const) for (const q of all(doorMarks(of(id, more), HALF, out) ?? [])) expect(Number.isFinite(q.x + q.y), `${id} ${JSON.stringify(more)}`).toBe(true)
  })
  it('goes up on the side that is indoors, if it is a garage door, and only its own width of it', () => {
    for (const id of ['roller', 'upover', 'sectional'] as const) {
      const o = of(id)
      const [x0, y0, x1, y1] = round(all(doorMarks(o, HALF, 1)))
      expect([-x0, x1].every((x) => x >= o.width / 2 && x < o.width / 2 + 0.1), id).toBe(true)
      // out of doors is towards y here: nothing of a roller or a sectional door is there, and an up-and-over one stands out over it
      expect(y1, id).toBeCloseTo(id === 'upover' ? HALF + 0.3 : HALF)
      expect(-y0, id).toBeGreaterThan(id === 'roller' ? 0.2 : 1.5)
      // turned about, the other way
      expect(round(all(doorMarks(o, HALF, -1)))).toEqual([x0, -y1, x1, -y0].map((n) => n + 0))
      // shut it is a line across the way in, and open there is none
      expect(leaves(o), id).toHaveLength(1)
      expect(leaves({ ...o, open: 1 }), id).toHaveLength(0)
    }
  })
  it('slides behind the rest of it, to the side that it is hung on', () => {
    const o = of('sliding', { open: 1 })
    for (const hinge of [undefined, 'other'] as const) {
      const got = leaves({ ...o, hinge })
      expect(got).toHaveLength(2)
      for (const m of got) expect(Math.sign(m.pts[0].x + m.pts[1].x)).toBe(hinge ? 1 : -1)
    }
    expect(leaves({ ...o, open: 0 }).map((m) => Math.sign(m.pts[0].x + m.pts[1].x)).sort()).toEqual([-1, 1])
  })
  it('folds to the side that it opens to, as far as it is open', () => {
    const deep = (open: number, swing?: 'other') => leaves(of('bifold', { open, swing }))[0].pts.reduce((a, q) => (Math.abs(q.y) > Math.abs(a) ? q.y : a), 0)
    expect(deep(0)).toBeCloseTo(0)
    expect(deep(1)).toBeCloseTo(0.725)
    expect(deep(1, 'other')).toBeCloseTo(-0.725)
    // leaves of the width that there is for them
    expect(leaves(of('bifold', { width: 4.5, panels: undefined }))[0].pts).toHaveLength(7)
  })
  it('stands as far open as is said of it', () => {
    const tip = (open: number) => leaves({ ...plain[0], open })[0].pts[1]
    expect([tip(0).x, tip(0).y]).toEqual([0.4, 0])
    expect(tip(1).x).toBeCloseTo(-0.4)
    expect(tip(1).y).toBeCloseTo(0.8)
    expect(tip(0.5).y).toBeCloseTo(0.8 * Math.SQRT1_2)
  })
  it('stands out of the wall into the open air, if it is a bay or a bow', () => {
    for (const id of ['bay', 'bow'] as const) {
      // a bow has a light in the middle of it, which is flat, and so not quite as far out as the round that it is on
      const far = [round(all(doorMarks(of(id), HALF, 1)))[3], -round(all(doorMarks(of(id), HALF, -1)))[1]]
      for (const y of far) expect(HALF + of(id).out! - y, id).toBeCloseTo(id === 'bow' ? 0.017 : 0)
      // between two rooms there is nowhere for it to stand out to
      expect(round(all(doorMarks(of(id), HALF, 0)))[3], id).toBeCloseTo(HALF)
    }
  })
  it('has all of it in the box that a name keeps clear of', () => {
    const o = of('sectional', { x: 3, y: 4, angle: 0.7 })
    const [x0, y0, x1, y1] = round(marksOver(o, HALF, 1)!)
    for (const q of all(doorMarks(o, HALF, 1))) {
      const [x, y] = [o.x + Math.cos(o.angle) * q.x - Math.sin(o.angle) * q.y, o.y + Math.sin(o.angle) * q.x + Math.cos(o.angle) * q.y]
      expect(x >= x0 - 2e-3 && x <= x1 + 2e-3 && y >= y0 - 2e-3 && y <= y1 + 2e-3).toBe(true)
    }
    expect(marksOver(plain[0], HALF, 1)).toBeUndefined()
  })
})

describe('the room that a door takes up as it opens', () => {
  const swept = (o: Opening, out: -1 | 0 | 1 = 1) => sweepOf(o, 2 * HALF, out)
  it('is none for what slides, for a window and for an archway', () => {
    for (const o of [of('sliding'), of('sash'), of('bay'), plain[2], plain[3]]) expect(swept(o)).toEqual([])
  })
  it('is a quarter of a circle for a door on hinges, on the side that it opens to and from the end that it is hung at', () => {
    const [one] = swept(plain[0])
    expect(round(one.poly)).toEqual([-0.4, HALF, 0.4, HALF + 0.8])
    expect([one.low, one.high]).toEqual([0, 2])
    // the corner that is farthest from its hinges is not reached
    expect(Math.max(...one.poly.map((q) => Math.hypot(q.x + 0.4, q.y - HALF)))).toBeCloseTo(0.8)
    expect(round(swept({ ...plain[0], swing: 'other' })[0].poly)).toEqual([-0.4, -HALF - 0.8, 0.4, -HALF])
    expect(swept(plain[1])).toHaveLength(2)
    // where it is on the plan
    expect(round(swept({ ...plain[0], x: 5, y: 2, angle: N })[0].poly)).toEqual([5 - HALF - 0.8, 1.6, 5 - HALF, 2.4])
  })
  it('is overhead and indoors for a garage door, and in front of it as well for one that tips', () => {
    const lowest = (o: Opening) => Math.min(...swept(o).filter((s) => s.poly.every((q) => q.y < -HALF - 0.5)).map((s) => s.low))
    expect(swept(of('roller')).every((s) => s.low > 2 && s.poly.every((q) => q.y <= -HALF + 1e-9))).toBe(true)
    expect(swept(of('sectional')).every((s) => s.poly.every((q) => q.y <= -HALF + 1e-9))).toBe(true)
    expect(lowest(of('sectional'))).toBeGreaterThan(2)
    const upover = swept(of('upover'))
    expect(round(upover[0].poly)).toEqual([-1.067, HALF, 1.067, HALF + 0.3])
    // the farther in, the higher up it stays
    const lows = upover.slice(1).map((s) => s.low)
    expect(lows).toEqual([...lows].sort((a, b) => a - b))
    expect(round(upover.flatMap((s) => s.poly))[1]).toBeCloseTo(-HALF - (2.134 - 0.3))
  })
})

describe('a door or a window square on', () => {
  it('is drawn as it always was, where nothing has been said of it', () => {
    for (const o of plain) expect(doorFace(o, 2.4)).toBeUndefined()
  })
  it('is all of it inside its frame, and no higher than the wall', () => {
    for (const { id } of STYLES)
      for (const high of [2.4, 1.9]) {
        const o = of(id)
        const parts = doorFace(o, high)!
        expect(parts.length, id).toBeGreaterThan(id === 'flush' || id === 'fixed' ? 0 : 1)
        const [x0, y0, x1, y1] = round(parts.flatMap((x) => x.pts))
        expect(x0 >= -o.width / 2 - 1e-3 && x1 <= o.width / 2 + 1e-3 && y0 >= o.sill - 1e-3 && y1 <= Math.min(high, o.sill + o.height) + 1e-3, `${id} ${[x0, y0, x1, y1]}`).toBe(true)
      }
  })
  it('is the other way round from the other side of the wall', () => {
    const o = of('half')
    const [a, b] = [doorFace(o, 2.4)!, doorFace(o, 2.4, true)!]
    expect(b.map((x) => x.pts.map((q) => [-q.x + 0, q.y]))).toEqual(a.map((x) => x.pts.map((q) => [q.x + 0, q.y])))
    // the handle is at the side that is not hung
    const handle = (parts: typeof a) => parts.find((x) => x.as === 'dark')!.pts[0].x
    expect(handle(a)).toBeGreaterThan(0.2)
    expect(handle(doorFace({ ...o, hinge: 'other' }, 2.4)!)).toBeLessThan(-0.2)
  })
  it('has as many bars, leaves and panes as it says', () => {
    const count = (o: Opening, as: string) => doorFace(o, 2.6)!.filter((x) => x.as === as).length
    expect(count(of('bifold', { panels: 5 }), 'glass')).toBe(5)
    expect(count(of('sash', { panels: 1, bars: 0 }), 'line')).toBe(0)
    expect(count(of('fixed', { panels: 1, bars: 3 }), 'line')).toBe(3)
    expect(count({ ...plain[2], panels: 1, bars: 2 }, 'line')).toBe(2)
    expect(count(of('sidehung', { bars: 2 }), 'glass')).toBe(4)
  })
})
