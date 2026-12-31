// Bars, booths, counters and steel benches for a café, a pub, a restaurant or a hotel.

import type { LibThing } from '../library'
import type { P2, Shape, V3 } from '../look3'
import { arc, bent, castors, lying, oblong, plan, side, times } from './office'
import { arc as swept, holed, oval, soft, square } from './outlines'
import { fronted } from './storage'
import { BLACK, BRASS, CHARCOAL, CHROME, CREAM, DARK_WOOD, GLASS, IRON, LIGHT_GREY, OAK, STAINLESS, STEEL, TAN, WALNUT, WHITE } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const bar = family('item', 'Café and bar', 'BAR')
const steel = family('item', 'Café and bar', 'SST')
const table = family('item', 'Tables and desks', 'TBL')
const bench = family('item', 'Seating', 'BEN')
const stool = family('item', 'Seating', 'STL')
const store = family('item', 'Storage', 'STG')
const trolley = family('item', 'Warehouse', 'TRL')

const FRONT = { name: 'Front', tone: '#5b4030' }
const TOP = { name: 'Top', tone: OAK }
const COVER = { name: 'Cover', tone: '#6f3f3a' }

/** A bar as long as you like: panels to the front with a rail for the feet, a shelf to serve from and a lower one to work on behind. */
const barFront = (w: number, panels: number): Shape[] => [
  // dark between the panels, but not to whoever stands behind it
  box([w - 0.05, 1.02, 0.02], [0, 0.53, 0.166], '#2a2019'),
  box([w - 0.06, 1.0, 0.012], [0, 0.53, 0.151], 't1'),
  box([(w - 0.14) / panels - 0.104, 0.752, 0.014], [0.07 - w / 2 + (w - 0.14) / panels / 2, 0.53, 0.181], 't1', { r: 0.004, ...row(panels, (w - 0.14) / panels) }),
  box([w - 0.06, 0.1, 0.016], [0, 0.09, 0.186], 't1', row(2, 0, 0.88)),
  box([0.08, 0.78, 0.016], [0.07 - w / 2, 0.53, 0.186], 't1', row(panels + 1, (w - 0.14) / panels)),
  side([[-0.36, 0], [0.19, 0], [0.19, 1.045], [-0.07, 1.045], [-0.07, 0.86], [-0.36, 0.86]], 0.03, [0.015 - w / 2, 0, 0], 't1', row(2, w - 0.03)),
  box([w, 0.05, 0.45], [0, 1.065, 0.135], 't2', { r: 0.012 }),
  box([w - 0.06, 0.03, 0.3], [0, 0.875, -0.21], STAINLESS),
  box([w - 0.06, 0.02, 0.48], [0, 0.49, -0.09], 't1', row(2, 0, -0.39)),
  rod(0.022, w - 0.1, [0, 0.2, 0.32], BRASS, { turn: [0, 0, 90] }),
  box([0.026, 0.026, 0.15], [0.2 - w / 2, 0.2, 0.245], BRASS, row(3, w / 2 - 0.2)),
]

/** Bottles in a row: how many, how far apart, and where the first one stands. */
const bottles = (tone: string, n: number, step: number, at: V3) => lathe([[0.037, 0], [0.037, 0.17], [0.014, 0.215], [0.014, 0.29], [0, 0.29]], tone, { at, ...row(n, step) })

const banquette = (w: number) =>
  bench(`banquette-${w * 1000}`, `Banquette seat, ${w * 1000} wide`, 'restaurant cafe pub booth fixed padded upholstered fluted wall sofa', [w, 0.62, 1.05], { tints: [COVER, { name: 'Base', tone: '#3d2c22' }] }, [
    box([w - 0.03, 0.1, 0.44], [0, 0.05, -0.05], BLACK),
    box([w, 0.24, 0.5], [0, 0.22, -0.03], 't2', { r: 0.004 }),
    box([w - 0.01, 0.13, 0.56], [0, 0.4, 0.03], 't1', { r: 0.035 }),
    box([w, 0.71, 0.05], [0, 0.695, -0.285], 't2', { r: 0.004 }),
    // the back is padded in upright rolls
    box([w / Math.round(w / 0.15), 0.6, 0.09], [w / Math.round(w / 0.15) / 2 - w / 2, 0.735, -0.23], 't1', { r: 0.034, ...row(Math.round(w / 0.15), w / Math.round(w / 0.15)) }),
  ])

/** The café's round table: a thin top on a post, with four flat feet. */
const cafeTable = (r: number, top = 't1', base = 't2'): Shape[] => [
  lathe([[0, 0.716], [r - 0.012, 0.716], [r, 0.726], [r, 0.734], [r - 0.006, 0.74], [0, 0.74]], top),
  rod(0.026, 0.7, [0, 0.366, 0], base),
  box([0.05, 0.022, r * 0.78], [0, 0.011, r * 0.39], base, { r: 0.006, ...ring(4) }),
  rod(0.05, 0.03, [0, 0.03, 0], base),
  box([0.03, 0.02, 0.36], [0, 0.708, 0], base, ring(2)),
]

/** A café chair where you want it, looking along so many degrees round from the right: what a table is laid with. */
const cafeChair = (x: number, z: number, deg: number): Shape[] => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
  const on = (a: number, y: number, b: number): V3 => [x + a * c + b * s, y, z - a * s + b * c]
  const more = { turn: [0, deg, 0] as V3, ...row(2, 0.36 * s, 0, 0.36 * c) }
  return [
    box([0.4, 0.028, 0.4], on(0, 0.452, 0), 't1', { r: 0.012, turn: [0, deg, 0] }),
    box([0.39, 0.19, 0.018], on(-0.21, 0.735, 0), 't1', { r: 0.008, turn: [-8, deg + 90, 0] }),
    cut(bent([[0.18, 0.001], [0.155, 0.44]], 0.022), 0.022, on(0, 0, -0.18), 't2', more),
    cut(bent([[-0.215, 0.001], [-0.175, 0.44], [-0.24, 0.835]], 0.022), 0.022, on(0, 0, -0.18), 't2', more),
  ]
}

const steelBench = (w: number) =>
  steel(`steel-bench-${w * 1000}`, `Steel bench, ${w * 1000} wide`, 'commercial kitchen catering prep worktop table stainless undershelf splashback', [w, 0.65, 1], { top: true }, [
    box([w, 0.04, 0.65], [0, 0.88, 0], STAINLESS, { r: 0.008 }),
    box([w, 0.11, 0.018], [0, 0.945, -0.316], STAINLESS, { r: 0.004 }),
    box([0.04, 0.82, 0.04], [0.04 - w / 2, 0.45, 0.275], CHROME, four(w - 0.08, -0.53)),
    box([0.044, 0.05, 0.044], [0.04 - w / 2, 0.025, 0.275], BLACK, { r: 0.012, ...four(w - 0.08, -0.53) }),
    box([w - 0.05, 0.03, 0.56], [0, 0.23, 0.01], '#9ea4a8', { r: 0.004 }),
    box([w - 0.1, 0.05, 0.02], [0, 0.84, 0.27], '#9ea4a8'),
  ])

/** The neck of a tap, [forward, up]: up from its foot, over in half a circle so far across, and a little way down again. There are enough points on it for it to look like a pipe. */
export const neck = (z: number, foot: number, up: number, out: number): P2[] => [[z, foot], ...swept(z + out / 2, up, out / 2, 180, 0, 9), [z + out, up - 0.05]]

