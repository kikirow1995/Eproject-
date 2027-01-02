// Whose something is that comes from outside, and putting a job back to how it stood.

import { describe, expect, it } from 'vitest'
import { carry, type Op, type Who } from '../data/rules'
import { asItStood, certMatches, certName, dueAgain, goesAhead, goesOn, howMany, inOneLine, inOneList, jobMatches, onlyChanged, scansOf, whoIs } from './jobs'
import { measure } from './measure'
import { type All, type Cert, type Client, type Job, nothing, type Status, type Visit } from './types'
import { at } from './when'

describe('which client somebody is', () => {
  const client = (id: string, name: string, postcode = '', x: Partial<Client> = {}): Client => ({ id, name, kind: 'home', address: '', postcode, archived: false, ...x }) as Client
  const jobs = (...list: [client: string, postcode: string][]) => list.map(([client_id, postcode]) => ({ client_id, postcode }))
  const id = (c: Client | undefined) => c?.id

  it('takes the one at that postcode, or who has had work done there', () => {
    const two = [client('a', 'Mr J. Smith', 'LS21 1AA'), client('b', 'Mr J. Smith', 'LS6 2BB')]
    expect(id(whoIs('mr j.  smith', 'ls62bb', two, []))).toBe('b')
    expect(id(whoIs('Mr J. Smith', 'LS9 9ZZ', two, jobs(['a', 'LS9 9ZZ'])))).toBe('a')
    // somewhere that is neither of theirs: it could be a third
    expect(id(whoIs('Mr J. Smith', 'BD1 1AA', two, []))).toBeUndefined()
  })
  it('does not take one person for another of the same name somewhere else', () => {
    expect(id(whoIs('Mr J. Smith', 'BD1 1AA', [client('a', 'Mr J. Smith', 'LS21 1AA')], []))).toBeUndefined()
    // but a business has work done all over the place
    expect(id(whoIs('Hartley Lettings', 'BD1 1AA', [client('h', 'Hartley Lettings', 'LS1 4AB', { kind: 'business' })], []))).toBe('h')
  })
  it('goes by the name where there is nothing else to go by', () => {
    expect(id(whoIs('Mrs Bell', '', [client('a', 'Mrs Bell', 'LS21 1AA')], []))).toBe('a')
    expect(id(whoIs('Mrs Bell', 'LS21 1AA', [client('a', 'Mrs Bell')], []))).toBe('a')
    expect(id(whoIs('Mrs Bell', '', [client('a', 'Mrs Bell', 'LS21 1AA'), client('b', 'Mrs Bell', 'LS6 2BB')], []))).toBeUndefined()
    expect(id(whoIs('  ', 'LS21 1AA', [client('a', '', 'LS21 1AA')], []))).toBeUndefined()
  })
  it('takes one still in use before one that has been archived', () => {
    expect(id(whoIs('Mrs Bell', 'LS21 1AA', [client('old', 'Mrs Bell', 'LS21 1AA', { archived: true }), client('new', 'Mrs Bell', 'LS21 1AA')], []))).toBe('new')
  })
})

describe('whether there is more of a job to come', () => {
  const v = (from: string, to: string, job_id = 'j') => ({ id: from, job_id, starts: at(from.slice(0, 10), from.slice(11)), ends: at(to.slice(0, 10), to.slice(11)) }) as Visit
  const more = (left: string, ...visits: Visit[]) => goesOn(visits, 'j', at(left.slice(0, 10), left.slice(11)))
  it('is over when somebody leaves a night visit before midnight, and so it is when they leave after it', () => {
    const night = v('2027-01-18 22:00', '2027-01-19 02:00')
    expect([more('2027-01-18 23:30', night), more('2027-01-19 01:50', night)]).toEqual([false, false])
    // but not one that goes on for days, or when there is another
    expect(more('2027-01-18 16:00', v('2027-01-18 08:00', '2027-01-20 16:30'))).toBe(true)
    expect(more('2027-01-18 23:30', night, v('2027-01-21 08:00', '2027-01-21 12:00'))).toBe(true)
    expect(more('2027-01-18 23:30', night, v('2027-01-21 08:00', '2027-01-21 12:00', 'another'))).toBe(false)
  })
})

