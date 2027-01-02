// What the section does at once, which has to be what the database will do when it hears of it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type All, nothing, type Status, type Table, type Tables } from '../model/types'
import { arrived, carry, type Op, refusal, visibleTo, type Who } from './rules'

const boss: Who = { id: 'boss', boss: true }
const sam: Who = { id: 'sam', boss: false }
const at = '2027-01-04T09:00:00.000Z'
const company = (): All => ({ ...nothing(), staff: Object.fromEntries([['boss', 'Alex Morgan'], ['sam', 'Sam Carter']].map(([id, name]) => [id, { id, name, boss: id === 'boss', active: true, title: '', above: null, papers: true, phone: '', colour: 0, photo: null, created_at: at, updated_at: at }])) })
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

// ── what somebody does in the company, each with the minute after nine that it is done, and refused where the account would not have it ──

const ann: Who = { id: 'ann', boss: false }
const minute = (n: number) => new Date(Date.parse(at) + n * 60000).toISOString()
function office(rows: { [T in Table]?: Record<string, Partial<Tables[T]>> } = {}) {
  let all = company()
  all = { ...all, staff: { ...all.staff, ann: { ...all.staff.sam, id: 'ann', name: 'Ann Bell' } }, people: Object.fromEntries(['boss', 'sam', 'ann'].map((id) => [id, { id, left_on: null }])) as never, pay: Object.fromEntries(['sam', 'ann'].map((id) => [id, { id, hour_pence: 2000, cost_pence: 2600, shown: true }])) as never }
  const done = (me: Who, min: number, how: Op['do'], t: Table, key: string, row: Record<string, unknown> = {}) => {
    const op = { id: `${how} ${t} ${key} ${min}`, do: how, t, key, row, at: minute(min) } as Op
    const no = refusal(all, op, me)
    if (!no) all = carry(all, op, me, true, minute(min))
    return no
  }
  for (const [t, some] of Object.entries(rows)) for (const [key, row] of Object.entries(some)) done(boss, -1000, 'add', t as Table, key, row as Record<string, unknown>)
  return {
    done,
    get all() { return all },
    set all(x: All) { all = x },
    told: (who: string) => Object.values(all.alerts).filter((a) => a.to_id === who).map((a) => a.title),
    stands: (job = 'j') => [all.jobs[job].status, all.jobs[job].returns],
  }
}
const NOT_YOURS = 'You do not have permission to make that change, so it has been undone.'
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at) }))
afterEach(() => void vi.useRealTimers())

describe('the scenes of a job that was made on a build', () => {
  const scene = (step: string, job_id = 'j') => ({ id: step, job_id, eproject: 'home', explain: 'e1', step, sort: 1, done_at: null, done_by: null, closed_at: null, ticked_at: null, shut_at: null, to_hear: false, created_at: at, updated_at: at })
  /** They come from the account: nobody makes one here. */
  const withTwo = (more: Parameters<typeof office>[0] = {}) => {
    const o = office({ jobs: { j: { number: 'CP-1', staff: ['sam'], status: 'going', ...more.jobs?.j } } })
    o.all = { ...o.all, scenes: { s1: scene('s1'), s2: scene('s2') } as never }
    return o
  }
  const says = (o: ReturnType<typeof office>) => Object.values(o.all.scenes).map((s) => [!!s.done_at, s.done_by, s.ticked_at, !!s.closed_at, s.shut_at, s.to_hear])
  it('are ticked by whoever is on the job, which says who by and is for the build to hear', () => {
    const o = withTwo()
    expect(o.done(sam, 5, 'set', 'scenes', 's1', { done_at: minute(5) })).toBeFalsy()
    expect(says(o)).toEqual([[true, 'sam', minute(5), false, null, true], [false, null, null, false, null, false]])
    // ticked already, it stays as it was ticked
    o.done(boss, 6, 'set', 'scenes', 's1', { done_at: minute(6) })
    expect(o.all.scenes.s1).toMatchObject({ done_at: minute(5), done_by: 'sam', ticked_at: minute(5) })
    o.done(boss, 7, 'set', 'scenes', 's1', { done_at: null })
    expect(o.all.scenes.s1).toMatchObject({ done_at: null, done_by: null, ticked_at: minute(7), to_hear: true })
  })
  it('are not made, changed or deleted here by anybody', () => {
    const o = withTwo()
    expect([boss, sam].flatMap((who) => [o.done(who, 1, 'set', 'scenes', 's1', { words: 'x' }), o.done(who, 1, 'set', 'scenes', 's1', { ticked_at: null }), o.done(who, 1, 'del', 'scenes', 's1'), o.done(who, 1, 'add', 'scenes', 's3', scene('s3'))])).toEqual(Array(8).fill(NOT_YOURS))
  })
  it('are finished with as the job is, and are not once it is opened again', () => {
    const o = withTwo()
    o.done(sam, 1, 'set', 'scenes', 's1', { done_at: minute(1) })
    o.done(boss, 9, 'set', 'jobs', 'j', { status: 'finished' })
    expect(says(o)).toEqual([[true, 'sam', minute(1), true, minute(9), true], [false, null, null, true, minute(9), true]])
    // put away, nothing more is said about it
    o.done(boss, 10, 'set', 'jobs', 'j', { status: 'closed' })
    expect(o.all.scenes.s2.shut_at).toBe(minute(9))
    expect(o.done(sam, 11, 'set', 'scenes', 's2', { done_at: minute(11) })).toContain('archived')
    o.done(boss, 12, 'set', 'jobs', 'j', { status: 'going' })
    expect(says(o).map((x) => x.slice(3))).toEqual([[false, minute(12), true], [false, minute(12), true]])
  })
  it('go with the job when it is deleted, and only come to whoever is on it', () => {
    const o = withTwo()
    expect(Object.keys(visibleTo(o.all, sam).scenes)).toEqual(['s1', 's2'])
    expect(Object.keys(visibleTo(o.all, ann).scenes)).toEqual([])
    o.done(boss, 3, 'del', 'jobs', 'j')
    expect(o.all.scenes).toEqual({})
  })
  it('count as something done on it, when the time that put it under way is taken out again', () => {
    const clocked = (tick: boolean) => {
      const o = withTwo({ jobs: { j: { status: 'new' } } })
      o.done(sam, 20, 'add', 'times', 't', { staff_id: 'sam', job_id: 'j', kind: 'job', starts: minute(20) })
      if (tick) o.done(sam, 21, 'set', 'scenes', 's1', { done_at: minute(21) })
      o.done(sam, 22, 'del', 'times', 't')
      return o.stands()[0]
    }
    expect([clocked(false), clocked(true)]).toEqual(['new', 'going'])
  })
})

