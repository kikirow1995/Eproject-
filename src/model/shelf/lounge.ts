// Sofas, tables, cabinets and fires for a living room.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { bar, books, carcass, dark, doors, drawers, fronted, hoop, leaf, leg, lift, oblong, oval, pad, PALE_GAP, plant, pull, SIDEWAYS, tub, tube, vase, willow } from './storage'
import { BLACK, BLUSH, BRASS, CHARCOAL, DARK_WOOD, DEEP_GREEN, GLASS, IRON, LINEN, MUSTARD, NAVY, OAK, OATMEAL, RUST, SAGE, STEEL, STONE, TEAL, TERRACOTTA, WALNUT, WHITE } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const sofa = family('item', 'Seating', 'SOF')
const armchair = family('item', 'Seating', 'ARM')
const chair = family('item', 'Seating', 'CHR')
const swivel = family('item', 'Seating', 'OCH')
const stool = family('item', 'Seating', 'STL')
const bench = family('item', 'Seating', 'BEN')
const fire = family('item', 'Heating and water', 'FIR')
const table = family('item', 'Tables and desks', 'TBL')
const cabinet = family('item', 'Storage', 'CBD')

/** The same the other way round, for what is sold left and right. */
export const flip = (parts: Shape[]): Shape[] =>
  parts.map((x) => {
    const [a, b, c] = x.turn ?? [0, 0, 0]
    return {
      ...x,
      at: [mm(-x.at[0]), x.at[1], x.at[2]],
      ...(x.turn && { turn: [a, mm(-b), mm(-c)] }),
      ...(x.s === 'push' && { pts: x.pts.map(([p, q]): P2 => [mm(-p), q]) }),
      ...(x.again && { again: x.again.map((g) => ('by' in g ? { n: g.n, by: [mm(-g.by[0]), g.by[1], g.by[2]] } : g)) }),
    } as Shape
  })

/** A sofa's foot, and a cushion thrown on it. */
const foot = (at: V3, more = {}) => bar(0.022, 0.12, at, DARK_WOOD, { top: 0.028, ...more })
const scatter = (at: V3, lean: number, round: number, tone: string, size = 0.42) => box([size, size, 0.13], at, tone, { r: 0.045, turn: [lean, round, 0] })

/** Along the wall and round the corner of it: three seats and one more. The long side is on the left. */
const CORNER: Shape[] = [
  foot([-1.17, 0.06, -0.82], row(2, 2.34)),
  foot([1.17, 0.06, -0.08]),
  foot([-1.17, 0.06, 0.82], row(2, 0.74)),
  // the back and the arms come right down past the rails, which are a little in from them
  box([2.3, 0.2, 0.84], [-0.05, 0.225, -0.43], 't1', { r: 0.025 }),
  box([0.85, 0.2, 0.9], [-0.785, 0.225, 0.4], 't1', { r: 0.025 }),
  box([2.48, 0.73, 0.2], [0, 0.485, -0.8], 't1', { r: 0.06 }),
  box([0.2, 0.724, 1.64], [-1.15, 0.483, 0.08], 't1', { r: 0.06 }),
  box([0.2, 0.5, 0.88], [1.15, 0.37, -0.44], 't1', { r: 0.055 }),
  box([0.72, 0.5, 0.2], [-0.71, 0.37, 0.795], 't1', { r: 0.055 }),
  box([0.69, 0.17, 0.71], [-0.7, 0.4, -0.335], 't2', { r: 0.045, ...row(3, 0.7) }),
  box([0.69, 0.17, 0.67], [-0.7, 0.4, 0.36], 't2', { r: 0.045 }),
  box([0.67, 0.43, 0.17], [-0.7, 0.635, -0.63], 't2', { r: 0.065, turn: [-9, 0, 0], ...row(3, 0.7) }),
  box([0.17, 0.43, 0.55], [-0.98, 0.635, -0.25], 't2', { r: 0.065, turn: [0, 0, 9] }),
  box([0.17, 0.43, 0.65], [-0.98, 0.635, 0.36], 't2', { r: 0.065, turn: [0, 0, 9] }),
  scatter([-0.76, 0.64, -0.42], -16, 45, 't3'),
  scatter([0.8, 0.64, -0.4], -18, -24, 't3'),
]
/** Three seats, and the one on the left made long enough to put your feet up. */
const CHAISE: Shape[] = [
  foot([-1.22, 0.06, -0.7], row(2, 2.44)),
  foot([1.22, 0.06, 0.05]),
  foot([-1.03, 0.06, 0.69], row(2, 0.6)),
  box([2.42, 0.2, 0.84], [0, 0.225, -0.305], 't1', { r: 0.025 }),
  box([0.72, 0.2, 0.72], [-0.73, 0.225, 0.4], 't1', { r: 0.025 }),
  box([2.58, 0.73, 0.2], [0, 0.485, -0.675], 't1', { r: 0.06 }),
  box([0.2, 0.5, 0.88], [-1.2, 0.37, -0.315], 't1', { r: 0.055, ...row(2, 2.4) }),
  box([0.72, 0.17, 1.33], [-0.73, 0.4, 0.11], 't2', { r: 0.045 }),
  box([0.72, 0.17, 0.71], [0, 0.4, -0.2], 't2', { r: 0.045, ...row(2, 0.73) }),
  box([0.7, 0.43, 0.17], [-0.73, 0.635, -0.505], 't2', { r: 0.065, turn: [-9, 0, 0], ...row(3, 0.73) }),
  scatter([-0.86, 0.64, -0.3], -20, 18, 't3'),
  scatter([0.84, 0.64, -0.3], -20, -16, 't3'),
]

/** Deep buttoning: rows of diamonds, each stuffed, and one more in every other row, with a button where their corners meet. It faces out. */
export const buttoned = (n: number, side: number, [x, y, z]: V3, tone: string, button: string): Shape[] => {
  const wide = side * Math.SQRT2
  return [
    box([side, side, 0.07], [x - (wide * (n - 1)) / 2, y, z], tone, { r: mm(side * 0.17), turn: [0, 0, 45], ...row(n, wide) }),
    box([side, side, 0.07], [x - (wide * n) / 2, y + wide / 2, z], tone, { r: mm(side * 0.17), turn: [0, 0, 45], ...row(n + 1, wide) }),
    lathe([[0.024, 0], [0, 0.026]], button, { at: [mm(x - (wide * (n - 1)) / 2), mm(y + wide / 2), mm(z - 0.008)], turn: [90, 0, 0], ...row(n, wide) }),
  ]
}

/** Low, all of one height, and buttoned. */
const CHESTERFIELD: Shape[] = [
  bar(0.03, 0.12, [-0.93, 0.06, 0.38], DARK_WOOD, { top: 0.04, ...four(1.86, -0.76) }),
  box([1.98, 0.17, 0.86], [0, 0.205, 0], 't1', { r: 0.02 }),
  box([0.17, 0.36, 0.88], [-0.93, 0.46, 0.005], 't1', { r: 0.02, ...row(2, 1.86) }),
  rod(0.115, 0.92, [-0.935, 0.635, 0.005], 't1', { turn: [90, 0, 0], ...row(2, 1.87) }),
  rod(0.075, 0.94, [-0.935, 0.635, 0.005], 't1', { turn: [90, 0, 0], ...row(2, 1.87) }),
  box([1.8, 0.4, 0.2], [0, 0.46, -0.34], 't1'),
  rod(0.115, 1.87, [0, 0.635, -0.345], 't1', { turn: [0, 0, 90] }),
  ...buttoned(6, 0.19, [0, 0.46, -0.215], 't1', '#4a3020'),
  box([0.553, 0.15, 0.64], [-0.557, 0.355, 0.11], 't1', { r: 0.045, ...row(3, 0.557) }),
]

/** And on the plan: its back and its arms, all of one width, and the three cushions between them. */
const ROLLED: P2[][] = [oblong(2, 0.86), oblong(1.9, 0.23, 0, -0.35), ...[-0.935, 0.935].map((x) => oblong(0.23, 0.93, x, 0)), ...[-0.557, 0, 0.557].map((x) => oblong(0.55, 0.64, x, 0.105))]

/** The side of a wing from the back of the chair to its front: high at the back, curving in over the arm. */
const WINGED: P2[] = [[-0.33, 0.45], [-0.02, 0.45], [-0.03, 0.62], [-0.1, 0.7], [-0.13, 0.79], [-0.11, 0.9], [-0.13, 0.99], [-0.2, 1.05], [-0.3, 1.07], [-0.4, 1.06]]
const WING: Shape[] = [
  bar(0.018, 0.2, [-0.28, 0.1, 0.33], DARK_WOOD, { top: 0.026, ...four(0.56, -0.6) }),
  box([0.58, 0.16, 0.62], [0, 0.28, 0.035], 't1', { r: 0.025 }),
  // the back goes down behind the seat, and the wings turn out a little
  box([0.61, 0.88, 0.13], [0, 0.645, -0.31], 't1', { r: 0.045, turn: [-8, 0, 0] }),
  cut(WINGED, 0.07, [-0.31, 0, 0], 't1', { turn: [0, -94, 0] }),
  cut(WINGED, 0.07, [0.31, 0, 0], 't1', { turn: [0, -86, 0] }),
  box([0.1, 0.4, 0.66], [-0.32, 0.4, 0.035], 't1', { r: 0.03, ...row(2, 0.64) }),
  rod(0.062, 0.655, [-0.328, 0.6, 0.0475], 't1', { turn: [90, 0, 0], ...row(2, 0.656) }),
  box([0.53, 0.14, 0.6], [0, 0.435, 0.085], 't2', { r: 0.045 }),
  box([0.42, 0.22, 0.12], [0, 0.61, -0.16], 't2', { r: 0.045, turn: [-12, 0, 0] }),
]

