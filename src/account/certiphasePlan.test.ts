// What is worked out for the customers and the certificates on both sides to be the same.

import { describe, expect, it } from 'vitest'
import { CERT_KINDS, shortKind } from '../certiphase/model/choices'
import { idFor } from '../certiphase/model/ids'
import { FORM_NAME, isSheet } from '../certs/names'
import type { CertLine, Party, ProjectMeta } from '../model/types'
import { ownPath } from '../certiphase/model/own'
import { againAt, type CertRow, couldBe, everybody, factsOf, type FileRow, formFor, jobOf, type JobRow, KIND, kindOf, kindSaid, type LinkRow, movedOn, oldFiles, ONE_OF_SEVERAL, oldPdfs, onlyPdfs, ownAt, ownPdfs, pdfOf, planCerts, planClients, type Row } from './certiphasePlan'
import { withTheirs } from './theirs'

const PAT: Party = { name: 'Pat Lowe', phone: '07700 900123', email: 'pat@example.com', address: '4 Mill Lane\nOtley', postcode: 'LS21 1AA' }
const job = (id: string, client: Partial<Party>, more: Partial<ProjectMeta> = {}): ProjectMeta => ({ id, name: id, ref: '', siteAddress: '', clientName: client.name ?? '', updated: `2026-12-0${(id.charCodeAt(id.length - 1) % 9) + 1}T09:00:00.000Z`, counts: { buildings: 0, circuits: 0, points: 0, certificates: 0 }, client: { name: '', phone: '', email: '', address: '', postcode: '', ...client }, ...more })
const row = (id: string, x: Partial<Row>): Row => ({ id, name: '', kind: 'home', phone: '', phone2: '', email: '', address: '', postcode: '', created_at: '2026-01-01', ...x })
const go = (index: ProjectMeta[], theirs: Row[] = [], links: LinkRow[] = []) => planClients(everybody(index, []), theirs, links)
/** Both sides as they are once all of it has been done. */
function after(index: ProjectMeta[], theirs: Row[], links: LinkRow[]) {
  const p = go(index, theirs, links)
  const jobs = index.map((m) => {
    const client = Object.assign({ ...m.client! }, ...p.put.filter((x) => x.job === m.id).map((x) => x.to))
    return { ...m, client, clientName: client.name }
  })
  const rows = [...theirs, ...p.add].map((r) => Object.assign({ ...r }, ...p.fix.filter((x) => x.id === r.id).map((x) => x.to)) as Row)
  const kept = [...links.filter((l) => !p.drop.includes(l.id) && !p.links.some((n) => n.eproject === l.eproject)), ...p.links]
  return { plan: p, jobs, rows, links: kept }
}
/** Nothing more is to be done the next time round. */
const settled = (x: { jobs: ProjectMeta[]; rows: Row[]; links: LinkRow[] }) => {
  const p = go(x.jobs, x.rows, x.links)
  expect([p.add, p.fix, p.put, p.links, p.drop]).toEqual([[], [], [], [], []])
}

