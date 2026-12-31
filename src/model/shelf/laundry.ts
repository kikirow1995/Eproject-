// Washing, drying, ironing and cleaning.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { bend, carcass, disc, GAP, knob, LIT, lit, oblong, plug, put, round, sloped, tip, wheels } from './cooking'
import { side, tube } from './outlines'
import { BLACK, BLUE, CHARCOAL, CHROME, DARK_WOOD, GREY, LIGHT_GREY, NAVY, RUBBER, SAGE, STEEL, TEAL, WHITE_GOODS } from './tones'
import { ball, box, cut, family, four, lathe, rod, row } from './write'

const app = family('asset', 'Laundry and cleaning', 'APP')

const BODY = (tone: string) => [{ name: 'Body', tone }]
/** What water shows as through the side of a tank. */
const WATER = '#a9c9d8'

/** What washes or dries is a square from above, like whatever else goes under a worktop: on the plan its drum is drawn on it. */
const drum = (...r: number[]): { above: P2[][] } => ({ above: [oblong(0.6, 0.6), ...r.map((q) => disc(q, 0, -0.02))] })
/** Where the front of one is. */
const FACE = 0.266
/** The case of one, with its lid and the strip that it is worked from, and a round door that is of glass or plain, hinged on the left. */
const machine = (ring: string, glass?: string): Shape[] => [
  ...put([0, 0, -0.014], carcass(0.6, 0.56, 0.82, 't1', 0.03, 0.02)),
  box([0.6, 0.034, 0.556], [0, 0.833, -0.016], 't1', { r: 0.008 }),
  box([0.598, 0.103, 0.03], [0, 0.761, FACE - 0.015], 't1', { r: 0.006 }),
  box([0.598, 0.6, 0.026], [0, 0.4055, FACE - 0.013], 't1', { r: 0.006 }),
  box([0.598, 0.078, 0.022], [0, 0.063, FACE - 0.014], 't1', { r: 0.005 }),
  box([0.05, 0.13, 0.012], [-0.225, 0.42, FACE + 0.004], ring, { r: 0.004 }),
  lathe([[0.218, 0], [0.228, 0.012], [0.218, 0.028], [0.18, 0.034], [0.168, 0.026], [0.166, 0.004]], ring, { at: [0, 0.42, FACE], turn: [90, 0, 0] }),
  ...(glass
    ? [lathe([[0.172, 0], [0.167, 0.012], [0.12, 0.022], [0, 0.026]], glass, { at: [0, 0.42, FACE], turn: [90, 0, 0] }), lathe([[0.108, 0.018], [0.1, 0.029], [0, 0.034]], '#33444f', { at: [0, 0.42, FACE], turn: [90, 0, 0] })]
    : [lathe([[0.172, 0], [0.164, 0.012], [0.15, 0.016], [0, 0.02]], 't1', { at: [0, 0.42, FACE], turn: [90, 0, 0] })]),
  box([0.026, 0.1, 0.02], [0.2, 0.42, FACE + 0.024], STEEL, { r: 0.007 }),
]
/** The plate that comes off at the back of one, and what the water comes in and goes out by. */
const BACK: Shape[] = [
  box([0.44, 0.5, 0.012], [0, 0.4, -0.294], '#a9adb0', { r: 0.004 }),
  round(0.02, 0.012, [0.2, 0.75, -0.294], '#3b6ea0'),
  round(0.026, 0.012, [-0.2, 0.75, -0.294], '#8b9094'),
]
/** A drawer for the powder, or for the water that has been taken out. */
const DRAWER: Shape[] = [box([0.17, 0.082, 0.012], [-0.205, 0.762, FACE + 0.006], 't1', { r: 0.004 }), box([0.1, 0.014, 0.004], [-0.205, 0.736, FACE + 0.013], GAP)]
/** What it is set with: a knob in a ring, with a mark on it. */
const dial = (x: number, tone: string): Shape[] => [round(0.042, 0.004, [x, 0.762, FACE + 0.001], '#c3c7ca'), knob(0.031, [x, 0.762, FACE + 0.002], tone, 0.024), box([0.004, 0.014, 0.004], [x, 0.779, FACE + 0.026], BLACK)]

/** The foot of an iron, with its point to the left. */
const SOLE: P2[] = [[-0.14, 0], [-0.112, 0.027], [-0.06, 0.046], [0.02, 0.056], [0.122, 0.05], [0.122, -0.05], [0.02, -0.056], [-0.06, -0.046], [-0.112, -0.027]]
const small = (k: number, x: number): P2[] => SOLE.map(([a, b]) => [x + (a - x) * k, b * k])
/** An iron lying down, so far over from the middle of it, so high and so far out. */
const iron = (at: V3, tone: string): Shape[] => put(at, [
  cut(SOLE, 0.01, [0, 0.005, 0], CHROME, { turn: [90, 0, 0] }),
  // its sides slope in from there up to where the handle stands on it
  ...sloped(small(0.95, 0.03), 0.01, 0.066, 0.62, tone, [0.07, 0]),
  cut(small(0.95, 0.03).map(([a, b]): P2 => [0.07 + (a - 0.07) * 0.62, b * 0.62]), 0.003, [0, 0.066, 0], tone, { turn: [90, 0, 0] }),
  cut([[-0.052, 0.06], [-0.05, 0.1], [-0.026, 0.136], [0.02, 0.15], [0.084, 0.15], [0.112, 0.134], [0.116, 0.03], [0.09, 0.03], [0.086, 0.118], [0.07, 0.126], [0.022, 0.125], [-0.01, 0.11], [-0.022, 0.088], [-0.02, 0.06]], 0.034, [0, 0, 0], CHARCOAL),
  // the water in it, how hot, and the button for steam
  box([0.052, 0.04, 0.05], [-0.036, 0.074, 0], WATER, { r: 0.012 }),
  lathe([[0.022, 0.062], [0.022, 0.076], [0, 0.078]], LIGHT_GREY, { at: [0.035, 0, 0] }),
  lathe([[0.012, 0.146], [0.012, 0.156], [0, 0.158]], LIGHT_GREY, { at: [0.012, 0, 0] }),
])

/** The thread that an overlocker has on it, and the knob for each. */
const THREADS = ['#c9a227', '#3b6ea0', '#a8443c', '#4b8a57']

/** Something hung to dry over a bar, so wide, down one side of it and less far down the other. `turn`: the bar goes from front to back. */
const cloth = (at: V3, w: number, h: number, tone: string, turn: 0 | 90 = 90): Shape =>
  cut([[-0.018, -h * 0.8], [-0.018, 0.014], [0.018, 0.014], [0.018, -h], [0.01, -h], [0.01, 0.006], [-0.01, 0.006], [-0.01, -h * 0.8]], w, at, tone, turn ? { turn: [0, -90, 0] } : {})
