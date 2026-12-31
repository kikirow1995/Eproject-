// Shelves, cupboards, hooks and boxes.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { BRASS, CHARCOAL, DARK_WOOD, DEEP_GREEN, IRON, LEAF, LINEN, MUSTARD, NAVY, OAK, OATMEAL, RUST, SAGE, STONE, TEAL, TERRACOTTA, WALNUT, WHITE } from './tones'
import { ball, box, cut, family, four, lathe, ring, row } from './write'

const shelf = family('item', 'Storage', 'SHF')
const cupboard = family('item', 'Storage', 'CBD')
const store = family('item', 'Storage', 'STG')

type More = Parameters<typeof box>[3]
/** How what is round is turned, and how many there are of it. `top`: how thick it is at its other end. */
type Round = Omit<NonNullable<More>, 'r'> & { top?: number }

// What a cupboard or a chest is made of. Each is told how deep the whole of it is, over its handles, and has its back to the wall: a door
// stands 14 mm out from the box, with the dark that there is between two doors part of the way, and a handle 20 mm out from the door.
const HAND = 0.02
const DOOR = 0.014
/** The dark between one door and the next, of a dark thing and of a light one. */
export const GAP = '#3f342a'
export const PALE_GAP = '#66625b'
/** Outlines are drawn across and up: this stands one from back to front, [out from the middle, up]. */
export const SIDEWAYS: V3 = [0, -90, 0]

// On the plan most things are drawn as they are from right above. What would be a muddle there, or a blank board, has a few outlines of its
// own: [across, down the page], with its front at the foot of the page.
const laid = (pts: P2[], x: number, y: number, turn: number): P2[] => {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  return pts.map(([a, b]) => [mm(x + a * c - b * s), mm(y + a * s + b * c)])
}
/** A rectangle: how wide and how deep, where its middle is, and turned by so many degrees. */
export const oblong = (w: number, h: number, x = 0, y = 0, turn = 0): P2[] => laid([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], x, y, turn)
/** The same with its corners taken off, for what is soft. */
export const pad = (w: number, h: number, x = 0, y = 0, turn = 0): P2[] => {
  const [a, b, k] = [w / 2, h / 2, Math.min(w, h) * 0.28]
  return laid([[k - a, -b], [a - k, -b], [a, k - b], [a, b - k], [a - k, b], [k - a, b], [-a, b - k], [-a, k - b]], x, y, turn)
}
/** A cabinet on the plan: its top, and its doors or its drawers along the front of it, which say what it is and which way it looks. */
export const fronted = (w: number, d: number, n = 1): P2[][] => [oblong(w, d), ...Array.from({ length: n }, (_, i) => oblong(mm(w / n), 0.024, mm(((i + 0.5) / n - 0.5) * w), mm(d / 2 - 0.012)))]
/** Shelves on the plan: the back and the ends of them, and so many bays that are open to the front. */
export const shelved = (w: number, d: number, n = 1): P2[][] => {
  const bay = (w - 0.03) / n
  return [oblong(w, d), ...Array.from({ length: n }, (_, i) => oblong(mm(bay - 0.03), mm(d - 0.03), mm((i - (n - 1) / 2) * bay), 0.015))]
}
/** An oval of so many points, half so far across and half so far the other way. */
export const oval = (n: number, a: number, b = a, x = 0, y = 0): P2[] => Array.from({ length: n }, (_, i) => [mm(x + a * Math.cos((i * 2 * Math.PI) / n)), mm(y + b * Math.sin((i * 2 * Math.PI) / n))])
/** A back that goes round behind a seat, so thick, as far as so many degrees to each side of the middle of it. */
export const hoop = (r: number, thick: number, to: number, n = 14): P2[] => {
  const round = Array.from({ length: n }, (_, i) => ((i / (n - 1) - 0.5) * 2 * to * Math.PI) / 180)
  const at = (q: number, far: number): P2 => [mm(far * Math.sin(q)), mm(-far * Math.cos(q))]
  return [...round.map((q) => at(q, r + thick / 2)), ...round.reverse().map((q) => at(q, r - thick / 2))]
}

/** The box of it, so far across, from so high to so high. */
export const carcass = (w: number, d: number, lo: number, hi: number, tone = 't1', x = 0): Shape => box([w, hi - lo, d - HAND - DOOR], [x, (lo + hi) / 2, -(HAND + DOOR) / 2], tone, { r: 0.004 })
export const dark = (w: number, d: number, lo: number, hi: number, tone = GAP, x = 0): Shape => box([w, hi - lo, 0.014], [x, (lo + hi) / 2, d / 2 - HAND - DOOR - 0.002], tone)
/** A door, or the front of a drawer: its size, where its middle is, and its colour. */
export const leaf = ([w, h]: P2, d: number, [x, y]: P2, tone = 't2', more?: More): Shape => box([w, h, 0.02], [x, y, d / 2 - HAND - 0.01], tone, { r: 0.004, ...more })
/** The panel in it, with a bevel all round. */
export const panel = ([w, h]: P2, d: number, [x, y]: P2, tone = 't2', more?: More): Shape => box([w, h, 0.034], [x, y, d / 2 - HAND - 0.005], tone, { r: 0.016, ...more })
export const knob = (d: number, [x, y]: P2, tone: string, more?: More): Shape => bar(0.011, 0.024, [x, y, d / 2 - 0.012], tone, { top: 0.017, turn: [90, 0, 0], ...more })
export const pull = ([w, h]: P2, d: number, [x, y]: P2, tone: string, more?: More): Shape => box([w, h, 0.024], [x, y, d / 2 - 0.012], tone, { r: 0.005, ...more })

