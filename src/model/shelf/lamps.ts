// Lamps that plug in.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { arc, bar, face, moved, side, slab, tripod, wrote } from './shaped'
import { BLACK, BRASS, CERAMIC, CHARCOAL, CHROME, DARK_WOOD, DEEP_GREEN, DEEP_LEAF, FERN, GLASS, LEAF, MUSTARD, OAK, PINE, SOIL, STAINLESS, STEEL, TERRACOTTA, WALNUT, WHITE } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const lamp = family('asset', 'Lamps', 'APP')

/** What a bulb and the inside of a shade are like when they are on. */
const LIT = '#fff1cf'
const SHADE = '#efdfbf'
const CREAMY = '#ece4d0'
/** A shade that is open at the top and at the foot: how far out it is at the foot and at the top, and from one height to another. `held`: how high the two thin bars are that go across it and carry it. */
const shade = (r0: number, r1: number, y0: number, y1: number, held: number, { at = [0, 0, 0], glow = 0.45 }: { at?: V3; glow?: number } = {}): Shape[] => {
  const wide = 2 * (r0 + ((r1 - r0) * (held - y0)) / (y1 - y0)) - 0.003
  const middle: V3 = [at[0], at[1] + held, at[2]]
  return [
    lathe([[r0, y0], [r1, y1], [r1 - 0.003, y1], [r0 - 0.003, y0], [r0, y0]], 't1', { at, glow }),
    box([wide, 0.004, 0.004], middle, BRASS),
    box([0.004, 0.004, wide], middle, BRASS),
  ]
}
/** What is seen on the inside of a shade or a bowl, given from its middle out to its rim: a skin with a back to it, since a thing that is turned always looks outward. `back`: where its back is, over it for a shade and under it for a bowl. */
const lining = (pts: P2[], back: number, more: { at?: V3; turn?: V3; glow: number }, tone = LIT) => {
  const other = pts.map(([x, y]): P2 => [x, y + back])
  return lathe(back > 0 ? [...pts, ...other.reverse()] : [...other, ...[...pts].reverse()], tone, more)
}
/** A bulb in the middle of a shade, on its holder: how high it is, and how big. */
const bulb = (y: number, big = 0.06, at: [number, number] = [0, 0]): Shape[] => [rod(mm(big * 0.3), big * 0.6, [at[0], y - big * 0.75, at[1]], CHARCOAL), ball([big, big * 1.2, big], [at[0], y, at[1]], LIT, { glow: 1 })]
/** The head of a lamp that is pointed at something, tipped so many degrees: the metal outside, white inside, and what shines. Its place is the middle of its rim. */
const head = (r: number, long: number, at: V3, tip: number, tone = 't1'): Shape[] => {
  const turn: V3 = [-tip, 0, 0]
  const shell: P2[] = [[r * 0.93, 0], [r, 0], [r * 0.93, long * 0.3], [r * 0.5, long * 0.72], [r * 0.36, long * 0.95], [0, long]]
  return [
    lathe(shell, tone, { at, turn }),
    lining([[0, long * 0.5], [r * 0.46, long * 0.42], [r * 0.93, 0]], 0.004, { at, turn, glow: 0.75 }, '#f4efe2'),
    ball([r * 0.8, r * 0.8, r * 0.8], [at[0], at[1] + long * 0.24 * Math.cos((tip * Math.PI) / 180), at[2] - long * 0.24 * Math.sin((tip * Math.PI) / 180)], LIT, { glow: 1 }),
  ]
}
/** A strip of steel bent along a line of places, [across, up], so wide and so thick. It weighs no more than a few lengths of rod, and can go round in a true bow. */
const bow = (places: P2[], wide: number, thick: number, tone: string): Shape => {
  const edge = (way: 1 | -1) =>
    places.map(([x, y], i): P2 => {
      const [[a, b], [c, d]] = [places[Math.max(i - 1, 0)], places[Math.min(i + 1, places.length - 1)]]
      const k = (way * thick) / 2 / Math.hypot(c - a, d - b)
      return [mm(x + (b - d) * k), mm(y + (c - a) * k)]
    })
  return cut([...edge(1), ...edge(-1).reverse()], wide, [0, 0, 0], tone)
}
/** A round foot that is heavy enough to hold it up, and what stands on it. */
const foot = (r: number, thick: number, tone: string, at?: V3) => lathe([[0, 0], [r, 0], [r, thick * 0.6], [r * 0.94, thick], [0, thick]], tone, at ? { at } : undefined)
/** A rod that is bent: from one place to the next. Each length goes on past a corner by as much as closes it on the outside. */
const bend = (r: number, tone: string, places: V3[]): Shape[] => {
  const ways = places.slice(1).map((to, i): V3 => {
    const [x, y, z] = [0, 1, 2].map((j) => to[j] - places[i][j])
    const long = Math.hypot(x, y, z)
    return [x / long, y / long, z / long]
  })
  const over = (i: number) => {
    const [a, b] = [ways[i - 1], ways[i]]
    const c = a && b ? a[0] * b[0] + a[1] * b[1] + a[2] * b[2] : 1
    return r * Math.sqrt((1 - c) / (1 + c))
  }
  const past = ([x, y, z]: V3, [a, b, c]: V3, by: number): V3 => [x + a * by, y + b * by, z + c * by]
  return ways.map((way, i) => bar(r, past(places[i], way, -over(i)), past(places[i + 1], way, over(i + 1)), tone))
}

const small = (watts: number, more?: { sort?: 'portable' | 'fixed'; fuse?: number }) => ({ elec: { cls: 'II' as const, fuse: 3, watts, sort: 'portable' as const, ...more } })
const COLOURS = (a: string, b: string, first = 'Shade', second = 'Base') => [{ name: first, tone: a }, { name: second, tone: b }]

