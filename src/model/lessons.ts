// A lesson for somebody learning the trade: slides of words, each shown live on one of the example builds (src/model/examples). There are
// names in it and no ids, since a build is made afresh each time, and no pictures: they are drawn as it is looked at. Whoever wrote it, it is
// read here (`readLesson`), and what is not on the build, or cannot be drawn, is said in words.
//
// HOW ONE IS WRITTEN
// - It is a file of its own, src/model/lessons/<sort>/<name>.ts, and is in the app once it is there: there is no list to put it in. The name
//   of the file is what the lesson goes by for good, and the folder is its sort. It is `export default { … } satisfies Written`.
// - 6 to 12 slides. The first says what it is for, what is needed and what has to be dead. Then one thing to a slide: what to do with the
//   hands, and what is seen. Then what it should read, and what it means when it does not. The last is "Before you finish", in 3 to 5 points.
// - `words` are read in at most 60 of them, and in at most 40 where the slide has a view and a drawing both. A line that begins "- " is a point.
// - `look` is the build behind it, `on` what is ringed there by name, and `show` what is in the hands (src/model/shows.ts, src/learn/Show.tsx).
//   A slide has to have a look or a show. Where it is something held, measured or wired, it has a show.
// - No figure is typed in that the app can work out: `{zs: Cooker}` in any words comes out as "0.46 Ω", from the build. See FIGURES.
// - `check` is what it should read or look like, `warn` what can hurt somebody, and `ask` a question: two in a lesson at most, none before slide 3.
// lessons.test.ts reads every one of them on its build, and says slide by slide what is wrong with it.

import { nameKey, roomNamed, sideOfRoom, wallsOf } from '../ai/where'
import { deviceShort, readingText } from '../elec/bs7671'
import { cableSize, sizeText } from '../elec/cables'
import { calcAll, calcCircuit, pointExpectations, r1r2Read, type CircuitResult, zeOf } from '../elec/calc'
import { roomForItem } from '../geom/geom'
import { kindName, POINT_KIND } from './catalog'
import { EXAMPLES, type Example } from './examples'
import { bag, type Bag, type Reading, readShow, readsRight, type Show, SHOWS, type Sums } from './shows'
import type { Target } from './store'
import type { Asset, Building, Circuit, Level, Point, Project } from './types'

export const SORTS = ['safety', 'testing', 'installing', 'faults', 'app'] as const
export type Sort = (typeof SORTS)[number]
export const SORT_NAME: Record<Sort, string> = { safety: 'Working safely', testing: 'Testing', installing: 'Installing', faults: 'Finding faults', app: 'Using the app' }
export type Hard = 1 | 2 | 3
export const LEVEL_NAME: Record<Hard, string> = { 1: 'Starting out', 2: 'Some experience', 3: 'Nearly qualified' }

export type Side = 'top' | 'right' | 'bottom' | 'left'
const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left']

/** Something on the build, by name. `n`: which one, where there are several of the name: from the left on the plan, and then from the top. */
export interface Which {
  t: 'room' | 'item' | 'board' | 'circuit' | 'asset' | 'door' | 'window' | 'stairs'
  name?: string
  room?: string
  floor?: string
  building?: string
  n?: number
}
const KINDS = ['room', 'item', 'board', 'circuit', 'asset', 'door', 'window', 'stairs'] as const

interface Place {
  building?: string
  floor?: string
}
/** What is behind the words. The first three are one 3D view, which goes from the one to the next: `on` with a circuit in it shows its cables there. The rest are drawn flat. */
export type Look =
  /** From straight above: a floor of a building, or one room of it. */
  | ({ view: 'plan'; room?: string } & Place)
  /** From outside, from one side of the plan: into a floor, or `whole`, with its roof on. */
  | ({ view: '3d'; from?: Side; whole?: true } & Place)
  /** Stood in a room. With something in `on` and no `towards`, stood in front of the first of those. */
  | ({ view: 'room'; room: string; towards?: Side } & Place)
  /** One wall of a room from the front, to scale, with what is on it and the cables in it. `zones`: where a cable may be hidden. */
  | ({ view: 'wall'; room: string; towards: Side; zones?: true } & Place)
  /** The front of a board. `off`: what is switched off, by the names of the circuits, or "main". `locked`: with a lock and a tag on those. A circuit in `on` is ringed, and the board itself is its main switch. */
  | { view: 'board'; board?: string; off?: string[]; locked?: true }
  /** One circuit drawn out: from the board to each thing on it. */
  | { view: 'diagram'; circuit: string }
  /** A certificate of the build, as it is printed. `find`: words on it, which it is opened at and which are ringed. `read`: figures in the same row as those, to be ringed in their place. */
  | { view: 'certificate'; form: string; find?: string; read?: string[] }
export type View = Look['view']

