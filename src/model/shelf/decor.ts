// What a room is dressed with when the furniture is in: rugs, curtains, pictures, plants, toys, instruments and games.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { arc, bow, drawn, flat, frame, holed, oval, side, soft, square, turned } from './outlines'
import { bar, board, facet, moved } from './struts'
import { BLACK, BRASS, CHARCOAL, CHROME, DARK_GLASS, DEEP_LEAF, FERN, GLASS, IRON, LEAF, LINEN, MUSTARD, NAVY, OAK, OATMEAL, PINE, RUST, SAGE, SOIL, TEAL, TERRACOTTA, WALNUT, WHITE } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const rug = family('item', 'Rugs and curtains', 'RUG')
const curtain = family('item', 'Rugs and curtains', 'CUR')

/** A round thing on the front of another, and one that lies across. */
const FACING: V3 = [90, 0, 0]
const ACROSS: V3 = [90, 90, 0]
const RAD = Math.PI / 180

/** What stands up, leaning back so many degrees, and then moved to its place. None of it may be turned but forward or back. */
const leaning = (deg: number, to: V3, parts: Shape[]): Shape[] => {
  const [s, c] = [Math.sin(deg * RAD), Math.cos(deg * RAD)]
  return parts.map((p) => ({ ...p, at: [mm(p.at[0] + to[0]), mm(p.at[1] * c + p.at[2] * s + to[1]), mm(p.at[2] * c - p.at[1] * s + to[2])], turn: [(p.turn?.[0] ?? 0) - deg, 0, 0], ...(p.again ? { again: p.again.map((g) => ('by' in g ? { n: g.n, by: [g.by[0], mm(g.by[1] * c), mm(-g.by[1] * s)] as V3 } : g)) } : {}) }))
}

// ── Rugs ──

const FIELD = { name: 'Middle', tone: '#8c9c9f' }
const BORDER = { name: 'Border', tone: NAVY }
/** A diamond that lies flat, so wide and so deep. */
const lozenge = (w: number, d: number, x: number, y: number, z: number, tone: string, more = {}) => flat([[w / 2, 0], [0, d / 2], [-w / 2, 0], [0, -d / 2]], 0.004, [x, y, z], tone, more)
/** A woven rug: a border, a pale line, and a row of diamonds along the middle. */
const woven = (id: string, name: string, words: string, w: number, d: number, n: number) => {
  const across = w > d
  const [long, short] = [Math.max(w, d), Math.min(w, d)]
  const step = mm((long - 0.4) / n)
  const at = mm(-(step * (n - 1)) / 2)
  const more = n > 1 ? (across ? row(n, step) : row(n, 0, 0, step)) : {}
  const [a, b] = [step * 0.92, (short - 0.36) * 0.8]
  const [x, z] = across ? [at, 0] : [0, at]
  const each = (k: number, y: number, tone: string) => lozenge((across ? a : b) * k, (across ? b : a) * k, x, y, z, tone, more)
  return rug(id, name, `carpet mat floor woven wool pattern living bedroom ${words}`, [w, d, 0.018], { tints: [FIELD, BORDER, { name: 'Pattern', tone: OATMEAL }] }, [
    box([w, 0.008, d], [0, 0.004, 0], 't2', { r: 0.003 }),
    box([w - 0.16, 0.01, d - 0.16], [0, 0.005, 0], 't3', { r: 0.002 }),
    box([w - 0.2, 0.012, d - 0.2], [0, 0.006, 0], 't1', { r: 0.002 }),
    each(1, 0.012, 't3'),
    each(0.72, 0.014, 't2'),
    each(0.36, 0.016, 't3'),
  ])
}

const rugs: LibThing[] = [
  woven('rug-small', 'Rug, small, 1.7 by 1.2', 'hall', 1.7, 1.2, 3),
  woven('rug-medium', 'Rug, medium, 2.3 by 1.6', 'lounge', 2.3, 1.6, 3),
  woven('rug-large', 'Rug, large, 2.9 by 2', 'lounge dining', 2.9, 2, 4),
  woven('rug-runner', 'Rug, runner, 2.3 by 0.7', 'hallway landing stairs long narrow', 0.7, 2.3, 5),
  rug('rug-round', 'Rug, round, 1.5', 'carpet mat floor circle woven jute living bedroom', [1.5, 1.5, 0.018], { tints: [FIELD, BORDER, { name: 'Pattern', tone: OATMEAL }] }, [
    flat(oval(0.75, 0.75, 32), 0.008, [0, 0.004, 0], 't2'),
    flat(oval(0.67, 0.67, 32), 0.012, [0, 0.006, 0], 't3'),
    flat(oval(0.63, 0.63, 32), 0.014, [0, 0.007, 0], 't1'),
    rod(0.36, 0.016, [0, 0.008, 0], 't3'),
    rod(0.32, 0.018, [0, 0.009, 0], 't2'),
  ]),
  rug('mat-door', 'Door mat', 'coir bristle welcome entrance hall porch rubber', [0.75, 0.45, 0.018], { tints: [{ name: 'Mat', tone: '#a5855a' }] }, [
    box([0.75, 0.01, 0.45], [0, 0.005, 0], '#3a3a3c', { r: 0.003 }),
    box([0.69, 0.012, 0.39], [0, 0.01, 0], 't1', { r: 0.004 }),
    ...[-0.155, 0.155].map((z) => box([0.6, 0.002, 0.012], [0, 0.017, z], '#3f342a')),
    ...[-0.306, 0.306].map((x) => box([0.012, 0.002, 0.322], [x, 0.017, 0], '#3f342a')),
  ]),
  rug('mat-bath', 'Bath mat', 'bathroom shower towelling cotton step', [0.8, 0.5, 0.02], { tints: [{ name: 'Mat', tone: '#e3e4e0' }] }, [
    box([0.8, 0.014, 0.5], [0, 0.007, 0], 't1', { r: 0.006 }),
    box([0.7, 0.012, 0.04], [0, 0.014, -0.18], 't1', { r: 0.005, ...row(7, 0, 0, 0.06) }),
  ]),
]

// ── Curtains and blinds ──

const CLOTH = { name: 'Cloth', tone: OATMEAL }
const POLE = { name: 'Pole', tone: IRON }
/** Cloth that hangs in folds from x0 to x1, so long, every other fold a little nearer: they are narrower at the top, where they are gathered, and there is more of the cloth behind them. */
const folds = (x0: number, x1: number, long: number, wide: number) => {
  const n = Math.round((x1 - x0) / wide)
  const step = (x1 - x0) / n
  const one = (r: number, i: number, z: number) => lathe([[r, 0], [r * 0.8, long - 0.004], [0, long]], 't1', { at: [mm(x0 + step * (i + 0.5)), 0, z], ...row(Math.ceil((n - i) / 2), step * 2) })
  return [one(0.04, 0, 0.021), one(0.04, 1, -0.003), box([x1 - x0 - 0.02, long - 0.03, 0.012], [(x0 + x1) / 2, long / 2 - 0.003, -0.003], 't1')]
}
/** The pole that they hang from, with a knob at each end and what holds it to the wall. */
const pole = (w: number, y: number) => [
  rod(0.014, w - 0.08, [0, y, 0.009], 't2', { turn: ACROSS }),
  box([0.05, 0.05, 0.05], [-w / 2 + 0.025, y, 0.009], 't2', { r: 0.024, ...row(2, w - 0.05) }),
  box([0.02, 0.02, 0.07], [0.12 - w / 2, y - 0.006, -0.026], 't2', row(2, w - 0.24)),
]
/** How long they are: down to the floor, or to under the sill of a window. */
const [FLOOR, SILL] = [2.16, 1.36]
const pair = (w: number, long: number, shut: boolean) => {
  const [short, at] = [long < 2, mm(Math.max(0.26, w * 0.15))]
  const cloth = shut ? folds(0.06 - w / 2, w / 2 - 0.06, long, 0.12) : [...folds(0.07 - w / 2, 0.07 - w / 2 + at, long, 0.055), ...folds(w / 2 - 0.07 - at, w / 2 - 0.07, long, 0.055)]
  return curtain(`curtains${short ? '-short' : ''}${shut ? '-closed' : ''}-${w * 1000}`, `Curtains, ${short ? 'short, ' : ''}${shut ? 'closed' : 'open'}, ${w} m wide`, `drapes pair window pole living bedroom ${short ? 'kitchen sill' : 'full length'}${shut ? ' drawn shut' : ''}`, [w, 0.122, mm(long + 0.025)], { stands: 'wall', h: short ? 0.82 : 0.02, tints: [CLOTH, POLE] }, [...cloth, ...pole(w, long)])
}

const BLIND = { name: 'Blind', tone: LINEN }
const SHADE = 'window shade kitchen office bathroom'
const roller = (w: number) => curtain(`blind-roller-${w * 1000}`, `Blind, roller, ${w} m wide`, `${SHADE} blackout pull chain`, [w, 0.06, 0.78], { stands: 'wall', h: 1.36, tints: [BLIND] }, [
  rod(0.024, w - 0.024, [0, 0.75, 0], 't1', { turn: ACROSS }),
  box([0.012, 0.06, 0.06], [0.006 - w / 2, 0.75, 0], WHITE, { r: 0.004, ...row(2, w - 0.012) }),
  box([w - 0.05, 0.72, 0.004], [0, 0.385, 0.022], 't1'),
  box([w - 0.05, 0.026, 0.014], [0, 0.013, 0.022], 't1', { r: 0.005 }),
  rod(0.003, 0.6, [w / 2 - 0.016, 0.44, 0.026], CHROME),
])
/** Slats that lie across, tilted, with two tapes that hold them. */
const venetian = (w: number) => curtain(`blind-venetian-${w * 1000}`, `Blind, venetian, ${w} m wide`, `${SHADE} slats slatted wood wooden`, [w, 0.06, 1.25], { stands: 'wall', h: 0.9, tints: [{ ...BLIND, tone: OAK }], above: drawn(square(w, 0.06), square(w - 0.04, 0.03, 0, 0.004)) }, [
  box([w, 0.05, 0.06], [0, 1.225, 0], 't1', { r: 0.004 }),
  box([w - 0.02, 0.004, 0.05], [0, 0.07, 0], 't1', { turn: [28, 0, 0], ...row(22, 0, 0.051) }),
  box([w - 0.02, 0.02, 0.05], [0, 0.01, 0], 't1', { r: 0.004 }),
  box([0.018, 1.2, 0.002], [0.16 - w / 2, 0.61, 0.026], '#e6e2d8', row(2, w - 0.32)),
  rod(0.004, 0.75, [w / 2 - 0.05, 0.84, 0.026], 't1'),
])
/** Strips that hang down side by side, each a little over the next: every other one is turned a little more, or they would be one plain sheet. */
const vertical = (w: number, long: number, h: number, name: string, words: string) => {
  const n = Math.round((w - 0.02) / 0.105)
  const step = mm((w - 0.13) / (n - 1))
  const strip = (i: number): P2[] => [[-0.062, -0.01], [-0.061, -0.014], [0.062, 0.01], [0.061, 0.014]].map(([x, z]) => [x + (i - (n - 1) / 2) * step, z])
  return curtain(`blind-vertical-${w * 1000}`, `Blind, vertical, ${name}`, `${SHADE} strips louvre ${words}`, [w, 0.05, long], { stands: 'wall', h, tints: [BLIND], above: drawn(square(w, 0.05), ...Array.from({ length: n }, (_, i) => strip(i))) }, [
    box([w, 0.044, 0.05], [0, long - 0.022, 0], WHITE, { r: 0.005 }),
    ...[-4, -17].map((q, i) => box([0.127, long - 0.04, 0.003], [mm(-((n - 1) * step) / 2 + i * step), (long - 0.04) / 2, 0], 't1', { turn: [0, q, 0], ...row(Math.ceil((n - i) / 2), step * 2) })),
  ])
}

