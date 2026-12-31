// Lavatories, basins, baths and showers. There is no glass that can be seen through, and so a screen is its frame and the band of frosting across the
// middle of it, which many of them have.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { arc, bow, drawn, flat, hands, holed, oval, side, soft, square, tube, turned } from './outlines'
import { BLUE, CERAMIC, CHROME, DARK_GLASS, IRON, LINEN, OAK, STAINLESS, STEEL, WHITE_GOODS } from './tones'
import { box, cut, family, four, lathe, rod, row } from './write'

const wc = family('item', 'Bathroom', 'WC')
const basin = family('item', 'Bathroom', 'BSN')
const bath = family('item', 'Bathroom', 'BTH')
const shower = family('item', 'Bathroom', 'SHR')
const urinal = family('item', 'Bathroom', 'URN')
const rail = family('item', 'Bathroom', 'GRB')

/** A dark line between two doors, and the dark inside of a slot. */
const GAP = '#4a4e52'
const FROST = '#d3e0e3'
const MIRROR = '#c0ced5'
const SHINE = '#d6e1e6'

/** A round thing on the front of another, or on a wall. */
const FACING: V3 = [90, 0, 0]
/** Lying across. */
const ACROSS: V3 = [90, 90, 0]

// All of it has a symbol of its own on the plan, since what is cut out of a board would have a line on it, from its edge to the hollow.
/** A waste, and a tap or a filler as they are on the plan: the tap looks down the page, and so does the filler, till they are put somewhere. */
const waste = (x: number, y: number, r = 0.022) => oval(r, r, 8, x, y)
const spout = (x: number, y: number): P2[][] => [oval(0.021, 0.021, 8, x, y), square(0.03, 0.13, x, y + 0.065)]
const pours = (go: (p: P2) => P2): P2[][] => [square(0.21, 0.036), square(0.034, 0.13, 0, 0.075)].map((l) => l.map(go))

// ── Lavatories ──

/** What is round in front and goes straight back from there, as most pottery does: turned on a lathe in front, and cut out of a board as thick as the rest of it is long. `pts`: how far out it is at every height, from its foot up. The light runs over what is turned and not over what is cut, and so `bends` can say more of the places where its side bends for the board alone. */
const prow = (pts: P2[], front: number, back: number, tone: string, bends = pts): Shape[] => {
  const z = mm(front - Math.max(...pts.map(([x]) => x)))
  const half = bends.filter(([x]) => x)
  return [lathe(pts, tone, { at: [0, 0, z] }), cut([...half, ...half.map(([x, y]): P2 => [-x, y]).reverse()], z - back, [0, 0, (z + back) / 2], tone)]
}
/** The side of a pan from its foot to its rim at `h`: hardly leaning at first, and then out to where the seat is. */
const PAN_SIDE: P2[] = [[0.113, 0], [0.113, 0.2], [0.117, 0.33], [0.124, 0.45], [0.134, 0.56], [0.146, 0.66], [0.161, 0.76], [0.172, 0.84], [0.178, 0.92], [0.178, 1]]
const pan = (front: number, back: number, h: number) => {
  const all = PAN_SIDE.map(([x, y]): P2 => [x, y * h])
  return prow(all.filter((_, i) => i % 2 || !i), front - 0.006, back, CERAMIC, all)
}
/** The seat and its lid over it, on a rim at `y`. */
const seat = (front: number, back: number, y: number) => prow([[0.18, y], [0.185, y + 0.004], [0.185, y + 0.015], [0.177, y + 0.019], [0.182, y + 0.023], [0.182, y + 0.034], [0.17, y + 0.042], [0, y + 0.041]], front, back, 't1')
/** The same on the plan: the lid from its front to its hinges, and the bowl under it. */
const LOO = (front: number, back: number): P2[][] => [[[-0.185, back], [0.185, back], ...arc(0, front - 0.185, 0.185, 0, 180, 13)], oval(0.115, 0.15, 16, 0, front - 0.2)]
const SEAT = { name: 'Seat', tone: CERAMIC }
const PAN = 'wc lavatory loo pan bathroom cloakroom flush'

/** A round tube that comes out from the wall at `at` and goes back to it further down: how far out, how high, and in how many lengths it goes round its bend. */
const hairpin = (out: number, high: number, [x, y, z]: V3, bends: number, more?: Pick<Shape, 'again'>) => {
  const r = high / 2 - 0.017
  return tube(0.017, [[0, r], ...arc(out - high / 2, 0, r, 90, -90, bends + 1), [0, -r]].map(([a, b]): V3 => [x, y + b, z + a]), 't1', more)
}

/** A bidet: the side of a pan, open at the top, with a rim on it that has a round hole, and a dish in the hole. */
const bidet = ((): Shape[] => {
  const all = PAN_SIDE.map(([x, y]): P2 => [x, y * 0.38])
  const z = 0.102
  return [
    lathe(all.filter((_, i) => i % 2 || !i), CERAMIC, { at: [0, 0, z] }),
    cut([...all, [0.15, 0.38], [0.15, 0.28], [-0.15, 0.28], [-0.15, 0.38], ...all.map(([x, y]): P2 => [-x, y]).reverse()], z + 0.28, [0, 0, (z - 0.28) / 2], CERAMIC),
    box([0.3, 0.1, 0.02], [0, 0.33, -0.27], CERAMIC),
    flat(holed([[-0.178, -0.28], [0.178, -0.28], ...arc(0, z, 0.178, 0, 180, 11)], oval(0.132, 0.132, 14, 0, 0.09)), 0.022, [0, 0.391, 0], CERAMIC),
    lathe([[0.14, 0.29], [0.14, 0.397], [0.124, 0.389], [0.106, 0.345], [0.055, 0.306], [0, 0.299]], CERAMIC, { at: [0, 0, 0.09] }),
    rod(0.022, 0.008, [0, 0.304, 0.09], CHROME),
    ...tap([0, 0.402, -0.17]),
  ]
})()

