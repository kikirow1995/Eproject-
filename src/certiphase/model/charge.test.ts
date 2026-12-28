import { describe, expect, it } from 'vitest'
import { forTime, invoiced, invoicesOf, isToInvoice, nextFor, nextNumber, putAgainst, standingOf, toInvoice, vatOn, withMarkup, worthOf } from './charge'
import { missing } from './archive'
import { measure } from './measure'
import { profits } from './profit'
import { type All, type Charge, type Money, nothing } from './types'

const J = 'job'
let n = 0
const row = (x: object) => ({ id: `r${++n}`, created_at: '2027-01-04T09:00:00.000Z', updated_at: '2027-01-04T09:00:00.000Z', ...x })
/** A job with whatever is on it. Each call makes a new one, as what is worked out is kept for as long as nothing changes. */
function on(money: Partial<Money>, things: { times?: object[]; bills?: object[]; materials?: object[]; costs?: object[]; charges?: object[] } = {}, job: object = {}): All {
  const all = nothing()
  all.jobs[J] = { ...row({}), id: J, number: 'CP-27-0001', title: 'Fault finding', status: 'unfinished', staff: ['me'], client_id: null, returns: 0, ...job } as never
  all.money[J] = { ...row({}), id: J, basis: 'hourly', quote_pence: null, rate_pence: 4500, markup: 15, vat_rate: 20, invoice_pence: null, vat_pence: null, invoiced_on: null, paid_on: null, invoice_number: '', po_number: '', notes: '', ...money } as never
  for (const [t, list] of Object.entries(things)) for (const x of list ?? []) {
    const r = row({ job_id: J, ...x })
    ;(all[t as 'times'] as Record<string, unknown>)[r.id] = r
  }
  return all
}
const time = (day: string, from: string, to: string | null, x: object = {}) => ({ staff_id: 'me', kind: 'job', starts: `${day}T${from}:00.000Z`, ends: to && `${day}T${to}:00.000Z`, break_mins: 0, ...x })
const bill = (net: number | null, x: object = {}) => ({ supplier: 'Wholesaler', number: '881', dated: '2027-01-04', net_pence: net, vat_pence: net === null ? null : net / 5, ...x })
const charge = (x: Partial<Charge>) => ({ on_day: '2027-01-04', number: 'CP-27-0001', labour_pence: 0, material_pence: 0, other_pence: 0, other_for: '', vat_pence: 0, ...x })

