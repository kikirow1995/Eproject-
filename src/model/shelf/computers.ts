// Computers, printers, tills and what connects them.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { arc, bar, drawn, face, moved, patch, plugged, side, slab, stacked, times, works, wrote } from './shaped'
import { BLACK, BLUE, BRASS, CHARCOAL, CHROME, GREEN, GREY, LIGHT_GREY, OAK, ORANGE, RED, RUBBER, STAINLESS, STEEL, WHITE, WHITE_GOODS, YELLOW } from './tones'
import { ball, box, cut, family, four, lathe, rod, row } from './write'

// The most that the fuse of each may be is what its makers fit: 5 A in the plug of a kettle lead and 13 A where it takes over 700 W or so,
// and 3 A for a figure of eight, a small lead of its own, or a supply that is all in the plug. A screen with its supply inside it is
// earthed, and so is all that has a kettle lead; what comes with a supply on its lead is not.
const office = family('asset', 'Computers and office machines', 'APP')
const screen = family('asset', 'Screens', 'APP')

const CASE = '#141416'
const DARK = '#2b2d31'
const PAPER = '#f7f7f4'
/** A light that says that something is on. */
const ON = '#6fd08a'
type Face = ReturnType<typeof face>

/** What there is to see of somebody at work, on a screen of such a size on a face: a page that is being written on, and a list beside it. */
const working = (f: Face, w: number, h: number, up: number, x = 0, out = 0.001): Shape[] => [
  f.box([w, h, 0.004], [x, up + h / 2, out], '#274a68', { glow: 0.7 }),
  f.box([w * 0.58, h * 0.72, 0.004], [x + w * 0.14, up + h * 0.54, out + 0.003], '#e9edf0', { glow: 0.5 }),
  f.box([w * 0.46, h * 0.05, 0.004], [x + w * 0.13, up + h * 0.76, out + 0.006], '#8fa3b3', { glow: 0.4, ...f.row(4, 0, -h * 0.13) }),
  f.box([w * 0.22, h * 0.72, 0.004], [x + w * -0.32, up + h * 0.54, out + 0.003], '#6f97b5', { glow: 0.6 }),
  f.box([w - 0.002, h * 0.07, 0.004], [x, up + h * 0.042, out + 0.003], '#16293b', { glow: 0.5 }),
]
/** Rows of figures and a chart, for a second screen. */
const figures = (f: Face, w: number, h: number, up: number, x = 0, out = 0.001): Shape[] => [
  f.box([w, h, 0.004], [x, up + h / 2, out], '#e9edf0', { glow: 0.5 }),
  f.box([w - 0.002, h * 0.1, 0.004], [x, up + h * 0.945, out + 0.003], '#2f6f6a', { glow: 0.6 }),
  f.box([w * 0.9, h * 0.04, 0.004], [x, up + h * 0.8, out + 0.003], '#a9b8c2', { glow: 0.4, ...f.row(3, 0, -h * 0.1) }),
  ...[0.2, 0.34, 0.26, 0.42].map((n, i) => f.box([w * 0.13, h * n, 0.004], [x + w * (i * 0.21 - 0.315), up + h * (0.05 + n / 2), out + 0.003], i === 2 ? '#d08a4a' : '#5b8fb0', { glow: 0.5 })),
]
/** A keyboard, with a mouse beside it, and the middle of its keys at a place. */
const typing = (x: number, z: number, tone = BLACK, key = CHARCOAL): Shape[] => [
  box([0.43, 0.018, 0.128], [x, 0.009, z], tone, { r: 0.005 }),
  box([0.408, 0.005, 0.021], [x - 0.002, 0.019, z - 0.043], key, row(4, 0, 0, 0.0285)),
  // the gap between the letters and the figures
  box([0.022, 0.006, 0.112], [x + 0.091, 0.0205, z], tone),
  box([0.058, 0.03, 0.1], [x + 0.28, 0.015, z + 0.004], tone, { r: 0.014 }),
]
/** The case of a flat one on a face, so wide and so high. */
const flat = (f: Face, w: number, h: number, up: number, x = 0, tone = CASE): Shape => f.box([w, h, 0.026], [x, up + h / 2, -0.013], tone, { r: 0.007 })

/** The steel at the back of a computer, so wide and so high, with its middle at a place: a fan, what is plugged into it, the covers of so many slots, and where its lead goes in. */
const sockets = (w: number, h: number, [x, y, z]: V3, n = 4, steel = '#7d8389'): Shape[] => {
  const at = (a: number, b: number, out: number): V3 => [x + a * w, y + (b - 0.5) * h, z - out]
  return [
    box([w, h, 0.004], at(0, 0.5, 0), steel),
    rod(mm(w * 0.27), 0.004, at(-0.18, 0.79, 0.002), '#1c1d20', { turn: [90, 0, 0] }),
    box([w * 0.26, h * 0.34, 0.004], at(0.31, 0.76, 0.002), '#1c1d20'),
    box([w * 0.15, h * 0.05, 0.004], at(0.31, 0.65, 0.004), '#a9b4bb', times(n - 1, h * 0.1)),
    box([w * 0.66, h * 0.022, 0.004], at(0.1, 0.32, 0.002), '#3a3d42', row(n, 0, h * 0.05)),
    box([w * 0.34, h * 0.09, 0.004], at(0.24, 0.13, 0.002), BLACK),
  ]
}

/** A monitor on a foot of its own, by the inch, with nothing on it. */
const monitor = (inch: number, w: number, h: number, watts: number) =>
  screen(`monitor-${inch}`, `Monitor, ${inch} inch`, 'computer display screen vdu desk office large', [w, 0.22, h + 0.12], { stands: 'top', elec: { cls: 'I', fuse: 5, watts, sort: 'IT', lead: { detachable: true } } }, [
    box([w * 0.5, 0.012, 0.22], [0, 0.006, 0], '#1c1c1f', { r: 0.005 }),
    box([0.08, 0.3, 0.03], [0, 0.155, -0.045], '#1c1c1f'),
    box([w, h, 0.035], [0, 0.12 + h / 2, -0.012], CASE, { r: 0.008 }),
    ...works(w, h, 0.12, -0.0295),
    ...(inch > 30 ? figures : working)(front, w - 0.02, h - 0.026, 0.135),
  ])

/** A sheet of paper with rows of words on it, lying on a face: so wide and so long, its foot so far up. */
const sheet = (f: Face, w: number, long: number, up: number, x: number, n = 4): Shape[] => [
  f.box([w, long, 0.003], [x, up + long / 2, 0], PAPER),
  f.box([w * 0.76, long * 0.05, 0.003], [x, up + long * 0.82, 0.003], '#9aa3aa', f.row(n, 0, (-long * 0.66) / (n - 1))),
]
/** Green figures on the slope at the back of a till. */
const said = (what: string, high: number, x: number): Shape[] => {
  const f = face(45, 0.2, -0.02)
  return wrote(what, high, f.at([x, 0.019, 0.0055]), ON, { glow: 1, turn: [-45, 0, 0] })
}
/** A star with three round arms, from above: how far out the arms go, and how far out it is between them. */
const star = (far: number, near: number): P2[] => [90, 210, 330].flatMap((a) => [...arc(far * 0.32, a - 80, a + 80, 5, arc(far * 0.68, a, a, 1)[0]), arc(near, a + 60, a + 60, 1)[0]])
/** What a class is being shown: a sum, a triangle and some words, on a screen with a black edge and pens under it. */
const board = (deep: number): Shape[] => {
  const f = face(0, 0.07, deep / 2 + 0.011)
  return [
    box([1.71, 1.03, deep], [0, 0.575, 0.01], CASE, { r: 0.008 }),
    f.box([1.65, 0.94, 0.004], [0, 0.51, 0], '#f1f4f2', { glow: 0.5 }),
    f.box([0.07, 0.7, 0.004], [-0.77, 0.51, 0.002], '#33404a', { glow: 0.4 }),
    ...['#b5604f', '#5b8fb0', '#d0a24a'].map((tone, i) => f.box([0.044, 0.044, 0.004], [-0.77, 0.77 - i * 0.08, 0.004], tone, { glow: 0.7 })),
    ...wrote('3+4=7', 0.2, f.at([-0.17, 0.68, 0.003]), '#2c5a94', { d: 0.004 }),
    f.box([0.11, 0.032, 0.004], [-0.01, 0.75, 0.003], '#2c5a94', f.row(2, 0, 0.066)),
    f.cut([[0, 0], [0.5, 0], [0.445, 0.018], [0.018, 0.018], [0.018, 0.325], [0, 0.36]], 0.004, [-0.6, 0.16, 0.003], '#c0653a'),
    f.cut([[0.5, 0], [0, 0.36], [0.018, 0.325], [0.445, 0.018]], 0.004, [-0.6, 0.16, 0.003], '#c0653a'),
    f.box([0.56, 0.02, 0.004], [0.4, 0.48, 0.003], '#8a9197', f.row(3, 0, -0.1)),
    box([0.6, 0.02, 0.08], [0, 0.052, 0.07], '#4a4f55'),
    ...[RED, BLUE, GREEN].map((tone, i) => rod(0.009, 0.14, [i * 0.17 - 0.17, 0.07, 0.09], tone, { turn: [0, 0, 90] })),
  ]
}
/** Six things to eat on a screen: something in a bun, something in a cup and something on a plate, twice over. */
const food = (y: number): Shape[] => {
  const f = face(0, y, 0.0095)
  const pair = f.row(2, 0, -0.27)
  return [
    f.cut(arc(0.055, 180, 0, 6), 0.004, [-0.145, 0.105, 0], '#c98f4e', { glow: 0.6, ...pair }),
    f.box([0.116, 0.014, 0.004], [-0.145, 0.096, 0], '#6f9a52', { glow: 0.6, ...pair }),
    f.box([0.11, 0.022, 0.004], [-0.145, 0.076, 0], '#6b4430', { glow: 0.5, ...pair }),
    f.box([0.11, 0.02, 0.004], [-0.145, 0.052, 0], '#c98f4e', { glow: 0.6, ...pair }),
    f.cut([[-0.028, 0], [0.028, 0], [0.04, 0.1], [-0.04, 0.1]], 0.004, [0, 0.045, 0], '#b5453a', { glow: 0.6, ...pair }),
    f.box([0.09, 0.012, 0.004], [0, 0.151, 0], '#f0efe9', { glow: 0.6, ...pair }),
    f.knob(0.052, 0.004, [0.145, 0.095, 0], '#d8b05a', { glow: 0.6, ...pair }),
    f.knob(0.034, 0.004, [0.145, 0.095, 0.002], '#b5604f', { glow: 0.6, ...pair }),
    f.box([0.1, 0.014, 0.004], [-0.145, 0.006, 0], '#8a9197', { glow: 0.4, again: [...f.row(3, 0.145).again, ...pair.again] }),
  ]
}
/** What four cameras see: a yard with a car in it, a corridor, a door and the shelves of a shop. */
const watching = (f: Face, w: number, h: number): Shape[] => {
  const [a, b] = [w / 2 - 0.004, h / 2 - 0.004]
  const at = (i: number, x: number, y: number, out: number): V3 => [(i % 2 ? 1 : -1) * (w / 4) + x * a, (i < 2 ? h * 0.75 : h * 0.25) + y * b, out]
  const lit = { glow: 0.5 }
  return [
    f.box([a, b, 0.004], at(0, 0, 0, 0), '#8c9a96', lit),
    f.box([a - 0.002, b * 0.4, 0.004], at(0, 0, 0.29, 0.002), '#5d6a66', lit),
    f.box([a * 0.4, b * 0.18, 0.004], at(0, 0.05, -0.12, 0.002), '#e4e8e6', lit),
    f.box([a * 0.22, b * 0.14, 0.004], at(0, 0.03, 0.02, 0.004), '#c9d2cf', lit),
    f.box([a, b, 0.004], at(1, 0, 0, 0), '#a9b1ae', lit),
    f.box([a * 0.3, b * 0.44, 0.004], at(1, 0, 0.06, 0.002), '#4d5754', lit),
    f.cut([[-a / 2, -b / 2], [a / 2, -b / 2], [a * 0.15, -b * 0.16], [-a * 0.15, -b * 0.16]], 0.004, at(1, 0, 0, 0.002), '#76827e', lit),
    f.box([a, b, 0.004], at(2, 0, 0, 0), '#6c7773', lit),
    f.box([a * 0.26, b * 0.72, 0.004], at(2, -0.12, -0.1, 0.002), '#b9c4c0', lit),
    f.box([a * 0.09, b * 0.44, 0.004], at(2, 0.24, -0.24, 0.002), '#2f3634', lit),
    f.box([a * 0.08, b * 0.12, 0.004], at(2, 0.24, 0.06, 0.002), '#d9c9b8', lit),
    f.box([a, b, 0.004], at(3, 0, 0, 0), '#8c9a96', lit),
    f.box([a * 0.36, b * 0.12, 0.004], at(3, -0.27, 0.28, 0.002), '#4d5754', { ...lit, again: [...f.row(2, a * 0.54).again, ...f.row(3, 0, -b * 0.24).again] }),
  ]
}
/** What a desk with a motor in it has beside its size, and the desk with its top so high. */
const DESK: Parameters<typeof office>[4] = { top: true, tints: [{ name: 'Top', tone: OAK }, { name: 'Frame', tone: '#d6d8d9' }], elec: { cls: 'I', fuse: 5, watts: 200, sort: 'stationary', lead: { detachable: true } } }
const lifted = (up: number): Shape[] => [
  box([0.08, 0.03, 0.66], [-0.5, 0.021, 0], 't2', { r: 0.004, ...row(2, 1) }),
  rod(0.02, 0.012, [-0.5, 0.006, 0.29], RUBBER, four(1, -0.58)),
  box([0.09, 0.56, 0.06], [-0.5, 0.31, 0], 't2', row(2, 1)),
  box([0.075, up - 0.1, 0.045], [-0.5, up / 2 + 0.02, 0], 't2', row(2, 1)),
  box([1.09, 0.035, 0.08], [0, up - 0.046, 0], 't2'),
  box([0.06, 0.02, 0.6], [-0.5, up - 0.034, 0], 't2', row(2, 1)),
  box([1.4, 0.025, 0.7], [0, up - 0.0125, 0], 't1', { r: 0.003 }),
  // the box of the motor, and the buttons under the edge at the front
  box([0.3, 0.05, 0.1], [-0.15, up - 0.05, -0.12], '#2b2d31'),
  box([0.12, 0.018, 0.05], [0.5, up - 0.033, 0.32], '#2b2d31', { r: 0.003 }),
  box([0.05, 0.01, 0.004], [0.475, up - 0.033, 0.346], ON, { glow: 0.8 }),
  box([0.012, 0.01, 0.004], [0.52, up - 0.033, 0.346], LIGHT_GREY, row(2, 0.02)),
]
/** Part of a ring from above, for a screen that is bent round whoever sits at it: from one angle to another, so far out, so thick. */
const bent = (r: number, from: number, to: number, thick: number, n = 8): P2[] => [...arc(r, 270 + from, 270 + to, n, [0, 1]), ...arc(r + thick, 270 + to, 270 + from, n, [0, 1])]

