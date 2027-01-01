// Finding a job by anything that was ever written on it, and what is still missing from one before it is put away.

import { describe, expect, it } from 'vitest'
import { archive, findIn, folderOf, missing } from './archive'
import { type All, type Job, nothing } from './types'

const job = (id: string, x: Partial<Job> = {}) => ({ id, number: `CP-26-010${id}`, title: 'Consumer unit', kind: '', status: 'closed', client_id: 'c', about: '', access: '', site: '', address: '', postcode: '', contact: '', contact_phone: '', staff: [], returns: 0, filed: null, eproject: null, finished_at: `2026-03-0${id}T10:00:00.000Z`, closed_at: null, updated_at: '', created_at: '', ...x }) as unknown as Job
/** The same with these rows as well, as a change to them is made: a table with something new in it is a new one, and so is a row. */
const and = (all: All, t: keyof All, ...rows: { id: string }[]): All => ({ ...all, [t]: { ...all[t], ...Object.fromEntries(rows.map((r) => [r.id, r])) } })
const note = (id: string, job_id: string, text: string) => ({ id, job_id, text, hidden: false, created_at: id })
const client = { id: 'c', name: 'Mrs A. Patel', kind: 'home', contact: '', phone: '01632 960123', phone2: '', email: '', address: '4 Elm Road\nLeeds', postcode: 'LS1 4AB', notes: '', archived: false }
const company = () => and(and(and(nothing(), 'jobs', job('1'), job('2', { title: 'Kitchen lights' })), 'clients', client), 'notes', note('n1', '1', 'Isolator by the boiler is labelled LS1 4AB, key with Mr O’Neill'), note('n2', '2', 'Left the old fittings with the customer'))
const find = (all: All, t: string) => archive(all).flatMap((f) => { const hits = findIn(all, f, t); return hits ? [[f.job.id, ...hits.map((h) => h.where)]] : [] })

describe('looking for something in the archive', () => {
  it('finds it on the job, with its client, or in what was written, and says where', () => {
    const all = company()
    expect(find(all, 'kitchen patel')).toEqual([['2']])
    expect(find(all, 'boiler')).toEqual([['1', 'Notes']])
    // with or without the dashes, the spaces and the apostrophe
    expect([find(all, 'cp260102'), find(all, 'oneill'), find(all, 'ls14ab')]).toEqual([[['2']], [['1', 'Notes']], [['2'], ['1']]])
    expect(find(all, 'boiler kitchen')).toEqual([])
  })
  it('leaves the notes alone until there is a word to look for', () => {
    const all = company()
    // "by" is in a note of the first, and in nothing that says what it is or who it is for
    expect([find(all, 'by'), find(all, 'by the')]).toEqual([[], [['1', 'Notes']]])
    expect(find(all, 'ki')).toEqual([['2']])
  })
  it('finds what has only just been written', () => {
    let all = company()
    expect(find(all, 'scaffold')).toEqual([])
    all = and(all, 'notes', note('n3', '2', 'Scaffold comes down on Friday'))
    expect(find(all, 'scaffold')).toEqual([['2', 'Notes']])
    all = and(all, 'notes', note('n3', '2', 'The tower comes down on Friday'))
    expect([find(all, 'scaffold'), find(all, 'tower')]).toEqual([[], [['2', 'Notes']]])
    all = and(all, 'clients', { ...client, name: 'Mrs A. Hartley' } as never)
    expect([find(all, 'patel'), find(all, 'hartley')]).toEqual([[], [['2'], ['1']]])
  })
  it('does not go through a job again that nothing has happened to', () => {
    const all = company()
    const [one, two] = ['1', '2'].map((id) => folderOf(all, all.jobs[id]))
    const later = and(all, 'notes', note('n3', '2', 'Scaffold comes down on Friday'))
    expect(folderOf(later, later.jobs[1])).toBe(one)
    expect(folderOf(later, later.jobs[2])).not.toBe(two)
    expect(folderOf(later, later.jobs[2]).notes).toBe(2)
    const paid = and(later, 'money', { id: '1', invoice_pence: 12000, vat_pence: 2400, invoiced_on: '2026-03-02', paid_on: null } as never)
    expect(folderOf(paid, paid.jobs[1])).toMatchObject({ paid: 'unpaid', due: 14400, left: 14400 })
  })
})

const scene = (id: string, x: object = {}) => ({ id, job_id: '1', eproject: 'home', explain: 'e', step: id, sort: 1, called: 'Garage supply', say: 'Gate code from the office', name: '', words: 'New board by the door', done_at: null, closed_at: null, shut_at: null, photos: [], created_at: '', ...x }) as never
describe('a job that was made on a build', () => {
  it('is found by what its scenes say, and by what it is called there', () => {
    const all = and(company(), 'scenes', scene('a'), scene('b', { sort: 2, words: 'Duct under the patio' }))
    expect([find(all, 'garage supply'), find(all, 'gate code'), find(all, 'patio'), find(all, 'by the door')]).toEqual(Array(4).fill([['1', 'Scenes']]))
  })
})

describe('what is not on a job yet', () => {
  const said = (all: All, id = '1') => missing(all, all.jobs[id]).map((s) => s.words)
  it('has the scenes that nobody ticked, where it was finished without them', () => {
    const shut = { closed_at: '2026-03-01', shut_at: '2026-03-01' }
    const with2 = (x: object, y: object) => said(and(company(), 'scenes', scene('a', x), scene('b', { sort: 2, ...y })))
    expect(with2({ ...shut, done_at: '2026-03-01' }, shut)).toContain('1 scene not ticked as completed')
    expect(with2(shut, shut)).toContain('2 scenes not ticked as completed')
    expect(with2({ done_at: '2026-03-01' }, { done_at: '2026-03-01' }).join()).not.toContain('scene')
  })
  it('is said a thing at a time, and never when it is there', () => {
    let all = company()
    expect(said(all)).toEqual(['No certificate attached', 'Not invoiced'])
    all = and(all, 'certs', { id: 'x', job_id: '1', file_id: null, superseded: false } as never)
    all = and(all, 'tasks', { id: 't', job_id: '1', text: 'Label the board', done_at: null } as never)
    expect(said(all)).toEqual(['1 certificate without a file', 'Not invoiced', '1 checklist item outstanding'])
    all = and(all, 'files', { id: 'f', job_id: '1', kind: 'certificate', type: 'application/pdf' } as never)
    all = and(all, 'certs', { id: 'x', job_id: '1', file_id: 'f', superseded: false } as never)
    all = and(all, 'tasks', { id: 't', job_id: '1', text: 'Label the board', done_at: '2026-03-01T10:00:00.000Z' } as never)
    all = and(all, 'money', { id: '1', invoice_pence: 12000, vat_pence: 2400, invoiced_on: '2026-03-02', paid_on: '2026-03-09' } as never)
    expect(said(all)).toEqual([])
  })
})
