// Putting two sets of settings together: those changed in one window with those changed in another,
// and those from a backup with those already on the device.

import { joinFiling } from './filing'
import { joinThings } from './library'
import { joinTemplates } from './templates'
import type { Settings } from './types'

type Bag = Record<string, unknown>
const isBag = (x: unknown): x is Bag => !!x && typeof x === 'object' && !Array.isArray(x)

/** The same words for the same thing, whatever order its parts are kept in: the account keeps them in an order of its own. */
export const words = (x: unknown): string =>
  JSON.stringify(x, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? ''

/** `theirs`, with whatever was changed between `from` and `mine` put on top. Anything not touched here stays as they have it. */
export function merged<T>(from: T, mine: T, theirs: T): T {
  if (Object.is(from, mine)) return theirs
  if (!isBag(from) || !isBag(mine) || !isBag(theirs)) return mine
  const out: Bag = { ...theirs }
  for (const k of new Set([...Object.keys(from), ...Object.keys(mine)])) {
    if (Object.is(from[k], mine[k])) continue
    if (k in mine) out[k] = merged(from[k], mine[k], theirs[k])
    else delete out[k]
  }
  return out as T
}

type Named = { id: string; updated?: string }
const all = <T>(x: unknown, is: (y: unknown) => y is T): x is T[] | undefined => x === undefined || (Array.isArray(x) && x.every(is))
const isNamed = (x: unknown): x is Named => isBag(x) && typeof x.id === 'string'
const isWord = (x: unknown): x is string => typeof x === 'string'

/**
 * Two that were changed apart, on two devices, since they were last the same (`from`): what was changed in only one
 * of them stands, part by part, and one after another where it is a list. Where both changed the same thing, the one here stands.
 * It goes by what is in them, since they come from different places.
 */
export function threeWays<T>(from: T, mine: T, theirs: T): T {
  if (words(mine) === words(from)) return theirs
  if (words(theirs) === words(from) || words(theirs) === words(mine)) return mine
  // taken out of one and changed in the other: it is not lost
  if (mine === undefined) return theirs
  if (theirs === undefined) return mine
  if ((isBag(from) || from === undefined) && isBag(mine) && isBag(theirs)) {
    const out: Bag = {}
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = threeWays((from as Bag | undefined)?.[k], mine[k], theirs[k])
      if (v !== undefined) out[k] = v
    }
    return out as T
  }
  const three: unknown[] = [from, mine, theirs]
  if (three.every((x) => all(x, isWord))) {
    const [f, m, t] = (three as (string[] | undefined)[]).map((x) => new Set(x))
    // what either has added is in, and what either has taken out is out
    return [...[...m].filter((x) => t.has(x) || !f.has(x)), ...[...t].filter((x) => !m.has(x) && !f.has(x))] as T
  }
  if (three.every((x) => all(x, isNamed))) {
    const [f, m, t] = (three as (Named[] | undefined)[]).map((x) => new Map(x?.map((y) => [y.id, y])))
    const out: Named[] = []
    for (const [id, x] of t) {
      const [was, here] = [f.get(id), m.get(id)]
      // one that says when it was changed is taken whole, the later of the two
      if (here) out.push(here.updated && x.updated ? (here.updated > x.updated ? here : x) : (threeWays<unknown>(was, here, x) as Named))
      // taken out here: it comes back only if somebody has worked on it since
      else if (!was || words(was) !== words(x)) out.push(x)
    }
    for (const [id, x] of m) if (!t.has(id) && (!f.has(id) || words(f.get(id)) !== words(x))) out.push(x)
    return out as T
  }
  return mine
}

/** Fill the blanks in one set of words from another. */
const fill = <T extends object>(mine: T, theirs: Partial<T> | undefined): T => {
  const out = { ...mine } as Bag
  for (const [k, v] of Object.entries(theirs ?? {})) if (!out[k] && typeof v === 'string' && v) out[k] = v
  return out as T
}

