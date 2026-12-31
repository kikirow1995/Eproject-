// Desks, chairs, screens and cabinets for an office.

import type { LibThing } from '../library'
import { mm, type Again, type P2, type Shape, type V3 } from '../look3'
import { arc as swept, holed, oval, square } from './outlines'
import { fronted, shelved } from './storage'
import { BLACK, BLUE, BRASS, CHARCOAL, CHROME, CREAM, DARK_WOOD, DEEP_LEAF, FERN, GLASS, GREY, IRON, LEAF, LIGHT_GREY, NAVY, OAK, RED, SAGE, SOIL, STEEL, TEAL, WHITE, WHITE_GOODS, YELLOW } from './tones'
import { ball, box, cut, family, four, lathe, ring, rod, row } from './write'

const table = family('item', 'Tables and desks', 'TBL')
const desk = family('item', 'Tables and desks', 'DSK')
const office = family('item', 'Seating', 'OCH')
const chair = family('item', 'Seating', 'CHR')
const stool = family('item', 'Seating', 'STL')
const bench = family('item', 'Seating', 'BEN')
const sofa = family('item', 'Seating', 'SOF')
const cabinet = family('item', 'Storage', 'CBD')
const drawers = family('item', 'Storage', 'CHD')
const shelves = family('item', 'Storage', 'SHF')
const store = family('item', 'Storage', 'STG')
const board = family('item', 'Office', 'WHB')
const screen = family('item', 'Office', 'SCN')
const bin = family('item', 'Office', 'BIN')
const safety = family('item', 'Office', 'SAF')
const plant = family('item', 'Plants and trees', 'PLT')
const trolley = family('item', 'Warehouse', 'TRL')

type More = Pick<Shape, 'turn' | 'glow' | 'again'>
/** Cut out of a board that stands from back to front: its outline is [forward, up]. */
export const side = (pts: P2[], thick: number, at: V3, tone: string, more?: More) => cut(pts, thick, at, tone, { turn: [0, -90, 0], ...more })
/** Cut out of a board that lies flat: its outline is [across, forward]. */
export const lying = (pts: P2[], thick: number, y: number, tone: string, more?: More) => cut(pts, thick, [0, y, 0], tone, { turn: [90, 0, 0], ...more })
/** Places along part of a circle, `n` steps from one angle to another: degrees, from the front round to the right. */
export const arc = (r: number, from: number, to: number, n: number, [x, y]: P2 = [0, 0]): P2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180
    return [x + r * Math.sin(a), y + r * Math.cos(a)]
  })
/** The outline of a tube or a strip that is bent along a line, `t` thick: far fewer corners than a rod for each length of it, and no gap at a bend. */
export const bent = (line: P2[], t: number): P2[] => {
  const way = line.slice(1).map(([x, y], i) => {
    const [a, b] = [x - line[i][0], y - line[i][1]]
    const long = Math.hypot(a, b)
    return [-b / long, a / long]
  })
  const edge = (k: number) =>
    line.map(([x, y], i): P2 => {
      const [p, q] = [way[i - 1] ?? way[i], way[i] ?? way[i - 1]]
      const [a, b] = [p[0] + q[0], p[1] + q[1]]
      const far = (t * k) / (a * p[0] + b * p[1])
      return [x + a * far, y + b * far]
    })
  return [...edge(0.5), ...edge(-0.5).reverse()]
}
/** The same thing again in more ways than one: along, say, and then all of those higher up. */
export const times = (...ways: { again?: Again[] }[]): { again?: Again[] } => {
  const again = ways.flatMap((w) => w.again ?? [])
  return again.length ? { again } : {}
}
/** What a thing is drawn with on the plan where it is not what is seen of it from above: outlines, [across, down the page], to the millimetre. */
export const plan = (rings: P2[][]) => rings.map((ring) => ring.map((p) => p.map(mm) as P2))
/** An oblong on the plan: where its middle is, how wide it is and how deep. */
export const oblong = (x: number, y: number, w: number, d: number): P2[] => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]]
/** A chair that is all of one piece, from above. Its back leans out over nothing, so without a line for it nobody could tell on a plan which way it faces. */
export const chairAbove = (w: number, d: number, x = 0, y = 0, way = 1): P2[][] => [oblong(x, y, w, d), oblong(x, y - way * (d / 2 - 0.035), w, 0.07)]

const TOP = { name: 'Top', tone: '#d9cbb0' }
const FRAME = { name: 'Frame', tone: CHARCOAL }
const COVER = { name: 'Cover', tone: '#4d6480' }
const LEATHER = '#33302e'
/** What shows between doors and drawers. */
export const GAP = '#45494d'

// ───────────────────────── Desks and tables ─────────────────────────

const plainDesk = (w: number) =>
  desk(`desk-${w * 1000}`, `Office desk, ${w * 1000} wide`, 'work table computer straight rectangular workstation cantilever', [w, 0.8, 0.735], { top: true, tints: [TOP, FRAME] }, [
    box([w, 0.025, 0.8], [0, 0.7175, 0], 't1', { r: 0.003 }),
    // at each side a foot, an upright and an arm under the top, with a beam from one to the other
    box([0.07, 0.03, 0.7], [0.09 - w / 2, 0.015, 0.02], 't2', { r: 0.008, ...row(2, w - 0.18) }),
    box([0.04, 0.67, 0.1], [0.09 - w / 2, 0.36, -0.15], 't2', { r: 0.006, ...row(2, w - 0.18) }),
    box([0.05, 0.034, 0.68], [0.09 - w / 2, 0.69, 0], 't2', row(2, w - 0.18)),
    box([w - 0.2, 0.05, 0.03], [0, 0.68, -0.178], 't2'),
    box([w - 0.26, 0.34, 0.018], [0, 0.52, -0.2], 't1', { r: 0.003 }),
    // the tray that the leads lie in, and where they come up
    box([w - 0.4, 0.045, 0.1], [0, 0.6825, -0.27], 't2', { r: 0.006 }),
    rod(0.04, 0.008, [0.13 - w / 2, 0.731, -0.32], 't2', row(2, w - 0.26)),
  ])

/** A desk with a deep end to it, on the left or the right of whoever sits at it. */
const cornerDesk = (k: 1 | -1, hand: string) =>
  desk(`desk-corner-${hand}`, `Corner desk, ${hand} hand`, 'office work table computer l shaped radial wave ergonomic workstation', [1.6, 1.2, 0.735], { top: true, tints: [TOP, FRAME] }, [
    lying([[-0.8, -0.6], [0.8, -0.6], [0.8, 0.2], ...swept(0.35, 0.6, 0.51, 270, 180, 11, 0.4), [-0.8, 0.6]].map(([x, z]) => [x * k, z]), 0.025, 0.7175, 't1'),
    box([0.07, 0.03, 0.7], [0.71 * k, 0.015, -0.18], 't2', { r: 0.008 }),
    box([0.04, 0.67, 0.1], [0.71 * k, 0.36, -0.35], 't2', { r: 0.006 }),
    box([0.05, 0.034, 0.68], [0.71 * k, 0.69, -0.2], 't2'),
    // the deep end stands on a foot of its own, and on a post in the corner
    box([0.54, 0.03, 0.07], [-0.48 * k, 0.015, 0.5], 't2', { r: 0.008 }),
    box([0.1, 0.67, 0.04], [-0.62 * k, 0.36, 0.5], 't2', { r: 0.006 }),
    box([0.54, 0.034, 0.05], [-0.48 * k, 0.69, 0.5], 't2'),
    box([0.08, 0.705, 0.08], [-0.72 * k, 0.3525, -0.52], 't2', { r: 0.01 }),
    box([1.36, 0.34, 0.018], [-0.01 * k, 0.53, -0.52], 't1', { r: 0.003 }),
    box([0.018, 0.34, 0.94], [-0.72 * k, 0.53, -0.02], 't1', { r: 0.003 }),
    rod(0.04, 0.008, [-0.66 * k, 0.731, -0.46], 't2'),
    rod(0.04, 0.008, [0.6 * k, 0.731, -0.52], 't2'),
  ])

/** Desks that face one another across a screen, `n` places in all, on one frame. */
const benchDesk = (n: 2 | 4 | 6) => {
  const c = n / 2
  const w = mm(c * 1.6 - 0.008)
  const along = c > 1 ? row(c, 1.6) : {}
  return desk(`desk-bench-${n}`, `Bench of desks for ${{ 2: 'two', 4: 'four', 6: 'six' }[n]}`, 'office work computer open plan call centre workstations screens facing', [w, 1.64, 1.15], { top: true, tints: [TOP, FRAME, { name: 'Screens', tone: SAGE }] }, [
    box([1.592, 0.025, 0.8], [0.796 - w / 2, 0.7175, 0.42], 't1', { r: 0.003, ...times(along, row(2, 0, 0, -0.84)) }),
    side(bent([[-0.72, 0], [-0.72, 0.68], [0.72, 0.68], [0.72, 0]], 0.05), 0.05, [0.08 - w / 2, 0, 0], 't2', row(c + 1, (w - 0.16) / c)),
    box([w - 0.16, 0.05, 0.03], [0, 0.675, 0.3], 't2', row(2, 0, 0, -0.6)),
    box([1.56, 0.6, 0.032], [0.796 - w / 2, 0.85, 0], 't3', { r: 0.008, ...along }),
    rod(0.04, 0.008, [0.796 - w / 2, 0.731, 0.12], 't2', times(along, row(2, 0, 0, -0.24))),
  ])
}

const LEGS = { name: 'Legs', tone: CHARCOAL }
/** The lid over the sockets in the middle of a table. */
const hatch = (y: number, x = 0): Shape => box([0.34, 0.01, 0.12], [x, y, 0], STEEL, { r: 0.002, ...(x ? row(2, -2 * x) : {}) })
/** The outline of a table whose long sides swell in the middle by so much. */
const swelled = (w: number, d: number, bow: number): P2[] => {
  const r = (w * w) / 8 / bow + bow / 2
  const to = (Math.asin(w / 2 / r) * 180) / Math.PI
  const half = arc(r, to, -to, 10, [0, d / 2 - r])
  return [...half, ...half.map(([x, y]): P2 => [-x, -y])]
}
/** A table for meetings on two or three feet: `bow` is how far its long sides swell in the middle. */
const meeting = (n: number, name: string, w: number, d: number, bow: number, feet = 2) => {
  const reach = w - (feet > 2 ? 0.9 : w * 0.34)
  const [known, too] = n > 8 ? ['Boardroom', 'meeting'] : ['Meeting', 'boardroom']
  return table(`meeting-table-${n}`, `${known} table for ${name}`, `office ${too} conference`, [w, d, 0.746], { top: true, tints: [TOP, LEGS] }, [
    bow ? lying(swelled(w, d, bow), 0.03, 0.725, 't1') : box([w, 0.03, d], [0, 0.725, 0], 't1', { r: 0.004 }),
    box([0.07, 0.03, d * 0.7], [-reach / 2, 0.015, 0], 't2', { r: 0.01, ...row(feet, reach / (feet - 1)) }),
    box([0.05, 0.7, d * 0.36], [-reach / 2, 0.37, 0], 't2', { r: 0.01, ...row(feet, reach / (feet - 1)) }),
    box([0.06, 0.03, d * 0.7], [-reach / 2, 0.7, 0], 't2', row(feet, reach / (feet - 1))),
    box([reach, 0.06, 0.03], [0, 0.67, 0], 't2'),
    hatch(0.741, feet > 2 ? w / 4 : 0),
  ])
}

// ───────────────────────── Chairs ─────────────────────────

