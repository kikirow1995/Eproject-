// Kitchen units, worktops and sinks. A base unit brings its own piece of worktop with it, so that a row of them is a kitchen as it stands: they
// are 0.6 deep and 0.91 high, and the wall units hang half a metre over them.

import type { LibThing } from '../library'
import { mm, type Again, type P2, type Shape, type V3 } from '../look3'
import { arc, drawn, flat, frame, hands, holed, oval, side, soft, square, tube, turned } from './outlines'
import { moved } from './struts'
import { CERAMIC, CHROME, CREAM, IRON, OAK, STAINLESS, TERRACOTTA } from './tones'
import { box, cut, family, lathe, rod, row } from './write'

const unit = family('item', 'Kitchen', 'KUN')
const sink = family('item', 'Kitchen', 'SNK')

const DOORS = { name: 'Doors', tone: '#8f9c92' }
const HANDLES = { name: 'Handles', tone: STAINLESS }
const WORKTOP = { name: 'Worktop', tone: OAK }
const PLINTH = '#565b5e'
/** What is seen between two doors, and the bottom of a sink. */
const GAP = '#3c4042'
const DEEP = '#90959a'
const PLUG = '#5d6266'
const BLUE_POT = '#a9b7ba'

/** Where the back of the doors is: of what stands on the floor, and of what hangs on the wall. */
const FRONT = 0.264
const HUNG = 0.134

/** A door, or the front of a deep drawer: a board with a frame of four pieces on it, its back at `z`. The upright ones run from top to bottom and stand a hair in front of those across, as they do on a door, and the edges are soft enough to catch the light. */
const door = (w: number, h: number, x: number, y: number, z: number, more: { again?: Again[] } = {}) => {
  const then = more.again ?? []
  return [
    box([w - 0.02, h - 0.02, 0.01], [x, y, z + 0.005], 't1', more),
    box([0.068, h, 0.022], [mm(x + 0.034 - w / 2), y, z + 0.011], 't1', { r: 0.007, again: [{ n: 2, by: [mm(w - 0.068), 0, 0] }, ...then] }),
    box([w - 0.116, 0.068, 0.02], [x, mm(y + 0.034 - h / 2), z + 0.01], 't1', { r: 0.007, again: [{ n: 2, by: [0, mm(h - 0.068), 0] }, ...then] }),
  ]
}
/** The handle of a door, and that of a drawer. */
const pull = (x: number, y: number, z: number, more = {}) => box([0.013, 0.16, 0.014], [x, y, z + 0.029], 't2', { r: 0.004, ...more })
const bar = (w: number, x: number, y: number, z: number, more = {}) => box([Math.min(0.32, w * 0.4), 0.013, 0.014], [x, y, z + 0.029], 't2', { r: 0.004, ...more })
/** One door as far as 0.6 wide, and two above that, with the handle at `hand`. */
const doors = (w: number, h: number, y: number, z: number, hand: number, x = 0, two = w > 0.65) => {
  const each = two ? w / 2 : w
  return [...door(each - 0.007, h, two ? x - each / 2 : x, y, z, two ? row(2, each) : {}), pull(two ? x - 0.038 : x + w / 2 - 0.038, hand, z, two ? row(2, 0.076) : {})]
}
/** A shallow drawer, and two deep ones for pans. */
const drawers = (w: number, x = 0) => [
  box([w - 0.007, 0.14, 0.022], [x, 0.795, FRONT + 0.011], 't1', { r: 0.003 }),
  ...door(w - 0.007, 0.28, x, 0.58, FRONT, row(2, 0, -0.286)),
  bar(w, x, 0.795, FRONT),
  bar(w, x, 0.686, FRONT, row(2, 0, -0.286)),
]
/** The dark behind the doors, which makes a line of the gap between two of them. */
const lining = (w: number, h: number, y: number, z: number) => box([w - 0.002, h, 0.004], [0, y, z - 0.002], GAP)
const plinth = (w: number) => box([w, 0.15, 0.5], [0, 0.075, -0.05], PLINTH)
/** A worktop from its side, `d` from back to front: soft along its front edge, and cut straight at its ends, so that no joint shows from one unit to the next. */
const nose = (d: number): P2[] => [[0.3 - d, -0.02], [0.295, -0.02], [0.3, -0.015], [0.3, 0.011], [0.2965, 0.0175], [0.289, 0.02], [0.3 - d, 0.02]]
const worktop = (w: number) => side(nose(0.6), w, [0, 0.89, 0], 't3')
/** The same with a hole in it, for a sink: a strip along the front, and the rest of it behind that. */
const cutOut = (w: number, hole: P2[]) => [side(nose(0.05), w, [0, 0.89, 0], 't3'), flat(holed(square(w, 0.55, 0, -0.025), hole), 0.04, [0, 0.89, 0], 't3')]

