import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { v } from '../geom/geom'
import { addAttic, settleAttics } from '../model/attic'
import { addLevel, addOpening, addRoom, newProject } from '../model/ops'
import type { Building, Vec2 } from '../model/types'
import { build, shapeOf } from './building'
import type { Paint } from './paint'
import { clipPath, mapped } from './solid'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]

/** Two rooms and a garden, a door between the rooms and one to outside, and a bedroom over them. */
function house() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, box(0, 0, 5, 4), 'living', 'Living room')
  addRoom(p, b.id, g.id, box(5, 0, 8, 4), 'kitchen', 'Kitchen')
  addRoom(p, b.id, g.id, box(0, 4, 8, 9), 'outdoor', 'Garden')
  addOpening(p, b.id, g.id, { kind: 'door', x: 5, y: 2, angle: Math.PI / 2, width: 0.8, height: 2, sill: 0 })
  addOpening(p, b.id, g.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.9, height: 2, sill: 0 })
  addOpening(p, b.id, g.id, { kind: 'window', x: 6.5, y: 0, angle: 0, width: 1.2, height: 1.1, sill: 0.9 })
  const up = b.levels[1] ?? addLevel(p, b.id)!
  addRoom(p, b.id, up.id, box(0, 0, 8, 4), 'bedroom', 'Bedroom')
  return { p, b, g }
}
/** The building again as it is after a change, as the store would hand it on. */
const after = (b: Building, change: (b: Building) => void): Building => {
  const next = structuredClone(b)
  change(next)
  return next
}
/** Something to draw in, with nothing drawn on it: every kind of paint there is asked for. */
const paint = (): Paint => {
  const plain = () => new THREE.MeshLambertMaterial()
  const own = new Map<string | symbol, unknown>()
  const some = (make: (k: string | symbol) => unknown) => new Proxy({}, { get: (_, k) => own.get(k) ?? (own.set(k, make(k)), own.get(k)) })
  const clad = some(plain)
  const planks = { x: plain(), y: plain() }
  const floors = new Map<string, THREE.Material>()
  const floor = (k: string) => floors.get(k) ?? (floors.set(k, plain()), floors.get(k))
  return new Proxy({}, { get: (_, k) => (k === 'clad' ? clad : k === 'planks' ? planks : k === 'floor' ? floor : (own.get(k) ?? (own.set(k, plain()), own.get(k)))) }) as Paint
}
const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = []
  o.traverse((x) => (x as THREE.Mesh).isMesh && out.push(x as THREE.Mesh))
  return out
}

describe('whether a building has to be put up again', () => {
  const { b } = house()
  const same = (change: (b: Building) => void) => shapeOf(after(b, change)) === shapeOf(b)
  it('is not for what things are called, or for where it stands', () => {
    expect(same((x) => (x.name = 'Annexe'))).toBe(true)
    expect(same((x) => (x.levels[0].name = 'Down'))).toBe(true)
    expect(same((x) => (x.levels[0].rooms[0].name = 'Lounge'))).toBe(true)
    expect(same((x) => ((x.origin = v(40, 2)), (x.rotation = 30)))).toBe(true)
  })
  it('is for anything about its shape or what it is finished in', () => {
    expect(same((x) => (x.levels[0].openings[0].x += 0.1))).toBe(false)
    expect(same((x) => (x.levels[0].height = 2.7))).toBe(false)
    expect(same((x) => (x.levels[0].rooms[1].type = 'bathroom'))).toBe(false)
    expect(same((x) => (x.finish = 'stone'))).toBe(false)
    expect(same((x) => (x.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }))).toBe(false)
  })
  it('is for the name of somewhere out of doors, where the name says what is underfoot', () => {
    const garden = (x: Building) => x.levels[0].rooms.find((r) => r.type === 'outdoor')!
    expect(same((x) => (garden(x).name = 'Patio'))).toBe(false)
    expect(same((x) => (garden(x).name = 'Back garden'))).toBe(true)
  })
})

describe('a building as it is drawn', () => {
  it('is a few pieces a storey, however many doors and windows there are in it', () => {
    const { b, g } = house()
    const once = meshes(build(b, paint()).group).length
    const more = after(b, (x) => {
      const l = x.levels.find((y) => y.id === g.id)!
      for (let i = 0; i < 5; i++) l.openings.push({ id: `w${i}`, kind: 'window', x: 0, y: 0.6 + i * 0.7, angle: Math.PI / 2, width: 0.5, height: 1, sill: 0.9 })
    })
    expect(meshes(build(more, paint()).group).length).toBe(once)
    expect(once).toBeLessThan(b.levels.length * 16 + 8)
  })
  it('keeps everything under its roof', () => {
    const { p, b } = house()
    b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
    const attic = addAttic(b)!
    const built = build(settleAttics(p).buildings[0], paint())
    built.group.updateMatrixWorld(true)
    const roof = meshes(built.roof!).filter((m) => m.userData.t === 'roof')
    const sky = new THREE.Raycaster()
    const at = new THREE.Vector3()
    let looked = 0
    for (const m of meshes(built.storeys.find((s) => s.id === attic.id)!.group)) {
      const q = m.geometry.getAttribute('position')
      for (let i = 0; i < q.count; i += 3) {
        at.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld)
        // from a corner of anything in the attic there is roof overhead
        sky.set(at.setY(at.y + 0.001), new THREE.Vector3(0, 1, 0))
        looked++
        expect(sky.intersectObjects(roof, false).length).toBeGreaterThan(0)
      }
    }
    expect(looked).toBeGreaterThan(20)
  })
})

describe('a pattern on a surface', () => {
  const uv = (g: THREE.BufferGeometry) => {
    const [at, to] = [g.getAttribute('position'), g.getAttribute('uv')]
    return Array.from({ length: at.count }, (_, i) => ({ at: new THREE.Vector3().fromBufferAttribute(at, i), u: to.getX(i), v: to.getY(i) }))
  }
  it('is measured in metres, level along a wall and straight up it, from either side', () => {
    for (const turn of [0, Math.PI]) {
      const list = uv(mapped(new THREE.PlaneGeometry(4, 2).rotateY(turn)))
      for (const a of list) for (const b of list) {
        expect(Math.hypot(a.u - b.u, a.v - b.v)).toBeCloseTo(a.at.distanceTo(b.at))
        if (Math.abs(a.at.y - b.at.y) < 1e-6) expect(a.v).toBeCloseTo(b.v)
      }
    }
  })
  it('runs in level courses up the slope of a roof', () => {
    for (const a of uv(mapped(new THREE.PlaneGeometry(4, 2).rotateX(-0.9)))) for (const b of uv(mapped(new THREE.PlaneGeometry(4, 2).rotateX(-0.9)))) if (a.at.y > b.at.y + 0.1) expect(a.v).toBeGreaterThan(b.v)
  })
})

describe('a cable that goes above what is on show', () => {
  it('is cut off there, and picked up again where it comes down', () => {
    const path = [{ x: 0, y: 1, z: 0 }, { x: 0, y: 3, z: 0 }, { x: 4, y: 3, z: 0 }, { x: 4, y: 1, z: 0 }]
    expect(clipPath(path, 2)).toEqual([{ x: 0, y: 1, z: 0 }, { x: 0, y: 2, z: 0 }, undefined, undefined, { x: 4, y: 2, z: 0 }, { x: 4, y: 1, z: 0 }])
    expect(clipPath(path, Infinity)).toBe(path)
  })
})
