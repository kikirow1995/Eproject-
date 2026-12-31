// Every sort of door and window is put together in its hole, and one that can be worked goes from shut to open and back by itself, with
// nothing else put up again for it.
import { produce } from 'immer'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { v } from '../geom/geom'
import { asStyle, isGarageDoor, STYLES } from '../model/openstyles'
import { addOpening, addRoom, newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { Opening, OpeningStyle, Project } from '../model/types'
import { build, shapeOf } from './building'
import { isWorked } from './doors'
import { Paint } from './paint'
import { Scenery } from './scenery'
import { wallsOf } from './walk'
import type { ViewOpts } from './viewer'

beforeAll(() => {
  const pen = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
})
afterAll(() => void vi.unstubAllGlobals())

/** A room 6 m by 5 m, with one of a sort in the bottom wall of it: that wall is along y = 5, and out of doors is further down the plan. */
function room(style: OpeningStyle, more: Partial<Opening> = {}) {
  const p = newProject('Doors')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, [v(0, 0), v(6, 0), v(6, 5), v(0, 5)], 'garage')
  const s = STYLES.find((x) => x.id === style)!
  const o = addOpening(p, b.id, l.id, { kind: s.of, x: 3, y: 5, angle: 0, ...asStyle(style, l.height), ...more })!
  return { p, b, l, o }
}
const view = (p: Project): ViewOpts => ({
  mode: 'walk', layers: { ...useStore.getState().ui.layers, plain: false }, whole: false, hidden: {}, selection: null, highlightCables: [],
  buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, ghost: false, theme: 'dark',
})
/** What is made of the frames, the leaves and the glass, as far as it goes each way. */
function drawn(g: THREE.Object3D, what: string[] = ['joinery', 'glass']) {
  const box = new THREE.Box3()
  let corners = 0
  g.updateMatrixWorld(true)
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !what.includes(o.userData.t)) return
    corners += o.geometry.attributes.position.count
    box.expandByObject(o)
  })
  return { box, corners }
}

describe('every sort of door and window', () => {
  let plainOne = 0
  beforeAll(() => void (plainOne = drawn(build(room('panel', { style: undefined }).b, new Paint()).group).corners))
  for (const s of STYLES)
    it(`${s.label.toLowerCase()} is put together, in the hole that it is in`, () => {
      const { b, o } = room(s.id)
      const { box, corners } = drawn(build(b, new Paint()).group)
      expect(corners).toBeGreaterThan(100)
      // no more than a few times what a plain door comes to: there may be thirty of them in a row
      expect(corners).toBeLessThan(plainOne * 6)
      // it is where the opening is, and no wider than that but for its trim and what it runs on
      expect((box.min.x + box.max.x) / 2).toBeCloseTo(3, 0)
      expect(box.max.x - box.min.x).toBeGreaterThan(o.width - 0.01)
      expect(box.max.x - box.min.x).toBeLessThan(o.width + 0.3)
      expect(box.max.y).toBeLessThan(2.45)
      for (const n of [...box.min.toArray(), ...box.max.toArray()]) expect(Number.isFinite(n)).toBe(true)
    })

  it('has nothing of a door that opens a hair off zero turned inside out', () => {
    for (const s of STYLES.filter((x) => x.of === 'door'))
      for (const open of [0, 1e-6, 0.5, 1]) {
        const { box } = drawn(build(room(s.id, { open }).b, new Paint()).group)
        for (const n of [...box.min.toArray(), ...box.max.toArray()]) expect(Number.isFinite(n), `${s.id} at ${open}`).toBe(true)
      }
  })
})

describe('a sectional door in a room that is shorter than it is high', () => {
  /** As deep a room as is wanted, with the door in the wall along y = 5. */
  const short = (deep: number, open: number | undefined) => {
    const { p, b, l } = room('sectional', { open })
    l.rooms[0].poly = [v(0, 5 - deep), v(6, 5 - deep), v(6, 5), v(0, 5)]
    return { p, box: drawn(build(b, new Paint()).group).box }
  }

  it('has its tracks as far as the wall across from it and no further, and stops where they do', () => {
    for (const [deep, open] of [[1, undefined], [1, 1], [1.9, undefined], [1.9, 1], [2.3, 1], [1.9, 0], [6, 1]] as const) {
      const { box } = short(deep, open)
      // the face of the wall across from it, in the plaster
      expect(box.min.z, `${deep} m, ${open}`).toBeGreaterThan(5 - deep + 0.05)
      if (deep < 2) expect(box.min.z, `${deep} m, ${open}`).toBeLessThan(5 - deep + 0.25)
      else if (deep > 5) expect(5 - box.min.z).toBeGreaterThan(2.3)
    }
  })
})

