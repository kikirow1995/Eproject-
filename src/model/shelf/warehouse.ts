// Racking, trolleys and what stands in a warehouse and a yard.

import type { LibThing } from '../library'
import type { P2, Shape, V3 } from '../look3'
import { arc, bow, flat, oval, side, square } from './outlines'
import { bar, board, facet, moved, rounded, wire } from './struts'
import { BIRCH, BLACK, CHARCOAL, GREY_PAINT, IRON, ORANGE, PINE, RED, RUBBER, STAINLESS, STEEL, WHITE, YELLOW } from './tones'
import { box, cut, family, four, lathe, rod, row } from './write'

const rack = family('item', 'Warehouse', 'RCK')
const pallet = family('item', 'Warehouse', 'PAL')
const trolley = family('item', 'Warehouse', 'TRL')
const yard = family('item', 'Warehouse', 'CON')

const CARD = '#b9935f'
const TAPE = '#8c6c42'
const FILM = '#c5ced2'
const PALE_WOOD = '#c2a071'
const FRAME = { name: 'Frames', tone: '#2f5f8f' }
const BEAMS = { name: 'Beams', tone: ORANGE }

/** A shipping container from above: its corners, the folds in its roof, and its two doors in front. */
const containerTop = (d: number): P2[][] => {
  const n = Math.round(d / 0.8)
  return [square(2.438, d), ...Array.from({ length: n - 1 }, (_, i) => square(2.14, 0.05, 0, d * ((i + 1) / n - 0.5) - 0.05)), ...[-1, 1].flatMap((k) => [square(1.03, 0.06, k * 0.525, d / 2 - 0.03), square(0.17, 0.17, k * 1.134, d / 2 - 0.085), square(0.17, 0.17, k * 1.134, 0.085 - d / 2)])]
}
/** What stands to both sides of the middle. */
const sides = (one: (k: number) => Shape[]): Shape[] => [-1, 1].flatMap(one)

/** A pallet as it is seen from the front: its boards on three bearers. That is enough of it under a load. */
const plain = (w: number, d: number, x: number, y: number, z: number, tone = PALE_WOOD): Shape =>
  cut([[-w / 2, 0], [0.1 - w / 2, 0], [0.1 - w / 2, 0.12], [-0.05, 0.12], [-0.05, 0], [0.05, 0], [0.05, 0.12], [w / 2 - 0.1, 0.12], [w / 2 - 0.1, 0], [w / 2, 0], [w / 2, 0.15], [-w / 2, 0.15]], d, [x, y, z], tone)
/** All of its boards. */
const boards = (w: number, d: number, tone = PALE_WOOD): Shape[] => [
  box([w, 0.022, 0.1], [0, 0.139, d / 2 - 0.05], tone, row(7, 0, 0, (0.1 - d) / 6)),
  box([0.08, 0.108, d - 0.004], [0.042 - w / 2, 0.075, 0], tone, row(3, (w - 0.084) / 2)),
  box([w, 0.022, 0.1], [0, 0.011, d / 2 - 0.05], tone, row(3, 0, 0, (0.1 - d) / 2)),
]
/** One with a load on it, which hides nearly all of its boards. */
export const laden = (w: number, d: number): Shape[] => [plain(w, d, 0, 0, 0), box([w - 0.06, 0.02, d - 0.06], [0, 0.011, 0], '#a98a5e')]
/** A cardboard box with tape round it, stood on a place and turned a little. */
const parcel = (w: number, h: number, d: number, [x, y, z]: V3, q = 0, tone = CARD): Shape[] => [box([w, h, d], [x, y + h / 2, z], tone, { turn: [0, q, 0] }), box([0.05, h + 0.002, d + 0.004], [x, y + h / 2, z], TAPE, { turn: [0, q, 0] })]
/** Goods on it, so wide, so high and so deep, with the middle of their foot at a place: boxes with a seam of tape between them, something wound round with film, or sacks. */
const goods = (kind: 'boxes' | 'film' | 'sacks', w: number, h: number, d: number, [x, y, z]: V3): Shape[] => {
  if (kind === 'sacks') return [box([w, h / Math.round(h / 0.24) + 0.012, d], [x, y + h / Math.round(h / 0.24) / 2 + 0.006, z], '#d3cab6', { r: 0.07, ...row(Math.round(h / 0.24), 0, h / Math.round(h / 0.24)) }), box([0.02, h * 0.97, d + 0.004], [x, y + h * 0.485, z], '#a89f8b')]
  if (kind === 'film') return [box([w, h, d], [x, y + h / 2, z], FILM, { r: 0.05 }), box([w + 0.008, 0.012, d + 0.008], [x, y + h * 0.24, z], '#a9b4b9', row(2, 0, h * 0.5)), box([w * 0.42, h * 0.3, d + 0.006], [x - w * 0.1, y + h * 0.42, z], '#d9e0e2')]
  return [box([w, h, d], [x, y + h / 2, z], CARD), box([0.05, h - 0.004, d + 0.01], [x, y + h / 2, z], TAPE), box([w + 0.006, 0.012, d + 0.006], [x, y + h / 3, z], '#7d5f39', row(2, 0, h / 3))]
}

const HIGH = 4
/** A frame of racking: two posts with a strut that goes to and fro between them. */
const upright = (x: number): Shape[] => {
  const go = Array.from({ length: 8 }, (_, i): P2 => [i % 2 ? -0.38 : 0.38, 0.22 + i * 0.51])
  return [box([0.09, HIGH, 0.07], [x, HIGH / 2, 0.415], 't1', row(2, 0, 0, -0.83)), side([...go.map(([a, b]): P2 => [a + 0.036, b]), ...[...go].reverse().map(([a, b]): P2 => [a - 0.036, b])], 0.034, [x, 0, 0], 't1')]
}
/** A bay of it: the first has a frame at both ends, and what is stood on to it has one, as it shares the other. */
const bay = (beam: number, first: boolean, full: boolean): Shape[] => {
  const x = first ? 0 : -0.045
  // two that lie across it or three that lie along it, as many as go on the beams
  const n = beam > 3 ? 3 : 2
  const [w, d] = beam === 2.7 ? [1.2, 1] : [1, 1.2]
  const kinds = [['film', 1.12], ['boxes', 0.96], ['boxes', 0.72], ['sacks', 0.95], ['film', 0.86], ['boxes', 1.05], ['film', 1], ['sacks', 0.76], ['boxes', 0.9]] as const
  return [
    ...(first ? upright(-beam / 2 - 0.045) : []),
    ...upright(x + beam / 2 + 0.045),
    box([beam, 0.11, 0.05], [x, 1.5, 0.424], 't2', { again: [{ n: 2, by: [0, 1.5, 0] }, { n: 2, by: [0, 0, -0.848] }] }),
    ...(full
      ? [0, 1.555, 3.055].flatMap((y, j) =>
          Array.from({ length: n }, (_, i) => i).flatMap((i): Shape[] => {
            const at = x + (i - (n - 1) / 2) * (beam / n)
            // something else in the next one, and one place left empty, so that a run of them is not all the same
            const [kind, h] = kinds[(i * 2 + j * 3 + (first ? 0 : 5)) % 9]
            return j === 1 && i === (first ? 2 : 0) ? [] : [plain(w, d, at, y, 0), ...goods(kind, w - 0.04, h, d - 0.06, [at, y + 0.15, 0])]
          }),
        )
      : []),
  ]
}

