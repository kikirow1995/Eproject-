// Lighting control: which switch works which lights, and the cables that takes.
//
// Lights that come on together are a set, worked by one switch (one-way), two
// (two-way) or more (two-way at the ends with intermediates between). From the
// sets and the way the circuit is wired — the supply looped in at the lights,
// or at the switches — the cables are laid out: the supply from point to point,
// switch drops, switched feeds on to further lights, and the 3-core & earth
// between two-way switches. Each cable knows what it is, so the number of cores
// and what every core does can be shown.

import { worldPos } from '../elec/routes'
import { roomBehind, roomForItem } from '../geom/geom'
import { POINT_KIND, pointKind } from './catalog'
import { uid } from './ops'
import { cableSize } from '../elec/cables'
import type { Cable, CableRole, CableTypeId, Circuit, CoreFn, ID, JoinOf, JoinType, Joint, NodeRef, Placed, Point, Project, SwitchGroup } from './types'

/** How many separate switches a plate carries. */
export const GANGS: Record<string, number> = { switch1: 1, switch2: 2, switch3: 3, switch4: 4, 'switch-2way': 1, 'switch-int': 1, dimmer: 1, 'pull-cord': 1, pir: 1, photocell: 1, 'fan-control': 1 }
/** Plates that can be swapped for one with more gangs. */
const MORE_GANGS: Record<string, string> = { switch1: 'switch2', 'switch-2way': 'switch2', 'switch-int': 'switch2', switch2: 'switch3', switch3: 'switch4' }

export const isSwitch = (kind: string) => kind in GANGS
/** The most switches there can be on a plate, once it has been swapped for as big a one as there is of its sort. */
export function mostGangs(kind: string): number {
  let k = kind
  while (MORE_GANGS[k]) k = MORE_GANGS[k]
  return GANGS[k] ?? 1
}
const FANS = new Set(['extractor', 'ceiling-fan', 'ceiling-fan-light'])
export const isCeilingFan = (kind: string) => kind === 'ceiling-fan' || kind === 'ceiling-fan-light'
/** What a switch works by itself when it is put in the same room: light fittings and fans. Emergency lights stay permanently fed. */
export const isLamp = (kind: string) => FANS.has(kind) || (POINT_KIND[kind]?.group === 'Lighting' && kind !== 'emergency-light' && kind !== 'exit-sign')
/** Anything a switch can be made to work: whatever is on the end of a cable that is not itself a switch or a joint. */
export const canSwitch = (kind: string) => !(kind in GANGS) && !passes(kind)
/** Things a cable goes straight through on its way somewhere else. */
const passes = (kind: string) => kind === 'fan-isolator' || kind === 'jb'
/** A fan with a timer: it wants a permanent live as well as the switched one. */
const isFan = (kind: string) => kind === 'extractor'
/** Everything a set works, the fans of combined fans and lights included. */
export const worked = (g: SwitchGroup): ID[] => [...g.lights, ...(g.fans ?? [])]
/** What goes with a switch or a light — or with the set whose lights are being chosen: every one of them, and which switch works which. */
export function tiedTo(p: Project, id: ID | undefined, choosing?: ID): { ids: Set<ID>; ties: [ID, ID][] } {
  const sets = new Set(choosing ? p.switching.filter((g) => g.id === choosing) : id ? [...groupsOfSwitch(p, id), ...[groupOfLight(p, id), groupOfFan(p, id)].filter((g) => !!g)] : [])
  const all = [...sets]
  return { ids: new Set(all.flatMap((g) => [...g.switches, ...worked(g)])), ties: all.flatMap((g) => g.switches.flatMap((s) => worked(g).map((l): [ID, ID] => [s, l]))) }
}
/** How many things a set works, counting the fans of combined fans and lights. */
export const setSize = (g: SwitchGroup) => g.lights.length + (g.fans?.length ?? 0)
/** Works its lights by itself, and needs a neutral to do it. */
export const isSensor = (kind: string) => kind === 'pir' || kind === 'photocell'
/** Made for working lights along with other switches. */
const isShared = (kind: string) => kind === 'switch-2way' || kind === 'switch-int'
export const isLighting = (c: Circuit | undefined): boolean => c?.kind === 'lighting'

export type LightWiring = 'light' | 'switch' | 'hand'
export const LIGHT_WIRING: { id: LightWiring; label: string; short: string; detail: string }[] = [
  {
    id: 'light',
    label: 'Loop-in at the lights',
    short: 'Loop at lights',
    detail: 'The supply loops from light to light. A twin & earth drops from each light to its switch — permanent live down, switched live back — so there is no neutral at the switch.',
  },
  {
    id: 'switch',
    label: 'Loop-in at the switches',
    short: 'Loop at switches',
    detail: 'The supply loops from switch to switch, and a twin & earth goes up from each switch to its light. There is a neutral at every switch, which smart switches and some dimmers need.',
  },
  {
    id: 'hand',
    label: 'By hand — only the cables I draw',
    short: 'By hand',
    detail: 'Nothing is put in for you. Draw each cable with the Cable tool; which switch works which light follows from what you join.',
  },
]
export const wiringOf = (c: Circuit | undefined): LightWiring => c?.lightWiring ?? 'light'

// ───────────────────────── Sets ─────────────────────────

export const groupOfLight = (p: Project, id: ID): SwitchGroup | undefined => p.switching.find((g) => g.lights.includes(id))
/** The set that works the fan of a combined fan and light, where that is not the one that works its light. */
export const groupOfFan = (p: Project, id: ID): SwitchGroup | undefined => p.switching.find((g) => g.fans?.includes(id))
export const groupsOfSwitch = (p: Project, id: ID): SwitchGroup[] => p.switching.filter((g) => g.switches.includes(id))

/** The letter a set goes by on the drawing: a, b, c … then aa, ab. */
export function groupLetter(p: Project, g: SwitchGroup | ID): string {
  const id = typeof g === 'string' ? g : g.id
  let i = p.switching.findIndex((x) => x.id === id)
  if (i < 0) return '?'
  let s = ''
  do {
    s = String.fromCharCode(97 + (i % 26)) + s
    i = Math.floor(i / 26) - 1
  } while (i >= 0)
  return s
}

/** The letter or letters each light and switch goes by. */
export function switchLetters(p: Project): Map<ID, string> {
  const m = new Map<ID, string>()
  for (const g of p.switching ?? []) {
    if (!g.switches.length) continue
    const l = groupLetter(p, g)
    for (const id of [...new Set([...worked(g), ...g.switches])]) m.set(id, m.has(id) ? `${m.get(id)} ${l}` : l)
  }
  return m
}

export type Way = 'one-way' | 'two-way' | 'intermediate'
/** What sort of switch a position in a set has to be. */
export function wayOf(g: SwitchGroup, switchId: ID): Way {
  const i = g.switches.indexOf(switchId)
  if (g.switches.length <= 1) return 'one-way'
  return i === 0 || i === g.switches.length - 1 ? 'two-way' : 'intermediate'
}

const WAYS: Way[] = ['one-way', 'two-way', 'intermediate']
const more = (a: Way, b: Way): Way => (WAYS.indexOf(a) > WAYS.indexOf(b) ? a : b)

/** What each switch that shares its lights with another has to be: a plate goes by the most that any of its gangs calls for. */
export function switchWays(p: Project): Map<ID, Way> {
  const m = new Map<ID, Way>()
  for (const g of p.switching ?? []) if (g.switches.length > 1) for (const id of g.switches) m.set(id, more(wayOf(g, id), m.get(id) ?? 'one-way'))
  return m
}
/** The same for one switch. */
export function switchWay(p: Project, id: ID): Way | undefined {
  let way: Way | undefined
  for (const g of p.switching ?? []) if (g.switches.length > 1 && g.switches.includes(id)) way = more(wayOf(g, id), way ?? 'one-way')
  return way
}

const ONE_GANG: Record<Way, string> = { 'one-way': 'switch1', 'two-way': 'switch-2way', intermediate: 'switch-int' }

/**
 * What an item is once it is wired. A one-gang switch that works its lights along with another is a two-way switch: it is
 * drawn as one, comes in the key as one, and is ordered as one. `key` tells one sort of thing from another on a list.
 */
export function asWired(kind: string, way?: Way): { kind: string; way?: Way; key: string; label: string } {
  const own = { kind, key: kind, label: pointKind(kind).label }
  // a sensor and a fan controller have only the one way of working, whatever else works the same things
  if (!isSwitch(kind) || isSensor(kind) || kind === 'fan-control') return own
  const is = more(way ?? 'one-way', kind === 'switch-2way' ? 'two-way' : kind === 'switch-int' ? 'intermediate' : 'one-way')
  if (Object.values(ONE_GANG).includes(kind)) return { kind: ONE_GANG[is], way: is, key: ONE_GANG[is], label: pointKind(ONE_GANG[is]).label }
  return is === 'one-way' ? own : { kind, way: is, key: `${kind}:${is}`, label: `${own.label}, ${is}` }
}

/** A switch plate in words: "2 gang · a two-way, b one-way". */
export function switchSummary(p: Project, pt: Point): string {
  const groups = groupsOfSwitch(p, pt.id)
  const gangs = Math.max(GANGS[pt.kind] ?? 1, groups.length)
  if (!groups.length) return `${gangs} gang · works nothing yet`
  if (groups.length === 1) return `${gangs} gang, ${wayOf(groups[0], pt.id)}`
  return `${gangs} gang · ${groups.map((g) => `${groupLetter(p, g)} ${wayOf(g, pt.id)}`).join(', ')}`
}

const byId = (p: Project) => new Map(p.points.map((x) => [x.id, x]))

/** How far apart two things are for cabling: storeys and buildings count for more than the plan distance. */
function apart(p: Project, a: Placed, b: Placed): number {
  const A = worldPos(p, a)
  const B = worldPos(p, b)
  return Math.hypot(A.x - B.x, A.z - B.z) + Math.abs(A.y - B.y) * 0.3 + (a.levelId !== b.levelId ? 2 : 0) + (a.buildingId !== b.buildingId ? 50 : 0)
}

/** Keep the first, then each next one the nearest to the one before. */
function chain<T extends Placed>(p: Project, list: T[]): T[] {
  if (list.length < 3) return list
  const out = [list[0]]
  const rest = list.slice(1)
  while (rest.length) {
    const last = out[out.length - 1]
    let bi = 0
    for (let i = 1; i < rest.length; i++) if (apart(p, last, rest[i]) < apart(p, last, rest[bi])) bi = i
    out.push(rest.splice(bi, 1)[0])
  }
  return out
}

