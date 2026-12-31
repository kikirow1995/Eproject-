// Heaters, fans, and what is stood in a room for its air.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { bend, disc, GAP, grille, knob, lean, LIT, lit, oblong, plug, put, round, tip } from './cooking'
import { drawn, side, tube } from './outlines'
import { wire } from './struts'
import { BLACK, BRASS, CERAMIC, CHARCOAL, CHROME, GREY, LIGHT_GREY, RUBBER, STEEL, WHITE, WHITE_GOODS } from './tones'
import { ball, box, cut, family, four, lathe, rod, row } from './write'

const app = family('asset', 'Heating and cooling', 'APP')

const BODY = (tone: string) => [{ name: 'Body', tone }]
/** What is red hot. */
const HOT = '#e07a35'
/** What tells a fire from a shelf on the plan: a flame, so high, with its middle so far across and down the page. */
const flame = (h: number, x: number, y: number): P2[][] =>
  drawn(...FLAME.map((l) => l.map(([a, b]): P2 => [x + a * h, y + b * h])))
const FLAME: P2[][] = [
  [[0.05, -0.5], [0.09, -0.3], [0.25, -0.1], [0.33, 0.13], [0.28, 0.34], [0.14, 0.47], [-0.02, 0.5], [-0.18, 0.45], [-0.3, 0.3], [-0.32, 0.1], [-0.23, -0.09], [-0.16, 0.03], [-0.07, -0.17]],
  [[0.01, 0.06], [0.11, 0.22], [0.12, 0.36], [0.03, 0.44], [-0.08, 0.4], [-0.11, 0.27], [-0.05, 0.17]],
]

/** So many blades round a middle, [across, up], each broad at its end and reaching so far. */
const blades = (n: number, r: number, [x, y, z]: V3, tone: string): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const [c, s] = [Math.cos((i * 2 * Math.PI) / n), Math.sin((i * 2 * Math.PI) / n)]
    return cut(BLADE.map(([a, b]): P2 => [(a * c - b * s) * r, (a * s + b * c) * r]), 0.006, [x, y, z], tone)
  })
const BLADE: P2[] = [[0, 0.06], [0.22, 0.34], [0.36, 0.7], [0.3, 0.88], [0.08, 0.96], [-0.16, 0.86], [-0.24, 0.6]]
/** A fan that looks out of the front, so big from its middle: a cage of wire over its blades, and what drives it behind, so deep. */
const fan = (r: number, at: V3, deep = 0.15): Shape[] => {
  const [k, wire, far] = [r * 0.985, 0.003, deep / 0.15]
  const [back, front] = [-0.031 * far, 0.052 * far]
  // a wire that goes across the front, and down over the edge at each end to the back
  const over: P2[] = [[-k, back], [-k, front], [k, front], [k, back], [k - wire, back], [k - wire, front - wire], [wire - k, front - wire], [wire - k, back]]
  return put(at, [
    lathe([[0, -deep], [r * 0.18, 0.004 - deep], [r * 0.27, 0.03 * far - deep], [r * 0.3, -0.05 * far], [0, -0.05 * far]], 't1', { turn: [90, 0, 0] }),
    ...blades(3, r * 0.92, [0, 0, 0.012 * far], '#9db0b8'),
    round(r * 0.17, 0.09 * far, [0, 0, -0.011 * far], '#8499a2'),
    ...[[r, back], [r, front - 0.004], [r * 0.58, front - 0.001]].map(([q, z]) => lathe([[q - 0.005, -0.001], [q, 0], [q - 0.005, 0.001], [q - 0.005, -0.001]], 't1', { at: [0, 0, mm(z)], turn: [90, 0, 0] })),
    ...[0, 60, 120].map((q) => cut(over, wire, [0, 0, 0], 't1', { turn: [90, 0, q] })),
    ...[[30, front - 0.001], [90, front - 0.001], [150, front - 0.001], [45, back + 0.003], [135, back + 0.003]].map(([q, z]) => box([k * 2, wire, wire], [0, 0, z], 't1', { turn: [0, 0, q] })),
    round(r * 0.19, 0.008, [0, 0, front + 0.003], 't1'),
  ])
}
/** One of metal that lies back and blows up at a slope of so many degrees. Nothing that has been turned round its middle can be laid back after it, and so its wires go from place to place. */
const leaning = (r: number, q: number, at: V3, tone: string): Shape[] => {
  const to = lean(-q, [0, 0])
  const across = (n: number, z: number, y: number): Shape[] =>
    Array.from({ length: n }, (_, i) => {
      const [s, c] = [Math.sin(((i + 0.5) * 2 * Math.PI) / n), Math.cos(((i + 0.5) * 2 * Math.PI) / n)]
      return wire(0.005, to([0.03 * s, 0.03 * c, z]), to([(r - 0.003) * s, (r - 0.003) * c, y]), tone)
    })
  const round = (pts: P2[], of: string) => lathe(pts, of, { turn: [90 - q, 0, 0] })
  return put(at, [
    round([[r - 0.006, -0.07], [r, -0.07], [r, 0.05], [r - 0.006, 0.05], [r - 0.006, -0.07]], tone),
    round([[r * 0.6 - 0.005, 0.063], [r * 0.6, 0.06], [r * 0.6, 0.066], [r * 0.6 - 0.005, 0.063]], tone),
    ...across(10, 0.076, 0.048),
    ...across(4, -0.08, -0.068),
    ...tip(-q, [0, 0], blades(3, r * 0.9, [0, 0, 0.005], '#8d9aa1')),
    // its hub, a plate over the middle of the cage, and what drives it
    round([[r * 0.18, -0.078], [r * 0.18, 0.03], [0, 0.034]], '#6d757a'),
    round([[0, 0.07], [0.052, 0.07], [0.046, 0.082], [0, 0.084]], '#6d757a'),
    round([[0, -0.17], [0.05, -0.164], [0.064, -0.144], [0.064, -0.074], [0, -0.074]], CHARCOAL),
  ])
}
/** On the plan: what it stands on or hangs from, what drives it, and the cage over that, so far out from the middle. */
const seen = (foot: P2[], r: number, out: number): { above: P2[][] } => ({ above: [foot, oblong(r * 0.6, 0.12, 0, out - 0.1), oblong(r * 2, 0.085, 0, out)] })
/** Flames: so wide and so high, with their foot in the middle of `at`. */
const flames = (w: number, h: number, at: V3): Shape[] => [
  cut([[-0.5, 0], [-0.46, 0.35], [-0.38, 0.22], [-0.3, 0.7], [-0.22, 0.4], [-0.1, 1], [0.02, 0.5], [0.12, 0.86], [0.22, 0.36], [0.32, 0.72], [0.4, 0.26], [0.46, 0.44], [0.5, 0]].map(([x, y]): P2 => [x * w, y * h]), 0.003, at, '#d9702b', { glow: 0.55 }),
  cut([[-0.42, 0], [-0.3, 0.36], [-0.22, 0.16], [-0.1, 0.6], [0.02, 0.24], [0.13, 0.5], [0.22, 0.16], [0.32, 0.38], [0.42, 0]].map(([x, y]): P2 => [x * w, y * h]), 0.003, [at[0], at[1], at[2] + 0.003], '#f0b34a', { glow: 0.7 }),
]
/** Coals, or logs, that glow: a row of them on the hearth. */
const coals = (n: number, step: number, at: V3): Shape[] => [
  ball([0.075, 0.05, 0.06], [at[0] - ((n - 1) * step) / 2, at[1], at[2]], '#2b2523', row(n, step)),
  ball([0.06, 0.04, 0.05], [at[0] - ((n - 2) * step) / 2, at[1] + 0.022, at[2] - 0.008], '#c4562a', { glow: 0.45, ...row(n - 1, step) }),
]

