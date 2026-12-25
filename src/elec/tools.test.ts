import { describe, expect, it } from 'vitest'
import { addBoard, addCircuit, addPoint, connect, feedBoard, newProject } from '../model/ops'
import type { Placed } from '../model/types'
import { OCPD_TYPE, maxZsRcd } from './bs7671'
import { calcCircuit } from './calc'
import {
  CORES, afterDiversity, allowedText, ampsFor, batteryAh, batteryHours, conduitRoom, conduitTooLong, coreFor, demandSum, electrodeTest, faultAlong, faultFromZe, holdsStart, inConduit, inTrunking, kwFor, motorAmps, rodOhms, startsOn,
  shareOf,
} from './tools'

describe('kilowatts and amps', () => {
  it('goes both ways, on one phase and on three', () => {
    expect(ampsFor(7.2, 230)).toBeCloseTo(31.3, 1)
    expect(kwFor(32, 230)).toBeCloseTo(7.36, 2)
    // 22 kW over three phases is 32 A in each
    expect(ampsFor(22, 230, 1, true)).toBeCloseTo(31.9, 1)
    for (const three of [false, true]) expect(kwFor(ampsFor(5, 230, 0.8, three), 230, 0.8, three)).toBeCloseTo(5, 9)
  })
})

describe('fault current along a cable', () => {
  it('has both conductors in its way on one phase, and one on three', () => {
    // 1.6 kA is 143.75 mΩ, and 20 m of 10 mm² there and back is 73.2 mΩ more
    expect(faultAlong(1.6, 20, 10, 1, 230)).toBeCloseTo(230 / (143.75 + 73.2), 6)
    expect(faultAlong(1.6, 20, 10, 3, 230)).toBeCloseTo(230 / (143.75 + 36.6), 6)
    expect(faultAlong(1.6, 0, 10, 1, 230)).toBeCloseTo(1.6, 9)
    expect(faultAlong(0, 20, 10, 1, 230)).toBe(0)
  })

  it('is what the job itself gives for a board at the end of a sub-main', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const at = (x: number): Placed => ({ buildingId: b.id, levelId: b.levels[0].id, x, y: 0, h: 1.5, angle: 0 })
    const cu = addBoard(p, at(0))
    const db = addBoard(p, at(40))
    const sub = addCircuit(p, cu.id, 'submain', { lengthOverride: 35 })
    feedBoard(p, db.id, sub.id)
    connect(p, sub.id, { t: 'b', id: cu.id }, { t: 'b', id: db.id })
    const c = addCircuit(p, db.id, 'radial20')
    addPoint(p, 'socket2', at(45), c.id)
    expect(calcCircuit(p, c).ipf).toBeCloseTo(faultAlong(p.supply.pfc, 35, sub.csa, 1, 230), 9)
  })

  it('can be had from Ze, and is taken as twice that between phases', () => {
    expect(faultFromZe(0.35, 230, 1)).toBeCloseTo(0.657, 3)
    expect(faultFromZe(0.35, 230, 3)).toBeCloseTo(1.314, 3)
    expect(faultFromZe(0, 230, 1)).toBe(0)
  })
})

