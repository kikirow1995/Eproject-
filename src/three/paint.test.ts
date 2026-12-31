// A pattern takes a while to draw, and there is a long list of them: a build has a few. What is counted here is how many are drawn, which is
// the same on every machine.
import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WALL_FINISHES } from '../model/catalog'
import type { WallFinish } from '../model/types'

let drawn = 0
beforeEach(() => {
  drawn = 0
  // what has been drawn is kept for as long as the app is open: each of these starts with nothing drawn
  vi.resetModules()
  const pen = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => (drawn++, { getContext: () => pen }) })
})
afterEach(() => void vi.unstubAllGlobals())
const paint = async () => new (await import('./paint')).Paint()

describe('a pattern', () => {
  it('is drawn when something is first covered with it, and once', async () => {
    const p = await paint()
    expect(drawn).toBe(0)
    const brick = p.clad('brick')
    expect(brick.map).toBeTruthy()
    expect(drawn).toBe(1)
    expect(p.clad('brick')).toBe(brick)
    expect(p.roof.map).toBeTruthy()
    expect(p.roof).toBe(p.roof)
    expect(drawn).toBe(2)
    p.floor('carpet')
    p.floor('carpet')
    expect(drawn).toBe(3)
    // the roof of a building clad in metal is of the same sheeting as its walls
    expect(p.sheeting).not.toBe(p.clad('metal'))
    expect(p.sheeting.map).toBe(p.clad('metal').map)
    expect(drawn).toBe(4)
  })

  it('is drawn on the boards only once the floor covering is off', async () => {
    const p = await paint()
    const { x, y } = p.planks
    p.structure(true)
    expect(drawn).toBe(0)
    p.boards()
    p.boards()
    expect(drawn).toBe(2)
    expect(p.planks.x).toBe(x)
    expect(x.map).toBeTruthy()
    expect(y.map).toBeTruthy()
  })

  it('is there for every finish that can be chosen, and brick for one that is not known', async () => {
    const p = await paint()
    for (const f of WALL_FINISHES) expect(p.clad(f.id).map, f.id).toBeTruthy()
    expect(new Set(WALL_FINISHES.map((f) => p.clad(f.id))).size).toBe(WALL_FINISHES.length)
    expect(p.clad('no-such-finish' as WallFinish)).toBe(p.clad('brick'))
  })

  it('is seen through with the x-ray on, whenever it was drawn', async () => {
    const p = await paint()
    const stone = p.clad('stone')
    p.xray(true)
    for (const m of [stone, p.clad('render'), p.roof, p.sheeting, p.wall]) expect([m.transparent, m.opacity, m.depthWrite]).toEqual([true, 0.16, false])
    p.xray(false)
    for (const m of [stone, p.clad('render'), p.roof, p.sheeting, p.wall]) expect([m.transparent, m.opacity, m.depthWrite]).toEqual([false, 1, true])
  })

  it('goes with the view it was made for, along with everything else there is to draw in', async () => {
    const p = await paint()
    const all = [p.clad('brick'), p.roof, p.floor('tiles'), p.planks.x, p.wall, p.ghost]
    const gone = new Set<unknown>()
    for (const m of all) m.addEventListener('dispose', () => void gone.add(m))
    p.dispose()
    expect(all.filter((m) => !gone.has(m)).map((m) => (m as THREE.Material).type)).toEqual([])
  })
})
