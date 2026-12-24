import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { newProject } from './ops'
import { addPaper, copyPaper, dropPaper, findPapers, invoiceStep, linesOf, owing, paperId, paperIn, paperJob, paperRows, papersOf, quoteStep, setInvoiceStep, setQuoteStep } from './papers'
import { makeInvoice, priceUp, tradeOf } from './quote'
import type { Project, ProjectMeta } from './types'

const T = () => tradeOf({} as never)
const plain = () => newProject('Job')
const meta = (p: Project, more: Partial<ProjectMeta> = {}) => ({ id: p.id, name: p.name, clientName: p.client.name, siteAddress: p.siteAddress, ref: p.ref, papers: linesOf(p, T()), ...more }) as ProjectMeta

describe('several quotes and invoices on one job', () => {
  it('prices the first from the drawing, and starts the next one empty', () => {
    const p = structuredClone(buildDemo())
    const t = T()
    const a = addPaper(p, 'quote', t)
    const b = addPaper(p, 'quote', t, 'Extra sockets')
    expect(a.plain).toBeUndefined()
    expect(b.plain).toBe(true)
    expect(priceUp(p, b, t.prices).total).toBe(0)
    expect(papersOf(p).map(paperId)).toEqual([paperId(a), paperId(b)])
    expect(paperIn(p, paperId(b))?.title).toBe('Extra sockets')
  })
  it('makes an invoice that never had a quote', () => {
    const p = plain()
    const q = addPaper(p, 'invoice', T(), 'Call-out')
    q.lines = [{ id: 'a', text: 'Call-out', qty: 1, price: 80 }]
    const rows = paperRows([meta(p)])
    expect(rows.map((r) => [r.kind, r.title, r.total, r.state])).toEqual([['invoice', 'Call-out', 80, 'draft']])
  })
  it('takes one off and leaves the rest', () => {
    const p = plain()
    const a = addPaper(p, 'quote', T())
    const b = addPaper(p, 'quote', T())
    dropPaper(p, paperId(a))
    expect(papersOf(p).map(paperId)).toEqual([paperId(b)])
    dropPaper(p, paperId(b))
    expect(papersOf(p)).toEqual([])
    expect('quotes' in p).toBe(false)
  })
  it('copies one as if it had not been sent, and finds the ones made before they had an id', () => {
    const p = plain()
    const a = addPaper(p, 'quote', T())
    delete a.id
    a.lines = [{ id: 'l', text: 'Cooker', qty: 1, price: 450 }]
    setQuoteStep(p, a, 'accepted', 450, '2026-12-01')
    const c = copyPaper(p, paperId(a), T())!
    expect(quoteStep(c)).toBe('draft')
    expect(paperId(c)).not.toBe(paperId(a))
    expect(c.lines[0].price).toBe(450)
    expect(c.lines[0].id).not.toBe('l')
  })
})

describe('where a quote has got to', () => {
  it('goes from any step to any other, and takes the job along', () => {
    const p = plain()
    const q = addPaper(p, 'quote', T())
    setQuoteStep(p, q, 'sent', 100, '2026-12-01')
    expect([quoteStep(q), p.status]).toEqual(['sent', 'quoted'])
    setQuoteStep(p, q, 'accepted', 100, '2026-12-02')
    expect([quoteStep(q), p.status]).toEqual(['accepted', 'booked'])
    setQuoteStep(p, q, 'declined', 100, '2026-12-02')
    expect([quoteStep(q), p.status]).toEqual(['declined', 'quoted'])
    setQuoteStep(p, q, 'draft', 100)
    expect([quoteStep(q), p.status, q.sent]).toEqual(['draft', undefined, undefined])
  })
  it('puts back what had been paid when "paid" was a slip', () => {
    const p = plain()
    const q = addPaper(p, 'quote', T())
    makeInvoice(q, T())
    q.invoice!.paid = 40
    setInvoiceStep(p, q, 'paid', 100)
    expect([invoiceStep(q, 100), q.invoice!.paid]).toEqual(['paid', 100])
    setInvoiceStep(p, q, 'sent', 100)
    expect([invoiceStep(q, 100), q.invoice!.paid]).toEqual(['sent', 40])
  })
})

describe('all of them in one list', () => {
  const job = (name: string, total: number, f: (p: Project) => void) => {
    const p = plain()
    p.id = name
    paperJob(p, { name: 'Mrs Test' }, name)
    const q = addPaper(p, 'quote', T())
    q.date = '2026-12-01'
    q.lines = [{ id: 'a', text: 'Work', qty: 1, price: total }]
    f(p)
    return meta(p)
  }
  const today = '2026-12-20'
  const sent = job('Sent', 100, (p) => setQuoteStep(p, p.quote!, 'sent', 100, '2026-12-01'))
  const done = job('Done', 200, (p) => {
    setQuoteStep(p, p.quote!, 'accepted', 200, '2026-12-01')
    makeInvoice(p.quote!, T())
    p.quote!.invoice!.date = '2026-12-02'
    p.quote!.invoice!.dueDays = 7
    p.quote!.invoice!.paid = 50
    setInvoiceStep(p, p.quote!, 'sent', 200, '2026-12-02')
  })
  it('says what is waited for and what is owed', () => {
    const rows = paperRows([sent, done], today)
    expect(owing(rows)).toEqual({ waiting: 100, owed: 150, late: 150 })
    expect(rows.find((r) => r.title === 'Done' && r.kind === 'quote')?.state).toBe('invoiced')
  })
  it('knows a quote that has run out', () => {
    expect(paperRows([sent], '2027-03-01')[0].state).toBe('old')
  })
  it('is found by who, what or how it stands, and leaves out jobs that are somebody else’s', () => {
    const rows = paperRows([sent, done], today)
    expect(findPapers(rows, 'mrs overdue').map((r) => r.title)).toEqual(['Done'])
    expect(findPapers(rows, 'sent').length).toBeGreaterThan(0)
    expect(paperRows([{ ...sent, sharedBy: { name: 'X' } } as never])).toEqual([])
  })
})
