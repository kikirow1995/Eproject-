import { describe, expect, it } from 'vitest'
import { periodOf } from './bonus'
import { earnedIn, endedOf, leaving, owedBonuses, pausesOf, periodsOf, switched } from './owed'
import { type All, type Award, type Bonus, type Choices, type Job, type Staff, TABLES } from './types'
import { at } from './when'

// Thursday 4 February 2027. A scheme that was made on Wednesday 6 January pays £20 for three jobs in a week.
const DAY = '2027-02-04'
const staff = (id: string, x: Partial<Staff> = {}): Staff => ({ id, created_at: at('2026-11-02', '09:00'), updated_at: '', name: id, title: '', above: null, phone: '', colour: 0, photo: null, boss: false, active: true, papers: true, ...x })
const scheme = (x: Partial<Bonus> = {}): Bonus => ({ id: 'b', created_at: at('2027-01-06', '10:00'), updated_at: at('2027-01-06', '10:00'), name: 'Jobs completed', metric: 'jobs', period: 'week', who: 'each', staff: [], steps: [{ at: 3, pence: 2000 }], pays: 'top', per_pence: 0, paid_by: 'wages', paid_how: '', unit: '', at_least: 0, note: '', icon: '', active: true, off_on: null, sort: 0, checks: [], ...x })
/** So many jobs that somebody finished on a day. */
const done = (who: string, day: string, n: number): Job[] => Array.from({ length: n }, (_, i) => ({ id: `${who} ${day} ${i}`, status: 'finished', finished_at: at(day, '15:00'), finished_by: who, staff: [who], returns: 0, due_on: null }) as unknown as Job)
const award = (staff_id: string, from_on: string, to_on: string, x: Partial<Award> = {}): Award => ({ id: `${staff_id} ${from_on}`, created_at: at(to_on, '18:00'), updated_at: '', staff_id, bonus_id: 'b', title: '', note: '', pence: 2000, paid_by: 'wages', paid_how: '', from_on, to_on, paid_on: null, by_id: null, ...x })
const world = (x: { [T in keyof All]?: { id: string }[] } = {}, left: Choices['left'] = {}, paused?: Choices['paused']): All =>
  Object.fromEntries(TABLES.map((t) => [t, Object.fromEntries((x[t] ?? (t === 'settings' ? [{ id: 's', data: { left, paused } }] : [])).map((r) => [r.id, r]))])) as unknown as All
const team = [staff('sam'), staff('jo'), staff('boss', { boss: true })]
const jobs = [...done('sam', '2027-01-08', 3), ...done('sam', '2027-01-20', 4), ...done('sam', '2027-01-29', 3), ...done('sam', '2027-02-02', 5), ...done('jo', '2027-01-13', 3), ...done('jo', '2027-01-20', 2)]
const said = (all: All) => owedBonuses(all, DAY).map((x) => [x.s.id, x.p.from, x.r.pence])

