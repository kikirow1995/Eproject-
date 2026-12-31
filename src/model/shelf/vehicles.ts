// Cars, vans, lorries, what works on a site, and bicycles. The front of each looks forward, and the side with the kerb is the one to +x.

import type { LibThing, ModelSpec } from '../library'
import type { P2, Shape, V3 } from '../look3'
import { arc, bow, oval, side, soft, square } from './outlines'
import { bar, board, facet, moved, rounded, wire } from './struts'
import { BLACK, CHARCOAL, CHROME, DARK_GLASS, GLASS, RUBBER, STAINLESS, STEEL } from './tones'
import { box, cut, family, lathe, rod, row } from './write'

const vehicle = family('item', 'Vehicles', 'VEH')

const DEG = Math.PI / 180
const LAMP = '#dfe6ea'
const TAIL = '#c62d22'
const AMBER = '#dd8a2a'
const WHITE_PLATE = '#ecebe6'
const YELLOW_PLATE = '#dcb233'
const ALLOY = '#b4babf'
const VAN_WHITE = '#e6e7e5'
const RUSTY = '#b9482e'
const GLASSY = '#6f8791'
const PAINT = (tone: string) => ({ name: 'Paint', tone })

type More = Pick<Shape, 'turn' | 'glow' | 'again'>
/** From one height to another, its outline as it is seen from above: [across, out to the front]. */
const slab = (pts: P2[], y0: number, y1: number, tone: string, more?: More) => cut(pts, y1 - y0, [0, (y0 + y1) / 2, 0], tone, { ...more, turn: [90, 0, 0] })
/** What stands to both sides of the middle. */
const sides = (one: (k: number) => Shape[]): Shape[] => [-1, 1].flatMap(one)
/** An outline and the other half of it, over the middle. */
const both = (half: P2[]): P2[] => [...half, ...[...half].reverse().map(([x, y]): P2 => [-x, y])]
const over = (pts: P2[]): P2[] => pts.map(([x, y]) => [-x, y])

/** The opening that a wheel stands in: round the middle of it from the back to the front, over the top. */
const arch = (z: number, r: number, up: number, foot: number, n = 7): P2[] => {
  const low = Math.asin((foot - up) / r) / DEG
  return arc(z, up, r, 180 - low, low, n)
}
/** Spokes with flat ends to them. */
const spokes = (r: number, n = 5, a = 0.25, k = 0.42): P2[] =>
  Array.from({ length: n }, (_, i): P2[] => {
    const m = (i * 2 * Math.PI) / n
    return [[Math.sin(m - a) * r, Math.cos(m - a) * r], [Math.sin(m + a) * r, Math.cos(m + a) * r], [Math.sin(m + Math.PI / n) * r * k, Math.cos(m + Math.PI / n) * r * k]]
  }).flat()

/** What is seen between the spokes of a wheel: wide gaps, or small ones near the edge where it is stamped out of steel. */
const gaps = (r: number, n: number, a: number, k: number): P2[] =>
  Array.from({ length: n }, (_, i): P2[] => {
    const m = (i * 2 * Math.PI) / n
    return [[Math.sin(m - a) * r, Math.cos(m - a) * r], [Math.sin(m + a) * r, Math.cos(m + a) * r], [Math.sin(m + Math.PI / n) * r * k, Math.cos(m + Math.PI / n) * r * k]]
  }).flat()

/** Wheels on both sides, their outsides so far from the middle, one behind another where there are more axles. The gaps in them are one dark star that goes right through to the other side, unless the frame is open and it would be seen there, and the hub goes through as well: that is the axle. */
const wheels = (r: number, w: number, x: number, axles: number[], steel?: string, open?: true): Shape[] =>
  axles.flatMap((z): Shape[] => {
    const star = steel ? gaps(r * 0.56, 6, 0.27, 0.62) : gaps(r * 0.65, 5, 0.43, 0.3)
    return [
      rod(r, w, [w / 2 - x, r, z], RUBBER, { turn: [0, 0, 90], ...row(2, x * 2 - w) }),
      ...sides((k) => [lathe([[r * 0.73, 0.004], [0, 0.004]], steel ?? ALLOY, { at: [k * x, r, z], turn: [0, 0, -90 * k] })]),
      side(star, open ? 0.06 : x * 2 + 0.014, [open ? 0.023 - x : 0, r, z], '#22262a', open && row(2, x * 2 - 0.046)),
      rod(r * (steel ? 0.24 : 0.16), x * 2 + (steel ? 0.034 : 0.022), [0, r, z], steel ?? ALLOY, { turn: [0, 0, 90] }),
    ]
  })
/** It is dark in under a car and round its wheels: from the front axle back to the last one, or to where a cab stops. */
const under = (r: number, across: number, zf: number, zr: number, end?: number): Shape => {
  const over = (z: number, k: number): P2[] => [[z + k * (r + 0.05), 0.19], [z + k * (r + 0.05), r + 0.12], [z + k * r * 0.8, r * 1.9 + 0.03], [z + k * r * 0.3, r * 2 + 0.05]]
  return side([...over(zf, 1), ...(end === undefined ? over(zr, -1).reverse() : ([[end, r * 2 + 0.05], [end, 0.19]] as P2[]))], across, [0, 0, 0], BLACK)
}

interface Top {
  /** From where to where there is a window down its side. */
  glass?: P2[]
  tone?: string
  /** What there is at the back: one window, one in each of two doors, or nothing. In front there is a windscreen, unless this is what a roof is raised with. */
  rear?: 'window' | 'doors'
  blind?: true
  /** No roof of its own, where another one stands on it and hides it. */
  bare?: boolean
  /** How much is taken off the edges of the roof. */
  soft?: number
  /** How low the windows at the side start and how high they stop, up it from its foot. */
  sill?: number
  head?: number
}
/** The top half of a car or of a cab: a shell in the colour of its body that leans in on all four sides, with glass let into each. It goes from `a` to either side of the middle at its foot to `b` at its top, and `z` is where the windscreen starts at its foot and at its top, and the same of the back. */
const cabin = (a: number, b: number, y0: number, y1: number, [z0, z1, z2, z3]: number[], { glass = [], tone = 't1', rear, blind, bare, soft = 0.022, sill = 0.03, head = 0.05 }: Top = {}): Shape[] => {
  const h = y1 - y0
  const lean = Math.atan((a - b) / h)
  const s = h / Math.cos(lean)
  const [f, r] = [Math.atan((z0 - z1) / h), Math.atan((z2 - z3) / h)]
  const [lf, lr] = [h / Math.cos(f), h / Math.cos(r)]
  const [T, G] = [0.03, 0.04]
  const front = (t: number) => z0 + ((z1 - z0) * t) / s
  const back = (t: number) => z3 + ((z2 - z3) * t) / s
  const [lo, hi] = [sill, s - head]
  const how: More = f ? { turn: [-f / DEG, 0, 0] } : {}
  const aft: More = r ? { turn: [r / DEG, 0, 0] } : {}
  return [
    ...sides((k) => {
      const on: [V3, More] = [[k * a, y0, 0], { turn: [0, -90, (k * lean) / DEG] }]
      return [cut([[z3, 0], [z0, 0], [z1, s], [z2, s]], T, on[0], tone, on[1]), ...glass.map(([p, q]) => cut([[Math.max(p, back(lo) + 0.1), lo], [Math.min(q, front(lo) - 0.08), lo], [Math.min(q, front(hi) - 0.06), hi], [Math.max(p, back(hi) + 0.08), hi]], G, on[0], DARK_GLASS, on[1]))]
    }),
    cut([[-a, 0], [a, 0], [b, lf], [-b, lf]], T, [0, y0, z0], tone, how),
    ...(blind ? [] : [cut([[-a + 0.05, 0.02], [a - 0.05, 0.02], [b - 0.05, lf - 0.03], [-b + 0.05, lf - 0.03]], G, [0, y0, z0], DARK_GLASS, how)]),
    cut([[-a, 0], [a, 0], [b, lr], [-b, lr]], T, [0, y0, z3], tone, aft),
    ...(rear === 'window' ? [cut([[-a + 0.09, 0.05], [a - 0.09, 0.05], [b - 0.07, lr - 0.05], [-b + 0.07, lr - 0.05]], G, [0, y0, z3], DARK_GLASS, aft)] : []),
    ...(rear === 'doors' ? [cut([[0.06, 0.12], [a - 0.16, 0.12], [b - 0.14, Math.min(lr - 0.1, 0.62)], [0.06, Math.min(lr - 0.1, 0.62)]], G, [0, y0, z3], DARK_GLASS, aft), cut([[-0.06, 0.12], [-a + 0.16, 0.12], [-b + 0.14, Math.min(lr - 0.1, 0.62)], [-0.06, Math.min(lr - 0.1, 0.62)]], G, [0, y0, z3], DARK_GLASS, aft), cut(square(0.012, lr * 0.8, 0, lr * 0.4), 0.044, [0, y0, z3], CHARCOAL, aft)] : []),
    ...(bare ? [] : [box([b * 2 + 0.03, 0.03 + soft, z1 - z2 + 0.03], [0, y1 + 0.011 - soft / 2, (z1 + z2) / 2], tone, { r: soft })]),
  ]
}

/** Half of the front of a car as it is seen from above, from its side in to the middle of its nose, and half of its tail. It starts to come in so far from the end. */
const noseOf = (x: number, f: number, q = 0.44): P2[] => ([[0.012, 1], [0.05, 0.6], [0.15, 0.25], [0.36, 0.06], [0.62, 0]] as P2[]).map(([a, k]) => [x - a, f - k * q])
const tailOf = (x: number, b: number, q = 0.36): P2[] => ([[0.34, 0], [0.13, 0.08], [0.035, 0.36], [0.012, 1]] as P2[]).map(([a, k]) => [x - a, b + k * q])
const corner = (x: number, b: number): P2[] => [[x - 0.12, b], [x - 0.03, b + 0.03], [x, b + 0.14]]
/** What is let into a corner: a hand's breadth deep, and just proud of it. */
const hug = (line: P2[], z = Math.sign(line[0][1])): P2[] => [...line.map(([p, q]): P2 => [p + 0.004, q + z * 0.006]), ...[line[line.length - 1], line[0]].map(([p, q]): P2 => [p - 0.05, q - z * 0.05])]
/** What follows the middle of the front, between the lamps. */
const front = (x: number, f: number, q: number, y0: number, y1: number, tone: string): Shape => slab(both([[x - 0.31, f - q * 0.06 - 0.06], [x - 0.36, f - q * 0.06 + 0.006], [x - 0.62, f + 0.006]]), y0, y1, tone)
/** The bonnet, tipped up from the nose to the foot of the windscreen, with its corners round. */
const bonnet = (x: number, f: number, nose: number, [z, y]: P2): Shape => {
  const [run, rise] = [f - 0.1 - z, y - nose - 0.012]
  const [slope, long] = [Math.atan(rise / run), Math.hypot(run, rise)]
  return cut(both([[x - 0.045, -0.04], [x - 0.05, long - 0.42], [x - 0.09, long - 0.22], [x - 0.19, long - 0.08], [x - 0.4, long]]), 0.2, [0, y - 0.1 + (0.03 * rise) / run, z], 't1', { turn: [90 + slope / DEG, 0, 0] })
}

/** What the plan draws of a car or a cab, so that it is a few clean lines: its mirrors, which are one piece that the body lies over, the body, and the glass in front of its roof and behind it. */
const fromAbove = (wide: number, at: number, body: P2[], a: number, top: number, [z0, z1, z2, z3]: number[]): P2[][] => [
  square(wide, 0.1, 0, at),
  body,
  [[-a, z0], [a, z0], [a, z3], [-a, z3]],
  [[-a, z0], [a, z0], [top, z1], [-top, z1]],
  [[-a, z3], [a, z3], [top, z2], [-top, z2]],
]
const shifted = ([x, z]: P2, lines: P2[][]): P2[][] => lines.map((l) => l.map(([a, b]): P2 => [a + x, b + z]))

