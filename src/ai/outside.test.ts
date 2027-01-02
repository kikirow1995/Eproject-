import { describe, expect, it } from 'vitest'
import { polyArea, v } from '../geom/geom'
import { groundHeight, isLine } from '../model/ground'
import { addNote } from '../model/notes'
import { newProject } from '../model/ops'
import { roadArea, roadToGround } from '../model/roadbed'
import { addRoad, roadsCrossed } from '../model/site'
import type { Project } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { describeOutside } from './describe'
import { readPlan } from './plan'
import { refsOf } from './refs'

const build = (p: Project, x: unknown) => {
  const { plan, wrong } = readPlan(x)
  const out = buildPlan(p, plan)
  return { ...out, look: [...wrong, ...out.look] }
}
const change = (p: Project, id: string, set: unknown, more = {}) => applyChanges(p, [{ id, set, ...more }])
const drive = { kind: 'parking', name: 'Driveway', box: [0, 8, 5, 6], level: -0.2 }

describe('a drive with a height', () => {
  it('goes in at the height that was asked for, and nothing is lost without a word', () => {
    const p = newProject('Drive')
    const { made, look } = build(p, { outside: [drive, { kind: 'road', line: [[0, 20], [10, 20]], width: 4 }] })
    expect(look).toEqual([])
    expect(p.roads?.map((r) => r.kind)).toEqual(['road'])
    expect(p.ground).toMatchObject([{ name: 'Driveway', kind: 'paving', level: -0.2, look: 'tarmac', road: 'parking' }])
    expect(groundHeight(p, v(2, 10))).toBe(-0.2)
    expect(made.join()).toContain('Driveway, level -0.2 (200 mm down)')
  })
  it('is given one by the AI afterwards, as the same thing with its looks and its notes', () => {
    const p = newProject('Drive')
    const r = addRoad(p, 'parking', [v(0, 8), v(5, 8), v(5, 14), v(0, 14)])
    Object.assign(r, { name: 'Driveway', look: 'paving-block', notes: 'Drain at the bottom' })
    const note = addNote(p, { text: 'Lift two slabs', on: { t: 'road', id: r.id } })
    const ref = refsOf(p)('road', r.id)
    const got = change(p, ref, { level: -0.2 })
    expect(got.wrong).toEqual([])
    expect(p.roads).toEqual([])
    expect(p.ground).toMatchObject([{ id: r.id, name: 'Driveway', level: -0.2, look: 'paving-block', notes: 'Drain at the bottom' }])
    expect(p.notebook!.find((n) => n.id === note.id)!.on).toEqual({ t: 'ground', id: r.id })
    expect(got.done[0]).toMatch(/^Driveway: made a piece of the ground.*g:\w+ now, level -0.2 \(200 mm down\)$/)
    // what it went by before is still understood, and a height in millimetres is one
    expect(change(p, ref, { level: -350 }).done[0]).toContain('350 mm down')
    expect(change(p, ref, { level: '-450mm' }).done[0]).toContain('450 mm down')
  })
  it('slopes from one end to the other, and lies flat again', () => {
    const p = newProject('Drive')
    build(p, { outside: [{ kind: 'path', name: 'Ramp', line: [[0, 0], [0, 6]], width: 1, level: 0, slope_to: 0.6, towards: 'bottom' }] })
    const g = p.ground![0]
    expect(g).toMatchObject({ level: 0, to: 0.6, dir: 2, road: 'path' })
    expect(groundHeight(p, v(0, 3))).toBeCloseTo(0.3)
    const id = refsOf(p)('ground', g.id)
    expect(change(p, id, { slope_to: -0.3, towards: 'top' }).done[0]).toContain('from level 0 to slope_to -0.3 towards top')
    expect(describeOutside(p)).toContain('from level 0 to slope_to -0.3 towards top')
    expect(change(p, id, { slope_to: 'none', level: 0.1 }).wrong).toEqual([])
    expect(p.ground![0].to).toBeUndefined()
    expect(groundHeight(p, v(0, 3))).toBe(0.1)
  })
  it('has the corners of the line that it ran along', () => {
    const p = newProject('Drive')
    const r = addRoad(p, 'road', [v(0, 0), v(10, 0), v(10, 8)])
    const was = roadArea(r).reduce((n, x) => n + Math.abs(polyArea(x[0])), 0)
    const g = roadToGround(p, r.id, { level: 0.1 })!
    expect(g.pts).toHaveLength(6)
    expect(Math.abs(polyArea(g.pts))).toBeGreaterThan(was * 0.9)
    // round in a ring there is no one piece that does it, and it stays as it was
    const ring = addRoad(p, 'path', [v(20, 0), v(30, 0), v(30, 10), v(20, 10), v(20, 0)])
    expect(change(p, refsOf(p)('road', ring.id), { level: 0.2 }).wrong.join()).toContain('ring')
    expect(p.roads).toEqual([ring])
  })
  it('is still one that cars go over, to a cable that goes under it', () => {
    const p = newProject('Drive')
    build(p, { outside: [drive] })
    expect(roadsCrossed(p, v(-2, 10), v(8, 10)).map((r) => [r.name, r.kind])).toEqual([['Driveway', 'parking']])
  })
  it('is told at once what was not understood of it', () => {
    const p = newProject('Drive')
    expect(build(p, { outside: [{ kind: 'patio', box: [0, 0, 3, 3], level: 'low', slope_to: 'steep' }] }).look.join()).toMatch(/level "low" and slope_to "steep" were not understood/)
  })
})

describe('everything in the panel of a piece of garden', () => {
  it('is there for the AI as well', () => {
    const p = newProject('Garden')
    build(p, { outside: [{ kind: 'lawn', box: [0, 0, 10, 10], name: 'Lawn' }, { kind: 'patio', box: [0, 0, 4, 4], name: 'Patio' }, { kind: 'fence', line: [[0, 0], [10, 0]], height: 1.2 }] })
    const ref = (n: string) => refsOf(p)('ground', p.ground!.find((g) => g.name === n)!.id)
    expect(p.ground!.find(isLine)!.level).toBe(1.2)
    expect(change(p, ref('Lawn'), { order: 'top', notes: 'New turf' }).wrong).toEqual([])
    expect(p.ground!.at(-1)).toMatchObject({ name: 'Lawn', notes: 'New turf' })
    change(p, ref('Patio'), { kind: 'steps', level: 0, slope_to: 0.6, towards: 'right' })
    expect(p.ground!.find((g) => g.name === 'Patio')).toMatchObject({ kind: 'steps', to: 0.6, dir: 1 })
    expect(change(p, ref('Patio'), { slope_to: 'none' }).wrong.join()).toContain('steps go from one height to another')
    const road = addRoad(p, 'road', [v(0, 20), v(9, 20)])
    expect(change(p, refsOf(p)('road', road.id), { kind: 'path', code: 'p7', level: 0, notes: 'Gritted' }).wrong).toEqual([])
    expect(p.roads![0]).toMatchObject({ kind: 'path', code: 'P7', notes: 'Gritted' })
  })
})
