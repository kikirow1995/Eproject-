// When a task comes round, how each of those times stands, and what it holds back.

import { describe, expect, it } from 'vitest'
import { carry, type Op, refusal, visibleTo, type Who } from '../data/rules'
import { marksOf, resultFor } from './bonus'
import { handedOf, moves, startFrom } from './handed'
import { below, couldBeAbove, tree } from './ranks'
import { canChange, canSign, dueDays, howOften, isOver, neededFor, nextDue, pastOf, tasksOf, toSignOff, turnId, turnOn, turnsNow } from './todos'
import { type All, type HandedItem, nothing, type Table, type Todo } from './types'
import { addDays, today } from './when'

const boss: Who = { id: 'boss', boss: true }
const sam: Who = { id: 'sam', boss: false }
/** A company with the creator and two employees, who all began long ago. */
function company() {
  let all: All = { ...nothing(), settings: {} }
  const at = '2020-01-01T09:00:00.000Z'
  for (const [id, name] of [['boss', 'Alex'], ['sam', 'Sam Carter'], ['jo', 'Jo']]) all = { ...all, staff: { ...all.staff, [id]: { id, name, active: true, boss: id === 'boss', colour: 0, title: '', phone: '', photo: null, created_at: at, updated_at: at } as never } }
  const on = {
    get all() {
      return all
    },
    do(me: Who, how: 'add' | 'set' | 'del', t: Table, key: string, row: Record<string, unknown> = {}): string | undefined {
      const op = { id: '', do: how, t, key, row } as Op
      const no = refusal(all, op, me)
      if (!no) all = carry(all, op, me, true)
      return no
    },
    task: (id: string, row: Partial<Todo>) => on.do(boss, 'add', 'todos', id, { title: id, ...row }),
    told: (who: string) => Object.values(all.alerts).filter((a) => a.to_id === who).map((a) => a.title),
  }
  return on
}
const find = (c: ReturnType<typeof company>, id: string) => c.all.todos[id]

describe('when a task is due', () => {
  const due = (row: Partial<Todo>, from: string, to: string, more: (c: ReturnType<typeof company>) => void = () => {}) => {
    const c = company()
    c.task('t', { staff: ['sam'], ...row })
    more(c)
    return dueDays(c.all, find(c, 't'), 'sam', from, to)
  }
  it('comes round every so often, from the day it is first due', () => {
    expect(due({ every: 'once', starts_on: '2027-01-08' }, '2027-01-01', '2027-12-31')).toEqual(['2027-01-08'])
    expect(due({ every: 'week', starts_on: '2027-01-08' }, '2027-01-01', '2027-02-01')).toEqual(['2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29'])
    expect(due({ every: 'fortnight', starts_on: '2027-01-08' }, '2027-06-01', '2027-06-30')).toEqual(['2027-06-11', '2027-06-25'])
    expect(due({ every: 'quarter', starts_on: '2027-01-15' }, '2027-01-01', '2028-01-01')).toEqual(['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15'])
    expect(due({ every: 'year', starts_on: '2024-02-29' }, '2027-01-01', '2028-12-31')).toEqual(['2027-02-28', '2028-02-29'])
  })
  it('keeps to the end of the month, where a month is short', () => {
    expect(due({ every: 'month', starts_on: '2027-01-31' }, '2027-01-01', '2027-05-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31'])
  })
  it('stops after its last day', () => {
    expect(due({ every: 'week', starts_on: '2027-01-08', ends_on: '2027-01-15' }, '2027-01-01', '2027-02-28')).toEqual(['2027-01-08', '2027-01-15'])
  })
  it('on certain days of the week leaves out leave and bank holidays, but not half a day of it', () => {
    const row = { every: 'days' as const, days: [1, 5], starts_on: '2027-03-22' }
    // Good Friday is 26 March 2027 and Easter Monday the 29th
    expect(due(row, '2027-03-22', '2027-04-09')).toEqual(['2027-03-22', '2027-04-02', '2027-04-05', '2027-04-09'])
    const away = (half: boolean) => (c: ReturnType<typeof company>) => void c.do(boss, 'add', 'leave', 'l', { staff_id: 'sam', kind: 'holiday', from_on: '2027-04-02', to_on: '2027-04-05', from_half: half, state: 'agreed' })
    expect(due(row, '2027-04-01', '2027-04-09', away(false))).toEqual(['2027-04-09'])
    expect(due(row, '2027-04-01', '2027-04-09', away(true))).toEqual(['2027-04-02', '2027-04-09'])
  })
  it('asks nothing of anybody from before they were put on it', () => {
    const c = company()
    const start = addDays(today(), -28)
    c.task('t', { staff: ['sam'], every: 'week', starts_on: start })
    c.do(boss, 'set', 'todos', 't', { staff: ['sam', 'jo'] })
    expect(dueDays(c.all, find(c, 't'), 'sam', start, today())).toHaveLength(5)
    expect(dueDays(c.all, find(c, 't'), 'jo', start, today())).toEqual([today()])
  })
  it('says how often in words', () => {
    expect(howOften({ every: 'days', days: [1, 2, 3, 4, 5] })).toBe('Monday to Friday')
    expect(howOften({ every: 'days', days: [5, 1, 3] })).toBe('Mon, Wed and Fri')
    expect(howOften({ every: 'days', days: [2] })).toBe('Every Tuesday')
    expect(howOften({ every: 'once', days: [] })).toBe('One-off')
  })
})

