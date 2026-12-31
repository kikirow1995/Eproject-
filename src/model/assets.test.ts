import { beforeAll, describe, expect, it } from 'vitest'
import { calendarFile } from '../platform/calendar'
import { addBeside, addTest, assetRows, byRoom, catOf, correctTest, dueState, equipmentOf, furnitureOf, furnitureRows, lotName, lots, makerOf, monthsOf, needsAttention, nextToTest, numbersOf, putInRoom, removeTest, startTest, typeName, whichAre } from './assets'
import { setAssetType } from './assettype'
import { assetDates, noteDates } from './dates'
import { buildDemo } from './demo'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from './library'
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
    // what plugs in has one run of numbers for the whole job: it keeps its own
    expect([b.buildingId, b.levelId, b.tag]).toEqual([garage.id, garage.levels[0].id, 'B02-APP-002'])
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

describe('one that is out of the library', () => {
  beforeAll(loadShelf)
  const from = (id: string, over: Partial<Asset> = {}, tints?: string[]) => asset({ make: '', model: '', pointId: undefined, circuitId: undefined, ...assetFrom(shelfNow().get(id) as LibThing & { spec: ModelSpec }, tints), id, ...over })

  it('has another beside it that is the same thing, called what it is and numbered on', () => {
    const p = buildDemo()
    const { buildingId, levelId } = p.assets[0]
    p.assets = [from('office-chair', { buildingId, levelId, x: 2, y: 5, tag: 'B01-OCH-001', name: 'Sam’s chair' }, ['#224466']), from('tv-43', { buildingId, levelId, x: 3, y: 5, tag: 'B01-APP-001', make: 'Example', serial: '1' })]
    for (const x of [...p.assets]) addBeside(p, x.id)
    const [chair, tv, chair2, tv2] = p.assets
    expect(chair2).toMatchObject({ lib: 'office-chair', plain: true, tints: ['#224466'], name: 'Office chair', tag: 'B01-OCH-002', kind: 'other', category: 'other', w: chair.w, d: chair.d, ht: chair.ht })
    expect(tv2).toMatchObject({ lib: 'tv-43', elec: tv.elec, name: 'TV, 43 inch', tag: 'B01-APP-002', kind: 'appliance', category: 'appliance', make: '', serial: '' })
    expect(tv2).not.toHaveProperty('plain')
    const garage = p.buildings[1]
    putInRoom(p, chair.id, garage.levels[0].id, garage.levels[0].rooms[0].id)
    expect(chair.tag).toBe('B02-OCH-001')
  })

  it('is no longer that thing once it is said to be something else', () => {
    const p = buildDemo()
    const a = from('office-chair', { tag: 'B01-OCH-001' }, ['#224466'])
    setAssetType(p, a, 'boiler')
    expect([a.kind, a.category, a.name]).toEqual(['boiler', 'hvac', 'Boiler'])
    expect(a.tag).toMatch(/-BLR-\d{3}$/)
    for (const k of ['lib', 'plain', 'tints', 'elec']) expect(a, k).not.toHaveProperty(k)
    // what somebody has called it is left alone
    const mine = from('tv-43', { name: 'Reception screen' })
    setAssetType(p, mine, 'machine')
    expect([mine.name, 'elec' in mine]).toEqual(['Reception screen', false])
  })

  it('starts a test from what the library says of its kind, before what the last one like it was, and after its own last test', () => {
    const p = buildDemo()
    const [tv, tablet, old] = [from('tv-43'), from('tv-43', { id: 'tablet', name: 'Tablet', elec: { cls: 'III', plug: false } }), from('tv-43', { id: 'old', name: 'Old television', pat: [{ ...test('2020-01-01'), fuse: '13', by: 'Pat Lowe' }] })]
    p.assets = [old, tv, tablet]
    expect(startTest(p, tv).rec).toMatchObject({ cls: tv.elec!.cls, fuse: String(tv.elec!.fuse), by: 'Pat Lowe' })
    expect(startTest(p, tablet).rec).toMatchObject({ cls: 'III', fuse: 'N/A' })
    expect(startTest(p, old).rec).toMatchObject({ cls: 'I', fuse: '13' })
  })

  it('is called what it is, and furniture is no kind of equipment', () => {
    const [chair, tv] = [from('office-chair', { name: 'Sam’s chair' }), from('tv-43')]
    expect([typeName(chair), typeName(tv), catOf(chair).label, catOf(tv).label]).toEqual(['Office chair', 'TV, 43 inch', 'Furniture and fittings', 'Appliances (PAT)'])
    // one that is not here to ask, and one that is out of no library
    expect([typeName({ lib: 'gone', plain: true, kind: 'other', category: 'other' }), typeName({ lib: 'gone', kind: 'appliance', category: 'appliance' }), typeName({ kind: 'boiler', category: 'hvac' })]).toEqual(['Furniture', 'Appliance (PAT)', 'Boiler'])
  })
})