describe('a customer', () => {
  it('who is only here is made there, with all that is known of them, and only once', () => {
    const x = after([job('b', PAT), job('a', { name: ' pat  lowe ' })], [], [])
    expect(x.plan.add).toEqual([{ ...PAT, id: expect.any(String), kind: 'home', phone2: '' }])
    expect(x.plan.who.get('pat lowe')).toBe(x.plan.add[0].id)
    settled(x)
    // two devices make the same line of it
    expect(go([job('a', PAT)]).add[0].id).toBe(x.plan.add[0].id)
  })
  it('who is on both already is found, and each is given what it does not have', () => {
    const x = after([job('b', { ...PAT, address: '', postcode: '' }), job('a', { name: 'Pat Lowe' })], [row('r1', { ...PAT, name: 'pat lowe', phone: '' }), row('r2', { name: 'Sam Reed' })], [])
    expect(x.plan.add).toEqual([])
    expect(x.plan.fix).toEqual([{ id: 'r1', to: { phone: PAT.phone } }])
    expect(x.plan.put).toEqual(['b', 'a'].map((id) => ({ job: id, to: { address: PAT.address, postcode: PAT.postcode } })))
    settled(x)
  })
  it('with no phone here is given the one there, and one that is their second number there is left', () => {
    const x = after([job('a', { ...PAT, phone: '' })], [row('r1', PAT)], [])
    expect(x.plan.put).toEqual([{ job: 'a', to: { phone: PAT.phone } }])
    settled(x)
    expect(go([job('a', PAT)], [row('r1', { ...PAT, phone: '0113 496 0000', phone2: PAT.phone })])).toMatchObject({ put: [], fix: [] })
  })
  it('is not written down again because the account gives it back in another order', () => {
    const x = after([job('a', PAT)], [], [])
    const turned = x.links.map((l) => ({ ...l, said: Object.fromEntries(Object.entries(l.said).reverse()) }))
    expect(go(x.jobs, x.rows, turned).links).toEqual([])
  })
  it('is known by their email or phone where the name is only written another way', () => {
    expect(go([job('a', { ...PAT, name: 'P. Lowe', phone: '' })], [row('r1', { ...PAT, name: 'Pat Lowe' })]).add).toEqual([])
    expect(go([job('a', { name: 'Mrs Lowe', phone: '+44 7700 900123' })], [row('r1', PAT)]).add).toEqual([])
    // the same office number is not the same person
    expect(go([job('a', { name: 'Jo Bell', phone: PAT.phone })], [row('r1', PAT)]).add).toHaveLength(1)
  })
  it('is left as they are where the two say different things from the start', () => {
    const x = after([job('a', PAT)], [row('r1', { ...PAT, phone: '0113 496 0000' })], [])
    expect([x.plan.fix, x.plan.put]).toEqual([[], []])
    settled(x)
  })
  it('of a name that two there have is given nothing that may be the other’s', () => {
    const x = go([job('a', { name: 'John Smith' })], [row('r1', { name: 'John Smith', phone: '1' }), row('r2', { name: 'John Smith', phone: '2' })])
    expect([x.add, x.fix, x.put]).toEqual([[], [], []])
    expect(x.who.get('john smith')).toBe('r1')
    // unless something says which of them it is
    expect(go([job('a', { name: 'John Smith', postcode: 'LS1 4DY' })], [row('r1', { name: 'John Smith' }), row('r2', { name: 'John Smith', postcode: 'ls1 4dy' })]).who.get('john smith')).toBe('r2')
  })
  it('put right on one side is put right on the other', () => {
    const start = after([job('a', PAT), job('b', PAT)], [], [])
    const id = start.rows[0].id
    // here
    const here = after(start.jobs.map((m) => ({ ...m, client: { ...m.client!, phone: '07700 900999' } })), start.rows, start.links)
    expect(here.plan.fix).toEqual([{ id, to: { phone: '07700 900999' } }])
    settled(here)
    // there
    const there = after(here.jobs, here.rows.map((r) => ({ ...r, email: 'new@example.com', address: '9 High Street\nLeeds' })), here.links)
    expect(there.plan.fix).toEqual([])
    expect(there.jobs.map((m) => m.client)).toEqual([0, 1].map(() => ({ ...PAT, phone: '07700 900999', email: 'new@example.com', address: '9 High Street\nLeeds' })))
    settled(there)
  })
  it('changed on both sides goes by what is there', () => {
    const x = after([job('a', PAT)], [], [])
    const y = after([job('a', { ...PAT, phone: '1111' })], [{ ...x.rows[0], phone: '2222' }], x.links)
    expect([y.jobs[0].client!.phone, y.rows[0].phone]).toEqual(['2222', '2222'])
    settled(y)
  })
  it('does not lose what one side has because the other was emptied', () => {
    const x = after([job('a', PAT)], [], [])
    const y = after(x.jobs, [{ ...x.rows[0], phone: '' }], x.links)
    expect([y.jobs[0].client!.phone, y.rows[0].phone]).toEqual([PAT.phone, ''])
    settled(y)
  })
  it('keeps what one of their jobs says of its own', () => {
    const x = after([job('b', PAT), job('a', { ...PAT, phone: '0113 496 0000' })], [], [])
    const y = after(x.jobs, [{ ...x.rows[0], phone: '3333' }], x.links)
    expect(y.jobs.map((m) => m.client!.phone).sort()).toEqual(['0113 496 0000', '3333'])
  })
  it('renamed there is renamed on every job here', () => {
    const x = after([job('a', PAT), job('b', PAT)], [], [])
    const y = after(x.jobs, [{ ...x.rows[0], name: 'Mrs P. Lowe-Hall' }], x.links)
    expect(y.jobs.map((m) => m.clientName)).toEqual(['Mrs P. Lowe-Hall', 'Mrs P. Lowe-Hall'])
    expect(y.links.map((l) => l.eproject)).toEqual(['mrs p. lowe-hall'])
    settled(y)
  })
  it('renamed here is renamed there, and is not taken for somebody new', () => {
    const x = after([job('a', { ...PAT, email: '', phone: '' })], [], [])
    const y = after([job('a', { ...PAT, email: '', phone: '', name: 'Patricia Lowe' })], x.rows, x.links)
    expect(y.plan.add).toEqual([])
    expect(y.rows.map((r) => r.name)).toEqual(['Patricia Lowe'])
    settled(y)
  })
  it('is somebody else where a job has been given to another customer', () => {
    const x = after([job('a', PAT)], [], [])
    const y = after([job('a', { name: 'Sam Reed', phone: '0113 496 0001' })], x.rows, x.links)
    expect(y.rows.map((r) => r.name)).toEqual(['Pat Lowe', 'Sam Reed'])
    settled(y)
  })
  it('who was deleted there is not put back', () => {
    const x = after([job('a', PAT)], [], [])
    const p = go(x.jobs, [], x.links.map((l) => ({ ...l, client_id: null })))
    expect([p.add, p.links, p.who.size]).toEqual([[], [], 0])
  })
  it('is never another company’s', () => {
    expect(go([job('a', PAT, { sharedBy: 'Bob' }), job('b', PAT, { from: { firm: 'f', id: 'x', name: 'Bob Ltd' } })]).add).toEqual([])
  })
  it('with an account comes across before there is a job for them', () => {
    const list = everybody([job('a', PAT)], [{ name: 'Pat L', email: 'PAT@example.com' }, { name: 'Ann Lee', email: 'ann@example.com', phone: '1' }, { name: '', email: 'x@example.com' }])
    expect(list.map((c) => c.name)).toEqual(['Pat Lowe', 'Ann Lee', 'x@example.com'])
    expect(planClients(list, [], []).add.map((r) => [r.name, r.email, r.phone])).toEqual([[PAT.name, PAT.email, PAT.phone], ['Ann Lee', 'ann@example.com', '1'], ['x@example.com', 'x@example.com', '']])
  })
  it('is taken for a business by what it is called', () => {
    expect(['Harlow Lettings Ltd', 'St Mary’s School', 'Bramley Builders', 'Pat Lowe', 'Mr & Mrs Schooling'].map(kindOf)).toEqual(['business', 'business', 'business', 'home', 'home'])
  })
  it('is no longer than there is room for there', () => {
    const [r] = go([job('a', { name: 'x'.repeat(300), phone: '1'.repeat(80), postcode: 'y'.repeat(40) })]).add
    expect([r.name.length, r.phone.length, r.postcode.length]).toEqual([200, 60, 20])
  })
})

