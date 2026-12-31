import { describe, expect, it } from 'vitest'
import { amount, periodOf, nextPeriod, resultFor, paidBy, worth } from './bonus'
import { CHOICES, choicesOf } from './choices'
import { bankHolidays, closures, daysOfWork, easter, ofClosure } from './holidays'
import { breakFor, expected, leftOut, lookAt, sentIn, total, weekFor, worked } from './hours'
import { inTurn, jobMatches, mapTo, matches, midway, nextNumber, placeOf, toPick, whatsappTo } from './jobs'
import { balance, comesTo, covers, daysIll, half, holidayLeft, illIn, inTheWay, leaveYear, needsFitNote, takes, within, workingDays } from './leave'
import { amountIn, atRate, leftAfter, penceOf, pounds, poundsShort, rateOf, vatAt, vatOver } from './money'
import type { Bonus, Client, Job, Leave, Money, Person, Settings, Time, Visit } from './types'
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

describe('days of work in a row', () => {
  const some = (from: string, many: number, works = [1, 2, 3, 4, 5], shut: string[] = []) => daysOfWork(from, many, works, { ...CHOICES, shut: shut.map((on) => ({ on, name: 'Closed', counts: true })) })
  it('steps over the weekend, bank holidays and the days the company is shut', () => {
    expect(some('2026-12-24', 5)).toEqual(['2026-12-24', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04'])
    expect(some('2027-01-04', 2, undefined, ['2027-01-05'])).toEqual(['2027-01-04', '2027-01-06'])
    expect(some('2027-01-09', 1)).toEqual(['2027-01-09'])
  })
  it('knows the bank holidays however long it goes on for, as for somebody who only works on Mondays', () => {
    const mondays = some('2027-01-04', 20, [1])
    expect(mondays.slice(11, 13)).toEqual(['2027-03-22', '2027-04-05'])
    expect([mondays.length, mondays.at(-1)]).toEqual([20, '2027-06-07'])
  })
  it('comes to an end for somebody with no days of their own', () => {
    expect(some('2027-01-08', 3, [])).toEqual(['2027-01-08', '2027-01-09', '2027-01-10'])
  })
})

describe('days that the company is closed', () => {
  const day = (on: string, name = 'Christmas closure', counts = true) => ({ on, name, counts })
  it('are one closure where they follow on from each other and are called the same, over the end of a year as well', () => {
    expect(closures([day('2027-01-01'), day('2026-12-30'), day('2026-12-31'), day('2027-06-04', 'Works outing', false)])).toEqual([{ from: '2026-12-30', to: '2027-01-01', name: 'Christmas closure', counts: true }, { from: '2027-06-04', to: '2027-06-04', name: 'Works outing', counts: false }])
  })
  it('are not where there is a day between them, or one is taken out of the holiday and the next is not', () => {
    expect(closures([day('2026-12-29'), day('2026-12-31')]).map((x) => [x.from, x.to])).toEqual([['2026-12-29', '2026-12-29'], ['2026-12-31', '2026-12-31']])
    expect(closures([day('2026-12-30'), day('2026-12-31', 'Christmas closure', false)])).toHaveLength(2)
  })
  it('are two where another falls on one of them, and taking that out leaves the first as it was', () => {
    const shut = [day('2026-12-24'), day('2026-12-24', 'Van service', false), day('2026-12-25')]
    const [christmas, service] = closures(shut)
    expect([christmas, service]).toMatchObject([{ from: '2026-12-24', to: '2026-12-25' }, { from: '2026-12-24', to: '2026-12-24', name: 'Van service' }])
    expect(shut.filter((y) => !ofClosure(service)(y))).toEqual([shut[0], shut[2]])
    expect(shut.filter((y) => !ofClosure(christmas)(y))).toEqual([shut[1]])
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
  it('says what has been taken and what is booked by today, whichever year is looked at', () => {
    // on 5 January 2028: a week in June 2027 has gone, and one over the new year is half way through
    const had = [leave('2027-06-07', '2027-06-11'), leave('2027-12-29', '2028-01-07'), leave('2028-06-05', '2028-06-09')]
    const look = (year: string) => balance(p, had, CHOICES, `${year}-01-01`, '2028-01-05')
    // the 29th, 30th and 31st. Christmas Day and Boxing Day 2027 are taken on the 27th and 28th
    expect(look('2027')).toMatchObject({ taken: 8, booked: 0, left: 12 })
    // New Year’s Day is a Saturday, so Monday the 3rd is the holiday: the 4th and 5th have gone, and the 6th and 7th have not
    expect(look('2028')).toMatchObject({ taken: 2, booked: 7 })
    expect(look('2029')).toMatchObject({ taken: 0, booked: 0 })
    // a year ago, all of it was still to come
    expect(balance(p, had, CHOICES, '2027-01-01', '2026-12-15')).toMatchObject({ taken: 0, booked: 8 })
  })
  it('does not count holiday from after somebody has left', () => {
    // half of the year, and three of the days that were booked: the rest was for when they had gone
    const b = balance(person({ left_on: '2027-06-30' }), [leave('2027-06-28', '2027-07-09', { days: 10 }), leave('2027-08-02', '2027-08-06', { days: 5 })], CHOICES, '2027-05-10')
    expect(b).toMatchObject({ whole: 14, banks: 5, taken: 0, booked: 3, left: 6 })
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
  it('comes to what it was agreed as, but sickness to what it has turned out to be', () => {
    expect(comesTo(leave('2027-01-04', '2027-01-08', { days: 4 }), person(), CHOICES)).toBe(4)
    expect(comesTo(leave('2027-01-04', '2027-01-08', { days: 4, state: 'asked' }), person(), CHOICES)).toBe(5)
    // put down for a day when they rang in, and it was three
    expect(comesTo(leave('2027-01-04', '2027-01-06', { kind: 'sick', days: 1 }), person(), CHOICES)).toBe(3)
  })
  it('takes the whole of a day, half of it, or none', () => {
    const l = leave('2027-01-04', '2027-01-06', { from_half: true })
    expect(['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'].map((d) => covers(l, d))).toEqual([undefined, 'half', 'whole', 'whole', undefined])
    expect(covers(leave('2027-01-04', '2027-01-04', { from_half: true }), '2027-01-04')).toBe('half')
    expect(covers({ ...l, to_half: true }, '2027-01-06')).toBe('half')
  })
  it('is shared out where it goes over the end of a month', () => {
    // Thursday 28 January to Tuesday 2 February, off from midday on the first day
    const l = leave('2027-01-28', '2027-02-02', { from_half: true, days: 3.5 })
    expect(within(l, '2027-01-01', '2027-01-31', person(), CHOICES)).toBe(1.5)
    expect(within(l, '2027-02-01', '2027-02-28', person(), CHOICES)).toBe(2)
    // all of it inside is what it was agreed as
    expect(within({ ...l, days: 3 }, '2027-01-01', '2027-03-31', person(), CHOICES)).toBe(3)
  })
  it('says what a holiday would take out of each leave year, and what is then left of it', () => {
    // over the new year: two days before it, New Year’s Day, which nobody works, and three days after
    const had = [leave('2026-08-03', '2026-08-21', { days: 15 }), leave('2027-06-07', '2027-06-08', { state: 'asked' })]
    const t = takes(leave('2026-12-30', '2027-01-06'), person(), had, CHOICES)
    expect(t.map((x) => [x.year.key, x.days, x.left])).toEqual([['2026', 2, 3], ['2027', 3, 15]])
    expect(takes(leave('2027-01-09', '2027-01-10'), person(), had, CHOICES)).toEqual([])
  })
  it('knows what is in the way of saying yes to it', () => {
    const visit = (id: string, starts: string, ends: string, x: Partial<Visit> = {}) => ({ id, kind: 'job', job_id: 'j', staff: ['a'], starts, ends, all_day: false, ...x }) as Visit
    const visits = [
      visit('last night', at('2027-01-18', '22:00'), at('2027-01-19', '02:00')),
      visit('first morning', at('2027-01-19', '08:00'), at('2027-01-19', '10:00')),
      visit('all day', at('2027-01-20', '00:00'), at('2027-01-20', '23:59'), { all_day: true, kind: 'training', job_id: null }),
      visit('their own', at('2027-01-20', '09:00'), at('2027-01-20', '10:00'), { kind: 'own', job_id: null }),
      visit('somebody else’s', at('2027-01-20', '09:00'), at('2027-01-20', '10:00'), { staff: ['b'] }),
      visit('after', at('2027-01-22', '08:00'), at('2027-01-22', '10:00')),
    ]
    const l = leave('2027-01-19', '2027-01-21', { state: 'asked' })
    const others = [leave('2027-01-21', '2027-01-25', { staff_id: 'b' }), leave('2027-01-20', '2027-01-20', { staff_id: 'c', state: 'asked' }), leave('2027-01-22', '2027-01-22', { staff_id: 'd' })]
    const way = inTheWay(l, visits, [...others, l], person(), CHOICES)
    // the night before is over by the morning they are off, and is worked as part of that day
    expect(way.visits.map((v) => v.id)).toEqual(['first morning', 'all day'])
    expect([way.off, way.over]).toEqual([['b'], 0])
    // eighteen of the twenty there are have gone already
    expect(inTheWay(l, [], [leave('2027-03-01', '2027-03-24', { days: 18 })], person(), CHOICES).over).toBe(1)
    expect(inTheWay({ ...l, kind: 'family' }, [], [leave('2027-03-01', '2027-03-24', { days: 18 })], person(), CHOICES).over).toBe(0)
  })
  it('counts a day off sick once, and only in the year that it is in', () => {
    const s = (from: string, to: string) => leave(from, to, { kind: 'sick' })
    expect(illIn([s('2026-12-30', '2027-01-03'), s('2027-02-01', '2027-02-02'), s('2027-02-02', '2027-02-03'), leave('2027-05-10', '2027-05-14')], '2027-01-01', '2027-12-31')).toBe(6)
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
  it('is sent in once everything that is finished has been, though they are at work now', () => {
    const [sent, now, later] = [time(at('2027-01-04', '08:00'), at('2027-01-04', '16:00'), { state: 'sent' }), time(at('2027-01-05', '08:00'), null, { state: 'open' }), time(at('2027-01-05', '08:00'), at('2027-01-05', '12:00'), { state: 'open' })]
    const state = (...times: Time[]) => weekFor(times, 'a', '2027-01-05', Date.parse(at('2027-01-05', '10:00'))).state
    expect([state(sent, now), state(sent, later), state(now)]).toEqual(['sent', 'open', 'open'])
  })
  it('is approved as far as it has been sent in, and says what that leaves out', () => {
    const [sent, asked, now, rest] = [time(at('2027-01-04', '08:00'), at('2027-01-04', '16:00'), { state: 'sent' }), time(at('2027-01-05', '08:00'), at('2027-01-05', '12:00'), { state: 'queried' }), time(at('2027-01-06', '08:00'), null, { state: 'open' }), time(at('2027-01-06', '05:00'), at('2027-01-06', '07:30'), { state: 'open' })]
    const w = weekFor([sent, asked, now, rest], 'a', '2027-01-05')
    expect(sentIn(w)).toEqual([sent])
    expect(leftOut(w)).toEqual(['2 h 30 not submitted yet', '4 h with a query raised'])
    // where nothing is to be approved, how it stands is said by itself
    expect(leftOut(weekFor([asked, rest], 'a', '2027-01-05'))).toEqual([])
  })
  it('is approved whole where it is the creator’s own, as there is nobody to send that in to', () => {
    const [clocked, back, now, agreed] = [time(at('2027-01-04', '08:00'), at('2027-01-04', '10:00')), time(at('2027-01-05', '08:00'), at('2027-01-05', '12:00'), { state: 'sent' }), time(at('2027-01-06', '08:00'), null), time(at('2027-01-04', '12:00'), at('2027-01-04', '16:00'), { state: 'agreed' })]
    const w = weekFor([clocked, back, now, agreed], 'a', '2027-01-05')
    expect(sentIn(w, true)).toEqual([clocked, back])
    expect(leftOut(w, true)).toEqual([])
  })
  it('says what wants a second look', () => {
    const w = weekFor([time(at('2027-01-04', '06:00'), at('2027-01-04', '19:00')), time(at('2027-01-04', '18:00'), at('2027-01-04', '20:00')), time(at('2027-01-09', '08:00'), at('2027-01-09', '10:00'))], 'a', '2027-01-08')
    expect(lookAt(w, person())).toEqual(['Monday: overlapping entries, over 12 hours', 'Saturday: outside normal working days'])
  })
  it('minds no day in particular for somebody with no days of their own', () => {
    const w = weekFor([time(at('2027-01-09', '08:00'), at('2027-01-09', '10:00'))], 'a', '2027-01-08')
    expect([lookAt(w, person({ days: [] })), expected(person({ days: [] }))]).toEqual([[], 0])
  })
  it('looks at a night with the morning after it, and does not mind one that starts as another ends', () => {
    const night = time(at('2027-01-04', '22:00'), at('2027-01-05', '02:00'))
    expect(lookAt(weekFor([night, time(at('2027-01-05', '01:30'), at('2027-01-05', '05:00'))], 'a', '2027-01-08'), person())).toEqual(['Monday: overlapping entries'])
    // the same moment, as the account spells it
    expect(lookAt(weekFor([night, time(at('2027-01-05', '02:00').replace('.000Z', '+00:00'), at('2027-01-05', '05:00'))], 'a', '2027-01-08'), person())).toEqual([])
    expect(weekFor([night], 'a', '2027-01-08').days.map((d) => d.hours)).toEqual([4, 0, 0, 0, 0, 0, 0])
  })
  it('looks at a Sunday night with the Monday of the next week', () => {
    const night = time(at('2027-01-10', '22:00'), at('2027-01-11', '02:00'))
    const early = time(at('2027-01-11', '01:00'), at('2027-01-11', '05:00'))
    const week = (day: string, ...some: Time[]) => weekFor(some, 'a', day)
    expect(lookAt(week('2027-01-08', night, early), person({ days: [1, 2, 3, 4, 5, 6, 7] }))).toEqual(['Sunday: overlapping entries'])
    // it is none of the hours of the week, and somebody else’s is nothing to do with it
    expect([week('2027-01-08', night, early).hours, week('2027-01-08', night, early).times.length]).toEqual([4, 1])
    expect(lookAt(week('2027-01-08', night, { ...early, staff_id: 'b' }), person({ days: [1, 2, 3, 4, 5, 6, 7] }))).toEqual([])
  })
  it('adds up to what is shown for each of them', () => {
    // 61.4 and 61.4 minutes are an hour and a minute twice, and not two hours and three minutes
    const t = (m: string) => time(`2027-01-04T${m}:00:00.000Z`, `2027-01-04T${String(Number(m) + 1).padStart(2, '0')}:01:24.000Z`)
    expect(worked(t('08')) * 60).toBeCloseTo(61)
    expect(total([t('08'), t('10')]) * 60).toBeCloseTo(122)
  })
  it('starts with the break that they usually have, once they have been at it long enough', () => {
    expect([2, 6, 6.5, 12].map((h) => breakFor(h, 45))).toEqual([0, 0, 45, 45])
    expect(breakFor(9, 0)).toBe(0)
  })
  it('knows how long somebody on nights is there', () => {
    expect(expected(person({ day_start: '22:00', day_end: '06:00', break_mins: 30, days: [1, 2, 3, 4] }))).toBe(30)
  })
})

describe('bonuses', () => {
  it('pays so much for each hour to the penny, with half a one up', () => {
    // from the first hour on, £1.50 for each: 2.35 hours more than that is 352.5 pence
    expect(worth({ pays: 'per', per_pence: 150, at_least: 0, metric: 'hours' }, [{ at: 1, pence: 150 }], 3.35).pence).toBe(150 + 353)
  })
  const none = { targets: [], counts: [], answers: [], ticks: [] }
  const b = (x: Partial<Bonus>): Bonus => ({ id: 'b', created_at: '', updated_at: '', name: 'Jobs', metric: 'jobs', period: 'month', who: 'each', staff: [], steps: [{ at: 20, pence: 17500 }, { at: 12, pence: 5000 }, { at: 16, pence: 10000 }], pays: 'top', per_pence: 0, paid_by: 'wages', paid_how: '', unit: '', at_least: 0, note: '', icon: '', active: true, off_on: null, sort: 0, checks: [], ...x })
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
    // what has not been reached yet does not look as if it had been
    expect([amount(b({ metric: 'on_time' }), 94.59), amount(b({ metric: 'value' }), 12399.6), amount(b({ metric: 'hours' }), 39.97)]).toEqual(['94%', '£12,399', '39.9 hours'])
    expect([amount(b({ metric: 'on_time' }), 95), amount(b({ metric: 'hours' }), 7.3), amount(b({ metric: 'hours' }), 1.1)]).toEqual(['95%', '7.3 hours', '1.1 hours'])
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
    // one that came in with a number of its own is stepped over, as the database does it
    expect(nextNumber(s, 2027, [{ number: 'cp-27-0142' }, { number: 'CP-27-0143' }, { number: 'CP-27-0145' }])).toBe('CP-27-0144')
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
  it('gives Northern Ireland its own two bank holidays, however it was put down', () => {
    for (const where of ['ireland', 'ni']) {
      const { leave } = choicesOf({ ...s, data: { leave: { where } as never } })
      expect(bankHolidays(2027, leave.where).map((x) => x.name), where).toEqual(expect.arrayContaining(['St Patrick’s Day', 'Battle of the Boyne']))
    }
    expect(bankHolidays(2027, choicesOf(s).leave.where)).toHaveLength(8)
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
  it('sees a slip of the finger in the VAT, which cannot be more than the whole', () => {
    expect([vatOver(99900, 2400), vatOver(400, 2400), vatOver(2400, 2400), vatOver(0, 0)]).toEqual([true, false, false, false])
    // a credit note: £120 back, £20 of it VAT
    expect([vatOver(-2000, -12000), vatOver(-13000, -12000)]).toEqual([false, true])
    // nothing to say until both are there
    expect([vatOver(null, 2400), vatOver(500, null)]).toEqual([false, false])
  })
  it('says it, and reads it', () => {
    expect([0, 1250, 124000, -500, 123456789].map(pounds)).toEqual(['£0', '£12.50', '£1,240', '−£5', '£1,234,567.89'])
    expect([124000, 1240000, 12400000].map(poundsShort)).toEqual(['£1,240', '£12.4k', '£124k'])
    expect(['£1,240', '12.5', '.99', '', 'ten', '1.234'].map(penceOf)).toEqual([124000, 1250, 99, null, undefined, undefined])
    // the number pad of a phone in another language has a comma where the full stop is: £5,50 is not £550
    for (const [t, n] of [['5,50', 550], ['5,5', 550], ['12,', 1200], ['0,99', 99], [',99', 99], ['1,250', 125000], ['1,250.5', 125050], ['1,250,000', 125000000], ['12,500', 1250000], ['-8,40', -840], ['1 250,50', 125050]] as const) expect([t, penceOf(t)]).toEqual([t, n])
    for (const t of ['0,500', '1,2500', '1,2,3', '1.250,50', '5.005', '5..', '.', ',', '-']) expect([t, penceOf(t)]).toEqual([t, undefined])
  })
  it('takes only what can be part of an amount, so that what stands there is what is saved', () => {
    for (const [t, box] of [['5.00', '5.00'], ['1o0', '10'], ['£1,240.00', '£1,240.00'], ['1240 GBP', '1240 '], ['ten', ''], ['-50', '50'], ['.', '.'], ['', '']] as const) expect([t, amountIn(t)]).toEqual([t, box])
    // nothing can come of these, so the box stays as it was
    for (const t of ['5.005', '1.2.3', '1,2500']) expect([t, amountIn(t)]).toEqual([t, undefined])
    expect(amountIn('-50', true)).toBe('-50')
  })
  it('is so much for each mile, with half a penny up', () => {
    // 103.5, 13.5, 1.5 and 4,522.5 pence, and three that do not come to a half
    expect([2.3, 0.3, 100.5].map((n) => atRate(n, 45))).toEqual([104, 14, 4523])
    expect([atRate(0.1, 15), atRate(12, 45), atRate(12.34, 45), atRate(0, 45), atRate(1.1, 45)]).toEqual([2, 540, 555, 0, 50])
    // each tenth of a mile up to five hundred, against the same sum in whole numbers
    const wrong = Array.from({ length: 5000 }, (_, i) => i + 1).filter((tenths) => atRate(tenths / 10, 45) !== Math.floor((tenths * 45 + 5) / 10))
    expect(wrong).toEqual([])
  })
  it('knows what rate the VAT on an invoice is at', () => {
    const at = (invoice_pence: number | null, vat_pence: number | null) => rateOf({ invoice_pence, vat_pence })
    expect([at(124000, 24800), at(124000, 6200), at(124000, 0)]).toEqual([20, 5, 0])
    // to the nearest penny
    expect(at(12345, vatAt(12345, 20))).toBe(20)
    // one of its own, one that has not been put down, and one on nothing
    expect([at(124000, 10000), at(124000, null), at(null, 0)]).toEqual([undefined, undefined, undefined])
  })
  it('knows what is left of an invoice after a payment, and after one that is given back', () => {
    const left = (had: number[], pence: number) => leftAfter({ invoice_pence: 8000, vat_pence: 1600 } as Money, had.map((x) => ({ pence: x })), pence)
    expect([left([], 5000), left([5000], 4600), left([5000], 5000)]).toEqual([4600, 0, -400])
    // too much came in, and that is what is given back: there is nothing left to pay
    expect([left([12000], 0), left([12000], -2400), left([9600], -1000)]).toEqual([-2400, 0, 1000])
  })
})
