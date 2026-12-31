// A small building as it looks from the front and a little to one side, in flat shapes to be drawn as a picture: what there is to choose
// from is shown as it will be put up, by the same sums. Nothing is lit and nothing turns.

import { colour } from '../model/fields'
import { STYLE } from '../model/openstyles'
import type { Building, ID, Level, Vec2 } from '../model/types'
import { bbox, dist, dot, levelWalls, lerp, norm, openingsOnWall, sub, v, type WallSeg } from './geom'
import { glassTop, lowWall, makeUnder, panesIn, runsIn } from './glass'
import { clearRoof, postsOf } from './oneroof'
import { overlap, roomFloor, type Region } from './regions'
import { roofForm, slopeShown } from './roof'
import { planeOf } from './roofwindows'

export type Tone = 'brick' | 'house' | 'glass' | 'frame' | 'tiles' | 'floor' | 'door' | 'pane' | 'post' | 'seam'
export interface Drawn {
  pts: Vec2[]
  tone: Tone
  /** Only a line, and not an area: a bar of the frame. */
  bar?: boolean
  /** A colour of its own, where it is not the usual one of its tone. */
  hue?: string
}

/** Turned a third of the way to the side, and looked down on a little. */
const [A, E] = [(28 * Math.PI) / 180, (22 * Math.PI) / 180]
const [CA, SA, CE, SE] = [Math.cos(A), Math.sin(A), Math.cos(E), Math.sin(E)]
type At = [x: number, y: number, h: number]
const flat = ([x, y, h]: At): Vec2 => v(x * CA - y * SA, (x * SA + y * CA) * SE - h * CE)
const deep = (list: At[]) => list.reduce((s, [x, y, h]) => s + (x * SA + y * CA) * CE + h * SE, 0) / list.length

/**
 * The shapes, the furthest off first. `rooms`: the ids of the rooms that are to be seen; of anything else there is only the wall that they
 * stand against, which is the edge of the picture as well. `hueOf`: the colour of a finish, for whatever is faced or covered with one.
 */
