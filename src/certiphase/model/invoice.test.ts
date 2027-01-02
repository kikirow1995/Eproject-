import { describe, expect, it } from 'vitest'
import { bankLines, daysFor, daysIn, invoicesAt, lateSaid, neatSort, overdue, owing, payOf, saysHow, toldOn } from './invoice'
import { type All, type Charge, type Job, type Money, nothing, type Payment } from './types'

const J = 'job'
let n = 0
const row = (x: object) => ({ id: `r${++n}`, created_at: '2027-01-04T09:00:00.000Z', updated_at: '2027-01-04T09:00:00.000Z', ...x })
type Things = { times?: object[]; bills?: object[]; materials?: object[]; charges?: Partial<Charge>[]; payments?: Partial<Payment>[] }
function put(all: All, money: Partial<Money>, things: Things = {}, job: Partial<Job> = {}): All {
  const id = job.id ?? J
  all.jobs[id] = { ...row({}), number: '27-0042', title: 'New consumer unit', kind: 'Consumer unit', status: 'finished', staff: [], client_id: null, returns: 0, site: '', address: '', postcode: '', ...job, id } as never
  all.money[id] = { ...row({}), basis: 'price', quote_pence: null, rate_pence: null, markup: null, vat_rate: null, invoice_pence: null, vat_pence: null, invoiced_on: null, paid_on: null, invoice_number: '', po_number: '', notes: '', due_on: null, invoice_words: '', reverse_rate: null, reminded_on: null, ...money, id } as never
  for (const [t, list] of Object.entries(things)) for (const x of list ?? []) {
    const r = row({ job_id: id, ...x })
    ;(all[t as 'times'] as Record<string, unknown>)[r.id] = r
  }
  return all
}
const on = (...x: [Partial<Money>, Things?, Partial<Job>?]) => put(nothing(), ...x)
const time = (day: string, from: string, to: string, x: object = {}) => ({ staff_id: 'me', kind: 'job', starts: `${day}T${from}:00.000Z`, ends: `${day}T${to}:00.000Z`, break_mins: 0, ...x })
const charge = (x: Partial<Charge>): Partial<Charge> => ({ on_day: '2027-01-04', number: '', labour_pence: 0, material_pence: 0, other_pence: 0, other_for: '', vat_pence: 0, due_on: null, words: '', reverse_rate: null, reminded_on: null, ...x })
const hourly: Partial<Money> = { basis: 'hourly', rate_pence: 4500, markup: 0, vat_rate: 20 }

describe('an invoice at an agreed price', () => {
  const sent: Partial<Money> = { quote_pence: 48000, invoice_pence: 48000, vat_pence: 9600, invoiced_on: '2027-01-05', invoice_number: '27-0042' }
  it('is there once the job has been invoiced, and says what the job is called', () => {
    expect(invoicesAt(on({ quote_pence: 48000 }), J, 14)).toEqual([])
    expect(invoicesAt(on(sent), J, 14)).toEqual([{
      job: J, number: '27-0042', on: '2027-01-05', due: '2027-01-19', words: 'New consumer unit', lines: [{ words: 'New consumer unit', pence: 48000 }],
      net: 48000, vat: 9600, rate: 20, total: 57600, paid: 0, left: 57600, settled: false, reminded: null,
    }])
  })
  it('keeps the day that it is to be paid by, however long there usually is from then on', () => {
    expect(invoicesAt(on({ ...sent, due_on: '2027-02-04' }), J, 7)[0].due).toBe('2027-02-04')
    expect(invoicesAt(on(sent), J, 7)[0].due).toBe('2027-01-12')
  })
  it('says what has been put for it, the first line of it by itself', () => {
    const [x] = invoicesAt(on({ ...sent, invoice_words: 'Consumer unit change\nTen ways, with surge protection.\nTested and certified.' }), J, 14)
    expect(x.lines).toEqual([{ words: 'Consumer unit change', more: 'Ten ways, with surge protection.\nTested and certified.', pence: 48000 }])
    expect(invoicesAt(on(sent, {}, { title: '', kind: '' }), J, 14)[0].words).toBe('Electrical work')
  })
  it('takes off what has been paid, and is settled once all of it has', () => {
    const paid = (...pence: number[]) => invoicesAt(on(sent, { payments: pence.map((p) => ({ pence: p, on_day: '2027-01-02' })) }), J, 14)[0]
    expect([paid(20000).paid, paid(20000).left, paid(20000).settled]).toEqual([20000, 37600, false])
    expect([paid(20000, 37600).left, paid(20000, 37600).settled]).toEqual([0, true])
    // marked as paid with no payment put in
    const [x] = invoicesAt(on({ ...sent, paid_on: '2027-01-09' }), J, 14)
    expect([x.paid, x.left, x.settled]).toEqual([57600, 0, true])
  })
  it('tells of the VAT that the customer accounts for, and does not add it on', () => {
    const [x] = invoicesAt(on({ ...sent, vat_pence: 0, reverse_rate: 20 }), J, 14)
    expect([x.total, x.vat, x.reverse]).toEqual([48000, 0, { rate: 20, pence: 9600 }])
    // with VAT of its own on it there is none of that
    expect(invoicesAt(on({ ...sent, reverse_rate: 20 }), J, 14)[0].reverse).toBeUndefined()
    // an amount of VAT at no rate that there is
    expect(invoicesAt(on({ ...sent, vat_pence: 5000 }), J, 14)[0].rate).toBeUndefined()
  })
})