/** Shelving on four posts, with something on it or not. */
const shelves = (w: number, d: number, h: number, levels: number, beam: number, full: boolean): Shape[] => {
  const ys = Array.from({ length: levels }, (_, i) => 0.12 + (i * (h - 0.2)) / (levels - 1))
  const step = (h - 0.2) / (levels - 1)
  return [
    box([0.05, h, 0.045], [-w / 2 + 0.025, h / 2, d / 2 - 0.0225], 't1', four(w - 0.05, 0.045 - d)),
    ...[-1, 1].map((k) => side([[-d / 2 + 0.03, 0.3], [d / 2 - 0.03, h * 0.5], [-d / 2 + 0.03, h * 0.86], [-d / 2 + 0.03, h * 0.86 - 0.05], [d / 2 - 0.1, h * 0.5], [-d / 2 + 0.03, 0.35]], 0.016, [k * (w / 2 - 0.02), 0, 0], 't1')),
    box([w - 0.1, beam, 0.03], [0, ys[0] - beam / 2, d / 2 - 0.02], 't2', { again: [{ n: levels, by: [0, step, 0] }, { n: 2, by: [0, 0, 0.04 - d] }] }),
    box([w - 0.09, 0.02, d - 0.07], [0, ys[0] + 0.006, 0], PINE, row(levels, 0, step)),
    ...(full
      ? ys.slice(0, -1).flatMap((y, j): Shape[] => {
          const n = Math.round(w / 0.46)
          return Array.from({ length: n }, (_, i) => i).flatMap((i): Shape[] => {
            const [bw, bh] = [0.3 + ((i * 7 + j * 5) % 3) * 0.035, step * (0.42 + ((i * 5 + j * 3) % 4) * 0.1)]
            const at: V3 = [(i - (n - 1) / 2) * ((w - 0.14) / n) + ((i + j) % 2) * 0.02, y + 0.016 + bh / 2, 0.01]
            return (i + j * 2) % 5 === 3 ? [box([0.34, step * 0.36, d - 0.14], [at[0], y + 0.016 + step * 0.18, 0.01], j % 2 ? '#3f6f93' : '#9b3f36', { r: 0.012 })] : [box([bw, bh, d - 0.12], at, (i + j) % 3 ? CARD : '#c8ab7c'), ...((i + j) % 2 ? [] : [box([0.05, bh - 0.004, d - 0.114], at, TAPE)])]
          })
        })
      : []),
  ]
}

/** A steel drum for 205 litres, with its lid a little below its rim. */
export const DRUM: P2[] = [[0, 0], [0.285, 0], [0.285, 0.28], [0.295, 0.295], [0.285, 0.31], [0.285, 0.57], [0.295, 0.585], [0.285, 0.6], [0.285, 0.88], [0.273, 0.862], [0, 0.862]]

/** A cage on four castors, with a rail of mesh on three sides of it. */
const cage = (full: boolean): Shape[] => [
  box([0.7, 0.04, 0.82], [0, 0.19, 0], 't1'),
  ...sides((k) => [
    rod(0.0625, 0.035, [k * 0.27, 0.0625, 0.33], RUBBER, { turn: [0, 0, 90], ...row(2, 0, 0, -0.66) }),
    box([0.05, 0.08, 0.06], [k * 0.27, 0.13, 0.33], STEEL, row(2, 0, 0, -0.66)),
    bar(0.013, [k * 0.345, 0.2, 0.4], [k * 0.345, 1.677, 0.4], 't1', row(2, 0, 0, -0.8)),
    bar(0.013, [k * 0.345, 1.677, 0.412], [k * 0.345, 1.677, -0.412], 't1'),
    wire(0.01, [k * 0.345, 0.2, 0.24], [k * 0.345, 1.67, 0.24], 't1', row(4, 0, 0, -0.16)),
    wire(0.01, [k * 0.345, 0.56, 0.4], [k * 0.345, 0.56, -0.4], 't1', row(3, 0, 0.37)),
  ]),
  wire(0.01, [-0.207, 0.2, -0.4], [-0.207, 1.67, -0.4], 't1', row(4, 0.138)),
  wire(0.01, [-0.345, 0.56, -0.4], [0.345, 0.56, -0.4], 't1', row(3, 0, 0.37)),
  bar(0.013, [-0.345, 1.677, -0.4], [0.345, 1.677, -0.4], 't1'),
  box([0.69, 0.025, 0.006], [0, 0.95, 0.41], '#2f3134'),
  ...(full
    ? ([[-0.13, 0.36, 0.05, 0.38, 0.3, 0.6, 4, CARD], [0.2, 0.34, -0.05, 0.22, 0.26, 0.5, -3, '#c8ab7c'], [-0.02, 0.63, -0.04, 0.56, 0.24, 0.56, 3, '#c8ab7c'], [-0.12, 0.87, 0.1, 0.34, 0.24, 0.42, -8, CARD], [0.18, 0.85, -0.12, 0.24, 0.2, 0.36, 6, '#a9b7bf'], [0.02, 1.09, 0.02, 0.44, 0.2, 0.46, 9, CARD]] as const).flatMap(([x, y, z, w, h, d, q, tone]): Shape[] => [box([w, h, d], [x, y, z], tone, { turn: [0, q, 0] }), box([0.05, h + 0.002, d + 0.004], [x, y, z], tone === '#a9b7bf' ? '#8e9da6' : TAPE, { turn: [0, q, 0] })])
    : []),
]

/** So far from the middle of the bend, at so many degrees, and so high. */
const round = (r: number, q: number, y: number): V3 => [-0.74 + r * Math.cos((q * Math.PI) / 180), y, 0.74 + r * Math.sin((q * Math.PI) / 180)]

