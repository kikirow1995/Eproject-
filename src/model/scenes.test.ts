// What is pointed out in the scenes of a job, what that comes to on the drawing, and where its words are.

import { describe, expect, it } from 'vitest'
import { cableLength } from '../elec/routes'
import { buildDemo } from './demo'
import { cablesOf, canLight, firstOn, inShort, isStale, LEAST, legBetween, lightsOf, litCalled, litOf, nextPlace, nodeCalled, panelBox, panelFor, panelFrom, placeSays, planOf, pulled, sameLit, sameLook, shapeOf, showsOf, spotOfPlace, tagAt, turned } from './scenes'
import type { ExplainStep, Lit, Looked, NodeRef, Project } from './types'

const p = buildDemo()
const ring = p.circuits.find((c) => c.kind === 'ring' && p.cables.filter((x) => x.circuitId === c.id).length > 3)!
const board: NodeRef = { t: 'b', id: ring.boardId }
const pt = (id: string): NodeRef => ({ t: 'p', id })
/** The ring, in the order that it goes round. */
const round: NodeRef[] = (() => {
  const left = p.cables.filter((c) => c.circuitId === ring.id)
  const out: NodeRef[] = [board]
  for (let n = board; left.length; ) {
    const i = left.findIndex((c) => (c.a.t === n.t && c.a.id === n.id) || (c.b.t === n.t && c.b.id === n.id))
    if (i < 0) break
    const [c] = left.splice(i, 1)
    n = c.a.t === n.t && c.a.id === n.id ? c.b : c.a
    out.push(n)
  }
  return out
})()
const between = (a: NodeRef, b: NodeRef) => p.cables.find((c) => c.circuitId === ring.id && ((c.a.id === a.id && c.b.id === b.id) || (c.a.id === b.id && c.b.id === a.id)))!
const long = (q: Project, ids: readonly string[]) => ids.reduce((n, id) => n + cableLength(q, q.cables.find((c) => c.id === id)!, ring), 0)

describe('the cable between two places', () => {
  it('is the one cable, for two that are next to one another, whichever of them is named first', () => {
    const [a, b] = [round[1], round[2]]
    expect(legBetween(p, a, b)).toEqual([between(a, b).id])
    expect(legBetween(p, b, a)).toEqual([between(a, b).id])
    expect(legBetween(p, a, a)).toBeUndefined()
  })
  it('goes by all that are on the way, in turn, and takes the shorter way round a ring', () => {
    const a = round[1]
    const c = round[3]
    const ids = legBetween(p, a, c)!
    const other = legBetween(p, a, c, true)!
    expect(ids.length).toBeGreaterThan(0)
    // the two ways round have none in common, and come to the whole of it between them
    expect(ids.some((id) => other.includes(id))).toBe(false)
    const onRing = p.cables.filter((x) => x.circuitId === ring.id)
    expect([...ids, ...other].every((id) => onRing.some((x) => x.id === id))).toBe(true)
    expect(long(p, ids)).toBeLessThanOrEqual(long(p, other) + 1e-9)
    // each joins on to the one before it
    let at = a
    for (const id of ids) {
      const x = p.cables.find((y) => y.id === id)!
      expect([x.a.id, x.b.id]).toContain(at.id)
      at = x.a.id === at.id && x.a.t === at.t ? x.b : x.a
    }
    expect(at).toEqual(c)
  })
  it('does not go through the board where there is another way, and says so where there is none at all', () => {
    const through = (ids: readonly string[]) => ids.filter((id) => p.cables.find((c) => c.id === id)![`a`].t === 'b' || p.cables.find((c) => c.id === id)!.b.t === 'b').length
    expect(through(legBetween(p, round[1], round[2])!)).toBe(0)
    // two on circuits of their own: by way of the board that they are both on
    const other = p.circuits.find((c) => c.boardId === ring.boardId && c.id !== ring.id && p.cables.some((x) => x.circuitId === c.id))!
    const far = p.points.find((x) => x.circuitId === other.id && p.cables.some((c) => c.circuitId === other.id && (c.a.id === x.id || c.b.id === x.id)))!
    expect(legBetween(p, round[1], pt(far.id))!.length).toBeGreaterThan(1)
    const q = { ...p, cables: p.cables.filter((c) => c.a.id !== far.id && c.b.id !== far.id) }
    expect(legBetween(q, round[1], pt(far.id))).toBeUndefined()
  })
  it('is found again once one of its cables has gone, and is what was lit while they are all there', () => {
    const l = { a: round[1], b: round[2], cables: [between(round[1], round[2]).id] }
    expect(cablesOf(p, l)).toBe(l.cables)
    const q = { ...p, cables: p.cables.filter((c) => c.id !== l.cables[0]) }
    const now = cablesOf(q, l)
    expect(now).not.toContain(l.cables[0])
    expect(now.length).toBeGreaterThan(1)
    // and with nothing between them any more, whatever of it is left
    expect(cablesOf({ ...p, cables: [] }, l)).toEqual([])
  })
})

