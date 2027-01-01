import { describe, expect, it } from 'vitest'
import type { Drawn, Paper } from '../host'
import { couldBe, cutTo, drawnFor, inOrder, jobOf, nameOf, onItSaid, saysMore, toldOf } from './there'
import type { Charge, Client, Job, Money, Payment } from './types'

const NOW = '2027-02-10'
const money = (x: Partial<Money> = {}): Money => ({ id: 'job', created_at: '', updated_at: '', basis: 'price', quote_pence: null, rate_pence: null, markup: null, vat_rate: null, invoice_number: '', invoice_pence: null, vat_pence: null, invoiced_on: null, paid_on: null, po_number: '', notes: '', ...x })
const quote = (x: Partial<Paper> = {}): Paper => ({ id: 'q1', kind: 'quote', number: 'Q0031', title: 'Kitchen rewire', step: 'accepted', on: '2027-02-01', net: 124000, vat: 24800, ...x })
const invoice = (x: Partial<Paper> = {}): Paper => ({ ...quote(), id: 'q1:invoice', kind: 'invoice', number: 'INV0044', step: 'sent', on: '2027-02-05', ...x })
const charge = (x: Partial<Charge>): Charge => ({ id: 'c1', created_at: '', updated_at: '', job_id: 'job', on_day: '2027-02-05', number: '', labour_pence: 0, material_pence: 0, other_pence: 0, other_for: '', vat_pence: 0, by_id: null, ...x })
const payment = (pence: number): Payment => ({ id: `p${pence}`, created_at: '', updated_at: '', job_id: 'job', on_day: '2027-02-06', pence, how: 'bank', note: '' }) as Payment
const told = (papers: Paper[], m?: Money, charges: Charge[] = [], payments: Payment[] = []) => toldOf(papers, { money: m, charges, payments }, NOW)
/** What each line says and offers. */
const lines = (...x: Parameters<typeof told>) => told(...x).map((t) => [t.words, t.net, t.does ?? (t.same ? 'same' : '')])

describe('what there is on the project of a job', () => {
  it('is said in a few words, with the year only where it is not this one', () => {
    expect(onItSaid({ certs: [{ kind: 'Condition Report (EICR)', on: '2027-01-03' }], paper: { kind: 'quote', number: 'Q0031', step: 'accepted' }, open: 4 }, NOW)).toBe('EICR issued 3 Jan. Quote Q0031 accepted. 4 notes and observations to deal with.')
    expect(onItSaid({ certs: [{ kind: 'Fire alarm certificate', on: '2026-12-03' }, { kind: 'Condition Report (EICR)', on: null }], drafts: 1, progress: 60, open: 1 }, NOW)).toBe('Fire alarm certificate issued 3 Dec 2026, with 1 more certificate. 1 certificate not issued yet. Work 60% complete. 1 note or observation to deal with.')
  })
  it('is nothing at all where there is nothing on it', () => {
    expect([onItSaid(undefined), onItSaid({})]).toEqual(['', ''])
  })
})