const curtains: LibThing[] = [
  ...[1.2, 1.8, 2.4, 3].map((w) => pair(w, FLOOR, false)),
  ...[1.2, 1.8, 2.4, 3].map((w) => pair(w, FLOOR, true)),
  ...[1.2, 1.8].map((w) => pair(w, SILL, false)),
  ...[0.6, 1.2, 1.8].map(roller),
  ...[0.6, 1.2, 1.8].map(venetian),
  vertical(1.2, 1.3, 0.85, '1.2 m wide', 'meeting room'),
  vertical(1.8, 2.05, 0.05, '1.8 m wide, for a door', 'patio french conservatory'),
  curtain('curtain-shower', 'Shower curtain, 1.6 m wide', 'bathroom bath rail rings', [1.6, 0.104, 1.93], { stands: 'floor', h: 0.1, tints: [{ name: 'Curtain', tone: '#dfe5e4' }] }, moved([0, 0, -0.009], [
    ...folds(-0.76, 0.02, 1.86, 0.065),
    rod(0.012, 1.58, [0, 1.905, 0.009], CHROME, { turn: ACROSS }),
    box([0.012, 0.05, 0.05], [-0.794, 1.905, 0.009], CHROME, { r: 0.004, ...row(2, 1.588) }),
    box([0.006, 0.08, 0.036], [-0.7, 1.885, 0.009], CHROME, row(6, 0.13)),
  ])),
  curtain('shutters-1200', 'Window shutters, 1.2 m wide', 'plantation louvres slats wooden inside bay', [1.2, 0.07, 1.2], { stands: 'wall', h: 0.9, tints: [{ name: 'Shutters', tone: '#eceae4' }], above: drawn(square(1.2, 0.06), square(0.55, 0.03, -0.28), square(0.55, 0.03, 0.28)) }, [
    ...frame(1.2, 1.2, 0.04, 0.06, [0, 0.6, 0], 't1'),
    ...frame(0.556, 1.114, 0.05, 0.028, [-0.28, 0.6, 0], 't1', row(2, 0.56)),
    box([0.46, 0.009, 0.082], [-0.28, 0.12, 0], 't1', { turn: [38, 0, 0], again: [{ n: 2, by: [0.56, 0, 0] }, { n: 11, by: [0, 0.096, 0] }] }),
    ...[-0.03, 0.03].map((x) => box([0.012, 0.012, 0.014], [x, 0.6, 0.02], CHROME, { r: 0.004 })),
  ]),
  curtain('blind-roman', 'Blind, roman, 1.2 m wide', `${SHADE} fabric cloth folds bedroom living`, [1.2, 0.09, 0.72], { stands: 'wall', h: 1.42, tints: [CLOTH] }, [
    box([1.2, 0.03, 0.045], [0, 0.705, -0.0225], WHITE),
    box([1.2, 0.52, 0.014], [0, 0.455, 0.008], 't1', { r: 0.006 }),
    ...[0, 1, 2].map((i) => box([1.2, 0.17, 0.03], [0, 0.23 - i * 0.045, 0.014 + i * 0.008], 't1', { r: 0.014 })),
    box([1.2, 0.07, 0.036], [0, 0.035, 0.026], 't1', { r: 0.014 }),
  ]),
]

// ── On the walls ──

const picture = family('item', 'Decoration', 'PIC')
const mirror = family('item', 'Decoration', 'MIR')

const FRAME = { name: 'Frame', tone: OAK }
const PAPER = '#efeae0'
/** A frame with a white card in it, its back on the wall: what is drawn on the card has its back at z = PRINT. Its foot is at y. */
const framed = (w: number, h: number, x = 0, y = 0, more = {}) => [...frame(w, h, w > 0.6 ? 0.026 : 0.02, 0.026, [x, y + h / 2, 0], 't1', more), box([w - 0.02, h - 0.02, 0.009], [x, y + h / 2, -0.0055], PAPER, more)]
const PRINT = 0.001
/** Something on the card, in layers so that no two are in one plane. */
const ink = (pts: P2[], layer: number, x: number, y: number, tone: string, more = {}) => cut(pts, 0.002, [x, y, PRINT + 0.001 + layer * 0.002], tone, more)
/** A leaf that stands up, so long and so wide. */
const blade = (long: number, wide: number): P2[] => [[0, 0], [wide * 0.42, long * 0.28], [wide * 0.5, long * 0.5], [0, long], [-wide * 0.5, long * 0.5], [-wide * 0.42, long * 0.28]]
/** Hills, or the sea: from one side of a card to the other, with its top edge as it is given. */
const land = (w: number, foot: number, tops: number[]): P2[] => [[w / 2, foot], ...tops.map((y, i): P2 => [w / 2 - (w * i) / (tops.length - 1), y]), [-w / 2, foot]]
const ART = 'art print painting wall framed poster canvas living bedroom'

const pictures: LibThing[] = [
  picture('picture-small', 'Picture, small', `${ART} botanical leaf`, [0.3, 0.026, 0.4], { stands: 'wall', h: 1.35, tints: [FRAME] }, [
    ...framed(0.3, 0.4),
    ink([[-0.003, 0], [0.003, 0], [0.003, 0.22], [-0.003, 0.22]], 0, 0, 0.09, '#5f7355'),
    ink(blade(0.08, 0.04), 1, 0, 0.27, '#6f8563'),
    ...[0, 1, 2].flatMap((i) => [-1, 1].map((k) => ink(blade(0.085 - i * 0.012, 0.036), 1, 0, 0.13 + i * 0.052, i % 2 ? '#8a9c7b' : '#6f8563', { turn: [0, 0, k * -52] }))),
  ]),
  picture('picture-medium', 'Picture, medium', `${ART} abstract modern shapes`, [0.5, 0.026, 0.7], { stands: 'wall', h: 1.15, tints: [FRAME] }, [
    ...framed(0.5, 0.7),
    ink(arc(0, 0, 0.17, 0, 180, 13), 0, -0.02, 0.12, TERRACOTTA),
    ink([...arc(0, 0, 0.13, 0, 180, 10), ...arc(0, 0, 0.09, 180, 0, 10)], 1, -0.02, 0.12, PAPER),
    ink(oval(0.075, 0.075, 16), 0, 0.1, 0.52, MUSTARD),
    ink(soft(0.16, 0.22, 0.079, 5), 0, -0.06, 0.41, '#5d7a7c'),
  ]),
  picture('picture-large', 'Picture, large', `${ART} landscape hills sun sea view`, [1, 0.026, 0.7], { stands: 'wall', h: 1.15, tints: [FRAME] }, [
    ...framed(1, 0.7),
    ink(square(0.948, 0.648), -1, 0, 0.35, '#e3d9c8'),
    ink(oval(0.075, 0.075, 18), 0, 0.2, 0.5, '#d9a05b'),
    ink(land(0.948, 0.026, [0.33, 0.4, 0.44, 0.38, 0.31, 0.36, 0.42, 0.37]), 1, 0, 0, '#a3b0ae'),
    ink(land(0.948, 0.026, [0.2, 0.23, 0.29, 0.33, 0.3, 0.24, 0.2, 0.22]), 2, 0, 0, '#7b8f8b'),
    ink(land(0.948, 0.026, [0.19, 0.15, 0.12, 0.13, 0.18, 0.2, 0.17, 0.12]), 3, 0, 0, '#4f6663'),
  ]),
  picture('pictures-three', 'Pictures, set of three', `${ART} abstract gallery row trio`, [1.36, 0.026, 0.56], { stands: 'wall', h: 1.2, tints: [FRAME] }, [
    ...framed(0.4, 0.56, -0.48, 0, row(3, 0.48)),
    ink(oval(0.09, 0.09, 16), 0, -0.48, 0.36, RUST),
    ink(land(0.36, 0.02, [0.17, 0.2, 0.22, 0.2, 0.15]), 1, -0.48, 0, '#5d7a7c'),
    ink(arc(0, 0, 0.13, 0, 180, 11), 0, 0, 0.1, MUSTARD),
    ink(arc(0, 0, 0.085, 0, 180, 9), 1, 0, 0.1, NAVY),
    ink(arc(0, 0, 0.1, 180, 360, 10), 0, 0, 0.46, '#c98f78'),
    ink([[-0.004, 0], [0.004, 0], [0.004, 0.3], [-0.004, 0.3]], 0, 0.48, 0.08, '#5f7355'),
    ink(blade(0.14, 0.075), 1, 0.48, 0.17, '#7d9270', { turn: [0, 0, 48], ...row(2, 0, 0.1) }),
    ink(blade(0.14, 0.075), 1, 0.48, 0.13, '#5f7355', { turn: [0, 0, -48], ...row(2, 0, 0.1) }),
    ink(blade(0.12, 0.07), 1, 0.48, 0.36, '#7d9270'),
  ]),
]

const MIRROR = '#c0ced5'
const SHINE = '#d8e3e7'
/** What shines on a mirror: a broad and a narrow pale strip, leaning. */
const glint = (w: number, h: number, y: number, z: number) => [[-0.2, -0.06], [0, 0.05]].map(([a, b]) => cut([[a * w, -h / 2], [b * w, -h / 2], [(b + 0.3) * w, h / 2], [(a + 0.3) * w, h / 2]], 0.003, [-0.06 * w, y, z], SHINE))

const mirrors: LibThing[] = [
  mirror('mirror-round', 'Mirror, round', 'glass circle wall hall bathroom bedroom', [0.7, 0.03, 0.7], { stands: 'wall', h: 1.15, tints: [{ ...FRAME, tone: BRASS }] }, [
    cut(oval(0.35, 0.35, 32), 0.025, [0, 0.35, -0.003], 't1'),
    cut(oval(0.334, 0.334, 32), 0.02, [0, 0.35, 0.002], MIRROR),
    ...glint(0.44, 0.36, 0.35, 0.013),
  ]),
  mirror('mirror-long', 'Mirror, long', 'glass full length tall wall dressing bedroom hall', [0.45, 0.03, 1.4], { stands: 'wall', h: 0.35, tints: [FRAME] }, [...frame(0.45, 1.4, 0.024, 0.03, [0, 0.7, 0], 't1'), box([0.43, 1.38, 0.01], [0, 0.7, -0.006], MIRROR), ...glint(0.4, 0.56, 0.86, -0.0005)]),
  mirror('mirror-arched', 'Mirror, arched', 'glass window wall hall living mantelpiece', [0.6, 0.03, 0.95], { stands: 'wall', h: 1.05, tints: [{ ...FRAME, tone: BLACK }] }, [
    cut(holed([...arc(0, 0.65, 0.3, 0, 180, 13), [-0.3, 0], [0.3, 0]], [...arc(0, 0.65, 0.282, 0, 180, 11), [-0.282, 0.018], [0.282, 0.018]], [0, 0]), 0.03, [0, 0, 0], 't1'),
    cut([...arc(0, 0.65, 0.29, 0, 180, 11), [-0.29, 0.01], [0.29, 0.01]], 0.01, [0, 0, -0.006], MIRROR),
    ...glint(0.44, 0.42, 0.52, -0.0005),
  ]),
  mirror('mirror-standing', 'Mirror, free-standing', 'glass full length tall cheval dressing bedroom shop fitting', [0.5, 0.465, 1.592], { tints: [FRAME] }, moved([0, -0.007, 0.077], [
    ...leaning(8, [0, 0.012, 0.14], [box([0.03, 1.6, 0.03], [-0.235, 0.8, 0], 't1', row(2, 0.47)), box([0.44, 0.03, 0.03], [0, 0.015, 0], 't1', row(2, 0, 1.57)), box([0.47, 1.57, 0.014], [0, 0.8, -0.008], MIRROR), box([0.49, 1.59, 0.006], [0, 0.8, -0.017], '#6b5b4a'), ...glint(0.42, 0.6, 1, -0.0005)]),
    ...[-0.17, 0.17].map((x) => board([0.035, 0.02], [x, 0.01, -0.3], [x, 1.1, -0.036], 't1')),
    box([0.34, 0.03, 0.018], [0, 0.32, -0.225], 't1'),
  ])),
]

// ── Ornaments, and what the pets have ──

const ornament = family('item', 'Decoration', 'ORN')

/** What leans out of a vase or a pot: from a place, so many degrees from the upright, out towards so many degrees round from the front. Gives where so much of the way along it is, and how a shape is turned to go with it. */
const sprig = ([x, y, z]: V3, out: number, round: number) => {
  const [s, c] = [Math.sin(out * RAD), Math.cos(out * RAD)]
  return { turn: [out, round, 0] as V3, at: (far: number): V3 => [mm(x + far * s * Math.sin(round * RAD)), mm(y + far * c), mm(z + far * s * Math.cos(round * RAD))] }
}
/** The marks round the face of a clock, its middle at a height, and the two hands at ten past ten. */
const face = (r: number, y: number, z: number, tone: string) => [
  ...Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).map((q, i) => box(i % 3 ? [r * 0.03, r * 0.1, 0.002] : [r * 0.07, r * 0.17, 0.002], [r * 0.84 * Math.sin(q), y + r * 0.84 * Math.cos(q), z], tone, i ? { turn: [0, 0, -i * 30] } : {})),
  box([r * 0.07, r * 0.5, 0.002], [-r * 0.2, y + r * 0.115, z + 0.002], tone, { turn: [0, 0, 60] }),
  box([r * 0.045, r * 0.76, 0.002], [r * 0.3, y + r * 0.175, z + 0.004], tone, { turn: [0, 0, -60] }),
  rod(mm(r * 0.06), 0.004, [0, y, z + 0.006], tone, { turn: FACING }),
]
const FLOWERS = { name: 'Flowers', tone: '#d08c86' }
/** A tulip and its stalk, `n` of them round the vase. */
const tulips = (n: number, long: number, out: number, round: number) => {
  const s = sprig([0, 0.15, 0], out, round)
  const more = n > 1 ? ring(n) : {}
  return [box([0.007, long, 0.007], s.at(long / 2), LEAF, { turn: s.turn, ...more }), lathe([[0, -0.004], [0.022, 0.014], [0.024, 0.034], [0.012, 0.056], [0, 0.058]], 't1', { at: s.at(long), turn: s.turn, ...more })]
}
/** Books side by side from x on: how thick, how high and of what colour each is. */
const spines = (x: number, y: number, z: number, list: readonly (readonly [number, number, string])[]) => {
  let at = x
  return list.map(([w, h, tone]) => box([w, h, h * 0.68], [(at += w) - w / 2, y + h / 2, z - h * 0.34], tone, { r: 0.002 }))
}
/** A cushion, so wide and so high: a soft block, and its filling that bulges out in the middle. */
const cushion = (w: number, h: number, thick: number, at: V3, tone: string, turn: V3) => [box([w, h, thick * 0.62], at, tone, { r: mm(thick * 0.3), turn }), ball([w * 0.98, h * 0.98, thick * 1.02], at, tone, { turn })]
const WAX = '#efe6d2'
const ROPE = '#b59b72'
/** A candle that is lit, so high, with a hollow in the top of it where the wax has run. */
const candle = (x: number, y: number, z: number, h: number, r = 0.041) => [lathe([[r, y], [r, y + h - 0.003], [r - 0.005, y + h], [r * 0.62, y + h - 0.007], [0, y + h - 0.009]], WAX, { at: [x, 0, z] }), rod(0.002, 0.02, [x, y + h + 0.001, z], IRON), lathe([[0, 0], [0.008, 0.01], [0.006, 0.022], [0, 0.036]], '#ffc56b', { at: [x, mm(y + h + 0.007), z], glow: 0.8 })]