describe('what is pointed out', () => {
  const socket = p.points.find((x) => x.circuitId === ring.id)!
  const thing: Lit = { id: '1', t: 'thing', on: { t: 'point', id: socket.id } }
  const leg: Lit = { id: '2', t: 'leg', a: round[1], b: round[2], cables: [between(round[1], round[2]).id] }
  const reading: Lit = { id: '3', t: 'reading', on: { t: 'circuit', id: ring.id }, key: 'r1', say: 'r1 0.40 Ω' }
  const place: Lit = { id: '4', t: 'place', letter: 'A', kind: 'socket2', say: 'by the door', at: { buildingId: socket.buildingId, levelId: socket.levelId, x: 1, y: 2 } }

  it('can be anything that is somewhere on the drawing, and nothing that is not', () => {
    expect(canLight({ t: 'point', id: 'x' })).toBe(true)
    expect(canLight({ t: 'point' })).toBe(false)
    expect(canLight({ t: 'cert', id: 'x' } as never)).toBe(false)
    expect(canLight(undefined)).toBe(false)
  })
  it('is there once: pressed again it is taken out', () => {
    const [one, two] = [turned([], thing), turned([thing], leg)]
    expect(one).toEqual([thing])
    expect(two).toEqual([thing, leg])
    expect(turned(two, { ...thing, id: 'another' })).toEqual([leg])
    // the same leg from its other end
    expect(sameLit(leg, { ...leg, id: 'x', a: round[2], b: round[1] } as Lit)).toBe(true)
    expect(sameLit(thing, leg)).toBe(false)
    expect(sameLit(reading, { ...reading, id: 'x' } as Lit)).toBe(true)
    expect(sameLit(reading, { ...reading, key: 'r2' } as Lit)).toBe(false)
    // and two places are never the same one
    expect(sameLit(place, { ...place, id: 'x' } as Lit)).toBe(false)
  })
  it('in a job from before is what each step was about, and nothing for a photo', () => {
    const old = { id: 's', view: 'plan', on: { t: 'point', id: socket.id }, name: 'A socket' } as ExplainStep
    expect(litOf(old)).toEqual([{ id: 's', t: 'thing', on: old.on, name: 'A socket' }])
    // the very same list each time, for what is drawn from it
    expect(litOf(old)).toBe(litOf(old))
    expect(litOf({ ...old, view: 'photo' })).toEqual([])
    expect(litOf({ ...old, lit: [] })).toEqual([])
  })
  it('is lit on the drawing by what it is there', () => {
    const l = lightsOf(p, [thing, leg, reading, place])
    expect([...l.points]).toEqual([socket.id])
    expect([...l.cables]).toEqual((leg as { cables: string[] }).cables)
    expect(l.ends).toEqual([round[1], round[2]])
    expect(l.places).toEqual([place])
    expect(l.tags).toEqual([{ key: `circuit:${ring.id}`, on: { t: 'circuit', id: ring.id }, say: ['r1 0.40 Ω'] }])
    expect(l.only).toBeUndefined()
    // the readings of a circuit are beside the board that it starts from
    expect(tagAt(p, { t: 'circuit', id: ring.id })).toEqual({ t: 'board', id: ring.boardId })
  })
  it('puts two readings of one thing one under the other', () => {
    expect(lightsOf(p, [reading, { ...reading, id: 'x', key: 'rn', say: 'rn 0.41 Ω' } as Lit]).tags).toMatchObject([{ say: ['r1 0.40 Ω', 'rn 0.41 Ω'] }])
  })
  it('by itself leaves what it is, and what the cable goes between, and nothing else', () => {
    const l = lightsOf(p, [leg], true)
    expect([...l.only!.points].sort()).toEqual([round[1].id, round[2].id].sort())
    expect(l.only!.boards.size).toBe(0)
    // the whole of a circuit has its board and everything on it
    const all = lightsOf(p, [{ id: 'c', t: 'thing', on: { t: 'circuit', id: ring.id } }], true)
    expect(all.only!.boards.has(ring.boardId)).toBe(true)
    for (const x of p.points.filter((y) => y.circuitId === ring.id)) expect(all.only!.points.has(x.id)).toBe(true)
    expect([...all.cables].sort()).toEqual(p.cables.filter((c) => c.circuitId === ring.id).map((c) => c.id).sort())
    // with nothing pointed out there is nothing to leave by itself
    expect(lightsOf(p, [], true).only).toBeUndefined()
  })
  it('is called by what it is, and by what it was where it has gone', () => {
    expect(litCalled(p, leg)).toBe(`${nodeCalled(p, round[1])} to ${nodeCalled(p, round[2])}`)
    expect(litCalled({ ...p, points: [] }, { ...leg, name: 'Hall to kitchen' } as Lit)).toBe('Hall to kitchen')
    expect(litCalled(undefined, leg)).toBe('A cable')
    expect(litCalled(p, place)).toMatch(/^A: .+, by the door$/)
    expect(litCalled(p, { ...place, kind: undefined } as Lit)).toBe('A: by the door')
    expect(litCalled(p, { ...place, kind: undefined, say: undefined } as Lit)).toBe('A')
    expect(litCalled(p, reading)).toMatch(/^r1 0\.40 Ω, /)
    expect(litCalled(undefined, { ...thing, name: 'Socket by the sink' } as Lit)).toBe('Socket by the sink')
    expect(litCalled(undefined, thing)).toBe('Something that has gone')
    expect(placeSays({ kind: 'socket2', say: 'by the door\nand low down' })).toMatch(/: by the door$/)
    expect(placeSays({})).toBe('')
  })
  it('gives each place the next letter that is free, with none that is taken for a figure', () => {
    expect(nextPlace([])).toBe('A')
    expect(nextPlace([place])).toBe('B')
    expect(nextPlace([{ ...place, letter: 'B' } as Lit])).toBe('A')
    const all = [...'ABCDEFGHJKLMNPQRSTUVWXYZ'].map((letter, i) => ({ ...place, id: String(i), letter }) as Lit)
    expect(all).toHaveLength(24)
    expect(nextPlace(all)).toBe('25')
  })
  it('says what a scene is about by the thing in it, and failing that by the cable or the place', () => {
    expect(firstOn([place, leg, thing])).toEqual({ on: { t: 'point', id: socket.id } })
    expect(firstOn([place, leg])).toEqual({ on: { t: 'cable', id: (leg as { cables: string[] }).cables[0] } })
    expect(firstOn([place])).toEqual({ on: { t: 'level', id: socket.levelId }, at: (place as { at: unknown }).at })
    expect(firstOn([])).toBeUndefined()
  })
  it('puts a place as high as what goes there usually is, unless it has been said', () => {
    const at = { buildingId: socket.buildingId, levelId: socket.levelId, x: 1, y: 2 }
    expect(spotOfPlace(p, { at: { ...at, h: 1.2 }, kind: 'socket2' }).h).toBe(1.2)
    expect(spotOfPlace(p, { at, kind: 'socket2' }).h).toBeLessThan(1)
    expect(spotOfPlace(p, { at, kind: 'light' }).h).toBeGreaterThan(2)
    expect(spotOfPlace(p, { at }).h).toBeGreaterThan(0.5)
  })
})