export const WAREHOUSE: LibThing[] = rounded([
  pallet('pallet', 'Pallet', 'wooden empty skid warehouse loading 1200 x 1000', [1.2, 1, 0.15], { top: true, tints: [{ name: 'Wood', tone: PALE_WOOD }] }, boards(1.2, 1, 't1')),
  pallet('pallet-boxes', 'Pallet of boxes', 'loaded cartons goods delivery stock warehouse cardboard', [1.2, 1, 1.164], { solid: true, tints: [{ name: 'Boxes', tone: CARD }] }, [
    ...laden(1.2, 1),
    ...[0, 1, 2].flatMap((j): Shape[] => {
      const flip = j % 2
      return [box([0.388, 0.336, 0.485], [-0.392 + flip * 0.004, 0.319 + j * 0.338, 0.244], j === 2 ? '#c3a06c' : 't1', { r: 0.006, again: [{ n: 3, by: [0.392, 0, 0] }, { n: 2, by: [0, 0, -0.488] }] })]
    }),
    box([0.05, 1.013, 0.978], [-0.39, 0.6575, 0], TAPE, row(3, 0.392)),
  ]),
  pallet('pallet-wrapped', 'Pallet, wrapped', 'loaded shrink stretch film goods delivery stock warehouse', [1.2, 1, 1.38], { solid: true, tints: [{ name: 'Film', tone: FILM }] }, [
    ...laden(1.2, 1),
    box([1.14, 1.23, 0.94], [0, 0.765, 0], CARD),
    box([1.18, 1.22, 0.98], [0, 0.75, 0], 't1', { r: 0.02 }),
    ...[0.34, 0.55, 0.78, 0.99, 1.2].map((y, i) => box([1.186, 0.016, 0.986], [0, y, 0], i % 2 ? '#aab5ba' : '#dde4e6', { r: 0.005 })),
    box([0.3, 0.21, 0.984], [0.26, 1, 0], '#e9e7e0'),
  ]),
  pallet('pallets-stack', 'Pallets, stack of ten', 'empty wooden pile warehouse yard', [1.2, 1, 1.5], { solid: true, tints: [{ name: 'Wood', tone: PALE_WOOD }] }, [
    // the bearers run right up it, and what lies across them is the top of one with the foot of the next
    box([0.1, 1.478, 0.992], [-0.546, 0.74, 0], '#a98a5e', row(3, 0.546)),
    box([1.2, 0.022, 1], [0, 0.011, 0], 't1'),
    box([1.2, 0.044, 1], [0, 0.15, 0], 't1', row(9, 0, 0.15)),
    box([1.2, 0.022, 0.1], [0, 1.489, 0.45], 't1', row(7, 0, 0, -0.15)),
  ]),
  pallet('pallet-cage', 'Stillage with mesh sides', 'cage pallet box steel post bin warehouse scrap parts stacking', [1.2, 1, 0.98], { solid: true, tints: [{ name: 'Metal', tone: '#5c6f84' }] }, [
    box([0.06, 0.98, 0.06], [-0.57, 0.49, 0.47], 't1', four(1.14, -0.94)),
    box([1.14, 0.04, 0.94], [0, 0.14, 0], 't1'),
    box([1.14, 0.05, 0.03], [0, 0.93, 0.47], 't1', row(2, 0, 0, -0.94)),
    box([0.03, 0.05, 0.9], [-0.57, 0.93, 0], 't1', row(2, 1.14)),
    // on all four sides at once: thin bars that go right round
    wire(0.008, [-0.38, 0.14, 0.47], [-0.38, 0.92, 0.47], STEEL, { again: [{ n: 6, by: [0.152, 0, 0] }, { n: 2, by: [0, 0, -0.94] }] }),
    wire(0.008, [-0.57, 0.14, 0.31], [-0.57, 0.92, 0.31], STEEL, { again: [{ n: 5, by: [0, 0, -0.155] }, { n: 2, by: [1.14, 0, 0] }] }),
    wire(0.008, [-0.55, 0.4, 0.47], [0.55, 0.4, 0.47], STEEL, { again: [{ n: 2, by: [0, 0.26, 0] }, { n: 2, by: [0, 0, -0.94] }] }),
    wire(0.008, [-0.57, 0.4, 0.45], [-0.57, 0.4, -0.45], STEEL, { again: [{ n: 2, by: [0, 0.26, 0] }, { n: 2, by: [1.14, 0, 0] }] }),
    ...([[-0.3, 0.24, 0.2, 25], [0.12, 0.22, 0.12, 60], [0.36, 0.24, -0.22, 10], [-0.18, 0.24, -0.2, 75], [0.02, 0.38, -0.02, 40]] as const).map(([x, y, z, q]) => box([0.3, 0.16, 0.24], [x, y, z], q % 20 ? '#8b9094' : '#a3753f', { r: 0.02, turn: [8, q, 5] })),
  ]),
  pallet('ibc', 'IBC, 1000 litres', 'intermediate bulk container tank cage water chemical liquid tote plastic', [1.2, 1, 1.155], { solid: true, tints: [{ name: 'Tank', tone: '#e3e6e4' }] }, [
    ...laden(1.2, 1),
    box([1.14, 0.95, 0.94], [0, 0.63, 0], 't1', { r: 0.09 }),
    // each bar of the cage is a thin plate right through, so that it shows on all sides
    box([1.17, 0.016, 0.97], [0, 0.17, 0], STAINLESS, row(5, 0, 0.18)),
    box([0.016, 0.938, 0.97], [-0.39, 0.622, 0], STAINLESS, row(5, 0.195)),
    box([1.17, 0.938, 0.016], [0, 0.622, -0.285], STAINLESS, row(4, 0, 0, 0.19)),
    box([0.02, 0.938, 0.02], [-0.577, 0.622, 0.477], STAINLESS, four(1.154, -0.954)),
    box([1.174, 0.02, 0.022], [0, 1.1, 0.476], STAINLESS, row(2, 0, 0, -0.952)),
    box([0.022, 0.02, 0.96], [-0.576, 1.1, 0], STAINLESS, row(2, 1.152)),
    box([0.022, 0.02, 0.96], [-0.27, 1.112, 0], STAINLESS, row(2, 0.54)),
    rod(0.09, 0.05, [0, 1.13, 0], '#2f3134'),
    box([0.34, 0.24, 0.01], [0.18, 0.72, 0.49], WHITE),
    rod(0.04, 0.09, [0, 0.27, 0.45], '#3a3d41', { turn: [90, 0, 0] }),
    box([0.09, 0.02, 0.03], [0, 0.33, 0.476], RED),
  ]),
  pallet('drums-pallet', 'Drums on a pallet', 'oil barrels 205 litre four chemical fuel steel', [1.2, 1.2, 1.03], { solid: true, tints: [{ name: 'Drums', tone: '#2f5f8f' }] }, [
    ...laden(1.2, 1.2),
    lathe(DRUM, 't1', { at: [-0.298, 0.15, 0.298], ...four(0.596, -0.596) }),
    box([0.055, 0.014, 0.055], [-0.42, 1.018, 0.4], STEEL, { turn: [0, 20, 0], ...four(0.596, -0.596) }),
  ]),
  pallet('gas-cage', 'Gas bottles in a cage', 'propane butane cylinders store lpg forklift lockable mesh outside', [1.86, 0.783, 1.919], { solid: true, tints: [{ name: 'Cage', tone: STEEL }, { name: 'Bottles', tone: '#b4452f' }], above: [square(1.86, 0.78), square(1.7, 0.6), ...[[-0.65, 0.1875], [-0.245, 0.1875], [0.19, 0.16], [0.62, 0.1875]].flatMap(([x, r]) => [oval(r, r, 14, x, 0.01), oval(0.05, 0.05, 8, x, 0.01)])] }, moved([0, 0, -0.01], [
    box([1.8, 0.06, 0.7], [0, 0.09, 0], 't1'),
    box([0.05, 1.78, 0.05], [-0.875, 0.92, 0.325], 't1', row(2, 1.75)),
    box([0.05, 1.865, 0.05], [-0.875, 0.9625, -0.325], 't1', row(2, 1.75)),
    box([0.05, 0.06, 0.05], [-0.7, 0.03, 0.28], 't1', four(1.4, -0.56)),
    box([1.8, 0.05, 0.05], [0, 1.79, 0.325], 't1', row(2, 0, 0, -0.65)),
    box([0.05, 0.05, 0.6], [-0.875, 1.79, 0], 't1', row(2, 1.75)),
    facet([[-0.93, 1.819, 0.4], [0.93, 1.819, 0.4], [0.93, 1.909, -0.38], [-0.93, 1.909, -0.38]], 0.02, 't1'),
    box([0.04, 1.62, 0.03], [-0.03, 0.94, 0.33], 't1', row(2, 0.06)),
    wire(0.008, [-0.7, 0.12, 0.33], [-0.7, 1.77, 0.33], 't1', { again: [{ n: 4, by: [0.165, 0, 0] }, { n: 2, by: [0.905, 0, 0] }] }),
    wire(0.008, [-0.6, 0.12, -0.33], [-0.6, 1.77, -0.33], 't1', row(5, 0.3)),
    wire(0.008, [-0.86, 0.53, 0.33], [0.86, 0.53, 0.33], 't1', { again: [{ n: 3, by: [0, 0.41, 0] }, { n: 2, by: [0, 0, -0.66] }] }),
    wire(0.008, [-0.875, 0.12, 0.13], [-0.875, 1.77, 0.13], 't1', { again: [{ n: 2, by: [0, 0, -0.22] }, { n: 2, by: [1.75, 0, 0] }] }),
    box([0.09, 0.12, 0.04], [0, 1.02, 0.35], IRON, { r: 0.008 }),
    box([0.34, 0.24, 0.012], [-0.46, 1.36, 0.341], '#d9b53a'),
    ...([[-0.65, 1.16, 0.1875, 't2'], [-0.245, 1.16, 0.1875, 't2'], [0.19, 0.5, 0.16, '#3d6ea8'], [0.62, 1.16, 0.1875, 't2']] as const).flatMap(([x, h, r, tone]): Shape[] => [
      lathe([[0, 0.12], [r, 0.12], [r, h - 0.12], [r * 0.78, h - 0.03], [0, h]], tone, { at: [x, 0, 0.02] }),
      rod(0.075, 0.13, [x, h + 0.055, 0.02], tone),
      box([0.05, 0.06, 0.05], [x, h + 0.14, 0.02], '#b08d4f'),
    ]),
  ])),
  ...([2.25, 2.7, 3.3] as const).flatMap((beam) =>
    [false, true].flatMap((full) =>
      [true, false].map((first) =>
        rack(
          `racking-${beam * 1000}-${first ? 'first' : 'next'}${full ? '-loaded' : ''}`,
          `Pallet racking, ${beam} m, ${first ? 'first bay' : 'next bay'}${full ? ', loaded' : ''}`,
          `warehouse storage rack beams frames uprights shelving ${beam === 2.25 ? 'narrow' : beam === 3.3 ? 'wide' : 'standard'} ${first ? 'starter' : 'add on extension'}`,
          [beam + (first ? 0.18 : 0.09), full ? (beam === 2.7 ? 1 : 1.2) : 0.9, full ? (first || beam > 3 ? 4.205 : 4.065) : HIGH],
          { solid: true, tints: [FRAME, BEAMS] },
          bay(beam, first, full),
        ),
      ),
    ),
  ),
  ...[false, true].flatMap((full) => [
    rack(`shelving-long-span${full ? '-full' : ''}`, `Shelving, long span${full ? ', with boxes on it' : ''}`, 'warehouse stock room storage rack heavy duty 2 m wide chipboard', [2, 0.6, 2], { solid: true, tints: [FRAME, BEAMS] }, shelves(2, 0.6, 2, 4, 0.08, full)),
    rack(`shelving-boltless${full ? '-full' : ''}`, `Shelving, boltless${full ? ', with boxes on it' : ''}`, 'garage loft stock room storage rack metal racking 900 mm wide unit', [0.9, 0.45, 1.8], { solid: true, tints: [{ name: 'Frame', tone: '#7a8086' }, { name: 'Edges', tone: '#8d9297' }] }, shelves(0.9, 0.45, 1.8, 5, 0.04, full)),
  ]),
  rack('racking-cantilever', 'Cantilever racking with pipes', 'warehouse timber merchant steel tube lengths storage arms rack', [3.2, 1.16, 2.8], { solid: true, tints: [FRAME, { name: 'Arms', tone: ORANGE }] }, moved([0, 0, -0.05], [
    box([0.12, 2.8, 0.16], [-1.2, 1.4, -0.45], 't1', row(3, 1.2)),
    box([0.12, 0.14, 1.16], [-1.2, 0.07, 0.05], 't1', row(3, 1.2)),
    box([2.4, 0.06, 0.05], [0, 0.42, -0.48], 't1', row(2, 0, 1.9)),
    board([0.04, 0.03], [-1.2, 0.45, -0.5], [0, 2.3, -0.5], 't1'),
    board([0.04, 0.03], [1.2, 0.45, -0.5], [0, 2.3, -0.5], 't1'),
    side([[-0.38, 0.755], [0.6, 0.795], [0.6, 0.975], [0.57, 0.975], [0.57, 0.885], [-0.38, 0.845]], 0.07, [-1.2, 0, 0], 't2', { again: [{ n: 3, by: [1.2, 0, 0] }, { n: 4, by: [0, 0.56, 0] }] }),
    // on each pair of arms something else: big pipes, copper, planks and bars
    rod(0.085, 3.1, [0.02, 0.226, -0.2], '#8c8f92', { turn: [0, 0, 90], ...row(4, 0, 0, 0.19) }),
    rod(0.04, 3.2, [0, 0.889, -0.3], '#c2c7ca', { turn: [0, 0, 90], ...row(6, 0, 0.004, 0.1) }),
    rod(0.04, 3, [0.04, 0.953, -0.25], '#b4babd', { turn: [0, 0, 90], ...row(3, 0, 0.004, 0.1) }),
    rod(0.028, 3, [-0.05, 1.437, -0.3], '#b0704b', { turn: [0, 0, 90], ...row(6, 0, 0.003, 0.075) }),
    box([3.1, 0.206, 0.2], [0.03, 2.079, -0.24], PINE, row(3, 0, 0.009, 0.22)),
    box([3.106, 0.006, 0.64], [0.03, 2.036, -0.02], '#a98a5e', { turn: [-2.35, 0, 0], ...row(3, 0, 0.052) }),
    box([3, 0.06, 0.06], [-0.05, 2.5605, -0.27], '#8c4a35', row(5, 0, 0.0055, 0.13)),
  ])),
  rack('louvre-bins', 'Bins on a louvred panel', 'small parts screws fixings stores wall workshop plastic storage picking', [1, 0.254, 1.05], { stands: 'wall', h: 0.7, tints: [{ name: 'Panel', tone: GREY_PAINT }, { name: 'Bins above', tone: '#3b6ea5' }, { name: 'Bins below', tone: '#b5402f' }] }, moved([0, 0, 0.003], [
    box([1, 1.05, 0.02], [0, 0.525, -0.12], 't1', { r: 0.004 }),
    box([0.98, 0.03, 0.014], [0, 0.257, -0.106], '#868c8f', row(4, 0, 0.25)),
    // small ones above and bigger ones below, open at the top in front
    ...([[0.83, 5, 0.12, 't2'], [0.56, 4, 0.16, '#d9a72c'], [0.29, 4, 0.16, 't3'], [0, 3, 0.2, 't3']] as const).flatMap(([y, n, s, tone]): Shape[] => {
      const [w, d, h] = [0.94 / n - 0.02, s * 1.18, s * 0.94]
      return [side([[0, 0], [d, 0], [d, h * 0.42], [d * 0.78, h * 0.62], [0, h]], w, [-0.47 + 0.47 / n, y + 0.02, -0.112], tone, row(n, 0.94 / n)), side([[0.012, h * 0.8], [d * 0.8, h * 0.5], [d * 0.8, h * 0.625], [0.012, h * 1.01]], w - 0.024, [-0.47 + 0.47 / n, y + 0.02, -0.112], '#3a3c3e', row(n, 0.94 / n))]
    }),
  ])),
  trolley('cage-trolley', 'Cage trolley', 'roll container mesh castors supermarket delivery laundry', [0.716, 0.826, 1.69], { tints: [{ name: 'Metal', tone: STAINLESS }] }, cage(false)),
  trolley('cage-trolley-full', 'Cage trolley with parcels', 'roll container mesh castors supermarket delivery post boxes', [0.716, 0.826, 1.69], { tints: [{ name: 'Metal', tone: STAINLESS }] }, cage(true)),
  trolley('sack-truck', 'Sack truck', 'hand barrow trolley two wheels moving boxes delivery lifting', [0.534, 0.525, 1.218], { tints: [{ name: 'Frame', tone: '#b0402f' }] }, moved([0, 0, -0.043], [
    ...sides((k) => [
      bar(0.016, [k * 0.15, 0.03, 0.08], [k * 0.15, 0.98, 0], 't1'),
      bar(0.016, [k * 0.15, 0.97, 0], [k * 0.175, 1.131, -0.097], 't1'),
      bar(0.021, [k * 0.174, 1.125, -0.088], [k * 0.19, 1.2, -0.2], BLACK),
      board([0.03, 0.03], [k * 0.17, 0.13, -0.09], [k * 0.151, 0.448, 0.034], 't1'),
      rod(0.13, 0.075, [k * 0.225, 0.13, -0.09], RUBBER, { turn: [0, 0, 90] }),
      rod(0.055, 0.084, [k * 0.225, 0.13, -0.09], '#d8d4c8', { turn: [0, 0, 90] }),
    ]),
    ...[0.24, 0.48, 0.72, 0.94].map((y) => box([0.3, 0.025, 0.02], [0, y, 0.083 - y * 0.084], 't1')),
    board([0.03, 0.016], [0, 0.24, 0.063], [0, 0.94, 0.004], 't1'),
    rod(0.012, 0.42, [0, 0.13, -0.09], STEEL, { turn: [0, 0, 90] }),
    box([0.42, 0.012, 0.23], [0, 0.012, 0.19], STEEL, { r: 0.004 }),
    box([0.34, 0.1, 0.012], [0, 0.056, 0.08], STEEL),
  ])),
  trolley('pallet-truck', 'Pallet truck', 'hand pump jack hydraulic forks lifting moving warehouse', [0.54, 1.607, 1.206], { tints: [{ name: 'Paint', tone: '#d9782b' }] }, moved([0, 0, -0.162], [
    ...sides((k) => [
      box([0.16, 0.05, 1.12], [k * 0.19, 0.065, 0.3], 't1', { r: 0.008 }),
      facet([[k * 0.19 - 0.08, 0.09, 0.85], [k * 0.19 + 0.08, 0.09, 0.85], [k * 0.19 + 0.05, 0.04, 0.96], [k * 0.19 - 0.05, 0.04, 0.96]], 0.03, 't1'),
      rod(0.036, 0.09, [k * 0.19, 0.036, 0.68], '#d8d4c8', { turn: [0, 0, 90], ...row(2, 0, 0, -0.085) }),
      rod(0.09, 0.05, [k * 0.07, 0.09, -0.4], BLACK, { turn: [0, 0, 90] }),
      rod(0.045, 0.054, [k * 0.07, 0.09, -0.4], '#d8d4c8', { turn: [0, 0, 90] }),
      board([0.04, 0.05], [k * 0.12, 0.09, -0.256], [k * 0.07, 0.42, -0.3], 't1'),
      bar(0.014, [0, 1.03, -0.58], [k * 0.12, 1.1, -0.6], BLACK),
      bar(0.018, [k * 0.12, 1.1, -0.6], [k * 0.08, 1.19, -0.625], BLACK),
    ]),
    box([0.52, 0.15, 0.09], [0, 0.13, -0.26], 't1', { r: 0.015 }),
    facet([[-0.24, 0.2, -0.24], [0.24, 0.2, -0.24], [0.1, 0.44, -0.29], [-0.1, 0.44, -0.29]], 0.04, 't1'),
    rod(0.05, 0.26, [0, 0.3, -0.4], CHARCOAL),
    rod(0.024, 0.1, [0, 0.43, -0.4], STAINLESS),
    box([0.13, 0.035, 0.17], [0, 0.455, -0.36], 't1', { r: 0.008 }),
    box([0.12, 0.1, 0.14], [0, 0.2, -0.4], CHARCOAL, { r: 0.02 }),
    bar(0.019, [0, 0.24, -0.42], [0, 1.05, -0.585], 't1'),
    bar(0.016, [-0.085, 1.19, -0.625], [0.085, 1.19, -0.625], BLACK),
    board([0.02, 0.008], [0.04, 0.2, -0.42], [0.09, 0.215, -0.52], IRON),
    box([0.06, 0.012, 0.08], [0.09, 0.215, -0.53], IRON),
  ])),
  trolley('platform-trolley', 'Platform trolley', 'flat bed hand truck moving boxes warehouse store cash and carry', [0.71, 1.157, 1.016], { tints: [{ name: 'Metal', tone: '#3d6ea8' }] }, moved([0, 0, 0.023], [
    box([0.7, 0.04, 1.1], [0, 0.2, 0], BIRCH, { r: 0.004 }),
    box([0.71, 0.05, 1.11], [0, 0.17, 0], 't1', { r: 0.008 }),
    ...sides((k) => [bar(0.016, [k * 0.31, 0.19, -0.52], [k * 0.31, 0.94, -0.58], 't1'), bar(0.016, [k * 0.31, 0.93, -0.58], [k * 0.25, 1, -0.586], 't1')]),
    bar(0.016, [-0.255, 1, -0.586], [0.255, 1, -0.586], 't1'),
    bar(0.012, [-0.31, 0.6, -0.553], [0.31, 0.6, -0.553], 't1'),
    ...sides((k) => [rod(0.075, 0.04, [k * 0.26, 0.075, 0.42], RUBBER, { turn: [0, 0, 90], ...row(2, 0, 0, -0.84) }), rod(0.03, 0.046, [k * 0.26, 0.075, 0.42], STEEL, { turn: [0, 0, 90], ...row(2, 0, 0, -0.84) }), box([0.06, 0.07, 0.07], [k * 0.26, 0.12, 0.42], STEEL, row(2, 0, 0, -0.84))]),
    ...parcel(0.42, 0.3, 0.34, [-0.05, 0.22, -0.28], 6),
    ...parcel(0.36, 0.22, 0.42, [0.06, 0.22, 0.2], -8, '#c8ab7c'),
  ])),
  trolley('picker-steps', "Order picker's steps", 'ladder mobile safety warehouse platform wheels handrail stock room library', [0.705, 1.556, 2.576], { tints: [{ name: 'Frame', tone: '#3d6ea8' }] }, moved([0, 0, -0.018], [
    // seven treads up to a platform with a rail round it
    ...sides((k) => [
      board([0.03, 0.06], [k * 0.3, 0.12, 0.72], [k * 0.3, 1.66, -0.24], 't1'),
      bar(0.016, [k * 0.31, 0.12, 0.7], [k * 0.31, 0.96, 0.78], 't1'),
      bar(0.016, [k * 0.31, 0.95, 0.78], [k * 0.31, 2.56, -0.26], 't1'),
      bar(0.016, [k * 0.31, 2.56, -0.26], [k * 0.31, 2.56, -0.72], 't1'),
      board([0.03, 0.03], [k * 0.31, 2.56, -0.72], [k * 0.31, 0.12, -0.74], 't1'),
      bar(0.016, [k * 0.31, 1.62, -0.24], [k * 0.31, 2.56, -0.26], 't1'),
      bar(0.013, [k * 0.31, 2.1, -0.25], [k * 0.31, 2.1, -0.73], 't1'),
      board([0.03, 0.03], [k * 0.31, 0.12, 0.7], [k * 0.31, 0.12, -0.74], 't1'),
      board([0.024, 0.024], [k * 0.31, 0.14, -0.72], [k * 0.31, 0.92, 0.22], 't1'),
      rod(0.06, 0.035, [k * 0.335, 0.06, 0.6], RUBBER, { turn: [0, 0, 90], ...row(2, 0, 0, -1.3) }),
    ]),
    box([0.6, 0.025, 0.17], [0, 0.3, 0.6], '#5f656a', row(6, 0, 0.223, -0.139)),
    box([0.62, 0.03, 0.5], [0, 1.65, -0.49], '#5f656a'),
    box([0.62, 0.1, 0.02], [0, 1.71, -0.735], 't1'),
    ...[2.1, 2.56].map((y) => bar(0.014, [-0.31, y, -0.725], [0.31, y, -0.725], 't1')),
    ...[0.12, 0.8].map((y) => board([0.024, 0.024], [-0.31, y, -0.74], [0.31, y, -0.74], 't1')),
  ])),
  trolley('crates-dolly', 'Crates on a dolly', 'plastic tote boxes stack bread trays delivery wheels stacking', [0.6, 0.4, 1.377], { tints: [{ name: 'Crates', tone: '#3b6ea5' }] }, [
    box([0.6, 0.05, 0.4], [0, 0.125, 0], '#3a3d41', { r: 0.012 }),
    ...sides((k) => [rod(0.05, 0.03, [k * 0.25, 0.05, 0.15], RUBBER, { turn: [0, 0, 90], ...row(2, 0, 0, -0.3) }), box([0.04, 0.06, 0.05], [k * 0.25, 0.08, 0.15], STEEL, row(2, 0, 0, -0.3))]),
    box([0.57, 0.225, 0.37], [0, 0.265, 0], 't1', { r: 0.012, ...row(5, 0, 0.245) }),
    box([0.6, 0.04, 0.4], [0, 0.375, 0], 't1', { r: 0.01, ...row(5, 0, 0.245) }),
    box([0.14, 0.035, 0.376], [0, 0.32, 0], '#21405f', row(5, 0, 0.245)),
    box([0.574, 0.035, 0.1], [0, 0.32, 0], '#21405f', row(5, 0, 0.245)),
    box([0.53, 0.01, 0.33], [0, 1.372, 0], '#21405f'),
  ]),
  yard('conveyor', 'Roller conveyor', 'straight 3 m gravity track warehouse packing line parcels sorting belt', [3, 0.68, 1.051], { solid: true, tints: [{ name: 'Frame', tone: '#3d6ea8' }] }, [
    box([3, 0.11, 0.03], [0, 0.745, 0.325], 't1', row(2, 0, 0, -0.65)),
    box([0.05, 0.03, 0.62], [-1.3, 0.71, 0], 't1', row(3, 1.3)),
    rod(0.025, 0.62, [-1.44, 0.765, 0], STAINLESS, { turn: [90, 0, 0], ...row(16, 0.192) }),
    ...sides((k) => [box([0.05, 0.7, 0.05], [k * 1.3, 0.35, 0.285], 't1', row(2, 0, 0, -0.57)), box([0.05, 0.04, 0.52], [k * 1.3, 0.22, 0], 't1'), box([0.12, 0.014, 0.1], [k * 1.3, 0.007, 0.285], 't1', row(2, 0, 0, -0.57))]),
    ...parcel(0.44, 0.26, 0.34, [-0.7, 0.79, 0.02], 5),
    ...parcel(0.36, 0.2, 0.3, [0.5, 0.79, -0.03], -8, '#c8ab7c'),
  ]),
  yard('conveyor-bend', 'Roller conveyor, bend', 'curve corner 90 degrees gravity track warehouse packing line parcels sorting belt', [1.48, 1.48, 0.8], { solid: true, tints: [{ name: 'Frame', tone: '#3d6ea8' }] }, [
    // round its front corner on the left: in at the back of that side, out at the front
    flat(bow(-0.74, 0.74, 0.815, 0.03, 0, -90, 7), 0.11, [0, 0.745, 0], 't1'),
    flat(bow(-0.74, 0.74, 1.465, 0.03, 0, -90, 10), 0.11, [0, 0.745, 0], 't1'),
    ...Array.from({ length: 9 }, (_, i) => bar(0.021, round(0.83, -4 - i * 10.25, 0.765), round(1.45, -4 - i * 10.25, 0.765), STAINLESS, { top: 0.03 })),
    ...[-6, -45, -84].flatMap((q): Shape[] => [
      box([0.05, 0.7, 0.05], round(0.86, q, 0.35), 't1', { turn: [0, -q, 0] }),
      box([0.05, 0.7, 0.05], round(1.42, q, 0.35), 't1', { turn: [0, -q, 0] }),
      box([0.54, 0.04, 0.04], round(1.14, q, 0.22), 't1', { turn: [0, -q, 0] }),
      box([0.1, 0.014, 0.12], round(0.86, q, 0.007), 't1', { turn: [0, -q, 0] }),
      box([0.1, 0.014, 0.12], round(1.42, q, 0.007), 't1', { turn: [0, -q, 0] }),
    ]),
  ]),
  yard('packing-bench', 'Packing bench', 'packaging table despatch parcel warehouse post room paper roll shelf workstation', [1.8, 0.8, 1.75], { top: true, solid: true, tints: [{ name: 'Frame', tone: '#3d6ea8' }] }, [
    box([1.8, 0.04, 0.8], [0, 0.88, 0], BIRCH, { r: 0.004 }),
    box([0.05, 0.86, 0.05], [-0.85, 0.43, 0.35], 't1', four(1.7, -0.7)),
    box([1.7, 0.06, 0.04], [0, 0.83, 0.35], 't1', row(2, 0, 0, -0.7)),
    box([1.7, 0.03, 0.7], [0, 0.22, 0], '#8f969a'),
    box([0.05, 0.85, 0.05], [-0.85, 1.325, -0.37], 't1', row(2, 1.7)),
    box([1.76, 0.025, 0.32], [0, 1.4, -0.24], BIRCH),
    box([1.7, 0.05, 0.03], [0, 1.72, -0.37], 't1'),
    // paper on a roll, flat cartons, tape and one that is being packed
    rod(0.09, 0.72, [-0.42, 1.03, -0.24], '#c5a678', { turn: [0, 0, 90] }),
    rod(0.014, 0.9, [-0.42, 1.03, -0.24], STEEL, { turn: [0, 0, 90] }),
    box([0.03, 0.18, 0.05], [-0.85, 0.99, -0.24], STEEL, row(2, 0.86)),
    ...[-0.6, -0.42, -0.2].map((x, i) => box([0.13 + (i % 2) * 0.04, 0.2, 0.22], [x, 1.513, -0.24], i % 2 ? '#c8ab7c' : CARD)),
    box([0.4, 0.26, 0.05], [0.52, 1.545, -0.3], CARD, { turn: [-12, 0, 0], ...row(3, 0, 0, 0.055) }),
    box([0.42, 0.24, 0.32], [0.28, 1.02, 0.06], CARD, { turn: [0, 10, 0] }),
    box([0.38, 0.01, 0.28], [0.28, 1.143, 0.06], '#7d5f39', { turn: [0, 10, 0] }),
    facet([[0.07, 1.14, 0.25], [0.48, 1.14, 0.18], [0.5, 1.1, 0.31], [0.1, 1.1, 0.38]], 0.008, '#c8ab7c'),
    lathe([[0.03, 0], [0.055, 0], [0.055, 0.05], [0.03, 0.05], [0.03, 0]], '#c9a45c', { at: [0.72, 0.9, 0.2] }),
    box([1.3, 0.02, 0.5], [-0.1, 0.246, 0], CARD, { r: 0.004, ...row(5, 0.012, 0.022) }),
  ]),
  yard('bollard', 'Bollard', 'steel post yellow guard protection parking car park yard outside', [0.24, 0.24, 1], { solid: true, tints: [{ name: 'Post', tone: YELLOW }] }, [
    lathe([[0, 0], [0.084, 0], [0.084, 0.94], [0.06, 0.985], [0, 1]], 't1'),
    ...[0.62, 0.78].map((y) => rod(0.086, 0.07, [0, y, 0], IRON)),
    box([0.24, 0.012, 0.24], [0, 0.006, 0], 't1'),
    rod(0.014, 0.014, [-0.095, 0.017, 0.095], STEEL, four(0.19, -0.19)),
  ]),
  yard('guard-barrier', 'Safety barrier', 'guard rail pedestrian walkway handrail warehouse yellow factory', [1.502, 0.14, 1.1], { solid: true, tints: [{ name: 'Rails', tone: YELLOW }] }, [
    box([0.08, 1.1, 0.08], [-0.71, 0.55, 0], 't1', { r: 0.008, ...row(2, 1.42) }),
    box([0.137, 0.012, 0.14], [-0.6785, 0.006, 0], IRON, row(2, 1.357)),
    ...[0.42, 0.74, 1.04].map((y) => box([1.35, 0.07, 0.05], [0, y, 0], 't1', { r: 0.02 })),
    box([1.35, 0.12, 0.05], [0, 0.1, 0], IRON, { r: 0.01 }),
    box([0.082, 0.08, 0.082], [-0.71, 0.9, 0], IRON, { again: [{ n: 2, by: [1.42, 0, 0] }, { n: 2, by: [0, -0.36, 0] }] }),
  ]),
  yard('crash-barrier', 'Crash barrier', 'steel guard rail vehicle impact car park loading yard outside', [2, 0.221, 0.76], { solid: true, tints: [{ name: 'Rail', tone: STAINLESS }] }, moved([0, 0, 0.036], [
    side([[0.02, 0.44], [0.075, 0.49], [0.075, 0.53], [0.03, 0.57], [0.03, 0.63], [0.075, 0.67], [0.075, 0.71], [0.02, 0.76], [0.005, 0.755], [0.06, 0.7], [0.06, 0.68], [0.015, 0.64], [0.015, 0.56], [0.06, 0.52], [0.06, 0.5], [0.005, 0.445]], 2, [0, 0, 0], 't1'),
    box([0.1, 0.72, 0.1], [-0.7, 0.36, -0.046], 't1', row(2, 1.4)),
    box([0.2, 0.014, 0.2], [-0.7, 0.007, -0.046], 't1', row(2, 1.4)),
    rod(0.018, 0.02, [-0.7, 0.6, 0.036], STEEL, { turn: [90, 0, 0], ...row(2, 1.4) }),
  ])),
  yard('rack-guard', 'Rack guard', 'upright protector post leg racking yellow impact corner', [0.18, 0.132, 0.4], { tints: [{ name: 'Guard', tone: YELLOW }] }, moved([0, 0, -0.016], [
    flat([[-0.09, -0.05], [-0.09, 0.04], [-0.05, 0.08], [0.05, 0.08], [0.09, 0.04], [0.09, -0.05], [0.078, -0.05], [0.078, 0.035], [0.045, 0.068], [-0.045, 0.068], [-0.078, 0.035], [-0.078, -0.05]], 0.39, [0, 0.205, 0], 't1'),
    box([0.18, 0.01, 0.13], [0, 0.005, 0.015], 't1'),
    ...[0.09, 0.22, 0.35].map((y) => box([0.102, 0.05, 0.004], [0, y, 0.08], IRON)),
  ])),
  ...[6.058, 12.192].map((d) =>
    yard(`container-${d < 7 ? 20 : 40}ft`, `Shipping container, ${d < 7 ? 20 : 40} ft`, 'steel storage box yard freight site store cargo lock up outside', [2.438, d, 2.591], { solid: true, tints: [{ name: 'Paint', tone: '#35618a' }, { name: 'Folds and corners', tone: '#2b4d6d' }], above: containerTop(d) }, [
      box([2.34, 2.44, d - 0.1], [0, 1.31, 0], 't2'),
      box([2.3, 0.02, d - 0.14], [0, 2.532, 0], 't1'),
      // the folds in its sides are ribs that go right through from one to the other, and its back has its own
      box([0.2, 2.35, 0.09], [-0.875, 1.325, 0.06 - d / 2], 't1', { r: 0.03, ...row(6, 0.35) }),
      box([2.42, 2.35, 0.2], [0, 1.325, -(Math.floor((d - 0.5) / 0.33) * 0.33) / 2], 't1', { r: 0.038, ...row(Math.floor((d - 0.5) / 0.33) + 1, 0, 0, 0.33) }),
      box([0.158, 2.55, 0.158], [-1.138, 1.295, d / 2 - 0.081], 't1', four(2.276, 0.162 - d)),
      ...[0.1, 2.53].map((y) => box([0.1, y < 1 ? 0.16 : 0.11, d - 0.02], [-1.165, y, 0], 't1', row(2, 2.33))),
      box([2.4, 0.13, 0.12], [0, 2.52, d / 2 - 0.07], 't1', row(2, 0, 0, 0.14 - d)),
      box([2.4, 0.16, 0.12], [0, 0.1, d / 2 - 0.07], 't1', row(2, 0, 0, 0.14 - d)),
      box([0.18, 0.12, 0.18], [-1.129, 0.06, d / 2 - 0.09], 't2', { again: [{ n: 2, by: [2.258, 0, 0] }, { n: 2, by: [0, 2.471, 0] }, { n: 2, by: [0, 0, 0.18 - d] }] }),
      ...sides((k) => [
        box([1.03, 2.24, 0.04], [k * 0.525, 1.3, d / 2 - 0.03], 't1', { r: 0.008 }),
        ...[0.2, 0.78].map((x) => box([0.034, 2.36, 0.034], [k * x, 1.3, d / 2 + 0.005 - 0.022], STAINLESS)),
        box([0.3, 0.035, 0.03], [k * 0.36, 1.12, d / 2 - 0.015], STAINLESS),
      ]),
      box([1.99, 0.05, 0.012], [0, 0.62, d / 2 - 0.008], 't2', row(4, 0, 0.45)),
      box([0.012, 2.24, 0.046], [0, 1.3, d / 2 - 0.028], IRON),
    ]),
  ),
  yard('skip', 'Skip', '8 yard builders rubbish waste rubble building site clearance hire container outside', [3.7, 1.9, 1.374], { solid: true, tints: [{ name: 'Paint', tone: '#d2a22e' }] }, [
    ...sides((k) => [
      cut([[-1, 0], [1, 0], [1.85, 1.2], [-1.85, 1.2]], 0.03, [0, 0.03, k * 0.845], 't1'),
      facet([[k * 1, 0.045, 0.83], [k * 1, 0.045, -0.83], [k * 1.826, 1.2, -0.83], [k * 1.826, 1.2, 0.83]], 0.03, 't1'),
      box([3.7, 0.06, 0.07], [0, 1.22, k * 0.84], 't1'),
      box([0.07, 0.06, 1.62], [k * 1.815, 1.22, 0], 't1'),
      box([0.05, 1.06, 0.03], [-0.55, 0.62, k * 0.865], 't1', row(3, 0.55)),
      // what the chains go on
      rod(0.045, 0.1, [-0.95, 0.72, k * 0.9], IRON, { turn: [90, 0, 0], ...row(2, 1.9) }),
    ]),
    box([2, 0.03, 1.66], [0, 0.015, 0], 't1'),
    cut([[-1, 0.04], [1, 0.04], [1.53, 0.79], [0.95, 0.9], [0.3, 0.96], [-0.5, 0.95], [-1.1, 0.88], [-1.52, 0.77]], 1.67, [0, 0, 0], '#8a7a66'),
    ...([[-0.95, 0.94, 0.3, 0.5, 20, '#a39b8e'], [-0.4, 1, -0.3, 0.56, 55, '#8f6b4a'], [0.25, 0.98, 0.28, 0.52, 10, '#b0a798'], [0.85, 0.96, -0.2, 0.5, 70, '#9a5c44'], [-0.8, 1, -0.42, 0.4, 35, '#c9c3b6'], [0.7, 1, 0.42, 0.38, 48, '#8b8f92']] as const).map(([x, y, z, q, t, tone]) => box([q, 0.24, q * 0.7], [x, y, z], tone, { r: 0.04, turn: [12, t, 9] })),
    board([0.16, 0.03], [-1.2, 0.86, 0.1], [0.5, 1.36, -0.12], PINE),
    board([0.1, 0.05], [1.35, 0.78, 0.55], [0.1, 1.17, -0.42], '#a98a5e'),
  ]),
  yard('wheelie-skip', 'Wheelie skip, 1100 litres', 'four wheel bin commercial waste refuse container recycling euro outside', [1.41, 1.065, 1.41], { solid: true, tints: [{ name: 'Body', tone: '#4b6b4a' }, { name: 'Lid', tone: '#3f4246' }] }, moved([0, 0, -0.023], [
    facet([[-0.58, 0.24, 0.38], [0.58, 0.24, 0.38], [0.65, 1.12, 0.48], [-0.65, 1.12, 0.48]], 0.03, 't1'),
    facet([[0.58, 0.24, -0.38], [-0.58, 0.24, -0.38], [-0.65, 1.12, -0.48], [0.65, 1.12, -0.48]], 0.03, 't1'),
    ...sides((k) => [facet([[k * 0.58, 0.24, 0.37], [k * 0.58, 0.24, -0.37], [k * 0.65, 1.12, -0.47], [k * 0.65, 1.12, 0.47]], 0.03, 't1'), rod(0.1, 0.05, [k * 0.46, 0.1, 0.28], RUBBER, { turn: [0, 0, 90], ...row(2, 0, 0, -0.56) }), box([0.09, 0.1, 0.1], [k * 0.46, 0.2, 0.28], STEEL, row(2, 0, 0, -0.56)), rod(0.03, 0.05, [k * 0.68, 0.98, 0], STEEL, { turn: [0, 0, 90] })]),
    box([1.14, 0.04, 0.74], [0, 0.25, 0], 't1'),
    box([1.36, 0.06, 1.02], [0, 1.12, 0], 't1', { r: 0.02 }),
    side([[-0.5, 0], [0.52, 0], ...arc(0.01, 0, 0.51, 20, 160, 7, 0.27)], 1.33, [0, 1.14, 0], 't2'),
    box([0.03, 0.7, 0.02], [-0.3, 0.68, 0.44], 't1', { turn: [6.5, 0, 0], ...row(3, 0.3) }),
    box([0.4, 0.04, 0.05], [0, 1.18, 0.53], 't2', { r: 0.015 }),
  ])),
  yard('dock-leveller', 'Dock leveller', 'loading bay ramp plate lorry warehouse goods in despatch door', [2.202, 2.761, 0.14], { tints: [{ name: 'Plate', tone: '#6d757b' }] }, moved([0, 0, -0.121], [
    facet([[-1, 0.03, -1.25], [1, 0.03, -1.25], [1, 0.1, 1.1], [-1, 0.1, 1.1]], 0.02, 't1'),
    facet([[-0.94, 0.11, 1.12], [0.94, 0.11, 1.12], [0.86, 0.075, 1.5], [-0.86, 0.075, 1.5]], 0.018, '#868e94'),
    rod(0.018, 1.9, [0, 0.105, 1.11], STEEL, { turn: [0, 0, 90] }),
    // a tread on it, and stripes down its edges
    ...[-0.62, -0.31, 0, 0.31, 0.62].map((x) => facet([[x - 0.02, 0.046, -1.1], [x + 0.02, 0.046, -1.1], [x + 0.02, 0.107, 0.98], [x - 0.02, 0.107, 0.98]], 0.012, '#7d858b')),
    ...sides((k) => [
      box([0.1, 0.06, 2.4], [k * 1.05, 0.03, -0.06], YELLOW),
      box([0.102, 0.062, 0.16], [k * 1.05, 0.031, -1.06], IRON, row(7, 0, 0, 0.33)),
      box([0.22, 0.14, 0.12], [k * 0.99, 0.07, 1.24], RUBBER, { r: 0.015 }),
    ]),
    box([1.996, 0.05, 0.1], [0, 0.025, 1.16], '#4d5459'),
  ])),
])
