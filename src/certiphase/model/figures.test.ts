import { describe, expect, it } from 'vitest'
import { standingOf, wouldStand } from './charge'
import { type Fixes, hoursOf, inLine, minsTyped, nothingPut, sameDay, timesFor, withFixes } from './figures'
import { profits } from './profit'
import { type All, type Money, nothing, type Time } from './types'

let n = 0
const row = (x: object) => ({ id: `r${++n}`, created_at: '2027-01-04T09:00:00.000Z', updated_at: '', ...x })
function firm(money: Partial<Money>, things: { [T in 'times' | 'materials' | 'bills' | 'costs' | 'charges' | 'payments']?: object[] } = {}): All {
  const all = nothing()
  for (const id of ['j', 'other']) {
    all.jobs[id] = { ...row({}), id, number: id, title: '', status: 'finished', staff: [], client_id: null } as never
    all.money[id] = { ...row({}), id, basis: 'hourly', quote_pence: null, rate_pence: 4000, markup: 10, vat_rate: 20, invoice_pence: null, vat_pence: null, invoiced_on: null, paid_on: null, invoice_number: '', ...(id === 'j' ? money : {}) } as never
  }
  for (const [t, list] of Object.entries(things)) for (const x of list ?? []) {
    const r = row({ job_id: 'j', ...x })
    ;(all[t as 'times'] as Record<string, unknown>)[r.id] = r
  }
  return all
}
const time = (id: string, from: string, to: string | null, x: object = {}) => ({ id, staff_id: 'sam', kind: 'job', starts: `2027-01-04T${from}:00.000Z`, ends: to && `2027-01-04T${to}:00.000Z`, break_mins: 0, state: 'agreed', ...x })
const put = (x: Partial<Fixes>): Fixes => ({ ...nothingPut(), ...x })

describe('hours that are typed', () => {
  it('are read in any of the ways that people write them', () => {
    expect(['7.5', '7,5', '7:30', '7h30', '7 h 30 min', '7 hrs', '45 min', '.5', '6', '6.', '0'].map(minsTyped)).toEqual([450, 450, 450, 450, 450, 420, 45, 30, 360, 360, 0])
    expect(['', 'x', '7:75', '-2', '7.5.1', '1e3', '7 30'].map(minsTyped)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, undefined])
  })
  it('come back as the same minutes, whatever they are', () => {
    for (let m = 1; m <= 18 * 60; m++) expect(minsTyped(hoursOf(m))).toBe(m)
    expect([450, 440, 375].map(hoursOf)).toEqual(['7.5', '7.33', '6.25'])
  })
  it('move the end, and leave the start and the break', () => {
    const t = { starts: '2027-01-04T08:00:00.000Z', ends: '2027-01-04T11:00:00.000Z', break_mins: 30 }
    expect(timesFor(t, 360, Date.parse('2027-01-05T09:00:00.000Z'))).toEqual({ starts: t.starts, ends: '2027-01-04T14:30:00.000Z' })
  })
  it('move the start where there are more of them than there have been since', () => {
    const t = { starts: '2027-01-04T08:00:00.000Z', ends: '2027-01-04T11:00:00.000Z', break_mins: 0 }
    expect(timesFor(t, 360, Date.parse('2027-01-04T11:05:00.000Z'))).toEqual({ starts: '2027-01-04T05:00:00.000Z', ends: t.ends })
  })
})

describe('a job put right', () => {
  it('has the hours that were meant in place of the ones that were there, and not as well as them', () => {
    const all = firm({}, { times: [time('a', '08:00', '18:30', { break_mins: 30 }), time('b', '08:00', '10:00', { staff_id: 'ann' })] })
    expect(standingOf(all, 'j')!.sofar.net).toBe(48000)
    const is = wouldStand(withFixes(all, 'j', put({ times: { a: 360 } })), 'j')!
    expect([is.mins, is.sofar.net]).toEqual([480, 32000])
    // what is on the account is as it was until it is saved
    expect([all.times.a.ends, standingOf(all, 'j')!.sofar.net]).toEqual(['2027-01-04T18:30:00.000Z', 48000])
    expect(wouldStand(withFixes(all, 'j', put({ out: ['a'] })), 'j')!.sofar.net).toBe(8000)
  })
  it('goes by the new prices, and by which receipts are in the cost', () => {
    const all = firm({}, {
      materials: [{ id: 'm', name: 'Downlight', qty: 6, pence: 1000, state: 'used', bill_id: null }],
      bills: [{ id: 'b', supplier: 'Wholesaler', number: '', dated: '2027-01-04', net_pence: 6000, vat_pence: 1200, record_only: false }],
      costs: [{ id: 'c', staff_id: 'sam', kind: 'materials', on_day: '2027-01-04', pence: 1200, vat_pence: 200, state: 'agreed', note: '', record_only: false }],
    })
    const cost = (f: Partial<Fixes>) => wouldStand(withFixes(all, 'j', put(f)), 'j')!.cost
    expect([cost({}), cost({ materials: { m: { qty: 4, pence: 1200 } } }), cost({ bills: { b: true } }), cost({ bills: { b: true }, costs: { c: true } })]).toEqual([13000, 11800, 7000, 6000])
    expect(wouldStand(withFixes(all, 'j', put({ money: { markup: 0, rate_pence: 5000 } })), 'j')!.sofar.net).toBe(13000)
  })
  it('has its margin worked out from that, for a job at an agreed price', () => {
    const all = firm({ basis: 'price', quote_pence: 50000, rate_pence: null }, { times: [time('a', '08:00', '18:00')], materials: [{ id: 'm', name: 'Board', qty: 1, pence: 9000, state: 'used', bill_id: null }] })
    all.pay.sam = { ...row({}), id: 'sam', hour_pence: 1500, cost_pence: 2000 } as never
    const left = (f: Partial<Fixes>) => profits(withFixes(all, 'j', put(f))).get('j')!.left
    expect([left({}), left({ times: { a: 300 } }), left({ money: { quote_pence: 45000 } })]).toEqual([21000, 31000, 16000])
  })
})