describe('furniture beside the register', () => {
  beforeAll(loadShelf)
  const job = () => {
    const p = buildDemo()
    const [b, garage] = p.buildings
    const l = b.levels[0]
    const [one, two] = l.rooms
    const middle = (r: typeof one) => ({ x: (Math.min(...r.poly.map((q) => q.x)) + Math.max(...r.poly.map((q) => q.x))) / 2, y: (Math.min(...r.poly.map((q) => q.y)) + Math.max(...r.poly.map((q) => q.y))) / 2 })
    let n = 0
    const put = (id: string, tag: string, r: typeof one | undefined, over: Partial<Asset> = {}) => asset({ make: '', model: '', pointId: undefined, circuitId: undefined, buildingId: b.id, levelId: l.id, ...(r ? middle(r) : { x: -50, y: -50 }), ...assetFrom(shelfNow().get(id) as LibThing & { spec: ModelSpec }), tag, id: `t${n++}`, ...over })
    const boiler = asset({ id: 'boiler', kind: 'boiler', category: 'hvac', name: 'Boiler', tag: 'B01-BLR-001' })
    p.assets = [boiler, put('office-chair', 'B01-OCH-010', two), put('office-chair', 'B01-OCH-002', one), put('tv-43', 'B01-APP-001', one), put('sofa-3', 'B01-SOF-001', one), put('office-chair', 'B01-OCH-001', one), put('office-chair', 'B02-OCH-003', undefined, { buildingId: garage.id, levelId: garage.levels[0].id })]
    return { p, one, two, garage }
  }

  it('is never on the register, due or in a poor way', () => {
    const { p } = job()
    expect(equipmentOf(p).map((a) => a.tag)).toEqual(['B01-BLR-001', 'B01-APP-001'])
    expect(furnitureOf(p)).toHaveLength(5)
    expect(assetRows(p, () => '').map((r) => r[0])).toEqual(['Asset code', 'B01-APP-001', 'B01-BLR-001'])
    const chair = p.assets[1]
    Object.assign(chair, { condition: 'defective', nextDue: '2020-01-01' })
    expect(needsAttention(chair)).toBe(false)
    // nor is it the next to be tested
    expect(nextToTest(p.assets, { ...p.assets[2], category: 'other', kind: 'other' })).toBeUndefined()
  })

  it('is listed room by room with its numbers, and counted where there are several of one', () => {
    const { p, one, two, garage } = job()
    const rooms = byRoom(p, furnitureOf(p))
    expect(rooms.map((r) => [r.id, ...r.items.map((a) => a.tag)])).toEqual([
      [one.id, 'B01-OCH-001', 'B01-OCH-002', 'B01-SOF-001'],
      [two.id, 'B01-OCH-010'],
      [garage.levels[0].id, 'B02-OCH-003'],
    ])
    expect(rooms[2].room).toBe('In no room')
    expect(lots(rooms[0].items).map((x) => [lotName(x), numbersOf(x.items)])).toEqual([['2 × Office chair', 'OCH-001, 002'], [p.assets[4].name, 'SOF-001']])
    // one that has been given a name is by itself
    rooms[0].items[0].name = 'Sam’s chair'
    expect(lots(rooms[0].items)).toHaveLength(3)
    const rows = furnitureRows(p)
    expect(rows).toHaveLength(6)
    expect(new Set(rows.map((r) => r.length)).size).toBe(1)
    expect(rows[1].slice(0, 4)).toEqual(['B01-OCH-001', 'Sam’s chair', 'Office chair', one.name])
  })

  it('is looked for on a list by its number, however that is written, or by its words', () => {
    const { p, one } = job()
    const said = (a: Asset) => `${a.name} ${a.serial} ${byRoom(p, [a])[0]?.room ?? ''}`
    const got = (q: string) => whichAre(p.assets, q, said).map((a) => a.tag)
    for (const q of ['och 1', 'OCH-001', 'och1', 'ochr 1', 'B1 och 1', 'office chair 1']) expect(got(q), q).toEqual(['B01-OCH-001'])
    expect(got('och 7')).toEqual([])
    // the number alone, and not one that it is a part of
    expect(got('1')).toEqual(p.assets.filter((a) => /-0*1$/.test(a.tag)).map((a) => a.tag))
    expect(got('10')).toEqual(['B01-OCH-010'])
    for (const q of ['#10', 'no. 10', '010']) expect(got(q), q).toEqual(['B01-OCH-010'])
    expect(got('chair').length).toBe(4)
    expect(got(`chair ${one.name}`).sort()).toEqual(['B01-OCH-001', 'B01-OCH-002'])
    expect(got('  ')).toHaveLength(p.assets.length)
    // a number in the name of a room is found by itself too, and a long one anywhere in what is said
    p.assets[0].name = 'Heater, bay 14'
    p.assets[0].serial = 'SN004417'
    expect(got('14')).toEqual([p.assets[0].tag])
    expect(got('4417')).toEqual([p.assets[0].tag])
    expect(got('17')).toEqual([])
  })

  it('has its numbers said in a few words', () => {
    const say = (...tags: string[]) => numbersOf(tags.map((tag) => ({ tag })))
    expect(say('B01-OCH-003', 'B01-OCH-001', 'B01-OCH-002', 'B01-OCH-009')).toBe('OCH-001 to 003, 009')
    expect(say('B01-OCH-001', 'B01-OCH-002')).toBe('OCH-001, 002')
    expect(say('Chair by the door', 'B02-OCH-004')).toMatch(/^(Chair by the door, OCH-004|OCH-004, Chair by the door)$/)
    expect([say(''), say()]).toEqual(['', ''])
  })
})
