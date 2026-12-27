import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { bbox } from '../geom/geom'
import type { Vec2, Vec3 } from '../model/types'
import type { Box } from '../plan/clear'
import { standClear, type Stand } from './fit'
import { solidInk } from './pen'

/** The corners of a house 10 × 8 m and 2.4 m high. */
const HOUSE: Vec3[] = [0, 10].flatMap((x) => [0, 8].flatMap((z) => [0, 2.4].map((y) => ({ x, y, z }))))
const none: Box = { left: 0, top: 0, right: 0, bottom: 0 }

/** Looked down on from the front and a little to the right, in a view so many dots wide and high. */
function view(w: number, h: number, back = 14) {
  const cam = new THREE.PerspectiveCamera(50, w / h, 0.05, 600)
  const at = new THREE.Vector3(5, 0.5, 4)
  cam.position.set(at.x + back * 0.5, back * 0.95, at.z + back * 0.95)
  /** Where all of it is seen, from there or from where it has been moved to. */
  const seen = (s?: Stand) => {
    const c = cam.clone()
    if (s) c.position.copy(s.cam)
    c.lookAt(s?.at ?? at)
    const ink = solidInk(c, w, h, () => 0)
    return bbox(HOUSE.map((q) => ink.at({ x: q.x, y: q.z }, q.y)).filter((q): q is Vec2 => !!q))
  }
  return { cam, at, seen, w, h, fit: (over: Box, far?: number) => standClear(cam, at, HOUSE, w, h, over, far) }
}

describe('a building in what the tools leave of the 3D view', () => {
  it('is left as it was where nothing lies over it', () => {
    const v = view(1300, 650)
    expect(v.fit(none)).toBeUndefined()
    expect(v.fit({ ...none, left: 124 })).toBeUndefined()
  })

  for (const [name, w, h, over] of [
    ['a phone on its side with two rows of tools down the left', 610, 358, { left: 195, top: 62, right: 58, bottom: 62 }],
    ['a phone held upright with a tray over the tools', 390, 554, { left: 0, top: 42, right: 58, bottom: 267 }],
    ['a small phone', 320, 420, { left: 0, top: 60, right: 58, bottom: 200 }],
  ] as [string, number, number, Box][])
    it(`goes in the middle of what is left, whole, on ${name}`, () => {
      const v = view(w, h)
      const s = v.fit(over)!
      const b = v.seen(s)
      expect(b.minX).toBeGreaterThan(over.left + 8)
      expect(b.maxX).toBeLessThan(w - over.right - 8)
      expect(b.minY).toBeGreaterThan(over.top + 8)
      expect(b.maxY).toBeLessThan(h - over.bottom - 8)
      expect((b.minX + b.maxX) / 2).toBeCloseTo((over.left + w - over.right) / 2, 0)
      expect((b.minY + b.maxY) / 2).toBeCloseTo((over.top + h - over.bottom) / 2, 0)
      // it is looked at from the same side and as steeply as before, and what it is turned about stays on the floor
      const [was, now] = [v.cam.position.clone().sub(v.at).normalize(), s.cam.clone().sub(s.at).normalize()]
      expect(now.distanceTo(was)).toBeLessThan(0.001)
      expect(s.at.y).toBeCloseTo(0.5)
    })

  it('is not stood back from where it only has to be slid over', () => {
    const v = view(1300, 650)
    const s = v.fit({ ...none, left: 520 })!
    expect(s.cam.distanceTo(s.at)).toBeCloseTo(v.cam.position.distanceTo(v.at), 3)
    expect(v.seen(s).minX).toBeGreaterThan(528)
  })

  it('is let be where there is next to no room left at all, and never taken further off than can be', () => {
    const v = view(320, 300)
    expect(v.fit({ left: 0, top: 60, right: 58, bottom: 180 })).toBeUndefined()
    const s = view(610, 358).fit({ left: 195, top: 62, right: 58, bottom: 62 }, 21)!
    expect(s.cam.distanceTo(s.at)).toBeLessThan(21.001)
  })
})
