// What things are finished in, for the AI. It says a finish by its name, or in whatever words find it, and each is put on by the same
// function as the menu of finishes puts one on with. What became of it is given back in words, and so is what could not be found.

import { levelWalls, norm, sub, v, type WallSeg } from '../geom/geom'
import { roofForm } from '../geom/roof'
import { WALL_FINISH, WALL_FINISHES } from '../model/catalog'
import { finishAt, finishesFor, isFor, isThere, outsideOf, partsOf, putFinish, usedFor, type Finish, type FinishOn, type RoomPart } from '../model/finishing'
import { libOf, thingsIn } from '../model/library'
import { alongWith } from '../model/newer'
import { inWords } from '../model/ops'
import type { SurfaceUse } from '../model/surfaces'
import { findThings } from '../model/thingsearch'
import type { Building, ID, Level, Project, Room, WallFinish } from '../model/types'
import type { PlanBuilding, PlanFloor, Side, WallsSaid } from './plan'
import { nameKey, roomNamed } from './where'

export const PARTS: readonly RoomPart[] = ['floor', 'walls', 'ceiling']
const FROM_IT = new Set(['part', 'floor', 'walls', 'ceiling', 'outside', 'outside_walls', 'cover', 'finish'])
/** Whether anything in what was asked for is to be looked up in the library, which is then fetched first. Nobody waits for it who asked for nothing out of it. */
export function outOfLibrary(x: unknown, called = ''): boolean {
  if (typeof x === 'string') return FROM_IT.has(called) && !WALL_FINISHES.some((w) => w.id === x.trim().toLowerCase())
  if (!x || typeof x !== 'object') return false
  // the walls of each side of the plan are walls
  return Object.entries(x).some(([k, y]) => outOfLibrary(y, Array.isArray(x) || (/walls$/.test(called) && typeof y === 'string') ? called : k))
}

// ───────────────────────── Which one is meant ─────────────────────────

/** For it to have what such a place has by itself. */
const USUAL = /^(the )?(usual|none|nothing|plain|default|ordinary|as it was)( one| finish)?$/i
/** The walls and the ceiling of a room are white by themselves. */
const WHITE = /^((plain|painted|matt|brilliant) )*white( paint| emulsion| painted)*$/i
/** A colour and nothing else: that is paint on the inside of a wall, and render on the outside. */
const COLOUR = /^((very|dark|light|pale|deep|soft|bright|warm|cool|off|sage|olive|sky|royal|painted) )*(white|cream|ivory|magnolia|beige|grey|gray|black|red|orange|yellow|gold|green|blue|navy|purple|pink|brown|teal|turquoise|lilac|burgundy|charcoal)( paint| painted| emulsion| walls?)*$/
/** Glass that is seen through, which a wall is not covered with: it is made of it. */
const GLASS = /^((clear|plain|all|floor to ceiling) )*(glass|glazed)( walls?| panels?)*$/
/** Words that say nothing of what a thing is, and that the library has little of. */
const IDLE = /\b(natural|real|genuine|finish|covering|cladding|walls?|roof(ing)?|ceiling|floor)\b/gi
/** What is said more than anything else, where the library has many of that and which of them is the plain one cannot be told from their names. The first is taken that is meant for what is to be done in it. */
const SAID: [RegExp, ID[]][] = [
  [/^(suspended|false|grid|office)( grid)? ceiling$/, ['ceiling-grid']],
  [/^(wood|wooden|timber)( cladding| boards| floorboards| floor)?$/, ['floor-oak', 'ceiling-boards-pine', 'timber-larch', 'paving-deck']],
  [/^til(es|ed)( floor| walls?| roof)?$/, ['tile-bathroom-white', 'floor-tile-grey', 'roof-clay', 'paving-porcelain']],
  [/^carpet(ed|ing)?( floor)?$/, ['carpet-beige']],
  [/^concrete( floor| path| drive| slab| yard)?$/, ['floor-concrete', 'paving-concrete', 'concrete-panels']],
  [/^(grass|living|green|turf)( roof)?$/, ['ground-lawn', 'roof-sedum']],
  [/^(flat )?((roof |roofing )?felt|felt roof)$/, ['roof-felt']],
]

