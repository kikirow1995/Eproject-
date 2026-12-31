// Benches, tools, ladders and lifts for a workshop, and what stands about on a building site.

import type { LibThing } from '../library'
import type { P2, Shape, V3 } from '../look3'
import { arc, bow, flat, holed, oval, side, square } from './outlines'
import { bar, board, facet, moved, rounded, wire } from './struts'
import { BIRCH, BLACK, BRASS, CHARCOAL, CHROME, GREEN, GREY_PAINT, IRON, LIGHT_GREY, PINE, RED, RUBBER, STAINLESS, STEEL, WHITE, YELLOW } from './tones'
import { DRUM, laden } from './warehouse'
import { box, cut, family, four, lathe, rod, row } from './write'

const bench = family('item', 'Workshop', 'WKB')
const tool = family('item', 'Workshop', 'TLS')
const ladder = family('item', 'Workshop', 'LDR')
const lift = family('item', 'Workshop', 'LFT')
const site = family('item', 'Building site', 'SIT')
// what plugs in is equipment, to be tested
const plugged = family('asset', 'Tools', 'APP')

/** What stands to both sides of the middle. */
const sides = (one: (k: number) => Shape[]): Shape[] => [-1, 1].flatMap(one)
/** A wheel with its hub, on an axle that goes across. */
const wheel = (r: number, broad: number, at: V3, more?: { again: Shape['again'] }): Shape[] => [rod(r, broad, at, RUBBER, { turn: [0, 0, 90], ...more }), rod(r * 0.4, broad + 0.006, at, '#c9c6bd', { turn: [0, 0, 90], ...more })]
/** Castors at four corners, with what holds them: so far out across and in depth. */
const castors = (r: number, x: number, z: number, up = r * 2.2): Shape[] => [rod(r, r * 0.5, [-x, r, z], RUBBER, { turn: [0, 0, 90], ...four(x * 2, -z * 2) }), box([r * 0.9, up - r, r], [-x, (up + r) / 2, z], STEEL, four(x * 2, -z * 2))]

/** A vice, its jaws to the front, with the middle of its foot at a place. */
const vice = ([x, y, z]: V3, tone = '#3a6a9a'): Shape[] => moved([x, y, z], [
  box([0.15, 0.022, 0.16], [0, 0.011, -0.02], tone, { r: 0.006 }),
  rod(0.05, 0.04, [0, 0.04, -0.02], tone),
  box([0.075, 0.055, 0.2], [0, 0.085, 0], tone, { r: 0.01 }),
  box([0.14, 0.075, 0.05], [0, 0.135, -0.02], tone, { r: 0.012 }),
  box([0.14, 0.075, 0.045], [0, 0.135, 0.062], tone, { r: 0.012 }),
  box([0.13, 0.03, 0.02], [0, 0.163, 0.008], STEEL),
  box([0.13, 0.03, 0.012], [0, 0.163, 0.037], STEEL),
  box([0.05, 0.045, 0.1], [0, 0.085, 0.12], tone, { r: 0.008 }),
  rod(0.013, 0.06, [0, 0.085, 0.19], STEEL, { turn: [90, 0, 0] }),
  rod(0.02, 0.022, [0, 0.085, 0.212], STEEL, { turn: [90, 0, 0] }),
  rod(0.006, 0.2, [0.03, 0.085, 0.212], STEEL, { turn: [0, 0, 90] }),
  box([0.014, 0.018, 0.018], [-0.07, 0.085, 0.212], STEEL, { r: 0.004, ...row(2, 0.2) }),
])

/** Steps that fold, with so many treads: they get narrower as they go up. */
const steps = (n: number, size: V3, by: number): LibThing => {
  const [rise, high] = [0.236, n * 0.236]
  const [half, out] = [0.2 + n * 0.0125, n * 0.075]
  // how far out from the middle, and how far to the front, at a height
  const x = (y: number) => half - (half - 0.18) * (y / high)
  const z = (y: number) => out * (1 - y / high)
  return ladder(`step-ladder-${n}`, `Step ladder, ${n} treads`, 'steps folding stepladder pair of fibreglass aluminium electrician decorating swingback', size, { tints: [{ name: 'Frame', tone: YELLOW }, { name: 'Treads', tone: STAINLESS }] }, moved([0, 0, by], [
    ...sides((k) => [
      board([0.026, 0.07], [k * x(0), 0.013, z(0)], [k * x(high), high - 0.02, 0], 't1'),
      board([0.024, 0.035], [k * (x(0) - 0.03), 0.013, -out * 0.86], [k * (x(high) - 0.03), high - 0.05, -0.05], 't1'),
      box([0.05, 0.034, 0.1], [k * x(0.02), 0.017, z(0.02)], RUBBER),
      box([0.04, 0.034, 0.058], [k * (x(0.02) - 0.03), 0.017, -out * 0.86 + 0.004], RUBBER),
      board([0.008, 0.014], [k * (x(high * 0.42) - 0.013), high * 0.42, z(high * 0.42)], [k * (x(high * 0.42) - 0.036), high * 0.42, -out * 0.86 * 0.6], STEEL),
    ]),
    ...Array.from({ length: n - 1 }, (_, i) => (i + 1) * rise).map((y) => box([x(y) * 2 - 0.02, 0.026, 0.085], [0, y, z(y)], 't2')),
    box([0.4, 0.03, 0.2], [0, high - 0.015, -0.01], '#c2452f', { r: 0.008 }),
    ...[0.22, 0.6].map((p) => box([(x(high * p) - 0.03) * 2, 0.028, 0.02], [0, high * p, -out * 0.86 * (1 - p) - 0.05 * p], 't1')),
  ]))
}

/** Scaffolding of tube, two metres to a lift and 2.1 from post to post: the first bay has posts at both ends and is shut on the left, the next one starts where the one before it ends, and the last is shut on the right. */
const scaffold = (which: 'first' | 'next' | 'last'): LibThing => {
  const [end, edge] = [1.05, 1.163]
  // from where to where its boards and rails go
  const from = which === 'first' ? -edge : edge - 2.1
  const [w, mid] = [edge - from, (edge + from) / 2]
  const posts = (x: number): Shape[] => [
    rod(0.024, 5.064, [x, 2.568, 0.6], 't1', row(2, 0, 0, -1.2)),
    box([0.226, 0.038, 0.45], [x, 0.019, 0.6], '#a98352', row(2, 0, 0, -1.2)),
    // what the boards lie on, and the clips where tubes cross
    rod(0.024, 1.5, [x + 0.05, 1.95, 0], 't1', { turn: [90, 0, 0], ...row(2, 0, 2) }),
    box([0.1, 0.075, 0.09], [x + 0.02, 1.9, 0.62], '#7b8286', { r: 0.012, again: [{ n: 2, by: [0, 2, 0] }, { n: 2, by: [0, 0, -1.24] }] }),
  ]
  const shut = which === 'first' ? -1 : 1
  return ladder(`scaffold-${which}`, `Scaffold, ${which} bay`, 'tube and fittings boards house outside building site independent two lifts 2.1 m scaffolding', [w, 1.65, 5.1], { tints: [{ name: 'Tubes', tone: '#9ea5a9' }, { name: 'Boards', tone: '#c4a06a' }] }, moved([-mid, 0, 0], [
    ...(which === 'first' ? posts(-end) : []),
    ...posts(end),
    rod(0.024, w, [mid, 1.9, 0.648], 't1', { turn: [0, 0, 90], again: [{ n: 2, by: [0, 2, 0] }, { n: 2, by: [0, 0, -1.296] }] }),
    rod(0.024, 1.5, [0, 1.95, 0], 't1', { turn: [90, 0, 0], ...row(2, 0, 2) }),
    // five boards to a lift, with a band of steel round their ends
    box([w - 0.006, 0.038, 0.225], [mid, 1.993, 0.47], 't2', { again: [{ n: 5, by: [0, 0, -0.232] }, { n: 2, by: [0, 2, 0] }] }),
    box([0.03, 0.042, 1.156], [from + 0.015, 1.993, 0.006], '#8a9094', { again: [{ n: 2, by: [w - 0.03, 0, 0] }, { n: 2, by: [0, 2, 0] }] }),
    // rails and a toe board in front, and at the end that is shut
    rod(0.024, w, [mid, 2.5, 0.648], 't1', { turn: [0, 0, 90], again: [{ n: 2, by: [0, 0.5, 0] }, { n: 2, by: [0, 2, 0] }] }),
    box([w - 0.004, 0.2, 0.036], [mid, 2.114, 0.556], 't2', row(2, 0, 2)),
    bar(0.024, [end - 0.05, 0.3, 0.693], [from + 0.05, 3.92, 0.693], 't1'),
    box([0.12, 0.075, 0.12], [end - 0.035, 0.36, 0.645], '#7b8286', { r: 0.012 }),
    ...(which === 'next' ? [] : [
      rod(0.024, 1.4, [shut * (end + 0.05), 2.5, 0], 't1', { turn: [90, 0, 0], again: [{ n: 2, by: [0, 0.5, 0] }, { n: 2, by: [0, 2, 0] }] }),
      box([0.036, 0.2, 1.07], [shut * (end - 0.045), 2.114, 0], 't2', row(2, 0, 2)),
    ]),
  ]))
}
/** The outline of half a tyre, from the rim of its wheel over its wall to its tread and down the other side. */
const TYRE: P2[] = [[0.2, -0.098], [0.264, -0.103], [0.304, -0.08], [0.311, -0.068], [0.311, 0.068], [0.304, 0.08], [0.264, 0.103], [0.2, 0.098]]
/** The line of a curtain in folds, a little to the front of it or to the back. */
const folds = (by: number): P2[] => Array.from({ length: 12 }, (_, i): P2 => [-0.88 + (i * 1.76) / 11, (i % 2 ? 0.03 : -0.03) + by])
/** A cone that starts so high, with a band of white round it. */
const cone = (y: number): Shape[] => [lathe([[0.165, y + 0.035], [0.12, y + 0.24], [0.04, y + 0.75], [0.024, y + 0.75], [0.03, y + 0.6], [0, y + 0.6]], '#e2571e'), lathe([[0.1185, y + 0.252], [0.1215, y + 0.254], [0.0785, y + 0.527], [0.0755, y + 0.525]], '#eceae4')]
/** A triangle for a sign, with its corners rounded off: so far from its middle to each side of its foot. */
const rounder = (a: number): P2[] => [[0, a * 1.15], [-a, -a * 0.577], [a, -a * 0.577]].flatMap(([x, y], i) => arc(x * 0.86, y * 0.86, a * 0.12, 30 + i * 120, 150 + i * 120, 4))
/** Bricks or blocks in a pack on a pallet, so big, with so many across, up and deep: the joints are thin plates that go right through. */
const pack = ([w, h, d]: V3, [nx, ny, nz]: V3, joint: string): Shape[] => [
  box([w, h, d], [0, 0.15 + h / 2, 0], 't1'),
  box([w + 0.003, 0.005, d + 0.003], [0, 0.15 + h / ny, 0], joint, row(ny - 1, 0, h / ny)),
  box([0.005, h + 0.003, d + 0.003], [w / nx - w / 2, 0.15 + h / 2, 0], joint, row(nx - 1, w / nx)),
  box([w + 0.003, h + 0.003, 0.005], [0, 0.15 + h / 2, d / nz - d / 2], joint, nz > 2 ? row(nz - 1, 0, 0, d / nz) : {}),
]
const BENCH = [{ name: 'Frame', tone: '#4a6b8a' }, { name: 'Top', tone: BIRCH }]
const workbench: Shape[] = [
  box([1.5, 0.045, 0.7], [0, 0.8775, 0], 't2', { r: 0.004 }),
  box([0.06, 0.856, 0.06], [-0.7, 0.428, 0.29], 't1', four(1.4, -0.58)),
  box([1.34, 0.08, 0.03], [0, 0.81, 0.295], 't1', row(2, 0, 0, -0.59)),
  box([0.03, 0.06, 0.52], [-0.7, 0.82, 0], 't1', row(2, 1.4)),
  box([1.42, 0.03, 0.56], [0, 0.2, 0], '#8b9196'),
  // two drawers hung under the top on the left
  box([0.46, 0.3, 0.54], [-0.42, 0.62, 0.02], 't1'),
  box([0.43, 0.13, 0.014], [-0.42, 0.695, 0.297], LIGHT_GREY, { r: 0.004, ...row(2, 0, -0.145) }),
  box([0.2, 0.014, 0.022], [-0.42, 0.725, 0.312], IRON, row(2, 0, -0.145)),
  // below: a tool box, a tin and a crate
  box([0.4, 0.2, 0.24], [0.36, 0.315, 0.04], '#b0402f', { r: 0.015, turn: [0, 8, 0] }),
  box([0.24, 0.02, 0.03], [0.36, 0.42, 0.04], IRON, { r: 0.008, turn: [0, 8, 0] }),
  rod(0.085, 0.2, [0.02, 0.315, 0.06], STEEL),
  rod(0.087, 0.12, [0.02, 0.305, 0.06], '#e0ddd2'),
  box([0.5, 0.16, 0.36], [-0.4, 0.295, 0], '#c59b5f', { r: 0.006 }),
]

