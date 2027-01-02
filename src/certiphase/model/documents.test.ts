// The documents of both halves of the app as one list: what is in it, what is in both, and what each is found by.

import { describe, expect, it } from 'vitest'
import { countOf, type Doc, docMatches, docsOf, invoiceLink, nameOf, theOne, together } from './documents'
import { type All, nothing } from './types'

const at = '2027-01-04T09:00:00.000Z'
const rows = (list: object[]) => Object.fromEntries(list.map((x) => [(x as { id: string }).id, { created_at: at, updated_at: at, ...x }])) as never
const DAY = '2027-01-20'
const world = (): All => ({
  ...nothing(),
  clients: rows([{ id: 'c1', name: 'Mrs A. Patel', address: '12 Hill Road', postcode: 'ZZ1 2AB' }]),
  jobs: rows([
    { id: 'j1', number: 'CP-27-0009', title: 'New consumer unit', kind: '', client_id: 'c1', staff: [], site: '', address: '', postcode: '', eproject: 'b1' },
    { id: 'j2', number: 'CP-27-0010', title: 'Garden lights', kind: '', client_id: 'c1', staff: [], site: '', address: '', postcode: '', eproject: null },
  ]),
  money: rows([
    { id: 'j1', basis: 'price', invoiced_on: '2027-01-05', invoice_pence: 48000, vat_pence: 9600, invoice_number: 'INV-0007', due_on: '2027-01-19', papers: ['p1'], po_number: 'PO 88', notes: '', paid_on: null },
    { id: 'j2', basis: 'price', invoiced_on: null, papers: [], notes: '', paid_on: null },
  ]),
  quotes: rows([
    { id: 'q1', number: 'CQ-27-0001', job_no: 'CP-27-0011', client_id: 'c1', title: 'Shed supply', about: '', address: '', postcode: '', vat_rate: 20, reverse_rate: null, lines: [{ id: 'l', words: 'All of it', qty: 1, pence: 10000 }], made_on: '2027-01-06', until_on: '2027-02-05', terms: '', state: 'sent', sent_on: '2027-01-06', decided_on: null, job_id: null, by_id: null },
    { id: 'q2', number: 'CQ-27-0002', job_no: 'CP-27-0009', client_id: 'c1', title: 'New consumer unit', about: '', address: '', postcode: '', vat_rate: null, reverse_rate: null, lines: [], made_on: '2027-01-02', until_on: null, terms: '', state: 'draft', sent_on: null, decided_on: null, job_id: 'j1', by_id: null },
  ]),
  certs: rows([{ id: 'x1', kind: 'EICR', number: 'E-1', job_id: 'j1', client_id: null, file_id: 'f9', issued_on: '2027-01-07', next_on: null, outcome: 'satisfactory', eproject: 'cert-1', superseded: false }, { id: 'x2', kind: 'EICR', number: 'E-2', job_id: 'j1', client_id: null, file_id: null, issued_on: null }]),
  files: rows([
    { id: 'f1', job_id: 'j2', kind: 'report', type: 'application/pdf', path: 'a', name: 'CP-27-0010 Job report.pdf', caption: '' },
    { id: 'f2', job_id: 'j2', kind: 'photo', type: 'image/jpeg', path: 'b', name: '', caption: '' },
    { id: 'f3', job_id: 'j2', kind: 'drawing', type: 'application/pdf', path: 'c', name: 'Layout.pdf', caption: '' },
    { id: 'f4', job_id: null, staff_id: 's', kind: 'payslip', type: 'application/pdf', path: 'd', name: 'Payslip.pdf', caption: '' },
  ]),
})
const there = (x: Partial<Doc>): Doc => ({ key: 'e', kind: 'quote', from: 'eproject', number: '', job_no: '', title: '', who: '', on: '2027-01-01', says: '', id: 'e', mark: '1', ...x })

describe('the documents that are here', () => {
  const list = docsOf(world(), 14, DAY)
  const of = (key: string) => list.find((d) => d.key === key)!
  it('are the quotes, the invoices, the certificates with a document, and what else is on a job', () => {
    expect(list.map((d) => d.key).sort()).toEqual(['c:x1', 'f:f1', 'f:f3', 'i:j1', 'q:q1', 'q:q2'])
    expect(countOf(list)).toEqual({ quote: 2, invoice: 1, certificate: 1, report: 1, drawing: 1, other: 0 })
  })
  it('go by the number of their job, and a quote with no job by the one that it will have', () => {
    expect(['c:x1', 'f:f1', 'i:j1', 'q:q1', 'q:q2'].map((k) => of(k).job_no)).toEqual(['CP-27-0009', 'CP-27-0010', 'CP-27-0009', 'CP-27-0011', 'CP-27-0009'])
  })
  it('say what they come to and how they stand', () => {
    expect(of('i:j1')).toMatchObject({ number: 'INV-0007', pence: 57600, is: { look: 'bad' }, build: 'b1', job: 'j1' })
    expect(of('q:q1')).toMatchObject({ pence: 12000 })
    expect([of('q:q1').draft, of('q:q2').draft]).toEqual([undefined, true])
  })
  it('are found by the job number however it is typed, and by their own, their sort and who they are for', () => {
    const found = (typed: string) => list.filter((d) => docMatches(typed, d)).map((d) => d.key).sort()
    expect(found('CP-27-0009')).toEqual(['c:x1', 'i:j1', 'q:q2'])
    expect(found('cp-27-0009')).toEqual(found('CP-27-0009'))
    expect(found('inv-0007')).toEqual(['i:j1'])
    expect(found('invoice patel')).toEqual(['i:j1'])
    expect(found('PO 88')).toEqual(['i:j1'])
    // typed in as its file is called
    expect(found('CERT-CP-27-0009-1')).toEqual(['c:x1'])
    expect(found('INVOICE-CP-27-0009-2.pdf')).toEqual(['i:j1'])
  })
})

