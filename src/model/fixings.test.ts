import { produce } from 'immer'
import { beforeAll, describe, expect, it } from 'vitest'
import { looksOf } from '../elec/looks'
import { routeOf } from '../elec/routes'
import { v } from '../geom/geom'
import { copyFloor } from './copying'
import { sidePlace, settleFixed, pillarBy } from './fixings'
import { loadShelf } from './library'
import { addAsset, addBoard, addCircuit, addLevel, addPoint, addRoom, connect, newProject } from './ops'
import { placedIn3D } from './place'
import type { Asset, Project } from './types'

beforeAll(loadShelf)
const rect = (w: number, h: number, x = 0, y = 0) => [v(x, y), v(x + w, y), v(x + w, y + h), v(x, y + h)]

function house() {
  const p = newProject('Test')
  const b = p.buildings.find((x) => !x.grounds)!
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rect(8, 6), 'living', 'Lounge')
  const at = { buildingId: b.id, levelId: l.id, h: 0, angle: 0 }
  const a = addAsset(p, { ...at, x: 4, y: 3 }, 'Square pillar', 'other', { lib: 'pillar-square', w: 0.4, d: 0.3, ht: l.height })
  return { p, b, l, at, a }
}
const change = (p: Project, fn: (d: Project) => void) => settleFixed(produce(p, fn), p)
const pillar = (p: Project) => p.assets.find((x) => x.lib === 'pillar-square')!

