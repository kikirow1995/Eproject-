import { describe, expect, it } from 'vitest'
import { days } from './aiDays'

describe('what went in and what was used', () => {
  it('puts what was used on one day together, and leaves what was put in as it is', () => {
    const at = (day: number, h: number) => new Date(2026, 11, day, h).toISOString()
    const got = days([
      { id: 6, at: at(28, 15), what: 'used', pence: -3.2, said: '' },
      { id: 5, at: at(28, 9), what: 'used', pence: -41.5, said: '' },
      { id: 4, at: at(27, 18), what: 'bought', pence: 2000, said: '' },
      { id: 3, at: at(27, 17), what: 'used', pence: -12, said: '' },
      { id: 2, at: at(27, 9), what: 'given', pence: -100, said: '' },
      { id: 1, at: at(26, 9), what: 'given', pence: 500, said: 'To try it with' },
    ])
    expect(got.map((x) => [x.words, Math.round(x.pence * 10) / 10])).toEqual([
      ['Used', -44.7],
      ['Put in by card', 2000],
      ['Used', -12],
      ['Taken back', -100],
      ['Given to you: To try it with', 500],
    ])
  })
  it('keeps what was used before and after some more went in on one day apart', () => {
    const at = (h: number) => new Date(2026, 11, 28, h).toISOString()
    const got = days([
      { id: 3, at: at(15), what: 'used', pence: -3, said: '' },
      { id: 2, at: at(12), what: 'bought', pence: 1000, said: '' },
      { id: 1, at: at(9), what: 'used', pence: -4, said: '' },
    ])
    expect(got.map((x) => x.pence)).toEqual([-3, 1000, -4])
    expect(new Set(got.map((x) => x.key)).size).toBe(3)
  })
  it('leaves out what came to nothing', () => {
    expect(days([{ id: 1, at: new Date().toISOString(), what: 'used', pence: 0, said: '' }])).toEqual([])
  })
})
