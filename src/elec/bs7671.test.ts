import { describe, expect, it } from 'vitest'
import { lengthFrom, maxZs, mvPerAm, OCPD_TYPE, parseReading, ratedAs, readingText, setDevice } from './bs7671'
import type { Ocpd } from '../model/types'

describe('table values checked against the book', () => {
  it('takes 25 mm² two-core 90 °C cable at its z value, 1.90 mV/A/m, not at r alone', () => {
    expect(mvPerAm('swa90', 25, 1)).toBe(1.9)
  })

  it('holds a type D breaker to 10 × In for 5 s and 20 × In for 0.4 s', () => {
    expect(maxZs({ type: 'MCB', curve: 'D', rating: 32, ka: 10 }, 5)).toBe(0.68)
    expect(maxZs({ type: 'MCB', curve: 'D', rating: 32, ka: 10 }, 0.4)).toBe(0.34)
  })
})

describe('older devices', () => {
  const old = (type: Ocpd['type'], rating: number, curve: Ocpd['curve'] = 'B'): Ocpd => ({ type, curve, rating, ka: 0 })

  it('holds a breaker to BS 3871 to 4, 7 or 10 × its rating, whichever time it is given', () => {
    for (const time of [0.4, 5] as const) {
      expect((['1', '2', '3'] as const).map((n) => maxZs(old('BS3871', 10, n), time))).toEqual([5.46, 3.12, 2.19])
      expect((['1', '2', '3'] as const).map((n) => maxZs(old('BS3871', 30, n), time))).toEqual([1.82, 1.04, 0.73])
    }
  })

  it('has no figure for a type 4, which may take anything from 10 to 50 ×: the maker’s is the only one', () => {
    expect(maxZs(old('BS3871', 30, '4'), 0.4)).toBeUndefined()
    expect(maxZs({ ...old('BS3871', 30, '4'), maxZs: 0.15 }, 0.4)).toBe(0.15)
  })

  it('has the last figures the tables gave for a BS 1361 fuse, with Cmin taken off them', () => {
    const were = { 0.4: { 5: 10.45, 15: 3.28, 20: 1.7, 30: 1.15 }, 5: { 5: 16.4, 15: 5, 20: 2.8, 30: 1.84, 45: 0.96 } }
    for (const time of [0.4, 5] as const) for (const [a, z] of Object.entries(were[time])) expect(maxZs(old('BS1361', Number(a)), time)! / (z * 0.95), `${a} A in ${time} s`).toBeCloseTo(1, 2)
    // past those there is nothing to go by
    expect([maxZs(old('BS1361', 45), 0.4), maxZs(old('BS1361', 60), 5)]).toEqual([undefined, undefined])
  })

  it('has a 45 A rewirable fuse', () => {
    expect([maxZs(old('BS3036', 45), 0.4), maxZs(old('BS3036', 45), 5)]).toEqual([0.56, 1.51])
  })

  it('knows a fuse from a breaker, and says what each is marked with', () => {
    expect((['MCB', 'RCBO', 'MCCB', 'BS3871', 'BS1361', 'BS3036', 'BS88-2'] as const).map((t) => !!OCPD_TYPE[t].fuse)).toEqual([false, false, false, false, true, true, true])
    expect([ratedAs(old('MCB', 32)), ratedAs(old('BS3871', 32, '2')), ratedAs(old('BS3036', 30)), ratedAs(old('MCCB', 100))]).toEqual(['B32', 'type 2 32 A', '30 A', '100 A'])
  })
})

