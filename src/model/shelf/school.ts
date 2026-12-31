// Desks, benches and pegs for a school, a hall or a church.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { neck } from './bar'
import { arc, bent, carcass, castors, chairAbove, GAP, lying, oblong, plan, pressed, side, times } from './office'
import { flat, holed, oval, soft, square, turned } from './outlines'
import { folds, lean, pleats } from './shop'
import { fronted } from './storage'
import { BIRCH, BLACK, BLUE, BRASS, CHARCOAL, CHROME, GLASS, GREEN, IRON, LIGHT_GREY, OAK, PINE, RED, STAINLESS, STEEL, WHITE, YELLOW } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const school = family('item', 'School', 'SCH')
const chair = family('item', 'Seating', 'CHR')
const stool = family('item', 'Seating', 'STL')
const bench = family('item', 'Seating', 'BEN')
const table = family('item', 'Tables and desks', 'TBL')
const desk = family('item', 'Tables and desks', 'DSK')
const store = family('item', 'Storage', 'STG')
const cabinet = family('item', 'Storage', 'CBD')
const board = family('item', 'Office', 'WHB')
const trolley = family('item', 'Warehouse', 'TRL')
const ornament = family('item', 'Decoration', 'ORN')

const TOP = { name: 'Top', tone: '#d9cbb0' }
const FRAME = { name: 'Frame', tone: '#5b6066' }
const WOOD = { name: 'Wood', tone: OAK }

/** A chair in one piece of plastic on two bent legs: `k` is how big, beside one for somebody grown up, and it looks to the front or, with -1, away. */
const shell = (k: number, [x, y, z]: V3 = [0, 0, 0], way = 1, tone = 't1', frame = 't2', more: Pick<Shape, 'again'> = {}): Shape[] => {
  const of = (line: P2[]) => line.map(([a, b]): P2 => [(a + 0.012) * k * way, b * k])
  return [
    ...pressed(of([[0.218, 0.444], [-0.1, 0.432], [-0.16, 0.45], [-0.195, 0.52], [-0.235, 0.82]]), 0.4 * k, 0.014, [x, y, z], tone, { r: 0.065 * k, slot: 0.11 * k, ...more }),
    side(bent(of([[0.2, 0], [0.15, 0.424], [-0.13, 0.418], [-0.215, 0]]), 0.02), 0.02, [x - 0.17 * k, y + 0.002, z], frame, times(row(2, 0.34 * k), more)),
  ]
}

/** `on` is the millimetre that rounding leaves its middle out by. */
const pupilChair = (id: string, name: string, k: number, size: V3, on = 0) =>
  chair(id, name, 'pupil classroom poly plastic stacking student child class', size, { tints: [{ name: 'Seat', tone: '#3f6a8f' }, FRAME], above: plan(chairAbove(size[0], size[1])) }, shell(k, [0, 0, on]))

const pupilTable = (w: number): Shape[] => [
  box([w, 0.02, 0.55], [0, 0.7, 0], 't1', { r: 0.005 }),
  box([w - 0.07, 0.04, 0.02], [0, 0.67, 0.235], 't2', row(2, 0, 0, -0.47)),
  box([0.02, 0.04, 0.45], [0.045 - w / 2, 0.67, 0], 't2', row(2, w - 0.09)),
  box([0.026, 0.69, 0.026], [0.045 - w / 2, 0.345, 0.235], 't2', { r: 0.006, ...four(w - 0.09, -0.47) }),
]

/** Eight sides, flat to the front: `r` is how far each corner is from the middle. */
const eight = (r: number): P2[] => arc(r, 22.5, 337.5, 7)
/** The same parts in another place: so far to the right, and so far forward. */
const moved = (parts: Shape[], x: number, z: number): Shape[] => parts.map((p) => ({ ...p, at: [mm(p.at[0] + x), p.at[1], mm(p.at[2] + z)] }))

/** One layer of a vaulting box, 20 cm high from `y` up: four boards that lean in to one another, places to lift it by, and the dark line under the next one. */
const vaulting = (y: number, lifts: boolean): Shape[] => {
  // half its width and half its depth, so far up: 129 by 91 cm on the floor, 117 by 42 under the pad
  const half = (up: number): P2 => [0.645 - (0.06 * (up - 0.03)) / 0.82, 0.455 - (0.245 * (up - 0.03)) / 0.82]
  const [[a, b], [c, d]] = [half(y), half(y + 0.199)]
  const board = (foot: number, top: number, out: number, out2: number, round: number): Shape[] => {
    const [tip, long, r] = [Math.atan2(out - out2, 0.199), Math.hypot(0.199, out - out2), (round * Math.PI) / 180]
    // a place on it: so far across, up it and out of it, from the middle of its foot
    const at = (x: number, up: number, off: number): V3 => {
      const z = out - up * Math.sin(tip) + off * Math.cos(tip)
      return [z * Math.sin(r) + x * Math.cos(r), y + up * Math.cos(tip) + off * Math.sin(tip), z * Math.cos(r) - x * Math.sin(r)]
    }
    const turn: V3 = [mm((-tip * 180) / Math.PI), round, 0]
    return [
      cut([[-foot, 0], [foot, 0], [top, long], [-top, long]], 0.02, at(0, 0, -0.01), 't1', { turn }),
      ...(lifts && round % 180 === 0 ? [-0.34, 0.34].map((x) => box([0.17, 0.04, 0.008], at(x, long * 0.52, -0.002), '#3b2d20', { r: 0.003, turn })) : []),
    ]
  }
  return [...board(a, c, b, d, 0), ...board(b, d, a, c, 90), ...board(a, c, b, d, 180), ...board(b, d, a, c, -90), ...(lifts ? [box([c * 2 - 0.016, 0.012, d * 2 - 0.016], [0, y + 0.202, 0], '#3b2d20')] : [])]
}

/** A backboard with its ring and net: how far forward the face of the board is, and how high its foot is. */
const hoop = (z: number, y: number): Shape[] => [
  box([1.2, 0.9, 0.03], [0, y + 0.45, z - 0.105], WHITE, { r: 0.004 }),
  box([0.59, 0.04, 0.006], [0, y + 0.19, z - 0.0885], '#c4502f', row(2, 0, 0.41)),
  box([0.04, 0.45, 0.006], [-0.275, y + 0.395, z - 0.0885], '#c4502f', row(2, 0.55)),
  box([1.188, 0.03, 0.006], [0, y + 0.02, z - 0.0885], '#c4502f', row(2, 0, 0.86)),
  box([0.16, 0.12, 0.14], [0, y + 0.18, z - 0.03], '#d9702b', { r: 0.01 }),
  lathe([[0.225, 0.2], [0.243, 0.2], [0.243, 0.218], [0.225, 0.218], [0.225, 0.2]], '#d9702b', { at: [0, y, mm(z + 0.27)] }),
  // the net: strings that cross one another on the way down
  ...[1, -1].flatMap((k) =>
    Array.from({ length: 8 }, (_, i): Shape => {
      const a = (i * 45 * Math.PI) / 180
      const [p, q]: V3[] = [[0.23 * Math.sin(a), y + 0.2, 0.23 * Math.cos(a)], [0.15 * Math.sin(a + k * 0.75), y - 0.2, 0.15 * Math.cos(a + k * 0.75)]]
      const [dx, dy, dz] = [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
      const long = Math.hypot(dx, dy, dz)
      return box([0.007, long, 0.007], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + z + 0.27], '#e6e4de', { turn: [mm((Math.atan2(dz, dy) * 180) / Math.PI), 0, mm((-Math.asin(dx / long) * 180) / Math.PI)] })
    }),
  ),
]