describe('somebody who has been taken off a job', () => {
  const on = { staff_id: 'sam', job_id: 'j', kind: 'job', starts: at }
  const off = (was: { [T in Table]?: Record<string, Partial<Tables[T]>> } = {}) => {
    const c = office({ jobs: { j: { number: 'CP-1', title: 'Board change', staff: ['sam'], status: 'booked' } }, ...was })
    c.done(sam, 1, 'add', 'times', 't', on)
    c.done(boss, 2, 'set', 'jobs', 'j', { staff: ['ann'] })
    return c
  }
  it('can clock out of it, and does not say how it stands any more', () => {
    const c = off()
    expect(c.done(sam, 3, 'set', 'times', 't', { ends: minute(3), outcome: 'finished' })).toBeUndefined()
    expect([c.all.times.t.ends, c.all.times.t.job_id, c.stands()]).toEqual([minute(3), 'j', ['going', 0]])
    // it is for whoever is on it now
    c.done(ann, 4, 'add', 'times', 'a', { ...on, staff_id: 'ann', ends: minute(4), outcome: 'finished' })
    expect(c.stands()).toEqual(['finished', 0])
  })
  it('keeps what they did and paid for with no signal, without the job', () => {
    const c = off()
    c.done(sam, 3, 'add', 'times', 'late', { ...on, starts: minute(-60), ends: minute(-30), outcome: 'finished' })
    c.done(sam, 3, 'add', 'costs', 'late', { staff_id: 'sam', job_id: 'j', kind: 'parking', on_day: '2027-01-04', pence: 350 })
    c.done(sam, 3, 'add', 'bills', 'late', { supplier: 'City Supplies', job_id: 'j', net_pence: 900 })
    expect([c.all.times.late, c.all.costs.late, c.all.bills.late].map((x) => x.job_id)).toEqual([null, null, null])
    expect(c.stands()).toEqual(['going', 0])
    // the creator is on none, and puts them on any
    c.done(boss, 4, 'add', 'costs', 'own', { staff_id: 'sam', job_id: 'j', kind: 'parking', on_day: '2027-01-04', pence: 350 })
    expect(c.all.costs.own.job_id).toBe('j')
  })
})

