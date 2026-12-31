// Cutting up and joining shapes is the slowest thing the app does, and a wall being dragged has it done for every step of the finger.
// It is counted here rather than timed: a count is the same on every machine.
import { produce } from 'immer'
import { describe, expect, it, vi } from 'vitest'

const asked = vi.hoisted(() => ({ n: 0 }))
vi.mock('polyclip-ts', async (real) => {
  const m = await real<typeof import('polyclip-ts')>()
  const counted = <A extends unknown[], R>(f: (...a: A) => R) => (...a: A): R => (asked.n++, f(...a))
  return { ...m, union: counted(m.union), difference: counted(m.difference), intersection: counted(m.intersection) }
})

import { routeOf } from '../elec/routes'
import { merge, moved, overlap, subtract, type Region } from '../geom/regions'
import { settleAttics } from './attic'
import { copyBuilding } from './copying'
import { buildDemo } from './demo'
import { groundPieces } from './ground'
import { migrate } from './store'
import type { Project } from './types'

/** How many times shapes are cut or joined for something. */
const counted = (fn: () => unknown) => {
  asked.n = 0
  fn()
  return asked.n
}
/** Every cable found its way, as when the plan is drawn. */
const wired = (p: Project) => p.cables.map((c) => routeOf(p, c, p.circuits.find((q) => q.id === c.circuitId)))

describe('a change to a building', () => {
  let p = migrate(buildDemo())
  const b = p.buildings.findIndex((x) => !x.grounds && x.roof)
  wired(p)
  /** Put the attics right after a change, and find every cable its way. */
  const sums = (fn: (d: Project) => void) => {
    const next = produce(p, fn)
    return counted(() => {
      settleAttics(next, p)
      wired((p = next))
    })
  }

  it('that moves one corner has only what goes by that corner worked out again, and each thing once', () => {
    for (let i = 0; i < 3; i++) {
      const n = sums((d) => void (d.buildings[b].levels[0].rooms[0].poly[0].x -= 0.05))
      expect(n).toBeGreaterThan(0)
      expect(n).toBeLessThan(12)
    }
  })

  it('that leaves the shape of it alone asks for none at all', () => {
    expect(sums((d) => void (d.buildings[b].levels[0].rooms[0].name = 'Another'))).toBe(0)
    expect(sums((d) => void (d.buildings[b].levels[0].openings[0].width += 0.1))).toBe(0)
    expect(sums((d) => void (d.buildings[b].finish = 'render'))).toBe(0)
    expect(sums((d) => void (d.assets[0].name = 'Another'))).toBe(0)
  })

  it('that puts it back as it was asks for none either', () => {
    const at = p.buildings[b].levels[0].rooms[0].poly[0].x
    sums((d) => void (d.buildings[b].levels[0].rooms[0].poly[0].x = at - 0.3))
    expect(sums((d) => void (d.buildings[b].levels[0].rooms[0].poly[0].x = at))).toBe(0)
  })
})

describe('a site', () => {
  it('has what is the same in every house on it worked out for one of them', () => {
    const one = buildDemo()
    const site = structuredClone(one)
    for (let i = 0; i < 5; i++) copyBuilding(site, site.buildings[0].id, { wiring: 'new' })
    // a house that no other test has had
    for (const p of [one, site]) for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) for (const q of r.poly) q.x *= 1.01
    const first = counted(() => wired(migrate(one)))
    expect(first).toBeGreaterThan(5)
    expect(counted(() => wired(migrate(site)))).toBe(0)
  })

  it('has only the ground round the house that is altered cut again', () => {
    const p = migrate(buildDemo())
    const lawn = (x: number) => ({ id: `lawn${x}`, name: 'Lawn', kind: 'lawn' as const, level: 0, pts: [{ x, y: 60 }, { x: x + 8, y: 60 }, { x: x + 8, y: 70 }, { x, y: 70 }] })
    const wide = produce(p, (d) => void (d.ground = [...(d.ground ?? []), ...Array.from({ length: 20 }, (_, i) => lawn(i * 10))]))
    groundPieces(wide)
    const b = p.buildings.findIndex((x) => !x.grounds && x.roof)
    const next = produce(wide, (d) => void (d.buildings[b].levels[0].rooms[0].poly[0].x -= 0.05))
    const n = counted(() => groundPieces(next))
    expect(n).toBeGreaterThan(1)
    expect(n).toBeLessThan(12)
  })
})

describe('what shapes come to', () => {
  const box = (x: number, y: number, w: number, h: number): Region => [[{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]]

  it('is asked for once, and whoever has it may do as they like with it', () => {
    const [a, b] = [box(0, 0, 4, 3), box(2, 1, 5, 6)]
    for (const work of [() => merge([a[0], b[0]]), () => subtract([a], [b]), () => overlap([a], [b]), () => moved([a, b], 0.2)]) {
      const was = structuredClone(work())
      const mine = work()
      for (const reg of mine) for (const ring of reg) ring.reverse().forEach((q) => void (q.x += 1))
      mine.pop()
      expect(counted(() => expect(work()).toEqual(was))).toBe(0)
    }
  })

  it('goes by every figure of them, and by which is taken from which', () => {
    const [a, b] = [box(0, 0, 4, 3), box(2, 1, 5, 6)]
    expect(subtract([a], [b])).not.toEqual(subtract([b], [a]))
    expect(subtract([a], [box(2 + 1e-9, 1, 5, 6)])).not.toEqual(subtract([a], [b]))
    expect(merge([a[0], b[0]])).not.toEqual(overlap([a], [b]))
  })
})