describe('which project is whose', () => {
  const client = (x: Partial<Client> = {}): Client => ({ id: 'c1', name: 'Mr J. Smith', kind: 'home', address: '4 Mill Lane', postcode: 'LS21 1AA', ...x }) as Client
  const job = (x: Partial<Job> = {}): Job => ({ id: 'j1', site: '', address: '', postcode: '', contact: '', contact_phone: '', eproject: null, ...x }) as Job
  const drawn = (id: string, x: Partial<Drawn> = {}): Drawn => ({ id, name: id, ref: '', client: 'Mr J. Smith', address: '', postcode: '', updated: 1, ...x })
  const ids = (list: Drawn[]) => list.map((d) => d.id)

  it('offers a job the ones for its client that are on no other, those at the same place first', () => {
    const all = [drawn('elsewhere', { postcode: 'LS1 1AA', updated: 9 }), drawn('here', { postcode: 'ls211aa', updated: 2 }), drawn('taken', { postcode: 'LS21 1AA' }), drawn('sample', { sample: true }), drawn('other', { client: 'Mrs Bell', postcode: 'LS21 1AA' })]
    expect(ids(couldBe(job(), client(), [{ eproject: 'taken' }], all))).toEqual(['here', 'elsewhere'])
    // a job that was made on one is only a part of it
    expect(ids(couldBe(job(), client(), [{ eproject: 'taken', explain: 'e1' }], all))).toContain('taken')
    // at the job's own address, where it has one
    expect(ids(couldBe(job({ address: '9 New Road', postcode: 'LS1 1AA' }), client(), [], all)).slice(0, 2)).toEqual(['elsewhere', 'here'])
  })
  it('goes by the place where the job has no client', () => {
    expect(ids(couldBe(job({ postcode: 'LS21 1AA' }), undefined, [], [drawn('a', { postcode: 'LS21 1AA' }), drawn('b', { postcode: 'LS1 1AA' }), drawn('c')]))).toEqual(['a'])
    expect(couldBe(job(), undefined, [], [drawn('c')])).toEqual([])
  })
  it('says which job here one may be already, before it is brought in as another', () => {
    const jobs = [job({ id: 'old', client_id: 'c1', created_at: '2027-01-01' }), job({ id: 'new', client_id: 'c1', created_at: '2027-02-01' }), job({ id: 'linked', client_id: 'c1', created_at: '2027-03-01', eproject: 'x' }), job({ id: 'away', client_id: 'c1', address: '9 New Road', postcode: 'LS1 1AA', created_at: '2027-04-01' })]
    expect(jobOf(drawn('a', { postcode: 'ls21 1aa' }), jobs, { c1: client() })?.id).toBe('new')
    expect([drawn('b', { postcode: 'LS6 2BB' }), drawn('c', { client: 'Mrs Bell', postcode: 'LS21 1AA' }), drawn('d')].map((d) => jobOf(d, jobs, { c1: client() }))).toEqual([undefined, undefined, undefined])
  })
  it('has something to call one that has had its name taken off', () => {
    expect([nameOf(drawn('Kitchen')), nameOf(drawn('p1', { name: ' ' }))]).toEqual(['Kitchen', 'Untitled project'])
  })
  it('knows what of a job its project says as well', () => {
    const was = job({ title: 'Rewire', kind: 'Rewire', about: '', client_id: 'c1', number: 'CP-27-0001', access: '' })
    for (const x of [{ title: 'Full rewire' }, { address: '9 New Road' }, { postcode: 'LS1 1AA' }, { site: 'Flat 3' }, { about: 'First floor only' }, { client_id: 'c2' }]) expect(saysMore(was, { ...was, ...x }), JSON.stringify(x)).toBe(true)
    // the number goes over by itself, and how to get in is never passed on
    for (const x of [{ number: 'CP-27-0009' }, { access: 'Key safe 1234' }, { contact: 'Sam Carter' }, { title: 'Rewire ' }, { client_id: null }, { kind: 'Other' }, { urgent: true }]) expect(saysMore(was, { ...was, ...x }), JSON.stringify(x)).toBe(false)
  })
  it('does not show one client the projects of another of the same name', () => {
    const twin = client({ id: 'c2', postcode: 'LS6 2BB' })
    const all = [drawn('mine', { postcode: 'LS21 1AA' }), drawn('theirs', { postcode: 'LS6 2BB' }), drawn('linked', { postcode: 'LS9 9ZZ' }), drawn('unknown')]
    expect(ids(drawnFor(client(), [{ eproject: 'linked', postcode: 'LS9 9ZZ' }], [client(), twin], all)).sort()).toEqual(['linked', 'mine', 'unknown'])
    // with nobody else of that name, all of them are theirs
    expect(drawnFor(client(), [], [client()], all).length).toBe(4)
  })
})

describe('the numbers that projects are given when they are brought in', () => {
  const said = (...x: Parameters<typeof inOrder<{ ref: string; updated: number }>>) => inOrder(...x).map((o) => [o.d.updated, o.number])
  it('are their own where no job has them, and those go first', () => {
    // the oldest has no reference: it is given a number last, when it is plain which ones are in use
    expect(said([{ ref: 'CP-27-0009', updated: 3 }, { ref: '', updated: 1 }, { ref: ' J-4 ', updated: 2 }], [{ number: 'CP-27-0008' }])).toEqual([[2, 'J-4'], [3, 'CP-27-0009'], [1, undefined]])
  })
  it('are new ones where a job has it already, or two of them have the same', () => {
    expect(said([{ ref: 'cp-27-0008', updated: 1 }, { ref: 'J-4', updated: 3 }, { ref: 'j-4', updated: 2 }], [{ number: 'CP-27-0008' }])).toEqual([[2, 'j-4'], [1, undefined], [3, undefined]])
  })
  it('are new ones where theirs is longer than the number of a job can be', () => {
    expect(said([{ ref: 'PO 4500123456, for the annexe at 12 High Street', updated: 1 }, { ref: 'J-4', updated: 2 }], [])).toEqual([[2, 'J-4'], [1, undefined]])
  })
  it('are all new where that is what was asked for, the oldest first', () => {
    expect(said([{ ref: 'J-5', updated: 2 }, { ref: 'J-4', updated: 1 }], [], true)).toEqual([[1, undefined], [2, undefined]])
  })
})