/** What each view takes, and how it is told of to whoever writes one. */
const VIEWS: Record<View, { takes: readonly string[]; rule: string }> = {
  plan: { takes: ['building', 'floor', 'room'], rule: 'a floor from above, or one room of it' },
  '3d': { takes: ['building', 'floor', 'from', 'whole'], rule: 'a floor from outside, with the lid off; from: which side of the plan; whole: true, all of the building with its roof on' },
  room: { takes: ['building', 'floor', 'room', 'towards'], rule: 'stood in the room; towards: which wall. With something in on, leave towards out: they are stood in front of it' },
  wall: { takes: ['building', 'floor', 'room', 'towards', 'zones'], rule: 'one wall of the room from the front, to scale, with the cables in it; towards has to be there; zones: true, where a cable may be hidden' },
  board: { takes: ['board', 'off', 'locked'], rule: 'the front of a board; off: the circuits that are switched off, by name, or "main"; locked: true, with a lock and a tag on them' },
  diagram: { takes: ['circuit'], rule: 'one circuit drawn out, from its board to each thing on it' },
  certificate: { takes: ['form', 'find', 'read'], rule: 'a certificate of the build, by its form; find: words on it to open it at, as the name of a circuit; read: up to 6 figures in the row of those words to ring instead, as ["{read zs: Cooker}"]' },
}
const names = <T extends object>(x: T) => Object.keys(x) as (keyof T & string)[]
export const VIEW_NAMES = names(VIEWS)
/** The ones that are a place in the 3D view. */
export const isSolid = (l: Look | undefined): l is Extract<Look, { view: 'plan' | '3d' | 'room' }> => l?.view === 'plan' || l?.view === '3d' || l?.view === 'room'

export interface Ask {
  q: string
  answers: string[]
  /** Which of them, from 1. */
  right: number
  why: string
}
export interface Slide {
  title: string
  words: string
  look?: Look
  on?: Which[]
  show?: Show
  check?: string
  warn?: string
  ask?: Ask
}
/** One as it is written in a file: what it goes by and its sort are where the file is. */
export interface Written {
  title: string
  /** What somebody can do after it, in a line. */
  about: string
  level: Hard
  build: Example['id']
  /** Which slide it is known by in a list, from 1. Left out, the first with something in the hands, or else the first with a view. */
  cover?: number
  slides: Slide[]
}
export interface Lesson extends Written {
  id: string
  sort: Sort
  /** One that has been changed is another version of it, and is approved afresh. */
  v: number
}

export const LEAST = { slides: 6 }
export const MOST = { slides: 12, title: 80, about: 200, words: 600, short: 300, on: 6, asks: 2, answers: 4, answer: 120, letters: 60000 }
/** No question is asked before this slide: there has been nothing to ask about. */
export const FIRST_ASK = 3

/** About how long one takes to read and look at, in whole minutes: a word at an easy pace, and a while for each picture and each question. */
export function minutesOf(x: Pick<Lesson, 'slides'>): number {
  const read = (s: Slide) => [s.title, s.words, s.check, s.warn, s.ask?.q, ...(s.ask?.answers ?? [])].join(' ').split(/\s+/).length
  return Math.max(1, Math.round(x.slides.reduce((n, s) => n + read(s) / 150 + 0.2 + (s.ask ? 0.3 : 0), 0)))
}
/** The slide that it is known by in a list, counted from nothing. */
export function coverOf({ cover, slides }: Pick<Written, 'cover' | 'slides'>): number {
  if (cover && slides[cover - 1]) return cover - 1
  const at = [slides.findIndex((s) => s.show && s.show.t !== 'kit' && s.show.t !== 'table'), slides.findIndex((s) => s.look), 0]
  return at.find((i) => i >= 0)!
}

// ───────────────────────── Typed in ─────────────────────────

/** Every word of something, whatever it is in. */
export const allSaid = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(allSaid) : [])
const AMOUNT = /\d[\d.,]*\s?(?:MΩ|kΩ|mΩ|Ω|ohms?|kV|V|volts?|kA|mA|A|amps?|kW|W|ms|s|seconds?|min|minutes?|hours?|days?|weeks?|months?|years?|mm²|mm2|mm|m|metres?|%|°C)(?![\p{L}\p{N}²])/gu
const RULE = /\bBS(?: EN)?(?: IEC)? \d[\d-]*(?::\d+)?|\b(?:Regulation|Table|Section|Appendix|Part|Chapter|Guidance Note) \d[\d.]*[A-Z]?|\bPart [A-Z]\b|\b\d{3}\.\d+(?:\.\d+)*/g
/** The figures and the numbers of regulations that were typed into one, by the slide that each is on. The app worked out none of them, so they are only as right as whoever typed them. */
export const typedIn = (slides: readonly Slide[]): { n: number; said: string[] }[] =>
  slides.flatMap((s, i) => {
    const words = allSaid({ ...s, look: undefined, on: undefined }).join('\n').replace(BRACES, ' ')
    const said = [...new Set([...words.matchAll(AMOUNT), ...words.matchAll(RULE)].map((m) => m[0].trim()))]
    return said.length ? [{ n: i + 1, said }] : []
  })

// ───────────────────────── Found on the build ─────────────────────────

