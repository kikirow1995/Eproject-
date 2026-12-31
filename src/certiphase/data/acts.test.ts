// What takes more than one change: approving, saying yes to leave, and moving what is booked, each with its way back.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import { onlyChanged } from '../model/jobs'
import type { Leave, Status, Time, Visit } from '../model/types'
import { at, dayOf, timeOf } from '../model/when'
import { agreeAll, balanceOf, book, changeVisit, clashes, clockOff, clockOn, decideLeave, deleteJob, move, movedTo, onNow, removeVisit, sawIt, sendWeek, setStatus, soonest, takeOut, unbook, wayOf } from './acts'
import type { Backend, Pulled } from './backend'
import { add, change, set, start, stop, useCp } from './store'

const time = (id: string, starts: string, ends: string | null, x: Partial<Time> = {}) => ({ id, created_at: '', updated_at: '', staff_id: 'sam', job_id: null, kind: 'yard', starts, ends, break_mins: 0, outcome: null, note: '', state: 'sent', query: '', agreed_by: null, agreed_at: null, ...x }) as Time
const visit = (id: string, starts: string, ends: string, x: Partial<Visit> = {}) => ({ id, created_at: '', updated_at: '', kind: 'job', job_id: 'j', title: '', starts, ends, all_day: false, staff: ['sam'], notes: '', by_id: null, ...x }) as Visit
const leave = (id: string, from_on: string, to_on: string, x: Partial<Leave> = {}) => ({ id, created_at: '', updated_at: '', staff_id: 'sam', kind: 'holiday', from_on, to_on, from_half: false, to_half: false, days: null, note: '', state: 'agreed', reply: '', decided_by: null, decided_at: null, file_id: null, ...x }) as Leave
const staff = (id: string, name: string, boss = false) => ({ id, created_at: '', updated_at: '', name, boss, active: true, title: '', phone: '', colour: 0, photo: null })

const rows = {
  staff: [staff('boss', 'Alex Morgan', true), staff('sam', 'Sam Carter'), staff('jo', 'Jo Shah')],
  jobs: [{ id: 'j', number: 'CP-27-0004', title: 'New consumer unit', status: 'booked', staff: ['sam'], returns: 0, finished_at: null, finished_by: null, updated_at: '', created_at: '' }],
  times: [time('open', at('2027-01-04', '08:00'), at('2027-01-04', '16:00'), { state: 'queried', query: 'Is this right?' }), time('sent', at('2027-01-05', '08:00'), at('2027-01-05', '16:00')), time('on', at('2027-01-06', '08:00'), null, { state: 'open' }), time('done', at('2027-01-03', '08:00'), at('2027-01-03', '10:00'), { state: 'agreed', agreed_by: 'boss', agreed_at: at('2027-01-03', '18:00') })],
  visits: [visit('night', at('2027-01-18', '22:00'), at('2027-01-19', '02:00')), visit('talk', at('2027-01-20', '09:00'), at('2027-01-20', '10:00'), { job_id: null, kind: 'meeting', title: 'Toolbox talk' })],
  leave: [leave('hol', '2027-02-01', '2027-02-05', { to_half: true }), leave('asked', '2027-01-18', '2027-01-20', { state: 'asked', days: null }), leave('ill', '2027-03-01', '2027-03-01', { kind: 'sick' })],
}
const is = <T>(t: 'times' | 'leave', id: string) => useCp.getState().all[t][id] as unknown as T

const opened = async (theirs: object = rows) => {
  const pulled = { at: '2026-12-28T00:00:00Z', rows: theirs, counts: {} } as unknown as Pulled
  await start({ me: { id: 'boss', name: 'Alex Morgan', email: 'alex@example.com', boss: true }, backend: { pull: async () => pulled, tidy: async () => {}, send: async () => {} } as unknown as Backend } as unknown as Host)
}
beforeEach(() => opened())
afterEach(() => stop())

