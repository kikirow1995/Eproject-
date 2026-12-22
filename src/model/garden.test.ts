import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { drape, roadArea } from '../three/garden'
import { polyArea } from '../geom/geom'
import { placeAuto } from './auto'
import { addGround, groundPieces } from './ground'
import { addBoard, addOpening, addRoom, newProject } from './ops'
import { addRoad, ensureGrounds } from './site'
import type { Placed, Project } from './types'

function house(kind: Project['kind']) {
  const p = newProject('Test')
  p.kind = kind
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 4)), 'bathroom')
  const at = (x: number, y: number, h: number, angle = 0): Placed => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  addBoard(p, at(0, 1, 1.6))
  const g = ensureGrounds(p)
  const out = (x: number, y: number): Placed => ({ buildingId: g.id, levelId: g.levels[0].id, x, y, h: 0.3, angle: 0 })
  return { p, b, l, at, out }
}
const put = (p: Project, kind: string, at: Placed) => {
  const { pointId } = placeAuto(p, kind, at)
  return p.points.find((x) => x.id === pointId)!
}
const circuitOf = (p: Project, id: string) => p.circuits.find((c) => c.id === p.points.find((x) => x.id === id)!.circuitId)!

describe('lights in a garden', () => {
  it('all go on the one garden lighting circuit of a house, whatever is put in first', () => {
    for (const kinds of [['spike-light', 'bollard-light', 'lamp-post'], ['bollard-light', 'spike-light', 'post-lantern']]) {
      const { p, out } = house('house')
      const pts = kinds.map((k, i) => put(p, k, out(8 + i * 2, 8)))
      expect(new Set(pts.map((x) => x.circuitId)).size).toBe(1)
      expect(circuitOf(p, pts[0].id).name).toBe('Garden lighting')
      // and each is wired
      for (const x of pts) expect(p.cables.some((k) => k.a.id === x.id || k.b.id === x.id), x.kind).toBe(true)
    }
  })

  it('stay apart from the lights indoors, and a site keeps its street lighting to itself', () => {
    const { p, at, out } = house('house')
    const indoors = put(p, 'light', at(2, 2, 2.4))
    const bollard = put(p, 'bollard-light', out(8, 8))
    expect(bollard.circuitId).not.toBe(indoors.circuitId)
    const s = house('site')
    const spike = put(s.p, 'spike-light', s.out(8, 8))
    const post = put(s.p, 'lamp-post', s.out(12, 8))
    expect(post.circuitId).not.toBe(spike.circuitId)
    expect(circuitOf(s.p, post.id).name).toMatch(/^Site lighting/)
  })
})

describe('a fan and its isolator', () => {
  it('are wired light to isolator to fan, whichever is put in first', () => {
    for (const order of [['light', 'fan-isolator', 'extractor'], ['light', 'extractor', 'fan-isolator'], ['extractor', 'fan-isolator', 'light']]) {
      const { p, b, l, at } = house('house')
      addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 4, angle: 0, width: 0.8, height: 2, sill: 0 })
      const spot: Record<string, Placed> = { light: at(2, 2, 2.4), 'fan-isolator': at(4, 1, 2.1, Math.PI), extractor: at(4, 2, 2.2, Math.PI) }
      const id: Record<string, string> = {}
      for (const k of order) id[k] = placeAuto(p, k, spot[k]).pointId
      placeAuto(p, 'switch1', at(3, 4, 1.2, -Math.PI / 2))
      const joined = (x: string, y: string) => p.cables.some((k) => (k.a.id === id[x] && k.b.id === id[y]) || (k.a.id === id[y] && k.b.id === id[x]))
      expect([joined('light', 'fan-isolator'), joined('fan-isolator', 'extractor'), joined('light', 'extractor')], order.join()).toEqual([true, true, false])
    }
  })
})

describe('roads over raised ground', () => {
  it('go up and down with it, and leave nothing out', () => {
    const p = newProject('Test')
    const road = addRoad(p, 'road', [v(0, 0), v(20, 0)])
    expect(drape(roadArea(road), groundPieces(p).pieces)).toBeNull()
    addGround(p, 'lawn', rectPoly(v(5, -10), v(10, 10)), { level: 0.6 })
    addGround(p, 'lawn', rectPoly(v(10, -10), v(15, 10)), { level: 0.6, to: 0, dir: 1 })
    const parts = drape(roadArea(road), groundPieces(p).pieces)!
    const area = (r: { patch: { x: number; y: number }[][] }[]) => r.reduce((n, d) => n + Math.abs(polyArea(d.patch[0])), 0)
    expect(area(parts)).toBeCloseTo(area(roadArea(road).map((patch) => ({ patch }))), 1)
    const heightAt = (x: number) => {
      const d = parts.find((q) => q.patch[0].some((c) => c.x <= x + 1e-6) && q.patch[0].some((c) => c.x >= x - 1e-6))!
      return d.height(v(x, 0))
    }
    expect(heightAt(2)).toBe(0)
    expect(heightAt(7)).toBeCloseTo(0.6)
    expect(heightAt(12.5)).toBeCloseTo(0.3)
    expect(heightAt(18)).toBe(0)
  })
})