export const SCHOOL: LibThing[] = [
  // ───────────────────────── The classroom ─────────────────────────
  table('pupil-table', 'School table for two', 'pupil classroom desk double student class exam', [1.1, 0.55, 0.71], { top: true, tints: [TOP, FRAME] }, pupilTable(1.1)),
  table('pupil-table-single', 'School table for one', 'pupil classroom desk single student class exam', [0.6, 0.55, 0.71], { top: true, tints: [TOP, FRAME] }, pupilTable(0.6)),
  pupilChair('pupil-chair', 'School chair, eleven and over', 1, [0.4, 0.46, 0.821]),
  pupilChair('pupil-chair-middle', 'School chair, seven to eleven', 0.866, [0.346, 0.4, 0.711]),
  pupilChair('pupil-chair-small', 'School chair, four to six', 0.702, [0.281, 0.324, 0.576], 0.001),
  table('pupil-set', 'School table with two chairs', 'pupil classroom desk double student class seats', [1.1, 0.97, 0.821], { tints: [TOP, FRAME, { name: 'Seats', tone: '#3f6a8f' }], above: plan([...chairAbove(0.4, 0.46, -0.27, 0.255, -1), ...chairAbove(0.4, 0.46, 0.27, 0.255, -1), oblong(0, -0.21, 1.1, 0.55)]) }, [
    ...moved(pupilTable(1.1), 0, -0.21),
    ...shell(1, [-0.27, 0, 0.255], -1, 't3', 't2', row(2, 0.54)),
  ]),
  desk('teacher-desk', "Teacher's desk", 'school classroom drawers modesty panel lecturer', [1.5, 0.75, 0.74], { top: true, tints: [{ name: 'Wood', tone: '#c9a878' }, { name: 'Handles', tone: '#5b6066' }], above: plan([oblong(0, 0, 1.5, 0.75), oblong(0.48, 0.361, 0.42, 0.028)]) }, [
    box([1.5, 0.028, 0.75], [0, 0.726, 0], 't1', { r: 0.004 }),
    box([0.44, 0.69, 0.62], [0.48, 0.361, -0.01], 't1', { r: 0.003 }),
    box([0.41, 0.63, 0.012], [0.48, 0.365, 0.302], GAP),
    box([0.402, 0.18, 0.016], [0.48, 0.17, 0.313], 't1', { r: 0.003 }),
    box([0.402, 0.18, 0.016], [0.48, 0.36, 0.313], 't1', { r: 0.003, ...row(2, 0, 0.2) }),
    box([0.12, 0.018, 0.022], [0.48, 0.2, 0.328], 't2', { r: 0.005, ...row(3, 0, 0.196) }),
    box([0.028, 0.712, 0.62], [-0.68, 0.356, -0.01], 't1', { r: 0.003 }),
    box([0.94, 0.46, 0.018], [-0.2, 0.48, -0.25], 't1'),
  ]),
  school('science-bench', 'Science bench with a sink and gas taps', 'lab laboratory chemistry physics biology classroom', [1.8, 0.75, 1.171], { solid: true, tints: [{ name: 'Cupboards', tone: '#c9ced0' }, { name: 'Top', tone: '#303437' }], above: plan([
    square(1.8, 0.75),
    square(0.34, 0.32, 0.63, 0.015),
    oval(0.022, 0.022, 8, 0.63, 0.015),
    square(0.022, 0.18, 0.63, -0.14),
    ...[-0.5, 0.1].flatMap((x) => [oval(0.022, 0.022, 8, x, -0.12), square(0.15, 0.016, x, -0.12)]),
  ]) }, [
    box([1.74, 0.1, 0.56], [0, 0.05, 0], IRON),
    // the cupboards and the top each have a hole in them, and the sink hangs in it
    lying(holed(square(1.76, 0.6), square(0.37, 0.35, 0.63, 0.015), [0.63, -0.3]), 0.762, 0.481, 't1'),
    box([1.73, 0.7, 0.01], [0, 0.475, 0.299], GAP),
    box([0.424, 0.69, 0.016], [-0.6495, 0.475, 0.311], 't1', { r: 0.004, ...row(4, 0.433) }),
    box([0.014, 0.13, 0.02], [-0.482, 0.66, 0.327], CHROME, { r: 0.004, ...row(2, 0.866) }),
    box([0.014, 0.13, 0.02], [-0.384, 0.66, 0.327], CHROME, { r: 0.004, ...row(2, 0.866) }),
    lying(holed(square(1.8, 0.75), square(0.34, 0.32, 0.63, 0.015), [0.63, -0.375]), 0.04, 0.88, 't2'),
    lying(holed(square(0.368, 0.348, 0.63, 0.015), square(0.346, 0.326, 0.63, 0.015)), 0.2, 0.764, '#2a2e31'),
    box([0.36, 0.012, 0.34], [0.63, 0.674, 0.015], '#23272a'),
    rod(0.022, 0.006, [0.63, 0.682, 0.015], CHROME),
    side(bent(neck(-0.22, 0.9, 1.08, 0.16), 0.022), 0.022, [0.63, 0, 0], CHROME),
    box([0.05, 0.012, 0.012], [0.655, 0.96, -0.22], CHROME, { r: 0.003 }),
    // each gas tap is a post with two mouths and two yellow levers
    rod(0.022, 0.12, [-0.5, 0.96, -0.12], BRASS, row(2, 0.6)),
    box([0.15, 0.016, 0.016], [-0.5, 0.99, -0.12], BRASS, { r: 0.004, ...row(2, 0.6) }),
    box([0.014, 0.03, 0.05], [-0.535, 1.008, -0.12], YELLOW, { r: 0.004, ...times(row(2, 0.07), row(2, 0.6)) }),
  ]),
  school('fume-cupboard', 'Fume cupboard', 'lab laboratory chemistry extraction hood ventilated ducted science prep room college', [1.2, 0.76, 2.2], { solid: true, tints: [{ name: 'Cupboard', tone: '#e3e6e6' }, { name: 'Top', tone: '#303437' }], above: plan([
    square(1.2, 0.76), square(1.08, 0.56, 0, -0.06), oval(0.125, 0.125, 16, 0, -0.1), square(1.08, 0.04, 0, 0.28),
  ]) }, [
    box([1.14, 0.1, 0.6], [0, 0.05, -0.03], IRON),
    box([1.2, 0.77, 0.67], [0, 0.48, -0.045], 't1', { r: 0.004 }),
    box([1.17, 0.67, 0.006], [0, 0.435, 0.291], GAP),
    box([0.578, 0.656, 0.016], [-0.293, 0.435, 0.302], 't1', { r: 0.004, ...row(2, 0.586) }),
    box([0.014, 0.13, 0.022], [-0.05, 0.65, 0.319], CHROME, { r: 0.004, ...row(2, 0.1) }),
    // gas to one side and water to the other, turned on from outside
    rod(0.02, 0.03, [-0.42, 0.818, 0.304], YELLOW, { turn: [90, 0, 0], ...row(2, 0.1) }),
    rod(0.02, 0.03, [0.42, 0.818, 0.304], GREEN, { turn: [90, 0, 0] }),
    box([1.2, 0.04, 0.76], [0, 0.88, 0], 't2', { r: 0.004 }),
    // the chamber: two sides, a back with slots that the air goes out by, and a light over it
    box([0.06, 1.05, 0.68], [-0.57, 1.425, -0.04], 't1', { r: 0.003, ...row(2, 1.14) }),
    box([1.1, 1.05, 0.03], [0, 1.425, -0.365], 't1'),
    box([1.02, 0.84, 0.01], [0, 1.41, -0.345], LIGHT_GREY),
    box([0.9, 0.022, 0.006], [0, 1.14, -0.339], GAP, row(2, 0, 0.42)),
    box([0.86, 0.03, 0.14], [0, 1.94, 0.02], '#fff6df', { glow: 0.8 }),
    // the window slides up and down in front of it, and is half way
    box([0.03, 1.06, 0.05], [-0.525, 1.425, 0.27], STAINLESS, { r: 0.004, ...row(2, 1.05) }),
    box([1.03, 0.6, 0.01], [0, 1.66, 0.268], GLASS),
    box([1.03, 0.036, 0.05], [0, 1.36, 0.276], STAINLESS, { r: 0.01 }),
    box([1.2, 0.2, 0.7], [0, 2.05, -0.03], 't1', { r: 0.006 }),
    box([0.26, 0.1, 0.012], [0.4, 2.05, 0.325], CHARCOAL, { r: 0.004 }),
    box([0.07, 0.024, 0.006], [0.34, 2.055, 0.333], '#58c98a', { glow: 0.7 }),
    rod(0.013, 0.014, [0.43, 2.055, 0.336], LIGHT_GREY, { turn: [90, 0, 0], ...row(2, 0.05) }),
    rod(0.125, 0.07, [0, 2.165, -0.1], STEEL),
    // what is being made in it: a flask that stands, and one held over a burner
    lathe([[0, 0], [0.052, 0], [0.054, 0.012], [0.017, 0.11], [0.017, 0.15], [0.022, 0.154], [0, 0.152]], '#6fb08c', { at: [-0.24, 0.9, 0.02] }),
    box([0.16, 0.014, 0.1], [0.2, 0.907, -0.1], IRON),
    rod(0.006, 0.5, [0.26, 1.15, -0.1], STEEL),
    box([0.12, 0.012, 0.012], [0.2, 1.235, -0.1], STEEL),
    ball([0.11, 0.11, 0.11], [0.14, 1.15, -0.1], '#d98a4f'),
    rod(0.017, 0.09, [0.14, 1.235, -0.1], '#c9d8dd'),
    rod(0.014, 0.12, [0.14, 0.96, -0.1], BRASS),
    rod(0.007, 0.05, [0.14, 1.045, -0.1], BLUE, { top: 0.002, glow: 0.6 }),
  ]),
  stool('science-stool', 'Science stool', 'lab laboratory school classroom wooden seat art workshop', [0.38, 0.33, 0.61], { tints: [{ name: 'Seat', tone: '#c9a878' }, FRAME] }, [
    lathe([[0, 0.575], [0.155, 0.575], [0.165, 0.59], [0.16, 0.605], [0.12, 0.61], [0, 0.602]], 't1'),
    cut(bent([[-0.18, 0.001], [-0.13, 0.565], [0.13, 0.565], [0.18, 0.001]], 0.02), 0.02, [0, 0, -0.11], 't2', row(2, 0, 0, 0.22)),
    box([0.02, 0.02, 0.22], [-0.163, 0.2, 0], 't2', row(2, 0.326)),
    box([0.32, 0.02, 0.02], [0, 0.2, 0], 't2'),
  ]),
  table('art-table', 'Art table', 'school classroom painting craft paint pots brushes project messy', [1.5, 0.9, 0.996], { tints: [{ name: 'Top', tone: '#dfd6c4' }, FRAME] }, [
    box([1.5, 0.03, 0.9], [0, 0.745, 0], 't1', { r: 0.006 }),
    box([1.36, 0.06, 0.03], [0, 0.7, 0.36], 't2', row(2, 0, 0, -0.72)),
    box([0.03, 0.06, 0.69], [-0.68, 0.7, 0], 't2', row(2, 1.36)),
    box([0.05, 0.73, 0.05], [-0.68, 0.365, 0.36], 't2', four(1.36, -0.72)),
    // somebody's picture: a house, with the sun out
    box([0.42, 0.004, 0.297], [-0.4, 0.762, 0.16], WHITE, { turn: [0, 8, 0] }),
    box([0.12, 0.004, 0.09], [-0.42, 0.765, 0.18], '#c9614a', { turn: [0, 8, 0] }),
    cut([[-0.08, 0], [0.08, 0], [0, 0.07]], 0.004, [-0.427, 0.765, 0.135], '#46566b', { turn: [-90, 8, 0] }),
    rod(0.024, 0.004, [-0.28, 0.765, 0.08], YELLOW),
    box([0.34, 0.004, 0.02], [-0.39, 0.765, 0.24], '#6d9a5b', { turn: [0, 8, 0] }),
    box([0.297, 0.004, 0.21], [0.46, 0.762, 0.22], '#e8d9a8', { turn: [0, -14, 0] }),
    // paint in a tray, and brushes in a jar
    box([0.42, 0.02, 0.15], [0.12, 0.77, -0.16], LIGHT_GREY, { r: 0.004 }),
    ...[RED, YELLOW, BLUE, GREEN].map((tone, i) => lathe([[0.034, 0], [0.034, 0.05], [0.028, 0.05], [0, 0.044]], tone, { at: [-0.03 + i * 0.1, 0.778, -0.16] })),
    lathe([[0.04, 0], [0.044, 0.1], [0.037, 0.1], [0, 0.07]], '#7d8a92', { at: [0.5, 0.76, -0.16] }),
    ...([[-0.012, 10, 8, RED], [0.014, -8, -10, BLUE], [0.0, 14, -6, YELLOW], [0.01, -12, 12, WHITE]] as const).flatMap(([x, a, b, tone]) => [
      box([0.007, 0.2, 0.007], [0.5 + x - b * 0.0018, 0.88, -0.16 + a * 0.0018], '#c9a06a', { turn: [a, 0, b] }),
      box([0.013, 0.026, 0.013], [0.5 + x - b * 0.0037, 0.982, -0.16 + a * 0.0037], tone, { r: 0.003, turn: [a, 0, b] }),
    ]),
  ]),

  board('blackboard', 'Blackboard, for chalk', 'school classroom chalkboard green teacher old', [1.8, 0.09, 1.22], { stands: 'wall', h: 0.85, tints: [{ name: 'Board', tone: '#35443c' }, { name: 'Rim', tone: OAK }] }, [
    box([1.8, 1.2, 0.03], [0, 0.62, -0.03], 't2', { r: 0.005 }),
    box([1.72, 1.12, 0.006], [0, 0.62, -0.013], 't1'),
    box([1.7, 0.02, 0.07], [0, 0.01, 0.01], 't2', { r: 0.004 }),
    box([1.7, 0.03, 0.012], [0, 0.015, 0.039], 't2', { r: 0.003 }),
    box([0.07, 0.012, 0.012], [-0.5, 0.026, 0.012], WHITE, { r: 0.003, ...row(2, 0.1) }),
    box([0.07, 0.012, 0.012], [-0.28, 0.026, 0.012], '#e8cf7a', { r: 0.003 }),
    box([0.13, 0.04, 0.045], [0.5, 0.04, 0.008], '#8a6242', { r: 0.008 }),
    // the last lesson is still on it: a triangle with its square corner, and a sum
    cut(bent([[-0.66, 0.42], [-0.66, 0.98], [-0.06, 0.42], [-0.645, 0.42]], 0.012), 0.003, [0, -0.02, -0.0085], '#d9ddd6'),
    cut(bent([[-0.66, 0.5], [-0.58, 0.5], [-0.58, 0.42]], 0.01), 0.003, [0, -0.02, -0.008], '#d9ddd6'),
    box([0.42, 0.014, 0.003], [0.42, 0.88, -0.0085], '#d9ddd6'),
    box([0.3, 0.014, 0.003], [0.36, 0.76, -0.0085], '#d9ddd6'),
    box([0.36, 0.014, 0.003], [0.39, 0.64, -0.0085], '#e8cf7a'),
  ]),
  store('tray-store', 'Tray store with twenty-four trays', 'school classroom drawers unit pupils coloured mobile plastic wheels', [1.05, 0.46, 0.88], { solid: true, top: true, tints: [{ name: 'Wood', tone: '#d9cbb0' }], above: fronted(1.05, 0.46, 3) }, [
    ...carcass(1.05, 0.44, 0.86, 0.06),
    box([0.012, 0.77, 0.02], [-0.17, 0.46, 0.2], 't1', row(2, 0.34)),
    ...['#b8453c', '#e0b03a', '#3a73ad', '#4a8f5a'].map((tone, i) => box([0.312, 0.082, 0.04], [-0.34, 0.121 + i * 0.0965, 0.21], tone, { r: 0.008, ...times(row(3, 0.34), row(2, 0, 0.386)) })),
    box([1.05, 0.02, 0.46], [0, 0.87, 0], 't1', { r: 0.003 }),
    castors(0.46, 0.17, 0.03),
  ]),
  school('coat-pegs', 'Coat pegs with a bench', 'cloakroom hooks nursery primary bags shoes seat corridor children', [1.2, 0.385, 1.5], { tints: [WOOD, { name: 'Frame', tone: '#4f7a94' }] }, [
    box([0.04, 1.5, 0.04], [-0.56, 0.75, -0.17], 't2', row(2, 1.12)),
    box([0.04, 0.3, 0.04], [-0.56, 0.15, 0.17], 't2', row(2, 1.12)),
    box([0.04, 0.04, 0.38], [-0.56, 0.32, 0], 't2', row(2, 1.12)),
    box([1.2, 0.024, 0.085], [0, 0.352, 0.15], 't1', { r: 0.006, ...row(4, 0, 0, -0.1) }),
    box([1.16, 0.12, 0.022], [0, 1.18, -0.14], 't1', { r: 0.004 }),
    box([1.2, 0.022, 0.26], [0, 1.4, -0.05], 't1', { r: 0.004 }),
    box([1.12, 0.02, 0.32], [0, 0.12, 0], '#c3cacd', { r: 0.003 }),
    cut(bent([[0, 0.03], [0, -0.02], [0.05, -0.035], [0.06, 0.0]], 0.012), 0.012, [-0.45, 1.18, -0.125], CHROME, { turn: [0, -90, 0], ...row(6, 0.18) }),
    // two coats and a bag that are still there
    side([[-0.13, 0.62], [0.02, 0.6], [0.03, 0.98], [-0.02, 1.16], [-0.1, 1.2], [-0.13, 1.12]], 0.17, [-0.45, 0, 0.01], '#b8453c'),
    side([[-0.13, 0.66], [0.01, 0.64], [0.02, 0.98], [-0.02, 1.16], [-0.1, 1.2], [-0.13, 1.12]], 0.17, [0.09, 0, 0.01], '#46607c'),
    box([0.2, 0.26, 0.12], [0.45, 0.98, -0.04], '#e0b03a', { r: 0.03 }),
    cut(bent([[-0.06, 1.1], [-0.05, 1.165], [0, 1.186], [0.05, 1.165], [0.06, 1.1]], 0.016), 0.016, [0.45, 0, -0.072], '#a88224'),
    box([0.08, 0.05, 0.16], [-0.36, 0.155, 0.0], '#3a3f45', { r: 0.014, ...times(row(2, 0.1), row(2, 0.5)) }),
  ]),
  school('reading-corner', 'Reading corner', 'library books rug bean bags cushions nursery primary story time quiet', [2.17, 1.89, 0.9], { tints: [{ name: 'Rug', tone: '#4f7a94' }, WOOD, { name: 'Bean bag', tone: '#b8453c' }, { name: 'Other bean bag', tone: '#e0b03a' }] }, [
    lathe([[0, 0], [0.86, 0], [0.86, 0.014], [0, 0.014]], 't1', { at: [0.225, 0, 0.085] }),
    lathe([[0, 0.014], [0.56, 0.014], [0.56, 0.018], [0, 0.018]], '#e4dccb', { at: [0.225, 0, 0.085] }),
    // two low bookcases that make the corner, with the covers looking out
    ...[0, 1].flatMap((j): Shape[] => {
      const on = (a: number, y: number, b: number): V3 => (j ? [b - 0.92, y, 0.1 - a] : [a + 0.17, y, b - 0.78])
      const size = (w: number, h: number, d: number): V3 => (j ? [d, h, w] : [w, h, d])
      return [
        box(size(1.4, 0.9, 0.03), on(0, 0.45, -0.15), 't2', { r: 0.004 }),
        box(size(0.03, 0.9, 0.32), on(-0.685, 0.45, 0.0), 't2', { r: 0.004, ...(j ? row(2, 0, 0, -1.37) : row(2, 1.37)) }),
        box(size(1.34, 0.02, 0.28), on(0, 0.07, 0.0), 't2', row(3, 0, 0.29)),
        box(size(1.34, 0.05, 0.014), on(0, 0.105, 0.135), 't2', row(3, 0, 0.29)),
        ...(['#d98a3a', '#5a8f7b', '#d6b23c', '#7a5a8c'] as const).map((tone, i) => box(size(0.19, 0.23, 0.014), on(-0.5 + i * 0.33, 0.193, 0.09), tone, { turn: j ? [0, 0, 8] : [-8, 0, 0], ...row(i % 2 ? 2 : 3, 0, 0.29) })),
      ]
    }),
    lathe([[0, 0], [0.26, 0.02], [0.34, 0.14], [0.31, 0.3], [0.18, 0.42], [0.06, 0.46], [0, 0.46]], 't3', { at: [0.72, 0.01, 0.42] }),
    lathe([[0, 0], [0.26, 0.02], [0.34, 0.14], [0.31, 0.3], [0.18, 0.42], [0.06, 0.46], [0, 0.46]], 't4', { at: [-0.24, 0.01, 0.55] }),
    box([0.42, 0.12, 0.42], [0.62, 0.075, -0.2], '#5a8f7b', { r: 0.05, turn: [0, 24, 0] }),
    box([0.2, 0.02, 0.28], [0.14, 0.03, 0.2], WHITE, { r: 0.003, turn: [0, 30, 0] }),
  ]),
  school('sand-water-tray', 'Sand and water tray', 'nursery early years play messy sensory toddler outdoor', [1.2, 0.67, 0.645], { tints: [{ name: 'Trays', tone: '#3a73ad' }, { name: 'Frame', tone: '#c9ced0' }] }, [
    cut(bent([[-0.55, 0.0], [-0.55, 0.44], [0.55, 0.44], [0.55, 0.0]], 0.032), 0.032, [0, 0, 0.3], 't2', row(2, 0, 0, -0.6)),
    box([0.032, 0.032, 0.57], [-0.55, 0.16, 0], 't2', row(2, 1.1)),
    // two trays with sloping sides, one with sand in and one with water
    ...[-1, 1].flatMap((k) => [
      cut(bent([[-0.27, 0.54], [-0.22, 0.36], [0.22, 0.36], [0.27, 0.54]], 0.014), 0.6, [k * 0.3, 0, 0], 't1'),
      cut([[-0.27, 0.54], [-0.22, 0.36], [0.22, 0.36], [0.27, 0.54]], 0.014, [k * 0.3, 0, 0.306], 't1', row(2, 0, 0, -0.612)),
      box([0.6, 0.02, 0.03], [k * 0.3, 0.548, 0.32], 't1', { r: 0.006, ...row(2, 0, 0, -0.64) }),
      box([0.03, 0.02, 0.61], [k * 0.3 - 0.276, 0.548, 0], 't1', { r: 0.006, ...row(2, 0.552) }),
    ]),
    box([0.49, 0.02, 0.6], [-0.3, 0.47, 0], '#dcc28a'),
    lathe([[0, 0], [0.12, 0], [0.05, 0.07], [0, 0.085]], '#dcc28a', { at: [-0.36, 0.475, -0.08] }),
    lathe([[0, 0], [0.05, 0], [0.065, 0.1], [0.056, 0.1], [0, 0.03]], '#b8453c', { at: [-0.2, 0.478, 0.12] }),
    box([0.49, 0.02, 0.6], [0.3, 0.47, 0], '#8fc0d2'),
    cut([[-0.1, 0], [0.08, 0], [0.12, 0.05], [-0.12, 0.05]], 0.09, [0.3, 0.475, 0.05], '#e0b03a', { turn: [0, 20, 0] }),
    cut([[-0.05, 0.05], [0.06, 0.05], [-0.01, 0.17]], 0.006, [0.3, 0.475, 0.05], WHITE, { turn: [0, 20, 0] }),
  ]),
  school('easel-double', 'Easel with two sides', 'painting art chalkboard whiteboard nursery primary paper children stand', [0.66, 0.613, 1.2], { tints: [{ name: 'Wood', tone: BIRCH }] }, [
    ...[1, -1].flatMap((k): Shape[] => {
      const more = { turn: [-13 * k, 0, 0] as V3 }
      return [
        box([0.04, 1.225, 0.024], [-0.31, 0.6, 0.157 * k], 't1', { ...more, ...row(2, 0.62) }),
        box([0.6, 0.64, 0.012], [0, 0.835, 0.106 * k], k > 0 ? WHITE : '#2f3a36', more),
        box([0.62, 0.03, 0.1], [0, 0.51, 0.222 * k], 't1', { r: 0.004 }),
      ]
    }),
    // what has been painted so far
    box([0.36, 0.025, 0.004], lean(-13, [0, 0.835, 0.106], [0, -0.12, 0.0075]), '#6d9a5b', { turn: [-13, 0, 0] }),
    box([0.025, 0.2, 0.004], lean(-13, [0, 0.835, 0.106], [-0.03, -0.005, 0.0075]), '#7a5136', { turn: [-13, 0, 0] }),
    rod(0.095, 0.006, lean(-13, [0, 0.835, 0.106], [-0.03, 0.13, 0.0085]), '#6d9a5b', { turn: [77, 0, 0] }),
    rod(0.036, 0.004, lean(-13, [0, 0.835, 0.106], [0.2, 0.22, 0.0075]), '#e0b03a', { turn: [77, 0, 0] }),
    ...[RED, YELLOW, BLUE].map((tone, i) => lathe([[0.032, 0], [0.032, 0.055], [0.024, 0.055], [0, 0.045]], tone, { at: [-0.16 + i * 0.16, 0.524, 0.24] })),
    box([0.6, 0.02, 0.44], [0, 0.3, 0], 't1'),
  ]),

  desk('exam-desk', 'Exam desk, folding', 'school hall test single small table student invigilate', [0.6, 0.6, 0.71], { top: true, tints: [TOP, FRAME] }, [
    box([0.6, 0.018, 0.6], [0, 0.701, 0], 't1', { r: 0.005 }),
    side(bent([[-0.26, 0], [0.22, 0.684]], 0.022), 0.022, [-0.26, 0.006, 0], 't2', row(2, 0.52)),
    side(bent([[0.26, 0], [-0.22, 0.684]], 0.022), 0.022, [-0.236, 0.006, 0], 't2', row(2, 0.472)),
    box([0.5, 0.02, 0.02], [0, 0.1, 0.19], 't2'),
    box([0.52, 0.02, 0.02], [0, 0.1, -0.19], 't2'),
    box([0.5, 0.02, 0.02], [0, 0.682, 0.22], 't2', row(2, 0, 0, -0.44)),
  ]),
  // ───────────────────────── The hall and the gym ─────────────────────────
  school('stage-block', 'Stage block', 'portable platform rostra riser podium hall drama theatre assembly stacking', [1, 1, 0.3], { top: true, tints: [{ name: 'Top', tone: '#3a3d42' }, { name: 'Sides', tone: '#232427' }] }, [
    box([0.97, 0.27, 0.97], [0, 0.135, 0], 't2'),
    box([1, 0.03, 1], [0, 0.282, 0], '#8d9297', { r: 0.003 }),
    box([0.97, 0.008, 0.97], [0, 0.296, 0], 't1'),
  ]),
  school('stage-set', 'Stage of six blocks with a step', 'portable platform rostra riser podium hall drama theatre assembly', [3, 2.4, 0.4], { tints: [{ name: 'Top', tone: '#3a3d42' }, { name: 'Sides', tone: '#232427' }] }, [
    // one skirt round them all, and a metal edge round each
    box([2.97, 0.37, 1.97], [0, 0.185, -0.2], 't2'),
    box([1, 0.03, 1], [-1, 0.382, -0.7], '#8d9297', { r: 0.003, ...times(row(3, 1), row(2, 0, 0, 1)) }),
    box([0.97, 0.008, 0.97], [-1, 0.396, -0.7], 't1', times(row(3, 1), row(2, 0, 0, 1))),
    box([0.96, 0.17, 0.4], [0, 0.085, 1.0], 't2'),
    box([1, 0.03, 0.396], [0, 0.185, 0.998], 't1'),
    box([1.004, 0.022, 0.014], [0, 0.191, 1.193], STEEL),
  ]),
  bench('pe-bench', 'Balance bench for PE', 'school gym gymnasium wooden hall sports long', [2.67, 0.34, 0.3], { tints: [{ name: 'Wood', tone: PINE }] }, [
    box([2.67, 0.036, 0.252], [0, 0.282, 0], 't1', { r: 0.01 }),
    box([2.5, 0.08, 0.05], [0, 0.226, 0], 't1', { r: 0.006 }),
    side([[-0.17, 0.02], [-0.1, 0.02], [-0.06, 0.07], [0.06, 0.07], [0.1, 0.02], [0.17, 0.02], [0.17, 0.06], [0.08, 0.264], [-0.08, 0.264], [-0.17, 0.06]], 0.045, [-1.05, 0, 0], 't1', row(3, 1.05)),
    box([0.05, 0.022, 0.08], [-1.05, 0.011, 0.128], BLACK, times(row(3, 1.05), row(2, 0, 0, -0.256))),
  ]),
  school('wall-bars', 'Wall bars', 'gym gymnasium climbing ladder swedish pe sports hall stretching', [1.713, 0.154, 2.7], { stands: 'wall', tints: [{ name: 'Wood', tone: PINE }] }, [
    // eighteen rails in each half, the top one further out than the rest
    box([0.033, 2.7, 0.13], [-0.84, 1.35, -0.012], 't1', { r: 0.006, ...row(3, 0.84) }),
    rod(0.018, 1.68, [0, 0.17, 0.015], 't1', { turn: [0, 0, 90], ...row(17, 0, 0.146) }),
    rod(0.018, 1.68, [0, 2.63, 0.058], 't1', { turn: [0, 0, 90] }),
    box([0.029, 0.07, 0.08], [-0.84, 2.63, 0.037], 't1', row(3, 0.84)),
  ]),
  school('vaulting-box', 'Vaulting box', 'gym gymnasium horse pe vault sports hall wooden padded', [1.29, 0.91, 1.02], { tints: [{ name: 'Wood', tone: PINE }, { name: 'Pad', tone: '#9a6a45' }] }, [
    ...[0, 1, 2, 3].flatMap((i) => vaulting(0.03 + i * 0.205, i < 3)),
    box([1.21, 0.19, 0.46], [0, 0.925, 0], 't2', { r: 0.06 }),
    box([0.1, 0.034, 0.884], [-0.5, 0.017, 0], BLACK, { r: 0.004, ...row(2, 1) }),
  ]),
  school('netball-post', 'Netball post', 'pe sports hall playground court ring goal net', [0.72, 0.888, 3.06], { tints: [{ name: 'Pad', tone: '#2f5f9e' }] }, [
    box([0.72, 0.06, 0.06], [0, 0.03, -0.154], IRON, { r: 0.01 }),
    box([0.06, 0.06, 0.5], [0, 0.03, -0.014], IRON, { r: 0.01 }),
    lathe([[0, 0], [0.17, 0], [0.18, 0.02], [0.18, 0.12], [0.15, 0.15], [0, 0.15]], IRON, { at: [0, 0, -0.264] }),
    rod(0.03, 3.04, [0, 1.54, -0.114], CHROME),
    rod(0.075, 1.8, [0, 1.1, -0.114], 't1'),
    side(bent([[-0.12, 2.98], [0, 3.05], [0.05, 3.05]], 0.02), 0.02, [0, 0, 0.006], CHROME),
    lathe([[0.182, 3.042], [0.198, 3.042], [0.198, 3.058], [0.182, 3.058], [0.182, 3.042]], '#d9702b', { at: [0, 0, 0.246] }),
  ]),
  school('stage-curtains', 'Stage curtains, drawn back', 'theatre hall play drapes red velvet pelmet proscenium', [6.01, 0.36, 3.58], { tints: [{ name: 'Curtain', tone: '#7c2f35' }, { name: 'Edge', tone: BRASS }], above: plan([oblong(0, 0.105, 6, 0.03), oblong(0, -0.08, 6, 0.016), ...[1, -1].map((k) => folds(k * 2.98, k * 1.75, 13, 0.15, 0.02).map(([x, z]): P2 => [x, z - 0.08]))]) }, [
    ...[-2.98, 1.75].flatMap((x) => pleats([x, -0.08], [x + 1.23, -0.08], 10, 0.07, [0, 3.55], 't1', false)),
    // across the top a short one in front, with an edge along its foot
    ...[-3, 0].flatMap((x): Shape[] => [
      cut(folds(x, x + 3, 10, 0.11, 0.02), 0.5, [0, 3.3, 0.105], 't1', { turn: [90, 0, 0] }),
      cut(folds(x, x + 3, 10, 0.11, 0.03), 0.06, [0, 3.06, 0.105], 't2', { turn: [90, 0, 0] }),
    ]),
    box([6, 0.03, 0.36], [0, 3.565, 0], IRON),
  ]),
  school('gym-mats', 'Gym mats, a pile', 'gymnasium pe crash landing mat exercise sports hall blue soft', [1.856, 1.242, 0.226], { tints: [{ name: 'Mats', tone: '#2f5f9e' }] }, [
    box([1.83, 0.056, 1.22], [0, 0.028, 0], 't1', { r: 0.014 }),
    box([1.83, 0.056, 1.22], [-0.012, 0.0845, 0.008], 't1', { r: 0.014 }),
    box([1.83, 0.056, 1.22], [0.014, 0.141, -0.01], 't1', { r: 0.014 }),
    box([1.83, 0.056, 1.22], [-0.004, 0.1975, 0.004], 't1', { r: 0.014 }),
    box([0.16, 0.02, 0.024], [-0.5, 0.198, 0.61], '#e4e0d6', { r: 0.004, ...row(2, 1) }),
  ]),
  school('goal-five-a-side', 'Goal for five-a-side', 'football soccer net posts pitch sports hall playground', [3.72, 1.11, 1.25], { tints: [{ name: 'Posts', tone: WHITE }] }, [
    cut(bent([[-1.83, 0], [-1.83, 1.22], [1.83, 1.22], [1.83, 0]], 0.06), 0.06, [0, 0, 0.525], 't1'),
    // behind, a frame that runs down to the ground and holds the net
    side(bent([[0.5, 1.22], [0.12, 1.22], [-0.525, 0.02], [0.5, 0.02]], 0.036), 0.036, [-1.83, 0, 0], 't1', row(2, 3.66)),
    box([3.66, 0.036, 0.036], [0, 0.02, -0.515], 't1'),
    side(bent([[0.5, 1.225], [0.11, 1.225], [-0.52, 0.03]], 0.007), 0.007, [-1.6, 0, 0], '#c6cccf', row(11, 0.32)),
    box([3.64, 0.007, 0.007], [0, 1.225, 0.31], '#c6cccf', row(2, 0, 0, -0.19)),
    box([3.64, 0.007, 0.007], [0, 1.026, 0.005], '#c6cccf', row(5, 0, -0.199, -0.105)),
    ...[1, 2, 3, 4].map((i) => box([0.007, 0.007, 0.97 - 0.52 * (i * 0.19)], [-1.83, 0.03 + i * 0.235, 0.02 + i * 0.054], '#c6cccf', row(2, 3.66))),
    box([0.007, 1.2, 0.007], [-1.83, 0.62, 0.3], '#c6cccf', row(2, 3.66)),
    box([0.007, 0.8, 0.007], [-1.83, 0.42, -0.08], '#c6cccf', row(2, 3.66)),
  ]),
  school('hoop-wall', 'Basketball hoop for a wall', 'netball ring net backboard gym playground sports hall', [1.2, 1.181, 1.102], { stands: 'wall', h: 2.64 }, [
    box([0.05, 0.05, 0.56], [-0.4, 0.822, -0.31], '#4a5056', row(2, 0.8)),
    side(bent([[-0.57, 0.35], [-0.05, 0.8]], 0.04), 0.04, [-0.4, 0, 0], '#4a5056', row(2, 0.8)),
    box([0.08, 0.7, 0.02], [-0.4, 0.6, -0.58], '#4a5056', row(2, 0.8)),
    ...hoop(0.078, 0.202),
  ]),
  school('hoop-stand', 'Basketball hoop on a stand', 'netball ring net backboard portable garden playground sports post', [1.2, 1.453, 3.75], {}, [
    box([0.76, 0.2, 0.7], [0, 0.13, -0.376], '#26282b', { r: 0.05 }),
    side(bent([[-0.376, 0.2], [-0.376, 2.2], [-0.076, 3.1], [-0.076, 3.5]], 0.08), 0.08, [0, 0, 0], '#4a5056'),
    side(bent([[-0.656, 0.2], [-0.376, 1.2]], 0.04), 0.04, [0, 0, 0], '#4a5056'),
    box([0.06, 0.06, 0.14], [0, 3.42, 0.03], '#4a5056', row(2, 0, -0.3)),
    rod(0.07, 0.05, [-0.26, 0.07, -0.076], BLACK, { turn: [0, 0, 90], ...row(2, 0.52) }),
    ...hoop(0.214, 2.85),
  ]),
  // ───────────────────────── The canteen and the changing room ─────────────────────────
  table('canteen-table', 'Canteen table with eight seats', 'school dining hall cafeteria folding stools lunch refectory', [2.38, 1.5, 0.735], { tints: [TOP, { name: 'Seats', tone: '#3f6a8f' }, FRAME] }, [
    flat(soft(2.38, 0.75, 0.06, 3), 0.03, [0, 0.72, 0], 't1'),
    lathe([[0, 0.4], [0.135, 0.4], [0.15, 0.425], [0, 0.425]], 't2', { at: [-0.9, 0, 0.6], ...times(row(4, 0.6), row(2, 0, 0, -1.2)) }),
    box([1.98, 0.04, 0.04], [0, 0.38, 0.6], 't3', row(2, 0, 0, -1.2)),
    // three frames across: legs, an arm out to the seats and a post up to the top
    box([0.04, 0.04, 1.24], [-0.8, 0.38, 0], 't3', row(3, 0.8)),
    box([0.04, 0.32, 0.04], [-0.8, 0.545, 0.24], 't3', times(row(3, 0.8), row(2, 0, 0, -0.48))),
    box([0.04, 0.33, 0.04], [-0.8, 0.2, 0.46], 't3', times(row(3, 0.8), row(2, 0, 0, -0.92))),
    box([0.05, 0.04, 0.12], [-0.8, 0.02, 0.46], BLACK, { r: 0.008, ...times(row(3, 0.8), row(2, 0, 0, -0.92)) }),
  ]),
  bench('changing-bench', 'Changing-room bench with hooks', 'gym sports locker pool swimming school football cloakroom', [1.5, 0.4, 1.8], { tints: [WOOD, { name: 'Frame', tone: '#5d6368' }] }, [
    side(bent([[0.18, 0.0], [0.18, 0.4], [-0.16, 0.4]], 0.04), 0.04, [-0.7, 0, 0], 't2', row(2, 1.4)),
    box([0.04, 1.8, 0.04], [-0.7, 0.9, -0.18], 't2', row(2, 1.4)),
    box([1.5, 0.026, 0.08], [0, 0.433, 0.16], 't1', { r: 0.006, ...row(4, 0, 0, -0.095) }),
    box([1.5, 0.1, 0.022], [0, 1.6, -0.149], 't1', { r: 0.004 }),
    box([1.5, 0.1, 0.022], [0, 0.85, -0.149], 't1', { r: 0.004 }),
    side(bent([[0, 0.05], [0.07, 0.06]], 0.014), 0.014, [-0.6, 1.57, -0.14], CHROME, row(6, 0.24)),
    side(bent([[0, 0], [0.05, -0.02], [0.055, 0.02]], 0.014), 0.014, [-0.6, 1.57, -0.14], CHROME, row(6, 0.24)),
    box([1.4, 0.03, 0.03], [0, 0.12, 0.0], 't2'),
    box([0.03, 0.03, 0.34], [-0.7, 0.12, 0], 't2', row(2, 1.4)),
    // a towel that somebody has left
    side(bent([[-0.05, 1.18], [-0.09, 1.62], [-0.135, 1.62], [-0.13, 1.12]], 0.012), 0.28, [0.36, 0, 0], '#cfd6d9'),
  ]),

  table('nursery-table', 'Nursery table with four chairs', 'low round early years infant preschool children playroom kids little', [1.386, 1.386, 0.575], { tints: [{ name: 'Top', tone: '#e6d9b8' }, { name: 'Legs', tone: '#c9ced0' }, { name: 'Chairs', tone: '#4a8f5a' }], above: plan([
    ...[1, -1].flatMap((k) => [...chairAbove(0.28, 0.325, 0, k * 0.53, -k), oblong(k * 0.53, 0, 0.325, 0.28), oblong(k * 0.658, 0, 0.07, 0.28)]),
    arc(0.45, 0, 345, 23),
  ]) }, [
    lathe([[0, 0.44], [0.44, 0.44], [0.45, 0.45], [0.44, 0.462], [0, 0.462]], 't1'),
    rod(0.02, 0.44, [-0.24, 0.22, 0.24], 't2', four(0.48, -0.48)),
    ...shell(0.7, [0, 0, 0.53], -1, 't3', 't2'),
    ...shell(0.7, [0, 0, -0.53], 1, 't3', 't2'),
    // and the two at the sides, which are the same turned a quarter round
    ...[1, -1].flatMap((k) => turned(-k * 90, [k * 0.53, 0, 0], shell(0.7, [0, 0, 0], 1, 't3', 't2'))),
  ]),
  chair('hall-chairs', 'Hall chairs, a row of five', 'school church village stacking linked assembly audience theatre', [2.54, 0.52, 0.859], { tints: [{ name: 'Cover', tone: '#6f3f3a' }, FRAME] }, [
    box([0.44, 0.06, 0.42], [-1.04, 0.455, 0.03], 't1', { r: 0.022, ...row(5, 0.52) }),
    box([0.43, 0.36, 0.05], [-1.04, 0.68, -0.2], 't1', { r: 0.02, turn: [-9, 0, 0], ...row(5, 0.52) }),
    side(bent([[0.25, 0.001], [0.2, 0.43], [-0.17, 0.43], [-0.24, 0.84]], 0.02), 0.02, [-1.26, 0, 0], 't2', times(row(2, 0.44), row(5, 0.52))),
    side(bent([[-0.14, 0.42], [-0.25, 0.003]], 0.02), 0.02, [-1.26, 0, 0], 't2', times(row(2, 0.44), row(5, 0.52))),
  ]),
  bench('cinema-seats', 'Cinema seats, a row of four', 'theatre auditorium lecture hall tip-up fold plush red velvet', [2.36, 0.709, 0.979], { tints: [{ name: 'Cover', tone: '#7c2f35' }, { name: 'Frame', tone: CHARCOAL }] }, [
    box([0.07, 0.05, 0.6], [-1.14, 0.025, 0.014], 't2', { r: 0.01, ...row(5, 0.57) }),
    box([0.06, 0.56, 0.36], [-1.14, 0.32, 0.034], 't2', { r: 0.01, ...row(5, 0.57) }),
    box([0.08, 0.05, 0.44], [-1.14, 0.62, 0.074], 't1', { r: 0.02, ...row(5, 0.57) }),
    // three seats down, and one that has tipped up
    box([0.49, 0.12, 0.48], [-0.855, 0.42, 0.114], 't1', { r: 0.045, ...row(3, 0.57) }),
    box([0.49, 0.48, 0.12], [0.855, 0.58, -0.056], 't1', { r: 0.045, turn: [-14, 0, 0] }),
    box([0.49, 0.62, 0.11], [-0.855, 0.66, -0.216], 't1', { r: 0.045, turn: [-14, 0, 0], ...row(4, 0.57) }),
    box([0.45, 0.16, 0.1], [-0.855, 0.9, -0.256], 't1', { r: 0.045, turn: [-14, 0, 0], ...row(4, 0.57) }),
    box([0.5, 0.6, 0.016], [-0.855, 0.655, -0.276], 't2', { r: 0.006, turn: [-14, 0, 0], ...row(4, 0.57) }),
  ]),
  trolley('library-trolley', 'Library trolley with books', 'school book cart shelves reading wheels returns', [0.92, 0.44, 1.04], { tints: [{ name: 'Wood', tone: '#c9a878' }], above: plan([oblong(0, 0, 0.92, 0.44), oblong(0, 0, 0.872, 0.03), oblong(-0.29, 0.09, 0.27, 0.14), oblong(0.03, 0.09, 0.2, 0.14), oblong(0.03, -0.09, 0.33, 0.14)]) }, [
    side([[-0.2, 0.12], [0.2, 0.12], [0.165, 1.04], [-0.165, 1.04]], 0.024, [-0.448, 0, 0], 't1', row(2, 0.896)),
    // three shelves a side, that lean in so nothing falls off
    box([0.872, 0.016, 0.17], [0, 0.22, 0.089], 't1', { turn: [-12, 0, 0], ...row(3, 0, 0.27) }),
    box([0.872, 0.016, 0.17], [0, 0.22, -0.089], 't1', { turn: [12, 0, 0], ...row(3, 0, 0.27) }),
    box([0.872, 0.8, 0.012], [0, 0.6, 0], 't1'),
    ...(['#3f6a8f', '#b5553f', '#4f7d6b'] as const).map((tone, i) => box([0.066, 0.2, 0.115], [-0.392, 0.329 + i * 0.27, 0.085], tone, { r: 0.003, turn: [-12, 0, 0], ...row(4, 0.069) })),
    ...(['#d2a645', '#8a4a5f', '#d9cdb6'] as const).map((tone, i) => box([0.064, 0.18, 0.115], [-0.1 + i * 0.03, 0.319 + i * 0.27, 0.088], tone, { r: 0.003, turn: [-12, 0, 0], ...row(3, 0.067) })),
    ...(['#7a5a8c', '#3f6a8f', '#c77b3c'] as const).map((tone, i) => box([0.108, 0.19, 0.115], [-0.366 + i * 0.14, 0.324 + i * 0.27, -0.085], tone, { r: 0.003, turn: [12, 0, 0], ...row(3, 0.112) })),
    box([0.872, 0.02, 0.36], [0, 0.126, 0], 't1'),
    castors(0.4, 0.16, 0.06),
  ]),
  // ───────────────────────── The church ─────────────────────────
  bench('church-pew', 'Church pew', 'chapel wooden bench hall hymn oak seat', [2.4, 0.608, 0.98], { tints: [{ name: 'Wood', tone: '#8a6242' }, { name: 'Dark wood', tone: '#5e4029' }] }, [
    side([[-0.24, 0], [0.29, 0], [0.29, 0.09], [0.25, 0.13], [0.27, 0.42], [0.304, 0.52], [0.27, 0.6], [0.06, 0.62], [-0.1, 0.72], [-0.13, 0.94], [-0.18, 0.98], [-0.25, 0.96], [-0.27, 0.86], [-0.21, 0.5], [-0.24, 0.12]], 0.06, [-1.17, 0, 0], 't1', row(2, 2.34)),
    box([2.28, 0.04, 0.43], [0, 0.44, 0.035], 't1', { r: 0.01, turn: [-3, 0, 0] }),
    box([2.28, 0.46, 0.022], [0, 0.68, -0.185], 't2', { turn: [-6, 0, 0] }),
    box([0.42, 0.38, 0.016], [-0.914, 0.675, -0.168], 't1', { r: 0.005, turn: [-6, 0, 0], ...row(5, 0.457) }),
    box([2.28, 0.05, 0.05], [0, 0.915, -0.208], 't1', { r: 0.012 }),
    // behind it, a shelf for the hymn books of whoever sits next
    box([2.28, 0.018, 0.1], [0, 0.79, -0.25], 't1', { r: 0.004 }),
    box([2.28, 0.05, 0.012], [0, 0.805, -0.298], 't1'),
    box([0.1, 0.03, 0.07], [-0.8, 0.814, -0.256], '#7a2f31', { r: 0.003, ...row(4, 0.52) }),
    box([2.28, 0.17, 0.02], [0, 0.348, 0.15], 't1'),
    box([2.28, 0.05, 0.05], [0, 0.12, -0.14], 't1'),
  ]),
  table('altar-table', 'Altar table with a cloth', 'church chapel communion candles cross christian', [1.8, 0.8, 1.49], { tints: [{ name: 'Front', tone: '#7c2f3d' }, { name: 'Cloth', tone: '#efece4' }] }, [
    box([1.8, 0.05, 0.8], [0, 0.025, 0], '#6f4d35', { r: 0.006 }),
    box([1.66, 0.86, 0.66], [0, 0.48, 0], '#6f4d35'),
    box([1.68, 0.84, 0.012], [0, 0.488, 0.334], 't1'),
    box([1.674, 0.03, 0.006], [0, 0.11, 0.342], BRASS, row(2, 0, 0.045)),
    // the cloth hangs down at both ends
    cut(bent([[-0.862, 0.3], [-0.862, 0.932], [0.862, 0.932], [0.862, 0.3]], 0.016), 0.74, [0, 0, 0], 't2'),
    box([0.05, 0.36, 0.008], [0, 0.55, 0.343], BRASS),
    box([0.22, 0.05, 0.008], [0, 0.61, 0.343], BRASS),
    // a candle at each side, and a cross between them
    lathe([[0, 0], [0.065, 0], [0.065, 0.012], [0.018, 0.04], [0.018, 0.1], [0.034, 0.12], [0.034, 0.13], [0, 0.13]], BRASS, { at: [-0.62, 0.94, -0.1], ...row(2, 1.24) }),
    rod(0.018, 0.24, [-0.62, 1.19, -0.1], '#f1ead6', row(2, 1.24)),
    lathe([[0, 0], [0.01, 0.014], [0, 0.05]], '#e8a23c', { at: [-0.62, 1.307, -0.1], ...row(2, 1.24) }),
    lathe([[0, 0], [0.085, 0], [0.085, 0.016], [0.03, 0.04], [0, 0.04]], BRASS, { at: [0, 0.94, -0.12] }),
    box([0.028, 0.52, 0.022], [0, 1.23, -0.12], BRASS, { r: 0.004 }),
    box([0.28, 0.028, 0.026], [0, 1.34, -0.12], BRASS, { r: 0.004 }),
  ]),
  school('pulpit', 'Pulpit with steps', 'church chapel sermon preacher vicar priest wooden stand', [1.04, 1.923, 2.058], { solid: true, tints: [{ name: 'Wood', tone: '#8a6242' }, { name: 'Dark wood', tone: '#6b4a31' }] }, moved([
    lying(eight(0.36), 0.1, 0.05, 't1'),
    lying(eight(0.2), 0.7, 0.45, 't1'),
    lying(eight(0.38), 0.08, 0.8, 't1'),
    lying(eight(0.52), 0.08, 0.875, 't1'),
    // a panel to each side of it but the one behind, where the steps come up
    ...[45, 90, 135, 225, 270, 315, 360].flatMap((a): Shape[] => {
      const [x, z] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]
      return [
        box([0.4, 1.0, 0.04], [x * 0.462, 1.4, z * 0.462], 't2', { turn: [0, a, 0] }),
        box([0.27, 0.74, 0.02], [x * 0.484, 1.4, z * 0.484], 't1', { r: 0.006, turn: [0, a, 0] }),
        box([0.44, 0.06, 0.1], [x * 0.47, 1.92, z * 0.47], 't1', { r: 0.012, turn: [0, a, 0] }),
      ]
    }),
    // the rest for the book leans towards whoever stands inside, on a bracket
    box([0.44, 0.03, 0.34], [0, 1.98, 0.42], 't1', { r: 0.006, turn: [-20, 0, 0] }),
    box([0.34, 0.03, 0.24], [0, 2.004, 0.411], '#efe9dc', { r: 0.004, turn: [-20, 0, 0] }),
    side([[0.18, 1.94], [0.38, 1.94], [0.56, 2.012], [0.5, 2.012]], 0.03, [0, 0, 0], 't1'),
    // the steps, between two boards with a rail to each
    box([0.62, 0.03, 0.24], [0, 0.18, -1.2], 't1', row(4, 0, 0.18, 0.21)),
    side([[-1.34, 0], [-1.1, 0], [-0.42, 0.8], [-0.42, 1.0], [-1.34, 0.22]], 0.035, [-0.32, 0, 0], 't1', row(2, 0.64)),
    side(bent([[-1.3, 0.1], [-1.3, 1.05], [-0.42, 1.88]], 0.045), 0.045, [-0.32, 0, 0], 't1', row(2, 0.64)),
  ], 0, 0.379)),
  cabinet('trophy-cabinet', 'Trophy cabinet with cups in it', 'school club sports awards prizes medals glass display', [1.2, 0.404, 1.9], { solid: true, tints: [{ name: 'Wood', tone: '#8a6242' }], above: plan([...fronted(1.2, 0.404, 2), oval(0.085, 0.085, 12, -0.36, -0.022), oval(0.056, 0.056, 10, 0, -0.022), oval(0.085, 0.085, 12, 0.36, -0.022)]) }, [
    box([1.2, 0.62, 0.38], [0, 0.31, -0.012], 't1', { r: 0.004 }),
    box([1.14, 0.5, 0.006], [0, 0.33, 0.179], '#2a2019'),
    box([0.565, 0.49, 0.016], [-0.286, 0.33, 0.188], 't1', { r: 0.004, ...row(2, 0.572) }),
    rod(0.011, 0.02, [-0.05, 0.45, 0.192], BRASS, { turn: [90, 0, 0], ...row(2, 0.1) }),
    box([1.2, 0.08, 0.4], [0, 1.86, -0.002], 't1', { r: 0.004 }),
    box([1.2, 1.2, 0.012], [0, 1.22, -0.192], '#46584c'),
    box([0.036, 1.2, 0.036], [-0.582, 1.22, 0.168], 't1', row(2, 1.164)),
    box([0.02, 1.2, 0.336], [-0.59, 1.22, -0.018], GLASS, row(2, 1.18)),
    box([1.16, 0.012, 0.324], [0, 1.02, -0.024], GLASS, row(2, 0, 0.4)),
    // cups with two handles, a shield in the middle and a row of little ones
    lathe([[0, 0], [0.055, 0], [0.05, 0.05], [0.014, 0.08], [0.014, 0.13], [0.07, 0.2], [0.085, 0.31], [0, 0.29]], '#c9a24a', { at: [-0.36, 0.62, -0.022], ...row(2, 0.72) }),
    cut(bent([[-0.075, 0.2], [-0.13, 0.235], [-0.13, 0.285], [-0.08, 0.29]], 0.012), 0.012, [-0.36, 0.62, -0.022], '#c9a24a', row(2, 0.72)),
    cut(bent([[0.075, 0.2], [0.13, 0.235], [0.13, 0.285], [0.08, 0.29]], 0.012), 0.012, [-0.36, 0.62, -0.022], '#c9a24a', row(2, 0.72)),
    cut([[0, 0], [0.1, 0.09], [0.11, 0.27], [0, 0.29], [-0.11, 0.27], [-0.1, 0.09]], 0.03, [0, 0.62, -0.052], '#5e3b26'),
    cut([[0, 0.05], [0.06, 0.11], [0.066, 0.23], [0, 0.245], [-0.066, 0.23], [-0.06, 0.11]], 0.012, [0, 0.62, -0.034], CHROME),
    lathe([[0, 0], [0.04, 0], [0.036, 0.04], [0.01, 0.06], [0.05, 0.14], [0.056, 0.21], [0, 0.2]], CHROME, { at: [-0.4, 1.026, -0.022], ...row(3, 0.4) }),
    lathe([[0, 0], [0.034, 0], [0.034, 0.05], [0.009, 0.06], [0.03, 0.16], [0, 0.2]], '#c9a24a', { at: [-0.42, 1.426, -0.022], ...row(4, 0.28) }),
  ]),
  ornament('font', 'Font, stone, with a lid', 'church baptism christening chapel holy water baptistery', [0.832, 0.832, 1.24], { solid: true, tints: [{ name: 'Stone', tone: '#c3bbac' }, { name: 'Lid', tone: '#6f4d35' }, { name: 'Panels', tone: '#a89f8f' }] }, [
    lying(eight(0.45), 0.12, 0.06, 't1'),
    lying(eight(0.36), 0.1, 0.17, 't1'),
    lying(eight(0.2), 0.4, 0.4, 't1'),
    ...[0, 1, 2].map((i) => lying(eight(0.24 + i * 0.05), 0.045, 0.6225 + i * 0.045, 't1')),
    lying(eight(0.38), 0.27, 0.87, 't1'),
    lying(eight(0.395), 0.04, 1.02, 't1'),
    // a plain panel sunk in each face of the bowl
    box([0.22, 0.17, 0.012], [0, 0.875, 0.349], 't3', { r: 0.004, ...ring(8) }),
    lying(eight(0.35), 0.03, 1.052, 't2'),
    lying(eight(0.22), 0.04, 1.085, 't2'),
    box([0.03, 0.14, 0.03], [0, 1.17, 0], 't2', { r: 0.004 }),
    box([0.1, 0.03, 0.026], [0, 1.185, 0], 't2', { r: 0.004 }),
  ]),
]
