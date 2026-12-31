// Radiators, and what the water, the gas and the oil of a building come in by and are kept in.

import type { LibThing } from '../library'
import { mm, type P2, type V3 } from '../look3'
import { drawn, flat, square } from './outlines'
import { BLACK, BLUE, BRASS, CHARCOAL, CHROME, CONCRETE, COPPER, DEEP_GREEN, GLASS, GREY, IRON, LIGHT_GREY, PINE, RED, STAINLESS, WHITE, WHITE_GOODS, YELLOW } from './tones'
import { ball, box, cut, family, four, lathe, rod, row } from './write'

const rad = family('item', 'Heating and water', 'RAD')
const tank = family('item', 'Heating and water', 'TNK')

const GAP = '#4a4e52'
/** A round thing on the front of another, and one that lies across. */
const FACING: V3 = [90, 0, 0]
const ACROSS: V3 = [90, 90, 0]

// ── Radiators ──

const COLOUR = { name: 'Colour', tone: WHITE_GOODS }
const HEAT = 'central heating wet water steel valves trv'

/** The ribs down the front of a panel, from y0 to y1, with a groove between each two: `z` is where its front is. An outline has 32 corners at most, so a wide one is in pieces. */
const ribs = (w: number, y0: number, y1: number, z: number) => {
  const all = Math.round(w / 0.066)
  const pieces = [1, 2, 3, 4].find((p) => !(all % p) && all / p <= 9) ?? 4
  const [n, wide] = [all / pieces, w / pieces]
  const grooves = Array.from({ length: n }, (_, i) => wide / 2 - ((i + 0.5) * wide) / n).flatMap((x): P2[] => [[x + 0.014, z], [x, z - 0.012], [x - 0.014, z]])
  return flat([[wide / 2, z - 0.018], [wide / 2, z], ...grooves, [-wide / 2, z], [-wide / 2, z - 0.018]], y1 - y0, [mm((wide - w) / 2), mm((y0 + y1) / 2), 0], 't1', pieces > 1 ? row(pieces, wide) : {})
}
/** The valves at the foot of a radiator, and the pipes that come up to them out of the floor: the one that is turned to a number is on the left. */
const valves = (w: number, z: number, y = 0.18) => [
  rod(0.008, y, [-w / 2 - 0.035, y / 2, z], CHROME, row(2, w + 0.07)),
  box([0.074, 0.024, 0.024], [-w / 2 - 0.02, y, z], CHROME, { r: 0.008, ...row(2, w + 0.04) }),
  rod(0.022, 0.075, [-w / 2 - 0.035, y + 0.05, z], WHITE_GOODS, { top: 0.018 }),
  rod(0.014, 0.034, [w / 2 + 0.035, y + 0.028, z], WHITE_GOODS),
]
/** A panel radiator 600 high, so wide between its valves. `deep` is how far it stands out from the wall. */
const panels = (w: number, deep: number) => {
  const z = deep / 2
  const back = deep > 0.12 ? 0.03 : 0.04 // from the wall to the back of it
  const body = deep - back - 0.018
  return [
    ribs(w, 0.178, 0.722, z),
    box([w, 0.028, 0.018], [0, 0.164, z - 0.009], 't1', { r: 0.005, ...row(2, 0, 0.572) }),
    box([w - 0.006, 0.588, body], [0, 0.452, z - 0.018 - body / 2], 't1'),
    box([w - 0.05, 0.004, 0.014], [0, 0.7455, z - 0.034], GAP, deep > 0.12 ? row(3, 0, 0, -0.026) : {}),
    box([0.03, 0.5, back + 0.004], [0.12 - w / 2, 0.45, (back + 0.004) / 2 - z], LIGHT_GREY, row(2, w - 0.24)),
    ...valves(w, z - 0.032),
  ]
}
/** From above it is a bar with a valve at each end: the lines of its ribs and of its grille would run together. */
const plan = (w: number, d: number, z: number, valve: number) => drawn(square(w, d, 0, z), square(0.057, 0.036, -w / 2 - 0.0285, valve), square(0.057, 0.036, w / 2 + 0.0285, valve))
const single = (w: number) => rad(`radiator-${w * 1000}`, `Radiator, ${w * 1000} mm`, `${HEAT} panel convector white single k1 type 11`, [mm(w + 0.114), 0.1, 0.75], { tints: [COLOUR], above: plan(w, 0.06, 0.02, 0.02) }, panels(w, 0.1))
const double = (w: number) => rad(`radiator-double-${w * 1000}`, `Radiator, double, ${w * 1000} mm`, `${HEAT} panel convector white k2 type 22`, [mm(w + 0.114), 0.15, 0.75], { tints: [COLOUR], above: plan(w, 0.12, 0.015, 0.045) }, panels(w, 0.15))