const wcs: LibThing[] = [
  wc('wc', 'Toilet, close coupled', `${PAN} cistern`, [0.38, 0.66, 0.765], { tints: [SEAT], above: drawn(square(0.38, 0.178, 0, -0.241), ...LOO(0.33, -0.152), oval(0.022, 0.022, 8, 0, -0.241)) }, [
    ...pan(0.33, -0.325, 0.395),
    ...seat(0.33, -0.115, 0.395),
    box([0.365, 0.36, 0.166], [0, 0.55, -0.247], CERAMIC, { r: 0.022 }),
    box([0.38, 0.034, 0.178], [0, 0.738, -0.241], CERAMIC, { r: 0.012 }),
    rod(0.022, 0.012, [0, 0.759, -0.241], CHROME),
  ]),
  wc('wc-back-to-wall', 'Toilet, back to wall', `${PAN} concealed hidden cistern unit furniture`, [0.5, 0.72, 0.84], { tints: [SEAT, { name: 'Unit', tone: '#8f9c92' }], above: drawn(square(0.5, 0.21, 0, -0.255), ...LOO(0.36, -0.15)) }, [
    ...pan(0.36, -0.16, 0.395),
    ...seat(0.36, -0.12, 0.395),
    box([0.49, 0.1, 0.17], [0, 0.05, -0.275], GAP),
    box([0.5, 0.715, 0.2], [0, 0.4575, -0.26], 't2', { r: 0.004 }),
    box([0.5, 0.025, 0.21], [0, 0.8275, -0.255], CERAMIC, { r: 0.006 }),
    rod(0.034, 0.008, [0, 0.72, -0.156], CHROME, { turn: FACING }),
  ]),
  wc('wc-wall-hung', 'Toilet, wall hung', `${PAN} floating concealed hidden cistern plate`, [0.37, 0.54, 0.95], { stands: 'wall', h: 0.08, tints: [SEAT], above: drawn(square(0.24, 0.012, 0, -0.264), ...LOO(0.27, -0.258)) }, [
    ...prow([[0, 0], [0.06, 0], [0.1, 0.014], [0.137, 0.075], [0.162, 0.17], [0.175, 0.26], [0.178, 0.33]], 0.264, -0.27, CERAMIC, [[0.06, 0], [0.1, 0.014], [0.12, 0.04], [0.137, 0.075], [0.151, 0.12], [0.162, 0.17], [0.175, 0.26], [0.178, 0.33]]),
    ...seat(0.27, -0.19, 0.33),
    box([0.24, 0.16, 0.012], [0, 0.87, -0.264], CHROME, { r: 0.005 }),
    rod(0.05, 0.006, [-0.035, 0.87, -0.256], STAINLESS, { turn: FACING }),
    rod(0.03, 0.006, [0.065, 0.87, -0.256], STAINLESS, { turn: FACING }),
  ]),
  wc('wc-high-level', 'Toilet, high level cistern', `${PAN} traditional victorian period chain pull`, [0.5, 0.66, 2.2], { tints: [{ name: 'Seat', tone: OAK }, { name: 'Metal', tone: CHROME }], above: drawn(...LOO(0.33, -0.25), square(0.5, 0.2, 0, -0.23), oval(0.014, 0.014, 6, 0.2, 0.005)) }, [
    ...pan(0.33, -0.2, 0.4),
    ...seat(0.33, -0.12, 0.4),
    // the bend behind it, on its way to the drain
    box([0.12, 0.13, 0.14], [0, 0.17, -0.26], CERAMIC, { r: 0.03 }),
    rod(0.018, 1.56, [0, 1.13, -0.29], 't2'),
    rod(0.018, 0.12, [0, 0.36, -0.25], 't2', { turn: FACING }),
    box([0.5, 0.27, 0.19], [0, 2.035, -0.235], CERAMIC, { r: 0.02 }),
    box([0.5, 0.03, 0.2], [0, 2.185, -0.23], CERAMIC, { r: 0.008 }),
    side([[-0.33, 1.9], [-0.33, 1.72], [-0.3, 1.72], [-0.15, 1.87], [-0.15, 1.9]], 0.012, [-0.17, 0, 0], 't2', row(2, 0.34)),
    box([0.012, 0.012, 0.16], [0.2, 1.95, -0.07], 't2'),
    rod(0.004, 0.62, [0.2, 1.64, 0.005], 't2'),
    rod(0.014, 0.09, [0.2, 1.3, 0.005], CERAMIC, { top: 0.009 }),
  ]),
  wc('wc-accessible', 'Toilet, accessible, with rails', `${PAN} cistern disabled wheelchair doc m raised height grab hinged support`, [0.74, 0.75, 0.825], { tints: [{ name: 'Rails', tone: BLUE }], above: drawn(square(0.38, 0.178, 0, -0.286), ...LOO(0.375, -0.197), ...[-0.32, 0.32].flatMap((x) => [square(0.1, 0.02, x, -0.365), square(0.032, 0.71, x, -0.005)])) }, [
    ...pan(0.375, -0.37, 0.46),
    ...prow([[0.18, 0.46], [0.185, 0.466], [0.185, 0.478], [0.172, 0.485], [0, 0.483]], 0.375, -0.07, 't1'),
    box([0.365, 0.37, 0.166], [0, 0.615, -0.292], CERAMIC, { r: 0.022 }),
    box([0.38, 0.034, 0.178], [0, 0.808, -0.286], CERAMIC, { r: 0.012 }),
    box([0.05, 0.02, 0.05], [0.13, 0.74, -0.19], CHROME, { r: 0.006 }),
    // a rail to each side that lifts up out of the way: its top is 0.68 from the floor, as the building regulations have it
    ...hairpin(0.71, 0.2, [-0.32, 0.58, -0.36], 4, row(2, 0.64)),
    box([0.1, 0.24, 0.02], [-0.32, 0.58, -0.365], 't1', { r: 0.006, ...row(2, 0.64) }),
  ]),
  wc('bidet', 'Bidet', 'bathroom ceramic washing wc toilet mixer tap', [0.356, 0.56, 0.515], { above: drawn([[-0.178, -0.28], [0.178, -0.28], ...arc(0, 0.102, 0.178, 0, 180, 13)], oval(0.132, 0.132, 14, 0, 0.09), waste(0, 0.09), ...spout(0, -0.17)) }, bidet),
]

// ── Basins ──

/** A tap for a basin, its foot at a place: `h` is how high it is, over and above a short one. */
function tap([x, y, z]: V3, h = 0) {
  return [rod(0.021, 0.09 + h, [x, y + 0.045 + h / 2, z], CHROME), box([0.03, 0.02, 0.13], [x, y + 0.062 + h, z + 0.065], CHROME, { r: 0.006 }), box([0.02, 0.012, 0.07], [x, y + 0.1 + h, z + 0.012], CHROME, { r: 0.004, turn: [-14, 0, 0] })]
}
/** The waste under a basin that hangs on a wall: down from it at y, and back into the wall. */
const trap = (y: number, z: number, back: number) => [rod(0.016, y - 0.1, [0, (y + 0.1) / 2, z], CHROME), rod(0.032, 0.11, [0, 0.055, z], CHROME), rod(0.016, z - back, [0, 0.085, (z + back) / 2], CHROME, { turn: FACING })]
/** A basin with straight sides: its outline and the hollow in it, how deep it is, and where its top is. */
const block = (out: P2[], hollow: P2[], deep: number, top: number, [x, z]: P2 = [0, 0], more = {}) => {
  const [xs, zs] = [0, 1].map((k) => hollow.map((p) => p[k]))
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  return [
    flat(holed(out, hollow, [0, Math.min(...out.map((p) => p[1]))]), deep, [x, top - deep / 2, z], CERAMIC, more),
    box([x1 - x0 + 0.02, 0.016, z1 - z0 + 0.02], [x + (x0 + x1) / 2, top - deep + 0.014, z + (z0 + z1) / 2], CERAMIC, more),
    rod(0.022, 0.006, [x + (x0 + x1) / 2, top - deep + 0.024, z + (z0 + z1) / 2], CHROME, more),
  ]
}
/** The top of a cabinet that a basin goes down into: its two sides and its back in one piece, `h` high and with its middle at `y`. */
const carcass = (w: number, h: number, y: number) => flat([[-w / 2, -0.23], [w / 2, -0.23], [w / 2, 0.19], [w / 2 - 0.013, 0.19], [w / 2 - 0.013, -0.22], [0.013 - w / 2, -0.22], [0.013 - w / 2, 0.19], [-w / 2, 0.19]], h, [0, y, 0], 't1')
/** The edge of a basin that lies over a cabinet: in front, behind, and at both ends. */
const edge = (w: number, top: number) => [box([w, 0.03, 0.042], [0, top - 0.015, 0.209], CERAMIC), box([w, 0.03, 0.012], [0, top - 0.015, -0.224], CERAMIC), box([0.014, 0.03, 0.406], [0.007 - w / 2, top - 0.015, -0.015], CERAMIC, row(2, w - 0.014))]
const DOORS = { name: 'Doors', tone: '#8f9c92' }
/** "Basin" is in their names already, and is said here again since what is typed counts for more where it is said in that very order. */
const WASH = 'wash hand basin wash basin whb handbasin washbasin sink bathroom ceramic mixer tap'
/** The outlines of basins, and of the hollows in them. */
const SHELL: P2[] = [[-0.28, -0.23], [0.28, -0.23], ...arc(0.11, 0.06, 0.17, 0, 90, 5), ...arc(-0.11, 0.06, 0.17, 90, 180, 5)]
const ROUND = oval(0.165, 0.165, 14, 0, 0.02)
const [WIDE, WIDE_IN] = [soft(0.6, 0.42, 0.014, 2), soft(0.5, 0.26, 0.05, 4, 0, 0.045)]
const [SMALL, SMALL_IN] = [soft(0.4, 0.23, 0.014, 2), soft(0.25, 0.16, 0.04, 4, -0.05, 0.005)]
const vanity = (x: number): P2[][] => [soft(0.46, 0.27, 0.05, 4, x, 0.023), waste(x, 0.023), ...spout(x, -0.17)]