/** What `rod` makes, turned on the lathe: where it is thin that takes little more than half as much, and there are hundreds of them. What is thick, with ends that are looked at, is a rod still. */
export const bar = (r: number, h: number, at: V3, tone: string, { top = r, ...more }: Round = {}): Shape => lathe([[0, -h / 2], [r, -h / 2], [top, h / 2], [0, h / 2]], tone, { at: at.map(mm) as V3, ...more })
/** A leg that leans: how thick it is at its foot, how long, where on the floor it stands, and how far it leans at the top, [to the front, to the left], in degrees. */
export function leg(r: number, h: number, [x, y, z]: V3, [out, left]: P2, tone: string, { top = r, ...more }: Round = {}): Shape {
  const up = Math.cos((out * Math.PI) / 180) * Math.cos((left * Math.PI) / 180)
  return lathe([[0, 0], [r, 0], [top, h], [0, h]], tone, { at: [mm(x), mm(y + r * Math.sqrt(1 - up * up)), mm(z)], turn: [out, 0, left], ...more })
}

/** A round bar with both its ends out of sight, in what it runs between: nothing closes them, which halves what it takes. It goes up from `at`, or to where it is turned. */
export const tube = (r: number, h: number, at: V3, tone: string, { top = r, ...more }: Round = {}): Shape => lathe([[r, 0], [top, h]], tone, { at, ...more })

/** Drawers one row above another between two heights, in the front of what is `d` deep over all: how many side by side in each row, from the foot up. */
export function drawers([x, w]: P2, d: number, [lo, hi]: P2, rows: number[], tone: string, handle: string, by: 'knob' | 'pull' = 'knob'): Shape[] {
  const high = (hi - lo - 0.006) / rows.length
  return rows.flatMap((n, i) => {
    const wide = (w - 0.006) / n
    const [first, y] = [x - (wide * (n - 1)) / 2, lo + 0.003 + high * (i + 0.5)]
    const all = n > 1 ? row(n, wide) : {}
    // a wide one has a knob for each hand
    const two = by === 'knob' && wide > 0.55
    return [
      leaf([wide - 0.008, high - 0.008], d, [first, y], tone, all),
      by === 'knob' ? knob(d, [first - (two ? wide / 4 : 0), y], handle, two ? row(2, wide / 2) : all) : pull([Math.min(0.16, wide * 0.4), 0.012], d, [first, y + high * 0.22], handle, all),
    ]
  })
}

/** The same parts, all so much further across, up and out. */
export const lift = (parts: Shape[], x: number, y: number, z: number): Shape[] => parts.map((q) => ({ ...q, at: [mm(q.at[0] + x), mm(q.at[1] + y), mm(q.at[2] + z)] }))

/** Doors side by side between two heights, each with panels one above another, whose shares of it are told from the foot up, and a handle at `grip` where two of them meet. */
export function doors([x, w]: P2, d: number, [lo, hi]: P2, n: number, tone: string, handle: string, grip: number, panels: number[] = [1], by: 'knob' | 'pull' = 'knob'): Shape[] {
  const wide = (w - 0.006) / n
  const first = x - (wide * (n - 1)) / 2
  const all = n > 1 ? row(n, wide) : {}
  const edge = Math.min(0.075, wide * 0.2)
  const share = (hi - lo - 0.014 - edge * (panels.length + 1)) / panels.reduce((a, b) => a + b, 0)
  let y = lo + 0.007
  return [
    leaf([wide - 0.008, hi - lo - 0.014], d, [first, (lo + hi) / 2], tone, all),
    ...panels.map((q) => {
      y += edge + q * share
      return panel([wide - 0.008 - edge * 2, q * share], d, [first, y - (q * share) / 2], tone, all)
    }),
    ...Array.from({ length: n }, (_, i) => {
      const at: P2 = [first + i * wide + (i % 2 || n === 1 || i === n - 1 ? -1 : 1) * (wide / 2 - edge * 0.5), grip]
      return by === 'knob' ? knob(d, at, handle) : pull([0.012, 0.15], d, at, handle)
    }),
  ]
}

/** How thick each book is, how high, and its colour. */
const SPINES: [number, number, string][] = [[0.036, 0.25, NAVY], [0.03, 0.22, RUST], [0.046, 0.27, OATMEAL], [0.028, 0.205, SAGE], [0.036, 0.24, '#6d3b34'], [0.042, 0.225, MUSTARD], [0.032, 0.26, STONE], [0.04, 0.21, TEAL]]
/** Books side by side, so many of them from `x` on, with their fronts at `z`. The last leans on the one before it. `from`: which to start with, for one shelf to be unlike another. */
export function books(n: number, [x, y, z]: V3, from = 0, tall = 1): Shape[] {
  let at = x
  return Array.from({ length: n }, (_, i) => {
    const [t, high, tone] = SPINES[(from + i) % SPINES.length]
    const h = high * tall
    const lean = i === n - 1 && n > 2 ? 0.2 : 0
    const wide = t * Math.cos(lean) + h * Math.sin(lean)
    at += wide + 0.001
    return box([t, h, 0.17], [at - wide / 2, y + (t * Math.sin(lean) + h * Math.cos(lean)) / 2, z - 0.085], tone, lean ? { turn: [0, 0, 11.46] } : undefined)
  })
}
/** A pot, and what grows in it. */
export const plant = (at: V3, tall = 1): Shape[] => [
  lathe([[0, 0], [0.045, 0], [0.06, 0.1], [0.05, 0.1], [0, 0.085]], WHITE, { at }),
  ball([0.17, 0.16 * tall, 0.17], [at[0], at[1] + 0.09 + 0.07 * tall, at[2]], LEAF),
]
export const vase = (at: V3, tone: string): Shape => lathe([[0, 0], [0.05, 0], [0.085, 0.08], [0.07, 0.16], [0.03, 0.2], [0.037, 0.23], [0, 0.21]], tone, { at })
/** A box made of cloth that goes in a shelf, its front at `z`, with a hole to pull it out by. */
export const tub = ([w, h, d]: V3, [x, y, z]: V3, tone: string, more?: More): Shape[] => [box([w, h, d], [x, y + h / 2, z - d / 2], tone, { r: 0.012, ...more }), box([0.08, 0.022, 0.01], [x, y + h * 0.76, z - 0.001], DARK_WOOD, more)]
/** The rim of something square that is hollow, so far across and so far back, and so thick. Laid down it has its outline on the floor. */
export const rim = (w: number, d: number, t: number): P2[] => {
  const [a, b, c, e] = [w / 2, d / 2, w / 2 - t, d / 2 - t]
  // it is open by a millimetre at one corner, for an outline cannot have a hole in it
  return [[-a, -b], [a, -b], [a, b], [-a, b], [-a, 0.001 - b], [-c, 0.001 - e], [-c, e], [c, e], [c, -e], [-c, -e]]
}
/** A basket of willow: how big, and where the middle of its foot is. */
export const willow = ([w, h, d]: V3, [x, y, z]: V3, tone: string, more?: More): Shape[] => [
  box([w - 0.03, h - 0.02, d - 0.03], [x, y + h / 2 - 0.01, z], tone, { r: 0.014, ...more }),
  box([w - 0.014, 0.024, d - 0.014], [x, y + h * 0.28, z], tone, { r: 0.011, again: [{ n: 2, by: [0, mm(h * 0.3), 0] }, ...(more?.again ?? [])] }),
  cut(rim(w, d, 0.03), 0.036, [x, y + h - 0.018, z], tone, { turn: [90, 0, 0], ...more }),
  box([w - 0.05, 0.006, d - 0.05], [x, y + h - 0.019, z], '#3d3022', more),
]