/** A switch put in as an intermediate goes between two others, where there are two: it is never at either end. */
function between(list: Point[]): Point[] {
  const isInt = (x: Point) => x.kind === 'switch-int'
  const ends = list.filter((x) => !isInt(x))
  if (ends.length === list.length || ends.length < 2) return list
  const [first, last] = [ends[0], ends[ends.length - 1]]
  return [first, ...list.filter((x) => x !== first && x !== last), last]
}

/** Drop anything that has gone, keep each set to one circuit, and put its lights and switches in cabling order. */
export function tidySwitching(p: Project) {
  p.switching ??= []
  const pts = byId(p)
  const taken = new Set<ID>()
  for (const g of p.switching) {
    const lamp = (id: ID) => {
      const x = pts.get(id)
      return !!x && !!x.circuitId && canSwitch(x.kind)
    }
    const sw = (id: ID) => {
      const x = pts.get(id)
      return !!x && !!x.circuitId && isSwitch(x.kind)
    }
    let lights = [...new Set(g.lights)].filter(lamp)
    let switches = [...new Set(g.switches)].filter(sw)
    const fanParts = [...new Set(g.fans ?? [])].filter((id) => lamp(id) && pts.get(id)!.kind === 'ceiling-fan-light')
    // the circuit that most of it is on: one light put on another circuit leaves the set, and does not break it up
    const count = new Map<ID, number>()
    for (const id of [...switches, ...lights, ...fanParts]) count.set(pts.get(id)!.circuitId!, (count.get(pts.get(id)!.circuitId!) ?? 0) + 1)
    let cid: ID | undefined
    for (const [id, n] of count) if (!cid || n > count.get(cid)!) cid = id
    lights = lights.filter((id) => pts.get(id)!.circuitId === cid && !taken.has(id))
    switches = switches.filter((id) => pts.get(id)!.circuitId === cid)
    lights.forEach((id) => taken.add(id))
    if (fanParts.length) g.fans = fanParts.filter((id) => pts.get(id)!.circuitId === cid)
    else delete g.fans
    // a combined fan and light whose fan is on the same plate takes the cable from the switch
    const both = lights.find((id) => p.switching.some((x) => x.fans?.includes(id) && x.switches[0] === switches[0]))
    if (both) lights = [both, ...lights.filter((id) => id !== both)]
    // fans hang off the first light or the switch, so they go last
    const lead = lights[0]
    const lamps = lights.filter((id) => id === lead || !isFan(pts.get(id)!.kind))
    const fans = lights.filter((id) => id !== lead && isFan(pts.get(id)!.kind))
    g.lights = [...chain(p, lamps.map((id) => pts.get(id)!)).map((x) => x.id), ...fans]
    g.switches = between(chain(p, switches.map((id) => pts.get(id)!))).map((x) => x.id)
  }
  p.switching = p.switching.filter((g) => g.switches.length > 0)
  // a plate working more sets than it has gangs becomes a bigger plate
  for (const pt of p.points) {
    if (!isSwitch(pt.kind)) continue
    const n = groupsOfSwitch(p, pt.id).length
    while (n > (GANGS[pt.kind] ?? 1) && MORE_GANGS[pt.kind]) pt.kind = MORE_GANGS[pt.kind]
  }
}

/** Whether a plate has room for another set. */
export function canTakeGang(p: Project, pt: Point): boolean {
  const n = groupsOfSwitch(p, pt.id).length
  let kind = pt.kind
  let cap = GANGS[kind] ?? 1
  while (cap <= n && MORE_GANGS[kind]) {
    kind = MORE_GANGS[kind]
    cap = GANGS[kind]
  }
  return cap > n
}

/** The room it is in or, on the outside of a wall, the room that is behind it. */
const placeOf = (p: Project, it: Point) => {
  const l = p.buildings.find((x) => x.id === it.buildingId)?.levels.find((x) => x.id === it.levelId)
  const r = roomForItem(l, it)
  return { id: (r ?? roomBehind(l, it))?.id, out: !r }
}
const inOneRoom = (p: Project, a: Point, b: Point) => {
  const [x, y] = [placeOf(p, a), placeOf(p, b)]
  return !!x.id && x.id === y.id && x.out === y.out
}

const nearest = <T extends Placed>(p: Project, to: Placed, pool: T[]): T => pool.reduce((m, o) => (apart(p, to, o) < apart(p, to, m) ? o : m), pool[0])

/** Put the light nearest a switch first, as that is where its cable lands. */
function leadNear(p: Project, g: SwitchGroup, sw: Placed) {
  const pts = byId(p)
  const lamps = g.lights.map((id) => pts.get(id)).filter((x): x is Point => !!x && !isFan(x.kind))
  if (!lamps.length) return
  const lead = nearest(p, sw, lamps)
  g.lights = [lead.id, ...g.lights.filter((id) => id !== lead.id)]
}

/**
 * Decide what a newly wired light or switch belongs to. A light joins the
 * others in its room; a switch takes the lights in its room that have none,
 * or becomes a second switch for them. Returns what was done, in words.
 */
export function autoSwitch(p: Project, pt: Point): string | undefined {
  p.switching ??= []
  const c = p.circuits.find((x) => x.id === pt.circuitId)
  if (!c || !isLighting(c)) return undefined
  const mates = p.points.filter((o) => o.id !== pt.id && o.circuitId === c.id)
  const inRoom = (o: Point) => inOneRoom(p, o, pt)
  const me = placeOf(p, pt)
  /** On the other side of the same wall: a light outside is worked from the room behind it. */
  const through = (o: Point) => {
    const at = placeOf(p, o)
    return !!me.id && at.id === me.id && at.out !== me.out
  }
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

  if (isLamp(pt.kind)) {
    if (groupOfLight(p, pt.id)) return undefined
    const lit = mates.filter((o) => isLamp(o.kind) && inRoom(o) && groupOfLight(p, o.id))
    if (lit.length) {
      const g = groupOfLight(p, nearest(p, pt, lit).id)!
      g.lights.push(pt.id)
      return `Comes on with the other ${plural(g.lights.length - 1, 'light')} on switch ${groupLetter(p, g)}`
    }
    // a switch that is waiting for something to work
    const idle = mates.filter((o) => isSwitch(o.kind) && groupsOfSwitch(p, o.id).every((g) => g.lights.length === 0))
    const same = idle.filter(inRoom)
    const spare = same.length ? same : idle.filter(through)
    if (spare.length) {
      const sw = nearest(p, pt, spare)
      const empty = groupsOfSwitch(p, sw.id)[0]
      if (empty) empty.lights.push(pt.id)
      else p.switching.push({ id: uid(), lights: [pt.id], switches: [sw.id] })
      return `Worked by the switch ${same.length ? (me.out ? 'out here' : 'in this room') : me.out ? 'inside' : 'outside'} (${groupLetter(p, groupOfLight(p, pt.id)!)})`
    }
    return undefined
  }

  if (!isSwitch(pt.kind) || groupsOfSwitch(p, pt.id).length) return undefined
  if (pt.kind === 'fan-control') {
    // a speed controller takes the ceiling fans in its room, off whatever they came on with
    const fans = mates.filter((o) => isCeilingFan(o.kind) && inRoom(o))
    if (!fans.length) return undefined
    const plain = fans.filter((o) => o.kind === 'ceiling-fan').map((o) => o.id)
    const parts = fans.filter((o) => o.kind === 'ceiling-fan-light').map((o) => o.id)
    for (const g of p.switching) {
      g.lights = g.lights.filter((id) => !plain.includes(id))
      if (g.fans) g.fans = g.fans.filter((id) => !parts.includes(id))
    }
    const g: SwitchGroup = { id: uid(), lights: plain, switches: [pt.id], ...(parts.length ? { fans: parts } : {}) }
    p.switching.push(g)
    return `Works the ${plural(fans.length, 'fan')} in this room (${groupLetter(p, g)})`
  }
  const lamps = mates.filter((o) => isLamp(o.kind))
  const waits = lamps.filter((o) => !groupOfLight(p, o.id))
  const same = waits.filter(inRoom)
  const loose = same.length ? same : waits.filter(through)
  const switched = lamps.filter((o) => groupOfLight(p, o.id))
  const join = (g: SwitchGroup) => {
    g.switches.push(pt.id)
    const n = g.switches.length
    return `${n === 2 ? 'Second' : 'Another'} switch for set ${groupLetter(p, g)} — ${n === 2 ? 'two-way' : 'two-way with an intermediate'}`
  }
  if (pt.kind === 'switch-2way') {
    // a lone two-way switch somewhere is waiting for this one
    const waiting = p.switching.filter((g) => g.switches.length === 1 && g.lights.length > 0 && mates.some((o) => o.id === g.switches[0] && o.kind === 'switch-2way'))
    if (waiting.length) {
      const sws = waiting.map((g) => mates.find((o) => o.id === g.switches[0])!)
      return join(waiting[sws.indexOf(nearest(p, pt, sws))])
    }
  }
  if (pt.kind === 'switch-int') {
    // an intermediate is for lights that two switches work already
    const ends = p.switching.filter((g) => g.switches.length > 1 && setSize(g)).flatMap((g) => mates.filter((o) => g.switches.includes(o.id)).map((o) => ({ g, o })))
    if (ends.length) return join(ends.find((x) => x.o === nearest(p, pt, ends.map((y) => y.o)))!.g)
  }
  if (loose.length) {
    const g: SwitchGroup = { id: uid(), lights: loose.map((o) => o.id), switches: [pt.id] }
    p.switching.push(g)
    leadNear(p, g, pt)
    const fans = loose.filter((o) => FANS.has(o.kind) && o.kind !== 'ceiling-fan-light').length
    const lit = loose.length - fans
    const what = [lit ? plural(lit, 'light') : '', fans ? plural(fans, 'fan') : ''].filter(Boolean).join(' and ')
    return `Works the ${what} ${same.length ? (me.out ? 'out here' : 'in this room') : me.out ? 'inside' : 'outside'} (${groupLetter(p, g)})`
  }
  const here = switched.filter(inRoom)
  const pool = here.length ? here : isShared(pt.kind) ? switched : []
  if (pool.length) return join(groupOfLight(p, nearest(p, pt, pool).id)!)
  return undefined
}

// ───────────────────────── The cables a circuit needs ─────────────────────────

export interface Want {
  a: NodeRef
  b: NodeRef
  role: CableRole
  group?: ID
  /** The cable drawn by hand that is doing it. */
  k?: Cable
}

