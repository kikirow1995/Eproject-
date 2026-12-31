// The quotes and invoices of a job, and of all the jobs together: which there are, what each has come
// to, and where it has got to. A quote and the invoice made from it are kept as one, so that they never
// come to different amounts by accident; an invoice that never had a quote is one on its own.

import { fillJob, type JobStart } from './jobstart'
import { uid } from './ops'
import { localToday, moveOn } from './progress'
import { who } from '../platform/who'
import { produce } from 'immer'
import { addDays, byOthers, goesOn, heldOf, hold, isOut, makeInvoice, newQuote, numberFor, priceUp, type Sums } from './quote'
import type { ID, JobStatus, PaperLine, Project, ProjectMeta, Quote, Trade } from './types'

export type PaperKind = 'quote' | 'invoice'

/** One made before a job could have more than one has no id of its own. */
const FIRST = 'main'
export const paperId = (q: Pick<Quote, 'id'>): ID => q.id ?? FIRST

export const papersOf = (p: Pick<Project, 'quote' | 'quotes'>): Quote[] => [...(p.quote ? [p.quote] : []), ...(p.quotes ?? [])]

/** The one asked for, or the first there is. */
export function paperIn(p: Pick<Project, 'quote' | 'quotes'>, id?: ID): Quote | undefined {
  const all = papersOf(p)
  return all.find((q) => paperId(q) === id) ?? all[0]
}

/**
 * Start a quote, or an invoice with no quote before it. The first on a drawn job is priced from the
 * drawing; one after that is usually for something extra, so starts empty.
 */
export function addPaper(p: Project, kind: PaperKind, t: Trade, title = ''): Quote {
  const q: Quote = { ...newQuote(t), ...(title.trim() ? { title: title.trim() } : {}) }
  if (papersOf(p).length || !p.circuits.length) q.plain = true
  if (kind === 'invoice') {
    q.direct = true
    q.number = ''
    makeInvoice(q, t)
  }
  if (p.quote) (p.quotes ??= []).push(q)
  else p.quote = q
  return q
}

export function dropPaper(p: Project, id: ID): void {
  const q = papersOf(p).find((x) => paperId(x) === id)
  if (!q) return
  dropInvoice(p, q)
  if (p.status === 'quoted' && q.sent && !another(p, q, (x) => !!x.sent)) delete p.status
  if (p.quote && paperId(p.quote) === id) delete p.quote
  p.quotes = p.quotes?.filter((q) => paperId(q) !== id)
  if (!p.quotes?.length) delete p.quotes
}

/** Take off the invoice alone. The job is no longer invoiced, or paid for, unless another says so. */
export function dropInvoice(p: Project, q: Quote): void {
  const i = q.invoice
  if (!i) return
  if ((i.sent || i.paid !== undefined) && (p.status === 'invoiced' || p.status === 'paid')) p.status = another(p, q, (x) => !!x.invoice?.sent) ? 'invoiced' : 'finished'
  delete q.invoice
}

/** Put one back as it was, in place of what it has become or, where it has gone, with the rest. */
export function putBack(p: Project, was: Quote): void {
  const id = paperId(was)
  if (p.quote && paperId(p.quote) === id) p.quote = was
  else if (p.quotes?.some((q) => paperId(q) === id)) p.quotes = p.quotes.map((q) => (paperId(q) === id ? was : q))
  else if (p.quote) (p.quotes ??= []).push(was)
  else p.quote = was
}

/** The same again under a new number: not sent, not answered, not paid. */
export function copyPaper(p: Project, id: ID, t: Trade): Quote | undefined {
  const was = papersOf(p).find((q) => paperId(q) === id)
  if (!was) return undefined
  const { sent: _s, accepted: _a, declined: _d, invoice: _i, answered: _n, asked: _q, dated: _t, held: _h, ...rest } = JSON.parse(JSON.stringify(was)) as Quote
  const { id: own, number, date } = newQuote(t)
  // a part of another quote is asked for once: the same again is an invoice like any other
  delete rest.of
  delete rest.part
  // a line for something shown on the drawing goes by that, on each quote it is on
  const q: Quote = { ...rest, id: own, number: was.direct ? '' : number, date, lines: rest.lines.map((l) => (rest.proposes?.includes(l.id) ? l : { ...l, id: uid() })) }
  if (was.direct) makeInvoice(q, t)
  if (p.quote) (p.quotes ??= []).push(q)
  else p.quote = q
  return q
}

