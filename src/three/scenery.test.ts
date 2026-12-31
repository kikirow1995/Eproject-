// A site is put up a building at a time, the one being looked at first. However it comes to be there, what stands in the end is the same,
// and what is walked into is there from the start.
import { produce } from 'immer'
import type * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { copyBuilding } from '../model/copying'
import { buildDemo } from '../model/demo'
import { migrate, useStore } from '../model/store'
import type { Project } from '../model/types'
import { Paint } from './paint'
import { canWait, Scenery } from './scenery'
import type { ViewOpts } from './viewer'

beforeAll(() => {
  const pen = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
})
afterAll(() => void vi.unstubAllGlobals())

/** The example house, and three more like it. */
const site = (() => {
  const p = buildDemo()
  for (let i = 0; i < 3; i++) copyBuilding(p, p.buildings[0].id, { wiring: 'new' })
  return migrate(p)
})()
const real = site.buildings.filter((b) => !b.grounds)
const opts = (p: Project, at = p.buildings[0], more: Partial<ViewOpts> = {}): ViewOpts => ({
  mode: '3d', layers: { ...useStore.getState().ui.layers, cables: true, labels: true, allLevels: true, plain: false }, whole: false, hidden: {}, selection: null, highlightCables: [],
  buildingId: at.id, levelId: at.levels[0].id, ghost: false, theme: 'dark', ...more,
})
/** What there is to be seen and tapped, by what it is and how many of each. */
const there = (s: Scenery) => {
  const pieces: Record<string, number> = {}
  s.group.traverse((o) => void ((o as { isMesh?: boolean }).isMesh && (pieces[`${o.userData.t ?? ''}|${o.visible}`] = (pieces[`${o.userData.t ?? ''}|${o.visible}`] ?? 0) + 1)))
  return { pieces, solid: s.solid.length, floors: s.floors.length, ceilings: s.ceilings.length, stairs: s.stairs.length, grips: [...s.grips()].map((g) => `${g.t}:${g.id}`).sort(), walls: s.walls.length }
}
const put = (p: Project, o = opts(p)) => {
  const s = new Scenery(new Paint())
  s.update(p, o, 0)
  return s
}
const buildings = (s: Scenery) => new Set(s.solid.map((m) => m.parent!.parent!.id)).size

describe('a cable in 3D', () => {
  it('stops where the storeys above are cut away, and goes all the way up again once they are not', () => {
    const p = migrate(buildDemo())
    const at = p.buildings.find((b) => b.levels.length > 1)!
    const cut = (o: ViewOpts) => ({ ...o, layers: { ...o.layers, allLevels: false } })
    const s = put(p, opts(p, at))
    const top = () => {
      const y: number[] = []
      for (const [id, r] of (s as unknown as { runs: Map<string, { group: { children: THREE.Mesh[] } }> }).runs)
        if (id === at.id) for (const m of r.group.children) for (let i = 0, q = m.geometry.getAttribute('position'); i < q.count; i++) y.push(q.getY(i))
      return Math.max(...y)
    }
    const whole = top()
    const [low] = at.levels
    s.update(p, cut(opts(p, at)), 0)
    expect(top()).toBeLessThan(low.elevation + low.height + 0.45)
    expect(whole).toBeGreaterThan(low.elevation + low.height + 1)
    s.update(p, opts(p, at), 0)
    expect(top()).toBe(whole)
  })
})

describe('a site in 3D', () => {
  it('has the building that is looked at to see at once, and all of its walls to walk into', () => {
    const at = real[2]
    const s = put(site, opts(site, at))
    expect(s.unfinished).toBe(true)
    expect(buildings(s)).toBe(1)
    expect(s.solid.length).toBeGreaterThan(0)
    const all = put(site, opts(site, at))
    all.finish()
    expect(s.walls).toEqual(all.walls)
    expect(s.barriers.length).toBe(all.barriers.length)
    expect(new Set(s.walls.map((w) => w.levelId)).size).toBeGreaterThan(at.levels.length)
  })

  it('is the same in the end as all of it at once, one building at a time and the nearest first', () => {
    const at = real[2]
    const [s, all] = [put(site, opts(site, at)), put(site, opts(site, at))]
    all.finish()
    let n = 1
    while (s.unfinished) {
      s.more()
      expect(buildings(s)).toBe(++n)
    }
    expect(n).toBe(real.length)
    expect(there(s)).toEqual(there(all))
    s.more()
    expect(there(s)).toEqual(there(all))
    const far = canWait(site, at.id).map((id) => site.buildings.find((b) => b.id === id)!).map((b) => Math.hypot(b.origin.x - at.origin.x, b.origin.y - at.origin.y))
    expect(far).toEqual([...far].sort((a, b) => a - b))
  })

  it('has no cable in a building that is not there yet, and no name until everything is', () => {
    const s = put(site)
    const names = s.names as unknown as { all: Map<string, unknown> }
    const wires = (s as unknown as { runs: Map<string, unknown> }).runs
    const homes = () => [...wires.keys()].filter((id) => id !== 'site').length
    expect(names.all.size).toBe(0)
    expect(homes()).toBeLessThanOrEqual(1)
    s.finish()
    expect(names.all.size).toBeGreaterThanOrEqual(real.length)
    expect(homes()).toBeGreaterThan(1)
  })

  it('goes on as it was to when something is changed, moved, taken away or picked before the last is up', () => {
    const s = put(site)
    const [first, second, third] = canWait(site, site.buildings[0].id)
    const p = produce(site, (d) => {
      d.buildings.find((b) => b.id === first)!.origin.x += 1
      d.buildings.find((b) => b.id === second)!.finish = 'stone'
      d.buildings = d.buildings.filter((b) => b.id !== third)
      d.points = d.points.filter((x) => x.buildingId !== third)
      d.boards = d.boards.filter((x) => x.buildingId !== third)
      d.assets = d.assets.filter((x) => x.buildingId !== third)
    })
    s.update(p, opts(p), 0)
    expect(buildings(s)).toBe(1)
    // the one that is picked is the next to go up
    const o = opts(p, p.buildings.find((b) => b.id === second))
    s.update(p, o, 0)
    const up = () => new Set([...s.grips()].map((g) => p.points.find((x) => x.id === g.id)?.buildingId))
    expect(up().has(second)).toBe(false)
    s.more()
    expect(up().has(second)).toBe(true)
    expect(buildings(s)).toBe(2)
    s.finish()
    const all = put(p, o)
    all.finish()
    expect(there(s)).toEqual(there(all))
    expect(s.group.children[0].children.map((g) => `${g.position.x}|${g.position.z}`).sort()).toEqual(all.group.children[0].children.map((g) => `${g.position.x}|${g.position.z}`).sort())
  })

  it('is all there at once where there is a house and its garage, and when others are put up later on', () => {
    const house = migrate(buildDemo())
    expect(house.buildings.filter((b) => !b.grounds).length).toBeGreaterThan(1)
    expect(put(house).unfinished).toBe(false)
    const s = put(site)
    s.finish()
    const p = produce(site, (d) => void d.buildings.forEach((b) => !b.grounds && (b.finish = 'timber')))
    s.update(p, opts(p), 0)
    expect(s.unfinished).toBe(false)
    expect(buildings(s)).toBe(real.length)
  })
})
