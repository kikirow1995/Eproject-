// What the section does at once, which has to be what the database will do when it hears of it.

import { describe, expect, it } from 'vitest'
import { type All, nothing, type Table } from '../model/types'
import { carry, type Op, type Who } from './rules'

const boss: Who = { id: 'boss', boss: true }
const sam: Who = { id: 'sam', boss: false }
const at = '2027-01-04T09:00:00.000Z'
const company = (): All => ({ ...nothing(), staff: Object.fromEntries([['boss', 'Alex Morgan'], ['sam', 'Sam Carter']].map(([id, name]) => [id, { id, name, boss: id === 'boss', active: true, title: '', phone: '', colour: 0, photo: null, created_at: at, updated_at: at }])) })
/** One after another, and what each of the two has been told by the end of it, latest words only. */
function after(...ops: [Who, Op['do'], Table, string, Record<string, unknown>?][]) {
  let all = company()
  ops.forEach(([me, how, t, key, row], i) => (all = carry(all, { id: '', do: how, t, key, row: row ?? {} } as Op, me, true, new Date(Date.parse(at) + i * 1000).toISOString())))
  return { all, told: (who: string) => Object.values(all.alerts).filter((a) => a.to_id === who).map((a) => `${a.title}: ${a.text}`) }
}

describe('leave', () => {
  const ask = { staff_id: 'sam', kind: 'holiday', from_on: '2027-02-01', to_on: '2027-02-03' }
  it('is told to the creator when somebody changes the days they asked for', () => {
    expect(after([sam, 'add', 'leave', 'l', ask], [sam, 'set', 'leave', 'l', { to_on: '2027-02-05' }]).told('boss')).toEqual(['Sam changed the dates of a leave request: 1 to 5 Feb'])
    expect(after([sam, 'add', 'leave', 'l', { ...ask, kind: 'sick' }], [sam, 'set', 'leave', 'l', { to_on: '2027-02-05' }]).told('boss')).toEqual(['Sam updated a sickness record: 1 to 5 Feb'])
    // only words of their own: nothing to decide again
    expect(after([sam, 'add', 'leave', 'l', ask], [sam, 'set', 'leave', 'l', { note: 'Family visit' }]).told('boss')).toEqual(['Sam requested leave: 1 to 3 Feb'])
  })
  it('is said to have been approved or declined, and only changed when that is taken back', () => {
    expect(after([sam, 'add', 'leave', 'l', ask], [boss, 'set', 'leave', 'l', { state: 'agreed', days: 3 }]).told('sam')).toEqual(['Leave request approved: 1 to 3 Feb'])
    expect(after([sam, 'add', 'leave', 'l', ask], [boss, 'set', 'leave', 'l', { state: 'agreed', days: 3 }], [boss, 'set', 'leave', 'l', { state: 'asked', days: null }]).told('sam')).toEqual(['Leave request updated: 1 to 3 Feb'])
  })
})

describe('time that has been approved', () => {
  const t = { staff_id: 'sam', kind: 'yard', starts: '2027-01-04T08:00:00.000Z', ends: '2027-01-04T12:00:00.000Z', state: 'sent' }
  it('can only be put in as approved by the creator', () => {
    const put = (who: Who, x: object) => { const { state, query, agreed_by, agreed_at } = after([who, 'add', 'times', 't', { ...t, ...x }]).all.times.t; return [state, query, agreed_by, agreed_at] }
    expect(put(boss, { state: 'agreed' })).toEqual(['agreed', '', 'boss', at])
    expect(put(sam, { state: 'agreed', agreed_by: 'boss', agreed_at: at })).toEqual(['open', '', null, null])
    // one with a question to it, deleted and brought back by whoever it is about, is theirs to send in again
    expect(put(sam, { state: 'queried', query: 'Which job was this?' })).toEqual(['open', '', null, null])
    expect(put(boss, { state: 'queried', query: 'Which job was this?' })).toEqual(['queried', 'Which job was this?', null, null])
    expect(put(sam, {})).toEqual(['sent', '', null, null])
  })
  it('says who by, and no longer does once it is not', () => {
    const yes = after([boss, 'add', 'times', 't', t], [boss, 'set', 'times', 't', { state: 'agreed' }]).all.times.t
    expect([yes.agreed_by, yes.agreed_at]).toEqual(['boss', '2027-01-04T09:00:01.000Z'])
    const no = after([boss, 'add', 'times', 't', t], [boss, 'set', 'times', 't', { state: 'agreed' }], [boss, 'set', 'times', 't', { state: 'sent' }]).all.times.t
    expect([no.agreed_by, no.agreed_at, no.state]).toEqual([null, null, 'sent'])
    // changing the note of one that is approved leaves it so
    expect(after([boss, 'add', 'times', 't', t], [boss, 'set', 'times', 't', { state: 'agreed' }], [boss, 'set', 'times', 't', { note: 'Yard' }]).all.times.t.agreed_by).toBe('boss')
  })
})