const basins: LibThing[] = [
  basin('basin-pedestal', 'Basin, on a pedestal', `${WASH} full`, [0.56, 0.46, 0.953], { above: drawn(SHELL, ROUND, waste(0, 0.02), ...spout(0, -0.175)) }, [
    lathe([[0.11, 0], [0.1, 0.05], [0.074, 0.35], [0.085, 0.65]], CERAMIC),
    flat(holed(SHELL, ROUND, [0, -0.23]), 0.05, [0, 0.815, 0], CERAMIC),
    lathe([[0.08, 0.63], [0.165, 0.67], [0.2, 0.785], [0.172, 0.84], [0.165, 0.846], [0.155, 0.838], [0.14, 0.77], [0.09, 0.722], [0, 0.712]], CERAMIC, { at: [0, 0, 0.02] }),
    rod(0.022, 0.008, [0, 0.716, 0.02], CHROME),
    ...tap([0, 0.84, -0.175]),
  ]),
  basin('basin-wall', 'Basin, wall hung', `${WASH} floating washroom trap`, [0.6, 0.42, 0.453], { stands: 'wall', h: 0.5, above: drawn(WIDE, WIDE_IN, waste(0, 0.045), ...spout(0, -0.15)) }, [...block(WIDE, WIDE_IN, 0.13, 0.34), ...trap(0.215, 0.045, -0.21), ...tap([0, 0.34, -0.15])]),
  basin('basin-cloakroom', 'Basin, cloakroom', `${WASH} small compact narrow wc toilet hanging`, [0.4, 0.23, 0.453], { stands: 'wall', h: 0.5, above: drawn(SMALL, SMALL_IN, waste(-0.05, 0.005), waste(0.145, 0), square(0.13, 0.03, 0.08)) }, [...block(SMALL, SMALL_IN, 0.11, 0.34), ...trap(0.235, 0, -0.115), ...turned(-90, [0.145, 0.34, 0], tap([0, 0, 0]))]),
  basin('basin-counter', 'Basin, on a stand', `${WASH} washstand round bowl vessel counter top countertop table towels shelf`, [0.8, 0.46, 1.013], { tints: [{ name: 'Wood', tone: OAK }, { name: 'Frame', tone: IRON }, { name: 'Towels', tone: LINEN }] }, [
    box([0.8, 0.045, 0.46], [0, 0.7275, 0], 't1', { r: 0.006 }),
    box([0.03, 0.706, 0.03], [-0.36, 0.353, 0.19], 't2', { again: [{ n: 2, by: [0.72, 0, 0] }, { n: 2, by: [0, 0, -0.38] }] }),
    box([0.72, 0.03, 0.4], [0, 0.2, 0], 't1', { r: 0.005 }),
    lathe([[0.06, 0.75], [0.16, 0.79], [0.198, 0.87], [0.192, 0.873], [0.155, 0.805], [0.06, 0.77], [0, 0.768]], CERAMIC, { at: [-0.06, 0, 0.02] }),
    rod(0.022, 0.006, [-0.06, 0.771, 0.02], CHROME),
    ...turned(-50, [0.2, 0.75, -0.13], tap([0, 0, 0], 0.15)),
    rod(0.05, 0.34, [0.1, 0.265, 0], 't3', { turn: FACING, ...row(2, 0.105) }),
    rod(0.05, 0.34, [0.152, 0.349, 0], 't3', { turn: FACING }),
  ]),
  basin('vanity-1', 'Vanity unit, one basin', `${WASH} cabinet cupboard furniture storage 600`, [0.6, 0.46, 0.953], { tints: [DOORS, { name: 'Handles', tone: CHROME }], above: drawn(square(0.6, 0.46), ...vanity(0)) }, [
    box([0.56, 0.1, 0.38], [0, 0.05, -0.03], GAP),
    box([0.6, 0.6, 0.42], [0, 0.4, -0.02], 't1'),
    carcass(0.6, 0.11, 0.755),
    box([0.598, 0.7, 0.004], [0, 0.457, 0.192], GAP),
    box([0.27, 0.67, 0.01], [-0.15, 0.457, 0.198], 't1', row(2, 0.3)),
    box([0.05, 0.694, 0.02], [-0.2715, 0.457, 0.203], 't1', { r: 0.006, again: [{ n: 2, by: [0.243, 0, 0] }, { n: 2, by: [0.3, 0, 0] }] }),
    box([0.21, 0.05, 0.018], [-0.15, 0.135, 0.202], 't1', { r: 0.006, again: [{ n: 2, by: [0, 0.644, 0] }, { n: 2, by: [0.3, 0, 0] }] }),
    box([0.012, 0.12, 0.018], [-0.026, 0.68, 0.221], 't2', { r: 0.003, ...row(2, 0.052) }),
    ...block(square(0.572, 0.406), soft(0.46, 0.27, 0.05, 4, 0, 0.038), 0.14, 0.84, [0, -0.015]),
    ...edge(0.6, 0.84),
    ...tap([0, 0.84, -0.17]),
  ]),
  basin('vanity-2', 'Vanity unit, two basins', `${WASH} double his and hers cabinet drawers furniture storage floating 1200`, [1.2, 0.46, 0.633], { stands: 'wall', h: 0.32, tints: [DOORS, { name: 'Handles', tone: CHROME }], above: drawn(square(1.2, 0.46), ...vanity(-0.293), ...vanity(0.293)) }, [
    box([1.2, 0.37, 0.42], [0, 0.185, -0.02], 't1'),
    carcass(1.2, 0.12, 0.43),
    box([1.198, 0.48, 0.004], [0, 0.245, 0.192], GAP),
    box([0.593, 0.237, 0.02], [-0.3, 0.123, 0.203], 't1', { r: 0.003, again: [{ n: 2, by: [0.6, 0, 0] }, { n: 2, by: [0, 0.244, 0] }] }),
    box([0.24, 0.012, 0.018], [-0.3, 0.2, 0.221], 't2', { r: 0.003, again: [{ n: 2, by: [0.6, 0, 0] }, { n: 2, by: [0, 0.244, 0] }] }),
    ...block(square(0.586, 0.406), soft(0.46, 0.27, 0.05, 4, 0, 0.038), 0.14, 0.52, [-0.293, -0.015], row(2, 0.586)),
    ...edge(1.2, 0.52),
    ...tap([-0.293, 0.52, -0.17]).map((p) => ({ ...p, ...row(2, 0.586) })),
  ]),
]

// ── Baths ──