/** A bean bag: what it lies on, and the rest of it slumped to the back, with a hollow to sit in between them. */
const BAG: P2[] = [[0.44, 0.02], [0.44, 0.12], [0.36, 0.28], [0.22, 0.41], [0.08, 0.52], [0, 0.55]]
const SLUMP: V3 = [0, 0.17, -0.07]
/** The seams of it, each up one side and down the other, a third of the way round from the last. They lean as it does, and are turned round it before they lean. */
const SEAMS: V3[] = [[-22, 0, 0], [-38.94, 53.414, -32.977], [-141.06, 53.414, -147.023]]
const SEAM: P2[] = [...BAG.map(([x, y]): P2 => [x && x + 0.005, y + 0.004]), ...BAG.slice(0, -1).reverse().map(([x, y]): P2 => [-x - 0.005, y + 0.004])]

/** The top of a round table, so thick and with its face so high up. It is cut out and not turned, which has more sides to it: they show on what is this big. */
export const disc = (r: number, thick: number, y: number, tone: string): Shape => cut(oval(32, r), thick, [0, y - thick / 2, 0], tone, { turn: [90, 0, 0] })
/** A plain table: its top, and a leg at each corner. How far across, back to front and up, and where its middle is. */
const small = (w: number, d: number, h: number, z: number): Shape[] => [
  box([w, 0.024, d], [0, h - 0.012, z], 't1', { r: 0.006 }),
  box([0.028, h - 0.024, 0.028], [-w / 2 + 0.03, (h - 0.024) / 2, z + d / 2 - 0.03], 't2', { r: 0.004, ...four(w - 0.06, 0.06 - d) }),
  box([w - 0.07, 0.035, 0.014], [0, h - 0.04, z + d / 2 - 0.03], 't2', row(2, 0, 0, 0.06 - d)),
  box([0.014, 0.035, d - 0.07], [-w / 2 + 0.03, h - 0.04, z], 't2', row(2, w - 0.06)),
]

/** What goes across a corner: wide at the front, with sides that run in to a narrow back. `k`: how much of the whole it is. */
const wedge = (k: number): P2[] => [[-0.55, 0.23], [0.55, 0.23], [0.55, 0.12], [0.2, -0.23], [-0.2, -0.23], [-0.55, 0.12]].map(([x, y]) => [mm(x * k), mm(y * k)])

/** A post that comes up from behind and over to where a chair hangs from it, [out to the front, up], and the chair: a bowl on its side, from the back of it out to its rim and in again. */
const POST: P2[] = [[-0.46, 0.02], [-0.58, 0.5], [-0.61, 1], [-0.56, 1.42], [-0.42, 1.76], [-0.2, 1.94], [0.03, 1.98]]
const POD: P2[] = [[0, 0], [0.27, 0.06], [0.42, 0.2], [0.49, 0.38], [0.5, 0.53], [0.515, 0.555], [0.5, 0.575], [0.465, 0.55], [0.45, 0.38], [0.38, 0.22], [0.24, 0.1], [0, 0.05]]
const EGG: P2[][] = [oval(24, 0.5, 0.5, 0, 0.066), [[-0.515, 0.05], [-0.42, -0.2], [-0.22, -0.34], [0, -0.38], [0.22, -0.34], [0.42, -0.2], [0.515, 0.05], [0.42, 0.2], [0.22, 0.31], [0, 0.35], [-0.22, 0.31], [-0.42, 0.2]], oval(16, 0.38, 0.2, 0, 0.12), oblong(0.044, 0.66, 0, -0.236)]

/** The back of a chair like the seat of a racing car, seen from its front: shoulders over a waist, and holes for a belt that it never has. */
const RACER: P2[] = [[-0.19, 0], [0.19, 0], [0.235, 0.2], [0.2, 0.3], [0.2, 0.42], [0.27, 0.5], [0.255, 0.66], [0.17, 0.78], [0.13, 0.84], [-0.13, 0.84], [-0.17, 0.78], [-0.255, 0.66], [-0.27, 0.5], [-0.2, 0.42], [-0.2, 0.3], [-0.235, 0.2]]

/** A fire of logs: a shape for each flame, standing in front of something dark. */
const flames = (at: V3, wide: number, high: number): Shape[] => [
  cut([[-0.5, 0], [0.5, 0], [0.46, 0.3], [0.34, 0.5], [0.28, 0.3], [0.16, 0.62], [0.02, 1], [-0.06, 0.6], [-0.18, 0.42], [-0.3, 0.72], [-0.4, 0.36]].map(([x, y]): P2 => [x * wide, y * high]), 0.004, at, '#e07b26', { glow: 0.75 }),
  cut([[-0.32, 0], [0.32, 0], [0.24, 0.26], [0.08, 0.6], [-0.02, 0.32], [-0.2, 0.42]].map(([x, y]): P2 => [x * wide, y * high]), 0.004, [at[0], at[1], at[2] + 0.004], '#f3c15a', { glow: 0.9 }),
]

/** A wood burner and the pipe from it. What it stands on is not here, and is 46 mm thick. */
const STOVE: Shape[] = [
  box([0.05, 0.13, 0.05], [-0.2, 0.108, 0.13], IRON, { r: 0.008, ...four(0.4, -0.26) }),
  box([0.5, 0.47, 0.36], [0, 0.405, 0], 't1', { r: 0.012 }),
  box([0.56, 0.035, 0.42], [0, 0.655, 0], 't1', { r: 0.012 }),
  box([0.54, 0.025, 0.4], [0, 0.175, 0.01], 't1', { r: 0.008 }),
  box([0.42, 0.37, 0.025], [0, 0.42, 0.187], 't1', { r: 0.01 }),
  box([0.32, 0.25, 0.006], [0, 0.43, 0.202], '#160f0b'),
  bar(0.02, 0.24, [0, 0.33, 0.207], '#6b4a30', { turn: [0, 0, 84] }),
  ...flames([0, 0.325, 0.209], 0.28, 0.2),
  box([0.02, 0.1, 0.02], [0.185, 0.42, 0.21], 't3', { r: 0.006 }),
  bar(0.02, 0.016, [-0.1, 0.21, 0.186], 't3', { turn: [90, 0, 0], ...row(2, 0.2) }),
  bar(0.075, 0.05, [0, 0.695, -0.05], 't1'),
  bar(0.062, 1.7, [0, 1.55, -0.05], 't1'),
]

/** A chimney breast on the plan as if it was cut through at the height of the stove: brick on three sides of it, the hearth, and the stove with its flue. */
const BREAST: P2[][] = [
  oblong(1.2, 0.36, 0, 0.245),
  [[-0.75, -0.425], [0.75, -0.425], [0.75, 0.075], [0.424, 0.075], [0.424, -0.39], [-0.424, -0.39], [-0.424, 0.075], [-0.75, 0.075]],
  oblong(0.848, 0.465, 0, -0.157),
  oblong(0.56, 0.42, 0, -0.06),
  oval(16, 0.062, 0.062, 0, -0.13),
]

/** What stands along a wall, on the plan: a wall that is built out in the middle round a long fire, with shelves to each side of it, a low unit with a tower at each end, and a fire with its hearth before it. */
const MEDIA: P2[][] = [...[-1.25, 1.25].flatMap((x) => [oblong(0.7, 0.34, x, -0.04), oblong(0.7, 0.26, x, -0.08)]), oblong(1.8, 0.42), oblong(1.52, 0.2, 0, 0.11), ...[-0.46, 0, 0.46].map((x) => pad(0.4, 0.08, x, 0.1))]
const TOWERS: P2[][] = [oblong(2.4, 0.42), ...[-0.938, 0.938].map((x) => oblong(0.524, 0.31, x, -0.055)), oblong(1.352, 0.26, 0, -0.07)]
const GRATE: P2[][] = [oblong(1.42, 0.5), oblong(1.42, 0.23, 0, -0.135), ...[-0.55, 0.55].map((x) => oblong(0.2, 0.13, x, -0.185)), [[-0.3, -0.12], [0.3, -0.12], [0.2, -0.245], [-0.2, -0.245]], pad(0.36, 0.07, 0, -0.16)]

