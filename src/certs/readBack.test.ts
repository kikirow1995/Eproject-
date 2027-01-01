// Reading the circuits back off a PDF from before that page was laid out anew. What is in readBack.fixture.json is what is
// printed on two certificates that the app drew then, with a made-up company on them: every word, and where it is.

import { describe, expect, it } from 'vitest'
import type { Bit } from '../platform/pdf'
import kept from './readBack.fixture.json'
import { readBack } from './readBack'
import { missing } from './rebuilt'
import { spread } from './scheduleThird'
import type { Row } from './schema'

const pages = (which: 'one' | 'two'): Bit[][] => (kept[which] as unknown as [string, number, number, number, number][][]).map((bits) => bits.map(([s, x, y, w, h]) => ({ s, x, y, w, h })))
const usual: Row = { wiring: 'A', method: 'C', points: '8', live: '2.5', cpc: '1.5', maxT: '0.4', bs: 'BS EN 61009', type: 'B', rating: '32', ka: '6', maxZs: '1.37', rcdBs: 'BS EN 61009', rcdType: 'A', rcdIdn: '30', rcdRating: '32', r1: '0.42', rn: '0.42', r2: '0.71', r1r2: '0.31', irV: '500', irLL: '>999', irLE: '>999', pol: '✓', zs: '0.63', rcdMs: '24', rcdBtn: '✓', afdd: 'N/A' }
const without = (r: Row, ...ids: string[]) => Object.fromEntries(Object.entries(r).filter(([k]) => !ids.includes(k)))

describe('the circuits on an old PDF', () => {
  it('are read back just as they are, with the board, the letterhead, the testers and who tested', () => {
    const x = readBack(pages('one'))
    expect(x).toMatchObject({
      formId: 'eicr',
      at: [6],
      of: 7,
      each: [1],
      number: 'EICR-0001',
      company: { name: 'Made Up Electrical Ltd' },
      contact: ['1 Sample Street, Testbury TE5 7ST', '01632 960001 · office@madeup.example · www.madeup.example', 'NICEIC · Reg. no. 612345'],
      state: 'Issued 23/12/2026',
      instruments: { instMft: 'MFT1741 101-22-3344', instContinuity: '', instInsulation: 'As multifunction', instLoop: 'As multifunction', instRcd: 'N/A', instElectrode: 'N/A' },
      tester: { name: 'Alex Example', position: 'Qualified supervisor', date: '23/12/2026', box: { page: 2 } },
    })
    expect(x.boards).toHaveLength(1)
    expect(x.boards[0].f).toMatchObject({ name: 'Consumer unit 1', suppliedFrom: 'Origin', phases: '1', zdb: '0.21', ipf: '1.10', ocpdBs: 'BS 1361', ocpdRating: '100', rcdBs: 'N/A', spdType: 'T2', spdStatus: 'Operational', polarity: 'Yes', phaseSeq: 'N/A' })
    expect(x.boards[0].circuits).toEqual([
      { ...usual, no: '1', desc: 'Cooker', r1: 'N/A', rn: 'N/A', r2: 'N/A' },
      { ...usual, no: '2', desc: 'Ring final circuit, ground floor sockets and kitchen', remarks: 'Spur in the utility room added later' },
      { ...usual, no: '3', desc: 'Lights, upstairs', bs: 'BS EN 60898-1', rcdBs: 'BS EN 61008-1', live: '1', cpc: '1', zs: 'LIM', irLL: '199.9', pol: '✗' },
      { ...usual, no: '4/L1', desc: 'Smoke alarms', bs: 'BS 1361', points: '4' },
      { ...without(usual, 'irLL'), no: '5', desc: 'Immersion heater', irV: '250', irLE: '0.45' },
      { ...without(usual, 'wiring', 'method', 'points', 'live', 'cpc'), no: '6', desc: 'Spare' },
    ])
  })
  it('are read over as many pages as they are on', () => {
    const x = readBack(pages('two'))
    expect([x.at, x.each]).toEqual([[6, 7], [2]])
    expect(x.boards[0].circuits.map((r) => r.no)).toEqual(Array.from({ length: 16 }, (_, i) => String(i + 1)))
    expect(x.boards[0].circuits[15]).toMatchObject({ ...usual, desc: 'Sockets' })
  })
  it('are given up where anything on the page cannot be placed', () => {
    const but = (fn: (bits: Bit[], all: Bit[][]) => void) => () => {
      const all = pages('one')
      fn(all[5], all)
      return readBack(all)
    }
    const at = (bits: Bit[], s: string) => bits.find((b) => b.s === s)!
    expect(but(() => {})).not.toThrow()
    // a reading that has slid out of its column, or down between two lines
    expect(but((bits) => void (at(bits, 'LIM').x += 9))).toThrow()
    expect(but((bits) => void (at(bits, 'LIM').y += 8))).toThrow()
    // something written where there was nothing
    expect(but((bits) => void bits.push({ ...at(bits, 'LIM'), s: 'See note', y: 118 }))).toThrow()
    expect(but((bits) => void bits.push({ ...at(bits, 'LIM'), s: 'Checked by hand', x: 300, y: 500, w: 60, h: 9 }))).toThrow()
    // another form of table, and a page gone
    expect(but((bits) => void (at(bits, 'Max Zs').s = 'Zs max'))).toThrow()
    expect(but((_, all) => void all.pop())).toThrow()
    expect(() => readBack([[], []])).toThrow()
  })
  it('have to be there, each as many times as it was, on the page that is drawn from them', () => {
    const x = readBack(pages('one'))
    const said = [x.number, x.standard, x.company.name, ...x.contact, x.state, ...x.boards.flatMap((b) => [...Object.values(b.f), ...b.circuits.flatMap((r) => Object.values(r))])].flatMap((s) => s.split(' '))
    const page = (words: string[]) => [words.map((s): Bit => ({ s, x: 0, y: 0, w: 1, h: 1 }))]
    expect(missing(x, page(said))).toEqual([])
    const i = said.lastIndexOf('0.45')
    expect(missing(x, page(said.filter((_, n) => n !== i)))).toEqual(['0.45'])
    expect(missing(x, page(said.map((s, n) => (n === i ? '0.54' : s))))).toEqual(['0.45'])
  })
  it('take as many pages as they had, so that the numbers of the others stay right', () => {
    expect(spread([[0, 1, 2, 3, 4]], 1)).toEqual([[0, 1, 2, 3, 4]])
    expect(spread([[0, 1, 2, 3, 4]], 2)).toEqual([[0, 1, 2], [3, 4]])
    expect(spread([[0, 1], [2]], 2)).toEqual([[0, 1], [2]])
    expect(spread([[0]], 2)).toEqual([[0]])
  })
})
