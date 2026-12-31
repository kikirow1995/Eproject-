// Which of the certificates on a customer's jobs is the test that what was agreed with them is waiting for.

import { afterAll, describe, expect, it, vi } from 'vitest'
import type { CertLine } from '../model/types'
import type { JobLine } from './packs'

// what asks the account stands in the same file, and wants to know where that is
vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
const { isNewTest, lastTest, nextTest, testedSince, theySee } = await import('./packs')
afterAll(() => void vi.unstubAllEnvs())

const line = (formId: string, issued: string, due?: string, more?: Partial<CertLine>): CertLine => ({ id: `${formId}-${issued}`, formId, no: '', status: 'issued', updated: issued, issued, ...(due ? { due } : {}), ...more }) as CertLine
const job = (...certs: CertLine[]): JobLine[] => [{ firm_id: 'f', id: 'j', meta: { certs } }]
const which = (jobs: JobLine[], every?: number | null) => lastTest(jobs, every)?.cert.formId

describe('the last time that a place was tested', () => {
  const report = line('eicr', '2024-03-01', '2029-03-01')
  it('is the last certificate that says when the next is due, and a report whatever it says', () => {
    expect(which(job(report, line('meiwc', '2026-01-01')))).toBe('eicr')
    expect(which(job(line('eicr', '2024-03-01')))).toBe('eicr')
    expect(which(job(line('meiwc', '2026-01-01')))).toBeUndefined()
  })
  it('is not one that has been put in place of another, nor a draft', () => {
    expect(which(job(report, line('eicr', '2025-01-01', '2030-01-01', { old: true }), line('eicr', '2025-02-01', '2030-01-01', { status: 'draft' })))).toBe('eicr')
    expect(lastTest(job(report, line('eicr', '2025-01-01', '2030-01-01', { old: true })))!.on).toBe('2024-03-01')
  })
  it('is never the look at the emergency lights that there is every month', () => {
    expect(which(job(report, line('el-monthly', '2026-11-01', '2026-12-01')), 12)).toBe('eicr')
  })
  it('is the wiring where it is years from one to the next, and whatever was tested last where it is every year', () => {
    const jobs = job(report, line('pat', '2026-06-01', '2027-06-01'), line('fire-service', '2026-08-01', '2027-02-01'))
    expect(which(jobs, 60)).toBe('eicr')
    expect(which(jobs, 12)).toBe('fire-service')
    expect(which(jobs)).toBe('fire-service')
    // one from outside that nobody has said the kind of may be the report
    expect(which(job(report, line('other', '2026-06-01', '2031-06-01')), 60)).toBe('other')
  })
  it('moves what was agreed on only where it was done nearer to this one than to the one before', () => {
    const pack = { next_test: '2029-03-01', test_every_months: 60 }
    expect(isNewTest(pack, lastTest(job(report), 60))).toBe(false)
    expect(isNewTest(pack, lastTest(job(report, line('pat', '2028-06-01', '2029-06-01')), 60))).toBe(false)
    expect(isNewTest(pack, lastTest(job(report, line('eicr', '2028-12-01', '2033-12-01')), 60))).toBe(true)
    expect(nextTest(pack, '2028-12-01', '2033-12-01')).toBe('2033-12-01')
  })
})

describe('a customer whose place has been tested, with the report still to come', () => {
  const pack = { status: 'active' as const, next_test: '2031-12-31', test_every_months: 60 }
  const old = line('eicr', '2022-01-14', '2027-01-14')
  /** Which of the certificates of their one place have been tested since. */
  const since = (p: Parameters<typeof testedSince>[0], ...certs: CertLine[]) => Object.entries(testedSince(p, [certs])).map(([id, next]) => `${id}: ${next}`)
  it('is told the day that was agreed, and not asked for the test that has been done', () => {
    expect(since(pack, old)).toEqual([`${old.id}: 2031-12-31`])
    expect(since({ ...pack, test_every_months: null }, old)).toEqual([`${old.id}: 2031-12-31`])
  })
  it('goes by the report where that is the last there was of it', () => {
    // the new one has come, or the day was only moved by a month or two
    expect(since(pack, line('eicr', '2026-12-31', '2031-12-31'))).toEqual([])
    expect(since({ ...pack, next_test: '2027-03-01' }, old)).toEqual([])
    expect(since({ ...pack, status: 'offered' }, old)).toEqual([])
    expect(since(undefined, old)).toEqual([])
  })
  it('is not told that the new report is still to come once they have it, whatever else is due', () => {
    // that one is not on all that the old one is on, or it is to be looked at again within the year
    expect(since(pack, old, line('eicr', '2027-01-06', '2032-01-06'))).toEqual([])
    expect(since(pack, line('eicr', '2026-11-20', '2027-11-20'))).toEqual([])
    // the old one is no newer for having been amended since
    const again = { ...old, no: 'EICR-0041 Rev B', issued: '2027-01-05', first: '2022-01-14' }
    expect(since(pack, again)).toEqual([`${old.id}: 2031-12-31`])
    // one for a circuit that was put in afterwards is no report on the place
    expect(since(pack, old, line('eic', '2027-02-10', '2037-02-10'))).toEqual([`${old.id}: 2031-12-31`])
  })
  it('is still asked for the wiring where it is what is seen to every year that was, and the other way about', () => {
    expect(since({ ...pack, next_test: '2027-12-31', test_every_months: 12 }, old)).toEqual([])
    expect(since(pack, line('fire-service', '2026-01-14', '2027-01-14'))).toEqual([])
  })
  it('is still told when the gas is due, and anything else that somebody from outside sees to', () => {
    for (const file of ['Gas safety record', 'Fire alarm service', 'Lift inspection', true] as const) {
      const theirs = line('other', '2026-01-14', '2027-01-14', { file })
      expect(since(pack, theirs)).toEqual([])
      expect(since(pack, theirs, old)).toEqual([`${old.id}: 2031-12-31`])
    }
  })
  it('has what was only looked at before the test done by it as well, and what was looked at after it due when it says', () => {
    const [before, after] = [line('visual', '2026-01-14', '2027-01-14'), line('visual', '2027-01-14', '2028-01-14')]
    expect(since(pack, before)).toEqual([`${before.id}: 2031-12-31`])
    expect(since(pack, after)).toEqual([])
    expect(since(pack, after, old)).toEqual([`${old.id}: 2031-12-31`])
  })
  it('is told so only where there is no doubt which place it was, and the creator is told what they see', () => {
    const [there, minor] = [line('eicr', '2023-05-02', '2028-05-02'), line('meiwc', '2025-05-02')]
    expect(testedSince(pack, [[old], [there]])).toEqual({})
    // somewhere with nothing that is due again is not one that could have been tested
    expect(testedSince(pack, [[old], [minor], []])).toEqual({ [old.id]: '2031-12-31' })
    const theirs = { ...pack, next_test: '2027-01-14' } as Parameters<typeof theySee>[0]
    expect(theySee(theirs, '2031-12-31', [[old], [minor]])).toMatch(/^They see the new day at once, and that the new report has not been shared/)
    for (const [next, places] of [['2031-12-31', [[old], [there]]], ['2031-12-31', []], ['', [[old]]], ['2027-02-14', [[old]]]] as const) expect(theySee(theirs, next, places)).toMatch(/goes by the last report shared with them/)
  })
})
