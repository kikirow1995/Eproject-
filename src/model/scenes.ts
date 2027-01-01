// What is pointed out in a scene of a job: an accessory, a board, a piece of equipment; the cable between any two places; a
// reading; or a place with a letter to go by. What of the drawing that comes to is worked out here, for the plan, a wall and 3D alike.

import { cableLength, findLevel } from '../elec/routes'
import { headAt } from '../geom/attic'
import { v } from '../geom/geom'
import { kindName, pointKind } from './catalog'
import { MARK_H, subjectOf } from './notes'
import type { Target } from './store'
import type { About, Cable, ExplainStep, ID, Level, Lit, Looked, NodeRef, Note, NoteOn, PanelAt, PanelPlaces, Placed, Project, Vec2 } from './types'

type Leg = Extract<Lit, { t: 'leg' }>
type Place = Extract<Lit, { t: 'place' }>

/** What can be lit up: what is somewhere on the drawing. */
const LIGHTS = new Set<NoteOn>(['point', 'board', 'asset', 'cable', 'circuit', 'room', 'wall', 'opening', 'stair', 'roof', 'roofwin', 'ground', 'road'])
export const canLight = (on: About | undefined): on is About & { id: ID } => !!on?.id && LIGHTS.has(on.t)

const before = new WeakMap<object, readonly Lit[]>()
const NONE: readonly Lit[] = []
/** What is pointed out in a scene. In one from before that was kept it is what the scene is about. */
export function litOf(s: Pick<ExplainStep, 'id' | 'lit' | 'on' | 'name' | 'view'>): readonly Lit[] {
  if (s.lit) return s.lit
  if (s.view === 'photo' || !canLight(s.on)) return NONE
  let had = before.get(s)
  if (!had) before.set(s, (had = [{ id: s.id, t: 'thing', on: s.on, ...(s.name ? { name: s.name } : {}) }]))
  return had
}

const sameOn = (a: About, b: About) => a.t === b.t && a.id === b.id && (a.part ?? 0) === (b.part ?? 0) && a.side === b.side
const sameNode = (a: NodeRef, b: NodeRef) => a.t === b.t && a.id === b.id
/** Whether two of them point out the same thing. */
export function sameLit(a: Lit, b: Lit): boolean {
  if (a.t === 'thing' && b.t === 'thing') return sameOn(a.on, b.on)
  if (a.t === 'leg' && b.t === 'leg') return a.cables.length === b.cables.length && a.cables.every((id) => b.cables.includes(id)) && ((sameNode(a.a, b.a) && sameNode(a.b, b.b)) || (sameNode(a.a, b.b) && sameNode(a.b, b.a)))
  if (a.t === 'reading' && b.t === 'reading') return !!a.key && a.key === b.key && sameOn(a.on, b.on)
  return a.id === b.id
}
/** Put one in, or take it out where it is there already. */
export const turned = (list: readonly Lit[], x: Lit): Lit[] => (list.some((y) => sameLit(x, y)) ? list.filter((y) => !sameLit(x, y)) : [...list, x])

// ───────────────────────── the cable between two places ─────────────────────────

const key = (n: NodeRef) => n.t + n.id

