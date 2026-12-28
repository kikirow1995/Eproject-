import { afterEach, describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { noJob } from './jobstart'
import { newProject } from './ops'
import { addPaper, copyPaper, dropInvoice, dropPaper, findPapers, invoiceStep, keepPrices, linesOf, owing, paperId, paperIn, paperJob, paperRows, papersOf, quoteStep, setInvoiceStep, setPaid, setQuoteStep, setStage } from './papers'
import { noParty } from './party'
import { byOthers, chargeAgreed, hold, makeInvoice, newQuote, paidTo, priceNow, priceUp, tradeOf, type Sums } from './quote'
import { setWho } from '../platform/who'
import type { Project, ProjectMeta } from './types'

const T = () => tradeOf({} as never)
const plain = () => newProject('Job')
/** Two circuits of the demo: enough to count, and quick. */
const SMALL = (() => {
  const p = structuredClone(buildDemo())
  p.circuits = p.circuits.slice(0, 2)
  const on = new Set(p.circuits.map((c) => c.id))
  p.points = p.points.filter((x) => on.has(x.circuitId!))
  p.cables = p.cables.filter((x) => on.has(x.circuitId))
  return p
})()
const small = () => structuredClone(SMALL)
/** Sums that come to this much. */
const comes = (total: number): Sums => priceUp(plain(), { ...newQuote(T()), lines: [{ id: 'x', text: 'Work', qty: 1, price: total }] }, {})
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
    setQuoteStep(p, a, 'accepted', comes(450), T(), '2026-12-01')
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
    setQuoteStep(p, q, 'sent', comes(100), T(), '2026-12-01')
    expect([quoteStep(q), p.status]).toEqual(['sent', 'quoted'])
    setQuoteStep(p, q, 'accepted', comes(100), T(), '2026-12-02')
    expect([quoteStep(q), p.status]).toEqual(['accepted', 'booked'])
    setQuoteStep(p, q, 'declined', comes(100), T(), '2026-12-02')
    expect([quoteStep(q), p.status]).toEqual(['declined', 'quoted'])
    setQuoteStep(p, q, 'draft', comes(100), T())
    expect([quoteStep(q), p.status, q.sent]).toEqual(['draft', undefined, undefined])
  })
  it('puts back what had been paid when "paid" was a slip', () => {
    const p = plain()
    const q = addPaper(p, 'quote', T())
    makeInvoice(q, T())
    q.invoice!.paid = 40
    setInvoiceStep(p, q, 'paid', comes(100), T())
    expect([invoiceStep(q, 100), q.invoice!.paid]).toEqual(['paid', 100])
    setInvoiceStep(p, q, 'sent', comes(100), T())
    expect([invoiceStep(q, 100), q.invoice!.paid]).toEqual(['sent', 40])
  })
})