/** A slope at the end of a bath to lean back on: from the rim at x and y, down to the floor of it. */
const lean = (x0: number, y0: number, x1: number, y1: number, wide: number, z = 0): Shape => {
  const [dx, dy] = [x0 - x1, y0 - y1]
  const long = Math.hypot(dx, dy)
  const s = Math.sign(dx)
  return box([long, 0.06, wide], [(x0 + x1) / 2 + (s * dy * 0.03) / long, (y0 + y1) / 2 - (Math.abs(dx) * 0.03) / long, z], CERAMIC, { turn: [0, 0, mm((Math.atan2(dy, dx) * 180) / Math.PI - (s < 0 ? 180 : 0))] })
}
/** The sides of a tub that leans outwards, from one outline at its foot to a wider one round the top, with a flat piece between each two points of them. */
const tub = (low: P2[], high: P2[], y0: number, y1: number, thick: number, z: number, tone: string): Shape[] =>
  low.map((a, i) => {
    const j = (i + 1) % low.length
    const half = (p: P2, q: P2) => ({ long: Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2 })
    const [foot, rim] = [half(a, low[j]), half(high[i], high[j])]
    // which way it looks: straight out from its edge, and down by as much as it leans
    const out = [(low[j][1] - a[1]) / foot.long / 2, (a[0] - low[j][0]) / foot.long / 2]
    const far = (rim.x - foot.x) * out[0] + (rim.z - foot.z) * out[1]
    const q = Math.atan2(far, y1 - y0)
    const up = Math.hypot(far, y1 - y0) / 2
    const at: V3 = [(foot.x + rim.x - out[0] * Math.cos(q) * thick) / 2, (y0 + y1 + Math.sin(q) * thick) / 2, (foot.z + rim.z - out[1] * Math.cos(q) * thick) / 2 + z]
    return cut([[-foot.long, -up], [foot.long, -up], [rim.long, up], [-rim.long, up]], thick, at, tone, { turn: [mm((q * 180) / Math.PI), mm((Math.atan2(out[0], out[1]) * 180) / Math.PI), 0] })
  })
/** An outline with round ends, their middles so far from the middle of it, with `n` pieces to each. */
const capsule = (far: number, r: number, n: number, y = 0): P2[] => [...arc(far, y, r, -90, 90, n + 1), ...arc(-far, y, r, 90, 270, n + 1)]
/** Where the water goes, and where it goes if it is left running. */
const plug = (x: number, z: number, y = 0.163) => rod(0.032, 0.006, [x, y, z], CHROME)
/** Two pillars on the edge of a bath, with a spout between them that looks to the right. */
const filler = (x: number, y: number, z: number) => [
  rod(0.018, 0.07, [x, y + 0.035, z - 0.08], CHROME, row(2, 0, 0, 0.16)),
  box([0.036, 0.036, 0.21], [x, y + 0.083, z], CHROME, { r: 0.01 }),
  box([0.13, 0.022, 0.034], [x + 0.075, y + 0.077, z], CHROME, { r: 0.007 }),
]
/** A bath against a wall: the hollow in it, and its panels in front and at the ends. */
const straight = (w: number, d: number, hollow: P2[], h = 0.55) => [
  flat(holed([[w / 2, d / 2 - 0.02], [-w / 2, d / 2 - 0.02], [-w / 2, -d / 2], [w / 2, -d / 2]], hollow, [0, -d / 2]), 0.41, [0, h - 0.205, 0], CERAMIC),
  box([w, 0.044, 0.03], [0, h - 0.016, d / 2 - 0.015], CERAMIC, { r: 0.012 }),
  box([w - 0.01, h - 0.036, 0.01], [0, (h - 0.036) / 2, d / 2 - 0.015], 't1'),
  box([w - 0.01, h - 0.405, d - 0.03], [0, (h - 0.405) / 2, -0.01], 't1'),
]
/** The hollow of a bath in a corner: longest from wall to wall. */
const CORNER = oval(0.64, 0.42, 16).map(([a, b]): P2 => [(a + b) * Math.SQRT1_2 - 0.03, (b - a) * Math.SQRT1_2 - 0.03])
/** A bath that is wider at its left end, to stand in, so far in from its edge. */
const pea = (n: number): P2[] => [[0.85 - n, 0.265 - n], [0.16, 0.265 - n], [0.06, 0.282 - n], [-0.04, 0.328 - n], [-0.14, 0.376 - n], [-0.25, 0.41 - n], [-0.4, 0.425 - n], [-0.55, 0.422 - n], [-0.7, 0.4 - n], [n - 0.85, 0.36 - n], [n - 0.85, n - 0.425], [0.85 - n, n - 0.425]]
/** The screen on the edge of it: a bent strip so broad. */
const strip = (broad: number): P2[] => {
  const line: P2[] = [[-0.14, 0.336], [-0.27, 0.376], [-0.45, 0.386], [-0.65, 0.366], [-0.84, 0.318]]
  return [...line.map(([x, z]): P2 => [x, z + broad / 2]), ...line.reverse().map(([x, z]): P2 => [x, z - broad / 2])]
}
const screen = (broad: number, high: number, y: number, tone: string, more = {}) => flat(strip(broad), high, [0, y, 0], tone, more)
const PANEL = { name: 'Panel', tone: CERAMIC }
const ONE_END = soft(1.51, 0.56, 0.13, 5, 0.035, -0.005)
const TWO_ENDS = soft(1.66, 0.61, 0.17, 5, 0, 0.025)
const FAN: P2[] = [...arc(-0.484, -0.484, 1.2, 14.94, 75.06, 9), [-0.675, 0.675], [-0.675, -0.675], [0.675, -0.675]]
const TUB = 'tub bathroom bathtub soak'

