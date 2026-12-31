// What does not look right about a circuit once the things on it, the floor it goes over and what else is on its board are looked at
// together. What follows from its own figures is in its checks (calc.ts), which its own page shows as well: none of that is said again.

import { dist, polyArea, v } from '../../geom/geom'
import { floorArea } from '../../geom/regions'
import { isLuminaire } from '../../model/catalog'
import type { Target } from '../../model/store'
import { saidOf } from '../../model/supply'
import type { Board, Circuit, ID, Level, Point, Project, Room } from '../../model/types'
import { isBlank } from '../../model/ways'
import { cableSize } from '../cables'
import { CABLE_TYPE } from '../bs7671'
import { calcAll, calledOf, isCharger, isFused, oncePer, pointsOf, rcdOf, shortOfCores, spursOf, takesLoad, type CircuitResult } from '../calc'
import { forSockets, isSocket, plateAmps } from '../load'
import { ringInfo, type CircuitGraph } from '../network'
import { nodeKey, routeOf } from '../routes'
import { circuitName, circuitsBut, circuitTitle, held, look, nameOf, onBoard, some, thingsOf, whole, type Look } from './kit'
import type { LookKind } from './table'

/** For a 13 A plug, or two of them. */
const isPlug = (kind: string) => isSocket(kind) && kind !== 'commando'
const one = (n: number, yes: string, no: string) => (n === 1 ? yes : no)

// ───────────────────────── One circuit by itself ─────────────────────────

/** Fixed, and takes so much for so long that it is given a circuit to itself. */
const HEAVY = new Set(['shower', 'immersion', 'hob', 'heat-pump'])
/** Some of these are sold with a 13 A plug, or to go on a fused spur: one whose plate says so is left alone. */
const MAY_PLUG = new Set(['hob', 'heat-pump'])
/** What there is of a cooker where only its connection has been put in, the nearest to it first. */
const COOKER = ['cooker-outlet', 'cooker-switch']

function heavyOn(pts: readonly Point[], u0: number): Point[] {
  const amps = (x: Point) => plateAmps(x, 1, u0)
  const out = pts.filter((x) => (HEAVY.has(x.kind) && !(MAY_PLUG.has(x.kind) && (amps(x) ?? 99) <= 13.1)) || (x.kind === 'water-heater' && (amps(x) ?? 0) > 13.1))
  if (!pts.some((x) => x.kind === 'hob')) out.push(...pts.filter((x) => x.kind === COOKER.find((k) => pts.some((y) => y.kind === k))))
  return out
}

/** Lights that stand on a post or a mast have a fuse of their own in the foot of it. */
const FUSED_FOOT = new Set(['lamp-post', 'bollard-light', 'flood-mast', 'sign-light'])
/** What the supply gets to from the board without going through a fuse on the way. */
function beforeAnyFuse(g: CircuitGraph, pts: readonly Point[]): Point[] {
  const at = new Map(pts.map((x) => [nodeKey({ t: 'p', id: x.id }), x]))
  const next = g.board < 0 ? [] : [g.board]
  const seen = new Set(next)
  const out: Point[] = []
  for (let i = 0; i < next.length; i++) {
    const x = at.get(g.keys[next[i]])
    if (x) out.push(x)
    if (x && isFused(x.kind)) continue
    for (const e of g.adj[next[i]]) {
      const w = g.edges[e].a === next[i] ? g.edges[e].b : g.edges[e].a
      if (seen.has(w)) continue
      seen.add(w)
      next.push(w)
    }
  }
  return out
}

/** Whether a size of cable is spoken of: "4 mm²", or "2.5, 4 and 6 mm²". */
const tellsOf = (words: string, csa: number) => new RegExp(`(^|[^\\d.])${String(csa).replace('.', '\\.')}(\\.0)?(\\s*(,|/|and|to)\\s*[\\d.]+)*\\s*mm`).test(words)

/** Only the end of the cable to something else on the circuit. */
const ON_THE_WAY = new Set(['flex-outlet', 'cooker-outlet'])
const givesPower = (kind: string) => kind === 'inverter' || kind === 'battery'

