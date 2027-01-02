import { jsPDF } from 'jspdf'
import { createElement as h, Fragment } from 'react'
import { describe, expect, it } from 'vitest'
import { settleAttics } from '../model/attic'
import { defaultSettings } from '../model/store'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { POINT_KINDS } from '../model/catalog'
import { newProject } from '../model/ops'
import { lastInspection } from '../certs/follow'
import { newQuote, makeInvoice, tradeOf } from '../model/quote'
import type { Certificate, Project } from '../model/types'
import { PointSymbol } from '../plan/symbols'
import { buildChartPdf } from './chartPdf'
import { box, Board2D, grow, readPath, ring } from './draw'
import { folded, liveryOf, onPaper } from './kit'
import { addProposal } from '../model/quotefor'
import { OTHER } from '../model/wishes'
import { buildPlanPdf } from './planPdf'
import { buildQuotePdf, headOf } from './quotePdf'
import { defaultChartOpts, defaultPlanOpts, drawnAs, nextRev, sheets } from './sheets'

const s = defaultSettings()
const text = (doc: { output(): string }) => doc.output()
/** The words on a drawing. It is packed small, so it is written out again as it was put down. */
const words = (doc: jsPDF): string[] => doc.internal.pages.flatMap((x) => (x as unknown as string[] | undefined) ?? []).flatMap((x) => [...String(x).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))