/** Which way a place on a ball is from its middle, by how far up it is and how far round from the front, in degrees. */
const way = (up: number, round: number): V3 => {
  const [a, b] = [(up * Math.PI) / 180, (round * Math.PI) / 180]
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]
}
/** Land on a globe: a smaller ball inside it, that comes through by a hair where it is to be seen. */
const land = (r: number, middle: number, [x, y, z]: V3, across: number, high: number, tone: string, out: number): Shape => {
  const by = r + out - Math.hypot(across * Math.hypot(x, z), high * y) / 2
  return ball([across, high, across], [x * by, middle + y * by, z * by], tone, { glow: 0.5 })
}
/** Something round that lies flat on a ball: how far out from the middle of it, how far up and how far round it is, in degrees, how high the middle is, and how big and how thick it is. */
const spot = (r: number, up: number, round: number, middle: number, big: number, thick: number, tone: string, more: Pick<Shape, 'glow'> & { top?: number }): Shape => {
  const [x, y, z] = way(up, round)
  return rod(big, thick, [r * x, middle + r * y, r * z], tone, { turn: [90 - up, round, 0], ...more })
}
/** Threads of glass from one place out to the next, thinner all the way, so many of them round the middle, with a light at the end of each. `round`: where the first of them is. */
const strands = (n: number, round: number, places: P2[]): Shape[] => {
  const last = places.length - 1
  const [x, y] = places[last]
  const [px, , pz] = way(0, 90 + round)
  const half = (i: number) => mm(0.002 * (1 - i / last))
  return [
    ...places.slice(1).map(([bx, by], i) => {
      const [ax, ay] = places[i]
      const end: P2[] = i + 1 === last ? [[bx, by]] : [[bx + half(i + 1), by], [bx - half(i + 1), by]]
      return cut([[ax - half(i), ay], [ax + half(i), ay], ...end], 0.003, [0, 0, 0], 't1', { glow: 0.5, ...(round ? { turn: [0, round, 0] } : {}), ...ring(n) })
    }),
    box([0.009, 0.009, 0.009], [px * x, y, pz * x], 't1', { glow: 1, r: 0.003, ...ring(n) }),
  ]
}
/** How twigs are drawn from above: so many of them, to so far out. */
const spiky = (r: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [arc(r, (i * 360) / n, 0, 1)[0], arc(r * 0.16, ((i + 0.5) * 360) / n, 0, 1)[0]]).flat().map(([x, y]) => [mm(x), mm(y)])
/** A star with five points, one of them up. */
const starry = (r: number): P2[] => [0, 1, 2, 3, 4].flatMap((i) => [arc(r, 90 + i * 72, 90 + i * 72, 1)[0], arc(r * 0.45, 126 + i * 72, 126 + i * 72, 1)[0]])
/** A wire that hangs in loops from hooks along a wall, so far from one to the next, and so many bulbs on each. */
const strung = (loops: number, wide: number, each: number): Shape[] => {
  const low = 0.1 + wide * 0.05
  const sag = (x: number) => 0.352 - low * (1 - (2 * x) ** 2)
  // it goes straight from one quarter of a loop to the next, and that is where a bulb hangs from
  const wire = (x: number) => sag(Math.floor(x * 4) / 4) + (x * 4 - Math.floor(x * 4)) * (sag((Math.floor(x * 4) + 1) / 4) - sag(Math.floor(x * 4) / 4))
  const along = [-0.5, -0.25, 0, 0.25, 0.5]
  const first = (-wide * (loops - 1)) / 2
  return [
    cut([...along.map((x): P2 => [x * wide, sag(x)]), ...[...along].reverse().map((x): P2 => [x * wide, sag(x) - 0.01])], 0.008, [first, 0, 0.001], '#2f3a34', row(loops, wide)),
    ...Array.from({ length: each }, (_, i) => {
      const x = (i + 0.5) / each - 0.5
      return box([0.062, 0.084, 0.062], [first + x * wide, wire(x) - 0.045, 0.001], 't1', { r: 0.024, glow: 1, ...row(loops, wide) })
    }),
    // what is left hanging at one end, down to its plug
    box([0.008, 0.31, 0.008], [(-loops * wide) / 2 + 0.004, 0.195, 0.001], '#2f3a34'),
    box([0.045, 0.06, 0.04], [(-loops * wide) / 2 + 0.0225, 0.03, -0.009], '#2f3a34', { r: 0.004 }),
  ]
}
/** Glass tube bent to a shape and lit. */
const tube = (pts: P2[], at: V3, tone: string) => cut(pts, 0.016, at, tone, { glow: 1 })
/** A tube bent to a hoop with its corners taken off: so wide, so high, so much off each corner, so thick. A hair is left open where it meets. */
const hoop = (w: number, h: number, c: number, t: number, y = 0): P2[] => {
  const e = c + 0.41 * t
  return [[c, y], [w - c, y], [w, y + c], [w, y + h - c], [w - c, y + h], [c, y + h], [0, y + h - c], [0, y + c + 0.001], [t, y + e + 0.001], [t, y + h - e], [e, y + h - t], [w - e, y + h - t], [w - t, y + h - e], [w - t, y + e], [w - e, y + t], [e, y + t], [t, y + e], [0, y + c]]
}
/** The letter P in tube: a stem, and a hoop on the upper half of it. */
const pea = (w: number, h: number, c: number, t: number): P2[] => {
  const y = h * 0.42
  const e = c + 0.41 * t
  return [[0, 0], [t, 0], [t, y], [w - c, y], [w, y + c], [w, h - c], [w - c, h], [0, h], [0, y + t + 0.001], [t, y + t + 0.001], [t, h - t], [w - e, h - t], [w - t, h - e], [w - t, y + e], [w - e, y + t], [0, y + t]]
}
/** Half a heart in tube, from the dip at the top round to its foot: `way` is 1 for the right half and -1 for the left. */
const heart = (r: number, t: number, way: number): P2[] => {
  const out = Array.from({ length: 14 }, (_, i): P2 => {
    const a = (i / 13) * Math.PI
    return [r * Math.sin(a) ** 3, 0.187 + r * 0.92 * ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16)]
  })
  // as far in from it all the way round, down to where the two halves meet
  const inner = out.slice(1, -1).flatMap(([x, y], i): P2[] => {
    const [ax, ay] = out[i]
    const [bx, by] = out[i + 2]
    const far = Math.hypot(bx - ax, by - ay)
    const within = x + ((by - ay) / far) * t
    return within > 0.004 ? [[within, y - ((bx - ax) / far) * t]] : []
  })
  const [[ax, ay], [bx, by]] = inner.slice(-2)
  return [...out, [0, by - ((by - ay) / (bx - ax)) * bx] as P2, ...inner.reverse(), [0, out[0][1] - t * 1.25] as P2].map(([x, y]) => [way * x, y])
}
/** A twig from one place to another, and so many of them round the middle. */
const twig = (thick: number, from: V3, to: V3, n = 1): Shape => {
  const { turn, at } = bar(thick, from, to, 't1')
  return box([thick, Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), thick], at, 't1', { ...(turn ? { turn } : {}), ...(n > 1 ? ring(n) : {}) })
}

// The face of each of them that things are put on: how far it is tipped back, and how far up and forward its foot is.
const soft = face(-12, 1.68, 0) // studio light
const can = face(-28, 2.08, 0) // coloured lights