const first = <A, B>(list: A[], fn: (x: A) => B | undefined): B | undefined => {
  for (const x of list) {
    const got = fn(x)
    if (got !== undefined) return got
  }
}
const listFor = (p: Project | undefined, mine: unknown): Finish[] => {
  const { app, own } = finishesFor(p, mine)
  return [...own, ...app]
}
const nameFor = (p: Project, id: ID): string => libOf(p, id)?.name ?? WALL_FINISH[id as WallFinish]?.label ?? id

/** How light a finish is, by the colour that it comes to from a way off. */
const lightness = (t: Finish) => [0.3, 0.6, 0.1].reduce((n, by, i) => n + by * parseInt(t.spec.base.slice(1 + i * 2, 3 + i * 2), 16), 0)

/** The likeliest of some finishes, by words that are nobody's name for one: the plain one of its sort, a colour by itself, and then whatever has all of the words. */
function guess(fit: Finish[], use: SurfaceUse, said: string): Finish | undefined {
  const key = nameKey(said)
  const usual = SAID.find(([re]) => re.test(key))?.[1] ?? []
  const coats = !COLOUR.test(key) ? [] : use === 'outside' ? ['Render', 'Paint'] : use === 'inside' || use === 'ceiling' ? ['Paint'] : []
  const colour = key.replace(/\b(paint(ed)?|emulsion|walls?)\b/g, ' ').trim()
  const hue = colour.split(' ').at(-1)!
  // the very colour, for there is a red in "rendered"; and all over, not with black timbers across it
  const plainly = (t: Finish) => !/, .* render$/.test(t.name) && ` ${t.name} ${t.words ?? ''} `.toLowerCase().includes(` ${hue} `)
  const coat = (words: string, order?: number) =>
    first(coats, (group) => {
      const some = findThings(fit.filter((t) => t.group === group && plainly(t)), words)
      return order ? [...some].sort((a, c) => (lightness(a) - lightness(c)) * order)[0] : some[0]
    })
  // a dark red that nobody has called dark is the darkest of the reds
  const order = /\b(dark|deep)\b/.test(key) ? 1 : /\b(light|pale|soft)\b/.test(key) ? -1 : undefined
  // no words at all would find everything
  const by = (words: string) => (words.trim() ? findThings(fit, words)[0] : undefined)
  const bare = said.replace(/\b(exposed|flooring)\b/gi, ' ')
  return first(usual, (id) => fit.find((t) => t.id === id)) ?? coat(colour) ?? coat(hue, order) ?? by(bare) ?? by(bare.replace(IDLE, ' '))
}

/** The finish that goes by those words, for something that is to be done in it: by its id, its very name, or the likeliest that has all of them, out of those that are meant for such a thing first. */
function named(p: Project, on: FinishOn, said: string, mine: unknown): { x?: Finish | WallFinish; name: string } | { no: string } {
  const key = nameKey(said)
  const white = on.t === 'room' && on.part !== 'floor'
  const itself = { name: white ? 'plain white' : 'the usual' }
  if (USUAL.test(said)) return itself
  const plain = WALL_FINISHES.find((w) => w.id === key || nameKey(w.label) === key)
  if (plain && on.t === 'building') return { x: plain.id, name: plain.label }
  // a wall that is to be of what all of the rest are in goes by them again
  if (plain && (on.t === 'side' || on.t === 'wall')) {
    const b = p.buildings.find((q) => (on.t === 'side' ? q.id === on.buildingId : q.levels.some((l) => l.walls.some((w) => w.id === on.id))))
    if (b && !b.clad && (b.finish ?? 'brick') === plain.id) return { name: plain.label }
  }
  const wall = on.t === 'building' || on.t === 'side' || on.t === 'wall' || (on.t === 'room' && on.part === 'walls')
  if (wall && GLASS.test(key)) return { no: 'a wall is not covered with glass but made of it: conservatory does that, for the room that it is round' }
  const all = listFor(p, mine)
  const use = usedFor(p, on)
  const fit = all.filter((t) => isFor(t, use))
  const called = (t: Finish) => t.id === said.trim() || nameKey(t.name) === key
  const very = fit.find(called) ?? all.find(called)
  if (very) return { x: very, name: very.name }
  if (white && WHITE.test(said)) return itself
  const hit = guess(fit, use, said)
  if (hit) return { x: hit, name: hit.name }
  // the last word is what it is, and those before it what is said of it
  for (const w of key.split(' ').reverse()) {
    const some = w.length > 2 ? findThings(fit, w).slice(0, 4) : []
    if (some.length) return { no: `there is no finish for that called "${said}" (the nearest are ${inWords(some.map((t) => t.name))}): find { words } says what there is` }
  }
  return { no: `there is no finish for that called "${said}": find { words } says what there is` }
}