interface Car {
  w: number
  d: number
  /** Its wheels: how big, and where the front and the back ones are. */
  r: number
  axles: P2
  /** How high its bonnet is at the nose, and its sides are where the windows start. */
  nose: number
  belt: number
  /** The foot of the windscreen, the roof from the top of that to the top of the back window, and the foot of the back window: [out to the front, up]. */
  cowl: P2
  roof: P2[]
  hatch: P2
  /** How far the roof goes out from the middle. */
  top: number
  /** The windows down its side in one piece, and where there is a post in front of them. */
  glass: P2[]
  posts: number[]
  /** Where there is an edge of a door, and a handle. */
  doors: number[]
  handles: number[]
  /** The colour of all that is above the doors. */
  tone?: string
  /** Rails along the roof, black round the wheels and along the foot of it, and no grille, where it runs on a battery. */
  rails?: true
  rough?: true
  blank?: true
}
/** Where the nose and the tail take over from the side of it, in front of the wheels and behind them. */
const ends = ({ d, r, axles: [zf, zr] }: Car): P2 => [Math.min(0.44, d / 2 - zf - r - 0.07), Math.min(0.36, d / 2 + zr - r - 0.07)]
const car = (c: Car): Shape[] => {
  const { w, d, r, axles: [zf, zr], nose, belt, cowl, roof, hatch, top, glass, posts, doors, handles, tone = 't1', rails, rough, blank } = c
  const [x, e, foot, [qf, qr]] = [w / 2, d / 2, 0.2, ends(c)]
  // the line that runs all along it, over the wheels
  const line = Math.max(nose + 0.02, r * 2 + 0.085)
  // where there is no room for a lamp between that and the windows it goes under it, at the ends of a dark strip
  const low = belt - line < 0.15
  const [lamp, back] = [hug(noseOf(x, e - 0.035, qf).slice(1, 4)), hug(tailOf(x - (low ? 0 : 0.02), (low ? 0 : 0.06) - e, qr).slice(0, 3), -1)]
  const [a, [scr, rf]] = [x - 0.09, [roof[0], roof[roof.length - 1]]]
  const lean = Math.atan((a - top) / (scr[1] - belt))
  const plate = (k: number, pts: P2[], thick: number, t: string) => cut(pts.map(([z, y]): P2 => [z, (y - belt) / Math.cos(lean)]), thick, [k * a, belt, 0], t, { turn: [0, -90, (k * lean) / DEG] })
  // the back window: so far down from the roof
  const down = (q: number): P2 => [rf[0] + (hatch[0] - rf[0]) * q, rf[1] + (hatch[1] - rf[1]) * q]
  const [u, v] = [down(0.12), down(0.88)]
  return [
    side([[e - qf + 0.01, nose + 0.015], [zf + r * 0.3, line], [qr - 0.01 - e, line], [qr - 0.01 - e, foot], ...arch(zr, r + 0.04, r, foot), ...arch(zf, r + 0.04, r, foot), [e - qf + 0.01, foot]], w, [0, 0, 0], 't1'),
    ...(rough ? [
      ...[zf, zr].map((z) => side([...arch(z, r + 0.1, r, foot), ...arch(z, r + 0.036, r, foot).reverse()], w + 0.016, [0, 0, 0], CHARCOAL)),
      box([w + 0.012, 0.17, zf - zr - r * 2 - 0.16], [0, foot + 0.084, (zf + zr) / 2], CHARCOAL),
      slab(both([[x - 0.007, e - qf - 0.02], ...noseOf(x + 0.005, e + 0.004, qf)]), foot, 0.37, CHARCOAL),
      slab(both([...tailOf(x + 0.005, -e - 0.004, qr), [x - 0.007, qr + 0.02 - e]]), foot, 0.37, CHARCOAL),
    ] : []),
    slab(both([[x - 0.012, e - qf - 0.04], ...noseOf(x, e, qf)]), foot + 0.002, nose - 0.265, 't1'),
    slab(both([[x - 0.012, e - qf - 0.04], ...noseOf(x, e - 0.035, qf)]), nose - 0.285, nose, 't1'),
    slab(both([...tailOf(x, -e, qr), [x - 0.012, qr + 0.04 - e]]), foot + 0.002, line - 0.002, 't1'),
    slab(both([...tailOf(x - 0.02, 0.06 - e, qr), [x - 0.02, cowl[0] + 0.03]]), line - 0.05, belt, 't1'),
    bonnet(x, e, nose, cowl),
    under(r, w - 0.3, zf, zr),
    ...wheels(r, 0.2, x - 0.004, [zf, zr]),
    ...sides((k) => [plate(k, [hatch, cowl, ...roof], 0.03, tone), plate(k, glass, 0.042, DARK_GLASS), ...posts.map((z) => plate(k, [[z, belt + 0.03], [z - 0.07, belt + 0.03], [z - 0.07, scr[1] + 0.012], [z, scr[1] + 0.012]], 0.05, '#0f1519'))]),
    facet([[-a, belt - 0.03, cowl[0]], [a, belt - 0.03, cowl[0]], [top, scr[1], scr[0]], [-top, scr[1], scr[0]]], 0.03, tone),
    facet([[-a + 0.05, belt, cowl[0] - 0.045], [a - 0.05, belt, cowl[0] - 0.045], [top - 0.04, scr[1] - 0.03, scr[0] + 0.054], [-top + 0.04, scr[1] - 0.03, scr[0] + 0.054]], 0.04, DARK_GLASS),
    facet([[a, hatch[1] - 0.02, hatch[0]], [-a, hatch[1] - 0.02, hatch[0]], [-top, rf[1] - 0.014, rf[0]], [top, rf[1] - 0.014, rf[0]]], 0.03, tone),
    facet([[a - 0.13, v[1], v[0]], [-a + 0.13, v[1], v[0]], [-top + 0.09, u[1], u[0]], [top - 0.09, u[1], u[0]]], 0.045, DARK_GLASS),
    side([...roof, [rf[0], rf[1] - 0.035], [scr[0], scr[1] - 0.04]], top * 2 + 0.03, [0, 0, 0], tone),
    ...[lamp, over(lamp)].map((l) => slab(l, nose - 0.155, nose - 0.045, LAMP, { glow: 0.12 })),
    ...[back, over(back)].map((l) => slab(l, low ? line - 0.125 : line + 0.03, low ? line - 0.035 : belt - 0.05, TAIL, { glow: 0.15 })),
    ...(low ? [box([w - 0.7, 0.09, 0.02], [0, line - 0.08, 0.005 - e], BLACK)] : []),
    ...(blank ? [] : [front(x, e - 0.035, qf, nose - 0.135, nose - 0.075, BLACK)]),
    front(x, e, qf, 0.26, 0.38, BLACK),
    box([0.52, 0.11, 0.012], [0, nose - 0.255, e + 0.004], WHITE_PLATE),
    box([0.52, 0.11, 0.012], [0, line - (low ? 0.21 : 0.12), -e - 0.004], YELLOW_PLATE),
    box([w - 0.7, 0.1, 0.02], [0, 0.31, -e + 0.004], BLACK),
    box([0.22, 0.12, 0.1], [-x, belt + 0.07, cowl[0] - 0.3], 't1', { r: 0.035, ...row(2, w) }),
    ...doors.flatMap((q) => [box([w + 0.004, line - 0.29, 0.01], [0, (line + 0.27) / 2, q], CHARCOAL), box([w - 0.036, belt - line - 0.03, 0.01], [0, (line + belt) / 2 - 0.005, q], CHARCOAL)]),
    // where the line along its side runs above them they are on the widest of it
    ...handles.map((q) => box([w + (belt - 0.11 < line ? 0.022 : -0.014), 0.02, 0.14], [0, belt - 0.12, q], STAINLESS, { r: 0.006 })),
    ...(rails ? [side([...roof.slice(0, -1).map(([z, y]): P2 => [z - 0.06, y + 0.035]), ...roof.slice(0, -1).reverse().map(([z, y]): P2 => [z - 0.06, y + 0.005])], 0.03, [0.04 - top, 0, 0], STAINLESS, row(2, top * 2 - 0.08))] : []),
  ]
}

const auto = (id: string, name: string, words: string, size: V3, tints: ModelSpec['tints'], c: Car): LibThing => {
  const [x, e, [qf, qr]] = [c.w / 2, c.d / 2, ends(c)]
  return vehicle(id, name, words, size, { solid: true, tints, above: fromAbove(size[0], c.cowl[0] - 0.3, both([...tailOf(x, -e, qr), ...noseOf(x, e, qf)]), x - 0.09, c.top, [c.cowl[0], c.roof[0][0], c.roof[c.roof.length - 1][0], c.hatch[0]]) }, car(c))
}

interface Van {
  w: number
  /** Where it starts at the front and stops at the back. */
  f: number
  b: number
  ht: number
  r: number
  axles: number[]
  nose: number
  waist: number
  z: [number, number, number, number]
  /** How high the roof is over the driver, where it is higher behind that. */
  low?: number
  glass: P2[]
  doors: number[]
  handles: number[]
  rear?: 'window' | 'doors'
  /** What stands on the floor of a lorry has only a cab in front of it. */
  cab?: true
}
const start = ({ f, r, axles }: Van): number => Math.min(0.44, f - axles[0] - r - 0.08)
/** How far its sides are from the middle at the foot of the windows, and at the roof over the driver. */
const leans = ({ w, ht, waist, low = ht }: Van): P2 => [w / 2 - 0.03, w / 2 - 0.03 - (low - waist) * 0.13]
const van = (v: Van): Shape[] => {
  const { w, f, b, ht, r, axles, nose, waist, z, low = ht, glass, doors, handles, rear, cab } = v
  const [x, foot, [zf, zr], q, [a, top]] = [w / 2, 0.3, axles, start(v), leans(v)]
  const tip = nose - 0.02 + ((q - 0.1) * (waist - nose)) / (f - 0.1 - z[0])
  const lamp = hug(noseOf(x - 0.006, f - 0.03, q).slice(1, 4))
  const [end, mid] = [cab ? b : b + 0.13, nose * 0.52]
  return [
    side([[f - q + 0.01, tip], [z[0], waist - 0.014], [end, waist - 0.014], [end, foot], ...[...axles].reverse().flatMap((q) => arch(q, r + 0.055, r, foot)), [f - q + 0.01, foot]], w, [0, 0, 0], 't1'),
    slab(both([[x - 0.012, f - q - 0.04], ...noseOf(x + 0.004, f, q)]), foot - 0.05, mid, CHARCOAL),
    slab(both([[x - 0.018, f - q - 0.04], ...noseOf(x - 0.006, f - 0.03, q)]), mid - 0.02, nose, 't1'),
    slab(both([...(cab ? ([[x - 0.02, b + 0.002]] as P2[]) : corner(x - 0.004, b)), [x - 0.02, z[0] - 0.012]]), waist - 0.2, waist, 't1'),
    bonnet(x, f, nose, [z[0], waist]),
    under(r, w - 0.3, zf, zr, cab && b + 0.05),
    ...wheels(r, 0.23, x - 0.004, axles, STEEL),
    ...cabin(a, top, waist, low - 0.011, z, { glass, rear: cab ? undefined : rear, soft: 0.06, bare: low < ht }),
    ...(low < ht ? cabin(top, top - 0.09, low - 0.03, ht - 0.011, [z[1] + 0.02, z[1] - 0.42, z[2], z[2]], { blind: true, soft: 0.08 }) : []),
    ...[lamp, over(lamp)].map((l) => slab(l, nose - 0.23, nose - 0.04, '#b3c3cd', { glow: 0.12 })),
    front(x, f - 0.03, q, nose - 0.2, nose - 0.07, BLACK),
    box([0.52, 0.11, 0.024], [0, mid - 0.1, f + 0.006], WHITE_PLATE),
    box([0.2, 0.26, 0.1], [-x - 0.03, waist + 0.14, z[0] - 0.34], BLACK, { r: 0.035, ...row(2, w + 0.06) }),
    ...doors.flatMap((q) => [box([w + 0.004, waist - foot - 0.09, 0.012], [0, (waist + foot + 0.05) / 2, q], CHARCOAL), ...(q < z[1] ? sides((k) => [wire(0.012, [k * (a + 0.016), waist, q], [k * (top + 0.016 + (a - top) * 0.1), low - (low - waist) * 0.1, q], CHARCOAL)]) : [])]),
    ...handles.map((q) => box([w + 0.024, 0.03, 0.15], [0, waist - 0.12, q], BLACK, { r: 0.01 })),
    ...(cab ? [] : [
      slab(both([...corner(x - 0.004, b), [x - 0.004, b + 0.2]]), foot + 0.002, waist - 0.19, 't1'),
      slab(both([...corner(x + 0.006, b - 0.01), [x + 0.006, b + 0.3]]), foot - 0.03, 0.5, CHARCOAL),
      box([w + 0.024, 0.1, zf - zr - r * 2 - 0.16], [0, 0.62, (zf + zr) / 2], CHARCOAL),
      ...sides((k) => [box([0.085, 0.46, 0.07], [k * (x - 0.105), waist + 0.06, b + 0.024], TAIL, { r: 0.014, glow: 0.15 })]),
      // between the two doors: above this it leans in with them. It stops just short of the ledge there, so that the two do not lie in one plane
      box([0.012, waist - 0.543, 0.012], [0, (waist + 0.537) / 2, b - 0.001], CHARCOAL),
      box([0.05, 0.16, 0.03], [0.09, waist - 0.12, b - 0.003], BLACK, { r: 0.008 }),
      box([0.52, 0.11, 0.012], [-0.4, waist - 0.25, b - 0.006], YELLOW_PLATE),
    ]),
  ]
}
/** A van, or what is built on the front of one: what is added to it, and how far all of it is moved for its middle to be in the middle. `over`: what of that the plan draws. */
const onVan = (id: string, name: string, words: string, size: V3, tints: ModelSpec['tints'], by: P2, v: Van, more: Shape[], over: P2[][] = []): LibThing => {
  const [x, [a, top], z] = [v.w / 2, leans(v), v.z]
  const body = both([...(v.cab ? ([[x - 0.02, v.b]] as P2[]) : corner(x, v.b)), ...noseOf(x, v.f, start(v))])
  const higher: P2[][] = v.low ? [[[-top, z[1]], [top, z[1]], [top - 0.09, z[1] - 0.42], [0.09 - top, z[1] - 0.42]]] : []
  return vehicle(id, name, words, size, { solid: true, tints, above: shifted(by, [...fromAbove(v.w + 0.26, z[0] - 0.34, body, a, top, z), ...higher, ...over]) }, moved([by[0], 0, by[1]], [...van(v), ...more]))
}
/** The rail that a side door runs on. */
const runner = (x: number, y: number, z0: number, z1: number): Shape => box([0.034, 0.025, z0 - z1], [x - 0.011, y, (z0 + z1) / 2], CHARCOAL)

/** Wheels of a lorry: one roller for all that are on an axle, which is dark in the middle anyway, and a face to each end of it. */
const heavy = (r: number, x: number, axles: number[], plain?: true): Shape[] =>
  axles.flatMap((z): Shape[] => [
    rod(r, x * 2, [0, r, z], RUBBER, { turn: [0, 0, 90] }),
    side(oval(r * 0.6, r * 0.6, 10), x * 2 + 0.02, [0, r, z], '#9aa0a4'),
    ...(plain ? [] : [side(oval(r * 0.26, r * 0.26, 8), x * 2 + 0.08, [0, r, z], CHARCOAL)]),
  ])

/** The cab of a lorry, flat in front, from `f` back to `b`: lights, grille, steps, mirrors and a screen over the driver. */
const lorryCab = (f: number, b: number, ht: number, axle: number): Shape[] => {
  const x = 1.24
  const front = (o: number): P2[] => [[x + o, f - 0.22], [x - 0.04 + o, f - 0.07 + o], [x - 0.16 + o, f + o]]
  return [
    slab(both([[x, b], ...front(0)]), 0.72, 1.74, 't1'),
    slab(both([[x + 0.01, f - 0.8], ...front(0.02)]), 0.32, 0.86, CHARCOAL),
    ...cabin(x - 0.01, x - 0.07, 1.72, ht - 0.011, [f - 0.03, f - 0.2, b + 0.03, b], { glass: [[b + 0.8, 9]], soft: 0.09, head: 0.42 }),
    // steps up to the door
    ...sides((k) => [box([0.06, 0.42, 0.62], [k * (x - 0.015), 0.6, b + 0.42], BLACK), box([0.1, 0.03, 0.52], [k * (x - 0.02), 0.46, b + 0.42], STEEL, row(2, 0, 0.22))]),
    side(arch(axle, 0.62, 0.5, 0.5), 2 * x + 0.02, [0, 0, 0], BLACK),
    box([1.7, 0.52, 0.02], [0, 1.24, f + 0.004], BLACK),
    box([1.6, 0.03, 0.02], [0, 1.08, f + 0.014], STAINLESS, row(3, 0, 0.16)),
    ...sides((k) => [
      box([0.36, 0.18, 0.02], [k * 0.88, 0.62, f + 0.022], LAMP, { r: 0.006, glow: 0.12 }),
      box([0.1, 0.62, 0.16], [k * (x + 0.12), 2.2, f - 0.16], BLACK, { r: 0.04 }),
      bar(0.016, [k * (x - 0.04), 2.46, f - 0.2], [k * (x + 0.1), 2.44, f - 0.16], BLACK),
      box([0.012, 0.96, 0.012], [k * (x + 0.002), 1.26, b + 0.12], CHARCOAL),
      wire(0.012, [k * (x + 0.006), 1.72, b + 0.12], [k * (x + 0.006 - (0.06 * 0.9) / (ht - 1.731)), 2.62, b + 0.12], CHARCOAL),
      box([0.02, 0.04, 0.16], [k * (x + 0.006), 1.58, b + 0.24], BLACK),
    ]),
    box([2.2, 0.1, 0.16], [0, ht - 0.5, f - 0.08], '#2b3a44', { turn: [20, 0, 0] }),
    box([0.52, 0.11, 0.012], [0, 0.46, f + 0.022], WHITE_PLATE),
  ]
}
/** What the plan draws of a lorry: its mirrors, its cab, the windscreen, and what it pulls or carries behind that. */
const lorryPlan = (f: number, b: number, by: number, ...behind: P2[][]): P2[][] =>
  shifted([0, by], [square(2.82, 0.16, 0, f - 0.16), both([[1.24, b], [1.24, f - 0.22], [1.2, f - 0.07], [1.08, f]]), square(2.36, 0.17, 0, f - 0.115), square(2.1, 1.38, 0, b + 0.71), ...behind])