/** A square shelf of squares, so many across and so many up, each a third of a metre. */
const cubes = (cols: number, rows: number): [V3, Shape[]] => {
  const [w, h] = [cols, rows].map((n) => mm(n * 0.351 + 0.058))
  return [
    [w, 0.39, h],
    [
      box([0.038, h, 0.39], [-w / 2 + 0.019, h / 2, 0], 't1', { r: 0.003, ...row(2, w - 0.038) }),
      box([w - 0.076, 0.038, 0.388], [0, 0.019, 0], 't1', row(2, 0, h - 0.038)),
      box([0.018, h - 0.076, 0.38], [-(cols - 2) * 0.1755, h / 2, 0], 't1', cols > 2 ? row(cols - 1, 0.351) : {}),
      box([w - 0.076, 0.018, 0.38], [0, 0.38, 0], 't1', row(rows - 1, 0, 0.351)),
    ],
  ]
}
/** The middle of one of its squares, across, and the foot of it. */
const inCube = (cols: number, c: number, r: number, z = 0.17): V3 => [mm((c - (cols - 1) / 2) * 0.351), mm(0.038 + r * 0.351), z]

/** What the sole of a shoe is cut to, its toe to the front. */
const SOLE: P2[] = [[-0.032, -0.132], [0.032, -0.132], [0.046, 0.05], [0.032, 0.128], [-0.024, 0.134], [-0.045, 0.05]]
/** A shoe, its toe to the front: the sole of it, the toe, the heel, and the dark of the inside. One for sport has a pale sole. */
const shoes = ([x, y, z]: V3, tone: string, more = {}, sport = false): Shape[] => [
  cut(SOLE, 0.022, [x, y + 0.011, z], sport ? '#e9e6df' : '#2a211b', { turn: [90, 0, 0], ...more }),
  box([0.078, 0.05, 0.17], [x, y + 0.04, z + 0.038], tone, { r: 0.022, ...more }),
  box([0.066, 0.078, 0.13], [x, y + 0.052, z - 0.062], tone, { r: 0.015, turn: [10, 0, 0], ...more }),
  box([0.034, 0.004, 0.084], [x, y + 0.0915, z - 0.0555], '#1f1c1a', { turn: [10, 0, 0], ...more }),
]

/** A coat hung up by its collar, `at` the hook: its shoulders slope away from there and its sleeves hang down. `dark` is what its lapels and its front edge are. */
const coat = ([x, y, z]: V3, tone: string, dark: string, long = 0.85): Shape[] => [
  box([0.13, 0.1, 0.09], [x, y - 0.055, z], tone, { r: 0.03 }),
  box([0.25, 0.3, 0.12], [x, y - 0.2, z], tone, { r: 0.055 }),
  box([0.34, long - 0.22, 0.13], [x, y - 0.22 - (long - 0.22) / 2, z], tone, { r: 0.05 }),
  box([0.105, 0.62, 0.11], [x - 0.165, y - 0.375, z + 0.015], tone, { r: 0.05, turn: [0, 0, -14] }),
  box([0.105, 0.62, 0.11], [x + 0.165, y - 0.375, z + 0.015], tone, { r: 0.05, turn: [0, 0, 14] }),
  ...[-1, 1].map((side) => cut([[0, 0.02], [side * 0.03, 0.26], [side * 0.062, 0.24], [side * 0.075, 0.13]], 0.012, [x, mm(y - 0.34), mm(z + 0.064)], dark)),
  box([0.008, long - 0.4, 0.012], [x + 0.004, mm(y - 0.14 - long / 2), mm(z + 0.063)], dark),
  lathe([[0.012, 0], [0, 0.007]], dark, { at: [mm(x - 0.022), mm(y - 0.37), mm(z + 0.063)], turn: [90, 0, 0], ...row(3, 0, -0.12) }),
]
/** A hook for a coat with a smaller one under it, each with a knob on the end, on the plate that is screwed to the wall. `low`: which have the smaller one, where the rest of those are out of sight. */
const hook = ([x, y, z]: V3, tone: string, more?: More, low = more): Shape[] => [
  box([0.024, 0.088, 0.008], [x, y, z + 0.003], tone, { r: 0.003, ...more }),
  lathe([[0.006, 0], [0.005, 0.05], [0.011, 0.058], [0.01, 0.07], [0, 0.074]], tone, { at: [x, mm(y + 0.016), z], turn: [58, 0, 0], ...more }),
  lathe([[0.006, 0], [0.005, 0.026], [0.009, 0.032], [0, 0.042]], tone, { at: [x, mm(y - 0.026), z], turn: [66, 0, 0], ...low }),
]

