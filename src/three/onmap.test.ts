import { describe, expect, it } from 'vitest'
import { between, beyond, letOut } from './onmap'

// a house from 0, 0 to 10, 8, and the little that is shown round it
const house = { minX: -1.25, minY: -1.25, maxX: 11.25, maxY: 9.25 }

describe('what the small map takes in', () => {
  it('stays as it is for as long as they are indoors', () => {
    for (const at of [{ x: 0, z: 0 }, { x: 5, z: 4 }, { x: 10, z: 8 }, null, undefined]) expect(beyond(house, at)).toEqual([0, 0, 0, 0])
    expect(letOut(house, [0, 0, 0, 0])).toEqual({ x: -1.25, y: -1.25, w: 12.5, h: 10.5 })
  })
  it('is let out on the side they are past, with room to spare, a few metres at a time', () => {
    expect(beyond(house, { x: 5, z: -0.4 })).toEqual([0, 4, 0, 0])
    expect(beyond(house, { x: 5, z: -3 })).toEqual([0, 4, 0, 0])
    expect(beyond(house, { x: 5, z: -3.4 })).toEqual([0, 8, 0, 0])
    for (let d = -0.9; d < 40; d += 0.37) {
      const [l, t, r, b] = beyond(house, { x: house.maxX + d, z: house.maxY + d })
      expect([l, t]).toEqual([0, 0])
      for (const m of [r, b]) expect(m - d).toBeGreaterThanOrEqual(2 - 1e-9)
      for (const m of [r, b]) expect(m - d).toBeLessThanOrEqual(6)
    }
    expect(letOut(house, [4, 0, 0, 8])).toEqual({ x: -5.25, y: -1.25, w: 16.5, h: 18.5 })
  })
  it('goes from the one to the other without a leap', () => {
    const a = letOut(house, [0, 0, 0, 0])
    const b = letOut(house, [0, 8, 0, 0])
    expect(between(a, b, 0)).toEqual(a)
    expect(between(a, b, 1)).toEqual(b)
    let last = a.h
    for (let k = 0; k <= 1.0001; k += 1 / 22) {
      const h = between(a, b, Math.min(1, k)).h
      expect(h - last).toBeGreaterThanOrEqual(0)
      expect(h - last).toBeLessThan(0.6)
      last = h
    }
  })
})