describe('bonuses earned and not given', () => {
  it('finds every week since the scheme was made, and not only the last', () => {
    // Sam did three in the week of the 4th, four in that of the 18th and three in that of the 25th. Jo did three in that of the 11th
    expect(said(world({ staff: team, bonuses: [scheme()], jobs }))).toEqual([['sam', '2027-01-25', 2000], ['sam', '2027-01-18', 2000], ['jo', '2027-01-11', 2000], ['sam', '2027-01-04', 2000]])
  })
  it('has nothing for a week that has been given, or has been left out', () => {
    const all = world({ staff: team, bonuses: [scheme()], jobs, awards: [award('sam', '2027-01-18', '2027-01-24')] }, { 'b jo': ['2027-01-11'] })
    expect(said(all)).toEqual([['sam', '2027-01-25', 2000], ['sam', '2027-01-04', 2000]])
    // but they are still there for whoever looks at that week
    const week = (day: string) => earnedIn(all, periodOf('week', day), DAY).map((x) => [x.s.id, !!x.given, x.left])
    expect(week('2027-01-18')).toEqual([['sam', true, false]])
    expect(week('2027-01-11')).toEqual([['jo', false, true]])
    // a week that is not over, or was before the scheme was made, is not there to be looked at
    expect([week(DAY), week('2026-12-28')]).toEqual([[], []])
  })
  it('has nothing for a week that is withheld, whether it is in the table for that or where an older version of the app put it', () => {
    const withheld = [{ id: 'w', bonus_id: 'b', staff_id: 'sam', from_on: '2027-01-18' }]
    const both = world({ staff: team, bonuses: [scheme()], jobs, withheld }, { 'b jo': ['2027-01-11'] })
    expect(said(both)).toEqual([['sam', '2027-01-25', 2000], ['sam', '2027-01-04', 2000]])
    expect(earnedIn(both, periodOf('week', '2027-01-18'), DAY).map((x) => [x.s.id, x.left])).toEqual([['sam', true]])
    // the one table by itself, and somebody else's or another scheme's is no different to it
    expect(said(world({ staff: team, bonuses: [scheme()], jobs, withheld: [...withheld, { id: 'x', bonus_id: 'c', staff_id: 'sam', from_on: '2027-01-25' }] as never }))).toHaveLength(3)
  })
  it('leaves out what is not to be given, and has it back', () => {
    const all = world({ staff: team, bonuses: [scheme()], jobs })
    const owed = owedBonuses(all, DAY)
    const every = leaving(undefined, owed, true)
    expect(every).toEqual({ 'b sam': ['2027-01-04', '2027-01-18', '2027-01-25'], 'b jo': ['2027-01-11'] })
    expect(said(world({ staff: team, bonuses: [scheme()], jobs }, every))).toEqual([])
    expect(leaving(every, owed.filter((x) => x.s.id === 'jo' || x.p.from === '2027-01-18'), false)).toEqual({ 'b sam': ['2027-01-04', '2027-01-25'] })
    expect(leaving(every, owed, false)).toEqual({})
    // twice is no different, and what is there of somebody else’s stays
    expect(leaving({ ...every, 'c jo': ['2027-02-01'] }, owed, true)).toEqual({ ...every, 'c jo': ['2027-02-01'] })
  })
  it('has nothing for when a scheme was switched off, once it is on again', () => {
    // rested from Tuesday the 12th to Tuesday the 26th: the week in between is not owed, and those that it was on for some of are
    const paused = { b: [{ from: '2027-01-12', to: '2027-01-26' }] }
    const on = scheme({ updated_at: at('2027-01-26', '09:00') })
    expect(said(world({ staff: team, bonuses: [on], jobs }, {}, paused))).toEqual([['sam', '2027-01-25', 2000], ['jo', '2027-01-11', 2000], ['sam', '2027-01-04', 2000]])
    expect(periodsOf(world({ bonuses: [on] }, {}, paused), DAY).map((p) => p.from)).toEqual(['2027-01-25', '2027-01-11', '2027-01-04'])
    // it is no different for somebody else’s
    expect(periodsOf(world({ bonuses: [on] }, {}, { other: paused.b }), DAY)).toHaveLength(4)
  })
  it('goes by the day a scheme was switched off, though it has been changed since', () => {
    const off = scheme({ active: false, updated_at: at('2027-02-03', '17:00') })
    expect(endedOf(off, DAY, { b: [{ from: '2027-01-12' }] }).map((p) => p.from)).toEqual(['2027-01-11', '2027-01-04'])
  })
  it('keeps when a scheme was switched off and on', () => {
    const b = scheme()
    const off = switched(pausesOf(undefined, b), false, '2027-01-12')
    expect(off).toEqual([{ from: '2027-01-12' }])
    const inactive = { ...b, active: false, updated_at: at('2027-01-30', '09:00') }
    expect(pausesOf({ b: off }, inactive)).toEqual(off)
    expect(switched(off, true, '2027-01-26')).toEqual([{ from: '2027-01-12', to: '2027-01-26' }])
    // off and straight on again was nothing
    expect(switched(off, true, '2027-01-12')).toEqual([])
    // switched off by an older version, all there is to go by is when it was last changed
    expect(switched(pausesOf(undefined, inactive), true, '2027-02-03')).toEqual([{ from: '2027-01-30', to: '2027-02-03' }])
    // and on again by one, when it is not known
    expect(pausesOf({ b: off }, b)).toEqual([])
    // a second time
    expect(switched([{ from: '2027-01-12', to: '2027-01-26' }], false, '2027-02-04')).toEqual([{ from: '2027-01-12', to: '2027-01-26' }, { from: '2027-02-04' }])
  })
  it('goes by the day that is with a scheme that was switched off, before the day that it was last changed', () => {
    const off = scheme({ active: false, off_on: '2027-01-12', updated_at: at('2027-02-03', '17:00') })
    expect(endedOf(off, DAY).map((p) => p.from)).toEqual(['2027-01-11', '2027-01-04'])
    expect(switched(pausesOf(undefined, off), true, '2027-02-03')).toEqual([{ from: '2027-01-12', to: '2027-02-03' }])
  })
  it('has what was earned up to when a scheme was switched off, and nothing after it', () => {
    const off = scheme({ active: false, updated_at: at('2027-01-20', '17:00') })
    expect(endedOf(off, DAY).map((p) => p.from)).toEqual(['2027-01-18', '2027-01-11', '2027-01-04'])
    expect(said(world({ staff: team, bonuses: [off], jobs }))).toEqual([['sam', '2027-01-18', 2000], ['jo', '2027-01-11', 2000], ['sam', '2027-01-04', 2000]])
  })
  it('has nothing from before the scheme was made, or for the week that it is', () => {
    const p = periodsOf(world({ bonuses: [scheme()] }), DAY)
    expect([p.length, p[0].from, p.at(-1)!.from]).toEqual([4, '2027-01-25', '2027-01-04'])
    expect(periodsOf(world({ bonuses: [scheme({ created_at: at(DAY, '08:00') })] }), DAY)).toEqual([])
  })
  it('gives what a team has earned to whoever was in it at the time', () => {
    const people = [staff('sam'), staff('new', { created_at: at('2027-01-25', '09:00') }), staff('old', { active: false }), staff('gone', { active: false }), staff('boss', { boss: true })]
    const all = world({ staff: people, people: [{ id: 'old', left_on: '2027-01-15', started_on: null }] as never, bonuses: [scheme({ who: 'team' })], jobs })
    expect(owedBonuses(all, DAY).map((x) => [x.s.id, x.p.from])).toEqual([['new', '2027-01-25'], ['sam', '2027-01-25'], ['sam', '2027-01-18'], ['old', '2027-01-11'], ['sam', '2027-01-11'], ['old', '2027-01-04'], ['sam', '2027-01-04']])
  })
  it('still has what somebody earned by themselves before they left', () => {
    expect(said(world({ staff: [staff('sam', { active: false })], bonuses: [scheme()], jobs })).map(([, from]) => from)).toEqual(['2027-01-25', '2027-01-18', '2027-01-04'])
  })
  it('does not pay for a week again where the month it is in was given, before the scheme was changed to every week', () => {
    expect(said(world({ staff: team, bonuses: [scheme()], jobs, awards: [award('sam', '2027-01-01', '2027-01-31')] }))).toEqual([['jo', '2027-01-11', 2000]])
  })
})