describe('whether something in the calendar is going ahead', () => {
  const visit = (starts: string, updated_at = '2027-01-01T09:00:00.000Z') => ({ job_id: 'j', starts, updated_at }) as Visit
  const on = (v: Visit, job: Partial<Job>) => goesAhead(v, { j: { id: 'j', finished_at: null, ...job } as Job })
  const done = { status: 'finished' as Status, finished_at: '2027-01-04T15:00:00.000Z' }
  it('is not so of a job that was cancelled, nor of what was still to come of one that was completed early', () => {
    expect(on(visit('2027-01-05T08:00:00Z'), { status: 'booked' })).toBe(true)
    expect(on(visit('2027-01-05T08:00:00Z'), { status: 'cancelled' })).toBe(false)
    expect([visit('2027-01-04T08:00:00Z'), visit('2027-01-05T08:00:00Z')].map((v) => on(v, done))).toEqual([true, false])
    expect(on(visit('2027-01-05T08:00:00Z'), { ...done, status: 'closed' })).toBe(false)
  })
  it('is so of one that was put in, or moved, once the job had been completed', () => {
    expect(on(visit('2027-01-12T08:00:00Z', '2027-01-06T10:00:00.000Z'), done)).toBe(true)
  })
  it('is so of what is on no job, or on one that is not here', () => {
    expect(goesAhead({ ...visit('2027-01-05T08:00:00Z'), job_id: null }, {})).toBe(true)
    expect(goesAhead(visit('2027-01-05T08:00:00Z'), {})).toBe(true)
  })
})

describe('how much of a material', () => {
  it('has more than one of a thing in the plural, and leaves a measure as it is', () => {
    const said = (qty: number, unit: string) => howMany({ qty, unit })
    expect([said(1, 'drum'), said(2, 'drum'), said(3, 'Box'), said(0.5, 'pack')]).toEqual(['1 drum', '2 drums', '3 Boxes', '0.5 packs'])
    expect([said(25, 'm'), said(6, 'each'), said(6, 'Each'), said(4, ''), said(2, 'packs'), said(10, 'off')]).toEqual(['25 m', '6', '6', '4', '2 packs', '10 off'])
  })
})

describe('an address in one line', () => {
  it('keeps the postcode in one piece', () => {
    expect(inOneLine({ address: '9 Mill Lane,\nOtley', postcode: ' LS21  1AA ' })).toBe('9 Mill Lane, Otley, LS21\u00a01AA')
    expect(inOneLine({ address: '', postcode: '' })).toBe('')
  })
})

describe('open and finished jobs in one list', () => {
  const job = (id: string, status: Job['status'], created_at: string, finished_at: string | null = null, urgent = false) => ({ id, status, created_at, finished_at, urgent }) as Job
  const some = [
    job('finished last', 'finished', '2027-01-01', '2027-02-20'),
    job('put in between', 'booked', '2027-01-15'),
    job('finished first', 'closed', '2027-02-01', '2027-02-10', true),
    job('urgent', 'new', '2026-12-01', null, true),
    job('put in last', 'unfinished', '2027-02-15'),
    job('cancelled', 'cancelled', '2027-02-25', null, true),
  ]
  it('are in the same order whichever way round they come', () => {
    const order = ['urgent', 'put in last', 'put in between', 'finished last', 'finished first', 'cancelled']
    const every = (left: Job[]): Job[][] => (left.length ? left.flatMap((j) => every(left.filter((x) => x !== j)).map((rest) => [j, ...rest])) : [[]])
    for (const way of every(some)) expect(way.sort(inOneList).map((j) => j.id)).toEqual(order)
  })
})

describe('what has been changed on something that was open', () => {
  const was = { name: 'Cable', qty: 2, pence: null, note: '', pages: ['a'], updated_at: '' }
  it('is all that is sent, so that a price somebody has put in meanwhile is not taken off again', () => {
    expect(onlyChanged({ name: 'Cable', qty: 3, pence: null, note: '' }, was)).toEqual({ qty: 3 })
    expect(onlyChanged({ name: 'Cable', pence: 450, pages: ['a', 'b'] }, was)).toEqual({ pence: 450, pages: ['a', 'b'] })
  })
  it('is nothing where nothing was', () => {
    expect(onlyChanged({ name: 'Cable', qty: 2, pence: null, pages: ['a'] }, was)).toEqual({})
  })
})