/** What a chair on wheels stands on: five arms with a wheel at the end of each, and a post up to the seat. */
export const star = (r: number, up: number, tone: string): Shape[] => [
  box([0.05, 0.03, r - 0.02], [0, 0.085, (r - 0.02) / 2 + 0.01], tone, { r: 0.012, turn: [6, 0, 0], ...ring(5) }),
  rod(0.03, 0.045, [0, 0.03, r - 0.03], BLACK, { turn: [0, 0, 90], ...ring(5) }),
  rod(0.045, 0.06, [0, 0.105, 0], tone, { top: 0.032 }),
  rod(0.024, up - 0.1, [0, (up + 0.1) / 2, 0], tone),
]
/**
 * The seat and the back of a chair in one piece, bent out of a sheet so wide. `line` is [forward, up]: the front of the seat, where the bend begins, its middle and its end, and
 * the top of the back. The corners in front and at the top are rounded off, `n` places to each of them, and `slot` is how wide a hole there is in the back to carry it by.
 */
export const pressed = ([front, seat, bend, back, top]: P2[], w: number, thick: number, [x, y, z]: V3, tone: string, { r, n = 3, slot, ...more }: More & { r: number; n?: number; slot?: number }): Shape[] => {
  const piece = (from: P2, to: P2, hole?: number) => {
    const [a, b] = [to[0] - from[0], to[1] - from[1]]
    const long = Math.hypot(a, b)
    // it goes a little way into the bend, so that no gap is left there
    const pts: P2[] = [[-w / 2, -thick * 0.4], [w / 2, -thick * 0.4], ...swept(w / 2 - r, long - r, r, 0, 90, n), ...swept(r - w / 2, long - r, r, 90, 180, n)]
    return cut(hole ? holed(pts, square(hole, hole * 0.28, 0, long - hole * 0.65), [0, long]) : pts, thick, [x, y + from[1], z + from[0]], tone, { turn: [mm((Math.atan2(a, b) * 180) / Math.PI), 0, 0], ...more })
  }
  return [piece(seat, front), side(bent([seat, bend, back], thick), w, [x, y, z], tone, more), piece(back, top, slot)]
}
const shell = (z: number, n: number, more?: More) => pressed([[0.222, 0.444], [-0.11, 0.43], [-0.157, 0.446], [-0.178, 0.5], [-0.23, 0.8]], 0.43, 0.012, [0, 0, z], 't1', { r: 0.06, n, ...more })
const tubes = (z: number, more?: More) => side(bent([[0.23, 0.002], [0.19, 0.43], [-0.15, 0.42], [-0.24, 0.002]], 0.02), 0.02, [-0.2, 0, z], 't2', more)

const beam = (n: 3 | 4) => {
  const w = mm(n * 0.56 + 0.04)
  return bench(`beam-seat-${n}`, `Row of ${{ 3: 'three', 4: 'four' }[n]} seats on a beam`, 'waiting room reception airport station surgery chairs metal joined linked', [w, 0.6, 0.802], { tints: [{ name: 'Seats', tone: '#50565c' }, { name: 'Frame', tone: LIGHT_GREY }] }, [
    box([w - 0.04, 0.06, 0.08], [0, 0.356, -0.02], 't2', { r: 0.006 }),
    box([0.06, 0.03, 0.6], [-w / 2 + 0.36, 0.015, 0], 't2', { r: 0.01, ...row(2, w - 0.72) }),
    box([0.05, 0.32, 0.07], [-w / 2 + 0.36, 0.18, -0.02], 't2', { r: 0.006, ...row(2, w - 0.72) }),
    ...pressed([[0.272, 0.428], [-0.12, 0.38], [-0.175, 0.395], [-0.2, 0.45], [-0.29, 0.8]], 0.5, 0.02, [-(n - 1) * 0.28, 0, 0], 't1', { r: 0.05, n: 2, ...row(n, 0.56) }),
    side(bent([[-0.16, 0.36], [-0.14, 0.61], [0.18, 0.61], [0.2, 0.585]], 0.03), 0.04, [-n * 0.28, 0, 0], BLACK, row(n + 1, 0.56)),
  ])
}

// ───────────────────────── Cabinets and boards ─────────────────────────

/** A cabinet with what shows dark between the doors and drawers on its front, which come out 30 mm further than it does. `rim`: how much of it shows round them, at the foot and at the top. */
export const carcass = (w: number, d: number, h: number, foot = 0, [low, high]: P2 = [0.015, 0.015], tone = 't1'): Shape[] => [
  box([w, h - foot, d - 0.03], [0, (h + foot) / 2, -0.015], tone, { r: 0.004 }),
  box([w - 0.024, h - foot - low - high, 0.006], [0, (h + foot + low - high) / 2, d / 2 - 0.029], GAP),
]
const filing = (n: 2 | 3 | 4, name: string) => {
  const h = mm(0.104 + n * 0.304)
  const up = row(n, 0, 0.304)
  return cabinet(`filing-cabinet-${n}`, `Filing cabinet, ${name} drawers`, `office metal steel paper records suspension files ${n}`, [0.47, 0.622, h], { solid: true, top: true, tints: [{ name: 'Body', tone: LIGHT_GREY }] }, [
    ...carcass(0.47, 0.622, h, 0, [0.045, 0.052]),
    box([0.442, 0.292, 0.014], [0, 0.2, 0.289], 't1', { r: 0.004, ...up }),
    box([0.14, 0.022, 0.02], [0, 0.264, 0.301], STEEL, { r: 0.006, ...up }),
    box([0.12, 0.012, 0.005], [0, 0.249, 0.297], GAP, up),
    box([0.08, 0.034, 0.005], [0, 0.302, 0.297], WHITE, up),
    rod(0.009, 0.03, [0.18, h - 0.026, 0.285], CHROME, { turn: [90, 0, 0] }),
  ])
}
/** Lockers, `n` doors to each column of them. */
const lockers = (c: 1 | 3, n: 1 | 2 | 4 | 6) => {
  const [w, each] = [mm(c * 0.305), 1.7 / n]
  const [x, y] = [-(c - 1) * 0.1525, 0.07 + each / 2]
  const all = (k = 1, step = 0) => times(k > 1 ? row(k, 0, step) : {}, c > 1 ? row(c, 0.305) : {}, n > 1 ? row(n, 0, each) : {})
  const doors = { 1: 'one door', 2: 'two doors', 4: 'four doors', 6: 'six doors' }[n]
  const slots = n < 4 ? 3 : 1
  return store(c > 1 ? `lockers-three-${n}` : `locker-${n}`, c > 1 ? `Lockers, three together, ${doors} each` : `Locker, ${doors}`, `changing room gym school staff works warehouse steel cupboard metal clothes ${n}${c > 1 ? ' nest of 3 bank' : ''}`, [w, 0.457, 1.8], { solid: true, above: fronted(w, 0.457, c), tints: [{ name: 'Doors', tone: '#46698c' }, { name: 'Body', tone: LIGHT_GREY }] }, [
    box([w, 1.8, 0.427], [0, 0.9, -0.015], 't2', { r: 0.004 }),
    box([w - 0.024, 1.71, 0.006], [0, 0.92, 0.1995], GAP),
    box([0.283, each - 0.012, 0.014], [x, y, 0.2065], 't1', { r: 0.004, ...all() }),
    box([0.022, 0.055, 0.016], [x + 0.112, y, 0.2205], CHROME, { r: 0.004, ...all() }),
    ...(n < 6 ? [box([0.13, 0.008, 0.004], [x, y + each / 2 - 0.05, 0.2145], GAP, all(slots, -0.022))] : []),
  ])
}
/** A door of the lockers for parcels, from so many steps up and so many steps high, and `n` of them one over the other. */
const parcelDoor = (x: number, from: number, high: number, n = 1): Shape =>
  box([0.438, high * 0.11 - 0.012, 0.014], [x, 0.085 + (from + high / 2) * 0.11, 0.278], 't1', { r: 0.004, ...(n > 1 ? row(n, 0, high * 0.11) : {}) })
const parcels = store('parcel-lockers', 'Parcel lockers', 'post mail room delivery click and collect collection flats lobby steel screen', [1.8, 0.6, 2.06], { solid: true, above: fronted(1.8, 0.6, 4), tints: [{ name: 'Doors', tone: TEAL }, { name: 'Body', tone: LIGHT_GREY }] }, [
  box([1.74, 0.08, 0.5], [0, 0.04, -0.03], IRON),
  box([1.8, 1.98, 0.57], [0, 1.07, -0.015], 't2', { r: 0.006 }),
  box([1.776, 1.764, 0.006], [0, 0.965, 0.271], GAP),
  // big ones at the foot, where nobody has to lift them, and small ones over those
  parcelDoor(-0.675, 0, 4, 2), parcelDoor(-0.675, 8, 2, 4),
  parcelDoor(-0.225, 0, 4), parcelDoor(-0.225, 4, 2, 4), parcelDoor(-0.225, 12, 1, 4),
  parcelDoor(0.225, 0, 4, 2), parcelDoor(0.225, 12, 2, 2),
  parcelDoor(0.675, 0, 4, 3), parcelDoor(0.675, 12, 2, 2),
  // the screen that opens them, with a reader and a ledge under it
  box([0.438, 0.428, 0.014], [0.225, 1.185, 0.278], CHARCOAL, { r: 0.004 }),
  box([0.3, 0.21, 0.006], [0.225, 1.27, 0.286], '#dcebf0', { glow: 0.35 }),
  box([0.22, 0.03, 0.004], [0.225, 1.33, 0.289], TEAL),
  box([0.1, 0.04, 0.004], [0.165, 1.22, 0.289], '#4a8f5a', row(2, 0.12)),
  box([0.3, 0.014, 0.032], [0.225, 1.13, 0.284], STEEL, { r: 0.004 }),
  box([0.12, 0.06, 0.01], [0.225, 1.05, 0.288], BLACK, { r: 0.003 }),
  // over them the sign of a box that is seen from a corner, and what they are
  box([1.776, 0.17, 0.014], [0, 1.955, 0.278], 't1', { r: 0.004 }),
  ...([[[-0.052, 0.035], [0, 0.007], [0.052, 0.035], [0, 0.063]], [[-0.055, 0.028], [-0.055, -0.03], [-0.004, -0.058], [-0.004, 0]], [[0.055, -0.03], [0.055, 0.028], [0.004, 0], [0.004, -0.058]]] as P2[][]).map((face) => cut(face, 0.004, [-0.77, 1.952, 0.286], WHITE)),
  box([0.62, 0.05, 0.004], [-0.33, 1.955, 0.286], WHITE),
])
/** A stiff leaf that stands up to a point: so long, and so wide in the middle of it. */
const sword = (long: number, wide: number): P2[] => [[-wide * 0.3, 0], [wide * 0.3, 0], [wide / 2, long * 0.5], [0, long], [-wide / 2, long * 0.5]]
const PENS: Shape[] = [BLUE, RED, BLACK].map((tone, i) => rod(0.008, 0.13, [-0.2 + i * 0.16, 0.036, 0.04], tone, { turn: [0, 0, 90] }))
/** A whiteboard for a wall: its rim, what is written on, and a ledge for the pens. */
const whiteboard = (w: number, h: number, name: string, id: string) =>
  board(id, name, 'white board school classroom meeting dry wipe magnetic marker pens drywipe', [w, 0.08, mm(h + 0.015)], { stands: 'wall', h: 0.9 }, [
    box([w, h, 0.02], [0, h / 2 + 0.015, -0.03], CHROME, { r: 0.003 }),
    box([w - 0.05, h - 0.05, 0.005], [0, h / 2 + 0.015, -0.0185], '#f7f8f8'),
    side([[-0.022, 0], [0.04, 0.01], [0.04, 0.034], [0.034, 0.034], [0.034, 0.018], [-0.022, 0.028]], w * 0.6, [0, 0, 0], CHROME),
    ...PENS.map((p) => ({ ...p, at: [p.at[0], 0.03, 0.012] as V3 })),
    box([0.12, 0.034, 0.045], [w * 0.22, 0.04, 0.01], CHARCOAL, { r: 0.006 }),
  ])
/** A wheel at each corner that turns whichever way it is pushed. */
export const castors = (x: number, z: number, r = 0.04, tone = BLACK): Shape => rod(r, 0.026, [-x, r, z], tone, { turn: [0, 0, 90], ...four(x * 2, -z * 2) })