/** What a lorry carries is in a box, or behind curtains, on a frame: from `f` back to `b`, and from one height to another. */
const load = (f: number, b: number, y0: number, y1: number, tone: string): Shape[] => [
  box([2.54, y1 - y0, f - b], [0, (y0 + y1) / 2, (f + b) / 2], tone, { r: 0.03 }),
  box([2.55, 0.12, f - b + 0.01], [0, y0 + 0.05, (f + b) / 2], '#5d6368'),
  box([2.55, 0.08, f - b + 0.01], [0, y1 - 0.06, (f + b) / 2], '#c4c8ca', { r: 0.02 }),
  box([0.86, 0.26, f - b - 0.3], [0, y0 - 0.14, (f + b) / 2], '#2a2c2f'),
  // the doors at the back of it, with the bars that shut them, and the lights
  box([0.012, y1 - y0 - 0.26, 0.012], [0, (y0 + y1) / 2 + 0.03, b - 0.002], CHARCOAL),
  ...sides((k) => [box([0.03, y1 - y0 - 0.3, 0.03], [k * 0.36, (y0 + y1) / 2, b - 0.012], STAINLESS), box([0.03, y1 - y0 - 0.3, 0.03], [k * 0.9, (y0 + y1) / 2, b - 0.012], STAINLESS), box([0.4, 0.14, 0.04], [k * 0.96, y0 - 0.12, b + 0.03], TAIL, { r: 0.01, glow: 0.15 })]),
  box([2.34, 0.16, 0.05], [0, y0 - 0.08, b + 0.06], '#2a2c2f'),
  box([2.3, 0.16, 0.06], [0, 0.5, b + 0.08], '#d9a52c'),
  box([0.08, y0 - 0.5, 0.08], [-0.55, y0 / 2 + 0.26, b + 0.13], '#2a2c2f', row(2, 1.1)),
  box([0.52, 0.11, 0.012], [0, y0 - 0.12, b + 0.03], YELLOW_PLATE),
]
/** The rails along the side of it that nobody can fall in under. */
const guards = (z0: number, z1: number): Shape[] => sides((k) => [box([0.03, 0.11, z0 - z1], [k * 1.2, 0.52, (z0 + z1) / 2], STAINLESS, row(2, 0, 0.3)), box([0.04, 0.8, 0.06], [k * 1.17, 0.86, z0 - 0.5], '#2a2c2f', row(2, 0, 0, z1 - z0 + 1))])

/** A big tyre with bars across it: a star that comes a little out of a plain one. */
const lugged = (r: number, w: number, x: number, axles: number[], rim: string): Shape[] =>
  sides((k) =>
    axles.flatMap((z): Shape[] => [
      lathe([[0, 0], [r - 0.06, 0], [r - 0.045, w * 0.9], [r * 0.57, w], [r * 0.55, w * 0.85]], RUBBER, { at: [k * (x - w), r, z], turn: [0, 0, -90 * k] }),
      side(Array.from({ length: 22 }, (_, i): P2 => [Math.sin((i * Math.PI) / 11) * (i % 2 ? r : r - 0.07), Math.cos((i * Math.PI) / 11) * (i % 2 ? r : r - 0.07)]), w * 0.8, [k * (x - w / 2), r, z], '#242528'),
      lathe([[r * 0.565, 0.02], [r * 0.5, 0.03], [r * 0.26, 0.008], [r * 0.19, 0.08], [0, 0.08]], rim, { at: [k * (x - w * 0.1), r, z], turn: [0, 0, -90 * k] }),
    ]),
  )
/** A ram: the barrel, and the bright rod that comes out of it. */
const ram = (r: number, a: V3, b: V3, k = 0.55): Shape[] => {
  const m = a.map((q, i) => q + (b[i] - q) * k) as V3
  return [bar(r, a, m, CHARCOAL), bar(r * 0.55, m, b, CHROME)]
}

const cycle = family('item', 'Vehicles', 'BIK')
/** A wheel that is thin: its tyre, which is rounder the thicker it is, its rim and its spokes. */
const spoked = (r: number, thick: number, z: number, tyre: string, rim: string, n: number): Shape[] => {
  const [far, round] = [r - thick * 1.8, thick > 0.04]
  return [
    lathe(round ? arc(r - thick * 0.809, 0, thick, 36, 396, 6) : arc(r - thick * 0.707, 0, thick, 45, 405, 5), tyre, { at: [0, r, z], turn: [0, 0, 90] }),
    lathe([[r - thick * 2.2, 0], [r - thick * 1.5, -thick * 0.7], [r - thick * 1.5, thick * 0.7], [r - thick * 2.2, 0]], rim, { at: [0, r, z], turn: [0, 0, 90] }),
    ...Array.from({ length: n }, (_, i) => ((180 * i) / n + 9) * DEG).map((a) => wire(0.006, [0, r - Math.cos(a) * far, z - Math.sin(a) * far], [0, r + Math.cos(a) * far, z + Math.sin(a) * far], STEEL)),
    rod(round ? 0.036 : thick * 0.75, 0.1, [0, r, z], STEEL, { turn: [0, 0, 90] }),
  ]
}
interface Cycle {
  /** The wheels, how thick the tyres are, and where the hubs are, behind and in front. */
  r: number
  thick: number
  hubs: P2
  /** Where the pedals turn, the top of the tube that the saddle is on, and the two ends of the tube that the fork turns in: [forward, up]. */
  crank: P2
  seat: P2
  head: [P2, P2]
  /** How far up the saddle and the bars are, and how wide the bars are. */
  saddle: number
  bars: number
  wide: number
  tube: number
}
/** A bicycle that stands by itself, which wants a prop on one side. */
const bicycle = ({ r, thick, hubs: [b, f], crank, seat, head: [low, high], saddle, bars, wide, tube }: Cycle): Shape[] => {
  const at = ([z, y]: P2, x = 0): V3 => [x, y, z]
  // how far back the saddle's tube goes for each metre up
  const lean = (seat[0] - crank[0]) / (seat[1] - crank[1])
  const run = (saddle - seat[1]) * lean
  return [
    ...spoked(r, thick, b, RUBBER, STAINLESS, 5),
    ...spoked(r, thick, f, RUBBER, STAINLESS, 5),
    bar(tube, at(crank), at(seat), 't1'),
    rod(tube * 1.4, 0.11, at(crank), STEEL, { turn: [0, 0, 90] }),
    bar(tube, at(crank), at(low), 't1'),
    bar(tube, at([seat[0], seat[1] - 0.02]), at(high), 't1'),
    bar(tube * 1.15, at([low[0] + 0.006, low[1] - 0.02]), at([high[0] - 0.006, high[1] + 0.02]), 't1'),
    box([0.11, 0.03, 0.034], at([low[0] + 0.007, low[1] - 0.03]), 't1', { r: 0.008 }),
    ...sides((k) => [
      board([tube, tube], at(crank, k * 0.02), at([b, r], k * 0.05), 't1', { r: tube * 0.35 }),
      board([tube * 0.9, tube * 0.9], at([seat[0], seat[1] - 0.03], k * 0.012), at([b, r], k * 0.05), 't1', { r: tube * 0.3 }),
      bar(tube * 0.65, at([low[0] + 0.004, low[1] - 0.02], k * 0.045), at([f, r], k * 0.05), 't1'),
      // a crank and its pedal, one up and one down
      board([0.012, 0.022], at(crank, k * 0.05), at([crank[0] + k * 0.05, crank[1] + k * r * 0.46], k * 0.06), STEEL),
      box([0.08, 0.018, 0.06], [k * 0.105, crank[1] + k * r * 0.46, crank[0] + k * 0.05], BLACK, { r: 0.006 }),
      bar(0.016, [k * (wide / 2 - 0.12), bars, high[0] - 0.03], [k * (wide / 2), bars, high[0] - 0.05], BLACK),
      wire(0.01, [k * (wide / 2 - 0.13), bars - 0.01, high[0] - 0.02], [k * (wide / 2 - 0.03), bars - 0.02, high[0] + 0.02], STAINLESS),
    ]),
    rod(r * 0.27, 0.008, [-0.045, crank[1], crank[0]], STEEL, { turn: [0, 0, 90] }),
    rod(r * 0.14, 0.012, [-0.045, r, b], STEEL, { turn: [0, 0, 90] }),
    ...[0.24, -0.24].map((k) => wire(0.008, [-0.045, crank[1] + r * k, crank[0]], [-0.045, r + r * k * 0.52, b], '#4b4e51')),
    bar(tube * 0.78, at([seat[0] - 0.03 * lean, seat[1] - 0.03]), at([seat[0] + run - 0.03 * lean, saddle - 0.03]), STAINLESS),
    bar(tube * 0.8, at(high), at([high[0] - 0.02, bars]), STAINLESS),
    bar(0.012, [-wide / 2 + 0.11, bars, high[0] - 0.03], [wide / 2 - 0.11, bars, high[0] - 0.03], STAINLESS),
    slab([[0.075, seat[0] + run - 0.13], [0.07, seat[0] + run - 0.03], [0.022, seat[0] + run + 0.06], [0.018, seat[0] + run + 0.14], [-0.018, seat[0] + run + 0.14], [-0.022, seat[0] + run + 0.06], [-0.07, seat[0] + run - 0.03], [-0.075, seat[0] + run - 0.13]], saddle - 0.035, saddle, BLACK),
  ]
}

/** Half of what a boat has to keep the wind off. */
const SCREEN: P2[] = [[0.02, 0.86], [0.72, 0.5], [0.66, 0.3], [0.02, 0.6]]