describe('the scans of a supplier invoice', () => {
  const bill = { file_id: 'a', pages: ['b', 'c'] }
  const but = (...gone: string[]) => (id: string) => !gone.includes(id)

  it('are as they were, with those added at the end and those deleted gone', () => {
    expect(scansOf(bill, ['a', 'b', 'c'], but(), [])).toEqual(bill)
    expect(scansOf(bill, ['a', 'b', 'c', 'd'], but('b'), [])).toEqual({ file_id: 'a', pages: ['c', 'd'] })
    expect(scansOf(bill, ['a', 'b', 'c'], but('a'), [])).toEqual({ file_id: 'b', pages: ['c'] })
    expect(scansOf({ file_id: null, pages: [] }, ['d', 'e'], but(), [])).toEqual({ file_id: 'd', pages: ['e'] })
    expect(scansOf(bill, ['a', 'b', 'c'], but('a', 'b', 'c'), [])).toEqual({ file_id: null, pages: [] })
  })
  it('stay on it when somebody who can no longer see them changes something else', () => {
    expect(scansOf(bill, ['a', 'b', 'c'], but('a', 'b', 'c'), ['a', 'b', 'c'])).toEqual(bill)
    expect(scansOf(bill, ['a', 'b', 'c', 'd'], but('a', 'b', 'c'), ['a', 'b', 'c'])).toEqual({ file_id: 'a', pages: ['b', 'c', 'd'] })
    // one that has been deleted since is not put first, as there is nothing left of it to go by
    expect(scansOf({ file_id: null, pages: ['b'] }, ['b', 'd'], but('b'), ['b'])).toEqual({ file_id: 'd', pages: ['b'] })
  })
})

describe('looking for a certificate or a job', () => {
  const c = { id: 'c', name: 'Hartley Lettings', address: '1 Park Row\nLeeds', postcode: 'LS1 5AB' } as Client
  const j = { id: 'j', number: 'CP-27-0142', title: 'Landlord report', site: 'Flat 3', address: '9 Mill Lane', postcode: 'LS6 2BB', client_id: 'c' } as Job
  const x = { id: 'x', kind: 'Condition Report (EICR)', number: 'N-1042', job_id: 'j' } as Cert

  it('goes by what it is, its number, who it is for and where', () => {
    for (const t of ['n1042', 'eicr hartley', 'mill lane', 'ls62bb', 'flat 3 condition', 'cp-27-0142']) expect(certMatches(t, x, j, c), t).toBe(true)
    // where the client is, is not where the job was
    for (const t of ['park row', 'eic patel', 'n1043', '  ']) expect(certMatches(t, x, j, c), t).toBe(false)
    // one on file for a client, with no job of its own
    expect(certMatches('hartley park row', { ...x, job_id: null }, undefined, c)).toBe(true)
  })
  it('says what it is once, and not again where its number does', () => {
    expect([certName(x), certName({ ...x, number: 'eicr-0714' }), certName({ ...x, number: '' }), certName({ kind: 'Fire alarm certificate', number: '12' })]).toEqual(['EICR N-1042', 'eicr-0714', 'EICR', 'Fire alarm certificate 12'])
  })
  it('goes by what is written there now', () => {
    expect([jobMatches('patel', j, c), certMatches('patel', x, j, c)]).toEqual([false, false])
    const now = { ...c, name: 'Patel Lettings' }
    expect([jobMatches('patel', j, now), jobMatches('hartley', j, now), certMatches('patel', x, j, now), certMatches('hartley', x, j, now)]).toEqual([true, false, true, false])
  })
})