/** A towel over a rail: so wide, and hanging down so far behind and before it. */
const drape = ([x, y, z]: V3, [w, h]: P2, tone: string): Shape[] => [
  box([w, h, 0.016], [x, y - h / 2 + 0.01, z + 0.008], tone, { r: 0.005 }),
  box([w - 0.006, h * 0.8, 0.016], [x, y - h * 0.4 + 0.01, z - 0.008], tone, { r: 0.005 }),
]
/** A case on four wheels, its middle so far across: how wide, how deep and how high up to its handle. */
const cased = (w: number, d: number, h: number, x: number, tone: string): Shape[] => [
  box([w - 0.02, h - 0.09, d - 0.012], [x, (h - 0.09) / 2 + 0.05, 0], tone, { r: 0.035 }),
  box([w * 0.09, h - 0.19, d], [x - w * 0.31, (h - 0.09) / 2 + 0.05, 0], tone, { r: 0.006, ...row(5, w * 0.155) }),
  // the zip, which goes all the way round
  cut([[0.034, 0], [0, 0.034], [0, h - 0.12], [0.034, h - 0.086], [w - 0.048, h - 0.086], [w - 0.014, h - 0.12], [w - 0.014, 0.034], [w - 0.048, 0]], 0.012, [x - w / 2 + 0.007, 0.048, 0], CHARCOAL),
  box([0.17, 0.022, 0.03], [x, h - 0.011, 0], CHARCOAL, { r: 0.008 }),
  box([0.02, 0.05, 0.024], [x - 0.075, h - 0.035, 0], CHARCOAL, row(2, 0.15)),
  bar(0.03, 0.026, [x - w / 2 + 0.07, 0.03, d / 2 - 0.05], '#1b1c1e', { turn: [0, 0, 90], ...four(w - 0.14, 0.1 - d) }),
]
/** An airer on the plan: the rack at the top, and what hangs over it. */
const AIRER: P2[][] = [oblong(0.7, 0.53), ...[-0.23, -0.115, 0, 0.115, 0.23].map((z) => oblong(0.64, 0.01, 0, z)), oblong(0.3, 0.04, -0.13, -0.115), oblong(0.24, 0.04, 0.17, 0.115)]
/** Coats on the plan: the bag and the scarf, the shoulders and the collar of each coat, and the hooks over them all. */
const COATS: P2[][] = [
  oblong(1, 0.018, 0, -0.072),
  pad(0.24, 0.08, 0.375, -0.023),
  pad(0.13, 0.05, 0, -0.023),
  ...[-0.2, 0.2].flatMap((x) => [pad(0.4, 0.125, x, 0.018), pad(0.13, 0.08, x, 0.005)]),
  ...[-0.4, -0.2, 0, 0.2, 0.4].map((x) => oblong(0.014, 0.072, x, -0.027)),
]
/** A shoe rack on the plan: the two boards at the top between its ends, and the shoes on them. */
const RACK: P2[][] = [
  ...[-0.061, 0.061].map((z) => oblong(0.756, 0.108, 0, z)),
  ...[-0.389, 0.389].map((x) => oblong(0.022, 0.29, x)),
  ...[-0.3, -0.205, 0.03, 0.125].flatMap((x): P2[][] => [
    [[-0.028, -0.115], [0.028, -0.115], [0.035, -0.02], [0.041, 0.07], [0.03, 0.125], [0, 0.14], [-0.03, 0.125], [-0.041, 0.07], [-0.035, -0.02]].map(([a, b]) => [mm(x + a), b]),
    pad(0.046, 0.075, x, -0.06),
  ]),
]

const WOOD = { name: 'Wood', tone: OAK }
const [TWO, FOUR] = [cubes(2, 4), cubes(4, 4)]

