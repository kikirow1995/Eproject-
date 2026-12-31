import { describe, expect, it } from 'vitest'
import { isNumeral, numberIn } from './kit'

describe('a number that is typed', () => {
  it('is what was meant by it, wherever the comma is', () => {
    for (const [t, n] of [['40', 40], ['12.5', 12.5], ['12,5', 12.5], ['1,250', 1250], ['1,250.5', 1250.5], ['12,000', 12000], ['1,000,000', 1000000], ['0,125', 0.125], ['1,25', 1.25], [' 7 ', 7], ['.5', 0.5], ['5.', 5]] as const) expect([t, numberIn(t)]).toEqual([t, n])
  })
  it('can stand there while it is typed, and what cannot become one is not taken', () => {
    for (const t of ['', '.', ',', '2', '2,', '2,3', '2.', '2.3', '1,250']) expect([t, isNumeral(t)]).toEqual([t, true])
    for (const t of ['a', '2a', '-2', '2.3.1', '1,2,3', ' ']) expect([t, isNumeral(t)]).toEqual([t, false])
  })
  it('is none, where it is not one yet', () => {
    for (const t of ['', ' ', '-', '.', 'ten', '1,2,3', '12m']) expect([t, numberIn(t)]).toEqual([t, undefined])
  })
})
