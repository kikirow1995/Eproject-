// Which box of ours each box of theirs is, for the forms made in EasyCert: which form a title stands for, and for every box,
// tick and table on it, where what is written there goes. `sheetOf` has said already which panel a box is in and what it is
// called, so nothing in here knows where anything stands on a page. The lines for each kind of form are in files of their own
// beside this one, named after ours: theirsCircuits, theirsMinor, theirsFire, theirsHome, theirsEmergency, theirsSolar.

import type { CheckItem } from './schema'
import type { Answer, Panel, Table } from './sheet'

/**
 * Where something goes: a box of ours by its id ("extent"), two of ours for one of theirs ("clientName+clientAddress"), an item
 * of a list or the box beside it ("chk:steps:3", "ask:steps:3"), a cell of a table that has the same lines every time
 * ("tbl:sources#0:kw"), whoever signs ("sig:inspector:name"), the firm whose certificate it is ("firm:phone"), a box of the page of
 * circuits ("board:name", "boards:by:name"), or the number of the certificate ("number"). Nothing at all: it is left out, and
 * `why` says why.
 */
export interface Line {
  /** Its blue heading, in small letters. */
  sec: RegExp
  /** What is written beside it, in small letters. */
  label: RegExp
  id: string
  /** What sort of answer it is. `yes`: one that says PASS, Yes or a tick for Yes. `unit`: its unit may be written in the box too. */
  way?: 'text' | 'date' | 'yes' | 'tick' | 'unit'
  /** The answer that a tick in it stands for, where several ticks are the answers to one question. */
  is?: string
  /** Only for telling apart boxes that are called the same: the small heading it is under, the line over it, which of them it is from the top, and whether it is a little one for a tick. */
  under?: RegExp
  lead?: RegExp
  nth?: number
  little?: boolean
  /** Only where there are so many of them. */
  among?: number
  why?: string
}

/**
 * A ruled table of theirs, or a panel of ticks with some words for each: each line is an item of a list of ours ("chk:steps"), or
 * of one of two of them ("chk:verify+existing"), or each column is a column of a table of ours ("tbl:devices"). `circuits`, `observations`: those of a report. `codes`: how many of
 * each code there are, which is only compared.
 */
export interface Grid {
  sec: RegExp
  /** One of its headings, where a panel has more than one table. */
  head?: RegExp
  to: string
  /** Which column is which, by the whole path of its headings ("overcurrent protective device > type"). On a list: "chk" for what an item came to, "ask" for the box beside it, "rem" for what somebody had to say about it. */
  cols?: [head: RegExp, id: string][]
  /** What is written in short in a column, and what that is here: "DP" is dry powder. */
  says?: Record<string, [written: RegExp, is: string][]>
  /** The lines of a list that are not known by their number, or by near enough the same words: what is printed there, and the item it is here. */
  lines?: [printed: RegExp, no: string][]
  /** What is printed in the boxes of a table before anybody writes in them. */
  paper?: RegExp
  why?: string
}

export interface Kind {
  /** The whole of its title, in small letters. */
  title: RegExp
  /** A panel that it has, where another goes by the same title. */
  panel?: RegExp
  /** Which form of ours, in which cut: "eicr:full". */
  form: string
  lines: Line[]
  grids?: Grid[]
}