describe('an invoice that has gone out', () => {
  const charge = (x: object = {}) => ({ id: 'c1', on_day: '2027-01-05', number: 'CP-1', labour_pence: 40000, material_pence: 0, other_pence: 0, other_for: '', vat_pence: 8000, ...x })
  const sent = { invoice_pence: 40000, vat_pence: 8000, invoiced_on: '2027-01-05' }
  it('can be brought into line with the hours, where there is just the one', () => {
    const all = firm(sent, { times: [time('a', '08:00', '18:00')], charges: [charge()] })
    expect(inLine(all, withFixes(all, 'j', put({})), 'j')).toBeUndefined()
    expect(inLine(all, withFixes(all, 'j', put({ times: { a: 360 } })), 'j')).toEqual({ charge: 'c1', number: 'CP-1', row: { labour_pence: 24000, material_pence: 0, vat_pence: 4800 }, was: 48000, now: 28800, paid: false })
    const two = firm(sent, { times: [time('a', '08:00', '18:00')], charges: [charge({ labour_pence: 20000 }), charge({ id: 'c2', labour_pence: 20000 })] })
    expect(inLine(two, withFixes(two, 'j', put({ times: { a: 360 } })), 'j')).toBeUndefined()
  })
  it('keeps what was added to it or taken off it', () => {
    const all = firm(sent, { times: [time('a', '08:00', '18:00')], charges: [charge({ other_pence: -5000, vat_pence: 7000 })], payments: [{ pence: 1000, on_day: '2027-01-06' }] })
    expect(inLine(all, withFixes(all, 'j', put({ times: { a: 360 } })), 'j')).toMatchObject({ row: { labour_pence: 24000, vat_pence: 3800 }, was: 42000, now: 22800, paid: true })
  })
  it('goes with an agreed price that is changed, with the VAT at the rate that it was at', () => {
    const all = firm({ basis: 'price', quote_pence: 50000, invoice_pence: 50000, vat_pence: 2500, invoiced_on: '2027-01-05', invoice_number: 'INV-9' })
    const to = (quote_pence: number, before = all) => inLine(before, withFixes(before, 'j', put({ money: { quote_pence } })), 'j')
    expect(to(60000)).toEqual({ number: 'INV-9', row: { invoice_pence: 60000, vat_pence: 3000 }, was: 52500, now: 63000, paid: false })
    expect(to(50000)).toBeUndefined()
    // it was invoiced for something else on purpose
    expect(to(60000, firm({ basis: 'price', quote_pence: 50000, invoice_pence: 45000, vat_pence: 9000, invoiced_on: '2027-01-05' }))).toBeUndefined()
    expect(to(60000, firm({ basis: 'price', quote_pence: 50000, invoice_pence: null, vat_pence: null, invoiced_on: null }))).toBeUndefined()
  })
})

describe('more time for the same job on the same day', () => {
  it('is found, for whoever it is, the last of it first', () => {
    const times = [time('a', '08:00', '12:00'), time('b', '13:00', '15:00'), time('now', '16:00', null), time('ann', '08:00', '12:00', { staff_id: 'ann' }), time('x', '08:00', '09:00', { job_id: 'other' })].map((t) => ({ job_id: 'j', ...t })) as unknown as Time[]
    expect(sameDay(times, 'sam', 'j', '2027-01-04').map((t) => t.id)).toEqual(['b', 'a'])
    expect(sameDay(times, 'sam', 'j', '2027-01-04', 'b').map((t) => t.id)).toEqual(['a'])
    expect(sameDay(times, 'sam', 'j', '2027-01-05')).toEqual([])
  })
})