// The face of each of them that things are put on: how far it is tipped back, and how far up and forward its foot is.
const front = face(0, 0, 0.0065) // monitor
const up = face(0, 0, 0) // one that is upright
const tipped = face(8, 0.1, 0.02) // all in one
const lid = face(17, 0.012, -0.094) // laptop
const beside = face(17, 0.125, -0.08) // laptop beside a monitor
const pane = face(38, 0.09, 0.115) // small printer
const out = face(78, 0.212, 0.1) // printers, where the paper comes out
const tray = face(90, 0.611, 0.27) // photocopier, where the paper comes out
const touch = face(60, 0.915, 0.415) // photocopier, its screen
const slope = face(45, 0.88, 0.2) // plotter
const flap = face(-24, 0.05, -0.19) // scanner
const chute = face(26, 0.13, -0.02) // scanner with a feeder
const tongue = face(76, 0.068, 0.178) // label printer
const pad = face(42, 0.022, 0.24) // 3D printer
const head = face(38.7, 0.76, 0.21) // large shredder
const top = face(26, 0.052, 0.0845) // laminator
const badge = face(36.9, 0.1, 0.15) // badge printer, its screen
const stamp = face(33.7, 0.09, 0.12) // franking machine
const sale = face(24, 0.135, 0.05) // till with a screen
const press = face(64.7, 0.115, 0.16) // till with buttons
const pay = face(60, 0.018, 0.086) // card machine
const cash = face(16.858, 0.93, 0.17) // screen of a cash machine
const ledge = face(71.565, 0.89, 0.29) // keys of a cash machine
const card = face(25, 0.92, -0.08) // where a card is held, at a checkout and an ordering kiosk
const buy = face(8, 1.2, -0.16) // self-service checkout
const sign = face(42, 1, 0.1) // sign-in screen
const lean = face(18, 0.012, 0.046) // tablet
const shown = face(0, 0.155, -0.0145) // camera recorder
const phone = face(63.6, 0.018, 0.105) // desk telephone
const hand = face(12, 0.024, 0.006) // cordless telephone
const sums = face(79.3, 0.0168, 0.13) // calculator
const tally = face(26.565, 0.05, -0.05) // its paper
const clock = face(7.595, 0.13, 0.05) // clocking-in machine
const tell = face(30.964, 0.125, 0.075) // cash counter
const dial = face(70.144, 0.05, 0.18) // fax machine
const feed = face(24, 0.108, -0.1) // fax machine, where a page goes in
const keys = face(67.782, 0.034, 0.172) // typewriter
const page = face(10, 0.13, -0.08) // typewriter, the page that is in it
const load = face(62, 0.21, -0.05) // folding machine, where the pile goes in
const menu = face(36.87, 0.17, 0.12) // folding machine, its buttons
const weigh = face(35, 0.012, 0.19) // scales

