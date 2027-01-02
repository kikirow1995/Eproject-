import { describe, expect, it } from 'vitest'
import { csvText } from './actions'
import { buildDemo } from './demo'
import { buyLength, orderText, takeOff } from './materials'
import { rectPoly, v } from '../geom/geom'
import { placeAuto } from './auto'
import { addBoard, addCircuit, addPoint, addRoom, closeRing, newProject } from './ops'
import { defaultTrade, hold, newQuote, priceNow, priceUp } from './quote'

describe('the materials list', () => {
  it('counts the boards as well as what is wired from them', () => {
    const p = buildDemo()
    const rows = takeOff(p)
    expect(rows.filter((r) => r.group === 'board').reduce((a, r) => a + r.qty, 0)).toBe(p.boards.length)
    expect(rows.filter((r) => r.group === 'item').reduce((a, r) => a + r.qty, 0)).toBe(p.points.length)
  })

  it('orders a switch as what the wiring makes it', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(6, 4)), 'landing', 'Landing')
    addBoard(p, { buildingId: b.id, levelId: g.id, x: 6, y: 1, h: 1.6, angle: Math.PI })
    const put = (kind: string, x: number, y: number, h = 1.2) => placeAuto(p, kind, { buildingId: b.id, levelId: g.id, x, y, h, angle: x ? Math.PI : 0 })
    const switches = () => takeOff(p).filter((r) => r.group === 'item' && r.label.includes('witch')).map((r) => [r.key, r.qty, r.kind, r.plain])
    put('light', 3, 2, 2.4)
    put('switch1', 0, 3)
    expect(switches()).toEqual([['item:switch1', 1, 'switch1', undefined]])
    // one at each end of the landing: two two-way switches, at the price of what they were put in as until they have their own
    put('switch1', 6, 3)
    expect(switches()).toEqual([['item:switch-2way', 2, 'switch-2way', 'item:switch1']])
    put('switch1', 3, 0)
    expect(switches().map(([key, qty]) => [key, qty]).sort()).toEqual([['item:switch-2way', 2], ['item:switch-int', 1]])
  })

  it('asks for cable the way it is sold', () => {
    const te = 'Twin & earth — 2.5/1.5 mm²'
    expect(buyLength(te, 12)).toBe('1 × 25 m')
    expect(buyLength(te, 25)).toBe('1 × 25 m')
    expect(buyLength(te, 26)).toBe('1 × 50 m')
    expect(buyLength(te, 74)).toBe('1 × 50 m and 1 × 25 m')
    expect(buyLength(te, 80)).toBe('1 × 100 m')
    expect(buyLength(te, 137)).toBe('1 × 100 m and 1 × 50 m')
    expect(buyLength(te, 180)).toBe('2 × 100 m')
    expect(buyLength('Armoured (SWA), 2 cores + earth — 6 mm²', 37.2)).toBe('38 m, cut to length')
    expect(buyLength('Twin & earth — 10/4 mm²', 7)).toBe('7 m, cut to length')
  })

  it('never asks for less than is needed', () => {
    for (let m = 1; m < 420; m++) {
      const got = [...buyLength('Twin & earth — 1.5/1 mm²', m).matchAll(/(\d+) × (\d+) m/g)].reduce((a, x) => a + Number(x[1]) * Number(x[2]), 0)
      expect(got).toBeGreaterThanOrEqual(m)
      expect(got).toBeLessThan(m + 50)
    }
  })

  it('writes an order with no prices, leaving out what is not wanted', () => {
    const p = buildDemo()
    const rows = takeOff(p).map((r, i) => (i === 0 ? { ...r, qty: 0 } : r))
    const text = orderText(p, rows)
    // it goes by the job number, for the wholesaler to put on the order
    expect(text.split('\n').slice(0, 2)).toEqual([`Order reference: ${p.ref}`, `Materials for ${p.name}`])
    expect(orderText({ ...p, ref: '' }, rows).split('\n')[0]).toBe(`Materials for ${p.name}`)
    expect(text).toContain('CABLE')
    expect(text).toMatch(/\d+ × Double socket|\d+ × /)
    expect(text).not.toContain('£')
    expect(text).not.toMatch(/\b0 × /)
  })
})

