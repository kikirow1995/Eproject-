// Trees, hedges, shrubs and pots.

import type { LibThing } from '../library'
import type { P2, Shape, V3 } from '../look3'
import { holed, oval, soft, square } from './outlines'
import { bar, facet, moved, rounded, wire } from './struts'
import { FERN, IRON, LEAF, SOIL, TERRACOTTA } from './tones'
import { ball, box, cut, family, lathe, ring, rod, row } from './write'

const plant = family('item', 'Plants and trees', 'PLT')
const tree = family('item', 'Plants and trees', 'TRE')

const BARK = '#6b5442'
const SHADE = '#486540'
const GREENS = [{ name: 'Leaves', tone: LEAF }, { name: 'Leaves in the light', tone: '#7b9a5c' }, { name: 'Leaves in the shade', tone: '#425e3b' }]

/** What is kept clipped is closer in its colours. */
const CLIPPED = [{ name: 'Leaves', tone: '#58774a' }, { name: 'Leaves in the light', tone: '#658651' }, { name: 'Leaves in the shade', tone: '#4b6a43' }]

type More = { again?: Shape['again'] }
/** Leaves: a block with sharp edges, turned a little every way, so that each side of it takes the light as it likes. A few dozen of them are the crown of a tree, and nothing is lighter to draw. `high`: of its breadth. */
export const clump = (s: number, at: V3, tone: string, turn: V3, high = 0.8, more: More = {}): Shape => box([s, s * high, s * 0.9], at, tone, { turn, ...more })
/** How the next of them is turned, so that no two are alike. */
export const tossed = (i: number): V3 => [18 + ((i * 37) % 41), (i * 53) % 90, 14 + ((i * 29) % 43)]
/** Leaves in rings round the middle, from the foot up. Each ring is how many, how big, how far out, how high up, how many degrees round it begins, and its colour. An even number of them keeps the middle of it over the middle. */
const crown = (high: number, ...rings: [number, number, number, number, number, string][]): Shape[] =>
  rings.map(([n, s, out, up, from, tone], i) => clump(s, [Math.sin((from * Math.PI) / 180) * out, up, Math.cos((from * Math.PI) / 180) * out], tone, tossed(i), high, n > 1 ? ring(n) : {}))
/** What leaves are seen as from above: an edge in so many bays, and what they grow from. */
const cloud = (r: number, n = 8): P2[] => Array.from({ length: n * 4 }, (_, i): P2 => {
  const a = (i * Math.PI) / (n * 2)
  const q = r * (0.86 + 0.14 * Math.abs(Math.sin((a * n) / 2)))
  return [Math.sin(a) * q, Math.cos(a) * q]
})
const symbol = (r: number, trunk = 0.12, n = 8) => ({ above: [cloud(r, n), oval(trunk, trunk, 10)] })
/** A star, for what grows out from its middle in spikes. */
const star = (r: number, n: number, k: number): P2[] => Array.from({ length: n * 2 }, (_, i): P2 => [Math.sin((i * Math.PI) / n) * (i % 2 ? r * k : r), Math.cos((i * Math.PI) / n) * (i % 2 ? r * k : r)])
/** A length of hedge from above, so many metres of it and so far to each side of its middle: its ends are square, for the next length to go on. */
const hedgeTop = (m: number, out = 0.318): P2[] => {
  const n = Math.round(m * 7)
  const bays = Array.from({ length: n }, (_, i): P2 => [m * ((i + 0.5) / n - 0.5), out * (i % 2 ? 1.05 : 0.88)])
  return [[-m / 2, out], ...bays, [m / 2, out], [m / 2, -out], ...[...bays].reverse().map(([x, y]): P2 => [x, -y]), [-m / 2, -out]]
}
/** Plants from above, each a small cloud: where they are, and how far out they come. */
export const clouds = (at: P2[], r: number): P2[][] => at.map(([x, y]) => cloud(r, 5).map(([a, b]): P2 => [x + a, y + b]))
/** So many of them along something long, first one behind and then one in front. */
export const along = (n: number, w: number, d: number): P2[] => Array.from({ length: n }, (_, i): P2 => [w * ((i + 0.5) / n - 0.5), i % 2 ? d : -d])
/** A number from 0 to 1 that nobody would guess, and yet the same one every time for the same `i`: what is grown is never even. */
export const any = (i: number) => ((i * i * 37 + i * 91 + 13) % 251) / 251
/** Three corners of a leaf, or of a spray of them, about so big. */
export const threeSided = (s: number, i: number): P2[] => [0, 1, 2].map((k): P2 => {
  const a = ((any(i) + k / 3) * 2 + any(i * 3 + k) * 0.25) * Math.PI
  return [Math.sin(a) * s * (0.42 + 0.14 * any(i * 5 + k)), Math.cos(a) * s * (0.42 + 0.14 * any(i * 7 + k))]
})
/** The leaves of a hedge that is clipped: `n` in a row and so many rows, right through it from front to back and each tilted a little, with a few more along its top. None goes past its ends, for the next length to go on, and each metre of it is the same. */
const hedge = (m: number, [ht, d, s]: V3, n: number, rows: number): Shape[] =>
  Array.from({ length: n * rows + n * 2 - 2 }, (_, i): Shape => {
    const over = i - n * rows
    const pts = threeSided(s, i + 1)
    const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])]
    const across = (k: number, of: number) => Math.min(0.5 - Math.max(...xs), Math.max(-0.5 - Math.min(...xs), (k + 0.5) / of - 0.5)) - (m === 1 ? 0 : 0.5)
    const more: More = m === 1 ? {} : row(m, 1)
    if (over >= 0) return cut(pts, 0.1, [across(over % (n - 1), n - 1), ht - 0.06, (over < n - 1 ? -1 : 1) * d * 0.24], i % 3 ? 't2' : 't1', { turn: [(i % 2 ? 84 : 92) + any(i) * 4, 0, 0], ...more })
    const [k, y, tilt] = [i % n, Math.floor(i / n), any(i + 40) * 18 - 9]
    const rise = (d / 2) * Math.abs(Math.sin((tilt * Math.PI) / 180)) + 0.004
    const up = Math.min(ht - 0.02 - Math.max(...ys) - rise, Math.max(rise - Math.min(...ys), ((y + 0.5) / rows) * ht))
    return cut(pts, d, [across(k + (y % 2 ? 0.25 : -0.25), n), up, 0], ['t1', 't2', 't1', 't3', 't2'][Math.floor(any(i + 80) * 4.99)], { turn: [tilt, k === 0 || k === n - 1 ? 0 : any(i + 60) * 18 - 9, 0], ...more })
  })
