// The quotes and invoices of a job, and of all the jobs together: which there are, what each has come
// to, and where it has got to. A quote and the invoice made from it are kept as one, so that they never
// come to different amounts by accident; an invoice that never had a quote is one on its own.

import { uid } from './ops'
import { localToday, moveOn } from './progress'
import { addDays, makeInvoice, newQuote, priceUp } from './quote'
import type { ID, Party, PaperLine, Project, ProjectMeta, Quote, Trade } from './types'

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
  if (p.quote && paperId(p.quote) === id) delete p.quote
  p.quotes = p.quotes?.filter((q) => paperId(q) !== id)
  if (!p.quotes?.length) delete p.quotes
}

/** The same again under a new number: not sent, not answered, not paid. */
export function copyPaper(p: Project, id: ID, t: Trade): Quote | undefined {
  const was = papersOf(p).find((q) => paperId(q) === id)
  if (!was) return undefined
  const { sent: _s, accepted: _a, declined: _d, invoice: _i, answered: _n, ...rest } = JSON.parse(JSON.stringify(was)) as Quote
  const { id: own, number, date } = newQuote(t)
  const q: Quote = { ...rest, id: own, number: was.direct ? '' : number, date, lines: rest.lines.map((l) => ({ ...l, id: uid() })) }
  if (was.direct) makeInvoice(q, t)
  if (p.quote) (p.quotes ??= []).push(q)
  else p.quote = q
  return q
}

/** A quote or an invoice for somebody there is no job for: kept as a job of its own, which can become a whole one later. */
export function paperJob(p: Project, client: Partial<Party>, title: string): void {
  p.only = 'paper'
  p.client = { ...p.client, ...client }
  p.name = title.trim() || client.name?.trim() || p.name
}

// ───────────────────────── where each has got to ─────────────────────────

export type QuoteStep = 'draft' | 'sent' | 'accepted' | 'declined'
export type InvoiceStep = 'draft' | 'sent' | 'paid'

export const quoteStep = (q: Pick<Quote, 'sent' | 'accepted' | 'declined'>): QuoteStep => (q.accepted ? 'accepted' : q.declined ? 'declined' : q.sent ? 'sent' : 'draft')
export const invoiceStep = (q: Quote, total: number): InvoiceStep => (q.invoice && isPaid(q.invoice, total) ? 'paid' : q.invoice?.sent ? 'sent' : 'draft')
export const isPaid = (i: { paid?: number }, total: number): boolean => i.paid !== undefined && i.paid >= total - 0.004

/** Say where a quote has got to. Any of them can be gone to from any other, so a wrong tap is put right with another tap. */
export function setQuoteStep(p: Project, q: Quote, to: QuoteStep, total: number, today = localToday()): void {
  const had = quoteStep(q)
  if (to === 'draft') delete q.sent
  else q.sent ??= { at: today, total }
  if (to === 'accepted') q.accepted ??= today
  else delete q.accepted
  if (to === 'declined') q.declined ??= today
  else delete q.declined
  // the job goes along with it, and comes back with it if that is as far as it had got
  if (to === 'accepted') moveOn(p, 'booked')
  else if (to !== 'draft') {
    if (had === 'accepted' && p.status === 'booked') p.status = 'quoted'
    moveOn(p, 'quoted')
  } else if (p.status === 'quoted' || (had === 'accepted' && p.status === 'booked')) delete p.status
}

export function setInvoiceStep(p: Project, q: Quote, to: InvoiceStep, total: number, today = localToday()): void {
  const i = q.invoice
  if (!i) return
  const was = invoiceStep(q, total)
  if (to === 'paid' && was !== 'paid') {
    // what had been paid already is kept, in case this was a slip
    if (i.paid) i.before = i.paid
    i.paid = total
  } else if (to !== 'paid' && was === 'paid') {
    if (i.before) i.paid = i.before
    else delete i.paid
    delete i.before
  }
  if (to === 'draft') delete i.sent
  else i.sent ??= today
  if (to === 'paid') moveOn(p, 'paid')
  else {
    if (p.status === 'paid') p.status = 'invoiced'
    if (to === 'sent') moveOn(p, 'invoiced')
    else if (p.status === 'invoiced') p.status = 'finished'
  }
}

// ───────────────────────── all of them, in one list ─────────────────────────

/** A line for each quote, kept with the job's own line so that a list of them all does not mean opening every job. */
export function linesOf(p: Project, t: Trade): PaperLine[] {
  return papersOf(p).map((q) => {
    const total = priceUp(p, q, t.prices).total
    return {
      id: paperId(q),
      title: q.title ?? '',
      no: q.number,
      date: q.date,
      until: addDays(q.date, q.validDays),
      total,
      ...(q.direct ? { direct: true as const } : {}),
      step: quoteStep(q),
      ...(q.sent ? { sent: q.sent.at } : {}),
      ...(q.accepted || q.declined ? { answer: q.accepted ?? q.declined } : {}),
      ...(q.answered ? { answered: q.answered } : {}),
      ...(q.invoice ? { invoice: { no: q.invoice.number, date: q.invoice.date, due: addDays(q.invoice.date, q.invoice.dueDays), step: invoiceStep(q, total), paid: q.invoice.paid ?? 0 } } : {}),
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
      const row = (kind: PaperKind): PaperRow => ({
        key: `${job.id}:${line.id}:${kind}`,
        kind,
        job,
        line,
        title,
        who: job.clientName,
        no: kind === 'invoice' ? line.invoice!.no : line.no,
        date: kind === 'invoice' ? line.invoice!.date : line.date,
        total: line.total,
        left: kind === 'invoice' ? Math.max(0, Math.round((line.total - line.invoice!.paid) * 100) / 100) : 0,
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

/** What is out there: asked for and not answered, owed, and owed for too long. */
export function owing(rows: PaperRow[]): { waiting: number; owed: number; late: number } {
  const sum = (s: PaperState[], f: (r: PaperRow) => number) => Math.round(rows.filter((r) => s.includes(r.state)).reduce((a, r) => a + f(r), 0) * 100) / 100
  return { waiting: sum(['waiting'], (r) => r.total), owed: sum(['owed', 'late'], (r) => r.left), late: sum(['late'], (r) => r.left) }
}