describe('a job charged by the hour', () => {
  it('comes to the time and the materials with the mark-up, and the VAT on both', () => {
    // three and a half hours, less the break, at £45: £135. Materials that cost £62: £71.30
    const is = standingOf(on({}, { times: [time('2027-01-04', '09:00', '12:30', { break_mins: 30 })], bills: [bill(6200)] }), J)!
    expect(is.sofar).toEqual({ labour: 13500, materials: 7130, other: 0, net: 20630, vat: 4126, total: 24756 })
    expect(is.due).toEqual(is.sofar)
    expect([is.mins, is.cost]).toEqual([180, 6200])
    expect(is.days.map((d) => [d.day, d.labour, d.materials])).toEqual([['2027-01-04', 13500, 7130]])
  })
  it('says what to charge after the next visit: only what has not been invoiced', () => {
    const things = { times: [time('2027-01-04', '09:00', '12:00'), time('2027-01-07', '13:00', '15:15')], bills: [bill(6200), bill(1000, { dated: '2027-01-07' })] }
    const first = { labour_pence: 13500, material_pence: 7130, vat_pence: 4126 }
    const is = standingOf(on({}, { ...things, charges: [charge(first)] }), J)!
    expect(is.due).toEqual({ labour: 10125, materials: 1150, other: 0, net: 11275, vat: 2255, total: 13530 })
    expect(is.sofar.total).toBe(is.sent.total + is.due.total)
    expect(is.days.map((d) => d.day)).toEqual(['2027-01-04', '2027-01-07'])
  })
  it('counts an extra charge or a discount without asking for it again', () => {
    const things = { times: [time('2027-01-04', '09:00', '11:00')] }
    const more = standingOf(on({}, { ...things, charges: [charge({ labour_pence: 9000, other_pence: 2500, vat_pence: 2300 })] }), J)!
    expect([more.sofar.net, more.due.total]).toEqual([11500, 0])
    const less = standingOf(on({}, { ...things, charges: [charge({ labour_pence: 9000, other_pence: -1000, vat_pence: 1600 })] }), J)!
    expect([less.sofar.net, less.due.total]).toEqual([8000, 0])
  })
  it('leaves what was not charged for to the next invoice, and shows when too much was', () => {
    const things = { times: [time('2027-01-04', '09:00', '11:00')] }
    expect(standingOf(on({}, { ...things, charges: [charge({ labour_pence: 5000 })] }), J)!.due.labour).toBe(4000)
    expect(standingOf(on({}, { ...things, charges: [charge({ labour_pence: 9500 })] }), J)!.due.net).toBe(-500)
    expect(toInvoice(on({}, { ...things, charges: [charge({ labour_pence: 9500 })] }), J)).toBe(0)
  })
  it('takes what was paid as the cost of materials where there is no VAT to claim back', () => {
    const things = { bills: [bill(6000)], costs: [{ staff_id: 'me', kind: 'materials', on_day: '2027-01-04', pence: 2400, state: 'agreed', note: 'Clips' }] }
    const none = standingOf(on({ vat_rate: null, markup: 10 }, things), J)!
    expect([none.cost, none.sofar.materials, none.sofar.vat]).toEqual([9600, 10560, 0])
    // the reverse charge: none is added, but they claim back what they paid
    const reverse = standingOf(on({ vat_rate: 0, markup: 10 }, things), J)!
    expect([reverse.cost, reverse.sofar.vat]).toEqual([8000, 0])
  })
  it('counts what is there and not what is still to come, and nothing twice', () => {
    const b = { id: 'b1', ...bill(5000) }
    const item = (x: object) => ({ name: 'RCBO', qty: 2, pence: 1000, state: 'used', bill_id: null, ...x })
    const is = standingOf(on({ markup: 0 }, { bills: [b], materials: [item({}), item({ state: 'got' }), item({ state: 'needed' }), item({ state: 'ordered' }), item({ state: 'spare' }), item({ bill_id: 'b1' })], costs: [{ kind: 'materials', on_day: '2027-01-04', pence: 1200, state: 'declined', note: '' }, { kind: 'parking', on_day: '2027-01-04', pence: 800, state: 'agreed', note: '' }] }), J)!
    expect(is.sofar.materials).toBe(5000 + 2000 + 2000)
  })
  it('says what has no price, and who is still there, and adds neither', () => {
    const is = standingOf(on({}, { times: [time('2027-01-04', '09:00', null)], bills: [bill(null)], materials: [{ name: 'Gland', qty: 1, pence: null, state: 'used', bill_id: null }] }), J)!
    expect(is.sofar.total).toBe(0)
    expect(is.bare.map((b) => b.name)).toEqual(['Wholesaler 881', 'Gland'])
    expect(is.running.length).toBe(1)
  })
  it('is nothing for a job at an agreed price', () => {
    const all = on({ basis: 'price', quote_pence: 50000 })
    expect(standingOf(all, J)).toBeUndefined()
    expect([worthOf(all, J), toInvoice(all, J), isToInvoice(all, J)]).toEqual([50000, 50000, true])
    expect(worthOf(on({ basis: 'price' }), J)).toBeNull()
  })
})