/** A sink of steel: a sheet with bowls let into it on the left, and a ribbed drainer on the right. */
const steelSink = (id: string, name: string, w: number, bowls: 1 | 2) => {
  const at = 0.3 - w / 2 // the middle of the first bowl, and the next is 540 on
  const dry = bowls * 0.54 - w / 2 // where the drainer starts: at the side of the last bowl
  const each = bowls > 1 ? row(bowls, 0.54) : {}
  const tap = at + (bowls - 1) * 0.27
  const ribs = Math.floor((w / 2 - dry - 0.15) / 0.1)
  // an outline can only have so many points, so where there are two bowls their corners are plainer
  const holes = Array.from({ length: bowls }, (_, i) => soft(0.48, 0.4, bowls > 1 ? 0.04 : 0.05, bowls > 1 ? 2 : 3, at + i * 0.54, 0.02))
  const above = plan([
    square(w, 0.65),
    ...holes,
    ...holes.map((_, i) => oval(0.03, 0.03, 8, at + i * 0.54, 0.02)),
    ...Array.from({ length: ribs }, (_, i) => square(0.012, 0.4, dry + 0.14 + i * 0.1, 0.02)),
    square(0.024, 0.2, tap, -0.165),
  ])
  return steel(id, name, `commercial kitchen catering ${bowls > 1 ? 'double' : 'single'} washing up pot wash basin stainless tap scullery`, [w, 0.65, 1.192], { solid: true, above }, [
    lying(holes.reduce((sheet, hole) => holed(sheet, hole, [tap, -0.325]), square(w, 0.65)), 0.04, 0.88, STAINLESS),
    cut([[-0.012, 0], [0.012, 0], [0, 0.006]], 0.4, [dry + 0.14, 0.9, 0.02], CHROME, row(ribs, 0.1)),
    // each bowl: its sides in one piece and a floor, darker as they go down
    lying(holed(soft(0.504, 0.424, 0.03, 2, at, 0.02), soft(0.484, 0.404, 0.028, 2, at, 0.02)), 0.266, 0.731, '#9ea4a8', each),
    lying(soft(0.49, 0.41, 0.028, 2, at, 0.02), 0.012, 0.61, '#868c91', each),
    rod(0.03, 0.01, [at, 0.619, 0.02], IRON, each),
    rod(0.025, 0.36, [at, 0.42, 0.02], LIGHT_GREY, each),
    box([w, 0.11, 0.018], [0, 0.945, -0.316], STAINLESS, { r: 0.004 }),
    box([0.04, 0.82, 0.04], [0.04 - w / 2, 0.45, 0.275], CHROME, four(w - 0.08, -0.53)),
    box([0.044, 0.05, 0.044], [0.04 - w / 2, 0.025, 0.275], BLACK, { r: 0.012, ...four(w - 0.08, -0.53) }),
    box([w - 0.1, 0.03, 0.03], [0, 0.2, -0.255], CHROME),
    box([0.03, 0.03, 0.5], [0.04 - w / 2, 0.2, 0.01], CHROME, row(2, w - 0.08)),
    side(bent(neck(-0.265, 0.9, 1.08, 0.2), 0.024), 0.024, [tap, 0, 0], CHROME),
    box([0.024, 0.014, 0.09], [tap - 0.08, 0.95, -0.24], CHROME, { r: 0.004, ...row(2, 0.16) }),
    box([0.032, 0.05, 0.032], [tap - 0.08, 0.92, -0.265], CHROME, { r: 0.01, ...row(2, 0.16) }),
  ])
}

/** A steel barrel with a band of colour round it, which is how they are told apart. */
const keg = (x: number, y: number, tone: string): Shape[] => [
  lathe([[0.186, 0], [0.186, 0.05], [0.204, 0.09], [0.204, 0.43], [0.186, 0.47], [0.186, 0.52], [0.17, 0.52], [0.17, 0.48], [0, 0.48]], CHROME, { at: [x, y, 0] }),
  rod(0.207, 0.05, [x, y + 0.35, 0], tone),
  rod(0.03, 0.02, [x, y + 0.48, 0], STEEL),
]

