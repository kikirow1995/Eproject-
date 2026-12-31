import { describe, expect, it, vi } from 'vitest'
import { at, dated, dayOf, dayTyped, endsAt, isDay, isOn, lastOn, meets, nextDay, overnight, timeOf, timesOn, timesSaid } from './when'

const on = (day: string, from: string, to: string, by?: string) => {
  const ends = endsAt(at(day, from), to, by ? Date.parse(by) : undefined)
  return `${dayOf(ends)} ${timeOf(ends)}`
}
const hours = (day: string, from: string, to: string) => (Date.parse(endsAt(at(day, from), to)) - Date.parse(at(day, from))) / 3600000

describe('a finish past midnight', () => {
  it('is on the same day when it is later than the start', () => {
    expect(on('2027-01-04', '08:00', '16:30')).toBe('2027-01-04 16:30')
    expect(nextDay(at('2027-01-04', '08:00'), at('2027-01-04', '16:30'))).toBe('')
  })
  it('is on the next day when it is not, and says so', () => {
    expect(on('2027-01-04', '22:00', '02:00')).toBe('2027-01-05 02:00')
    expect(hours('2027-01-04', '22:00', '02:00')).toBe(4)
    expect(nextDay(at('2027-01-04', '22:00'), at('2027-01-05', '02:00'))).toBe('Finishes the next day, Tuesday 5 January')
    expect(on('2027-01-04', '22:00', '00:00')).toBe('2027-01-05 00:00')
    expect(on('2026-12-31', '23:30', '01:15')).toBe('2027-01-01 01:15')
    expect(on('2027-02-28', '19:00', '03:00')).toBe('2027-03-01 03:00')
  })
  it('is not when somebody has pressed 04:30 for 16:30, or the same time twice', () => {
    expect(on('2027-01-04', '08:00', '04:30')).toBe('2027-01-04 04:30')
    expect(on('2027-01-04', '08:00', '08:00')).toBe('2027-01-04 08:00')
    // eighteen hours is a long shutdown, and as far as it goes
    expect(on('2027-01-04', '08:00', '02:00')).toBe('2027-01-05 02:00')
    expect(on('2027-01-04', '08:00', '02:01')).toBe('2027-01-04 02:01')
  })
  it('cannot be later than now for something that is over', () => {
    const now = at('2027-01-05', '02:10')
    expect(on('2027-01-04', '22:00', '02:05', now)).toBe('2027-01-05 02:05')
    expect(on('2027-01-04', '22:00', '03:00', now)).toBe('2027-01-04 03:00')
    expect(on('2027-01-05', '01:00', '00:30', now)).toBe('2027-01-05 00:30')
  })
  it('is as long as it really was when the clocks change in the night', () => {
    vi.stubEnv('TZ', 'Europe/London')
    expect(hours('2027-03-27', '22:00', '06:00')).toBe(7)
    expect(hours('2027-10-30', '22:00', '06:00')).toBe(9)
    vi.unstubAllEnvs()
  })
  it('belongs to the day that it started, and something over two days to both', () => {
    expect(overnight(at('2027-01-04', '22:00'), at('2027-01-05', '06:00'))).toBe(true)
    expect(lastOn(at('2027-01-04', '22:00'), at('2027-01-05', '06:00'))).toBe('2027-01-04')
    expect(overnight(at('2027-01-04', '08:00'), at('2027-01-05', '16:30'))).toBe(false)
    expect(lastOn(at('2027-01-04', '08:00'), at('2027-01-05', '16:30'))).toBe('2027-01-05')
    expect(lastOn(at('2027-01-04', '08:00'), at('2027-01-04', '16:30'))).toBe('2027-01-04')
  })
  it('is only finishing on the day after', () => {
    const v = { starts: at('2027-01-04', '22:00'), ends: at('2027-01-05', '02:00') }
    expect(timesOn(v, '2027-01-04')).toEqual(['22:00', '02:00'])
    expect(timesOn(v, '2027-01-05')).toEqual(['Until', '02:00'])
    expect([timesSaid(v), timesSaid(v, '2027-01-04'), timesSaid(v, '2027-01-05')]).toEqual(['22:00 to 02:00', '22:00 to 02:00', 'Until 02:00'])
    // one that is on for days has its own times on each of them
    expect(timesSaid({ starts: at('2027-01-04', '08:00'), ends: at('2027-01-06', '16:30') }, '2027-01-05')).toBe('08:00 to 16:30')
  })
  it('is on both days, unless it ends on the stroke of midnight', () => {
    const on = (starts: string, ends: string) => ['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06'].filter((d) => isOn({ starts, ends }, d))
    expect(on(at('2027-01-04', '22:00'), at('2027-01-05', '02:00'))).toEqual(['2027-01-04', '2027-01-05'])
    expect(on(at('2027-01-04', '18:00'), at('2027-01-05', '00:00'))).toEqual(['2027-01-04'])
    expect(on(at('2027-01-04', '08:00'), at('2027-01-05', '23:59'))).toEqual(['2027-01-04', '2027-01-05'])
    // put in with nothing between, it is still there to be seen
    expect(on(at('2027-01-04', '00:00'), at('2027-01-04', '00:00'))).toEqual(['2027-01-04'])
  })
})