describe('the invoices of a job by the hour', () => {
  const work = { times: [time('2027-01-04', '09:00', '12:00'), time('2027-01-07', '13:00', '15:15'), time('2027-01-07', '13:00', '15:15', { staff_id: 'sam' })], materials: [{ name: 'MCB B32', qty: 2, unit: '', pence: 600, state: 'used', bill_id: null, created_at: '2027-01-07T14:00:00.000Z' }] }
  const first = charge({ on_day: '2027-01-04', number: '27-0042', labour_pence: 13500, vat_pence: 2700 })
  const second = charge({ on_day: '2027-01-08', number: '27-0042-2', labour_pence: 20250, material_pence: 1200, vat_pence: 4290, due_on: '2027-01-15', words: 'Second visit' })
  it('each have their own lines, with the hours where they come to what was charged', () => {
    const [a, b] = invoicesAt(on(hourly, { ...work, charges: [second, first] }), J, 14)
    expect([a.number, a.due, a.words, a.total]).toEqual(['27-0042', '2027-01-18', 'New consumer unit', 16200])
    expect(a.lines).toEqual([{ words: 'Labour', more: '3 h at £45 an hour', pence: 13500 }])
    expect([b.number, b.due, b.words, b.total, b.rate]).toEqual(['27-0042-2', '2027-01-15', 'Second visit', 25740, 20])
    expect(b.lines).toEqual([{ words: 'Labour', more: '4 h 30 at £45 an hour', pence: 20250 }, { words: 'Materials', pence: 1200 }])
  })
  it('say no hours where they would not come to the amount', () => {
    const some = charge({ labour_pence: 10000, vat_pence: 2000, other_pence: -500, other_for: '' })
    const [x] = invoicesAt(on(hourly, { ...work, charges: [some] }), J, 14)
    expect(x.lines).toEqual([{ words: 'Labour', pence: 10000 }, { words: 'Discount', pence: -500 }])
  })
  it('are paid one after the other, the oldest first', () => {
    const list = invoicesAt(on(hourly, { ...work, charges: [first, second], payments: [{ pence: 20000, on_day: '2027-01-09' }] }), J, 14)
    expect(list.map((x) => [x.paid, x.left, x.settled])).toEqual([[16200, 0, true], [3800, 21940, false]])
  })
  it('know which days they are for, and tell of them without a name', () => {
    const all = on(hourly, { ...work, charges: [first, second] })
    const [a, b] = Object.values(all.charges)
    expect(daysIn(all, a)?.map((d) => d.day)).toEqual(['2027-01-04'])
    expect(toldOn(all, b)).toEqual([{ day: '2027-01-07', mins: 270, labour: 20250, materials: [{ name: 'MCB B32', qty: '2', pence: 1200 }] }])
    // the rest of a day was left for the next one
    const part = on(hourly, { ...work, charges: [charge({ labour_pence: 20000 })] })
    expect(toldOn(part, Object.values(part.charges)[0])).toBeUndefined()
  })
  it('go by a day where nothing was used on it as well as by one where something was', () => {
    // the materials came on the first day, and the second was time alone: an invoice for each
    const things = { times: [time('2027-01-04', '09:00', '10:00'), time('2027-01-05', '09:00', '10:00')], materials: [{ name: 'Cable', qty: 10, unit: 'm', pence: 100, state: 'used', bill_id: null, created_at: '2027-01-04T10:00:00.000Z' }] }
    const all = on(hourly, { ...things, charges: [charge({ on_day: '2027-01-04', labour_pence: 4500, material_pence: 1000 }), charge({ on_day: '2027-01-05', labour_pence: 4500 })] })
    expect(Object.values(all.charges).map((c) => daysIn(all, c)?.map((d) => d.day))).toEqual([['2027-01-04'], ['2027-01-05']])
  })
})

