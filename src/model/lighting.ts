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
import { roomForItem } from '../geom/geom'
import { POINT_KIND, pointKind } from './catalog'
import { uid } from './ops'
import type { Cable, CableRole, Circuit, ID, NodeRef, Placed, Point, Project, SwitchGroup } from './types'

/** How many separate switches a plate carries. */
export const GANGS: Record<string, number> = { switch1: 1, switch2: 2, switch3: 3, 'switch-2way': 1, dimmer: 1, 'pull-cord': 1, pir: 1 }
/** Plates that can be swapped for one with more gangs. */
const MORE_GANGS: Record<string, string> = { switch1: 'switch2', 'switch-2way': 'switch2', switch2: 'switch3' }

export const isSwitch = (kind: string) => kind in GANGS
/** Things a switch can work: light fittings and extractor fans. Emergency lights stay permanently fed. */
export const isLamp = (kind: string) => kind === 'extractor' || (POINT_KIND[kind]?.group === 'Lighting' && kind !== 'emergency-light' && kind !== 'exit-sign')
const isFan = (kind: string) => kind === 'extractor'
/** Controls that need a neutral to work. */
const needsNeutral = (kind: string) => kind === 'pir'
export const isLighting = (c: Circuit | undefined): boolean => c?.kind === 'lighting'

export type LightWiring = 'light' | 'switch'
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
]
export const wiringOf = (c: Circuit | undefined): LightWiring => c?.lightWiring ?? 'light'

// ───────────────────────── Sets ─────────────────────────

export const groupOfLight = (p: Project, id: ID): SwitchGroup | undefined => p.switching.find((g) => g.lights.includes(id))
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

