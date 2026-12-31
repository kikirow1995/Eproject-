// Where a slide of a lesson looks from. Whatever the shape of the screen, what is asked for is in it, and the eye is somewhere that somebody could be.

import { beforeAll, describe, expect, it } from 'vitest'
import { levelPoints, pointInPoly, toSite } from '../geom/geom'
import { exampleOf } from '../model/examples'
import type { Look } from '../model/lessons'
import { addBuilding, newProject } from '../model/ops'
import { ensureGrounds } from '../model/site'
import type { Project, Vec3 } from '../model/types'
import { aimOf, type Eye, nearestTo, ringsOn, type V3 } from './aim'

const TALL = Math.tan((62 * Math.PI) / 360)
/** Where a place comes in a view so many times as wide as it is high: from -1 to 1 across and up, and how far away it is. */
function seen(from: V3, to: V3, wide: number, at: V3): [number, number, number] {
  const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const unit = (a: V3): V3 => a.map((x) => x / Math.hypot(...a)) as V3
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const f = unit(less(to, from))
  const r = unit(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  const d = less(at, from)
  return [dot(d, r) / (dot(d, f) * TALL * wide), dot(d, u) / (dot(d, f) * TALL), dot(d, f)]
}

let p: Project
beforeAll(async () => void (p = (await exampleOf('home').make()).p), 120000)
const house = () => p.buildings.find((b) => !b.grounds)!
const SHAPES = [0.8, 1.4, 2.2]

describe('where a slide looks from', () => {
  it('has all of it in view, and as large as it can be', () => {
    const pts: V3[] = [[0, 0, 0], [9, 0, 0], [9, 2.4, 6], [0, 2.4, 6]]
    for (const wide of SHAPES) {
      const { from, to } = nearestTo(pts, [0.3, -1, -0.6], wide)
      const at = pts.map((q) => seen(from, to, wide, q))
      for (const [x, y, z] of at) expect([Math.abs(x) <= 1, Math.abs(y) <= 1, z > 0]).toEqual([true, true, true])
      // one way or the other it goes nearly to the edges
      expect(Math.max(...at.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)]))).toBeGreaterThan(0.85)
    }
  })

  it.each([{ view: 'plan', floor: 'Ground floor' }, { view: '3d', floor: 'Ground floor' }, { view: '3d', floor: 'First floor', from: 'left' }, { view: '3d', whole: true }] as Look[])('takes in the floor or the house that is asked for: %o', (look) => {
    const b = house()
    const l = b.levels.find((x) => 'floor' in look && x.name === look.floor) ?? b.levels[0]
    for (const wide of SHAPES) {
      const a = aimOf(p, look, [], wide)!
      expect(a.mode).toBe('3d')
      for (const q of levelPoints(l)) {
        const [x, y, z] = seen(a.from!, a.to!, wide, [toSite(b, q).x, l.elevation, toSite(b, q).y])
        expect([Math.abs(x) <= 1, Math.abs(y) <= 1, z > 0]).toEqual([true, true, true])
      }
    }
  })

  it.each([{ view: 'plan', building: 'Garden' }, { view: '3d', building: 'Garden' }, { view: '3d', building: 'Garden', from: 'top' }] as Look[])('takes in the open ground, which has no rooms, by what is laid on it and the house it goes round: %o', (look) => {
    for (const wide of SHAPES) {
      const a = aimOf(p, look, [], wide)!
      for (const q of (p.ground ?? []).flatMap((x) => x.pts)) {
        const [x, y, z] = seen(a.from!, a.to!, wide, [q.x, 0, q.y])
        expect([Math.abs(x) <= 1, Math.abs(y) <= 1, z > 0]).toEqual([true, true, true])
      }
      // the garden is seen with the house as it stands, and not with the lid off it
      expect(a.o).toMatchObject({ whole: true, layers: { outside: true, roof: true } })
      expect(a.names).toEqual([])
    }
  })

  it('names the rooms of a floor, and shows it with the lid off', () => {
    const a = aimOf(p, { view: '3d', floor: 'Ground floor' })!
    const l = house().levels.find((x) => x.name === 'Ground floor')!
    expect(a.names.map((x) => x.text)).toEqual(l.rooms.map((r) => r.name))
    expect(a.o).toMatchObject({ levelId: l.id, whole: false })
    expect(a.o.layers).toMatchObject({ roof: false, ceilings: false })
    expect(aimOf(p, { view: '3d', whole: true })!.o.layers).toMatchObject({ roof: true })
  })

  it('stands in the room that is asked for, inside its walls', () => {
    const b = house()
    for (const l of b.levels)
      for (const r of l.rooms)
        for (const towards of ['top', 'right', 'bottom', 'left'] as const) {
          const a = aimOf(p, { view: 'room', room: r.name, floor: l.name, towards })!
          expect(a.mode).toBe('walk')
          const at = { x: a.from![0], y: a.from![2] }
          expect([r.name, towards, pointInPoly(at, r.poly.map((q) => toSite(b, q)))]).toEqual([r.name, towards, true])
        }
  })

  it('stands in front of what is ringed on a wall, near enough to see it', () => {
    const b = house()
    const a = aimOf(p, { view: 'room', room: 'Kitchen / diner' }, [{ t: 'item', name: 'Double socket', room: 'Kitchen / diner', n: 1 }])!
    expect(a.rings).toHaveLength(1)
    const q = p.points.find((x) => x.id === a.rings[0].id)!
    const s = toSite(b, q)
    if (a.from) expect(Math.hypot(a.from[0] - s.x, a.from[2] - s.y)).toBeLessThan(2.5)
    else expect(a.at).toEqual(a.rings[0])
  })

  it('shows the cables of a circuit that is ringed, and rings nothing for it', () => {
    const c = p.circuits.find((x) => x.name === 'Sockets — ground floor')!
    const a = aimOf(p, { view: 'plan', floor: 'Ground floor' }, [{ t: 'circuit', name: c.name }])!
    expect(a.rings).toEqual([])
    expect([...a.o.highlightCables!].sort()).toEqual(p.cables.filter((x) => x.circuitId === c.id).map((x) => x.id).sort())
  })

  it('has nowhere to look from where nothing at all has been drawn, and is not sent off into nowhere', () => {
    const bare = newProject('New')
    addBuilding(bare, 'Annexe')
    ensureGrounds(bare)
    for (const look of [{ view: 'plan' }, { view: '3d' }, { view: '3d', whole: true }, { view: 'plan', building: 'Annexe' }, { view: '3d', building: 'Site grounds' }] as Look[]) expect(aimOf(bare, look), JSON.stringify(look)).toBeUndefined()
  })

  it('has somewhere to look from even for what is not there', () => {
    const a = aimOf(p, { view: 'plan', floor: 'Cellar' }, [{ t: 'item', name: 'Hot tub' }])!
    expect(a.rings).toEqual([])
    expect(a.from!.every(isFinite)).toBe(true)
    expect(aimOf(p, { view: 'board' })).toBeUndefined()
    expect(aimOf(p, undefined)).toBeUndefined()
  })
})

describe('what is ringed', () => {
  const eye: Eye = { at: (q: Vec3) => ({ x: q.x * 10, y: q.z * 10 }), metre: () => 40 }
  it('goes round a thing, and follows the walls of a room', () => {
    const q = p.points[0]
    const r = house().levels[0].rooms[0]
    const [one, room] = ringsOn(p, eye, [{ t: 'point', id: q.id }, { t: 'room', id: r.id }])
    expect(one).toMatchObject({ t: { t: 'point', id: q.id } })
    expect('r' in one && one.r).toBeGreaterThanOrEqual(15)
    expect('poly' in room && room.poly).toHaveLength(r.poly.length)
  })
  it('is left out where it is behind whoever is looking, or is not there', () => {
    expect(ringsOn(p, { ...eye, at: () => undefined }, [{ t: 'point', id: p.points[0].id }, { t: 'room', id: house().levels[0].rooms[0].id }])).toEqual([])
    expect(ringsOn(p, eye, [{ t: 'point', id: 'gone' }])).toEqual([])
  })
})