describe('an expense', () => {
  const own: Partial<Tables['costs']> = { staff_id: 'sam', kind: 'materials', on_day: '2027-01-02', pence: 2400 }
  it('has no more VAT in it than was paid, whoever puts it in', () => {
    const c = office({ costs: { e: own } })
    for (const who of [boss, sam]) {
      expect(c.done(who, 1, 'add', 'costs', 'x', { ...own, vat_pence: 2401 })).toBe('The VAT cannot be more than the amount paid.')
      expect(c.done(who, 1, 'set', 'costs', 'e', { vat_pence: 2401 })).toBe('The VAT cannot be more than the amount paid.')
      expect(c.done(who, 1, 'set', 'costs', 'e', { vat_pence: 400 })).toBeUndefined()
    }
    c.done(sam, 2, 'set', 'costs', 'e', { pence: 2000 })
    expect(c.all.costs.e.vat_pence).toBe(400)
    // there is no room for it any more
    c.done(sam, 3, 'set', 'costs', 'e', { pence: 300 })
    expect(c.all.costs.e.vat_pence).toBeNull()
  })
  it('is paid on the day that the creator says, or today, and on none once it is not', () => {
    const c = office({ costs: { e: own } })
    const on = (min: number, row: object, who = boss) => (c.done(who, min, 'set', 'costs', 'e', { ...row }), c.all.costs.e.paid_on)
    expect([on(1, { state: 'agreed' }), on(2, { state: 'agreed', paid_on: '2027-01-01' })]).toEqual([null, null])
    expect([on(3, { state: 'paid' }), on(4, { paid_on: '2026-12-31' }), on(5, { note: 'By transfer' })]).toEqual(['2027-01-04', '2026-12-31', '2026-12-31'])
    expect([on(6, { state: 'agreed' }), on(7, { state: 'paid', paid_on: '2026-12-30' })]).toEqual([null, '2026-12-30'])
    // what somebody changes about their own is to be decided again
    expect([on(8, { pence: 2500 }, sam), c.all.costs.e.state]).toEqual([null, 'asked'])
  })
  it('comes back with Undo as it was, and is not paid today for that', () => {
    const c = office({ costs: { e: own } })
    c.done(boss, 1, 'set', 'costs', 'e', { state: 'paid', paid_on: '2026-12-30' })
    const was = c.all.costs.e
    // one from before the day was kept
    const old = { ...was, id: 'o', paid_on: null, created_at: '2026-11-02T09:00:00.000Z' }
    c.done(boss, 2, 'del', 'costs', 'e')
    c.done(boss, 3, 'add', 'costs', 'e', { ...was })
    c.done(boss, 3, 'add', 'costs', 'o', { ...old })
    expect([c.all.costs.e.paid_on, c.all.costs.o.paid_on]).toEqual(['2026-12-30', null])
  })
})

describe('a receipt that is only kept with the job', () => {
  it('is the creator’s to say, whoever put it in, and comes as part of the cost until they have', () => {
    for (const [t, row] of [['bills', { supplier: 'Wholesaler', by_id: 'sam', net_pence: 5000 }], ['costs', { staff_id: 'sam', kind: 'materials', on_day: '2027-01-04', pence: 2400 }]] as const) {
      const kept = (...ops: Parameters<typeof after>) => (after(...ops).all[t] as Record<string, { record_only: boolean }>).x.record_only
      expect([kept([sam, 'add', t, 'x', row]), kept([sam, 'add', t, 'x', { ...row, record_only: true }]), kept([boss, 'add', t, 'x', { ...row, record_only: true }])]).toEqual([false, false, true])
      expect(kept([sam, 'add', t, 'x', row], [boss, 'set', t, 'x', { record_only: true }])).toBe(true)
      // what they change about it after that leaves it so
      expect(kept([sam, 'add', t, 'x', row], [boss, 'set', t, 'x', { record_only: true }], [sam, 'set', t, 'x', { note: 'For the kitchen', record_only: false }])).toBe(true)
    }
  })
})

describe('pay from a day', () => {
  const rate = (from_on: string, hour_pence: number, staff_id = 'sam') => ({ staff_id, from_on, hour_pence, cost_pence: hour_pence + 600 })
  it('is on somebody’s profile from the day that it begins, and the one before it holds again without it', () => {
    const c = office({ rates: { a: rate('2026-01-05', 1800) } })
    const on = () => [c.all.pay.sam.hour_pence, c.all.pay.sam.cost_pence]
    expect(on()).toEqual([1800, 2400])
    c.done(boss, 1, 'add', 'rates', 'b', rate('2027-01-04', 1900))
    expect(on()).toEqual([1900, 2500])
    c.done(boss, 2, 'add', 'rates', 'later', rate('2027-02-01', 2100))
    expect(on()).toEqual([1900, 2500])
    c.done(boss, 3, 'del', 'rates', 'b')
    expect([on(), c.all.pay.ann.hour_pence]).toEqual([[1800, 2400], 2000])
  })
  it('is one for each day, and only the creator’s to say', () => {
    const c = office({ rates: { a: rate('2027-01-04', 1800), x: rate('2027-01-04', 1700, 'ann') } })
    c.done(boss, 1, 'add', 'rates', 'b', rate('2027-01-04', 1950))
    expect(Object.keys(c.all.rates).sort()).toEqual(['b', 'x'])
    expect([c.done(sam, 2, 'add', 'rates', 'c', rate('2027-01-04', 9900)), c.done(sam, 2, 'set', 'rates', 'b', { hour_pence: 9900 }), c.done(sam, 2, 'del', 'rates', 'b')]).toEqual([NOT_YOURS, NOT_YOURS, NOT_YOURS])
  })
})

