// What the job comes to: the take-off priced from the electrician's own price list, the time to
// fit it, anything added by hand, the mark-up and the VAT — for a quote, and for the invoice after it.

import { pointKind } from './catalog'
import { includedIn, proposedIn, whereIn } from './included'
import { takeOff, type MatRow } from './materials'
import { uid } from './ops'
import { localToday } from './progress'
import { proposedAt, proposedRows } from './proposed'
import { who } from '../platform/who'
import type { Bank, HeldRow, Price, Project, Quote, Settings, Trade } from './types'

export const defaultTrade = (): Trade => ({ prices: {}, rate: 45, markup: 15, validDays: 30, dueDays: 14, detail: 'sections', terms: '', payTo: '', quoteSeq: 1, invoiceSeq: 1 })

/** Minutes to first- and second-fix one of each, to start from: a rough guess until the electrician puts in a figure of their own. */
const KIND_MINS: Record<string, number> = {
  downlight: 25, batten: 35, 'high-bay': 60, 'strip-light': 45, 'ceiling-fan': 60, 'ceiling-fan-light': 60, jb: 15, 'grid-switch': 60, bond: 45, 'earth-rod': 45, shower: 90, ev: 180, 'ev-post': 240, inverter: 180, battery: 180, 'heat-pump': 180,
  'air-con': 180, ufh: 120, 'wiring-centre': 90, 'lamp-post': 180, 'flood-mast': 240, 'fan-isolator': 25, data: 35, tv: 35, 'data-cabinet': 90, 'alarm-panel': 90, 'fire-panel': 180, 'bell-box': 45, extractor: 60,
}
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
/** To the nearest pound, where it is only to give an idea. */
export const pounds = (n: number): string => money(Math.round(n)).slice(0, -3)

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

const counts = new WeakMap<Project, Map<string, MatRow[]>>()
/** What a quote is for, counted: everything on the drawing, its circuits alone, or work that is only shown there so far. */
export function quoteRows(p: Project, q: Pick<Quote, 'covers' | 'plain' | 'proposes'>): MatRow[] {
  if (q.plain) return []
  if (q.proposes) return proposedRows(p, q.proposes)
  const count = () => takeOff(p, q.covers ? new Set(q.covers) : undefined)
  // one that can still be changed is counted afresh each time
  if (!Object.isFrozen(p)) return count()
  let mine = counts.get(p)
  if (!mine) counts.set(p, (mine = new Map()))
  const key = q.covers ? `:${q.covers.join()}` : ''
  let rows = mine.get(key)
  if (!rows) mine.set(key, (rows = count()))
  return rows
}

type Prices = Record<string, Price>

/** What has been put against something: its own price and time, or those of the plainer thing it is made from until it has some. */
export function priceOf(prices: Prices, r: Pick<MatRow, 'key' | 'plain'>): Price | undefined {
  const own = prices[r.key]
  const plain = r.plain ? prices[r.plain] : undefined
  return own && plain ? { cost: own.cost ?? plain.cost, mins: own.mins ?? plain.mins } : (own ?? plain)
}

/** What was counted, with the price of each and the time to fit it. */
const withPrice = (counted: readonly MatRow[], prices: Prices): HeldRow[] =>
  counted.map(({ plain, ...r }) => {
    const own = priceOf(prices, { key: r.key, plain })
    return { ...r, ...(own?.cost !== undefined ? { cost: own.cost } : {}), mins: own?.mins ?? usualMins(r), ...(own?.mins === undefined ? { guess: true as const } : {}) }
  })

/** Whether it, or its invoice, has gone out to somebody. */
export const isOut = (q: Pick<Quote, 'sent' | 'invoice'>): boolean => !!(q.sent || q.invoice?.sent || q.invoice?.total !== undefined)

/** Worked out by somebody else: a colleague, or another company whose job it is. It goes by their prices, and is paid to them. */
export const byOthers = (p: Pick<Project, 'from'>, q: Pick<Quote, 'held'>): boolean => (q.held?.by || (p.from ? 'them' : who())) !== who()

const theirPrices = (q: Quote): Prices => Object.fromEntries((q.held?.rows ?? []).map((r) => [r.key, { cost: r.cost, ...(r.guess ? {} : { mins: r.mins }) }]))