/** The body of a sofa that opens into a bed, with its back at `z`: thin arms, and legs of steel. */
const bedded = (z: number): Shape[] => [
  box([1.62, 0.52, 0.17], [0, 0.56, z + 0.1], 't1', { r: 0.06 }),
  box([0.13, 0.5, 0.88], [-0.885, 0.37, z + 0.45], 't1', { r: 0.045, ...row(2, 1.77) }),
  bar(0.016, 0.13, [-0.87, 0.065, z + 0.1], STEEL, four(1.74, 0.72)),
]

/** A back that goes round behind whoever sits: so many padded pieces side by side on a ring, the lower the nearer they are to the front. Wide enough to run into one another, and all of one height, they are one round of padding. */
export const shell = (n: number, span: number, r: number, [w, h, t]: V3, y: number, tone: string, drop: number, soft: number): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const q = (i / (n - 1) - 0.5) * span
    const a = (q * Math.PI) / 180
    const high = h - drop * (Math.abs(q) / (span / 2)) ** 2
    return box([w, high, t], [r * Math.sin(a), y + high / 2, -r * Math.cos(a)], tone, { r: soft, ...(q && { turn: [0, mm(-q), 0] }) })
  })

/** Coals, or logs of a gas fire: a heap of lumps, dark on the top and red under it. */
const coals = ([x, y, z]: V3, wide: number, n: number): Shape[] => [
  box([wide / n, 0.05, 0.06], [x - (wide * (n - 1)) / n / 2, y + 0.02, z], '#d4551f', { r: 0.016, turn: [20, 30, 0], glow: 0.8, ...row(n, wide / n) }),
  box([wide / n - 0.006, 0.05, 0.055], [x - (wide * (n - 2)) / n / 2, y + 0.052, z - 0.012], '#2a211d', { r: 0.018, turn: [-15, -25, 20], ...row(n - 1, wide / n) }),
]
/** The frame of an opening, `w` across and `h` high, with a hole in it, [half as wide, how high], that is round over the top by `up`. */
const opening = (w: number, h: number, [a, top]: P2, up: number): P2[] => [[-w / 2, 0], [-a, 0], ...Array.from({ length: 9 }, (_, i): P2 => [mm(-a * Math.cos((i * Math.PI) / 8)), mm(top - up + up * Math.sin((i * Math.PI) / 8))]), [a, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]

/** One panel of a fire guard, turned so far round: a frame with thin bars in it. */
const panes = (w: number, h: number, [x, z]: P2, round: number): Shape[] => {
  const [c, q] = [Math.cos((round * Math.PI) / 180), Math.sin((round * Math.PI) / 180)]
  const turn: { turn?: V3 } = round ? { turn: [0, round, 0] } : {}
  const along = (u: number): V3 => [x + u * c, 0, z - u * q]
  const up = (u: number, y: number): V3 => [along(u)[0], y, along(u)[2]]
  const n = Math.round(w / 0.06) - 1
  return [
    box([0.016, h, 0.016], up(-w / 2 + 0.008, h / 2), 't1', { r: 0.003, ...turn, ...row(2, (w - 0.016) * c, 0, (0.016 - w) * q) }),
    box([w - 0.03, 0.016, 0.014], up(0, 0.05), 't1', { r: 0.003, ...turn, ...row(2, 0, h - 0.062) }),
    box([0.004, h - 0.07, 0.004], up(-w / 2 + w / (n + 1), h / 2 + 0.02), 't1', { ...turn, ...row(n, (w / (n + 1)) * c, 0, (-w / (n + 1)) * q) }),
  ]
}

/** Part of a circle seen from the side, from `a` to `b` out from the middle, so far from its own middle, and so thick: what a chair rocks on. */
const rocker = (r: number, a: number, b: number, thick: number): P2[] => {
  const at = Array.from({ length: 8 }, (_, i) => a + ((b - a) * i) / 7)
  const y = (x: number, q: number) => mm(r - Math.sqrt(q * q - x * x))
  return [...at.map((x): P2 => [mm(x), y(x, r)]), ...at.reverse().map((x): P2 => [mm(x), y(x, r - thick)])]
}

/** A bean bag on the plan: all of it, the part that leans back, and its seams, which meet at the top of that. */
const BAGGED: P2[][] = [
  oval(20, 0.455, 0.455, 0, 0.035),
  oval(20, 0.44, 0.43, 0, -0.06),
  ...[0, 60, 120, 180, 240, 300].map((q): P2[] => [[0, -0.24], ...[-1.6, 1.6].map((e): P2 => [mm(0.44 * Math.cos(((q + e) * Math.PI) / 180)), mm(0.43 * Math.sin(((q + e) * Math.PI) / 180) - 0.06)])]),
  oval(12, 0.075, 0.07, 0, -0.24),
]

export const LOUNGE: LibThing[] = [
  ...(
    [
      ['corner-sofa-left', 'Corner sofa, left', CORNER],
      ['corner-sofa-right', 'Corner sofa, right', flip(CORNER)],
    ] as const
  ).map(([id, name, parts]) => sofa(id, name, 'settee couch l shaped shape 4 5 seater sectional large family lounge living front room soft', [2.5, 1.8, 0.85], { tints: [{ name: 'Cover', tone: STONE }, { name: 'Cushions', tone: '#b3ada2' }, { name: 'Scatter cushions', tone: TEAL }] }, parts)),
  ...(
    [
      ['chaise-sofa-left', 'Sofa with a chaise end, left', CHAISE],
      ['chaise-sofa-right', 'Sofa with a chaise end, right', flip(CHAISE)],
    ] as const
  ).map(([id, name, parts]) => sofa(id, name, 'settee couch l shaped shape corner 3 seater sectional lounger footstool living front room soft', [2.6, 1.55, 0.85], { tints: [{ name: 'Cover', tone: '#5f6f7a' }, { name: 'Cushions', tone: '#6d7d88' }, { name: 'Scatter cushions', tone: MUSTARD }] }, parts)),
  sofa('chesterfield', 'Chesterfield sofa, three seats', 'leather buttoned settee couch 3 seater club traditional study lounge living pub', [2.1, 0.94, 0.75], { above: ROLLED, tints: [{ name: 'Leather', tone: '#7a4a2e' }] }, lift(CHESTERFIELD, 0, 0, -0.005)),
  sofa('sofa-bed', 'Sofa bed, folded away', 'settee couch futon 2 seater guest spare room pull out click clack', [1.9, 0.92, 0.82], { tints: [{ name: 'Cover', tone: NAVY }, { name: 'Cushions', tone: '#4a5b76' }] }, [
    ...bedded(-0.47),
    box([1.64, 0.2, 0.74], [0, 0.23, 0.02], 't1', { r: 0.02 }),
    box([0.815, 0.17, 0.72], [-0.4085, 0.405, 0.1], 't2', { r: 0.045, ...row(2, 0.817) }),
    box([0.79, 0.38, 0.15], [-0.405, 0.63, -0.23], 't2', { r: 0.06, turn: [-10, 0, 0], ...row(2, 0.81) }),
    box([0.2, 0.05, 0.012], [0, 0.25, 0.394], '#c9b48f', { r: 0.004 }),
    // what is slept in, folded up on the end of it
    box([0.5, 0.07, 0.42], [-0.5, 0.52, 0.12], LINEN, { r: 0.03, ...row(2, 0, 0.062) }),
    box([0.46, 0.13, 0.34], [-0.5, 0.67, 0.1], '#f1eee8', { r: 0.06 }),
  ]),
  sofa('sofa-bed-open', 'Sofa bed, opened out', 'settee couch futon guest spare room pull mattress double', [1.9, 2.21, 0.82], { solid: true, tints: [{ name: 'Cover', tone: NAVY }, { name: 'Blanket', tone: '#b9c2c9' }] }, [
    ...bedded(-1.115),
    box([1.64, 0.2, 0.5], [0, 0.23, -0.775], 't1', { r: 0.02 }),
    box([0.78, 0.36, 0.15], [-0.4, 0.63, -0.875], 't1', { r: 0.06, turn: [-8, 0, 0], ...row(2, 0.8) }),
    box([1.5, 0.035, 1.88], [0, 0.27, 0.155], '#55585c', { r: 0.008 }),
    bar(0.014, 0.26, [-0.72, 0.13, 1.05], STEEL, { ...four(1.44, -0.85) }),
    box([1.48, 0.13, 1.88], [0, 0.35, 0.155], '#f1eee8', { r: 0.04 }),
    box([1.54, 0.14, 1.2], [0, 0.384, 0.505], 't2', { r: 0.05 }),
    box([1.53, 0.055, 0.26], [0, 0.445, -0.08], '#f1eee8', { r: 0.026 }),
    box([0.66, 0.14, 0.42], [-0.37, 0.47, -0.52], '#f1eee8', { r: 0.066, turn: [20, 0, 0], ...row(2, 0.74) }),
  ]),
  sofa('chaise-longue', 'Chaise longue', 'day bed fainting couch lounger french window bedroom velvet scroll', [1.71, 0.71, 0.86], { tints: [{ name: 'Cover', tone: '#8c5a62' }, { name: 'Legs', tone: DARK_WOOD }] }, lift([
    lathe([[0.012, 0], [0.018, 0.05], [0.032, 0.12], [0.02, 0.15], [0.036, 0.2]], 't2', { at: [-0.62, 0, 0.27], ...four(1.36, -0.54) }),
    box([1.56, 0.05, 0.66], [0.06, 0.215, 0], 't2', { r: 0.012 }),
    box([1.58, 0.14, 0.68], [0.06, 0.3, 0], 't1', { r: 0.03 }),
    box([1.36, 0.12, 0.62], [0.17, 0.405, 0.02], 't1', { r: 0.05 }),
    // the end that is leant on, rolled over at the top, and the back that runs down from it
    cut([[-0.68, 0.24], [-0.4, 0.24], [-0.43, 0.44], [-0.52, 0.6], [-0.62, 0.72], [-0.7, 0.79], [-0.79, 0.79], [-0.77, 0.68], [-0.735, 0.5]], 0.66, [0, 0, 0], 't1'),
    rod(0.085, 0.69, [-0.775, 0.775, 0], 't1', { turn: [90, 0, 0] }),
    rod(0.05, 0.71, [-0.775, 0.775, 0], 't2', { turn: [90, 0, 0] }),
    cut([[-0.7, 0.3], [0.55, 0.3], [0.56, 0.44], [0.47, 0.485], [0.3, 0.5], [0.12, 0.54], [-0.06, 0.62], [-0.22, 0.72], [-0.38, 0.79], [-0.56, 0.82], [-0.7, 0.8]], 0.085, [0, 0, -0.3], 't1'),
    rod(0.08, 0.52, [-0.45, 0.545, 0.03], LINEN, { turn: [90, 0, 0] }),
    bar(0.03, 0.535, [-0.45, 0.545, 0.03], '#b7a98f', { turn: [90, 0, 0] }),
  ], 0.005, 0, 0)),
  armchair('wing-chair', 'Wing chair', 'fireside wingback armchair high back queen anne reading grandparent lounge living', [0.78, 0.814, 1.084], { tints: [{ name: 'Cover', tone: MUSTARD }, { name: 'Cushion', tone: MUSTARD }] }, lift(WING, 0, 0, 0.022)),
  armchair('recliner', 'Recliner', 'reclining chair armchair lazy leather footrest lever tv cinema lounge living leans back', [0.936, 1.574, 1.02], { tints: [{ name: 'Leather', tone: '#5c4335' }] }, lift([
    box([0.8, 0.24, 0.72], [0, 0.16, -0.1], 't1', { r: 0.02 }),
    box([0.3, 0.04, 0.6], [-0.2, 0.02, -0.1], '#1d1d1f', row(2, 0.4)),
    box([0.18, 0.42, 0.86], [-0.37, 0.35, -0.06], 't1', { r: 0.05, ...row(2, 0.74) }),
    box([0.2, 0.12, 0.74], [-0.36, 0.585, -0.02], 't1', { r: 0.055, ...row(2, 0.72) }),
    box([0.55, 0.2, 0.62], [0, 0.4, 0.06], 't1', { r: 0.055 }),
    box([0.57, 0.36, 0.17], [0, 0.32, -0.395], 't1', { r: 0.04 }),
    box([0.57, 0.86, 0.18], [0, 0.66, -0.5], 't1', { r: 0.07, turn: [-36, 0, 0] }),
    box([0.53, 0.3, 0.16], [0, 0.79, -0.5], 't1', { r: 0.07, turn: [-36, 0, 0] }),
    box([0.53, 0.34, 0.16], [0, 0.55, -0.32], 't1', { r: 0.07, turn: [-36, 0, 0] }),
    box([0.54, 0.12, 0.4], [0, 0.4, 0.59], 't1', { r: 0.05, turn: [-6, 0, 0] }),
    box([0.03, 0.045, 0.52], [-0.17, 0.3, 0.42], '#2b2c2f', { turn: [-12, 0, 0], ...row(2, 0.34) }),
    box([0.02, 0.05, 0.2], [0.466, 0.4, 0.12], WALNUT, { r: 0.008, turn: [-14, 0, 0] }),
  ], -0.008, 0, -0.003)),
  armchair('tub-chair', 'Tub chair', 'cocktail occasional bucket armchair fluted velvet shell scallop bedroom reception', [0.668, 0.668, 0.8], { tints: [{ name: 'Cover', tone: BLUSH }, { name: 'Legs', tone: BRASS }] }, [
    ...shell(11, 220, 0.275, [0.125, 0.47, 0.1], 0.33, 't1', 0.2, 0.034),
    // wider than the ring of them, so that they all go into the top of it
    lathe([[0, 0.24], [0.3, 0.24], [0.334, 0.28], [0.334, 0.38], [0.3, 0.405], [0, 0.405]], 't1'),
    lathe([[0, 0.38], [0.24, 0.38], [0.275, 0.42], [0.25, 0.47], [0, 0.485]], 't1', { at: [0, 0, 0.02] }),
    bar(0.01, 0.27, [0.2, 0.134, 0.2], 't2', { top: 0.017, turn: [-9, 0, 9], ...ring(4) }),
  ]),
  armchair('cuddle-chair', 'Cuddle chair, round', 'snuggle snuggler swivel loveseat large armchair turns spins lounge living', [1.1, 1.1, 0.82], { above: [oval(24, 0.55), oval(24, 0.45, 0.45, 0, 0.06), hoop(0.445, 0.17, 134, 16), pad(0.37, 0.24, -0.15, -0.2, -20), pad(0.39, 0.24, 0.15, -0.205, 20)], tints: [{ name: 'Cover', tone: OATMEAL }, { name: 'Cushions', tone: '#d8cdb9' }, { name: 'Scatter cushions', tone: RUST }] }, [
    lathe([[0, 0], [0.34, 0], [0.34, 0.04], [0.1, 0.05], [0.1, 0.1], [0, 0.1]], CHARCOAL),
    lathe([[0, 0.09], [0.49, 0.09], [0.54, 0.13], [0.55, 0.3], [0, 0.32]], 't1'),
    ...shell(17, 240, 0.445, [0.22, 0.5, 0.17], 0.24, 't1', 0, 0.04),
    lathe([[0, 0.3], [0.4, 0.3], [0.45, 0.36], [0.42, 0.43], [0, 0.46]], 't2', { at: [0, 0, 0.06] }),
    scatter([-0.15, 0.62, -0.21], -20, 24, 't3', 0.38),
    scatter([0.15, 0.625, -0.215], -20, -20, 't2', 0.4),
  ]),
  armchair('egg-chair', 'Hanging egg chair', 'pod swing cocoon hammock basket wicker rattan stand conservatory garden bedroom lounge', [1.03, 1.133, 2.004], { above: EGG, tints: [{ name: 'Pod', tone: '#8d8477' }, { name: 'Cushions', tone: LINEN }, { name: 'Stand', tone: IRON }] }, lift([
    lathe([[0.44, 0], [0.5, 0], [0.5, 0.025], [0.44, 0.035], [0.44, 0]], 't3'),
    box([0.05, 0.024, 0.9], [0, 0.012, 0], 't3'),
    ...POST.slice(1).map(([z, y], i) => {
      const [z0, y0] = POST[i]
      return tube(0.022, mm(Math.hypot(z - z0, y - y0) + 0.014), [0, y0, z0], 't3', { turn: [mm((Math.atan2(z - z0, y - y0) * 180) / Math.PI), 0, 0] })
    }),
    bar(0.007, 0.32, [0, 1.82, 0], 't3'),
    lathe(POD, 't1', { at: [0, 1.08, -0.34], turn: [74, 0, 0] }),
    ball([0.78, 0.22, 0.46], [0, 0.975, 0.05], 't2', { turn: [-10, 0, 0] }),
    ball([0.7, 0.62, 0.2], [0, 1.21, -0.13], 't2', { turn: [-18, 0, 0] }),
  ], 0, 0, 0.066)),
  swivel('gaming-chair', 'Gaming chair', 'racing computer desk office gamer headrest teenager bedroom five wheels castors arms', [0.709, 0.745, 1.303], { tints: [{ name: 'Seat', tone: '#25272b' }, { name: 'Trim', tone: '#a83a32' }] }, lift([
    box([0.055, 0.04, 0.35], [0, 0.085, 0.145], BLACK, { r: 0.01, ...ring(5) }),
    ball([0.06, 0.06, 0.06], [0, 0.03, 0.3], '#151515', ring(5)),
    rod(0.028, 0.34, [0, 0.25, 0], '#55585c'),
    box([0.3, 0.04, 0.3], [0, 0.42, 0], BLACK),
    box([0.4, 0.1, 0.5], [0, 0.475, 0.03], 't1', { r: 0.035 }),
    box([0.1, 0.12, 0.48], [-0.225, 0.49, 0.03], 't2', { r: 0.04, turn: [0, 0, -14] }),
    box([0.1, 0.12, 0.48], [0.225, 0.49, 0.03], 't2', { r: 0.04, turn: [0, 0, 14] }),
    cut(RACER, 0.07, [0, 0.47, -0.235], 't1', { turn: [-10, 0, 0] }),
    box([0.06, 0.4, 0.05], [-0.165, 0.79, -0.24], 't2', { r: 0.02, turn: [-10, 0, 0], ...row(2, 0.33) }),
    box([0.3, 0.6, 0.05], [0, 0.82, -0.245], 't1', { r: 0.022, turn: [-10, 0, 0] }),
    box([0.28, 0.16, 0.09], [0, 0.62, -0.18], 't2', { r: 0.035, turn: [-10, 0, 0] }),
    box([0.26, 0.13, 0.08], [0, 1.15, -0.285], 't2', { r: 0.035, turn: [-10, 0, 0] }),
    // its arms, on a bar that goes across under the seat
    box([0.05, 0.26, 0.06], [-0.3, 0.56, -0.01], BLACK, row(2, 0.6)),
    box([0.09, 0.03, 0.27], [-0.3, 0.7, 0], BLACK, { r: 0.012, ...row(2, 0.6) }),
    box([0.62, 0.03, 0.05], [0, 0.42, -0.01], BLACK),
  ], 0, 0, 0.043)),
  chair('rocking-chair', 'Rocking chair', 'rocker nursery nursing porch wooden spindle back grandparent', [0.595, 0.92, 1.083], { tints: [{ name: 'Wood', tone: '#8a5c3a' }, { name: 'Cushion', tone: SAGE }] }, [
    cut(rocker(1.15, -0.5, 0.42, 0.045), 0.032, [-0.24, 0, 0.04], 't1', { turn: SIDEWAYS, ...row(2, 0.48) }),
    leg(0.013, 0.4, [-0.24, 0.05, 0.27], [-3, 0], 't1', { top: 0.017, ...row(2, 0.48) }),
    leg(0.013, 0.36, [-0.24, 0.06, -0.24], [7, 0], 't1', { top: 0.017, ...row(2, 0.48) }),
    bar(0.009, 0.46, [0, 0.24, 0.265], 't1', { turn: [0, 0, 90] }),
    box([0.56, 0.04, 0.52], [0, 0.43, 0.03], 't1', { r: 0.014, turn: [-4, 0, 0] }),
    box([0.48, 0.055, 0.44], [0, 0.474, 0.045], 't2', { r: 0.024, turn: [-4, 0, 0] }),
    leg(0.017, 0.68, [-0.25, 0.42, -0.2], [-17, 0], 't1', { top: 0.013, ...row(2, 0.5) }),
    ...[-0.15, -0.075, 0, 0.075, 0.15].map((x) => leg(0.008, 0.6, [x, 0.43, -0.2], [-17, 0], 't1')),
    box([0.56, 0.12, 0.026], [0, 1.025, -0.383], 't1', { r: 0.01, turn: [-17, 0, 0] }),
    bar(0.012, 0.24, [-0.27, 0.54, 0.22], 't1', row(2, 0.54)),
    box([0.055, 0.025, 0.5], [-0.27, 0.67, -0.01], 't1', { r: 0.01, ...row(2, 0.54) }),
  ]),
  armchair('bean-bag', 'Bean bag', 'beanbag floor seat slouch gaming teenager children playroom', [0.91, 0.978, 0.702], { above: BAGGED, tints: [{ name: 'Cover', tone: '#6f7fa0' }, { name: 'Seams', tone: '#55648a' }] }, lift([
    lathe([[0, 0], [0.34, 0], [0.425, 0.05], [0.455, 0.13], [0.44, 0.23], [0.36, 0.31], [0, 0.35]], 't1'),
    lathe(BAG, 't1', { at: SLUMP, turn: [-22, 0, 0] }),
    ...SEAMS.map((turn) => cut(SEAM, 0.009, SLUMP, 't2', { turn })),
    lathe([[0.075, 0.5], [0.06, 0.55], [0, 0.565]], 't2', { at: SLUMP, turn: [-22, 0, 0] }),
  ], 0, 0, 0.034)),
  stool('footstool', 'Footstool', 'foot rest ottoman upholstered low rectangular lounge living', [0.72, 0.52, 0.42], { tints: [{ name: 'Cover', tone: SAGE }, { name: 'Legs', tone: OAK }] }, [
    box([0.7, 0.09, 0.5], [0, 0.205, 0], 't1', { r: 0.015 }),
    box([0.72, 0.19, 0.52], [0, 0.325, 0], 't1', { r: 0.06 }),
    bar(0.015, 0.17, [-0.29, 0.085, 0.19], 't2', { top: 0.024, ...four(0.58, -0.38) }),
  ]),
  stool('pouffe', 'Pouffe', 'pouf round knitted footstool floor cushion ottoman seat moroccan', [0.52, 0.52, 0.352], { above: [oval(24, 0.26), oval(24, 0.215), oval(8, 0.03)], tints: [{ name: 'Cover', tone: '#a5673f' }, { name: 'Button', tone: '#7c4a2c' }] }, [
    // stuffed in a ring of pleats, with a round piece on the top that is drawn down by a button
    box([0.15, 0.3, 0.16], [0, 0.15, 0.18], 't1', { r: 0.04, ...ring(12) }),
    lathe([[0.236, 0.27], [0.215, 0.308], [0.14, 0.338], [0.03, 0.342], [0, 0.332]], 't1'),
    lathe([[0.03, 0.332], [0.025, 0.348], [0, 0.352]], 't2'),
  ]),
  bench('bench-padded', 'Bench, padded', 'upholstered window seat hall bedroom foot of the bed ottoman lounge', [1.2, 0.42, 0.47], { tints: [{ name: 'Cover', tone: OATMEAL }, { name: 'Legs', tone: WALNUT }] }, [
    box([1.2, 0.13, 0.42], [0, 0.405, 0], 't1', { r: 0.045 }),
    box([1.14, 0.05, 0.36], [0, 0.325, 0], 't2', { r: 0.006 }),
    leg(0.014, 0.31, [-0.54, 0, 0.14], [0, -7], 't2', { top: 0.022, ...row(2, 0, 0, -0.28) }),
    leg(0.014, 0.31, [0.54, 0, 0.14], [0, 7], 't2', { top: 0.022, ...row(2, 0, 0, -0.28) }),
  ]),
  fire('wood-burner', 'Wood-burning stove', 'log burner wood burner woodburner multi fuel flue pipe cast iron hearth fireplace heating lounge living', [0.95, 0.9, 2.4], { solid: true, tints: [{ name: 'Stove', tone: '#3a3c3f' }, { name: 'Hearth', tone: '#5b6066' }, { name: 'Handle', tone: STEEL }] }, [
    // as a hearth has to be: 300 mm of it in front of the stove, and 150 behind and to the sides
    box([0.95, 0.046, 0.9], [0, 0.023, 0], 't2', { r: 0.004 }),
    ...lift(STOVE, 0, 0, -0.08),
  ]),
  table('coffee-table-round', 'Coffee table, round', 'low circular lounge living front room occasional wooden', [0.8, 0.8, 0.4], { top: true, tints: [{ name: 'Top', tone: OAK }, { name: 'Frame', tone: CHARCOAL }] }, [
    disc(0.4, 0.034, 0.4, 't1'),
    lathe([[0.255, 0.335], [0.3, 0.335], [0.3, 0.368]], 't2'),
    bar(0.012, 0.36, [0.232, 0.178, 0.232], 't2', { top: 0.018, turn: [-9, 0, 9], ...ring(4) }),
    lathe([[0, 0.15], [0.324, 0.15], [0.33, 0.156], [0.324, 0.168], [0, 0.168]], 't1'),
  ]),
  table('coffee-table-square', 'Coffee table, square', 'low chunky lounge living front room occasional wooden planks rustic', [0.852, 0.85, 0.4], { top: true, tints: [{ name: 'Wood', tone: '#a9794a' }, { name: 'Frame', tone: CHARCOAL }] }, [
    box([0.168, 0.045, 0.85], [-0.341, 0.3775, 0], 't1', { r: 0.006, ...row(5, 0.1705) }),
    box([0.77, 0.05, 0.03], [0, 0.332, 0.37], 't2', { r: 0.003, ...row(2, 0, 0, -0.74) }),
    box([0.03, 0.05, 0.71], [-0.37, 0.332, 0], 't2', { r: 0.003, ...row(2, 0.74) }),
    box([0.055, 0.33, 0.055], [-0.365, 0.165, 0.365], 't2', { r: 0.004, ...four(0.73, -0.73) }),
    box([0.74, 0.024, 0.74], [0, 0.11, 0], 't1', { r: 0.004 }),
    ...[NAVY, OATMEAL, RUST].map((tone, i) => box([0.3 - i * 0.03, 0.03, 0.23 - i * 0.015], [-0.14 + i * 0.012, 0.1385 + i * 0.031, 0.17], tone, { turn: [0, 8 - i * 9, 0] })),
    lathe([[0, 0], [0.06, 0], [0.12, 0.07], [0.112, 0.07], [0.055, 0.012], [0, 0.012]], TEAL, { at: [0.2, 0.122, 0.12] }),
  ]),
  table('coffee-table-glass', 'Coffee table, glass', 'see through clear modern metal frame shelf magazines low occasional lounge living front room', [1.1, 0.6, 0.42], { top: true, above: [oblong(1.1, 0.6), oblong(1.02, 0.52)], tints: [{ name: 'Frame', tone: CHARCOAL }, { name: 'Shelf', tone: OAK }] }, [
    box([1.1, 0.012, 0.6], [0, 0.414, 0], GLASS, { r: 0.004 }),
    box([0.03, 0.408, 0.03], [-0.525, 0.204, 0.275], 't1', { r: 0.003, ...four(1.05, -0.55) }),
    box([1.02, 0.03, 0.022], [0, 0.392, 0.275], 't1', row(2, 0, 0, -0.55)),
    box([0.022, 0.03, 0.52], [-0.525, 0.392, 0], 't1', row(2, 1.05)),
    box([1.06, 0.02, 0.56], [0, 0.12, 0], 't2', { r: 0.004 }),
    box([0.29, 0.022, 0.21], [-0.26, 0.141, 0.02], NAVY, { turn: [0, 12, 0] }),
    box([0.26, 0.018, 0.19], [-0.25, 0.161, 0.02], RUST, { turn: [0, -6, 0] }),
    lathe([[0, 0], [0.06, 0], [0.13, 0.075], [0.12, 0.075], [0.055, 0.014], [0, 0.014]], OATMEAL, { at: [0.26, 0.13, 0] }),
  ]),
  table('nest-of-tables', 'Nest of tables', 'nesting three side occasional stacking lounge living front room', [0.56, 0.52, 0.5], { top: true, tints: [{ name: 'Tops', tone: WALNUT }, { name: 'Legs', tone: WALNUT }] }, [...small(0.56, 0.4, 0.5, -0.06), ...small(0.45, 0.36, 0.424, 0.03), ...small(0.35, 0.32, 0.35, 0.1)]),
  table('side-table', 'Side table, round', 'end lamp table occasional small pedestal marble brass drinks lounge living', [0.42, 0.42, 0.55], { top: true, tints: [{ name: 'Top', tone: '#e6e3dd' }, { name: 'Stand', tone: BRASS }] }, [
    lathe([[0, 0], [0.15, 0], [0.155, 0.007], [0.145, 0.014], [0.05, 0.022], [0.016, 0.045], [0.013, 0.49], [0.05, 0.523], [0, 0.523]], 't2'),
    lathe([[0, 0.521], [0.2, 0.521], [0.21, 0.529], [0.21, 0.543], [0.203, 0.55], [0, 0.55]], 't1'),
  ]),
  table('side-table-square', 'Side table, square', 'end lamp table occasional small wooden shelf lounge living', [0.5, 0.5, 0.52], { top: true, tints: [{ name: 'Top', tone: OAK }, { name: 'Frame', tone: WHITE }] }, [...small(0.5, 0.5, 0.52, 0), box([0.45, 0.018, 0.45], [0, 0.16, 0], 't1', { r: 0.004 }), ...books(5, [-0.09, 0.169, 0.08], 2, 0.85)]),
  table('console-table', 'Console table', 'hall table sofa narrow hallway drawers entrance side', [1.1, 0.35, 0.78], { top: true, above: fronted(1.1, 0.35, 2), tints: [{ name: 'Paint', tone: '#75857e' }, { name: 'Top', tone: OAK }, { name: 'Handles', tone: BRASS }] }, [
    box([1.1, 0.026, 0.345], [0, 0.767, -0.0025], 't2', { r: 0.006 }),
    box([0.046, 0.756, 0.046], [-0.505, 0.378, 0.126], 't1', { r: 0.004, ...four(1.01, -0.27) }),
    carcass(0.98, 0.35, 0.6, 0.756),
    dark(0.95, 0.35, 0.612, 0.748, PALE_GAP),
    ...drawers([0, 0.95], 0.35, [0.612, 0.748], [2], 't1', 't3'),
    box([1.0, 0.022, 0.3], [0, 0.17, -0.009], 't2', { r: 0.004 }),
    ...willow([0.38, 0.23, 0.26], [-0.25, 0.181, -0.012], '#b89a6c', row(2, 0.5)),
  ]),
  cabinet('tv-unit-low', 'TV unit, low', 'stand television telly cabinet media bench entertainment lounge living', [1.6, 0.42, 0.48], { top: true, above: fronted(1.6, 0.42, 3), tints: [{ name: 'Wood', tone: OAK }, { name: 'Doors', tone: '#d9d3c6' }, { name: 'Handles', tone: '#3a3530' }] }, [
    box([1.6, 0.024, 0.42], [0, 0.468, 0], 't1', { r: 0.004 }),
    box([1.56, 0.022, 0.38], [0, 0.133, -0.015], 't1', { r: 0.003 }),
    box([0.022, 0.32, 0.384], [-0.769, 0.3, -0.015], 't1', row(2, 1.538)),
    box([0.022, 0.32, 0.37], [-0.262, 0.3, -0.02], 't1', row(2, 0.524)),
    box([1.53, 0.31, 0.012], [0, 0.3, -0.195], '#8f6c45'),
    box([0.502, 0.018, 0.34], [0, 0.31, -0.02], 't1'),
    dark(0.485, 0.42, 0.146, 0.455, undefined, -0.515),
    dark(0.485, 0.42, 0.146, 0.455, undefined, 0.515),
    ...doors([-0.515, 0.485], 0.42, [0.146, 0.455], 1, 't2', 't3', 0.3, [], 'pull').slice(0, 1),
    ...doors([0.515, 0.485], 0.42, [0.146, 0.455], 1, 't2', 't3', 0.3, [], 'pull'),
    pull([0.012, 0.15], 0.42, [-0.31, 0.3], 't3'),
    ...books(6, [-0.24, 0.144, 0.13], 3, 0.6),
    ...tub([0.2, 0.12, 0.24], [0.12, 0.319, 0.13], SAGE),
    leg(0.014, 0.125, [-0.7, 0, 0.12], [0, -8], 't1', { top: 0.02, ...row(2, 0, 0, -0.26) }),
    leg(0.014, 0.125, [0.7, 0, 0.12], [0, 8], 't1', { top: 0.02, ...row(2, 0, 0, -0.26) }),
  ]),
  cabinet('tv-unit-corner', 'TV unit, for a corner', 'television telly stand cabinet media angled triangular lounge living bedroom', [1.1, 0.46, 0.5], { top: true, above: [wedge(1), ...fronted(1.1, 0.46, 2).slice(1)], tints: [{ name: 'Wood', tone: OAK }, { name: 'Doors', tone: '#c79c69' }, { name: 'Handles', tone: '#3a3530' }] }, [
    cut(wedge(1), 0.026, [0, 0.487, 0], 't1', { turn: [90, 0, 0] }),
    cut(wedge(0.93), 0.02, [0, 0.33, 0], 't1', { turn: [90, 0, 0] }),
    cut(wedge(0.93), 0.024, [0, 0.092, 0], 't1', { turn: [90, 0, 0] }),
    cut(wedge(0.86), 0.082, [0, 0.041, -0.01], CHARCOAL, { turn: [90, 0, 0] }),
    box([0.018, 0.396, 0.48], [-0.358, 0.28, -0.05], 't1', { turn: [0, -45, 0] }),
    box([0.018, 0.396, 0.48], [0.358, 0.28, -0.05], 't1', { turn: [0, 45, 0] }),
    box([0.4, 0.396, 0.016], [0, 0.28, -0.215], '#8f6c45'),
    box([0.018, 0.396, 0.1], [-0.525, 0.28, 0.17], 't1', row(2, 1.05)),
    box([0.51, 0.216, 0.018], [-0.2565, 0.211, 0.211], 't2', { r: 0.004, ...row(2, 0.513) }),
    box([0.012, 0.11, 0.018], [-0.03, 0.211, 0.221], 't3', { r: 0.004, ...row(2, 0.06) }),
    // the boxes that go with a television
    box([0.34, 0.05, 0.22], [-0.16, 0.365, 0.05], '#1f2124', { r: 0.006 }),
    box([0.2, 0.07, 0.2], [0.26, 0.375, 0.05], '#2b2d31', { r: 0.006 }),
  ]),
  cabinet('tv-unit-tall', 'TV unit, tall, with shelves', 'wall television telly cabinet bookcase media entertainment storage lounge living', [2.4, 0.42, 1.9], { solid: true, above: TOWERS, tints: [{ name: 'Paint', tone: '#5f7079' }, { name: 'Tops', tone: OAK }, { name: 'Handles', tone: BRASS }] }, [
    carcass(2.38, 0.42, 0.06, 0.43),
    box([2.34, 0.07, 0.34], [0, 0.035, -0.02], 't1'),
    box([2.4, 0.03, 0.415], [0, 0.445, -0.0025], 't2', { r: 0.005 }),
    dark(2.35, 0.42, 0.075, 0.42, '#2b3236'),
    ...doors([0, 2.35], 0.42, [0.075, 0.42], 4, 't1', 't3', 0.25, [1], 'pull'),
    // a tower of shelves to each side, with what is kept on them, and one across between them over the top
    box([0.024, 1.43, 0.3], [-1.186, 1.165, -0.058], 't1', { r: 0.003, again: [{ n: 2, by: [0.496, 0, 0] }, { n: 2, by: [1.876, 0, 0] }] }),
    box([0.485, 1.42, 0.012], [-0.938, 1.165, -0.198], '#4c5a62', row(2, 1.876)),
    box([0.474, 0.022, 0.285], [-0.938, 0.8, -0.055], 't2', { again: [{ n: 3, by: [0, 0.35, 0] }, { n: 2, by: [1.876, 0, 0] }] }),
    box([2.4, 0.03, 0.31], [0, 1.885, -0.054], 't2', { r: 0.004 }),
    box([1.36, 0.024, 0.26], [0, 1.6, -0.07], 't2', { r: 0.003 }),
    ...books(5, [-1.16, 0.46, 0.06], 1),
    ...books(4, [0.72, 0.46, 0.06], 4),
    ...tub([0.4, 0.22, 0.24], [0.938, 0.811, 0.05], OATMEAL),
    vase([-0.94, 0.811, -0.05], TERRACOTTA),
    ...plant([0.82, 1.161, -0.05], 0.9),
    ...books(4, [-1.14, 1.511, 0.06], 0),
    ...tub([0.4, 0.22, 0.24], [-0.938, 1.161, 0.05], OATMEAL),
    ...books(3, [0.75, 1.511, 0.06], 6),
    ...books(4, [-0.55, 1.612, 0.04], 2, 0.8),
    vase([0.45, 1.612, -0.06], MUSTARD),
  ]),
  cabinet('sideboard', 'Sideboard', 'buffet cupboard drawers dining room lounge living painted three doors', [1.5, 0.44, 0.84], { top: true, above: fronted(1.5, 0.44, 3), tints: [{ name: 'Paint', tone: DEEP_GREEN }, { name: 'Top', tone: OAK }, { name: 'Handles', tone: BRASS }] }, [
    box([1.5, 0.03, 0.435], [0, 0.825, -0.0025], 't2', { r: 0.007 }),
    carcass(1.46, 0.44, 0.07, 0.812),
    box([1.48, 0.076, 0.4], [0, 0.038, -0.018], 't1', { r: 0.008 }),
    dark(1.42, 0.44, 0.088, 0.796, '#222b25'),
    ...drawers([0, 1.42], 0.44, [0.6, 0.796], [3], 't1', 't3'),
    ...doors([0, 1.42], 0.44, [0.088, 0.598], 3, 't1', 't3', 0.46),
  ]),
  cabinet('sideboard-slatted', 'Sideboard, slatted doors', 'buffet cupboard sliding tambour reeded ribbed fluted retro mid century dining room lounge living', [1.6, 0.42, 0.72], { top: true, above: fronted(1.6, 0.42, 3), tints: [{ name: 'Wood', tone: WALNUT }, { name: 'Doors', tone: '#8a6346' }, { name: 'Legs', tone: IRON }] }, [
    box([1.6, 0.026, 0.42], [0, 0.707, 0], 't1', { r: 0.004 }),
    box([1.6, 0.026, 0.42], [0, 0.193, 0], 't1', { r: 0.004 }),
    box([0.026, 0.49, 0.416], [-0.787, 0.45, 0], 't1', row(2, 1.574)),
    box([1.55, 0.488, 0.376], [0, 0.45, -0.012], '#3a281c'),
    // each of its doors is one board with ridges down the whole of it
    cut([[-0.254, 0], [0.254, 0], ...Array.from({ length: 29 }, (_, i): P2 => [mm(0.254 - (i * 0.508) / 28), i % 2 ? 0.03 : 0.018])], 0.482, [-0.518, 0.45, 0.161], 't2', { turn: [90, 0, 0], ...row(2, 1.036) }),
    ...[0, 1, 2].map((i) => leaf([0.5, 0.154], 0.42, [0, 0.289 + i * 0.161], 't1')),
    pull([0.012, 0.16], 0.42, [-0.282, 0.45], BRASS, row(2, 0.564)),
    ...[0, 1, 2].map((i) => pull([0.14, 0.01], 0.42, [0, 0.33 + i * 0.161], BRASS)),
    box([0.025, 0.18, 0.025], [-0.66, 0.09, 0.15], 't3', { r: 0.003, ...four(1.32, -0.3) }),
    box([0.025, 0.02, 0.3], [-0.66, 0.012, 0], 't3', row(2, 1.32)),
  ]),
  cabinet('media-wall', 'Media wall', 'built in tv television fireplace feature alcove shelves chimney breast recess electric fire lounge living', [3.2, 0.42, 2.4], { solid: true, above: MEDIA, tints: [{ name: 'Wall', tone: '#8b9295' }, { name: 'Shelves', tone: OAK }, { name: 'Recess', tone: '#3c4144' }] }, [
    // the middle of it is built out round a place for a screen, with a long fire under that
    box([1.8, 0.42, 0.42], [0, 0.21, 0], 't1'),
    box([1.8, 0.3, 0.42], [0, 0.96, 0], 't1'),
    box([1.8, 0.3, 0.42], [0, 2.25, 0], 't1'),
    box([0.14, 0.39, 0.42], [-0.83, 0.615, 0], 't1', row(2, 1.66)),
    box([0.14, 0.99, 0.42], [-0.83, 1.605, 0], 't1', row(2, 1.66)),
    box([1.52, 0.99, 0.22], [0, 1.605, -0.1], 't3'),
    box([1.52, 0.39, 0.02], [0, 0.615, -0.05], '#0f0d0c'),
    box([1.52, 0.02, 0.25], [0, 0.43, 0.085], '#1d1a18'),
    // the trim round the fire, whose floor is the lower side of it
    box([1.516, 0.012, 0.012], [0, 0.803, 0.202], CHARCOAL),
    box([0.012, 0.37, 0.012], [-0.753, 0.615, 0.202], CHARCOAL, row(2, 1.506)),
    box([1.4, 0.04, 0.12], [0, 0.45, 0.1], '#d4551f', { r: 0.014, glow: 0.8 }),
    bar(0.022, 0.3, [-0.51, 0.485, 0.105], '#3a2c22', { turn: [0, 20, 86], ...row(4, 0.34) }),
    ...[-0.46, 0, 0.46].flatMap((x, i) => flames([x, 0.46, 0.04 + i * 0.012], 0.42, 0.22 - (i % 2) * 0.03)),
    // to each side, a cupboard with shelves over it, each with a light along the under side of the one above
    ...[-1.25, 1.25].flatMap((x) => [
      ...lift([carcass(0.7, 0.36, 0, 0.5), dark(0.68, 0.36, 0.05, 0.49, '#3f4446'), ...doors([0, 0.68], 0.36, [0.05, 0.49], 2, 't1', '#2c2f31', 0.3, [], 'pull')], x, 0, -0.03),
      box([0.696, 0.03, 0.335], [x, 0.515, -0.0375], 't2', { r: 0.003 }),
      box([0.696, 0.04, 0.26], [x, 0.93, -0.07], 't2', { r: 0.003, ...row(4, 0, 0.42) }),
      box([0.64, 0.006, 0.014], [x, 1.328, 0.03], '#ffe2b0', { glow: 1, ...row(2, 0, 0.84) }),
      box([0.7, 1.9, 0.02], [x, 1.45, -0.2], 't1'),
    ]),
    ...books(4, [-1.56, 0.95, 0.03], 2),
    vase([-1.42, 1.79, -0.06], RUST),
    ...plant([-1.4, 1.37, -0.06], 1.15),
    ...tub([0.3, 0.2, 0.22], [1.4, 1.79, 0.03], OATMEAL),
    ...books(4, [0.95, 1.37, 0.03], 1),
    ...books(3, [1.28, 0.95, 0.03], 4),
    vase([1.42, 0.53, -0.04], TEAL),
  ]),
  fire('open-fire', 'Open fire with a surround', 'fireplace mantelpiece mantel chimneypiece cast iron victorian grate coal hearth tiles lounge living', [1.42, 0.5, 1.16], { solid: true, top: true, above: GRATE, tints: [{ name: 'Surround', tone: WHITE }, { name: 'Hearth', tone: CHARCOAL }, { name: 'Tiles', tone: '#4f6f69' }] }, [
    box([1.42, 0.05, 0.5], [0, 0.025, 0], 't2', { r: 0.006 }),
    // a post to each side with a panel in it, a board across, and the shelf over them
    box([0.2, 0.86, 0.13], [-0.55, 0.48, -0.185], 't1', { r: 0.004, ...row(2, 1.1) }),
    box([0.22, 0.13, 0.15], [-0.55, 0.115, -0.175], 't1', { r: 0.008, ...row(2, 1.1) }),
    box([0.12, 0.6, 0.024], [-0.55, 0.53, -0.12], 't1', { r: 0.011, ...row(2, 1.1) }),
    box([1.3, 0.2, 0.13], [0, 1.01, -0.185], 't1', { r: 0.004 }),
    box([0.74, 0.12, 0.024], [0, 1.0, -0.12], 't1', { r: 0.011 }),
    box([0.2, 0.18, 0.03], [-0.55, 1.0, -0.118], 't1', { r: 0.012, ...row(2, 1.1) }),
    box([1.36, 0.035, 0.18], [0, 1.108, -0.16], 't1', { r: 0.015 }),
    box([1.42, 0.036, 0.23], [0, 1.142, -0.135], 't1', { r: 0.008 }),
    // the iron, with an arch in it, and a column of tiles to each side of that
    cut(opening(0.9, 0.87, [0.22, 0.6], 0.22), 0.05, [0, 0.05, -0.2], IRON),
    cut(opening(0.54, 0.66, [0.212, 0.592], 0.212), 0.03, [0, 0.05, -0.17], '#45494d'),
    box([0.15, 0.15, 0.02], [-0.356, 0.137, -0.17], 't3', { r: 0.004, again: [{ n: 5, by: [0, 0.156, 0] }, { n: 2, by: [0.712, 0, 0] }] }),
    box([0.46, 0.62, 0.02], [0, 0.36, -0.236], '#120e0c'),
    // the basket that the coal is in, and the hood over it
    box([0.4, 0.014, 0.014], [0, 0.13, -0.105], '#1d1e20', { r: 0.004, ...row(4, 0, 0.034) }),
    box([0.014, 0.196, 0.02], [-0.2, 0.147, -0.108], '#1d1e20', row(2, 0.4)),
    box([0.4, 0.05, 0.12], [0, 0.135, -0.17], '#1d1e20'),
    ...coals([0, 0.16, -0.15], 0.38, 4),
    ...flames([0, 0.21, -0.165], 0.34, 0.3),
    cut([[-0.2, 0], [0.2, 0], [0.15, 0.1], [-0.15, 0.1]], 0.03, [0, 0.5, -0.19], IRON),
  ]),
  fire('inset-fire', 'Inset fire, gas', 'fireplace coal effect living flame brass trim hearth lounge set in the wall', [0.51, 0.15, 0.605], { solid: true, above: [oblong(0.4, 0.09, 0, -0.03), oblong(0.51, 0.05, 0, -0.02), oblong(0.51, 0.07, 0, 0.04), oblong(0.32, 0.055, 0, 0.0325)], tints: [{ name: 'Trim', tone: BRASS }, { name: 'Front', tone: IRON }] }, [
    cut(opening(0.51, 0.605, [0.19, 0.52], 0.11), 0.05, [0, 0, -0.02], 't1'),
    cut(opening(0.46, 0.565, [0.168, 0.48], 0.095), 0.05, [0, 0.01, -0.008], 't2'),
    box([0.38, 0.51, 0.02], [0, 0.265, -0.065], '#120e0c'),
    box([0.03, 0.49, 0.04], [-0.187, 0.255, -0.05], '#1b1613', row(2, 0.374)),
    box([0.325, 0.1, 0.11], [0, 0.055, 0.002], '#1d1e20'),
    // the fret in front, which hides the burner
    cut([[-0.19, 0], [0.19, 0], [0.19, 0.13], [0.14, 0.11], [0.095, 0.15], [0.048, 0.12], [0, 0.17], [-0.048, 0.12], [-0.095, 0.15], [-0.14, 0.11], [-0.19, 0.13]], 0.012, [0, 0.004, 0.06], 't1'),
    box([0.51, 0.018, 0.075], [0, 0.009, 0.0375], 't1', { r: 0.005 }),
    ...coals([0, 0.13, 0.018], 0.31, 4),
    ...flames([0, 0.17, -0.03], 0.27, 0.24),
  ]),
  fire('fire-hole-in-wall', 'Fire, hole in the wall', 'letterbox inset wide long modern gas fireplace flame effect hung mounted pebbles lounge living', [1.1, 0.12, 0.5], { stands: 'wall', h: 0.5, above: [oblong(1.1, 0.12), oblong(0.958, 0.09, 0, 0.015), ...[-0.3, 0, 0.3].map((x) => pad(0.24, 0.045, x, 0.012))], tints: [{ name: 'Frame', tone: STEEL }] }, [
    box([1.1, 0.07, 0.12], [0, 0.035, 0], 't1', { r: 0.004, ...row(2, 0, 0.43) }),
    box([0.07, 0.38, 0.118], [-0.514, 0.25, 0], 't1', { r: 0.004, ...row(2, 1.028) }),
    box([1.0, 0.4, 0.02], [0, 0.25, -0.045], '#100d0c'),
    box([0.98, 0.012, 0.09], [0, 0.075, -0.004], '#1b1613'),
    box([0.075, 0.04, 0.05], [-0.42, 0.097, 0.022], '#d8d4cb', { r: 0.017, turn: [0, 25, 6], ...row(8, 0.12) }),
    box([0.065, 0.036, 0.045], [-0.36, 0.094, -0.004], '#8c8a86', { r: 0.015, turn: [0, -20, -5], ...row(7, 0.12) }),
    ...[-0.3, 0, 0.3].flatMap((x, i) => flames([x, 0.095, -0.028 + i * 0.009], 0.3, 0.2 + (i % 2) * 0.04)),
  ]),
  fire('chimney-stove', 'Chimney breast with a wood burner', 'log stove burning fireplace inglenook oak beam lintel mantel brick recess lounge living', [1.5, 0.85, 2.4], { solid: true, above: BREAST, tints: [{ name: 'Wall', tone: WHITE }, { name: 'Beam', tone: '#7a5232' }, { name: 'Brick', tone: '#9c5f48' }, { name: 'Hearth', tone: '#4a4f54' }] }, [
    box([0.3, 1.06, 0.5], [-0.6, 0.53, -0.175], 't1', row(2, 1.2)),
    box([1.5, 1.34, 0.5], [0, 1.73, -0.175], 't1'),
    box([0.92, 1.07, 0.03], [0, 0.535, -0.405], 't3'),
    box([0.03, 1.054, 0.46], [-0.439, 0.537, -0.17], 't3', row(2, 0.878)),
    box([1.24, 0.17, 0.2], [0, 1.09, 0.12], 't2', { r: 0.012 }),
    box([1.2, 0.05, 0.36], [0, 0.025, 0.245], 't4', { r: 0.004 }),
    box([0.86, 0.05, 0.5], [0, 0.025, -0.16], 't4'),
    ...lift(STOVE.slice(0, -2).map((q) => (q.tone === 't1' ? { ...q, tone: '#3a3c3f' } : q.tone === 't3' ? { ...q, tone: STEEL } : q)), 0, 0.004, -0.06),
    bar(0.062, 0.45, [0, 0.89, -0.13], '#3a3c3f'),
  ]),
  fire('fire-tools', 'Fire tools on a stand', 'companion set poker shovel brush tongs fireside hearth', [0.2, 0.2, 0.658], { tints: [{ name: 'Iron', tone: IRON }, { name: 'Handles', tone: BRASS }] }, [
    lathe([[0, 0], [0.1, 0], [0.1, 0.012], [0.03, 0.022], [0.012, 0.03], [0, 0.03]], 't1'),
    bar(0.009, 0.6, [0, 0.32, 0], 't1'),
    lathe([[0.009, 0.61], [0.017, 0.622], [0.017, 0.64], [0, 0.658]], 't2'),
    box([0.082, 0.012, 0.012], [0.041, 0.535, 0], 't1', ring(4)),
    // hung round it: what each is, from its handle down
    bar(0.005, 0.34, [0.078, 0.35, 0], 't1', ring(4)),
    lathe([[0.007, 0.5], [0.014, 0.51], [0.011, 0.555], [0.015, 0.575], [0, 0.585]], 't2', { at: [0.078, 0, 0], ...ring(4) }),
    box([0.012, 0.16, 0.075], [0.08, 0.13, 0], 't1', { r: 0.004 }),
    bar(0.026, 0.11, [0, 0.13, 0.074], '#6a4d33', { top: 0.016 }),
    box([0.014, 0.13, 0.012], [-0.09, 0.12, 0], 't1', { r: 0.003, ...row(2, 0.022) }),
    bar(0.003, 0.14, [0, 0.115, -0.078], 't1', { top: 0.006 }),
  ]),
  fire('fire-guard', 'Fire guard', 'fireguard spark screen folding three panels mesh child safety hearth', [0.927, 0.27, 0.72], { tints: [{ name: 'Frame', tone: IRON }] }, [
    ...panes(0.6, 0.72, [0, 0.127], 0),
    ...panes(0.3, 0.66, [-0.383, -0.003], -60),
    ...panes(0.3, 0.66, [0.383, -0.003], 60),
  ]),
]
