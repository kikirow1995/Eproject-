import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { addCircuit } from '../model/ops'
import { defaultSettings } from '../model/store'
import { waysOf } from '../model/ways'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { applyPull, planPull } from './merge'
import { buildPdf } from './pdf'
import { filled, paged } from './schedulePdf'
import { boards, EXPECTED_NOTE, isSpare, sigKey } from './schema'
import { freeWays, unlisted, upTo, withSpares } from './spare'

const s = defaultSettings()

describe('spare ways on a schedule', () => {
  it('lists each way with nothing on it once, in its place by number', () => {
    const rows = withSpares([{ no: '2', desc: 'Lights' }, { no: '4', desc: 'Cooker' }], upTo(5))
    expect(rows.map((r) => `${r.no} ${r.desc}`)).toEqual(['1 Spare', '2 Lights', '3 Spare', '4 Cooker', '5 Spare'])
    expect(withSpares(rows, upTo(5))).toEqual(rows)
    expect(unlisted(rows, upTo(6))).toEqual(['6'])
  })
  it('knows the phases of a three-phase board, however they are written', () => {
    const rows = withSpares([{ no: '1 L1', desc: 'Lights' }, { no: '2', desc: 'Motor' }], ['1L2', '1L3', '2L1', '3'])
    expect(rows.map((r) => r.no)).toEqual(['1 L1', '1L2', '1L3', '2', '3'])
    // a way with something on one of its phases is not spare
    expect(unlisted([{ no: '1L2' }], ['1'])).toEqual([])
  })
  it('gives up its line when a circuit goes on to the way', () => {
    const p = buildDemo()
    const cert = newCertificate('eicr', p, s)
    const b = p.boards.find((x) => freeWays(p, x.id)!.length > 1)!
    const mine = () => boards(cert.data).find((x) => x.id === b.id)!
    mine().circuits = withSpares(mine().circuits, freeWays(p, b.id)!)
    expect(mine().circuits.length).toBe(waysOf(p, b).length)
    const c = addCircuit(p, b.id, 'lights', { name: 'New lights' })
    const plan = planPull(FORM.eicr, cert, p, s)
    expect(plan.newRows.map((r) => r.row.cid)).toContain(c.id)
    applyPull(cert, FORM.eicr, plan, { diffs: new Set(), added: true, gone: true, tables: true, obs: true }, p, s)
    expect(mine().circuits.filter((r) => parseInt(r.no) === c.way).map((r) => r.desc)).toEqual(['New lights'])
    expect(mine().circuits.filter(isSpare).length).toBe(freeWays(p, b.id)!.length)
  })
})

describe('the schedule as a page', () => {
  it('fills the page with lines, however few circuits there are', () => {
    for (const needs of [[6.4], [6.4, 12, 6.4], Array(16).fill(4)]) {
      const { rows, blank } = filled(needs, 90)
      expect(rows.length).toBe(needs.length + blank)
      expect(rows.reduce((n, x) => n + x, 0)).toBeCloseTo(90)
      needs.forEach((h, i) => expect(rows[i]).toBeGreaterThanOrEqual(h))
    }
  })
  it('keeps every circuit in order over as many pages as it takes, with one at the least on the last', () => {
    const room = { only: 70, first: 110, mid: 140, last: 90 }
    for (let n = 1; n < 80; n++) {
      const pages = paged(Array(n).fill(6.4), room)
      expect(pages.flat()).toEqual(Array.from({ length: n }, (_, i) => i))
      pages.forEach((of, i) => {
        expect(of.length).toBeGreaterThan(0)
        expect(of.length * 6.4).toBeLessThanOrEqual(pages.length === 1 ? room.only : !i ? room.first : i === pages.length - 1 ? room.last : room.mid)
      })
    }
  })
  it('has the testers and who tested on the same page as the circuits, once', async () => {
    const p = buildDemo()
    const cert = newCertificate('eicr', p, s)
    cert.data.boards = [{ id: 'b', f: { name: 'Board one' }, circuits: [{ no: '1', desc: 'Kitchen ring', zs: '0.42', exp: 'zs', bs: 'BS EN 60898' }] }]
    cert.data.instMft = 'TESTER-77'
    cert.data[sigKey('inspector', 'name')] = 'Pat Example'
    const doc = await buildPdf(cert, FORM.eicr, p, s)
    const pages = (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1]))
    const on = (text: string) => pages.flatMap((x, i) => (x.some((t) => t.includes(text)) ? [i] : []))
    const [at] = on('Kitchen ring')
    expect(at).toBe(pages.length - 1)
    for (const t of ['TESTER-77', EXPECTED_NOTE.slice(0, 20)]) expect(on(t).at(-1)).toBe(at)
    expect(on('TESTER-77')).toEqual([at])
    expect(on('Pat Example')).toContain(at)
    expect(pages[at]).toContain('60898')
  })
})