type At = { b: Building; l: Level }
const some = (of: string[], most = 24) => {
  const all = [...new Set(of.filter(Boolean))]
  return all.slice(0, most).join(', ') + (all.length > most ? ` and ${all.length - most} more` : '')
}
/** The floors that are meant. A string: why there are none, and what there is. */
export function floorsOf(p: Project, { building, floor }: Place): At[] | string {
  const of = p.buildings.filter((b) => !building || nameKey(b.name) === nameKey(building))
  if (!of.length) return `there is no building called ${building}. There is ${some(p.buildings.map((b) => b.name))}`
  const all = of.flatMap((b) => b.levels.map((l) => ({ b, l })))
  const on = floor ? all.filter(({ l }) => nameKey(l.name) === nameKey(floor)) : all
  return on.length ? on : `there is no floor called ${floor}. There is ${some(all.map(({ l }) => l.name))}`
}
const roomOn = (at: At[], name: string): (At & { id: string }) | undefined => {
  for (const x of at) if (x.l.rooms.some((r) => nameKey(r.name) === nameKey(name))) return { ...x, id: roomNamed(x.l, name)!.id }
  for (const x of at) {
    const r = roomNamed(x.l, name)
    if (r) return { ...x, id: r.id }
  }
}
/** A door is in the wall of a room, not in the room. */
const inWallOf = (l: Level, id: string, o: { x: number; y: number }) => {
  const poly = l.rooms.find((r) => r.id === id)?.poly ?? []
  return poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length]
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const s = ((o.x - a.x) * (b.x - a.x) + (o.y - a.y) * (b.y - a.y)) / len
    return s > 0 && s < len && Math.abs((o.x - a.x) * (b.y - a.y) - (o.y - a.y) * (b.x - a.x)) / len < 0.2
  })
}

/** By its own name, or by part of it where only one has that. `n`: which of several. */
function called<T extends { name: string }>(all: readonly T[], what: string, name: string, n?: number): T | string {
  const k = nameKey(name)
  const same = all.filter((x) => nameKey(x.name) === k)
  const like = same.length ? same : all.filter((x) => k && nameKey(x.name).includes(k))
  if (!like.length) return `there is no ${what} called ${name}. There is ${some(all.map((x) => x.name), 40)}`
  if (like.length > 1 && !n) return `there are ${like.length} called ${name}: ${some(like.map((x) => x.name))}. Say n`
  return like[(n ?? 1) - 1] ?? `there are only ${like.length} called ${name}`
}
export const circuitOf = (p: Project, name: string, n?: number): Circuit | string => called(p.circuits, 'circuit', name, n)

/** The very thing that is meant, on the build as it is now. A string: why not, and what there is instead. */
export function findOn(p: Project, w: Which): Target | string {
  if (w.t === 'circuit' || w.t === 'board') {
    const got = w.t === 'board' ? called(p.boards, 'board', w.name ?? '', w.n) : circuitOf(p, w.name ?? '', w.n)
    return typeof got === 'string' ? got : { t: w.t, id: got.id }
  }
  const at = floorsOf(p, w)
  if (typeof at === 'string') return at
  const rooms = () => some(at.flatMap(({ l }) => l.rooms.map((q) => q.name)), 40)
  if (w.t === 'room') {
    const r = roomOn(at, w.name ?? w.room ?? '')
    return r ? { t: 'room', id: r.id } : `there is no room called ${w.name ?? w.room}. There is ${rooms()}`
  }
  const room = w.room ? roomOn(at, w.room) : undefined
  if (w.room && !room) return `there is no room called ${w.room}. There is ${rooms()}`
  const here = room ? [room] : at
  const where = w.room ? ` in the ${w.room}` : ''
  const inIt = (l: Level, q: { x: number; y: number; h?: number; angle?: number }) => !room || roomForItem(l, q as never)?.id === room.id
  const all = here.flatMap(({ l }, floor): { id: string; names: string[]; x: number; y: number; floor: number }[] => {
    if (w.t === 'stairs') return l.stairs.map((s) => ({ id: s.id, names: [s.name, 'stairs'], x: s.x, y: s.y, floor }))
    if (w.t === 'door' || w.t === 'window') return l.openings.filter((o) => (w.t === 'window') === (o.kind === 'window') && o.kind !== 'gap' && (!room || inWallOf(l, room.id, o))).map((o) => ({ id: o.id, names: [o.kind], x: o.x, y: o.y, floor }))
    if (w.t === 'asset') return p.assets.filter((a) => a.levelId === l.id && inIt(l, a)).map((a) => ({ id: a.id, names: [a.name, a.tag], x: a.x, y: a.y, floor }))
    return p.points.filter((q) => q.levelId === l.id && inIt(l, q)).map((q) => ({ id: q.id, names: [q.label ?? '', kindName(q.kind), POINT_KIND[q.kind]?.label ?? '', q.kind], x: q.x, y: q.y, floor }))
  })
  const k = nameKey(w.name ?? w.t)
  const exact = all.filter((x) => x.names.some((n) => nameKey(n) === k))
  const got = (exact.length ? exact : all.filter((x) => x.names.some((n) => n && nameKey(n).includes(k)))).sort((a, b) => a.floor - b.floor || a.x - b.x || a.y - b.y)
  if (!got.length) return `there is no ${w.name ?? w.t}${where}. There is ${some(all.map((x) => x.names.find(Boolean)!)) || 'nothing of that sort'}`
  if (got.length > 1 && !w.n) return `there are ${got.length} called ${w.name ?? w.t}${where}: say n, from the left`
  const x = got[(w.n ?? 1) - 1]
  return x ? { t: ({ item: 'point', asset: 'asset', door: 'opening', window: 'opening', stairs: 'stair' } as const)[w.t], id: x.id } : `there are only ${got.length} called ${w.name ?? w.t}${where}`
}