export const COMPUTERS: LibThing[] = [
  office('computer-set', 'Computer with screen, keyboard and mouse', 'pc desktop tower monitor work station office desk school', [0.8, 0.394, 0.47], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 150, sort: 'IT', lead: { detachable: true } } }, moved([-0.13, 0, 0.003], [
    box([0.24, 0.012, 0.2], [0, 0.006, -0.06], CASE, { r: 0.005 }),
    box([0.06, 0.24, 0.036], [0, 0.13, -0.09], CASE),
    ...moved([0, 0, -0.05], [flat(up, 0.54, 0.32, 0.15), ...works(0.54, 0.32, 0.15, -0.026, 1), ...working(up, 0.516, 0.29, 0.168)]),
    ...typing(0, 0.13),
    box([0.17, 0.37, 0.374], [0.445, 0.192, -0.007], DARK, { r: 0.006 }),
    ...sockets(0.15, 0.35, [0.445, 0.192, -0.194], 2),
    box([0.13, 0.014, 0.3], [0.445, 0.007, -0.01], BLACK),
    box([0.15, 0.35, 0.008], [0.445, 0.192, 0.182], BLACK),
    box([0.12, 0.006, 0.004], [0.445, 0.33, 0.187], GREY, row(2, 0, -0.03)),
    box([0.012, 0.012, 0.005], [0.5, 0.25, 0.187], '#7fc4e0', { glow: 1 }),
    box([0.1, 0.006, 0.005], [0.445, 0.12, 0.187], '#3f4349', row(3, 0, -0.022)),
  ])),
  office('computer-set-two', 'Computer with two screens, keyboard and mouse', 'pc desktop dual monitors work station office desk', [1.1, 0.354, 0.47], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 180, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.017], [
    box([0.22, 0.012, 0.19], [-0.28, 0.006, -0.06], CASE, { r: 0.005, ...row(2, 0.56) }),
    box([0.06, 0.24, 0.036], [-0.28, 0.13, -0.09], CASE, row(2, 0.56)),
    ...moved([-0.28, 0, -0.05], [flat(up, 0.54, 0.32, 0.15), ...works(0.54, 0.32, 0.15, -0.026, 1), ...working(up, 0.516, 0.29, 0.168)]),
    ...moved([0.28, 0, -0.05], [flat(up, 0.54, 0.32, 0.15), ...works(0.54, 0.32, 0.15, -0.026, 1), ...figures(up, 0.516, 0.29, 0.168)]),
    ...typing(-0.06, 0.13),
    // the computer itself, a small one that lies on the desk between the two
    box([0.18, 0.036, 0.18], [0, 0.018, -0.07], DARK, { r: 0.006 }),
    box([0.01, 0.01, 0.005], [0.06, 0.018, 0.0205], '#7fc4e0', { glow: 1 }),
  ])),
  office('computer-tower', 'Computer, tower', 'pc desktop base unit work station office school', [0.18, 0.419, 0.4], { elec: { cls: 'I', fuse: 5, watts: 120, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, 0.001], [
    box([0.14, 0.016, 0.34], [0, 0.008, 0], BLACK),
    box([0.18, 0.386, 0.4], [0, 0.207, -0.005], DARK, { r: 0.006 }),
    ...sockets(0.158, 0.364, [0, 0.207, -0.205]),
    box([0.16, 0.364, 0.008], [0, 0.207, 0.197], BLACK),
    box([0.13, 0.03, 0.005], [0, 0.35, 0.202], CHARCOAL),
    box([0.03, 0.005, 0.004], [0.04, 0.345, 0.206], GREY),
    rod(0.011, 0.006, [0.05, 0.3, 0.203], '#7fc4e0', { turn: [90, 0, 0], glow: 0.9 }),
    box([0.014, 0.006, 0.005], [-0.05, 0.3, 0.202], GREY, row(3, 0.022)),
    box([0.12, 0.007, 0.005], [0, 0.16, 0.202], '#3f4349', row(6, 0, -0.022)),
  ])),
  office('computer-gaming', 'Computer for games, lit up', 'gaming pc tower rgb lights desktop teenager bedroom fans', [0.234, 0.456, 0.49], { elec: { cls: 'I', fuse: 5, watts: 450, sort: 'IT', lead: { detachable: true } } }, moved([-0.006, 0, 0.004], [
    box([0.19, 0.02, 0.38], [0, 0.01, 0], BLACK),
    box([0.222, 0.47, 0.44], [0, 0.255, -0.006], '#1d1f22', { r: 0.008 }),
    ...sockets(0.196, 0.444, [0, 0.255, -0.226], 4, '#4a4f55'),
    // the fans at the front of it, and what is seen through its side
    ...[0.11, 0.255, 0.4].flatMap((y, i) => [
      rod(0.064, 0.012, [0, y, 0.215], ['#4f8fd0', '#8a5fc0', '#c14f9a'][i], { turn: [90, 0, 0], glow: 1 }),
      rod(0.05, 0.014, [0, y, 0.217], '#16171a', { turn: [90, 0, 0] }),
    ]),
    box([0.008, 0.4, 0.38], [0.111, 0.255, -0.01], '#22303c', { glow: 0.3 }),
    rod(0.05, 0.008, [0.117, 0.36, 0.03], '#4f8fd0', { turn: [0, 0, 90], glow: 1 }),
    rod(0.036, 0.01, [0.117, 0.36, 0.03], '#16171a', { turn: [0, 0, 90] }),
    box([0.008, 0.07, 0.24], [0.116, 0.2, -0.03], '#3a3f47'),
    box([0.008, 0.012, 0.22], [0.119, 0.24, -0.03], '#c14f9a', { glow: 1 }),
    box([0.008, 0.09, 0.012], [0.117, 0.36, -0.08], '#8a5fc0', { glow: 1, ...row(4, 0, 0, -0.022) }),
  ])),
  office('computer-small', 'Computer, small', 'mini pc box desktop thin client behind screen office shop', [0.18, 0.189, 0.05], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 40, sort: 'IT', lead: { detachable: true } } }, [
    box([0.14, 0.006, 0.14], [0, 0.003, 0], BLACK),
    box([0.18, 0.044, 0.18], [0, 0.027, -0.002], DARK, { r: 0.008 }),
    box([0.16, 0.004, 0.16], [0, 0.048, -0.002], BLACK, { r: 0.002 }),
    box([0.016, 0.007, 0.005], [-0.05, 0.026, 0.089], LIGHT_GREY, row(3, 0.026)),
    rod(0.008, 0.006, [0.065, 0.026, 0.09], '#7fc4e0', { turn: [90, 0, 0], glow: 0.9 }),
    ...plugged(0.15, [0, 0.026, -0.0925], 4),
  ]),
  office('computer-all-in-one', 'Computer, all in one', 'pc desktop screen keyboard mouse office school reception', [0.579, 0.334, 0.441], { stands: 'top', tints: [{ name: 'Case', tone: WHITE_GOODS }], elec: { cls: 'I', fuse: 5, watts: 90, sort: 'IT', lead: { detachable: true } } }, moved([-0.02, 0, -0.042], [
    box([0.27, 0.012, 0.19], [0, 0.006, -0.03], 't1', { r: 0.005 }),
    tipped.box([0.08, 0.218, 0.014], [0, 0.021, -0.05], STEEL),
    tipped.box([0.54, 0.33, 0.026], [0, 0.165, -0.013], 't1', { r: 0.008 }),
    tipped.box([0.53, 0.29, 0.004], [0, 0.178, 0], CASE),
    ...working(tipped, 0.512, 0.272, 0.042, 0, 0.004),
    // what the sound comes out of, and the camera that stands up out of the top
    tipped.box([0.53, 0.024, 0.006], [0, 0.017, 0], '#6d7379'),
    tipped.box([0.014, 0.005, 0.004], [0.24, 0.017, 0.003], ON, { glow: 1 }),
    tipped.box([0.09, 0.024, 0.016], [0, 0.334, -0.013], DARK, { r: 0.004 }),
    tipped.knob(0.006, 0.004, [0, 0.337, -0.004], '#8fb6cc', { glow: 0.5 }),
    // the works at the back of it, and what is plugged in there
    tipped.box([0.4, 0.2, 0.024], [0, 0.12, -0.036], LIGHT_GREY, { r: 0.008 }),
    tipped.box([0.24, 0.005, 0.004], [0, 0.19, -0.0475], '#0b0b0c', tipped.row(3, 0, -0.014)),
    tipped.box([0.13, 0.02, 0.004], [-0.115, 0.05, -0.0475], '#0c0d0e'),
    tipped.box([0.022, 0.012, 0.004], [-0.155, 0.05, -0.0495], '#a9b4bb', tipped.row(3, 0.04)),
    ...typing(0, 0.145),
  ])),
  office('laptop', 'Laptop', 'computer notebook portable keyboard screen desk office school', [0.34, 0.301, 0.217], { stands: 'top', tints: [{ name: 'Case', tone: STAINLESS }], elec: { cls: 'II', fuse: 3, watts: 65, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, 0.012], [
    box([0.34, 0.016, 0.235], [0, 0.008, 0.02], 't1', { r: 0.005 }),
    box([0.3, 0.004, 0.108], [0, 0.0155, -0.022], BLACK),
    box([0.292, 0.004, 0.015], [0, 0.0175, -0.064], CHARCOAL, row(5, 0, 0, 0.0208)),
    box([0.1, 0.003, 0.062], [0, 0.0165, 0.08], LIGHT_GREY),
    lid.box([0.34, 0.215, 0.008], [0, 0.1075, -0.004], 't1', { r: 0.003 }),
    ...working(lid, 0.318, 0.186, 0.018),
  ])),
  office('laptop-monitor', 'Laptop on a stand with a monitor', 'computer notebook screen keyboard mouse home working office desk second', [0.934, 0.354, 0.47], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 100, sort: 'IT', lead: { detachable: true } } }, moved([0.158, 0, -0.017], [
    box([0.24, 0.012, 0.2], [0, 0.006, -0.06], CASE, { r: 0.005 }),
    box([0.06, 0.24, 0.036], [0, 0.13, -0.09], CASE),
    ...moved([0, 0, -0.05], [flat(up, 0.54, 0.32, 0.15), ...works(0.54, 0.32, 0.15, -0.026, 2), ...working(up, 0.516, 0.29, 0.168)]),
    ...typing(0, 0.13),
    // the laptop, up on a stand of bent metal
    ...moved([-0.46, 0, 0], [
      side([[-0.11, 0], [0.09, 0], [0.09, 0.006], [-0.1, 0.006], [-0.1, 0.1], [0.12, 0.106], [0.12, 0.112], [-0.106, 0.106]], 0.24, 0, STAINLESS),
      box([0.33, 0.016, 0.225], [0, 0.12, 0.01], STAINLESS, { r: 0.005 }),
      box([0.282, 0.004, 0.026], [0, 0.129, -0.054], CHARCOAL, row(3, 0, 0, 0.034)),
      beside.box([0.33, 0.208, 0.008], [0, 0.104, -0.004], STAINLESS, { r: 0.003 }),
      ...figures(beside, 0.308, 0.18, 0.017),
    ]),
  ])),
  office('monitors-two', 'Two monitors on an arm', 'dual screens double display bracket clamp computer desk office trading', [1.106, 0.161, 0.53], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 80, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, 0.07], [
    box([0.11, 0.016, 0.1], [0, 0.008, -0.1], CASE, { r: 0.004 }),
    rod(0.018, 0.4, [0, 0.21, -0.11], '#3a3d42'),
    rod(0.026, 0.05, [0, 0.36, -0.11], BLACK),
    bar(0.013, [0, 0.36, -0.11], [-0.27, 0.36, -0.045], '#3a3d42'),
    bar(0.013, [0, 0.36, -0.11], [0.27, 0.36, -0.045], '#3a3d42'),
    box([0.1, 0.1, 0.01], [-0.276, 0.36, -0.047], '#5b6067', row(2, 0.552)),
    ...moved([-0.278, 0.2, 0.002], [flat(up, 0.55, 0.33, 0), ...works(0.55, 0.33, 0, -0.026), ...working(up, 0.528, 0.302, 0.017)]),
    ...moved([0.278, 0.2, 0.002], [flat(up, 0.55, 0.33, 0), ...works(0.55, 0.33, 0, -0.026), ...figures(up, 0.528, 0.302, 0.017)]),
  ])),
  screen('monitor-curved', 'Monitor, wide and curved', 'computer ultrawide display screen gaming desk office 34 inch', [0.814, 0.18, 0.46], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 60, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.03], [
    slab([[-0.17, 0.12], [-0.02, -0.06], [0.02, -0.06], [0.17, 0.12], [0.14, 0.12], [0, 0], [-0.14, 0.12]], 0.012, 0.006, '#3a3d42'),
    box([0.05, 0.26, 0.04], [0, 0.135, -0.035], '#3a3d42'),
    slab(bent(0.99, -23.5, 23.5, 0.03), 0.35, 0.285, CASE),
    box([0.34, 0.17, 0.045], [0, 0.29, -0.0205], '#2b2d31', { r: 0.008 }),
    box([0.24, 0.005, 0.004], [0, 0.35, -0.0425], '#0b0b0c', row(2, 0, -0.014)),
    slab(bent(0.985, -23, 23, 0.008), 0.33, 0.287, '#274a68', { glow: 0.7 }),
    slab(bent(0.982, -21.2, -8, 0.006, 3), 0.25, 0.297, '#6f97b5', { glow: 0.6 }),
    slab(bent(0.982, -6.5, 8, 0.006, 4), 0.25, 0.297, '#e9edf0', { glow: 0.5 }),
    slab(bent(0.979, -5, 6.5, 0.006, 2), 0.014, 0.385, '#8fa3b3', { glow: 0.4, ...row(4, 0, -0.048) }),
    slab(bent(0.982, 9.5, 21, 0.006, 3), 0.25, 0.297, '#22303c', { glow: 0.6 }),
    slab(bent(0.979, 11, 19.5, 0.006, 3), 0.05, 0.36, '#d08a4a', { glow: 0.6, ...row(3, 0, -0.07) }),
    slab(bent(0.982, -22.8, 22.8, 0.006, 6), 0.02, 0.135, '#16293b', { glow: 0.5 }),
  ])),
  monitor(27, 0.62, 0.36, 45),
  monitor(32, 0.72, 0.42, 60),

  // what stands in a cupboard and is never looked at
  office('server-tower', 'Server, tower', 'computer small business office network file storage', [0.25, 0.583, 0.458], { elec: { cls: 'I', fuse: 5, watts: 300, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.006], [
    box([0.05, 0.022, 0.06], [-0.1, 0.011, 0.23], BLACK, four(0.2, -0.46)),
    box([0.2, 0.436, 0.56], [0, 0.24, 0], DARK, { r: 0.005 }),
    ...sockets(0.18, 0.416, [0, 0.24, -0.28], 2),
    box([0.188, 0.424, 0.012], [0, 0.24, 0.282], BLACK),
    box([0.082, 0.038, 0.01], [-0.044, 0.075, 0.289], '#6b7177', { again: [{ n: 2, by: [0.088, 0, 0] }, { n: 4, by: [0, 0.045, 0] }] }),
    box([0.02, 0.006, 0.004], [-0.066, 0.075, 0.2945], ON, { glow: 0.9, again: [{ n: 2, by: [0.088, 0, 0] }, { n: 4, by: [0, 0.045, 0] }] }),
    box([0.15, 0.03, 0.006], [0, 0.35, 0.29], CHARCOAL),
    box([0.15, 0.006, 0.006], [0, 0.29, 0.29], '#3f4349', row(3, 0, 0.013)),
    rod(0.012, 0.008, [0.06, 0.405, 0.289], '#7fc4e0', { turn: [90, 0, 0], glow: 0.9 }),
    box([0.018, 0.007, 0.005], [-0.06, 0.405, 0.289], GREY, row(2, 0.026)),
  ])),
  office('ups-small', 'UPS, small', 'uninterruptible power supply battery backup cut computer router alarm office', [0.1, 0.293, 0.17], { elec: { cls: 'I', fuse: 5, watts: 200, sort: 'IT', lead: { detachable: true } } }, [
    box([0.1, 0.17, 0.28], [0, 0.085, -0.002], DARK, { r: 0.014 }),
    box([0.078, 0.146, 0.008], [0, 0.085, 0.138], BLACK),
    rod(0.018, 0.006, [0, 0.13, 0.1415], ON, { turn: [90, 0, 0], glow: 0.9 }),
    rod(0.012, 0.008, [0, 0.13, 0.142], BLACK, { turn: [90, 0, 0] }),
    box([0.008, 0.008, 0.004], [-0.02, 0.095, 0.143], '#f0b64a', { glow: 0.7, ...row(3, 0.02) }),
    box([0.056, 0.007, 0.004], [0, 0.03, 0.143], '#3f4349', row(4, 0, 0.013)),
    // the back of it: what is plugged into it, and under that where its own lead goes in
    box([0.072, 0.142, 0.004], [0, 0.085, -0.143], '#5a6066'),
    box([0.028, 0.021, 0.004], [-0.019, 0.083, -0.145], BLACK, { again: [...row(2, 0.038).again, ...row(3, 0, 0.029).again] }),
    box([0.03, 0.024, 0.004], [0.018, 0.034, -0.145], '#c3c8cc'),
    rod(0.007, 0.004, [-0.02, 0.034, -0.145], RED, { turn: [90, 0, 0] }),
  ]),
  office('ups-large', 'UPS, large', 'uninterruptible power supply battery backup cut server room comms rack', [0.2, 0.469, 0.44], { elec: { cls: 'I', fuse: 13, watts: 1000, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.004], [
    rod(0.022, 0.03, [-0.075, 0.022, 0.17], RUBBER, { turn: [0, 0, 90], ...four(0.15, -0.34) }),
    box([0.2, 0.4, 0.45], [0, 0.24, 0], DARK, { r: 0.006 }),
    box([0.184, 0.384, 0.012], [0, 0.24, 0.227], BLACK),
    box([0.11, 0.055, 0.006], [0, 0.38, 0.233], '#7fb3c9', { glow: 0.8 }),
    box([0.07, 0.01, 0.004], [-0.01, 0.392, 0.2365], '#1f3a4a'),
    box([0.012, 0.022, 0.004], [-0.036, 0.372, 0.2365], '#1f3a4a', row(5, 0.016)),
    box([0.024, 0.014, 0.006], [-0.036, 0.325, 0.233], GREY, row(3, 0.036)),
    box([0.15, 0.012, 0.006], [0, 0.09, 0.233], '#3f4349', row(6, 0, 0.034)),
    box([0.17, 0.36, 0.004], [0, 0.24, -0.226], '#5a6066'),
    rod(0.036, 0.004, [-0.04, 0.37, -0.228], '#1c1d20', { turn: [90, 0, 0], ...row(2, 0.08) }),
    box([0.036, 0.026, 0.004], [-0.032, 0.168, -0.228], BLACK, { again: [...row(2, 0.064).again, ...row(4, 0, 0.04).again] }),
    box([0.036, 0.028, 0.004], [0.045, 0.1, -0.228], '#c3c8cc'),
    box([0.05, 0.034, 0.004], [-0.045, 0.1, -0.228], '#2b2d31'),
  ])),
  office('network-switch-24', 'Network switch, 24 ports', 'ethernet data hub server rack cabinet comms ways', [0.44, 0.259, 0.052], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 40, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, 0.003], [
    box([0.36, 0.008, 0.18], [0, 0.004, 0], BLACK),
    box([0.44, 0.044, 0.25], [0, 0.03, -0.005], '#5b6670', { r: 0.003 }),
    box([0.43, 0.036, 0.008], [0, 0.03, 0.12], DARK),
    // each is one over another, with a line between the two
    box([0.0145, 0.026, 0.004], [-0.196, 0.028, 0.1235], '#0c0d0e', { again: [{ n: 6, by: [0.018, 0, 0] }, { n: 2, by: [0.124, 0, 0] }] }),
    box([0.109, 0.002, 0.006], [-0.151, 0.028, 0.1235], GREY, row(2, 0.124)),
    box([0.109, 0.003, 0.005], [-0.151, 0.0445, 0.1235], ON, { glow: 0.9, ...row(2, 0.124) }),
    box([0.018, 0.013, 0.005], [0.084, 0.028, 0.1235], CHROME, row(4, 0.024)),
    box([0.007, 0.007, 0.005], [0.19, 0.028, 0.1235], ON, { glow: 1 }),
    box([0.034, 0.026, 0.004], [-0.17, 0.03, -0.13], '#0c0d0e'),
    box([0.2, 0.004, 0.004], [0.08, 0.02, -0.13], '#2f363c', row(3, 0, 0.01)),
  ])),
  office('network-switch-8', 'Network switch, 8 ports', 'ethernet data hub desktop small home office ways', [0.2, 0.106, 0.03], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 5, sort: 'IT' } }, [
    box([0.2, 0.03, 0.1], [0, 0.015, -0.002], '#3b4a5c', { r: 0.003 }),
    box([0.17, 0.018, 0.005], [-0.005, 0.013, 0.047], CHROME),
    box([0.0155, 0.013, 0.004], [-0.0785, 0.013, 0.05], '#0c0d0e', row(8, 0.021)),
    box([0.15, 0.003, 0.004], [-0.005, 0.0255, 0.047], ON, { glow: 0.9 }),
    rod(0.006, 0.004, [-0.08, 0.014, -0.052], '#0c0d0e', { turn: [90, 0, 0] }),
  ]),
  office('broadband-router', 'Broadband router', 'internet hub wifi wireless modem home phone line', [0.22, 0.08, 0.17], { stands: 'top', tints: [{ name: 'Case', tone: WHITE }], elec: { cls: 'II', fuse: 3, watts: 12, sort: 'IT' } }, moved([0, 0, -0.005], [
    slab([[-0.07, -0.035], [0.07, -0.035], [0.085, 0], [0.07, 0.045], [-0.07, 0.045], [-0.085, 0]], 0.012, 0.006, CHARCOAL),
    face(0, 0.01, 0).cut([[-0.09, 0], [0.09, 0], ...arc(0.03, 0, 90, 3, [0.08, 0.13]), ...arc(0.03, 90, 180, 3, [-0.08, 0.13])], 0.04, [0, 0, 0], 't1'),
    box([0.13, 0.005, 0.004], [0, 0.05, 0.0205], '#6fb7e8', { glow: 1 }),
    box([0.012, 0.012, 0.004], [-0.036, 0.075, 0.0205], '#9fb3bd', row(4, 0.024)),
    ...plugged(0.12, [0, 0.034, -0.021], 5, YELLOW),
  ])),
  office('router-aerials', 'Router with aerials', 'wifi wireless internet broadband hub antenna modem home gaming', [0.26, 0.172, 0.196], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 15, sort: 'IT' } }, moved([0, -0.004, 0.003], [
    slab([[-0.1, -0.075], [0.1, -0.075], [0.13, -0.02], [0.11, 0.08], [-0.11, 0.08], [-0.13, -0.02]], 0.026, 0.017, BLACK),
    slab([[-0.07, -0.05], [0.07, -0.05], [0.09, -0.01], [0.075, 0.05], [-0.075, 0.05], [-0.09, -0.01]], 0.006, 0.032, CHARCOAL),
    box([0.007, 0.005, 0.004], [-0.054, 0.02, 0.081], '#6fb7e8', { glow: 1, ...row(7, 0.018) }),
    ...[-0.09, -0.032, 0.032, 0.09].flatMap((x) => [rod(0.007, 0.03, [x, 0.024, -0.082], CHARCOAL), box([0.017, 0.165, 0.009], [x * 1.13, 0.117, -0.084], BLACK, { r: 0.003, turn: [0, 0, x * -90] })]),
    box([0.012, 0.011, 0.004], [-0.059, 0.017, -0.076], '#a9b4bb', { again: [{ n: 3, by: [0.02, 0, 0] }, { n: 2, by: [0.078, 0, 0] }] }),
  ])),
  office('mesh-point', 'Wi-Fi point, small', 'wireless mesh booster extender repeater internet home router', [0.104, 0.104, 0.13], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 8, sort: 'IT' } }, [
    rod(0.046, 0.006, [0, 0.003, 0], CHARCOAL),
    rod(0.049, 0.006, [0, 0.009, 0], '#6fb7e8', { glow: 1 }),
    lathe([[0, 0.012], [0.05, 0.012], [0.052, 0.02], [0.052, 0.105], [0.046, 0.12], [0.03, 0.128], [0, 0.13]], WHITE),
  ]),
  office('network-drive', 'Network drive, two bays', 'nas storage backup server files hard disk photos home office', [0.17, 0.238, 0.169], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 25, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.001], [
    box([0.14, 0.008, 0.18], [0, 0.004, 0], RUBBER),
    box([0.17, 0.162, 0.22], [0, 0.088, -0.003], DARK, { r: 0.006 }),
    box([0.156, 0.148, 0.006], [0, 0.088, 0.108], BLACK),
    box([0.05, 0.12, 0.01], [-0.044, 0.088, 0.112], CHARCOAL, row(2, 0.056)),
    box([0.012, 0.09, 0.005], [-0.058, 0.088, 0.1175], GREY, row(2, 0.056)),
    box([0.006, 0.006, 0.005], [0.057, 0.138, 0.112], ON, { glow: 1, ...row(3, 0, -0.016) }),
    rod(0.009, 0.006, [0.057, 0.045, 0.112], '#7fc4e0', { turn: [90, 0, 0], glow: 0.9 }),
    // the fan at the back
    rod(0.056, 0.004, [0, 0.1, -0.114], BLACK, { turn: [90, 0, 0] }),
    rod(0.018, 0.004, [0, 0.1, -0.116], GREY, { turn: [90, 0, 0] }),
    ...plugged(0.12, [0, 0.028, -0.114], 3),
  ])),
  // what prints
  office('printer-small', 'Printer, small', 'inkjet scanner copier all in one home office photo colour', [0.44, 0.41, 0.179], { stands: 'top', tints: [{ name: 'Case', tone: WHITE_GOODS }], elec: { cls: 'II', fuse: 3, watts: 15, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.005], [
    box([0.44, 0.124, 0.3], [0, 0.07, -0.05], 't1', { r: 0.012 }),
    box([0.4, 0.008, 0.26], [0, 0.004, -0.05], BLACK),
    box([0.42, 0.012, 0.28], [0, 0.136, -0.05], CHARCOAL),
    box([0.436, 0.038, 0.296], [0, 0.16, -0.05], 't1', { r: 0.01 }),
    box([0.28, 0.056, 0.006], [0.04, 0.052, 0.1], BLACK),
    box([0.25, 0.006, 0.13], [0.04, 0.026, 0.145], CHARCOAL),
    ...sheet(face(88, 0.031, 0.205), 0.21, 0.14, 0.04, 0),
    pane.box([0.1, 0.056, 0.012], [-0.155, 0.03, 0], BLACK, { r: 0.004 }),
    pane.box([0.055, 0.036, 0.004], [-0.168, 0.031, 0.007], '#4f8fb8', { glow: 0.8 }),
    pane.box([0.01, 0.01, 0.004], [-0.124, 0.021, 0.007], ON, { glow: 0.7, ...pane.row(2, 0, 0.02) }),
  ])),
  office('printer-laser', 'Printer, laser', 'office black and white mono toner desk', [0.398, 0.387, 0.29], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 450, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, 0.006], [
    box([0.36, 0.012, 0.34], [0, 0.006, -0.005], BLACK),
    side([[0.18, 0.01], [0.18, 0.2], [0.165, 0.232], [0.09, 0.232], [-0.06, 0.2], [-0.07, 0.29], [-0.2, 0.29], [-0.2, 0.01]], 0.29, 0, WHITE_GOODS),
    side([[0.183, 0.01], [0.183, 0.23], [0.16, 0.262], [-0.06, 0.262], [-0.075, 0.286], [-0.197, 0.286], [-0.197, 0.01]], 0.056, -0.171, WHITE_GOODS, row(2, 0.342)),
    box([0.28, 0.066, 0.012], [0, 0.056, 0.179], LIGHT_GREY),
    box([0.1, 0.018, 0.006], [0, 0.074, 0.184], CHARCOAL),
    box([0.28, 0.07, 0.008], [0, 0.15, 0.18], '#dcdfe1'),
    box([0.2, 0.006, 0.005], [0, 0.1765, 0.183], CHARCOAL),
    ...sheet(out, 0.21, 0.19, 0.006, 0),
    box([0.034, 0.006, 0.1], [0.171, 0.264, 0.06], CHARCOAL),
    box([0.022, 0.004, 0.03], [0.171, 0.2675, 0.08], '#8fd0b0', { glow: 0.7 }),
    box([0.012, 0.004, 0.012], [0.171, 0.2675, 0.045], ON, { glow: 0.8, ...row(2, 0, 0, -0.018) }),
  ])),
  office('photocopier', 'Photocopier', 'printer scanner copier office colour multifunction a3 school floor standing', [0.6, 0.758, 1.067], { solid: true, elec: { cls: 'I', fuse: 13, watts: 1200, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.039], [
    box([0.03, 0.056, 0.05], [-0.23, 0.028, 0.22], RUBBER, { r: 0.012, ...four(0.46, -0.46) }),
    box([0.58, 0.55, 0.62], [0, 0.325, -0.01], WHITE_GOODS, { r: 0.006 }),
    box([0.54, 0.1, 0.012], [0, 0.112, 0.304], '#dcdfe1', row(3, 0, 0.114)),
    box([0.2, 0.02, 0.008], [0, 0.145, 0.308], CHARCOAL, row(3, 0, 0.114)),
    box([0.54, 0.116, 0.012], [0, 0.474, 0.304], WHITE_GOODS),
    // where the copies come out, open at the front
    box([0.58, 0.262, 0.2], [0, 0.73, -0.22], WHITE_GOODS),
    box([0.09, 0.262, 0.42], [-0.245, 0.73, 0.085], WHITE_GOODS),
    box([0.482, 0.01, 0.4], [0.045, 0.604, 0.08], '#4a4f55'),
    ...sheet(tray, 0.3, 0.3, 0.02, 0.05),
    box([0.6, 0.075, 0.64], [0, 0.898, -0.02], WHITE_GOODS, { r: 0.008 }),
    box([0.586, 0.012, 0.6], [0, 0.941, -0.03], CHARCOAL),
    box([0.58, 0.05, 0.6], [0, 0.97, -0.03], WHITE_GOODS, { r: 0.008 }),
    // what is fed in from the top
    box([0.34, 0.075, 0.34], [-0.11, 1.03, -0.15], WHITE_GOODS, { r: 0.012 }),
    ...sheet(face(82, 1.03, 0.2), 0.27, 0.22, 0, -0.11),
    touch.box([0.25, 0.17, 0.022], [0.13, 0.085, 0], CHARCOAL, { r: 0.004 }),
    touch.box([0.21, 0.125, 0.004], [0.13, 0.09, 0.012], '#2d5f80', { glow: 0.8 }),
    ...['#6fb58a', '#e0a34d', '#8fc0de'].map((tone, i) => touch.box([0.055, 0.04, 0.004], [0.065 + i * 0.065, 0.12, 0.015], tone, { glow: 0.8 })),
    ...['#8fc0de', '#8fc0de', '#d77f6a'].map((tone, i) => touch.box([0.055, 0.04, 0.004], [0.065 + i * 0.065, 0.07, 0.015], tone, { glow: 0.8 })),
  ])),
  office('plotter', 'Plotter', 'large format printer plans drawings posters architect a1 a0 roll wide', [1.3, 0.66, 1.03], { elec: { cls: 'I', fuse: 5, watts: 120, sort: 'IT', lead: { detachable: true } } }, [
    box([0.05, 0.05, 0.66], [-0.5, 0.068, 0], CHARCOAL, row(2, 1)),
    rod(0.022, 0.03, [-0.5, 0.022, 0.29], RUBBER, { turn: [0, 0, 90], ...four(1, -0.58) }),
    box([0.05, 0.64, 0.09], [-0.5, 0.41, -0.06], CHARCOAL, row(2, 1)),
    box([0.96, 0.05, 0.03], [0, 0.3, -0.06], CHARCOAL),
    side([[-0.2, 0.72], [0.15, 0.72], [0.2, 0.77], [0.2, 0.88], [0.07, 1.01], [-0.2, 1.01]], 1.12, 0, WHITE_GOODS),
    side([[-0.215, 0.7], [0.16, 0.7], [0.218, 0.76], [0.218, 0.892], [0.08, 1.03], [-0.215, 1.03]], 0.1, -0.6, '#4a4f55', row(2, 1.2)),
    slope.box([1.04, 0.13, 0.008], [0, 0.09, 0.002], '#33404a'),
    slope.box([0.07, 0.05, 0.006], [0.6, 0.12, 0.022], '#7fc4e0', { glow: 0.8 }),
    slope.box([0.02, 0.02, 0.006], [0.582, 0.066, 0.022], ON, { glow: 0.7, ...row(2, 0.036) }),
    // the roll at the back, and a drawing on its way out
    rod(0.055, 1.02, [0, 0.9, -0.25], PAPER, { turn: [0, 0, 90] }),
    rod(0.068, 0.014, [-0.517, 0.9, -0.25], BLACK, { turn: [0, 0, 90], ...row(2, 1.034) }),
    side([[0.19, 0.806], [0.226, 0.8], [0.24, 0.77], [0.244, 0.4], [0.2, 0.2], [0.194, 0.201], [0.238, 0.4], [0.234, 0.768], [0.223, 0.794], [0.19, 0.8]], 0.9, 0, PAPER),
    cut([[-0.32, 0], [0.32, 0], [0.32, 0.24], [-0.32, 0.24], [-0.32, 0.012], [-0.31, 0.012], [-0.31, 0.23], [0.31, 0.23], [0.31, 0.01], [-0.32, 0.01]], 0.004, [0, 0.46, 0.2435], '#35618f'),
    box([0.008, 0.14, 0.004], [-0.1, 0.6, 0.2435], '#35618f', row(2, 0.24, -0.06)),
    box([0.24, 0.008, 0.004], [0.02, 0.585, 0.2435], '#35618f'),
    // the cloth that it drops into
    side([[-0.07, 0.29], [0.06, 0.13], [0.2, 0.13], [0.3, 0.27], [0.294, 0.275], [0.196, 0.138], [0.065, 0.138], [-0.063, 0.294]], 0.95, 0, '#565c62'),
  ]),
  office('scanner', 'Scanner, flat', 'document photo copy picture desk office home', [0.29, 0.444, 0.407], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 15, sort: 'IT' } }, moved([0, 0, -0.002], [
    box([0.24, 0.006, 0.38], [0, 0.003, 0], BLACK),
    box([0.29, 0.046, 0.44], [0, 0.028, 0], CHARCOAL, { r: 0.006 }),
    box([0.24, 0.004, 0.33], [0, 0.0505, 0.01], '#8fa9b4'),
    box([0.15, 0.003, 0.2], [-0.03, 0.053, 0.05], PAPER),
    box([0.13, 0.003, 0.12], [-0.03, 0.0555, 0.025], '#5b8f8a'),
    box([0.13, 0.003, 0.03], [-0.03, 0.0558, 0.105], '#d8a95b'),
    box([0.018, 0.008, 0.006], [0.05, 0.034, 0.221], '#6fb7e8', { glow: 0.7, ...row(4, 0.024) }),
    flap.box([0.28, 0.392, 0.018], [0, 0.189, -0.009], CHARCOAL, { r: 0.005 }),
    flap.box([0.24, 0.33, 0.006], [0, 0.19, 0.001], WHITE),
  ])),
  office('scanner-sheets', 'Scanner, with a sheet feeder', 'document pile pages fast desk office paperwork', [0.3, 0.309, 0.31], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 20, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.046], [
    side([[-0.09, 0], [0.07, 0], [0.075, 0.03], [0.04, 0.13], [-0.005, 0.165], [-0.06, 0.165], [-0.09, 0.14]], 0.3, 0, WHITE_GOODS),
    chute.box([0.25, 0.16, 0.008], [0, 0.08, -0.006], CHARCOAL),
    ...sheet(chute, 0.21, 0.19, 0.01, 0),
    side([[0.0735, 0.03], [0.085, 0.034], [0.048, 0.137], [0.0385, 0.13]], 0.24, 0, CHARCOAL),
    ...sheet(face(88, 0.0085, 0.2), 0.21, 0.14, 0, 0, 3),
    box([0.24, 0.006, 0.13], [0, 0.003, 0.135], CHARCOAL),
    face(20, 0.05, 0.078).box([0.016, 0.016, 0.004], [0.132, 0.02, -0.008], '#6fb7e8', { glow: 0.8 }),
  ])),
  office('label-printer', 'Label printer', 'barcode thermal parcel postage warehouse shop stickers', [0.202, 0.328, 0.18], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 60, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.014], [
    box([0.18, 0.006, 0.2], [0, 0.003, -0.03], BLACK),
    box([0.2, 0.08, 0.24], [0, 0.044, -0.03], CHARCOAL, { r: 0.008 }),
    box([0.2, 0.1, 0.24], [0, 0.13, -0.03], '#6b7177', { r: 0.034 }),
    box([0.202, 0.03, 0.12], [0, 0.128, -0.04], '#33404a'),
    box([0.13, 0.02, 0.006], [0, 0.082, 0.09], BLACK),
    tongue.box([0.104, 0.09, 0.003], [0, 0.045, 0], PAPER),
    tongue.box([0.004, 0.034, 0.003], [-0.034, 0.03, 0.003], '#1b1c1e', tongue.row(5, 0.009)),
    tongue.box([0.009, 0.034, 0.003], [0.018, 0.03, 0.003], '#1b1c1e', tongue.row(2, 0.015)),
    tongue.box([0.08, 0.007, 0.003], [0, 0.064, 0.003], '#8a9197'),
    box([0.012, 0.012, 0.005], [0.074, 0.05, 0.09], ON, { glow: 0.9 }),
  ])),
  office('printer-3d', '3D printer', 'three dimensional maker workshop school plastic filament model', [0.456, 0.435, 0.5], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 250, sort: 'IT', lead: { detachable: true } } }, moved([0.002, 0, -0.027], [
    box([0.36, 0.014, 0.34], [-0.03, 0.007, 0], BLACK),
    box([0.4, 0.056, 0.38], [-0.03, 0.042, 0], CHARCOAL, { r: 0.006 }),
    box([0.1, 0.03, 0.12], [-0.03, 0.083, 0.02], STEEL),
    box([0.25, 0.01, 0.25], [-0.03, 0.102, 0.02], '#46525c'),
    box([0.026, 0.41, 0.04], [-0.205, 0.273, -0.06], BLACK, row(2, 0.35)),
    box([0.376, 0.03, 0.042], [-0.03, 0.485, -0.06], BLACK),
    // what is being made, and what it is made with
    lathe([[0, 0.107], [0.036, 0.107], [0.052, 0.15], [0.03, 0.2], [0.034, 0.222], [0.03, 0.222], [0.026, 0.2], [0, 0.18]], ORANGE, { at: [-0.03, 0, 0.02] }),
    box([0.36, 0.026, 0.026], [-0.03, 0.27, -0.028], STEEL),
    box([0.062, 0.076, 0.05], [-0.002, 0.274, 0.008], BLACK, { r: 0.004 }),
    box([0.04, 0.04, 0.006], [-0.002, 0.28, 0.034], '#6b7177'),
    rod(0.004, 0.018, [-0.002, 0.229, 0.018], BRASS, { top: 0.008 }),
    rod(0.02, 0.05, [0.17, 0.38, -0.06], CHARCOAL, { turn: [0, 0, 90] }),
    rod(0.075, 0.04, [0.2, 0.38, -0.06], ORANGE, { turn: [0, 0, 90] }),
    rod(0.092, 0.006, [0.178, 0.38, -0.06], '#565c62', { turn: [0, 0, 90], ...row(2, 0.045) }),
    box([0.05, 0.02, 0.05], [0.08, 0.032, 0.2], CHARCOAL),
    pad.box([0.11, 0.066, 0.012], [0.08, 0.03, 0], BLACK, { r: 0.003 }),
    pad.box([0.09, 0.048, 0.004], [0.08, 0.031, 0.007], '#4f8fb8', { glow: 0.8 }),
  ])),
  office('typewriter', 'Typewriter, electric', 'typing keys carriage ribbon letters office secretary retro', [0.432, 0.35, 0.327], { stands: 'top', above: drawn(-0.005, [patch(0.42, 0.35, 0, 0.005), keys.above(0.36, 0.128, 0, 0.076), ...keys.keys(0.33, 0.019, 0, 0.046, [1, 0], [4, 0.025]), keys.above(0.18, 0.016, 0, 0.0225), patch(0.3, 0.036, 0, -0.022), patch(0.37, 0.04, 0, -0.06), patch(0.024, 0.052, -0.204, -0.06), patch(0.024, 0.052, 0.204, -0.06), patch(0.21, 0.037, 0, -0.098)]), tints: [{ name: 'Case', tone: '#b9b3a0' }], elec: { cls: 'II', fuse: 3, watts: 40, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.005], [
    box([0.4, 0.006, 0.32], [0, 0.003, 0], BLACK),
    side([[-0.17, 0.004], [0.17, 0.004], [0.18, 0.012], [0.172, 0.034], [0.03, 0.092], [0, 0.118], [-0.15, 0.122], [-0.17, 0.1]], 0.42, 0, 't1'),
    keys.box([0.36, 0.128, 0.004], [0, 0.076, 0.001], CHARCOAL),
    keys.box([0.33, 0.019, 0.009], [0, 0.121, 0.005], '#ece8da', keys.row(4, 0, -0.025)),
    keys.box([0.004, 0.102, 0.013], [-0.135, 0.0835, 0.006], CHARCOAL, keys.row(10, 0.03)),
    keys.box([0.18, 0.016, 0.009], [0, 0.0225, 0.005], '#ece8da'),
    // where the type strikes, the roller with its two knobs, and a letter half written
    box([0.3, 0.006, 0.036], [0, 0.119, -0.022], CHARCOAL),
    rod(0.02, 0.37, [0, 0.134, -0.06], BLACK, { turn: [0, 0, 90] }),
    rod(0.026, 0.024, [-0.204, 0.134, -0.06], CHARCOAL, { turn: [0, 0, 90], ...row(2, 0.408) }),
    page.box([0.27, 0.05, 0.005], [0, 0.02, -0.0035], '#8a9197'),
    page.box([0.21, 0.2, 0.003], [0, 0.1, 0], PAPER),
    page.box([0.09, 0.007, 0.003], [-0.03, 0.178, 0.003], '#6b7177'),
    page.box([0.16, 0.006, 0.003], [0, 0.15, 0.003], '#9aa3aa', page.row(6, 0, -0.018)),
  ])),
  office('shredder-small', 'Shredder, small', 'paper cross cut home office waste bin documents', [0.34, 0.233, 0.48], { elec: { cls: 'II', fuse: 3, watts: 200, sort: 'portable' } }, moved([0, 0, -0.002], [
    side([[-0.085, 0], [0.085, 0], [0.104, 0.29], [-0.104, 0.29]], 0.3, 0, '#565c62'),
    face(-3.7, 0.05, 0.0895).box([0.18, 0.17, 0.005], [0, 0.09, 0.001], '#2f3438', { r: 0.002 }),
    face(-3.7, 0.05, 0.0895).box([0.16, 0.07, 0.004], [0, 0.048, 0.004], '#d6d8d6'),
    box([0.34, 0.105, 0.23], [0, 0.343, 0], BLACK, { r: 0.018 }),
    box([0.25, 0.006, 0.05], [0, 0.396, 0.01], CHARCOAL),
    box([0.21, 0.09, 0.003], [0, 0.435, 0.01], PAPER),
    box([0.15, 0.004, 0.005], [0, 0.42, 0.012], '#9aa3aa', row(3, 0, 0.018)),
    box([0.05, 0.007, 0.02], [0.115, 0.398, 0.075], LIGHT_GREY),
    box([0.012, 0.012, 0.005], [0.12, 0.35, 0.1155], ON, { glow: 1 }),
  ])),
  office('shredder-large', 'Shredder, large', 'paper office cross cut waste cabinet documents confidential heavy standing floor', [0.5, 0.425, 0.922], { elec: { cls: 'I', fuse: 13, watts: 900, sort: 'stationary', lead: { detachable: true } } }, moved([0, 0, 0.002], [
    rod(0.03, 0.026, [-0.19, 0.03, 0.15], RUBBER, { turn: [0, 0, 90], ...four(0.38, -0.3) }),
    box([0.48, 0.6, 0.4], [0, 0.36, -0.01], '#d3d7da', { r: 0.004 }),
    box([0.43, 0.54, 0.012], [0, 0.36, 0.195], WHITE_GOODS),
    box([0.02, 0.12, 0.014], [0.18, 0.44, 0.204], CHARCOAL),
    box([0.19, 0.19, 0.005], [-0.06, 0.38, 0.202], '#33404a'),
    box([0.17, 0.08, 0.004], [-0.06, 0.335, 0.2045], '#d6d8d6'),
    side([[-0.214, 0.655], [0.21, 0.655], [0.21, 0.76], [0.13, 0.86], [-0.214, 0.86]], 0.5, 0, '#4a4f55'),
    box([0.36, 0.006, 0.12], [0, 0.861, -0.05], BLACK),
    box([0.297, 0.07, 0.003], [0, 0.887, -0.05], PAPER, { turn: [-12, 0, 0] }),
    head.box([0.16, 0.05, 0.006], [0.13, 0.066, 0.001], BLACK),
    head.box([0.022, 0.022, 0.005], [0.08, 0.066, 0.005], ON, { glow: 0.9, r: 0.004 }),
    head.box([0.022, 0.022, 0.005], [0.115, 0.066, 0.005], '#c9cdd0', { r: 0.004, ...head.row(3, 0.034) }),
  ])),
  office('laminator', 'Laminator', 'laminating pouch plastic a4 a3 school office signs', [0.5, 0.33, 0.118], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 400, sort: 'portable' } }, moved([0, 0, -0.08], [
    side([[-0.075, 0.012], [0.08, 0.012], [0.085, 0.05], [0.062, 0.096], [0.02, 0.112], [-0.04, 0.112], [-0.08, 0.08]], 0.44, 0, WHITE_GOODS),
    side([[-0.08, 0], [0.085, 0], [0.09, 0.052], [0.066, 0.1], [0.022, 0.118], [-0.042, 0.118], [-0.085, 0.083]], 0.03, -0.235, CHARCOAL, row(2, 0.47)),
    box([0.37, 0.012, 0.012], [0, 0.044, 0.081], BLACK),
    // a page on its way out, sealed all round
    face(86, 0.027, 0.245).box([0.31, 0.19, 0.003], [0, 0.095, 0], '#cfe0e6'),
    face(86, 0.027, 0.245).box([0.285, 0.165, 0.003], [0, 0.1, 0.0025], PAPER),
    face(86, 0.027, 0.245).box([0.24, 0.018, 0.003], [0, 0.155, 0.005], '#b0483c'),
    face(86, 0.027, 0.245).box([0.24, 0.05, 0.003], [0, 0.105, 0.005], '#5b8fb0'),
    face(86, 0.027, 0.245).box([0.24, 0.012, 0.003], [0, 0.062, 0.005], '#9aa3aa', face(86, 0, 0).row(2, 0, -0.022)),
    top.box([0.014, 0.014, 0.005], [0.12, 0.024, 0.001], ON, { glow: 1 }),
    top.box([0.014, 0.014, 0.005], [0.145, 0.024, 0.001], '#e0594a', { glow: 0.5 }),
    top.box([0.03, 0.02, 0.008], [0.18, 0.024, 0.002], CHARCOAL),
  ])),
  office('binding-machine', 'Binding machine', 'comb punch spine booklet report office school', [0.442, 0.36, 0.3], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 150, sort: 'portable', lead: { detachable: true } } }, moved([0, -0.004, 0], [
    box([0.42, 0.036, 0.36], [0, 0.022, 0], CHARCOAL, { r: 0.008 }),
    side([[-0.16, 0.038], [0.06, 0.038], [0.035, 0.12], [-0.02, 0.15], [-0.14, 0.15], [-0.16, 0.13]], 0.4, 0, WHITE_GOODS),
    face(17, 0.045, 0.058).box([0.33, 0.012, 0.006], [0, 0.05, 0.001], BLACK),
    // the teeth that hold a comb open, and a comb on them
    box([0.32, 0.012, 0.03], [0, 0.154, -0.06], CHARCOAL),
    box([0.006, 0.022, 0.012], [-0.144, 0.169, -0.058], STEEL, row(9, 0.036)),
    rod(0.013, 0.31, [0, 0.185, -0.06], '#b0483c', { turn: [0, 0, 90] }),
    // the lever, on its spindle
    rod(0.018, 0.426, [0, 0.09, -0.08], CHARCOAL, { turn: [0, 0, 90] }),
    bar(0.009, [-0.212, 0.09, -0.08], [-0.212, 0.29, 0.03], CHROME, row(2, 0.424)),
    rod(0.014, 0.44, [0, 0.29, 0.03], BLACK, { turn: [0, 0, 90] }),
    // one that is done
    box([0.297, 0.008, 0.1], [0, 0.044, 0.125], '#35618f'),
    box([0.29, 0.004, 0.011], [0, 0.049, 0.082], '#b0483c'),
    box([0.12, 0.003, 0.03], [0, 0.0485, 0.125], '#d5dfe8'),
  ])),
  office('franking-machine', 'Franking machine', 'post mail room postage letters stamp envelopes scales office', [0.552, 0.34, 0.253], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 60, sort: 'IT', lead: { detachable: true } } }, moved([-0.005, 0, 0], [
    box([0.54, 0.05, 0.34], [0, 0.025, 0], CHARCOAL, { r: 0.006 }),
    side([[-0.16, 0.048], [0.11, 0.048], [0.12, 0.09], [0.02, 0.24], [-0.16, 0.24]], 0.3, -0.12, WHITE_GOODS),
    box([0.304, 0.03, 0.05], [-0.12, 0.066, 0.13], '#2f6a8c'),
    stamp.box([0.2, 0.11, 0.008], [-0.13, 0.1, 0.001], BLACK),
    stamp.box([0.1, 0.075, 0.004], [-0.168, 0.105, 0.006], '#7fc4e0', { glow: 0.8 }),
    stamp.box([0.018, 0.016, 0.004], [-0.094, 0.13, 0.006], LIGHT_GREY, { again: [...stamp.row(3, 0.026).again, ...stamp.row(3, 0, -0.026).again] }),
    box([0.22, 0.014, 0.2], [-0.12, 0.246, -0.05], STAINLESS, { r: 0.003 }),
    // a letter going through, with its mark on it
    box([0.22, 0.004, 0.11], [0.15, 0.053, 0.1], PAPER),
    box([0.05, 0.003, 0.028], [0.226, 0.0555, 0.066], '#b0483c'),
    box([0.08, 0.003, 0.007], [0.16, 0.0555, 0.105], '#8a9197', row(3, 0, 0, 0.014)),
    box([0.03, 0.13, 0.2], [0.265, 0.112, -0.05], '#4a4f55', { r: 0.004 }),
    box([0.1, 0.1, 0.17], [0.19, 0.1, -0.05], PAPER),
    box([0.102, 0.004, 0.172], [0.19, 0.075, -0.05], '#c3cbd0', row(4, 0, 0.018)),
  ])),
  office('folding-machine', 'Folding machine for letters', 'paper folder leaflets invoices post mail room envelopes office church', [0.412, 0.549, 0.33], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 100, sort: 'IT', lead: { detachable: true } } }, moved([-0.006, 0, -0.026], [
    box([0.4, 0.05, 0.2], [0, 0.025, 0.02], CHARCOAL, { r: 0.006 }),
    side([[-0.06, 0.045], [0.1, 0.045], [0.12, 0.07], [0.12, 0.17], [0.06, 0.25], [-0.04, 0.25], [-0.06, 0.22]], 0.4, 0, WHITE_GOODS),
    load.box([0.26, 0.24, 0.008], [0, 0.1, -0.006], CHARCOAL),
    load.box([0.21, 0.22, 0.024], [0, 0.104, 0.01], PAPER),
    load.box([0.15, 0.008, 0.003], [0, 0.19, 0.022], '#9aa3aa', load.row(4, 0, -0.03)),
    load.box([0.008, 0.16, 0.036], [-0.112, 0.11, 0.014], '#6fa3bd', load.row(2, 0.224)),
    menu.box([0.09, 0.044, 0.004], [-0.11, 0.052, 0.001], '#8fc0de', { glow: 0.8 }),
    menu.box([0.018, 0.016, 0.006], [-0.02, 0.052, 0.001], GREY, menu.row(4, 0.028)),
    menu.box([0.034, 0.026, 0.006], [0.14, 0.052, 0.001], ON, { glow: 0.8 }),
    box([0.25, 0.026, 0.006], [0, 0.1, 0.119], BLACK),
    rod(0.034, 0.024, [0.2, 0.13, 0.03], BLACK, { turn: [0, 0, 90] }),
    // folded, one lying on the edge of the next
    box([0.27, 0.008, 0.2], [0, 0.062, 0.2], CHARCOAL),
    box([0.21, 0.008, 0.1], [0, 0.09, 0.15], PAPER, row(3, 0, -0.008, 0.042)),
    box([0.1, 0.003, 0.006], [-0.03, 0.0955, 0.13], '#9aa3aa', row(2, 0, 0, 0.012)),
  ])),
  office('till', 'Till, screen and drawer', 'cash register epos point of sale shop café bar counter receipt', [0.425, 0.433, 0.361], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 80, sort: 'IT', lead: { detachable: true } } }, moved([0.003, 0, 0.003], [
    box([0.36, 0.008, 0.36], [0, 0.004, -0.01], BLACK),
    box([0.42, 0.1, 0.42], [0, 0.056, -0.01], CHARCOAL, { r: 0.004 }),
    box([0.4, 0.078, 0.01], [0, 0.054, 0.202], '#4a4f55'),
    rod(0.011, 0.008, [0, 0.062, 0.209], CHROME, { turn: [90, 0, 0] }),
    box([0.09, 0.006, 0.004], [-0.12, 0.074, 0.2075], BLACK),
    // the screen, with what is sold on it
    box([0.17, 0.02, 0.17], [-0.06, 0.115, -0.06], BLACK, { r: 0.004 }),
    box([0.07, 0.16, 0.04], [-0.06, 0.19, -0.1], BLACK, { turn: [14, 0, 0] }),
    sale.box([0.31, 0.25, 0.026], [-0.06, 0.125, -0.013], BLACK, { r: 0.006 }),
    sale.box([0.29, 0.225, 0.004], [-0.06, 0.126, 0.001], '#e9edf0', { glow: 0.5 }),
    sale.box([0.087, 0.22, 0.004], [0.04, 0.126, 0.004], '#33404a', { glow: 0.4 }),
    sale.box([0.07, 0.012, 0.003], [0.041, 0.215, 0.0075], '#c3cbd0', { glow: 0.5, ...sale.row(4, 0, -0.026) }),
    sale.box([0.07, 0.04, 0.003], [0.041, 0.045, 0.0075], '#5fae7a', { glow: 0.8 }),
    ...['#d08a4a', '#5b8fb0', '#b5604f', '#6f9a72'].map((tone, i) => sale.box([0.054, 0.042, 0.004], [-0.171, 0.21 - i * 0.053, 0.004], tone, { glow: 0.6, ...sale.row(3, 0.0615) })),
    // what prints the receipt
    box([0.115, 0.12, 0.17], [0.148, 0.166, -0.05], BLACK, { r: 0.008 }),
    box([0.09, 0.005, 0.05], [0.148, 0.227, -0.01], CHARCOAL),
    ...sheet(face(8, 0.225, -0.005), 0.076, 0.1, 0, 0.148),
  ])),
  office('till-buttons', 'Till, buttons and drawer', 'cash register shop café market stall counter receipt', [0.36, 0.424, 0.33], { stands: 'top', above: drawn(0.003, [patch(0.34, 0.41, 0, 0.0), patch(0.36, 0.41, 0, -0.01), patch(0.34, 0.33, 0, -0.005), press.above(0.32, 0.19, 0, 0.1), ...press.keys(0.03, 0.026, -0.02, 0.069, [3, 0.037], [3, 0.034]), press.above(0.067, 0.026, -0.0015, 0.035), ...press.keys(0.068, 0.026, -0.112, 0.035, [1, 0], [4, 0.034]), press.above(0.034, 0.06, 0.127, 0.052), ...press.keys(0.034, 0.026, 0.127, 0.104, [1, 0], [2, 0.034]), patch(0.19, 0.04, -0.065, -0.045), patch(0.09, 0.04, 0.105, -0.11), patch(0.057, 0.012, 0.105, -0.106)]), elec: { cls: 'II', fuse: 3, watts: 20, sort: 'IT' } }, moved([0, 0, 0.003], [
    box([0.32, 0.008, 0.36], [0, 0.004, -0.01], BLACK),
    box([0.36, 0.09, 0.41], [0, 0.051, -0.01], '#4a4f55', { r: 0.004 }),
    box([0.34, 0.07, 0.01], [0, 0.049, 0.197], '#6b7177'),
    box([0.016, 0.016, 0.008], [0, 0.056, 0.205], CHROME, { r: 0.004 }),
    side([[-0.17, 0.094], [0.16, 0.094], [0.16, 0.115], [-0.02, 0.2], [-0.07, 0.25], [-0.17, 0.25]], 0.34, 0, LIGHT_GREY),
    press.box([0.32, 0.19, 0.005], [0, 0.1, 0.0], CHARCOAL),
    press.box([0.03, 0.026, 0.01], [-0.02, 0.069, 0.005], WHITE, { again: [...press.row(3, 0.037).again, ...press.row(3, 0, 0.034).again] }),
    press.box([0.067, 0.026, 0.01], [-0.0015, 0.035, 0.005], WHITE),
    press.box([0.068, 0.026, 0.01], [-0.112, 0.035, 0.005], '#5b8fb0', press.row(4, 0, 0.034)),
    press.box([0.034, 0.06, 0.01], [0.127, 0.052, 0.005], '#5fae7a'),
    press.box([0.034, 0.026, 0.01], [0.127, 0.104, 0.005], '#b5604f', press.row(2, 0, 0.034)),
    // the figures, in green, and the receipt
    face(45, 0.2, -0.02).box([0.19, 0.056, 0.008], [-0.065, 0.036, 0], BLACK),
    ...said('7.50', 0.036, -0.065),
    box([0.09, 0.005, 0.04], [0.105, 0.252, -0.11], CHARCOAL),
    ...sheet(face(-6, 0.25, -0.11), 0.057, 0.08, 0, 0.105, 2),
  ])),
  office('card-machine', 'Card machine on its charger', 'pdq payment terminal chip and pin contactless reader shop café restaurant', [0.084, 0.189, 0.119], { stands: 'top', above: drawn(0.004, [patch(0.084, 0.185, 0, -0.0025), pay.above(0.078, 0.18, 0, 0.09), pay.above(0.06, 0.052, 0, 0.128), ...pay.keys(0.015, 0.011, -0.02, 0.0385, [3, 0.02], [4, 0.0155]), ...pay.keys(0.017, 0.012, -0.022, 0.02, [3, 0.022], [1, 0]), patch(0.05, 0.038, 0, -0.079)]), elec: { cls: 'II', fuse: 3, watts: 10, sort: 'IT' } }, moved([0, 0.001, 0.004], [
    side([[-0.095, 0], [0.09, 0], [0.09, 0.016], [0.07, 0.03], [-0.07, 0.075], [-0.095, 0.075]], 0.084, 0, '#4a4f55'),
    pay.box([0.078, 0.18, 0.03], [0, 0.09, -0.012], BLACK, { r: 0.008 }),
    pay.box([0.06, 0.052, 0.004], [0, 0.128, 0.004], '#cfe3ee', { glow: 0.8 }),
    pay.box([0.036, 0.012, 0.003], [0, 0.133, 0.0075], '#2f5f80'),
    pay.box([0.015, 0.011, 0.005], [-0.02, 0.085, 0.004], '#6b7177', { again: [...pay.row(3, 0.02).again, ...pay.row(4, 0, -0.0155).again] }),
    ...[RED, YELLOW, GREEN].map((tone, i) => pay.box([0.017, 0.012, 0.005], [i * 0.022 - 0.022, 0.02, 0.004], tone, { glow: 0.3 })),
    pay.box([0.056, 0.004, 0.012], [0, 0.1805, -0.01], CHARCOAL),
    ...sheet(face(48, 0.083, -0.06), 0.05, 0.05, 0, 0, 3),
  ])),
  office('barcode-scanner', 'Barcode scanner on its stand', 'laser reader hand held till shop warehouse library', [0.12, 0.166, 0.235], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 5, sort: 'IT' } }, [
    rod(0.06, 0.012, [0, 0.006, -0.023], CHARCOAL),
    rod(0.008, 0.075, [0, 0.045, -0.044], CHROME),
    // the cup that it stands in, its grip, and its head with the light in it
    box([0.044, 0.034, 0.046], [0, 0.09, -0.04], BLACK, { r: 0.006, turn: [18, 0, 0] }),
    box([0.032, 0.115, 0.034], [0, 0.133, -0.026], '#4a4f55', { r: 0.01, turn: [18, 0, 0] }),
    box([0.012, 0.026, 0.012], [0, 0.152, 0.001], '#d9702b', { turn: [18, 0, 0] }),
    box([0.068, 0.046, 0.115], [0, 0.195, 0.02], BLACK, { r: 0.012, turn: [24, 0, 0] }),
    box([0.056, 0.03, 0.008], [0, 0.172, 0.073], '#d2392f', { glow: 0.9, turn: [24, 0, 0] }),
  ]),
  // what is talked into
  office('desk-phone', 'Telephone, desk', 'phone office handset reception voip hotel landline', [0.23, 0.213, 0.126], { stands: 'top', above: drawn(-0.007, [patch(0.23, 0.205, 0, 0.0025), phone.above(0.052, 0.2, -0.081, 0.095), phone.above(0.045, 0.17, -0.081, 0.093), ...phone.keys(0.05, 0.045, -0.081, 0.032, [1, 0], [2, 0.122]), phone.above(0.125, 0.06, 0.036, 0.145), phone.above(0.11, 0.046, 0.036, 0.146), ...phone.keys(0.02, 0.014, 0, 0.03, [3, 0.026], [4, 0.022]), ...phone.keys(0.014, 0.012, 0.088, 0.03, [1, 0], [4, 0.022])]), elec: { cls: 'II', fuse: 3, watts: 6, sort: 'IT' } }, moved([0, 0, -0.007], [
    side([[-0.1, 0], [0.105, 0], [0.105, 0.018], [-0.06, 0.1], [-0.1, 0.1]], 0.23, 0, '#33363b'),
    phone.box([0.052, 0.2, 0.012], [-0.081, 0.095, 0.002], BLACK),
    phone.box([0.045, 0.17, 0.02], [-0.081, 0.093, 0.026], '#26282c', { r: 0.008 }),
    phone.box([0.05, 0.045, 0.03], [-0.081, 0.032, 0.02], '#26282c', { r: 0.009, ...phone.row(2, 0, 0.122) }),
    phone.box([0.125, 0.06, 0.006], [0.036, 0.145, 0.001], BLACK),
    phone.box([0.11, 0.046, 0.004], [0.036, 0.146, 0.005], '#a9cdb8', { glow: 0.7 }),
    phone.box([0.07, 0.007, 0.003], [0.022, 0.154, 0.0085], '#33404a', phone.row(2, 0, -0.016)),
    phone.box([0.02, 0.014, 0.006], [0, 0.096, 0.002], LIGHT_GREY, { again: [...phone.row(3, 0.026).again, ...phone.row(4, 0, -0.022).again] }),
    phone.box([0.014, 0.012, 0.005], [0.088, 0.096, 0.002], '#5fae7a', { glow: 0.6, ...phone.row(4, 0, -0.022) }),
  ])),
  office('fax-machine', 'Fax machine', 'facsimile telephone office doctor solicitor pages send copy', [0.36, 0.462, 0.289], { stands: 'top', above: drawn(-0.049, [patch(0.21, 0.13, 0.03, 0.215), patch(0.36, 0.33, 0, 0.015), dial.above(0.066, 0.18, -0.136, 0.095), dial.above(0.046, 0.165, -0.136, 0.095), ...dial.keys(0.052, 0.045, -0.136, 0.034, [1, 0], [2, 0.122]), dial.above(0.12, 0.036, 0.022, 0.162), ...dial.keys(0.022, 0.015, -0.022, 0.043, [3, 0.03], [4, 0.024]), ...dial.keys(0.036, 0.022, 0.13, 0.128, [1, 0], [2, 0.034]), patch(0.25, 0.07, 0.03, -0.13), patch(0.21, 0.078, 0.03, -0.142)]), elec: { cls: 'II', fuse: 3, watts: 40, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.049], [
    side([[-0.15, 0], [0.17, 0], [0.18, 0.02], [0.18, 0.05], [0, 0.115], [-0.1, 0.125], [-0.15, 0.11]], 0.36, 0, LIGHT_GREY),
    dial.box([0.066, 0.18, 0.012], [-0.136, 0.095, 0.001], CHARCOAL),
    dial.box([0.046, 0.165, 0.02], [-0.136, 0.095, 0.024], '#26282c', { r: 0.008 }),
    dial.box([0.052, 0.045, 0.03], [-0.136, 0.034, 0.018], '#26282c', { r: 0.009, ...dial.row(2, 0, 0.122) }),
    dial.box([0.12, 0.036, 0.006], [0.022, 0.162, 0.001], BLACK),
    dial.box([0.106, 0.024, 0.004], [0.022, 0.162, 0.005], '#a9cdb8', { glow: 0.7 }),
    dial.box([0.022, 0.015, 0.006], [-0.022, 0.115, 0.002], WHITE, { again: [...dial.row(3, 0.03).again, ...dial.row(4, 0, -0.024).again] }),
    dial.box([0.036, 0.022, 0.006], [0.13, 0.162, 0.002], '#5fae7a', { glow: 0.5 }),
    dial.box([0.036, 0.022, 0.006], [0.13, 0.128, 0.002], '#c0503f', { glow: 0.4 }),
    dial.box([0.036, 0.012, 0.005], [0.13, 0.094, 0.002], '#8a9197', dial.row(3, 0, -0.022)),
    feed.box([0.25, 0.15, 0.008], [0.03, 0.07, -0.006], CHARCOAL),
    ...sheet(feed, 0.21, 0.19, 0.008, 0.03),
    box([0.24, 0.014, 0.006], [0.03, 0.028, 0.179], BLACK),
    ...sheet(face(86, 0.013, 0.28), 0.21, 0.13, 0, 0.03, 3),
  ])),
  office('phone-cordless', 'Telephone, cordless on its charger', 'phone home handset answer machine dect landline', [0.11, 0.1, 0.167], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 3, sort: 'IT' } }, [
    slab([[-0.05, -0.05], [0.05, -0.05], [0.055, 0], [0.05, 0.05], [-0.05, 0.05], [-0.055, 0]], 0.026, 0.013, CHARCOAL),
    side([[-0.045, 0.02], [0.02, 0.02], [0.012, 0.045], [-0.045, 0.06]], 0.066, 0, CHARCOAL),
    hand.box([0.048, 0.148, 0.026], [0, 0.074, -0.013], '#26282c', { r: 0.009 }),
    hand.box([0.034, 0.034, 0.003], [0, 0.112, 0.001], '#8fc0de', { glow: 0.8 }),
    hand.box([0.02, 0.004, 0.003], [0, 0.138, 0.001], GREY),
    hand.box([0.01, 0.008, 0.003], [-0.013, 0.076, 0.001], LIGHT_GREY, { again: [...hand.row(3, 0.013).again, ...hand.row(3, 0, -0.0135).again] }),
    ...['#5fae7a', '#b5604f'].map((tone, i) => hand.box([0.013, 0.008, 0.003], [i * 0.024 - 0.012, 0.089, 0.001], tone, { glow: 0.4 })),
    box([0.01, 0.004, 0.006], [0.034, 0.027, 0.035], ON, { glow: 1 }),
  ]),
  office('conference-phone', 'Telephone, for meetings', 'phone conference spider boardroom table speaker call', [0.324, 0.296, 0.065], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 12, sort: 'IT' } }, moved([0, 0, -0.03], [
    slab(star(0.18, 0.085), 0.022, 0.011, BLACK),
    slab(star(0.165, 0.075), 0.02, 0.031, CHARCOAL),
    rod(0.062, 0.022, [0, 0.05, -0.012], '#26282c', { top: 0.05 }),
    rod(0.044, 0.004, [0, 0.063, -0.012], '#565c62'),
    ...[90, 210, 330].map((a) => rod(0.012, 0.006, [0.135 * Math.cos((a * Math.PI) / 180), 0.043, 0.135 * Math.sin((a * Math.PI) / 180)], '#5fae7a', { glow: 0.8 })),
    box([0.05, 0.004, 0.022], [0, 0.043, 0.066], '#8fc0de', { glow: 0.8 }),
    box([0.012, 0.004, 0.009], [-0.017, 0.043, 0.09], LIGHT_GREY, { again: [{ n: 3, by: [0.017, 0, 0] }, { n: 2, by: [0, 0, 0.014] }] }),
  ])),
  office('video-bar', 'Camera and speaker bar for meetings', 'video conference webcam soundbar boardroom room call screen', [0.66, 0.098, 0.096], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 40, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.005], [
    box([0.2, 0.018, 0.08], [0, 0.009, 0], CHARCOAL, { r: 0.003 }),
    box([0.66, 0.08, 0.075], [0, 0.056, -0.006], '#26282c', { r: 0.024 }),
    box([0.23, 0.05, 0.008], [-0.19, 0.056, 0.031], '#4a4f55', { r: 0.003, ...row(2, 0.38) }),
    rod(0.032, 0.022, [0, 0.056, 0.036], BLACK, { turn: [90, 0, 0] }),
    rod(0.02, 0.006, [0, 0.056, 0.048], '#2c4658', { turn: [90, 0, 0] }),
    rod(0.009, 0.004, [0, 0.056, 0.0515], '#0c0d0e', { turn: [90, 0, 0] }),
    box([0.008, 0.008, 0.006], [0.054, 0.056, 0.0315], ON, { glow: 1 }),
  ])),
  // for a class, a meeting and whoever comes in
  office('interactive-board', 'Interactive board, 75 inch, on a wall', 'smart touch screen whiteboard classroom school meeting teaching display', [1.71, 0.165, 1.048], { stands: 'wall', h: 0.85, elec: { cls: 'I', fuse: 5, watts: 200, sort: 'fixed', lead: { detachable: true } } }, moved([0, -0.042, -0.028], [
    box([0.9, 0.5, 0.03], [0, 0.58, -0.04], STEEL),
    ...board(0.07),
  ])),
  office('interactive-board-stand', 'Interactive board, 75 inch, on a stand with wheels', 'smart touch screen whiteboard classroom school meeting teaching display mobile trolley', [1.71, 0.7, 1.96], { elec: { cls: 'I', fuse: 5, watts: 200, sort: 'movable', lead: { detachable: true } } }, [
    box([0.07, 0.06, 0.7], [-0.45, 0.09, 0], CHARCOAL, row(2, 0.9)),
    box([0.03, 0.06, 0.05], [-0.45, 0.03, 0.31], RUBBER, { r: 0.012, ...four(0.9, -0.62) }),
    box([0.07, 1.5, 0.05], [-0.45, 0.87, -0.1], CHARCOAL, row(2, 0.9)),
    box([0.86, 0.05, 0.04], [0, 0.35, -0.1], CHARCOAL),
    box([0.86, 0.025, 0.3], [0, 0.62, -0.01], CHARCOAL),
    ...moved([0, 0.87, -0.05], board(0.07)),
  ]),
  office('tablet-trolley', 'Charging trolley for tablets', 'laptop cart school classroom locker storage mobile', [0.649, 0.5, 0.98], { solid: true, tints: [{ name: 'Case', tone: '#4d6f86' }], elec: { cls: 'I', fuse: 13, watts: 600, sort: 'movable' } }, moved([-0.005, 0, 0], [
    rod(0.045, 0.03, [-0.27, 0.045, 0.18], RUBBER, { turn: [0, 0, 90], ...four(0.54, -0.36) }),
    box([0.64, 0.03, 0.46], [0, 0.105, 0], 't1'),
    box([0.02, 0.83, 0.46], [-0.31, 0.535, 0], 't1', row(2, 0.62)),
    box([0.6, 0.83, 0.02], [0, 0.535, -0.22], '#dfe2e4'),
    box([0.64, 0.03, 0.5], [0, 0.965, 0], 't1', { r: 0.006 }),
    box([0.6, 0.02, 0.42], [0, 0.53, 0], '#dfe2e4'),
    // two shelves of them, on edge, with the lights that say which are full
    box([0.016, 0.25, 0.2], [-0.24, 0.245, 0.06], '#26282c', { r: 0.003, again: [{ n: 5, by: [0.12, 0, 0] }, { n: 2, by: [0, 0.42, 0] }] }),
    box([0.016, 0.25, 0.2], [-0.18, 0.245, 0.06], '#b5604f', { r: 0.003, again: [{ n: 4, by: [0.12, 0, 0] }, { n: 2, by: [0, 0.42, 0] }] }),
    box([0.52, 0.012, 0.012], [0, 0.45, -0.206], ON, { glow: 0.9, ...row(2, 0, 0.42) }),
    bar(0.011, [0.318, 0.72, -0.14], [0.318, 0.72, 0.14], CHROME),
  ])),
  office('document-camera', 'Document camera', 'visualiser classroom teacher school meeting page screen', [0.297, 0.36, 0.403], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 10, sort: 'IT' } }, [
    box([0.13, 0.03, 0.12], [0, 0.015, -0.12], BLACK, { r: 0.006 }),
    bar(0.013, [0, 0.03, -0.13], [0, 0.29, -0.15], CHARCOAL),
    rod(0.02, 0.036, [0, 0.29, -0.15], BLACK, { turn: [0, 0, 90] }),
    bar(0.011, [0, 0.29, -0.15], [0, 0.375, 0.01], CHARCOAL),
    box([0.062, 0.05, 0.1], [0, 0.378, 0.05], BLACK, { r: 0.01 }),
    rod(0.02, 0.016, [0, 0.35, 0.07], '#4a5963'),
    box([0.05, 0.006, 0.012], [0, 0.352, 0.025], '#f6f1dc', { glow: 1 }),
    box([0.297, 0.003, 0.21], [0, 0.0015, 0.075], PAPER),
    box([0.1, 0.003, 0.12], [-0.075, 0.0035, 0.07], '#7ba06f'),
    box([0.1, 0.003, 0.01], [0.07, 0.0035, 0.02], '#9aa3aa', row(5, 0, 0, 0.026)),
  ]),
  office('sign-in-stand', 'Sign-in screen on a stand', 'visitor tablet reception check arrivals kiosk register touch', [0.34, 0.34, 1.157], { elec: { cls: 'II', fuse: 3, watts: 20, sort: 'IT' } }, [
    rod(0.17, 0.014, [0, 0.007, 0], CHARCOAL),
    rod(0.02, 1.075, [0, 0.548, -0.02], '#4a4f55'),
    sign.box([0.11, 0.11, 0.012], [0, 0.13, -0.035], '#4a4f55', { r: 0.003 }),
    sign.box([0.3, 0.22, 0.03], [0, 0.11, -0.016], BLACK, { r: 0.008 }),
    sign.box([0.27, 0.19, 0.004], [0, 0.11, 0.001], '#eef1f2', { glow: 0.6 }),
    sign.box([0.266, 0.05, 0.004], [0, 0.177, 0.004], '#2f6a8c', { glow: 0.7 }),
    sign.box([0.15, 0.012, 0.004], [0, 0.178, 0.007], WHITE, { glow: 0.7 }),
    sign.box([0.1, 0.07, 0.004], [-0.06, 0.095, 0.004], '#5fae7a', { glow: 0.7, ...sign.row(2, 0.12) }),
    sign.box([0.2, 0.012, 0.004], [0, 0.036, 0.004], '#a9b8c2', { glow: 0.5 }),
  ]),
  // where money goes
  office('self-checkout', 'Self-service checkout', 'supermarket till scan pay bagging area shop kiosk', [1.1, 0.606, 1.71], { solid: true, elec: { cls: 'I', fuse: 5, watts: 200, sort: 'stationary', lead: { detachable: true } } }, moved([0, 0, -0.003], [
    box([1.08, 0.08, 0.54], [0, 0.04, -0.03], BLACK),
    box([0.56, 0.78, 0.6], [-0.27, 0.47, 0], '#e3e6e8', { r: 0.006 }),
    box([0.56, 0.42, 0.58], [0.27, 0.29, 0], '#cdd2d6', { r: 0.006 }),
    // the glass that things are passed over, and the screen
    box([0.44, 0.014, 0.42], [-0.27, 0.865, 0.06], STAINLESS),
    box([0.17, 0.006, 0.17], [-0.27, 0.873, 0.1], '#9c3a34', { glow: 0.5 }),
    box([0.5, 0.32, 0.12], [-0.27, 1.02, -0.22], '#e3e6e8', { r: 0.004 }),
    box([0.17, 0.17, 0.006], [-0.27, 0.99, -0.158], '#9c3a34', { glow: 0.5 }),
    box([0.06, 0.1, 0.06], [-0.27, 1.2, -0.22], CHARCOAL),
    buy.box([0.42, 0.3, 0.03], [-0.27, 0.15, -0.016], BLACK, { r: 0.006 }),
    buy.box([0.39, 0.265, 0.004], [-0.27, 0.15, 0.001], '#e9edf0', { glow: 0.6 }),
    buy.box([0.13, 0.26, 0.004], [-0.142, 0.15, 0.004], '#33404a', { glow: 0.5 }),
    buy.box([0.1, 0.045, 0.004], [-0.142, 0.055, 0.007], '#5fae7a', { glow: 0.9 }),
    buy.box([0.066, 0.066, 0.004], [-0.415, 0.215, 0.004], '#d08a4a', { glow: 0.7, ...buy.row(3, 0.08) }),
    buy.box([0.066, 0.066, 0.004], [-0.415, 0.13, 0.004], '#6f9a72', { glow: 0.7, ...buy.row(3, 0.08) }),
    rod(0.014, 0.24, [-0.5, 1.58, -0.24], CHROME),
    rod(0.03, 0.06, [-0.5, 1.68, -0.24], '#5fcf7a', { glow: 1 }),
    box([0.03, 0.62, 0.03], [-0.5, 1.2, -0.25], CHROME),
    // where a card and a note go in, and where the shopping is put
    card.box([0.1, 0.17, 0.05], [-0.05, 0.085, -0.025], BLACK, { r: 0.006 }),
    card.box([0.066, 0.05, 0.004], [-0.05, 0.128, 0.001], '#8fc0de', { glow: 0.8 }),
    card.box([0.06, 0.05, 0.004], [-0.05, 0.05, 0.001], '#6b7177'),
    box([0.2, 0.05, 0.01], [-0.27, 0.68, 0.3], BLACK),
    box([0.16, 0.014, 0.012], [-0.27, 0.6, 0.3], '#5fae7a', { glow: 0.8 }),
    box([0.52, 0.02, 0.52], [0.27, 0.51, 0], STAINLESS),
    bar(0.011, [0.12, 0.52, -0.24], [0.12, 0.98, -0.24], CHROME, row(2, 0.3)),
    bar(0.011, [0.12, 0.97, -0.24], [0.12, 0.97, 0.05], CHROME, row(2, 0.3)),
    side([[-0.17, 0.519], [0.02, 0.519], [0.045, 0.94], [-0.2, 0.94]], 0.28, 0.27, '#c9a36a'),
    box([0.27, 0.008, 0.21], [0.27, 0.941, -0.08], '#7d5f38'),
  ])),
  office('order-point', 'Ordering kiosk, touch screen', 'fast food self service restaurant takeaway menu stand order point', [0.56, 0.42, 1.78], { solid: true, elec: { cls: 'I', fuse: 5, watts: 150, sort: 'stationary', lead: { detachable: true } } }, [
    box([0.56, 0.02, 0.42], [0, 0.01, 0], CHARCOAL),
    box([0.4, 0.86, 0.16], [0, 0.44, -0.06], '#b5453a', { r: 0.006 }),
    box([0.52, 0.94, 0.09], [0, 1.31, -0.04], BLACK, { r: 0.01 }),
    box([0.47, 0.85, 0.004], [0, 1.325, 0.0065], '#f4f1ea', { glow: 0.6 }),
    box([0.468, 0.13, 0.004], [0, 1.684, 0.009], '#b5453a', { glow: 0.7 }),
    box([0.468, 0.09, 0.004], [0, 0.946, 0.009], '#5fae7a', { glow: 0.8 }),
    ...food(1.33),
    ...moved([0.15, -0.21, 0.17], [card.box([0.1, 0.17, 0.05], [-0.05, 0.085, -0.025], BLACK, { r: 0.006 }), card.box([0.066, 0.05, 0.004], [-0.05, 0.128, 0.001], '#8fc0de', { glow: 0.8 }), card.box([0.06, 0.05, 0.004], [-0.05, 0.05, 0.001], '#6b7177')]),
    box([0.12, 0.014, 0.014], [-0.1, 0.77, 0.022], BLACK),
    box([0.076, 0.07, 0.003], [-0.1, 0.735, 0.0255], PAPER),
  ]),
  office('cash-machine', 'Cash machine', 'atm bank money notes shop petrol station free standing', [0.5, 0.62, 1.52], { solid: true, tints: [{ name: 'Case', tone: '#34536f' }], elec: { cls: 'I', fuse: 5, watts: 250, sort: 'stationary', lead: { detachable: true } } }, [
    ...stacked([[-0.31, 0], [0.2, 0], [0.2, 0.8], [0.29, 0.86], [0.29, 0.89], [0.17, 0.93], [0.07, 1.26], [0.2, 1.3], [0.2, 1.52], [-0.31, 1.52]], [0.8, 0.96, 1.26], 0.46, 't1'),
    side([[-0.306, 0.004], [0.23, 0.004], [0.23, 0.79], [0.31, 0.845], [0.31, 0.905], [0.22, 0.94], [0.22, 1.516], [-0.306, 1.516]], 0.022, -0.239, '#26282c', row(2, 0.478)),
    box([0.42, 0.13, 0.01], [0, 1.41, 0.204], '#5fae7a', { glow: 0.8 }),
    ...wrote('CASH', 0.075, [0, 1.3725, 0.21], WHITE, { glow: 1 }),
    cash.box([0.3, 0.23, 0.012], [-0.05, 0.16, 0.002], BLACK),
    cash.box([0.27, 0.2, 0.004], [-0.05, 0.16, 0.0095], '#2d5f80', { glow: 0.8 }),
    cash.box([0.1, 0.035, 0.004], [-0.125, 0.19, 0.0125], '#8fc0de', { glow: 0.8, again: [...cash.row(2, 0.15).again, ...cash.row(2, 0, -0.055).again] }),
    cash.box([0.08, 0.03, 0.014], [0.165, 0.2, 0.004], '#5fcf7a', { glow: 0.9 }),
    cash.box([0.066, 0.005, 0.018], [0.165, 0.2, 0.006], BLACK),
    cash.box([0.07, 0.012, 0.012], [0.165, 0.12, 0.004], BLACK),
    // the keys on their ledge, and where the notes come out
    ledge.box([0.17, 0.1, 0.006], [0, 0.058, 0.001], STAINLESS),
    ledge.box([0.028, 0.021, 0.008], [-0.05, 0.029, 0.006], LIGHT_GREY, { again: [...ledge.row(3, 0.034).again, ...ledge.row(3, 0, 0.0285).again] }),
    ledge.box([0.026, 0.021, 0.008], [0.056, 0.029, 0.006], '#5fae7a'),
    box([0.26, 0.07, 0.012], [0, 0.68, 0.203], '#26282c'),
    box([0.17, 0.012, 0.03], [0, 0.68, 0.214], '#9fb59a'),
    box([0.3, 0.4, 0.008], [0, 0.32, 0.202], '#2b465e'),
    rod(0.012, 0.012, [0.11, 0.42, 0.207], CHROME, { turn: [90, 0, 0] }),
  ]),
  office('desk-powered', 'Desk, sit and stand, powered', 'standing height adjustable electric motor up down office work table', [1.4, 0.7, 0.73], DESK, lifted(0.73)),
  office('desk-powered-up', 'Desk, sit and stand, powered, raised', 'standing height adjustable electric motor up down office work table', [1.4, 0.7, 1.1], DESK, lifted(1.1)),
  office('calculator-roll', 'Calculator with a paper roll', 'adding machine printing accounts office desk till', [0.21, 0.27, 0.142], { stands: 'top', above: drawn(0.005, [patch(0.21, 0.27, 0, -0.005), sums.above(0.19, 0.165, 0, 0.09), ...sums.keys(0.03, 0.026, -0.07, 0.058, [3, 0.037], [3, 0.034]), sums.above(0.067, 0.026, -0.0515, 0.024), sums.above(0.03, 0.026, 0.004, 0.024), ...sums.keys(0.03, 0.026, 0.042, 0.092, [1, 0], [2, 0.034]), sums.above(0.03, 0.06, 0.042, 0.041), ...sums.keys(0.024, 0.026, 0.078, 0.058, [1, 0], [3, 0.034]), patch(0.15, 0.022, 0, -0.06), patch(0.058, 0.052, -0.03, -0.105)]), elec: { cls: 'II', fuse: 3, watts: 10, sort: 'IT' } }, moved([0, 0, 0.005], [
    side([[-0.14, 0], [0.13, 0], [0.13, 0.016], [-0.05, 0.05], [-0.07, 0.09], [-0.14, 0.09]], 0.21, 0, '#d5d7d4'),
    sums.box([0.19, 0.165, 0.003], [0, 0.09, 0], '#4a4f55'),
    sums.box([0.03, 0.026, 0.01], [-0.07, 0.058, 0.004], WHITE, { again: [...sums.row(3, 0.037).again, ...sums.row(3, 0, 0.034).again] }),
    sums.box([0.067, 0.026, 0.01], [-0.0515, 0.024, 0.004], WHITE),
    sums.box([0.03, 0.026, 0.01], [0.004, 0.024, 0.004], WHITE),
    sums.box([0.03, 0.026, 0.009], [0.042, 0.092, 0.004], CHARCOAL, sums.row(2, 0, 0.034)),
    sums.box([0.03, 0.06, 0.009], [0.042, 0.041, 0.004], CHARCOAL),
    sums.box([0.024, 0.026, 0.01], [0.078, 0.058, 0.004], '#c0653a', sums.row(3, 0, 0.034)),
    tally.box([0.15, 0.036, 0.004], [0, 0.022, 0], BLACK),
    ...wrote('47.10', 0.015, tally.at([0, 0.0145, 0.003]), ON, { glow: 1, turn: [-26.565, 0, 0] }),
    rod(0.026, 0.058, [-0.03, 0.112, -0.105], PAPER, { turn: [0, 0, 90] }),
    box([0.004, 0.034, 0.03], [-0.063, 0.106, -0.105], CHARCOAL, row(2, 0.066)),
    ...sheet(face(-8, 0.088, -0.079), 0.057, 0.055, 0, -0.03, 3),
  ])),
  office('badge-printer', 'Badge printer', 'id card plastic pass school office reception', [0.202, 0.425, 0.235], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 60, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.043], [
    side([[-0.17, 0], [0.13, 0], [0.15, 0.02], [0.15, 0.1], [0.09, 0.18], [-0.17, 0.18]], 0.19, 0, WHITE_GOODS),
    side([[-0.166, 0.004], [0.128, 0.004], [0.154, 0.018], [0.154, 0.102], [0.093, 0.185], [-0.166, 0.185]], 0.012, -0.095, '#4a4f55', row(2, 0.19)),
    box([0.12, 0.05, 0.006], [0, 0.05, 0.151], BLACK),
    // the cards that wait at the top, and one that has come out
    box([0.1, 0.06, 0.13], [0, 0.205, -0.09], '#6f97ad', { r: 0.004 }),
    box([0.086, 0.004, 0.11], [0, 0.036, 0.2], CHARCOAL),
    box([0.054, 0.004, 0.086], [0, 0.039, 0.2], PAPER),
    box([0.05, 0.003, 0.02], [0, 0.042, 0.168], '#2f6a8c'),
    box([0.024, 0.003, 0.028], [-0.01, 0.042, 0.2], '#d2a587'),
    box([0.038, 0.003, 0.005], [0, 0.042, 0.222], '#9aa3aa', row(2, 0, 0, 0.01)),
    badge.box([0.05, 0.028, 0.004], [-0.04, 0.05, 0.001], '#8fc0de', { glow: 0.8 }),
    badge.box([0.018, 0.018, 0.005], [0.04, 0.05, 0.001], ON, { glow: 0.9 }),
  ])),
  office('time-clock', 'Clocking-in machine on a wall', 'time card recorder staff hours factory warehouse kitchen office', [0.2, 0.117, 0.351], { stands: 'wall', h: 1.2, elec: { cls: 'II', fuse: 3, watts: 10, sort: 'fixed' } }, [
    side([[-0.06, 0], [0.03, 0], [0.05, 0.03], [0.05, 0.13], [0.03, 0.28], [-0.06, 0.28]], 0.2, 0, '#5f666c'),
    clock.box([0.17, 0.09, 0.006], [0, 0.085, 0], BLACK),
    ...wrote('7:54', 0.046, clock.at([0, 0.062, 0.005]), '#f0a13c', { glow: 1, turn: [-7.595, 0, 0] }),
    box([0.12, 0.05, 0.006], [0, 0.07, 0.051], '#d5d7d4'),
    box([0.09, 0.008, 0.004], [0, 0.082, 0.055], '#4a4f55', row(2, 0, -0.022)),
    // a card in it
    box([0.12, 0.008, 0.03], [0, 0.282, -0.005], BLACK),
    box([0.086, 0.08, 0.003], [0, 0.31, -0.005], '#efe6cd'),
    box([0.07, 0.004, 0.003], [0, 0.306, -0.003], '#8a9197', row(3, 0, 0.012)),
    box([0.088, 0.014, 0.007], [0, 0.344, -0.005], '#b0483c'),
  ]),
  office('cash-counter', 'Cash counter', 'money bank note counting machine shop office', [0.274, 0.256, 0.282], { stands: 'top', above: drawn(-0.005, [patch(0.24, 0.25, 0, 0.005), patch(0.018, 0.256, -0.128, 0.005), patch(0.018, 0.256, 0.128, 0.005), patch(0.15, 0.07, 0, 0.1), patch(0.21, 0.045, 0, 0.055), patch(0.09, 0.03, -0.045, 0.053), patch(0.17, 0.05, 0, -0.09), patch(0.15, 0.09, 0, -0.022)]), elec: { cls: 'I', fuse: 5, watts: 60, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, -0.005], [
    side([[-0.12, 0], [0.13, 0], [0.13, 0.03], [0.02, 0.05], [0.02, 0.1], [0.075, 0.125], [0.03, 0.2], [-0.12, 0.2]], 0.24, 0, '#c9cdd0'),
    side([[-0.123, 0], [0.133, 0], [0.133, 0.034], [0.05, 0.05], [0.05, 0.1], [0.079, 0.122], [0.034, 0.204], [-0.123, 0.204]], 0.018, -0.128, '#4a4f55', row(2, 0.256)),
    // what is counted at the front, and what waits its turn at the top
    box([0.15, 0.05, 0.07], [0, 0.077, 0.065], '#8fae98', { turn: [-14, 0, 0] }),
    box([0.152, 0.004, 0.072], [0, 0.067, 0.068], '#5f8069', { turn: [-14, 0, 0], ...row(2, 0, 0.018, 0.005) }),
    side([[0, 0.198], [-0.076, 0.198], [-0.076, 0.246]], 0.14, 0, '#3a3d42'),
    face(58, 0.2, 0).box([0.15, 0.08, 0.05], [0, 0.04, 0.022], '#c59a8f'),
    face(58, 0.2, 0).box([0.154, 0.084, 0.004], [0, 0.04, 0.014], '#94685f', { again: [{ n: 2, by: [0, 0.009, 0.014] }] }),
    box([0.17, 0.07, 0.012], [0, 0.23, -0.09], '#4a4f55', { turn: [-32, 0, 0] }),
    tell.box([0.21, 0.066, 0.006], [0, 0.042, 0.001], BLACK),
    tell.box([0.09, 0.046, 0.004], [-0.045, 0.042, 0.005], '#8fc0de', { glow: 0.7 }),
    ...wrote('250', 0.03, tell.at([-0.045, 0.027, 0.0085]), '#17303f', { turn: [-30.964, 0, 0] }),
    tell.box([0.018, 0.016, 0.005], [0.03, 0.054, 0.005], LIGHT_GREY, { again: [...tell.row(3, 0.026).again, ...tell.row(2, 0, -0.024).again] }),
  ])),
  office('scales-shop', 'Scales with a screen, for a shop', 'weighing butcher deli greengrocer counter market price label', [0.38, 0.402, 0.52], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 20, sort: 'IT' } }, moved([0, 0, 0.009], [
    box([0.38, 0.07, 0.34], [0, 0.045, -0.03], WHITE_GOODS, { r: 0.008 }),
    box([0.33, 0.012, 0.03], [0, 0.006, 0.1], RUBBER, row(2, 0, 0, -0.26)),
    box([0.07, 0.014, 0.07], [0, 0.085, -0.03], CHARCOAL),
    box([0.36, 0.012, 0.28], [0, 0.097, -0.04], STAINLESS, { r: 0.004 }),
    weigh.box([0.36, 0.1, 0.012], [0, 0.05, 0], WHITE_GOODS, { r: 0.004 }),
    weigh.box([0.1, 0.066, 0.004], [-0.115, 0.05, 0.007], '#8fc0de', { glow: 0.7 }),
    weigh.box([0.038, 0.024, 0.006], [-0.03, 0.03, 0.008], '#5b8fb0', { again: [...weigh.row(4, 0.05).again, ...weigh.row(2, 0, 0.034).again] }),
    box([0.03, 0.34, 0.03], [0, 0.25, -0.185], CHARCOAL),
    box([0.3, 0.12, 0.05], [0, 0.46, -0.185], CHARCOAL, { r: 0.006 }),
    box([0.27, 0.09, 0.004], [0, 0.46, -0.159], '#a9cdb8', { glow: 0.7 }),
    ...wrote('1.250', 0.055, [-0.02, 0.4325, -0.1555], '#17303f'),
    ball([0.075, 0.075, 0.075], [0.04, 0.139, -0.03], '#b5453a'),
    ball([0.075, 0.075, 0.075], [-0.04, 0.139, -0.08], '#8aa04e', row(2, 0.08, 0, 0.01)),
    ball([0.075, 0.075, 0.075], [-0.045, 0.139, 0.0], '#b5453a'),
  ])),
  office('tablet-stand', 'Tablet on a stand', 'touch screen till counter kitchen desk shop', [0.26, 0.11, 0.187], { stands: 'top', elec: { cls: 'II', fuse: 3, watts: 15, sort: 'IT' } }, moved([0, 0, 0.005], [
    slab([[-0.08, -0.06], [0.08, -0.06], [0.09, 0.05], [-0.09, 0.05]], 0.012, 0.006, STAINLESS),
    face(-20, 0.01, -0.048).box([0.05, 0.12, 0.012], [0, 0.06, 0], STAINLESS),
    lean.box([0.26, 0.185, 0.012], [0, 0.0925, -0.007], BLACK, { r: 0.004 }),
    lean.box([0.24, 0.166, 0.004], [0, 0.0925, 0], '#e9edf0', { glow: 0.5 }),
    lean.box([0.238, 0.022, 0.004], [0, 0.163, 0.003], '#b5604f', { glow: 0.6 }),
    lean.box([0.05, 0.042, 0.004], [-0.084, 0.118, 0.003], '#d0a24a', { glow: 0.6, ...lean.row(3, 0.06) }),
    lean.box([0.05, 0.042, 0.004], [-0.084, 0.066, 0.003], '#6f9a72', { glow: 0.6, ...lean.row(3, 0.06) }),
    lean.box([0.03, 0.118, 0.004], [0.099, 0.084, 0.003], '#33404a', { glow: 0.4 }),
  ])),
  office('cctv-recorder', 'Camera recorder with its screen', 'cctv dvr nvr security monitor shop office four pictures', [0.52, 0.293, 0.46], { stands: 'top', elec: { cls: 'I', fuse: 5, watts: 70, sort: 'IT', lead: { detachable: true } } }, moved([0, 0, 0.009], [
    box([0.38, 0.055, 0.28], [0, 0.0325, -0.01], '#33363b', { r: 0.003 }),
    box([0.03, 0.006, 0.03], [-0.15, 0.003, 0.09], RUBBER, four(0.3, -0.2)),
    box([0.36, 0.04, 0.006], [0, 0.0325, 0.132], BLACK),
    box([0.007, 0.007, 0.004], [-0.15, 0.0325, 0.136], ON, { glow: 1, ...row(4, 0.016) }),
    box([0.09, 0.014, 0.004], [0.11, 0.0325, 0.136], CHARCOAL),
    box([0.2, 0.01, 0.16], [0, 0.064, -0.02], CASE),
    box([0.05, 0.1, 0.03], [0, 0.11, -0.06], CASE),
    box([0.52, 0.32, 0.03], [0, 0.3, -0.03], CASE, { r: 0.006 }),
    ...works(0.52, 0.32, 0.14, -0.045, 1),
    ...plugged(0.12, [0, 0.036, -0.151], 2),
    ...watching(shown, 0.5, 0.29),
  ])),
]
