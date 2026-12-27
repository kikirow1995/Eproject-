import { describe, expect, it } from 'vitest'
import { amount, isFor, isOwn, periodOf, resultFor, scoreOf } from './bonus'
import { doneOf, dueNow, isMany, keepMeasures, markOf, onDay, pays, putRight, spanOf, stands, toLookAt, waitingFor } from './checks'
import { idFor } from './ids'
import type { All, Answer, Bonus, Check, Measure, Ticked } from './types'

const p = periodOf('month', '2027-05-10')
const check = (id: string, x: Partial<Check> = {}): Check => ({ id, name: id, about: '', photo: false, pence: 0, ...x })
const bonus = (checks: Check[], x: Partial<Bonus> = {}) => ({ id: 'b', name: 'Standards', metric: 'count', unit: 'measures', period: 'month', who: 'each', staff: [], steps: [{ at: checks.length, pence: 5000 }], pays: 'top', per_pence: 0, at_least: 0, active: true, checks, ...x }) as unknown as Bonus
const answer = (check_id: string, staff_id: string, said: 'done' | 'not', said_at: string): Answer => ({ id: markOf('answer', 'b', check_id, staff_id, p.from), created_at: said_at, updated_at: said_at, bonus_id: 'b', check_id, staff_id, from_on: p.from, said, note: '', said_at })
const tick = (check_id: string, staff_id: string, passed: boolean, ticked_at: string): Ticked => ({ id: markOf('tick', 'b', check_id, staff_id, p.from), created_at: ticked_at, updated_at: ticked_at, bonus_id: 'b', check_id, staff_id, from_on: p.from, passed, reply: '', ticked_at, by_id: 'boss' })
const jobs = (staff_id: string | null, value: number): Measure => ({ staff_id, metric: 'jobs', value, of: value }) as Measure
const none = { targets: [], counts: [], answers: [], ticks: [] }

describe('a bonus with several measures', () => {
  const b = bonus([check('van'), check('tools'), check('ten jobs', { metric: 'jobs', at: 10 })])
  it('counts a measure only once the creator has ticked it off', () => {
    const at = (answers: Answer[], ticks: Ticked[], did = 0) => stands(b, 'sam', p, [jobs('sam', did)], { answers, ticks }).map((s) => s.state)
    expect(at([], [])).toEqual(['open', 'open', 'open'])
    expect(at([answer('van', 'sam', 'done', '2027-05-10T09'), answer('tools', 'sam', 'not', '2027-05-10T09')], [])).toEqual(['said', 'not', 'open'])
    expect(resultFor(b, 'sam', [jobs('sam', 9)], { ...none, answers: [answer('van', 'sam', 'done', '2027-05-10T09')] }, p).value).toBe(0)
    expect(at([answer('van', 'sam', 'done', '2027-05-10T09')], [tick('van', 'sam', true, '2027-05-11T09')], 10)).toEqual(['met', 'open', 'met'])
    // nobody else's counts, and nor does last month's
    expect(at([], [tick('van', 'jo', true, '2027-05-11T09'), { ...tick('van', 'sam', true, '2027-05-11T09'), from_on: '2027-04-01' }])).toEqual(['open', 'open', 'open'])
  })
  it('is back with them once it is returned, and waiting again when they have answered it', () => {
    const no = tick('van', 'sam', false, '2027-05-11T09')
    const state = (said_at: string) => stands(b, 'sam', p, [], { answers: [answer('van', 'sam', 'done', said_at)], ticks: [no] })[0].state
    expect(state('2027-05-10T09')).toBe('back')
    expect(state('2027-05-12T09')).toBe('said')
  })
  it('is done for the whole team by whoever does it', () => {
    const team = bonus([check('store'), check('ten jobs', { metric: 'jobs', at: 10 })], { who: 'team' })
    const all = stands(team, 'jo', p, [jobs(null, 12), jobs('jo', 2)], { answers: [answer('store', 'sam', 'done', '2027-05-10T09')], ticks: [tick('store', 'sam', true, '2027-05-11T09')] })
    expect(all.map((s) => s.state)).toEqual(['met', 'met'])
  })
  it('pays when all of them are done, or so much for each and more for all', () => {
    const ticks = [tick('van', 'sam', true, '2027-05-11T09'), tick('tools', 'sam', true, '2027-05-11T09')]
    const two = resultFor(b, 'sam', [jobs('sam', 3)], { ...none, ticks }, p)
    expect([two.value, two.pence]).toEqual([2, 0])
    expect(resultFor(b, 'sam', [jobs('sam', 10)], { ...none, ticks }, p).pence).toBe(5000)
    const each = bonus([check('van', { pence: 1000 }), check('tools', { pence: 2000 })], { steps: [{ at: 2, pence: 500 }] })
    expect(resultFor(each, 'sam', [], { ...none, ticks: ticks.slice(0, 1) }, p).pence).toBe(1000)
    expect(resultFor(each, 'sam', [], { ...none, ticks }, p).pence).toBe(3500)
    expect(pays(each, stands(each, 'sam', p, [], none)).most).toBe(3500)
    expect(amount(b, 2)).toBe('2 of 3 measures')
    expect([isMany(b), isMany(bonus([]))]).toEqual([true, false])
  })
  it('lists what is waiting for the creator, whichever month it is for, and nothing that has been seen to', () => {
    const staff = { sam: { id: 'sam', active: true }, jo: { id: 'jo', active: true }, gone: { id: 'gone', active: false } }
    const rows = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((r) => [r.id, r]))
    const all = { staff, bonuses: { b }, answers: rows([answer('van', 'sam', 'done', '2027-05-10T09'), answer('tools', 'sam', 'not', '2027-05-10T09'), answer('van', 'jo', 'done', '2027-05-09T09'), answer('van', 'gone', 'done', '2027-05-08T09'), answer('tools', 'jo', 'done', '2027-05-08T09')]), ticks: rows([tick('tools', 'jo', true, '2027-05-09T09')]) } as unknown as All
    expect(waitingFor(all).map((w) => [w.who, w.s.check.id])).toEqual([['jo', 'van'], ['sam', 'van']])
  })
  it('keeps the list of measures to pick from, and puts them right wherever they are used', () => {
    const list = keepMeasures([{ id: 'a', name: 'Old', about: '', photo: false }], [{ id: 'a', name: 'New', about: 'x', photo: true }, { id: 'c', name: 'Third', about: '', photo: false }])
    expect(list.map((m) => m.name)).toEqual(['New', 'Third'])
    const [done] = putRight([check('a', { name: 'Old', pence: 700 })], list)
    expect(done).toMatchObject({ name: 'New', photo: true, pence: 700 })
  })
})