const line = (id: string, x: Partial<CertLine> = {}): CertLine => ({ id, formId: 'eicr', no: `N-${id}`, status: 'issued', updated: '', issued: '2026-11-04', due: '2031-11-04', result: 'ok', ...x })
const cert = (id: string, x: Partial<CertRow> = {}): CertRow => ({ id, job_id: null, client_id: null, kind: KIND.eicr, number: '', outcome: null, issued_on: null, next_on: null, file_id: 'f1', eproject: null, superseded: false, ...x })
describe('the job there that a certificate goes on', () => {
  const on = (issued: string | null, ...jobs: Partial<JobRow>[]) => jobOf('home', issued, jobs.map((x, i) => cpJob(`j${i + 1}`, { eproject: 'home', ...x })))?.id
  it('is the one that the build itself is, and not one that was made for one of the jobs on it', () => {
    expect(on('2026-10-20', { created_at: '2026-10-01' }, { created_at: '2026-10-15', explain: 'e1' })).toBe('j1')
    expect(on(null, { created_at: '2026-10-15', explain: 'e1' }, { created_at: '2026-10-16' })).toBe('j2')
  })
  it('is the later one where the build’s own had been finished with by then, or where there is no other', () => {
    expect(on('2026-10-20', { created_at: '2026-10-01', finished_at: '2026-10-05T16:00:00Z', status: 'finished' }, { created_at: '2026-10-15', explain: 'e1' })).toBe('j2')
    expect(on('2026-10-04', { created_at: '2026-10-01', finished_at: '2026-10-05T16:00:00Z', status: 'finished' }, { created_at: '2026-10-15', explain: 'e1' })).toBe('j1')
    expect([on('2026-10-20', { explain: 'e1' }), on('2026-10-20', { explain: 'e1', status: 'cancelled' }), on('2026-10-20')]).toEqual(['j1', undefined, undefined])
  })
})