describe('where a scene is looked at from', () => {
  const at = (id: string) => p.points.find((x) => x.id === id)!
  const plan: Looked = { mode: '2d', buildingId: 'b', levelId: 'l', x: 4, y: 3, w: 10, h: 8 }
  it('has all that is pointed out in sight, on the storey that has most of it', () => {
    const [a, b] = [at(round[1].id), at(round[3].id)]
    const from = planOf(p, [{ id: '1', t: 'leg', a: round[1], b: round[3], cables: legBetween(p, round[1], round[3])! }])!
    expect(from).toMatchObject({ mode: '2d', buildingId: a.buildingId, levelId: a.levelId })
    for (const q of [a, b]) {
      expect(Math.abs(q.x - from.x)).toBeLessThanOrEqual(from.w / 2)
      expect(Math.abs(q.y - from.y)).toBeLessThanOrEqual(from.h! / 2)
    }
    expect(planOf(p, [])).toBeUndefined()
    expect(planOf(p, [{ id: '1', t: 'thing', on: { t: 'point', id: 'gone' } }])).toBeUndefined()
    // one thing by itself has some of what is round it
    expect(planOf(p, [{ id: '1', t: 'thing', on: { t: 'point', id: a.id } }])).toMatchObject({ x: a.x, y: a.y, w: 5, h: 4 })
  })
  it('is the same place for a hair of difference, and not for a step to one side', () => {
    expect(sameLook(plan, { ...plan, x: 4.1 })).toBe(true)
    expect(sameLook(plan, { ...plan, x: 5 })).toBe(false)
    expect(sameLook(plan, { ...plan, levelId: 'up' })).toBe(false)
    expect(sameLook(plan, { ...plan, face: 'ceiling' })).toBe(false)
    expect(sameLook(plan, { ...plan, h: 5 })).toBe(true)
    // as much to be seen from it as well
    expect(sameLook(plan, { ...plan, h: 5 }, true)).toBe(false)
    expect(sameLook(undefined, undefined)).toBe(true)
    expect(sameLook(plan, undefined)).toBe(false)
    const walk: Looked = { mode: 'walk', buildingId: 'b', levelId: 'l', eye: [1, 1.6, 2], to: [3, 1.4, 2] }
    expect(sameLook(walk, { ...walk, eye: [1.02, 1.6, 2] })).toBe(true)
    expect(sameLook(walk, { ...walk, eye: [1.5, 1.6, 2] })).toBe(false)
    expect(sameLook(walk, { ...walk, mode: '3d' })).toBe(false)
  })
  it('has a picture to be taken again once it is looked at from somewhere else, or something else is lit', () => {
    const s = { view: 'plan' as const, from: plan, lit: [{ id: '1', t: 'thing' as const, on: { t: 'point' as const, id: 'x' } }], shows: '' }
    s.shows = showsOf(s)
    expect(isStale(s)).toBe(false)
    expect(isStale({ ...s, lit: [{ ...s.lit[0], id: 'other', name: 'Called something' } as never] })).toBe(false)
    expect(isStale({ ...s, lit: [] })).toBe(true)
    expect(isStale({ ...s, alone: true })).toBe(true)
    expect(isStale({ ...s, from: { ...plan, x: 9 } })).toBe(true)
    expect(isStale({ ...s, view: 'photo', lit: [] })).toBe(false)
    // one from before has the picture that it came with
    expect(isStale({ view: 'plan', from: plan })).toBe(false)
    expect(inShort({ a: 1 })).toBe(inShort({ a: 1 }))
    expect(inShort({ a: 1 })).not.toBe(inShort({ a: 2 }))
    expect(inShort(undefined)).toBe(inShort(undefined))
  })
})

