import { describe, expect, it } from 'vitest'
import { logToBill, movedTo } from './extras'
import { allNotes, openCount, removeNote, setDone } from './notes'
import { newProject } from './ops'
import { startProgress, type DayEntry } from './progress'
import { defaultTrade, newQuote } from './quote'
import type { Extra, Project } from './types'
import { addWords, movesStages, putUsed, saveDay, workDone } from './worklog'

const day = (date: string, more: Partial<DayEntry> = {}): DayEntry => ({ date, engineer: 'Alex Carter', hours: 8, people: 1, notes: '', holdUps: '', stages: {}, ...more })
const all = (p: Project, done: number) => Object.fromEntries(p.progress!.stages.map((s) => [s.id, done]))

describe('a day in the daily log', () => {
  it('moves the job on: on the go from the first, finished once everything is done, and never back', () => {
    const p = newProject('Garage')
    p.status = 'booked'
    startProgress(p, 'alteration')
    saveDay(p, day('2027-01-04'))
    expect(p.status).toBe('on')
    saveDay(p, day('2027-01-05', { stages: all(p, 100) }))
    expect(p.status).toBe('finished')
    // put back by hand, it is left there when a day is put right
    p.status = 'booked'
    saveDay(p, day('2027-01-05', { stages: all(p, 100), notes: 'Tested' }), p.progress!.days[1].id)
    expect(p.status).toBe('booked')
    p.status = 'paid'
    saveDay(p, day('2027-01-06'))
    expect(p.status).toBe('paid')
  })
  it('can be kept on a job with no stages, which is never finished by it', () => {
    const p = newProject('Day work')
    saveDay(p, day('2027-01-04', { notes: 'Two lights changed' }))
    expect([p.status, p.progress?.days.length, p.progress?.stages.length]).toEqual(['on', 1, 0])
  })
  it('puts an older day right without moving the stages', () => {
    const p = newProject('Garage')
    startProgress(p, 'alteration')
    const a = saveDay(p, day('2027-01-04', { stages: all(p, 20) }))
    saveDay(p, day('2027-01-05', { stages: all(p, 40) }))
    expect(movesStages(p, a.id)).toBe(false)
    saveDay(p, day('2027-01-04', { stages: all(p, 90), hours: 6 }), a.id)
    expect(p.progress!.days.find((d) => d.id === a.id)?.hours).toBe(6)
    expect(p.progress!.stages.every((s) => s.done === 40)).toBe(true)
  })
})

describe('what is holding the job up', () => {
  it('is one note that can be ticked off, and says who it is waiting on', () => {
    const p = newProject('Garage')
    const d = saveDay(p, day('2027-01-04', { holdUps: 'Waiting for the plasterer in the lounge' }))
    expect(p.notebook).toMatchObject([{ id: d.held, kind: 'waiting', who: 'Plasterer', by: 'Alex Carter' }])
    expect(openCount(p)).toBe(1)
    expect(allNotes(p).map((v) => v.source)).toEqual(['notebook'])
    setDone(p, d.held!, true)
    expect(openCount(p)).toBe(0)
  })
  it('follows the words of the day, goes with them, and stays gone once it is deleted', () => {
    const p = newProject('Garage')
    const d = saveDay(p, day('2027-01-04', { holdUps: 'Waiting on the plumber' }))
    saveDay(p, day('2027-01-04', { holdUps: 'Waiting on the joiner' }), d.id)
    expect(p.notebook).toMatchObject([{ text: 'Waiting on the joiner', who: 'Joiner' }])
    saveDay(p, day('2027-01-04'), d.id)
    expect(p.notebook).toEqual([])
    saveDay(p, day('2027-01-04', { holdUps: 'No key' }), d.id)
    removeNote(p, p.notebook![0].id)
    saveDay(p, day('2027-01-04', { holdUps: 'No key till Friday' }), d.id)
    expect(p.notebook).toEqual([])
    expect(allNotes(p)).toEqual([])
    expect(openCount(p)).toBe(0)
  })
  it('of a day saved before is left as it was when something else about the day is put right', () => {
    const p = newProject('Garage')
    const d = saveDay(p, day('2027-01-04', { holdUps: 'No key' }))
    delete d.held
    p.notebook = []
    saveDay(p, day('2027-01-04', { holdUps: 'No key', hours: 4 }), d.id)
    expect(p.notebook).toEqual([])
    expect(allNotes(p).map((v) => [v.source, v.open])).toEqual([['day', true]])
  })
})

