import { describe, expect, it } from 'vitest'
import { calendarFile } from '../platform/calendar'
import { onlyPaper } from './arrange'
import { bookedDates, bookedWord, daysOf, dayWord } from './dates'
import { noParty } from './party'
import { alsoOn, nextStep, putAwayToo, toDo } from './today'
import type { CertLine, Filing, PaperLine, ProjectMeta } from './types'

// a Thursday
const T = '2026-03-26'
const NONE: Filing = { folders: {}, jobs: {} }
const job = (id: string, more: Partial<ProjectMeta> = {}): ProjectMeta => ({ id, name: `Job ${id}`, ref: '', siteAddress: '8 Orchard Road', clientName: 'Pat Lowe', client: { ...noParty(), name: 'Pat Lowe', phone: '01632 960001' }, updated: '2026-03-20', counts: { buildings: 1, circuits: 4, points: 20, certificates: 0 }, ...more })
const quote = (more: Partial<PaperLine> = {}): PaperLine => ({ id: 'q', title: '', no: 'Q0012', date: '2026-03-01', until: '2026-04-20', total: 1200, step: 'draft', ...more })
const bill = (more: Partial<NonNullable<PaperLine['invoice']>> = {}, line: Partial<PaperLine> = {}): PaperLine => quote({ step: 'accepted', invoice: { no: 'INV0007', date: '2026-02-01', due: '2026-03-20', step: 'sent', paid: 200, ...more }, ...line })
const cert = (more: Partial<CertLine> = {}): CertLine => ({ id: 'c', formId: 'eicr', no: 'EICR-0004', status: 'draft', updated: '2026-03-20', ...more })
const abouts = (index: ProjectMeta[], f = NONE, putBy?: string[]) => toDo(index, f, T, putBy).map((x) => x.about)

