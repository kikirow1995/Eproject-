// Where what was read from photos of a board is offered, once it has been read.

import { describe, expect, it, vi } from 'vitest'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

import type { CertLine, ProjectMeta } from '../model/types'
import { readsFor, readsToSee, type BoardRow } from './boardPhoto'

const read = (id: string, cert_id: string, job_id = 'j'): BoardRow => ({ id, job_id, cert_id, about: { board: '', photos: [], parts: [], words: '' }, status: 'done', found: {}, why: null, cents: 0, made_at: '', started_at: null })
const line = (id: string, status: CertLine['status']): CertLine => ({ id, formId: 'eicr', no: id, status, updated: '' })
const job = (certs: CertLine[]) => ({ id: 'j', name: 'Orchard Road', certs }) as unknown as ProjectMeta

describe('circuits read from photos', () => {
  it('are for the certificate that they were read for, or the amendment that takes its place once that has gone out', () => {
    const list = [read('1', 'first'), read('2', 'other'), read('3', 'first', 'elsewhere')]
    const ids = (id: string, replaces?: string) => readsFor(list, 'j', { id, replaces }).map((x) => x.id)
    expect([ids('first'), ids('again', 'first'), ids('other'), ids('none')]).toEqual([['1'], ['1'], ['2'], []])
  })

  it('are not on the first page for a certificate that has gone out, where there is nothing left to press', () => {
    const seen = (status: CertLine['status']) => readsToSee([read('1', 'a')], [job([line('a', status)])]).map(({ x, c }) => [x.id, c.id])
    expect([seen('draft'), seen('complete'), seen('issued')]).toEqual([[['1', 'a']], [['1', 'a']], []])
    // nor where the job or the certificate is not there any more
    expect(readsToSee([read('1', 'b'), read('2', 'a', 'gone')], [job([line('a', 'draft')])])).toEqual([])
  })
})
