import { describe, expect, it } from 'vitest'
import { dueAgain } from './jobs'
import { renewalJob, renewalOf, renewals, toRenew } from './renewals'
import type { Cert, Job } from './types'

const EICR = 'Condition Report (EICR)'
const EIC = 'Electrical Installation Certificate (EIC)'
const job = (id: string, x: Partial<Job> = {}): Job => ({ id, number: `CP-${id}`, title: 'Rewire', kind: '', about: '', status: 'finished', client_id: 'hartley', site: '', address: '', postcode: '', contact: '', contact_phone: '', access: '', created_at: '2022-01-01', ...x }) as Job
const cert = (id: string, x: Partial<Cert> = {}): Cert => ({ id, kind: EICR, number: `EICR-${id}`, job_id: null, client_id: null, issued_on: '2022-02-03', next_on: '2027-02-03', superseded: false, asked_on: null, ...x }) as Cert
const all = (jobs: Job[], certs: Cert[] = []) => ({ jobs: Object.fromEntries(jobs.map((j) => [j.id, j])), certs: Object.fromEntries(certs.map((c) => [c.id, c])) })
const of = (c: Cert, ...jobs: Job[]) => renewalOf(c, jobs, all(jobs).jobs)?.id

describe('the job for a certificate that is due again', () => {
  const was = job('was', { address: '9 Mill Lane', postcode: 'LS6 2BB', site: 'Flat 3', contact: 'Mr Bell', contact_phone: '01632 960 001', access: 'Key safe' })
  it('is at the same place, by the day it is due, and says which one it is for', () => {
    expect(renewalJob(cert('7', { job_id: 'was' }), was)).toEqual({ title: 'EICR renewal', kind: 'Inspection and test', due_on: '2027-02-03', about: 'Renewal of certificate EICR-7, issued 3 Feb 2022.', site: 'Flat 3', address: '9 Mill Lane', postcode: 'LS6 2BB', contact: 'Mr Bell', contact_phone: '01632 960 001', access: 'Key safe' })
    // nothing is said of a place where there is none to go by: it is the client's own
    expect(Object.keys(renewalJob(cert('7'), undefined)).sort()).toEqual(['about', 'due_on', 'kind', 'title'])
  })
  it('is a report on what was there, for what was given when it was put in', () => {
    expect([renewalJob(cert('1', { kind: EIC }), was).title, renewalJob(cert('1', { kind: 'Fire alarm certificate' }), was).title, renewalJob(cert('1', { kind: '', number: '', issued_on: null }), was)]).toMatchObject(['EICR', 'Fire alarm certificate renewal', { title: 'Certificate renewal', about: 'Renewal of the certificate.' }])
  })
  it('is known once it has been made, by what it says it is for', () => {
    const c = cert('7', { job_id: 'was' })
    const made = job('new', { ...renewalJob(c, was), status: 'new', created_at: '2027-01-02' })
    expect(of(c, was, made)).toBe('new')
    // whatever it is called since, and wherever it has been moved to
    expect(of(c, was, { ...made, title: 'Landlord inspection', address: '4 Park Row' })).toBe('new')
    // not once it is over, and not one for somebody else
    expect([of(c, was, { ...made, status: 'finished' }), of(c, was, { ...made, status: 'cancelled' }), of(c, was, { ...made, client_id: 'bell' })]).toEqual([undefined, undefined, undefined])
  })
  it('is known by what it is and where, where it was made by hand', () => {
    const c = cert('7', { job_id: 'was' })
    const by = (x: Partial<Job>) => of(c, was, job('hand', { status: 'booked', title: 'EICR, flat 3', address: '9 mill lane', ...x }))
    expect(by({})).toBe('hand')
    expect([by({ address: '4 Park Row' }), by({ title: 'Kitchen sockets' }), by({ title: 'Fire alarm certificate' })]).toEqual([undefined, undefined, undefined])
    // for one that is only filed under a client, the place is the client's own
    expect([of(cert('8', { client_id: 'hartley' }), job('own', { status: 'new', title: 'EICR' })), of(cert('8', { client_id: 'hartley' }), job('flat', { status: 'new', title: 'EICR', address: '9 Mill Lane' }))]).toEqual(['own', undefined])
    // one that is on nobody's job and for nobody has none
    expect(of(cert('9'), job('own', { status: 'new', title: 'EICR' }))).toBeUndefined()
  })
  it('is for that one and no other, where two flats were tested on one day', () => {
    const [one, two] = [cert('1', { job_id: 'was' }), cert('2', { job_id: 'was' })]
    const made = job('new', { ...renewalJob(one, was), status: 'new' })
    expect([of(one, was, made), of(two, was, made)]).toEqual(['new', undefined])
    // and a number is only itself
    expect(of(cert('12', { job_id: 'was' }), was, made)).toBeUndefined()
  })
})

describe('what there is to ask about', () => {
  const was = job('was', { address: '9 Mill Lane' })
  const list = [cert('late', { job_id: 'was', next_on: '2026-12-24', kind: 'PAT test report' }), cert('soon', { job_id: 'was', next_on: '2027-02-20' }), cert('far', { job_id: 'was', next_on: '2027-09-01', kind: 'Fire alarm certificate' })]
  it('is what is due before long or overdue, the soonest first, with no job for it yet', () => {
    const ids = (jobs: Job[], within?: number) => toRenew(renewals(all(jobs, list)), '2027-01-02', within).map((x) => x.c.id)
    expect(ids([was])).toEqual(['late', 'soon'])
    expect(ids([was], 365)).toEqual(['late', 'soon', 'far'])
    expect(ids([was, job('new', { ...renewalJob(list[1], was), status: 'new' })])).toEqual(['late'])
  })
  it('leaves out what an installation was given when it was put in, once there has been a report on it', () => {
    const due = (...certs: Cert[]) => dueAgain(certs, all([was]).jobs).map((c) => c.id)
    const at = { job_id: 'was' }
    expect(due(cert('in', { ...at, kind: EIC, issued_on: '2016-02-03', next_on: '2026-02-03' }), cert('report', { ...at, issued_on: '2025-11-03', next_on: '2030-11-03' }))).toEqual(['report'])
    // one for a new circuit says nothing of the rest
    expect(due(cert('report', { ...at, issued_on: '2022-02-03', next_on: '2027-02-03' }), cert('circuit', { ...at, kind: EIC, issued_on: '2025-02-03', next_on: '2035-02-03' }))).toEqual(['report', 'circuit'])
  })
})
