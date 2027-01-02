// What a form saves where that is more than one change, each with its way back: a job that was done before it was put in, and its invoice.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import { dayOf, timeOf } from '../model/when'
import type { Backend, Pulled } from './backend'
import { acceptQuote, BLANK, billNow, dropClient, freshQuote, makeDone, makeJob, saveQuote, UNPRICED } from './doing'
import { add, listOf, start, stop, useCp } from './store'

const staff = (id: string, name: string, boss = false) => ({ id, created_at: '', updated_at: '', name, boss, active: true, title: '', phone: '', colour: 0, photo: null, above: null })
const rows = {
  settings: [{ id: 'one', job_prefix: 'CP-', job_next: 12, job_counted: 2027, job_year: true, job_digits: 4, choices: {} }],
  staff: [staff('boss', 'Alex Morgan', true), staff('sam', 'Sam Carter')],
}
const HAS = ['own_tasks', 'quotes', 'invoices', 'record_only']
beforeEach(async () => {
  vi.useFakeTimers({ now: Date.parse('2027-01-20T12:00:00Z'), toFake: ['Date'] })
  const pulled = { at: '2026-12-28T00:00:00Z', rows, counts: {}, has: HAS } as unknown as Pulled
  await start({ me: { id: 'boss', name: 'Alex Morgan', email: 'alex@example.com', boss: true }, backend: { pull: async () => pulled, tidy: async () => {}, send: async () => {} } as unknown as Backend } as unknown as Host)
})
afterEach(() => {
  stop()
  vi.useRealTimers()
})
const all = () => useCp.getState().all
const none = () => {}
const HOURLY = { basis: 'hourly' as const, quote_pence: null, rate_pence: 4500, markup: 10, vat_rate: 20 }
const said = { job: { title: 'Consumer unit replaced', about: 'New board fitted and tested.' }, client: { ...BLANK, name: 'Mrs Newcomer' }, on: '2027-01-15', hours: [{ staff: 'sam', on: '2027-01-15', mins: 390 }], materials: [{ name: 'RCBO board', qty: 1, pence: 20000 }], price: { ...UNPRICED, quote_pence: 78000 } }

describe('a job that was done before it was put in', () => {
  it('is completed from the start, with its number, its client, its hours and its materials, and nothing scheduled', async () => {
    const { id, client } = await makeDone(said, none)
    const j = all().jobs[id]
    expect([j.status, dayOf(j.finished_at!), j.finished_by, j.staff, j.number]).toEqual(['finished', '2027-01-15', 'sam', ['sam'], 'CP-27-0012'])
    expect(all().clients[client!].name).toBe('Mrs Newcomer')
    const [t] = listOf(all(), 'times')
    expect([t.job_id, t.state, t.break_mins, dayOf(t.starts), (Date.parse(t.ends!) - Date.parse(t.starts)) / 60000]).toEqual([id, 'agreed', 0, '2027-01-15', 390])
    expect(listOf(all(), 'materials').map((m) => [m.job_id, m.name, m.state, m.pence])).toEqual([[id, 'RCBO board', 'used', 20000]])
    expect(listOf(all(), 'visits')).toEqual([])
    // and whoever did it is not told that they have been put on it
    expect(listOf(all(), 'alerts')).toEqual([])
  })
  it('goes after what they have down for that day already', async () => {
    add('times', { staff_id: 'sam', kind: 'yard', starts: '2027-01-15T08:00:00.000Z', ends: '2027-01-15T10:00:00.000Z' })
    const { id } = await makeDone({ ...said, hours: [{ staff: 'sam', on: '2027-01-15', mins: 60 }] }, none)
    expect(timeOf(listOf(all(), 'times').find((t) => t.job_id === id)!.starts)).toBe('10:00')
  })
  it('never ends later than now, when it was today', async () => {
    const { id } = await makeDone({ ...said, on: '2027-01-20', hours: [{ staff: 'boss', on: '2027-01-20', mins: 480 }] }, none)
    const t = listOf(all(), 'times').find((x) => x.job_id === id)!
    expect(Date.parse(t.ends!)).toBeLessThanOrEqual(Date.now())
    expect(Date.parse(all().jobs[id].finished_at!)).toBeLessThanOrEqual(Date.now())
  })
  it('goes away with Undo, and the hours and the client with it', async () => {
    const { back } = await makeDone(said, none)
    back()
    for (const t of ['jobs', 'clients', 'times', 'materials', 'money'] as const) expect(listOf(all(), t)).toEqual([])
  })
  it('stays where something else has been put on it since', async () => {
    const { id, back } = await makeDone(said, none)
    add('notes', { job_id: id, text: 'Came back for the labels' })
    expect(back).toThrow('notes')
    expect(all().jobs[id]).toBeTruthy()
  })
})

