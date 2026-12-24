import { describe, expect, it } from 'vitest'
import { defaultSettings } from '../model/store'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { POINT_KINDS } from '../model/catalog'
import { newQuote, makeInvoice, tradeOf } from '../model/quote'
import type { Certificate } from '../model/types'
import { PointSymbol } from '../plan/symbols'
import { buildChartPdf, lastInspection, roomsServed } from './chartPdf'
import { grow, readPath, ring } from './draw'
import { onPaper } from './kit'
import { buildPlanPdf } from './planPdf'
import { buildQuotePdf } from './quotePdf'
import { defaultChartOpts, defaultPlanOpts, sheets } from './sheets'

const s = defaultSettings()
const text = (doc: { output(): string }) => doc.output()

describe('drawings to print', () => {
  it('gives every floor with something on it a sheet, and the grounds of a site one of their own', async () => {
    const house = buildDemo()
    expect(sheets(house).length).toBe(house.buildings.flatMap((b) => (b.grounds ? [] : b.levels.filter((l) => l.rooms.length))).length)
    const doc = await buildPlanPdf(house, s, defaultPlanOpts())
    expect(doc.getNumberOfPages()).toBe(sheets(house).length)
    const site = buildSiteDemo()
    const last = sheets(site).at(-1)!
    expect(last.b.grounds).toBe(true)
    expect((await buildPlanPdf(site, s, { ...defaultPlanOpts(), paper: 'a4', levels: [last.l.id] })).getNumberOfPages()).toBe(1)
  })

  it('draws every symbol there is without a coordinate going astray', async () => {
    const p = buildDemo()
    const l = p.buildings[0].levels[0]
    const like = p.points.find((x) => x.levelId === l.id)!
    p.points.push(...POINT_KINDS.map(({ id: kind }, i) => ({ ...like, id: `k${i}`, kind, x: (i % 9) * 0.8 + 0.5, y: Math.floor(i / 9) * 0.6 + 0.5 })))
    const doc = await buildPlanPdf(p, s, { ...defaultPlanOpts(), levels: [l.id] })
    expect(text(doc)).not.toMatch(/NaN|undefined|Infinity/)
    expect(PointSymbol({ kind: 'light', color: '#fff' })).toBeTruthy()
  })

  it('reads arcs and curves the way the screen does', () => {
    const half = readPath('M -1 0 A 1 1 0 0 0 1 0 Z', grow(2))
    const ends = half.flatMap((x) => (x.t === 'C' ? [x.p] : []))
    expect(ends.at(-1)!.x).toBeCloseTo(2)
    expect(ends.at(-1)!.y).toBeCloseTo(0)
    // sweep 0 goes round below on a screen, where y runs down
    expect(ends[0].y).toBeCloseTo(2)
    expect(ring(0, 0, 1)).toHaveLength(6)
  })

  it('darkens a colour chosen for a dark screen until it reads on paper', () => {
    for (const c of ['#ffd400', '#ffffff', '#7dd3fc']) {
      const [r, g, b] = onPaper(c)
      expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeLessThan(125)
    }
  })
})

describe('the chart for the board door', () => {
  it('has a page or more for each board, and says which rooms a circuit serves', async () => {
    const p = buildDemo()
    const doc = await buildChartPdf(p, s, defaultChartOpts())
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(p.boards.length)
    const kitchen = p.circuits.find((c) => c.kind === 'cooker')!
    expect(roomsServed(p, kitchen)).toEqual([expect.stringMatching(/Kitchen/)])
    expect(lastInspection(p)).toEqual({})
  })
})

describe('the dates on the door chart', () => {
  const cert = (more: object) => ({ id: Math.random().toString(36), formId: 'eicr', number: 'X', status: 'issued', created: '', updated: '', data: {}, ...more }) as unknown as Certificate

  it('are those of the last inspection of all of it, not the day the paper went out or an extra circuit went in', () => {
    const p = buildDemo()
    p.certificates = [
      cert({ issued: '2026-03-20', firstIssued: '2026-03-20', whole: true, covers: [], data: { inspDateFrom: '2026-03-02', inspDateTo: '2026-03-03', nextInspectionDate: '2031-03-03' } }),
      cert({ formId: 'eic', issued: '2026-09-01', covers: [p.circuits[0].id], data: { nextInspection: '10 years' } }),
    ]
    expect(lastInspection(p)).toEqual({ last: '2026-03-03', next: '2031-03-03' })
    // with nothing but the extra circuit there is nothing to say
    p.certificates.shift()
    expect(lastInspection(p)).toEqual({})
    // a report brought in from outside counts, and one that does not say what it is for where there is nothing better
    p.certificates.push(cert({ issued: '2020-05-01', file: { due: '2030-05-01' } }))
    expect(lastInspection(p)).toEqual({ last: '2020-05-01', next: '2030-05-01' })
  })
})

describe('the quote and the invoice', () => {
  it('can be made with nothing filled in, and with everything', async () => {
    const p = buildDemo()
    const t = tradeOf(s)
    const q = newQuote(t)
    expect((await buildQuotePdf(p, q, s, 'quote')).getNumberOfPages()).toBe(1)
    makeInvoice(q, t)
    Object.assign(q, { detail: 'lines', vat: 20, reverse: true, intro: 'Rewire. '.repeat(400), terms: 'Pay up. '.repeat(500), excludes: 'Decorating' })
    q.invoice!.paid = 100
    const doc = await buildQuotePdf(p, q, s, 'invoice')
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    expect(text(doc)).not.toMatch(/NaN|undefined/)
  })
})
