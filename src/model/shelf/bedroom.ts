// Beds, wardrobes and all that goes in a bedroom, a nursery among them.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { buttoned } from './lounge'
import { bar, books, carcass, dark, doors, drawers, fronted, knob, leg, lift, oblong, oval, pad, PALE_GAP, plant, shelved, SIDEWAYS, tub, tube, vase } from './storage'
import { BLUSH, BRASS, CHARCOAL, CHROME, DARK_WOOD, LINEN, MUSTARD, NAVY, OAK, OATMEAL, PINE, RUST, SAGE, STONE, TEAL, WALNUT, WHITE } from './tones'
import { box, cut, family, four, lathe, row } from './write'

const bed = family('item', 'Beds', 'BED')
const wardrobe = family('item', 'Storage', 'WRD')
const chest = family('item', 'Storage', 'CHD')
const table = family('item', 'Tables and desks', 'TBL')
const store = family('item', 'Storage', 'STG')

const SHEET = '#f1eee8'
const COVER = (tone: string) => ({ name: 'Cover', tone })
const THROW = (tone: string) => ({ name: 'Throw', tone })

/** A pillow on a mattress whose top is so high, stood up by so many degrees from lying flat: how wide, where across, and how far its middle is from the back. The same pillow a second time is beside it. */
const pillow = (wide: number, x: number, top: number, z: number, lean: number, tone: string, more = {}): Shape => {
  const q = (lean * Math.PI) / 180
  return box([wide, 0.14, 0.42], [x, top - 0.03 + 0.21 * Math.sin(q) + 0.07 * Math.cos(q), z], tone, { r: 0.045, turn: [lean, 0, 0], ...more })
}
/**
 * Made up, on a mattress so wide and so long whose top is so high: a sheet, a cover turned down at the head of it, a throw across the foot, and pillows. Its head is at the back.
 * `deep`: how thick the mattress is. `flat`: one pillow lies on it, where there is another bed close over it or it is that one. `off`: how far they are from the head of it.
 */
const made = (w: number, l: number, top: number, { deep = 0.22, flat = false, off = 0 } = {}): Shape[] => {
  const two = w > 1.1
  const wide = two ? Math.min(0.74, w / 2 - 0.03) : Math.min(0.7, w - 0.14)
  const [x, both, z] = [two ? -w / 4 : 0, two ? row(2, w / 2) : {}, off - l / 2]
  return [
    box([w, deep, l], [0, top - deep / 2, 0], SHEET, { r: 0.04 }),
    box([w + 0.06, deep - 0.02, l * 0.66], [0, top - deep / 2 + 0.055, l * 0.17 + 0.03], 't2', { r: 0.06 }),
    box([w + 0.05, 0.075, 0.3], [0, top + 0.03, -l * 0.13], SHEET, { r: 0.035 }),
    box([w + 0.08, deep - 0.018, 0.42], [0, top - deep / 2 + 0.0642, l * 0.32], 't3', { r: 0.056 }),
    // white ones against the head of it, others in front of them that go with the cover, and a cushion
    ...(flat ? [pillow(wide, x, top, z + 0.23, 11, SHEET, both)] : [pillow(wide, x, top, z + 0.12, 66, SHEET, both), pillow(wide - 0.03, x, top, z + 0.275, 54, 't2', both)]),
    ...(two ? [box([0.46, 0.13, 0.31], [0, top + 0.145, z + 0.425], 't3', { r: 0.042, turn: [48, 0, 0] })] : []),
  ]
}

/** The same turned to run along the wall, with its head to the left. */
const along = (parts: Shape[]): Shape[] =>
  parts.map((x) => ({
    ...x,
    ...(x.s === 'box' && { size: [x.size[2], x.size[1], x.size[0]] }),
    at: [x.at[2], x.at[1], mm(-x.at[0])],
    ...(x.turn && { turn: [0, 0, -x.turn[0]] }),
    ...(x.again && { again: x.again.map((g) => ('by' in g ? { n: g.n, by: [g.by[2], g.by[1], mm(-g.by[0])] } : g)) }),
  })) as Shape[]

/** A wooden one, for a mattress so wide and so long. */
const wooden = (w: number, l: number): [V3, Shape[]] => [
  [mm(w + 0.12), l + 0.1, 1.07],
  [
    box([0.06, 1.03, 0.056], [-w / 2 - 0.02, 0.515, -l / 2 - 0.02], 't1', { r: 0.006, ...row(2, w + 0.04) }),
    box([w - 0.02, 0.65, 0.03], [0, 0.7, -l / 2 - 0.02], 't1', { r: 0.006 }),
    box([w * 0.88, 0.36, 0.046], [0, 0.82, -l / 2 - 0.017], 't1', { r: 0.014 }),
    box([w + 0.12, 0.05, 0.06], [0, 1.045, -l / 2 - 0.02], 't1', { r: 0.012 }),
    box([0.03, 0.17, l + 0.02], [-w / 2 - 0.025, 0.31, 0], 't1', { r: 0.006, ...row(2, w + 0.05) }),
    box([0.06, 0.42, 0.06], [-w / 2 - 0.02, 0.21, l / 2 + 0.02], 't1', { r: 0.006, ...row(2, w + 0.04) }),
    box([w - 0.02, 0.17, 0.032], [0, 0.31, l / 2 + 0.02], 't1', { r: 0.006 }),
    box([w + 0.03, 0.02, l - 0.02], [0, 0.32, 0], 't1'),
    ...made(w, l, 0.55),
  ],
]
/** On a base covered in cloth, in two halves with drawers in them. */
const divan = (w: number, l: number): [V3, Shape[]] => [
  [mm(w + 0.08), mm(l + 0.11), 1.12],
  [
    box([w + 0.04, 0.66, 0.08], [0, 0.79, -l / 2 - 0.015], 't1', { r: 0.02 }),
    box([(w + 0.02) / 4 - 0.008, 0.6, 0.05], [-(w + 0.02) * 0.375, 0.8, -l / 2 + 0.018], 't1', { r: 0.02, ...row(4, (w + 0.02) / 4) }),
    box([0.06, 0.5, 0.02], [-w * 0.3, 0.3, -l / 2 - 0.03], CHARCOAL, row(2, w * 0.6)),
    box([w + 0.02, 0.3, l / 2 - 0.004], [0, 0.2, -l / 4 + 0.025], 't1', { r: 0.012, ...row(2, 0, 0, l / 2) }),
    box([0.03, 0.2, l / 2 - 0.16], [-w / 2 - 0.005, 0.2, -l / 4 + 0.025], 't1', { r: 0.01, ...four(w + 0.01, l / 2) }),
    box([0.014, 0.02, 0.14], [-w / 2 - 0.022, 0.235, -l / 4 + 0.025], CHROME, { r: 0.005, ...four(w + 0.044, l / 2) }),
    bar(0.026, 0.056, [-w / 2 + 0.12, 0.028, -l / 2 + 0.16], CHARCOAL, four(w - 0.24, l - 0.26)),
    ...lift(made(w, l, 0.565), 0, 0, 0.025),
  ],
]

/** One with a head that comes round it, on the plan. The buttons of the head are left out, which from above are only specks. */
const winged = (w: number, l: number): P2[][] => {
  const [out, at, head] = [w / 2 + 0.085, w / 2 + 0.005, -l / 2]
  return [
    oblong(w + 0.15, l + 0.165, 0, -0.0075),
    oblong(w, l),
    ...[-w / 4, w / 4].map((x) => oblong(w / 2 - 0.05, 0.38, x, head + 0.27)),
    oblong(w + 0.05, 0.3, 0, -l * 0.13),
    oblong(w + 0.08, 0.42, 0, l * 0.32),
    ([[-out, head - 0.09], [out, head - 0.09], [out, head + 0.14], [at, head + 0.14], [at, head + 0.01], [-at, head + 0.01], [-at, head + 0.14], [-out, head + 0.14]] as const).map(([a, b]): P2 => [mm(a), mm(b)]),
  ]
}
/** One whose mattress lifts, for all that is kept under it: a low frame covered in cloth, a strap to lift it by, and a high buttoned head. */
const ottoman = (w: number, l: number): [V3, Shape[], P2[][]] => {
  const n = Math.round(w / 0.255)
  return [
    [mm(w + 0.17), mm(l + 0.18), 1.22],
    [
      box([w + 0.15, 1.17, 0.1], [0, 0.635, -l / 2 - 0.04], 't1', { r: 0.03 }),
      ...buttoned(n, (w - 0.13) / n / Math.SQRT2, [0, 0.8, -l / 2 + 0.018], 't1', DARK_WOOD),
      box([0.08, 1.17, 0.22], [-w / 2 - 0.045, 0.635, -l / 2 + 0.03], 't1', { r: 0.034, ...row(2, w + 0.09) }),
      box([0.075, 0.3, l + 0.06], [-w / 2 - 0.0375, 0.2, 0.03], 't1', { r: 0.022, ...row(2, w + 0.075) }),
      box([w + 0.14, 0.3, 0.075], [0, 0.2, l / 2 + 0.0375], 't1', { r: 0.022 }),
      box([w, 0.24, l], [0, 0.2, 0], CHARCOAL),
      box([0.2, 0.035, 0.014], [0, 0.315, l / 2 + 0.083], DARK_WOOD, { r: 0.005 }),
      bar(0.022, 0.06, [-w / 2 - 0.035, 0.03, -l / 2 + 0.12], CHROME, four(w + 0.07, l - 0.18)),
      ...made(w, l, 0.53, { off: 0.07 }),
    ],
    winged(w, l),
  ]
}