// ───────────────────────── Figures, from the build ─────────────────────────

const done = new WeakMap<Project, Map<string, CircuitResult>>()
/** What the app works out for a circuit. Kept: a build that is only looked at does not change. */
function sums(p: Project, c: Circuit): CircuitResult {
  if (Object.isFrozen(p)) return calcAll(p).get(c.id)!
  const all = done.get(p) ?? new Map<string, CircuitResult>()
  if (!done.has(p)) done.set(p, all)
  const r = all.get(c.id) ?? calcCircuit(p, c)
  all.set(c.id, r)
  return r
}
const ohm = (n: number | undefined) => (n === undefined || !isFinite(n) ? undefined : `${n.toFixed(2)} Ω`)
const amps = (n: number | undefined) => (n === undefined || !isFinite(n) ? undefined : `${Number(n.toFixed(1))} A`)
const ka = (n: number | undefined) => (n === undefined || !isFinite(n) ? undefined : `${Number(n.toFixed(2))} kA`)
const part = (n: number | undefined) => (n === undefined || !isFinite(n) ? undefined : `${n.toFixed(1)}%`)
const RING = 'It is not a ring'
type Figure = { say: string } & (
  | { of: 'circuit'; get(r: CircuitResult, p: Project): string | undefined; not?: string }
  | { of: 'item'; get(q: Point, r: CircuitResult, p: Project): string | undefined; not?: string }
  | { of: 'asset'; get(a: Asset): string | undefined; not?: string }
  | { of: 'board'; get(p: Project, id: string): string | undefined }
  | { of: 'build'; get(p: Project): string | undefined }
)
/** What is worked out for one thing on a circuit: what a tester ought to read there, and not at the end of it. */
const there = (p: Project, r: CircuitResult, id: string) => {
  const x = pointExpectations(p, r).get(`p:${id}`)
  return x?.connected ? x : undefined
}
/** Every figure that words can have in them, in braces: `{r1: Sockets — ground floor}`, `{ze}`. The app works it out, or reads it off the build. */
export const FIGURES: Record<string, Figure> = {
  r1: { say: 'the line of a ring, end to end', of: 'circuit', not: RING, get: (r) => ohm(r.ring?.r1) },
  rn: { say: 'its neutral, end to end', of: 'circuit', not: RING, get: (r) => ohm(r.ring?.rn) },
  r2: { say: 'its earth, end to end', of: 'circuit', not: RING, get: (r) => ohm(r.ring?.r2) },
  ln: { say: 'line to neutral at each of its sockets, the ends joined across', of: 'circuit', not: RING, get: (r) => ohm(r.ring?.crossLN) },
  le: { say: 'line to earth at each of its sockets, the ends joined across', of: 'circuit', not: RING, get: (r) => ohm(r.ring?.crossLE) },
  r1r2: { say: 'R1+R2 at the furthest place on it', of: 'circuit', get: (r) => ohm(r1r2Read(r)) },
  zs: { say: 'the Zs to expect there', of: 'circuit', get: (r) => ohm(r.zsExpected) },
  'max zs': { say: 'the most that its Zs may be, by the tables', of: 'circuit', not: 'There is no limit in the tables for its device', get: (r) => ohm(r.zsMax) },
  'max read': { say: 'the most it may be as it is read, at 0.8 of that', of: 'circuit', not: 'There is no limit in the tables for its device', get: (r) => ohm(r.zsMaxMeasured) },
  device: { say: 'its breaker', of: 'circuit', get: (r) => deviceShort(r.circuit.ocpd) },
  rcd: { say: 'its RCD', of: 'circuit', not: 'It has no RCD', get: (r) => (r.circuit.rcd ? `${r.circuit.rcdIdn} mA type ${r.circuit.rcdType}` : undefined) },
  size: { say: 'the size of its cable', of: 'circuit', get: (r) => sizeText(cableSize(r.circuit, undefined)) },
  load: { say: 'the current it is worked out for', of: 'circuit', get: (r) => amps(r.Ib) },
  carries: { say: 'what its cable can carry where it runs', of: 'circuit', get: (r) => amps(r.Iz) },
  drop: { say: 'the volts it loses, as a part of the supply', of: 'circuit', get: (r) => part(r.vdPct) },
  'read r1': { say: 'what was written down for it on the build', of: 'circuit', not: 'It has not been read', get: (r) => ohm(r.circuit.test.r1) },
  'read rn': { say: 'the same', of: 'circuit', not: 'It has not been read', get: (r) => ohm(r.circuit.test.rn) },
  'read r2': { say: 'the same', of: 'circuit', not: 'It has not been read', get: (r) => ohm(r.circuit.test.r2) },
  'read r1r2': { say: 'the same', of: 'circuit', not: 'It has not been read', get: (r) => ohm(r.circuit.test.r1r2) },
  'read zs': { say: 'the same', of: 'circuit', not: 'It has not been read', get: (r) => ohm(r.circuit.test.zs) },
  'read ir': { say: 'the same, line to earth', of: 'circuit', not: 'It has not been read', get: (r) => (r.circuit.test.irLE === undefined ? undefined : `${readingText('ir', r.circuit.test.irLE).replace('>', 'Over ')} MΩ`) },
  'read rcd': { say: 'the same', of: 'circuit', not: 'It has not been read', get: (r) => (r.circuit.test.rcdMs === undefined ? undefined : `${r.circuit.test.rcdMs} ms`) },
  'r1r2 at': { say: 'R1+R2 at one thing on its circuit, as a socket', of: 'item', get: (q, r, p) => ohm(there(p, r, q.id)?.r1r2) },
  'zs at': { say: 'the Zs to expect at it', of: 'item', get: (q, r, p) => ohm(there(p, r, q.id)?.zs) },
  'read r1r2 at': { say: 'what was written down at it on the build', of: 'item', not: 'It has not been read there', get: (q) => ohm(q.test?.r1r2) },
  'read zs at': { say: 'the same', of: 'item', not: 'It has not been read there', get: (q) => ohm(q.test?.zs) },
  'number of': { say: 'the number on an asset', of: 'asset', not: 'It has none', get: (a) => a.tag || undefined },
  'watts of': { say: 'what an appliance takes', of: 'asset', not: 'That is not known', get: (a) => (a.elec?.watts ? `${a.elec.watts} W` : undefined) },
  'amps of': { say: 'the same at 230 V, in amps', of: 'asset', not: 'That is not known', get: (a) => (a.elec?.watts ? `${Number((a.elec.watts / 230).toFixed(a.elec.watts < 230 ? 2 : 1))} A` : undefined) },
  'fuse of': { say: 'the fuse for its plug', of: 'asset', not: 'That is not known', get: (a) => amps(a.elec?.fuse) },
  'read earth of': { say: 'its earth, at its last test', of: 'asset', not: 'It has not been read', get: (a) => ohm(a.pat[0]?.earthOhm) },
  'read ir of': { say: 'its insulation, the same', of: 'asset', not: 'It has not been read', get: (a) => (a.pat[0]?.irMOhm === undefined ? undefined : `${readingText('ir', a.pat[0].irMOhm).replace('>', 'Over ')} MΩ`) },
  zdb: { say: 'the loop at a board', of: 'board', get: (p, id) => ohm(p.boards.find((b) => b.id === id)?.zdb) },
  ipf: { say: 'the fault current at a board', of: 'board', get: (p, id) => ka(p.boards.find((b) => b.id === id)?.ipf) },
  ze: { say: 'the loop outside the building', of: 'build', get: (p) => ohm(zeOf(p).z) },
  pfc: { say: 'the fault current where the supply comes in', of: 'build', get: (p) => ka(p.supply.pfc) },
  supply: { say: 'how it is earthed', of: 'build', get: (p) => p.supply.earthing },
  fuse: { say: 'the fuse of the supply', of: 'build', get: (p) => amps(p.supply.fuseRating) },
}
const BRACES = /\{([^{}]*)\}/g

