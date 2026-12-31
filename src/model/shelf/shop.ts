// Counters, shelves and rails for a shop.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { arc, bent, GAP, oblong, plan, side, times } from './office'
import { oval } from './outlines'
import { wrote } from './shaped'
import { fronted } from './storage'
import { BLACK, BRASS, CHARCOAL, CHROME, CREAM, DARK_GLASS, DEEP_LEAF, GLASS, GREY, IRON, LIGHT_GREY, OAK, PINE, RUBBER, STAINLESS, STEEL, WHITE } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const counter = family('item', 'Shop', 'CTR')
const display = family('item', 'Shop', 'DSP')
const figure = family('item', 'Shop', 'MAN')

const WOOD = { name: 'Wood', tone: OAK }
const METAL = { name: 'Metal', tone: CHARCOAL }

/** What is sold: packets in a row along a shelf, `n` of them side by side, with the foot of them at `y`. */
const packs = (tone: string, n: number, [w, h, d]: V3, x: number, y: number, z: number): Shape => box([w - 0.012, h, d], [x + w / 2, y + h / 2, z], tone, row(n, w))
const DARK = '#5a3f2c'
const [CORAL, HONEY, FOREST, SEA, OAT, PLUM, MIST, CLAY] = ['#b5553f', '#d2a645', '#4f7d6b', '#3f6a8f', '#d9cdb6', '#8a4a5f', '#8fb0b8', '#c77b3c']

/** Something to wear on a hanger, edge on to whoever looks along the rail: [forward, up], hung at `y` and so long. */
const garment = (y: number, long: number, tone: string, at: V3, more?: Pick<Shape, 'turn' | 'again'>) =>
  side([[-0.21, y - 0.085], [0, y - 0.004], [0.21, y - 0.085], [0.17, y - long], [-0.17, y - long]], 0.026, at, tone, more)

/** A curtain hung in folds along a line from left to right, `n` folds to it, each so deep. */
export const folds = (x0: number, x1: number, n: number, deep: number, thick = 0.008): P2[] => bent(Array.from({ length: n + 1 }, (_, i): P2 => [x0 + ((x1 - x0) * i) / n, i % 2 ? deep / 2 : -deep / 2]), thick)

/**
 * Cloth as it is seen close to: it hangs in `n` round folds from one place to another, [across, forward], and from one height to another, every other fold a little to
 * one side, with a sheet between them where they stand apart. They are open at the top where something lies on them, and `lid` is false.
 */
export const pleats = ([x0, z0]: P2, [x1, z1]: P2, n: number, r: number, [foot, head]: P2, tone: string, lid = true): Shape[] => {
  const long = Math.hypot(x1 - x0, z1 - z0)
  const [across, forward] = [(x1 - x0) / long, (z1 - z0) / long]
  const step = (long - 2 * r) / (n - 1)
  const fold = (i: number) => {
    const [along, off] = [r + i * step, (i ? -0.4 : 0.4) * r]
    return lathe([[r, foot], [r, head], ...(lid ? [[0, head] as P2] : [])], tone, { at: [mm(x0 + across * along - forward * off), 0, mm(z0 + forward * along + across * off)], ...row(Math.ceil((n - i) / 2), across * step * 2, 0, forward * step * 2) })
  }
  const sheet = box([mm(Math.abs(across) * (long - r) + 0.008), head - foot, mm(Math.abs(forward) * (long - r) + 0.008)], [(x0 + x1) / 2, (foot + head) / 2, (z0 + z1) / 2], tone)
  return [fold(0), fold(1), ...(step > r * 1.8 ? [sheet] : [])]
}

/** Where something is that lies on a board that slopes `a` degrees down to the front: how far across, up off it and forward along it, from its middle. */
export const lean = (a: number, [x, y, z]: V3, [p, q, r]: V3): V3 => {
  const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]
  return [x + p, y + q * c - r * s, z + q * s + r * c]
}

/** Somewhere on the front of a magazine rack, which leans back: how far across, up it and out from it. */
const onRack = (x: number, up: number, out: number): V3 => lean(-15, [0, 0.412, 0.09], [x, up, out])

const SKIN = '#d8cdbd'
/** Head, neck, arms and hands of somebody who shows what is sold. No face: nobody is looking at that. */
const body = (up: number, wide: number, sleeve: string): Shape[] => [
  ball([0.15, 0.22, 0.18], [0, up + 0.265, 0.01], SKIN),
  rod(0.046, 0.17, [0, up + 0.105, -0.005], SKIN),
  ...[1, -1].flatMap((k) => [
    rod(0.036, 0.3, [k * (wide + 0.016), up - 0.15, 0], sleeve, { top: 0.046, turn: [0, 0, k * 7] }),
    ball([0.1, 0.1, 0.11], [k * (wide - 0.012), up - 0.02, 0], sleeve),
    rod(0.022, 0.28, [k * (wide + 0.045), up - 0.41, 0.03], sleeve === SKIN ? SKIN : sleeve, { top: 0.034, turn: [-14, 0, k * 3] }),
    box([0.03, 0.15, 0.06], [k * (wide + 0.05), up - 0.6, 0.07], SKIN, { r: 0.012, turn: [-10, 0, 0] }),
  ]),
]

/** A wire that stands up: it has three sides, which nobody can tell in a thing so thin, and a cage of them is a quarter lighter for it. */
const upright = (long: number, at: V3, more: Pick<Shape, 'turn' | 'again'>) => cut([[-0.003, -0.003], [0.003, -0.003], [0, 0.003]], long, at, STEEL, { ...more, turn: [90 + (more.turn?.[0] ?? 0), 0, more.turn?.[2] ?? 0] })
/** A trolley of wire, or `n` of them pushed into one another: those are made of fewer wires, since each shows through the next. */
const wires = (n = 1): Shape[] => {
  const on = n > 1 ? row(n, 0, 0, 0.24) : {}
  const from = n > 1 ? -0.356 : 0.004
  // how wide the basket is at the back and at the front, and where it starts and ends, at so much of its height
  const hoop = (up: number, first = false): Shape => {
    const [a, b, c, e] = [0.215 + 0.045 * up, 0.165 + 0.045 * up, -0.34 - 0.09 * up, 0.38 + 0.08 * up]
    return cut(bent([[-a, c], [-b, e], [b, e], [a, c]], 0.009), 0.009, [0, 0.48 + 0.42 * up, from + (first ? (n - 1) * 0.24 : 0)], STEEL, { turn: [90, 0, 0], ...(first ? {} : on) })
  }
  return [
    // half way up a row of them there is one round the first alone
    ...(n > 1 ? [hoop(0), hoop(0.5, true), hoop(1)] : [0, 0.33, 0.67, 1].map((up) => hoop(up))),
    ...[1, -1].map((k) => upright(0.424, [k * 0.235, 0.69, from - (n > 1 ? 0.1 : 0.22)], { turn: [0, 0, -k * 6], ...times(row(n > 1 ? 2 : 5, -k * (n > 1 ? 0.02 : 0.0093), 0, n > 1 ? 0.3 : 0.1475), on) })),
    // the upright wires in front: in a row, only those of the first of them are seen
    upright(0.43, [-0.12, 0.69, from + 0.42 + (n - 1) * 0.24], { turn: [11, 0, 0], ...row(5, 0.06) }),
    side(bent([[-0.4, 0.13], [-0.35, 0.5], [-0.46, 0.985]], 0.024), 0.024, [-0.25, 0, from], CHROME, times(row(2, 0.5), on)),
    cut(bent([[-0.25, -0.41], [-0.16, 0.44], [0.16, 0.44], [0.25, -0.41]], 0.026), 0.026, [0, n > 1 ? 0.13 : 0.15, from], CHROME, { turn: [90, 0, 0], ...on }),
    rod(0.018, 0.54, [0, 0.99, from - 0.46], 't1', { turn: [0, 0, 90], ...on }),
    rod(0.06, 0.026, [-0.25, 0.06, from - 0.38], BLACK, { turn: [0, 0, 90], ...times(row(2, 0.5), on) }),
    // the front wheels: of a row of them, those of the first two, since the rest are lost between the others
    rod(0.06, 0.026, [-0.16, 0.06, from + 0.41 + Math.max(0, n - 2) * 0.24], BLACK, { turn: [0, 0, 90], ...times(row(2, 0.32), n > 1 ? row(2, 0, 0, 0.24) : {}) }),
    ...(n > 1 ? [box([0.36, 0.005, 0.42 + n * 0.24], [0, 0.48, from + n * 0.12 - 0.09], STEEL)] : [box([0.044, 0.08, 0.02], [-0.25, 0.115, -0.376], IRON, row(2, 0.5)), box([0.044, 0.08, 0.02], [-0.16, 0.115, 0.414], IRON, row(2, 0.32))]),
  ]
}

