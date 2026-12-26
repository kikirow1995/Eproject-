import { describe, expect, it } from 'vitest'
import { amount, periodOf, nextPeriod, resultFor, paidBy, worth } from './bonus'
import { CHOICES, choicesOf } from './choices'
import { bankHolidays, easter } from './holidays'
import { expected, lookAt, weekFor, worked } from './hours'
import { inTurn, jobMatches, mapTo, matches, midway, nextNumber, placeOf, toPick, whatsappTo } from './jobs'
import { balance, daysIll, half, holidayLeft, leaveYear, needsFitNote, workingDays } from './leave'
import { penceOf, pounds, poundsShort } from './money'
import type { Bonus, Client, Job, Leave, Person, Settings, Time, Visit } from './types'
import { addMonths, ago, at, between, daysBetween, monday, monthOf, near, range, saying, span, weekday } from './when'

const person = (x: Partial<Person> = {}): Person => ({ id: 'a', created_at: '', updated_at: '', email: '', started_on: null, left_on: null, days: [1, 2, 3, 4, 5], day_start: '08:00', day_end: '16:30', break_mins: 30, leave_days: 28, leave_extra: {}, address: '', postcode: '', kin_name: '', kin_phone: '', kin_is: '', sizes: {}, ...x })
const leave = (from_on: string, to_on: string, x: Partial<Leave> = {}): Leave => ({ id: from_on, created_at: '', updated_at: '', staff_id: 'a', kind: 'holiday', from_on, to_on, from_half: false, to_half: false, days: null, note: '', state: 'agreed', reply: '', decided_by: null, decided_at: null, file_id: null, ...x })
const time = (starts: string, ends: string | null, x: Partial<Time> = {}): Time => ({ id: starts, created_at: '', updated_at: '', staff_id: 'a', job_id: null, kind: 'job', starts, ends, break_mins: 0, outcome: null, note: '', state: 'open', query: '', agreed_by: null, agreed_at: null, ...x })

describe('days', () => {
  it('adds and takes away across the clocks changing', () => {
    expect(range('2027-03-27', '2027-03-30')).toEqual(['2027-03-27', '2027-03-28', '2027-03-29', '2027-03-30'])
    expect(daysBetween('2027-03-01', '2027-04-01')).toBe(31)
    expect(daysBetween('2027-10-30', '2027-11-01')).toBe(2)
  })
  it('keeps inside the month', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2027-03-31', -1)).toBe('2027-02-28')
    expect(addMonths('2027-11-30', 3)).toBe('2028-02-29')
  })
  it('says a day in a sentence', () => {
    expect(['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-05', '2027-03-20'].map((d) => saying(d, '2027-03-02'))).toEqual(['yesterday', 'today', 'tomorrow', near('2027-03-05', '2027-03-02'), near('2027-03-20', '2027-03-02')])
  })
  it('starts the week on a Monday', () => {
    expect(weekday('2027-01-03')).toBe(7)
    expect(monday('2027-01-03')).toBe('2026-12-28')
    const m = monthOf('2027-02-10')
    expect(m[0][0]).toBe('2027-02-01')
    expect(m.length).toBe(4)
    expect(monthOf('2027-01-10').at(-1)!.at(-1)).toBe('2027-01-31')
  })
  it('says them as somebody would', () => {
    expect(near('2027-01-05', '2027-01-05')).toBe('Today')
    expect(near('2027-01-06', '2027-01-05')).toBe('Tomorrow')
    expect(near('2027-01-08', '2027-01-05')).toBe('Friday')
    expect(near('2027-02-05', '2027-01-05')).toBe('Fri 5 Feb')
    expect(near('2028-02-05', '2027-01-05')).toBe('5 Feb 2028')
    expect(between('2027-01-05', '2027-01-09')).toBe('5 to 9 Jan')
    expect(between('2026-12-28', '2027-01-03')).toBe('28 Dec to 3 Jan')
    expect(span(7.5)).toBe('7 h 30')
    expect(span(0.75)).toBe('45 min')
    expect(span(8)).toBe('8 h')
    expect(ago(new Date(Date.now() - 5 * 60000).toISOString())).toBe('5 min ago')
  })
})