const baths: LibThing[] = [
  ...hands(
    bath('bath', 'Bath, 1700, taps on the left', `${TUB} straight single ended panel`, [1.7, 0.7, 0.651], { solid: true, tints: [PANEL], above: drawn(square(1.7, 0.7), ONE_END, waste(-0.6, -0.005, 0.032), ...pours(([a, b]) => [b - 0.785, a - 0.005])) }, [
      ...straight(1.7, 0.7, ONE_END),
      box([1.56, 0.02, 0.6], [0.035, 0.15, -0.005], CERAMIC),
      lean(0.79, 0.52, 0.47, 0.16, 0.6, -0.005),
      plug(-0.6, -0.005),
      rod(0.03, 0.008, [-0.717, 0.42, -0.005], CHROME, { turn: ACROSS }),
      ...filler(-0.785, 0.55, -0.005),
    ]),
    'bath-right',
    'Bath, 1700, taps on the right',
  ),
  bath('bath-double-ended', 'Bath, double ended, 1800', `${TUB} taps two people central middle panel`, [1.8, 0.8, 0.651], { solid: true, tints: [PANEL], above: drawn(square(1.8, 0.8), TWO_ENDS, waste(0, 0.025, 0.032), ...pours(([a, b]) => [a, b - 0.34])) }, [
    ...straight(1.8, 0.8, TWO_ENDS),
    box([1.7, 0.02, 0.66], [0, 0.15, 0.015], CERAMIC),
    lean(0.83, 0.52, 0.52, 0.16, 0.64, 0.025),
    lean(-0.83, 0.52, -0.52, 0.16, 0.64, 0.025),
    plug(0, 0.025),
    rod(0.03, 0.008, [0, 0.42, -0.277], CHROME, { turn: FACING }),
    ...turned(-90, [0, 0.55, -0.34], filler(0, 0, 0)),
  ]),
  bath('bath-corner', 'Bath, corner', `${TUB} taps curved triangle whirlpool`, [1.35, 1.35, 0.651], { solid: true, above: drawn(FAN, CORNER, waste(-0.03, -0.03, 0.032), ...pours(([a, b]) => [(a + b) * Math.SQRT1_2 - 0.445, (b - a) * Math.SQRT1_2 - 0.445])) }, [
    // its front is part of a circle round a place that is nearly in the corner
    flat(holed([...arc(-0.484, -0.484, 1.186, 14.6, 75.4, 9), [-0.675, 0.663], [-0.675, -0.675], [0.663, -0.675]], CORNER), 0.36, [0, 0.33, 0], CERAMIC),
    flat(holed(FAN, CORNER), 0.045, [0, 0.5275, 0], CERAMIC),
    flat([...arc(-0.484, -0.484, 1.186, 14.6, 75.4, 9), [-0.675, 0.663], [-0.675, -0.675], [0.663, -0.675]], 0.16, [0, 0.08, 0], CERAMIC),
    plug(-0.03, -0.03),
    ...turned(-45, [-0.445, 0.55, -0.445], filler(0, 0, 0)),
  ]),
  ...hands(
    bath('bath-shower', 'Shower bath, P-shaped, left hand', `${TUB} taps over curved mixer head screen`, [1.7, 0.85, 1.989], { solid: true, tints: [{ name: 'Metal', tone: CHROME }], above: drawn(pea(0), pea(0.086), waste(-0.5, -0.04, 0.032), strip(0.022), oval(0.1, 0.1, 12, -0.54, -0.03), square(0.04, 0.26, -0.8, -0.03), square(0.31, 0.018, -0.654, -0.03)) }, [
      flat(holed(pea(0.012), pea(0.09)), 0.37, [0, 0.325, 0], CERAMIC),
      flat(holed(pea(0), pea(0.086)), 0.045, [0, 0.5275, 0], CERAMIC),
      flat(pea(0.012), 0.15, [0, 0.075, 0], CERAMIC),
      lean(0.77, 0.52, 0.45, 0.16, 0.5, -0.08),
      plug(-0.5, -0.04, 0.153),
      screen(0.022, 0.022, 0.561, 't1', row(2, 0, 1.36)),
      screen(0.006, 0.2, 1.26, FROST),
      box([0.022, 1.382, 0.022], [-0.148, 1.241, 0.339], 't1'),
      box([0.022, 1.382, 0.03], [-0.839, 1.241, 0.319], 't1'),
      ...turned(90, [-0.4, 0, -0.03], [...spray(0, 1.04, -0.45, 't1'), box([0.036, 0.024, 0.16], [0, 0.7, -0.37], 't1', { r: 0.006 })]),
    ]),
    'bath-shower-right',
    'Shower bath, P-shaped, right hand',
  ),
  bath('bath-free-standing', 'Bath, free-standing', `${TUB} taps freestanding modern double ended oval floor tap filler`, [1.7, 0.9, 0.97], { solid: true, tints: [{ name: 'Bath', tone: CERAMIC }, { name: 'Taps', tone: CHROME }], above: drawn(capsule(0.45, 0.4, 10, 0.05), capsule(0.45, 0.37, 10, 0.05), waste(0, 0.05, 0.032), waste(0, -0.4, 0.05), square(0.03, 0.25, 0, -0.275)) }, [
    ...tub(capsule(0.45, 0.29, 10), capsule(0.45, 0.4, 10), 0, 0.58, 0.03, 0.05, 't1'),
    flat(capsule(0.45, 0.297, 5), 0.05, [0, 0.095, 0.05], 't1'),
    plug(0, 0.05, 0.123),
    rod(0.05, 0.012, [0, 0.006, -0.4], 't2'),
    rod(0.018, 0.93, [0, 0.475, -0.4], 't2'),
    box([0.03, 0.022, 0.25], [0, 0.9, -0.275], 't2', { r: 0.006 }),
    box([0.014, 0.06, 0.02], [0, 0.94, -0.394], 't2', { r: 0.004 }),
    rod(0.014, 0.16, [0.06, 0.72, -0.4], 't2'),
    box([0.08, 0.02, 0.02], [0.035, 0.75, -0.4], 't2'),
  ]),
  bath('bath-roll-top', 'Bath, roll top, on feet', `${TUB} taps rolltop freestanding claw traditional victorian period cast iron`, [1.7, 0.76, 0.762], { solid: true, tints: [{ name: 'Bath', tone: CERAMIC }, { name: 'Feet', tone: CHROME }], above: drawn(capsule(0.47, 0.38, 8), capsule(0.47, 0.32, 8), waste(0, 0, 0.032), ...pours(([a, b]) => [a, b - 0.35])) }, [
    ...tub(capsule(0.45, 0.25, 8), capsule(0.47, 0.35, 8), 0.12, 0.64, 0.03, 0, 't1'),
    // its rim, in two halves
    ...[1, -1].map((q) => flat([...arc(0.47 * q, 0, 0.38 * q, -90, 90, 9), [0, 0.38 * q], [0, 0.32 * q], ...arc(0.47 * q, 0, 0.32 * q, 90, -90, 9), [0, -0.32 * q], [0, -0.38 * q]], 0.032, [0, 0.645, 0], 't1')),
    flat(capsule(0.45, 0.246, 5), 0.06, [0, 0.15, 0], 't1'),
    lathe([[0, 0], [0.034, 0.004], [0.04, 0.032], [0.024, 0.075], [0.04, 0.17]], 't2', { at: [-0.5, 0, 0.2], ...four(1, -0.4) }),
    plug(0, 0, 0.183),
    ...turned(-90, [0, 0.661, -0.35], filler(0, 0, 0)),
  ]),
]

// ── Showers ──

/** A pane of glass in its frame, so wide and so high, standing at y: what shows of the glass is the frosting on it. */
const pane = (w: number, h: number, y: number, x = 0) => [
  box([0.024, h, 0.024], [x - w / 2 + 0.012, y + h / 2, 0], 't1', row(2, w - 0.024)),
  box([w - 0.048, 0.022, 0.02], [x, y + 0.011, 0], 't1', row(2, 0, h - 0.022)),
  box([w - 0.048, 0.2, 0.006], [x, y + 0.93, 0], FROST),
  box([w - 0.048, 0.03, 0.006], [x, y + 0.79, 0], FROST, row(2, 0, 0.28)),
]
/** What the water comes from, on the wall behind it. */
function spray(x: number, y: number, back: number, tone: string) {
  return [
    box([0.26, 0.04, 0.04], [x, y, back + 0.05], tone, { r: 0.016 }),
    box([0.2, 0.03, 0.034], [x, y, back + 0.017], tone),
    box([0.018, 0.93, 0.018], [x, y + 0.47, back + 0.05], tone, { r: 0.007 }),
    box([0.018, 0.018, 0.31], [x, y + 0.94, back + 0.196], tone),
    rod(0.1, 0.012, [x, y + 0.925, back + 0.31], tone),
  ]
}
const tray = (w: number, d: number) => [box([w, 0.05, d], [0, 0.025, 0], CERAMIC, { r: 0.01 }), rod(0.05, 0.006, [0, 0.051, 0], CHROME)]
const FRAME = { name: 'Frame', tone: CHROME }
const CUBICLE = 'cubicle glass doors mixer head bathroom'
/** The bent front of a quadrant: a strip so broad. */
const front = (broad: number, high: number, y: number, tone: string, more = {}) => flat(bow(-0.05, -0.05, 0.48, broad, 0, 90, 5), high, [0, y, 0], tone, more)