/** The shortest way from one place to another along some cables, however many there are on it. A board joins everything to everything, so unless it is asked for the way does not go through one. */
function shortest(p: Project, cables: readonly Cable[], a: NodeRef, b: NodeRef, through: boolean): Cable[] | undefined {
  const at = new Map<string, Cable[]>()
  for (const c of cables)
    for (const n of [c.a, c.b]) {
      const had = at.get(key(n))
      if (had) had.push(c)
      else at.set(key(n), [c])
    }
  const circuits = new Map(p.circuits.map((c) => [c.id, c]))
  const far = new Map<string, number>([[key(a), 0]])
  const by = new Map<string, Cable>()
  const done = new Set<string>()
  const open = [a]
  while (open.length) {
    open.sort((x, y) => far.get(key(y))! - far.get(key(x))!)
    const n = open.pop()!
    const k = key(n)
    if (done.has(k)) continue
    done.add(k)
    if (sameNode(n, b)) break
    if (n.t === 'b' && !through && !sameNode(n, a)) continue
    for (const c of at.get(k) ?? []) {
      const on = sameNode(c.a, n) ? c.b : c.a
      // a hair on for each of them: of two ways as long as one another, the one with fewer stops
      const d = far.get(k)! + cableLength(p, c, circuits.get(c.circuitId)) + 0.001
      if (d >= (far.get(key(on)) ?? Infinity)) continue
      far.set(key(on), d)
      by.set(key(on), c)
      open.push(on)
    }
  }
  if (!by.has(key(b))) return undefined
  const way: Cable[] = []
  for (let n = b; !sameNode(n, a); ) {
    const c = by.get(key(n))!
    way.unshift(c)
    n = sameNode(c.a, n) ? c.b : c.a
  }
  return way
}

/**
 * The cables that go from one place to another, in turn: along a circuit that they are both on where there is one, and otherwise
 * whatever way there is. `other`: the other way round a ring, where there is one. Undefined: nothing goes between them.
 */
export function legBetween(p: Project, a: NodeRef, b: NodeRef, other = false): ID[] | undefined {
  if (sameNode(a, b)) return undefined
  const on = (n: NodeRef) => new Set(p.cables.filter((c) => sameNode(c.a, n) || sameNode(c.b, n)).map((c) => c.circuitId))
  const [there, here] = [on(a), on(b)]
  const long = (way: readonly Cable[]) => way.reduce((n, c) => n + cableLength(p, c, p.circuits.find((x) => x.id === c.circuitId)), 0)
  const best = (left: readonly Cable[]) => {
    const both = [...there].filter((id) => here.has(id)).flatMap((id) => {
      const way = shortest(p, left.filter((c) => c.circuitId === id), a, b, false)
      return way ? [way] : []
    })
    return both.sort((x, y) => long(x) - long(y))[0] ?? shortest(p, left, a, b, false) ?? shortest(p, left, a, b, true)
  }
  const first = best(p.cables)
  if (!first || !other) return first?.map((c) => c.id)
  const gone = new Set(first)
  return best(p.cables.filter((c) => !gone.has(c)))?.map((c) => c.id)
}

/** The cables of a leg as they are now: where one has been taken out or put in since, the way is found again. */
export function cablesOf(p: Project, l: Pick<Leg, 'a' | 'b' | 'cables'>): ID[] {
  const there = new Set(p.cables.map((c) => c.id))
  return l.cables.length && l.cables.every((id) => there.has(id)) ? l.cables : (legBetween(p, l.a, l.b) ?? l.cables.filter((id) => there.has(id)))
}

// ───────────────────────── what it comes to on the drawing ─────────────────────────

/** Something written beside a thing: its readings, one under the other. */
export interface Tag {
  key: string
  on: About
  say: string[]
}
/** What is lit up on the drawing, by what it is there. */
export interface Lights {
  points: ReadonlySet<ID>
  boards: ReadonlySet<ID>
  assets: ReadonlySet<ID>
  cables: ReadonlySet<ID>
  rooms: ReadonlySet<ID>
  walls: ReadonlySet<ID>
  /** Where each leg that is lit starts and ends. */
  ends: readonly NodeRef[]
  /** The rest of what is built and laid out, each at one place. */
  marks: readonly Target[]
  tags: readonly Tag[]
  places: readonly Place[]
  /** Of what is fitted and wired there is only this to be seen. */
  only?: { points: ReadonlySet<ID>; boards: ReadonlySet<ID>; assets: ReadonlySet<ID> }
}

export const nodeCalled = (p: Project, n: NodeRef): string => {
  if (n.t === 'b') return p.boards.find((x) => x.id === n.id)?.name ?? '—'
  const x = p.points.find((q) => q.id === n.id)
  return x ? x.label || kindName(x.kind) || pointKind(x.kind).label : '—'
}

