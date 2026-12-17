import { describe, expect, it } from 'vitest'
import { maxZs, mvPerAm } from './bs7671'

describe('table values checked against the book', () => {
  it('takes 25 mm² two-core 90 °C cable at its z value, 1.90 mV/A/m, not at r alone', () => {
    expect(mvPerAm('swa90', 25, 1)).toBe(1.9)
  })

  it('holds a type D breaker to 10 × In for 5 s and 20 × In for 0.4 s', () => {
    expect(maxZs({ type: 'MCB', curve: 'D', rating: 32, ka: 10 }, 5)).toBe(0.68)
    expect(maxZs({ type: 'MCB', curve: 'D', rating: 32, ka: 10 }, 0.4)).toBe(0.34)
  })
})