describe('bank holidays', () => {
  it('finds Easter', () => {
    expect([2024, 2025, 2026, 2027, 2028, 2035].map(easter)).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16', '2035-03-25'])
  })
  const on = (y: number, where?: 'england' | 'scotland' | 'ireland') => bankHolidays(y, where).map((x) => x.on)
  it('has the ones there were in England and Wales', () => {
    expect(on(2026)).toEqual(['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28'])
    expect(on(2025)).toEqual(['2025-01-01', '2025-04-18', '2025-04-21', '2025-05-05', '2025-05-26', '2025-08-25', '2025-12-25', '2025-12-26'])
  })
  it('moves the ones at a weekend on to working days of their own', () => {
    expect(on(2027).slice(-2)).toEqual(['2027-12-27', '2027-12-28'])
    expect(on(2022).slice(-2)).toEqual(['2022-12-26', '2022-12-27'])
    expect(on(2028)[0]).toBe('2028-01-03')
    expect(on(2028, 'scotland').slice(0, 2)).toEqual(['2028-01-03', '2028-01-04'])
  })
  it('knows Scotland and Northern Ireland have others', () => {
    expect(on(2027, 'scotland')).not.toContain('2027-03-29')
    expect(on(2027, 'scotland')).toContain('2027-08-02')
    expect(on(2027, 'ireland')).toContain('2027-07-12')
  })
})

describe('leave', () => {
  const p = person()
  it('counts working days only', () => {
    expect(workingDays(leave('2027-01-04', '2027-01-10'), p, CHOICES)).toBe(5)
    expect(workingDays(leave('2027-03-22', '2027-03-29'), p, CHOICES)).toBe(4)
    expect(workingDays(leave('2027-01-04', '2027-01-10'), person({ days: [1, 2, 3] }), CHOICES)).toBe(3)
    expect(workingDays(leave('2027-01-09', '2027-01-10'), p, CHOICES)).toBe(0)
  })
  it('knows about half days', () => {
    expect(workingDays(leave('2027-01-04', '2027-01-04', { from_half: true }), p, CHOICES)).toBe(0.5)
    expect(workingDays(leave('2027-01-04', '2027-01-04', { from_half: true, to_half: true }), p, CHOICES)).toBe(0.5)
    expect(workingDays(leave('2027-01-04', '2027-01-06', { from_half: true, to_half: true }), p, CHOICES)).toBe(2)
    expect(half(2.5)).toBe('2½')
    expect(half(0.5)).toBe('½')
  })
  it('knows which leave year it is', () => {
    expect(leaveYear('2027-06-01', '01-01')).toMatchObject({ from: '2027-01-01', to: '2027-12-31', key: '2027', name: '2027' })
    expect(leaveYear('2027-02-01', '04-01')).toMatchObject({ from: '2026-04-01', to: '2027-03-31', key: '2026', name: '2026/27' })
  })
  it('adds up what is left', () => {
    const b = balance(p, [leave('2027-01-04', '2027-01-08'), leave('2027-06-07', '2027-06-11'), leave('2027-07-05', '2027-07-06', { state: 'asked' }), leave('2027-02-01', '2027-02-05', { kind: 'sick' }), leave('2027-08-02', '2027-08-06', { state: 'declined' })], CHOICES, '2027-05-10')
    expect(b).toMatchObject({ whole: 28, banks: 8, taken: 5, booked: 5, asked: 2, left: 10 })
  })
  it('splits what is being taken now, and what goes over the end of the year', () => {
    expect(balance(p, [leave('2027-06-07', '2027-06-11')], CHOICES, '2027-06-09')).toMatchObject({ taken: 3, booked: 2 })
    expect(balance(p, [leave('2027-12-29', '2028-01-07', { days: 7 })], CHOICES, '2027-06-09').booked).toBe(3)
  })
  it('keeps to what was agreed when somebody changes their hours', () => {
    expect(balance(person({ days: [1, 2] }), [leave('2027-01-04', '2027-01-08', { days: 5 })], CHOICES, '2027-05-10').taken).toBe(5)
  })
  it('gives somebody who starts in July about half of it', () => {
    // on Christmas Eve, with one day earned and more bank holidays than that still to come: nothing is owed for them
    const late = balance(person({ started_on: '2027-12-24' }), [], CHOICES, '2027-12-24')
    expect([late.whole, late.banks, late.left]).toEqual([1, 1, 0])
    const b = balance(person({ started_on: '2027-07-01' }), [], CHOICES, '2027-08-01')
    expect(b.whole).toBe(14.5)
    expect(b.banks).toBe(3)
  })
  it('carries over what the creator says', () => {
    expect(balance(person({ leave_extra: { '2027': 3 } }), [], CHOICES, '2027-05-10').whole).toBe(31)
  })
  it('says what is left, whichever way it has gone', () => {
    expect([12.5, 1, 0, -1.5].map(holidayLeft)).toEqual(['12½ days of holiday remaining', '1 day of holiday remaining', 'No holiday remaining', '1½ days over holiday allowance'])
  })
  it('asks for a fit note after seven days in a row', () => {
    const s = leave('2027-01-04', '2027-01-10', { kind: 'sick' })
    expect(daysIll(s)).toBe(7)
    expect(needsFitNote(s)).toBe(false)
    expect(needsFitNote({ ...s, to_on: '2027-01-11' })).toBe(true)
    expect(needsFitNote({ ...s, to_on: '2027-01-11', file_id: 'x' })).toBe(false)
  })
})