describe('how a task stands', () => {
  it('is said to be done with a photo, sent back, and signed off, only by the creator', () => {
    const c = company()
    c.task('van', { staff: ['sam'], starts_on: today() })
    expect(c.told('sam')).toEqual(['New task: van'])
    expect(c.told('jo')).toEqual([])
    const t = () => turnOn(c.all, find(c, 'van'), 'sam', today())
    const done = turnId('done', find(c, 'van'), 'sam', today())
    const row = { todo_id: 'van', staff_id: 'sam', due_on: today(), said: 'done' }
    expect(t().state).toBe('todo')
    expect(c.do(sam, 'add', 'dones', done, row)).toMatch(/needs a photo/)
    expect(c.do(sam, 'add', 'files', 'f', { staff_id: 'sam', kind: 'photo', path: 'staff/sam/1.jpg', for_id: done })).toBeUndefined()
    expect(c.do(sam, 'add', 'dones', done, row)).toBeUndefined()
    expect(t().state).toBe('said')
    expect(toSignOff(c.all, 'boss').map((x) => [x.todo.id, x.who])).toEqual([['van', 'sam']])
    expect(c.told('boss')).toEqual(['Sam completed: van'])
    const tick = turnId('pass', find(c, 'van'), 'sam', today())
    expect(c.do(sam, 'add', 'passes', tick, { ...row, passed: true })).toMatch(/permission/)
    c.do(boss, 'add', 'passes', tick, { todo_id: 'van', staff_id: 'sam', due_on: today(), passed: false, reply: 'Again' })
    expect(t().state).toBe('back')
    c.do(boss, 'set', 'passes', tick, { passed: true })
    expect(t().state).toBe('met')
    expect(c.do(sam, 'set', 'dones', done, { said: 'not' })).toMatch(/signed off/)
    expect(c.do(sam, 'del', 'files', 'f')).toMatch(/signed off/)
    expect(tasksOf(c.all, 'sam')).toEqual([])
    expect(pastOf(c.all, 'sam', '2020-01-01')).toHaveLength(1)
  })
  it('cannot be answered for somebody else, or made, by an employee', () => {
    const c = company()
    c.task('jos', { staff: ['jo'], photo: false })
    expect(c.do(sam, 'add', 'dones', 'd', { todo_id: 'jos', staff_id: 'sam', due_on: today(), said: 'done' })).toMatch(/permission/)
    expect(c.do(sam, 'add', 'todos', 'x', { title: 'x' })).toMatch(/Choose who/)
    expect(c.do(sam, 'add', 'todos', 'x', { title: 'x', staff: ['jo'] })).toMatch(/people who are below you/)
  })
  it('is late until it comes round again, and then missed', () => {
    const c = company()
    c.task('t', { staff: ['sam'], every: 'week', starts_on: addDays(today(), -10) })
    const now = turnsNow(c.all, find(c, 't'), 'sam')
    expect(now.map((x) => [x.due, x.state])).toEqual([[addDays(today(), -3), 'late'], [addDays(today(), 4), 'todo']])
    expect(pastOf(c.all, 'sam', '2020-01-01').map((x) => [x.due, x.state])).toEqual([[addDays(today(), -10), 'missed']])
    // one that is done on certain days is only ever asked for today
    c.task('daily', { staff: ['jo'], every: 'days', days: [1, 2, 3, 4, 5, 6, 7], starts_on: addDays(today(), -10) })
    expect(turnsNow(c.all, find(c, 'daily'), 'jo', '2027-02-10').map((x) => x.state)).toEqual(['todo'])
  })
  it('that is done once keeps what was said when its day is changed', () => {
    const c = company()
    c.task('t', { staff: ['sam'], photo: false, starts_on: today() })
    c.do(sam, 'add', 'dones', turnId('done', find(c, 't'), 'sam', today()), { todo_id: 't', staff_id: 'sam', due_on: today(), said: 'done' })
    c.do(boss, 'set', 'todos', 't', { starts_on: addDays(today(), 7) })
    expect(turnOn(c.all, find(c, 't'), 'sam', addDays(today(), 7)).state).toBe('said')
    expect(turnsNow(c.all, find(c, 't'), 'sam')).toHaveLength(1)
  })
  it('for everybody is for whoever joins, from then on, and not for the creator', () => {
    const c = company()
    c.task('all', { every: 'week', starts_on: addDays(today(), 1) })
    expect(tasksOf(c.all, 'sam')).toHaveLength(1)
    expect(tasksOf(c.all, 'boss')).toHaveLength(0)
    expect(c.told('sam')).toHaveLength(1)
    expect(c.told('boss')).toHaveLength(0)
  })
  it('comes to an end', () => {
    const c = company()
    c.task('t', { staff: ['sam'], every: 'week', starts_on: addDays(today(), -14) })
    expect(nextDue(c.all, find(c, 't'))).toBe(today())
    c.do(boss, 'set', 'todos', 't', { ends_on: addDays(today(), -1) })
    expect(isOver(find(c, 't'))).toBe(true)
    // the last time it was due still wants doing
    expect(turnsNow(c.all, find(c, 't'), 'sam').map((x) => x.state)).toEqual(['late'])
  })
})

