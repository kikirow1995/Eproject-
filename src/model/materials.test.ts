import { describe, expect, it } from 'vitest'
import { csvText } from './actions'
import { buildDemo } from './demo'
import { buyLength, orderText, takeOff } from './materials'

describe('the materials list', () => {
  it('counts the boards as well as what is wired from them', () => {
    const p = buildDemo()
    const rows = takeOff(p)
    expect(rows.filter((r) => r.group === 'board').reduce((a, r) => a + r.qty, 0)).toBe(p.boards.length)
    expect(rows.filter((r) => r.group === 'item').reduce((a, r) => a + r.qty, 0)).toBe(p.points.length)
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
    expect(text.split('\n')[0]).toContain(p.name)
    expect(text).toContain('CABLE')
    expect(text).toMatch(/\d+ × Double socket|\d+ × /)
    expect(text).not.toContain('£')
    expect(text).not.toMatch(/\b0 × /)
  })
})

describe('spreadsheets', () => {
  it('keeps text that looks like a sum as text, and numbers as numbers', () => {
    expect(csvText([['=1+1', '+44-2', '- spare', '@x', ' =2', 'Hall "big", rear', undefined, -4.5]])).toBe('"\'=1+1","\'+44-2","\'- spare","\'@x","\' =2","Hall ""big"", rear","",-4.5')
  })
})
