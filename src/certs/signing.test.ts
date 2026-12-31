import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Engineer, Settings } from '../model/types'
import { pretendSmall } from '../platform/small'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { planPull } from './merge'
import { FIRM_PARTS, sigKey, type SectionDef } from './schema'
import { asOne, firmOff, firmSigns, keepPerson, nobodyYet, signAs, signToo, waitingFor, willSign, worthKeeping } from './signing'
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

  it('only names somebody whose signature is not kept, and leaves the day to when they sign', () => {
    const d: Record<string, unknown> = { [sigKey('design', 'name')]: 'Robin Shaw', [sigKey('design', 'signature')]: 'data:b', [sigKey('design', 'date')]: '2026-03-01' }
    const alex = { ...ALEX, signature: '' }
    expect(willSign(d, ['design'], alex)).toBe(false)
    signAs(d, ['design'], alex, 'Carter Electrical', '2026-03-05')
    expect(['name', 'position', 'company'].map((k) => d[sigKey('design', k)])).toEqual(['Alex Carter', 'Electrician', 'Carter Electrical'])
    // what was signed there before was by somebody else, on a day of theirs
    expect([d[sigKey('design', 'signature')], d[sigKey('design', 'date')]]).toEqual(['', ''])
  })

  it('has the day it was signed by whoever signs it now, and not the day of the one before', () => {
    const of = (name: string) => ({ [sigKey('design', 'name')]: name, [sigKey('design', 'signature')]: 'data:b', [sigKey('design', 'date')]: '2026-03-01' }) as Record<string, unknown>
    const [theirs, same] = [of('Robin Shaw'), of('Alex Carter')]
    for (const d of [theirs, same]) signAs(d, ['design'], ALEX, 'Carter Electrical', '2026-03-05')
    expect([theirs, same].map((d) => d[sigKey('design', 'date')])).toEqual(['2026-03-05', '2026-03-01'])
    // a day put in before anybody has signed is the day it is signed for
    const set: Record<string, unknown> = { [sigKey('design', 'name')]: 'Robin Shaw', [sigKey('design', 'date')]: '2026-03-02' }
    signAs(set, ['design'], ALEX, 'Carter Electrical', '2026-03-05')
    expect(set[sigKey('design', 'date')]).toBe('2026-03-02')
  })

  it('keeps what somebody has signed by hand when they say afterwards who they are', () => {
    const alex = { ...ALEX, signature: '' }
    for (const name of [undefined, ' alex carter']) {
      const d: Record<string, unknown> = { [sigKey('design', 'name')]: name, [sigKey('design', 'signature')]: 'data:b', [sigKey('design', 'date')]: '2026-03-04' }
      expect(willSign(d, ['design'], alex)).toBe(true)
      signAs(d, ['design'], alex, 'Carter Electrical', '2026-03-05')
      expect(['name', 'position', 'signature', 'date'].map((k) => d[sigKey('design', k)])).toEqual(['Alex Carter', 'Electrician', 'data:b', '2026-03-04'])
    }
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

describe('one person for all of it', () => {
  const sec: Extract<SectionDef, { kind: 'signatures' }> = { kind: 'signatures', id: 'sign', title: 'Declaration', one: { id: 'one', label: 'For all of it' }, roles: [{ id: 'design', label: 'Design', firm: true }, { id: 'second', label: 'Second designer', optional: true, when: 'shared=Yes' }, { id: 'build', label: 'Construction', firm: true }, { id: 'test', label: 'Testing' }, { id: 'customer', label: 'Customer' }] }
  const all = ['design', 'build', 'test']

  it('is signed once, whatever the customer and a second pair of eyes have put', () => {
    const d: Record<string, unknown> = { shared: 'Yes', [sigKey('customer', 'name')]: 'Robin Shaw' }
    expect(asOne(sec, d)).toBeUndefined()
    signAs(d, all, ALEX, 'Carter Electrical', '2027-01-05')
    expect(asOne(sec, d)).toEqual({ role: sec.one, ids: all })
    expect(asOne({ ...sec, one: undefined }, d)).toBeUndefined()
    // a form where only one has to sign has nothing to put together
    expect(asOne({ ...sec, roles: sec.roles.slice(3) }, d)).toBeUndefined()
  })

  it('is not one person any more once one of them is dated, signed or employed differently', () => {
    for (const [part, v] of [['name', 'Robin Shaw'], ['date', '2027-01-06'], ['signature', 'data:r'], ['company', 'Shaw Design'], ['firmPhone', '01632 960111']]) {
      const d: Record<string, unknown> = {}
      signAs(d, all, ALEX, 'Carter Electrical', '2027-01-05')
      d[sigKey('build', part)] = v
      expect(asOne(sec, d), part).toBeUndefined()
    }
  })

  it('signs the others too with everything that is on the first', () => {
    const d: Record<string, unknown> = { [sigKey('design', 'name')]: 'Robin Shaw', [sigKey('design', 'signature')]: 'data:r', [sigKey('design', 'date')]: '2027-01-05', [sigKey('build', 'position')]: 'Mate' }
    signToo(d, 'design', ['build', 'test'])
    expect(asOne(sec, d)?.ids).toEqual(all)
    expect(d[sigKey('build', 'position')]).toBe('')
    expect(sigKey('test', 'company') in d).toBe(false)
  })

  it('knows a part that nobody has put anything in for', () => {
    expect(nobodyYet({}, 'customer')).toBe(true)
    expect(nobodyYet({ [sigKey('customer', 'name')]: ' ' }, 'customer')).toBe(true)
    expect(nobodyYet({ [sigKey('customer', 'date')]: '2027-01-05' }, 'customer')).toBe(false)
  })
})

describe('another firm that signs for a part', () => {
  it('is one with another name than ours, or with anything of it put in', () => {
    const k = (part: string) => sigKey('design', part)
    expect(firmSigns({}, 'design', 'Carter Electrical')).toBe(false)
    expect(firmSigns({ [k('company')]: ' carter  electrical' }, 'design', 'Carter Electrical')).toBe(false)
    expect(firmSigns({ [k('company')]: 'Shaw Design' }, 'design', 'Carter Electrical')).toBe(true)
    for (const [part] of FIRM_PARTS) expect(firmSigns({ [k(part)]: 'x' }, 'design', 'Carter Electrical'), part).toBe(true)
  })

  it('goes with everything of it once it is one of ours after all, and whoever signed stays', () => {
    const d: Record<string, unknown> = { [sigKey('design', 'name')]: 'Alex Carter', [sigKey('design', 'company')]: 'Shaw Design', [sigKey('design', 'firmAddress')]: '1 Test Street' }
    firmOff(d, ['design'])
    expect(firmSigns(d, 'design', 'Carter Electrical')).toBe(false)
    expect(d[sigKey('design', 'name')]).toBe('Alex Carter')
    // nothing is written where there was nothing
    expect(sigKey('design', 'firmPhone') in d).toBe(false)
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