/** One about a circuit, with the item it is at in place of the words for where that is: a room may be given another name without anything on the circuit changing. */
type AtItem = Look & { at?: Point }

/** Kept with its result, so that a figure typed on one circuit does not go through all the others again. Only what the result goes by may be looked at here: nothing about the rest of the board, or the rooms. */
const own = oncePer((p: Project, r: CircuitResult): AtItem[] => {
  const c = r.circuit
  const out: AtItem[] = []
  const pts = pointsOf(p, c.id)
  const base = { title: circuitTitle(p, c), where: onBoard(r.board), circuitId: c.id, color: c.color }
  const say = (kind: LookKind, level: Look['level'], text: string, more: Partial<Pick<Look, 'reg' | 'mark' | 'fix'>> & { at?: Point } = {}) => {
    const { at, ...rest } = more
    out.push({ ...look(kind, c.id, { ...base, level, text, target: (at ? { t: 'point', id: at.id } : { t: 'circuit', id: c.id }) as Target, ...rest }), ...(at ? { at } : {}) })
  }
  const said = (...codes: string[]) => [...r.issues, ...r.away].some((x) => codes.includes(x.code))

  const ring = r.ring ? ringInfo(r.graph) : null
  if (ring) {
    const spurs = spursOf(r.graph, ring, pts).filter((on) => on.some((x) => !isFused(x.kind))).length
    const round = new Set([...ring.ringNodes].map((i) => r.graph.keys[i]))
    const on = pts.filter((x) => takesLoad(x.kind) && round.has(nodeKey({ t: 'p', id: x.id }))).length
    if (spurs > on) say('cn', 'info', `It has ${spurs} spurs with no fuse in them, and ${on ? `only ${on} ${one(on, 'point', 'points')}` : 'nothing'} on the ring itself. One spur for each point on the ring is the usual most.`, { reg: 'Appendix 15', mark: { n: [spurs, on] } })
  }

  if (c.kind === 'ring' || (forSockets(c, pts) && pts.some((x) => isPlug(x.kind)))) {
    const heavy = heavyOn(pts, p.supply.u0)
    if (heavy.length)
      say('ch', 'warn', `${calledOf(heavy)} ${one(heavy.length, 'is', 'are')} on ${c.kind === 'ring' ? 'this ring' : 'the same circuit as sockets'}. Anything fixed that takes more than about 2 kW for long is better on a circuit of its own.`, { reg: 'Appendix 15', at: heavy[0], mark: { of: heavy.map((x) => x.id) } })
  }

  if (c.cable !== 'flex' && !said('leg-size', 'leg-capacity')) {
    const sizes = [...new Set(thingsOf(p).cablesOn(c.id).map((k) => cableSize(c, k)).filter((z) => z.type !== 'flex').map((z) => z.csa))].sort((a, b) => a - b)
    const words = `${some(sizes.map(String))} mm²`
    const untold = sizes.some((z) => z !== c.csa && !tellsOf(c.test.remarks ?? '', z))
    if (untold && sizes.length === 1) say('mx', 'info', `Its cable is ${words} all the way, but the circuit is down as ${c.csa} mm², and that is what a certificate gives. Make the two the same.`, { mark: { of: [...sizes, c.csa].map(String) } })
    else if (untold) {
      say('mx', 'info', `Its cables are in ${sizes.length} sizes: ${words}. A certificate has room for one, so say so in its remarks.`, {
        mark: { of: sizes.map(String) },
        fix: {
          label: 'Put it in the remarks',
          do: (d) => {
            const x = d.circuits.find((q) => q.id === c.id)
            if (x) x.test.remarks = [x.test.remarks?.trim(), `Cables of ${words}.`].filter(Boolean).join(' ')
          },
        },
      })
    }
  }

  // where it carries too little there its own checks have said so, and in twin and earth it is the cable that is wrong for it
  if (!said('ground', 'method')) {
    const under = { D1: 0, D2: 0 }
    for (const k of thingsOf(p).cablesOn(c.id)) if (k.outside === 'duct' || k.outside === 'buried') under[k.outside === 'duct' ? 'D1' : 'D2'] += routeOf(p, k, c).outdoor
    const way = under.D1 > under.D2 ? 'D1' : 'D2'
    const long = under.D1 + under.D2
    const both = Math.min(under.D1, under.D2) > 1
    if (long > 1 && c.method !== way && !(both && (c.method === 'D1' || c.method === 'D2')) && CABLE_TYPE[c.cable].methods.includes(way)) {
      // up to the ceiling and down again at both ends takes as much cable as a short way across a yard
      const much = long > r.totalLength / 3
      const is = way === 'D1' ? 'in a duct in the ground' : 'straight in the ground'
      say('km', much ? 'warn' : 'info', `${much ? 'A good part' : 'Some'} of this is drawn ${is}, and the circuit is down as method ${c.method}. ${is.charAt(0).toUpperCase()}${is.slice(1)} is ${way}, and a certificate says which it is.`, {
        reg: 'Appendix 4',
        mark: { of: [way, c.method] },
        fix: {
          label: `Make it ${way}`,
          do: (d) => {
            const x = d.circuits.find((q) => q.id === c.id)
            if (x) x.method = way
          },
        },
      })
    }
  }

  if (c.ocpd.rating > 16) {
    if (c.kind === 'lighting') say('cl', 'warn', `A lighting circuit is limited to 16 A with ordinary lampholders, and this one is ${c.ocpd.rating} A.`, { reg: '559.5.1.204' })
    else {
      const lights = beforeAnyFuse(r.graph, pts).filter((x) => isLuminaire(x.kind) && !FUSED_FOOT.has(x.kind))
      if (lights.length)
        say('cl', 'warn', `${calledOf(lights)} ${one(lights.length, 'is', 'are')} on this ${c.ocpd.rating} A circuit with no fuse before ${one(lights.length, 'it', 'them')}. Ordinary lampholders are limited to 16 A: a fused spur with a 3 A fuse is usual.`, { reg: '559.5.1.204', at: lights[0], mark: { of: lights.map((x) => x.id) } })
    }
  }

  // in twin and earth its own checks have already said that it cannot be on three
  if (c.phase === '3P' && !shortOfCores(c)) {
    const plugs = pts.filter((x) => isPlug(x.kind))
    if (r.board && r.board.phases !== 3) say('c3', 'warn', `This circuit is three-phase, and ${r.board.name?.trim() || 'its board'} is a single-phase board. One of the two is out.`, { mark: {} })
    else if (c.kind === 'ring') say('c3', 'warn', 'This ring is down as three-phase. A ring for 13 A sockets is on one phase.')
    else if (plugs.length) say('c3', 'warn', `${calledOf(plugs)} ${one(plugs.length, 'is', 'are')} on this three-phase circuit. A 13 A socket goes on a circuit of one phase.`, { at: plugs[0], mark: { of: plugs.map((x) => x.id) } })
  }

  const cars = pts.filter((x) => isCharger(x.kind))
  const powers = pts.filter((x) => givesPower(x.kind))
  const rest = pts.filter((x) => takesLoad(x.kind) && !isFused(x.kind) && !ON_THE_WAY.has(x.kind) && !isCharger(x.kind))
  if (cars.length > 1 && !said('ev-none')) say('e2', 'info', `${cars.length} charge points are on this circuit. Each one needs a 30 mA RCD and a breaker of its own, unless it has them built in.`, { reg: '722.531.3.101', mark: { of: cars.map((x) => x.id) } })
  if (cars.length && rest.length) say('e3', 'warn', `The charge ${one(cars.length, 'point shares its', 'points share their')} circuit with ${calledOf(rest)}. A car charger needs a circuit to itself.`, { reg: '722.311', at: rest[0], mark: { of: rest.map((x) => x.id) } })
  else if (powers.length) {
    const others = rest.filter((x) => !givesPower(x.kind))
    if (others.length)
      say('e3', 'warn', `${calledOf(powers)} ${one(powers.length, 'shares its', 'share their')} circuit with ${calledOf(others)}. The cable can then carry more than its breaker lets by, so a circuit of its own is usual.`, { reg: '551.7.2', at: powers[0], mark: { of: others.map((x) => x.id) } })
  }
  return out
})