export const WORKSHOP: LibThing[] = rounded([
  bench('workbench', 'Workbench', 'work bench garage shed metal steel frame table drawers engineer', [1.5, 0.7, 0.9], { top: true, solid: true, tints: BENCH }, workbench),
  bench('workbench-vice', 'Workbench with a vice', 'work bench garage shed metal steel frame table drawers engineer', [1.5, 0.813, 1.078], { top: true, solid: true, tints: BENCH }, moved([0, 0, -0.057], [
    ...workbench,
    ...vice([0.46, 0.9, 0.24]),
  ])),
  bench('workbench-wood', 'Workbench, wooden', 'work bench joiner carpenter woodwork beech shed garage hand made vice', [1.6, 0.78, 0.885], { top: true, solid: true, tints: [{ name: 'Wood', tone: '#c89f68' }] }, moved([0, 0, -0.04], [
    box([1.6, 0.075, 0.6], [0, 0.8425, -0.02], 't1', { r: 0.006 }),
    box([1.6, 0.03, 0.03], [0, 0.865, -0.335], 't1'),
    box([0.1, 0.806, 0.1], [-0.62, 0.403, 0.2], 't1', four(1.24, -0.44)),
    box([0.08, 0.1, 0.4], [-0.62, 0.14, -0.02], 't1', row(2, 1.24)),
    box([1.2, 0.12, 0.04], [0, 0.22, -0.02], 't1'),
    box([1.16, 0.03, 0.36], [0, 0.29, -0.02], '#b98f59'),
    // a wooden vice in front, with its screw and its bar
    box([0.42, 0.15, 0.06], [-0.48, 0.79, 0.32], '#b98f59', { r: 0.008 }),
    rod(0.024, 0.09, [-0.48, 0.77, 0.385], STEEL, { turn: [90, 0, 0] }),
    rod(0.011, 0.3, [-0.44, 0.77, 0.415], '#b98f59', { turn: [0, 0, 90] }),
    rod(0.011, 0.075, [-0.62, 0.79, 0.25], STEEL, { turn: [90, 0, 0], ...row(2, 0.28) }),
    rod(0.012, 0.006, [0.02, 0.8815, 0.2], '#6b5233', row(7, 0.11)),
    // a plane and some wood on the shelf
    box([0.9, 0.045, 0.09], [0.05, 0.3275, 0], PINE, { again: [{ n: 2, by: [0.03, 0, -0.1] }, { n: 2, by: [-0.02, 0.047, 0.01] }] }),
  ])),
  tool('tool-chest', 'Tool chest on wheels', 'roller cabinet cab drawers mechanic garage trolley box spanners', [0.716, 0.466, 1.34], { top: true, solid: true, tints: [{ name: 'Cabinet', tone: '#b3261e' }, { name: 'Handles', tone: '#c9ced1' }] }, moved([-0.023, 0, -0.008], [
    ...castors(0.0625, 0.27, 0.16, 0.15),
    box([0.66, 0.72, 0.44], [0, 0.51, 0], 't1', { r: 0.008 }),
    box([0.67, 0.025, 0.45], [0, 0.88, 0], IRON, { r: 0.006 }),
    ...([[0.79, 0.09], [0.692, 0.09], [0.594, 0.09], [0.462, 0.16], [0.264, 0.22]] as const).flatMap(([y, h]): Shape[] => [box([0.61, h, 0.014], [0, y, 0.222], 't1', { r: 0.004 }), box([0.6, 0.02, 0.018], [0, y + h / 2 - 0.014, 0.232], 't2', { r: 0.004 })]),
    // the smaller one that is stood on it, with its lid
    box([0.62, 0.36, 0.36], [0, 1.075, -0.03], 't1', { r: 0.008 }),
    box([0.63, 0.085, 0.37], [0, 1.298, -0.03], 't1', { r: 0.014 }),
    box([0.284, 0.075, 0.014], [-0.147, 1.2, 0.152], 't1', { r: 0.004, ...row(2, 0.294) }),
    box([0.276, 0.016, 0.018], [-0.147, 1.227, 0.161], 't2', { r: 0.004, ...row(2, 0.294) }),
    ...[1.115, 1.015].map((y) => box([0.578, 0.088, 0.014], [0, y, 0.152], 't1', { r: 0.004 })),
    ...[1.148, 1.048].map((y) => box([0.57, 0.018, 0.018], [0, y, 0.161], 't2', { r: 0.004 })),
    box([0.1, 0.03, 0.012], [0, 0.94, 0.152], IRON),
    // what it is pushed by
    board([0.022, 0.022], [0.37, 0.79, 0.14], [0.37, 0.79, -0.14], 't2', { r: 0.008 }),
    board([0.018, 0.018], [0.33, 0.79, 0.125], [0.365, 0.79, 0.125], 't2', row(2, 0, 0, -0.25)),
  ])),
  tool('tool-board', 'Tool board', 'pegboard peg wall garage shed tools hammer saw spanners screwdrivers pliers rack hooks', [1.2, 0.088, 0.8], { stands: 'wall', h: 1.05, tints: [{ name: 'Board', tone: '#d8d3c6' }] }, [
    box([1.2, 0.8, 0.018], [0, 0.4, -0.036], 't1', { r: 0.004 }),
    // a saw
    cut([[-0.54, 0.69], [-0.12, 0.6], [-0.12, 0.575], [-0.54, 0.54]], 0.004, [0, 0, -0.014], '#b9bfc3'),
    cut(holed([[-0.57, 0.7], [-0.47, 0.71], [-0.46, 0.63], [-0.49, 0.54], [-0.56, 0.52], [-0.58, 0.6]], oval(0.024, 0.045, 6, -0.52, 0.61)), 0.022, [0, 0, -0.014], '#8a5a33'),
    // two hammers
    ...([[0.02, 0.66, 0.3, 0.11], [0.17, 0.66, 0.26, 0.09]] as const).flatMap(([x, y, h, w]): Shape[] => [box([0.022, h, 0.018], [x, y - h / 2, -0.01], '#c49a5f', { r: 0.006 }), box([w, 0.032, 0.03], [x + 0.008, y, -0.01], '#5a5f64', { r: 0.006 }), box([0.03, 0.036, 0.036], [x + 0.008 + w / 2, y, -0.01], '#6b7075', { r: 0.008 })]),
    // spanners, each a little bigger
    ...[0.12, 0.15, 0.185, 0.22].map((h, i) => {
      const [x, w] = [0.3 + i * 0.066, h * 0.075]
      return cut([[-w * 1.9, h * 0.05], [-w * 0.7, -h * 0.05], [0, h * 0.05], [w * 0.7, -h * 0.05], [w * 1.9, h * 0.05], [w * 0.8, h * 0.17], [w * 0.8, h * 0.86], [w * 1.3, h * 1.02], [-w * 1.3, h * 1.02], [-w * 0.8, h * 0.86], [-w * 0.8, h * 0.17]], 0.008, [x, 0.72 - h, -0.022], '#c3c9cc')
    }),
    // screwdrivers in a rail
    box([0.36, 0.02, 0.045], [-0.38, 0.41, -0.008], '#7c5b38'),
    ...[RED, YELLOW, RED, '#2f6aa8', YELLOW].flatMap((tone, i): Shape[] => [box([0.026, 0.095, 0.026], [-0.52 + i * 0.07, 0.47, -0.006], tone, { r: 0.009 }), wire(0.008, [-0.52 + i * 0.07, 0.41, -0.006], [-0.52 + i * 0.07, 0.3 - (i % 3) * 0.02, -0.006], STEEL)]),
    // pliers, tape on a hook and a level
    ...([[0.02, RED], [0.14, '#2f6aa8']] as const).flatMap(([x, tone]): Shape[] => [
      cut([[-0.006, 0.3], [0.006, 0.3], [0.03, 0.24], [0.026, 0.17], [0.014, 0.17], [0.013, 0.235], [0, 0.265], [-0.013, 0.235], [-0.014, 0.17], [-0.026, 0.17], [-0.03, 0.24]], 0.014, [x, 0, -0.018], tone),
      cut([[0, 0.288], [0.016, 0.31], [0.006, 0.363], [-0.006, 0.363], [-0.016, 0.31]], 0.016, [x, 0, -0.018], '#6b7075'),
    ]),
    ...['#2f6aa8', '#c23b2e'].map((tone, i) => rod(0.042, 0.03, [0.4, 0.31, -0.012 + i * 0.031], tone, { turn: [90, 0, 0] })),
    rod(0.02, 0.07, [0.4, 0.31, 0.008], '#e9e4d6', { turn: [90, 0, 0] }),
    box([0.08, 0.075, 0.04], [0.52, 0.32, -0.006], YELLOW, { r: 0.012 }),
    rod(0.022, 0.044, [0.52, 0.322, -0.006], IRON, { turn: [90, 0, 0] }),
    box([0.8, 0.05, 0.024], [0.02, 0.08, -0.014], YELLOW, { r: 0.004 }),
    box([0.05, 0.022, 0.028], [0.02, 0.088, -0.014], '#bfe08a', { r: 0.004 }),
    rod(0.014, 0.028, [-0.3, 0.08, -0.014], '#bfe08a', { turn: [90, 0, 0], ...row(2, 0.64) }),
  ]),
  bench('cupboard-steel', 'Steel cupboard', 'metal two doors tools stationery lockable workshop garage storage cabinet office', [0.9, 0.474, 1.8], { solid: true, tints: [{ name: 'Cupboard', tone: GREY_PAINT }, { name: 'Doors', tone: '#4a6b8a' }] }, moved([0, 0, -0.017], [
    box([0.9, 1.74, 0.44], [0, 0.93, 0], 't1', { r: 0.004 }),
    box([0.86, 0.06, 0.4], [0, 0.03, -0.01], IRON),
    ...sides((k) => [
      box([0.435, 1.66, 0.016], [k * 0.2205, 0.94, 0.223], 't2', { r: 0.004 }),
      box([0.16, 0.01, 0.004], [k * 0.23, 1.64, 0.2325], '#2f4559', row(4, 0, 0.026)),
      box([0.16, 0.01, 0.004], [k * 0.23, 0.2, 0.2325], '#2f4559', row(4, 0, 0.026)),
    ]),
    box([0.034, 0.13, 0.012], [0.032, 0.98, 0.236], CHROME, { r: 0.006 }),
    box([0.016, 0.1, 0.014], [0.032, 0.965, 0.247], IRON, { r: 0.005 }),
  ])),
  bench('cupboard-flammables', 'Flammables cupboard', 'hazardous coshh yellow metal chemical paint solvent store lockable workshop safety', [0.9, 0.462, 1.2], { solid: true, top: true, tints: [{ name: 'Paint', tone: '#e2b32b' }] }, moved([0, 0, -0.011], [
    box([0.9, 1.14, 0.44], [0, 0.63, 0], 't1', { r: 0.004 }),
    box([0.86, 0.06, 0.4], [0, 0.03, -0.01], IRON),
    ...sides((k) => [box([0.435, 1.06, 0.016], [k * 0.2205, 0.64, 0.223], 't1', { r: 0.004 }), box([0.14, 0.01, 0.004], [k * 0.23, 1.06, 0.2325], '#7d6014', row(3, 0, 0.026))]),
    box([0.034, 0.13, 0.012], [0.032, 0.62, 0.236], CHROME, { r: 0.006 }),
    // a flame in a red diamond on one door, and what it says below
    cut([[0, 0.13], [-0.13, 0], [0, -0.13], [0.13, 0]], 0.003, [-0.225, 0.76, 0.2325], '#c23b2e'),
    cut([[0, 0.104], [-0.104, 0], [0, -0.104], [0.104, 0]], 0.003, [-0.225, 0.76, 0.2345], WHITE),
    cut([[-0.036, -0.04], [0.036, -0.04], [0.046, 0], [0.026, 0.03], [0.018, 0.012], [0.004, 0.066], [-0.022, 0.024], [-0.03, 0.036], [-0.046, -0.004]], 0.003, [-0.225, 0.758, 0.2365], IRON),
    box([0.26, 0.09, 0.003], [-0.225, 0.52, 0.2325], WHITE),
    box([0.2, 0.012, 0.003], [-0.225, 0.54, 0.234], IRON, row(3, 0, -0.022)),
  ])),
  bench('saw-horse', 'Saw horse', 'trestle sawhorse timber wooden stand joiner carpenter sawing', [0.95, 0.594, 0.766], { tints: [{ name: 'Wood', tone: PINE }] }, moved([0, 0.006, 0], [
    box([0.95, 0.1, 0.05], [0, 0.71, 0], 't1', { r: 0.003 }),
    ...sides((k) => [
      ...sides((q) => [board([0.095, 0.034], [k * 0.4, 0, q * 0.27], [k * 0.333, 0.732, q * 0.003], 't1')]),
      cut([[-0.074, 0.5], [0.074, 0.5], [0.022, 0.66], [-0.022, 0.66]], 0.018, [k * 0.375, 0, 0], '#b98d57', { turn: [0, 90, 0] }),
      board([0.05, 0.03], [k * 0.387, 0.24, -0.166], [k * 0.387, 0.24, 0.166], 't1'),
    ]),
    box([0.76, 0.06, 0.03], [0, 0.25, 0], 't1'),
  ])),
  bench('vice', 'Bench vice', 'clamp metal engineer jaws workshop garage work holding', [0.214, 0.323, 0.178], { stands: 'top', tints: [{ name: 'Paint', tone: '#3a6a9a' }] }, moved([-0.03, 0, -0.062], vice([0, 0, 0], 't1'))),
  tool('tool-box', 'Tool box', 'toolbox metal cantilever carrying case hand tools spanners garage', [0.462, 0.209, 0.268], { stands: 'top', tints: [{ name: 'Paint', tone: '#b3261e' }] }, moved([0, 0, -0.003], [
    box([0.45, 0.1, 0.2], [0, 0.05, 0], 't1', { r: 0.006 }),
    ...sides((k) => [box([0.446, 0.045, 0.096], [0, 0.124, k * 0.05], 't1', { r: 0.005 }), box([0.442, 0.045, 0.092], [0, 0.171, k * 0.049], 't1', { r: 0.005 }), box([0.45, 0.012, 0.1], [0, 0.2, k * 0.051], 't1', { r: 0.004 })]),
    ...sides((k) => [box([0.012, 0.05, 0.012], [k * 0.16, 0.23, 0], STEEL), ...[-1, 1].map((q) => board([0.006, 0.012], [k * 0.228, 0.05, q * 0.02], [k * 0.228, 0.19, q * 0.07], STEEL))]),
    rod(0.011, 0.34, [0, 0.257, 0], IRON, { turn: [0, 0, 90] }),
    box([0.05, 0.03, 0.01], [0, 0.19, 0.103], STEEL),
  ])),
  tool('parts-cabinet', 'Small parts cabinet', 'drawers screws fixings storage organiser clear plastic garage workshop electrician bench', [0.42, 0.182, 0.5], { stands: 'top', tints: [{ name: 'Cabinet', tone: '#2f5f8f' }, { name: 'Drawers', tone: '#c8d3d8' }] }, moved([0, 0, -0.006], [
    box([0.42, 0.5, 0.17], [0, 0.25, 0], 't1', { r: 0.004 }),
    box([0.09, 0.068, 0.014], [-0.147, 0.452, 0.088], 't2', { r: 0.003, again: [{ n: 4, by: [0.098, 0, 0] }, { n: 4, by: [0, -0.0775, 0] }] }),
    box([0.188, 0.072, 0.014], [-0.098, 0.14, 0.088], 't2', { r: 0.003, again: [{ n: 2, by: [0.196, 0, 0] }, { n: 2, by: [0, -0.082, 0] }] }),
    // what is in some of them shows a little
    ...([['#b08d57', 0, 0], ['#8f979b', 2, 0], ['#c2bfb4', 1, 1], ['#7a6a55', 3, 1], ['#b08d57', 0, 2], ['#6b7075', 1, 2], ['#c2bfb4', 2, 3], ['#8f979b', 3, 3]] as const).map(([tone, i, j]) => box([0.074, 0.024, 0.003], [-0.147 + i * 0.098, 0.436 - j * 0.0775, 0.096], tone)),
    box([0.16, 0.024, 0.003], [-0.098, 0.12, 0.096], '#8f979b', row(2, 0.196)),
    box([0.16, 0.024, 0.003], [-0.098, 0.038, 0.096], '#6b7075', row(2, 0.196)),
  ])),
  steps(4, [0.548, 0.627, 0.944], -0.03),
  steps(6, [0.598, 0.906, 1.416], -0.041),
  steps(8, [0.648, 1.185, 1.888], -0.052),
  ladder('ladder-extension', 'Extension ladder', 'double section aluminium two part push up leaning roof gutter outside wall', [0.76, 1.264, 5.068], { tints: [{ name: 'Metal', tone: STAINLESS }] }, moved([0, 0, -0.033], [
    // it leans one out for every four up: the lower part against the wall, and the upper one in front of it
    ...sides((k) => [
      board([0.028, 0.07], [k * 0.2, 0.02, 0.62], [k * 0.2, 3.1, -0.15], 't1'),
      board([0.028, 0.065], [k * 0.168, 1.76, 0.257], [k * 0.168, 5.06, -0.568], 't1'),
      box([0.04, 0.05, 0.09], [k * 0.2, 0.025, 0.62], RUBBER, { r: 0.008 }),
      box([0.05, 0.08, 0.1], [k * 0.186, 3.02, -0.1], IRON, { r: 0.008 }),
      box([0.05, 0.08, 0.1], [k * 0.186, 1.84, 0.19], IRON, { r: 0.008 }),
    ]),
    box([0.76, 0.05, 0.07], [0, 0.06, 0.612], 't1', { r: 0.01 }),
    box([0.4, 0.03, 0.03], [0, 0.31, 0.548], 't1', { r: 0.006, ...row(11, 0, 0.25, -0.0625) }),
    box([0.336, 0.03, 0.03], [0, 1.95, 0.21], 't1', { r: 0.006, ...row(12, 0, 0.25, -0.0625) }),
  ])),
  ladder('ladder-brackets', 'Ladder on wall brackets', 'hung stored storage aluminium single hooks garage', [3.003, 0.15, 0.445], { stands: 'wall', h: 1.2, tints: [{ name: 'Metal', tone: STAINLESS }] }, moved([0.002, 0.005, -0.005], [
    box([3, 0.065, 0.026], [0, 0.38, 0.03], 't1', { r: 0.006, ...row(2, 0, -0.34) }),
    box([0.03, 0.31, 0.03], [-1.35, 0.21, 0.03], 't1', { r: 0.006, ...row(11, 0.27) }),
    box([0.05, 0.09, 0.065], [-1.478, 0.38, 0.03], RUBBER, { r: 0.008, ...row(2, 0, -0.34) }),
    ...sides((k) => [box([0.04, 0.3, 0.012], [k * 0.9, 0.29, -0.063], '#c2452f'), box([0.04, 0.02, 0.15], [k * 0.9, 0.335, 0.005], '#c2452f'), box([0.04, 0.06, 0.012], [k * 0.9, 0.355, 0.074], '#c2452f')]),
  ])),
  ladder('hop-up', 'Hop-up', 'folding step work platform decorating plastering low bench stool stand on', [0.9, 0.414, 0.505], { top: true, tints: [{ name: 'Metal', tone: STAINLESS }] }, moved([0, 0.002, 0], [
    box([0.9, 0.05, 0.36], [0, 0.475, 0], 't1', { r: 0.008 }),
    box([0.84, 0.006, 0.02], [0, 0.5, 0.13], '#6e757a', row(7, 0, 0, -0.0433)),
    ...sides((k) => [
      board([0.03, 0.04], [k * 0.42, 0, 0.18], [k * 0.38, 0.46, 0.15], 't1'),
      board([0.03, 0.04], [k * 0.42, 0, -0.18], [k * 0.38, 0.46, -0.15], 't1'),
      box([0.028, 0.035, 0.32], [k * 0.4, 0.2, 0], 't1'),
      box([0.056, 0.032, 0.054], [k * 0.42, 0.016, 0.18], RUBBER, row(2, 0, 0, -0.36)),
    ]),
  ])),
  ladder('podium', 'Podium steps', 'work platform guard rail gate low level access aluminium wheels', [1.056, 0.766, 2.2], { tints: [{ name: 'Metal', tone: STAINLESS }, { name: 'Trim', tone: YELLOW }] }, [
    ...sides((k) => [
      ...sides((q) => [bar(0.02, [k * 0.5, 0.15, q * 0.32], [k * 0.5, 2.2, q * 0.32], 't1')]),
      ...[1.72, 2.18].map((y) => board([0.032, 0.032], [k * 0.5, y, 0.32], [k * 0.5, y, -0.32], 't1', { r: 0.01 })),
      board([0.032, 0.032], [k * 0.5, 0.24, 0.32], [k * 0.5, 0.24, -0.32], 't1', { r: 0.01 }),
      board([0.024, 0.024], [k * 0.5, 0.26, 0.31], [k * 0.5, 1.16, -0.31], 't1', { r: 0.008 }),
    ]),
    ...[1.72, 2.18].map((y) => board([0.032, 0.032], [-0.5, y, -0.32], [0.5, y, -0.32], 't1', { r: 0.01 })),
    board([0.032, 0.032], [-0.5, 0.24, -0.32], [0.5, 0.24, -0.32], 't1', { r: 0.01 }),
    // the steps up to it in front, and the gate that shuts over them
    ...[0.24, 0.5, 0.76, 1.02].map((y) => box([1, 0.03, 0.06], [0, y, 0.32], 't1', { r: 0.006 })),
    ...[1.72, 2.12].map((y) => box([1, 0.035, 0.025], [0, y, 0.345], 't2', { r: 0.008 })),
    box([0.03, 0.42, 0.025], [-0.44, 1.92, 0.345], 't2', { r: 0.008, ...row(3, 0.44) }),
    box([0.96, 0.05, 0.6], [0, 1.23, 0], '#565c61'),
    box([1.02, 0.12, 0.02], [0, 1.31, -0.3], 't2'),
    ...sides((k) => [box([0.02, 0.12, 0.592], [k * 0.478, 1.31, 0], 't2')]),
    ...castors(0.0625, 0.5, 0.32, 0.17),
    ...sides((k) => [box([0.05, 0.12, 0.05], [k * 0.5, 0.2, 0.32], 't2', { r: 0.008, ...row(2, 0, 0, -0.64) })]),
  ]),
  ladder('scaffold-tower', 'Scaffold tower', 'mobile aluminium access alloy platform working height wheels guard rail', [1.851, 1.48, 3.36], { tints: [{ name: 'Metal', tone: STAINLESS }, { name: 'Trim', tone: YELLOW }] }, [
    ...sides((k) => [
      bar(0.025, [k * 0.9, 0.3, 0.65], [k * 0.9, 3.36, 0.65], 't1', row(2, 0, 0, -1.3)),
      box([0.035, 0.035, 1.3], [k * 0.9, 0.4, 0], 't1', { r: 0.008, ...row(6, 0, 0.5) }),
      box([0.035, 0.035, 1.3], [k * 0.9, 3.32, 0], 't1', { r: 0.008 }),
      // the ladder in each end of it
      bar(0.02, [k * 0.9, 0.4, 0.27], [k * 0.9, 3.32, 0.27], 't1'),
      box([0.03, 0.03, 0.38], [k * 0.9, 0.65, 0.46], 't1', { r: 0.008, ...row(5, 0, 0.5) }),
      ...wheel(0.09, 0.045, [k * 0.9, 0.09, 0.65], row(2, 0, 0, -1.3)),
      box([0.05, 0.16, 0.05], [k * 0.9, 0.23, 0.65], '#c2452f', { r: 0.01, ...row(2, 0, 0, -1.3) }),
      // slanted braces, one way in front and the other way behind
      bar(0.018, [-k * 0.9, 0.45, k * 0.69], [k * 0.9, 2.2, k * 0.69], 't1'),
      bar(0.018, [-0.9, 0.45, k * 0.61], [0.9, 0.45, k * 0.61], 't1'),
      ...[2.86, 3.3].map((y) => bar(0.018, [-0.9, y, k * 0.69], [0.9, y, k * 0.69], 't1')),
      box([1.78, 0.14, 0.022], [0, 2.52, k * 0.6], 't2'),
      box([0.022, 0.14, 1.18], [k * 0.86, 2.52, 0], 't2'),
      box([1.74, 0.05, 0.58], [0, 2.425, k * 0.3], '#a98352', { r: 0.004 }),
      box([1.76, 0.06, 0.03], [0, 2.424, k * 0.3 + 0.28], 't1', row(2, 0, 0, -0.56)),
    ]),
    // the way up through it
    box([0.56, 0.012, 0.44], [0.42, 2.452, 0.3], '#8f6b3f'),
    box([0.1, 0.01, 0.02], [0.24, 2.46, 0.3], IRON),
  ]),
  scaffold('first'),
  scaffold('next'),
  scaffold('last'),
  lift('car-lift-2', 'Car lift, two posts', 'ramp hoist garage mechanic mot vehicle workshop hydraulic arms', [3.5, 1.74, 2.8], { tints: [{ name: 'Paint', tone: '#2f5f9a' }, { name: 'Arms', tone: '#d9a72c' }] }, moved([-0.05, 0, 0], [
    box([2.7, 0.03, 0.34], [0, 0.015, 0], '#7b8286'),
    ...sides((k) => [
      box([0.5, 0.024, 0.54], [k * 1.45, 0.012, 0], 't1'),
      box([0.3, 2.76, 0.28], [k * 1.45, 1.4, 0], 't1', { r: 0.02 }),
      box([0.02, 2.5, 0.13], [k * 1.297, 1.42, 0], '#23272b'),
      box([0.32, 0.03, 0.3], [k * 1.45, 2.785, 0], IRON, { r: 0.006 }),
      // what goes up and down it, with an arm to the front and one to the back that slide out
      box([0.2, 0.62, 0.36], [k * 1.31, 0.4, 0], 't2', { r: 0.015 }),
      ...sides((q) => [
        board([0.11, 0.09], [k * 1.24, 0.16, q * 0.12], [k * 0.86, 0.16, q * 0.56], 't2'),
        board([0.08, 0.06], [k * 0.9, 0.16, q * 0.514], [k * 0.62, 0.16, q * 0.838], STAINLESS),
        rod(0.055, 0.05, [k * 0.64, 0.205, q * 0.815], RUBBER),
      ]),
    ]),
    // its motor, its tank and its switch on one of the posts, and the pipe between the two
    box([0.2, 0.34, 0.24], [1.7, 1.55, 0], '#3a3e42', { r: 0.02 }),
    rod(0.07, 0.2, [1.7, 1.82, 0], '#8b9196'),
    box([0.15, 0.24, 0.07], [1.48, 1.42, 0.17], LIGHT_GREY, { r: 0.01 }),
    rod(0.018, 0.02, [1.48, 1.48, 0.21], GREEN, { turn: [90, 0, 0] }),
    rod(0.018, 0.02, [1.48, 1.4, 0.21], RED, { turn: [90, 0, 0] }),
    bar(0.012, [1.62, 1.4, -0.12], [1.62, 0.04, -0.12], IRON),
  ])),
  lift('car-lift-4', 'Car lift, four posts', 'ramp hoist garage mechanic mot vehicle storage stacker drive on workshop', [3.322, 5.603, 2.22], { tints: [{ name: 'Paint', tone: '#2f5f9a' }, { name: 'Ramps', tone: '#8b9298' }], above: [2.25, -2.25].flatMap((z) => [square(2.7, 0.13, -0.06, z - 0.4), ...[-1.51, 1.39].flatMap((x) => [square(0.3, 0.3, x, z - 0.4), square(0.15, 0.15, x, z - 0.4)])]).concat([-0.78, 0.66].flatMap((x) => [square(0.5, 4.76, x, -0.4), square(0.48, 0.82, x, 2.39)]), [square(0.2, 0.2, 1.561, 1.85)]) }, moved([-0.061, 0, -0.402], [
    box([0.15, 2.18, 0.15], [-1.45, 1.11, 2.25], 't1', { r: 0.012, ...four(2.9, -4.5) }),
    box([0.3, 0.024, 0.3], [-1.45, 0.012, 2.25], 't1', four(2.9, -4.5)),
    box([0.17, 0.03, 0.17], [-1.45, 2.205, 2.25], IRON, four(2.9, -4.5)),
    box([0.24, 0.26, 0.2], [-1.45, 0.17, 2.25], 't1', { r: 0.012, ...four(2.9, -4.5) }),
    box([2.7, 0.13, 0.13], [0, 0.1, 2.25], 't1', row(2, 0, 0, -4.5)),
    ...sides((k) => [
      box([0.5, 0.07, 4.76], [k * 0.72, 0.2, 0], 't2'),
      box([0.02, 0.05, 4.7], [k * 0.72 - 0.25, 0.25, 0], '#5f666c', row(2, 0.5)),
      box([0.44, 0.005, 0.05], [k * 0.72, 0.2365, 2.1], '#6d757b', row(8, 0, 0, -0.6)),
      facet([[k * 0.72 - 0.24, 0.225, 2.38], [k * 0.72 + 0.24, 0.225, 2.38], [k * 0.72 + 0.24, 0.02, 3.2], [k * 0.72 - 0.24, 0.02, 3.2]], 0.022, 't2'),
      box([0.506, 0.12, 0.05], [k * 0.72, 0.28, -2.353], 't1'),
    ]),
    box([0.2, 0.3, 0.2], [1.622, 1.4, 2.25], '#3a3e42', { r: 0.02 }),
    rod(0.06, 0.16, [1.622, 1.63, 2.25], '#8b9196'),
    box([0.13, 0.22, 0.07], [1.45, 1.4, 2.36], LIGHT_GREY, { r: 0.01 }),
    rod(0.016, 0.02, [1.45, 1.45, 2.4], GREEN, { turn: [90, 0, 0] }),
    rod(0.016, 0.02, [1.45, 1.38, 2.4], RED, { turn: [90, 0, 0] }),
  ])),
  lift('tyre-rack', 'Tyre rack', 'wheels tyres storage shelving garage mechanic fitting spare', [1.905, 0.622, 1.6], { solid: true, tints: [{ name: 'Frame', tone: '#3d6ea8' }] }, [
    box([0.045, 1.6, 0.045], [-0.93, 0.8, 0.2], 't1', four(1.86, -0.4)),
    ...[0.2, 0.96].map((y) => box([1.82, 0.045, 0.045], [0, y, 0.2], 't1', row(2, 0, 0, -0.4))),
    box([0.03, 0.04, 0.36], [-0.93, 0.2, 0], 't1', { again: [{ n: 2, by: [1.86, 0, 0] }, { n: 3, by: [0, 0.69, 0] }] }),
    ...[6, 3].flatMap((n, i) => [
      lathe(TYRE.filter((_, k) => k !== 1 && k !== 6), '#303236', { at: [-0.79, 0.44 + i * 0.76, 0], turn: [0, 0, 90], ...row(n, 0.24) }),
      // it is dark in the middle of them
      rod(0.202, n * 0.24 - 0.048, [-0.91 + n * 0.12, 0.44 + i * 0.76, 0], '#17181a', { turn: [0, 0, 90] }),
    ]),
  ]),
  lift('tyres-stack', 'Tyres, stack of four', 'wheels rubber pile garage mechanic fitting race track', [0.626, 0.626, 0.824], { above: [oval(0.313, 0.313, 20), oval(0.2, 0.2, 16)] }, [
    lathe([...TYRE, TYRE[0]], '#303236', { at: [0, 0.103, 0], ...row(4, 0, 0.206) }),
    lathe([[0.31, -0.009], [0.313, 0], [0.31, 0.009]], '#131415', { at: [0, 0.103, 0], ...row(4, 0, 0.206) }),
  ]),
  lift('engine-crane', 'Engine crane', 'hoist lift hydraulic folding garage mechanic hook chain workshop', [0.954, 1.549, 1.685], { tints: [{ name: 'Paint', tone: '#c23b2e' }] }, moved([0, 0, -0.052], [
    ...sides((k) => [
      board([0.075, 0.075], [k * 0.2, 0.15, -0.62], [k * 0.44, 0.15, 0.82], 't1'),
      board([0.04, 0.03], [k * 0.2, 0.17, -0.7], [k * 0.05, 1.2, -0.45], 't1'),
      rod(0.05, 0.03, [k * 0.44, 0.05, 0.76], RUBBER, { turn: [0, 0, 90] }),
      rod(0.05, 0.03, [k * 0.3, 0.05, -0.64], RUBBER, { turn: [0, 0, 90] }),
      box([0.05, 0.05, 0.06], [k * 0.44, 0.1, 0.76], STEEL),
      box([0.05, 0.05, 0.06], [k * 0.3, 0.1, -0.64], STEEL),
    ]),
    box([0.68, 0.075, 0.09], [0, 0.15, -0.64], 't1'),
    box([0.43, 0.05, 0.075], [0, 0.15, -0.36], 't1'),
    box([0.09, 1.28, 0.09], [0, 0.8, -0.4], 't1'),
    board([0.075, 0.085], [0, 1.4, -0.46], [0, 1.6, 0.52], 't1'),
    board([0.05, 0.06], [0, 1.58, 0.42], [0, 1.655, 0.79], '#8b9196'),
    bar(0.035, [0, 0.62, -0.34], [0, 1.08, -0.11], IRON),
    bar(0.018, [0, 1.06, -0.12], [0, 1.48, 0.09], CHROME),
    bar(0.011, [0.03, 0.72, -0.27], [0.24, 0.92, -0.05], STEEL),
    // a chain with a hook
    ...[0, 1, 2, 3, 4].map((i) => box([i % 2 ? 0.01 : 0.026, 0.05, i % 2 ? 0.026 : 0.01], [0, 1.6 - i * 0.042, 0.77], STEEL, { r: 0.004 })),
    cut(bow(0, 0, 0.045, 0.022, 95, 370, 6), 0.02, [0, 1.36, 0.77], STEEL, { turn: [0, 90, 0] }),
  ])),
  lift('trolley-jack', 'Trolley jack', 'car lifting hydraulic floor garage mechanic wheels tyre change', [0.325, 1.141, 0.792], { tints: [{ name: 'Paint', tone: '#c23b2e' }] }, moved([0, 0, 0.24], [
    ...sides((k) => [
      side([[-0.3, 0.05], [0.3, 0.05], [0.33, 0.075], [0.3, 0.1], [0.02, 0.12], [-0.3, 0.165]], 0.018, [k * 0.1, 0, 0], 't1'),
      rod(0.045, 0.045, [k * 0.14, 0.045, 0.27], '#5a5f64', { turn: [0, 0, 90] }),
      ...wheel(0.035, 0.025, [k * 0.13, 0.035, -0.27]),
      box([0.05, 0.05, 0.06], [k * 0.13, 0.085, -0.265], 't1'),
    ]),
    rod(0.015, 0.3, [0, 0.045, 0.27], STEEL, { turn: [0, 0, 90] }),
    side([[-0.16, 0.08], [0.2, 0.1], [0.24, 0.14], [0.2, 0.15], [-0.16, 0.14]], 0.1, [0, 0, 0], 't1'),
    rod(0.055, 0.03, [0, 0.16, 0.2], RUBBER),
    rod(0.045, 0.2, [0, 0.1, -0.2], CHARCOAL, { turn: [90, 0, 0] }),
    box([0.2, 0.03, 0.05], [0, 0.14, -0.29], 't1'),
    bar(0.014, [0, 0.13, -0.3], [0, 0.76, -0.78], '#8b9196'),
    bar(0.02, [0, 0.62, -0.673], [0, 0.78, -0.795], IRON),
  ])),
  lift('axle-stands', 'Axle stands, pair', 'jack stand car support garage mechanic lifting two', [0.612, 0.212, 0.402], { tints: [{ name: 'Paint', tone: '#c23b2e' }] }, moved([0, 0.002, 0], [
    ...sides((k) => moved([k * 0.2, 0, 0], [
      ...sides((a) => sides((b) => [board([0.034, 0.012], [a * 0.09, 0, b * 0.09], [a * 0.022, 0.27, b * 0.022], 't1')])),
      box([0.18, 0.02, 0.012], [0, 0.05, 0.082], 't1', row(2, 0, 0, -0.164)),
      box([0.012, 0.02, 0.18], [-0.082, 0.05, 0], 't1', row(2, 0.164)),
      rod(0.03, 0.07, [0, 0.275, 0], 't1'),
      rod(0.016, 0.11, [0, 0.325, 0], STEEL),
      cut([[-0.045, 0.375], [0.045, 0.375], [0.05, 0.4], [0.03, 0.4], [0.015, 0.388], [-0.015, 0.388], [-0.03, 0.4], [-0.05, 0.4]], 0.05, [0, 0, 0], STEEL),
      bar(0.005, [0.02, 0.28, 0.02], [0.02, 0.24, 0.09], IRON),
    ])),
  ])),
  tool('oil-drum', 'Oil drum', 'barrel 205 litre steel fuel chemical waste garage', [0.59, 0.59, 0.88], { solid: true, tints: [{ name: 'Drum', tone: '#2f5f8f' }] }, [
    lathe(DRUM, 't1'),
    rod(0.034, 0.012, [0.17, 0.866, 0.08], STEEL),
    rod(0.02, 0.012, [-0.19, 0.866, -0.08], STEEL),
  ]),
  tool('parts-washer', 'Parts washer', 'degreaser cleaning tank solvent brush garage mechanic sink', [0.84, 0.696, 1.443], { solid: true, tints: [{ name: 'Paint', tone: '#b3261e' }] }, moved([0, 0, 0.062], [
    box([0.8, 0.02, 0.5], [0, 0.71, 0], '#5a5f64'),
    box([0.84, 0.26, 0.02], [0, 0.82, 0.26], 't1', row(2, 0, 0, -0.52)),
    box([0.02, 0.26, 0.5], [-0.41, 0.82, 0], 't1', row(2, 0.82)),
    box([0.05, 0.94, 0.05], [-0.39, 0.47, 0.24], 't1', four(0.78, -0.48)),
    box([0.8, 0.02, 0.5], [0, 0.2, 0], '#7b8286'),
    facet([[-0.42, 0.944, -0.258], [0.42, 0.944, -0.258], [0.42, 1.44, -0.4], [-0.42, 1.44, -0.4]], 0.02, 't1'),
    facet([[-0.38, 0.99, -0.258], [0.38, 0.99, -0.258], [0.38, 1.4, -0.3755], [-0.38, 1.4, -0.3755]], 0.01, '#8f1f18'),
    // a grid with something on it, the pipe that bends over it, and its drum below
    box([0.8, 0.012, 0.014], [0, 0.86, 0.2], STEEL, row(8, 0, 0, -0.057)),
    rod(0.07, 0.05, [-0.16, 0.89, 0.02], '#9ba1a5'),
    rod(0.03, 0.09, [-0.16, 0.9, 0.02], '#6b7075'),
    box([0.16, 0.07, 0.1], [0.1, 0.9, 0.08], '#8b9094', { r: 0.02, turn: [0, 25, 0] }),
    bar(0.013, [0.28, 0.72, -0.18], [0.28, 1.1, -0.17], IRON),
    bar(0.013, [0.28, 1.1, -0.17], [0.24, 1.17, -0.08], IRON),
    bar(0.013, [0.24, 1.17, -0.08], [0.18, 1.1, 0.02], IRON),
    bar(0.02, [0.18, 1.1, 0.02], [0.16, 1.03, 0.05], '#d9a72c'),
    rod(0.15, 0.42, [-0.1, 0.42, -0.02], '#2f5f8f'),
    box([0.08, 0.05, 0.02], [0.3, 0.8, 0.276], IRON),
  ])),
  tool('anvil', 'Anvil on a block', 'blacksmith forge metal iron hammer horn wood log', [0.611, 0.386, 0.857], { solid: true, tints: [{ name: 'Iron', tone: '#4d5257' }] }, moved([0.015, 0, 0], [
    rod(0.19, 0.55, [0, 0.275, 0], '#9b7650', { top: 0.18 }),
    rod(0.193, 0.03, [0, 0.12, 0], IRON, row(2, 0, 0.32)),
    rod(0.165, 0.006, [0, 0.552, 0], '#b89066'),
    box([0.26, 0.05, 0.2], [0, 0.58, 0], 't1', { r: 0.012 }),
    cut([[-0.12, 0.6], [0.12, 0.6], [0.07, 0.655], [0.065, 0.69], [0.12, 0.735], [-0.12, 0.735], [-0.065, 0.69], [-0.07, 0.655]], 0.1, [0, 0, 0], 't1'),
    box([0.34, 0.085, 0.11], [0.06, 0.775, 0], 't1', { r: 0.006 }),
    box([0.33, 0.008, 0.1], [0.06, 0.819, 0], '#8b9094'),
    bar(0.05, [-0.1, 0.77, 0], [-0.32, 0.8, 0], 't1', { top: 0.008 }),
    // a hammer left on it
    box([0.09, 0.034, 0.034], [0.05, 0.84, 0], '#6b7075', { r: 0.006, turn: [0, 60, 0] }),
    box([0.012, 0.018, 0.3], [0.16, 0.838, 0.065], '#c49a5f', { r: 0.005, turn: [0, 60, 0] }),
  ])),
  tool('welding-screen', 'Welding screen', 'curtain strip booth flash guard protection red orange frame wheels', [1.9, 0.52, 1.852], { tints: [{ name: 'Curtain', tone: '#a8391f' }, { name: 'Frame', tone: '#5a5f64' }] }, [
    ...sides((k) => [
      bar(0.017, [k * 0.93, 0.13, 0], [k * 0.93, 1.85, 0], 't2'),
      box([0.04, 0.035, 0.5], [k * 0.93, 0.12, 0], 't2', { r: 0.006 }),
      rod(0.05, 0.03, [k * 0.93, 0.05, 0.21], RUBBER, { turn: [0, 0, 90], ...row(2, 0, 0, -0.42) }),
    ]),
    bar(0.017, [-0.94, 1.835, 0], [0.94, 1.835, 0], 't2'),
    bar(0.012, [-0.93, 0.2, 0], [0.93, 0.2, 0], 't2'),
    // it hangs in folds
    flat([...folds(0.004), ...folds(-0.004).reverse()], 1.52, [0, 1.03, 0], 't1'),
    box([0.01, 0.05, 0.042], [-0.84, 1.808, 0], STEEL, { r: 0.012, ...row(8, 0.24) }),
  ]),
  tool('gas-trolley', 'Welding gas on a trolley', 'oxygen acetylene oxy bottles cylinders cutting torch burning gear hoses mechanic', [0.616, 0.494, 1.323], { tints: [{ name: 'Trolley', tone: '#3d6ea8' }] }, moved([0, 0, 0.067], [
    box([0.52, 0.025, 0.3], [0, 0.05, 0.03], 't1'),
    ...sides((k) => [
      board([0.026, 0.026], [k * 0.24, 0.05, -0.12], [k * 0.24, 1.1, -0.14], 't1'),
      board([0.026, 0.026], [k * 0.24, 1.085, -0.133], [k * 0.24, 1.2, -0.3], 't1'),
      ...wheel(0.14, 0.05, [k * 0.28, 0.14, -0.17]),
    ]),
    bar(0.014, [-0.25, 1.2, -0.3], [0.25, 1.2, -0.3], 't1'),
    ...[0.45, 0.9].map((y) => box([0.48, 0.05, 0.02], [0, y, -0.125], 't1')),
    rod(0.012, 0.52, [0, 0.14, -0.17], STEEL, { turn: [0, 0, 90] }),
    lathe([[0, 0.063], [0.1, 0.063], [0.1, 1.06], [0.02, 1.19], [0, 1.19]], '#26282b', { at: [-0.115, 0, 0] }),
    lathe([[0.099, 1.03], [0.1025, 1.045], [0.1025, 1.061], [0.082, 1.15], [0, 1.202]], '#e8e8e4', { at: [-0.115, 0, 0] }),
    lathe([[0, 0.063], [0.11, 0.063], [0.11, 0.86], [0.085, 0.965], [0, 1.02]], '#7a2430', { at: [0.115, 0, 0] }),
    ...([[-0.115, 1.2, '#3f6fa8'], [0.115, 1.02, '#b3261e']] as const).flatMap(([x, y, tone]): Shape[] => [
      box([0.036, 0.1, 0.036], [x, y + 0.035, 0], BRASS, { r: 0.008 }),
      box([0.05, 0.035, 0.09], [x, y + 0.055, 0.04], BRASS, { r: 0.006 }),
      ...[-0.032, 0.032].map((q) => rod(0.028, 0.014, [x + q, y + 0.095, 0.06], '#d8d6cc', { turn: [90, 0, 0] })),
      // its hose, hung in a coil in front
      cut(holed(oval(0.108, 0.108, 11), oval(0.09, 0.09, 8)), 0.016, [x * 0.9, 0.62, 0.126 + (x > 0 ? 0.012 : 0)], tone),
      bar(0.008, [x, y + 0.04, 0.085], [x * 0.9, 0.71, 0.128 + (x > 0 ? 0.012 : 0)], tone),
    ]),
    // a chain round the two of them
    box([0.49, 0.02, 0.012], [0, 0.78, 0.116], STEEL),
    box([0.012, 0.02, 0.25], [-0.239, 0.78, -0.007], STEEL, row(2, 0.478)),
  ])),

  site('site-cabin', 'Site cabin, 20 ft', 'portable office building welfare unit anti vandal steel jackleg container mess hut store', [6.1, 2.73, 2.675], { solid: true, tints: [{ name: 'Walls', tone: '#5f7f8f' }, { name: 'Door', tone: '#3f5966' }] }, moved([0, 0, -0.145], [
    box([6, 2.24, 2.36], [0, 1.42, 0], 't1'),
    // the folds of its walls are ribs that go right through from front to back, and from end to end
    box([0.17, 2.16, 2.41], [-2.7, 1.43, 0], 't1', { r: 0.025, ...row(19, 0.3) }),
    box([6.05, 2.16, 0.17], [0, 1.43, 0.9], 't1', { r: 0.025, ...row(7, 0, 0, -0.3) }),
    box([6.1, 0.16, 2.44], [0, 0.3, 0], '#3a4348'),
    box([6.1, 0.14, 2.44], [0, 2.56, 0], '#3a4348'),
    box([6.02, 0.06, 2.36], [0, 2.645, 0], '#c4c9ca', { r: 0.02 }),
    box([0.12, 2.3, 0.12], [-2.99, 1.42, 1.16], '#3a4348', four(5.98, -2.32)),
    box([0.24, 0.23, 0.24], [-2.8, 0.115, 1], '#6b6f70', four(5.6, -2)),
    // a door on the left, with a step up to it, and two windows with bars
    box([1.02, 2.08, 0.05], [-1.9, 1.42, 1.2], '#3a4348'),
    box([0.88, 1.98, 0.04], [-1.9, 1.41, 1.212], 't2', { r: 0.006 }),
    box([0.03, 0.14, 0.05], [-1.55, 1.38, 1.245], CHROME, { r: 0.008 }),
    box([0.36, 0.36, 0.006], [-1.9, 1.95, 1.234], '#9fb2bb'),
    box([1.1, 0.19, 0.3], [-1.9, 0.095, 1.36], '#7b8286'),
    box([1.36, 0.98, 0.05], [0.28, 1.62, 1.2], WHITE, row(2, 1.86)),
    box([0.61, 0.86, 0.02], [-0.04, 1.62, 1.22], '#7f97a3', { again: [{ n: 2, by: [0.64, 0, 0] }, { n: 2, by: [1.86, 0, 0] }] }),
    wire(0.018, [-0.3, 1.15, 1.25], [-0.3, 2.09, 1.25], '#3a4348', { again: [{ n: 6, by: [0.232, 0, 0] }, { n: 2, by: [1.86, 0, 0] }] }),
    box([1.32, 0.024, 0.038], [0.28, 1.42, 1.242], '#3a4348', { again: [{ n: 2, by: [0, 0.4, 0] }, { n: 2, by: [1.86, 0, 0] }] }),
  ])),
  site('site-toilet', 'Site toilet', 'portable loo wc festival event building cubicle chemical plastic', [1.14, 1.217, 2.3], { solid: true, tints: [{ name: 'Walls', tone: '#2f6f8f' }, { name: 'Door', tone: '#3d86a8' }] }, [
    box([1.12, 0.12, 1.195], [0, 0.06, 0], '#3a3f43', { r: 0.02 }),
    box([1.04, 1.96, 1.115], [0, 1.08, 0], 't1'),
    box([0.09, 2, 0.09], [-0.5, 1.09, 0.5375], 't1', { r: 0.02, ...four(1, -1.075) }),
    // the ribs of its sides and its back
    box([1.07, 1.88, 0.07], [0, 1.11, 0.37], 't1', { r: 0.015, ...row(5, 0, 0, -0.185) }),
    box([0.07, 1.88, 1.095], [-0.34, 1.11, -0.028], 't1', { r: 0.015, ...row(5, 0.17) }),
    box([1.076, 0.016, 0.62], [0, 1.94, 0], '#17323f', row(4, 0, -0.034)),
    box([1.14, 0.07, 1.215], [0, 2.07, 0], '#e8ebea', { r: 0.03 }),
    box([1, 0.14, 1.075], [0, 2.12, 0], '#e8ebea', { r: 0.06 }),
    rod(0.045, 0.3, [-0.4, 2.15, -0.43], '#3a3f43'),
    // its door
    box([0.76, 1.86, 0.03], [0, 1.07, 0.5625], 't2', { r: 0.012 }),
    box([0.6, 0.62, 0.012], [0, 0.6, 0.5815], 't2', { r: 0.006, ...row(2, 0, 0.78) }),
    box([0.14, 0.09, 0.03], [0.27, 1.03, 0.5875], '#e4e7e6', { r: 0.01 }),
    box([0.06, 0.024, 0.006], [0.27, 1.045, 0.6055], '#3f9a5a'),
    box([0.03, 0.09, 0.012], [-0.375, 0.5, 0.5825], '#23272b', row(3, 0, 0.55)),
    rod(0.055, 0.004, [0, 1.62, 0.5885], WHITE, { turn: [90, 0, 0] }),
  ]),
  site('fence-panel', 'Site fence panel', 'temporary fencing mesh security building feet blocks event crowd', [3.5, 0.6, 2], { tints: [{ name: 'Feet', tone: '#d9702b' }] }, [
    ...sides((k) => [bar(0.02, [k * 1.71, 0.05, 0], [k * 1.71, 1.98, 0], STAINLESS), box([0.2, 0.13, 0.6], [k * 1.65, 0.065, 0], 't1', { r: 0.02 }), box([0.07, 0.13, 0.05], [k * 1.71, 1.55, 0], STEEL, { r: 0.008 })]),
    ...[0.2, 1.98].map((y) => bar(0.02, [-1.72, y, 0], [1.72, y, 0], STAINLESS)),
    wire(0.008, [-1.52, 0.2, 0], [-1.52, 1.97, 0], '#8f979b', row(17, 0.19)),
    wire(0.008, [-1.7, 0.5, 0], [1.7, 0.5, 0], '#8f979b', row(5, 0, 0.3)),
  ]),
  site('hoarding', 'Site hoarding', 'timber plywood fence screen building boundary painted panel security 2.4 m', [2.44, 0.69, 2.44], { solid: true, tints: [{ name: 'Paint', tone: '#2f5570' }] }, moved([0, 0, 0.318], [
    box([1.213, 2.39, 0.018], [-0.6105, 1.235, 0], 't1', row(2, 1.221)),
    box([2.44, 0.05, 0.05], [0, 2.415, 0], WHITE),
    box([2.44, 0.12, 0.03], [0, 0.1, 0.012], WHITE),
    box([0.1, 2.4, 0.1], [-1.1, 1.2, -0.06], PINE, row(3, 1.1)),
    box([2.44, 0.09, 0.04], [0, 0.45, -0.029], PINE, row(3, 0, 0.8)),
    ...[-1.1, 0, 1.1].map((x) => board([0.045, 0.09], [x + 0.073, 0.03, -0.62], [x + 0.073, 1.6, -0.08], PINE)),
    box([0.045, 0.09, 0.56], [-1.027, 0.05, -0.36], PINE, row(3, 1.1)),
  ])),
  site('traffic-cone', 'Traffic cone', 'road works orange white car park safety 750 mm', [0.44, 0.44, 0.75], {}, [
    box([0.44, 0.036, 0.44], [0, 0.018, 0], RUBBER, { r: 0.012 }),
    ...cone(0),
  ]),
  site('traffic-cones', 'Traffic cones, stack of six', 'road works orange white car park safety pile', [0.44, 0.44, 1.2], {}, [
    box([0.44, 0.036, 0.44], [0, 0.018, 0], RUBBER, { r: 0.012, ...row(6, 0, 0.09) }),
    lathe([[0.165, 0.035], [0.153, 0.09]], '#e2571e', row(5, 0, 0.09)),
    ...cone(0.45),
  ]),
  site('barrier-works', 'Road works barrier', 'red white plastic pedestrian street chapter 8 pavement hole safety', [2, 0.5, 1.003], { tints: [{ name: 'Frame', tone: '#d2432c' }] }, [
    box([0.07, 0.94, 0.045], [-0.96, 0.52, 0], 't1', { r: 0.015, ...row(3, 0.96) }),
    ...[0.2, 0.975].map((y) => box([2, 0.055, 0.05], [0, y, 0], 't1', { r: 0.018 })),
    box([1.96, 0.04, 0.04], [0, 0.56, 0], 't1', { r: 0.014 }),
    // a board of red and white in front and behind
    box([2, 0.16, 0.062], [0, 0.8, 0], '#ecebe5', { r: 0.008 }),
    ...sides((k) => [cut([[-0.16, -0.076], [0.02, -0.076], [0.16, 0.076], [-0.02, 0.076]], 0.004, [-0.8, 0.8, k * 0.0325], '#cf3a26', row(5, 0.4))]),
    box([0.12, 0.06, 0.5], [-0.78, 0.03, 0], RUBBER, { r: 0.02, ...row(2, 1.56) }),
    box([0.06, 0.16, 0.06], [-0.78, 0.12, 0], 't1', { r: 0.012, ...row(2, 1.56) }),
  ]),
  site('sign-works', 'Road works sign', 'men at work triangle red digging street traffic warning temporary', [0.744, 0.418, 0.86], {}, moved([0, 0.001, 0.162], [
    ...sides((k) => [bar(0.012, [k * 0.3, 0.003, 0.03], [k * 0.3, 0.27, 0.006], STEEL), bar(0.012, [k * 0.3, 0.005, -0.36], [k * 0.07, 0.66, 0.012], STEEL)]),
    bar(0.012, [-0.36, 0.25, 0.01], [0.36, 0.25, 0.01], STEEL),
    cut(rounder(0.38), 0.012, [0, 0.44, 0.03], '#c4281e'),
    cut(rounder(0.29), 0.004, [0, 0.437, 0.0375], '#f2f1ec'),
    // somebody who digs: head, back, leg, arms, spade and what he has dug
    rod(0.028, 0.004, [0, 0.6, 0.0405], IRON, { turn: [90, 0, 0] }),
    cut([[-0.02, 0.575], [0.012, 0.575], [0.03, 0.53], [0.022, 0.455], [0.045, 0.4], [0.05, 0.325], [0.022, 0.325], [0.012, 0.395], [-0.012, 0.44], [-0.05, 0.4], [-0.075, 0.325], [-0.105, 0.325], [-0.075, 0.42], [-0.035, 0.475], [-0.04, 0.54]], 0.004, [0, 0, 0.0405], IRON),
    cut([[0.02, 0.555], [0.09, 0.47], [0.075, 0.455], [0.005, 0.52]], 0.004, [0, 0, 0.0405], IRON),
    cut([[-0.05, 0.525], [0.1, 0.4], [0.13, 0.36], [0.12, 0.35], [0.085, 0.378], [-0.06, 0.51]], 0.004, [0, 0, 0.0445], IRON),
    cut([[0.075, 0.325], [0.235, 0.325], [0.19, 0.385], [0.15, 0.4], [0.115, 0.37]], 0.004, [0, 0, 0.0405], IRON),
  ])),
  site('cement-mixer', 'Cement mixer, petrol', 'concrete mortar drum engine site builder tip up wheels', [0.927, 1.119, 1.406], { tints: [{ name: 'Drum', tone: '#d9702b' }] }, moved([0.019, 0.018, 0.101], [
    lathe([[0, -0.36], [0.17, -0.36], [0.31, -0.19], [0.355, 0], [0.355, 0.06], [0.215, 0.4], [0.2, 0.4], [0.33, 0.04], [0.29, -0.17], [0, -0.31]], 't1', { at: [0, 0.94, 0.02], turn: [38, 0, 0] }),
    lathe([[0.35, -0.03], [0.378, 0], [0.35, 0.035]], IRON, { at: [0, 0.94, 0.02], turn: [38, 0, 0] }),
    box([0.2, 0.3, 0.02], [0.2, 0.956, 0.032], '#a8562a', { turn: [38, 0, 0] }),
    // the yoke that it turns in, on two legs in front and two wheels behind
    board([0.09, 0.06], [0, 0.5, -0.12], [0, 0.672, -0.2], IRON),
    box([0.86, 0.07, 0.07], [0, 0.5, -0.12], IRON, { r: 0.008 }),
    ...sides((k) => [
      box([0.05, 0.5, 0.06], [k * 0.41, 0.72, -0.02], IRON, { r: 0.008 }),
      rod(0.035, 0.07, [k * 0.41, 0.94, 0.02], STEEL, { turn: [0, 0, 90] }),
      board([0.05, 0.05], [k * 0.38, 0, 0.44], [k * 0.36, 0.52, -0.08], IRON),
      board([0.05, 0.05], [k * 0.3, 0.2, -0.46], [k * 0.34, 0.52, -0.14], IRON),
      ...wheel(0.2, 0.07, [k * 0.37, 0.2, -0.46]),
    ]),
    box([0.72, 0.045, 0.045], [0, 0.03, 0.41], IRON),
    box([0.7, 0.04, 0.04], [0, 0.2, -0.46], IRON),
    // its engine with a tank on it, a silencer, and the wheel that tips it
    box([0.24, 0.24, 0.3], [0.2, 0.36, -0.2], '#4a4f54', { r: 0.02 }),
    box([0.26, 0.014, 0.22], [0.2, 0.3, -0.2], '#6b7075', row(4, 0, 0.042)),
    box([0.24, 0.11, 0.26], [0.2, 0.54, -0.22], '#c23b2e', { r: 0.03 }),
    rod(0.024, 0.02, [0.2, 0.602, -0.22], BLACK),
    rod(0.05, 0.14, [0.03, 0.4, -0.2], '#8b9094', { turn: [90, 0, 0] }),
    box([0.3, 0.03, 0.34], [0.18, 0.225, -0.2], IRON),
    cut(holed(oval(0.19, 0.19, 12), oval(0.163, 0.163, 9)), 0.024, [-0.47, 0.8, -0.02], '#d9702b', { turn: [0, 90, 0] }),
    box([0.02, 0.024, 0.34], [-0.47, 0.8, -0.02], '#d9702b', { turn: [45, 0, 0] }),
    box([0.02, 0.024, 0.34], [-0.47, 0.8, -0.02], '#d9702b', { turn: [-45, 0, 0] }),
    rod(0.02, 0.07, [-0.44, 0.8, -0.02], STEEL, { turn: [0, 0, 90] }),
  ])),
  site('wheelbarrow', 'Wheelbarrow', 'wheel barrow builder garden soil sand muck moving handles', [0.639, 1.605, 0.641], { tints: [{ name: 'Tub', tone: '#3f7a4a' }] }, moved([0, 0, 0.002], [
    // the tub: a floor and four sides that slope out
    facet([[-0.2, 0.3, -0.24], [0.2, 0.3, -0.24], [0.17, 0.3, 0.22], [-0.17, 0.3, 0.22]], 0.012, 't1'),
    facet([[-0.17, 0.3, 0.22], [0.17, 0.3, 0.22], [0.26, 0.6, 0.55], [-0.26, 0.6, 0.55]], 0.012, 't1'),
    facet([[0.2, 0.3, -0.24], [-0.2, 0.3, -0.24], [-0.31, 0.56, -0.36], [0.31, 0.56, -0.36]], 0.012, 't1'),
    ...sides((k) => [
      facet([[k * 0.17, 0.3, 0.22], [k * 0.2, 0.3, -0.24], [k * 0.31, 0.56, -0.36], [k * 0.26, 0.6, 0.55]], 0.012, 't1'),
      board([0.02, 0.02], [k * 0.31, 0.56, -0.36], [k * 0.26, 0.6, 0.55], 't1', { r: 0.007 }),
      // a tube each side, from the axle to the handle
      bar(0.016, [k * 0.06, 0.19, 0.62], [k * 0.17, 0.285, 0.2], '#2f3438'),
      bar(0.016, [k * 0.17, 0.285, 0.2], [k * 0.24, 0.29, -0.24], '#2f3438'),
      bar(0.016, [k * 0.24, 0.29, -0.24], [k * 0.27, 0.58, -0.62], '#2f3438'),
      bar(0.016, [k * 0.27, 0.58, -0.62], [k * 0.27, 0.6, -0.7], '#2f3438'),
      bar(0.021, [k * 0.27, 0.594, -0.68], [k * 0.27, 0.62, -0.8], BLACK),
      board([0.024, 0.024], [k * 0.22, 0.28, -0.12], [k * 0.21, 0.012, -0.24], '#2f3438', { r: 0.008 }),
      board([0.024, 0.024], [k * 0.245, 0.336, -0.302], [k * 0.21, 0.012, -0.24], '#2f3438', { r: 0.008 }),
      box([0.05, 0.05, 0.02], [k * 0.05, 0.19, 0.6], STEEL),
    ]),
    board([0.02, 0.02], [-0.31, 0.56, -0.36], [0.31, 0.56, -0.36], 't1', { r: 0.007 }),
    board([0.02, 0.02], [-0.26, 0.6, 0.55], [0.26, 0.6, 0.55], 't1', { r: 0.007 }),
    bar(0.013, [-0.215, 0.05, -0.23], [0.215, 0.05, -0.23], '#2f3438'),
    ...wheel(0.18, 0.09, [0, 0.18, 0.62]),
    rod(0.012, 0.13, [0, 0.18, 0.62], STEEL, { turn: [0, 0, 90] }),
  ])),
  site('bulk-bag', 'Bulk bag of sand', 'ton tonne builder gravel ballast delivery big jumbo sack', [0.94, 0.944, 0.998], { solid: true, tints: [{ name: 'Filling', tone: '#cfae74' }, { name: 'Bag', tone: '#e2ddcf' }] }, [
    box([0.9, 0.84, 0.9], [0, 0.42, 0], 't2', { r: 0.07 }),
    // what is in it pushes its four sides out
    ...([[90, 0, 0], [-90, 0, 0], [0, 0, 90], [0, 0, -90]] as const).map(([a, b, c]) => lathe([[0.36, -0.002], [0.2, 0.014], [0, 0.02]], 't2', { at: [-Math.sign(c) * 0.45, 0.43, Math.sign(a) * 0.45], turn: [a, b, c] })),
    box([0.9, 0.09, 0.02], [0, 0.85, 0.44], 't2', { r: 0.008, ...row(2, 0, 0, -0.88) }),
    box([0.02, 0.09, 0.9], [-0.44, 0.85, 0], 't2', { r: 0.008, ...row(2, 0.88) }),
    lathe([[0.42, 0.8], [0.36, 0.85], [0.2, 0.92], [0, 0.955]], 't1'),
    box([0.86, 0.06, 0.86], [0, 0.82, 0], 't1', { r: 0.02 }),
    // the four loops that it is lifted by
    ...sides((k) => [cut(bow(0, 0, 0.11, 0.035, 0, 180, 7), 0.012, [k * 0.28, 0.87, 0.455], '#3d6ea8', row(2, 0, 0, -0.91)), box([0.035, 0.5, 0.008], [k * 0.28 - 0.11, 0.62, 0.468], '#3d6ea8', { again: [{ n: 2, by: [0.22, 0, 0] }, { n: 2, by: [0, 0, -0.936] }] })]),
  ]),
  site('sand-bags', 'Sand bags', 'sandbags flood wall defence hessian sacks stacked ballast', [1.5, 0.386, 0.515], { tints: [{ name: 'Bags', tone: '#b79c6c' }] }, moved([0, 0, -0.013], [
    box([0.5, 0.14, 0.36], [-0.5, 0.07, 0], 't1', { r: 0.06, again: [{ n: 3, by: [0.5, 0, 0] }, { n: 2, by: [0, 0.25, 0] }] }),
    box([0.5, 0.14, 0.36], [-0.25, 0.195, 0.01], '#a88d5f', { r: 0.06, again: [{ n: 2, by: [0.5, 0, 0] }, { n: 2, by: [0, 0.25, 0] }] }),
    box([0.25, 0.14, 0.36], [-0.625, 0.195, 0.01], '#a88d5f', { r: 0.06, again: [{ n: 2, by: [1.25, 0, 0] }, { n: 2, by: [0, 0.25, 0] }] }),
    // the tied ends of some of them
    box([0.09, 0.06, 0.09], [-0.25, 0.075, 0.161], '#a88d5f', { r: 0.025, again: [{ n: 2, by: [0.5, 0, 0] }, { n: 2, by: [0, 0.25, 0] }] }),
  ])),
  site('cement-bags', 'Bags of cement on a pallet', 'sacks plaster mortar powder 25 kg builder delivery loaded', [1.2, 1, 0.846], { solid: true, tints: [{ name: 'Bags', tone: '#cbbfa4' }] }, [
    ...laden(1.2, 1),
    ...[0, 1, 2, 3, 4].flatMap((j): Shape[] => {
      const y = 0.2195 + j * 0.1385
      return j % 2
        ? [box([0.39, 0.144, 0.48], [-0.39, y, 0.243], 't1', { r: 0.03, again: [{ n: 3, by: [0.39, 0, 0] }, { n: 2, by: [0, 0, -0.486] }] }), box([1.13, 0.05, 0.968], [0, y, 0], '#3f6f93')]
        : [box([0.575, 0.144, 0.325], [-0.29, y, 0.325], 't1', { r: 0.03, again: [{ n: 2, by: [0.58, 0, 0] }, { n: 3, by: [0, 0, -0.325] }] }), box([1.158, 0.05, 0.9], [0, y, 0], '#3f6f93')]
    }),
  ]),
  site('bricks-pallet', 'Bricks on a pallet', 'pack stack red facing builder wall delivery strapped', [1.2, 1, 1.03], { solid: true, tints: [{ name: 'Bricks', tone: '#a5583d' }] }, [
    ...laden(1.2, 1),
    ...pack([1.12, 0.86, 0.92], [5, 13, 9], '#5e3324'),
    // two straps round it, over a board
    box([0.03, 0.876, 0.936], [-0.3, 0.584, 0], '#2f3438', row(2, 0.6)),
    box([0.12, 0.02, 0.96], [-0.3, 1.02, 0], PINE, row(2, 0.6)),
  ]),
  site('blocks-pallet', 'Concrete blocks on a pallet', 'breeze block stack grey builder wall delivery lightweight', [1.2, 1, 1.021], { solid: true, tints: [{ name: 'Blocks', tone: '#a3a49f' }] }, [
    ...laden(1.2, 1),
    ...pack([1.16, 0.87, 0.9], [10, 4, 2], '#6d6e6a'),
  ]),
  site('plasterboard-stack', 'Plasterboard, stack', 'drylining sheets gypsum boards pile 2400 x 1200 builder delivery wall', [2.404, 1.204, 0.362], { solid: true, tints: [{ name: 'Face', tone: '#dcd9cf' }] }, moved([-0.002, 0, 0], [
    box([0.1, 0.1, 1.16], [-0.95, 0.05, 0], PINE, row(4, 0.633)),
    box([2.398, 0.25, 1.198], [0, 0.225, 0], '#cfc8b6'),
    box([2.4, 0.005, 1.2], [0, 0.136, 0], '#857b67', row(6, 0, 0.036)),
    box([2.4, 0.012, 1.2], [0.004, 0.356, -0.003], 't1'),
    box([0.05, 0.245, 0.003], [-0.8, 0.226, 0.6], '#3d6ea8', { again: [{ n: 3, by: [0.8, 0, 0] }, { n: 2, by: [0, 0, -1.2] }] }),
  ])),
  site('timber-stack', 'Timber, stack', 'wood lengths planks joists carcassing 4 x 2 studs pile builder merchant', [3.024, 0.86, 0.583], { solid: true, tints: [{ name: 'Wood', tone: '#cda66e' }] }, moved([-0.004, 0, 0], [
    box([0.09, 0.09, 0.86], [-1.15, 0.045, 0], '#a98a5e', row(3, 1.15)),
    box([3, 0.092, 0.156], [0.005, 0.138, 0.33], 't1', row(5, -0.003, 0, -0.165)),
    box([3, 0.092, 0.156], [-0.008, 0.232, 0.33], '#c69d64', row(5, 0.006, 0, -0.165)),
    box([3, 0.092, 0.156], [0.01, 0.326, 0.33], 't1', row(5, -0.004, 0, -0.165)),
    box([0.03, 0.025, 0.86], [-1.15, 0.3845, 0], '#a98a5e', row(3, 1.15)),
    box([0.03, 0.292, 0.834], [-0.75, 0.231, 0], '#2f3438', row(2, 1.5)),
    box([3, 0.092, 0.156], [0, 0.443, 0.33], '#c69d64', row(5, 0.003, 0, -0.165)),
    box([3, 0.092, 0.156], [-0.004, 0.537, 0.33], 't1', row(3, 0.006, 0, -0.165)),
  ])),
  ...([[0.5, 0.36, 'small'], [1, 0.62, 'medium'], [1.5, 0.86, 'large']] as const).map(([d, w, size]) => {
    const [r, broad] = [d / 2, d < 0.8 ? 0.022 : 0.05]
    // cable wound on it: ridges round it, as many as would lie beside one another
    const n = 5
    const [from, step] = [-(w / 2 - broad), (w - broad * 2) / n]
    const wound: P2[] = Array.from({ length: n }, (_, i): P2[] => [[r * 0.71, from + step * i], [r * 0.75, from + step * (i + 0.5)]]).flat()
    return site(`cable-drum-${size}`, `Cable drum, ${size}`, `reel spool wooden electric armoured swa wire site ${d * 1000} mm`, [w + 0.024, d, d], { ...(d > 0.8 ? { solid: true as const } : {}), tints: [{ name: 'Cable', tone: '#26282b' }, { name: 'Drum', tone: '#b98f57' }] }, [
      ...sides((k) => [
        rod(r, broad, [k * (w / 2 - broad / 2), r, 0], 't2', { turn: [0, 0, 90] }),
        rod(r * 0.16, broad + 0.012, [k * (w / 2 - broad / 2), r, 0], '#7c5b34', { turn: [0, 0, 90] }),
        rod(r * 0.07, broad + 0.018, [k * (w / 2 - broad / 2), r, 0], '#1d1f21', { turn: [0, 0, 90] }),
        // the gaps between its boards, and the bolts through it
        ...[-0.6, -0.3, 0.3, 0.6].map((q) => box([broad + 0.004, r * 2 * Math.sqrt(1 - q * q) * 0.985, 0.004], [k * (w / 2 - broad / 2), r, q * r], '#7c5b34')),
        box([broad + 0.024, r * 0.06, r * 0.06], [k * (w / 2 - broad / 2), r * 1.42, 0], STEEL, { r: r * 0.02, ...row(2, 0, -r * 0.84) }),
        box([broad + 0.024, r * 0.06, r * 0.06], [k * (w / 2 - broad / 2), r, r * 0.42], STEEL, { r: r * 0.02, ...row(2, 0, 0, -r * 0.84) }),
      ]),
      lathe([...wound, [r * 0.71, -from]], 't1', { at: [0, r, 0], turn: [0, 0, 90] }),
    ])
  }),
  site('trestle-table', 'Trestle table', 'folding legs plastic white event catering market site canteen party pasting', [1.83, 0.76, 0.743], { top: true, tints: [{ name: 'Top', tone: '#e4e4df' }, { name: 'Legs', tone: '#7b8286' }] }, moved([0, 0.003, 0], [
    box([1.83, 0.045, 0.76], [0, 0.7175, 0], 't1', { r: 0.014 }),
    box([1.76, 0.02, 0.69], [0, 0.69, 0], '#c9c9c4', { r: 0.006 }),
    box([1.5, 0.025, 0.02], [0, 0.677, 0.3], 't2', row(2, 0, 0, -0.6)),
    ...sides((k) => [
      bar(0.0135, [k * 0.66, 0.68, 0.3], [k * 0.78, 0.0, 0.34], 't2'),
      bar(0.0135, [k * 0.66, 0.68, -0.3], [k * 0.78, 0.0, -0.34], 't2'),
      bar(0.0135, [k * 0.775, 0.03, 0.34], [k * 0.775, 0.03, -0.34], 't2'),
      bar(0.011, [k * 0.7, 0.45, 0.313], [k * 0.7, 0.45, -0.313], 't2'),
      bar(0.009, [k * 0.7, 0.45, 0], [k * 0.36, 0.68, 0], 't2'),
    ]),
  ])),
  site('tool-vault', 'Tool vault', 'site box steel lockable store chest secure van strong safe', [1.296, 0.625, 0.699], { top: true, solid: true, tints: [{ name: 'Paint', tone: '#2b4f73' }] }, moved([0, 0, -0.012], [
    box([1.2, 0.5, 0.58], [0, 0.31, 0], 't1', { r: 0.006 }),
    box([1.22, 0.13, 0.6], [0, 0.634, 0], 't1', { r: 0.012 }),
    box([1.1, 0.06, 0.09], [0, 0.03, 0.2], IRON, row(2, 0, 0, -0.4)),
    box([0.012, 0.36, 0.44], [-0.6, 0.31, 0], '#20405f', row(2, 1.2)),
    box([0.3, 0.3, 0.012], [-0.4, 0.32, 0.29], '#20405f', { r: 0.004, ...row(3, 0.4) }),
    // a handle at both ends, and two locks in front with a cover over them
    ...sides((k) => [box([0.04, 0.02, 0.02], [k * 0.62, 0.46, 0.09], STEEL, row(2, 0, 0, -0.18)), rod(0.011, 0.2, [k * 0.637, 0.46, 0], STEEL, { turn: [90, 0, 0] }), box([0.12, 0.1, 0.03], [k * 0.4, 0.56, 0.305], STEEL, { r: 0.008 }), rod(0.012, 0.006, [k * 0.4, 0.545, 0.322], IRON, { turn: [90, 0, 0] })]),
  ])),
  site('spoil-heap', 'Heap of earth', 'spoil soil muck sand gravel topsoil pile dig excavated mound rubble', [3.4, 2.82, 1.174], { solid: true, tints: [{ name: 'Heap', tone: '#6f5742' }] }, moved([0, 0, -0.01], [
    lathe([[1.2, 0], [1.08, 0.13], [0.62, 0.72], [0.3, 1.04], [0, 1.15]], 't1', { at: [-0.1, 0, -0.05] }),
    lathe([[0.95, 0], [0.84, 0.11], [0.42, 0.56], [0, 0.76]], 't1', { at: [0.75, 0, 0.25] }),
    lathe([[0.85, 0], [0.75, 0.1], [0.36, 0.5], [0, 0.66]], 't1', { at: [-0.85, 0, 0.35] }),
    lathe([[0.7, 0], [0.6, 0.09], [0.28, 0.4], [0, 0.52]], 't1', { at: [0.3, 0, 0.72] }),
    lathe([[0.75, 0], [0.64, 0.09], [0.3, 0.42], [0, 0.54]], 't1', { at: [0.5, 0, -0.65] }),
    ...([[-0.5, 0.085, 1.05, 0.2, 20], [0.95, 0.105, 0.98, 0.24, 50], [-1.4, 0.09, -0.3, 0.2, 70], [1.38, 0.075, -0.35, 0.18, 10], [0.05, 0.5, 0.7, 0.2, 35], [-0.6, 0.62, 0.3, 0.18, 60], [0.55, 0.72, 0.1, 0.16, 15], [-0.2, 1.08, -0.1, 0.24, 40]] as const).map(([x, y, z, q, t]) => box([q, q * 0.66, q * 0.84], [x, y, z], t % 20 ? '#5f4a38' : '#83735f', { r: q * 0.2, turn: [t / 3, t, 12] })),
  ])),
  site('rubble-chute', 'Rubble chute, 5 m', 'rubbish waste tube scaffold builder skip demolition hopper hanging', [0.734, 0.794, 4.75], { stands: 'wall', h: 1.4, tints: [{ name: 'Chute', tone: '#d9a72c' }] }, moved([0, -0.35, -0.032], [
    // the lowest and the highest can be looked into, and those between are shut where the next one goes in
    lathe([[0.19, 0], [0.265, 0.86], [0.275, 0.86], [0.275, 0.9], [0.25, 0.9], [0.18, 0.02], [0.19, 0]], 't1', { at: [0, 0.35, 0], ...row(2, 0, 3.2) }),
    lathe([[0.19, 0], [0.262, 0.85], [0.275, 0.86], [0.275, 0.9], [0.19, 0.9]], 't1', { at: [0, 1.15, 0], ...row(3, 0, 0.8) }),
    ...sides((k) => [box([0.012, 4.02, 0.012], [k * 0.283, 2.455, 0], STEEL), box([0.05, 0.05, 0.06], [k * 0.283, 1.16, 0], STEEL, row(5, 0, 0.8))]),
    // the hopper at its head, on a bracket against the wall
    facet([[-0.3, 4.4, 0.27], [0.3, 4.4, 0.27], [0.35, 4.75, 0.42], [-0.35, 4.75, 0.42]], 0.02, 't1'),
    facet([[-0.3, 4.4, 0.27], [-0.35, 4.75, 0.42], [-0.35, 5.1, -0.3], [-0.3, 4.4, -0.27]], 0.02, 't1'),
    facet([[0.3, 4.4, -0.27], [0.35, 5.1, -0.3], [0.35, 4.75, 0.42], [0.3, 4.4, 0.27]], 0.02, 't1'),
    facet([[0.3, 4.4, -0.27], [-0.3, 4.4, -0.27], [-0.35, 5.1, -0.3], [0.35, 5.1, -0.3]], 0.02, 't1'),
    // its floor, with the way down in it
    flat(holed([[0.307, 0.3], [-0.307, 0.3], [-0.307, -0.274], [0.307, -0.274]], oval(0.255, 0.255, 14)), 0.016, [0, 4.468, 0], 't1'),
    box([0.05, 0.6, 0.075], [-0.3, 4.72, -0.3275], IRON, row(2, 0.6)),
    box([0.7, 0.05, 0.05], [0, 4.45, -0.34], IRON),
  ])),
  site('drain-pipes', 'Drain pipes, bundle', 'underground drainage orange clay plastic 110 mm soil sewer lengths builder', [3, 0.56, 0.401], { tints: [{ name: 'Pipes', tone: '#c4622d' }] }, [
    // those of the middle row lie the other way round, or their sockets would not lie close
    ...([[4, 0.095, -90], [3, 0.191, 90], [4, 0.287, -90]] as const).map(([n, y, way]) => lathe([[0.055, -1.5], [0.055, 1.38], [0.0585, 1.39], [0.0585, 1.5], [0.047, 1.5], [0.047, -1.5], [0.055, -1.5]], 't1', { at: [0, y, -(n - 1) * 0.059], turn: [0, 0, way], ...row(n, 0, 0, 0.118) })),
    ...[-1, 0, 1].flatMap((k): Shape[] => [box([0.06, 0.04, 0.56], [k, 0.02, 0], PINE, row(2, 0, 0.36)), box([0.06, 0.4, 0.04], [k, 0.201, 0.258], PINE, row(2, 0, 0, -0.516))]),
  ]),
  site('steel-prop', 'Steel prop', 'adjustable jack post support lintel ceiling builder strut 2.4 m', [0.24, 0.15, 2.4], { tints: [{ name: 'Tube', tone: '#a8432f' }] }, [
    box([0.15, 0.008, 0.15], [0, 0.004, 0], STEEL),
    box([0.15, 0.008, 0.15], [0, 2.396, 0], STEEL),
    rod(0.03, 1.5, [0, 0.755, 0], 't1'),
    rod(0.024, 0.95, [0, 1.92, 0], '#9aa1a5'),
    rod(0.038, 0.09, [0, 1.464, 0], '#7b8286'),
    rod(0.007, 0.24, [0, 1.47, 0], STEEL, { turn: [0, 0, 90] }),
    rod(0.006, 0.13, [0, 1.535, 0], STEEL, { turn: [90, 0, 0] }),
    rod(0.006, 0.05, [0, 1.62, 0], '#3a3e42', { turn: [90, 0, 0], ...row(7, 0, 0.1) }),
  ]),
  site('generator-petrol', 'Generator, petrol', 'genny portable power site engine 110 230 volts camping frame backup', [0.693, 0.518, 0.542], { tints: [{ name: 'Tank', tone: '#c23b2e' }] }, moved([-0.003, 0, -0.005], [
    // a cage of tube, with the engine on one side, what makes the current on the other, and the tank over both
    ...sides((k) => [
      board([0.026, 0.026], [k * 0.33, 0.06, 0.24], [k * 0.33, 0.5, 0.24], '#2b2e31', { r: 0.009, ...row(2, 0, 0, -0.48) }),
      board([0.026, 0.026], [k * 0.33, 0.5, 0.25], [k * 0.33, 0.5, -0.25], '#2b2e31', { r: 0.009 }),
      board([0.026, 0.026], [k * 0.33, 0.07, 0.25], [k * 0.33, 0.07, -0.25], '#2b2e31', { r: 0.009 }),
      board([0.026, 0.026], [-0.34, k > 0 ? 0.5 : 0.07, 0.24], [0.34, k > 0 ? 0.5 : 0.07, 0.24], '#2b2e31', { r: 0.009, ...row(2, 0, 0, -0.48) }),
      box([0.05, 0.064, 0.05], [k * 0.27, 0.032, 0.2], RUBBER, { r: 0.012, ...row(2, 0, 0, -0.4) }),
    ]),
    box([0.65, 0.03, 0.47], [0, 0.075, 0], '#4a4f54'),
    box([0.24, 0.24, 0.3], [0.17, 0.21, -0.02], '#5a5f64', { r: 0.02 }),
    box([0.25, 0.012, 0.31], [0.17, 0.16, -0.02], '#8b9094', row(4, 0, 0.035)),
    rod(0.075, 0.04, [0.17, 0.22, 0.145], '#2b2e31', { turn: [90, 0, 0] }),
    rod(0.12, 0.3, [-0.12, 0.21, -0.02], '#3a3e42', { turn: [0, 0, 90] }),
    box([0.648, 0.14, 0.44], [0, 0.456, 0], 't1', { r: 0.034 }),
    rod(0.036, 0.024, [0.12, 0.53, 0], '#1d1f21'),
    box([0.1, 0.1, 0.12], [0.3, 0.3, -0.17], '#8b9094', { r: 0.02 }),
    // what is plugged into it: a blue one for 230 volts, a yellow one for 110, a switch and a dial
    box([0.335, 0.22, 0.03], [-0.1575, 0.24, 0.225], '#26282b', { r: 0.008 }),
    ...([[-0.24, '#2f6aa8'], [-0.15, '#2f6aa8'], [-0.06, '#e0b32b']] as const).map(([x, tone]) => rod(0.032, 0.03, [x, 0.2, 0.25], tone, { turn: [90, 0, 0] })),
    rod(0.022, 0.01, [-0.23, 0.3, 0.244], '#e4e4df', { turn: [90, 0, 0] }),
    box([0.04, 0.03, 0.012], [-0.15, 0.3, 0.244], '#c23b2e', row(2, 0.07)),
  ])),

  plugged('scissor-lift', 'Scissor lift, on charge', 'mewp cherry picker electric battery access platform powered working at height warehouse self propelled', [0.766, 1.824, 2.15], { solid: true, elec: { cls: 'I', fuse: 13, watts: 1000, sort: 'movable', lead: { detachable: true } }, tints: [{ name: 'Paint', tone: '#d9782b' }] }, moved([0, 0, 0.023], [
    box([0.7, 0.34, 1.76], [0, 0.29, 0], 't1', { r: 0.03 }),
    box([0.6, 0.06, 1.6], [0, 0.49, 0], '#3a3e42'),
    ...sides((k) => [
      ...wheel(0.15, 0.1, [k * 0.33, 0.15, 0.62], row(2, 0, 0, -1.24)),
      box([0.012, 0.22, 0.56], [k * 0.352, 0.31, 0], '#4a4f54', { r: 0.004 }),
      // two pairs of arms that cross, one on top of the other: folded, as it stands on its charger
      ...[0, 1].flatMap((i): Shape[] => {
        const [a, b] = [0.56 + i * 0.18, 0.72 + i * 0.18]
        return [board([0.035, 0.09], [k * 0.27, a, -0.66], [k * 0.27, b, 0.66], '#4a4f54'), board([0.035, 0.09], [k * 0.22, a, 0.66], [k * 0.22, b, -0.66], '#6b7177')]
      }),
      // rails round the platform
      box([0.035, 1.08, 0.035], [k * 0.36, 1.545, 0.84], 't1', { r: 0.008, ...row(3, 0, 0, -0.84) }),
      ...[1.545, 2.065].map((y) => box([0.036, 0.036, 1.71], [k * 0.36, y, 0], 't1', { r: 0.008 })),
      box([0.02, 0.14, 1.72], [k * 0.355, 1.095, 0], 't1'),
    ]),
    box([0.62, 0.056, 0.056], [0, 0.64, 0], STEEL, { r: 0.024, ...row(2, 0, 0.18) }),
    box([0.586, 0.056, 0.056], [0, 0.56, 0.66], STEEL, { r: 0.024, again: [{ n: 3, by: [0, 0.17, 0] }, { n: 2, by: [0, 0, -1.32] }] }),
    bar(0.045, [0, 0.56, -0.64], [0, 0.7, -0.05], IRON),
    bar(0.025, [0, 0.695, -0.07], [0, 0.8, 0.42], CHROME),
    box([0.74, 0.106, 1.74], [0, 0.972, 0], '#5a5f64', { r: 0.008 }),
    box([0.7, 0.036, 0.036], [0, 1.545, 0.84], 't1', { r: 0.008, again: [{ n: 2, by: [0, 0.52, 0] }, { n: 2, by: [0, 0, -1.68] }] }),
    box([0.7, 0.14, 0.02], [0, 1.095, 0.85], 't1', row(2, 0, 0, -1.7)),
    // what it is driven with, on the rail in front, and the rungs up to its gate behind
    box([0.2, 0.17, 0.1], [0.16, 1.98, 0.778], '#2b2e31', { r: 0.012 }),
    rod(0.016, 0.09, [0.12, 2.105, 0.77], BLACK),
    rod(0.018, 0.02, [0.21, 2.065, 0.78], RED),
    box([0.4, 0.03, 0.03], [0, 0.31, -0.92], STEEL, row(3, 0, 0.26)),
    box([0.03, 0.74, 0.03], [-0.19, 0.56, -0.92], STEEL, row(2, 0.38)),
    box([0.03, 0.03, 0.06], [-0.19, 0.21, -0.895], STEEL, { again: [{ n: 2, by: [0.38, 0, 0] }, { n: 2, by: [0, 0.2, 0] }] }),
    box([0.12, 0.09, 0.01], [-0.2, 0.36, 0.884], '#26282b', { r: 0.003 }),
  ])),
])