const showers: LibThing[] = [
  shower('shower-square', 'Shower enclosure, square', `${CUBICLE} tray corner 900`, [0.9, 0.9, 1.999], { solid: true, tints: [FRAME] }, [
    ...tray(0.9, 0.9),
    ...turned(0, [0, 0, 0.425], pane(0.88, 1.9, 0.05)),
    ...turned(90, [0.428, 0, -0.018], pane(0.86, 1.9, 0.05)),
    box([0.018, 0.34, 0.02], [0.428, 1.05, 0.44], 't1', { r: 0.005 }),
    ...spray(0, 1.05, -0.45, 't1'),
  ]),
  shower('shower-oblong', 'Shower enclosure, oblong', `${CUBICLE} tray rectangular sliding 1200 800`, [1.2, 0.8, 1.999], { solid: true, tints: [FRAME] }, [
    ...tray(1.2, 0.8),
    ...turned(0, [0, 0, 0.367], pane(0.62, 1.9, 0.05, -0.28)),
    ...turned(0, [0, 0, 0.387], pane(0.6, 1.88, 0.06, 0.28)),
    ...turned(90, [0.578, 0, -0.022], pane(0.754, 1.9, 0.05)),
    ...turned(90, [-0.578, 0, -0.022], pane(0.754, 1.9, 0.05)),
    ...spray(-0.3, 1.05, -0.4, 't1'),
  ]),
  shower('shower-quadrant', 'Shower enclosure, quadrant', `${CUBICLE} tray corner curved round 900`, [0.9, 0.9, 1.999], { solid: true, tints: [FRAME] }, [
    flat([...arc(-0.05, -0.05, 0.5, 0, 90, 6), [-0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]], 0.05, [0, 0.025, 0], CERAMIC),
    rod(0.05, 0.006, [-0.02, 0.051, -0.02], CHROME),
    front(0.02, 0.022, 0.061, 't1', row(2, 0, 1.878)),
    front(0.006, 0.2, 0.98, FROST),
    front(0.006, 0.03, 0.84, FROST, row(2, 0, 0.28)),
    ...turned(0, [-0.24, 0, 0.43], pane(0.4, 1.9, 0.05)),
    ...turned(90, [0.43, 0, -0.24], pane(0.4, 1.9, 0.05)),
    // its two doors slide round to meet in the middle, each with a handle
    ...turned(45, [0.289, 0, 0.289], [box([0.04, 1.858, 0.018], [0, 1, 0], 't1'), box([0.014, 0.34, 0.022], [-0.026, 1.05, 0.014], 't1', { r: 0.004, ...row(2, 0.052) })]),
    ...spray(-0.12, 1.05, -0.45, 't1'),
  ]),
  ...hands(
    shower('shower-walk-in', 'Shower, walk-in, open on the right', `${CUBICLE} enclosure screen tray 1400 900`, [1.4, 0.9, 2.012], { tints: [FRAME] }, [
      ...tray(1.4, 0.9),
      ...turned(0, [-0.24, 0, 0.42], pane(0.9, 1.95, 0.05)),
      box([0.018, 0.018, 0.87], [0.18, 2.003, -0.015], 't1'),
      ...spray(-0.45, 1.05, -0.45, 't1'),
    ]),
    'shower-walk-in-left',
    'Shower, walk-in, open on the left',
  ),
  shower('shower-screen', 'Shower screen, for a wet room', 'walk-in glass panel wetroom open stay bar bathroom', [1, 0.9, 2.018], { tints: [FRAME] }, [...turned(0, [0, 0, 0.438], pane(1, 2, 0)), box([0.018, 0.018, 0.9], [0.48, 2.009, 0], 't1')]),
  shower('shower-tray', 'Shower tray, 1200 by 800', 'base low stone resin bathroom enclosure', [1.2, 0.8, 0.045], { above: drawn(square(1.2, 0.8), soft(1.1, 0.7, 0.05, 3), waste(0, -0.26, 0.05)) }, [flat(holed(square(1.2, 0.8), soft(1.1, 0.7, 0.05, 3)), 0.045, [0, 0.0225, 0], CERAMIC), box([1.12, 0.03, 0.72], [0, 0.015, 0], CERAMIC), rod(0.05, 0.006, [0, 0.032, -0.26], CHROME)]),
  shower('shower-seat', 'Shower seat, folding', 'wet room wetroom disabled accessible doc m stool bench fold wall slatted', [0.402, 0.4, 0.21], { stands: 'wall', h: 0.27, tints: [{ name: 'Seat', tone: WHITE_GOODS }] }, [
    box([0.066, 0.022, 0.36], [-0.168, 0.199, 0.02], 't1', { r: 0.008, ...row(5, 0.084) }),
    box([0.4, 0.016, 0.03], [0, 0.18, -0.12], CHROME, row(2, 0, 0, 0.24)),
    box([0.03, 0.2, 0.014], [-0.14, 0.1, -0.193], CHROME, { r: 0.004, ...row(2, 0.28) }),
    side([[-0.186, 0.02], [-0.186, 0.045], [0.11, 0.174], [0.14, 0.174]], 0.02, [-0.14, 0, 0], CHROME, row(2, 0.28)),
  ]),
]

// ── Urinals ──

/** One urinal, with its back on the wall at `back`: a bowl turned on a lathe that leans well out to the front, so that its rim comes down from the plate behind it to a lip. `more` has the row that it stands in. */
const LEAN = 38
const bowl = (x: number, back: number, more = {}) => {
  // so far along the middle line of the bowl, which goes up and out from near the wall
  const on = (far: number): V3 => [x, mm(0.026 + far * Math.cos((LEAN * Math.PI) / 180)), mm(back + 0.036 + far * Math.sin((LEAN * Math.PI) / 180))]
  return [
    lathe([[0, 0], [0.052, 0.008], [0.1, 0.075], [0.135, 0.17], [0.16, 0.29], [0.155, 0.3], [0.146, 0.292], [0.107, 0.15], [0, 0.08]], CERAMIC, { at: on(0), turn: [LEAN, 0, 0], ...more }),
    lathe([[0.024, 0], [0.02, 0.012], [0, 0.012]], CHROME, { at: on(0.082), turn: [LEAN, 0, 0], ...more }),
    box([0.31, 0.5, 0.066], [x, 0.35, back + 0.033], CERAMIC, { r: 0.03, ...more }),
    rod(0.013, 0.14, [x, 0.665, back + 0.04], CHROME, more),
  ]
}
const GENTS = 'wc toilet gents men mens washroom ceramic pub school'

const urinals: LibThing[] = [
  urinal('urinal', 'Urinal', `${GENTS} bowl`, [0.32, 0.343, 0.735], { stands: 'wall', h: 0.48 }, bowl(0, -0.1715)),
  urinal('urinal-3', 'Urinals, row of three', `${GENTS} bowls dividers cistern trough`, [1.72, 0.42, 1.4], { stands: 'wall', h: 0.48 }, [
    ...bowl(-0.7, -0.21, row(3, 0.7)),
    side([[-0.21, 0.02], [0.05, 0.02], [0.21, 0.2], [0.21, 0.66], [0.15, 0.74], [-0.21, 0.74]], 0.024, [-0.35, 0, 0], CERAMIC, row(2, 0.7)),
    rod(0.013, 1.426, [0, 0.735, -0.17], CHROME, { turn: ACROSS }),
    rod(0.013, 0.42, [0, 0.94, -0.17], CHROME),
    box([0.4, 0.27, 0.17], [0, 1.265, -0.125], CERAMIC, { r: 0.02 }),
  ]),
]

// ── What is put on the wall and beside it ──

