// Where each scene of a job is looked at from: whatever is lit up in it has to be in sight from there, in every view and every room.

import { describe, expect, it } from 'vitest'
import { faceFor, frame, onFace } from '../model/faces'
import { buildDemo } from '../model/demo'
import { interiorPoint, pointInPoly, roomForItem, v } from '../geom/geom'
import { pointKind } from '../model/catalog'
import type { Level, Lit, Project, Vec2 } from '../model/types'
import { lookAt, sees, spotsOf, type Look } from './views'

const p = buildDemo()
const [house, garage] = p.buildings
const [ground, first] = house.levels
const room = (name: string) => ground.rooms.find((r) => r.name === name)!
const thing = (id: string, t: 'point' | 'board' | 'circuit' | 'cable' | 'asset' = 'point'): Lit => ({ id: `l${id}`, t: 'thing', on: { t, id } })
const look = (x: Look | string): Look => {
  if (typeof x === 'string') throw new Error(x)
  return x
}
const onWalls = p.points.filter((x) => pointKind(x.kind).mount === 'wall' && [ground.id, first.id].includes(x.levelId))

describe('a scene', () => {
  it('has each thing in sight, on the plan and in 3D, whichever it is', () => {
    for (const x of p.points) for (const view of ['plan', '3d'] as const) expect(sees(p, look(lookAt(p, [thing(x.id)], { view })).from, [thing(x.id)]), `${view} ${x.kind} ${x.x},${x.y}`).toBe(true)
    for (const c of p.circuits) for (const view of ['plan', '3d'] as const) {
      const lit = [thing(c.id, 'circuit')]
      const got = look(lookAt(p, lit, { view }))
      // one that goes from floor to floor is said to, where only the one of them is shown
      expect(sees(p, got.from, lit) || !!got.say, `${view} ${c.name}`).toBe(true)
    }
  })
  it('is of the wall that it is on, from the side that it looks out to', () => {
    for (const x of onWalls) {
      const { from } = look(lookAt(p, [thing(x.id)], { view: 'wall' }))
      expect(from?.mode, x.kind).toBe('wall')
      if (from?.mode !== 'wall') continue
      expect(onFace(frame(from.wall), x), x.kind).toBe('front')
      expect(from.levelId).toBe(x.levelId)
    }
    // and of the one that was said, of several
    const r = room('Living room')
    for (const way of ['top', 'left'] as const) {
      const { from } = look(lookAt(p, [], { view: 'wall', at: { b: house, l: ground, r }, way }))
      expect(from).toMatchObject({ mode: 'wall', wall: { roomId: r.id } })
    }
    expect(lookAt(p, [], { view: 'wall' })).toMatch(/^say what is to be seen/)
    expect(lookAt(p, [thing(p.points.find((x) => x.kind === 'light')!.id)], { view: 'wall' })).toMatch(/nothing that is lit up is on one/)
  })
  it('says what is lit up and is not in it', () => {
    const [a, b] = [onWalls.find((x) => x.levelId === ground.id)!, onWalls.find((x) => x.levelId === first.id)!]
    const both = [thing(a.id), thing(b.id)]
    expect(look(lookAt(p, both, { view: 'wall' })).say).toBe('1 of the 2 places that are lit up is not on the wall that is shown')
    expect(look(lookAt(p, both, { view: 'plan' })).say).toMatch(/^1 of the 2 places that are lit up is not on (Ground|First) floor/)
    expect(look(lookAt(p, [thing(b.id)], { view: 'plan', at: { b: house, l: ground, r: room('Hall') } })).say).toBe('it is not on Ground floor, which is what is shown')
  })
  it('on foot is stood in the room, clear of the walls, with all of it in front', () => {
    // every two things on the walls of every room: many of them are on a wall with a room on the other side of it
    let n = 0
    for (const l of house.levels)
      for (const r of l.rooms) {
        const its = onWalls.filter((x) => x.levelId === l.id && roomForItem(l, x)?.id === r.id)
        for (const a of its)
          for (const b of its.slice(its.indexOf(a) + 1)) {
            const says = `${r.name}: ${a.kind} ${a.x},${a.y} and ${b.kind} ${b.x},${b.y}`
            const got = look(lookAt(p, [thing(a.id), thing(b.id)], { view: 'walk' }))
            expect([got.from?.mode, got.say], says).toEqual(['walk', undefined])
            if (got.from?.mode !== 'walk') continue
            expect(pointInPoly(v(got.from.eye[0], got.from.eye[2]), r.poly), says).toBe(true)
            expect(Math.hypot(got.from.to[0] - got.from.eye[0], got.from.to[2] - got.from.eye[2]), says).toBeGreaterThan(0.5)
            n++
          }
      }
    expect(n).toBeGreaterThan(50)
    // the app knows where to stand for one thing by itself
    expect(lookAt(p, [thing(onWalls[0].id)], { view: 'walk' })).toEqual({})
    // one that is to go in is stood in front of
    const f = faceFor(ground, onWalls[0])
    expect(f).toBeTruthy()
    const at = { buildingId: house.id, levelId: ground.id, x: 2, y: 0 }
    const place: Lit = { id: 'x', t: 'place', letter: 'A', kind: 'socket2', at }
    const got = look(lookAt(p, [place], { view: 'walk' }))
    expect(got.from?.mode).toBe('walk')
    if (got.from?.mode === 'walk') expect(pointInPoly(v(got.from.eye[0], got.from.eye[2]), room('Living room').poly)).toBe(true)
  })
  it('with nothing lit up is of the room or the floor that was said, and is called after it', () => {
    const at = { b: house, l: ground, r: room('Study') }
    for (const view of ['plan', '3d', 'walk'] as const) expect(look(lookAt(p, [], { view, at })), view).toMatchObject({ name: 'Study', on: { t: 'room', id: at.r.id } })
    expect(look(lookAt(p, [], { view: 'plan', at: { b: garage, l: garage.levels[0] } }))).toMatchObject({ name: 'Ground floor', from: { buildingId: garage.id } })
    expect(lookAt(p, [], { view: 'walk', at: { b: house, l: ground } })).toBe('say which room to stand in')
    expect(look(lookAt(p, [], { view: '3d', at: { b: house, l: ground }, whole: true })).from).toMatchObject({ mode: '3d', whole: true })
  })
  it('is looked at from the side of the plan that was said', () => {
    const at = { b: house, l: ground, r: room('Study') }
    const way = (from: 'top' | 'bottom' | 'left' | 'right') => {
      const got = look(lookAt(p, [], { view: '3d', at, from })).from
      if (got?.mode !== '3d') throw new Error('not in 3D')
      return [got.eye[0] - got.to[0], got.eye[2] - got.to[2]]
    }
    expect([way('left')[0] < 0, way('right')[0] > 0, way('top')[1] < 0, way('bottom')[1] > 0]).toEqual([true, true, true, true])
  })
  it('has no wall in the way in 3D, of a thing or of the middle of a room', () => {
    /** How far the top of the walls comes up over the line from there to whoever looks: more than nothing, and it is behind one. */
    const behind = (q: Project, l: Level, at: Vec2 & { h: number }, { from }: Look): number => {
      if (from?.mode !== '3d') throw new Error('not in 3D')
      const [x, z] = [from.eye[0] - from.to[0], from.eye[2] - from.to[2]]
      const way = Math.atan2(z, x) - (q.buildings.find((b) => b.levels.includes(l))!.rotation * Math.PI) / 180
      const [d, up] = [v(Math.cos(way), Math.sin(way)), (from.eye[1] - from.to[1]) / Math.hypot(x, z)]
      let most = -Infinity
      for (const { open, poly } of l.rooms)
        for (const [i, a] of open ? [] : poly.entries()) {
          const b = poly[(i + 1) % poly.length]
          const s = v(b.x - a.x, b.y - a.y)
          const k = d.x * s.y - d.y * s.x
          const off = ((a.x - at.x) * s.y - (a.y - at.y) * s.x) / k
          const along = ((a.x - at.x) * d.y - (a.y - at.y) * d.x) / k
          if (off > 0.1 && along >= 0 && along <= 1) most = Math.max(most, l.height - at.h - off * up)
        }
      return most
    }
    for (const turned of [0, 35]) {
      const q: Project = structuredClone(p)
      for (const b of q.buildings) b.rotation = turned
      for (const b of q.buildings) for (const l of b.grounds ? [] : b.levels) {
        for (const r of l.rooms) expect(behind(q, l, { ...interiorPoint(r.poly), h: 0 }, look(lookAt(q, [], { view: '3d', at: { b, l, r } }))), `${turned} ${r.name}`).toBeLessThanOrEqual(0)
        for (const x of q.points.filter((y) => y.levelId === l.id)) {
          const [s] = spotsOf(q, [thing(x.id)])
          const at = s.wall ? { h: s.h, x: s.x + Math.cos(s.angle) * 0.06, y: s.y + Math.sin(s.angle) * 0.06 } : s
          expect(behind(q, l, at, look(lookAt(q, [thing(x.id)], { view: '3d' }))), `${turned} ${x.kind} ${x.x},${x.y}`).toBeLessThanOrEqual(0)
        }
      }
    }
  })
  it('goes by where a building is stood, and which way it is turned', () => {
    const q: Project = structuredClone(p)
    Object.assign(q.buildings[0], { x: 12, y: -7, rotation: 35 })
    for (const x of q.points.filter((y) => y.levelId === ground.id).slice(0, 12)) expect(sees(q, look(lookAt(q, [thing(x.id)], { view: '3d' })).from, [thing(x.id)]), x.kind).toBe(true)
  })
})

describe('where things are', () => {
  it('is known of everything that can be lit up, a cable by both of its ends', () => {
    const c = p.cables.find((x) => x.a.t === 'b')!
    expect(spotsOf(p, [thing(c.id, 'cable')])).toHaveLength(2)
    expect(spotsOf(p, [thing(p.boards[0].id, 'board')])).toMatchObject([{ wall: true }])
    expect(spotsOf(p, [thing('gone')])).toEqual([])
    for (const a of p.assets) expect(spotsOf(p, [thing(a.id, 'asset')]), a.name).toHaveLength(1)
  })
})
