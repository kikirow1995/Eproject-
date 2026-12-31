import { describe, expect, it } from 'vitest'
import { howFarAlong } from './steady'

// a table with 100 px of columns that stay in sight, and an edge at 454
const [FROM, TO] = [100, 454]

describe('a box that a wider column has pushed along', () => {
  it('is brought back to where it was pressed', () => {
    expect(howFarAlong(381, 533, 571, FROM, TO)).toBe(152)
  })
  it('is left where it is when it has not moved', () => {
    expect(howFarAlong(200, 200, 238, FROM, TO)).toBe(0)
  })
  it('comes out from under the columns that stay in sight', () => {
    expect(192 - howFarAlong(40, 192, 230, FROM, TO)).toBe(FROM)
  })
  it('does not go over the edge', () => {
    expect(620 - howFarAlong(430, 582, 620, FROM, TO)).toBe(TO)
  })
  it('shows the beginning of one that is wider than there is room for', () => {
    expect(150 - howFarAlong(150, 150, 600, FROM, TO)).toBe(FROM)
  })
})
