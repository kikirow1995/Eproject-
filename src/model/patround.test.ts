import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { addTest, plateOf, readOff } from './assets'
import { addAsset, addRoom, newProject } from './ops'
import { keepTest, missTest, nextRound, patRecord, patRound, startPat, testWords, testedNow, wantsTest } from './patround'
import { nextAssetCode } from './site'
import type { Asset, PatRecord, RoomType } from './types'

const NOW = '2026-06-01'
const test = (date: string, result: PatRecord['result'] = 'pass'): PatRecord => ({ date, cls: 'I', visual: true, result, by: '', note: '' })

function flat() {
  const p = newProject('Flat')
  const b = p.buildings[0]
  const l = b.levels[0]
  const room = (x: number, to: number, type: RoomType, name: string) => addRoom(p, b.id, l.id, rectPoly(v(x, 0), v(to, 3)), type, name)
  // the kitchen was drawn first, and is further from the hall than the lounge
  room(9, 12, 'kitchen', 'Kitchen')
  room(5, 9, 'living', 'Lounge')
  room(3, 5, 'hall', 'Hall')
  const put = (name: string, x: number, y = 1, over: Partial<Asset> = {}) => {
    const a = addAsset(p, { buildingId: b.id, levelId: l.id, x, y, h: 0, angle: 0 }, name, 'appliance', { kind: 'appliance', w: 0.3, d: 0.3, ht: 0.3, ...over })
    a.tag = nextAssetCode(p, b.id, 'APP', a.id)
    return a
  }
  return { p, put }
}

describe('a round of the appliances', () => {
  it('goes from the hall to the next room along, with what is due first in each', () => {
    const { p, put } = flat()
    put('Toaster', 10, 1, { nextDue: '2027-05-01', pat: [test('2025-05-01')] })
    put('Kettle', 11, 1, { nextDue: '2026-05-01', pat: [test('2025-05-01')] })
    put('Television', 6)
    put('Hoover', 4)
    put('Sofa', 7, 2, { kind: 'other', category: 'other', plain: true })
    const all = patRound(p, { now: NOW })
    expect(all.rooms.map((r) => [r.room, ...r.items.map((a) => a.name)])).toEqual([['Hall', 'Hoover'], ['Lounge', 'Television'], ['Kitchen', 'Kettle', 'Toaster']])
    expect([all.list.length, all.done]).toEqual([4, 0])
    // the toaster is not due for eleven months, and can wait
    expect(patRound(p, { due: true, now: NOW }).list.map((a) => a.name)).toEqual(['Hoover', 'Television', 'Kettle'])
  })

  it('knows where it has got to by what is on the records, and goes round to what was left', () => {
    const { p, put } = flat()
    const [hoover, tv, kettle, toaster] = [put('Hoover', 4), put('Television', 6), put('Kettle', 10), put('Toaster', 11)]
    const next = (a?: Asset) => nextRound(patRound(p, { now: NOW }), a?.id, NOW)?.name
    expect(next()).toBe('Hoover')
    expect(next(hoover)).toBe('Television')
    addTest(kettle, test(NOW), 12)
    // the other one in the kitchen before going back to the lounge
    expect(next(kettle)).toBe('Toaster')
    addTest(toaster, test(NOW, 'fail'))
    missTest(tv, 'In use', NOW)
    expect(next(toaster)).toBe('Hoover')
    expect([hoover, tv, kettle, toaster].map((a) => testedNow(a, NOW))).toEqual(['todo', 'missed', 'pass', 'fail'])
    expect(patRound(p, { now: NOW })).toMatchObject({ done: 3, failed: 1, missed: 1 })
    // the one that was in use is got at later on, and is no longer down as missed
    addTest(tv, test(NOW), 12)
    expect(tv.missed).toBeUndefined()
    addTest(hoover, test(NOW), 12)
    expect(next(hoover)).toBeUndefined()
    // those that have been done stay in the list of what was due
    expect(patRound(p, { due: true, now: NOW }).list).toHaveLength(4)
    // by the next year it is all to do again
    expect(patRound(p, { due: true, now: '2027-05-20' })).toMatchObject({ done: 0, list: { length: 4 } })
  })

  it('takes one with no date to be due a year after it was last tested, or now if it never was', () => {
    expect(wantsTest({ pat: [], nextDue: '' }, NOW)).toBe(true)
    expect(wantsTest({ pat: [test('2026-01-01')], nextDue: '' }, NOW)).toBe(false)
    expect(wantsTest({ pat: [test('2025-01-01')], nextDue: '' }, NOW)).toBe(true)
    expect(wantsTest({ pat: [], nextDue: '2026-12-01' }, NOW)).toBe(false)
  })
})

