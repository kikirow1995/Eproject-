import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Engineer, Settings } from '../model/types'
import { pretendSmall } from '../platform/small'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { planPull } from './merge'
import { sigKey } from './schema'
import { keepPerson, signAs, waitingFor, worthKeeping } from './signing'
import { carries, keepTester, testerHere, testersFor, testersKnown } from './testers'

const ALEX: Engineer = { id: 'a', name: 'Alex Carter', position: 'Electrician', signature: 'data:a' }
const settings = (more: Partial<Settings> = {}): Settings => ({ ...structuredClone(defaultSettings()), engineers: [structuredClone(ALEX)], ...more })
beforeAll(() => pretendSmall(true))
afterAll(() => pretendSmall(false))
beforeEach(() => carries(''))

describe('signing', () => {
  const roles = ['design', 'construction', 'inspection']

  it('puts one person on every declaration that nobody else is named on or has signed', () => {
    const d: Record<string, unknown> = { [sigKey('design', 'name')]: 'ALEX  CARTER', [sigKey('construction', 'name')]: 'Robin Shaw', [sigKey('inspection', 'date')]: '2026-03-03' }
    expect(waitingFor(d, roles, ALEX)).toEqual(['design', 'inspection'])
    signAs(d, waitingFor(d, roles, ALEX), ALEX, 'Carter Electrical', '2026-03-05')
    expect(d[sigKey('construction', 'name')]).toBe('Robin Shaw')
    expect(d[sigKey('construction', 'signature')]).toBeUndefined()
    expect([d[sigKey('design', 'date')], d[sigKey('inspection', 'date')]]).toEqual(['2026-03-05', '2026-03-03'])
    expect(waitingFor(d, roles, ALEX)).toEqual([])
  })

  it('offers to keep somebody new, or a signature there was none of, and nothing that is kept already', () => {
    const s = settings()
    expect(worthKeeping(s, ' alex carter ', 'data:x')).toBeUndefined()
    expect(worthKeeping(s, '', 'data:x')).toBeUndefined()
    expect(worthKeeping(s, 'Robin Shaw', 'data:r')).toBe('person')
    keepPerson(s, 'Robin Shaw ', 'Tester', 'data:r')
    expect(s.engineers.map((e) => [e.name, e.position, e.signature])).toEqual([['Alex Carter', 'Electrician', 'data:a'], ['Robin Shaw', 'Tester', 'data:r']])
    s.engineers[0].signature = ''
    expect(worthKeeping(s, 'Alex Carter', 'data:n')).toBe('signature')
    keepPerson(s, 'Alex Carter', 'Somebody', 'data:n')
    expect(s.engineers[0]).toMatchObject({ position: 'Electrician', signature: 'data:n' })
  })
})

describe('which tester', () => {
  it('is the one used last on this device, and is the same for every test where one does everything', () => {
    const s = settings()
    Object.assign(s.instruments, { mft: 'MFT 111', loop: 'MFT 111', rcd: 'RCD 9' })
    keepTester(s, 'MFT 222')
    expect(testersKnown(s)).toEqual(['MFT 111', 'RCD 9', 'MFT 222'])
    expect(testerHere(s)).toBe('MFT 111')
    carries('MFT 222')
    expect(testersFor(s)).toEqual({ instMft: 'MFT 222', instContinuity: '', instInsulation: '', instLoop: 'MFT 222', instRcd: 'RCD 9', instElectrode: '' })
    expect(newCertificate('eicr', newProject('x'), s).data.instMft).toBe('MFT 222')
    // one that has been taken out of the list is not put on anything
    delete s.phrases
    expect(testerHere(s)).toBe('MFT 111')
  })

  it('kept with nothing in Settings, it is the one in Settings', () => {
    const s = settings()
    keepTester(s, ' MFT 333 ')
    expect(s.instruments.mft).toBe('MFT 333')
    expect(s.phrases).toBeUndefined()
  })

  it('on a certificate it is not questioned afterwards', () => {
    const s = settings()
    s.instruments.mft = 'MFT 111'
    const p = newProject('x')
    const c = newCertificate('eicr', p, s)
    keepTester(s, 'MFT 222')
    carries('MFT 222')
    expect(planPull(FORM.eicr, c, p, s).diffs).toEqual([])
  })
})
