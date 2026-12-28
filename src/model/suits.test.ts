import { describe, expect, it } from 'vitest'
import { monthsOn, readSuits, stillToCome, suitsWord, suitTitle, suitWord, weeksOf } from './suits'

const T = '2027-01-10'

describe('days that would suit', () => {
  it('reads what the account has, and nothing that is not a day', () => {
    expect(readSuits([{ day: '2027-01-14', half: 'am' }, { day: '2027-01-15' }, { day: 'soon' }, null, 'x', { day: '2027-01-16', half: 'night' }])).toEqual([
      { day: '2027-01-14', half: 'am' },
      { day: '2027-01-15', half: '' },
      { day: '2027-01-16', half: '' },
    ])
    expect(readSuits(undefined)).toEqual([])
    expect(readSuits({ day: '2027-01-14' })).toEqual([])
  })
  it('says them as they would be said', () => {
    expect(suitWord({ day: '2027-01-14', half: 'am' }, T)).toBe('Thu 14 Jan, in the morning')
    expect(suitWord({ day: '2027-01-11', half: '' }, T)).toBe('tomorrow')
    expect(suitTitle({ day: '2027-01-11', half: 'pm' }, T)).toBe('Tomorrow, afternoon')
    expect(suitsWord([{ day: '2027-01-14', half: 'am' }, { day: '2027-01-15', half: '' }], T)).toBe('Thu 14 Jan, in the morning or Fri 15 Jan')
  })
  it('leaves out what has gone by', () => {
    expect(stillToCome([{ day: '2027-01-09', half: '' }, { day: T, half: '' }, { day: '2027-02-01', half: '' }], T).map((s) => s.day)).toEqual([T, '2027-02-01'])
  })
})

describe('a month', () => {
  it('is whole weeks from Monday', () => {
    const w = weeksOf('2027-01')
    expect(w).toHaveLength(5)
    expect(w[0]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(w.at(-1)!.at(-1)).toBe('2027-01-31')
    // one that starts on a Monday and is four weeks long
    expect(weeksOf('2027-02')).toHaveLength(4)
    expect(weeksOf('2027-08')).toHaveLength(6)
    // with the clocks going back in the middle of it, no day is there twice
    expect(new Set(weeksOf('2027-10').flat()).size).toBe(35)
  })
  it('goes on over the end of a year', () => {
    expect(monthsOn('2026-12', 1)).toBe('2027-01')
    expect(monthsOn('2027-01', -1)).toBe('2026-12')
    expect(monthsOn('2027-01', 12)).toBe('2028-01')
  })
})