export const BAR: LibThing[] = [
  // ───────────────────────── The bar ─────────────────────────
  bar('bar-counter', 'Bar counter', 'pub serving wood panelled foot rail drinks hotel club', [2.4, 0.72, 1.09], { solid: true, top: true, tints: [FRONT, TOP] }, barFront(2.4, 5)),
  bar('bar-counter-pumps', 'Bar counter with three hand pumps', 'pub beer ale lager font taps pulls serving wood panelled foot rail', [2.4, 0.72, 1.53], { solid: true, top: true, tints: [FRONT, TOP] }, [
    ...barFront(2.4, 5),
    // each has a brass foot, a long handle, a badge for whoever is buying and a spout for whoever is pouring
    lathe([[0.045, 1.088], [0.045, 1.104], [0.024, 1.13], [0.018, 1.22], [0, 1.23]], BRASS, { at: [-0.32, 0, 0.02], ...row(3, 0.32) }),
    lathe([[0.012, 1.22], [0.017, 1.34], [0.026, 1.46], [0.018, 1.52], [0, 1.53]], BLACK, { at: [-0.32, 0, 0.02], ...row(3, 0.32) }),
    ...(['#b63a32', '#d2a645', '#2f5f9e'] as const).map((tone, i) => cut([[-0.05, 0], [0.05, 0], [0.058, 0.06], [0.03, 0.12], [-0.03, 0.12], [-0.058, 0.06]], 0.008, [i * 0.32 - 0.32, 1.13, 0.048], tone)),
    side(bent([[0.02, 1.17], [-0.1, 1.17], [-0.13, 1.13], [-0.13, 1.0]], 0.016), 0.016, [-0.32, 0, 0], BRASS, row(3, 0.32)),
    box([0.9, 0.02, 0.2], [0, 0.898, -0.17], CHARCOAL, { r: 0.004 }),
  ]),
  bar('bar-corner', 'Bar counter, corner', 'pub serving wood panelled foot rail curved round end', [1.05, 1.05, 1.09], { solid: true, top: true, tints: [FRONT, TOP] }, [
    // to go at the right-hand end of a straight one: the same bar, turned round a corner
    lying([[-0.525, 0.525], [0.225, 0.525], ...arc(0.3, 18, 72, 3, [0.225, 0.225]), [0.525, 0.225], [0.525, -0.525], [0.075, -0.525], [0.075, 0.075], [-0.525, 0.075]], 0.05, 1.065, 't2'),
    lying([[-0.525, 0.12], [0.12, 0.12], [0.12, -0.525], [-0.185, -0.525], [-0.185, -0.185], [-0.525, -0.185]], 0.03, 0.875, STAINLESS),
    lying(bent([[-0.51, 0.331], [0.185, 0.331], ...arc(0.146, 30, 60, 1, [0.185, 0.185]), [0.331, 0.185], [0.331, -0.51]], 0.02), 1.02, 0.53, '#2a2019'),
    lying(bent([[-0.51, 0.317], [0.185, 0.317], ...arc(0.132, 30, 60, 1, [0.185, 0.185]), [0.317, 0.185], [0.317, -0.51]], 0.012), 1.0, 0.53, 't1'),
    lying(bent([[-0.426, 0.345], [0.04, 0.345]], 0.016), 0.752, 0.53, 't1'),
    lying(bent([[0.345, 0.04], [0.345, -0.426]], 0.016), 0.752, 0.53, 't1'),
    lying(bent([[0.144, 0.345], [0.185, 0.345], ...arc(0.16, 30, 60, 1, [0.185, 0.185]), [0.345, 0.185], [0.345, 0.144]], 0.016), 0.752, 0.53, 't1'),
    lying(bent([[-0.525, 0.351], [0.185, 0.351], ...arc(0.166, 30, 60, 1, [0.185, 0.185]), [0.351, 0.185], [0.351, -0.525]], 0.016), 0.1, 0.09, 't1', row(2, 0, 0.88)),
    box([0.08, 0.78, 0.016], [-0.48, 0.53, 0.351], 't1', row(2, 0.58)),
    box([0.016, 0.78, 0.08], [0.351, 0.53, -0.48], 't1', row(2, 0, 0, 0.58)),
    side([[-0.195, 0], [0.355, 0], [0.355, 1.045], [0.095, 1.045], [0.095, 0.86], [-0.195, 0.86]], 0.03, [-0.506, 0, 0], 't1'),
    cut([[-0.195, 0], [0.355, 0], [0.355, 1.045], [0.095, 1.045], [0.095, 0.86], [-0.195, 0.86]], 0.03, [0, 0, -0.506], 't1'),
    lying([[-0.5, 0.32], [0.19, 0.32], [0.275, 0.275], [0.32, 0.19], [0.32, -0.5], [-0.17, -0.5], [-0.17, -0.17], [-0.5, -0.17]], 0.02, 0.49, 't1', row(2, 0, -0.39)),
    lying(bent([[-0.5, 0.485], [0.2, 0.485], ...arc(0.285, 30, 60, 1, [0.2, 0.2]), [0.485, 0.2], [0.485, -0.5]], 0.036), 0.036, 0.2, BRASS),
    box([0.026, 0.026, 0.15], [-0.2, 0.2, 0.41], BRASS),
    box([0.15, 0.026, 0.026], [0.41, 0.2, -0.2], BRASS),
  ]),
  bar('back-bar', 'Back bar', 'bottles pub spirits wine shelves mirror optics display cupboards drinks', [2.4, 0.5, 2.2], { solid: true, tints: [FRONT, { name: 'Top', tone: '#3a2a20' }], above: plan([...fronted(2.4, 0.5, 4), oblong(0, -0.13, 2.3, 0.2), ...[-1.03, -0.88, -0.73, -0.52, -0.39, -0.26, 0.15, 0.3, 0.45, 0.72, 0.87, 1.02].map((x) => oval(0.037, 0.037, 8, x, -0.13))]) }, [
    box([2.4, 0.88, 0.45], [0, 0.44, -0.015], 't1', { r: 0.004 }),
    box([2.376, 0.85, 0.006], [0, 0.44, 0.211], '#2a2019'),
    box([0.574, 0.79, 0.018], [-0.8775, 0.475, 0.222], 't1', { r: 0.004, ...row(4, 0.585) }),
    box([0.44, 0.62, 0.008], [-0.8775, 0.475, 0.2335], 't1', { r: 0.003, ...row(4, 0.585) }),
    rod(0.012, 0.024, [-0.63, 0.76, 0.238], BRASS, { turn: [90, 0, 0], ...row(4, 0.585) }),
    box([2.4, 0.04, 0.5], [0, 0.9, 0], 't2', { r: 0.006 }),
    box([0.05, 1.18, 0.24], [-1.175, 1.51, -0.12], 't1', row(3, 1.175)),
    box([2.3, 1.18, 0.016], [0, 1.51, -0.228], '#b7c4ca'),
    box([2.39, 1.18, 0.01], [0, 1.51, -0.243], 't1'),
    box([1.125, 0.024, 0.2], [-0.5875, 1.3, -0.13], 't1', times(row(2, 1.175), row(2, 0, 0.36))),
    box([2.4, 0.1, 0.3], [0, 2.15, -0.1], 't1', { r: 0.008 }),
    bottles('#4d6b47', 3, 0.15, [-1.03, 0.92, -0.09]),
    bottles('#b98a4a', 4, 0.13, [-0.52, 0.92, -0.09]),
    bottles('#d7dfe0', 3, 0.15, [0.15, 0.92, -0.09]),
    bottles('#3a2b22', 3, 0.15, [0.72, 0.92, -0.09]),
    bottles('#8c3b34', 3, 0.14, [-1.04, 1.312, -0.13]),
    bottles('#c7a45a', 3, 0.14, [0.14, 1.312, -0.13]),
    bottles('#5e7f91', 3, 0.14, [-0.44, 1.312, -0.13]),
    bottles('#6b4a30', 3, 0.14, [0.76, 1.312, -0.13]),
    // glasses, on the top shelf
    lathe([[0.03, 0], [0.04, 0.13], [0, 0.12]], '#cbd6da', { at: [-0.95, 1.672, -0.13], ...times(row(4, 0.21), row(2, 1.17)) }),
  ]),
  // ───────────────────────── Places to sit ─────────────────────────
  bench('booth', 'Booth for four', 'restaurant diner cafe pub two benches table fixed padded', [1.86, 1.2, 1.15], { tints: [COVER, { name: 'Wood', tone: WALNUT }] }, [
    box([0.52, 0.38, 1.16], [-0.62, 0.19, 0], 't2', { r: 0.004, ...row(2, 1.24) }),
    box([0.56, 0.12, 1.18], [-0.58, 0.43, 0], 't1', { r: 0.035, ...row(2, 1.16) }),
    box([0.05, 1.15, 1.2], [-0.905, 0.575, 0], 't2', { r: 0.004, ...row(2, 1.81) }),
    box([0.09, 0.64, 0.196], [-0.84, 0.81, -0.49], 't1', { r: 0.034, ...times(row(6, 0, 0, 0.196), row(2, 1.68)) }),
    box([0.66, 0.036, 1.1], [0, 0.742, 0], 't2', { r: 0.008 }),
    box([0.09, 0.71, 0.09], [0, 0.37, 0], IRON),
    box([0.46, 0.024, 0.6], [0, 0.012, 0], IRON, { r: 0.006 }),
  ]),
  banquette(1.2),
  banquette(1.8),

  bench('settle', 'Settle, high-backed bench', 'pub oak pew wooden seat country inn hall traditional', [1.3, 0.56, 1.2], { tints: [{ name: 'Wood', tone: '#6b4a31' }, { name: 'Dark wood', tone: '#4e3523' }] }, [
    side([[-0.27, 0], [0.24, 0], [0.24, 0.42], [0.28, 0.5], [0.28, 0.66], [0.02, 0.66], [-0.12, 0.86], [-0.18, 1.2], [-0.28, 1.2]], 0.045, [-0.6275, 0, 0], 't1', row(2, 1.255)),
    box([1.21, 0.04, 0.46], [0, 0.42, 0.02], 't1', { r: 0.008 }),
    box([1.21, 0.36, 0.022], [0, 0.23, 0.215], 't1'),
    box([1.21, 0.72, 0.02], [0, 0.79, -0.2], 't2', { turn: [-3, 0, 0] }),
    box([0.265, 0.6, 0.016], [-0.45, 0.8, -0.183], 't1', { r: 0.005, turn: [-3, 0, 0], ...row(4, 0.3) }),
    box([1.21, 0.07, 0.05], [0, 1.16, -0.22], 't1', { r: 0.008 }),
  ]),
  stool('stool-low-padded', 'Stool, low and padded', 'pub cafe pouffe footstool round upholstered short', [0.42, 0.42, 0.46], { tints: [COVER, { name: 'Legs', tone: WALNUT }] }, [
    lathe([[0, 0.3], [0.2, 0.3], [0.21, 0.33], [0.21, 0.42], [0.18, 0.455], [0, 0.46]], 't1'),
    rod(0.19, 0.05, [0, 0.29, 0], 't2'),
    rod(0.018, 0.27, [-0.115, 0.135, 0.115], 't2', { top: 0.026, ...four(0.23, -0.23) }),
  ]),
  // ───────────────────────── Tables ─────────────────────────
  table('pub-table', 'Pub table, round, iron foot', 'cast bar beer cafe traditional', [0.7, 0.7, 0.75], { top: true, tints: [{ name: 'Top', tone: '#7a5236' }, { name: 'Foot', tone: IRON }] }, [
    lathe([[0, 0], [0.22, 0], [0.22, 0.02], [0.08, 0.07], [0.036, 0.13], [0.036, 0.3], [0.055, 0.34], [0.036, 0.38], [0.036, 0.64], [0.12, 0.7], [0.12, 0.72]], 't2'),
    lathe([[0, 0.715], [0.33, 0.715], [0.35, 0.728], [0.35, 0.742], [0.34, 0.75], [0, 0.75]], 't1'),
  ]),
  table('pub-table-long', 'Pub table, long, iron feet', 'cast bar beer rectangular four traditional', [1.2, 0.7, 0.75], { top: true, tints: [{ name: 'Top', tone: '#7a5236' }, { name: 'Feet', tone: IRON }] }, [
    box([1.2, 0.036, 0.7], [0, 0.732, 0], 't1', { r: 0.008 }),
    side([[-0.27, 0], [-0.2, 0], [-0.1, 0.07], [0.1, 0.07], [0.2, 0], [0.27, 0], [0.27, 0.035], [0.06, 0.14], [-0.06, 0.14], [-0.27, 0.035]], 0.05, [-0.38, 0, 0], 't2', row(2, 0.76)),
    lathe([[0.036, 0.13], [0.036, 0.3], [0.056, 0.34], [0.036, 0.38], [0.036, 0.6], [0.09, 0.66]], 't2', { at: [-0.38, 0, 0], ...row(2, 0.76) }),
    box([0.06, 0.055, 0.5], [-0.38, 0.687, 0], 't2', { r: 0.008, ...row(2, 0.76) }),
    box([0.72, 0.03, 0.02], [0, 0.34, 0], 't2'),
  ]),
  table('cafe-table', 'Café table, round', 'cafe bistro coffee small restaurant marble', [0.6, 0.6, 0.74], { top: true, tints: [{ name: 'Top', tone: '#e6e2da' }, { name: 'Base', tone: BLACK }] }, cafeTable(0.3)),
  table('cafe-set-2', 'Café table and two chairs', 'cafe bistro coffee restaurant set dining seats', [1.662, 0.6, 0.837], { tints: [{ name: 'Chairs', tone: OAK }, { name: 'Frames', tone: BLACK }, { name: 'Top', tone: '#e6e2da' }] }, [
    ...cafeTable(0.3, 't3', 't2'),
    ...cafeChair(-0.58, 0, -360),
    ...cafeChair(0.58, 0, 180),
  ]),
  table('cafe-set-4', 'Café table and four chairs', 'cafe bistro coffee restaurant canteen set dining square seats', [1.822, 1.822, 0.837], { tints: [{ name: 'Wood', tone: OAK }, { name: 'Frames', tone: BLACK }] }, [
    box([0.76, 0.026, 0.76], [0, 0.727, 0], 't1', { r: 0.008 }),
    ...cafeTable(0.3, 't1', 't2').slice(1),
    ...[-360, 90, 180, 270].flatMap((deg) => cafeChair(-0.66 * Math.cos((deg * Math.PI) / 180), 0.66 * Math.sin((deg * Math.PI) / 180), deg)),
  ]),
  table('poseur-table', 'Poseur table, to stand at', 'high tall bar round party wedding exhibition cocktail', [0.6, 0.6, 1.1], { top: true, tints: [{ name: 'Top', tone: WHITE }, { name: 'Base', tone: CHROME }] }, [
    rod(0.3, 0.026, [0, 1.087, 0], 't1'),
    rod(0.03, 1.05, [0, 0.55, 0], 't2'),
    lathe([[0, 0], [0.22, 0], [0.22, 0.012], [0.05, 0.034], [0.03, 0.06]], 't2'),
    rod(0.13, 0.014, [0, 1.068, 0], CHARCOAL),
  ]),
  table('high-table', 'High table with four stools', 'bar breakfast standing tall communal pub cafe', [1.4, 1.24, 1.05], { tints: [{ name: 'Wood', tone: OAK }, { name: 'Frame', tone: IRON }] }, [
    box([1.4, 0.05, 0.7], [0, 1.025, 0], 't1', { r: 0.008 }),
    side(bent([[-0.29, 0.001], [-0.25, 0.985], [0.25, 0.985], [0.29, 0.001]], 0.04), 0.05, [-0.6, 0, 0], 't2', row(2, 1.2)),
    box([1.18, 0.03, 0.03], [0, 0.2, 0], 't2'),
    box([0.03, 0.03, 0.55], [-0.6, 0.2, 0], 't2', row(2, 1.2)),
    // the stools: a seat, two bent legs and a rail to put a foot on
    box([0.36, 0.04, 0.3], [-0.32, 0.74, 0.47], 't1', { r: 0.014, ...four(0.64, -0.94) }),
    cut(bent([[-0.17, 0.001], [-0.13, 0.715], [0.13, 0.715], [0.17, 0.001]], 0.022), 0.022, [-0.32, 0, 0.34], 't2', times(row(2, 0, 0, 0.26), four(0.64, -0.94))),
    box([0.3, 0.02, 0.02], [-0.32, 0.26, 0.6], 't2', four(0.64, -1.2)),
  ]),
  table('barrel-table', 'Barrel table', 'pub garden beer whisky cask oak high standing', [0.76, 0.76, 1.0], { top: true, tints: [{ name: 'Wood', tone: '#8a6242' }], above: plan([oval(0.38, 0.38, 24), oval(0.325, 0.325, 20), oblong(-0.11, 0, 0.004, 0.6), oblong(0.11, 0, 0.004, 0.6)]) }, [
    lathe([[0, 0], [0.25, 0], [0.305, 0.22], [0.325, 0.48], [0.305, 0.74], [0.25, 0.965]], 't1'),
    rod(0.262, 0.045, [0, 0.03, 0], IRON, { top: 0.273 }),
    rod(0.31, 0.045, [0, 0.24, 0], IRON, { top: 0.314 }),
    rod(0.314, 0.045, [0, 0.72, 0], IRON, { top: 0.31 }),
    rod(0.277, 0.045, [0, 0.92, 0], IRON, { top: 0.267 }),
    rod(0.38, 0.036, [0, 0.982, 0], 't1'),
  ]),

  // ───────────────────────── Serving ─────────────────────────
  bar('buffet-counter', 'Buffet counter with a guard', 'self service hot food carvery canteen salad restaurant sneeze serve', [1.8, 0.922, 1.394], { solid: true, tints: [{ name: 'Front', tone: '#8a6242' }] }, [
    box([1.7, 0.09, 0.56], [0, 0.045, -0.1], IRON),
    box([1.76, 0.76, 0.66], [0, 0.47, -0.1], 't1', { r: 0.004 }),
    box([0.008, 0.72, 0.006], [-0.704, 0.47, 0.231], '#45382f', row(5, 0.352)),
    box([1.8, 0.04, 0.72], [0, 0.87, -0.1], STAINLESS, { r: 0.006 }),
    // the food, in four pans that are let in
    box([0.4, 0.014, 0.5], [-0.63, 0.893, -0.13], CHROME, { r: 0.005, ...row(4, 0.42) }),
    ...(['#c98a3c', '#6f8d45', '#b5523a', '#dcc68a'] as const).map((tone, i) => box([0.35, 0.03, 0.45], [i * 0.42 - 0.63, 0.905, -0.13], tone, { r: 0.012 })),
    box([0.09, 0.05, 0.08], [-0.7, 0.925, -0.02], '#b4762f', { r: 0.02, ...times(row(2, 0.14), row(3, 0, 0, -0.12)) }),
    box([0.11, 0.05, 0.1], [-0.28, 0.925, -0.04], '#88a552', { r: 0.024, ...times(row(2, 0.14), row(2, 0, 0, -0.17)) }),
    box([0.08, 0.05, 0.08], [0.14, 0.925, -0.02], '#c8694a', { r: 0.022, ...times(row(2, 0.14), row(3, 0, 0, -0.12)) }),
    // the guard: two bent posts, and the glass shelf that they carry
    side(bent([[-0.24, 0.88], [-0.24, 1.18], [-0.12, 1.37], [0.12, 1.37]], 0.022), 0.022, [-0.86, 0, 0], CHROME, row(2, 1.72)),
    box([1.76, 0.01, 0.34], [0, 1.387, -0.03], GLASS, { r: 0.003 }),
    box([1.76, 0.018, 0.012], [0, 1.385, 0.146], CHROME),
    // where a tray slides along
    rod(0.012, 1.78, [0, 0.82, 0.3], CHROME, { turn: [0, 0, 90], ...row(3, 0, 0, 0.075) }),
    box([0.02, 0.016, 0.24], [-0.7, 0.802, 0.34], CHROME, row(3, 0.7)),
  ]),
  bar('coffee-counter', 'Coffee counter with a cake cabinet', 'cafe shop takeaway barista display pastries cups serve', [2, 0.72, 1.428], { solid: true, tints: [{ name: 'Front', tone: '#46584c' }, TOP] }, [
    box([1.9, 0.09, 0.56], [0, 0.045, -0.02], IRON),
    box([1.96, 0.83, 0.62], [0, 0.505, -0.03], 't1'),
    box([1.95, 0.81, 0.004], [0, 0.5, 0.281], '#27322b'),
    box([0.241, 0.81, 0.018], [-0.857, 0.5, 0.287], 't1', { r: 0.004, ...row(8, 0.245) }),
    // cupboards on the side of whoever serves
    box([1.95, 0.81, 0.004], [0, 0.5, -0.341], '#27322b'),
    box([0.64, 0.81, 0.012], [-0.65, 0.5, -0.346], 't1', { r: 0.004, ...row(3, 0.65) }),
    box([0.16, 0.014, 0.012], [-0.65, 0.84, -0.353], CHROME, { r: 0.003, ...row(3, 0.65) }),
    box([2, 0.045, 0.72], [0, 0.9425, 0], 't2', { r: 0.008 }),
    // the cabinet: its glass is not seen, only its edges
    box([0.88, 0.03, 0.46], [-0.5, 0.98, 0.04], CHROME, { r: 0.004 }),
    box([0.014, 0.42, 0.014], [-0.932, 1.2, 0.262], CHROME, four(0.864, -0.444)),
    box([0.88, 0.02, 0.46], [-0.5, 1.418, 0.04], 't2', { r: 0.004 }),
    box([0.852, 0.008, 0.43], [-0.5, 1.2, 0.03], GLASS),
    lathe([[0, 0], [0.1, 0], [0.1, 0.075], [0.07, 0.085], [0, 0.085]], '#6b4230', { at: [-0.75, 0.995, 0.05] }),
    lathe([[0, 0], [0.1, 0], [0.1, 0.07], [0.07, 0.08], [0, 0.08]], '#ecdcc0', { at: [-0.5, 0.995, 0.05] }),
    lathe([[0, 0], [0.1, 0], [0.1, 0.06], [0, 0.065]], '#b5523a', { at: [-0.25, 0.995, 0.05] }),
    box([0.11, 0.055, 0.075], [-0.84, 1.23, 0.13], '#c78b45', { r: 0.022, ...times(row(3, 0.13), row(2, 0, 0, -0.16)) }),
    box([0.075, 0.07, 0.075], [-0.42, 1.237, 0.13], '#7a4a34', { r: 0.02, ...times(row(3, 0.12), row(2, 0, 0, -0.16)) }),
    // cups in piles, and a jar of biscuits
    lathe([[0.024, 0], [0.04, 0.12], [0.034, 0.135], [0.04, 0.21], [0.036, 0.22], [0, 0.22]], WHITE, { at: [0.2, 0.965, 0.1], ...row(3, 0.1) }),
    lathe([[0, 0], [0.075, 0], [0.075, 0.14], [0.055, 0.16], [0, 0.16]], '#c99b5f', { at: [0.66, 0.965, 0.08] }),
    lathe([[0, 0.16], [0.06, 0.16], [0.06, 0.185], [0.015, 0.195], [0.015, 0.22], [0, 0.22]], CHARCOAL, { at: [0.66, 0.965, 0.08] }),
    box([0.2, 0.13, 0.012], [0.86, 1.028, 0.16], BLACK, { turn: [-12, 0, 0] }),
    box([0.13, 0.02, 0.004], [0.86, 1.04, 0.165], CREAM, { turn: [-12, 0, 0], ...row(2, 0, -0.035, 0.0075) }),
  ]),
  bar('pub-sign', 'Pub sign on a post', 'inn hanging swinging board tavern outside car park rising sun', [1.12, 0.4, 4], { tints: [{ name: 'Wood', tone: '#2f3431' }, { name: 'Picture', tone: '#6f93a8' }] }, [
    box([0.4, 0.12, 0.4], [-0.36, 0.06, 0], '#8b8d8c', { r: 0.01 }),
    box([0.12, 3.8, 0.12], [-0.36, 2, 0], 't1', { r: 0.012 }),
    box([0.17, 0.05, 0.17], [-0.36, 3.92, 0], 't1', { r: 0.012 }),
    ball([0.09, 0.09, 0.09], [-0.36, 3.955, 0], BRASS),
    box([1.0, 0.07, 0.07], [0.06, 3.72, 0], 't1', { r: 0.008 }),
    box([0.05, 0.52, 0.05], [-0.14, 3.5, 0], 't1', { turn: [0, 0, -45] }),
    box([0.012, 0.09, 0.012], [-0.06, 3.65, 0], IRON, row(2, 0.44)),
    // the board, painted the same on both sides
    box([0.7, 0.96, 0.05], [0.16, 3.13, 0], 't1', { r: 0.008 }),
    box([0.6, 0.86, 0.058], [0.16, 3.13, 0], 't2'),
    rod(0.13, 0.066, [0.16, 3.2, 0], '#e0b03a', { turn: [90, 0, 0] }),
    ...[-72, -48, -24, 0, 24, 48, 72].map((a) => box([0.022, 0.12, 0.064], [0.16 - 0.22 * Math.sin((a * Math.PI) / 180), 3.2 + 0.22 * Math.cos((a * Math.PI) / 180), 0], '#e0b03a', { turn: [0, 0, a || 180] })),
    cut([[-0.136, 2.89], [-0.136, 3.12], [0, 3.2], [0.14, 3.13], [0.28, 3.19], [0.456, 3.1], [0.456, 2.89]], 0.07, [0, 0, 0], '#4d6a4b'),
    box([0.588, 0.2, 0.074], [0.16, 2.804, 0], '#8a3330'),
    box([0.42, 0.045, 0.08], [0.16, 2.804, 0], CREAM),
  ]),
  bar('menu-board', 'Menu board for a wall', 'chalkboard blackboard price list cafe takeaway restaurant sign specials', [1.2, 0.034, 0.8], { stands: 'wall', h: 1.6, tints: [{ name: 'Frame', tone: OAK }] }, [
    box([1.2, 0.8, 0.024], [0, 0.4, -0.005], 't1', { r: 0.004 }),
    box([1.13, 0.73, 0.01], [0, 0.4, 0.006], '#2b3230'),
    box([0.5, 0.06, 0.004], [0, 0.68, 0.012], CREAM),
    box([0.3, 0.004, 0.004], [-0.27, 0.6, 0.012], '#d2a645', row(2, 0.54)),
    box([0.004, 0.44, 0.004], [0, 0.35, 0.012], '#8b908c'),
    ...[0.34, 0.27, 0.36, 0.3, 0.33].map((w, i) => box([w, 0.02, 0.004], [w / 2 - 0.5, 0.54 - i * 0.085, 0.012], WHITE, row(2, 0.54))),
    box([0.045, 0.02, 0.004], [-0.06, 0.54, 0.012], '#d2a645', times(row(5, 0, -0.085), row(2, 0.54))),
    box([0.03, 0.03, 0.006], [0.45, 0.1, 0.014], '#b5523a', { r: 0.002, turn: [0, 0, 45] }),
  ]),
  table('host-stand', "Host's stand", 'restaurant hotel greeter reception lectern podium bookings welcome desk', [0.56, 0.44, 1.158], { tints: [{ name: 'Wood', tone: WALNUT }, { name: 'Dark wood', tone: '#4b3324' }], above: plan([oblong(0, 0, 0.56, 0.44), oblong(-0.07, 0, 0.14, 0.18), oblong(0.07, 0, 0.14, 0.18), oblong(0, 0.208, 0.476, 0.024)]) }, [
    box([0.48, 0.05, 0.36], [0, 0.025, 0], IRON),
    side([[-0.18, 0.05], [0.18, 0.05], [0.18, 1.12], [-0.18, 1.0]], 0.022, [-0.249, 0, 0], 't1', row(2, 0.498)),
    box([0.476, 1.068, 0.02], [0, 0.583, 0.166], 't2'),
    box([0.1, 1.0, 0.014], [-0.184, 0.58, 0.18], 't1', { r: 0.004, ...row(4, 0.1227) }),
    box([0.56, 0.024, 0.46], [0, 1.076, 0], 't1', { r: 0.006, turn: [-18.4, 0, 0] }),
    box([0.476, 0.02, 0.32], [0, 0.55, -0.02], 't1'),
    box([0.3, 0.018, 0.2], [0, 1.094, 0.0], '#7a2f31', { r: 0.004, turn: [-18.4, 0, 0] }),
    box([0.28, 0.012, 0.186], [0, 1.106, 0.002], WHITE, { turn: [-18.4, 0, 0] }),
  ]),

  // ───────────────────────── The kitchen ─────────────────────────
  steelBench(1.2),
  steelBench(1.5),
  steelBench(1.8),
  steelSink('steel-sink', 'Steel sink, one bowl and drainer', 1.2, 1),
  steelSink('steel-sink-double', 'Steel sink, two bowls and drainer', 1.8, 2),
  table('butcher-block', "Butcher's block", 'chopping board kitchen shop meat prep island wooden maple', [0.906, 0.635, 0.97], { top: true, tints: [{ name: 'Wood', tone: '#c9a06c' }] }, [
    box([0.9, 0.24, 0.6], [0, 0.78, 0.014], 't1', { r: 0.014 }),
    box([0.906, 0.024, 0.606], [0, 0.71, 0.014], STEEL, { r: 0.014, ...row(2, 0, 0.13) }),
    box([0.1, 0.66, 0.1], [-0.38, 0.33, 0.244], 't1', { r: 0.012, ...four(0.76, -0.46) }),
    box([0.72, 0.035, 0.46], [0, 0.22, 0.014], 't1', { r: 0.005 }),
    // knives in a slot along the back
    box([0.36, 0.1, 0.034], [-0.1, 0.82, -0.301], 't1', { r: 0.005 }),
    box([0.022, 0.1, 0.02], [-0.22, 0.92, -0.302], DARK_WOOD, { r: 0.005, ...row(4, 0.08) }),
    cut([[0, 0], [0.19, 0], [0.19, 0.1], [0, 0.1]], 0.006, [0.02, 0.907, 0.004], CHROME, { turn: [90, 0, 0] }),
    box([0.13, 0.024, 0.03], [-0.045, 0.912, 0.019], DARK_WOOD, { r: 0.006 }),
  ]),
  steel('steel-shelves', 'Steel shelving with pans and tubs', 'commercial kitchen racking store dry goods stainless catering free standing', [1.2, 0.5, 1.8], { solid: true }, [
    box([0.028, 1.8, 0.028], [-0.586, 0.9, 0.236], STEEL, four(1.172, -0.472)),
    box([1.19, 0.03, 0.49], [0, 0.18, 0], STAINLESS, { r: 0.004, ...row(4, 0, 0.5) }),
    // big pans at the foot, where they are easy to lift from
    lathe([[0, 0], [0.142, 0], [0.142, 0.24], [0.15, 0.245], [0.134, 0.245], [0.13, 0.02], [0, 0.02]], CHROME, { at: [-0.36, 0.195, 0], ...row(2, 0.38) }),
    box([0.03, 0.02, 0.4], [-0.36, 0.4, 0], CHROME, { r: 0.006, turn: [0, 90, 0], ...row(2, 0.38) }),
    box([0.24, 0.3, 0.38], [0.42, 0.345, 0], '#c9b48e', { r: 0.03 }),
    box([0.26, 0.16, 0.34], [-0.42, 0.775, 0], '#dfe3e2', { r: 0.02, ...row(3, 0.3) }),
    box([0.27, 0.03, 0.35], [-0.42, 0.865, 0], '#2f5f9e', { r: 0.008, ...row(3, 0.3) }),
    box([0.24, 0.16, 0.34], [0.46, 0.775, 0], '#b98f5e'),
    lathe([[0, 0], [0.07, 0], [0.132, 0.05], [0.126, 0.075], [0.135, 0.11], [0, 0.11]], WHITE, { at: [-0.4, 1.195, 0], ...row(2, 0.3) }),
    lathe([[0, 0], [0.09, 0], [0.09, 0.22], [0, 0.22]], '#b63a32', { at: [0.22, 1.195, 0.08], ...row(2, 0.2) }),
    box([0.5, 0.014, 0.38], [-0.28, 1.702, 0], CHROME, { r: 0.005, ...row(4, 0, 0.0135) }),
    box([0.42, 0.1, 0.32], [0.34, 1.745, 0], '#dfe3e2', { r: 0.02 }),
  ]),
  steel('steel-wall-shelf', 'Steel shelf for a wall', 'kitchen catering stainless bracket jars spices', [1.2, 0.3, 0.335], { stands: 'wall', h: 1.45 }, [
    box([1.2, 0.03, 0.29], [0, 0.17, 0.005], STAINLESS, { r: 0.004 }),
    box([1.2, 0.05, 0.012], [0, 0.2, -0.144], STAINLESS),
    side([[-0.15, 0], [-0.12, 0], [0.1, 0.14], [0.1, 0.165], [-0.15, 0.165]], 0.02, [-0.48, 0, 0], STEEL, row(2, 0.96)),
    lathe([[0, 0], [0.045, 0], [0.045, 0.12], [0, 0.12]], '#c98a3c', { at: [-0.48, 0.185, 0], ...row(3, 0.12) }),
    lathe([[0, 0.12], [0.047, 0.12], [0.047, 0.145], [0, 0.145]], CHARCOAL, { at: [-0.48, 0.185, 0], ...row(3, 0.12) }),
    box([0.2, 0.12, 0.2], [0.06, 0.245, 0], '#dfe3e2', { r: 0.012, ...row(2, 0.24) }),
    lathe([[0, 0], [0.06, 0], [0.07, 0.15], [0, 0.15]], CHROME, { at: [0.5, 0.185, 0] }),
  ]),
  steel('gas-range', 'Cooker for a restaurant, six gas burners', 'range hob rings oven catering commercial chef kitchen stainless 6', [0.9, 0.79, 1.02], { solid: true, above: plan([
    oblong(0, 0.383, 0.7, 0.024),
    oblong(0, -0.015, 0.9, 0.76),
    oblong(0, -0.385, 0.9, 0.02),
    ...[-0.287, 0, 0.287].flatMap((x) => [oblong(x, -0.008, 0.27, 0.65), ...[-0.173, 0.157].flatMap((z) => [oval(0.075, 0.075, 12, x, z), oval(0.03, 0.03, 8, x, z)])]),
  ]) }, [
    box([0.9, 0.7, 0.72], [0, 0.5, -0.035], STAINLESS, { r: 0.004 }),
    box([0.046, 0.16, 0.046], [-0.38, 0.08, 0.265], STEEL, { r: 0.012, ...four(0.76, -0.6) }),
    box([0.9, 0.05, 0.76], [0, 0.874, -0.015], STEEL, { r: 0.004 }),
    box([0.892, 0.13, 0.02], [0, 0.955, -0.381], STAINLESS, { r: 0.004 }),
    // a black well with the burners in it, each of them a steel ring with a cap on it
    box([0.872, 0.006, 0.678], [0, 0.9, -0.008], '#3c3e41'),
    rod(0.04, 0.014, [-0.287, 0.909, -0.173], STEEL, times(row(3, 0.287), row(2, 0, 0, 0.33))),
    rod(0.027, 0.01, [-0.287, 0.92, -0.173], BLACK, times(row(3, 0.287), row(2, 0, 0, 0.33))),
    // and the irons over them that the pans stand on: a frame to each two burners, and a cross over each
    box([0.864, 0.034, 0.016], [0, 0.917, -0.335], BLACK, row(3, 0, 0, 0.327)),
    box([0.016, 0.034, 0.654], [-0.424, 0.918, -0.008], BLACK, row(2, 0.848)),
    box([0.026, 0.034, 0.654], [-0.1435, 0.918, -0.008], BLACK, row(2, 0.287)),
    box([0.85, 0.014, 0.01], [0, 0.935, -0.173], BLACK, row(2, 0, 0, 0.33)),
    box([0.01, 0.014, 0.64], [-0.287, 0.935, -0.008], BLACK, row(3, 0.287)),
    box([0.9, 0.11, 0.03], [0, 0.785, 0.335], STEEL, { r: 0.004 }),
    box([0.048, 0.048, 0.034], [-0.36, 0.785, 0.362], BLACK, { r: 0.015, ...row(7, 0.12) }),
    box([0.84, 0.5, 0.024], [0, 0.46, 0.333], '#9ba0a4', { r: 0.006 }),
    box([0.7, 0.024, 0.024], [0, 0.65, 0.383], CHROME, { r: 0.007 }),
    box([0.024, 0.024, 0.045], [-0.32, 0.65, 0.361], CHROME, row(2, 0.64)),
  ]),
  steel('extraction-canopy', 'Extraction canopy', 'commercial kitchen hood extractor cooker range grease filters vent duct stainless', [2, 1, 0.6], { stands: 'wall', h: 1.95 }, [
    side([[-0.5, 0], [0.5, 0], [0.5, 0.14], [0.26, 0.48], [-0.5, 0.48]], 0.02, [-0.99, 0, 0], STAINLESS, row(2, 1.98)),
    box([1.96, 0.14, 0.016], [0, 0.07, 0.492], STAINLESS),
    side([[0.485, 0.135], [0.5, 0.14], [0.26, 0.48], [0.245, 0.468]], 1.96, [0, 0, 0], STAINLESS),
    box([1.96, 0.016, 0.76], [0, 0.472, -0.12], STAINLESS),
    box([1.96, 0.47, 0.016], [0, 0.235, -0.492], STAINLESS),
    // the filters: a dark slope of slats that is seen from below, with a gutter at its foot
    side([[-0.42, 0.1], [-0.4, 0.09], [0.22, 0.38], [0.2, 0.4]], 1.94, [0, 0, 0], '#5d6368'),
    side([[-0.42, 0.083], [-0.39, 0.072], [0.22, 0.359], [0.2, 0.375]], 0.02, [-0.9, 0, 0], CHROME, row(10, 0.2)),
    box([1.94, 0.04, 0.09], [0, 0.07, -0.44], CHROME),
    rod(0.16, 0.13, [0, 0.535, -0.2], STEEL),
  ]),
  steel('kitchen-pass', 'Pass between kitchen and restaurant', 'serving hatch gantry plates tickets orders waiter hot counter stainless', [1.8, 0.7, 1.544], { solid: true, above: plan([...fronted(1.8, 0.7, 2), oblong(0, -0.02, 1.8, 0.34), ...[-0.6, -0.3, 0].map((x) => oval(0.13, 0.13, 12, x, -0.02))]) }, [
    box([1.7, 0.1, 0.58], [0, 0.05, 0], IRON),
    box([1.76, 0.76, 0.64], [0, 0.48, 0], STAINLESS, { r: 0.004 }),
    box([0.84, 0.66, 0.012], [-0.43, 0.48, 0.323], '#bfc4c8', { r: 0.003, ...row(2, 0.86) }),
    box([0.03, 0.3, 0.02], [-0.05, 0.52, 0.337], CHARCOAL, { r: 0.004, ...row(2, 0.1) }),
    box([1.8, 0.04, 0.7], [0, 0.88, 0], STAINLESS, { r: 0.008 }),
    // two shelves over it, on posts, with a rail that the orders hang from
    box([0.03, 0.63, 0.03], [-0.86, 1.215, 0.1], CHROME, four(1.72, -0.24)),
    box([1.8, 0.024, 0.34], [0, 1.22, -0.02], STAINLESS, { r: 0.004, ...row(2, 0, 0.312) }),
    box([1.7, 0.03, 0.016], [0, 1.196, -0.194], CHROME),
    box([0.08, 0.17, 0.004], [-0.62, 1.11, -0.203], WHITE, row(3, 0.13)),
    box([0.08, 0.13, 0.004], [0.12, 1.13, -0.203], '#efe3b4', row(2, 0.13)),
    lathe([[0, 0], [0.1, 0], [0.14, 0.02], [0.13, 0.03], [0, 0.026]], WHITE, { at: [-0.4, 0.9, 0.12], ...row(2, 0.36) }),
    box([0.1, 0.05, 0.08], [-0.41, 0.94, 0.12], '#8a5a34', { r: 0.02, ...row(2, 0.36) }),
    box([0.06, 0.05, 0.05], [-0.345, 0.94, 0.15], '#7d9a4c', { r: 0.018, ...row(2, 0.36) }),
    lathe([[0.08, 0], [0.135, 0.03], [0.127, 0.06], [0.136, 0.09], [0.13, 0.12], [0, 0.12]], WHITE, { at: [-0.6, 1.232, -0.02], ...row(3, 0.3) }),
  ]),
  steel('tray-rack', 'Tray rack on wheels', 'bakery kitchen oven gastronorm cooling trolley stainless catering', [0.458, 0.61, 1.719], {}, [
    cut(bent([[-0.215, 0.108], [-0.215, 1.705], [0.215, 1.705], [0.215, 0.108]], 0.028), 0.028, [0, 0, 0.27], STAINLESS, row(2, 0, 0, -0.54)),
    box([0.028, 0.028, 0.52], [-0.215, 0.122, 0], STAINLESS, times(row(2, 0.43), row(2, 0, 1.577))),
    box([0.4, 0.018, 0.55], [0, 0.26, 0.006], '#8b9196', { r: 0.005, ...row(9, 0, 0.16) }),
    box([0.1, 0.05, 0.09], [-0.12, 0.612, 0.18], '#c98f49', { r: 0.024, ...times(row(3, 0.12), row(2, 0, 0, -0.26), row(2, 0, 0.32)) }),
    castors(0.2, 0.25, 0.055),
  ]),
  steel('hand-basin-steel', 'Hand wash basin, steel', 'sink commercial kitchen catering hygiene small stainless lever tap', [0.4, 0.36, 0.46], { stands: 'wall', h: 0.72, above: plan([square(0.4, 0.36), oblong(0, -0.172, 0.4, 0.016), soft(0.31, 0.22, 0.045, 3, 0, 0.03), oval(0.018, 0.018, 8, 0, 0.03), oval(0.016, 0.016, 8, -0.09, -0.12), oval(0.016, 0.016, 8, 0.09, -0.12), square(0.018, 0.148, 0, -0.055)]) }, [
    lying(holed(square(0.4, 0.36), soft(0.31, 0.22, 0.045, 3, 0, 0.03), [0, -0.18]), 0.03, 0.195, STAINLESS),
    // the bowl hangs under it, round like half a barrel, with an end to each side
    side(bent(swept(0.03, 0.185, 0.121, 180, 360, 9, 0.175), 0.012), 0.318, [0, 0, 0], '#9ea4a8'),
    side(swept(0.03, 0.185, 0.131, 180, 360, 9, 0.185), 0.012, [-0.165, 0, 0], '#8f959a', row(2, 0.33)),
    rod(0.018, 0.008, [0, 0.018, 0.03], IRON),
    box([0.4, 0.29, 0.016], [0, 0.315, -0.172], STAINLESS, { r: 0.003 }),
    side(bent(neck(-0.12, 0.2, 0.34, 0.13), 0.018), 0.018, [0, 0, 0], CHROME),
    rod(0.022, 0.014, [0, 0.216, -0.12], CHROME),
    rod(0.016, 0.034, [-0.09, 0.226, -0.12], CHROME, row(2, 0.18)),
    box([0.012, 0.01, 0.06], [-0.09, 0.246, -0.104], CHROME, { r: 0.004, ...row(2, 0.18) }),
  ]),
  // ───────────────────────── The cellar, and a hotel ─────────────────────────
  trolley('plate-trolley', 'Plate trolley, two piles', 'dispenser warmer restaurant canteen kitchen crockery stainless wheels', [0.88, 0.5, 0.992], {}, [
    box([0.84, 0.66, 0.46], [0, 0.47, 0], STAINLESS, { r: 0.012 }),
    box([0.88, 0.06, 0.5], [0, 0.155, 0], CHARCOAL, { r: 0.016 }),
    rod(0.17, 0.02, [-0.21, 0.808, 0], CHROME, row(2, 0.42)),
    lathe([[0.1, 0.79], [0.14, 0.83], [0.12, 0.835], [0.14, 0.86], [0.12, 0.865], [0.14, 0.89], [0.12, 0.895], [0.14, 0.92], [0.09, 0.905], [0, 0.905]], WHITE, { at: [-0.21, 0, 0], ...row(2, 0.42) }),
    side(bent([[-0.19, 0.76], [-0.19, 0.98], [0.19, 0.98], [0.19, 0.76]], 0.024), 0.024, [-0.428, 0, 0], CHROME),
    box([0.04, 0.03, 0.03], [-0.42, 0.72, -0.16], CHROME, row(2, 0, 0, 0.32)),
    castors(0.34, 0.17, 0.066),
  ]),
  bar('beer-kegs', 'Beer barrels, a stack of three', 'keg cellar pub ale lager metal cask drinks', [0.834, 0.414, 1.03], { solid: true }, [
    keg(-0.21, 0, '#2f5f9e'),
    keg(0.21, 0, '#b63a32'),
    keg(0, 0.51, '#d2a645'),
  ].flat()),
  bar('beer-cask', 'Cask on a stillage', 'barrel keg ale wooden cellar pub tap wine cradle', [0.5, 0.58, 0.625], { tints: [{ name: 'Wood', tone: '#8a6242' }] }, [
    lathe([[0, -0.26], [0.17, -0.26], [0.17, -0.27], [0.19, -0.27], [0.23, 0], [0.19, 0.27], [0.17, 0.27], [0.17, 0.26], [0, 0.26]], 't1', { at: [0, 0.39, -0.02], turn: [90, 0, 0] }),
    rod(0.203, 0.036, [0, 0.39, 0.22], IRON, { turn: [90, 0, 0], top: 0.198 }),
    rod(0.198, 0.036, [0, 0.39, -0.26], IRON, { turn: [90, 0, 0], top: 0.203 }),
    rod(0.225, 0.03, [0, 0.39, 0.09], IRON, { turn: [90, 0, 0], top: 0.222 }),
    rod(0.222, 0.03, [0, 0.39, -0.13], IRON, { turn: [90, 0, 0], top: 0.225 }),
    // the tap, low on the front, and the bung on the top
    rod(0.014, 0.06, [0, 0.27, 0.26], BRASS, { turn: [90, 0, 0] }),
    rod(0.013, 0.06, [0, 0.25, 0.277], BRASS),
    box([0.05, 0.012, 0.012], [0, 0.288, 0.277], BRASS, { r: 0.004 }),
    rod(0.03, 0.02, [0, 0.615, -0.02], DARK_WOOD),
    // the cradle that it lies in
    cut([[-0.25, 0], [-0.19, 0], [-0.17, 0.08], [0.17, 0.08], [0.19, 0], [0.25, 0], [0.25, 0.26], [0.21, 0.26], [0.13, 0.19], [0, 0.165], [-0.13, 0.19], [-0.21, 0.26], [-0.25, 0.26]], 0.05, [0, 0, 0.14], DARK_WOOD, row(2, 0, 0, -0.32)),
    box([0.05, 0.05, 0.3], [-0.215, 0.13, -0.02], DARK_WOOD, row(2, 0.43)),
  ]),
  bar('bottle-crates', 'Bottle crates, a stack', 'beer milk plastic empties cellar yard pub drinks', [0.824, 0.302, 0.775], { above: plan([
    ...[-0.21, 0.21].flatMap((x) => [oblong(x, 0, 0.4, 0.3), oblong(x, 0, 0.376, 0.276)]),
    ...[4, 3, 2].flatMap((n, i) => Array.from({ length: n }, (_, k) => oval(0.03, 0.03, 8, -0.345 + k * 0.09, i * 0.09 - 0.09))),
    ...[-0.092, 0, 0.092].flatMap((z) => [0, 1, 2, 3].map((k) => oblong(0.069 + k * 0.094, z, 0.088, 0.086))),
  ]) }, [
    ...(['#b63a32', '#2f5f9e', '#3c7f4e'] as const).map((tone, i) => box([0.4, 0.24, 0.3], [i % 2 ? 0.21 : -0.21, i > 1 ? 0.36 : 0.12, -0.001], tone, { r: 0.012 })),
    // the two on top are open: one has bottles in it, and one is empty, with the boards that keep them apart
    ...([['#d2a645', -0.21, 0.6, 0.655], ['#b63a32', 0.21, 0.36, 0.264]] as const).flatMap(([tone, x, y, floor]) => [
      lying(holed(square(0.4, 0.3, x, -0.001), square(0.376, 0.276, x, -0.001), [x, -0.151]), 0.24, y, tone),
      box([0.38, 0.006, 0.28], [x, floor, 0], '#2b2420'),
    ]),
    ...[4, 3, 2].map((n, i) => lathe([[0.03, 0], [0.014, 0.055], [0.012, 0.12], [0, 0.12]], '#5a3a24', { at: [-0.345, 0.655, i * 0.09 - 0.09], ...row(n, 0.09) })),
    box([0.006, 0.19, 0.28], [0.116, 0.36, 0], '#8f2f28', row(3, 0.094)),
    box([0.38, 0.184, 0.006], [0.21, 0.357, -0.046], '#8f2f28', row(2, 0, 0, 0.092)),
    // the holes that it is lifted by, and the ribs under them
    box([0.13, 0.036, 0.006], [-0.21, 0.19, 0.148], '#26282b', { r: 0.002, ...times(row(2, 0.42), row(2, 0, 0.24)) }),
    box([0.13, 0.036, 0.006], [-0.21, 0.67, 0.148], '#26282b', { r: 0.002 }),
    box([0.006, 0.036, 0.1], [0.409, 0.185, 0], '#26282b', { r: 0.002, ...row(2, 0, 0.24) }),
    box([0.006, 0.036, 0.1], [-0.409, 0.185, 0], '#26282b', { r: 0.002, ...row(3, 0, 0.24) }),
  ]),
  store('luggage-rack', 'Luggage rack, folding', 'hotel suitcase stand bedroom guest straps wooden', [0.62, 0.442, 0.518], { top: true, tints: [{ name: 'Wood', tone: WALNUT }] }, [
    ...[1, -1].flatMap((k) => [
      box([0.024, 0.64, 0.03], [k * 0.27, 0.252, 0], 't1', { turn: [40, 0, 0], r: 0.004 }),
      box([0.024, 0.64, 0.03], [k * 0.244, 0.252, 0], 't1', { turn: [-40, 0, 0], r: 0.004 }),
    ]),
    box([0.62, 0.03, 0.03], [0, 0.5, 0.205], 't1', { r: 0.008, ...row(2, 0, 0, -0.41) }),
    box([0.54, 0.022, 0.022], [0, 0.1, 0.13], 't1', { r: 0.006, ...row(2, 0, 0, -0.26) }),
    side(bent([[-0.22, 0.516], [-0.1, 0.49], [0.1, 0.49], [0.22, 0.516]], 0.005), 0.05, [-0.19, 0, 0], '#2f3134', row(4, 0.1267)),
  ]),
  trolley('luggage-trolley', 'Luggage trolley, brass', 'hotel birdcage porter bellboy suitcases cart lobby', [1.14, 0.64, 1.875], { tints: [{ name: 'Carpet', tone: '#7c2f33' }] }, [
    box([1.08, 0.07, 0.6], [0, 0.25, 0], BRASS, { r: 0.012 }),
    box([1.02, 0.02, 0.54], [0, 0.292, 0], 't1', { r: 0.006 }),
    box([1.14, 0.03, 0.64], [0, 0.25, 0], '#2f2a28', { r: 0.01 }),
    cut(bent([[-0.5, 0.27], [-0.5, 1.35], ...arc(0.49, -72, 72, 6, [0, 1.35]), [0.5, 1.35], [0.5, 0.27]], 0.03), 0.03, [0, 0, 0.26], BRASS, row(2, 0, 0, -0.52)),
    rod(0.014, 0.5, [0, 1.84, 0], BRASS, { turn: [90, 0, 0] }),
    rod(0.012, 0.96, [0, 1.5, 0.26], BRASS, { turn: [0, 0, 90], ...row(2, 0, 0, -0.52) }),
    ball([0.07, 0.07, 0.07], [0, 1.84, 0.26], BRASS, row(2, 0, 0, -0.52)),
    // what somebody has come with
    box([0.62, 0.42, 0.24], [-0.12, 0.512, 0.1], '#3f5266', { r: 0.03 }),
    box([0.16, 0.03, 0.03], [-0.12, 0.733, 0.1], BLACK, { r: 0.008 }),
    box([0.5, 0.34, 0.2], [-0.16, 0.472, -0.14], TAN, { r: 0.02 }),
    box([0.03, 0.344, 0.206], [-0.3, 0.472, -0.14], DARK_WOOD, row(2, 0.28)),
    box([0.24, 0.3, 0.4], [0.37, 0.452, 0], '#7d8f86', { r: 0.05 }),
    castors(0.42, 0.2, 0.1),
    box([0.05, 0.06, 0.07], [-0.42, 0.19, 0.2], IRON, four(0.84, -0.4)),
  ]),
  trolley('housekeeping-trolley', 'Housekeeping trolley', 'hotel cleaning maid chambermaid linen towels toilet rolls bags', [1.42, 0.55, 1.205], { tints: [{ name: 'Body', tone: '#6f747a' }, { name: 'Bags', tone: '#3f4f63' }] }, [
    box([0.02, 0.86, 0.5], [-0.41, 0.59, 0], 't1', { r: 0.003, ...row(2, 0.82) }),
    box([0.8, 0.02, 0.486], [0, 0.18, 0.007], 't1', row(2, 0, 0.36)),
    box([0.86, 0.03, 0.54], [0, 1.01, 0], 't1', { r: 0.008 }),
    box([0.8, 0.81, 0.012], [0, 0.595, -0.236], 't1'),
    // the linen, by kind
    box([0.36, 0.075, 0.4], [-0.2, 0.228, 0.03], WHITE, { r: 0.022, ...row(4, 0, 0.071) }),
    box([0.36, 0.075, 0.4], [0.2, 0.228, 0.03], '#d5dadb', { r: 0.022, ...row(3, 0, 0.071) }),
    box([0.24, 0.09, 0.36], [-0.26, 0.596, 0.04], WHITE, { r: 0.028, ...row(3, 0, 0.086) }),
    box([0.18, 0.065, 0.3], [0, 0.583, 0.06], '#d5dadb', { r: 0.02, ...row(3, 0, 0.062) }),
    lathe([[0.056, 0], [0.056, 0.11], [0.02, 0.11], [0.02, 0.09], [0, 0.09]], WHITE, { at: [0.18, 0.551, 0.14], ...times(row(2, 0.12), row(2, 0, 0, -0.12)) }),
    // bottles in a tray on the top
    box([0.38, 0.05, 0.24], [-0.18, 1.045, 0.08], CHARCOAL, { r: 0.008 }),
    ...(['#5b9bb0', '#d2a645', '#6d9a5b'] as const).map((tone, i) => lathe([[0.032, 0], [0.032, 0.1], [0.012, 0.13], [0.012, 0.155], [0, 0.155]], tone, { at: [-0.31 + i * 0.12, 1.05, 0.08] })),
    box([0.3, 0.08, 0.2], [0.22, 1.065, 0.06], '#e4e0d6', { r: 0.02 }),
    // a bag at each end, hung from a hoop
    cut([[-0.13, 0.3], [0.11, 0.3], [0.13, 0.98], [-0.13, 0.98]], 0.46, [-0.555, 0, 0], 't2'),
    cut([[-0.11, 0.3], [0.13, 0.3], [0.13, 0.98], [-0.13, 0.98]], 0.46, [0.555, 0, 0], 't2'),
    box([0.29, 0.03, 0.5], [-0.565, 0.97, 0], CHROME, { r: 0.008, ...row(2, 1.13) }),
    castors(0.34, 0.2, 0.075),
    box([0.05, 0.03, 0.06], [-0.34, 0.155, 0.2], IRON, four(0.68, -0.4)),
  ]),
]
