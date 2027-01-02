import { describe, expect, it } from 'vitest'
import { comingIn, STEPS } from './charge'
import { type All, type Money, nothing } from './types'
import { neverInvoiced, type Unpaid, unpaidJobs, WAITS } from './unpaid'

const ON = '2027-01-20'
let n = 0
const row = (x: object) => ({ id: `r${++n}`, created_at: `2027-01-04T09:00:${String(n % 60).padStart(2, '0')}.000Z`, updated_at: '2027-01-04T09:00:00.000Z', ...x })
type Things = Partial<Record<'times' | 'materials' | 'charges' | 'payments', object[]>>
/** Some jobs, each by its name: what is charged for it, how it stands and what is on it. */
function firm(jobs: Record<string, [money: Partial<Money> | null, job: object, things?: Things]>): All {
  const all = nothing()
  for (const [id, [money, job, things = {}]] of Object.entries(jobs)) {
    all.jobs[id] = { ...row({}), id, number: id, title: id, status: 'new', staff: ['me'], client_id: null, returns: 0, finished_at: null, closed_at: null, ...job } as never
    if (money) all.money[id] = { ...row({}), id, basis: 'price', quote_pence: null, rate_pence: null, markup: null, vat_rate: null, invoice_pence: null, vat_pence: null, invoiced_on: null, paid_on: null, due_on: null, reminded_on: null, invoice_number: '', invoice_words: '', reverse_rate: null, papers: [], po_number: '', notes: '', ...money } as never
    for (const [t, list] of Object.entries(things)) for (const x of list ?? []) {
      const r = row({ job_id: id, ...x })
      ;(all[t as 'times'] as Record<string, unknown>)[r.id] = r
    }
  }
  return all
}
const time = (from: string, to: string) => ({ staff_id: 'me', kind: 'job', starts: `2027-01-04T${from}:00.000Z`, ends: `2027-01-04T${to}:00.000Z`, break_mins: 0 })
const HOURLY = { basis: 'hourly' as const, rate_pence: 4500, markup: 15, vat_rate: 20 }
const DONE = { status: 'finished', finished_at: '2027-01-04T16:00:00.000Z' }
const look = (all: All): Unpaid[] => unpaidJobs(all, 20, 14, ON)

describe('what is awaiting payment', () => {
  it('has a job that is done and has never been invoiced, and says so', () => {
    const [x, ...more] = look(firm({ done: [{ quote_pence: 50000 }, DONE] }))
    expect(more).toEqual([])
    expect([x.job, x.in, x.pence, x.why, x.late]).toEqual(['done', { ready: 60000 }, 60000, 'Completed 4 Jan, not invoiced yet', undefined])
  })
  it('has one that is not finished, for the time that has been spent there', () => {
    const [x] = look(firm({ part: [HOURLY, { status: 'unfinished' }, { times: [time('09:00', '13:00')] }] }))
    expect([x.in, x.why, x.also]).toEqual([{ going: 21600 }, 'Part done, £180 before VAT so far', 'Not invoiced yet'])
  })
  it('has one that is only scheduled once somebody has been, and not before', () => {
    const all = firm({ been: [{ quote_pence: 10000 }, { status: 'booked' }, { times: [time('09:00', '10:00')] }], not: [{ quote_pence: 10000 }, { status: 'booked' }] })
    expect(look(all).map((x) => [x.job, x.why])).toEqual([['been', 'Part done, at an agreed price']])
  })
  it('has one that is done with no price, as nobody has said that it is paid', () => {
    expect(look(firm({ none: [null, DONE], bare: [HOURLY, DONE] })).map((x) => [x.job, x.pence, x.also])).toEqual([['none', 0, 'No price entered'], ['bare', 0, 'No time or materials recorded']])
  })
  it('says when an invoice is due, and has the one that is the latest first', () => {
    const sent = (on: string) => ({ quote_pence: 40000, invoice_pence: 40000, vat_pence: 8000, invoiced_on: on })
    const all = firm({ soon: [sent('2027-01-16'), DONE], late: [sent('2027-01-01'), { status: 'closed' }], ready: [{ quote_pence: 1 }, DONE], some: [sent('2027-01-16'), DONE, { payments: [{ pence: 8000, on_day: '2027-01-17' }] }] })
    expect(look(all).map((x) => [x.job, x.pence, x.why])).toEqual([
      ['late', 48000, 'Invoice sent, 5 days overdue'],
      ['soon', 48000, 'Invoice sent, due in 10 days'],
      ['some', 40000, 'Part paid, due in 10 days'],
      ['ready', 1, 'Completed 4 Jan, not invoiced yet'],
    ])
  })
  it('has what has been done since the invoice as well as what is on it, once', () => {
    const charges = [{ on_day: '2027-01-04', number: 'A', labour_pence: 9000, material_pence: 0, other_pence: 0, other_for: '', vat_pence: 1800, due_on: '2027-01-18', words: '', reverse_rate: null, reminded_on: null }]
    const list = look(firm({ both: [{ ...HOURLY, invoice_pence: 9000, vat_pence: 1800, invoiced_on: '2027-01-04' }, { status: 'unfinished' }, { times: [time('09:00', '11:00'), time('12:00', '15:00')], charges }] }))
    expect(list.map((x) => [x.in, x.pence, x.also])).toEqual([[{ owed: 10800, going: 16200 }, 27000, '£162 more to invoice']])
  })
  it('leaves out what is paid, what nobody is to pay for, and what was called off', () => {
    expect(look(firm({
      paid: [{ quote_pence: 100, invoice_pence: 100, invoiced_on: '2027-01-04', paid_on: '2027-01-05' }, DONE],
      free: [{ quote_pence: 0 }, DONE],
      off: [{ quote_pence: 100 }, { status: 'cancelled' }],
      new: [{ quote_pence: 100 }, { status: 'new' }],
    }))).toEqual([])
  })
  it('comes to the same as the dashboard has for it', () => {
    const all = firm({
      a: [{ quote_pence: 50000 }, DONE], b: [HOURLY, { status: 'going' }, { times: [time('09:00', '13:00')] }], c: [{ quote_pence: 9900 }, { status: 'booked' }],
      d: [{ quote_pence: 40000, invoice_pence: 40000, vat_pence: 8000, invoiced_on: '2027-01-10' }, { status: 'closed' }, { payments: [{ pence: 1000, on_day: '2027-01-11' }] }],
    })
    const [is, list] = [comingIn(all, 20), look(all)]
    for (const w of WAITS) expect(list.reduce((s, x) => s + (x.in[w] ?? 0), 0)).toBe(is.sum[w].pence)
    expect(list.reduce((s, x) => s + x.pence, 0)).toBe(STEPS.filter((s) => s !== 'agreed').reduce((s, k) => s + is.sum[k].pence, 0))
  })
  it('keeps what was archived with no invoice apart from the rest', () => {
    const all = firm({ old: [{ quote_pence: 100 }, { status: 'closed', finished_at: DONE.finished_at, closed_at: DONE.finished_at }], bare: [null, { status: 'closed' }], free: [{ quote_pence: 0 }, { status: 'closed' }], sent: [{ invoice_pence: 1, invoiced_on: '2027-01-04', paid_on: '2027-01-04' }, { status: 'closed' }] })
    expect(look(all)).toEqual([])
    expect(neverInvoiced(all).map((x) => [x.job, x.why])).toEqual(expect.arrayContaining([['old', 'Completed 4 Jan, archived with no invoice'], ['bare', 'Archived with no invoice']]))
    expect(neverInvoiced(all)).toHaveLength(2)
  })
})