/** A quote or an invoice for somebody there is no job for: kept as a job of its own, which can become a whole one later. */
export function paperJob(p: Project, v: JobStart, title: string): void {
  p.only = 'paper'
  fillJob(p, v)
  p.name = title.trim() || p.client.name.trim() || p.name
}

// ───────────────────────── where each has got to ─────────────────────────

export type QuoteStep = 'draft' | 'sent' | 'accepted' | 'declined'
export type InvoiceStep = 'draft' | 'sent' | 'paid'

export const quoteStep = (q: Pick<Quote, 'sent' | 'accepted' | 'declined'>): QuoteStep => (q.accepted ? 'accepted' : q.declined ? 'declined' : q.sent ? 'sent' : 'draft')
export const invoiceStep = (q: Quote, total: number): InvoiceStep => (q.invoice && isPaid(q.invoice, total) ? 'paid' : q.invoice?.sent ? 'sent' : 'draft')
export const isPaid = (i: { paid?: number }, total: number): boolean => i.paid !== undefined && i.paid >= total - 0.004

/** Whether another quote or invoice on the job is one of these. */
const another = (p: Project, q: Quote, is: (x: Quote) => boolean): boolean => papersOf(p).some((x) => paperId(x) !== paperId(q) && is(x))
const paidUp = (q: Quote): boolean => !!q.invoice && isPaid(q.invoice, q.invoice.total ?? 0)

/** What it came to is kept from when it first goes out, so that nothing changed on the drawing or in the price list after that changes it. */
function out(p: Project, q: Quote, now: Sums, t: Trade, had: boolean): void {
  if (!isOut(q)) {
    // with nobody else to open it, one that has not been sent has nothing to keep
    if (!who()) delete q.held
  } else if (!had || !q.held) hold(p, q, now, t)
}

/** Say where a quote has got to. Any of them can be gone to from any other, so a wrong tap is put right with another tap. `now` is what it comes to. */
export function setQuoteStep(p: Project, q: Quote, to: QuoteStep, now: Sums, t: Trade, today = localToday()): void {
  const had = quoteStep(q)
  const gone = isOut(q)
  if (to === 'draft') {
    delete q.sent
    delete q.asked
  } else {
    q.date = goesOn(q, 'quote', today).date
    q.sent ??= { at: today, total: now.total }
  }
  if (to === 'accepted') q.accepted ??= today
  else delete q.accepted
  if (to === 'declined') q.declined ??= today
  else delete q.declined
  // the job goes along with it, and comes back with it if that is as far as it had got
  if (to === 'accepted') moveOn(p, 'booked')
  else if (to !== 'draft') {
    if (had === 'accepted' && p.status === 'booked') p.status = 'quoted'
    moveOn(p, 'quoted')
  } else if ((p.status === 'quoted' || (had === 'accepted' && p.status === 'booked')) && !another(p, q, (x) => !!x.sent)) delete p.status
  out(p, q, now, t, gone)
}

/** The same for an invoice. */
export function setInvoiceStep(p: Project, q: Quote, to: InvoiceStep, now: Sums, t: Trade, today = localToday()): void {
  const i = q.invoice
  if (!i) return
  const was = invoiceStep(q, now.total)
  const gone = isOut(q)
  if (to === 'paid' && was !== 'paid') {
    // what had been paid already is kept, in case this was a slip
    if (i.paid) i.before = i.paid
    i.paid = now.total
  } else if (to !== 'paid' && was === 'paid') {
    if (i.before) i.paid = i.before
    else delete i.paid
    delete i.before
  }
  if (to === 'draft') {
    delete i.sent
    delete i.total
    delete i.asked
  } else {
    i.date = goesOn(q, 'invoice', today).invoice!.date
    i.sent ??= today
    i.total ??= now.total
  }
  jobGoes(p, q, to)
  out(p, q, now, t, gone)
}