const cpJob = (id: string, x: Partial<JobRow> = {}): JobRow => ({ id, client_id: 'r1', eproject: null, created_at: '2026-10-01T09:00:00Z', status: 'booked', ...x })
const WHO = new Map([['pat lowe', 'r1']])
const plan = (index: ProjectMeta[], x: { jobs?: JobRow[]; certs?: CertRow[]; links?: LinkRow[]; clients?: Row[] } = {}) => planCerts(index, WHO, { clients: x.clients ?? [row('r1', PAT)], jobs: x.jobs ?? [], certs: x.certs ?? [], links: x.links ?? [] })

describe('a certificate issued here', () => {
  it('goes there under its customer, with what it says', () => {
    const p = plan([job('a', PAT, { certs: [line('c1'), line('c2', { status: 'draft' }), line('c3', { old: true })] })])
    expect(p.send).toEqual([{ project: 'a', cert: 'c1', job_id: null, client_id: 'r1', facts: { kind: 'Condition Report (EICR)', number: 'N-c1', outcome: 'satisfactory', issued_on: '2026-11-04', next_on: '2031-11-04', superseded: false } }])
  })
  it('goes on the job there, where there is one for it', () => {
    const jobs = [cpJob('old', { eproject: 'a', created_at: '2026-09-01T09:00:00Z' }), cpJob('new', { eproject: 'a', created_at: '2026-12-01T09:00:00Z' }), cpJob('off', { eproject: 'a', created_at: '2026-11-01T09:00:00Z', status: 'cancelled' })]
    // the visit it was done on, and not the one after
    expect(plan([job('a', PAT, { certs: [line('c1')] })], { jobs }).send).toMatchObject([{ job_id: 'old', client_id: null }])
    expect(plan([job('a', PAT, { certs: [line('c1', { issued: '2026-12-10' })] })], { jobs }).send).toMatchObject([{ job_id: 'new' }])
  })
  it('goes under whoever it is made out to, or whoever the job is for', () => {
    const [r1, r2] = [row('r1', PAT), row('r2', { name: 'Sam Reed' })]
    const at = (client?: string) => plan([job('a', PAT, { certs: [line('c1', { client })] })], { clients: [r1, r2] }).send[0].client_id
    expect([at(), at('Sam Reed'), at('P. Lowe')]).toEqual(['r1', 'r2', 'r1'])
  })
  it('is counted where nobody is named on it, and left alone where they were deleted there', () => {
    expect(plan([job('a', {}, { certs: [line('c1')] })])).toMatchObject({ send: [], unnamed: 1 })
    expect(plan([job('a', { name: 'Deleted' }, { certs: [line('c1')] })])).toMatchObject({ send: [], unnamed: 0 })
    // made out to somebody, on a job for nobody: they are a customer as well
    expect(everybody([job('a', {}, { certs: [line('c1', { client: 'Sam Reed' })] })], []).map((c) => c.name)).toEqual(['Sam Reed'])
  })
  it('is not sent twice, whichever way it got there', () => {
    const index = [job('a', PAT, { certs: [line('c1')] })]
    const by = plan(index, { certs: [cert('x', { eproject: 'c1', job_id: 'j' })] })
    expect([by.send, by.pair.map((l) => [l.eproject, l.cert_id])]).toEqual([[], [['c1', 'x']]])
    // its PDF was put there by hand
    const hand = plan(index, { certs: [cert('x', { client_id: 'r1', number: ' n-C1 ' })] })
    expect([hand.send, hand.bring, hand.pair.map((l) => [l.eproject, l.cert_id])]).toEqual([[], [], [['c1', 'x']]])
  })
  it('that was deleted there is not sent again', () => {
    const index = [job('a', PAT, { certs: [line('c1')] })]
    expect(plan(index, { links: [{ id: 'l', kind: 'cert', eproject: 'c1', client_id: null, cert_id: null, said: {} }] }).send).toEqual([])
  })
  it('has its PDF drawn again where it may be the one from before the pages were laid out anew, however it got there', () => {
    const index = [job('a', PAT, { certs: [line('c1', { formId: 'eicr', no: 'EICR-0001' })] })]
    const pdf = (id: string, x: Partial<FileRow> = {}): FileRow => ({ id, path: `jobs/j/${id}.pdf`, name: 'Scan.pdf', type: 'application/pdf', ...x })
    const old = (files: FileRow[], used: string[] = [], looked: string[] = [], of = index) => oldPdfs(of, files, used.map((file_id) => ({ file_id })), new Set(looked)).map((x) => [x.file.id, x.of?.cert])
    // sent from here
    const first = idFor('pdf', 'c1')
    expect(old([pdf(first), pdf(pdfOf('c1', 'eicr'))], [first])).toEqual([[first, 'c1']])
    // put there by hand: a certificate goes by it, or it has the number in its name
    expect(old([pdf('f1'), pdf('f2', { name: 'EICR-0001 4 Mill Lane.pdf' }), pdf('f3'), pdf('f4', { type: 'image/jpeg' })], ['f1', 'f4'])).toEqual([['f1', undefined], ['f2', undefined]])
    // looked into already, or drawn again already
    expect(old([pdf('f1'), pdf('f2', { path: againAt('f2') }), pdf(first, { path: againAt(first) })], ['f1', 'f2', first], ['f1'])).toEqual([])
    // with nothing here that it is of: the PDF may be all that there is
    const none = [job('a', PAT, { certs: [line('c1', { formId: 'pat' }), line('c2', { formId: 'eicr', file: true, no: 'CR-778' })] })]
    expect(old([pdf('f1'), pdf(first), pdf('f2', { name: 'Smith EICR.pdf' }), pdf('f3', { name: 'cr-778.pdf' }), pdf('f4', { name: 'Seicrest.pdf' })], ['f1', first], [], none)).toEqual([['f1', undefined], [first, undefined], ['f2', undefined], ['f3', undefined]])
    expect(old([pdf('f1'), pdf('f3')], ['f1'], [], [])).toEqual([['f1', undefined]])
    expect(pdfOf('c1', 'pat')).toBe(first)
  })
  it('that was brought back in here as a file is looked into as well, and what it could be of is found', () => {
    const index = [job('a', PAT, { certs: [line('c1', { formId: 'eicr', no: 'EICR-0001' }), line('c2', { formId: 'eic', no: 'EIC-0001' })] }), job('b', PAT, { certs: [line('c3', { formId: 'eicr', file: true, no: 'EICR-0001' })] })]
    expect(oldFiles(index, new Set())).toEqual([{ project: 'b', cert: 'c3' }])
    expect(oldFiles(index, new Set(['c3']))).toEqual([])
    expect(oldFiles(index.slice(1), new Set())).toEqual([{ project: 'b', cert: 'c3' }])
    expect(couldBe(index, 'EICR · EICR-0001 · 4 Mill Lane')).toEqual([{ project: 'a', cert: 'c1' }])
  })
  describe('that was copied from another app', () => {
    const T1 = '2026-12-20T09:00:00.000Z'
    const T2 = '2026-12-21T09:00:00.000Z'
    const pdf = (id: string, x: Partial<FileRow> = {}): FileRow => ({ id, path: `boss/papers/${id}.pdf`, name: 'Old.pdf', type: 'application/pdf', thumb: null, ...x })
    const at = (x: Partial<CertLine>, updated = T1) => [job('a', PAT, { updated, certs: [line('c1', { updated: T1, ...x })] })]
    const due = (index: ProjectMeta[], file: FileRow, row: Partial<CertRow> = { eproject: 'c1' }, links: LinkRow[] = [], left: string[] = []) => ownPdfs(index, [file], [cert('x', { file_id: file.id, ...row })], links, new Set(left)).map((y) => [y.file.id, y.project, y.cert, y.had, !!y.back])
    const link: LinkRow = { id: 'l', kind: 'cert', eproject: 'c1', client_id: null, cert_id: 'x', said: {} }

    it('has the PDF there drawn again once it is the company’s own, whichever side it was put in on', () => {
      expect(due(at({ file: true }), pdf('f1'))).toEqual([])
      expect(due(at({ from: true }), pdf('f1'))).toEqual([['f1', 'a', 'c1', 'made here', false]])
      expect(due(at({ from: true }), pdf('f1'), {}, [link])).toEqual([['f1', 'a', 'c1', 'by hand', false]])
      const there = [job('a', PAT, { updated: T1, certs: [line(idFor('from', 'x'), { updated: T1, from: true })] })]
      expect(due(there, pdf('f1'), { eproject: idFor('from', 'x') }).map((y) => y[3])).toEqual(['original'])
      // a photo of it, one with nothing, and one that is to be left
      expect(due(at({ from: true }), pdf('f1', { type: 'image/jpeg' }))).toEqual([])
      expect(due(at({ from: true }), pdf('f1'), { eproject: 'c1', file_id: null })).toEqual([])
      expect(due(at({ from: true }), pdf('f1'), {}, [link], ['f1'])).toEqual([])
    })
    it('is drawn again when it has been put right, and only then', () => {
      const is = pdf('f1', { path: ownAt('f1', T1, T1), thumb: 'boss/papers/f1.pdf' })
      expect(due(at({ from: true }), is)).toEqual([])
      expect(due(at({ from: true }, T2), is)).toEqual([])
      expect(due(at({ from: true, updated: T2 }, T2), is)).toEqual([['f1', 'a', 'c1', 'own', false]])
    })
    it('goes back to the one it came from with it', () => {
      const is = pdf('f1', { path: ownAt('f1', T1, T1), thumb: 'boss/papers/f1.pdf' })
      expect(due(at({ file: true, updated: T2 }, T2), is)).toEqual([['f1', 'a', 'c1', 'own', true]])
    })
    it('is left by a device that has not heard the latest of it', () => {
      const is = pdf('f1', { path: ownAt('f1', T2, T2), thumb: 'boss/papers/f1.pdf' })
      expect(due(at({ file: true }), is)).toEqual([])
      expect(due(at({ from: true }), is)).toEqual([])
    })
    it('is not taken for one that is laid out the old way', () => {
      const index = at({ from: true, no: 'EICR-0001' })
      const files = [pdf(idFor('pdf', 'c1')), pdf('f1', { path: ownPath('x-1'), name: 'EICR-0001.pdf' })]
      expect(oldPdfs(index, files, files.map((f) => ({ file_id: f.id })), new Set())).toEqual([])
    })
  })
  it('that has been replaced says so there, and its next date is taken off', () => {
    const index = (x: Partial<CertLine>) => [job('a', PAT, { certs: [line('c1', x)] })]
    const facts = factsOf(line('c1'))
    const there = cert('x', { client_id: 'r1', eproject: 'c1', ...facts })
    const [link] = plan(index({}), { certs: [there] }).pair
    expect(plan(index({}), { certs: [there], links: [link] })).toMatchObject({ fix: [], links: [], send: [] })
    const p = plan(index({ old: true, due: undefined }), { certs: [there], links: [link] })
    expect(p.fix).toMatchObject([{ id: 'x', to: { superseded: true, next_on: null } }])
    expect(plan(index({ old: true, due: undefined }), { certs: [{ ...there, ...p.fix[0].to }], links: [{ ...link, ...p.links[0] }] })).toMatchObject({ fix: [], links: [] })
  })
  it('moves to its job once there is one', () => {
    const there = cert('x', { client_id: 'r1', eproject: 'c1', ...factsOf(line('c1')) })
    const index = [job('a', PAT, { certs: [line('c1')] })]
    const [link] = plan(index, { certs: [there] }).pair
    expect(plan(index, { certs: [there], links: [link], jobs: [cpJob('j', { eproject: 'a' })] }).fix).toEqual([{ id: 'x', to: { job_id: 'j', client_id: null } }])
  })
})

