// A conservatory as it is built, what it costs to draw, and what of it can be tapped.
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { levelWalls, rectPoly, toSite, v } from '../geom/geom'
import { mitres } from '../geom/glass'
import { addConservatory, CONSERVATORIES, USUAL, type Conservatory } from '../model/conservatory'
import { addLevel, addOpening, addRoom, newProject } from '../model/ops'
import type { Building } from '../model/types'
import { build } from './building'
import type { Ray } from './grip'
import { frameTone, isFaced } from './glass'
import { Paint } from './paint'
import { partOn, roofGlassOn } from './parts'
import { stepTo, wallsOf, type Walker } from './walk'

beforeAll(() => {
  const pen = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
})
afterAll(() => void vi.unstubAllGlobals())

/** A house 8 m by 6 m of two storeys with a back door and a window, and a conservatory outside that. */
function house(o?: Partial<Conservatory>, turn = 0) {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  addLevel(p, b.id, 'First')
  for (const x of b.levels) addRoom(p, b.id, x.id, rectPoly(v(0, 0), v(8, 6)), 'living')
  addOpening(p, b.id, l.id, { kind: 'door', x: 4, y: 6, angle: 0, width: 0.9, height: 2.05, sill: 0 })
  addOpening(p, b.id, l.id, { kind: 'window', x: 4, y: 0, angle: 0, width: 1.2, height: 1.2, sill: 0.9 })
  b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
  b.rotation = turn
  const r = o && addConservatory(p, { buildingId: b.id, levelId: l.id, at: v(4, 6.2) }, { ...USUAL, ...o })
  if (typeof r === 'string') throw new Error(r)
  return { p, b, l, r: r! }
}
const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = []
  g.traverse((x) => void (x instanceof THREE.Mesh && out.push(x)))
  return out
}
const corners = (list: THREE.Mesh[]) => list.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0)
type P3 = [x: number, up: number, y: number]
const from = (b: Building, a: P3, c: P3): Ray => {
  const [p, q] = [toSite(b, v(a[0], a[2])), toSite(b, v(c[0], c[2]))]
  const L = Math.hypot(q.x - p.x, c[1] - a[1], q.y - p.y)
  return { from: { x: p.x, y: a[1], z: p.y }, way: { x: (q.x - p.x) / L, y: (c[1] - a[1]) / L, z: (q.y - p.y) / L } }
}

describe('walking round one', () => {
  it('is in from the garden by its own doors and on into the house by the old back door, and through no glass', () => {
    for (const { id: style } of CONSERVATORIES)
      for (const doors of ['french', 'sliding', 'bifold', 'single', 'none'] as const) {
        const { p, b, l } = house({ style, doors })
        const walls = b.levels.flatMap((x) => wallsOf(b, x))
        const go = (x: number, from: number, to: number) => {
          let w: Walker = { x, z: from, y: 0, buildingId: b.id, levelId: l.id }
          for (let i = 0; i < 200; i++) w = stepTo(p, w, x, w.z + (to > from ? 0.06 : -0.06), walls) ?? w
          return w.z
        }
        const what = `${style}, ${doors}`
        if (doors === 'none') expect(go(4, 12, 5), what).toBeGreaterThan(9)
        // half of a sliding door stays where it is: in by the other half, which is not straight in front of the back door
        else if (doors === 'sliding') expect([3.4, 4.6].map((x) => go(x, 12, 5) < 6.6).sort(), what).toEqual([false, true])
        else expect(go(4, 12, 5), what).toBeLessThan(5.5)
        expect(go(2.5, 12, 5), what).toBeGreaterThan(8.4)
      }
  })
})