export const LAMPS: LibThing[] = [
  lamp('table-lamp', 'Table lamp', 'light round pot side bedside lounge living sideboard ceramic shade', [0.32, 0.32, 0.52], { stands: 'top', tints: COLOURS(SHADE, '#5f7f86'), ...small(10) }, [
    lathe([[0, 0], [0.058, 0], [0.06, 0.012], [0.052, 0.02], [0.084, 0.06], [0.096, 0.11], [0.086, 0.165], [0.05, 0.215], [0.026, 0.235], [0.022, 0.262], [0, 0.262]], 't2'),
    rod(0.008, 0.08, [0, 0.3, 0], BRASS),
    ...bulb(0.38),
    ...shade(0.16, 0.125, 0.29, 0.52, 0.33),
  ]),
  lamp('table-lamp-slim', 'Table lamp, slim stand', 'light side bedside lounge living sideboard brass metal coned shade', [0.27, 0.27, 0.5], { stands: 'top', tints: COLOURS(DEEP_GREEN, BRASS), ...small(8) }, [
    foot(0.075, 0.016, 't2'),
    rod(0.007, 0.3, [0, 0.165, 0], 't2'),
    ball([0.03, 0.03, 0.03], [0, 0.17, 0], 't2'),
    ...bulb(0.36, 0.055),
    ...shade(0.135, 0.06, 0.3, 0.48, 0.325, { glow: 0.15 }),
    lining([[0, 0.462], [0.05, 0.46], [0.128, 0.302]], 0.006, { glow: 0.8 }),
    rod(0.062, 0.006, [0, 0.47, 0], 't1'),
    rod(0.008, 0.028, [0, 0.486, 0], 't2'),
  ]),
  lamp('table-lamp-wood', 'Table lamp, wooden block, square shade', 'light side bedside lounge living sideboard oak modern', [0.26, 0.26, 0.48], { stands: 'top', tints: COLOURS(SHADE, OAK), ...small(10) }, [
    box([0.11, 0.2, 0.11], [0, 0.1, 0], 't2', { r: 0.006 }),
    rod(0.009, 0.12, [0, 0.255, 0], BLACK),
    ...bulb(0.36, 0.055),
    box([0.26, 0.21, 0.005], [0, 0.375, -0.1275], 't1', { glow: 0.45, ...row(2, 0, 0, 0.255) }),
    box([0.005, 0.21, 0.25], [-0.1275, 0.375, 0], 't1', { glow: 0.45, ...row(2, 0.255) }),
    box([0.252, 0.006, 0.012], [0, 0.29, 0], BLACK),
  ]),
  lamp('table-lamp-dome', 'Table lamp, dome', 'light mushroom retro side bedside lounge living', [0.302, 0.302, 0.34], { stands: 'top', tints: COLOURS(MUSTARD, CERAMIC, 'Dome'), ...small(8) }, [
    lathe([[0, 0], [0.095, 0], [0.098, 0.012], [0.07, 0.03], [0.042, 0.08], [0.036, 0.15], [0.042, 0.2], [0.02, 0.206], [0.02, 0.23], [0, 0.23]], 't2'),
    lining([[0, 0.225], [0.09, 0.215], [0.143, 0.176]], 0.006, { glow: 0.9 }),
    lathe([[0.137, 0.175], [0.151, 0.175], [0.151, 0.19], [0.143, 0.235], [0.118, 0.285], [0.076, 0.322], [0.03, 0.338], [0, 0.34]], 't1', { glow: 0.3 }),
  ]),
  lamp('bankers-lamp', 'Desk lamp, brass with a green shade', 'light reading library study office bankers solicitor traditional pull cord', [0.27, 0.155, 0.337], { stands: 'top', tints: COLOURS('#2f6b4c', BRASS), ...small(8) }, moved([0, 0, -0.008], [
    slab([[-0.1, -0.055], [-0.085, -0.07], [0.085, -0.07], [0.1, -0.055], [0.1, 0.055], [0.085, 0.07], [-0.085, 0.07], [-0.1, 0.055]], 0.016, 0.008, 't2'),
    slab([[-0.07, -0.045], [0.07, -0.045], [0.07, 0.045], [-0.07, 0.045]], 0.012, 0.022, 't2'),
    lathe([[0, 0.028], [0.022, 0.028], [0.012, 0.045], [0.012, 0.09], [0.018, 0.1], [0.01, 0.115], [0.01, 0.23], [0, 0.23]], 't2', { at: [0, 0, -0.02] }),
    ...bend(0.006, 't2', [[0, 0.22, -0.02], [0, 0.285, -0.042], [0, 0.322, -0.014]]),
    // half a tube of glass, and the light in it
    side([...arc(0.075, 0, 180, 10, [0.01, 0.262]), ...arc(0.069, 180, 0, 10, [0.01, 0.262])], 0.27, 0, 't1', { glow: 0.35 }),
    side(arc(0.07, 0, 180, 9, [0.01, 0.262]), 0.008, -0.13, 't2', row(2, 0.26)),
    rod(0.018, 0.254, [0, 0.29, 0.01], LIT, { turn: [0, 0, 90], glow: 1 }),
    bar(0.002, [0.075, 0.326, 0.04], [0.075, 0.17, 0.04], 't2'),
    ball([0.012, 0.016, 0.012], [0.075, 0.165, 0.04], 't2'),
  ])),
  lamp('bedside-lamp', 'Bedside lamp', 'light bedroom table hotel guest small fabric', [0.2, 0.2, 0.36], { stands: 'top', tints: COLOURS(SHADE, CERAMIC), ...small(6) }, [
    lathe([[0, 0], [0.062, 0], [0.066, 0.008], [0.05, 0.05], [0.028, 0.12], [0.016, 0.17], [0, 0.17]], 't2'),
    rod(0.006, 0.05, [0, 0.19, 0], BRASS),
    ...bulb(0.26, 0.05),
    ...shade(0.1, 0.085, 0.2, 0.36, 0.22),
    box([0.012, 0.006, 0.016], [0, 0.045, 0.053], CHARCOAL),
  ]),
  lamp('desk-lamp', 'Desk lamp, arm that moves', 'light reading study office task work drawing spring jointed', [0.18, 0.41, 0.464], { stands: 'top', tints: [{ name: 'Lamp', tone: '#3f5a68' }], ...small(10) }, moved([0, 0, 0.009], [
    foot(0.09, 0.024, 't1', [0, 0, -0.09]),
    rod(0.012, 0.05, [0, 0.045, -0.09], CHROME),
    bar(0.005, [-0.012, 0.062, -0.09], [-0.012, 0.29, -0.2], CHROME, row(2, 0.024)),
    bar(0.005, [-0.012, 0.29, -0.2], [-0.012, 0.45, 0.03], CHROME, row(2, 0.024)),
    bar(0.007, [0, 0.08, -0.099], [0, 0.17, -0.142], STEEL),
    ...[[0.064, -0.09], [0.29, -0.2], [0.45, 0.03]].map(([y, z]) => rod(0.014, 0.036, [0, y, z], 't1', { turn: [0, 0, 90] })),
    bar(0.009, [0, 0.45, 0.03], [0, 0.44, 0.07], 't1'),
    ...head(0.075, 0.14, [0, 0.32, 0.13], 28),
  ])),
  lamp('desk-lamp-flat', 'Desk lamp, flat bar of light', 'led reading study office task work modern folding dimmer', [0.45, 0.15, 0.414], { stands: 'top', tints: [{ name: 'Lamp', tone: CHARCOAL }], ...small(9) }, moved([-0.005, 0, 0], [
    box([0.2, 0.018, 0.15], [-0.12, 0.009, 0], 't1', { r: 0.006 }),
    box([0.036, 0.4, 0.014], [-0.19, 0.205, -0.045], 't1', { r: 0.004 }),
    rod(0.014, 0.04, [-0.19, 0.4, -0.045], STEEL, { turn: [0, 0, 90] }),
    box([0.45, 0.013, 0.046], [0.005, 0.408, -0.01], 't1', { r: 0.004 }),
    box([0.38, 0.004, 0.034], [0.03, 0.4005, -0.01], LIT, { glow: 1 }),
    box([0.012, 0.003, 0.012], [-0.12, 0.0195, 0.045], '#8fc0de', { glow: 0.9, ...row(4, 0.024) }),
  ])),
  lamp('clip-lamp', 'Clip-on lamp', 'light clamp desk shelf bed reading bendy neck', [0.104, 0.184, 0.336], { stands: 'top', tints: [{ name: 'Lamp', tone: '#a9443a' }], ...small(6) }, moved([0, 0, -0.019], [
    box([0.05, 0.012, 0.1], [0, 0.006, -0.02], 't1', { r: 0.003 }),
    box([0.05, 0.012, 0.1], [0, 0.044, -0.024], 't1', { r: 0.003, turn: [16, 0, 0] }),
    rod(0.015, 0.04, [0, 0.027, -0.035], STEEL, { turn: [0, 0, 90] }),
    ...bend(0.006, STEEL, [[0, 0.046, -0.04], [0, 0.125, -0.057], [0, 0.198, -0.059], [0, 0.262, -0.043], [0, 0.305, -0.015], [0, 0.325, 0.03]]),
    ...head(0.052, 0.095, [0, 0.245, 0.062], 20),
  ])),
  lamp('floor-lamp', 'Floor lamp', 'standard light lounge living corner standing tall fabric shade', [0.42, 0.42, 1.56], { tints: COLOURS(SHADE, BRASS, 'Shade', 'Stand'), ...small(12) }, [
    foot(0.14, 0.024, 't2'),
    rod(0.011, 1.24, [0, 0.64, 0], 't2'),
    rod(0.02, 0.03, [0, 0.8, 0], 't2'),
    ...bulb(1.37, 0.07),
    ...shade(0.21, 0.165, 1.26, 1.56, 1.545),
    rod(0.008, 0.02, [0, 1.548, 0], 't2'),
    rod(0.005, 0.32, [0, 1.4, 0], 't2'),
  ]),
  lamp('floor-lamp-arc', 'Floor lamp, arc', 'light over a sofa table lounge living curved marble bow', [1.165, 0.33, 1.958], { tints: [{ name: 'Lamp', tone: STAINLESS }], ...small(12) }, moved([-0.002, 0, 0], [
    rod(0.16, 0.05, [-0.42, 0.025, 0], '#dedbd4'),
    rod(0.022, 0.06, [-0.42, 0.075, 0], 't1'),
    // up from the foot to the top of the bow, and down over the sofa
    bow([...[180, 168, 156, 145, 134, 124, 114, 105, 97].map((t) => arc(1, t, t, 1)[0]).map(([x, y]): P2 => [0.12 + x * 0.54, 0.08 + y * 1.87]), ...arc(1, 90, 0, 6).map(([x, y]): P2 => [0.12 + x * 0.3, 1.67 + y * 0.28])], 0.026, 0.016, 't1'),
    lathe([[0.154, 1.5], [0.165, 1.5], [0.155, 1.56], [0.12, 1.625], [0.06, 1.665], [0, 1.675]], 't1', { at: [0.42, 0, 0] }),
    lining([[0, 1.61], [0.09, 1.595], [0.156, 1.501]], 0.006, { at: [0.42, 0, 0], glow: 0.7 }),
    ball([0.08, 0.08, 0.08], [0.42, 1.55, 0], LIT, { glow: 1 }),
  ])),
  lamp('floor-lamp-tripod', 'Floor lamp on three legs', 'tripod light lounge living corner standing wood', [0.494, 0.504, 1.5], { tints: COLOURS(SHADE, OAK, 'Shade', 'Legs'), ...small(12) }, moved([0, 0, 0.032], [
    ...tripod(0.014, 0.27, 1.17, 't2'),
    lathe([[0, 1.1], [0.045, 1.1], [0.05, 1.12], [0.045, 1.17], [0, 1.175]], BRASS),
    rod(0.009, 0.1, [0, 1.21, 0], BRASS),
    ...bulb(1.33, 0.07),
    ...shade(0.22, 0.19, 1.2, 1.5, 1.27),
  ])),
  lamp('uplighter', 'Floor lamp, uplighter', 'standing light lounge living corner ceiling reading arm mother and child', [0.374, 0.31, 1.8], { tints: [{ name: 'Lamp', tone: BRASS }], ...small(25) }, moved([-0.031, 0, 0], [
    foot(0.14, 0.024, 't1'),
    rod(0.012, 1.68, [0, 0.85, 0], 't1'),
    lathe([[0, 1.66], [0.03, 1.665], [0.09, 1.7], [0.135, 1.75], [0.155, 1.8], [0.15, 1.8], [0.13, 1.758], [0, 1.72]], 't1'),
    lining([[0, 1.748], [0.1, 1.757], [0.147, 1.796]], -0.008, { glow: 1 }),
    // a small one half way up, to read by
    rod(0.018, 0.05, [0, 1.15, 0], 't1'),
    ...bend(0.006, 't1', [[0, 1.15, 0], [0.09, 1.21, 0.035], [0.175, 1.193, 0.073]]),
    ...head(0.044, 0.09, [0.175, 1.11, 0.1], 18),
  ])),
  lamp('floor-lamp-reading', 'Floor lamp for reading', 'light chair lounge living bendy neck standing', [0.26, 0.396, 1.408], { tints: [{ name: 'Lamp', tone: CHARCOAL }], ...small(8) }, moved([0, 0, 0.012], [
    foot(0.13, 0.024, 't1', [0, 0, -0.08]),
    rod(0.01, 1.02, [0, 0.53, -0.08], 't1'),
    rod(0.015, 0.08, [0, 1.05, -0.08], BRASS),
    ...bend(0.007, BRASS, [[0, 1.08, -0.08], [0, 1.2, -0.082], [0, 1.296, -0.068], [0, 1.367, -0.03], [0, 1.4, 0.025], [0, 1.39, 0.09]]),
    ...head(0.06, 0.12, [0, 1.285, 0.13], 22),
  ])),
  lamp('floor-lamp-paper', 'Floor lamp, tall paper shade', 'light column rice lantern lounge bedroom corner standing japanese', [0.28, 0.28, 1.2], { tints: COLOURS('#f3e6ca', DARK_WOOD, 'Paper', 'Frame'), ...small(12) }, [
    box([0.022, 1.2, 0.022], [-0.129, 0.6, 0.129], 't2', four(0.258, -0.258)),
    box([0.25, 1.08, 0.25], [0, 0.61, 0], 't1', { glow: 0.6 }),
    box([0.272, 0.012, 0.272], [0, 0.075, 0], 't2'),
    box([0.262, 0.01, 0.262], [0, 0.345, 0], 't2', row(3, 0, 0.27)),
    box([0.272, 0.012, 0.272], [0, 1.155, 0], 't2'),
  ]),
  lamp('floor-lamp-corner', 'Floor lamp, strip of colours for a corner', 'led light rgb changing gaming bedroom lounge standing', [0.24, 0.24, 1.414], { tints: [{ name: 'Stand', tone: BLACK }], ...small(20) }, [
    slab([[-0.12, -0.12], [0.12, -0.12], [0.12, -0.06], [-0.06, -0.06], [-0.06, 0.12], [-0.12, 0.12]], 0.014, 0.007, 't1'),
    box([0.022, 1.4, 0.022], [-0.1, 0.714, -0.1], 't1', { turn: [0, 45, 0] }),
    ...['#4f7fd6', '#6a6fd8', '#8c62d0', '#b358c0', '#d05a9a', '#de6a6a', '#e58a4a', '#e8b04a'].map((tone, i) => box([0.014, 0.17, 0.006], [-0.0915, 0.115 + i * 0.171, -0.0915], tone, { glow: 1, turn: [0, 45, 0] })),
  ]),
  // for how they look, more than for what is seen by them
  lamp('lava-lamp', 'Lava lamp', 'light retro bedroom wax blobs glitter seventies', [0.12, 0.12, 0.42], { stands: 'top', tints: COLOURS('#e28a3c', STAINLESS, 'Water', 'Metal'), ...small(30) }, [
    lathe([[0, 0], [0.057, 0], [0.06, 0.006], [0.042, 0.09], [0.037, 0.13], [0, 0.13]], 't2'),
    lathe([[0, 0.126], [0.036, 0.126], [0.052, 0.175], [0.048, 0.25], [0.031, 0.35], [0, 0.35]], 't1', { glow: 0.55 }),
    lathe([[0, 0.348], [0.032, 0.348], [0.033, 0.356], [0.022, 0.416], [0, 0.42]], 't2'),
    ...([[0.01, 0.185, 0.032, 0.05], [-0.028, 0.255, 0.018, 0.045], [0.02, 0.305, 0.017, 0.034], [0.034, 0.215, -0.008, 0.044], [-0.024, 0.19, -0.024, 0.046], [0, 0.29, -0.022, 0.036]] as const).map(([x, y, z, big]) => ball([big, big * 1.25, big], [x, y, z], '#cf3f2c', { glow: 0.7 })),
  ]),
  lamp('salt-lamp', 'Salt lamp', 'light himalayan pink rock crystal bedroom', [0.168, 0.17, 0.25], { stands: 'top', ...small(15) }, moved([-0.001, 0, 0], [
    rod(0.075, 0.022, [0, 0.011, 0], WALNUT),
    // three thick slabs with a peak to each, turned across one another, which leaves the flat faces and the ridges that rock breaks to
    cut([[-0.066, 0], [0.064, 0], [0.078, 0.05], [0.068, 0.108], [0.044, 0.165], [0.018, 0.222], [-0.016, 0.212], [-0.044, 0.15], [-0.075, 0.074]], 0.084, [0, 0.02, 0], '#df8f69', { turn: [0, 12, 0], glow: 0.55 }),
    cut([[-0.064, 0], [0.066, 0], [0.075, 0.062], [0.052, 0.128], [0.026, 0.196], [-0.004, 0.23], [-0.03, 0.182], [-0.058, 0.116], [-0.072, 0.045]], 0.08, [0, 0.02, 0], '#e8a27c', { turn: [0, 74, 0], glow: 0.6 }),
    cut([[-0.066, 0], [0.062, 0], [0.076, 0.04], [0.07, 0.094], [0.038, 0.158], [0.01, 0.205], [-0.022, 0.19], [-0.054, 0.124], [-0.076, 0.06]], 0.086, [0, 0.02, 0], '#e2966f', { turn: [0, 133, 0], glow: 0.55 }),
  ])),
  lamp('globe-lamp', 'Globe that lights up', 'world map earth lamp desk child bedroom school study', [0.256, 0.243, 0.364], { stands: 'top', tints: [{ name: 'Base', tone: WALNUT }], ...small(8) }, moved([-0.008, 0, -0.005], [
    lathe([[0, 0], [0.078, 0], [0.08, 0.01], [0.07, 0.022], [0.024, 0.036], [0.013, 0.06], [0.012, 0.1], [0, 0.1]], 't1'),
    ball([0.24, 0.24, 0.24], [0, 0.23, 0], '#4a87a8', { glow: 0.5 }),
    // Africa and Europe to the front, then Asia, Australia, the two Americas and the south pole
    ...([[8, 2, 0.14, 0.12], [-17, 14, 0.1, 0.14], [50, 12, 0.1, 0.09], [48, 62, 0.17, 0.13], [26, 90, 0.13, 0.12], [-26, 128, 0.13, 0.11], [-8, -62, 0.12, 0.14], [-34, -66, 0.08, 0.13], [46, -98, 0.16, 0.13], [62, -128, 0.13, 0.1], [20, -100, 0.08, 0.09], [-90, 0, 0.16, 0.08]] as const).map(([up, round, across, high]) => land(0.12, 0.23, way(up, round), across, high, FERN, 0.006)),
    cut([...arc(0.137, -112, 68, 9), ...arc(0.127, 68, -112, 9)], 0.012, [0, 0.23, 0], BRASS),
    bar(0.005, [-0.05, 0.107, 0], [-0.043, 0.122, 0], BRASS),
    bar(0.005, [0.043, 0.338, 0], [0.054, 0.362, 0], BRASS),
  ])),
  lamp('moon-lamp', 'Moon lamp', 'light ball bedroom child planet', [0.211, 0.218, 0.245], { stands: 'top', ...small(5) }, [
    lathe([[0.04, 0], [0.07, 0], [0.066, 0.045], [0.056, 0.052], [0.04, 0]], PINE),
    ball([0.21, 0.21, 0.21], [0, 0.14, 0], '#e6dec8', { glow: 0.42 }),
    ...([[27, 8, 0.034], [36, -34, 0.022], [-4, 22, 0.02], [2, -26, 0.016], [-14, -62, 0.026], [-32, 10, 0.014], [-22, 48, 0.017], [14, 66, 0.028], [62, 80, 0.018], [44, -130, 0.03], [2, 165, 0.032], [-30, -120, 0.018]] as const).map(([up, round, big]) => spot(0.1035, up, round, 0.14, big, 0.004, '#c9c0a8', { glow: 0.42 })),
  ]),
  lamp('star-projector', 'Star projector', 'night sky light galaxy child nursery bedroom ceiling sensory', [0.15, 0.15, 0.171], { stands: 'top', ...small(8) }, [
    lathe([[0, 0], [0.066, 0], [0.07, 0.01], [0.062, 0.05], [0.05, 0.062], [0, 0.062]], WHITE),
    rod(0.058, 0.006, [0, 0.064, 0], '#6a7fe0', { glow: 1 }),
    ball([0.15, 0.15, 0.15], [0, 0.095, 0], '#2a3350', { glow: 0.2 }),
    ...([[20, 6], [48, 5]] as const).map(([up, n]) => box([0.013, 0.013, 0.008], [0, 0.095 + 0.0725 * Math.sin((up * Math.PI) / 180), 0.0725 * Math.cos((up * Math.PI) / 180)], '#ffe9a8', { glow: 1, turn: [-up, 0, 45], ...ring(n) })),
    cut([...arc(0.02, 60, 300, 6), ...arc(0.0165, 280, 80, 5, [0.0085, 0])], 0.005, [0, 0.169, 0], '#ffe9a8', { glow: 1, turn: [-90, 0, 0] }),
    box([0.02, 0.012, 0.006], [0, 0.03, 0.067], '#4a4f55'),
  ]),
  lamp('fibre-lamp', 'Fibre optic lamp', 'light sensory strands colour changing retro calm bedroom school', [0.319, 0.278, 0.361], { stands: 'top', above: [arc(0.068, 0, 330, 11).map(([x, y]): P2 => [mm(x), mm(y)]), spiky(0.155, 12)], tints: COLOURS('#a58cff', STAINLESS, 'Light'), ...small(6) }, [
    lathe([[0, 0], [0.068, 0], [0.068, 0.01], [0.022, 0.096], [0, 0.1]], 't2'),
    ...strands(6, 0, [[0, 0.09], [0.042, 0.2], [0.092, 0.26], [0.155, 0.262]]),
    ...strands(4, 38, [[0, 0.09], [0.1, 0.314]]),
    ...strands(3, 16, [[0, 0.09], [0.045, 0.356]]),
  ]),
  lamp('light-box', 'Light box with letters', 'cinema sign shelf wedding shop message', [0.3, 0.054, 0.22], { stands: 'top', ...small(5) }, [
    box([0.3, 0.22, 0.05], [0, 0.11, -0.0025], BLACK, { r: 0.004 }),
    box([0.284, 0.204, 0.004], [0, 0.11, 0.0215], '#fbf6e8', { glow: 1 }),
    box([0.28, 0.004, 0.005], [0, 0.11, 0.0225], '#8a9197'),
    ...wrote('COME', 0.066, [-0.02, 0.1285, 0.0245], '#1b1c1e'),
    ...wrote('ON IN', 0.066, [0, 0.0265, 0.0245], '#1b1c1e'),
    cut(starry(0.019), 0.004, [0.112, 0.16, 0.0245], '#c9962f'),
  ]),
  lamp('candle-arch', 'Candle arch', 'christmas window sill bridge electric seven wooden', [0.42, 0.06, 0.319], { stands: 'top', tints: [{ name: 'Wood', tone: PINE }], ...small(10) }, [
    box([0.42, 0.02, 0.06], [0, 0.014, 0], 't1'),
    box([0.03, 0.008, 0.06], [-0.19, 0.004, 0], 't1', row(2, 0.38)),
    cut([[-0.2, 0.022], [-0.155, 0.022], [0, 0.196], [0.155, 0.022], [0.2, 0.022], [0.2, 0.036], [0, 0.236], [-0.2, 0.036]], 0.024, [0, 0, 0], 't1'),
    rod(0.014, 0.01, [0, 0.241, 0], BRASS),
    rod(0.007, 0.05, [0, 0.27, 0], CREAMY),
    box([0.011, 0.024, 0.011], [0, 0.307, 0], LIT, { r: 0.005, glow: 1 }),
    ...[1, 2, 3].flatMap((i) => [
      rod(0.013, 0.012, [-0.06 * i, 0.238 - 0.0585 * i, 0], BRASS, row(2, 0.12 * i)),
      rod(0.007, 0.05, [-0.06 * i, 0.268 - 0.0585 * i, 0], CREAMY, row(2, 0.12 * i)),
      box([0.011, 0.024, 0.011], [-0.06 * i, 0.305 - 0.0585 * i, 0], LIT, { r: 0.005, glow: 1, ...row(2, 0.12 * i) }),
    ]),
  ]),
  lamp('light-tree', 'Twig tree with lights', 'led birch branches decoration hall window christmas wedding', [0.572, 0.572, 1.501], { tints: [{ name: 'Twigs', tone: '#6e5a4a' }], above: [[[-0.12, -0.12], [0.12, -0.12], [0.12, 0.12], [-0.12, 0.12]], spiky(0.286, 8)], ...small(10) }, [
    box([0.24, 0.02, 0.24], [0, 0.01, 0], CHARCOAL, { r: 0.004 }),
    twig(0.026, [0, 0.01, 0], [0.01, 0.66, 0]),
    twig(0.018, [0.008, 0.6, 0], [-0.02, 1.2, 0.02]),
    twig(0.014, [0, 0.36, 0], [0.27, 0.9, 0.06], 4),
    twig(0.011, [0.13, 0.62, 0.03], [0.17, 1.02, 0.17], 4),
    twig(0.012, [0, 0.7, 0], [0.13, 1.3, 0.05], 3),
    twig(0.01, [-0.01, 1.05, 0.01], [0.03, 1.5, -0.03]),
    ...([[0.27, 0.9, 0.06, 4], [0.19, 0.74, 0.042, 4], [0.17, 1.02, 0.17, 4], [0.13, 1.3, 0.05, 3], [0.08, 1.07, 0.031, 3]] as const).map(([x, y, z, n]) => box([0.032, 0.032, 0.032], [x, y, z], '#ffe3a6', { r: 0.011, glow: 1, ...ring(n) })),
    box([0.032, 0.032, 0.032], [0.03, 1.484, -0.03], '#ffe3a6', { r: 0.011, glow: 1 }),
    box([0.032, 0.032, 0.032], [0.01, 1.27, -0.008], '#ffe3a6', { r: 0.011, glow: 1 }),
  ]),
  lamp('christmas-tree-lights', 'Christmas tree with lights', 'xmas artificial decorated baubles star lounge reception', [1, 1.005, 1.86], { ...small(15) }, moved([0, 0, -0.002], [
    lathe([[0, 0], [0.13, 0], [0.165, 0.22], [0.15, 0.22], [0.14, 0.19], [0, 0.19]], '#9c3a34'),
    rod(0.035, 0.26, [0, 0.31, 0], WALNUT),
    ...([[0.5, 0.34, 0.86], [0.42, 0.66, 1.16], [0.32, 0.98, 1.46], [0.21, 1.3, 1.755]] as const).map(([r, a, b]) => lathe([[0, a + 0.05], [r, a], [r * 0.94, a + 0.04], [0, b]], '#3f6b45')),
    ...([[0.48, 0.385, 7, '#ffd27a'], [0.325, 0.53, 5, '#e0594a'], [0.4, 0.7, 6, '#7fb0e8'], [0.3, 1.02, 5, '#ffd27a'], [0.19, 1.2, 4, '#e0594a']] as const).map(([r, y, n, tone]) => box([0.05, 0.05, 0.05], [0, y, r], tone, { r: 0.018, glow: 1, ...ring(n) })),
    cut(starry(0.075), 0.02, [0, 1.785, 0], '#ffdf8f', { glow: 1 }),
  ])),
  // on a wall and along one
  lamp('string-lights-5', 'String of lights, 5 m', 'fairy christmas party festoon indoor bedroom wall window', [5, 0.062, 0.352], { stands: 'wall', h: 2, tints: [{ name: 'Bulbs', tone: '#ffcf73' }], ...small(6) }, strung(5, 1, 4)),
  lamp('string-lights-10', 'String of lights, 10 m', 'fairy christmas party festoon indoor wall window shop bar', [10, 0.062, 0.352], { stands: 'wall', h: 2, tints: [{ name: 'Bulbs', tone: '#ffcf73' }], ...small(10) }, strung(5, 2, 4)),
  lamp('light-strip', 'Strip of lights, 5 m', 'led tape ribbon rgb colour changing behind television under shelf bedroom gaming bar', [5, 0.021, 0.3], { stands: 'wall', h: 2.1, tints: [{ name: 'Colour', tone: '#8a7cff' }], ...small(24) }, [
    box([5, 0.014, 0.003], [0, 0.293, -0.0085], WHITE),
    box([4.98, 0.008, 0.005], [0, 0.293, -0.0065], 't1', { glow: 1 }),
    // down to its box and its plug
    box([0.005, 0.2, 0.005], [-2.47, 0.19, -0.0075], WHITE),
    box([0.05, 0.09, 0.02], [-2.47, 0.045, 0], WHITE, { r: 0.004 }),
    box([0.012, 0.012, 0.003], [-2.47, 0.065, 0.01], 't1', { glow: 1 }),
  ]),
  lamp('wall-lamp-plug', 'Wall light with a plug', 'bedside reading lamp sconce no wiring flex switch bedroom lounge', [0.16, 0.2, 0.44], { stands: 'wall', h: 1.2, tints: COLOURS(SHADE, BRASS, 'Shade', 'Metal'), ...small(6, { sort: 'fixed' }) }, [
    rod(0.05, 0.014, [0, 0.24, -0.093], 't2', { turn: [90, 0, 0] }),
    ...bend(0.006, 't2', [[0, 0.24, -0.09], [0, 0.225, -0.03], [0, 0.24, 0.01], [0, 0.302, 0.02]]),
    ...bulb(0.345, 0.045, [0, 0.02]),
    ...shade(0.08, 0.055, 0.29, 0.44, 0.31, { at: [0, 0, 0.02] }),
    box([0.005, 0.2, 0.005], [0, 0.1, -0.0965], CHARCOAL),
    box([0.022, 0.05, 0.016], [0, 0.1, -0.092], CHARCOAL, { r: 0.004 }),
  ]),
  lamp('picture-light', 'Picture light', 'over a painting frame brass gallery hall display lamp', [0.42, 0.163, 0.095], { stands: 'wall', h: 1.95, tints: [{ name: 'Metal', tone: BRASS }], ...small(6, { sort: 'fixed' }) }, moved([0, 0, 0.003], [
    box([0.12, 0.04, 0.012], [0, 0.02, -0.079], 't1', { r: 0.003 }),
    ...bend(0.006, 't1', [[-0.035, 0.02, -0.075], [-0.035, 0.07, -0.05], [-0.035, 0.08, 0.02]]),
    ...bend(0.006, 't1', [[0.035, 0.02, -0.075], [0.035, 0.07, -0.05], [0.035, 0.08, 0.02]]),
    side([...arc(0.034, -10, 190, 9, [0.045, 0.062]), ...arc(0.03, 190, -10, 9, [0.045, 0.062])], 0.42, 0, 't1'),
    side(arc(0.032, -10, 190, 9, [0.045, 0.062]), 0.006, -0.205, 't1', row(2, 0.41)),
    rod(0.012, 0.406, [0, 0.07, 0.045], LIT, { turn: [0, 0, 90], glow: 1 }),
  ])),
  lamp('neon-open', 'Neon-style sign, open', 'led light up window shop café bar salon', [0.62, 0.03, 0.3], { stands: 'wall', h: 1.6, ...small(20) }, moved([0, 0, 0.01], [
    box([0.62, 0.3, 0.014], [0, 0.15, -0.018], '#141518', { r: 0.004 }),
    tube(hoop(0.58, 0.26, 0.05, 0.012), [-0.29, 0.02, -0.0035], '#ff5a6e'),
    tube(hoop(0.085, 0.13, 0.026, 0.012), [-0.218, 0.085, -0.0035], '#7fe3ff'),
    tube(pea(0.085, 0.13, 0.026, 0.012), [-0.1, 0.085, -0.0035], '#7fe3ff'),
    tube([[0, 0], [0.085, 0], [0.085, 0.012], [0.012, 0.012], [0.012, 0.059], [0.07, 0.059], [0.07, 0.071], [0.012, 0.071], [0.012, 0.118], [0.085, 0.118], [0.085, 0.13], [0, 0.13]], [0.018, 0.085, -0.0035], '#7fe3ff'),
    tube([[0, 0], [0.012, 0], [0.012, 0.106], [0.071, 0], [0.085, 0], [0.085, 0.13], [0.073, 0.13], [0.073, 0.025], [0.014, 0.13], [0, 0.13]], [0.136, 0.085, -0.0035], '#7fe3ff'),
  ])),
  lamp('neon-heart', 'Neon-style sign, heart', 'led light up love wedding salon bedroom wall pink', [0.392, 0.036, 0.332], { stands: 'wall', h: 1.6, tints: [{ name: 'Colour', tone: '#ff6f9c' }], ...small(12) }, moved([0, 0.009, 0.002], [
    ...[1, -1].map((way) => tube(heart(0.2, 0.017, way), [0, 0, 0.008], 't1')),
    ...[[-0.14, 0.27], [0.14, 0.27], [0, 0.016]].map(([x, y]) => box([0.012, 0.012, 0.024], [x, y, -0.008], '#c6cacd')),
  ])),
  // for work, and for what grows or is looked at closely
  lamp('magnifying-lamp', 'Magnifying lamp', 'magnifier light craft sewing beauty salon nails bench dentist inspection', [0.236, 0.514, 0.515], { stands: 'top', tints: [{ name: 'Lamp', tone: WHITE }], ...small(12) }, moved([0, 0, 0.018], [
    foot(0.11, 0.03, 't1', [0, 0, -0.16]),
    rod(0.013, 0.05, [0, 0.055, -0.16], STEEL),
    bar(0.008, [-0.011, 0.075, -0.16], [-0.011, 0.36, -0.26], 't1', row(2, 0.022)),
    bar(0.008, [-0.011, 0.36, -0.26], [-0.011, 0.5, 0.02], 't1', row(2, 0.022)),
    ...[[0.077, -0.16], [0.36, -0.26], [0.5, 0.02]].map(([y, z]) => rod(0.015, 0.04, [0, y, z], '#6b7177', { turn: [0, 0, 90] })),
    bar(0.01, [0, 0.5, 0.02], [0, 0.44, 0.045], STEEL),
    lathe([[0.074, 0], [0.112, 0], [0.118, 0.012], [0.112, 0.034], [0.076, 0.036], [0.07, 0.018], [0.074, 0]], 't1', { at: [0, 0.38, 0.13], turn: [38, 0, 0] }),
    lathe([[0.082, -0.003], [0.105, -0.003], [0.105, 0.001], [0.082, 0.001], [0.082, -0.003]], LIT, { at: [0, 0.38, 0.13], turn: [38, 0, 0], glow: 1 }),
    rod(0.074, 0.008, [0, 0.394, 0.141], GLASS, { turn: [38, 0, 0] }),
  ])),
  lamp('grow-light', 'Grow light over a tray of plants', 'led seedling herbs indoor garden propagation kitchen hydroponic', [0.5, 0.24, 0.435], { stands: 'top', tints: [{ name: 'Frame', tone: WHITE }], ...small(24) }, [
    box([0.5, 0.06, 0.24], [0, 0.03, 0], 't1', { r: 0.008 }),
    box([0.46, 0.01, 0.2], [0, 0.058, 0], SOIL),
    box([0.018, 0.36, 0.03], [-0.238, 0.23, -0.06], 't1', row(2, 0.476)),
    box([0.5, 0.03, 0.12], [0, 0.42, -0.02], 't1', { r: 0.005 }),
    box([0.44, 0.005, 0.03], [0, 0.4035, -0.045], '#fff1cf', { glow: 1, ...row(2, 0, 0, 0.05) }),
    box([0.44, 0.005, 0.012], [0, 0.4035, -0.02], '#ff7fc0', { glow: 1 }),
    ...([[-0.17, 0.02, 0.1, 0.12, LEAF], [-0.06, -0.02, 0.12, 0.17, DEEP_LEAF], [0.06, 0.03, 0.1, 0.1, FERN], [0.165, -0.01, 0.11, 0.15, LEAF]] as const).map(([x, z, across, high, tone]) => ball([across, high, across], [x, 0.063 + high * 0.42, z], tone)),
    ...([[-0.115, 0.06, 0.07, FERN], [0.11, 0.065, 0.08, DEEP_LEAF], [0, 0.065, 0.06, LEAF]] as const).map(([x, z, high, tone]) => ball([0.07, high, 0.07], [x, 0.063 + high * 0.4, z], tone)),
  ]),
  lamp('ring-light', 'Ring light on a stand', 'selfie phone video streaming make-up salon photo', [0.572, 0.497, 1.76], { tints: [{ name: 'Stand', tone: CHARCOAL }], ...small(20) }, moved([0, 0, 0.08], [
    ...tripod(0.01, 0.32, 0.5, 't1'),
    rod(0.018, 0.08, [0, 0.48, 0], 't1'),
    rod(0.011, 1, [0, 0.86, 0], 't1'),
    lathe([[0.155, 0], [0.225, 0], [0.23, 0.012], [0.225, 0.026], [0.155, 0.026], [0.15, 0.012], [0.155, 0]], 't1', { at: [0, 1.53, 0], turn: [90, 0, 0] }),
    lathe([[0.163, 0.024], [0.217, 0.024], [0.215, 0.033], [0.165, 0.033], [0.163, 0.024]], '#fff6e2', { at: [0, 1.53, 0], turn: [90, 0, 0], glow: 1 }),
    bar(0.006, [0, 1.34, 0.01], [0, 1.47, 0.02], 't1'),
    box([0.078, 0.156, 0.01], [0, 1.53, 0.03], BLACK, { r: 0.003 }),
    box([0.07, 0.14, 0.003], [0, 1.53, 0.036], '#8fc0de', { glow: 0.6 }),
  ])),
  lamp('studio-light', 'Studio light on a stand', 'photo video softbox photographer portrait soft', [0.713, 0.704, 1.975], { tints: [{ name: 'Case', tone: BLACK }], ...small(100) }, moved([0, 0, 0.058], [
    ...tripod(0.012, 0.4, 0.62, 't1'),
    rod(0.02, 0.1, [0, 0.6, 0], 't1'),
    rod(0.013, 1.02, [0, 1.12, 0], '#4a4f55'),
    soft.box([0.68, 0.68, 0.06], [0, 0, 0.2], 't1', { r: 0.008 }),
    soft.box([0.62, 0.62, 0.004], [0, 0, 0.231], '#fff6e2', { glow: 1 }),
    soft.box([0.56, 0.56, 0.06], [0, 0, 0.145], 't1', { r: 0.03 }),
    soft.box([0.4, 0.4, 0.07], [0, 0, 0.09], 't1', { r: 0.035 }),
    soft.box([0.24, 0.24, 0.07], [0, 0, 0.035], 't1', { r: 0.03 }),
    soft.box([0.12, 0.12, 0.16], [0, 0, -0.07], '#4a4f55', { r: 0.02 }),
  ])),
  lamp('stage-lights', 'Coloured lights on a stand', 'disco party stage band dj hall par cans spot', [1.166, 0.776, 2.2], { tints: [{ name: 'Stand', tone: CHARCOAL }], elec: { cls: 'I', fuse: 5, watts: 160, sort: 'portable', lead: { detachable: true } } }, moved([0, 0, 0.125], [
    ...tripod(0.015, 0.5, 0.8, 't1'),
    rod(0.024, 0.12, [0, 0.78, 0], 't1'),
    rod(0.016, 1.44, [0, 1.48, 0], 't1'),
    box([1.16, 0.035, 0.035], [0, 2.18, 0], 't1'),
    ...['#ff5a5a', '#5ac8ff', '#ffc94a', '#8fe06a'].flatMap((tone, i) => {
      const x = i * 0.33 - 0.495
      return [
        box([0.012, 0.13, 0.02], [x - 0.082, 2.11, 0], '#4a4f55', row(2, 0.164)),
        can.knob(0.074, 0.17, [x, 0, 0], BLACK),
        can.knob(0.066, 0.006, [x, 0, 0.087], tone, { glow: 1 }),
      ]
    }),
  ])),
  lamp('party-light', 'Party light', 'disco turning colours children birthday dance', [0.2, 0.203, 0.198], { stands: 'top', ...small(10) }, [
    lathe([[0, 0], [0.095, 0], [0.1, 0.01], [0.095, 0.045], [0.075, 0.058], [0, 0.058]], BLACK),
    ball([0.19, 0.19, 0.19], [0, 0.103, 0], '#3a3d46'),
    ...['#ff5a5a', '#5ac8ff', '#ffc94a', '#8fe06a', '#d07aff', '#ff9a4a'].map((tone, i) => spot(0.095, 18, i * 60, 0.103, 0.024, 0.012, tone, { glow: 1, top: 0.018 })),
    ...['#ffc94a', '#8fe06a', '#ff5a5a', '#5ac8ff'].map((tone, i) => spot(0.095, 55, i * 90 + 45, 0.103, 0.02, 0.012, tone, { glow: 1, top: 0.015 })),
  ]),
  lamp('mirror-ball', 'Mirror ball on its motor', 'disco glitter party dance hall ceiling', [0.302, 0.302, 0.618], { stands: 'ceiling', ...small(5, { sort: 'fixed' }) }, moved([0, -0.002, 0], [
    box([0.1, 0.06, 0.1], [0, 0.59, 0], '#4a4f55', { r: 0.006 }),
    rod(0.004, 0.26, [0, 0.44, 0], CHROME),
    rod(0.03, 0.02, [0, 0.306, 0], CHROME),
    ball([0.3, 0.3, 0.3], [0, 0.152, 0], '#8b98a3', { glow: 0.1 }),
    ...([[0, 8, 0.07, '#dfe8ee'], [28, 6, 0.078, '#c4d2dc'], [-28, 6, 0.078, '#f2f6f8'], [56, 4, 0.066, '#e6edf1'], [-56, 4, 0.066, '#c4d2dc']] as const).map(([up, n, wide, tone]) => box([wide, 0.06, 0.008], [0, 0.152 + 0.147 * Math.sin((up * Math.PI) / 180), 0.147 * Math.cos((up * Math.PI) / 180)], tone, { glow: 0.35, ...(up ? { turn: [-up, 0, 0] } : {}), ...ring(n) })),
  ])),
  lamp('pendant-plug', 'Hanging lamp with a plug', 'pendant light swag cord hook ceiling bedside reading corner', [0.36, 0.36, 1], { stands: 'ceiling', tints: COLOURS(TERRACOTTA, BRASS, 'Shade', 'Metal'), ...small(8, { sort: 'fixed' }) }, [
    rod(0.02, 0.016, [0, 0.992, 0], 't2'),
    rod(0.003, 0.72, [0, 0.63, 0], CHARCOAL),
    rod(0.017, 0.07, [0, 0.26, 0], 't2'),
    lathe([[0.17, 0], [0.18, 0], [0.178, 0.03], [0.15, 0.11], [0.09, 0.18], [0.03, 0.225], [0, 0.23]], 't1', { glow: 0.1 }),
    lining([[0, 0.2], [0.08, 0.165], [0.145, 0.09], [0.172, 0.001]], 0.007, { glow: 0.8 }),
    ball([0.09, 0.09, 0.09], [0, 0.07, 0], LIT, { glow: 1 }),
  ]),
  lamp('bubble-tube', 'Bubble tube', 'sensory room water light school special needs calm care clinic', [0.5, 0.5, 1.8], { solid: true, tints: [{ name: 'Seat', tone: '#5b7fa6' }], elec: { cls: 'II', fuse: 3, watts: 30, sort: 'stationary' } }, [
    lathe([[0, 0], [0.24, 0], [0.25, 0.02], [0.25, 0.3], [0.235, 0.335], [0, 0.345]], 't1'),
    lathe([[0, 0.34], [0.12, 0.34], [0.12, 0.38], [0, 0.38]], '#4a4f55'),
    lathe([[0, 0.375], [0.085, 0.375], [0.085, 1.72], [0, 1.72]], '#6cc3e6', { glow: 0.7 }),
    lathe([[0, 1.715], [0.095, 1.715], [0.095, 1.78], [0.085, 1.8], [0, 1.8]], '#4a4f55'),
    ...([[20, 0.45, 0.036, 6], [140, 0.55, 0.03, 6], [265, 0.5, 0.034, 6], [75, 0.6, 0.026, 5]] as const).map(([a, y, big, n]) => box([big, big, big], [0.075 * Math.cos((a * Math.PI) / 180), y, 0.075 * Math.sin((a * Math.PI) / 180)], '#e9f8ff', { r: mm(big * 0.36), glow: 1, ...row(n, 0, 0.21) })),
  ]),
  lamp('fish-tank', 'Fish tank on a cabinet', 'aquarium light heater pump filter tropical water lounge reception', [0.82, 0.421, 1.24], { solid: true, tints: [{ name: 'Cabinet', tone: '#e5e3de' }], elec: { cls: 'II', fuse: 3, watts: 130, sort: 'stationary' } }, moved([0, 0, -0.006], [
    box([0.76, 0.06, 0.36], [0, 0.03, 0], BLACK),
    box([0.82, 0.66, 0.4], [0, 0.385, -0.005], 't1', { r: 0.003 }),
    box([0.395, 0.6, 0.012], [-0.203, 0.385, 0.2], 't1', row(2, 0.406)),
    box([0.012, 0.11, 0.012], [-0.03, 0.5, 0.21], STEEL, row(2, 0.06)),
    box([0.82, 0.03, 0.4], [0, 0.728, 0], BLACK),
    box([0.82, 0.08, 0.4], [0, 1.2, 0], BLACK, { r: 0.004 }),
    box([0.7, 0.012, 0.24], [0, 1.156, 0.02], '#f4fbff', { glow: 1 }),
    // a blue sheet behind the water and glass at its two ends. It is open at the front, since glass is as good as solid in a small picture
    box([0.788, 0.436, 0.004], [0, 0.943, -0.188], '#4a93ab', { glow: 0.45 }),
    box([0.006, 0.436, 0.38], [-0.397, 0.943, 0], GLASS, row(2, 0.794)),
    box([0.786, 0.04, 0.376], [0, 0.755, 0.001], '#c9b48a', { glow: 0.2 }),
    // what lives in it, some of it further in than the rest
    cut([[-0.1, 0], [0.1, 0], [0.07, 0.07], [0.02, 0.11], [-0.05, 0.09], [-0.085, 0.045]], 0.12, [-0.2, 0.77, -0.05], '#6b7177', { glow: 0.15 }),
    ...([[-0.33, 0.27, -0.09, '#4f8a4a'], [0.12, 0.31, -0.08, '#5f9a4e'], [0.31, 0.22, 0.05, '#3f7a46']] as const).map(([x, high, z, tone]) => cut([[-0.012, 0], [0.012, 0], [0.03, high * 0.3], [0.018, high * 0.42], [0.036, high * 0.62], [0.02, high * 0.7], [0.012, high], [-0.012, high * 0.76], [-0.034, high * 0.82], [-0.018, high * 0.55], [-0.034, high * 0.4]], 0.018, [x, 0.77, z], tone, { glow: 0.3 })),
    ...([[-0.1, 0.97, 0.1, 1, '#ef8a3c'], [0.02, 0.89, 0.01, -1, '#e8c04a'], [0.2, 1.02, 0.07, -1, '#ef8a3c'], [-0.29, 0.99, 0.06, 1, '#e8efe9']] as const).map(([x, y, z, way, tone]) => cut(([[-0.034, 0], [-0.012, 0.016], [0.012, 0.014], [0.026, 0.002], [0.044, 0.018], [0.044, -0.018], [0.026, -0.002], [0.012, -0.014], [-0.012, -0.016]] as P2[]).map(([a, b]): P2 => [a * way, b]), 0.014, [x, y, z], tone, { glow: 0.5 })),
  ])),
]