const P = (id: ID): NodeRef => ({ t: 'p', id })
const same = (a: NodeRef, b: NodeRef) => a.t === b.t && a.id === b.id
const pair = (a: NodeRef, b: NodeRef) => (a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`)

/**
 * What a cable's cores, where they have been set by hand, make of what it was
 * taken to be from where it runs. A live and a neutral with nothing switched
 * is a supply, whatever is at the ends; a switched live is not in one. Nobody
 * is asked what a cable is for: the routes, the readings and the switching go
 * by this.
 */
function roleByCores(k: Pick<Cable, 'uses'>, role: CableRole, plates: boolean): CableRole {
  if (!k.uses) return role
  const as = k.uses.map(said)
  const live = as.some(isLive)
  if (!as.includes('SL')) return live && as.includes('N') && role !== 'link' ? 'feed' : role
  if (role !== 'feed' && role !== 'link') return role
  return plates ? 'strap' : live && !as.includes('N') ? 'switch' : 'switched'
}

/** One set as it is wired: where the supply for it is, and the light and switch its cables start at. */
interface Laid {
  g: SwitchGroup
  /** Everything its cables run between: what it works, its switches, and any isolator or joint box on the way. */
  nodes: Set<ID>
  source: ID
  lead?: ID
  s0: ID
  /** The supply is at the switch, so nothing comes down to it and goes back. */
  atSwitch: boolean
  /** The live at the switch is the one another set brings there. */
  fedBy: boolean
}

/**
 * The cables a lighting circuit needs for its switching to work, keeping the
 * supply runs that are already there. Cables drawn by hand are taken as they
 * are, and only what they leave undone is added to them.
 */
export function lightingPlan(p: Project, circuitId: ID): Want[] {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return []
  const method = wiringOf(c)
  const board: NodeRef = { t: 'b', id: c.boardId }
  const boardItem = p.boards.find((b) => b.id === c.boardId)
  const pts = p.points.filter((x) => x.circuitId === circuitId)
  const at = new Map(pts.map((x) => [x.id, x]))
  const kind = (id: ID) => at.get(id)?.kind ?? ''
  const mine = p.cables.filter((k) => k.circuitId === circuitId && k.role !== 'link')
  const hand = method === 'hand' ? mine : mine.filter((k) => k.drawn || k.manual)
  const drawnPairs = new Set(hand.map((k) => pair(k.a, k.b)))
  const cut = new Set(c.cut ?? [])
  /** A supply run, by its cores where those are set. */
  const supplies = (k: Cable) => roleByCores(k, k.role, false) === 'feed'
  /** Not one of the cables between a switch and what it works, whatever it runs between. */
  const plain = (k: Cable) => (k.uses || k.roleSet) && supplies(k)
  /** The switches taken down from an isolator by hand. */
  const under = (iso: ID) => hand.flatMap((k) => (k.a.id === iso ? [k.b.id] : k.b.id === iso ? [k.a.id] : [])).filter((id) => isSwitch(kind(id)))
  /** An isolator with a switch below it goes with what that switch works, whatever else it is joined to. */
  const elsewhere = (iso: ID, switches: ID[]) => under(iso).length > 0 && !under(iso).some((id) => switches.includes(id))
  /** Brings a supply to an isolator from something its set does not work: the light it was taken from has a switch of its own. */
  const supplyTo = (k: Cable, iso: ID, nodes: Set<ID>) => {
    const o = k.a.id === iso ? k.b : k.a
    return !nodes.has(o.id) && !isSwitch(kind(o.id)) && !passes(kind(o.id)) && (k.uses || k.roleSet ? supplies(k) : true)
  }
  const mayJoin = (a: NodeRef, b: NodeRef) => !drawnPairs.has(pair(a, b)) && !cut.has(pair(a, b))

  const cutEnds = new Set([...cut].flatMap((x) => x.split('|')))

  // how each set is wired, from what has been drawn and otherwise from the way the circuit is
  const laid: Laid[] = []
  for (const g of p.switching ?? []) {
    const lights = g.lights.filter((id) => at.has(id))
    const switches = g.switches.filter((id) => at.has(id))
    const fans = (g.fans ?? []).filter((id) => at.has(id))
    if (!switches.length || !(lights.length + fans.length)) continue
    const nodes = new Set<ID>([...lights, ...switches, ...fans])
    for (let more = true; more; ) {
      more = false
      for (const k of hand)
        for (const [n, o] of [
          [k.a, k.b],
          [k.b, k.a],
        ])
          if (n.t === 'p' && !nodes.has(n.id) && passes(kind(n.id)) && o.t === 'p' && nodes.has(o.id) && !plain(k) && (kind(n.id) === 'fan-isolator' ? !elsewhere(n.id, switches) : switches.includes(o.id))) {
            nodes.add(n.id)
            more = true
          }
    }
    // the supply drawn to something in the set from outside it says where the supply is
    const fedByHand = (id: ID) => hand.some((k) => supplies(k) && ((k.a.id === id && !nodes.has(k.b.id)) || (k.b.id === id && !nodes.has(k.a.id))))
    const box = [...nodes].find((id) => kind(id) === 'jb')
    // a light whose supply was taken out by hand, on a plate that has a live for something else, is fed from there
    const starved = !!lights.length && lights.every((id) => cutEnds.has(id) && !fedByHand(id)) && (p.switching ?? []).some((o) => o !== g && o.lights.some((id) => at.has(id)) && o.switches.some((id) => switches.includes(id)))
    const atSwitch = !box && (switches.some(fedByHand) || starved || (method === 'switch' && !lights.some(fedByHand)))
    const s0 = (atSwitch && switches.find(fedByHand)) || switches[0]
    const lead = lights.find(fedByHand) ?? lights[0]
    // the supply taken to an isolator, from outside the set or as a cable with nothing switched in it, starts the set there
    const onlyFans = lights.length > 0 && lights.every((id) => isFan(kind(id)) || kind(id) === 'ceiling-fan')
    const inlet = box || lights.some(fedByHand) ? undefined : [...nodes].find((id) => kind(id) === 'fan-isolator' && ((onlyFans && under(id).length > 0) || hand.some((k) => (k.a.id === id || k.b.id === id) && (plain(k) || supplyTo(k, id, nodes)))))
    laid.push({ g, nodes, source: box ?? (atSwitch ? s0 : (inlet ?? lead ?? s0)), lead, s0, atSwitch: atSwitch || !lead, fedBy: starved && method !== 'switch' })
  }
  const lit = laid.filter((x) => x.lead)
  const switchedLamps = new Set(lit.flatMap((x) => x.g.lights))
  /** The set a cable drawn by hand belongs to: both its ends are in it. */
  const setOf = (k: Cable) => (plain(k) ? undefined : laid.find((x) => x.nodes.has(k.a.id) && x.nodes.has(k.b.id) && !(passes(kind(k.a.id)) && passes(kind(k.b.id)))))

  // everything the supply itself calls at
  const spine: ID[] = []
  for (const pt of pts) {
    if (isSwitch(pt.kind) || pt.kind === 'fan-isolator') continue
    if (!switchedLamps.has(pt.id)) spine.push(pt.id)
  }
  for (const x of lit) if (!x.fedBy && !spine.includes(x.source)) spine.push(x.source)
  const want: Want[] = []

  // supply runs already in place between those stay where they are, and so does every one drawn by hand
  const comp = new Map<string, string>()
  const find = (k: string): string => {
    let r = k
    while (comp.get(r) && comp.get(r) !== r) r = comp.get(r)!
    // a big hall has hundreds of lights one after another, and the whole way is not gone along again for each of them
    for (let q = k; q !== r; ) {
      const next = comp.get(q)!
      comp.set(q, r)
      q = next
    }
    return r
  }
  const BOARD = '#board'
  const keyOf = (n: NodeRef) => (n.t === 'b' ? BOARD : n.id)
  comp.set(BOARD, BOARD)
  for (const id of spine) comp.set(id, id)
  const degree = new Map<string, number>()
  const bump = (k: string) => degree.set(k, (degree.get(k) ?? 0) + 1)
  /** What a cable that is in no set does: a supply run, unless one end is a switch or something on the way to one. */
  const looseRole = (k: Cable): CableRole => {
    const ends = [k.a, k.b]
    if (k.uses) return roleByCores(k, k.role, ends.every((n) => isSwitch(kind(n.id))))
    if (k.roleSet || k.role === 'feed') return k.role
    // to an isolator from anything but a switch it is a supply too
    if (ends.some((n) => kind(n.id) === 'fan-isolator') && !ends.some((n) => isSwitch(kind(n.id)) || kind(n.id) === 'jb')) return 'feed'
    return ends.some((n) => n.t === 'b') || !ends.some((n) => isSwitch(kind(n.id)) || passes(kind(n.id))) ? 'feed' : k.role
  }
  for (const k of hand) {
    if (setOf(k)) continue
    const role = looseRole(k)
    for (const n of [k.a, k.b]) if (!comp.has(keyOf(n))) comp.set(keyOf(n), keyOf(n))
    // a drop to a switch, or a feed on from one, that no set claims is not a supply run
    if (role === 'feed') {
      const ra = find(keyOf(k.a))
      const rb = find(keyOf(k.b))
      if (ra !== rb) comp.set(ra, rb)
      bump(keyOf(k.a))
      bump(keyOf(k.b))
    }
    want.push({ a: k.a, b: k.b, role, k })
  }
  if (method !== 'hand') {
    const onSpine = new Set(spine)
    for (const k of mine) {
      if (k.role !== 'feed' || !mayJoin(k.a, k.b)) continue
      const ok = (n: NodeRef) => (n.t === 'b' ? n.id === c.boardId : onSpine.has(n.id))
      if (!ok(k.a) || !ok(k.b)) continue
      const ra = find(keyOf(k.a))
      const rb = find(keyOf(k.b))
      if (ra === rb) continue
      comp.set(ra, rb)
      bump(keyOf(k.a))
      bump(keyOf(k.b))
      want.push({ a: k.a, b: k.b, role: 'feed' })
    }
    // then each one left is picked up from the nearest that is already fed — but not one whose supply was taken out by hand
    const where = (k: string): Placed | undefined => (k === BOARD ? boardItem : at.get(k))
    const left = new Set(spine.filter((id) => cutEnds.has(id)))
    for (;;) {
      const root = find(BOARD)
      const fed = [...comp.keys()].filter((k) => find(k) === root)
      const unfed = spine.filter((k) => find(k) !== root && !left.has(k))
      if (!unfed.length) break
      let best = null as { from: string; to: string; d: number } | null
      for (const relaxed of [false, true]) {
        for (const f of fed) {
          const cap = f === BOARD ? 1 : 3
          if (!relaxed && (degree.get(f) ?? 0) >= cap) continue
          const F = where(f)
          if (!F) continue
          for (const u of unfed) {
            if (!relaxed && (degree.get(u) ?? 0) >= 3) continue
            const d = apart(p, F, at.get(u)!)
            if (!best || d < best.d) best = { from: f, to: u, d }
          }
        }
        if (best) break
      }
      if (!best) break
      comp.set(find(best.to), root)
      bump(best.from)
      bump(best.to)
      want.push({ a: best.from === BOARD ? board : P(best.from), b: P(best.to), role: 'feed' })
    }
  }

  // then what each set needs
  const isolators = pts.filter((x) => x.kind === 'fan-isolator')
  const usedIso = new Set<ID>(laid.flatMap((x) => [...x.nodes].filter((id) => kind(id) === 'fan-isolator')))
  for (const x of [...lit, ...laid.filter((y) => !y.lead)]) {
    const { g, source, lead, s0, atSwitch } = x
    const lights = g.lights.filter((id) => at.has(id))
    const switches = [s0, ...g.switches.filter((id) => at.has(id) && id !== s0)]
    const here: Want[] = []
    const link = new Map<ID, ID>()
    const root = (id: ID): ID => {
      let r = id
      while (link.get(r) !== undefined && link.get(r) !== r) r = link.get(r)!
      return r
    }
    const join = (a: ID, b: ID) => link.set(root(a), root(b))
    for (const k of hand) {
      if (setOf(k) !== x) continue
      here.push({ a: k.a, b: k.b, role: k.role, group: g.id, k })
      join(k.a.id, k.b.id)
    }
    // what is still missing: nothing is added between things already joined by what was drawn
    const add = (a: ID, b: ID, role: CableRole) => {
      if (method === 'hand' || root(a) === root(b) || !mayJoin(P(a), P(b))) return
      here.push({ a: P(a), b: P(b), role, group: g.id })
      join(a, b)
    }
    if (lead) {
      const run = [lead, ...lights.filter((id) => id !== lead && !isFan(kind(id)))]
      const fans = lights.filter((id) => id !== lead && isFan(kind(id)))
      // a switch taken down from an isolator: the supply comes to that first, and the switch is reached through it
      if (!atSwitch) for (const id of x.nodes) if (kind(id) === 'fan-isolator' && hand.some((k) => switches.some((s) => pair(k.a, k.b) === pair(P(id), P(s))))) add(source, id, 'switched')
      if (atSwitch) add(s0, lead, 'switched')
      else {
        if (source !== lead) add(source, lead, 'switched')
        add(source, s0, 'switch')
      }
      for (let i = 1; i < run.length; i++) add(run[i - 1], run[i], 'switched')
      for (const f of fans) {
        const fan = at.get(f)!
        const drawnIso = [...x.nodes].find((id) => kind(id) === 'fan-isolator' && hand.some((k) => pair(k.a, k.b) === pair(P(id), P(f))))
        const iso = drawnIso ?? [...x.nodes].find((id) => kind(id) === 'fan-isolator') ?? isolators.find((q) => !usedIso.has(q.id) && inOneRoom(p, q, fan))?.id
        if (iso) {
          usedIso.add(iso)
          add(source, iso, 'switched')
          add(iso, f, 'switched')
        } else add(source, f, 'switched')
      }
    }
    for (let i = 1; i < switches.length; i++) add(switches[i - 1], switches[i], 'strap')
    // the fan of a combined fan and light is worked by one more core of the cable already there, or by a cable of its own
    for (const f of g.fans ?? []) {
      if (!at.has(f) || method === 'hand') continue
      const pr = pair(P(f), P(s0))
      if ([...want, ...here].some((w) => pair(w.a, w.b) === pr) || cut.has(pr)) continue
      here.push({ a: P(f), b: P(s0), role: 'switch', group: g.id })
    }
    // what each cable drawn by hand does follows from where it lies between the supply, the switch and the lights
    if (here.some((w) => w.k)) {
      const back = new Map<ID, Want>()
      const seen = new Set<ID>([source])
      const queue = [source]
      while (queue.length) {
        const u = queue.shift()!
        for (const w of here) {
          const o = w.a.id === u ? w.b.id : w.b.id === u ? w.a.id : undefined
          if (o === undefined || seen.has(o)) continue
          seen.add(o)
          back.set(o, w)
          queue.push(o)
        }
      }
      const toSwitch = new Set<Want>()
      for (let u = s0; u !== source && back.has(u); ) {
        const w = back.get(u)!
        toSwitch.add(w)
        u = w.a.id === u ? w.b.id : w.a.id
      }
      for (const w of here) {
        if (w.k ? w.k.roleSet : !toSwitch.has(w)) continue
        const ends = [kind(w.a.id), kind(w.b.id)]
        w.role = ends.every(isSwitch) ? 'strap' : !atSwitch && toSwitch.has(w) ? 'switch' : 'switched'
      }
    }
    want.push(...here)
  }
  return want
}

const matches = (k: Cable, w: Want) => pair(k.a, k.b) === pair(w.a, w.b)

/** Lay a lighting circuit's cables out to suit its switching, keeping the routes of the ones that stay — and every one drawn by hand. */
export function rewireLighting(p: Project, circuitId: ID) {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return
  tidySwitching(p)
  if (c.cut) {
    const here = new Set<ID>([c.boardId, ...p.points.filter((x) => x.circuitId === circuitId).map((x) => x.id)])
    c.cut = c.cut.filter((x) => x.split('|').every((id) => here.has(id)))
    if (!c.cut.length) delete c.cut
  }
  const want = lightingPlan(p, circuitId)
  const mine = p.cables.filter((k) => k.circuitId === circuitId)
  const used = new Set<Cable>()
  const made: Cable[] = []
  const settle = (k: Cable, w: Want) => {
    used.add(k)
    if (!k.roleSet) k.role = w.role
    if (w.group && k.role !== 'feed') k.group = w.group
    else delete k.group
  }
  for (const w of want) {
    if (!w.k) continue
    // the plan may have been worked out on a copy of the cable: find the one on the job
    const k = mine.find((x) => x.id === w.k!.id)
    if (k) settle(k, w)
  }
  for (const w of want) {
    if (w.k) continue
    const k = mine.find((x) => !used.has(x) && matches(x, w) && x.role === w.role && (x.group ?? '') === (w.group ?? '')) ?? mine.find((x) => !used.has(x) && matches(x, w) && x.role !== 'link')
    if (k) settle(k, w)
    else made.push({ id: uid(), circuitId, a: w.a, b: w.b, route: 'auto', via: [], role: w.role, ...(w.group ? { group: w.group } : {}) })
  }
  p.cables = p.cables.filter((k) => k.circuitId !== circuitId || used.has(k) || k.drawn || k.role === 'link')
  p.cables.push(...made)
}

/** Start a lighting circuit's cables again: nothing drawn or taken out by hand is held to. Routes are kept where a cable still has a job. */
export function layAgain(p: Project, circuitId: ID) {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return
  delete c.cut
  if (c.lightWiring === 'hand') delete c.lightWiring
  const bent = new Set<ID>()
  for (const k of p.cables) {
    if (k.circuitId !== circuitId) continue
    delete k.drawn
    delete k.roleSet
    delete k.uses
    // a route that was drawn does not keep a cable that nothing needs
    if (k.manual) bent.add(k.id)
    delete k.manual
  }
  rewireLighting(p, circuitId)
  for (const k of p.cables) if (bent.has(k.id)) k.manual = true
}

/** Remember that two things were unjoined by hand, so that they are not joined again unasked. */
export function noteCut(p: Project, k: Cable) {
  const c = p.circuits.find((x) => x.id === k.circuitId)
  if (!c || !isLighting(c)) return
  const key = pair(k.a, k.b)
  if (!c.cut?.includes(key)) c.cut = [...(c.cut ?? []), key]
}

/** The two are to be joined after all. */
export function unCut(p: Project, k: Cable) {
  const c = p.circuits.find((x) => x.id === k.circuitId)
  if (!c?.cut) return
  const key = pair(k.a, k.b)
  c.cut = c.cut.filter((x) => x !== key)
  if (!c.cut.length) delete c.cut
}

/** What a cable drawn by hand between two things is: the job the switching has waiting for it, or else what the two ends suggest. */
export function roleFor(p: Project, circuitId: ID, a: NodeRef, b: NodeRef): { role: CableRole; group?: ID } {
  const c = p.circuits.find((x) => x.id === circuitId)
  const kindOf = (n: NodeRef) => (n.t === 'p' ? p.points.find((x) => x.id === n.id)?.kind : undefined)
  const ka = kindOf(a)
  const kb = kindOf(b)
  if (a.t === 'b' || b.t === 'b') return { role: 'feed' }
  const control = [ka, kb].some((k) => !!k && !!pointKind(k).control)
  if (!c || !isLighting(c)) {
    // a switch that the supply already comes to has a switched feed taken on from it
    const plate = [
      [a, ka],
      [b, kb],
    ].find(([, k]) => !!k && isSwitch(k as string))?.[0] as NodeRef | undefined
    const fed = plate && p.cables.some((k) => k.circuitId === circuitId && k.role === 'feed' && (same(k.a, plate) || same(k.b, plate)))
    return { role: fed ? 'switched' : control ? 'switch' : 'feed' }
  }
  const have = p.cables.filter((k) => k.circuitId === circuitId)
  const w = lightingPlan(p, circuitId).find((x) => pair(x.a, x.b) === pair(a, b) && !have.some((k) => matches(k, x) && k.role === x.role && (k.group ?? '') === (x.group ?? '')))
  if (w) return { role: w.role, group: w.group }
  const sa = !!ka && isSwitch(ka)
  const sb = !!kb && isSwitch(kb)
  if (sa && sb) return { role: 'strap' }
  if (sa || sb) return { role: wiringOf(c) === 'switch' ? 'switched' : 'switch' }
  return { role: 'feed' }
}

/**
 * A cable has been drawn between two things: whatever that says about which
 * switch works what is taken as meant. A light, a fan or anything else joined
 * to a switch is worked by it; a second switch joined to one that is in use
 * makes a two-way pair. Returns what came of it, in words.
 */
export function tieDrawn(p: Project, circuitId: ID, a: NodeRef, b: NodeRef): string | undefined {
  const pts = byId(p)
  const on = p.cables.filter((k) => k.circuitId === circuitId)
  /** What is at an end of the cable, looking through an isolator or a joint box to what lies past it. */
  const reach = (n: NodeRef, not: NodeRef): Point[] => {
    const out: Point[] = []
    const seen = new Set<ID>([not.id])
    const go = (x: NodeRef) => {
      if (x.t !== 'p' || seen.has(x.id)) return
      seen.add(x.id)
      const pt = pts.get(x.id)
      if (!pt) return
      if (!passes(pt.kind)) return void out.push(pt)
      for (const k of on) if (same(k.a, x)) go(k.b)
      else if (same(k.b, x)) go(k.a)
    }
    go(n)
    return out
  }
  const A = reach(a, b)
  const B = reach(b, a)
  const nm = (x: Point) => x.label || pointKind(x.kind).label.toLowerCase()
  const swA = A.filter((x) => isSwitch(x.kind))
  const swB = B.filter((x) => isSwitch(x.kind))
  const loads = [...(swA.length ? B : []), ...(swB.length ? A : [])].filter((x) => canSwitch(x.kind))
  const direct = !passes(pts.get(a.id)?.kind ?? '') && !passes(pts.get(b.id)?.kind ?? '')

  if (swA.length && swB.length && !loads.length) {
    if (!direct) return undefined
    const [one, two] = [swA[0], swB[0]]
    const g1 = groupsOfSwitch(p, one.id).filter(setSize)
    const g2 = groupsOfSwitch(p, two.id).filter(setSize)
    if (g1.some((g) => g2.includes(g)) || (g1.length > 0) === (g2.length > 0)) return undefined
    const [g, extra] = g1.length ? [g1[0], two] : [g2[0], one]
    p.switching = p.switching.filter((x) => !(x.switches.length === 1 && x.switches[0] === extra.id && !setSize(x)))
    g.switches.push(extra.id)
    return `${nm(extra)} is now a second switch for set ${groupLetter(p, g)}`
  }
  if (!loads.length) return undefined
  const plate = (swA[0] ?? swB[0])!
  const viaIso = !direct && passesIso(p, a, b)
  // a switch taken down from an isolator is one of its own, not the second of a pair it was only taken for by being in the same room
  if (viaIso && !isShared(plate.kind))
    for (const g of groupsOfSwitch(p, plate.id)) {
      const paired = p.cables.some((k) => (k.drawn || wiringOf(p.circuits.find((x) => x.id === circuitId)!) === 'hand') && g.switches.includes(k.a.id) && g.switches.includes(k.b.id) && (k.a.id === plate.id || k.b.id === plate.id))
      if (g.switches.length > 1 && !paired) g.switches = g.switches.filter((id) => id !== plate.id)
    }
  let said: string | undefined
  for (const load of loads) {
    const own = groupsOfSwitch(p, plate.id)
    const now = groupOfLight(p, load.id)
    // looking through a joint box there may be lights that already have a switch of their own
    if (now && !direct && !viaIso) continue
    // nor is a light with a switch of its own taken off it by a cable carried on through an isolator to another
    if (viaIso && !isFan(load.kind) && now?.switches.some((id) => id !== plate.id)) continue
    // already worked by this switch: a cable of its own from a plate with a gang to spare puts it on that gang
    const with_ = own.find((g) => g.lights.includes(load.id))
    if (own.some((g) => g.fans?.includes(load.id))) continue
    if (with_ && (setSize(with_) < 2 || own.length >= (GANGS[plate.kind] ?? 1))) continue
    if (plate.kind === 'fan-control' && load.kind === 'ceiling-fan-light') {
      const g = own[0]
      if (g) g.fans = [...(g.fans ?? []), load.id]
      else p.switching.push({ id: uid(), lights: [], switches: [plate.id], fans: [load.id] })
      said = `${nm(load)}: the fan is now worked by ${nm(plate)}`
      continue
    }
    for (const g of p.switching) g.lights = g.lights.filter((id) => id !== load.id)
    let g = own.find((x) => !setSize(x))
    if (!g && own.length && own.length >= (GANGS[plate.kind] ?? 1)) g = own[0]
    if (!g) {
      g = { id: uid(), lights: [], switches: [plate.id] }
      p.switching.push(g)
    }
    const others = setSize(g)
    g.lights.push(load.id)
    said = `${nm(load)} is now worked by ${nm(plate)} (${groupLetter(p, g)})${others ? `, with ${others === 1 ? 'what is' : `the ${others} others`} already on it` : ''}`
  }
  return said
}

const passesIso = (p: Project, a: NodeRef, b: NodeRef) => [a, b].some((n) => p.points.find((x) => x.id === n.id)?.kind === 'fan-isolator')

/** Every lighting circuit, after something that may have changed several. */
export function rewireAllLighting(p: Project) {
  for (const c of p.circuits) if (isLighting(c)) rewireLighting(p, c.id)
}

/** Work the switching out for a project saved before switches were tied to lights. */
export function deriveSwitching(p: Project) {
  p.switching = []
  const pts = byId(p)
  for (const c of p.circuits) {
    if (!isLighting(c)) continue
    for (const pt of p.points) {
      if (pt.circuitId !== c.id || !isSwitch(pt.kind)) continue
      if (autoSwitch(p, pt)) continue
      // nothing in its room: go by the cable it was given
      const k = p.cables.find((x) => x.circuitId === c.id && x.role === 'switch' && (x.a.id === pt.id || x.b.id === pt.id))
      const other = k && pts.get(k.a.id === pt.id ? k.b.id : k.a.id)
      if (!other || !isLamp(other.kind)) continue
      const g = groupOfLight(p, other.id)
      if (g) g.switches.push(pt.id)
      else p.switching.push({ id: uid(), lights: [other.id], switches: [pt.id] })
    }
    rewireLighting(p, c.id)
  }
}

// ───────────────────────── Changing what works what ─────────────────────────

/** Put a light on a set (taking it off whichever it was on), or on none. */
export function setLightGroup(p: Project, lightId: ID, groupId: ID | undefined) {
  for (const g of p.switching) g.lights = g.lights.filter((id) => id !== lightId)
  // its fan does not stay on the same set as well
  for (const g of p.switching) if (g.id === groupId && g.fans) g.fans = g.fans.filter((id) => id !== lightId)
  const g = groupId ? p.switching.find((x) => x.id === groupId) : undefined
  if (g) g.lights.push(lightId)
  relay(p)
}

/** Work the fan of a combined fan and light from a set of its own, or along with its light. */
export function setFanGroup(p: Project, fanId: ID, groupId: ID | undefined) {
  for (const g of p.switching) if (g.fans) g.fans = g.fans.filter((id) => id !== fanId)
  const g = groupId ? p.switching.find((x) => x.id === groupId) : undefined
  if (g && !g.lights.includes(fanId)) g.fans = [...(g.fans ?? []), fanId]
  relay(p)
}

/** Tap a light, a fan or anything else while choosing what a switch works: on if it was off this set, off if it was on it. */
export function toggleLight(p: Project, groupId: ID, lightId: ID) {
  const g = p.switching.find((x) => x.id === groupId)
  if (!g) return
  if (g.fans?.includes(lightId)) return setFanGroup(p, lightId, undefined)
  const now = groupOfLight(p, lightId)
  const combined = p.points.find((x) => x.id === lightId)?.kind === 'ceiling-fan-light'
  // the light is already on another gang of this plate, or this is a fan's own control: the fan goes on this one
  const plate = p.points.find((x) => x.id === g.switches[0])
  if (combined && now?.id !== groupId && (plate?.kind === 'fan-control' || (now && now.switches[0] === g.switches[0]))) return setFanGroup(p, lightId, groupId)
  setLightGroup(p, lightId, g.lights.includes(lightId) ? undefined : groupId)
}

/** Give a switch plate another gang, with nothing on it yet. */
export function addGang(p: Project, switchId: ID): SwitchGroup | undefined {
  const pt = p.points.find((x) => x.id === switchId)
  if (!pt || !canTakeGang(p, pt)) return undefined
  const g: SwitchGroup = { id: uid(), lights: [], switches: [switchId] }
  p.switching.push(g)
  relay(p)
  return p.switching.find((x) => x.id === g.id)
}

/** Add a switch position to a set: the second makes it two-way. */
export function addSwitchTo(p: Project, groupId: ID, switchId: ID) {
  const g = p.switching.find((x) => x.id === groupId)
  if (!g || g.switches.includes(switchId)) return
  g.switches.push(switchId)
  relay(p)
}

export function removeSwitchFrom(p: Project, groupId: ID, switchId: ID) {
  const g = p.switching.find((x) => x.id === groupId)
  if (!g) return
  g.switches = g.switches.filter((id) => id !== switchId)
  relay(p)
}

/** Tidy the sets and re-lay every lighting circuit to suit them. */
export function relay(p: Project) {
  tidySwitching(p)
  rewireAllLighting(p)
}

// ───────────────────────── What is in each cable ─────────────────────────

export type CoreColour = 'brown' | 'blue' | 'black' | 'grey' | 'white' | 'earth'
export interface Core {
  colour: CoreColour
  /** Sleeving put on at each end to show what the core is really doing. */
  sleeve?: 'brown' | 'blue' | 'earth'
  /** Which conductor it is, for working out what it meets. */
  fn: JoinOf
  /** What it is, as it is said and picked: L, PL, SL, N, E, or not used. */
  as: CoreFn
  use: string
  /** Its number, on a cable whose cores are numbered instead of coloured. */
  no?: number
}
export interface Makeup {
  /** Insulated cores, not counting the earth. */
  cores: number
  /** Cores it would have if nobody had said. */
  usual: number
  name: string
  short: string
  /** On a circuit with all three phases. */
  phases: boolean
  conductors: Core[]
}

/** Numbers of cores a cable can be given. */
export const CORE_COUNTS = [1, 2, 3, 4, 5, 7, 12]

/** What a core can be: a letter to tap, and the word for it. */
export const CORE_FN: { id: CoreFn; short: string; label: string; phases?: boolean }[] = [
  { id: 'L', short: 'L', label: 'Phase' },
  { id: 'L2', short: 'L2', label: 'Phase 2', phases: true },
  { id: 'L3', short: 'L3', label: 'Phase 3', phases: true },
  { id: 'PL', short: 'PL', label: 'Permanent live' },
  { id: 'SL', short: 'SL', label: 'Switched live' },
  { id: 'N', short: 'N', label: 'Neutral' },
  { id: 'E', short: 'E', label: 'Earth' },
  { id: 'spare', short: '–', label: 'Not used' },
]
/** The ones there are to pick from on a circuit: the other two phases only where it has them. */
export const coreChoices = (c: Pick<Circuit, 'phase'> | undefined) => CORE_FN.filter((f) => !f.phases || c?.phase === '3P').map((f) => (f.id === 'L' && c?.phase === '3P' ? { ...f, short: 'L1', label: 'Phase 1' } : f))

/** What a conductor is called: however many switched lives there are in a cable, each is one. */
const said = (fn: CoreFn): CoreFn => (fn === 'SF' || fn === 'S1' || fn === 'S2' || fn === 'COM' ? 'SL' : fn)
const isLive = (fn: CoreFn) => fn === 'L' || fn === 'PL'
/** Live to start with, before any switch. */
const LIVE: CoreFn[] = ['L', 'PL']

const EARTH: Core = { colour: 'earth', fn: 'E', as: 'E', use: 'Earth' }
const COLOURS: Record<number, CoreColour[]> = { 1: ['brown'], 2: ['brown', 'blue'], 3: ['brown', 'black', 'grey'], 4: ['brown', 'black', 'grey', 'blue'] }

const cableIndex = new WeakMap<Cable[], Map<string, Cable[]>>()
/** The cables at each end, by what they end at. */
function cablesAt(p: Project, id: ID): Cable[] {
  if (!Object.isFrozen(p.cables)) return p.cables.filter((k) => k.a.id === id || k.b.id === id)
  let m = cableIndex.get(p.cables)
  if (!m) {
    m = new Map()
    for (const k of p.cables) for (const n of k.a.id === k.b.id ? [k.a] : [k.a, k.b]) m.set(n.id, [...(m.get(n.id) ?? []), k])
    cableIndex.set(p.cables, m)
  }
  return m.get(id) ?? []
}

/** What a cable has to carry to do its job, in the order the cores are used: what its cores are taken to be until they are set by hand. */
function carries(p: Project, cable: Cable, c: Circuit | undefined): { fns: CoreFn[]; extra?: CoreFn[] } {
  const end = (n: NodeRef) => (n.t === 'p' ? p.points.find((x) => x.id === n.id) : undefined)
  const three = c?.phase === '3P'
  const supply: CoreFn[] = three ? ['L', 'L2', 'L3', 'N'] : ['L', 'N']
  if (cable.role === 'link' || cable.role === 'feed') return { fns: supply }
  if (cable.role === 'strap') return { fns: ['S1', 'S2', 'COM'] }
  const a = end(cable.a)
  const b = end(cable.b)
  const sw = a && isSwitch(a.kind) ? a : b && isSwitch(b.kind) ? b : undefined
  const load = sw === a ? b : a
  // a combined fan and light with its fan on another gang of the same plate takes one more core
  const fanSet = load?.kind === 'ceiling-fan-light' && sw ? groupOfFan(p, load.id) : undefined
  const fanHere = !!fanSet && !!sw && fanSet.switches.includes(sw.id)
  if (fanHere && fanSet!.id === cable.group) return cable.role === 'switch' ? { fns: ['L', 'SF'], extra: ['N'] } : { fns: ['SF', 'N'] }
  const alone = fanHere && cablesAt(p, load!.id).some((k) => k.id !== cable.id && k.group === fanSet!.id && (k.a.id === sw!.id || k.b.id === sw!.id))
  const both = fanHere && !alone
  if (cable.role === 'switch') {
    if (!sw) return { fns: ['PL', 'SL', 'N'] }
    if (isSensor(sw.kind)) return { fns: ['L', 'SL', 'N'] }
    // something is fed on from the switch, so the neutral has to come down with the live
    const there = cablesAt(p, sw.id).filter((k) => k.id !== cable.id && k.circuitId === cable.circuitId)
    const on = there.some((k) => k.role === 'switched') && !there.some((k) => k.role === 'feed')
    if (both) return { fns: on ? ['L', 'SL', 'SF', 'N'] : ['L', 'SL', 'SF'], extra: ['N'] }
    return on ? { fns: ['L', 'SL', 'N'] } : { fns: ['L', 'SL'], extra: ['N'] }
  }
  if (cable.role === 'switched') {
    if ([a, b].some((x) => x && (isFan(x.kind) || x.kind === 'fan-isolator'))) return { fns: ['PL', 'SL', 'N'] }
    if (both) return { fns: ['SL', 'SF', 'N'], extra: ['PL'] }
    return { fns: ['SL', 'N'], extra: ['PL'] }
  }
  return { fns: supply }
}

const USE: Record<JoinOf, string> = {
  L: 'Phase',
  PL: 'Permanent live',
  N: 'Neutral',
  SL: 'Switched live',
  SF: 'Switched live, the second',
  S1: 'Switched live, L1 to L1',
  S2: 'Switched live, L2 to L2',
  COM: 'Switched live, COM to COM',
  L2: 'Phase 2',
  L3: 'Phase 3',
  spare: 'Not used',
  E: 'Earth',
}

/** Which core does what: the neutral on blue where there is a blue, on the last core otherwise. */
function assign(fns: CoreFn[], extra: CoreFn[] | undefined, n: number): CoreFn[] {
  // cores over and above what the job needs bring what else is useful, the neutral at a switch above all
  const need = [...fns]
  for (const f of extra ?? []) if (need.length < n && !need.includes(f)) need.push(f)
  let use = need
  if (need.length > n) {
    // too few cores: a fan on two runs without its permanent live; the rest lose what comes last
    if (n >= 2 && need.length === 3 && isLive(need[0]) && need[1] === 'SL' && need[2] === 'N' && !fns.includes('S1')) use = ['SL', 'N']
    use = use.slice(0, n)
  }
  const out: CoreFn[] = Array.from({ length: n }, () => 'spare')
  const hasN = use.includes('N') && n <= 4
  if (hasN) out[n - 1] = 'N'
  let i = 0
  for (const f of use) {
    if (hasN && f === 'N') continue
    while (out[i] !== 'spare') i++
    out[i] = f
  }
  return out
}

/** "Twin & earth", "3-core & earth", "4 cores + earth": what a cable of a type is called by its cores. */
export function coreName(type: CableTypeId, n: number): string {
  if (type === 'te') return n === 1 ? 'Single & earth' : n === 2 ? 'Twin & earth' : `${n}-core & earth`
  if (type === 'singles70' || type === 'singles90') return `${n} single${n === 1 ? '' : 's'} + earth`
  return `${n} core${n === 1 ? '' : 's'} + earth`
}

/**
 * Which conductor each core set by hand is. A switched live is one of several
 * where a cable has more than one: between two-way switches they go to L1, L2
 * and COM in turn; anywhere else the first is the light's and the next is
 * another gang's, or the fan's.
 */
function conductorsOf(picks: CoreFn[], jobs: CoreFn[], role: CableRole): CoreFn[] {
  const strap: CoreFn[] = ['S1', 'S2', 'COM']
  const fanOnly = jobs.includes('SF') && !jobs.includes('SL')
  let nth = 0
  return picks.map((pick) => {
    const as = said(pick)
    if (role === 'strap') return isLive(as) || as === 'SL' ? (strap[nth++] ?? 'SL') : as
    if (as !== 'SL') return as
    return nth++ === 0 && !fanOnly ? 'SL' : 'SF'
  })
}

export function cableMakeup(p: Project, cable: Cable): Makeup {
  const c = p.circuits.find((x) => x.id === cable.circuitId)
  const type = c ? cableSize(c, cable).type : 'te'
  const { fns, extra } = carries(p, cable, c)
  const usual = Math.max(2, fns.length)
  const n = Math.max(1, cable.spec?.cores ?? cable.uses?.length ?? usual)
  const colours = COLOURS[n]
  const jobs = assign(fns, extra, n)
  const phases = c?.phase === '3P'
  // one core more than have been set is not used until it is
  const picks = cable.uses && Array.from({ length: n }, (_, i): CoreFn => said(cable.uses![i] ?? 'spare'))
  const real = picks ? conductorsOf(picks, jobs, cable.role) : jobs
  const conductors = real.map((fn, i): Core => {
    const as = picks?.[i] ?? said(fn)
    const colour = colours?.[i] ?? 'white'
    let sleeve: Core['sleeve']
    if (as === 'N') sleeve = colour === 'blue' ? undefined : 'blue'
    else if (as === 'E') sleeve = 'earth'
    else if (as !== 'spare' && !(as === 'L2' && colour === 'black') && !(as === 'L3' && colour === 'grey')) sleeve = colour === 'brown' ? undefined : 'brown'
    const use = as === 'L' ? (phases ? 'Phase 1' : 'Phase') : isLive(as) ? USE[as] : USE[fn]
    return { colour, fn, as, use, ...(sleeve ? { sleeve } : {}), ...(colours ? {} : { no: i + 1 }) }
  })
  return {
    cores: n,
    usual,
    name: cable.spec?.name || coreName(type, n),
    short: cable.spec?.name || (n === 2 ? 'T&E' : `${n}C+E`),
    phases,
    conductors: [...conductors, EARTH],
  }
}

/** "L · SL · N · E": a cable by what its cores are. */
export const coreLetters = (p: Project, cable: Cable): string => lettersOf(cableMakeup(p, cable))

const lettersOf = (m: Makeup): string =>
  m.conductors
    .filter((x) => x.as !== 'spare')
    .map((x) => (x.as === 'L' && m.phases ? 'L1' : x.as))
    .join(' · ')

/** The cores of a cable as they stand, for picking from. */
const picksOf = (p: Project, k: Cable): CoreFn[] => cableMakeup(p, k).conductors.slice(0, -1).map((x) => x.as)

/** Work out again what part a cable plays, from its ends and from its cores where they are set. */
function placeCable(p: Project, k: Cable) {
  delete k.roleSet
  if (isLighting(p.circuits.find((x) => x.id === k.circuitId))) return rewireLighting(p, k.circuitId)
  const plate = (n: NodeRef) => n.t === 'p' && isSwitch(p.points.find((x) => x.id === n.id)?.kind ?? '')
  k.role = roleByCores(k, roleFor({ ...p, cables: p.cables.filter((x) => x.id !== k.id) }, k.circuitId, k.a, k.b).role, plate(k.a) && plate(k.b))
}

/** Say what one core of a cable is. It is one wire, so that is what it is at both ends. */
export function setCore(p: Project, cableId: ID, i: number, as: CoreFn) {
  const k = p.cables.find((x) => x.id === cableId)
  if (!k) return
  const picks = picksOf(p, k)
  if (i < 0 || i >= picks.length) return
  picks[i] = said(as)
  k.uses = picks
  k.drawn = true
  placeCable(p, k)
}

/** Leave the cores of a cable to the app again. */
export function clearCores(p: Project, cableId: ID) {
  const k = p.cables.find((x) => x.id === cableId)
  if (!k) return
  delete k.uses
  placeCable(p, k)
}

/** Give a cable another number of cores. What was set on the ones it had stays set. */
export function setCores(p: Project, k: Cable, n: number) {
  const { cores: _, ...spec } = k.spec ?? {}
  const usual = cableMakeup(p, { ...k, spec, uses: undefined }).usual
  if (k.uses) {
    const now = picksOf(p, k)
    const auto = picksOf(p, { ...k, uses: undefined, spec: { ...spec, cores: n } })
    // a core that is new is whatever is still missing, if anything is
    const missing = auto.filter((x) => x !== 'spare' && !now.includes(x) && !(isLive(x) && now.some(isLive)))
    k.uses = Array.from({ length: n }, (_, i) => now[i] ?? missing.shift() ?? 'spare')
  }
  if (n !== usual) k.spec = { ...spec, cores: n }
  else if (Object.keys(spec).length) k.spec = spec
  else delete k.spec
}

// ───────────────────────── What goes in each terminal ─────────────────────────

export interface Wire {
  cableId: ID
  /** Where the cable goes. */
  to: string
  core: Core
}
export interface Terminal {
  name: string
  wires: Wire[]
  note?: string
  /** What these conductors are, and how they are joined. */
  of: JoinOf
  joint: Joint
  /** How they were said to be joined, as against what is usual. */
  chosen?: boolean
}
export interface TermBlock {
  title: string
  note?: string
  terminals: Terminal[]
}

export const JOINTS: { id: JoinType; label: string; short: string; sub: string }[] = [
  { id: 'terminal', label: 'On the terminal', short: 'Terminal', sub: 'Straight into the accessory' },
  { id: 'strip', label: 'Connector block', short: 'Connector block', sub: 'Screw terminal strip' },
  { id: 'lever', label: 'Lever connector', short: 'Lever connector', sub: 'Wago 221 and the like' },
  { id: 'push', label: 'Push-in connector', short: 'Push-in connector', sub: 'Wago 2273 and the like' },
  { id: 'crimp', label: 'Crimped', short: 'Crimp', sub: 'Through-crimp, insulated' },
  { id: 'solder', label: 'Soldered', short: 'Soldered', sub: 'Soldered and sleeved' },
]
export const JOINT: Record<JoinType, (typeof JOINTS)[number]> = Object.fromEntries(JOINTS.map((j) => [j.id, j])) as Record<JoinType, (typeof JOINTS)[number]>

/** Say how a set of conductors is joined at a point. Undefined puts it back to what is usual. */
export function setJoint(p: Project, pointId: ID, of: JoinOf, joint: Joint | undefined) {
  const pt = p.points.find((x) => x.id === pointId)
  if (!pt) return
  const joins = { ...pt.joins }
  if (joint) joins[of] = joint
  else delete joins[of]
  if (Object.keys(joins).length) pt.joins = joins
  else delete pt.joins
}

/** The cables down to a switch from the lights: the ones a neutral would come in. */
const dropsAt = (p: Project, switchId: ID) => cablesAt(p, switchId).filter((k) => k.role === 'switch')

/** The cable a switch gets its live and sends it back in. */
export const dropTo = (p: Project, switchId: ID): Cable | undefined => dropsAt(p, switchId)[0]

/** Whether there is a neutral at a switch, whoever put it there. */
export function neutralAt(p: Project, switchId: ID): boolean {
  return cablesAt(p, switchId).some((k) => cableMakeup(p, k).conductors.some((x) => x.fn === 'N'))
}

/** Bring the neutral down to a switch in one more core of its drop, or go back to the usual cable. */
export function setNeutralAt(p: Project, switchId: ID, on: boolean) {
  const drop = dropsAt(p, switchId)[0]
  if (!drop) return
  if (drop.uses) {
    // cores set by hand stay as they were set: the neutral takes one that is not used, or one more
    const uses = picksOf(p, drop)
    if (!on) drop.uses = uses.map((x) => (x === 'N' ? 'spare' : x))
    else if (!uses.includes('N')) {
      const i = uses.indexOf('spare')
      if (i >= 0) uses[i] = 'N'
      else uses.push('N')
      drop.uses = uses
      if (drop.spec?.cores) drop.spec = { ...drop.spec, cores: uses.length }
    }
    return
  }
  const spec = { ...drop.spec }
  delete spec.cores
  drop.spec = spec
  if (on) {
    const m = cableMakeup(p, drop)
    if (!m.conductors.some((x) => x.fn === 'N')) spec.cores = m.usual + 1
  }
  if (!Object.keys(spec).length) delete drop.spec
}

/** What lands on each terminal at a point, and how it is joined there. */
export function terminations(p: Project, pointId: ID): TermBlock[] {
  const pt = p.points.find((x) => x.id === pointId)
  const c = pt && p.circuits.find((x) => x.id === pt.circuitId)
  if (!pt || !c) return []
  const me = P(pointId)
  const at = cablesAt(p, pointId).filter((k) => k.circuitId === c.id && (same(k.a, me) || same(k.b, me)))
  if (!at.length) return []
  const other = (k: Cable) => {
    const n = same(k.a, me) ? k.b : k.a
    if (n.t === 'b') return p.boards.find((x) => x.id === n.id)?.name ?? 'the board'
    const o = p.points.find((x) => x.id === n.id)
    return o ? o.label || pointKind(o.kind).label : '—'
  }
  const otherPt = (k: Cable) => {
    const n = same(k.a, me) ? k.b : k.a
    return n.t === 'p' ? p.points.find((x) => x.id === n.id) : undefined
  }
  const made = new Map(at.map((k) => [k.id, cableMakeup(p, k)]))
  /** Every core of these cables that does one of these jobs. */
  const on = (list: Cable[], ...fns: JoinOf[]): Wire[] => list.flatMap((k) => made.get(k.id)!.conductors.filter((x) => fns.includes(x.fn)).map((core) => ({ cableId: k.id, to: other(k), core })))
  const drop = <T>(list: (T | false | undefined)[]): T[] => list.filter((x): x is T => !!x)
  const term = (name: string, of: JoinOf, wires: Wire[], note?: string, usual: JoinType = 'terminal'): Terminal | false => {
    if (!wires.length) return false
    const said = pt.joins?.[of]
    return { name, of, wires, note, joint: said ?? { type: usual }, ...(said ? { chosen: true } : {}) }
  }
  const earths = (): Terminal | false => term('Earth', 'E', on(at, 'E'), 'Sleeve every bare earth green-and-yellow.')
  const parked = (): Terminal | false => term('Not used', 'spare', on(at, 'spare'), 'Parked, each in a way of its own.', 'strip')
  const feeds = at.filter((k) => k.role === 'feed' || k.role === 'link')
  const blocks: TermBlock[] = []

  if (pt.kind === 'fan-isolator') {
    blocks.push({
      title: '3-pole switch',
      note: 'Three poles, straight through: each core in at the top leaves on the same pole at the bottom.',
      terminals: drop([term('Pole 1 — live', 'L', on(at, ...LIVE)), term('Pole 2 — switched live', 'SL', on(at, 'SL', 'SF', 'S1', 'S2', 'COM')), term('Pole 3 — neutral', 'N', on(at, 'N')), parked(), earths()]),
    })
    return blocks
  }

  if (pt.kind === 'jb') {
    blocks.push({
      title: 'Joint box',
      terminals: drop([
        term(c.phase === '3P' ? 'L1' : 'Live', 'L', on(at, ...LIVE), undefined, 'lever'),
        term('L2', 'L2', on(at, 'L2'), undefined, 'lever'),
        term('L3', 'L3', on(at, 'L3'), undefined, 'lever'),
        term('Switched live', 'SL', on(at, 'SL'), undefined, 'lever'),
        term('Switched live, the second', 'SF', on(at, 'SF'), undefined, 'lever'),
        term('Switched live, L1 to L1', 'S1', on(at, 'S1'), undefined, 'lever'),
        term('Switched live, L2 to L2', 'S2', on(at, 'S2'), undefined, 'lever'),
        term('Switched live, COM to COM', 'COM', on(at, 'COM'), undefined, 'lever'),
        term('Neutral', 'N', on(at, 'N'), undefined, 'lever'),
        parked(),
        term('Earth', 'E', on(at, 'E'), 'Sleeve every bare earth green-and-yellow.', 'lever'),
      ]),
    })
    return blocks
  }

  if (isSwitch(pt.kind)) {
    const groups = groupsOfSwitch(p, pt.id)
    const sensor = isSensor(pt.kind)
    const sets = isLighting(c)
    // switched lives that are nobody's yet: a gang with none of its own takes the next of them
    const taken = new Set<Core>()
    const claim = (list: Wire[]) => {
      for (const w of list) taken.add(w.core)
      return list
    }
    const plain = at.filter((k) => k.role !== 'strap')
    const loadOf = (g: SwitchGroup) => {
      const forFan = (k: Cable) => {
        const o = otherPt(k)
        return !!o && !!g.fans?.includes(o.id)
      }
      const mine = sets ? at.filter((k) => k.group === g.id || forFan(k)) : at.filter((k) => k.role !== 'feed' && k.role !== 'link')
      return [...on(mine.filter((k) => k.group === g.id || !sets), 'SL'), ...on(mine.filter((k) => forFan(k)), 'SF')]
    }
    const loads = new Map(groups.map((g) => [g.id, claim(loadOf(g))]))
    for (const g of groups) {
      if (loads.get(g.id)!.length || (wayOf(g, pt.id) !== 'one-way' && g.switches[0] !== pt.id)) continue
      const next = on(plain, 'SL', 'SF').find((w) => !taken.has(w.core))
      if (next) loads.set(g.id, claim([next]))
    }
    groups.forEach((g, gi) => {
      const forFan = (k: Cable) => {
        const o = otherPt(k)
        return !!o && !!g.fans?.includes(o.id)
      }
      const mine = sets ? at.filter((k) => k.group === g.id || forFan(k)) : at.filter((k) => k.role !== 'feed' && k.role !== 'link')
      const drops = mine.filter((k) => k.role === 'switch')
      const outs = mine.filter((k) => k.role === 'switched')
      const straps = mine.filter((k) => k.role === 'strap')
      const way = wayOf(g, pt.id)
      // the permanent live and the switched live, wherever they arrive from
      const shared = !drops.length ? at.filter((k) => k.role === 'switch' && !mine.includes(k)) : []
      let live: Wire[] = [...on(drops, ...LIVE), ...(outs.length ? on([...feeds, ...shared], ...LIVE) : []), ...on(outs, ...LIVE)]
      const load = loads.get(g.id)!
      if (!live.length && load.length) live = on(plain, ...LIVE)
      const title = `${groups.length > 1 ? `Gang ${gi + 1} — ` : ''}set ${groupLetter(p, g)}, ${sensor ? 'sensor' : pt.kind === 'fan-control' ? 'fan speed' : way}`
      let terminals: (Terminal | false)[]
      let note: string | undefined
      if (sensor) {
        terminals = [term('L — live', 'L', live), term('Load — switched live', 'SL', load), term('N — neutral', 'N', on(drops, 'N'))]
      } else if (way === 'one-way') {
        terminals = [term('COM', 'L', live, 'Live in'), term('L1', forFan(mine[0] ?? at[0]) && !g.lights.length ? 'SF' : 'SL', load, 'Switched live out')]
        if (!live.length || !load.length) note = 'This gang is not connected yet.'
      } else if (way === 'intermediate') {
        const [s1, s2] = straps
        terminals = [
          term('L1 and L2, one side', 'S1', s1 ? on([s1], 'S1', 'S2') : []),
          term('L1 and L2, other side', 'S2', s2 ? on([s2], 'S1', 'S2') : []),
          term('COM to COM — joined in a connector', 'COM', on(straps, 'COM'), 'It passes straight through: it does not go on the switch.', 'strip'),
        ]
        note = 'An intermediate switch has four terminals and swaps L1 and L2 over.'
      } else {
        terminals = [
          term('L1', 'S1', [...live, ...on(straps, 'S1')], live.length ? 'Live in, and on to L1 at the other switch' : undefined),
          term('L2', 'S2', [...load, ...on(straps, 'S2')], load.length ? 'Switched live out, and on to L2 at the other switch' : undefined),
          term('COM', 'COM', on(straps, 'COM')),
        ]
        note = live.length ? 'This is the end the supply and the light come to.' : 'The far end: only the 3-core & earth comes here.'
        if (!straps.length) note = 'A two-way switch needs a 3-core & earth to its partner.'
      }
      blocks.push({ title, note, terminals: drop(terminals) })
    })
    if (!groups.length) blocks.push({ title: 'Switch', note: isLighting(c) ? 'This switch does not work anything yet.' : undefined, terminals: drop([term('COM', 'L', on(at, ...LIVE)), term('L1', 'SL', on(at, 'SL', 'SF'))]) })
    const neutrals = sensor ? on(at.filter((k) => k.role !== 'switch'), 'N') : on(at, 'N')
    blocks.push({
      title: 'Behind the plate',
      note: groups.length > 1 && feeds.length ? 'Link the permanent live across to each gang.' : undefined,
      terminals: drop([
        sensor ? term('N — neutral', 'N', neutrals) : term(`Neutral${neutrals.length > 1 ? 's' : ''}${(pt.joins?.N?.type ?? 'strip') === 'terminal' ? '' : neutrals.length > 1 ? ' — joined in a connector' : ' — parked in a connector'}`, 'N', neutrals, 'Not on the switch itself, unless it has a neutral terminal.', 'strip'),
        parked(),
        earths(),
      ]),
    })
    return blocks
  }

  // a light, a fan, a socket or anything else on the circuit
  const drops = at.filter((k) => k.role === 'switch')
  const switched = at.filter((k) => k.role === 'switched')
  const fan = isFan(pt.kind)
  const loop = on(at, ...LIVE)
  const sl = on(at, 'SL', 'S1', 'S2', 'COM')
  const sf = on(at, 'SF')
  const group = groupOfLight(p, pt.id)
  const isSwitched = (!!group && group.switches.length > 0) || sl.length > 0 || sf.length > 0
  const comesFromSwitch = switched.some((k) => {
    const o = otherPt(k)
    return !!o && isSwitch(o.kind)
  })
  if (!isLighting(c) || !isLamp(pt.kind)) {
    blocks.push({
      title: pointKind(pt.kind).label,
      terminals: drop([
        term(c.phase === '3P' ? 'L1' : isSwitched ? 'L — permanent live' : 'L', 'L', loop),
        term('L2', 'L2', on(at, 'L2')),
        term('L3', 'L3', on(at, 'L3')),
        term('Switched live', 'SL', [...sl, ...sf]),
        term('N', 'N', on(at, 'N')),
        parked(),
        earths(),
      ]),
    })
    return blocks
  }
  const ceilingFan = isCeilingFan(pt.kind)
  const combined = pt.kind === 'ceiling-fan-light'
  const what = fan || pt.kind === 'ceiling-fan' ? 'fan' : combined ? 'fan and light' : 'lamp'
  const runOn = fan && loop.length > 0
  blocks.push({
    title: fan ? 'Extractor fan' : ceilingFan ? pointKind(pt.kind).label : feeds.length || drops.length ? 'Ceiling rose / light fitting' : 'Light fitting',
    note: !isSwitched ? `Not switched: the ${what} is on whenever the circuit is.` : runOn ? 'The permanent live keeps the fan running on after the light goes off.' : comesFromSwitch && !loop.length ? 'Fed from its switch: there is no permanent live here.' : undefined,
    terminals: drop([
      term(isSwitched ? (fan ? 'L — permanent live' : 'Loop — permanent live') : 'L', 'L', loop, isSwitched && !fan ? `Not to the ${what}.` : undefined),
      isSwitched && term(fan ? 'SL / T — switched live' : combined && sf.length ? 'Switched live — light' : 'Switched live', 'SL', sl, combined && sf.length ? "With the light's live." : `With the ${what}'s live.`),
      term('Switched live — fan', 'SF', sf, "With the fan's live."),
      term('Neutral', 'N', on(at, 'N'), `With the ${what}'s neutral.`),
      parked(),
      earths(),
    ]),
  })
  return blocks
}

