// A pattern takes a while to draw, and there is a long list of them: a build has a few. What is counted here is how many are drawn, which is
// the same on every machine.
import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WALL_FINISHES } from '../model/catalog'
import type { Surface, SurfaceUse } from '../model/surfaces'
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

const brick: Surface = { id: 'a-brick', name: 'A brick', t: 'texture', use: ['outside'], base: '#a05040', look: { kind: 'units', w: 0.225, h: 0.075, joint: 0.01, joints: '#cccccc', tones: ['#a05040'], bond: 'stretcher' } }

describe('a finish out of the library', () => {
  it('is drawn once, whatever is covered with it, and is one material for each kind of place', async () => {
    const p = await paint()
    const out = p.cover(brick, 'outside')
    expect(p.cover(brick, 'outside')).toBe(out)
    const others = (['inside', 'floor', 'ceiling', 'roof', 'ground'] as SurfaceUse[]).map((use) => p.cover(brick, use))
    p.finish()
    expect(new Set([out, ...others]).size).toBe(6)
    expect(new Set(others.map((m) => m.map))).toEqual(new Set([out.map]))
    expect(drawn).toBe(1)
    // two courses of it are 150 mm high, wherever it is put
    expect(1 / out.map!.repeat.y).toBeCloseTo(Math.round(1 / out.map!.repeat.y / 0.15) * 0.15)
  })

  it('is drawn again when somebody has changed it, on what is covered with it already', async () => {
    const p = await paint()
    const m = p.cover(brick, 'outside')
    const was = m.map
    expect(p.cover({ ...brick, base: '#335577', look: { kind: 'plain' } }, 'outside')).toBe(m)
    p.finish()
    expect(m.map).not.toBe(was)
    expect(drawn).toBe(2)
  })

  it('never keeps anybody waiting: past the first few they are their plain colour, and are drawn one to a picture', async () => {
    const p = await paint()
    // every one of them takes twenty thousandths of a second
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 20))
    const list = Array.from({ length: 6 }, (_, i) => p.cover({ ...brick, id: `b${i}`, base: `#00000${i}` }, 'outside'))
    const plain = () => list.filter((m) => m.color.getHex() !== 0xffffff).length
    expect(drawn).toBe(2)
    expect(plain()).toBe(4)
    expect(list[5].color.getHex()).toBe(5)
    expect([p.more(), drawn, plain()]).toEqual([true, 3, 3])
    p.finish()
    expect([p.more(), drawn, plain()]).toEqual([false, 6, 0])
    vi.restoreAllMocks()
  })

  it('is let go of when a good many have been tried on, but for what is still in the view and the last few', async () => {
    const p = await paint()
    const view = new THREE.Group()
    const on = p.cover({ ...brick, id: 'on' }, 'outside')
    view.add(new THREE.Mesh(new THREE.BufferGeometry(), on))
    const tried = Array.from({ length: 30 }, (_, i) => p.cover({ ...brick, id: `t${i}` }, 'outside'))
    const gone = new Set<unknown>()
    for (const m of [on, ...tried]) m.addEventListener('dispose', () => void gone.add(m))
    p.finish()
    p.tidy(view)
    expect(tried.map((m) => gone.has(m))).toEqual(tried.map((_, i) => i < 7))
    expect(gone.has(on)).toBe(false)
    // the last of them is there at once, and the first is drawn again
    const n = drawn
    expect(p.cover({ ...brick, id: 't29' }, 'outside')).toBe(tried[29])
    expect(drawn).toBe(n)
    p.cover({ ...brick, id: 't0' }, 'outside')
    p.finish()
    expect(drawn).toBe(n + 1)
  })

  it('has light of its own indoors by day and hardly any after dark, and on a roof can be seen through where it is glass', async () => {
    const p = await paint()
    const ceiling = p.cover(brick, 'ceiling')
    expect([ceiling.emissiveIntensity, ceiling.emissiveMap === ceiling.map]).toEqual([1, true])
    p.night(true)
    expect(ceiling.emissiveIntensity).toBe(p.ceiling.emissiveIntensity)
    expect(ceiling.emissiveIntensity).toBeLessThan(0.1)
    p.structure(true)
    expect(ceiling.side).toBe(p.ceiling.side)
    const glass: Surface = { ...brick, id: 'a-glass', look: { kind: 'plain' }, clear: 0.3 }
    expect([p.cover(glass, 'roof').transparent, p.cover(glass, 'roof').opacity]).toEqual([true, 0.3])
    // behind glass on a wall there is the wall
    expect(p.cover(glass, 'outside').transparent).toBe(false)
  })

  it('is as light on a wall as in its picture, and changes nothing about a job that has none of them', async () => {
    const p = await paint()
    const lit = (m: THREE.Material) => 'INDOOR' in (m.defines ?? {})
    expect([lit(p.clad('render')), lit(p.roof), p.shade.polygonOffsetFactor]).toEqual([false, false, -1])
    expect((['outside', 'inside', 'roof', 'ground', 'floor'] as const).map((use) => lit(p.cover(brick, use)))).toEqual([true, true, true, false, false])
    // and a soft shadow in a room does not come through it
    expect([p.shade.polygonOffsetFactor, p.shade.polygonOffsetUnits]).toEqual([-0.1, -2])
  })
})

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

  it('is seen through with the x-ray on, whenever it was drawn, and so is what was chosen out of the library for a wall', async () => {
    const p = await paint()
    const [out, wall, floor] = (['outside', 'inside', 'floor'] as const).map((use) => p.cover(brick, use))
    p.xray(true)
    const late = p.cover({ ...brick, id: 'late' }, 'outside')
    expect([out, wall, floor, late].map((m) => m.transparent)).toEqual([true, true, false, true])
    p.xray(false)
    expect([out, wall, floor, late].map((m) => [m.transparent, m.depthWrite])).toEqual([[false, true], [false, true], [false, true], [false, true]])
  })

  it('goes with the view it was made for, along with everything else there is to draw in', async () => {
    const p = await paint()
    const all = [p.clad('brick'), p.roof, p.floor('tiles'), p.planks.x, p.wall, p.ghost, p.cover(brick, 'outside'), p.cover(brick, 'ceiling')]
    const gone = new Set<unknown>()
    for (const m of all) m.addEventListener('dispose', () => void gone.add(m))
    p.dispose()
    expect(all.filter((m) => !gone.has(m)).map((m) => (m as THREE.Material).type)).toEqual([])
  })
})