describe('a conservatory in 3D', () => {
  it('is drawn in three goes more than the house was, whichever style it is', () => {
    const plain = meshes(build(house().b, new Paint()).group)
    for (const { id: style } of CONSERVATORIES) {
      const made = meshes(build(house({ style }).b, new Paint()).group)
      expect(made.length - plain.length, style).toBe(3)
      expect(corners(made) - corners(plain), style).toBeLessThan(1600)
      for (const m of made) for (const n of m.geometry.attributes.position.array) expect(Number.isFinite(n)).toBe(true)
    }
  })

  it('has nothing over it but glass: no plaster, and no joists', () => {
    const { b } = house({ style: 'edwardian' })
    const over = (t: string) => {
      const box = new THREE.Box3()
      for (const m of meshes(build(b, new Paint()).group)) if (m.userData.t === t) box.expandByObject(m)
      return box.max.z
    }
    expect(over('ceiling')).toBeLessThan(6.01)
    expect(over('joists')).toBeLessThan(6.2)
    expect(over('glass')).toBeGreaterThan(8.9)
  })

  it('has corners that close: the gutter goes right round, and nothing crosses the doorway', () => {
    const { b, l } = house({ style: 'edwardian' })
    const made = build(b, new Paint()).group
    made.updateMatrixWorld(true)
    const high: THREE.Vector3[] = []
    for (const m of meshes(made)) {
      const at = m.geometry.attributes.position
      if (m.userData.t === 'joinery') for (let i = 0; i < at.count; i++) high.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld))
    }
    // over the tops of its doors, which stand open
    const round = high.filter((q) => q.z > 6.3 && q.y > 2.12)
    const most = (of: (q: THREE.Vector3) => number) => Math.max(...round.map(of))
    expect(most((q) => q.x + q.z)).toBeCloseTo(most((q) => q.x) + most((q) => q.z), 3)
    const door = l.openings.find((o) => o.style === 'french')!
    for (const off of [-0.112, -0.05, 0.05, 0.112]) expect(new THREE.Raycaster(new THREE.Vector3(door.x, 1.9, door.y + off), new THREE.Vector3(0, -1, 0), 0, 1.7).intersectObject(made, true), `${off}`).toEqual([])
  })

  it('has lead only where there is a wall behind that, and not standing up over the roof of a low house', () => {
    /** How high the lead goes on a house of one storey or two, and how high the frame of the glass roof does. */
    const highest = (storeys: number, roof: Building['roof'], style: Conservatory['style']) => {
      const p = newProject('Test')
      const b = p.buildings[0]
      if (storeys > 1) addLevel(p, b.id, 'First')
      for (const x of b.levels) addRoom(p, b.id, x.id, rectPoly(v(0, 0), v(8, 6)), 'living')
      b.roof = roof
      const r = addConservatory(p, { buildingId: b.id, levelId: b.levels[0].id, at: v(4, 6.2) }, { ...USUAL, style, width: 4 })
      if (typeof r === 'string') throw new Error(r)
      const lead = new THREE.Color(0x8b9095)
      const top = { lead: 0, frame: 0 }
      const made = build(b, new Paint()).group
      made.updateMatrixWorld(true)
      for (const m of meshes(made)) {
        const [at, col] = [m.geometry.attributes.position, m.geometry.attributes.color]
        if (m.userData.t !== 'joinery' || !col) continue
        for (let i = 0; i < at.count; i++) {
          const q = new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld)
          if (q.z < 5.9) continue
          const k = Math.abs(col.getX(i) - lead.r) + Math.abs(col.getY(i) - lead.g) + Math.abs(col.getZ(i) - lead.b) < 0.02 ? 'lead' : 'frame'
          top[k] = Math.max(top[k], q.y)
        }
      }
      return top
    }
    const flat = { kind: 'flat', pitch: 0, overhang: 0.15 } as const
    const [low, bare, tall] = [highest(1, flat, 'gable'), highest(1, undefined, 'gable'), highest(2, flat, 'gable')]
    expect(low.frame).toBeCloseTo(tall.frame, 1)
    expect(low.frame).toBeGreaterThan(3)
    // all the way up the wall of a tall one, and no higher than the roof of a low one or the top of its walls
    expect(tall.lead).toBeGreaterThan(tall.frame)
    for (const x of [low, bare]) {
      expect(x.lead).toBeGreaterThan(2.3)
      expect(x.lead).toBeLessThan(2.7)
    }
  })

  it('leaves the wall of the house behind it as it was out of doors', () => {
    const { l } = house({})
    const [w, ...more] = levelWalls(l).filter((x) => x.faced)
    expect(more).toEqual([])
    expect(isFaced(w, v(0, 1))).toBe(true)
    expect(isFaced(w, v(0, -1))).toBe(false)
  })

  it('has white frames, or what they were painted, and takes no notice of a colour that is none', () => {
    const white = frameTone({ glass: true })
    expect(frameTone({ glass: true, colour: '#3a4146' })).not.toEqual(white)
    expect(frameTone({ glass: true, colour: 'url(#x)' })).toEqual(white)
  })
})