/** A photograph in a frame that leans back on its foot, so wide and so high, turned a little: what is in it is put on it, in layers. */
const photo = (x: number, z: number, w: number, h: number, round: number, of: (at: (pts: P2[], a: number, b: number, layer: number, tone: string) => Shape) => Shape[]) => {
  const [lean, up] = [sprig([x, 0.001, z], -12, round), sprig([0, 0, 0], 78, round)]
  /** On the front of it: so far across, up from its middle, and out. */
  const on = (a: number, b: number, out: number): V3 => {
    const [p, q] = [lean.at(h / 2 + b), up.at(out)]
    const r = round * RAD
    return [p[0] + q[0] + a * Math.cos(r), p[1] + q[1], p[2] + q[2] - a * Math.sin(r)]
  }
  const [top, foot] = [on(0, h * 0.12, -0.008), sprig([x, 0, z], 90, round + 180).at(h * 0.36)]
  return [box([w, h, 0.014], on(0, 0, 0), 't1', { r: 0.003, turn: lean.turn }), board([0.03, 0.003], [foot[0], 0.002, foot[2]], top, '#3a332c'), box([w - 0.02, h - 0.02, 0.004], on(0, 0, 0.008), PAPER, { turn: lean.turn }), ...of((pts, a, b, layer, tone) => cut(pts, 0.002, on(a, b, 0.0115 + layer * 0.0025), tone, { turn: lean.turn }))]
}

/** A window with a white frame to it and a bar each way, on the front of a small house. */
const pane = (w: number, h: number, x: number, y: number, z: number) => [box([w, h, 0.01], [x, y, z], WHITE, { r: 0.002 }), box([w - 0.02, h - 0.02, 0.002], [x, y, z + 0.006], '#a9c3cc'), box([0.007, h - 0.01, 0.002], [x, y, z + 0.008], WHITE), box([w - 0.01, 0.007, 0.002], [x, y, z + 0.008], WHITE)]

/** The lands of the world, near enough: how far north each is and how far round, and its outline. The big ones are of two pieces that meet in a fold, so that they lie close to the ball. */
const LANDS: [number, number, P2[]][] = [
  [10.2, 4.5, [[0.027, 0.016], [-0.028, 0.022], [-0.035, -0.006], [-0.007, -0.012], [0.035, -0.008]]],
  [0.4, 5.5, [[-0.009, 0.01], [0.003, -0.035], [0.017, -0.026], [0.033, 0.014]]],
  [56.2, 29.8, [[0.034, 0.02], [-0.022, 0.009], [-0.034, -0.02], [0.003, -0.031]]],
  [45.4, 50.4, [[0.034, 0.012], [0.013, 0.037], [-0.031, -0.004], [-0.007, -0.024], [0.018, -0.01]]],
  [-24, 118, [[0.03, 0.014], [-0.012, 0.022], [-0.03, 0], [-0.014, -0.016], [0.026, -0.018]]],
  [52.9, -99.9, [[0.038, -0.003], [0.002, 0.009], [-0.038, 0.001], [-0.023, -0.029]]],
  [37.9, -92.2, [[0.028, 0.027], [-0.036, 0.007], [-0.012, -0.028], [0, -0.003]]],
  [-14.2, -60.6, [[0.023, 0.008], [-0.007, 0.03], [-0.027, 0.01], [-0.013, -0.024], [0.005, -0.03]]],
  [-37.2, -69.8, [[0.006, 0.027], [0.006, 0], [0.023, 0.02]]],
]

const ornaments: LibThing[] = [
  ornament('wall-clock', 'Wall clock', 'time round kitchen office school hands battery', [0.32, 0.036, 0.32], { stands: 'wall', h: 1.75, tints: [{ name: 'Rim', tone: BLACK }, { name: 'Face', tone: WHITE }] }, [
    // its hands come a little in front of the rim, or there would be none of them on the drawing of a wall
    lathe([[0, 0], [0.16, 0], [0.16, 0.024], [0.156, 0.03], [0.149, 0.03], [0.147, 0.02]], 't1', { at: [0, 0.16, -0.018], turn: FACING }),
    rod(0.151, 0.024, [0, 0.16, -0.003], 't2', { turn: FACING }),
    ...face(0.148, 0.16, 0.01, BLACK),
  ]),
  ornament('grandfather-clock', 'Grandfather clock', 'longcase standing time hall pendulum antique', [0.5, 0.28, 2.05], { solid: true, tints: [{ name: 'Wood', tone: WALNUT }] }, [
    box([0.46, 0.42, 0.26], [0, 0.21, -0.01], 't1', { r: 0.006 }),
    box([0.5, 0.05, 0.28], [0, 0.025, 0], 't1', { r: 0.008 }),
    box([0.5, 0.03, 0.28], [0, 0.435, 0], 't1', { r: 0.01 }),
    box([0.34, 1.02, 0.2], [0, 0.94, -0.03], 't1'),
    ...frame(0.27, 0.86, 0.035, 0.014, [0, 0.94, 0.077], 't1'),
    box([0.21, 0.8, 0.008], [0, 0.94, 0.072], DARK_GLASS),
    rod(0.045, 0.004, [0, 0.72, 0.078], BRASS, { turn: FACING }),
    box([0.008, 0.52, 0.002], [0, 0.99, 0.078], BRASS),
    box([0.5, 0.03, 0.28], [0, 1.455, 0], 't1', { r: 0.01 }),
    box([0.44, 0.46, 0.24], [0, 1.7, -0.02], 't1'),
    box([0.36, 0.36, 0.006], [0, 1.695, 0.102], BRASS),
    rod(0.155, 0.006, [0, 1.695, 0.107], WHITE, { turn: FACING }),
    ...face(0.155, 1.695, 0.111, BLACK),
    cut([[0.25, 0], [0.25, 0.03], [0.16, 0.05], ...arc(0, 0.045, 0.1, 5, 175, 7), [-0.16, 0.05], [-0.25, 0.03], [-0.25, 0]], 0.26, [0, 1.905, -0.01], 't1'),
  ]),
  ornament('vase-flowers', 'Vase of flowers', 'tulips bunch bouquet table hall reception', [0.326, 0.326, 0.423], { stands: 'top', tints: [FLOWERS, { name: 'Vase', tone: '#7f979c' }] }, [
    lathe([[0.042, 0], [0.066, 0.06], [0.062, 0.11], [0.034, 0.165], [0.046, 0.19], [0.041, 0.19], [0.028, 0.165], [0, 0.155]], 't2'),
    ...tulips(1, 0.215, 3, 200),
    ...tulips(3, 0.21, 17, 20),
    ...tulips(4, 0.2, 33, 45),
    cut([[0, 0], [0.018, 0.05], [0.014, 0.12], [0, 0.19], [-0.014, 0.12], [-0.018, 0.05]], 0.003, [0, 0.17, 0.03], '#6d8a58', { turn: [44, 0, 0], ...ring(4) }),
  ]),
  ornament('candles', 'Candles, three on a tray', 'pillar wax lit flame table living bathroom', [0.26, 0.26, 0.219], { stands: 'top', tints: [{ name: 'Tray', tone: IRON }] }, [
    lathe([[0.12, 0], [0.13, 0.014], [0.126, 0.014], [0.118, 0.006], [0, 0.006]], 't1'),
    ...candle(-0.045, 0.006, -0.035, 0.17),
    ...candle(0.052, 0.006, -0.02, 0.115),
    ...candle(-0.005, 0.006, 0.058, 0.07),
  ]),
  ornament('books', 'Books, a row', 'shelf reading bookends study library', [0.4, 0.171, 0.25], { stands: 'top' }, [
    box([0.012, 0.14, 0.13], [-0.194, 0.07, -0.01], IRON, { r: 0.003, ...row(2, 0.388) }),
    ...spines(-0.188, 0, 0.085, [[0.034, 0.24, NAVY], [0.022, 0.21, '#c9bfa9'], [0.04, 0.23, RUST], [0.026, 0.2, SAGE], [0.03, 0.25, '#4d4a47'], [0.02, 0.21, MUSTARD], [0.036, 0.225, TEAL], [0.028, 0.19, '#a58e84'], [0.03, 0.235, '#e4dccb'], [0.026, 0.215, '#7c4a3a'], [0.03, 0.2, '#5b6f86'], [0.054, 0.24, '#b9b3a6']]),
  ]),
  ornament('books-stack', 'Books, a pile', 'stack reading coffee table bedside magazines', [0.28, 0.22, 0.128], { stands: 'top' }, [
    box([0.28, 0.034, 0.2], [0, 0.017, 0], '#d8cfbd', { r: 0.003 }),
    box([0.26, 0.026, 0.19], [0, 0.047, 0], NAVY, { r: 0.003, turn: [0, 7, 0] }),
    box([0.24, 0.036, 0.17], [-0.005, 0.078, 0], RUST, { r: 0.003, turn: [0, -5, 0] }),
    box([0.2, 0.022, 0.14], [0, 0.107, 0], '#e4dccb', { r: 0.003, turn: [0, 12, 0] }),
    box([0.1, 0.01, 0.12], [0.02, 0.123, 0], CHARCOAL, { r: 0.003, turn: [0, 20, 0] }),
  ]),
  ornament('cushions', 'Cushions, a pair', 'scatter pillow sofa bed throw', [0.679, 0.355, 0.438], { stands: 'top', h: 0.48, tints: [{ name: 'Back', tone: MUSTARD }, { name: 'Front', tone: OATMEAL }] }, [
    ...cushion(0.46, 0.46, 0.15, [-0.105, 0.219, -0.057], 't1', [-18, 6, 0]),
    ...cushion(0.42, 0.3, 0.13, [0.125, 0.154, 0.073], 't2', [-24, -8, 0]),
  ]),
  ornament('photo-frames', 'Photographs in frames', 'family pictures shelf sideboard mantelpiece photos', [0.466, 0.122, 0.198], { stands: 'top', tints: [{ ...FRAME, tone: BRASS }] }, [
    ...photo(-0.149, 0.021, 0.15, 0.2, 14, (at) => [at([...arc(0, 0, 0.045, 0, 180, 8)], -0.02, -0.088, 0, '#5b6f86'), at(oval(0.02, 0.026, 10), -0.02, -0.016, 0, '#c99f84'), at([...arc(0, 0, 0.034, 0, 180, 7)], 0.032, -0.088, 1, RUST), at(oval(0.017, 0.021, 10), 0.032, -0.032, 1, '#dcb79c')]),
    ...photo(0.021, -0.009, 0.2, 0.14, 0, (at) => [at(land(0.17, -0.054, [-0.01, 0.012, 0.02, 0, -0.016]), 0, 0, 0, '#7b8f8b'), at(land(0.166, -0.052, [-0.034, -0.03, -0.018, -0.02, -0.036]), 0, 0, 1, '#4f6663')]),
    ...photo(0.171, 0.041, 0.11, 0.15, -16, (at) => [at(blade(0.09, 0.05), 0, -0.05, 0, '#7d9270')]),
  ]),
  ornament('fruit-bowl', 'Fruit bowl', 'apples oranges bananas kitchen table island worktop', [0.32, 0.32, 0.162], { stands: 'top', tints: [{ name: 'Bowl', tone: '#8d9ea0' }] }, [
    lathe([[0.06, 0], [0.065, 0.012], [0.13, 0.055], [0.16, 0.095], [0.154, 0.097], [0.12, 0.06], [0, 0.03]], 't1'),
    ball([0.082, 0.078, 0.082], [0.055, 0.087, 0.05], '#d98436', ring(3)),
    ball([0.078, 0.074, 0.078], [0.05, 0.09, -0.055], '#a93f36', ring(2)),
    ball([0.078, 0.074, 0.078], [0.01, 0.125, 0.03], '#7f9a4a'),
  ]),
  ornament('vase-floor', 'Vase, tall, with grasses', 'floor pampas dried stems hall living reception', [0.383, 0.383, 1.151], { tints: [{ name: 'Vase', tone: '#b9a58d' }, { name: 'Grasses', tone: '#d9c7a4' }] }, [
    lathe([[0.075, 0], [0.12, 0.14], [0.125, 0.24], [0.075, 0.42], [0.05, 0.5], [0.066, 0.55], [0.058, 0.55], [0.04, 0.5], [0, 0.46]], 't1'),
    ...[[1, 0, 0.52, 3], [3, 30, 0.44, 12], [4, 75, 0.36, 22]].flatMap(([n, round, long, out]) => {
      const s = sprig([0, 0.462, 0], out, round)
      const more = { turn: s.turn, ...(n > 1 ? ring(n) : {}) }
      return [box([0.005, long, 0.005], s.at(long / 2), '#b39a6c', more), lathe([[0, -0.13], [0.03, -0.05], [0.026, 0.06], [0, 0.17]], 't2', { at: s.at(long), ...more })]
    }),
  ]),
  ornament('globe', 'Globe on a stand', 'world map earth study desk school geography', [0.266, 0.249, 0.356], { stands: 'top', tints: [{ name: 'Sea', tone: '#7fa3b5' }, { name: 'Stand', tone: WALNUT }] }, moved([-0.008, 0, -0.002], [
    lathe([[0.1, 0], [0.1, 0.014], [0.03, 0.03], [0.018, 0.05], [0.012, 0.086], [0, 0.086]], 't2'),
    ball([0.25, 0.25, 0.25], [0, 0.225, 0], 't1'),
    ...LANDS.map(([up, round, pts]) => cut(pts, 0.012, sprig([0, 0.225, 0], 90 - up, round).at(0.119), '#a3a878', { turn: [-up, round, 0] })),
    cut(bow(0, 0, 0.137, 0.01, -113, 67, 13), 0.014, [0, 0.225, 0], BRASS),
    ...[[23, 0.128], [23, -0.128]].map(([q, r]) => box([0.012, 0.024, 0.012], [mm(r * Math.sin(q * RAD)), mm(0.225 + r * Math.cos(q * RAD)), 0], BRASS, { turn: [0, 0, -23] })),
  ])),
  ornament('fish-bowl', 'Fish bowl', 'goldfish pet glass water tank', [0.28, 0.28, 0.235], { stands: 'top' }, [
    // the glass begins where the sand ends: it is seen through, and from above there has to be a top to the sand
    lathe([[0.076, 0], [0.106, 0.015], [0.1235, 0.049], [0, 0.053]], '#d6c39c'),
    lathe([[0.1235, 0.049], [0.136, 0.08], [0.14, 0.12], [0.127, 0.17], [0.098, 0.2], [0, 0.202]], GLASS),
    lathe([[0.097, 0.199], [0.099, 0.215], [0.1135, 0.23], [0.1125, 0.2305], [0.092, 0.215], [0.091, 0.2]], GLASS),
    lathe([[0.1155, 0.2305], [0.1135, 0.235], [0.1095, 0.231]], '#d5e4e8'),
    ...[25, -140].map((q, i) => cut([[0.03, 0], [0.012, 0.012], [-0.006, 0.009], [-0.02, 0.002], [-0.034, 0.014], [-0.034, -0.012], [-0.02, -0.002], [-0.006, -0.009], [0.012, -0.011]], 0.004, [mm(0.08 * Math.sin(q * RAD)), 0.125 - i * 0.03, mm(0.08 * Math.cos(q * RAD))], '#e08034', { turn: [i ? -7 : 0, q, 0] })),
  ]),
  ornament('dog-bed', 'Dog bed', 'pet basket cat puppy cushion sleeping', [0.8, 0.62, 0.22], { tints: [{ name: 'Cover', tone: '#7c8287' }, { name: 'Cushion', tone: OATMEAL }] }, [
    box([0.6, 0.11, 0.44], [0, 0.065, 0], 't2', { r: 0.045 }),
    // what goes round it, a length at a time: lower at the front, to step in over
    box([0.5, 0.22, 0.16], [0, 0.11, -0.23], 't1', { r: 0.075 }),
    ...[-1, 1].flatMap((k) => [
      box([0.3, 0.215, 0.16], [k * 0.264, 0.1075, -0.174], 't1', { r: 0.075, turn: [0, k * -45, 0] }),
      box([0.16, 0.2, 0.36], [k * 0.32, 0.1, 0.02], 't1', { r: 0.075 }),
      box([0.24, 0.15, 0.14], [k * 0.27, 0.075, 0.19], 't1', { r: 0.065, turn: [0, k * 45, 0] }),
    ]),
    box([0.46, 0.11, 0.136], [0, 0.055, 0.242], 't1', { r: 0.053 }),
    flat([[0.05, 0.012], [0.062, 0.024], [0.078, 0.014], [0.072, 0], [0.078, -0.014], [0.062, -0.024], [0.05, -0.012], [-0.05, -0.012], [-0.062, -0.024], [-0.078, -0.014], [-0.072, 0], [-0.078, 0.014], [-0.062, 0.024], [-0.05, 0.012]], 0.016, [0.05, 0.127, 0.03], '#efe8d8'),
  ]),
  ornament('cat-tree', 'Cat tree', 'scratching post pet tower climbing perch', [0.56, 0.46, 1.36], { tints: [{ name: 'Cover', tone: OATMEAL }] }, [
    box([0.56, 0.04, 0.46], [0, 0.02, 0], 't1', { r: 0.01 }),
    box([0.32, 0.3, 0.32], [-0.1, 0.19, -0.05], 't1', { r: 0.02 }),
    rod(0.095, 0.01, [-0.1, 0.19, 0.107], '#3a332c', { turn: FACING }),
    rod(0.042, 0.5, [-0.1, 0.59, -0.08], ROPE),
    rod(0.042, 0.56, [0.18, 0.32, 0.08], ROPE),
    rod(0.16, 0.034, [0.12, 0.617, 0.06], 't1'),
    box([0.4, 0.034, 0.34], [-0.06, 0.857, -0.05], 't1', { r: 0.014 }),
    rod(0.042, 0.4, [-0.08, 1.07, -0.08], ROPE),
    lathe([[0.15, 1.262], [0.185, 1.28], [0.188, 1.34], [0.176, 1.36], [0.16, 1.345], [0.15, 1.3], [0, 1.295]], 't1', { at: [-0.06, 0, -0.04] }),
    box([0.003, 0.13, 0.003], [0.06, 0.775, 0.08], '#6b665d'),
    lathe([[0, -0.024], [0.02, -0.013], [0.02, 0.011], [0, 0.022]], RUST, { at: [0.06, 0.7, 0.08] }),
  ]),
]