describe('what is brought in', () => {
  it('is no longer than the account takes, as one box that is would lose the client and all of their jobs', () => {
    const phone = '01632 960111 (home), 01632 960112 (work), 01632 960113 (after six in the evening)'
    expect(cutTo({ name: 'Mrs Bell', phone, address: '4 Mill Lane\nOtley' })).toEqual({ name: 'Mrs Bell', phone: phone.slice(0, 60), address: '4 Mill Lane\nOtley' })
    expect(cutTo({ title: 'x'.repeat(300) }).title).toHaveLength(200)
  })
})

describe('the agreed price', () => {
  it('is offered from the quote that was accepted, and not once it is the same here', () => {
    expect(lines([quote()], undefined)).toEqual([['Quote Q0031 accepted', 124000, 'price']])
    expect(lines([quote()], money({ quote_pence: 100000 }))).toEqual([['Quote Q0031 accepted', 124000, 'price']])
    expect(lines([quote()], money({ quote_pence: 124000 }))).toEqual([['Quote Q0031 accepted', 124000, 'same']])
  })
  it('is all that has been accepted, where the extras had a quote of their own', () => {
    const [t] = told([quote(), quote({ id: 'q2', number: 'Q0032', step: 'declined', net: 99900 }), quote({ id: 'q3', number: 'Q0033', net: 20000, vat: 4000 })], money({ quote_pence: 124000 }))
    expect([t.words, t.net, t.vat, t.more, t.does]).toEqual(['2 quotes accepted', 144000, 28800, 'Q0031, Q0033', 'price'])
  })
  it('is nothing to go by until it has been accepted', () => {
    expect(lines([quote({ step: 'sent' })])).toEqual([['Quote Q0031 sent', 124000, '']])
    expect(lines([quote({ step: 'draft' })])).toEqual([])
  })
  it('is offered for one that is charged by the hour until that has been invoiced', () => {
    const hourly = money({ basis: 'hourly', rate_pence: 4500 })
    expect(lines([quote()], hourly)).toEqual([['Quote Q0031 accepted', 124000, 'price']])
    const [t] = told([quote()], hourly, [charge({ labour_pence: 9000 })])
    expect([t.does, t.hint]).toEqual([undefined, 'This job is charged by the hour and has been invoiced, so its price stays as it is.'])
  })
})

describe('an invoice from there, on a job at an agreed price', () => {
  const agreed = { quote_pence: 124000 }
  it('is offered once it has been sent, and is known once it is here, whatever number it has been given', () => {
    expect(lines([quote(), invoice({ step: 'draft' })], money(agreed)).length).toBe(1)
    expect(lines([quote(), invoice()], money(agreed)).at(-1)).toEqual(['Invoice INV0044 sent', 124000, 'invoice'])
    expect(lines([quote(), invoice()], money({ ...agreed, invoiced_on: '2027-02-05', invoice_pence: 124000, vat_pence: 24800, invoice_number: 'CP-27-0001' })).at(-1)).toEqual(['Invoice INV0044 sent', 124000, 'same'])
  })
  it('can put right one that was written down here with other figures, such as without the VAT', () => {
    expect(lines([quote(), invoice()], money({ ...agreed, invoiced_on: '2027-02-05', invoice_pence: 124000 })).at(-1)).toEqual(['Invoice INV0044 sent', 124000, 'correct'])
  })
  it('is not taken for all of the price while it is only a deposit', () => {
    const deposit = invoice({ id: 'q2:invoice', number: 'INV0041', net: 40000, vat: 8000, of: 'q1', step: 'paid', on: '2027-02-02' })
    const [, first] = told([quote(), deposit], money(agreed))
    expect([first.words, first.does, first.hint]).toEqual(['Invoice INV0041 paid', undefined, 'This is for part of the price. It can be recorded here once the final invoice has been sent.'])
    const [, both] = told([quote(), deposit, invoice({ net: 84000, vat: 16800 })], money(agreed))
    expect([both.words, both.net, both.vat, both.number, both.on, both.does, both.hint]).toEqual(['2 invoices sent', 124000, 24800, 'INV0041, INV0044', '2027-02-05', 'invoice', undefined])
  })
  it('says what has been accepted and is on no invoice yet', () => {
    const [, t] = told([quote(), quote({ id: 'q3', number: 'Q0033', net: 20000, vat: 4000 }), invoice()], money({ quote_pence: 144000 }))
    expect([t.does, t.hint]).toEqual(['invoice', '£200 more has been accepted and is not invoiced yet.'])
  })
  it('takes nothing off that for an invoice that was never quoted for, or for what one came to over its quote', () => {
    const callOut = invoice({ id: 'q9:invoice', number: 'INV0050', net: 8000, vat: 1600 })
    expect(told([quote(), callOut], money(agreed))[1].hint).toBe('£1,240 more has been accepted and is not invoiced yet.')
    const extras = quote({ id: 'q3', number: 'Q0033', net: 20000, vat: 4000 })
    expect(told([quote(), extras, invoice({ net: 130000, vat: 26000 })], money({ quote_pence: 144000 }))[1].hint).toBe('£200 more has been accepted and is not invoiced yet.')
    // and nothing is said once each has its own
    expect(told([quote(), callOut, invoice()], money(agreed))[1].hint).toBeUndefined()
  })
  it('has no VAT where the company is not registered for it', () => {
    expect(lines([invoice({ vat: 0 })], money({ invoiced_on: '2027-02-05', invoice_pence: 124000 }))).toEqual([['Invoice INV0044 sent', 124000, 'same']])
  })
})

