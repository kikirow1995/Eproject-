// Tables, chairs and cabinets to eat at.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { disc, flip, shell } from './lounge'
import { bar, carcass, dark, doors, drawers, fronted, hoop, leg, lift, oblong, oval, PALE_GAP, SIDEWAYS, tube, vase } from './storage'
import { BLACK, BRASS, CHARCOAL, CHROME, DARK_WOOD, GLASS, IRON, LINEN, MUSTARD, NAVY, OAK, OATMEAL, RUST, SAGE, STEEL, TEAL, WALNUT, WHITE } from './tones'
import { box, cut, family, four, lathe, ring, row } from './write'

const table = family('item', 'Tables and desks', 'TBL')
const chair = family('item', 'Seating', 'CHR')
const stool = family('item', 'Seating', 'STL')
const bench = family('item', 'Seating', 'BEN')
const cabinet = family('item', 'Storage', 'CBD')

/** A foot that curls out from a post in the middle: [out from it, up]. */
const CLAW: P2[] = [[0.03, 0.24], [0.03, 0.13], [0.12, 0.115], [0.22, 0.075], [0.31, 0.02], [0.36, 0], [0.42, 0], [0.42, 0.028], [0.36, 0.05], [0.28, 0.105], [0.17, 0.17]]
/** A table that stands on one post, turned, with four feet: how high up its top starts. */
const post = (h: number, tone = 't2'): Shape[] => [
  lathe([[0.05, 0.1], [0.07, 0.14], [0.075, 0.24], [0.05, 0.27], [0.04, 0.34], [0.06, 0.46], [0.045, 0.56], [0.075, h - 0.04], [0.16, h - 0.02], [0.16, h]], tone),
  cut(CLAW, 0.05, [0, 0, 0], tone, { turn: SIDEWAYS }),
  cut(CLAW, 0.05, [0, 0, 0], tone, { turn: [0, 90, 0] }),
  cut(CLAW, 0.05, [0, 0, 0], tone),
  cut(CLAW, 0.05, [0, 0, 0], tone, { turn: [0, 180, 0] }),
]

/** A chair that is covered, on a frame and legs of wood, with three upright pads to its back. It faces the front. */
const COVERED: Shape[] = [
  bar(0.013, 0.4, [-0.19, 0.2, 0.241], 't2', { top: 0.02, ...row(2, 0.38) }),
  leg(0.013, 0.42, [-0.19, 0, -0.219], [7, 0], 't2', { top: 0.02, ...row(2, 0.38) }),
  box([0.44, 0.045, 0.45], [0, 0.402, 0.036], 't2', { r: 0.006 }),
  box([0.48, 0.09, 0.47], [0, 0.464, 0.046], 't1', { r: 0.034 }),
  box([0.45, 0.52, 0.06], [0, 0.72, -0.211], 't1', { r: 0.026, turn: [-10, 0, 0] }),
  box([0.147, 0.44, 0.05], [-0.145, 0.735, -0.183], 't1', { r: 0.022, turn: [-10, 0, 0], ...row(3, 0.145) }),
]
/** The back of a chair that is moulded in one: what is in the middle of it, and a half to each side that comes round to the front. All three lean back. */
const WINGED = cut([[-0.01, 0], [0.05, 0.02], [0.1, 0.08], [0.135, 0.17], [0.14, 0.27], [0.115, 0.35], [0.07, 0.395], [0.02, 0.41], [-0.015, 0.41]], 0.016, [0.09, 0.43, -0.212], 't1', { turn: [-11, -25, 0] })
const MOULDED: Shape[] = [cut([[-0.09, 0], [0.09, 0], [0.112, 0.41], [-0.112, 0.41]], 0.016, [0, 0.43, -0.212], 't1', { turn: [-11, 0, 0] }), WINGED, ...flip([WINGED])]
/** The plainest there is, for a whole set of them. */
const PLAIN: Shape[] = [
  box([0.034, 0.44, 0.034], [-0.19, 0.22, 0.2], 't2', { r: 0.004, ...row(2, 0.38) }),
  box([0.034, 0.88, 0.034], [-0.19, 0.44, -0.2], 't2', { r: 0.004, ...row(2, 0.38) }),
  box([0.43, 0.045, 0.43], [0, 0.455, 0.004], 't3', { r: 0.018 }),
  box([0.35, 0.09, 0.02], [0, 0.82, -0.2], 't2', { r: 0.006 }),
  box([0.35, 0.05, 0.018], [0, 0.66, -0.2], 't2', { r: 0.005 }),
]
/** A place in it, [across, out], when it looks so many quarters of the way round from the front. */
const round = ([a, b]: P2, quarters: number): P2 => {
  let [u, v] = [a, b]
  for (let i = 0; i < quarters; i++) [u, v] = [v, -u]
  return [mm(u) + 0, mm(v) + 0]
}
/** The same things turned to look another way, a quarter of the way round at a time, and put so far across and out. */
const turned = (parts: Shape[], quarters: number, x: number, z: number): Shape[] =>
  parts.map((q) => {
    const about = ([a, b, c]: V3): V3 => {
      const [u, v] = round([a, c], quarters)
      return [u, b, v]
    }
    const at = about(q.at)
    return {
      ...q,
      at: [mm(at[0] + x), at[1], mm(at[2] + z)],
      ...(q.again && { again: q.again.map((g) => ('by' in g ? { n: g.n, by: about(g.by) } : g)) }),
      ...(q.s === 'box' && quarters % 2 ? { size: [q.size[2], q.size[1], q.size[0]] } : {}),
    } as Shape
  })