describe('the doors of one', () => {
  /** How much of the frames and doors out past the house is as dark as anthracite, from 0 to 1. */
  const dark = (o: Partial<Conservatory>) => {
    let [some, all] = [0, 0]
    const made = build(house(o).b, new Paint()).group
    made.updateMatrixWorld(true)
    for (const m of meshes(made)) {
      const [at, col] = [m.geometry.attributes.position, m.geometry.attributes.color]
      if (m.userData.t !== 'joinery' || !col) continue
      for (let i = 0; i < at.count; i++) {
        if (new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).z < 6.3) continue
        all++
        if (Math.max(col.getX(i), col.getY(i), col.getZ(i)) < 0.2) some++
      }
    }
    expect(all).toBeGreaterThan(500)
    return some / all
  }

  it('are white where the rest of it is, whichever sort they are, and grey where that is grey', () => {
    for (const doors of ['french', 'bifold', 'sliding', 'single'] as const) {
      expect(dark({ doors }), doors).toBeLessThan(0.05)
      expect(dark({ doors, colour: '#383e42' }), doors).toBeGreaterThan(0.7)
    }
  })
})

describe('where two walls meet', () => {
  const wall = (a: [number, number], c: [number, number]) => ({ a: v(...a), b: v(...c), shared: 1, thickness: 0.22 })
  const straight = wall([0, 0], [9, 0])
  it('square, each goes on by half its thickness to close the corner', () => {
    const [w, x] = [wall([0, 0], [0, 4]), wall([0, 4], [5, 4])]
    expect(mitres([w, x], w)).toEqual([1, expect.closeTo(1, 6)])
    expect(mitres([wall([4, 0], [4, 3]), straight], straight)).toEqual([1, 1])
  })
  it('at a slant, by no more than leaves the end of it inside the other', () => {
    const side = wall([4, 0], [5, 1])
    // round the outside of a corner, and up against a wall that goes straight on past it, in one length or in two
    expect(mitres([side, wall([5, 1], [7, 1])], side)[1]).toBeCloseTo(Math.tan(Math.PI / 8), 6)
    expect(mitres([side, straight], side)[0]).toBeCloseTo(Math.tan(Math.PI / 8), 6)
    expect(mitres([side, wall([0, 0], [4, 0]), wall([4, 0], [9, 0])], side)[0]).toBeCloseTo(Math.tan(Math.PI / 8), 6)
    const [h, s] = [0.11, Math.SQRT1_2]
    expect(h * mitres([side, straight], side)[0] * s + h * s).toBeCloseTo(h, 6)
  })
})

describe('tapping one', () => {
  for (const turn of [0, 37])
    it(`means the room, by its glass, and its doors by theirs${turn ? ', on a house that has been turned' : ''}`, () => {
      const { b, l, r } = house({}, turn)
      const at = (a: P3, c: P3) => partOn(b, from(b, a, c), () => true)
      const door = l.openings.find((o) => o.style === 'french')!
      expect(at([2.6, 1.4, 14], [2.6, 1.4, 9])).toMatchObject({ hit: `room:${r.id}`, glass: true, level: l.id })
      // they stand open, so it is by the frame that they are taken hold of from straight in front
      expect(at([3.27, 1, 14], [3.27, 1, 9])?.hit).toBe(`opening:${door.id}`)
      // under the glass is brick, which the view finds for itself
      expect(at([2.6, 0.3, 14], [2.6, 0.3, 9])).toBeUndefined()
      const down = from(b, [4, 9, 7.5], [4, 0, 7.5])
      expect(roofGlassOn(b, down, () => true)?.hit).toBe(`room:${r.id}`)
      expect(roofGlassOn(b, down, () => false)).toBeUndefined()
      expect(roofGlassOn(b, from(b, [4, 12, 3], [4, 0, 3]), () => true)).toBeUndefined()
    })
})
