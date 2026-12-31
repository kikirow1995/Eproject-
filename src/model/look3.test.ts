import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { rgb } from '../three/heap'
import { above, bake, crossed, cutUp, front, inLight, measure, picture, tidyLine, type Again, type Baked, type Look3, type P2, type Shape, type V3 } from './look3'

const WHITE = '#ffffff'
const box = (size: V3, at: V3 = [0, size[1] / 2, 0], more: Partial<Shape> = {}): Shape => ({ s: 'box', size, at, tone: WHITE, ...more }) as Shape
const POT: P2[] = [[0, 0], [0.13, 0], [0.18, 0.34], [0.165, 0.34], [0.15, 0.3], [0, 0.3]]
const BOWL: P2[] = [[0, 0.66], [0.09, 0.66], [0.2, 0.71], [0.27, 0.84], [0.265, 0.85], [0.24, 0.84], [0.17, 0.74], [0.02, 0.72]]
const L: P2[] = [[0, 0], [2, 0], [2, 0.6], [0.6, 0.6], [0.6, 2], [0, 2]]
const U: P2[] = [[0, 0], [3, 0], [3, 2], [2, 2], [2, 1], [1, 1], [1, 2], [0, 2]]
const STAR = Array.from({ length: 10 }, (_, i): P2 => [Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.4 : 1), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.4 : 1)])
const CAR: P2[] = [[-2.12, 0.32], [2.1, 0.32], [2.15, 0.62], [1.95, 0.82], [1, 0.95], [-1.75, 1], [-2.12, 0.92]]

// ───────────────────────── the same shapes, as three.js makes them ─────────────────────────

const sides = (r: number) => (r > 0.15 ? 20 : r > 0.04 ? 12 : 8)
function byThree(x: Shape): THREE.BufferGeometry {
  if (x.s === 'box') return new THREE.BoxGeometry(...x.size)
  if (x.s === 'rod') return new THREE.CylinderGeometry(x.top ?? x.r, x.r, x.h, sides(Math.max(x.r, x.top ?? 0)))
  if (x.s === 'ball') {
    const n = Math.max(...x.size) > 0.2 ? 14 : 8
    return new THREE.SphereGeometry(0.5, n, Math.round(n * 0.7)).scale(...x.size)
  }
  if (x.s === 'lathe') return new THREE.LatheGeometry(x.pts.map(([a, b]) => new THREE.Vector2(a, b)), sides(Math.max(...x.pts.map((q) => q[0]))))
  return new THREE.ExtrudeGeometry(new THREE.Shape(x.pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: x.d, bevelEnabled: false }).translate(0, 0, -x.d / 2)
}
function standsByThree(x: Shape): THREE.Matrix4[] {
  const [a, b, c] = (x.turn ?? [0, 0, 0]).map((q) => (q * Math.PI) / 180)
  let out = [new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, b, c, 'ZYX')).setPosition(...x.at)]
  for (const g of x.again ?? [])
    out = out.flatMap((m) => Array.from({ length: g.n }, (_, i) => ('by' in g ? new THREE.Matrix4().makeTranslation(g.by[0] * i, g.by[1] * i, g.by[2] * i) : new THREE.Matrix4().makeRotationY((i * 2 * Math.PI) / g.n)).multiply(m)))
  return out
}
interface Corner {
  at: THREE.Vector3
  way: THREE.Vector3
}
/** The triangles there are, each with its three corners. What has no size is left out, since nobody sees it. */
const triangles = (n: number, corner: (i: number) => Corner): Corner[][] =>
  Array.from({ length: n / 3 }, (_, t) => [0, 1, 2].map((k) => corner(t * 3 + k))).filter(([a, b, c]) => b.at.clone().sub(a.at).cross(c.at.clone().sub(a.at)).length() > 1e-9)
const ofThree = (x: Shape): Corner[][] =>
  standsByThree(x).flatMap((m) => {
    const g = byThree(x).applyMatrix4(m)
    const no = (i: number) => (g.index ? g.index.getX(i) : i)
    return triangles(g.index ? g.index.count : g.getAttribute('position').count, (i) => ({ at: new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), no(i)), way: new THREE.Vector3().fromBufferAttribute(g.getAttribute('normal'), no(i)) }))
  })
