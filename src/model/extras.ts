// What a job takes that is not on the drawing: a drum of cable that was sent for, fixings, a replacement for something
// found broken. Each is typed in once, on the day's log or with the materials, and goes from there to the order and the invoice.

import { orderText, type MatRow } from './materials'
import { today, uid } from './ops'
import { hoursToBill, papersOf } from './papers'
import { chargeFor, costOf } from './pricelist'
import type { Extra, ID, Project, Quote, Trade } from './types'

export const EXTRA_AT: { value: Extra['at']; label: string }[] = [
  { value: 'order', label: 'To order' },
  { value: 'ordered', label: 'Ordered' },
  { value: 'used', label: 'Used' },
]

export const newExtra = (at: Extra['at'], day?: string): Extra => ({ id: uid(), text: '', qty: 1, at, ...(day ? { day } : {}) })

/** What was to be got has come, or has gone in. It was used on the day that it is said to have been. */
export const movedTo = (x: Extra, at: Extra['at'], day = today()): Extra => ({ ...x, at, ...(at === 'used' && x.at !== 'used' ? { day } : {}) })

/** Only what has been given a name is kept. */
export function keepExtras(p: Project, list: readonly Extra[]): void {
  const kept = list.filter((x) => x.text.trim()).map((x) => ({ ...x, text: x.text.trim() }))
  if (kept.length) p.extras = kept
  else delete p.extras
}

/** The line that something used is on an invoice as: it goes by this, so taking the line off has it to be charged for again. */
const lineId = (x: Extra): ID => `x-${x.id}`

/** What has been used and is on no invoice yet. */
export const usedToBill = (p: Project): Extra[] => {
  const on = new Set(papersOf(p).flatMap((q) => q.lines.map((l) => l.id)))
  return (p.extras ?? []).filter((x) => x.at === 'used' && !!x.text.trim() && x.qty > 0 && !on.has(lineId(x)))
}

/** What there is to charge for that is on no invoice: the hours in the daily log, unless the work was quoted for, and whatever has been used. */
export const logToBill = (p: Project): { hours: number; used: Extra[] } => ({ hours: papersOf(p).some((x) => !x.direct && !x.declined) ? 0 : hoursToBill(p), used: usedToBill(p) })

/** Put them on this one, each a line with what it costs and the usual mark-up where the price list has it, and otherwise with the price left to put in. */
export function billExtras(p: Project, q: Quote, t: Pick<Trade, 'prices'>): void {
  for (const x of usedToBill(p)) {
    const cost = costOf(t.prices, x.text)
    q.lines.push({ id: lineId(x), text: x.text, qty: x.qty, price: cost === undefined ? 0 : chargeFor(cost, q.markup) })
  }
}

/** What to ask the wholesaler for: everything counted, and what has been written down as still to order. */
export function orderWords(p: Project, rows: MatRow[]): string {
  const more = (p.extras ?? []).filter((x) => x.at === 'order' && !!x.text.trim() && x.qty > 0)
  return [orderText(p, rows), ...(more.length ? ['', 'AS WELL', ...more.map((x) => `${x.qty} × ${x.text}`)] : [])].join('\n')
}