/** One fin of a radiator with oil in it: broad, and narrower at its top and its foot. How high its middle is, how high it is itself, and how deep. */
const FINS: V3[] = [[0.345, 0.46, 0.15], [0.345, 0.54, 0.11]]

export const CLIMATE: LibThing[] = [
  app('fan-desk', 'Fan, desk', 'cooling electric air table office oscillating summer', [0.34, 0.25, 0.49], { stands: 'top', ...seen(disc(0.112, 0, -0.014), 0.17, 0.084), tints: BODY(WHITE_GOODS), ...plug('II', 3, 35, 'portable') }, put([0, 0, 0.036], [
    lathe([[0, 0], [0.11, 0], [0.112, 0.01], [0.09, 0.026], [0.03, 0.036], [0.016, 0.052]], 't1', { at: [0, 0, -0.049] }),
    rod(0.018, 0.23, [0, 0.15, -0.05], 't1', { top: 0.015 }),
    box([0.05, 0.07, 0.05], [0, 0.27, -0.06], 't1', { r: 0.02 }),
    ...[-0.03, 0, 0.03].map((x) => box([0.02, 0.008, 0.012], [x, 0.03, 0.03], x ? LIGHT_GREY : GREY, { r: 0.003 })),
    ...fan(0.17, [0, 0.32, 0.03]),
  ])),
  app('fan-stand', 'Fan, on a stand', 'pedestal standing cooling electric air bedroom floor oscillating summer', [0.44, 0.4, 1.25], { ...seen(disc(0.2), 0.22, 0.09), tints: BODY(WHITE_GOODS), ...plug('II', 3, 50, 'portable') }, put([0, 0, 0.05], [
    lathe([[0, 0], [0.2, 0], [0.2, 0.012], [0.17, 0.024], [0.04, 0.034], [0.014, 0.06]], 't1', { at: [0, 0, -0.05] }),
    rod(0.016, 0.6, [0, 0.34, -0.05], 't1'),
    rod(0.022, 0.05, [0, 0.64, -0.05], CHARCOAL),
    rod(0.011, 0.36, [0, 0.82, -0.05], CHROME),
    box([0.06, 0.12, 0.06], [0, 0.96, -0.055], 't1', { r: 0.02 }),
    ...fan(0.22, [0, 1.03, 0.03]),
  ])),
  app('fan-wall', 'Fan, on a wall', 'cooling electric air shop gym workshop oscillating pull cord summer', [0.44, 0.304, 0.684], { stands: 'wall', h: 1.55, ...seen(oblong(0.11, 0.09, 0, -0.1), 0.22, 0.109), tints: BODY(WHITE_GOODS), ...plug('II', 3, 55, 'fixed') }, put([0, 0.134, 0.063], [
    box([0.11, 0.2, 0.03], [0, 0.1, -0.2], 't1', { r: 0.012 }),
    ...tube(0.02, [[0, 0.12, -0.19], [0, 0.13, -0.1], [0, 0.24, -0.06]], 't1'),
    box([0.06, 0.1, 0.06], [0, 0.26, -0.06], 't1', { r: 0.02 }),
    box([0.003, 0.16, 0.003], [0.03, -0.04, -0.183], GREY),
    ball([0.014, 0.018, 0.014], [0.03, -0.125, -0.183], GREY),
    ...fan(0.22, [0, 0.33, 0.03]),
  ])),
  app('fan-tower', 'Fan, tower', 'column cooling electric air slim summer', [0.294, 0.294, 0.921], { tints: BODY(WHITE_GOODS), ...plug('II', 3, 45, 'portable') }, [
    lathe([[0, 0], [0.145, 0], [0.147, 0.014], [0.12, 0.026], [0.05, 0.03]], 't1'),
    lathe([[0.05, 0.028], [0.075, 0.05], [0.082, 0.1], [0.08, 0.86], [0.07, 0.9], [0.03, 0.918], [0, 0.92]], 't1'),
    box([0.1, 0.7, 0.03], [0, 0.46, 0.068], GAP, { r: 0.004 }),
    box([0.004, 0.68, 0.008], [-0.036, 0.46, 0.085], LIGHT_GREY, row(7, 0.012)),
    box([0.08, 0.006, 0.01], [0, 0.29, 0.086], LIGHT_GREY, row(3, 0, 0.17)),
    lit(0.036, 0.02, [0, 0.858, 0.08]),
    box([0.05, 0.004, 0.012], [0, 0.919, 0.02], CHARCOAL),
  ]),
  app('fan-floor', 'Fan, floor, metal', 'high velocity drum powerful chrome gym garage workshop salon cooling electric air summer', [0.576, 0.34, 0.533], { tints: [{ name: 'Metal', tone: CHROME }], ...plug('I', 3, 120, 'portable') }, [
    ...leaning(0.24, 20, [0, 0.29, 0.02], 't1'),
    // it swings on a knob at each side, in a stand of tube
    rod(0.011, 0.34, [-0.264, 0.011, 0], CHARCOAL, { turn: [90, 0, 0], ...row(2, 0.528) }),
    rod(0.011, 0.53, [0, 0.013, -0.12], CHARCOAL, { turn: [0, 0, 90], ...row(2, 0, 0, 0.24) }),
    rod(0.011, 0.29, [-0.264, 0.15, 0.02], CHARCOAL, row(2, 0.528)),
    ...[-1, 1].map((k) => lathe([[0.012, -0.03], [0.012, 0.004], [0.024, 0.004], [0.021, 0.024], [0, 0.024]], BLACK, { at: [k * 0.264, 0.29, 0.02], turn: [0, 0, k * -90] })),
  ]),
  app('fan-clip', 'Fan, clip-on', 'small desk shelf bunk caravan bedside cooling electric air summer', [0.17, 0.146, 0.297], { stands: 'top', above: [oblong(0.056, 0.146), oblong(0.052, 0.052, 0, -0.047), oblong(0.17, 0.06, 0, 0.032)], tints: BODY(WHITE_GOODS), ...plug('II', 3, 15, 'portable') }, put([0, 0, 0.008], [
    // two jaws like those of a clothes peg, with rubber where they meet
    side([[-0.075, 0], [0.059, 0], [0.065, 0.006], [0.065, 0.012], [-0.02, 0.016], [-0.075, 0.012]], 0.056, [0, 0, 0], 't1'),
    side([[0.065, 0.018], [0.065, 0.026], [0.058, 0.032], [0.01, 0.05], [-0.02, 0.052], [-0.075, 0.084], [-0.08, 0.076], [-0.028, 0.034], [0.05, 0.018]], 0.056, [0, 0, 0], 't1'),
    box([0.05, 0.007, 0.02], [0, 0.015, 0.053], RUBBER),
    rod(0.013, 0.064, [0, 0.026, -0.022], CHARCOAL, { turn: [0, 0, 90] }),
    rod(0.011, 0.09, [0, 0.09, 0.0], 't1', { top: 0.009 }),
    ball([0.034, 0.034, 0.034], [0, 0.135, 0], CHARCOAL),
    box([0.02, 0.012, 0.006], [0, 0.044, 0.034], GREY),
    ...fan(0.085, [0, 0.212, 0.014], 0.095),
  ])),
  app('fan-box', 'Fan, box', 'floor square cooling electric air window workshop', [0.5, 0.15, 0.521], { tints: BODY(LIGHT_GREY), ...plug('II', 3, 55, 'portable') }, [
    box([0.05, 0.02, 0.15], [-0.18, 0.01, 0], CHARCOAL, { r: 0.006, ...row(2, 0.36) }),
    box([0.5, 0.04, 0.12], [0, 0.036, 0], 't1', { r: 0.014, ...row(2, 0, 0.45) }),
    box([0.04, 0.49, 0.12], [-0.23, 0.261, 0], 't1', { r: 0.014, ...row(2, 0.46) }),
    // corners, filled in round the wind
    ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => cut(x * y > 0 ? [[0, 0], [x * -0.09, 0], [0, y * -0.09]] : [[0, 0], [0, y * -0.09], [x * -0.09, 0]], 0.09, [x * 0.215, 0.261 + y * 0.21, 0], 't1')),
    ...blades(5, 0.2, [0, 0.261, 0], '#8fa6b0'),
    round(0.045, 0.08, [0, 0.261, -0.005], CHARCOAL),
    // bars at the front and at the back of it, and the wind goes through between them
    box([0.42, 0.003, 0.004], [0, 0.081, 0.045], 't1', row(9, 0, 0.045)),
    box([0.003, 0.42, 0.004], [-0.12, 0.261, 0.047], 't1', row(3, 0.12)),
    box([0.42, 0.004, 0.004], [0, 0.126, -0.045], 't1', row(4, 0, 0.09)),
    box([0.004, 0.42, 0.004], [-0.07, 0.261, -0.047], 't1', row(2, 0.14)),
    knob(0.016, [0.18, 0.486, 0.05], CHARCOAL, 0.024),
    box([0.14, 0.018, 0.03], [0, 0.512, 0], CHARCOAL, { r: 0.006 }),
  ]),
  app('fan-heater', 'Fan heater', 'electric blow hot air small desk under', [0.21, 0.141, 0.27], { tints: BODY(WHITE_GOODS), ...plug('II', 13, 2000, 'portable') }, put([0, 0, -0.004], [
    box([0.18, 0.014, 0.12], [0, 0.007, 0], CHARCOAL, { r: 0.005 }),
    box([0.21, 0.235, 0.12], [0, 0.128, 0], 't1', { r: 0.03 }),
    ...grille(0.14, 0.13, [0, 0.12, -0.06], '#d3d7d9'),
    box([0.165, 0.13, 0.014], [0, 0.1, 0.056], GAP, { r: 0.002 }),
    box([0.155, 0.006, 0.006], [0, 0.047, 0.064], LIGHT_GREY, row(8, 0, 0.015)),
    ...[-0.045, 0.045].map((x) => knob(0.017, [x, 0.195, 0.06], CHARCOAL)),
    box([0.01, 0.01, 0.004], [0, 0.195, 0.061], HOT, { glow: 0.4 }),
    cut([[-0.045, 0.235], [-0.045, 0.262], [-0.035, 0.27], [0.035, 0.27], [0.045, 0.262], [0.045, 0.235], [0.033, 0.235], [0.033, 0.258], [-0.033, 0.258], [-0.033, 0.235]], 0.04, [0, 0, -0.01], CHARCOAL),
  ])),
  app('heater-convector', 'Convector heater', 'electric radiator room warm floor thermostat', [0.6, 0.22, 0.427], { tints: BODY(WHITE_GOODS), ...plug('I', 13, 2000, 'portable') }, [
    box([0.034, 0.03, 0.22], [-0.21, 0.015, 0], CHARCOAL, { r: 0.01, ...row(2, 0.42) }),
    box([0.03, 0.05, 0.06], [-0.21, 0.045, 0], CHARCOAL, row(2, 0.42)),
    box([0.6, 0.354, 0.09], [0, 0.243, 0], 't1', { r: 0.014 }),
    // where the air goes in, and out at the top
    box([0.44, 0.05, 0.004], [-0.04, 0.36, 0.046], GAP),
    box([0.444, 0.006, 0.006], [-0.04, 0.342, 0.048], 't1', row(3, 0, 0.018)),
    box([0.52, 0.006, 0.05], [0, 0.42, 0], GAP),
    box([0.006, 0.006, 0.056], [-0.24, 0.424, 0], 't1', row(13, 0.04)),
    box([0.44, 0.004, 0.004], [-0.04, 0.1, 0.0455], GREY, row(3, 0, 0.014)),
    ...grille(0.5, 0.13, [0, 0.33, -0.045]),
    knob(0.022, [0.245, 0.355, 0.045], CHARCOAL),
    box([0.022, 0.014, 0.008], [0.245, 0.3, 0.047], CHARCOAL, { r: 0.003, ...row(2, 0, -0.026) }),
  ]),
  app('heater-oil', 'Oil-filled radiator', 'electric heater portable fins wheels room warm', [0.444, 0.26, 0.645], { tints: BODY(WHITE_GOODS), ...plug('I', 13, 2000, 'movable') }, put([-0.006, 0, 0], [
    ball([0.05, 0.05, 0.05], [-0.16, 0.025, 0.105], BLACK, four(0.3, -0.21)),
    box([0.03, 0.03, 0.22], [-0.16, 0.063, 0], STEEL, row(2, 0.3)),
    ...FINS.map(([y, h, d]) => box([0.016, h, d], [-0.2, y, 0], 't1', { r: 0.007, ...row(9, 0.041) })),
    rod(0.022, 0.36, [-0.036, 0.13, 0], 't1', { turn: [0, 0, 90], ...row(2, 0, 0.43) }),
    // what it is worked from, at one end
    box([0.07, 0.5, 0.17], [0.175, 0.345, 0], CHARCOAL, { r: 0.022 }),
    ...[0.51, 0.44].map((y) => lathe([[0.024, 0], [0.022, 0.018], [0, 0.018]], LIGHT_GREY, { at: [0.21, y, 0], turn: [0, 0, -90] })),
    box([0.004, 0.012, 0.012], [0.211, 0.385, 0], HOT, { glow: 0.4 }),
    cut([[0.13, 0.58], [0.13, 0.63], [0.142, 0.645], [0.198, 0.645], [0.21, 0.63], [0.21, 0.58], [0.19, 0.58], [0.19, 0.625], [0.15, 0.625], [0.15, 0.58]], 0.09, [0, 0, 0], CHARCOAL),
  ])),
  app('heater-halogen', 'Halogen heater', 'electric quartz radiant bar room warm small', [0.3, 0.24, 0.555], { tints: BODY(WHITE_GOODS), ...plug('I', 13, 1200, 'portable') }, put([0, 0, 0.01], [
    box([0.3, 0.05, 0.24], [0, 0.025, -0.01], 't1', { r: 0.018 }),
    box([0.28, 0.51, 0.1], [0, 0.3, -0.03], 't1', { r: 0.028 }),
    box([0.226, 0.412, 0.004], [0, 0.31, 0.021], '#c8ccd0'),
    rod(0.008, 0.21, [0, 0.19, 0.032], '#f0a24a', { turn: [0, 0, 90], glow: 0.7, ...row(3, 0, 0.12) }),
    box([0.012, 0.024, 0.02], [-0.105, 0.19, 0.03], LIGHT_GREY, { again: [{ n: 2, by: [0.21, 0, 0] }, { n: 3, by: [0, 0.12, 0] }] }),
    // the guard over it
    box([0.004, 0.42, 0.004], [-0.1, 0.31, 0.052], CHROME, row(9, 0.025)),
    box([0.23, 0.005, 0.034], [0, 0.102, 0.038], CHROME, row(2, 0, 0.416)),
    ...[-0.05, 0, 0.05].map((x) => box([0.034, 0.012, 0.02], [x, 0.053, 0.07], CHARCOAL, { r: 0.004 })),
  ])),
  app('heater-ceramic', 'Ceramic heater, tower', 'electric fan hot air room warm oscillating bathroom', [0.2, 0.2, 0.61], { tints: BODY(CHARCOAL), ...plug('II', 13, 2000, 'portable') }, [
    lathe([[0, 0], [0.1, 0], [0.1, 0.014], [0.08, 0.026], [0, 0.028]], BLACK),
    box([0.15, 0.592, 0.14], [0, 0.314, -0.005], 't1', { r: 0.036 }),
    box([0.094, 0.4, 0.012], [0, 0.31, 0.062], '#4a2a1c', { r: 0.004 }),
    box([0.088, 0.36, 0.004], [0, 0.31, 0.0685], '#c4562a', { glow: 0.3 }),
    box([0.094, 0.005, 0.01], [0, 0.13, 0.07], 't1', row(13, 0, 0.03)),
    lit(0.05, 0.02, [0, 0.555, 0.0665]),
  ]),
  app('heater-panel', 'Panel heater, plug-in', 'electric radiator slim wall hung timer thermostat bedroom', [0.7, 0.089, 0.42], { stands: 'wall', h: 0.2, tints: BODY(WHITE_GOODS), ...plug('I', 13, 1500, 'fixed') }, [
    box([0.06, 0.3, 0.03], [-0.22, 0.2, -0.03], GREY, row(2, 0.44)),
    box([0.7, 0.42, 0.055], [0, 0.21, 0.01], 't1', { r: 0.012 }),
    box([0.52, 0.04, 0.004], [-0.06, 0.36, 0.0385], GAP),
    box([0.512, 0.005, 0.006], [-0.06, 0.349, 0.0405], 't1', row(3, 0, 0.012)),
    box([0.1, 0.05, 0.006], [0.27, 0.355, 0.038], CHARCOAL, { r: 0.002 }),
    lit(0.05, 0.02, [0.27, 0.36, 0.042]),
  ]),
  app('fire-bars', 'Electric fire, two bars', 'heater coal effect portable old living room hearth', [0.6, 0.27, 0.58], { above: [oblong(0.6, 0.27), oblong(0.6, 0.22, 0, -0.025), ...flame(0.18, 0, -0.025)], tints: [{ name: 'Wood', tone: '#7a5233' }], ...plug('I', 13, 2000, 'movable') }, put([0, 0, -0.005], [
    box([0.6, 0.03, 0.27], [0, 0.015, 0.005], BLACK, { r: 0.006 }),
    box([0.055, 0.5, 0.2], [-0.27, 0.28, -0.03], 't1', { r: 0.006, ...row(2, 0.54) }),
    box([0.6, 0.05, 0.22], [0, 0.555, -0.02], 't1', { r: 0.008 }),
    box([0.49, 0.5, 0.02], [0, 0.28, -0.11], '#25262a'),
    // its two bars in front of what throws the heat out
    box([0.488, 0.18, 0.006], [0, 0.42, -0.07], '#d3d7da', { turn: [14, 0, 0] }),
    rod(0.009, 0.42, [0, 0.36, -0.02], HOT, { turn: [0, 0, 90], glow: 0.7, ...row(2, 0, 0.085) }),
    box([0.036, 0.03, 0.03], [-0.226, 0.36, -0.02], CERAMIC, { again: [{ n: 2, by: [0.452, 0, 0] }, { n: 2, by: [0, 0.085, 0] }] }),
    box([0.004, 0.2, 0.004], [-0.21, 0.41, 0.04], BRASS, row(7, 0.07)),
    box([0.488, 0.006, 0.006], [0, 0.312, 0.04], BRASS, row(2, 0, 0.196)),
    // coals under them
    box([0.48, 0.12, 0.02], [0, 0.085, 0.066], BLACK, { r: 0.004 }),
    box([0.48, 0.02, 0.15], [0, 0.13, -0.02], '#2b2523'),
    ...coals(5, 0.088, [0, 0.16, 0]),
  ])),
  app('fire-stove', 'Electric fire, stove', 'log burner effect flames heater traditional living room', [0.5, 0.346, 0.6], { top: true, above: [oblong(0.5, 0.3, 0, -0.023), oblong(0.42, 0.24, 0, -0.033), oblong(0.39, 0.01, 0, 0.132), oblong(0.03, 0.036, 0.172, 0.155), ...flame(0.18, 0, -0.033)], tints: BODY('#2f3236'), ...plug('I', 13, 1800, 'movable') }, put([0, 0, -0.023], [
    cut([[-0.02, 0.07], [0.02, 0.07], [0.014, 0.03], [0.024, 0], [-0.024, 0], [-0.014, 0.03]], 0.04, [-0.19, 0, 0.1], 't1', four(0.38, -0.2)),
    box([0.46, 0.025, 0.28], [0, 0.077, 0], 't1', { r: 0.008 }),
    box([0.44, 0.45, 0.25], [0, 0.31, -0.005], 't1', { r: 0.01 }),
    box([0.5, 0.028, 0.3], [0, 0.546, 0], 't1', { r: 0.01 }),
    box([0.42, 0.02, 0.24], [0, 0.565, -0.01], 't1', { r: 0.008 }),
    lathe([[0.066, 0.56], [0.066, 0.592], [0.058, 0.6], [0, 0.6]], 't1', { at: [0, 0, -0.03] }),
    // the door, and the fire behind it
    box([0.05, 0.38, 0.044], [-0.17, 0.31, 0.138], 't1', { r: 0.007, ...row(2, 0.34) }),
    box([0.3, 0.05, 0.04], [0, 0.146, 0.138], 't1', { r: 0.005, ...row(2, 0, 0.328) }),
    box([0.3, 0.29, 0.004], [0, 0.31, 0.121], '#1a1210'),
    ...flames(0.27, 0.19, [0, 0.19, 0.1255]),
    ...[[-0.062, 0.188, 12], [0.058, 0.186, -9], [0, 0.214, 4]].map(([x, y, q]) => rod(0.018, 0.15, [x, y, 0.137], '#5b3b26', { turn: [0, 0, 90 + q] })),
    box([0.01, 0.29, 0.008], [-0.05, 0.31, 0.155], 't1', row(2, 0.1)),
    lathe([[0.012, 0], [0.012, 0.02], [0.018, 0.026], [0.018, 0.034], [0, 0.036]], BRASS, { at: [0.172, 0.33, 0.16], turn: [90, 0, 0] }),
  ])),
  app('fire-wall', 'Electric fire, on a wall', 'flames heater modern glass wide media living room', [1.2, 0.154, 0.45], { stands: 'wall', h: 0.45, above: [oblong(1.2, 0.12, 0, -0.017), oblong(1.04, 0.034, 0, 0.06), ...[-0.34, 0, 0.34].flatMap((x) => flame(0.1, x, -0.017))], tints: [{ name: 'Frame', tone: BLACK }], ...plug('I', 13, 1500, 'fixed') }, put([0, 0, -0.017], [
    box([1.2, 0.45, 0.12], [0, 0.225, 0], 't1', { r: 0.01 }),
    box([1.12, 0.33, 0.006], [0, 0.235, 0.062], '#101113', { r: 0.002 }),
    ...[-0.34, 0, 0.34].flatMap((x, i) => flames(0.4, i === 1 ? 0.2 : 0.16, [x, 0.125, i === 1 ? 0.073 : 0.067])),
    box([1.04, 0.05, 0.02], [0, 0.112, 0.073], '#0f1012'),
    box([0.07, 0.036, 0.012], [-0.48, 0.135, 0.083], '#d9e3e8', { r: 0.008, ...row(9, 0.12) }),
    box([0.054, 0.024, 0.012], [-0.42, 0.13, 0.088], '#aebfc8', { r: 0.008, ...row(8, 0.12) }),
    lit(0.04, 0.014, [0.5, 0.42, 0.061]),
  ])),
  app('fire-surround', 'Electric fire in a surround', 'fireplace suite mantelpiece hearth flames living room', [1.2, 0.36, 1.065], { top: true, solid: true, above: [oblong(1.2, 0.36), oblong(1.2, 0.22, 0, -0.07), ...flame(0.18, 0, -0.07)], tints: [{ name: 'Surround', tone: WHITE }, { name: 'Hearth', tone: '#4b4f54' }], ...plug('I', 13, 2000, 'stationary') }, put([0, 0, -0.005], [
    box([1.2, 0.05, 0.36], [0, 0.025, 0.005], 't2', { r: 0.006 }),
    box([0.96, 0.9, 0.046], [0, 0.5, -0.148], 't2'),
    box([0.16, 0.9, 0.12], [-0.46, 0.5, -0.115], 't1', { r: 0.006, ...row(2, 0.92) }),
    box([0.19, 0.12, 0.15], [-0.46, 0.11, -0.1], 't1', { r: 0.008, ...row(2, 0.92) }),
    box([0.09, 0.56, 0.01], [-0.46, 0.5, -0.053], 't1', { r: 0.004, ...row(2, 0.92) }),
    box([1.08, 0.17, 0.12], [0, 0.93, -0.115], 't1', { r: 0.006 }),
    box([1.14, 0.03, 0.17], [0, 1.015, -0.09], 't1', { r: 0.008 }),
    box([1.2, 0.034, 0.22], [0, 1.048, -0.065], 't1', { r: 0.008 }),
    // the fire that stands in it
    box([0.5, 0.58, 0.05], [0, 0.34, -0.11], STEEL, { r: 0.008 }),
    box([0.4, 0.44, 0.006], [0, 0.35, -0.084], '#14100f'),
    ...flames(0.32, 0.26, [0, 0.2, -0.0795]),
    box([0.42, 0.09, 0.05], [0, 0.135, -0.06], BLACK, { r: 0.008 }),
    ...coals(5, 0.075, [0, 0.19, -0.056]),
    box([0.46, 0.03, 0.04], [0, 0.605, -0.076], STEEL, { r: 0.01 }),
  ])),
  app('air-conditioner', 'Air conditioner, portable', 'aircon conditioning cooler cooling hose window summer room unit', [0.462, 0.638, 1], { tints: BODY(WHITE_GOODS), ...plug('I', 13, 1000, 'movable') }, put([0, 0, 0.127], [
    ball([0.05, 0.05, 0.05], [-0.16, 0.025, 0.12], BLACK, four(0.32, -0.24)),
    box([0.44, 0.7, 0.35], [0, 0.395, 0], 't1', { r: 0.04 }),
    // where the cold comes out, and what it is worked from
    box([0.36, 0.13, 0.008], [0, 0.63, 0.173], GAP, { r: 0.002 }),
    box([0.35, 0.012, 0.03], [0, 0.592, 0.176], 't1', { turn: [28, 0, 0], ...row(4, 0, 0.026) }),
    box([0.2, 0.004, 0.08], [0, 0.745, 0.03], CHARCOAL, { r: 0.001 }),
    box([0.05, 0.004, 0.026], [0, 0.747, 0.03], LIT, { glow: 0.3 }),
    box([0.3, 0.005, 0.005], [0, 0.15, 0.1755], GREY, row(9, 0, 0.022)),
    box([0.03, 0.05, 0.12], [-0.216, 0.6, 0], LIGHT_GREY, { r: 0.01, ...row(2, 0.432) }),
    // the warm air goes out through the hose, to a window
    lathe([[0.09, 0], [0.09, 0.02], [0.07, 0.03]], CHARCOAL, { at: [0, 0.5, -0.17], turn: [-90, 0, 0] }),
    ...tube(0.07, bend([0, 0.5, -0.18], [0, 0.5, -0.36], [0, 0.95, -0.36], 5), LIGHT_GREY),
    lathe([[0.066, 0.94], [0.086, 0.965], [0.086, 1.0], [0, 1.0]], CHARCOAL, { at: [0, 0, -0.36] }),
  ])),
  app('air-cooler', 'Air cooler', 'evaporative fan water tank cooling summer room', [0.32, 0.319, 0.784], { tints: BODY(WHITE_GOODS), ...plug('II', 3, 65, 'movable') }, put([0, 0, -0.003], [
    ball([0.045, 0.05, 0.045], [-0.12, 0.025, 0.11], BLACK, four(0.24, -0.22)),
    box([0.32, 0.26, 0.31], [0, 0.17, 0], CHARCOAL, { r: 0.024 }),
    box([0.31, 0.5, 0.3], [0, 0.52, 0], 't1', { r: 0.03 }),
    ...grille(0.23, 0.36, [0, 0.52, -0.15], '#d3d7d9'),
    box([0.25, 0.32, 0.01], [0, 0.53, 0.148], GAP, { r: 0.003 }),
    box([0.24, 0.006, 0.014], [0, 0.4, 0.154], LIGHT_GREY, { turn: [24, 0, 0], ...row(9, 0, 0.033) }),
    box([0.008, 0.31, 0.01], [-0.06, 0.53, 0.156], LIGHT_GREY, row(3, 0.06)),
    box([0.2, 0.004, 0.09], [0, 0.7705, 0.05], CHARCOAL, { r: 0.001 }),
    ...[-0.05, 0.05].map((x) => lathe([[0.018, 0.772], [0.016, 0.784], [0, 0.784]], LIGHT_GREY, { at: [x, 0, 0.05] })),
    // how much water there is left
    box([0.034, 0.16, 0.006], [0.11, 0.17, 0.155], '#dfe8ea', { r: 0.002 }),
    box([0.026, 0.09, 0.004], [0.11, 0.14, 0.158], '#6fa3b8'),
  ])),
  app('dehumidifier', 'Dehumidifier', 'damp condensation drying air water tank room', [0.34, 0.248, 0.567], { tints: BODY(WHITE_GOODS), ...plug('I', 3, 250, 'movable') }, put([0, 0, -0.001], [
    ball([0.04, 0.04, 0.04], [-0.13, 0.02, 0.075], BLACK, four(0.26, -0.15)),
    box([0.34, 0.53, 0.23], [0, 0.295, 0], 't1', { r: 0.034 }),
    ...grille(0.25, 0.26, [0, 0.36, -0.115], '#d3d7d9'),
    box([0.26, 0.01, 0.1], [0, 0.558, -0.03], GAP, { r: 0.003 }),
    box([0.26, 0.012, 0.01], [0, 0.561, -0.066], LIGHT_GREY, { r: 0.003, ...row(4, 0, 0, 0.024) }),
    box([0.2, 0.004, 0.05], [0, 0.5605, 0.062], CHARCOAL, { r: 0.001 }),
    box([0.05, 0.004, 0.02], [0, 0.5625, 0.062], LIT, { glow: 0.3 }),
    // its grille over its tank, with the water that it has taken out
    box([0.27, 0.2, 0.006], [0, 0.39, 0.115], '#d3d7d9', { r: 0.002 }),
    box([0.25, 0.004, 0.004], [0, 0.31, 0.119], GREY, row(9, 0, 0.02)),
    box([0.276, 0.2, 0.01], [0, 0.15, 0.115], 't1', { r: 0.003 }),
    box([0.2, 0.11, 0.004], [0, 0.13, 0.12], '#dfe8ea'),
    box([0.19, 0.06, 0.004], [0, 0.108, 0.1225], '#6fa3b8'),
    box([0.1, 0.018, 0.006], [0, 0.222, 0.12], GAP),
  ])),
  app('air-cleaner', 'Air purifier', 'cleaner filter dust pollen smoke round bedroom', [0.24, 0.24, 0.498], { tints: BODY(WHITE_GOODS), ...plug('II', 3, 45, 'portable') }, [
    lathe([[0, 0], [0.104, 0], [0.112, 0.014], [0.116, 0.036], [0.108, 0.041]], CHARCOAL),
    // drawn in all the way round, and blown out at the top
    lathe([[0.113, 0.036], [0.113, 0.31]], '#4c5256'),
    lathe([[0.117, 0], [0.117, 0.014], [0.111, 0.017]], '#d3d7d9', { at: [0, 0.042, 0], ...row(11, 0, 0.024) }),
    lathe([[0.11, 0.303], [0.12, 0.308], [0.12, 0.47], [0.112, 0.488], [0.098, 0.488], [0.094, 0.47]], 't1'),
    lathe([[0.096, 0.474], [0, 0.476]], GAP),
    box([0.18, 0.006, 0.006], [0, 0.481, -0.06], GREY, row(7, 0, 0, 0.02)),
    lathe([[0.034, 0.47], [0.034, 0.492], [0.028, 0.496], [0, 0.496]], CHARCOAL),
    box([0.03, 0.004, 0.03], [0, 0.496, 0], LIT, { glow: 0.3 }),
  ]),
  app('air-cleaner-large', 'Air purifier, large', 'cleaner filter classroom office waiting room dust virus', [0.4, 0.246, 0.627], { tints: BODY(WHITE_GOODS), ...plug('II', 3, 70, 'movable') }, put([0, 0, 0], [
    box([0.36, 0.03, 0.2], [0, 0.015, 0], CHARCOAL, { r: 0.006 }),
    box([0.4, 0.59, 0.23], [0, 0.325, 0], 't1', { r: 0.036 }),
    ...grille(0.3, 0.36, [0, 0.3, -0.115], '#d3d7d9'),
    box([0.34, 0.36, 0.012], [0, 0.28, 0.114], '#d3d7d9', { r: 0.005 }),
    box([0.006, 0.31, 0.004], [-0.15, 0.28, 0.1205], GREY, row(16, 0.02)),
    lit(0.09, 0.012, [0, 0.505, 0.115]),
    box([0.3, 0.01, 0.13], [0, 0.618, -0.02], GAP, { r: 0.003 }),
    box([0.304, 0.012, 0.012], [0, 0.621, -0.07], LIGHT_GREY, { r: 0.003, ...row(5, 0, 0, 0.026) }),
    box([0.12, 0.006, 0.026], [0, 0.62, 0.075], CHARCOAL, { r: 0.002 }),
  ])),
  app('humidifier', 'Humidifier', 'mist moist air water tank bedroom nursery oil scent diffuser', [0.188, 0.197, 0.296], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 3, 30, 'portable') }, put([0, 0, -0.005], [
    lathe([[0, 0], [0.086, 0], [0.092, 0.012], [0.09, 0.07], [0.084, 0.076]], 't1'),
    lathe([[0.084, 0.074], [0.094, 0.1], [0.09, 0.17], [0, 0.17]], '#8fbccd'),
    lathe([[0.09, 0.168], [0.076, 0.22], [0.05, 0.262], [0.024, 0.274]], '#d3e2e8'),
    lathe([[0.036, 0.266], [0.03, 0.284], [0.018, 0.296], [0.01, 0.296], [0.01, 0.28], [0, 0.28]], 't1'),
    knob(0.016, [0, 0.04, 0.082], CHARCOAL, 0.021),
    box([0.01, 0.01, 0.004], [0.036, 0.04, 0.0845], LIT, { glow: 0.3 }),
  ])),
  app('towel-rail', 'Heated towel rail, free-standing', 'electric warmer drier bathroom bars portable', [0.54, 0.3, 0.925], { tints: [{ name: 'Rail', tone: CHROME }], ...plug('I', 3, 100, 'movable') }, put([-0.005, 0, 0], [
    ...tube(0.012, [[-0.25, 0.03, 0], [-0.25, 0.86, 0], [-0.21, 0.905, 0], [0.21, 0.905, 0], [0.25, 0.86, 0], [0.25, 0.03, 0]], 't1'),
    box([0.03, 0.03, 0.3], [-0.25, 0.015, 0], CHARCOAL, { r: 0.01, ...row(2, 0.5) }),
    rod(0.009, 0.5, [0, 0.2, 0], 't1', { turn: [0, 0, 90], ...row(5, 0, 0.14) }),
    box([0.05, 0.11, 0.05], [0.25, 0.14, 0], CHARCOAL, { r: 0.014 }),
    // a towel over it
    cut([[-0.024, 0.5], [-0.024, 0.915], [-0.016, 0.925], [0.016, 0.925], [0.024, 0.915], [0.024, 0.38], [0.014, 0.38], [0.014, 0.908], [-0.014, 0.908], [-0.014, 0.5]], 0.34, [-0.04, 0, 0], '#8ea4ad', { turn: [0, -90, 0] }),
  ])),
]