const ours = (forms: Baked[]): Corner[][] => forms.flatMap(({ form: f }) => triangles(f.ix.length, (i) => ({ at: new THREE.Vector3().fromArray(f.at, f.ix[i] * 3), way: new THREE.Vector3().fromArray(f.way, f.ix[i] * 3) })))
const area = (ts: Corner[][]) => ts.reduce((s, [a, b, c]) => s + b.at.clone().sub(a.at).cross(c.at.clone().sub(a.at)).length() / 2, 0)
/** What it holds: less than nothing if it is inside out. */
const holds = (ts: Corner[][]) => ts.reduce((s, [a, b, c]) => s + a.at.dot(b.at.clone().cross(c.at)) / 6, 0)
/** Whether every corner of one is a corner of the other as well, looking the same way. `but`: the middle of a round end, which ours does without. */
function missing(some: Corner[][], all: Corner[][], but: (c: Corner) => boolean = () => false): Corner[] {
  const there = all.flat()
  return some.flat().filter((c) => !but(c) && !there.some((d) => d.at.distanceTo(c.at) < 1e-4 && d.way.dot(c.way) > 0.9999))
}

const SHAPES: [string, Shape][] = [
  ['a box', box([1.2, 0.7, 0.4])],
  ['a rod', { s: 'rod', r: 0.05, h: 0.7, at: [0.1, 0.35, 0], tone: WHITE }],
  ['a thin rod', { s: 'rod', r: 0.012, h: 0.4, at: [0, 0.2, 0], tone: WHITE }],
  ['a round table top', { s: 'rod', r: 0.6, h: 0.03, at: [0, 0.74, 0], tone: WHITE }],
  ['a rod that tapers', { s: 'rod', r: 0.09, top: 0.06, h: 0.66, at: [0, 0.33, -0.05], tone: WHITE }],
  ['a cone', { s: 'rod', r: 0.2, top: 0, h: 0.5, at: [0, 0.25, 0], tone: WHITE }],
  ['a ball', { s: 'ball', size: [0.5, 0.5, 0.5], at: [0, 0.25, 0], tone: WHITE }],
  ['a small ball', { s: 'ball', size: [0.06, 0.06, 0.06], at: [0, 0.03, 0], tone: WHITE }],
  ['a leaf', { s: 'ball', size: [0.16, 0.05, 0.5], at: [0, 0.75, 0.24], turn: [-35, 0, 0], tone: WHITE }],
  ['a pot', { s: 'lathe', pts: POT, at: [0, 0, 0], tone: WHITE }],
  ['a bowl', { s: 'lathe', pts: BOWL, at: [0.2, 0, -0.1], tone: WHITE }],
  ['a car, off its side', { s: 'push', pts: CAR, d: 1.78, at: [0, 0, 0], turn: [0, 90, 0], tone: WHITE }],
  ['an L', { s: 'push', pts: L, d: 0.03, at: [0, 0.7, 0], turn: [90, 0, 0], tone: WHITE }],
  ['a U', { s: 'push', pts: U, d: 0.5, at: [0, 0, 0], tone: WHITE }],
  ['a star', { s: 'push', pts: STAR, d: 0.1, at: [0, 1, 0], tone: WHITE }],
]
const TURNS: [string, Partial<Shape>][] = [
  ['as it is', {}],
  ['turned every way', { turn: [20, 35, -50] }],
  ['in a row, and that row again', { turn: [0, 10, 0], again: [{ n: 3, by: [0.5, 0, 0.1] }, { n: 2, by: [0, 1.2, 0] }] }],
  ['in a ring', { at: [0, 0.2, 0.9], again: [{ n: 5, round: true }] }],
  ['in a row, and a ring of rows', { at: [0.3, 0, 0.9], again: [{ n: 2, by: [0, 0.4, 0] }, { n: 3, round: true }] }],
]

