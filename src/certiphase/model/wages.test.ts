import { describe, expect, it } from 'vitest'
import { CHOICES } from './choices'
import { type All, type Award, type Cost, type Leave, type Person, type Staff, TABLES, type Time } from './types'
import { unpriced, wageSheet, wagesFor } from './wages'
import { at } from './when'

// March 2027: Good Friday is the 26th and Easter Monday the 29th. The company is also closed on Tuesday the 30th.
const [FROM, TO] = ['2027-03-01', '2027-03-31']
const choices = { ...CHOICES, shut: [{ on: '2027-03-30', name: 'Stocktake', counts: false }] }

let n = 0
const row = () => ({ id: `r${++n}`, created_at: '2027-01-01T09:00:00.000Z', updated_at: '' })
const staff = (id: string, name: string, x: Partial<Staff> = {}): Staff => ({ ...row(), id, name, title: '', above: null, phone: '', colour: 0, photo: null, boss: false, active: true, papers: true, ...x })
const person = (id: string, x: Partial<Person> = {}): Person => ({ ...row(), id, email: '', started_on: null, left_on: null, days: [1, 2, 3, 4, 5], day_start: '08:00', day_end: '16:30', break_mins: 30, leave_days: 28, leave_extra: {}, address: '', postcode: '', kin_name: '', kin_phone: '', kin_is: '', sizes: {}, ...x })
const time = (staff_id: string, day: string, from: string, to: string | null, break_mins: number, state: Time['state'] = 'agreed', ends = day): Time => ({ ...row(), staff_id, job_id: null, kind: 'job', starts: at(day, from), ends: to && at(ends, to), break_mins, outcome: null, note: '', state, query: '', agreed_by: null, agreed_at: null })
const leave = (staff_id: string, kind: Leave['kind'], from_on: string, to_on: string, days: number | null, x: Partial<Leave> = {}): Leave => ({ ...row(), staff_id, kind, from_on, to_on, from_half: false, to_half: false, days, note: '', state: 'agreed', reply: '', decided_by: null, decided_at: null, file_id: null, ...x })
const cost = (staff_id: string, on_day: string, pence: number, state: Cost['state'] = 'agreed'): Cost => ({ ...row(), staff_id, kind: 'parking', on_day, pence, vat_pence: null, miles: null, job_id: null, record_only: false, note: '', file_id: null, pages: [], state, reply: '', decided_at: null, paid_on: null })
const award = (staff_id: string, given: string, pence: number, x: Partial<Award> = {}): Award => ({ ...row(), created_at: at(given, '10:00'), staff_id, bonus_id: null, title: '', note: '', pence, paid_by: 'wages', paid_how: '', from_on: null, to_on: null, paid_on: null, by_id: null, ...x })

const allOf = (x: { [T in keyof All]?: { id: string }[] }): All => Object.fromEntries(TABLES.map((t) => [t, Object.fromEntries((x[t] ?? []).map((r) => [r.id, r]))])) as unknown as All

