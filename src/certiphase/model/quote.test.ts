import { describe, expect, it } from 'vitest'
import { lineSum, quoteFor, quoteNumber, quotePlace, quoteSaid, quotesOf, quotesOn, quoteSum, quoteTitle, realLines, wordsOf, workOf } from './quote'
import type { Quote } from './types'

const line = (words: string, qty = 1, pence = 1000) => ({ id: words, words, qty, pence })
const quote = (x: Partial<Quote> = {}): Quote => ({ id: 'q', number: 'CQ-27-0001', title: 'Garden lighting', about: '', address: '', postcode: '', client_id: null, job_id: null, lines: [], vat_rate: null, reverse_rate: null, made_on: '2027-01-05', until_on: '2027-02-04', created_at: '1', state: 'sent', ...x }) as Quote

describe('a quote', () => {
  it('comes to what its lines do, with the VAT on all of them together', () => {
    expect(lineSum(line('a', 2.5, 333))).toBe(833)
    const lines = [line('a', 6, 8500), line('less', 1, -3000)]
    expect(quoteSum({ lines, vat_rate: 20, reverse_rate: null })).toEqual({ net: 48000, vat: 9600, reverse: 0, total: 57600 })
    expect(quoteSum({ lines, vat_rate: null, reverse_rate: 20 })).toEqual({ net: 48000, vat: 0, reverse: 9600, total: 48000 })
  })
  it('has numbers of its own, which start again each year', () => {
    expect(quoteNumber([], '2027-01-05')).toBe('CQ-27-0001')
    expect(quoteNumber([{ number: 'CQ-27-0009' }, { number: 'CQ-26-0100' }, { number: 'Q0044' }], '2027-03-01')).toBe('CQ-27-0010')
  })
  it('has run out once its last day has gone by with no answer', () => {
    expect(quoteSaid(quote(), '2027-02-04').name).toBe('Sent')
    expect(quoteSaid(quote(), '2027-02-05').name).toBe('Expired')
    expect(quoteSaid(quote({ state: 'accepted' }), '2027-02-05').name).toBe('Accepted')
  })
  it('is called by its title, or by the first thing on it', () => {
    expect(quoteTitle(quote())).toBe('Garden lighting')
    expect(quoteTitle(quote({ title: ' ', lines: [line(''), line('Six lights\nWith glands')] }))).toBe('Six lights')
    expect(quoteTitle(quote({ title: '' }))).toBe('Untitled quote')
  })
  it('says what is to be done without what it costs, and leaves a discount out of that', () => {
    const q = quote({ about: 'By the path.', lines: [line('Garden lighting'), line('Lights', 6), line('Discount', 1, -500), line('', 1, 0)] })
    expect(realLines(q.lines)).toHaveLength(3)
    expect(workOf(q)).toBe('By the path.\n6 × Lights')
    expect(wordsOf(q)).toBe('Garden lighting\n6 × Lights\nDiscount')
  })
  it('is for where its client is, unless it says somewhere else', () => {
    const c = { address: '12 Hill Road', postcode: 'ZZ1 2AB' }
    expect(quotePlace(quote(), c)).toEqual({ ...c, own: false })
    expect(quotePlace(quote({ address: '4 Mill Lane' }), c)).toEqual({ address: '4 Mill Lane', postcode: '', own: true })
  })
  it('is found for its client and for its job, and the one that was accepted is the one that the job goes by', () => {
    const quotes = Object.fromEntries([quote({ id: 'a', job_id: 'j', made_on: '2027-01-09' }), quote({ id: 'b', job_id: 'j', state: 'accepted' }), quote({ id: 'c', client_id: 'c1' })].map((q) => [q.id, q]))
    expect(quotesOn({ quotes }, 'j').map((q) => q.id)).toEqual(['a', 'b'])
    expect(quoteFor({ quotes }, 'j')!.id).toBe('b')
    expect(quotesOf({ quotes }, 'c1').map((q) => q.id)).toEqual(['c'])
  })
})
