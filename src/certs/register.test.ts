// The library lists a certificate by the line kept of it with the list of jobs. It has to say what the certificate itself says.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { metaOf } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { pickId } from './forms'
import { duplicateNumbers, isDuplicate } from './numbering'
import { REMEDIAL_DONE } from './names'
import { attention, listed, numberedTwice, registerRow, statusChip, statusLabel, toNotify } from './register'

const DAY = '2026-06-01'
const cert = (id: string, formId: string, number: string, more: Partial<Certificate> = {}): Certificate => ({ id, formId, number, status: 'issued', issued: '2026-01-10', created: '2026-01-10T09:00:00Z', updated: '2026-01-10T09:00:00Z', data: {}, ...more })
const job = (name: string, certificates: Certificate[], more: Partial<Project> = {}): Project => ({ ...newProject(name), client: { name: 'Pat Lowe', address: '', postcode: '', phone: '', email: '' }, siteAddress: '8 Orchard Road', certificates, ...more })

const jobs = (): Project[] => [
  job('One', [
    cert('a', 'eicr', 'EICR-0001', { data: { overall: 'UNSATISFACTORY', obs: [{ code: 'C2', text: 'x', where: '', item: '' }], nextInspectionDate: '2026-05-01' } }),
    cert('b', 'remedial', 'REM-0002', { about: 'a', data: { remedialResult: REMEDIAL_DONE } }),
    cert('c', 'eic', 'EIC-0004', { replacedBy: 'd', data: { nextInspection: '5 years', clientName: 'Robin Shaw' } }),
    cert('d', 'eic', 'EIC-0004', { rev: 1, replaces: 'c', data: { nextInspection: '5 years', clientName: 'Robin Shaw' }, notice: { needed: true } }),
    cert('e', 'eicr', '', { status: 'draft', issued: undefined, data: {} }),
    cert('f', 'other', 'X-1', { file: { id: 'pdf', name: 'old.pdf', kind: 'Gas safety record', by: 'Carter Electrical', due: '2026-07-01' } as Certificate['file'] }),
  ]),
  job('Two', [cert('g', 'meiwc', 'MW-0007'), cert('h', 'eic', 'eic-0004', { status: 'complete', issued: undefined }), cert('i', 'pat', 'PAT-0001', { data: { nextVisit: '2026-06-20' } })]),
  { ...buildDemo(), id: 'demo' },
]

