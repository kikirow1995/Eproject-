import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import type { Certificate, Project } from '../model/types'
import type { CheckRow } from './check'
import { FORM, PICKS, pickId } from './forms'
import { itemSaid, jobKey, lineOf, looks, small, unread } from './looks'
import { LAID } from './names'
import { chkKey, sigKey, tblKey, type FormDef, type Row } from './schema'

const TODAY = '2027-03-10'
const form = (pick: string): FormDef => PICKS.find((f) => pickId(f) === pick)!
const made = (pick: string, data: Record<string, unknown>, more: Partial<Certificate> = {}): Certificate => {
  const [formId, variant] = pick.split(':')
  return { id: 'c1', formId, number: 'X-0001', status: 'draft', created: '', updated: '', laid: LAID, data: { ...data, ...(variant ? { variant } : {}) }, ...more }
}
const empty = () => newProject('Test')
const found = (pick: string, data: Record<string, unknown>, p: Project = empty()) => looks(form(pick), made(pick, data), p, TODAY)
/** What it says of one rule, or nothing. */
const says = (code: string, pick: string, data: Record<string, unknown>, p?: Project): string | undefined => {
  const r = found(pick, data, p).find((x) => x.code === code)
  return r && `${r.level}: ${r.text}`
}

/** A circuit with nothing the matter with it, as another app would write it down. */
const good: Row = { no: '1', desc: 'Sockets', wiring: 'A', method: 'C', points: '6', live: '4', cpc: '1.5', maxT: '0.4', bs: '61009', type: 'B', rating: '20', ka: '6', maxZs: '2.19', rcdBs: '61009', rcdType: 'A', rcdIdn: '30', rcdRating: '20', r1: 'N/A', rn: 'N/A', r2: 'N/A', r1r2: '0.42', r2only: '', irV: '500', irLL: '>999', irLE: '>999', pol: '✓', zs: '0.75', rcdMs: '24', rcdBtn: '✓', afdd: 'N/A', remarks: '' }
const board = (circuits: Partial<Row>[], f: Partial<Row> = {}) => [{ id: 'b1', f: { name: 'DB1', zdb: '0.33', ipf: '0.9', rcdBs: 'N/A', rcdType: 'N/A', rcdIdn: 'N/A', ...f } as Row, circuits: circuits.map((c, i) => ({ ...good, no: String(i + 1), ...c }) as Row) }]
const report = (circuits: Partial<Row>[], f?: Partial<Row>, more: Record<string, unknown> = {}) => ({ boards: board(circuits, f), ...more })

describe('what looks out of place on a certificate', () => {
  it('says nothing about one that has not been begun, nor about one with everything as it should be', () => {
    for (const f of PICKS) expect([pickId(f), found(pickId(f), {})]).toEqual([pickId(f), []])
    expect(found('eicr', report([{}, { desc: 'Lights', live: '1.5', cpc: '1', rating: '6', rcdRating: '6', maxZs: '7.28', r1r2: '0.8', zs: '1.15' }], {}, { earthing: 'TN-C-S (PME)', meansEarthing: 'Distributor’s facility', ze: '0.2', ipf: '1.2', u: '230', u0: '230', freq: '50', liveConductors: '1-phase, 2-wire', supplyRating: '80', mainRating: '100', maxDemand: '60', inspDateFrom: '2027-03-01', inspDateTo: '2027-03-02', nextInspectionDate: '2032-03-01', agreedLimitations: 'None' }))).toEqual([])
  })

  it('gives each a key of its own that has the certificate in it, and stays the same whatever the figures come to', () => {
    const bad = (zs: string) => found('eicr', report([{ zs, rcdRating: '40' }, { zs, rcdRating: '40', no: '1' }, { type: 'A' }], { rcdType: 'C', rcdIdn: '40' }, { ze: '0.9', earthing: 'TN-S', inspDateFrom: '2027-03-01', nextInspectionDate: '2050-01-01' }))
    const keys = bad('9').map((r) => r.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.every((k) => /^[tbqr]:(c1|b1):/.test(k))).toBe(true)
    expect(bad('8.5').map((r) => r.key)).toEqual(keys)
  })

  it('can always be answered for: whoever was there knows', () => {
    expect(found('eic', report([{ type: 'A', zs: '5' }], {}, { [chkKey('insp', '5.0')]: '✗', ze: '0' })).every((r) => r.can)).toBe(true)
  })

  it('is said in few words, with nobody told off', () => {
    const all: CheckRow[] = [
      ...found('eicr', report([{ type: 'A' }, { rcdRating: '40', zs: '9', irLL: '1..2', irLE: '1.2' }, { no: '2', live: '1', rating: '32', maxZs: '99' }, { rcdType: '', cpc: '6' }], { rcdType: '', rcdIdn: '45', spdStatus: 'Not operational', zdb: '0.1', ipf: '9' }, { ze: '0.9', ipf: '40', earthing: 'TN-S', meansEarthing: 'Installation earth electrode', u: '400', liveConductors: '1-phase, 2-wire', freq: '60', supplyRating: '100', mainRating: '63', maxDemand: '140', mainTime: '30', inspDateFrom: '2027-03-01', inspDateTo: '2027-09-01', lastInspection: '2028-01-01', wiringAge: '10', alterationsAge: '20', nextInspectionDate: '2060-01-01', [chkKey('insp', '1.1')]: 'LIM' })),
      ...found('pat', { [tblKey('items')]: [{ tag: '1', cls: 'I', ir: '0.2', earth: '2', leak: '6', visual: '✗', result: 'Pass' }] }),
    ]
    expect(all.length).toBeGreaterThan(20)
    for (const r of all) {
      expect(r.text.length, r.text).toBeLessThan(270)
      expect(r.text).not.toMatch(/must|wrong\b|please|!|error|invalid/i)
      expect(r.text).toMatch(/[.)]$/)
    }
  })

  it('begins small after what it is about, but for names and for letters that stand for something', () => {
    expect(['The breaker', 'Zs 1.2 Ω', 'R1+R2 0.1 Ω', 'RCD time', 'Insulation reads', 'IΔn', 'It is', 'Ipf 3 kA'].map(small)).toEqual(['the breaker', 'Zs 1.2 Ω', 'R1+R2 0.1 Ω', 'RCD time', 'insulation reads', 'IΔn', 'it is', 'Ipf 3 kA'])
  })
})

