// What plugs in in a kitchen.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import type { Elec } from '../types'
import { arc, bow, drawn, flat, oval, side, soft, square, tube } from './outlines'
import { facet, moved } from './struts'
import { BLACK, BLUE, BRASS, CHARCOAL, CHROME, CREAM, GLASS, GREY, LIGHT_GREY, RUBBER, STAINLESS, STEEL, TEAK, WHITE_GOODS } from './tones'
import { ball, box, cut, family, four, lathe, rod, row } from './write'

const app = family('asset', 'Kitchen appliances', 'APP')

/** What a clock or a light on the front of something shines in. */
export const LIT = '#58a89b'
/** What shows in the gap round a door. */
export const GAP = '#17181a'

/** How it is wired: its class, the fuse in its plug, what it takes, and how it is used. What is on its plate is what counts: this is where a test starts from. */
export const plug = (cls: Elec['cls'], fuse: number, watts: number, sort: NonNullable<Elec['sort']>, lead?: Elec['lead']): { elec: Elec } => ({ elec: { cls, fuse, watts, sort, ...(lead ? { lead } : {}) } })
/** The same shapes, so far across, up and out from where they were drawn. */
export const put = moved
/** A knob or a button on the front of something: `at` is where it meets it. */
export const knob = (r: number, at: V3, tone = BLACK, deep = r * 0.85) => lathe([[r, 0], [r * 0.9, deep], [0, deep]], tone, { at: at.map(mm) as V3, turn: [90, 0, 0] })
/** Something round that looks out of the front, so thick. */
export const round = (r: number, deep: number, at: V3, tone: string, more?: Parameters<typeof rod>[4]) => rod(mm(r), deep, at, tone, { turn: [90, 0, 0], ...more })
/** A clock or a light on the front of something. */
export const lit = (w: number, h: number, at: V3, tone = LIT) => box([w, h, 0.004], at, tone, { glow: 0.3 })

/** The way that a hose or a cable goes from one place to another: it bends towards `by`. */
export const bend = (a: V3, by: V3, b: V3, n = 6): V3[] => Array.from({ length: n + 1 }, (_, i) => a.map((p, k) => mm((1 - i / n) ** 2 * p + 2 * (i / n) * (1 - i / n) * by[k] + (i / n) ** 2 * b[k])) as V3)
/** Sides that slope: up from an outline, [across, out], at one height to the same `k` times as big about a place at another, in flat pieces. */
export const sloped = (pts: P2[], low: number, high: number, k: number, tone: string, [x, z]: P2 = [0, 0]): Shape[] =>
  pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const up = ([a, b]: P2): V3 => [x + (a - x) * k, high, z + (b - z) * k]
    return facet([[p[0], low, p[1]], [q[0], low, q[1]], up(q), up(p)], 0.003, tone)
  })

/** Places leaning over to the front by so many degrees, about a line that runs across, so high and so far out. */
export const lean = (q: number, [up, out]: P2) => ([x, y, z]: V3): V3 => {
  const [c, s] = [Math.cos((q * Math.PI) / 180), Math.sin((q * Math.PI) / 180)]
  return [x, mm(up + (y - up) * c - (z - out) * s), mm(out + (y - up) * s + (z - out) * c)]
}
/**
 * The same shapes leaning over: a chair laid back, the head of a bed put up. Whatever is turned only that way goes with it, a rod across
 * stays as it is, and so does an outline seen from the side once it has been turned itself.
 */
export const tip = (q: number, by: P2, parts: Shape[]): Shape[] => {
  if (!q) return parts
  const [go, turn] = [lean(q, by), lean(q, [0, 0])]
  return parts.map((p) => {
    const more = { at: go(p.at), ...(p.again && { again: p.again.map((g) => ('by' in g ? { n: g.n, by: turn(g.by) } : g)) }) }
    if (p.s === 'push' && p.turn?.[1] === -90) return { ...p, ...more, pts: p.pts.map(([z, y]): P2 => [turn([0, y, z])[2], turn([0, y, z])[1]]) }
    return p.turn?.[2] ? { ...p, ...more } : { ...p, ...more, turn: [(p.turn?.[0] ?? 0) + q, 0, 0] as V3 }
  })
}

/** A wheel at each side, so big from its middle and so wide, with a hub on the outside of it. */
export const wheels = (r: number, wide: number, [x, y, z]: V3, hub: string): Shape[] => [
  lathe([[0, -wide / 2], [r * 0.88, -wide / 2], [r, -wide / 4], [r, wide / 4], [r * 0.88, wide / 2], [0, wide / 2]], RUBBER, { at: [-x, y, z], turn: [0, 0, 90], ...row(2, x * 2) }),
  ...[1, -1].map((k) => lathe([[r * 0.6, wide / 2 - 0.002], [r * 0.54, wide / 2 + 0.006], [0, wide / 2 + 0.002]], hub, { at: [-k * x, y, z], turn: [0, 0, k * 90] })),
]

/** The box of something that stands on the floor under a worktop or beside one, with a plinth, and dark where whatever opens at the front of it meets it. Its doors are `out` thick. */
export const carcass = (w: number, d: number, ht: number, tone: string, out = 0.05, foot = 0.04): Shape[] => [
  box([w - 0.03, foot + 0.01, d - out - 0.05], [0, (foot + 0.01) / 2, -out / 2], '#26272a'),
  box([w, ht - foot, d - out], [0, (ht + foot) / 2, -out / 2], tone, { r: 0.006 }),
  box([w - 0.014, ht - foot - 0.014, 0.012], [0, (ht + foot) / 2, d / 2 - out + 0.002], GAP),
]

/** At the back of something: a plate with slots in it for the air, so wide and so high. `at`: where it meets the back. */
export const grille = (w: number, h: number, [x, y, z]: V3, tone = '#8f9498'): Shape[] => [
  box([w, h, 0.01], [x, y, z], tone, { r: 0.001 }),
  box([w - 0.05, Math.max(0.008, h * 0.06), 0.004], [x, y - h * 0.3, z - 0.0055], GAP, row(4, 0, h * 0.2)),
]

/** What tells a freezer from a fridge: a flake of snow, so far across. */
const flake = (at: V3, size: number): Shape[] => [0, 60, 120].map((q) => box([size, size * 0.12, 0.004], at, '#6f9fc0', q ? { turn: [0, 0, q] } : {}))
/** For the plan: an oblong, a circle and a flake of snow, so big, with its middle so far across and down the page. */
export const oblong = (w: number, d: number, x = 0, y = 0): P2[] => drawn(square(w, d, x, y))[0]
export const disc = (r: number, x = 0, y = 0, n = 20): P2[] => drawn(oval(r, r, n, x, y))[0]
const star = (r: number, x = 0, y = 0): P2[] =>
  [0, 1, 2, 3, 4, 5].flatMap((i): P2[] => {
    const [c, s, t] = [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3), r * 0.08]
    return [[mm(x + r * c + t * s), mm(y + r * s - t * c)], [mm(x + r * c - t * s), mm(y + r * s + t * c)], [mm(x + 2 * t * Math.cos(((i + 0.5) * Math.PI) / 3)), mm(y + 2 * t * Math.sin(((i + 0.5) * Math.PI) / 3))]]
  })
/** Something with a door at the front of it that is so thick. */
const cupboard = (w: number, d: number, door: number): P2[][] => [oblong(w, d - door, 0, -door / 2), oblong(w, door, 0, (d - door) / 2)]
/** A tall fridge or freezer: its door, or two of them, each so wide, and how far across the handle is that stands out from it. */
const tall = (w: number, d: number, ...doors: P2[]): P2[][] => [
  oblong(w, d - 0.09, 0, -0.045),
  ...doors.flatMap(([wide, hold], i) => [oblong(wide, 0.054, ((i ? 1 : -1) * (w - wide)) / 2, d / 2 - 0.063), oblong(0.018, 0.036, hold, d / 2 - 0.018)]),
]
/** What tells a dishwasher from a cupboard: so many plates on edge in a rack, so wide and so deep. */
const plates = (n: number, w: number, d: number, y: number): P2[][] => [oblong(w, d, 0, y), ...Array.from({ length: n }, (_, i) => drawn(oval(0.011, d * 0.37, 8, ((i - (n - 1) / 2) * w) / n, y))[0])]

const grip = (long: number, at: V3, across = false): Shape[] => [
  box(across ? [long, 0.018, 0.014] : [0.018, long, 0.014], [at[0], at[1], at[2] + 0.029], STEEL, { r: 0.005 }),
  box([0.012, 0.012, 0.034], across ? [at[0] - long / 2 + 0.03, at[1], at[2] + 0.012] : [at[0], at[1] - long / 2 + 0.03, at[2] + 0.012], STEEL, row(2, across ? long - 0.06 : 0, across ? 0 : long - 0.06)),
]
/** Low down at the back of whatever keeps things cold: the cover over what drives it, with slots that the heat comes out of. `z`: the back of it all. */
const works = (w: number, z: number): Shape[] => [
  box([w - 0.05, 0.2, 0.014], [0, 0.155, z + 0.009], '#45494d', { r: 0.003 }),
  box([w - 0.2, 0.01, 0.004], [0, 0.105, z + 0.002], GAP, row(4, 0, 0.03)),
]
/** A plain plate where a maker would have his name, and how cold it is in there. */
const badge = (at: V3, wide = 0.07): Shape => box([wide, 0.013, 0.004], at, STEEL, { r: 0.001 })
const cool = ([x, y, z]: V3): Shape[] => [box([0.15, 0.036, 0.006], [x, y, z], GAP, { r: 0.002 }), lit(0.036, 0.016, [x - 0.03, y, z + 0.003]), box([0.008, 0.008, 0.004], [x + 0.014, y, z + 0.003], '#d7dfe2', row(3, 0.02))]
/**
 * A fridge or a freezer that stands on the floor: how wide, how deep with its handles, and how high. Its doors are given from the left and
 * from the top of what is above the plinth: across, down, how wide and how high each is, and its handle, [across, up, long] from the middle
 * of it, or none. The hinge is on the other side from the handle.
 */
const cold = (w: number, d: number, ht: number, doors: [number, number, number, number, ...V3[]][]): Shape[] => {
  const [face, top] = [d / 2 - 0.036, ht - 0.012]
  return [
    ...put([0, 0, -0.012], carcass(w, d - 0.048, top, 't2', 0.056)),
    ...works(w, -d / 2),
    ...doors.flatMap(([x, y, wide, high, hold]) => {
      const [cx, cy] = [x + wide / 2 - w / 2, top - y - high / 2]
      return [
        box([wide - 0.004, high - 0.005, 0.052], [cx, cy, face - 0.026], 't1', { r: 0.013 }),
        ...(hold ? grip(hold[2], [cx + hold[0], cy + hold[1], face]) : []),
        ...(hold && !y ? [box([0.075, 0.02, 0.08], [cx - Math.sign(hold[0]) * (wide / 2 - 0.05), ht - 0.01, face - 0.06], '#5a5f64', { r: 0.006 })] : []),
      ]
    }),
  ]
}
/** One that goes under a worktop, or has things stood on it: a top of its own, and a door that is taken hold of at the upper edge. */
const low = (w: number, d: number, ht: number): Shape[] => [
  ...put([0, 0, 0.006], carcass(w, d - 0.012, ht - 0.03, 't1', 0.045)),
  ...works(w, -d / 2),
  box([w, 0.034, d - 0.022], [0, ht - 0.017, 0.001], 't1', { r: 0.008 }),
  box([w - 0.004, ht - 0.115, 0.042], [0, (ht - 0.115) / 2 + 0.044, d / 2 - 0.021], 't1', { r: 0.012 }),
  box([w - 0.03, 0.026, 0.02], [0, ht - 0.05, d / 2 - 0.03], GAP),
  badge([-w / 2 + 0.075, ht - 0.105, d / 2 + 0.001]),
]
/** The top of a cooker so wide, with a burner in each quarter of it and what the pans stand on. */
const hob = (w: number): Shape[] => [
  box([w, 0.022, 0.6], [0, 0.9, -0.015], STAINLESS, { r: 0.006 }),
  box([w, 0.05, 0.02], [0, 0.925, -0.305], STAINLESS, { r: 0.004 }),
  ...[[-1, -0.15, 0.036], [-1, 0.11, 0.05], [1, -0.15, 0.036], [1, 0.11, 0.036]].map(([k, z, r]) => lathe([[r, 0.91], [r - 0.005, 0.926], [0, 0.926]], BLACK, { at: [mm(k * w * 0.235), 0, z] })),
  box([w * 0.42, 0.013, 0.012], [-w * 0.235, 0.9385, -0.15], BLACK, { again: [{ n: 2, by: [mm(w * 0.47), 0, 0] }, { n: 2, by: [0, 0, 0.26] }] }),
  box([0.012, 0.027, 0.5], [-w * 0.43, 0.9305, -0.02], BLACK, { again: [{ n: 2, by: [mm(w * 0.47), 0, 0] }, { n: 3, by: [mm(w * 0.195), 0, 0] }] }),
]
const DOORS = [{ name: 'Doors', tone: WHITE_GOODS }, { name: 'Sides', tone: WHITE_GOODS }]
const COLD = plug('I', 13, 120, 'stationary')

