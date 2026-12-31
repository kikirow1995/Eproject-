// Finding something in the library by whatever it is called, as a kind of item is found (see itemsearch.ts), and with a letter wrong as well.

import { farOff } from './itemsearch'
import type { LibThing } from './library'

/** Without its accents, for few people type the one on a café. */
const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')
const words = (s: string): string[] => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) ?? []
/** The words that only hold the rest together. A chair with arms is looked for by its arms, and not by "with". */
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'with', 'for', 'of', 'in', 'on', 'to', 'my'])
/** What people say for some of them, where the library has another word for it, or has something else by that one. */
const MEANS: Record<string, string> = {
  loo: 'toilet', lavatory: 'toilet', telly: 'tv', television: 'tv', settee: 'sofa', couch: 'sofa', hoover: 'vacuum cleaner', lawnmower: 'lawn mower', phone: 'telephone', pc: 'computer', painting: 'picture',
  'bath tub': 'bath', bathtub: 'bath', 'book shelf': 'bookcase', bookshelf: 'bookcase', 'american fridge': 'fridge freezer american', 'american fridge freezer': 'fridge freezer american', barbeque: 'barbecue', 'log burner': 'wood burning stove', 'clothes horse': 'clothes airer', 'bedside cabinet': 'bedside table', 'pedal bin': 'bin with a swing lid', 'kitchen bin': 'bin with a swing lid',
  dustbin: 'wheelie bin', washer: 'washing machine', dryer: 'tumble dryer', router: 'broadband router', xbox: 'games console', playstation: 'games console', nintendo: 'games console', 'football table': 'table football',
}
const SAID = new RegExp(`\\b(${Object.keys(MEANS).sort((a, b) => b.length - a.length).join('|')})(?:e?s)?\\b`, 'g')
/** The same in the library's words. `but`: a word that is left as it is. */
export const inOurWords = (said: string, but?: string): string => said.replace(SAID, (all, w: string) => (w === but ? all : MEANS[w]))
/** Nobody types more letters than this. A page that was put in the box by mistake would hold everything up while it was gone through. */
const MOST = 80

/** Whether one word is another with a letter too many, too few or wrong, or two of them the wrong way round. */
function slip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const [x, y] = [a.slice(i), b.slice(i)]
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
}

/** Where something goes, which is said last of a finish and is not what is looked for: a brick wall is a sort of brick, and no wallpaper. */
const WHERE = /^(?:wall|floor|roof|ceiling)s?$/

/**
 * How far down something goes among those that could be meant just as well, which is never as far as the next likeliest: what it is comes
 * before what it has or is for, so that a corner sofa is a sofa, and a table lamp is no table. So it is with what was typed: a leather
 * sofa is a sofa, before it is any sort of leather. Of the rest the one that is called no more than that is first, whatever sort of one it is,
 * and then those with more to their name.
 */
function after(name: string, asked: string[]): number {
  const own = words(name)
  const is = words(name.split(/,|\s(?:and|for|in|of|on|with)\s/i)[0])
  const near = (x: string, w: string) => x.startsWith(w) || w.startsWith(x)
  const said = (x?: string) => !!x && asked.some((w) => near(x, w))
  const last = asked.filter((w) => !WHERE.test(w)).at(-1) ?? asked.at(-1)!
  return (said(is.at(-1)) ? (near(is.at(-1)!, last) || is.at(-1)!.endsWith(last) ? 0 : 0.15) : said(own[0]) ? 0.2 : 0.25) + (is.length && is.every(said) ? 0 : 0.1) + Math.min(own.length, 90) / 1000
}

/** The things that some words could mean, the likeliest first, and as they come where one is as likely as another. No words: all of them. */
export function findThings<T extends Pick<LibThing, 'name' | 'words' | 'group'>>(list: Iterable<T>, typed: string): T[] {
  const all = [...list]
  const q = bare(typed.trim().slice(0, MOST))
  if (!q) return all
  const called = all.map((t) => ({ own: [bare(t.name)], also: bare(t.words ?? ''), group: bare(t.group) }))
  const by = (asked: string[]) =>
    called
      .flatMap((x, i) => {
        const far = farOff(asked.join(' '), x)
        return far === undefined ? [] : [{ t: all[i], far: far + after(x.own[0], asked) }]
      })
      .sort((a, b) => a.far - b.far)
      .map((x) => x.t)
  const big = words(q).filter((w) => !SMALL.has(w))
  const asked = big.length ? big : words(q)
  // a loo is a toilet, before it is a hearing loop or the brush that goes with one
  const [plain, ours] = [asked.join(' '), inOurWords(asked.join(' '))]
  const found = ours === plain ? by(asked) : [...new Set([...by(ours.split(' ').filter((w) => !SMALL.has(w))), ...by(asked)])]
  if (found.length) return found
  // nothing is called that: a word that is a letter out is taken for the one that it nearly is
  const said = [...new Set(called.flatMap((x) => words(`${x.own[0]} ${x.also} ${x.group}`)))]
  // a short word that is a letter out, and then only the beginning of another, is as good as any: a pram is no frame
  const begins = (w: string, x: string) => w.length > 4 && [0, 1, -1].some((n) => x.length > w.length + n && slip(w, x.slice(0, w.length + n)))
  const meant = (w: string) => (w.length < 4 || said.some((x) => x.includes(w)) ? w : (said.find((x) => slip(w, x)) ?? said.find((x) => begins(w, x)) ?? w))
  return by(asked.map(meant))
}