const BASE = { top: true, solid: true, tints: [DOORS, HANDLES, WORKTOP] } as const
/** Doors as they are on the plan: a strip along the front for each of `n`, which says which side of it is the front. */
const fronts = (w: number, n: number, x = 0, z = 0.282): P2[][] => Array.from({ length: n }, (_, i) => square(w / n, 0.036, x + ((i + 0.5) / n - 0.5) * w, z))
const base = (id: string, name: string, words: string, w: number, parts: Shape[], n = 1) =>
  unit(id, name, words, [w, 0.6, 0.91], { ...BASE, tints: [...BASE.tints], above: drawn(square(w, 0.6), ...fronts(w, n)) }, [plinth(w), box([w, 0.72, 0.56], [0, 0.51, -0.02], 't1'), lining(w, 0.71, 0.51, FRONT), worktop(w), ...parts])
const low = (w: number) => base(`kitchen-base-${w * 1000}`, `Kitchen base unit, ${w * 1000} mm`, 'kitchen cupboard cabinet carcass floor low worktop doors', w, doors(w, 0.71, 0.51, FRONT, 0.755), w > 0.65 ? 2 : 1)
const pans = (w: number) => base(`kitchen-drawers-${w * 1000}`, `Kitchen drawer unit, ${w * 1000} mm`, 'base pan cutlery cabinet worktop', w, drawers(w))
const high = (w: number) =>
  unit(`kitchen-wall-${w * 1000}`, `Kitchen wall unit, ${w * 1000} mm`, 'kitchen cupboard cabinet hanging high top doors', [w, 0.34, 0.72], { stands: 'wall', h: 1.4, tints: [DOORS, HANDLES] }, [
    box([w, 0.72, 0.3], [0, 0.36, -0.02], 't1'),
    lining(w, 0.71, 0.36, HUNG),
    ...doors(w, 0.71, 0.36, HUNG, 0.11),
  ])

/** The L of a corner unit, with its arms so deep. */
const bent = (a: number): P2[] => [[-0.45, -0.45], [0.45, -0.45], [0.45, a - 0.45], [a - 0.45, a - 0.45], [a - 0.45, 0.45], [-0.45, 0.45]]
/** The same in two boxes, so that on the drawing of a wall the arm in front does not cover the door of the one behind it. */
const arms = (a: number, h: number, y: number, tone: string) => [box([a, h, 0.9], [a / 2 - 0.45, y, 0], tone), box([0.9 - a, h, a], [a / 2, y, a / 2 - 0.45], tone)]

// ── What stands on the shelves ──
/** Two bowls, one in the other, and a pile of plates. */
const bowls = (x: number, y: number, z: number, tone: string) => lathe([[0.042, 0], [0.05, 0.012], [0.084, 0.046], [0.079, 0.049], [0.088, 0.078], [0.083, 0.078], [0.05, 0.036], [0, 0.03]], tone, { at: [x, y, z] })
const plates = (x: number, y: number, z: number, tone: string) => lathe([[0.066, 0], [0.114, 0.014], [0.09, 0.016], [0.114, 0.028], [0.09, 0.03], [0.114, 0.042], [0.09, 0.044], [0.114, 0.056], [0.107, 0.056], [0.072, 0.047], [0, 0.047]], tone, { at: [x, y, z] })

// ── Sinks ──

