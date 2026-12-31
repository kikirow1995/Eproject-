import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { cableOf, deviceWords, forAll, hasRcd, isRing, mostZs, namedAs, notOn, putForAll, putWorked, readFor, remade, roundOf, tell, toNa, toRead, wiringSays, withRemark, type ForAll } from './circuitAsks'
import { schedules } from './gives'
import { workedOut } from './quick'
import { blank, isSpare, type BoardSched, type Row } from './schema'

const lights: Row = { no: '1', desc: 'Lights', bs: 'BS EN 60898', type: 'B', rating: '6', live: '1.5', cpc: '1' }
const ring: Row = { no: '2', desc: 'Kitchen ring', bs: 'BS EN 61009', type: 'B', rating: '32', live: '2.5', cpc: '1.5', maxZs: '1.37', rcdIdn: '30' }
const spare: Row = { no: '3', desc: 'Spare' }
const board = (circuits: Row[], f: Row = {}): BoardSched => ({ id: 'b', f: { name: 'DB1', ...f }, circuits })

describe('what a circuit has to be read on it', () => {
  it('goes by whether it is a ring, and whether an RCD trips it', () => {
    expect([isRing(ring), isRing(lights), isRing({ rating: '32', live: '2.5' }), isRing({ rating: '32', live: '4' }), isRing({ desc: 'Sockets', r1: 'N/A', rn: 'N/A', r2: 'N/A', rating: '32', live: '2.5' })]).toEqual([true, false, true, false, false])
    expect([hasRcd(ring), hasRcd(lights), hasRcd({ ...lights, rcdType: 'N/A' }), hasRcd(lights, board([], { rcdIdn: '100' }))]).toEqual([true, undefined, false, true])
    expect(readFor(ring)).toEqual(['r1', 'rn', 'r2', 'r1r2', 'irV', 'irLL', 'irLE', 'pol', 'zs', 'rcdMs', 'rcdBtn'])
    expect(readFor({ ...lights, rcdType: 'N/A' })).toEqual(['r1r2', 'irV', 'irLL', 'irLE', 'pol', 'zs'])
    // nobody has said whether there is an RCD, so it is asked
    expect(readFor(lights)).toContain('rcdMs')
  })
  it('is as it is drawn, where the job is the one that is open', () => {
    const p = buildDemo()
    const c = p.circuits.find((x) => x.kind === 'ring')!
    expect(isRing({ cid: c.id, desc: 'Sockets' }, p)).toBe(true)
    const other = p.circuits.find((x) => x.kind !== 'ring')!
    expect(isRing({ cid: other.id, desc: 'A ring of lights' }, p)).toBe(false)
  })
  it('is R2 instead of R1+R2 for whoever says so', () => {
    expect(readFor(lights)).not.toContain('r2only')
    const alone = readFor(lights, undefined, undefined, true)
    expect([alone.includes('r2only'), alone.includes('r1r2')]).toEqual([true, false])
    expect(readFor({ ...lights, r2only: '0.4' })).not.toContain('r1r2')
  })
  it('is nothing at all on a spare way', () => {
    expect([toRead(spare), toNa(spare)]).toEqual([[], []])
    expect(toNa({ ...lights, rcdType: 'N/A' })).toEqual(['r1', 'rn', 'r2', 'rcdMs', 'rcdBtn', 'afdd'])
    expect(notOn(ring)).toEqual(['afdd'])
    expect(toRead({ ...lights, rcdType: 'N/A', pol: '✓', zs: '1.1' })).toEqual(['r1r2', 'irV', 'irLL', 'irLE'])
  })
  it('is gone through a board at a time, and each circuit of it', () => {
    expect(roundOf([board([lights, spare, ring]), board([]), board([spare])])).toEqual([{ b: 0, r: -1 }, { b: 0, r: 0 }, { b: 0, r: 2 }])
  })
})