// ── Plants ──

const plant = family('item', 'Plants and trees', 'PLT')

const STALK = '#6f8a55'
const BARK = '#8a735a'
const CACTUS = '#5f8560'
const POT = { name: 'Pot', tone: '#d9d2c4' }
/** A pot with soil in it, so far from its middle to its rim. */
const pot = (r: number, h: number, y = 0) => [lathe([[r * 0.7, y], [r * 0.94, y + h * 0.84], [r, y + h * 0.86], [r, y + h], [r * 0.9, y + h], [r * 0.88, y + h * 0.88]], 't1'), lathe([[r * 0.89, y + h * 0.9], [0, y + h * 0.93]], SOIL)]
/** Leaves that bend over as they go out, `n` of them in a ring that starts so many degrees round from the front. Of each place along one: how far out it is, how high, and half of how wide the leaf is there. */
const leaves = (n: number, round: number, places: readonly V3[], tone: string, thick = 0.003): Shape[] => {
  const [s, c] = [Math.sin(round * RAD), Math.cos(round * RAD)]
  const at = (out: number, up: number, over: number): V3 => [out * s + over * c, up, out * c - over * s]
  return places.slice(1).map(([o, u, h], i) => {
    const [p, q, k] = places[i]
    return facet([at(p, q, -k), ...(k ? [at(p, q, k)] : []), at(o, u, h), ...(h ? [at(o, u, -h)] : [])], thick, tone, n > 1 ? ring(n) : {})
  })
}
/** A leaf with an outline of its own, flat: out from the middle, and up. */
const flatLeaf = (n: number, from: V3, out: number, round: number, pts: P2[], tone: string) => cut(pts, 0.004, from, tone, { turn: [out, round, 0], ...(n > 1 ? ring(n) : {}) })
/** The outline of a leaf from its right half, from the stalk to the tip, as parts of how wide and how long it is. */
const leaf = (long: number, wide: number, half: P2[]): P2[] => [...half.map(([a, b]): P2 => [a * wide, b * long]), ...half.slice(1, -1).reverse().map(([a, b]): P2 => [-a * wide, b * long])]
const SPLIT: P2[] = [[0, 0], [0.28, -0.12], [0.5, 0.08], [0.49, 0.26], [0.18, 0.3], [0.42, 0.44], [0, 0.88]]
const sword = (long: number, wide: number): P2[] => [[-wide * 0.3, 0], [wide * 0.3, 0], [wide / 2, long * 0.5], [0, long], [-wide / 2, long * 0.5]]
/** Stalks in a ring out of the middle of a pot, so long, each with a leaf at its end that leans further out. */
const stalks = (n: number, y: number, long: number, out: number, round: number, pts: P2[], over: number, tone: string) => {
  const s = sprig([0, y, 0], out, round)
  return [box([0.014, long, 0.014], s.at(long / 2), STALK, { turn: s.turn, ...(n > 1 ? ring(n) : {}) }), flatLeaf(n, s.at(long - 0.01), over, round, pts, tone)]
}
/** What a plant is on the plan: its leaves going out, and the pot in the middle of them. */
const fromAbove = (r: number, potted: number, n = 8, wide = 0.42) => ({
  above: drawn(...Array.from({ length: n }, (_, i) => (i * 2 * Math.PI) / n).map((q) => blade(r, r * wide).map(([x, y]): P2 => [x * Math.cos(q) + y * Math.sin(q), x * Math.sin(q) - y * Math.cos(q)])), oval(potted, potted, 12)),
})
/** A leaf that hangs from a stem and to one side of it, two of them over against each other: how far out, how high its top is, and how long. */
const drop = (round: number, out: number, y: number, long: number, to: number, tone: string) => cut([[0, 0], [to * 0.052, -long * 0.3], [to * 0.036, -long], [to * -0.012, -long * 0.5]], 0.003, sprig([0, y, 0], 90, round).at(out), tone, { turn: [-12, round, 0], ...ring(2) })
/** An orchid: what its flowers hang from, and one of them. */
const STEM: V3[] = [[0, 0.09, 0], [0.004, 0.33, 0], [0.05, 0.47, 0.024], [0.13, 0.49, 0.046], [0.214, 0.425, 0.066]]
const PETALS: P2[] = Array.from({ length: 5 }, (_, i) => i * 72).flatMap((q) => [[0.037, q - 17], [0.037, q + 17], [0.018, q + 36]].map(([r, a]): P2 => [r * Math.sin(a * RAD), r * Math.cos(a * RAD)]))
const GROWS = 'pot houseplant house plant green leaves indoor potted'