/** A trolley from above, its middle so far forward: the basket and its handle, for all that wire would be a black patch on a plan. */
const trolleyAbove = (z: number): P2[][] => [
  [[-0.26, z - 0.42], [0.26, z - 0.42], [0.21, z + 0.46], [-0.21, z + 0.46]],
  [[-0.27, z - 0.478], [0.27, z - 0.478], [0.27, z - 0.442], [-0.27, z - 0.442]],
]

export const SHOP: LibThing[] = [
  counter('shop-counter', 'Shop counter', 'till cash desk wrapping service retail front', [1.8, 0.6, 0.95], { solid: true, top: true, above: fronted(1.8, 0.6), tints: [{ name: 'Front', tone: WHITE }, { name: 'Top', tone: OAK }] }, [
    box([1.7, 0.08, 0.48], [0, 0.04, -0.01], IRON),
    box([1.71, 0.84, 0.03], [0, 0.49, 0.225], GAP),
    box([1.7, 0.82, 0.014], [0, 0.49, 0.204], 't1'),
    box([0.172, 0.82, 0.018], [-0.7875, 0.49, 0.244], 't1', { r: 0.004, ...row(10, 0.175) }),
    box([0.03, 0.84, 0.51], [-0.865, 0.49, -0.017], 't1', row(2, 1.73)),
    box([1.8, 0.04, 0.6], [0, 0.93, 0], 't2', { r: 0.006 }),
    box([1.7, 0.02, 0.46], [0, 0.5, -0.03], 't1'),
    box([1.7, 0.02, 0.46], [0, 0.09, -0.03], 't1'),
    box([0.02, 0.82, 0.46], [0.28, 0.49, -0.03], 't1'),
    // what is kept under it
    box([0.34, 0.2, 0.3], [-0.55, 0.2, -0.05], '#c0966a', { r: 0.003 }),
    box([0.28, 0.12, 0.3], [-0.1, 0.57, -0.05], OAT, { r: 0.003 }),
  ]),
  counter('glass-counter', 'Glass counter', 'display case jewellery watches cabinet showcase phones retail', [1.2, 0.5, 0.95], { solid: true, top: true, tints: [{ name: 'Base', tone: CHARCOAL }, { name: 'Trays', tone: '#38475c' }] }, [
    box([1.14, 0.06, 0.44], [0, 0.03, 0], IRON),
    box([1.2, 0.36, 0.5], [0, 0.24, 0], 't1', { r: 0.004 }),
    // the glass is not seen: its edges are, and the shelf in it
    box([0.018, 0.53, 0.018], [-0.591, 0.684, 0.241], CHROME, four(1.182, -0.482)),
    box([1.2, 0.02, 0.02], [0, 0.94, 0.24], CHROME, row(2, 0, 0, -0.48)),
    box([0.02, 0.02, 0.46], [-0.59, 0.94, 0], CHROME, row(2, 1.18)),
    box([1.164, 0.008, 0.3], [0, 0.69, -0.088], GLASS),
    box([1.164, 0.52, 0.006], [0, 0.675, -0.238], '#dfe4e6'),
    box([0.33, 0.03, 0.34], [-0.38, 0.434, 0.03], 't2', { r: 0.006, ...row(3, 0.38) }),
    box([0.028, 0.02, 0.028], [-0.47, 0.457, -0.06], BRASS, times(row(3, 0.09), row(2, 0, 0, 0.14))),
    box([0.05, 0.04, 0.05], [-0.07, 0.467, -0.03], WHITE, { r: 0.008, ...times(row(2, 0.14), row(2, 0, 0, 0.13)) }),
    box([0.034, 0.014, 0.05], [0.3, 0.454, -0.05], CHROME, { r: 0.006, ...times(row(3, 0.08), row(2, 0, 0, 0.14)) }),
    box([0.16, 0.12, 0.04], [-0.34, 0.752, -0.1], 't2', { r: 0.01, turn: [-14, 0, 0], ...row(3, 0.34) }),
    box([0.05, 0.03, 0.006], [-0.34, 0.766, -0.081], BRASS, { turn: [-14, 0, 0], ...row(3, 0.34) }),
  ]),
  counter('till-counter', 'Till counter', 'checkout cash desk pay point sweets bags retail', [1.5, 0.75, 1.1], { solid: true, top: true, tints: [{ name: 'Front', tone: WHITE }, { name: 'Top', tone: '#4a4c4f' }], above: plan([
    oblong(0, 0.29, 1.4, 0.17),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => oblong(-0.595 + i * 0.17, 0.31, 0.14, 0.08)),
    oblong(0, -0.075, 1.5, 0.6),
    oblong(-0.35, 0.21, 0.8, 0.2),
  ]) }, [
    box([1.4, 0.08, 0.52], [0, 0.04, -0.09], IRON),
    box([1.44, 0.8, 0.5], [0, 0.48, -0.09], 't1', { r: 0.004 }),
    box([1.5, 0.04, 0.6], [0, 0.9, -0.075], 't2', { r: 0.005 }),
    box([0.76, 0.16, 0.03], [-0.36, 0.99, 0.185], 't1'),
    box([0.8, 0.03, 0.2], [-0.35, 1.085, 0.21], 't2', { r: 0.005 }),
    box([0.03, 0.16, 0.24], [0.02, 0.99, 0.08], 't1'),
    // two doors on the side of whoever serves
    box([0.7, 0.74, 0.016], [-0.354, 0.49, -0.346], 't1', { r: 0.004, ...row(2, 0.708) }),
    box([0.016, 0.12, 0.018], [-0.04, 0.6, -0.36], STEEL, { r: 0.004, ...row(2, 0.08) }),
    // sweets and small things along the front, for whoever is waiting
    side([[0.16, 0.12], [0.375, 0.12], [0.375, 0.2], [0.3, 0.48], [0.24, 0.8], [0.16, 0.8]], 0.02, [-0.7, 0, 0], 't1', row(2, 1.4)),
    box([1.38, 0.014, 0.19], [0, 0.135, 0.265], 't1'),
    box([1.38, 0.014, 0.13], [0, 0.36, 0.225], 't1'),
    box([1.38, 0.014, 0.1], [0, 0.585, 0.205], 't1'),
    box([1.38, 0.04, 0.01], [0, 0.152, 0.362], LIGHT_GREY),
    ...([[CORAL, 0], [HONEY, 1], [SEA, 2], [FOREST, 3]] as const).map(([tone, i]) => box([0.15, 0.09, 0.08], [-0.595 + i * 0.17, 0.187, 0.29], tone, row(2, 0.68))),
    ...([[PLUM, 0], [CLAY, 1], [MIST, 2], [OAT, 3]] as const).map(([tone, i]) => box([0.14, 0.1, 0.07], [-0.595 + i * 0.17, 0.417, 0.235], tone, row(2, 0.68))),
    ...([[HONEY, 0], [CORAL, 1], [FOREST, 2], [CLAY, 3]] as const).map(([tone, i]) => box([0.12, 0.11, 0.06], [-0.595 + i * 0.17, 0.647, 0.215], tone, row(2, 0.68))),
  ]),
  counter('checkout-belt', 'Checkout with a belt', 'till supermarket conveyor cashier pay point scanner groceries retail', [2.6, 1.1, 1.155], { solid: true, top: true, tints: [{ name: 'Body', tone: WHITE }, { name: 'Till shelf', tone: '#4a4c4f' }], above: plan([
    oblong(0, 0.25, 2.6, 0.6), oblong(-0.47, 0.245, 1.6, 0.48), oblong(0.52, 0.2, 0.17, 0.15), oblong(1, 0.245, 0.52, 0.48), oblong(-0.42, 0.245, 0.06, 0.44), oblong(-0.3, -0.3, 0.54, 0.5), oblong(0.82, -0.3, 0.03, 0.5),
  ]) }, [
    box([2.44, 0.1, 0.46], [0, 0.05, 0.25], IRON),
    box([2.56, 0.74, 0.56], [0, 0.47, 0.25], 't1', { r: 0.01 }),
    // what trolleys run against
    box([2.6, 0.07, 0.034], [0, 0.42, 0.533], CHARCOAL, { r: 0.01 }),
    // a rim of steel all round, the belt in it, and at the end of that the place to pack
    box([2.58, 0.06, 0.05], [0, 0.87, 0.512], STAINLESS, { r: 0.008 }),
    box([2.58, 0.06, 0.04], [0, 0.87, -0.016], STAINLESS, { r: 0.008 }),
    box([0.04, 0.056, 0.5], [-1.268, 0.866, 0.25], STAINLESS, { r: 0.008, ...row(2, 2.536) }),
    box([1.58, 0.04, 0.485], [-0.46, 0.856, 0.246], RUBBER),
    box([0.36, 0.036, 0.485], [0.51, 0.86, 0.246], STAINLESS),
    box([0.17, 0.006, 0.15], [0.52, 0.879, 0.2], DARK_GLASS),
    box([0.28, 0.16, 0.05], [0.52, 0.94, 0.44], CHARCOAL, { r: 0.01 }),
    box([0.18, 0.1, 0.006], [0.52, 0.945, 0.414], DARK_GLASS),
    box([0.56, 0.02, 0.485], [0.97, 0.848, 0.246], STAINLESS),
    box([0.46, 0.05, 0.016], [0.97, 0.88, 0.25], 't2', { r: 0.004, turn: [0, 14, 0] }),
    // whoever serves sits behind, with a shelf for the till to one side
    box([0.7, 0.6, 0.008], [0.45, 0.45, -0.032], GAP),
    box([0.5, 0.75, 0.53], [-0.3, 0.465, -0.285], 't1', { r: 0.006 }),
    box([0.54, 0.03, 0.53], [-0.3, 0.853, -0.285], 't2', { r: 0.005 }),
    box([0.03, 0.75, 0.52], [0.82, 0.465, -0.28], 't1', { r: 0.004 }),
    // the shopping of two people, and the bar between them
    cut([[-0.03, 0], [0.03, 0], [0, 0.045]], 0.44, [-0.42, 0.875, 0.246], CORAL),
    box([0.19, 0.28, 0.07], [0.1, 1.015, 0.3], HONEY, { turn: [0, 12, 0] }),
    box([0.095, 0.2, 0.095], [-0.09, 0.975, 0.16], '#f2f3f1', { r: 0.02 }),
    rod(0.02, 0.03, [-0.09, 1.085, 0.16], SEA),
    box([0.24, 0.11, 0.12], [-0.2, 0.93, 0.36], '#c2915a', { r: 0.04, turn: [0, -20, 0] }),
    box([0.2, 0.06, 0.28], [-0.65, 0.905, 0.25], FOREST, { r: 0.006, turn: [0, 8, 0] }),
    rod(0.038, 0.11, [-0.86, 0.93, 0.17], PLUM, row(2, -0.09, 0, 0.06)),
    box([0.11, 0.16, 0.07], [-0.84, 0.955, 0.36], OAT, { r: 0.006, turn: [0, 24, 0] }),
  ]),
  counter('counter-screen', 'Clear screen for a counter', 'sneeze guard perspex acrylic protective till reception hatch divider', [0.75, 0.2, 0.75], { stands: 'top', tints: [{ name: 'Feet', tone: WHITE }] }, [
    // there is a way through at the foot of it, and all its edges catch the light
    cut([[-0.371, 0.008], [-0.15, 0.008], [-0.15, 0.15], [0.15, 0.15], [0.15, 0.008], [0.371, 0.008], [0.371, 0.73], [0.355, 0.746], [-0.355, 0.746], [-0.371, 0.73]], 0.006, [0, 0, 0], GLASS),
    cut(bent([[-0.371, 0.004], [-0.371, 0.73], [-0.355, 0.746], [0.355, 0.746], [0.371, 0.73], [0.371, 0.004]], 0.008), 0.01, [0, 0, 0], '#dfe9ec'),
    cut(bent([[-0.15, 0.004], [-0.15, 0.15], [0.15, 0.15], [0.15, 0.004]], 0.008), 0.01, [0, 0, 0], '#dfe9ec'),
    box([0.05, 0.03, 0.2], [-0.26, 0.015, 0], 't1', { r: 0.008, ...row(2, 0.52) }),
    // a notice stuck to it
    box([0.17, 0.12, 0.004], [-0.22, 0.6, 0.005], WHITE),
    box([0.13, 0.026, 0.004], [-0.22, 0.63, 0.008], CORAL),
    box([0.13, 0.01, 0.004], [-0.22, 0.59, 0.008], GREY, row(2, 0, -0.022)),
  ]),

  // ───────────────────────── Shelves with goods on ─────────────────────────
  display('shop-bay-wall', 'Shelving bay for a wall, with goods', 'gondola single sided supermarket retail stock groceries racking shelves', [1, 0.48, 2.1], { solid: true, tints: [{ name: 'Shelves', tone: LIGHT_GREY }] }, [
    box([0.03, 2.1, 0.06], [-0.485, 1.05, -0.21], 't1', row(2, 0.97)),
    box([0.94, 2.0, 0.014], [0, 1.09, -0.225], CREAM),
    box([0.97, 0.13, 0.42], [0, 0.065, 0.01], 't1', { r: 0.003 }),
    box([0.97, 0.024, 0.46], [0, 0.142, 0.005], 't1'),
    box([0.97, 0.024, 0.37], [0, 0.54, -0.035], 't1', row(4, 0, 0.38)),
    box([0.966, 0.036, 0.01], [0, 0.15, 0.235], WHITE),
    box([0.966, 0.036, 0.01], [0, 0.544, 0.153], WHITE, row(4, 0, 0.38)),
    packs(CORAL, 2, [0.22, 0.26, 0.3], -0.47, 0.154, 0.03),
    packs(OAT, 2, [0.24, 0.22, 0.3], -0.01, 0.154, 0.02),
    packs(SEA, 3, [0.15, 0.24, 0.24], -0.47, 0.552, -0.03),
    packs(HONEY, 2, [0.225, 0.2, 0.24], 0.01, 0.552, -0.03),
    packs(FOREST, 2, [0.19, 0.27, 0.22], -0.47, 0.932, -0.03),
    packs(WHITE, 3, [0.17, 0.19, 0.22], -0.05, 0.932, -0.03),
    packs(PLUM, 2, [0.16, 0.22, 0.22], -0.47, 1.312, -0.03),
    packs(MIST, 3, [0.19, 0.25, 0.2], -0.11, 1.312, -0.03),
    packs(CLAY, 2, [0.25, 0.24, 0.22], -0.47, 1.692, -0.03),
    packs(SEA, 2, [0.19, 0.2, 0.22], 0.08, 1.692, -0.03),
  ]),
  display('shop-bay-middle', 'Shelving bay, two sides, with goods', 'gondola free standing aisle supermarket retail stock groceries middle shelves', [1, 0.9, 1.45], { solid: true, tints: [{ name: 'Shelves', tone: LIGHT_GREY }] }, [
    box([0.03, 1.45, 0.06], [-0.485, 0.725, 0], 't1', row(2, 0.97)),
    box([0.94, 1.32, 0.03], [0, 0.78, 0], CREAM),
    box([0.97, 0.13, 0.84], [0, 0.065, 0], 't1', { r: 0.003 }),
    box([0.97, 0.024, 0.88], [0, 0.142, 0], 't1'),
    box([0.97, 0.024, 0.74], [0, 0.56, 0], 't1', row(2, 0, 0.4)),
    box([0.97, 0.036, 0.01], [0, 0.15, 0.445], WHITE, row(2, 0, 0, -0.89)),
    box([0.97, 0.036, 0.01], [0, 0.564, 0.375], WHITE, times(row(2, 0, 0.4), row(2, 0, 0, -0.75))),
    // the same along either side, but for what is on the top shelf
    ...[1, -1].flatMap((k): Shape[] => [
      packs(k > 0 ? OAT : HONEY, 2, [0.26, 0.24, 0.3], -0.47, 0.154, 0.25 * k),
      packs(k > 0 ? CORAL : FOREST, 2, [0.19, 0.28, 0.3], 0.09, 0.154, 0.25 * k),
      packs(k > 0 ? HONEY : MIST, 2, [0.19, 0.26, 0.24], -0.47, 0.572, 0.21 * k),
      packs(k > 0 ? FOREST : CLAY, 2, [0.26, 0.2, 0.24], -0.05, 0.572, 0.21 * k),
      packs(k > 0 ? SEA : PLUM, 2, [0.23, 0.23, 0.22], -0.47, 0.972, 0.21 * k),
      packs(k > 0 ? CLAY : WHITE, 2, [0.21, 0.26, 0.22], 0.04, 0.972, 0.21 * k),
    ]),
  ]),
  display('shop-bay-end', 'End bay, with special offers', 'gondola promotion supermarket aisle retail stock display shelves', [0.9, 0.46, 1.75], { solid: true, tints: [{ name: 'Shelves', tone: LIGHT_GREY }, { name: 'Sign', tone: '#b5553f' }] }, [
    box([0.9, 1.45, 0.05], [0, 0.725, -0.205], 't1'),
    box([0.88, 0.13, 0.4], [0, 0.065, 0.005], 't1', { r: 0.003 }),
    box([0.88, 0.024, 0.43], [0, 0.142, 0.01], 't1'),
    box([0.88, 0.024, 0.34], [0, 0.62, -0.02], 't1', row(2, 0, 0.42)),
    box([0.876, 0.036, 0.01], [0, 0.15, 0.225], 't2'),
    box([0.876, 0.036, 0.01], [0, 0.624, 0.15], 't2', row(2, 0, 0.42)),
    // one thing, stacked high, with the upper ones a little further back
    box([0.198, 0.17, 0.3], [-0.318, 0.239, 0.04], HONEY, times(row(4, 0.212), row(2, 0, 0.17, -0.03))),
    packs(SEA, 5, [0.17, 0.26, 0.24], -0.425, 0.632, -0.03),
    packs(HONEY, 4, [0.212, 0.22, 0.24], -0.424, 1.052, -0.03),
    box([0.9, 0.3, 0.03], [0, 1.6, -0.195], 't2', { r: 0.004 }),
    box([0.5, 0.06, 0.006], [-0.1, 1.65, -0.179], WHITE),
    box([0.34, 0.04, 0.006], [-0.18, 1.55, -0.179], WHITE),
    rod(0.075, 0.008, [0.31, 1.6, -0.178], HONEY, { turn: [90, 0, 0] }),
  ]),
  // ───────────────────────── Clothes and shoes ─────────────────────────
  display('shop-rail', 'Clothes rail for a shop, straight', 'garment dress rack hangers fashion boutique wardrobe', [1.194, 0.504, 1.499], { tints: [{ name: 'Rail', tone: CHROME }] }, [
    cut(bent([[-0.58, 0.05], [-0.58, 1.44], [-0.54, 1.485], [0.54, 1.485], [0.58, 1.44], [0.58, 0.05]], 0.028), 0.028, [0, 0, 0], 't1'),
    box([0.034, 0.03, 0.5], [-0.58, 0.06, 0], 't1', { r: 0.008, ...row(2, 1.16) }),
    box([1.14, 0.022, 0.022], [0, 0.2, 0], 't1'),
    rod(0.022, 0.02, [-0.58, 0.022, 0.23], BLACK, { turn: [0, 0, 90], ...four(1.16, -0.46) }),
    garment(1.475, 0.98, '#3f5266', [-0.46, 0, 0], row(4, 0.045)),
    garment(1.475, 0.72, '#c9b99c', [-0.255, 0, 0], row(3, 0.05)),
    garment(1.475, 0.8, '#8e4a45', [-0.08, 0, 0], row(3, 0.045)),
    garment(1.475, 0.7, '#e4e0d6', [0.09, 0, 0], row(3, 0.05)),
    garment(1.475, 1.02, '#5c7567', [0.28, 0, 0], row(4, 0.045)),
  ]),
  display('shop-rail-round', 'Clothes rail for a shop, round', 'garment dress rack hangers fashion boutique circular', [1.268, 1.269, 1.4], { tints: [{ name: 'Rail', tone: CHROME }] }, [
    lathe([[0.42, 1.352], [0.44, 1.352], [0.44, 1.376], [0.42, 1.376], [0.42, 1.352]], 't1'),
    box([0.02, 0.02, 0.86], [0, 1.364, 0], 't1'),
    box([0.86, 0.018, 0.02], [0, 1.364, 0], 't1'),
    rod(0.02, 1.36, [0, 0.72, 0], 't1'),
    box([0.05, 0.03, 0.92], [0, 0.04, 0], 't1', { r: 0.008 }),
    box([0.92, 0.026, 0.05], [0, 0.04, 0], 't1', { r: 0.008 }),
    rod(0.022, 0.02, [0, 0.022, 0.44], BLACK, { turn: [0, 0, 90], ...ring(4) }),
    ...(['#3f5266', '#c9b99c', '#8e4a45', '#5c7567'] as const).map((tone, i) => {
      const a = ((i * 18 + 9) * Math.PI) / 180
      return garment(1.37, i % 2 ? 0.66 : 0.86, tone, [0.43 * Math.sin(a), 0, 0.43 * Math.cos(a)], { turn: [0, i * 18 - 81, 0], ...ring(5) })
    }),
  ]),
  display('folded-clothes', 'Shop shelves with folded clothes', 'fashion boutique jumpers jeans shirts tops stacks retail', [1.2, 0.42, 1.5], { solid: true, tints: [WOOD, METAL], above: plan([oblong(0, 0, 1.2, 0.42), ...[-0.36, 0, 0.36].map((x) => oblong(x, 0, 0.29, 0.32))]) }, [
    box([0.03, 1.5, 0.03], [-0.585, 0.75, 0.195], 't2', four(1.17, -0.39)),
    box([0.03, 0.03, 0.36], [-0.585, 1.485, 0], 't2', row(2, 1.17)),
    box([1.14, 0.03, 0.42], [0, 0.2, 0], 't1', { r: 0.004, ...row(4, 0, 0.42) }),
    // three to a pile, and three piles to a shelf
    ...([['#3f5266', '#c9b99c', '#6f8494'], ['#8e4a45', '#e4e0d6', '#5c7567'], ['#c9b99c', '#46505a', '#b98f3c']] as const).flatMap((r, j) => r.map((tone, i) => box([0.29, 0.056, 0.32], [-0.36 + i * 0.36, 0.243 + j * 0.42, 0], tone, { r: 0.02, ...row(3, 0, 0.054) }))),
  ]),

  display('shoe-wall', 'Shoe wall', 'trainers boots footwear sports heels shelves retail', [1.4, 0.26, 2.1], { solid: true, tints: [{ name: 'Wall', tone: '#e2ddd2' }, WOOD] }, [
    box([1.4, 2.1, 0.04], [0, 1.05, -0.11], 't1'),
    box([1.36, 0.022, 0.22], [0, 0.32, 0.02], 't2', row(5, 0, 0.35)),
    box([1.36, 0.22, 0.2], [0, 0.11, 0.01], 't2', { r: 0.003 }),
    // one of each, from the side as they are always shown
    cut([[-0.13, 0.024], [0.14, 0.024], [0.136, 0.055], [0.05, 0.1], [0, 0.12], [-0.125, 0.1]], 0.09, [-0.51, 0.332, 0.03], SEA, row(4, 0.34)),
    box([0.28, 0.026, 0.096], [-0.505, 0.344, 0.03], WHITE, { r: 0.006, ...row(4, 0.34) }),
    cut([[-0.115, 0], [0.14, 0], [0.14, 0.05], [0.045, 0.09], [0.035, 0.22], [-0.105, 0.22]], 0.09, [-0.51, 0.68, 0.03], '#7a5136', row(4, 0.34)),
    cut([[-0.13, 0.024], [0.14, 0.024], [0.136, 0.055], [0.05, 0.1], [0, 0.12], [-0.125, 0.1]], 0.09, [-0.51, 1.032, 0.03], CORAL, row(4, 0.34)),
    box([0.28, 0.026, 0.096], [-0.505, 1.044, 0.03], WHITE, { r: 0.006, ...row(4, 0.34) }),
    cut([[-0.12, 0], [0.14, 0], [0.14, 0.035], [0.05, 0.07], [-0.02, 0.1], [-0.12, 0.09]], 0.085, [-0.51, 1.38, 0.03], BLACK, row(4, 0.34)),
    cut([[0.03, 0], [0.13, 0], [0.13, 0.03], [0.05, 0.045], [-0.08, 0.11], [-0.12, 0.1], [-0.105, 0], [-0.09, 0], [-0.075, 0.065]], 0.075, [-0.51, 1.73, 0.03], PLUM, row(4, 0.34)),
  ]),
  display('display-table', 'Display table with folded clothes', 'fashion boutique jumpers jeans low merchandise retail', [1.5, 0.85, 1.018], { tints: [WOOD, METAL] }, [
    box([1.5, 0.045, 0.85], [0, 0.7775, 0], 't1', { r: 0.006 }),
    box([0.05, 0.756, 0.05], [-0.7, 0.378, 0.375], 't2', four(1.4, -0.75)),
    box([1.35, 0.03, 0.05], [0, 0.2, 0.375], 't2', row(2, 0, 0, -0.75)),
    box([0.05, 0.03, 0.7], [-0.7, 0.2, 0], 't2', row(2, 1.4)),
    box([1.4, 0.02, 0.76], [0, 0.222, 0], 't1'),
    ...(['#3f5266', '#c9b99c', '#8e4a45'] as const).map((tone, i) => box([0.29, 0.056, 0.33], [-0.55 + i * 0.36, 0.828, 0.2], tone, { r: 0.02, ...row(3, 0, 0.054) })),
    ...(['#6f8494', '#e4e0d6', '#5c7567', '#b98f3c'] as const).map((tone, i) => box([0.29, 0.056, 0.33], [-0.55 + i * 0.36, 0.828, -0.2], tone, { r: 0.02, ...row(i % 2 ? 4 : 3, 0, 0.054) })),
    box([0.38, 0.24, 0.5], [-0.42, 0.352, 0], '#b98f5e', { r: 0.01, ...row(2, 0.84) }),
    // a card with the price on
    box([0.15, 0.2, 0.006], [0.53, 0.896, 0.2], WHITE, { turn: [-10, 0, 0] }),
    box([0.1, 0.02, 0.006], [0.53, 0.919, 0.1995], CORAL, { turn: [-10, 0, 0] }),
  ]),
  figure('mannequin', 'Mannequin in a dress', 'dummy fashion model window woman clothes boutique', [0.45, 0.45, 1.735], { tints: [{ name: 'Dress', tone: '#a4504a' }] }, [
    rod(0.19, 0.012, [0, 0.006, 0], CHROME),
    box([0.075, 0.05, 0.2], [-0.075, 0.037, 0.045], SKIN, { r: 0.018, ...row(2, 0.15) }),
    rod(0.034, 0.66, [-0.075, 0.38, 0], SKIN, { top: 0.06, ...row(2, 0.15) }),
    lathe([[0, 0.63], [0.225, 0.6], [0.205, 0.75], [0.165, 0.94], [0.112, 1.1]], 't1'),
    rod(0.126, 0.034, [0, 1.1, 0], BLACK),
    lathe([[0.112, 1.1], [0.142, 1.22], [0.146, 1.32], [0.12, 1.4], [0.05, 1.44]], 't1'),
    ...body(1.36, 0.14, SKIN),
  ]),
  figure('mannequin-suit', 'Mannequin in a jacket', 'dummy fashion model window man suit clothes menswear', [0.578, 0.4, 1.795], { tints: [{ name: 'Jacket', tone: '#3a4757' }, { name: 'Trousers', tone: '#7d776b' }] }, [
    rod(0.2, 0.012, [0, 0.006, 0], CHROME),
    box([0.095, 0.08, 0.27], [-0.095, 0.052, 0.05], '#4a3527', { r: 0.024, ...row(2, 0.19) }),
    rod(0.068, 0.78, [-0.095, 0.46, 0], 't2', { top: 0.092, ...row(2, 0.19) }),
    box([0.4, 0.68, 0.24], [0, 1.12, 0], 't1', { r: 0.06 }),
    // the shirt and tie between its lapels, and the edge down the front
    cut([[-0.052, 1.401], [0.052, 1.401], [0.008, 1.16], [-0.008, 1.16]], 0.012, [0, 0, 0.1165], WHITE),
    cut([[-0.014, 1.402], [0.014, 1.402], [0.022, 1.21], [0, 1.18], [-0.022, 1.21]], 0.012, [0, 0, 0.1205], PLUM),
    // both go on up over the slope of the chest, to a collar round the neck
    box([0.104, 0.087, 0.012], [0, 1.4275, 0.0875], WHITE, { turn: [-45, 0, 0] }),
    box([0.028, 0.088, 0.012], [0, 1.4303, 0.0903], PLUM, { turn: [-45, 0, 0] }),
    rod(0.062, 0.034, [0, 1.472, -0.003], WHITE),
    box([0.006, 0.36, 0.006], [0, 0.98, 0.1195], BLACK),
    rod(0.009, 0.006, [0.022, 1.06, 0.121], BLACK, { turn: [90, 0, 0], ...row(2, 0, -0.11) }),
    box([0.088, 0.016, 0.006], [-0.094, 0.98, 0.121], '#2c3643', row(2, 0.188)),
    ...body(1.42, 0.215, 't1'),
  ]),
  figure('dress-form', 'Dress form on a stand', 'tailor dummy dressmaker sewing bust torso mannequin', [0.512, 0.512, 1.56], { tints: [{ name: 'Cover', tone: '#d9cfbc' }] }, [
    lathe([[0, 0.74], [0.148, 0.74], [0.166, 0.84], [0.112, 1.06], [0.152, 1.24], [0.138, 1.36], [0.05, 1.43], [0.046, 1.48], [0, 1.48]], 't1'),
    lathe([[0.05, 1.48], [0.05, 1.5], [0.02, 1.51], [0.026, 1.54], [0, 1.56]], DARK),
    rod(0.018, 0.56, [0, 0.47, 0], DARK),
    side(bent([[0.012, 0.26], [0.1, 0.23], [0.19, 0.1], [0.245, 0.007]], 0.026), 0.03, [0, 0, 0], DARK, ring(4)),
    ball([0.07, 0.07, 0.07], [0, 0.23, 0], DARK),
  ]),

  // ───────────────────────── Baskets and trolleys ─────────────────────────
  display('basket-stack', 'Shopping baskets, a stack', 'supermarket hand carry entrance plastic handles', [0.5, 0.352, 0.617], { tints: [{ name: 'Baskets', tone: '#b63a32' }] }, [
    box([0.46, 0.05, 0.32], [0, 0.065, 0], CHARCOAL, { r: 0.01 }),
    rod(0.024, 0.02, [-0.19, 0.024, 0.12], BLACK, { turn: [0, 0, 90], ...four(0.38, -0.24) }),
    box([0.4, 0.31, 0.26], [0, 0.235, 0], 't1', { r: 0.02 }),
    // the rims of those that are under the top one
    box([0.47, 0.024, 0.32], [0, 0.29, 0], 't1', { r: 0.006, ...row(4, 0, 0.052) }),
    // and the top one, which can be looked into
    box([0.41, 0.006, 0.27], [0, 0.385, 0], 't1'),
    ...[1, -1].map((k) => cut([[-0.217, -0.085], [0.217, -0.085], [0.235, 0.085], [-0.235, 0.085]], 0.008, [0, 0.468, 0.148 * k], 't1', { turn: [6 * k, 0, 0] })),
    ...[1, -1].map((k) => box([0.008, 0.17, 0.308], [0.222 * k, 0.468, 0], 't1', { turn: [0, 0, -6 * k] })),
    box([0.5, 0.022, 0.018], [0, 0.552, 0.167], 't1', { r: 0.006, ...row(2, 0, 0, -0.334) }),
    box([0.018, 0.022, 0.34], [-0.241, 0.552, 0], 't1', { r: 0.006, ...row(2, 0.482) }),
    box([0.022, 0.1, 0.004], [-0.171, 0.462, 0.151], '#332b2a', { turn: [6, 0, 0], ...row(10, 0.038) }),
    cut(bent([[-0.238, 0.55], [-0.2, 0.61], [0.2, 0.61], [0.238, 0.55]], 0.014), 0.014, [0, 0, 0.05], BLACK, row(2, 0, 0, -0.1)),
  ]),
  display('shop-trolley', 'Shopping trolley', 'supermarket cart wire push wheels', [0.544, 0.948, 1.008], { tints: [{ name: 'Handle', tone: '#2f5f9e' }], above: plan([...trolleyAbove(0.004), [[-0.19, -0.3], [0.19, -0.3], [0.155, 0.4], [-0.155, 0.4]]]) }, [
    ...wires(),
    box([0.006, 0.006, 0.68], [-0.16, 0.482, 0.04], STEEL, row(5, 0.08)),
    // the flap at the back, which the next one lifts, and the board of its child seat
    upright(0.43, [-0.19, 0.69, -0.377], { turn: [-12, 0, 0], ...row(5, 0.095) }),
    box([0.4, 0.006, 0.006], [0, 0.483, -0.333], STEEL, row(2, 0, 0.207, -0.044)),
    box([0.44, 0.15, 0.012], [0, 0.82, -0.396], 't1', { r: 0.004, turn: [-12, 0, 0] }),
  ]),
  display('shop-trolleys', 'Shopping trolleys, a row of four', 'supermarket carts wire push nested park bay', [0.54, 1.668, 1.008], { tints: [{ name: 'Handles', tone: '#2f5f9e' }], above: plan([0.364, 0.124, -0.116, -0.356].flatMap(trolleyAbove)) }, wires(4)),
  // ───────────────────────── Trying things on, and reading ─────────────────────────
  display('changing-cubicle', 'Changing cubicle with a curtain', 'fitting room try on clothes fashion mirror boutique dressing', [1.04, 1.04, 2.1], { tints: [{ name: 'Walls', tone: '#d9cbb0' }, { name: 'Curtain', tone: '#5b6b78' }] }, [
    box([1.04, 2.1, 0.03], [0, 1.05, -0.505], 't1', { r: 0.003 }),
    box([0.03, 2.1, 1.01], [-0.505, 1.05, 0.015], 't1', { r: 0.003, ...row(2, 1.01) }),
    rod(0.015, 0.98, [0, 2.0, 0.44], CHROME, { turn: [0, 0, 90] }),
    // drawn half across, in folds
    ...pleats([-0.47, 0.44], [-0.02, 0.44], 10, 0.034, [0.105, 1.99], 't2'),
    box([0.42, 1.5, 0.012], [0.12, 1.1, -0.485], '#c3d0d6'),
    box([0.46, 1.54, 0.008], [0.12, 1.1, -0.488], CHROME),
    box([0.34, 0.04, 0.34], [-0.32, 0.45, -0.32], OAK, { r: 0.008 }),
    box([0.03, 0.43, 0.03], [-0.46, 0.215, -0.18], OAK, four(0.28, -0.28)),
    rod(0.012, 0.06, [0.465, 1.7, -0.2], CHROME, { turn: [0, 0, 90], ...row(2, 0, 0, 0.3) }),
  ]),
  display('card-rack', 'Card rack that turns', 'greeting cards postcards spinner carousel birthday stationery', [0.48, 0.48, 1.7], { tints: [{ name: 'Stand', tone: WHITE }], above: plan([oval(0.24, 0.24, 20), oblong(0, 0, 0.34, 0.34), oblong(0, 0, 0.27, 0.27)]) }, [
    lathe([[0, 0], [0.24, 0], [0.24, 0.02], [0.04, 0.05], [0.03, 0.12]], CHARCOAL),
    rod(0.024, 0.3, [0, 0.2, 0], CHROME),
    box([0.3, 1.32, 0.3], [0, 0.98, 0], 't1', { r: 0.006 }),
    // two cards beside one another on each face, and on every other row a wide one, with a place for what it says
    ...([[CORAL, -0.08, 0], [HONEY, 0.08, 0], [FOREST, 0, 1], [PLUM, -0.08, 2], [MIST, 0.08, 2], [SEA, 0, 3]] as const).map(([tone, x, i]) => box([x ? 0.14 : 0.29, 0.205, 0.004], [x, 0.492 + i * 0.31, 0.18], tone, { turn: [-9, 0, 0], ...ring(4) })),
    box([0.13, 0.07, 0.004], [0, 0.832, 0.1784], CREAM, { turn: [-9, 0, 0], ...ring(4) }),
    // the tray that each row of them stands in
    box([0.4, 0.04, 0.4], [0, 0.386, 0], 't1', { r: 0.006, ...row(4, 0, 0.31) }),
    box([0.36, 0.06, 0.36], [0, 1.67, 0], CHARCOAL, { r: 0.012 }),
  ]),
  display('magazine-rack', 'Magazine rack', 'newspapers papers stand newsagent comics waiting room shelves', [0.95, 0.42, 1.5], { solid: true, tints: [WOOD] }, [
    side([[0.21, 0], [0.21, 0.3], [-0.12, 1.5], [-0.21, 1.5], [-0.21, 0]], 0.022, [-0.464, 0, 0], 't1', row(2, 0.928)),
    box([0.906, 0.24, 0.36], [0, 0.12, 0], 't1'),
    // four boards to lean on, and a ledge to stand in at the foot of each. Every one is a hair further back than what is under it, or a line shows on the back
    box([0.906, 0.272, 0.014], onRack(0, 0.016, 0), 't1', { turn: [-15, 0, 0], ...row(4, 0, 0.298, -0.081) }),
    box([0.906, 0.058, 0.066], onRack(0, -0.129, 0.0262), 't1', { turn: [-15, 0, 0], ...row(4, 0, 0.298, -0.081) }),
    // four magazines to a step, or three newspapers, each with its name along the top
    ...[[CORAL, MIST], [SEA, HONEY], [FOREST, OAT], [PLUM, CLAY]].flatMap((set, i): Shape[] => {
      const [n, step] = i % 2 ? [3, 0.3] : [4, 0.224]
      const from = ((1 - n) / 2) * step
      return [
        ...set.map((tone, k) => box([step - 0.02, 0.28, 0.008], onRack(from + k * step, 0.002 + i * 0.3088, 0.0115 - i * 0.0011), tone, { turn: [-15, 0, 0], ...(n - k > 2 ? row(2, step * 2) : {}) })),
        box([step - 0.075, 0.03, 0.004], onRack(from, 0.112 + i * 0.3088, 0.0175 - i * 0.0011), WHITE, { turn: [-15, 0, 0], ...row(n, step) }),
      ]
    }),
  ]),

  // ───────────────────────── Outside the door, and waiting in line ─────────────────────────
  display('pavement-sign', 'A-board', 'pavement sign sandwich chalkboard blackboard frame cafe pub outside menu advertising folding street', [0.6, 0.553, 1], { tints: [{ name: 'Frame', tone: OAK }] }, [
    ...[1, -1].flatMap((k): Shape[] => {
      const foot: V3 = [0, 0.003, 0.262 * k]
      const more = { turn: [-13 * k, 0, 0] as V3 }
      return [
        cut([[-0.3, 0], [-0.245, 0], [-0.245, 0.1], [0.245, 0.1], [0.245, 0], [0.3, 0], [0.3, 1.02], [-0.3, 1.02]], 0.03, foot, 't1', more),
        box([0.5, 0.8, 0.008], lean(-13 * k, foot, [0, 0.565, 0.0165 * k]), '#2b3230', more),
        box([0.3, 0.06, 0.004], lean(-13 * k, foot, [0, 0.85, 0.022 * k]), WHITE, more),
        ...[0.7, 0.62, 0.54].map((y, i) => box([[0.38, 0.32, 0.36][i], 0.022, 0.004], lean(-13 * k, foot, [0, y, 0.022 * k]), CREAM, more)),
        cut([[-0.13, -0.02], [0.04, -0.02], [0.04, -0.06], [0.13, 0], [0.04, 0.06], [0.04, 0.02], [-0.13, 0.02]], 0.004, lean(-13 * k, foot, [0, 0.34, 0.022 * k]), HONEY, more),
      ]
    }),
  ]),
  display('queue-barrier', 'Queue barrier with a belt', 'post stanchion retractable line crowd bank airport waiting', [2.1, 0.34, 0.98], { tints: [{ name: 'Belt', tone: '#2f5f9e' }] }, [
    lathe([[0, 0], [0.17, 0], [0.17, 0.018], [0.05, 0.036], [0.031, 0.05], [0.031, 0.88]], '#55595e', { at: [-0.88, 0, 0], ...row(2, 1.76) }),
    rod(0.038, 0.11, [-0.88, 0.925, 0], BLACK, row(2, 1.76)),
    box([1.7, 0.05, 0.004], [0, 0.925, 0], 't1'),
  ]),
  display('rope-barrier', 'Rope barrier, brass posts', 'queue post stanchion velvet red hotel theatre cinema crowd line', [1.6, 0.32, 0.99], { tints: [{ name: 'Rope', tone: '#8c2f35' }] }, [
    lathe([[0, 0], [0.16, 0], [0.16, 0.02], [0.05, 0.05], [0.025, 0.07], [0.025, 0.86], [0.038, 0.88], [0.038, 0.91], [0.016, 0.93]], BRASS, { at: [-0.64, 0, 0], ...row(2, 1.28) }),
    ball([0.07, 0.07, 0.07], [-0.64, 0.955, 0], BRASS, row(2, 1.28)),
    cut(bent([[-0.57, 0.87], [-0.46, 0.76], [-0.26, 0.64], [0, 0.6], [0.26, 0.64], [0.46, 0.76], [0.57, 0.87]], 0.036), 0.036, [0, 0, 0], 't1'),
    box([0.06, 0.03, 0.03], [-0.592, 0.876, 0], BRASS, { r: 0.006, ...row(2, 1.184) }),
  ]),
  // ───────────────────────── Food ─────────────────────────
  display('bread-rack', 'Bread rack with loaves', 'bakery baker baguettes rolls shelves farm', [1.04, 0.501, 1.75], { solid: true, tints: [WOOD] }, [
    box([0.04, 1.75, 0.04], [-0.5, 0.875, -0.23], 't1', row(2, 1)),
    box([0.04, 1.5, 0.04], [-0.5, 0.75, 0.23], 't1', row(2, 1)),
    box([0.04, 0.03, 0.42], [-0.5, 0.1, 0], 't1', row(2, 1)),
    box([0.96, 0.24, 0.022], [0, 1.625, -0.23], '#3a3f3c'),
    box([0.5, 0.05, 0.006], [0, 1.63, -0.217], CREAM),
    ...[0, 1, 2, 3].flatMap((i): Shape[] => {
      const [at, more]: [V3, { turn: V3 }] = [[0, 0.24 + i * 0.36, 0], { turn: [14, 0, 0] }]
      const loaf = [
        box([0.075, 0.062, 0.44], lean(14, at, [-0.375, 0.038, -0.01]), '#c58b4c', { r: 0.028, ...more, ...row(6, 0.15) }),
        box([0.165, 0.13, 0.28], lean(14, at, [-0.345, 0.072, 0]), '#a9703a', { r: 0.045, ...more, ...row(4, 0.23) }),
        box([0.2, 0.11, 0.21], lean(14, at, [-0.345, 0.06, 0.04]), '#8f5a30', { r: 0.05, ...more, ...row(4, 0.23) }),
        box([0.13, 0.075, 0.12], lean(14, at, [-0.345, 0.044, 0.1]), '#d0a161', { r: 0.032, ...more, ...times(row(4, 0.23), row(2, 0, 0.0411, -0.165)) }),
      ][i]
      return [box([0.96, 0.018, 0.48], at, 't1', more), box([0.96, 0.06, 0.016], lean(14, at, [0, 0.03, 0.236]), 't1', more), loaf]
    }),
  ]),
  display('fruit-stand', 'Fruit and veg stand', 'greengrocer vegetables market grocer crates apples oranges farm', [1.46, 0.84, 1.145], { solid: true, tints: [{ name: 'Crates', tone: PINE }, { name: 'Stand', tone: '#46584c' }], above: plan([
    oblong(0, 0, 1.46, 0.84),
    ...[-0.495, 0, 0.495].flatMap((x) => [-0.206, 0.2].flatMap((z) => [oblong(x, z, 0.47, 0.376), ...[-0.135, 0, 0.135].map((a) => oval(0.055, 0.055, 8, x + a, z))])),
  ]) }, [
    side([[-0.42, 0], [0.42, 0], [0.42, 0.42], [0.06, 0.55], [0.02, 0.8], [-0.36, 0.94], [-0.42, 0.94]], 0.03, [-0.7, 0, 0], 't2', row(2, 1.4)),
    box([1.38, 0.4, 0.024], [0, 0.236, 0.352], 't2'),
    box([1.38, 0.3, 0.024], [0, 0.676, -0.068], 't2'),
    box([1.38, 0.86, 0.024], [0, 0.47, -0.4], 't2'),
    ...[0, 1].flatMap((j): Shape[] => {
      const at: V3 = [0, 0.56 + j * 0.395, 0.2 - j * 0.406]
      const more = { turn: [20, 0, 0] as V3 }
      const fruit = (i: number, tone: string, size: V3, n: number, step: number, y: number, k = -0.15) => box(size, lean(20, at, [i * 0.495 - (step * (n - 1)) / 2, y, 0.075]), tone, { r: mm(Math.min(...size) * 0.36), ...more, ...times(row(n, step), row(2, 0, k * -Math.sin((20 * Math.PI) / 180), k * Math.cos((20 * Math.PI) / 180))) })
      return [
        box([0.47, 0.15, 0.4], lean(20, at, [-0.495, 0, 0]), 't1', { ...more, ...row(3, 0.495) }),
        ...([['#a8382f', '#d98a2e', '#6d8f4e'], ['#d6b23c', '#7b8f3f', '#a5794b']][j]).map((tone, i) => box([0.43, 0.06, 0.36], lean(20, at, [(i - 1) * 0.495, 0.072, 0]), tone, { r: 0.02, ...more })),
        ...(j ? [fruit(-1, '#e0c04c', [0.11, 0.08, 0.09], 3, 0.135, 0.115), fruit(0, '#88a04a', [0.1, 0.1, 0.1], 3, 0.135, 0.12), fruit(1, '#b98d5b', [0.12, 0.085, 0.1], 3, 0.135, 0.11)] : [fruit(-1, '#b9423a', [0.1, 0.095, 0.1], 3, 0.135, 0.12), fruit(0, '#e09a3c', [0.1, 0.1, 0.1], 3, 0.135, 0.12), fruit(1, '#7fa35a', [0.17, 0.14, 0.16], 2, 0.2, 0.13, -0.17)]),
        box([0.16, 0.1, 0.006], lean(20, at, [-0.495, 0.02, 0.205]), WHITE, { ...more, ...row(3, 0.495) }),
      ]
    }),
  ]),
  display('flower-stand', 'Flower stand', 'florist buckets blooms bouquets steps market', [1.2, 0.8, 0.978], { tints: [WOOD, { name: 'Buckets', tone: '#8d9297' }], above: plan([
    oblong(0, -0.2, 1.2, 0.4),
    oblong(0, 0.2, 1.2, 0.4),
    // each bunch as a flower, with its petals
    ...[-0.38, 0, 0.38].flatMap((x) => [-0.2, 0.2].flatMap((z) => [arc(1, 0, 337.5, 15).map(([a, b], i): P2 => [x + a * (i % 2 ? 0.1 : 0.14), z + b * (i % 2 ? 0.1 : 0.14)]), oval(0.045, 0.045, 8, x, z)])),
  ]) }, [
    box([1.2, 0.025, 0.4], [0, 0.23, 0.2], 't1', { r: 0.004 }),
    box([1.2, 0.025, 0.4], [0, 0.53, -0.2], 't1', { r: 0.004 }),
    box([0.03, 0.22, 0.38], [-0.56, 0.11, 0.2], 't1', row(2, 1.12)),
    box([0.03, 0.52, 0.38], [-0.56, 0.26, -0.2], 't1', row(2, 1.12)),
    box([1.09, 0.06, 0.022], [0, 0.185, 0.36], 't1'),
    lathe([[0, 0], [0.1, 0], [0.13, 0.27], [0, 0.27]], 't2', { at: [-0.38, 0.242, 0.2], ...times(row(3, 0.38), row(2, 0, 0.3, -0.4)) }),
    ball([0.2, 0.2, 0.2], [-0.38, 0.55, 0.2], DEEP_LEAF, times(row(3, 0.38), row(2, 0, 0.3, -0.4))),
    ...([['#c4504a', -1, 0], ['#e2b440', 0, 0], ['#efe9dd', 1, 0], ['#d98aa0', -1, 1], ['#7a6aa8', 0, 1], ['#d9702b', 1, 1]] as const).map(([tone, i, j]) => box([0.105, 0.085, 0.105], [i * 0.38 - 0.065, 0.635 + j * 0.3, 0.265 - j * 0.4], tone, { r: 0.03, ...four(0.13, -0.13) })),
  ]),

  // ───────────────────────── And to show things off ─────────────────────────
  display('dump-bin', 'Dump bin for offers', 'sale clearance bargain promotion cardboard display basket', [0.62, 0.62, 1.4], { tints: [{ name: 'Bin', tone: '#b63a32' }] }, [
    box([0.6, 0.66, 0.6], [0, 0.33, 0], 't1'),
    box([0.62, 0.1, 0.02], [0, 0.7, 0.3], 't1', row(2, 0, 0, -0.6)),
    box([0.02, 0.1, 0.58], [-0.3, 0.7, 0], 't1', row(2, 0.6)),
    box([0.44, 0.12, 0.006], [0, 0.46, 0.301], WHITE),
    box([0.3, 0.05, 0.006], [0, 0.32, 0.301], HONEY),
    // tipped in anyhow
    box([0.2, 0.12, 0.14], [-0.16, 0.7, 0.14], HONEY, { turn: [12, 24, 8] }),
    box([0.18, 0.14, 0.12], [0.14, 0.7, 0.15], SEA, { turn: [-14, -30, 10] }),
    box([0.2, 0.12, 0.16], [-0.15, 0.7, -0.13], FOREST, { turn: [8, -50, -12] }),
    box([0.22, 0.13, 0.13], [0.13, 0.7, -0.12], OAT, { turn: [-10, 40, 14] }),
    box([0.17, 0.12, 0.13], [0, 0.75, 0.02], PLUM, { turn: [16, 15, -14] }),
    box([0.16, 0.11, 0.12], [0.2, 0.73, 0.02], CLAY, { turn: [20, 60, 6] }),
    box([0.15, 0.1, 0.12], [-0.2, 0.74, 0.0], MIST, { turn: [-6, 70, 18] }),
    box([0.024, 0.7, 0.012], [-0.2, 1.05, -0.294], CHROME, row(2, 0.4)),
    box([0.56, 0.26, 0.012], [0, 1.27, -0.282], 't1'),
    box([0.38, 0.07, 0.004], [0, 1.3, -0.275], WHITE),
    box([0.26, 0.035, 0.004], [0, 1.2, -0.275], HONEY),
  ]),
  display('slat-wall', 'Slatted wall with hooks and goods', 'slatwall panel pegs phone accessories hanging packets retail', [1.2, 0.252, 2.4], { stands: 'wall', tints: [{ name: 'Wall', tone: '#d9cbb0' }] }, [
    // a groove every 15 cm: the board behind is what is seen in it
    box([1.2, 2.4, 0.024], [0, 1.2, -0.115], '#94815f'),
    box([1.196, 0.134, 0.012], [0, 0.068, -0.097], 't1', row(16, 0, 0.151)),
    // each hook goes into a groove, with packets hung on it
    ...([[CORAL, 1.05, 0.27], [SEA, 1.503, 0.27], [HONEY, 1.956, 0.22]] as const).flatMap(([tone, y, high]) => [
      box([high * 0.76, high, 0.07], [-0.42, y + 0.02 - high / 2, -0.02], tone, row(4, 0.28)),
      box([0.008, 0.008, 0.23], [-0.42, y, 0.01], CHROME, row(4, 0.28)),
    ]),
    // and a shelf with boxes
    box([1.1, 0.018, 0.21], [0, 0.445, 0], LIGHT_GREY),
    ...([[FOREST, -0.36, 0.26], [OAT, -0.1, 0.2], [PLUM, 0.24, 0.3]] as const).map(([tone, x, w]) => box([w, 0.15, 0.15], [x, 0.528, 0.005], tone, { r: 0.004 })),
  ]),
  display('glass-tower', 'Glass tower for display', 'cabinet showcase vitrine ornaments jewellery museum trophies', [0.45, 0.45, 1.8], { solid: true, tints: [{ name: 'Frame', tone: CHARCOAL }], above: plan([oblong(0, 0, 0.45, 0.45), oblong(0, 0, 0.4, 0.4), oval(0.13, 0.13, 14), oval(0.05, 0.05, 8)]) }, [
    box([0.45, 0.36, 0.45], [0, 0.18, 0], 't1', { r: 0.004 }),
    box([0.45, 0.1, 0.45], [0, 1.75, 0], 't1', { r: 0.004 }),
    box([0.018, 1.36, 0.018], [-0.212, 1.03, 0.212], CHROME, four(0.424, -0.424)),
    box([0.41, 0.008, 0.41], [0, 0.8, 0], GLASS, row(2, 0, 0.42)),
    box([0.03, 0.05, 0.012], [0.19, 0.84, 0.216], CHROME, { r: 0.003 }),
    lathe([[0, 0], [0.05, 0], [0.085, 0.09], [0.07, 0.17], [0.03, 0.22], [0.045, 0.27], [0, 0.26]], SEA, { at: [0, 0.36, 0] }),
    lathe([[0, 0], [0.045, 0], [0.05, 0.02], [0.13, 0.09], [0.115, 0.09], [0, 0.03]], '#c9774f', { at: [0, 0.804, 0] }),
    box([0.09, 0.05, 0.09], [0, 1.249, 0], BLACK, { r: 0.004 }),
    ball([0.13, 0.19, 0.13], [0, 1.36, 0], '#d9cdb6'),
  ]),
  display('plinth', 'Plinth', 'gallery stand pedestal podium white block sculpture museum', [0.4, 0.4, 1], { solid: true, top: true, tints: [{ name: 'Plinth', tone: WHITE }] }, [
    box([0.36, 0.03, 0.36], [0, 0.015, 0], GREY),
    box([0.4, 0.972, 0.4], [0, 0.514, 0], 't1', { r: 0.003 }),
  ]),
  display('leaflet-stand', 'Leaflet stand', 'brochures literature holder a4 flyers estate agent reception', [0.36, 0.34, 1.507], { tints: [{ name: 'Stand', tone: CHROME }] }, [
    box([0.36, 0.016, 0.34], [0, 0.008, 0], CHARCOAL, { r: 0.004 }),
    box([0.03, 1.48, 0.022], [-0.075, 0.755, -0.05], 't1', row(2, 0.15)),
    ...[CORAL, SEA, HONEY, FOREST].flatMap((tone, i): Shape[] => {
      const [at, more]: [V3, { turn: V3 }] = [[0, 0.42 + i * 0.31, 0], { turn: [-20, 0, 0] }]
      return [
        box([0.235, 0.29, 0.006], at, 't1', more),
        box([0.235, 0.006, 0.036], lean(-20, at, [0, -0.142, 0.016]), 't1', more),
        box([0.235, 0.09, 0.005], lean(-20, at, [0, -0.1, 0.034]), 't1', more),
        box([0.21, 0.297, 0.02], lean(-20, at, [0, 0.01, 0.014]), tone, more),
        box([0.15, 0.04, 0.004], lean(-20, at, [0, 0.11, 0.025]), WHITE, more),
      ]
    }),
  ]),
  display('banner-stand', 'Roller banner', 'pull up stand advert exhibition event reception sign popup', [0.87, 0.3, 2.07], { tints: [{ name: 'Banner', tone: SEA }, { name: 'Strip', tone: HONEY }], above: plan([oblong(-0.3, 0, 0.036, 0.3), oblong(0.3, 0, 0.036, 0.3), oblong(0, 0, 0.87, 0.1), oblong(0, 0, 0.85, 0.02)]) }, [
    // what it is rolled up in, on two feet that turn out from under it, and the pole behind that holds it up
    side([[-0.05, 0.012], [0.05, 0.012], [0.05, 0.05], [0.028, 0.082], [-0.028, 0.082], [-0.05, 0.05]], 0.87, [0, 0, 0], CHROME),
    box([0.036, 0.014, 0.3], [-0.3, 0.007, 0], CHROME, { r: 0.004, ...row(2, 0.6) }),
    rod(0.009, 1.98, [0, 1.05, -0.03], STEEL),
    box([0.03, 0.02, 0.044], [0, 2.046, -0.02], IRON),
    box([0.86, 0.024, 0.02], [0, 2.058, 0], CHROME, { r: 0.004 }),
    box([0.85, 1.98, 0.004], [0, 1.06, -0.002], LIGHT_GREY),
    box([0.85, 1.98, 0.004], [0, 1.06, 0.002], 't1'),
    ...wrote('COME IN', 0.11, [0, 1.76, 0.006], WHITE),
    // a picture: hills with the sun over them
    box([0.85, 0.62, 0.004], [0, 1.31, 0.006], MIST),
    rod(0.07, 0.004, [0.2, 1.47, 0.008], '#f0d58a', { turn: [90, 0, 0] }),
    cut([[-0.425, -0.31], [0.425, -0.31], [0.425, -0.1], [0.24, 0], [0.02, -0.14], [-0.2, 0.06], [-0.425, -0.06]], 0.004, [0, 1.31, 0.009], FOREST),
    box([0.62, 0.03, 0.004], [0, 0.86, 0.006], WHITE, row(3, 0, -0.07)),
    box([0.85, 0.2, 0.004], [0, 0.38, 0.006], 't2'),
    box([0.5, 0.05, 0.004], [0, 0.38, 0.009], WHITE),
  ]),
]