describe('drawings to print', () => {
  it('gives every floor with something on it a sheet, and the garden or the grounds of a site one of their own', async () => {
    const house = buildDemo()
    expect(sheets(house).length).toBe(house.buildings.flatMap((b) => (b.grounds ? b.levels : b.levels.filter((l) => l.rooms.length))).length)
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

  it('leaves out an attic that nothing has been put in, unless it is asked for', async () => {
    const house = settleAttics(buildDemo())
    const attic = house.buildings[0].levels.find((l) => l.attic)!
    expect(sheets(house).some((x) => x.l === attic)).toBe(false)
    expect(sheets(house, true).some((x) => x.l === attic)).toBe(true)
    expect((await buildPlanPdf(house, s, defaultPlanOpts())).getNumberOfPages()).toBe(sheets(house).length)
    expect((await buildPlanPdf(house, s, { ...defaultPlanOpts(), levels: [attic.id] })).getNumberOfPages()).toBe(1)
    // a light in it, and it is a storey like any other
    const lit = { ...house, points: [...house.points, { ...house.points.find((x) => x.kind === 'light')!, id: 'up', levelId: attic.id }] }
    expect(sheets(lit).some((x) => x.l === attic)).toBe(true)
  })

  it('writes the client, the address and how the drawing is numbered in the corner', async () => {
    const p = buildDemo()
    Object.assign(p, { siteAddress: '8 Orchard Road\nBarnsley', sitePostcode: 'S70 2AB', drawings: { no: 'CE-114', rev: 'C', date: '2026-12-24' } })
    p.client.name = 'Pat Lowe'
    // the block is narrower on the smaller sheet, and nothing in it is cut short for that
    for (const paper of ['a3', 'a4'] as const) {
      const doc = await buildPlanPdf(p, { ...s, company: { ...s.company, name: 'Carter Electrical' } }, { ...defaultPlanOpts(), paper, by: 'Alex Carter' })
      const all = words(doc).join('\n')
      for (const x of ['Carter', 'Electrical', 'Pat Lowe', '8 Orchard Road, Barnsley, S70 2AB', 'CE-114', '\nC\n', '24 Dec 2026', 'Alex Carter', `1 of ${sheets(p).length}`]) expect(all, paper).toContain(x)
    }
  })

  it('names the pieces of a garden, and runs a fence along its line', async () => {
    const p = buildDemo()
    const at = sheets(p).find((x) => x.b.grounds)!
    const said = words(await buildPlanPdf(p, s, { ...defaultPlanOpts(), levels: [at.l.id] }))
    expect(said).toEqual(expect.arrayContaining(['Lawn', 'Patio', 'Drive', 'House', 'Garage']))
    // a fence round three sides of a square is three lines, not a square
    const square = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }, { x: 0, y: 9 }]
    const closed = async (kind: 'fence' | 'lawn') => {
      const q = { ...p, points: [], boards: [], cables: [], ground: [{ id: 'g', name: '', kind, level: 1, pts: square }] }
      const doc = await buildPlanPdf(q, s, { ...defaultPlanOpts(), levels: [at.l.id] })
      return doc.internal.pages.flatMap((x) => (x as unknown as string[] | undefined) ?? []).filter((x) => String(x).trim() === 'h').length
    }
    expect(await closed('lawn')).toBe((await closed('fence')) + 1 - square.length)
  })

  it('says where a cable goes that leaves for another building', async () => {
    const p = buildDemo()
    const [house, garage] = p.buildings.filter((b) => !b.grounds)
    const on = async (levelId: string) => words(await buildPlanPdf(p, s, { ...defaultPlanOpts(), levels: [levelId] }))
    expect(await on(house.levels[0].id)).toContain(`To ${garage.name}`)
    expect(await on(garage.levels[0].id)).toContain(`To ${house.name}`)
    // the grounds of a site have all of its buildings on them
    const site = buildSiteDemo()
    const last = sheets(site).at(-1)!
    const all = words(await buildPlanPdf(site, s, { ...defaultPlanOpts(), levels: [last.l.id] }))
    expect(all.filter((x) => x.startsWith('To '))).toEqual([])
  })

  it('has a key to what is on that sheet, with the switches as they are wired, and none where there is nothing', async () => {
    const p = buildDemo()
    const upstairs = p.buildings[0].levels[1]
    const on = async (levelId: string) => words(await buildPlanPdf(p, s, { ...defaultPlanOpts(), levels: [levelId] }))
    const [ground, first] = [await on(p.buildings[0].levels[0].id), await on(upstairs.id)]
    expect(ground).toContain('Consumer unit')
    expect(first).not.toContain('Consumer unit')
    expect(first).toContain('Extractor fan')
    expect(ground).not.toContain('Extractor fan')
    // the hall and the landing share their light, so each of the two switches is a two-way one
    expect(ground).toContain('Two-way switch')
    const ids = new Set(p.points.filter((x) => x.levelId === upstairs.id).map((x) => x.id))
    p.points = p.points.filter((x) => !ids.has(x.id))
    p.cables = p.cables.filter((x) => !ids.has(x.a.id) && !ids.has(x.b.id))
    p.boards = p.boards.filter((x) => x.levelId !== upstairs.id)
    const bare = await on(upstairs.id)
    expect(bare).toContain('Floor plan')
    expect(bare).not.toContain('KEY')
  })

  it('makes up a number where none was typed in, and counts the revisions on', () => {
    expect(drawnAs({ ref: 'J-0147' }, 'Alex Carter')).toMatchObject({ no: 'J-0147-E1', rev: 'A', by: 'Alex Carter' })
    expect(drawnAs({ ref: '' })).toMatchObject({ no: 'E1', by: '' })
    expect(drawnAs({ ref: 'J-1', drawings: { no: 'E-20', rev: 'P2', date: '2026-01-05', by: 'Sam Carter' } }, 'Alex Carter')).toEqual({ no: 'E-20', rev: 'P2', date: '2026-01-05', by: 'Sam Carter' })
    expect(['A', '1', 'P9', 'b', 'Rev C', '', 'Z'].map(nextRev)).toEqual(['B', '2', 'P10', 'c', 'Rev D', 'A', 'AA'])
  })

  it('draws the pieces of a symbol wherever they are in it, and rounds off its corners', () => {
    const doc = new jsPDF({ unit: 'mm', compress: false })
    const before = doc.output().length
    const pieces = h('g', null, h(Fragment, null, h('rect', { x: -1, y: -1, width: 2, height: 2, rx: 0.3, stroke: '#111' }), h(Fragment, null, h('circle', { r: 0.5, fill: '#111' }))))
    new Board2D(doc, 'helvetica').symbol(pieces, grow(2), 2, [0, 0, 0])
    const out = doc.output()
    expect(out.length).toBeGreaterThan(before)
    // four corners and a ring
    expect(out.match(/ c$/gm)).toHaveLength(8)
    expect(box(0, 0, 4, 2, 9).filter((x) => x.t === 'C')).toHaveLength(4)
    expect(box(0, 0, 4, 2).filter((x) => x.t === 'C')).toHaveLength(0)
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
  it('has a page or more for each board', async () => {
    const p = buildDemo()
    const doc = await buildChartPdf(p, s, defaultChartOpts())
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(p.boards.length)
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
    // one of the app's own examples, or a copy of one, says so on each of its pages
    const EXAMPLE = 'Example: made up, not a real job'
    expect(words(doc)).not.toContain(EXAMPLE)
    for (const kind of ['quote', 'invoice'] as const) {
      const on = await buildQuotePdf({ ...p, example: 'home' }, q, s, kind)
      expect([kind, words(on).filter((x) => x === EXAMPLE).length]).toEqual([kind, on.getNumberOfPages()])
    }
  })

  it('shows where what is proposed would go, on a sheet for each storey that any of it is on', async () => {
    const p = buildDemo()
    const b = p.buildings.find((x) => !x.grounds)!
    const [down, up] = b.levels
    const at = (levelId: string, x: number, y: number) => ({ buildingId: b.id, levelId, x, y, h: 0.45, angle: 0 })
    p.wishes = [
      { id: 'a', kind: 'socket2', ...at(down.id, 1, 0.1) },
      { id: 'b', kind: 'light', ...at(up.id, 2, 2) },
      { id: 'c', kind: OTHER, words: 'Move the cooker switch\nto the left', ...at(up.id, 1, 1) },
    ]
    const q = addProposal(p, ['a', 'b', 'c'], tradeOf(s))
    const doc = await buildQuotePdf(p, q, s, 'quote')
    expect(doc.getNumberOfPages()).toBe(3)
    const said = words(doc)
    expect(said.filter((x) => x === 'What is proposed')).toHaveLength(2)
    expect(said).toContain('Move the cooker switch')
    expect(said).toContain('Page 1 of 1')
    // nothing that is there already is on it, and an invoice has none
    expect(said.join()).not.toContain('Consumer unit')
    expect((await buildQuotePdf(p, { ...q, noDrawing: true }, s, 'quote')).getNumberOfPages()).toBe(1)
    makeInvoice(q, tradeOf(s))
    expect((await buildQuotePdf(p, q, s, 'invoice')).getNumberOfPages()).toBe(1)
  })

  /** Pat's job, with the postcode in the box for the address and in its own, as it is very often typed. */
  const pats = (more: Partial<Project> = {}): Project => {
    const p = newProject('14 Orchard Road, Westbury, BA13 4XX')
    const at = { address: '14 Orchard Road\nWestbury, BA13 4XX', postcode: 'BA13 4XX' }
    return Object.assign(p, { client: { name: 'Pat Lowe', ...at, phone: '', email: 'pat@example.com' }, siteAddress: at.address, sitePostcode: at.postcode }, more)
  }
  it('says how to pay on an invoice, with its number to go with the money, and not once it is paid or on a quote', async () => {
    const t = { ...tradeOf(s), bank: { name: 'Carter Electrical', sort: '001122', account: '01234567' }, payTo: 'Card is fine as well' }
    const co = { ...s, trade: t }
    const q = Object.assign(newQuote(t), { plain: true, lines: [{ id: 'a', text: 'Socket', qty: 2, price: 50 }] })
    makeInvoice(q, t)
    const on = async (kind: 'quote' | 'invoice') => words(await buildQuotePdf(pats(), q, co, kind))
    expect(await on('invoice')).toEqual(expect.arrayContaining(['How to pay', 'Sort code', '00-11-22', '01234567', 'Reference', 'Card is fine as well', '£50.00 each']))
    expect((await on('quote')).join()).not.toContain('01234567')
    q.invoice!.paid = 100
    const paid = await on('invoice')
    expect(paid).toContain('Paid in full. Thank you.')
    expect(paid).not.toContain('Sort code')
  })
  it('goes by the colour of the badge, and is quiet where that has none', () => {
    const px = (...dots: [number, number, number][]) => dots.flatMap((d) => [...d, 255])
    const [red, black, paper, yellow] = [[200, 40, 30], [10, 10, 10], [255, 255, 255], [255, 210, 10]] as [number, number, number][]
    const at = liveryOf(px(red, black, paper, paper))
    expect(at.panel).toEqual(at.mark)
    expect(at.panel[0]).toBeGreaterThan(150)
    // white words cannot be read on yellow
    const bright = liveryOf(px(yellow, black, paper))
    expect([bright.mark, Math.max(...bright.panel) < 60]).toEqual([yellow, true])
    const none = liveryOf(px(black, paper))
    expect(none.panel[2]).toBeGreaterThan(none.panel[0])
    expect(liveryOf([])).toEqual(none)
  })
  it('has an address on it once, and each postcode once', async () => {
    const co = { ...s, company: { ...s.company, name: 'Carter Electrical', address: 'Carter Electrical\nUnit 4, Mill Lane\nWestbury BA13 1AA', postcode: 'BA13 1AA' } }
    const q = newQuote(tradeOf(s))
    makeInvoice(q, tradeOf(s))
    for (const kind of ['quote', 'invoice'] as const) {
      const said = words(await buildQuotePdf(pats(), q, co, kind)).join('\n')
      for (const once of ['BA13 1AA', 'BA13 4XX', '14 Orchard Road', 'Pat Lowe', 'Unit 4']) expect(said.split(once).length - 1, `${once} on the ${kind}`).toBe(1)
    }
  })
  it('says what the work is, and where only if that is somewhere else', () => {
    const q = newQuote(tradeOf(s))
    const [home, there] = ['14 Orchard Road, Westbury, BA13 4XX', '22 High Street, Trowbridge, BA14 8AA']
    expect(headOf(pats(), q)).toEqual({ who: { bold: 'Pat Lowe', at: home, more: 'pat@example.com' }, work: { bold: '', at: '', more: '' } })
    expect(headOf(pats({ name: 'New consumer unit', ref: '114' }), q).work).toEqual({ bold: 'New consumer unit', at: '', more: 'Job number 114' })
    // what was typed for it goes before what the job is called
    expect(headOf(pats(), { ...q, title: 'Cooker circuit' }).work.bold).toBe('Cooker circuit')
    expect(headOf(pats({ name: 'Pat Lowe' }), q).work.bold).toBe('')
    const away = { name: '22 High Street', siteAddress: '22 High Street, Trowbridge', sitePostcode: 'BA14 8AA' }
    expect(headOf(pats(away), q)).toMatchObject({ who: { at: home }, work: { bold: '', at: there } })
    // the client has no address of their own yet, or the job has none
    const none = { name: 'Pat Lowe', address: '', postcode: '', phone: '', email: '' }
    expect(headOf(pats({ client: none }), q)).toMatchObject({ who: { at: '' }, work: { at: home } })
    expect(headOf(pats({ siteAddress: '', sitePostcode: '' }), q)).toMatchObject({ who: { at: home }, work: { at: '' } })
    // only one of the two has its postcode
    expect(headOf(pats({ client: { ...none, address: '14 Orchard Road, Westbury' } }), q)).toMatchObject({ who: { at: home }, work: { at: '' } })
  })
  it('breaks an address after a comma, and never in the middle of a postcode', () => {
    const doc = new jsPDF()
    doc.setFontSize(9)
    const long = 'Flat 3, The Old Corn Exchange, 17 Station Parade, Westbury Leigh, Wiltshire, BA13 4XX'
    for (let w = 20; w < 150; w += 1) {
      const lines = folded(doc, long, w)
      expect(lines.join(' '), `${w} mm`).toBe(long)
      expect(lines.some((x) => x.includes('BA13 4XX')), `${w} mm`).toBe(true)
      expect(Math.max(...lines.map((x) => doc.getTextWidth(x)))).toBeLessThanOrEqual(w)
    }
    expect(folded(doc, 'Llanfairpwllgwyngyll', 12).join('')).toBe('Llanfairpwllgwyngyll')
    expect(folded(doc, '', 40)).toEqual([])
  })
})
