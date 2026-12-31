// Extension leads, reels, transformers and chargers.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { drawn, oval, square } from './outlines'
import { BLACK, BLUE, CHARCOAL, CHROME, GREEN, IRON, LIGHT_GREY, ORANGE, RED, RUBBER, TEAL, WHITE_GOODS, YELLOW } from './tones'
import { across, ahead, arc, bar, coil, hoop, pins, plug, set, tip } from './tools'
import { box, cut, family, four, rod, row } from './write'

const lead = family('asset', 'Leads and chargers', 'APP')

const COLOUR = { name: 'Colour', tone: WHITE_GOODS }
const SLOT = '#17181a'
const FACE = '#f4f5f4'

/** A lead: how long it is, how thick its copper is, and the fuse in its plug. */
const flex = (m: number, csa: number, fuse = 13, cls: 'I' | 'II' = 'I', detachable?: true) => ({ stands: 'top' as const, elec: { cls, fuse, sort: 'lead' as const, lead: { m, csa, ...(detachable ? { detachable } : {}) } } })
/** One with no fuse in its plug, as they are for 110 V and for 16 A. */
const bare = (m: number, csa: number) => ({ stands: 'top' as const, elec: { cls: 'I' as const, plug: false, sort: 'lead' as const, lead: { m, csa } } })
/** What charges something: hardly any of it is earthed. Those with a box half way along have a lead that comes off. */
const charger = (watts: number, cls: 'I' | 'II' = 'II', detachable?: true) => ({ stands: 'top' as const, elec: { cls, fuse: watts > 700 ? 13 : 3, watts, sort: 'portable' as const, ...(detachable ? { lead: { detachable } } : {}) } })
/** What goes straight into a socket on the wall. One with nothing in it that switches is tested as a lead is. */
const plugged = (watts = 0, sort: 'portable' | 'lead' = 'portable') => ({ stands: 'wall' as const, h: 0.42, elec: { cls: 'I' as const, fuse: 13, ...(watts ? { watts } : {}), sort } })

/** Where so many 13 A plugs go in, in a row from left to right on top of what they are in, the earth of each to the back. */
const slots = (n: number, step: number, [x, y, z]: V3): Shape[] => {
  const from = x - ((n - 1) * step) / 2
  const some = n > 1 ? [{ n, by: [step, 0, 0] as V3 }] : []
  return [
    box([0.005, 0.004, 0.01], [from, y, z - 0.012], SLOT, some.length ? { again: some } : {}),
    box([0.009, 0.004, 0.005], [from - 0.011, y, z + 0.009], SLOT, { again: [{ n: 2, by: [0.022, 0, 0] }, ...some] }),
  ]
}
/** The same, each on a plate of its own. */
const ways = (n: number, step: number, [x, y, z]: V3, tone = 't1'): Shape[] => [
  box([0.043, 0.004, 0.046], [x - ((n - 1) * step) / 2, y + 0.001, z], tone, { r: 0.002, ...(n > 1 ? row(n, step) : {}) }),
  ...slots(n, step, [x, y + 0.003, z]),
]
/** What was laid on a table about the middle, stood up to look to the front, with that middle at this place. */
const facing = (at: V3, parts: Shape[]) => set(at, tip([90, 0, 0], [0, 0, 0], parts))
/** Two turns of a lead lying one on the other, as it is when it has been let go of. */
const loops = (r: number, t: number, [x, y, z]: V3, tone: string): Shape[] => [hoop(r, t, [x, y + t, z], tone), hoop(mm(r * 0.93), t, [x + r * 0.07, y + t * 2.6, z + r * 0.05], tone)]
/** A socket for the round plugs of a site, with its lid down: yellow for 110 V, and blue for 230 V. */
const round = ([x, y, z]: V3, tone: string, r = 0.031): Shape[] => [
  box([r * 2.5, r * 2.7, 0.016], [x, y, z + 0.006], tone, { r: 0.005 }),
  ...tip([18, 0, 0], [x, y, z], [ahead(r, 0.05, [x, y, z + 0.026], tone), ahead(r * 1.14, 0.01, [x, y, z + 0.055], tone), box([r * 0.7, 0.014, 0.022], [x, y + r * 1.15, z + 0.049], tone, { r: 0.004 })]),
]

/** How far it is from one socket to the next, for a plug to go in beside another. */
const NEXT = 0.058
/** So many in a row, with the lead let go of behind them and its plug beside that. */
const strip = (n: number, long: number, x = 0.015): Shape[] => [
  box([long, 0.034, 0.06], [0, 0.017, 0.09], 't1', { r: 0.007 }),
  ...ways(n, NEXT, [x, 0.034, 0.09]),
  box([0.012, 0.004, 0.006], [x - (NEXT * n) / 2 - 0.008, 0.035, 0.09], '#ff8a3c', { r: 0.001, glow: 0.9 }),
  bar(0.004, [-long / 2 + 0.01, 0.014, 0.08], [-0.109, 0.005, -0.045], 't1'),
  ...loops(0.075, 0.004, [-0.035, 0, -0.045], 't1'),
  bar(0.004, [0, 0.008, -0.113], [0.08, 0.012, -0.066], 't1'),
  ...plug([0.099, 0, -0.06], 't1', -90),
]

/** The round plug at the end of a lead for a site or a caravan, looking to the front, or the socket that it goes into, with its lid. */
const end = ([x, y, z]: V3, tone: string, socket = false): Shape[] => [
  ahead(0.022, 0.08, [x, y + 0.032, z], tone, { top: 0.028 }),
  ahead(0.032, 0.026, [x, y + 0.032, z + 0.05], tone),
  ...(socket ? tip([-14, 0, 0], [x, y + 0.064, z + 0.06], [ahead(0.034, 0.01, [x, y + 0.034, z + 0.069], tone), box([0.024, 0.014, 0.02], [x, y + 0.068, z + 0.06], tone, { r: 0.004 })]) : [ahead(0.025, 0.004, [x, y + 0.032, z + 0.064], SLOT), ahead(0.003, 0.014, [x - 0.011, y + 0.026, z + 0.07], CHROME, row(2, 0.022)), ahead(0.004, 0.014, [x, y + 0.045, z + 0.07], CHROME)]),
]
/** The battery of a cordless tool, with the four lights that say how full it is. */
const battery = ([x, y, z]: V3): Shape[] => [
  box([0.076, 0.05, 0.11], [x, y + 0.025, z], IRON, { r: 0.009 }),
  box([0.066, 0.022, 0.09], [x, y + 0.058, z - 0.006], IRON, { r: 0.006 }),
  box([0.054, 0.02, 0.004], [x, y + 0.02, z + 0.055], 't1', { r: 0.001 }),
  box([0.006, 0.005, 0.003], [x - 0.012, y + 0.037, z + 0.056], '#59d07a', { glow: 1, ...row(4, 0.008) }),
]

/** A drum of cable on its stand, looking to the front: how far it is from its middle to its edge, and how deep it is. */
const reel = (r: number, d: number, cable: string, drum: string, face: Shape[]): Shape[] => {
  const [up, w] = [mm(r + 0.03), mm(r + 0.018)]
  return [
    ahead(r, 0.01, [0, up, d / 2], drum, row(2, 0, 0, -d)),
    coil(mm(r * 0.8), mm(r * 0.93), mm(d - 0.01), 5, [0, up, 0], cable, [90, 0, 0]),
    ahead(r * 0.66, 0.014, [0, up, d / 2 + 0.01], IRON),
    bar(0.01, [-w, 0.01, -d / 2 - 0.05], [-w, 0.01, d / 2 + 0.05], CHROME, row(2, 2 * w)),
    bar(0.01, [-w, 0.01, 0], [-w, 2 * r + 0.075, 0], CHROME, row(2, 2 * w)),
    across(0.01, 2 * w + 0.02, [0, 2 * r + 0.075, 0], CHROME),
    across(0.017, r * 1.1, [0, 2 * r + 0.075, 0], BLACK),
    // the drum is held from behind, by a flat bar that is bent round to both sides of the frame
    cut([[-w - 0.006, 0], [-w + 0.006, 0], [-w + 0.006, d / 2 + 0.004], [w - 0.006, d / 2 + 0.004], [w - 0.006, 0], [w + 0.006, 0], [w + 0.006, d / 2 + 0.016], [-w - 0.006, d / 2 + 0.016]], 0.024, [0, up, 0], CHROME, { turn: [-90, 0, 0] }),
    ahead(0.012, 0.04, [r * 0.62, up + r * 0.55, d / 2 + 0.024], BLACK),
    ...set([0, up, d / 2 + 0.016], face),
  ]
}