describe('what is said of a reading as it is typed', () => {
  const b = board([], { zdb: '0.2' })
  it('is whether it is within the most it may be', () => {
    expect(tell('zs', ring, b, false)).toEqual({ say: 'No more than 1.37 Ω' })
    expect(tell('zs', { ...ring, zs: '0.8' }, b, false)).toEqual({ tone: 'ok', say: 'Within 1.37 Ω' })
    expect(tell('zs', { ...lights, maxZs: '7.28', rcdType: 'N/A', zs: '8.1' }, b, false).tone).toBe('bad')
    // where nobody has written one, it is the one that goes with the device
    expect(Number(mostZs(lights, false))).toBeGreaterThan(5)
  })
  it('is what cannot be right, and nothing where there is nothing to say', () => {
    expect(tell('irLE', { ...ring, irLE: '0.4' }, b, false).tone).toBe('bad')
    expect(tell('irLE', { ...ring, irLE: '>999' }, b, false)).toEqual({})
    expect(tell('rcdMs', { ...ring, rcdMs: '320' }, b, false).tone).toBe('bad')
    expect(tell('rcdMs', { ...ring, rcdMs: '24' }, b, false)).toEqual({})
    expect(tell('r1r2', { ...ring, r1r2: 'LIM' }, b, false)).toEqual({})
  })
})

describe('what is put down for every circuit at once', () => {
  const list = [board([lights, ring, spare, { ...lights, no: '4', rcdType: 'N/A', pol: '✗', irLL: 'N/A', irLE: '12', irV: '250' }], { zdb: '0.2' })]
  const ALL: ForAll['id'][] = ['rcdType', 'ka', 'na', 'ir', 'irV', 'pol', 'btn', 'afdd', 'worked']
  it('says for how many, and changes just those', () => {
    for (const x of forAll(list)) {
      const [was, now] = [list[0].circuits, putForAll(list, x.id, undefined, x.of?.[0])[0].circuits]
      expect(now.filter((r, i) => r !== was[i]).length, x.id).toBe(x.n)
    }
    expect(forAll(list).map((x) => `${x.says}: ${x.n}`)).toEqual(['RCD type: 1', 'Breaking capacity: 3', 'N/A where there is no ring, RCD or AFDD: 3', 'Insulation >999 MΩ: 2', 'Insulation tested at: 2', 'Polarity ✓: 2', 'RCD test button ✓: 1'])
  })
  it('never goes in a box with something in it, nor on a spare way', () => {
    let now = list
    const says: Partial<Record<ForAll['id'], string>> = { rcdType: 'A', ka: '6', irV: '500' }
    for (const id of ALL) now = putForAll(now, id, undefined, says[id])
    now[0].circuits.forEach((r, i) => {
      const was = list[0].circuits[i]
      for (const k of Object.keys(was)) if (!blank(was[k]) && k !== 'remarks') expect(r[k], `${was.no} ${k}`).toBe(was[k])
      if (isSpare(was)) expect(r).toBe(was)
    })
    // once is all there is to do
    expect(forAll(now)).toEqual([])
    // the one that has no RCD has no button to have pressed
    expect(now[0].circuits[3]).toMatchObject({ rcdBtn: 'N/A', pol: '✗', irLE: '12' })
  })
  it('has nothing but what is worked out on it that nobody pressed for', () => {
    const p = buildDemo()
    const all = schedules(p)
    const before = structuredClone(all)
    forAll(all, p)
    expect(all).toEqual(before)
  })
})

describe('what is worked out', () => {
  it('is R1+R2 of a ring, and then its Zs, each with the remark that says so', () => {
    const list = [board([{ ...ring, r1: '0.4', r2: '0.6' }], { zdb: '0.2' })]
    expect(forAll(list).find((x) => x.id === 'worked')?.n).toBe(1)
    const r = putForAll(list, 'worked')[0].circuits[0]
    expect([r.r1r2, r.zs]).toEqual(['0.25', '0.45'])
    expect(r.remarks).toMatch(/R1\+R2 calculated from the ring.*; Zs calculated/)
    // said once, however often it is pressed
    const again = putWorked(r, 'zs', workedOut({ ...r, zs: '' }, 'zs', list[0].f)!)
    expect(again.remarks).toBe(r.remarks)
    expect(withRemark('Loft', 'Zs calculated')).toBe('Loft; Zs calculated')
  })
  it('is not R1+R2 where it was R2 that was read', () => {
    const r = putForAll([board([{ ...ring, r1: '0.4', r2: '0.6', r2only: '0.5' }])], 'worked')[0].circuits[0]
    expect(blank(r.r1r2)).toBe(true)
  })
})

