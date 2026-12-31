// Garden furniture, sheds and play things.

import type { LibThing } from '../library'
import type { P2, Shape, V3 } from '../look3'
import { arc, bow, flat, oval, side, square } from './outlines'
import { along, any, clouds, clump, spikes, threeSided, tossed } from './planting'
import { bar, board, facet, moved, rounded, wire } from './struts'
import { BLACK, CHARCOAL, DARK_GLASS, DEEP_LEAF, FERN, GLASS, IRON, LEAF, LINEN, OATMEAL, PINE, RED, RUBBER, SOIL, STAINLESS, STEEL, STONE, TEAK, TERRACOTTA, WHITE } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const garden = family('item', 'Garden', 'GDN')
const shed = family('item', 'Garden', 'SHD')

const WOOD = (tone = TEAK) => ({ name: 'Wood', tone })

/** The line between one board and the next. */
const SHADE = '#5e4632'
const FELT = '#4c5450'
/** Where the leaves are on the arch that roses climb over: [across, up]. */
const VINE: P2[] = [
  ...Array.from({ length: 13 }, (_, i): P2 => [-0.6 + (i % 4 < 2 ? 0.04 : -0.05), 0.19 + i * 0.125]),
  ...Array.from({ length: 11 }, (_, i): P2 => [Math.cos(((174 - i * 13) * Math.PI) / 180) * (i % 4 < 2 ? 0.57 : 0.65), 1.7 + Math.sin(((174 - i * 13) * Math.PI) / 180) * (i % 4 < 2 ? 0.57 : 0.65)]),
  ...Array.from({ length: 7 }, (_, i): P2 => [0.6 + (i % 4 < 2 ? 0.04 : -0.04), 0.19 + i * 0.125]),
]
/** What stands to both sides of the middle. */
const sides = (one: (k: number) => Shape[]): Shape[] => [-1, 1].flatMap(one)

/** A hut with a ridge from front to back: so wide and so deep, and so high at its eaves and at its ridge. It stands on three bearers, it has boards all round it, and a roof that comes out over them, further at the front where there is a porch. */
const hut = (w: number, d: number, eaves: number, ridge: number, tone: string, line: string, roof: string, out = 0.07, front = out, trim = tone): Shape[] => {
  const slope = (ridge - eaves) / (w / 2)
  const n = Math.round((eaves - 0.12) / 0.16)
  return [
    cut([[-w / 2, 0.05], [w / 2, 0.05], [w / 2, eaves], [0, ridge], [-w / 2, eaves]], d, [0, 0, 0], tone),
    box([w + 0.006, 0.01, d + 0.006], [0, 0.21, 0], line, row(n - 1, 0, 0.16)),
    box([0.07, 0.05, d - 0.06], [-w / 2 + 0.09, 0.025, 0], SHADE, row(3, (w - 0.18) / 2)),
    ...sides((k) => [
      board([d + out + front, 0.03], [k * (w / 2 + out), eaves - out * slope + 0.018, (front - out) / 2], [0, ridge + 0.018, (front - out) / 2], roof),
      ...[-d / 2 - out + 0.005, d / 2 + front - 0.005].map((z) => board([0.022, 0.1], [k * (w / 2 + out - 0.01), eaves - out * slope - 0.02, z], [k * 0.01, ridge - 0.015, z], trim)),
    ]),
  ]
}
/** A door of boards on two hinges, from its left edge at `x`, on a front at `z`. */
const boarded = (x: number, w: number, h: number, z: number, tone: string, hinge = -1): Shape[] => [
  box([w, h, 0.03], [x + w / 2, 0.08 + h / 2, z + 0.015], tone, { r: 0.004 }),
  box([0.008, h - 0.02, 0.004], [x + w / 4, 0.08 + h / 2, z + 0.031], SHADE, row(3, w / 4)),
  ...[0.16, 0.86].map((k) => box([w * 0.62, 0.035, 0.008], [x + w / 2 + hinge * w * 0.17, 0.08 + h * k, z + 0.036], IRON)),
  box([0.05, 0.05, 0.02], [x + w / 2 - hinge * (w / 2 - 0.05), 0.08 + h * 0.52, z + 0.04], IRON, { r: 0.004 }),
]
/** A window in a side of it: how far out that side is, and where the middle of the window is. */
const pane = (x: number, y: number, z: number, w: number, h: number, tone: string): Shape[] => [box([0.04, h, w], [x, y, z], tone, { r: 0.004 }), box([0.048, h - 0.09, w / 2 - 0.06], [x, y, z - w / 4 + 0.008], DARK_GLASS, row(2, 0, 0, w / 2 - 0.016))]

/** A wheeled bin for the dustmen, with its middle at `x`. */
const wheelie = (x: number, body: string, lid: string): Shape[] => [
  facet([[x - 0.23, 0.07, 0.22], [x + 0.23, 0.07, 0.22], [x + 0.275, 0.98, 0.31], [x - 0.275, 0.98, 0.31]], 0.02, body),
  facet([[x + 0.23, 0.07, -0.2], [x - 0.23, 0.07, -0.2], [x - 0.275, 0.98, -0.29], [x + 0.275, 0.98, -0.29]], 0.02, body),
  ...sides((k) => [facet([[x + k * 0.23, 0.07, -k * 0.22], [x + k * 0.23, 0.07, k * 0.22], [x + k * 0.275, 0.98, k * 0.31], [x + k * 0.275, 0.98, -k * 0.31]].map(([a, b, c]) => [a, b, c === -0.22 || c === -0.31 ? c + 0.02 : c] as V3), 0.02, body)]),
  box([0.58, 0.05, 0.63], [x, 0.975, 0.01], body, { r: 0.012 }),
  side([[-0.33, 0], [0.345, 0], [0.35, 0.03], [0.22, 0.075], [-0.24, 0.095], [-0.33, 0.06]], 0.585, [x, 1, 0], lid),
  box([0.48, 0.026, 0.026], [x, 1.02, -0.37], lid, { r: 0.009 }),
  box([0.03, 0.04, 0.08], [x - 0.19, 1.02, -0.34], lid, row(2, 0.38)),
  rod(0.1, 0.05, [x - 0.255, 0.1, -0.24], RUBBER, { turn: [0, 0, 90], ...row(2, 0.51) }),
  box([0.4, 0.03, 0.01], [x, 0.86, 0.314], body, { turn: [-5, 0, 0] }),
]

