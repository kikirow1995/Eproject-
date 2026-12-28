import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Requested, Suits } from '../host'
import { isAsking, onDates, suitName } from './requested'

const on = (day: string, half: Suits['half'] = ''): Suits => ({ day, half })
const ask = (id: string, more: Partial<Requested> = {}): Requested => ({ id, title: id, kind: 'New work', who: 'Pat Lowe', phone: '', place: '', details: '', priority: false, dated: true, days: [], offers: [], moving: null, answer: '', ...more })

describe('what customers have requested, in the calendar', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-01-10T09:00:00Z') }))

  it('is on every date that would suit them, and not on one that has gone by', () => {
    const dates = onDates([ask('a', { days: [on('2027-01-09'), on('2027-01-14', 'am'), on('2027-01-15')] }), ask('b', { days: [on('2027-01-14')] })])
    expect([...dates].map(([day, list]) => [day, list.map((x) => x.r.id)])).toEqual([['2027-01-14', ['a', 'b']], ['2027-01-15', ['a']]])
  })
  it('is on the dates they have been offered once there are any, and no longer on the ones they asked for', () => {
    const r = ask('a', { days: [on('2027-01-14')], offers: [on('2027-01-20'), on('2027-01-21', 'pm')] })
    expect([...onDates([r]).keys()]).toEqual(['2027-01-20', '2027-01-21'])
    expect([isAsking(r), isAsking(ask('b'))]).toEqual([false, true])
  })
  it('says a date with its half', () => {
    expect([suitName(on('2027-01-14')), suitName(on('2027-01-14', 'am')), suitName(on('2027-01-15', 'pm'))]).toEqual(['Thu 14 Jan', 'Thu 14 Jan, morning', 'Fri 15 Jan, afternoon'])
  })
})