export const VEHICLES: LibThing[] = rounded([
  auto('car-hatchback', 'Car, hatchback', 'small family five doors parked drive garage motor', [2.01, 4.3, 1.462], [PAINT('#5d7288')], { w: 1.79, d: 4.28, r: 0.325, axles: [1.28, -1.36], nose: 0.735, belt: 0.98, cowl: [1, 0.96], roof: [[0.22, 1.4], [-0.1, 1.44], [-0.7, 1.455], [-1.25, 1.435], [-1.62, 1.395]], hatch: [-1.93, 0.99], top: 0.6, glass: [[0.86, 1.01], [0.26, 1.355], [-0.1, 1.39], [-0.7, 1.4], [-1.15, 1.38], [-1.42, 1.22], [-1.36, 1.03]], posts: [-0.12], doors: [0.86, -0.155, -0.94], handles: [-0.02, -0.82] }),
  auto('car-saloon', 'Car, saloon', 'four doors boot large family company parked drive garage motor', [2.05, 4.72, 1.442], [PAINT('#8b9096')], { w: 1.83, d: 4.7, r: 0.33, axles: [1.44, -1.38], nose: 0.72, belt: 0.96, cowl: [1.02, 0.94], roof: [[0.2, 1.385], [-0.15, 1.425], [-0.6, 1.435], [-0.95, 1.415], [-1.2, 1.375]], hatch: [-1.78, 0.985], top: 0.6, glass: [[0.86, 0.99], [0.24, 1.34], [-0.15, 1.375], [-0.6, 1.38], [-0.98, 1.355], [-1.42, 1.08], [-1.4, 1.01]], posts: [-0.16], doors: [0.88, -0.195, -0.98], handles: [-0.06, -0.86] }),
  auto('car-estate', 'Car, estate', 'five doors large family company parked drive garage motor', [2.05, 4.74, 1.49], [PAINT('#3f4a56')], { w: 1.83, d: 4.72, r: 0.33, axles: [1.44, -1.38], nose: 0.73, belt: 0.97, cowl: [1.02, 0.95], roof: [[0.2, 1.4], [-0.2, 1.445], [-1, 1.455], [-1.7, 1.435], [-1.94, 1.4]], hatch: [-2.14, 0.99], top: 0.6, glass: [[0.86, 1], [0.24, 1.355], [-0.2, 1.395], [-1, 1.405], [-1.66, 1.385], [-1.88, 1.3], [-1.86, 1.02]], posts: [-0.16, -1.12], doors: [0.88, -0.195, -0.98], handles: [-0.06, -0.86], rails: true }),
  auto('car-suv', 'Car, four by four', 'suv off road tall family parked drive garage motor', [2.08, 4.52, 1.705], [PAINT('#6d4038')], { w: 1.86, d: 4.5, r: 0.36, axles: [1.36, -1.3], nose: 0.87, belt: 1.11, cowl: [1.02, 1.09], roof: [[0.3, 1.6], [-0.05, 1.655], [-0.8, 1.67], [-1.5, 1.645], [-1.82, 1.6]], hatch: [-2.03, 1.13], top: 0.64, glass: [[0.88, 1.14], [0.33, 1.555], [-0.05, 1.605], [-0.8, 1.615], [-1.45, 1.59], [-1.72, 1.48], [-1.64, 1.17]], posts: [-0.12, -1.02], doors: [0.86, -0.155, -0.95], handles: [-0.02, -0.82], rails: true, rough: true }),
  auto('car-small-electric', 'Car, small electric', 'ev battery city three doors little parked drive garage motor', [1.95, 3.72, 1.535], [PAINT('#7f9fae'), { name: 'Roof', tone: '#e8e8e4' }], { w: 1.73, d: 3.7, r: 0.32, axles: [1.16, -1.2], nose: 0.8, belt: 1, cowl: [1.08, 0.98], roof: [[0.44, 1.46], [0.12, 1.515], [-0.5, 1.53], [-1.1, 1.51], [-1.4, 1.47]], hatch: [-1.62, 1.02], top: 0.59, glass: [[0.94, 1.03], [0.46, 1.415], [0.12, 1.465], [-0.5, 1.475], [-1, 1.455], [-1.28, 1.36], [-1.2, 1.06]], posts: [-0.3], doors: [0.76, -0.335], handles: [-0.2], tone: 't2', blank: true }),
  auto('car-sports', 'Car, sports', 'two doors fast coupe low parked garage motor', [2.1, 4.47, 1.26], [PAINT('#9c2f2a')], { w: 1.88, d: 4.45, r: 0.345, axles: [1.36, -1.24], nose: 0.65, belt: 0.86, cowl: [0.74, 0.845], roof: [[-0.02, 1.19], [-0.28, 1.235], [-0.6, 1.25], [-0.9, 1.23], [-1.14, 1.18]], hatch: [-1.82, 0.9], top: 0.55, glass: [[0.6, 0.89], [0.02, 1.15], [-0.28, 1.185], [-0.6, 1.195], [-0.86, 1.165], [-1.2, 0.98], [-1.12, 0.9]], posts: [-0.5], doors: [0.72, -0.62], handles: [-0.46] }),
  onVan('van-small', 'Van, small', 'car derived panel trade works delivery tradesman parked drive motor', [2.11, 4.486, 1.835], [PAINT(VAN_WHITE)], [0, 0], { w: 1.85, f: 2.225, b: -2.225, ht: 1.82, r: 0.32, axles: [1.36, -1.36], nose: 0.86, waist: 1.07, z: [1.4, 0.66, -2.13, -2.19], glass: [[-0.12, 9]], doors: [0.86, -0.18, -0.98], handles: [-0.05], rear: 'doors' }, [
    runner(0.93, 0.9, -0.98, -1.95),
  ]),
  onVan('van-medium', 'Van, medium', 'panel trade works delivery tradesman parked drive motor', [2.23, 5.036, 1.985], [PAINT(VAN_WHITE)], [0, 0], { w: 1.97, f: 2.5, b: -2.5, ht: 1.97, r: 0.34, axles: [1.57, -1.53], nose: 0.98, waist: 1.18, z: [1.76, 0.98, -2.41, -2.47], glass: [[0.16, 9]], doors: [1.08, 0.1, -0.95], handles: [0.24], rear: 'doors' }, [
    runner(0.99, 1.02, -0.95, -2.2),
  ]),
  onVan('van-large', 'Van, large, with a roof rack', 'high top panel trade works ladder delivery tradesman parked motor', [2.31, 6.016, 2.715], [PAINT(VAN_WHITE)], [0, 0], { w: 2.05, f: 2.99, b: -2.99, ht: 2.52, low: 2.08, r: 0.35, axles: [1.98, -1.78], nose: 1.08, waist: 1.3, z: [2.26, 1.42, -2.91, -2.96], glass: [[0.62, 9]], doors: [1.5, 0.56, -0.72], handles: [0.7], rear: 'doors' }, [
    runner(1.03, 1.12, -0.72, -2.5),
    ...sides((k) => [box([0.035, 0.035, 3.3], [k * 0.72, 2.62, -1.1], STEEL), box([0.035, 0.14, 0.035], [k * 0.72, 2.56, 0.45], STEEL, row(3, 0, 0, -1.55))]),
    box([1.46, 0.03, 0.045], [0, 2.632, 0.45], STEEL, row(5, 0, 0, -0.775)),
    // a ladder is what is mostly on it
    box([0.03, 0.07, 3.1], [-0.42, 2.68, -1.05], STAINLESS, row(2, 0.36)),
    box([0.34, 0.025, 0.035], [-0.24, 2.68, 0.35], STAINLESS, row(8, 0, 0, -0.4)),
  ], [square(1.48, 3.3, 0, -1.1), ...[-0.32, -1.1, -1.88].map((z) => square(1.46, 0.045, 0, z)), square(0.39, 3.1, -0.24, -1.05), ...[0, -0.7, -1.4, -2.1].map((z) => square(0.33, 0.035, -0.24, z))]),
  onVan('pick-up', 'Pick-up, double cab', 'truck 4x4 works farm open back parked drive motor', [2.13, 5.374, 1.815], [PAINT('#77808a')], [0, -0.006], { w: 1.87, f: 2.675, b: -0.78, ht: 1.8, r: 0.38, axles: [1.75], nose: 1.04, waist: 1.17, z: [1.42, 0.62, -0.64, -0.74], glass: [[-0.06, 9], [-9, -0.12]], doors: [1.16, -0.08], handles: [0.08, -0.62], cab: true }, [
    ...sides((k) => [side([[-0.78, 1.16], [-2.66, 1.16], [-2.66, 0.44], ...arch(-1.52, 0.43, 0.38, 0.44), [-0.78, 0.44]], 0.07, [k * 0.9, 0, 0], 't1'), box([0.07, 0.24, 0.05], [k * 0.885, 0.98, -2.655], TAIL, { r: 0.01, glow: 0.15 })]),
    // the boxes over its back wheels stand up in the bed
    side(arch(-1.52, 0.44, 0.38, 0.44), 0.3, [-0.72, 0, 0], BLACK, row(2, 1.44)),
    ...wheels(0.38, 0.24, 0.931, [-1.52], STEEL),
    box([1.76, 0.05, 1.8], [0, 0.66, -1.72], BLACK),
    box([1.76, 0.6, 0.05], [0, 0.86, -0.82], 't1'),
    box([1.78, 0.62, 0.06], [0, 0.84, -2.63], 't1', { r: 0.015 }),
    box([0.24, 0.05, 0.012], [0, 1.02, -2.664], BLACK),
    box([1.84, 0.16, 0.14], [0, 0.45, -2.6], CHARCOAL, { r: 0.03 }),
    box([0.52, 0.11, 0.012], [0, 0.45, -2.675], YELLOW_PLATE),
  ], [square(1.87, 1.88, 0, -1.72), square(1.73, 1.78, 0, -1.72), square(0.3, 0.84, -0.72, -1.52), square(0.3, 0.84, 0.72, -1.52), square(1.84, 0.08, 0, -2.64)]),
  onVan('van-luton', 'Van, luton with a tail lift', 'box removals moving house furniture delivery truck motor', [2.31, 6.913, 3.13], [PAINT(VAN_WHITE), { name: 'Box', tone: '#dfe1e0' }], [0, -0.036], { w: 2.05, f: 3.475, b: 1.42, ht: 2.12, r: 0.35, axles: [2.5], nose: 1.08, waist: 1.3, z: [2.74, 1.98, 1.5, 1.45], glass: [[1.62, 9]], doors: [2.05], handles: [1.62], cab: true }, [
    box([2.18, 2.3, 4.72], [0, 1.98, -0.98], 't2', { r: 0.03 }),
    side([[1.3, 2.13], [2.3, 2.13], [2.62, 2.4], [2.62, 2.86], [2.4, 3.13], [1.3, 3.13]], 2.17, [0, 0, 0], 't2'),
    box([2.19, 0.09, 4.73], [0, 0.88, -0.98], '#5d6368'),
    box([0.8, 0.22, 4.7], [0, 0.68, -0.9], '#2a2c2f'),
    box([2.186, 0.05, 4.726], [0, 3.05, -0.98], '#c4c8ca'),
    ...wheels(0.35, 0.42, 1.06, [-1.7], STEEL, true),
    side(arch(-1.7, 0.42, 0.35, 0.5), 2.1, [0, 0, 0], BLACK),
    box([2, 1.46, 0.05], [0, 1.62, -3.362], '#8d9297'),
    box([2.02, 0.09, 0.08], [0, 0.86, -3.38], '#d9a52c'),
    box([2, 0.13, 0.06], [0, 0.66, -3.27], '#2a2c2f'),
    ...sides((k) => [box([0.08, 0.32, 0.03], [k * 1.03, 2.62, -3.35], TAIL, { glow: 0.15 }), box([0.24, 0.1, 0.03], [k * 0.86, 0.66, -3.3], TAIL, { glow: 0.15 })]),
    box([0.52, 0.11, 0.012], [0, 0.66, -3.304], YELLOW_PLATE),
  ], [square(2.17, 1.32, 0, 1.96), square(2.18, 4.72, 0, -0.98), square(2.02, 0.08, 0, -3.38)]),
  onVan('van-tipper', 'Tipper', 'drop side truck lorry builder rubble soil works landscaping motor', [2.31, 6.004, 2.345], [PAINT(VAN_WHITE), { name: 'Body', tone: '#6f777d' }], [0, -0.016], { w: 2.05, f: 3, b: 0.92, ht: 2.12, r: 0.35, axles: [2.02], nose: 1.08, waist: 1.3, z: [2.26, 1.5, 1, 0.95], glass: [[1.12, 9]], doors: [1.56], handles: [1.12], cab: true }, [
    box([2.1, 0.1, 3.72], [0, 0.98, -1.12], 't2'),
    box([0.8, 0.26, 4.2], [0, 0.78, -0.85], '#2a2c2f'),
    box([2, 0.13, 0.06], [0, 0.74, -2.93], '#2a2c2f'),
    ...sides((k) => [box([0.04, 0.42, 3.72], [k * 1.03, 1.22, -1.12], 't2'), box([0.044, 0.41, 0.06], [k * 1.038, 1.22, 0.4], '#565d62', row(5, 0, 0, -0.76))]),
    box([2.06, 0.42, 0.04], [0, 1.22, -2.96], 't2'),
    // the frame that keeps the load off the cab
    box([2.06, 0.62, 0.04], [0, 1.32, 0.74], 't2'),
    box([0.05, 0.72, 0.05], [-1, 1.96, 0.74], 't2', row(2, 2)),
    box([2.05, 0.05, 0.05], [0, 2.32, 0.74], 't2'),
    wire(0.03, [-0.8, 1.62, 0.74], [-0.8, 2.3, 0.74], 't2', row(9, 0.2)),
    lathe([[0, 1], [0.98, 1.02], [0.86, 1.2], [0.4, 1.42], [0, 1.46]], '#6a5138', { at: [0, 0, -0.5] }),
    box([1.7, 0.42, 1.5], [0, 1.13, -1.75], '#6a5138', { r: 0.16, turn: [5, 6, 0] }),
    ...wheels(0.35, 0.42, 1.03, [-1.62], STEEL, true),
    box([0.08, 0.34, 0.14], [-0.33, 0.5, -1.62], '#2a2c2f', row(2, 0.66)),
    box([2.02, 0.03, 0.9], [0, 0.78, -1.62], BLACK),
    ...sides((k) => [box([0.24, 0.1, 0.03], [k * 0.84, 0.74, -2.971], TAIL, { glow: 0.15 })]),
    box([0.52, 0.11, 0.012], [0, 0.74, -2.962], YELLOW_PLATE),
  ], [square(2.1, 3.72, 0, -1.12), square(2.02, 3.66, 0, -1.11), oval(0.86, 0.86, 12, 0, -0.5), soft(1.7, 1.5, 0.16, 2, 0, -1.75)]),
  vehicle('lorry', 'Lorry, 18 tonnes', 'rigid box truck hgv delivery goods haulage motor', [2.82, 9.759, 3.9], { solid: true, tints: [PAINT('#34577f'), { name: 'Box', tone: '#dcdedd' }], above: lorryPlan(4.85, 2.7, -0.003, square(0.84, 0.3, 0, 2.6), square(2.54, 7.35, 0, -1.175)) }, moved([0, 0, -0.003], [
    ...lorryCab(4.85, 2.7, 3.1, 3.5),
    ...load(2.5, -4.85, 1.24, 3.9, 't2'),
    box([0.84, 0.24, 1.2], [0, 1.1, 2.6], '#2a2c2f'),
    side([[2.72, 0], [4.1, 0.04], [2.9, 0.62], [2.72, 0.66]], 2.1, [0, 3.09, 0], 't1'),
    ...heavy(0.5, 1.262, [3.5]),
    ...heavy(0.5, 1.2, [-2.1]),
    side(arch(-2.1, 0.62, 0.5, 0.62), 2.38, [0, 0, 0], BLACK),
    ...guards(1.9, -1.3),
    box([0.62, 0.52, 1.1], [0.86, 0.72, 1.55], STAINLESS, { r: 0.06 }),
  ])),
  vehicle('lorry-articulated', 'Lorry, articulated, 44 tonnes', 'artic truck hgv curtain sided trailer haulage delivery goods motor', [2.82, 16.498, 3.98], { solid: true, tints: [PAINT('#8c3a34'), { name: 'Curtains', tone: '#4d6b86' }], above: lorryPlan(8.189, 5.94, 0.028, square(0.9, 0.8, 0, 5.68), square(0.6, 0.6, 0.9, 5.4), square(2.54, 13.6, 0, -1.45)) }, moved([0, 0, 0.028], [
    ...lorryCab(8.189, 5.94, 3.4, 6.8),
    side([[5.96, 0], [7.44, 0.04], [6.24, 0.52], [5.96, 0.56]], 2.1, [0, 3.39, 0], 't1'),
    ...load(5.35, -8.25, 1.24, 3.98, 't2'),
    // the straps that keep the curtains tight
    box([2.548, 2.5, 0.05], [0, 2.6, 4.6], '#3b5268', row(9, 0, 0, -1.5)),
    box([2.552, 2.62, 0.09], [0, 2.6, 5.315], '#c4c8ca'),
    ...heavy(0.5, 1.262, [6.8]),
    ...heavy(0.5, 1.2, [3.2]),
    ...heavy(0.5, 1.2, [-3.9, -5.2, -6.5], true),
    box([0.9, 0.24, 3.6], [0, 0.94, 4.4], '#2a2c2f'),
    side([[2.55, 0.96], [2.62, 1.1], [3.78, 1.1], [3.85, 0.96]], 2.42, [0, 0, 0], BLACK),
    ...sides((k) => [box([0.12, 1.07, 0.12], [k * 0.8, 0.725, 1.7], STEEL), box([0.26, 0.03, 0.26], [k * 0.8, 0.2, 1.7], STEEL)]),
    ...guards(0.9, -2.9),
    box([0.6, 0.5, 1.2], [0.9, 0.72, 5.05], STAINLESS, { r: 0.06 }),
    box([0.3, 0.06, 0.06], [0.52, 0.9, 4.7], '#2a2c2f', row(2, 0, 0, 0.7)),
  ])),
  onVan('minibus', 'Minibus, 17 seats', 'school community people carrier coach taxi passengers motor', [2.33, 6.696, 2.715], [PAINT(VAN_WHITE), { name: 'Stripe', tone: '#3d6fa3' }], [0, 0.13], { w: 2.07, f: 3.2, b: -3.46, ht: 2.7, low: 2.12, r: 0.35, axles: [2.2, -1.55], nose: 1.08, waist: 1.3, z: [2.46, 1.62, -3.38, -3.43], glass: [[0.8, 9], [-0.24, 0.74], [-1.28, -0.3], [-2.32, -1.34], [-9, -2.38]], doors: [1.7, 0.76, -0.24], handles: [0.9], rear: 'doors' }, [
    box([2.082, 0.1, 5.96], [0, 0.9, -0.25], 't2'),
    runner(1.04, 1.12, -0.26, -1.3),
  ]),
  vehicle('coach', 'Coach or bus, 53 seats', 'passengers tour school trip travel motor', [2.78, 12.46, 3.6], { solid: true, tints: [PAINT('#e3e2dc'), { name: 'Stripe', tone: '#3f7d86' }] }, moved([0, 0, -0.12], [
    ...((o: number): Shape[] => {
      const plan = (x: number, e: number) => both([[x - 0.3, -e], [x - 0.08, -e + 0.08], [x, -e + 0.32], [x, e - 0.5], [x - 0.09, e - 0.16], [x - 0.34, e - 0.03], [x - 0.8, e]])
      return [slab(plan(1.275, 6.1), 0.36, 1.62, 't1'), slab(plan(1.275 - o, 6.1 - o), 1.6, 3.06, DARK_GLASS), slab(plan(1.27, 6.092), 3.02, 3.36, 't1'), slab(plan(1.285, 6.11), 0.28, 0.5, CHARCOAL), slab(plan(1.281, 6.106), 1.28, 1.44, 't2')]
    })(0.02),
    box([2.3, 0.26, 11.7], [0, 3.42, -0.05], 't1', { r: 0.12 }),
    box([1.7, 0.16, 2.2], [0, 3.52, -2.6], '#cfd1cf', { r: 0.06 }),
    // between one window and the next, right across
    box([2.535, 1.44, 0.05], [0, 2.32, 3.6], CHARCOAL, row(7, 0, 0, -1.45)),
    ...[3.62, -2.9, -4.2].flatMap((z): Shape[] => [side(arch(z, 0.6, 0.5, 0.42), 2.562, [0, 0, 0], BLACK)]),
    ...heavy(0.5, 1.29, [3.62]),
    ...heavy(0.5, 1.29, [-2.9, -4.2], true),
    // its doors are on the side of the kerb
    box([0.03, 2.5, 0.86], [1.268, 1.72, 4.98], '#26323a', { r: 0.006 }),
    box([0.034, 2.4, 0.03], [1.27, 1.72, 4.98], '#8d9297'),
    box([0.03, 2.5, 0.86], [1.268, 1.72, -1.28], '#26323a', { r: 0.006 }),
    box([0.034, 2.4, 0.03], [1.27, 1.72, -1.28], '#8d9297'),
    box([2.558, 0.6, 0.012], [0, 0.86, 2.6], '#8a8b88', row(4, 0, 0, -1.05)),
    ...sides((k) => [
      box([0.5, 0.16, 0.05], [k * 0.86, 0.78, 6.06], LAMP, { r: 0.02, glow: 0.12, turn: [0, k * 12, 0] }),
      box([0.1, 0.44, 0.05], [k * 1.13, 1.05, -6.05], TAIL, { r: 0.012, glow: 0.15, turn: [0, k * -20, 0] }),
      bar(0.022, [k * 1.12, 3.2, 5.9], [k * 1.3, 2.98, 6.3], BLACK),
      box([0.16, 0.5, 0.1], [k * 1.31, 2.72, 6.3], BLACK, { r: 0.045 }),
    ]),
    box([0.012, 1.4, 0.012], [0, 2.32, 6.084], CHARCOAL),
    box([1.5, 0.2, 0.012], [0, 2.9, 6.086], '#3a3420'),
    box([0.52, 0.11, 0.012], [0, 0.62, 6.104], WHITE_PLATE),
    box([0.52, 0.11, 0.012], [0, 0.9, -6.104], YELLOW_PLATE),
    box([1.7, 0.42, 0.014], [0, 1.02, -6.1], CHARCOAL),
  ])),
  onVan('ambulance', 'Ambulance', 'emergency hospital paramedic blue lights rescue 999 motor', [2.31, 6.698, 2.77], [PAINT('#e3c02c'), { name: 'Blocks', tone: '#3f8a4d' }], [0, 0.081], { w: 2.05, f: 3.25, b: 1.2, ht: 2.12, r: 0.35, axles: [2.27], nose: 1.08, waist: 1.3, z: [2.51, 1.75, 1.3, 1.25], glass: [[1.4, 9]], doors: [1.82], handles: [1.38], cab: true }, [
    box([2.16, 2.12, 4.42], [0, 1.6, -1.03], 't1', { r: 0.07 }),
    side([[1.1, 2.1], [1.72, 2.1], [1.62, 2.34], [1.26, 2.66], [1.1, 2.66]], 2.08, [0, 0, 0], 't1'),
    // blocks of green, every other one along two lines
    box([2.172, 0.3, 0.46], [0, 1.1, 0.66], 't2', { again: [{ n: 5, by: [0, 0, -0.92] }] }),
    box([2.172, 0.3, 0.46], [0, 1.4, 0.2], 't2', { again: [{ n: 4, by: [0, 0, -0.92] }] }),
    box([2.075, 0.3, 0.42], [0, 0.72, 1.42], 't2'),
    box([2.19, 0.44, 0.7], [0, 2.02, -0.3], DARK_GLASS, { r: 0.02 }),
    box([0.012, 1.86, 0.9], [1.082, 1.62, -0.3], '#d2b229'),
    box([0.022, 0.05, 0.16], [1.085, 1.5, 0.04], BLACK),
    side(arch(-1.55, 0.42, 0.35, 0.5), 2.18, [0, 0, 0], BLACK),
    ...wheels(0.35, 0.3, 1.1, [-1.55], STEEL),
    box([2.17, 0.12, 4.3], [0, 0.595, -1.03], CHARCOAL),
    box([1.9, 0.14, 0.26], [0, 2.7, 0.98], '#2f62b5', { r: 0.03, glow: 0.45 }),
    box([0.34, 0.1, 0.14], [-0.8, 2.68, -3.1], '#2f62b5', { r: 0.03, glow: 0.45, ...row(2, 1.6) }),
    box([0.22, 0.06, 0.05], [-0.42, 0.96, 3.236], '#2f62b5', { glow: 0.45, ...row(2, 0.84) }),
    // the doors at the back
    box([0.86, 1.72, 0.014], [-0.44, 1.5, -3.244], '#dcba2b', { r: 0.004, ...row(2, 0.88) }),
    box([0.56, 0.5, 0.02], [-0.44, 2, -3.244], DARK_GLASS, row(2, 0.88)),
    box([0.86, 0.24, 0.02], [-0.44, 1.06, -3.244], RUSTY, row(2, 0.88)),
    ...sides((k) => [box([0.14, 0.42, 0.03], [k * 0.98, 1.42, -3.24], TAIL, { glow: 0.15 })]),
    box([1.9, 0.08, 0.3], [0, 0.5, -3.28], STEEL),
    box([0.52, 0.11, 0.012], [0, 0.7, -3.246], YELLOW_PLATE),
  ], [square(2.08, 0.62, 0, 1.41), square(1.9, 0.3, 0, -3.28), square(2.16, 4.42, 0, -1.03), square(1.9, 0.26, 0, 0.98), square(0.34, 0.14, -0.8, -3.1), square(0.34, 0.14, 0.8, -3.1)]),
  vehicle('caravan', 'Caravan, touring, four berths', 'camping holiday tow trailer mobile home pitch site', [2.277, 6.495, 2.57], { solid: true, tints: [PAINT('#eceae4'), { name: 'Stripe', tone: '#7a8f9c' }] }, moved([-0.002, 0, -0.362], [
    side([[-2.75, 0.4], [2.3, 0.4], [2.6, 0.66], [2.64, 0.9], [2.58, 1.3], [2.2, 2.28], [1.94, 2.46], [1.4, 2.52], [-2.3, 2.52], [-2.66, 2.4], [-2.8, 2.1], [-2.86, 1], [-2.84, 0.6]], 2.2, [0, 0, 0], 't1'),
    box([2.21, 0.16, 5.1], [0, 1.02, -0.2], 't2'),
    box([2.22, 0.05, 5.2], [0, 0.44, -0.24], '#8d9297'),
    box([2.216, 0.56, 1.3], [0, 1.62, 1.12], DARK_GLASS, { r: 0.03 }),
    box([2.216, 0.5, 0.8], [0, 1.65, -1.9], DARK_GLASS, { r: 0.03 }),
    box([0.02, 0.5, 0.7], [-1.105, 1.65, -0.5], DARK_GLASS, { r: 0.006 }),
    // the door is on the side of the kerb
    box([0.03, 1.72, 0.66], [1.1, 1.36, -0.45], '#dedcd6', { r: 0.008 }),
    box([0.036, 0.4, 0.4], [1.1, 1.92, -0.45], DARK_GLASS, { r: 0.008 }),
    box([0.05, 0.05, 0.12], [1.112, 1.36, -0.22], BLACK, { r: 0.01 }),
    box([0.3, 0.04, 0.5], [0.99, 0.3, -0.45], STEEL, { r: 0.008 }),
    ...[-0.7, 0, 0.7].map((x) => facet([[x - 0.32, 1.42, 2.552], [x + 0.32, 1.42, 2.552], [x + 0.32, 2.14, 2.275], [x - 0.32, 2.14, 2.275]], 0.05, DARK_GLASS)),
    box([1.5, 0.56, 0.05], [0, 1.72, -2.84], DARK_GLASS, { r: 0.012, turn: [-3, 0, 0] }),
    ...wheels(0.32, 0.18, 1.12, [-0.98], STEEL, true),
    side(arch(-0.98, 0.39, 0.34, 0.4), 2.226, [0, 0, 0], CHARCOAL),
    ...sides((k) => [bar(0.035, [k * 0.8, 0.42, 2.3], [0.02 * k, 0.42, 3.42], STEEL), box([0.1, 0.34, 0.05], [k * 1, 0.78, -2.86], TAIL, { r: 0.012, glow: 0.15 }), bar(0.02, [k * 0.8, 0.42, 1.9], [k * 0.86, 0.004, 1.96], STEEL), bar(0.02, [k * 0.8, 0.42, -2.3], [k * 0.86, 0.004, -2.36], STEEL)]),
    box([0.1, 0.1, 0.3], [0, 0.44, 3.46], BLACK, { r: 0.03 }),
    bar(0.022, [0.19, 0.12, 3.1], [0.19, 0.86, 3.1], STEEL),
    rod(0.09, 0.06, [0.19, 0.09, 3.1], RUBBER, { turn: [0, 0, 90] }),
    box([0.62, 0.06, 0.5], [0, 2.54, -1.2], '#dddbd5', { r: 0.02, ...row(2, 0, 0, 1.7) }),
    box([0.52, 0.11, 0.012], [0, 0.62, -2.846], YELLOW_PLATE),
  ])),
  onVan('motor-home', 'Motorhome', 'motor home camper van campervan holiday camping recreational sleeping', [2.372, 7.004, 3], [PAINT('#eceae4'), { name: 'Stripe', tone: '#a5764f' }], [-0.019, -0.016], { w: 2.05, f: 3.5, b: 1.5, ht: 2.12, r: 0.35, axles: [2.52], nose: 1.08, waist: 1.3, z: [2.76, 2, 1.55, 1.5], glass: [[1.62, 9]], doors: [2.07], handles: [1.64], cab: true }, [
    side([[-3.36, 0.5], [1.52, 0.5], [1.52, 2.02], [2.42, 2.14], [2.66, 2.36], [2.6, 2.62], [2.3, 2.84], [1.8, 2.92], [-3.2, 2.92], [-3.4, 2.78], [-3.47, 1.2], [-3.46, 0.7]], 2.26, [0, 0, 0], 't1'),
    box([2.27, 0.14, 4.7], [0, 1.16, -0.9], 't2'),
    box([2.27, 0.05, 1], [0, 2.38, 1.9], 't2'),
    box([2.276, 0.54, 1.1], [0, 1.76, 0.4], DARK_GLASS, { r: 0.03 }),
    box([2.276, 0.5, 0.9], [0, 1.78, -2.5], DARK_GLASS, { r: 0.03 }),
    box([0.03, 1.86, 0.64], [1.13, 1.46, -1.2], '#dedcd6', { r: 0.008 }),
    box([0.036, 0.42, 0.4], [1.13, 2.02, -1.2], DARK_GLASS, { r: 0.008 }),
    box([0.05, 0.05, 0.12], [1.142, 1.46, -0.98], BLACK, { r: 0.01 }),
    box([2.27, 0.26, 4.4], [0, 0.5, -0.9], CHARCOAL),
    side(arch(-1.72, 0.42, 0.35, 0.37), 2.282, [0, 0, 0], BLACK),
    ...wheels(0.35, 0.24, 1.15, [-1.72], STEEL),
    box([1.3, 0.5, 0.05], [0, 1.9, -3.45], DARK_GLASS, { r: 0.012, turn: [-2, 0, 0] }),
    ...sides((k) => [box([0.12, 0.5, 0.05], [k * 1, 0.94, -3.461], TAIL, { r: 0.012, glow: 0.15 })]),
    box([0.7, 0.08, 0.6], [0, 2.94, -0.4], '#dddbd5', { r: 0.02 }),
    box([0.8, 0.1, 1], [0, 2.95, -2.2], '#d2d4d2', { r: 0.03 }),
    // the blind that is wound out on the side of the door
    rod(0.055, 3.6, [1.15, 2.82, -0.9], '#c9cbca', { turn: [90, 0, 0] }),
    box([0.52, 0.11, 0.012], [0, 0.72, -3.466], YELLOW_PLATE),
  ], [square(2.26, 6.13, 0, -0.405), square(2.26, 5, 0, -0.7), square(0.7, 0.6, 0, -0.4), square(0.8, 1, 0, -2.2), square(0.11, 3.6, 1.15, -0.9)]),
  vehicle('trailer', 'Trailer', 'car tow garden camping waste tip runs box open small', [1.62, 2.775, 0.895], { tints: [{ name: 'Body', tone: '#a9afb2' }] }, moved([0, 0, -0.022], [
    ...sides((k) => [box([0.03, 0.42, 1.9], [k * 0.58, 0.66, -0.4], 't1'), box([0.045, 0.05, 1.908], [k * 0.58, 0.87, -0.4], STEEL), box([0.22, 0.03, 0.76], [k * 0.7, 0.62, -0.42], CHARCOAL, { r: 0.012 }), facet([[k * 0.6, 0.62, -0.04], [k * 0.81, 0.62, -0.04], [k * 0.81, 0.46, 0.1], [k * 0.6, 0.46, 0.1]], 0.024, CHARCOAL), facet([[k * 0.6, 0.62, -0.8], [k * 0.81, 0.62, -0.8], [k * 0.81, 0.46, -0.94], [k * 0.6, 0.46, -0.94]], 0.024, CHARCOAL)]),
    box([1.13, 0.42, 0.03], [0, 0.66, 0.535], 't1'),
    box([1.13, 0.42, 0.03], [0, 0.66, -1.335], 't1'),
    box([1.16, 0.05, 0.05], [0, 0.87, -1.33], STEEL, row(2, 0, 0, 1.86)),
    box([1.14, 0.04, 1.88], [0, 0.46, -0.4], '#8a6a48'),
    ...wheels(0.27, 0.15, 0.79, [-0.42], STEEL, true),
    box([0.04, 0.18, 0.06], [-0.5, 0.36, -0.42], CHARCOAL, row(2, 1)),
    ...sides((k) => [bar(0.022, [k * 0.5, 0.42, 0.5], [k * 0.02, 0.42, 1.28], STEEL), box([0.2, 0.09, 0.03], [k * 0.46, 0.42, -1.35], TAIL, { glow: 0.15 })]),
    box([0.08, 0.08, 0.22], [0, 0.43, 1.3], CHARCOAL, { r: 0.025 }),
    bar(0.018, [0.155, 0.1, 1], [0.155, 0.7, 1], STEEL),
    rod(0.075, 0.05, [0.155, 0.075, 1], RUBBER, { turn: [0, 0, 90] }),
    box([0.5, 0.11, 0.012], [0, 0.42, -1.357], YELLOW_PLATE),
  ])),
  vehicle('boat-trailer', 'Boat on a trailer', 'speedboat motorboat dinghy yacht harbour marina sea fishing tow', [2.065, 5.985, 1.986], { solid: true, tints: [{ name: 'Hull', tone: '#e9e8e3' }, { name: 'Stripe', tone: '#2f5679' }], above: shifted([0, -0.298], [square(1.7, 0.05, 0, -2.66), [[-0.45, 2.1], [0.45, 2.1], [0.05, 3.1], [-0.05, 3.1]], square(0.1, 0.26, 0, 3.16), both([[0.96, -2.2], [1.03, -0.6], [0.94, 0.8], [0.56, 1.9], [0.04, 2.62]]), both([[0.78, -2.12], [0.86, -0.6], [0.8, 0.6]]), square(1.5, 0.42, 0, -1.86), ...[-0.42, 0.42].map((x) => square(0.5, 0.6, x, -0.66)), ...[SCREEN, over(SCREEN)], soft(0.3, 0.42, 0.08, 2, 0, -2.42)]) }, moved([0, 0, -0.298], [
    ...((ribs: [number, number, number, number, number, number][]) =>
      sides((k) =>
        ribs.slice(1).flatMap(([z, keel, bx, by, tx, ty], i): Shape[] => {
          const [z0, keel0, bx0, by0, tx0, ty0] = ribs[i]
          const [A, B, C, D, E, F]: V3[] = [[0, keel0, z0], [k * bx0, by0, z0], [k * tx0, ty0, z0], [0, keel, z], [k * bx, by, z], [k * tx, ty, z]]
          return [[A, D, E], [A, E, B], [B, E, F], [B, F, C]].map((p) => facet(p, 0.004, 't1'))
        }),
      ))([[-2.2, 0.62, 0.82, 0.82, 0.96, 1.42], [-0.6, 0.6, 0.84, 0.82, 1.02, 1.45], [0.8, 0.62, 0.66, 0.9, 0.92, 1.52], [1.9, 0.76, 0.3, 1.04, 0.56, 1.62], [2.62, 1.2, 0.03, 1.36, 0.04, 1.72]]),
    // the board across the back, the deck in front and the floor
    cut([[0, 0.62], [0.82, 0.82], [0.96, 1.42], [-0.96, 1.42], [-0.82, 0.82]], 0.04, [0, 0, -2.2], 't1'),
    ...sides((k) => [facet([[0, 1.62, 0.7], [k * 0.92, 1.52, 0.7], [k * 0.56, 1.62, 1.9]], 0.02, 't1'), facet([[0, 1.62, 0.7], [k * 0.56, 1.62, 1.9], [0, 1.72, 2.62]], 0.02, 't1'), facet([[k * 0.94, 1.46, -2.2], [k * 1.03, 1.44, -0.6], [k * 0.86, 1.47, -0.6], [k * 0.78, 1.48, -2.2]], 0.03, 't2'), facet([[k * 1.03, 1.44, -0.6], [k * 0.94, 1.52, 0.8], [k * 0.78, 1.54, 0.8], [k * 0.86, 1.47, -0.6]], 0.03, 't2')]),
    slab(both([[0.83, -2.15], [0.85, -0.6], [0.67, 0.67]]), 0.985, 1.015, '#c9c3b4'),
    cut([[-0.66, 1], [0.66, 1], [0.89, 1.512], [0, 1.612], [-0.89, 1.512]], 0.05, [0, 0, 0.668], 't1'),
    ...sides((k) => [box([0.5, 0.42, 0.48], [k * 0.42, 1.2, -0.62], '#dcd6c8', { r: 0.05 }), box([0.5, 0.44, 0.12], [k * 0.42, 1.5, -0.86], '#dcd6c8', { r: 0.05, turn: [-10, 0, 0] }), facet(SCREEN.map(([x, z], i): V3 => [k * x, [1.6, 1.56, 1.94, 1.98][i], z]), 0.014, GLASSY)]),
    box([1.5, 0.36, 0.42], [0, 1.18, -1.86], '#dcd6c8', { r: 0.05 }),
    // the motor on the back
    box([0.3, 0.42, 0.42], [0, 1.6, -2.42], CHARCOAL, { r: 0.08 }),
    box([0.14, 0.72, 0.2], [0, 1.1, -2.4], CHARCOAL, { r: 0.03 }),
    box([0.2, 0.22, 0.2], [0, 1.36, -2.3], '#55595e', { r: 0.02 }),
    side([[-2.3, 0.86], [-2.62, 0.84], [-2.5, 0.52], [-2.36, 0.5]], 0.04, [0, 0, 0], CHARCOAL),
    // the trailer under it
    box([0.07, 0.08, 4.9], [-0.42, 0.46, -0.2], STEEL, row(2, 0.84)),
    box([0.06, 0.2, 0.3], [-0.42, 0.36, -0.93], STEEL, row(2, 0.84)),
    box([0.86, 0.07, 0.07], [0, 0.42, 0.5], STEEL, row(2, 0, 0, 1.6)),
    ...wheels(0.28, 0.17, 0.99, [-0.93], STEEL, true),
    side(bow(-0.93, 0.28, 0.33, 0.022, 28, 152, 6), 0.2, [-0.91, 0, 0], CHARCOAL, row(2, 1.82)),
    box([1.63, 0.04, 0.05], [0, 0.47, -0.93], STEEL),
    box([0.03, 0.16, 0.05], [-0.8, 0.53, -0.93], STEEL, row(2, 1.6)),
    box([0.06, 0.29, 1.5], [-0.52, 0.6, -0.9], '#6b4f3a', row(2, 1.04)),
    ...sides((k) => [bar(0.03, [k * 0.42, 0.46, 2.2], [k * 0.02, 0.46, 3.1], STEEL)]),
    box([0.1, 0.1, 0.26], [0, 0.47, 3.16], CHARCOAL, { r: 0.03 }),
    box([0.07, 0.86, 0.07], [0, 0.86, 2.74], STEEL),
    box([0.4, 0.06, 0.07], [0, 0.46, 2.74], STEEL),
    box([0.1, 0.1, 0.1], [0, 1.26, 2.66], RUBBER, { r: 0.03 }),
    box([1.7, 0.12, 0.03], [0, 0.5, -2.66], '#d9a52c'),
    ...sides((k) => [box([0.2, 0.09, 0.03], [k * 0.7, 0.5, -2.68], TAIL, { glow: 0.15 })]),
    bar(0.02, [0.14, 0.09, 2.8], [0.14, 0.8, 2.8], STEEL),
    rod(0.09, 0.06, [0.14, 0.09, 2.8], RUBBER, { turn: [0, 0, 90] }),
  ])),
  vehicle('tractor', 'Tractor', 'farm agricultural field plough yard plant machinery motor', [2.228, 4.28, 2.735], { solid: true, tints: [PAINT('#3f6f45'), { name: 'Wheels', tone: '#d3cdbb' }] }, moved([0, 0, -0.111], [
    ...lugged(0.84, 0.46, 1.08, [-1.05], 't2'),
    ...lugged(0.58, 0.34, 0.98, [1.3], 't2'),
    side([[0.18, 0.98], [2.02, 0.98], [2.08, 1.3], [2.0, 1.46], [1.6, 1.54], [0.18, 1.62]], 0.74, [0, 0, 0], 't1'),
    box([0.6, 0.4, 0.03], [0, 1.2, 2.06], BLACK, { turn: [-9, 0, 0] }),
    box([0.14, 0.09, 0.03], [-0.24, 1.36, 2.075], LAMP, { r: 0.01, glow: 0.12, ...row(2, 0.48) }),
    box([0.752, 0.26, 1.2], [0, 1.2, 1.06], BLACK),
    box([0.756, 0.02, 1.2], [0, 1.12, 1.06], STEEL, row(3, 0, 0.08)),
    box([0.46, 0.46, 2.6], [0, 0.76, 0.7], '#33363a', { r: 0.03 }),
    box([1.5, 0.16, 0.2], [0, 0.56, 1.3], '#33363a', { r: 0.03 }),
    box([1.4, 0.36, 0.42], [0, 0.84, -1.05], '#33363a', { r: 0.05 }),
    box([0.62, 0.36, 0.3], [0, 0.72, 2.1], '#33363a', { r: 0.04 }),
    // the cab, all glass, between the two mudguards
    box([1.2, 0.5, 1.2], [0, 1.12, -0.48], CHARCOAL),
    ...cabin(0.68, 0.64, 1.36, 2.6, [0.16, 0.02, -1.12, -1.2], { glass: [[-0.5, 9], [-9, -0.56]], tone: CHARCOAL, rear: 'window', bare: true }),
    box([1.5, 0.15, 1.56], [0, 2.66, -0.55], 't1', { r: 0.06 }),
    ...sides((k) => [side(bow(-1.05, 0.84, 0.93, 0.04, 28, 158, 7), 0.44, [k * 0.86, 0, 0], 't1'), box([0.1, 0.07, 0.05], [k * 0.5, 2.64, 0.23], LAMP, { r: 0.01, glow: 0.12 }), box([0.2, 0.09, 0.04], [k * 0.86, 1.62, -1.64], TAIL, { r: 0.01, glow: 0.15 }), box([0.26, 0.03, 0.3], [k * 0.72, 0.62, 0.05], STEEL, row(2, k * -0.04, 0.26)), box([0.03, 0.32, 0.26], [k * 0.601, 0.75, 0.05], CHARCOAL), bar(0.03, [k * 0.24, 0.74, -1.2], [k * 0.42, 0.5, -2.02], STEEL), bar(0.012, [k * 0.64, 2.24, 0.045], [k * 0.8, 2.2, 0.1], BLACK)]),
    rod(0.035, 0.98, [-0.42, 1.98, 0.3], CHROME),
    rod(0.06, 0.4, [-0.42, 1.74, 0.3], BLACK),
    box([0.34, 0.42, 0.62], [0.52, 0.86, 0.52], BLACK, { r: 0.06 }),
    box([0.06, 0.3, 0.12], [-0.8, 2.1, 0.1], BLACK, { r: 0.02, ...row(2, 1.6) }),
  ])),
  vehicle('mini-digger', 'Digger, mini', 'excavator 1.5 tonne tracks bucket digging trench site plant hire machinery', [1.01, 3.33, 2.345], { solid: true, tints: [PAINT('#dfa62c')] }, moved([0, 0, -0.795], [
    ...sides((k) => [
      side([...arc(0.42, 0.21, 0.21, -90, 90, 6), ...arc(-0.62, 0.21, 0.21, 90, 270, 6)], 0.23, [k * 0.38, 0, 0], RUBBER),
      side([...arc(0.42, 0.21, 0.13, -90, 90, 5), ...arc(-0.62, 0.21, 0.13, 90, 270, 5)], 0.24, [k * 0.38, 0, 0], '#4a4d51'),
      side(oval(0.1, 0.1, 8), 0.25, [k * 0.38, 0.21, 0.42], STEEL, row(3, 0, 0, -0.52)),
      box([0.06, 0.1, 0.5], [k * 0.3, 0.26, 0.76], 't1'),
    ]),
    box([0.99, 0.28, 0.05], [0, 0.2, 1.02], 't1', { r: 0.012 }),
    box([0.55, 0.16, 0.7], [0, 0.32, -0.1], '#33363a'),
    rod(0.27, 0.1, [0, 0.47, -0.1], '#33363a'),
    // the house turns on it: round behind, and the seat and the frame stand on it
    slab([[0.46, 0.34], [-0.46, 0.34], [-0.48, -0.3], ...arc(0, -0.34, 0.5, 200, 340, 7, 0.52), [0.48, -0.3]], 0.52, 0.66, CHARCOAL),
    slab([[0.476, -0.12], [-0.476, -0.12], [-0.486, -0.3], ...arc(0, -0.34, 0.506, 200, 340, 7, 0.526), [0.486, -0.3]], 0.65, 1.16, 't1'),
    box([0.3, 0.12, 0.02], [0, 0.9, -0.86], BLACK),
    box([0.44, 0.12, 0.42], [0, 1.2, -0.3], BLACK, { r: 0.04 }),
    box([0.42, 0.5, 0.1], [0, 1.46, -0.5], BLACK, { r: 0.04, turn: [-8, 0, 0] }),
    box([0.12, 0.74, 0.12], [-0.3, 1.02, 0.12], CHARCOAL, { r: 0.02, ...row(2, 0.6) }),
    bar(0.014, [-0.3, 1.36, 0.12], [-0.3, 1.56, 0.17], BLACK, row(2, 0.6)),
    box([0.045, 1.66, 0.045], [-0.43, 1.45, 0.3], CHARCOAL, row(2, 0.86)),
    box([0.045, 1.16, 0.045], [-0.43, 1.72, -0.62], CHARCOAL, row(2, 0.86)),
    box([0.96, 0.07, 1.06], [0, 2.31, -0.16], 't1', { r: 0.03 }),
    // boom, arm and bucket
    box([0.24, 0.34, 0.22], [0, 0.66, 0.44], 't1', { r: 0.02 }),
    side([[0.46, 0.62], [0.62, 0.62], [0.86, 1.36], [1.36, 1.86], [1.92, 2.02], [1.94, 2.16], [1.28, 2.06], [0.7, 1.5]], 0.15, [0, 0, 0], 't1'),
    side([[1.66, 2.26], [1.84, 2.3], [2.3, 0.92], [2.2, 0.88], [1.8, 1.9]], 0.13, [0, 0, 0], 't1'),
    side([[2.16, 0.9], [2.36, 0.94], [2.46, 0.66], [2.4, 0.4], [2.18, 0.3], [1.88, 0.4], [1.86, 0.44], [2.14, 0.5]], 0.46, [0, 0, 0], '#4a4d51'),
    box([0.05, 0.03, 0.12], [-0.18, 0.43, 1.84], STEEL, { turn: [20, 0, 0], ...row(4, 0.12) }),
    ...ram(0.042, [0.02, 0.66, 0.62], [0.02, 1.83, 1.3]),
    side([[0.88, 1.66], [1.08, 1.855], [1.03, 2.035], [0.97, 2.035]], 0.05, [0, 0, 0], 't1'),
    ...ram(0.036, [0, 2, 1], [0, 2.275, 1.73]),
    ...ram(0.034, [0, 1.94, 1.97], [0, 0.92, 2.36]),
  ])),
  vehicle('site-dumper', 'Dumper', 'truck skip soil muck site builder four wheel plant hire machinery', [1.924, 3.946, 2.79], { solid: true, tints: [PAINT('#dfa62c'), { name: 'Load', tone: '#6a5138' }], above: shifted([0, -0.038], [square(1.92, 0.96, 0, 1.02), square(1.92, 0.96, 0, -1.12), square(1.82, 1.2, 0, -1.12), soft(0.86, 1.2, 0.05, 2, 0, -1.32), square(1.1, 0.06, 0, -1.7), soft(0.5, 0.56, 0.06, 2, 0, -1.2), square(0.7, 0.44, 0, -0.26), oval(0.15, 0.12, 10, 0, -0.55), square(1.8, 1.98, 0, 1.01), [[-0.6, 1.62], [0.6, 1.62], [0.78, 0.2], [-0.78, 0.2]]]) }, moved([0, 0, -0.038], [
    ...lugged(0.5, 0.38, 0.92, [1.02, -1.12], '#dcd8cc'),
    box([0.7, 0.3, 3.3], [0, 0.62, -0.1], '#33363a', { r: 0.03 }),
    box([1.5, 0.16, 0.16], [0, 0.5, 1.02], '#33363a', row(2, 0, 0, -2.14)),
    // the skip, higher at its back and open to the front
    ...sides((k) => [facet([[k * 0.5, 0.86, 0.12], [k * 0.6, 1.02, 1.62], [k * 0.9, 1.42, 2], [k * 0.9, 1.74, 0.02]], 0.03, 't1'), bar(0.024, [k * 0.9, 1.75, 0.02], [k * 0.9, 1.43, 2], 't1')]),
    facet([[-0.5, 0.86, 0.12], [0.5, 0.86, 0.12], [0.6, 1.02, 1.62], [-0.6, 1.02, 1.62]], 0.03, 't1'),
    facet([[-0.6, 1.02, 1.62], [0.6, 1.02, 1.62], [0.9, 1.42, 2], [-0.9, 1.42, 2]], 0.03, 't1'),
    facet([[-0.5, 0.86, 0.12], [0.5, 0.86, 0.12], [0.9, 1.74, 0.02], [-0.9, 1.74, 0.02]], 0.03, 't1'),
    box([1.38, 0.5, 1.5], [0, 1.37, 0.88], 't2', { r: 0.2, turn: [10, 3, 0] }),
    box([0.9, 0.44, 0.9], [-0.14, 1.52, 0.66], 't2', { r: 0.18, turn: [12, 38, 6] }),
    box([0.6, 0.34, 0.6], [0.36, 1.46, 0.96], 't2', { r: 0.14, turn: [8, 20, -6] }),
    // behind it the driver, with the engine under him and a hoop over him
    box([0.86, 0.5, 1.2], [0, 1, -1.32], 't1', { r: 0.05 }),
    box([0.7, 0.3, 0.02], [0, 1.02, -1.925], BLACK),
    ...sides((k) => [box([0.51, 0.05, 1.2], [k * 0.655, 1.1, -1.12], 't1', { r: 0.015 }), facet([[k * 0.5, 1.1, -0.53], [k * 0.9, 1.1, -0.53], [k * 0.9, 0.8, -0.38], [k * 0.5, 0.8, -0.38]], 0.04, 't1'), box([0.06, 1.62, 0.06], [k * 0.52, 1.84, -1.7], CHARCOAL, { r: 0.01 }), box([0.24, 0.03, 0.3], [k * 0.46, 0.56, -0.24], STEEL), box([0.16, 0.08, 0.03], [k * 0.7, 1.06, -1.725], TAIL, { glow: 0.15 }), box([0.12, 0.1, 0.05], [k * 0.52, 2.46, -1.655], LAMP, { r: 0.02, glow: 0.12 })]),
    box([1.1, 0.06, 0.06], [0, 2.62, -1.7], CHARCOAL, { r: 0.01 }),
    box([0.5, 0.12, 0.46], [0, 1.3, -1.16], BLACK, { r: 0.045 }),
    box([0.48, 0.44, 0.1], [0, 1.54, -1.4], BLACK, { r: 0.045, turn: [-8, 0, 0] }),
    box([0.5, 0.62, 0.22], [0, 1.06, -0.32], 't1', { r: 0.03 }),
    bar(0.02, [0, 1.36, -0.36], [0, 1.53, -0.55], BLACK),
    lathe(arc(0.134, 0, 0.016, -90, 270, 5), BLACK, { at: [0, 1.53, -0.55], turn: [-42, 0, 0] }),
    box([0.27, 0.012, 0.03], [0, 1.53, -0.55], BLACK, { turn: [-42, 0, 0] }),
    rod(0.05, 0.14, [0.38, 2.72, -1.7], AMBER, { glow: 0.3 }),
  ])),
  vehicle('telehandler', 'Telehandler', 'telescopic handler forklift boom farm site lifting pallet forks plant machinery', [2.368, 5.851, 2.54], { solid: true, tints: [PAINT('#dfa62c')], above: shifted([-0.006, -0.524], [square(2.28, 1.16, 0, 1.25), square(2.28, 1.16, 0, -1.45), square(2.26, 1.36, 0, 1.17), square(2.26, 1.42, 0, -1.39), square(1.1, 4.3, 0, -0.2), soft(0.62, 2, 0.06, 2, -0.78, -0.1), soft(0.86, 1.06, 0.03, 2, 0.7, -0.24), square(0.36, 3.86, -0.14, -0.43), square(0.28, 0.7, -0.14, 1.8), square(1.2, 0.09, -0.14, 2.3), square(0.12, 1.1, -0.5, 2.9), square(0.12, 1.1, 0.22, 2.9)]) }, moved([-0.006, 0, -0.524], [
    ...lugged(0.6, 0.42, 1.14, [1.25, -1.45], '#dcd8cc'),
    box([1.1, 0.4, 4.3], [0, 0.78, -0.2], '#33363a', { r: 0.04 }),
    box([1.8, 0.18, 0.2], [0, 0.6, 1.25], '#33363a', row(2, 0, 0, -2.7)),
    box([0.62, 0.62, 2], [-0.78, 1.16, -0.1], 't1', { r: 0.06 }),
    box([0.02, 0.4, 1.3], [-1.092, 1.18, -0.1], BLACK),
    ...sides((k) => [box([0.5, 0.05, 1.42], [k * 0.88, 1.26, -1.39], 't1', { r: 0.02 }), box([0.5, 0.05, 1.36], [k * 0.88, 1.26, 1.17], 't1', { r: 0.02 }), box([0.14, 0.1, 0.05], [k * 0.96, 1.21, 1.848], LAMP, { r: 0.02, glow: 0.12 }), box([0.16, 0.1, 0.05], [k * 0.96, 1.2, -2.098], TAIL, { glow: 0.15 })]),
    // the driver sits on the side of the kerb, beside the boom
    ...moved([0.7, 0, 0], [
      box([0.8, 0.6, 1.24], [0, 1.02, -0.1], 't1', { r: 0.03 }),
      ...cabin(0.42, 0.36, 1.3, 2.36, [0.52, 0.2, -0.72, -0.76], { glass: [[-9, 9]], tone: CHARCOAL, rear: 'window', bare: true }),
      box([0.86, 0.08, 1.06], [0, 2.4, -0.24], 't1', { r: 0.03 }),
      box([0.02, 0.5, 0.86], [0.405, 1.04, -0.1], CHARCOAL),
      box([0.26, 0.03, 0.4], [0.36, 0.52, -0.1], STEEL),
      box([0.03, 0.24, 0.03], [0.3, 0.635, -0.26], STEEL, row(2, 0, 0, 0.32)),
    ]),
    // the boom lies along the middle, down to the front
    board([0.36, 0.4], [-0.14, 2.06, -2.36], [-0.14, 1.16, 1.5], 't1', { r: 0.02 }),
    board([0.28, 0.3], [-0.14, 1.2, 1.3], [-0.14, 0.94, 2.1], STEEL),
    ...sides((k) => [box([0.08, 1.16, 0.5], [-0.14 + k * 0.23, 1.5, -2.08], 't1', { r: 0.02 })]),
    rod(0.07, 0.62, [-0.14, 1.98, -2.1], STEEL, { turn: [0, 0, 90] }),
    side([[2, 1.16], [2.29, 1.1], [2.28, 0.42], [2.06, 0.5]], 0.36, [-0.14, 0, 0], '#4a4d51'),
    ...ram(0.06, [-0.14, 0.94, -0.6], [-0.14, 1.36, 0.7]),
    box([1.2, 0.07, 0.07], [-0.14, 0.24, 2.3], '#33363a', row(2, 0, 0.46)),
    box([0.06, 0.52, 0.06], [-0.66, 0.46, 2.3], '#33363a', row(3, 0.52)),
    box([0.12, 0.62, 0.05], [-0.5, 0.36, 2.36], '#33363a', row(2, 0.72)),
    box([0.12, 0.045, 1.1], [-0.5, 0.06, 2.9], '#33363a', row(2, 0.72)),
    rod(0.05, 0.12, [0.9, 2.48, -0.6], AMBER, { glow: 0.3 }),
  ])),
  vehicle('forklift', 'Forklift truck, gas', 'fork lift counterbalance warehouse pallet lpg yard loading stacking', [1.154, 3.542, 2.236], { solid: true, tints: [PAINT('#d9782b')], above: shifted([0, -0.42], [square(0.12, 1.08, -0.3, 1.65), square(0.12, 1.08, 0.3, 1.65), square(1.02, 0.09, 0, 1.075), square(0.73, 0.16, 0, 0.98), square(1.12, 0.64, 0, 0.62), square(1, 0.86, 0, 0.34), [[0.53, -0.1], [-0.53, -0.1], [-0.546, -0.86], ...arc(0, -0.86, 0.546, 200, 340, 6, 0.506), [0.546, -0.86]], square(0.62, 0.3, 0, -1.02), soft(0.5, 0.6, 0.06, 2, 0, -0.42), oval(0.134, 0.1, 10, 0, 0.29), ...[-0.45, 0.45].map((x) => square(0.05, 1.1, x, -0.2)), ...[0.3, -0.108, -0.516, -0.72].map((z) => square(0.88, 0.05, 0, z))]) }, moved([0, 0, -0.42], [
    ...wheels(0.33, 0.22, 0.56, [0.62], '#d9d5c9'),
    ...wheels(0.26, 0.18, 0.5, [-0.94], '#d9d5c9'),
    // its weight hangs over the back wheels, which have only the foot of it between them
    slab([[0.52, 0.36], [-0.52, 0.36], [-0.53, -0.62], [0.53, -0.62]], 0.3, 0.7, '#3a3d41'),
    box([0.62, 0.32, 0.72], [0, 0.42, -0.94], '#3a3d41', { r: 0.06 }),
    slab([[0.53, -0.42], [-0.53, -0.42], [-0.546, -0.86], ...arc(0, -0.86, 0.546, 200, 340, 6, 0.506), [0.546, -0.86]], 0.56, 1.02, 't1'),
    box([1, 0.36, 0.86], [0, 0.62, 0.34], 't1', { r: 0.04 }),
    box([0.86, 0.5, 0.2], [0, 0.94, 0.62], 't1', { r: 0.03 }),
    box([0.7, 0.34, 0.76], [0, 0.82, -0.44], CHARCOAL, { r: 0.03 }),
    box([0.5, 0.12, 0.5], [0, 1.06, -0.4], BLACK, { r: 0.045 }),
    box([0.5, 0.5, 0.11], [0, 1.32, -0.64], BLACK, { r: 0.045, turn: [-8, 0, 0] }),
    bar(0.02, [0, 1.1, 0.53], [0, 1.31, 0.29], BLACK),
    lathe(arc(0.134, 0, 0.016, -90, 270, 5), BLACK, { at: [0, 1.31, 0.29], turn: [-42, 0, 0] }),
    box([0.27, 0.012, 0.03], [0, 1.31, 0.29], BLACK, { turn: [-42, 0, 0] }),
    // the gas bottle lies across behind the seat
    rod(0.15, 0.62, [0, 1.17, -1.02], '#b4452f', { turn: [0, 0, 90] }),
    rod(0.07, 0.1, [0.35, 1.17, -1.02], STEEL, { turn: [0, 0, 90] }),
    // the guard over the driver's head
    ...sides((k) => [board([0.05, 0.06], [k * 0.47, 1.1, 0.66], [k * 0.45, 2.1, 0.32], CHARCOAL), board([0.05, 0.06], [k * 0.47, 0.98, -0.9], [k * 0.45, 2.1, -0.72], CHARCOAL), box([0.05, 0.05, 1.08], [k * 0.45, 2.12, -0.2], CHARCOAL), box([0.12, 0.09, 0.05], [k * 0.42, 1.9, 0.44], LAMP, { r: 0.015, glow: 0.12 }), box([0.07, 0.14, 0.04], [k * 0.47, 1.5, -0.83], TAIL, { glow: 0.15 })]),
    box([0.88, 0.04, 0.05], [0, 2.12, 0.3], CHARCOAL, row(6, 0, 0, -0.204)),
    // the mast and the forks
    ...sides((k) => [box([0.07, 2.02, 0.14], [k * 0.33, 1.07, 0.98], '#3a3d41'), box([0.05, 1.96, 0.1], [k * 0.26, 1.06, 1], '#55595e'), bar(0.026, [k * 0.19, 0.18, 0.965], [k * 0.19, 2.04, 0.965], CHROME), ...ram(0.034, [k * 0.4, 0.66, 0.7], [k * 0.38, 1.02, 0.96])]),
    box([0.72, 0.07, 0.1], [0, 2.06, 0.99], '#3a3d41', row(3, 0, -0.95)),
    box([1.02, 0.08, 0.06], [0, 0.18, 1.075], '#3a3d41', row(2, 0, 0.38)),
    box([0.03, 0.62, 0.03], [-0.44, 0.88, 1.08], '#3a3d41', row(4, 0.2933)),
    box([0.91, 0.04, 0.03], [0, 1.18, 1.08], '#3a3d41'),
    box([0.12, 0.62, 0.045], [-0.3, 0.33, 1.13], '#2a2c2f', row(2, 0.6)),
    box([0.12, 0.04, 1.08], [-0.3, 0.04, 1.651], '#2a2c2f', row(2, 0.6)),
    rod(0.045, 0.1, [0.3, 2.186, -0.516], AMBER, { glow: 0.3 }),
  ])),
  cycle('motorbike', 'Motorbike', 'motorcycle bike road two wheels helmet garage parked rider', [0.781, 2.084, 1.21], { tints: [PAINT('#8c2f2b')], above: shifted([0, 0.002], [square(0.12, 0.64, 0, -0.72), square(0.15, 0.66, 0, 0.72), square(0.11, 0.62, -0.18, -0.58), square(0.3, 0.4, 0, -0.02), soft(0.22, 0.34, 0.05, 2, 0, -0.7), soft(0.27, 0.62, 0.06, 2, 0, -0.33), soft(0.29, 0.52, 0.09, 2, 0, 0.12), [[-0.39, 0.28], [-0.24, 0.42], [0.24, 0.42], [0.39, 0.28], [0.36, 0.26], [0.22, 0.38], [-0.22, 0.38], [-0.36, 0.26]], soft(0.18, 0.2, 0.04, 2, 0, 0.58)]) }, moved([0, 0, 0.002], [
    ...spoked(0.32, 0.06, -0.72, RUBBER, '#3a3d41', 0),
    ...spoked(0.32, 0.06, 0.72, RUBBER, '#3a3d41', 0),
    ...[-0.72, 0.72].map((z) => side(spokes(0.21), 0.03, [0, 0.32, z], ALLOY)),
    ...[-0.72, 0.72].map((z) => side(oval(0.14, 0.14, 9), 0.006, [z > 0 ? 0.075 : -0.06, 0.32, z], STAINLESS)),
    rod(0.014, 0.24, [0, 0.32, 0.72], STEEL, { turn: [0, 0, 90], ...row(2, 0, 0, -1.44) }),
    box([0.26, 0.3, 0.36], [0, 0.44, -0.02], '#4a4d51', { r: 0.05 }),
    box([0.3, 0.12, 0.4], [0, 0.3, -0.02], '#3a3d41', { r: 0.04 }),
    box([0.2, 0.26, 0.17], [0, 0.63, 0.1], '#6d7276', { r: 0.02, turn: [22, 0, 0] }),
    box([0.24, 0.012, 0.21], [0, 0.55, 0.13], '#8d9297', { turn: [22, 0, 0], ...row(4, 0, 0.05, 0.02) }),
    // tank, saddle and tail in one line
    box([0.29, 0.22, 0.52], [0, 0.85, 0.12], 't1', { r: 0.095, turn: [-6, 0, 0] }),
    rod(0.03, 0.02, [0, 0.965, 0.14], STAINLESS),
    box([0.27, 0.1, 0.42], [0, 0.81, -0.28], BLACK, { r: 0.045, turn: [-4, 0, 0] }),
    box([0.22, 0.1, 0.32], [0, 0.85, -0.6], BLACK, { r: 0.045, turn: [8, 0, 0] }),
    box([0.2, 0.09, 0.3], [0, 0.79, -0.72], 't1', { r: 0.035, turn: [12, 0, 0] }),
    box([0.11, 0.06, 0.04], [0, 0.83, -0.88], TAIL, { r: 0.012, glow: 0.15 }),
    side(bow(0, 0.32, 0.345, 0.018, 30, 135, 6), 0.156, [0, 0, 0.72], 't1'),
    side(bow(0, 0.32, 0.345, 0.018, 60, 140, 5), 0.15, [0, 0, -0.72], BLACK),
    box([0.06, 0.13, 0.06], [0, 0.71, -0.66], BLACK),
    box([0.16, 0.12, 0.02], [0, 0.56, -1.02], YELLOW_PLATE, { turn: [14, 0, 0] }),
    board([0.022, 0.022], [0, 0.78, -0.82], [0, 0.606, -1.005], BLACK, { r: 0.007, ...row(2, 0.04) }),
    ...sides((k) => [
      bar(0.026, [k * 0.1, 0.4, 0.688], [k * 0.1, 0.94, 0.47], CHROME),
      bar(0.034, [k * 0.1, 0.32, 0.72], [k * 0.1, 0.56, 0.623], '#3a3d41'),
      board([0.037, 0.037], [k * 0.1, 0.42, -0.16], [k * 0.09, 0.32, -0.72], '#3a3d41', { r: 0.01 }),
      bar(0.018, [k * 0.1, 0.35, -0.62], [k * 0.1, 0.8, -0.43], CHROME),
      board([0.022, 0.022], [k * 0.08, 0.97, 0.46], [k * 0.24, 1.05, 0.4], CHROME, { r: 0.008 }),
      bar(0.018, [k * 0.24, 1.05, 0.4], [k * 0.38, 1.03, 0.3], BLACK),
      wire(0.014, [k * 0.2, 1.032, 0.415], [k * 0.27, 1.15, 0.4], BLACK),
      box([0.13, 0.08, 0.02], [k * 0.31, 1.17, 0.4], BLACK, { r: 0.009 }),
      bar(0.022, [k * 0.06, 0.58, 0.2], [k * 0.1, 0.3, 0.26], CHROME),
      bar(0.022, [k * 0.1, 0.3, 0.26], [k * 0.16, 0.24, -0.3], CHROME),
      board([0.022, 0.022], [k * 0.1, 0.36, -0.2], [k * 0.26, 0.34, -0.2], BLACK, { r: 0.007 }),
    ]),
    bar(0.045, [-0.17, 0.26, -0.28], [-0.19, 0.42, -0.86], CHROME, { top: 0.052 }),
    box([0.27, 0.03, 0.08], [0, 0.955, 0.47], '#3a3d41', { r: 0.01 }),
    board([0.07, 0.07], [0, 0.95, 0.46], [0, 0.78, 0.29], '#3a3d41'),
    rod(0.09, 0.2, [0, 0.88, 0.58], BLACK, { turn: [90, 0, 0] }),
    rod(0.078, 0.014, [0, 0.88, 0.684], LAMP, { turn: [90, 0, 0], glow: 0.15 }),
    board([0.022, 0.022], [0.12, 0.3, -0.1], [0.27, 0.006, -0.18], BLACK, { r: 0.007 }),
  ])),
  cycle('scooter-petrol', 'Scooter', 'moped 125 commuter delivery step through two wheels motor town', [0.7, 1.878, 1.207], { tints: [PAINT('#7fa3a0')] }, moved([0, 0, 0.028], [
    ...spoked(0.24, 0.055, -0.62, RUBBER, ALLOY, 0),
    ...spoked(0.24, 0.055, 0.66, RUBBER, ALLOY, 0),
    ...[-0.62, 0.66].map((z) => side(oval(0.13, 0.13, 10), 0.05, [0, 0.24, z], ALLOY)),
    // from the shield in front, down over the floor and up behind to the saddle
    side([[0.42, 0.26], [0.6, 0.5], [0.5, 0.92], [0.42, 0.94], [0.44, 0.52], [0.32, 0.36], [-0.12, 0.36], [-0.16, 0.24], [0.3, 0.22]], 0.3, [0, 0, 0], 't1'),
    slab(both([[0.18, 0.46], [0.2, 0.5], [0.11, 0.6]]), 0.42, 0.92, 't1'),
    box([0.32, 0.03, 0.4], [0, 0.372, 0.1], BLACK, { r: 0.008 }),
    side([[-0.1, 0.3], [-0.12, 0.66], [-0.3, 0.72], [-0.88, 0.76], [-0.96, 0.66], [-0.9, 0.52], [-0.74, 0.5], [-0.36, 0.34]], 0.32, [0, 0, 0], 't1'),
    box([0.3, 0.1, 0.74], [0, 0.76, -0.48], BLACK, { r: 0.045, turn: [-3, 0, 0] }),
    side(bow(0.66, 0.24, 0.28, 0.02, 30, 150, 6), 0.14, [0, 0, 0], 't1'),
    box([0.2, 0.18, 0.4], [0.066, 0.32, -0.5], '#4a4d51', { r: 0.05 }),
    rod(0.055, 0.42, [-0.17, 0.34, -0.62], '#3a3d41', { turn: [82, 0, 0] }),
    box([0.22, 0.14, 0.16], [0, 1, 0.45], 't1', { r: 0.05, turn: [-14, 0, 0] }),
    rod(0.062, 0.03, [0, 1, 0.53], LAMP, { turn: [76, 0, 0], glow: 0.15 }),
    box([0.16, 0.06, 0.03], [0, 0.66, -0.945], TAIL, { r: 0.012, glow: 0.15 }),
    box([0.16, 0.12, 0.012], [0, 0.49, -0.86], YELLOW_PLATE, { turn: [16, 0, 0] }),
    ...sides((k) => [
      bar(0.016, [k * 0.08, 1.02, 0.42], [k * 0.33, 1.05, 0.36], BLACK),
      wire(0.014, [k * 0.22, 1.05, 0.4], [k * 0.27, 1.14, 0.4], BLACK),
      box([0.12, 0.075, 0.02], [k * 0.29, 1.17, 0.4], BLACK, { r: 0.009 }),
      bar(0.022, [k * 0.07, 0.24, 0.66], [k * 0.07, 0.5, 0.56], '#3a3d41'),
      box([0.06, 0.04, 0.02], [k * 0.155, 0.84, 0.551], AMBER, { r: 0.008, turn: [0, k * 48, 0] }),
      board([0.015, 0.015], [k * 0.13, 0.74, -0.7], [k * 0.12, 0.84, -0.96], STEEL, { r: 0.005 }),
    ]),
    board([0.015, 0.015], [-0.12, 0.84, -0.96], [0.12, 0.84, -0.96], STEEL, { r: 0.005 }),
    board([0.022, 0.022], [0.06, 0.34, -0.2], [0.2, 0.002, -0.26], BLACK, { r: 0.007 }),
  ])),
  cycle('bicycle', 'Bike', 'bicycle push cycle road mountain adult two wheels commuter', [0.626, 1.73, 1.026], { tints: [PAINT('#3f6f86')] }, moved([0, 0, -0.02], [
    ...bicycle({ r: 0.345, thick: 0.02, hubs: [-0.5, 0.54], crank: [-0.07, 0.29], seat: [-0.24, 0.78], head: [[0.33, 0.68], [0.3, 0.8]], saddle: 0.95, bars: 1.01, wide: 0.62, tube: 0.017 }),
    board([0.015, 0.015], [0.022, 0.296, -0.12], [0.2, 0.004, -0.16], BLACK, { r: 0.005 }),
  ])),
  cycle('bicycle-child', "Child's bike with stabilisers", 'bicycle small kids push cycle boy girl toy learning', [0.466, 1.126, 0.736], { tints: [PAINT('#c24f72')] }, moved([0, 0, 0.003], [
    ...bicycle({ r: 0.2, thick: 0.022, hubs: [-0.34, 0.36], crank: [-0.02, 0.2], seat: [-0.13, 0.44], head: [[0.24, 0.43], [0.21, 0.54]], saddle: 0.56, bars: 0.72, wide: 0.46, tube: 0.016 }),
    ...sides((k) => [board([0.013, 0.013], [k * 0.05, 0.2, -0.34], [k * 0.2, 0.08, -0.36], STEEL, { r: 0.004 }), rod(0.055, 0.03, [k * 0.215, 0.055, -0.36], WHITE_PLATE, { turn: [0, 0, 90] })]),
    box([0.2, 0.14, 0.12], [0, 0.66, 0.265], '#dfd9cc', { r: 0.02 }),
    side(bow(-0.34, 0.2, 0.235, 0.012, 38, 160, 6), 0.05, [0, 0, 0], 't1'),
    side(bow(0.36, 0.2, 0.235, 0.012, 40, 140, 6), 0.05, [0, 0, 0], 't1'),
  ])),
  cycle('bike-rack', 'Bike rack, four hoops', 'cycle stand bicycle parking sheffield steel locking school station outside', [3.13, 0.83, 0.8], { tints: [{ name: 'Metal', tone: STAINLESS }] }, [
    ...sides((k) => [bar(0.025, [-1.5, 0, k * 0.35], [-1.5, 0.66, k * 0.35], 't1', row(4, 1)), bar(0.025, [-1.5, 0.65, k * 0.35], [-1.5, 0.775, k * 0.23], 't1', row(4, 1)), box([0.13, 0.012, 0.13], [-1.5, 0.006, k * 0.35], 't1', { r: 0.004, ...row(4, 1) })]),
    bar(0.025, [-1.5, 0.775, -0.235], [-1.5, 0.775, 0.235], 't1', row(4, 1)),
    box([0.03, 0.03, 0.7], [-1.5, 0.3, 0], 't1', row(4, 1)),
  ]),
  cycle('bike-shelter', 'Bike shelter', 'cycle store shed bicycle parking canopy curved roof school office station outside', [4.1, 2.077, 2.188], { tints: [{ name: 'Frame', tone: '#4c5b57' }, { name: 'Sheets', tone: GLASS }] }, moved([0, 0, 0.017], [
    ...((roof: P2[]) => [
      side([...roof.map(([z, y]): P2 => [z, y]), ...[...roof].reverse().map(([z, y]): P2 => [z * 0.965 - 0.006, y - 0.07])], 0.05, [-1.98, 0, 0], 't1', row(3, 1.98)),
      ...roof.slice(1).map((p, i): Shape => facet([[-2.05, roof[i][1] + 0.012, roof[i][0]], [2.05, roof[i][1] + 0.012, roof[i][0]], [2.05, p[1] + 0.012, p[0]], [-2.05, p[1] + 0.012, p[0]]], 0.012, 't2')),
    ])([[1.02, 1.92], [0.6, 2.1], [0.12, 2.17], [-0.36, 2.1], [-0.74, 1.86], [-0.98, 1.44], [-1.04, 0.5]]),
    box([0.08, 2.08, 0.08], [-1.98, 1.04, -0.28], 't1', { r: 0.006, ...row(3, 1.98) }),
    box([0.05, 0.05, 0.72], [-1.98, 0.5, -0.66], 't1', row(3, 1.98)),
    ...[[-1.03, 0.52], [-0.98, 1.42], [0.98, 1.9]].map(([z, y]) => box([4.06, 0.05, 0.05], [0, y, z], 't1')),
    ...sides((k) => [bar(0.024, [-1.5, 0, k * 0.35 + 0.42], [-1.5, 0.76, k * 0.35 + 0.42], STAINLESS, row(4, 1))]),
    bar(0.024, [-1.5, 0.76, 0.05], [-1.5, 0.76, 0.79], STAINLESS, row(4, 1)),
  ])),
])