export const GARDEN: LibThing[] = rounded([
  garden('garden-table-chairs', 'Garden table with four chairs', 'patio table set dining round metal terrace outdoor furniture outside', [2.282, 2.282, 0.879], { top: true, tints: [{ name: 'Frame', tone: '#4a4f54' }, { name: 'Seats', tone: OATMEAL }] }, moved([0, 0.001, 0], [
    lathe([[0, 0.7], [0.55, 0.7], [0.56, 0.715], [0.55, 0.73], [0, 0.73]], 't1'),
    rod(0.03, 0.68, [0, 0.36, 0], 't1'),
    board([0.05, 0.03], [0, 0.03, 0.02], [0, 0.013, 0.36], 't1', ring(4)),
    // each chair looks in at the table
    box([0.46, 0.05, 0.44], [0, 0.44, 0.86], 't2', { r: 0.02, ...ring(4) }),
    box([0.44, 0.4, 0.035], [0, 0.68, 1.095], 't2', { r: 0.015, turn: [9, 0, 0], ...ring(4) }),
    ...[-1, 1].flatMap((k): Shape[] => [
      board([0.022, 0.022], [k * 0.235, 0, 0.67], [k * 0.235, 0.63, 0.69], 't1', { r: 0.007, ...ring(4) }),
      board([0.022, 0.022], [k * 0.21, 0, 1.12], [k * 0.21, 0.42, 1.06], 't1', { r: 0.007, ...ring(4) }),
      box([0.035, 0.025, 0.44], [k * 0.235, 0.64, 0.87], 't1', { r: 0.008, ...ring(4) }),
    ]),
  ])),
  garden('garden-table-long', 'Garden table with six chairs', 'patio set dining oblong wooden terrace outdoor furniture outside', [1.8, 1.921, 0.902], { top: true, tints: [WOOD('#a1754a'), { name: 'Seats', tone: OATMEAL }], above: [square(1.8, 0.9), ...[-0.6, 0, 0.6].flatMap((x) => [-1, 1].flatMap((k) => [square(0.45, 0.45, x, k * 0.7), square(0.45, 0.05, x, k * 0.93)]))] }, moved([0, 0.001, 0], [
    box([1.8, 0.03, 0.146], [0, 0.735, 0.375], 't1', { r: 0.004, ...row(6, 0, 0, -0.15) }),
    box([1.6, 0.07, 0.03], [0, 0.685, 0.38], 't1', row(2, 0, 0, -0.76)),
    box([0.03, 0.07, 0.73], [-0.8, 0.685, 0], 't1', row(2, 1.6)),
    box([0.075, 0.72, 0.075], [-0.8, 0.36, 0.38], 't1', { r: 0.006, ...four(1.6, -0.76) }),
    ...sides((f) => [
      box([0.44, 0.05, 0.42], [-0.6, 0.45, f * 0.68], 't2', { r: 0.02, ...row(3, 0.6) }),
      box([0.45, 0.04, 0.43], [-0.6, 0.41, f * 0.68], 't1', row(3, 0.6)),
      box([0.4, 0.1, 0.022], [-0.6, 0.66, f * 0.923], 't1', { r: 0.004, turn: [f * 7, 0, 0], again: [{ n: 3, by: [0.6, 0, 0] }, { n: 2, by: [0, 0.17, f * 0.021] }] }),
      box([0.04, 0.41, 0.04], [-0.8, 0.205, f * 0.49], 't1', { again: [{ n: 3, by: [0.6, 0, 0] }, { n: 2, by: [0.4, 0, 0] }] }),
      board([0.04, 0.035], [-0.8, 0, f * 0.875], [-0.8, 0.9, f * 0.94], 't1', { again: [{ n: 3, by: [0.6, 0, 0] }, { n: 2, by: [0.4, 0, 0] }] }),
    ]),
  ])),
  garden('bistro-set', 'Bistro set, table and two chairs', 'cafe patio balcony folding small metal garden outdoor furniture outside', [1.68, 0.6, 0.881], { top: true, tints: [{ name: 'Metal', tone: '#5f7f76' }] }, moved([0, 0.006, 0], [
    lathe([[0, 0.69], [0.29, 0.69], [0.3, 0.7], [0.29, 0.715], [0, 0.715]], 't1'),
    ...sides((k) => [bar(0.011, [-0.2, 0.7, k * 0.2], [0.22, 0, k * 0.22], 't1'), bar(0.011, [0.2, 0.7, k * 0.17], [-0.22, 0, k * 0.19], 't1')]),
    ...sides((k) => [
      box([0.07, 0.014, 0.4], [k * 0.44, 0.455, 0], 't1', { r: 0.004, ...row(5, k * 0.083) }),
      box([0.4, 0.016, 0.016], [k * 0.606, 0.441, -0.188], 't1', row(2, 0, 0, 0.376)),
      ...[-0.19, 0.19].flatMap((z) => [bar(0.011, [k * 0.4, 0, z], [k * 0.83, 0.87, z], 't1'), bar(0.011, [k * 0.78, 0, z * 0.9], [k * 0.42, 0.445, z * 0.9], 't1')]),
      box([0.014, 0.075, 0.4], [k * 0.762, 0.715, 0], 't1', { r: 0.004, turn: [0, 0, k * -26], ...row(2, k * 0.057, 0.115) }),
    ]),
  ])),
  garden('garden-sofa-set', 'Garden corner sofa with a table', 'rattan wicker set lounge patio weave cushions outdoor furniture outside', [2.3, 2.3, 0.83], { tints: [{ name: 'Weave', tone: '#6f665c' }, { name: 'Cushions', tone: '#cfcabf' }, { name: 'More cushions', tone: '#7f9099' }] }, moved([0, -0.01, 0], [
    box([2.3, 0.3, 0.75], [0, 0.18, -0.775], 't1', { r: 0.034 }),
    box([0.75, 0.3, 1.55], [-0.775, 0.18, 0.375], 't1', { r: 0.034 }),
    box([2.3, 0.4, 0.12], [0, 0.46, -1.09], 't1', { r: 0.03 }),
    box([0.12, 0.4, 2.24], [-1.09, 0.46, 0.03], 't1', { r: 0.03 }),
    box([0.12, 0.28, 0.63], [1.09, 0.44, -0.715], 't1', { r: 0.03 }),
    box([0.63, 0.28, 0.12], [-0.715, 0.44, 1.09], 't1', { r: 0.03 }),
    box([0.63, 0.13, 0.63], [-0.71, 0.39, -0.71], 't2', { r: 0.04 }),
    box([0.7, 0.13, 0.63], [-0.035, 0.39, -0.71], 't2', { r: 0.04, ...row(2, 0.71) }),
    box([0.63, 0.13, 0.7], [-0.71, 0.39, -0.035], 't2', { r: 0.04, ...row(2, 0, 0, 0.71) }),
    box([0.66, 0.34, 0.13], [-0.055, 0.62, -0.965], 't2', { r: 0.045, turn: [-10, 0, 0], ...row(2, 0.7) }),
    box([0.13, 0.34, 0.66], [-0.965, 0.62, -0.055], 't2', { r: 0.045, turn: [0, 0, 10], ...row(2, 0, 0, 0.7) }),
    box([0.13, 0.34, 0.5], [-0.965, 0.62, -0.66], 't2', { r: 0.045, turn: [0, 0, 10] }),
    box([0.4, 0.4, 0.13], [0.78, 0.63, -0.83], 't3', { r: 0.05, turn: [-18, -8, 6] }),
    box([0.13, 0.4, 0.4], [-0.83, 0.63, 0.8], 't3', { r: 0.05, turn: [6, 0, 18] }),
    box([0.06, 0.03, 0.06], [-1.08, 0.025, -1.08], BLACK, four(2.16, 0.62)),
    box([0.06, 0.03, 0.06], [-1.08, 0.025, 1.08], BLACK, row(2, 0.61)),
    box([0.8, 0.3, 0.8], [0.35, 0.16, 0.35], 't1', { r: 0.02 }),
    box([0.82, 0.02, 0.82], [0.35, 0.322, 0.35], '#a9bcc2', { r: 0.006 }),
  ])),
  garden('garden-bench', 'Garden bench', 'wooden seat park patio slatted outdoor furniture outside', [1.49, 0.584, 0.904], { tints: [WOOD()] }, moved([0, 0.002, 0.012], [
    box([0.06, 0.62, 0.06], [-0.71, 0.31, 0.25], 't1', { r: 0.006, ...row(2, 1.42) }),
    board([0.06, 0.05], [-0.71, 0, -0.2], [-0.71, 0.9, -0.28], 't1', { r: 0.006, ...row(2, 1.42) }),
    box([0.07, 0.03, 0.56], [-0.71, 0.63, 0], 't1', { r: 0.01, ...row(2, 1.42) }),
    box([1.4, 0.022, 0.085], [0, 0.43, 0.225], 't1', { r: 0.004, ...row(5, 0, -0.006, -0.1) }),
    box([1.38, 0.06, 0.03], [0, 0.385, 0.236], 't1'),
    box([0.05, 0.05, 0.44], [-0.68, 0.385, 0.02], 't1', row(3, 0.68)),
    ...[0.52, 0.86].map((y) => box([1.38, 0.07, 0.025], [0, y, -0.246 - (y - 0.52) * 0.09], 't1', { r: 0.004, turn: [-5, 0, 0] })),
    board([0.05, 0.016], [-0.6, 0.53, -0.247], [-0.6, 0.85, -0.276], 't1', row(11, 0.12)),
  ])),
  garden('sun-lounger', 'Sun lounger', 'bed deck pool patio reclining outdoor furniture outside', [0.67, 1.9, 0.792], { tints: [{ name: 'Cushion', tone: '#8fa5ad' }, WOOD()] }, [
    box([0.05, 0.07, 1.9], [-0.31, 0.29, 0], 't2', { r: 0.006, ...row(2, 0.62) }),
    box([0.58, 0.06, 0.04], [0, 0.29, 0.93], 't2', row(2, 0, 0, -1.86)),
    box([0.05, 0.26, 0.05], [-0.31, 0.13, 0.75], 't2', { r: 0.006, ...four(0.62, -1.5) }),
    box([0.58, 0.02, 0.09], [0, 0.31, 0.83], 't2', row(6, 0, 0, -0.2)),
    box([0.6, 0.07, 1.2], [0, 0.356, 0.34], 't1', { r: 0.03 }),
    board([0.6, 0.07], [0, 0.36, -0.28], [0, 0.78, -0.9], 't1', { r: 0.03 }),
    board([0.56, 0.02], [0, 0.317, -0.298], [0, 0.722, -0.918], 't2'),
    bar(0.012, [-0.2, 0.64, -0.8], [-0.2, 0.31, -0.92], STAINLESS, row(2, 0.4)),
  ]),
  garden('deck-chair', 'Deck chair', 'canvas folding beach seaside striped lawn outdoor furniture outside', [0.585, 1.026, 0.915], { tints: [{ name: 'Canvas', tone: '#55748c' }, { name: 'Stripes', tone: LINEN }, WOOD(PINE)] }, [
    ...[-1, 1].flatMap((k): Shape[] => [board([0.025, 0.05], [k * 0.28, 0.02, 0.5], [k * 0.28, 0.9, -0.5], 't3', { r: 0.005 }), board([0.025, 0.05], [k * 0.25, 0.02, -0.42], [k * 0.25, 0.42, 0.42], 't3', { r: 0.005 })]),
    bar(0.014, [-0.29, 0.87, -0.47], [0.29, 0.87, -0.47], 't3'),
    bar(0.014, [-0.27, 0.4, 0.38], [0.27, 0.4, 0.38], 't3'),
    bar(0.012, [-0.26, 0.06, -0.38], [0.26, 0.06, -0.38], 't3'),
    // the canvas hangs in a curve between the two
    ...[0, 1].flatMap((s) => ([[[0.4, 0.38], [0.24, 0.16]], [[0.24, 0.16], [0.28, -0.1]], [[0.28, -0.1], [0.52, -0.31]], [[0.52, -0.31], [0.88, -0.46]]] as [P2, P2][]).map(([a, b]) => board(s ? [0.09, 0.012] : [0.44, 0.008], [0, a[0], a[1]], [0, b[0] + s * 0.004, b[1] - s * 0.0017], s ? 't2' : 't1'))),
  ]),
  garden('parasol', 'Parasol', 'umbrella sunshade table patio shade pub outside', [2.568, 2.568, 2.5], { tints: [{ name: 'Canopy', tone: '#7d8f86' }, { name: 'Pole', tone: TEAK }] }, [
    lathe([[0, 0], [0.24, 0], [0.25, 0.05], [0.1, 0.09], [0.04, 0.12], [0.04, 0.3], [0, 0.3]], CHARCOAL),
    rod(0.022, 2.25, [0, 1.3, 0], 't2'),
    facet([[-0.02, 2.44, 0], [0.02, 2.44, 0], [0.523, 2.02, 1.25], [-0.523, 2.02, 1.25]], 0.008, 't1', ring(8)),
    facet([[0.52, 2.02, 1.25], [-0.52, 2.02, 1.25], [-0.53, 1.88, 1.28], [0.53, 1.88, 1.28]], 0.008, 't1', ring(8)),
    lathe([[0, 2.42], [0.12, 2.38], [0.05, 2.45], [0.02, 2.5], [0, 2.5]], 't1'),
    bar(0.009, [0, 1.75, 0.03], [0, 2.17, 0.8], 't2', ring(8)),
    rod(0.04, 0.06, [0, 1.75, 0], STAINLESS),
  ]),
  garden('swing-seat', 'Swing seat with a canopy', 'hammock bench rocking patio garden outdoor furniture shade outside', [2, 1.255, 1.758], { tints: [{ name: 'Cushions', tone: '#8d9c86' }, { name: 'Frame', tone: '#3f4449' }], above: [square(2, 1.25), square(1.66, 0.6, 0, 0.02), square(1.66, 0.13, 0, -0.34), square(0.01, 0.6, 0, 0.02)] }, moved([0, -0.002, -0.005], [
    ...[-1, 1].flatMap((k): Shape[] => [
      bar(0.022, [k * 0.92, 0.02, 0.58], [k * 0.92, 1.56, 0.032], 't2'),
      bar(0.022, [k * 0.92, 0.02, -0.58], [k * 0.92, 1.56, -0.032], 't2'),
      bar(0.018, [k * 0.92, 0.02, -0.62], [k * 0.92, 0.02, 0.62], 't2'),
      bar(0.008, [k * 0.82, 1.55, 0], [k * 0.82, 0.62, 0.24], STAINLESS),
      bar(0.008, [k * 0.82, 1.55, 0], [k * 0.82, 0.92, -0.395], STAINLESS),
      box([0.04, 0.05, 0.62], [k * 0.82, 0.62, -0.03], 't2', { r: 0.01 }),
      board([0.03, 0.03], [k * 0.82, 0.38, -0.285], [k * 0.82, 0.92, -0.4], 't2'),
      box([0.03, 0.24, 0.04], [k * 0.82, 0.5, 0.2], 't2'),
    ]),
    bar(0.022, [-0.94, 1.56, 0], [0.94, 1.56, 0], 't2'),
    box([1.66, 0.04, 0.6], [0, 0.38, 0], 't2', { r: 0.01 }),
    box([1.68, 0.03, 0.03], [0, 0.92, -0.4], 't2'),
    box([0.8, 0.12, 0.58], [-0.405, 0.46, 0.02], 't1', { r: 0.045, ...row(2, 0.81) }),
    box([0.8, 0.5, 0.12], [-0.405, 0.72, -0.28], 't1', { r: 0.045, turn: [-12, 0, 0], ...row(2, 0.81) }),
    facet([[-1, 1.64, 0.62], [1, 1.64, 0.62], [1, 1.75, -0.05], [-1, 1.75, -0.05]], 0.02, 't1'),
    facet([[-1, 1.75, -0.05], [1, 1.75, -0.05], [1, 1.58, -0.62], [-1, 1.58, -0.62]], 0.02, 't1'),
    box([2, 0.14, 0.015], [0, 1.575, 0.625], 't1'),
    ...[-1, 1].map((k) => bar(0.012, [k * 0.9, 1.56, 0], [k * 0.9, 1.68, 0.3], 't2')),
  ])),
  garden('picnic-table', 'Picnic table', 'pub bench wooden garden park a-frame outdoor eating outside', [1.8, 1.5, 0.759], { top: true, tints: [WOOD('#a17a50')] }, moved([0, 0.019, 0], [
    box([1.8, 0.036, 0.135], [0, 0.722, -0.29], 't1', { r: 0.005, ...row(5, 0, 0, 0.145) }),
    box([1.8, 0.036, 0.13], [0, 0.44, 0.545], 't1', { r: 0.005, ...row(2, 0, 0, 0.14) }),
    box([1.8, 0.036, 0.13], [0, 0.44, -0.545], 't1', { r: 0.005, ...row(2, 0, 0, -0.14) }),
    ...[-0.62, 0.62].flatMap((x): Shape[] => [
      board([0.04, 0.09], [x, 0.004, 0.62], [x, 0.7, 0.2], 't1'),
      board([0.04, 0.09], [x, 0.004, -0.62], [x, 0.7, -0.2], 't1'),
      box([0.036, 0.09, 1.46], [x + 0.038, 0.376, 0], 't1'),
      box([0.036, 0.07, 0.7], [x + 0.038, 0.668, 0], 't1'),
    ]),
    board([0.07, 0.036], [0, 0.69, 0], [-0.585, 0.388, 0], 't1'),
    board([0.07, 0.036], [0.05, 0.69, 0], [0.62, 0.38, 0], 't1'),
  ])),
  garden('barbecue-kettle', 'Barbecue, round, charcoal', 'bbq grill kettle cooking coal wheels patio outside', [0.608, 0.608, 1.022], { tints: [{ name: 'Lid and bowl', tone: '#2b2d30' }] }, moved([0, 0.002, 0], [
    lathe([[0, 0.58], [0.12, 0.59], [0.24, 0.66], [0.285, 0.75], [0.29, 0.79], [0.3, 0.8], [0.285, 0.82], [0.22, 0.92], [0.1, 0.975], [0, 0.985]], 't1'),
    lathe([[0.292, 0.782], [0.304, 0.79], [0.304, 0.802], [0.292, 0.81]], STAINLESS),
    box([0.13, 0.03, 0.03], [0, 1.005, 0], TEAK, { r: 0.01 }),
    box([0.02, 0.03, 0.02], [-0.04, 0.985, 0], STAINLESS, row(2, 0.08)),
    ...[60, 180, 300].map((a) => bar(0.011, [Math.sin((a * Math.PI) / 180) * 0.14, 0.62, Math.cos((a * Math.PI) / 180) * 0.14], [Math.sin((a * Math.PI) / 180) * 0.27, a === 180 ? 0 : 0.08, Math.cos((a * Math.PI) / 180) * 0.27], STAINLESS)),
    rod(0.225, 0.012, [0, 0.27, 0], STAINLESS),
    rod(0.08, 0.03, [-0.255, 0.08, 0.135], RUBBER, { turn: [0, 0, 90], ...row(2, 0.51) }),
    rod(0.05, 0.04, [0.09, 0.93, 0.13], STAINLESS, { turn: [52, 34, 0] }),
  ])),
  garden('barbecue-gas', 'Barbecue, gas', 'bbq grill cooking burners hood lid patio outside', [1.3, 0.567, 1.15], { tints: [{ name: 'Hood', tone: '#33363a' }] }, moved([0, 0, -0.013], [
    box([0.66, 0.6, 0.5], [0, 0.4, 0], CHARCOAL, { r: 0.008 }),
    box([0.316, 0.54, 0.016], [-0.162, 0.4, 0.253], '#4a4e53', { r: 0.004, ...row(2, 0.324) }),
    box([0.016, 0.2, 0.03], [-0.03, 0.48, 0.27], STAINLESS, { r: 0.005, ...row(2, 0.06) }),
    box([0.7, 0.134, 0.54], [0, 0.762, 0], STAINLESS, { r: 0.008 }),
    rod(0.024, 0.03, [-0.24, 0.76, 0.282], BLACK, { turn: [90, 0, 0], ...row(4, 0.16) }),
    side([[-0.26, 0], [0.26, 0], [0.24, 0.14], [0.14, 0.27], [-0.02, 0.32], [-0.2, 0.3], [-0.26, 0.2]], 0.7, [0, 0.83, 0], 't1'),
    bar(0.012, [-0.26, 0.97, 0.245], [0.26, 0.97, 0.245], STAINLESS),
    box([0.03, 0.03, 0.06], [-0.24, 0.965, 0.22], STAINLESS, row(2, 0.48)),
    box([0.3, 0.03, 0.46], [-0.5, 0.81, 0], STAINLESS, { r: 0.006, ...row(2, 1) }),
    rod(0.075, 0.04, [-0.27, 0.075, 0.17], RUBBER, { turn: [0, 0, 90], ...four(0.54, -0.34) }),
  ])),
  garden('fire-pit', 'Fire pit', 'burner logs bowl flames patio evening warm outside', [0.8, 0.8, 0.523], { tints: [{ name: 'Bowl', tone: '#4b3f38' }] }, moved([0, 0.003, 0], [
    lathe([[0, 0.12], [0.16, 0.14], [0.3, 0.24], [0.38, 0.36], [0.4, 0.36], [0.4, 0.38], [0.36, 0.38], [0.28, 0.27], [0, 0.22]], 't1'),
    bar(0.014, [0, 0.24, 0.3], [0, 0, 0.36], IRON, ring(4)),
    lathe([[0, 0.29], [0.24, 0.27], [0.1, 0.31], [0, 0.31]], '#e8752a', { glow: 0.7 }),
    bar(0.045, [-0.24, 0.3, 0.06], [0.22, 0.36, -0.04], '#5d4836'),
    bar(0.04, [-0.04, 0.31, 0.24], [0.06, 0.38, -0.2], '#6b523c'),
    bar(0.04, [0.2, 0.3, 0.16], [-0.16, 0.43, -0.12], '#54402f'),
    lathe([[0, 0.34], [0.07, 0.36], [0.05, 0.43], [0, 0.52]], '#f3a13c', { glow: 0.8, at: [0.03, 0, 0.05] }),
    lathe([[0, 0.34], [0.05, 0.36], [0.035, 0.41], [0, 0.47]], '#f08a30', { glow: 0.8, at: [-0.09, 0, -0.04] }),
  ])),
  garden('pergola', 'Pergola', 'wooden posts beams rafters patio shade climbing plants terrace outside', [3.4, 3.2, 2.37], { tints: [WOOD('#9a744d')] }, [
    box([0.12, 2.12, 0.12], [-1.3, 1.06, 1.2], 't1', { r: 0.008, ...four(2.6, -2.4) }),
    ...[-1.2, 1.2].map((z) => cut([[-1.7, 0.18], [-1.7, 0.1], [-1.56, 0], [1.56, 0], [1.7, 0.1], [1.7, 0.18]], 0.05, [0, 2.08, z + Math.sign(z) * 0.085], 't1')),
    side([[-1.6, 0.14], [-1.6, 0.08], [-1.48, 0], [1.48, 0], [1.6, 0.08], [1.6, 0.14]], 0.045, [-1.5, 2.23, 0], 't1', row(8, 3 / 7)),
    ...sides((k) => [-1.232, 1.232].map((z) => board([0.06, 0.06], [k * 1.24, 1.7, z], [k * 0.867, 2.117, z], 't1'))),
  ]),
  garden('garden-arch', 'Garden arch with roses', 'rose climbing path metal trellis wedding entrance outside', [1.68, 0.634, 2.483], { tints: [{ name: 'Frame', tone: '#3e4a45' }, { name: 'Roses', tone: '#cf7f8d' }, { name: 'Leaves', tone: LEAF }, { name: 'Leaves in the light', tone: '#7b9a5c' }], above: [square(1.22, 0.46), ...clouds(along(7, 1.5, 0.12), 0.17), square(0.03, 0.03, -0.6, 0.22), square(0.03, 0.03, 0.6, 0.22), square(0.03, 0.03, -0.6, -0.22), square(0.03, 0.03, 0.6, -0.22)] }, moved([0.008, 0, 0.001], [
    ...[-0.22, 0.22].flatMap((z): Shape[] => [box([0.025, 1.7, 0.025], [-0.6, 0.85, z], 't1', row(2, 1.2)), cut(bow(0, 0, 0.6, 0.025, 0, 180, 8), 0.025, [0, 1.7, z], 't1')]),
    wire(0.018, [-0.6, 0.25, 0.22], [-0.6, 0.25, -0.22], 't1', { again: [{ n: 5, by: [0, 0.34, 0] }, { n: 2, by: [1.2, 0, 0] }] }),
    ...[25.7, 77.1, 102.9, 154.3].map((a) => wire(0.018, [Math.cos((a * Math.PI) / 180) * 0.6, 1.7 + Math.sin((a * Math.PI) / 180) * 0.6, 0.22], [Math.cos((a * Math.PI) / 180) * 0.6, 1.7 + Math.sin((a * Math.PI) / 180) * 0.6, -0.22], 't1')),
    // leaves over both hoops: all the way up one side and over the top, and a little way up the other
    ...VINE.map(([x, y], i) => clump(i % 11 < 8 ? 0.25 : 0.2, [x, y, i % 2 ? 0.12 : -0.12], i % 3 ? 't3' : 't4', tossed(i), 0.85)),
    ...([[-0.66, 0.59, 0.19], [-0.56, 0.86, 0.21], [-0.66, 1.13, 0.2], [-0.54, 1.53, 0.21], [-0.62, 1.96, 0.18], [-0.36, 2.2, 0.2], [0, 2.19, 0.18], [0.14, 2.28, 0.19], [0.42, 2.08, 0.2], [0.65, 0.54, 0.19], [0.54, 0.76, 0.2]] as const).map(([x, y, z], i) => box([0.11, 0.11, 0.09], [x * 1.04, y, i % 3 ? z + 0.03 : -z - 0.03], 't2', { r: 0.036, turn: [0, 0, i * 31] })),
  ])),
  garden('gazebo', 'Gazebo, canvas', 'marquee tent party market stall pop up shelter shade event outside', [3.012, 3.012, 2.655], { tints: [{ name: 'Canopy', tone: '#e3e1da' }, { name: 'Frame', tone: STAINLESS }] }, [
    box([0.04, 2.018, 0.04], [-1.44, 1.009, 1.44], 't2', { r: 0.005, ...four(2.88, -2.88) }),
    box([0.12, 0.01, 0.12], [-1.44, 0.005, 1.44], 't2', four(2.88, -2.88)),
    facet([[-1.5, 2, 1.5], [1.5, 2, 1.5], [0.01, 2.65, 0], [-0.01, 2.65, 0]], 0.012, 't1', ring(4)),
    box([3, 0.22, 0.012], [0, 1.9, 1.5], 't1', ring(4)),
    ...sides((k) => [bar(0.012, [k * 1.42, 1.62, 1.43], [0, 1.98, 1.43], 't2', ring(4))]),
  ]),
  ...([
    ['shed-6x4', 'Shed, 6 x 4 ft', 1.22, 1.83, 1.52, 1.93, 1, [1.398, 1.982, 1.96]],
    ['shed-8x6', 'Shed, 8 x 6 ft', 1.83, 2.44, 1.62, 2.14, 1, [2.001, 2.592, 2.171]],
    ['shed-10x8', 'Shed, 10 x 8 ft', 2.44, 3.05, 1.72, 2.34, 2, [2.607, 3.202, 2.371]],
  ] as [string, string, number, number, number, number, number, V3][]).map(([id, name, w, d, eaves, ridge, doors, size]) =>
    shed(id, name, 'garden wooden apex tools store hut outbuilding workshop outside', size, { solid: true, tints: [{ name: 'Boards', tone: '#a07c55' }, { name: 'Roof', tone: FELT }] }, [
      ...hut(w, d, eaves, ridge, 't1', SHADE, 't2'),
      ...(doors === 1 ? boarded(w > 1.5 ? -0.62 : -0.4, w > 1.5 ? 0.8 : 0.76, eaves - 0.14, d / 2, 't1') : [...boarded(-0.705, 0.7, 1.62, d / 2, 't1'), ...boarded(0.005, 0.7, 1.62, d / 2, 't1', 1)]),
      ...(w > 1.5 ? pane(w / 2, 1.18, 0.3 - d / 10, d > 3 ? 1.1 : 0.9, 0.6, 't1') : pane(w / 2, 1.12, 0, 0.6, 0.5, 't1')),
    ]),
  ),
  shed('greenhouse', 'Greenhouse', 'glasshouse tomatoes plants growing aluminium glass allotment outside', [2, 2.625, 2.1], { solid: true, tints: [{ name: 'Frame', tone: '#cfd4d3' }] }, moved([0, 0, -0.013], [
    box([2, 0.06, 2.6], [0, 0.03, 0], 't1'),
    box([1.24, 0.02, 2.46], [-0.31, 0.058, 0], '#aaa497'),
    box([0.62, 0.12, 2.46], [0.62, 0.108, 0], SOIL),
    // the glass is seen through, and so there is something in it to see
    box([0.006, 1.33, 2.55], [-0.955, 0.725, 0], GLASS, row(2, 1.91)),
    cut([[-0.95, 0.06], [0.95, 0.06], [0.95, 1.395], [0, 2.062], [-0.95, 1.395]], 0.006, [0, 0, 1.275], GLASS, row(2, 0, 0, -2.55)),
    ...sides((k) => [
      facet([[k * 0.955, 1.402, -1.275 * k], [k * 0.955, 1.402, 1.275 * k], [0, 2.066, 1.275 * k], [0, 2.066, -1.275 * k]], 0.006, GLASS),
      box([0.045, 0.045, 2.59], [k * 0.955, 1.4, 0], 't1'),
    ]),
    cut([[-0.97, 0.05], [-0.94, 0.05], [-0.94, 1.394], [0, 2.048], [0.94, 1.394], [0.94, 0.05], [0.97, 0.05], [0.97, 1.41], [0, 2.085], [-0.97, 1.41]], 0.03, [0, 0, 1.275], 't1', row(5, 0, 0, -0.6375)),
    box([0.06, 0.05, 2.6], [0, 2.075, 0], 't1'),
    box([0.03, 1.785, 0.034], [-0.33, 0.9375, 1.275], 't1', { again: [{ n: 2, by: [0.66, 0, 0] }, { n: 2, by: [0, 0, -2.55] }] }),
    box([1.9, 0.03, 0.026], [0, 0.72, 1.275], 't1', row(2, 0, 0, -2.55)),
    box([0.66, 0.04, 0.038], [0, 1.74, 1.277], 't1'),
    box([0.03, 0.12, 0.03], [0.325, 1.05, 1.31], IRON),
    // pots on a bench along one side, and tomatoes in a bed along the other
    box([0.46, 0.03, 2.2], [-0.67, 0.735, 0], '#b99b72'),
    box([0.4, 0.68, 0.035], [-0.67, 0.39, -0.8], '#b99b72', row(2, 0, 0, 1.6)),
    rod(0.06, 0.12, [-0.68, 0.809, -0.87], TERRACOTTA, { top: 0.085, ...row(4, 0, 0, 0.58) }),
    ...[[-0.87, 0.26, 0.32], [-0.29, 0.22, 0.2], [0.29, 0.28, 0.4], [0.87, 0.23, 0.24]].map(([z, w, h], i) => clump(w * 0.85, [-0.68, 0.84 + h * 0.36, z], i % 2 ? FERN : LEAF, tossed(i), h / w * 0.7)),
    ...[-0.82, 0, 0.82].flatMap((z, i): Shape[] => [
      ...([[0.6, 0.36, 0.1, 0.3, DEEP_LEAF], [0.66, 0.42, -0.12, 0.3, DEEP_LEAF], [0.6, 0.64, -0.08, 0.3, LEAF], [0.66, 0.74, 0.1, 0.29, LEAF], [0.6, 0.96, 0.03, 0.29, LEAF], [0.64, 1.2, -0.03, 0.24, '#7b9a5c']] as [number, number, number, number, string][]).map(([x, y, by, q, tone], k) => clump(q, [x, y, z + by], tone, tossed(i * 6 + k), 1)),
    ]),
    ...[[0.46, 0.49, -0.74], [0.47, 0.86, -0.83], [0.78, 0.64, -0.72]].map((at) => box([0.09, 0.085, 0.09], at as V3, '#c4402e', { r: 0.034, ...row(3, 0, 0, 0.82) })),
  ])),
  shed('summer-house', 'Summer house', 'garden room office studio wooden chalet log cabin doors windows outside', [3.02, 2.892, 2.582], { solid: true, tints: [{ name: 'Walls', tone: '#93a39c' }, { name: 'Trim', tone: WHITE }, { name: 'Roof', tone: '#59605f' }] }, moved([0, 0, -0.29], [
    ...hut(2.8, 2.1, 1.95, 2.55, 't1', '#7f8e88', 't3', 0.1, 0.68, 't2'),
    // a porch in front of it
    box([2.8, 0.09, 0.62], [0, 0.045, 1.36], '#a48460'),
    ...sides((k) => [
      box([0.09, 1.9, 0.09], [k * 1.32, 1.035, 1.6], 't2', { r: 0.006 }),
      box([0.05, 0.05, 0.5], [k * 1.34, 0.88, 1.33], 't2'),
      box([0.03, 0.77, 0.03], [k * 1.34, 0.4735, 1.14], 't2', row(4, 0, 0, 0.12)),
      box([0.7, 1.84, 0.036], [k * 0.355, 1.01, 1.066], 't2', { r: 0.004 }),
      box([0.52, 1.32, 0.044], [k * 0.355, 0.97, 1.066], DARK_GLASS),
      box([0.04, 1.32, 0.052], [k * 0.355, 0.97, 1.066], 't2'),
      box([0.52, 0.07, 0.052], [k * 0.355, 0.97, 1.066], 't2'),
      box([0.56, 0.96, 0.036], [k * 1.03, 1.35, 1.066], 't2', { r: 0.004 }),
      box([0.45, 0.83, 0.044], [k * 1.03, 1.355, 1.066], DARK_GLASS),
      box([0.03, 0.83, 0.052], [k * 1.03, 1.355, 1.066], 't2'),
      box([0.45, 0.03, 0.052], [k * 1.03, 1.355, 1.066], 't2'),
      box([0.05, 0.9, 1.1], [k * 1.4, 1.35, 0], 't2', { r: 0.004 }),
      box([0.058, 0.78, 0.46], [k * 1.4, 1.35, -0.255], DARK_GLASS, row(2, 0, 0, 0.51)),
    ]),
    box([0.02, 0.12, 0.03], [0.045, 1.05, 1.095], '#b08d4f'),
  ])),
  garden('log-store', 'Log store', 'wood firewood stove fuel shelter rack stack outside', [1.64, 0.814, 1.805], { solid: true, tints: [WOOD('#8f6d48')], above: [square(1.64, 0.81), ...Array.from({ length: 7 }, (_, i) => square(0.18, 0.5, i * 0.205 - 0.615, 0.02))] }, moved([0, 0, -0.024], [
    box([0.07, 1.74, 0.07], [-0.755, 0.87, 0.3], 't1', row(2, 1.51)),
    box([0.07, 1.6, 0.07], [-0.755, 0.8, -0.3], 't1', row(2, 1.51)),
    box([0.022, 0.16, 0.54], [-0.768, 0.24, 0], 't1', { again: [{ n: 5, by: [0, 0.31, 0] }, { n: 2, by: [1.536, 0, 0] }] }),
    box([1.5, 0.03, 0.6], [0, 0.12, 0], 't1'),
    box([1.5, 1.5, 0.02], [0, 0.86, -0.32], SHADE),
    facet([[-0.82, 1.79, 0.42], [0.82, 1.79, 0.42], [0.82, 1.62, -0.38], [-0.82, 1.62, -0.38]], 0.03, FELT),
    box([1.62, 0.09, 0.022], [0, 1.75, 0.42], 't1'),
    // rows of round logs and of split ones, no two rows turned the same way
    ...((round: P2[], half: P2[]) => [
      cut(round, 0.5, [-0.615, 0.23, 0.01], '#a5845a', row(7, 0.205)),
      cut(half, 0.47, [-0.5, 0.372, 0.02], '#c2a67c', { turn: [0, 0, 172], ...row(6, 0.21) }),
      cut(half, 0.45, [-0.6, 0.384, 0], '#8d6f4c', { turn: [0, 0, 8], ...row(7, 0.205) }),
      cut(round, 0.48, [-0.6, 0.562, 0.03], '#b3956a', { turn: [0, 0, 80], ...row(6, 0.23) }),
      cut(half, 0.46, [-0.42, 0.645, 0.01], '#8d6f4c', { turn: [0, 5, 14], ...row(3, 0.37) }),
    ])([[0.1, 0.012], [0.062, 0.082], [-0.03, 0.094], [-0.098, 0.036], [-0.074, -0.07], [0.03, -0.094]], [[0.1, 0], [0.066, 0.076], [-0.03, 0.096], [-0.1, 0]]),
  ])),
  garden('wheelie-bin', 'Wheelie bin', 'refuse rubbish recycling dustbin waste council wheels 240 litres outside', [0.585, 0.733, 1.095], { tints: [{ name: 'Bin', tone: '#3f4246' }, { name: 'Lid', tone: '#3f4246' }] }, moved([0, 0, 0.017], wheelie(0, 't1', 't2'))),
  garden('wheelie-bins-three', 'Wheelie bins, three', 'refuse rubbish recycling garden waste dustbins council row colours outside', [1.905, 0.733, 1.095], { tints: [{ name: 'Left', tone: '#3f4246' }, { name: 'Middle', tone: '#4b6b4a' }, { name: 'Right', tone: '#3f5f86' }] }, moved([0, 0, 0.017], [...wheelie(-0.66, 't1', 't1'), ...wheelie(0, 't2', 't2'), ...wheelie(0.66, 't3', 't3')])),
  garden('bin-store', 'Bin store, for two wheelie bins', 'cupboard slatted refuse rubbish recycling shed screen front garden outside', [1.54, 0.944, 1.325], { solid: true, tints: [WOOD('#96724c'), { name: 'Roof', tone: FELT }], above: [square(1.54, 0.94), ...[-0.345, 0.345].flatMap((x) => [square(0.58, 0.68, x, 0.03), square(0.4, 0.04, x, -0.33)])] }, moved([0, 0, -0.01], [
    box([0.06, 1.2, 0.06], [-0.69, 0.6, 0.38], 't1', row(3, 0.69)),
    box([0.06, 1.28, 0.06], [-0.69, 0.64, -0.38], 't1', row(2, 1.38)),
    box([1.33, 1.12, 0.66], [0, 0.6, -0.03], '#453a30'),
    box([0.022, 0.17, 0.8], [-0.721, 0.17, 0], 't1', { again: [{ n: 6, by: [0, 0.188, 0] }, { n: 2, by: [1.442, 0, 0] }] }),
    box([0.665, 0.17, 0.022], [-0.345, 0.17, 0.421], 't1', { again: [{ n: 6, by: [0, 0.188, 0] }, { n: 2, by: [0.69, 0, 0] }] }),
    box([1.46, 1.12, 0.022], [0, 0.65, -0.421], 't1'),
    box([0.03, 0.12, 0.02], [-0.045, 0.72, 0.442], IRON, row(2, 0.09)),
    facet([[-0.77, 1.21, 0.48], [0.77, 1.21, 0.48], [0.77, 1.31, -0.46], [-0.77, 1.31, -0.46]], 0.03, 't2'),
  ])),
  garden('water-butt', 'Water butt', 'rain barrel tank tap downpipe drum collector outside', [0.596, 0.634, 1.235], { tints: [{ name: 'Butt', tone: '#40594a' }] }, moved([0, 0, -0.019], [
    lathe([[0, 0], [0.26, 0], [0.27, 0.02], [0.24, 0.3], [0, 0.3]], CHARCOAL),
    lathe([[0, 0.29], [0.22, 0.29], [0.25, 0.36], [0.285, 0.66], [0.285, 0.8], [0.25, 1.12], [0.24, 1.18], [0, 1.18]], 't1'),
    ...[0.5, 0.74, 0.98].map((y) => lathe([[0.24, y - 0.02], [y === 0.74 ? 0.298 : 0.284, y - 0.012], [y === 0.74 ? 0.298 : 0.284, y + 0.012], [0.24, y + 0.02]], 't1')),
    lathe([[0.2, 1.17], [0.265, 1.17], [0.265, 1.2], [0.22, 1.225], [0, 1.235]], CHARCOAL),
    rod(0.018, 0.08, [0, 0.42, 0.29], BLACK, { turn: [90, 0, 0] }),
    box([0.022, 0.05, 0.022], [0, 0.4, 0.325], BLACK),
    box([0.055, 0.012, 0.016], [0, 0.445, 0.31], BLACK),
  ])),
  garden('compost-bin', 'Compost bin', 'composter kitchen garden waste heap plastic cone outside', [0.75, 0.75, 0.93], { tints: [{ name: 'Bin', tone: '#3d4a3f' }] }, [
    lathe([[0, 0], [0.375, 0], [0.37, 0.06], [0.355, 0.07], [0.33, 0.3], [0.335, 0.32], [0.3, 0.6], [0.3, 0.63], [0.26, 0.8], [0, 0.8]], 't1'),
    lathe([[0.2, 0.79], [0.275, 0.79], [0.28, 0.83], [0.24, 0.87], [0, 0.89]], CHARCOAL),
    box([0.12, 0.05, 0.03], [0, 0.905, 0], CHARCOAL, { r: 0.012 }),
    // its hatch is flat and the bin is round, so that it goes in as far as the bin is at its corners
    box([0.34, 0.24, 0.1], [0, 0.17, 0.312], CHARCOAL, { r: 0.008, turn: [-5.5, 0, 0] }),
    box([0.1, 0.03, 0.03], [0, 0.25, 0.355], CHARCOAL, { r: 0.01 }),
  ]),
  garden('raised-bed', 'Raised bed with vegetables', 'planter kitchen garden allotment sleepers soil cabbage herbs growing outside', [1.8, 0.9, 1], { tints: [WOOD('#8b6a48')], above: [square(1.8, 0.9), square(1.7, 0.8), ...clouds(Array.from({ length: 6 }, (_, k): P2 => [k * 0.28 - 0.7, 0.24]), 0.115), ...clouds([[0.62, -0.22]], 0.15), square(1.2, 0.05, -0.16, -0.03), square(1.05, 0.02, -0.17, -0.28), ...[-1, 1].map((k) => square(1.05, 0.012, -0.17, -0.28 + k * 0.08))] }, moved([0, -0.005, 0], [
    ...[0.1, 0.3].flatMap((y): Shape[] => [box([1.8, 0.19, 0.05], [0, y, 0.425], 't1', { r: 0.004, ...row(2, 0, 0, -0.85) }), box([0.05, 0.19, 0.8], [-0.875, y, 0], 't1', row(2, 1.75))]),
    box([0.06, 0.39, 0.06], [-0.82, 0.2, 0.37], 't1', four(1.64, -0.74)),
    box([1.7, 0.3, 0.8], [0, 0.18, 0], SOIL),
    // cabbages, a row of something taller, and beans up a frame at the back
    clump(0.2, [-0.7, 0.37, 0.24], '#7fa07c', [28, 20, 24], 0.7, row(4, 0.28)),
    clump(0.17, [-0.69, 0.4, 0.24], '#97b48f', [-22, 60, 30], 0.7, row(4, 0.28)),
    ...sides((k) => [cut(spikes(1.2, 0.3, 14, k + 3), 0.012, [-0.16, 0.44, -0.03 + k * 0.02], k > 0 ? FERN : '#6d8f4e', { turn: [k * 13, 0, 0] })]),
    wire(0.016, [-0.74, 0.32, -0.2], [-0.64, 0.98, -0.28], '#b59a6c', row(5, 0.2)),
    wire(0.016, [-0.54, 0.32, -0.36], [-0.64, 0.98, -0.28], '#b59a6c', row(5, 0.2)),
    wire(0.014, [-0.68, 0.97, -0.28], [0.32, 0.97, -0.28], '#b59a6c'),
    // each leaf is on a cane, now one in front and now one behind
    ...Array.from({ length: 17 }, (_, i) => {
      const [up, k] = [0.42 + i * 0.03, (i * 2) % 5]
      const on = (up - 0.32) / 0.66
      return cut(threeSided(0.2, i + 4), 0.02, [(i % 2 ? -0.74 + on * 0.1 : -0.54 - on * 0.1) + k * 0.2 + any(i + 7) * 0.08 - 0.04, up, -0.28 + (1 - on) * (i % 2 ? 0.08 : -0.08)], i % 3 ? LEAF : '#7b9a5c', { turn: [i % 2 ? -7 : 7, any(i + 3) * 60 - 30, 0] })
    }),
    clump(0.27, [0.62, 0.41, -0.22], DEEP_LEAF, [24, 30, 20], 0.75),
    clump(0.24, [0.63, 0.45, -0.21], '#5b7d4b', [-18, 75, 26], 0.75),
    clump(0.2, [0.44, 0.38, 0.25], '#7c4f60', [26, 10, 22], 0.75, row(2, 0.26, 0, -0.02)),
    clump(0.17, [0.45, 0.42, 0.25], '#9a6a7a', [-20, 55, 28], 0.75, row(2, 0.26, 0, -0.02)),
  ])),
  garden('garden-storage-box', 'Storage box for cushions', 'garden chest deck toys tools lid patio plastic outside', [1.25, 0.6, 0.613], { top: true, solid: true, tints: [{ name: 'Box', tone: '#7c8278' }, { name: 'Lid', tone: '#4c5450' }], above: [square(1.25, 0.6), square(1.25, 0.32), square(0.2, 0.03, 0, 0.28)] }, moved([0, -0.007, 0], [
    box([1.18, 0.53, 0.53], [0, 0.275, 0], 't1', { r: 0.012 }),
    box([1.186, 0.01, 0.536], [0, 0.14, 0], '#666c63', row(3, 0, 0.13)),
    box([0.07, 0.53, 0.55], [-0.565, 0.272, 0], 't1', { r: 0.012, ...row(2, 1.13) }),
    side([[-0.3, 0], [0.3, 0], [0.3, 0.05], [0.16, 0.085], [-0.16, 0.085], [-0.3, 0.05]], 1.25, [0, 0.535, 0], 't2'),
    box([0.2, 0.05, 0.02], [0, 0.5, 0.275], 't2', { r: 0.008 }),
  ])),
  garden('hose-reel', 'Hose on a reel', 'hosepipe garden watering trolley cart wheels tap outside', [0.554, 0.525, 0.943], { tints: [{ name: 'Hose', tone: '#5f8a4c' }] }, moved([0, 0, 0.023], [
    ...sides((k) => [bar(0.013, [k * 0.21, 0.02, 0.2], [k * 0.21, 0.93, -0.16], CHARCOAL), bar(0.013, [k * 0.21, 0.09, -0.2], [k * 0.21, 0.42, 0.05], CHARCOAL), lathe([[0, -0.012], [0.2, -0.012], [0.21, 0], [0.2, 0.012], [0, 0.012]], '#d0a032', { at: [k * 0.17, 0.42, 0.03], turn: [0, 0, 90] }), rod(0.085, 0.045, [k * 0.25, 0.085, -0.2], RUBBER, { turn: [0, 0, 90] })]),
    bar(0.013, [-0.22, 0.93, -0.16], [0.22, 0.93, -0.16], CHARCOAL),
    bar(0.013, [-0.22, 0.03, 0.2], [0.22, 0.03, 0.2], CHARCOAL),
    bar(0.011, [-0.277, 0.085, -0.2], [0.277, 0.085, -0.2], STEEL),
    lathe(Array.from({ length: 13 }, (_, i): P2 => [i % 2 ? 0.168 : 0.148, i * 0.026 - 0.156]), 't1', { at: [0, 0.42, 0.03], turn: [0, 0, 90] }),
    bar(0.012, [0.12, 0.3, 0.14], [0.13, 0.05, 0.22], 't1'),
    bar(0.012, [-0.215, 0.42, 0.03], [0.24, 0.42, 0.03], CHARCOAL),
    bar(0.011, [0.235, 0.42, 0.03], [0.235, 0.52, 0.06], CHARCOAL),
    bar(0.014, [0.235, 0.52, 0.06], [0.275, 0.52, 0.06], BLACK),
  ])),
  garden('trellis', 'Trellis panel', 'lattice fence climbing plants screen wooden garden outside', [1.83, 0.045, 1.831], { tints: [WOOD('#a5825a')] }, [
    ...[-1, 1].map((k) => box([0.045, 1.83, 0.045], [k * 0.8925, 0.915, 0], 't1')),
    ...[0.0225, 1.8075].map((y) => box([1.74, 0.045, 0.045], [0, y, 0], 't1')),
    box([0.03, 1.75, 0.014], [-0.744, 0.915, 0.0075], 't1', row(11, 0.1488)),
    box([1.75, 0.03, 0.014], [0, 0.171, -0.0075], 't1', row(11, 0, 0.1488)),
  ]),
  garden('bird-bath', 'Bird bath', 'stone water bowl pedestal ornament birds lawn outside', [0.52, 0.52, 0.78], { tints: [{ name: 'Stone', tone: STONE }] }, [
    lathe([[0, 0], [0.17, 0], [0.17, 0.05], [0.13, 0.08], [0.075, 0.16], [0.065, 0.36], [0.085, 0.4], [0.065, 0.45], [0.08, 0.62], [0.12, 0.67], [0.24, 0.72], [0.26, 0.77], [0.245, 0.78], [0.2, 0.735], [0, 0.71]], 't1'),
    // its edge is in the stone, all round
    rod(0.217, 0.013, [0, 0.7435, 0], '#8fb0bd'),
  ]),
  garden('bird-table', 'Bird table', 'feeder seed nuts house wooden post birds lawn outside', [0.582, 0.582, 1.628], { tints: [WOOD('#a1754a'), { name: 'Roof', tone: '#5f5148' }] }, moved([0, 0.002, 0], [
    box([0.055, 1.15, 0.055], [0, 0.6, 0], 't1'),
    board([0.05, 0.035], [0, 0.03, 0.02], [0, 0.015, 0.29], 't1', ring(4)),
    board([0.035, 0.03], [0, 0.2, 0.02], [0, 0.04, 0.2], 't1', ring(4)),
    box([0.44, 0.02, 0.4], [0, 1.18, 0], 't1'),
    box([0.44, 0.045, 0.014], [0, 1.2, 0.197], 't1', row(2, 0, 0, -0.394)),
    box([0.014, 0.045, 0.38], [-0.213, 1.2, 0], 't1', row(2, 0.426)),
    box([0.025, 0.26, 0.025], [-0.17, 1.32, 0.15], 't1', four(0.34, -0.3)),
    ...sides((k) => [facet([[k * 0.26, 1.4, 0.24], [k * 0.26, 1.4, -0.24], [k * 0.004, 1.62, -0.24], [k * 0.004, 1.62, 0.24]], 0.016, 't2')]),
    cut([[-0.2, 0], [0.2, 0], [0, 0.17]], 0.014, [0, 1.44, 0.165], 't1', row(2, 0, 0, -0.33)),
    lathe([[0, 1.19], [0.11, 1.19], [0.05, 1.215], [0, 1.22]], '#cda968'),
    bar(0.02, [0.08, 1.209, 0.1], [0.018, 1.216, 0.16], '#6a5445', { top: 0.006 }),
    ball([0.036, 0.036, 0.036], [0.09, 1.232, 0.091], '#b5583a'),
  ])),
  garden('garden-statue', 'Statue on a plinth', 'stone figure lady ornament classical sculpture monument outside', [0.42, 0.42, 1.503], { tints: [{ name: 'Stone', tone: '#c2bdb0' }] }, [
    box([0.42, 0.05, 0.42], [0, 0.025, 0], 't1'),
    box([0.34, 0.34, 0.34], [0, 0.21, 0], 't1'),
    box([0.4, 0.05, 0.4], [0, 0.4, 0], 't1', { r: 0.01 }),
    lathe([[0, 0.42], [0.15, 0.42], [0.155, 0.45], [0.13, 0.6], [0.11, 0.84], [0.115, 0.96], [0.085, 1.06], [0.1, 1.16], [0.105, 1.22], [0.05, 1.29], [0.032, 1.31], [0.03, 1.36], [0, 1.36]], 't1'),
    ...[-0.09, -0.045, 0, 0.05, 0.095].map((x, i) => bar(0.02, [x * 1.35, 0.43, 0.085 + 0.045 * (1 - Math.abs(x) * 9)], [x * 0.9, 1.02 - (i % 2) * 0.05, 0.05 + 0.03 * (1 - Math.abs(x) * 9)], 't1', { top: 0.008 })),
    ball([0.115, 0.15, 0.125], [0, 1.42, 0.005], 't1'),
    ball([0.128, 0.124, 0.118], [0, 1.441, -0.018], 't1'),
    ball([0.06, 0.054, 0.05], [0, 1.424, -0.081], 't1'),
    // her shoulders, and her hands
    ball([0.08, 0.074, 0.08], [-0.104, 1.212, 0], 't1', row(2, 0.208)),
    ball([0.05, 0.034, 0.044], [-0.052, 0.95, 0.124], 't1'),
    ball([0.05, 0.034, 0.044], [0.062, 1.018, 0.146], 't1'),
    bar(0.034, [-0.11, 1.2, 0], [-0.17, 1.03, 0.03], 't1', { top: 0.026 }),
    bar(0.026, [-0.17, 1.03, 0.03], [-0.06, 0.95, 0.12], 't1', { top: 0.018 }),
    bar(0.034, [0.11, 1.2, 0], [0.165, 1.04, 0.05], 't1', { top: 0.026 }),
    bar(0.026, [0.165, 1.04, 0.05], [0.07, 1.02, 0.14], 't1', { top: 0.018 }),
    lathe([[0, 0], [0.03, 0], [0.055, 0.07], [0.05, 0.13], [0.022, 0.17], [0.036, 0.2], [0, 0.2]], 't1', { at: [0.02, 0.94, 0.15], turn: [0, 0, 20] }),
  ]),
  garden('washing-line', 'Washing line with clothes on it', 'drying laundry pegs sheets shirt towels posts outside', [4.275, 0.075, 2.197], { tints: [{ name: 'Posts', tone: '#6f7376' }], above: [square(4.2, 0.02), oval(0.038, 0.038, 8, -2.1), oval(0.038, 0.038, 8, 2.1)] }, [
    ...sides((k) => [rod(0.03, 2.15, [k * 2.1, 1.075, 0], 't1'), ball([0.075, 0.075, 0.075], [k * 2.1, 2.16, 0], 't1')]),
    // it hangs down a little in the middle
    ...([[-2.1, 2.06, -1, 1.98], [-1, 1.98, 1, 1.98], [1, 1.98, 2.1, 2.06]] as const).map(([a, b, c, d]) => bar(0.005, [a, b, 0], [c, d, 0], WHITE)),
    cut([[-0.42, 0], [-0.42, -0.86], [0.42, -0.86], [0.42, 0]], 0.008, [-1.45, 2, 0], '#e4e2dc'),
    box([0.848, 0.04, 0.014], [-1.45, 1.222, 0], '#8fa9bb'),
    cut([[-0.1, 0], [-0.24, -0.03], [-0.42, -0.24], [-0.32, -0.33], [-0.22, -0.24], [-0.23, -0.68], [0.23, -0.68], [0.22, -0.24], [0.32, -0.33], [0.42, -0.24], [0.24, -0.03], [0.1, 0], [0, -0.07]], 0.012, [-0.52, 1.99, 0], '#c96f56'),
    cut([[-0.17, 0], [-0.19, -0.92], [-0.03, -0.92], [0, -0.3], [0.03, -0.92], [0.19, -0.92], [0.17, 0]], 0.014, [0.14, 1.985, 0], '#4d678a'),
    cut([[-0.25, 0], [-0.25, -0.62], [0.25, -0.62], [0.25, 0]], 0.012, [0.72, 1.99, 0], '#d9b44e'),
    ...[1.22, 1.42].map((x) => cut([[-0.05, 0], [-0.05, -0.2], [-0.13, -0.27], [-0.09, -0.31], [0.04, -0.25], [0.05, 0]], 0.012, [x, 2.02, 0], '#7f8d86')),
    cut([[-0.1, 0], [-0.17, -0.02], [-0.25, -0.15], [-0.17, -0.2], [-0.14, -0.16], [-0.15, -0.42], [0.15, -0.42], [0.14, -0.16], [0.17, -0.2], [0.25, -0.15], [0.17, -0.02], [0.1, 0]], 0.012, [1.78, 2.05, 0], '#89a56f'),
    ...[-1.83, -1.07, -0.62, -0.42, 0, 0.28, 0.51, 0.93, 1.22, 1.42, 1.7, 1.86].map((x) => box([0.014, 0.06, 0.024], [x, x > 1.6 ? 2.045 : x < -1.5 ? 2.02 : 1.995, 0], TEAK)),
  ]),
  garden('rotary-line', 'Rotary washing line', 'airer dryer whirligig spinning laundry clothes outside', [2.911, 2.911, 1.951], { tints: [{ name: 'Frame', tone: STAINLESS }], above: [...[1.45, 1.05, 0.65].map((q): P2[] => [[q, 0], [0, q], [-q, 0], [0, -q]]), oval(0.05, 0.05, 8)] }, [
    rod(0.024, 1.75, [0, 0.875, 0], 't1'),
    rod(0.035, 0.12, [0, 1.25, 0], CHARCOAL),
    rod(0.035, 0.08, [0, 1.6, 0], CHARCOAL),
    bar(0.012, [0, 1.25, 0.03], [0, 1.94, 1.45], 't1', ring(4)),
    bar(0.008, [0, 1.6, 0.03], [0, 1.6, 0.72], 't1', ring(4)),
    ...[0.42, 0.68, 0.94, 1.2, 1.42].map((q) => wire(0.008, [q, 1.255 + q * 0.476, 0], [0, 1.255 + q * 0.476, q], '#8fb3a0', ring(4))),
  ]),
  garden('trampoline', 'Trampoline with a net', '10 ft bouncer round children jumping play springs outside', [3.05, 3.05, 2.6], { solid: true, tints: [{ name: 'Pad', tone: '#3f6a93' }, { name: 'Poles', tone: '#3f4449' }], above: [oval(1.525, 1.525, 24), oval(1.25, 1.25, 24)] }, [
    lathe([[1.2, 0.72], [1.5, 0.72], [1.525, 0.74], [1.5, 0.78], [1.25, 0.78], [1.2, 0.76]], 't1'),
    lathe([[0, 0.752], [1.24, 0.752], [1.24, 0.758], [0, 0.758]], '#1f2123'),
    ...[0, 90, 180, 270].map((a) => {
      const [s, c] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]
      const spot = (r: number, y: number, along: number): V3 => [s * r + c * along, y, c * r - s * along]
      return [bar(0.02, spot(1.42, 0.02, -0.5), spot(1.42, 0.02, 0.5), STAINLESS), bar(0.02, spot(1.42, 0.02, -0.5), spot(1.4, 0.74, -0.5), STAINLESS), bar(0.02, spot(1.42, 0.02, 0.5), spot(1.4, 0.74, 0.5), STAINLESS)]
    }).flat(),
    rod(0.022, 1.86, [0, 1.67, 1.485], 't2', ring(8)),
    // what there is of the net is its edges and some threads: it is seen through
    lathe([[1.45, 2.54], [1.47, 2.54], [1.47, 2.565], [1.45, 2.565], [1.45, 2.54]], '#2c2f33'),
    wire(0.008, [0, 0.77, 1.46], [0, 2.55, 1.46], '#8a9096', ring(16)),
  ]),
  garden('swing', 'Swing', 'two seats double children play frame park wooden ropes outside', [2.888, 1.723, 2.166], { tints: [WOOD('#a17a50'), { name: 'Seats', tone: '#b4453a' }] }, moved([0, 0.016, 0], [
    ...sides((k) => [
      ...[-1, 1].map((f) => bar(0.045, [k * 1.4, 0, f * 0.82], [k * 1.24, 2.12, f * 0.05], 't1')),
      box([0.05, 0.09, 1], [k * 1.336, 0.8, 0], 't1'),
      ...[-0.22, 0.22].map((x) => bar(0.008, [k * 0.58 + x, 2.08, 0], [k * 0.58 + x, 0.47, k * 0.12], '#c9b98f')),
      box([0.48, 0.03, 0.2], [k * 0.58, 0.455, k * 0.12], 't2', { r: 0.012 }),
    ]),
    bar(0.05, [-1.4, 2.1, 0], [1.4, 2.1, 0], 't1'),
  ])),
  garden('slide', 'Slide, free-standing', 'children play chute ladder garden park outside', [0.516, 2.467, 1.679], { tints: [{ name: 'Chute', tone: '#3f7fae' }, { name: 'Frame', tone: '#d0a032' }] }, moved([0, 0.006, -0.017], [
    ...((q: P2[]) => q.slice(1).flatMap(([z, y], i): Shape[] => {
      const [a, b] = q[i]
      return [facet([[-0.2, b, a], [0.2, b, a], [0.2, y, z], [-0.2, y, z]], 0.012, 't1'), ...sides((k) => [facet([[k * 0.2, b, a], [k * 0.2, y, z], [k * 0.25, y + 0.13, z], [k * 0.25, b + 0.13, a]], 0.012, 't1')])]
    }))([[-0.62, 1.2], [-0.3, 1.2], [0.1, 0.86], [0.4, 0.66], [0.8, 0.3], [1, 0.2], [1.25, 0.18]]),
    ...sides((k) => [
      bar(0.018, [k * 0.24, 0, -1.2], [k * 0.24, 1.66, -0.62], 't2'),
      bar(0.018, [k * 0.24, 1.66, -0.62], [k * 0.24, 1.3, -0.24], 't2'),
      bar(0.018, [k * 0.24, -0.003, -0.18], [k * 0.211, 1.19, -0.4], 't2'),
      bar(0.016, [k * 0.24, 0.02, 0.86], [k * 0.21, 0.27, 0.86], 't2'),
    ]),
    ...[0.24, 0.48, 0.72, 0.96].map((y) => box([0.48, 0.025, 0.09], [0, y, -1.2 + y * 0.349], 't2')),
    bar(0.014, [-0.24, 0.35, -0.24], [0.24, 0.35, -0.24], 't2'),
  ])),
  garden('climbing-frame', 'Climbing frame with a slide and a swing', 'play tower children playground wooden ladder den outside', [3.664, 3.161, 2.768], { solid: true, tints: [WOOD('#a17a50'), { name: 'Slide', tone: '#4c8a4f' }, { name: 'Roof', tone: '#3f6a93' }] }, moved([0.008, 0.017, -0.34], [
    box([0.09, 2.15, 0.09], [-1.65, 1.075, 0.2], 't1', four(1.2, -1.2)),
    box([1.29, 0.05, 1.29], [-1.05, 1.25, -0.4], 't1'),
    box([1.29, 0.12, 0.03], [-1.05, 1.17, 0.26], 't1', row(2, 0, 0, -1.32)),
    ...sides((k) => [facet([[-1.05 + k * 0.78, 2, 0.4], [-1.05 + k * 0.78, 2, -1.2], [-1.05 + k * 0.008, 2.74, -1.2], [-1.05 + k * 0.008, 2.74, 0.4]], 0.03, 't3')]),
    cut([[-0.62, 0], [0.62, 0], [0, 0.6]], 0.02, [-1.05, 2.1, 0.2], 't1', row(2, 0, 0, -1.2)),
    // a rail round it, and boards to climb up at the left
    box([0.03, 0.09, 1.2], [-1.72, 1.8, -0.4], 't1'),
    box([0.02, 0.5, 0.12], [-1.7, 1.52, 0.005], 't1', { again: [{ n: 4, by: [0, 0, -0.27] }, { n: 2, by: [1.3, 0, 0] }] }),
    box([1.2, 0.09, 0.03], [-1.05, 1.8, -1.07], 't1'),
    box([0.12, 0.5, 0.02], [-1.455, 1.52, -1.05], 't1', row(4, 0.27)),
    ...[0.28, 0.56, 0.84, 1.08].map((y) => bar(0.022, [-1.65, y, 0.2], [-1.12, y, 0.2], 't1')),
    box([0.07, 1.2, 0.07], [-1.09, 0.6, 0.2], 't1'),
    ...((q: P2[]) => q.slice(1).flatMap(([z, y], i): Shape[] => {
      const [a, b] = q[i]
      return [facet([[-0.98, b, a], [-0.52, b, a], [-0.52, y, z], [-0.98, y, z]], 0.014, 't2'), ...[-0.98, -0.52].map((x) => facet([[x, b, a], [x, y, z], [x, y + 0.13, z], [x, b + 0.13, a]], 0.02, 't2'))]
    }))([[0.2, 1.29], [0.85, 0.74], [1.4, 0.3], [1.62, 0.2], [1.92, 0.18]]),
    // the swing hangs from a beam that lies on the rail under the roof, and has its own two legs at the far end
    box([0.06, 0.12, 1.2], [-0.4, 1.815, -0.4], 't1'),
    bar(0.05, [-0.5, 1.92, -0.4], [1.72, 1.92, -0.4], 't1'),
    ...[-1, 1].map((f) => bar(0.045, [1.78, 0, -0.4 + f * 0.8], [1.6, 1.94, -0.4 + f * 0.05], 't1')),
    box([0.05, 0.09, 0.96], [1.712, 0.8, -0.4], 't1'),
    ...[0.35, 0.79].map((x) => bar(0.008, [x, 1.9, -0.4], [x, 0.47, -0.32], '#c9b98f')),
    box([0.48, 0.03, 0.2], [0.57, 0.455, -0.32], '#b4453a', { r: 0.012 }),
  ])),
  garden('sand-pit', 'Sand pit', 'sandbox children play wooden bucket spade outside', [1.4, 1.4, 0.411], { tints: [WOOD('#a5825a')] }, [
    box([1.4, 0.2, 0.03], [0, 0.1, 0.685], 't1', ring(4)),
    cut([[-0.7, 0.7], [-0.7, 0.34], [-0.34, 0.7]], 0.026, [0, 0.213, 0], 't1', { turn: [-90, 0, 0], ...ring(4) }),
    box([1.34, 0.12, 1.34], [0, 0.07, 0], '#d9c08c'),
    lathe([[0, 0.1], [0.24, 0.1], [0.1, 0.24], [0, 0.26]], '#d6bc86', { at: [0.16, 0, -0.16] }),
    lathe([[0.02, 0.13], [0.065, 0.13], [0.085, 0.29], [0.078, 0.29], [0.06, 0.15], [0, 0.15]], '#b4453a', { at: [-0.24, 0, 0.16] }),
    cut(bow(0, 0, 0.08, 0.008, 0, 180, 7), 0.008, [-0.24, 0.285, 0.16], WHITE),
    bar(0.012, [0.2, 0.2, -0.05], [0.27, 0.4, 0.05], '#3f7fae'),
    box([0.09, 0.012, 0.012], [0.272, 0.405, 0.052], '#3f7fae'),
  ]),
  garden('play-house', 'Play house', 'wendy children den cottage wooden toy garden outside', [1.575, 1.346, 1.63], { solid: true, tints: [{ name: 'Walls', tone: '#a9b9a4' }, { name: 'Trim', tone: WHITE }, { name: 'Roof', tone: '#9c4a3e' }] }, moved([0, 0, -0.022], [
    ...hut(1.4, 1.15, 1.05, 1.5, 't1', '#94a690', 't3', 0.07, 0.1, 't2'),
    box([0.5, 0.98, 0.03], [-0.3, 0.57, 0.59], 't2', { r: 0.004 }),
    box([0.42, 0.42, 0.03], [-0.3, 0.32, 0.598], '#3f7fae', { r: 0.004 }),
    box([0.42, 0.42, 0.03], [-0.3, 0.8, 0.598], '#3f7fae', { r: 0.004 }),
    ball([0.04, 0.04, 0.03], [-0.13, 0.62, 0.62], '#d0a032'),
    box([0.5, 0.44, 0.03], [0.35, 0.72, 0.59], 't2', { r: 0.004 }),
    box([0.19, 0.16, 0.036], [0.24, 0.63, 0.59], DARK_GLASS, { again: [{ n: 2, by: [0.22, 0, 0] }, { n: 2, by: [0, 0.18, 0] }] }),
    box([0.5, 0.11, 0.1], [0.35, 0.43, 0.63], TEAK, { r: 0.006 }),
    box([0.14, 0.12, 0.12], [0.19, 0.51, 0.63], LEAF, { r: 0.045, ...row(3, 0.16) }),
    box([0.07, 0.07, 0.07], [0.17, 0.57, 0.66], '#c2557d', { r: 0.025, ...row(3, 0.17) }),
    ...pane(0.7, 0.72, 0, 0.56, 0.42, 't2'),
    box([0.13, 0.36, 0.13], [0.36, 1.42, -0.3], '#b58a68', { r: 0.004 }),
    box([0.17, 0.04, 0.17], [0.36, 1.61, -0.3], '#94705a', { r: 0.004 }),
  ])),
  garden('paddling-pool', 'Paddling pool', 'inflatable swimming water children splash round summer outside', [1.7, 1.7, 0.4], { tints: [{ name: 'Rings', tone: '#4c93b8' }, { name: 'Middle ring', tone: '#e7e4dc' }], above: [oval(0.85, 0.85, 24), oval(0.68, 0.68, 24)] }, [
    ...[0.067, 0.2, 0.333].map((y, i) => lathe(arc(0.783, y, 0.067, -90, 270, 9), i === 1 ? 't2' : 't1')),
    lathe([[0, 0.01], [0.74, 0.01], [0.74, 0.24], [0, 0.24]], '#8fc3d6'),
    ball([0.17, 0.17, 0.17], [0.24, 0.29, 0.2], '#c94f42'),
    lathe(arc(0.1, 0.27, 0.035, -90, 270, 9), '#e0b52e', { at: [-0.3, 0, -0.12] }),
  ]),
  garden('garden-pond', 'Pond with stones round it', 'fish water koi lilies rocks wildlife outside', [2.695, 2.011, 0.616], { tints: [{ name: 'Water', tone: '#4f7a86' }, { name: 'Stones', tone: '#a19c90' }] }, moved([0.007, 0.016, 0.007], [
    flat(oval(1.16, 0.82, 20), 0.05, [0, 0.03, 0], 't1'),
    ...Array.from({ length: 16 }, (_, i): Shape => {
      const a = i * 22.5 + (i % 3) * 3
      const [s, c] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]
      return box([0.44 + (i % 4) * 0.03, 0.15 + (i % 3) * 0.03, 0.26 + (i % 2) * 0.05], [s * 1.2, 0.065 + (i % 3) * 0.012, c * 0.86], i % 4 ? 't2' : '#8d897e', { r: 0.05, turn: [0, (Math.atan2(s * 0.86, c * 1.2) * 180) / Math.PI + (i % 2) * 8, 0] })
    }),
    ...[[-0.5, 0.2, 0.15], [-0.24, 0.36, 0.12], [-0.28, 0.06, 0.13], [0.52, -0.3, 0.14]].map(([x, z, r]) => flat([...arc(0, 0, r, 20, 340, 7), [0, 0]], 0.01, [x, 0.061, z], '#5f8a52')),
    box([0.1, 0.09, 0.1], [-0.48, 0.095, 0.2], '#e6c3cf', { r: 0.034 }),
    ...[[0.7, -0.42, 0.52], [0.62, -0.5, 0.6], [0.78, -0.5, 0.46], [0.7, -0.56, 0.56], [0.86, -0.42, 0.4]].flatMap(([x, z, h], i): Shape[] => [wire(0.014, [x, 0.03, z], [x + (i - 2) * 0.03, h, z + 0.02], LEAF), ...(i < 2 ? [board([0.03, 0.03], [x + (i - 2) * 0.024, h * 0.8, z + 0.015], [x + (i - 2) * 0.03, h, z + 0.02], '#6b4a30', { r: 0.011 })] : [])]),
  ])),
  garden('letter-box-post', 'Letter box on a post', 'mail letterbox parcel drive gate metal outside', [0.36, 0.27, 1.22], { tints: [{ name: 'Box', tone: '#33383c' }] }, moved([0, 0, -0.005], [
    box([0.05, 0.9, 0.05], [0, 0.45, -0.03], IRON, { r: 0.004 }),
    box([0.2, 0.012, 0.2], [0, 0.006, -0.03], IRON),
    box([0.34, 0.3, 0.22], [0, 1, 0], 't1', { r: 0.008 }),
    side([[-0.12, 0], [0.14, 0], [0.14, 0.015], [0, 0.07], [-0.12, 0.015]], 0.36, [0, 1.15, 0], 't1'),
    box([0.24, 0.045, 0.014], [0, 1.09, 0.112], STAINLESS, { r: 0.004 }),
    box([0.27, 0.13, 0.01], [0, 0.96, 0.112], '#3f464b', { r: 0.003 }),
    rod(0.009, 0.016, [0.1, 0.96, 0.118], STAINLESS, { turn: [90, 0, 0] }),
  ])),
  garden('garden-gate', 'Garden gate', 'picket wooden path front side pedestrian entrance fence outside', [1.12, 0.12, 1.212], { tints: [WOOD('#a98a60'), { name: 'Posts', tone: '#8b6d49' }] }, [
    ...sides((k) => [box([0.1, 1.2, 0.1], [k * 0.5, 0.6, 0], 't2', { r: 0.004 }), facet([[k * 0.5 - 0.06, 1.2, 0.06], [k * 0.5 + 0.06, 1.2, 0.06], [k * 0.5 + 0.06, 1.2, -0.06], [k * 0.5 - 0.06, 1.2, -0.06]], 0.024, 't2')]),
    ...[0.94, 0.98, 1, 1.01, 1, 0.98, 0.94].map((h, i) => cut([[-0.045, 0], [0.045, 0], [0.045, h - 0.05], [0, h], [-0.045, h - 0.05]], 0.02, [-0.375 + i * 0.125, 0.07, 0.012], 't1')),
    ...[0.24, 0.84].map((y) => box([0.86, 0.09, 0.03], [0, y, -0.015], 't1')),
    board([0.03, 0.08], [-0.38, 0.27, -0.015], [0.36, 0.81, -0.015], 't1'),
    ...[0.24, 0.84].map((y) => box([0.33, 0.03, 0.006], [-0.305, y, 0.026], IRON)),
    box([0.11, 0.03, 0.02], [0.42, 0.88, 0.03], IRON),
    rod(0.022, 0.03, [0.34, 0.88, 0.035], IRON, { turn: [90, 0, 0] }),
  ]),
  garden('driveway-gates-wood', 'Driveway gates, wooden', 'pair double drive entrance electric automatic boarded swept top car vehicle posts outside', [3.6, 0.17, 1.82], { tints: [WOOD('#a0764a'), { name: 'Posts', tone: '#7d5d3c' }] }, [
    ...sides((k) => {
      // from the post the top comes down in a curve to where the two meet
      const top = (x: number) => 1.46 + 0.32 * (1 - Math.sqrt(1 - (x / 1.62) ** 2) ** 1)
      const run = [0.02, 0.4, 0.8, 1.1, 1.35, 1.5, 1.62]
      return [
        box([0.17, 1.82, 0.17], [k * 1.715, 0.91, 0], 't2', { r: 0.006 }),
        cut([[k * 0.02, 0.09], [k * 1.62, 0.09], ...[...run].reverse().map((x): P2 => [k * x, top(x) - 0.02])], 0.022, [0, 0, 0], 't1'),
        cut([...run.map((x): P2 => [k * x, top(x) - 0.1]), ...[...run].reverse().map((x): P2 => [k * x, top(x)])], 0.055, [0, 0, 0], 't1'),
        ...[0.065, 1.575].map((x) => box([0.09, top(x) - 0.13, 0.055], [k * x, 0.05 + top(x) / 2, 0], 't1')),
        ...[0.14, 0.78].map((y) => box([1.42, 0.12, 0.05], [k * 0.82, y, 0], 't1')),
        ...Array.from({ length: 8 }, (_, i) => 0.268 + i * 0.158).map((x) => box([0.008, top(x) - 0.2, 0.026], [k * x, 0.05 + top(x) / 2, 0], SHADE)),
        ...[0.14, 0.78].map((y) => box([0.5, 0.04, 0.008], [k * 1.38, y, 0.03], IRON)),
        box([0.05, 0.13, 0.03], [k * 0.07, 0.96, 0.035], IRON, { r: 0.005 }),
      ]
    }),
  ]),
  garden('driveway-gates-metal', 'Driveway gates, metal', 'pair double drive entrance electric automatic iron steel railings estate car vehicle outside', [3.57, 0.13, 1.965], { tints: [{ name: 'Metal', tone: '#26292c' }] }, [
    ...sides((k) => {
      const top = (x: number) => 1.42 + 0.36 * Math.sin((x / 1.62) * (Math.PI / 2)) ** 3
      return [
        box([0.12, 1.86, 0.12], [k * 1.72, 0.93, 0], 't1', { r: 0.004 }),
        ball([0.13, 0.13, 0.13], [k * 1.72, 1.9, 0], 't1'),
        box([1.58, 0.045, 0.03], [k * 0.83, 0.12, 0], 't1'),
        rod(0.018, 0.08, [k * 1.645, 0.3, 0], 't1', row(2, 0, 1.1)),
        box([1.58, 0.035, 0.03], [k * 0.83, 0.66, 0], 't1'),
        ...[0.05, 1.61].map((x) => box([0.04, top(x) - 0.06, 0.04], [k * x, 0.04 + top(x) / 2, 0], 't1')),
        ...[[0.05, 0.6], [0.6, 1.1], [1.1, 1.61]].map(([a, b]) => board([0.03, 0.035], [k * a, top(a) - 0.02, 0], [k * b, top(b) - 0.02, 0], 't1')),
        ...Array.from({ length: 8 }, (_, i) => 0.223 + i * 0.173).flatMap((x): Shape[] => [wire(0.02, [k * x, 0.09, 0], [k * x, top(x) + 0.11, 0], 't1'), rod(0.02, 0.09, [k * x, top(x) + 0.15, 0], 't1', { top: 0 })]),
        wire(0.018, [k * 0.31, 0.13, 0], [k * 0.31, 0.65, 0], 't1', row(7, k * 0.173)),
      ]
    }),
  ]),
  garden('dog-kennel', 'Dog kennel', 'house pet wooden run outside', [0.982, 1.102, 0.95], { tints: [{ name: 'Walls', tone: '#a8794c' }, { name: 'Roof', tone: '#6b3f36' }] }, [
    ...hut(0.8, 0.95, 0.62, 0.92, 't1', SHADE, 't2', 0.07),
    cut([[-0.2, 0], [0.2, 0], [0.2, 0.28], ...arc(0, 0.28, 0.2, 20, 160, 6), [-0.2, 0.28]], 0.012, [0, 0.1, 0.476], WHITE),
    cut([[-0.165, 0], [0.165, 0], [0.165, 0.28], ...arc(0, 0.28, 0.165, 20, 160, 6), [-0.165, 0.28]], 0.02, [0, 0.12, 0.476], '#1d1916'),
  ]),
  garden('chicken-house', 'Chicken house with a run', 'coop hens hen ark poultry eggs nest wire outside', [2.035, 1.434, 1.225], { solid: true, tints: [WOOD('#a8794c'), { name: 'Roof', tone: FELT }] }, moved([0.012, 0, -0.209], [
    box([0.05, 0.84, 0.05], [-0.98, 0.42, 0.42], 't1', row(2, 0, 0, -0.84)),
    box([0.05, 0.83, 0.05], [-0.12, 0.415, 0.42], 't1', four(1.1, -0.84)),
    // the house, up on its legs
    side([[-0.42, 0.42], [0.42, 0.42], [0.42, 0.86], [0, 1.2], [-0.42, 0.86]], 0.84, [-0.55, 0, 0], 't1'),
    box([0.848, 0.01, 0.846], [-0.55, 0.52, 0], SHADE, row(4, 0, 0.1)),
    box([0.34, 0.34, 0.02], [-0.7, 0.66, 0.43], 't1', { r: 0.004 }),
    box([0.26, 0.26, 0.026], [-0.7, 0.66, 0.43], '#2b241e'),
    box([0.012, 0.26, 0.032], [-0.75, 0.66, 0.43], STAINLESS, row(2, 0.1)),
    box([0.24, 0.3, 0.02], [-0.32, 0.62, 0.43], '#3a3029'),
    facet([[-0.42, 0.47, 0.44], [-0.22, 0.47, 0.44], [-0.22, 0.02, 0.92], [-0.42, 0.02, 0.92]], 0.016, 't1'),
    box([0.206, 0.014, 0.02], [-0.32, 0.4, 0.5265], SHADE, row(4, 0, -0.09, 0.096)),
    ...sides((k) => [facet([[-1.03, 0.79, k * 0.5], [-0.07, 0.79, k * 0.5], [-0.07, 1.215, 0], [-1.03, 1.215, 0]], 0.025, 't2')]),
    // the run, of wire on a frame
    box([1.12, 0.05, 0.05], [0.44, 0.045, 0.42], 't1', { again: [{ n: 2, by: [0, 0.77, 0] }, { n: 2, by: [0, 0, -0.84] }] }),
    box([0.05, 0.05, 0.8], [0.98, 0.045, 0], 't1', row(2, 0, 0.77)),
    ...sides((k) => [board([0.05, 0.04], [0.98, 0.83, k * 0.42], [0.98, 1.17, 0.01 * k], 't1')]),
    box([1.1, 0.05, 0.05], [0.45, 1.17, 0], 't1'),
    wire(0.008, [0.032, 0.06, 0.42], [0.032, 0.81, 0.42], STEEL, { again: [{ n: 6, by: [0.153, 0, 0] }, { n: 2, by: [0, 0, -0.84] }] }),
    ...sides((k) => [wire(0.008, [0.032, 0.82, k * 0.42], [0.032, 1.165, k * 0.02], STEEL, row(6, 0.153))]),
    wire(0.008, [0.98, 0.24, 0.41], [0.98, 0.24, -0.41], STEEL, row(3, 0, 0.2)),
    // one of those that live in it
    box([0.12, 0.17, 0.26], [0.42, 0.2, 0.05], '#9a5a36', { r: 0.05, turn: [-14, 60, 0] }),
    box([0.08, 0.16, 0.08], [0.52, 0.32, 0.105], '#a3623c', { r: 0.03, turn: [0, 60, 0] }),
    box([0.02, 0.05, 0.07], [0.52, 0.42, 0.105], RED, { r: 0.008, turn: [0, 60, 0] }),
    box([0.018, 0.02, 0.05], [0.565, 0.355, 0.131], '#d8a23c', { r: 0.006, turn: [12, 60, 0] }),
    bar(0.03, [0.35, 0.24, 0.01], [0.24, 0.38, -0.05], '#5b3a28', { top: 0.05 }),
    wire(0.016, [0.43, 0, 0.03], [0.43, 0.17, 0.04], '#d8a23c', row(2, 0.02, 0, 0.06)),
  ])),
  garden('rabbit-hutch', 'Rabbit hutch, two floors', 'guinea pig pet cage wooden wire run outside', [1.3, 0.622, 1.087], { solid: true, tints: [WOOD('#a8794c'), { name: 'Roof', tone: FELT }], above: [square(1.3, 0.62), square(1.17, 0.46), square(0.01, 0.46), ...Array.from({ length: 5 }, (_, i) => square(0.006, 0.46, 0.1 + i * 0.1))] }, [
    box([1.2, 0.87, 0.02], [0, 0.556, -0.24], 't1'),
    side([[-0.23, 0.12], [0.23, 0.12], [0.23, 1.052], [-0.23, 0.996]], 0.02, [-0.59, 0, 0], 't1', row(3, 0.59)),
    box([1.18, 0.13, 0.02], [0, 0.98, 0.232], 't1'),
    ...[0.13, 0.53, 0.93].map((y) => box([1.17, 0.02, 0.46], [0, y, 0], y > 0.9 ? 't1' : '#c9ad74')),
    box([0.05, 1, 0.05], [-0.585, 0.5, 0.235], 't1', { again: [{ n: 2, by: [1.17, 0, 0] }] }),
    box([0.05, 0.94, 0.05], [-0.585, 0.47, -0.235], 't1', row(2, 1.17)),
    box([1.12, 0.05, 0.03], [0, 0.13, 0.245], 't1', row(3, 0, 0.4)),
    // on each floor a door with wire in it, and one of boards
    ...[0.155, 0.555].flatMap((y, i): Shape[] => {
      const [x, o] = i ? [-0.195, 0.365] : [0.195, -0.365]
      return [
        box([0.72, 0.04, 0.026], [x, y + 0.025, 0.247], 't1', row(2, 0, 0.3)),
        box([0.04, 0.34, 0.026], [x - 0.34, y + 0.175, 0.247], 't1', row(2, 0.68)),
        wire(0.006, [x - 0.27, y + 0.04, 0.247], [x - 0.27, y + 0.31, 0.247], STAINLESS, row(7, 0.09)),
        wire(0.006, [x - 0.33, y + 0.13, 0.247], [x + 0.33, y + 0.13, 0.247], STAINLESS, row(2, 0, 0.09)),
        box([0.38, 0.34, 0.024], [o, y + 0.175, 0.247], 't1', { r: 0.003 }),
        box([0.006, 0.33, 0.026], [o - 0.095, y + 0.175, 0.248], SHADE, row(3, 0.095)),
        box([0.03, 0.05, 0.016], [o - Math.sign(o) * 0.15, y + 0.175, 0.266], IRON),
      ]
    }),
    facet([[-0.65, 1.075, 0.31], [0.65, 1.075, 0.31], [0.65, 1, -0.31], [-0.65, 1, -0.31]], 0.024, 't2'),
    box([0.13, 0.12, 0.2], [0.1, 0.2, 0.02], '#d8d2c8', { r: 0.05, turn: [0, 65, 0] }),
    box([0.09, 0.09, 0.09], [0.196, 0.244, 0.064], '#d8d2c8', { r: 0.034, turn: [0, 65, 0] }),
    ...[-0.012, 0.024].map((q) => board([0.024, 0.018], [0.182 + q, 0.258, 0.068 - q], [0.148 + q, 0.382, 0.063 - q], '#cbbfb2', { r: 0.008 })),
  ]),
  garden('football-goal', 'Football goal, 12 x 6 ft', 'soccer net posts five a side children garden pitch outside', [3.73, 1.257, 1.865], { tints: [{ name: 'Posts', tone: WHITE }], above: [square(3.72, 0.06, 0, 0.6), square(3.62, 1.18, 0, -0.02)] }, moved([0, 0, -0.007], [
    ...sides((k) => [
      rod(0.035, 1.83, [k * 1.83, 0.915, 0.6], 't1'),
      bar(0.022, [k * 1.83, 1.81, 0.6], [k * 1.83, 1.81, 0.05], 't1'),
      bar(0.022, [k * 1.83, 1.81, 0.05], [k * 1.83, 0.025, -0.6], 't1'),
      bar(0.022, [k * 1.83, 0.025, 0.6], [k * 1.83, 0.025, -0.6], 't1'),
      // threads of the net, down and across, as far as the slope at the back of it
      ...[0.33, 0.05, -0.22].map((z) => wire(0.006, [k * 1.83, 0.03, z], [k * 1.83, Math.min(1.8, 1.81 - (0.05 - z) * 2.746), z], '#c9ced1')),
      ...[0.45, 0.9, 1.35].map((y) => wire(0.006, [k * 1.83, y, 0.58], [k * 1.83, y, (y - 1.673) / 2.746], '#c9ced1')),
    ]),
    bar(0.035, [-1.86, 1.83, 0.6], [1.86, 1.83, 0.6], 't1'),
    bar(0.022, [-1.83, 0.025, -0.6], [1.83, 0.025, -0.6], 't1'),
    bar(0.012, [-1.83, 1.81, 0.05], [1.83, 1.81, 0.05], 't1'),
    wire(0.006, [-1.464, 0.03, -0.6], [-1.464, 1.81, 0.05], '#c9ced1', row(9, 0.366)),
    wire(0.006, [-1.464, 1.81, 0.59], [-1.464, 1.81, 0.05], '#c9ced1', row(9, 0.366)),
    wire(0.006, [-1.82, 0.36, -0.478], [1.82, 0.36, -0.478], '#c9ced1', row(4, 0, 0.35, 0.1275)),
    wire(0.006, [-1.82, 1.81, 0.32], [1.82, 1.81, 0.32], '#c9ced1'),
  ])),
])