describe('an invoice from there, on a job charged by the hour', () => {
  const hourly = money({ basis: 'hourly', rate_pence: 4500, vat_rate: 20 })
  it('is one of its own here as well, known by its number or else by what it comes to', () => {
    const two = [invoice({ id: 'a', number: 'INV0044', net: 9000, vat: 1800 }), invoice({ id: 'b', number: 'INV0050', net: 5000, vat: 1000 })]
    expect(lines(two, hourly).map((x) => x[2])).toEqual(['invoice', 'invoice'])
    expect(lines(two, hourly, [charge({ number: 'inv0044 ', labour_pence: 9000, vat_pence: 1800 })]).map((x) => x[2])).toEqual(['same', 'invoice'])
    // written down here under the number of the job
    expect(lines(two, hourly, [charge({ number: 'CP-27-0001', labour_pence: 5000, vat_pence: 1000 })]).map((x) => x[2])).toEqual(['invoice', 'same'])
  })
  it('is never matched twice with the one that is here', () => {
    const twins = [invoice({ id: 'a', number: 'INV1', net: 9000, vat: 1800 }), invoice({ id: 'b', number: 'INV2', net: 9000, vat: 1800 })]
    expect(lines(twins, hourly, [charge({ number: 'CP-27-0001', labour_pence: 9000, vat_pence: 1800 })]).map((x) => x[2])).toEqual(['same', 'invoice'])
  })
  it('says which one here to put right', () => {
    const [t] = told([invoice({ net: 9000, vat: 1800 })], hourly, [charge({ number: 'INV0044', labour_pence: 9000 })])
    expect([t.does, t.charge]).toEqual(['correct', 'c1'])
  })
})

describe('a payment', () => {
  const sent = { quote_pence: 124000, invoiced_on: '2027-02-05', invoice_pence: 124000, vat_pence: 24800 }
  const paid = [quote(), invoice({ step: 'paid', paid: 148800 })]
  it('is offered once the invoice is here and has been paid there, for what is still to come', () => {
    expect(told(paid, money(sent)).at(-1)).toMatchObject({ does: 'payment', net: 148800 })
    expect(told(paid, money(sent), [], [payment(48800)]).at(-1)).toMatchObject({ does: 'payment', net: 100000 })
    expect(told(paid, money({ ...sent, paid_on: '2027-02-08' })).some((t) => t.does)).toBe(false)
  })
  it('is only as much as has been paid there', () => {
    expect(told([quote(), invoice({ paid: 50000 })], money(sent)).at(-1)).toMatchObject({ does: 'payment', net: 50000, more: 'INV0044' })
    expect(told([quote(), invoice({ paid: 50000 })], money(sent), [], [payment(50000)]).some((t) => t.does)).toBe(false)
  })
  it('is not offered before the invoice is', () => {
    expect(told(paid, money({ quote_pence: 124000 })).map((t) => t.does)).toEqual([undefined, 'invoice'])
  })
})