// ───────────────────────── The floor a circuit goes over ─────────────────────────

/** The most floor for one radial at 20 A, for one at 30 or 32 A, and for a ring, m². */
const MOST = { radial20: 50, radial32: 75, ring: 100 }

/** How much floor the sockets of a circuit are for, of those that may have too much. A room with two circuits in it is shared between them, by how many of its sockets each has: an open office on three rings is not counted three times. */
const floorOf = held(
  (p) => [p.buildings, p.points, circuitsBut(p)],
  (p): Map<ID, number> => {
    const t = thingsOf(p)
    const rooms = new Map<ID, { l: Level; r: Room; share: number }[]>()
    for (const s of t.storeys) {
      const inRoom = new Map<ID, Map<ID, number>>()
      for (const x of s.points) {
        if (!isPlug(x.kind) || !x.circuitId) continue
        const r = t.room(x)
        if (!r) continue
        const on = inRoom.get(r.id) ?? new Map<ID, number>()
        inRoom.set(r.id, on.set(x.circuitId, (on.get(x.circuitId) ?? 0) + 1))
      }
      for (const r of s.rooms) {
        const on = inRoom.get(r.id)
        if (!on) continue
        const all = [...on.values()].reduce((a, n) => a + n, 0)
        for (const [id, n] of on) {
          const part = { l: s.l, r, share: n / all }
          const had = rooms.get(id)
          if (had) had.push(part)
          else rooms.set(id, [part])
        }
      }
    }
    // what is taken up by a room within a room is only worked out where the outlines come to enough for it to matter
    const sum = (of: (l: Level, r: Room) => number) => (parts: { l: Level; r: Room; share: number }[]) => parts.reduce((a, x) => a + of(x.l, x.r) * x.share, 0)
    const [rough, exact] = [sum((_, r) => Math.abs(polyArea(r.poly))), sum(floorArea)]
    return new Map([...rooms].filter(([, parts]) => rough(parts) > MOST.radial20).map(([id, parts]) => [id, exact(parts)]))
  },
)
/** One or two sockets by themselves are for something in particular, not for the floor round them. */
const FEW = 3

