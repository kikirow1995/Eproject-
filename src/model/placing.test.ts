import { beforeEach, describe, expect, it, vi } from 'vitest'
import { faceAt } from './faces'
import { rectPoly, v } from '../geom/geom'
import { addBoard, addOpening, addPoint, addRoom, newProject } from './ops'
import { finishCable, nudge, placeAsset, placeItem } from './placing'
import { useStore } from './store'
import type { Project, Selection } from './types'

const S = () => useStore.getState()
const N = Math.PI / 2
const base = S().ui

/** A room 5 × 4 m with a door in the middle of its top wall. */
function open(more: (p: Project, at: { buildingId: string; levelId: string }) => void = () => {}) {
  const p = newProject('Placing')
  const b = p.buildings[0]
  const at = { buildingId: b.id, levelId: b.levels[0].id }
  addRoom(p, b.id, at.levelId, rectPoly(v(0, 0), v(5, 4)), 'living', 'Living room')
  addOpening(p, b.id, at.levelId, { kind: 'door', x: 2.5, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })
  addBoard(p, { ...at, x: 5, y: 2, h: 1.6, angle: Math.PI }, { id: 'cu' })
  addPoint(p, 'socket2', { ...at, x: 1, y: 0, h: 0.45, angle: N }, undefined, undefined, { id: 'socket' })
  addPoint(p, 'downlight', { ...at, x: 2, y: 2, h: 2.4, angle: 0 }, undefined, undefined, { id: 'light' })
  more(p, at)
  useStore.setState({ project: p, past: [], future: [], own: null, coalesceKey: undefined, said: undefined, ui: { ...base, ...at } })
  return { p, b, at }
}
const point = (id: string) => S().project!.points.find((x) => x.id === id)!
const pick = (sel: Selection) => S().select(sel)
const socket = { t: 'point', id: 'socket' } as const

describe('moving a thing with the arrow keys', () => {
  beforeEach(() => void vi.useFakeTimers())

  it('takes something on a wall along it, and not off it', () => {
    open()
    pick(socket)
    expect(nudge(1, 0, 0.05)).toBe(true)
    expect(point('socket')).toMatchObject({ x: 1.05, y: 0 })
    nudge(0, 1, 0.05)
    expect(point('socket')).toMatchObject({ x: 1.05, y: 0 })
  })

  it('goes on over a doorway to the other side of it, and stops at the corner', () => {
    open((p) => void (p.points.find((x) => x.id === 'socket')!.x = 2.1))
    pick(socket)
    nudge(1, 0, 0.05)
    expect(point('socket').x).toBeGreaterThanOrEqual(2.9)
    expect(point('socket').x).toBeLessThan(3)
    for (let i = 0; i < 60; i++) nudge(1, 0, 0.05)
    expect(point('socket').x).toBeCloseTo(5)
  })

  it('takes a light any way, and what is said of it goes with it', () => {
    open((p, at) => p.observations.push({ id: 'o', code: 'C3', text: 'Cracked', where: '', ...at, x: 2.4, y: 2, on: { t: 'point', id: 'light' } } as never))
    pick({ t: 'point', id: 'light' })
    nudge(0, 1, 0.05)
    nudge(-1, 0, 0.01)
    expect(point('light')).toMatchObject({ x: 1.99, y: 2.05, h: 2.4 })
    const o = S().project!.observations[0]
    expect(o.x).toBeCloseTo(2.39)
    expect(o.y).toBeCloseTo(2.05)
  })

  it('is one step of Undo for each go at it', () => {
    open()
    pick(socket)
    for (let i = 0; i < 5; i++) nudge(1, 0, 0.05)
    expect(point('socket').x).toBeCloseTo(1.25)
    vi.advanceTimersByTime(3000)
    nudge(1, 0, 0.05)
    S().undo()
    expect(point('socket').x).toBeCloseTo(1.25)
    S().undo()
    expect(point('socket').x).toBeCloseTo(1)
  })

  it('goes across the screen in a building that stands at an angle', () => {
    const { b } = open()
    const turned = structuredClone(S().project!)
    turned.buildings.find((x) => x.id === b.id)!.rotation = 90
    useStore.setState({ project: turned })
    pick({ t: 'point', id: 'light' })
    nudge(1, 0, 0.05)
    // a quarter turn to the right: across the screen is up its own plan
    expect(point('light')).toMatchObject({ x: 2, y: 1.95 })
  })

  it('goes up and down where the wall is being looked at', () => {
    const { p } = open()
    const l = p.buildings[0].levels[0]
    S().setUi({ face: 'wall', elev: faceAt(l, v(1, 0.1)) })
    pick(socket)
    nudge(0, -1, 0.05)
    nudge(1, 0, 0.05)
    expect(point('socket')).toMatchObject({ h: 0.5, x: 1.05, y: 0 })
    for (let i = 0; i < 20; i++) nudge(0, 1, 0.05)
    expect(point('socket').h).toBeCloseTo(0.05)
    // the light is not on this wall
    pick({ t: 'point', id: 'light' })
    expect(nudge(0, 1, 0.05)).toBe(false)
  })
})