describe('what is due again', () => {
  const jobs = Object.fromEntries([['a', '9 Mill Lane, Otley'], ['b', '4 Park Row, Leeds'], ['c', '9  mill lane, otley'], ['own', '']].map(([id, address]) => [id, { id, address, site: '', client_id: 'hartley' } as Job]))
  const cert = (id: string, issued_on: string | null, next_on: string | null, x: Partial<Cert> = {}) => ({ id, kind: 'EICR', number: id, job_id: null, client_id: 'hartley', issued_on, next_on, superseded: false, ...x }) as Cert
  const at = (job_id: string) => ({ job_id, client_id: null })
  const due = (...list: Cert[]) => dueAgain(list, jobs).map((c) => c.id)

  it('has every house of a landlord in it, where all there is to go by is the landlord', () => {
    expect(due(cert('3', '2025-06-02', '2030-06-02'), cert('1', '2025-03-10', '2030-03-10'), cert('2', '2025-05-01', '2030-05-01'))).toEqual(['1', '2', '3'])
    // and one that nobody is down for hides nothing
    expect(due(cert('1', '2026-01-10', '2027-01-10', { client_id: null }), cert('2', '2027-01-08', '2028-01-08', { client_id: null }))).toEqual(['1', '2'])
  })
  it('leaves out one that has been renewed since', () => {
    expect(due(cert('old', '2026-01-10', '2027-01-10'), cert('new', '2026-12-20', '2027-12-20'))).toEqual(['new'])
    expect(due(cert('old', '2026-01-10', '2027-01-10'), cert('late', '2027-05-04', '2028-05-04'))).toEqual(['late'])
    expect(due(cert('old', '2026-01-10', '2027-01-10'), cert('new', '2026-12-20', '2027-12-20', { kind: 'Fire alarm certificate' }))).toEqual(['old', 'new'])
  })
  it('takes a new one for the renewal of one of them and no more, however many of that landlord’s are due', () => {
    const three = [cert('1', '2022-01-10', '2027-01-10'), cert('2', '2022-01-18', '2027-01-18'), cert('3', '2022-02-02', '2027-02-02')]
    expect(due(...three, cert('new', '2026-12-20', '2031-12-20'))).toEqual(['2', '3', 'new'])
    // nearest to the day that it was done, which is not always the one that is due first
    expect(due(...three, cert('new', '2027-01-19', '2032-01-19'))).toEqual(['1', '3', 'new'])
    expect(due(...three, cert('new', '2026-12-20', '2031-12-20', at('b')), cert('more', '2027-01-04', '2032-01-04'))).toEqual(['3', 'new', 'more'])
    // one that is known to be for a house that was done before is the renewal of that one, and leaves the others alone
    expect(due(...three, cert('b1', '2021-12-01', '2026-12-01', at('b')), cert('b2', '2026-12-01', '2031-12-01', at('b')))).toEqual(['1', '2', '3', 'b2'])
    // as is each of the flats there that were tested on one day
    expect(due(...three, cert('b1', '2021-12-01', '2026-12-01', at('b')), cert('b2', '2026-12-01', '2031-12-01', at('b')), cert('b3', '2026-12-01', '2031-12-01', at('b')))).toEqual(['1', '2', '3', 'b2', 'b3'])
  })
  it('goes by the place where there is one: the last one there is the one that counts, however early it was done', () => {
    expect(due(cert('1', '2025-03-10', '2030-03-10', at('a')), cert('2', '2026-03-10', '2031-03-10', at('c')), cert('3', '2026-03-12', '2031-03-12', at('b')))).toEqual(['2', '3'])
    expect(due(cert('1', '2025-03-10', '2030-03-10', at('own')), cert('2', '2026-03-10', '2031-03-10', at('own')))).toEqual(['2'])
  })
  it('has the flats that were tested on one day, and the same certificate only once', () => {
    expect(due(cert('1', '2025-03-10', '2030-03-10', at('a')), cert('2', '2025-03-10', '2030-03-10', at('a')), cert('again', '2025-03-10', '2030-03-10', { ...at('a'), number: '1' }))).toEqual(['1', '2'])
    // with no number on either, it is only the same one where it is known to be at the same place
    const none = { number: '' }
    expect(due(cert('1', '2025-03-10', '2030-03-10', none), cert('2', '2025-03-10', '2030-03-10', none))).toEqual(['1', '2'])
    expect(due(cert('1', '2025-03-10', '2030-03-10', { ...at('a'), ...none }), cert('2', '2025-03-10', '2030-03-10', { ...at('b'), ...none }), cert('3', '2025-03-10', '2030-03-10', { ...at('c'), ...none }))).toEqual(['1', '2'])
  })
  it('has none that is not due again, or that another has been issued in place of', () => {
    expect(due(cert('1', '2025-03-10', null), cert('2', '2025-03-10', '2026-03-10', { superseded: true }))).toEqual([])
  })
})