const floors = held(
  (p) => [floorOf(p), p.points, p.boards, p.premises, circuitsBut(p)],
  (p): Look[] => {
    const t = thingsOf(p)
    const home = p.premises === 'domestic'
    return [...floorOf(p)].flatMap(([id, m2]): Look[] => {
      const c = t.circuit(id)
      const pts = c && pointsOf(p, id)
      if (!c || !pts || pts.filter((x) => isPlug(x.kind)).length < FEW || !forSockets(c, pts)) return []
      const ring = c.kind === 'ring'
      const most = ring ? MOST.ring : c.ocpd.rating >= 30 ? MOST.radial32 : MOST.radial20
      if (m2 <= most * 1.02) return []
      const text = `This ${ring ? 'ring' : 'radial'} serves about ${whole(m2)} m² of floor. ${home ? `${most} m² is the usual most for one.` : `In a home ${most} m² is the usual most for one. Here it goes by what will be plugged in.`}`
      return [look('ca', id, { level: home ? 'warn' : 'info', title: circuitTitle(p, c), text, where: onBoard(t.board(c.boardId)), target: { t: 'circuit', id }, reg: 'Appendix 15', measured: true, mark: { n: [m2] }, circuitId: id, color: c.color })]
    })
  },
)

// ───────────────────────── The circuits of a board together ─────────────────────────

/** An earth electrode put in within so many metres is taken to be for what it is near. */
const BY_THE_ROD = 10