// Ann works Monday to Friday, at £20.00 an hour.
const ann = {
  times: [
    ...['01', '02', '03', '04', '05', '08', '09', '10', '11'].map((d) => time('ann', `2027-03-${d}`, '08:00', '16:30', 30)), // nine days of 8 h: 72 h
    time('ann', '2027-03-12', '08:00', '16:30', 30, 'sent'), // 8 h, not approved
    time('ann', '2027-03-22', '08:00', '12:00', 0, 'queried'), // 4 h, with a query
    time('ann', '2027-02-26', '08:00', '16:30', 30), // February's
    time('ann', '2027-04-01', '08:00', '16:30', 30), // April's
  ],
  leave: [leave('ann', 'holiday', '2027-03-15', '2027-03-19', 5), leave('ann', 'holiday', '2027-03-23', '2027-03-23', null, { state: 'asked' })],
  costs: [cost('ann', '2027-03-03', 1250), cost('ann', '2027-03-10', 840, 'asked'), cost('ann', '2027-02-20', 2360), cost('ann', '2027-02-15', 600, 'paid'), cost('ann', '2027-04-01', 990), cost('ann', '2027-03-04', 5000, 'declined')],
  awards: [award('ann', '2027-03-02', 5000, { from_on: '2027-02-01', to_on: '2027-02-28' }), award('ann', '2027-04-01', 7500, { from_on: '2027-03-01', to_on: '2027-03-31' }), award('ann', '2027-04-06', 1500)],
}
// Ben works Monday to Thursday, at £15.35 an hour.
const ben = {
  times: [
    time('ben', '2027-03-01', '07:30', '17:41', 30), // 9 h 41
    time('ben', '2027-03-02', '22:00', '03:15', 0, 'agreed', '2027-03-03'), // 5 h 15, past midnight
    time('ben', '2027-03-29', '09:00', '11:00', 0), // 2 h on Easter Monday
  ],
  // put in on the first day of it, and he was not back for another: it is two days, whatever was written down at the time
  leave: [leave('ben', 'sick', '2027-03-09', '2027-03-10', 1)],
  costs: [cost('ben', '2027-03-04', 600, 'paid')],
  awards: [award('ben', '2027-03-05', 4000, { paid_by: 'bank' })],
}
// Cat started on the 15th, and nobody has put in what she is paid.
const cat = {
  times: [time('cat', '2027-03-16', '08:00', '12:00', 0), time('cat', '2027-03-24', '08:00', null, 0, 'open')],
  leave: [leave('cat', 'holiday', '2027-03-17', '2027-03-17', 0.5, { from_half: true }), leave('cat', 'unpaid', '2027-03-18', '2027-03-18', 1), leave('cat', 'holiday', '2027-03-31', '2027-04-02', 3)],
  costs: [],
  awards: [],
}
const all = allOf({
  staff: [staff('boss', 'Olive Oak', { boss: true }), staff('cat', 'Cat Cole'), staff('ann', 'Ann Ash'), staff('ben', 'Ben Birch'), staff('gone', 'Gil Gray', { active: false })],
  people: [person('ann'), person('ben', { days: [1, 2, 3, 4], day_start: '07:30', day_end: '17:30' }), person('cat', { started_on: '2027-03-15' }), person('gone', { left_on: '2027-01-29' })],
  pay: [{ ...row(), id: 'ann', hour_pence: 2000 }, { ...row(), id: 'ben', hour_pence: 1535 }] as never,
  times: [...ann.times, ...ben.times, ...cat.times],
  leave: [...ann.leave, ...ben.leave, ...cat.leave],
  costs: [...ann.costs, ...ben.costs],
  awards: [...ann.awards, ...ben.awards],
})
const rows = wagesFor(all, choices, FROM, TO)
const [a, b, c] = rows
const ids = (some: { id: string }[]) => some.map((x) => x.id)
const off = (r: (typeof rows)[number]) => r.off.map((x) => [x.name, x.days])

it('is not a penny short for hours that do not divide', () => {
  // 7 h 17, 7 h 17 and 27 minutes are 901 minutes: at £10.50 an hour that is 15,767.5 pence, which is £157.68
  const some = allOf({
    staff: [staff('dot', 'Dot Dean')], people: [person('dot')], pay: [{ ...row(), id: 'dot', hour_pence: 1050 }] as never,
    times: [time('dot', '2027-03-01', '08:00', '15:17', 0), time('dot', '2027-03-02', '08:00', '15:17', 0), time('dot', '2027-03-03', '08:00', '08:27', 0)],
  })
  expect(wagesFor(some, choices, FROM, TO).map((r) => r.pay)).toEqual([15768])
})

