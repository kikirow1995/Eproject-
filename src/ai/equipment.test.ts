import { describe, expect, it } from 'vitest'
import { levelWalls, pointInPoly, v } from '../geom/geom'
import { findRoom, newProject } from '../model/ops'
import { footprint, looksAlong } from '../model/stand'
import type { Asset, Project } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { equipmentType, readPlan } from './plan'
import { refsOf } from './refs'
import { roomNamed } from './where'

const make = (floors: unknown, more: object = {}, p: Project = newProject('Test')) => {
  const { plan, wrong } = readPlan({ wiring: 'items', buildings: [{ name: 'House', floors }], ...more })
  return { p, wrong, ...buildPlan(p, plan) }
}
const ROOMS = [{ name: 'Kitchen', box: [0, 0, 5, 4] }, { name: 'Utility', box: [5.1, 0, 2.4, 4] }]
const only = (p: Project, name: string) => p.assets.find((a) => a.name === name)!
const room = (p: Project, name: string) => roomNamed(p.buildings[0].levels[0], name)!
/** Whether all of it is in the room, and no part of it in a wall. */
const clear = (p: Project, a: Asset, name: string) => {
  const feet = footprint(a)
  return feet.every((q) => pointInPoly(q, room(p, name).poly)) && levelWalls(p.buildings[0].levels[0]).every((w) => feet.every((q) => Math.abs((w.b.x - w.a.x) * (q.y - w.a.y) - (w.b.y - w.a.y) * (q.x - w.a.x)) / Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) >= w.thickness / 2 - 0.002))
}
const looks = (a: Asset) => [looksAlong(a).x, looksAlong(a).y].map((q) => Math.round(q) + 0)

describe('equipment that is put on the register from a description', () => {
  it('has its back against the wall that is said and not half of itself in it, whichever wall that is', () => {
    for (const [wall, way] of [['top', [0, 1]], ['bottom', [0, -1]], ['left', [1, 0]], ['right', [-1, 0]]] as const) {
      const { p, look } = make([{ name: 'Ground floor', rooms: ROOMS, assets: [{ type: 'boiler', room: 'Utility', wall, along: 1.2 }] }])
      expect(look.join('\n')).not.toContain('Boiler')
      const a = only(p, 'Boiler')
      expect(looks(a)).toEqual(way)
      expect(clear(p, a, 'Utility')).toBe(true)
      // right up against it
      expect(Math.min(...footprint(a).map((q) => Math.min(...levelWalls(p.buildings[0].levels[0]).map((w) => Math.abs((w.b.x - w.a.x) * (q.y - w.a.y) - (w.b.y - w.a.y) * (q.x - w.a.x)) / Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) - w.thickness / 2))))).toBeLessThan(0.003)
    }
  })

  it('stands out on the floor where that is where it is said to be', () => {
    const { p } = make([{ name: 'Ground floor', rooms: ROOMS, assets: [{ type: 'machine', name: 'Lathe', room: 'Kitchen', at: [2.5, 2] }] }])
    const a = only(p, 'Lathe')
    expect([a.x, a.y, a.h]).toEqual([2.5, 2, 0])
  })

  it('goes against the wall that it is said to be beside', () => {
    const { p } = make([{ name: 'Ground floor', rooms: ROOMS, assets: [{ type: 'comms-rack', room: 'Kitchen', at: [2, 0.4] }] }])
    const a = only(p, 'Comms rack')
    expect(clear(p, a, 'Kitchen')).toBe(true)
    expect(looks(a)).toEqual([0, 1])
  })

  it('goes by a clear length of wall with only the room said, and one does not go in another', () => {
    const { p, look } = make([{ name: 'Ground floor', rooms: ROOMS, assets: [{ type: 'boiler', room: 'Utility' }, { type: 'appliance', name: 'Water softener', room: 'Utility' }, { type: 'machine', name: 'Compressor', room: 'Utility' }] }])
    expect(look.join('\n')).not.toContain('was not put')
    expect(p.assets).toHaveLength(3)
    const boxes = p.assets.map((a) => footprint(a)).map((f) => [Math.min(...f.map((q) => q.x)), Math.max(...f.map((q) => q.x)), Math.min(...f.map((q) => q.y)), Math.max(...f.map((q) => q.y))])
    for (const a of p.assets) expect(clear(p, a, 'Utility')).toBe(true)
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.01 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0.01).toBe(false)))
  })

  it('stands against the outside of the building where it is said to be out there', () => {
    const { p } = make([{ name: 'Ground floor', rooms: ROOMS, assets: [{ type: 'heat-pump', room: 'Utility', wall: 'right', outside: true }, { type: 'generator', at: [12, 9] }] }])
    const a = only(p, 'Heat pump')
    expect(looks(a)).toEqual([1, 0])
    expect(footprint(a).some((q) => p.buildings[0].levels[0].rooms.some((r) => pointInPoly(q, r.poly)))).toBe(false)
    const g = only(p, 'Standby generator')
    expect(p.buildings.find((b) => b.id === g.buildingId)?.grounds).toBe(true)
  })

  it('is put in with the building where no wiring is wanted, and what is left out for that is said', () => {
    const { p, look } = make([{ name: 'Ground floor', rooms: ROOMS, items: [{ kind: 'socket2', room: 'Kitchen' }], assets: [{ type: 'boiler', room: 'Utility', wall: 'top' }] }], { wiring: 'none' })
    expect(p.points).toEqual([])
    expect(p.assets.map((a) => a.name)).toEqual(['Boiler'])
    expect(look.join('\n')).toContain('No boards, items or circuits were put in')
    expect(make([{ name: 'Ground floor', rooms: ROOMS }], { wiring: 'none' }).look.join('\n')).not.toContain('No boards')
  })

  it('knows a type by its name, and says so where there is none like that', () => {
    expect(equipmentType('Combi boiler')).toBe('boiler')
    expect(equipmentType('Fire alarm panel')).toBe('fire-panel')
    expect(equipmentType('heat_pump')).toBe('heat-pump')
    const { p, wrong } = make([{ name: 'Ground floor', rooms: ROOMS, assets: [{ type: 'teleporter', room: 'Kitchen', wall: 'top' }] }])
    expect(wrong.join('\n')).toContain('no type of equipment called "teleporter"')
    expect(p.assets.map((a) => [a.kind, a.name])).toEqual([['other', 'teleporter']])
  })
})