describe('deleting a job', () => {
  it('keeps what suppliers have charged for it, with the scans of it', () => {
    const file = (id: string, x: object) => add('files', { id, job_id: 'j', path: `jobs/j/${id}.jpg`, ...x })
    file('photo', { kind: 'before' })
    file('front', { kind: 'invoice' })
    file('back', { kind: 'invoice' })
    file('moved', { kind: 'invoice' })
    add('bills', { id: 'bill', supplier: 'Wholesaler', job_id: 'j', file_id: 'front', pages: ['back'] })
    // put in on this job, and since moved to another
    add('jobs', { id: 'k', number: 'CP-27-0005' })
    add('bills', { id: 'other', supplier: 'Another', job_id: 'k', file_id: 'moved' })
    deleteJob('j')
    const { all } = useCp.getState()
    expect(all.jobs.j).toBeUndefined()
    expect(all.bills.bill).toMatchObject({ job_id: null, file_id: 'front', pages: ['back'] })
    expect(all.bills.other).toMatchObject({ job_id: 'k', file_id: 'moved' })
    expect(Object.keys(all.files).sort()).toEqual(['back', 'front', 'moved'])
    // they are nobody's but the creator's from then on
    for (const id of ['front', 'back', 'moved']) expect(all.files[id]).toMatchObject({ job_id: null, staff_id: null, hidden: true })
  })
})

describe('an invoice that is put on another job', () => {
  const where = (...ids: string[]) => ids.map((id) => (({ job_id, staff_id, hidden }) => [job_id, staff_id, hidden])(useCp.getState().all.files[id]))
  it('takes its scans along, and nothing else that is on the job, and brings them back with Undo', () => {
    add('jobs', { id: 'k', number: 'CP-27-0005' })
    for (const [id, x] of Object.entries({ front: { kind: 'invoice' }, back: { kind: 'invoice', hidden: true }, photo: { kind: 'before' } } as const)) add('files', { id, job_id: 'j', path: `jobs/j/${id}.jpg`, ...x })
    add('bills', { id: 'b', supplier: 'Wholesaler', job_id: 'j', file_id: 'front', pages: ['back', 'photo'], by_id: 'sam' })
    const undo = change('bills', 'b', { job_id: 'k' })
    expect(where('front', 'back', 'photo')).toEqual([['k', null, false], ['k', null, true], ['j', null, false]])
    undo()
    expect(where('front', 'back')).toEqual([['j', null, false], ['j', null, true]])
    // on no job it is with whoever put it in, who may still have to put it right
    change('bills', 'b', { job_id: null })
    expect(where('front', 'photo')).toEqual([[null, 'sam', false], ['j', null, false]])
    change('bills', 'b', { job_id: 'k' })
    expect(where('front')).toEqual([['k', null, false]])
  })
  it('leaves what the creator put in with the creator alone, on no job', () => {
    add('files', { id: 'own', job_id: 'j', kind: 'invoice', path: 'jobs/j/own.jpg' })
    add('bills', { id: 'b', supplier: 'Wholesaler', job_id: 'j', file_id: 'own' })
    change('bills', 'b', { job_id: null })
    expect(where('own')).toEqual([[null, null, true]])
    change('bills', 'b', { job_id: 'j' })
    expect(where('own')).toEqual([['j', null, false]])
  })
})

