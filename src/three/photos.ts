// Photographs of a job that is not the one on the screen: a 3D view of its own, off the edge of the page, put up, photographed and thrown
// away again. Whatever somebody is looking at in the meantime is not touched by it.

import type { ID, Project, Vec3 } from '../model/types'
import { defaultLayers } from '../model/store'
import { Viewer, type ViewOpts } from './viewer'

export interface Photo {
  buildingId: ID
  levelId: ID
  /** Which way to look: from this side of what is to be in it, and from above it where `y` is up. */
  from: Vec3
  /** Some of the outermost places of what is to be in it, which are all in the picture, and it is no smaller than it has to be for that. */
  round: readonly Vec3[]
  /** The whole house with its roof on, and what is round it. Else the one storey, with its lid off. */
  whole?: boolean
}

/** How much a view takes in from its middle to the top of it, at a metre off (LENS in viewer.ts), and how much of that is used, so that nothing is hard against the edge. */
const TALL = Math.tan((62 * Math.PI) / 360) * 0.92

/** The nearest that all of these can be seen from, looking that way, in a picture so many times as wide as it is high. */
export function nearestTo(round: readonly Vec3[], from: Vec3, wide = 1): { from: [number, number, number]; to: [number, number, number] } {
  const long = Math.hypot(from.x, from.y, from.z)
  // the way that is looked, what is to the right of that, and what is over it
  const f = { x: -from.x / long, y: -from.y / long, z: -from.z / long }
  const level = Math.hypot(f.x, f.z) || 1
  const r = { x: -f.z / level, y: 0, z: f.x / level }
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x }
  const on = (q: Vec3, a: Vec3) => q.x * a.x + q.y * a.y + q.z * a.z
  const seen = round.map((q) => ({ x: on(q, r), y: on(q, u), z: on(q, f) }))
  const [x, y] = (['x', 'y'] as const).map((k) => (Math.min(...seen.map((q) => q[k])) + Math.max(...seen.map((q) => q[k]))) / 2)
  // each of them says how far back it has to be stood for it to be in the picture
  const z = Math.min(...seen.map((q) => q.z - Math.max(Math.abs(q.x - x) / wide, Math.abs(q.y - y)) / TALL))
  const mid = seen.reduce((n, q) => n + q.z, 0) / seen.length
  const at = (k: number): [number, number, number] => [x * r.x + y * u.x + k * f.x, x * r.y + y * u.y + k * f.y, x * r.z + y * u.z + k * f.z]
  return { from: at(z), to: at(Math.max(mid, z + 0.5)) }
}

/** Several of one job, one after another: it is put up once for all of them. Nothing, where there is no 3D to be had. */
export async function photosOf(p: Project, photos: readonly Photo[], w = 480, h = 480): Promise<Blob[] | undefined> {
  const el = document.createElement('div')
  // it has to be on the page to have a size
  el.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px`
  el.setAttribute('aria-hidden', 'true')
  document.body.append(el)
  let view: Viewer | undefined
  try {
    view = new Viewer()
    view.show(el, { onPick() {}, onPose() {}, onLevel() {} })
    const out: Blob[] = []
    for (const { buildingId, levelId, from, round, whole = false } of photos) {
      const layers: ViewOpts['layers'] = { ...defaultLayers, plain: true, labels: false, dims: false, allLevels: whole, roof: whole, outside: whole, ceilings: whole }
      view.update(p, { mode: '3d', layers, whole, hidden: {}, selection: null, highlightCables: [], buildingId, levelId, ghost: false, theme: 'light', hold: true })
      const at = nearestTo(round, from, w / h)
      view.shot(at.from, at.to)
      view.beThere()
      const got = await view.picture()
      if (!got) return undefined
      out.push(got)
    }
    return out
  } catch (e) {
    console.warn('No picture could be drawn off the page:', e)
    return undefined
  } finally {
    view?.dispose()
    el.remove()
  }
}