/** The job goes along with its invoices: paid for once they all are. */
function jobGoes(p: Project, q: Quote, to: InvoiceStep): void {
  // money asked for on the way says nothing about how far on the work is, until the last of it has been charged for
  if (q.part && p.status !== 'invoiced' && p.status !== 'paid') return
  if (to === 'paid' && !another(p, q, (x) => !!x.invoice?.sent && !paidUp(x))) return moveOn(p, 'paid')
  if (p.status === 'paid') p.status = 'invoiced'
  if (to !== 'draft') moveOn(p, 'invoiced')
  else if (p.status === 'invoiced' && !q.part && !another(p, q, (x) => !!x.invoice?.sent)) p.status = 'finished'
}

/**
 * Say where a job has got to. Once it is said to be paid for, so are the invoices that went out for it, and it is not to be
 * said again on each of them. Gives back which those were.
 */
export function setStage(p: Project, to: JobStatus | undefined, t: Trade, today = localToday()): Quote[] {
  const paid: Quote[] = []
  if (to === 'paid')
    for (const q of papersOf(p)) {
      const now = sumsFor(p, q, 'invoice', t.prices)
      if (!q.invoice?.sent || invoiceStep(q, now.total) === 'paid') continue
      setInvoiceStep(p, q, 'paid', now, t, today)
      paid.push(q)
    }
  if (to) p.status = to
  else delete p.status
  return paid
}

// ───────────────────────── money asked for on the way ─────────────────────────

/** The deposits and part payments that have been asked for on a quote, each on an invoice of its own. */
export const partsOf = (p: Pick<Project, 'quote' | 'quotes'>, q: Quote): Quote[] => papersOf(p).filter((x) => x.of === paperId(q) && x !== q && !!x.invoice)

/** What an invoice comes to, and what is taken off it because it has been asked for already. */
export interface Bill extends Sums {
  less: { no: string; part?: Quote['part']; date: string; net: number; total: number }[]
}
const pence = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** The sums on the invoice of a quote: the whole of it, less what has been asked for on the way. Every page, list and PDF goes by this. */
export function billOf(p: Project, q: Quote, sum: Sums, prices: Trade['prices']): Bill {
  const less = partsOf(p, q).map((x) => ({ x, s: priceUp(p, x, prices) }))
  const off = (f: (s: Sums) => number) => less.reduce((a, { s }) => a + f(s), 0)
  return {
    ...sum,
    net: pence(sum.net - off((s) => s.net)),
    // what is left of the VAT, not VAT on what is left, so that all of them together come to the quote to the penny
    vat: pence(sum.vat - off((s) => s.vat)),
    total: pence(sum.total - off((s) => s.total)),
    less: less.map(({ x, s }) => ({ no: x.invoice!.number, ...(x.part ? { part: x.part } : {}), date: x.invoice!.date, net: s.net, total: s.total })),
  }
}

/** What this one comes to, as a quote or as an invoice. */
export const sumsFor = (p: Project, q: Quote, kind: PaperKind, prices: Trade['prices']): Sums => (kind === 'invoice' ? billOf(p, q, priceUp(p, q, prices), prices) : priceUp(p, q, prices))

/**
 * Ask for some of a quote now: a deposit before the work starts, or a part of it as it goes. An invoice of its own, with
 * the same VAT as the quote, which the last invoice takes off. `net` is before VAT.
 */
export function addPart(p: Project, q: Quote, part: NonNullable<Quote['part']>, net: number, text: string, t: Trade): Quote {
  const x = addPaper(p, 'invoice', t, q.title)
  Object.assign(x, { plain: true, of: paperId(q), part, detail: 'total', terms: '', lines: [{ id: uid(), text, qty: 1, price: pence(net) }] })
  delete x.vat
  delete x.reverse
  if (q.vat !== undefined) x.vat = q.vat
  if (q.reverse) x.reverse = true
  return x
}

// ───────────────────────── hours from the daily log ─────────────────────────