/** A tap with a bent neck, and a lever to one side: how high it goes, how far out it reaches, and where its foot is. */
const mixer = (h: number, reach: number, [x, y, z]: V3, tone: string) => {
  const r = reach / 2
  const top = h - r - 0.009
  const neck: P2[] = [...arc(r, top, r + 0.009, 180, 0, 7), [reach + 0.009, top - 0.05], [reach - 0.009, top - 0.05], ...arc(r, top, r - 0.009, 0, 180, 7), [0.009, 0.03], [-0.009, 0.03]]
  return [rod(0.026, 0.05, [x, y + 0.025, z], tone, { top: 0.022 }), side(neck, 0.018, [x, y, z], tone), box([0.078, 0.012, 0.018], [x + 0.053, y + 0.04, z], tone, { r: 0.004 })]
}
/** The same with a neck that is round, for where the tap is all there is to look at. */
const swan = (h: number, reach: number, [x, y, z]: V3, tone: string) => {
  const r = reach / 2
  const top = h - r - 0.01
  const [foot, , lever] = mixer(h, reach, [x, y, z], tone)
  return [foot, ...tube(0.01, [[0, 0.04], ...arc(r, top, r, 180, 0, 9), [reach, top - 0.05]].map(([out, up]): V3 => [x, y + up, z + out]), tone), lever]
}
const waste = (x: number, y: number, z: number) => lathe([[0.04, 0], [0.036, 0.003], [0, 0.003]], PLUG, { at: [x, y, z] })
/** The ridges that a drainer has. */
const ridges = (n: number, x: number, y: number) => cut([[-0.006, 0], [0.006, 0], [0, 0.005]], 0.34, [x, y, 0.02], CHROME, row(n, 0.07))
/** A base unit that is hollow at the top, where the bowl of a sink goes down into it. */
const under = (w: number, holes: P2[]) => [
  plinth(w),
  // its two sides and its back in one piece, with nothing inside for the bowl to run into
  flat([[-w / 2, -0.3], [w / 2, -0.3], [w / 2, 0.26], [w / 2 - 0.018, 0.26], [w / 2 - 0.018, -0.282], [0.018 - w / 2, -0.282], [0.018 - w / 2, 0.26], [-w / 2, 0.26]], 0.72, [0, 0.51, 0], 't1'),
  lining(w, 0.71, 0.51, FRONT),
  ...cutOut(w, holes),
  ...doors(w, 0.71, 0.51, FRONT, 0.755),
]
/** A bowl and a half, in one sheet of steel with its drainer: the holes in it, one after the other. */
const BOWL = soft(0.38, 0.39, 0.055, 4, -0.24, 0.02)
const FIRST = soft(0.33, 0.39, 0.05, 3, -0.285, 0.02)
const HALF = soft(0.16, 0.3, 0.04, 3, -0.015, 0.02)
/** The sheet they are in, so long and so deep, as two pieces that meet between the bowls: one outline can only have so many points. */
const sheet = (w: number, d: number, thick: number, y: number) => {
  const left = w / 2 - 0.1075
  return [flat(holed(square(left, d, left / 2 - w / 2), FIRST), thick, [0, y, 0], STAINLESS), flat(holed(square(w - left, d, left / 2), HALF), thick, [0, y, 0], STAINLESS)]
}
/** A stone sink with its front to be seen, its foot at `y`. */
const stone = (y: number, z: number) => [
  flat(holed(soft(0.596, 0.46, 0.018, 2), soft(0.525, 0.385, 0.035, 4)), 0.25, [0, y + 0.125, z], CERAMIC),
  box([0.56, 0.02, 0.42], [0, y + 0.035, z], '#e3e4e1'),
  waste(0, mm(y + 0.045), z),
]

/** What is in a sink and on it, as it is on the plan: the wastes of its bowls, its tap, and so many ridges from `x` on. */
const inIt = (wastes: number[], [x, z]: P2, ridge = 0, from = 0): P2[][] => [
  ...wastes.map((a) => oval(0.04, 0.04, 8, a, 0.02)),
  ...Array.from({ length: ridge }, (_, i) => square(0.01, 0.34, from + i * 0.07, 0.02)),
  oval(0.026, 0.026, 8, x, z),
  square(0.078, 0.018, x + 0.053, z),
  square(0.018, 0.17, x, z + 0.085),
]

