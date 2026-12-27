// Where the 3D view is to be looked at from for something to lie in what the tools over it leave clear. Sums only, so that it can be tested.

import * as THREE from 'three'
import { bbox } from '../geom/geom'
import type { Vec2, Vec3 } from '../model/types'
import type { Box } from '../plan/clear'
import { solidInk } from './pen'

/** Where the view is taken from, and what it is of. */
export interface Stand {
  cam: THREE.Vector3
  at: THREE.Vector3
}

/** Left between what is looked at and whatever it is to be clear of, in dots. */
const GAP = 12
/** Less room than this between them, across and down, and there is no use in trying. */
const LEAST = { w: 90, h: 70 }

/**
 * Where to look from for all of `pts` to be seen in a view `w` × `h` with `over` taken off each side of it: further back where they do not go
 * into what is left, and slid across the ground to the middle of it. Nothing where they are clear as it is. `cam` stands where it would have
 * been looked at from, turned to look at `at`, and `far` is as far off as it can be taken.
 */
export function standClear(cam: THREE.PerspectiveCamera, at: THREE.Vector3, pts: Vec3[], w: number, h: number, over: Box, far = Infinity): Stand | undefined {
  const free = { x0: over.left + GAP, x1: w - over.right - GAP, y0: over.top + GAP, y1: h - over.bottom - GAP }
  const [wide, high] = [free.x1 - free.x0, free.y1 - free.y0]
  if (!pts.length || wide < LEAST.w || high < LEAST.h) return undefined
  const eye = cam.clone()
  const to = at.clone()
  let moved = false
  // near things look bigger than far ones: slid or stood back, it comes out a little different, and is put right again
  for (let i = 0; i < 16; i++) {
    eye.lookAt(to)
    const ink = solidInk(eye, w, h, () => 0)
    const seen = pts.map((q) => ink.at({ x: q.x, y: q.z }, q.y)).filter((q): q is Vec2 => !!q)
    const away = eye.position.clone().sub(to)
    if (seen.length < pts.length) {
      if (away.length() * 1.5 > far) return undefined
      eye.position.copy(to).add(away.multiplyScalar(1.5))
      moved = true
      continue
    }
    const b = bbox(seen)
    if (!moved && b.minX >= free.x0 && b.maxX <= free.x1 && b.minY >= free.y0 && b.maxY <= free.y1) return undefined
    const more = Math.max((b.maxX - b.minX) / wide, (b.maxY - b.minY) / high)
    const [dx, dy] = [(free.x0 + free.x1 - b.minX - b.maxX) / 2, (free.y0 + free.y1 - b.minY - b.maxY) / 2]
    if (moved && more <= 1.002 && Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) break
    if (more > 1) away.setLength(Math.min(far, away.length() * Math.min(2, more)))
    // so many metres to the dot, as far off as what is looked at
    const dot = (2 * away.length() * Math.tan((eye.fov * Math.PI) / 360)) / h
    const flat = Math.hypot(away.x, away.z) || 1
    const ahead = { x: -away.x / flat, z: -away.z / flat }
    // the lower it is looked at from, the further it goes over the ground to come out so many dots up or down
    const steep = Math.max(0.25, away.y / away.length())
    to.x += ahead.z * dx * dot + (ahead.x * dy * dot) / steep
    to.z += -ahead.x * dx * dot + (ahead.z * dy * dot) / steep
    eye.position.copy(to).add(away)
    moved = true
  }
  return { cam: eye.position.clone(), at: to }
}