describe('deleting what something else goes by', () => {
  const all = () => useCp.getState().all
  it('gives a client and a certificate back to what they are in EProject with Undo, or neither would be kept the same there again', () => {
    add('clients', { id: 'c', name: 'Riverside Dental' })
    add('certs', { id: 'x', kind: 'EICR', job_id: 'j' })
    add('links', { id: 'theirs', kind: 'client', eproject: 'riverside', client_id: 'c' })
    add('links', { id: 'line', kind: 'cert', eproject: 'on-a-project', cert_id: 'x' })
    const undo = [takeOut('clients', all().clients.c), takeOut('certs', all().certs.x)]
    expect([all().clients.c, all().certs.x]).toEqual([undefined, undefined])
    expect([all().links.theirs.client_id, all().links.line.cert_id]).toEqual([null, null])
    undo.forEach((act) => act())
    expect([all().clients.c.name, all().certs.x.kind]).toEqual(['Riverside Dental', 'EICR'])
    expect([all().links.theirs.client_id, all().links.line.cert_id]).toEqual(['c', 'x'])
  })
  it('gives a client back what only the creator can see about them', () => {
    add('clients', { id: 'c', name: 'Riverside Dental' })
    add('client_notes', { id: 'c', notes: 'Pays late' })
    const back = takeOut('clients', all().clients.c)
    expect([all().clients.c, all().client_notes.c]).toEqual([undefined, undefined])
    back()
    expect([all().clients.c.name, all().client_notes.c.notes]).toEqual(['Riverside Dental', 'Pays late'])
    // and nothing is put in for one that has none
    add('clients', { id: 'd', name: 'Mrs Patel' })
    takeOut('clients', all().clients.d)()
    expect(Object.keys(all().client_notes)).toEqual(['c'])
  })
  it('gives a file back to whatever it is the scan or the PDF of', () => {
    add('files', { id: 'f', job_id: 'j', kind: 'certificate', path: 'jobs/j/f.pdf' })
    add('certs', { id: 'x', job_id: 'j', file_id: 'f' })
    add('bills', { id: 'b', job_id: 'j', file_id: 'f' })
    add('costs', { id: 'e', staff_id: 'sam', file_id: 'f' })
    add('quals', { id: 'q', staff_id: 'sam', file_id: 'f' })
    const held = () => [all().certs.x, all().bills.b, all().costs.e, all().quals.q].map((r) => r.file_id)
    const undo = takeOut('files', all().files.f)
    expect(all().files.f).toBeUndefined()
    expect(held()).toEqual([null, null, null, null])
    undo()
    expect(all().files.f.path).toBe('jobs/j/f.pdf')
    expect(held()).toEqual(['f', 'f', 'f', 'f'])
  })
  it('leaves what has been given something else in the meantime with that', () => {
    for (const id of ['f', 'newer']) add('files', { id, job_id: 'j', kind: 'certificate', path: `jobs/j/${id}.pdf` })
    add('certs', { id: 'x', job_id: 'j', file_id: 'f' })
    const undo = takeOut('files', all().files.f)
    set('certs', 'x', { file_id: 'newer' })
    undo()
    expect(all().certs.x.file_id).toBe('newer')
  })
  it('puts materials back on the invoice that they came on', () => {
    add('bills', { id: 'b', supplier: 'Wholesaler', job_id: 'j' })
    add('materials', { id: 'm', job_id: 'j', name: 'Cable', bill_id: 'b' })
    add('materials', { id: 'n', job_id: 'j', name: 'Clips' })
    const undo = takeOut('bills', all().bills.b)
    expect(all().materials.m.bill_id).toBeNull()
    undo()
    expect([all().materials.m.bill_id, all().materials.n.bill_id]).toEqual(['b', null])
  })
  it('lets go of the certificates that go with a job, so that they are not brought back', () => {
    add('certs', { id: 'x', job_id: 'j' })
    add('links', { id: 'line', kind: 'cert', eproject: 'on-a-project', cert_id: 'x' })
    deleteJob('j')
    expect(all().certs.x).toBeUndefined()
    expect(all().links.line).toMatchObject({ eproject: 'on-a-project', cert_id: null })
  })
})

describe('giving a job another status', () => {
  const job = () => useCp.getState().all.jobs.j
  const stands = () => ({ status: job().status, finished_at: job().finished_at, finished_by: job().finished_by, returns: job().returns })
  const booked = () => Object.values(useCp.getState().all.visits).filter((v) => v.job_id === 'j').map(({ id, starts, ends, staff, notes, by_id }) => ({ id, starts, ends, staff, notes, by_id })).sort((a, b) => (a.starts < b.starts ? -1 : 1))
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at('2027-01-20', '09:00')) })
    add('visits', visit('today', at('2027-01-20', '08:00'), at('2027-01-20', '16:30')))
    add('visits', visit('next', at('2027-01-21', '08:00'), at('2027-01-21', '16:30'), { staff: ['sam', 'jo'], notes: 'Keys with next door', by_id: 'boss' }))
    add('visits', visit('last', at('2027-02-04', '08:00'), at('2027-02-04', '12:00'), { by_id: 'boss' }))
  })
  afterEach(() => void vi.useRealTimers())

  it('sends nobody to one that will not go ahead or is not scheduled any more, and puts all of it back', () => {
    for (const was of ['booked', 'going', 'unfinished', 'finished'] as Status[])
      for (const to of ['new', 'cancelled'] as Status[]) {
        if (job().status !== was) set('jobs', 'j', { status: was })
        const [stood, had] = [stands(), booked()]
        expect(had.map((v) => v.id)).toEqual(['night', 'today', 'next', 'last'])
        const { gone, back } = setStatus(job(), to)
        expect([was, to, job().status, gone, booked().map((v) => v.id)]).toEqual([was, to, to, 2, ['night', 'today']])
        back()
        expect([was, to, stands(), booked()]).toEqual([was, to, stood, had])
      }
  })
  it('puts the soonest visit back first, whatever order they were put in, as a customer is given that day again', () => {
    add('visits', visit('later', at('2027-01-29', '08:00'), at('2027-01-29', '16:30')))
    add('visits', visit('sooner', at('2027-01-26', '08:00'), at('2027-01-26', '16:30')))
    const { back } = setStatus(job(), 'cancelled')
    const sent = useCp.getState().queue.length
    back()
    expect(useCp.getState().queue.slice(sent).flatMap((o) => (o.do === 'add' ? [o.key] : []))).toEqual(['next', 'sooner', 'later', 'last'])
  })
  it('leaves the calendar alone otherwise', () => {
    for (const to of ['going', 'finished', 'unfinished'] as Status[]) {
      const { gone } = setStatus(job(), to)
      expect([to, job().status, gone, booked().length]).toEqual([to, to, 0, 4])
    }
  })
})