describe('a rate that changes in the middle of a month', () => {
  // Dot had £18.40 an hour, and £19.25 from Monday the 15th. She works 7 h 35 a day, and the night shift of the 14th went on into the 15th
  const rate = (from_on: string, hour_pence: number) => ({ ...row(), staff_id: 'dot', from_on, hour_pence, cost_pence: 0 })
  const some = (...rates: { id: string }[]) =>
    allOf({
      staff: [staff('dot', 'Dot Dean')], people: [person('dot')], pay: [{ ...row(), id: 'dot', hour_pence: 1925 }] as never, rates,
      times: [time('dot', '2027-03-11', '08:00', '15:35', 0), time('dot', '2027-03-12', '08:00', '15:35', 0), time('dot', '2027-03-14', '22:00', '01:30', 0, 'agreed', '2027-03-15'), time('dot', '2027-03-15', '08:00', '15:35', 0), time('dot', '2027-03-16', '08:00', '15:35', 0), time('dot', '2027-03-17', '08:00', '15:35', 0)],
    })
  const both = some(rate('2027-03-15', 1925), rate('2026-11-02', 1840))
  it('pays each hour by the rate of the day that it began', () => {
    const [d] = wagesFor(both, choices, FROM, TO)
    // 7 h 35 twice and 3 h 30 are 1,120 minutes: £343.4667. 7 h 35 three times is 1,365: £437.9375
    expect(d.parts.map((x) => [x.rate, Math.round(x.hours * 60), x.pay])).toEqual([[1840, 1120, 34347], [1925, 1365, 43794]])
    expect([d.pay, d.sum, d.rate, unpriced(d)]).toEqual([34347 + 43794, 78141, 1925, 0])
    // the month before goes by what it was then, though nothing of it was worked
    expect(wagesFor(both, choices, '2027-02-01', '2027-02-28')[0].rate).toBe(1840)
  })
  it('says all of them where the figures are exported', () => {
    const { head, lines } = wageSheet(wagesFor(both, choices, FROM, TO), FROM)
    expect(['Approved hours', 'Hourly rate', 'Pay', 'To check'].map((h) => lines[0][head.indexOf(h)])).toEqual([41.42, '18.40, 19.25', 781.41, ''])
  })
  it('says so where some of the hours are from before there was one', () => {
    // the first of them is from before anything was put in, so it is that for all of the days before it as well
    expect(unpriced(wagesFor(some(rate('2027-03-15', 1925)), choices, FROM, TO)[0])).toBe(0)
    const [d] = wagesFor(some(rate('2026-11-02', 1840), rate('2027-03-15', 0)), choices, FROM, TO)
    expect([d.pay, Math.round(unpriced(d) * 60)]).toEqual([34347, 1365])
    expect(wageSheet([d], FROM).lines[0].at(-1)).toBe('No hourly rate is set.')
  })
})

it('has no leave for days when somebody did not work for the company', () => {
  // Eve left on Friday the 12th with holiday booked from the 10th to the 19th, which had been agreed as eight days: the 10th, 11th and 12th are hers.
  // Fay started on Wednesday the 10th, and what was down for her from the Monday before is the 10th and the 11th
  const some = allOf({
    staff: [staff('eve', 'Eve Elm', { active: false }), staff('fay', 'Fay Fir')],
    people: [person('eve', { left_on: '2027-03-12' }), person('fay', { started_on: '2027-03-10' })],
    leave: [leave('eve', 'holiday', '2027-03-10', '2027-03-19', 8), leave('eve', 'holiday', '2027-03-22', '2027-03-24', 3), leave('fay', 'unpaid', '2027-03-08', '2027-03-11', 4)],
  })
  const said = (from: string, to: string) => wagesFor(some, choices, from, to).map((r) => [r.staff.name, r.off.map((x) => [x.name, x.days])])
  expect(said(FROM, TO)).toEqual([['Eve Elm', [['Holiday', 3]]], ['Fay Fir', [['Bank holidays', 2], ['Company closures', 1], ['Unpaid leave', 2]]]])
  // the week after she left there is nothing of hers, and she is not on it
  expect(said('2027-03-15', '2027-03-21')).toEqual([['Fay Fir', []]])
  // where nobody has put down when somebody left, what was agreed is still said
  expect(wagesFor({ ...some, people: {} }, choices, FROM, TO).map((r) => [r.staff.name, r.off.filter((x) => x.kind === 'holiday').map((x) => x.days)])).toEqual([['Eve Elm', [11]], ['Fay Fir', []]])
})

