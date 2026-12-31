import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { headAt } from '../geom/attic'
import { v } from '../geom/geom'
import { addAttic, settleAttics } from '../model/attic'
import { addLevel, addOpening, addRoom, newProject } from '../model/ops'
import { ensureGrounds } from '../model/site'
import type { Building, Room, Vec2 } from '../model/types'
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
  const facings = new Map<string, THREE.Material>()
  const clad = (k: string) => facings.get(k) ?? (facings.set(k, plain()), facings.get(k))
  const planks = { x: plain(), y: plain() }
  const floors = new Map<string, THREE.Material>()
  const floor = (k: string) => floors.get(k) ?? (floors.set(k, plain()), floors.get(k))
  const cover = (s: { id: string }, use: string) => clad(`${use}|${s.id}`)
  return new Proxy({}, { get: (_, k) => (k === 'clad' ? clad : k === 'cover' ? cover : k === 'planks' ? planks : k === 'floor' ? floor : (own.get(k) ?? (own.set(k, plain()), own.get(k)))) }) as Paint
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
  it('is for what a room, a wall or a door is made of, though the make of a thing that stands in it is no matter', () => {
    const wall = (more: object) => (x: Building) => (x.levels[0].walls = [{ id: 'w', a: v(0, 1), b: v(1, 1), ...more }])
    expect(shapeOf(after(b, wall({ make: { glass: true } })))).not.toBe(shapeOf(after(b, wall({}))))
    expect(shapeOf(after(b, wall({ make: { glass: true, dwarf: 0.6 } })))).not.toBe(shapeOf(after(b, wall({ make: { glass: true } }))))
    for (const more of [{ make: { glass: true } }, { floor: 'carpet' }, { walls: 'plaster' }, { ceiling: 'plaster' }] as Partial<Room>[]) expect(same((x) => Object.assign(x.levels[0].rooms[0], more)), JSON.stringify(more)).toBe(false)
    expect(same((x) => (x.levels[0].openings[0].style = 'stable'))).toBe(false)
    expect(same((x) => (x.clad = 'brick-red'))).toBe(false)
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
  it('goes no higher than its storey round a window or a door that goes right up to the ceiling', () => {
    const { b, g } = house()
    const one = after(b, (x) => {
      const l = x.levels.find((y) => y.id === g.id)!
      for (const o of l.openings) Object.assign(o, { sill: 0, height: l.height })
    })
    const highest = (x: Building) => {
      const own = paint()
      const { group, storeys } = build(x, own)
      group.updateMatrixWorld(true)
      const joinery = meshes(storeys.find((y) => y.id === g.id)!.group).filter((m) => m.material === own.joinery)
      return Math.max(...joinery.map((m) => new THREE.Box3().setFromObject(m).max.y))
    }
    const h = b.levels.find((y) => y.id === g.id)!.height
    // the brick over a door goes a little higher than the door does
    expect(highest(b)).toBeCloseTo(2.15)
    expect(highest(one)).toBeCloseTo(h)
  })
  it('asks for no facing and no roof but its own, and for none where there is nothing to put it on', () => {
    const asked = (b: Building) => {
      const own = paint()
      const out: string[] = []
      build(b, new Proxy(own, { get: (t, k) => (k === 'clad' ? (kind: string) => (out.push(kind), own.wall) : (k === 'roof' || k === 'sheeting' ? out.push(k) : 0, t[k as keyof Paint])) }))
      return [...new Set(out)]
    }
    const { p, b } = house()
    expect(asked(b)).toEqual(['brick'])
    b.finish = 'metal'
    b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
    expect(asked(b)).toEqual(['metal', 'sheeting'])
    expect(asked(after(b, (x) => (x.finish = 'stone')))).toEqual(['stone', 'roof'])
    expect(asked(ensureGrounds(p))).toEqual([])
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

describe('a room built inside another', () => {
  it('has a floor and a ceiling of its own, and nothing is laid twice', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, box(0, 0, 8, 6), 'garage', 'Barn')
    addRoom(p, b.id, g.id, box(3, 2, 5, 4), 'bathroom', 'WC')
    addRoom(p, b.id, addLevel(p, b.id)!.id, box(0, 0, 8, 6), 'bedroom', 'Loft')
    const { group } = build(b, paint())
    group.updateMatrixWorld(true)
    const laid = meshes(group).filter((m) => ['floor', 'ceiling'].includes(m.userData.t))
    for (const m of laid) (m.material as THREE.Material).side = THREE.DoubleSide
    const ray = new THREE.Raycaster()
    const kinds = [[4.21, 2.87], [1.13, 0.91], [7.09, 5.23], [3.57, 5.11], [2.51, 3.17]].map(([x, z]) => {
      ray.set(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0, -1, 0))
      const down = ray.intersectObjects(laid, false)
      ray.set(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0, 1, 0))
      const up = ray.intersectObjects(laid, false).filter((h) => h.point.y < 2.5)
      expect([down.length, up.length], `at ${x},${z}`).toEqual([1, 1])
      return down[0].object
    })
    // tiles in the one, and concrete all round it
    expect(kinds.slice(1).every((k) => k === kinds[1] && k !== kinds[0])).toBe(true)
  })
})

