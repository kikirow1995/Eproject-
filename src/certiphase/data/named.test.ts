// What a document is called once it is a file: what it is, its job number and a number of its own, which it keeps.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Listed } from '../model/documents'
import { buildThing, keepName, keptNames, nameFor, namesOf, type Thing, thingOf, thingsOf, withEnd } from './named'

const cert = (id: string, on: string, x: Partial<Thing> = {}): Thing => ({ ids: [id], sort: 'certificate', job_no: 'CP-27-0042', on, ...x })
const doc = (x: Partial<Listed>): Listed => ({ key: 'c:1', kind: 'certificate', from: 'certiphase', number: '1042', job_no: 'CP-27-0042', title: 'EICR', who: 'Mrs A. Patel', on: '2027-01-05', says: '', id: '1', mark: 'a', ...x })

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
})

describe('the name', () => {
  it('is what it is, the job number, and a number that goes up by one for each, the oldest first', () => {
    const list = [cert('b', '2027-01-09'), cert('a', '2027-01-05'), cert('q', '2027-01-05', { sort: 'quote' }), cert('z', '2027-01-01', { job_no: 'CP-27-0007' })]
    expect(Object.fromEntries(namesOf(list))).toEqual({ a: 'CERT-CP-27-0042-1', b: 'CERT-CP-27-0042-2', q: 'QUOTE-CP-27-0042-1', z: 'CERT-CP-27-0007-1' })
  })
  it('says what each sort is', () => {
    const sorts = ['quote', 'invoice', 'certificate', 'report', 'drawing', 'other', 'build'] as const
    expect(sorts.map((sort) => namesOf([cert('a', '', { sort })]).get('a'))).toEqual(['QUOTE', 'INVOICE', 'CERT', 'REPORT', 'DRAWING', 'DOC', 'BUILD'].map((w) => `${w}-CP-27-0042-1`))
  })
  it('has nothing in it that a folder or the shortcut would trip over, and says so where there is no job number', () => {
    expect(namesOf([cert('a', '', { job_no: ' Smith / 12: b~c. ' })]).get('a')).toBe('CERT-SMITH-12-B-C-1')
    expect(namesOf([cert('a', '', { job_no: ' ' })]).get('a')).toBe('CERT-NO-JOB-1')
  })
  it('has the ending that the file had', () => {
    expect([withEnd('A-1', 'x.PDF'), withEnd('A-1', 'x.jpg'), withEnd('A-1', 'x.eproject.json'), withEnd('A-1', 'x')]).toEqual(['A-1.pdf', 'A-1.jpg', 'A-1.eproject.json', 'A-1.pdf'])
  })
})

describe('keeping it', () => {
  it('goes by the same name every time, and what comes after goes by the next', () => {
    const one = cert('a', '2027-01-05')
    expect(nameFor(one, [one])).toBe('CERT-CP-27-0042-1')
    // an older one turns up afterwards, and a newer one
    const all = [cert('old', '2026-12-01'), one, cert('new', '2027-02-01')]
    expect(['a', 'old', 'new'].map((id) => namesOf(all).get(id))).toEqual(['CERT-CP-27-0042-1', 'CERT-CP-27-0042-2', 'CERT-CP-27-0042-3'])
  })
  it('never calls another what one that has been deleted was called', () => {
    const one = cert('a', '2027-01-05')
    nameFor(one, [one])
    expect(namesOf([cert('b', '2027-01-06')]).get('b')).toBe('CERT-CP-27-0042-2')
  })
  it('comes to the same whichever of them is saved first', () => {
    const all = [cert('a', '2027-01-01'), cert('b', '2027-01-02'), cert('c', '2027-01-03')]
    expect(['c', 'a', 'b'].map((id) => nameFor(all.find((x) => x.ids[0] === id)!, all))).toEqual(['CERT-CP-27-0042-3', 'CERT-CP-27-0042-1', 'CERT-CP-27-0042-2'])
  })
  it('gives it another where its job number has been changed since', () => {
    const one = cert('a', '2027-01-05')
    nameFor(one, [one])
    expect(namesOf([{ ...one, job_no: 'CP-27-0050' }]).get('a')).toBe('CERT-CP-27-0050-1')
  })
  it('puts one that is not in the list yet after those that are, and writes nothing down where that is not wanted', () => {
    const all = [cert('a', '2027-01-01'), cert('b', '2027-01-02')]
    expect(nameFor(cert('new', ''), all, false)).toBe('CERT-CP-27-0042-3')
    expect(keptNames()).toEqual({})
  })
  it('leaves one that was kept as a file with the name that it was sent under', () => {
    const report = (id: string, on: string, file?: string): Thing => ({ ids: [id], sort: 'report', job_no: 'CP-27-0042', on, file })
    // it went out as 2, and what was written down for it then is not in the way of it
    keepName(['sent'], 'REPORT-CP-27-0042-2')
    const names = namesOf([report('f:2', '2027-01-01', 'REPORT-CP-27-0042-2'), report('f:1', '2027-01-09', 'Site survey')])
    expect([names.get('f:2'), names.get('f:1')]).toEqual(['REPORT-CP-27-0042-2', 'REPORT-CP-27-0042-1'])
  })
})

describe('the documents in the list', () => {
  it('go by one name on either side, and drafts are not counted', () => {
    const there = doc({ key: 'e:b:1', from: 'eproject', link: 'certificate 1' })
    const here = doc({ link: 'certificate 1', copied: true })
    const fromHere = thingOf({ ...here, also: there })
    const fromThere = thingOf({ ...there, also: here })
    expect([...fromHere.ids].sort()).toEqual([...fromThere.ids].sort())
    nameFor(fromHere, [fromHere])
    expect(namesOf([fromThere]).get('e:b:1')).toBe('CERT-CP-27-0042-1')
    expect(thingsOf([doc({}), doc({ key: 'c:2', draft: true })])).toHaveLength(1)
  })
  it('has the builds as well', () => {
    expect([...namesOf([buildThing({ id: '2', ref: 'CP-27-0042', on: '2027-01-02' }), buildThing({ id: '1', ref: 'CP-27-0042', on: '2027-01-01' })])]).toEqual([['b:1', 'BUILD-CP-27-0042-1'], ['b:2', 'BUILD-CP-27-0042-2']])
  })
})