/** Where a tag goes: the readings of a circuit are at the board that it starts from. */
export const tagAt = (p: Project, on: About): Target | undefined => {
  const board = on.t === 'circuit' ? p.circuits.find((c) => c.id === on.id)?.boardId : undefined
  return board ? { t: 'board', id: board } : subjectOf(p, on)?.target
}

export function lightsOf(p: Project, lit: readonly Lit[], alone = false): Lights {
  const sets = { points: new Set<ID>(), boards: new Set<ID>(), assets: new Set<ID>(), cables: new Set<ID>(), rooms: new Set<ID>(), walls: new Set<ID>() }
  const only = { points: new Set<ID>(), boards: new Set<ID>(), assets: new Set<ID>() }
  const marks: Target[] = []
  const ends = new Map<string, NodeRef>()
  const tags = new Map<string, Tag>()
  const places: Place[] = []
  const end = (n: NodeRef) => (n.t === 'b' ? only.boards : only.points).add(n.id)
  const along = (ids: readonly ID[]) => {
    for (const id of ids) {
      sets.cables.add(id)
      const c = p.cables.find((x) => x.id === id)
      if (c) for (const n of [c.a, c.b]) end(n)
    }
  }
  const light = (on: About & { id: ID }, ring: boolean) => {
    const put = (to: 'points' | 'boards' | 'assets', id: ID) => {
      if (ring) sets[to].add(id)
      only[to].add(id)
    }
    if (on.t === 'point') put('points', on.id)
    else if (on.t === 'board') put('boards', on.id)
    else if (on.t === 'asset') {
      // the record of a column or a board is drawn as that column or board
      const a = p.assets.find((x) => x.id === on.id)
      if (a?.pointId) put('points', a.pointId)
      else if (a?.boardId) put('boards', a.boardId)
      else put('assets', on.id)
    } else if (on.t === 'cable') {
      if (ring) along([on.id])
    } else if (on.t === 'circuit') {
      const c = p.circuits.find((x) => x.id === on.id)
      if (c && !ring) only.boards.add(c.boardId)
      if (!ring) return
      along(p.cables.filter((x) => x.circuitId === on.id).map((x) => x.id))
      for (const x of p.points) if (x.circuitId === on.id) only.points.add(x.id)
    } else if (on.t === 'room') {
      if (ring) sets.rooms.add(on.id)
    } else if (on.t === 'wall') {
      if (ring) sets.walls.add(on.id)
    } else if (ring) {
      const t = subjectOf(p, on)?.target
      if (t) marks.push(t)
    }
  }
  for (const x of lit) {
    if (x.t === 'thing') {
      if (canLight(x.on)) light(x.on, true)
    } else if (x.t === 'leg') {
      along(cablesOf(p, x))
      for (const n of [x.a, x.b]) {
        end(n)
        ends.set(key(n), n)
      }
    } else if (x.t === 'place') places.push(x)
    else {
      if (canLight(x.on)) light(x.on, false)
      const k = `${x.on.t}:${x.on.id ?? ''}`
      const had = tags.get(k)
      if (had) had.say.push(x.say)
      else tags.set(k, { key: k, on: x.on, say: [x.say] })
    }
  }
  return { ...sets, ends: [...ends.values()], marks, tags: [...tags.values()], places, ...(alone && lit.length ? { only } : {}) }
}

/** Where a place is. With nothing said of how high it is, it is as high as what is to go there usually is. */
export function spotOfPlace(p: Project, x: Pick<Place, 'at' | 'kind'>): Placed {
  const k = x.kind ? pointKind(x.kind) : undefined
  const loc = findLevel(p, x.at.buildingId, x.at.levelId)
  const usual = !k ? MARK_H : k.mount === 'ceiling' && loc && !loc.b.grounds ? headAt(loc.b, loc.l, v(x.at.x, x.at.y)) : k.h
  return { ...x.at, h: x.at.h ?? usual, angle: 0 }
}
/** What is written beside the letter of a place: what is to go there, and anything that is said of it. */
export const placeSays = (x: Pick<Place, 'kind' | 'say'>): string => [x.kind && kindName(x.kind), x.say?.trim().split('\n')[0]].filter(Boolean).join(': ')