describe('the circuits of a certificate', () => {
  it('has the letters in the wrong boxes said once a board, with one press for all of them', () => {
    // as another app writes them: the type of the RCD under the type of the breaker as well
    const data = report([{ type: 'A' }, { type: 'A' }, { type: 'A', maxZs: '' }, {}, { desc: 'Spare', type: 'A', zs: '', r1r2: '' }])
    const all = found('eicr', data).filter((r) => r.code === 'dev-type')
    expect(all).toHaveLength(1)
    const [r] = all
    expect(r).toMatchObject({ level: 'warn', key: 'b:c1:b1:dev-type', section: 'boards', field: 'b0:r0:type' })
    // a spare way that has one on it is on the certificate as well
    expect(r.text).toMatch(/^DB1: 4 RCBOs are down as type A \(circuits 1 to 3 and 5\)\. That is a type of RCD/)
    expect(r.fix!.label).toBe('Make them type B')
    const rows = (r.fix!.values.boards as { circuits: Row[] }[])[0].circuits
    expect(rows.map((x) => `${x.type}/${x.rcdType}`)).toEqual(Array(5).fill('B/A'))
    expect(says('dev-type', 'eicr', { boards: r.fix!.values.boards })).toBeUndefined()
  })

  it('has the rest of them by the line, under the name of the board, the circuit and what it is', () => {
    expect(says('rcd-rating', 'eicr', report([{}, { rcdRating: '40' }]))).toBe('warn: DB1, circuit 2 Sockets: the RCBO is down as 20 A in one column and 40 A in the other. One device has one rating.')
    expect(says('zs-over', 'eicr', report([{ zs: '5.2' }]))).toMatch(/^warn: DB1, circuit 1 Sockets: Zs 5\.2 Ω is well above Zdb and R1\+R2 together/)
    expect(says('zs-over', 'eicr', report([{ zs: '0.8' }]))).toBeUndefined()
  })

  it('goes by nothing that is only expected, marked or off the end of a small scale', () => {
    expect(says('zs-over', 'eicr', report([{ zs: '5.2', exp: 'zs' }]))).toBeUndefined()
    expect(lineOf({ ...good, zs: 'LIM', irLL: '>20', irLE: '>999', rcdMs: 'N/V' })).toMatchObject({ zs: undefined, irLL: undefined, irLE: 999, rcdMs: undefined })
  })

  it('says of a job’s circuit what the job would, under the same key, so that it is looked at once', () => {
    const p = buildDemo()
    const c = p.circuits.find((x) => x.kind === 'cooker') ?? p.circuits[0]
    const r = found('eicr', report([{ cid: c.id, zs: '5.2' }, { zs: '5.2' }]), p).filter((x) => x.code === 'zs-over')
    expect(r.map((x) => [x.key, x.job])).toEqual([[jobKey(c.id, 'zs-over'), true], ['t:c1:b1:2:zs-over', undefined]])
  })

  it('knows a line of a board from another app by its number, or by its place where that is no help', () => {
    const keys = (nos: string[]) => found('eicr', report(nos.map((no) => ({ no, rcdRating: '40' })))).filter((r) => r.code === 'rcd-rating').map((r) => r.key)
    expect(keys(['7', '9'])).toEqual(['t:c1:b1:7:rcd-rating', 't:c1:b1:9:rcd-rating'])
    expect(keys(['7', '7', ''])).toEqual(['t:c1:b1:r0:rcd-rating', 't:c1:b1:r1:rcd-rating', 't:c1:b1:r2:rcd-rating'])
  })

  it('knows a board by its own id, or by its place where two have the same or it has none that will do', () => {
    const keys = (...ids: string[]) => found('eicr', { boards: ids.map((id) => ({ ...board([{ rcdRating: '40' }])[0], id })) }).filter((r) => r.code === 'rcd-rating').map((r) => r.key.split(':')[2])
    expect(keys('b1', 'k2')).toEqual(['b1', 'k2'])
    expect(keys('b1', 'b1', 'k2')).toEqual(['#0', '#1', 'k2'])
    expect(keys('', 'k:2')).toEqual(['#0', '#1'])
  })

  it('says what only shows with the lines side by side once, and not again on each of them', () => {
    const data = report([{ r1r2: '0.3', zs: '1.3' }, { r1r2: '0.5', zs: '1.5' }, { r1r2: '0.7', zs: '1.7' }, { r1r2: '0.6', zs: '1.6' }], { zdb: '0.2' })
    expect(says('zdb-apart', 'eicr', data)).toMatch(/^warn: DB1: on 4 circuits Zs less R1\+R2 comes to 1 Ω, and Zdb is down as 0\.2 Ω/)
    expect(says('zs-over', 'eicr', data)).toBeUndefined()
  })

  it('looks at the RCD of the whole board where that is, and not on every circuit behind it', () => {
    const data = report([{ bs: '60898', rcdBs: '61008', rcdType: '', rcdIdn: '45', rcdRating: '63' }, { bs: '60898', rcdBs: '61008', rcdType: '', rcdIdn: '45', rcdRating: '63' }], { rcdBs: '61008', rcdType: '', rcdIdn: '45' })
    expect(found('eicr', data).filter((r) => /^rcd-(type|idn)$/.test(r.code)).map((r) => [r.field, r.key])).toEqual([['b0:rcdType', 'b:c1:b1:rcd-type'], ['b0:rcdIdn', 'b:c1:b1:rcd-idn']])
    // a time on a line that has no RCD of its own is the time of that one
    const own: Partial<Row> = { bs: '60898', rcdBs: 'N/A', rcdType: 'N/A', rcdIdn: 'N/A', rcdRating: 'N/A', rcdMs: '24' }
    expect(says('rcd-none', 'eicr', report([own], { rcdBs: '61008', rcdType: 'A', rcdIdn: '30' }))).toBeUndefined()
    expect(says('rcd-quick', 'eicr', report([{ ...own, rcdMs: '2' }], { rcdBs: '61008', rcdType: 'A', rcdIdn: '30' }))).toMatch(/tripping in 2 ms/)
    expect(says('rcd-none', 'eicr', report([own]))).toMatch(/there is an RCD time of 24 ms, but no RCD is given for the circuit/i)
  })

  it('holds a board to what the supply gives it, and speaks of surge protection that is not working', () => {
    const supply = { ze: '0.35', ipf: '1.2', earthing: 'TN-C-S (PME)' }
    expect(says('zdb-under', 'eicr', report([], { zdb: '0.1' }, supply))).toMatch(/^warn: DB1: Zdb 0\.1 Ω is less than the 0\.35 Ω of Ze/)
    expect(says('ipf-over', 'eicr', report([], { ipf: '6' }, supply))).toMatch(/^warn: DB1: Ipf 6 kA is more than the 1\.2 kA at the supply/)
    expect(found('eicr', report([], { zdb: '0.36', ipf: '1.1' }, supply)).filter((r) => /^(zdb|ipf)/.test(r.code))).toEqual([])
    // the ground round an electrode does not give the same answer twice
    expect(says('zdb-under', 'eicr', report([], { zdb: '36' }, { ze: '40', earthing: 'TT' }))).toBeUndefined()
    expect(says('zdb-under', 'eicr', report([], { zdb: '4' }, { ze: '40', earthing: 'TT' }))).toMatch(/Zdb 4 Ω is less than the 40 Ω of Ze/)
    expect(says('spd', 'eicr', report([], { spdStatus: 'Not operational' }))).toMatch(/^warn: DB1: the surge protection is down as not working/)
  })

  it('has the same rules for the one circuit of a Minor Works, in the boxes that has', () => {
    const one = { devBs: 'BS EN 61009', devType: 'A', devRating: '20', rcdType: 'A', rcdBs: 'BS EN 61009', rcdIdn: '30', rcdRating: '40', liveCsa: '2.5', cpcCsa: '1.5', ze: '0.2', r1r2: '0.4', zs: '3' }
    const all = found('meiwc', one)
    expect(all.map((r) => [r.code, r.field]).slice(0, 2)).toEqual([['dev-type', 'devType'], ['rcd-rating', 'rcdRating']])
    expect(all[0].fix!.values).toEqual({ devType: 'B' })
    expect(says('zs-over', 'meiwc', one)).toMatch(/^warn: Zs 3 Ω is well above Zdb and R1\+R2 together/)
    const p = buildDemo()
    expect(looks(form('meiwc'), made('meiwc', one, { covers: [p.circuits[0].id] }), p, TODAY).find((r) => r.code === 'rcd-rating')).toMatchObject({ key: jobKey(p.circuits[0].id, 'rcd-rating'), job: true })
  })
})

