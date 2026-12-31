// Finding a kind of item by whatever it is called: on the drawing, in the trade, or by the people who live there.

import { GARDEN_KINDS, POINT_KINDS, QUICK_KINDS, SITE_KINDS, kindName, type PointKind } from './catalog'

const words = (s: string): string[] => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) ?? []
/** One of something, for words said of several: sockets, switches, boxes. */
const one = (w: string) => (w.length > 3 ? w.replace(/(?<=ch|sh|x|ss)es$|(?<!s)s$/, '') : w)

/** What a thing is called. */
interface Names {
  /** By the app, day to day and in full. */
  own: string[]
  /** By other people. */
  also: string
  /** What it is filed under. */
  group?: string
}

/** How far some words are from what a thing is called: 0 is its own name, and undefined where one of them is not said of it at all. */
export function farOff(q: string, { own, also, group = '' }: Names): number | undefined {
  const asked = words(q)
  if (!asked.length) return undefined
  const said: [string[], number][] = [[words(own.join(' ')), 0], [words(also), 1], [words(group), 2]]
  // "45a" is found in "45 A", and "wi-fi" in "wifi"
  const run = own.map((x) => words(x).join('')).join(' ')
  let sum = 0
  for (const [i, typed] of asked.entries()) {
    let best = Infinity
    for (const w of new Set([typed, one(typed)])) {
      for (const [list, far] of said)
        for (const t of list) {
          // two or three letters are found at the start of a word and not in the middle of one: there is an aga in every magazine
          const how = t === w || one(t) === w ? 0 : t.startsWith(w) ? 1 : w.length > 3 && t.includes(w) ? 3 : Infinity
          best = Math.min(best, how + far)
        }
      if ((w.length > 3 || (w.length > 2 && /\d/.test(w))) && run.includes(w)) best = Math.min(best, 2)
    }
    // what is one word in the name may be typed as two: a key pad, or a lap top
    if (i && best) {
      const both = one(asked[i - 1] + typed)
      for (const [list, far] of said) if (list.some((t) => t.startsWith(both) && one(t) === both)) best = Math.min(best, far)
    }
    if (best === Infinity) return undefined
    sum += best
  }
  // the very words, one after another, whether they are written as one or not: a foot stool is a footstool
  const phrase = asked.join(' ')
  if (own.some((x) => words(x).join('') === asked.join(''))) return sum - 2
  return ` ${words(also).join(' ')} `.includes(` ${phrase} `) ? sum - (asked.length > 1 ? 1.5 : 0) : sum
}

const usual = new Map(QUICK_KINDS.map((k, i) => [k.id, i]))
/** The kinds of item some words could mean, the likeliest first, and of those equally likely the ones fitted most. */
export function findKinds(q: string): PointKind[] {
  return POINT_KINDS.map((k, i) => ({ k, far: farOff(q, { own: [k.label, kindName(k.id), k.name ?? '', k.short], also: k.also ?? '', group: k.group }), i: usual.get(k.id) ?? 1000 + i }))
    .filter((x): x is typeof x & { far: number } => x.far !== undefined)
    .sort((a, b) => a.far - b.far || a.i - b.i)
    .map((x) => x.k)
}

const ALWAYS = new Set([...QUICK_KINDS, ...GARDEN_KINDS, ...SITE_KINDS].map((k) => k.id))
/** What was picked lately with one more, newest first. The ones that are in the tray as a rule are not counted. */
export function pickedToo(had: string[] | undefined, kind: string): string[] {
  const was = had ?? []
  return ALWAYS.has(kind) || was[0] === kind ? was : [kind, ...was.filter((k) => k !== kind)].slice(0, 8)
}

const PLACES = new Set(words('bathroom kitchen garage porch hall landing stairs stairwell office warehouse factory workshop garden outside outdoor front door toilet loo washroom floor ceiling wall sink border path'))
/** The other names of a kind, without the words that say where such things go: looking for the kitchen is not looking for every heat alarm there is. */
export const otherNames = (k: PointKind): string => words(k.also ?? '').filter((w) => !PLACES.has(w)).join(' ')

const BOARD: Names = { own: ['Consumer unit', 'Board'], also: 'cu fuse box fusebox fuseboard distribution board db split load breaker breakers mcb rcd rcbo main switch trip switch electric box' }
/** Whether they could mean the board: it is not an item, but it is looked for among them. */
export const meansBoard = (q: string): boolean => (farOff(q, BOARD) ?? Infinity) <= 2.5