/** The days in the log that are on no invoice yet. Those of an invoice that has been deleted are free again. */
const unbilled = (p: Project) => (p.progress?.days ?? []).filter((d) => d.hours > 0 && !(d.billed && papersOf(p).some((x) => paperId(x) === d.billed)))
export const hoursToBill = (p: Project): number => Math.round(unbilled(p).reduce((a, d) => a + d.hours, 0) * 100) / 100

/** Put them on this invoice, on top of any hours already on it. `add` is false where they are only to be left off. */
export function billHours(p: Project, q: Quote, add = true): void {
  if (add) q.hours = pence((q.hours ?? 0) + hoursToBill(p))
  for (const d of unbilled(p)) d.billed = paperId(q)
}

/** What has been paid so far, typed in. Once that is all of it, it is paid, and it stops being if the figure is put right. */
export function setPaid(p: Project, q: Quote, paid: number | undefined, now: Sums, t: Trade): void {
  const i = q.invoice
  if (!i) return
  const was = invoiceStep(q, now.total)
  const gone = isOut(q)
  if (paid) i.paid = paid
  else delete i.paid
  delete i.before
  const is = invoiceStep(q, now.total)
  if (is === 'paid') i.total ??= now.total
  else if (!i.sent) delete i.total
  if (is !== was) jobGoes(p, q, is)
  out(p, q, now, t, gone)
}

/**
 * What each quote goes by is kept on it, so that it comes to the same for a colleague who opens the job as it
 * does for whoever made it. Gives back the job as it is if there is nothing to bring up to date.
 */
export function keepPrices(p: Project, t: Trade): Project {
  if (p.shared) return p
  const next = papersOf(p).map((q) => {
    // with no accounts there is nobody else, and only what has been sent needs keeping
    if (byOthers(p, q) || (isOut(q) ? !!q.held : !who())) return undefined
    const now = priceUp(p, q, t.prices)
    // one from before this was kept may be a colleague's: it is one's own if there is a price of one's own in it
    if (!q.held && who() && !now.rows.some((r) => r.cost !== undefined)) return undefined
    const held = heldOf(now, t)
    return JSON.stringify(held) === JSON.stringify(q.held) ? undefined : held
  })
  if (!next.some((x) => x)) return p
  return produce(p, (d) => papersOf(d).forEach((q, i) => next[i] && (q.held = next[i])))
}

// ───────────────────────── all of them, in one list ─────────────────────────

/** A line for each quote, kept with the job's own line so that a list of them all does not mean opening every job. */
export function linesOf(p: Project, t: Trade): PaperLine[] {
  return papersOf(p).map((q) => {
    const sum = priceUp(p, q, t.prices)
    const { total, net } = sum
    const bill = q.invoice && billOf(p, q, sum, t.prices)
    return {
      id: paperId(q),
      title: q.title ?? '',
      no: q.number,
      date: q.date,
      until: addDays(q.date, q.validDays),
      total,
      net,
      ...(q.direct ? { direct: true as const } : {}),
      step: quoteStep(q),
      ...(q.sent ? { sent: q.sent.at } : {}),
      ...(q.accepted || q.declined ? { answer: q.accepted ?? q.declined } : {}),
      ...(q.answered ? { answered: q.answered } : {}),
      ...(q.asked ? { asked: q.asked } : {}),
      ...(q.of ? { of: q.of } : {}),
      ...(q.invoice && bill
        ? {
            invoice: {
              no: q.invoice.number,
              date: q.invoice.date,
              due: addDays(q.invoice.date, q.invoice.dueDays),
              step: invoiceStep(q, bill.total),
              paid: q.invoice.paid ?? 0,
              ...(bill.less.length ? { total: bill.total, net: bill.net } : {}),
              ...(q.invoice.asked ? { asked: q.invoice.asked } : {}),
            },
          }
        : {}),
    }
  })
}

export type PaperState = 'draft' | 'waiting' | 'accepted' | 'invoiced' | 'declined' | 'old' | 'owed' | 'late' | 'paid'
export const STATE_WORD: Record<PaperState, string> = { draft: 'Not sent', waiting: 'Waiting for an answer', accepted: 'Accepted', invoiced: 'Invoiced', declined: 'They said no', old: 'Out of date', owed: 'To be paid', late: 'Overdue', paid: 'Paid' }

