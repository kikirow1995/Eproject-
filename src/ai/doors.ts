// Doors and windows as the AI says them: the sort that one is, by its name in the app or in anybody's words for it, its colour, how far
// open it stands, and whatever else there is to be said of how one is made. All of it is read loosely, as the rest of what it says is,
// and what cannot be made out is left as it was.

import { colour } from '../model/fields'
import { howOpen, openingName, PAINTS, STYLE, STYLES } from '../model/openstyles'
import { riseOf } from '../geom/arch'
import { archOver } from '../model/setin'
import type { ArchShape, Level, Opening, OpeningStyle } from '../model/types'

type Of = 'door' | 'window'

/** What each is called by those who have not got the app's name for it. The first that fits is the one: a roller door on a garage is a roller door. */
const WORDS: Record<Of, [RegExp, OpeningStyle][]> = {
  door: [
    [/up\W*(and|&|n|'n')?\W*over/, 'upover'],
    [/roller|shutter|roll.?up/, 'roller'],
    [/section/, 'sectional'],
    [/side\W*hung/, 'sidehung'],
    [/fold/, 'bifold'],
    [/slid|patio/, 'sliding'],
    [/french/, 'french'],
    [/stable/, 'stable'],
    [/half|part/, 'half'],
    [/shop/, 'shopdoor'],
    [/steel|metal/, 'steel'],
    [/glaz|glass/, 'glazed'],
    [/panel/, 'panel'],
    [/flush/, 'flush'],
    [/garage/, 'upover'],
  ],
  window: [
    [/bow/, 'bow'],
    [/bay/, 'bay'],
    [/sash/, 'sash'],
    [/tilt|turn/, 'tilt'],
    [/louv/, 'louvre'],
    [/shop|display/, 'shopfront'],
    [/fixed|picture/, 'fixed'],
    [/casement/, 'casement'],
  ],
}

/** The sort of door or window that is meant by these words, 'plain' where they ask for none, and nothing where they are the name of no sort. */
export function styleIn(words: unknown, of: Of): OpeningStyle | 'plain' | undefined {
  if (typeof words !== 'string' || !words.trim()) return undefined
  const said = words.trim().toLowerCase()
  if (/^(plain|none|no style|standard|usual|normal|ordinary)$/.test(said)) return 'plain'
  return STYLES.find((s) => s.of === of && s.id === said)?.id ?? WORDS[of].find(([re]) => re.test(said))?.[1]
}

/** How one is to be made, as far as anybody has said. */
export interface Look {
  style?: OpeningStyle
  colour?: string
  open?: number
  panels?: number
  bars?: number
  frosted?: true
  /** How far a bay stands out. */
  out?: number
}

const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(x) ? Number(x) : undefined)
/** A colour by its number, or by the name that it is sold under. */
export const colourSaid = (x: unknown): string | undefined => colour(x) ?? PAINTS.find((p) => typeof x === 'string' && p.label.toLowerCase() === x.trim().toLowerCase())?.hex
/** How far open: 0 is shut and 1 is as far as it goes. */
export function openSaid(x: unknown): number | undefined {
  const n = typeof x === 'boolean' ? Number(x) : num(x)
  if (n !== undefined) return n >= 0 && n <= 1 ? n : undefined
  const said = typeof x === 'string' ? x.trim().toLowerCase() : ''
  return /^(shut|closed|no|false)$/.test(said) ? 0 : /half|ajar/.test(said) ? 0.5 : /^(open|yes|true)$/.test(said) ? 1 : undefined
}