/** On the plan, a rack is its frame and its bars: so many of them, so far apart, and so long. */
const rack = (w: number, d: number, n: number, bar: (i: number) => P2[]): { above: P2[][] } => ({ above: [oblong(w, d), ...Array.from({ length: n }, (_, i) => bar(i - (n - 1) / 2))] })

export const LAUNDRY: LibThing[] = [
  app('washing-machine', 'Washing machine', 'washer clothes laundry front loader utility under worktop integrated', [0.6, 0.6, 0.85], { top: true, solid: true, ...drum(0.2), tints: BODY(WHITE_GOODS), ...plug('I', 13, 2200, 'stationary') }, [
    ...machine(CHROME, '#1c2932'),
    ...BACK,
    ...DRAWER,
    ...dial(0, STEEL),
    box([0.13, 0.044, 0.004], [0.15, 0.772, FACE + 0.001], GAP),
    lit(0.05, 0.018, [0.13, 0.774, FACE + 0.003]),
    ...[0, 1, 2, 3].map((i) => knob(0.006, [0.1 + i * 0.034, 0.732, FACE], GREY, 0.004)),
    box([0.13, 0.05, 0.004], [0.19, 0.063, FACE - 0.003], LIGHT_GREY, { r: 0.001 }),
  ]),
  app('tumble-dryer', 'Tumble dryer, vented', 'drier clothes laundry hose utility', [0.6, 0.6, 0.85], { top: true, solid: true, ...drum(0.2, 0.09), tints: BODY(WHITE_GOODS), ...plug('I', 13, 2500, 'stationary') }, [
    ...machine('t1'),
    ...dial(0.16, STEEL),
    // where the hose goes on that takes the damp air outside
    lathe([[0.062, 0], [0.066, 0.008], [0.058, 0.012], [0.05, 0.012], [0.048, 0.002]], GREY, { at: [0.17, 0.13, -0.288], turn: [-90, 0, 0] }),
    round(0.052, 0.006, [0.17, 0.13, -0.294], GAP),
    box([0.4, 0.42, 0.012], [-0.04, 0.5, -0.294], '#a9adb0', { r: 0.004 }),
    ...['#4c9a5c', '#c07a2e'].map((tone, i) => box([0.012, 0.012, 0.004], [0.04 - i * 0.04, 0.762, FACE + 0.001], tone, { glow: 0.3 })),
    knob(0.013, [-0.1, 0.762, FACE], GREY, 0.008),
    box([0.3, 0.004, 0.004], [0, 0.046, FACE - 0.003], GREY, row(4, 0, 0.012)),
  ]),
  app('dryer-heat-pump', 'Tumble dryer, heat pump', 'drier condenser clothes laundry water tank utility', [0.6, 0.6, 0.85], { top: true, solid: true, ...drum(0.2, 0.09), tints: BODY(WHITE_GOODS), ...plug('I', 13, 800, 'stationary') }, [
    ...machine('t1', '#1c2932'),
    ...DRAWER,
    ...dial(0, STEEL),
    box([0.44, 0.5, 0.008], [0, 0.44, -0.293], '#a9adb0', { r: 0.002 }),
    box([0.3, 0.012, 0.004], [0, 0.3, -0.298], GAP, row(4, 0, 0.03)),
    box([0.15, 0.05, 0.004], [0.16, 0.764, FACE + 0.001], GAP),
    lit(0.06, 0.022, [0.16, 0.766, FACE + 0.003]),
    box([0.24, 0.056, 0.004], [-0.15, 0.063, FACE - 0.003], LIGHT_GREY, { r: 0.001 }),
    box([0.02, 0.05, 0.004], [0.06, 0.063, FACE - 0.003], GREY, row(6, 0.038)),
  ]),
  app('washer-dryer', 'Washer dryer', 'washing machine and tumble drier in one clothes laundry utility flat', [0.6, 0.6, 0.85], { top: true, solid: true, ...drum(0.2, 0.15), tints: BODY('#565b60'), ...plug('I', 13, 2200, 'stationary') }, [
    ...machine(CHROME, '#141c22'),
    ...BACK,
    ...DRAWER,
    ...dial(0, CHROME),
    box([0.2, 0.06, 0.004], [0.175, 0.762, FACE + 0.001], GAP),
    lit(0.09, 0.026, [0.175, 0.768, FACE + 0.003]),
  ]),
  app('twin-tub', 'Twin tub', 'washing machine spinner top loader small caravan flat laundry', [0.72, 0.436, 0.83], { solid: true, tints: BODY(WHITE_GOODS), ...plug('I', 3, 450, 'movable') }, put([0, 0, -0.005], [
    box([0.66, 0.04, 0.36], [0, 0.02, 0], BLACK),
    box([0.72, 0.68, 0.42], [0, 0.37, 0.01], 't1', { r: 0.02 }),
    box([0.7, 0.13, 0.07], [0, 0.765, -0.17], 't1', { r: 0.016 }),
    ...[-0.22, 0, 0.22].map((x) => knob(0.026, [x, 0.775, -0.135], '#5f8296')),
    box([0.64, 0.005, 0.004], [0, 0.6, 0.2205], '#c4c9cc', row(2, 0, -0.42)),
    // where the water goes out
    ...tube(0.013, [[-0.22, 0.1, -0.196], [-0.23, 0.5, -0.2], [-0.21, 0.66, -0.2], [-0.16, 0.69, -0.2], [-0.13, 0.65, -0.2]], GREY),
    box([0.36, 0.02, 0.26], [-0.14, 0.716, 0.05], '#8fb0bf', { r: 0.008 }),
    box([0.1, 0.012, 0.02], [-0.14, 0.73, 0.15], WHITE_GOODS, { r: 0.004 }),
    lathe([[0.11, 0.706], [0.112, 0.722], [0.1, 0.728], [0, 0.73]], '#8fb0bf', { at: [0.2, 0, 0.05] }),
  ])),
  app('spin-dryer', 'Spin dryer', 'spinner drier clothes laundry small', [0.394, 0.561, 0.63], { tints: BODY(WHITE_GOODS), ...plug('I', 3, 300, 'movable') }, put([0, 0, -0.1], [
    lathe([[0, 0], [0.15, 0], [0.155, 0.03], [0.179, 0.04], [0.179, 0.053], [0.168, 0.056]], CHARCOAL),
    lathe([[0.175, 0.05], [0.175, 0.54], [0.17, 0.546]], 't1'),
    // the lid, and the bar that is swung over it to hold it down
    lathe([[0.172, 0.538], [0.172, 0.552], [0.18, 0.556], [0.18, 0.582], [0.16, 0.596], [0.12, 0.598], [0.11, 0.588], [0, 0.588]], '#c7cfd3'),
    box([0.38, 0.02, 0.04], [0, 0.607, 0], CHARCOAL, { r: 0.007 }),
    box([0.022, 0.12, 0.04], [0.186, 0.556, 0], CHARCOAL, { r: 0.007, ...row(2, -0.372) }),
    lathe([[0.034, 0.596], [0.034, 0.622], [0.026, 0.63], [0, 0.63]], CHARCOAL),
    // the water runs out of it into a bowl
    box([0.06, 0.05, 0.03], [0, 0.175, 0.176], CHARCOAL, { r: 0.008 }),
    rod(0.016, 0.075, [0, 0.15, 0.208], CHARCOAL, { turn: [118, 0, 0] }),
    ...put([0, 0, 0.283], [lathe([[0, 0], [0.066, 0], [0.09, 0.085], [0.098, 0.088], [0.097, 0.094], [0.086, 0.09], [0.08, 0.066]], '#6d8fa3'), lathe([[0.081, 0.066], [0, 0.067]], WATER)]),
  ])),
  app('iron', 'Iron', 'steam clothes laundry pressing', [0.295, 0.112, 0.158], { stands: 'top', tints: BODY(TEAL), ...plug('I', 13, 2400, 'hand-held') }, put([-0.008, 0, 0], [
    ...iron([0, 0, 0], 't1'),
    rod(0.006, 0.05, [0.13, 0.142, 0], BLACK, { turn: [0, 0, -65] }),
  ])),
  app('ironing-board', 'Iron on its board', 'ironing board table steam clothes laundry pressing', [1.29, 0.38, 1.051], { tints: [{ name: 'Cover', tone: '#8ea4ad' }, { name: 'Iron', tone: TEAL }], ...plug('I', 13, 2400, 'hand-held') }, put([0.015, 0, 0], [
    cut([[-0.66, 0], [-0.645, 0.055], [-0.59, 0.11], [-0.48, 0.15], [-0.3, 0.178], [0.36, 0.19], [0.36, -0.19], [-0.3, -0.178], [-0.48, -0.15], [-0.59, -0.11], [-0.645, -0.055]], 0.028, [0, 0.886, 0], 't1', { turn: [90, 0, 0] }),
    // where the iron is put down, and the iron
    box([0.28, 0.01, 0.24], [0.49, 0.884, 0], STEEL),
    box([0.26, 0.004, 0.014], [0.496, 0.891, -0.09], CHARCOAL, row(4, 0, 0, 0.06)),
    ...iron([0.506, 0.893, 0], 't2'),
    // its legs, crossed
    ...[-1, 1].flatMap((k) => [
      rod(0.011, 1.03, [k * 0.02, 0.44, k * 0.03 - 0.06], WHITE_GOODS, { turn: [0, 0, k * 33], ...row(2, 0, 0, 0.12) }),
      box([0.024, 0.024, 0.36], [k * 0.3, 0.012, 0], WHITE_GOODS, { r: 0.006 }),
      box([0.03, 0.03, 0.03], [k * 0.3, 0.015, -0.17], CHARCOAL, { r: 0.006, ...row(2, 0, 0, 0.34) }),
    ]),
  ])),
  app('steam-generator', 'Steam generator iron', 'ironing station tank pressing clothes laundry', [0.404, 0.262, 0.293], { stands: 'top', tints: BODY(NAVY), ...plug('I', 13, 2400, 'portable') }, put([-0.002, 0, -0.006], [
    box([0.36, 0.02, 0.2], [0, 0.01, 0], BLACK),
    box([0.4, 0.105, 0.24], [0, 0.0705, 0], WHITE_GOODS, { r: 0.03 }),
    box([0.09, 0.066, 0.25], [-0.13, 0.072, 0], WATER, { r: 0.022 }),
    box([0.3, 0.012, 0.15], [0.03, 0.127, 0], CHARCOAL, { r: 0.004 }),
    ...iron([0.02, 0.135, 0], 't1'),
    knob(0.02, [0.07, 0.07, 0.12], CHARCOAL),
    box([0.012, 0.012, 0.004], [0.12, 0.07, 0.121], '#4c9a5c', { glow: 0.3 }),
    ...tube(0.008, bend([0.13, 0.27, 0], [0.24, 0.3, -0.05], [0.17, 0.1, -0.1], 4), CHARCOAL),
  ])),
  app('heated-airer', 'Heated airer, three tiers', 'electric clothes horse drying rack rail warm bars laundry', [0.762, 0.718, 1.45], { ...rack(0.75, 0.71, 7, (i) => oblong(0.7, 0.016, 0, i * 0.09)), tints: [{ name: 'Frame', tone: WHITE_GOODS }], ...plug('I', 3, 300, 'movable') }, put([-0.006, 0, -0.006], [
    box([0.026, 1.45, 0.026], [-0.362, 0.725, 0.34], 't1', { r: 0.006, ...four(0.724, -0.68) }),
    box([0.022, 0.022, 0.68], [-0.362, 0.36, 0], 't1', { again: [{ n: 2, by: [0.724, 0, 0] }, { n: 3, by: [0, 0.5, 0] }] }),
    box([0.71, 0.012, 0.016], [0, 0.36, -0.27], 't1', { again: [{ n: 7, by: [0, 0, 0.09] }, { n: 3, by: [0, 0.5, 0] }] }),
    // some of the washing
    cloth([-0.17, 1.36, 0.18], 0.3, 0.36, '#7c97a6'),
    cloth([0.18, 1.36, 0], 0.24, 0.3, '#c9a59b'),
    cloth([0.12, 0.86, 0.27], 0.36, 0.42, '#ddd6c6'),
    box([0.05, 0.1, 0.03], [0.362, 0.62, 0.35], CHARCOAL, { r: 0.005 }),
  ])),
  app('heated-airer-wings', 'Heated airer, folding, with wings', 'electric clothes horse drying rack rail warm bars laundry', [1.46, 0.532, 0.946], { ...rack(1.46, 0.532, 18, (i) => oblong(0.014, 0.49, i * 0.0775)), tints: [{ name: 'Frame', tone: LIGHT_GREY }], ...plug('I', 3, 230, 'movable') }, put([0, -0.004, 0], [
    box([1.46, 0.022, 0.022], [0, 0.93, -0.255], 't1', { r: 0.006, ...row(2, 0, 0, 0.51) }),
    box([0.014, 0.012, 0.5], [-0.7, 0.93, 0], 't1', row(19, 0.0778)),
    // two frames for legs, that cross
    ...[-1, 1].flatMap((k) => [
      box([0.02, 1.03, 0.02], [0, 0.47, -k * 0.225], 't1', { r: 0.005, turn: [0, 0, k * 27], ...row(2, 0, 0, k * 0.45) }),
      box([0.02, 0.02, 0.47], [k * 0.232, 0.014, 0], 't1', { r: 0.005 }),
    ]),
    cloth([-0.156, 0.936, 0.02], 0.3, 0.42, '#7c97a6', 0),
    cloth([0.467, 0.936, -0.02], 0.26, 0.3, '#ddd6c6', 0),
  ])),
  app('vacuum-upright', 'Vacuum cleaner, upright', 'hoover carpet floor bagless', [0.3, 0.31, 1.12], { tints: BODY(TEAL), ...plug('II', 13, 900, 'portable') }, put([0, 0, -0.025], [
    // what goes over the floor, with a window at the front of it
    box([0.3, 0.07, 0.2], [0, 0.045, 0.08], CHARCOAL, { r: 0.022 }),
    box([0.24, 0.02, 0.09], [0, 0.077, 0.12], '#5d6a70', { r: 0.008 }),
    rod(0.05, 0.03, [-0.125, 0.05, -0.05], BLACK, { turn: [0, 0, 90], ...row(2, 0.25) }),
    box([0.2, 0.17, 0.17], [0, 0.165, -0.01], 't1', { r: 0.045 }),
    rod(0.036, 0.206, [0, 0.165, -0.01], STEEL, { turn: [0, 0, 90] }),
    // the bin, a third full
    lathe([[0.07, 0.24], [0.074, 0.25], [0.074, 0.33], [0, 0.33]], '#8f8a80'),
    lathe([[0.077, 0.326], [0.077, 0.474], [0.07, 0.476]], '#c3d5dc'),
    lathe([[0.03, 0.33], [0.024, 0.47]], GREY),
    lathe([[0.08, 0.47], [0.084, 0.49], [0.08, 0.56], [0.05, 0.6], [0, 0.61]], 't1'),
    box([0.028, 0.06, 0.03], [0, 0.5, 0.088], CHARCOAL, { r: 0.008 }),
    box([0.1, 0.74, 0.05], [0, 0.55, -0.1], CHARCOAL, { r: 0.018 }),
    cut([[-0.12, 0.86], [-0.13, 1.06], [-0.1, 1.1], [0.0, 1.12], [0.024, 1.1], [0.02, 1.07], [-0.07, 1.055], [-0.094, 1.03], [-0.08, 0.86]], 0.034, [0, 0, 0], 't1', { turn: [0, -90, 0] }),
    ...tube(0.017, bend([0.06, 0.2, -0.09], [0.19, 0.42, -0.1], [0.045, 0.82, -0.1], 5), GREY),
  ])),
  app('vacuum-cylinder', 'Vacuum cleaner, cylinder', 'hoover pull along carpet floor hose bag', [0.635, 0.38, 1.008], { tints: BODY('#8f4a43'), ...plug('II', 13, 800, 'portable') }, put([-0.017, 0, 0], [
    box([0.25, 0.055, 0.38], [-0.15, 0.075, 0], CHARCOAL, { r: 0.022 }),
    box([0.236, 0.16, 0.35], [-0.15, 0.158, -0.005], 't1', { r: 0.066 }),
    rod(0.075, 0.03, [-0.275, 0.075, -0.09], BLACK, { turn: [0, 0, 90], ...row(2, 0.25) }),
    lathe([[0.045, 0], [0.04, 0.01], [0, 0.01]], STEEL, { at: [-0.29, 0.075, -0.09], turn: [0, 0, 90] }),
    ball([0.05, 0.05, 0.05], [-0.15, 0.025, 0.13], BLACK),
    box([0.05, 0.018, 0.16], [-0.15, 0.244, -0.02], CHARCOAL, { r: 0.007 }),
    lathe([[0.034, 0.18], [0.032, 0.225], [0.014, 0.23]], CHARCOAL, { at: [-0.15, 0, 0.11] }),
    // the hose, over to the end of the tube that stands beside it
    ...tube(0.018, [[-0.15, 0.2, 0.11], ...bend([-0.15, 0.27, 0.11], [-0.2, 1.05, 0.12], [0.14, 0.99, 0.03], 7)], GREY),
    ...tube(0.017, [[0.14, 0.99, 0.03], [0.2, 0.92, 0.02]], CHARCOAL),
    rod(0.014, 0.85, [0.2, 0.5, 0.02], CHROME),
    box([0.05, 0.05, 0.05], [0.2, 0.056, 0.03], CHARCOAL, { r: 0.016 }),
    box([0.27, 0.036, 0.1], [0.2, 0.018, 0.05], CHARCOAL, { r: 0.012 }),
  ])),
  app('vacuum-tub', 'Vacuum cleaner, tub', 'hoover drum carpet floor hose bag', [0.671, 0.372, 0.94], { tints: BODY(SAGE), ...plug('II', 13, 620, 'portable') }, [
    ball([0.045, 0.05, 0.045], [-0.15, 0.025, 0.15], BLACK),
    ball([0.045, 0.05, 0.045], [-0.29, 0.025, -0.1], BLACK, row(2, 0.28)),
    lathe([[0, 0.04], [0.18, 0.04], [0.186, 0.05], [0.18, 0.09], [0.158, 0.1]], CHARCOAL, { at: [-0.15, 0, 0] }),
    lathe([[0.162, 0.096], [0.17, 0.27]], 't1', { at: [-0.15, 0, 0] }),
    lathe([[0.168, 0.264], [0.18, 0.275], [0.163, 0.328], [0.1, 0.355], [0, 0.36]], CHARCOAL, { at: [-0.15, 0, 0] }),
    box([0.1, 0.06, 0.004], [-0.15, 0.2, 0.166], LIGHT_GREY),
    cut([[-0.09, 0.33], [-0.09, 0.4], [-0.07, 0.42], [0.07, 0.42], [0.09, 0.4], [0.09, 0.33], [0.068, 0.33], [0.068, 0.39], [0.06, 0.398], [-0.06, 0.398], [-0.068, 0.39], [-0.068, 0.33]], 0.03, [-0.15, 0, 0], CHARCOAL),
    ...tube(0.02, bend([-0.004, 0.2, 0.06], [0.17, 0.19, 0.13], [0.27, 0.5, 0.1], 5), BLACK),
    ...tube(0.02, bend([0.27, 0.5, 0.1], [0.36, 0.78, 0.05], [0.23, 0.93, 0], 3), BLACK),
    ...tube(0.016, [[0.23, 0.93, 0], [0.2, 0.86, 0.01], [0.2, 0.04, 0.03]], CHROME),
    box([0.05, 0.05, 0.05], [0.2, 0.056, 0.03], CHARCOAL, { r: 0.016 }),
    box([0.27, 0.036, 0.1], [0.2, 0.018, 0.05], CHARCOAL, { r: 0.012 }),
  ]),
  app('vacuum-stick', 'Vacuum cleaner, stick, on its charger', 'hoover cordless battery stand floor sweeper', [0.26, 0.24, 1.14], { tints: BODY(WHITE_GOODS), ...plug('II', 3, 30, 'portable') }, [
    box([0.26, 0.018, 0.24], [0, 0.009, 0], CHARCOAL, { r: 0.006 }),
    box([0.04, 0.82, 0.024], [0, 0.42, -0.1], CHARCOAL, { r: 0.008 }),
    box([0.07, 0.05, 0.08], [0, 0.83, -0.07], CHARCOAL, { r: 0.014 }),
    box([0.24, 0.045, 0.1], [0, 0.04, 0.05], 't1', { r: 0.014 }),
    box([0.2, 0.02, 0.03], [0, 0.056, 0.09], '#5d6a70', { r: 0.008 }),
    box([0.05, 0.05, 0.05], [0, 0.085, 0.02], CHARCOAL, { r: 0.018 }),
    rod(0.015, 0.62, [0, 0.4, 0.01], CHROME),
    // its bin, what drives it, and where it is held
    lathe([[0.02, 0.68], [0.042, 0.7], [0.044, 0.84]], '#c3d5dc', { at: [0, 0, 0.01] }),
    lathe([[0.046, 0.836], [0.048, 0.85], [0.046, 0.98], [0.03, 1.0], [0, 1.004]], 't1', { at: [0, 0, 0.01] }),
    cut([[-0.036, 0.97], [-0.06, 1.07], [-0.05, 1.12], [-0.014, 1.14], [0.036, 1.12], [0.05, 1.09], [0.036, 0.97], [0.01, 0.97], [0.024, 1.084], [0.014, 1.1], [-0.016, 1.112], [-0.03, 1.1], [-0.034, 1.07], [-0.012, 0.97]], 0.028, [0, 0, 0.01], CHARCOAL, { turn: [0, -90, 0] }),
    lit(0.012, 0.05, [0, 0.92, 0.058]),
    rod(0.014, 0.09, [-0.09, 0.063, -0.07], CHARCOAL, { top: 0.02, ...row(2, 0.18) }),
  ]),
  app('vacuum-robot', 'Vacuum cleaner, robot, with its dock', 'robotic hoover automatic floor charger', [0.344, 0.477, 0.15], { tints: BODY(CHARCOAL), ...plug('II', 3, 30, 'portable') }, put([0, 0, -0.004], [
    box([0.21, 0.15, 0.09], [0, 0.075, -0.19], BLACK, { r: 0.014 }),
    box([0.2, 0.01, 0.2], [0, 0.005, -0.08], BLACK, { r: 0.003 }),
    lit(0.012, 0.012, [0, 0.13, -0.144]),
    rod(0.03, 0.02, [-0.1, 0.03, 0.06], BLACK, { turn: [0, 0, 90], ...row(2, 0.2) }),
    lathe([[0, 0.009], [0.16, 0.009], [0.172, 0.022], [0.172, 0.076], [0.164, 0.088], [0, 0.088]], 't1', { at: [0, 0, 0.055] }),
    lathe([[0.15, 0.0875], [0.146, 0.091], [0, 0.091]], '#4a4f56', { at: [0, 0, 0.055] }),
    lathe([[0.04, 0.09], [0.04, 0.104], [0.034, 0.108], [0, 0.108]], BLACK, { at: [0, 0, 0.0] }),
    box([0.04, 0.003, 0.014], [0, 0.0915, 0.14], LIT, { glow: 0.3 }),
    box([0.13, 0.004, 0.008], [0.11, 0.008, 0.18], LIGHT_GREY, { turn: [0, 20, 0] }),
    box([0.008, 0.004, 0.13], [0.11, 0.008, 0.18], LIGHT_GREY, { turn: [0, 20, 0] }),
  ])),
  app('vacuum-hand', 'Vacuum cleaner, hand-held, on its charger', 'hoover cordless battery crumbs car small', [0.37, 0.133, 0.17], { stands: 'top', tints: BODY(TEAL), ...plug('II', 3, 15, 'portable') }, put([0.015, 0, -0.002], [
    box([0.24, 0.02, 0.13], [0.05, 0.01, 0], CHARCOAL, { r: 0.006 }),
    box([0.08, 0.04, 0.08], [0.1, 0.035, 0], CHARCOAL, { r: 0.012 }),
    // its nose, with the bin behind it
    lathe([[0, 0], [0.014, 0], [0.026, 0.006], [0.05, 0.12], [0.051, 0.17]], '#c3d5dc', { at: [-0.2, 0.09, 0], turn: [0, 0, -90] }),
    lathe([[0.046, 0], [0.055, 0.003], [0.052, 0.13], [0.036, 0.19], [0.014, 0.205], [0, 0.206]], 't1', { at: [-0.036, 0.09, 0], turn: [0, 0, -90] }),
    cut([[-0.03, 0.13], [-0.02, 0.16], [0.0, 0.17], [0.11, 0.17], [0.135, 0.155], [0.14, 0.12], [0.118, 0.12], [0.112, 0.145], [0.1, 0.15], [0.01, 0.15], [0.0, 0.142], [-0.004, 0.13]], 0.03, [0, 0, 0], CHARCOAL),
    box([0.012, 0.012, 0.004], [0.14, 0.012, 0.066], '#4c9a5c', { glow: 0.3 }),
  ])),
  app('vacuum-window', 'Window vac, on its charger', 'vacuum cleaner squeegee glass shower screen mirror condensation cordless battery', [0.28, 0.13, 0.33], { stands: 'top', tints: BODY(BLUE), ...plug('II', 3, 10, 'portable') }, put([0, 0, 0.01], [
    box([0.09, 0.022, 0.13], [0, 0.011, -0.01], CHARCOAL, { r: 0.008 }),
    box([0.012, 0.004, 0.012], [0, 0.023, 0.044], '#4c9a5c', { glow: 0.4 }),
    // what holds it goes round from the back of its neck to its foot
    side([[0.026, 0.02], [0.028, 0.24], [0.012, 0.262], [-0.03, 0.262], [-0.058, 0.236], [-0.064, 0.18], [-0.064, 0.09], [-0.054, 0.04], [-0.036, 0.02], [-0.016, 0.02], [-0.03, 0.05], [-0.038, 0.094], [-0.038, 0.176], [-0.034, 0.216], [-0.018, 0.232], [0.004, 0.222], [0.006, 0.02]], 0.046, [0, 0, 0], 't1'),
    // its tank, with what it has taken up so far
    box([0.066, 0.1, 0.05], [0, 0.156, 0.022], '#c3d5dc', { r: 0.012 }),
    box([0.066, 0.062, 0.05], [0, 0.083, 0.022], '#8fb3c4', { r: 0.012 }),
    box([0.018, 0.03, 0.01], [0, 0.246, -0.052], LIGHT_GREY, { r: 0.004, turn: [38, 0, 0] }),
    // the wide mouth of it, and the rubber that is drawn down the glass
    cut([[-0.134, 0.318], [-0.134, 0.3], [-0.04, 0.27], [-0.03, 0.225], [0.03, 0.225], [0.04, 0.27], [0.134, 0.3], [0.134, 0.318]], 0.03, [0, 0, 0.02], CHARCOAL),
    box([0.28, 0.026, 0.006], [0, 0.317, 0.03], RUBBER),
  ])),
  app('carpet-washer', 'Carpet cleaner', 'washer shampoo rug upright wet stains', [0.345, 0.431, 1.1], { tints: BODY(NAVY), ...plug('II', 13, 800, 'portable') }, put([0, 0, -0.025], [
    cut([[-0.13, 0.03], [0.17, 0.03], [0.19, 0.05], [0.17, 0.1], [0.06, 0.16], [0.02, 0.24], [-0.13, 0.24]], 0.28, [0, 0, 0], 't1', { turn: [0, -90, 0] }),
    // what sucks it up, and the brush behind that
    box([0.33, 0.03, 0.07], [0, 0.026, 0.205], CHARCOAL, { r: 0.01 }),
    box([0.3, 0.13, 0.016], [0, 0.088, 0.19], '#c3d5dc', { r: 0.005, turn: [-48, 0, 0] }),
    rod(0.026, 0.27, [0, 0.03, 0.12], '#3f6f8f', { turn: [0, 0, 90] }),
    rod(0.075, 0.035, [-0.155, 0.075, -0.1], BLACK, { turn: [0, 0, 90], ...row(2, 0.31) }),
    // the dirty water low down, and the clean above it
    box([0.21, 0.15, 0.17], [0, 0.31, -0.03], '#93866f', { r: 0.034 }),
    box([0.19, 0.03, 0.15], [0, 0.392, -0.03], CHARCOAL, { r: 0.012 }),
    box([0.21, 0.26, 0.12], [0, 0.53, -0.07], WATER, { r: 0.034 }),
    box([0.12, 0.56, 0.05], [0, 0.48, -0.115], CHARCOAL, { r: 0.018 }),
    lathe([[0.028, 0.66], [0.026, 0.69], [0, 0.692]], CHARCOAL, { at: [-0.05, 0, -0.07] }),
    box([0.15, 0.09, 0.07], [0, 0.72, -0.1], 't1', { r: 0.022 }),
    ...tube(0.013, [[-0.05, 0.74, -0.1], [-0.035, 0.98, -0.16]], CHROME),
    ...tube(0.013, [[0.05, 0.74, -0.1], [0.035, 0.98, -0.16]], CHROME),
    box([0.12, 0.05, 0.05], [0, 1.0, -0.166], CHARCOAL, { r: 0.018 }),
    cut([[-0.05, 1.0], [-0.05, 1.08], [-0.034, 1.1], [0.034, 1.1], [0.05, 1.08], [0.05, 1.0], [0.03, 1.0], [0.03, 1.07], [0.024, 1.076], [-0.024, 1.076], [-0.03, 1.07], [-0.03, 1.0]], 0.03, [0, 0, -0.17], CHARCOAL),
  ])),
  app('steam-mop', 'Steam mop', 'cleaner floor tiles hard hot', [0.3, 0.173, 1.18], { tints: BODY(WHITE_GOODS), ...plug('I', 13, 1300, 'portable') }, [
    cut([[-0.15, 0.07], [-0.14, 0.085], [0.14, 0.085], [0.15, 0.07], [0.07, -0.08], [0.05, -0.088], [-0.05, -0.088], [-0.07, -0.08]], 0.014, [0, 0.007, 0], '#cfdadf', { turn: [90, 0, 0] }),
    cut([[-0.135, 0.065], [-0.125, 0.076], [0.125, 0.076], [0.135, 0.065], [0.06, -0.074], [0.045, -0.08], [-0.045, -0.08], [-0.06, -0.074]], 0.02, [0, 0.024, 0], CHARCOAL, { turn: [90, 0, 0] }),
    lathe([[0.03, 0.03], [0.026, 0.05], [0.018, 0.07], [0.018, 0.13]], CHARCOAL),
    lathe([[0.016, 0.118], [0.044, 0.16], [0.048, 0.3], [0.044, 0.46], [0.026, 0.52], [0, 0.522]], 't1'),
    box([0.064, 0.2, 0.05], [0, 0.32, 0.034], WATER, { r: 0.018 }),
    rod(0.013, 0.5, [0, 0.75, 0], CHROME),
    lathe([[0.012, 0.958], [0.02, 0.98], [0.02, 1.04], [0, 1.05]], 't1'),
    cut([[-0.016, 1.0], [-0.04, 1.1], [-0.034, 1.15], [0.0, 1.18], [0.05, 1.17], [0.07, 1.14], [0.05, 1.06], [0.016, 1.01], [0.012, 1.04], [0.032, 1.08], [0.046, 1.13], [0.038, 1.146], [0.002, 1.154], [-0.012, 1.135], [-0.014, 1.1], [0.004, 1.02]], 0.028, [0, 0, 0], 't1', { turn: [0, -90, 0] }),
    // the lead, wound on its two hooks
    box([0.02, 0.012, 0.03], [0, 0.62, -0.026], CHARCOAL, row(2, 0, 0.26)),
    box([0.034, 0.29, 0.014], [0, 0.75, -0.032], BLACK, { r: 0.006 }),
  ]),
  app('sewing-machine', 'Sewing machine', 'stitch dressmaking tailor needle thread fabric table top', [0.486, 0.24, 0.346], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 3, 85, 'portable', { detachable: true }) }, put([0.022, 0, -0.01], [
    box([0.4, 0.076, 0.17], [0, 0.038, 0], 't1', { r: 0.014 }),
    box([0.1, 0.24, 0.13], [0.145, 0.16, 0], 't1', { r: 0.022 }),
    box([0.4, 0.095, 0.12], [0, 0.242, 0], 't1', { r: 0.028 }),
    box([0.09, 0.13, 0.11], [-0.152, 0.205, 0], 't1', { r: 0.02 }),
    box([0.09, 0.004, 0.09], [-0.15, 0.077, 0], STEEL),
    rod(0.003, 0.05, [-0.152, 0.12, 0], CHROME),
    box([0.012, 0.045, 0.012], [-0.14, 0.12, 0], STEEL),
    box([0.03, 0.005, 0.03], [-0.15, 0.084, 0.004], CHROME, { r: 0.002 }),
    // the wheel, the dial for the stitches, and what they look like
    rod(0.034, 0.022, [0.21, 0.24, 0], STEEL, { turn: [0, 0, 90] }),
    knob(0.022, [0.145, 0.2, 0.065], TEAL),
    knob(0.013, [0.145, 0.13, 0.065], GREY),
    box([0.16, 0.05, 0.003], [0, 0.244, 0.061], '#d7dfe1'),
    box([0.012, 0.004, 0.003], [-0.066, 0.256, 0.063], TEAL, { again: [{ n: 6, by: [0.026, 0, 0] }, { n: 2, by: [0.006, -0.022, 0] }] }),
    // the thread, and what is being sewn
    lathe([[0.018, 0.288], [0.018, 0.292], [0.012, 0.294], [0.012, 0.326], [0.018, 0.328], [0, 0.33]], '#a65f3e', { at: [0.05, 0, -0.02] }),
    lathe([[0.004, 0.32], [0.004, 0.345], [0, 0.346]], CHROME, { at: [0.05, 0, -0.02] }),
    box([0.15, 0.004, 0.24], [-0.19, 0.082, 0.01], '#8ea4ad'),
    box([0.15, 0.078, 0.004], [-0.19, 0.044, 0.128], '#8ea4ad'),
  ])),
  app('overlocker', 'Overlocker', 'serger sewing machine edge hem four threads dressmaking table top', [0.338, 0.285, 0.35], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 3, 120, 'portable', { detachable: true }) }, put([-0.009, 0, 0.009], [
    box([0.32, 0.09, 0.2], [0, 0.045, 0.03], 't1', { r: 0.02 }),
    box([0.27, 0.13, 0.12], [0.025, 0.135, -0.004], 't1', { r: 0.024 }),
    box([0.07, 0.044, 0.004], [-0.1, 0.046, 0.131], '#d7dfe1'),
    box([0.1, 0.004, 0.07], [-0.105, 0.091, 0.09], STEEL),
    box([0.024, 0.03, 0.03], [-0.1, 0.108, 0.085], CHROME, { r: 0.004 }),
    ...THREADS.map((tone, i) => knob(0.011, [-0.03 + i * 0.036, 0.15, 0.056], tone, 0.014)),
    rod(0.034, 0.02, [0.168, 0.13, 0.006], STEEL, { turn: [0, 0, 90] }),
    // its four cones, each with its thread up to the bar over them
    box([0.32, 0.016, 0.086], [0, 0.045, -0.109], CHARCOAL, { r: 0.004 }),
    ...THREADS.map((tone, i) => lathe([[0.034, 0.053], [0.034, 0.06], [0.014, 0.235], [0, 0.235]], tone, { at: [mm(-0.12 + i * 0.08), 0, -0.112] })),
    box([0.003, 0.11, 0.003], [-0.12, 0.289, -0.112], LIGHT_GREY, row(4, 0.08)),
    box([0.008, 0.3, 0.008], [0, 0.196, -0.112], STEEL),
    box([0.27, 0.008, 0.008], [0, 0.346, -0.112], STEEL),
  ])),
  app('clothes-steamer', 'Clothes steamer', 'garment upright steam shirt dress uniform shop', [0.526, 0.313, 1.604], { tints: [{ name: 'Body', tone: WHITE_GOODS }, { name: 'Shirt', tone: '#8ea4ad' }], ...plug('I', 13, 1800, 'movable') }, put([-0.013, 0, -0.007], [
    ball([0.05, 0.05, 0.05], [-0.12, 0.025, 0.1], BLACK, four(0.24, -0.2)),
    box([0.34, 0.12, 0.3], [0, 0.1, 0], 't1', { r: 0.045 }),
    box([0.2, 0.13, 0.17], [-0.03, 0.2, -0.01], WATER, { r: 0.035 }),
    box([0.06, 0.02, 0.04], [-0.03, 0.272, -0.01], CHARCOAL, { r: 0.008 }),
    knob(0.015, [0.09, 0.1, 0.15], CHARCOAL),
    rod(0.011, 1.454, [0.1, 0.877, -0.1], CHROME),
    rod(0.016, 0.03, [0.1, 0.72, -0.1], CHARCOAL),
    // a shirt on it, buttoned up
    cut([[-0.05, 1.5], [-0.17, 1.455], [-0.25, 1.24], [-0.17, 1.205], [-0.135, 1.29], [-0.15, 0.8], [0.15, 0.8], [0.135, 1.29], [0.17, 1.205], [0.25, 1.24], [0.17, 1.455], [0.05, 1.5], [0.0, 1.45]], 0.05, [0, 0, -0.05], 't2'),
    cut([[-0.055, 1.515], [-0.06, 1.46], [-0.02, 1.43], [0.0, 1.46], [0.02, 1.43], [0.06, 1.46], [0.055, 1.515]], 0.064, [0, 0, -0.05], 't2'),
    box([0.024, 0.62, 0.004], [0, 1.115, -0.024], '#a4b7be'),
    ...[0, 1, 2, 3, 4].map((i) => box([0.01, 0.01, 0.003], [0, 1.37 - i * 0.12, -0.021], WHITE_GOODS)),
    ...tube(0.004, [[0, 1.5, -0.05], [0, 1.57, -0.06], [0.1, 1.6, -0.1]], STEEL),
    // the steam goes up a hose to what is held
    ...tube(0.013, bend([0.13, 0.15, 0], [0.32, 0.55, 0.08], [0.24, 1.32, -0.02], 6), CHARCOAL),
    box([0.036, 0.15, 0.036], [0.236, 1.39, -0.02], 't1', { r: 0.014 }),
    box([0.1, 0.04, 0.036], [0.21, 1.46, -0.012], 't1', { r: 0.014 }),
  ])),
  app('shoe-polisher', 'Shoe polisher', 'boot brush cleaner shine hall hotel', [0.42, 0.3, 0.91], { tints: BODY(CHARCOAL), ...plug('I', 3, 120, 'portable') }, [
    box([0.42, 0.03, 0.3], [0, 0.015, 0], BLACK, { r: 0.008 }),
    box([0.42, 0.21, 0.13], [0, 0.125, -0.085], 't1', { r: 0.02 }),
    box([0.42, 0.04, 0.2], [0, 0.232, -0.05], 't1', { r: 0.018 }),
    // one brush for black, one for brown, and a soft one for the shine
    ...['#26262a', '#7a5233', '#e4ddcc'].map((tone, i) => lathe([[0, -0.056], [0.07, -0.056], [0.075, -0.034], [0.069, -0.018], [0.075, 0], [0.069, 0.018], [0.075, 0.034], [0.07, 0.056], [0, 0.056]], tone, { at: [i * 0.128 - 0.128, 0.128, 0.045], turn: [0, 0, 90] })),
    rod(0.014, 0.41, [0, 0.128, 0.045], STEEL, { turn: [0, 0, 90] }),
    // what to hold on to while standing on one leg, with the switch on it
    rod(0.012, 0.66, [-0.16, 0.56, -0.085], CHROME, row(2, 0.32)),
    rod(0.015, 0.36, [0, 0.89, -0.085], CHARCOAL, { turn: [0, 0, 90] }),
    box([0.06, 0.04, 0.036], [0, 0.89, -0.072], CHARCOAL, { r: 0.01 }),
    knob(0.012, [0, 0.89, -0.055], '#b63a32', 0.007),
  ]),
  app('ironing-press', 'Ironing press', 'steam clothes laundry trouser flat machine table top', [0.64, 0.353, 0.356], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 13, 2200, 'portable') }, [
    box([0.6, 0.02, 0.3], [0, 0.01, 0], BLACK),
    box([0.64, 0.06, 0.34], [0, 0.048, 0], 't1', { r: 0.02 }),
    box([0.6, 0.024, 0.27], [0, 0.086, 0.02], '#8ea4ad', { r: 0.011 }),
    box([0.64, 0.045, 0.32], [0, 0.235, -0.05], 't1', { r: 0.02, turn: [-38, 0, 0] }),
    box([0.6, 0.012, 0.26], [0, 0.216, -0.034], STEEL, { r: 0.004, turn: [-38, 0, 0] }),
    box([0.03, 0.12, 0.05], [-0.27, 0.11, -0.15], CHARCOAL, { r: 0.01, ...row(2, 0.54) }),
    box([0.3, 0.024, 0.034], [0, 0.342, 0.087], CHARCOAL, { r: 0.01, turn: [-38, 0, 0] }),
    box([0.1, 0.03, 0.004], [0.2, 0.05, 0.171], GAP),
    lit(0.05, 0.014, [0.2, 0.05, 0.173]),
  ]),
  app('trouser-press', 'Trouser press', 'suit crease valet stand jacket hanger hotel bedroom warm timer', [0.46, 0.34, 1.088], { tints: [{ name: 'Wood', tone: DARK_WOOD }], ...plug('II', 3, 200, 'movable') }, [
    box([0.036, 0.024, 0.34], [-0.2, 0.012, 0], CHARCOAL, { r: 0.008, ...row(2, 0.4) }),
    rod(0.011, 0.98, [-0.2, 0.51, -0.1], CHROME, row(2, 0.4)),
    box([0.38, 0.75, 0.03], [0, 0.505, -0.1], 't1', { r: 0.004 }),
    box([0.36, 0.7, 0.006], [0, 0.505, -0.083], '#8a8379'),
    // a pair of trousers: a leg down each side of the warm pad, and the top of them over the back
    box([0.15, 0.66, 0.012], [-0.085, 0.55, -0.075], NAVY, { r: 0.004, ...row(2, 0.17) }),
    box([0.004, 0.64, 0.004], [-0.085, 0.55, -0.068], '#2b374b', row(2, 0.17)),
    box([0.34, 0.016, 0.066], [0, 0.884, -0.1], NAVY, { r: 0.006 }),
    box([0.34, 0.19, 0.012], [0, 0.79, -0.125], NAVY, { r: 0.004 }),
    box([0.346, 0.03, 0.016], [0, 0.705, -0.126], '#5a4030', { r: 0.003 }),
    // the board that shuts on them, hinged at its foot, and what it is pulled to and set by
    box([0.05, 0.02, 0.06], [-0.14, 0.137, -0.072], CHROME, { r: 0.004, ...row(2, 0.28) }),
    ...tip(11, [0.14, -0.05], put([0, 0.14, -0.05], [
      box([0.46, 0.76, 0.034], [0, 0.38, 0], 't1', { r: 0.005 }),
      box([0.36, 0.7, 0.008], [0, 0.38, -0.02], '#8a8379'),
      box([0.3, 0.02, 0.016], [0, 0.7, 0.05], CHROME, { r: 0.006 }),
      box([0.014, 0.014, 0.034], [-0.12, 0.7, 0.03], CHROME, row(2, 0.24)),
      box([0.13, 0.036, 0.006], [0, 0.63, 0.018], GAP, { r: 0.002 }),
      box([0.02, 0.014, 0.004], [-0.035, 0.63, 0.022], LIGHT_GREY, row(3, 0.028)),
      box([0.008, 0.008, 0.004], [0.05, 0.63, 0.022], '#e07a35', { glow: 0.4 }),
    ])),
    // over it all, a tray for what was in the pockets, and a hanger for the jacket
    box([0.42, 0.02, 0.1], [0, 0.94, -0.09], 't1', { r: 0.004 }),
    box([0.37, 0.004, 0.07], [0, 0.9505, -0.09], '#4a4f55'),
    rod(0.008, 0.09, [0, 0.995, -0.1], CHROME),
    cut([[-0.225, 1.0], [-0.215, 0.99], [-0.19, 0.992], [0, 1.03], [0.19, 0.992], [0.215, 0.99], [0.225, 1.0], [0.21, 1.02], [0.1, 1.065], [0.03, 1.088], [-0.03, 1.088], [-0.1, 1.065], [-0.21, 1.02]], 0.034, [0, 0, -0.1], 't1'),
  ]),
  app('scrubber-dryer', 'Floor scrubber dryer, on charge', 'cleaning machine walk behind battery hard school shop hospital warehouse', [0.656, 1.123, 0.967], { tints: BODY('#c8702c'), ...plug('I', 3, 400, 'movable') }, put([0, 0, 0.056], [
    // the brush that goes round, under its cover
    lathe([[0, 0], [0.2, 0], [0.206, 0.05]], '#4f86a3', { at: [0, 0, 0.27] }),
    lathe([[0.21, 0.04], [0.236, 0.046], [0.236, 0.1], [0.2, 0.135], [0, 0.14]], CHARCOAL, { at: [0, 0, 0.27] }),
    ...wheels(0.115, 0.055, [0.225, 0.115, -0.14], LIGHT_GREY),
    box([0.42, 0.12, 0.66], [0, 0.18, -0.03], CHARCOAL, { r: 0.03 }),
    box([0.48, 0.27, 0.76], [0, 0.36, 0.0], 't1', { r: 0.06 }),
    box([0.45, 0.3, 0.66], [0, 0.6, -0.01], '#5d6468', { r: 0.075 }),
    box([0.36, 0.05, 0.46], [0, 0.755, 0.0], 't1', { r: 0.022 }),
    box([0.3, 0.09, 0.02], [0, 0.37, 0.375], CHARCOAL, { r: 0.008 }),
    // what sucks the water up again, and its hose
    box([0.42, 0.055, 0.04], [0, 0.03, -0.45], CHARCOAL, { r: 0.008 }),
    ...[-1, 1].map((k) => box([0.14, 0.055, 0.04], [k * 0.26, 0.03, -0.42], CHARCOAL, { r: 0.008, turn: [0, k * -26, 0] })),
    box([0.05, 0.085, 0.16], [0, 0.093, -0.41], STEEL, { r: 0.01 }),
    ...tube(0.022, bend([0.1, 0.05, -0.45], [0.12, 0.42, -0.6], [0.1, 0.56, -0.32], 4), GREY),
    // where whoever walks behind it holds it
    ...[-1, 1].flatMap((k) => tube(0.014, [[k * 0.19, 0.5, -0.3], [k * 0.2, 0.93, -0.5], [k * 0.2, 0.95, -0.6]], CHARCOAL)),
    rod(0.017, 0.44, [0, 0.95, -0.6], BLACK, { turn: [0, 0, 90] }),
    box([0.41, 0.13, 0.09], [0, 0.88, -0.44], CHARCOAL, { r: 0.028, turn: [-24, 0, 0] }),
    box([0.1, 0.05, 0.006], [-0.08, 0.905, -0.485], '#1b2831', { turn: [-24, 0, 0] }),
    box([0.06, 0.012, 0.004], [-0.08, 0.91, -0.491], '#4c9a5c', { glow: 0.5, turn: [-24, 0, 0] }),
    lathe([[0.022, 0], [0.018, 0.018], [0, 0.019]], '#b63a32', { at: [0.1, 0.93, -0.43] }),
  ])),
]