export type Way = 'one-way' | 'two-way' | 'intermediate'
/** What sort of switch a position in a set has to be. */
export function wayOf(g: SwitchGroup, switchId: ID): Way {
  const i = g.switches.indexOf(switchId)
  if (g.switches.length <= 1) return 'one-way'
  return i === 0 || i === g.switches.length - 1 ? 'two-way' : 'intermediate'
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

/** Drop anything that has gone, keep each set to one circuit, and put its lights and switches in cabling order. */
export function tidySwitching(p: Project) {
  p.switching ??= []
  const pts = byId(p)
  const taken = new Set<ID>()
  for (const g of p.switching) {
    const lamp = (id: ID) => {
      const x = pts.get(id)
      return !!x && !!x.circuitId && isLamp(x.kind)
    }
    const sw = (id: ID) => {
      const x = pts.get(id)
      return !!x && !!x.circuitId && isSwitch(x.kind)
    }
    let lights = [...new Set(g.lights)].filter(lamp)
    let switches = [...new Set(g.switches)].filter(sw)
    const cid = pts.get(lights[0] ?? switches[0])?.circuitId
    lights = lights.filter((id) => pts.get(id)!.circuitId === cid && !taken.has(id))
    switches = switches.filter((id) => pts.get(id)!.circuitId === cid)
    lights.forEach((id) => taken.add(id))
    // fans hang off the first light or the switch, so they go last
    const lead = lights[0]
    const lamps = lights.filter((id) => id === lead || !isFan(pts.get(id)!.kind))
    const fans = lights.filter((id) => id !== lead && isFan(pts.get(id)!.kind))
    g.lights = [...chain(p, lamps.map((id) => pts.get(id)!)).map((x) => x.id), ...fans]
    g.switches = chain(p, switches.map((id) => pts.get(id)!)).map((x) => x.id)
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

const roomOf = (p: Project, it: Point) => {
  const b = p.buildings.find((x) => x.id === it.buildingId)
  const l = b?.levels.find((x) => x.id === it.levelId)
  const r = roomForItem(l, it)
  return r ? `${it.levelId}:${r.id}` : undefined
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
  const room = roomOf(p, pt)
  const mates = p.points.filter((o) => o.id !== pt.id && o.circuitId === c.id)
  const inRoom = (o: Point) => !!room && roomOf(p, o) === room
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
    const spare = mates.filter((o) => isSwitch(o.kind) && inRoom(o) && groupsOfSwitch(p, o.id).every((g) => g.lights.length === 0))
    if (spare.length) {
      const sw = nearest(p, pt, spare)
      const empty = groupsOfSwitch(p, sw.id)[0]
      if (empty) empty.lights.push(pt.id)
      else p.switching.push({ id: uid(), lights: [pt.id], switches: [sw.id] })
      return `Worked by the switch in this room (${groupLetter(p, groupOfLight(p, pt.id)!)})`
    }
    return undefined
  }

  if (!isSwitch(pt.kind) || groupsOfSwitch(p, pt.id).length) return undefined
  const lamps = mates.filter((o) => isLamp(o.kind))
  const loose = lamps.filter((o) => inRoom(o) && !groupOfLight(p, o.id))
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
  if (loose.length) {
    const g: SwitchGroup = { id: uid(), lights: loose.map((o) => o.id), switches: [pt.id] }
    p.switching.push(g)
    leadNear(p, g, pt)
    return `Works the ${plural(loose.length, 'light')} in this room (${groupLetter(p, g)})`
  }
  const here = switched.filter(inRoom)
  const pool = here.length ? here : pt.kind === 'switch-2way' ? switched : []
  if (pool.length) return join(groupOfLight(p, nearest(p, pt, pool).id)!)
  return undefined
}

// ───────────────────────── The cables a circuit needs ─────────────────────────

export interface Want {
  a: NodeRef
  b: NodeRef
  role: CableRole
  group?: ID
}

const P = (id: ID): NodeRef => ({ t: 'p', id })
const same = (a: NodeRef, b: NodeRef) => a.t === b.t && a.id === b.id
const pair = (a: NodeRef, b: NodeRef) => (a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`)

/** The cables a lighting circuit needs for its switching to work, keeping the supply runs that are already there. */
export function lightingPlan(p: Project, circuitId: ID): Want[] {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return []
  const method = wiringOf(c)
  const board: NodeRef = { t: 'b', id: c.boardId }
  const boardItem = p.boards.find((b) => b.id === c.boardId)
  const pts = p.points.filter((x) => x.circuitId === circuitId)
  const at = new Map(pts.map((x) => [x.id, x]))
  const groups = (p.switching ?? []).filter((g) => g.lights.length > 0 && g.switches.length > 0 && at.has(g.lights[0]) && at.has(g.switches[0]))
  const switchedLamps = new Set(groups.flatMap((g) => g.lights))

  // everything the supply itself calls at
  const spine: ID[] = []
  for (const pt of pts) {
    if (isSwitch(pt.kind) || pt.kind === 'fan-isolator') continue
    if (!switchedLamps.has(pt.id)) spine.push(pt.id)
  }
  for (const g of groups) {
    const id = method === 'light' ? g.lights[0] : g.switches[0]
    if (!spine.includes(id)) spine.push(id)
  }
  const onSpine = new Set(spine)
  const want: Want[] = []

  // supply runs already in place between those stay where they are
  const comp = new Map<string, string>()
  const find = (k: string): string => {
    let r = k
    while (comp.get(r) && comp.get(r) !== r) r = comp.get(r)!
    return r
  }
  const BOARD = '#board'
  const keyOf = (n: NodeRef) => (n.t === 'b' ? BOARD : n.id)
  comp.set(BOARD, BOARD)
  for (const id of spine) comp.set(id, id)
  const degree = new Map<string, number>()
  const bump = (k: string) => degree.set(k, (degree.get(k) ?? 0) + 1)
  for (const k of p.cables) {
    if (k.circuitId !== circuitId || k.role !== 'feed') continue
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
  // then each one left is picked up from the nearest that is already fed
  const where = (k: string): Placed | undefined => (k === BOARD ? boardItem : at.get(k))
  for (;;) {
    const root = find(BOARD)
    const fed = [BOARD, ...spine].filter((k) => find(k) === root)
    const unfed = spine.filter((k) => find(k) !== root)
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

  // then what each set needs
  const isolators = pts.filter((x) => x.kind === 'fan-isolator')
  const usedIso = new Set<ID>()
  for (const g of groups) {
    const lights = g.lights.filter((id) => at.has(id))
    const switches = g.switches.filter((id) => at.has(id))
    const lead = lights[0]
    const s0 = switches[0]
    const run = lights.filter((id) => id === lead || !isFan(at.get(id)!.kind))
    const fans = lights.filter((id) => id !== lead && isFan(at.get(id)!.kind))
    const source = method === 'light' ? lead : s0
    if (method === 'light') want.push({ a: P(lead), b: P(s0), role: 'switch', group: g.id })
    else want.push({ a: P(s0), b: P(lead), role: 'switched', group: g.id })
    for (let i = 1; i < run.length; i++) want.push({ a: P(run[i - 1]), b: P(run[i]), role: 'switched', group: g.id })
    for (const f of fans) {
      const fan = at.get(f)!
      const iso = isolators.find((x) => !usedIso.has(x.id) && roomOf(p, x) !== undefined && roomOf(p, x) === roomOf(p, fan))
      if (iso) {
        usedIso.add(iso.id)
        want.push({ a: P(source), b: P(iso.id), role: 'switched', group: g.id })
        want.push({ a: P(iso.id), b: P(f), role: 'switched', group: g.id })
      } else want.push({ a: P(source), b: P(f), role: 'switched', group: g.id })
    }
    for (let i = 1; i < switches.length; i++) want.push({ a: P(switches[i - 1]), b: P(switches[i]), role: 'strap', group: g.id })
  }
  return want
}

const matches = (k: Cable, w: Want) => pair(k.a, k.b) === pair(w.a, w.b)

/** Lay a lighting circuit's cables out to suit its switching, keeping the routes of the ones that stay. */
export function rewireLighting(p: Project, circuitId: ID) {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return
  tidySwitching(p)
  const want = lightingPlan(p, circuitId)
  const mine = p.cables.filter((k) => k.circuitId === circuitId)
  const used = new Set<Cable>()
  const made: Cable[] = []
  for (const w of want) {
    const k = mine.find((x) => !used.has(x) && matches(x, w) && x.role === w.role && (x.group ?? '') === (w.group ?? '')) ?? mine.find((x) => !used.has(x) && matches(x, w) && x.role !== 'link')
    if (k) {
      used.add(k)
      k.role = w.role
      if (w.group) k.group = w.group
      else delete k.group
    } else made.push({ id: uid(), circuitId, a: w.a, b: w.b, route: 'auto', via: [], role: w.role, ...(w.group ? { group: w.group } : {}) })
  }
  p.cables = p.cables.filter((k) => k.circuitId !== circuitId || used.has(k) || k.role === 'link')
  p.cables.push(...made)
}

/** What a cable drawn by hand between two things is: the job the switching has waiting for it, or else what the two ends suggest. */
export function roleFor(p: Project, circuitId: ID, a: NodeRef, b: NodeRef): { role: CableRole; group?: ID } {
  const c = p.circuits.find((x) => x.id === circuitId)
  const kindOf = (n: NodeRef) => (n.t === 'p' ? p.points.find((x) => x.id === n.id)?.kind : undefined)
  const ka = kindOf(a)
  const kb = kindOf(b)
  const control = [ka, kb].some((k) => !!k && !!pointKind(k).control)
  if (!c || !isLighting(c)) return { role: control ? 'switch' : 'feed' }
  const have = p.cables.filter((k) => k.circuitId === circuitId)
  const w = lightingPlan(p, circuitId).find((x) => pair(x.a, x.b) === pair(a, b) && !have.some((k) => matches(k, x) && k.role === x.role && (k.group ?? '') === (x.group ?? '')))
  if (w) return { role: w.role, group: w.group }
  const sa = !!ka && isSwitch(ka)
  const sb = !!kb && isSwitch(kb)
  if (sa && sb) return { role: 'strap' }
  if (sa || sb) return { role: wiringOf(c) === 'light' ? 'switch' : 'switched' }
  return { role: 'feed' }
}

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
  const g = groupId ? p.switching.find((x) => x.id === groupId) : undefined
  if (g) g.lights.push(lightId)
  relay(p)
}

/** Tap a light while choosing what a switch works: on if it was off this set, off if it was on it. */
export function toggleLight(p: Project, groupId: ID, lightId: ID) {
  const g = p.switching.find((x) => x.id === groupId)
  if (!g) return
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

export type CoreColour = 'brown' | 'blue' | 'black' | 'grey' | 'earth'
export interface Core {
  colour: CoreColour
  /** Sleeving put on at each end to show what the core is really doing. */
  sleeve?: 'brown' | 'blue'
  use: string
}
export interface Makeup {
  /** Insulated cores, not counting the earth. */
  cores: 2 | 3
  name: string
  short: string
  /** What the cable is for. */
  what: string
  conductors: Core[]
}

const EARTH: Core = { colour: 'earth', use: 'Earth (cpc)' }

export function cableMakeup(p: Project, cable: Cable): Makeup {
  const c = p.circuits.find((x) => x.id === cable.circuitId)
  const te = !c || c.cable === 'te'
  const two = te ? 'Twin & earth' : '2 cores + earth'
  const three = te ? '3-core & earth' : '3 cores + earth'
  const end = (n: NodeRef) => (n.t === 'p' ? p.points.find((x) => x.id === n.id) : undefined)
  const a = end(cable.a)
  const b = end(cable.b)
  const plain: Makeup = {
    cores: 2,
    name: two,
    short: 'T&E',
    what: cable.role === 'link' ? 'Link' : c?.kind === 'ring' ? 'Ring or spur leg' : 'Supply',
    conductors: [{ colour: 'brown', use: 'Line' }, { colour: 'blue', use: 'Neutral' }, EARTH],
  }
  if (!isLighting(c)) return plain
  if (cable.role === 'feed') return { ...plain, what: 'Supply, looping on', conductors: [{ colour: 'brown', use: 'Permanent live' }, { colour: 'blue', use: 'Neutral' }, EARTH] }
  if (cable.role === 'switch') {
    const sw = a && isSwitch(a.kind) ? a : b
    if (sw && needsNeutral(sw.kind))
      return {
        cores: 3,
        name: three,
        short: '3C+E',
        what: 'Drop to a sensor that needs a neutral',
        conductors: [{ colour: 'brown', use: 'Permanent live' }, { colour: 'black', sleeve: 'brown', use: 'Switched live back' }, { colour: 'grey', sleeve: 'blue', use: 'Neutral' }, EARTH],
      }
    return {
      cores: 2,
      name: two,
      short: 'T&E',
      what: 'Switch drop',
      conductors: [{ colour: 'brown', use: 'Permanent live down to the switch' }, { colour: 'blue', sleeve: 'brown', use: 'Switched live back to the light' }, EARTH],
    }
  }
  if (cable.role === 'switched') {
    const fan = [a, b].some((x) => x && (isFan(x.kind) || x.kind === 'fan-isolator'))
    if (fan)
      return {
        cores: 3,
        name: three,
        short: '3C+E',
        what: 'Fan supply with run-on',
        conductors: [{ colour: 'brown', use: 'Permanent live' }, { colour: 'black', sleeve: 'brown', use: 'Switched live' }, { colour: 'grey', sleeve: 'blue', use: 'Neutral' }, EARTH],
      }
    return { cores: 2, name: two, short: 'T&E', what: 'Switched feed to a light', conductors: [{ colour: 'brown', use: 'Switched live' }, { colour: 'blue', use: 'Neutral' }, EARTH] }
  }
  if (cable.role === 'strap')
    return {
      cores: 3,
      name: three,
      short: '3C+E',
      what: 'Strappers between two-way switches',
      conductors: [{ colour: 'brown', use: 'L1 to L1' }, { colour: 'black', sleeve: 'brown', use: 'L2 to L2' }, { colour: 'grey', sleeve: 'brown', use: 'Common to common' }, EARTH],
    }
  return plain
}

export const ROLE_LABEL: Record<CableRole, string> = {
  feed: 'Supply',
  switch: 'Switch drop',
  switched: 'Switched feed',
  strap: 'Two-way strappers',
  link: 'Link',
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
}
export interface TermBlock {
  title: string
  note?: string
  terminals: Terminal[]
}

/** What lands on each terminal at a light or switch of a lighting circuit. */
export function terminations(p: Project, pointId: ID): TermBlock[] {
  const pt = p.points.find((x) => x.id === pointId)
  const c = pt && p.circuits.find((x) => x.id === pt.circuitId)
  if (!pt || !c || !isLighting(c)) return []
  const me = P(pointId)
  const at = p.cables.filter((k) => k.circuitId === c.id && (same(k.a, me) || same(k.b, me)))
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
  const core = (k: Cable, i: number): Wire => ({ cableId: k.id, to: other(k), core: cableMakeup(p, k).conductors[i] })
  const earths = (list: Cable[]): Terminal => ({ name: 'Earth', wires: list.map((k) => ({ cableId: k.id, to: other(k), core: EARTH })), note: 'Sleeve every bare earth green-and-yellow.' })
  const three = (k: Cable) => cableMakeup(p, k).cores === 3
  const feeds = at.filter((k) => k.role === 'feed' || k.role === 'link')
  const blocks: TermBlock[] = []
  const drop = <T>(list: (T | false | undefined)[]): T[] => list.filter((x): x is T => !!x)
  const term = (name: string, wires: Wire[], note?: string): Terminal | false => wires.length > 0 && { name, wires, note }

  if (pt.kind === 'fan-isolator') {
    blocks.push({
      title: 'Fan isolator',
      note: 'Three poles, straight through: each core in at the top leaves on the same pole at the bottom.',
      terminals: drop([
        term('Pole 1 — permanent live', at.map((k) => core(k, 0))),
        term('Pole 2 — switched live', at.filter(three).map((k) => core(k, 1))),
        term('Pole 3 — neutral', at.map((k) => core(k, three(k) ? 2 : 1))),
        earths(at),
      ]),
    })
    return blocks
  }

  if (isSwitch(pt.kind)) {
    const groups = groupsOfSwitch(p, pt.id)
    const sensor = needsNeutral(pt.kind)
    groups.forEach((g, gi) => {
      const mine = at.filter((k) => k.group === g.id)
      const drops = mine.filter((k) => k.role === 'switch')
      const outs = mine.filter((k) => k.role === 'switched')
      const straps = mine.filter((k) => k.role === 'strap')
      const way = wayOf(g, pt.id)
      // the permanent live and the switched live, wherever they arrive from
      const live: Wire[] = [...drops.map((k) => core(k, 0)), ...(outs.length ? feeds.map((k) => core(k, 0)) : []), ...outs.filter(three).map((k) => core(k, 0))]
      const load: Wire[] = [...drops.map((k) => core(k, 1)), ...outs.map((k) => core(k, three(k) ? 1 : 0))]
      const title = `${groups.length > 1 ? `Gang ${gi + 1} — ` : ''}set ${groupLetter(p, g)}, ${sensor ? 'sensor' : way}`
      let terminals: (Terminal | false)[]
      let note: string | undefined
      if (sensor) {
        terminals = [term('L — permanent live', live), term('Load — switched live', load), term('N — neutral', [...drops.map((k) => core(k, 2))])]
      } else if (way === 'one-way') {
        terminals = [term('COM', live, 'Permanent live'), term('L1', load, 'Switched live')]
        if (!live.length || !load.length) note = 'This gang is not connected yet.'
      } else if (way === 'intermediate') {
        const [s1, s2] = straps
        terminals = [
          term('L1 and L2, one side', s1 ? [core(s1, 0), core(s1, 1)] : []),
          term('L1 and L2, other side', s2 ? [core(s2, 0), core(s2, 1)] : []),
          term('Greys — joined in a connector', straps.map((k) => core(k, 2)), 'The common passes straight through: it does not go on the switch.'),
        ]
        note = 'An intermediate switch has four terminals and swaps the two strappers over.'
      } else {
        terminals = [
          term('L1', [...live, ...straps.map((k) => core(k, 0))], live.length ? 'Permanent live, with the brown strapper' : undefined),
          term('L2', [...load, ...straps.map((k) => core(k, 1))], load.length ? 'Switched live, with the black strapper' : undefined),
          term('COM', straps.map((k) => core(k, 2))),
        ]
        note = live.length ? 'This is the end the supply and the light come to.' : 'The far end: only the 3-core & earth comes here.'
        if (!straps.length) note = 'A two-way switch needs a 3-core & earth to its partner.'
      }
      blocks.push({ title, note, terminals: drop(terminals) })
    })
    if (!groups.length) blocks.push({ title: 'Switch', note: 'This switch does not work anything yet.', terminals: [] })
    const neutrals: Wire[] = sensor ? [] : [...feeds.map((k) => core(k, 1)), ...at.filter((k) => k.role === 'switched').map((k) => core(k, three(k) ? 2 : 1))]
    const tail: (Terminal | false)[] = [
      term('Neutrals — joined in a connector', neutrals, 'Not on the switch itself, unless it has a neutral terminal.'),
      sensor && term('N — neutral', [...feeds.map((k) => core(k, 1)), ...at.filter((k) => k.role === 'switched').map((k) => core(k, 1))]),
      earths(at),
    ]
    blocks.push({
      title: 'Behind the plate',
      note: groups.length > 1 && feeds.length ? 'Link the permanent live across to each gang.' : undefined,
      terminals: drop(tail),
    })
    return blocks
  }

  // a light, a fan, or anything else on the circuit
  const drops = at.filter((k) => k.role === 'switch')
  const switched = at.filter((k) => k.role === 'switched')
  // a 3-core here carries a permanent live as well: on to a fan, or in from the switch
  const fan = isFan(pt.kind)
  const group = groupOfLight(p, pt.id)
  const isSwitched = !!group && group.switches.length > 0
  const loop: Wire[] = [...feeds.map((k) => core(k, 0)), ...drops.map((k) => core(k, 0)), ...switched.filter(three).map((k) => core(k, 0))]
  const neutral: Wire[] = [...feeds.map((k) => core(k, 1)), ...drops.filter(three).map((k) => core(k, 2)), ...switched.map((k) => core(k, three(k) ? 2 : 1))]
  const sl: Wire[] = [...drops.map((k) => core(k, 1)), ...switched.map((k) => core(k, three(k) ? 1 : 0))]
  const comesFromSwitch = switched.some((k) => {
    const o = otherPt(k)
    return !!o && isSwitch(o.kind)
  })
  const what = fan ? 'fan' : 'lamp'
  if (!isLamp(pt.kind)) {
    blocks.push({ title: pointKind(pt.kind).label, terminals: drop([term('L', loop), term('N', neutral), earths(at)]) })
    return blocks
  }
  blocks.push({
    title: fan ? 'Extractor fan' : feeds.length || drops.length ? 'Ceiling rose / light fitting' : 'Light fitting',
    note: !isSwitched ? `Not switched: the ${what} is on whenever the circuit is.` : fan && loop.length ? 'The permanent live keeps the fan running on after the light goes off.' : comesFromSwitch ? 'Fed from its switch: there is no permanent live here.' : undefined,
    terminals: drop([
      term(isSwitched ? (fan ? 'L — permanent live' : 'Loop — permanent live') : 'L', loop, isSwitched && !fan ? `Not to the ${what}.` : undefined),
      isSwitched && term(fan ? 'SL / T — switched live' : 'Switched live', sl, `With the ${what}'s live.`),
      term('Neutral', neutral, `With the ${what}'s neutral.`),
      earths(at),
    ]),
  })
  return blocks
}

