// The pen that the marks of the tools are drawn with over the 3D view: where each place comes out on the screen, seen from where
// the camera is, and how much of a line can be seen at all. Sums only, so that it can be tested.

import * as THREE from 'three'
import type { Vec2 } from '../model/types'
import type { Ink } from '../plan/ink'

/** Nearer to the camera than this, metres, and a place is as good as behind it. */
const CLOSE = 0.12

/** `w` and `h`: the size of the view, in dots. `floor`: how high over the site a place is that is given without a height. */
export function solidInk(cam: THREE.PerspectiveCamera, w: number, h: number, floor: (q: Vec2) => number): Ink {
  cam.updateMatrixWorld()
  const { elements: m } = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  /** Across, up and how far in front of the camera: not yet drawn together towards the middle with the distance. */
  type Clip = [x: number, y: number, far: number]
  const clip = (q: Vec2, y: number): Clip => [m[0] * q.x + m[4] * y + m[8] * q.y + m[12], m[1] * q.x + m[5] * y + m[9] * q.y + m[13], m[3] * q.x + m[7] * y + m[11] * q.y + m[15]]
  const shown = ([x, y, far]: Clip): Vec2 => ({ x: ((x / far + 1) / 2) * w, y: ((1 - y / far) / 2) * h })
  const at = (q: Vec2, high = floor(q)) => {
    const c = clip(q, high)
    return c[2] > CLOSE ? shown(c) : undefined
  }
  /** Where a line passes out of sight behind the camera. */
  const edge = (a: Clip, b: Clip): Clip => {
    const k = (CLOSE - a[2]) / (b[2] - a[2])
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, CLOSE]
  }
  const say = (c: Clip) => {
    const q = shown(c)
    return `${q.x.toFixed(1)} ${q.y.toFixed(1)}`
  }
  return {
    px: (n) => n,
    at,
    path(pts, closed, high) {
      const all = pts.map((q, i) => clip(q, Array.isArray(high) ? high[i] : (high ?? floor(q))))
      const seen = (c: Clip) => c[2] > CLOSE
      if (closed) {
        // what of the shape is in front of the camera, still closed
        const out = all.flatMap((c, i) => {
          const next = all[(i + 1) % all.length]
          return [...(seen(c) ? [c] : []), ...(seen(c) !== seen(next) ? [edge(c, next)] : [])]
        })
        return out.length > 2 ? `M ${out.map(say).join(' L ')} Z` : ''
      }
      let d = ''
      for (let i = 1; i < all.length; i++) {
        const [a, b] = [all[i - 1], all[i]]
        if (!seen(a) && !seen(b)) continue
        if (i === 1 || !seen(a)) d += `M ${say(seen(a) ? a : edge(a, b))} `
        d += `L ${say(seen(b) ? b : edge(b, a))} `
      }
      return d.trim()
    },
    far(a, b, high) {
      const [p, q] = [at(a, high), at(b, high)]
      return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 0
    },
  }
}