describe('a certificate from there', () => {
  it('is brought here, onto the job it is for if there is one', () => {
    const jobs = [cpJob('j1', { eproject: 'a' }), cpJob('j2', { eproject: 'gone' })]
    const p = plan([job('a', PAT)], { jobs, certs: [cert('x', { client_id: 'r1' }), cert('y', { job_id: 'j1' }), cert('z', { job_id: 'j2' }), cert('w', { client_id: 'r1', file_id: null }), cert('v', { client_id: 'r1', superseded: true })] })
    expect(p.bring.map((b) => [b.row.id, b.client.id, b.job?.id, b.project])).toEqual([['x', 'r1', undefined, undefined], ['y', 'r1', 'j1', 'a'], ['z', 'r1', 'j2', undefined]])
    expect(p.bare).toBe(1)
  })
  it('can be put right on either side', () => {
    const mine = line('c9', { file: true, no: 'A1' })
    const there = cert('x', { client_id: 'r1', eproject: 'c9', ...factsOf(mine) })
    const index = [job('a', PAT, { certs: [mine] })]
    const [link] = plan(index, { certs: [there] }).pair
    const put = plan(index, { certs: [{ ...there, number: 'A2' }], links: [link] })
    expect([put.put.map((x) => x.row.number), put.fix]).toEqual([['A2'], []])
    const fix = plan([job('a', PAT, { certs: [{ ...mine, no: 'A3' }] })], { certs: [there], links: [link] })
    expect([fix.put, fix.fix[0].to.number]).toEqual([[], 'A3'])
  })
  it('is the form it says it is, where it can only be the one', () => {
    expect([formFor(KIND.eicr), formFor(KIND.eic), formFor('Fire alarm certificate'), formFor('Building control notice')]).toEqual(['eicr', 'eic', 'other', 'other'])
    expect([formFor('Fire alarm commissioning'), formFor('Emergency lighting monthly'), formFor('Remedial work')]).toEqual(['fire-commission', 'el-monthly', 'remedial'])
  })
})

