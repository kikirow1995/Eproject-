import { describe, expect, it } from 'vitest'
import { madeFirm } from '../tour/firm'
import { buildDemo, buildSiteDemo } from './demo'
import type { Project } from './types'

/** What is fixed where a door or a window is. */
const inOpenings = (p: Project) =>
  p.buildings.flatMap((b) =>
    b.levels.flatMap((l) =>
      l.openings.flatMap((o) =>
        [...p.points, ...p.boards]
          .filter((x) => {
            if (x.levelId !== l.id || x.h < o.sill || x.h > o.sill + o.height) return false
            const along = (x.x - o.x) * Math.cos(o.angle) + (x.y - o.y) * Math.sin(o.angle)
            const off = (x.y - o.y) * Math.cos(o.angle) - (x.x - o.x) * Math.sin(o.angle)
            return Math.abs(off) < 0.3 && Math.abs(along) < o.width / 2
          })
          .map((x) => `${'label' in x && x.label ? x.label : x.id} in a ${o.kind} at ${o.x}, ${o.y}`),
      ),
    ),
  )

describe('the examples', () => {
  it('have nothing fixed across a door or a window', () => {
    for (const p of [buildDemo(), buildSiteDemo(), ...Object.values(madeFirm().jobs)]) expect(inOpenings(p), p.name).toEqual([])
  })
})