/** A slice of toast, [across, up] from where it is stood. */
const TOAST: P2[] = [[0.054, 0], [0.054, 0.05], [0.061, 0.06], [0.058, 0.076], [0.042, 0.083], [-0.042, 0.083], [-0.058, 0.076], [-0.061, 0.06], [-0.054, 0.05], [-0.054, 0]]
/** A mug with its handle to one side, and tea in it, or something else. */
const mug = (at: V3, full = '#8a5a34'): Shape[] => put(at, [
  lathe([[0, 0], [0.034, 0], [0.038, 0.09], [0.034, 0.09], [0.033, 0.07]], CREAM),
  lathe([[0.034, 0.079], [0, 0.08]], full),
  box([0.012, 0.05, 0.012], [0.054, 0.045, 0], CREAM, { r: 0.004 }),
  box([0.022, 0.012, 0.011], [0.044, 0.026, 0], CREAM, { r: 0.003, ...row(2, 0, 0.038) }),
])
const BODY = (tone: string) => [{ name: 'Body', tone }]

export const COOKING: LibThing[] = [
  app('kettle', 'Kettle', 'jug cordless boil hot water tea worktop', [0.232, 0.166, 0.246], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 3000, 'portable') }, put([-0.018, 0, 0], [
    lathe([[0, 0], [0.08, 0], [0.083, 0.012], [0.076, 0.022], [0, 0.022]], BLACK),
    lathe([[0.07, 0.022], [0.078, 0.026], [0.078, 0.04], [0.071, 0.12], [0.062, 0.2], [0.06, 0.206]], 't1'),
    lathe([[0.064, 0.203], [0.064, 0.21], [0.056, 0.221], [0.035, 0.23], [0, 0.233]], BLACK),
    rod(0.012, 0.014, [0, 0.239, 0], BLACK, { top: 0.016 }),
    // its lip, like a beak: two sides that meet in front, and dark between them
    ...[-1, 1].map((k) => facet([[-0.046, 0.205, k * 0.036], [-0.098, 0.216, 0], [-0.067, 0.142, 0]], 0.003, 't1')),
    facet([[-0.044, 0.203, 0.032], [-0.093, 0.2115, 0], [-0.044, 0.203, -0.032]], 0.003, CHARCOAL),
    cut([[0.05, 0.222], [0.1, 0.222], [0.122, 0.205], [0.126, 0.18], [0.112, 0.06], [0.1, 0.05], [0.07, 0.05], [0.068, 0.068], [0.09, 0.07], [0.104, 0.178], [0.097, 0.198], [0.05, 0.2]], 0.024, [0, 0, 0], BLACK),
    box([0.014, 0.12, 0.012], [0.01, 0.115, 0.072], '#a9c9d8', { r: 0.004, turn: [-5, 0, 0] }),
    box([0.03, 0.012, 0.02], [0.118, 0.052, 0], '#b63a32', { r: 0.003 }),
  ])),
  app('toaster-2', 'Toaster', 'two 2 slice bread toast breakfast worktop', [0.301, 0.17, 0.223], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 900, 'portable') }, put([-0.01, 0, 0], [
    box([0.24, 0.02, 0.13], [0, 0.01, 0], BLACK),
    box([0.23, 0.166, 0.17], [0, 0.098, 0], 't1', { r: 0.03 }),
    box([0.028, 0.16, 0.164], [-0.126, 0.098, 0], BLACK, { r: 0.012, ...row(2, 0.252) }),
    box([0.17, 0.006, 0.03], [0, 0.181, -0.032], GAP, row(2, 0, 0, 0.064)),
    cut(TOAST, 0.014, [0, 0.14, -0.032], '#c08a4c', row(2, 0, 0, 0.064)),
    box([0.004, 0.085, 0.012], [0.141, 0.11, 0.035], '#0c0c0d'),
    box([0.024, 0.016, 0.036], [0.149, 0.135, 0.035], CHROME, { r: 0.005 }),
    rod(0.016, 0.014, [0.146, 0.06, -0.035], CHROME, { turn: [0, 0, -90] }),
  ])),
  app('toaster-4', 'Toaster, four slices', '4 bread toast breakfast worktop family', [0.32, 0.295, 0.229], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 1800, 'portable') }, put([0, 0, -0.012], [
    box([0.27, 0.02, 0.23], [0, 0.01, 0], BLACK),
    box([0.32, 0.17, 0.22], [0, 0.103, 0], 't1', { r: 0.03 }),
    box([0.31, 0.165, 0.028], [0, 0.102, -0.122], BLACK, { r: 0.012, ...row(2, 0, 0, 0.244) }),
    box([0.03, 0.006, 0.16], [-0.111, 0.189, 0], GAP, row(4, 0.074)),
    // two of them are done, and two are still down in it
    cut(TOAST, 0.014, [-0.111, 0.146, 0], '#c08a4c', { turn: [0, 90, 0], ...row(2, 0.074) }),
    box([0.012, 0.09, 0.004], [-0.074, 0.116, 0.137], '#0c0c0d', row(2, 0.148)),
    box([0.04, 0.016, 0.026], [-0.074, 0.142, 0.146], CHROME, { r: 0.005, ...row(2, 0.148, -0.05) }),
    ...[-0.025, 0.025].map((x) => knob(0.016, [x, 0.06, 0.136], CHROME)),
  ])),
  app('microwave', 'Microwave', 'micro wave oven solo reheat ping worktop', [0.46, 0.379, 0.269], { stands: 'top', top: true, tints: BODY(WHITE_GOODS), ...plug('I', 13, 1200, 'movable') }, put([0, 0, -0.003], [
    box([0.42, 0.016, 0.28], [0, 0.008, -0.02], BLACK),
    box([0.46, 0.255, 0.33], [0, 0.1405, -0.015], 't1', { r: 0.006 }),
    ...grille(0.26, 0.13, [0.06, 0.15, -0.18]),
    box([0.345, 0.246, 0.022], [-0.055, 0.141, 0.162], GAP, { r: 0.005 }),
    box([0.25, 0.15, 0.004], [-0.075, 0.141, 0.1735], '#2c3a44'),
    box([0.016, 0.19, 0.016], [0.093, 0.141, 0.182], 't1', { r: 0.006 }),
    box([0.107, 0.246, 0.02], [0.174, 0.141, 0.161], 't1', { r: 0.005 }),
    box([0.08, 0.034, 0.004], [0.174, 0.232, 0.171], GAP),
    lit(0.044, 0.013, [0.174, 0.232, 0.173]),
    knob(0.026, [0.174, 0.155, 0.17], STEEL),
    box([0.08, 0.022, 0.006], [0.174, 0.092, 0.172], STEEL, { r: 0.002, ...row(2, 0, -0.034) }),
  ])),
  app('combination-oven', 'Combination microwave oven', 'combi micro wave grill convection worktop', [0.53, 0.495, 0.33], { stands: 'top', top: true, tints: BODY(STAINLESS), ...plug('I', 13, 2700, 'movable') }, put([0, 0, 0.009], [
    box([0.49, 0.016, 0.4], [0, 0.008, -0.03], BLACK),
    box([0.53, 0.314, 0.44], [0, 0.173, -0.03], 't1', { r: 0.006 }),
    ...grille(0.3, 0.15, [0.06, 0.19, -0.25]),
    box([0.396, 0.3, 0.024], [-0.063, 0.173, 0.2], GAP, { r: 0.005 }),
    box([0.29, 0.17, 0.004], [-0.063, 0.155, 0.2125], '#2c3a44'),
    rod(0.008, 0.33, [-0.063, 0.287, 0.23], CHROME, { turn: [0, 0, 90] }),
    box([0.012, 0.012, 0.024], [-0.2, 0.287, 0.22], CHROME, row(2, 0.274)),
    box([0.126, 0.3, 0.02], [0.2, 0.173, 0.199], GAP, { r: 0.005 }),
    lit(0.056, 0.016, [0.2, 0.28, 0.2095]),
    knob(0.03, [0.2, 0.19, 0.209], CHROME),
    box([0.034, 0.012, 0.006], [0.177, 0.11, 0.21], STEEL, { again: [{ n: 2, by: [0.046, 0, 0] }, { n: 3, by: [0, -0.026, 0] }] }),
  ])),
  app('mini-oven', 'Mini oven', 'table top small grill electric worktop baby', [0.47, 0.368, 0.28], { stands: 'top', top: true, tints: BODY(CHARCOAL), ...plug('I', 13, 1500, 'movable') }, put([0, 0, 0.006], [
    box([0.43, 0.016, 0.28], [0, 0.008, -0.02], BLACK),
    box([0.47, 0.268, 0.32], [0, 0.146, -0.023], 't1', { r: 0.008 }),
    ...grille(0.3, 0.14, [0, 0.16, -0.183], CHARCOAL),
    box([0.345, 0.225, 0.018], [-0.05, 0.145, 0.143], '#111214', { r: 0.004 }),
    box([0.29, 0.14, 0.004], [-0.05, 0.135, 0.1525], '#3a2b22'),
    // the bars of the shelf, and what glows over and under it
    box([0.28, 0.004, 0.004], [-0.05, 0.19, 0.156], '#c4622f', { glow: 0.25, ...row(2, 0, -0.114) }),
    box([0.28, 0.005, 0.004], [-0.05, 0.12, 0.156], CHROME),
    rod(0.008, 0.29, [-0.05, 0.234, 0.17], CHROME, { turn: [0, 0, 90] }),
    box([0.012, 0.01, 0.024], [-0.17, 0.234, 0.158], CHROME, row(2, 0.24)),
    ...[0.22, 0.145, 0.07].map((y) => knob(0.022, [0.18, y, 0.137], CHROME)),
  ])),
  app('air-fryer', 'Air fryer', 'chips healthy oven basket drawer worktop', [0.28, 0.367, 0.322], { stands: 'top', tints: BODY(CHARCOAL), ...plug('I', 13, 1500, 'portable') }, put([0, 0, -0.044], [
    lathe([[0, 0], [0.11, 0], [0.11, 0.012], [0.13, 0.04], [0.14, 0.13], [0.132, 0.24], [0.108, 0.295], [0.08, 0.312], [0, 0.314]], 't1'),
    lathe([[0.078, 0.31], [0.076, 0.318], [0, 0.319]], GAP),
    box([0.05, 0.004, 0.02], [0, 0.32, 0.03], LIT, { glow: 0.3 }),
    // its drawer, under the line where the two halves of it meet
    lathe([[0.13, 0.2], [0.139, 0.201], [0.139, 0.207], [0.13, 0.208]], GAP),
    flat([...arc(0, 0, 0.148, 38, 142, 8), ...arc(0, 0, 0.12, 142, 38, 3)], 0.146, [0, 0.117, 0], 't1'),
    flat([...arc(0, 0, 0.151, 60, 120, 5), ...arc(0, 0, 0.14, 120, 60, 3)], 0.012, [0, 0.06, 0], STEEL),
    box([0.034, 0.072, 0.09], [0, 0.135, 0.182], BLACK, { r: 0.014 }),
  ])),
  app('air-fryer-2', 'Air fryer, two drawers', 'chips healthy oven dual basket double zone worktop', [0.4, 0.397, 0.32], { stands: 'top', top: true, tints: BODY(CHARCOAL), ...plug('I', 13, 2400, 'portable') }, put([0, 0, -0.031], [
    box([0.36, 0.02, 0.28], [0, 0.01, 0], BLACK),
    box([0.4, 0.305, 0.32], [0, 0.1675, 0], 't1', { r: 0.03 }),
    ...grille(0.26, 0.14, [0, 0.19, -0.16], CHARCOAL),
    box([0.332, 0.062, 0.012], [0, 0.257, 0.157], GAP, { r: 0.005 }),
    lit(0.044, 0.016, [-0.08, 0.258, 0.164]),
    lit(0.044, 0.016, [0.08, 0.258, 0.164]),
    knob(0.014, [0, 0.258, 0.163], CHROME),
    box([0.17, 0.18, 0.024], [-0.089, 0.125, 0.161], 't1', { r: 0.012, ...row(2, 0.178) }),
    box([0.034, 0.11, 0.06], [-0.089, 0.13, 0.2], BLACK, { r: 0.012, ...row(2, 0.178) }),
  ])),
  app('slow-cooker', 'Slow cooker', 'stew casserole pot worktop', [0.38, 0.327, 0.255], { stands: 'top', tints: BODY(CREAM), ...plug('I', 3, 250, 'portable') }, put([0, 0, -0.002], [
    lathe([[0, 0], [0.12, 0], [0.125, 0.016], [0, 0.016]], BLACK),
    lathe([[0.122, 0.014], [0.148, 0.03], [0.156, 0.16], [0.15, 0.166]], 't1'),
    lathe([[0.154, 0.156], [0.161, 0.162], [0.161, 0.178], [0.148, 0.182]], '#2c2523'),
    lathe([[0.151, 0.178], [0.142, 0.198], [0.09, 0.22], [0, 0.23]], GLASS),
    lathe([[0.012, 0.226], [0.01, 0.238], [0.022, 0.244], [0.018, 0.255], [0, 0.255]], BLACK),
    box([0.05, 0.02, 0.09], [-0.165, 0.13, 0], BLACK, { r: 0.008, ...row(2, 0.33) }),
    knob(0.022, [0, 0.07, 0.147], BLACK),
  ])),
  app('rice-cooker', 'Rice cooker', 'steam boil grain jar worktop', [0.292, 0.278, 0.25], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 3, 650, 'portable', { detachable: true }) }, put([0, 0, -0.005], [
    lathe([[0, 0], [0.1, 0], [0.104, 0.014], [0, 0.014]], BLACK),
    lathe([[0.096, 0.01], [0.122, 0.024], [0.131, 0.07], [0.131, 0.15], [0.126, 0.162]], 't1'),
    lathe([[0.125, 0.158], [0.134, 0.163], [0.134, 0.178], [0.126, 0.184]], STAINLESS),
    lathe([[0.128, 0.18], [0.124, 0.202], [0.104, 0.226], [0.056, 0.24], [0, 0.243]], 't1'),
    // where the steam comes out, the catch of the lid, and the handle that it is carried by, laid back
    lathe([[0.03, 0.232], [0.028, 0.247], [0.016, 0.25], [0, 0.245]], CHARCOAL, { at: [0, 0, -0.035] }),
    box([0.05, 0.024, 0.02], [0, 0.186, 0.127], CHARCOAL, { r: 0.006 }),
    cut(bow(0, 0, 0.14, 0.012, 0, 180, 8), 0.022, [0, 0.176, 0.004], CHARCOAL, { turn: [-66, 0, 0] }),
    // cook, or keep warm
    box([0.1, 0.1, 0.03], [0, 0.092, 0.125], CHARCOAL, { r: 0.007 }),
    lit(0.056, 0.024, [0, 0.112, 0.141]),
    ...['#b8703a', '#7c8287'].map((tone, i) => knob(0.011, [i * 0.044 - 0.022, 0.072, 0.139], tone, 0.005)),
  ])),
  app('bread-maker', 'Bread maker', 'loaf dough baking worktop machine', [0.36, 0.26, 0.299], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 3, 600, 'portable') }, put([0, 0, 0], [
    box([0.3, 0.02, 0.2], [0, 0.01, 0], BLACK),
    box([0.36, 0.23, 0.26], [0, 0.127, 0], 't1', { r: 0.02 }),
    box([0.2, 0.09, 0.218], [0.056, 0.25, 0], 't1', { r: 0.022 }),
    box([0.13, 0.004, 0.11], [0.056, 0.2965, -0.01], '#a86e38', { r: 0.001 }),
    box([0.09, 0.016, 0.022], [0.056, 0.262, 0.114], BLACK, { r: 0.006 }),
    box([0.09, 0.006, 0.2], [-0.115, 0.2435, 0], GAP, { r: 0.002 }),
    box([0.05, 0.004, 0.026], [-0.115, 0.2475, -0.058], LIT, { glow: 0.3 }),
    box([0.022, 0.006, 0.014], [-0.133, 0.2475, 0], STEEL, { r: 0.002, again: [{ n: 2, by: [0.036, 0, 0] }, { n: 3, by: [0, 0, 0.032] }] }),
  ])),
  app('blender', 'Blender', 'liquidiser smoothie jug shake worktop', [0.199, 0.177, 0.4], { stands: 'top', tints: BODY(STAINLESS), ...plug('II', 3, 600, 'portable') }, put([-0.015, 0, -0.004], [
    lathe([[0, 0], [0.085, 0], [0.085, 0.02], [0.062, 0.115], [0.05, 0.125], [0, 0.125]], 't1'),
    lathe([[0.05, 0.12], [0.055, 0.125], [0.055, 0.145], [0.05, 0.148]], BLACK),
    lathe([[0.048, 0.145], [0.056, 0.16], [0.074, 0.35], [0.072, 0.358]], '#c3d5dc'),
    lathe([[0.074, 0.354], [0.074, 0.37], [0.066, 0.378], [0, 0.378]], BLACK),
    lathe([[0.024, 0.376], [0.022, 0.4], [0, 0.4]], BLACK),
    cut([[0.066, 0.34], [0.105, 0.34], [0.114, 0.33], [0.106, 0.2], [0.096, 0.19], [0.058, 0.19], [0.06, 0.206], [0.086, 0.208], [0.095, 0.322], [0.066, 0.324]], 0.02, [0, 0, 0], BLACK),
    knob(0.022, [0, 0.06, 0.06], BLACK, 0.032),
  ])),
  app('stick-blender', 'Stick blender on its stand', 'hand soup wand whisk beaker worktop', [0.24, 0.12, 0.4], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 3, 600, 'hand-held') }, [
    box([0.24, 0.014, 0.12], [0, 0.007, 0], CHARCOAL, { r: 0.005 }),
    // the blender on its foot, held at the neck by a post
    lathe([[0.03, 0.014], [0.034, 0.02], [0.022, 0.05], [0.012, 0.062], [0.012, 0.2]], CHROME, { at: [-0.055, 0, 0] }),
    lathe([[0.018, 0.196], [0.026, 0.215], [0.024, 0.28], [0.029, 0.35], [0.026, 0.39], [0.014, 0.4], [0, 0.4]], 't1', { at: [-0.055, 0, 0] }),
    box([0.012, 0.05, 0.006], [-0.055, 0.31, 0.027], CHARCOAL, { r: 0.002 }),
    box([0.014, 0.2, 0.014], [-0.055, 0.11, -0.04], CHARCOAL, { r: 0.003 }),
    box([0.05, 0.02, 0.05], [-0.055, 0.2, -0.022], CHARCOAL, { r: 0.006 }),
    // and its beaker
    lathe([[0, 0.014], [0.036, 0.014], [0.042, 0.02], [0.05, 0.17], [0.047, 0.17], [0.039, 0.026], [0, 0.026]], '#c3d5dc', { at: [0.06, 0, 0] }),
  ]),
  app('food-processor', 'Food processor', 'chopper mixer slice grate bowl worktop', [0.258, 0.226, 0.4], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 13, 800, 'portable') }, put([-0.009, 0, -0.011], [
    box([0.24, 0.13, 0.2], [0, 0.065, 0], 't1', { r: 0.028 }),
    knob(0.028, [0, 0.062, 0.1], STEEL),
    lathe([[0.07, 0.125], [0.085, 0.14], [0.098, 0.266], [0.102, 0.271]], '#c3d5dc'),
    lathe([[0.102, 0.268], [0.102, 0.284], [0.09, 0.296], [0, 0.298]], CHARCOAL),
    box([0.075, 0.09, 0.055], [-0.02, 0.335, 0], '#c3d5dc', { r: 0.012 }),
    box([0.062, 0.03, 0.043], [-0.02, 0.385, 0], CHARCOAL, { r: 0.008 }),
    cut([[0.09, 0.262], [0.13, 0.262], [0.138, 0.25], [0.13, 0.16], [0.12, 0.15], [0.08, 0.15], [0.082, 0.166], [0.11, 0.168], [0.118, 0.244], [0.09, 0.246]], 0.022, [0, 0, 0], CHARCOAL),
  ])),
  app('stand-mixer', 'Stand mixer', 'food cake dough bowl whisk baking worktop', [0.351, 0.212, 0.352], { stands: 'top', tints: BODY('#8f4a43'), ...plug('I', 13, 1000, 'portable') }, put([0.005, 0, 0], [
    box([0.34, 0.036, 0.2], [0, 0.018, 0], 't1', { r: 0.014 }),
    box([0.1, 0.25, 0.11], [0.11, 0.14, 0], 't1', { r: 0.025 }),
    box([0.33, 0.115, 0.125], [-0.005, 0.295, 0], 't1', { r: 0.045 }),
    round(0.02, 0.008, [-0.172, 0.295, 0], CHROME, { turn: [0, 0, 90] }),
    knob(0.014, [0.1, 0.295, 0.061], BLACK),
    rod(0.014, 0.05, [-0.075, 0.225, 0], CHROME),
    box([0.006, 0.09, 0.05], [-0.075, 0.18, 0], CHROME, { r: 0.002 }),
    lathe([[0, 0.036], [0.05, 0.036], [0.056, 0.046], [0.09, 0.09], [0.104, 0.18], [0.106, 0.186], [0.1, 0.184], [0.086, 0.094], [0, 0.056]], STAINLESS, { at: [-0.075, 0, 0] }),
  ])),
  app('hand-mixer', 'Hand mixer', 'electric whisk beater cake baking worktop', [0.262, 0.234, 0.284], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 3, 300, 'hand-held') }, put([-0.014, 0, 0], [
    // it stands on its beaters in a bowl
    lathe([[0, 0], [0.056, 0], [0.058, 0.01], [0.09, 0.05], [0.112, 0.115], [0.117, 0.12], [0.112, 0.124], [0.104, 0.112], [0.082, 0.05], [0.05, 0.014], [0, 0.012]], CREAM),
    lathe([[0.074, 0.038], [0.03, 0.042], [0, 0.04]], '#efdba6'),
    ...put([0.045, 0, 0], [
      lathe([[0, -0.1], [0.026, -0.096], [0.037, -0.07], [0.042, -0.02], [0.041, 0.03], [0.034, 0.08], [0.022, 0.098], [0, 0.1]], 't1', { at: [0, 0.2, 0], turn: [0, 0, 90] }),
      lathe([[0, 0.152], [0.03, 0.152], [0.034, 0.166], [0.034, 0.19]], CHARCOAL, { at: [-0.045, 0, 0] }),
      cut([[-0.07, 0.226], [-0.066, 0.258], [-0.046, 0.276], [0.05, 0.276], [0.078, 0.262], [0.092, 0.236], [0.094, 0.2], [0.074, 0.2], [0.07, 0.236], [0.05, 0.25], [-0.03, 0.25], [-0.044, 0.24], [-0.044, 0.226]], 0.028, [0, 0, 0], CHARCOAL),
      box([0.03, 0.012, 0.018], [-0.03, 0.278, 0], '#b63a32', { r: 0.004 }),
      rod(0.004, 0.09, [-0.045, 0.114, -0.021], CHROME, row(2, 0, 0, 0.042)),
      // each of them is four strips between two rings
      lathe([[0, 0], [0.017, 0], [0, 0.006]], CHROME, { at: [-0.045, 0.014, -0.021], again: [{ n: 2, by: [0, 0.056, 0] }, { n: 2, by: [0, 0, 0.042] }] }),
      box([0.003, 0.058, 0.005], [-0.0585, 0.045, -0.021], CHROME, { again: [{ n: 2, by: [0.027, 0, 0] }, { n: 2, by: [0, 0, 0.042] }] }),
      box([0.005, 0.058, 0.003], [-0.045, 0.045, -0.0345], CHROME, { again: [{ n: 2, by: [0, 0, 0.027] }, { n: 2, by: [0, 0, 0.042] }] }),
    ]),
  ])),
  app('juicer', 'Juicer', 'juice extractor fruit orange carrot worktop', [0.385, 0.201, 0.42], { stands: 'top', tints: BODY(STAINLESS), ...plug('II', 13, 800, 'portable') }, put([0.002, 0, -0.001], [
    lathe([[0, 0], [0.082, 0], [0.086, 0.01], [0.08, 0.19], [0, 0.19]], 't1'),
    lathe([[0.08, 0.188], [0.098, 0.2], [0.1, 0.25], [0.08, 0.272], [0.04, 0.285], [0.036, 0.391], [0, 0.391]], '#c3d5dc'),
    lathe([[0.03, 0.388], [0.032, 0.412], [0.026, 0.42], [0, 0.42]], BLACK),
    knob(0.022, [0, 0.07, 0.076], BLACK, 0.025),
    box([0.11, 0.22, 0.16], [0.135, 0.125, 0], CHARCOAL, { r: 0.025 }),
    rod(0.014, 0.05, [-0.1, 0.215, 0], '#c3d5dc', { turn: [0, 0, 80] }),
    // what has come out of it so far
    lathe([[0, 0], [0.042, 0], [0.046, 0.1], [0, 0.1]], '#d38a35', { at: [-0.145, 0, 0] }),
    lathe([[0.049, 0.098], [0.05, 0.15], [0.044, 0.15], [0.042, 0.09]], '#c3d5dc', { at: [-0.145, 0, 0] }),
  ])),
  app('coffee-filter', 'Coffee machine, filter', 'maker drip jug percolator worktop', [0.19, 0.243, 0.34], { stands: 'top', tints: BODY(BLACK), ...plug('I', 13, 1000, 'portable') }, put([0, 0, -0.002], [
    box([0.19, 0.03, 0.24], [0, 0.015, 0], 't1', { r: 0.008 }),
    box([0.19, 0.32, 0.085], [0, 0.17, -0.0775], 't1', { r: 0.012 }),
    box([0.19, 0.1, 0.22], [0, 0.29, -0.01], 't1', { r: 0.014 }),
    box([0.16, 0.012, 0.004], [0, 0.262, 0.101], STAINLESS),
    lathe([[0, 0.192], [0.03, 0.192], [0.05, 0.254]], 't1', { at: [0, 0, 0.03] }),
    lathe([[0.066, 0.028], [0.066, 0.034], [0, 0.035]], STEEL, { at: [0, 0, 0.035] }),
    lathe([[0.048, 0.034], [0.063, 0.06], [0.064, 0.1], [0, 0.1]], '#2e1b10', { at: [0, 0, 0.035] }),
    lathe([[0.064, 0.099], [0.058, 0.13], [0.044, 0.158], [0.046, 0.168]], '#c3d5dc', { at: [0, 0, 0.035] }),
    lathe([[0.049, 0.166], [0.046, 0.178], [0, 0.182]], BLACK, { at: [0, 0, 0.035] }),
    cut([[0.045, 0.176], [0.09, 0.176], [0.1, 0.165], [0.094, 0.075], [0.083, 0.07], [0.082, 0.155], [0.045, 0.158]], 0.02, [0, 0, 0.035], BLACK, { turn: [0, -55, 0] }),
    box([0.02, 0.01, 0.004], [-0.07, 0.015, 0.121], '#b63a32', { glow: 0.3 }),
  ])),
  app('coffee-pod', 'Coffee machine, pods', 'capsule espresso maker cup worktop', [0.136, 0.31, 0.28], { stands: 'top', tints: BODY(CREAM), ...plug('I', 13, 1450, 'portable') }, put([0, 0, 0.02], [
    box([0.13, 0.24, 0.14], [0, 0.12, -0.06], 't1', { r: 0.02 }),
    box([0.136, 0.1, 0.25], [0, 0.205, 0], 't1', { r: 0.032 }),
    box([0.11, 0.21, 0.05], [0, 0.13, -0.15], '#b4c8d0', { r: 0.012 }),
    box([0.1, 0.028, 0.13], [0, 0.014, 0.07], BLACK, { r: 0.006 }),
    box([0.086, 0.004, 0.105], [0, 0.029, 0.073], STEEL),
    box([0.05, 0.03, 0.04], [0, 0.148, 0.08], BLACK, { r: 0.006 }),
    cut([[-0.045, 0.24], [-0.045, 0.27], [-0.03, 0.28], [0.1, 0.262], [0.1, 0.25], [-0.02, 0.262], [-0.025, 0.24]], 0.07, [0, 0, 0], CHROME, { turn: [0, -90, 0] }),
    lathe([[0, 0.031], [0.02, 0.031], [0.03, 0.08], [0.027, 0.08], [0.025, 0.066]], WHITE_GOODS, { at: [0, 0, 0.08] }),
    lathe([[0.027, 0.074], [0, 0.074]], '#5a3a22', { at: [0, 0, 0.08] }),
  ])),
  app('coffee-espresso', 'Coffee machine, espresso', 'maker barista latte steam wand cappuccino worktop', [0.29, 0.341, 0.35], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 1500, 'portable') }, put([0, 0, -0.021], [
    box([0.29, 0.27, 0.15], [0, 0.155, -0.075], 't1', { r: 0.008 }),
    box([0.29, 0.1, 0.26], [0, 0.25, -0.02], 't1', { r: 0.012 }),
    box([0.29, 0.05, 0.29], [0, 0.025, 0], 't1', { r: 0.008 }),
    box([0.25, 0.004, 0.125], [0, 0.051, 0.072], '#3a3d41', { r: 0.001 }),
    // the handle that the coffee goes in, the spout for steam, and what is worked
    lathe([[0, 0.165], [0.034, 0.165], [0.036, 0.202]], STEEL, { at: [-0.03, 0, 0.055] }),
    rod(0.011, 0.11, [-0.03, 0.178, 0.135], BLACK, { turn: [82, 0, 0], top: 0.014 }),
    rod(0.005, 0.12, [0.11, 0.15, 0.085], CHROME, { turn: [-18, 0, 8] }),
    round(0.026, 0.008, [-0.09, 0.262, 0.113], '#e8e6df'),
    ...[0.0, 0.05].map((x) => knob(0.013, [x, 0.262, 0.109], CHROME, 0.008)),
    knob(0.018, [0.106, 0.258, 0.109], BLACK),
    lathe([[0, 0.301], [0.022, 0.301], [0.032, 0.35], [0.028, 0.35], [0.018, 0.308], [0, 0.308]], WHITE_GOODS, { at: [-0.09, 0, -0.03], ...row(3, 0.08) }),
    lathe([[0, 0.053], [0.022, 0.053], [0.032, 0.1], [0.029, 0.1], [0, 0.094]], WHITE_GOODS, { at: [-0.03, 0, 0.06] }),
  ])),
  app('sandwich-toaster', 'Sandwich toaster', 'toastie maker toasted grill press worktop', [0.24, 0.315, 0.3], { stands: 'top', tints: BODY(CHARCOAL), ...plug('I', 13, 750, 'portable') }, put([0, 0, 0.007], [
    box([0.24, 0.046, 0.22], [0, 0.023, 0], 't1', { r: 0.014 }),
    box([0.21, 0.006, 0.17], [0, 0.047, 0.004], '#1d1e20'),
    box([0.24, 0.22, 0.04], [0, 0.155, -0.125], 't1', { r: 0.014, turn: [-12, 0, 0] }),
    box([0.21, 0.17, 0.006], [0, 0.155, -0.105], '#1d1e20', { turn: [-12, 0, 0] }),
    rod(0.013, 0.19, [0, 0.048, -0.106], BLACK, { turn: [0, 0, 90] }),
    box([0.06, 0.022, 0.05], [0, 0.026, 0.125], BLACK, { r: 0.008 }),
    box([0.06, 0.05, 0.022], [0, 0.275, -0.15], BLACK, { r: 0.008, turn: [-12, 0, 0] }),
    // two on the go, cut corner to corner
    cut([[-0.044, -0.05], [0.036, -0.05], [-0.044, 0.05]], 0.022, [-0.052, 0.06, 0.004], '#c08a4c', { turn: [90, 0, 0], ...row(2, 0.1) }),
    cut([[0.044, 0.05], [-0.036, 0.05], [0.044, -0.05]], 0.022, [-0.052, 0.06, 0.004], '#c08a4c', { turn: [90, 0, 0], ...row(2, 0.1) }),
  ])),
  app('electric-grill', 'Electric grill', 'health fat contact griddle burger steak worktop', [0.33, 0.32, 0.15], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 1800, 'portable') }, [
    box([0.29, 0.02, 0.2], [0, 0.01, -0.03], BLACK),
    box([0.33, 0.05, 0.25], [0, 0.043, -0.035], CHARCOAL, { r: 0.012 }),
    box([0.312, 0.018, 0.232], [0, 0.074, -0.035], '#101112'),
    cut([[-0.16, 0.08], [0.09, 0.08], [0.09, 0.096], [0.074, 0.112], [-0.09, 0.15], [-0.14, 0.15], [-0.16, 0.13]], 0.33, [0, 0, 0], 't1', { turn: [0, -90, 0] }),
    box([0.02, 0.018, 0.07], [-0.13, 0.1, 0.11], BLACK, { r: 0.005, ...row(2, 0.26) }),
    box([0.28, 0.022, 0.024], [0, 0.1, 0.145], BLACK, { r: 0.008 }),
    box([0.24, 0.018, 0.1], [0, 0.012, 0.11], BLACK, { r: 0.006 }),
    box([0.01, 0.01, 0.004], [-0.1, 0.044, 0.091], '#b63a32', { glow: 0.3 }),
    box([0.01, 0.01, 0.004], [-0.08, 0.044, 0.091], '#4c9a5c', { glow: 0.3 }),
  ]),
  app('deep-fryer', 'Deep fat fryer', 'chip pan oil frying basket worktop', [0.27, 0.465, 0.27], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 2000, 'portable') }, put([0, 0, -0.032], [
    box([0.23, 0.02, 0.29], [0, 0.01, -0.01], BLACK),
    box([0.27, 0.16, 0.34], [0, 0.098, -0.01], 't1', { r: 0.016 }),
    box([0.262, 0.05, 0.3], [0, 0.195, 0.005], BLACK, { r: 0.016 }),
    box([0.12, 0.004, 0.09], [0, 0.2215, 0.05], '#b98a46'),
    box([0.16, 0.004, 0.012], [0, 0.2215, -0.045], '#3b3f45', row(3, 0, 0, -0.022)),
    box([0.15, 0.1, 0.06], [0, 0.22, -0.17], CHARCOAL, { r: 0.012 }),
    box([0.034, 0.024, 0.13], [0, 0.185, 0.2], BLACK, { r: 0.009 }),
    knob(0.022, [0.07, 0.07, 0.16], BLACK),
    box([0.014, 0.008, 0.004], [-0.07, 0.07, 0.161], '#c07a2e', { glow: 0.3 }),
  ])),
  app('frying-pan', 'Electric frying pan', 'skillet wok multi cooker paella lid student flat caravan worktop', [0.45, 0.426, 0.093], { stands: 'top', tints: [{ name: 'Pan', tone: CHARCOAL }], ...plug('I', 13, 1500, 'portable', { detachable: true }) }, put([0, 0, -0.032], [
    lathe([[0.1, 0.03], [0.128, 0.03], [0.136, 0], [0.126, 0], [0.118, 0.02]], BLACK),
    lathe([[0, 0.026], [0.14, 0.026], [0.156, 0.034], [0.174, 0.084], [0.181, 0.088], [0.178, 0.093], [0.166, 0.09], [0.15, 0.044], [0.138, 0.038], [0, 0.038]], 't1'),
    box([0.05, 0.02, 0.09], [-0.2, 0.082, 0], BLACK, { r: 0.008, ...row(2, 0.4) }),
    // what it is plugged in by, with its dial: it comes out before the pan is washed
    box([0.07, 0.04, 0.084], [0, 0.05, 0.203], BLACK, { r: 0.01 }),
    lathe([[0.025, 0.068], [0.024, 0.08], [0, 0.081]], LIGHT_GREY, { at: [0, 0, 0.206] }),
    box([0.004, 0.004, 0.016], [0, 0.082, 0.216], '#b63a32'),
    // breakfast
    ...[[-0.062, -0.05], [0.05, -0.066]].flatMap(([x, z]) => [
      flat([[0.046, 0], [0.036, 0.03], [0.008, 0.044], [-0.026, 0.038], [-0.048, 0.012], [-0.04, -0.022], [-0.012, -0.042], [0.026, -0.036]].map(([a, b]): P2 => [x + a, z + b]), 0.006, [0, 0.0405, 0], '#f2efe6'),
      lathe([[0.02, 0.043], [0.014, 0.054], [0, 0.057]], '#e3a02f', { at: [x + 0.004, 0, z] }),
    ]),
    ...[0.03, 0.062, 0.094].map((z, i) => ball([0.11, 0.028, 0.028], [-0.01 + i * 0.006, 0.05, z], i === 1 ? '#8f4c2b' : '#9c5733')),
  ])),
  ...[1, 2].map((n) => {
    const w = n === 1 ? 0.24 : 0.5
    const at = (x: number): V3 => [x - (n - 1) * 0.12, 0, -0.015]
    return app(`hotplate-${n}`, `Hotplate, ${n === 1 ? 'one ring' : 'two rings'}`, 'hot plate boiling electric hob plug in table top cooker stove bedsit caravan', [w, 0.264, 0.08], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 13, n === 1 ? 1500 : 2500, 'portable') }, put([0, 0, -0.002], [
      box([w - 0.03, 0.014, 0.2], [0, 0.007, -0.005], BLACK),
      box([w, 0.05, 0.25], [0, 0.037, -0.005], 't1', { r: 0.008 }),
      ...(n === 1 ? [[0, 0.092]] : [[0, 0.092], [0.235, 0.076]]).flatMap(([x, r]) => [
        lathe([[r + 0.012, 0.061], [r + 0.01, 0.066], [r, 0.068]], CHROME, { at: at(x) }),
        lathe([[r, 0.064], [r, 0.076], [r - 0.006, 0.08], [0.02, 0.079], [0, 0.077]], '#2a2a2c', { at: at(x) }),
      ]),
      ...(n === 1 ? [0] : [-0.12, 0.115]).map((x) => knob(0.017, [x, 0.036, 0.12], BLACK)),
    ]))
  }),
  app('steamer', 'Food steamer', 'vegetables fish healthy tiers baskets worktop', [0.284, 0.248, 0.4], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 13, 900, 'portable') }, [
    lathe([[0, 0], [0.095, 0], [0.1, 0.012], [0.118, 0.085], [0.122, 0.1], [0, 0.102]], 't1'),
    knob(0.02, [0, 0.05, 0.097], CHARCOAL, 0.025),
    // one on another, with what is in them showing through
    ...[0, 1, 2].map((i) => lathe([[0.1, 0.1 + i * 0.075], [0.112, 0.106 + i * 0.075], [0.114, 0.168 + i * 0.075], [0.124, 0.172 + i * 0.075], [0.12, 0.178 + i * 0.075], [0.1, 0.178 + i * 0.075]], '#d3e0e3')),
    ...['#d08a45', '#7f9f63', '#e9dcc6'].map((tone, i) => lathe([[0.1135, 0.109 + i * 0.075], [0.1155, 0.142 + i * 0.075], [0.11, 0.146 + i * 0.075]], tone)),
    box([0.024, 0.014, 0.05], [-0.13, 0.17, 0], '#c9dbe0', { r: 0.004, again: [{ n: 2, by: [0.26, 0, 0] }, { n: 3, by: [0, 0.075, 0] }] }),
    lathe([[0.12, 0.326], [0.11, 0.35], [0.06, 0.374], [0, 0.38]], '#c9dbe0'),
    lathe([[0.01, 0.376], [0.022, 0.392], [0.018, 0.4], [0, 0.4]], CHARCOAL),
  ]),
  app('egg-boiler', 'Egg boiler', 'cooker poacher soft hard boiled breakfast steam worktop', [0.359, 0.185, 0.119], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 3, 360, 'portable') }, put([0.001, 0, -0.002], [
    // six of them stood round the hot plate, and the lid that goes over them put down beside it
    ...put([-0.09, 0, 0], [
      lathe([[0, 0], [0.076, 0], [0.084, 0.008], [0.09, 0.044], [0.084, 0.056], [0.077, 0.058], [0.075, 0.054], [0, 0.054]], 't1'),
      lathe([[0.072, 0.054], [0.07, 0.062], [0, 0.062]], STEEL),
      ...[0, 1, 2, 3, 4, 5].map((i) => lathe([[0, 0], [0.013, 0.004], [0.021, 0.02], [0.019, 0.037], [0.01, 0.053], [0, 0.057]], i % 2 ? '#e6d3b8' : '#c99a72', { at: [mm(Math.sin((i * Math.PI) / 3) * 0.045), 0.06, mm(Math.cos((i * Math.PI) / 3) * 0.045)] })),
      box([0.034, 0.014, 0.012], [0, 0.03, 0.089], CHARCOAL, { r: 0.004 }),
      box([0.01, 0.01, 0.006], [0.036, 0.032, 0.079], '#c4622f', { glow: 0.4, turn: [0, 24, 0] }),
    ]),
    ...put([0.093, 0, 0.004], [lathe([[0.08, 0.002], [0.086, 0], [0.086, 0.012], [0.082, 0.05], [0.062, 0.078], [0.03, 0.089], [0, 0.091]], '#cfe0e6'), lathe([[0.012, 0.088], [0.01, 0.1], [0.018, 0.108], [0.015, 0.117], [0, 0.119]], CHARCOAL)]),
  ])),
  app('bottle-warmer', 'Bottle warmer', 'baby milk feed nursery food worktop', [0.128, 0.137, 0.21], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 3, 300, 'portable') }, put([0, 0, -0.004], [
    lathe([[0, 0], [0.058, 0], [0.064, 0.012], [0.056, 0.1], [0.05, 0.106], [0.044, 0.1], [0.044, 0.06], [0, 0.06]], 't1'),
    lathe([[0, 0.02], [0.034, 0.02], [0.035, 0.15], [0.03, 0.158]], '#e9e6dc'),
    lathe([[0.034, 0.154], [0.034, 0.174], [0.028, 0.178], [0.02, 0.18]], '#7fa3b5'),
    lathe([[0.028, 0.176], [0.018, 0.186], [0.008, 0.194], [0.009, 0.206], [0, 0.21]], '#d8c39b'),
    knob(0.015, [0, 0.042, 0.052], CHARCOAL, 0.021),
  ])),
  app('steriliser', 'Bottle steriliser', 'baby steam sterilizer nursery milk worktop', [0.357, 0.282, 0.325], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('I', 3, 600, 'portable') }, put([0.014, 0, -0.003], [
    lathe([[0, 0], [0.13, 0], [0.136, 0.012], [0.128, 0.075], [0, 0.075]], 't1', { at: [-0.055, 0, 0] }),
    lathe([[0.125, 0.074], [0.13, 0.08], [0.134, 0.23], [0.138, 0.236]], '#c9dbe0', { at: [-0.055, 0, 0] }),
    lathe([[0.138, 0.232], [0.138, 0.246], [0.11, 0.276], [0.05, 0.294], [0, 0.296]], 't1', { at: [-0.055, 0, 0] }),
    box([0.09, 0.03, 0.022], [-0.055, 0.31, 0], '#7fa3b5', { r: 0.009 }),
    knob(0.016, [-0.055, 0.04, 0.122], '#7fa3b5', 0.022),
    // one of the bottles, done
    lathe([[0, 0], [0.032, 0], [0.034, 0.122], [0.032, 0.127]], '#dfe8ea', { at: [0.13, 0, 0.05] }),
    lathe([[0.033, 0.126], [0.033, 0.146], [0.026, 0.15], [0.018, 0.152]], '#7fa3b5', { at: [0.13, 0, 0.05] }),
    lathe([[0.026, 0.148], [0.016, 0.158], [0.008, 0.166], [0.009, 0.178], [0, 0.182]], '#d8c39b', { at: [0.13, 0, 0.05] }),
  ])),
  app('ice-cream-maker', 'Ice cream maker', 'gelato frozen yoghurt sorbet dessert worktop', [0.346, 0.234, 0.287], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 3, 30, 'portable') }, put([0.008, 0, 0.014], [
    // the tub, its clear lid, and what turns the paddle on the top of that
    ...put([-0.065, 0, -0.015], [
      lathe([[0, 0], [0.1, 0], [0.106, 0.012], [0.112, 0.165], [0.106, 0.172]], 't1'),
      lathe([[0.108, 0.166], [0.116, 0.17], [0.116, 0.182], [0.108, 0.19], [0.1, 0.222], [0.06, 0.234], [0, 0.236]], '#cfe0e6'),
      lathe([[0.06, 0.226], [0.062, 0.24], [0.058, 0.276], [0.04, 0.286], [0, 0.287]], CHARCOAL),
      box([0.05, 0.016, 0.03], [0, 0.262, 0.05], '#c9806f', { r: 0.005 }),
      knob(0.017, [0, 0.055, 0.1], CHARCOAL, 0.018),
    ]),
    // two scoops of what it makes
    ...put([0.118, 0, 0.05], [
      lathe([[0, 0], [0.03, 0], [0.03, 0.004], [0.008, 0.01], [0.007, 0.022], [0.034, 0.036], [0.047, 0.062], [0.043, 0.062], [0.03, 0.04], [0, 0.036]], '#c3d5dc'),
      ball([0.056, 0.056, 0.056], [-0.017, 0.069, 0.004], '#ecd9b8'),
      ball([0.056, 0.056, 0.056], [0.017, 0.069, -0.006], '#d9a3a0'),
    ]),
  ])),
  app('ice-maker', 'Ice maker', 'cubes machine cold drinks party worktop', [0.25, 0.356, 0.485], { stands: 'top', above: [oblong(0.25, 0.356), oblong(0.206, 0.2, 0, 0.045), oblong(0.21, 0.056, 0, -0.087), ...drawn(...[[-0.058, 0], [0.012, 0.016], [-0.03, 0.084], [0.054, 0.07]].map(([x, y]) => arc(x, y, 0.025, 20, 290, 4)))], tints: BODY(STAINLESS), ...plug('I', 3, 120, 'portable') }, [
    box([0.2, 0.02, 0.29], [0, 0.01, 0], '#26272a'),
    box([0.25, 0.285, 0.34], [0, 0.1575, 0], 't1', { r: 0.018 }),
    ...grille(0.17, 0.13, [0, 0.13, -0.17]),
    // what it is worked from
    box([0.19, 0.046, 0.006], [0, 0.255, 0.171], GAP, { r: 0.002 }),
    lit(0.05, 0.022, [-0.045, 0.255, 0.174]),
    round(0.008, 0.006, [0.02, 0.255, 0.175], CHROME, row(3, 0.026)),
    // its lid put up, and what it has made so far heaped in the basket
    box([0.206, 0.01, 0.2], [0, 0.3, 0.045], GAP, { r: 0.004 }),
    rod(0.007, 0.17, [0, 0.303, -0.067], CHARCOAL, { turn: [0, 0, 90] }),
    ...tip(-14, [0.303, -0.067], [box([0.21, 0.186, 0.014], [0, 0.398, -0.067], 't1', { r: 0.006 }), box([0.15, 0.12, 0.02], [0, 0.402, -0.067], '#a9c9d8', { r: 0.003 })]),
    box([0.034, 0.034, 0.034], [-0.068, 0.313, -0.022], '#dcebf1', { r: 0.006, turn: [0, 14, 0], again: [{ n: 4, by: [0.045, 0, 0.004] }, { n: 2, by: [0.002, 0, 0.088] }] }),
    box([0.034, 0.034, 0.034], [-0.07, 0.31, 0.022], '#c3dbe6', { r: 0.006, turn: [16, 38, 0], again: [{ n: 4, by: [0.046, 0, -0.003] }, { n: 2, by: [0, 0, 0.088] }] }),
    box([0.034, 0.034, 0.034], [-0.03, 0.334, 0.02], '#e6f1f5', { r: 0.006, turn: [24, 24, 0], again: [{ n: 2, by: [0.05, 0.002, 0.012] }, { n: 2, by: [-0.012, 0, 0.044] }] }),
  ]),
  app('hot-water', 'Hot water dispenser', 'instant boiling one cup tea boiler worktop', [0.186, 0.275, 0.312], { stands: 'top', tints: BODY(BLACK), ...plug('I', 13, 2600, 'portable') }, put([0, 0, 0.012], [
    box([0.18, 0.31, 0.12], [0, 0.155, -0.085], 't1', { r: 0.016 }),
    box([0.18, 0.1, 0.26], [0, 0.262, -0.015], 't1', { r: 0.018 }),
    box([0.186, 0.17, 0.06], [0, 0.12, -0.12], '#a9c9d8', { r: 0.004 }),
    box([0.17, 0.03, 0.26], [0, 0.015, -0.012], 't1', { r: 0.008 }),
    box([0.13, 0.004, 0.11], [0, 0.031, 0.05], STEEL),
    lathe([[0.012, 0.19], [0.016, 0.214]], CHROME, { at: [0, 0, 0.05] }),
    knob(0.022, [0, 0.262, 0.115], CHROME, 0.01),
    ...mug([0, 0.033, 0.05]),
  ])),
  app('carving-knife', 'Carving knife, electric', 'roast meat turkey bread slicer hand held', [0.442, 0.058, 0.094], { stands: 'top', tints: BODY(WHITE_GOODS), above: [oblong(0.232, 0.01, -0.105), oblong(0.2, 0.05, 0.12), oblong(0.014, 0.058, 0.012)], ...plug('II', 3, 120, 'hand-held') }, put([0.001, 0, 0], [
    box([0.2, 0.05, 0.052], [0.12, 0.062, 0], 't1', { r: 0.018 }),
    box([0.05, 0.062, 0.05], [0.18, 0.031, 0], 't1', { r: 0.014 }),
    box([0.03, 0.04, 0.034], [0.02, 0.028, 0], CHARCOAL, { r: 0.008 }),
    box([0.014, 0.08, 0.058], [0.012, 0.05, 0], CHARCOAL, { r: 0.005 }),
    cut([[0.01, 0.045], [-0.2, 0.045], [-0.222, 0.054], [-0.21, 0.068], [0.01, 0.07]], 0.002, [0, 0, -0.002], CHROME, row(2, 0, 0, 0.004)),
    box([0.03, 0.012, 0.02], [0.08, 0.088, 0], CHARCOAL, { r: 0.004 }),
  ])),
  app('tin-opener', 'Tin opener, electric', 'can kitchen worktop', [0.12, 0.163, 0.219], { stands: 'top', tints: BODY(WHITE_GOODS), ...plug('II', 3, 50, 'portable') }, put([0, 0, 0.003], [
    box([0.12, 0.2, 0.08], [0, 0.1, -0.045], 't1', { r: 0.018 }),
    box([0.03, 0.022, 0.13], [0, 0.208, -0.015], CHROME, { r: 0.007 }),
    round(0.014, 0.016, [0, 0.166, 0.001], CHROME),
    box([0.03, 0.012, 0.02], [0, 0.186, 0.004], CHROME, { r: 0.003 }),
    lathe([[0, 0], [0.037, 0], [0.037, 0.008], [0.033, 0.009]], CHROME, { at: [0, 0, 0.04] }),
    lathe([[0.036, 0.008], [0.036, 0.146]], '#b0563c', { at: [0, 0, 0.04] }),
    lathe([[0.037, 0.146], [0.038, 0.154], [0.034, 0.153], [0, 0.152]], CHROME, { at: [0, 0, 0.04] }),
    lathe([[0.034, 0.05], [0.038, 0.05], [0.038, 0.104], [0.034, 0.104]], CREAM, { at: [0, 0, 0.04] }),
  ])),
  app('fridge-under', 'Fridge', 'refrigerator under worktop counter undercounter integrated small cold food milk kitchen', [0.55, 0.58, 0.85], { top: true, solid: true, above: cupboard(0.55, 0.58, 0.05), tints: BODY(WHITE_GOODS), ...COLD }, put([0, 0, -0.002], low(0.55, 0.577, 0.85))),
  app('freezer-under', 'Freezer', 'under worktop counter undercounter integrated small frozen food ice drawers kitchen', [0.55, 0.58, 0.85], { top: true, solid: true, above: [...cupboard(0.55, 0.58, 0.05), star(0.12)], tints: BODY(WHITE_GOODS), ...COLD }, [
    ...put([0, 0, -0.002], low(0.55, 0.577, 0.85)),
    ...flake([0.2, 0.7, 0.288], 0.05),
  ]),
  app('fridge-tall', 'Fridge, tall', 'larder refrigerator upright full height cold food kitchen', [0.6, 0.67, 1.75], { solid: true, above: tall(0.6, 0.67, [0.6, 0.25]), tints: DOORS, ...COLD }, [...cold(0.6, 0.67, 1.75, [[0, 0, 0.6, 1.698, [0.25, -0.05, 0.6]]]), ...cool([0, 1.63, 0.299]), badge([-0.21, 1.63, 0.301])]),
  app('freezer-tall', 'Freezer, tall', 'upright full height frozen ice drawers kitchen garage', [0.6, 0.67, 1.75], { solid: true, above: [...tall(0.6, 0.67, [0.6, -0.25]), star(0.13)], tints: DOORS, ...COLD }, [
    ...cold(0.6, 0.67, 1.75, [[0, 0, 0.6, 1.698, [-0.25, -0.05, 0.6]]]),
    ...cool([0, 1.63, 0.299]),
    ...flake([-0.23, 1.63, 0.301], 0.055),
  ]),
  ...[1, 1.4].map((w) =>
    app(w === 1 ? 'freezer-chest' : 'freezer-chest-large', w === 1 ? 'Chest freezer' : 'Chest freezer, large', 'frozen food ice box lid garage utility', [w, 0.6, 0.86], { solid: true, top: true, above: [oblong(w, 0.6), oblong(w - 0.08, 0.5), star(0.13)], tints: BODY(WHITE_GOODS), ...COLD }, [
      box([w - 0.06, 0.05, 0.48], [0, 0.025, -0.01], '#26272a'),
      box([w, 0.735, 0.56], [0, 0.4125, -0.01], 't1', { r: 0.012 }),
      box([w - 0.02, 0.014, 0.54], [0, 0.784, -0.01], GAP),
      box([w, 0.07, 0.575], [0, 0.825, -0.0125], 't1', { r: 0.016 }),
      box([0.16, 0.03, 0.03], [0, 0.806, 0.285], STEEL, { r: 0.008 }),
      box([0.06, 0.1, 0.012], [-w * 0.3, 0.735, -0.293], STEEL, row(2, w * 0.6)),
      ...put([w / 2 - 0.27, 0, 0], works(0.5, -0.299)),
      // where it breathes, and its lights
      box([0.2, 0.006, 0.004], [w / 2 - 0.15, 0.1, 0.271], GREY, row(6, 0, 0.018)),
      ...['#4c9a5c', '#c07a2e', '#b63a32'].map((tone, i) => box([0.012, 0.012, 0.004], [w / 2 - 0.23 + i * 0.03, 0.24, 0.271], tone, { glow: 0.3 })),
      ...flake([-w / 2 + 0.1, 0.68, 0.271], 0.075),
    ]),
  ),
  app('fridge-freezer', 'Fridge-freezer', 'refrigerator tall integrated cold food larder kitchen', [0.6, 0.67, 1.86], { solid: true, above: [...tall(0.6, 0.67, [0.6, -0.25]), oblong(0.6, 0.29, 0, -0.19), star(0.09, 0, -0.19)], tints: [{ name: 'Doors', tone: STAINLESS }, { name: 'Sides', tone: STEEL }], ...COLD }, [
    ...cold(0.6, 0.67, 1.86, [[0, 0, 0.6, 1.13, [-0.25, -0.3, 0.42]], [0, 1.13, 0.6, 0.678, [-0.25, 0.09, 0.42]]]),
    ...cool([0, 1.74, 0.299]),
    badge([-0.21, 1.74, 0.301]),
    ...flake([0.24, 0.65, 0.301], 0.045),
  ]),
  app('fridge-freezer-american', 'Fridge-freezer, American', 'refrigerator side by side double door large ice water dispenser kitchen', [0.91, 0.74, 1.79], { solid: true, above: [...tall(0.91, 0.74, [0.4, -0.09], [0.51, -0.02]), oblong(0.4, 0.65, -0.255, -0.045), star(0.12, -0.255, -0.045)], tints: [{ name: 'Doors', tone: STAINLESS }, { name: 'Sides', tone: '#5b6065' }], ...plug('I', 13, 250, 'stationary') }, [
    ...cold(0.91, 0.74, 1.79, [[0, 0, 0.4, 1.738, [0.165, 0, 0.8]], [0.4, 0, 0.51, 1.738, [-0.22, 0, 0.8]]]),
    // where the ice and the water come out
    box([0.2, 0.38, 0.006], [-0.27, 1.13, 0.336], GAP, { r: 0.002 }),
    box([0.16, 0.24, 0.004], [-0.27, 1.08, 0.34], '#33383d'),
    box([0.05, 0.05, 0.03], [-0.27, 1.17, 0.352], STEEL, { r: 0.006 }),
    lit(0.1, 0.022, [-0.27, 1.275, 0.34]),
    box([0.16, 0.012, 0.03], [-0.27, 0.955, 0.35], STEEL),
  ]),
  app('fridge-freezer-four', 'Fridge-freezer, four doors', 'refrigerator french style double large wide drawers kitchen', [0.84, 0.72, 1.82], { solid: true, above: [...tall(0.84, 0.72, [0.42, -0.035], [0.42, 0.035]), oblong(0.84, 0.31, 0, -0.205), star(0.1, 0, -0.205)], tints: [{ name: 'Doors', tone: '#5d6166' }, { name: 'Sides', tone: CHARCOAL }], ...plug('I', 13, 200, 'stationary') }, [
    ...cold(0.84, 0.72, 1.82, [[0, 0, 0.42, 1.05, [0.175, -0.12, 0.6]], [0.42, 0, 0.42, 1.05, [-0.175, -0.12, 0.6]], [0, 1.05, 0.42, 0.718, [0.175, 0.11, 0.36]], [0.42, 1.05, 0.42, 0.718, [-0.175, 0.11, 0.36]]]),
    ...cool([-0.22, 1.56, 0.324]),
    ...flake([-0.22, 0.62, 0.326], 0.05),
  ]),
  ...[2, 4].map((n) => {
    const w = n === 2 ? 0.295 : 0.595
    const [inside, step] = [w - 0.075, mm((w - 0.075) / n)]
    // how many shelves of bottles there are, how far apart, and where the lowest is
    const [rows, up, first] = n === 2 ? [6, 0.108, 0.17] : [5, 0.13, 0.166]
    return app(n === 2 ? 'wine-cooler' : 'wine-cooler-wide', n === 2 ? 'Wine cooler, narrow' : 'Wine cooler, wide', 'fridge bottles chiller under worktop glass door kitchen', [w, 0.61, 0.87], { solid: true, top: true, above: [...cupboard(w, 0.61, 0.05), ...Array.from({ length: n * 2 }, (_, i) => disc(0.036, ((i % n) - (n - 1) / 2) * step, i < n ? -0.12 : 0.06, 12))], tints: [{ name: 'Frame', tone: BLACK }], ...plug('I', 13, 90, 'stationary') }, [
      box([w - 0.03, 0.09, 0.5], [0, 0.045, -0.02], '#26272a'),
      box([w, 0.786, 0.526], [0, 0.477, -0.032], 't1', { r: 0.005 }),
      box([w - 0.05, 0.2, 0.014], [0, 0.2, -0.298], '#45494d', { r: 0.003 }),
      box([inside + 0.01, 0.72, 0.004], [0, 0.477, 0.232], '#20242a'),
      box([0.035, 0.78, 0.05], [0.0175 - w / 2, 0.477, 0.258], 't1', { r: 0.004, ...row(2, w - 0.035) }),
      box([inside + 0.008, 0.034, 0.046], [0, 0.105, 0.258], 't1', row(2, 0, 0.742)),
      box([inside + 0.008, 0.01, 0.006], [0, 0.82, 0.25], '#bcd3e6', { glow: 0.5 }),
      // shelves of bottles, with their necks to the front
      box([inside + 0.008, 0.012, 0.036], [0, first, 0.256], '#a87d4e', row(rows, 0, up)),
      lathe([[0.037, 0], [0.0135, 0.022]], '#4f6b52', { at: [mm(-(step * (n - 1)) / 2), mm(first + 0.043), 0.234], turn: [90, 0, 0], again: [{ n, by: [step, 0, 0] }, { n: rows, by: [0, up, 0] }] }),
      ...['#8e3b3f', '#b08d4f'].map((tone, i) => {
        const many = Math.ceil((rows - i) / 2)
        return lathe([[0.0145, 0.016], [0.0145, 0.044], [0, 0.044]], tone, { at: [mm(-(step * (n - 1)) / 2), mm(first + 0.043 + i * up), 0.234], turn: [90, 0, 0], again: [{ n, by: [step, 0, 0] }, { n: many, by: [0, mm(up * 2), 0] }] })
      }),
      ...grip(0.4, [w / 2 - 0.018, 0.52, 0.269]),
    ])
  }),
  app('mini-fridge', 'Mini fridge', 'small refrigerator bedroom hotel minibar drinks office table top', [0.44, 0.49, 0.51], { stands: 'top', top: true, tints: BODY(CREAM), ...plug('I', 13, 70, 'movable') }, put([-0.002, 0, 0], [
    box([0.04, 0.024, 0.04], [-0.16, 0.012, 0.13], BLACK, { r: 0.006, ...four(0.32, -0.3) }),
    // rounded off at its corners, the way they used to be
    cut(soft(0.436, 0.49, 0.034, 3), 0.37, [0, 0.265, -0.045], 't1'),
    cut(soft(0.416, 0.47, 0.03, 3), 0.014, [0, 0.265, 0.142], GAP),
    box([0.436, 0.49, 0.07], [0, 0.265, 0.18], 't1', { r: 0.034 }),
    ...works(0.4, -0.245),
    // a lever to open it, and its hinges
    box([0.034, 0.075, 0.016], [-0.165, 0.36, 0.219], CHROME, { r: 0.004 }),
    box([0.026, 0.15, 0.022], [-0.165, 0.325, 0.234], CHROME, { r: 0.01 }),
    box([0.012, 0.05, 0.03], [0.2155, 0.42, 0.142], CHROME, { r: 0.004, ...row(2, 0, -0.31) }),
    badge([0.09, 0.44, 0.216], 0.12),
  ])),
  app('cool-box', 'Cool box, electric', 'fridge camping caravan van car picnic travel portable drinks 12 volt', [0.45, 0.316, 0.475], { tints: [{ name: 'Body', tone: BLUE }, { name: 'Lid', tone: LIGHT_GREY }], ...plug('II', 3, 60, 'portable') }, put([0, 0, -0.003], [
    box([0.37, 0.03, 0.26], [0, 0.015, 0], CHARCOAL, { r: 0.006 }),
    box([0.4, 0.33, 0.29], [0, 0.185, 0], 't1', { r: 0.022 }),
    box([0.392, 0.012, 0.282], [0, 0.35, 0], GAP),
    box([0.416, 0.072, 0.31], [0, 0.389, 0], 't2', { r: 0.02 }),
    // what drives the cold is in its lid: the warm air is blown out at the top
    box([0.12, 0.008, 0.16], [-0.1, 0.426, 0], CHARCOAL, { r: 0.003 }),
    box([0.1, 0.004, 0.008], [-0.1, 0.4305, -0.056], LIGHT_GREY, row(6, 0, 0, 0.0224)),
    ...flake([0.11, 0.24, 0.146], 0.075),
    box([0.03, 0.03, 0.006], [0.11, 0.39, 0.155], GAP, { r: 0.002 }),
    box([0.01, 0.01, 0.004], [0.11, 0.39, 0.159], '#4c9a5c', { glow: 0.4 }),
    // the handle that it is carried by, up
    cut([[-0.225, 0.3], [-0.225, 0.438], [-0.19, 0.475], [0.19, 0.475], [0.225, 0.438], [0.225, 0.3], [0.211, 0.3], [0.211, 0.432], [0.184, 0.461], [-0.184, 0.461], [-0.211, 0.432], [-0.211, 0.3]], 0.03, [0, 0, 0.02], CHARCOAL),
    rod(0.02, 0.026, [-0.211, 0.31, 0.02], CHARCOAL, { turn: [0, 0, 90], ...row(2, 0.422) }),
  ])),
  ...[0.6, 0.45].map((w) =>
    app(w === 0.6 ? 'dishwasher' : 'dishwasher-slim', w === 0.6 ? 'Dishwasher' : 'Dishwasher, slim', `dish washer plates cutlery under worktop integrated kitchen${w === 0.6 ? ' full size' : ' slimline narrow'}`, [w, 0.6, 0.85], { top: true, solid: true, above: [...cupboard(w, 0.6, 0.044), ...plates(w === 0.6 ? 8 : 6, w - 0.14, 0.4, -0.022)], tints: BODY(WHITE_GOODS), ...plug('I', 13, 2000, 'stationary') }, put([0, 0, -0.003], [
      ...put([0, 0, 0.004], carcass(w, 0.586, 0.82, 't1', 0.045, 0.1)),
      box([w - 0.08, 0.2, 0.012], [0, 0.22, -0.291], '#a9adb0', { r: 0.003 }),
      box([w, 0.034, 0.58], [0, 0.833, -0.006], 't1', { r: 0.008 }),
      box([w - 0.004, 0.118, 0.042], [0, 0.752, 0.275], 't1', { r: 0.006 }),
      box([w - 0.004, 0.585, 0.042], [0, 0.398, 0.275], 't1', { r: 0.008 }),
      // where it is pulled open, and what is pressed
      box([w * 0.36, 0.034, 0.006], [0, 0.722, 0.296], GAP),
      box([w * 0.36 + 0.016, 0.014, 0.012], [0, 0.746, 0.297], 't1', { r: 0.004 }),
      ...[0, 1, 2, 3].map((i) => knob(0.007, [-w / 2 + 0.05 + i * 0.026, 0.772, 0.296], STEEL, 0.004)),
      box([0.075, 0.03, 0.004], [w / 2 - 0.07, 0.772, 0.297], GAP),
      lit(0.034, 0.012, [w / 2 - 0.07, 0.772, 0.299]),
    ])),
  ),
  app('dishwasher-table', 'Dishwasher, table top', 'dish washer compact counter worktop small plates', [0.55, 0.509, 0.44], { stands: 'top', top: true, above: [...cupboard(0.55, 0.509, 0.045), ...plates(7, 0.42, 0.34, -0.022)], tints: BODY(WHITE_GOODS), ...plug('I', 13, 1200, 'stationary') }, put([0, 0, -0.005], [
    ...carcass(0.55, 0.5, 0.44, 't1', 0.04, 0.02),
    box([0.546, 0.078, 0.036], [0, 0.398, 0.232], 't1', { r: 0.006 }),
    box([0.546, 0.33, 0.036], [0, 0.191, 0.232], 't1', { r: 0.008 }),
    box([0.4, 0.21, 0.004], [0, 0.18, 0.251], '#26343d'),
    // plates in their rack behind the glass
    box([0.012, 0.13, 0.003], [-0.14, 0.17, 0.254], '#c9d2d6', { r: 0.001, ...row(8, 0.04) }),
    box([0.36, 0.006, 0.004], [0, 0.112, 0.257], STEEL),
    box([0.16, 0.026, 0.006], [0, 0.332, 0.25], GAP),
    lit(0.05, 0.016, [0.18, 0.4, 0.251]),
    ...[0, 1, 2].map((i) => knob(0.008, [-0.22 + i * 0.032, 0.4, 0.25], STEEL, 0.004)),
  ])),
  ...[0.9, 1.1].map((w) => {
    const [half, side] = [w / 2 - 0.014, mm(w * 0.344)]
    return app(w === 0.9 ? 'range-cooker' : 'range-cooker-wide', w === 0.9 ? 'Range cooker, gas' : 'Range cooker, gas, wide', 'stove oven hob five burners double kitchen farmhouse aga', [w, 0.64, 0.95], { solid: true, tints: [{ name: 'Colour', tone: w === 0.9 ? CREAM : '#3d4f46' }], ...plug('I', 3, 60, 'stationary') }, [
      ...put([0, 0, -0.012], carcass(w, 0.616, 0.89, 't1', 0.04, 0.08)),
      box([w, 0.022, 0.61], [0, 0.9, -0.015], STAINLESS, { r: 0.006 }),
      box([w, 0.05, 0.02], [0, 0.925, -0.31], STAINLESS, { r: 0.004 }),
      // a burner in each corner and a big one in the middle, under what the pans stand on
      ...[[-side, -0.15, 0.036], [-side, 0.12, 0.052], [0, -0.015, 0.07], [side, -0.15, 0.052], [side, 0.12, 0.036]].map(([x, z, r]) => lathe([[r, 0.91], [r - 0.005, 0.926], [0, 0.926]], BLACK, { at: [mm(x), 0, z] })),
      box([w * 0.29, 0.013, 0.012], [-side, 0.9385, -0.255], BLACK, { again: [{ n: 3, by: [side, 0, 0] }, { n: 3, by: [0, 0, 0.24] }] }),
      box([0.012, 0.027, 0.492], [-side - w * 0.14, 0.9305, -0.015], BLACK, { again: [{ n: 3, by: [side, 0, 0] }, { n: 3, by: [mm(w * 0.14), 0, 0] }] }),
      box([w, 0.12, 0.03], [0, 0.822, 0.271], 't1', { r: 0.006 }),
      ...[-0.4, -0.3, -0.2, 0.1, 0.2, 0.3, 0.4].map((k) => knob(0.021, [k * w, 0.822, 0.286], BLACK, 0.026)),
      box([0.1, 0.04, 0.004], [-0.05 * w, 0.822, 0.2865], GAP),
      lit(0.05, 0.016, [-0.05 * w, 0.822, 0.2885]),
      ...[[-1, 0.23, 0.64], [-1, 0.42, 0.31], [1, 0.658, 0.426]].flatMap(([k, h, y]) => [
        box([half, h, 0.034], [(k * w) / 4, y, 0.277], 't1', { r: 0.008 }),
        box([half - 0.13, h * 0.5, 0.004], [(k * w) / 4, y - h * 0.09, 0.295], '#1d2830'),
        ...grip(half - 0.08, [(k * w) / 4, y + h / 2 - 0.045, 0.284], true),
      ]),
    ])
  }),
  app('cooker-gas', 'Cooker, gas', 'stove double oven hob four burners grill freestanding kitchen', [0.6, 0.63, 0.95], { solid: true, tints: [{ name: 'Colour', tone: WHITE_GOODS }], ...plug('I', 3, 40, 'stationary') }, [
    ...put([0, 0, -0.012], carcass(0.6, 0.606, 0.89, 't1', 0.04, 0.06)),
    ...hob(0.6),
    box([0.6, 0.11, 0.03], [0, 0.832, 0.266], 't1', { r: 0.006 }),
    ...[-0.24, -0.16, -0.08, 0.08, 0.16, 0.24].map((x) => knob(0.02, [x, 0.832, 0.281], BLACK, 0.024)),
    ...[[0.23, 0.655], [0.465, 0.3]].flatMap(([h, y]) => [
      box([0.596, h, 0.034], [0, y, 0.272], 't1', { r: 0.008 }),
      box([0.44, h * 0.5, 0.004], [0, y - h * 0.08, 0.29], '#1d2830'),
      ...grip(0.46, [0, y + h / 2 - 0.045, 0.279], true),
    ]),
  ]),
  app('cooker-gas-lid', 'Cooker, gas, with a glass lid', 'stove small narrow oven hob four burners grill freestanding kitchen flat', [0.5, 0.63, 1.35], { solid: true, tints: [{ name: 'Colour', tone: WHITE_GOODS }], ...plug('I', 3, 40, 'stationary') }, [
    ...put([0, 0, -0.012], carcass(0.5, 0.606, 0.89, 't1', 0.04, 0.06)),
    ...hob(0.5),
    // its lid, put up
    box([0.49, 0.44, 0.008], [0, 1.127, -0.29], '#3c4a52', { turn: [-3, 0, 0] }),
    box([0.496, 0.014, 0.014], [0, 1.343, -0.301], STEEL),
    box([0.5, 0.11, 0.03], [0, 0.832, 0.266], 't1', { r: 0.006 }),
    ...[-0.2, -0.12, -0.04, 0.04, 0.12, 0.2].map((x) => knob(0.018, [x, 0.832, 0.281], BLACK, 0.024)),
    box([0.496, 0.56, 0.034], [0, 0.49, 0.272], 't1', { r: 0.008 }),
    box([0.36, 0.29, 0.004], [0, 0.46, 0.29], '#1d2830'),
    ...grip(0.38, [0, 0.725, 0.279], true),
    box([0.496, 0.13, 0.034], [0, 0.137, 0.272], 't1', { r: 0.008 }),
  ]),
  app('cooker-gas-grill', 'Cooker, gas, grill at eye level', 'stove high traditional old hob four burners freestanding kitchen', [0.55, 0.63, 1.5], { solid: true, tints: [{ name: 'Colour', tone: WHITE_GOODS }], ...plug('I', 3, 40, 'stationary') }, [
    ...put([0, 0, -0.012], carcass(0.55, 0.606, 0.89, 't1', 0.04, 0.06)),
    ...hob(0.55),
    box([0.544, 0.36, 0.03], [0, 1.08, -0.297], 't1', { r: 0.006 }),
    box([0.55, 0.26, 0.3], [0, 1.37, -0.165], 't1', { r: 0.012 }),
    // the grill, with its pan pulled out a little
    box([0.44, 0.13, 0.004], [0, 1.37, -0.014], '#191a1c'),
    box([0.4, 0.008, 0.006], [0, 1.418, -0.01], '#c4622f', { glow: 0.3 }),
    box([0.4, 0.03, 0.1], [0, 1.33, 0.025], STEEL, { r: 0.004 }),
    box([0.12, 0.018, 0.05], [0, 1.332, 0.09], BLACK, { r: 0.006 }),
    box([0.55, 0.11, 0.03], [0, 0.832, 0.266], 't1', { r: 0.006 }),
    ...[-0.22, -0.13, -0.04, 0.05, 0.14, 0.23].map((x) => knob(0.02, [x, 0.832, 0.281], CREAM, 0.024)),
    box([0.546, 0.56, 0.034], [0, 0.49, 0.272], 't1', { r: 0.008 }),
    ...grip(0.42, [0, 0.725, 0.279], true),
    box([0.546, 0.13, 0.034], [0, 0.137, 0.272], 't1', { r: 0.008 }),
  ]),
  app('oven', 'Oven', 'single built in integrated electric fan plug cooker under worktop housing 600 kitchen', [0.595, 0.586, 0.595], { h: 0.25, tints: [{ name: 'Front', tone: STAINLESS }], ...plug('I', 13, 2400, 'fixed') }, put([0, 0, -0.002], [
    // the box of it, that goes back into the place for it in a unit under a worktop, and so it is put at the height of that; with a cover behind the fan
    box([0.556, 0.58, 0.512], [0, 0.29, -0.024], '#9ea3a6'),
    ...grille(0.36, 0.3, [0, 0.31, -0.2835], '#84898d'),
    box([0.56, 0.585, 0.012], [0, 0.2965, 0.231], GAP),
    box([0.595, 0.1, 0.034], [0, 0.545, 0.25], 't1', { r: 0.004 }),
    box([0.595, 0.49, 0.034], [0, 0.245, 0.25], 't1', { r: 0.004 }),
    ...[-0.2, 0.2].map((x) => knob(0.024, [x, 0.545, 0.267], BLACK, 0.022)),
    box([0.004, 0.018, 0.004], [-0.2, 0.555, 0.289], CHROME, row(2, 0.4)),
    box([0.15, 0.044, 0.006], [0, 0.545, 0.268], GAP, { r: 0.002 }),
    lit(0.06, 0.02, [0, 0.545, 0.272]),
    // glass, with a shelf and what glows over it and under it
    box([0.53, 0.35, 0.008], [0, 0.215, 0.268], '#111214', { r: 0.003 }),
    box([0.42, 0.24, 0.004], [0, 0.205, 0.2725], '#3a2b22'),
    box([0.4, 0.005, 0.004], [0, 0.305, 0.275], '#c4622f', { glow: 0.25, ...row(2, 0, -0.2) }),
    box([0.41, 0.006, 0.004], [0, 0.19, 0.2755], CHROME),
    box([0.41, 0.004, 0.004], [0, 0.18, 0.2755], STEEL),
    rod(0.009, 0.5, [0, 0.445, 0.286], CHROME, { turn: [0, 0, 90] }),
    box([0.014, 0.014, 0.022], [-0.21, 0.445, 0.274], CHROME, row(2, 0.42)),
  ])),
  app('hob-gas', 'Gas hob', 'four burners rings cooker built in fitted worktop ignition kitchen', [0.58, 0.5, 0.046], { stands: 'top', tints: [{ name: 'Top', tone: STAINLESS }], ...plug('I', 3, 5, 'fixed') }, [
    box([0.58, 0.012, 0.5], [0, 0.006, 0], 't1', { r: 0.005 }),
    ...[[-1, -0.12, 0.036], [-1, 0.1, 0.048], [1, -0.12, 0.036], [1, 0.1, 0.028]].flatMap(([k, z, r]) => [
      lathe([[r + 0.014, 0.011], [r + 0.009, 0.02], [r - 0.003, 0.021]], STEEL, { at: [k * 0.158, 0, z] }),
      lathe([[r, 0.019], [r - 0.003, 0.029], [0, 0.03]], BLACK, { at: [k * 0.158, 0, z] }),
    ]),
    // what the pans stand on, of iron: a frame over each two of them, on four feet
    side([[-0.235, 0.011], [-0.222, 0.011], [-0.218, 0.035], [0.198, 0.035], [0.202, 0.011], [0.215, 0.011], [0.215, 0.046], [-0.235, 0.046]], 0.01, [-0.273, 0, 0], BLACK, { again: [{ n: 2, by: [0.23, 0, 0] }, { n: 2, by: [0.316, 0, 0] }] }),
    box([0.224, 0.009, 0.01], [-0.158, 0.0405, -0.23], BLACK, { again: [{ n: 2, by: [0, 0, 0.44] }, { n: 2, by: [0.316, 0, 0] }] }),
    box([0.224, 0.009, 0.01], [-0.158, 0.0405, -0.12], BLACK, { again: [{ n: 2, by: [0, 0, 0.22] }, { n: 2, by: [0.316, 0, 0] }] }),
    ...[0, 1, 2, 3].map((i) => lathe([[0.018, 0.011], [0.016, 0.034], [0, 0.035]], CHARCOAL, { at: [0, 0, mm(0.2 - i * 0.056)] })),
  ]),
  app('hob-induction', 'Induction hob', 'four rings zones ceramic electric glass touch cooker built in fitted worktop kitchen', [0.59, 0.52, 0.012], { stands: 'top', tints: [{ name: 'Glass', tone: '#131417' }], ...plug('I', 13, 2800, 'fixed') }, [
    box([0.59, 0.008, 0.52], [0, 0.004, 0], 't1', { r: 0.002 }),
    ...[[-0.15, -0.115, 0.08], [-0.15, 0.09, 0.1], [0.15, -0.115, 0.1], [0.15, 0.09, 0.07]].flatMap(([x, z, r]) => [
      lathe([[r, 0.007], [r, 0.011], [r - 0.004, 0.011], [r - 0.004, 0.007]], GREY, { at: [x, 0, z] }),
      box([0.04, 0.004, 0.003], [x, 0.009, z], GREY),
      box([0.003, 0.004, 0.04], [x, 0.01, z], GREY),
    ]),
    // where it is touched
    box([0.012, 0.004, 0.012], [-0.12, 0.009, 0.232], '#9aa0a3', row(6, 0.048)),
    box([0.03, 0.004, 0.014], [0.17, 0.009, 0.232], '#c4622f', { glow: 0.4 }),
  ]),
  ...[1, 2].map((n) =>
    app(`induction-hob-${n}`, `Induction hob, plug-in, ${n === 1 ? 'one ring' : 'two rings'}`, 'portable electric hotplate glass table top cooker caravan', [n * 0.3, 0.37, 0.067], { stands: 'top', tints: BODY(BLACK), ...plug('II', 13, n === 1 ? 2000 : 2800, 'portable') }, [
      box([n * 0.3 - 0.04, 0.012, 0.32], [0, 0.006, 0], '#0f0f10'),
      box([n * 0.3, 0.048, 0.37], [0, 0.034, 0], 't1', { r: 0.008 }),
      box([n * 0.3 - 0.01, 0.006, 0.36], [0, 0.06, 0], '#141518', { r: 0.002 }),
      ...(n === 1 ? [0] : [-0.15, 0.15]).flatMap((x) => [
        lathe([[0.1, 0.062], [0.1, 0.065], [0.096, 0.065], [0.096, 0.062]], '#7c8287', { at: [x, 0, -0.045] }),
        box([0.05, 0.003, 0.003], [x, 0.064, -0.045], '#7c8287'),
        box([0.003, 0.003, 0.05], [x, 0.065, -0.045], '#7c8287'),
        box([0.06, 0.004, 0.02], [x, 0.064, 0.135], LIT, { glow: 0.3 }),
        box([0.014, 0.004, 0.014], [x - 0.08, 0.064, 0.135], '#9aa0a3', row(2, 0.16)),
      ]),
    ]),
  ),
  app('hostess-trolley', 'Hostess trolley, heated', 'food warmer dishes serving dining party wheels keep warm', [0.9, 0.458, 0.872], { top: true, tints: [{ name: 'Wood', tone: TEAK }], ...plug('I', 3, 500, 'movable') }, put([0, 0, -0.009], [
    ball([0.05, 0.06, 0.05], [-0.35, 0.03, 0.17], BLACK, four(0.7, -0.34)),
    box([0.8, 0.48, 0.44], [0, 0.29, 0], 't1', { r: 0.006 }),
    box([0.385, 0.4, 0.012], [-0.196, 0.3, 0.223], 't1', { r: 0.004, ...row(2, 0.392) }),
    box([0.012, 0.09, 0.012], [-0.03, 0.34, 0.232], BRASS, { r: 0.003, ...row(2, 0.06) }),
    box([0.03, 0.27, 0.03], [-0.37, 0.65, 0.19], 't1', four(0.74, -0.38)),
    // the hot top, with its dishes under glass
    box([0.8, 0.1, 0.44], [0, 0.745, 0], 't1', { r: 0.006 }),
    box([0.76, 0.012, 0.4], [0, 0.798, 0], STAINLESS),
    box([0.22, 0.05, 0.34], [-0.25, 0.826, 0], '#b9cdd6', { r: 0.018, ...row(3, 0.25) }),
    box([0.05, 0.02, 0.05], [-0.25, 0.862, 0], BLACK, { r: 0.007, ...row(3, 0.25) }),
    rod(0.012, 0.42, [-0.438, 0.77, 0], BRASS, { turn: [90, 0, 0], ...row(2, 0.876) }),
    box([0.04, 0.014, 0.014], [-0.42, 0.77, -0.16], BRASS, { again: [{ n: 2, by: [0.84, 0, 0] }, { n: 2, by: [0, 0, 0.32] }] }),
    knob(0.018, [0.33, 0.745, 0.22], BLACK),
  ])),
  app('multi-cooker', 'Multi-cooker, pressure', 'electric pot stew rice slow stainless worktop', [0.334, 0.309, 0.317], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 1000, 'portable', { detachable: true }) }, put([0, 0, -0.004], [
    lathe([[0, 0], [0.13, 0], [0.14, 0.012], [0.14, 0.05]], BLACK),
    lathe([[0.139, 0.045], [0.142, 0.05], [0.142, 0.19], [0.139, 0.195]], 't1'),
    lathe([[0.15, 0.185], [0.15, 0.225], [0.142, 0.235], [0.1, 0.268], [0.05, 0.282], [0, 0.284]], BLACK),
    box([0.05, 0.03, 0.09], [-0.142, 0.2, 0], BLACK, { r: 0.01, ...row(2, 0.284) }),
    box([0.12, 0.022, 0.034], [0, 0.306, 0], CHARCOAL, { r: 0.009 }),
    box([0.016, 0.03, 0.026], [-0.044, 0.288, 0], CHARCOAL, row(2, 0.088)),
    lathe([[0.012, 0.25], [0.012, 0.29], [0.018, 0.294], [0.014, 0.306], [0, 0.306]], STEEL, { at: [0, 0, -0.09] }),
    box([0.15, 0.12, 0.03], [0, 0.11, 0.14], GAP, { r: 0.01 }),
    lit(0.06, 0.026, [0, 0.142, 0.156]),
    ...[-0.045, 0, 0.045].flatMap((x) => [0.106, 0.078].map((y) => knob(0.009, [x, y, 0.155], STEEL, 0.004))),
  ])),
  app('soup-maker', 'Soup maker', 'jug blender hot liquidiser worktop', [0.249, 0.228, 0.316], { stands: 'top', tints: BODY(STAINLESS), ...plug('I', 13, 1000, 'portable', { detachable: true }) }, put([-0.002, 0, -0.034], [
    lathe([[0, 0], [0.074, 0], [0.076, 0.012], [0.07, 0.03]], BLACK),
    lathe([[0.07, 0.028], [0.074, 0.034], [0.074, 0.22], [0.07, 0.228]], 't1'),
    lathe([[0.079, 0.222], [0.08, 0.27], [0.07, 0.3], [0.04, 0.314], [0, 0.316]], BLACK),
    rod(0.03, 0.05, [-0.068, 0.216, 0], 't1', { top: 0.012, turn: [0, 0, 58] }),
    cut([[0.06, 0.292], [0.11, 0.29], [0.126, 0.274], [0.122, 0.07], [0.11, 0.056], [0.068, 0.056], [0.068, 0.076], [0.098, 0.08], [0.104, 0.258], [0.06, 0.262]], 0.026, [0, 0, 0], BLACK),
    box([0.046, 0.03, 0.02], [0, 0.262, 0.076], CHARCOAL, { r: 0.004 }),
    lit(0.028, 0.01, [0, 0.264, 0.0865]),
    ...mug([-0.085, 0, 0.11], '#c4692e'),
  ])),
  app('milk-frother', 'Milk frother', 'latte cappuccino hot chocolate jug worktop', [0.191, 0.116, 0.188], { stands: 'top', tints: BODY(BLACK), ...plug('I', 3, 500, 'portable') }, put([0.002, 0, 0], [
    ...put([-0.04, 0, 0], [
      lathe([[0, 0], [0.056, 0], [0.058, 0.012], [0.052, 0.02], [0.046, 0.021]], CHROME),
      lathe([[0.049, 0.018], [0.051, 0.026], [0.051, 0.146], [0.048, 0.15]], 't1'),
      lathe([[0.05, 0.146], [0.053, 0.15], [0.053, 0.16], [0.044, 0.169], [0, 0.171]], '#c3d5dc'),
      lathe([[0.01, 0.168], [0.013, 0.188], [0, 0.188]], 't1'),
      knob(0.011, [0, 0.05, 0.046], CHROME, 0.009),
    ]),
    // coffee, with the milk on it and the froth on that
    ...put([0.063, 0, 0.022], [
      lathe([[0, 0], [0.022, 0], [0.026, 0.05]], '#6b4630'),
      lathe([[0.026, 0.05], [0.029, 0.092]], '#c99f78'),
      lathe([[0.029, 0.092], [0.03, 0.104], [0.022, 0.116], [0, 0.12]], CREAM),
    ]),
  ])),
  app('coffee-grinder', 'Coffee grinder', 'beans burr mill barista worktop', [0.132, 0.17, 0.324], { stands: 'top', tints: BODY(STAINLESS), ...plug('II', 3, 150, 'portable') }, put([0, 0, -0.005], [
    box([0.13, 0.02, 0.16], [0, 0.01, 0], BLACK, { r: 0.006 }),
    box([0.12, 0.13, 0.07], [0, 0.08, -0.04], 't1', { r: 0.014 }),
    box([0.13, 0.075, 0.15], [0, 0.17, 0], 't1', { r: 0.018 }),
    lathe([[0.04, 0.205], [0.044, 0.212], [0.06, 0.29], [0, 0.29]], '#4a3021'),
    lathe([[0.056, 0.284], [0.064, 0.287], [0.066, 0.31], [0.057, 0.322], [0, 0.324]], BLACK),
    lathe([[0, 0.02], [0.032, 0.02], [0.036, 0.09], [0.033, 0.09], [0.031, 0.07], [0, 0.074]], STEEL, { at: [0, 0, 0.034] }),
    lathe([[0.012, 0.12], [0.022, 0.134]], BLACK, { at: [0, 0, 0.034] }),
    knob(0.018, [0, 0.168, 0.075], BLACK),
  ])),
  app('coffee-beans', 'Coffee machine, bean to cup', 'automatic grinder espresso latte maker worktop', [0.26, 0.42, 0.37], { stands: 'top', tints: BODY(BLACK), ...plug('I', 13, 1450, 'movable') }, put([0, 0, 0.01], [
    // three pieces and not one, or its foot would hide the rest of it on the drawing of a wall
    side([[-0.21, 0], [0.19, 0], [0.2, 0.01], [0.2, 0.046], [0.194, 0.05], [-0.22, 0.05], [-0.22, 0.01]], 0.26, [0, 0, 0], 't1'),
    box([0.26, 0.126, 0.28], [0, 0.113, -0.08], 't1'),
    side([[-0.22, 0.176], [0.148, 0.176], [0.16, 0.19], [0.16, 0.31], [0.142, 0.33], [-0.21, 0.33], [-0.22, 0.32]], 0.26, [0, 0, 0], 't1'),
    box([0.21, 0.004, 0.13], [0, 0.051, 0.122], STEEL),
    box([0.15, 0.03, 0.12], [-0.03, 0.34, -0.1], '#4a3021', { r: 0.006 }),
    box([0.17, 0.016, 0.14], [-0.03, 0.362, -0.1], '#5d6a70', { r: 0.006 }),
    box([0.2, 0.06, 0.004], [0, 0.285, 0.161], GAP),
    lit(0.08, 0.03, [0, 0.285, 0.164]),
    knob(0.014, [-0.075, 0.285, 0.163], STEEL),
    knob(0.014, [0.075, 0.285, 0.163], STEEL),
    box([0.07, 0.06, 0.05], [0, 0.165, 0.135], STEEL, { r: 0.008 }),
    lathe([[0, 0.054], [0.024, 0.054], [0.034, 0.1], [0.031, 0.1], [0.03, 0.094], [0, 0.0945]], WHITE_GOODS, { at: [0, 0, 0.135] }),
  ])),
  app('boiling-tap', 'Boiling water tap', 'instant hot kitchen sink three in one tank under', [0.076, 0.209, 0.417], { stands: 'top', tints: [{ name: 'Tap', tone: CHROME }], ...plug('I', 13, 1500, 'fixed') }, put([-0.01, 0, 0.017], [
    lathe([[0, 0], [0.027, 0], [0.027, 0.008], [0.02, 0.012], [0.02, 0.09], [0.015, 0.1], [0.01, 0.1]], 't1', { at: [0, 0, -0.095] }),
    rod(0.012, 0.23, [0, 0.21, -0.095], 't1'),
    lathe([[0.019, 0.077], [0.023, 0.078], [0.023, 0.087], [0.019, 0.088]], '#b63a32', { at: [0, 0, -0.095] }),
    rod(0.013, 0.03, [0.03, 0.05, -0.095], 't1', { turn: [0, 0, -90] }),
    box([0.01, 0.075, 0.012], [0.041, 0.079, -0.095], 't1', { r: 0.004 }),
    box([0.016, 0.014, 0.018], [0.041, 0.113, -0.095], '#b63a32', { r: 0.004 }),
    ...tube(0.012, [...arc(-0.01, 0.32, 0.085, 180, 0, 9).map(([z, y]): V3 => [0, mm(y), mm(z)]), [0, 0.27, 0.075]], 't1'),
  ])),
]
