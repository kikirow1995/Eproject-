// What goes into the file of a whole job, and what each thing in it is called. And what on it is a photo, a document, or part of something else.

import { beforeEach, describe, expect, it } from 'vitest'
import { isPaper, isSnap } from '../model/archive'
import { ownPath } from '../model/own'
import { thereAt } from '../model/scenes'
import { type All, type Cert, type Filed, nothing, type Scene } from '../model/types'
import { filesOf } from './jobfile'
import { useCp } from './store'

const J = 'j1'
const file = (id: string, x: Partial<Filed> = {}): Filed => ({ id, job_id: J, kind: 'drawing', path: `jobs/${J}/${id}.pdf`, thumb: null, name: `${id}.pdf`, type: 'application/pdf', caption: '', created_at: `2027-03-0${id.length}T09:00:00.000Z`, ...x }) as Filed
const cert = (id: string, x: Partial<Cert> = {}): Cert => ({ id, job_id: J, kind: 'Condition Report (EICR)', number: 'N-1042', file_id: null, superseded: false, created_at: '2027-03-01T09:00:00.000Z', updated_at: '2027-03-01T09:00:00.000Z', ...x }) as Cert
const scene = (explain: string, n: number, x: Partial<Scene> = {}): Scene =>
  ({ id: `${explain}-${n}`, job_id: J, eproject: 'b1', explain, step: `s${n}`, sort: n, called: 'Two sockets', say: '', view: 'plan', name: '', words: '', pic: `jobs/f/${explain}-${n}`, w: 4, h: 3, marks: [], photos: [], done_at: null, closed_at: null, created_at: `2027-03-01T09:0${n}:00.000Z`, ...x }) as Scene
const by = <T extends { id: string }>(...list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]))
const have = (x: Partial<All>) => useCp.setState({ all: { ...nothing(), jobs: { [J]: { id: J, number: 'CP-27-0001' } as never }, ...x } })
const names = () => filesOf(J).map((x) => [x.name, x.path])

beforeEach(() => have({}))

describe('the file of a whole job', () => {
  it('has the PDF that a certificate was converted from beside the new one', () => {
    have({ files: by(file('a', { job_id: null, kind: 'certificate', path: ownPath('a-1'), thumb: 'boss/papers/a.pdf', name: 'EICR-0104.pdf' })), certs: by(cert('c', { file_id: 'a' })) })
    expect(names()).toEqual([
      ['Certificates/CERT-CP-27-0001-1.pdf', ownPath('a-1')],
      ['Certificates/CERT-CP-27-0001-1 (original).pdf', 'boss/papers/a.pdf'],
    ])
  })
  it('has one that has always been the company’s own once', () => {
    have({ files: by(file('a', { kind: 'certificate' }), file('bb', { kind: 'photo', type: 'image/jpeg', path: 'jobs/j1/bb.jpg', thumb: 'jobs/j1/bb-small.jpg', name: 'IMG_0001.jpg' })), certs: by(cert('c', { file_id: 'a' })) })
    expect(names()).toEqual([['Certificates/CERT-CP-27-0001-1.pdf', 'jobs/j1/a.pdf'], ['Photos/Photo 01.jpg', 'jobs/j1/bb.jpg']])
  })
  it('has the pictures of one that was made on a build, scene by scene', () => {
    const photo = (path: string) => ({ path, w: 4, h: 3, marks: [] })
    const [a, b] = [scene('x', 1, { name: 'Socket S4', photos: [photo('jobs/f/p1'), photo('jobs/f/p2')] }), scene('x', 2, { pic: '' })]
    have({ scenes: by(b, a) })
    expect(names()).toEqual([
      ['Scenes/Scene 01 Socket S4.jpg', thereAt('jobs/f/x-1')],
      ['Scenes/Scene 01 photo 1.jpg', thereAt('jobs/f/p1')],
      ['Scenes/Scene 01 photo 2.jpg', thereAt('jobs/f/p2')],
    ])
    // two of the jobs on the build in one here: each has a folder of its own, whatever they are called
    have({ scenes: by(a, scene('y', 1, { called: 'A light / a switch', created_at: '2027-03-02T09:00:00.000Z' }), scene('z', 1, { created_at: '2027-03-03T09:00:00.000Z' })) })
    expect(names().map(([n]) => n)).toEqual(['Scenes/Two sockets/Scene 01 Socket S4.jpg', 'Scenes/Two sockets/Scene 01 photo 1.jpg', 'Scenes/Two sockets/Scene 01 photo 2.jpg', 'Scenes/A light a switch/Scene 01.jpg', 'Scenes/Two sockets/Scene 01.jpg'])
  })
  it('never gives two of them the same name', () => {
    have({ files: by(file('a', { kind: 'certificate' }), file('bb', { kind: 'certificate' })), certs: by(cert('c', { file_id: 'a' }), cert('d', { file_id: 'bb' })) })
    const all = names().map(([n]) => n)
    expect(new Set(all).size).toBe(2)
  })
})

describe('the files on a job', () => {
  const said = (kind: Filed['kind'], type = 'application/pdf') => (isSnap({ kind, type }) ? 'photo' : isPaper({ kind, type }) ? 'document' : 'part of something')
  it('are photos of the work, or documents', () => {
    expect([said('before', 'image/jpeg'), said('photo', 'image/png')]).toEqual(['photo', 'photo'])
    // a photo of a drawing is a drawing, and a PDF is never a photo
    expect([said('drawing', 'image/jpeg'), said('safety'), said('other'), said('photo')]).toEqual(['document', 'document', 'document', 'document'])
  })
  it('or belong to a certificate, an invoice, an expense or a signature, which has them', () => {
    expect(['certificate', 'invoice', 'receipt', 'signature'].map((k) => said(k as Filed['kind'], 'image/jpeg'))).toEqual(Array(4).fill('part of something'))
  })
})