describe('the payroll of a month, worked out by hand', () => {
  it('has whoever worked for the company in it, by name, and nobody who had left or has nothing to be paid', () => {
    expect(rows.map((r) => r.staff.name)).toEqual(['Ann Ash', 'Ben Birch', 'Cat Cole'])
  })

  it('pays for approved hours only, and says what is not approved', () => {
    // 9 days of 8 h at £20.00
    expect([a.hours, a.pay]).toEqual([72, 144000])
    // 8 h sent in and 4 h with a query, the first of them on the 12th
    expect([a.waiting, a.see]).toEqual([12, '2027-03-12'])
  })
  it('takes the hours to the minute, and those past midnight with the day they began', () => {
    // 9 h 41 + 5 h 15 + 2 h = 1,016 minutes, at £15.35 an hour: £259.9267
    expect(Math.round(b.hours * 60)).toBe(1016)
    expect(b.pay).toBe(25993)
    expect(b.waiting).toBe(0)
  })
  it('has bonuses and expenses of the month, and older ones that are still owed by themselves', () => {
    // £75.00 for March, which was given on the first of April, and £12.50 of parking
    expect(a.bonuses.map((x) => x.pence)).toEqual([7500])
    expect(a.costs.map((x) => x.pence)).toEqual([1250])
    // £50.00 for February, and £23.60 from the twentieth of it. What was paid then is not owed again
    expect(a.older.bonuses.map((x) => x.pence)).toEqual([5000])
    expect(a.older.costs.map((x) => x.pence)).toEqual([2360])
    // claimed and not said yes to
    expect(a.asked.map((x) => x.pence)).toEqual([840])
    // £1,440.00 + £75.00 + £12.50 + £50.00 + £23.60
    expect(a.sum).toBe(160110)
  })
  it('leaves what is from before out of the total when it is not wanted', () => {
    const [x] = wagesFor(all, choices, FROM, TO, false)
    // £1,440.00 + £75.00 + £12.50
    expect(x.sum).toBe(152750)
  })
  it('keeps a bonus that is not paid with wages out of the total', () => {
    expect(b.apart.map((x) => x.pence)).toEqual([4000])
    expect(b.sum).toBe(25993)
  })
  it('says what has been paid already', () => {
    expect([a.paid, b.paid]).toEqual([0, 600])
    const paid = { ...all, awards: Object.fromEntries(ann.awards.map((x) => [x.id, { ...x, paid_on: '2027-04-02' }])), costs: Object.fromEntries(ann.costs.map((x) => [x.id, x.state === 'agreed' ? { ...x, state: 'paid' as const } : x])) }
    const [x] = wagesFor(paid, choices, FROM, TO)
    // only the hours are left to pay. £75.00 and £12.50 were of this month
    expect([x.sum, x.paid]).toEqual([144000, 8750])
    expect([ids(x.bonuses), ids(x.costs), ids(x.older.bonuses), ids(x.older.costs)]).toEqual([[], [], [], []])
  })

  it('counts the days off that were working days of theirs', () => {
    // a week of holiday, Good Friday and Easter Monday, and the day the company was closed. What she has only asked for is not hers yet
    expect(off(a)).toEqual([['Holiday', 5], ['Bank holidays', 2], ['Company closures', 1]])
    // he never works on a Friday, so Good Friday is not a day off for him
    expect(off(b)).toEqual([['Bank holidays', 1], ['Company closures', 1], ['Sickness', 2]])
    // half of the 17th, and the 31st of three days that go on into April
    expect(off(c)).toEqual([['Holiday', 1.5], ['Bank holidays', 2], ['Company closures', 1], ['Unpaid leave', 1]])
  })
  it('counts nothing from before somebody started or after they left', () => {
    const x = wagesFor(all, choices, '2027-01-01', '2027-01-31').map((r) => [r.staff.name, off(r)])
    // New Year's Day, for whoever was here. Cat was not
    expect(x).toEqual([['Ann Ash', [['Bank holidays', 1]]], ['Ben Birch', []], ['Gil Gray', [['Bank holidays', 1]]]])
  })

  it('points out a day that would be paid for twice and hours that would not be paid for', () => {
    expect(a.look).toEqual([])
    expect(b.look).toEqual(['Mon 29 Mar: time recorded on a bank holiday.'])
    expect(c.look).toEqual(['Wed 24 Mar: not clocked out, so not counted.'])
    // and which week to open for it
    expect([a.odd, b.odd, c.odd]).toEqual([undefined, '2027-03-29', '2027-03-24'])
    const more = { ...all, leave: { ...all.leave, x: { ...leave('ann', 'sick', '2027-03-16', '2027-03-16', 1), id: 'x' }, y: { ...leave('ann', 'holiday', '2027-03-05', '2027-03-05', 1), id: 'y' } } }
    expect(wagesFor(more, choices, FROM, TO)[0].look).toEqual(['Fri 5 Mar: time recorded on a day of holiday.', 'Tue 16 Mar: more than one leave entry for the same day.'])
  })

  it('points out hours that are counted twice, and not one entry that begins as another ends', () => {
    const with_ = (...some: Time[]) => wagesFor({ ...all, times: { ...all.times, ...Object.fromEntries(some.map((t) => [t.id, t])) } }, choices, FROM, TO)[0].look
    // the first of March is from 08:00 to 16:30 already
    expect(with_(time('ann', '2027-03-01', '16:30', '18:00', 0))).toEqual([])
    expect(with_(time('ann', '2027-03-01', '16:00', '18:00', 0))).toEqual(['Mon 1 Mar: entries overlap, so some of the time is counted twice.'])
    // one that went on past midnight, with the morning after it
    expect(with_(time('ann', '2027-03-01', '22:00', '08:30', 0, 'agreed', '2027-03-02'))).toEqual(['Tue 2 Mar: entries overlap, so some of the time is counted twice.'])
    // one that is not approved is not paid for
    expect(with_(time('ann', '2027-03-01', '16:00', '18:00', 0, 'sent'))).toEqual([])
  })

  it('is exported with the figures that are on the page', () => {
    const { head, lines } = wageSheet(rows, FROM)
    const said = lines.map((l) => Object.fromEntries(head.map((h, i) => [h, l[i]])))
    expect(said[0]).toEqual({
      Name: 'Ann Ash', 'Approved hours': 72, 'Hourly rate': 20, Pay: 1440, Bonuses: 75, Expenses: 12.5, 'Bonuses from before 1 Mar 2027': 50, 'Expenses from before 1 Mar 2027': 23.6, Total: 1601.1,
      'Hours not approved, not in total': 12, 'Expenses not approved, not in total': 8.4, 'Bonuses paid separately, not in total': 0, 'Already paid, not in total': 0,
      'Holiday (days)': 5, 'Bank holidays (days)': 2, 'Company closures (days)': 1, 'Sickness (days)': 0, 'Unpaid leave (days)': 0, 'Other leave (days)': 0, 'To check': '',
    })
    expect(said[1]).toEqual({
      Name: 'Ben Birch', 'Approved hours': 16.93, 'Hourly rate': 15.35, Pay: 259.93, Bonuses: 0, Expenses: 0, 'Bonuses from before 1 Mar 2027': 0, 'Expenses from before 1 Mar 2027': 0, Total: 259.93,
      'Hours not approved, not in total': 0, 'Expenses not approved, not in total': 0, 'Bonuses paid separately, not in total': 40, 'Already paid, not in total': 6,
      'Holiday (days)': 0, 'Bank holidays (days)': 1, 'Company closures (days)': 1, 'Sickness (days)': 2, 'Unpaid leave (days)': 0, 'Other leave (days)': 0, 'To check': 'Mon 29 Mar: time recorded on a bank holiday.',
    })
    expect(said[2]).toEqual({
      Name: 'Cat Cole', 'Approved hours': 4, 'Hourly rate': 0, Pay: 0, Bonuses: 0, Expenses: 0, 'Bonuses from before 1 Mar 2027': 0, 'Expenses from before 1 Mar 2027': 0, Total: 0,
      'Hours not approved, not in total': 0, 'Expenses not approved, not in total': 0, 'Bonuses paid separately, not in total': 0, 'Already paid, not in total': 0,
      'Holiday (days)': 1.5, 'Bank holidays (days)': 2, 'Company closures (days)': 1, 'Sickness (days)': 0, 'Unpaid leave (days)': 1, 'Other leave (days)': 0, 'To check': 'No hourly rate is set. Wed 24 Mar: not clocked out, so not counted.',
    })
    // without what is from before, it has no column for it either
    expect(wageSheet(wagesFor(all, choices, FROM, TO, false), FROM, false).head.filter((h) => h.includes('before'))).toEqual([])
  })
})
