import { freeze, produce } from 'immer'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { v } from '../geom/geom'
import { addAsset, addPoint, addRoom, newProject } from '../model/ops'
import type { Point, Vec2 } from '../model/types'
import { asDrawn, frontOf } from '../model/stand'
import { Fitted } from './fitted'
import type { Paint } from './paint'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
const paint = { things: new THREE.MeshBasicMaterial() } as unknown as Paint

function room() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, box(0, 0, 6, 5), 'kitchen')
  const at = (x: number, y: number, angle = 0, h = 0) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  const fit = (points: Point[], plain = false) => new Fitted({ p, b, l, points, boards: [], assets: p.assets, wishes: p.wishes ?? [], colourOf: () => '#ff0000', ways: new Map(), plain }, paint)
  return { p, b, l, at, fit }
}

describe('which way round something stands', () => {
  const front = (x: number, y: number, w: number, d: number, angle = 0) => {
    const { l } = room()
    const look = angle + Math.PI / 2 - frontOf(l, { x, y, w, d, angle })
    return [Math.round(Math.cos(look)), Math.round(Math.sin(look))].map((q) => q + 0)
  }
  it('is with its back to the wall it stands against', () => {
    // against the wall at the top of the plan, and at the foot of it
    expect(front(3, 0.35, 0.9, 0.5)).toEqual([0, 1])
    expect(front(3, 4.65, 0.9, 0.5)).toEqual([0, -1])
    // one drawn turned, against a side
    expect(front(0.35, 2.5, 0.9, 0.5, Math.PI / 2)).toEqual([1, 0])
    expect(front(5.65, 2.5, 0.9, 0.5, Math.PI / 2)).toEqual([-1, 0])
  })
  it('may be any of four ways for one as deep as it is wide', () => {
    expect(front(0.4, 2.5, 0.6, 0.6)).toEqual([1, 0])
    expect(front(5.6, 2.5, 0.6, 0.6)).toEqual([-1, 0])
  })
  it('is found afresh in a saved job once it has been moved, or a wall has', () => {
    const l = freeze(room().l, true)
    const a = freeze({ x: 3, y: 0.35, w: 0.9, d: 0.5, angle: 0 })
    const back = frontOf(l, a)
    expect(frontOf(l, a)).toBe(back)
    expect(frontOf(l, produce(a, (x) => void (x.y = 4.65)))).not.toBe(back)
    // the wall it stood against has gone further off, and another has come up in front of where it was
    const other = produce(l, (x) => void (x.rooms[0].poly = box(0, -4, 6, 0.7)))
    expect(frontOf(other, a)).not.toBe(back)
    expect(frontOf(l, a)).toBe(back)
  })
  it('is written down as it is drawn, and goes by that from then on', () => {
    const { p, l, at } = room()
    // a tall thin one against the left-hand wall, drawn before anybody said which way it looks
    const a = addAsset(p, at(0.4, 2.5), 'Rack', 'it', { w: 0.62, d: 0.6, ht: 1.8 })
    const now = asDrawn(l, a)
    expect([Math.round(-Math.sin(now.angle)), Math.round(Math.cos(now.angle)), now.w, now.d]).toEqual([1, 0, 0.6, 0.62])
    expect(asDrawn(l, now)).toBe(now)
    const turned = { ...now, angle: 0 }
    expect(asDrawn(l, turned)).toBe(turned)
  })
})

describe('what is on a storey', () => {
  it('is the same whatever was there before it', () => {
    const { p, b, l, at, fit } = room()
    const points = [addPoint(p, 'socket2', at(2, 0, Math.PI / 2, 0.45)), addPoint(p, 'switch2', at(0, 2, 0, 1.2)), addPoint(p, 'light', at(3, 2.5, 0, 2.4))]
    addAsset(p, at(3, 0.35), 'Washing machine', 'appliance', { w: 0.6, d: 0.6, ht: 0.85 })
    const of = { p, b, l, points, boards: [], assets: p.assets, wishes: [], colourOf: () => '#ff0000', ways: new Map(), plain: false }
    const all = (f: Fitted) => ['position', 'normal', 'color', 'glow'].map((k) => [...(f.group.children[0] as THREE.Mesh).geometry.getAttribute(k).array])
    const own = all(new Fitted(of, paint))
    // more than there is now, just as much, less, and nothing at all
    for (const was of [fit([...points, ...points]), fit(points), fit(points.slice(0, 1)), new Fitted({ ...of, points: [], assets: [] }, paint)]) expect(all(new Fitted(of, paint, was))).toEqual(own)
  })
  it('is one piece, with something to tap for each thing on it', () => {
    const { p, at, fit } = room()
    const points = [addPoint(p, 'socket2', at(2, 0, Math.PI / 2, 0.45)), addPoint(p, 'switch2', at(0, 2, 0, 1.2)), addPoint(p, 'light', at(3, 2.5, 0, 2.4))]
    addAsset(p, at(3, 0.35), 'Washing machine', 'appliance', { w: 0.6, d: 0.6, ht: 0.85 })
    const f = fit(points)
    let meshes = 0
    f.group.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes++))
    expect(meshes).toBe(1)
    expect(f.grips.map((g) => g.t).sort()).toEqual(['asset', 'point', 'point', 'point'])
    expect([...f.lamps.keys()]).toEqual([points[2].id])
    // a socket is on the face of its wall, looking into the room
    const socket = f.grips.find((g) => g.id === points[0].id)!
    expect(socket.front!.z).toBeCloseTo(1)
    expect(socket.at.z).toBeGreaterThan(0.04)
    expect(socket.at.y).toBeCloseTo(0.45, 1)
  })
  it('lights a lamp and presses the rocker of its own gang, and puts them back', () => {
    const { p, at, fit } = room()
    const [sw, lamp] = [addPoint(p, 'switch2', at(0, 2, 0, 1.2)), addPoint(p, 'light', at(3, 2.5, 0, 2.4))]
    const f = fit([sw, lamp])
    const mesh = f.group.children[0] as THREE.Mesh
    const all = (k: string) => [...(mesh.geometry.getAttribute(k).array as Uint8Array)]
    const [was, glow] = [all('position'), all('glow')]
    f.work({ lit: new Set(), pressed: new Set() })
    expect(all('glow')).not.toEqual(glow)
    expect(all('position')).toEqual(was)
    f.work({ lit: new Set([lamp.id]), pressed: new Set([`${sw.id}:1`]) })
    const one = all('position')
    expect(one).not.toEqual(was)
    f.work({ lit: new Set([lamp.id]), pressed: new Set([`${sw.id}:0`]) })
    expect(all('position')).not.toEqual(one)
    f.work()
    expect(all('position')).toEqual(was)
    expect(all('glow')).toEqual(glow)
  })
  it('has nothing in the colour of a circuit when it is as it will look', () => {
    const { p, at, fit } = room()
    const points = [addPoint(p, 'socket2', at(2, 0, Math.PI / 2, 0.45))]
    const red = (f: Fitted) => {
      const c = (f.group.children[0] as THREE.Mesh).geometry.getAttribute('color')
      return Array.from({ length: c.count }, (_, i) => i).filter((i) => c.getX(i) > 0.99 && c.getY(i) < 0.01).length
    }
    expect(red(fit(points))).toBeGreaterThan(0)
    expect(red(fit(points, true))).toBe(0)
  })
})