const plants: LibThing[] = [
  plant('plant-small', 'Plant, small', `${GROWS} desk shelf windowsill table peace lily`, [0.286, 0.331, 0.37], { stands: 'top', tints: [POT], ...fromAbove(0.16, 0.055, 7) }, [
    ...pot(0.06, 0.11),
    ...leaves(6, 0, [[0.02, 0.1, 0.004], [0.09, 0.165, 0.036], [0.165, 0.15, 0]], DEEP_LEAF),
    ...leaves(4, 30, [[0.012, 0.1, 0.004], [0.06, 0.205, 0.036], [0.125, 0.235, 0]], LEAF),
    ...leaves(2, 80, [[0.006, 0.1, 0.004], [0.022, 0.235, 0.032], [0.052, 0.315, 0]], FERN),
    ...leaves(2, 12, [[0.004, 0.1, 0.002], [0.04, 0.29, 0.002], [0.046, 0.32, 0.022], [0.05, 0.37, 0]], '#f0efe6'),
  ]),
  plant('plant-cheese', 'Plant, cheese plant', `${GROWS} monstera large floor corner living office`, [1.049, 1.049, 1.171], { tints: [POT], ...fromAbove(0.54, 0.16, 7, 0.6) }, [
    ...pot(0.15, 0.3),
    ...stalks(4, 0.27, 0.42, 38, 10, leaf(0.32, 0.3, SPLIT), 98, DEEP_LEAF),
    ...stalks(3, 0.27, 0.62, 22, 50, leaf(0.32, 0.3, SPLIT), 82, LEAF),
    ...stalks(1, 0.27, 0.78, 5, 200, leaf(0.3, 0.28, SPLIT), 60, FERN),
  ]),
  plant('plant-tall', 'Plant, tall, fig tree', `${GROWS} fiddle leaf floor corner hall office reception`, [0.691, 0.761, 1.831], { tints: [POT], ...fromAbove(0.37, 0.15, 8, 0.5) }, [
    ...pot(0.15, 0.32),
    rod(0.016, 1.3, [0, 0.9, 0], '#7a6148', { top: 0.01 }),
    ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => {
      const [y, k] = [0.78 + i * 0.125, 1 - i * 0.055]
      return leaves(2, i * 74, [[0.004, y, 0.008], [0.25 * k, y + 0.13 + i * 0.016, 0.1 * k], [0.38 * k - i * 0.013, y + 0.09 + i * 0.03, 0.05 * k]], i % 2 ? LEAF : DEEP_LEAF)
    }),
    ...leaves(2, 130, [[0.004, 1.54, 0.006], [0.05, 1.7, 0.055], [0.11, 1.83, 0]], FERN),
  ]),
  plant('plant-snake', 'Plant, snake plant', `${GROWS} sansevieria mother in law tongue floor office hall`, [0.341, 0.333, 0.917], { tints: [POT], ...fromAbove(0.165, 0.075, 9, 0.3) }, [
    ...pot(0.13, 0.24),
    flatLeaf(4, [0, 0.2, 0.05], 9, 0, sword(0.6, 0.075), DEEP_LEAF),
    flatLeaf(4, [0, 0.2, 0.025], 5, 40, sword(0.72, 0.075), LEAF),
    flatLeaf(6, [0, 0.2, 0.075], 15, 30, sword(0.4, 0.065), FERN),
  ]),
  plant('plant-yucca', 'Plant, tall, yucca', `${GROWS} dragon tree dracaena floor corner office hall`, [0.66, 0.762, 1.681], { tints: [POT], ...fromAbove(0.37, 0.15, 11, 0.16) }, [
    ...pot(0.15, 0.3),
    rod(0.032, 1, [0, 0.77, 0], BARK, { top: 0.026 }),
    rod(0.03, 0.52, [0.09, 0.52, 0.04], BARK, { top: 0.024 }),
    ...leaves(6, 0, [[0.02, 1.22, 0.012], [0.2, 1.4, 0.026], [0.38, 1.27, 0]], DEEP_LEAF),
    ...leaves(6, 25, [[0.015, 1.24, 0.012], [0.11, 1.53, 0.026], [0.24, 1.68, 0]], LEAF),
    ...[0, 72, 144, 216, 288].flatMap((q, i) => moved([0.09, 0, 0.04], leaves(1, q, i % 2 ? [[0.012, 0.76, 0.012], [0.07, 0.96, 0.024], [0.15, 1.05, 0]] : [[0.015, 0.75, 0.012], [0.14, 0.88, 0.024], [0.26, 0.8, 0]], i % 2 ? LEAF : DEEP_LEAF))),
  ]),
  plant('plant-hanging', 'Plant, hanging', `${GROWS} trailing ceiling macrame ivy string of hearts`, [0.343, 0.343, 1.1], { stands: 'ceiling', tints: [POT], ...fromAbove(0.2, 0.09, 8, 0.5) }, [
    ...pot(0.12, 0.16, 0.44),
    board([0.005, 0.005], [0, 0.595, 0.117], [0, 1.09, 0.004], '#cbbfa8', ring(3)),
    box([0.03, 0.02, 0.03], [0, 1.09, 0], '#cbbfa8', { r: 0.008 }),
    ...leaves(4, 0, [[0.03, 0.585, 0.014], [0.12, 0.63, 0.042], [0.17, 0.575, 0]], LEAF),
    ...leaves(3, 20, [[0.01, 0.59, 0.01], [0.055, 0.69, 0.036], [0.1, 0.72, 0]], FERN),
    // what trails down from it: a thin stem, and leaves to one side and the other of it
    ...[30, 120].flatMap((from, k) => {
      const step = 0.1506 - k * 0.048
      return [...leaves(2, from, [[0.12, 0.605, 0.002], [0.147, 0.5 - step * 3, 0.002]], STALK), ...[0, 1, 2, 3].slice(k).map((i) => drop(from, 0.12 + (0.027 * (0.05 + i * step)) / (0.105 + step * 3), 0.555 - i * step, 0.105, i % 2 ? 1 : -1, i % 2 ? DEEP_LEAF : LEAF))]
    }),
  ]),
  plant('plant-orchid', 'Orchid', `${GROWS} flower flowering windowsill desk reception table`, [0.316, 0.246, 0.492], { stands: 'top', tints: [{ name: 'Flowers', tone: '#e9dfe8' }, { ...POT, name: 'Pot' }], ...fromAbove(0.15, 0.05, 6, 0.36) }, moved([-0.064, 0, 0], [
    ...pot(0.055, 0.1).map((x) => (x.tone === 't1' ? { ...x, tone: 't2' } : x)),
    ...[70, 160, 250, 340].flatMap((q, i) => leaves(1, q, i % 2 ? [[0.012, 0.09, 0.012], [0.07, 0.15, 0.026], [0.13, 0.13, 0]] : [[0.012, 0.09, 0.012], [0.05, 0.17, 0.024], [0.1, 0.19, 0]], i % 2 ? DEEP_LEAF : LEAF)),
    ...STEM.slice(1).map((to, i) => board([0.004, 0.004], STEM[i], to, STALK)),
    ...[[0.037, 0.408, 0.022, -10], [0.08, 0.45, 0.038, 12], [0.13, 0.456, 0.051, -8], [0.18, 0.418, 0.063, 6]].flatMap(([x, y, z, q]) => [cut(PETALS, 0.004, [x, y, z], 't1', { turn: [-8, 18, q] }), box([0.014, 0.018, 0.012], [x + 0.002, y - 0.002, z + 0.005], '#b4588a', { r: 0.005 })]),
    box([0.016, 0.02, 0.016], [0.214, 0.42, 0.066], '#c3c9a8', { r: 0.007 }),
  ])),
  plant('cactus', 'Cactus', `${GROWS} succulent desert desk shelf windowsill spiky`, [0.146, 0.11, 0.264], { stands: 'top', tints: [{ ...POT, tone: TERRACOTTA }] }, [
    ...pot(0.055, 0.09),
    box([0.056, 0.19, 0.056], [0, 0.16, 0], CACTUS, { r: 0.026 }),
    ...[[0.05, 0.135, 0.06], [-0.05, 0.165, 0.05]].flatMap(([x, y, h]) => [box([0.05, 0.028, 0.028], [x * 0.7, y, 0], CACTUS, { r: 0.013 }), box([0.03, h + 0.02, 0.03], [x * 1.16, y + h / 2 - 0.004, 0], CACTUS, { r: 0.014 })]),
    box([0.026, 0.016, 0.026], [0, 0.256, 0], '#cf6f8b', { r: 0.007 }),
  ]),
]

// ── Christmas ──

const tree = family('item', 'Plants and trees', 'TRE')

/** A star with five points. */
const star = (r: number): P2[] => Array.from({ length: 10 }, (_, i) => (i * Math.PI) / 5).map((q, i) => [(i % 2 ? r * 0.45 : r) * Math.sin(q), (i % 2 ? r * 0.45 : r) * Math.cos(q)])
/** Something wrapped up, with a ribbon each way round it. */
const present = ([w, h, d]: V3, [x, z]: P2, deg: number, tone: string, ribbon: string) => turned(deg, [x, 0, z], [box([w, h, d], [0, h / 2, 0], tone), box([0.024, h + 0.004, d + 0.006], [0, (h + 0.004) / 2, 0], ribbon), box([w + 0.006, h + 0.004, 0.024], [0, (h + 0.004) / 2 + 0.001, 0], ribbon), box([0.07, 0.03, 0.03], [0, h + 0.016, 0], ribbon, { r: 0.012, turn: [0, 35, 0] })])
const PINE_GREEN = '#35593c'
/** One round of its branches over another: how high the tips of each are, and how far out they come. No two of them hang quite the same way. */
const TIERS = Array.from({ length: 8 }, (_, i): P2 => [mm(0.36 + i * 0.158), mm(0.52 - i * 0.055)])
const bauble = (n: number, out: number, y: number, round: number, tone: string) => box([0.076, 0.076, 0.076], sprig([0, y, 0], 90, round).at(out), tone, { r: 0.027, ...ring(n) })

/** One round of its branches as it is on the plan. */
const needles = (r: number): P2[] => Array.from({ length: 28 }, (_, i) => (i * Math.PI) / 14).map((q, i) => [(i % 2 ? r * 0.84 : r) * Math.sin(q), (i % 2 ? r * 0.84 : r) * Math.cos(q)])

const trees: LibThing[] = [
  tree('christmas-tree', 'Christmas tree', 'xmas fir spruce decorated baubles star presents gifts festive no lights', [1.039, 1.074, 1.74], { tints: [{ name: 'Baubles', tone: '#b0352f' }], above: drawn(needles(0.52), needles(0.32), star(0.12)) }, [
    lathe([[0.12, 0], [0.15, 0.2], [0.138, 0.2], [0.13, 0.17], [0, 0.17]], '#9c7a55'),
    rod(0.03, 0.3, [0, 0.3, 0], '#6d543f'),
    ...TIERS.map(([y, r], i) => lathe([[r * 0.45, 0.04], [r, 0], [0, i < 7 ? Math.min(0.375, 1.64 - y) : 0.22]], i % 2 ? PINE_GREEN : '#3d6645', { at: [0, y, 0], turn: [((i * 7) % 3 - 1) * 1.6, 0, mm(((i * 5) % 4 - 1.5) * 1.2)] })),
    ...[6, 4, 4, 3].map((n, k) => bauble(n, TIERS[k * 2 + (k < 3 ? 0 : -1)][1] * 0.97, TIERS[k * 2 + (k < 3 ? 0 : -1)][0], k * 31 + 8, k % 2 ? '#d9b04c' : 't1')),
    cut(star(0.09), 0.02, [0, 1.65, 0], '#e2b64a', { glow: 0.15 }),
    ...present([0.3, 0.2, 0.22], [0.3, 0.34], 20, '#c9b48a', '#a8322f'),
    ...present([0.2, 0.14, 0.2], [-0.32, 0.36], -25, '#5b6f86', '#e6dfd0'),
  ]),
]

// ── Play ──

const toy = family('item', 'Play and music', 'TOY')

/** The faces of toys. */
const EYE = '#2a2522'
/** A place on one side of a tent, which side is said by [across, out]: at its left or its right edge, and so high up. */
const wall = (a: number, b: number, edge: number, y: number): V3 => {
  const out = 0.579 * (1 - y / 1.6) - 0.12 * (y / 1.6)
  return a ? [a * out, y, a * -edge * out] : [b * edge * out, y, b * out]
}