const radiators: LibThing[] = [
  ...[0.6, 0.8, 1, 1.2, 1.6].map(single),
  ...[0.6, 1, 1.4].map(double),
  rad('radiator-tall', 'Radiator, tall', `${HEAT} vertical upright designer tubes anthracite kitchen hall`, [0.47, 0.11, 1.9], { tints: [{ ...COLOUR, tone: CHARCOAL }] }, [
    box([0.05, 1.78, 0.044], [-0.21, 1.01, 0.033], 't1', { r: 0.016, ...row(7, 0.07) }),
    box([0.45, 0.05, 0.03], [0, 0.2, 0], 't1', row(2, 0, 1.62)),
    box([0.04, 0.06, 0.07], [-0.12, 0.3, -0.02], 't1', { again: [{ n: 2, by: [0.24, 0, 0] }, { n: 2, by: [0, 1.42, 0] }] }),
    rod(0.008, 0.09, [-0.21, 0.045, 0.03], CHROME, row(2, 0.42)),
    box([0.028, 0.05, 0.028], [-0.21, 0.105, 0.03], CHROME, { r: 0.008, ...row(2, 0.42) }),
    rod(0.02, 0.066, [-0.21, 0.09, 0.022], WHITE_GOODS, { turn: FACING }),
  ]),
  rad('radiator-column', 'Radiator, column', `${HEAT} traditional victorian school cast iron period old fashioned`, [0.669, 0.17, 0.7], { tints: [COLOUR] }, [
    box([0.038, 0.58, 0.14], [-0.2585, 0.41, 0.015], 't1', { r: 0.018, ...row(12, 0.047) }),
    rod(0.022, 0.53, [0, 0.17, 0.015], 't1', { turn: ACROSS, ...row(2, 0, 0.48) }),
    box([0.004, 0.42, 0.011], [-0.2775, 0.41, -0.008], GAP, { again: [{ n: 2, by: [0.555, 0, 0] }, { n: 2, by: [0, 0, 0.046] }] }),
    box([0.04, 0.14, 0.036], [-0.2585, 0.07, -0.025], 't1', { r: 0.01, ...four(0.517, 0.08) }),
    box([0.03, 0.05, 0.035], [-0.12, 0.6, -0.0675], 't1', row(2, 0.24)),
    ...valves(0.555, 0.015, 0.17),
  ]),
  rad('radiator-towel', 'Towel radiator', `${HEAT} heated rail ladder warmer bathroom chrome plumbed`, [0.5, 0.11, 1.12], { stands: 'wall', h: 0.35, tints: [{ ...COLOUR, tone: CHROME }] }, [
    box([0.03, 1.06, 0.03], [-0.235, 0.59, 0.02], 't1', { r: 0.013, ...row(2, 0.47) }),
    box([0.47, 0.022, 0.022], [0, 0.12, 0.036], 't1', { r: 0.009, ...row(6, 0, 0.045) }),
    box([0.47, 0.022, 0.022], [0, 0.48, 0.036], 't1', { r: 0.009, ...row(5, 0, 0.045) }),
    box([0.47, 0.022, 0.022], [0, 0.79, 0.036], 't1', { r: 0.009, ...row(3, 0, 0.045) }),
    box([0.47, 0.022, 0.022], [0, 1.01, 0.036], 't1', { r: 0.009, ...row(2, 0, 0.045) }),
    rod(0.009, 0.066, [-0.235, 0.25, -0.022], 't1', { turn: FACING, again: [{ n: 2, by: [0.47, 0, 0] }, { n: 2, by: [0, 0.75, 0] }] }),
    box([0.028, 0.06, 0.028], [-0.235, 0.03, 0.02], 't1', { r: 0.008, ...row(2, 0.47) }),
    rod(0.008, 0.07, [-0.235, 0.02, -0.02], 't1', { turn: FACING, ...row(2, 0.47) }),
    rod(0.015, 0.046, [-0.235, 0.034, 0.032], WHITE_GOODS, { turn: FACING }),
  ]),
  rad('radiator-cover', 'Radiator cover', 'cabinet box grille slatted shelf hall mdf', [1.3, 0.2, 0.86], { top: true, tints: [{ name: 'Colour', tone: WHITE }] }, [
    box([1.3, 0.025, 0.2], [0, 0.8475, 0], 't1', { r: 0.005 }),
    box([0.018, 0.835, 0.175], [-0.62, 0.4175, -0.0085], 't1', row(2, 1.24)),
    box([1.222, 0.1, 0.018], [0, 0.05, 0.07], 't1', row(2, 0, 0.735)),
    box([0.09, 0.635, 0.018], [-0.566, 0.4175, 0.07], 't1', row(2, 1.132)),
    box([1.23, 0.72, 0.004], [0, 0.4175, 0.045], GAP),
    box([0.024, 0.64, 0.01], [-0.483, 0.4175, 0.066], 't1', row(18, 0.0568)),
  ]),
]