// The sinks have a symbol of their own on the plan: what is cut out of a board would have a line on it, from its edge to the bowl. "Kitchen sink" is said
// in full among their words, as "kitchen cupboard" is among those of the units, though a word of it is in the name: what is typed counts for more where it
// is said in that very order.
const sinks: LibThing[] = [
  ...hands(
    sink('sink-unit', 'Sink unit, drainer on the right', 'kitchen sink base cupboard single bowl stainless steel inset mixer tap washing up 1000', [1, 0.6, 1.246], { solid: true, tints: [DOORS, HANDLES, WORKTOP], above: drawn(square(1, 0.6), soft(0.94, 0.49, 0.035, 3), BOWL, ...inIt([-0.24], [-0.24, -0.21], 4, 0.09)) }, [
      ...under(1, square(0.4, 0.41, -0.24, 0.02)),
      flat(holed(soft(0.94, 0.49, 0.035, 3), BOWL), 0.17, [0, 0.831, 0], STAINLESS),
      box([0.42, 0.012, 0.42], [-0.24, 0.744, 0.02], DEEP),
      waste(-0.24, 0.75, 0.02),
      ridges(4, 0.09, 0.916),
      ...mixer(0.33, 0.17, [-0.24, 0.916, -0.21], CHROME),
    ]),
    'sink-unit-left',
    'Sink unit, drainer on the left',
  ),
  ...hands(
    sink('sink-unit-half', 'Sink unit, bowl and a half, drainer right', 'kitchen sink base cupboard 1.5 one double stainless steel inset mixer tap washing up 1000', [1, 0.6, 1.246], { solid: true, tints: [DOORS, HANDLES, WORKTOP], above: drawn(square(1, 0.6), square(0.94, 0.49), FIRST, HALF, ...inIt([-0.285, -0.015], [-0.09, -0.21], 4, 0.15)) }, [
      ...under(1, square(0.52, 0.41, -0.192, 0.02)),
      ...sheet(0.94, 0.49, 0.17, 0.831),
      box([0.54, 0.012, 0.42], [-0.19, 0.744, 0.02], DEEP),
      waste(-0.285, 0.75, 0.02),
      waste(-0.015, 0.75, 0.02),
      ridges(4, 0.15, 0.916),
      ...mixer(0.33, 0.17, [-0.09, 0.916, -0.21], CHROME),
    ]),
    'sink-unit-half-left',
    'Sink unit, bowl and a half, drainer left',
  ),
  sink('sink-unit-butler', 'Sink unit, butler sink', 'kitchen sink utility base cupboard belfast ceramic white stone farmhouse mixer tap 600', [0.6, 0.6, 1.24], { solid: true, tints: [DOORS, HANDLES, WORKTOP], above: drawn(square(0.6, 0.14, 0, -0.23), square(0.6, 0.46, 0, 0.07), soft(0.525, 0.385, 0.035, 4, 0, 0.07), oval(0.04, 0.04, 8, 0, 0.07), ...inIt([], [0, -0.23])) }, [
    plinth(0.6),
    box([0.6, 0.48, 0.56], [0, 0.39, -0.02], 't1'),
    box([0.6, 0.24, 0.14], [0, 0.75, -0.23], 't1'),
    lining(0.6, 0.47, 0.39, FRONT),
    ...doors(0.6, 0.47, 0.39, FRONT, 0.51, 0, true),
    box([0.6, 0.04, 0.14], [0, 0.89, -0.23], 't3', { r: 0.004 }),
    ...stone(0.635, 0.07),
    ...mixer(0.33, 0.2, [0, 0.91, -0.23], CHROME),
  ]),
  ...hands(
    sink('sink-inset', 'Sink, inset, drainer on the right', 'kitchen sink stainless steel single bowl mixer tap drop in worktop washing up', [0.95, 0.5, 0.342], { stands: 'top', above: drawn(soft(0.95, 0.5, 0.035, 3), BOWL, ...inIt([-0.24], [-0.24, -0.212], 5, 0.075)) }, [
      flat(holed(soft(0.95, 0.5, 0.035, 3), BOWL), 0.012, [0, 0.006, 0], STAINLESS),
      box([0.4, 0.003, 0.41], [-0.24, 0.0015, 0.02], '#7b8085'),
      waste(-0.24, 0.003, 0.02),
      ridges(5, 0.075, 0.012),
      ...mixer(0.33, 0.17, [-0.24, 0.012, -0.212], CHROME),
    ]),
    'sink-inset-left',
    'Sink, inset, drainer on the left',
  ),
  ...hands(
    sink('sink-inset-half', 'Sink, inset, bowl and a half, drainer right', 'kitchen sink stainless steel 1.5 one double mixer tap drop in worktop washing up', [0.95, 0.5, 0.342], { stands: 'top', above: drawn(square(0.95, 0.5), FIRST, HALF, ...inIt([-0.285, -0.015], [-0.09, -0.212], 4, 0.15)) }, [
      ...sheet(0.95, 0.5, 0.012, 0.006),
      box([0.54, 0.003, 0.41], [-0.19, 0.0015, 0.02], '#7b8085'),
      waste(-0.285, 0.003, 0.02),
      waste(-0.015, 0.003, 0.02),
      ridges(4, 0.15, 0.012),
      ...mixer(0.33, 0.17, [-0.09, 0.012, -0.212], CHROME),
    ]),
    'sink-inset-half-left',
    'Sink, inset, bowl and a half, drainer left',
  ),
  sink('sink-butler', 'Butler sink', 'belfast kitchen utility ceramic white stone farmhouse laundry brackets', [0.596, 0.46, 0.29], { stands: 'wall', h: 0.61, above: drawn(soft(0.596, 0.46, 0.018, 2), soft(0.525, 0.385, 0.035, 4), oval(0.04, 0.04, 8)) }, [
    ...stone(0.04, 0),
    box([0.04, 0.04, 0.42], [-0.2, 0.02, -0.02], IRON, row(2, 0.4)),
  ]),
  sink('tap-kitchen', 'Mixer tap, kitchen', 'sink swan neck single lever chrome faucet', [0.118, 0.206, 0.33], { stands: 'top', tints: [{ name: 'Metal', tone: CHROME }], above: drawn(...inIt([], [-0.033, -0.077])) }, swan(0.33, 0.17, [-0.033, 0, -0.077], 't1')),
]