/** One of them. A string that starts with "!" is why it cannot be had. */
function figure(p: Project, said: string): string {
  const [name, ...rest] = said.split(':')
  const f = FIGURES[name.trim().toLowerCase()]
  const of = rest.join(':').trim()
  if (!f) return `!there is no figure called ${name.trim()}. There is ${names(FIGURES).join(', ')}`
  if (f.of === 'build') return f.get(p) ?? `!{${said}}: it is not known on this build`
  if (!of) return `!{${said}}: say which ${f.of}, as {${name.trim()}: ${f.of === 'item' ? 'Hall socket' : f.of === 'asset' ? 'Kettle' : (f.of === 'board' ? p.boards : p.circuits)[0]?.name}}`
  if (f.of === 'item' || f.of === 'asset') {
    const at = findOn(p, { t: f.of, name: of })
    if (typeof at === 'string') return `!${at}`
    if (f.of === 'asset') return f.get(p.assets.find((x) => x.id === at.id)!) ?? `!{${said}}: ${(f.not ?? 'it is not known').toLowerCase()}`
    const q = p.points.find((x) => x.id === at.id)!
    const c = p.circuits.find((x) => x.id === q.circuitId)
    return (c && f.get(q, sums(p, c), p)) ?? `!{${said}}: ${(c ? (f.not ?? 'there is nothing to work it out from') : 'It is on no circuit').toLowerCase()}`
  }
  if (f.of === 'board') {
    const b = called(p.boards, 'board', of)
    return typeof b === 'string' ? `!${b}` : (f.get(p, b.id) ?? `!{${said}}: it has not been read there`)
  }
  const c = circuitOf(p, of)
  return typeof c === 'string' ? `!${c}` : (f.get(sums(p, c), p) ?? `!{${said}}: ${(f.not ?? 'there is nothing to work it out from').toLowerCase()}`)
}
/** Words with every figure in them put in. One that cannot be had is left out. */
export const withFigures = (p: Project, words: string): string => words.replace(BRACES, (_, said: string) => figure(p, said).replace(/^!.*$/s, '—'))