describe('where the words are', () => {
  const screens = [[374, 520], [390, 664], [475, 600], [594, 300], [678, 330], [1000, 700], [1440, 850]] as const
  it('is a place that suits the shape of the screen, and always inside it', () => {
    expect(shapeOf(390)).toBe('narrow')
    expect(shapeOf(900)).toBe('wide')
    for (const [w, h] of screens) {
      const b = panelBox(panelFor(w, h), w, h)
      expect(b.x, `${w}x${h}`).toBeGreaterThanOrEqual(8)
      expect(b.y, `${w}x${h}`).toBeGreaterThanOrEqual(8)
      expect(b.x + b.w, `${w}x${h}`).toBeLessThanOrEqual(w - 8)
      expect(b.y + b.h, `${w}x${h}`).toBeLessThanOrEqual(h - 8)
      expect(b.w).toBeGreaterThanOrEqual(LEAST.w)
    }
    // at the bottom on a phone that is held upright, and out of the way of the thumb on one on its side
    expect(panelFor(390, 664)).toMatchObject({ y: 1, w: 1 })
    expect(panelFor(678, 330).x).toBe(1)
    expect(panelFor(1000, 700)).toMatchObject({ x: 0, y: 0 })
  })
  it('goes with the finger and no further than the edge', () => {
    const b = { x: 100, y: 100, w: 300, h: 200 }
    expect(pulled(b, '', 30, -20, 1000, 700)).toEqual({ x: 130, y: 80, w: 300, h: 200 })
    expect(pulled(b, '', -500, 5000, 1000, 700)).toEqual({ x: 8, y: 492, w: 300, h: 200 })
  })
  it('is made bigger and smaller by any of its edges, with the one across from it left where it is', () => {
    const b = { x: 100, y: 100, w: 300, h: 200 }
    expect(pulled(b, 'e', 50, 99, 1000, 700)).toEqual({ ...b, w: 350 })
    expect(pulled(b, 's', 99, 50, 1000, 700)).toEqual({ ...b, h: 250 })
    expect(pulled(b, 'w', -50, 0, 1000, 700)).toEqual({ ...b, x: 50, w: 350 })
    expect(pulled(b, 'n', 0, 30, 1000, 700)).toEqual({ ...b, y: 130, h: 170 })
    expect(pulled(b, 'nw', -500, -500, 1000, 700)).toEqual({ x: 8, y: 8, w: 392, h: 292 })
    // never too small to be read, nor past the edge
    expect(pulled(b, 'se', -999, -999, 1000, 700)).toEqual({ ...b, w: LEAST.w, h: LEAST.h })
    expect(pulled(b, 'nw', 999, 999, 1000, 700)).toEqual({ x: 400 - LEAST.w, y: 300 - LEAST.h, w: LEAST.w, h: LEAST.h })
    expect(pulled(b, 'se', 9999, 9999, 1000, 700)).toEqual({ ...b, w: 892, h: 592 })
  })
  it('comes up where it was put, and as near to it as it can on another screen', () => {
    for (const [w, h] of screens) {
      const b = panelBox(panelFor(w, h), w, h)
      const at = panelFrom(b, w, h)
      const again = panelBox(at, w, h)
      for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(again[k] - b[k]), `${w}x${h} ${k}`).toBeLessThanOrEqual(1)
    }
    const at = panelFrom({ x: 692, y: 8, w: 300, h: 200 }, 1000, 700)
    expect(at).toMatchObject({ x: 1, y: 0 })
    const small = panelBox(at, 374, 520)
    expect([small.x + small.w, small.y]).toEqual([366, 8])
  })
})