const toys: LibThing[] = [
  toy('toy-box', 'Toy box', 'chest storage children kids nursery playroom bedroom open lid ball blocks', [0.84, 0.436, 0.805], { tints: [{ name: 'Box', tone: '#7fa3a6' }, { name: 'Lid', tone: PINE }] }, moved([0, 0, -0.008], [
    cut(holed(square(0.8, 0.38), square(0.764, 0.344)), 0.4, [0, 0.21, 0.03], 't1', { turn: [90, 0, 0] }),
    box([0.77, 0.3, 0.35], [0, 0.17, 0.03], '#6b5b4a'),
    ...[-0.33, 0.33].map((x) => box([0.08, 0.02, 0.36], [x, 0.01, 0.03], 't1')),
    box([0.84, 0.02, 0.4], [0, 0.606, -0.176], 't2', { r: 0.006, turn: [83, 0, 0] }),
    ball([0.24, 0.24, 0.24], [-0.2, 0.4, 0.05], '#d0574b'),
    box([0.11, 0.11, 0.11], [0.06, 0.375, 0.11], '#e0b04a', { r: 0.01, turn: [0, 25, 0] }),
    box([0.1, 0.1, 0.1], [0.2, 0.37, -0.01], '#5f86a8', { r: 0.01, turn: [0, -15, 0] }),
    box([0.09, 0.09, 0.09], [0.29, 0.365, 0.11], '#7f9a5a', { r: 0.01, turn: [0, 40, 0] }),
    cut(star(0.09), 0.006, [0, 0.21, 0.2225], '#f1e3b9'),
  ])),
  toy('dolls-house', "Doll's house", 'dolls toy children kids nursery playroom wooden victorian', [0.683, 0.36, 0.805], { tints: [{ name: 'Walls', tone: '#e3c9bd' }, { name: 'Roof', tone: '#6c7a84' }] }, [
    box([0.6, 0.02, 0.36], [0, 0.01, 0], PINE),
    box([0.56, 0.5, 0.28], [0, 0.27, -0.01], 't1'),
    cut([[0.3, 0], [0, 0.23], [-0.3, 0]], 0.29, [0, 0.52, -0.01], 't1'),
    ...[-1, 1].map((k) => box([0.43, 0.018, 0.34], [k * 0.168, 0.65, -0.01], 't2', { r: 0.004, turn: [0, 0, k * -37.5] })),
    box([0.06, 0.17, 0.06], [0.17, 0.72, -0.05], '#a5644c'),
    ...[-1, 1].flatMap((k) => pane(0.11, 0.13, k * 0.17, 0.38, 0.13)),
    ...pane(0.11, 0.13, 0, 0.38, 0.13),
    ...[-1, 1].flatMap((k) => pane(0.11, 0.14, k * 0.17, 0.145, 0.13)),
    ...pane(0.09, 0.09, 0, 0.6, 0.135),
    box([0.1, 0.19, 0.01], [0, 0.115, 0.136], '#4f6f73', { r: 0.003 }),
    box([0.15, 0.016, 0.05], [0, 0.224, 0.15], WHITE),
    box([0.15, 0.02, 0.044], [0, 0.03, 0.148], '#b9b0a4'),
    box([0.01, 0.01, 0.01], [0.034, 0.11, 0.146], BRASS),
  ]),
  toy('rocking-horse', 'Rocking horse', 'toy ride on wooden children kids nursery playroom', [0.31, 0.981, 0.847], { tints: [{ name: 'Horse', tone: '#cdb08a' }, { name: 'Saddle', tone: '#9b4438' }] }, moved([0, 0.002, -0.009], [
    // the rockers, and the boards from one to the other
    side(bow(0, 1.18, 1.16, 0.045, 246, 294, 13), 0.03, [-0.14, 0, 0], PINE, row(2, 0.28)),
    ...[-0.3, 0.3].map((z) => box([0.31, 0.022, 0.07], [0, 0.082, z], PINE)),
    ...[-1, 1].flatMap((k) => [bar(0.022, [k * 0.13, 0.08, 0.32], [k * 0.07, 0.42, 0.18], 't1', { top: 0.03 }), bar(0.022, [k * 0.13, 0.08, -0.32], [k * 0.07, 0.42, -0.18], 't1', { top: 0.034 })]),
    box([0.2, 0.21, 0.52], [0, 0.45, 0], 't1', { r: 0.09 }),
    side([[0.1, 0.44], [0.27, 0.46], [0.34, 0.66], [0.47, 0.6], [0.5, 0.65], [0.36, 0.79], [0.29, 0.81], [0.2, 0.74]], 0.09, [0, 0, 0], 't1'),
    side([[0.14, 0.54], [0.2, 0.745], [0.29, 0.818], [0.275, 0.835], [0.18, 0.78], [0.1, 0.56]], 0.05, [0, 0, 0], '#5a4434'),
    ...[-1, 1].flatMap((k) => [box([0.012, 0.022, 0.022], [k * 0.045, 0.725, 0.35], EYE, { r: 0.005 }), box([0.022, 0.05, 0.024], [k * 0.03, 0.82, 0.27], 't1', { r: 0.009, turn: [-15, 0, 0] })]),
    rod(0.012, 0.28, [0, 0.67, 0.27], PINE, { turn: ACROSS }),
    box([0.215, 0.03, 0.2], [0, 0.55, -0.02], 't2', { r: 0.014 }),
    box([0.226, 0.14, 0.05], [0, 0.49, -0.02], 't2', { r: 0.012 }),
    side([[-0.23, 0.51], [-0.33, 0.5], [-0.4, 0.4], [-0.39, 0.26], [-0.34, 0.36], [-0.24, 0.45]], 0.04, [0, 0, 0], '#5a4434'),
  ])),
  toy('play-kitchen', 'Play kitchen', 'toy cooker sink children kids nursery playroom pretend wooden', [0.74, 0.326, 1.04], { tints: [{ name: 'Doors', tone: '#8fb0b0' }] }, moved([0, 0, -0.003], [
    box([0.72, 0.5, 0.29], [0, 0.25, -0.01], '#efe9dc'),
    box([0.74, 0.025, 0.32], [0, 0.512, 0], PINE, { r: 0.006 }),
    box([0.72, 0.414, 0.02], [0, 0.727, -0.145], '#efe9dc', { r: 0.004 }),
    box([0.74, 0.02, 0.12], [0, 0.94, -0.095], PINE, { r: 0.005 }),
    box([0.33, 0.44, 0.014], [-0.175, 0.25, 0.139], 't1', { r: 0.004 }),
    box([0.33, 0.44, 0.014], [0.175, 0.25, 0.139], 't1', { r: 0.004 }),
    box([0.23, 0.17, 0.004], [-0.175, 0.24, 0.147], DARK_GLASS),
    box([0.24, 0.016, 0.02], [-0.175, 0.375, 0.156], PINE, { r: 0.006 }),
    box([0.016, 0.13, 0.02], [0.045, 0.3, 0.156], PINE, { r: 0.006 }),
    ...[-0.26, -0.18, -0.1].map((x) => rod(0.017, 0.02, [x, 0.435, 0.152], '#d98f52', { turn: FACING })),
    ...[-0.255, -0.105].flatMap((x) => [rod(0.06, 0.006, [x, 0.527, 0], '#3f4245'), rod(0.035, 0.004, [x, 0.531, 0], '#b8493c')]),
    box([0.25, 0.006, 0.2], [0.19, 0.5265, 0.01], '#c9ced0', { r: 0.002 }),
    box([0.2, 0.004, 0.15], [0.19, 0.5305, 0.01], '#8f989d'),
    rod(0.01, 0.13, [0.19, 0.59, -0.11], '#c9ced0'),
    box([0.018, 0.018, 0.09], [0.19, 0.65, -0.075], '#c9ced0', { r: 0.008 }),
    lathe([[0.04, 0.53], [0.05, 0.58], [0.05, 0.59], [0, 0.592]], '#d9b04c', { at: [-0.255, 0.004, 0] }),
    box([0.014, 0.012, 0.09], [-0.255, 0.578, 0.09], '#6b5b4a', { r: 0.004 }),
    ...[-0.2, 0.02].map((x, i) => box([0.07, 0.09, 0.07], [x, 0.995, -0.09], i ? '#d0574b' : '#e0b04a', { r: 0.012 })),
  ])),
  toy('play-tent', 'Play tent', 'tepee teepee wigwam den toy children kids nursery playroom bedroom', [1.186, 1.186, 1.608], { tints: [{ name: 'Cloth', tone: '#e6ddca' }] }, [
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => bar(0.014, [x * 0.58, 0.007, z * 0.58], [x * -0.12, 1.6, z * -0.12], PINE))),
    ...[[-1, 0], [1, 0], [0, -1]].map(([a, b]) => facet([wall(a, b, -1, 0.02), wall(a, b, 1, 0.02), wall(a, b, 1, 1.18), wall(a, b, -1, 1.18)], 0.006, 't1')),
    // the front of it is open: a flap to each side, tied back
    ...[-1, 1].flatMap((k) => [facet([[k * 0.571, 0.02, 0.571], [k * 0.36, 0.02, 0.571], [k * 0.27, 0.36, 0.448], [0, 0.86, 0.268], [0, 1.18, 0.152], [k * 0.152, 1.18, 0.152]].map(([x, y, z]): V3 => [x, y, z + 0.004]), 0.006, 't1'), box([0.09, 0.03, 0.012], [k * 0.315, 0.36, 0.46], RUST, { r: 0.005, turn: [-20, 0, k * -16] })]),
    box([0.98, 0.025, 0.98], [0, 0.0125, 0], '#b9c4bd', { r: 0.01 }),
    box([0.36, 0.11, 0.3], [-0.16, 0.08, -0.12], MUSTARD, { r: 0.05, turn: [0, 20, 0] }),
    box([0.34, 0.1, 0.3], [0.2, 0.075, -0.2], '#5d7a7c', { r: 0.046, turn: [0, -24, 0] }),
  ]),
  toy('teddy-bear', 'Teddy bear', 'soft toy cuddly children kids nursery bedroom', [0.259, 0.277, 0.353], { stands: 'top', tints: [{ name: 'Fur', tone: '#a87c50' }, { name: 'Bow', tone: '#a8433a' }] }, moved([0, 0, -0.045], [
    ball([0.19, 0.204, 0.17], [0, 0.102, -0.01], 't1'),
    ball([0.13, 0.14, 0.07], [0, 0.1, 0.05], '#d3b48c'),
    ball([0.16, 0.15, 0.15], [0, 0.255, 0], 't1'),
    ball([0.082, 0.062, 0.062], [0, 0.232, 0.07], '#d3b48c'),
    box([0.026, 0.018, 0.016], [0, 0.247, 0.098], EYE, { r: 0.007 }),
    box([0.014, 0.016, 0.01], [-0.034, 0.277, 0.063], EYE, { r: 0.004, ...row(2, 0.068) }),
    ...[-1, 1].flatMap((k) => [
      ball([0.064, 0.064, 0.034], [k * 0.062, 0.321, -0.005], 't1'),
      ball([0.04, 0.04, 0.026], [k * 0.061, 0.319, 0.004], '#d3b48c'),
      box([0.056, 0.13, 0.056], [k * 0.096, 0.135, 0.026], 't1', { r: 0.026, turn: [-38, k * 14, 0] }),
      box([0.066, 0.064, 0.15], [k * 0.07, 0.034, 0.1], 't1', { r: 0.024, turn: [0, k * 22, 0] }),
      rod(0.027, 0.014, [k * 0.097, 0.036, 0.168], '#d3b48c', { turn: [90, k * 22, 0] }),
      cut([[0, 0], [0.042, 0.02], [0.042, -0.02]].map(([x, y]): P2 => [k * x, y]), 0.02, [0, 0.183, 0.052], 't2'),
    ]),
  ])),
]

// ── Music ──

const music = family('item', 'Play and music', 'MUS')

/** Seven octaves: the white ones as one, with the front of it at z, and the black ones in their twos and threes. */
const keys = (y: number, z: number) => [
  box([1.225, 0.022, 0.148], [0, y, z - 0.074], '#f3efe6', { r: 0.002 }),
  ...[0.021, 0.049, 0.095, 0.121, 0.148].map((x) => box([0.012, 0.014, 0.092], [mm(-0.6125 + x), y + 0.016, z - 0.101], '#17171a', row(7, 0.175))),
]
/** The black ones on the plan: fewer of them, and as far apart as each other, or there is nothing but lines. */
const blacks = (z: number) => Array.from({ length: 20 }, (_, i) => square(0.02, 0.1, -0.6 + i * 0.063, z))
const PEDAL = (x: number, y: number, z: number, n: number) => box([0.022, 0.012, 0.1], [x - (n - 1) * 0.03, y, z], BRASS, { r: 0.005, ...row(n, 0.06) })
/** The case of a grand piano from above, [across, out to the front]: straight on the left, and bent on the right. And the same again, so much further in. */
const WING: P2[] = [[-0.74, 0.32], [-0.74, -0.48], [-0.71, -0.64], [-0.6, -0.77], [-0.4, -0.84], [-0.16, -0.85], [0.05, -0.8], [0.2, -0.68], [0.29, -0.52], [0.4, -0.36], [0.55, -0.22], [0.68, -0.06], [0.735, 0.12], [0.74, 0.32]]
const inWing = WING.map(([x, z]): P2 => [x - Math.sign(x) * 0.03 * (Math.abs(x) > 0.3 ? 1 : 0.5), z + (z < -0.3 ? 0.03 : 0)])
/** Its lid: how it lies when it is shut, and how far it is lifted. */
const LID = 38
/** Three legs that a pole stands on, and the pole. */
const tripod = (x: number, z: number, h: number, out: number, r = 0.01) => [rod(r, h - 0.06, [x, 0.06 + (h - 0.06) / 2, z], CHROME), ...[0, 120, 240].map((q) => board([0.02, 0.01], [x, 0.18, z], [mm(x + out * Math.sin(q * RAD)), 0.006, mm(z + out * Math.cos(q * RAD))], CHROME))]
/** A drum that stands with its foot at a place, or lies with it there: its shell, the hoop round its top, and the skins at both ends of it. */
const drum = (r: number, h: number, at: V3, turn?: V3, hoop = CHROME) => {
  const more = { at, ...(turn ? { turn } : {}) }
  return [lathe([[r, 0], [r, h + 0.002]], 't1', more), lathe([[r + 0.012, h - 0.03], [r + 0.012, h + 0.004]], hoop, more), lathe([[r + 0.012, h + 0.004], [0, h + 0.004]], '#efece3', more), lathe([[0, 0.004], [r, 0.004]], '#efece3', more)]
}
/** A cymbal, with an underside for whoever sits behind it. */
const cymbal = (r: number, at: V3, turn?: V3) => {
  const more = { at, ...(turn ? { turn } : {}) }
  return [lathe([[r, 0], [r * 0.26, r * 0.09], [r * 0.16, r * 0.2], [0, r * 0.2]], '#c9a44c', more), lathe([[0, -0.001], [r, -0.001]], '#b08d3e', more)]
}
/** A guitar from its front, the right half of it from the foot up. */
const GUITAR: P2[] = [[0, 0], [0.09, 0.01], [0.16, 0.055], [0.195, 0.135], [0.19, 0.215], [0.15, 0.285], [0.122, 0.325], [0.13, 0.375], [0.144, 0.42], [0.125, 0.468], [0.06, 0.494], [0, 0.496]]
const body = (k: number): P2[] => [...GUITAR, ...GUITAR.slice(1, -1).reverse().map(([x, y]): P2 => [-x, y])].map(([x, y]) => [x * k, 0.24 + (y - 0.24) * k])