/** Every connector on the job, or on some of its circuits, by kind, with how many are wanted. */
export function connectorCount(p: Project, only?: ReadonlySet<ID>): Map<JoinType, number> {
  const out = new Map<JoinType, number>()
  for (const pt of p.points) {
    if (!pt.circuitId || (only && !only.has(pt.circuitId))) continue
    for (const b of terminations(p, pt.id))
      for (const t of b.terminals) {
        if (t.joint.type === 'terminal') continue
        // each parked core has a way of its own; anything else shares one
        out.set(t.joint.type, (out.get(t.joint.type) ?? 0) + (t.of === 'spare' ? t.wires.length : 1))
      }
  }
  return out
}

// ───────────────────────── Checks ─────────────────────────

export interface LightingIssue {
  code: string
  level: 'fail' | 'warn' | 'info'
  text: string
  /** The point or cable it is about. */
  pointId?: ID
  cableId?: ID
}

/** What a remark on the wiring is put away under. */
export const wireKey = (c: ID, x: LightingIssue) => `w:${c}:${x.code}:${x.pointId ?? x.cableId ?? ''}`
export const wireKind = (x: LightingIssue) => `w:${x.code}`

const nameOf = (p: Project, n: NodeRef) => {
  if (n.t === 'b') return p.boards.find((x) => x.id === n.id)?.name ?? 'the board'
  const o = p.points.find((x) => x.id === n.id)
  return o ? o.label || pointKind(o.kind).label : '—'
}

