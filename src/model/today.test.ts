import { describe, expect, it } from 'vitest'
import { calendarFile } from '../platform/calendar'
import { onlyPaper } from './arrange'
import { bookedDates, bookedWord, daysOf, dayWord } from './dates'
import { noParty } from './party'
import { alsoOn, doneSince, nextStep, putAwayToo, toDo } from './today'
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
  it('has nothing coming due that another job for the same people has done since', () => {
    const was = cert({ id: 'was', status: 'issued', issued: '2021-03-20', due: '2026-03-20', covers: 'Whole installation' })
    const now = (more: Partial<CertLine> = {}) => cert({ id: 'now', status: 'issued', issued: '2026-03-24', due: '2031-03-24', covers: 'Whole installation (9 circuits)', ...more })
    const left = (line: CertLine, more: Partial<ProjectMeta> = {}, first = was) => toDo([job('a', { certs: [first] }), job('b', { certs: [line], ...more })], NONE, T).filter((x) => x.about === 'test').map((x) => x.next.cert)
    expect(left(now())).toEqual([])
    // as it is typed on the certificate, where that is not where the job is
    expect(left(now({ address: '8 Orchard Road, LS1 1AA' }), { siteAddress: '1 High Street', postcode: 'BB2 2BB' })).toEqual([])
    // one for some of the circuits, for more of them put in, at another place, for somebody else, or that says of no next one, has not done it
    for (const [line, more] of [
      [now({ covers: '2 circuits: 7 Garage sockets, 8 Car charger' })],
      [now({ formId: 'eic' })],
      [now({ formId: 'pat' })],
      [now(), { siteAddress: '9 Orchard Road' }],
      [now(), { clientName: 'Rowan Bell' }],
      [now({ due: undefined })],
      [now({ status: 'draft', issued: undefined, due: undefined })],
    ] as [CertLine, Partial<ProjectMeta>?][]) expect(left(line, more), JSON.stringify([line, more])).toEqual(['was'])
    // a monthly test is not the yearly one, and the yearly one does for it
    const lights = (id: string, formId: string, issued: string, due: string) => cert({ id, formId, status: 'issued', issued, due })
    const [year, month] = [lights('year', 'el-periodic', '2025-03-20', '2026-03-20'), lights('month', 'el-monthly', '2026-02-20', '2026-03-20')]
    expect(left(lights('m', 'el-monthly', '2026-03-22', '2026-04-22'), {}, year)).toEqual(['year'])
    expect(left(lights('y', 'el-periodic', '2026-03-22', '2027-03-22'), {}, month)).toEqual([])
    // two of one job are told apart there, where it is known what each of them is for
    expect(doneSince([job('a', { certs: [was, now()] })]).size).toBe(0)
    expect([...doneSince([job('a', { certs: [was] }), job('b', { certs: [now()] })])]).toEqual(['was'])
  })
  it('still has what is due of appliances, a charger or a system, where all that is known of the other job is that it was of that sort', () => {
    const line = (formId: string, issued: string, due: string): CertLine => cert({ id: `${formId} ${issued}`, formId, status: 'issued', issued, due })
    const left = (was: string, now: string) => toDo([job('a', { certs: [line(was, '2025-04-10', '2026-04-10')] }), job('b', { certs: [line(now, '2026-03-20', '2027-03-20')] })], NONE, T).flatMap((x) => (x.about === 'test' ? [x.next.cert] : []))
    // the other floor, the other charger, or one more that was put in: whoever is told that nothing is due forgets the first
    for (const [was, now] of [['pat', 'pat'], ['ev', 'ev'], ['extinguishers', 'extinguishers'], ['other', 'other'], ['fire-service', 'fire-commission'], ['fire-domestic-service', 'fire-domestic'], ['el-periodic', 'el-completion'], ['el-periodic', 'el-small'], ['pv-inspect', 'pv']])
      expect(left(was, now), `${was}, then ${now}`).toEqual([`${was} 2025-04-10`])
    // whoever services or inspects a system goes over all of it, whatever it was put in under
    for (const [was, now] of [['fire-service', 'fire-service'], ['fire-commission', 'fire-service'], ['fire-domestic', 'fire-domestic-service'], ['el-completion', 'el-periodic'], ['el-periodic', 'el-existing'], ['pv', 'pv-inspect'], ['visual', 'visual'], ['visual', 'eicr'], ['eic', 'eicr']])
      expect(left(was, now), `${was}, then ${now}`).toEqual([])
  })
  it('still has what is due at a job with no address, whatever was done since at another that has none either', () => {
    const was = cert({ id: 'was', status: 'issued', issued: '2021-03-20', due: '2026-03-20', covers: 'Whole installation' })
    const now = cert({ id: 'now', status: 'issued', issued: '2026-03-24', due: '2031-03-24', covers: 'Whole installation' })
    for (const at of [{ siteAddress: '' }, { siteAddress: ' - ' }, { siteAddress: '', postcode: 'LS1 1AA' }]) {
      const index = [job('a', { certs: [was], ...at }), job('b', { certs: [now], ...at })]
      expect(doneSince(index).size, JSON.stringify(at)).toBe(0)
      expect(toDo(index, NONE, T).map((x) => x.next.cert)).toEqual(['was'])
    }
  })
  it('has a test that is done every month only in the last week before it, and a yearly one two months before', () => {
    const on = (formId: string, issued: string, due: string) => abouts([job('a', { certs: [cert({ formId, status: 'issued', issued, due })] })])
    expect(on('el-monthly', '2026-03-26', '2026-04-26')).toEqual([])
    expect(on('el-monthly', '2026-03-02', '2026-04-02')).toEqual(['test'])
    expect(on('fire-service', '2025-11-20', '2026-05-20')).toEqual([])
    expect(on('fire-service', '2025-10-20', '2026-04-20')).toEqual(['test'])
    expect(on('el-periodic', '2025-05-20', '2026-05-20')).toEqual(['test'])
    expect(on('el-monthly', '2026-02-20', '2026-03-20')).toEqual(['test'])
  })
  it('says that a test is coming up on the same day as before, where its certificate was amended since', () => {
    const on = (more: Partial<CertLine>) => abouts([job('a', { certs: [cert({ formId: 'el-periodic', status: 'issued', due: '2026-05-20', ...more })] })])
    expect(on({ issued: '2025-05-20' })).toEqual(['test'])
    expect(on({ issued: '2026-03-20', no: 'EL-0004 Rev B', first: '2025-05-20' })).toEqual(['test'])
    // one that was listed before the first day was kept with it
    expect(on({ issued: '2026-03-20', no: 'EL-0004 Rev B' })).toEqual(['test'])
    // one that did go out for the first time on that day is due in two months, and is not said yet
    expect(on({ issued: '2026-03-20' })).toEqual([])
    // nor is the one for this month, which had its spelling put right on the day after
    expect(on({ formId: 'el-monthly', issued: '2026-03-24', due: '2026-04-23', no: 'EM-0009 Rev B', first: '2026-03-23' })).toEqual([])
    expect(on({ formId: 'el-monthly', issued: '2026-03-23', due: '2026-04-23', no: 'EM-0009 Rev B' })).toEqual([])
    // and what was amended is still the yearly one that does for the one before it
    const [was, now] = [cert({ id: 'was', formId: 'el-periodic', status: 'issued', issued: '2024-05-20', due: '2025-05-20' }), cert({ id: 'now', formId: 'el-periodic', status: 'issued', no: 'EL-0004 Rev B', issued: '2026-03-20', first: '2025-05-19', due: '2026-05-19' })]
    expect([...doneSince([job('a', { certs: [was] }), job('b', { certs: [now] })])]).toEqual(['was'])
    // as it is where the one before it is put right after that
    expect([...doneSince([job('a', { certs: [{ ...was, no: 'EL-0002 Rev B', issued: '2026-03-25', first: '2024-05-20' }] }), job('b', { certs: [now] })])]).toEqual(['was'])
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

describe('the jobs on a build', () => {
  const on = (jobs: ProjectMeta['jobs'], more: Partial<ProjectMeta> = {}) => toDo([job('a', { name: 'The mill', jobs, ...more })], NONE, T).filter((x) => x.about === 'job')
  it('are there when they are urgent, or wanted within the week, and say which build they are on', () => {
    const rows = on([
      { id: '1', name: 'Loft sockets', due: '2026-03-27', who: 'Jo' },
      { id: '2', name: 'No lights', urgent: true },
      { id: '3', name: 'Some day' },
      { id: '4', name: 'Next month', due: '2026-04-20' },
      { id: '5', name: 'Late one', due: '2026-03-20' },
    ])
    expect(rows.map((x) => x.title)).toEqual(['No lights', 'Late one', 'Loft sockets'])
    expect(rows.every((x) => x.say.startsWith('The mill · '))).toBe(true)
    expect(rows.map((x) => x.tone)).toEqual(['bad', 'bad', undefined])
    expect(rows[2].say).toBe('The mill · Wanted tomorrow · Jo')
    expect(rows[0].next).toMatchObject({ does: 'job', job: '2' })
  })
  it('are not there for one that is only to be looked at', () => {
    expect(on([{ id: '1', name: 'Loft sockets', urgent: true }], { sharedBy: 'Somebody' })).toEqual([])
  })
})