/** A spray of leaves, all of it one flat piece: where it hangs from, how many degrees round it looks and how many up, how long and broad it is, and how many degrees it swings to a side. */
const spray = (p: V3, [about, up]: P2, [long, broad]: P2, swing: number, tone: string, more: More = {}, pts: P2[] = [[0, 0.3], [-0.5, 0], [0, -0.7], [0.5, 0]]): Shape => {
  const [a, e, q] = [about, up, swing].map((x) => (x * Math.PI) / 180)
  const [u, v]: V3[] = [[Math.cos(a), 0, -Math.sin(a)], [-Math.sin(e) * Math.sin(a), Math.cos(e), -Math.sin(e) * Math.cos(a)]]
  return facet(pts.map(([x, y]): V3 => {
    const [b, l] = [x * broad * Math.cos(q) - y * long * Math.sin(q), x * broad * Math.sin(q) + y * long * Math.cos(q)]
    return [p[0] + u[0] * b + v[0] * l, p[1] + v[1] * l, p[2] + u[2] * b + v[2] * l]
  }), 0.01, tone, more)
}
/** Where the leaves of a climbing plant are on its wall: it goes up from its foot, and then to both sides. */
const CLIMBS: P2[] = Array.from({ length: 46 }, (_, i): P2 => {
  const y = 0.4 + (i / 45) * 1.85
  const wide = y < 1 ? 0.16 + (y - 0.4) * 0.55 : y < 1.9 ? 0.68 : 0.68 - (y - 1.9) * 0.9
  return [wide * (((i * 0.381966) % 1) * 2 - 1), y]
})
/** The boughs of a fir tree, tier over tier: how high a tier begins, how far out it comes, how many boughs it has, and how many degrees round the first of them is. */
const FIR: [number, number, number, number][] = [[1.95, 1.5, 10, 0], [2.5, 1.36, 9, 20], [3.05, 1.2, 8, 5], [3.6, 1.04, 8, 27], [4.15, 0.88, 7, 10], [4.7, 0.72, 7, 35], [5.25, 0.55, 6, 0], [5.8, 0.38, 5, 30], [6.3, 0.22, 5, 0]]
/** The limbs of a birch: how high on the trunk they begin and how high they end, how far out, how many round and how many degrees round the first is. */
const LIMBS: [number, number, number, number, number][] = [[1.85, 2.95, 1.08, 6, 8], [2.65, 3.9, 1.05, 6, 38], [3.5, 4.75, 0.9, 4, 14], [4.3, 5.5, 0.7, 4, 58], [5.2, 6.35, 0.44, 4, 10]]
/** What hangs from them: from which limb, how far along it, how long and how broad, how many degrees it is turned from the way the limb goes, how many it leans, how many it swings, and its colour. */
const BIRCH: [number, number, number, number, number, number, number, string][] = [
  [0, 1.01, 1.05, 0.56, 35, 14, 8, 't1'], [0, 0.6, 1, 0.6, -50, -8, -10, 't3'],
  [1, 1.01, 1.1, 0.58, -30, 18, -8, 't2'], [1, 0.58, 1.05, 0.62, 60, 6, 12, 't1'],
  [2, 1.01, 1.1, 0.6, 40, 16, 6, 't1'], [2, 0.72, 1.05, 0.62, -45, 10, -12, 't2'], [2, 0.4, 1, 0.62, 20, -8, 6, 't3'],
  [3, 1.02, 1.05, 0.58, -30, 16, -6, 't2'], [3, 0.56, 1, 0.6, 45, 6, 10, 't1'],
  [4, 1.025, 0.9, 0.48, 30, 14, 8, 't1'], [4, 0.5, 0.85, 0.5, -40, 4, -8, 't3'],
]
/** One tier of them: each is broad in the middle, and hangs down to its tip. */
const tier = (y: number, out: number, n: number, from: number, tone: string): Shape => {
  const [a, w] = [(from * Math.PI) / 180, (out * 2.7) / n + 0.04]
  const at = (z: number, x = 0): V3 => [Math.sin(a) * z + Math.cos(a) * x, y - z * 0.62, Math.cos(a) * z - Math.sin(a) * x]
  return facet([at(0.02), at(out * 0.6, w), at(out), at(out * 0.6, -w)], 0.05, tone, ring(n))
}
/** A frond of a palm, from its foot to its tip: [out, up] each time it bends, and how broad it is in the middle, to each side. */
const frond = (from: number, line: P2[], wide: number, tone: string, n: number): Shape[] => {
  const a = (from * Math.PI) / 180
  const at = ([z, up]: P2, x: number): V3 => [Math.sin(a) * z + Math.cos(a) * x, up, Math.cos(a) * z - Math.sin(a) * x]
  const broad = line.map((_, i) => (i === 0 ? wide * 0.25 : i === line.length - 1 ? 0 : wide))
  return line.slice(1).map((p, i) => facet([at(line[i], -broad[i]), at(line[i], broad[i]), ...(broad[i + 1] ? [at(p, broad[i + 1]), at(p, -broad[i + 1])] : [at(p, 0)])], 0.012, tone, ring(n)))
}
/** A row of spikes, some taller than others: so far across and so high at the most. `foot`: how much of that is below, where they are all one. */
export const spikes = (w: number, h: number, n: number, i: number, foot = 0.12): P2[] => [
  [-w / 2, -h / 2],
  ...Array.from({ length: n * 2 + 1 }, (_, k): P2 => [((k / (n * 2)) * 2 - 1) * (w / 2), k % 2 ? h * (0.3 + 0.2 * any(k + i * 9)) : h * (foot - 0.5)]),
  [w / 2, -h / 2],
]
/** A flower. */
const bloom = (s: number, at: V3, tone: string, more: More & { turn?: V3 } = {}): Shape => box([s, s * 0.7, s], at, tone, { r: Math.round(s * 300) / 1000, ...more })
/** A box to plant in, with its soil in it: so far across, deep and high. */
const trough = (w: number, d: number, h: number, tone: string, y = 0, z = 0): Shape[] => [cut(holed(square(w, d), square(w - 0.05, d - 0.05)), h, [0, y + h / 2, z], tone, { turn: [90, 0, 0] }), box([w - 0.04, h - 0.035, d - 0.04], [0, y + (h - 0.035) / 2 + 0.005, z], SOIL)]
/** A round one, with a rim to it: how far out its rim is, and how high. */
const pot = (r: number, h: number, tone: string): Shape[] => [lathe([[0, 0], [r * 0.68, 0], [r * 0.9, h * 0.78], [r, h * 0.78], [r, h], [r * 0.86, h], [r * 0.84, h * 0.88], [0, h * 0.88]], tone)]
/** Leaves with flowers among them, as wide as the round thing that they grow in: how far out its rim is, how high, and the colour of the flowers. */
const tuft = (r: number, y: number, tone: string): Shape[] => [
  ...crown(0.8, [1, r * 1.15, 0, y + r * 0.2, 0, SHADE], [6, r * 0.54, r * 0.62, y + r * 0.26, 0, LEAF], [4, r * 0.52, r * 0.42, y + r * 0.62, 20, LEAF], [4, r * 0.44, r * 0.68, y + r * 0.5, 40, FERN]),
  bloom(r * 0.34, [0, y + r * 0.5, r * 0.9], tone, ring(6)),
  bloom(r * 0.34, [r * 0.3, y + r * 0.84, r * 0.46], tone, ring(5)),
  bloom(r * 0.34, [0, y + r * 0.84, 0], tone),
]
/** The same in something long: `n` plants along it, first one behind and then one in front. How long and deep, how high their foot is, how big each is, and the colour of the flowers. */
const planted = (n: number, [w, d]: P2, y: number, s: number, tone: string): Shape[] =>
  Array.from({ length: n }, (_, i): Shape[] => {
    const [x, z] = [w * ((i + 0.5) / n - 0.5), (i % 2 ? 1 : -1) * d * 0.2]
    const up = y + s * (0.32 + 0.24 * any(i + 5))
    return [
      clump(s, [x, up, z], [LEAF, FERN, SHADE][i % 3], tossed(i), 0.85),
      bloom(s * 0.5, [x + s * (any(i + 11) - 0.5) * 0.5, up + s * 0.52, z + s * 0.1], tone),
      bloom(s * 0.46, [x + s * (any(i + 31) - 0.5), up + s * 0.2, z + (i % 2 ? 1 : -1) * s * 0.52], tone),
    ]
  }).flat()