describe('a measure that is done every day', () => {
  // the week of Monday 10 May 2027, which Jo has the Wednesday of off
  const week = periodOf('week', '2027-05-10')
  const rows = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((r) => [r.id, r]))
  const known = (x: object = {}) => ({ staff: rows([{ id: 'sam', active: true, boss: false, created_at: '2027-01-04T09:00:00Z' }, { id: 'jo', active: true, boss: false, created_at: '2027-01-04T09:00:00Z' }, { id: 'boss', active: true, boss: true, created_at: '2027-01-04T09:00:00Z' }]), leave: rows([{ id: 'l', staff_id: 'jo', state: 'agreed', from_on: '2027-05-12', to_on: '2027-05-12' }]), settings: {}, todos: {}, dones: {}, passes: {}, ...x }) as unknown as All
  const days = [1, 2, 3, 4, 5]
  const daily = (checks: Check[], x: Partial<Bonus> = {}) => bonus(checks, { period: 'week', ...x })
  const b = daily([check('van', { days, since: '2027-05-10' })])
  const on = (n: number) => `2027-05-${String(n).padStart(2, '0')}`
  const said = (n: number, x: Partial<Answer> = {}) => ({ ...answer('van', 'sam', 'done', `${on(n)}T16`), id: `a${n}${JSON.stringify(x)}`, from_on: on(n), ...x })
  const ticked = (n: number, x: Partial<Ticked> = {}) => ({ ...tick('van', 'sam', true, '2027-05-20T09'), id: `t${n}${JSON.stringify(x)}`, from_on: on(n), ...x })
  const at = (who: string, answers: Answer[] = [], ticks: Ticked[] = [], bn = b) => stands(bn, who, week, [], { answers, ticks, known: known() })

  it('is due on its days of the week, but for leave and the days before it was put in', () => {
    const due = (who: string, since: string) => at(who, [], [], daily([check('van', { days, since })]))[0].days!.map((d) => Number(d.day.slice(8)))
    expect(due('sam', '2027-05-01')).toEqual([10, 11, 12, 13, 14])
    expect(due('jo', '2027-05-01')).toEqual([10, 11, 13, 14])
    expect(due('sam', '2027-05-13')).toEqual([13, 14])
    // the first Monday of May is a bank holiday
    expect(stands(daily([check('van', { days })]), 'sam', periodOf('week', '2027-05-03'), [], { ...none, known: known() })[0].days).toHaveLength(4)
  })
  it('is answered and ticked off a day at a time, and met once every day has been', () => {
    const s = at('sam', [said(10), said(11), said(12, { said: 'not' })], [ticked(10), ticked(13, { passed: false })])[0]
    expect(s.days!.map((d) => d.state)).toEqual(['met', 'said', 'not', 'back', 'open'])
    expect([s.state, toLookAt(s), doneOf(s)]).toEqual(['open', 1, 0.2])
    // the creator can go back over the week whenever they like, whether or not anything was said
    expect(at('sam', [], [10, 11, 12, 13, 14].map((n) => ticked(n)))[0].state).toBe('met')
    // nothing to do is not the same as all of it done
    expect(at('sam', [], [], daily([check('van', { days, since: '2027-06-01' })]))[0].state).toBe('open')
  })
  it('pays for each day, for each day that all of them were done, or for the lot', () => {
    const of = (bn: Bonus, ticks: Ticked[]) => resultFor(bn, 'sam', [], { ...none, ticks, known: known() }, week)
    const each = daily([check('van', { days, pence: 200 })], { steps: [{ at: 1, pence: 1000 }] })
    expect(of(each, [ticked(10), ticked(12)])).toMatchObject({ pence: 400, most: 2000, days: { met: 2, of: 5 }, value: 0 })
    expect(of(each, [10, 11, 12, 13, 14].map((n) => ticked(n)))).toMatchObject({ pence: 2000, value: 1 })
    expect(scoreOf(each, of(each, [ticked(10)]))).toBe('1 of 5 days')
    const two = [check('van', { days }), check('ppe', { days: [1, 2] })]
    const full = daily(two, { pays: 'per', per_pence: 1000, steps: [{ at: 2, pence: 0 }] })
    // Monday has both, Tuesday only one of them, and on Wednesday there is only one to do
    const some = [ticked(10), ticked(10, { check_id: 'ppe' }), ticked(11), ticked(12)]
    expect(of(full, some)).toMatchObject({ pence: 2000, most: 5000, days: { met: 2, of: 5 } })
    const lot = daily(two)
    expect(of(lot, some).pence).toBe(0)
    expect(scoreOf(lot, of(lot, some))).toBe('4 of 7 completed')
    expect(of(lot, [...some, ticked(11, { check_id: 'ppe' }), ticked(13), ticked(14)]).pence).toBe(5000)
    const mixed = daily([...two, check('stock')])
    expect(scoreOf(mixed, of(mixed, some))).toBe('4 of 8 completed')
  })
  it('waits for the creator a day at a time, and leaves out what was said before it was done every day', () => {
    const all = { ...known(), bonuses: { b }, answers: rows([said(10), said(11), said(12, { said: 'not' }), said(3)]), ticks: rows([ticked(10)]) } as unknown as All
    expect(waitingFor(all).map((w) => w.from)).toEqual([on(11)])
    expect(spanOf(b, 'van', on(11))).toEqual(onDay(on(11)))
    expect(onDay(on(11)).name).toBe('Tuesday 11 May')
    expect(spanOf(bonus([check('van')]), 'van', '2027-05-01').name).toBe('May 2027')
  })
  it('asks for today, and for any of the last week that was missed or sent back', () => {
    const all = { ...known(), answers: rows([said(10)]), ticks: rows([ticked(11, { passed: false })]) } as unknown as All
    expect(dueNow(all, [b], 'sam', '2027-05-06', on(13)).map((x) => [Number(x.s.day.slice(8)), x.s.state])).toEqual([[13, 'open'], [12, 'open'], [11, 'back']])
    // nothing on a Saturday, but what was missed is still there
    expect(dueNow(all, [b], 'jo', '2027-05-08', on(15)).map((x) => Number(x.s.day.slice(8)))).toEqual([14, 13, 11, 10])
  })
  it('keeps the days with the measure, and what each bonus has of its own', () => {
    const [kept] = keepMeasures([], [check('van', { days, since: '2027-05-10' })])
    expect(kept).toEqual({ id: 'van', name: 'van', about: '', photo: false, days })
    expect(putRight([check('van', { pence: 500 })], [{ ...kept, name: 'Van check' }])[0]).toEqual(check('van', { name: 'Van check', pence: 500 }))
    expect(putRight(b.checks, [{ id: 'van', name: 'Van check', about: '', photo: false }])[0]).toMatchObject({ name: 'Van check', days, since: '2027-05-10' })
  })
})

describe('who a bonus is for', () => {
  const [me, sam] = [{ id: 'boss', boss: true }, { id: 'sam', boss: false }]
  it('leaves the creator out unless they have put themselves in', () => {
    expect([isFor({ staff: [] }, sam), isFor({ staff: [] }, me)]).toEqual([true, false])
    expect([isFor({ staff: ['boss', 'sam'] }, me), isFor({ staff: ['boss'] }, sam)]).toEqual([true, false])
    expect([isOwn({ staff: ['boss'] }, me), isOwn({ staff: ['boss', 'sam'] }, me), isOwn({ staff: [] }, me), isOwn({ staff: ['sam'] }, sam)]).toEqual([true, false, false, false])
  })
})

it('makes the same mark for the same thing on every device', () => {
  expect(idFor('a', 'b')).toBe(idFor('a', 'b'))
  expect(idFor('a', 'b')).not.toBe(idFor('ab'))
  expect(idFor('a', 'b')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