/** What one of them is, in words: as it is called now, or where it is not on this copy as it was called then. */
export function litCalled(p: Project | null | undefined, x: Lit): string {
  if (x.t === 'place') return `${x.letter}${x.kind ? `: ${kindName(x.kind).toLowerCase()}` : ''}${x.say ? `${x.kind ? ',' : ':'} ${x.say}` : ''}`
  if (x.t === 'leg') {
    const there = (n: NodeRef) => !!p && (n.t === 'b' ? p.boards : p.points).some((q) => q.id === n.id)
    return p && there(x.a) && there(x.b) ? `${nodeCalled(p, x.a)} to ${nodeCalled(p, x.b)}` : x.name || 'A cable'
  }
  const s = p ? subjectOf(p, x.on) : undefined
  const name = (x.on.t === 'cable' ? s?.name.replace(/^Cable: /, '') : s?.name) || x.name || ''
  return x.t === 'reading' ? [x.say, name].filter(Boolean).join(', ') : name || 'Something that has gone'
}

/** The letter that the next place goes by. */
export function nextPlace(lit: readonly Lit[]): string {
  const had = new Set(lit.flatMap((x) => (x.t === 'place' ? [x.letter] : [])))
  return [...'ABCDEFGHJKLMNPQRSTUVWXYZ'].find((c) => !had.has(c)) ?? String(had.size + 1)
}

/** What a scene is about, for whoever has only its words: the first thing that is pointed out in it. */
export const firstOn = (lit: readonly Lit[]): { on: About; at?: Note['at'] } | undefined => {
  const x = lit.find((y) => y.t === 'thing') ?? lit.find((y) => y.t === 'leg') ?? lit[0]
  if (!x) return undefined
  if (x.t === 'place') return { on: { t: 'level', id: x.at.levelId }, at: x.at }
  if (x.t === 'leg') return x.cables[0] ? { on: { t: 'cable', id: x.cables[0] } } : undefined
  return { on: x.on }
}

// ───────────────────────── where it is looked at from ─────────────────────────