/** What would stop the lighting on a circuit working as it is drawn. Only worked out when it is asked for. */
export function lightingIssues(p: Project, circuitId: ID): LightingIssue[] {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return []
  const out: LightingIssue[] = []
  const pts = p.points.filter((x) => x.circuitId === circuitId)
  for (const pt of pts) {
    if (isSwitch(pt.kind)) {
      const gs = groupsOfSwitch(p, pt.id)
      if (!gs.length || gs.every((g) => !setSize(g))) out.push({ code: 'idle-switch', level: 'warn', text: `${nameOf(p, P(pt.id))} does not work anything yet. Select it and choose its lights.`, pointId: pt.id })
      if (pt.kind === 'switch-2way' && gs.length && gs.every((g) => g.switches.length === 1)) out.push({ code: 'lone-two-way', level: 'info', text: `${nameOf(p, P(pt.id))} is a two-way switch on its own. Add a second switch for the same lights, or it works as a one-way.`, pointId: pt.id })
    } else if (isLamp(pt.kind) && !groupOfLight(p, pt.id)?.switches.length && !groupOfFan(p, pt.id)?.switches.length && pts.some((o) => isSwitch(o.kind))) {
      out.push({ code: 'unswitched', level: 'info', text: `${nameOf(p, P(pt.id))} is not switched: it is on whenever the circuit is.`, pointId: pt.id })
    }
  }
  const want = lightingPlan(p, circuitId)
  const mine = p.cables.filter((k) => k.circuitId === circuitId && k.role !== 'link')
  const used = new Set<string>(want.flatMap((w) => (w.k ? [w.k.id] : [])))
  for (const w of want) {
    if (w.k) continue
    const exact = mine.find((k) => !used.has(k.id) && matches(k, w) && k.role === w.role)
    const k = exact ?? mine.find((x) => !used.has(x.id) && matches(x, w))
    const need = cableMakeup(p, { id: '', circuitId, a: w.a, b: w.b, route: 'auto', via: [], role: w.role, group: w.group })
    if (!k) out.push({ code: 'no-cable', level: 'fail', text: `No cable between ${nameOf(p, w.a)} and ${nameOf(p, w.b)}. It needs a ${need.name.toLowerCase()}: ${lettersOf(need)}.`, pointId: w.b.t === 'p' ? w.b.id : undefined })
    else {
      used.add(k.id)
      if (!exact) out.push({ code: 'other-cores', level: 'fail', text: `The cable between ${nameOf(p, w.a)} and ${nameOf(p, w.b)} carries ${coreLetters(p, k)} where this switching needs ${lettersOf(need)}.`, cableId: k.id })
    }
  }
  for (const k of mine) if (!used.has(k.id)) out.push({ code: 'spare-cable', level: 'warn', text: `The cable between ${nameOf(p, k.a)} and ${nameOf(p, k.b)} is not part of the wiring this switching needs.`, cableId: k.id })
  // anything the cables do not reach, which is what matters where they were all drawn by hand
  const seen = new Set<ID>([c.boardId])
  for (const queue = [c.boardId]; queue.length; ) {
    const u = queue.shift()!
    for (const k of p.cables) {
      if (k.circuitId !== circuitId) continue
      const o = k.a.id === u ? k.b.id : k.b.id === u ? k.a.id : undefined
      if (o !== undefined && !seen.has(o)) {
        seen.add(o)
        queue.push(o)
      }
    }
  }
  for (const pt of pts) if (!seen.has(pt.id) && !out.some((x) => x.pointId === pt.id && x.level === 'fail')) out.push({ code: 'unreached', level: 'fail', text: `No cable reaches ${nameOf(p, P(pt.id))} from the board.`, pointId: pt.id })
  // cables with fewer cores than their job takes
  for (const k of mine) {
    const m = cableMakeup(p, k)
    if (!k.uses && m.cores < m.usual) out.push({ code: 'few-cores', level: 'warn', text: `The cable between ${nameOf(p, k.a)} and ${nameOf(p, k.b)} has ${m.cores} core${m.cores === 1 ? '' : 's'}, where ${m.usual} would usually be used.`, cableId: k.id })
  }
  return out
}