type More = Omit<Line, 'sec' | 'label' | 'id' | 'way'>
export const r = (sec: RegExp, label: RegExp, id: string, way?: Line['way'], more: More = {}): Line => ({ sec, label, id, way, ...more })
/** One that is not taken over, and why not. */
export const left = (sec: RegExp, label: RegExp, why: string): Line => ({ sec, label, id: '', why })
/** Several ticks that are the answers to one question. */
export const pick = (sec: RegExp, id: string, ...of: [RegExp, string][]): Line[] => of.map(([label, is]) => r(sec, label, id, 'tick', { is, little: true }))
/** The four boxes of whoever signs. */
export const signed = (sec: RegExp, role: string, more: More = {}): Line[] => (['name', 'position', 'signature', 'date'] as const).map((p) => r(sec, new RegExp(`^${p}`), `sig:${role}:${p}`, p === 'date' ? 'date' : 'text', more))
/** The firm whose certificate it is, as every form of theirs has it. `sec`: the panel it is in, where that is not its own. */
export const firm = (sec: RegExp = /contractor|^declaration$/, more: More = {}): Line[] =>
  ([[/^trading title/, 'name'], [/^address/, 'address'], [/^postcode/, 'postcode'], [/^registration number/, 'registration'], [/^telephone/, 'phone']] as const).map(([label, part]) => r(sec, label, `firm:${part}`, 'text', more))
/** Another firm that signs for a part of it. */
export const firmOf = (role: string, sec: RegExp, more: More = {}): Line[] =>
  ([[/^trading title/, 'company'], [/^address/, 'firmAddress'], [/^postcode/, 'firmPostcode'], [/^registration number/, 'firmReg'], [/^telephone/, 'firmPhone']] as const).map(([label, part]) => r(sec, label, `sig:${role}:${part}`, 'text', more))

