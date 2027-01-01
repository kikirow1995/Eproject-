import { describe, expect, it } from 'vitest'
import type { Certificate } from '../model/types'
import { FORMS } from './forms'
import { codesOn, coverText, daysInFull, fileName, frontOf, testedOn, verdictOf } from './front'
import { LAID } from './names'
import { chkKey, CODED } from './schema'

const cert = (formId: string, data: Record<string, unknown>, more: Partial<Certificate> = {}): Certificate => ({ id: 'c1', formId, number: 'EICR-0001', status: 'issued', created: '', updated: '', data, ...more })

describe('the front of a certificate', () => {
  it('says the days as they are said', () => {
    expect(daysInFull('2026-03-03', '2026-03-05')).toBe('3 to 5 March 2026')
    expect(daysInFull('2026-02-28', '2026-03-03')).toBe('28 February to 3 March 2026')
    expect(daysInFull('2025-12-30', '2026-01-02')).toBe('30 December 2025 to 2 January 2026')
    expect(daysInFull('2026-03-03', '2026-03-03')).toBe('3 March 2026')
    expect(daysInFull('', '2026-03-03')).toBe('3 March 2026')
    expect(daysInFull('', '')).toBe('')
  })

  it('knows the days it was tested, of the last visit where there was more than one', () => {
    const board = (...rows: Record<string, string>[]) => ({ boards: [{ id: 'b', f: {}, circuits: rows }] })
    expect(testedOn(board({ zs: '0.4', tested: '2026-03-05' }, { zs: '0.5', tested: '2026-03-03' }, { zs: '0.6', tested: '2021-05-01' }))).toEqual(['2026-03-03', '2026-03-05'])
    // a day with nothing read on it is no day of testing
    expect(testedOn(board({ desc: 'Lights', tested: '2026-03-05' }))).toBeUndefined()
    expect(testedOn({ 'tbl:items': [{ tag: 'A1', date: '2026-04-01' }, { tag: 'A2', date: '' }] })).toEqual(['2026-04-01', '2026-04-01'])
    expect(testedOn({})).toBeUndefined()
  })

  it('counts an item that is coded once, whether or not an observation stands for it', () => {
    const data = { obs: [{ code: 'C2', text: 'x', where: '', item: '5.25' }, { code: 'C3', text: 'y', where: '', item: '' }], [chkKey(CODED, '5.25')]: 'C2', [chkKey(CODED, '4.9')]: 'C3', [chkKey(CODED, '4.10')]: '✓' }
    expect(codesOn(data)).toEqual({ C1: 0, C2: 1, C3: 2, FI: 0 })
  })

  it('has where it is on one line, and what counts about it', () => {
    const f = frontOf(cert('eicr', { siteAddress: '8 Orchard Road,\nWestbury\nBA13 2BB', clientName: 'Pat Lowe', inspDateFrom: '2026-03-03', inspDateTo: '2026-03-05', nextInspectionDate: '2031-03-05', overall: 'UNSATISFACTORY' }, { issued: '2026-03-06' }))
    expect(f.address).toBe('8 Orchard Road, Westbury, BA13 2BB')
    expect(f.result).toEqual({ label: 'UNSATISFACTORY', cls: 'bad' })
    expect(f.facts).toEqual([['Inspected', '3 to 5 March 2026'], ['Issued', '6 March 2026'], ['Next inspection by', '5 March 2031']])
  })

  it('does not say the same day twice', () => {
    expect(frontOf(cert('isolation', { isoDate: '2026-03-06', isoTime: '09:05' }, { issued: '2026-03-06' })).facts).toEqual([['Isolated', '6 March 2026, 09:05']])
  })

  it('has something to say about every form, and falls back on the job for who and where', () => {
    const p = { siteAddress: '8 Orchard Road', sitePostcode: 'BA13 2BB', client: { name: 'Pat Lowe', address: '', postcode: '', phone: '', email: '' } }
    for (const f of FORMS) expect(frontOf(cert(f.id, {}, { issued: '2026-03-06' }), p), f.id).toMatchObject({ address: '8 Orchard Road, BA13 2BB', who: 'Pat Lowe', facts: [['Issued', '6 March 2026']] })
  })

  it('goes by what was found wherever that is counted', () => {
    expect(verdictOf(cert('pat', { 'tbl:items': [{ result: 'Pass' }, { result: 'Fail' }] }))).toEqual({ label: '1 FAILED', cls: 'bad' })
    expect(verdictOf(cert('pat', { 'tbl:items': [{ desc: 'Kettle' }] }))).toBeUndefined()
    expect(verdictOf(cert('fire-service', { systemOperational: 'No' }))?.cls).toBe('bad')
  })

  it('gives its file a name to look for it by', () => {
    expect(fileName({ number: 'EICR-0001' }, 'EICR', '8 Orchard Road')).toBe('EICR-0001 8 Orchard Road')
    expect(fileName({ number: 'MW-0003', rev: 1 }, 'Minor Works', 'Unit 4/5: the yard')).toBe('Minor Works MW-0003 Rev A Unit 4 5 the yard')
  })
})