describe('a door that is opened and shut', () => {
  const doors = STYLES.filter((s) => s.of === 'door').map((s) => s.id)
  const put = (p: Project) => {
    const s = new Scenery(new Paint())
    s.update(p, view(p), 0)
    return s
  }
  const leaf = (s: Scenery) => {
    const fabric = s.group.children[0].children[0]
    // what moves is by itself, one group down from the storey
    const own: THREE.Object3D[] = []
    fabric.traverse((g) => void (g instanceof THREE.Group && g.children.some((c) => c instanceof THREE.Group && !c.children.some((x) => x instanceof THREE.Group)) && own.push(g)))
    return drawn(own[own.length - 1]).box
  }
  const set = (p: Project, open: number | undefined) =>
    produce(p, (d) => {
      const o = d.buildings[0].levels[0].openings[0]
      if (open === undefined) delete o.open
      else o.open = open
    })

  it('is the same building to put up, however far open it is, and another once it can be worked', () => {
    const { p } = room('upover', { open: undefined })
    const [plain, shut, half] = [p, set(p, 0), set(p, 0.5)].map((x) => shapeOf(x.buildings[0]))
    expect(shut).toBe(half)
    expect(shut).not.toBe(plain)
    expect(isWorked(p.buildings[0].levels[0].openings[0])).toBe(false)
  })

  for (const style of doors)
    it(`${style} goes from one to the other in its own time, and nothing else is put up again`, () => {
      const { p } = room(style, { open: 0 })
      const s = put(p)
      const house = s.group.children[0].children[0]
      const shut = leaf(s)
      expect(s.turn(0.1)).toBe(false)
      s.update(set(p, 1), view(p), 0)
      // it has not gone anywhere yet, and it is walked through already
      expect(leaf(s)).toEqual(shut)
      expect(s.turn(0.1)).toBe(true)
      const going = leaf(s)
      expect(going).not.toEqual(shut)
      let n = 1
      while (s.turn(0.05)) n++
      expect(n * 0.05).toBeLessThan(2.5)
      const open = leaf(s)
      expect(open).not.toEqual(going)
      expect(s.group.children[0].children[0]).toBe(house)
      // what was put up standing open is just the same
      expect(open).toEqual(leaf(put(set(p, 1))))
      // and back again: turned round half-way, it goes on from where it is
      s.update(set(p, 0), view(p), 0)
      s.turn(0.1)
      s.update(set(p, 1), view(p), 0)
      while (s.turn(0.05));
      expect(leaf(s)).toEqual(open)
      s.update(set(p, 0), view(p), 0)
      while (s.turn(0.05));
      expect(leaf(s)).toEqual(shut)
    })

  it('swings shut from where it has always stood, the first time that it is touched', () => {
    const { p } = room('panel')
    const s = put(p)
    s.update(set(p, 0), view(p), 0)
    // wide open still: well out from the wall
    expect(leaf(s).max.z - leaf(s).min.z).toBeGreaterThan(0.6)
    while (s.turn(0.05));
    expect(leaf(s).max.z - leaf(s).min.z).toBeLessThan(0.25)
    // nothing said of it again, as after Undo: it is as it was at once
    s.update(p, view(p), 0)
    expect(s.turn(0.05)).toBe(false)
  })

  it('stops whoever walks when it is shut, and lets them by as far as it is open', () => {
    const way = (style: OpeningStyle, open: number | undefined) => {
      const { b, l } = room(style, { open })
      const along = wallsOf(b, l).filter((w) => Math.abs(w.a.y - 5) < 1e-6 && Math.abs(w.b.y - 5) < 1e-6)
      return 6 - along.reduce((n, w) => n + Math.abs(w.b.x - w.a.x), 0)
    }
    for (const id of doors) {
      const w = STYLES.find((s) => s.id === id)!.w
      expect(way(id, 0), id).toBeCloseTo(0)
      expect(way(id, 1), id).toBeGreaterThan(id === 'sliding' ? w * 0.45 : w * 0.85)
      expect(way(id, 1), id).toBeLessThanOrEqual(w + 1e-9)
      expect(way(id, undefined), id).toBeCloseTo(way(id, 1))
      if (isGarageDoor({ kind: 'door', style: id }) && id !== 'sidehung') expect(way(id, 0.5), id).toBeCloseTo(0)
    }
  })
})