describe('bonuses', () => {
  it('know the day that their scheme was switched off, and that it is on', () => {
    const c = office({ bonuses: { b: { name: 'Jobs' } } })
    const on = (min: number, row: object) => (c.done(boss, min, 'set', 'bonuses', 'b', { ...row }), c.all.bonuses.b.off_on)
    expect([c.all.bonuses.b.off_on, on(1, { active: false }), on(2, { name: 'Jobs completed' })]).toEqual([null, '2027-01-04', '2027-01-04'])
    expect([on(3, { active: true }), on(4, { active: false, off_on: '2026-12-10' })]).toEqual([null, '2026-12-10'])
  })
  it('that are not to be given are the creator’s to say, once for each period, and go with the scheme', () => {
    const c = office({ bonuses: { b: { name: 'Jobs' } } })
    const out = { bonus_id: 'b', staff_id: 'sam', from_on: '2026-12-01' }
    c.done(boss, 1, 'add', 'withheld', 'w1', out)
    c.done(boss, 2, 'add', 'withheld', 'w2', out)
    c.done(boss, 3, 'add', 'withheld', 'w3', { ...out, staff_id: 'ann' })
    expect(Object.keys(c.all.withheld).sort()).toEqual(['w2', 'w3'])
    expect(c.done(sam, 4, 'del', 'withheld', 'w2')).toBe(NOT_YOURS)
    c.done(boss, 5, 'del', 'bonuses', 'b')
    expect(c.all.withheld).toEqual({})
  })
})

describe('somebody who leaves', () => {
  it('left on the day that was put in beforehand, or today, and on none once they are back', () => {
    const c = office()
    c.done(boss, 1, 'set', 'people', 'sam', { left_on: '2026-12-18' })
    c.done(boss, 2, 'add', 'times', 'on', { staff_id: 'sam', kind: 'yard', starts: minute(-60), ends: null })
    for (const who of ['sam', 'ann']) c.done(boss, 3, 'set', 'staff', who, { active: false })
    expect([c.all.people.sam.left_on, c.all.people.ann.left_on, c.all.times]).toEqual(['2026-12-18', '2027-01-04', {}])
    c.done(boss, 4, 'set', 'staff', 'sam', { active: true })
    expect(c.all.people.sam.left_on).toBeNull()
  })
})

describe('leave that has been agreed', () => {
  const l: Partial<Tables['leave']> = { staff_id: 'sam', kind: 'holiday', from_on: '2027-02-01', to_on: '2027-02-03', state: 'agreed', days: 3 }
  it('is told to whose it is when the creator changes the days of it, and not for anything else', () => {
    const c = office({ leave: { l } })
    const said = (row: object, min: number) => {
      c.all = { ...c.all, alerts: {} }
      c.done(boss, min, 'set', 'leave', 'l', { ...row })
      return Object.values(c.all.alerts).map((a) => [a.to_id, a.title, a.text])
    }
    expect(said({ to_on: '2027-02-05', days: 5 }, 1)).toEqual([['sam', 'The dates of your leave have changed', 'Now 1 to 5 Feb']])
    expect(said({ to_half: true, days: 4.5 }, 2)).toEqual([['sam', 'The dates of your leave have changed', 'Now 1 to 5 Feb, including a half day']])
    expect(said({ days: 4 }, 3)).toEqual([])
    expect(said({ note: 'Family' }, 4)).toEqual([])
  })
})

