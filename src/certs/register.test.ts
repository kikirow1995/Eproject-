// The library lists a certificate by the line kept of it with the list of jobs. It has to say what the certificate itself says.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { metaOf } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { duplicateNumbers, isDuplicate } from './numbering'
import { REMEDIAL_DONE } from './names'
import { listed, numberedTwice, registerRow, statusChip, statusLabel, toNotify } from './register'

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
        expect([r.no, r.form.title, r.c.due, r.state, statusChip(r.c), statusLabel(r.c), !!r.c.notify]).toEqual([was.no, was.form.title, c.status === 'issued' ? was.due : undefined, was.state, statusChip(c), statusLabel(c), toNotify(c)])
        if (c.status === 'issued') expect(r.outcome).toEqual(was.outcome)
        expect(r.c.client ?? m.clientName).toBe(String(c.data.clientName ?? '') || p.client.name)
      }
    }
  })

  it('knows who issued one from outside, and that nobody has been said where it is not known', () => {
    const p = job('Three', [cert('x', 'eicr', '', { file: { id: 'pdf', name: 'old.pdf' } as Certificate['file'] })])
    expect(metaOf(jobs()[0]).certs!.find((c) => c.id === 'f')).toMatchObject({ file: 'Gas safety record', by: 'Carter Electrical' })
    expect(metaOf(p).certs![0]).toMatchObject({ file: true, by: '' })
    // one that is not from outside says nothing of it
    expect(metaOf(jobs()[1]).certs![0]).not.toHaveProperty('by')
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
