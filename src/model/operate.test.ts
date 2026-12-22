import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { placeAuto } from './auto'
import { buildDemo } from './demo'
import { addSwitchTo } from './lighting'
import { allTo, deadCircuits, gangKey, givesLight, setIsOn, workingOf } from './operate'
import { addBoard, addRoom, newProject } from './ops'
import type { ID, Placed } from './types'

/** A lounge with a hall beside it, and the board in the hall. */
function house() {
  const p = newProject('t')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Lounge')
  addRoom(p, b.id, g.id, rectPoly(v(5, 0), v(8, 4)), 'hall', 'Hall')
  addBoard(p, { buildingId: b.id, levelId: g.id, x: 8, y: 1, h: 1.6, angle: Math.PI })
  const at = (x: number, y: number, h: number, angle: number): Placed => ({ buildingId: b.id, levelId: g.id, x, y, h, angle })
  const put = (kind: string, x: number, y: number, h = 2.4, angle = x >= 5 ? Math.PI : 0): ID => placeAuto(p, kind, at(x, y, h, angle)).pointId
  return { p, put }
}

describe('working the switches', () => {
  it('lights what the switch works, and puts it out again', () => {
    const { p, put } = house()
    const a = put('light', 1.5, 2)
    const b = put('light', 3.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    const g = p.switching[0]
    expect(workingOf(p, undefined, undefined).lit.size).toBe(0)
    const on = workingOf(p, { [gangKey(g.id, sw)]: true }, undefined)
    expect([...on.lit].sort()).toEqual([a, b].sort())
    expect(on.unwired.size).toBe(0)
    // the drop to the switch and the feed on from it carry the switched live
    expect(on.hot.size).toBeGreaterThan(0)
    expect(workingOf(p, { [gangKey(g.id, sw)]: false }, undefined).lit.size).toBe(0)
  })

  it('works a light from either of two switches', () => {
    const { p, put } = house()
    const l = put('light', 2.5, 2)
    const s1 = put('switch1', 5, 3, 1.2)
    const s2 = put('switch1', 0, 3, 1.2)
    const g = p.switching.find((x) => x.lights.includes(l))!
    if (!g.switches.includes(s2)) addSwitchTo(p, g.id, s2)
    const k1 = gangKey(g.id, s1)
    const k2 = gangKey(g.id, s2)
    const lit = (pos: Record<string, boolean>) => workingOf(p, pos, undefined).lit.has(l)
    expect(lit({})).toBe(false)
    expect(lit({ [k1]: true })).toBe(true)
    expect(lit({ [k2]: true })).toBe(true)
    expect(lit({ [k1]: true, [k2]: true })).toBe(false)
  })

  it('leaves a light off that is not wired through its switch, and says so', () => {
    const { p, put } = house()
    const l = put('light', 2.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    const g = p.switching[0]
    p.cables = p.cables.filter((k) => k.a.id !== sw && k.b.id !== sw)
    const q = { ...p }
    const w = workingOf(q, { [gangKey(g.id, sw)]: true }, undefined)
    expect(w.lit.has(l)).toBe(false)
    expect(w.unwired.has(l)).toBe(true)
  })

  it('has a light with no switch on all the time, until its circuit is switched off', () => {
    const { p, put } = house()
    const l = put('light', 2.5, 2)
    expect(workingOf(p, undefined, undefined).lit.has(l)).toBe(true)
    expect(workingOf(p, undefined, { [p.circuits[0].id]: true }).lit.has(l)).toBe(false)
  })

  it('takes everything on a board off with its main switch, and boards fed from it', () => {
    const p = buildDemo()
    const main = p.boards.find((b) => b.fedBy === 'origin')!
    const dead = deadCircuits(p, { [main.id]: true })
    for (const c of p.circuits) if (c.boardId === main.id) expect(dead.has(c.id)).toBe(true)
    const sub = p.boards.find((b) => p.circuits.some((c) => c.id === b.fedBy && c.boardId === main.id))
    if (sub) for (const c of p.circuits) if (c.boardId === sub.id) expect(dead.has(c.id)).toBe(true)
    expect(deadCircuits(p, { [main.id]: false }).size).toBe(0)
  })

  it('has every light in the demo come on with all the switches on', () => {
    const p = buildDemo()
    const w = workingOf(p, allTo(p, true), undefined)
    const dark = p.points.filter((x) => givesLight(x.kind) && x.circuitId && !w.lit.has(x.id)).map((x) => x.label || x.kind)
    expect(dark).toEqual([])
    expect(w.unwired.size).toBe(0)
    for (const g of p.switching) if (g.switches.length) expect(setIsOn(g, allTo(p, true))).toBe(true)
  })
})