const instruments: LibThing[] = [
  music('piano-upright', 'Piano, upright', 'instrument keys keyboard living music room school pub church hall', [1.52, 0.6, 1.22], { solid: true, tints: [{ name: 'Case', tone: WALNUT }], above: drawn(square(1.5, 0.29, 0, 0.156), square(1.52, 0.33, 0, -0.135), square(1.36, 0.17, 0, 0.19), ...blacks(0.163)) }, [
    box([1.46, 1.16, 0.28], [0, 0.61, -0.15], 't1', { r: 0.004 }),
    box([1.52, 0.03, 0.33], [0, 1.205, -0.135], 't1', { r: 0.008 }),
    box([1.46, 0.07, 0.3], [0, 0.625, 0.13], 't1', { r: 0.004 }),
    ...[-1, 1].flatMap((k) => [
      side([[0, 0.59], [0.28, 0.59], [0.29, 0.7], [0.27, 0.745], [0.06, 0.77], [0, 0.86]], 0.05, [k * 0.725, 0, 0], 't1'),
      box([0.07, 0.5, 0.07], [k * 0.7, 0.34, 0.225], 't1', { r: 0.012 }),
      box([0.075, 0.09, 0.32], [k * 0.7, 0.045, 0.13], 't1', { r: 0.012 }),
      box([0.5, 0.26, 0.012], [k * 0.33, 0.985, -0.008], 't1', { r: 0.005 }),
    ]),
    ...keys(0.671, 0.262),
    box([1.4, 0.02, 0.058], [0, 0.668, 0.271], 't1', { r: 0.004 }),
    box([1.4, 0.11, 0.014], [0, 0.735, 0.092], 't1', { r: 0.004, turn: [-14, 0, 0] }),
    box([1.26, 0.008, 0.012], [0, 0.692, 0.108], '#8c2f2b'),
    box([0.86, 0.014, 0.045], [0, 0.852, 0.012], 't1', { r: 0.004 }),
    box([1.2, 0.4, 0.012], [0, 0.34, -0.008], 't1', { r: 0.005 }),
    PEDAL(0, 0.06, 0.03, 2),
    cut([[0.2, 0], [0, 0.012], [-0.2, 0], [-0.2, 0.26], [0, 0.248], [0.2, 0.26]], 0.004, [0, 0.86, 0.03], '#f1ece0', { turn: [-6, 0, 0] }),
  ]),
  music('piano-grand', 'Piano, baby grand', 'instrument keys keyboard living music room hotel hall concert', [1.48, 1.49, 1.86], { solid: true, tints: [{ name: 'Case', tone: '#232327' }], above: drawn([[-0.74, 0.745], ...WING.map(([x, z]): P2 => [x, z + 0.105]), [0.74, 0.745]], square(1.36, 0.18, 0, 0.63), ...blacks(0.59)) }, moved([0, 0, 0.105], [
    flat(WING, 0.24, [0, 0.74, 0], 't1'),
    flat(inWing, 0.004, [0, 0.863, 0], '#b8944e'),
    flat([...WING.slice(0, 7), ...inWing.slice(0, 7).reverse()], 0.07, [0, 0.895, 0], 't1'),
    flat([...WING.slice(6), ...inWing.slice(6).reverse()], 0.07, [0, 0.895, 0], 't1'),
    ...[[-0.55, -0.7, -0.6], [-0.3, -0.72, -0.22], [-0.02, -0.55, 0.06], [0.28, -0.3, 0.32]].map(([x, z, to]) => board([0.02, 0.012], [x, 0.872, z], [to + 0.06, 0.872, 0.2], '#9a7736')),
    box([1.36, 0.03, 0.03], [0, 0.88, 0.2], '#8c2f2b'),
    cut(WING.map(([x, z]) => [x + 0.74, z]), 0.018, [-0.734, 0.942, 0], 't1', { turn: [90, 0, LID] }),
    bar(0.009, [0.68, 0.93, 0.05], [0.21, 1.675, 0.05], '#3a3a40'),
    // where the keys are
    box([1.42, 0.07, 0.36], [0, 0.655, 0.46], 't1', { r: 0.004 }),
    ...[-1, 1].map((k) => side([[0.31, 0.62], [0.62, 0.62], [0.64, 0.69], [0.62, 0.75], [0.5, 0.79], [0.45, 0.93], [0.31, 0.93]], 0.06, [k * 0.71, 0, 0], 't1')),
    ...keys(0.7, 0.605),
    box([1.36, 0.022, 0.03], [0, 0.696, 0.62], 't1', { r: 0.004 }),
    box([1.36, 0.13, 0.014], [0, 0.775, 0.434], 't1', { turn: [-14, 0, 0] }),
    box([1.225, 0.008, 0.012], [0, 0.719, 0.452], '#8c2f2b'),
    box([1.36, 0.02, 0.13], [0, 0.918, 0.365], 't1'),
    box([0.72, 0.24, 0.014], [0, 1.045, 0.345], 't1', { r: 0.004, turn: [-14, 0, 0] }),
    box([0.72, 0.014, 0.04], [0, 0.936, 0.384], 't1', { r: 0.003 }),
    cut([[0.2, 0], [0, 0.012], [-0.2, 0], [-0.2, 0.26], [0, 0.248], [0.2, 0.26]], 0.004, [0, 0.942, 0.386], '#f1ece0', { turn: [-14, 0, 0] }),
    // what it stands on, and its pedals
    ...[[-0.63, 0.5], [0.63, 0.5], [-0.25, -0.6]].flatMap(([x, z]) => [lathe([[0, 0.045], [0.032, 0.045], [0.034, 0.3], [0.055, 0.5], [0.06, 0.625]], 't1', { at: [x, 0, z] }), box([0.05, 0.05, 0.05], [x, 0.025, z], BRASS, { r: 0.018 })]),
    ...[-0.07, 0.07].map((x) => box([0.026, 0.5, 0.026], [x, 0.37, 0.3], 't1', { r: 0.006 })),
    box([0.24, 0.05, 0.12], [0, 0.115, 0.31], 't1', { r: 0.008 }),
    PEDAL(0, 0.09, 0.4, 3),
  ])),
  music('piano-stool', 'Piano stool', 'duet bench seat instrument padded', [0.76, 0.35, 0.506], { tints: [{ name: 'Legs', tone: WALNUT }, { name: 'Cushion', tone: '#2f2b2b' }] }, [
    box([0.76, 0.075, 0.35], [0, 0.405, 0], 't1', { r: 0.004 }),
    box([0.75, 0.065, 0.34], [0, 0.468, 0], 't2', { r: 0.024 }),
    lathe([[0.017, 0], [0.026, 0.24], [0.022, 0.37]], 't1', { at: [-0.33, 0, -0.125], ...four(0.66, 0.25) }),
    ...[-0.18, 0, 0.18].map((x) => box([0.018, 0.01, 0.018], [x, 0.501, 0], '#211e1e', { r: 0.004 })),
  ]),
  music('guitar', 'Guitar on a stand', 'acoustic folk classical instrument strings music', [0.39, 0.39, 1.144], { tints: [{ name: 'Front', tone: '#d9ae72' }, { name: 'Sides', tone: '#7a4a2b' }] }, moved([0, -0.005, 0.035], [
    ...leaning(11, [0, 0.12, 0.06], [
      cut(body(1), 0.095, [0, 0, 0], 't2'),
      cut(body(0.965), 0.004, [0, 0, 0.0485], 't1'),
      rod(0.061, 0.003, [0, 0.335, 0.0515], '#8d5b30', { turn: FACING }),
      rod(0.05, 0.004, [0, 0.335, 0.0535], '#2b211b', { turn: FACING }),
      box([0.15, 0.024, 0.01], [0, 0.135, 0.0545], '#3b2a20', { r: 0.003 }),
      box([0.05, 0.42, 0.024], [0, 0.68, 0.035], 't2', { r: 0.008 }),
      box([0.052, 0.51, 0.008], [0, 0.625, 0.054], '#3b2a20'),
      box([0.046, 0.003, 0.003], [0, 0.56, 0.059], '#c9c3b4', row(4, 0, 0.072)),
      cut([[0.027, 0], [0.041, 0.04], [0.036, 0.16], [-0.036, 0.16], [-0.041, 0.04], [-0.027, 0]], 0.018, [0, 0.878, 0.045], 't2'),
      box([0.108, 0.016, 0.012], [0, 0.945, 0.045], '#e8e2d2', { r: 0.004, ...row(3, 0, 0.038) }),
      box([0.0015, 0.75, 0.0015], [-0.014, 0.51, 0.061], '#e8e2d2', row(3, 0.014)),
    ]),
    ...[-1, 1].flatMap((k) => [bar(0.01, [k * 0.02, 0.44, -0.12], [k * 0.17, 0.01, 0.06], IRON), box([0.016, 0.016, 0.13], [k * 0.09, 0.105, 0.085], IRON), box([0.02, 0.035, 0.02], [k * 0.09, 0.12, 0.15], IRON, { r: 0.007 })]),
    bar(0.01, [0, 0.44, -0.12], [0, 0.01, -0.22], IRON),
    box([0.27, 0.016, 0.016], [0, 0.105, 0.024], IRON),
  ])),
  music('drums', 'Drum kit', 'drums instrument cymbals snare bass tom band music room', [1.717, 1.288, 1.223], { tints: [{ name: 'Shells', tone: '#8e2f2c' }] }, moved([-0.001, 0.001, 0.241], [
    ...drum(0.27, 0.4, [0, 0.285, -0.12], FACING, BLACK),
    ...[-1, 1].map((k) => bar(0.01, [k * 0.22, 0.2, 0.12], [k * 0.36, 0.006, 0.26], CHROME)),
    ...[-0.17, 0.17].flatMap((x) => drum(0.148, 0.19, [x, 0.63, 0.02], [-16, 0, 0])),
    rod(0.012, 0.22, [0, 0.65, 0.02], CHROME),
    box([0.07, 0.024, 0.024], [0, 0.64, 0.02], CHROME, { r: 0.005 }),
    ...drum(0.2, 0.38, [-0.52, 0.2, -0.32]),
    ...[0, 120, 240].map((q) => box([0.014, 0.4, 0.014], [mm(-0.52 + 0.205 * Math.sin(q * RAD)), 0.2, mm(-0.32 + 0.205 * Math.cos(q * RAD))], CHROME)),
    ...tripod(0.3, -0.42, 0.55, 0.2),
    ...drum(0.176, 0.13, [0.3, 0.54, -0.42]),
    ...tripod(0.66, -0.3, 0.9, 0.22),
    ...cymbal(0.18, [0.66, 0.85, -0.3]),
    ...tripod(0.58, 0.16, 1.18, 0.24),
    ...cymbal(0.21, [0.58, 1.16, 0.16], [-14, 0, 10]),
    ...tripod(-0.6, 0.12, 1.02, 0.24),
    ...cymbal(0.26, [-0.6, 1, 0.12], [-14, 0, -8]),
    ...tripod(0, -0.72, 0.46, 0.22, 0.016),
    lathe([[0.15, 0.44], [0.165, 0.46], [0.165, 0.5], [0.14, 0.515], [0, 0.515]], BLACK, { at: [0, 0, -0.72] }),
  ])),
  music('music-stand', 'Music stand', 'sheet orchestra instrument practice score', [0.48, 0.403, 1.264], { tints: [{ name: 'Metal', tone: IRON }] }, moved([0, -0.002, -0.061], [
    ...tripod(0, 0, 1.02, 0.26).map((x) => ({ ...x, tone: 't1' })),
    ...leaning(18, [0, 0.98, 0.02], [
      box([0.48, 0.3, 0.004], [0, 0.15, 0], 't1'),
      box([0.48, 0.006, 0.05], [0, 0.003, 0.024], 't1'),
      cut([[0.2, 0], [0, 0.01], [-0.2, 0], [-0.2, 0.27], [0, 0.26], [0.2, 0.27]], 0.004, [0, 0.008, 0.006], '#f1ece0'),
      ...[-0.1, 0.1].flatMap((x) => [0, 1, 2, 3].map((i) => box([0.15, 0.008, 0.001], [x, 0.06 + i * 0.055, 0.0085], '#8f8b82'))),
    ]),
  ])),
]

// ── Games ──

const game = family('item', 'Play and music', 'GAM')