// ── Water ──

/** A pipe between two places that are straight over, beside or in front of one another. */
const pipe = (a: V3, b: V3, tone: string, r = 0.011) => {
  const k = [0, 1, 2].find((i) => a[i] !== b[i]) ?? 1
  return rod(r, Math.abs(a[k] - b[k]), a.map((n, i) => (n + b[i]) / 2) as V3, tone, k === 1 ? {} : { turn: k ? FACING : ACROSS })
}
/** A valve in a pipe that goes up: its brass body, and what turns it, towards the front. */
const stop = ([x, y, z]: V3, tone: string) => [
  box([0.034, 0.075, 0.034], [x, y, z], BRASS, { r: 0.01 }),
  rod(0.011, 0.05, [x, y + 0.004, z + 0.035], BRASS, { turn: FACING }),
  box([0.066, 0.014, 0.012], [x, y + 0.004, z + 0.064], tone, { r: 0.005 }),
  box([0.014, 0.066, 0.012], [x, y + 0.004, z + 0.064], tone, { r: 0.005 }),
]
/** What a pipe is held to the wall with. */
const clip = (x: number, y: number, z: number, back: number, wide: number, tone: string, more = {}) => box([wide, 0.02, z - back + wide / 2 - 0.004], [x, y, (z + back + wide / 2 - 0.004) / 2], tone, { r: 0.004, ...more })
const LID = '#2a2c30'
const PLASTIC = '#3a3d42'
/** A cold tank with a lid, on its boards. */
const cistern = (w: number, d: number, h: number) => [
  box([0.075, 0.05, d], [-w * 0.32, 0.025, 0], PINE, row(3, w * 0.32)),
  box([w * 0.94, 0.02, d], [0, 0.06, 0], '#c4a474'),
  cut([[-w * 0.44, 0], [w * 0.44, 0], [w / 2 - 0.01, h], [0.01 - w / 2, h]], d - 0.05, [0, 0.07, 0], PLASTIC),
  box([0.05, h - 0.06, 0.02], [-w * 0.33, 0.04 + h / 2, d / 2 - 0.024], PLASTIC, { r: 0.006, ...row(4, w * 0.22) }),
  box([w, 0.05, d], [0, 0.085 + h, 0], LID, { r: 0.018 }),
]
const CYLINDER = 'tank immersion heater airing cupboard plant room boiler'