describe('what is said with a certificate when it is sent', () => {
  const p = { siteAddress: '8 Orchard Road', sitePostcode: 'BA13 2BB', client: { name: 'Pat Lowe', address: '', postcode: '', phone: '', email: '' } }

  it('has their name, how it came out and when the next one is due', () => {
    const c = cert('eicr', { siteAddress: '8 Orchard Road\nWestbury', clientName: 'Pat Lowe', overall: 'UNSATISFACTORY', nextInspectionDate: '2031-03-05', obs: [{ code: 'C2', text: 'x', where: '', item: '' }, { code: 'FI', text: 'y', where: '', item: '' }, { code: 'C3', text: 'z', where: '', item: '' }] }, { issued: '2026-03-06' })
    expect(coverText(c, p, 'Electrical Installation Condition Report EICR-0001', 'Carter Electrical')).toBe(
      'Hello Pat Lowe,\n\nHere is the Electrical Installation Condition Report EICR-0001 for 8 Orchard Road. The result is unsatisfactory: 2 things on it need putting right or looking into. It should next be inspected by 5 March 2031.\n\nCarter Electrical',
    )
    expect(coverText({ ...c, data: { ...c.data, overall: 'SATISFACTORY', obs: [] } }, p, 'Report', '')).toContain('The result is satisfactory. It should next be inspected by 5 March 2031.')
  })

  it('says that a change of occupier comes before the day, where the certificate does', () => {
    const said = (nextInspection: string) => coverText(cert('eic', { nextInspection }, { issued: '2026-03-06', firstIssued: '2026-03-06', laid: LAID }), p, 'EIC-0001', '')
    expect(said('10 years')).toMatch(/It should next be inspected by 6 March 2036\.$/)
    expect(said('10 years or change of occupancy')).toMatch(/It should next be inspected by 6 March 2036, or when the occupier changes if that is sooner\.$/)
    // that somebody new moved in may be why it was looked at, and says nothing of the next time
    expect(coverText(cert('eicr', { nextInspectionDate: '2031-03-06', nextReason: 'Change of occupancy' }, { issued: '2026-03-06' }), p, 'EICR-0001', '')).toMatch(/by 6 March 2031\.$/)
  })

  it('says no more of a draft than what it is', () => {
    expect(coverText(cert('eicr', { overall: 'UNSATISFACTORY', nextInspectionDate: '2031-03-05' }, { status: 'draft' }), p, 'EICR-0001', '')).toBe('Hello Pat Lowe,\n\nThis is a draft of the EICR-0001 for 8 Orchard Road.')
  })

  it('reads as a whole sentence for every form, with nothing filled in or known about who it is for', () => {
    const nobody = { siteAddress: '', sitePostcode: '', client: { name: '', address: '', postcode: '', phone: '', email: '' } }
    for (const f of FORMS) expect(coverText(cert(f.id, {}, { issued: '2026-03-06' }), nobody, `${f.title} X-1`, ''), f.id).toBe(`Here is the ${f.title} X-1.`)
  })

  it('goes by what was found on the others too', () => {
    const said = (formId: string, data: Record<string, unknown>) => coverText(cert(formId, data, { issued: '2026-03-06' }), p, 'X-1', '')
    expect(said('pat', { 'tbl:items': [{ result: 'Pass' }, { result: 'Fail' }], nextVisit: '2027-03-06' })).toContain('1 of the things tested failed. The next test is due by 6 March 2027.')
    expect(said('fire-service', { systemOperational: 'Yes', nextVisit: '2026-09-06' })).toContain('The system was left fully working. The next service is due by 6 September 2026.')
    expect(said('danger', { dangerCode: 'C1 — danger present' })).toContain('Please read it straight away.')
  })
})
