import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { addNote, ago, allNotes, editNote, guessKind, isOpen, keepNotes, notesOn, openCount, removeNote, setDone, setRemark, subjectOf, waitingOn } from './notes'
import { removePoint } from './ops'
import { logDay, startProgress } from './progress'

describe('notes', () => {
  it('is pinned to what it is about, and listed newest first', () => {
    const p = buildDemo()
    const pt = p.points.find((x) => x.label === 'Hall light')!
    const a = addNote(p, { text: 'First', on: { t: 'point', id: pt.id } })
    const b = addNote(p, { text: 'Second', kind: 'todo', on: { t: 'point', id: pt.id } })
    expect(notesOn(p, { t: 'point', id: pt.id }).map((n) => n.id)).toEqual([b.id, a.id])
    const s = subjectOf(p, { t: 'point', id: pt.id })!
    expect(s.name).toBe('Hall light')
    expect(s.where).toContain('Hall')
    expect(s.target).toEqual({ t: 'point', id: pt.id })
  })

  it('counts what is still to be done: not plain notes, and not what is finished', () => {
    const p = buildDemo()
    const before = openCount(p)
    addNote(p, { text: 'For reference' })
    const t = addNote(p, { text: 'Fit the last socket', kind: 'todo' })
    addNote(p, { text: 'Scratched plate', kind: 'snag' })
    expect(openCount(p)).toBe(before + 2)
    setDone(p, t.id, true)
    expect(isOpen(p.notebook!.find((n) => n.id === t.id)!)).toBe(false)
    expect(p.notebook!.find((n) => n.id === t.id)!.doneAt).toBeTruthy()
    expect(openCount(p)).toBe(before + 1)
    setDone(p, t.id, false)
    expect(p.notebook!.find((n) => n.id === t.id)!.doneAt).toBeUndefined()
    removeNote(p, t.id)
    expect(openCount(p)).toBe(before + 1)
  })

  it('changes a note and says when', () => {
    const p = buildDemo()
    const n = addNote(p, { text: 'Old' })
    editNote(p, n.id, (x) => (x.text = 'New'))
    expect(p.notebook![0].text).toBe('New')
    expect(p.notebook![0].updated).toBeTruthy()
  })

  it('outlives the thing it was pinned to', () => {
    const p = buildDemo()
    const pt = p.points.find((x) => x.label === 'Hall light')!
    addNote(p, { text: 'Rose is loose', kind: 'snag', on: { t: 'point', id: pt.id } })
    removePoint(p, pt.id)
    keepNotes(p)
    const n = p.notebook!.find((x) => x.text === 'Rose is loose')!
    expect(n.on.t).toBe('job')
    expect(isOpen(n)).toBe(true)
  })

  it('gathers remarks typed against items with everything else', () => {
    const p = buildDemo()
    const c = p.circuits[0]
    setRemark(p, { t: 'circuit', id: c.id }, 'Shared neutral found and put right')
    const v = allNotes(p).find((x) => x.text.startsWith('Shared neutral'))!
    expect(v.source).toBe('remark')
    expect(v.about).toContain(c.name)
    expect(v.open).toBe(false)
    setRemark(p, { t: 'circuit', id: c.id }, '')
    expect(allNotes(p).some((x) => x.text.startsWith('Shared neutral'))).toBe(false)
  })

  it('takes only the last day’s hold-up as still holding the job up', () => {
    const p = buildDemo()
    const pr = startProgress(p, 'install')
    const stages = Object.fromEntries(pr.stages.map((s) => [s.id, 0]))
    for (const [date, holdUps] of [['2026-03-02', 'No power on site'], ['2026-03-04', 'Waiting on the plasterer'], ['2026-03-03', '']]) logDay(p, { date, engineer: 'A', hours: 8, people: 1, notes: '', holdUps, stages })
    const held = allNotes(p).filter((x) => x.source === 'day')
    expect(held.map((x) => [x.text, x.open])).toEqual([
      ['Waiting on the plasterer', true],
      ['No power on site', false],
    ])
  })

  it('reads what kind of note a line is', () => {
    expect(guessKind('Waiting for the plumber to move the pipework')).toEqual({ kind: 'waiting', who: 'Plumber' })
    expect(guessKind('waiting on kitchen fitter - worktops')).toEqual({ kind: 'waiting', who: 'Kitchen fitter' })
    expect(guessKind('Need to label the board')).toEqual({ kind: 'todo' })
    expect(guessKind('Snag: cracked plate')).toEqual({ kind: 'snag' })
    expect(guessKind('Torch is on the shelf')).toBeUndefined()
  })

  it('says who the job is waiting on, most first', () => {
    const p = buildDemo()
    p.notebook = []
    addNote(p, { text: 'a', kind: 'waiting', who: 'Plumber' })
    addNote(p, { text: 'b', kind: 'waiting', who: 'Plasterer' })
    addNote(p, { text: 'c', kind: 'waiting', who: 'Plasterer' })
    addNote(p, { text: 'd', kind: 'waiting', who: 'Roofer', done: true })
    expect(waitingOn(p)).toEqual([
      { who: 'Plasterer', n: 2 },
      { who: 'Plumber', n: 1 },
    ])
  })

  it('says how long ago', () => {
    const now = Date.parse('2026-06-15T12:00:00Z')
    const back = (h: number) => new Date(now - h * 3600000).toISOString()
    expect(ago(back(0.2), now)).toBe('just now')
    expect(ago(back(1), now)).toBe('an hour ago')
    expect(ago(back(26), now)).toBe('yesterday')
    expect(ago(back(24 * 5), now)).toBe('5 days ago')
    expect(ago(back(24 * 21), now)).toBe('3 weeks ago')
    expect(ago('not a date', now)).toBe('')
  })

  it('counts the same things as are listed as still to deal with', () => {
    const p = buildDemo()
    addNote(p, { text: 'Order cable', kind: 'todo' })
    addNote(p, { text: 'Just a note' })
    p.progress = { stages: [], days: [{ date: '2026-02-01', holdUps: 'Old one' }, { date: '2026-02-03', holdUps: 'No key' }, { date: '2026-02-02', holdUps: '' }].map((d, i) => ({ id: `d${i}`, engineer: '', hours: 8, people: 1, notes: '', stages: {}, overall: 0, ...d })) }
    expect(p.observations.some((o) => o.code !== 'NOTE' && !o.resolved)).toBe(true)
    expect(openCount(p)).toBe(allNotes(p).filter((v) => v.open).length)
    p.progress.days[1].holdUps = ' '
    expect(openCount(p)).toBe(allNotes(p).filter((v) => v.open).length)
  })

  it('lists what is overdue first, then what is due, then the rest', () => {
    const p = buildDemo()
    p.observations = []
    p.notebook = []
    p.progress = undefined
    addNote(p, { text: 'late', kind: 'todo', due: '2026-01-05', created: '2026-01-01T09:00:00Z' })
    addNote(p, { text: 'plain', created: '2026-01-09T09:00:00Z' })
    addNote(p, { text: 'no date', kind: 'snag', created: '2026-01-08T09:00:00Z' })
    addNote(p, { text: 'later', kind: 'todo', due: '2026-03-05', created: '2026-01-07T09:00:00Z' })
    addNote(p, { text: 'done', kind: 'todo', done: true, due: '2026-01-02', created: '2026-01-02T09:00:00Z' })
    expect(allNotes(p).filter((v) => v.source === 'notebook').map((v) => v.text)).toEqual(['late', 'later', 'no date', 'plain', 'done'])
  })
})