describe('the day of a moment', () => {
  it('is worked out once, with ten years of visits to ask it of', () => {
    const begin = Date.UTC(2017, 0, 1)
    const visits = Array.from({ length: 40000 }, (_, i) => new Date(begin + i * 7.9e6).toISOString())
    const asked = vi.spyOn(Date.prototype, 'getFullYear')
    try {
      const first = visits.map(dayOf)
      const times = asked.mock.calls.length
      // the other days of the month that is on the screen
      for (let d = 0; d < 5; d++) expect(visits.map(dayOf)).toEqual(first)
      expect(asked.mock.calls.length).toBe(times)
    } finally {
      asked.mockRestore()
    }
  })
})

describe('a day that is typed', () => {
  it('is one when all of its year is there', () => {
    expect(['2', '20', '202', '2027', '20277', '1899'].map((y) => isDay(`${y.padStart(4, '0')}-01-05`))).toEqual([false, false, false, true, false, false])
    expect([isDay('1998-06-30'), isDay('2100-01-01'), isDay('')]).toEqual([true, true, false])
  })
  it('has the nearest year where only the end of it was put in', () => {
    const left = (v: string) => dayTyped(v, '2026-12-29')
    expect(['2027-01-05', '0027-01-05', '0046-01-05', '0047-01-05', '0098-06-30', '0028-02-29', '0000-02-29'].map(left)).toEqual(['2027-01-05', '2027-01-05', '2046-01-05', '1947-01-05', '1998-06-30', '2028-02-29', '2000-02-29'])
    // near the end of the century, the next one is not far off
    expect(dayTyped('0003-01-05', '2091-01-01')).toBe('2103-01-05')
  })
  it('is none with any other year', () => {
    expect(['', '0202-01-05', '0002-13', '20277-01-05', '9999-12-31', 'soon'].map((v) => dayTyped(v, '2026-12-29'))).toEqual(['', '', '', '', '', ''])
  })
})

describe('a day in a list that goes back for years', () => {
  it('has its year where that is not this one', () => {
    expect([dated('2027-01-05', '2027-02-10'), dated('2026-12-28', '2027-02-10'), dated('2025-01-05', '2027-02-10')]).toEqual(['5 Jan', '28 Dec 2026', '5 Jan 2025'])
  })
})

describe('two things at the same time', () => {
  const x = { starts: '2027-01-04T08:00:00.000Z', ends: '2027-01-04T12:00:00.000Z' }
  it('share some of it', () => {
    expect(meets(x, { starts: '2027-01-04T11:59:00.000Z', ends: '2027-01-04T13:00:00.000Z' })).toBe(true)
    expect(meets(x, { starts: '2027-01-04T09:00:00.000Z', ends: '2027-01-04T10:00:00.000Z' })).toBe(true)
  })
  it('do not when one starts as the other ends, however an account spells the moment', () => {
    expect(meets(x, { starts: '2027-01-04T12:00:00+00:00', ends: '2027-01-04T13:00:00+00:00' })).toBe(false)
    expect(meets({ starts: '2027-01-04T12:00:00+00:00', ends: '2027-01-04T13:00:00+00:00' }, x)).toBe(false)
  })
  it('do when one of them is still going on', () => {
    const now = Date.parse('2027-01-04T14:00:00Z')
    expect(meets({ starts: '2027-01-04T07:00:00Z', ends: null }, x, now)).toBe(true)
    expect(meets({ starts: '2027-01-04T12:00:00Z', ends: null }, x, now)).toBe(false)
  })
})