describe('a figure that cannot be read as one', () => {
  it('is spoken of, because nothing that goes by figures would see it', () => {
    expect(says('unread-zs', 'eicr', report([{ zs: '0..75' }]))).toBe('warn: DB1, circuit 1 Sockets: “0..75” under Zs is not a figure that can be checked.')
    expect(says('unread', 'eicr', { ze: 'O.35' })).toMatch(/^warn: “O\.35” under “.*” is not a figure that can be checked/)
    expect(says('unread-irPos', 'pv-array', { [tblKey('strings')]: [{ string: '1', irPos: '1.2.3' }] })).toMatch(/^warn: String 1: “1\.2\.3” under “Positive to earth \(MΩ\)” is not a figure/)
  })

  it('is put right in one press where it can only be one thing, and along with the other quick ones where it is only its unit', () => {
    for (const [v, to] of [['0..75', '0.75'], ['O.35', '0.35'], ['.35', '0.35'], ['0 .35', '0.35'], ['1.', '1'], ['0.35,', '0.35']]) expect(unread(v, 'Ω'), v).toEqual({ to })
    for (const [v, to] of [['0.35 Ω', '0.35'], ['0,35ohms', '0.35'], ['<0.05 Ohm', '<0.05']]) expect(unread(v, 'Ω'), v).toEqual({ to, unit: true })
    for (const [v, to] of [['>999 MΩ', '>999'], ['>200M', '>200'], ['200 meg', '200'], ['200 mΩ', '200'], ['>999 Mohms', '>999'], ['1,000 MΩ', '1000']]) expect(unread(v, 'MΩ'), v).toEqual({ to, unit: true })
    for (const [v, to] of [['999+', '>999'], ['200 +', '>200'], ['+999', '>999']]) expect(unread(v, 'MΩ'), v).toEqual({ to })
    expect([unread('24ms', 'ms'), unread('24 mS', 'ms'), unread('65 dBA', 'dB(A)'), unread('16mm2', 'mm²'), unread('10 years', 'years')]).toEqual(['24', '24', '65', '16', '10'].map((to) => ({ to, unit: true })))
    const r = found('eicr', { supplyRating: '100A' }).find((x) => x.code === 'unread')!
    expect(r.text).toMatch(/“100A” under “.*” has its unit in the box with it, so it is not checked/)
    expect(r.fix).toMatchObject({ label: 'Make it 100', values: { supplyRating: '100' }, alone: false })
    expect(found('eicr', { ze: 'O.35' }).find((x) => x.code === 'unread')!.fix!.alone).toBe(true)
  })

  it('is worked out where it was given in another unit, and never taken for one of its own', () => {
    const to = (v: string, unit: string) => unread(v, unit)?.to
    // half a megohm is a fail, and five hundred of them are as good as it gets
    expect([to('500 kΩ', 'MΩ'), to('0.5k', 'MΩ'), to('>2 GΩ', 'MΩ')]).toEqual(['0.5', '0.0005', '>2000'])
    expect([to('35 mΩ', 'Ω'), to('1.2 kΩ', 'Ω'), to('0.024 s', 'ms'), to('1600 A', 'kA'), to('0.03A', 'mA'), to('180 mins', 'h'), to('3 hours', 'minutes')]).toEqual(['0.035', '1200', '24', '1.6', '30', '3', '180'])
    // and where it could be a slip either way it is only said
    expect([unread('>999 Ω', 'MΩ'), unread('0.35 MΩ', 'Ω'), unread('0.35 V', 'Ω')]).toEqual([{ other: true }, { other: true }, { other: true }])
    expect(unread('1,250 Ω', 'Ω')).toEqual({ unit: true })
    const r = found('eicr', report([{ irLE: '500 kΩ' }])).find((x) => x.code === 'unread-irLE')!
    expect(r).toMatchObject({ text: 'DB1, circuit 1 Sockets: “500 kΩ” under insulation, live to earth is not in MΩ, so it is not checked.', fix: { label: 'Make it 0.5', alone: true } })
  })

  it('is not what is said in place of one or beside it, two readings in one box, or a size put in a way of its own', () => {
    for (const v of ['', 'N/A', 'LIM', 'N/V', '-', '0.35', '0,35', '>999', '<0.05', '0.35/0.42', '0.3 to 0.5', '24 & 26', '0.35, 0.42', 'off scale', 'see note 3', 'LIM 2', 'N/A 1', 'as cct 4', 'Note 4', '0.35 at DB', '0.35 (see 2)', '0.35 max']) expect(unread(v, 'Ω'), v).toBeUndefined()
    for (const v of ['1.2.3', '0.3S', '-0.3', 'l.35', '0.35*']) expect(unread(v, 'Ω'), v).toEqual({})
    expect(unread('30+', 'years')).toBeUndefined()
    expect(says('unread', 'eicr', { earthCsa: '16 steel', supplyRating: '80 (sealed)', wiringAge: '30+ years' })).toBeUndefined()
  })

  it('takes a comma in a thousand megohms for what it is', () => {
    expect(lineOf({ ...good, irLL: '1,000', irLE: '>2,000' })).toMatchObject({ irLL: 1000, irLE: 2000 })
    expect(found('eicr', report([{ irLL: '1,000', irLE: '1,000' }]))).toEqual([])
    expect(says('pass-with', 'pat', { [tblKey('items')]: [{ tag: 'A1', cls: 'II', ir: '1,000', result: 'Pass' }] })).toBeUndefined()
  })
})