/** A blade of grass, or a stiff leaf: how high and how far out its tip comes, and how broad it is at its foot, which is at `y`. */
const blade = (h: number, out: number, w: number, from: number, tone: string, n: number, y = 0.001): Shape => {
  const a = from * (Math.PI / 180)
  const at = (up: number, z: number, x = 0): V3 => [Math.sin(a) * z + Math.cos(a) * x, up, Math.cos(a) * z - Math.sin(a) * x]
  return facet([at(y, 0.02, -w), at(y, 0.02, w), at(y + h, out)], 0.003, tone, ring(n))
}

export const PLANTING: LibThing[] = rounded([
  tree('tree-round', 'Tree', 'round broadleaf garden park lime oak ash summer leafy shade outside', [4.174, 4.174, 5.853], { tints: GREENS, ...symbol(2.08) }, [
    bar(0.15, [0, 0, 0], [0, 3.2, 0], BARK, { top: 0.1 }),
    wire(0.1, [0, 1.6, 0], [0.4, 2.9, 0.9], BARK, ring(4)),
    ...crown(0.8, [1, 1.86, 0, 3.8, 0, 't3'], [6, 0.95, 0.92, 2.65, 0, 't3'], [8, 0.92, 1.34, 3.2, 20, 't3'], [4, 0.92, 1.46, 3.72, 0, 't1'], [4, 0.95, 1.42, 3.66, 45, 't1'], [4, 0.86, 1.36, 4.26, 24, 't2'], [4, 0.9, 1.3, 4.16, 70, 't1'], [6, 0.9, 1.02, 4.7, 8, 't1'], [6, 0.8, 0.6, 5.08, 34, 't2'], [2, 0.8, 0.2, 5.36, 10, 't2']),
  ]),
  tree('tree-tall', 'Tree, tall', 'poplar hornbeam column narrow avenue street screen outside', [3.139, 3.139, 9.012], { tints: GREENS, ...symbol(1.55) }, [
    bar(0.15, [0, 0, 0], [0, 2.4, 0], BARK, { top: 0.12 }),
    rod(0.8, 6, [0, 4.6, 0], 't3', { top: 0.24 }),
    ...crown(1.2, [4, 0.85, 0.5, 2, 0, 't3'], [6, 0.8, 0.78, 2.6, 30, 't3'], [4, 0.85, 0.84, 3.4, 0, 't1'], [4, 0.8, 0.84, 3.5, 45, 't3'], [4, 0.85, 0.82, 4.3, 20, 't2'], [4, 0.85, 0.78, 4.4, 65, 't1'], [4, 0.82, 0.7, 5.2, 0, 't1'], [4, 0.8, 0.68, 5.3, 45, 't2'], [4, 0.78, 0.56, 6.1, 20, 't1'], [4, 0.7, 0.5, 6.4, 65, 't2'], [4, 0.68, 0.36, 7.1, 5, 't1'], [2, 0.62, 0.24, 7.7, 50, 't2'], [2, 0.56, 0.14, 8.2, 0, 't2'], [1, 0.4, 0, 8.7, 0, 't2']),
  ]),
  tree('tree-fir', 'Fir tree', 'conifer pine spruce evergreen forest christmas outside', [2.878, 3.026, 7], { solid: true, tints: [{ name: 'Needles', tone: '#4b7049' }, { name: 'Needles in the shade', tone: '#416344' }], above: [star(1.475, 14, 0.8), star(0.9, 14, 0.8), oval(0.12, 0.12, 10)] }, [
    rod(0.14, 1.2, [0, 0.6, 0], BARK),
    rod(0.8, 5.6, [0, 3.85, 0], '#2f4732', { top: 0 }),
    ...FIR.map(([y, out, n, from], i) => tier(y, out, n, from, i % 3 === 1 ? 't2' : 't1')),
    bar(0.05, [0, 6.3, 0], [0, 7, 0], 't1', { top: 0.004 }),
  ]),
  tree('tree-birch', 'Birch tree', 'silver white trunk garden light airy outside', [2.466, 2.56, 6.964], { tints: [{ name: 'Leaves', tone: '#86a35e' }, { name: 'Leaves in the light', tone: '#a0b874' }, { name: 'Leaves in the shade', tone: '#6b874b' }], ...symbol(1.3, 0.1) }, [
    bar(0.12, [0, 0, 0], [0, 6.8, 0], '#dfdcd3', { top: 0.02 }),
    box([0.11, 0.05, 0.05], [0.03, 0.45, 0.095], '#57524a', { r: 0.01, ...row(3, -0.02, 0.75, -0.008) }),
    box([0.09, 0.04, 0.05], [-0.04, 0.85, 0.088], '#57524a', { r: 0.01, ...row(2, 0.03, 0.7, -0.008) }),
    ...LIMBS.map(([y, to, out, n, from]) => wire(0.042, [0, y, 0], [Math.sin((from * Math.PI) / 180) * out, to, Math.cos((from * Math.PI) / 180) * out], '#dfdcd3', ring(n))),
    // its leaves hang from them in sprays, few enough for the trunk to be seen in among them, and one more pair at the top
    ...BIRCH.map(([limb, on, long, broad, about, lean, swing, tone]) => {
      const [y, to, out, n, from] = LIMBS[limb]
      return spray([Math.sin((from * Math.PI) / 180) * out * on, y + (to - y) * on, Math.cos((from * Math.PI) / 180) * out * on], [from + about, lean], [long, broad], swing, tone, ring(n))
    }),
    spray([0, 6.78, 0.012], [20, 6], [0.62, 0.36], 8, 't2', ring(2)),
  ]),
  tree('tree-small', 'Tree, small', 'young apple cherry fruit ornamental garden leafy outside', [2.307, 2.307, 3.082], { tints: GREENS, ...symbol(1.15, 0.08) }, [
    bar(0.055, [0, 0, 0], [0, 1.6, 0], BARK, { top: 0.04 }),
    ...crown(0.8, [1, 1.02, 0, 1.98, 0, 't3'], [6, 0.44, 0.5, 1.38, 0, 't3'], [8, 0.46, 0.76, 1.68, 20, 't3'], [4, 0.46, 0.84, 1.98, 0, 't1'], [4, 0.46, 0.82, 1.96, 45, 't1'], [4, 0.44, 0.76, 2.26, 22, 't2'], [4, 0.45, 0.72, 2.22, 67, 't1'], [6, 0.44, 0.5, 2.5, 10, 't1'], [4, 0.42, 0.26, 2.74, 50, 't2'], [1, 0.36, 0, 2.86, 0, 't2']),
  ]),
  tree('tree-blossom', 'Tree in blossom', 'cherry pink spring apple flowers ornamental small garden outside', [2.531, 2.729, 3.227], { tints: [{ name: 'Blossom', tone: '#e2b7c2' }, { name: 'Blossom in the light', tone: '#ecccd4' }, { name: 'Blossom in the shade', tone: '#cb9aa8' }], ...symbol(1.3, 0.08) }, [
    bar(0.07, [0, 0, 0], [0, 1.7, 0], '#574437', { top: 0.05 }),
    wire(0.05, [0, 1, 0], [0.25, 1.75, 0.55], '#574437', ring(4)),
    ...crown(0.76, [1, 1.16, 0, 2.18, 0, 't3'], [6, 0.44, 0.6, 1.64, 0, 't3'], [8, 0.45, 0.95, 1.86, 18, 't3'], [6, 0.45, 1.06, 2.12, 0, 't1'], [4, 0.44, 0.94, 2.38, 30, 't2'], [4, 0.45, 0.92, 2.36, 75, 't1'], [6, 0.44, 0.7, 2.62, 8, 't1'], [6, 0.42, 0.42, 2.86, 40, 't2'], [2, 0.42, 0.14, 3.02, 10, 't2']),
  ]),
  tree('tree-bare', 'Tree, bare', 'winter no leaves branches twigs broadleaf garden park outside', [3.905, 3.905, 6], { ...symbol(1.9, 0.14, 6) }, [
    bar(0.15, [0, 0, 0], [0, 2.4, 0], BARK, { top: 0.1 }),
    bar(0.1, [0, 2.35, 0], [0.12, 6, -0.05], BARK, { top: 0.01 }),
    bar(0.04, [0, 2.1, 0.05], [0.25, 4, 1.35], BARK, { top: 0.018, ...ring(4) }),
    bar(0.038, [0.02, 3, 0.02], [0.75, 4.9, 0.7], BARK, { top: 0.014, ...ring(4) }),
    bar(0.018, [0.12, 3.1, 0.7], [-0.4, 4.35, 1.1], BARK, { top: 0.005, ...ring(4) }),
    bar(0.016, [0.25, 4, 1.35], [0.35, 4.6, 1.95], BARK, { top: 0.004, ...ring(4) }),
    bar(0.016, [0.2, 3.65, 1.1], [0.85, 4.35, 1.4], BARK, { top: 0.004, ...ring(4) }),
    bar(0.016, [0.45, 4.1, 0.43], [0.3, 5.5, 0.75], BARK, { top: 0.004, ...ring(4) }),
    bar(0.015, [0.6, 4.5, 0.55], [1.2, 5.2, 0.65], BARK, { top: 0.004, ...ring(4) }),
    bar(0.014, [0, 4.1, 0], [0.5, 5.5, 0.1], BARK, { top: 0.004, ...ring(4) }),
  ]),
  tree('tree-small-bare', 'Tree, small, bare', 'young winter no leaves branches twigs garden outside', [1.705, 1.705, 3.2], { ...symbol(0.85, 0.07, 6) }, [
    bar(0.05, [0, 0, 0], [0, 1.2, 0], BARK, { top: 0.04 }),
    bar(0.035, [0, 1.15, 0], [0.05, 3.2, -0.04], BARK, { top: 0.005 }),
    bar(0.024, [0, 1.1, 0], [0.15, 2.1, 0.7], BARK, { top: 0.01, ...ring(4) }),
    bar(0.02, [0.01, 1.6, 0.01], [0.38, 2.6, 0.38], BARK, { top: 0.007, ...ring(4) }),
    bar(0.01, [0.08, 1.7, 0.42], [-0.2, 2.35, 0.62], BARK, { top: 0.003, ...ring(4) }),
    bar(0.01, [0.13, 1.98, 0.62], [0.42, 2.45, 0.85], BARK, { top: 0.003, ...ring(4) }),
    bar(0.01, [0.25, 2.25, 0.25], [0.15, 2.95, 0.4], BARK, { top: 0.003, ...ring(4) }),
  ]),
  tree('tree-palm', 'Palm tree', 'tropical exotic beach hotel garden fronds outside', [3.571, 3.571, 4.684], { tints: [{ name: 'Fronds', tone: '#5f8149' }, { name: 'Fronds in the light', tone: '#7a9c5a' }], above: [star(1.6, 8, 0.3), oval(0.15, 0.15, 10)] }, [
    lathe([[0, 0], [0.19, 0], [0.14, 0.25], [0.125, 1.6], [0.11, 3.2], [0.15, 3.4], [0, 3.7]], '#8b755c'),
    rod(0.127, 0.03, [0, 0.7, 0], '#77634e', row(6, 0, 0.42)),
    // each frond goes up and out, bends over and hangs: the long ones, those between them, and the young ones that still stand up
    ...frond(0, [[0.1, 3.42], [0.75, 3.86], [1.35, 3.62], [1.78, 2.86]], 0.17, 't1', 8),
    ...frond(22.5, [[0.1, 3.5], [0.6, 4.16], [1.2, 4.12], [1.7, 3.62]], 0.16, 't2', 8),
    ...frond(9, [[0.05, 3.6], [0.24, 4.3], [0.58, 4.68]], 0.12, 't2', 6),
  ]),
  tree('tree-conifer', 'Conifer, narrow', 'cypress yew leylandii evergreen column hedge screen garden outside', [0.872, 0.872, 3], { solid: true, tints: [{ name: 'Leaves', tone: '#4b6b46' }, { name: 'Leaves in the light', tone: '#5f8152' }], above: [star(0.43, 14, 0.8), star(0.28, 14, 0.8), oval(0.05, 0.05, 10)] }, [
    rod(0.05, 0.2, [0, 0.1, 0], BARK),
    lathe([[0, 0.08], [0.31, 0.12], [0.34, 0.9], [0.24, 1.8], [0, 2.6]], '#34503a'),
    // its boughs stand up close beside one another, each over the gap between two that are lower down, and lean out at their tips
    ...([[0.06, 0.33, 0.9, 9, 0], [0.42, 0.36, 1, 8, 24], [0.86, 0.34, 1.02, 8, 4], [1.32, 0.27, 0.96, 7, 30], [1.78, 0.17, 0.86, 5, 10]] as const).map(([y, out, h, n, from], i) => {
      const [a, w] = [(from * Math.PI) / 180, (out * 3.3) / n]
      const at = (z: number, up: number, x = 0): V3 => [Math.sin(a) * z + Math.cos(a) * x, y + up, Math.cos(a) * z - Math.sin(a) * x]
      return facet([at(out - 0.05, 0), at(out + 0.07, h * 0.45, w), at(out + 0.02, h), at(out + 0.07, h * 0.4, -w)], 0.05, i % 2 ? 't2' : 't1', ring(n))
    }),
    bar(0.07, [0, 2.2, 0], [0, 3, 0], 't2', { top: 0.004 }),
  ]),
  ...[1, 2].map((m) =>
    plant(`hedge-${m}m`, `Hedge, ${m} m long`, 'privet laurel beech box boundary garden green bushes row clipped outside', [m, 0.668, 1.504], { solid: true, tints: CLIPPED, above: [hedgeTop(m)] }, [
      box([m, 1.44, 0.55], [0, 0.72, 0], 't1'),
      ...moved([0, 0, 0.001], hedge(m, [1.5, 0.62, 0.34], 5, 7)),
    ]),
  ),
  plant('hedge-low', 'Hedge, low, 1 m long', 'box border edging parterre small clipped garden path outside', [1, 0.367, 0.418], { tints: CLIPPED, above: [hedgeTop(1, 0.17)] }, [
    box([1, 0.37, 0.25], [0, 0.185, 0], 't1'),
    ...moved([0, 0, 0.002], hedge(1, [0.42, 0.3, 0.2], 8, 3)),
  ]),
  plant('box-balls', 'Box balls, three', 'topiary clipped round bushes border shrub garden outside', [1.25, 0.936, 0.7], { tints: [{ name: 'Leaves', tone: '#55763f' }] }, [
    ball([0.72, 0.7, 0.72], [-0.265, 0.35, -0.117], 't1'),
    ball([0.54, 0.52, 0.54], [0.355, 0.26, -0.157], 't1'),
    ball([0.42, 0.4, 0.42], [0.155, 0.2, 0.263], 't1'),
  ]),
  plant('box-ball-pot', 'Clipped tree in a pot', 'bay standard lollipop topiary ball front door entrance porch planter outside', [0.56, 0.546, 1.42], { tints: [{ name: 'Leaves', tone: '#55763f' }, { name: 'Pot', tone: '#5d6166' }] }, [
    lathe([[0, 0], [0.15, 0], [0.21, 0.36], [0.22, 0.4], [0.19, 0.4], [0.18, 0.36]], 't2'),
    rod(0.182, 0.02, [0, 0.355, 0], SOIL),
    rod(0.018, 0.65, [0, 0.66, 0], BARK),
    ball([0.56, 0.54, 0.56], [0, 1.15, 0], 't1'),
  ]),
  plant('shrub', 'Shrub', 'bush laurel evergreen border garden round leafy outside', [1.318, 1.318, 0.946], { tints: GREENS, ...symbol(0.6, 0.06) }, [
    rod(0.04, 0.3, [0, 0.15, 0], BARK),
    ...crown(0.8, [1, 0.58, 0, 0.47, 0, 't3'], [6, 0.33, 0.36, 0.226, 0, 't3'], [8, 0.32, 0.46, 0.4, 20, 't1'], [4, 0.32, 0.42, 0.62, 0, 't2'], [4, 0.32, 0.4, 0.6, 45, 't1'], [6, 0.3, 0.22, 0.8, 15, 't2']),
  ]),
  plant('shrub-flowering', 'Shrub in flower', 'bush hydrangea rhododendron azalea border garden blooms outside', [1.251, 1.34, 0.98], { tints: [{ name: 'Flowers', tone: '#a9a4c9' }, { name: 'Leaves', tone: LEAF }, { name: 'Leaves in the shade', tone: '#486540' }], ...symbol(0.6, 0.06) }, [
    rod(0.04, 0.3, [0, 0.15, 0], BARK),
    ...crown(0.8, [1, 0.7, 0, 0.44, 0, 't3'], [6, 0.3, 0.36, 0.209, 0, 't3'], [8, 0.3, 0.44, 0.38, 20, 't2'], [6, 0.3, 0.36, 0.6, 0, 't2'], [2, 0.32, 0.12, 0.72, 40, 't2']),
    // heads of flowers, as big as a fist, all over it
    ball([0.2, 0.18, 0.2], [0.07, 0.36, 0.57], 't1', ring(6)),
    ball([0.2, 0.18, 0.2], [0.33, 0.6, 0.39], 't1', ring(6)),
    ball([0.2, 0.18, 0.2], [0.06, 0.8, 0.28], 't1', ring(4)),
    ball([0.2, 0.18, 0.2], [0.02, 0.89, 0.03], 't1'),
  ]),
  plant('rose-bush', 'Rose bush', 'red flowers thorns border bed garden blooms outside', [0.725, 0.715, 0.895], { tints: [{ name: 'Roses', tone: '#b8485a' }, { name: 'Leaves', tone: '#4f6f45' }, { name: 'Leaves in the light', tone: '#63854f' }], ...symbol(0.38, 0.05) }, [
    bar(0.011, [0.01, 0.004, 0.03], [0.12, 0.5, 0.22], '#5c6b43', ring(4)),
    ...crown(0.7, [4, 0.15, 0.2, 0.24, 20, 't2'], [4, 0.15, 0.1, 0.32, 60, 't2'], [6, 0.16, 0.25, 0.38, 0, 't3'], [4, 0.17, 0.1, 0.46, 20, 't2'], [6, 0.15, 0.27, 0.52, 28, 't2'], [6, 0.15, 0.17, 0.62, 0, 't3'], [4, 0.14, 0.2, 0.7, 40, 't2'], [2, 0.14, 0.06, 0.73, 10, 't3']),
    // the roses, on short stalks where they stand up out of the leaves
    bar(0.007, [0.04, 0.6, 0.1], [0.06, 0.84, 0.15], '#5c6b43', ring(3)),
    ...([[0.06, 0.85, 0.15, 3], [0.2, 0.74, 0.16, 4], [-0.04, 0.6, 0.3, 4], [0.26, 0.45, 0.18, 4]] as const).map(([x, y, z, n], i) => bloom(0.105, [x, y, z], 't1', { turn: [20 - i * 13, i * 35, 14], ...ring(n) })),
  ]),
  plant('flower-bed', 'Flowers in a bed', 'border bedding tulips daffodils spring summer garden soil outside', [1.6, 0.6, 0.48], { tints: [{ name: 'Flowers', tone: '#c65b5e' }, { name: 'Flowers behind', tone: '#e0bd4e' }, { name: 'Flowers in front', tone: '#e9e3ea' }], above: [soft(1.6, 0.6, 0.05), ...clouds(along(11, 1.5, 0.13), 0.085)] }, [
    box([1.6, 0.1, 0.6], [0, 0.05, 0], SOIL, { r: 0.04 }),
    // each flower stands on its own stalk between two leaves, no two of them turned the same way or in line: the tall ones are behind
    ...[...along(8, 1.52, 0.035).map(([x, z]) => [x, z - 0.17, 0.33]), ...along(7, 1.4, 0.03).map(([x, z]) => [x, z + 0.03, 0.25])].flatMap(([x, z, tall], i): Shape[] => {
      const [h, a] = [tall * (0.9 + 0.2 * any(i + 2)), ((i * 47) % 180) - 60]
      const [out, lean] = [tall * 0.2, (any(i + 21) - 0.5) * 0.05]
      return [
        cut([[-0.045, 0], [-out - 0.012, h * 0.7], [-0.008, h * 0.34], [lean - 0.005, h], [lean + 0.005, h], [0.008, h * 0.3], [out, h * 0.6], [0.042, 0]], 0.012, [x, 0.09, z], i % 3 ? LEAF : FERN, { turn: [0, a, 0] }),
        i < 8 ? bloom(0.09, [x + lean * Math.cos((a * Math.PI) / 180), 0.09 + h, z - lean * Math.sin((a * Math.PI) / 180)], 't2', { turn: [18, (i * 31) % 90, 0] }) : box([0.058, 0.076, 0.058], [x + lean * Math.cos((a * Math.PI) / 180), 0.115 + h, z - lean * Math.sin((a * Math.PI) / 180)], 't1', { r: 0.02, turn: [0, (i * 23) % 90, 0] }),
      ]
    }),
    ...along(7, 1.46, 0.012).flatMap(([x, z], i): Shape[] => [
      clump(0.15, [x, 0.115, z + 0.18], i % 2 ? FERN : LEAF, [16 + ((i * 5) % 12), (i * 37) % 90, 12], 0.55),
      bloom(0.062, [x - 0.03, 0.165 + any(i) * 0.012, z + 0.195], 't3'),
      bloom(0.055, [x + 0.045, 0.158 + any(i + 5) * 0.012, z + 0.165 + any(i + 9) * 0.03], 't3'),
    ]),
  ]),
  plant('lavender', 'Lavender, 1 m long', 'purple herb border path edging hedge garden outside', [0.948, 0.539, 0.54], { tints: [{ name: 'Flowers', tone: '#8a7fb0' }], above: [hedgeTop(0.95, 0.24), ...clouds(along(9, 0.9, 0.1), 0.05)] }, [
    box([0.9, 0.2, 0.26], [0, 0.1, 0], '#6f8067', { r: 0.06 }),
    // its leaves lean out all round, and its flowers stand over them on their stalks
    ...[-1, -0.3, 0.4, 1].map((k, i) => cut(spikes(0.96 - Math.abs(k) * 0.04, 0.26, 12, i, 0.35), 0.03, [0, 0.17, k * 0.13], i % 2 ? '#93a487' : '#83957a', { turn: [k * 30, 0, 0] })),
    ...[-1, 0, 1].flatMap((k, i) =>
      [0, 1].map((q): Shape => {
        const [x, y] = [-0.45 + i * 0.03 + q * 0.093, (q ? 0.4 : 0.43) - Math.abs(k) * 0.04]
        return cut([[-0.005, -0.28], [0.005, -0.28], [0.021, 0], [0, 0.11], [-0.021, 0]], 0.03, [x, y, k * (0.17 + q * 0.03)], 't1', { turn: [k * (22 + q * 9), 0, q ? 5 : -4], ...row(5, 0.186) })
      }),
    ),
  ]),
  plant('grasses', 'Grasses', 'ornamental pampas tall reeds tuft border garden outside', [1.181, 1.242, 1.311], { tints: [{ name: 'Blades', tone: '#8c9c5a' }, { name: 'Heads', tone: '#d3bf97' }], ...symbol(0.6, 0.12) }, [
    blade(0.75, 0.62, 0.014, 0, 't1', 10),
    blade(0.95, 0.42, 0.014, 18, 't1', 10),
    blade(1.05, 0.2, 0.013, 5, '#9cab68', 8),
    blade(1.12, 0.24, 0.008, 31, 't2', 6),
    bar(0.02, [0.11, 0.98, 0.184], [0.165, 1.31, 0.3], 't2', { top: 0.004, ...ring(6) }),
  ]),
  plant('flower-tub', 'Flower tub, half barrel', 'wooden cask planter flowers patio terrace pub outside', [0.622, 0.642, 0.665], { tints: [{ name: 'Flowers', tone: '#cf6f7f' }, { name: 'Wood', tone: '#8d6a47' }], ...symbol(0.33, 0.05) }, [
    lathe([[0, 0], [0.24, 0], [0.295, 0.17], [0.31, 0.34], [0.28, 0.34], [0.27, 0.3], [0, 0.3]], 't2'),
    rod(0.266, 0.035, [0, 0.06, 0], IRON, { top: 0.277 }),
    rod(0.309, 0.035, [0, 0.25, 0], IRON, { top: 0.311 }),
    ...tuft(0.3, 0.36, 't1'),
  ]),
  plant('planting-trough', 'Planting trough', 'planter box long flowers patio terrace café barrier outside', [1, 0.4, 0.653], { tints: [{ name: 'Trough', tone: '#5d6166' }, { name: 'Flowers', tone: '#e4dfe6' }], above: [square(1, 0.4), square(0.95, 0.35), ...clouds(along(7, 0.88, 0.06), 0.1)] }, [
    ...trough(1, 0.4, 0.42, 't1'),
    ...planted(9, [0.86, 0.28], 0.42, 0.18, 't2'),
  ]),
  plant('hanging-basket', 'Hanging basket', 'flowers bracket wall front door porch pub trailing outside', [0.586, 0.586, 0.69], { stands: 'wall', h: 1.6, tints: [{ name: 'Flowers', tone: '#c2557d' }, { name: 'More flowers', tone: '#e6c65a' }], above: [cloud(0.28), square(0.05, 0.02).map(([x, y]): P2 => [x, y - 0.283]), square(0.016, 0.3).map(([x, y]): P2 => [x, y - 0.123])] }, moved([-0.002, -0.06, 0.008], [
    box([0.05, 0.34, 0.012], [0, 0.58, -0.294], IRON),
    bar(0.008, [0, 0.72, -0.29], [0, 0.72, 0.03], IRON),
    bar(0.007, [0, 0.45, -0.288], [0, 0.71, -0.06], IRON),
    ...[0, 120, 240].map((a) => bar(0.003, [Math.sin((a * Math.PI) / 180) * 0.18, 0.3, Math.cos((a * Math.PI) / 180) * 0.18], [0, 0.72, 0], '#6a6d70')),
    lathe([[0, 0.06], [0.1, 0.09], [0.17, 0.18], [0.19, 0.28], [0, 0.28]], '#6d5a3f'),
    // its plants stand up in the middle and hang down over the rim
    ...crown(0.85, [1, 0.24, 0, 0.32, 0, SHADE], [6, 0.12, 0.19, 0.17, 10, SHADE], [8, 0.13, 0.19, 0.28, 0, LEAF], [4, 0.13, 0.11, 0.38, 20, FERN]),
    bloom(0.075, [0.03, 0.34, 0.22], 't1', ring(5)),
    bloom(0.075, [0.12, 0.21, 0.2], 't1', ring(4)),
    bloom(0.07, [0.13, 0.31, 0.19], 't2', ring(5)),
    bloom(0.07, [0.05, 0.44, 0.05], 't2', ring(3)),
    bloom(0.075, [-0.09, 0.42, 0.07], 't1', ring(2)),
  ])),
  plant('window-box', 'Window box', 'flowers sill planter trough front trailing outside', [0.9, 0.278, 0.425], { stands: 'wall', h: 0.65, tints: [{ name: 'Box', tone: '#46584c' }, { name: 'Flowers', tone: '#c2464f' }], above: [square(0.9, 0.22), ...clouds(along(9, 0.86, 0.035), 0.065)] }, moved([0, 0.05, 0.037], [
    ...trough(0.9, 0.22, 0.2, 't1', 0, -0.04),
    box([0.03, 0.06, 0.196], [-0.3, -0.02, -0.048], IRON, row(2, 0.6)),
    ...moved([0, 0, -0.035], planted(9, [0.8, 0.17], 0.2, 0.135, 't2')),
  ])),
  plant('pot-small', 'Pot, small, with flowers', 'terracotta clay plant herb windowsill step patio outside', [0.22, 0.226, 0.307], { tints: [{ name: 'Flowers', tone: '#d98b3a' }, { name: 'Pot', tone: TERRACOTTA }], above: [oval(0.11, 0.11, 20), cloud(0.095)] }, [
    ...pot(0.11, 0.19, 't2'),
    ...tuft(0.105, 0.2, 't1'),
  ]),
  plant('pot-medium', 'Pot, medium, with a shrub', 'terracotta clay plant bush patio terrace step outside', [0.51, 0.48, 0.809], { tints: [{ name: 'Leaves', tone: LEAF }, { name: 'Pot', tone: TERRACOTTA }, { name: 'Leaves in the shade', tone: SHADE }], ...symbol(0.24, 0.04) }, [
    ...pot(0.19, 0.34, 't2'),
    rod(0.162, 0.02, [0, 0.297, 0], SOIL),
    rod(0.02, 0.2, [0, 0.38, 0], BARK),
    ...crown(0.8, [1, 0.26, 0, 0.53, 0, 't3'], [6, 0.14, 0.13, 0.42, 0, 't3'], [6, 0.14, 0.16, 0.53, 28, 't1'], [4, 0.14, 0.12, 0.63, 0, 't1'], [2, 0.14, 0.05, 0.71, 40, 't1']),
  ]),
  plant('pot-large', 'Pot, large, with a spiky plant', 'glazed clay cordyline yucca palm patio terrace entrance outside', [0.839, 0.882, 1.46], { tints: [{ name: 'Leaves', tone: '#6d8a58' }, { name: 'Pot', tone: '#4f6473' }], above: [star(0.42, 12, 0.5), oval(0.27, 0.27, 16)] }, [
    lathe([[0, 0], [0.18, 0], [0.28, 0.2], [0.29, 0.36], [0.24, 0.5], [0.27, 0.54], [0.23, 0.54], [0.21, 0.5]], 't2'),
    rod(0.212, 0.02, [0, 0.495, 0], SOIL),
    rod(0.035, 0.34, [0, 0.66, 0], BARK),
    blade(0.42, 0.44, 0.025, 0, 't1', 10, 0.8),
    blade(0.58, 0.32, 0.025, 18, 't1', 10, 0.8),
    blade(0.66, 0.14, 0.024, 9, '#7f9b67', 8, 0.8),
  ]),
  plant('climbing-plant', 'Climbing plant on a wall', 'ivy wisteria clematis rose creeper vine trellis house front outside', [1.606, 0.232, 2.331], { stands: 'wall', h: 0, tints: [{ name: 'Leaves', tone: LEAF }, { name: 'Flowers', tone: '#9d8fc0' }, { name: 'Leaves in the light', tone: '#7b9a5c' }, { name: 'Leaves in the shade', tone: '#425e3b' }], above: [[[-0.79, -0.116], [0.79, -0.116], ...Array.from({ length: 15 }, (_, i): P2 => [0.77 - i * 0.11, i % 2 ? 0.114 : 0.03])]] }, moved([0.006, 0, 0.024], [
    bar(0.022, [-0.12, 0.002, -0.11], [-0.05, 1.1, -0.12], BARK, { top: 0.016 }),
    bar(0.018, [0.2, 0.002, -0.11], [0.35, 1.2, -0.12], BARK, { top: 0.012 }),
    // where it is thickest there is no wall to be seen through it
    ...[[0, 1.2, 0.62, 0.62, 20], [-0.3, 1.7, 0.6, 0.6, 50], [0.3, 1.7, 0.6, 0.6, 10], [0, 2, 0.7, 0.36, 5]].map(([x, y, w, h, t]) => box([w, h, 0.07], [x, y, -0.105], 't4', { turn: [0, 0, t] })),
    ...CLIMBS.map(([x, y], i) => cut(threeSided(0.38, i + 3), 0.02, [x, y, -0.035 + any(i + 9) * 0.03], i % 5 === 0 ? 't4' : i % 5 < 3 ? 't1' : 't3', { turn: [any(i + 20) * 50 - 32, any(i + 30) * 50 - 25, 0] })),
    ...[[-0.5, 1.2], [-0.2, 1.5], [0.16, 1.62], [0.48, 1.34], [0.62, 1.92], [0.26, 2.02], [-0.14, 2.06], [-0.54, 1.8], [0.12, 1.12]].map(([x, y], i) => box([0.1, 0.3, 0.09], [x, y - 0.12, 0.033], 't2', { r: 0.045, turn: [4, i * 20, i % 2 ? 4 : -4] })),
  ])),
  plant('log', 'Log', 'fallen tree trunk wood seat play habitat garden outside', [1.612, 0.4, 0.464], { tints: [{ name: 'Bark', tone: '#6b5847' }] }, [
    rod(0.2, 1.6, [0, 0.2, 0], 't1', { turn: [0, 0, 90], top: 0.17 }),
    rod(0.175, 1.612, [0, 0.2, 0], '#c7a877', { turn: [0, 0, 90], top: 0.147 }),
    rod(0.05, 0.16, [0.3, 0.37, 0.05], 't1', { turn: [15, 0, -20] }),
  ]),
  plant('tree-stump', 'Tree stump', 'felled trunk cut wood seat garden outside', [0.651, 0.652, 0.412], { top: true, tints: [{ name: 'Bark', tone: '#6b5847' }] }, moved([-0.014, 0, -0.025], [
    rod(0.21, 0.4, [0, 0.2, 0], 't1', { top: 0.19 }),
    // its roots go out from it like the feet of a stand
    ...[[0, 0.34, 0.1], [75, 0.3, 0.085], [140, 0.36, 0.11], [212, 0.32, 0.09], [285, 0.35, 0.1]].map(([a, out, w]) => cut([[0.1, 0], [out, 0], [out - 0.02, 0.035], [0.24, 0.1], [0.195, 0.3], [0.1, 0.3]], w, [0, 0, 0], 't1', { turn: [0, a, 0] })),
    rod(0.17, 0.012, [0, 0.4, 0], '#c7a877'),
    rod(0.12, 0.012, [0.01, 0.402, 0], '#b08f5f'),
    rod(0.105, 0.012, [0.01, 0.404, 0], '#c7a877'),
    rod(0.05, 0.012, [0.015, 0.406, 0], '#b08f5f'),
  ])),
  plant('rocks', 'Rocks', 'boulders stones rockery alpine garden landscape outside', [1.438, 1.093, 0.67], { tints: [{ name: 'Stone', tone: '#98948a' }] }, moved([-0.01, 0.035, -0.01], [
    box([0.86, 0.6, 0.66], [-0.24, 0.3, -0.12], 't1', { r: 0.17, turn: [4, 25, -5] }),
    box([0.6, 0.42, 0.5], [0.42, 0.21, 0], 't1', { r: 0.13, turn: [-5, 50, 4] }),
    box([0.4, 0.28, 0.34], [0.07, 0.117, 0.36], 't1', { r: 0.09, turn: [5, 15, 4] }),
    box([0.24, 0.17, 0.22], [0.5, 0.085, 0.36], 't1', { r: 0.06, turn: [3, 70, 5] }),
  ])),
])
