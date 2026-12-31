import { describe, expect, it } from 'vitest'
import { profits } from './profit'
import { hourOn, rateOn, ratesOf } from './rates'
import { type All, nothing, type Rate } from './types'

let n = 0
const rate = (from_on: string, hour_pence: number, cost_pence = 0, staff_id = 'ann'): Rate => ({ id: `r${++n}`, created_at: '', updated_at: '', staff_id, from_on, hour_pence, cost_pence })
/** Ann had £20.00 from the first of January, and £21.50 from Wednesday 10 March. */
const two = [rate('2027-01-01', 2000, 2600), rate('2027-03-10', 2150, 2795)]
const with_ = (rates: Rate[], more: Partial<All> = {}): All => ({ ...nothing(), rates: Object.fromEntries(rates.map((r) => [r.id, r])), ...more })

describe('what an hour is worth', () => {
  it('goes by the last rate from that day or before', () => {
    expect(['2027-01-01', '2027-03-09', '2027-03-10', '2028-01-01'].map((d) => rateOn(two, d, 'hour_pence'))).toEqual([2000, 2000, 2150, 2150])
    expect(['2027-03-09', '2027-03-10'].map((d) => rateOn(two, d, 'cost_pence'))).toEqual([2600, 2795])
  })
  it('is the first there is for a day from before there were any, since that is what was gone by then', () => {
    expect(rateOn(two, '2026-06-01', 'hour_pence')).toBe(2000)
    // one that says nothing yet is no rate: it is the first that does
    expect(rateOn([rate('2027-01-01', 0), rate('2027-02-01', 1800)], '2027-01-15', 'hour_pence')).toBe(1800)
    expect(rateOn([], '2027-01-15', 'hour_pence')).toBe(0)
  })
  it('can go back to nothing, for somebody who is no longer paid by the hour', () => {
    expect(rateOn([rate('2027-01-01', 1800), rate('2027-02-01', 0)], '2027-02-01', 'hour_pence')).toBe(0)
  })
  it('is each person’s own, in turn, however they were put in', () => {
    const all = with_([two[1], rate('2027-02-01', 1535, 0, 'ben'), two[0]])
    expect(ratesOf(all, 'ann').map((r) => r.from_on)).toEqual(['2027-01-01', '2027-03-10'])
    expect(['ann', 'ben', 'cat'].map((who) => hourOn(all, who, '2027-03-12', 'hour_pence'))).toEqual([2150, 1535, 0])
  })
  it('is what their profile says where the account has no place for rates', () => {
    const all = with_([], { pay: { ann: { id: 'ann', created_at: '', updated_at: '', hour_pence: 1900, cost_pence: 2500 } } } as unknown as Partial<All>)
    expect([hourOn(all, 'ann', '2020-01-01', 'hour_pence'), hourOn(all, 'ann', '2027-03-12', 'cost_pence')]).toEqual([1900, 2500])
    // and never where there are some: those are from when it was changed
    expect(hourOn({ ...all, rates: with_(two).rates }, 'ann', '2027-03-01', 'hour_pence')).toBe(2000)
  })
})

it('costs a job what an hour cost on the day, so a rise changes nothing that was done before it', () => {
  const time = (id: string, day: string) => ({ id, staff_id: 'ann', job_id: 'j', kind: 'job', starts: `${day}T09:00:00.000Z`, ends: `${day}T11:00:00.000Z`, break_mins: 0 })
  const all = with_(two, { jobs: { j: { id: 'j', status: 'finished' } }, times: { a: time('a', '2027-03-09'), b: time('b', '2027-03-10') } } as unknown as Partial<All>)
  // two hours at £26.00 and two at £27.95
  expect(profits(all).get('j')).toMatchObject({ labour: 5200 + 5590, hours: 4, short: false })
})