describe('the supply', () => {
  it('has a voltage, a frequency and a way of earthing that go together', () => {
    expect(says('volts', 'eicr', { liveConductors: '1-phase, 2-wire', u: '400' })).toMatch(/single-phase, at 400 V/)
    expect(says('volts', 'eicr', { liveConductors: '3-phase, 4-wire', u: '230' })).toMatch(/three-phase, at 230 V/)
    expect(says('volts', 'eicr', { liveConductors: '3-phase, 4-wire', u: '400' })).toBeUndefined()
    expect(says('freq', 'eicr', { freq: '60' })).toMatch(/down as 60 Hz/)
    expect(says('freq', 'eicr', { freq: '0', acdc: 'DC' })).toBeUndefined()
    expect(says('means', 'eicr', { earthing: 'TT', meansEarthing: 'Distributor’s facility' })).toMatch(/A TT supply has no earth of the distributor’s/)
    expect(says('means', 'eicr', { earthing: 'TN-S', meansEarthing: 'Installation earth electrode' })).toMatch(/only an electrode is given/)
    expect(says('means', 'eicr', { earthing: 'TN-S', meansEarthing: 'Distributor’s facility and installation earth electrode' })).toBeUndefined()
  })

  it('is judged by the same rules as that of a job', () => {
    expect(says('ze-high', 'eicr', { earthing: 'TN-C-S (PME)', ze: '0.62' })).toMatch(/^warn: Ze 0\.62 Ω is more than the 0\.35 Ω/)
    expect(says('demand', 'eicr', { maxDemand: '120', supplyRating: '100' })).toBe('warn: The maximum demand is down as 120 A, and the main fuse is 100 A.')
    expect(says('ra-high', 'eicr', { earthing: 'TT', electrodeRa: '260' })).toMatch(/260 Ω\. Over 200 Ω/)
    expect(says('ra-high', 'eicr', { earthing: 'TT', electrodeRa: '80' })).toBeUndefined()
  })

  it('has a main switch that the fuse does not overload, and an RCD in it only where one is given', () => {
    expect(says('main-small', 'eicr', { mainRating: '63', supplyRating: '100' })).toMatch(/^info: The main switch is rated at 63 A/)
    expect(says('main-small', 'eicr', { mainRating: '100', supplyRating: '100' })).toBeUndefined()
    expect(says('rcd-none', 'eicr', { mainTime: '24' })).toMatch(/nothing says that it is one/)
    expect(says('rcd-s', 'eicr', { mainRcdType: 'A', mainIdn: '100', mainDelay: '60', mainTime: '40' })).toMatch(/^warn: Main switch: a time-delayed RCD should hold/)
    expect(says('rcd-type', 'eicr', { mainRcdType: 'A', mainIdn: '30', mainTime: '24' })).toBeUndefined()
  })
})

describe('the dates', () => {
  it('has the next one after this one, in the time to come, and no further off than is usual', () => {
    const next = (pick: string, data: Record<string, unknown>) => says('next', pick, data)
    expect(next('fire-service', { visitDate: '2027-03-01', nextVisit: '2027-03-01' })).toBe('warn: The next service is not after this one.')
    // dated in the past when it went out: due the day it is issued
    expect(next('fire-service', { visitDate: '2026-01-01', nextVisit: '2026-07-01' })).toBe('warn: The next service is down for a day that has already passed.')
    expect(next('fire-service', { visitDate: '2027-03-01', nextVisit: '2028-03-01' })).toBe('info: The next service is 12 months away. Six months is the usual most.')
    expect(next('fire-service', { visitDate: '2027-03-01', nextVisit: '2027-09-01' })).toBeUndefined()
    expect(next('el-monthly', { visitDate: '2027-03-01', nextVisit: '2027-04-01' })).toBeUndefined()
    // one with a panel, in a big house, is looked at twice a year
    expect(next('fire-domestic-service', { fireGrade: 'A', visitDate: '2027-03-01', nextVisit: '2028-03-01' })).toBe('info: The next visit is 12 months away. Six months is the usual most.')
    expect(next('fire-domestic-service', { fireGrade: 'D1', visitDate: '2027-03-01', nextVisit: '2028-03-01' })).toBeUndefined()
    expect(next('pat', { visitDate: '2027-03-01', nextInterval: '5 years', nextVisit: '2032-03-01' })).toBeUndefined()
    expect(next('eicr:rented', { inspDateFrom: '2027-03-01', nextInspectionDate: '2037-03-01' })).toMatch(/^info: .*10 years away/)
    expect(next('eic', { nextInspection: '15 years', premises: 'Domestic' })).toMatch(/^info: The next inspection is 15 years away\. Ten years/)
    expect(next('eic', { nextInspection: '10 years', premises: 'Domestic' })).toBeUndefined()
  })

  it('takes nothing for granted about a place that nobody has said anything of', () => {
    // one that is here by itself, as one copied from another app may be
    const alone = { ...newProject('By itself'), only: 'certs' } as Project
    const next = (years: string, p: Project) => says('next', 'eic', { nextInspection: years }, p)
    expect(next('10 years', alone)).toBeUndefined()
    expect(next('15 years', alone)).toBe('info: The next inspection is 15 years away. Ten years is the usual most for a home that its owner lives in, and five for most other places.')
    expect(next('10 years', { ...alone, premises: 'commercial' })).toBe('info: The next inspection is 10 years away. Five years is the usual most here.')
    const six = report([{ ka: '6' }], { ipf: '7.2' })
    expect(says('ka', 'eicr', six, alone)).toMatch(/^info: .*In a consumer unit/)
    expect(says('ka', 'eicr', { ...six, premises: 'Commercial' }, alone)).toMatch(/^warn: .*marked for 6 kA\.$/)
  })

  it('has an interval in words that comes to the day beside it', () => {
    expect(says('next-apart', 'extinguishers', { visitDate: '2027-03-01', nextInterval: '12 months', nextVisit: '2027-09-01' })).toBe('info: “12 months” from 1 March 2027 is 1 March 2028, and the day given is 1 September 2027.')
    expect(says('next-apart', 'extinguishers', { visitDate: '2027-03-01', nextInterval: '12 months', nextVisit: '2028-02-20' })).toBeUndefined()
    expect(says('next-apart', 'pat', { visitDate: '2027-03-01', nextInterval: 'As listed for each item', nextVisit: '2027-09-01' })).toBeUndefined()
  })

  it('has nobody sign for a test before it was done, but whoever designed it or built it, and the customer', () => {
    const on = (role: string) => says('signed', 'eicr', { inspDateFrom: '2027-03-01', inspDateTo: '2027-03-02', [sigKey(role, 'date')]: '2027-02-01' })
    expect(on('inspector')).toMatch(/^warn: “Inspected and tested by” is dated before the inspection/)
    expect(says('signed', 'meiwc', { dateCompleted: '2027-03-02', [sigKey('declarant', 'date')]: '2027-02-01' })).toMatch(/is dated before the work was finished/)
    expect(says('signed', 'eicr', { inspDateTo: '2027-03-02', [sigKey('inspector', 'date')]: '2027-03-02' })).toBeUndefined()
  })

  it('has the last inspection before this one, and the alterations no older than the wiring', () => {
    expect(says('last', 'eicr', { inspDateFrom: '2027-03-01', lastInspection: '2027-03-01' })).toMatch(/no earlier than this one/)
    expect(says('last', 'eicr', { inspDateFrom: '2027-03-01', lastInspection: '2022-03-01' })).toBeUndefined()
    expect(says('ages', 'eicr', { wiringAge: '10', alterationsAge: '25' })).toMatch(/older than the wiring: 25 years, and 10/)
    expect(says('ages', 'eicr', { wiringAge: '30', alterationsAge: '5' })).toBeUndefined()
  })
})