describe('what a task is worth', () => {
  it('holds a bonus back until every one of them is signed off', () => {
    const c = company()
    c.do(boss, 'add', 'bonuses', 'b', { name: 'Jobs', metric: 'jobs', steps: [{ at: 1, pence: 5000 }] })
    c.task('t', { staff: ['sam'], every: 'week', starts_on: '2027-01-08', bonus_id: 'b', photo: false })
    const p = { from: '2027-01-01', to: '2027-01-31', name: 'January 2027' }
    const of = (who: string) => resultFor(c.all.bonuses.b, who, [{ staff_id: who, metric: 'jobs', value: 3, of: 3 }] as never, marksOf(c.all), p)
    expect([of('sam').pence, of('sam').held?.left, of('sam').held?.pence]).toEqual([0, 4, 5000])
    // it was not asked of this one
    expect([of('jo').pence, of('jo').held]).toEqual([5000, undefined])
    for (const due_on of ['2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29']) c.do(boss, 'add', 'passes', turnId('pass', find(c, 't'), 'sam', due_on), { todo_id: 't', staff_id: 'sam', due_on, passed: true })
    expect([of('sam').pence, of('sam').held?.left]).toEqual([5000, 0])
    expect(neededFor(c.all, { id: 'b' }, 'sam', p.from, p.to)).toHaveLength(4)
  })
  it('pays its own amount as it is signed off, and takes it back unless it has been paid', () => {
    const c = company()
    c.task('t', { staff: ['sam'], photo: false, pence: 2500, paid_by: 'cash' })
    const id = turnId('pass', find(c, 't'), 'sam', today())
    const row = { todo_id: 't', staff_id: 'sam', due_on: today(), passed: true }
    c.do(boss, 'add', 'passes', id, row)
    expect(c.all.awards[id]).toMatchObject({ staff_id: 'sam', title: 'Task: t', pence: 2500, paid_by: 'cash' })
    c.do(boss, 'del', 'passes', id)
    expect(c.all.awards[id]).toBeUndefined()
    c.do(boss, 'add', 'passes', id, row)
    c.do(boss, 'set', 'awards', id, { paid_on: today() })
    c.do(boss, 'del', 'passes', id)
    expect(c.all.awards[id]).toBeDefined()
  })
})