/** A bicycle from above: its wheels, its frame, the rack, the saddle, the pedals and the bars, and its charger beside it. */
const BIKE = drawn(
  ...[0.537, -0.523].map((y) => oval(0.025, 0.34, 12, 0, y)),
  square(0.06, 0.6, 0, 0.05),
  square(0.12, 0.14, 0, -0.083),
  ...[0.13, -0.13].map((x) => square(0.09, 0.08, x, x > 0 ? 0.022 : -0.188)),
  square(0.13, 0.36, 0, -0.563),
  [[-0.03, -0.12], [0.03, -0.12], [0.035, -0.25], [0.075, -0.28], [0.075, -0.4], [-0.075, -0.4], [-0.075, -0.28], [-0.035, -0.25]],
  [[-0.325, 0.108], [-0.297, 0.108], [-0.2, 0.235], [0.2, 0.235], [0.297, 0.108], [0.325, 0.108], [0.21, 0.265], [-0.21, 0.265]],
  square(0.06, 0.05, 0, 0.237),
  [[0.275, 0.1], [0.2, 0.212], [0.05, 0.09], [0.044, 0.098], [0.2, 0.224], [0.285, 0.1]],
  square(0.09, 0.17, 0.279, 0.027),
  square(0.01, 0.12, 0.284, -0.118),
  square(0.052, 0.052, 0.289, -0.188),
)