describe('an invoice there and then', () => {
  it('is for the agreed price, and says what was done', async () => {
    const { id } = await makeDone(said, none)
    const bill = billNow(id)!
    expect(all().money[id]).toMatchObject({ invoiced_on: '2027-01-20', invoice_pence: 78000, invoice_number: 'CP-27-0012', invoice_words: 'Consumer unit replaced\nNew board fitted and tested.' })
    expect(billNow(id)).toBeUndefined()
    bill.back()
    expect(all().money[id]).toMatchObject({ invoiced_on: null, invoice_pence: null, invoice_words: '' })
  })
  it('is for the hours and the materials where that is how it is charged, and only once', async () => {
    const { id } = await makeDone({ ...said, price: HOURLY }, none)
    const bill = billNow(id)!
    // six and a half hours at £45, and £200 with ten per cent on top
    expect(all().charges[bill.charge!]).toMatchObject({ labour_pence: 29250, material_pence: 22000, vat_pence: 10250, number: 'CP-27-0012', on_day: '2027-01-20' })
    expect(billNow(id)).toBeUndefined()
    bill.back()
    expect(listOf(all(), 'charges')).toEqual([])
  })
  it('is not made where there is nothing to charge', async () => {
    const { id } = await makeDone({ ...said, price: UNPRICED }, none)
    expect(billNow(id)).toBeUndefined()
  })
})

describe('a quote', () => {
  const line = (id: string, words: string, qty: number, pence: number) => ({ id, words, qty, pence })
  const row = () => ({ ...freshQuote(), title: 'Garden lighting', about: 'Along the path.', lines: [line('a', 'Spike lights\nWith glands', 6, 8500), line('b', 'Discount', 1, -3000), line('c', '', 1, 0)], vat_rate: 20, reverse_rate: null })
  it('needs no job and no build, makes its client as it goes, and starts with what is usual', () => {
    const made = saveQuote(row(), { ...BLANK, name: 'Mr Lamp' })!
    const q = all().quotes[made.id]
    expect([q.number, q.state, q.job_id, q.made_on, q.until_on]).toEqual(['CQ-27-0001', 'draft', null, '2027-01-20', '2027-02-19'])
    expect(q.lines.map((l) => l.id)).toEqual(['a', 'b'])
    expect(all().clients[q.client_id!].name).toBe('Mr Lamp')
    expect(listOf(all(), 'jobs')).toEqual([])
    made.back()
    expect([listOf(all(), 'quotes'), listOf(all(), 'clients')]).toEqual([[], []])
  })
  it('keeps the terms and the VAT of the last one for the next', () => {
    saveQuote({ ...row(), terms: 'Half of it before we start.', vat_rate: 5 }, null)
    expect(freshQuote()).toMatchObject({ terms: 'Half of it before we start.', vat_rate: 5 })
  })
  it('is changed, and put back', () => {
    const { id } = saveQuote(row(), null)!
    expect(saveQuote({ title: 'Garden lighting' }, null, all().quotes[id])).toBeUndefined()
    const now = saveQuote({ title: 'Path lighting' }, { ...BLANK, name: 'Mr Lamp' }, all().quotes[id])!
    expect(all().quotes[id].title).toBe('Path lighting')
    now.back()
    expect([all().quotes[id].title, all().quotes[id].client_id, listOf(all(), 'clients')]).toEqual(['Garden lighting', null, []])
  })
  it('becomes a job when it is accepted, at its price before VAT, and the job is invoiced with its words and its VAT', () => {
    const { id } = saveQuote({ ...row(), address: '4 Mill Lane', postcode: 'ZZ2 2AB' }, { ...BLANK, name: 'Mr Lamp', address: '12 Hill Road' })!
    const yes = acceptQuote(id)
    const q = all().quotes[id]
    expect([yes.made, q.state, q.decided_on, q.job_id]).toEqual([true, 'accepted', '2027-01-20', yes.job])
    const j = all().jobs[yes.job]
    expect([j.number, j.title, j.about, j.client_id, j.address, j.status]).toEqual(['CP-27-0012', 'Garden lighting', 'Along the path.\n6 × Spike lights\nWith glands', q.client_id, '4 Mill Lane', 'new'])
    expect(all().money[yes.job]).toMatchObject({ quote_pence: 48000, invoiced_on: null })
    useCp.setState({ full: true })
    billNow(yes.job)
    expect(all().money[yes.job]).toMatchObject({ invoice_pence: 48000, vat_pence: 9600, invoiced_on: '2027-01-20' })
    expect(all().money[yes.job].invoice_words).toContain('Garden lighting')
  })
  it('takes the job out again with Undo', () => {
    const { id } = saveQuote(row(), null)!
    acceptQuote(id).back()
    expect(listOf(all(), 'jobs')).toEqual([])
    expect(all().quotes[id]).toMatchObject({ state: 'draft', decided_on: null, job_id: null })
  })
  it('made for a job that is there is its price once it is accepted, and no second job', () => {
    const job = makeJob({ job: { title: 'Rewire' }, client: null, price: { ...UNPRICED, quote_pence: 10000 }, checklist: [], visits: [] }).id
    const { id } = saveQuote({ ...row(), job_id: job }, null)!
    const yes = acceptQuote(id)
    expect([yes.made, yes.job, listOf(all(), 'jobs').length, all().money[job].quote_pence]).toEqual([false, job, 1, 48000])
    yes.back()
    expect([all().money[job].quote_pence, all().quotes[id].state, all().quotes[id].job_id]).toEqual([10000, 'draft', job])
  })
  it('stays when its job is deleted, and keeps its client from being dropped', () => {
    const { id } = saveQuote(row(), { ...BLANK, name: 'Mr Lamp' })!
    const { back } = acceptQuote(id)
    back()
    expect(all().quotes[id]).toBeTruthy()
    expect(dropClient(all().quotes[id].client_id!)).toBe(false)
  })
})