describe('an equipment list', () => {
  const item = (id: string, more: Partial<HandedItem> = {}): HandedItem => ({ id, name: id, ident: '', qty: 1, state: 'good', note: '', given_on: today(), back_on: null, kit_id: null, ...more })
  it('is signed for as it was shown, and never changed after that', () => {
    const c = company()
    c.do(boss, 'add', 'handovers', 'h', { staff_id: 'sam', items: [item('drill')], words: 'Mine.', signed_name: 'x' })
    expect(c.all.handovers.h).toMatchObject({ rev: 1, signed_name: '', signed_at: null })
    expect(handedOf(c.all, 'sam').state).toBe('waiting')
    expect(c.do({ id: 'jo', boss: false }, 'set', 'handovers', 'h', { query: 'x' })).toMatch(/permission/)
    c.do(sam, 'set', 'handovers', 'h', { query: 'No drill', items: [] })
    expect([handedOf(c.all, 'sam').state, c.all.handovers.h.items.length]).toEqual(['query', 1])
    c.do(boss, 'set', 'handovers', 'h', { items: [item('drill'), item('keys')] })
    expect(c.all.handovers.h).toMatchObject({ rev: 2, query: '' })
    expect(c.do(sam, 'set', 'handovers', 'h', { sign_id: 's', signed_name: 'Sam', signed_rev: 1 })).toMatch(/changed before it was signed/)
    expect(c.do(sam, 'set', 'handovers', 'h', { sign_id: 's', signed_name: 'Sam', signed_rev: 2 })).toBeUndefined()
    expect(c.all.handovers.h).toMatchObject({ signed_name: 'Sam', signed_by: 'sam' })
    // both were about the same list, one straight after the other, so there is one notice
    expect(c.told('boss')).toEqual(['Sam signed their equipment list'])
    expect(c.do(boss, 'set', 'handovers', 'h', { items: [] })).toMatch(/has been signed/)
    expect(c.do(boss, 'del', 'handovers', 'h')).toMatch(/cannot be deleted/)
  })
  it('goes on from what they still have', () => {
    const c = company()
    c.do(boss, 'add', 'handovers', 'h', { staff_id: 'sam', items: [item('drill'), item('ladder', { back_on: today() })] })
    c.do(sam, 'set', 'handovers', 'h', { sign_id: 's', signed_name: 'Sam', signed_rev: 1 })
    expect(startFrom(handedOf(c.all, 'sam')).map((i) => i.id)).toEqual(['drill'])
  })
  it('moves what is on it under Vehicles & equipment as well', () => {
    const c = company()
    c.do(boss, 'add', 'kit', 'van', { name: 'Van', staff_id: 'jo' })
    c.do(boss, 'add', 'kit', 'meter', { name: 'Meter', staff_id: 'sam' })
    const van = item('a', { kit_id: 'van' })
    const meter = item('b', { kit_id: 'meter' })
    expect(moves(c.all, 'sam', [meter], [van, { ...meter, back_on: today() }])).toEqual([{ id: 'van', staff_id: 'sam' }, { id: 'meter', staff_id: null }])
    expect(moves(c.all, 'sam', [meter], [meter])).toEqual([])
  })
})

