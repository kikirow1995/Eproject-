import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { acrossOpening, besideIt, clearAlong, clearOfOpenings, fitOpening, inCorner, levelWay, onGlass, openingAt, sizeLike, upWall, wayOut } from './openings'
import { addLevel, addOpening, addRoom, addWall, newProject, removeRoom, removeWall } from './ops'
import type { Opening, Vec2 } from './types'

const S = Math.PI / 2

/** A room 4 m by 3 m with walls of its own. */
function job() {
  const p = newProject('Openings')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const room = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'living')!
  const put = (o: Partial<Opening>) => addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.8, height: 2, sill: 0, ...o })!
  return { p, b, l, room, put }
}

describe('a door or a window in its wall', () => {
  it('is all on the wall, however near the corner it was put', () => {
    const { l } = job()
    const at = fitOpening(l, { x: 0.05, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })
    expect(at.x).toBeCloseTo(0.5)
    expect(at.y).toBeCloseTo(0)
  })

  it('is never wider than the wall is long', () => {
    const { l } = job()
    const at = fitOpening(l, { x: 1, y: 0, angle: 0, width: 24, height: 1.2, sill: 0.9 })
    expect(at.width).toBeCloseTo(4)
    expect(at.x).toBeCloseTo(2)
  })

  it('goes beside another at the same height, not over it', () => {
    const { l, put } = job()
    put({ x: 2 })
    const at = fitOpening(l, { x: 2.1, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })
    expect(at.x).toBeCloseTo(2.8)
  })

  it('may go over one that is lower down', () => {
    const { l, put } = job()
    put({ x: 2, height: 0.8 })
    expect(fitOpening(l, { x: 2, y: 0, angle: 0, width: 0.8, height: 0.5, sill: 1.5 }).x).toBeCloseTo(2)
  })

  it('goes with the wall when the wall is deleted, and leaves the others', () => {
    const p = newProject('Walls')
    const b = p.buildings[0]
    const l = b.levels[0]
    l.rooms = []
    const one = addWall(p, b.id, l.id, v(0, 0), v(4, 0))!
    addWall(p, b.id, l.id, v(4, 0), v(4, 3))
    const gone = addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })!
    const stays = addOpening(p, b.id, l.id, { kind: 'door', x: 4, y: 1.5, angle: S, width: 0.8, height: 2, sill: 0 })!
    removeWall(p, one.id)
    expect(l.openings.some((o) => o.id === gone.id)).toBe(false)
    expect(l.openings.some((o) => o.id === stays.id)).toBe(true)
  })

  it('stays in a wall the room next door still has', () => {
    const { p, b, l, room, put } = job()
    addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(8, 3)), 'kitchen')
    const between = put({ x: 4, y: 1.5, angle: S })
    const outside = put({ x: 0, y: 1.5, angle: S })
    removeRoom(p, room.id)
    expect(l.openings.map((o) => o.id)).toContain(between.id)
    expect(l.openings.map((o) => o.id)).not.toContain(outside.id)
  })
})

describe('something fixed to a wall', () => {
  it('goes beside a doorway, not in it', () => {
    const { l, put } = job()
    put({ x: 2 })
    expect(openingAt(l, v(2.1, 0), 0.45)).toBeTruthy()
    const at = clearOfOpenings(l, v(2.1, 0), 0.45)
    expect(at.x).toBeCloseTo(2.55)
    expect(openingAt(l, at, 0.45)).toBeUndefined()
  })

  it('may go over the door, or under the window', () => {
    const { l, put } = job()
    put({ x: 2 })
    put({ kind: 'window', x: 3.2, width: 1, sill: 1, height: 1.2 })
    expect(clearOfOpenings(l, v(2, 0), 2.2)).toEqual(v(2, 0))
    expect(clearOfOpenings(l, v(3.2, 0), 0.45)).toEqual(v(3.2, 0))
  })

  it('may be a fan let into the glass', () => {
    const { l, put } = job()
    put({ kind: 'window', x: 2, width: 1, sill: 1, height: 1.2 })
    expect(clearOfOpenings(l, v(2, 0), 2, 'extractor')).toEqual(v(2, 0))
    expect(clearOfOpenings(l, v(2, 0), 2, 'socket2')).not.toEqual(v(2, 0))
  })
})