describe('a job that somebody has been to, and what is still to come of it', () => {
  const stands = () => { const { status, returns } = useCp.getState().all.jobs.j; return [status, returns] }
  const booked = () => Object.values(useCp.getState().all.visits).filter((v) => v.job_id === 'j').map(({ id, starts, ends, staff }) => ({ id, starts, ends, staff }))
  const tomorrow = { job_id: 'j', starts: at('2027-01-21', '08:00'), ends: at('2027-01-21', '16:30'), staff: ['sam'] }
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at('2027-01-20', '09:00')) }))
  afterEach(() => void vi.useRealTimers())

  it('still needs another visit once the one that was put in is taken back', () => {
    set('jobs', 'j', { status: 'unfinished' })
    const [stood, had] = [stands(), booked()]
    const j = useCp.getState().all.jobs.j
    const id = book(tomorrow)
    expect(stands()).toEqual(['booked', 1])
    unbook([id], j)
    expect([stands(), booked()]).toEqual([stood, had])
  })
  it('is scheduled by one for today as well, though its hours have begun, but not by one that is over', () => {
    set('jobs', 'j', { status: 'unfinished' })
    const [stood, had, j] = [stands(), booked(), useCp.getState().all.jobs.j]
    // put in afterwards, for the record
    const before = book({ ...tomorrow, starts: at('2027-01-19', '08:00'), ends: at('2027-01-19', '16:30') })
    expect(stands()).toEqual(['unfinished', 1])
    unbook([before], j)
    const id = book({ ...tomorrow, starts: at('2027-01-20', '08:00'), ends: at('2027-01-20', '16:30') })
    expect(stands()).toEqual(['booked', 1])
    unbook([id], j)
    expect([stands(), booked()]).toEqual([stood, had])
    // the last one, moved to today
    const back = move(useCp.getState().all.visits.night, '2027-01-20', '08:00')
    expect([stands(), timeOf(booked()[0].ends)]).toEqual([['booked', 1], '12:00'])
    back()
    expect([stands(), booked()]).toEqual([stood, had])
    // and words put to one that is over change nothing
    changeVisit(useCp.getState().all.visits.night, { notes: 'Keys with next door' })
    expect(stands()).toEqual(['unfinished', 1])
  })
  it('is to be scheduled again once nothing is to come, and is scheduled after all with Undo', () => {
    set('jobs', 'j', { status: 'unfinished' })
    const ids = [book(tomorrow), book({ ...tomorrow, starts: at('2027-01-22', '08:00'), ends: at('2027-01-22', '16:30') })]
    const [first, second] = ids.map((id) => useCp.getState().all.visits[id])
    expect(stands()).toEqual(['booked', 1])
    removeVisit(first)
    // there is one more to come
    expect(stands()).toEqual(['booked', 1])
    const back = removeVisit(second)
    expect([stands(), booked().map((v) => v.id)]).toEqual([['unfinished', 1], ['night']])
    back()
    expect([stands(), booked().map((v) => v.id)]).toEqual([['booked', 1], ['night', second.id]])
  })
  it('still needs another visit where that was never counted, as for one that was put in from a file', async () => {
    const log = [{ id: 'l', created_at: at('2027-01-19', '11:00'), updated_at: '', job_id: 'j', by_id: 'boss', what: 'status', detail: 'booked', was: 'unfinished', returns: 0 }]
    // with the one before it still in the calendar, and with nothing else in it
    for (const before of [rows.visits, []]) {
      await stop()
      await opened({ ...rows, log, visits: [...before, visit('next', at('2027-01-21', '08:00'), at('2027-01-21', '16:30'))] })
      const back = removeVisit(useCp.getState().all.visits.next)
      expect(stands()).toEqual(['unfinished', 0])
      back()
      expect(stands()).toEqual(['booked', 0])
    }
  })
  it('has never been gone back to when nobody had to', () => {
    set('jobs', 'j', { status: 'booked', returns: 0 })
    const id = book(tomorrow)
    const back = removeVisit(useCp.getState().all.visits[id])
    expect(stands()).toEqual(['new', 0])
    back()
    expect(stands()).toEqual(['booked', 0])
  })
  it('stays in progress when somebody has started on it before the visit is taken back', () => {
    set('jobs', 'j', { status: 'unfinished' })
    const j = useCp.getState().all.jobs.j
    const id = book(tomorrow)
    set('jobs', 'j', { status: 'going' })
    unbook([id], j)
    expect(stands()).toEqual(['going', 1])
  })
  it('stands as it did when the visit that was moved is put back', () => {
    set('jobs', 'j', { status: 'unfinished' })
    const [stood, had] = [stands(), booked()]
    const back = move(useCp.getState().all.visits.night, '2027-01-25')
    expect([stands(), dayOf(booked()[0].starts)]).toEqual([['booked', 1], '2027-01-25'])
    back()
    expect([stands(), booked()]).toEqual([stood, had])
  })
})