describe('what the creator asks of themselves', () => {
  const now = new Date().toISOString()
  const say = (c: ReturnType<typeof company>, who: Who, t: string, due: string) => c.do(who, 'add', 'dones', turnId('done', find(c, t), who.id, due), { todo_id: t, staff_id: who.id, due_on: due, said: 'done', said_at: now })
  it('is theirs to do, and nobody else is told of it', () => {
    const c = company()
    c.task('quote', { staff: ['boss'], photo: false })
    expect(tasksOf(c.all, 'boss').map((t) => [t.todo.id, t.state])).toEqual([['quote', 'todo']])
    expect([tasksOf(c.all, 'sam'), c.told('sam'), c.told('boss')]).toEqual([[], [], []])
  })
  it('is over with once they say so, with nobody to sign it off', () => {
    const c = company()
    c.task('quote', { staff: ['boss'], photo: false })
    say(c, boss, 'quote', today())
    expect(turnOn(c.all, find(c, 'quote'), 'boss', today()).state).toBe('met')
    expect([tasksOf(c.all, 'boss'), toSignOff(c.all, 'boss'), pastOf(c.all, 'boss', addDays(today(), -30)).length]).toEqual([[], [], 1])
    c.do(boss, 'del', 'dones', turnId('done', find(c, 'quote'), 'boss', today()))
    expect(tasksOf(c.all, 'boss').map((t) => t.state)).toEqual(['todo'])
  })
  it('comes round again, if it is one that does', () => {
    const c = company()
    c.task('vat', { staff: ['boss'], every: 'week', starts_on: today(), photo: false })
    say(c, boss, 'vat', today())
    expect(tasksOf(c.all, 'boss')).toEqual([])
    // the next one is shown from the day after
    expect(tasksOf(c.all, 'boss', addDays(today(), 1)).map((t) => [t.due, t.state])).toEqual([[addDays(today(), 7), 'todo']])
  })
  it('shared with an employee, theirs still waits to be signed off, and the creator is paid nothing', () => {
    const c = company()
    c.task('stock', { staff: ['boss', 'sam'], photo: false, pence: 1000 })
    say(c, boss, 'stock', today())
    say(c, sam, 'stock', today())
    expect(['boss', 'sam'].map((w) => turnOn(c.all, find(c, 'stock'), w, today()).state)).toEqual(['met', 'said'])
    expect(toSignOff(c.all, 'boss').map((t) => t.who)).toEqual(['sam'])
    expect(Object.keys(c.all.awards)).toEqual([])
  })
})

describe('a private task', () => {
  const done = (c: ReturnType<typeof company>, me: Who, id: string, more: Record<string, unknown> = {}) => {
    const t = find(c, id)
    return c.do(me, 'add', 'dones', turnId('done', t, me.id, today()), { todo_id: id, staff_id: me.id, due_on: today(), said: 'done', ...more })
  }
  const sees = (c: ReturnType<typeof company>, me: Who) => Object.keys(visibleTo(c.all, me).todos)
  it('is seen by nobody but whoever made it, the creator included, and is over with once they say so', () => {
    const c = company()
    expect(c.do(sam, 'add', 'todos', 'own', { title: 'Renew my card', private: true, photo: false, starts_on: today(), told: true })).toBeUndefined()
    expect([sees(c, sam), sees(c, boss), sees(c, { id: 'jo', boss: false })]).toEqual([['own'], [], []])
    expect([c.told('boss'), c.told('jo')]).toEqual([[], []])
    expect(tasksOf(c.all, 'sam').map((t) => t.todo.id)).toEqual(['own'])
    expect(tasksOf(c.all, 'jo')).toEqual([])
    // it asks for nothing to show for it, as there is nobody to show
    expect(done(c, sam, 'own')).toBeUndefined()
    expect(turnOn(c.all, find(c, 'own'), 'sam', today()).state).toBe('met')
    expect([toSignOff(c.all, 'sam'), toSignOff(c.all, 'boss'), toSignOff(c.all, 'boss', today(), true)]).toEqual([[], [], []])
  })
  it('is shared with whoever its maker chooses, completed with words or a photo, and signed off by its maker', () => {
    const c = company()
    c.task('gift', { private: true, photo: false, staff: [], starts_on: today(), told: true })
    expect(sees(c, sam)).toEqual([])
    c.do(boss, 'set', 'todos', 'gift', { staff: ['sam'] })
    expect([sees(c, sam), sees(c, { id: 'jo', boss: false })]).toEqual([['gift'], []])
    expect(c.told('sam').some((w) => /shared a task with you: gift/.test(w))).toBe(true)
    expect(done(c, sam, 'gift')).toMatch(/Say what was done, or add a photo/)
    expect(done(c, sam, 'gift', { note: 'Ordered, here on Friday' })).toBeUndefined()
    const t = turnOn(c.all, find(c, 'gift'), 'boss', today())
    expect([t.state, t.who, t.done?.note]).toEqual(['said', 'sam', 'Ordered, here on Friday'])
    expect(toSignOff(c.all, 'boss').map((x) => x.todo.id)).toEqual(['gift'])
    expect(toSignOff(c.all, 'sam')).toEqual([])
    const pass = turnId('pass', find(c, 'gift'), 'sam', today())
    expect(c.do(sam, 'add', 'passes', pass, { todo_id: 'gift', staff_id: 'sam', due_on: today(), passed: true })).toMatch(/permission/)
    expect(c.do(boss, 'add', 'passes', pass, { todo_id: 'gift', staff_id: 'sam', due_on: today(), passed: true })).toBeUndefined()
    expect(turnOn(c.all, find(c, 'gift'), 'sam', today()).state).toBe('met')
    // and it can be kept to themselves again
    c.do(boss, 'set', 'todos', 'gift', { staff: [] })
    expect(sees(c, sam)).toEqual([])
    expect(c.told('sam').filter((w) => /gift/.test(w))).toEqual([])
  })
  it('that somebody shares with somebody else is not for the creator to see', () => {
    const c = company()
    c.do(sam, 'add', 'todos', 'own', { title: 'Lift to the yard', private: true, staff: ['jo'], starts_on: today() })
    expect([sees(c, boss), sees(c, { id: 'jo', boss: false })]).toEqual([[], ['own']])
    expect(canSign(c.all, find(c, 'own'), 'boss')).toBe(false)
    c.do(sam, 'set', 'todos', 'own', { staff: ['jo', 'boss'] })
    expect(canSign(c.all, find(c, 'own'), 'boss')).toBe(true)
  })
})