describe('a day’s sheet', () => {
  it('keeps what was typed, after what the day said already', () => {
    expect(addWords('First fix', '')).toBe('First fix')
    expect(addWords('', 'Second fix')).toBe('Second fix')
    expect(addWords('First fix', 'Second fix')).toBe('First fix\nSecond fix')
    // each letter of a name typed asks again, and it goes in once
    expect(addWords('First fix', 'First fix\nSecond fix')).toBe('First fix\nSecond fix')
  })
  it('puts back what was used that day, and nothing else that the job takes', () => {
    const p = newProject('Garage')
    const a: Extra = { id: 'a', text: 'Trunking, 3 m', qty: 2, at: 'used', day: '2027-01-05' }
    const b: Extra = { id: 'b', text: 'Drum of 2.5', qty: 1, at: 'order' }
    p.extras = [a, b]
    putUsed(p, [a], [{ ...a, qty: 3 }, { id: 'c', text: ' Clips ', qty: 1, at: 'used' }, { id: 'd', text: '', qty: 1, at: 'used' }], '2027-01-06')
    expect(p.extras).toEqual([b, { ...a, qty: 3, day: '2027-01-06' }, { id: 'c', text: 'Clips', qty: 1, at: 'used', day: '2027-01-06' }])
    putUsed(p, p.extras.slice(1), [], '2027-01-06')
    expect(p.extras).toEqual([b])
  })
  it('has what was ordered down to the day that it went in', () => {
    const x: Extra = { id: 'b', text: 'Drum of 2.5', qty: 1, at: 'order' }
    expect(movedTo(x, 'ordered', '2027-01-06')).toEqual({ ...x, at: 'ordered' })
    expect(movedTo({ ...x, day: '2027-01-04' }, 'used', '2027-01-06')).toEqual({ ...x, at: 'used', day: '2027-01-06' })
    expect(movedTo({ ...x, at: 'used', day: '2027-01-04' }, 'used', '2027-01-06').day).toBe('2027-01-04')
  })
  it('has its hours to charge for only where the work was not quoted for', () => {
    const p = newProject('Garage')
    saveDay(p, day('2027-01-04'))
    expect(logToBill(p)).toEqual({ hours: 8, used: [] })
    p.quote = newQuote(defaultTrade())
    expect(logToBill(p).hours).toBe(0)
    p.quote.declined = '2027-01-05'
    expect(logToBill(p).hours).toBe(8)
  })
})

describe('what a job sheet starts from', () => {
  it('is the log: the days, the hours, who was there, what was done and what was used', () => {
    const p = newProject('Garage')
    expect(workDone(p)).toBeUndefined()
    saveDay(p, day('2027-01-05', { engineer: 'alex carter', notes: 'Second fix', holdUps: 'No key' }))
    saveDay(p, day('2027-01-04', { notes: 'First fix' }))
    p.extras = [
      { id: 'a', text: 'Trunking, 3 m', qty: 2, at: 'used', day: '2027-01-05' },
      { id: 'b', text: 'Fixings', qty: 1, at: 'used' },
      { id: 'c', text: 'Drum of 2.5', qty: 1, at: 'order' },
    ]
    expect(workDone(p)).toEqual({ from: '2027-01-04', to: '2027-01-05', hours: 16, engineers: ['Alex Carter'], words: 'First fix\nSecond fix', waiting: 'No key', materials: [{ text: 'Trunking, 3 m', qty: 2 }, { text: 'Fixings', qty: 1 }] })
    expect(workDone(p, { day: '2027-01-04' })).toMatchObject({ hours: 8, words: 'First fix', materials: [], waiting: '' })
    expect(workDone(p, { since: '2027-01-04' })).toMatchObject({ from: '2027-01-05', words: 'Second fix', materials: [{ text: 'Trunking, 3 m' }] })
    expect(workDone(p, { since: '2027-01-05' })).toBeUndefined()
  })
})
