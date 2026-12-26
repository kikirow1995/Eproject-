import { describe, expect, it } from 'vitest'
import { amount, periodOf, resultFor } from './bonus'
import { isMany, keepMeasures, markOf, pays, putRight, stands, waitingFor } from './checks'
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
    const at = (answers: Answer[], ticks: Ticked[], did = 0) => stands(b, 'sam', p.from, [jobs('sam', did)], answers, ticks).map((s) => s.state)
    expect(at([], [])).toEqual(['open', 'open', 'open'])
    expect(at([answer('van', 'sam', 'done', '2027-05-10T09'), answer('tools', 'sam', 'not', '2027-05-10T09')], [])).toEqual(['said', 'not', 'open'])
    expect(resultFor(b, 'sam', [jobs('sam', 9)], { ...none, answers: [answer('van', 'sam', 'done', '2027-05-10T09')] }, p).value).toBe(0)
    expect(at([answer('van', 'sam', 'done', '2027-05-10T09')], [tick('van', 'sam', true, '2027-05-11T09')], 10)).toEqual(['met', 'open', 'met'])
    // nobody else's counts, and nor does last month's
    expect(at([], [tick('van', 'jo', true, '2027-05-11T09'), { ...tick('van', 'sam', true, '2027-05-11T09'), from_on: '2027-04-01' }])).toEqual(['open', 'open', 'open'])
  })
  it('is back with them once it is returned, and waiting again when they have answered it', () => {
    const no = tick('van', 'sam', false, '2027-05-11T09')
    const state = (said_at: string) => stands(b, 'sam', p.from, [], [answer('van', 'sam', 'done', said_at)], [no])[0].state
    expect(state('2027-05-10T09')).toBe('back')
    expect(state('2027-05-12T09')).toBe('said')
  })
  it('is done for the whole team by whoever does it', () => {
    const team = bonus([check('store'), check('ten jobs', { metric: 'jobs', at: 10 })], { who: 'team' })
    const all = stands(team, 'jo', p.from, [jobs(null, 12), jobs('jo', 2)], [answer('store', 'sam', 'done', '2027-05-10T09')], [tick('store', 'sam', true, '2027-05-11T09')])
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
    expect(pays(each, stands(each, 'sam', p.from, [], [], [])).most).toBe(3500)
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

it('makes the same mark for the same thing on every device', () => {
  expect(idFor('a', 'b')).toBe(idFor('a', 'b'))
  expect(idFor('a', 'b')).not.toBe(idFor('ab'))
  expect(idFor('a', 'b')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
