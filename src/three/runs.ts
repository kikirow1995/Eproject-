// The cables of a building, drawn in one piece: solid where they can be seen, and again faintly through walls and
// ceilings so that a run can be traced. Which of them has been tapped is told by sums, not by looking for it on the screen.

import * as THREE from 'three'
import type { Vec3 } from '../model/types'
import { along, pastRun, type Ray } from './grip'
import { Heap, rgb } from './heap'
import type { Paint } from './paint'

/** One run as it is to be drawn. Where it is out of sight there is a gap in it. */
export interface Run {
  /** The cable or the loose end it is, for one that can be picked: `cable:<id>`, `tail:<id>`. */
  hit?: string
  path: (Vec3 | undefined)[]
  r: number
  colour: string | number
  /** How much of it shows through whatever is in front of it. */
  through: number
  /** A bead on the end of it, still to be picked up. */
  bead?: boolean
}

const SHINE = 0.55
/** How near a cable a tap has to be, metres. */
const NEAR = 0.07

/** Whether two runs would be drawn the same. */
export function sameRun(a: Run, b: Run): boolean {
  if (a === b) return true
  if (a.hit !== b.hit || a.r !== b.r || a.colour !== b.colour || a.through !== b.through || a.bead !== b.bead || a.path.length !== b.path.length) return false
  return a.path === b.path || a.path.every((q, i) => q === b.path[i] || (!!q && !!b.path[i] && q.x === b.path[i]!.x && q.y === b.path[i]!.y && q.z === b.path[i]!.z))
}

export class Runs {
  group = new THREE.Group()
  constructor(
    private runs: Run[],
    paint: Paint,
  ) {
    const bars = runs.reduce((n, run) => n + Math.max(0, run.path.length - 1) + (run.bead ? 3 : 0), 0)
    const heap = new Heap({ corners: bars * 12, ix: bars * 36 })
    for (const run of runs) {
      const [tone, shine] = [rgb(run.colour), rgb(run.colour, SHINE)]
      let last: Vec3 | undefined
      for (let i = 1; i < run.path.length; i++) {
        const [a, b] = [run.path[i - 1], run.path[i]]
        if (!a || !b) continue
        heap.bar(a, b, run.r, tone, shine, run.through)
        last = b
      }
      if (run.bead && last) for (const [x, y, z] of [[0.05, 0, 0], [0, 0.05, 0], [0, 0, 0.05]]) heap.bar({ x: last.x - x, y: last.y - y, z: last.z - z }, { x: last.x + x, y: last.y + y, z: last.z + z }, 0.045, tone, shine, run.through)
    }
    const solid = heap.made(paint.things)
    if (!solid) return
    const ghost = new THREE.Mesh(solid.geometry, paint.ghost)
    ghost.renderOrder = 10
    this.group.add(solid, ghost)
  }

  same(runs: Run[]): boolean {
    return runs.length === this.runs.length && runs.every((r, i) => sameRun(r, this.runs[i]))
  }

  /** The nearest cable that a tap lands on, and how far off it is. `tails`: only one with a loose end. */
  tapped(r: Ray, tails?: boolean): { hit: string; far: number; at: Vec3 } | undefined {
    let best: { hit: string; far: number; at: Vec3 } | undefined
    for (const { hit, path } of this.runs) {
      if (!hit || (tails && !hit.startsWith('tail:'))) continue
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]]
        if (!a || !b) continue
        const m = pastRun(r, a, b)
        // where the way it points goes into the cable, and not where it is nearest the middle of it
        const far = Math.max(0, m.far - NEAR)
        if (m.off < NEAR && (!best || far < best.far)) best = { hit, far, at: along(r, far) }
      }
    }
    return best
  }

  dispose() {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
  }
}