/** What a mirror is, where there is nothing for it to show. */
const MIRROR = '#bccdd4'
/** Straight at the sides and round over the top, half so far across and so far up, its foot at nothing. */
const arch = (a: number, h: number): P2[] => [[-a, 0], [a, 0], ...Array.from({ length: 9 }, (_, i): P2 => [mm(a * Math.cos((i * Math.PI) / 8)), mm(h - a + a * Math.sin((i * Math.PI) / 8))])]
/** A clothes rail on the plan: its two feet, the rail, and what hangs across it. */
const RAIL: P2[][] = [oblong(0.03, 0.46, -0.53, 0), oblong(0.03, 0.46, 0.53, 0), oblong(1.06, 0.03, 0, 0), ...[-0.43, -0.36, -0.29, -0.215, -0.14, -0.06, 0.02, 0.17, 0.25].map((x) => oblong(0.042, 0.42, x, 0))]

/** The side of an oval basket: boards stood round it from `y` up, so high and so thick, each leaning out so many degrees. */
const staves = (n: number, [a, b]: P2, y: number, h: number, thick: number, out: number, tone: string): Shape[] =>
  oval(n, a, b).map(([x, z], i, all) => {
    const next = all[(i + 1) % n]
    const [mx, mz] = [(x + next[0]) / 2, (z + next[1]) / 2]
    return box([Math.hypot(next[0] - x, next[1] - z) + thick * 0.8, h, thick], [mx, y + h / 2, mz], tone, { r: mm(thick * 0.45), turn: [out, Math.round((Math.atan2(mx / a / a, mz / b / b) * 1800) / Math.PI) / 10, 0] })
  })

/** A basket for a baby on the plan: the stand under it, the basket and what it is lined with, a blanket and the two handles. */
const BASKET: P2[][] = [
  ...[-0.27, 0.27].map((x) => oblong(0.03, 0.33, x)),
  ...[-0.148, 0.148].map((y) => oblong(0.57, 0.022, 0, y)),
  oval(30, 0.387, 0.205),
  oval(30, 0.337, 0.16),
  oval(30, 0.337, 0.16).filter(([x]) => x > -0.04),
  ...[-0.21, 0.21].map((y) => pad(0.18, 0.03, 0, y)),
]

/**
 * A wardrobe on the plan, as an architect draws one: its box, its doors along the front, and the rail in it with the hangers on it. From
 * right above it is a blank board, as a chest of drawers is.
 */
const hung = (w: number, d: number, doors: P2[][]): P2[][] => {
  const n = Math.round(w / 0.2)
  return [oblong(w, d), ...doors, oblong(w - 0.05, 0.014, 0, -0.02), ...Array.from({ length: n }, (_, i) => oblong(Math.max(0.01, 0.0105 * w * d), 0.42, ((i + 0.5) / n - 0.5) * (w - 0.08), -0.02, [6, -4, 3, 8, -7, -2][i % 6]))]
}
/** So many doors side by side that open out. */
const hinged = (w: number, d: number, n: number): P2[][] => hung(w, d, Array.from({ length: n }, (_, i) => oblong(w / n, 0.024, ((i + 0.5) / n - 0.5) * w, d / 2 - 0.012)))
/** So many that slide past one another, each other one behind those beside it. */
const sliding = (w: number, d: number, n: number): P2[][] => {
  const wide = w / n + 0.03
  return hung(w, d, Array.from({ length: n }, (_, i) => oblong(wide, 0.026, (i / (n - 1) - 0.5) * (w - wide), d / 2 - 0.013 - (i % 2) * 0.034)))
}

/** A curtain drawn back to the post behind it, seen from its side: [out from the middle, up]. The post is at its left. */
const DRAPE: P2[] = [[-1.01, 0.24], [-0.82, 0.24], [-0.86, 0.62], [-0.915, 0.98], [-0.86, 1.2], [-0.72, 1.5], [-0.5, 1.75], [-0.34, 1.95], [-1.01, 1.95]]
/** What there is of a four-poster on the plan: from right above there is only the top of it to see. */
const POSTER: P2[][] = [oblong(1.66, 2.14), oblong(1.5, 2, 0, 0.02), oblong(0.68, 0.36, -0.375, -0.78), oblong(0.68, 0.36, 0.375, -0.78), oblong(1.5, 0.28, 0, -0.26), oblong(1.5, 0.42, 0, 0.64), ...[-0.77, 0.77].flatMap((x) => [oblong(0.124, 0.124, x, -1.014), oblong(0.124, 0.124, x, 1.014)])]

/** The end of a child's bed on the floor, half so wide and so high, and round over the top. */
const childs = (a: number, h: number): P2[] => [[-a, 0.1], [a, 0.1], [a, h - 0.1], [a * 0.78, h - 0.03], [a * 0.4, h], [-a * 0.4, h], [-a * 0.78, h - 0.03], [-a, h - 0.1]]
/** What hangs from a rail `y` up, from its shoulders: how far across it is, how long, half how wide, and how thick. */
const hanging = (y: number, x: number, long: number, half: number, tone: string, thick = 0.042): Shape => cut([[-half, -0.1], [-0.05, -0.02], [0.05, -0.02], [half, -0.1], [half + 0.02, -long], [-half - 0.02, -long]], thick, [x, y, 0], tone, { turn: SIDEWAYS })
/** An open wardrobe on the plan: its three bays, with a rail and hangers in the two at the sides. */
const OPEN: P2[][] = [...shelved(2, 0.52, 3), ...[-0.65, 0.65].flatMap((x) => [oblong(0.62, 0.014, x, 0), ...[-0.22, 0, 0.22].map((off, i) => oblong(0.012, 0.42, x + off, 0, [6, -4, 3][i]))])]

/** One of a size, made by one of those above. */
const sized = (id: string, name: string, words: string, [size, parts, above]: [V3, Shape[], P2[][]?], frame: [string, string], cover: string, throws: string): LibThing =>
  bed(id, name, words, size, { solid: true, ...(above && { above }), tints: [{ name: frame[0], tone: frame[1] }, COVER(cover), THROW(throws)] }, parts)