describe('every wall on the plan', () => {
  /** What is met looking at a wall square on from a little way off it: nothing, plaster, or what the outside is faced with. */
  const looker = (b: Building) => {
    const brick = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    const own = paint()
    const { group, storeys } = build(b, new Proxy(own, { get: (t, k) => (k === 'clad' ? () => brick : t[k as keyof Paint]) }))
    group.updateMatrixWorld(true)
    const all = (id?: string) => (id ? meshes(storeys.find((s) => s.id === id)!.group) : meshes(group)).filter((m) => m.userData.t === 'wall')
    const ray = new THREE.Raycaster()
    return (x: number, y: number, z: number, way: [number, number], id?: string) => {
      ray.set(new THREE.Vector3(x, y, z), new THREE.Vector3(way[0], 0, way[1]))
      ray.far = 0.4
      const h = ray.intersectObjects(all(id), false)[0]
      return !h ? 'nothing' : (h.object as THREE.Mesh).material === brick ? 'brick' : 'plaster'
    }
  }

  it('is faced on the outside for all of its length, whatever is built near a part of it', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, box(0, 0, 8, 4), 'living', 'Living room')
    addRoom(p, b.id, g.id, box(0, 0, 2, 1.5), 'store', 'Cupboard')
    addRoom(p, b.id, g.id, box(3, 4.2, 5, 6), 'store', 'Shed')
    const see = looker(b)
    for (const x of [0.5, 1.7, 2.5, 6]) expect(see(x, 1.2, -0.3, [0, 1]), `top at ${x}`).toBe('brick')
    for (const x of [0.5, 2.5, 5.4, 7]) expect(see(x, 1.2, 4.3, [0, -1]), `bottom at ${x}`).toBe('brick')
    for (const z of [0.5, 1.2, 2, 3.5]) expect(see(-0.3, 1.2, z, [1, 0]), `left at ${z}`).toBe('brick')
    expect(see(1, 1.2, 1.8, [0, -1])).toBe('plaster')
  })

  it('is there in the attic of an extension, on past the corner of the house it is built against', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, box(0, 0, 8, 6), 'living')
    // it sticks out beyond the back of the house, along the side of it
    addRoom(p, b.id, g.id, box(8, 2, 14, 12), 'garage', 'Garage')
    addRoom(p, b.id, addLevel(p, b.id)!.id, box(0, 0, 8, 6), 'bedroom')
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    b.roofParts = [{ levelId: g.id, at: v(11, 7), roof: { kind: 'mono', pitch: 30, overhang: 0.3, turn: 1 } }]
    const done = settleAttics(p).buildings[0]
    const side = done.levels.find((l) => l.attic?.over)!
    expect(side).toBeDefined()
    const see = looker(done)
    const y = side.elevation + 0.3
    for (const z of [2.5, 4, 5.5, 6.5, 8, 10, 11.5]) if (headAt(done, side, v(8.1, z)) > 0.7) expect(see(8.35, y, z, [-1, 0]), `at ${z}`).not.toBe('nothing')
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