/** Where the plan is looked at from for all that is pointed out to be in sight, with some of what is round it: on the storey that has most of it. */
export function planOf(p: Project, lit: readonly Lit[]): Extract<Looked, { mode: '2d' }> | undefined {
  const at: { buildingId: ID; levelId: ID; x: number; y: number }[] = []
  const put = (x: { buildingId: ID; levelId: ID; x: number; y: number } | undefined) => x && at.push(x)
  const node = (n: NodeRef | undefined) => n && put(n.t === 'b' ? p.boards.find((x) => x.id === n.id) : p.points.find((x) => x.id === n.id))
  const cable = (id: ID) => {
    const c = p.cables.find((x) => x.id === id)
    node(c?.a)
    node(c?.b)
  }
  const built = (pts: (l: Level) => readonly Vec2[] | undefined) => {
    for (const b of p.buildings) for (const l of b.levels) for (const q of pts(l) ?? []) put({ buildingId: b.id, levelId: l.id, x: q.x, y: q.y })
  }
  for (const x of lit) {
    if (x.t === 'place') put(x.at)
    else if (x.t === 'leg') {
      node(x.a)
      node(x.b)
      for (const id of cablesOf(p, x)) cable(id)
    } else {
      const { t, id } = x.on
      if (!id) continue
      if (t === 'point') node({ t: 'p', id })
      else if (t === 'board') node({ t: 'b', id })
      else if (t === 'asset') put(p.assets.find((q) => q.id === id))
      else if (t === 'cable') cable(id)
      else if (t === 'circuit') {
        node({ t: 'b', id: p.circuits.find((c) => c.id === id)?.boardId ?? '' })
        for (const q of p.points) if (q.circuitId === id) put(q)
      } else if (t === 'room') built((l) => l.rooms.find((r) => r.id === id)?.poly)
      else if (t === 'wall') built((l) => l.walls.flatMap((w) => (w.id === id ? [w.a, w.b] : [])))
      else if (t === 'opening') built((l) => l.openings.filter((o) => o.id === id))
    }
  }
  const n = new Map<ID, number>()
  for (const q of at) n.set(q.levelId, (n.get(q.levelId) ?? 0) + 1)
  const level = [...n].sort((a, b) => b[1] - a[1])[0]?.[0]
  const its = at.filter((q) => q.levelId === level)
  if (!its.length) return undefined
  const [xs, ys] = [its.map((q) => q.x), its.map((q) => q.y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return { mode: '2d', buildingId: its[0].buildingId, levelId: level!, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(5, x1 - x0 + 3), h: Math.max(4, y1 - y0 + 3) }
}

const near = (a: readonly number[], b: readonly number[], by: number) => a.every((x, i) => Math.abs(x - b[i]) <= by)
/** Whether two places to look from are as good as the same. `all`: with as much to be seen from them as well, which goes by the shape of the screen and by where the words are. */
export function sameLook(a: Looked | undefined, b: Looked | undefined, all = false): boolean {
  if (!a || !b) return a === b
  if (all && a.mode !== 'wall' && b.mode !== 'wall' && (Math.abs((a.h ?? 0) - (b.h ?? 0)) > (a.h ?? 0) * 0.05 || Math.abs((a.w ?? 0) - (b.w ?? 0)) > (a.w ?? 0) * 0.05)) return false
  if (a.mode === '2d' && b.mode === '2d') return a.buildingId === b.buildingId && a.levelId === b.levelId && (a.face ?? 'plan') === (b.face ?? 'plan') && near([a.x, a.y], [b.x, b.y], a.w * 0.02) && Math.abs(a.w - b.w) <= a.w * 0.02
  if (a.mode === 'wall' && b.mode === 'wall') return a.buildingId === b.buildingId && a.levelId === b.levelId && near([a.wall.a.x, a.wall.a.y, a.wall.b.x, a.wall.b.y], [b.wall.a.x, b.wall.a.y, b.wall.b.x, b.wall.b.y], 0.01)
  if ((a.mode === '3d' || a.mode === 'walk') && b.mode === a.mode) return a.levelId === b.levelId && !!a.whole === !!b.whole && near(a.eye, b.eye, 0.06) && near(a.to, b.to, 0.12)
  return false
}

/** Anything at all, in a few letters: for telling whether it is still as it was. */
export function inShort(x: unknown): string {
  let n = 5381
  for (const c of JSON.stringify(x) ?? '') n = (Math.imul(n, 33) ^ c.charCodeAt(0)) >>> 0
  return n.toString(36)
}
/** What a picture of a scene comes to, in a few letters: where it is looked at from, and what is pointed out. */
export function showsOf(s: Pick<ExplainStep, 'from' | 'lit' | 'alone'>): string {
  const f = s.from
  const near = (...n: (number | undefined)[]) => n.map((x) => (x === undefined ? '' : Math.round(x * 20)))
  const from = !f ? '' : f.mode === '2d' ? [f.levelId, f.face, near(f.x, f.y, f.w)] : f.mode === 'wall' ? [f.levelId, near(f.wall.a.x, f.wall.a.y, f.wall.b.x, f.wall.b.y)] : [f.mode, f.levelId, f.whole, near(...f.eye, ...f.to)]
  // (what it goes by in the list, and what it was called then, are not in the picture)
  const lit = s.lit?.map((x) => ({ ...x, id: '', name: '' }))
  return inShort([from, lit, !!s.alone])
}
/** Its picture shows something else than it does now. One from before this was kept has the picture that was taken for it, until something is changed in it. */
export const isStale = (s: Pick<ExplainStep, 'from' | 'lit' | 'alone' | 'shows' | 'view'>): boolean => s.view !== 'photo' && (s.shows === undefined ? !!s.lit : s.shows !== showsOf(s))
/** Somebody has drawn on its picture themselves: there is more on it than the one ring that used to go round what a scene is about. */
export const isMarked = (s: Pick<ExplainStep, 'marks'>): boolean => s.marks.length > 1 || s.marks.some((m) => m.t !== 'ring')

// ───────────────────────── where its words are ─────────────────────────

/** The least that the words take up, in dots. */
export const LEAST = { w: 236, h: 132 }
/** And how far from the edge of the drawing they are kept. */
const EDGE = 8
const held = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), n))