describe('the library, by the lines kept with the list of jobs', () => {
  it('says the same of each certificate as the certificate does', () => {
    for (const p of jobs()) {
      const m = metaOf(p)
      const rows = listed(m, m.certs, DAY)
      expect(rows.map((r) => r.c.id)).toEqual(p.certificates.map((c) => c.id))
      for (const [i, r] of rows.entries()) {
        const c = p.certificates[i]
        const was = registerRow(p, c, DAY)!
        // which form, and not its title: one that went out on an earlier layout keeps the title it had then
        expect([r.no, r.form.id, r.c.due, r.state, statusChip(r.c), statusLabel(r.c), !!r.c.notify]).toEqual([was.no, was.form.id, c.status === 'issued' ? was.due : undefined, was.state, statusChip(c), statusLabel(c), toNotify(c)])
        if (c.status === 'issued') expect(r.outcome).toEqual(was.outcome)
        expect(r.c.client ?? m.clientName).toBe(String(c.data.clientName ?? '') || p.client.name)
      }
    }
  })

  it('has each on the cut of its form that it is on', () => {
    const m = metaOf(job('Five', [cert('r', 'eicr', 'EICR-0009', { data: { variant: 'rented' } }), cert('o', 'eicr', 'EICR-0010'), cert('s', 'eic', 'EIC-0011', { data: { variant: 'one' } })]))
    expect(listed(m, m.certs, DAY).map((r) => pickId(r.form))).toEqual(['eicr:rented', 'eicr', 'eic:one'])
  })

  it('knows who issued one from outside, and that nobody has been said where it is not known', () => {
    const p = job('Three', [cert('x', 'eicr', '', { file: { id: 'pdf', name: 'old.pdf' } as Certificate['file'] })])
    expect(metaOf(jobs()[0]).certs!.find((c) => c.id === 'f')).toMatchObject({ file: 'Gas safety record', by: 'Carter Electrical' })
    expect(metaOf(p).certs![0]).toMatchObject({ file: true, by: '' })
    // one that is not from outside says nothing of it
    expect(metaOf(jobs()[1]).certs![0]).not.toHaveProperty('by')
  })

  it('takes one from before, with the postcode on it twice, to be of the same place', () => {
    const p = job(
      'Four',
      [
        cert('old', 'eicr', 'EICR-0001', { issued: '2021-01-10', data: { siteAddress: '8 Orchard Road, Westbury, BA13 2BB\nBA13 2BB', nextInspectionDate: '2026-01-10' } }),
        cert('new', 'eicr', 'EICR-0002', { data: { siteAddress: '8 Orchard Road, Westbury\nBA13 2BB', nextInspectionDate: '2031-01-10' } }),
        cert('next door', 'eicr', 'EICR-0003', { issued: '2026-02-10', data: { siteAddress: '9 Orchard Road, Westbury\nBA13 2BB', nextInspectionDate: '2031-02-10' } }),
      ],
      { siteAddress: '8 Orchard Road, Westbury', sitePostcode: 'BA13 2BB' },
    )
    // the new one has done what the old one said was due, and only the one next door is listed as being anywhere else
    expect(metaOf(p).certs!.map((c) => [c.id, c.due, c.address])).toEqual([
      ['old', undefined, undefined],
      ['new', '2031-01-10', undefined],
      ['next door', '2031-02-10', '9 Orchard Road, Westbury\nBA13 2BB'],
    ])
  })

  it('says that the next one is due soon from the day it would have, had the certificate not been amended', () => {
    const data = { nextVisit: '2027-02-10' }
    const first = cert('first', 'el-periodic', 'EL-0004', { issued: '2026-02-10', firstIssued: '2026-02-10', data })
    const amended = [{ ...first, replacedBy: 'again' }, cert('again', 'el-periodic', 'EL-0004', { rev: 1, replaces: 'first', issued: '2026-12-20', firstIssued: '2026-02-10', data })]
    const says = (certificates: Certificate[], on: string) => {
      const p = job('Six', certificates)
      const c = certificates.at(-1)!
      return [registerRow(p, c, on)!.state, listed(metaOf(p), metaOf(p).certs, on).at(-1)!.state, attention(p, c, on).length]
    }
    for (const day of ['2026-12-31', '2027-01-20']) expect([says([first], day), says(amended, day)], day).toEqual([['soon', 'soon', 1], ['soon', 'soon', 1]])
    // on one that has not been amended there is nothing more to keep
    expect(metaOf(job('Six', amended)).certs!.map((c) => c.first)).toEqual([undefined, '2026-02-10'])
  })

  it('finds the same numbers used twice', () => {
    const all = jobs()
    const twice = numberedTwice(all.flatMap((p) => listed(metaOf(p), undefined, DAY)))
    const by = duplicateNumbers(all.flatMap((p) => p.certificates))
    for (const p of all) for (const c of p.certificates) expect([c.id, twice.has(c.id)]).toEqual([c.id, isDuplicate(c, by)])
    // the certificate, its amendment, and one in another job that was given the same number
    expect([...twice].sort()).toEqual(['c', 'd', 'h'])
    // an amendment alone is not another certificate, and nor is what somebody else issued
    expect(numberedTwice(listed(metaOf(all[0]), undefined, DAY)).size).toBe(0)
    expect(numberedTwice([...listed(metaOf(all[0]), undefined, DAY), ...listed({ ...metaOf(all[1]), sharedBy: 'Carter Electrical' }, undefined, DAY)]).size).toBe(0)
  })
})