const TOWEL = { name: 'Towel', tone: LINEN }
/** A towel hung over a rail at y, so long in front and a little shorter behind. */
const towel = (w: number, long: number, x: number, y: number, z: number, tone: string) => [
  box([w, long, 0.014], [x, y - long / 2 + 0.018, z + 0.018], tone, { r: 0.006 }),
  box([w, long * 0.8, 0.014], [x, y - long * 0.4 + 0.018, z - 0.018], tone, { r: 0.006 }),
  box([w, 0.022, 0.05], [x, y + 0.014, z], tone, { r: 0.01 }),
]
/** What shines on a mirror: two pale strips across it, leaning. */
const glint = (w: number, h: number, x: number, y: number, z: number) => [
  cut([[-w * 0.36, -h * 0.02], [-w * 0.2, -h * 0.02], [w * 0.16, h * 0.42], [0, h * 0.42]], 0.004, [x, y, z], SHINE),
  cut([[-w * 0.12, -h * 0.02], [-w * 0.06, -h * 0.02], [w * 0.3, h * 0.42], [w * 0.24, h * 0.42]], 0.004, [x, y, z], SHINE),
]

const fittings: LibThing[] = [
  rail('grab-rail', 'Grab rail, 600', 'handrail hand rail support bar disabled accessible doc m bathroom shower toilet wall', [0.68, 0.084, 0.08], { stands: 'wall', h: 0.62, tints: [{ name: 'Rail', tone: WHITE_GOODS }] }, [
    rod(0.017, 0.6, [0, 0.04, 0.025], 't1', { turn: ACROSS }),
    rod(0.017, 0.06, [-0.3, 0.04, -0.005], 't1', { turn: FACING, ...row(2, 0.6) }),
    rod(0.04, 0.012, [-0.3, 0.04, -0.0365], 't1', { turn: FACING, ...row(2, 0.6) }),
  ]),
  rail('rail-drop-down', 'Drop-down rail', 'grab handrail hinged folding support bar disabled accessible doc m bathroom toilet wall', [0.1, 0.75, 0.24], { stands: 'wall', h: 0.46, tints: [{ name: 'Rail', tone: WHITE_GOODS }] }, [...hairpin(0.735, 0.2, [0, 0.12, -0.36], 6), box([0.1, 0.24, 0.02], [0, 0.12, -0.365], 't1', { r: 0.006 })]),
  rail('bathroom-mirror', 'Bathroom mirror', 'glass plain frameless rectangular wall shaving', [0.6, 0.022, 0.8], { stands: 'wall', h: 1.1 }, [box([0.56, 0.76, 0.012], [0, 0.4, -0.005], GAP), box([0.6, 0.8, 0.008], [0, 0.4, 0.004], MIRROR), ...glint(0.6, 0.8, 0, 0.3, 0.009)]),
  rail('mirror-cabinet', 'Mirror cabinet, two doors', 'bathroom medicine cupboard storage wall shaving glass', [0.6, 0.14, 0.7], { stands: 'wall', h: 1.15, tints: [{ name: 'Sides', tone: WHITE_GOODS }] }, [
    box([0.6, 0.7, 0.12], [0, 0.35, -0.01], 't1'),
    box([0.596, 0.696, 0.004], [0, 0.35, 0.05], GAP),
    box([0.298, 0.7, 0.014], [-0.151, 0.35, 0.059], MIRROR, row(2, 0.302)),
    ...glint(0.297, 0.7, -0.151, 0.3, 0.068),
    ...glint(0.297, 0.7, 0.151, 0.3, 0.068),
  ]),
  rail('towel-bar', 'Towel rail, with a towel', 'holder bar bathroom chrome hand bath hanging', [0.6, 0.082, 0.512], { stands: 'wall', h: 0.65, tints: [TOWEL, { name: 'Rail', tone: CHROME }] }, [
    rod(0.009, 0.58, [0, 0.482, 0.016], 't2', { turn: ACROSS }),
    box([0.022, 0.05, 0.075], [-0.289, 0.487, -0.0035], 't2', { r: 0.006, ...row(2, 0.578) }),
    ...towel(0.42, 0.5, -0.03, 0.482, 0.016, 't1'),
  ]),
  rail('towel-ring', 'Towel ring', 'holder hand bathroom chrome hanging kitchen', [0.18, 0.068, 0.404], { stands: 'wall', h: 0.8, tints: [TOWEL, { name: 'Ring', tone: CHROME }] }, [
    cut(holed(oval(0.09, 0.09, 12), oval(0.078, 0.078, 12)), 0.01, [0, 0.29, 0.009], 't2'),
    rod(0.024, 0.045, [0, 0.38, -0.011], 't2', { turn: FACING }),
    ...towel(0.13, 0.24, 0, 0.222, 0.009, 't1'),
  ]),
  rail('towels-folded', 'Towels, folded', 'bath hand pile stack linen cotton hotel shelf', [0.36, 0.26, 0.202], { stands: 'top', tints: [{ name: 'Towels', tone: '#dfe3e2' }, { name: 'Hand towels', tone: '#8fa9ac' }] }, [
    box([0.36, 0.062, 0.26], [0, 0.031, 0], 't1', { r: 0.024 }),
    box([0.35, 0.062, 0.25], [0.003, 0.089, -0.003], 't1', { r: 0.024 }),
    box([0.28, 0.044, 0.2], [-0.012, 0.138, 0.01], 't2', { r: 0.018 }),
    box([0.276, 0.044, 0.2], [-0.008, 0.18, 0.006], 't2', { r: 0.018 }),
  ]),
  rail('toilet-roll', 'Toilet roll holder', 'paper loo bog wc bathroom wall tissue', [0.143, 0.12, 0.13], { stands: 'wall', h: 0.65, tints: [{ name: 'Holder', tone: CHROME }] }, [
    rod(0.05, 0.1, [0.02, 0.08, 0.01], WHITE_GOODS, { turn: ACROSS }),
    box([0.1, 0.09, 0.004], [0.02, 0.045, 0.058], WHITE_GOODS),
    rod(0.021, 0.106, [0.02, 0.08, 0.01], '#b9a78c', { turn: ACROSS }),
    rod(0.007, 0.13, [0.005, 0.08, 0.01], 't1', { turn: ACROSS }),
    box([0.014, 0.014, 0.07], [-0.058, 0.08, -0.02], 't1', { r: 0.004 }),
    rod(0.022, 0.01, [-0.048, 0.08, -0.055], 't1', { turn: FACING }),
  ]),
  rail('toilet-brush', 'Toilet brush', 'loo wc bathroom cleaning holder', [0.1, 0.1, 0.4], { tints: [{ name: 'Holder', tone: CHROME }] }, [rod(0.05, 0.16, [0, 0.08, 0], 't1'), rod(0.028, 0.02, [0, 0.17, 0], 't1'), rod(0.008, 0.2, [0, 0.28, 0], 't1'), rod(0.013, 0.04, [0, 0.38, 0], 't1')]),
  rail('soap-dispenser', 'Soap dispenser, on the wall', 'hand wash sanitiser gel liquid pump washroom', [0.1, 0.094, 0.2], { stands: 'wall', h: 1.05, tints: [{ name: 'Case', tone: WHITE_GOODS }] }, [
    box([0.1, 0.16, 0.09], [0, 0.12, -0.002], 't1', { r: 0.018 }),
    box([0.084, 0.044, 0.05], [0, 0.044, 0.018], '#b9bfc3', { r: 0.012 }),
    box([0.02, 0.05, 0.006], [0, 0.135, 0.044], DARK_GLASS, { r: 0.003 }),
    rod(0.009, 0.03, [0, 0.015, 0.005], GAP),
  ]),
  rail('soap-bottle', 'Soap bottle', 'hand wash pump liquid basin sink kitchen bathroom', [0.072, 0.072, 0.19], { stands: 'top', tints: [{ name: 'Bottle', tone: '#a9835a' }] }, [
    lathe([[0.032, 0], [0.034, 0.004], [0.034, 0.115], [0.012, 0.136]], 't1'),
    lathe([[0.036, 0.035], [0.036, 0.085]], WHITE_GOODS),
    rod(0.014, 0.018, [0, 0.143, 0], GAP),
    rod(0.004, 0.03, [0, 0.165, 0], GAP),
    box([0.02, 0.012, 0.055], [0, 0.184, 0.008], GAP, { r: 0.004 }),
  ]),
  rail('paper-towels', 'Paper towel dispenser', 'hand drying washroom wall holder c fold blue roll', [0.28, 0.122, 0.38], { stands: 'wall', h: 1.15, tints: [{ name: 'Case', tone: WHITE_GOODS }] }, [
    box([0.28, 0.34, 0.12], [0, 0.21, -0.001], 't1', { r: 0.02 }),
    box([0.18, 0.014, 0.06], [0, 0.041, 0.005], GAP),
    box([0.13, 0.05, 0.004], [0, 0.025, 0.008], WHITE_GOODS, { turn: [8, 0, 0] }),
    box([0.03, 0.12, 0.006], [0, 0.22, 0.058], DARK_GLASS, { r: 0.002 }),
    rod(0.008, 0.006, [0, 0.355, 0.058], CHROME, { turn: FACING }),
  ]),
  rail('towel-bin', 'Waste bin, for paper towels', 'rubbish trash hand washroom swing lid steel', [0.33, 0.25, 0.62], { tints: [{ name: 'Bin', tone: STAINLESS }] }, [
    box([0.33, 0.47, 0.25], [0, 0.235, 0], 't1', { r: 0.012 }),
    side([[-0.121, 0.47], [0.121, 0.47], [0.05, 0.62], [-0.05, 0.62]], 0.32, [0, 0, 0], 't1'),
    box([0.27, 0.13, 0.008], [0, 0.546, 0.088], GAP, { turn: [-25.3, 0, 0] }),
    box([0.25, 0.116, 0.008], [0, 0.547, 0.091], 't1', { turn: [-25.3, 0, 0] }),
  ]),
  rail('baby-changer', 'Baby changing table', 'changer nappy folding wall washroom parent station unit', [0.86, 0.56, 0.5], { stands: 'wall', h: 0.8, tints: [{ name: 'Case', tone: WHITE_GOODS }] }, [
    box([0.86, 0.5, 0.1], [0, 0.25, -0.23], 't1', { r: 0.03 }),
    box([0.84, 0.05, 0.46], [0, 0.045, 0.05], 't1', { r: 0.02 }),
    box([0.84, 0.05, 0.05], [0, 0.085, 0.255], 't1', { r: 0.018 }),
    box([0.05, 0.05, 0.42], [-0.395, 0.085, 0.05], 't1', { r: 0.018, ...row(2, 0.79) }),
    box([0.7, 0.014, 0.4], [0, 0.074, 0.03], '#aeb7bd', { r: 0.006 }),
    box([0.05, 0.012, 0.4], [0, 0.084, 0.03], GAP, { r: 0.004 }),
    // a baby on it, to say what it is for
    box([0.2, 0.2, 0.006], [0, 0.33, -0.178], '#5f8fb0', { r: 0.003 }),
    rod(0.032, 0.006, [-0.045, 0.375, -0.174], WHITE_GOODS, { turn: FACING }),
    box([0.1, 0.05, 0.006], [0.01, 0.31, -0.174], WHITE_GOODS, { r: 0.003, turn: [0, 0, -28] }),
    box([0.055, 0.022, 0.006], [0.056, 0.264, -0.174], WHITE_GOODS, { r: 0.003, turn: [0, 0, 20] }),
  ]),
  rail('sanitary-bin', 'Sanitary bin', 'ladies toilet washroom hygiene waste disposal', [0.17, 0.5, 0.56], { tints: [{ name: 'Bin', tone: '#e4e6e5' }] }, [
    box([0.16, 0.46, 0.49], [0, 0.23, 0], 't1', { r: 0.014 }),
    side([[-0.25, 0.44], [0.25, 0.44], [0.25, 0.47], [0.17, 0.538], [0.05, 0.556], [-0.21, 0.556], [-0.25, 0.53]], 0.17, [0, 0, 0], '#c9cdcd'),
    box([0.13, 0.012, 0.16], [0, 0.554, -0.06], '#9aa2a5', { r: 0.004 }),
    box([0.09, 0.02, 0.012], [0, 0.505, 0.215], '#9aa2a5', { r: 0.005, turn: [-48, 0, 0] }),
  ]),
]