const water: LibThing[] = [
  tank('hot-water-cylinder', 'Hot water cylinder', `${CYLINDER} unvented mains pressure white steel`, [0.68, 0.592, 1.62], { solid: true }, [
    lathe([[0.255, 0], [0.275, 0.02], [0.275, 1.39], [0.245, 1.46], [0.13, 1.5], [0, 1.507]], WHITE_GOODS, { at: [0, 0, -0.02] }),
    lathe([[0.277, 0.1], [0.277, 0.112]], LIGHT_GREY, { at: [0, 0, -0.02], ...row(2, 0, 1.24) }),
    box([0.13, 0.2, 0.08], [0, 0.45, 0.255], LIGHT_GREY, { r: 0.014, ...row(2, 0, 0.5) }),
    rod(0.032, 0.02, [0, 0.72, 0.254], BLACK, { turn: FACING }),
    rod(0.025, 0.004, [0, 0.72, 0.265], WHITE_GOODS, { turn: FACING }),
    pipe([0, 1.49, -0.02], [0, 1.62, -0.02], COPPER),
    // what lets go if it gets too hot, and where that goes
    pipe([0.24, 1.22, 0], [0.31, 1.22, 0], BRASS, 0.013),
    box([0.04, 0.05, 0.04], [0.318, 1.22, 0], BRASS, { r: 0.008 }),
    pipe([0.318, 1.2, 0], [0.318, 0.98, 0], COPPER),
    rod(0.012, 0.06, [0.318, 0.93, 0], '#3f7a86', { top: 0.022 }),
    pipe([0.318, 0.9, 0], [0.318, 0, 0], COPPER),
    // the cold comes in at the foot, and the heating goes through it
    pipe([-0.24, 0.3, 0.06], [-0.319, 0.3, 0.06], COPPER),
    pipe([-0.319, 0.31, 0.06], [-0.319, 0, 0.06], COPPER),
    box([0.042, 0.1, 0.05], [-0.319, 0.16, 0.06], BRASS, { r: 0.01 }),
    pipe([-0.24, 0.5, -0.08], [-0.319, 0.5, -0.08], COPPER),
    pipe([-0.319, 0.51, -0.08], [-0.319, 0, -0.08], COPPER),
    pipe([-0.24, 0.85, -0.03], [-0.319, 0.85, -0.03], COPPER),
    pipe([-0.319, 0.86, -0.03], [-0.319, 0, -0.03], COPPER),
  ]),
  tank('hot-water-cylinder-copper', 'Hot water cylinder, copper, lagged', `${CYLINDER} vented foam jacket old`, [0.558, 0.504, 1.25], { solid: true, tints: [{ name: 'Lagging', tone: '#86a08a' }] }, [
    lathe([[0.205, 0], [0.215, 0.06]], COPPER),
    lathe([[0.225, 0.05], [0.25, 0.075], [0.25, 0.86], [0.222, 0.96], [0.13, 1.03], [0, 1.05]], 't1'),
    rod(0.05, 0.024, [0, 1.052, 0], COPPER),
    rod(0.04, 0.07, [0, 1.095, 0], BLACK, { top: 0.034 }),
    lathe([[0.2515, 0.33], [0.2515, 0.345]], LID),
    box([0.055, 0.1, 0.05], [0.12, 0.34, 0.219], WHITE_GOODS, { r: 0.006, turn: [0, 28, 0] }),
    pipe([-0.12, 0.98, 0], [-0.12, 1.25, 0], COPPER),
    pipe([-0.2, 0.2, 0.05], [-0.268, 0.2, 0.05], COPPER),
    pipe([-0.268, 0.21, 0.05], [-0.268, 0, 0.05], COPPER),
    pipe([-0.2, 0.7, -0.05], [-0.268, 0.7, -0.05], COPPER),
    pipe([-0.268, 0.71, -0.05], [-0.268, 0, -0.05], COPPER),
    pipe([0.2, 0.45, -0.05], [0.268, 0.45, -0.05], COPPER),
    pipe([0.268, 0.46, -0.05], [0.268, 0, -0.05], COPPER),
  ]),
  tank('cold-water-tank', 'Cold water tank, for a loft', 'cistern storage attic plastic black lid ball valve', [1.267, 0.7, 0.66], { solid: true }, [
    ...cistern(1.1, 0.7, 0.55),
    // in on the right, through the ball valve, and out near the foot on the left
    pipe([0.52, 0.55, 0.1], [0.61, 0.55, 0.1], COPPER),
    pipe([0.61, 0.56, 0.1], [0.61, 0, 0.1], COPPER),
    box([0.05, 0.07, 0.05], [0.61, 0.4, 0.1], BRASS, { r: 0.012 }),
    pipe([-0.48, 0.13, 0.1], [-0.618, 0.13, 0.1], COPPER, 0.014),
    pipe([-0.618, 0.142, 0.1], [-0.618, 0, 0.1], COPPER, 0.014),
    box([0.05, 0.05, 0.05], [-0.56, 0.13, 0.1], BRASS, { r: 0.012 }),
    rod(0.032, 0.012, [-0.56, 0.161, 0.1], RED),
    pipe([0.52, 0.5, -0.15], [0.622, 0.5, -0.15], WHITE_GOODS),
  ]),
  tank('header-tank', 'Header tank, for heating', 'feed and expansion f&e cistern loft small plastic black lid ball valve top up', [0.6, 0.34, 0.44], {}, [
    ...cistern(0.5, 0.34, 0.33),
    pipe([0.22, 0.34, 0.05], [0.29, 0.34, 0.05], COPPER),
    pipe([0.289, 0.35, 0.05], [0.289, 0, 0.05], COPPER),
    pipe([-0.2, 0.12, 0.05], [-0.29, 0.12, 0.05], COPPER),
    pipe([-0.289, 0.13, 0.05], [-0.289, 0, 0.05], COPPER),
  ]),
  tank('expansion-vessel', 'Expansion vessel', 'pressure red round heating sealed system boiler plant room', [0.32, 0.36, 0.62], { stands: 'wall', h: 1.1, tints: [{ name: 'Vessel', tone: RED }] }, [
    lathe([[0, 0.14], [0.07, 0.146], [0.13, 0.175], [0.158, 0.23], [0.158, 0.49], [0.13, 0.545], [0.07, 0.574], [0, 0.58]], 't1', { at: [0, 0, 0.02] }),
    lathe([[0.16, 0.352], [0.16, 0.368]], '#8e2c26', { at: [0, 0, 0.02] }),
    rod(0.018, 0.04, [0, 0.6, 0.02], BLACK),
    box([0.05, 0.36, 0.05], [0, 0.36, -0.155], LIGHT_GREY, { r: 0.006 }),
    rod(0.022, 0.03, [0, 0.13, 0.02], BRASS),
    pipe([0, 0.13, 0.02], [0, 0.03, 0.02], CHROME, 0.01),
    box([0.034, 0.05, 0.034], [0, 0.025, 0.02], BRASS, { r: 0.008 }),
    pipe([0, 0.03, 0.02], [0, 0.03, -0.18], COPPER),
    rod(0.03, 0.018, [0, 0.07, 0.044], BLACK, { turn: FACING }),
    rod(0.025, 0.004, [0, 0.07, 0.054], WHITE_GOODS, { turn: FACING }),
  ]),
  tank('stop-tap', 'Stop tap', 'stopcock cold water main turn off valve isolating under sink incoming', [0.066, 0.118, 0.42], {}, [
    pipe([0, 0, -0.01], [0, 0.14, -0.01], BLUE, 0.013),
    ...stop([0, 0.17, -0.01], BRASS),
    pipe([0, 0.2, -0.01], [0, 0.42, -0.01], COPPER),
    clip(0, 0.34, -0.01, -0.059, 0.032, WHITE_GOODS),
  ]),
  tank('water-meter', 'Water meter, with a stop tap', 'stopcock cold main turn off valve isolating incoming supply', [0.104, 0.144, 0.7], {}, [
    pipe([0, 0, -0.01], [0, 0.14, -0.01], BLUE, 0.013),
    ...stop([0, 0.17, -0.01], BRASS),
    pipe([0, 0.2, -0.01], [0, 0.26, -0.01], COPPER),
    box([0.044, 0.19, 0.044], [0, 0.345, -0.01], BRASS, { r: 0.014 }),
    rod(0.05, 0.05, [0, 0.345, 0.03], BRASS, { turn: FACING }),
    rod(0.052, 0.018, [0, 0.345, 0.058], BLUE, { turn: FACING }),
    rod(0.042, 0.006, [0, 0.345, 0.066], WHITE_GOODS, { turn: FACING }),
    box([0.044, 0.012, 0.004], [0, 0.354, 0.07], BLACK),
    rod(0.007, 0.003, [0.012, 0.331, 0.0695], RED, { turn: FACING }),
    pipe([0, 0.43, -0.01], [0, 0.7, -0.01], COPPER),
    clip(0, 0.6, -0.01, -0.073, 0.032, WHITE_GOODS),
  ]),
  tank('outside-tap', 'Outside tap', 'bib garden hose water brass wall union', [0.06, 0.118, 0.129], { stands: 'wall', h: 0.6 }, [
    rod(0.028, 0.012, [0, 0.07, -0.053], BRASS, { turn: FACING }),
    rod(0.012, 0.09, [0, 0.07, -0.004], BRASS, { turn: FACING }),
    ball([0.034, 0.034, 0.034], [0, 0.07, 0.041], BRASS),
    rod(0.013, 0.06, [0, 0.04, 0.041], BRASS),
    rod(0.016, 0.02, [0, 0.01, 0.041], BRASS, { top: 0.018 }),
    rod(0.008, 0.045, [0, 0.095, 0.026], BRASS),
    box([0.06, 0.012, 0.014], [0, 0.123, 0.026], BRASS, { r: 0.005 }),
  ]),
  tank('water-softener', 'Water softener', 'limescale hard salt block kitchen utility under sink', [0.28, 0.483, 0.58], { tints: [{ name: 'Case', tone: WHITE_GOODS }] }, [
    box([0.28, 0.44, 0.44], [0, 0.22, 0.018], 't1', { r: 0.02 }),
    box([0.28, 0.14, 0.44], [0, 0.51, 0.018], GREY, { r: 0.03 }),
    box([0.1, 0.02, 0.01], [0, 0.462, 0.236], CHARCOAL, { r: 0.004 }),
    rod(0.022, 0.05, [-0.07, 0.36, -0.217], BLACK, { turn: FACING, ...row(2, 0.14) }),
    pipe([-0.07, 0.37, -0.232], [-0.07, 0, -0.232], CHROME, 0.01),
    pipe([0.07, 0.37, -0.232], [0.07, 0, -0.232], CHROME, 0.01),
  ]),
  tank('soil-pipe', 'Soil pipe, 110 mm', 'svp stack vent waste pipe drain plastic grey upright', [0.18, 0.271, 2.4], { tints: [{ name: 'Pipe', tone: GREY }] }, [
    lathe([[0.055, 0], [0.055, 0.42], [0.064, 0.42], [0.064, 0.48], [0.055, 0.49], [0.055, 1.54], [0.064, 1.54], [0.064, 1.62], [0.055, 1.63], [0.055, 2.4], [0.05, 2.4], [0.05, 2.34]], 't1', { at: [-0.015, 0, -0.051] }),
    // dark inside, for whoever looks down into it
    rod(0.051, 0.02, [-0.015, 2.35, -0.051], GAP),
    rod(0.055, 0.14, [-0.015, 0.2, 0.039], 't1', { turn: FACING }),
    rod(0.064, 0.048, [-0.015, 0.2, 0.108], 't1', { turn: FACING }),
    rod(0.05, 0.02, [-0.015, 0.2, 0.125], GAP, { turn: FACING }),
    pipe([0.015, 0.75, -0.051], [0.085, 0.75, -0.051], 't1', 0.021),
    rod(0.028, 0.03, [0.075, 0.75, -0.051], 't1', { turn: ACROSS }),
    rod(0.05, 0.014, [-0.015, 1.3, 0.009], 't1', { turn: FACING }),
    box([0.15, 0.03, 0.05], [-0.015, 0.9, -0.111], 't1', { r: 0.006, ...row(2, 0, 1) }),
  ]),
  tank('manifold', 'Underfloor heating manifold', 'ufh cupboard cabinet valves actuators flow meters pump mixing loops', [0.7, 0.13, 0.65], { stands: 'wall', h: 0.3 }, [
    box([0.69, 0.64, 0.006], [0, 0.325, -0.062], WHITE_GOODS),
    box([0.7, 0.02, 0.12], [0, 0.01, -0.005], WHITE_GOODS, row(2, 0, 0.63)),
    box([0.02, 0.61, 0.12], [-0.34, 0.325, -0.005], WHITE_GOODS, row(2, 0.68)),
    // the flow at the top with its meters, and the return under it with its heads
    pipe([-0.2, 0.46, 0.005], [0.27, 0.46, 0.005], STAINLESS, 0.016),
    pipe([-0.2, 0.27, 0.025], [0.27, 0.27, 0.025], STAINLESS, 0.016),
    box([0.018, 0.07, 0.018], [-0.09, 0.505, 0.005], GLASS, { r: 0.006, ...row(4, 0.09) }),
    box([0.022, 0.022, 0.022], [-0.09, 0.548, 0.005], RED, { r: 0.006, ...row(4, 0.09) }),
    box([0.034, 0.05, 0.034], [-0.09, 0.31, 0.025], WHITE_GOODS, { r: 0.009, ...row(4, 0.09) }),
    box([0.014, 0.43, 0.014], [-0.09, 0.23, 0.005], '#dfe3e4', { r: 0.006, ...row(4, 0.09) }),
    box([0.014, 0.24, 0.014], [-0.074, 0.14, 0.025], '#dfe3e4', { r: 0.006, ...row(4, 0.09) }),
    box([0.05, 0.02, 0.014], [0.28, 0.46, 0.03], RED, { r: 0.005 }),
    box([0.05, 0.02, 0.014], [0.28, 0.27, 0.05], BLUE, { r: 0.005 }),
    // the pump, between the two on the left
    rod(0.052, 0.07, [-0.24, 0.365, 0.02], RED, { turn: FACING }),
    rod(0.038, 0.02, [-0.24, 0.365, 0.055], CHARCOAL, { turn: FACING }),
    box([0.05, 0.25, 0.034], [-0.24, 0.365, 0.008], BRASS, { r: 0.014 }),
    pipe([-0.29, 0.27, 0.005], [-0.29, 0.004, 0.005], COPPER),
    pipe([-0.24, 0.25, 0.005], [-0.24, 0.004, 0.005], COPPER),
    pipe([-0.29, 0.26, 0.005], [-0.25, 0.26, 0.005], COPPER),
  ]),
]

