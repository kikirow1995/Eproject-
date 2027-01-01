// Where things are on a build, what of the screen is left standing when it changes, and the photos that come with a job.

import { describe, expect, it } from 'vitest'
import { calcAll } from '../elec/calc'
import { readingsAt } from '../elec/readingsAt'
import { buildDemo } from './demo'
import { photoOn, pinPhotos } from './photos'
import { useStore, type UI } from './store'
import type { Explain, ExplainStep, Project } from './types'
import { stillStands, there, whereFor } from './whereabouts'

const p = buildDemo()
const b = p.buildings[0]
const from = { buildingId: b.id, levelId: b.levels[0].id }
const ui = (more: Partial<UI>): UI => ({ ...useStore.getInitialState().ui, ...from, ...more })
const scene = (id: string, more: Partial<ExplainStep> = {}): ExplainStep => ({ id, pic: '', w: 4, h: 3, view: 'plan', marks: [], words: 'x', ...more })
const job = (steps: ExplainStep[]): Explain => ({ id: 'e', name: 'A job', created: '', steps })

describe('where something is', () => {
  it('is its storey and its place on it', () => {
    const x = p.points.find((q) => q.levelId !== from.levelId) ?? p.points[0]
    expect(whereFor(p, { t: 'point', id: x.id }, from)).toEqual({ buildingId: x.buildingId, levelId: x.levelId, pos: { x: x.x, y: x.y } })
    const r = b.levels[1]?.rooms[0] ?? b.levels[0].rooms[0]
    const at = whereFor(p, { t: 'room', id: r.id }, from)
    expect(at.pos!.x).toBeGreaterThan(Math.min(...r.poly.map((q) => q.x)))
    expect(at.pos!.x).toBeLessThan(Math.max(...r.poly.map((q) => q.x)))
  })
  it('leaves things where they are for what is nowhere, or has gone', () => {
    expect(whereFor(p, { t: 'point', id: 'gone' }, from)).toEqual(from)
    expect(there(p, { t: 'point', id: 'gone' })).toBe(false)
    expect(there(p, { t: 'point', id: p.points[0].id })).toBe(true)
  })
})

describe('a job that is up when the build changes under it', () => {
  it('stays up while there is as much of it', () => {
    const q = { ...p, explains: [job([scene('1'), scene('2')])] }
    const was = ui({ through: { id: 'e', i: 1 } })
    expect(stillStands(was, q)).toBe(was)
    // with the last of its scenes gone it is the one before that is up
    expect(stillStands(was, { ...p, explains: [job([scene('1')])] }).through).toEqual({ id: 'e', i: 0 })
  })
  it('is put down where it has gone, with the tool it was made with', () => {
    const now = stillStands(ui({ through: { id: 'e', i: 0, edit: true }, tool: 'explain', legFrom: { t: 'p', id: p.points[0].id } }), { ...p, explains: undefined })
    expect([now.through, now.tool, now.legFrom]).toEqual([undefined, 'select', undefined])
  })
  it('has nothing shown by itself that is not there any more', () => {
    const c = p.cables.find((x) => x.a.t === 'p' && x.b.t === 'p')!
    const only = { lit: [{ id: '1', t: 'leg' as const, a: c.a, b: c.b, cables: [c.id] }] }
    expect(stillStands(ui({ only }), p).only).toBe(only)
    expect(stillStands(ui({ only }), { ...p, points: p.points.filter((x) => x.id !== c.a.id) }).only).toBeUndefined()
  })
})

describe('the photos that a job came with', () => {
  it('are on the build as well, each on what it is of, and once', () => {
    const q: Project = structuredClone(p)
    const pt = q.points[0]
    const e = job([scene('1', { view: 'photo', pic: 'a', on: { t: 'point', id: pt.id }, photos: [{ id: 'b', w: 4, h: 3 }] }), scene('2', { pic: 'of-the-plan', photos: [{ id: 'c', w: 4, h: 3 }] })])
    const had = q.photos?.length ?? 0
    pinPhotos(q, e)
    pinPhotos(q, e)
    expect(q.photos!.slice(had).map((x) => [x.id, x.on])).toEqual([
      ['a', { t: 'point', id: pt.id }],
      ['b', { t: 'point', id: pt.id }],
      ['c', { t: 'job' }],
    ])
    expect(photoOn(q, { on: { t: 'point', id: 'gone' } })).toEqual({ t: 'job' })
  })
})

describe('the readings that can be pointed out', () => {
  it('are what was measured, and what it should be where nothing was', () => {
    const q: Project = structuredClone(p)
    const c = q.circuits.find((x) => q.points.some((y) => y.circuitId === x.id))!
    const pt = q.points.find((x) => x.circuitId === c.id)!
    pt.test = { ...pt.test, zs: 0.62 }
    const all = readingsAt(q, { t: 'point', id: pt.id })
    expect(all.find((x) => x.key === 'zs')).toMatchObject({ say: 'Zs 0.62 Ω' })
    // those of its circuit are there too, and say whose they are
    expect(all.some((x) => x.key.startsWith('c:') && x.say.startsWith(`${c.name}: `))).toBe(true)
    expect(all.filter((x) => x.should).every((x) => x.say.includes(' should be '))).toBe(true)
    expect(new Set(all.map((x) => x.key)).size).toBe(all.length)
    expect(readingsAt(q, { t: 'point', id: 'gone' })).toEqual([])
    expect(readingsAt(q, { t: 'circuit', id: c.id }).every((x) => !x.say.startsWith(c.name))).toBe(true)
    expect(calcAll(q).has(c.id)).toBe(true)
  })
  it('of a board are those at it', () => {
    const q: Project = structuredClone(p)
    q.boards[0].zdb = 0.21
    expect(readingsAt(q, { t: 'board', id: q.boards[0].id }).find((x) => x.key === 'zdb')?.say).toBe('Zdb 0.21 Ω')
  })
})
