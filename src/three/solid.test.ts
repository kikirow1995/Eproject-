import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { v } from '../geom/geom'
import type { Region } from '../geom/regions'
import { JOIST_CENTRES } from '../geom/voids'
import type { Vec2 } from '../model/types'
import { joistBoxes } from './solid'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]

describe('joists', () => {
  const room: Region = [box(0, 0, 4, 3)]
  /** The corners of each joist in what was made. */
  const each = (list: THREE.BufferGeometry[]) =>
    list.flatMap((g) => {
      const at = g.getAttribute('position')
      return Array.from({ length: at.count / 24 }, (_, k) => Array.from({ length: 24 }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, k * 24 + i)))
    })
  /** From where to where each of them goes, to a tenth of a millimetre: across the room, up, and along it. */
  const ends = (list: THREE.BufferGeometry[]) =>
    each(list).map((q) => {
      const { min, max } = new THREE.Box3().setFromPoints(q)
      return [min.x, max.x, min.y, max.y, min.z, max.z].map((n) => Math.round(n * 10000) / 10000)
    })

  it('go from wall to wall at their centres, as deep as there is room for', () => {
    const down = ends(joistBoxes([room], 'y', -0.2, -0.02))
    expect(down.length).toBe(Math.floor(3.95 / JOIST_CENTRES))
    down.forEach((q, i) => {
      expect(Math.abs((q[0] + q[1]) / 2 - (i + 1) * JOIST_CENTRES)).toBeLessThan(0.001)
      expect(q.slice(2)).toEqual([-0.2, -0.02, 0, 3])
      expect(q[1] - q[0]).toBeCloseTo(0.047, 3)
    })
    const over = ends(joistBoxes([room], 'x', -0.2, -0.02))
    expect(over.length).toBe(Math.floor(2.95 / JOIST_CENTRES))
    for (const q of over) expect([q[0], q[1], q[2], q[3]]).toEqual([0, 4, -0.2, -0.02])
  })

  it('stop at the way through for the stairs and go on past it, and line up with those of the room next door', () => {
    const well: Region = [box(0, 0, 4, 3), box(1, 1, 2, 2)]
    const list = ends(joistBoxes([well], 'y', 0, 0.1))
    const at = (x: number) => list.filter((q) => q[0] < x && q[1] > x).map((q) => [q[4], q[5]])
    expect(at(0.8)).toEqual([[0, 3]])
    expect(at(1.6)).toEqual([[0, 1], [2, 3]])
    for (const q of ends(joistBoxes([[box(4.13, 0, 7, 3)]], 'y', 0, 0.1))) {
      const x = (q[0] + q[1]) / 2
      expect(Math.abs(x - Math.round(x / JOIST_CENTRES) * JOIST_CENTRES)).toBeLessThan(0.001)
    }
  })

  it('are to be seen from outside on all six sides', () => {
    for (const dir of ['x', 'y'] as const) {
      const [g] = joistBoxes([room], dir, 0, 0.1)
      const [at, way, ix] = [g.getAttribute('position'), g.getAttribute('normal'), g.index!]
      const mids = each([g]).map((q) => new THREE.Box3().setFromPoints(q).getCenter(new THREE.Vector3()))
      const sides = new Set<string>()
      for (let i = 0; i < ix.count; i += 3) {
        const c = [0, 1, 2].map((k) => ix.getX(i + k))
        const [a, b, d] = c.map((k) => new THREE.Vector3().fromBufferAttribute(at, k))
        const looks = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize()
        const joist = Math.floor(c[0] / 24)
        for (const k of c) {
          expect(looks.distanceTo(new THREE.Vector3().fromBufferAttribute(way, k))).toBeLessThan(1e-4)
          expect(Math.floor(k / 24)).toBe(joist)
        }
        expect(looks.dot(a.clone().sub(mids[joist]))).toBeGreaterThan(0)
        sides.add(`${joist}: ${looks.toArray().map(Math.round)}`)
      }
      expect(sides.size).toBe(mids.length * 6)
    }
  })

  it('are none where there is no depth for them, or no width', () => {
    expect(joistBoxes([room], 'y', 0, 0.01)).toEqual([])
    expect(joistBoxes([[box(0, 0, 0.08, 3)]], 'y', 0, 0.1)).toEqual([])
    expect(joistBoxes([], 'y', 0, 0.1)).toEqual([])
  })
})