describe('one test', () => {
  const kettle = () => {
    const p = flat().p
    const b = p.buildings[0]
    const a = addAsset(p, { buildingId: b.id, levelId: b.levels[0].id, x: 1, y: 1, h: 0, angle: 0 }, 'Kettle', 'appliance', { elec: { cls: 'I', fuse: 13 } })
    return { p, a }
  }

  it('starts with what is known, and says nothing of what nobody has looked at yet', () => {
    const { p, a } = kettle()
    const { rec, months } = startPat(p, a, 'Alex Carter', '101-2204')
    expect(rec).toMatchObject({ cls: 'I', fuse: '13', by: 'Alex Carter', with: '101-2204', irV: 500 })
    expect(rec.visual).toBeUndefined()
    expect(months).toBe(12)
    // the one after it is done by the same person on the same day, with the same tester set the same way
    expect(startPat(p, a, 'Alex Carter', '101-2204', { date: NOW, by: 'Pat Lowe', irV: 250 }).rec).toMatchObject({ date: NOW, by: 'Pat Lowe', irV: 250 })
    expect(startPat(p, a, '', '101-2204', { date: NOW, by: 'Pat Lowe' }).rec.with).toBeUndefined()
  })

  it('says what is only usual for such a thing, and what is known of this one once it has been seen', () => {
    const { p, a } = kettle()
    const { rec } = startPat(p, a)
    expect(rec.usual).toEqual({ cls: true, fuse: true })
    keepTest(p, a.id, patRecord(a, { ...rec, irMOhm: 299 }, 'pass'), 12, plateOf(p, a))
    expect(a.pat[0]).not.toHaveProperty('usual')
    // it was held and tested as class I. Nobody has said what fuse it needs
    expect(a.elec).toEqual({ cls: 'I', fuse: 13, read: { cls: true } })
    expect(startPat(p, a).rec.usual).toEqual({ cls: false, fuse: false })
    // one from before says how it was then
    keepTest(p, a.id, { ...a.pat[0], date: '2020-01-01', cls: 'II' }, 12, a.elec, 1)
    expect(a.elec!.cls).toBe('I')
    // what its plate says comes before what it was tested as
    a.elec = readOff(a.elec, { cls: 'II' })
    expect(startPat(p, a).rec.cls).toBe('II')
    // with no library to go by, and nothing of the same name
    const spa = addAsset(p, { buildingId: a.buildingId, levelId: a.levelId, x: 2, y: 1, h: 0, angle: 0 }, 'Foot spa', 'appliance', { kind: 'appliance' })
    const own = startPat(p, spa).rec
    expect([own.cls, own.fuse, own.usual]).toEqual(['I', undefined, { cls: true, fuse: false }])
  })

  it('takes what was read off the first of several that are alike for what is usual of the rest', () => {
    const { p } = kettle()
    const b = p.buildings[0]
    const lamp = (x: number, over: Partial<Asset> = {}) => addAsset(p, { buildingId: b.id, levelId: b.levels[0].id, x, y: 1, h: 0, angle: 0 }, 'Desk lamp', 'appliance', { lib: 'desk-lamp', elec: { cls: 'I', fuse: 3, watts: 10 }, ...over })
    const [one, two, other] = [lamp(1), lamp(2), lamp(3, { make: 'Anglepoise' })]
    one.make = 'Swan'
    keepTest(p, one.id, patRecord(one, { ...startPat(p, one).rec, cls: 'II', fuse: '5' }, 'pass'), 12, readOff(one.elec, { fuse: 5 }))
    expect(one.elec).toEqual({ cls: 'II', fuse: 5, watts: 10, read: { fuse: true, cls: true } })
    expect(plateOf(p, two)).toEqual({ cls: 'II', fuse: 5, watts: 10 })
    expect(startPat(p, two).rec).toMatchObject({ cls: 'II', fuse: '5', usual: { cls: true, fuse: true } })
    // one of another make is another lamp, and what is known of one itself stays
    expect(plateOf(p, other)).toBe(other.elec)
    two.elec = readOff(two.elec, { fuse: 3 })
    expect(plateOf(p, two)).toEqual({ cls: 'II', fuse: 3, watts: 10, read: { fuse: true } })
  })

  it('is kept with what was seen and read, and nothing that was not', () => {
    const { p, a } = kettle()
    const { rec } = startPat(p, a)
    // passed on the look over it alone
    const plain = patRecord(a, rec, 'pass')
    expect(plain).toEqual({ date: rec.date, cls: 'I', fuse: '13', by: '', note: '', visual: true, result: 'pass' })
    expect(patRecord(a, { ...rec, irMOhm: 299, leakMa: undefined, polarity: undefined, label: ' ' }, 'pass')).toMatchObject({ irV: 500, irMOhm: 299 })
    // something wrong with the plug is something that was seen to be wrong
    expect(patRecord(a, { ...rec, plug: false }, 'fail').visual).toBe(false)
    expect(patRecord(a, { ...rec, earthOhm: 0.4 }, 'fail').visual).toBe(true)
    // it was put down as class I, read, and then seen to have no earth
    expect('earthOhm' in patRecord(a, { ...rec, cls: 'II', earthOhm: 0.4 }, 'pass')).toBe(false)
  })

  it('is said on one line', () => {
    const rec = { ...test(NOW), earthOhm: 0.08, irMOhm: 999, irV: 250, works: true, fuse: '13', did: 'Fuse changed', note: 'New plug top next time' }
    expect(testWords(rec)).toBe('Looks right · earth 0.08 Ω · insulation >999 MΩ at 250 V · works · 13 A fuse · fuse changed · New plug top next time')
    expect(testWords({ ...test(NOW, 'fail'), visual: false, plug: false, fuse: 'N/A' })).toBe('Wrong: its plug · no fuse')
    expect(testWords({ ...test(NOW, 'fail'), visual: false })).toBe('Does not look right')
  })
})