/** Narrower than this and there is no room for them beside what they are about. */
export const shapeOf = (w: number): keyof PanelPlaces => (w < 500 ? 'narrow' : 'wide')
/** Where the words start out: at the bottom across a narrow screen, and in the corner where the tools were on a wide one. */
export const panelFor = (w: number, h: number): PanelAt => (shapeOf(w) === 'narrow' ? { x: 0.5, y: 1, w: 1, h: 0.44 } : { x: h < 420 ? 1 : 0, y: 0, w: Math.min(0.46, 340 / w), h: Math.min(1, 300 / h) })

/** Their box in a drawing that size, in dots. */
export function panelBox(at: PanelAt, w: number, h: number): PanelBox {
  const wide = Math.round(held(at.w * w, Math.min(LEAST.w, w - EDGE * 2), w - EDGE * 2))
  const high = Math.round(held(at.h * h, Math.min(LEAST.h, h - EDGE * 2), h - EDGE * 2))
  return { w: wide, h: high, x: Math.round(EDGE + held(at.x, 0, 1) * (w - EDGE * 2 - wide)), y: Math.round(EDGE + held(at.y, 0, 1) * (h - EDGE * 2 - high)) }
}
export interface PanelBox {
  x: number
  y: number
  w: number
  h: number
}
/** Their box once it has been dragged so far, or pulled by some of its edges: 'n' for the top one, 'e', 's' and 'w'. It stays inside the drawing, and no smaller than can be read. */
export function pulled(b: PanelBox, edges: string, dx: number, dy: number, w: number, h: number): PanelBox {
  if (!edges) return { ...b, x: held(b.x + dx, EDGE, w - EDGE - b.w), y: held(b.y + dy, EDGE, h - EDGE - b.h) }
  const out = { ...b }
  const [least, low] = [Math.min(LEAST.w, w - EDGE * 2), Math.min(LEAST.h, h - EDGE * 2)]
  if (edges.includes('e')) out.w = held(b.w + dx, least, w - EDGE - b.x)
  if (edges.includes('s')) out.h = held(b.h + dy, low, h - EDGE - b.y)
  if (edges.includes('w')) {
    out.x = Math.min(held(b.x + dx, EDGE, b.x + b.w - least), b.x + b.w - least)
    out.w = b.x + b.w - out.x
  }
  if (edges.includes('n')) {
    out.y = Math.min(held(b.y + dy, EDGE, b.y + b.h - low), b.y + b.h - low)
    out.h = b.y + b.h - out.y
  }
  return out
}
/** And the other way about, for a box that has been put somewhere. */
export function panelFrom(b: PanelBox, w: number, h: number): PanelAt {
  const [wide, high] = [w - EDGE * 2 - b.w, h - EDGE * 2 - b.h]
  const part = (n: number) => Math.round(held(n, 0, 1) * 1000) / 1000
  return { x: wide > 1 ? part((b.x - EDGE) / wide) : 0.5, y: high > 1 ? part((b.y - EDGE) / high) : 0.5, w: part(b.w / w), h: part(b.h / h) }
}