describe('the two halves as one list', () => {
  it('has a document that is in both once, and the one the customer has is the one that was made', () => {
    const theirs = [there({ key: 'e:1', kind: 'invoice', number: 'inv-0007', link: invoiceLink('b1', 'inv-0007') }), there({ key: 'e:2', number: 'Q-1' })]
    const list = together(docsOf(world(), 14, DAY), theirs)
    const both = list.find((d) => d.key === 'i:j1')!
    expect(both.also?.key).toBe('e:1')
    expect(theOne(both).key).toBe('e:1')
    expect(list.filter((d) => d.from === 'eproject').map((d) => d.key)).toEqual(['e:2'])
  })
  it('gives one that is on a job the number of that job from either side, whatever the build that keeps it goes by', () => {
    const cert = (x: Partial<Doc>): Doc => there({ kind: 'certificate', link: 'certificate 1', ...x })
    const here = cert({ key: 'c:1', from: 'certiphase', job: 'j', job_no: 'CP-27-0001', copied: true })
    const number = (a: Doc, b: Doc) => [together([a], [b])[0].job_no, together([b], [a])[0].job_no]
    // it was filed on a job that has no build, and is kept on one that was made for it
    expect(number(here, cert({ key: 'e:1', build: 'kept', job_no: 'CP-27-0002' }))).toEqual(['CP-27-0001', 'CP-27-0001'])
    // the build is that job: what was made there has the number of it on it
    expect(number({ ...here, build: 'b' }, cert({ key: 'e:1', build: 'b', job_no: 'CP-27-0002' }))).toEqual(['CP-27-0002', 'CP-27-0002'])
    // on no job there, or on a build with no number yet
    expect(number({ ...here, job: undefined, job_no: '' }, cert({ key: 'e:1', build: 'b', job_no: 'CP-27-0002' }))).toEqual(['CP-27-0002', 'CP-27-0002'])
    expect(number({ ...here, build: 'b' }, cert({ key: 'e:1', build: 'b', job_no: '' }))).toEqual(['CP-27-0001', 'CP-27-0001'])
  })
  it('keeps one with the same number that is for another build', () => {
    expect(together(docsOf(world(), 14, DAY), [there({ key: 'e:1', kind: 'invoice', number: 'INV-0007', link: invoiceLink('b2', 'INV-0007') })]).filter((d) => d.kind === 'invoice')).toHaveLength(2)
  })
  it('goes by the payment that only one of the sides has been told of', () => {
    const link = invoiceLink('b1', 'INV-0007')
    const paid = there({ key: 'e:1', kind: 'invoice', number: 'INV-0007', link, left: 0, is: { name: 'Paid', look: 'good' } })
    expect(together(docsOf(world(), 14, DAY), [paid]).find((d) => d.key === 'i:j1')).toMatchObject({ left: 0, is: { name: 'Paid' } })
    expect(together(docsOf(world(), 14, DAY), [{ ...paid, left: 57600, is: { name: 'To be paid' } }]).find((d) => d.key === 'i:j1')!.is!.look).toBe('bad')
  })
  it('does not count one that stands for several there as one more', () => {
    const [a, b] = ['INV-1', 'INV-2'].map((n) => invoiceLink('b1', n)!)
    const sum = there({ key: 'i:sum', from: 'certiphase', kind: 'invoice', number: 'INV-1, INV-2', links: [a, b] })
    const two = [there({ key: 'e:1', kind: 'invoice', link: a }), there({ key: 'e:2', kind: 'invoice', link: b })]
    expect(together([sum], two).map((d) => d.key).sort()).toEqual(['e:1', 'e:2'])
    // with one of them gone from there, it is all that says what was invoiced
    expect(together([sum], two.slice(1)).map((d) => d.key)).toContain('i:sum')
  })
  it('has the newest first', () => {
    const on = together(docsOf(world(), 14, DAY), [there({ on: '2027-01-08' })]).map((d) => d.on)
    expect(on).toEqual([...on].sort().reverse())
  })
})

it('calls each by what it is and its number, once', () => {
  expect(nameOf({ kind: 'quote', number: 'CQ-27-0001' })).toBe('Quote CQ-27-0001')
  expect(nameOf({ kind: 'certificate', number: 'EICR-0042', sort: 'EICR' })).toBe('EICR-0042')
  expect(nameOf({ kind: 'report', number: '', sort: 'Job report' })).toBe('Job report')
})