describe('room on a wall for a cable', () => {
  const flat = (way: Vec2[] | undefined) => way?.map((q) => [q.x, q.y].map((n) => Math.round(n * 100) / 100))
  /** The same room with one of glass 2 m deep on the far side of it, from one corner to the other: glass on a low wall 0.6 m high. */
  const glazed = (dwarf: number | undefined = 0.6) => {
    const j = job()
    const con = addRoom(j.p, j.b.id, j.l.id, rectPoly(v(0, 3), v(4, 5)), 'conservatory')!
    con.make = { glass: true, ...(dwarf !== undefined && { dwarf }) }
    return { ...j, con }
  }

  it('is not across a door or a window that is at that height, whatever sort of door it is', () => {
    const { l, put } = job()
    put({ x: 2 })
    put({ kind: 'window', x: 0, y: 1.5, angle: S, width: 1, sill: 1, height: 1.2 })
    expect([1.5, 1.7, 2.3, 2.5].map((x) => acrossOpening(l, v(x, 0), 0.45, 2.4))).toEqual([false, true, true, false])
    // over the head of the door, and under the sill of the window
    expect(acrossOpening(l, v(2, 0), 2.05, 2.4)).toBe(false)
    expect(acrossOpening(l, v(0, 1.5), 0, 0.95)).toBe(false)
    expect(acrossOpening(l, v(0, 1.5), 0, 2.4)).toBe(true)
    // one that slides, folds or rolls up is as wide a way through as one that is hung
    for (const style of ['sliding', 'bifold', 'roller'] as const) {
      const g = job()
      g.put({ x: 2, width: 3, height: 2.1, style })
      expect([0.4, 0.6, 3.4, 3.6].map((x) => acrossOpening(g.l, v(x, 0), 0.45, 2.4))).toEqual([false, true, true, false])
      expect(clearAlong(g.l, v(0.2, 0), v(3.8, 0), 1.2)).toBe(false)
    }
  })

  it('is level along one wall, or round the corner of two, with nothing in the way at that height', () => {
    const { l, put } = job()
    put({ kind: 'window', x: 2, width: 1, sill: 1, height: 1.2 })
    expect(clearAlong(l, v(0.5, 0), v(3.5, 0), 0.45)).toBe(true)
    expect(clearAlong(l, v(0.5, 0), v(3.5, 0), 1.2)).toBe(false)
    expect(clearAlong(l, v(0.5, 0), v(4, 1), 0.45)).toBe(false)
    expect(levelWay(l, v(0.5, 0), v(4, 1), 0.45)).toEqual([v(0.5, 0), v(4, 0), v(4, 1)])
    expect(levelWay(l, v(0.5, 0), v(4, 1), 1.2)).toBeUndefined()
  })

  it('is looked for in a corner', () => {
    const { l } = job()
    expect([v(0.1, 0), v(3.9, 3), v(0, 0.12), v(2, 0), v(0, 1)].map((q) => inCorner(l, q))).toEqual([true, true, true, false, false])
    // on the face of a wall as well as in the middle of it
    expect([v(0.15, 0.15), v(2, 0.15)].map((q) => inCorner(l, q))).toEqual([true, false])
    // where the wall between two rooms comes to the outside one there is a corner on each side of it
    const { p, b, room } = job()
    const two = p.buildings[0].levels[0]
    addRoom(p, b.id, two.id, rectPoly(v(4, 0), v(7, 3)), 'kitchen')
    expect(room).toBeDefined()
    expect([v(3.9, 0), v(4.1, 0), v(4.5, 0)].map((q) => inCorner(two, q))).toEqual([true, true, false])
  })

  it('beside what is over or under something is in the corner that can be got to, or else just beside it', () => {
    const { l, put } = job()
    put({ kind: 'window', x: 2, width: 1, sill: 1, height: 1.2 })
    // down from the ceiling to a socket under a window
    expect(flat(besideIt(l, v(1.8, 0), 0.45, 0.45, 2.5))).toEqual([[1.8, 0], [0.1, 0]])
    // armoured, it need not be in a corner
    expect(flat(besideIt(l, v(1.8, 0), 0.45, 0.45, 2.5, true))).toEqual([[1.8, 0], [1.35, 0]])
    // the corner that is on the way to where it comes from, though the other is nearer
    expect(flat(besideIt(l, v(1.8, 0), 0.45, 0.45, 2.5, false, v(4, 3)))).toEqual([[1.8, 0], [3.9, 0]])
    // a hand's breadth inside the edge of the window it is beside that, where the socket shows it
    expect(flat(besideIt(l, v(1.6, 0), 0.45, 0.45, 2.5, false, v(4, 3)))).toEqual([[1.6, 0], [1.35, 0]])
    // with a door between it and either corner
    put({ x: 0.7, width: 0.7 })
    put({ x: 3.4, width: 0.7 })
    expect(flat(besideIt(l, v(1.8, 0), 0.45, 0.45, 2.5))).toEqual([[1.8, 0], [1.35, 0]])
  })

  it('is not on glass, and is on the low wall under it, or on the wall of the house at the end of it', () => {
    const { p, b, l, con } = glazed()
    expect([v(2, 5), v(4, 4), v(2, 3)].map((q) => [0.45, 1.2].map((h) => onGlass(l, q, h)))).toEqual([[false, true], [false, true], [false, false]])
    // a hand's breadth from the glass, on the wall that it stops against
    expect(onGlass(l, v(3.9, 3), 1.2)).toBe(false)
    // and right in the corner, where they meet and neither is nearer
    expect([v(0, 3), v(4, 3)].map((q) => onGlass(l, q, 1.2))).toEqual([false, false])
    expect(acrossOpening(l, v(2, 5), 0.45, 2.4)).toBe(true)
    // from a socket on the low wall it goes round to the house at the height of the socket
    expect(flat(besideIt(l, v(3, 5), 0.45, 0.45, 2.5))).toEqual([[3, 5], [4, 5], [4, 3], [3.9, 3]])
    // glass from the floor up has no low wall to go along
    con.make = { glass: true }
    expect(onGlass(l, v(2, 5), 0.45)).toBe(true)
    // and a wall that has been drawn there says for itself what it is
    addWall(p, b.id, l.id, v(0, 5), v(4, 5))
    expect(onGlass(l, v(2, 5), 1.2)).toBe(false)
  })

  it('is to be had between a window and the corner beside it, and not across another that is round the corner', () => {
    const { l, put } = job()
    // 200 mm of wall is enough for a cable, and 100 is not
    const wide = { kind: 'window' as const, width: 0.8, sill: 1, height: 1.2 }
    const window = put({ ...wide, x: 0.6 })
    expect(flat(besideIt(l, v(0.6, 0), 0.45, 0.45, 2.5))).toEqual([[0.6, 0], [0.1, 0]])
    window.x = 0.5
    expect(flat(besideIt(l, v(0.5, 0), 0.45, 0.45, 2.5))).toEqual([[0.5, 0], [3.9, 0]])
    window.x = 0.6
    // the end of a window that comes right into the corner, in the other wall
    Object.assign(put({ kind: 'window', x: 0, y: 1, angle: S, width: 1, sill: 1, height: 1.2 }), { y: 0.4 })
    expect(flat(besideIt(l, v(0.6, 0), 0.45, 0.45, 2.5))).toEqual([[0.6, 0], [3.9, 0]])
    // under the sills there is nothing in the way of it
    expect([0.9, 1.5].map((hi) => acrossOpening(l, v(0.1, 0), 0, hi))).toEqual([false, true])
  })

  it('right up through a storey is in the corner that is least out of the way, and not in a bathroom where there is another', () => {
    const { p, b, l, put } = job()
    const any = () => true
    // the two along the top are on the way: the nearer
    expect(upWall(l, v(1, 1), v(3, 1), any)?.at).toEqual(v(0.1, 0))
    // further off, but with none of the way back to go
    expect(upWall(l, v(1, 1), v(4, 2), any)?.at.x).toBeGreaterThan(3.8)
    // of two that come to the same it is always the one, and not whichever a hair's breadth makes the nearer
    const mid = (by: number) => upWall(l, v(2 + by, 1.5), v(2 + by, 1.5), any)!.at
    expect(mid(1e-12)).toEqual(mid(-1e-12))
    // a door in that corner: the next one round, on the way to where it is going
    put({ x: 0.45, width: 0.8 })
    put({ x: 0, y: 0.5, angle: S, width: 0.8 })
    const at = upWall(l, v(1, 1), v(3, 3), any)!.at
    expect(acrossOpening(l, at, 0, l.height)).toBe(false)
    expect(inCorner(l, at)).toBe(true)
    // where nothing can get to in the floor is no use
    expect(upWall(l, v(1, 1), v(3, 3), (q) => q.x > 3)?.at.x).toBeGreaterThan(3)
    expect(upWall(l, v(1, 1), v(3, 3), () => false)).toBeUndefined()
    addRoom(p, b.id, l.id, rectPoly(v(0, 3), v(4, 5)), 'bathroom')
    expect(upWall(l, v(2, 3.4), v(2, 4), any)?.at.y).toBeLessThan(3.05)
  })

  it('out of the building is beside the doors and windows of every storey that it goes past', () => {
    const { p, b, l, put } = job()
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(4, 3)), 'bedroom')
    const ring = rectPoly(v(0, 0), v(4, 3))
    const out = (hi: number) => wayOut([{ l, lo: -0.5, hi: Math.min(hi, 2.4) }, ...(hi > 2.4 ? [{ l: up, lo: 0, hi: hi - 2.7 }] : [])], ring, v(1, 2), v(2, -3), [() => true])!
    expect(out(1)).toEqual(v(2, 0))
    put({ x: 2 })
    expect(out(1).x).toBeCloseTo(1.45)
    addOpening(p, b.id, up.id, { kind: 'window', x: 1.5, y: 0, angle: 0, width: 1.2, height: 1.2, sill: 0.9 })
    expect(out(1).x).toBeCloseTo(1.45)
    expect(out(5).x).toBeCloseTo(0.75)
    // places that will do are taken in the order they are asked for, and any at all if none will
    const from = (...ok: ((q: Vec2) => boolean)[]) => wayOut([{ l, lo: -0.5, hi: 1 }], ring, v(1, 2), v(2, -3), ok)!
    expect(from((q) => q.x > 5, (q) => q.x > 3.9).x).toBeCloseTo(4)
    expect(from((q) => q.x > 5).x).toBeCloseTo(1.45)
  })

  it('and beside a window that is in the wall round the corner from it', () => {
    const { p, b, l, put } = job()
    // a wing at the right-hand end of the room comes forward: the inside corner that they make is at 4, 0
    addRoom(p, b.id, l.id, rectPoly(v(4, -4), v(7, 3)), 'kitchen')
    const face = [v(1, -0.15), v(3.85, -0.15)]
    const out = () => wayOut([{ l, lo: -0.5, hi: 2 }], face, v(3.9, 1), v(3.85, -0.15), [() => true])!
    expect(out()).toEqual(v(3.85, -0.15))
    put({ kind: 'window', x: 4, y: -0.7, angle: S, width: 1.2, sill: 0.9, height: 1.2 })
    expect(out().x).toBeCloseTo(3.8)
  })
})