/** As the patterns above are compared: in small letters, with one kind of apostrophe and single spaces. */
export const plain = (s: string): string => s.toLowerCase().replace(/[‘’`]/g, "'").replace(/\s+/g, ' ').trim()
export const isLittle = (a: Pick<Answer, 'w' | 'h'>): boolean => a.w < 40 && a.h < 26

/** The line for each box of a panel: the first in the list that fits it. */
export function lineFor(lines: readonly Line[], q: Panel): Map<Answer, Line> {
  const out = new Map<Answer, Line>()
  const fits = (l: Line, a: Answer) => l.label.test(plain(a.label)) && (!l.under || l.under.test(plain(a.under))) && (!l.lead || l.lead.test(plain(a.lead))) && (l.little === undefined || l.little === isLittle(a))
  for (const l of lines.filter((x) => x.sec.test(plain(q.title)))) {
    const all = q.answers.filter((a) => fits(l, a))
    if (l.among && all.length !== l.among) continue
    for (const a of l.nth === undefined ? all : all.slice(l.nth, l.nth + 1)) if (!out.has(a)) out.set(a, l)
  }
  return out
}

/** The grid for a table of a panel or, without one, for its ticks. */
export const gridFor = (grids: readonly Grid[] | undefined, q: Panel, t?: Table): Grid | undefined => grids?.find((g) => g.sec.test(plain(q.title)) && (!g.head || !!t?.cols.some((c) => g.head!.test(plain(c.join(' > '))))))
/** Which column of ours one of theirs is. */
export const columnFor = (g: Grid, heads: readonly string[]): string | undefined => g.cols?.find(([head]) => head.test(plain(heads.join(' > '))))?.[1]

const wordsIn = (s: string) => new Set(plain(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w.length > 2 && !/^(the|and|for|are|has|have|been|with|that|any|all|was|were|not|its|from)$/.test(w)))
/** How near two are to saying the same thing, from 0 to 1. */
export function nearness(a: string, b: string): number {
  const [x, y] = [wordsIn(a), wordsIn(b)]
  if (!x.size || !y.size) return 0
  const both = [...x].filter((w) => y.has(w)).length
  return (both / Math.min(x.size, y.size)) * 0.7 + (both / Math.max(x.size, y.size)) * 0.3
}

const JOINS = /^(an?|the|and|for|are|has|have|been|with|that|any|all|was|were|its?|from|of|to|or|in|is|on|at|by|as|be|this|these|which|eg|etc)$/
/** What a line is about, a word for each thing: "tested", "tests" and "testing" are one, and so are "a.c." and "AC", "unauthorized" and "unauthorised", "8 m2" and "8 m²". */
const meantIn = (s: string): string[] =>
  plain(s)
    .replace(/\b([a-z])\.\s?([a-z])\b\.?/g, '$1$2')
    .replace(/²/g, '2')
    .replace(/(\d)\s+(mm2?|m2?|k?a|ma|k?v|k?w|ms|s)\b/g, '$1$2')
    .replace(/[^a-z0-9.:]+/g, ' ')
    .split(' ')
    .map((w) => w.replace(/^[.:]+|[.:]+$/g, ''))
    .filter((w) => w && !JOINS.test(w))
    .map((w) => (/\d/.test(w) || w.length < 4 ? w : w.replace(/z/g, 's').replace(/(ations?|ions?|ies|ied|ings?|ed|es|ly|s|e|y)$/, '').replace(/(.)\1$/, '$1')))
/** With two of them made one where that is how the other line has them: "weather proof", "weatherproof". */
const asIn = (a: readonly string[], b: readonly string[]): Set<string> => new Set(a.flatMap((w, i) => (b.includes(`${w}${a[i + 1]}`) ? [`${w}${a[i + 1]}`] : b.includes(`${a[i - 1]}${w}`) ? [] : [w])))
/** Whether two lines say the same, however it is put: every figure is in both, and so are all but one in five of the things. `more`: what else is asked beside ours, which stands in the middle of theirs and cuts it short. */
export function saysTheSame(theirs: string, ours: string, more?: string): boolean {
  const solid = (s: string) => plain(s).replace(/[^a-z0-9]/g, '')
  if (solid(theirs) === solid(ours)) return true
  const [there, here] = [meantIn(theirs), meantIn(`${ours} ${more ?? ''}`)]
  const [a, b] = [asIn(there, here), asIn(here, there)]
  const figures = (x: Set<string>, y: Set<string>) => [...x].some((w) => /^\d/.test(w) && !y.has(w))
  if (figures(a, b) || (more === undefined && figures(b, a))) return false
  const both = [...a].filter((w) => b.has(w)).length
  return both / (a.size + b.size - both) >= 0.8 || (more !== undefined && both === a.size)
}
/** The edition of a standard, however it is written: a copy has each in the one that its original has. */
const EDITION = /:\s?\d{4}(\s?\+\s?a\d(\s?:\s?\d{4})?)?(,? amended to \d{4})?/gi
/**
 * Whether a declaration of ours is the one that was signed there: nearly all of what ours says is in theirs, and most of theirs
 * is in ours. One that goes on in a box, "for the system on behalf of:", is not all there.
 */
export function declaresTheSame(theirs: string, ours: string): boolean {
  const [a, b] = [theirs, ours].map((s) => new Set(meantIn(s.replace(EDITION, ''))))
  const both = [...b].filter((w) => a.has(w)).length
  return both >= b.size * (/:( |$)/.test(theirs) ? 0.8 : 0.9) && both >= a.size * 0.6
}

/** The item of a list of ours that a line of theirs is: as it has been said, by its number, or by its words. `used`: the ones that have gone already, as the same words can be there twice. */
export function itemFor(items: readonly CheckItem[], printed: readonly string[], g: Pick<Grid, 'lines'>, used: ReadonlySet<string>): CheckItem | undefined {
  const open = items.filter((x) => !x.head && !used.has(x.no))
  const said = plain(printed.join(' | '))
  const told = g.lines?.find(([re, no]) => re.test(said) && open.some((x) => x.no === no))
  if (told) return open.find((x) => x.no === told[1])
  const no = /^\(?([A-Za-z]{0,3}\d[\w.]*?)\.?\)?$/.exec(printed[0]?.trim() ?? '')?.[1]
  const same = no && open.find((x) => (x.as ?? x.no) === no || x.no === no)
  if (same) return same
  const text = [...printed].sort((a, b) => b.length - a.length)[0] ?? ''
  const best = open.map((x) => [x, nearness(text, [x.text, x.ref].filter(Boolean).join(' '))] as const).sort((a, b) => b[1] - a[1])[0]
  return best && best[1] >= 0.55 ? best[0] : undefined
}