export interface PaperRow {
  key: string
  kind: PaperKind
  job: ProjectMeta
  line: PaperLine
  no: string
  /** What it is for, in the words on it. */
  title: string
  who: string
  date: string
  total: number
  /** Still to come in, for an invoice. */
  left: number
  state: PaperState
}

const stateOf = (l: PaperLine, kind: PaperKind, today: string): PaperState => {
  if (kind === 'invoice') return l.invoice!.step === 'paid' ? 'paid' : l.invoice!.step === 'draft' ? 'draft' : l.invoice!.due < today ? 'late' : 'owed'
  // it has been charged for: whatever was or was not said to it, nothing is waited for
  if (l.invoice && l.step !== 'declined') return 'invoiced'
  return l.step === 'sent' ? (l.until < today ? 'old' : 'waiting') : l.step
}

/** Every quote and every invoice on the device, the newest first. */
export function paperRows(index: readonly ProjectMeta[], today = localToday()): PaperRow[] {
  const out: PaperRow[] = []
  for (const job of index) {
    if (job.sharedBy) continue
    for (const line of job.papers ?? []) {
      const title = line.title || job.name
      const comes = (kind: PaperKind) => (kind === 'invoice' ? (line.invoice!.total ?? line.total) : line.total)
      const row = (kind: PaperKind): PaperRow => ({
        key: `${job.id}:${line.id}:${kind}`,
        kind,
        job,
        line,
        title,
        who: job.clientName,
        no: kind === 'invoice' ? line.invoice!.no : line.no,
        date: kind === 'invoice' ? line.invoice!.date : line.date,
        total: comes(kind),
        left: kind === 'invoice' ? Math.max(0, Math.round((comes(kind) - line.invoice!.paid) * 100) / 100) : 0,
        state: stateOf(line, kind, today),
      })
      if (line.invoice) out.push(row('invoice'))
      if (!line.direct) out.push(row('quote'))
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no, 'en', { numeric: true }))
}

export function findPapers(rows: PaperRow[], typed: string): PaperRow[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return rows
  return rows.filter((r) => {
    const all = `${r.no} ${r.title} ${r.who} ${r.job.name} ${r.job.siteAddress} ${r.job.ref} ${STATE_WORD[r.state]}`.toLowerCase()
    return words.every((w) => all.includes(w))
  })
}

/** The numbers that more than one of the same sort has: two devices that were both without a signal can give out the same one. */
export function usedTwice(rows: readonly PaperRow[]): Set<string> {
  const by = new Map<string, string[]>()
  for (const r of rows) if (r.no.trim()) by.set(`${r.kind}:${r.no.trim().toLowerCase()}`, [...(by.get(`${r.kind}:${r.no.trim().toLowerCase()}`) ?? []), r.key])
  return new Set([...by.values()].filter((x) => x.length > 1).flat())
}

/** The first number from this one on that nothing here has. Everybody in a firm counts from their own, and a colleague may have used some. */
export function freeSeq(index: readonly ProjectMeta[], kind: PaperKind, from: number): number {
  const has = new Set(index.flatMap((m) => (m.sharedBy ? [] : (m.papers ?? []).map((l) => (kind === 'invoice' ? l.invoice?.no : l.direct ? undefined : l.no)?.trim().toLowerCase()))))
  let n = from
  while (has.has(numberFor(kind, n).toLowerCase())) n++
  return n
}

/** What is out there: asked for and not answered, whether or not it still stands, owed, and owed for too long. */
export function owing(rows: readonly PaperRow[]): { waiting: number; owed: number; late: number } {
  const sum = (s: PaperState[], f: (r: PaperRow) => number) => Math.round(rows.filter((r) => s.includes(r.state)).reduce((a, r) => a + f(r), 0) * 100) / 100
  return { waiting: sum(['waiting', 'old'], (r) => r.total), owed: sum(['owed', 'late'], (r) => r.left), late: sum(['late'], (r) => r.left) }
}