/**
 * What it comes to. One that has been sent goes by what was counted then; anything else by the drawing as it
 * is, at the prices of whoever made it. Counting takes longer than adding up, so what has been counted already
 * can be handed in.
 */
export const priceUp = (p: Project, q: Quote, prices: Prices, counted?: readonly MatRow[]): Sums =>
  addUp(q, isOut(q) && q.held ? q.held.rows : withPrice(counted ?? quoteRows(p, q), byOthers(p, q) ? theirPrices(q) : prices))

/** What it would come to from the drawing as it is now and these prices, whatever it was sent at and whoever made it. */
export const priceNow = (p: Project, q: Quote, prices: Prices, counted?: readonly MatRow[]): Sums => addUp(q, withPrice(counted ?? quoteRows(p, q), prices))

function addUp(q: Quote, all: readonly HeldRow[]): Sums {
  const skip = new Set(q.skip)
  const rows: PricedRow[] = all.map(({ guess, ...r }) => {
    const qty = q.qty?.[r.key] ?? r.qty
    const off = skip.has(r.key)
    return { ...r, counted: r.qty, qty, off, guess: !!guess, materials: off ? 0 : pence(qty * (r.cost ?? 0) * (1 + q.markup / 100)), labour: off ? 0 : (qty * r.mins) / 60 }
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

/** What these sums were worked from, to be kept with the quote. */
export const heldOf = (as: Sums, t: Trade): NonNullable<Quote['held']> => ({
  ...(who() ? { by: who() } : {}),
  rows: as.rows.map((r) => ({ key: r.key, group: r.group, label: r.label, ...(r.kind ? { kind: r.kind } : {}), qty: r.counted, ...(r.cost !== undefined ? { cost: r.cost } : {}), mins: r.mins, ...(r.guess ? { guess: true as const } : {}) })),
  ...(t.bank ? { bank: t.bank } : {}),
  ...(t.payTo ? { payTo: t.payTo } : {}),
  ...(t.vatNo ? { vatNo: t.vatNo } : {}),
})

/** Keep it at what these came to. One that somebody else made stays theirs, unless it is taken over. */
export function hold(p: Project, q: Quote, as: Sums, t: Trade, takeOver = false): void {
  const mine = heldOf(as, t)
  q.held = takeOver || !byOthers(p, q) ? mine : { ...q.held, rows: mine.rows }
  keepWhere(p, q)
}
/** Where it all is goes with what was counted. */
function keepWhere(p: Project, q: Quote): void {
  const h = q.held!
  delete h.where
  delete h.at
  if (q.plain) return
  if (q.proposes) h.at = proposedAt(p, q.proposes)
  else h.where = whereIn(p, q.covers)
}

/** What is included, in the customer's words: as they were typed, or else worked out from what is in the price. */
export const included = (p: Project, q: Quote, sum: Pick<Sums, 'rows'>): string => q.includes ?? workedOut(p, q, sum)
/** The same whatever was typed. The rooms of one that has been sent are the ones it was sent with. */
export function workedOut(p: Project, q: Quote, sum: Pick<Sums, 'rows'>): string {
  const then = isOut(q) ? q.held : undefined
  if (q.proposes && !q.plain) return proposedIn(q.detail, sum.rows, then?.at ?? proposedAt(p, q.proposes))
  return includedIn(q.detail, sum.rows, q.plain ? '' : (then?.where ?? whereIn(p, q.covers)))
}

/** What it is of has been changed by hand, after it was sent: it is counted again, at the prices it had. */
export function recount(p: Project, q: Quote, prices: Prices): void {
  if (!isOut(q) || !q.held) return
  q.held.rows = withPrice(quoteRows(p, q), { ...(byOthers(p, q) ? {} : prices), ...theirPrices(q) })
  keepWhere(p, q)
}

/** How an invoice is to be paid. */
export type Pay = Pick<Trade, 'bank' | 'payTo'>
/** Where it is to be paid, and the VAT number on it: one's own, or those of whoever made it. */
export const paidTo = (p: Pick<Project, 'from'>, q: Quote, t: Trade): Pay & { vatNo?: string } => (byOthers(p, q) ? { bank: q.held?.bank, payTo: q.held?.payTo ?? '', vatNo: q.held?.vatNo } : { bank: t.bank, payTo: t.payTo, vatNo: t.vatNo })

/** A sort code as it is written on a card. Anything else is left as it was typed. */
export const neatSort = (x: string): string => (/^[\d\s-]+$/.test(x) && x.replace(/\D/g, '').length === 6 ? x.replace(/\D/g, '').replace(/(..)(..)(..)/, '$1-$2-$3') : x.trim())
/** The account, a line at a time, with what each is called. */
export const bankLines = ({ bank }: Pay): [string, string][] =>
  ([['Account name', bank?.name], ['Bank', bank?.at], ['Sort code', bank?.sort && neatSort(bank.sort)], ['Account number', bank?.account]] as const).flatMap(([name, x]) => (x?.trim() ? [[name, x.trim()]] : []))
/** Whether an invoice says how it is to be paid. */
export const saysHow = (x: Pay): boolean => bankLines(x).length > 0 || !!x.payTo.trim()
/** The same in words, to go in a message. `no`: the invoice, to be put with the money. */
export const howToPay = (x: Pay, no: string): string => {
  const bank = bankLines(x)
  return [...bank.map((b) => b.join(': ')), bank.length ? `Reference: ${no}` : '', x.payTo.trim()].filter(Boolean).join('\n')
}

/** The app's own numbers: Q0012, INV0012. */
export const numberFor = (kind: 'quote' | 'invoice', n: number): string => `${kind === 'invoice' ? 'INV' : 'Q'}${String(n).padStart(4, '0')}`

/** A quote for this job, starting from how the last one was set out. */
export function newQuote(t: Trade): Quote {
  return { id: uid(), number: numberFor('quote', t.quoteSeq), date: localToday(), validDays: t.validDays, lines: [], rate: t.rate, markup: t.markup, ...(t.vat !== undefined ? { vat: t.vat } : {}), ...(t.reverse ? { reverse: true } : {}), detail: t.detail, terms: t.terms }
}

export const newLine = (): Quote['lines'][number] => ({ id: uid(), text: '', qty: 1, price: 0 })

export function makeInvoice(q: Quote, t: Trade): void {
  q.invoice = { number: numberFor('invoice', t.invoiceSeq), date: localToday(), dueDays: t.dueDays }
}

/** One that has not gone yet has the date of the day it goes, unless a date was put on it by hand. `kind`: which half of it is going. */
export function goesOn(q: Quote, kind: 'quote' | 'invoice', today: string): Quote {
  if (kind === 'invoice') return !q.invoice || q.invoice.sent || q.invoice.dated || q.invoice.date === today ? q : { ...q, invoice: { ...q.invoice, date: today } }
  return q.sent || q.dated || q.date === today ? q : { ...q, date: today }
}

/** A quote that has run out, or is about to, stands for this long from today. The date on it is still the day it was given. */
export function standsFor(q: Quote, days: number, today: string): void {
  q.validDays = Math.round((Date.parse(`${addDays(today, days)}T12:00:00Z`) - Date.parse(`${q.date}T12:00:00Z`)) / 86400000)
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  if (isNaN(d.getTime())) return iso
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Whether two sums of money are different ones. */
export const differs = (a: number, b: number): boolean => Math.abs(a - b) > 0.004

/**
 * Bring the price to the one that was agreed, when its figures have been changed since: one line of its
 * own, so that nothing else on the quote changes.
 */
export function chargeAgreed(q: Quote, now: Sums, agreed = q.sent?.total): void {
  if (agreed === undefined) return
  const id = 'agreed'
  const old = q.lines.find((l) => l.id === id)
  // from the sum before VAT that comes to exactly that: worked from the difference it can be a penny out
  const net = q.vat !== undefined && !q.reverse ? pence(agreed / (1 + q.vat / 100)) : agreed
  const price = pence((old?.price ?? 0) + net - now.net)
  q.lines = q.lines.filter((l) => l.id !== id)
  if (price) q.lines.push({ id, text: 'Adjustment to the agreed price', qty: 1, price })
  // with VAT put on since, there may be no sum that comes to it to the penny: the nearest is what was agreed
  const comes = pence(net + (q.reverse ? 0 : pence((net * (q.vat ?? 0)) / 100)))
  if (!differs(comes, agreed)) return
  if (q.sent?.total === agreed) q.sent.total = comes
  if (q.invoice?.total === agreed) q.invoice.total = comes
}

/** The electrician's own way of pricing, with anything never set filled in. */
export const tradeOf = (s: Settings): Trade => ({ ...defaultTrade(), ...s.trade })