describe('setting a job back', () => {
  const visit = { job_id: 'j', starts: '2027-01-06T08:00:00.000Z', ends: '2027-01-06T12:00:00.000Z', staff: ['sam'] }
  const job = { j: { number: 'CP-27-0001', title: 'EICR', staff: ['sam', 'ann'], status: 'booked' as Status } }
  it('is for whoever changed it, within ten minutes, and takes back what the creator was told', () => {
    const c = office({ jobs: job })
    c.done(sam, 1, 'set', 'jobs', 'j', { status: 'finished' })
    expect(c.told('boss')).toEqual(['CP-27-0001 completed by Sam'])
    expect(c.done(ann, 2, 'set', 'jobs', 'j', { status: 'booked' })).toBe('Only the creator can change that.')
    expect(c.done(sam, 3, 'set', 'jobs', 'j', { status: 'new' })).toBe('Only the creator can change that.')
    expect(c.done(sam, 11, 'set', 'jobs', 'j', { status: 'booked' })).toBe('Only the creator can change that.')
    expect(c.done(sam, 10, 'set', 'jobs', 'j', { status: 'booked' })).toBeUndefined()
    expect([c.stands(), c.all.jobs.j.finished_at, c.told('boss')]).toEqual([['booked', 0], null, []])
  })
  it('is no return visit, but needing one is, and so is one that is booked for it at once', () => {
    const c = office({ jobs: job })
    c.done(sam, 1, 'set', 'jobs', 'j', { status: 'finished' })
    c.done(sam, 2, 'set', 'jobs', 'j', { status: 'unfinished' })
    expect([c.stands(), c.told('boss')]).toEqual([['unfinished', 0], ['CP-27-0001 needs a return visit']])
    const d = office({ jobs: job })
    d.done(sam, 1, 'set', 'jobs', 'j', { status: 'unfinished' })
    d.done(sam, 2, 'add', 'visits', 'v', visit)
    expect([d.stands(), d.told('boss')]).toEqual([['booked', 1], ['CP-27-0001 needs a return visit']])
    // and is taken out again: it still needs somebody
    d.done(sam, 3, 'del', 'visits', 'v')
    expect(d.stands()).toEqual(['unfinished', 1])
  })
  it('puts a job that was in the archive back on the day it was put there', () => {
    const c = office({ jobs: { j: { ...job.j, status: 'finished' } } })
    c.done(boss, 1, 'set', 'jobs', 'j', { status: 'closed' })
    expect(c.all.jobs.j.closed_at).toBe(minute(1))
    c.done(boss, 2, 'set', 'jobs', 'j', { status: 'finished' })
    expect(c.all.jobs.j.closed_at).toBeNull()
    c.done(boss, 3, 'set', 'jobs', 'j', { status: 'closed', closed_at: '2026-12-20T10:00:00.000Z' })
    expect(c.all.jobs.j.closed_at).toBe('2026-12-20T10:00:00.000Z')
  })
  it('happens by itself when the time that put it under way is taken out, with nothing else put down on it', () => {
    const on = { staff_id: 'sam', job_id: 'j', starts: minute(0), ends: null }
    const after = (...rest: Parameters<ReturnType<typeof office>['done']>[]) => {
      const c = office({ jobs: job, visits: { v: visit } })
      c.done(sam, 1, 'add', 'times', 't', on)
      expect(c.stands()).toEqual(['going', 0])
      rest.forEach((x) => c.done(...x))
      c.done(sam, 9, 'del', 'times', 't')
      return [c.all.jobs.j.status, Object.values(c.all.log).filter((l) => l.what === 'status').map((l) => l.detail).join(' ')]
    }
    expect(after()).toEqual(['booked', ''])
    expect(after([sam, 2, 'add', 'notes', 'n', { job_id: 'j', text: 'Isolated' }])).toEqual(['going', 'going'])
    expect(after([ann, 2, 'add', 'times', 'x', { ...on, staff_id: 'ann' }])).toEqual(['going', 'going'])
    expect(after([sam, 2, 'add', 'materials', 'm', { job_id: 'j', name: 'Clips' }])).toEqual(['going', 'going'])
    // the time was for another job all along
    const c = office({ jobs: { ...job, k: { ...job.j, number: 'CP-27-0002' } } })
    c.done(sam, 1, 'add', 'times', 't', on)
    c.done(sam, 2, 'set', 'times', 't', { job_id: 'k' })
    expect([c.stands('j'), c.stands('k')]).toEqual([['booked', 0], ['going', 0]])
  })
})

describe('what somebody has said', () => {
  const rows = { bonuses: { b: { name: 'Standards', staff: ['sam'], checks: [{ id: 'c', name: 'Van tidy', about: '', pence: 0, photo: false }] } }, todos: { t: { title: 'Hand in the keys', every: 'once' as const, starts_on: '2027-01-04', staff: ['sam'], photo: false } }, posts: { p: { title: 'New policy', must_read: true }, q: { title: 'Van day' } } }
  const mark = { bonus_id: 'b', check_id: 'c', staff_id: 'sam', from_on: '2027-01-01' }
  const done = { todo_id: 't', staff_id: 'sam', due_on: '2027-01-04' }
  const said = () => {
    const c = office(rows as never)
    c.done(sam, 1, 'add', 'answers', 'a', { ...mark, said: 'done' })
    c.done(sam, 1, 'add', 'dones', 'd', { ...done, said: 'done' })
    return c
  }
  it('can be taken back by them, with what the creator was told, until it has been answered', () => {
    const c = said()
    expect(c.told('boss')).toHaveLength(2)
    expect([c.done(ann, 2, 'del', 'answers', 'a'), c.done(ann, 2, 'del', 'dones', 'd')]).toEqual([NOT_YOURS, NOT_YOURS])
    expect([c.done(sam, 2, 'del', 'answers', 'a'), c.done(sam, 2, 'del', 'dones', 'd'), c.told('boss')]).toEqual([undefined, undefined, []])
    const REPLIED = 'Your manager has replied to this, so you can change it but not withdraw it.'
    for (const [passed, words] of [[false, [REPLIED, REPLIED]], [true, ['This measure has been signed off, so it can no longer be changed.', 'This task has been signed off, so it can no longer be changed.']]] as const) {
      const x = said()
      x.done(boss, 2, 'add', 'ticks', 'k', { ...mark, passed, reply: passed ? '' : 'Not yet' })
      x.done(boss, 2, 'add', 'passes', 's', { ...done, passed, reply: passed ? '' : 'The spare as well' })
      expect([x.done(sam, 3, 'del', 'answers', 'a'), x.done(sam, 3, 'del', 'dones', 'd')]).toEqual(words)
    }
  })
  it('that they have read something can be taken back too, and where it had to be read only on the day', () => {
    const c = office(rows as never)
    c.done(sam, 0, 'add', 'seen', 's', { what: 'p', staff_id: 'sam' })
    c.done(sam, 0, 'add', 'seen', 'z', { what: 'q', staff_id: 'sam' })
    expect(c.done(sam, 1441, 'del', 'seen', 's')).toBe('You confirmed that you had read this, so that stays on record.')
    expect([c.done(sam, 1439, 'del', 'seen', 's'), c.done(sam, 9999, 'del', 'seen', 'z'), c.all.seen]).toEqual([undefined, undefined, {}])
  })
})

