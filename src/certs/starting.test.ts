// What a new certificate starts from: an earlier one of the same job, on the same form or on another.

import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate, withoutReadings } from './autofill'
import { FORM } from './forms'
import { asksFirst } from './asks'
import { copyCert, earlierOn, samePlace, type Carry } from './life'
import { startAfresh } from './merge'
import { boards, sigKey, type BoardSched } from './schema'

const S = defaultSettings()
const DETAILS: Carry = { details: true, schedule: true, results: false, obs: false }
const BOARD: BoardSched = {
  id: 'b1',
  f: { name: 'DB1', location: 'Under the stairs', zdb: '0.26' },
  circuits: [
    { no: '1', desc: 'Ring, kitchen', live: '2.5', zs: '0.8', rcdMs: '22', afdd: 'N/A' },
    { no: '2', desc: 'Lights, landing', live: '1.5', zs: '1.9', rcdMs: '', afdd: 'N/A' },
  ],
}
const cert = (formId: string, issued: string | undefined, data: Record<string, unknown> = {}, more: Partial<Certificate> = {}): Certificate => ({
  id: `${formId}-${issued ?? 'draft'}`,
  formId,
  number: `${FORM[formId].prefix}-0001`,
  status: issued ? 'issued' : 'draft',
  ...(issued ? { issued } : {}),
  created: `${issued ?? '2026-06-01'}T09:00:00Z`,
  updated: `${issued ?? '2026-06-01'}T09:00:00Z`,
  data,
  ...more,
})
/** A job with nothing drawn, and these certificates on it. */
const job = (...certs: Certificate[]): Project => ({ ...newProject('8 Orchard Road'), only: 'certs', certificates: certs })
const report = cert('eicr', '2021-03-02', { boards: [BOARD], premises: 'Domestic', extent: 'The whole house', agreedLimitations: 'None', ze: '0.24', electrodeRa: 'N/A', wiringAge: '30', [sigKey('inspector', 'signature')]: 'data:,', [sigKey('inspector', 'name')]: 'Pat Lowe', inspDateFrom: '2021-03-01' })

