// The documents on the builds here, as the two lists of documents have them.

import { describe, expect, it } from 'vitest'
import { invoiceLink } from '../certiphase/model/doc'
import { buildsHere, docsHere } from './docs'
import type { ProjectMeta } from './types'

const build = (id: string, x: Partial<ProjectMeta> = {}): ProjectMeta => ({ id, name: `Build ${id}`, ref: 'CP-27-0002', clientName: 'Robin Shaw', siteAddress: '2 Mill Lane', updated: '2027-01-04T10:00:00.000Z', counts: { rooms: 0, circuits: 0, points: 0, certificates: 0 }, ...x }) as unknown as ProjectMeta
const paper = { id: 'q1', title: '', no: 'Q0001', date: '2027-01-02', until: '2027-02-01', total: 120, net: 100, step: 'accepted' as const }
const NOW = '2027-01-05'

describe('the documents on the builds', () => {
  it('are its quotes, its invoices, its certificates, its report and its drawings, each under the job number', () => {
    const list = docsHere(
      [build('a', { drawn: true, logged: '2027-01-03', papers: [{ ...paper, invoice: { no: 'INV0001', date: '2027-01-03', due: '2027-01-17', step: 'sent', paid: 0 } }], certs: [{ id: 'c1', formId: 'eicr', no: '1042', status: 'issued', updated: '2027-01-04', issued: '2027-01-04' }] })],
      false, NOW,
    )
    expect(list.map((d) => d.kind).sort()).toEqual(['certificate', 'drawing', 'invoice', 'quote', 'report'])
    expect(new Set(list.map((d) => `${d.from} ${d.job_no} ${d.build}`))).toEqual(new Set(['eproject CP-27-0002 a']))
    expect(list.find((d) => d.kind === 'invoice')).toMatchObject({ number: 'INV0001', pence: 12000, left: 12000, step: 'owed', link: invoiceLink('a', 'inv0001') })
    expect(list.find((d) => d.kind === 'quote')).toMatchObject({ number: 'Q0001', pence: 12000 })
  })
  it('say which are not finished, so that those are not saved with the rest', () => {
    const list = docsHere([build('a', { papers: [{ ...paper, step: 'draft' }], certs: [{ id: 'c1', formId: 'eicr', no: '', status: 'draft', updated: '2027-01-04' }] })], false, NOW)
    expect(list.map((d) => [d.kind, d.draft])).toEqual([['certificate', true], ['quote', true]])
  })
  it('have no drawing or report where there is nothing drawn and nothing logged', () => {
    expect(docsHere([build('a')], false, NOW)).toEqual([])
    // one that is only its paperwork never has any
    expect(docsHere([build('a', { only: 'paper', drawn: true })], false, NOW)).toEqual([])
  })
  it('leave out what somebody else has shared, and the builds to be kept do as well', () => {
    const all = [build('a', { drawn: true }), build('b', { drawn: true, sharedBy: 'somebody' } as never), build('c', { only: 'certs' })]
    expect(docsHere(all, false, NOW).map((d) => d.build)).toEqual(['a'])
    expect(buildsHere(all).map((b) => b.id)).toEqual(['a'])
  })
  it('are the same list until something changes, as the pages go by that', () => {
    const index = [build('a', { drawn: true })]
    expect(docsHere(index, false, NOW)).toBe(docsHere(index, false, NOW))
    expect(docsHere([...index], false, NOW)).not.toBe(docsHere(index, false, NOW))
  })
})