describe('what a circuit is made of', () => {
  it('takes the most its Zs may be with it, unless somebody has written another', () => {
    const b32 = remade({ no: '1' }, { bs: 'BS EN 60898', type: 'B', rating: '32' }, false)
    const b16 = remade(b32, { rating: '16' }, false)
    expect(Number(b16.maxZs)).toBeGreaterThan(Number(b32.maxZs))
    expect(remade({ ...b32, maxZs: '1.1' }, { rating: '16' }, false).maxZs).toBe('1.1')
  })
  it('is its own RCD where it is an RCBO, and not once it is something else', () => {
    const rcbo = remade({ no: '1', rating: '32' }, { bs: 'BS EN 61009' }, false)
    expect(rcbo).toMatchObject({ rcdBs: 'BS EN 61009', rcdRating: '32' })
    expect(remade(rcbo, { rating: '20' }, false).rcdRating).toBe('20')
    expect(remade(rcbo, { bs: 'BS EN 60898' }, false)).toMatchObject({ rcdBs: '', rcdRating: '' })
  })
  it('has nothing left on it of the device that was there before', () => {
    // it was said that there was no RCD, and now there is one
    const mcb: Row = { no: '1', bs: 'BS EN 60898', type: 'B', rating: '32', rcdType: 'N/A', rcdIdn: 'N/A', rcdBs: 'N/A', rcdMs: 'N/A', rcdBtn: 'N/A' }
    expect(remade(mcb, { bs: 'BS EN 61009' }, false)).toMatchObject({ type: 'B', rcdBs: 'BS EN 61009', rcdRating: '32', rcdType: '', rcdIdn: '', rcdMs: '', rcdBtn: '' })
    expect(remade({ ...mcb, bs: 'BS EN 61009' }, { rating: '20' }, false).rcdType).toBe('N/A')
    // a fuse has no letter, and a breaker is not gG
    expect(remade(mcb, { bs: 'BS 3036' }, false).type).toBe('')
    expect(remade({ ...mcb, type: 'C' }, { bs: 'BS 88-3' }, false).type).toBe('C')
    expect(remade({ ...mcb, bs: 'BS 88-2', type: 'gG' }, { bs: 'BS EN 60898' }, false).type).toBe('')
    // an old breaker goes by letters as well
    expect(remade(mcb, { bs: 'BS 3871' }, false).type).toBe('B')
    // somebody putting the standard right a letter at a time keeps the letter it had
    expect(remade(mcb, { bs: 'BS EN 6089' }, false).type).toBe('B')
  })
  describe('called something at one press', () => {
    const has = (r: Row, ...keys: string[]) => keys.map((k) => r[k] ?? '')
    /** The names one after another, as they are pressed on the sheet of it. */
    const call = (r: Row, names: string[], like?: Row) => names.reduce((x, n) => remade(x, namedAs(x, n, like), false), r)
    const like: Row = { no: '2', desc: 'Sockets (ring)', bs: 'BS EN 61009', type: 'C', rating: '32', live: '2.5', cpc: '1.5', wiring: 'A', method: 'C', rcdBs: 'BS EN 61009', rcdType: 'A', rcdIdn: '30', rcdRating: '32', maxT: '0.4', maxZs: '0.68', ka: '6' }
    it('has what one of those is nearly always made of, where nothing is said yet', () => {
      expect(has(call({ no: '1' }, ['Lights']), 'desc', 'type', 'rating', 'live', 'cpc', 'points', 'wiring', 'method')).toEqual(['Lights', 'B', '6', '1.5', '1', '', '', ''])
      expect(has(call({ no: '1' }, ['Shower']), 'rating', 'live', 'cpc', 'points')).toEqual(['40', '10', '4', '1'])
      // and what somebody has said stays
      expect(has(call({ no: '1', rating: '10', live: '1' }, ['Lights']), 'rating', 'live', 'cpc')).toEqual(['10', '1', '1'])
    })
    it('has the size of what it is, and not of the one before it that it was put there like', () => {
      const lights = call(like, ['Lights'], like)
      expect(has(lights, 'bs', 'type', 'rating', 'live', 'cpc', 'method', 'rcdType', 'rcdIdn', 'rcdRating', 'ka')).toEqual(['BS EN 61009', 'C', '6', '1.5', '1', '100', 'A', '30', '6', '6'])
      expect(lights.maxZs).toBe(remade({ ...lights, maxZs: '' }, {}, false).maxZs)
      expect(call({ ...like, live: '4' }, ['Lights'], like).live).toBe('4')
      // the wrong one was pressed first
      expect(has(call(like, ['Cooker', 'Lights'], like), 'desc', 'rating', 'live', 'cpc', 'points')).toEqual(['Lights', '6', '1.5', '1', ''])
    })
    it('has nothing on it but that where it is spare, and all of it again where it was not', () => {
      expect(Object.entries(call(like, ['Spare'], like)).filter(([, v]) => v)).toEqual([['no', '2'], ['desc', 'Spare']])
      expect(Object.entries(call({ no: '3' }, ['Lights', 'Spare'])).filter(([, v]) => v)).toEqual([['no', '3'], ['desc', 'Spare']])
      expect(call(like, ['Spare', 'Lights'], like)).toMatchObject(call(like, ['Lights'], like))
      expect(Object.entries(call(like, ['Spare', 'Lights', 'Spare'], like)).filter(([, v]) => v)).toEqual([['no', '2'], ['desc', 'Spare']])
    })
    it('is as it was once the name is taken off again', () => {
      expect(Object.entries(call({ no: '1' }, ['Lights', ''])).filter(([, v]) => v)).toEqual([['no', '1']])
      expect(call({ no: '1', rating: '10', wiring: 'A' }, ['Lights', ''])).toMatchObject({ desc: '', rating: '10', wiring: 'A', live: '', cpc: '' })
      expect(call(like, ['Lights', ''], like)).toMatchObject({ ...like, desc: '' })
      expect(call(like, ['Spare', ''], like)).toMatchObject({ desc: '', bs: 'BS EN 61009', rating: '32', live: '2.5', rcdType: 'A' })
    })
    it('has a fuse of a size that there is', () => {
      const lights = remade(call({ no: '1' }, ['Lights']), { bs: 'BS 3036' }, false)
      expect(has(lights, 'type', 'rating')).toEqual(['', '5'])
      expect(remade(lights, { bs: 'BS EN 60898' }, false).rating).toBe('6')
      expect(call(lights, ['Cooker']).rating).toBe('30')
      expect(remade({ no: '1', desc: 'Lights', bs: 'BS EN 60898', rating: '10' }, { bs: 'BS 3036' }, false).rating).toBe('10')
    })
  })
  it('has the highest Zs of what it is now, whatever it was in between', () => {
    const put = (r: Row, ...all: Row[]) => all.reduce((x, to) => remade(x, to, false), r)
    const [mcb, rcbo, fuse] = [{ bs: 'BS EN 60898' }, { bs: 'BS EN 61009' }, { bs: 'BS 3036' }]
    const begun = put({ no: '1', rcdIdn: '30' }, rcbo, { type: 'B' }, { rating: '32' })
    expect(begun.maxZs).toBe('1.37')
    // there is no rewirable fuse of 32 A, and what an RCD lets it be is not said of a circuit that has none any longer
    expect(put(begun, fuse).maxZs).toBe('')
    for (const by of [[fuse], [fuse, { rating: '30' }], [fuse, mcb], [mcb, fuse, { rating: '30' }, rcbo], [{ bs: 'BS 88-3' }]]) {
      expect(put(begun, ...by, mcb, { rating: '32' }, { type: 'B' }).maxZs, JSON.stringify(by)).toBe('1.37')
      expect(put(begun, ...by, rcbo, { rating: '32' }, { type: 'C' }).maxZs, JSON.stringify(by)).toBe('0.68')
    }
    // one that somebody has written stays, and so does the one that is being written
    expect(put({ ...begun, maxZs: '1.1' }, fuse, mcb, { type: 'B' }).maxZs).toBe('1.1')
    expect(put(begun, { maxZs: '1.2' }).maxZs).toBe('1.2')
  })
  it('says what the letter for its wiring is, and before that which letters are the common ones', () => {
    expect([wiringSays('A'), wiringSays(' f '), wiringSays('Z')]).toEqual(['Thermoplastic insulated/sheathed cables', 'Thermoplastic SWA cables', ''])
    expect(wiringSays('')).toMatch(/^A is twin and earth/)
  })
  it('has its cable in one box, as it is said', () => {
    expect(['2.5/1.5', '2.5 / 1.5', '2.5 1.5', '2.5+1.5', '2.5/', '16', ''].map(cableOf)).toEqual([['2.5', '1.5'], ['2.5', '1.5'], ['2.5', '1.5'], ['2.5', '1.5'], ['2.5', ''], ['16', ''], ['', '']])
  })
  it('is said in a few words', () => {
    expect(deviceWords(ring)).toBe('RCBO B32 A · 2.5/1.5 mm²')
    expect(deviceWords({ bs: 'BS 3036', rating: '30' })).toBe('Rewirable fuse 30 A')
    expect(deviceWords({})).toBe('')
  })
})
