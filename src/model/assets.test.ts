import { describe, expect, it } from 'vitest'
import { calendarFile } from '../platform/calendar'
import { addTest, assetRows, correctTest, dueState, monthsOf, needsAttention, removeTest, setAssetType } from './assets'
import { assetDates, noteDates } from './dates'
import { buildDemo } from './demo'
import { addNote } from './notes'
import type { Asset, PatRecord } from './types'

const test = (date: string, result: PatRecord['result'] = 'pass'): PatRecord => ({ date, cls: 'I', visual: true, result, by: '', note: '' })
const asset = (over: Partial<Asset> = {}): Asset => ({ ...structuredClone(buildDemo().assets[0]), pat: [], lastService: '', nextDue: '', condition: 'good', ...over })

describe('tests on an asset', () => {
  it('moves the last service forward and never back', () => {
    const a = asset({ lastService: '2026-05-01', nextDue: '2027-05-01' })
    addTest(a, test('2025-02-01'), 12)
    expect(a.lastService).toBe('2026-05-01')
    // a test from before the last service does not bring the next one forward
    expect(a.nextDue).toBe('2027-05-01')
    addTest(a, test('2026-06-01'), 12)
    expect(a.lastService).toBe('2026-06-01')
    expect(a.nextDue).toBe('2027-06-01')
  })

  it('takes a pass after a failure on the same day as the later of the two', () => {
    const a = asset({ condition: 'fair' })
    addTest(a, test('2026-06-01', 'fail'), 12)
    expect(a.condition).toBe('defective')
    expect(a.nextDue).toBe('')
    addTest(a, test('2026-06-01'), 12)
    expect(a.pat.map((r) => r.result)).toEqual(['pass', 'fail'])
    expect(a.condition).toBe('fair')
    expect(a.nextDue).toBe('2027-06-01')
  })

  it('goes back to how it was after failing twice', () => {
    const a = asset({ condition: 'fair' })
    addTest(a, test('2026-06-01', 'fail'))
    addTest(a, test('2026-06-02', 'fail'))
    addTest(a, test('2026-06-03'))
    expect(a.condition).toBe('fair')
  })

  it('leaves an asset marked defective by hand alone', () => {
    const a = asset({ condition: 'defective' })
    addTest(a, test('2026-06-01'))
    expect(a.condition).toBe('defective')
  })

  it('puts an older test in its place without changing how the asset stands', () => {
    const a = asset()
    addTest(a, test('2026-06-01'), 12)
    addTest(a, test('2024-06-01', 'fail'), 12)
    expect(a.pat.map((r) => r.date)).toEqual(['2026-06-01', '2024-06-01'])
    expect(a.condition).toBe('good')
    expect(a.nextDue).toBe('2027-06-01')
  })

  it('goes back to how it was when a failure put in by mistake is taken off', () => {
    const a = asset()
    addTest(a, test('2026-06-01', 'fail'))
    removeTest(a, 0)
    expect(a.pat).toHaveLength(0)
    expect(a.condition).toBe('good')
  })
})

describe('a test that was put in wrong', () => {
  it('takes its dates with it when it is corrected or taken off', () => {
    const a = asset({ lastService: '2025-06-01', nextDue: '2026-06-01' })
    addTest(a, test('2027-06-10'), 12) // meant for 2026
    expect([a.lastService, a.nextDue, monthsOf(a, 0)]).toEqual(['2027-06-10', '2028-06-10', 12])
    correctTest(a, 0, test('2026-06-10'), monthsOf(a, 0))
    expect([a.lastService, a.nextDue]).toEqual(['2026-06-10', '2027-06-10'])
    removeTest(a, 0)
    expect([a.lastService, a.nextDue, a.pat.length]).toEqual(['2025-06-01', '2026-06-01', 0])
  })

  it('leaves a date that has been typed in since', () => {
    const a = asset()
    addTest(a, test('2026-06-10'), 12)
    a.nextDue = '2026-12-01'
    expect(monthsOf(a, 0)).toBe(0)
    correctTest(a, 0, { ...test('2026-06-11'), by: 'JS' }, monthsOf(a, 0))
    expect([a.lastService, a.nextDue]).toEqual(['2026-06-11', '2026-12-01'])
  })

  it('works for one that was saved before the app kept what it changed', () => {
    const a = asset({ lastService: '2027-06-10', nextDue: '2028-06-10', pat: [test('2027-06-10')] })
    expect(monthsOf(a, 0)).toBe(12)
    correctTest(a, 0, test('2026-06-10'), 12)
    expect([a.lastService, a.nextDue]).toEqual(['2026-06-10', '2027-06-10'])
    // an old one is history: it says nothing about today
    addTest(a, test('2024-01-01'))
    expect(monthsOf(a, 1)).toBe(0)
    removeTest(a, 1)
    expect([a.lastService, a.nextDue]).toEqual(['2026-06-10', '2027-06-10'])
  })
})

describe('the register', () => {
  it('counts a poor one as needing attention, as the list shows it', () => {
    const now = '2026-06-01'
    expect(needsAttention(asset({ condition: 'poor' }), now)).toBe(true)
    expect(needsAttention(asset({ nextDue: '2026-05-31' }), now)).toBe(true)
    expect(needsAttention(asset({ nextDue: '2026-07-01' }), now)).toBe(true)
    expect(needsAttention(asset({ nextDue: '2026-07-02', condition: 'fair' }), now)).toBe(false)
    expect(dueState(asset({ nextDue: '2026-06-01' }), now)).toBe('soon')
  })

  it('changes the type, and the name and code only where the app made them', () => {
    const p = buildDemo()
    const a = asset({ kind: 'boiler', name: 'Boiler', tag: 'B01-BLR-001' })
    setAssetType(p, a, 'heat-pump')
    expect([a.kind, a.category, a.name]).toEqual(['heat-pump', 'hvac', 'Heat pump'])
    expect(a.tag).toMatch(/-HP-\d{3}$/)
    const mine = asset({ kind: 'boiler', name: 'Old faithful', tag: 'Plant 4' })
    setAssetType(p, mine, 'heat-pump')
    expect([mine.name, mine.tag]).toEqual(['Old faithful', 'Plant 4'])
  })

  it('has a row for every asset, under a heading', () => {
    const p = buildDemo()
    const rows = assetRows(p, () => 'Hall')
    expect(rows).toHaveLength(p.assets.length + 1)
    expect(new Set(rows.map((r) => r.length)).size).toBe(1)
  })
})

describe('dates for the calendar', () => {
  it('has what is still to do and what is due a service, each under a name of its own', () => {
    const p = buildDemo()
    p.assets[0].nextDue = '2026-09-01'
    const n = addNote(p, { text: 'Order cable, 2.5', kind: 'todo', due: '2026-06-04' })
    addNote(p, { text: 'Done already', kind: 'todo', due: '2026-06-04', done: true })
    const notes = noteDates(p)
    expect(notes.map((e) => e.date)).toEqual(['2026-06-04'])
    expect(notes[0].uid).toContain(n.id)
    const list = [...notes, ...assetDates(p)]
    expect(new Set(list.map((e) => e.uid)).size).toBe(list.length)
    const file = calendarFile(list)
    expect(file).toContain('DTSTART;VALUE=DATE:20260901')
    expect(file).toContain('Order cable\\, 2.5')
  })
})
