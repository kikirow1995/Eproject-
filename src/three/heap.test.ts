import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Heap, formOf, rgb, type Size } from './heap'
import type { Paint } from './paint'
import { Runs, sameRun, type Run } from './runs'

const cube = () => formOf(new THREE.BoxGeometry(1, 1, 1))
const paint = new THREE.MeshBasicMaterial()
const here = { x: 0, y: 0, z: 0, turn: 0 }
const box = (m: THREE.Mesh) => new THREE.Box3().setFromBufferAttribute(m.geometry.getAttribute('position') as THREE.BufferAttribute)
const nums = (b: THREE.Box3) => [...b.min.toArray(), ...b.max.toArray()].map((x) => Math.round(x * 1000) / 1000)

describe('many shapes in one', () => {
  it('has each where it was put, turned the way it was told', () => {
    const h = new Heap()
    h.add(formOf(new THREE.BoxGeometry(2, 1, 0.5)), { x: 5, y: 1, z: 0, turn: Math.PI / 2 }, rgb('#ff0000'))
    expect(nums(box(h.made(paint)!))).toEqual([4.75, 0.5, -1, 5.25, 1.5, 1])
  })
  it('is one mesh for all of them, and nothing at all for none', () => {
    const h = new Heap()
    expect(h.empty).toBe(true)
    expect(h.made(paint)).toBeUndefined()
    for (let i = 0; i < 400; i++) h.add(cube(), { ...here, x: i * 2 }, rgb('#00ff00'))
    const m = h.made(paint)!
    expect(m.geometry.getAttribute('position').count).toBe(400 * 24)
    expect(m.geometry.index!.count).toBe(400 * 36)
    expect(Math.max(...(m.geometry.index!.array as Uint16Array))).toBe(400 * 24 - 1)
  })
  it('makes a block the same as three.js would, looking outwards on every side', () => {
    const h = new Heap()
    h.block(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(3, 0, 0), 0, 0, 0, 2, 1, 0.5, rgb('#ffffff'))
    const m = h.made(paint)!
    expect(nums(box(m))).toEqual([3, 0, -2, 3.5, 1, 0])
    const [at, way, ix] = [m.geometry.getAttribute('position'), m.geometry.getAttribute('normal'), m.geometry.index!]
    const mid = new THREE.Vector3(3.25, 0.5, -1)
    for (let i = 0; i < ix.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, ix.getX(i + k)))
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      expect(n.dot(a.clone().sub(mid))).toBeGreaterThan(0)
      expect(n.dot(new THREE.Vector3().fromBufferAttribute(way, ix.getX(i)))).toBeCloseTo(1)
    }
  })
  it('leaves out a block with no thickness', () => {
    const h = new Heap()
    h.block(new THREE.Matrix4(), 0, 0, 0, 1, 0, 1, rgb('#ffffff'))
    expect(h.empty).toBe(true)
  })
  it('runs a bar from one place to the other, and no bar for no distance', () => {
    const h = new Heap()
    h.bar({ x: 0, y: 0, z: 0 }, { x: 0, y: 3, z: 0 }, 0.01, rgb('#ffffff'))
    h.bar({ x: 0, y: 0, z: 0 }, { x: 0, y: 0.001, z: 0 }, 0.01, rgb('#ffffff'))
    const m = h.made(paint)!
    expect(m.geometry.getAttribute('position').count).toBe(12)
    const [, y0, , , y1] = nums(box(m))
    expect(y0).toBeCloseTo(-0.005)
    expect(y1).toBeCloseTo(3.005)
  })
  it('can have one of them changed by itself afterwards, with only that sent on', () => {
    const h = new Heap()
    h.add(cube(), here, rgb('#000000'))
    const lamp = h.add(cube(), { ...here, x: 3 }, rgb('#000000'))
    const m = h.made(paint)!
    const tone = m.geometry.getAttribute('color') as THREE.BufferAttribute
    h.paint(lamp, rgb('#ffffff'), [1, 1, 1])
    expect(tone.getX(0)).toBe(0)
    expect(tone.getX(24)).toBe(1)
    expect(tone.updateRanges).toEqual([{ start: 96, count: 96 }])
    expect((m.geometry.getAttribute('glow') as THREE.BufferAttribute).getX(24)).toBeCloseTo(0.5, 1)
    h.set(lamp, cube(), { ...here, x: 9 })
    expect(nums(box(m))).toEqual([-0.5, -0.5, -0.5, 9.5, 0.5, 0.5])
  })
  it('comes out the same however big it was said that it would be, with no more in it than was put there', () => {
    const put = (like?: Size) => {
      const h = new Heap(like)
      for (let i = 0; i < 40; i++) {
        h.add(cube(), { ...here, x: i, turn: i }, rgb('#336699'), [1.5, 0.5, 0])
        h.bar({ x: i, y: 0, z: 0 }, { x: i, y: 2, z: 1 }, 0.02, rgb('#cc0000'), rgb('#cc0000', 0.5), 0.3)
      }
      return h
    }
    const all = (h: Heap) => {
      const g = h.made(paint)!.geometry
      return [...['position', 'normal', 'color', 'glow'].map((k) => [...g.getAttribute(k).array]), [...g.index!.array]]
    }
    const { corners, ix } = put().size
    expect([corners, ix]).toEqual([40 * 36, 40 * 72])
    const was = all(put())
    expect(was.map((x) => x.length)).toEqual([corners * 3, corners * 4, corners * 4, corners * 4, ix])
    for (const k of [0, 0.9, 1, 3]) expect(all(put({ corners: corners * k, ix: ix * k }))).toEqual(was)
  })
})