describe('hours', () => {
  it('takes the break off', () => {
    expect(worked(time(at('2027-01-04', '08:00'), at('2027-01-04', '16:30'), { break_mins: 30 }))).toBe(8)
    expect(expected(person())).toBe(40)
  })
  it('puts a week together', () => {
    const all = [time(at('2027-01-04', '08:00'), at('2027-01-04', '16:00'), { state: 'agreed' }), time(at('2027-01-06', '08:00'), at('2027-01-06', '12:00'), { state: 'sent' }), time(at('2027-01-11', '08:00'), at('2027-01-11', '12:00'))]
    const w = weekFor(all, 'a', '2027-01-08')
    expect(w.hours).toBe(12)
    expect(w.state).toBe('sent')
    expect(w.days[2].hours).toBe(4)
    expect(weekFor(all, 'b', '2027-01-08').state).toBe('none')
  })
  it('says what wants a second look', () => {
    const w = weekFor([time(at('2027-01-04', '06:00'), at('2027-01-04', '19:00')), time(at('2027-01-04', '18:00'), at('2027-01-04', '20:00')), time(at('2027-01-09', '08:00'), at('2027-01-09', '10:00'))], 'a', '2027-01-08')
    expect(lookAt(w, person())).toEqual(['Monday: overlapping entries', 'Monday: over 12 hours', 'Saturday: outside normal working days'])
  })
})