/** The same all through something: a lesson as it is read by whoever is learning. */
export function filled<T>(p: Project, x: T): T {
  if (typeof x === 'string') return withFigures(p, x) as T
  if (Array.isArray(x)) return x.map((y: unknown) => filled(p, y)) as T
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, filled(p, y)])) as T
  return x
}

/** What a drawing of a ring, or of where the current goes, has written beside it. */
export function sumsFor(p: Project, s: Show): Sums | undefined {
  if (s.t !== 'ring' && s.t !== 'path') return undefined
  const c = s.circuit ? circuitOf(p, s.circuit) : undefined
  if (!c || typeof c === 'string') return s.t === 'path' ? { supply: p.supply.earthing } : undefined
  const r = sums(p, c)
  if (s.t === 'ring') return r.ring && { r1: r.ring.r1, rn: r.ring.rn, r2: r.ring.r2 }
  const far = [...pointExpectations(p, r).values()].filter((x) => x.connected).sort((a, b) => b.r1r2 - a.r1r2)[0]
  return { ze: r.zdb, supply: p.supply.earthing, ...(far ? { far1: far.r1, far2: far.r2, zs: far.zs } : {}) }
}

// ───────────────────────── Read, whoever wrote it ─────────────────────────

// nothing that could be a link, or a piece of a page: it is read by people, and never run
const LINK = /https?:|www\.|:\/\/|[<>]|\]\(|javascript:|data:/i

/**
 * One read, field by field, into a new one. `p`: the build that it is shown on, for every name and figure in it to be looked for there. Without
 * it only the shape of the lesson is gone over. What is wrong with it is said slide by slide, and one with anything wrong is not given back.
 */
export function readLesson(x: unknown, p?: Project): { lesson?: Lesson; wrong: string[] } {
  const wrong: string[] = []
  let at = ''
  const r: Reading = {
    say: (what) => void (wrong.length < 24 && !wrong.includes(at + what) && wrong.push(at + what)),
    text(from, key, most, must) {
      const w = typeof from[key] === 'string' ? (from[key] as string).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : ''
      if (!w) return must ? r.say(`${key}: it has to say something`) : undefined
      if (LINK.test(w)) return r.say(`${key}: no links or code, only words`)
      for (const [, said] of w.matchAll(BRACES)) {
        const got = p ? figure(p, said) : FIGURES[said.split(':')[0].trim().toLowerCase()] ? '' : `!there is no figure called ${said.split(':')[0]}. There is ${names(FIGURES).join(', ')}`
        if (got.startsWith('!')) r.say(`${key}: ${got.slice(1)}`)
      }
      const long = (p ? withFigures(p, w) : w).length
      if (long > most) return r.say(`${key} is ${long} letters, and ${most} is the most. Put the rest on a slide of its own`)
      return w
    },
    one: (from, key, of, must) => (of.includes(from[key] as never) ? (from[key] as never) : from[key] === undefined && !must ? undefined : r.say(`${key}: one of ${of.join(', ')}`)),
    only(from, keys, what) {
      const more = Object.keys(from).filter((k) => from[k] !== undefined && !keys.includes(k))
      if (more.length) r.say(`${what ? `${what}: ` : ''}nothing is known of ${more.join(', ').slice(0, 80)}. It takes ${keys.join(', ')}`)
    },
  }
  const o = bag(x)
  const [title, about] = [r.text(o, 'title', MOST.title, true) ?? '', r.text(o, 'about', MOST.about) ?? '']
  const sort = r.one(o, 'sort', SORTS, true) ?? 'testing'
  const level = r.one(o, 'level', [1, 2, 3] as unknown as readonly string[], true) as unknown as Hard | undefined
  const build = r.one(o, 'build', EXAMPLES.map((e) => e.id), true)
  const raw = Array.isArray(o.slides) ? o.slides : []
  if (raw.length < LEAST.slides || raw.length > MOST.slides) r.say(`slides: from ${LEAST.slides} to ${MOST.slides} of them, and there ${raw.length === 1 ? 'is 1' : `are ${raw.length}`}`)
  const slides = raw.slice(0, MOST.slides).map((q, i): Slide => {
    at = `Slide ${i + 1}: `
    const s = bag(q)
    r.only(s, ['title', 'words', 'look', 'on', 'show', 'check', 'warn', 'ask'])
    const [name, words] = [r.text(s, 'title', MOST.title, true) ?? '', r.text(s, 'words', MOST.words, true) ?? '']
    const look = s.look === undefined || s.look === null ? undefined : readLook(bag(s.look), r, p)
    const show = s.show === undefined || s.show === null ? undefined : readShow(s.show, r)
    if (!s.look && !s.show) r.say('it has nothing to look at: give it a look, a show, or both')
    if (show && p) showOn(p, show, r)
    const on = readOn(s.on, r, p)
    if (on.length && !look) r.say('on: there is no look for anything to be ringed on')
    const [check, warn] = [r.text(s, 'check', MOST.short), r.text(s, 'warn', MOST.short)]
    const ask = s.ask === undefined || s.ask === null ? undefined : readAsk(bag(s.ask), r)
    if (ask && i + 1 < FIRST_ASK) r.say(`ask: the first question is on slide ${FIRST_ASK} at the soonest`)
    return { title: name, words, ...(look ? { look } : {}), ...(on.length ? { on } : {}), ...(show ? { show } : {}), ...(check ? { check } : {}), ...(warn ? { warn } : {}), ...(ask ? { ask } : {}) }
  })
  at = ''
  if (slides.filter((s) => s.ask).length > MOST.asks) r.say(`ask: ${MOST.asks} questions in a lesson at the most`)
  if (JSON.stringify(slides).length > MOST.letters) r.say('it is too long to be kept')
  if (wrong.length || !level || !build) return { wrong }
  const id = typeof o.id === 'string' && /^[\w-]{1,60}$/.test(o.id) ? o.id : ''
  const v = typeof o.v === 'number' && o.v >= 1 ? Math.floor(o.v) : 1
  const cover = typeof o.cover === 'number' && slides[o.cover - 1] ? { cover: o.cover } : {}
  return { wrong, lesson: { id, v, title, about, sort, level, build, ...cover, slides } }
}

function readAsk(a: Bag, r: Reading): Ask | undefined {
  r.only(a, ['q', 'answers', 'right', 'why'], 'ask')
  const [q, why] = [r.text(a, 'q', MOST.short, true), r.text(a, 'why', MOST.short, true)]
  const answers = (Array.isArray(a.answers) ? a.answers : []).flatMap((y: unknown) => r.text({ answer: y }, 'answer', MOST.answer, true) ?? [])
  if (answers.length < 2 || answers.length > MOST.answers) return r.say(`ask.answers: from 2 to ${MOST.answers} of them`)
  if (typeof a.right !== 'number' || !answers[a.right - 1]) return r.say('ask.right: which answer is right, from 1')
  return q && why ? { q, answers, right: a.right, why } : undefined
}

function readOn(x: unknown, r: Reading, p?: Project): Which[] {
  const all = Array.isArray(x) ? x : []
  if (all.length > MOST.on) r.say(`on: ${MOST.on} at the most`)
  return all.slice(0, MOST.on).flatMap((e): Which[] => {
    const w = bag(e)
    r.only(w, ['t', 'name', 'room', 'floor', 'building', 'n'], 'on')
    const t = r.one(w, 't', KINDS, true)
    if (!t) return []
    const which: Which = { t, ...Object.fromEntries((['name', 'room', 'floor', 'building'] as const).flatMap((f) => (typeof w[f] === 'string' && w[f] ? [[f, (w[f] as string).slice(0, 80)]] : []))), ...(typeof w.n === 'number' && w.n >= 1 ? { n: Math.floor(w.n) } : {}) }
    const got = p && findOn(p, which)
    if (typeof got === 'string') r.say(got)
    return typeof got === 'string' ? [] : [which]
  })
}

function readLook(k: Bag, r: Reading, p?: Project): Look | undefined {
  const view = r.one(k, 'view', VIEW_NAMES, true)
  if (!view) return undefined
  r.only(k, ['view', ...VIEWS[view].takes], `look, ${view}`)
  const word = (key: string, must?: boolean) => r.text(k, key, 80, must)
  const place = { ...(word('building') ? { building: word('building')! } : {}), ...(word('floor') ? { floor: word('floor')! } : {}) }
  if (view === 'board') {
    const board = word('board')
    const off = (Array.isArray(k.off) ? k.off : []).filter((y): y is string => typeof y === 'string' && !!y)
    const b = p && (board ? called(p.boards, 'board', board) : p.boards[0])
    if (typeof b === 'string') r.say(b)
    else if (p && b)
      for (const c of off) {
        const got = c === 'main' ? undefined : circuitOf({ ...p, circuits: p.circuits.filter((y) => y.boardId === b.id) }, c)
        if (typeof got === 'string') r.say(`on ${b.name} ${got}`)
      }
    if (k.locked === true && !off.length) r.say('look.locked: say what is off, for it to be locked')
    return { view, ...(board ? { board } : {}), ...(off.length ? { off } : {}), ...(k.locked === true ? { locked: true } : {}) }
  }
  if (view === 'diagram') {
    const circuit = word('circuit', true)
    const got = p && circuit ? circuitOf(p, circuit) : undefined
    if (typeof got === 'string') r.say(got)
    return circuit ? { view, circuit } : undefined
  }
  if (view === 'certificate') {
    const [form, find] = [word('form', true), word('find')]
    const read = (Array.isArray(k.read) ? k.read : []).slice(0, MOST.on).flatMap((y: unknown) => r.text({ 'look.read': y }, 'look.read', 80, true) ?? [])
    if (read.length && !find) r.say('look.read: say which row they are in, with find')
    if (p && form && !p.certificates.some((c) => c.formId === form)) r.say(`look.form: there is no ${form} on this build. There is ${some(p.certificates.map((c) => c.formId)) || 'none'}`)
    return form ? { view, form, ...(find ? { find } : {}), ...(find && read.length ? { read } : {}) } : undefined
  }
  const room = word('room', view === 'room' || view === 'wall')
  if (p) {
    const on = room ? findOn(p, { t: 'room', name: room, ...place }) : floorsOf(p, place)
    if (typeof on === 'string') r.say(on)
    else if (room && view === 'wall' && SIDES.includes(k.towards as Side)) {
      const at = p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms)).find((q) => q.id === (on as Target).id)
      if (at && !wallsOf(at).some((f) => sideOfRoom(f) === k.towards)) r.say(`look.towards: the ${room} has no wall on the ${k.towards as Side}`)
    }
  }
  if (view === 'plan') return { view, ...place, ...(room ? { room } : {}) }
  if (view === '3d') {
    const from = r.one(k, 'from', SIDES)
    return { view, ...place, ...(from ? { from } : {}), ...(k.whole === true ? { whole: true } : {}) }
  }
  const towards = r.one(k, 'towards', SIDES, view === 'wall')
  if (!room) return undefined
  if (view === 'room') return { view, ...place, room, ...(towards ? { towards } : {}) }
  return towards && { view, ...place, room, towards, ...(k.zones === true ? { zones: true } : {}) }
}