describe('a task that pays something by itself', () => {
  const rows = { todos: { t: { title: 'Tidy the store', every: 'once' as const, starts_on: '2027-01-04', staff: ['sam'], pence: 500, paid_by: 'wages' as const } } }
  const pass = { todo_id: 't', staff_id: 'sam', due_on: '2027-01-04', passed: true }
  it('takes that back with its sign-off, but not when the task is deleted', () => {
    const c = office(rows)
    c.done(boss, 1, 'add', 'passes', 'p', pass)
    expect(c.all.awards.p).toMatchObject({ staff_id: 'sam', pence: 500, paid_on: null })
    c.done(boss, 2, 'set', 'passes', 'p', { passed: false })
    expect(c.all.awards.p).toBeUndefined()
    c.done(boss, 3, 'set', 'passes', 'p', { passed: true })
    c.done(boss, 4, 'del', 'todos', 't')
    expect([c.all.passes, c.all.awards.p.pence]).toEqual([{}, 500])
  })
})

describe('somebody taken off a job by hand who is still on a booking for it', () => {
  it('is put on it again when the booking is changed, and not for its notes', () => {
    const c = office({ jobs: { j: { number: 'CP-1', title: 'Board change', staff: [], status: 'new' } } })
    c.done(boss, 1, 'add', 'visits', 'v', { job_id: 'j', starts: '2027-01-06T08:00:00.000Z', ends: '2027-01-06T12:00:00.000Z', staff: ['sam'], all_day: false })
    c.done(boss, 2, 'set', 'jobs', 'j', { staff: ['ann'] })
    c.done(boss, 3, 'set', 'visits', 'v', { notes: 'Bring the ladder' })
    expect(c.all.jobs.j.staff).toEqual(['ann'])
    c.done(boss, 4, 'set', 'visits', 'v', { starts: '2027-01-06T09:00:00.000Z' })
    expect(c.all.jobs.j.staff).toEqual(['ann', 'sam'])
  })
})

describe('messages about something that is deleted', () => {
  it('go with it', () => {
    const told: [who: Who, t: Table, row: Record<string, unknown>][] = [
      [sam, 'costs', { staff_id: 'sam', pence: 450, note: 'Parking' }],
      [sam, 'leave', { staff_id: 'sam', kind: 'holiday', from_on: '2027-02-01', to_on: '2027-02-03' }],
      [sam, 'bills', { supplier: 'City Supplies', job_id: 'j', net_pence: 100, vat_pence: 20 }],
      [boss, 'posts', { title: 'Van day', text: 'Friday' }],
      [boss, 'files', { staff_id: 'sam', kind: 'payslip', name: 'December' }],
      [boss, 'awards', { staff_id: 'sam', title: 'Jobs', pence: 5000 }],
      [boss, 'reviews', { staff: ['sam'], who: 'Mrs Patel', stars: 5 }],
      [boss, 'todos', { title: 'Restock', every: 'once', starts_on: '2027-01-08' }],
      [boss, 'kit', { name: 'Drill', staff_id: 'sam' }],
      [boss, 'jobs', { number: 'CP-27-0009', title: 'Sockets', staff: ['sam'] }],
    ]
    for (const [who, t, row] of told) {
      const c = office({ jobs: { j: { number: 'CP-27-0001', title: 'EICR', staff: ['sam'] } } })
      c.all = { ...c.all, alerts: {} }
      c.done(who, 1, 'add', t, 'x', row)
      expect([t, Object.keys(c.all.alerts).length > 0], t).toEqual([t, true])
      // something else that they were told of stays
      c.done(sam, 1, 'add', 'notes', 'n', { job_id: 'j', text: 'Isolated' })
      c.done(boss, 2, 'del', t, 'x')
      expect([t, Object.values(c.all.alerts).map((a) => a.title)]).toEqual([t, ['Sam added a note to CP-27-0001 EICR']])
    }
    // a question about one time goes with it. That somebody has sent their week in is about more than one
    const c = office()
    c.done(sam, 1, 'add', 'times', 't', { staff_id: 'sam', kind: 'yard', starts: minute(-120), ends: minute(-60), state: 'sent' })
    c.done(boss, 2, 'set', 'times', 't', { state: 'queried', query: 'Which job was this?' })
    expect([c.told('sam'), c.told('boss')]).toEqual([['Query on your timesheet'], ['Sam submitted a timesheet']])
    c.done(sam, 3, 'del', 'times', 't')
    expect([c.told('sam'), c.told('boss')]).toEqual([[], ['Sam submitted a timesheet']])
  })
  it('go with the job that it was on, and a visit is said to have gone', () => {
    const c = office({ jobs: { j: { number: 'CP-27-0001', title: 'EICR', staff: ['sam'] } } })
    c.all = { ...c.all, alerts: {} }
    c.done(sam, 1, 'add', 'notes', 'n', { job_id: 'j', text: 'Isolated' })
    c.done(sam, 1, 'add', 'bills', 'b', { supplier: 'City Supplies', job_id: 'j' })
    c.done(boss, 1, 'add', 'visits', 'v', { job_id: 'j', starts: '2027-01-06T08:00:00.000Z', ends: '2027-01-06T12:00:00.000Z', staff: ['sam'] })
    c.done(boss, 2, 'del', 'jobs', 'j')
    // the invoice is still there
    expect([c.told('boss'), c.told('sam')]).toEqual([['Sam added a supplier invoice'], ['a job removed from your calendar']])
  })
})

