// The sorts of door and window there are: what each is called, how big it is as a rule, how it opens and what of it can be walked through.
// The plan, a wall square on, 3D, the menus and the library all go by this, so that a door is the same door in all of them.

import { dividedIn, LEAF, PAIR } from '../geom/doors'
import type { DoorStyle, Opening, OpeningStyle, Vec2, WindowStyle } from './types'

// How much of a doorway can be walked through is in geom/doors.ts, since the walls of every job are worked out by it before there is anything to be seen
export { FOLDED, howOpen, JAMB, slides, wayThrough } from '../geom/doors'

export interface Style {
  id: OpeningStyle
  label: string
  of: 'door' | 'window'
  /** The size that one starts at, metres. */
  w: number
  h: number
  sill: number
  /** It starts shut, and is a garage door: nobody walks out by it. */
  shut?: true
  /** Glass for the most part: what is behind it is seen through it. */
  glass: boolean
  moves: 'swing' | 'slide' | 'fold' | 'up' | 'none'
  /** Leaves of a door. Not said: one, or a pair where it is wide enough for two. */
  panels?: number
  /** How far it stands out from the wall, metres. */
  out?: number
  /** How wide each leaf of it, or each light, is as a rule, metres, and the fewest that there are. */
  each?: number
  least?: number
}

export const STYLES: Style[] = [
  { id: 'panel', label: 'Panelled door', of: 'door', w: 0.838, h: 1.981, sill: 0, glass: false, moves: 'swing' },
  { id: 'flush', label: 'Flush door', of: 'door', w: 0.838, h: 1.981, sill: 0, glass: false, moves: 'swing' },
  { id: 'half', label: 'Half-glazed door', of: 'door', w: 0.838, h: 1.981, sill: 0, glass: false, moves: 'swing' },
  { id: 'glazed', label: 'Glazed door', of: 'door', w: 0.838, h: 1.981, sill: 0, glass: true, moves: 'swing' },
  { id: 'french', label: 'French doors', of: 'door', w: 1.5, h: 2.1, sill: 0, glass: true, moves: 'swing', panels: 2 },
  { id: 'stable', label: 'Stable door', of: 'door', w: 0.838, h: 1.981, sill: 0, glass: false, moves: 'swing' },
  { id: 'bifold', label: 'Bi-fold doors', of: 'door', w: 3, h: 2.1, sill: 0, glass: true, moves: 'fold', panels: 4, each: LEAF.bifold, least: 2 },
  { id: 'sliding', label: 'Sliding doors', of: 'door', w: 2.4, h: 2.1, sill: 0, glass: true, moves: 'slide', panels: 2, each: LEAF.sliding, least: 2 },
  { id: 'steel', label: 'Steel door', of: 'door', w: 1, h: 2.1, sill: 0, glass: false, moves: 'swing' },
  { id: 'shopdoor', label: 'Shop door', of: 'door', w: 0.95, h: 2.1, sill: 0, glass: true, moves: 'swing' },
  { id: 'roller', label: 'Roller shutter', of: 'door', w: 2.438, h: 2.134, sill: 0, shut: true, glass: false, moves: 'up' },
  { id: 'upover', label: 'Up-and-over garage door', of: 'door', w: 2.134, h: 2.134, sill: 0, shut: true, glass: false, moves: 'up' },
  { id: 'sectional', label: 'Sectional garage door', of: 'door', w: 2.438, h: 2.134, sill: 0, shut: true, glass: false, moves: 'up' },
  { id: 'sidehung', label: 'Side-hung garage doors', of: 'door', w: 2.134, h: 2.134, sill: 0, shut: true, glass: false, moves: 'swing', panels: 2 },
  { id: 'casement', label: 'Casement window', of: 'window', w: 1.2, h: 1.2, sill: 0.9, glass: true, moves: 'swing', each: 0.65 },
  { id: 'sash', label: 'Sash window', of: 'window', w: 0.9, h: 1.4, sill: 0.7, glass: true, moves: 'slide', each: 1 },
  { id: 'fixed', label: 'Fixed window', of: 'window', w: 1.2, h: 1.2, sill: 0.9, glass: true, moves: 'none', each: 1.3 },
  { id: 'tilt', label: 'Tilt and turn window', of: 'window', w: 0.9, h: 1.2, sill: 0.9, glass: true, moves: 'swing', each: 0.9 },
  { id: 'louvre', label: 'Louvre window', of: 'window', w: 0.6, h: 0.9, sill: 1.2, glass: true, moves: 'swing', each: 0.8 },
  { id: 'shopfront', label: 'Shop window', of: 'window', w: 3, h: 2.5, sill: 0.4, glass: true, moves: 'none', each: 1.2 },
  { id: 'bay', label: 'Bay window', of: 'window', w: 2.4, h: 1.5, sill: 0.6, glass: true, moves: 'swing', out: 0.6, each: 0.65 },
  { id: 'bow', label: 'Bow window', of: 'window', w: 2.4, h: 1.5, sill: 0.6, glass: true, moves: 'swing', out: 0.4, each: 0.5, least: 3 },
]
export const STYLE = Object.fromEntries(STYLES.map((s) => [s.id, s])) as Record<OpeningStyle, Style>
/** What one is called: by its sort where it has been given one, and as what it is where it has not. */
export const openingName = (o: Pick<Opening, 'kind' | 'style'>): string => (o.style && STYLE[o.style]?.of === o.kind ? STYLE[o.style].label : o.kind === 'door' ? 'Door' : o.kind === 'window' ? 'Window' : 'Archway')
/** Whether it is a garage door or a shutter: a way in for a car or a delivery, and not the door that people come to. */
export const isGarageDoor = (o: Pick<Opening, 'kind' | 'style'>): boolean => o.kind === 'door' && !!o.style && !!STYLE[o.style]?.shut