// ── What stands about on a worktop ──

const WOODEN = { name: 'Wood', tone: OAK }
/** A jar with a wooden lid, and a label on the front of it. */
const jar = (x: number, r: number, h: number) => [rod(r, h, [x, h / 2, 0], 't1'), rod(mm(r + 0.003), 0.018, [x, h + 0.009, 0], 't2'), box([0.03, 0.02, 0.02], [x, h + 0.026, 0], 't2', { r: 0.008 }), ...[-1, 1].map((k) => box([0.025, 0.034, 0.004], [x + k * 0.012, h * 0.52, r - 0.003], '#c2ae8f', { turn: [0, k * 15, 0] }))]
/** A plate that stands on its edge in a rack. */
const plate = (x: number, r: number) => rod(r, 0.008, [x, r + 0.012, 0], CERAMIC, { turn: [90, 82, 0] })
/** A pan: how far out its rim is, how high it is, and the length of its handle, which goes out so many degrees round from the front. */
const saucepan = (x: number, z: number, r: number, h: number, long: number, round: number) => [
  lathe([[r * 0.86, 0], [r, 0.02], [r, h], [r - 0.004, h], [r * 0.93, 0.014]], STAINLESS, { at: [x, 0, z] }),
  lathe([[r * 0.94, 0.014], [0, 0.014]], '#4b4e51', { at: [x, 0, z] }),
  ...turned(round, [x, 0, z], [box([0.024, 0.014, long], [0, h * 0.82, r + long / 2 - 0.004], '#26282b', { r: 0.006 })]),
]
/** A bread bin from its side: its front is round. */
const LOAF: P2[] = [[-0.125, 0], [0.125, 0], [0.125, 0.055], [0.112, 0.115], [0.075, 0.165], [0.02, 0.195], [-0.125, 0.2]]