describe('putting a job back to how it stood', () => {
  const boss: Who = { id: 'boss', boss: true }
  const sam = { id: 'sam', name: 'Sam Carter', active: true, boss: false, colour: 0, title: '', above: null, papers: true, phone: '', photo: null, created_at: '2020-01-01T09:00:00.000Z', updated_at: '' }
  let all: All
  let now = Date.parse('2027-03-02T09:00:00.000Z')
  // some while after the last time: what is set back within ten minutes counts for nothing, and is tried further down
  let gap = 3600000
  const set = (row: Partial<Job>) => void (all = carry(all, { id: '', do: 'set', t: 'jobs', key: 'j', row } as Op, boss, true, new Date((now += gap)).toISOString()))
  const begin = (row: Partial<Job>) => {
    all = { ...nothing(), staff: { sam } }
    all = carry(all, { id: '', do: 'add', t: 'jobs', key: 'j', row: { number: 'CP-27-0001', title: 'Fault finding', staff: ['sam'], ...row } } as Op, boss, true, new Date(now).toISOString())
    return all.jobs.j
  }

  it('keeps it in the month that it was finished in', () => {
    const was = begin({ status: 'finished', finished_at: '2027-02-10T15:00:00.000Z', finished_by: 'sam' })
    set({ status: 'going' })
    expect(all.jobs.j.finished_at).toBeNull()
    set(asItStood(was))
    expect(all.jobs.j).toMatchObject({ status: 'finished', finished_at: '2027-02-10T15:00:00.000Z', finished_by: 'sam' })
    const jobs = (from: string, to: string) => measure(all, from, to).find((m) => m.staff_id === 'sam' && m.metric === 'jobs')?.value ?? 0
    expect([jobs('2027-02-01', '2027-02-28'), jobs('2027-03-01', '2027-03-31')]).toEqual([1, 0])
  })
  it('does not leave a return visit behind that nobody made', () => {
    for (const status of ['booked', 'finished'] as const) {
      const was = begin({ status, finished_at: status === 'finished' ? '2027-02-10T15:00:00.000Z' : null })
      set({ status: 'unfinished' })
      const is = all.jobs.j
      expect(is.returns).toBe(1)
      set(asItStood(was))
      expect(all.jobs.j).toMatchObject({ status, returns: 0 })
      // and doing it once more counts as it should
      set({ status: 'unfinished' })
      expect(all.jobs.j.returns).toBe(1)
    }
  })
  it('counts nothing that was put right within ten minutes', () => {
    const taken = (minutes: number, ...status: Status[]) => {
      begin({ status: status[0] })
      gap = minutes * 60000
      status.slice(1).forEach((s) => set({ status: s }))
      gap = 3600000
      return all.jobs.j.returns
    }
    // back to how it stood
    expect([taken(9, 'booked', 'unfinished', 'booked'), taken(11, 'booked', 'unfinished', 'booked')]).toEqual([0, 1])
    expect([taken(9, 'unfinished', 'going', 'unfinished'), taken(11, 'unfinished', 'going', 'unfinished')]).toEqual([0, 1])
    // completed, and it was not
    expect([taken(9, 'going', 'finished', 'unfinished'), taken(11, 'going', 'finished', 'unfinished')]).toEqual([0, 1])
    // said to need another visit, and completed after all. That has two hours, as it had before
    expect([taken(9, 'going', 'unfinished', 'finished'), taken(90, 'going', 'unfinished', 'finished'), taken(150, 'going', 'unfinished', 'finished')]).toEqual([0, 0, 1])
  })
  it('goes back in the archive on the day that it was put there', () => {
    const was = begin({ status: 'closed', closed_at: '2027-02-12T09:00:00.000Z' })
    set({ status: 'finished' })
    expect(all.jobs.j.closed_at).toBeNull()
    set(asItStood(was))
    expect(all.jobs.j).toMatchObject({ status: 'closed', closed_at: '2027-02-12T09:00:00.000Z' })
    // one that was never there has no day to go by
    expect(asItStood(begin({ status: 'going' }))).not.toHaveProperty('closed_at')
  })
})