const BAIZE = '#2f7a4f'
/** A table with cushions and pockets: how long, how wide and how high it is outside, how broad its frame is, and what the balls are like. */
const pockets = (long: number, wide: number, high: number, rim: number, legs: number, cue: readonly [number, number], balls: Shape[]): Shape[] => {
  const [x, z] = [long / 2 - rim, wide / 2 - rim]
  const slate = high - 0.05
  return [
    box([long - 0.12, 0.2, wide - 0.12], [0, high - 0.16, 0], 't1', { r: 0.006 }),
    box([long - rim * 1.4, 0.012, wide - rim * 1.4], [0, slate - 0.006, 0], 't2'),
    ...[-1, 1].flatMap((k) => [
      box([long, 0.062, rim - 0.03], [0, high - 0.031, k * (wide / 2 - (rim - 0.03) / 2)], 't1', { r: 0.012 }),
      box([rim - 0.03, 0.06, wide - 0.02], [k * (long / 2 - (rim - 0.03) / 2), high - 0.031, 0], 't1', { r: 0.012 }),
      // the cushions stop short of the pockets
      box([x - 0.13, 0.034, 0.045], [-x / 2, slate + 0.017, k * (z + 0.008)], 't2', { r: 0.012, ...row(2, x) }),
      box([0.045, 0.034, z * 2 - 0.2], [k * (x + 0.008), slate + 0.017, 0], 't2', { r: 0.012 }),
    ]),
    rod(0.055, 0.004, [-x, high + 0.001, -z], '#141414', { again: [{ n: 3, by: [mm(x), 0, 0] }, { n: 2, by: [0, 0, mm(z * 2)] }] }),
    box([0.14, high - 0.24, 0.14], [mm(-(long / 2 - 0.26)), (high - 0.24) / 2, mm(-(wide / 2 - 0.2))], 't1', { r: 0.02, again: [{ n: legs, by: [mm((long - 0.52) / (legs - 1)), 0, 0] }, { n: 2, by: [0, 0, mm(wide - 0.4)] }] }),
    ...balls.map((b) => ({ ...b, at: [b.at[0], mm(slate + b.at[1]), b.at[2]] as V3 })),
    // its thin end on the cloth, and the other on the frame
    bar(0.006, [cue[1], slate + 0.008, wide * 0.19], [cue[0], high + 0.013, wide / 2 - rim * 0.6], '#c9a26a', { top: 0.012 }),
  ]
}
/** One of the balls: a small block with its corners off is as round as it needs to be. */
const potted = (x: number, z: number, tone: string, more = {}) => box([0.052, 0.052, 0.052], [x, 0.026, z], tone, { r: 0.018, ...more })
/** One rod of table football with its men: how far along the table it is, how many they are, how far apart, and which side it is worked from. */
const men = (x: number, n: number, gap: number, k: number, tone: string) => [
  box([0.014, 0.014, 0.94], [x, 0.85, k * 0.06], CHROME),
  box([0.034, 0.034, 0.11], [x, 0.85, k * 0.57], BLACK, { r: 0.012 }),
  box([0.03, 0.15, 0.036], [x, 0.8, mm(-((n - 1) * gap) / 2)], tone, { r: 0.01, ...(n > 1 ? row(n, 0, 0, gap) : {}) }),
]
/** The eight rods of a table. */
const MEN = [[-0.56, 1, 0, 1], [-0.4, 2, 0.24, 1], [-0.24, 3, 0.19, -1], [-0.08, 5, 0.118, 1], [0.08, 5, 0.118, -1], [0.24, 3, 0.19, 1], [0.4, 2, 0.24, -1], [0.56, 1, 0, -1]]
/** Every other slice of a dartboard, from `r0` out to `r`: the black ones, and the red parts of their doubles and trebles. */
const slices = (r: number, z: number, tone: string, r0 = 0) => {
  const on = (far: number, q: number): P2 => [far * Math.sin(q * RAD), far * Math.cos(q * RAD)]
  return Array.from({ length: 10 }, (_, i) => cut([...(r0 ? [on(r0, i * 36 + 9), on(r0, i * 36 - 9)] : [on(0, 0)]), on(r, i * 36 - 9), on(r, i * 36 + 9)], 0.002, [0, 0.225, z], tone))
}
/** What is round on it is turned a little, so that its corners come between two slices and not in the middle of one. */
const ON_BOARD = (z: number) => ({ at: [0, 0.225, z] as V3, turn: [90, 0, 9] as V3 })
/** A bat, turned so many degrees, on the table. */
const bat = (x: number, z: number, deg: number, tone: string) => turned(deg, [x, 0.757, z], [flat([...oval(0.075, 0.08, 12, 0, 0)], 0.012, [0, 0.008, 0], tone), box([0.03, 0.018, 0.1], [0, 0.0095, 0.115], '#c9a26a', { r: 0.006 })])

const games: LibThing[] = [
  game('pool-table', 'Pool table', 'billiards balls cue pub bar games room baize 7 ft', [2.13, 1.22, 0.835], { solid: true, tints: [{ name: 'Wood', tone: '#6a4530' }, { name: 'Cloth', tone: BAIZE }] }, pockets(2.13, 1.22, 0.81, 0.14, 2, [-1.03, 0.2], [
    ...[0, 1, 2, 3].flatMap((i) => Array.from({ length: i + 1 }, (_, j) => potted(0.4 + i * 0.047, (j - i / 2) * 0.054, i === 2 && j === 1 ? '#17171a' : (i + j) % 2 ? '#d8a93a' : '#a8322c'))),
    potted(-0.45, 0.06, '#f3f0e8'),
  ])),
  game('snooker-table', 'Snooker table, full size', 'billiards balls cue club bar games room baize 12 ft', [3.83, 2.04, 0.894], { solid: true, tints: [{ name: 'Wood', tone: '#6a3a28' }, { name: 'Cloth', tone: BAIZE }] }, pockets(3.83, 2.04, 0.87, 0.14, 4, [-1.84, -0.36], [
    box([0.006, 0.002, 1.75], [-1.05, 0.001, 0], '#e8efe6'),
    ...[[-1.05, 0.3, '#d8b53a'], [-1.05, -0.3, '#2c7d57'], [-1.05, 0, '#7a4a2b'], [0, 0, '#2f5fa0'], [0.86, 0, '#d98fa0'], [1.5, 0, '#17171a'], [-1.2, 0.12, '#f3f0e8']].map(([x, z, tone]) => potted(Number(x), Number(z), String(tone))),
    ...[0, 1, 2].flatMap((i) => Array.from({ length: i + 1 }, (_, j) => potted(0.93 + i * 0.047, (j - i / 2) * 0.054, '#a8322c'))),
  ])),
  game('table-tennis', 'Table tennis table', 'ping pong bat net folding sports games room hall school', [2.74, 1.83, 0.912], { solid: true, tints: [{ name: 'Top', tone: '#2c5d86' }] }, [
    box([1.366, 0.022, 1.525], [-0.687, 0.748, 0], 't1', { r: 0.004, ...row(2, 1.374) }),
    ...[-1, 1].flatMap((k) => [box([2.74, 0.0015, 0.02], [0, 0.76, k * 0.7525], WHITE), box([0.02, 0.0015, 1.485], [k * 1.36, 0.76, 0], WHITE)]),
    box([2.7, 0.0015, 0.004], [0, 0.76, 0], WHITE),
    box([0.004, 0.13, 1.75], [0, 0.83, 0], '#39444d'),
    box([0.008, 0.018, 1.77], [0, 0.903, 0], WHITE, { r: 0.002 }),
    ...[-1, 1].flatMap((k) => [box([0.03, 0.2, 0.03], [0, 0.812, k * 0.9], BLACK, { r: 0.008 }), box([0.03, 0.02, 0.16], [0, 0.727, k * 0.825], BLACK)]),
    box([1.2, 0.05, 0.03], [-0.687, 0.712, -0.66], BLACK, { again: [{ n: 2, by: [1.374, 0, 0] }, { n: 2, by: [0, 0, 1.32] }] }),
    box([0.04, 0.738, 0.04], [-1.2, 0.369, -0.6], BLACK, { again: [{ n: 2, by: [2.4, 0, 0] }, { n: 2, by: [0, 0, 1.2] }] }),
    box([0.04, 0.738, 0.04], [-0.12, 0.369, -0.6], BLACK, { again: [{ n: 2, by: [0.24, 0, 0] }, { n: 2, by: [0, 0, 1.2] }] }),
    box([0.03, 0.03, 1.16], [-1.2, 0.2, 0], BLACK, row(2, 2.4)),
    ...bat(-0.85, 0.32, 30, '#a8322c'),
    ...bat(0.9, -0.36, 200, '#a8322c'),
    box([0.04, 0.04, 0.04], [-0.55, 0.779, 0.2], '#f3efe2', { r: 0.014 }),
  ]),
  game('table-football', 'Table football', 'foosball babyfoot fussball pub bar games room kids', [1.38, 1.25, 0.9], { solid: true, tints: [{ name: 'Wood', tone: '#7a5236' }], above: drawn(...MEN.map(([x, , , k]) => square(0.014, 0.92, x, k * 0.05)), square(1.38, 0.76), square(1.3, 0.68), square(0.01, 0.68), oval(0.1, 0.1, 12), ...MEN.map(([x]) => square(0.014, 0.66, x, 0)), ...MEN.map(([x, , , k]) => square(0.034, 0.11, x, k * 0.57))) }, [
    cut(holed(square(1.38, 0.76), square(1.3, 0.68)), 0.28, [0, 0.76, 0], 't1', { turn: [90, 0, 0] }),
    box([1.33, 0.06, 0.71], [0, 0.68, 0], '#3c8553'),
    box([0.01, 0.002, 0.68], [0, 0.711, 0], '#dfeadf'),
    ...[-1, 1].flatMap((k) => [box([0.004, 0.09, 0.22], [k * 0.649, 0.757, 0], '#17171a'), box([0.09, 0.65, 0.09], [k * 0.6, 0.325, -0.29], 't1', { r: 0.01, ...row(2, 0, 0, 0.58) }), box([0.04, 0.05, 0.5], [k * 0.6, 0.2, 0], 't1')]),
    lathe([[0.1, 0.71], [0.1, 0.712], [0.092, 0.712], [0.092, 0.71]], '#dfeadf'),
    ...MEN.flatMap(([x, n, gap, k]) => men(x, n, gap, k, k > 0 ? '#b0352f' : '#2f5fa0')),
  ]),
  game('dartboard', 'Dartboard', 'darts pub bar games room bullseye bristle', [0.45, 0.048, 0.45], { stands: 'wall', h: 1.505 }, [
    rod(0.225, 0.032, [0, 0.225, -0.008], '#1d1d1f', { turn: FACING }),
    // from the back: the doubles, the slices, and the trebles. The green of those begins out of sight, at a width that has as many sides as there are
    // slices, and lies lower than the black ones, or it would cover them on the drawing of a wall.
    lathe([[0.17, 0], [0.17, 0.003], [0, 0.003]], '#2f7a4f', ON_BOARD(0.008)),
    ...slices(0.17, 0.012, '#b0352f'),
    lathe([[0.158, 0], [0.158, 0.003], [0, 0.003]], '#e6dcc0', ON_BOARD(0.012)),
    lathe([[0.151, -0.006], [0.107, -0.004], [0.107, 0.002], [0.098, 0.002]], '#2f7a4f', ON_BOARD(0.015)),
    ...slices(0.161, 0.018, '#1d1d1f'),
    ...slices(0.107, 0.02, '#b0352f', 0.098),
    lathe([[0.017, 0], [0.017, 0.003], [0, 0.003]], '#2f7a4f', ON_BOARD(0.018)),
    lathe([[0.008, 0], [0.008, 0.003], [0, 0.003]], '#b0352f', ON_BOARD(0.021)),
  ]),
  game('card-table', 'Card table', 'folding baize bridge poker cards games square', [0.86, 0.86, 0.72], { top: true, tints: [{ name: 'Wood', tone: WALNUT }, { name: 'Cloth', tone: BAIZE }] }, [
    box([0.84, 0.044, 0.84], [0, 0.687, 0], 't1', { r: 0.004 }),
    ...[-1, 1].flatMap((k) => [box([0.86, 0.032, 0.06], [0, 0.703, k * 0.4], 't1', { r: 0.009 }), box([0.06, 0.032, 0.86], [k * 0.4, 0.7025, 0], 't1', { r: 0.009 })]),
    box([0.76, 0.01, 0.76], [0, 0.709, 0], 't2'),
    box([0.034, 0.68, 0.034], [-0.37, 0.34, -0.37], 't1', { r: 0.004, ...four(0.74, 0.74) }),
    ...[-16, 0, 16].map((q, i) => box([0.06, 0.002, 0.09], [i * 0.022 - 0.022, 0.715 + i * 0.002, 0.27 - Math.abs(i - 1) * 0.004], i % 2 ? '#e9e4d6' : '#f7f4ec', { ...(q ? { turn: [0, -q, 0] as V3 } : {}), ...ring(4) })),
  ]),
]

export const DECOR: LibThing[] = [...rugs, ...curtains, ...pictures, ...mirrors, ...ornaments, ...plants, ...trees, ...toys, ...instruments, ...games]
