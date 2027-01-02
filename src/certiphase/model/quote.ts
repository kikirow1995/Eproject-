// A quote that is written here, for somebody with no build in EProject and often no job yet: what it comes to, how it stands,
// and the job that it becomes once it has been accepted.

import { vatOn } from './charge'
import { atRate } from './money'
import type { All, Client, Day, ID, Quote, QuoteLine, QuoteState } from './types'
import { addDays } from './when'

/** How long a price holds, where nothing else is said. */
export const HOLDS = 30
export const QUOTE: Record<QuoteState, { name: string; look?: 'good' | 'warn' | 'bad' | 'info' | 'line' }> = {
  draft: { name: 'Draft', look: 'line' },
  sent: { name: 'Sent', look: 'info' },
  accepted: { name: 'Accepted', look: 'good' },
  declined: { name: 'Declined', look: 'bad' },
}
/** How one stands today. One that was sent and not answered by its last day has run out. */
export const quoteSaid = (q: Pick<Quote, 'state' | 'until_on'>, on: Day): { name: string; look?: (typeof QUOTE)[QuoteState]['look'] } => (q.state === 'sent' && !!q.until_on && q.until_on < on ? { name: 'Expired', look: 'warn' } : QUOTE[q.state])
/** Still waiting for an answer. */
export const isWaiting = (q: Pick<Quote, 'state'>): boolean => q.state === 'draft' || q.state === 'sent'

/** The next number for one: a list of their own, so that none is the same as a job's, or as a quote's in EProject. The account gives out the real one in the same way: private.cp_quote_before. */
export function quoteNumber(had: readonly Pick<Quote, 'number'>[], on: Day): string {
  const start = `CQ-${on.slice(2, 4)}-`
  const n = had.reduce((most, q) => (q.number.startsWith(start) ? Math.max(most, Number(q.number.slice(start.length)) || 0) : most), 0)
  return `${start}${String(n + 1).padStart(4, '0')}`
}

export const lineSum = (l: Pick<QuoteLine, 'qty' | 'pence'>): number => atRate(Number(l.qty), Number(l.pence))
export interface QuoteSum {
  net: number
  vat: number
  /** What the customer accounts for themselves, which is not in the total. */
  reverse: number
  total: number
}
export function quoteSum(q: Pick<Quote, 'lines' | 'vat_rate' | 'reverse_rate'>): QuoteSum {
  const net = q.lines.reduce((n, l) => n + lineSum(l), 0)
  const vat = vatOn(net, { vat: q.vat_rate })
  return { net, vat, reverse: vat ? 0 : vatOn(net, { vat: q.reverse_rate }), total: net + vat }
}
/** The lines that say or come to something. */
export const realLines = (lines: readonly QuoteLine[]): QuoteLine[] => lines.filter((l) => l.words.trim() || l.pence)
export const quoteTitle = (q: Pick<Quote, 'title' | 'lines'>): string => q.title.trim() || q.lines.find((l) => l.words.trim())?.words.split('\n')[0].trim() || 'Untitled quote'
/** Until when a price holds that is made on a day. */
export const holdsTo = (on: Day): Day => addDays(on, HOLDS)

/** What the invoice for it says that it is for: as it was put in the quote, each line of it that is not only a discount. */
export const wordsOf = (q: Pick<Quote, 'title' | 'lines'>): string => [q.title.trim(), ...realLines(q.lines).flatMap((l) => (l.words.trim() && l.words.trim() !== q.title.trim() ? [`${Number(l.qty) === 1 ? '' : `${Number(l.qty)} × `}${l.words.trim()}`] : []))].filter(Boolean).join('\n').slice(0, 2000)
/** Where it is to be done. */
export const quotePlace = (q: Pick<Quote, 'address' | 'postcode'>, c: Pick<Client, 'address' | 'postcode'> | undefined): { address: string; postcode: string; own: boolean } =>
  q.address.trim() || q.postcode.trim() ? { address: q.address, postcode: q.postcode, own: true } : { address: c?.address ?? '', postcode: c?.postcode ?? '', own: false }

/** All of them, the newest first. `client`: only theirs. */
export const quotesOf = (all: Pick<All, 'quotes'>, client?: ID): Quote[] =>
  Object.values(all.quotes).filter((q) => !client || q.client_id === client).sort((a, b) => (`${a.made_on} ${a.created_at}` < `${b.made_on} ${b.created_at}` ? 1 : -1))
/** The one that was accepted for a job: what it came from, or what its price was agreed by since. */
export const quoteFor = (all: Pick<All, 'quotes'>, job: ID): Quote | undefined => quotesOn(all, job).find((q) => q.state === 'accepted')
/** All that were made for a job, the newest first. */
export const quotesOn = (all: Pick<All, 'quotes'>, job: ID): Quote[] => quotesOf(all).filter((q) => q.job_id === job)
/** What there is to do, for the job that it becomes: what it says it is about, and each line of it without what it costs. */
export const workOf = (q: Pick<Quote, 'title' | 'about' | 'lines'>): string => [q.about.trim(), ...wordsOf({ title: '', lines: q.lines.filter((l) => l.pence >= 0 && l.words.trim() !== q.title.trim()) }).split('\n')].filter(Boolean).join('\n').slice(0, 10000)