describe('what could not be tested, and what was not right', () => {
  it('has a reason written down for every LIM and N/V', () => {
    const lim = (more: Record<string, unknown>) => says('lim', 'eicr', { [chkKey('insp', '1.1')]: 'LIM', [chkKey('insp', '1.2')]: 'LIM', ...report([{ zs: 'LIM' }]), ...more })
    expect(lim({})).toBe('warn: 3 boxes are marked LIM, and nothing is written under limitations. Say what could not be done, and who agreed to it.')
    expect(lim({ agreedLimitations: 'None', operationalLimitations: 'N/A' })).toMatch(/the limitations say “None”/)
    expect(lim({ operationalLimitations: 'No access to the loft' })).toBeUndefined()
    expect(says('lim', 'eicr', { [chkKey('insp', '1.1')]: 'N/V' })).toBe('warn: One box is marked N/V, and nothing is written under limitations. Say what could not be done and why.')
    // a form that has nowhere to say it
    expect(says('lim', 'eic', { [chkKey('insp', '1.0')]: 'LIM' })).toBeUndefined()
  })

  it('says so where cables that are hidden are ticked, and nothing is down as having been in the way', () => {
    const [a, b] = [chkKey('insp', '5.10'), chkKey('insp', '5.11')]
    const said = (more: Record<string, unknown>) => found('eicr', { [a]: '✓', [b]: '✓', ...more }).find((x) => x.code === 'hidden')
    // the limitations are still to be filled in
    expect(said({})).toBeUndefined()
    const r = said({ agreedLimitations: 'None', operationalLimitations: 'None' })!
    expect(r).toMatchObject({ level: 'info', field: 'agreedLimitations', text: 'Items 5.10 and 5.11 are ticked for cables that are hidden, and the limitations say “None”. LIM is usual for what could not be seen.' })
    // it marks them and no more: what was agreed, and with whom, is for whoever was there to say, and is asked for from then on
    expect(r.fix).toEqual({ label: 'Mark them LIM', alone: true, values: { [a]: 'LIM', [b]: 'LIM' } })
    expect(said({ agreedLimitations: 'None', operationalLimitations: 'None', ...r.fix!.values })).toBeUndefined()
    expect(says('lim', 'eicr', { agreedLimitations: 'None', operationalLimitations: 'None', ...r.fix!.values })).toBe('warn: 2 boxes are marked LIM, and the limitations say “None”. Say what could not be done, and who agreed to it.')
    expect(said({ agreedLimitations: 'None', operationalLimitations: 'No floor was lifted' })).toBeUndefined()
    // the full one has them under other numbers
    expect(found('eicr:full', { agreedLimitations: 'None', operationalLimitations: 'None', [chkKey('inspFull', '5.10')]: '✓' }).find((x) => x.code === 'hidden')?.text).toMatch(/^Item 7\.11\.1 is ticked/)
  })

  it('stops a certificate for new work that has something crossed on it, until somebody says why', () => {
    const r = found('eic', { [chkKey('insp', '5.0')]: '✗' }).find((x) => x.code === 'crossed')!
    expect(r).toMatchObject({ level: 'error', can: true, key: 'q:c1:insp:crossed', field: 'chk:insp:5.0' })
    expect(r.text).toMatch(/: item 5\.0 is crossed, and this certificate says that the work is as it should be\.$/)
  })

  it('holds a cross on the record of an isolation, or on a risk assessment, against what is said over the signature', () => {
    expect(says('crossed', 'isolation', { [chkKey('steps', '7')]: '✗', isoComments: 'The lock was lent to the plumber' })).toMatch(/item 7 is crossed, and whoever signs says that it was isolated, secured and proved dead\.$/)
    expect(says('crossed', 'risk', { [chkKey('hazards', '4')]: '✗', raControls: 'Barriers at both ends' })).toMatch(/item 4 is crossed, and whoever signs says that the controls are in place\.$/)
    const live = (raLive: string, first: string, raResidual = 'Low — proceed') => ['risk-live', 'risk-high'].map((code) => !!says(code, 'risk', { raLive, raResidual, [chkKey('hazards', '1')]: first }))
    expect([live('Yes', '✓'), live('Yes', 'N/A'), live('No', '✓'), live('No', '✓', 'High — do not proceed')]).toEqual([[true, false], [false, false], [false, false], [false, true]])
  })

  it('holds what is crossed on a report against its result, or asks for a word about it', () => {
    const list = (form('el-periodic').sections.find((s) => s.kind === 'checklist') as { id: string; items: { no: string }[] })
    const k = chkKey(list.id, list.items[1].no)
    expect(says('crossed', 'el-periodic', { [k]: '✗', overall: 'SATISFACTORY' })).toMatch(/^warn: .* is crossed, and the result says SATISFACTORY\.$/)
    expect(says('crossed', 'el-periodic', { [k]: '✗', overall: 'UNSATISFACTORY' })).toMatch(/^warn: .* is crossed, and nothing is written about it\.$/)
    expect(says('crossed', 'el-periodic', { [k]: '✗', overall: 'UNSATISFACTORY', defects: 'Two signs have fallen down' })).toBeUndefined()
    expect(says('crossed', 'el-periodic', { [k]: '✗', overall: 'UNSATISFACTORY', [`rem:${list.id}:${list.items[1].no}`]: 'Sign missing' })).toBeUndefined()
  })

  it('calls an item by its number, or by what it says where the list shows no numbers', () => {
    const list = (pick: string, id: string) => form(pick).sections.find((s) => s.id === id) as { items: { no: string; text: string }[] }
    const tried = list('visual', 'tried').items
    const crossed = (n: number) => says('crossed', 'visual', { overall: 'SATISFACTORY', ...Object.fromEntries(tried.slice(0, n).map((x) => [chkKey('tried', x.no), '✗'])) })
    expect(itemSaid(tried[0].no, tried)).toBe(`“${tried[0].text}”`)
    expect(crossed(1)).toContain(`: “${tried[0].text}” is crossed, and the result says SATISFACTORY.`)
    if (tried.length > 2) expect(crossed(3)).toContain(': 3 items are crossed,')
    // two are named, unless their names would fill the bar on a phone by themselves
    const bath = list('visual', 'bathroom').items
    const both = (n: number) => says('crossed', 'visual', { overall: 'SATISFACTORY', ...Object.fromEntries(bath.slice(0, n).map((x) => [chkKey('bathroom', x.no), '✗'])) })
    expect([both(1), both(2)]).toEqual([expect.stringContaining(`: “${bath[0].text}” is crossed,`), expect.stringContaining(': 2 items are crossed,')])
    expect(itemSaid('5.0', list('eic', 'insp').items)).toBe('item 5.0')
    expect(itemSaid('x', [{ no: 'x', as: '', text: 'So many words that it would take up the whole of the line, and another one after it' } as never])).toBe('“So many words that it would take up the whole of the line, and…”')
    // and nothing is said of an item that has no name of any kind but that
    expect(itemSaid('x', [])).toBe('item x')
  })

  it('has a system that works where the result says so, and no part of it unsatisfactory', () => {
    expect(says('left-off', 'el-periodic', { overall: 'SATISFACTORY', systemOperational: 'No' })).toMatch(/down as not left working/)
    expect(says('left-off', 'el-periodic', { overall: 'UNSATISFACTORY', systemOperational: 'No' })).toBeUndefined()
    expect(says('bad-part', 'visual', { overall: 'SATISFACTORY', cuCondition: 'Unsatisfactory' })).toMatch(/^warn: “.*” is down as unsatisfactory, and the result says SATISFACTORY/)
    expect(says('bad-part', 'visual', { overall: 'UNSATISFACTORY', cuCondition: 'Unsatisfactory' })).toBeUndefined()
  })

  it('says where an observation has no place, and where something is ticked that the job has not got', () => {
    expect(says('obs-where', 'eicr', { obs: [{ code: 'C2', text: 'Damaged socket', where: '', item: '' }, { code: 'C2', text: 'Damaged light', where: 'Hall', item: '' }] })).toBe('info: One observation does not say where it is.')
    const p = buildDemo()
    p.points = p.points.filter((x) => x.kind !== 'battery')
    p.assets = []
    const r = found('eic', { [chkKey('insp', '15.0')]: '✓' }, p).find((x) => x.code === 'item-none')
    expect(r).toMatchObject({ level: 'info', text: 'Item 15.0 is ticked, and the build has no battery on it.', fix: { label: 'Make it N/A', values: { [chkKey('insp', '15.0')]: 'N/A' } } })
    expect(says('item-none', 'eic', { [chkKey('insp', '15.0')]: 'N/A' }, p)).toBeUndefined()
  })
})