describe('cable on a circuit whose length has been typed in', () => {
  /** A board at a corner of one level and everything at its height, with nothing added for waste, so that lengths are the plan's. */
  function bare() {
    const p = newProject('t')
    p.slackPct = 0
    const b = p.buildings[0]
    const at = (x: number, y: number) => ({ buildingId: b.id, levelId: b.levels[0].id, x, y, h: 2.48, angle: 0 })
    return { p, at, cu: addBoard(p, at(0, 0)) }
  }
  const cable = (p: Parameters<typeof takeOff>[0], only?: Parameters<typeof takeOff>[1]) => takeOff(p, only).filter((r) => r.group === 'cable').map((r) => [r.label, r.qty])
  const TE = 'Twin & earth — 2.5/1.5 mm²'

  it('is as much longer as the length is, with its branches', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial20', { route: 'direct' })
    const first = addPoint(p, 'socket2', at(10, 0), c.id)
    addPoint(p, 'socket2', at(20, 0), c.id)
    addPoint(p, 'socket2', at(10, 5), c.id, { t: 'p', id: first.id })
    expect(cable(p)).toEqual([[TE, 25]])
    // 20 m to the furthest is 40 m really, so the branch is twice as long as well
    c.lengthOverride = 40
    expect(cable(p)).toEqual([[TE, 50]])
    c.lengthOverride = 10
    expect(cable(p)).toEqual([[TE, 13]])
    delete c.lengthOverride
    expect(cable(p)).toEqual([[TE, 25]])
  })

  it('goes round a ring at the length typed, and out along its spurs', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'ring', { route: 'direct' })
    for (const [x, y] of [[10, 0], [10, 10], [0, 10]]) addPoint(p, 'socket2', at(x, y), c.id)
    closeRing(p, c.id)
    expect(cable(p)).toEqual([[TE, 40]])
    c.lengthOverride = 60
    expect(cable(p)).toEqual([[TE, 60]])
    // a spur that is typed in and not drawn is still to be bought
    c.spurLength = 7
    expect(cable(p)).toEqual([[TE, 67]])
    // drawn, it is there already, and as much longer than it was drawn as the ring is
    addPoint(p, 'socket1', at(16, 0), c.id, { t: 'p', id: p.points[0].id })
    expect(cable(p)).toEqual([[TE, 69]])
  })

  it('is in the circuit’s own cable where nothing of it is drawn', () => {
    const { p, cu } = bare()
    const radial = addCircuit(p, cu.id, 'radial20', { lengthOverride: 23.4 })
    expect(cable(p)).toEqual([[TE, 24]])
    const ring = addCircuit(p, cu.id, 'ring', { lengthOverride: 60, spurLength: 5 })
    expect(cable(p)).toEqual([[TE, 89]])
    expect(cable(p, new Set([ring.id]))).toEqual([[TE, 65]])
    expect(cable(p, new Set([radial.id]))).toEqual([[TE, 24]])
    // every core there is on three phases
    p.boards[0].phases = 3
    const three = addCircuit(p, cu.id, 'submain', { phase: '3P', lengthOverride: 12 })
    expect(cable(p, new Set([three.id]))[0][0]).toMatch(/4 cores/)
  })

  it('is never less than was typed, where what is drawn does not get back to the board', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial20', { route: 'direct' })
    for (const x of [10, 14, 20]) addPoint(p, 'socket2', at(x, 0), c.id)
    p.cables = p.cables.filter((k) => k.a.t === 'p' && k.b.t === 'p')
    expect(cable(p)).toEqual([[TE, 10]])
    c.lengthOverride = 30
    expect(cable(p)).toEqual([[TE, 30]])
    c.lengthOverride = 6
    expect(cable(p)).toEqual([[TE, 10]])
  })

  it('leaves a quote that has gone out as it was sent', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial20', { route: 'direct' })
    addPoint(p, 'socket2', at(20, 0), c.id)
    const t = { ...defaultTrade(), prices: { [`cable:${TE}`]: { cost: 1, mins: 2 } } }
    const q = newQuote(t)
    const metres = (s: ReturnType<typeof priceUp>) => s.rows.find((r) => r.group === 'cable')?.qty
    const as = priceUp(p, q, t.prices)
    expect(metres(as)).toBe(20)
    hold(p, q, as, t)
    q.sent = { at: '2026-01-05', total: as.total }
    c.lengthOverride = 50
    expect(metres(priceUp(p, q, t.prices))).toBe(20)
    expect(priceUp(p, q, t.prices).total).toBe(as.total)
    // and says what it would come to now
    expect(metres(priceNow(p, q, t.prices))).toBe(50)
  })
})

describe('spreadsheets', () => {
  it('keeps text that looks like a sum as text, and numbers as numbers', () => {
    expect(csvText([['=1+1', '+44-2', '- spare', '@x', ' =2', 'Hall "big", rear', undefined, -4.5]])).toBe('"\'=1+1","\'+44-2","\'- spare","\'@x","\' =2","Hall ""big"", rear","",-4.5')
  })
})
