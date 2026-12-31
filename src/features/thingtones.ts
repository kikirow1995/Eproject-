// What colours a part of a thing can be had in. A thing says which of its parts can be chosen, what each is called and what it comes as:
// what else there is goes by that. A table is offered woods, a sofa cloth, and a handle metals.

import * as T from '../model/shelf/tones'

export type Tone = [name: string, tone: string]

const WOODS: Tone[] = [['Birch', T.BIRCH], ['Pine', T.PINE], ['Oak', T.OAK], ['Teak', T.TEAK], ['Walnut', T.WALNUT], ['Dark wood', T.DARK_WOOD], ['White', T.WHITE], ['Cream', T.CREAM], ['Grey', T.GREY_PAINT], ['Dark green', T.DEEP_GREEN], ['Navy', T.NAVY_PAINT], ['Black', T.BLACK]]
const METALS: Tone[] = [['Chrome', T.CHROME], ['Stainless steel', T.STAINLESS], ['Steel', T.STEEL], ['Brass', T.BRASS], ['Copper', T.COPPER], ['Charcoal', T.CHARCOAL], ['Black', T.BLACK], ['White', T.WHITE], ['Oak', T.OAK], ['Walnut', T.WALNUT]]
const CLOTH: Tone[] = [['Linen', T.LINEN], ['Oatmeal', T.OATMEAL], ['Stone', T.STONE], ['Grey', T.GREY], ['Charcoal', T.CHARCOAL], ['Black', T.BLACK], ['Navy', T.NAVY], ['Teal', T.TEAL], ['Sage', T.SAGE], ['Mustard', T.MUSTARD], ['Rust', T.RUST], ['Blush', T.BLUSH], ['Red', T.RED], ['Tan', T.TAN]]
const PAINT: Tone[] = [['White', T.WHITE], ['Cream', T.CREAM], ['Light grey', T.LIGHT_GREY], ['Grey', T.GREY], ['Charcoal', T.CHARCOAL], ['Black', T.BLACK], ['Sage', T.SAGE], ['Dark green', T.DEEP_GREEN], ['Navy', T.NAVY_PAINT], ['Blue', T.BLUE], ['Red', T.RED], ['Orange', T.ORANGE], ['Yellow', T.YELLOW], ['Green', T.GREEN], ['Oak', T.OAK]]
const PLANTS: Tone[] = [['Leaf green', T.LEAF], ['Dark green', T.DEEP_LEAF], ['Fern green', T.FERN], ['White', '#eeece8'], ['Pink', '#d58a9c'], ['Red', '#c2464f'], ['Orange', '#d98b3a'], ['Yellow', '#e6c65a'], ['Lilac', '#a9a4c9'], ['Autumn brown', '#9a6a3c']]

const is = (words: string) => new RegExp(`\\b(?:${words})s?\\b`, 'i')
const LEAFY = is('leave|flower|rose|blossom|grasse|needle|blade|head|shrub')
const SOFT = is('cover|cushion|throw|cloth|curtain|seat|blanket|towel|rug|leather|fabric|lining|pattern|border|stripe|mat|pad|carpet|bag|coat|scarf|jacket|dress|canopy|canvas|shade|blind|umbrella|felt|weave|bed|base and headboard')
const BRIGHT = is('handle|knob|tap|hook|rail|metal|iron|bracket|rim|ring|holder|edge')
const HARD = is('frame|leg|base|stand|pole|feet|foot|trim|post|lamp|cage')

/** Whether a colour is that of a wood: a brown that is neither grey nor bright. */
export function woody(tone: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(tone.slice(i, i + 2), 16) / 255)
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)]
  const deep = most - least
  if (r !== most || b !== least || deep < 0.06) return false
  const turn = (60 * (g - b)) / deep
  return turn > 17 && turn < 45 && deep / most > 0.22 && deep / most < 0.62
}

/** How many are offered: with the button for any other colour there is, two rows of them on a phone. */
const MOST = 13
/** What there is to choose from for a part, with what it comes as first of all. */
export function tonesFor({ name, tone }: { name: string; tone: string }): Tone[] {
  const from = LEAFY.test(name) ? PLANTS : SOFT.test(name) ? CLOTH : BRIGHT.test(name) ? METALS : woody(tone) ? WOODS : HARD.test(name) ? METALS : PAINT
  const own = from.find(([, c]) => c === tone.toLowerCase())
  return [own ?? ['As it comes', tone.toLowerCase()], ...from.filter((x) => x !== own)].slice(0, MOST)
}