export const STORAGE: LibThing[] = [
  shelf('bookcase-tall', 'Bookcase, tall', 'bookshelf shelves shelving books library study lounge wooden', [0.8, 0.3, 1.95], { solid: true, above: shelved(0.8, 0.3), tints: [WOOD, { name: 'Back', tone: '#9c7549' }] }, [
    box([0.8, 0.03, 0.3], [0, 1.935, 0], 't1', { r: 0.005 }),
    box([0.025, 1.92, 0.29], [-0.38, 0.96, -0.005], 't1', { r: 0.003, ...row(2, 0.76) }),
    box([0.74, 1.86, 0.01], [0, 0.99, -0.142], 't2'),
    box([0.735, 0.022, 0.27], [0, 0.081, -0.005], 't1', row(5, 0, 0.366)),
    box([0.735, 0.07, 0.02], [0, 0.035, 0.11], 't1'),
    ...tub([0.33, 0.25, 0.24], [-0.18, 0.092, 0.1], OATMEAL, row(2, 0.36)),
    ...books(6, [-0.36, 0.458, 0.09], 0),
    ...books(4, [-0.36, 0.824, 0.09], 3),
    vase([0.19, 0.824, -0.02], TEAL),
    ...books(6, [-0.02, 1.19, 0.09], 6),
    ...plant([-0.2, 1.556, 0], 0.9),
  ]),
  shelf('bookcase-low', 'Bookcase, low and wide', 'bookshelf shelves shelving books playroom study lounge', [1.4, 0.3, 0.8], { top: true, above: shelved(1.4, 0.3, 2), tints: [{ name: 'Paint', tone: WHITE }, { name: 'Top', tone: OAK }] }, [
    box([1.4, 0.03, 0.3], [0, 0.785, 0], 't2', { r: 0.005 }),
    box([0.025, 0.77, 0.28], [-0.675, 0.385, -0.005], 't1', { r: 0.003, ...row(3, 0.675) }),
    box([1.34, 0.71, 0.01], [0, 0.415, -0.138], 't1'),
    box([1.33, 0.022, 0.262], [0, 0.071, -0.005], 't1', row(2, 0, 0.35)),
    box([1.33, 0.06, 0.02], [0, 0.03, 0.1], 't1'),
    ...tub([0.3, 0.26, 0.23], [-0.5, 0.082, 0.1], SAGE, row(2, 0.325)),
    ...books(7, [0.03, 0.082, 0.09], 1),
    ...books(6, [-0.65, 0.432, 0.09], 5),
    vase([0.16, 0.432, -0.01], TERRACOTTA),
    ...books(4, [0.36, 0.432, 0.09], 2),
  ]),
  shelf('cube-shelves-2x4', 'Cube shelves, two by four', 'cubes squares bookcase bookshelf shelf shelving storage unit records playroom boxes', TWO[0], { solid: true, above: shelved(TWO[0][0], 0.39, 2), tints: [{ name: 'Shelves', tone: WHITE }, { name: 'Boxes', tone: STONE }] }, [
    ...TWO[1],
    ...tub([0.32, 0.31, 0.35], inCube(2, 0, 0), 't2', row(2, 0.351)),
    ...books(6, [-0.33, 0.389, 0.16], 4),
    vase(inCube(2, 1, 1, 0.02), MUSTARD),
    ...tub([0.32, 0.31, 0.35], inCube(2, 1, 2), 't2'),
    ...plant(inCube(2, 0, 2, 0.02), 1.1),
    ...books(5, [0.03, 1.091, 0.16], 0),
  ]),
  shelf('cube-shelves-4x4', 'Cube shelves, four by four', 'cubes squares bookcase bookshelf shelf shelving storage unit records room divider playroom boxes', FOUR[0], { solid: true, above: shelved(FOUR[0][0], 0.39, 4), tints: [{ name: 'Shelves', tone: OAK }, { name: 'Boxes', tone: OATMEAL }] }, [
    ...FOUR[1],
    ...tub([0.32, 0.31, 0.35], inCube(4, 0, 0), 't2', row(4, 0.351)),
    ...books(5, [-0.68, 0.389, 0.16], 2),
    vase(inCube(4, 2, 1, 0.02), TEAL),
    ...tub([0.32, 0.31, 0.35], inCube(4, 1, 2), 't2', row(2, 0.702)),
    ...books(4, [0.03, 0.74, 0.16], 5),
    ...plant(inCube(4, 0, 3, 0.02), 1.1),
    ...books(3, [0.38, 1.091, 0.16], 0),
  ]),
  shelf('wall-shelf', 'Wall shelf', 'wall shelves shelving on brackets kitchen alcove wooden plank', [0.8, 0.22, 0.19], { stands: 'wall', h: 1.35, top: true, tints: [WOOD, { name: 'Brackets', tone: IRON }] }, [
    box([0.8, 0.03, 0.22], [0, 0.175, 0], 't1', { r: 0.004 }),
    cut([[-0.11, 0], [-0.095, 0], [-0.085, 0.07], [-0.055, 0.115], [0, 0.14], [0.085, 0.148], [0.085, 0.16], [-0.11, 0.16]], 0.022, [-0.27, 0, 0], 't2', { turn: SIDEWAYS, ...row(2, 0.54) }),
  ]),
  shelf('floating-shelves', 'Floating shelves, set of three', 'shelf shelving wall display alcove books ornaments', [1.1, 0.2, 0.939], { stands: 'wall', h: 1.1, tints: [WOOD] }, [
    box([0.8, 0.036, 0.2], [-0.15, 0.018, 0], 't1', { r: 0.003, again: [{ n: 2, by: [0.3, 0.35, 0] }] }),
    box([0.6, 0.036, 0.2], [-0.25, 0.718, 0], 't1', { r: 0.003 }),
    ...books(5, [-0.52, 0.036, 0.07], 3, 0.85),
    vase([0.08, 0.036, 0], TEAL),
    ...books(4, [0.24, 0.386, 0.07], 0, 0.85),
    box([0.2, 0.24, 0.02], [-0.02, 0.506, -0.05], IRON, { turn: [-10, 0, 0] }),
    box([0.16, 0.2, 0.004], [-0.02, 0.5075, -0.0385], LINEN, { turn: [-10, 0, 0] }),
    ...plant([-0.4, 0.736, 0], 0.75),
  ]),
  shelf('ladder-shelf', 'Ladder shelf', 'shelves shelving leaning steps display plants books towels bathroom lounge wooden metal', [0.6, 0.449, 1.804], { tints: [{ name: 'Shelves', tone: OAK }, { name: 'Frame', tone: IRON }] }, [
    box([0.022, 1.84, 0.035], [-0.289, 0.902, 0.006], 't2', { turn: [-12.6, 0, 0], ...row(2, 0.578) }),
    ...[0.42, 0.345, 0.27, 0.2, 0.135].map((d, i) => box([0.554, 0.022, d], [0, 0.2 + i * 0.345, -0.219 + d / 2], 't1', { r: 0.003 })),
    box([0.554, 0.05, 0.012], [0, 0.232, -0.219], 't1', row(4, 0, 0.345)),
    box([0.34, 0.066, 0.25], [-0.04, 0.244, -0.03], LINEN, { r: 0.026, ...row(2, 0, 0.12) }),
    box([0.34, 0.066, 0.25], [-0.04, 0.304, -0.03], SAGE, { r: 0.026 }),
    ...books(6, [-0.25, 0.556, 0.06], 2),
    ...plant([0.14, 0.901, -0.1], 0.9),
    vase([-0.12, 1.246, -0.115], TERRACOTTA),
  ]),
  shelf('corner-shelf', 'Corner shelf', 'shelves shelving tiers display ornaments quarter round unit', [0.36, 0.36, 1.6], { tints: [WOOD] }, [
    cut([[-0.18, -0.18], [0.18, -0.18], [0.175, -0.1], [0.145, 0], [0.09, 0.09], [0, 0.145], [-0.1, 0.175], [-0.18, 0.18]], 0.02, [0, 0.12, 0], 't1', { turn: [90, 0, 0], ...row(5, 0, 0.36) }),
    box([0.03, 1.6, 0.03], [-0.165, 0.8, -0.165], 't1'),
    box([0.03, 1.6, 0.018], [0.13, 0.8, -0.171], 't1', { r: 0.003 }),
    box([0.018, 1.6, 0.03], [-0.171, 0.8, 0.13], 't1', { r: 0.003 }),
    ...books(3, [-0.12, 0.49, 0.03], 4),
    vase([-0.05, 0.85, -0.05], STONE),
    ...plant([-0.05, 1.21, -0.05]),
  ]),
  cupboard('shoe-cupboard', 'Shoe cupboard', 'hall slim narrow flaps storage cabinet boots trainers', [0.76, 0.24, 1.12], { top: true, above: fronted(0.76, 0.24), tints: [{ name: 'Doors', tone: WHITE }, { name: 'Top', tone: OAK }] }, [
    box([0.76, 0.028, 0.235], [0, 1.106, -0.0025], 't2', { r: 0.005 }),
    carcass(0.74, 0.24, 0.05, 1.095),
    box([0.7, 0.06, 0.16], [0, 0.03, -0.02], CHARCOAL),
    dark(0.71, 0.24, 0.07, 1.085, PALE_GAP),
    leaf([0.7, 0.326], 0.24, [0, 0.24], 't1', row(3, 0, 0.3345)),
    box([0.18, 0.03, 0.006], [0, 0.375, 0.1], '#2d2a27', { r: 0.002, ...row(3, 0, 0.3345) }),
    box([0.2, 0.014, 0.024], [0, 0.396, 0.108], 't2', { r: 0.004, ...row(3, 0, 0.3345) }),
  ]),
  shelf('shoe-rack', 'Shoe rack', 'hall porch boots trainers tiers storage', [0.8, 0.29, 0.47], { above: RACK, tints: [{ name: 'Frame', tone: CHARCOAL }, WOOD] }, [
    bar(0.011, 0.47, [-0.389, 0.235, 0.134], 't1', four(0.778, -0.268)),
    tube(0.01, 0.268, [-0.389, 0.12, -0.134], 't1', { turn: [90, 0, 0], again: [{ n: 2, by: [0.778, 0, 0] }, { n: 2, by: [0, 0.22, 0] }] }),
    box([0.778, 0.014, 0.108], [0, 0.134, -0.061], 't2', { again: [{ n: 2, by: [0, 0, 0.122] }, { n: 2, by: [0, 0.22, 0] }] }),
    ...shoes([-0.3, 0.361, 0.01], '#6b3f28', row(2, 0.095)),
    ...shoes([0.03, 0.361, 0.01], NAVY, row(2, 0.095), true),
    ...shoes([-0.12, 0.141, 0.01], '#cfcac0', row(2, 0.095), true),
  ]),
  store('coat-stand', 'Coat stand', 'hat rack hall pole hooks wooden', [0.52, 0.52, 1.82], { tints: [{ name: 'Wood', tone: WALNUT }] }, [
    lathe([[0, 0.2], [0.02, 0.2], [0.03, 0.26], [0.02, 0.32], [0.019, 1.66], [0.028, 1.7], [0.017, 1.74], [0.026, 1.78], [0, 1.82]], 't1'),
    cut([[0.01, 0.3], [0.09, 0.24], [0.17, 0.12], [0.22, 0.045], [0.26, 0.03], [0.26, 0], [0.2, 0], [0.14, 0.07], [0.08, 0.17], [0.01, 0.21]], 0.026, [0, 0, 0], 't1', { turn: SIDEWAYS, ...ring(4) }),
    cut([[0.012, 1.58], [0.07, 1.6], [0.12, 1.67], [0.135, 1.75], [0.155, 1.755], [0.145, 1.66], [0.09, 1.575], [0.012, 1.545]], 0.018, [0, 0, 0], 't1', { turn: SIDEWAYS, ...ring(6) }),
  ]),
  store('coat-hooks', 'Coat hooks, row of five', 'hat pegs rail rack hall porch cloakroom coats', [0.9, 0.083, 0.117], { stands: 'wall', h: 1.55, tints: [WOOD, { name: 'Hooks', tone: IRON }] }, [
    box([0.9, 0.11, 0.018], [0, 0.055, -0.032], 't1', { r: 0.005 }),
    ...hook([-0.34, 0.055, -0.023], 't2', row(5, 0.17)),
  ]),
  store('coats-on-hooks', 'Coat hooks with coats on them', 'hat pegs rail rack hall porch cloakroom jackets scarf bag', [1, 0.162, 1.007], { stands: 'wall', h: 0.7, above: COATS, tints: [WOOD, { name: 'Hooks', tone: IRON }] }, [
    box([1.0, 0.11, 0.018], [0, 0.945, -0.072], 't1', { r: 0.005 }),
    // the coats and the scarf cover the lower hooks that they are on
    ...hook([-0.4, 0.945, -0.063], 't2', row(5, 0.2), row(2, 0.8)),
    ...coat([-0.2, 0.95, 0.004], NAVY, '#26324a', 0.82),
    ...coat([0.2, 0.95, 0.011], '#8c6b4a', '#6a4e34', 0.95),
    box([0.13, 0.66, 0.05], [0, 0.63, -0.021], MUSTARD, { r: 0.022 }),
    box([0.24, 0.28, 0.08], [0.375, 0.42, -0.026], '#6d3b34', { r: 0.03 }),
    leg(0.007, 0.4, [0.31, 0.55, -0.026], [0, -11], '#6d3b34'),
    leg(0.007, 0.4, [0.45, 0.55, -0.026], [0, 5], '#6d3b34'),
  ]),
  store('hall-seat', 'Hall seat', 'bench hooks shoes coats porch boot room monks settle storage', [1.0, 0.42, 1.8], { solid: true, tints: [{ name: 'Paint', tone: SAGE }, { name: 'Seat', tone: OAK }, { name: 'Hooks', tone: IRON }] }, [
    box([0.03, 0.42, 0.4], [-0.485, 0.21, -0.01], 't1', { r: 0.004, ...row(2, 0.97) }),
    box([0.94, 0.07, 0.36], [0, 0.035, -0.02], 't1'),
    box([0.022, 0.36, 0.38], [-0.157, 0.24, -0.015], 't1', row(2, 0.314)),
    box([0.94, 0.36, 0.012], [0, 0.24, -0.194], 't1'),
    box([1.0, 0.035, 0.42], [0, 0.437, 0], 't2', { r: 0.006 }),
    box([0.96, 0.05, 0.36], [0, 0.476, 0.02], LINEN, { r: 0.022 }),
    // tongue and groove, up to a shelf
    box([0.166, 1.22, 0.02], [-0.4125, 1.06, -0.198], 't1', { r: 0.007, ...row(6, 0.165) }),
    box([1.0, 0.09, 0.03], [0, 1.52, -0.18], 't1', { r: 0.004 }),
    box([1.0, 0.03, 0.24], [0, 1.685, -0.09], 't2', { r: 0.005 }),
    box([0.03, 0.11, 0.2], [-0.45, 1.615, -0.1], 't1', { r: 0.004, ...row(2, 0.9) }),
    ...hook([-0.345, 1.52, -0.165], 't3', row(4, 0.23)),
    ...tub([0.27, 0.24, 0.3], [-0.314, 0.07, 0.14], OATMEAL, row(2, 0.628)),
    ...shoes([-0.05, 0.07, 0.03], '#6b3f28', row(2, 0.1)),
    box([0.34, 0.1, 0.18], [-0.2, 1.75, -0.09], OATMEAL, { r: 0.03 }),
  ]),
  cupboard('tall-cupboard', 'Tall cupboard', 'broom airing cupboard larder linen storage hall utility', [0.6, 0.4, 1.9], { solid: true, above: fronted(0.6, 0.4), tints: [{ name: 'Paint', tone: DEEP_GREEN }, { name: 'Handles', tone: BRASS }] }, [
    box([0.6, 0.03, 0.39], [0, 1.885, -0.005], 't1', { r: 0.008 }),
    carcass(0.58, 0.4, 0.06, 1.875),
    box([0.55, 0.07, 0.33], [0, 0.035, -0.02], IRON),
    dark(0.55, 0.4, 0.078, 1.857),
    leaf([0.538, 0.45], 0.4, [0, 1.622], 't1'),
    leaf([0.538, 1.302], 0.4, [0, 0.738], 't1'),
    panel([0.4, 0.31], 0.4, [0, 1.622], 't1'),
    panel([0.4, 1.14], 0.4, [0, 0.738], 't1'),
    knob(0.4, [-0.235, 1.43], 't2'),
    knob(0.4, [-0.235, 1.13], 't2'),
  ]),
  store('linen-basket', 'Linen basket', 'laundry washing dirty clothes wicker hamper bathroom bedroom lid', [0.44, 0.34, 0.6], { tints: [{ name: 'Basket', tone: '#b08f63' }, { name: 'Lining', tone: LINEN }] }, [
    box([0.388, 0.5, 0.288], [0, 0.255, 0], 't1'),
    // woven round and round, and the canes that it is woven on
    box([0.408, 0.038, 0.308], [0, 0.019, 0], 't1', { r: 0.014, ...row(11, 0, 0.044) }),
    box([0.013, 0.47, 0.316], [-0.13, 0.24, 0], '#96774f', { r: 0.005, ...row(3, 0.13) }),
    box([0.416, 0.47, 0.013], [0, 0.24, -0.07], '#96774f', { r: 0.005, ...row(2, 0, 0, 0.14) }),
    // its lining, turned down over the edge
    box([0.424, 0.07, 0.324], [0, 0.512, 0], 't2', { r: 0.012 }),
    box([0.44, 0.045, 0.34], [0, 0.566, 0], 't1', { r: 0.014 }),
    box([0.12, 0.024, 0.03], [0, 0.588, 0], '#7d6140', { r: 0.011 }),
  ]),
  store('storage-box', 'Storage box with a lid', 'plastic crate tub toys loft clips stacking', [0.6, 0.4, 0.33], { top: true, tints: [{ name: 'Box', tone: '#c7d3d9' }, { name: 'Lid', tone: '#4b6f8a' }] }, [
    box([0.53, 0.28, 0.33], [0, 0.15, 0], 't1', { r: 0.02 }),
    box([0.56, 0.03, 0.36], [0, 0.283, 0], 't1', { r: 0.006 }),
    box([0.6, 0.036, 0.4], [0, 0.312, 0], 't2', { r: 0.01 }),
    box([0.02, 0.1, 0.13], [-0.287, 0.262, 0], 't2', { r: 0.007, ...row(2, 0.574) }),
    box([0.5, 0.03, 0.34], [0, 0.015, 0], 't1', { r: 0.006 }),
  ]),
  store('basket', 'Basket', 'wicker woven willow toys blankets washing storage handles', [0.5, 0.36, 0.28], { tints: [{ name: 'Basket', tone: '#a9885c' }, { name: 'Handles', tone: '#7d6140' }] }, [
    box([0.44, 0.04, 0.3], [0, 0.02, 0], 't1', { r: 0.012 }),
    box([0.46, 0.046, 0.022], [0, 0.044, 0.155], 't1', { r: 0.01, again: [{ n: 5, by: [0, 0.041, 0] }, { n: 2, by: [0, 0, -0.31] }] }),
    box([0.022, 0.046, 0.33], [-0.228, 0.044, 0], 't1', { r: 0.01, again: [{ n: 5, by: [0, 0.041, 0] }, { n: 2, by: [0.456, 0, 0] }] }),
    box([0.5, 0.03, 0.032], [0, 0.236, 0.164], 't1', { r: 0.013, ...row(2, 0, 0, -0.328) }),
    box([0.032, 0.03, 0.34], [-0.234, 0.236, 0], 't1', { r: 0.013, ...row(2, 0.468) }),
    cut([[-0.09, 0], [-0.075, 0.05], [0.075, 0.05], [0.09, 0], [0.07, 0], [0.06, 0.032], [-0.06, 0.032], [-0.07, 0]], 0.018, [-0.234, 0.23, 0], 't2', { turn: SIDEWAYS, ...row(2, 0.468) }),
  ]),
  store('log-basket', 'Log basket', 'firewood wood burner stove fire fuel holder', [0.396, 0.396, 0.468], { tints: [{ name: 'Basket', tone: '#8f6f47' }] }, [
    lathe([[0, 0], [0.158, 0], [0.175, 0.03], [0.163, 0.06], [0.186, 0.09], [0.172, 0.12], [0.193, 0.15], [0.179, 0.18], [0.198, 0.21], [0.186, 0.24], [0.184, 0.225], [0.17, 0.17], [0, 0.17]], 't1'),
    // logs stood on end in it, each leaning its own way, with the pale of where it was cut
    ...(
      [
        [-0.085, 0.06, 0.3, 6, 9],
        [0.025, 0.1, 0.24, 7, -3],
        [0.105, 0.03, 0.32, 0, -8],
        [-0.005, 0, 0.36, -2, 4],
        [-0.1, -0.04, 0.27, -5, 8],
        [0.055, -0.085, 0.33, -7, -4],
        [-0.04, -0.1, 0.29, -6, 6],
      ] as const
    ).flatMap(([x, z, h, out, left], i) => {
      const log = leg(0.04, h, [x, 0.1, z], [out, left], i % 2 ? '#6e5138' : '#5a432f')
      return [log, lathe([[0.034, h - 0.002], [0.034, h + 0.004], [0, h + 0.004]], '#d0ad7e', { at: log.at, turn: log.turn })]
    }),
  ]),
  store('umbrella-stand', 'Umbrella stand', 'brolly walking stick hall porch pot', [0.224, 0.224, 0.906], { tints: [{ name: 'Stand', tone: NAVY }, { name: 'Umbrella', tone: RUST }] }, [
    lathe([[0, 0], [0.105, 0], [0.105, 0.02], [0.1, 0.03], [0.1, 0.46], [0.112, 0.47], [0.112, 0.48], [0.096, 0.48], [0.092, 0.05], [0, 0.04]], 't1'),
    leg(0.012, 0.62, [-0.024, 0.044, 0.024], [-6, 5], 't2', { top: 0.034 }),
    leg(0.007, 0.2, [-0.076, 0.654, -0.042], [-6, 5], IRON),
    leg(0.012, 0.6, [0.03, 0.05, -0.02], [4, -5], CHARCOAL, { top: 0.03 }),
    leg(0.009, 0.15, [0.082, 0.645, 0.022], [4, -5], '#7a5a3a'),
    cut([[-0.009, -0.02], [-0.009, 0.03], [0.004, 0.055], [0.03, 0.062], [0.056, 0.05], [0.066, 0.022], [0.05, 0.022], [0.042, 0.038], [0.028, 0.044], [0.014, 0.036], [0.009, 0.02], [0.009, -0.02]], 0.018, [-0.094, 0.844, -0.062], WALNUT, { turn: [0, 30, 0] }),
  ]),
  store('packing-boxes', 'Cardboard boxes, stacked', 'moving boxes packing house removal cartons parcels loft', [0.955, 0.462, 0.763], { tints: [{ name: 'Boxes', tone: '#b58f62' }] }, [
    box([0.5, 0.42, 0.42], [-0.228, 0.21, -0.015], 't1', { r: 0.003 }),
    box([0.4, 0.36, 0.4], [0.252, 0.18, 0.005], 't1', { r: 0.003, turn: [0, -8, 0] }),
    box([0.42, 0.34, 0.36], [-0.198, 0.59, -0.015], 't1', { r: 0.003, turn: [0, 11, 0] }),
    box([0.06, 0.42, 0.428], [-0.228, 0.214, -0.015], '#d8c39b'),
    box([0.055, 0.36, 0.408], [0.252, 0.184, 0.005], '#d8c39b', { turn: [0, -8, 0] }),
    box([0.055, 0.336, 0.368], [-0.198, 0.595, -0.015], '#d8c39b', { turn: [0, 11, 0] }),
  ]),
  store('clothes-airer', 'Clothes airer', 'drying rack washing clothes horse maiden laundry folding towels utility', [0.7, 0.53, 1.04], { above: AIRER, tints: [{ name: 'Frame', tone: '#c9cdd0' }] }, [
    // at each end two pairs of legs that cross, one pair on top of the other, and a rack at the foot, the middle and the top
    box([0.016, 0.72, 0.012], [-0.342, 0.27, 0], 't1', { r: 0.003, turn: [42, 0, 0], ...row(2, 0.684) }),
    box([0.016, 0.72, 0.012], [-0.327, 0.27, 0], 't1', { r: 0.003, turn: [-42, 0, 0], ...row(2, 0.654) }),
    box([0.016, 0.68, 0.012], [-0.342, 0.775, 0], 't1', { r: 0.003, turn: [-43, 0, 0], ...row(2, 0.684) }),
    box([0.016, 0.68, 0.012], [-0.327, 0.775, 0], 't1', { r: 0.003, turn: [43, 0, 0], ...row(2, 0.654) }),
    box([0.012, 0.014, 0.5], [-0.312, 0.275, 0], 't1', { again: [{ n: 2, by: [0.624, 0, 0] }, { n: 2, by: [0, 0.375, 0] }] }),
    box([0.012, 0.014, 0.53], [-0.312, 1.019, 0], 't1', row(2, 0.624)),
    tube(0.005, 0.624, [-0.312, 0.275, -0.23], 't1', { turn: [0, 0, -90], again: [{ n: 5, by: [0, 0, 0.115] }, { n: 3, by: [0, 0.372, 0] }] }),
    ...drape([-0.13, 1.03, -0.115], [0.3, 0.52], '#7d8f86'),
    ...drape([0.17, 1.03, 0.115], [0.24, 0.36], '#c9a59b'),
    ...drape([0.05, 0.658, 0.23], [0.42, 0.3], '#e6dfd1'),
    ...drape([-0.12, 0.658, -0.23], [0.32, 0.34], NAVY),
  ]),
  store('suitcases', 'Suitcases', 'luggage cases wheels travel holiday trolley hotel loft hall', [0.921, 0.29, 0.76], { tints: [{ name: 'Large one', tone: TEAL }, { name: 'Small one', tone: '#c2784f' }] }, [...cased(0.5, 0.29, 0.76, -0.218, 't1'), ...cased(0.38, 0.23, 0.56, 0.277, 't2')]),
]
