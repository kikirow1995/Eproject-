// What a document on a build is called as a file: the same from wherever it is saved or sent, and never written down of what is not theirs.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTheirs } from '../account/theirs'
import { docsToFile } from '../certiphase/data/filing'
import { keptNames } from '../certiphase/data/named'
import type { Doc } from '../certiphase/model/doc'
import { certLink, together } from '../certiphase/model/doc'
import { docsHere } from '../model/docs'
import { useStore } from '../model/store'
import type { ProjectMeta } from '../model/types'
import { useTry } from '../try/state'
import { buildCalled, docCalled, madeCalled } from './called'

const paper = { id: 'q1', title: '', no: 'Q0001', date: '2027-01-02', until: '2027-02-01', total: 120, net: 100, step: 'accepted' as const, invoice: { no: 'INV0001', date: '2027-01-03', due: '2027-01-17', step: 'sent', paid: 0 } }
const issued = (id: string, on: string) => ({ id, formId: 'eicr', no: id, status: 'issued', updated: on, issued: on })
const build = (id: string, x: Partial<ProjectMeta> = {}): ProjectMeta =>
  ({ id, name: `Build ${id}`, ref: 'CP-27-0042', clientName: 'Robin Shaw', siteAddress: '2 Mill Lane', created: `2027-01-01T10:00:00.000Z`, updated: '2027-01-04T10:00:00.000Z', counts: { rooms: 0, circuits: 0, points: 3, certificates: 0 }, logged: '2027-01-03', papers: [paper], certs: [issued('c2', '2027-01-04'), issued('c1', '2027-01-02')], ...x }) as unknown as ProjectMeta
const A = { id: 'a', ref: 'CP-27-0042' }
/** A certificate for the same job that was filed in Certiphase. */
const there: Doc = { key: 'c:x', id: 'x', kind: 'certificate', from: 'certiphase', number: '9', job_no: 'CP-27-0042', title: 'EIC', who: '', on: '2027-01-03', says: '', mark: 'a' }

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) })
  useStore.setState({ index: [build('a')] })
  useTheirs.setState({ docs: [there] })
  useTry.setState({ on: undefined })
})

describe('a document on a build', () => {
  it('is called the same where it is opened, sent from the list, and saved with the rest', () => {
    const list = docsHere(useStore.getState().index)
    const saved = new Map(docsToFile(together(list, [there]), () => Promise.reject(new Error())).map((x) => [x.key, x.name]))
    const made: [string, string][] = [
      ['p:a:q1:quote', madeCalled(A, 'quote', 'q1')], ['p:a:q1:invoice', madeCalled(A, 'invoice', 'q1')], ['e:a:c1', madeCalled(A, 'certificate', 'c1')],
      ['e:a:c2', madeCalled(A, 'certificate', 'c2')], ['r:a', madeCalled(A, 'report')], ['d:a', madeCalled(A, 'drawing')],
    ]
    for (const [key, name] of made) {
      expect([key, saved.get(key)]).toEqual([key, name])
      expect([key, docCalled(list.find((d) => d.key === key)!)]).toEqual([key, name])
    }
    // the one from Certiphase came between the two
    expect([madeCalled(A, 'certificate', 'c1'), docCalled(there), madeCalled(A, 'certificate', 'c2')]).toEqual(['CERT-CP-27-0042-1', 'CERT-CP-27-0042-2', 'CERT-CP-27-0042-3'])
    expect(buildCalled(A)).toBe('BUILD-CP-27-0042-1')
  })
  it('keeps its name for good once it has been saved, with an older one put in afterwards', () => {
    expect(madeCalled(A, 'certificate', 'c1')).toBe('CERT-CP-27-0042-1')
    useStore.setState({ index: [build('a', { certs: [issued('c0', '2026-12-30'), issued('c1', '2027-01-02')] as never })] })
    expect(madeCalled(A, 'certificate', 'c1')).toBe('CERT-CP-27-0042-1')
    expect(madeCalled(A, 'certificate', 'c0')).toBe('CERT-CP-27-0042-2')
  })
  it('goes by the number of its job in Certiphase where it was filed there, from either side', () => {
    useStore.setState({ index: [build('a', { ref: 'CP-27-0099', certs: [issued('c1', '2027-01-02')] as never })] })
    useTheirs.setState({ docs: [{ ...there, job: 'j', link: certLink('c1')!, copied: true }] })
    const filed = useTheirs.getState().docs[0]
    expect([madeCalled({ id: 'a', ref: 'CP-27-0099' }, 'certificate', 'c1'), docCalled(filed), docCalled(docsHere(useStore.getState().index).find((d) => d.key === 'e:a:c1')!)]).toEqual(Array(3).fill('CERT-CP-27-0042-1'))
  })
  it('goes by a job number that has only just been typed', () => {
    expect(madeCalled({ id: 'a', ref: 'CP-27-0050' }, 'quote', 'q1')).toBe('QUOTE-CP-27-0050-1')
  })
  it('has nothing written down of it where it is not theirs: while the app is tried out, an example, or a build that is not in the list', () => {
    useTry.setState({ on: 'boss' } as never)
    expect(madeCalled(A, 'quote', 'q1')).toBe('QUOTE-CP-27-0042-1')
    useTry.setState({ on: undefined })
    madeCalled({ id: 'made-up', ref: 'J-1' }, 'quote', 'q')
    useStore.setState({ index: [build('a', { example: true } as never)] })
    madeCalled(A, 'quote', 'q1')
    expect(keptNames()).toEqual({})
  })
})
