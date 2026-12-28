import { describe, expect, it } from 'vitest'
import type { ProjectMeta } from '../model/types'
import { inOrder, type Request, requestedOf, stands, toAnswer, toChoose, toDo, whatIsOn } from './asks'

const T = '2027-01-10'
const ask = (more: Partial<Request> = {}): Request => ({
  id: 'r', kind: 'work', copy_id: null, firm_id: 'f', job_id: null, job_name: '', customer_id: 'c', title: 'A socket', details: '', place: '', done_by: '', done_on: null, files: [], fee_pence: 0, paid_at: null,
  status: 'sent', answer: '', visit_pence: null, visited_on: null, day: null, done_at: null, answered_at: null, changed_at: null, created_at: '2027-01-02T10:00:00Z', ...more,
})
const other = [{ day: '2027-01-20', half: 'am' }]

describe('whose turn it is', () => {
  it('is the electrician’s until days are offered, and then the customer’s', () => {
    expect([toAnswer(ask()), toChoose(ask()), toDo(ask())]).toEqual([true, false, false])
    const offered = ask({ offers: other })
    expect([toAnswer(offered), toChoose(offered), toDo(offered)]).toEqual([false, true, false])
    expect(stands(offered, false, T)).toEqual(['accent', 'Choose a day'])
    expect(stands(offered, true, T)[1]).toBe('For them to choose a day')
  })
  it('is the electrician’s again when a day that was agreed is asked to be moved', () => {
    const moved = ask({ status: 'accepted', day: '2027-01-14', move_at: '2027-01-09T10:00:00Z' })
    expect([toAnswer(moved), toDo(moved)]).toEqual([true, false])
    expect(stands(moved, true, T)).toEqual(['warn', 'Wants another day'])
    expect(stands({ ...moved, day: null }, true, T)[1]).toBe('Has given days')
    // others offered while the first still stands
    expect([toAnswer({ ...moved, offers: other }), toChoose({ ...moved, offers: other })]).toEqual([false, true])
  })
  it('is nobody’s once it is done, turned down or not sent', () => {
    for (const r of [ask({ status: 'accepted', done_at: '2027-01-09T10:00:00Z', offers: other, move_at: '2027-01-08' }), ask({ status: 'declined', offers: other }), ask({ status: 'draft', offers: other })]) expect([toAnswer(r), toChoose(r), toDo(r)]).toEqual([false, false, false])
  })
  it('is worked out where the account has not been brought up to date', () => {
    expect([toAnswer(ask()), toDo(ask({ status: 'accepted' }))]).toEqual([true, true])
    expect(stands(ask({ status: 'accepted', day: '2027-01-14' }), false, T)).toEqual(['accent', 'Coming on Thu 14 Jan'])
  })
})

describe('in what order', () => {
  it('has whoever wants to be first before what has gone wrong, and then the longest waiting', () => {
    const list = [ask({ id: 'old', created_at: '2027-01-01T10:00:00Z' }), ask({ id: 'fault', kind: 'fault' }), ask({ id: 'first', priority: true, created_at: '2027-01-05T10:00:00Z' }), ask({ id: 'theirs', offers: other }), ask({ id: 'coming', status: 'accepted', day: '2027-01-14' }), ask({ id: 'no', status: 'declined' })]
    const got = inOrder(list)
    expect(got.answer.map((r) => r.id)).toEqual(['first', 'fault', 'old'])
    expect([got.choose, got.coming, got.over].map((x) => x.map((r) => r.id))).toEqual([['theirs'], ['coming'], ['no']])
  })
})

describe('what is on already', () => {
  const job = (id: string, more: Partial<ProjectMeta>) => ({ id, name: `Job ${id}`, clientName: '', siteAddress: '', updated: '', ...more }) as ProjectMeta
  it('is said once, wherever it is from', () => {
    const on = whatIsOn(
      [job('a', { booked: { day: '2027-01-15', days: 2 } }), job('b', { booked: { day: '2027-01-15' }, sharedBy: 'Somebody' })],
      [ask({ id: 'x', status: 'accepted', day: '2027-01-18', title: 'Garden lights' }), ask({ id: 'y', status: 'accepted', day: '2027-01-15', job_id: 'a', title: 'More of job a' }), ask({ id: 'z', status: 'accepted', day: '2027-01-18', title: 'This one' })],
      [
        { starts: '2027-01-18T08:00:00Z', ends: '2027-01-18T12:00:00Z', title: '', cp_jobs: { title: 'garden lights', eproject: null } },
        { starts: '2027-01-15T08:00:00Z', ends: '2027-01-15T16:00:00Z', title: '', cp_jobs: { title: 'Job a there', eproject: 'a' } },
        { starts: '2027-01-19T08:00:00Z', ends: '2027-01-20T16:00:00Z', title: 'First aid course', cp_jobs: null },
      ],
      { id: 'z', title: 'This one', job_id: null },
    )
    // a weekend in the middle of a booking is left clear
    expect(Object.fromEntries(on)).toEqual({ '2027-01-15': ['Job a'], '2027-01-18': ['Job a', 'Garden lights'], '2027-01-19': ['First aid course'], '2027-01-20': ['First aid course'] })
  })
})

describe('what the Certiphase part is shown', () => {
  const people = { c: { name: 'Pat Lowe', email: 'pat@example.com', phone: '01632 960001' }, d: { name: '', email: 'ali@example.com', phone: '' } }
  it('is what is still to be agreed with this company, those to answer first', () => {
    const list = [
      ask({ id: 'theirs', firm_id: 'other', days: other }),
      ask({ id: 'offered', customer_id: 'd', offers: other, days: other }),
      ask({ id: 'agreed', status: 'accepted', day: '2027-01-14' }),
      ask({ id: 'plain', job_name: 'Orchard Close', place: 'not said' }),
      ask({ id: 'first', priority: true, days: other }),
    ]
    const shown = requestedOf(list, people, 'f')
    expect(shown.map((r) => r.id)).toEqual(['first', 'plain', 'offered'])
    expect(shown[0]).toMatchObject({ who: 'Pat Lowe', phone: '01632 960001', priority: true, dated: true, days: other, offers: [], moving: null })
    expect([shown[1].place, shown[1].days, shown[2].who, shown[2].offers]).toEqual(['Orchard Close', [], 'ali@example.com', other])
  })
  it('says which day is being asked to be moved, and leaves out days that were agreed long ago', () => {
    const moved = ask({ status: 'accepted', day: '2027-01-14', move_at: '2027-01-09T10:00:00Z', days: other })
    expect(requestedOf([moved], {}, 'f')[0]).toMatchObject({ who: 'A customer', moving: '2027-01-14', days: other })
  })
  it('cannot give a date to somebody else’s work before it has been looked at', () => {
    expect(requestedOf([ask({ kind: 'add' })], people, 'f')[0].dated).toBe(false)
  })
})