describe('all of them in one list', () => {
  const job = (name: string, total: number, f: (p: Project) => void) => {
    const p = plain()
    p.id = name
    paperJob(p, { ...noJob(), client: { ...noParty(), name: 'Mrs Test' } }, name)
    const q = addPaper(p, 'quote', T())
    q.date = '2026-12-01'
    q.lines = [{ id: 'a', text: 'Work', qty: 1, price: total }]
    f(p)
    return meta(p)
  }
  const today = '2026-12-20'
  const sent = job('Sent', 100, (p) => setQuoteStep(p, p.quote!, 'sent', comes(100), T(), '2026-12-01'))
  const done = job('Done', 200, (p) => {
    setQuoteStep(p, p.quote!, 'accepted', comes(200), T(), '2026-12-01')
    makeInvoice(p.quote!, T())
    p.quote!.invoice!.date = '2026-12-02'
    p.quote!.invoice!.dueDays = 7
    p.quote!.invoice!.paid = 50
    setInvoiceStep(p, p.quote!, 'sent', comes(200), T(), '2026-12-02')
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

describe('what has been sent stays as it was sent', () => {
  const demo = small
  const priced = (p: Project, each: number) => ({ ...T(), prices: Object.fromEntries(priceUp(p, newQuote(T()), {}).rows.map((r) => [r.key, { cost: each }])) })
  const total = (p: Project, t = T()) => priceUp(p, p.quote!, t.prices).total
  it('whatever happens to the price list and the drawing after that', () => {
    for (const kind of ['quote', 'invoice'] as const) {
      const p = demo()
      const t = priced(p, 10)
      const q = addPaper(p, kind, t)
      const was = priceUp(p, q, t.prices)
      if (kind === 'quote') setQuoteStep(p, q, 'sent', was, t)
      else setInvoiceStep(p, q, 'paid', was, t)
      const dearer = priced(p, 20)
      p.points.splice(0, 5)
      expect(total(p, dearer)).toBe(was.total)
      expect(linesOf(p, dearer)[0]).toMatchObject({ total: was.total, ...(kind === 'invoice' ? { invoice: { step: 'paid' } } : {}) })
      expect(priceNow(p, q, dearer.prices).total).not.toBe(was.total)
      // until it is wanted
      hold(p, q, priceNow(p, q, dearer.prices), dearer, true)
      expect(total(p, dearer)).toBe(priceNow(p, q, dearer.prices).total)
    }
  })
  it('and the invoice comes to what was quoted', () => {
    const p = demo()
    const t = priced(p, 10)
    const q = addPaper(p, 'quote', t)
    const was = priceUp(p, q, t.prices)
    setQuoteStep(p, q, 'accepted', was, t)
    makeInvoice(q, t)
    p.points.splice(0, 5)
    expect(total(p, t)).toBe(was.total)
  })
  it('goes by the drawing again if it had not been sent after all', () => {
    const p = demo()
    const t = priced(p, 10)
    const q = addPaper(p, 'quote', t)
    setQuoteStep(p, q, 'sent', priceUp(p, q, t.prices), t)
    setQuoteStep(p, q, 'draft', priceUp(p, q, t.prices), t)
    expect(q.held).toBeUndefined()
    const dearer = priced(p, 20)
    expect(total(p, dearer)).toBe(priceNow(p, q, dearer.prices).total)
  })
  it('is held from now on if it was sent before that was done', () => {
    const p = demo()
    const t = priced(p, 10)
    const q = addPaper(p, 'invoice', t)
    q.invoice!.sent = '2026-11-01'
    const was = total(p, t)
    const kept = keepPrices(p, t)
    expect(total(kept, priced(p, 20))).toBe(was)
    expect(keepPrices(kept, priced(p, 20))).toBe(kept)
    // one that has not been sent has nothing to keep, with nobody else to open it
    const other = demo()
    addPaper(other, 'quote', t)
    expect(keepPrices(other, t)).toBe(other)
  })
  it('can still be changed by hand, and put back to the penny', () => {
    for (const vat of [undefined, 20, 5, 17.5]) {
      const p = plain()
      const q = addPaper(p, 'quote', T())
      q.vat = vat
      for (let i = 1; i < 60; i++) {
        q.lines = [{ id: 'a', text: 'Work', qty: 1, price: 100 + i * 7.13 }]
        q.sent = { at: '2026-12-01', total: priceUp(p, q, {}).total }
        q.lines[0].price = 250.55
        chargeAgreed(q, priceUp(p, q, {}))
        expect(priceUp(p, q, {}).total).toBe(q.sent.total)
      }
    }
  })
})

describe('a quote somebody else made', () => {
  afterEach(() => setWho(''))
  const mine = { ...T(), payTo: 'My bank', vatNo: 'GB1', bank: { name: 'Me', sort: '112233' } }
  const made = () => {
    setWho('ann')
    const p = small()
    const ann = { ...T(), payTo: 'Ann’s bank', prices: Object.fromEntries(priceUp(p, newQuote(T()), {}).rows.map((r) => [r.key, { cost: 10, mins: 7 }])) }
    addPaper(p, 'invoice', ann)
    return { p: keepPrices(p, ann), ann }
  }
  it('goes by their prices and is paid to them, sent or not', () => {
    const { p, ann } = made()
    const theirs = priceUp(p, p.quote!, ann.prices).total
    setWho('bob')
    expect(byOthers(p, p.quote!)).toBe(true)
    expect(priceUp(p, p.quote!, mine.prices).total).toBe(theirs)
    expect(paidTo(p, p.quote!, mine)).toEqual({ payTo: 'Ann’s bank', vatNo: undefined, bank: undefined })
    // and saving the job does not make it one's own
    expect(keepPrices(p, mine)).toBe(p)
    const d = structuredClone(p)
    setInvoiceStep(d, d.quote!, 'sent', priceUp(d, d.quote!, mine.prices), mine)
    expect(d.quote!.held).toMatchObject({ by: 'ann', payTo: 'Ann’s bank' })
    setWho('ann')
    expect(paidTo(d, d.quote!, ann).payTo).toBe('Ann’s bank')
  })
  it('counts what is on the drawing now, at their prices', () => {
    const { p, ann } = made()
    setWho('bob')
    const d = structuredClone(p)
    d.points.splice(0, 5)
    const now = priceUp(d, d.quote!, mine.prices).total
    setWho('ann')
    expect(now).toBe(priceUp(d, d.quote!, ann.prices).total)
  })
  it('never goes by one’s own bank details on another company’s job', () => {
    setWho('bob')
    const p = { ...plain(), from: { firm: 'f', id: 'j', name: 'Them', company: {} } } as unknown as Project
    const q = addPaper(p, 'invoice', mine)
    expect(paidTo(p, q, mine)).toEqual({ payTo: '', vatNo: undefined })
  })
  it('is brought up to date as its maker works, and an old one is taken on only with a price of one’s own in it', () => {
    setWho('ann')
    const { p, ann } = made()
    const dearer = { ...ann, prices: Object.fromEntries(Object.entries(ann.prices).map(([k, v]) => [k, { ...v, cost: 20 }])) }
    expect(keepPrices(p, dearer).quote!.held!.rows[0].cost).toBe(20)
    const old = structuredClone(p)
    delete old.quote!.held
    setWho('bob')
    expect(keepPrices(old, mine)).toBe(old)
  })
})

describe('the job goes along with what is paid', () => {
  const two = () => {
    const p = plain()
    p.status = 'finished'
    const [a, b] = [addPaper(p, 'invoice', T(), 'Deposit'), addPaper(p, 'invoice', T(), 'The rest')]
    return { p, a, b }
  }
  it('is paid for once every invoice sent is', () => {
    const { p, a, b } = two()
    setInvoiceStep(p, a, 'sent', comes(100), T())
    setInvoiceStep(p, b, 'sent', comes(400), T())
    setInvoiceStep(p, a, 'paid', comes(100), T())
    expect(p.status).toBe('invoiced')
    setPaid(p, b, 399, comes(400), T())
    expect([invoiceStep(b, 400), p.status]).toEqual(['sent', 'invoiced'])
    setPaid(p, b, 400, comes(400), T())
    expect([invoiceStep(b, 400), p.status]).toEqual(['paid', 'paid'])
    setPaid(p, b, undefined, comes(400), T())
    expect([invoiceStep(b, 400), p.status]).toEqual(['sent', 'invoiced'])
  })
  it('takes the invoices that went out along when the job is said to be paid for', () => {
    const { p, a, b } = two()
    a.lines = [{ id: 'x', text: 'Work', qty: 1, price: 100 }]
    setInvoiceStep(p, a, 'sent', comes(100), T())
    expect(setStage(p, 'finished', T())).toEqual([])
    expect(setStage(p, 'paid', T()).map(paperId)).toEqual([paperId(a)])
    // one that was never sent is not asked for, so it is not paid either
    expect([p.status, a.invoice!.paid, b.invoice!.paid]).toEqual(['paid', 100, undefined])
    expect(setStage(p, 'paid', T())).toEqual([])
    setStage(p, undefined, T())
    expect(p.status).toBeUndefined()
  })
  it('comes back when an invoice is deleted, unless there is another', () => {
    const { p, a, b } = two()
    setInvoiceStep(p, a, 'sent', comes(100), T())
    setInvoiceStep(p, b, 'paid', comes(400), T())
    dropInvoice(p, b)
    expect(p.status).toBe('invoiced')
    dropPaper(p, paperId(a))
    expect(p.status).toBe('finished')
    p.status = 'invoiced'
    dropPaper(p, paperId(b))
    // said by hand, and not by the one that went
    expect(p.status).toBe('invoiced')
  })
})