export const OFFICE: LibThing[] = [
  ...[1.2, 1.4, 1.6, 1.8].map(plainDesk),
  cornerDesk(1, 'left'),
  cornerDesk(-1, 'right'),
  desk('desk-sit-stand', 'Desk, sit and stand, wound by hand', 'office work table computer height adjustable standing riser crank handle', [1.4, 0.75, 1.1], { top: true, tints: [TOP, FRAME] }, [
    box([1.4, 0.025, 0.75], [0, 1.0875, 0], 't1', { r: 0.003 }),
    box([0.08, 0.03, 0.68], [-0.56, 0.015, 0], 't2', { r: 0.01, ...row(2, 1.12) }),
    box([0.09, 0.62, 0.07], [-0.56, 0.33, 0], 't2', { r: 0.008, ...row(2, 1.12) }),
    box([0.07, 0.46, 0.05], [-0.56, 0.85, 0], CHROME, { r: 0.006, ...row(2, 1.12) }),
    box([0.084, 0.03, 0.6], [-0.56, 1.062, 0], 't2', row(2, 1.12)),
    box([1.1, 0.04, 0.066], [0, 1.055, 0], 't2'),
    rod(0.008, 0.36, [0.38, 1.05, 0.19], 't2', { turn: [90, 0, 0] }),
    box([0.014, 0.1, 0.014], [0.38, 1.006, 0.365], 't2'),
    rod(0.013, 0.07, [0.38, 0.965, 0.34], 't2', { turn: [90, 0, 0] }),
  ]),
  ...([2, 4, 6] as const).map(benchDesk),
  desk('reception-desk', 'Reception desk, straight', 'office foyer hotel front counter welcome low part for a wheelchair', [2.4, 0.892, 1.1], { top: true, solid: true, tints: [{ name: 'Front', tone: OAK }, { name: 'Body', tone: WHITE }, { name: 'Top', tone: '#4a4c4f' }] }, [
    // it stands on a plinth that is set back, in front and under the drawers, and leaves room behind it for feet
    box([1.5, 0.09, 0.02], [-0.43, 0.045, 0.33], IRON),
    box([0.84, 0.09, 0.02], [0.74, 0.045, 0.27], IRON),
    box([0.38, 0.09, 0.44], [-0.94, 0.045, -0.16], IRON),
    // the high part, faced with boards, and the ledge over it
    box([1.5, 0.98, 0.03], [-0.43, 0.57, 0.37], GAP),
    box([1.5, 0.98, 0.02], [-0.43, 0.57, 0.344], 't2'),
    box([1.5, 0.185, 0.02], [-0.43, 0.175, 0.393], 't1', { r: 0.004, ...row(5, 0, 0.194) }),
    box([1.58, 0.04, 0.38], [-0.41, 1.08, 0.257], 't3', { r: 0.004 }),
    box([0.03, 0.98, 0.32], [0.335, 0.57, 0.235], 't2'),
    // the low part, for a child or a wheelchair
    box([0.84, 0.64, 0.03], [0.74, 0.4, 0.3], 't2'),
    box([0.86, 0.04, 0.5], [0.77, 0.74, 0.197], 't3', { r: 0.004 }),
    side([[-0.43, 0], [0.38, 0], [0.38, 1.06], [0.1, 1.06], [0.1, 0.75], [-0.43, 0.75]], 0.04, [-1.18, 0, 0], 't2'),
    box([0.04, 0.72, 0.76], [1.17, 0.36, -0.05], 't2'),
    // where whoever sits behind it works
    box([2.32, 0.03, 0.55], [-0.005, 0.715, -0.17], '#d9cbb0', { r: 0.003 }),
    box([0.4, 0.62, 0.5], [-0.94, 0.4, -0.16], 't2', { r: 0.004 }),
    box([0.38, 0.18, 0.014], [-0.94, 0.2, -0.415], WHITE_GOODS, { r: 0.003, ...row(3, 0, 0.194) }),
    box([0.14, 0.012, 0.018], [-0.94, 0.255, -0.43], STEEL, row(3, 0, 0.194)),
  ]),
  desk('reception-desk-curved', 'Reception desk, curved', 'office foyer hotel front counter welcome round bow', [2.4, 1.038, 1.1], { top: true, solid: true, tints: [{ name: 'Front', tone: OAK }, { name: 'Body', tone: WHITE }, { name: 'Top', tone: '#4a4c4f' }] }, [
    lying([...arc(1.29, -60, 60, 8, [0, -0.84]), ...arc(1.18, 60, -60, 8, [0, -0.84])], 0.08, 0.04, IRON),
    lying([...arc(1.31, -62, 62, 12, [0, -0.84]), ...arc(1.27, 62, -62, 12, [0, -0.84])], 0.62, 0.39, 't1'),
    lying([...arc(1.302, -62, 62, 12, [0, -0.84]), ...arc(1.262, 62, -62, 12, [0, -0.84])], 0.36, 0.88, 't2'),
    lying([...arc(1.359, -62, 62, 12, [0, -0.84]), ...arc(1.04, 62, -62, 12, [0, -0.84])], 0.04, 1.08, 't3'),
    lying([...arc(1.28, -61, 61, 10, [0, -0.84]), ...arc(0.72, 61, -61, 10, [0, -0.84])], 0.03, 0.73, '#d9cbb0'),
    box([0.04, 0.72, 0.56], [-0.88, 0.36, -0.37], 't2', { turn: [0, -62, 0] }),
    box([0.04, 0.72, 0.56], [0.88, 0.36, -0.37], 't2', { turn: [0, 62, 0] }),
  ]),
  meeting(4, 'four', 1.4, 0.8, 0),
  meeting(6, 'six', 1.8, 0.9, 0),
  meeting(8, 'eight', 2.4, 1.2, 0.15),
  meeting(12, 'twelve', 4, 1.4, 0.2, 3),
  table('meeting-table-round', 'Meeting table, round', 'office conference four small circular', [1.2, 1.2, 0.74], { top: true, tints: [TOP, LEGS] }, [
    lying(oval(0.6, 0.6, 32), 0.028, 0.726, 't1'),
    lathe([[0, 0], [0.32, 0], [0.32, 0.014], [0.12, 0.04], [0.05, 0.1], [0.04, 0.3], [0.04, 0.6], [0.07, 0.68], [0.2, 0.713]], 't2'),
  ]),
  table('meeting-table-high', 'Meeting table, high', 'office standing breakout kitchen tall bench', [1.8, 0.8, 1.05], { top: true, tints: [TOP, LEGS] }, [
    box([1.8, 0.04, 0.8], [0, 1.03, 0], 't1', { r: 0.005 }),
    side(bent([[-0.34, 0], [-0.34, 0.99], [0.34, 0.99], [0.34, 0]], 0.05), 0.05, [-0.78, 0, 0], 't2', row(2, 1.56)),
    box([0.04, 0.04, 0.64], [-0.78, 0.22, 0], 't2', row(2, 1.56)),
    box([1.52, 0.04, 0.04], [0, 0.22, 0], 't2'),
    box([1.52, 0.05, 0.03], [0, 0.985, 0.3], 't2', row(2, 0, 0, -0.6)),
  ]),
  office('executive-chair', 'Executive chair', 'office director manager boss leather high back swivel arms wheels', [0.699, 0.72, 1.2], { tints: [{ name: 'Leather', tone: LEATHER }, { name: 'Base', tone: CHROME }] }, [
    ...star(0.36, 0.42, 't2'),
    box([0.24, 0.05, 0.26], [0, 0.425, -0.02], BLACK, { r: 0.01 }),
    box([0.54, 0.11, 0.5], [0, 0.49, 0.03], 't1', { r: 0.045 }),
    rod(0.05, 0.5, [0, 0.488, 0.27], 't1', { turn: [0, 0, 90] }),
    // three pads up the back, and one for the head
    box([0.52, 0.2, 0.12], [0, 0.63, -0.215], 't1', { r: 0.045, turn: [-10, 0, 0] }),
    box([0.54, 0.2, 0.12], [0, 0.82, -0.249], 't1', { r: 0.045, turn: [-10, 0, 0] }),
    box([0.5, 0.19, 0.12], [0, 1.0, -0.281], 't1', { r: 0.045, turn: [-10, 0, 0] }),
    box([0.36, 0.13, 0.12], [0, 1.134, -0.298], 't1', { r: 0.045, turn: [-6, 0, 0] }),
    box([0.085, 0.05, 0.3], [-0.3, 0.7, 0.02], 't1', { r: 0.022, ...row(2, 0.6) }),
    side(bent([[-0.13, 0.69], [-0.15, 0.45], [0.14, 0.45], [0.12, 0.69]], 0.03), 0.03, [-0.3, 0, 0], 't2', row(2, 0.6)),
    box([0.6, 0.025, 0.08], [0, 0.45, 0], 't2'),
  ]),
  chair('meeting-chair', 'Meeting chair, cantilever', 'office boardroom conference chrome leather sled', [0.52, 0.563, 0.858], { tints: [{ name: 'Seat', tone: LEATHER }, { name: 'Frame', tone: CHROME }] }, [
    // a tube on each side goes along the floor, up the front, back under the seat and up the back
    side(bent([[-0.27, 0.011], [0.23, 0.011], [0.27, 0.05], [0.225, 0.39], [0.18, 0.425], [-0.17, 0.41], [-0.21, 0.45], [-0.27, 0.83]], 0.022), 0.022, [-0.249, 0, 0], 't2', row(2, 0.498)),
    rod(0.011, 0.5, [0, 0.011, -0.26], 't2', { turn: [0, 0, 90] }),
    box([0.478, 0.05, 0.42], [0, 0.445, 0.03], 't1', { r: 0.02 }),
    box([0.478, 0.4, 0.04], [0, 0.66, -0.225], 't1', { r: 0.018, turn: [-9, 0, 0] }),
  ]),
  chair('visitor-chair', 'Visitor chair', 'office reception waiting meeting upholstered four legs padded stackable', [0.54, 0.576, 0.827], { tints: [COVER, { name: 'Frame', tone: BLACK }] }, [
    side(bent([[0.275, 0.003], [0.225, 0.42], [-0.195, 0.42]], 0.026), 0.026, [-0.257, 0, 0], 't2', row(2, 0.514)),
    side(bent([[-0.275, 0.003], [-0.185, 0.42], [-0.265, 0.8]], 0.026), 0.026, [-0.257, 0, 0], 't2', row(2, 0.514)),
    box([0.49, 0.026, 0.03], [0, 0.408, 0.175], 't2', row(2, 0, 0, -0.33)),
    box([0.488, 0.07, 0.46], [0, 0.445, 0.035], 't1', { r: 0.024 }),
    box([0.492, 0.34, 0.05], [0, 0.66, -0.22], 't1', { r: 0.022, turn: [-11, 0, 0] }),
    box([0.492, 0.32, 0.014], [0, 0.655, -0.252], 't2', { r: 0.005, turn: [-11, 0, 0] }),
  ]),
  chair('stacking-chair', 'Stacking chair', 'school hall church canteen plastic polypropylene steel legs event', [0.43, 0.49, 0.801], { tints: [{ name: 'Seat', tone: '#3f6a8a' }, { name: 'Legs', tone: STEEL }], above: plan(chairAbove(0.43, 0.49)) }, [
    ...shell(0.005, 4),
    tubes(0.005, row(2, 0.4)),
    box([0.4, 0.018, 0.02], [0, 0.415, 0.165], 't2', row(2, 0, 0, -0.27)),
  ]),
  chair('stacking-chairs', 'Stacking chairs, pile of six', 'school hall church canteen plastic polypropylene steel legs event put away', [0.43, 0.69, 1.201], { tints: [{ name: 'Seats', tone: '#3f6a8a' }, { name: 'Legs', tone: STEEL }], above: plan([oblong(0, 0, 0.43, 0.69), ...[0, 1, 2, 3, 4, 5].map((i) => oblong(0, i * 0.04 - 0.325, 0.43, 0.04))]) }, [
    ...shell(-0.095, 2, row(6, 0, 0.08, 0.04)),
    tubes(-0.095, times(row(2, 0.4), row(6, 0, 0.08, 0.04))),
  ]),
  chair('folding-chair', 'Folding chair', 'hall event spare party church plastic steel', [0.444, 0.5, 0.806], { tints: [{ name: 'Seat', tone: CHARCOAL }, { name: 'Frame', tone: STEEL }] }, [
    side(bent([[0.24, 0.006], [-0.24, 0.8]], 0.024), 0.024, [-0.21, 0, 0], 't2', row(2, 0.42)),
    side(bent([[-0.24, 0.008], [0.14, 0.43]], 0.024), 0.024, [-0.185, 0, 0], 't2', row(2, 0.37)),
    box([0.42, 0.02, 0.02], [0, 0.08, 0.192], 't2'),
    box([0.36, 0.02, 0.02], [0, 0.1, -0.152], 't2'),
    box([0.4, 0.022, 0.38], [0, 0.44, 0.02], 't1', { r: 0.008 }),
    box([0.41, 0.2, 0.018], [0, 0.69, -0.185], 't1', { r: 0.006, turn: [-31, 0, 0] }),
  ]),
  beam(3),
  beam(4),
  sofa('reception-sofa', 'Reception sofa, two seats', 'office foyer waiting two seats modern low settee couch', [1.4, 0.75, 0.72], { tints: [COVER, { name: 'Legs', tone: CHROME }] }, [
    rod(0.016, 0.16, [-0.64, 0.08, 0.31], 't2', four(1.28, -0.62)),
    box([1.4, 0.1, 0.75], [0, 0.2, 0], 't1', { r: 0.02 }),
    box([0.12, 0.42, 0.75], [-0.64, 0.42, 0], 't1', { r: 0.035, ...row(2, 1.28) }),
    box([1.2, 0.5, 0.16], [0, 0.47, -0.295], 't1', { r: 0.04 }),
    box([0.575, 0.18, 0.56], [-0.29, 0.33, 0.085], 't1', { r: 0.04, ...row(2, 0.58) }),
  ]),
  stool('draughtsman-stool', "Draughtsman's stool", 'drawing drafting office architect high chair counter reception foot ring swivel back', [0.585, 0.6, 1.149], { tints: [COVER, { name: 'Base', tone: BLACK }] }, [
    ...star(0.3, 0.7, 't2'),
    lathe([[0.2, 0.3], [0.215, 0.3], [0.215, 0.316], [0.2, 0.316], [0.2, 0.3]], STEEL),
    box([0.01, 0.012, 0.18], [0, 0.308, 0.11], STEEL, ring(4)),
    rod(0.036, 0.05, [0, 0.308, 0], 't2'),
    box([0.44, 0.07, 0.42], [0, 0.73, 0.005], 't1', { r: 0.03 }),
    box([0.4, 0.3, 0.06], [0, 1, -0.24], 't1', { r: 0.028, turn: [-6, 0, 0] }),
    side(bent([[0, 0.69], [-0.22, 0.69], [-0.292, 0.75], [-0.272, 1]], 0.016), 0.06, [0, 0, 0], 't2'),
  ]),

  // ───────────────────────── Screens, booths and pods ─────────────────────────
  screen('desk-screen', 'Desk screen, 1600 wide', 'divider partition fabric acoustic privacy clamp', [1.6, 0.06, 0.42], { stands: 'top', tints: [{ name: 'Fabric', tone: SAGE }] }, [
    box([1.6, 0.4, 0.03], [0, 0.22, 0], 't1', { r: 0.01 }),
    box([0.05, 0.07, 0.06], [-0.6, 0.035, 0], CHARCOAL, { r: 0.004, ...row(2, 1.2) }),
  ]),
  screen('office-screen', 'Screen, free-standing', 'office partition room divider fabric acoustic panel open plan', [1.6, 0.42, 1.6], { tints: [{ name: 'Fabric', tone: SAGE }, { name: 'Trim', tone: LIGHT_GREY }] }, [
    box([1.556, 1.51, 0.036], [0, 0.825, 0], 't1', { r: 0.008 }),
    box([0.025, 1.57, 0.05], [-0.7875, 0.803, 0], 't2', { r: 0.006, ...row(2, 1.575) }),
    box([1.6, 0.024, 0.05], [0, 1.588, 0], 't2', { r: 0.006 }),
    box([1.55, 0.024, 0.05], [0, 0.072, 0], 't2'),
    box([0.06, 0.026, 0.42], [-0.7, 0.013, 0], 't2', { r: 0.008, ...row(2, 1.4) }),
    box([0.03, 0.05, 0.03], [-0.7, 0.045, 0], 't2', row(2, 1.4)),
  ]),
  screen('glass-partition', 'Glass partition panel', 'wall glazed divider meeting room frosted bands', [1.2, 0.07, 2.4], { solid: true, tints: [FRAME] }, [
    box([0.045, 2.4, 0.05], [-0.5775, 1.2, 0], 't1', { r: 0.003, ...row(2, 1.155) }),
    box([1.12, 0.05, 0.07], [0, 0.025, 0], 't1', { r: 0.003 }),
    box([1.12, 0.05, 0.07], [0, 2.375, 0], 't1', { r: 0.003 }),
    // the glass, and the bands on it that stop anybody from walking into it
    box([1.12, 2.31, 0.01], [0, 1.2, 0], GLASS),
    box([1.12, 0.03, 0.016], [0, 0.86, 0], '#e3ebee', times(row(4, 0, 0.045), row(2, 0, 0.56))),
  ]),
  screen('turnstile', 'Turnstile, three arms', 'gate barrier entrance gym reception pass security tripod access control', [1.02, 0.84, 0.953], { solid: true, tints: [{ name: 'Body', tone: STEEL }] }, [
    box([0.26, 0.9, 0.8], [-0.37, 0.45, 0], 't1', { r: 0.012 }),
    box([0.28, 0.04, 0.84], [-0.37, 0.92, 0], IRON, { r: 0.01 }),
    box([0.12, 0.012, 0.16], [-0.37, 0.944, 0.26], BLACK, { r: 0.004 }),
    box([0.05, 0.004, 0.05], [-0.37, 0.951, 0.28], '#4a8f5a'),
    // one arm is across the way through, and the two that come next hang down beside it
    rod(0.07, 0.07, [-0.215, 0.8, 0], IRON, { turn: [0, 0, 90], top: 0.05 }),
    rod(0.018, 0.5, [0.07, 0.8, 0], CHROME, { turn: [0, 0, 90] }),
    rod(0.018, 0.48, [-0.19, 0.65, 0.17], CHROME, { turn: [-45, 0, 0] }),
    rod(0.018, 0.48, [-0.19, 0.65, -0.17], CHROME, { turn: [45, 0, 0] }),
    side(bent([[-0.36, 0.002], [-0.36, 0.86], [-0.32, 0.9], [0.32, 0.9], [0.36, 0.86], [0.36, 0.002]], 0.04), 0.04, [0.48, 0, 0], CHROME),
    box([0.02, 0.5, 0.64], [0.48, 0.5, 0], GLASS),
    box([0.12, 0.012, 0.12], [0.45, 0.006, 0.36], STEEL, { r: 0.003, ...row(2, 0, 0, -0.72) }),
  ]),
  screen('phone-booth', 'Phone booth', 'quiet call box soundproof acoustic video work', [1, 1, 2.25], { solid: true, tints: [{ name: 'Outside', tone: CHARCOAL }, { name: 'Lining', tone: '#8f9a97' }], above: plan([
    // as if its roof were off: the walls, the shelf, the stool, and the door in front
    oblong(0, 0, 1, 1), oblong(0, 0.01, 0.84, 0.86), oblong(0, -0.27, 0.84, 0.3), oval(0.17, 0.17, 14, 0, 0.04), oblong(0, 0.46, 0.84, 0.04),
  ]) }, [
    box([1, 0.06, 0.98], [0, 0.03, -0.01], 't1'),
    box([1, 0.14, 0.98], [0, 2.18, -0.01], 't1', { r: 0.02 }),
    box([0.06, 2.06, 0.98], [-0.47, 1.09, -0.01], 't1', row(2, 0.94)),
    box([0.9, 2.06, 0.06], [0, 1.09, -0.47], 't1'),
    box([0.02, 2.05, 0.84], [-0.431, 1.085, -0.02], 't2', row(2, 0.862)),
    box([0.86, 2.05, 0.02], [0, 1.085, -0.431], 't2'),
    box([0.84, 0.03, 0.3], [0, 1.02, -0.27], OAK, { r: 0.004 }),
    rod(0.17, 0.07, [0, 0.72, 0.04], NAVY),
    rod(0.022, 0.62, [0, 0.38, 0.04], STEEL),
    rod(0.18, 0.02, [0, 0.07, 0.04], STEEL),
    box([0.7, 0.02, 0.2], [0, 2.105, 0], '#fff6df', { glow: 0.8 }),
    // the door is glass: its edge, its handle, and the bands that show that it is there
    box([0.04, 2.05, 0.035], [-0.421, 1.085, 0.455], BLACK, row(2, 0.842)),
    box([0.8, 0.04, 0.035], [0, 0.08, 0.455], BLACK, row(2, 0, 2.01)),
    box([0.81, 0.016, 0.006], [0, 1.4, 0.455], '#dfe7ea', row(3, 0, 0.032)),
    side(bent([[0.465, 0.95], [0.492, 0.95], [0.492, 1.25], [0.465, 1.25]], 0.016), 0.016, [0.415, 0, 0], STEEL),
  ]),
  screen('meeting-pod', 'Meeting pod for four', 'booth quiet acoustic den huddle seats table roof', [2.3, 1.5, 2.2], { tints: [{ name: 'Outside', tone: WHITE }, { name: 'Lining', tone: '#7b8a86' }, { name: 'Seats', tone: '#b07a3e' }], above: plan([
    // as if its roof were off: walls on three sides, a seat with its back along two of them, and the table
    [[-1.15, -0.75], [1.15, -0.75], [1.15, 0.75], [1.06, 0.75], [1.06, -0.66], [-1.06, -0.66], [-1.06, 0.75], [-1.15, 0.75]],
    ...[-1, 1].flatMap((k) => [oblong(k * 0.79, 0.03, 0.54, 1.38), oblong(k * 1.005, 0.03, 0.11, 1.38)]),
    oblong(0, -0.18, 0.66, 0.96),
  ]) }, [
    box([2.3, 0.05, 1.5], [0, 0.025, 0], CHARCOAL),
    box([2.3, 0.1, 1.5], [0, 2.15, 0], 't1', { r: 0.02 }),
    // the outside is in panels, two of them to a side and three to the back
    box([0.06, 2.05, 0.746], [-1.12, 1.075, -0.377], 't1', { r: 0.008, ...times(row(2, 2.24), row(2, 0, 0, 0.754)) }),
    box([0.724, 2.05, 0.05], [-0.73, 1.075, -0.725], 't1', { r: 0.008, ...row(3, 0.73) }),
    box([0.03, 2.05, 1.42], [-1.076, 1.075, 0.02], 't2', { r: 0.004, ...row(2, 2.152) }),
    box([2.13, 2.05, 0.03], [0, 1.075, -0.676], 't2'),
    box([0.52, 0.32, 1.36], [-0.8, 0.21, 0.01], 't2', row(2, 1.6)),
    box([0.54, 0.1, 1.38], [-0.79, 0.42, 0.01], 't3', { r: 0.035, ...row(2, 1.58) }),
    box([0.11, 0.5, 1.38], [-1.01, 0.74, 0.01], 't3', { r: 0.035, turn: [0, 0, 6] }),
    box([0.11, 0.5, 1.38], [1.01, 0.74, 0.01], 't3', { r: 0.035, turn: [0, 0, -6] }),
    box([0.66, 0.03, 0.96], [0, 0.735, -0.18], '#d9cbb0', { r: 0.004 }),
    rod(0.035, 0.68, [0, 0.39, -0.1], CHARCOAL),
    rod(0.24, 0.02, [0, 0.06, -0.1], CHARCOAL),
    box([1.2, 0.02, 0.3], [0, 2.093, 0], '#fff6df', { glow: 0.8 }),
  ]),

  // ───────────────────────── Cabinets, lockers and shelves ─────────────────────────
  filing(2, 'two'),
  filing(3, 'three'),
  filing(4, 'four'),
  cabinet('side-filer', 'Side filer, three wide drawers', 'office lateral filing cabinet metal steel paper records', [0.8, 0.47, 1], { solid: true, top: true, tints: [{ name: 'Body', tone: LIGHT_GREY }] }, [
    ...carcass(0.8, 0.47, 1),
    box([0.772, 0.306, 0.014], [0, 0.182, 0.213], 't1', { r: 0.004, ...row(3, 0, 0.318) }),
    box([0.24, 0.022, 0.018], [0, 0.264, 0.226], STEEL, { r: 0.006, ...row(3, 0, 0.318) }),
    box([0.22, 0.012, 0.005], [0, 0.249, 0.2215], GAP, row(3, 0, 0.318)),
    box([0.08, 0.034, 0.005], [0, 0.302, 0.2215], WHITE, row(3, 0, 0.318)),
  ]),
  ...([[1, 'low'], [1.83, 'tall']] as const).map(([h, name]) =>
    cabinet(`office-cupboard-${name}`, `Office cupboard, ${name}`, 'stationery metal steel two doors lockable cabinet', [0.914, 0.457, h], { solid: true, ...(h < 1.5 ? { top: true } : {}), tints: [{ name: 'Body', tone: LIGHT_GREY }] }, [
      ...carcass(0.914, 0.457, h),
      box([0.436, h - 0.05, 0.014], [-0.2225, h / 2, 0.2065], 't1', { r: 0.004, ...row(2, 0.445) }),
      box([0.05, 0.16, 0.008], [0.036, h * 0.55, 0.2155], CHARCOAL, { r: 0.004 }),
      box([0.02, 0.1, 0.016], [0.036, h * 0.55, 0.2205], CHROME, { r: 0.006 }),
    ]),
  ),
  drawers('desk-pedestal', 'Desk drawers on wheels', 'office pedestal mobile three drawer filing cabinet lockable', [0.42, 0.565, 0.6], { top: true, tints: [{ name: 'Body', tone: WHITE_GOODS }] }, [
    ...carcass(0.42, 0.565, 0.6, 0.06),
    box([0.394, 0.128, 0.014], [0, 0.516, 0.2605], 't1', { r: 0.004, ...row(2, 0, -0.138) }),
    box([0.394, 0.222, 0.014], [0, 0.193, 0.2605], 't1', { r: 0.004 }),
    box([0.14, 0.014, 0.016], [0, 0.55, 0.2745], STEEL, { r: 0.004, ...row(3, 0, -0.138) }),
    castors(0.16, 0.22, 0.032),
  ]),
  ...([1, 2, 4, 6] as const).map((n) => lockers(1, n)),
  ...([1, 2, 4, 6] as const).map((n) => lockers(3, n)),
  parcels,
  shelves('pigeon-holes', 'Pigeon holes', 'office post room mail sorter letters staff school', [1, 0.4, 1.75], { solid: true, above: shelved(1, 0.4, 5), tints: [{ name: 'Wood', tone: '#cdb58c' }, { name: 'Doors', tone: WHITE }, { name: 'Back', tone: '#b79f77' }] }, [
    box([1, 0.05, 0.37], [0, 0.025, -0.01], GAP),
    box([1, 0.7, 0.37], [0, 0.4, -0.015], 't1', { r: 0.003 }),
    box([0.488, 0.66, 0.016], [-0.247, 0.4, 0.176], 't2', { r: 0.003, ...row(2, 0.494) }),
    rod(0.012, 0.02, [-0.03, 0.62, 0.189], STEEL, { turn: [90, 0, 0], ...row(2, 0.06) }),
    box([1, 0.02, 0.4], [0, 0.76, 0], 't1', { r: 0.003 }),
    box([1, 0.02, 0.36], [0, 1.74, -0.02], 't1'),
    box([1, 0.96, 0.01], [0, 1.25, -0.195], 't3'),
    box([0.018, 0.97, 0.35], [-0.491, 1.255, -0.015], 't1', row(6, 0.1964)),
    box([0.97, 0.012, 0.345], [0, 0.93, -0.0175], 't1', row(5, 0, 0.162)),
    // some have post in them
    box([0.13, 0.02, 0.26], [-0.393, 0.947, 0], CREAM, row(3, 0.1964, 0.162)),
    box([0.14, 0.035, 0.24], [0.196, 0.955, 0], WHITE, row(3, -0.1964, 0.324)),
    box([0.13, 0.05, 0.22], [0.393, 0.796, 0], '#c79a5c', row(3, 0, 0.324)),
  ]),
  shelves('mobile-shelving', 'Mobile shelving, wound by hand', 'archive roller racking files library records rolling', [2.9, 1.239, 2.1], { solid: true, tints: [{ name: 'Ends', tone: '#5d7487' }, { name: 'Shelves', tone: LIGHT_GREY }] }, [
    box([2.9, 0.02, 0.05], [0, 0.01, 0.4], STEEL, row(2, 0, 0, -0.8)),
    ...[-1.09, -0.37, 1.09].flatMap((x): Shape[] => [
      box([0.69, 0.155, 1.16], [x, 0.0975, -0.01], IRON),
      box([0.7, 1.96, 0.03], [x, 1.12, 0.565], 't1', { r: 0.006 }),
      box([0.7, 1.96, 0.028], [x, 1.12, -0.606], 't2'),
      box([0.69, 0.024, 1.15], [x, 0.545, -0.02], 't2', row(5, 0, 0.385)),
      box([0.62, 0.26, 1.04], [x, 0.303, -0.02], x < -1 ? '#9c5a4a' : x < 0 ? '#c9b78f' : '#5b6f86', row(3, 0, 0.77)),
      box([0.6, 0.28, 0.9], [x, 0.698, 0.05], x < -1 ? '#c9b78f' : x < 0 ? '#5b6f86' : '#9c5a4a', row(2, 0, 0.77)),
      lathe([[0.115, -0.01], [0.135, -0.01], [0.135, 0.01], [0.115, 0.01], [0.115, -0.01]], CHROME, { at: [x, 1.05, 0.605], turn: [90, 0, 0] }),
      box([0.24, 0.018, 0.014], [x, 1.05, 0.605], CHROME, { turn: [0, 0, 30] }),
      box([0.24, 0.018, 0.012], [x, 1.05, 0.605], CHROME, { turn: [0, 0, 150] }),
      rod(0.02, 0.045, [x, 1.05, 0.597], IRON, { turn: [90, 0, 0] }),
    ]),
  ]),

  // ───────────────────────── Boards ─────────────────────────
  whiteboard(1.2, 0.9, 'Whiteboard, 1200 wide', 'whiteboard-1200'),
  whiteboard(1.8, 1.2, 'Whiteboard, 1800 wide', 'whiteboard'),
  board('whiteboard-stand', 'Whiteboard on a stand', 'white board school classroom meeting dry wipe mobile revolving double sided wheels castors pens', [1.608, 0.6, 1.85], {}, [
    box([1.44, 0.98, 0.022], [0, 1.24, 0], CHROME, { r: 0.004 }),
    box([1.4, 0.94, 0.032], [0, 1.24, 0], '#f7f8f8'),
    box([0.035, 1.78, 0.035], [-0.7675, 0.96, 0], LIGHT_GREY, { r: 0.006, ...row(2, 1.535) }),
    box([0.04, 0.035, 0.6], [-0.7675, 0.085, 0], LIGHT_GREY, { r: 0.006, ...row(2, 1.535) }),
    box([1.51, 0.03, 0.03], [0, 0.3, 0], LIGHT_GREY),
    box([1.44, 0.026, 0.08], [0, 0.742, 0.034], CHROME, { r: 0.004 }),
    rod(0.022, 0.09, [-0.759, 1.24, 0], CHARCOAL, { turn: [0, 0, 90], ...row(2, 1.518) }),
    castors(0.7675, 0.265, 0.034),
    ...PENS.map((p) => ({ ...p, at: [p.at[0], 0.762, 0.05] as V3 })),
  ]),
  board('flip-chart', 'Flip chart', 'meeting training easel paper pad presentation tripod pens', [0.7, 0.76, 1.785], {}, [
    // each front leg in two, so that the half which the board hides is hidden on a drawing of the front too
    ...[1, -1].flatMap((k) => [
      rod(0.014, 0.856, [k * -0.283, 0.417, 0.26], LIGHT_GREY, { turn: [-14.4, 0, k * -4.8] }),
      rod(0.014, 0.925, [k * -0.209, 1.275, 0.034], LIGHT_GREY, { turn: [-15, 0, k * -5] }),
    ]),
    rod(0.014, 1.64, [0, 0.808, -0.21], LIGHT_GREY, { turn: [11, 0, 0] }),
    box([0.7, 1, 0.02], [0, 1.3, 0.05], CHARCOAL, { r: 0.004, turn: [-15, 0, 0] }),
    box([0.64, 0.9, 0.022], [0, 1.268, 0.07], '#f7f6f1', { turn: [-15, 0, 0] }),
    box([0.68, 0.05, 0.04], [0, 1.73, -0.052], CHARCOAL, { r: 0.006, turn: [-15, 0, 0] }),
    box([0.7, 0.02, 0.08], [0, 0.815, 0.21], CHARCOAL, { r: 0.004, turn: [-15, 0, 0] }),
    // what has been written on it: a heading, and three lines
    box([0.36, 0.026, 0.004], [-0.08, 1.603, -0.007], BLUE, { turn: [-15, 0, 0] }),
    box([0.46, 0.014, 0.004], [-0.03, 1.49, 0.023], CHARCOAL, { turn: [-15, 0, 0], ...row(3, 0, -0.087, 0.0233) }),
    box([0.022, 0.022, 0.004], [-0.285, 1.49, 0.023], RED, { turn: [-15, 0, 0], ...row(3, 0, -0.087, 0.0233) }),
  ]),
  board('notice-board', 'Notice board', 'school felt cork pin papers staff room corridor information', [1.2, 0.04, 0.9], { stands: 'wall', h: 1, tints: [{ name: 'Felt', tone: '#4b6f68' }, { name: 'Frame', tone: LIGHT_GREY }] }, [
    box([1.2, 0.9, 0.024], [0, 0.45, -0.008], 't2', { r: 0.003 }),
    box([1.14, 0.84, 0.006], [0, 0.45, 0.005], 't1'),
    box([0.21, 0.297, 0.004], [-0.42, 0.62, 0.0105], WHITE, { turn: [0, 0, 2] }),
    box([0.21, 0.297, 0.004], [-0.15, 0.6, 0.0105], '#efe3b4', { turn: [0, 0, -3] }),
    box([0.297, 0.21, 0.004], [-0.35, 0.24, 0.0105], '#c9d8df', { turn: [0, 0, 1] }),
    box([0.3, 0.42, 0.004], [0.17, 0.55, 0.0105], WHITE),
    box([0.24, 0.14, 0.004], [0.17, 0.66, 0.0145], '#c9805a'),
    box([0.2, 0.012, 0.004], [0.17, 0.52, 0.0145], GREY, row(4, 0, -0.04)),
    box([0.148, 0.21, 0.004], [0.44, 0.66, 0.0105], '#e7b9a6', { turn: [0, 0, -4] }),
    box([0.21, 0.148, 0.004], [0.44, 0.33, 0.0105], WHITE, { turn: [0, 0, 3] }),
    ball([0.016, 0.016, 0.016], [-0.42, 0.75, 0.012], RED, row(2, 0.86, 0)),
    ball([0.016, 0.016, 0.016], [-0.15, 0.73, 0.012], BLUE, row(2, -0.2, -0.4)),
  ]),

  // ───────────────────────── Bins, stands and plants ─────────────────────────
  store('coat-stand-steel', 'Coat stand, steel, with a ring for umbrellas', 'office hat hall tree hooks pole', [0.4, 0.4, 1.77], { tints: [{ name: 'Metal', tone: BLACK }] }, [
    lathe([[0, 0], [0.2, 0], [0.2, 0.014], [0.03, 0.024], [0.02, 0.06]], 't1'),
    rod(0.016, 1.7, [0, 0.87, 0], 't1'),
    ball([0.05, 0.05, 0.05], [0, 1.745, 0], 't1'),
    side(bent([[0.01, 1.52], [0.09, 1.52], [0.14, 1.57], [0.15, 1.66]], 0.012), 0.012, [0, 0, 0], 't1', ring(6)),
    box([0.012, 0.012, 0.09], [0, 1.4, 0.05], 't1', { turn: [-20, 0, 0], ...ring(6) }),
    lathe([[0.12, 0.6], [0.132, 0.6], [0.132, 0.612], [0.12, 0.612], [0.12, 0.6]], 't1'),
    box([0.012, 0.01, 0.12], [0, 0.606, 0.065], 't1', ring(3)),
  ]),
  bin('waste-bin', 'Waste paper bin', 'desk rubbish basket trash mesh round', [0.302, 0.302, 0.32], { tints: [{ name: 'Bin', tone: '#4a4e52' }] }, [
    lathe([[0, 0], [0.115, 0], [0.144, 0.305], [0.151, 0.308], [0.151, 0.32], [0.14, 0.32], [0.112, 0.012], [0, 0.012]], 't1'),
    // a few sheets that have been screwed up: two blocks each, one across the other
    box([0.1, 0.09, 0.095], [-0.042, 0.254, 0.03], WHITE, { r: 0.018, turn: [35, 20, 15] }),
    box([0.095, 0.1, 0.085], [-0.046, 0.25, 0.027], WHITE, { r: 0.018, turn: [10, 65, 50] }),
    box([0.088, 0.085, 0.09], [0.052, 0.256, -0.032], '#efe3b4', { r: 0.016, turn: [20, 40, 30] }),
    box([0.085, 0.09, 0.08], [0.049, 0.26, -0.036], '#efe3b4', { r: 0.016, turn: [50, 10, 70] }),
    box([0.15, 0.12, 0.15], [0, 0.17, 0], CREAM, { r: 0.03, turn: [6, 30, 4] }),
  ]),
  bin('swing-bin', 'Bin with a swing lid', 'kitchen canteen rubbish waste trash flap plastic 50 litre', [0.4, 0.32, 0.72], { tints: [{ name: 'Bin', tone: '#5b6167' }, { name: 'Lid', tone: '#5b6167' }] }, [
    cut([[-0.17, 0], [0.17, 0], [0.195, 0.52], [-0.195, 0.52]], 0.3, [0, 0, 0], 't1'),
    box([0.4, 0.03, 0.32], [0, 0.53, 0], 't2', { r: 0.008 }),
    side([[-0.145, 0.54], [0.145, 0.54], [0.05, 0.72], [-0.05, 0.72]], 0.02, [-0.185, 0, 0], 't2', row(2, 0.37)),
    side(bent([[-0.145, 0.545], [-0.05, 0.712], [0.05, 0.712]], 0.014), 0.36, [0, 0, 0], 't2'),
    side(bent([[0.056, 0.7], [0.14, 0.552]], 0.012), 0.34, [0, 0, 0], GREY),
  ]),
  bin('litter-bin', 'Litter bin, for outside', 'street park pavement public rubbish waste hood car', [0.508, 0.512, 1.105], { solid: true, tints: [{ name: 'Body', tone: '#2f3a36' }] }, [
    box([0.44, 0.06, 0.44], [0, 0.03, -0.002], IRON),
    box([0.5, 0.72, 0.5], [0, 0.42, -0.002], 't1', { r: 0.03 }),
    lying([[-0.225, -0.256], [0.225, -0.256], [0.254, -0.227], [0.254, 0.223], [0.225, 0.252], [-0.225, 0.252], [-0.254, 0.223], [-0.254, -0.227]], 0.022, 0.7, BRASS),
    box([0.42, 0.55, 0.012], [0, 0.385, 0.247], 't1', { r: 0.005 }),
    box([0.2, 0.024, 0.004], [0, 0.56, 0.254], BRASS, row(2, 0, -0.045)),
    // open on all four sides, under a hood
    box([0.4, 0.26, 0.4], [0, 0.88, -0.002], BLACK),
    box([0.06, 0.24, 0.06], [-0.21, 0.88, 0.208], 't1', { r: 0.014, ...four(0.42, -0.42) }),
    box([0.5, 0.06, 0.5], [0, 1.02, -0.002], 't1', { r: 0.025 }),
    box([0.36, 0.05, 0.36], [0, 1.068, -0.002], 't1', { r: 0.02 }),
    rod(0.03, 0.02, [0, 1.095, -0.002], BRASS, { top: 0.018 }),
  ]),
  bin('cigarette-bin', 'Cigarette bin, for a wall', 'ashtray smoking area pub garden stub butt outside', [0.2, 0.098, 0.45], { stands: 'wall', h: 1 }, [
    box([0.2, 0.4, 0.09], [0, 0.2, -0.004], STEEL, { r: 0.008 }),
    side([[-0.051, 0.395], [0.046, 0.395], [0.046, 0.405], [-0.051, 0.45]], 0.2, [0, 0, 0.002], STEEL),
    rod(0.011, 0.006, [-0.05, 0.35, 0.042], BLACK, { turn: [90, 0, 0], ...row(3, 0.05) }),
    // a plate to put it out on, and what goes in
    box([0.13, 0.03, 0.006], [0, 0.305, 0.044], CHROME, { r: 0.002 }),
    box([0.1, 0.1, 0.004], [0, 0.2, 0.043], WHITE),
    box([0.046, 0.014, 0.004], [-0.013, 0.195, 0.046], '#d8c9a8'),
    box([0.024, 0.014, 0.004], [0.022, 0.195, 0.046], '#c97a3e'),
    rod(0.009, 0.01, [0, 0.06, 0.044], CHROME, { turn: [90, 0, 0] }),
  ]),
  bin('recycling-station', 'Recycling station', 'canteen school waste sorting paper cans plastic food rubbish bins', [1.198, 0.422, 1.12], { solid: true, tints: [{ name: 'Body', tone: LIGHT_GREY }] }, [
    box([1.18, 0.05, 0.38], [0, 0.025, -0.01], IRON),
    box([1.19, 1.02, 0.37], [0, 0.56, -0.01], GAP),
    box([0.392, 1.02, 0.41], [-0.403, 0.57, -0.005], 't1', { r: 0.006, ...row(3, 0.403) }),
    // each its own colour, and a hole of the shape that goes in it
    ...(['#2f5f9e', '#3c7f4e', '#55595e'] as const).flatMap((tone, i): Shape[] => [
      box([0.392, 0.04, 0.42], [-0.403 + i * 0.403, 1.1, 0], tone, { r: 0.008 }),
      box([0.34, 0.24, 0.006], [-0.403 + i * 0.403, 0.9, 0.2035], tone),
    ]),
    box([0.26, 0.05, 0.006], [-0.403, 0.94, 0.2075], BLACK),
    rod(0.075, 0.008, [0, 0.93, 0.2065], BLACK, { turn: [90, 0, 0] }),
    box([0.24, 0.14, 0.006], [0.403, 0.92, 0.2075], BLACK),
    box([0.2, 0.02, 0.006], [-0.403, 0.825, 0.2075], WHITE, row(3, 0.403)),
    box([0.08, 0.016, 0.014], [-0.403, 0.7, 0.205], STEEL, { r: 0.004, ...row(3, 0.403) }),
  ]),
  plant('office-planter', 'Planter, long, with tall leaves', 'office trough divider snake plant sansevieria green indoor barrier', [1, 0.36, 1.229], { solid: true, tints: [{ name: 'Trough', tone: '#565c60' }], above: plan([
    // the trough, and a star for each plant in it: every leaf by itself would be a scribble
    [[-0.5, -0.18], [0.5, -0.18], [0.5, 0.18], [-0.5, 0.18]],
    [[-0.478, -0.158], [0.478, -0.158], [0.478, 0.158], [-0.478, 0.158]],
    ...[-0.38, -0.19, 0, 0.19, 0.38].map((x): P2[] => [[x - 0.09, 0], [x - 0.024, 0.024], [x, 0.13], [x + 0.024, 0.024], [x + 0.09, 0], [x + 0.024, -0.024], [x, -0.13], [x - 0.024, -0.024]]),
  ]) }, [
    box([0.94, 0.03, 0.3], [0, 0.015, 0], BLACK),
    box([1, 0.56, 0.022], [0, 0.31, 0.169], 't1', { r: 0.004, ...row(2, 0, 0, -0.338) }),
    box([0.022, 0.56, 0.33], [-0.489, 0.31, 0], 't1', { r: 0.004, ...row(2, 0.978) }),
    box([0.96, 0.52, 0.32], [0, 0.28, 0], SOIL),
    // stiff flat leaves, each row of them turned another way
    cut(sword(0.7, 0.085), 0.006, [-0.42, 0.53, -0.07], DEEP_LEAF, { turn: [-3, 12, 0], ...row(6, 0.166) }),
    cut(sword(0.6, 0.085), 0.006, [-0.35, 0.53, -0.01], LEAF, { turn: [4, -38, 0], ...row(5, 0.178) }),
    cut(sword(0.5, 0.08), 0.006, [-0.41, 0.53, 0.05], LEAF, { turn: [8, 30, 0], ...row(5, 0.2) }),
    cut(sword(0.36, 0.07), 0.006, [-0.31, 0.53, 0.09], FERN, { turn: [12, -16, 0], ...row(5, 0.17) }),
  ]),

  // ───────────────────────── What keeps people and things safe ─────────────────────────
  safety('safe', 'Safe', 'shop hotel cash money strongbox steel lock dial heavy', [0.5, 0.53, 0.62], { solid: true, top: true, tints: [{ name: 'Body', tone: '#4b5258' }, { name: 'Door', tone: '#5c646b' }] }, [
    box([0.5, 0.6, 0.46], [0, 0.32, -0.035], 't1', { r: 0.008 }),
    box([0.42, 0.5, 0.03], [0.01, 0.32, 0.206], 't2', { r: 0.006 }),
    rod(0.014, 0.07, [-0.215, 0.48, 0.206], STEEL, row(2, 0, -0.32)),
    rod(0.05, 0.014, [0.06, 0.4, 0.227], STEEL, { turn: [90, 0, 0] }),
    rod(0.034, 0.02, [0.06, 0.4, 0.24], BLACK, { turn: [90, 0, 0] }),
    // the handle is a wheel of three spokes
    rod(0.022, 0.05, [0.06, 0.24, 0.24], CHROME, { turn: [90, 0, 0] }),
    box([0.15, 0.016, 0.014], [0.06, 0.24, 0.255], CHROME, { r: 0.005, turn: [0, 0, 30] }),
    box([0.15, 0.016, 0.016], [0.06, 0.24, 0.255], CHROME, { r: 0.005, turn: [0, 0, 150] }),
    box([0.15, 0.016, 0.018], [0.06, 0.24, 0.255], CHROME, { r: 0.005, turn: [0, 0, 90] }),
    box([0.06, 0.02, 0.06], [-0.2, 0.01, 0.14], BLACK, four(0.4, -0.35)),
  ]),
  safety('key-cabinet', 'Key cabinet', 'wall box keys hooks lock press reception garage', [0.3, 0.1, 0.4], { stands: 'wall', h: 1.35, tints: [{ name: 'Body', tone: LIGHT_GREY }] }, [
    box([0.3, 0.4, 0.074], [0, 0.2, -0.013], 't1', { r: 0.005 }),
    box([0.28, 0.38, 0.012], [0, 0.2, 0.029], 't1', { r: 0.004 }),
    // a key on the door says what is in it
    lathe([[0.022, -0.003], [0.042, -0.003], [0.042, 0.003], [0.022, 0.003], [0.022, -0.003]], CHARCOAL, { at: [0, 0.28, 0.037], turn: [90, 0, 0] }),
    cut([[-0.009, 0.24], [-0.009, 0.1], [0.009, 0.1], [0.04, 0.1], [0.04, 0.12], [0.009, 0.12], [0.009, 0.138], [0.03, 0.138], [0.03, 0.156], [0.009, 0.156], [0.009, 0.24]], 0.006, [0, 0, 0.037], CHARCOAL),
    rod(0.012, 0.02, [0.11, 0.2, 0.04], CHROME, { turn: [90, 0, 0] }),
  ]),
  safety('key-safe', 'Key safe by a door, with buttons', 'code number box outside carer care home holiday let lock wall', [0.08, 0.056, 0.15], { stands: 'wall', h: 1.3 }, [
    box([0.08, 0.15, 0.044], [0, 0.075, -0.007], '#5b6064', { r: 0.008 }),
    box([0.062, 0.1, 0.008], [0, 0.062, 0.018], BLACK, { r: 0.003 }),
    box([0.02, 0.012, 0.006], [-0.014, 0.024, 0.024], LIGHT_GREY, { r: 0.002, ...times(row(2, 0.028), row(5, 0, 0.018)) }),
    box([0.034, 0.018, 0.012], [0, 0.128, 0.02], CHROME, { r: 0.004 }),
  ]),
  safety('first-aid-box', 'First aid box', 'workplace kitchen school green cross plasters bandages medical wall', [0.34, 0.118, 0.26], { stands: 'wall', h: 1.4 }, [
    box([0.34, 0.24, 0.054], [0, 0.12, -0.033], '#2f7f56', { r: 0.012 }),
    box([0.34, 0.24, 0.061], [0, 0.12, 0.0205], '#2f7f56', { r: 0.012 }),
    box([0.13, 0.042, 0.006], [0, 0.12, 0.053], WHITE),
    box([0.042, 0.13, 0.006], [0, 0.12, 0.053], WHITE),
    cut(bent([[-0.05, 0.235], [-0.05, 0.254], [0.05, 0.254], [0.05, 0.235]], 0.012), 0.02, [0, 0, 0], WHITE),
    box([0.03, 0.03, 0.02], [-0.1, 0.205, 0.048], WHITE, { r: 0.004, ...row(2, 0.2) }),
  ]),
  safety('fire-extinguisher', 'Fire extinguisher with its sign', 'foam water co2 powder red bottle wall bracket safety', [0.2, 0.19, 1.05], { stands: 'wall', h: 0.45 }, [
    box([0.05, 0.4, 0.012], [0, 0.28, -0.089], STEEL),
    lathe([[0, 0], [0.074, 0], [0.08, 0.02], [0.08, 0.4], [0.066, 0.46], [0.028, 0.49], [0.022, 0.53], [0, 0.53]], RED, { at: [0, 0, -0.012] }),
    rod(0.082, 0.05, [0, 0.36, -0.012], CREAM),
    lying([...arc(0.084, -36, 36, 3, [0, -0.012]), ...arc(0.079, 36, -36, 3, [0, -0.012])], 0.13, 0.23, CREAM),
    box([0.036, 0.04, 0.05], [0, 0.545, -0.012], BLACK, { r: 0.006 }),
    box([0.02, 0.012, 0.13], [0, 0.578, 0.014], RED, { r: 0.004, turn: [-14, 0, 0] }),
    box([0.02, 0.012, 0.1], [0, 0.55, 0.045], RED, { r: 0.004 }),
    cut(bent([[0.02, 0.545], [0.075, 0.53], [0.09, 0.44], [0.088, 0.2]], 0.018), 0.018, [0, 0, -0.012], BLACK),
    rod(0.014, 0.11, [0.086, 0.15, -0.012], BLACK, { top: 0.009 }),
    // the sign over it: a white bottle and its hose on red
    box([0.2, 0.3, 0.006], [0, 0.9, -0.092], RED),
    box([0.056, 0.13, 0.004], [-0.02, 0.87, -0.0875], WHITE),
    box([0.03, 0.03, 0.004], [-0.02, 0.957, -0.0875], WHITE),
    cut(bent([[-0.01, 0.965], [0.045, 0.965], [0.055, 0.95], [0.055, 0.86]], 0.014), 0.004, [0, 0, -0.0875], WHITE),
  ]),
  safety('fire-point', 'Fire extinguishers, two on a stand', 'foam water co2 red bottles point safety floor', [0.5, 0.26, 1.05], { tints: [{ name: 'Stand', tone: CHROME }] }, [
    box([0.5, 0.05, 0.26], [0, 0.025, 0], 't1', { r: 0.01 }),
    cut(bent([[-0.2, 0.03], [-0.2, 0.85], [-0.17, 0.88], [0.17, 0.88], [0.2, 0.85], [0.2, 0.03]], 0.022), 0.022, [0, 0, -0.1], 't1'),
    box([0.4, 0.17, 0.01], [0, 0.965, -0.1], RED, { r: 0.003 }),
    box([0.3, 0.03, 0.004], [0, 0.965, -0.093], WHITE),
    box([0.02, 0.09, 0.02], [-0.12, 0.88, -0.1], 't1', row(2, 0.24)),
    lathe([[0, 0.05], [0.074, 0.05], [0.08, 0.07], [0.08, 0.45], [0.066, 0.51], [0.028, 0.54], [0.022, 0.58], [0, 0.58]], RED, { at: [-0.115, 0, 0.01] }),
    lathe([[0, 0.05], [0.054, 0.05], [0.058, 0.065], [0.058, 0.5], [0.044, 0.55], [0.022, 0.57], [0, 0.57]], RED, { at: [0.115, 0, 0.01] }),
    rod(0.082, 0.05, [-0.115, 0.4, 0.01], CREAM),
    rod(0.06, 0.05, [0.115, 0.42, 0.01], BLACK),
    box([0.03, 0.045, 0.05], [-0.115, 0.595, 0.01], BLACK, { r: 0.006, ...row(2, 0.23, -0.01) }),
    box([0.02, 0.012, 0.13], [-0.115, 0.624, 0.03], RED, { r: 0.004, turn: [-10, 0, 0], ...row(2, 0.23, -0.01) }),
    // a hose for the foam, and a horn for the gas
    cut(bent([[-0.1, 0.6], [-0.04, 0.585], [-0.026, 0.5], [-0.028, 0.24]], 0.018), 0.018, [0, 0, 0.01], BLACK),
    rod(0.014, 0.13, [0.18, 0.55, 0.02], BLACK, { turn: [0, 0, 60] }),
    rod(0.03, 0.22, [0.206, 0.46, 0.02], BLACK, { top: 0.016 }),
  ]),
  safety('fire-blanket', 'Fire blanket', 'kitchen chip pan cooker red box wall safety', [0.18, 0.054, 0.36], { stands: 'wall', h: 1.35 }, [
    box([0.18, 0.29, 0.046], [0, 0.215, -0.004], RED, { r: 0.008 }),
    box([0.14, 0.1, 0.004], [0, 0.265, 0.0205], WHITE),
    box([0.1, 0.016, 0.004], [0, 0.285, 0.0245], RED, row(2, 0, -0.036)),
    box([0.022, 0.09, 0.006], [-0.04, 0.045, 0.002], BLACK, row(2, 0.08)),
  ]),
  safety('exit-sign', 'Fire exit sign, not lit', 'running man green emergency escape door arrow way out wall', [0.45, 0.012, 0.15], { stands: 'wall', h: 2.1 }, [
    box([0.45, 0.15, 0.006], [0, 0.075, -0.003], '#2f7d4f', { r: 0.002 }),
    // somebody running, a door and an arrow
    rod(0.013, 0.005, [-0.112, 0.124, 0.002], WHITE, { turn: [90, 0, 0] }),
    cut(bent([[-0.125, 0.104], [-0.142, 0.07], [-0.112, 0.045], [-0.122, 0.02]], 0.015), 0.005, [0, 0, 0.002], WHITE),
    cut(bent([[-0.138, 0.068], [-0.164, 0.045], [-0.19, 0.045]], 0.013), 0.005, [0, 0, 0.0025], WHITE),
    cut(bent([[-0.166, 0.082], [-0.148, 0.102], [-0.124, 0.1], [-0.106, 0.08], [-0.09, 0.084]], 0.009), 0.005, [0, 0, 0.003], WHITE),
    cut(bent([[-0.06, 0.018], [-0.06, 0.13], [0.01, 0.13], [0.01, 0.018]], 0.008), 0.005, [0, 0, 0.002], WHITE),
    cut([[0.06, 0.064], [0.13, 0.064], [0.13, 0.036], [0.19, 0.075], [0.13, 0.114], [0.13, 0.086], [0.06, 0.086]], 0.005, [0, 0, 0.002], WHITE),
  ]),
  safety('assembly-point', 'Fire assembly point sign on a post', 'muster evacuation meeting car park outside green people arrows', [0.42, 0.42, 2.2], {}, [
    box([0.42, 0.05, 0.42], [0, 0.025, 0], '#8b8d8c', { r: 0.008 }),
    rod(0.03, 2.13, [0, 1.115, 0], STEEL),
    box([0.42, 0.56, 0.012], [0, 1.92, 0.034], '#2f7d4f', { r: 0.004 }),
    // four people, and an arrow to them from each corner
    ...[-0.06, 0, 0.06].flatMap((x, i): Shape[] => [
      rod(0.018, 0.006, [x, 2.02 - (i % 2) * 0.012, 0.042], WHITE, { turn: [90, 0, 0] }),
      box([0.044, 0.085, 0.006], [x, 1.954 - (i % 2) * 0.012, 0.042], WHITE, { r: 0.002 }),
    ]),
    ...[[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => cut([[0.02, 0], [0.02, 0.05], [0.045, 0.05], [0, 0.09], [-0.045, 0.05], [-0.02, 0.05], [-0.02, 0]], 0.006, [x * 0.155, 1.96 + y * 0.18, 0.041], WHITE, { turn: [0, 0, y > 0 ? 180 - x * 45 : x * 45] })),
    box([0.3, 0.02, 0.006], [0, 1.735, 0.041], WHITE, row(2, 0, -0.036)),
  ]),
  safety('eye-wash', 'Eye wash station', 'first aid bottles workshop laboratory saline green emergency wall', [0.3, 0.099, 0.42], { stands: 'wall', h: 1.2 }, [
    box([0.3, 0.42, 0.012], [0, 0.21, -0.044], '#2f7d4f', { r: 0.004 }),
    lathe([[0, 0], [0.036, 0], [0.036, 0.14], [0.02, 0.16], [0, 0.16]], '#dfe9e4', { at: [-0.075, 0.05, 0.009], ...row(2, 0.15) }),
    lathe([[0, 0], [0.024, 0], [0.034, 0.03], [0, 0.034]], '#5fa57d', { at: [-0.075, 0.205, 0.009], ...row(2, 0.15) }),
    rod(0.04, 0.05, [-0.075, 0.12, 0.009], '#2f7d4f', row(2, 0.15)),
    box([0.29, 0.03, 0.09], [0, 0.04, 0], '#dfe3e2', { r: 0.006 }),
    // an eye, above
    cut([[-0.085, 0.335], [-0.045, 0.368], [0, 0.38], [0.045, 0.368], [0.085, 0.335], [0.045, 0.302], [0, 0.29], [-0.045, 0.302]], 0.006, [0, 0, -0.037], WHITE),
    rod(0.03, 0.006, [0, 0.335, -0.033], '#2f7d4f', { turn: [90, 0, 0] }),
  ]),
  safety('evacuation-chair', 'Evacuation chair', 'stairs emergency rescue disabled refuge yellow folding wall', [0.512, 0.2, 1.098], { stands: 'wall', h: 0.3 }, [
    box([0.45, 0.05, 0.06], [0, 0.98, -0.07], STEEL, row(2, 0, -0.5)),
    // folded up: a frame of tube with its seat slung in it, wheels at the foot, and a grip at the top
    side(bent([[0.02, 0.12], [-0.05, 0.3], [-0.05, 1.06], [0.0, 1.088]], 0.024), 0.024, [-0.22, 0, 0], CHARCOAL, row(2, 0.44)),
    side(bent([[0.06, 0.09], [0.06, 0.62], [-0.05, 0.72]], 0.022), 0.022, [-0.19, 0, 0], STEEL, row(2, 0.38)),
    box([0.43, 0.024, 0.024], [0, 1.086, 0.002], CHARCOAL, { r: 0.006 }),
    side(bent([[-0.02, 0.98], [-0.012, 0.6], [0.05, 0.5], [0.08, 0.2]], 0.014), 0.352, [0, 0, 0], YELLOW),
    box([0.37, 0.05, 0.02], [0, 0.82, -0.008], BLACK, row(2, 0, -0.16)),
    rod(0.08, 0.035, [-0.235, 0.08, 0.02], BLACK, { turn: [0, 0, 90], ...row(2, 0.47) }),
    rod(0.03, 0.04, [-0.236, 0.08, 0.02], LIGHT_GREY, { turn: [0, 0, 90], ...row(2, 0.472) }),
    rod(0.012, 0.46, [0, 0.08, 0.02], STEEL, { turn: [0, 0, 90] }),
  ]),
  safety('wet-floor-sign', 'Wet floor sign', 'caution slippery cleaning yellow folding warning a board', [0.3, 0.322, 0.604], {}, [
    ...[1, -1].map((k) => cut([[-0.15, 0], [-0.1, 0], [-0.08, 0.05], [0.08, 0.05], [0.1, 0], [0.15, 0], [0.11, 0.62], [-0.11, 0.62]], 0.012, [0, 0.001, 0.155 * k], YELLOW, { turn: [-14 * k, 0, 0] })),
    // on both sides a triangle of warning with its mark, and two lines of words
    cut([[-0.08, 0.32], [0.08, 0.32], [0, 0.46]], 0.004, [0, 0.0037, 0.1618], BLACK, { turn: [-14, 0, 0], ...ring(2) }),
    box([0.014, 0.055, 0.004], [0, 0.372, 0.0732], YELLOW, { turn: [-14, 0, 0], ...ring(2) }),
    box([0.15, 0.03, 0.004], [0, 0.251, 0.1], BLACK, { turn: [-14, 0, 0], ...times(row(2, 0, -0.0533, 0.0133), ring(2)) }),
  ]),
  desk('lectern', 'Lectern', 'speaker stand podium pulpit reading conference school church hall', [0.6, 0.499, 1.211], { tints: [{ name: 'Wood', tone: OAK }], above: plan([oblong(0, 0, 0.6, 0.499), oblong(-0.105, 0.01, 0.21, 0.27), oblong(0.105, 0.01, 0.21, 0.27), oblong(0, -0.232, 0.56, 0.02)]) }, [
    box([0.56, 0.04, 0.48], [0, 0.02, 0], 't1', { r: 0.006 }),
    cut([[-0.2, 0.04], [0.2, 0.04], [0.26, 1.145], [-0.26, 1.145]], 0.024, [0, 0, 0.14], 't1'),
    side([[-0.17, 0.04], [0.13, 0.04], [0.13, 1.14], [-0.2, 0.99]], 0.022, [-0.19, 0, 0], 't1', row(2, 0.38)),
    box([0.6, 0.024, 0.54], [0, 1.092, 0], 't1', { r: 0.005, turn: [-24, 0, 0] }),
    box([0.56, 0.022, 0.018], [0, 1.008, -0.236], 't1', { turn: [-24, 0, 0] }),
    box([0.37, 0.02, 0.26], [0, 0.6, -0.02], 't1'),
    box([0.42, 0.005, 0.297], [0, 1.113, 0.01], WHITE, { turn: [-24, 0, 0] }),
  ]),
  trolley('post-trolley', 'Post trolley', 'office mail room letters parcels wire baskets wheels', [0.906, 0.52, 1.013], { tints: [{ name: 'Frame', tone: '#5a7389' }] }, [
    cut(bent([[-0.44, 0.14], [-0.44, 1.0], [-0.36, 1.0]], 0.026), 0.026, [0, 0, 0.21], 't1', row(2, 0, 0, -0.42)),
    box([0.026, 0.72, 0.026], [0.44, 0.49, 0.21], 't1', row(2, 0, 0, -0.42)),
    box([0.026, 0.026, 0.42], [-0.37, 1.0, 0], 't1'),
    // two baskets: their floors, rims and bars
    box([0.88, 0.014, 0.44], [0, 0.17, 0], STEEL, row(2, 0, 0.42)),
    lying(bent([[-0.44, -0.214], [-0.44, 0.223], [0.44, 0.223], [0.44, -0.223], [-0.447, -0.223]], 0.014), 0.014, 0.4, STEEL, row(2, 0, 0.42)),
    box([0.008, 0.23, 0.008], [-0.22, 0.285, 0.223], STEEL, times(row(3, 0.22), row(2, 0, 0, -0.446), row(2, 0, 0.42))),
    box([0.3, 0.18, 0.26], [-0.24, 0.268, 0], '#b98f5e', { r: 0.003 }),
    box([0.24, 0.12, 0.3], [0.18, 0.238, 0.02], '#c7a06d', { r: 0.003, turn: [0, 12, 0] }),
    box([0.62, 0.11, 0.24], [-0.06, 0.652, 0], WHITE, { r: 0.003 }),
    box([0.1, 0.13, 0.24], [0.33, 0.662, 0], CREAM, { r: 0.003 }),
    castors(0.4, 0.2, 0.06),
    box([0.04, 0.06, 0.04], [-0.4, 0.138, 0.19], IRON, four(0.8, -0.38)),
  ]),

  // ───────────────────────── And what else there is about an office ─────────────────────────
  sofa('sofa-high-back', 'Sofa with a high back', 'office breakout quiet acoustic privacy booth two seats meeting', [1.6, 0.82, 1.38], { tints: [COVER, { name: 'Seat', tone: '#8d9aa8' }] }, [
    rod(0.018, 0.14, [-0.7, 0.07, 0.3], OAK, { top: 0.024, ...four(1.4, -0.6) }),
    box([1.6, 1.24, 0.09], [0, 0.76, -0.365], 't1', { r: 0.03 }),
    box([0.09, 1.24, 0.82], [-0.755, 0.76, 0], 't1', { r: 0.03, ...row(2, 1.51) }),
    box([1.44, 0.18, 0.72], [0, 0.22, 0.03], 't1', { r: 0.02 }),
    box([0.7, 0.14, 0.62], [-0.354, 0.38, 0.09], 't2', { r: 0.035, ...row(2, 0.708) }),
    box([0.7, 0.4, 0.14], [-0.354, 0.62, -0.25], 't2', { r: 0.04, turn: [-7, 0, 0], ...row(2, 0.708) }),
  ]),
  drawers('plan-chest', 'Plan chest', 'drawings maps architect artist paper drawers wide flat a1', [1.02, 0.77, 0.9], { solid: true, top: true, above: fronted(1.02, 0.77), tints: [{ name: 'Wood', tone: OAK }] }, [
    box([0.94, 0.08, 0.68], [0, 0.04, 0], DARK_WOOD),
    ...carcass(1, 0.75, 0.874, 0.08, [0.015, 0.03]),
    box([1.02, 0.03, 0.77], [0, 0.885, 0], 't1', { r: 0.005 }),
    box([0.966, 0.103, 0.014], [0, 0.156, 0.353], 't1', { r: 0.004, ...row(7, 0, 0.1085) }),
    box([0.09, 0.024, 0.014], [-0.3, 0.156, 0.366], BRASS, { r: 0.005, ...times(row(2, 0.6), row(7, 0, 0.1085)) }),
  ]),
  store('archive-boxes', 'Archive boxes, a stack', 'office cardboard files records paper removal store', [0.82, 0.39, 0.84], {}, [
    box([0.39, 0.25, 0.37], [-0.205, 0.125, 0], '#c0966a', { r: 0.003, ...times(row(2, 0.41), row(3, 0, 0.28)) }),
    box([0.41, 0.05, 0.39], [-0.205, 0.255, 0], '#cda67b', { r: 0.003, ...times(row(2, 0.41), row(3, 0, 0.28)) }),
    box([0.1, 0.03, 0.006], [-0.205, 0.17, 0.186], DARK_WOOD, times(row(2, 0.41), row(3, 0, 0.28))),
    box([0.16, 0.06, 0.005], [-0.205, 0.09, 0.1865], WHITE, times(row(2, 0.41), row(3, 0, 0.28))),
  ]),
  shelves('file-shelves', 'Office shelves with box files', 'office bookcase lever arch folders records paper', [1, 0.36, 1.8], { solid: true, above: shelved(1, 0.36), tints: [{ name: 'Shelves', tone: '#d9cbb0' }, { name: 'Back', tone: '#c4b596' }] }, [
    box([0.022, 1.8, 0.36], [-0.489, 0.9, 0], 't1', { r: 0.002, ...row(2, 0.978) }),
    box([0.96, 0.022, 0.35], [0, 0.071, 0], 't1', row(6, 0, 0.343)),
    box([0.96, 1.72, 0.01], [0, 0.94, -0.174], 't2'),
    box([0.96, 0.06, 0.02], [0, 0.03, 0.15], 't1'),
    ...([['#3d4f63', -0.44, 0], ['#8c4a3f', 0.04, 1], ['#3d4f63', -0.3, 2], ['#4d6a5b', -0.44, 3], ['#2f3134', 0.06, 4]] as const).map(([tone, x, k]) => box([0.07, 0.31, 0.27], [x + 0.03, 0.237 + k * 0.343, -0.02], tone, { r: 0.004, ...row(4, 0.079) })),
    box([0.046, 0.1, 0.006], [-0.41, 1.309, 0.115], WHITE, row(4, 0.079)),
    box([0.3, 0.2, 0.26], [0.27, 0.183, 0], '#c0966a', { r: 0.003 }),
    box([0.26, 0.09, 0.24], [-0.28, 0.471, 0], '#e8e4da', { r: 0.003, ...row(2, 0.52, 1.029) }),
  ]),
  store('letter-trays', 'Letter trays, three high', 'in and out desk paper post a4 office filing', [0.26, 0.34, 0.22], { stands: 'top', tints: [{ name: 'Trays', tone: '#4a4e52' }] }, [
    box([0.26, 0.006, 0.34], [0, 0.003, 0], 't1', row(3, 0, 0.085)),
    box([0.006, 0.05, 0.34], [-0.127, 0.025, 0], 't1', times(row(2, 0.254), row(3, 0, 0.085))),
    box([0.25, 0.05, 0.006], [0, 0.025, -0.167], 't1', row(3, 0, 0.085)),
    box([0.014, 0.04, 0.05], [-0.123, 0.066, 0], 't1', times(row(2, 0.246), row(2, 0, 0.085))),
    box([0.21, 0.02, 0.297], [0, 0.016, 0.01], WHITE, row(2, 0, 0.17)),
    box([0.21, 0.008, 0.297], [0.004, 0.095, 0.012], CREAM, { turn: [0, 2, 0] }),
  ]),
]