const things: LibThing[] = [
  unit('bread-bin', 'Bread bin', 'loaf crock box roll top worktop counter', [0.38, 0.263, 0.2], { stands: 'top', tints: [{ name: 'Bin', tone: '#e9e6dc' }, WOODEN] }, moved([0, 0, -0.006], [
    side(LOAF.map(([z, y]): P2 => [z * 0.97, y * 0.97]), 0.35, [0, 0, 0], 't1'),
    side(LOAF, 0.016, [-0.182, 0, 0], 't2', row(2, 0.364)),
    box([0.34, 0.004, 0.01], [0, 0.056, 0.1215], '#a8a598'),
    box([0.1, 0.016, 0.022], [0, 0.085, 0.127], 't2', { r: 0.006 }),
  ])),
  unit('kitchen-jars', 'Jars, three', 'tea coffee sugar canisters storage tins worktop counter shelf', [0.367, 0.116, 0.201], { stands: 'top', tints: [{ name: 'Jars', tone: '#dfe3df' }, WOODEN] }, [...jar(-0.126, 0.055, 0.165), ...jar(0.009, 0.05, 0.14), ...jar(0.134, 0.046, 0.115)]),
  unit('kitchen-boards', 'Chopping boards and a pot of spoons', 'cutting bread utensils wooden worktop counter', [0.523, 0.173, 0.4], { stands: 'top', tints: [WOODEN, { name: 'Pot', tone: '#8fa3a3' }] }, moved([-0.012, 0, -0.006], [
    cut([[-0.12, 0], [0.12, 0], [0.13, 0.012], [0.13, 0.27], [0.11, 0.3], [0.026, 0.315], [0.022, 0.4], [-0.022, 0.4], [-0.026, 0.315], [-0.11, 0.3], [-0.13, 0.27], [-0.13, 0.012]], 0.02, [-0.12, 0.002, -0.022], 't1', { turn: [-7, 0, 0] }),
    rod(0.152, 0.018, [0.02, 0.153, 0.016], '#7a5236', { turn: [83, 0, 0] }),
    lathe([[0.05, 0], [0.058, 0.02], [0.058, 0.13], [0.062, 0.14], [0.055, 0.14], [0.05, 0.03], [0, 0.03]], 't2', { at: [0.19, 0, 0.03] }),
    ...[[0.172, 0.02, -9, 20], [0.2, 0.012, 7, -12], [0.196, 0.044, 12, 40], [0.18, 0.045, -4, 70]].flatMap(([x, z, lean, round], i) => [
      box([0.01, 0.24, 0.007], [mm(x + lean * 0.0021), 0.155, z], i % 2 ? '#b98d5c' : '#c9a26a', { turn: [0, round, -lean] }),
      box([0.042, 0.06, 0.009], [mm(x + lean * 0.0047), mm(0.29 + i * 0.004), z], i % 2 ? '#b98d5c' : '#c9a26a', { r: 0.004, turn: [0, round, -lean] }),
    ]),
  ])),
  unit('dish-rack', 'Dish rack with plates', 'draining drainer washing up crockery cups worktop sink', [0.42, 0.32, 0.252], { stands: 'top', tints: [{ name: 'Rack', tone: STAINLESS }] }, [
    box([0.42, 0.012, 0.32], [0, 0.006, 0], '#dfe2e1', { r: 0.004 }),
    ...frame(0.4, 0.3, 0.008, 0.008, [0, 0.09, 0], 't1', { turn: [90, 0, 0] }),
    box([0.008, 0.08, 0.008], [-0.196, 0.05, -0.146], 't1', { again: [{ n: 4, by: [0.131, 0, 0] }, { n: 2, by: [0, 0, 0.292] }] }),
    ...[0, 1, 2, 3, 4].map((i) => plate(-0.15 + i * 0.045, i > 2 ? 0.095 : 0.12)),
    lathe([[0.036, 0.014], [0.042, 0.03], [0.034, 0.1], [0, 0.1]], '#8fa3a3', { at: [0.13, 0, -0.065], ...row(2, 0, 0, 0.12) }),
  ]),
  unit('saucepans', 'Saucepan and frying pan', 'pots pans cookware hob cooker stove', [0.55, 0.429, 0.138], { stands: 'top' }, moved([-0.005, 0, -0.045], [
    ...saucepan(-0.15, -0.06, 0.1, 0.1, 0.17, -25),
    ...saucepan(0.15, -0.04, 0.13, 0.05, 0.19, 20),
    lathe([[0.102, 0.1], [0.098, 0.108], [0.03, 0.118], [0, 0.118]], '#b9bec1', { at: [-0.15, 0, -0.06] }),
    box([0.03, 0.022, 0.03], [-0.15, 0.127, -0.06], '#26282b', { r: 0.009 }),
  ])),
]