describe('the days a job is booked in for', () => {
  it('miss out a weekend in the middle, but not one it starts in', () => {
    expect(daysOf({ day: '2026-03-26', days: 4 })).toEqual(['2026-03-26', '2026-03-27', '2026-03-30', '2026-03-31'])
    expect(daysOf({ day: '2026-03-28', days: 3 })).toEqual(['2026-03-28', '2026-03-29', '2026-03-30'])
    expect(daysOf({ day: '2026-03-26' })).toEqual(['2026-03-26'])
  })
  it('are said as they would be', () => {
    expect([dayWord(T, T), dayWord('2026-03-27', T), dayWord('2026-03-25', T), dayWord('2026-04-02', T), dayWord('2027-04-02', T)]).toEqual(['today', 'tomorrow', 'yesterday', 'Thu 2 Apr', 'Fri, 2 Apr 2027'])
    expect(bookedWord({ day: '2026-04-02', days: 3 }, T)).toBe('Thu 2 Apr, for 3 days')
  })
  it('go in a calendar, one for each day', () => {
    const events = bookedDates(job('a', { booked: { day: '2026-03-27', days: 2 } }))
    expect(events.map((e) => [e.date, e.title])).toEqual([
      ['2026-03-27', 'Job a, day 1 of 2'],
      ['2026-03-30', 'Job a, day 2 of 2'],
    ])
    expect(calendarFile(events).match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(bookedDates(job('b'))).toEqual([])
  })
  it('say what else is on them', () => {
    const index = [job('a', { booked: { day: '2026-03-27', days: 2 } }), job('b', { booked: { day: '2026-03-30' } }), job('c', { booked: { day: '2026-03-30' }, status: 'paid' }), job('d')]
    expect(alsoOn(index, 'd', '2026-03-30').map((m) => m.id)).toEqual(['a', 'b'])
  })
})

describe('the next thing to do on a job', () => {
  const step = (more: Partial<ProjectMeta>) => nextStep(job('a', more), T)?.label
  it('follows where it has got to', () => {
    expect(step({})).toBeUndefined()
    expect(step({ status: 'booked' })).toBe('Book it in')
    expect(step({ papers: [quote({ step: 'accepted' })] })).toBe('Book it in')
    expect(step({ status: 'booked', booked: { day: '2026-04-02' } })).toBeUndefined()
    expect(step({ status: 'booked', booked: { day: T } })).toBe('Log today')
    expect(step({ status: 'on' })).toBe('Log today')
    expect(step({ status: 'on', logged: T })).toBeUndefined()
    expect(step({ status: 'finished' })).toBe('Certificate')
    expect(step({ status: 'finished', certs: [cert()] })).toBe('Finish the certificate')
    expect(step({ status: 'finished', certs: [cert({ status: 'issued' })] })).toBe('Invoice')
    expect(step({ status: 'finished', counts: { buildings: 1, circuits: 0, points: 0, certificates: 0 } })).toBe('Invoice')
    expect(step({ status: 'finished', certs: [cert({ status: 'issued' })], papers: [bill({ step: 'draft' })] })).toBe('Send the invoice')
    expect(step({ status: 'invoiced', papers: [bill({ due: '2026-04-20' })] })).toBeUndefined()
    expect(step({ status: 'invoiced', papers: [bill()] })).toBe('Remind them')
    expect(step({ status: 'invoiced', papers: [bill({ asked: '2026-03-24' })] })).toBeUndefined()
    expect(step({ status: 'paid' })).toBe('Archive it')
    expect(step({ status: 'paid', papers: [bill()] })).toBe('Archive it')
  })
  it('is only for one’s own jobs', () => {
    expect(nextStep(job('a', { status: 'paid', sharedBy: 'Carter Electrical' }), T)).toBeUndefined()
    expect(nextStep(job('a', { status: 'paid', from: { firm: 'f', id: 'x', name: 'Another' } }), T)).toBeUndefined()
  })
})

describe('what there is to do', () => {
  it('has what is booked in for today first, and says which day of it', () => {
    const [x] = toDo([job('z', { todo: [{ id: 'n', due: '2026-03-01', text: 'Ring the DNO' }] }), job('a', { booked: { day: '2026-03-25', days: 3 } })], NONE, T)
    expect(x).toMatchObject({ about: 'booked', title: 'Job a', say: 'Day 2 of 3 · Pat Lowe · 8 Orchard Road', next: { does: 'log' } })
  })
  it('has the coming week, and a day that went by with nothing done', () => {
    expect(abouts([job('a', { booked: { day: '2026-03-31' } }), job('b', { booked: { day: '2026-04-20' } }), job('c', { booked: { day: '2026-03-18' }, status: 'booked' })])).toEqual(['missed', 'week'])
    // it was started after all
    expect(abouts([job('c', { booked: { day: '2026-03-18' }, status: 'booked', logged: '2026-03-18' })])).toEqual([])
    expect(toDo([job('a', { booked: { day: '2026-03-31', days: 2 } })], NONE, T)[0].say).toBe('Tue 31 Mar, for 2 days · Pat Lowe · 8 Orchard Road')
  })
  it('has money that is late until they have been reminded, and again a week after that', () => {
    expect(toDo([job('a', { papers: [bill()] })], NONE, T)[0]).toMatchObject({ about: 'late', title: 'Pat Lowe owes £1,000.00', say: 'Invoice INV0007 · Job a · was due Fri 20 Mar', next: { does: 'remind', paper: { id: 'q', kind: 'invoice' } } })
    expect(abouts([job('a', { papers: [bill({ asked: '2026-03-22' })] })])).toEqual([])
    expect(abouts([job('a', { papers: [bill({ asked: '2026-03-10' })] })])).toEqual(['late'])
  })
  it('has a yes until a day is put to it, and a quote that has had no answer for a week', () => {
    expect(abouts([job('a', { status: 'booked', papers: [quote({ step: 'accepted', answer: '2026-03-25' })] })])).toEqual(['yes'])
    expect(abouts([job('a', { status: 'booked', booked: { day: '2026-04-20' }, papers: [quote({ step: 'accepted' })] })])).toEqual([])
    expect(abouts([job('a', { papers: [quote({ step: 'sent', sent: '2026-03-22' })] })])).toEqual([])
    expect(abouts([job('a', { papers: [quote({ step: 'sent', sent: '2026-03-12' })] })])).toEqual(['quote'])
    expect(abouts([job('a', { papers: [quote({ step: 'sent', sent: '2026-03-12', asked: '2026-03-25' })] })])).toEqual([])
    expect(toDo([job('a', { papers: [quote({ step: 'sent', sent: '2026-02-12', until: '2026-03-14' })] })], NONE, T)[0].say).toContain('stood until Sat 14 Mar')
  })
  it('has tests coming due, on jobs put in the archive too', () => {
    const f: Filing = { folders: {}, jobs: { a: { away: true, at: T } } }
    const a = job('a', { certs: [cert({ status: 'issued', due: '2026-04-20' }), cert({ id: 'd' })], todo: [{ id: 'n', due: T, text: 'x' }] })
    expect(abouts([a], f)).toEqual(['test'])
    expect(toDo([a], f, T)[0].next.does).toBe('tell')
    expect(toDo([{ ...a, client: noParty() }], f, T)[0].next.does).toBe('cert')
    expect(abouts([job('a', { certs: [cert({ status: 'issued', due: '2027-04-20' })] })])).toEqual([])
  })
  it('has a finished job with no invoice only for somebody who makes them here', () => {
    expect(abouts([job('a', { status: 'finished' })])).toEqual([])
    expect(abouts([job('a', { status: 'finished' }), job('b', { papers: [bill({ step: 'paid' })] })])).toEqual(['bill'])
    expect(abouts([job('b', { status: 'paid', papers: [bill()] })])).toEqual([])
  })
  it('never shows again what has been put away, but does show something new about it', () => {
    const a = job('a', { todo: [{ id: 'n', due: T, text: 'Ring the DNO' }] })
    const [x] = toDo([a], NONE, T)
    const putBy = putAwayToo(undefined, x.key)
    expect(toDo([a], NONE, T, putBy)).toEqual([])
    expect(toDo([{ ...a, todo: [{ id: 'n', due: '2026-03-27', text: 'Ring the DNO' }] }], NONE, T, putBy)).toHaveLength(1)
  })
  it('says a thing once where a job has been kept in two versions', () => {
    const one = { certs: [cert()], todo: [{ id: 'n', due: T, text: 'Ring the DNO' }] }
    expect(abouts([job('a', one), job('b', { ...one, name: 'Job a (second version)' })])).toEqual(['note', 'draft'])
  })
  it('shows a few of each before many of one', () => {
    const notes = Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, due: '2026-03-01', text: `Note ${i}` }))
    expect(abouts([job('a', { todo: notes }), job('b', { certs: [cert()] })]).slice(0, 4)).toEqual(['note', 'note', 'draft', 'note'])
  })
  it('leaves out copies from others', () => expect(abouts([job('a', { sharedBy: 'Carter Electrical', booked: { day: T } })])).toEqual([]))
})

it('counts a quote with no job as a job once they have said yes', () => {
  const bare = (more: Partial<ProjectMeta>) => onlyPaper(job('a', { only: 'paper', counts: { buildings: 1, circuits: 0, points: 0, certificates: 0 }, ...more }))
  expect(bare({ papers: [quote({ step: 'sent' })] })).toBe(true)
  expect(bare({ papers: [quote({ step: 'accepted' })] })).toBe(false)
  expect(bare({ papers: [bill({}, { direct: true })] })).toBe(true)
  expect(bare({ booked: { day: T } })).toBe(false)
})