describe('the lines of a table', () => {
  const pat = (r: Row) => says('pass-with', 'pat', { [tblKey('items')]: [{ tag: 'A1', desc: 'Kettle', cls: 'I', ir: '>19.9', earth: '0.08', visual: '✓', polarity: '✓', works: '✓', result: 'Pass', ...r }] })

  it('has no appliance that passed with a figure that fails', () => {
    expect(pat({})).toBeUndefined()
    expect(pat({ ir: '0.01', earth: '9.9', visual: '✗' })).toBe('warn: Item A1, Kettle: it is down as a pass with insulation of 0.01 MΩ (the least is 1 MΩ), an earth of 9.9 Ω (the most is 0.1 Ω and its lead) and a visual inspection that it failed.')
    expect(pat({ ir: '0.5' })).toMatch(/the least is 1 MΩ, but for a heater of 3 kW or more/)
    expect(pat({ cls: 'II', ir: '1.5', earth: 'N/A' })).toMatch(/the least is 2 MΩ/)
    expect(pat({ sort: 'Portable', leak: '6.2' })).toMatch(/6\.2 mA of leakage \(the most is 5 mA\)/)
    expect(pat({ sort: 'Portable', leak: '1.2' })).toBeUndefined()
    expect(pat({ fuse: '13', fuseNeeded: '3' })).toMatch(/a 13 A fuse \(it needs 3 A\)/)
    expect(pat({ action: 'Taken out of use' })).toMatch(/it says “Taken out of use”, and its result is Pass/)
    expect(pat({ result: 'Fail', action: 'Repaired and passed' })).toMatch(/its result is Fail/)
  })

  it('allows an appliance the resistance of its own lead', () => {
    // 10 m of 0.75 mm² is a quarter of an ohm by itself
    expect(pat({ earth: '0.34', lead: '10×0.75' })).toBeUndefined()
    expect(pat({ earth: '0.34', lead: '1.5×0.75' })).toMatch(/an earth of 0\.34 Ω \(the most is 0\.1 Ω and its lead, 0\.04 Ω\)/)
    expect(pat({ earth: '0.34' })).toBeUndefined()
  })

  it('has something written about whatever failed, and a reading of the earth of what is class I', () => {
    const items = (r: Row, more = {}) => ({ [tblKey('items')]: [{ tag: 'A1', cls: 'I', ...r }], ...more })
    expect(says('failed-bare', 'pat', items({ result: 'Fail', earth: '9' }))).toBe('warn: Item A1: it failed, and nothing says what was done about it.')
    expect(says('failed-bare', 'pat', items({ result: 'Fail', earth: '9', action: 'Scrapped' }))).toBeUndefined()
    expect(says('failed-bare', 'pat', items({ result: 'Fail', earth: '9' }, { defects: 'Kettle thrown away' }))).toBeUndefined()
    expect(says('no-earth', 'pat', items({ result: 'Pass', ir: '>19.9' }))).toMatch(/^info: Item A1: it is class I and passed, with no reading of its earth/)
    expect(says('no-earth', 'pat', items({ result: 'Pass', ir: '>19.9', earth: '0.05' }))).toBeUndefined()
  })

  it('has no extinguisher that is condemned and passed, or on a fire it is not for', () => {
    const one = (code: string, r: Row) => says(code, 'extinguishers', { visitDate: '2027-03-01', [tblKey('extinguishers')]: [{ location: 'Kitchen', ...r }] })
    expect(one('pass-with', { codes: 'Condemned', result: 'Pass' })).toBe('warn: Extinguisher 1, Kitchen: it is down as condemned, and as a pass.')
    expect(one('pass-with', { codes: 'Basic service', result: 'Pass' })).toBeUndefined()
    expect(one('fire-class', { type: 'CO2', fireClass: 'A' })).toMatch(/CO2 is for burning liquids and electrical equipment, and this says class A/)
    expect(one('fire-class', { type: 'CO2', fireClass: 'B' })).toBeUndefined()
    expect(one('fire-class', { type: 'Water', fireClass: 'AB' })).toMatch(/water is for wood/i)
    for (const fireClass of ['A', 'B', 'ABC', 'F']) expect(one('fire-class', { type: 'Water mist', fireClass }), fireClass).toBeUndefined()
    expect(one('next', { next: '2027-02-01' })).toMatch(/the next one is not after this one/)
    expect(one('next', { next: '2028-02-01' })).toBeUndefined()
  })

  it('has alarms that are not past the year they were to be replaced by', () => {
    const one = (expiry: string) => says('expired', 'fire-domestic-service', { visitDate: '2027-03-01', [tblKey('alarms')]: [{ location: 'Landing', expiry }] })
    expect(one('2024')).toMatch(/^warn: Alarm 1, Landing: it was to be replaced by 2024/)
    expect(one('2027')).toBeUndefined()
    expect(one('03/2031')).toBeUndefined()
    expect(one('2027-01-31')).toMatch(/replaced by 31 January 2027/)
  })

  it('has strings of panels that come to what their modules do, and alike where they are alike', () => {
    const one = (code: string, ...r: Row[]) => says(code, 'pv-array', { [tblKey('strings')]: r.map((x, i) => ({ string: String(i + 1), ...x })) })
    expect(one('voc-modules', { modules: '10', vocStc: '41.2', voc: '392' })).toBeUndefined()
    expect(one('voc-modules', { modules: '10', vocStc: '41.2', voc: '300' })).toBe('warn: String 1: it reads 300 V, and its 10 modules come to 412 V together. Look for one that is left out, or wired the wrong way round.')
    expect(one('voc-modules', { modules: '10', vocStc: '41.2', voc: '365' })).toMatch(/^info: .*A hot day takes about a tenth off/)
    // some write down what the whole string comes to
    expect(one('voc-modules', { modules: '10', vocStc: '412', voc: '392' })).toBeUndefined()
    expect(one('voc-modules', { modules: '10', vocStc: '41.2', voc: '560' })).toMatch(/Count them again/)
    expect(one('voc-apart', { modules: '8', voc: '330' }, { modules: '8', voc: '328' }, { modules: '8', voc: '280' })).toMatch(/^warn: String 3: it reads 280 V with 8 modules/)
    expect(one('voc-apart', { modules: '8', voc: '330' }, { modules: '6', voc: '248' })).toBeUndefined()
    expect(one('ir-volts', { modules: '10', vocStc: '41.2', irV: '250' })).toMatch(/tested at 250 V\. For a string of 412 V it is 1000 V/)
    expect(one('ir-volts', { modules: '8', vocStc: '41.2', irV: '500' })).toBeUndefined()
    expect(one('low-irPos', { modules: '10', vocStc: '41.2', irPos: '0.7' })).toMatch(/insulation of 0\.7 MΩ is below the 1 MΩ minimum/)
    // two panels in a string come under the lower limit
    expect(one('low-irPos', { modules: '2', vocStc: '41.2', irPos: '0.7' })).toBeUndefined()
  })

  it('has no light that ran for less time than the others with nothing said about it', () => {
    const one = (r: Row) => says('ran-short', 'el-monthly', { onBattery: '60', [tblKey('fittings')]: [{ ref: '3', location: 'Stairs', ...r }] })
    expect(one({ lamp: '✓', minutes: '12' })).toBe('warn: Fitting 3, Stairs: it was on battery for 12 minutes, and the others for 60. If it went out by itself, it failed.')
    expect(one({ lamp: '✓', minutes: '60' })).toBeUndefined()
    expect(one({ lamp: '✓', minutes: '' })).toBeUndefined()
    expect(one({ lamp: '✗', minutes: '12' })).toBeUndefined()
    expect(one({ lamp: '✓', minutes: '12', notes: 'Switched back on early' })).toBeUndefined()
  })

  it('holds lines that failed against the result, but not one that has been put right since', () => {
    const lights = [{ ref: '1', func: '✓' }, { ref: '2', func: '✗' }]
    expect(says('row-good', 'el-periodic', { overall: 'SATISFACTORY', [tblKey('luminaires')]: lights })).toMatch(/: luminaire 2 is down as failed, and the result says SATISFACTORY\.$/)
    expect(says('row-good', 'el-periodic', { overall: 'SATISFACTORY', [tblKey('luminaires')]: lights, [tblKey('faults')]: [{ ref: '2', repaired: '2027-03-02' }] })).toBeUndefined()
    expect(says('row-good', 'el-periodic', { overall: 'UNSATISFACTORY', [tblKey('luminaires')]: lights })).toBeUndefined()
    expect(says('before', 'el-periodic', { [tblKey('faults')]: [{ ref: '2', failed: '2027-03-02', repaired: '2027-03-01' }] })).toMatch(/put right before the day that it failed/)
  })

  it('does not take a light that has failed again for one that was put right the last time', () => {
    const data = (faults: Row[], more: Row = {}) => ({ overall: 'SATISFACTORY', [tblKey('luminaires')]: [{ ref: '1', func: '✓' }, { ref: '2', func: '✗', ...more }], [tblKey('faults')]: faults })
    const before = { ref: '2', failed: '2026-03-02', repaired: '2026-03-09' }
    // it is in the log for the last time, and for this one it is still to be put right
    expect(says('row-good', 'el-periodic', data([before, { ref: '2', failed: '2027-03-02' }]))).toMatch(/: luminaire 2 is down as failed, and the result says SATISFACTORY\.$/)
    expect(says('row-good', 'el-periodic', data([before, { ref: '2', failed: '2027-03-02', repaired: '2027-03-03' }]))).toBeUndefined()
    // only the last time is in it, and that was before the day that it was tried
    expect(says('row-good', 'el-periodic', data([before], { date: '2027-03-02' }))).toMatch(/luminaire 2 is down as failed/)
    expect(says('row-good', 'el-periodic', data([{ ref: '2', failed: '2027-03-02', repaired: '2027-03-02' }], { date: '2027-03-02' }))).toBeUndefined()
    // and the same light twice in the log is no slip
    expect(says('twice', 'el-periodic', data([before, { ref: '2', failed: '2027-03-02' }]))).toBeUndefined()
  })

  it('has nothing put right before the report that found it', () => {
    const one = (date: string, more = {}) => says('before', 'remedial', { reportDate: '2027-02-10', ...more, [tblKey('works')]: [{ code: 'C2', item: '1', date }] })
    expect(one('2027-02-01')).toMatch(/put right before the day of the report that found it, 10 February 2027/)
    expect(one('2027-02-12')).toBeUndefined()
    // made safe there and then, some days before the report was written
    const seen = { reportInspected: '2027-02-05' }
    expect(one('2027-02-05', seen)).toBeUndefined()
    expect(one('2027-02-04', seen)).toMatch(/put right before the day of the inspection that found it, 5 February 2027/)
  })

  it('is known by its number, its tag or its serial number, and by what is on it where it has none of those', () => {
    const [a, b] = [{ location: 'Kitchen', serial: 'S-1', codes: 'Condemned', result: 'Pass' }, { location: 'Hall', codes: 'Condemned', result: 'Pass' }]
    const of = (...r: Row[]) => found('extinguishers', { [tblKey('extinguishers')]: r }).filter((x) => x.code === 'pass-with').map((x) => [x.key, x.mark])
    expect(of(a, b)).toEqual([['r:c1:extinguishers:S-1:pass-with', { of: ['Condemned'] }], ['r:c1:extinguishers:r1:pass-with', { of: ['Condemned', 'Hall'] }]])
  })

  it('says where two have one number between them', () => {
    expect(says('twice', 'pat', { [tblKey('items')]: [{ tag: 'A1' }, { tag: 'A1' }, { tag: 'A2' }] })).toMatch(/^info: .*: 2 items are down as number A1\.$/)
    expect(says('twice', 'pat', { [tblKey('items')]: [{ tag: 'A1' }, { tag: 'A2' }, { tag: '' }, { tag: '' }] })).toBeUndefined()
  })
})