// ───────────────────────── Checks ─────────────────────────

export interface LightingIssue {
  level: 'fail' | 'warn' | 'info'
  text: string
  /** The point or cable it is about. */
  pointId?: ID
  cableId?: ID
}

const nameOf = (p: Project, n: NodeRef) => {
  if (n.t === 'b') return p.boards.find((x) => x.id === n.id)?.name ?? 'the board'
  const o = p.points.find((x) => x.id === n.id)
  return o ? o.label || pointKind(o.kind).label : '—'
}

/** What would stop the lighting on a circuit working as it is drawn. */
export function lightingIssues(p: Project, circuitId: ID): LightingIssue[] {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || !isLighting(c)) return []
  const out: LightingIssue[] = []
  const pts = p.points.filter((x) => x.circuitId === circuitId)
  for (const pt of pts) {
    if (isSwitch(pt.kind)) {
      const gs = groupsOfSwitch(p, pt.id)
      if (!gs.length || gs.every((g) => g.lights.length === 0)) out.push({ level: 'warn', text: `${nameOf(p, P(pt.id))} does not work anything yet. Select it and choose its lights.`, pointId: pt.id })
      if (pt.kind === 'switch-2way' && gs.length && gs.every((g) => g.switches.length === 1)) out.push({ level: 'info', text: `${nameOf(p, P(pt.id))} is a two-way switch on its own. Add a second switch for the same lights, or it works as a one-way.`, pointId: pt.id })
    } else if (isLamp(pt.kind) && !groupOfLight(p, pt.id)?.switches.length && pts.some((o) => isSwitch(o.kind))) {
      out.push({ level: 'info', text: `${nameOf(p, P(pt.id))} is not switched: it is on whenever the circuit is.`, pointId: pt.id })
    }
  }
  const want = lightingPlan(p, circuitId)
  const mine = p.cables.filter((k) => k.circuitId === circuitId && k.role !== 'link')
  const used = new Set<Cable>()
  for (const w of want) {
    const exact = mine.find((k) => !used.has(k) && matches(k, w) && k.role === w.role)
    const k = exact ?? mine.find((x) => !used.has(x) && matches(x, w))
    const need = cableMakeup(p, { id: '', circuitId, a: w.a, b: w.b, route: 'auto', via: [], role: w.role, group: w.group })
    if (!k) out.push({ level: 'fail', text: `No cable between ${nameOf(p, w.a)} and ${nameOf(p, w.b)}. It needs a ${need.name.toLowerCase()} — ${need.what.toLowerCase()}.`, pointId: w.b.t === 'p' ? w.b.id : undefined })
    else {
      used.add(k)
      if (!exact) out.push({ level: 'fail', text: `The cable between ${nameOf(p, w.a)} and ${nameOf(p, w.b)} is set as ${ROLE_LABEL[k.role].toLowerCase()} but has to be ${ROLE_LABEL[w.role].toLowerCase()} (${need.name.toLowerCase()}).`, cableId: k.id })
    }
  }
  for (const k of mine) if (!used.has(k)) out.push({ level: 'warn', text: `The cable between ${nameOf(p, k.a)} and ${nameOf(p, k.b)} is not part of the wiring this switching needs.`, cableId: k.id })
  return out
}
