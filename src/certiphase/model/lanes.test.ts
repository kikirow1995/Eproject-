import { describe, expect, it } from 'vitest'
import { hoursFor, sideBySide, spanOn } from './lanes'

const v = (starts: string, ends: string, all_day = false) => ({ starts: `${starts}:00.000Z`, ends: `${ends}:00.000Z`, all_day })
const put = (...of: [string, number, number][]) => Object.fromEntries(sideBySide(of.map(([x, from, to]) => ({ x, from, to }))).map((p) => [p.x, [p.lane, p.of, p.wide]]))

describe('a day that is drawn by the hour', () => {
  it('takes up what is on that day of it, and no less than can be pressed', () => {
    expect(spanOn(v('2027-01-05T08:00', '2027-01-05T12:15'), '2027-01-05')).toEqual([480, 735])
    expect(spanOn(v('2027-01-05T08:00', '2027-01-05T08:10'), '2027-01-05')).toEqual([480, 510])
    expect(spanOn(v('2027-01-05T22:00', '2027-01-06T02:00'), '2027-01-05')).toEqual([1320, 1440])
    expect(spanOn(v('2027-01-05T22:00', '2027-01-06T02:00'), '2027-01-06')).toEqual([0, 120])
    expect(spanOn(v('2027-01-05T00:00', '2027-01-05T23:59', true), '2027-01-05')).toEqual([0, 1440])
  })
  it('puts one after another under each other, and two at once side by side', () => {
    expect(put(['a', 480, 600], ['b', 600, 720])).toEqual({ a: [0, 1, 1], b: [0, 1, 1] })
    expect(put(['a', 480, 600], ['b', 540, 720])).toEqual({ a: [0, 2, 1], b: [1, 2, 1] })
  })
  it('uses a place again once it is free, and lets one be as wide as there is room for', () => {
    // a is there all day; b and c are at once in the morning; d has the afternoon to itself beside a
    expect(put(['a', 480, 1000], ['b', 480, 600], ['c', 500, 600], ['d', 700, 800])).toEqual({ a: [0, 3, 1], b: [1, 3, 1], c: [2, 3, 1], d: [1, 3, 2] })
  })
  it('is drawn for the usual hours, and for more where there is something in them', () => {
    expect(hoursFor([])).toEqual([420, 1080])
    expect(hoursFor([[390, 500], [1000, 1150]])).toEqual([360, 1200])
  })
})