describe('equipment that is moved', () => {
  const start = () => make([{ name: 'Ground floor', rooms: ROOMS, assets: [{ type: 'machine', name: 'Bench', room: 'Kitchen', at: [2.5, 2] }] }]).p
  it('is stood against the wall it is sent to, by its own size', () => {
    const p = start()
    const a = only(p, 'Bench')
    Object.assign(a, { w: 1.6, d: 0.7, ht: 0.9 })
    const out = applyChanges(p, [{ id: refsOf(p)('asset', a.id), move: { room: 'Utility', wall: 'right', along: 2 } }])
    expect(out.wrong).toEqual([])
    const b = only(p, 'Bench')
    expect(looks(b)).toEqual([-1, 0])
    expect(clear(p, b, 'Utility')).toBe(true)
  })

  it('takes along what is stood on it, and round with it', () => {
    const p = start()
    const a = only(p, 'Bench')
    p.assets.push({ ...structuredClone(a), id: 'lamp', tag: 'X', name: 'Lamp', lib: 'nothing-known', w: 0.2, d: 0.2, ht: 0.4, x: a.x + 0.5, y: a.y + 0.1, h: a.ht })
    applyChanges(p, [{ id: refsOf(p)('asset', a.id), move: { room: 'Utility', wall: 'left', along: 2 } }])
    const [bench, lamp] = [only(p, 'Bench'), only(p, 'Lamp')]
    expect(looks(bench)).toEqual([1, 0])
    // half a metre along its width, which runs up the page now, and a little to its front
    expect(lamp.x).toBeCloseTo(bench.x + 0.1, 3)
    expect(lamp.y).toBeCloseTo(bench.y - 0.5, 3)
    expect(lamp.h).toBe(bench.ht)
    expect(findRoom(p, room(p, 'Utility').id)!.r.poly.length && pointInPoly(v(lamp.x, lamp.y), room(p, 'Utility').poly)).toBe(true)
  })

  it('leaves what stood on it standing on the floor, where it is taken away', () => {
    const p = start()
    const a = only(p, 'Bench')
    p.assets.push({ ...structuredClone(a), id: 'lamp', tag: 'X', name: 'Lamp', lib: 'nothing-known', w: 0.2, d: 0.2, ht: 0.4, h: a.ht })
    applyChanges(p, [{ id: refsOf(p)('asset', a.id), delete: true }])
    expect(p.assets.map((x) => [x.name, x.h])).toEqual([['Lamp', 0]])
  })

  it('is not turned into something that there is none of', () => {
    const p = start()
    const a = only(p, 'Bench')
    const out = applyChanges(p, [{ id: refsOf(p)('asset', a.id), set: { type: 'teleporter' } }])
    expect(out.wrong.join('\n')).toContain('no type of equipment called "teleporter"')
    expect(only(p, 'Bench').kind).toBe('machine')
  })
})