describe('what somebody who is not the creator is sent', () => {
  const page = (kind: string, x: object = {}) => ({ job_id: 'j', kind, path: `jobs/j/${kind}.jpg`, ...x })
  const c = () => {
    const o = office({
      jobs: { j: { number: 'CP-27-0001', title: 'EICR', staff: ['sam', 'ann'] } },
      clients: { p: { name: 'Mrs Patel', notes: 'Key safe by the door' } },
      client_notes: { p: { notes: 'Slow payer' } },
      bills: { theirs: { supplier: 'City Supplies', job_id: 'j', net_pence: 5000, vat_pence: null, file_id: 'scan' } },
      materials: { cable: { job_id: 'j', name: 'Cable', pence: 250 }, clips: { job_id: 'j', name: 'Clips', pence: null } },
      files: { scan: page('invoice'), photo: page('before') },
      rates: { old: { staff_id: 'sam', from_on: '2026-01-05', hour_pence: 1800, cost_pence: 2400 }, soon: { staff_id: 'sam', from_on: '2027-02-01', hour_pence: 2100, cost_pence: 2700 }, ann: { staff_id: 'ann', from_on: '2026-01-05', hour_pence: 2200, cost_pence: 2800 } },
      bonuses: { b: { name: 'Jobs' } }, withheld: { w: { bonus_id: 'b', staff_id: 'sam', from_on: '2026-12-01' } },
    } as never)
    o.done(sam, 1, 'add', 'files', 'own', page('invoice', { path: 'jobs/j/own.jpg' }))
    o.done(sam, 1, 'add', 'bills', 'mine', { supplier: 'Wholesale', job_id: 'j', net_pence: 700, vat_pence: 140, file_id: 'own' })
    o.all = { ...o.all, settings: { s: { id: 's', data: { left: { 'b sam': ['2026-12-01'] }, mile_pence: 45 } } as never } }
    return o
  }
  const seen = (all: All, who = sam) => {
    const x = visibleTo(all, who)
    return { x, price: (t: 'bills' | 'materials', id: string) => arrived(t, x[t][id] as never) as unknown as Record<string, unknown> }
  }
  it('is not what other people paid, but that a price is kept, or that there is none', () => {
    const { x, price } = seen(c().all)
    expect('net_pence' in x.bills.theirs || 'pence' in x.materials.cable).toBe(false)
    expect(price('bills', 'theirs')).toMatchObject({ supplier: 'City Supplies', net_pence: null, vat_pence: null, untold: true })
    expect([price('materials', 'cable'), price('materials', 'clips')]).toMatchObject([{ name: 'Cable', pence: null, untold: true }, { name: 'Clips', pence: null }])
    expect(price('materials', 'clips')).not.toHaveProperty('untold')
    // their own they see, and the creator all of it
    expect(price('bills', 'mine')).toMatchObject({ net_pence: 700, vat_pence: 140 })
    expect(price('bills', 'mine')).not.toHaveProperty('untold')
    expect(Object.keys(x.files).sort()).toEqual(['own', 'photo'])
    expect(visibleTo(c().all, boss).bills).toEqual(c().all.bills)
  })
  it('is all of that once the creator has said so, and still not what they pay each other or are charged', () => {
    const o = c()
    o.all = { ...o.all, money: { j: { id: 'j', quote_pence: 90000 } as never }, settings: { s: { id: 's', data: { costs_seen: true } } as never } }
    const { x, price } = seen(o.all)
    expect([price('bills', 'theirs').net_pence, price('materials', 'cable').pence]).toEqual([5000, 250])
    expect(price('bills', 'theirs')).not.toHaveProperty('untold')
    expect([Object.keys(x.files).sort(), x.money, x.pay.ann, 'cost_pence' in x.pay.sam]).toEqual([['own', 'photo', 'scan'], {}, undefined, false])
  })
  it('is their own rates up to today where they are shown, without what an hour of theirs costs', () => {
    const o = c()
    const { x } = seen(o.all)
    expect(Object.values(x.rates).map((r) => [r.from_on, r.hour_pence, 'cost_pence' in r])).toEqual([['2026-01-05', 1800, false]])
    o.done(boss, 2, 'set', 'pay', 'sam', { shown: false })
    expect(seen(o.all).x.rates).toEqual({})
  })
  it('is no private note, and no bonus that they are not to have', () => {
    const { x } = seen(c().all)
    expect([x.client_notes, x.withheld, 'left' in x.settings.s.data, x.settings.s.data.mile_pence]).toEqual([{}, {}, false, 45])
    expect(c().done(sam, 1, 'set', 'client_notes', 'p', { notes: 'x' })).toBe(NOT_YOURS)
  })
  it('does not go when a line is saved without it by an app that was not told', () => {
    const o = c()
    o.done(ann, 2, 'set', 'materials', 'cable', { name: 'Cable, 2.5', pence: null })
    expect(o.all.materials.cable).toMatchObject({ name: 'Cable, 2.5', pence: 250 })
    o.done(boss, 3, 'set', 'materials', 'cable', { pence: null })
    expect(o.all.materials.cable.pence).toBeNull()
  })
  it('is without a note about a client that has been deleted', () => {
    const o = c()
    o.done(boss, 2, 'del', 'clients', 'p')
    expect(o.all.client_notes).toEqual({})
  })
})

