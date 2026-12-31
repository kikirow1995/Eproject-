// What has been typed by anybody comes out of a spreadsheet as the words that it was.

import { describe, expect, it } from 'vitest'
import { csvOf } from './csv'

const line = (...row: (string | number | null | undefined)[]) => csvOf(['a'], [row]).split('\r\n').slice(1).join('\r\n')

describe('a list saved as a spreadsheet', () => {
  it('keeps numbers as numbers, and a gap for what is not there', () => {
    expect(line('Sam Carter', 20.33, -5, 0, null, undefined, '-12.50', '1,250')).toBe('Sam Carter,20.33,-5,0,,,-12.50,"1,250"')
    // as it is dialled
    expect(line('01632 960123', '+44 1632 960123')).toBe('01632 960123,+44 1632 960123')
  })
  it('keeps commas, quotes and more than one line in their own box', () => {
    expect(line('6 mm² cable, 25 m', 'the "old" board', 'one\ntwo')).toBe('"6 mm² cable, 25 m","the ""old"" board","one\ntwo"')
  })
  it('has nothing in it that a spreadsheet would work out or fetch', () => {
    for (const t of ['=1+1', '+1+1', '-1+1', '-2 to be returned', '@SUM(A1)', '\t=1', '-', '=HYPERLINK("https://example.com")']) expect([t, line(t).replace(/^"/, '')[0]]).toEqual([t, "'"])
  })
})