const together = held(
  (p) => [p.points, p.boards, p.buildings, p.supply, p.premises, circuitsBut(p)],
  (p): Look[] => {
    const t = thingsOf(p)
    const out: Look[] = []
    const about = (b: Board) => ({ title: nameOf(b), where: t.where(b), target: { t: 'board', id: b.id } as Target })
    const covers = new Map<string, { b?: Board; feeder?: Circuit; cars: Circuit[]; rest: number }>()
    const feeds = new Set(p.boards.map((b) => b.fedBy))
    const pme = p.supply.earthing === 'TN-C-S (PME)' && saidOf(p.supply, 'earthing')

    for (const b of p.boards) {
      const plugs: Circuit[] = []
      const pitches: Point[] = []
      for (const c of t.circuitsOn(b.id)) {
        const pts = t.pointsOn(c.id)
        const rcd = rcdOf(c, b, p)
        if (rcd?.type === 'AC' && pts.some((x) => isSocket(x.kind))) plugs.push(c)
        pitches.push(...pts.filter((x) => x.kind === 'hook-up'))
        // one RCD for a car and for something else. One of its own is no part of this, and a sub-main is what is on the board it goes to
        if (rcd && !c.rcd && !feeds.has(c.id)) {
          const up = rcd.board ? { b } : rcd.up?.circuit ? { feeder: rcd.up.circuit } : { b: rcd.up?.board }
          const id = `${up.feeder?.id ?? ''}|${up.b?.id ?? ''}`
          const on = covers.get(id) ?? { ...up, cars: [], rest: 0 }
          if (rcd.idn && rcd.idn <= 30 && pts.some((x) => isCharger(x.kind))) on.cars.push(c)
          else on.rest++
          covers.set(id, on)
        }
        const before = c.rcd && c.rcdType === 'B' ? rcdOf({ ...c, rcd: false }, b, p)?.type : undefined
        if (before && before !== 'B')
          out.push(look('rt', c.id, { level: 'warn', title: circuitTitle(p, c), text: `Its type B RCD is behind one of type ${before}, which a d.c. fault here can stop from tripping. Take this from before that RCD, unless the maker says the two go together.`, where: nameOf(b), target: { t: 'circuit', id: c.id }, reg: '531.3.3', mark: { of: [before] }, circuitId: c.id, color: c.color }))
      }
      if (plugs.length)
        out.push(look('rt', b.id, { ...about(b), level: 'warn', text: `A type AC RCD covers the sockets of ${plugs.length} ${one(plugs.length, 'circuit', 'circuits')} here: ${some(plugs.map((c) => circuitName(p, c)), 3)}. It suits only fixed things with no electronics in them: in new work sockets need type A or better.`, reg: '531.3.3', mark: { of: plugs.map((c) => c.id) } }))
      if (pme && pitches.length) {
        const rods = p.points.filter((x) => x.kind === 'earth-rod')
        const left = pitches.filter((x) => !rods.some((r) => (r.circuitId && r.circuitId === x.circuitId) || (r.levelId === x.levelId && dist(v(r.x, r.y), v(x.x, x.y)) < BY_THE_ROD)))
        const by = rods.some((r) => r.levelId === b.levelId && dist(v(r.x, r.y), v(b.x, b.y)) < BY_THE_ROD)
        if (left.length && !by)
          out.push(look('hk', b.id, { ...about(b), level: p.premises === 'domestic' ? 'info' : 'warn', text: `If ${calledOf(left)} ${one(left.length, 'is', 'are')} for caravans, the earth of this PME supply must not go to ${one(left.length, 'it', 'them')}: use an earth electrode (TT), and a 30 mA RCD for each.`, target: { t: 'point', id: left[0].id }, reg: '708.411.4', mark: { of: left.map((x) => x.id) } }))
      }
    }

    for (const on of covers.values()) {
      const n = on.cars.length
      if (!n || n + on.rest < 2) continue
      const at = on.feeder ? { title: circuitTitle(p, on.feeder), where: onBoard(t.board(on.feeder.boardId)), target: { t: 'circuit', id: on.feeder.id } as Target } : on.b && about(on.b)
      if (at)
        out.push(look('e2', on.feeder ? [on.feeder.boardId, on.feeder.id] : on.b!.id, { ...at, level: 'info', text: `One RCD covers ${n === 1 ? 'a charge point' : `${n} charge points`}${on.rest ? ` and ${on.rest} other ${one(on.rest, 'circuit', 'circuits')}` : ''}. Each charge point needs a 30 mA RCD of its own, unless it has one built in.`, reg: '722.531.3.101', mark: { of: on.cars.map((c) => c.id) } }))
    }
    return out
  },
)

