// What is printed on a quote, read back out of the PDF.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PAYING } from '../model/invoice'
import { type Client, nothing, type Quote } from '../model/types'
import { inPdf } from './inpdf'
import { quotePdf } from './quote'
import { useCp } from './store'

const at = '2027-01-04T09:00:00.000Z'
const company = { name: 'Carter Electrical', phone: '01632 960 100', email: 'office@carter.example', address: 'Unit 3, Station Yard\nSampleton', web: '' }
const client = { id: 'c1', created_at: at, updated_at: at, name: 'Mrs A. Patel', kind: 'home', contact: '', phone: '', phone2: '', email: '', address: '12 Hill Road\nSampleton', postcode: 'ZZ1 2AB', notes: 'Large dog' } as unknown as Client
const quote: Quote = {
  job_no: 'CP-27-0009',
  id: 'q1', created_at: at, updated_at: at, number: 'CQ-27-0001', client_id: 'c1', title: 'Garden lighting', about: 'Along the path and round the pond.', address: '', postcode: '', vat_rate: 20, reverse_rate: null,
  lines: [{ id: 'a', words: 'Supply and fit spike lights\nWith cable and glands', qty: 6, pence: 8500 }, { id: 'b', words: 'Discount', qty: 1, pence: -3000 }],
  made_on: '2027-01-05', until_on: '2027-02-04', terms: 'Half of it before we start.', state: 'draft', sent_on: null, decided_on: null, job_id: null, by_id: null,
}
const printed = async (q: Partial<Quote> = {}, c: Client | undefined = client, pay = PAYING) => inPdf((await quotePdf({ ...quote, ...q }, c, pay)).blob)

beforeEach(() => {
  useCp.setState({ all: { ...nothing(), settings: { s1: { id: 's1', created_at: at, updated_at: at, data: { company } } } as never } })
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no logo here')))
})

describe('a quote as a PDF', () => {
  it('says who it is for and from, what is to be done, what it comes to and how to say yes', async () => {
    const all = await printed()
    for (const x of ['Carter Electrical', 'Quote CQ-27-0001', 'Mrs A. Patel', '12 Hill Road', 'Unit 3, Station Yard', '5 Jan 2027', '4 Feb 2027', 'Garden lighting', 'Along the path and round the pond.', 'With cable and glands', 'Terms', 'Half of it before we start.']) expect(all).toContain(x)
    expect(all.slice(all.indexOf('Total before VAT'), all.indexOf('Terms'))).toEqual(['Total before VAT', '£480.00', 'VAT at 20%', '£96.00', 'Total', '£576.00'])
    expect(all).toEqual(expect.arrayContaining(['Job number', 'CP-27-0009']))
    expect(all.join(' ')).toContain('Please call 01632 960 100 or email office@carter.example, and give the job number CP-27-0009. This price is valid until 4 Feb 2027.')
    // one from before there was a number for it
    expect((await printed({ job_no: '' })).join(' ')).toContain('give the quote number CQ-27-0001.')
    expect(all.join(' ')).not.toMatch(/dog|How to pay|Draft/i)
  })
  it('has how many and what each is only where there is more than one of something', async () => {
    expect(await printed()).toEqual(expect.arrayContaining(['Quantity', 'Each', '6', '£85.00', '£510.00', '-£30.00']))
    expect(await printed({ lines: [{ id: 'a', words: 'All of it', qty: 1, pence: 1000 }] })).not.toContain('Quantity')
  })
  it('has one sum where there is no VAT, and says who pays it where the reverse charge applies', async () => {
    const none = await printed({ vat_rate: null })
    expect(none).not.toContain('Total before VAT')
    expect(none).toContain('Amount')
    expect((await printed({ vat_rate: null, reverse_rate: 20 })).join(' ')).toContain('the customer accounts to HMRC for the VAT of £96.00 (20%)')
  })
  it('says where the work is, where that is somewhere else, and can be made with no client', async () => {
    expect(await printed({ address: '4 Mill Lane', postcode: 'ZZ2 2AB' })).toEqual(expect.arrayContaining(['Work to be carried out at', '4 Mill Lane']))
    const all = await printed({ client_id: null }, undefined as never)
    expect(all).toContain('Garden lighting')
  })
})