export const KITCHEN: LibThing[] = [
  ...[0.3, 0.4, 0.5, 0.6, 0.8, 1].map(low),
  ...[0.5, 0.6, 0.8, 1].map(pans),
  unit('kitchen-base-corner', 'Kitchen base unit, corner', 'cupboard cabinet carousel l shaped 900 worktop', [0.9, 0.9, 0.91], { ...BASE, tints: [...BASE.tints], above: drawn(bent(0.6), square(0.3, 0.036, 0.3, 0.132), square(0.036, 0.3, 0.132, 0.3)) }, [
    ...arms(0.5, 0.15, 0.075, PLINTH),
    ...arms(0.56, 0.72, 0.51, 't1'),
    flat([[-0.45, -0.45], [0.45, -0.45], [0.45, 0.1], [0.15, 0.1], [0.15, 0.15], [0.1, 0.15], [0.1, 0.45], [-0.45, 0.45]], 0.04, [0, 0.89, 0], 't3'),
    ...[0, 90].flatMap((q) => turned(q, [q ? -0.15 : 0.3, 0, q ? 0.3 : -0.15], [side(nose(0.05), 0.3, [0, 0.89, 0], 't3')])),
    // its two doors fold together, and there is one handle to both of them
    ...turned(0, [0.293, 0, 0.114], [lining(0.314, 0.71, 0.51, 0), ...door(0.308, 0.71, 0, 0.51, 0), pull(0.116, 0.755, 0)]),
    ...turned(90, [0.114, 0, 0.293], [lining(0.314, 0.71, 0.51, 0), ...door(0.308, 0.71, 0, 0.51, 0)]),
  ]),
  unit('kitchen-base-oven', 'Kitchen base unit, for an oven', 'housing built under hob cooker cabinet space gap 600 worktop', [0.6, 0.6, 0.91], { ...BASE, tints: [...BASE.tints] }, [
    plinth(0.6),
    box([0.018, 0.72, 0.56], [-0.291, 0.51, -0.02], 't1', row(2, 0.582)),
    box([0.564, 0.72, 0.01], [0, 0.51, -0.295], '#6d7276'),
    box([0.564, 0.1, 0.54], [0, 0.2, -0.02], 't1'),
    box([0.593, 0.1, 0.026], [0, 0.205, FRONT + 0.009], 't1', { r: 0.003 }),
    worktop(0.6),
  ]),
  ...[0.3, 0.4, 0.5, 0.6, 0.8, 1].map(high),
  unit('kitchen-wall-corner', 'Kitchen wall unit, corner', 'cupboard cabinet hanging high top diagonal door', [0.6, 0.6, 0.72], { stands: 'wall', h: 1.4, tints: [DOORS, HANDLES], above: drawn([[-0.3, -0.3], [0.3, -0.3], [0.3, -0.02], [-0.02, 0.3], [-0.3, 0.3]], [[0, 0.28], [0.28, 0], [0.297, 0.017], [0.017, 0.297]]) }, [
    box([0.28, 0.72, 0.6], [-0.16, 0.36, 0], 't1'),
    // its corner is cut off short: on the drawing of a wall, what comes nearest is what is seen, and that is to be the door
    flat([[-0.02, -0.3], [0.3, -0.3], [0.3, -0.02], [-0.006, 0.286], [-0.02, 0.286]], 0.72, [0, 0.36, 0], 't1'),
    ...turned(45, [0.14, 0, 0.14], [lining(0.41, 0.71, 0.36, 0.004), ...door(0.4, 0.71, 0, 0.36, 0.004), pull(0.162, 0.11, 0.004)]),
  ]),
  unit('kitchen-wall-glass', 'Kitchen wall unit, glass doors', 'glazed cupboard cabinet hanging high top display crockery 800', [0.8, 0.34, 0.72], { stands: 'wall', h: 1.4, tints: [DOORS, HANDLES, { name: 'Inside', tone: CREAM }] }, [
    box([0.76, 0.68, 0.01], [0, 0.36, -0.165], 't3'),
    box([0.02, 0.72, 0.3], [-0.39, 0.36, -0.02], 't1', row(2, 0.78)),
    box([0.76, 0.02, 0.3], [0, 0.01, -0.02], 't1', row(2, 0, 0.7)),
    box([0.76, 0.016, 0.26], [0, 0.245, -0.03], 't3', row(2, 0, 0.225)),
    ...frame(0.393, 0.71, 0.055, 0.024, [-0.2, 0.36, 0.143], 't1', row(2, 0.4)),
    box([0.285, 0.014, 0.012], [-0.2, 0.245, 0.144], 't1', { again: [{ n: 2, by: [0.4, 0, 0] }, { n: 2, by: [0, 0.225, 0] }] }),
    pull(-0.03, 0.12, HUNG, row(2, 0.06)),
    plates(-0.24, 0.02, -0.03, CERAMIC),
    bowls(0.18, 0.02, -0.03, BLUE_POT),
    rod(0.034, 0.1, [-0.27, 0.303, -0.02], '#c9d6da', { top: 0.04, ...row(2, 0.1) }),
    rod(0.04, 0.085, [0.14, 0.296, -0.02], CERAMIC, row(2, 0.1)),
    bowls(-0.18, 0.478, -0.03, CERAMIC),
  ]),
  unit('kitchen-tall', 'Kitchen tall unit, larder', 'pantry cupboard cabinet full height food store broom fridge housing 600', [0.6, 0.6, 2.12], { solid: true, tints: [DOORS, HANDLES] }, [
    plinth(0.6),
    box([0.6, 1.97, 0.56], [0, 1.135, -0.02], 't1'),
    lining(0.6, 1.96, 1.135, FRONT),
    ...door(0.593, 0.71, 0, 0.51, FRONT),
    ...door(0.593, 1.244, 0, 1.493, FRONT),
    pull(0.262, 0.755, FRONT, row(2, 0, 0.25)),
  ]),
  unit('kitchen-tall-oven', 'Kitchen tall unit, for an oven', 'housing built in double eye level cupboard cabinet full height space gap 600', [0.6, 0.6, 2.12], { solid: true, tints: [DOORS, HANDLES] }, [
    plinth(0.6),
    box([0.6, 0.58, 0.56], [0, 0.44, -0.02], 't1'),
    box([0.6, 0.78, 0.56], [0, 1.73, -0.02], 't1'),
    // the place for it: 0.6 high, and as deep as the unit
    box([0.018, 0.61, 0.56], [-0.291, 1.035, -0.02], 't1', row(2, 0.582)),
    box([0.564, 0.61, 0.01], [0, 1.035, -0.295], '#6d7276'),
    lining(0.6, 0.57, 0.44, FRONT),
    lining(0.6, 0.77, 1.73, FRONT),
    ...door(0.593, 0.284, 0, 0.297, FRONT, row(2, 0, 0.288)),
    ...door(0.593, 0.77, 0, 1.73, FRONT),
    bar(0.6, 0, 0.405, FRONT, row(2, 0, 0.288)),
    pull(0.262, 1.45, FRONT),
  ]),
  unit('kitchen-island', 'Kitchen island', 'breakfast bar base units centre middle block overhang stools worktop', [2, 1, 0.91], { ...BASE, tints: [...BASE.tints], above: drawn(square(2, 1), square(1.96, 0.598, 0, 0.129), ...fronts(0.98, 1, -0.49, 0.446), ...fronts(0.98, 2, 0.49, 0.446)) }, [
    box([1.86, 0.15, 0.52], [0, 0.075, 0.15], PLINTH),
    box([1.96, 0.72, 0.6], [0, 0.51, 0.13], 't1'),
    ...turned(0, [0, 0, 0.17], [lining(1.96, 0.71, 0.51, FRONT), ...drawers(0.98, -0.49), ...doors(0.98, 0.71, 0.51, FRONT, 0.755, 0.49)]),
    // panels on the side where people sit
    box([1.956, 0.09, 0.018], [0, 0.2, -0.176], 't1', { r: 0.006, ...row(2, 0, 0.62) }),
    box([0.09, 0.71, 0.02], [-0.933, 0.51, -0.177], 't1', { r: 0.006, ...row(4, 0.622) }),
    box([2, 0.04, 1], [0, 0.89, 0], 't3', { r: 0.005 }),
  ]),
  ...[1, 2, 3].map((w) => unit(`worktop-${w}`, `Worktop, ${w} m`, `kitchen counter bench top surface length metre over appliances laminate wood granite ${w}m ${w}000`, [w, 0.62, 0.042], { h: 0.871, top: true, tints: [WORKTOP] }, [box([w, 0.042, 0.62], [0, 0.021, 0], 't1', { r: 0.005 })])),
  unit('kitchen-shelves', 'Kitchen shelves, open', 'wall hanging boards brackets crockery jars bowls plates display', [1, 0.25, 0.5], { stands: 'wall', h: 1.4, tints: [{ name: 'Wood', tone: OAK }], above: drawn(square(1, 0.25), ...[0, 1, 2, 3].map((i) => oval(0.04, 0.04, 8, i * 0.11 - 0.38, 0.005)), oval(0.088, 0.088, 12, 0.3, 0.005)) }, [
    box([1, 0.03, 0.24], [0, 0.025, 0.005], 't1', { r: 0.004, ...row(2, 0, 0.34) }),
    side([[-0.125, 0], [0.04, 0], [0.04, 0.01], [-0.117, 0.01], [-0.117, 0.16], [-0.125, 0.16]], 0.03, [-0.36, 0, 0], IRON, { again: [{ n: 2, by: [0.72, 0, 0] }, { n: 2, by: [0, 0.34, 0] }] }),
    plates(-0.34, 0.04, 0.005, CERAMIC),
    bowls(-0.1, 0.04, 0.005, BLUE_POT),
    rod(0.045, 0.13, [0.12, 0.105, 0.005], '#d8cdb4', row(3, 0.12)),
    rod(0.036, 0.025, [0.12, 0.1825, 0.005], 't1', row(3, 0.12)),
    bowls(0.3, 0.38, 0.005, CERAMIC),
    rod(0.04, 0.085, [-0.38, 0.4225, 0.005], TERRACOTTA, row(4, 0.11)),
  ]),
  ...sinks,
  ...things,
]