describe('what is fixed to a pillar', () => {
  it('goes on the side that is tapped, held in the middle of it', () => {
    const { p, l } = house()
    const at = pillarBy(p, l, v(4.28, 3.02), 0.45, 1.5)!
    expect([at.x, at.y, at.angle, at.proud]).toEqual([4, 3, 0, 0.2])
    expect(pillarBy(p, l, v(4, 3.2), 0.45, 1.5)).toMatchObject({ y: 3, angle: Math.PI / 2, proud: 0.15 })
    // not from across the room, nor where the wall is nearer
    expect(pillarBy(p, l, v(5, 3), 0.45, 1.5)).toBeUndefined()
    expect(pillarBy(p, l, v(4.3, 3), 0.45, 0.05)).toBeUndefined()
  })

  it('hangs from the underside of a beam, where it is a ceiling light that goes on one', () => {
    const { p, b, l, at } = house()
    const beam = addAsset(p, { ...at, x: 4, y: 1.5, h: 2.15 }, 'Steel beam', 'other', { lib: 'beam-steel', w: 6, d: 0.2, ht: 0.25 })
    const hit = { buildingId: b.id, levelId: l.id, x: 3, y: 1.5, up: 0, surface: 'floor' as const }
    expect(placedIn3D(p, 'light', hit)).toMatchObject({ x: 3, y: 1.5, h: 2.15 })
    expect(placedIn3D(p, 'light', { ...hit, y: 4 })).toMatchObject({ h: l.height })
    // the side of the beam, pressed in 3D
    expect(placedIn3D(p, 'light', { ...hit, x: 2.5, y: 1.6, up: 2.3, surface: 'wall', fixed: beam.id })).toMatchObject({ x: 2.5, y: 1.5, h: 2.15 })
    expect(placedIn3D(p, 'light', { ...hit, x: 3.9, y: 3.1, up: 1.2, surface: 'wall' })).toHaveProperty('error')
  })

  it('goes where it was tapped in 3D, at the usual height unless that is far off', () => {
    const { p, b, l, a } = house()
    const hit = { buildingId: b.id, levelId: l.id, x: 3.8, y: 3.05, up: 0.5, surface: 'wall' as const, out: v(-1, 0), fixed: a.id }
    expect(placedIn3D(p, 'socket2', hit)).toMatchObject({ x: 4, y: 3.05, h: 0.45, angle: Math.PI, fixed: a.id, proud: 0.2 })
    expect(placedIn3D(p, 'socket2', { ...hit, up: 1.6 })).toMatchObject({ h: 1.6 })
    expect(placedIn3D(p, 'board', hit)).toMatchObject({ fixed: a.id })
  })

  it('goes along with it when it is moved, turned or made wider, and is let go of when it is taken away', () => {
    const { p: p0, a } = house()
    let p = change(p0, (d) => void addPoint(d, 'socket2', sidePlace(a, v(4.3, 3.1), 0.45)))
    expect(p.points[0]).toMatchObject({ x: 4, y: 3.09, angle: 0, proud: 0.2 })
    p = change(p, (d) => void Object.assign(pillar(d), { x: 5, y: 2 }))
    expect(p.points[0]).toMatchObject({ x: 5, y: 2.09, fixed: a.id })
    p = change(p, (d) => void Object.assign(pillar(d), { angle: Math.PI / 2 }))
    expect(p.points[0]).toMatchObject({ x: 4.91, y: 2, fixed: a.id, proud: 0.2 })
    expect(p.points[0].angle).toBeCloseTo(Math.PI / 2)
    p = change(p, (d) => void Object.assign(pillar(d), { w: 0.6 }))
    expect(p.points[0].proud).toBe(0.3)
    // on a wall again, it is on the pillar no more
    const off = change(p, (d) => void Object.assign(d.points[0], { x: 2, y: 0 }))
    expect(off.points[0].fixed).toBeUndefined()
    expect(off.points[0].proud).toBeUndefined()
    const gone = change(p, (d) => void (d.assets = d.assets.filter((x) => x.lib !== 'pillar-square')))
    expect(gone.points).toHaveLength(1)
    expect(gone.points[0].fixed).toBeUndefined()
  })

  it('has its cable down the inside of the pillar, and nothing is said against it', () => {
    const { p: p0, a, at } = house()
    const p = change(p0, (d) => {
      const b = addBoard(d, { ...at, x: 0, y: 1, h: 1.6, angle: 0 })
      const c = addCircuit(d, b.id, 'radial20')
      const s = addPoint(d, 'socket2', sidePlace(a, v(4.3, 3), 0.45), c.id)
      if (!d.cables.length) connect(d, c.id, { t: 'b', id: b.id }, { t: 'p', id: s.id })
    })
    const k = p.cables[0]
    const r = routeOf(p, k, p.circuits[0])
    const over = r.path.filter((q) => Math.hypot(q.x - 4, q.z - 3) < 0.25)
    expect(Math.max(...over.map((q) => q.y)) - Math.min(...over.map((q) => q.y))).toBeGreaterThan(0.3)
    expect(looksOf(p).filter((x) => /wall|open|fixed/.test(x.text)).map((x) => x.text)).toEqual([])
  })

  it('goes with the copy of it on another floor', () => {
    const { p: p0, a, b, l } = house()
    const p = change(p0, (d) => void addPoint(d, 'socket2', sidePlace(a, v(4.3, 3), 0.45)))
    let made = ''
    const q = change(p, (d) => void (made = copyFloor(d, b.id, l.id, { wiring: 'new' })!))
    const copy = q.points.find((x) => x.levelId === made)!
    expect(copy.fixed).toBe(q.assets.find((x) => x.levelId === made && x.lib === 'pillar-square')!.id)
    expect(copy.fixed).not.toBe(a.id)
  })
})

describe('a section that stands out from a wall', () => {
  it('has what is on the wall there on the front of it', () => {
    const { p: p0, at } = house()
    const p = change(p0, (d) => {
      addPoint(d, 'socket2', { ...at, x: 4, y: 0, h: 0.45, angle: Math.PI / 2 })
      addPoint(d, 'socket2', { ...at, x: 7, y: 0, h: 0.45, angle: Math.PI / 2 })
      addAsset(d, { ...at, x: 4, y: 0.12 + 0.1 }, 'Section', 'other', { lib: 'wall-section', w: 1.2, d: 0.2, ht: 2 } as Partial<Asset>)
    })
    expect(p.points.map((x) => x.proud)).toEqual([0.32, undefined])
    const q = change(p, (d) => void (d.assets = d.assets.filter((x) => x.lib !== 'wall-section')))
    expect(q.points[0].proud).toBeUndefined()
  })
})