describe('what each kind goes by there', () => {
  it('is a name of its own, whichever of the forms here it is', () => {
    const names = Object.keys(FORM_NAME).map((formId) => kindSaid({ formId }))
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([])
    expect(names.filter((n) => ONE_OF_SEVERAL.includes(n))).toEqual([])
  })
  it('is on the list there, or it is only ever a part of another, or goes no further than the job here', () => {
    const missing = Object.keys(FORM_NAME).filter((id) => !isSheet(id) && !CERT_KINDS.includes(KIND[id]))
    expect(missing).toEqual(['meiwc-many', 'fire-devices', 'el-small', 'el-existing', 'el-devices', 'pv-array', 'pv-check', 'pv-handover', 'handover'])
  })
  it('is spelled there as it is here, so that one put in by hand is known for what it is', () => {
    expect(CERT_KINDS.filter((k) => formFor(k) === 'other')).toEqual([...ONE_OF_SEVERAL, 'Building control notice', 'Other'])
  })
  it('is cut short only where everybody knows it by its letters', () => {
    expect(CERT_KINDS.filter((k) => shortKind(k) !== k).map(shortKind)).toEqual(['EIC', 'MEIWC', 'EICR'])
  })
  it('is put right on one that went there when several of them had the one name', () => {
    const mine = line('c1', { formId: 'fire-service', no: 'FA-12' })
    const facts = { ...factsOf(mine), kind: 'Fire alarm certificate' }
    const there = cert('x', { client_id: 'r1', eproject: 'c1', ...facts })
    const index = [job('a', PAT, { certs: [mine] })]
    // as it was left by the app from before
    const link = { ...plan([job('a', PAT, { certs: [mine] })], { certs: [there] }).pair[0], said: { project: 'a', line: JSON.stringify([facts.kind, facts.number, facts.outcome, facts.issued_on, facts.next_on, false]), row: JSON.stringify([facts.kind, facts.number, facts.outcome, facts.issued_on, facts.next_on, false]) } }
    const p = plan(index, { certs: [there], links: [link] })
    expect(p.fix).toMatchObject([{ id: 'x', to: { kind: 'Fire alarm service' } }])
    expect(plan(index, { certs: [{ ...there, ...p.fix[0].to }], links: [{ ...link, ...p.links[0] }] })).toMatchObject({ fix: [], links: [], send: [] })
  })
})