describe('who is above whom', () => {
  const chain = () => {
    const c = company()
    c.do(boss, 'add', 'staff', 'kim', { name: 'Kim Reed' })
    c.do(boss, 'set', 'staff', 'jo', { above: 'sam' })
    c.do(boss, 'set', 'staff', 'kim', { above: 'jo' })
    return c
  }
  it('lets somebody send a task to anybody below them, at any depth, and to nobody else', () => {
    const c = chain()
    const jo = { id: 'jo', boss: false }
    expect([...below(c.all, 'sam')].sort()).toEqual(['jo', 'kim'])
    expect(c.do(sam, 'add', 'todos', 'deep', { title: 'Sweep up', photo: false, staff: ['kim'], starts_on: today() })).toBeUndefined()
    expect(c.do(jo, 'add', 'todos', 'up', { title: 'Sweep up', staff: ['sam'] })).toMatch(/people who are below you/)
    expect(c.told('kim')).toEqual(['New task from Sam: Sweep up'])
    // whoever asked signs it off, and so can the creator, who is told that it waits for somebody else
    c.do({ id: 'kim', boss: false }, 'add', 'dones', turnId('done', find(c, 'deep'), 'kim', today()), { todo_id: 'deep', staff_id: 'kim', due_on: today(), said: 'done', note: 'Done' })
    expect([toSignOff(c.all, 'sam').length, toSignOff(c.all, 'boss').length, toSignOff(c.all, 'boss', today(), true).length, toSignOff(c.all, 'jo').length]).toEqual([1, 0, 1, 0])
    expect(c.told('sam')).toContain('Kim completed: Sweep up')
    expect(canChange(c.all, find(c, 'deep'), 'boss')).toBe(true)
  })
  it('never goes round in a ring, and is only for the creator to change', () => {
    const c = chain()
    expect(c.do(boss, 'set', 'staff', 'sam', { above: 'kim' })).toMatch(/below them/)
    c.do({ id: 'kim', boss: false }, 'set', 'staff', 'kim', { above: null, phone: '07700 900222' })
    expect([c.all.staff.kim.above, c.all.staff.kim.phone]).toEqual(['jo', '07700 900222'])
    expect(couldBeAbove(c.all, 'sam').map((s) => s.id)).not.toContain('kim')
    expect(tree(c.all).map((b) => [b.who.id, b.under.map((u) => [u.who.id, u.under.map((v) => v.who.id)])])).toEqual([['sam', [['jo', ['kim']]]]])
  })
})