/** A table of one size, square on its four legs. */
const plank = (w: number, d: number, h = 0.75): Shape[] => [
  box([w, 0.034, d], [0, h - 0.017, 0], 't1', { r: 0.007 }),
  box([0.066, h - 0.034, 0.066], [-w / 2 + 0.07, (h - 0.034) / 2, d / 2 - 0.07], 't2', { r: 0.006, ...four(w - 0.14, 0.14 - d) }),
  box([w - 0.2, 0.08, 0.02], [0, h - 0.073, d / 2 - 0.07], 't2', row(2, 0, 0, 0.14 - d)),
  box([0.02, 0.08, d - 0.2], [-w / 2 + 0.07, h - 0.073, 0], 't2', row(2, w - 0.14)),
]
/** A table and the chairs at it on the plan, each [how many quarters round it looks, across, out]: a seat with a bar along the back of it, and the table over the front of them all. */
const laidOut = (table: P2[], chairs: V3[]): P2[][] => [...chairs.flatMap(([q, x, z]) => [oblong(0.43, 0.43, 0, 0.004), oblong(0.42, 0.05, 0, -0.192)].map((ring) => ring.map((p): P2 => ((r) => [mm(r[0] + x), mm(r[1] + z)] as P2)(round(p, q))))), table]
const SET = [{ name: 'Table top', tone: OAK }, { name: 'Legs', tone: '#a87d4e' }, { name: 'Seats', tone: OATMEAL }]

/** A plate stood up against the back of a shelf. */
const plate = (at: V3, tone: string, size = 0.12, more = {}): Shape => lathe([[0, 0], [size, 0.012], [size * 0.62, 0.006], [0, 0.006]], tone, { at, turn: [78, 0, 0], ...more })
const cup = (at: V3, tone: string, more = {}): Shape => lathe([[0, 0], [0.02, 0], [0.036, 0.03], [0.04, 0.07], [0.036, 0.07], [0.018, 0.008], [0, 0.008]], tone, { at, ...more })
const glass = (at: V3, more = {}): Shape => lathe([[0, 0], [0.028, 0], [0.004, 0.008], [0.004, 0.07], [0.03, 0.1], [0.027, 0.15], [0, 0.085]], GLASS, { at, ...more })
const bottle = (at: V3, tone: string, more = {}): Shape => lathe([[0, 0], [0.036, 0], [0.036, 0.19], [0.014, 0.235], [0.014, 0.3], [0, 0.3]], tone, { at, ...more })

