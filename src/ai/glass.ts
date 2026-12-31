// A conservatory as the AI says it: which of the four it is, how big, what it stands on, its roof, its doors and the colour of its frames.
// All of it is read loosely, as the rest of what it says is, and what cannot be made out is left as it was or as one usually is.

import type { Conservatory } from '../model/conservatory'
import { colourSaid } from './doors'

/** As much as was said of one. */
export type GlassSaid = Partial<Conservatory>

const words = (x: unknown): string => (typeof x === 'string' ? x.trim().toLowerCase() : '')
const first = <T>(x: unknown, of: [RegExp, T][]): T | undefined => (words(x) ? of.find(([re]) => re.test(words(x)))?.[1] : undefined)

const STYLES: [RegExp, Conservatory['style']][] = [
  [/lean|mono|mediterr|single slope/, 'leanto'],
  [/victor/, 'victorian'],
  [/gabl|apex|pitched/, 'gable'],
  [/edward|georg|square|hip/, 'edwardian'],
]
const ROOFS: [RegExp, Conservatory['roof']][] = [
  [/poly|plastic/, 'poly'],
  [/solid|til|slate|insulat/, 'solid'],
  [/glass|glaz|clear/, 'glass'],
]
const DOORS: [RegExp, Conservatory['doors']][] = [
  [/^(none|no|no doors?)$/, 'none'],
  [/fold/, 'bifold'],
  [/slid|patio/, 'sliding'],
  [/french|double|pair/, 'french'],
  [/single|one|door/, 'single'],
]
const NONE = /^(none|no|off|false|brick|solid|remove)$/

/** A length in metres, whether or not it was said in millimetres. */
function metres(x: unknown, least: number, most: number): number | undefined {
  const [, n, unit] = /^\s*(\d+(?:\.\d+)?)\s*(mm|m|metres?)?\s*$/i.exec(typeof x === 'number' ? String(x) : words(x)) ?? []
  if (n === undefined) return undefined
  const m = unit === 'mm' || (!unit && Number(n) >= 100) ? Number(n) / 1000 : Number(n)
  return m >= least && m <= most ? Math.round(m * 1000) / 1000 : undefined
}

/** All that was said of how one is to be. */
export function glassSaid(x: Record<string, unknown>): GlassSaid {
  const low = x.low_wall ?? x.dwarf
  const [style, roof, doors, colour] = [first(x.style, STYLES), first(x.roof, ROOFS), x.doors === false ? ('none' as const) : first(x.doors, DOORS), colourSaid(x.colour ?? x.color)]
  const [width, depth, top] = [metres(x.width, 0.5, 40), metres(x.depth, 0.5, 30), metres(x.top ?? x.glass_height, 1, 6)]
  const dwarf = low === false || NONE.test(words(low)) ? 0 : metres(low, 0, 1.5)
  return {
    ...(style && { style }),
    ...(width && { width }),
    ...(depth && { depth }),
    ...(dwarf !== undefined && { dwarf }),
    ...(top && { top }),
    ...(roof && { roof }),
    ...(doors && { doors }),
    ...(colour && { colour }),
  }
}

/** What a room that is there is to be made into: a conservatory of some sort, or false for one that is to have its brick walls back. Nothing, for what says neither. */
export function glassAsked(x: unknown): GlassSaid | false | undefined {
  if (x === false || NONE.test(words(x))) return false
  if (x === true || /^(yes|true|glass)$/.test(words(x))) return {}
  if (typeof x === 'string') return first(x, STYLES) ? { style: first(x, STYLES) } : undefined
  return x && typeof x === 'object' && !Array.isArray(x) ? glassSaid(x as Record<string, unknown>) : undefined
}