describe('what is still to be paid', () => {
  const all = nothing()
  const inv = (on_: string, x: Partial<Money> = {}): Partial<Money> => ({ invoice_pence: 10000, vat_pence: 2000, invoiced_on: on_, invoice_number: 'n', ...x })
  put(all, inv('2026-12-01', { invoice_number: 'old' }), {}, { id: 'a', client_id: 'agent' })
  put(all, inv('2026-12-20', { invoice_number: 'agreed', due_on: '2027-01-19' }), {}, { id: 'b', client_id: 'agent' })
  put(all, inv('2026-12-20', { invoice_number: 'part' }), { payments: [{ pence: 2000, on_day: '2026-12-21' }] }, { id: 'c', client_id: 'home' })
  put(all, inv('2026-11-01', { invoice_number: 'paid', paid_on: '2026-11-09' }), {}, { id: 'd' })
  put(all, {}, {}, { id: 'e' })
  it('is listed by how long it has been due', () => {
    expect(owing(all, 14, '2027-01-05').map((x) => [x.number, x.due, x.left, x.late])).toEqual([['old', '2026-12-15', 12000, 21], ['part', '2027-01-03', 10000, 2], ['agreed', '2027-01-19', 12000, -14]])
    expect(overdue(all, 14, '2027-01-05').map((x) => x.number)).toEqual(['old', 'part'])
    expect(overdue(all, 30, '2027-01-05').map((x) => x.number)).toEqual(['old'])
  })
  it('says how late it is', () => {
    expect([21, 1, 0, -1, -14].map(lateSaid)).toEqual(['21 days overdue', '1 day overdue', 'Due today', 'Due tomorrow', 'Due in 14 days'])
  })
  it('gives a client as long as they had the last time', () => {
    expect([daysFor(all, 'agent', 14), daysFor(all, 'home', 14), daysFor(all, null, 7)]).toEqual([30, 14, 7])
    put(all, hourly, { charges: [charge({ on_day: '2027-01-02', labour_pence: 100, due_on: '2027-01-02' })] }, { id: 'f', client_id: 'agent' })
    expect(daysFor({ ...all }, 'agent', 14)).toBe(0)
  })
})

describe('how it is to be paid', () => {
  it('is as it is in EProject, but for what has been put in here', () => {
    const there = { name: 'Carter Electrical', bank: 'A Bank', sort: '12 34 56', account: '12345678', days: 21 }
    expect(payOf({}, there)).toEqual({ ...there, vat_no: '', company_no: '', words: '' })
    expect(payOf({ pay: { days: 7, bank: '' } }, there)).toMatchObject({ bank: '', days: 7, account: '12345678' })
    expect(payOf({}).days).toBe(14)
  })
  it('is written as it is on a card', () => {
    expect([neatSort('123456'), neatSort('12 34-56'), neatSort('1234')]).toEqual(['12-34-56', '12-34-56', '1234'])
    const p = payOf({ pay: { name: 'Carter Electrical', sort: '123456', account: ' 12345678 ' } })
    expect(bankLines(p)).toEqual([['Account name', 'Carter Electrical'], ['Sort code', '12-34-56'], ['Account number', '12345678']])
    expect([saysHow(p), saysHow(payOf({})), saysHow(payOf({ pay: { words: 'Card on the day' } }))]).toEqual([true, false, true])
  })
})