describe('the size a new door or window starts at', () => {
  /** With a hall to the right of the room, so that there is a wall with a room on both sides of it. */
  const two = () => {
    const j = job()
    addRoom(j.p, j.b.id, j.l.id, rectPoly(v(4, 0), v(6, 3)), 'hall')
    return j
  }
  const door = { kind: 'door' as const, x: 4, y: 1, angle: S }
  const window = { kind: 'window' as const, x: 1, y: 0, angle: 0 }

  it('is the usual one to begin with', () => {
    const { p, l } = two()
    expect(sizeLike(p, l, door)).toEqual({ width: 0.76, height: 2, sill: 0 })
    expect(sizeLike(p, l, window)).toEqual({ width: 1.2, height: 1.2, sill: 0.9 })
  })

  it('is that of the last one put in', () => {
    const { p, l, put } = two()
    put({ kind: 'window', x: 1, width: 1.8, height: 1.35, sill: 0.75 })
    expect(sizeLike(p, l, window)).toEqual({ width: 1.8, height: 1.35, sill: 0.75 })
    put({ kind: 'window', x: 3, width: 0.6, height: 0.9, sill: 1.2 })
    expect(sizeLike(p, l, window).width).toBe(0.6)
  })

  it('keeps the front door apart from the doors between rooms, and leaves out patio doors', () => {
    const { p, l, put } = two()
    put({ x: 1, width: 0.95, height: 2.1 })
    expect(sizeLike(p, l, door).width).toBe(0.76)
    expect(sizeLike(p, l, { kind: 'door', x: 2, y: 3, angle: 0 })).toEqual({ width: 0.95, height: 2.1, sill: 0 })
    put({ x: 2, y: 3, width: 2.4, height: 2.1 })
    expect(sizeLike(p, l, { kind: 'door', x: 0, y: 2, angle: S }).width).toBe(0.95)
  })

  it('keeps bathroom windows apart from the rest', () => {
    const { p, b, l, put } = two()
    addRoom(p, b.id, l.id, rectPoly(v(0, 3), v(3, 5)), 'bathroom')
    put({ kind: 'window', x: 0, y: 4, angle: S, width: 0.6, height: 0.6, sill: 1.4 })
    expect(sizeLike(p, l, window).width).toBe(1.2)
    expect(sizeLike(p, l, { kind: 'window', x: 1, y: 5, angle: 0 })).toEqual({ width: 0.6, height: 0.6, sill: 1.4 })
  })

  it('is as on the other floors where this one has none, and no taller than there is room for', () => {
    const { p, b, put } = two()
    put({ kind: 'window', x: 1, width: 1.8, height: 1.35, sill: 0.75 })
    const up = addLevel(p, b.id, 'First floor')!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(4, 3)), 'bedroom')
    const first = b.levels.find((x) => x.id === up.id)!
    expect(sizeLike(p, first, window)).toEqual({ width: 1.8, height: 1.35, sill: 0.75 })
    first.height = 1.9
    expect(sizeLike(p, first, window).sill).toBeCloseTo(0.5)
    first.height = 1.2
    expect(sizeLike(p, first, window)).toMatchObject({ sill: 0 })
    expect(sizeLike(p, first, window).height).toBeCloseTo(1.15)
  })
})