/** What there is by some words, each by its name and with what it is for. */
export const finishesFound = (p: Project | null, words: string, mine: unknown, most = 12): string[] =>
  findThings(listFor(p ?? undefined, mine), words)
    .slice(0, most)
    .map((t) => `${t.name} (${t.spec.use.map((u) => (u === 'outside' ? 'outside walls' : u === 'inside' ? 'inside walls' : u)).join(', ')})`)

/** Put one finish on some places. What it is, or why it is not. */
function put(p: Project, places: FinishOn[], said: string, mine: unknown): { name?: string; no?: string } {
  const there = places.filter((x) => isThere(p, x))
  if (!there.length) return { no: 'there is nothing there to put a finish on' }
  const got = named(p, there[0], said, mine)
  if ('no' in got) return got
  const along = typeof got.x === 'object' ? alongWith(p, got.x) : undefined
  for (const on of there) putFinish(p, on, got.x, thingsIn(mine))
  return { name: along ? `${got.name} (${along})` : got.name }
}

/** One thing in a finish: what is said of it, or why not. */
export function finishTo(p: Project, on: FinishOn, said: unknown, mine: unknown): { said?: string; no?: string } {
  const words = typeof said === 'string' ? said.trim() : ''
  if (!words) return { no: 'a finish is said by its name' }
  if (on.t === 'room' && !partsOf(p, on.id).includes(on.part)) return { no: `it has no ${on.part} to put a finish on` }
  const got = put(p, [on], words, mine)
  return got.no ? { no: got.no } : { said: `${on.t === 'room' ? `${on.part} in ` : 'in '}${got.name}` }
}

// ───────────────────────── The outside ─────────────────────────

/** Which side of the plan an outside wall is along: the way that it looks. */
function sideOfWall(w: WallSeg): Side {
  const d = norm(sub(w.b, w.a))
  const k = w.out ?? w.faced ?? 1
  const n = v(-d.y * k, d.x * k)
  return Math.abs(n.y) >= Math.abs(n.x) ? (n.y < 0 ? 'top' : 'bottom') : n.x < 0 ? 'left' : 'right'
}
const ORDER: readonly (keyof WallsSaid)[] = ['all', 'top', 'right', 'bottom', 'left']

/** The outside walls of a building, or of one storey of it, in what was said: all of them, and then those along one side of the plan or another. */
export function wallsTo(p: Project, b: Building, l: Level | undefined, to: WallsSaid, mine: unknown): { said: string[]; no: string[] } {
  const out = { said: [] as string[], no: [] as string[] }
  const levels = l ? [l] : b.levels.filter((x) => !x.attic)
  for (const k of ORDER) {
    const words = to[k]
    if (!words) continue
    const places = k === 'all' && !l ? [{ t: 'building' as const, id: b.id }] : levels.flatMap((x) => outsideOf(b, x, (w) => k === 'all' || sideOfWall(w) === k))
    const got = put(p, places, words, mine)
    if (got.no) out.no.push(k === 'all' ? got.no : `${k} side: ${got.no}`)
    else out.said.push(`${k === 'all' ? 'outside walls' : `${k} side`} in ${got.name}`)
  }
  return out
}

