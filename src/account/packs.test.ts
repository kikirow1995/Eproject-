// Which of the certificates on a customer's jobs is the test that what was agreed with them is waiting for.

import { afterAll, describe, expect, it, vi } from 'vitest'
import type { CertLine } from '../model/types'
import type { JobLine } from './packs'

// what asks the account stands in the same file, and wants to know where that is
vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
const { isNewTest, lastTest, nextTest } = await import('./packs')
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
