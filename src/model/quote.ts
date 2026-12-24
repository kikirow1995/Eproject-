// What the job comes to: the take-off priced from the electrician's own price list, the time to
// fit it, anything added by hand, the mark-up and the VAT — for a quote, and for the invoice after it.

import { pointKind } from './catalog'
import { takeOff, type MatRow } from './materials'
import { uid } from './ops'
import { localToday } from './progress'
import type { Price, Project, Quote, Settings, Trade } from './types'

export const defaultTrade = (): Trade => ({ prices: {}, rate: 45, markup: 15, validDays: 30, dueDays: 14, detail: 'sections', terms: '', payTo: '', quoteSeq: 1, invoiceSeq: 1 })

/** Minutes to first- and second-fix one of each, to start from: a rough guess until the electrician puts in a figure of their own. */
const KIND_MINS: Record<string, number> = { downlight: 25, batten: 35, 'ceiling-fan': 60, 'ceiling-fan-light': 60, jb: 15, shower: 90, ev: 180, 'ev-post': 240, inverter: 180, battery: 180, 'heat-pump': 180, 'lamp-post': 180, 'flood-mast': 240, 'fan-isolator': 25, data: 35, tv: 35, extractor: 60 }
const GROUP_MINS: Record<string, number> = { Power: 40, Lighting: 30, Control: 30, 'Fire & safety': 30, 'Data & ELV': 35, Equipment: 60, 'Site & outdoors': 60 }

export function usualMins(r: Pick<MatRow, 'group' | 'kind' | 'label'>): number {
  if (r.group === 'cable') return /SWA/i.test(r.label) ? 5 : 2
  if (r.group === 'device') return 20
  if (r.group === 'board') return 180
  if (r.group === 'connector') return 0
  return KIND_MINS[r.kind ?? ''] ?? GROUP_MINS[pointKind(r.kind ?? '').group] ?? 30
}

const pence = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export const money = (n: number): string => `${n < 0 ? '−' : ''}£${Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export interface PricedRow extends MatRow {
  /** Left out of the price. */
  off: boolean
  /** Counted on the drawing, where the number to charge for has been changed by hand. */
  counted: number
  cost?: number
  /** Minutes to fit one. */
  mins: number
  /** The minutes are the starting guess, not a figure of the electrician's own. */
  guess: boolean
  /** What the materials come to, with the mark-up on. */
  materials: number
  labour: number
}

export interface Sums {
  rows: PricedRow[]
  /** Hours worked out from the rows, and the hours charged for. */
  autoHours: number
  hours: number
  cost: number
  materials: number
  labour: number
  extras: number
  discount: number
  net: number
  vat: number
  total: number
  /** Rows in the price that nothing has been put against. */
  unpriced: number
  /** What is left after paying for the materials: the labour, the mark-up and the extras, less the discount. */
  margin: number
}

/** What a quote is for, counted: everything on the drawing, or its circuits alone. */
export const quoteRows = (p: Project, q: Pick<Quote, 'covers' | 'plain'>): MatRow[] => (q.plain ? [] : takeOff(p, q.covers ? new Set(q.covers) : undefined))

/** Counting takes longer than adding up, so what has been counted already can be handed in. */
export function priceUp(p: Project, q: Quote, prices: Record<string, Price>, counted = quoteRows(p, q)): Sums {
  const skip = new Set(q.skip)
  const rows: PricedRow[] = counted.map((r) => {
    const own = prices[r.key]
    const qty = q.qty?.[r.key] ?? r.qty
    const off = skip.has(r.key)
    const mins = own?.mins ?? usualMins(r)
    return { ...r, counted: r.qty, qty, off, cost: own?.cost, mins, guess: own?.mins === undefined, materials: off ? 0 : pence(qty * (own?.cost ?? 0) * (1 + q.markup / 100)), labour: off ? 0 : (qty * mins) / 60 }
  })
  const on = rows.filter((r) => !r.off)
  const autoHours = on.reduce((a, r) => a + r.labour, 0)
  // charged by the half hour, as it would be written down
  const hours = q.hours ?? Math.ceil(autoHours * 2 - 1e-6) / 2
  const each = autoHours > 0 ? (hours * q.rate) / autoHours : 0
  for (const r of rows) r.labour = pence(r.labour * each)
  const cost = pence(on.reduce((a, r) => a + r.qty * (r.cost ?? 0), 0))
  const materials = pence(on.reduce((a, r) => a + r.materials, 0))
  const labour = pence(hours * q.rate)
  const extras = pence(q.lines.reduce((a, l) => a + pence(l.qty * l.price), 0))
  const discount = pence(q.discount ?? 0)
  const net = pence(materials + labour + extras - discount)
  const vat = pence((net * (q.vat ?? 0)) / 100)
  return { rows, autoHours, hours, cost, materials, labour, extras, discount, net, vat, total: pence(net + (q.reverse ? 0 : vat)), unpriced: on.filter((r) => r.cost === undefined && r.group !== 'connector').length, margin: pence(net - cost) }
}

const four = (n: number) => String(n).padStart(4, '0')

/** A quote for this job, starting from how the last one was set out. */
export function newQuote(t: Trade): Quote {
  return { id: uid(), number: `Q${four(t.quoteSeq)}`, date: localToday(), validDays: t.validDays, lines: [], rate: t.rate, markup: t.markup, ...(t.vat !== undefined ? { vat: t.vat } : {}), ...(t.reverse ? { reverse: true } : {}), detail: t.detail, terms: t.terms }
}

export const newLine = (): Quote['lines'][number] => ({ id: uid(), text: '', qty: 1, price: 0 })

export function makeInvoice(q: Quote, t: Trade): void {
  q.invoice = { number: `INV${four(t.invoiceSeq)}`, date: localToday(), dueDays: t.dueDays }
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  if (isNaN(d.getTime())) return iso
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/**
 * Bring the price to the one that was agreed, when the drawing has moved on since: one line of its
 * own, so that nothing else on the quote changes.
 */
export function chargeAgreed(q: Quote, now: Sums): void {
  if (!q.sent) return
  const id = 'agreed'
  const old = q.lines.find((l) => l.id === id)
  const gap = q.sent.total - now.total
  const net = q.vat !== undefined && !q.reverse ? gap / (1 + q.vat / 100) : gap
  const price = pence((old?.price ?? 0) + net)
  q.lines = q.lines.filter((l) => l.id !== id)
  if (price) q.lines.push({ id, text: 'Adjustment to the agreed price', qty: 1, price })
}

/** The electrician's own way of pricing, with anything never set filled in. */
export const tradeOf = (s: Settings): Trade => ({ ...defaultTrade(), ...s.trade })