/** Whether what hangs in it swings out into the room or away from it: every door does that nobody has said anything of. */
export const swings = (o: Pick<Opening, 'kind' | 'style'>): boolean => o.kind === 'door' && (o.style && STYLE[o.style]?.of === 'door' ? STYLE[o.style].moves === 'swing' : true)

export interface Size {
  label: string
  w: number
  h: number
  sill: number
  panels?: number
  /** It goes from the floor right up to the ceiling, however high that is, and is as wide as it would have been. */
  full?: true
}
const size = (label: string, w: number, h: number, sill = 0, panels?: number): Size => ({ label, w, h, sill, ...(panels ? { panels } : {}) })
const SINGLE = [size('Usual', 0.838, 1.981), size('Narrow', 0.762, 1.981), size('Wide', 0.926, 2.04)]
/** Garage doors are sold by the foot: 7, 7 and a half, 8 and 14 of them across, and 7 or 6 and a half up. */
const GARAGE = ([['7 ft', 2.134], ['7 ft 6', 2.286], ['8 ft', 2.438], ['Double, 14 ft', 4.267]] as const).flatMap(([label, w]) => [size(label, w, 2.134), size(`${label}, low`, w, 1.981)])
/** What nobody ought to need the height of the room for: a shutter that opens the whole of the wall over it. */
const FULL: Size = { label: 'Floor to ceiling', w: 2.438, h: Infinity, sill: 0, full: true }
const MORE: Partial<Record<OpeningStyle, Size[]>> = {
  panel: SINGLE,
  flush: SINGLE,
  half: SINGLE,
  glazed: SINGLE,
  stable: SINGLE,
  french: [size('Usual', 1.5, 2.1, 0, 2), size('Wide', 1.8, 2.1, 0, 2)],
  bifold: [size('3 leaves', 2.4, 2.1, 0, 3), size('4 leaves', 3, 2.1, 0, 4), size('5 leaves', 4, 2.1, 0, 5), size('6 leaves', 5, 2.1, 0, 6)],
  sliding: [size('2 panels', 2.4, 2.1, 0, 2), size('3 panels', 3.6, 2.1, 0, 3), size('4 panels', 4.8, 2.1, 0, 4)],
  steel: [size('Single', 1, 2.1), size('Pair', 1.8, 2.1), size('Loading door', 3, 3)],
  shopdoor: [size('Single', 0.95, 2.1), size('Pair', 1.8, 2.1)],
  roller: [FULL, ...GARAGE, size('Loading door', 3.6, 3.6)],
  upover: GARAGE,
  sectional: GARAGE,
  sidehung: GARAGE.map((x) => ({ ...x, panels: 2 })),
  casement: [size('Usual', 1.2, 1.2, 0.9), size('Small', 0.6, 0.9, 1.2), size('Wide', 1.8, 1.2, 0.9)],
}
/** The sizes that a sort of door or window is had in as a rule. The one it starts at is among them, or is all there is. None, for a sort that this copy of the app has not heard of. */
export function sizesOf(id: OpeningStyle): Size[] {
  const s = STYLES.find((x) => x.id === id)
  return s ? (MORE[s.id] ?? [size('Usual', s.w, s.h, s.sill, s.panels)]) : []
}

/** The colours that doors and frames are sold in most. */
export const PAINTS: { label: string; hex: string }[] = [
  { label: 'White', hex: '#f3f3f0' },
  { label: 'Cream', hex: '#ece2c9' },
  { label: 'Light grey', hex: '#9aa2a8' },
  { label: 'Anthracite', hex: '#383e42' },
  { label: 'Black', hex: '#1d1e20' },
  { label: 'Blue', hex: '#2c4a6e' },
  { label: 'Pale green', hex: '#a2b29a' },
  { label: 'Dark green', hex: '#2c463a' },
  { label: 'Red', hex: '#8c2f2b' },
  { label: 'Golden oak', hex: '#a9733c' },
  { label: 'Rosewood', hex: '#5a3024' },
]