describe('maximum demand', () => {
  it('allows for a home what the On-Site Guide does', () => {
    expect(afterDiversity('lighting', [6, 6])).toBeCloseTo(7.92, 9)
    expect(afterDiversity('sockets', [20, 32, 32])).toBeCloseTo(32 + 0.4 * 52, 9)
    expect(afterDiversity('cooking', [32])).toBeCloseTo(16.6, 9)
    expect(afterDiversity('cooking', [8])).toBe(8)
    expect(afterDiversity('shower', [40, 32, 20])).toBeCloseTo(77, 9)
    expect(afterDiversity('power', [13, 7])).toBeCloseTo(15, 9)
    expect(afterDiversity('full', [32, 32])).toBe(64)
  })

  it('and for a shop or an office', () => {
    expect(afterDiversity('lighting', [10], 'shop')).toBeCloseTo(9, 9)
    expect(afterDiversity('sockets', [32, 20], 'shop')).toBeCloseTo(42, 9)
    expect(afterDiversity('cooking', [10, 20, 30, 10], 'shop')).toBeCloseTo(30 + 16 + 12, 9)
    expect(afterDiversity('motor', [5, 10, 5], 'shop')).toBeCloseTo(10 + 4 + 3, 9)
    expect(afterDiversity('power', [10, 10], 'shop')).toBeCloseTo(17.5, 9)
  })

  it('gives the share of one load by how many are larger', () => {
    expect([0, 1, 2].map((i) => shareOf('sockets', i))).toEqual([1, 0.4, 0.4])
    expect([0, 1, 2, 5].map((i) => shareOf('motor', i, 'shop'))).toEqual([1, 0.8, 0.6, 0.6])
    expect(shareOf('lighting')).toBe(0.66)
    // nothing is said about motors in a home: they count in full
    expect(shareOf('motor', 3)).toBe(1)
  })

  it('says each rule as it is worked out', () => {
    expect(allowedText('lighting')).toBe('all at 66 %')
    expect(allowedText('sockets')).toBe('the largest in full, the rest at 40 %')
    expect(allowedText('cooking')).toBe('the first 10 A in full, the rest at 30 %')
    expect(allowedText('shower')).toBe('the two largest in full, the rest at 25 %')
    expect(allowedText('cooking', 'shop')).toBe('the largest in full, the next at 80 %, the rest at 60 %')
    expect(allowedText('full')).toBe('all in full')
  })

  it('takes the lines of one sort together, whatever order they came in, and adds for a socket on the cooker switch', () => {
    const d = demandSum([{ sort: 'sockets', amps: 20, n: 1 }, { sort: 'cooking', amps: 32, n: 1, socket: true }, { sort: 'lighting', amps: 6, n: 2 }, { sort: 'sockets', amps: 32, n: 2 }], 'home')
    expect(d.all).toBe(20 + 32 + 12 + 64)
    expect(d.after).toBeCloseTo(32 + 0.4 * 52 + 16.6 + 5 + 7.92, 9)
    expect(d.rows.map((r) => r.sort)).toEqual(['sockets', 'cooking', 'lighting'])
    // that is a rule for homes
    expect(demandSum([{ sort: 'cooking', amps: 32, n: 1, socket: true }], 'shop').after).toBe(32)
    expect(demandSum([], 'home')).toEqual({ all: 0, after: 0, rows: [] })
  })
})

describe('motors', () => {
  it('takes in more than it gives out', () => {
    // 4 kW, 85 % good, at a power factor of 0.8 on 400 V
    expect(motorAmps(4, 230, 0.85, 0.8, true)).toBeCloseTo(4000 / (0.85 * 0.8 * 3 * 230), 9)
    expect(motorAmps(1, 230, 1, 1, false)).toBeCloseTo(4.35, 2)
  })
  it('is let start by a breaker that does not trip below it', () => {
    const has = OCPD_TYPE.MCB.ratings
    expect(holdsStart('B', 8.5, 51, has)).toBe(20)
    expect(holdsStart('C', 8.5, 51, has)).toBe(16)
    expect(holdsStart('D', 8.5, 51, has)).toBe(10)
    expect(holdsStart('B', 100, 600, has)).toBeUndefined()
  })
})