describe('bonuses', () => {
  const none = { targets: [], counts: [], answers: [], ticks: [] }
  const b = (x: Partial<Bonus>): Bonus => ({ id: 'b', created_at: '', updated_at: '', name: 'Jobs', metric: 'jobs', period: 'month', who: 'each', staff: [], steps: [{ at: 20, pence: 17500 }, { at: 12, pence: 5000 }, { at: 16, pence: 10000 }], pays: 'top', per_pence: 0, paid_by: 'wages', paid_how: '', unit: '', at_least: 0, note: '', icon: '', active: true, sort: 0, checks: [], ...x })
  it('pays the highest step reached', () => {
    expect([0, 11, 12, 15.9, 16, 40].map((v) => worth(b({}), b({}).steps, v).pence)).toEqual([0, 0, 5000, 5000, 10000, 17500])
    expect(worth(b({}), b({}).steps, 14)).toMatchObject({ step: 0, toGo: 2, next: { at: 16 } })
    expect(worth(b({}), b({}).steps, 25).next).toBeUndefined()
  })
  it('or all of them, or so much each', () => {
    expect(worth(b({ pays: 'sum' }), b({}).steps, 17).pence).toBe(15000)
    expect(worth(b({ pays: 'per', per_pence: 1500 }), [{ at: 1, pence: 1500 }], 3).pence).toBe(4500)
    expect(worth(b({ pays: 'per', per_pence: 1500 }), [{ at: 1, pence: 1500 }], 0).pence).toBe(0)
  })
  it('says how it is paid', () => {
    expect(paidBy({ paid_by: 'wages', paid_how: '' })).toBe('With wages')
    expect(paidBy({ paid_by: 'voucher', paid_how: 'Screwfix' })).toBe('Voucher, Screwfix')
    expect(paidBy({ paid_by: 'other', paid_how: 'Meal for two' })).toBe('Meal for two')
    expect(paidBy({ paid_by: 'other', paid_how: '' })).toBe('Other')
  })
  it('waits for enough jobs before a percentage counts', () => {
    const s = [{ at: 90, pence: 100 }]
    expect(worth(b({ metric: 'first_time', at_least: 5 }), s, 100, 2)).toMatchObject({ pence: 0, tooFew: true })
    expect(worth(b({ metric: 'first_time', at_least: 5 }), s, 100, 5).pence).toBe(100)
    expect(worth(b({ metric: 'first_time' }), [{ at: 0, pence: 100 }], 0, 0).pence).toBe(0)
  })
  it('uses somebody’s own targets, and what was counted by hand', () => {
    const p = periodOf('month', '2027-01-10')
    const m = [{ staff_id: 'a', metric: 'jobs' as const, value: 8, of: 8 }, { staff_id: null, metric: 'jobs' as const, value: 30, of: 30 }]
    const own = [{ id: 't', created_at: '', updated_at: '', bonus_id: 'b', staff_id: 'a', steps: [{ at: 8, pence: 700 }] }]
    const count = { id: 'c', created_at: '', updated_at: '', bonus_id: 'b', staff_id: 'a', on_day: '2027-01-31', value: 4, note: '' }
    expect(resultFor(b({}), 'a', m, { ...none, targets: own }, p).pence).toBe(700)
    expect(resultFor(b({}), 'a', m, { ...none, targets: [], counts: [count] }, p)).toMatchObject({ value: 12, pence: 5000 })
    expect(resultFor(b({}), 'a', m, { ...none, counts: [{ ...count, on_day: '2027-02-01' }] }, p).value).toBe(8)
    expect(resultFor(b({ who: 'team' }), 'a', m, { ...none, targets: own, counts: [] }, p)).toMatchObject({ value: 30, pence: 17500 })
  })
  it('knows its periods', () => {
    expect(periodOf('quarter', '2027-05-10')).toEqual({ from: '2027-04-01', to: '2027-06-30', name: 'April to June 2027' })
    expect(nextPeriod('month', periodOf('month', '2027-01-10'), -1)).toMatchObject({ from: '2026-12-01', to: '2026-12-31' })
    expect(nextPeriod('week', periodOf('week', '2027-01-10'), 1).from).toBe('2027-01-11')
  })
  it('says how much', () => {
    expect(amount(b({}), 1)).toBe('1 job')
    expect(amount(b({ metric: 'value' }), 12400.4)).toBe('£12,400')
    expect(amount(b({ metric: 'on_time' }), 92.3)).toBe('92%')
    expect(amount(b({ metric: 'count', unit: 'toolbox talks' }), 3)).toBe('3 toolbox talks')
  })
})

