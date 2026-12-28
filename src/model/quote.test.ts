import { describe, expect, it } from 'vitest'
import { clientLines } from '../print/quotePdf'
import { buildDemo } from './demo'
import { takeOff } from './materials'
import { addDays, chargeAgreed, defaultTrade, howToPay, makeInvoice, money, neatSort, newQuote, priceOf, priceUp, quoteRows, saysHow } from './quote'
import { moveOn } from './progress'
import type { Project, Quote, Settings, Trade } from './types'

const p = buildDemo()
const counted = takeOff(p)
/** Counting is the slow part, and is tested once: the sums are worked from the same count. */
const sums = (q: Quote, t: Trade) => priceUp(p, q, t.prices, counted)
/** A price for everything on the drawing, so that the sums have something to work on. */
const trade = (more: Partial<Trade> = {}): Trade => ({ ...defaultTrade(), prices: Object.fromEntries(counted.map((r, i) => [r.key, { cost: 1.37 + i * 0.73 }])), ...more })
const settings = (t: Trade) => ({ trade: t }) as Settings
const round = (n: number) => Math.round(n * 100) / 100

describe('the price for a job', () => {
  it('counts everything on the drawing, boards included', () => {
    const rows = counted
    expect(rows.filter((r) => r.group === 'item').reduce((a, r) => a + r.qty, 0)).toBe(p.points.length)
    expect(rows.filter((r) => r.group === 'device').reduce((a, r) => a + r.qty, 0)).toBe(p.circuits.length)
    expect(rows.filter((r) => r.group === 'board').reduce((a, r) => a + r.qty, 0)).toBe(p.boards.filter((b) => b.kind !== 'meter').length)
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length)
  })

  it('goes by the price of the plain switch until a two-way one has a price of its own', () => {
    const row = { key: 'item:switch-2way', plain: 'item:switch1' }
    expect(priceOf({}, row)).toBeUndefined()
    expect(priceOf({ 'item:switch1': { cost: 3, mins: 20 } }, row)).toEqual({ cost: 3, mins: 20 })
    expect(priceOf({ 'item:switch1': { cost: 3, mins: 20 }, 'item:switch-2way': { cost: 4.5 } }, row)).toEqual({ cost: 4.5, mins: 20 })
    expect(priceOf({ 'item:switch1': { cost: 3 } }, { key: 'item:dimmer' })).toBeUndefined()
  })

  it('adds up, with and without VAT', () => {
    const t = trade()
    const q: Quote = { ...newQuote(t), lines: [{ id: 'a', text: 'Skip', qty: 2, price: 120.5 }], discount: 50 }
    const s = sums(q, t)
    expect(s.unpriced).toBe(0)
    expect(s.net).toBe(round(s.materials + s.labour + 241 - 50))
    expect(s.total).toBe(s.net)
    expect(s.labour).toBe(round(s.hours * t.rate))
    const v = sums({ ...q, vat: 20 }, t)
    expect(v.total).toBe(round(v.net + round(v.net * 0.2)))
    const r = sums({ ...q, vat: 20, reverse: true }, t)
    expect(r.total).toBe(r.net)
    expect(r.vat).toBe(v.vat)
  })

  it('leaves out what is ticked off, and uses quantities changed by hand', () => {
    const t = trade()
    const q = newQuote(t)
    const [a, b] = counted
    const whole = sums(q, t)
    const s = sums({ ...q, skip: [a.key], qty: { [b.key]: 0 } }, t)
    expect(s.cost).toBe(round(whole.cost - a.qty * t.prices[a.key].cost! - b.qty * t.prices[b.key].cost!))
  })

  it('prices some of the circuits on their own', () => {
    const t = trade()
    const c = p.circuits[0]
    const rows = quoteRows(p, { covers: [c.id] })
    expect(rows.filter((r) => r.group === 'item').reduce((a, r) => a + r.qty, 0)).toBe(p.points.filter((x) => x.circuitId === c.id).length)
    expect(rows.some((r) => r.group === 'board')).toBe(false)
    expect(priceUp(p, { ...newQuote(t), covers: [] }, t.prices).total).toBe(0)
  })

  it('shows the customer lines that come to exactly the price, however they are set out', () => {
    for (const detail of ['total', 'sections', 'lines'] as const)
      for (const hours of [undefined, 0, 17.5]) {
        const t = trade({ markup: 17.5, rate: 43.33 })
        const q: Quote = { ...newQuote(t), detail, hours, lines: [{ id: 'a', text: 'Making good', qty: 3, unit: 'days', price: 99.99 }], discount: 12.34 }
        const lines = clientLines(p, q, settings(t), sums(q, t))
        expect(round(lines.reduce((a, l) => a + (l.amount ?? 0), 0))).toBe(sums(q, t).net)
      }
  })

  it('can be held at the price that was agreed after the drawing has changed', () => {
    for (const vat of [undefined, 20]) {
      const t = trade()
      const q: Quote = { ...newQuote(t), vat, sent: { at: '2026-01-05', total: 3000 } }
      chargeAgreed(q, sums(q, t))
      expect(Math.abs(sums(q, t).total - 3000)).toBeLessThan(0.02)
      // pressed again after another change, it is put right and not added twice
      q.lines.push({ id: 'x', text: 'Extra', qty: 1, price: 100 })
      chargeAgreed(q, sums(q, t))
      expect(q.lines.filter((l) => l.id === 'agreed')).toHaveLength(1)
      expect(Math.abs(sums(q, t).total - 3000)).toBeLessThan(0.02)
    }
  })

  it('numbers quotes and invoices, and works out when they run to', () => {
    const t = trade({ quoteSeq: 12, invoiceSeq: 7 })
    const q = newQuote(t)
    makeInvoice(q, t)
    expect([q.number, q.invoice?.number]).toEqual(['Q0012', 'INV0007'])
    expect(addDays('2026-12-22', 14)).toBe('2027-01-05')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(money(-1234.5)).toBe('−£1,234.50')
  })
})

describe('where the job has got to', () => {
  it('moves on with the quote and the invoice, and never goes back', () => {
    const j = { status: undefined } as unknown as Project
    moveOn(j, 'quoted')
    expect(j.status).toBe('quoted')
    j.status = 'on'
    moveOn(j, 'booked')
    expect(j.status).toBe('on')
    moveOn(j, 'paid')
    expect(j.status).toBe('paid')
  })
})

describe('how an invoice is to be paid', () => {
  it('is said a line at a time, with the number of the invoice, leaving out what was not typed', () => {
    expect(howToPay({ bank: { name: 'Jo Carter', sort: '00 11 22', account: ' 01234567 ' }, payTo: 'Or by card.' }, 'INV0012')).toBe('Account name: Jo Carter\nSort code: 00-11-22\nAccount number: 01234567\nReference: INV0012\nOr by card.')
    expect(howToPay({ payTo: 'Cash on the day' }, 'INV0012')).toBe('Cash on the day')
    expect([saysHow({ payTo: ' ' }), saysHow({ payTo: '', bank: { name: ' ' } }), saysHow({ payTo: '', bank: { account: '1' } })]).toEqual([false, false, true])
    expect(['001122', '00-11-22', '00 11 22', '0011', 'ask me'].map(neatSort)).toEqual(['00-11-22', '00-11-22', '00-11-22', '0011', 'ask me'])
  })
})