describe('somebody who makes quotes and invoices as well', () => {
  const nia: Who = { id: 'sam', boss: false, papers: true }
  const all = (): All => ({
    ...company(),
    jobs: { mine: { id: 'mine', number: 'CP-27-0001', staff: ['sam'], title: '', status: 'booked' }, theirs: { id: 'theirs', number: 'CP-27-0002', staff: ['boss'], title: '', status: 'booked' } } as never,
    clients: { c: { id: 'c', name: 'Mrs Patel' } } as never,
    quotes: { a: { id: 'a', by_id: 'sam', job_id: null }, b: { id: 'b', by_id: 'boss', job_id: null }, c: { id: 'c', by_id: 'boss', job_id: 'mine' } } as never,
    money: { mine: { id: 'mine', basis: 'price', quote_pence: 5000, notes: 'Slow payer', invoiced_on: null, billed_by: null }, theirs: { id: 'theirs', basis: 'price' } } as never,
    payments: { p: { id: 'p', job_id: 'mine', pence: 5 }, q: { id: 'q', job_id: 'theirs', pence: 5 } } as never,
  })
  const may = (t: Table, how: Op['do'], key: string, row: object = {}, who = nia, a = all()) => refusal(a, { id: '', do: how, t, key, row } as Op, who) === undefined

  it('is sent the quotes they made or that are for their jobs, and what has been charged for those', () => {
    const x = visibleTo(all(), nia)
    expect([Object.keys(x.quotes), Object.keys(x.money), Object.keys(x.payments), Object.keys(x.clients)]).toEqual([['a', 'c'], ['mine'], ['p'], ['c']])
    // what the creator has noted of the money is not for them
    expect(x.money.mine).not.toHaveProperty('notes')
  })
  it('is sent none of it once the creator has switched that off', () => {
    const x = visibleTo(all(), sam)
    expect([x.quotes, x.money, x.payments]).toEqual([{}, {}, {}])
  })
  it('can change a quote of their own, and nobody else’s', () => {
    expect([may('quotes', 'add', 'new', { title: 'x', by_id: 'sam' }), may('quotes', 'set', 'a', { title: 'x' }), may('quotes', 'set', 'b', { title: 'x' }), may('quotes', 'del', 'c'), may('quotes', 'set', 'a', { title: 'x' }, sam)]).toEqual([true, true, false, false, false])
  })
  it('can invoice a job of theirs at a price, and not change the creator’s invoice', () => {
    const bill = { invoiced_on: '2027-01-04', invoice_pence: 5000 }
    expect([may('money', 'set', 'mine', bill), may('money', 'set', 'theirs', bill)]).toEqual([true, false])
    const a = all()
    Object.assign(a.money.mine, { invoiced_on: '2027-01-04', billed_by: 'boss' })
    expect(may('money', 'set', 'mine', { invoice_pence: 1 }, nia, a)).toBe(false)
    Object.assign(a.money.mine, { billed_by: 'sam' })
    expect(may('money', 'set', 'mine', { invoice_pence: 1 }, nia, a)).toBe(true)
    // with something paid of it, it is not theirs to take back
    expect(may('money', 'set', 'mine', { invoiced_on: null }, nia, a)).toBe(false)
  })
})
