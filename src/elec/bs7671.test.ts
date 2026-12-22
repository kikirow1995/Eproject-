import { describe, expect, it } from 'vitest'
import { lengthFrom, maxZs, mvPerAm, parseReading, readingText, setDevice } from './bs7671'

describe('table values checked against the book', () => {
  it('takes 25 mm² two-core 90 °C cable at its z value, 1.90 mV/A/m, not at r alone', () => {
    expect(mvPerAm('swa90', 25, 1)).toBe(1.9)
  })

  it('holds a type D breaker to 10 × In for 5 s and 20 × In for 0.4 s', () => {
    expect(maxZs({ type: 'MCB', curve: 'D', rating: 32, ka: 10 }, 5)).toBe(0.68)
    expect(maxZs({ type: 'MCB', curve: 'D', rating: 32, ka: 10 }, 0.4)).toBe(0.34)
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
})
