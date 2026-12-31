// Something that came from outside (a file, the account, somebody else's job, the AI) taken apart field by field, and put together again
// out of what is known. Each field has a rule that says what it may be, and one that does not keep to it is said in words, for whoever
// wrote it to put right. Nothing is brought within bounds without a word: a chair 90 m wide is a mistake, and not a chair 30 m wide.

export type Bag = Record<string, unknown>
export const bag = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bag) : {})

/** With more values than this in it, it is no thing at all. One that is only bigger than it may be has fewer, and is still told what is too big about it. */
const MOST = 20000
/** How far in anything is looked for: more than twice as far as there is a rule for. */
const DEEP = 16
/**
 * What was sent as plain words, numbers and lists, before anything is asked of it: with no gaps in a list, nothing that is worked out when it
 * is looked at, and an end to it. Throws where that cannot be done.
 */
export function plain(raw: unknown): unknown {
  let left = MOST
  const copy = (x: unknown, deep: number): unknown => {
    if (x === null || typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean') return x
    if (typeof x !== 'object' || deep > DEEP) return undefined
    const keys = Array.isArray(x) ? undefined : Object.keys(x)
    const n = keys ? keys.length : (x as unknown[]).length
    left -= n
    // asked this way round, so that a length that is no number at all is too long as well
    if (!(left >= 0)) throw new RangeError('there is no end to it')
    return keys ? Object.fromEntries(keys.map((k) => [k, copy((x as Bag)[k], deep + 1)])) : Array.from({ length: n }, (_, i) => copy((x as unknown[])[i], deep + 1))
  }
  return copy(raw, 0)
}

type Span = readonly [least: number, most: number]
/** What a field may be. */
export type Rule =
  /** A number, from the least to the most. With '?' it can be left out. */
  | readonly [least: number, most: number, may?: '?']
  /** One of these words. The same goes for '?' among them. */
  | readonly string[]
  /** A whole number: how many there are of something. */
  | { readonly whole: Span; readonly may?: true }
  /** Two numbers or three. */
  | { readonly many: 2 | 3; readonly of: Span; readonly may?: true }
  | 'colour'
  | 'colour?'
  /** One to eight of them. */
  | 'colours'
  /** The id of something else. */
  | 'id?'
  /** True, or left out. */
  | 'yes'
/** A rule for every field that a thing has, so that none is forgotten and none is made up. */
export type Rules<T> = { [K in keyof T]-?: Rule }

/** Where what is wrong is said, and what was left out or taken as something else, which stops nothing. */
export interface Say {
  wrong: (words: string) => void
  eased: (words: string) => void
}

const HEX = /^#[0-9a-f]{6}$/i
const ID = /^[a-z0-9][\w-]{0,59}$/i
export const TONES = 8

/** A number that is one, within bounds, to so fine a part of a metre: or nothing. Neither NaN nor "3" is a number. */
export const number = (v: unknown, least: number, most: number, fine = 1000): number | undefined => (typeof v === 'number' && v >= least && v <= most ? Math.round(v * fine) / fine + 0 : undefined)
export const colour = (v: unknown): string | undefined => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : undefined)
export const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v)

const isWords = (r: readonly unknown[]): r is readonly string[] => typeof r[0] === 'string'
const may = (r: Rule): boolean => (typeof r === 'string' ? r === 'yes' || r.endsWith('?') : Array.isArray(r) ? r.includes('?') : !!(r as { may?: true }).may)

/** What a rule asks for, in words. */
export function asked(r: Rule): string {
  if (r === 'colour' || r === 'colour?') return 'a colour like #8a5a3c'
  if (r === 'colours') return `a list of 1 to ${TONES} colours like #8a5a3c`
  if (r === 'id?') return 'the id of something in the library'
  if (r === 'yes') return 'true, or left out'
  if ('whole' in r) return `a whole number from ${r.whole[0]} to ${r.whole[1]}`
  if ('many' in r) return `${r.many === 2 ? 'two' : 'three'} numbers from ${r.of[0]} to ${r.of[1]}`
  return isWords(r) ? `one of ${r.filter((w) => w !== '?').join(', ')}` : `a number from ${r[0]} to ${r[1]}`
}

/** What a field comes to, or nothing if it does not keep to its rule. */
function read(v: unknown, r: Rule, fine: number): unknown {
  if (r === 'colour' || r === 'colour?') return colour(v)
  if (r === 'colours') return Array.isArray(v) && v.length && v.length <= TONES && v.every(colour) ? v.map(colour) : undefined
  if (r === 'id?') return isId(v) ? v : undefined
  if (r === 'yes') return v === true || undefined
  if ('whole' in r) return Number.isInteger(v) ? number(v, ...r.whole) : undefined
  if ('many' in r) return Array.isArray(v) && v.length === r.many && v.every((n) => number(n, ...r.of) !== undefined) ? v.map((n) => number(n, ...r.of, fine)) : undefined
  return isWords(r) ? r.find((w) => w === v && w !== '?') : number(v, r[0], r[1] as number, fine)
}

/** The fields that there are rules for, each as it should be. `at`: what it is part of, for saying which one is wrong. */
export function fields(x: Bag, rules: Record<string, Rule>, at: string, say: Say, fine = 1000): Bag {
  const out: Bag = {}
  for (const [k, r] of Object.entries(rules)) {
    const v = Object.hasOwn(x, k) ? x[k] : undefined
    const got = read(v, r, fine)
    if (got !== undefined) out[k] = got
    // what need not be said may be left out, or said to be nothing
    else if (!may(r) || (v !== undefined && v !== null && !(r === 'yes' && v === false))) say.wrong(`${at}${k}: ${asked(r)}`)
  }
  spare(x, rules, at, say)
  return out
}

/** Say what came that there is no such thing for. */
export function spare(x: Bag, known: object, at: string, say: Say) {
  for (const k of Object.keys(x)) if (!Object.hasOwn(known, k)) say.eased(`${at}${k.slice(0, 30)} is not used`)
}

/** Blanks of every sort, the marks that cannot be seen or that turn the way of writing about, and half a letter, which nothing can keep. */
const BLANK = /[\s\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+/gu
/** A link, somebody's address, a tag, or something that could run: none of them has any business in what a chair is called. */
const LINK = /https?:|www\.|:\/\/|\]\(|\b(?:java|vb)script:|\bdata:\w+\/|\bmailto:|\w@[a-z][\w-]*\.[a-z]|&(?:#\w+|[a-z]{2,8});|[<>{}`\\]|\w\.(?:com|net|org|uk|co|eu|io|app|dev|info|biz|xyz|ru|cn)\b/i
/** Words, and only words, no more than `most` letters of them. `links`: whatever they say, from somebody who may say it, since they are never shown as anything but words. */
export function words(v: unknown, most: number, at: string, say: Say, links = false): string {
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string') return say.wrong(`${at}: words`), ''
  if (v.length > most * 4) return say.wrong(`${at}: ${v.length} letters, and ${most} is the most`), ''
  const w = v.replace(BLANK, ' ').trim()
  // there are letters that only look like a bracket or a colon: they are taken for what they look like
  if (!links && LINK.test(w.normalize('NFKC'))) say.wrong(`${at}: only words, with no links and no code in them`)
  else if (w.length > most) say.wrong(`${at}: ${w.length} letters, and ${most} is the most`)
  else return w
  return ''
}