export function standing(b: Building, l: Level, rooms: ReadonlySet<string>, back?: { from: Vec2; to: Vec2; high: number }, hueOf: (id: ID | undefined) => string | undefined = () => undefined): { shapes: Drawn[]; box: { x: number; y: number; w: number; h: number } } {
  const list: { shape: Drawn; d: number }[] = []
  const add = (at: At[], tone: Tone, by = 0, bar?: boolean, hue?: string) => void list.push({ shape: { pts: at.map(flat), tone, bar, hue }, d: deep(at) + by })
  const mine = l.rooms.filter((r) => rooms.has(r.id))
  for (const r of mine) for (const reg of roomFloor(l, r)) add(reg[0].map((q): At => [q.x, q.y, 0]), 'floor', -50, false, hueOf(r.floor))
  if (back) add([[back.from.x, back.from.y, 0], [back.to.x, back.to.y, 0], [back.to.x, back.to.y, back.high], [back.from.x, back.from.y, back.high]], 'house', -40)
  const on = (w: WallSeg) => {
    const c = v((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2)
    return mine.some((r) => r.poly.some((a, i) => {
      const e = r.poly[(i + 1) % r.poly.length]
      const L = dist(a, e)
      const s = ((c.x - a.x) * (e.x - a.x) + (c.y - a.y) * (e.y - a.y)) / (L || 1)
      return L > 0.01 && s > 0 && s < L && Math.abs((c.x - a.x) * (e.y - a.y) - (c.y - a.y) * (e.x - a.x)) / L < 0.02
    }))
  }
  const doorways = (w: WallSeg, y0: number, y1: number, house: boolean) => {
    const d = norm(sub(w.b, w.a))
    for (const { o, t } of openingsOnWall(l, w)) {
      const [s0, s1] = [t - o.width / 2, t + o.width / 2]
      const [h0, h1] = [Math.max(y0, o.sill), Math.min(y1 + 1, o.sill + o.height)]
      const at = (s: number, h: number): At => [w.a.x + d.x * s, w.a.y + d.y * s, h]
      const by = house ? -39 : 0.05
      const [style, hue] = [o.style && STYLE[o.style], colour(o.colour)]
      const glass = o.kind === 'window' || (style ? style.glass : !!w.make)
      if (o.kind === 'gap') {
        add([at(s0, h0), at(s1, h0), at(s1, h1), at(s0, h1)], 'floor', by)
        continue
      }
      add([at(s0, h0), at(s1, h0), at(s1, h1), at(s0, h1)], glass ? 'pane' : 'door', by, false, glass ? undefined : hue)
      if (glass) add([at(s0, h0), at(s1, h0), at(s1, h1), at(s0, h1), at(s0, h0)], 'frame', by + 0.01, true, hue)
      // a garage door is made up of lengths across it, and anything else that is wide of leaves side by side
      const n = Math.max(1, o.panels ?? (s1 - s0 > 1.1 ? Math.round((s1 - s0) / 0.8) : 1))
      if (style?.moves === 'up') for (let i = 1; i < 5; i++) add([at(s0, h0 + ((h1 - h0) * i) / 5), at(s1, h0 + ((h1 - h0) * i) / 5)], 'seam', by + 0.01, true)
      else for (let i = 1; i < n; i++) add([at(s0 + ((s1 - s0) * i) / n, h0), at(s0 + ((s1 - s0) * i) / n, h1)], 'frame', by + 0.01, true, hue)
    }
  }
  for (const w of levelWalls(l)) {
    if (!on(w)) continue
    if (!w.out) {
      doorways(w, 0, l.height, true)
      continue
    }
    const L = dist(w.a, w.b)
    const at = (s: number, h: number): At => {
      const q = lerp(w.a, w.b, s / L)
      return [q.x, q.y, h]
    }
    const [low, top] = w.make ? [lowWall(w.make, l.height), glassTop(w.make, l.height)] : [l.height, l.height]
    if (low > 0.02) add([at(0, 0), at(L, 0), at(L, low), at(0, low)], 'brick', 0, false, hueOf(w.clad ?? b.clad))
    const frames = colour(w.make?.colour)
    if (w.make) {
      add([at(0, low), at(L, low), at(L, top), at(0, top)], 'glass', 0.01)
      const n = panesIn(L, w.make)
      for (let i = 0; i <= n; i++) add([at((L * i) / n, low), at((L * i) / n, top)], 'frame', 0.02, true, frames)
      for (const h of [low, top]) add([at(0, h), at(L, h)], 'frame', 0.02, true, frames)
    }
    doorways(w, 0, top, false)
  }
  for (const r of mine) {
    const c = r.poly.reduce((s, q) => v(s.x + q.x / r.poly.length, s.y + q.y / r.poly.length), v(0, 0))
    for (const q of postsOf(l, r)) add([[q.x, q.y, 0], [q.x, q.y, r.make?.tall ?? l.height]], 'post', q.y > c.y ? 0.3 : -0.3, true, colour(r.make?.colour))
  }
  const form = roofForm(b)
  // what would be on the far side of the wall behind is not there to be seen
  const front: Region[] | undefined = back && [[[v(back.from.x - 9, back.from.y), v(back.to.x + 9, back.from.y), v(back.to.x + 9, back.from.y + 40), v(back.from.x - 9, back.from.y + 40)]]]
  form?.faces.forEach((f, i) => {
    const part = form.parts[f.part]
    if (back && !(part.room && rooms.has(part.room))) return
    const up = (q: Vec2, h: number): At => [q.x, q.y, h - l.elevation]
    const room = l.rooms.find((r) => r.id === part.room)
    const own = makeUnder(b, part)
    const make = room?.open ? undefined : own
    const frames = colour(own?.colour)
    if (f.kind === 'wall') {
      const [a, c] = f.pts
      const c2 = v((a.x + c.x) / 2, (a.y + c.y) / 2)
      if (part.beside.some((r) => overlap([[[v(c2.x - 0.01, c2.y - 0.01), v(c2.x + 0.01, c2.y - 0.01), v(c2.x + 0.01, c2.y + 0.01), v(c2.x - 0.01, c2.y + 0.01)]]], [r]).length)) return
      return add(f.pts.map((q) => up(q, q.h)), make ? 'glass' : room?.open ? 'post' : 'brick', 0.03, false, make ? undefined : room?.open ? '#e9e2d4' : hueOf(b.clad))
    }
    const plane = planeOf(f)
    if (!plane) return
    const clear = clearRoof(part.roof)
    const shown = front ? overlap(slopeShown(form, i), front) : slopeShown(form, i)
    for (const [ring] of shown) {
      add(ring.map((q) => up(q, plane.at(q))), clear ? 'glass' : 'tiles', 0.35, false, clear ? undefined : hueOf(part.roof.cover))
      if (clear) add([...ring, ring[0]].map((q) => up(q, plane.at(q))), 'frame', 0.36, true, frames)
    }
    if (!clear) return
    // the bars up the slope, evenly between one side of it and the other
    const across = v(-plane.down.y, plane.down.x)
    const us = shown.flatMap((r) => r[0].map((q) => dot(q, across)))
    const [u0, u1] = [Math.min(...us), Math.max(...us)]
    const n = panesIn(u1 - u0, make)
    for (let k = 1; k < n; k++) {
      const from = v(across.x * (u0 + ((u1 - u0) * k) / n), across.y * (u0 + ((u1 - u0) * k) / n))
      for (const run of runsIn(shown, from, plane.down)) add(run.map((s) => v(from.x + plane.down.x * s, from.y + plane.down.y * s)).map((q) => up(q, plane.at(q))), 'frame', 0.36, true, frames)
    }
  })
  form?.flats.forEach((f) => {
    const part = form.parts[f.part]
    if (back && !(part.room && rooms.has(part.room))) return
    for (const [ring] of front ? overlap([f.region], front) : [f.region]) add(ring.map((q): At => [q.x, q.y, f.h - l.elevation + 0.1]), clearRoof(part.roof) ? 'glass' : 'tiles', 0.3, false, clearRoof(part.roof) ? undefined : hueOf(part.roof.cover))
  })
  list.sort((p, q) => p.d - q.d)
  const bb = bbox(list.flatMap((x) => x.shape.pts))
  return { shapes: list.map((x) => x.shape), box: { x: bb.minX, y: bb.minY, w: bb.maxX - bb.minX, h: bb.maxY - bb.minY } }
}
