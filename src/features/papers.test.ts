import { beforeEach, describe, expect, it } from 'vitest'
import { keepCopy, openExample } from '../model/examples/open'
import { noParty } from '../model/party'
import { paperId, papersOf } from '../model/papers'
import { defaultTrade } from '../model/quote'
import { useStore } from '../model/store'
import type { Party } from '../model/types'
import { storage } from '../platform/storage'
import { askingOf, coverOf, newNumber, readPaper, startPaper } from './papers'

const S = () => useStore.getState()
const PAT: Party = { ...noParty(), name: 'Pat Lowe', email: 'pat@example.com', address: '14 Orchard Road, Westbury, BA13 4XX', postcode: 'BA13 4XX' }

describe('a quote for somebody there is no job for', () => {
  beforeEach(async () => {
    const kv = await storage()
    for (const k of await kv.keys('')) await kv.del(k)
    useStore.setState((s) => ({ ready: true, index: [], bin: [], project: null, own: null, past: [], future: [], dirty: false, settings: { ...s.settings, welcomed: true } }))
  })

  it('knows where the work is as well as who it is for, each with its postcode once', async () => {
    await startPaper('quote', { who: PAT })
    expect(S().project).toMatchObject({ only: 'paper', name: 'Pat Lowe', siteAddress: '14 Orchard Road, Westbury', sitePostcode: 'BA13 4XX', client: { name: 'Pat Lowe', address: '14 Orchard Road, Westbury', postcode: 'BA13 4XX' } })
  })
  it('is for where the work was asked for, when that is said', async () => {
    await startPaper('quote', { who: { ...PAT, address: '', postcode: '' }, at: { address: '22 High Street, Trowbridge', postcode: 'BA14 8AA' }, title: 'Cooker circuit' })
    expect(S().project).toMatchObject({ name: 'Cooker circuit', siteAddress: '22 High Street, Trowbridge', sitePostcode: 'BA14 8AA' })
    // somebody whose own address is known already keeps it
    await startPaper('quote', { who: PAT, at: { address: '22 High Street, Trowbridge', postcode: 'BA14 8AA' } })
    expect(S().project).toMatchObject({ siteAddress: '22 High Street, Trowbridge', client: { address: PAT.address, postcode: 'BA13 4XX' } })
  })
  it('asks where it is for a landlord, whose last one was somewhere else', async () => {
    await startPaper('quote', { who: PAT, at: { address: '22 High Street, Trowbridge', postcode: 'BA14 8AA' } })
    await startPaper('quote', { who: PAT })
    expect(S().project).toMatchObject({ siteAddress: '', client: { postcode: 'BA13 4XX' } })
  })
  it('is not said to be for them twice in the message', async () => {
    await startPaper('quote', { who: PAT })
    const p = S().project!
    const [q] = papersOf(p)
    expect(coverOf(p, q, 'quote')).toMatchObject({ title: `Quote ${q.number}`, text: expect.stringMatching(new RegExp(`^Hello Pat Lowe,\\n\\nHere is quote ${q.number}: £`)) })
    expect(askingOf(p, q, 'quote').text).toContain(`look at quote ${q.number}, £`)
    const named = { ...p, name: 'Cooker circuit' }
    expect(coverOf(named, q, 'quote').title).toBe(`Quote ${q.number} — Cooker circuit`)
    expect(coverOf(named, q, 'quote').text).toContain(`Here is quote ${q.number} for Cooker circuit: £`)
  })
})

describe('a real one begun while one of the app’s own examples is open', () => {
  it('has the next real number, and the numbers on the example are not passed over', async () => {
    const kv = await storage()
    for (const k of await kv.keys('')) await kv.del(k)
    useStore.setState((s) => ({ ready: true, index: [], bin: [], project: null, own: null, past: [], future: [], dirty: false, settings: { ...s.settings, welcomed: true, trade: { ...defaultTrade(), quoteSeq: 5, invoiceSeq: 4 } } }))
    await S().createProject('12 High Street')
    const real = S().project!.id
    await openExample('home')
    await keepCopy()
    const copy = S().project!.id
    // one on the example follows on from those that are on it, and theirs are as they were
    await startPaper('invoice', { job: copy })
    expect(papersOf(S().project!).at(-1)!.invoice!.number).toMatch(/^INV001\d$/)
    expect(S().settings.trade).toMatchObject({ quoteSeq: 5, invoiceSeq: 4 })
    // for somebody with no job, from there
    await startPaper('invoice', { who: PAT })
    expect(papersOf(S().project!).at(-1)!.invoice!.number).toBe('INV0004')
    expect(S().settings.trade).toMatchObject({ quoteSeq: 5, invoiceSeq: 5 })
    // and for a job of their own that is chosen there
    await S().openProject(copy)
    await startPaper('quote', { job: real })
    expect(S().project!.id).toBe(real)
    expect(papersOf(S().project!).at(-1)!.number).toBe('Q0005')
    expect(S().settings.trade).toMatchObject({ quoteSeq: 6, invoiceSeq: 5 })
    // or that is given another number from the list of them all, with the example still open behind it
    const paper = paperId(papersOf(S().project!).at(-1)!)
    await S().openProject(copy)
    await newNumber({ job: real, paper, kind: 'quote' }, 'Q0005')
    expect((await readPaper({ job: real, paper }))!.q.number).toBe('Q0006')
  })
})