export const BEDROOM: LibThing[] = [
  sized('bed-single', 'Bed, single', '3ft 90 cm wooden frame bedroom spare room', wooden(0.9, 1.9), ['Wood', PINE], NAVY, MUSTARD),
  sized('bed-small-double', 'Bed, small double', '4ft 120 cm queen three quarter wooden frame bedroom', wooden(1.2, 1.9), ['Wood', WHITE], BLUSH, STONE),
  sized('bed-double', 'Bed, double', '4ft6 135 cm standard wooden frame bedroom', wooden(1.35, 1.9), ['Wood', OAK], SAGE, OATMEAL),
  sized('bed-king', 'Bed, king size', '5ft 150 cm wooden frame bedroom master', wooden(1.5, 2), ['Wood', WALNUT], OATMEAL, TEAL),
  sized('bed-super-king', 'Bed, super king size', '6ft 180 cm large wooden frame bedroom master hotel', wooden(1.8, 2), ['Wood', OAK], '#dcd6cb', NAVY),
  sized('divan-single', 'Divan bed, single', '3ft 90 cm drawers headboard upholstered base mattress bedroom', divan(0.9, 1.9), ['Base and headboard', '#8f9396'], LINEN, SAGE),
  sized('divan-double', 'Divan bed, double', '4ft6 135 cm drawers headboard upholstered base mattress bedroom', divan(1.35, 1.9), ['Base and headboard', STONE], '#dcd6cb', RUST),
  sized('divan-king', 'Divan bed, king size', '5ft 150 cm drawers headboard upholstered base mattress bedroom', divan(1.5, 2), ['Base and headboard', NAVY], '#dcd6cb', BLUSH),
  sized('ottoman-bed-double', 'Ottoman bed, double', '4ft6 135 cm storage lifts up gas lift upholstered fabric buttoned headboard bedroom', ottoman(1.35, 1.9), ['Cloth', '#8b7f86'], '#e3ddd3', '#6d5a66'),
  sized('ottoman-bed-king', 'Ottoman bed, king size', '5ft 150 cm storage lifts up gas lift upholstered fabric velvet buttoned headboard bedroom', ottoman(1.5, 2), ['Cloth', TEAL], '#e3ddd3', MUSTARD),
  bed('bunk-bed', 'Bunk bed', 'bunks two singles 3ft children kids ladder twin wooden bedroom hostel', [2, 1, 1.65], { solid: true, tints: [{ name: 'Wood', tone: PINE }, COVER(TEAL), THROW(MUSTARD)] }, [
    box([0.06, 1.65, 0.06], [-0.97, 0.825, 0.43], 't1', { r: 0.008, ...four(1.94, -0.9) }),
    box([1.9, 0.14, 0.028], [0, 0.32, 0.43], 't1', { r: 0.004, again: [{ n: 2, by: [0, 0, -0.9] }, { n: 2, by: [0, 0.95, 0] }] }),
    box([0.028, 0.1, 0.86], [-0.97, 0.32, -0.02], 't1', { again: [{ n: 2, by: [1.94, 0, 0] }, { n: 2, by: [0, 0.29, 0] }, { n: 2, by: [0, 0.95, 0] }] }),
    box([1.9, 0.08, 0.026], [0, 1.54, -0.47], 't1', { r: 0.004 }),
    box([1.42, 0.08, 0.026], [-0.25, 1.54, 0.43], 't1', { r: 0.004 }),
    box([0.05, 0.3, 0.024], [0.44, 1.46, 0.43], 't1'),
    box([0.034, 1.6, 0.056], [0.49, 0.8, 0.472], 't1', { r: 0.004, ...row(2, 0.4) }),
    box([1.9, 0.02, 0.86], [0, 0.32, -0.02], 't1', row(2, 0, 0.95)),
    box([0.37, 0.03, 0.036], [0.69, 0.24, 0.478], 't1', row(5, 0, 0.26)),
    ...lift(along(made(0.75, 1.82, 0.49, { deep: 0.16, flat: true })), 0, 0, -0.02),
    ...lift(along(made(0.75, 1.82, 1.44, { deep: 0.16, flat: true })), 0, 0, -0.02),
  ]),
  bed('cabin-bed', 'Cabin bed', 'mid sleeper high children kids ladder drawers shelves storage under single 3ft bedroom', [2, 1, 1.22], { solid: true, tints: [{ name: 'Frame', tone: WHITE }, COVER(NAVY), THROW(RUST), { name: 'Drawers', tone: SAGE }] }, [
    box([0.03, 1.22, 0.95], [-0.985, 0.61, -0.025], 't1', { r: 0.008, ...row(2, 1.97) }),
    box([1.94, 0.16, 0.026], [0, 0.8, 0.435], 't1', { r: 0.004, ...row(2, 0, 0, -0.92) }),
    box([1.94, 0.07, 0.024], [0, 1.16, -0.485], 't1', { r: 0.004 }),
    box([1.44, 0.07, 0.024], [-0.25, 1.16, 0.435], 't1', { r: 0.004 }),
    box([0.05, 0.36, 0.022], [0.46, 1.02, 0.435], 't1', row(2, -0.72)),
    box([1.94, 0.08, 0.9], [0, 0.781, -0.025], 't1'),
    // drawers and a set of shelves under it, and the ladder in front of what is left
    box([0.6, 0.72, 0.88], [-0.67, 0.37, -0.035], 't1'),
    box([0.58, 0.68, 0.01], [-0.67, 0.37, 0.408], '#66625b'),
    box([0.566, 0.218, 0.02], [-0.67, 0.147, 0.42], 't4', { r: 0.004, ...row(3, 0, 0.226) }),
    bar(0.011, 0.024, [-0.67, 0.147, 0.442], OAK, { top: 0.017, turn: [90, 0, 0], ...row(3, 0, 0.226) }),
    box([0.022, 0.74, 0.6], [0.36, 0.37, 0.11], 't1'),
    box([0.72, 0.02, 0.58], [0, 0.03, 0.11], 't1', row(2, 0, 0.36)),
    box([0.72, 0.7, 0.012], [0, 0.37, -0.18], 't1'),
    ...books(5, [-0.33, 0.04, 0.32], 2),
    ...books(4, [-0.02, 0.4, 0.32], 5, 0.95),
    box([0.034, 1.16, 0.052], [0.5, 0.58, 0.474], 't1', { r: 0.004, ...row(2, 0.4) }),
    box([0.37, 0.03, 0.036], [0.7, 0.22, 0.478], 't1', row(3, 0, 0.23)),
    ...lift(along(made(0.78, 1.88, 0.98, { deep: 0.16, flat: true })), 0, 0, -0.025),
  ]),
  bed('high-sleeper', 'High sleeper with a desk', 'loft bed teenager student child children kids ladder study workstation single 3ft', [2, 1.037, 1.9], { solid: true, tints: [{ name: 'Frame', tone: '#3b3f44' }, COVER(TEAL), THROW(OATMEAL), { name: 'Desk', tone: OAK }] }, lift([
    box([0.056, 1.9, 0.056], [-0.972, 0.95, 0.44], 't1', { r: 0.006, ...four(1.944, -0.94) }),
    box([1.89, 0.13, 0.026], [0, 1.42, 0.44], 't1', { r: 0.004, ...row(2, 0, 0, -0.94) }),
    box([0.026, 0.1, 0.89], [-0.972, 1.42, -0.03], 't1', { again: [{ n: 2, by: [1.944, 0, 0] }, { n: 2, by: [0, 0.42, 0] }] }),
    box([1.89, 0.05, 0.024], [0, 1.68, -0.5], 't1', { r: 0.004, ...row(2, 0, 0.18) }),
    box([1.4, 0.05, 0.024], [-0.245, 1.68, 0.44], 't1', { r: 0.004, ...row(2, 0, 0.18) }),
    box([0.05, 0.42, 0.024], [0.455, 1.67, 0.44], 't1'),
    box([1.89, 0.02, 0.92], [0, 1.42, -0.03], 't1'),
    box([0.034, 1.86, 0.05], [0.5, 0.93, 0.484], 't1', { r: 0.004, ...row(2, 0.4) }),
    box([0.37, 0.03, 0.036], [0.7, 0.26, 0.49], 't1', row(5, 0, 0.27)),
    // the desk, all along the wall under it, with drawers at one end of it and a shelf over it
    box([1.89, 0.028, 0.56], [0, 0.736, -0.215], 't4', { r: 0.004 }),
    box([0.4, 0.71, 0.5], [-0.735, 0.37, -0.23], 't4', { r: 0.004 }),
    box([0.37, 0.205, 0.018], [-0.735, 0.14, 0.028], '#e4e1da', { r: 0.004, ...row(3, 0, 0.215) }),
    box([0.12, 0.012, 0.016], [-0.735, 0.2, 0.041], CHARCOAL, { r: 0.004, ...row(3, 0, 0.215) }),
    box([1.89, 0.024, 0.2], [0, 1.12, -0.395], 't4', { r: 0.004 }),
    ...books(7, [-0.85, 1.132, -0.315], 2),
    ...books(5, [0.36, 1.132, -0.315], 0),
    ...plant([0.05, 1.132, -0.405], 0.7),
    ...lift(along(made(0.82, 1.86, 1.6, { deep: 0.16, flat: true })), 0, 0, -0.03),
  ], 0, 0, 0.01)),
  bed('wall-bed', 'Wall bed, folded up', 'murphy fold away drop pull down hideaway studio flat guest spare double 4ft6 135 cm cabinet', [1.52, 0.45, 2.2], { solid: true, above: [oblong(1.52, 0.45), oblong(1.44, 0.24, 0, -0.02), ...fronted(1.52, 0.45, 2).slice(1)], tints: [{ name: 'Cabinet', tone: WHITE }, { name: 'Handles', tone: BRASS }] }, [
    box([1.52, 0.028, 0.42], [0, 2.186, -0.015], 't1', { r: 0.003 }),
    carcass(1.52, 0.45, 0, 2.172),
    dark(1.48, 0.45, 0.06, 2.15, PALE_GAP),
    ...doors([0, 1.48], 0.45, [0.06, 2.15], 2, 't1', 't2', 1.5, [1, 1, 1], 'pull'),
  ]),
  bed('wall-bed-open', 'Wall bed, folded down', 'murphy fold away drop pull down hideaway studio flat guest spare double 4ft6 135 cm cabinet', [1.52, 2.175, 2.2], { solid: true, tints: [{ name: 'Cabinet', tone: WHITE }, COVER(SAGE), THROW(OATMEAL), { name: 'Inside', tone: OAK }] }, lift([
    box([0.028, 2.2, 0.42], [-0.746, 1.1, -0.85], 't1', { r: 0.003, ...row(2, 1.492) }),
    box([1.464, 0.028, 0.42], [0, 2.186, -0.85], 't1', { r: 0.003 }),
    box([1.464, 2.16, 0.016], [0, 1.09, -1.05], 't4'),
    box([1.464, 0.022, 0.24], [0, 1.52, -0.925], 't4', { r: 0.003 }),
    ...books(6, [-0.66, 1.531, -0.82], 1),
    ...books(4, [0.26, 1.531, -0.82], 4),
    vase([0, 1.531, -0.92], TEAL),
    // the front of it, which the mattress is on now, and the leg that it is let down on
    box([1.44, 0.05, 1.93], [0, 0.31, 0.15], 't1', { r: 0.006 }),
    box([0.05, 0.284, 0.03], [-0.6, 0.142, 0.97], CHARCOAL, { r: 0.006, ...row(2, 1.2) }),
    box([1.25, 0.03, 0.03], [0, 0.03, 0.97], CHARCOAL, { r: 0.006 }),
    ...lift(made(1.35, 1.9, 0.52, { deep: 0.18 }), 0, 0, -0.02),
    // a lamp to read by at each side
    box([0.05, 0.05, 0.03], [-0.52, 1.2, -1.03], BRASS, { r: 0.006, ...row(2, 1.04) }),
    lathe([[0.02, 0], [0.045, 0.09]], BRASS, { at: [-0.52, 1.19, -0.99], turn: [140, 0, 0], ...row(2, 1.04) }),
  ], 0, 0, -0.028)),
  bed('day-bed', 'Day bed', 'guest trundle sofa single 3ft spare room pull out drawer', [2.04, 0.969, 0.922], { solid: true, tints: [{ name: 'Frame', tone: WHITE }, COVER('#c8cfd0'), { name: 'Cushions', tone: NAVY }, { name: 'Handles', tone: OAK }] }, lift([
    box([0.05, 0.9, 0.05], [-0.995, 0.45, 0.45], 't1', { r: 0.008, ...four(1.99, -0.915) }),
    box([0.066, 0.02, 0.066], [-0.987, 0.91, 0.446], 't1', { r: 0.008, ...four(1.974, -0.903) }),
    box([1.94, 0.055, 0.04], [0, 0.835, -0.465], 't1', { r: 0.008 }),
    box([0.638, 0.44, 0.022], [-0.6425, 0.59, -0.465], 't1', { r: 0.008, ...row(3, 0.6425) }),
    box([0.04, 0.055, 0.87], [-0.995, 0.835, -0.0075], 't1', { r: 0.008, ...row(2, 1.99) }),
    box([0.022, 0.44, 0.43], [-0.995, 0.59, -0.2245], 't1', { r: 0.008, ...four(1.99, 0.434) }),
    box([1.94, 0.1, 0.03], [0, 0.33, 0.45], 't1', { r: 0.005 }),
    box([1.94, 0.02, 0.9], [0, 0.31, -0.01], 't1'),
    box([1.9, 0.19, 0.89], [0, 0.42, -0.012], SHEET, { r: 0.04 }),
    box([1.92, 0.15, 0.905], [0, 0.455, -0.009], 't2', { r: 0.05 }),
    // the one that is drawn out from under it
    box([1.92, 0.215, 0.84], [0, 0.1325, 0.02], 't1', { r: 0.005 }),
    box([1.9, 0.03, 0.8], [0, 0.253, 0.02], '#5b5852'),
    box([0.04, 0.03, 0.7], [-0.8, 0.015, 0.02], CHARCOAL, row(2, 1.6)),
    bar(0.013, 0.024, [-0.5, 0.15, 0.452], 't4', { top: 0.02, turn: [90, 0, 0], ...row(2, 1) }),
    box([0.58, 0.44, 0.14], [-0.61, 0.703, -0.335], 't3', { r: 0.045, turn: [-15, 0, 0], ...row(3, 0.61) }),
    box([0.13, 0.32, 0.46], [-0.875, 0.66, 0.02], LINEN, { r: 0.045, turn: [0, 0, 16] }),
    box([0.13, 0.32, 0.46], [0.875, 0.66, 0.02], LINEN, { r: 0.045, turn: [0, 0, -16] }),
  ], 0, 0, 0.006)),
  bed('four-poster', 'Four-poster bed', '5ft 150 cm king size canopy curtains drapes posts wooden bedroom hotel', [1.66, 2.152, 2.16], { solid: true, above: POSTER, tints: [{ name: 'Wood', tone: '#5a3b28' }, COVER('#dcd6cb'), THROW('#7a3b3b'), { name: 'Curtains', tone: LINEN }] }, [
    lathe([[0.034, 0], [0.034, 0.5], [0.022, 0.56], [0.036, 0.72], [0.022, 0.9], [0.018, 1.95], [0.03, 1.98], [0.03, 2.13], [0, 2.16]], 't1', { at: [-0.79, 0, 1.04], ...four(1.58, -2.08) }),
    box([1.66, 0.07, 0.06], [0, 2.085, 1.04], 't1', { r: 0.012, ...row(2, 0, 0, -2.08) }),
    box([0.06, 0.07, 2.02], [-0.8, 2.085, 0], 't1', { r: 0.012, ...row(2, 1.6) }),
    box([1.54, 0.012, 2.02], [0, 2.07, 0], 't4'),
    box([1.54, 0.16, 0.012], [0, 1.985, 1.03], 't4', row(2, 0, 0, -2.06)),
    box([0.012, 0.16, 2.016], [-0.79, 1.985, 0], 't4', row(2, 1.58)),
    // its curtains, each in two folds, drawn back to a post and tied there
    ...[1, -1].flatMap((k) => [cut(DRAPE, 0.05, [-0.79, 0, 0], 't4', { turn: k > 0 ? SIDEWAYS : [0, 90, 0], ...row(2, 1.58) }), cut(DRAPE.map(([z, y]): P2 => [mm(-1 + (z + 1) * 0.55), y]), 0.074, [-0.79, 0, 0], 't4', { turn: k > 0 ? SIDEWAYS : [0, 90, 0], ...row(2, 1.58) })]),
    box([0.08, 0.05, 0.13], [-0.79, 0.985, 0.955], 't3', { r: 0.012, ...four(1.58, -1.91) }),
    box([1.52, 0.62, 0.035], [0, 0.72, -1.03], 't1', { r: 0.006 }),
    box([1.24, 0.42, 0.05], [0, 0.8, -1.025], 't1', { r: 0.016 }),
    cut([[-0.76, 0], [0.76, 0], [0.72, 0.05], [0.4, 0.075], [0.2, 0.13], [0, 0.15], [-0.2, 0.13], [-0.4, 0.075], [-0.72, 0.05]], 0.035, [0, 1.028, -1.03], 't1'),
    box([0.034, 0.2, 2.032], [-0.79, 0.33, 0], 't1', { r: 0.006, ...row(2, 1.58) }),
    box([1.52, 0.2, 0.034], [0, 0.33, 1.04], 't1', { r: 0.006 }),
    ...made(1.5, 2, 0.6),
  ]),
  bed('sleigh-bed', 'Sleigh bed', '4ft6 135 cm double curved scroll wooden french bedroom', [1.47, 2.279, 1.1], { solid: true, tints: [{ name: 'Wood', tone: '#7a4f33' }, COVER('#dfe3e2'), THROW('#7d8f86')] }, [
    cut([[-0.03, 0.12], [0.025, 0.12], [0.03, 0.5], [0.012, 0.76], [-0.03, 0.93], [-0.08, 1.03], [-0.13, 1.066], [-0.15, 1.02], [-0.115, 0.98], [-0.075, 0.88], [-0.045, 0.74], [-0.03, 0.5]], 1.45, [0, 0, -0.96], 't1', { turn: SIDEWAYS }),
    bar(0.04, 1.47, [0, 1.06, -1.1], 't1', { turn: [0, 0, 90] }),
    cut([[0.03, 0.12], [-0.025, 0.12], [-0.03, 0.42], [-0.012, 0.55], [0.03, 0.64], [0.08, 0.7], [0.12, 0.72], [0.14, 0.675], [0.11, 0.645], [0.075, 0.6], [0.045, 0.52], [0.03, 0.42]], 1.45, [0, 0, 0.985], 't1', { turn: SIDEWAYS }),
    bar(0.036, 1.47, [0, 0.715, 1.103], 't1', { turn: [0, 0, 90] }),
    box([0.04, 0.24, 1.94], [-0.705, 0.3, 0.01], 't1', { r: 0.008, ...row(2, 1.41) }),
    box([1.3, 0.3, 0.02], [0, 0.72, -0.94], 't1', { r: 0.008 }),
    box([0.1, 0.14, 0.12], [-0.68, 0.07, -0.95], 't1', { r: 0.02, ...four(1.36, 1.93) }),
    ...lift(made(1.35, 1.9, 0.56, { off: 0.03 }), 0, 0, 0.01),
  ]),
  bed('metal-bed', 'Metal bed, double', '4ft6 135 cm iron frame wrought victorian brass knobs rails bedroom', [1.452, 2.012, 1.174], { solid: true, tints: [{ name: 'Frame', tone: '#2f3134' }, COVER('#cfd6d6'), THROW(BLUSH), { name: 'Knobs', tone: BRASS }] }, [
    tube(0.017, 1.12, [-0.7, 0, -0.98], 't1', row(2, 1.4)),
    tube(0.017, 0.78, [-0.7, 0, 0.98], 't1', row(2, 1.4)),
    lathe([[0.014, 0], [0.026, 0.02], [0.02, 0.045], [0, 0.056]], 't4', { at: [-0.7, 1.118, -0.98], ...row(2, 1.4) }),
    lathe([[0.014, 0], [0.026, 0.02], [0.02, 0.045], [0, 0.056]], 't4', { at: [-0.7, 0.778, 0.98], ...row(2, 1.4) }),
    tube(0.011, 1.4, [-0.7, 1.0, -0.98], 't1', { turn: [0, 0, -90], ...row(2, 0, -0.42) }),
    tube(0.011, 1.4, [-0.7, 0.68, 0.98], 't1', { turn: [0, 0, -90], ...row(2, 0, -0.32) }),
    tube(0.009, 0.42, [-0.56, 0.58, -0.98], 't1', row(9, 0.14)),
    tube(0.009, 0.32, [-0.56, 0.36, 0.98], 't1', row(9, 0.14)),
    lathe([[0.01, 0], [0.018, 0.018], [0.01, 0.036]], 't4', { at: [-0.28, 0.98, -0.98], ...row(3, 0.28) }),
    box([0.03, 0.05, 1.93], [-0.69, 0.32, 0], 't1', { r: 0.004, ...row(2, 1.38) }),
    box([1.38, 0.03, 1.9], [0, 0.315, 0], '#54575b'),
    ...made(1.35, 1.88, 0.55),
  ]),
  bed('toddler-bed', 'Toddler bed', 'childs child children kids first small low nursery junior 140 x 70 guard rails safety', [1.445, 0.769, 0.62], { solid: true, tints: [{ name: 'Wood', tone: WHITE }, COVER('#8fb0a8'), THROW(MUSTARD)] }, [
    cut(childs(0.34, 0.62), 0.024, [-0.7, 0, 0], 't1', { turn: SIDEWAYS }),
    cut(childs(0.34, 0.44), 0.024, [0.7, 0, 0], 't1', { turn: SIDEWAYS }),
    box([0.045, 0.53, 0.045], [-0.7, 0.265, 0.362], 't1', { r: 0.01, ...row(2, 0, 0, -0.724) }),
    box([0.045, 0.36, 0.045], [0.7, 0.18, 0.362], 't1', { r: 0.01, ...row(2, 0, 0, -0.724) }),
    box([1.36, 0.12, 0.022], [0, 0.2, 0.362], 't1', { r: 0.005, ...row(2, 0, 0, -0.724) }),
    // a rail along each side at the head of it, so that nobody falls out
    box([0.66, 0.045, 0.026], [-0.35, 0.455, 0.362], 't1', { r: 0.01, ...row(2, 0, 0, -0.724) }),
    bar(0.011, 0.2, [-0.56, 0.35, 0.362], 't1', { again: [{ n: 4, by: [0.17, 0, 0] }, { n: 2, by: [0, 0, -0.724] }] }),
    box([1.38, 0.02, 0.7], [0, 0.2, 0], 't1'),
    box([1.37, 0.12, 0.69], [0, 0.265, 0], SHEET, { r: 0.03 }),
    box([0.88, 0.125, 0.7], [0.235, 0.279, 0], 't2', { r: 0.04 }),
    box([0.16, 0.05, 0.7], [-0.2, 0.333, 0], SHEET, { r: 0.022 }),
    box([0.26, 0.131, 0.704], [0.44, 0.281, 0], 't3', { r: 0.04 }),
    box([0.3, 0.09, 0.44], [-0.5, 0.352, 0], SHEET, { r: 0.035, turn: [0, 0, -10] }),
  ]),
  bed('cot', 'Cot', 'baby nursery infant bed cotbed bars sleeping 120 x 60', [1.24, 0.682, 0.94], { solid: true, tints: [{ name: 'Wood', tone: WHITE }, { name: 'Blanket', tone: '#9fb3b0' }] }, [
    cut([[-0.32, 0.06], [0.32, 0.06], [0.32, 0.8], [0.2, 0.86], [0.08, 0.885], [-0.08, 0.885], [-0.2, 0.86], [-0.32, 0.8]], 0.028, [-0.606, 0.055, 0], 't1', { turn: SIDEWAYS, ...row(2, 1.212) }),
    box([0.05, 0.88, 0.05], [-0.595, 0.475, 0.315], 't1', { r: 0.01, ...four(1.19, -0.63) }),
    box([1.16, 0.05, 0.034], [0, 0.875, 0.315], 't1', { r: 0.012, again: [{ n: 2, by: [0, 0, -0.63] }, { n: 2, by: [0, -0.63, 0] }] }),
    tube(0.011, 0.6, [-0.504, 0.26, 0.315], 't1', { again: [{ n: 10, by: [0.112, 0, 0] }, { n: 2, by: [0, 0, -0.63] }] }),
    box([1.16, 0.03, 0.6], [0, 0.275, 0], 't1'),
    box([1.15, 0.11, 0.59], [0, 0.345, 0], SHEET, { r: 0.025 }),
    box([0.62, 0.09, 0.6], [0.24, 0.372, 0], 't2', { r: 0.03 }),
    box([0.14, 0.1, 0.602], [-0.12, 0.37, 0], SHEET, { r: 0.03 }),
    bar(0.026, 0.03, [-0.595, 0.026, 0.315], CHARCOAL, { turn: [0, 0, 90], ...four(1.19, -0.63) }),
  ]),
  bed('crib', 'Crib, rocking', 'baby nursery newborn cradle swinging bedside infant wooden', [0.94, 0.52, 0.84], { tints: [{ name: 'Wood', tone: PINE }, { name: 'Blanket', tone: '#d9c9a8' }] }, [
    // it hangs between two ends that rock
    cut([[-0.26, 0.05], [-0.2, 0.02], [-0.1, 0.004], [0, 0], [0.1, 0.004], [0.2, 0.02], [0.26, 0.05], [0.25, 0.085], [0.17, 0.062], [0.045, 0.05], [0.04, 0.7], [-0.04, 0.7], [-0.045, 0.05], [-0.17, 0.062], [-0.25, 0.085]], 0.03, [-0.447, 0, 0], 't1', { turn: SIDEWAYS, ...row(2, 0.894) }),
    box([0.88, 0.05, 0.025], [0, 0.11, 0], 't1', { r: 0.006 }),
    cut([[-0.219, 0.3], [0.219, 0.3], [0.247, 0.66], [0.214, 0.74], [0.118, 0.8], [0, 0.82], [-0.118, 0.8], [-0.214, 0.74], [-0.247, 0.66]], 0.024, [-0.416, 0.02, 0], 't1', { turn: SIDEWAYS, ...row(2, 0.832) }),
    ...[1, -1].map((side) => lathe([[0.024, 0], [0.021, 0.006], [0, 0.008]], BRASS, { at: [side * 0.462, 0.66, 0], turn: [0, 0, side * -90] })),
    box([0.814, 0.036, 0.028], [0, 0.69, 0.225], 't1', { r: 0.01, ...row(2, 0, 0, -0.45) }),
    box([0.814, 0.036, 0.028], [0, 0.345, 0.203], 't1', { r: 0.008, ...row(2, 0, 0, -0.406) }),
    tube(0.009, 0.334, [-0.36, 0.35, 0.214], 't1', { again: [{ n: 9, by: [0.09, 0, 0] }, { n: 2, by: [0, 0, -0.428] }] }),
    box([0.814, 0.02, 0.39], [0, 0.335, 0], 't1'),
    box([0.806, 0.07, 0.385], [0, 0.375, 0], SHEET, { r: 0.022 }),
    box([0.5, 0.075, 0.395], [0.15, 0.395, 0], 't2', { r: 0.028 }),
  ]),
  bed('moses-basket', 'Moses basket on a stand', 'baby nursery newborn infant wicker carry cot sleeping', [0.774, 0.45, 0.744], { above: BASKET, tints: [{ name: 'Basket', tone: '#c2a376' }, { name: 'Stand', tone: PINE }, { name: 'Lining', tone: LINEN }, { name: 'Blanket', tone: '#b9c8c4' }] }, [
    ...staves(10, [0.35, 0.17], 0.489, 0.15, 0.024, 12, 't1'),
    ...staves(10, [0.372, 0.192], 0.599, 0.085, 0.03, 8, 't3'),
    cut(oval(10, 0.33, 0.15), 0.06, [0, 0.521, 0], 't3', { turn: [90, 0, 0] }),
    cut([[-0.03, -0.144], [0.1, -0.138], [0.263, -0.085], [0.325, 0], [0.263, 0.085], [0.1, 0.138], [-0.03, 0.144]], 0.04, [0, 0.552, 0], 't4', { turn: [90, 0, 0] }),
    box([0.075, 0.018, 0.27], [-0.005, 0.576, 0], 't3', { r: 0.008 }),
    ...[1, -1].map((side) => cut([[-0.09, 0], [-0.06, 0.085], [-0.02, 0.1], [0.02, 0.1], [0.06, 0.085], [0.09, 0], [0.074, 0], [0.044, 0.078], [-0.044, 0.078], [-0.074, 0]], 0.016, [0, 0.644, side * 0.2], 't1', { turn: [side * 10, 0, 0] })),
    // it rests on a rail to each side, at the top of legs that cross
    box([0.03, 0.58, 0.02], [-0.27, 0.246, 0], 't2', { r: 0.004, turn: [33, 0, 0], ...row(2, 0.54) }),
    box([0.03, 0.58, 0.02], [-0.238, 0.246, 0], 't2', { r: 0.004, turn: [-33, 0, 0], ...row(2, 0.476) }),
    bar(0.011, 0.57, [0, 0.019, 0.148], 't2', { turn: [0, 0, 90], again: [{ n: 2, by: [0, 0, -0.296] }, { n: 2, by: [0, 0.463, 0] }] }),
  ]),
  table('bedside-table', 'Bedside table, two drawers', 'bedside cabinet unit nightstand night stand locker lamp bedroom', [0.46, 0.4, 0.54], { top: true, above: fronted(0.46, 0.4), tints: [{ name: 'Wood', tone: OAK }, { name: 'Drawers', tone: '#c59b69' }, { name: 'Handles', tone: '#3a3530' }] }, [
    box([0.46, 0.022, 0.4], [0, 0.529, 0], 't1', { r: 0.006 }),
    carcass(0.44, 0.4, 0.09, 0.52),
    dark(0.41, 0.4, 0.105, 0.508),
    ...drawers([0, 0.41], 0.4, [0.105, 0.508], [1, 1], 't2', 't3'),
    box([0.04, 0.1, 0.04], [-0.195, 0.05, 0.13], 't1', { r: 0.004, ...four(0.39, -0.29) }),
  ]),
  table('bedside-table-shelf', 'Bedside table, drawer and shelf', 'bedside cabinet unit nightstand night stand lamp books painted bedroom', [0.42, 0.36, 0.58], { top: true, above: fronted(0.42, 0.36), tints: [{ name: 'Paint', tone: WHITE }, { name: 'Top', tone: OAK }] }, [
    box([0.42, 0.022, 0.36], [0, 0.569, 0], 't2', { r: 0.006 }),
    box([0.035, 0.56, 0.035], [-0.182, 0.28, 0.12], 't1', { r: 0.003, ...four(0.364, -0.28) }),
    carcass(0.38, 0.36, 0.4, 0.56),
    dark(0.324, 0.36, 0.41, 0.55, PALE_GAP),
    ...drawers([0, 0.324], 0.36, [0.41, 0.55], [1], 't1', 't2'),
    box([0.35, 0.018, 0.29], [0, 0.16, -0.02], 't1', { r: 0.003 }),
    ...[NAVY, OATMEAL, RUST].map((tone, i) => box([0.2 - i * 0.02, 0.032, 0.15], [-0.03 + i * 0.012, 0.185 + i * 0.033, -0.01], tone, { turn: [0, 6 - i * 9, 0] })),
  ]),
  chest('chest-3', 'Chest of three drawers', '3 drawer dresser clothes storage bedroom wooden low', [0.8, 0.42, 0.78], { top: true, above: fronted(0.8, 0.42), tints: [{ name: 'Wood', tone: OAK }, { name: 'Drawers', tone: '#c59b69' }, { name: 'Handles', tone: '#3a3530' }] }, [
    box([0.8, 0.024, 0.42], [0, 0.768, 0], 't1', { r: 0.006 }),
    carcass(0.78, 0.42, 0.1, 0.758),
    dark(0.74, 0.42, 0.118, 0.745),
    ...drawers([0, 0.74], 0.42, [0.118, 0.745], [1, 1, 1], 't2', 't3'),
    box([0.05, 0.11, 0.05], [-0.355, 0.055, 0.145], 't1', { r: 0.004, ...four(0.71, -0.31) }),
  ]),
  chest('chest-5', 'Chest of five drawers', '5 drawer two over three dresser clothes storage bedroom painted tallboy', [0.8, 0.42, 1.1], { top: true, above: fronted(0.8, 0.42, 2), tints: [{ name: 'Paint', tone: WHITE }, { name: 'Top', tone: OAK }, { name: 'Handles', tone: OAK }] }, [
    box([0.8, 0.026, 0.42], [0, 1.087, 0], 't2', { r: 0.006 }),
    carcass(0.78, 0.42, 0.06, 1.076),
    box([0.76, 0.07, 0.36], [0, 0.035, -0.016], 't1', { r: 0.004 }),
    dark(0.74, 0.42, 0.075, 1.062, PALE_GAP),
    ...drawers([0, 0.74], 0.42, [0.075, 1.062], [1, 1, 1, 2], 't1', 't3'),
  ]),
  chest('chest-6', 'Chest of six drawers, wide', '6 drawer dresser clothes storage bedroom sideboard low mid century retro', [1.3, 0.44, 0.78], { top: true, above: fronted(1.3, 0.44, 2), tints: [{ name: 'Wood', tone: WALNUT }, { name: 'Drawers', tone: '#7f5a40' }, { name: 'Handles', tone: BRASS }] }, [
    box([1.3, 0.58, 0.406], [0, 0.49, -0.017], 't1', { r: 0.006 }),
    dark(1.256, 0.44, 0.222, 0.76, '#2b1f17'),
    ...drawers([0, 1.256], 0.44, [0.222, 0.76], [2, 2, 2], 't2', 't3', 'pull'),
    leg(0.012, 0.21, [-0.58, 0, 0.13], [0, -10], 't1', { top: 0.02, ...row(2, 0, 0, -0.29) }),
    leg(0.012, 0.21, [0.58, 0, 0.13], [0, 10], 't1', { top: 0.02, ...row(2, 0, 0, -0.29) }),
  ]),
  wardrobe('wardrobe-1', 'Wardrobe, one door', '1 door single narrow clothes hanging closet cupboard bedroom spare room', [0.56, 0.56, 1.9], { solid: true, above: hinged(0.56, 0.56, 1), tints: [{ name: 'Wood', tone: OAK }, { name: 'Door', tone: '#c59b69' }, { name: 'Handle', tone: '#3a3530' }] }, [
    box([0.56, 0.03, 0.55], [0, 1.885, -0.005], 't1', { r: 0.008 }),
    carcass(0.54, 0.56, 0.05, 1.875),
    box([0.51, 0.06, 0.48], [0, 0.03, -0.02], 't1'),
    dark(0.5, 0.56, 0.3, 1.855),
    dark(0.5, 0.56, 0.07, 0.29),
    ...doors([0, 0.5], 0.56, [0.3, 1.855], 1, 't2', 't3', 1.05, [2, 1]),
    ...drawers([0, 0.5], 0.56, [0.07, 0.29], [1], 't2', 't3'),
  ]),
  wardrobe('wardrobe-2', 'Wardrobe, two doors', '2 door double clothes hanging closet cupboard painted bedroom', [1.0, 0.58, 2.0], { solid: true, above: hinged(1, 0.58, 2), tints: [{ name: 'Paint', tone: WHITE }, { name: 'Top', tone: OAK }, { name: 'Handles', tone: '#3a3530' }] }, [
    box([1.0, 0.04, 0.57], [0, 1.98, -0.005], 't2', { r: 0.01 }),
    carcass(0.97, 0.58, 0.07, 1.965),
    box([0.94, 0.08, 0.5], [0, 0.04, -0.02], 't2'),
    dark(0.93, 0.58, 0.088, 1.945, PALE_GAP),
    ...doors([0, 0.93], 0.58, [0.088, 1.945], 2, 't1', 't3', 1.02, [3, 2], 'pull'),
  ]),
  wardrobe('wardrobe-3', 'Wardrobe, three doors with a mirror', '3 door triple clothes hanging closet cupboard drawers large bedroom', [1.44, 0.6, 2.05], { solid: true, above: hinged(1.44, 0.6, 3), tints: [{ name: 'Paint', tone: '#5f7079' }, { name: 'Handles', tone: BRASS }] }, [
    box([1.44, 0.05, 0.59], [0, 2.025, -0.005], 't1', { r: 0.016 }),
    carcass(1.4, 0.6, 0.06, 2.01),
    box([1.41, 0.08, 0.555], [0, 0.04, -0.018], 't1', { r: 0.008 }),
    dark(1.364, 0.6, 0.095, 1.985, '#2b3236'),
    ...drawers([0, 1.364], 0.6, [0.095, 0.375], [3], 't1', 't2'),
    ...doors([-0.4547, 0.4547], 0.6, [0.385, 1.985], 1, 't1', 't2', 1.05, [2, 1]).slice(0, 3),
    ...doors([0.4547, 0.4547], 0.6, [0.385, 1.985], 1, 't1', 't2', 1.05, [2, 1]),
    ...doors([0, 0.4547], 0.6, [0.385, 1.985], 1, 't1', 't2', 1.05, []),
    box([0.36, 1.46, 0.012], [0, 1.185, 0.282], MIRROR, { r: 0.005 }),
    knob(0.6, [-0.26, 1.05], 't2'),
  ]),
  ...(
    [
      ['wardrobe-sliding', 'Wardrobe, sliding doors', 1.8, 2],
      ['wardrobe-sliding-wide', 'Wardrobe, sliding doors, wide', 2.7, 3],
    ] as const
  ).map(([id, name, w, n]) =>
    // each other door runs behind the ones beside it, and is a mirror
    wardrobe(id, name, 'mirrored fitted clothes hanging closet cupboard modern large bedroom', [w, 0.64, 2.14], { solid: true, above: sliding(w, 0.64, n), tints: [{ name: 'Frame', tone: OAK }, { name: 'Doors', tone: '#e4e1da' }] }, [
      box([w, 0.044, 0.64], [0, 2.118, 0], 't1', { r: 0.004 }),
      box([0.03, 2.1, 0.64], [-w / 2 + 0.015, 1.05, 0], 't1', { r: 0.004, ...row(2, w - 0.03) }),
      box([w - 0.06, 0.06, 0.62], [0, 0.03, 0], 't1'),
      box([w - 0.06, 2.04, 0.02], [0, 1.08, -0.31], 't1'),
      box([w - 0.06, 2.04, 0.02], [0, 1.08, 0.22], '#2e2a26'),
      ...Array.from({ length: n }, (_, i): Shape[] => {
        const wide = (w - 0.06) / n
        const [x, z] = [-w / 2 + 0.03 + wide * (i + 0.5), i % 2 ? 0.258 : 0.292]
        return [
          box([wide + 0.02, 2.028, 0.022], [Math.min(w / 2 - 0.041 - wide / 2, Math.max(0.041 + wide / 2 - w / 2, x)), 1.073, z], i % 2 ? CHROME : 't2', { r: 0.004 }),
          i % 2 ? box([wide - 0.03, 1.97, 0.008], [x, 1.076, z + 0.0115], MIRROR) : box([0.03, 1.98, 0.012], [x + (i ? -1 : 1) * (wide / 2 - 0.02), 1.076, z + 0.012], CHROME, { r: 0.004 }),
        ]
      }).flat(),
    ]),
  ),
  wardrobe('wardrobe-fitted', 'Fitted wardrobe, one metre', '2 door built in floor to ceiling clothes hanging closet cupboard alcove bedroom shaker 1 m wide unit', [1.0, 0.6, 2.4], { solid: true, above: hinged(1, 0.6, 2), tints: [{ name: 'Paint', tone: '#8d9a94' }, { name: 'Handles', tone: BRASS }] }, [
    carcass(1.0, 0.6, 0.08, 2.4),
    box([1.0, 0.09, 0.52], [0, 0.045, -0.03], 't1'),
    dark(0.99, 0.6, 0.095, 1.95, '#3c423f'),
    dark(0.99, 0.6, 1.965, 2.385, '#3c423f'),
    ...doors([0, 0.99], 0.6, [0.095, 1.95], 2, 't1', 't2', 1.05, [3, 2]),
    ...doors([0, 0.99], 0.6, [1.965, 2.385], 2, 't1', 't2', 2.03),
  ]),
  wardrobe('wardrobe-open', 'Open wardrobe, for a dressing room', 'walk-in closet clothes hanging rails shelves drawers fitted unit no doors bedroom', [2, 0.52, 2.3], { solid: true, above: OPEN, tints: [{ name: 'Shelves', tone: OAK }, { name: 'Drawers', tone: WHITE }, { name: 'Rails', tone: BRASS }] }, [
    box([0.028, 2.3, 0.5], [-0.986, 1.15, -0.01], 't1', { r: 0.003, ...row(2, 1.972) }),
    box([0.024, 2.2, 0.48], [-0.3, 1.17, -0.007], 't1', row(2, 0.6)),
    box([1.95, 2.26, 0.012], [0, 1.15, -0.25], '#8f6c45'),
    box([1.95, 0.026, 0.48], [0, 0.073, -0.007], 't1', row(2, 0, 1.83)),
    box([1.95, 0.026, 0.492], [0, 2.287, -0.014], 't1'),
    box([1.95, 0.06, 0.02], [0, 0.03, 0.2], 't1'),
    // shirts over skirts on the left, and what is long on the right
    bar(0.013, 0.66, [-0.643, 1.8, 0], 't3', { turn: [0, 0, 90], ...row(2, 1.286) }),
    bar(0.013, 0.66, [-0.643, 0.98, 0], 't3', { turn: [0, 0, 90] }),
    ...([[-0.92, 0.72, '#e9e6df'], [-0.83, 0.74, '#9fb3c4'], [-0.75, 0.7, '#e9e6df'], [-0.66, 0.72, NAVY], [-0.5, 0.74, TEAL], [-0.41, 0.7, OATMEAL]] as const).map(([x, long, tone]) => hanging(1.8, x, long, 0.2, tone)),
    ...([[-0.9, 0.78, CHARCOAL], [-0.81, 0.76, '#6d5a48'], [-0.72, 0.78, '#4a5a6e'], [-0.45, 0.72, '#7a3b3b']] as const).map(([x, long, tone]) => hanging(0.98, x, long, 0.17, tone, 0.034)),
    ...([[0.4, 1.2, '#5b5550'], [0.5, 1.32, BLUSH], [0.6, 1.16, NAVY], [0.71, 1.38, SAGE], [0.87, 1.1, '#b08a5c']] as const).map(([x, long, tone]) => hanging(1.8, x, long, 0.21, tone, 0.05)),
    // drawers in the middle, and jumpers folded on the shelves over them
    dark(0.572, 0.52, 0.09, 0.86, '#4a3a2a'),
    ...drawers([0, 0.572], 0.52, [0.09, 0.86], [1, 1, 1, 1], 't2', 't3', 'pull'),
    box([0.576, 0.024, 0.48], [0, 0.874, -0.007], 't1', row(3, 0, 0.342)),
    ...([[-0.14, 0.886, SAGE, 3], [0.14, 0.886, OATMEAL, 2], [-0.14, 1.228, RUST, 3], [0.14, 1.228, NAVY, 2], [0, 1.57, LINEN, 3]] as const).map(([x, y, tone, n]) => box([0.25, 0.055, 0.34], [x, y + 0.028, 0.03], tone, { r: 0.02, ...row(n, 0, 0.053) })),
    ...tub([0.4, 0.26, 0.36], [-0.62, 1.916, 0.2], '#b9a88c', row(2, 1.24)),
    box([0.36, 0.15, 0.3], [-0.02, 1.991, 0.02], '#6d5a48', { r: 0.02 }),
    box([0.366, 0.03, 0.306], [-0.02, 2.056, 0.02], '#54453a', { r: 0.006 }),
  ]),
  wardrobe('clothes-rail', 'Clothes rail', 'open wardrobe hanging garment rack dress shirts hangers bedroom spare room', [1.09, 0.48, 1.62], { above: RAIL, tints: [{ name: 'Frame', tone: '#2f3134' }, { name: 'Shelf', tone: OAK }] }, [
    bar(0.014, 1.58, [-0.53, 0.83, 0], 't1', row(2, 1.06)),
    bar(0.014, 1.088, [0, 1.606, 0], 't1', { turn: [0, 0, 90] }),
    box([0.03, 0.024, 0.46], [-0.53, 0.06, 0], 't1', { r: 0.008, ...row(2, 1.06) }),
    bar(0.024, 0.02, [-0.53, 0.024, 0.2], CHARCOAL, { turn: [0, 0, 90], ...four(1.06, -0.4) }),
    box([1.05, 0.02, 0.3], [0, 0.135, 0], 't2', { r: 0.004 }),
    ...tub([0.3, 0.18, 0.26], [-0.3, 0.145, 0.13], OATMEAL),
    // what hangs on it, each from its shoulders
    ...(
      [
        [-0.43, 0.8, 0.21, NAVY],
        [-0.36, 1.02, 0.21, '#d9d4c8'],
        [-0.29, 0.78, 0.2, TEAL],
        [-0.215, 0.8, 0.21, '#c8cdd2'],
        [-0.14, 1.12, 0.2, '#7a3b3b'],
        [-0.06, 0.82, 0.21, '#e9e6df'],
        [0.02, 0.76, 0.2, MUSTARD],
        [0.17, 0.98, 0.22, '#5b5550'],
        [0.25, 0.84, 0.21, SAGE],
      ] as const
    ).map(([x, long, half, tone]) => hanging(1.614, x, long, half, tone)),
  ]),
  table('dressing-table', 'Dressing table with a mirror and stool', 'vanity make up makeup desk drawers bedroom', [1.1, 0.676, 1.394], { tints: [{ name: 'Wood', tone: WALNUT }, { name: 'Drawers', tone: '#e4dfd4' }, { name: 'Stool', tone: BLUSH }, { name: 'Handles', tone: BRASS }] }, [
    ...lift(
      [
        box([1.1, 0.15, 0.386], [0, 0.685, -0.017], 't1', { r: 0.006 }),
        dark(1.05, 0.42, 0.622, 0.748, '#2b1f17'),
        ...drawers([0, 1.05], 0.42, [0.622, 0.748], [3], 't2', 't4'),
        leg(0.013, 0.625, [-0.51, 0, 0.13], [0, -6], 't1', { top: 0.022, ...row(2, 0, 0, -0.28) }),
        leg(0.013, 0.625, [0.51, 0, 0.13], [0, 6], 't1', { top: 0.022, ...row(2, 0, 0, -0.28) }),
        cut(arch(0.29, 0.62), 0.026, [0, 0.775, -0.17], 't1', { turn: [-4, 0, 0] }),
        cut(arch(0.268, 0.598), 0.012, [0, 0.784, -0.157], MIRROR, { turn: [-4, 0, 0] }),
        box([0.4, 0.026, 0.11], [0, 0.772, -0.15], 't1', { r: 0.006 }),
        lathe([[0, 0], [0.026, 0], [0.028, 0.05], [0.009, 0.062], [0.012, 0.09], [0, 0.092]], 't3', { at: [0.4, 0.76, -0.08] }),
        lathe([[0, 0], [0.034, 0], [0.036, 0.04], [0, 0.046]], 't4', { at: [0.32, 0.76, -0.03] }),
      ],
      0,
      0,
      -0.112,
    ),
    box([0.42, 0.1, 0.32], [0, 0.42, 0.178], 't3', { r: 0.034 }),
    box([0.38, 0.03, 0.28], [0, 0.365, 0.178], 't1'),
    bar(0.011, 0.36, [-0.165, 0.18, 0.293], 't1', { top: 0.017, ...four(0.33, -0.23) }),
  ]),
  chest('blanket-box', 'Blanket box', 'ottoman chest trunk toy bedding storage window seat foot of the bed bedroom', [1, 0.45, 0.491], { top: true, tints: [{ name: 'Paint', tone: '#6f8088' }, { name: 'Seat', tone: LINEN }] }, [
    box([0.96, 0.33, 0.4], [0, 0.225, 0], 't1', { r: 0.004 }),
    box([1.0, 0.07, 0.44], [0, 0.035, 0], 't1', { r: 0.01 }),
    box([0.27, 0.2, 0.03], [-0.305, 0.225, 0.19], 't1', { r: 0.013, ...row(3, 0.305) }),
    box([0.03, 0.2, 0.29], [-0.47, 0.225, 0], 't1', { r: 0.013, ...row(2, 0.94) }),
    box([1.0, 0.03, 0.45], [0, 0.404, 0], 't1', { r: 0.008 }),
    box([0.98, 0.075, 0.43], [0, 0.4525, 0], 't2', { r: 0.03 }),
    box([0.05, 0.012, 0.012], [0, 0.386, 0.216], BRASS),
  ]),
  table('changing-table', 'Changing table', 'baby nursery nappy mat unit shelves newborn infant', [0.9, 0.56, 0.988], { tints: [{ name: 'Wood', tone: WHITE }, { name: 'Mat', tone: '#a9bcb6' }] }, [
    box([0.05, 0.92, 0.05], [-0.425, 0.46, 0.255], 't1', { r: 0.006, ...four(0.85, -0.51) }),
    box([0.84, 0.022, 0.52], [0, 0.2, 0], 't1', { r: 0.004, ...row(3, 0, 0.335) }),
    box([0.82, 0.12, 0.024], [0, 0.9, -0.262], 't1', { r: 0.005 }),
    box([0.82, 0.06, 0.024], [0, 0.86, 0.262], 't1', { r: 0.005 }),
    box([0.024, 0.12, 0.5], [-0.432, 0.9, 0], 't1', { r: 0.005, ...row(2, 0.864) }),
    // the mat, with its sides turned up
    box([0.76, 0.05, 0.42], [0, 0.905, 0], 't2', { r: 0.02 }),
    box([0.76, 0.085, 0.09], [0, 0.945, -0.185], 't2', { r: 0.038, ...row(2, 0, 0, 0.37) }),
    ...tub([0.36, 0.2, 0.42], [-0.2, 0.211, 0.23], OATMEAL, row(2, 0.4)),
    ...tub([0.36, 0.17, 0.42], [-0.2, 0.546, 0.23], '#a9bcb6'),
    box([0.3, 0.05, 0.3], [0.2, 0.572, 0.02], SHEET, { r: 0.02, ...row(3, 0, 0.048) }),
  ]),
  store('folding-screen', 'Folding screen', 'room divider dressing privacy modesty three panels linen changing', [1.291, 0.144, 1.7], { tints: [{ name: 'Frame', tone: OAK }, { name: 'Cloth', tone: LINEN }] }, [
    ...[-0.429, 0, 0.429].flatMap((x, i) => {
      const [round, a] = [i % 2 ? 16 : -16, (16 * Math.PI) / 180]
      const turn: V3 = [0, round, 0]
      const out = (i % 2 ? -1 : 1) * Math.sin(a)
      return [
        box([0.034, 1.7, 0.024], [x - 0.206 * Math.cos(a), 0.85, -0.206 * out], 't1', { r: 0.004, turn, ...row(2, 0.412 * Math.cos(a), 0, 0.412 * out) }),
        box([0.39, 0.04, 0.02], [x, 0.14, 0], 't1', { turn, ...row(4, 0, 0.51) }),
        box([0.385, 1.5, 0.006], [x, 0.905, 0], 't2', { turn }),
      ]
    }),
  ]),
]