describe('whoever a visit is for', () => {
  const on = () => useCp.getState().all.jobs.j.staff
  const night = () => useCp.getState().all.visits.night
  const later = (staff: string[]) => book({ job_id: 'j', starts: at('2027-01-25', '08:00'), ends: at('2027-01-25', '16:30'), staff })
  it('is on the job with it, and off it again with Undo, as they would go on seeing all of it', () => {
    const j = useCp.getState().all.jobs.j
    const id = later(['sam', 'jo'])
    expect(on()).toEqual(['sam', 'jo'])
    unbook([id], j)
    expect(on()).toEqual(['sam'])
    // one that is given to somebody else
    const back = move(night(), '2027-01-25', undefined, ['jo'])
    expect([on(), night().staff]).toEqual([['sam', 'jo'], ['jo']])
    back()
    expect([on(), night().staff]).toEqual([['sam'], ['sam']])
  })
  it('stays on it where they have another visit, or have been to it', () => {
    let j = useCp.getState().all.jobs.j
    const [first, second] = [later(['jo']), later(['jo'])]
    unbook([first], j)
    expect(on()).toEqual(['sam', 'jo'])
    unbook([second], j)
    expect(on()).toEqual(['sam'])
    j = useCp.getState().all.jobs.j
    const third = later(['jo'])
    add('times', { staff_id: 'jo', job_id: 'j', kind: 'job', starts: at('2027-01-20', '08:00'), ends: at('2027-01-20', '09:00') })
    unbook([third], j)
    expect(on()).toEqual(['sam', 'jo'])
  })
  it('is left alone when somebody else is put on it in the meantime', () => {
    const j = useCp.getState().all.jobs.j
    const id = later(['sam'])
    set('jobs', 'j', { staff: ['sam', 'jo'] })
    unbook([id], j)
    expect(on()).toEqual(['sam', 'jo'])
  })
})

describe('the day that something new is meant for', () => {
  afterEach(() => void vi.useRealTimers())
  const on = (day: string, time: string, who = 'sam') => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at(day, time)) })
    return soonest(who)
  }
  it('is today until the hours of today are over, and then the next day that is worked', () => {
    expect([on('2027-01-20', '07:00'), on('2027-01-20', '16:29'), on('2027-01-20', '16:30'), on('2027-01-20', '23:50')]).toEqual(['2027-01-20', '2027-01-20', '2027-01-21', '2027-01-21'])
    // a Friday evening, and the evening before a weekend with a bank holiday after it
    expect([on('2027-01-22', '18:00'), on('2027-04-30', '18:00')]).toEqual(['2027-01-25', '2027-05-04'])
    // the night that the clocks go forward, with Easter Monday after it
    expect(on('2027-03-27', '23:30')).toBe('2027-03-30')
  })
  it('is still today for somebody who works past midnight', () => {
    add('people', { id: 'sam', day_start: '18:00', day_end: '02:00', break_mins: 30, days: [1, 2, 3, 4, 5] })
    expect([on('2027-01-20', '10:00'), on('2027-01-20', '21:00')]).toEqual(['2027-01-20', '2027-01-20'])
  })
})