/** Circuits with nothing on them, once most of the board has been drawn. A job that is only being started says nothing. */
const empty = held(
  (p) => [p.points, p.cables, p.boards, p.circuits, p.buildings],
  (p): Look[] => {
    const t = thingsOf(p)
    const feeds = new Set(p.boards.map((b) => b.fedBy))
    return p.boards.flatMap((b): Look[] => {
      const on = t.circuitsOn(b.id).filter((c) => !isBlank(p, c))
      // one with its length typed in, or that has been tested, is there: it is only not on the drawing
      const none = on.filter((c) => !t.pointsOn(c.id).length && !t.cablesOn(c.id).length && !c.lengthOverride && !feeds.has(c.id) && !Object.keys(c.test).length)
      if (!none.length || none.length * 2 > on.length) return []
      return [look('c0', b.id, { level: 'info', title: nameOf(b), text: `Nothing is drawn on ${none.length} of its ${on.length} circuits: ${some(none.map((c) => circuitName(p, c)), 3)}. Put what ${one(none.length, 'it feeds', 'they feed')} on the plan, or name a spare way Spare.`, where: t.where(b), target: { t: 'circuit', id: none[0].id }, mark: { of: none.map((c) => c.id) }, circuitId: none[0].id, color: none[0].color })]
    })
  },
)

// ───────────────────────── Something to turn it off with ─────────────────────────

/** What is looked after or changed by somebody with their hands in it. */
const TURNED_OFF = new Set(['shower', 'immersion', 'water-heater', 'hob', 'extractor', 'air-con', 'boiler', 'hand-dryer', 'heat-pump'])
/** What one of those can be turned off with, or unplugged from. */
const BY_HAND = new Set(['cooker-switch', 'dp-switch', 'pull-cord-45', 'grid-switch', 'isolator', 'pv-isolator', 'fcu', 'fcu-unsw', 'fan-isolator', 'socket1', 'socket2', 'socket-usb', 'socket-appliance', 'socket-out'])
/** How near it has to be, metres across the floor. A cooker is wanted off in a hurry. */
const reachOf = (kind: string) => (kind === 'hob' ? 2.5 : 4)

const switches = held(
  (p) => [p.points, p.buildings],
  (p): Look[] => {
    const t = thingsOf(p)
    const bare = new Map<ID, Point[]>()
    for (const s of t.storeys)
      for (const x of s.points) {
        if (!TURNED_OFF.has(x.kind) || !x.circuitId || t.pointsOn(x.circuitId).some((y) => BY_HAND.has(y.kind) && y.levelId === x.levelId && dist(v(x.x, x.y), v(y.x, y.y)) < reachOf(x.kind))) continue
        const had = bare.get(s.b.id)
        if (had) had.push(x)
        else bare.set(s.b.id, [x])
      }
    return [...bare].map(([id, on]) =>
      look('mi', id, { level: 'info', title: nameOf(t.building(id)!), text: `Nothing is drawn beside ${calledOf(on)} to turn ${one(on.length, 'it', 'each of them')} off. A switch or a fused spur within reach is usual.`, where: on.length === 1 ? t.where(on[0]) : '', target: { t: 'point', id: on[0].id }, reg: '464.1', mark: { of: on.map((x) => x.id) } }),
    )
  },
)

export const circuitLooks = held(
  (p) => [calcAll(p), p.buildings],
  (p): Look[] => {
    const t = thingsOf(p)
    const each = [...calcAll(p).values()].flatMap((r) => own(p, r).map(({ at, ...x }): Look => (at ? { ...x, where: t.where(at) || x.where } : x)))
    return [...each, ...floors(p), ...together(p), ...empty(p), ...switches(p)]
  },
)
