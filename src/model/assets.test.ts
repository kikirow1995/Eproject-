import { describe, expect, it } from 'vitest'
import { calendarFile } from '../platform/calendar'
import { addBeside, addTest, assetRows, correctTest, dueState, makerOf, monthsOf, needsAttention, nextToTest, putInRoom, removeTest, setAssetType, startTest } from './assets'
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
    expect(needsAttention(asset({ nextDue: '2026-08-01' }), now)).toBe(true)
    expect(needsAttention(asset({ nextDue: '2026-08-02', condition: 'fair' }), now)).toBe(false)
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

describe('the same again', () => {
  const day = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const job = () => {
    const p = buildDemo()
    const at = { buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 2, y: 5, h: 0, angle: 0 }
    let n = 0
    const app = (name: string, over: Partial<Asset> = {}) => asset({ ...at, id: `${name}${n++}`, kind: 'appliance', category: 'appliance', name, make: '', model: '', pointId: undefined, circuitId: undefined, ...over })
    p.assets = []
    return { p, app }
  }

  it('starts a test from the last one of this appliance, or of the last one like it, and never with a reading', () => {
    const { p, app } = job()
    const kettle = app('Kettle', { pat: [{ ...test('2026-01-10'), cls: 'II', fuse: '13', by: 'Pat Lowe', months: 24, earthOhm: 0.1, irMOhm: 200 }] })
    const toaster = app('Toaster', { pat: [{ ...test('2026-01-10'), fuse: '5', by: 'Pat Lowe' }] })
    const other = app('kettle ')
    p.assets.push(kettle, toaster, other)
    const t = startTest(p, other)
    expect(t).toEqual({ rec: { date: day(0), cls: 'II', visual: true, result: 'pass', by: 'Pat Lowe', note: '', fuse: '13' }, months: 24 })
    // whoever is here comes before whoever did the last one, and one test after another keeps its date and its name
    expect(startTest(p, other, 'Alex Carter').rec.by).toBe('Alex Carter')
    expect(startTest(p, other, 'Alex Carter', { date: '2026-02-02', by: 'Sam Reed' }).rec).toMatchObject({ date: '2026-02-02', by: 'Sam Reed' })
    // its own last test before that of any other
    toaster.pat[0].months = 6
    expect(startTest(p, toaster)).toMatchObject({ rec: { cls: 'I', fuse: '5' }, months: 6 })
  })

  it('goes on to the next that has not been done, and round to the beginning', () => {
    const { p, app } = job()
    const [a, b, c, d] = ['Kettle', 'Toaster', 'Fridge', 'Lamp'].map((x) => app(x))
    const boiler = asset({ id: 'boiler', kind: 'boiler', category: 'hvac' })
    b.pat = [test(day(-1))]
    c.pat = [test(day(-300))]
    p.assets.push(a, b, boiler, c, d)
    expect(nextToTest(p.assets, a)?.name).toBe('Fridge')
    expect(nextToTest(p.assets, d)?.name).toBe('Kettle')
    a.pat = c.pat = d.pat = [test(day(0))]
    expect(nextToTest(p.assets, d)).toBeUndefined()
    expect(nextToTest(p.assets, boiler)).toBeUndefined()
  })

  it('offers the make and model of the last one like it, and only for an appliance of the same name', () => {
    const { p, app } = job()
    const kettle = app('Kettle', { make: 'Example', model: 'K1' })
    const col = (id: string, over: Partial<Asset> = {}) => asset({ id, kind: 'lighting-column', category: 'lighting', name: id, make: '', model: '', ...over })
    p.assets.push(kettle, app('Toaster'), app('Kettle'), col('LC1', { make: 'Example', model: 'Post 6' }), col('LC2'))
    const of = (i: number) => makerOf(p, p.assets[i])?.model
    expect([of(1), of(2), of(4)]).toEqual([undefined, 'K1', 'Post 6'])
    p.assets[4].model = 'Post 8'
    expect(of(4)).toBeUndefined()
  })

  it('adds one more in the same room, clear of the first, and stands one in another room', () => {
    const { p, app } = job()
    p.assets.push(app('Kettle', { tag: 'B01-APP-001' }))
    const id = addBeside(p, p.assets[0].id)!
    const [a, b] = p.assets
    expect([b.id, b.name, b.tag, b.levelId, b.pat]).toEqual([id, 'Appliance (PAT)', 'B01-APP-002', a.levelId, []])
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.44)
    const garage = p.buildings[1]
    const room = garage.levels[0].rooms[0]
    putInRoom(p, id, garage.levels[0].id, room.id)
    expect([b.buildingId, b.levelId, b.tag]).toEqual([garage.id, garage.levels[0].id, 'B02-APP-001'])
    // the other storey of the first building: its code stays
    putInRoom(p, a.id, p.buildings[0].levels[1].id, p.buildings[0].levels[1].rooms[0].id)
    expect(a.tag).toBe('B01-APP-001')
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