describe('approving time', () => {
  it('approves all that is finished, and puts each back as it was', () => {
    const undo = agreeAll(Object.values(useCp.getState().all.times))
    expect(['open', 'sent', 'on', 'done'].map((id) => is<Time>('times', id).state)).toEqual(['agreed', 'agreed', 'open', 'agreed'])
    expect(is<Time>('times', 'open')).toMatchObject({ query: '', agreed_by: 'boss' })
    undo()
    expect(['open', 'sent', 'on', 'done'].map((id) => is<Time>('times', id).state)).toEqual(['queried', 'sent', 'open', 'agreed'])
    expect(is<Time>('times', 'open')).toMatchObject({ query: 'Is this right?', agreed_by: null, agreed_at: null })
    expect(is<Time>('times', 'done').agreed_by).toBe('boss')
  })
})

describe('approving time that is being changed', () => {
  it('is of the hours that were read, whatever has been done to them on another device in the meantime', () => {
    const read = { ...is<Time>('times', 'sent') }
    set('times', 'sent', { ends: at('2027-01-05', '20:00'), break_mins: 15 })
    const undo = agreeAll([read])
    expect(is<Time>('times', 'sent')).toMatchObject({ state: 'agreed', starts: read.starts, ends: read.ends, break_mins: read.break_mins })
    undo()
    expect(is<Time>('times', 'sent').state).toBe('sent')
  })
})

describe('somebody’s own time', () => {
  const mine = [
    time('mon', at('2027-01-04', '08:00'), at('2027-01-04', '16:00'), { state: 'open' }),
    time('asked', at('2027-01-05', '08:00'), at('2027-01-05', '16:00'), { state: 'queried', query: 'Which job was this?' }),
    time('before', at('2026-12-31', '08:00'), at('2026-12-31', '16:00'), { state: 'open' }),
    time('on', at('2027-01-08', '08:00'), null, { state: 'open', note: 'Van check' }),
  ]
  const signIn = async (times: Time[]) => {
    stop()
    const pulled = { at: '2026-12-28T00:00:00Z', rows: { ...rows, times }, counts: {} } as unknown as Pulled
    await start({ me: { id: 'sam', name: 'Sam Carter', email: 'sam@example.com', boss: false }, backend: { pull: async () => pulled, tidy: async () => {}, send: async () => {} } as unknown as Backend } as unknown as Host)
  }
  const all = () => Object.values(useCp.getState().all.times)
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at('2027-01-08', '16:05')) })
    await signIn(mine)
  })
  afterEach(() => vi.useRealTimers())
  it('goes in a week at a time, and comes back but for what had been queried', () => {
    const states = () => ['mon', 'asked', 'before', 'on'].map((id) => is<Time>('times', id).state)
    const undo = sendWeek('2027-01-07')
    expect(states()).toEqual(['sent', 'sent', 'open', 'open'])
    // the question has been answered, so it is not still standing there
    expect(is<Time>('times', 'asked').query).toBe('')
    undo()
    expect(states()).toEqual(['open', 'sent', 'open', 'open'])
  })
  it('goes on from when it began if they had not meant to clock out', () => {
    const undo = clockOff({ ends: at('2027-01-08', '16:00'), break_mins: 30, note: 'Finished early' })
    expect(is<Time>('times', 'on')).toMatchObject({ ends: at('2027-01-08', '16:00'), break_mins: 30, note: 'Finished early' })
    undo()
    expect(is<Time>('times', 'on')).toMatchObject({ starts: at('2027-01-08', '08:00'), ends: null, break_mins: 0, note: 'Van check' })
  })
  it('is left alone if they have clocked in to something else since', () => {
    const undo = clockOff({ ends: at('2027-01-08', '16:00') })
    clockOn(null, 'travel')
    undo()
    expect(is<Time>('times', 'on').ends).toBe(at('2027-01-08', '16:00'))
    expect(onNow(all(), 'sam')?.kind).toBe('travel')
  })
  it('goes back to what they were on when they clock in to the wrong job', () => {
    const undo = clockOn('j')
    expect([onNow(all(), 'sam')?.job_id, is<Time>('times', 'on').ends]).toEqual(['j', at('2027-01-08', '16:05')])
    undo()
    expect(all().filter((t) => !t.ends).map((t) => [t.id, t.starts])).toEqual([['on', at('2027-01-08', '08:00')]])
    expect(all()).toHaveLength(mine.length)
  })
  it('is not brought back once they have clocked out of that as well', () => {
    const undo = clockOn('j')
    vi.setSystemTime(Date.parse(at('2027-01-08', '17:00')))
    clockOff()
    undo()
    expect([onNow(all(), 'sam'), is<Time>('times', 'on').ends, all().length]).toEqual([undefined, at('2027-01-08', '16:05'), mine.length + 1])
  })
  it('is put back when it had only just begun, and was dropped for that', async () => {
    await signIn([time('new', at('2027-01-08', '16:05'), null, { state: 'open' })])
    const undo = clockOff()
    expect(all()).toEqual([])
    undo()
    expect(onNow(all(), 'sam')).toMatchObject({ id: 'new', starts: at('2027-01-08', '16:05') })
  })
})

