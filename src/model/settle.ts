// Putting two sets of settings together: those changed in one window with those changed in another,
// and those from a backup with those already on the device.

import { joinTemplates } from './templates'
import type { Settings } from './types'

type Bag = Record<string, unknown>
const isBag = (x: unknown): x is Bag => !!x && typeof x === 'object' && !Array.isArray(x)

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

/** Fill the blanks in one set of words from another. */
const fill = <T extends object>(mine: T, theirs: Partial<T> | undefined): T => {
  const out = { ...mine } as Bag
  for (const [k, v] of Object.entries(theirs ?? {})) if (!out[k] && typeof v === 'string' && v) out[k] = v
  return out as T
}

const together = (a: string[] | undefined, b: string[] | undefined): string[] => [...new Set([...(a ?? []), ...(b ?? [])])]
const higher = (a: unknown, b: unknown): number => Math.max(Number(a) || 1, Number(b) || 1)

/**
 * Settings with what a backup brings: it fills what is blank and changes nothing that
 * has been filled in. The next number of each kind is the higher of the two, so that
 * one already printed on a certificate, a quote or an invoice is not used again.
 */
export function tookIn(mine: Settings, theirs: Partial<Settings>): Settings {
  const out: Settings = { ...mine, company: fill(mine.company, theirs.company), instruments: fill(mine.instruments, theirs.instruments), certSeq: higher(mine.certSeq, theirs.certSeq) }
  // nothing set up yet: a new phone, which takes on the look of the old one
  if (!mine.company.name && !mine.engineers.length && theirs.theme) out.theme = theirs.theme
  if (!mine.engineers.length && Array.isArray(theirs.engineers)) out.engineers = theirs.engineers
  out.hints ??= theirs.hints
  out.lastBackup ??= theirs.lastBackup
  if (theirs.trades?.length) out.trades = together(mine.trades, theirs.trades)
  if (theirs.phrases) {
    out.phrases = { ...mine.phrases }
    for (const [k, v] of Object.entries(theirs.phrases)) if (Array.isArray(v)) out.phrases[k] = together(mine.phrases?.[k], v)
  }
  if (theirs.templates?.length) out.templates = joinTemplates(mine.templates, theirs.templates).list
  if (theirs.trade)
    out.trade = mine.trade
      ? { ...mine.trade, prices: { ...theirs.trade.prices, ...mine.trade.prices }, quoteSeq: higher(mine.trade.quoteSeq, theirs.trade.quoteSeq), invoiceSeq: higher(mine.trade.invoiceSeq, theirs.trade.invoiceSeq) }
      : theirs.trade
  for (const k of ['hints', 'lastBackup'] as const) if (out[k] === undefined) delete out[k]
  return out
}