describe('conduit and trunking', () => {
  it('has the room the On-Site Guide gives', () => {
    expect([16, 20, 25, 32, 50].map((mm) => conduitRoom(mm, 3, 0))).toEqual([290, 460, 800, 1400, 3500])
    expect([16, 20, 25, 32].map((mm) => conduitRoom(mm, 1, 1))).toEqual([188, 303, 543, 947])
    expect([16, 20, 25, 32].map((mm) => conduitRoom(mm, 3.5, 0))).toEqual([179, 290, 521, 911])
    expect([16, 20, 25, 32].map((mm) => conduitRoom(mm, 5, 1))).toEqual([150, 244, 442, 783])
    expect([16, 20, 25, 32].map((mm) => conduitRoom(mm, 2.5, 4))).toEqual([86, 141, 260, 474])
    expect(conduitRoom(38, 5, 1)).toBe(Math.round(783 * 1.4))
    // never more room for a longer run, or for another bend
    for (const mm of [16, 20, 25, 32, 38, 50, 63]) for (const m of [3, 4, 6, 10]) for (const b of [0, 1]) expect(conduitRoom(mm, m, b + 1)).toBeLessThan(conduitRoom(mm, m, b))
  })

  it('goes no further than the book does', () => {
    expect(conduitTooLong(10, 2)).toBe(false)
    expect(conduitTooLong(10.5, 0)).toBe(true)
    expect(conduitTooLong(5, 3)).toBe(false)
    expect(conduitTooLong(6, 3)).toBe(true)
    expect(conduitTooLong(2.5, 4)).toBe(false)
    expect(conduitTooLong(1, 5)).toBe(true)
  })

  it('finds what a handful of singles fit in', () => {
    // a ring in singles, in and out, on a run with two bends
    const ring = [{ core: '2.5s', n: 6 }]
    expect(inConduit(ring, 5, 2).find((x) => x.used <= x.room)?.label).toBe('20 mm')
    expect(inConduit(ring, 5, 2)[0]).toMatchObject({ used: 180, room: 120 })
    // short and straight, the same cables count for more and the conduit for more still
    expect(inConduit(ring, 2, 0)[0]).toMatchObject({ used: 258, room: 290 })
    expect(inTrunking([{ core: '6', n: 30 }], false)[0]).toMatchObject({ label: '75 × 25 mm', used: 636, room: 738 })
    expect(inTrunking([{ core: '6', n: 40 }], true).find((x) => x.used <= x.room)?.label).toBe('100 × 25 mm')
  })

  it('knows each size of cable', () => {
    expect(coreFor(2.5)?.id).toBe('2.5')
    expect(coreFor(2.5, true)?.id).toBe('2.5s')
    expect(coreFor(1, true)?.id).toBe('1')
    expect(coreFor(10, true)?.id).toBe('10')
    expect(coreFor(35)).toBeUndefined()
    // a bigger cable never counts for less
    for (const k of ['short', 'long'] as const) for (const s of [false, true]) {
      const list = CORES.filter((c) => c.csa > 2.5 || c.id.endsWith('s') === s).map((c) => c[k])
      expect(list).toEqual([...list].sort((a, b) => a - b))
    }
  })
})

describe('earth rods', () => {
  it('goes by the length of the rod far more than by its thickness', () => {
    const one = rodOhms(100, 2.4, 14)
    expect(one).toBeCloseTo((100 / (2 * Math.PI * 2.4)) * (Math.log((8 * 2.4) / 0.014) - 1), 9)
    expect(rodOhms(100, 4.8, 14)).toBeLessThan(one * 0.6)
    expect(rodOhms(100, 2.4, 28)).toBeGreaterThan(one * 0.85)
  })
  it('gets less than half out of two, and less so the closer they are', () => {
    const one = rodOhms(100, 2.4, 14)
    expect(rodOhms(100, 2.4, 14, 2, 2.4)).toBeGreaterThan(one / 2)
    expect(rodOhms(100, 2.4, 14, 2, 24)).toBeLessThan(rodOhms(100, 2.4, 14, 2, 2.4))
    for (let n = 2; n <= 10; n++) expect(rodOhms(100, 2.4, 14, n)).toBeLessThan(rodOhms(100, 2.4, 14, n - 1))
  })
  it('takes the mean of three readings that agree', () => {
    expect(electrodeTest([100, 102])).toBeUndefined()
    expect(electrodeTest([100, undefined, 102])).toBeUndefined()
    expect(electrodeTest([100, 102, 98])).toMatchObject({ ohms: 100, good: true })
    expect(electrodeTest([100, 120, 80])).toMatchObject({ good: false })
    expect(electrodeTest([100, 120, 80])!.off).toBeCloseTo(0.2, 9)
  })
  it('is held to 50 V by its RCD', () => expect(maxZsRcd(30)).toBe(1667))
})

describe('drivers and batteries', () => {
  it('lets more fittings start on a type C than on a type B of the same size', () => {
    expect(startsOn(30, 'B', 16)).toBe(30)
    expect(startsOn(30, 'C', 16)).toBe(50)
    expect(startsOn(30, 'C', 10)).toBe(31)
    expect(startsOn(30, 'B', 10)).toBe(18)
    expect(startsOn(30, 'D', 6)).toBe(37)
  })
  it('sizes a battery, and says how long one lasts', () => {
    // 60 W for 3 h at 24 V, 80 % of it getting through, and a quarter more for its age
    expect(batteryAh(60, 24, 3, 0.8, 0.25)).toBeCloseTo(11.72, 2)
    expect(batteryHours(batteryAh(60, 24, 3, 0.8, 0.25), 60, 24, 0.8, 0.25)).toBeCloseTo(3, 9)
  })
})