describe('what is typed in a reading box', () => {
  it('takes what a tester shows, and words in place of a reading', () => {
    expect(parseReading('ohm', '0,35')).toBe(0.35)
    expect(parseReading('ohm', '0.35 Ω')).toBe(0.35)
    expect(parseReading('ohm', '')).toBeUndefined()
    for (const s of ['OL', 'ol', 'O/L', 'open', '>1999', '> 999']) expect(parseReading('ohm', s), s).toBe(2000)
    for (const s of ['>999', '999', 'OL', '>1000']) expect(parseReading('ir', s), s).toBe(999)
    // a tester that stops at 200 MΩ: what is known is 200
    expect(parseReading('ir', '>200')).toBe(200)
    // a thousand megohms, and not one of them: nothing else that is measured comes to that
    expect(['1,000', '1,000 MΩ', '>1,000', '0,500', '1,5'].map((s) => parseReading('ir', s))).toEqual([1000, 1000, 999, 0.5, 1.5])
    expect(parseReading('ohm', '1,000')).toBe(1)
    expect(parseReading('ms', '>300')).toBe(301)
    expect(parseReading('ohm', 'n/a')).toBe('N/A')
    expect(parseReading('ir', 'lim')).toBe('LIM')
    // part-way through typing it is not a reading yet
    for (const s of ['>', '>1', 'O', 'n', '.', '1.2.3', '-1']) expect(parseReading('ohm', s), s).toBeNull()
  })

  it('writes the ends of the scale the way the tester does', () => {
    expect(readingText('ohm', 0.4)).toBe('0.40')
    expect(readingText('ohm', 2000)).toBe('>1999')
    expect(readingText('ir', 999)).toBe('>999')
    expect(readingText('ir', 1.5)).toBe('1.5')
    expect(readingText('ms', 21)).toBe('21')
    expect(readingText('ohm', undefined)).toBe('')
  })

  it('gives the length of a run from what it reads', () => {
    expect(lengthFrom((20 * (7.41 + 12.1)) / 1000, 2.5, 1.5)).toBeCloseTo(20, 9)
    expect(lengthFrom((50 * 7.41) / 1000, 2.5)).toBeCloseTo(50, 9)
  })
})

describe('changing a device', () => {
  it('brings its own breaking capacity, and leaves a maker’s Zs behind', () => {
    const o = { type: 'MCCB' as const, curve: 'B' as const, rating: 63, ka: 25, maxZs: 0.4 }
    setDevice(o, { type: 'BS88-2' as never })
    expect(o).toEqual({ type: 'BS88-2', curve: 'B', rating: 63, ka: 80 })
    // one that was typed in is kept
    const m = { type: 'MCB' as const, curve: 'B' as const, rating: 32, ka: 10 }
    setDevice(m, { type: 'RCBO' as never })
    expect(m.ka).toBe(10)
  })

  it('takes the nearest there is in the other sort, of its rating and its type', () => {
    const o: Ocpd = { type: 'RCBO', curve: 'C', rating: 32, ka: 6 }
    setDevice(o, { type: 'BS3036' })
    expect([o.rating, o.ka]).toEqual([30, 2])
    setDevice(o, { type: 'BS3871' })
    // what it can break is marked on it, and there is no usual one
    expect([o.rating, o.curve, o.ka]).toEqual([30, '3', 0])
    setDevice(o, { type: 'MCB' })
    expect([o.rating, o.curve, o.ka]).toEqual([32, 'C', 6])
    const from = (rating: number, type: Ocpd['type']) => {
      const x: Ocpd = { type: 'MCB', curve: 'B', rating, ka: 6 }
      setDevice(x, { type })
      return x.rating
    }
    expect([6, 10, 16, 20, 32, 40].map((a) => from(a, 'BS3036'))).toEqual([5, 15, 15, 20, 30, 45])
    expect([6, 16, 32, 50].map((a) => from(a, 'BS88-3'))).toEqual([5, 16, 32, 45])
    // one that is given with it is the one it has
    setDevice(o, { type: 'BS1361', rating: 20 })
    expect(o.rating).toBe(20)
  })

  it('never leaves a letter on an older breaker, or a number on a newer one', () => {
    const o: Ocpd = { type: 'MCB', curve: 'B', rating: 20, ka: 6 }
    setDevice(o, { type: 'BS3871', curve: 'B', rating: 20 })
    expect(o.curve).toBe('2')
    setDevice(o, { type: 'MCB', curve: '2', rating: 20 })
    expect(o.curve).toBe('B')
  })
})