describe('what it counts for', () => {
  const things = { times: [time('2027-01-04', '09:00', '11:00')], bills: [bill(1000)] }
  it('is worth what it has come to, in the margin and in the bonuses', () => {
    const all = on({}, things, { status: 'finished', finished_at: '2027-01-04T11:00:00.000Z', finished_by: 'me' })
    expect(worthOf(all, J)).toBe(9000 + 1150)
    expect(profits(all).get(J)!.left).toBe(9000 + 1150 - 1000)
    expect(measure(all, '2027-01-01', '2027-01-31').find((m) => m.staff_id === 'me' && m.metric === 'value')!.value).toBe(101.5)
  })
  it('is worth what was invoiced, once it is put away', () => {
    const all = on({ invoice_pence: 8000 }, { ...things, charges: [charge({ labour_pence: 8000 })] }, { status: 'closed' })
    expect(worthOf(all, J)).toBe(8000)
  })
  it('is ready to invoice for as long as some of it has not been, and the archive says so', () => {
    const part = on({ invoice_pence: 9000, invoiced_on: '2027-01-04' }, { ...things, charges: [charge({ labour_pence: 9000, vat_pence: 1800 })] })
    expect([isToInvoice(part, J), toInvoice(part, J)]).toEqual([true, 1150])
    expect(missing(part, part.jobs[J]).find((x) => x.key === 'invoice')?.words).toBe('£13.80 still to invoice')
    const whole = on({ invoice_pence: 10150, invoiced_on: '2027-01-04' }, { ...things, charges: [charge({ labour_pence: 9000, material_pence: 1150, vat_pence: 2030 })] })
    expect([isToInvoice(whole, J), toInvoice(whole, J)]).toEqual([false, 0])
    expect(missing(whole, whole.jobs[J]).some((x) => x.key === 'invoice')).toBe(false)
  })
})

describe('invoices', () => {
  const two = [row({ ...charge({ labour_pence: 10000, vat_pence: 2000, number: 'A-2', on_day: '2027-01-09' }) }), row({ ...charge({ labour_pence: 5000, vat_pence: 1000, number: 'A' }) })] as Charge[]
  it('add up to what the job says it has been invoiced for', () => {
    expect(invoiced(two)).toEqual({ invoice_pence: 15000, vat_pence: 3000, invoiced_on: '2027-01-09', invoice_number: 'A, A-2' })
    expect(invoiced([])).toEqual({ invoice_pence: null, vat_pence: null, invoiced_on: null, invoice_number: '' })
  })
  it('are paid the oldest first', () => {
    expect(invoicesOf(two, [{ pence: 8000 }]).map((x) => [x.charge.number, x.total, x.paid])).toEqual([['A', 6000, 6000], ['A-2', 12000, 2000]])
    expect(invoicesOf(two, []).map((x) => x.paid)).toEqual([0, 0])
  })
  it('are numbered after the job', () => {
    expect(nextNumber('CP-1', [])).toBe('CP-1')
    expect(nextNumber('CP-1', [{ number: 'CP-1' }])).toBe('CP-1-2')
    expect(nextNumber('CP-1', [{ number: 'INV-9' }, { number: 'cp-1-3' }])).toBe('CP-1-4')
  })
  it('take one figure as the time first, then the materials, and what is left as time that has not been put in', () => {
    expect(putAgainst(10000, { labour: 9000, materials: 2000 })).toEqual({ labour_pence: 9000, material_pence: 1000 })
    expect(putAgainst(12000, { labour: 9000, materials: 2000 })).toEqual({ labour_pence: 10000, material_pence: 2000 })
    expect(putAgainst(5000, { labour: 9000, materials: 2000 })).toEqual({ labour_pence: 5000, material_pence: 0 })
    expect(putAgainst(5000, { labour: 0, materials: 0 })).toEqual({ labour_pence: 5000, material_pence: 0 })
  })
  it('are never for more than there is to charge, whichever of the two went out too high before', () => {
    expect(nextFor({ labour: 5000, materials: 2000 })).toEqual({ labour: 5000, materials: 2000 })
    expect(nextFor({ labour: -3000, materials: 10000 })).toEqual({ labour: 0, materials: 7000 })
    expect(nextFor({ labour: 4000, materials: -1000 })).toEqual({ labour: 3000, materials: 0 })
    expect(nextFor({ labour: -3000, materials: 1000 })).toEqual({ labour: 0, materials: 0 })
  })
})

describe('the sums', () => {
  it('leave no crumbs', () => {
    expect([forTime(227, 4500), withMarkup(1999, 17.5), vatOn(1999, { vat: 17.5 }), withMarkup(-1050, 10)]).toEqual([17025, 2349, 350, -1155])
    expect([vatOn(1000, { vat: null }), forTime(1, 4530)]).toEqual([0, 76])
  })
})