describe('a run of cable', () => {
  it('goes from each place to the next, with nothing across a gap, and has a bead on an end that is loose', () => {
    const own = { things: paint, ghost: paint } as unknown as Paint
    const [a, b, c, d] = [0, 1, 2, 3].map((x) => ({ x, y: 0, z: 0 }))
    const bars = (...paths: (Run['path'] | [Run['path'], 'loose'])[]) => {
      const loose = (q: (typeof paths)[number]): q is [Run['path'], 'loose'] => q[1] === 'loose'
      const m = new Runs(paths.map((q) => ({ path: loose(q) ? q[0] : q, r: 0.01, colour: '#f00', through: 0.4, bead: loose(q) })), own).group.children[0] as THREE.Mesh | undefined
      return m ? m.geometry.getAttribute('position').count / 12 : 0
    }
    expect(bars([a, b, c, d])).toBe(3)
    expect(bars([a, b, undefined, c, d])).toBe(2)
    expect(bars([a, b], [], [c, d])).toBe(2)
    expect(bars([[a, b], 'loose'])).toBe(4)
    expect(bars([], [a], [a, undefined, b], [a, a])).toBe(0)
    expect(bars()).toBe(0)
  })
  const run = (o: Partial<Run> = {}): Run => ({ path: [{ x: 0, y: 0, z: 0 }, undefined, { x: 1, y: 0, z: 0 }], r: 0.01, colour: '#f00', through: 0.4, ...o })
  it('is the same run as long as it goes the same way and looks the same', () => {
    expect(sameRun(run(), run())).toBe(true)
    expect(sameRun(run(), run({ colour: '#0f0' }))).toBe(false)
    expect(sameRun(run(), run({ r: 0.02 }))).toBe(false)
    expect(sameRun(run(), run({ bead: true }))).toBe(false)
    expect(sameRun(run(), run({ path: [{ x: 0, y: 0, z: 0 }, { x: 0.5, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }] }))).toBe(false)
    expect(sameRun(run(), run({ path: [{ x: 0, y: 0, z: 0 }, undefined, { x: 1, y: 0.2, z: 0 }] }))).toBe(false)
  })
})