describe('changing something that somebody else is changing', () => {
  const said = () => is<Leave>('leave', 'ill')
  it('leaves what they have done to it alone, and so does Undo', () => {
    const was = said()
    // the form was opened, and a fit note was attached before it was saved
    set('leave', 'ill', { file_id: 'note' })
    const back = change('leave', 'ill', onlyChanged({ kind: 'sick' as const, from_on: '2027-03-01', to_on: '2027-03-09', from_half: false, note: 'Flu', file_id: null }, { ...was, file_id: null }))
    expect(said()).toMatchObject({ to_on: '2027-03-09', note: 'Flu', file_id: 'note' })
    back()
    expect(said()).toMatchObject({ to_on: '2027-03-01', note: '', file_id: 'note' })
  })
  it('sends a start with the finish that was read beside it, however the account writes the moment', () => {
    const was = { starts: '2027-01-18T08:00:00+00:00', ends: '2027-01-18T12:00:00+00:00', break_mins: 30, note: '' }
    const read = { starts: at('2027-01-18', '08:00'), ends: at('2027-01-18', '12:00'), break_mins: 30, note: '' }
    const hours: (keyof typeof read)[] = ['starts', 'ends', 'break_mins']
    expect(onlyChanged({ ...read, note: 'Stock check' }, was, hours)).toEqual({ note: 'Stock check' })
    // moved to the afternoon here, and to the evening elsewhere: half of each would finish before it began
    const later = { ...read, starts: at('2027-01-18', '13:00'), ends: at('2027-01-18', '17:00') }
    expect(onlyChanged(later, was, hours)).toEqual({ starts: later.starts, ends: later.ends, break_mins: 30 })
    expect(onlyChanged({ ...read, break_mins: 0 }, was, hours)).toEqual({ starts: read.starts, ends: read.ends, break_mins: 0 })
  })
  it('leaves somebody clocked out who has clocked out in the meantime', () => {
    const was = is<Time>('times', 'on')
    const ends = at('2027-01-06', '16:00')
    set('times', 'on', { ends })
    change('times', 'on', onlyChanged({ starts: was.starts, ends: null, break_mins: was.break_mins, note: 'Second fix' }, was))
    expect(is<Time>('times', 'on')).toMatchObject({ ends, note: 'Second fix' })
  })
  it('sends nothing when nothing was changed', () => {
    const waiting = () => useCp.getState().queue.length
    const n = waiting()
    change('leave', 'ill', onlyChanged({ kind: 'sick' as const, note: '' }, said()))()
    expect(waiting()).toBe(n)
  })
})

describe('saying yes or no to leave', () => {
  it('settles how many days it is as it is approved, and can be taken back', () => {
    const undo = decideLeave(is<Leave>('leave', 'asked'), true, 'Enjoy it')
    expect(is<Leave>('leave', 'asked')).toMatchObject({ state: 'agreed', days: 3, reply: 'Enjoy it', decided_by: 'boss' })
    undo()
    expect(is<Leave>('leave', 'asked')).toMatchObject({ state: 'asked', days: null, reply: '' })
  })
  it('agrees to the dates that were read, whatever has been done to them on another device in the meantime', () => {
    decideLeave(is<Leave>('leave', 'asked'), true)
    // three days are three days of these: sent without them, they would be put to whatever dates it has by now
    expect(useCp.getState().queue.at(-1)).toMatchObject({ t: 'leave', key: 'asked', row: { state: 'agreed', days: 3, kind: 'holiday', from_on: '2027-01-18', to_on: '2027-01-20', from_half: false, to_half: false } })
  })
  it('says what they are booked for in the meantime, and nothing about the night before that runs into it', () => {
    expect(wayOf(is<Leave>('leave', 'asked')).visits.map((v) => v.id)).toEqual(['night', 'talk'])
    expect(wayOf({ ...is<Leave>('leave', 'asked'), from_on: '2027-01-19' }).visits.map((v) => v.id)).toEqual(['talk'])
  })
})