describe('what is said when something is put in', () => {
  it('leads on to the details of an asset', () => {
    const { at } = open()
    placeAsset('other', { ...at, x: 1, y: 1, h: 0, angle: 0 })
    const { id } = S().project!.assets[0]
    expect(S().said?.more?.label).toBe('Add its details')
    S().said!.more!.run()
    expect(S().ui.selection).toEqual({ t: 'asset', id })
  })

  it('makes no second boiler of an asset put down on the one that is drawn', () => {
    const { at } = open((p, on) => void addPoint(p, 'boiler', { ...on, x: 4, y: 0, h: 1.4, angle: N }, undefined, undefined, { id: 'boiler' }))
    placeAsset('boiler', { ...at, x: 4.1, y: 0.3, h: 0, angle: 0 })
    expect(S().project!.assets.map((a) => [a.pointId, a.x, a.name])).toEqual([['boiler', 4, 'Boiler']])
    expect(S().said).toMatchObject({ text: 'Boiler is on the asset register', undo: true, more: { label: 'Add its details' } })
    // another one there is a boiler of its own, and so is one of another sort
    placeAsset('boiler', { ...at, x: 4.1, y: 0.3, h: 0, angle: 0 })
    placeAsset('distribution-board', { ...at, x: 4.1, y: 0.3, h: 0, angle: 0 })
    expect(S().project!.assets.map((a) => a.pointId ?? a.boardId)).toEqual(['boiler', undefined, undefined])
    // the board that is there is known by its place too
    placeAsset('distribution-board', { ...at, x: 4.8, y: 2, h: 0, angle: 0 })
    expect(S().project!.assets.at(-1)?.boardId).toBe('cu')
  })

  it('is what came of the wiring before it is where the thing went', () => {
    const { at } = open()
    placeItem('socket2', { ...at, x: 4, y: 0, h: 0.6, angle: N }, 'Double socket at 600 mm up')
    expect(S().said?.text).toContain('new circuit')
    placeItem('socket2', { ...at, x: 4.5, y: 0, h: 0.6, angle: N }, 'Double socket at 600 mm up')
    expect(S().said?.text).toBe('Double socket at 600 mm up')
  })
})

describe('a ring with one socket on it, gone on with by hand', () => {
  const ring = () => {
    const { at } = open()
    const far = { ...at, x: 4, y: 0, h: 0.45, angle: N }
    const one = { t: 'p' as const, id: placeItem('socket2', far)! }
    return { at, one, cu: { t: 'b' as const, id: 'cu' } }
  }
  type End = ReturnType<typeof ring>['one' | 'cu']
  const draw = (from: End, to: End, ...by: [number, number][]) => {
    S().setUi({ tool: 'connect', cableDraft: { from, pts: by.map(([x, y]) => ({ at: v(x, y), leg: null })) } })
    finishCable(to)
  }
  const cables = () => S().project!.cables.map((k) => [k.a.id, k.b.id, k.via.map((q) => [q.x, q.y])])

  it('has each of its two cables where it was drawn', () => {
    const { one, cu } = ring()
    draw(cu, one, [4.8, 0.2])
    draw(one, cu, [4, 3.8], [4.8, 3.8])
    expect(cables()).toEqual([['cu', one.id, [[4.8, 0.2]]], [one.id, 'cu', [[4, 3.8], [4.8, 3.8]]]])
    // the third time it is the first of them that is drawn again
    draw(cu, one)
    expect(cables()).toHaveLength(2)
  })

  it('has the next one put by the app into the other of them, and not into the one that was drawn', () => {
    const { at, one, cu } = ring()
    draw(cu, one, [4.8, 0.2])
    const two = placeItem('socket2', { ...at, x: 0, y: 2, h: 0.45, angle: 0 })!
    expect(cables()).toEqual([['cu', one.id, [[4.8, 0.2]]], [one.id, two, []], [two, 'cu', []]])
  })

  it('goes out to the next one that a cable is drawn to, and comes back from the last', () => {
    const { at, one, cu } = ring()
    S().setUi({ autoWire: false, activeCircuitId: undefined })
    const two = { t: 'p' as const, id: placeItem('socket2', { ...at, x: 0, y: 2, h: 0.45, angle: 0 })! }
    draw(one, two)
    expect(cables()).toEqual([['cu', one.id, []], [one.id, two.id, []]])
    draw(two, cu)
    expect(cables()).toEqual([['cu', one.id, []], [one.id, two.id, []], [two.id, 'cu', []]])
  })
})
