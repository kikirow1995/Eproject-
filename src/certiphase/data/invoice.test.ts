// What is printed on an invoice, read back out of the PDF.

import { inflateSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoicesAt, PAYING } from '../model/invoice'
import { type All, nothing } from '../model/types'
import { invoicePdf } from './invoice'
import { useCp } from './store'

const J = 'j1'
const at = '2027-01-04T09:00:00.000Z'
const row = (id: string, x: object) => ({ [id]: { id, created_at: at, updated_at: at, ...x } }) as never
const company = { name: 'Carter Electrical', phone: '01632 960 100', email: 'office@carter.example', address: 'Unit 3, Station Yard\nSampleton', web: '' }
const pay = { ...PAYING, name: 'Carter Electrical', sort: '123456', account: '12345678' }
const money = { basis: 'price', quote_pence: 48000, invoice_pence: 48000, vat_pence: 9600, invoiced_on: '2027-01-05', paid_on: null, invoice_number: '27-0042', po_number: '', notes: 'Slow payers', due_on: '2027-01-19', invoice_words: '', reverse_rate: null, reminded_on: null }
const job = { number: '27-0042', title: 'New consumer unit', kind: '', status: 'finished', staff: [], client_id: 'c1', site: '', address: '', postcode: '', contact: '', contact_phone: '', about: 'The one who complains', finished_at: '2027-01-04T15:00:00.000Z', returns: 0 }
const client = { name: 'Mrs A. Patel', kind: 'home', contact: '', phone: '07700 900101', phone2: '', email: 'patel@example.com', address: '12 Hill Road\nSampleton', postcode: 'ZZ1 2AB', notes: 'Large dog' }
const have = (x: Partial<All> = {}) =>
  useCp.setState({ all: { ...nothing(), settings: row('s1', { data: { company } }), clients: row('c1', client), jobs: row(J, job), money: row(J, money), ...x } })

/** Every piece of text in it, in the order that it was put there. */
async function printed(whole = false, how = pay): Promise<string[]> {
  const x = invoicesAt(useCp.getState().all, J, 14)
  const { blob } = await invoicePdf(x[x.length - 1], how, whole)
  const pdf = Buffer.from(await blob.arrayBuffer())
  const out: string[] = []
  for (let i = pdf.indexOf('stream\n'); i >= 0; i = pdf.indexOf('stream\n', i + 7)) {
    if (pdf.subarray(i - 3, i).toString() === 'end') continue
    try {
      const words = inflateSync(pdf.subarray(i + 7)).toString('latin1')
      for (const [, s] of words.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)) out.push(s.replace(/\\(.)/g, '$1'))
    } catch {
      // a picture, or a font
    }
  }
  return out
}

beforeEach(() => {
  have()
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no logo here')))
})

describe('an invoice as a PDF', () => {
  it('says all that an invoice has to', async () => {
    const all = await printed()
    for (const x of ['Carter Electrical', 'Invoice 27-0042', 'Mrs A. Patel', '12 Hill Road', 'ZZ1 2AB', 'Unit 3, Station Yard', '01632 960 100', '5 Jan 2027', '19 Jan 2027', 'New consumer unit', '4 Jan 2027']) expect(all).toContain(x)
    const sums = all.slice(all.indexOf('Total before VAT'))
    expect(sums.slice(0, 8)).toEqual(['Total before VAT', '£480.00', 'VAT at 20%', '£96.00', 'Total', '£576.00', 'Amount due', '£576.00'])
    expect(all).toContain('Please pay £576.00 by 19 Jan 2027.')
    const how = all.slice(all.indexOf('How to pay'))
    for (const x of ['12-34-56', '12345678', 'Reference']) expect(how).toContain(x)
    // its number is the job’s own, and is not said twice
    expect(all).not.toContain('Job number')
  })
  it('says nothing that is only for those who work there', async () => {
    const all = (await printed(true)).join(' ')
    expect(all).not.toMatch(/complains|dog|Slow/)
  })
  it('says what has been paid of it, and then that it is paid', async () => {
    have({ payments: row('p1', { job_id: J, on_day: '2027-01-06', pence: 20000, how: 'bank', note: '' }) })
    let all = await printed()
    expect(all.slice(all.indexOf('Paid'), all.indexOf('Paid') + 4)).toEqual(['Paid', '-£200.00', 'Amount due', '£376.00'])
    have({ money: row(J, { ...money, paid_on: '2027-01-10' }) })
    all = await printed()
    expect(all).toContain('Paid in full')
    expect(all).not.toContain('How to pay')
    expect(all).not.toContain('19 Jan 2027')
  })
  it('has no VAT on it for somebody who is not registered, and says so where the customer accounts for it', async () => {
    have({ money: row(J, { ...money, vat_pence: null }) })
    expect((await printed()).join(' ')).not.toMatch(/VAT/)
    have({ money: row(J, { ...money, vat_pence: null, reverse_rate: 20 }) })
    const all = (await printed(false, { ...pay, vat_no: 'GB 123 4567 89' })).join(' ')
    expect(all).toMatch(/VAT number GB 123 4567 89/)
    expect(all).toMatch(/Domestic reverse charge applies: the customer accounts to HMRC for the VAT of £96\.00 \(20%\)/)
    expect(all).toMatch(/Amount due £480\.00/)
  })
  it('says where the work was, if that was somewhere else', async () => {
    expect(await printed()).not.toContain('Work carried out at')
    have({ jobs: row(J, { ...job, site: 'Flat 2', address: '9 Mill Lane', postcode: 'ZZ3 4CD' }) })
    const all = await printed()
    for (const x of ['Work carried out at', 'Flat 2', '9 Mill Lane', 'ZZ3 4CD']) expect(all).toContain(x)
  })
  it('has the days, the hours and the materials of one by the hour where they are asked for, and nobody’s name', async () => {
    have({
      money: row(J, { ...money, basis: 'hourly', quote_pence: null, rate_pence: 4500, markup: 20, vat_rate: 20 }),
      staff: row('sam', { name: 'Sam Carter', active: true }),
      times: row('t1', { job_id: J, staff_id: 'sam', kind: 'job', starts: '2027-01-04T08:00:00.000Z', ends: '2027-01-04T11:00:00.000Z', break_mins: 0, state: 'agreed', note: 'Took a while' }),
      materials: row('m1', { job_id: J, bill_id: null, name: 'RCBO, 32 A', code: '', qty: 2, unit: 'each', pence: 1500, state: 'used', by_id: 'sam' }),
      charges: row('h1', { job_id: J, on_day: '2027-01-05', number: '27-0042', labour_pence: 13500, material_pence: 3600, other_pence: 0, other_for: '', vat_pence: 3420, due_on: '2027-01-19', words: '', reverse_rate: null, reminded_on: null }),
    })
    const short = await printed()
    expect(short).toContain('3 h at £45 an hour')
    expect(short).not.toContain('RCBO, 32 A')
    const all = await printed(true)
    const from = all.indexOf('Time')
    expect(all.slice(from, from + 7)).toEqual(['Time', 'Date', 'Hours', 'Before VAT', '4 Jan 2027', '3 h', '£135.00'])
    for (const x of ['RCBO, 32 A', '2', '£36.00']) expect(all).toContain(x)
    expect(all.join(' ')).not.toMatch(/Sam Carter|Took a while/)
  })
})