// ── Gas and oil ──

/** A bottle of gas, so wide and so high to its shoulder, with the guard round its valve. */
const bottle = (r: number, h: number, tone: string, more = {}) => [
  lathe([[r * 0.86, 0], [r * 0.9, 0.05], [r, 0.07], [r, h - r * 0.55], [r * 0.82, h - r * 0.2], [r * 0.4, h], [0, h + 0.005]], tone, more),
  lathe([[r * 0.56, h - 0.05], [r * 0.56, h + 0.1], [r * 0.5, h + 0.1], [r * 0.5, h - 0.05]], tone, more),
]
const GAS = 'lpg propane cylinder bottled tank heating caravan'

const fuel: LibThing[] = [
  tank('gas-meter', 'Gas meter', 'incoming supply emergency control valve regulator pipe', [0.36, 0.199, 0.58], { stands: 'wall', h: 0.25 }, [
    box([0.36, 0.5, 0.018], [0, 0.29, -0.091], WHITE),
    box([0.14, 0.05, 0.032], [0.05, 0.2, -0.068], LIGHT_GREY),
    box([0.22, 0.24, 0.15], [0.05, 0.2, 0.02], '#d6d5cb', { r: 0.03 }),
    box([0.224, 0.012, 0.154], [0.05, 0.2, 0.02], '#b9b8ae', { r: 0.005 }),
    box([0.12, 0.034, 0.008], [0.05, 0.265, 0.093], BLACK, { r: 0.003 }),
    box([0.075, 0.018, 0.004], [0.035, 0.265, 0.097], WHITE_GOODS),
    box([0.09, 0.05, 0.004], [0.05, 0.15, 0.0955], WHITE_GOODS),
    rod(0.02, 0.05, [-0.01, 0.335, 0.02], STAINLESS, row(2, 0.12)),
    // in at the foot, past the lever and the regulator, and over to the meter
    pipe([-0.14, 0, 0.02], [-0.14, 0.42, 0.02], GREY, 0.014),
    box([0.04, 0.06, 0.04], [-0.14, 0.12, 0.02], BRASS, { r: 0.01 }),
    box([0.022, 0.1, 0.01], [-0.14, 0.15, 0.047], YELLOW, { r: 0.004 }),
    pipe([-0.153, 0.42, 0.02], [0.003, 0.42, 0.02], GREY, 0.014),
    rod(0.045, 0.04, [-0.07, 0.43, 0.02], LIGHT_GREY, { top: 0.036 }),
    pipe([-0.01, 0.42, 0.02], [-0.01, 0.35, 0.02], GREY, 0.014),
    pipe([0.11, 0.35, 0.02], [0.11, 0.58, 0.02], COPPER, 0.014),
  ]),
  tank('gas-meter-box', 'Gas meter box', 'cupboard outside wall white incoming supply cabinet', [0.41, 0.24, 0.51], { stands: 'wall', h: 0.45 }, [
    box([0.41, 0.51, 0.21], [0, 0.255, -0.015], WHITE_GOODS, { r: 0.012 }),
    box([0.37, 0.46, 0.02], [0, 0.25, 0.097], WHITE_GOODS, { r: 0.008 }),
    box([0.31, 0.4, 0.006], [0, 0.25, 0.108], WHITE_GOODS, { r: 0.003 }),
    box([0.012, 0.06, 0.02], [-0.188, 0.38, 0.096], LIGHT_GREY, { r: 0.004, ...row(2, 0, -0.26) }),
    rod(0.014, 0.012, [0.132, 0.25, 0.114], CHARCOAL, { turn: FACING }),
    box([0.075, 0.075, 0.003], [0, 0.385, 0.1125], YELLOW),
    cut([[-0.012, -0.025], [0.012, -0.025], [0.02, -0.008], [0.012, 0.01], [0.002, 0.026], [-0.006, 0.006], [-0.014, 0.01], [-0.02, -0.01]], 0.003, [0, 0.385, 0.115], BLACK),
  ]),
  tank('oil-tank', 'Oil tank', 'heating fuel bunded kerosene diesel plastic green outside garden', [1.9, 1, 1.43], { solid: true, tints: [{ name: 'Tank', tone: DEEP_GREEN }] }, [
    box([1.9, 0.06, 1], [0, 0.03, 0], CONCRETE),
    box([1.8, 1.24, 0.86], [0, 0.68, 0], 't1', { r: 0.13 }),
    box([0.12, 1.28, 0.92], [-0.6, 0.69, 0], 't1', { r: 0.09, ...row(4, 0.4) }),
    box([0.42, 0.07, 0.42], [-0.4, 1.34, 0], 't1', { r: 0.02 }),
    rod(0.17, 0.06, [-0.4, 1.4, 0], BLACK, { top: 0.15 }),
    rod(0.04, 0.12, [0.4, 1.345, 0], GREY),
    rod(0.05, 0.02, [0.4, 1.41, 0], BLACK),
    box([0.05, 0.05, 0.08], [0.7, 0.17, 0.45], BRASS, { r: 0.012 }),
    rod(0.03, 0.09, [0.7, 0.115, 0.468], GREY),
    box([0.014, 0.04, 0.012], [0.7, 0.21, 0.468], RED, { r: 0.004 }),
  ]),
  tank('gas-cylinders', 'Gas cylinders, pair, 47 kg', `${GAS} outside red`, [0.818, 0.394, 1.5], { tints: [{ name: 'Cylinders', tone: RED }] }, [
    ...bottle(0.187, 1.18, 't1', { at: [-0.222, 0, 0.01], ...row(2, 0.444) }),
    rod(0.014, 0.08, [-0.222, 1.21, 0.01], BRASS, row(2, 0.444)),
    rod(0.03, 0.014, [-0.222, 1.254, 0.01], GREY, row(2, 0.444)),
    // the regulator on the wall, and a hose to it from each
    box([0.06, 0.06, 0.05], [0, 1.41, -0.158], BRASS, { r: 0.012 }),
    rod(0.05, 0.05, [0, 1.41, -0.113], LIGHT_GREY, { turn: FACING }),
    pipe([-0.222, 1.23, 0.01], [-0.222, 1.23, -0.153], '#d08a3a', 0.007),
    pipe([0.222, 1.23, 0.01], [0.222, 1.23, -0.153], '#d08a3a', 0.007),
    pipe([-0.222, 1.23, -0.153], [-0.222, 1.41, -0.153], '#d08a3a', 0.007),
    pipe([0.222, 1.23, -0.153], [0.222, 1.41, -0.153], '#d08a3a', 0.007),
    pipe([-0.229, 1.41, -0.153], [0.229, 1.41, -0.153], '#d08a3a', 0.007),
    pipe([0, 1.43, -0.158], [0, 1.5, -0.158], COPPER),
    // the bar on the wall that they are held against
    box([0.8, 0.03, 0.022], [0, 0.85, -0.1865], IRON),
  ]),
  tank('gas-bottle', 'Gas bottle, butane', 'lpg cylinder blue bottled 15 kg heater caravan cooker', [0.318, 0.318, 0.6], { tints: [{ name: 'Bottle', tone: BLUE }] }, [
    ...bottle(0.159, 0.5, 't1'),
    rod(0.014, 0.05, [0, 0.52, 0], BRASS),
    rod(0.034, 0.022, [0, 0.555, 0], LIGHT_GREY),
    pipe([0, 0.555, 0.02], [0, 0.555, 0.11], '#d08a3a', 0.007),
  ]),
]

export const SERVICES: LibThing[] = [...radiators, ...water, ...fuel]