describe('a second certificate on a job with nothing drawn', () => {
  it('has the boards and circuits of the last report, with no readings, signature or date', () => {
    const p = job(report)
    expect(asksFirst(p, 'eicr')).toBe(true)
    const c = newCertificate('eicr', p, S, { from: earlierOn(p, 'eicr')[0] })
    const [b] = boards(c.data)
    expect(b.f).toMatchObject({ name: 'DB1', location: 'Under the stairs', zdb: '' })
    expect(b.circuits.map((r) => [r.desc, r.live, r.zs, r.rcdMs, r.afdd])).toEqual([
      ['Ring, kitchen', '2.5', '', '', 'N/A'],
      ['Lights, landing', '1.5', '', '', 'N/A'],
    ])
    expect(c.data).toMatchObject({ premises: 'Domestic', extent: 'The whole house', electrodeRa: 'N/A', lastInspection: '2021-03-01' })
    for (const id of ['ze', 'wiringAge', 'inspDateFrom', sigKey('inspector', 'signature')]) expect(c.data[id]).toBeUndefined()
    // whoever has the device signs this one
    expect(c.data[sigKey('inspector', 'name')]).not.toBe('Pat Lowe')
  })

  it('does not say that an installation certificate is for the circuits there already', () => {
    const p = job(report)
    const c = newCertificate('eic', p, S, { from: earlierOn(p, 'eic')[0] })
    expect(boards(c.data).map((b) => [b.f.name, b.circuits.length])).toEqual([['DB1', 0]])
    expect(c.data.premises).toBe('Domestic')
    expect(c.data.extent).toBeUndefined()
    expect(c.data.agreedLimitations).toBeUndefined()
  })

  it('goes by the last visit of its own kind, and then by the latest', () => {
    const later = cert('eic', '2024-05-01', { boards: [{ ...BOARD, circuits: BOARD.circuits.slice(0, 1) }] })
    const old = cert('eicr', '2016-01-01', {})
    const p = job(old, later, report)
    expect(earlierOn(p, 'eicr').map((c) => c.id)).toEqual(['eicr-2021-03-02', 'eicr-2016-01-01', 'eic-2024-05-01'])
    expect(earlierOn(p, 'eic')[0].id).toBe('eic-2024-05-01')
  })

  it('offers none that is from outside, or that another has taken the place of, or for work of its own', () => {
    const p = job(cert('eicr', '2021-01-01', {}, { file: { id: 'f', name: 'old.pdf' } as Certificate['file'] }), cert('eicr', '2022-01-01', {}, { replacedBy: 'x' }), cert('danger', '2023-01-01', {}))
    expect(earlierOn(p, 'eicr')).toEqual([])
    expect(earlierOn(p, 'danger')).toEqual([])
    expect(asksFirst(p, 'eicr')).toBe(false)
  })

  it('takes the panel, the zones and what the system covers to the next service, and not what was done there', () => {
    const p = job(cert('fire-commission', '2025-02-01', { fireCategory: 'L2', panel: 'Morley ZX', zones: '4', extent: 'Ground and first floors', workDone: 'All tested', nextVisit: '2025-08-01' }))
    const c = newCertificate('fire-service', p, S, { from: earlierOn(p, 'fire-service')[0] })
    expect(c.data).toMatchObject({ fireCategory: 'L2', panel: 'Morley ZX', zones: '4', extent: 'Ground and first floors' })
    expect(c.data.workDone).toBeUndefined()
    expect(c.data.nextVisit).toBeUndefined()
  })

  it('leaves what the job itself says as it is', () => {
    const p = { ...job({ ...report, data: { ...report.data, clientName: 'Pat Lowe' } }), client: { name: 'Alex Carter', address: '', postcode: '', phone: '', email: '' } }
    expect(samePlace(p.certificates[0], FORM.eicr).clientName).toBe('Pat Lowe')
    expect(newCertificate('eicr', p, S, { from: p.certificates[0] }).data.clientName).toBe('Alex Carter')
  })
})

describe('a new one from another, on a different form', () => {
  it('has what both forms ask for, and the rest as the job gives it', () => {
    const p = { ...job({ ...report, data: { ...report.data, 'chk:insp:1.1': 'C2', obs: [{ code: 'C2', text: 'Cracked socket', where: '', item: '1.1' }] } }), client: { name: 'Alex Carter', address: '', postcode: '', phone: '', email: '' } }
    const fresh = newCertificate('eic', p, S, { afresh: true })
    const c = copyCert(p.certificates[0], FORM.eic, { ...DETAILS, obs: true }, p, S, fresh)
    expect(c.formId).toBe('eic')
    expect(c.number).toBe(fresh.number)
    expect(boards(c.data)[0].circuits).toHaveLength(2)
    expect(c.data).toMatchObject({ clientName: 'Alex Carter', premises: 'Domestic', extent: 'The whole house' })
    // the same number is another item there, and it has no observations
    expect(c.data['chk:insp:1.1']).toBeUndefined()
    expect(c.data.obs).toBeUndefined()
    expect(c.data.agreedLimitations).toBeUndefined()
  })
})

describe('readings left off for a new inspection', () => {
  it('leaves what was said not to apply', () => {
    const p = job()
    const c = cert('eicr', undefined, { boards: [BOARD], ze: '0.24', ipf: '1.2', electrodeRa: 'N/A', mainTime: ' N/A ' })
    startAfresh(c, FORM.eicr, p, S)
    expect([c.data.ze, c.data.ipf]).toEqual([undefined, undefined])
    expect(c.data.electrodeRa).toBe('N/A')
    expect(c.data.mainTime).toBe(' N/A ')
    expect(withoutReadings([BOARD])[0].circuits[0]).toMatchObject({ zs: '', afdd: 'N/A' })
    expect(copyCert(c, FORM.eicr, DETAILS, p, S).data).toMatchObject({ electrodeRa: 'N/A', mainTime: 'N/A' })
  })
})