describe('the ones there that are only a PDF', () => {
  const held = (id: string, there?: string, path = `team/job/${id}.pdf`) => ({ id, path, ...(there ? { there } : {}) })
  const index = [job('p1', { name: 'Mrs Harper' }, { certs: [line('made'), line('pdf', { file: true }), line('old', { file: true, old: true }), line('turned', { from: true }), line('draft', { file: true, status: 'draft' })] })]
  it('are any that could be chosen: brought over or not, replaced, or taken off here', () => {
    expect(onlyPdfs(index, [held('a', 'pdf'), held('b'), held('c', 'gone'), held('d', 'old')])).toEqual(['a', 'b', 'c', 'd'])
  })
  it('are those that are the company’s own here, where the PDF there has not followed', () => {
    expect(onlyPdfs(index, [held('a', 'turned'), held('b', 'turned', ownPath('x-1'))])).toEqual(['a'])
  })
  it('are never one that was made here, or that is not issued', () => {
    expect(onlyPdfs(index, [held('a', 'made'), held('b', 'draft'), held('c', 'gone', ownPath('y-1'))])).toEqual([])
  })
})

describe('one that was taken off here and has been put in again', () => {
  const was: LinkRow = { id: 'l', kind: 'cert', eproject: 'old', client_id: null, cert_id: 'x', said: {} }
  const there = (x: Partial<CertRow> = {}) => cert('x', { client_id: 'r1', eproject: 'old', ...factsOf(line('c1', { no: 'A1' })), ...x })
  const of = (x: Partial<CertLine>, row = there(), links = [was]) => plan([job('a', PAT, { certs: [line('c1', { no: 'a1 ', ...x })] })], { certs: [row], links })
  it('is the one that is there already, and is not sent a second time', () => {
    for (const x of [{ from: true as const }, { file: true as const }]) {
      const p = of(x)
      expect([p.send, p.anew.map((y) => [y.project, y.cert, y.row.id, y.was.map((l) => l.id)])]).toEqual([[], [['a', 'c1', 'x', ['l']]]])
    }
    expect(of({ from: true }, there(), []).anew).toHaveLength(1)
    // also where it went there by the name that several of them had
    expect(of({ from: true, formId: 'el-periodic' }, there({ kind: 'Emergency lighting certificate' })).anew).toHaveLength(1)
    expect(movedOn(was)).toMatchObject({ id: 'l', eproject: 'old', cert_id: null, said: { moved: true } })
  })
  it('is only taken for it where it is sure to be the same one', () => {
    const none = (p: ReturnType<typeof of>) => expect([p.anew.length, p.send.length]).toEqual([0, 1])
    none(of({ from: true, no: 'A2' }))
    none(of({ from: true, formId: 'eic' }))
    none(of({ from: true }, there({ client_id: 'somebody else' })))
    none(of({ from: true }, there({ file_id: null })))
    none(of({ from: true }, there({ superseded: true })))
    // one that is made here says something else each time it is made
    none(of({}))
    // and the one that it was copied from is here still
    const both = plan([job('a', PAT, { certs: [line('old', { no: 'A1', file: true }), line('c1', { no: 'A1', from: true })] })], { certs: [there()], links: [was] })
    expect([both.anew.length, both.send.map((x) => x.cert)]).toEqual([0, ['c1']])
  })
})

describe('the customers there, offered here', () => {
  const list = everybody([job('a', { name: 'Pat Lowe' })], [])
  it('come after the ones here, and fill in what is not known of them', () => {
    const all = withTheirs(list, [{ ...row('r1', PAT), archived: false }, { ...row('r2', { name: 'Sam Reed', phone2: '5' }), archived: false }, { ...row('r3', { name: 'Old Client' }), archived: true }])
    expect(all.map((c) => [c.name, c.phone, c.postcode, c.jobs.length, c.there])).toEqual([['Pat Lowe', PAT.phone, PAT.postcode, 1, 'r1'], ['Sam Reed', '5', '', 0, 'r2']])
  })
})