export const LEADS: LibThing[] = [
  ...([2, 4, 6] as const).map((n) => lead(`extension-${n}`, `Extension lead, ${n} way`, 'multi socket trailing gang plug adaptor power strip', [n === 2 ? 0.239 : mm(NEXT * n + 0.07), 0.244, 0.045], { ...flex(2, 1.25), tints: [COLOUR] }, set([n === 2 ? -0.005 : 0, 0, 0.002], strip(n, NEXT * n + 0.07)))),
  lead('extension-1', 'Extension lead, 1 way', 'single trailing socket garden outdoor plug long', [0.237, 0.265, 0.045], { ...flex(10, 1.5), tints: [{ name: 'Colour', tone: ORANGE }] }, set([-0.003, 0, -0.008], [
    ...loops(0.09, 0.005, [0, 0, -0.03], 't1'),
    hoop(0.082, 0.005, [-0.006, 0.022, -0.028], 't1'),
    box([0.062, 0.034, 0.08], [0.09, 0.017, 0.1], 't1', { r: 0.009 }),
    ...ways(1, 0, [0.09, 0.034, 0.1]),
    bar(0.005, [0.09, 0.014, 0.062], [0.086, 0.007, -0.02], 't1'),
    ...plug([-0.09, 0, 0.1], 't1', 180),
    bar(0.005, [-0.09, 0.012, 0.075], [-0.088, 0.007, -0.02], 't1'),
  ])),
  lead('extension-usb', 'Extension lead, 4 way, with USB', 'multi socket trailing gang plug adaptor power strip charging', [0.37, 0.244, 0.045], { ...flex(2, 1.25), tints: [COLOUR] }, set([0, 0, 0.002], [
    ...strip(4, 0.37, -0.034),
    box([0.05, 0.004, 0.046], [0.133, 0.035, 0.09], CHARCOAL, { r: 0.002 }),
    box([0.014, 0.004, 0.006], [0.122, 0.037, 0.08], '#5fa3e0', { again: [{ n: 2, by: [0.022, 0, 0] }, { n: 2, by: [0, 0, 0.02] }] }),
  ])),
  lead('extension-tower', 'Socket tower', 'extension lead multi gang desk usb vertical', [0.261, 0.179, 0.343], { ...flex(2, 1.25), stands: 'floor', tints: [COLOUR, { name: 'Sides', tone: CHARCOAL }] }, set([-0.056, 0, 0.014], [
    box([0.15, 0.022, 0.15], [0, 0.011, 0], 't2', { r: 0.008 }),
    box([0.1, 0.3, 0.1], [0, 0.17, 0], 't2', { r: 0.014 }),
    box([0.106, 0.02, 0.106], [0, 0.326, 0], 't1', { r: 0.008 }),
    ...[0, 90, -90].flatMap((a) => tip([0, a, 0], [0, 0, 0], [box([0.062, 0.25, 0.006], [0, 0.17, 0.05], 't1', { r: 0.002 }), ...[0.09, 0.17].flatMap((y) => facing([0, y, 0.054], slots(1, 0, [0, 0, 0])))])),
    ...facing([0, 0.25, 0.053], [box([0.034, 0.004, 0.022], [0, 0.001, 0], CHARCOAL, { r: 0.001 }), box([0.012, 0.004, 0.005], [-0.008, 0.003, -0.005], '#5fa3e0', { again: [{ n: 2, by: [0.016, 0, 0] }, { n: 2, by: [0, 0, 0.01] }] })]),
    rod(0.02, 0.008, [0, 0.339, 0], RED),
    bar(0.004, [0.03, 0.03, -0.07], [0.12, 0.006, -0.1], 't1'),
    bar(0.004, [0.12, 0.006, -0.1], [0.16, 0.01, -0.02], 't1'),
    ...plug([0.16, 0, 0.005], 't1', 180),
  ])),
  lead('extension-cube', 'Socket cube', 'extension lead desk multi gang adaptor usb', [0.209, 0.217, 0.091], { ...flex(1.5, 1.25), tints: [COLOUR] }, set([-0.056, 0, 0.03], [
    box([0.086, 0.086, 0.086], [0, 0.043, 0.03], 't1', { r: 0.01 }),
    ...ways(1, 0, [0, 0.086, 0.03]),
    ...facing([0, 0.043, 0.073], ways(1, 0, [0, 0, 0])),
    ...[90, -90].flatMap((a) => set([0, 0.043, 0.03], tip([0, a, 0], [0, 0, 0], facing([0, 0, 0.043], ways(1, 0, [0, 0, 0]))))),
    bar(0.004, [-0.004, 0.014, -0.01], [0.013, 0.005, -0.1], 't1'),
    ...loops(0.05, 0.004, [0.06, 0, -0.085], 't1'),
    bar(0.004, [0.111, 0.006, -0.09], [0.134, 0.012, -0.008], 't1'),
    ...plug([0.135, 0, 0.015], 't1', 180),
  ])),
  lead('reel-25', 'Cable reel, 25 m', 'extension lead drum 13a four socket', [0.316, 0.266, 0.352], { stands: 'floor', elec: { cls: 'I', fuse: 13, sort: 'lead', lead: { m: 25, csa: 1.5 } }, tints: [{ name: 'Cable', tone: ORANGE }] }, set([0, 0, -0.023], [
    ...reel(0.13, 0.12, 't1', IRON, [...facing([0, 0.03, 0], ways(2, 0.052, [0, 0, 0], FACE)), ...facing([0, -0.03, 0], ways(2, 0.052, [0, 0, 0], FACE)), ahead(0.008, 0.01, [0.068, 0, 0.004], RED)]),
    ...plug([0.09, 0, 0.13], RUBBER, 180),
    bar(0.005, [0.09, 0.012, 0.105], [0.1, 0.03, 0.05], 't1'),
  ])),
  lead('reel-110', 'Cable reel, 110 V, 25 m', 'extension lead drum site yellow 16a transformer', [0.336, 0.305, 0.372], { ...bare(25, 2.5), stands: 'floor' }, set([0, 0, -0.037], [
    ...reel(0.14, 0.13, YELLOW, IRON, [...round([-0.044, -0.005, 0], YELLOW, 0.028), ...round([0.044, -0.005, 0], YELLOW, 0.028)]),
    ahead(0.024, 0.07, [0.1, 0.026, 0.15], YELLOW),
    ahead(0.028, 0.02, [0.1, 0.028, 0.18], YELLOW),
    bar(0.006, [0.1, 0.026, 0.12], [0.115, 0.05, 0.05], YELLOW),
  ])),
  lead('reel-50', 'Cable reel, 50 m', 'extension lead drum 13a four socket heavy', [0.386, 0.321, 0.422], { stands: 'floor', elec: { cls: 'I', fuse: 13, sort: 'lead', lead: { m: 50, csa: 2.5 } }, tints: [{ name: 'Cable', tone: BLUE }] }, set([0, 0, -0.025], [
    ...reel(0.165, 0.17, 't1', IRON, [...facing([0, 0.036, 0], ways(2, 0.064, [0, 0, 0], FACE)), ...facing([0, -0.036, 0], ways(2, 0.064, [0, 0, 0], FACE)), ahead(0.009, 0.01, [0.086, 0, 0.004], RED)]),
    ...plug([0.11, 0, 0.16], RUBBER, 180),
    bar(0.006, [0.11, 0.012, 0.135], [0.12, 0.04, 0.075], 't1'),
  ])),
  lead('reel-cassette', 'Cable reel, 10 m, in a case', 'extension lead cassette drum small indoor two socket', [0.319, 0.131, 0.3], { stands: 'floor', elec: { cls: 'I', fuse: 13, sort: 'lead', lead: { m: 10, csa: 1.25 } }, tints: [{ name: 'Case', tone: RED }] }, set([-0.031, 0, -0.021], [
    ahead(0.122, 0.074, [0, 0.134, 0], 't1'),
    ahead(0.128, 0.02, [0, 0.134, 0], IRON),
    box([0.2, 0.03, 0.09], [0, 0.015, 0], IRON, { r: 0.008 }),
    box([0.16, 0.05, 0.05], [0, 0.04, 0], IRON, { r: 0.008 }),
    ahead(0.076, 0.01, [0, 0.134, 0.038], IRON),
    ...facing([0, 0.148, 0.042], ways(2, 0.054, [0, 0, 0], FACE)),
    ahead(0.009, 0.01, [0, 0.092, 0.045], '#ff8a3c', { glow: 0.5 }),
    ahead(0.012, 0.034, [0.07, 0.19, 0.052], BLACK),
    cut([...arc(0.07, 20, 160, 6, 0, 0.23), ...arc(0.05, 160, 20, 6, 0, 0.23)], 0.03, [0, 0, 0], IRON),
    bar(0.004, [0.1, 0.05, 0.01], [0.15, 0.006, 0.03], 't1'),
    ...plug([0.165, 0, 0.06], 't1', 180),
  ])),
  ...([[1500, 0.27, 0.19, 0.21, [-0.05, 0.05], 0.028, 1.5], [3300, 0.33, 0.215, 0.23, [-0.1, -0.015, 0.086], 0.03, 2.5]] as const).map(([va, w, h, d, at, q, csa]) =>
    lead(`transformer-${va}`, `Site transformer, 110 V, ${va / 1000} kVA`, 'tool yellow isolating step down building', [mm(w + 0.086), va > 2000 ? 0.296 : 0.272, mm(h + 0.101)], { stands: 'floor', elec: { cls: 'I', fuse: 13, watts: va, sort: 'portable', lead: { m: 2, csa } } }, set([-0.039, 0, va > 2000 ? -0.033 : -0.031], [
      box([w, h, d], [0, h / 2 + 0.02, 0], YELLOW, { r: 0.03 }),
      box([0.05, 0.03, d - 0.01], [-w / 3, 0.015, 0], IRON, { r: 0.006, ...row(2, (w * 2) / 3) }),
      ...at.flatMap((x, i) => round([x, h / 2 + 0.01, d / 2 - 0.005], YELLOW, i > 1 ? 0.037 : q)),
      box([w / 2, 0.034, 0.004], [-0.03, h - 0.014, d / 2], FACE, { r: 0.001 }),
      box([w / 2 - 0.03, 0.006, 0.004], [-0.03, h - 0.014, d / 2 + 0.002], SLOT),
      box([0.02, 0.022, 0.01], [w / 2 - 0.046, h - 0.014, d / 2 + 0.003], BLACK, { r: 0.003 }),
      box([0.006, 0.012, d - 0.07], [w / 2 + 0.001, 0.08, 0], '#8f7316', { again: [{ n: 2, by: [-w - 0.002, 0, 0] }, { n: 3, by: [0, 0.04, 0] }] }),
      box([0.03, 0.07, 0.03], [-w / 2 + 0.05, h + 0.05, 0], IRON, { r: 0.008, ...row(2, w - 0.1) }),
      across(0.016, w - 0.06, [0, h + 0.085, 0], IRON),
      bar(0.006, [w / 2 - 0.01, 0.07, 0.05], [w / 2 + 0.042, 0.02, 0.05], RUBBER),
      bar(0.006, [w / 2 + 0.042, 0.02, 0.05], [w / 2 + 0.056, 0.012, 0], RUBBER),
      ...plug([w / 2 + 0.056, 0, -0.03], RUBBER),
    ]))),
  lead('splitter-110', 'Splitter, 110 V, 4 way', 'box site yellow 16a 32a distribution junction transformer', [0.398, 0.328, 0.311], { ...bare(3, 4), stands: 'floor' }, set([0.045, 0, 0.035], [
    box([0.3, 0.22, 0.13], [0, 0.165, 0], YELLOW, { r: 0.016 }),
    // it stands on two skids, bent up out of tube, and is carried by the one across the top
    ...[-0.12, 0.12].flatMap((x) => [bar(0.009, [x, 0.009, -0.11], [x, 0.009, 0.11], IRON), bar(0.009, [x, 0.009, 0.02], [x, 0.3, -0.02], IRON)]),
    across(0.011, 0.258, [0, 0.3, -0.02], IRON),
    ...[-0.072, 0.072].flatMap((x) => [...round([x, 0.215, 0.062], YELLOW, 0.028), ...round([x, 0.12, 0.062], YELLOW, 0.028)]),
    across(0.032, 0.05, [-0.17, 0.14, 0], YELLOW),
    across(0.036, 0.016, [-0.195, 0.14, 0], YELLOW),
    bar(0.009, [-0.2, 0.14, 0], [-0.235, 0.06, -0.02], RUBBER),
    bar(0.009, [-0.235, 0.06, -0.02], [-0.225, 0.009, -0.09], RUBBER),
    hoop(0.09, 0.009, [-0.135, 0.009, -0.1], RUBBER),
    hoop(0.084, 0.009, [-0.138, 0.025, -0.097], RUBBER),
    box([0.006, 0.03, 0.05], [0.151, 0.2, 0], IRON),
  ])),
  lead('power-station', 'Power station, portable', 'battery bank generator camping inverter usb back-up', [0.326, 0.227, 0.279], { ...charger(300, 'I', true), tints: [{ name: 'Trim', tone: TEAL }] }, set([-0.001, 0, -0.003], [
    box([0.32, 0.21, 0.22], [0, 0.112, 0], CHARCOAL, { r: 0.026 }),
    box([0.03, 0.014, 0.18], [-0.11, 0.007, 0], RUBBER, { r: 0.004, ...row(2, 0.22) }),
    box([0.324, 0.02, 0.15], [0, 0.175, 0], 't1', { r: 0.006 }),
    box([0.034, 0.05, 0.04], [-0.12, 0.235, 0], IRON, { r: 0.01, ...row(2, 0.24) }),
    box([0.27, 0.026, 0.046], [0, 0.266, 0], IRON, { r: 0.012 }),
    box([0.1, 0.05, 0.004], [-0.085, 0.165, 0.111], '#10181d', { r: 0.001 }),
    box([0.046, 0.02, 0.003], [-0.1, 0.168, 0.114], '#a8f0cf', { glow: 0.8 }),
    box([0.007, 0.02, 0.003], [-0.066, 0.168, 0.114], '#59d07a', { glow: 0.8, ...row(3, 0.011) }),
    ...facing([0.075, 0.075, 0.11], ways(2, 0.054, [0, 0, 0], FACE)),
    box([0.014, 0.007, 0.004], [-0.13, 0.095, 0.111], '#3f8fd0', row(4, 0.024)),
    ahead(0.009, 0.008, [-0.125, 0.06, 0.112], IRON, row(3, 0.03)),
    ahead(0.012, 0.008, [0.04, 0.165, 0.113], LIGHT_GREY),
    box([0.07, 0.022, 0.006], [0.1, 0.165, 0.111], '#fff4d2', { r: 0.002, glow: 0.9 }),
    box([0.006, 0.1, 0.01], [0.161, 0.105, -0.05], IRON, row(5, 0, 0, 0.025)),
  ])),
  lead('timer-plug', 'Timer plug', 'time switch socket 24 hour lamp heater', [0.068, 0.054, 0.124], { ...plugged(), tints: [COLOUR] }, set([0, 0, -0.009], [
    box([0.068, 0.124, 0.036], [0, 0.062, 0], 't1', { r: 0.009 }),
    // it turns once a day, with a tooth for each half an hour
    ahead(0.03, 0.01, [0, 0.09, 0.021], LIGHT_GREY),
    cut(Array.from({ length: 32 }, (_, i): P2 => [(i % 2 ? 0.026 : 0.0295) * Math.cos((i * Math.PI) / 16), 0.09 + (i % 2 ? 0.026 : 0.0295) * Math.sin((i * Math.PI) / 16)]), 0.012, [0, 0, 0.024], '#5b7fae'),
    ahead(0.019, 0.004, [0, 0.09, 0.031], FACE),
    box([0.003, 0.016, 0.003], [0, 0.098, 0.034], RED),
    ...facing([0, 0.032, 0.018], ways(1, 0, [0, 0, 0])),
  ])),
  lead('rcd-adaptor', 'RCD plug adaptor', 'safety trip breaker garden 30ma', [0.066, 0.052, 0.124], { ...plugged() }, set([0, 0, -0.004], [
    box([0.066, 0.124, 0.044], [0, 0.062, 0], WHITE_GOODS, { r: 0.009 }),
    box([0.047, 0.05, 0.006], [0, 0.091, 0.022], '#c3cad0', { r: 0.002 }),
    box([0.018, 0.016, 0.008], [-0.012, 0.099, 0.026], '#2f7a4d', { r: 0.003 }),
    box([0.018, 0.016, 0.008], [0.012, 0.099, 0.026], '#e5b52a', { r: 0.003 }),
    box([0.016, 0.008, 0.005], [0, 0.077, 0.026], '#e3483a', { r: 0.001, glow: 0.4 }),
    ...facing([0, 0.034, 0.022], ways(1, 0, [0, 0, 0], WHITE_GOODS)),
  ])),
  lead('iec-lead', 'Kettle lead, IEC', 'c13 computer monitor mains cable power cord 10a', [0.19, 0.211, 0.045], flex(2, 1, 10, 'I', true), set([0.016, 0, 0.003], [
    ...loops(0.075, 0.004, [0, 0, -0.03], RUBBER),
    bar(0.004, [-0.075, 0.006, -0.02], [-0.085, 0.012, 0.05], RUBBER),
    ...plug([-0.085, 0, 0.076], RUBBER, 180),
    bar(0.004, [0.075, 0.006, -0.02], [0.06, 0.014, 0.03], RUBBER),
    bar(0.007, [0.06, 0.012, 0.03], [0.06, 0.012, 0.055], RUBBER),
    // the end that goes into the machine, with a corner off at each side
    cut([[-0.013, 0], [0.013, 0], [0.013, 0.014], [0.008, 0.02], [-0.008, 0.02], [-0.013, 0.014]], 0.036, [0.06, 0.001, 0.07], RUBBER),
    box([0.002, 0.005, 0.004], [0.052, 0.009, 0.088], CHROME, row(3, 0.008)),
  ])),
  lead('fig8-lead', 'Figure of eight lead', '8 c7 radio shaver games console mains cable 2 pin 3a', [0.159, 0.179, 0.045], flex(1.8, 0.75, 3, 'II', true), set([0.016, 0, 0.003], [
    ...loops(0.06, 0.003, [0, 0, -0.03], RUBBER),
    bar(0.003, [-0.06, 0.005, -0.02], [-0.07, 0.012, 0.035], RUBBER),
    ...plug([-0.07, 0, 0.06], RUBBER, 180),
    bar(0.003, [0.06, 0.005, -0.02], [0.045, 0.01, 0.03], RUBBER),
    // two round holes side by side, and the waist between them, are what it goes by
    cut([...arc(0.008, 50, 310, 6, -0.006, 0.008), ...arc(0.008, -130, 130, 6, 0.006, 0.008)], 0.032, [0.045, 0, 0.045], RUBBER),
    box([0.004, 0.004, 0.004], [0.039, 0.008, 0.061], CHROME, row(2, 0.012)),
  ])),
  lead('cloverleaf-lead', 'Cloverleaf lead', 'c5 laptop mains cable power 3 pin', [0.16, 0.18, 0.045], flex(1.8, 0.75, 5, 'I', true), set([0.016, 0, 0.004], [
    ...loops(0.06, 0.004, [0, 0, -0.03], RUBBER),
    bar(0.004, [-0.06, 0.006, -0.02], [-0.07, 0.012, 0.035], RUBBER),
    ...plug([-0.07, 0, 0.06], RUBBER, 180),
    bar(0.004, [0.06, 0.006, -0.02], [0.045, 0.012, 0.03], RUBBER),
    ahead(0.009, 0.034, [0.037, 0.009, 0.046], RUBBER, row(2, 0.016)),
    ahead(0.009, 0.034, [0.045, 0.022, 0.046], RUBBER),
    box([0.004, 0.004, 0.002], [0.037, 0.009, 0.064], CHROME, row(2, 0.016)),
    box([0.004, 0.004, 0.002], [0.045, 0.022, 0.064], CHROME),
  ])),
  lead('hookup-16a', 'Hook-up lead, 16 A, 10 m', 'caravan camping motorhome boat blue extension electric', [0.314, 0.446, 0.076], { ...bare(10, 2.5), stands: 'floor' }, set([0, 0, -0.036], [
    ...[0, 1, 2].map((i) => hoop(mm(0.15 - (i % 2) * 0.012), 0.007, [mm((i % 2) * 0.01), mm(0.007 + i * 0.013), mm(-0.03 + (i % 2) * 0.006)], ORANGE)),
    bar(0.007, [-0.15, 0.012, -0.02], [-0.11, 0.026, 0.13], ORANGE),
    bar(0.007, [0.15, 0.03, -0.02], [0.11, 0.026, 0.13], ORANGE),
    ...end([-0.11, 0, 0.17], BLUE),
    ...end([0.11, 0, 0.17], BLUE, true),
  ])),
  lead('lead-110', 'Extension lead, 110 V, 14 m', 'site yellow 16a arctic cable tool transformer', [0.312, 0.445, 0.076], { ...bare(14, 1.5), stands: 'floor' }, set([0, 0, -0.037], [
    ...[0, 1, 2].map((i) => hoop(mm(0.15 - (i % 2) * 0.012), 0.006, [mm((i % 2) * 0.01), mm(0.006 + i * 0.011), mm(-0.03 + (i % 2) * 0.006)], '#efc93c')),
    bar(0.006, [-0.15, 0.01, -0.02], [-0.11, 0.026, 0.13], '#efc93c'),
    bar(0.006, [0.15, 0.026, -0.02], [0.11, 0.026, 0.13], '#efc93c'),
    ...end([-0.11, 0, 0.17], YELLOW),
    ...end([0.11, 0, 0.17], YELLOW, true),
  ])),
  lead('travel-adaptor', 'Travel adaptor', 'world plug holiday abroad visitor europe america', [0.062, 0.082, 0.061], { stands: 'top', elec: { cls: 'II', fuse: 13, sort: 'lead' }, tints: [{ name: 'Colour', tone: CHARCOAL }] }, set([0, 0, 0.008], [
    box([0.062, 0.056, 0.056], [0, 0.028, 0], 't1', { r: 0.006 }),
    box([0.048, 0.043, 0.004], [0, 0.028, 0.028], LIGHT_GREY, { r: 0.002 }),
    // the holes take the pins of every country
    ahead(0.004, 0.004, [-0.01, 0.03, 0.031], SLOT, row(2, 0.02)),
    box([0.004, 0.009, 0.004], [-0.016, 0.03, 0.031], SLOT, row(2, 0.032)),
    box([0.004, 0.01, 0.004], [0, 0.042, 0.031], SLOT),
    box([0.009, 0.004, 0.004], [-0.011, 0.018, 0.031], SLOT, row(2, 0.022)),
    box([0.013, 0.005, 0.004], [0, 0.01, 0.031], '#5fa3e0'),
    ...set([0, 0.028, -0.028], tip([90, 180, 0], [0, 0, 0], pins([0, 0, 0]))),
    box([0.01, 0.006, 0.016], [-0.016, 0.058, 0], '#5fa3e0', { r: 0.002 }),
    box([0.01, 0.006, 0.016], [0, 0.058, -0.006], '#d97b3c', { r: 0.002 }),
    box([0.01, 0.006, 0.016], [0.016, 0.058, 0.004], '#6fa65a', { r: 0.002 }),
  ])),
  lead('smart-plug', 'Smart plug', 'wifi app remote control socket automatic', [0.063, 0.049, 0.09], { ...plugged(2), tints: [COLOUR] }, set([-0.001, 0, -0.003], [
    box([0.06, 0.09, 0.044], [0, 0.045, 0], 't1', { r: 0.009 }),
    ...facing([0, 0.04, 0.022], ways(1, 0, [0, 0, 0])),
    box([0.024, 0.004, 0.005], [0, 0.073, 0.021], '#4aa8ff', { r: 0.001, glow: 1 }),
    box([0.005, 0.014, 0.012], [0.03, 0.055, 0.002], LIGHT_GREY, { r: 0.002 }),
  ])),
  lead('adaptor-3', 'Socket adaptor, three way', 'plug block multi splitter gang', [0.072, 0.067, 0.096], plugged(0, 'lead'), set([0, 0, -0.002], [
    box([0.062, 0.096, 0.062], [0, 0.048, 0], WHITE_GOODS, { r: 0.008 }),
    ...facing([0, 0.046, 0.031], ways(1, 0, [0, 0, 0], WHITE_GOODS)),
    ...[90, -90].flatMap((a) => set([0, 0.046, 0], tip([0, a, 0], [0, 0, 0], facing([0, 0, 0.031], ways(1, 0, [0, 0, 0], WHITE_GOODS))))),
    box([0.012, 0.006, 0.004], [0, 0.08, 0.031], '#ff8a3c', { r: 0.001, glow: 0.8 }),
  ])),
  lead('phone-charger', 'Phone charger', 'mobile usb cable plug fast type c', [0.199, 0.179, 0.055], charger(20), set([0.002, 0, -0.003], [
    box([0.05, 0.034, 0.06], [-0.075, 0.017, 0.05], WHITE_GOODS, { r: 0.008 }),
    ...pins([-0.075, 0.034, 0.05]),
    ...loops(0.04, 0.002, [-0.06, 0, -0.045], WHITE_GOODS),
    bar(0.002, [-0.08, 0.012, 0.02], [-0.085, 0.004, -0.015], WHITE_GOODS),
    bar(0.002, [-0.022, 0.004, -0.04], [0.06, 0.006, -0.07], WHITE_GOODS),
    box([0.01, 0.006, 0.016], [0.06, 0.005, -0.068], WHITE_GOODS, { r: 0.002 }),
    box([0.074, 0.01, 0.152], [0.06, 0.005, 0.016], BLACK, { r: 0.004 }),
    box([0.067, 0.004, 0.14], [0.06, 0.01, 0.016], '#2f6d9e', { r: 0.001, glow: 0.4 }),
    box([0.03, 0.004, 0.01], [0.06, 0.012, -0.02], '#e6f4ff', { glow: 0.8 }),
    box([0.034, 0.004, 0.016], [0.06, 0.012, 0.02], '#59d07a', { glow: 0.8, r: 0.002 }),
    box([0.011, 0.004, 0.011], [0.036, 0.012, 0.072], '#d8e6ee', { r: 0.002, glow: 0.5, ...row(4, 0.016) }),
  ])),
  lead('laptop-charger', 'Laptop charger', 'power supply brick adaptor notebook computer', [0.309, 0.199, 0.045], charger(65, 'II', true), set([0.002, 0, 0.013], [
    box([0.052, 0.03, 0.125], [0, 0.015, 0.02], IRON, { r: 0.007 }),
    box([0.034, 0.003, 0.06], [0, 0.031, 0.03], '#c9ced2'),
    box([0.004, 0.003, 0.004], [0.014, 0.031, -0.024], '#59d07a', { glow: 1 }),
    ...loops(0.05, 0.003, [-0.1, 0, -0.06], RUBBER),
    bar(0.004, [0, 0.014, -0.04], [-0.05, 0.006, -0.06], RUBBER),
    bar(0.004, [-0.15, 0.006, -0.05], [-0.13, 0.012, 0.02], RUBBER),
    ...plug([-0.13, 0, 0.045], RUBBER, 180),
    ...loops(0.05, 0.002, [0.1, 0, -0.04], RUBBER),
    bar(0.002, [0, 0.012, 0.08], [0.06, 0.004, 0.06], RUBBER),
    bar(0.002, [0.06, 0.004, 0.06], [0.08, 0.004, 0.008], RUBBER),
    bar(0.002, [0.15, 0.004, -0.03], [0.14, 0.006, 0.05], RUBBER),
    ahead(0.005, 0.03, [0.14, 0.006, 0.06], RUBBER),
    ahead(0.003, 0.012, [0.14, 0.006, 0.08], CHROME),
  ])),
  lead('camera-charger', 'Camera charger', 'battery photo cradle', [0.283, 0.196, 0.101], charger(15), set([-0.013, 0, 0.028], [
    // the camera is beside it, with its battery out
    box([0.13, 0.078, 0.052], [-0.06, 0.039, -0.02], IRON, { r: 0.01 }),
    box([0.034, 0.074, 0.07], [-0.112, 0.038, -0.014], IRON, { r: 0.013 }),
    box([0.05, 0.026, 0.05], [-0.05, 0.088, -0.022], IRON, { r: 0.01 }),
    ahead(0.034, 0.05, [-0.046, 0.04, 0.026], CHARCOAL),
    ahead(0.036, 0.016, [-0.046, 0.04, 0.034], RUBBER),
    ahead(0.026, 0.004, [-0.046, 0.04, 0.052], '#27424f'),
    ahead(0.012, 0.004, [-0.046, 0.04, 0.055], '#5d8fa3'),
    rod(0.007, 0.008, [-0.112, 0.082, 0.004], CHROME),
    rod(0.011, 0.01, [-0.01, 0.083, -0.02], CHARCOAL),
    box([0.066, 0.022, 0.1], [0.085, 0.011, 0.02], IRON, { r: 0.006 }),
    box([0.044, 0.016, 0.062], [0.085, 0.024, 0.012], '#59636b', { r: 0.003 }),
    box([0.03, 0.003, 0.034], [0.085, 0.033, 0.014], '#d8dde0'),
    box([0.006, 0.003, 0.004], [0.085, 0.023, 0.06], '#ff5a4a', { glow: 1 }),
    bar(0.003, [0.085, 0.01, -0.03], [0.07, 0.005, -0.08], RUBBER),
    bar(0.003, [0.07, 0.005, -0.08], [0.1, 0.01, -0.1], RUBBER),
    ...plug([0.128, 0, -0.1], RUBBER, -90),
  ])),
  lead('tool-battery-charger', 'Tool battery charger', 'cordless drill power pack fast charging lithium', [0.279, 0.204, 0.124], { ...charger(150), tints: [{ name: 'Case', tone: ORANGE }] }, set([0.005, 0, 0.012], [
    cut([[-0.08, 0], [0.09, 0], [0.09, 0.03], [0.06, 0.05], [-0.07, 0.062], [-0.08, 0.055]], 0.15, [-0.07, 0, 0], IRON, { turn: [0, -90, 0] }),
    ...battery([-0.07, 0.055, -0.01]),
    box([0.01, 0.004, 0.006], [-0.025, 0.044, 0.074], '#59d07a', { glow: 1, turn: [30, 0, 0] }),
    box([0.01, 0.004, 0.006], [-0.01, 0.044, 0.074], '#e3483a', { turn: [30, 0, 0] }),
    box([0.004, 0.028, 0.08], [0.006, 0.026, -0.01], RUBBER),
    ...battery([0.085, 0, 0.02]),
    bar(0.004, [-0.07, 0.02, -0.08], [0.02, 0.005, -0.1], RUBBER),
    bar(0.004, [0.02, 0.005, -0.1], [0.08, 0.01, -0.09], RUBBER),
    ...plug([0.108, 0, -0.088], RUBBER, -90),
  ])),
  lead('ebike-charger', 'E-bike charger, with the battery', 'electric bicycle cycle lithium 36v pack', [0.416, 0.282, 0.085], charger(150, 'II', true), set([0.011, 0, 0.013], [
    // the battery comes off the frame, and is as long as a forearm
    box([0.36, 0.08, 0.085], [0, 0.04, 0.08], IRON, { r: 0.018 }),
    box([0.3, 0.012, 0.06], [-0.01, 0.079, 0.08], CHARCOAL, { r: 0.005 }),
    box([0.03, 0.05, 0.076], [0.182, 0.042, 0.08], CHARCOAL, { r: 0.012 }),
    ahead(0.012, 0.008, [0.13, 0.045, 0.124], CHROME),
    box([0.01, 0.01, 0.004], [-0.13, 0.05, 0.123], '#59d07a', { glow: 1, r: 0.002, ...row(4, 0.017) }),
    box([0.12, 0.014, 0.004], [0.02, 0.05, 0.123], '#4f8fc0', { r: 0.001 }),
    box([0.17, 0.05, 0.085], [-0.06, 0.025, -0.07], '#50565c', { r: 0.008 }),
    box([0.007, 0.004, 0.06], [-0.12, 0.05, -0.07], RUBBER, row(6, 0.02)),
    box([0.008, 0.004, 0.008], [0.012, 0.05, -0.045], '#ff5a4a', { glow: 1 }),
    bar(0.004, [-0.14, 0.02, -0.07], [-0.2, 0.006, -0.02], RUBBER),
    bar(0.004, [-0.2, 0.006, -0.02], [-0.215, 0.03, 0.08], RUBBER),
    across(0.011, 0.04, [-0.195, 0.036, 0.08], RUBBER),
    bar(0.004, [0.02, 0.02, -0.07], [0.09, 0.006, -0.06], RUBBER),
    ...loops(0.045, 0.004, [0.09, 0, -0.105], RUBBER),
    bar(0.004, [0.135, 0.006, -0.1], [0.16, 0.012, -0.06], RUBBER),
    ...plug([0.165, 0, -0.03], RUBBER, 180),
  ])),
  lead('escooter-charger', 'E-scooter charger', 'electric battery lithium brick', [0.253, 0.244, 0.045], charger(70, 'II', true), set([-0.013, 0, -0.004], [
    box([0.13, 0.036, 0.062], [0, 0.018, 0.03], IRON, { r: 0.006 }),
    box([0.08, 0.004, 0.04], [-0.01, 0.036, 0.03], '#d9dcdd'),
    box([0.05, 0.004, 0.006], [-0.018, 0.038, 0.022], SLOT, row(2, 0, 0, 0.014)),
    box([0.007, 0.004, 0.007], [0.048, 0.036, 0.03], '#ff5a4a', { glow: 1 }),
    ...loops(0.05, 0.003, [-0.06, 0, -0.065], RUBBER),
    bar(0.003, [-0.062, 0.014, 0.034], [-0.109, 0.004, -0.055], RUBBER),
    bar(0.003, [-0.012, 0.005, -0.08], [0.042, 0.012, -0.07], RUBBER),
    ...plug([0.066, 0, -0.07], RUBBER, -90),
    bar(0.003, [0.06, 0.016, 0.03], [0.11, 0.005, 0.02], RUBBER),
    bar(0.003, [0.11, 0.005, 0.02], [0.13, 0.008, 0.07], RUBBER),
    // three pins in a round shell
    ahead(0.01, 0.05, [0.13, 0.01, 0.09], '#3b3f45'),
    ahead(0.008, 0.016, [0.13, 0.01, 0.118], CHROME),
  ])),
  lead('car-charger-13a', 'Electric car charger, with a 13 A plug', 'ev lead granny cable portable type 2 vehicle', [0.369, 0.512, 0.084], { ...charger(2300, 'I'), stands: 'floor' }, set([-0.007, 0, -0.028], [
    ...[0, 1].map((i) => hoop(mm(0.17 - (i % 2) * 0.014), 0.008, [mm((i % 2) * 0.012), mm(0.008 + i * 0.015), mm(-0.05 + (i % 2) * 0.006)], '#39748a')),
    // the box between has the electronics in it, and lights that say what it is doing
    box([0.09, 0.05, 0.2], [-0.13, 0.025, 0.15], IRON, { r: 0.012 }),
    box([0.066, 0.004, 0.12], [-0.13, 0.05, 0.15], '#dfe5e8', { r: 0.001 }),
    rod(0.008, 0.004, [-0.13, 0.052, 0.11], '#59d07a', { glow: 1 }),
    rod(0.008, 0.004, [-0.13, 0.052, 0.14], '#4aa8ff', { glow: 1 }),
    rod(0.008, 0.004, [-0.13, 0.052, 0.17], '#b9c0c4'),
    bar(0.008, [-0.165, 0.01, -0.02], [-0.13, 0.025, 0.06], '#39748a'),
    bar(0.005, [-0.13, 0.02, 0.24], [-0.1, 0.006, 0.28], RUBBER),
    bar(0.005, [-0.1, 0.006, 0.28], [-0.05, 0.012, 0.25], RUBBER),
    ...plug([-0.026, 0, 0.24], RUBBER, -100),
    // what goes into the car
    bar(0.008, [0.168, 0.03, -0.02], [0.13, 0.03, 0.06], '#39748a'),
    ...tip([0, 12, 0], [0.13, 0, 0.1], [
      bar(0.016, [0.13, 0.032, 0.05], [0.13, 0.034, 0.1], IRON, { top: 0.02 }),
      bar(0.021, [0.13, 0.034, 0.09], [0.13, 0.055, 0.19], IRON),
      box([0.026, 0.016, 0.03], [0.13, 0.076, 0.17], '#39748a', { r: 0.006 }),
      ahead(0.034, 0.05, [0.13, 0.045, 0.21], IRON),
      ahead(0.028, 0.03, [0.13, 0.045, 0.245], '#e6e9ea'),
      ahead(0.024, 0.004, [0.13, 0.045, 0.26], SLOT),
      ...[[-0.009, 0.01], [0.009, 0.01], [0, 0], [-0.009, -0.012], [0.009, -0.012]].map(([a, b]) => box([0.006, 0.006, 0.004], [0.13 + a, 0.045 + b, 0.263], CHROME)),
    ]),
  ])),
  lead('aa-charger', 'Battery charger, AA', 'rechargeable aaa cells torch remote four bay', [0.166, 0.098, 0.045], charger(10), set([0.033, 0, 0.004], [
    box([0.1, 0.022, 0.09], [0, 0.011, 0], IRON, { r: 0.006 }),
    box([0.082, 0.004, 0.058], [0, 0.022, -0.008], '#50565c'),
    ahead(0.007, 0.046, [-0.03, 0.027, -0.006], GREEN, row(4, 0.02)),
    ahead(0.009, 0.012, [-0.03, 0.027, 0.012], '#d8dcde', row(4, 0.02)),
    ahead(0.003, 0.004, [-0.03, 0.027, -0.031], CHROME, row(4, 0.02)),
    box([0.006, 0.003, 0.004], [-0.03, 0.023, 0.035], '#59d07a', { glow: 1, ...row(3, 0.02) }),
    box([0.006, 0.003, 0.004], [0.03, 0.023, 0.035], '#ff5a4a', { glow: 1 }),
    bar(0.003, [-0.04, 0.01, -0.04], [-0.08, 0.004, -0.05], RUBBER),
    bar(0.003, [-0.08, 0.004, -0.05], [-0.09, 0.01, -0.01], RUBBER),
    ...plug([-0.09, 0, 0.015], RUBBER, 180),
  ])),
  lead('radio-charger', 'Two-way radio charger, 6 way', 'walkie talkie handset security site event rack', [0.43, 0.167, 0.206], charger(60), set([0, 0, -0.003], [
    cut([[-0.08, 0], [0.085, 0], [0.085, 0.025], [0.055, 0.05], [-0.08, 0.062]], 0.43, [0, 0, 0], IRON, { turn: [0, -90, 0] }),
    // the radios stand in it leaning back a little
    ...tip([-8, 0, 0], [0, 0.05, 0], [
      box([0.05, 0.1, 0.034], [-0.175, 0.09, 0], '#2a2c30', { r: 0.007, ...row(6, 0.07) }),
      box([0.034, 0.03, 0.004], [-0.175, 0.104, 0.017], '#63686d', { r: 0.001, ...row(6, 0.07) }),
      box([0.028, 0.014, 0.004], [-0.175, 0.128, 0.017], '#b8d9c4', { glow: 0.3, ...row(6, 0.07) }),
      box([0.01, 0.07, 0.01], [-0.19, 0.172, 0], RUBBER, { r: 0.004, ...row(6, 0.07) }),
      box([0.016, 0.014, 0.016], [-0.166, 0.146, 0], ORANGE, { r: 0.005, ...row(6, 0.07) }),
    ]),
    box([0.01, 0.006, 0.004], [-0.175, 0.026, 0.085], '#59d07a', { glow: 1, ...row(4, 0.07) }),
    box([0.01, 0.006, 0.004], [0.105, 0.026, 0.085], '#ff5a4a', { glow: 1, ...row(2, 0.07) }),
  ])),
  lead('charging-stand', 'Charging stand, wireless', 'phone watch earbuds pad bedside desk', [0.19, 0.104, 0.167], { ...charger(20), tints: [{ name: 'Colour', tone: '#3b3f45' }] }, set([0, 0, 0.002], [
    box([0.19, 0.014, 0.1], [0, 0.007, 0], 't1', { r: 0.006 }),
    ...tip([-18, 0, 0], [0, 0.014, 0], [
      box([0.05, 0.12, 0.012], [-0.045, 0.07, -0.01], 't1', { r: 0.004 }),
      box([0.076, 0.014, 0.024], [-0.045, 0.019, 0], 't1', { r: 0.004 }),
      box([0.074, 0.15, 0.009], [-0.045, 0.1, 0], BLACK, { r: 0.004 }),
      box([0.067, 0.14, 0.004], [-0.045, 0.1, 0.005], '#2a3f63', { r: 0.001, glow: 0.35 }),
      box([0.044, 0.018, 0.004], [-0.045, 0.135, 0.007], '#e6f0ff', { glow: 0.8 }),
      box([0.02, 0.01, 0.004], [-0.045, 0.06, 0.007], '#59d07a', { glow: 0.8, r: 0.002 }),
    ]),
    rod(0.012, 0.07, [0.05, 0.045, -0.02], 't1'),
    ...tip([-30, 0, 0], [0.05, 0.085, -0.01], [box([0.038, 0.044, 0.01], [0.05, 0.088, 0], BLACK, { r: 0.004 }), box([0.03, 0.036, 0.004], [0.05, 0.088, 0.006], '#e0763a', { r: 0.001, glow: 0.5 }), box([0.026, 0.05, 0.006], [0.05, 0.128, -0.012], '#8b9096', { r: 0.002, turn: [-24, 0, 0] }), box([0.026, 0.05, 0.006], [0.05, 0.05, -0.012], '#8b9096', { r: 0.002, turn: [24, 0, 0] })]),
    box([0.05, 0.022, 0.036], [0.056, 0.025, 0.026], '#f1f2f1', { r: 0.01 }),
  ])),
  lead('rack-strip', 'Socket strip, for a rack', 'pdu server cabinet comms data power distribution 19 inch', [0.483, 0.049, 0.046], flex(3, 1.5), set([0, 0.001, -0.003], [
    box([0.44, 0.044, 0.044], [0, 0.022, 0], IRON, { r: 0.003 }),
    box([0.483, 0.044, 0.004], [0, 0.022, 0.014], IRON),
    ...facing([-0.03, 0.022, 0.022], ways(6, 0.056, [0, 0, 0], '#3b3f45')),
    box([0.022, 0.03, 0.006], [0.165, 0.022, 0.022], RED, { r: 0.002, glow: 0.4 }),
    box([0.008, 0.008, 0.004], [0.198, 0.022, 0.022], '#59d07a', { glow: 1 }),
    box([0.008, 0.006, 0.004], [-0.232, 0.01, 0.016], CHROME, { again: [{ n: 2, by: [0.464, 0, 0] }, { n: 2, by: [0, 0.024, 0] }] }),
  ])),
  lead('outdoor-box', 'Weatherproof box, with a lead in it', 'outdoor garden extension socket rain waterproof', [0.376, 0.502, 0.328], { stands: 'floor', elec: { cls: 'I', fuse: 13, sort: 'lead', lead: { m: 10, csa: 1.5 } }, tints: [{ name: 'Box', tone: '#6d7a6c' }] }, set([0, 0, -0.034], [
    box([0.36, 0.012, 0.2], [0, 0.006, 0], 't1'),
    box([0.36, 0.1, 0.012], [0, 0.05, 0.1], 't1', { r: 0.004, ...row(2, 0, 0, -0.2) }),
    box([0.012, 0.1, 0.2], [-0.178, 0.05, 0], 't1', { r: 0.004, ...row(2, 0.356) }),
    // what is in it: four places, two of them taken
    box([0.27, 0.034, 0.06], [0, 0.03, 0], WHITE_GOODS, { r: 0.007 }),
    ...ways(2, NEXT, [NEXT, 0.047, 0], WHITE_GOODS),
    box([0.048, 0.03, 0.048], [-NEXT / 2, 0.061, 0], BLACK, { r: 0.008, ...row(2, -NEXT) }),
    bar(0.004, [-NEXT / 2, 0.06, 0.018], [-NEXT / 2 - 0.01, 0.014, 0.084], RUBBER, row(2, -NEXT)),
    // its own lead goes out at the front, through a rubber ring, and lies before it with its plug
    bar(0.005, [0.128, 0.03, 0.01], [0.12, 0.044, 0.1], ORANGE),
    ahead(0.01, 0.012, [0.12, 0.044, 0.108], RUBBER),
    bar(0.005, [0.12, 0.044, 0.108], [0.099, 0.006, 0.2], ORANGE),
    ...loops(0.07, 0.005, [0.03, 0, 0.21], ORANGE),
    bar(0.005, [-0.005, 0.008, 0.149], [-0.062, 0.012, 0.158], ORANGE),
    ...plug([-0.082, 0, 0.16], BLACK, 90),
    // the lid is open
    across(0.005, 0.32, [0, 0.099, -0.106], 't1'),
    ...tip([-105, 0, 0], [0, 0.1, -0.106], [box([0.376, 0.012, 0.224], [0, 0.15, 0.004], 't1', { r: 0.004 }), box([0.376, 0.05, 0.01], [0, 0.125, 0.111], 't1', row(2, 0, 0, -0.214)), box([0.01, 0.05, 0.21], [-0.183, 0.125, 0.004], 't1', row(2, 0.366)), box([0.05, 0.04, 0.014], [-0.1, 0.112, 0.122], IRON, { r: 0.004, ...row(2, 0.2) })]),
  ])),
  lead('bench-supply', 'Power supply, for a bench', 'variable dc lab laboratory electronics school volts amps test', [0.134, 0.26, 0.186], charger(150, 'I'), set([0, 0, -0.01], [
    box([0.13, 0.15, 0.24], [0, 0.085, 0], '#cfd3d3', { r: 0.006 }),
    box([0.116, 0.136, 0.006], [0, 0.085, 0.12], IRON, { r: 0.002 }),
    box([0.096, 0.026, 0.004], [0, 0.134, 0.123], '#1a1010', row(2, 0, -0.032)),
    ...[['#ff5a4a', 0.134], ['#59d07a', 0.102]].flatMap(([c, y]) => [box([0.009, 0.017, 0.003], [-0.026, y as number, 0.126], c as string, { glow: 1, ...row(4, 0.017) })]),
    ahead(0.012, 0.018, [-0.034, 0.066, 0.13], '#8b9096', row(2, 0.034)),
    ahead(0.008, 0.012, [0.034, 0.066, 0.128], '#8b9096'),
    ahead(0.008, 0.02, [-0.034, 0.036, 0.13], RED),
    ahead(0.008, 0.02, [0, 0.036, 0.13], '#6fa65a'),
    ahead(0.008, 0.02, [0.034, 0.036, 0.13], BLACK),
    box([0.004, 0.006, 0.12], [0.065, 0.07, -0.02], SLOT, { again: [{ n: 2, by: [-0.13, 0, 0] }, { n: 3, by: [0, 0.02, 0] }] }),
    box([0.016, 0.02, 0.03], [0, 0.166, 0.07], IRON, row(2, 0, 0, -0.14)),
    box([0.02, 0.012, 0.18], [0, 0.18, 0], IRON, { r: 0.005 }),
    box([0.02, 0.01, 0.02], [-0.045, 0.005, 0.09], RUBBER, four(0.09, -0.18)),
  ])),
  lead('e-scooter', 'E-scooter, on charge', 'electric kick battery folding commuter', [0.481, 1.12, 1.138], { stands: 'floor', elec: { cls: 'II', fuse: 3, watts: 70, sort: 'portable', lead: { detachable: true } }, tints: [{ name: 'Trim', tone: ORANGE }] }, set([-0.006, 0, 0.03], [
    across(0.11, 0.05, [0, 0.11, 0.42], RUBBER, row(2, 0, 0, -0.88)),
    across(0.06, 0.056, [0, 0.11, 0.42], '#565b60', row(2, 0, 0, -0.88)),
    box([0.16, 0.06, 0.62], [0, 0.15, -0.06], IRON, { r: 0.014 }),
    box([0.14, 0.006, 0.52], [0, 0.182, -0.06], RUBBER),
    box([0.166, 0.012, 0.5], [0, 0.15, -0.06], 't1', { r: 0.004 }),
    box([0.03, 0.04, 0.2], [-0.05, 0.13, -0.42], IRON, { r: 0.008, ...row(2, 0.1) }),
    cut([...arc(0.135, 15, 165, 6, -0.46, 0.11), ...arc(0.123, 165, 15, 6, -0.46, 0.11)], 0.07, [0, 0, 0], IRON, { turn: [0, -90, 0] }),
    cut([...arc(0.135, 60, 150, 5, 0.42, 0.11), ...arc(0.125, 150, 60, 5, 0.42, 0.11)], 0.07, [0, 0, 0], IRON, { turn: [0, -90, 0] }),
    box([0.03, 0.13, 0.034], [-0.043, 0.17, 0.41], IRON, { r: 0.008, turn: [-14, 0, 0], ...row(2, 0.086) }),
    bar(0.03, [0, 0.17, 0.24], [0, 0.27, 0.36], IRON),
    bar(0.027, [0, 0.2, 0.4], [0, 1.08, 0.24], IRON),
    bar(0.03, [0, 0.3, 0.382], [0, 0.36, 0.371], 't1'),
    across(0.014, 0.42, [0, 1.09, 0.236], IRON),
    across(0.019, 0.11, [-0.18, 1.09, 0.236], RUBBER, row(2, 0.36)),
    ...tip([-50, 0, 0], [0, 1.1, 0.23], [box([0.07, 0.09, 0.024], [0, 1.11, 0.23], IRON, { r: 0.01 }), box([0.044, 0.05, 0.004], [0, 1.115, 0.243], '#a8e6ff', { glow: 0.7 })]),
    ahead(0.024, 0.05, [0, 1.0, 0.285], IRON),
    ahead(0.02, 0.004, [0, 1.0, 0.311], '#fff4d2', { glow: 1 }),
    box([0.05, 0.02, 0.012], [0, 0.176, -0.576], RED, { r: 0.004, glow: 0.5, turn: [28, 0, 0] }),
    ...[-1, 1].map((k) => bar(0.006, [k * 0.07, 1.085, 0.246], [k * 0.16, 1.068, 0.286], CHROME)),
    bar(0.009, [-0.07, 0.13, -0.2], [-0.13, 0.009, -0.24], CHROME),
    // its charger is on the floor beside it
    box([0.06, 0.034, 0.12], [0.2, 0.017, -0.2], '#3b3f45', { r: 0.006 }),
    box([0.007, 0.004, 0.007], [0.2, 0.034, -0.16], '#ff5a4a', { glow: 1 }),
    bar(0.004, [0.2, 0.014, -0.14], [0.16, 0.006, -0.04], RUBBER),
    bar(0.004, [0.16, 0.006, -0.04], [0.075, 0.14, 0.02], RUBBER),
    bar(0.004, [0.2, 0.014, -0.26], [0.22, 0.012, -0.35], RUBBER),
    ...plug([0.22, 0, -0.375], RUBBER, 0),
  ])),
  lead('e-bike', 'E-bike, on charge', 'electric bicycle battery cycle commuter pedal assist', [0.647, 1.753, 1.059], { stands: 'floor', elec: { cls: 'II', fuse: 3, watts: 150, sort: 'portable', lead: { detachable: true } }, tints: [{ name: 'Frame', tone: '#5c7f86' }], above: BIKE }, set([-0.001, 0, -0.023], [
    ...[0.56, -0.5].flatMap((z) => [
      hoop(0.32, 0.02, [0, 0.34, z], RUBBER, { turn: [0, 0, 90] }),
      ...[0, 60, 120].map((a) => box([0.004, 0.006, 0.61], [0, 0.34, z], CHROME, a ? { turn: [a, 0, 0] } : {})),
      across(z > 0 ? 0.022 : 0.034, 0.1, [0, 0.34, z], IRON),
      cut([...arc(0.365, z > 0 ? 35 : 10, z > 0 ? 150 : 165, 6, z, 0.34), ...arc(0.357, z > 0 ? 150 : 165, z > 0 ? 35 : 10, 6, z, 0.34)], 0.05, [0, 0, 0], IRON, { turn: [0, -90, 0] }),
    ]),
    // the frame, and the battery that is let into the fat tube of it
    bar(0.032, [0, 0.29, -0.06], [0, 0.74, 0.345], 't1'),
    bar(0.045, [0, 0.4, 0.045], [0, 0.63, 0.252], IRON),
    bar(0.019, [0, 0.29, -0.06], [0, 0.8, -0.21], 't1'),
    bar(0.02, [0, 0.66, -0.17], [0, 0.8, 0.325], 't1'),
    bar(0.026, [0, 0.7, 0.355], [0, 0.88, 0.3], 't1'),
    ...[-1, 1].flatMap((k) => [bar(0.011, [k * 0.05, 0.34, -0.5], [k * 0.02, 0.68, -0.175], 't1'), bar(0.012, [k * 0.05, 0.34, -0.5], [k * 0.04, 0.29, -0.07], 't1'), bar(0.015, [k * 0.055, 0.34, 0.56], [k * 0.045, 0.72, 0.375], IRON)]),
    box([0.12, 0.03, 0.05], [0, 0.715, 0.375], IRON, { r: 0.01, turn: [24, 0, 0] }),
    bar(0.01, [0, 0.66, 0.406], [0, 0.71, 0.38], IRON),
    across(0.07, 0.1, [0, 0.29, -0.06], IRON),
    across(0.08, 0.006, [0.058, 0.29, -0.06], CHROME),
    box([0.003, 0.01, 0.44], [0.055, 0.352, -0.28], '#55595d', { turn: [-3, 0, 0] }),
    box([0.003, 0.01, 0.44], [0.055, 0.262, -0.28], '#55595d', { turn: [7, 0, 0] }),
    bar(0.01, [0.068, 0.29, -0.06], [0.08, 0.17, 0.04], CHROME),
    bar(0.01, [-0.06, 0.29, -0.06], [-0.075, 0.41, -0.16], CHROME),
    box([0.09, 0.024, 0.08], [0.13, 0.165, 0.045], RUBBER, { r: 0.006 }),
    box([0.09, 0.024, 0.08], [-0.13, 0.415, -0.165], RUBBER, { r: 0.006 }),
    bar(0.014, [0, 0.78, -0.204], [0, 0.93, -0.248], CHROME),
    box([0.15, 0.05, 0.15], [0, 0.955, -0.31], RUBBER, { r: 0.022 }),
    box([0.06, 0.045, 0.18], [0, 0.957, -0.19], RUBBER, { r: 0.018 }),
    bar(0.016, [0, 0.87, 0.303], [0, 1.02, 0.265], IRON),
    across(0.012, 0.44, [0, 1.03, 0.27], IRON),
    ...[-1, 1].map((k) => bar(0.016, [k * 0.2, 1.03, 0.275], [k * 0.31, 1.035, 0.14], RUBBER)),
    box([0.06, 0.016, 0.05], [0, 1.048, 0.26], IRON, { r: 0.004 }),
    box([0.046, 0.004, 0.034], [0, 1.057, 0.26], '#a8e6ff', { glow: 0.7 }),
    ahead(0.028, 0.06, [0, 0.79, 0.38], IRON),
    ahead(0.023, 0.004, [0, 0.79, 0.411], '#fff4d2', { glow: 1 }),
    box([0.13, 0.014, 0.36], [0, 0.74, -0.54], IRON, { r: 0.004 }),
    bar(0.007, [-0.055, 0.34, -0.5], [-0.055, 0.735, -0.6], IRON, row(2, 0.11)),
    box([0.07, 0.03, 0.014], [0, 0.735, -0.724], RED, { r: 0.004, glow: 0.5 }),
    bar(0.01, [-0.05, 0.3, -0.12], [-0.17, 0.01, -0.16], IRON),
    box([0.09, 0.05, 0.17], [0.28, 0.025, 0.05], '#50565c', { r: 0.008 }),
    box([0.008, 0.004, 0.008], [0.28, 0.05, 0.11], '#ff5a4a', { glow: 1 }),
    bar(0.005, [0.28, 0.02, 0.13], [0.2, 0.006, 0.24], RUBBER),
    bar(0.005, [0.2, 0.006, 0.24], [0.04, 0.47, 0.11], RUBBER),
    bar(0.005, [0.28, 0.02, -0.03], [0.29, 0.012, -0.14], RUBBER),
    ...plug([0.29, 0, -0.165], RUBBER),
  ])),
]