describe('what somebody was asked to read', () => {
  it('is read once, and not read after all with Undo', () => {
    const read = () => Object.values(useCp.getState().all.seen).map((s) => [s.what, s.staff_id])
    const back = sawIt('paper')
    // pressed again before the page has changed
    const none = sawIt('paper')
    expect(read()).toEqual([['paper', 'boss']])
    none()
    expect(read()).toEqual([['paper', 'boss']])
    back()
    expect(read()).toEqual([])
  })
})

describe('what somebody has left of their holiday', () => {
  afterEach(() => vi.useRealTimers())
  it('goes by today for what has been taken, when it is last year that is looked at', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at('2028-01-10', '09:00')) })
    // Monday to midday on Friday, in February 2027
    expect(balanceOf('sam', '2027-01-01')).toMatchObject({ taken: 4.5, booked: 0, asked: 3 })
    expect(balanceOf('sam')).toMatchObject({ taken: 0, booked: 0, asked: 0 })
  })
})

describe('booking somebody who has something on', () => {
  const why = (from: string, to: string, who = ['sam'], not?: string) => clashes(who, from, to, not).map((c) => `${c.staff} ${c.why}${c.off ? ` (${c.off})` : ''}`)
  it('finds what goes past midnight, and lets one follow straight on from another', () => {
    expect(why(at('2027-01-19', '01:00'), at('2027-01-19', '03:00'))).toEqual(['sam already scheduled on CP-27-0004', 'sam waiting for a leave request to be approved'])
    expect(why(at('2027-01-19', '02:00'), at('2027-01-19', '04:00'))).toEqual(['sam waiting for a leave request to be approved'])
    expect(why(at('2027-01-18', '21:00'), at('2027-01-18', '23:00'), ['sam', 'jo'], 'night')).toEqual(['sam waiting for a leave request to be approved'])
    expect(why(at('2027-01-20', '09:30'), at('2027-01-20', '11:00'))[0]).toBe('sam already scheduled for Toolbox talk')
  })
  it('is not held up by a job that has been cancelled', () => {
    set('jobs', 'j', { status: 'cancelled' })
    expect(why(at('2027-01-19', '01:00'), at('2027-01-19', '03:00'))).toEqual(['sam waiting for a leave request to be approved'])
    expect(wayOf(is('leave', 'asked')).visits.map((v) => v.id)).toEqual(['talk'])
  })
  it('knows a half day from a whole one', () => {
    expect(why(at('2027-02-05', '08:00'), at('2027-02-05', '10:00'))).toEqual(['sam off for half of the day (half)'])
    expect(why(at('2027-02-04', '08:00'), at('2027-02-04', '10:00'))).toEqual(['sam on holiday (whole)'])
    expect(why(at('2027-03-01', '08:00'), at('2027-03-01', '10:00'))).toEqual(['sam off sick (whole)'])
    // the night of the day before they are off is worked before they go
    expect(why(at('2027-01-31', '22:00'), at('2027-02-01', '02:00'))).toEqual([])
  })
})

describe('moving what is booked', () => {
  const said = (v: { starts: string; ends: string }) => [v.starts, v.ends].map((m) => `${dayOf(m)} ${timeOf(m)}`)
  it('keeps its times on another day, and is as long as it was from another time', () => {
    const night = useCp.getState().all.visits.night
    expect(said(movedTo(night, '2027-01-25'))).toEqual(['2027-01-25 22:00', '2027-01-26 02:00'])
    expect(said(movedTo(night, '2027-01-25', '20:30'))).toEqual(['2027-01-25 20:30', '2027-01-26 00:30'])
  })
  it('is still all day after the clocks have changed', () => {
    expect(said(movedTo(visit('all', at('2027-03-22', '00:00'), at('2027-03-23', '23:59'), { all_day: true }), '2027-03-28'))).toEqual(['2027-03-28 00:00', '2027-03-29 23:59'])
  })
})