// ── Rows of lavatories ──

/** How far it is from one cubicle to the next. */
const NEXT = 0.9
/** So many cubicles side by side, on feet and with nothing in them. The door of the first is open, for the lavatory that is put in it to be seen. */
const cubicles = (id: string, name: string, words: string, n: number) => {
  const w = n * NEXT + 0.02
  const at = (x: number) => mm(x - ((n - 1) * NEXT) / 2)
  // the two narrow pieces beside every door, and the doors that are shut
  const sides = { again: [{ n: 2, by: [0.748, 0, 0] as V3 }, ...(n > 1 ? [{ n, by: [NEXT, 0, 0] as V3 }] : [])] }
  const shut = n > 2 ? row(n - 1, NEXT) : {}
  const lock = (x: number, z: number, tone: string, more = {}) => [box([0.05, 0.07, 0.012], [x, 1.02, z], STEEL, { r: 0.004, ...more }), box([0.026, 0.012, 0.006], [x, 1.036, z + 0.006], tone, more)]
  return wc(id, name, `stall partition public school office pub changing room loo ${words}`, [w, 1.5, 2.04], { tints: [{ name: 'Panels', tone: '#d5d8d6' }, { name: 'Doors', tone: '#5f7f8c' }] }, [
    box([0.02, 1.85, 1.466], [at(-NEXT / 2), 1.075, -0.017], 't1', row(n + 1, NEXT)),
    box([0.142, 1.85, 0.02], [at(-0.374), 1.075, 0.725], 't1', sides),
    box([0.03, 0.15, 0.03], [at(-0.374), 0.075, 0.725], STEEL, sides),
    box([w, 0.04, 0.05], [0, 2.02, 0.725], STEEL, { r: 0.006 }),
    ...turned(62, [at(-0.295), 0, 0.72], [box([0.59, 1.8, 0.02], [0.295, 1.075, 0], 't2'), ...lock(0.53, 0.016, '#4c9a5c')]),
    ...(n > 1 ? [box([0.6, 1.8, 0.02], [at(NEXT), 1.075, 0.725], 't2', shut), ...lock(at(NEXT + 0.235), 0.741, '#b0352f', shut)] : []),
  ])
}
const rows: LibThing[] = [cubicles('cubicle', 'Toilet cubicle', 'washroom', 1), cubicles('cubicles-three', 'Toilet cubicles, row of three', 'washrooms', 3)]

// The showers come before the baths: a search has them in this order, and whoever looks for a shower is not after a bath with one over it.
export const BATHROOM: LibThing[] = [...wcs, ...rows, ...basins, ...showers, ...baths, ...urinals, ...fittings]