/** What a drawing says of the build is looked for there too. */
function showOn(p: Project, s: Show, r: Reading) {
  if ((s.t === 'ring' || s.t === 'path') && s.circuit) {
    const c = circuitOf(p, s.circuit)
    if (typeof c === 'string') r.say(c)
    else if (s.t === 'ring' && !sums(p, c).ring) r.say(`show.circuit: ${c.name} is not a ring`)
  }
  if (s.t === 'meter' && s.reads && !readsRight(s.dial, withFigures(p, s.reads))) r.say(`show.reads: ${withFigures(p, s.reads)} is not what a tester set to ${s.dial} says`)
}

// ───────────────────────── How one is written, for the AI ─────────────────────────

/** With a build: what there is on it. With a floor of that: every single thing on it, by name. */
export async function lessonRules(p?: Project, floor?: string): Promise<string> {
  const { describeElectrics, describeFloor } = await import('../ai/describe')
  if (p && floor) {
    const at = floorsOf(p, { floor })
    return typeof at === 'string' ? at : at.map(({ b, l }) => describeFloor(p, b, l)).join('\n\n')
  }
  const how = `A lesson is ${LEAST.slides} to ${MOST.slides} slides on one of the example builds, for somebody learning the trade with a phone in their hand. After it they can do it, know what it should read, and know what can hurt them.
{ title: up to 28 letters, as a longer one is cut off on a phone, about: what they can do after it, in a line, sort: ${SORTS.join(', ')}, level: 1 starting out, 2 some experience, 3 nearly qualified, build, slides }
A slide: { title, words: under 60 words, and never over ${MOST.words} letters, look?, on?, show?, check?, warn?, ask? }. It has a look, a show, or both, and with both the words are under 40. A line of words that begins "- " is a point in a list.
look: what is behind it. { view, … }. view: ${VIEW_NAMES.map((v) => `"${v}" ${VIEWS[v].rule} (takes ${VIEWS[v].takes.join(', ')})`).join('. ')}.
on: what is ringed there, up to ${MOST.on}, by name: { t: ${KINDS.join(', ')}; name, room?, floor?, building?, n? }. n: which one, where there are several of the name: from the left on the plan, then from the top. A circuit on a plan, in 3D or in a room shows its cables.
show: a drawing of what is in the hands. One of:
${names(SHOWS).map((k) => `- ${SHOWS[k].rule}`).join('\n')}
check: what it should read or look like. warn: what can hurt somebody. ask: { q, answers: 2 to ${MOST.answers}, right: which of them, from 1, why }: ${MOST.asks} in a lesson at the most, none before slide ${FIRST_ASK}.
Figures come from the build, never from memory. In any words, {name: which} is put in by the app: ${names(FIGURES).map((k) => `{${k}${FIGURES[k].of === 'build' ? '' : `: ${FIGURES[k].of}`}} ${FIGURES[k].say}`).join('; ')}.
The first slide says what it is for, what is needed and what has to be dead. Then one thing to a slide: what to do, and what they should see. Safe isolation comes first wherever anything is opened. Then what it should read, and what it means when it does not. The last slide is "Before you finish", in 3 to 5 points.
Methods are those of BS 7671 as it is now, Guidance Note 3, HSE GS38 and HSG85. Where firms differ, say what is usual, and that the firm's own way comes first. Plain British words, no names of people, makers or shops, and never "I".
Look at two or three of the slides before you send it, and put right what is not seen well.`
  return `${how}\n\n${p ? `ON THIS BUILD\n${p.buildings.map((b) => `${b.name}: ${b.levels.map((l) => `${l.name} (${l.rooms.map((q) => q.name).join(', ') || 'no rooms'})`).join('; ')}`).join('\n')}\nCertificates: ${p.certificates.map((c) => c.formId).join(', ') || 'none'}\n${describeElectrics(p)}\nTo see everything on a floor by name, ask for rules again with floor.` : `THE BUILDS\n${EXAMPLES.map((b) => `${b.id}: ${b.name}. ${b.say}`).join('\n')}\nAsk for rules again with build, to see what is on one.`}`
}