export const DINING: LibThing[] = [
  table('dining-table-round', 'Dining table, round', 'circular pedestal kitchen wooden 4 seater', [1.2, 1.2, 0.75], { top: true, tints: [{ name: 'Top', tone: OAK }, { name: 'Base', tone: WHITE }] }, [
    disc(0.6, 0.034, 0.75, 't1'),
    ...post(0.717),
  ]),
  table('dining-table-oval', 'Dining table, oval', 'tulip pedestal kitchen marble 6 seater modern', [1.7, 1.05, 0.74], { top: true, tints: [{ name: 'Top', tone: '#e6e3dd' }, { name: 'Base', tone: WHITE }] }, [
    cut(oval(32, 0.85, 0.525), 0.02, [0, 0.73, 0], 't1', { turn: [90, 0, 0] }),
    cut(oval(32, 0.82, 0.495), 0.014, [0, 0.714, 0], 't1', { turn: [90, 0, 0] }),
    lathe([[0, 0], [0.33, 0], [0.33, 0.01], [0.2, 0.03], [0.09, 0.09], [0.05, 0.22], [0.045, 0.42], [0.07, 0.58], [0.14, 0.68], [0.24, 0.71]], 't2'),
  ]),
  table('dining-table-square', 'Dining table, square', 'small kitchen wooden 2 4 seater cafe', [0.9, 0.9, 0.75], { top: true, tints: [{ name: 'Top', tone: OAK }, { name: 'Legs', tone: '#a87d4e' }] }, plank(0.9, 0.9)),
  table('dining-table-glass', 'Dining table, glass', 'see through clear modern metal frame kitchen 6 seater', [1.6, 0.9, 0.75], { top: true, above: [oblong(1.6, 0.9), oblong(1.44, 0.74)], tints: [{ name: 'Frame', tone: CHARCOAL }] }, [
    box([1.6, 0.012, 0.9], [0, 0.744, 0], GLASS, { r: 0.004 }),
    // a hoop of flat bar at each end, and two rails between them that the glass is on as well
    box([0.05, 0.03, 0.74], [-0.7, 0.723, 0], 't1', { r: 0.003, again: [{ n: 2, by: [1.4, 0, 0] }, { n: 2, by: [0, -0.708, 0] }] }),
    box([0.05, 0.69, 0.03], [-0.7, 0.369, 0.355], 't1', { r: 0.003, ...four(1.4, -0.71) }),
    box([1.36, 0.03, 0.04], [0, 0.723, 0.2], 't1', { r: 0.003, ...row(2, 0, 0, -0.4) }),
  ]),
  table('dining-table-extending', 'Dining table, extending', 'extendable pull out leaf wooden kitchen 6 8 seater', [2.0, 0.9, 0.76], { top: true, tints: [{ name: 'Top', tone: OAK }, { name: 'Legs', tone: WHITE }] }, [
    // its two halves, and the leaf that goes between them
    box([0.758, 0.034, 0.9], [-0.621, 0.743, 0], 't1', { r: 0.006, ...row(2, 1.242) }),
    box([0.476, 0.034, 0.9], [0, 0.743, 0], 't1', { r: 0.006 }),
    box([1.76, 0.085, 0.022], [0, 0.684, 0.37], 't2', row(2, 0, 0, -0.74)),
    box([0.022, 0.085, 0.72], [-0.88, 0.684, 0], 't2', row(2, 1.76)),
    lathe([[0, 0], [0.024, 0], [0.034, 0.05], [0.026, 0.09], [0.04, 0.32], [0.042, 0.5], [0.03, 0.53], [0.045, 0.57], [0.045, 0.6]], 't2', { at: [-0.88, 0, 0.37], ...four(1.76, -0.74) }),
    box([0.09, 0.135, 0.09], [-0.88, 0.6595, 0.37], 't2', { r: 0.006, ...four(1.76, -0.74) }),
  ]),
  table('dining-table-long', 'Dining table, long', 'farmhouse refectory banquet trestle rustic planks kitchen wooden 8 10 seater', [2.4, 1, 0.76], { top: true, tints: [{ name: 'Top', tone: '#a9794a' }, { name: 'Frame', tone: IRON }] }, [
    box([2.4, 0.044, 0.196], [0, 0.738, -0.402], 't1', { r: 0.007, ...row(5, 0, 0, 0.201) }),
    box([0.09, 0.03, 0.9], [-0.9, 0.7, 0], 't2', row(2, 1.8)),
    // legs that cross, with a bar from one pair to the other
    box([0.08, 0.916, 0.05], [-0.9, 0.35, 0], 't2', { turn: [43, 0, 0], r: 0.003, ...row(2, 1.8) }),
    box([0.076, 0.916, 0.05], [-0.9, 0.35, 0], 't2', { turn: [-43, 0, 0], r: 0.003, ...row(2, 1.8) }),
    box([1.8, 0.06, 0.04], [0, 0.35, 0], 't2', { r: 0.004 }),
  ]),
  table('dining-table-leaves', 'Dining table, drop leaf, folded', 'gateleg gate leg fold down small space saving kitchen wooden 2 4 seater', [0.95, 0.378, 0.75], { top: true, tints: [{ name: 'Wood', tone: WALNUT }] }, [
    box([0.95, 0.024, 0.3], [0, 0.738, 0], 't1', { r: 0.004 }),
    box([0.95, 0.46, 0.022], [0, 0.505, 0.166], 't1', { r: 0.005, turn: [-3, 0, 0] }),
    box([0.95, 0.46, 0.022], [0, 0.505, -0.166], 't1', { r: 0.005, turn: [3, 0, 0] }),
    box([0.8, 0.09, 0.22], [0, 0.681, 0], 't1'),
    lathe([[0, 0], [0.018, 0], [0.026, 0.04], [0.016, 0.07], [0.024, 0.2], [0.03, 0.34], [0.018, 0.38], [0.028, 0.42], [0.028, 0.65]], 't1', { at: [-0.37, 0, 0.09], ...four(0.74, -0.18) }),
    box([0.7, 0.028, 0.028], [0, 0.12, 0.09], 't1', { r: 0.004, ...row(2, 0, 0, -0.18) }),
  ]),
  table('dining-set-4', 'Dining table with four chairs', '4 seater set kitchen wooden seats together', [1.3, 1.634, 0.88], { top: true, above: laidOut(oblong(1.3, 0.8), [[2, -0.3, 0.6], [2, 0.3, 0.6], [0, -0.3, -0.6], [0, 0.3, -0.6]]), tints: SET }, [
    ...plank(1.3, 0.8),
    ...turned(PLAIN, 2, -0.3, 0.6),
    ...turned(PLAIN, 2, 0.3, 0.6),
    ...lift(PLAIN, -0.3, 0, -0.6),
    ...lift(PLAIN, 0.3, 0, -0.6),
  ]),
  table('dining-set-2', 'Dining table with two chairs', '2 seater set bistro breakfast small kitchen wooden seats together', [1.434, 0.75, 0.88], { top: true, above: laidOut(oblong(0.75, 0.75), [[1, -0.5, 0], [3, 0.5, 0]]), tints: SET }, [...plank(0.75, 0.75), ...turned(PLAIN, 1, -0.5, 0), ...turned(PLAIN, 3, 0.5, 0)]),
  table('dining-set-6', 'Dining table with six chairs', '6 seater set kitchen wooden seats together large', [1.8, 1.674, 0.88], { top: true, above: laidOut(oblong(1.8, 0.9), [-0.57, 0, 0.57].flatMap((x): V3[] => [[2, x, 0.62], [0, x, -0.62]])), tints: SET }, [
    ...plank(1.8, 0.9),
    ...turned(PLAIN, 2, 0, 0.62).map((q) => ({ ...q, at: [mm(q.at[0] - 0.57), q.at[1], q.at[2]], again: [...(q.again ?? []), ...row(3, 0.57).again] }) as Shape),
    ...lift(PLAIN, -0.57, 0, -0.62).map((q) => ({ ...q, again: [...(q.again ?? []), ...row(3, 0.57).again] }) as Shape),
  ]),
  table('dining-set-round', 'Dining table, round, with four chairs', '4 seater set circular kitchen wooden seats together', [1.674, 1.674, 0.88], { top: true, above: laidOut(oval(32, 0.55), [[0, 0, -0.62], [1, -0.62, 0], [2, 0, 0.62], [3, 0.62, 0]]), tints: SET }, [
    disc(0.55, 0.034, 0.75, 't1'),
    ...post(0.717),
    ...[0, 1, 2, 3].flatMap((i) => turned(PLAIN, i, [0, -0.62, 0, 0.62][i], [-0.62, 0, 0.62, 0][i])),
  ]),
  chair('dining-chair-covered', 'Dining chair, upholstered', 'padded fabric cloth cushioned kitchen seat side', [0.48, 0.562, 0.977], { tints: [{ name: 'Cover', tone: '#7a8a8c' }, { name: 'Legs', tone: DARK_WOOD }] }, COVERED),
  chair('dining-chair-moulded', 'Dining chair, plastic shell', 'moulded wooden legs modern scandinavian retro kitchen side office', [0.484, 0.524, 0.834], { tints: [{ name: 'Seat', tone: '#e4e2dc' }, { name: 'Legs', tone: '#c08a52' }] }, lift([
    leg(0.01, 0.43, [-0.21, 0, 0.2], [-12, -12], 't2', { top: 0.016 }),
    leg(0.01, 0.43, [0.21, 0, 0.2], [-12, 12], 't2', { top: 0.016 }),
    leg(0.01, 0.43, [-0.21, 0, -0.22], [12, -12], 't2', { top: 0.016 }),
    leg(0.01, 0.43, [0.21, 0, -0.22], [12, 12], 't2', { top: 0.016 }),
    box([0.44, 0.009, 0.009], [0, 0.24, -0.01], BLACK, { turn: [0, 45, 0] }),
    box([0.44, 0.009, 0.009], [0, 0.252, -0.01], BLACK, { turn: [0, -45, 0] }),
    box([0.26, 0.012, 0.26], [0, 0.405, -0.01], BLACK),
    lathe([[0, 0.412], [0.13, 0.414], [0.2, 0.434], [0.226, 0.468], [0.219, 0.473], [0.19, 0.448], [0.125, 0.43], [0, 0.427]], 't1'),
    ...MOULDED,
  ], 0, 0, 0.036)),
  chair('dining-chair-spindle', 'Dining chair, spindle back', 'windsor wooden kitchen farmhouse country stick', [0.44, 0.486, 0.902], { tints: [{ name: 'Wood', tone: '#a9794a' }] }, lift([
    box([0.44, 0.036, 0.42], [0, 0.437, 0.02], 't1', { r: 0.014 }),
    leg(0.012, 0.42, [-0.19, 0, 0.22], [-7, -6], 't1', { top: 0.018 }),
    leg(0.012, 0.42, [0.19, 0, 0.22], [-7, 6], 't1', { top: 0.018 }),
    leg(0.012, 0.42, [-0.19, 0, -0.2], [9, -6], 't1', { top: 0.018 }),
    leg(0.012, 0.42, [0.19, 0, -0.2], [9, 6], 't1', { top: 0.018 }),
    bar(0.009, 0.33, [0, 0.19, 0.196], 't1', { turn: [0, 0, 90], ...row(2, 0, 0, -0.366) }),
    bar(0.009, 0.36, [0, 0.19, 0.013], 't1', { turn: [90, 0, 0] }),
    ...[-0.17, -0.102, -0.034, 0.034, 0.102, 0.17].map((x) => leg(0.007, 0.42, [x, 0.445, -0.155], [-11, 0], 't1')),
    box([0.43, 0.075, 0.026], [0, 0.865, -0.236], 't1', { r: 0.01, turn: [-11, 0, 0] }),
  ], 0, 0, 0.011)),
  chair('dining-chair-carver', 'Dining chair with arms', 'carver armchair head of the table wooden upholstered kitchen', [0.574, 0.562, 0.977], { tints: [{ name: 'Cover', tone: SAGE }, { name: 'Wood', tone: WALNUT }] }, [
    ...COVERED,
    bar(0.013, 0.3, [-0.262, 0.53, 0.171], 't2', { top: 0.016, ...row(2, 0.524) }),
    box([0.05, 0.028, 0.45], [-0.262, 0.685, 0.005], 't2', { r: 0.011, ...row(2, 0.524) }),
    box([0.05, 0.045, 0.045], [-0.244, 0.402, 0.171], 't2', { r: 0.005, ...row(2, 0.488) }),
    // a post up each side of its back, that the arm goes into
    box([0.034, 0.36, 0.045], [-0.243, 0.565, -0.177], 't2', { r: 0.008, turn: [-10, 0, 0], ...row(2, 0.486) }),
  ]),
  stool('bar-stool', 'Bar stool', 'breakfast counter high kitchen island pub wooden backless', [0.366, 0.366, 0.75], { tints: [{ name: 'Seat', tone: OAK }, { name: 'Frame', tone: CHARCOAL }] }, [
    lathe([[0, 0.712], [0.155, 0.712], [0.17, 0.724], [0.17, 0.74], [0.16, 0.75], [0.1, 0.742], [0, 0.738]], 't1'),
    bar(0.012, 0.73, [0.133, 0.363, 0.133], 't2', { turn: [-6, 0, 6], ...ring(4) }),
    box([0.012, 0.022, 0.31], [0.157, 0.25, 0], 't2', ring(4)),
  ]),
  stool('bar-stool-back', 'Bar stool with a back', 'breakfast counter high chair kitchen island pub padded upholstered', [0.42, 0.479, 0.979], { tints: [{ name: 'Cover', tone: '#5f6f7a' }, { name: 'Legs', tone: IRON }, { name: 'Foot rail', tone: BRASS }] }, lift([
    box([0.42, 0.075, 0.4], [0, 0.65, 0.025], 't1', { r: 0.03 }),
    box([0.41, 0.33, 0.065], [0, 0.815, -0.19], 't1', { r: 0.029, turn: [-9, 0, 0] }),
    leg(0.011, 0.63, [-0.195, 0, 0.225], [-6, -4], 't2', { top: 0.016 }),
    leg(0.011, 0.63, [0.195, 0, 0.225], [-6, 4], 't2', { top: 0.016 }),
    leg(0.011, 0.63, [-0.195, 0, -0.215], [8, -4], 't2', { top: 0.016 }),
    leg(0.011, 0.63, [0.195, 0, -0.215], [8, 4], 't2', { top: 0.016 }),
    tube(0.01, 0.356, [-0.178, 0.24, 0.199], 't3', { turn: [0, 0, -90] }),
    bar(0.009, 0.38, [-0.178, 0.24, 0.008], 't2', { turn: [90, 0, 0], ...row(2, 0.356) }),
  ], 0, 0, 0.004)),
  stool('bar-stool-swivel', 'Bar stool, up and down', 'swivel gas lift adjustable chrome breakfast counter high salon kitchen island', [0.41, 0.41, 0.9], { above: [oval(24, 0.205), hoop(0.17, 0.05, 92)], tints: [{ name: 'Seat', tone: '#2c2e31' }, { name: 'Metal', tone: CHROME }] }, [
    lathe([[0, 0], [0.2, 0], [0.205, 0.01], [0.12, 0.028], [0.035, 0.045], [0.032, 0.3], [0, 0.3]], 't2'),
    bar(0.018, 0.4, [0, 0.48, 0], 't2'),
    lathe([[0, 0.65], [0.09, 0.65], [0.18, 0.69], [0.195, 0.72], [0.18, 0.745], [0, 0.735]], 't1'),
    ...shell(7, 150, 0.172, [0.122, 0.2, 0.045], 0.7, 't1', 0, 0.018),
    // the ring for your feet
    lathe([[0.112, 0.255], [0.124, 0.255], [0.124, 0.267], [0.112, 0.267], [0.112, 0.255]], 't2', { at: [0, 0, 0.06] }),
    box([0.018, 0.016, 0.16], [0, 0.262, 0.1], 't2'),
  ]),
  bench('dining-bench', 'Dining bench', 'long wooden seat kitchen farmhouse', [1.4, 0.36, 0.46], { tints: [{ name: 'Seat', tone: OAK }, { name: 'Legs', tone: '#a87d4e' }] }, [
    box([1.4, 0.034, 0.36], [0, 0.443, 0], 't1', { r: 0.008 }),
    box([0.06, 0.426, 0.06], [-0.64, 0.213, 0.12], 't2', { r: 0.006, ...four(1.28, -0.24) }),
    box([1.22, 0.06, 0.02], [0, 0.396, 0.12], 't2', row(2, 0, 0, -0.24)),
    box([0.02, 0.06, 0.18], [-0.64, 0.396, 0], 't2', row(2, 1.28)),
    box([1.26, 0.035, 0.022], [0, 0.12, 0], 't2', { r: 0.004 }),
    box([0.022, 0.035, 0.2], [-0.64, 0.12, 0], 't2', { r: 0.004, ...row(2, 1.28) }),
  ]),
  chair('high-chair', 'High chair', 'highchair baby toddler child feeding tray kitchen', [0.528, 0.584, 0.984], { tints: [{ name: 'Wood', tone: '#c9a675' }, { name: 'Tray', tone: WHITE }, { name: 'Cushion', tone: SAGE }] }, lift([
    leg(0.014, 0.6, [-0.25, 0, 0.27], [-10, -7], 't1', { top: 0.02 }),
    leg(0.014, 0.6, [0.25, 0, 0.27], [-10, 7], 't1', { top: 0.02 }),
    leg(0.014, 0.6, [-0.25, 0, -0.27], [10, -7], 't1', { top: 0.02 }),
    leg(0.014, 0.6, [0.25, 0, -0.27], [10, 7], 't1', { top: 0.02 }),
    box([0.4, 0.05, 0.022], [0, 0.3, 0.216], 't1', { r: 0.006 }),
    box([0.42, 0.022, 0.12], [0, 0.275, 0.24], 't1', { r: 0.006 }),
    box([0.36, 0.03, 0.34], [0, 0.575, 0], 't1', { r: 0.01 }),
    box([0.33, 0.05, 0.3], [0, 0.605, 0.005], 't3', { r: 0.022 }),
    box([0.33, 0.38, 0.05], [0, 0.785, -0.165], 't3', { r: 0.022, turn: [-7, 0, 0] }),
    box([0.37, 0.4, 0.022], [0, 0.785, -0.2], 't1', { r: 0.008, turn: [-7, 0, 0] }),
    box([0.022, 0.05, 0.36], [-0.187, 0.755, -0.005], 't1', { r: 0.008, ...row(2, 0.374) }),
    bar(0.01, 0.17, [-0.187, 0.66, 0.13], 't1', row(2, 0.374)),
    // the tray, with a lip round it for what is spilt
    box([0.48, 0.02, 0.27], [0, 0.785, 0.165], 't2', { r: 0.007 }),
    box([0.48, 0.026, 0.02], [0, 0.803, 0.29], 't2', { r: 0.008, ...row(2, 0, 0, -0.25) }),
    box([0.02, 0.026, 0.25], [-0.23, 0.803, 0.165], 't2', { r: 0.008, ...row(2, 0.46) }),
    cut([[-0.05, 0], [0.05, 0], [0.018, 0.012], [0.018, 0.15], [-0.018, 0.15], [-0.018, 0.012]], 0.02, [0, 0.63, 0.13], CHARCOAL),
  ], 0, 0, -0.008)),
  table('breakfast-bar', 'Breakfast bar', 'kitchen island counter high table peninsula worktop shelves', [1.5, 0.6, 1.05], { top: true, solid: true, above: [oblong(1.5, 0.6), oblong(1.44, 0.345, 0, -0.115)], tints: [{ name: 'Worktop', tone: OAK }, { name: 'Paint', tone: '#5f7079' }] }, [
    box([1.5, 0.04, 0.6], [0, 1.03, 0], 't1', { r: 0.006 }),
    box([0.04, 1.012, 0.34], [-0.7, 0.506, -0.115], 't2', { r: 0.003, ...row(2, 1.4) }),
    box([1.38, 1.0, 0.02], [0, 0.505, 0.04], 't2'),
    box([1.376, 0.02, 0.3], [0, 0.08, -0.115], 't1', row(3, 0, 0.31)),
    // boarded on the side that is sat at
    box([0.148, 0.88, 0.014], [-0.6025, 0.52, 0.053], 't2', { r: 0.005, ...row(9, 0.1506) }),
    box([1.38, 0.09, 0.022], [0, 0.05, 0.058], 't2', { r: 0.004 }),
    cut([[0, 0], [0.024, 0], [0.2, 0.17], [0.2, 0.194], [0, 0.194]], 0.04, [-0.5, 0.817, 0.05], 't1', { turn: SIDEWAYS, ...row(3, 0.5) }),
  ]),
  cabinet('dresser', 'Dresser', 'welsh kitchen farmhouse plate rack hutch cupboard shelves drawers crockery', [1.24, 0.46, 1.925], { solid: true, above: [...fronted(1.24, 0.46, 3), oblong(1.24, 0.29, 0, -0.085)], tints: [{ name: 'Paint', tone: '#7d8f86' }, { name: 'Wood', tone: OAK }, { name: 'Handles', tone: '#3a3530' }] }, [
    box([1.24, 0.03, 0.45], [0, 0.885, -0.005], 't2', { r: 0.007 }),
    carcass(1.2, 0.46, 0.07, 0.872),
    box([1.22, 0.076, 0.415], [0, 0.038, -0.019], 't1', { r: 0.008 }),
    dark(1.16, 0.46, 0.09, 0.86, PALE_GAP),
    ...drawers([0, 1.16], 0.46, [0.68, 0.86], [3], 't1', 't3'),
    ...doors([0, 1.16], 0.46, [0.09, 0.675], 3, 't1', 't3', 0.52),
    // shelves over it, for plates to stand on and cups to hang from
    box([0.026, 0.99, 0.25], [-0.577, 1.39, -0.103], 't1', { r: 0.003, ...row(2, 1.154) }),
    box([1.14, 0.98, 0.014], [0, 1.39, -0.218], 't2'),
    box([1.13, 0.022, 0.2], [0, 1.2, -0.118], 't2', { r: 0.003, ...row(2, 0, 0.34) }),
    box([1.24, 0.05, 0.29], [0, 1.9, -0.085], 't1', { r: 0.02 }),
    box([1.2, 0.06, 0.255], [0, 1.86, -0.1], 't1', { r: 0.006 }),
    box([1.13, 0.012, 0.012], [0, 1.27, -0.03], 't2', row(2, 0, 0.34)),
    ...[1.214, 1.554].map((y, i) => plate([-0.42, mm(y + 0.107), -0.185], i ? '#d9dfe0' : '#e9e6dd', 0.115, row(4, 0.28))),
    lathe([[0, 0], [0.05, 0], [0.09, 0.05], [0.1, 0.1], [0.094, 0.1], [0.045, 0.01], [0, 0.01]], RUST, { at: [-0.36, 0.9, -0.09] }),
    cup([0.1, 0.9, -0.05], NAVY, row(3, 0.12)),
    vase([-0.1, 0.9, -0.1], MUSTARD),
  ]),
  cabinet('glass-cabinet', 'Glass cabinet', 'display china crockery vitrine glazed doors dining room lounge ornaments', [0.92, 0.42, 1.85], { solid: true, above: fronted(0.92, 0.42, 2), tints: [{ name: 'Wood', tone: WALNUT }, { name: 'Handles', tone: BRASS }, { name: 'Inside', tone: '#d8cdb8' }] }, [
    box([0.92, 0.04, 0.42], [0, 1.83, 0], 't1', { r: 0.012 }),
    carcass(0.88, 0.42, 0.06, 0.52),
    box([0.9, 0.066, 0.385], [0, 0.033, -0.016], 't1', { r: 0.006 }),
    dark(0.84, 0.42, 0.08, 0.5, '#2b1f17'),
    ...doors([0, 0.84], 0.42, [0.08, 0.5], 2, 't1', 't2', 0.4),
    // the top of it: a door to each side, of which there is a frame and no more
    box([0.024, 1.3, 0.36], [-0.428, 1.165, -0.022], 't1', row(2, 0.856)),
    box([0.84, 1.29, 0.014], [0, 1.165, -0.191], 't3'),
    box([0.83, 1.28, 0.008], [0, 1.165, -0.199], '#4a3323'),
    box([0.83, 0.02, 0.3], [0, 0.525, -0.03], 't3'),
    box([0.83, 0.014, 0.28], [0, 0.93, -0.045], GLASS, row(3, 0, 0.3)),
    box([0.04, 1.29, 0.022], [-0.402, 1.162, 0.17], 't1', { r: 0.004, ...row(2, 0.382) }),
    box([0.04, 1.29, 0.022], [0.02, 1.162, 0.17], 't1', { r: 0.004, ...row(2, 0.382) }),
    box([0.345, 0.045, 0.02], [-0.211, 0.54, 0.17], 't1', { r: 0.004, again: [{ n: 2, by: [0.422, 0, 0] }, { n: 2, by: [0, 1.245, 0] }] }),
    box([0.345, 0.014, 0.014], [-0.211, 0.937, 0.17], 't1', { again: [{ n: 2, by: [0.422, 0, 0] }, { n: 3, by: [0, 0.3, 0] }] }),
    bar(0.008, 0.024, [-0.024, 1.1, 0.19], 't2', { top: 0.013, turn: [90, 0, 0], ...row(2, 0.048) }),
    plate([-0.21, 0.647, -0.155], TEAL, 0.115),
    plate([0.21, 1.349, -0.155], '#e9e6dd', 0.115),
    glass([-0.3, 0.937, -0.03], row(2, 0.16)),
    glass([-0.32, 1.537, -0.03], row(4, 0.2)),
    cup([0.12, 0.937, -0.03], RUST, row(3, 0.1)),
    vase([0.21, 0.535, -0.05], MUSTARD),
    lathe([[0, 0], [0.05, 0], [0.09, 0.05], [0.1, 0.1], [0.094, 0.1], [0.045, 0.01], [0, 0.01]], LINEN, { at: [-0.21, 1.237, -0.04] }),
  ]),
  cabinet('drinks-trolley', 'Drinks trolley', 'bar cart cocktail gin serving wheels brass glasses bottles', [0.758, 0.404, 1.029], { tints: [{ name: 'Frame', tone: BRASS }, { name: 'Shelves', tone: '#e6e3dd' }] }, lift([
    bar(0.011, 0.76, [-0.36, 0.44, 0.17], 't1', four(0.72, -0.34)),
    box([0.72, 0.018, 0.36], [0, 0.72, 0], 't2', { r: 0.003, ...row(2, 0, -0.48) }),
    tube(0.007, 0.72, [-0.36, 0.78, 0.17], 't1', { turn: [0, 0, -90], again: [{ n: 2, by: [0, 0, -0.34] }, { n: 2, by: [0, -0.48, 0] }] }),
    tube(0.007, 0.34, [-0.36, 0.78, -0.17], 't1', { turn: [90, 0, 0], again: [{ n: 2, by: [0.72, 0, 0] }, { n: 2, by: [0, -0.48, 0] }] }),
    bar(0.009, 0.36, [0.378, 0.8, 0], 't1', { turn: [90, 0, 0] }),
    bar(0.032, 0.018, [-0.36, 0.032, 0.17], '#232427', { turn: [0, 0, 90], ...four(0.72, -0.34) }),
    box([0.012, 0.04, 0.03], [-0.36, 0.06, 0.17], 't1', four(0.72, -0.34)),
    bottle([-0.27, 0.729, -0.06], '#3f5a44'),
    bottle([-0.17, 0.729, -0.09], '#8a5a2c'),
    bottle([-0.2, 0.729, 0.03], '#cfd9dc'),
    glass([0.06, 0.729, 0.06], { again: [{ n: 2, by: [0.1, 0, 0] }, { n: 2, by: [0, 0, -0.11] }] }),
    bottle([-0.24, 0.249, -0.04], '#3b2430', row(3, 0.12)),
    lathe([[0, 0], [0.07, 0], [0.1, 0.17], [0.105, 0.17], [0.098, 0.17], [0.066, 0.01], [0, 0.01]], STEEL, { at: [0.24, 0.249, 0] }),
  ], -0.009, 0, 0)),
  cabinet('wine-rack', 'Wine rack', 'bottles holder cube cross wooden kitchen cellar dining', [0.6, 0.28, 0.64], { top: true, tints: [{ name: 'Wood', tone: OAK }] }, [
    box([0.6, 0.02, 0.28], [0, 0.63, 0], 't1', { r: 0.003 }),
    box([0.6, 0.02, 0.28], [0, 0.05, 0], 't1', { r: 0.003 }),
    box([0.02, 0.56, 0.278], [-0.29, 0.34, 0], 't1', row(2, 0.58)),
    box([0.79, 0.016, 0.274], [0, 0.34, 0], 't1', { turn: [0, 0, 45] }),
    box([0.79, 0.016, 0.27], [0, 0.34, 0], 't1', { turn: [0, 0, -45] }),
    box([0.04, 0.04, 0.04], [-0.26, 0.02, 0.1], 't1', { r: 0.004, ...four(0.52, -0.2) }),
    // the bottles, each lying where the ones under it leave it room
    ...(
      [
        [-0.112, 0.097, 4, 0.075, 0],
        [-0.075, 0.157, 3, 0.075, 0],
        [-0.243, 0.17, 3, 0.053, 0.053],
        [0.243, 0.17, 3, -0.053, 0.053],
        [0, 0.404, 3, 0.053, 0.053],
        [-0.053, 0.457, 2, 0.053, 0.053],
      ] as const
    ).map(([x, y, n, by, up], i) => lathe([[0, 0], [0.038, 0], [0.038, 0.17], [0.015, 0.212], [0.015, 0.271], [0, 0.271]], i % 3 === 1 ? '#5a2230' : i % 3 ? '#2d3b2f' : '#38503c', { at: [x, y, i % 2 ? -0.136 : -0.138], turn: [90, 0, 0], ...row(n, by, up) })),
  ]),
]