describe('the shapes that a thing is made of', () => {
  it.each(SHAPES)('has the corners for %s that three.js gives it, looking the same way, and no more of them', (_, x) => {
    for (const [how, more] of TURNS) {
      const it = { ...x, ...more } as Shape
      const [mine, theirs] = [ours(bake({ parts: [it] })), ofThree(it)]
      expect(missing(mine, theirs), how).toEqual([])
      // the middle of a round end is the one place they have and ours has not
      const middle = new Set(it.s === 'rod' ? theirs.flat().filter((c) => standsByThree(it).some((m) => [1, -1].some((e) => new THREE.Vector3(0, (e * it.h) / 2, 0).applyMatrix4(m).distanceTo(c.at) < 1e-6 && (it.top !== 0 || e < 0)))) : [])
      expect(missing(theirs, mine, (c) => middle.has(c)), how).toEqual([])
      // the same skin, and right side out
      expect(Math.abs(area(mine) / area(theirs) - 1), how).toBeLessThan(1e-4)
      expect(Math.abs(holds(mine) - holds(theirs)), how).toBeLessThan(1e-5 * Math.max(1, Math.abs(holds(theirs))))
      expect(holds(mine), how).toBeGreaterThan(0)
      expect(bake({ parts: [it] })[0].form.at.length / 3, how).toBeLessThanOrEqual(standsByThree(it).length * byThree(it).getAttribute('position').count)
    }
  })

  it('takes the edges off a box for nothing', () => {
    const [plain, soft] = [box([2, 0.5, 0.8]), box([2, 0.5, 0.8], undefined, { r: 0.06 } as Partial<Shape>)].map((x) => bake({ parts: [x] }))
    expect(soft[0].form.at).toHaveLength(plain[0].form.at.length)
    const ts = ours(soft)
    // it is as big as it was, and holds what it did less the twelve edges and the eight corners
    expect(measure(soft)).toEqual(measure(plain))
    const c = 0.06
    const off = 2 * c * c * (2 + 0.5 + 0.8 - 6 * c) + 8 * (c ** 3 * (5 / 6))
    expect(holds(ts)).toBeCloseTo(2 * 0.5 * 0.8 - off, 5)
    // closed all round: every side of a triangle has another triangle along it
    const at = (v: THREE.Vector3) => v.toArray().map((n) => n.toFixed(5)).join()
    const edges = ts.flatMap((t) => t.map((c, i) => [at(c.at), at(t[(i + 1) % 3].at)]))
    const there = new Set(edges.map(([a, b]) => `${a}>${b}`))
    expect(edges.filter(([a, b]) => !there.has(`${b}>${a}`))).toEqual([])
  })

  it('never takes more off a thin thing than there is of it', () => {
    const m = bake({ parts: [box([1, 0.01, 1], undefined, { r: 0.05 } as Partial<Shape>)] })
    expect(measure(m)).toMatchObject({ w: 1, d: 1, ht: 0.01 })
    expect(holds(ours(m))).toBeGreaterThan(0)
  })

  it('turns a bowl right side out, whichever way up it was written', () => {
    for (const pts of [BOWL, POT, [[0.1, 1], [0.2, 1.3]] as P2[]]) {
      const [up, down] = [pts, [...pts].reverse()].map((q) => ours(bake({ parts: [{ s: 'lathe', pts: q, at: [0, 0, 0], tone: WHITE }] })))
      expect(missing(up, down)).toEqual([])
      expect(area(up)).toBeCloseTo(area(down), 6)
      // the outside of it looks out from the middle
      const widest = up.flat().reduce((a, b) => (Math.hypot(b.at.x, b.at.z) > Math.hypot(a.at.x, a.at.z) ? b : a))
      expect(widest.way.x * widest.at.x + widest.way.z * widest.at.z).toBeGreaterThan(0)
    }
  })

  it('has every corner of a bowl look somewhere, and so with light on it, where the outline goes out and straight back the same way', () => {
    // a lamp shade, and a plate, with no thickness to them
    for (const pts of [[[0.1, 1.3], [0.2, 1], [0.1, 1.3]], [[0, 0.1], [0.12, 0.1], [0, 0.1]], [[0, 0], [0.1, 0], [0.1, 0.2], [0.3, 0.2], [0.1, 0.2], [0.1, 0.4], [0, 0.4]]] as P2[][]) {
      const [{ form: f }] = bake({ parts: [{ s: 'lathe', pts, at: [0, 0, 0], tone: WHITE }] })
      for (let i = 0; i < f.way.length; i += 3) expect(Math.hypot(f.way[i], f.way[i + 1], f.way[i + 2])).toBeCloseTo(1, 5)
    }
  })

  it('makes a cut-out of any shape, written either way round', () => {
    for (const [pts, size] of [[L, 2 * 2 - 1.4 * 1.4], [U, 3 * 2 - 1], [STAR, 5 * 0.4 * Math.sin(Math.PI / 5)], [CAR, 2.6]] as [P2[], number][]) {
      for (const q of [pts, [...pts].reverse()]) {
        const line = tidyLine(q)
        const ix = cutUp(line)
        expect(ix).toHaveLength((line.length - 2) * 3)
        const each = Array.from({ length: ix.length / 3 }, (_, t) => {
          const [a, b, c] = [0, 1, 2].map((k) => line[ix[t * 3 + k]])
          return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
        })
        // all of them the same way round, and together just what the outline goes round
        expect(Math.min(...each)).toBeGreaterThan(0)
        const all = each.reduce((s, x) => s + x, 0)
        if (pts !== CAR) expect(all).toBeCloseTo(size, 6)
        expect(all).toBeCloseTo(Math.abs(q.reduce((s, p, i) => s + p[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * p[1], 0)) / 2, 9)
      }
    }
  })

  it('does without the corners of an outline that change nothing, and says when it crosses itself', () => {
    expect(tidyLine([[0, 0], [1, 0], [2, 0], [2, 0], [2, 1], [0, 1], [0, 0.5], [0, 0]])).toEqual([[2, 0], [2, 1], [0, 1], [0, 0]].map((p) => expect.objectContaining(p)))
    expect(tidyLine([[0, 0], [1, 0], [2, 0]])).toHaveLength(2)
    for (const good of [L, U, STAR, CAR]) expect(crossed(good)).toBe(false)
    expect(crossed([[0, 0], [1, 1], [1, 0], [0, 1]])).toBe(true)
    // pinched to nothing in the middle
    expect(crossed([[0, 0], [2, 0], [2, 2], [1, 0], [0, 2]])).toBe(true)
    // and one that does is still over in no time
    expect(cutUp([[0, 0], [1, 1], [1, 0], [0, 1]]).length).toBeLessThanOrEqual(6)
  })
})

describe('a thing put together', () => {
  const chair: Look3 = {
    tints: [{ name: 'Seat', tone: '#3f5a7a' }],
    parts: [
      box([0.5, 0.08, 0.48], [0, 0.47, 0], { tone: 't1', r: 0.035 } as Partial<Shape>),
      box([0.46, 0.5, 0.06], [0, 0.75, -0.2], { tone: 't1' }),
      { s: 'rod', r: 0.02, h: 0.43, at: [-0.2, 0.215, 0.18], tone: '#222222', again: [{ n: 2, by: [0.4, 0, 0] }, { n: 2, by: [0, 0, -0.36] }] },
      { s: 'ball', size: [0.05, 0.05, 0.05], at: [0, 0.98, -0.2], tone: '#222222', glow: 0.5, is: 'lamp' },
    ],
  }

  it('comes in as many forms as it has colours, with what lights up by itself', () => {
    const b = bake(chair)
    expect(b.map((x) => [x.is, !!x.glow])).toEqual([[undefined, false], [undefined, false], ['lamp', true]])
    expect(b[0].form.at.length / 3).toBe(48)
    expect(b[1].form.at.length / 3).toBe(4 * 32)
    // every triangle has corners that there are
    for (const { form: f } of b) expect(Math.max(...f.ix)).toBe(f.at.length / 3 - 1)
  })

  it('takes the colour that is chosen, and its own where that is no colour', () => {
    expect(bake(chair, ['#aa3322'])[0].tone).toEqual(inLight('#aa3322'))
    for (const bad of [[], ['red'], ['url(#x)'], [3 as unknown as string], null, 'red' as unknown as string[]]) expect(bake(chair, bad)[0].tone).toEqual(inLight('#3f5a7a'))
    // and one of its colours that is no more there is still drawn
    expect(bake({ parts: [box([1, 1, 1], undefined, { tone: 't4' })] })[0].tone).toEqual(inLight('#b9bfc6'))
  })

  it('is the colour in its picture that it is in the view', () => {
    for (const c of ['#000000', '#0a0a0a', '#3f5a7a', '#c79f6e', '#fafafa', '#ffffff', '#010b20']) inLight(c).forEach((v, i) => expect(v).toBeCloseTo(rgb(c)[i], 7))
  })

  it('is measured from its shapes, wherever its foot is', () => {
    expect(measure(bake({ parts: [box([1.2, 0.7, 0.4], [0.3, 1, -0.1])] }))).toEqual({ w: 1.2, d: 0.4, ht: 1.35, x: 0.3, z: -0.1, foot: 0.65 })
    expect(measure([])).toEqual({ w: 0, d: 0, ht: 0, x: 0, z: 0, foot: 0 })
    // and stretched to the size that somebody gave it, its sides still look straight out
    const b = bake({ parts: [box([1, 1, 1]), { s: 'ball', size: [1, 1, 1], at: [0, 0.5, 0], tone: '#333333' }] }, [], [2, 1, 0.5])
    expect(measure(b)).toMatchObject({ w: 2, d: 0.5, ht: 1 })
    for (const { form: f } of b) for (let i = 0; i < f.way.length; i += 3) expect(Math.hypot(f.way[i], f.way[i + 1], f.way[i + 2])).toBeCloseTo(1, 5)
    const [flat, round] = b.map((x) => x.form)
    expect([...flat.way].every((v) => Math.abs(v) < 1e-6 || Math.abs(Math.abs(v) - 1) < 1e-6)).toBe(true)
    // a ball pulled out sideways looks less to the side than it stands out to it
    const k = [...round.at.keys()].find((i) => i % 3 === 0 && round.at[i] > 0.4 && Math.abs(round.at[i + 2]) > 0.05)!
    expect(round.way[k] / Math.abs(round.way[k + 2])).toBeCloseTo((round.at[k] / Math.abs(round.at[k + 2])) * (0.25 / 4), 3)
  })

  it('is flat where it is stretched to nothing, and still looks somewhere', () => {
    const { form: f } = bake({ parts: [{ s: 'ball', size: [1, 1, 1], at: [0, 0.5, 0], tone: '#333333' }] }, [], [1, 0, 1])[0]
    expect(measure([{ form: f }])).toMatchObject({ w: 1, ht: 0 })
    for (let i = 0; i < f.way.length; i += 3) expect(Math.hypot(f.way[i], f.way[i + 1], f.way[i + 2])).toBeCloseTo(1, 5)
  })
})

describe('seen flat, for the plan and for a wall', () => {
  const size = (r: P2[]) => [0, 1].map((k) => +(Math.max(...r.map((p) => p[k])) - Math.min(...r.map((p) => p[k]))).toFixed(3))
  const held = (r: P2[]) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2

  it('puts the lowest down first, and leaves out what nothing is seen of', () => {
    const table: Look3 = { parts: [box([1.6, 0.03, 0.9], [0, 0.735, 0]), box([0.06, 0.72, 0.06], [-0.7, 0.36, 0.38], { again: [{ n: 2, by: [1.4, 0, 0] }, { n: 2, by: [0, 0, -0.76] }] }), box([0.3, 0.02, 0.2], [0.2, 0.76, 0.1])] }
    const plan = above(table)
    // the legs are under it, and what lies on it is on top
    expect(plan.map(size)).toEqual([[1.6, 0.9], [0.3, 0.2]])
    // its front is at the foot of the page
    expect(Math.max(...plan[1].map((p) => p[1]))).toBeCloseTo(0.2)
    // from the front there are its legs to see, and the way up is up
    const face = front(table)
    expect(face.map(size)).toEqual(expect.arrayContaining([[0.06, 0.72], [1.6, 0.03], [0.3, 0.02]]))
    expect(Math.max(...face.flat().map((p) => p[1]))).toBeCloseTo(0.77)
  })

  it('keeps the shape of what is cut out, looked at square on', () => {
    const desk: Look3 = { parts: [{ s: 'push', pts: L.map(([a, b]): P2 => [a - 1, b - 1]), d: 0.03, at: [0, 0.72, 0], turn: [90, 0, 0], tone: WHITE }] }
    const [top] = above(desk)
    expect(top).toHaveLength(6)
    expect(held(top)).toBeCloseTo(2 * 2 - 1.4 * 1.4)
    // edge on it is no more than a strip
    expect(front(desk)).toHaveLength(1)
    expect(size(front(desk)[0])).toEqual([2, 0.03])
    // stood at an angle a thin one keeps its shape as well, only narrower, and edge on it is a strip again
    const sign = (turn: number, d = 0.02): Look3 => ({ parts: [{ s: 'push', pts: U, d, at: [0, 0, 0], turn: [0, turn, 0], tone: WHITE }] })
    expect(front(sign(60))[0]).toHaveLength(8)
    expect(held(front(sign(60))[0])).toBeCloseTo(5 / 2, 2)
    expect(size(front(sign(90))[0])).toEqual([0.02, 2])
    // a thick one is seen round the side of
    expect(size(front(sign(45, 1))[0])[0]).toBeCloseTo((3 + 1) * Math.SQRT1_2, 2)
    const sofa: Look3 = { parts: [{ s: 'push', pts: U, d: 0.5, at: [0, 0, 0], tone: WHITE }] }
    expect(held(front(sofa)[0])).toBeCloseTo(5)
    expect(size(above(sofa)[0])).toEqual([3, 0.5])
  })

  it('sees into a bowl from above, and the waist of it from the side', () => {
    const vase: Look3 = { parts: [{ s: 'lathe', pts: [[0, 0], [0.12, 0], [0.05, 0.3], [0.12, 0.6], [0.11, 0.6], [0.04, 0.3], [0, 0.05]], at: [1, 0, 0], turn: [0, 90, 0], tone: WHITE }] }
    const plan = above(vase)
    expect(plan.map((r) => size(r)[0])).toEqual([0.24, 0.22])
    const [face] = front(vase)
    expect(size(face)).toEqual([0.24, 0.6])
    expect(held(face)).toBeCloseTo(0.6 * (0.24 + 0.1) / 2)
    expect(Math.min(...face.filter((p) => Math.abs(p[1] - 0.3) < 0.01).map((p) => Math.abs(p[0] - 1)))).toBeCloseTo(0.05)
    // stood on its head there is nothing to see into
    expect(above({ parts: [{ ...vase.parts[0], turn: [180, 0, 0] }] })).toHaveLength(1)
  })

  it('leaves out what is too small to be made out, and never all of a thing', () => {
    expect(above({ parts: [box([1, 0.1, 1]), box([0.02, 0.5, 0.02])] })).toHaveLength(1)
    expect(above({ parts: [box([0.02, 0.1, 0.02]), box([0.01, 0.2, 0.01])] })).toHaveLength(1)
  })

  it('uses the symbol that a thing has of its own', () => {
    const own: P2[][] = [[[0, 0], [1, 0], [0, 1]]]
    expect(above({ parts: [box([1, 1, 1])], above: own })).toBe(own)
  })
})

describe('a picture of it', () => {
  const dots = (p: Uint8ClampedArray) => p.filter((_, i) => i % 4 === 3 && p[i]).length
  it('fills the space there is, and leaves what is round it clear', () => {
    const p = picture(bake({ parts: [box([1, 1, 1])] }), 64, 48)
    expect(p).toHaveLength(64 * 48 * 4)
    expect([p[3], p[p.length - 1]]).toEqual([0, 0])
    expect(dots(p)).toBeGreaterThan(64 * 48 * 0.3)
    expect(picture([], 8, 8)).toEqual(new Uint8ClampedArray(8 * 8 * 4))
  })

  it('shows what is in front, from wherever it is looked at', () => {
    const two: Look3 = { parts: [box([1, 1, 0.1], [0, 0.5, 0.3], { tone: '#ff0000' }), box([1, 1, 0.1], [0, 0.5, -0.3], { tone: '#0000ff' })] }
    const middle = (from: V3) => { const p = picture(bake(two), 32, 32, from); const i = (16 * 32 + 16) * 4; return p[i] > p[i + 2] ? 'red' : 'blue' }
    expect(middle([0, 0, 1])).toBe('red')
    expect(middle([0, 0, -1])).toBe('blue')
    // from right above its front is at the foot of the picture
    const p = picture(bake(two), 32, 32, [0, 1, 0])
    const seen = (y: number) => { const i = (y * 32 + 16) * 4; return p[i + 3] ? (p[i] > p[i + 2] ? 'red' : 'blue') : '' }
    expect([seen(8), seen(24)]).toEqual(['blue', 'red'])
  })

  it('looks as it does with the corners that three.js gives it', () => {
    const again: Again[] = [{ n: 2, by: [0.7, 0, 0] }]
    for (const [name, x] of SHAPES) {
      const it = { ...x, again } as Shape
      const theirs = ofThree(it).flat()
      const form = { at: Float32Array.from(theirs.flatMap((c) => c.at.toArray())), way: Float32Array.from(theirs.flatMap((c) => c.way.toArray())), ix: Uint32Array.from(theirs.keys()) }
      const [a, b] = [bake({ parts: [it] }), [{ form, tone: inLight(WHITE) }]].map((q) => picture(q, 96, 96))
      const off = a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length
      expect(off, name).toBeLessThan(0.05)
    }
  })
})