describe('jobs', () => {
  const s = { job_prefix: 'CP-', job_year: true, job_digits: 4, job_next: 142, job_restart: true, job_counted: 2027, data: {} } as Settings
  const c = { name: 'Mrs Patel', contact: '', phone: '07700 900123', phone2: '', email: 'p@example.com', address: '4 Elm Road\nLeeds', postcode: 'LS1 4AB' } as Client
  const j = { number: 'CP-27-0142', title: 'New consumer unit', kind: 'Consumer unit', site: '', address: '', postcode: '', contact: '', contact_phone: '' } as Job
  it('shows the number that comes next', () => {
    expect(nextNumber(s, 2027)).toBe('CP-27-0142')
    expect(nextNumber(s, 2028)).toBe('CP-28-0001')
    expect(nextNumber({ ...s, job_restart: false }, 2028)).toBe('CP-28-0142')
    expect(nextNumber({ ...s, job_year: false, job_prefix: '', job_digits: 3 }, 2028)).toBe('142')
  })
  it('finds one by anything on it', () => {
    for (const q of ['142', 'cp27', 'patel board'.split(' ')[0], 'elm leeds', 'ls1', 'consumer patel', '900123', 'CP-27-0142']) expect(jobMatches(q, j, c), q).toBe(true)
    expect(jobMatches('jones', j, c)).toBe(false)
    expect(matches('oneills', 'O’Neill’s')).toBe(true)
  })
  it('knows where to go', () => {
    expect(placeOf(j, c)).toMatchObject({ postcode: 'LS1 4AB', contact: 'Mrs Patel', phone: '07700 900123', own: false })
    expect(placeOf({ ...j, address: 'Unit 3', postcode: 'LS9 1AA', contact: 'Dave' }, c)).toMatchObject({ address: 'Unit 3', contact: 'Dave', own: true })
    expect(mapTo(placeOf(j, c))).toContain(encodeURIComponent('4 Elm Road, Leeds, LS1 4AB'))
    expect(whatsappTo('07700 900123')).toBe('https://wa.me/447700900123')
    expect(whatsappTo('+44 7700 900123')).toBe('https://wa.me/447700900123')
  })
  it('fills in whatever has not been chosen', () => {
    expect(choicesOf({ ...s, data: { mile_pence: 50, leave: { days: 25 } as never } })).toMatchObject({ mile_pence: 50, leave: { days: 25, starts: '01-01' }, day: { start: '08:00' } })
  })
  it('puts them in the order they are to be done', () => {
    const j = (id: string, x: Partial<Job> = {}) => ({ id, status: 'booked', urgent: false, created_at: id, ...x }) as Job
    const v = (job_id: string, day: string) => ({ job_id, starts: `${day}T08:00:00.000Z`, ends: `${day}T16:00:00.000Z` }) as Visit
    const visits = [v('a', '2027-03-09'), v('b', '2027-03-04'), v('b', '2027-03-20'), v('c', '2027-02-01'), v('d', '2027-03-30'), v('e', '2027-03-28')]
    const jobs = [j('a'), j('b'), j('c'), j('d', { urgent: true }), j('e', { status: 'going' }), j('f', { status: 'new' })]
    // c was booked for a day that has gone, so nobody is booked for it now
    expect(jobs.sort(inTurn(visits, '2027-03-02T09:00:00.000Z')).map((x) => x.id).join('')).toBe('edbafc')
  })
  it('can always be picked if it is picked already, however old it is', () => {
    const jobs = Array.from({ length: 300 }, (_, i) => ({ id: `j${i}`, number: `${i}`, title: '', status: 'closed', created_at: String(i).padStart(3, '0') }) as Job)
    expect(toPick(jobs, '').length).toBe(200)
    expect(toPick(jobs, 'j299').length).toBe(200)
    expect(toPick(jobs, 'j0')[0][0]).toBe('j0')
    expect(toPick([...jobs, { ...jobs[0], id: 'gone', status: 'cancelled' }], '').some(([id]) => id === 'gone')).toBe(false)
  })
  it('puts a title in a sentence without spoiling it', () => {
    expect(['New consumer unit', 'EV charger, 7 kW', 'EICR at flat 2', '3 sockets', ''].map(midway)).toEqual(['new consumer unit', 'EV charger, 7 kW', 'EICR at flat 2', '3 sockets', ''])
  })
})

describe('money', () => {
  it('says it, and reads it', () => {
    expect([0, 1250, 124000, -500, 123456789].map(pounds)).toEqual(['£0', '£12.50', '£1,240', '−£5', '£1,234,567.89'])
    expect([124000, 1240000, 12400000].map(poundsShort)).toEqual(['£1,240', '£12.4k', '£124k'])
    expect(['£1,240', '12.5', '.99', '', 'ten', '1.234'].map(penceOf)).toEqual([124000, 1250, 99, null, undefined, undefined])
  })
})