/** The main roof, which any lower one of the same sort goes by, or every one of them where there is none. */
export function roofTo(p: Project, b: Building, said: string, mine: unknown): { said?: string; no?: string } {
  const parts = roofForm(b)?.parts ?? []
  const main = parts.findIndex((x) => x.main)
  const got = put(p, main >= 0 ? [{ t: 'roof', id: b.id, part: main }] : parts.flatMap((x, part): FinishOn[] => (x.room ? [] : [{ t: 'roof', id: b.id, part }])), said, mine)
  return got.no ? { no: `roof: ${got.no}` } : { said: `roof in ${got.name}` }
}

/** A building that has been put up from a plan: everything in it that was said to be in something. */
export function finishUp(p: Project, b: Building, x: PlanBuilding, floors: { l: Level; floor: PlanFloor }[], out: { made: string[]; look: string[] }, mine: unknown) {
  const done: string[] = []
  const all = x.walls?.all && named(p, { t: 'building', id: b.id }, x.walls.all, mine)
  // said over again of a building that is in it already, it is no reason to do away with what one side of it was given
  const same = !!all && !('no' in all) && (typeof all.x === 'object' ? all.x.id : all.x) === finishAt(p, { t: 'building', id: b.id }) && (!!b.clad || !!b.finish)
  const tell = (got: { said: string[]; no: string[] }, of: string) => {
    done.push(...got.said.map((s) => `${of} ${s}`))
    out.look.push(...got.no.map((s) => `${of}: ${s}.`))
  }
  if (x.walls) tell(wallsTo(p, b, undefined, same ? { ...x.walls, all: undefined } : x.walls, mine), b.name)
  for (const { l, floor } of floors) {
    if (floor.outside) tell(wallsTo(p, b, l, floor.outside, mine), l.name)
    for (const r of floor.rooms) {
      const room = r.finish && roomNamed(l, r.name)
      if (!room) continue
      const got = PARTS.flatMap((part) => (r.finish![part] ? [finishTo(p, { t: 'room', id: room.id, part }, r.finish![part], mine)] : []))
      tell({ said: got.length && got.some((g) => g.said) ? [got.flatMap((g) => g.said ?? []).join(', ')] : [], no: got.flatMap((g) => g.no ?? []) }, room.name)
    }
  }
  if (x.roof?.cover && b.roof) {
    const got = roofTo(p, b, x.roof.cover, mine)
    tell({ said: got.said ? [got.said] : [], no: got.no ? [got.no] : [] }, b.name)
  }
  if (done.length) out.made.push(`Finishes: ${done.join('; ')}`)
}

// ───────────────────────── What there is ─────────────────────────

/** What the outside of a building is in, and any part of it that is in something else. Nothing, where nobody has said. */
export function outsideIn(p: Project, b: Building): string {
  const by = new Map<string, string[]>()
  for (const l of b.levels)
    for (const w of levelWalls(l)) {
      if (!w.clad || !(w.out || w.faced)) continue
      const [name, where] = [nameFor(p, w.clad), `the ${sideOfWall(w)} of the ${l.name}`]
      by.set(name, [...new Set([...(by.get(name) ?? []), where])])
    }
  return `${b.clad ? `, walls ${nameFor(p, b.clad)}` : b.finish ? `, ${b.finish} walls` : ''}${[...by].map(([name, where]) => `, ${name} on ${inWords(where)}`).join('')}`
}
/** What a room is in, as far as anybody has said. */
export const roomIn = (p: Project, r: Room): string => PARTS.map((part) => (r[part] ? `, ${part} ${nameFor(p, r[part])}` : '')).join('')
/** What anything else is in: nothing, where it has the usual. */
export const madeIn = (p: Project, id: ID | undefined): string => (id ? ` in ${nameFor(p, id)}` : '')