/** No opening is less high than this, metres. */
const LOW = 0.3
/**
 * What is written on a door or a window that is put in as one of a sort: as a plain door, for a sort that this copy of the app has not heard
 * of. `high`: how high the ceiling is there, metres, since nothing is put in taller than there is the height for; under one so low that
 * nothing would be left of it, it is put lower down.
 */
export function asStyle(id: OpeningStyle, high = Infinity): Pick<Opening, 'width' | 'height' | 'sill' | 'style' | 'panels' | 'out' | 'open'> {
  const s = STYLES.find((x) => x.id === id) ?? STYLE.panel
  const mm = (n: number) => Math.round(n * 1000) / 1000
  const sill = mm(Math.max(0, Math.min(s.sill, high - 0.05 - LOW)))
  return { style: s.id, width: s.w, height: mm(Math.max(LOW, Math.min(s.h, high - 0.05 - sill))), sill, ...(s.panels ? { panels: s.panels } : {}), ...(s.out ? { out: s.out } : {}), ...(s.shut ? { open: 0 } : {}) }
}

/** The fewest leaves that a door of its style can have, or lights a window, and the most. */
export function lightsRange(o: Pick<Opening, 'kind' | 'style'>): [least: number, most: number] {
  const s = o.style && STYLE[o.style]?.of === o.kind ? STYLE[o.style] : o.kind === 'window' ? STYLE.casement : undefined
  return [s?.least ?? 1, s?.moves === 'swing' && s.of === 'door' ? 2 : s?.moves === 'up' ? 1 : 8]
}
/** How many leaves a door has, or lights a window: as many as were asked for, or as something that wide is usually divided into. */
export function lightsOf(o: Pick<Opening, 'kind' | 'style' | 'width' | 'panels'>): number {
  const s = o.style && STYLE[o.style]?.of === o.kind ? STYLE[o.style] : o.kind === 'window' ? STYLE.casement : undefined
  const [least, most] = lightsRange(o)
  return dividedIn(o, s?.each ?? (o.width > PAIR ? o.width / 2 : o.width), least, most)
}

/** Glazing bars, laid out so that the panes between them come as near to square as they can: how many stand up, and how many go across. */
export function barsIn(bars: number | undefined, width: number, height: number): [upright: number, across: number] {
  const n = typeof bars === 'number' && bars >= 1 ? Math.min(6, Math.round(bars)) : 0
  let best: [number, number] = [0, n]
  let least = Infinity
  for (let up = 0; up <= n; up++) {
    const off = Math.abs(Math.log(((n - up + 1) * width) / ((up + 1) * height)))
    if (off < least - 1e-9) [best, least] = [[up, n - up], off]
  }
  return best
}

/**
 * The way round a bay or a bow, seen from above: from one end of the opening to the other, x along the wall from its middle and y out from
 * the face of it. Nothing, for a window that stays in its wall.
 */
export function roundOf(o: Pick<Opening, 'kind' | 'style' | 'width' | 'panels' | 'out'>): Vec2[] {
  if (o.kind !== 'window' || (o.style !== 'bay' && o.style !== 'bow')) return []
  const w = o.width / 2
  const far = typeof o.out === 'number' && o.out > 0 ? o.out : STYLE[o.style].out!
  const out = Math.max(0.1, Math.min(1.5, far, w * 0.9))
  if (o.style === 'bay') {
    // its sides go out at 45 degrees where there is the width for that
    const c = Math.min(out, w * 0.62)
    return [{ x: -w, y: 0 }, { x: -w + c, y: out }, { x: w - c, y: out }, { x: w, y: 0 }]
  }
  const n = lightsOf(o)
  const r = (w * w + out * out) / (2 * out)
  const half = Math.asin(Math.min(1, w / r))
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = -half + (2 * half * i) / n
    return { x: i === 0 ? -w : i === n ? w : r * Math.sin(a), y: i === 0 || i === n ? 0 : r * Math.cos(a) - (r - out) }
  })
}

/** Where a door or a window is, as far as what it looks like goes by that. */
export interface Where {
  /** It is between indoors and out of doors. */
  outside: boolean
  /** It is the front door of the building. */
  front?: boolean
  /** How high the ceiling is there, metres: a doorway goes no higher. */
  high?: number
}
/** Taller or wider than this, a door is there for goods and not for people. */
const TALL = 2.35
const BROAD = 2.6
/**
 * The sort that a door or a window is: the one it was given, or else the one that a plain one has always been drawn as, by its size and
 * where it is. An archway is none.
 */
export function styleOf(o: Opening, { outside, front, high = Infinity }: Where): OpeningStyle | undefined {
  if (o.kind === 'gap') return undefined
  // one that was a window and is now a door has nothing of the window about it
  if (o.style && STYLE[o.style]?.of === o.kind) return o.style
  if (o.kind === 'window') return 'casement' satisfies WindowStyle
  const big = Math.min(high - 0.02, o.sill + o.height) > TALL || o.width > BROAD
  const plain: DoorStyle = big ? 'steel' : outside && o.width > PAIR ? 'french' : outside && !front ? 'half' : 'panel'
  return plain
}