/** The shape of the top of an opening, and how high the arch of it is where that was said. */
export interface ArchSaid {
  as: ArchShape | 'square'
  rise?: number
}
export function archSaid(x: unknown, rise?: unknown): ArchSaid | undefined {
  const of = x && typeof x === 'object' ? (x as Record<string, unknown>) : { as: x, rise }
  const said = typeof of.as === 'boolean' ? (of.as ? 'round' : 'square') : String(of.as ?? of.shape ?? '').trim().toLowerCase()
  if (!said) return undefined
  const as = /^(none|no|square|flat|off|straight)/.test(said) ? 'square' : /point|gothic|lancet/.test(said) ? 'pointed' : /low|shallow|segment|slight/.test(said) ? 'low' : /round|semi|half|full|yes|true|^arch/.test(said) ? 'round' : undefined
  const high = num(of.rise ?? rise)
  return as && { as, ...(high && high > 0 ? { rise: high } : {}) }
}
/** Arch the top of one that is in its wall, or square it off. */
export function archIt(l: Level, o: Opening, { as, rise }: ArchSaid) {
  if (o.arch?.as !== as) archOver(l, o, as)
  if (rise && o.arch) o.arch.rise = Math.max(0.03, Math.min(rise, o.height - 0.05))
}

/** All that was said of how a door or a window is made. */
export function lookSaid(x: Record<string, unknown>, of: Of): Look {
  const style = styleIn(x.style, of)
  const [panels, bars, open] = [num(x.panels), num(x.bars), of === 'door' ? openSaid(x.open) : undefined]
  const paint = colourSaid(x.colour ?? x.color)
  return {
    ...(style && style !== 'plain' && { style }),
    ...(paint && { colour: paint }),
    ...(open !== undefined && { open }),
    ...(panels !== undefined && panels >= 1 && panels <= 8 && { panels: Math.round(panels) }),
    ...(bars !== undefined && bars >= 1 && bars <= 6 && { bars: Math.round(bars) }),
    ...(num(x.out) !== undefined && num(x.out)! >= 0.1 && num(x.out)! <= 1.5 && { out: num(x.out) }),
    ...(x.frosted === true || /^(yes|true)$/i.test(String(x.frosted)) ? { frosted: true as const } : {}),
  }
}

/** Wider than this, a garage door is one for two cars, and is made in sections as a rule. */
const TWO_CARS = 2.75
/** Wider than this, glazed doors out to a garden slide: nobody hangs a pair of doors that wide. */
const TWO_LEAVES = 2.05
/** The sort that a door is which was only said to be a garage door, or a patio door, by how wide it is to be. */
export const garageDoor = (width = 0): OpeningStyle => (width > TWO_CARS ? 'sectional' : 'upover')
export const patioDoor = (width = 0): OpeningStyle => (width > TWO_LEAVES ? 'sliding' : 'french')

/** What is told of how one is made and how it stands, after where it is and its size. Nothing, of a plain one that is as they all are. */
export function lookOf(o: Opening): string {
  const styled = o.style && STYLE[o.style]?.of === o.kind
  const parts = [
    styled ? `${openingName(o).toLowerCase()} (style ${o.style})` : '',
    o.kind === 'door' && o.open !== undefined ? (howOpen(o) ? (howOpen(o) < 1 ? `open ${Math.round(howOpen(o) * 100)}%` : 'open') : 'shut') : '',
    o.arch ? `arch ${o.arch.as} (rise ${Math.round(riseOf(o) * 100) / 100})` : '',
    o.out ? `out ${o.out}` : '',
    o.kind !== 'gap' && typeof o.panels === 'number' ? `${o.panels} ${o.kind === 'window' ? 'lights' : o.style === 'sliding' ? 'panels' : 'leaves'}` : '',
    o.kind !== 'gap' && colour(o.colour) ? `colour ${colour(o.colour)}` : '',
    o.kind !== 'gap' && o.frosted ? 'frosted' : '',
    // by the names that change has for them, so that it is known what turns one round again
    o.kind === 'door' && o.hinge === 'other' ? 'hung_other_side' : '',
    o.kind === 'door' && o.swing === 'other' ? 'opens_other_way' : '',
  ].filter(Boolean)
  return parts.length ? `, ${parts.join(', ')}` : ''
}