const together = (a: string[] | undefined, b: string[] | undefined): string[] => [...new Set([...(a ?? []), ...(b ?? [])])]
const higher = (a: unknown, b: unknown): number => Math.max(Number(a) || 1, Number(b) || 1)
const alike = (a: string | undefined, b: string | undefined) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/** The next job number, where they are numbered on the device: the one of the later year, or the higher of the two. */
const laterJob = (a: Settings['jobSeq'], b: Settings['jobSeq']): Settings['jobSeq'] => (!a || !b ? (a ?? b) : a.year !== b.year ? (a.year > b.year ? a : b) : { year: a.year, next: higher(a.next, b.next) })

/** Settings that were changed on two devices since they were last the same. The next number of each kind is the higher of the two. */
export function bothChanged(from: Settings, mine: Settings, theirs: Settings): Settings {
  const out = { ...threeWays(from, mine, theirs), certSeq: higher(mine.certSeq, theirs.certSeq) }
  const job = laterJob(mine.jobSeq, theirs.jobSeq)
  if (job) out.jobSeq = job
  if (out.trade) out.trade = { ...out.trade, quoteSeq: higher(mine.trade?.quoteSeq, theirs.trade?.quoteSeq), invoiceSeq: higher(mine.trade?.invoiceSeq, theirs.trade?.invoiceSeq) }
  if (theirs.filing && mine.filing) out.filing = joinFiling(mine.filing, theirs.filing)
  return out
}

/**
 * Settings with what a backup brings: it fills what is blank and changes nothing that
 * has been filled in. The next number of each kind is the higher of the two, so that
 * one already printed on a certificate, a quote or an invoice is not used again.
 */
export function tookIn(mine: Settings, theirs: Partial<Settings>): Settings {
  const out: Settings = { ...mine, company: fill(mine.company, theirs.company), instruments: fill(mine.instruments, theirs.instruments), certSeq: higher(mine.certSeq, theirs.certSeq) }
  // nothing set up yet: a new phone, which takes on the look of the old one
  if (!mine.company.name && !mine.engineers.length && theirs.theme) out.theme = theirs.theme
  if (Array.isArray(theirs.engineers)) out.engineers = [...mine.engineers, ...theirs.engineers.filter((x) => !mine.engineers.some((y) => y.id === x.id || alike(y.name, x.name)))]
  const job = laterJob(mine.jobSeq, theirs.jobSeq)
  if (job) out.jobSeq = job
  out.hints ??= theirs.hints
  out.noAi ??= theirs.noAi
  out.lastBackup ??= theirs.lastBackup
  if (theirs.trades?.length) out.trades = together(mine.trades, theirs.trades)
  if (theirs.phrases) {
    out.phrases = { ...mine.phrases }
    for (const [k, v] of Object.entries(theirs.phrases)) if (Array.isArray(v)) out.phrases[k] = together(mine.phrases?.[k], v)
  }
  if (theirs.usual) out.usual = { ...theirs.usual, ...mine.usual }
  if (theirs.templates?.length) out.templates = joinTemplates(mine.templates, theirs.templates).list
  const things = joinThings(mine.myThings, theirs.myThings)
  if (things.length) out.myThings = things
  for (const k of ['recentThings', 'recentKinds'] as const) if (!mine[k]?.length && Array.isArray(theirs[k])) out[k] = theirs[k].filter((x) => typeof x === 'string')
  // put away from the list of what there is to do in the one place, it does not come back in the other
  if (Array.isArray(theirs.putBy)) out.putBy = together(theirs.putBy.filter((x) => typeof x === 'string'), mine.putBy)
  // folders, what is in them and what is pinned: whichever was changed last, one at a time
  if (theirs.filing) out.filing = joinFiling(mine.filing, theirs.filing)
  if (theirs.trade)
    out.trade = mine.trade
      ? { ...mine.trade, prices: { ...theirs.trade.prices, ...mine.trade.prices }, quoteSeq: higher(mine.trade.quoteSeq, theirs.trade.quoteSeq), invoiceSeq: higher(mine.trade.invoiceSeq, theirs.trade.invoiceSeq) }
      : theirs.trade
  for (const k of ['hints', 'noAi', 'lastBackup'] as const) if (out[k] === undefined) delete out[k]
  return out
}
