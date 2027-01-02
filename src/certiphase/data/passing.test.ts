// What is accepted and invoiced in EProject, written down on the job here by itself.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host, Paper } from '../host'
import type { Backend, Pulled } from './backend'
import { passOver } from './passing'
import { set, start, stop, useCp } from './store'
import { keepUsual } from './usual'

const at = '2027-01-04T09:00:00.000Z'
const row = (id: string, x: object) => ({ id, created_at: at, updated_at: at, ...x })
const quote: Paper = { id: 'q1', kind: 'quote', number: 'Q0001', title: 'Rewire the barn', step: 'accepted', on: '2027-01-02', net: 420000, vat: 84000 }
const invoice: Paper = { ...quote, id: 'q1:invoice', kind: 'invoice', number: 'INV0001', step: 'sent', on: '2027-01-03' }
let papers: Paper[] = []
let rates: { rate_pence: number; markup: number; vat_rate: number | null; own: boolean }

async function begin(boss = true, jobs: object[] = [row('j1', { number: 'CP-27-0002', title: 'Rewire the barn', status: 'booked', staff: ['me'], eproject: 'b1' })]) {
  const pulled = { at, rows: { jobs, staff: [row('me', { name: 'Alex', boss, active: true })], settings: [row('s1', { data: {} })] }, counts: { jobs: jobs.length } } as unknown as Pulled
  const backend = { pull: async () => pulled, tidy: async () => {}, send: async () => ({}) } as unknown as Backend
  const eproject = { jobs: () => [{ id: 'b1', name: 'The Old Barn', has: { paper: {} } }], papers: async () => papers, rates: () => rates, paying: () => ({ name: 'Carter Electrical', sort: '123456', account: '12345678' }) }
  await start({ me: { id: 'me', name: 'Alex', email: 'alex@example.com', boss }, backend, eproject } as unknown as Host)
  useCp.setState({ online: true, heard: Date.now(), full: true, has: ['invoices', 'numbers'] as never })
}
const money = () => useCp.getState().all.money.j1

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'] })
  papers = []
  rates = { rate_pence: 4500, markup: 10, vat_rate: 20, own: true }
})
afterEach(async () => {
  await stop()
  vi.useRealTimers()
})

describe('what was agreed and invoiced in EProject', () => {
  it('is on the job here, with the number of the invoice', async () => {
    await begin()
    papers = [quote]
    expect(await passOver()).toBe(1)
    expect(money()).toMatchObject({ quote_pence: 420000 })
    papers = [quote, invoice]
    expect(await passOver()).toBe(1)
    expect(money()).toMatchObject({ invoice_number: 'INV0001', invoice_pence: 420000, vat_pence: 84000, invoiced_on: '2027-01-03' })
    // and it is not done again
    expect(await passOver()).toBe(0)
  })
  it('comes over together where neither is here yet', async () => {
    await begin()
    papers = [quote, invoice]
    expect(await passOver()).toBe(2)
    expect(money()).toMatchObject({ quote_pence: 420000, invoice_number: 'INV0001' })
  })
  it('leaves alone what has been changed here by hand', async () => {
    await begin()
    papers = [quote]
    await passOver()
    set('money', 'j1', { quote_pence: 400000 })
    papers = [{ ...quote, net: 450000 }]
    expect(await passOver()).toBe(0)
    expect(money()!.quote_pence).toBe(400000)
  })
  it('is for the creator to say where a build is more than one job', async () => {
    await begin(true, ['j1', 'j2'].map((id) => row(id, { number: id, title: '', status: 'booked', staff: [], eproject: 'b1' })))
    papers = [quote, invoice]
    expect(await passOver()).toBe(0)
    expect(money()).toBeUndefined()
  })
  it('waits until the account has been heard from, and is done by the creator’s own device', async () => {
    await begin()
    papers = [quote]
    useCp.setState({ heard: Date.now() - 120_000 })
    expect(await passOver()).toBeUndefined()
    expect(money()).toBeUndefined()
    await stop()
    await begin(false)
    expect(await passOver()).toBe(0)
  })
})

describe('what the creator charges and how they are paid', () => {
  const kept = () => useCp.getState().all.settings.s1.data.usual
  it('is kept for the engineers to make quotes and invoices with, and never what an hour costs', async () => {
    await begin()
    keepUsual()
    expect(kept()).toMatchObject({ vat_rate: 20, own: true, pay: { account: '12345678' } })
    expect(JSON.stringify(kept())).not.toContain('4500')
  })
  it('is not written over from a device that has not heard from the account', async () => {
    await begin()
    useCp.setState({ heard: undefined })
    keepUsual()
    expect(kept()).toBeUndefined()
  })
  it('is nothing until there is something set there', async () => {
    rates = { rate_pence: 0, markup: 0, vat_rate: null, own: false }
    await begin()
    keepUsual()
    expect(kept()).toBeUndefined()
  })
})