describe('the rest of the boxes', () => {
  it('has alarms loud enough to be heard, and louder where somebody is asleep', () => {
    expect(says('sound', 'fire-commission', { spl: '58' })).toMatch(/^warn: The lowest sound level is down as 58 dB\(A\)/)
    expect(says('sound', 'fire-commission', { spl: '68' })).toBeUndefined()
    expect(says('sound', 'fire-domestic', { spl: '78' })).toMatch(/at a bedroom door is down as 78 dB\(A\)/)
    expect(says('sound', 'fire-domestic', { spl: '86' })).toBeUndefined()
  })

  it('has emergency lights that last as long as they should, and as many of them as are listed', () => {
    expect(says('hours', 'el-periodic', { elDuration: '180' })).toMatch(/^warn: .*180 hours\. Check that it was not put in as minutes/)
    expect(says('hours', 'el-periodic', { elDuration: '1' })).toMatch(/^info: The lights are down as lasting an hour\. Three hours is usual/)
    expect(says('hours', 'el-periodic', { elDuration: '3' })).toBeUndefined()
    const two = { [tblKey('luminaires')]: [{ ref: '1', test: 'Functional' }, { ref: '1', test: 'Full duration' }, { ref: '2' }] }
    expect(says('count', 'el-periodic', { elCount: '2', ...two })).toBeUndefined()
    expect(says('count', 'el-periodic', { elCount: '12', ...two })).toBe('info: 12 lights are said to be there, and 2 are on the list.')
    expect(says('small', 'el-small', { elCount: '40' })).toMatch(/no more than 25 lights/)
    expect(says('small', 'el-small', { elCount: '14', elType: 'Self-contained' })).toBeUndefined()
  })

  it('works out the rate of false alarms where there is enough to go by', () => {
    const fire = { visitType: 'Six-monthly', devices: '40 / 6 / 12', falseAlarms: '3' }
    expect(says('rate', 'fire-service', { ...fire, falseAlarmRate: '0.75' })).toBe('warn: 3 false alarms with 40 detectors is 7.5 for every 100, and the rate is down as 0.75.')
    expect(says('rate', 'fire-service', { ...fire, falseAlarmRate: '7.5' })).toBeUndefined()
    expect(says('rate', 'fire-service', { ...fire, falseAlarmRate: 'Not applicable' })).toBeUndefined()
  })

  it('has a charge point that its device can carry, and protection for a broken neutral on PME', () => {
    expect(says('ev-dev', 'ev', { evRating: '7.4 kW (32 A)', devRating: '20' })).toMatch(/takes 32 A, and what protects it is 20 A/)
    expect(says('ev-dev', 'ev', { evRating: '22 kW (3-phase 32 A)', devRating: '40' })).toBeUndefined()
    expect(says('ev-pen', 'ev', { earthing: 'TN-C-S (PME)', evPen: 'Not applicable (TN-S or TT)' })).toMatch(/broken neutral/)
    expect(says('ev-pen', 'ev', { earthing: 'TT', evPen: 'Not applicable (TN-S or TT)' })).toBeUndefined()
  })

  it('has no more generation on a G98 notice than G98 is for, adding up what was there already', () => {
    const kw = (a: string, b: string, under = 'G98') => says('over-g98', 'sseg', { gUnder: under, [tblKey('sources')]: [{ state: 'New', kw1: a }, { state: 'Existing', kw1: b }] })
    expect(kw('3.6', '3.6')).toBe('warn: G98 is for up to 3.68 kW a phase, and there is 7.2 kW on phase 1. That comes under G99, which has to be agreed first.')
    expect(kw('3.68', '')).toBeUndefined()
    expect(kw('3.6', '3.6', 'G99')).toBeUndefined()
  })

  it('has the network operator told in time', () => {
    const late = (on: string, under = 'G98') => says('late', 'sseg', { gUnder: under, pvCommissioned: '2027-01-01', [sigKey('installer', 'date')]: on })
    expect([late('2027-01-28'), late('2027-01-31', 'G98/NI')]).toEqual([undefined, undefined])
    expect(late('2027-01-29')).toBe('info: The network operator is to be told within 28 days, counting the day of commissioning, and this is signed on day 29.')
    expect(late('', 'G98/NI')).toBe('info: The network operator is to be told within 30 days of commissioning, and today is day 68.')
  })

  it('has a notice in Northern Ireland under the recommendations that are for there, and no other', () => {
    const [nie, npg] = ['Northern Ireland Electricity Networks', 'Northern Powergrid']
    const under = (gUnder: string, dno: string) => says('for-ni', 'sseg', { gUnder, dno })
    expect(under('G98', nie)).toBe('warn: This goes to Northern Ireland Electricity Networks, and there it is G98/NI.')
    expect(under('G99/NI', npg)).toBe('warn: G99/NI is for Northern Ireland, and this goes to Northern Powergrid.')
    for (const [g, d] of [['G98', npg], ['G98/NI', nie], ['G98', ''], ['G83/2', nie]]) expect(under(g, d), `${g} ${d}`).toBeUndefined()
  })

  it('has the number of the report that the strings are in', () => {
    const which = (stringsIn: string, refArrayTest: string) => says('which-report', 'pv', { stringsIn, refArrayTest })
    for (const none of ['', 'N/A']) expect(which('In a report of their own', none), none).toBe('warn: The strings are said to have a report of their own, and its number is not given.')
    expect([which('In a report of their own', 'PVA-0001'), which('On this certificate', ''), which('', '')]).toEqual([undefined, undefined, undefined])
  })

  it('has no power put back on before it was tested, and nobody leaving before they came', () => {
    expect(says('back-on', 'isolation', { isoRestoredTime: '15:20', isoTested: 'No' })).toMatch(/put back on, and it is down as not tested and safe/)
    expect(says('back-on', 'isolation', { isoRestoredTime: '15:20', isoTested: 'Yes' })).toBeUndefined()
    expect(says('times', 'handover', { jobArrive: '14:00', jobLeave: '09:30' })).toMatch(/left before you arrived/)
    expect(says('times', 'handover', { jobArrive: '9.30', jobLeave: '14:00' })).toBeUndefined()
    expect(says('standby', 'fire-commission', { standby: '12' })).toMatch(/^info: .*for 12 hours\. Twenty-four is the usual least/)
    expect(says('standby', 'fire-commission', { standby: '24' })).toBeUndefined()
  })
})

it('looks at every form there is without falling over, whatever is in it', () => {
  for (const f of Object.values(FORM)) {
    const data: Record<string, unknown> = {}
    for (const s of f.sections) {
      if (s.kind === 'fields') for (const x of s.fields) data[x.id] = x.type === 'date' ? '2020-01-01' : x.options?.at(-1) ?? 'x 1..2'
      if (s.kind === 'checklist') for (const i of s.items) data[chkKey(s.id, i.no)] = s.outcomes.at(-1)
      if (s.kind === 'table') data[tblKey(s.id)] = [{}, Object.fromEntries(s.columns.map((c) => [c.id, c.type === 'tick' ? '✗' : c.options?.at(-1) ?? '1..2']))]
      if (s.kind === 'boards') data.boards = [{ id: 'x', f: {}, circuits: [{}, { ...good, zs: '..' }] }, { id: 'y', f: { name: 'B' }, circuits: [] }]
    }
    expect(() => looks(f, { ...made(f.id, data), formId: f.id }, buildDemo(), TODAY), f.id).not.toThrow()
  }
})
