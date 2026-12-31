// When a circuit that things are put on by themselves has as much on it as it should have. Round a ring it can be about 100 m in 2.5 mm²,
// for 100 m² of a home, and the last of the lights can be so far from the board that it is short of volts: what comes next goes on another
// circuit then, or starts one. It is only for what nobody has said the circuit of. Whoever wants it on the full one joins it to that by hand.

import { mvPerAm, VD_LIMIT } from '../elec/bs7671'
import { isSocket, plateLoad } from '../elec/load'
import { ringLoad } from '../elec/ring'
import { findLevel } from '../elec/routes'
import { dist, polyArea, roomForItem, toSite, v } from '../geom/geom'
import { floorType } from '../geom/voids'
import { pointKind } from './catalog'
import type { Cable, Circuit, ID, Level, Placed, Point, Project } from './types'

type Where = Pick<Placed, 'buildingId' | 'levelId'> & Partial<Placed>
const isPlaced = (at: Where): at is Placed => at.x !== undefined && at.y !== undefined

/** The most floor of a home that one ring is for, m². */
const FLOOR = 100
/** With fewer things than this on it nothing is started beside a circuit, whatever it comes to: in a hall of a hundred metres each of them would have a ring to itself. */
export const FEW = 6
/** What is lost on the way to a board that is fed from another one, per cent, of what there is to lose altogether. */
const ON_THE_WAY = 1
/** What comes with the first light of a room, metres of cable: the line down to its switch and back, or on to the last of the lights there. */
const REST = 5
/** How much of the most is gone up to. Lengths are worked out here from where things are, and not from the routes that the cables take, as that would be too slow for something that is being dragged about. */
const SURE = 0.95

/** What is allowed for in every length of cable of a job. */
const slackOf = (p: Project) => 1 + (p.slackPct ?? 0) / 100

/** About how much cable is laid from one thing to another: up over the ceiling and down again, or down under a floor of boards, and square across in between. */
function run(p: Project, a: Placed, b: Placed, by: { x: number; y: number }[] = []): number {
  const [from, to] = [findLevel(p, a.buildingId, a.levelId), findLevel(p, b.buildingId, b.levelId)]
  if (!from || !to) return 0
  if (from.b !== to.b) return dist(toSite(from.b, v(a.x, a.y)), toSite(to.b, v(b.x, b.y))) + a.h + b.h + 2
  // out of doors it is buried, straight from one to the other
  if (from.b.grounds) return dist(a, b) + a.h + b.h + 1
  let flat = Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
  if (by.length) flat = [...by, b].reduce((m, q, i) => m + dist(i ? by[i - 1] : a, q), 0)
  if (from.l !== to.l) return flat + Math.abs(from.l.elevation + a.h - to.l.elevation - b.h) + 0.2
  const H = from.l.height
  const high = (x: Placed) => x.h > H * 0.7
  const solid = floorType(from.b, from.l) === 'solid'
  // a socket that is let into a solid floor has its cable along that, from another one or from a wall of its room
  const [inA, inB] = [a.h < 0.05, b.h < 0.05]
  if (solid && (inA || inB) && !high(a) && !high(b) && ((inA && inB) || roomForItem(from.l, a)?.id === roomForItem(from.l, b)?.id)) return (by.length ? flat : dist(a, b)) + a.h + b.h
  return flat + 0.2 + (solid || high(a) || high(b) ? 2 * H - a.h - b.h : a.h + b.h)
}

/** How far it may be round this ring, or to the last of these lights, before too many volts are lost, metres. */
function most(p: Project, c: Circuit, pts: readonly Point[]): number {
  const mv = mvPerAm(c.cable, c.csa, c.phase === '3P' ? 3 : 1)
  const ring = c.kind === 'ring'
  const amps = c.ib || (plateLoad(c, pts, p.supply.u0)?.amps ?? (ring ? ringLoad(c.ocpd.rating) : c.ocpd.rating))
  if (!mv || !amps) return Infinity
  const lost = c.maxVd ?? (ring ? VD_LIMIT.other : VD_LIMIT.lighting)
  const before = p.boards.find((b) => b.id === c.boardId)?.fedBy === 'origin' ? 0 : ON_THE_WAY
  // what is asked for is drawn from both ends of a ring, and half-way round it is the furthest that there is
  return ((((lost - before) / 100) * p.supply.u0 * 1000) / (mv * amps)) * (ring ? 4 : 1) * SURE
}

/** How long a ring is all the way round, or how far it is to the last of the lights, metres, and with `it` put on as well. */
export function longOf(p: Project, c: Circuit, pts: readonly Point[], it?: Placed & { kind: string }): number {
  const board = p.boards.find((b) => b.id === c.boardId)
  if (!board) return 0
  const slack = slackOf(p)
  const on = new Map<ID, Placed>([[board.id, board], ...pts.map((x): [ID, Placed] => [x.id, x])])
  const ks = p.cables.flatMap((k) => {
    const [a, b] = k.circuitId === c.id ? [on.get(k.a.id), on.get(k.b.id)] : []
    return a && b ? [{ k, a, b, long: k.lengthOverride || run(p, a, b, k.via) * slack }] : []
  })
  if (!ks.length) return 0
  if (c.kind === 'ring') {
    const loop = round(ks, board.id)
    return loop.reduce((m, x) => m + x.long, 0) + (it ? Math.min(...loop.map(({ a, b }) => run(p, a, it) + run(p, it, b) - run(p, a, b))) * slack : 0)
  }
  const far = reachOf(ks, board.id)
  const now = Math.max(...far.values())
  if (!it) return now
  // it goes on from the light that is nearest to it
  const near = pts.filter((x) => far.has(x.id) && !pointKind(x.kind).control).map((x) => ({ x, by: run(p, x, it) })).sort((a, b) => a.by - b.by)[0]
  return Math.max(now, (near ? far.get(near.x.id)! : 0) + ((near?.by ?? run(p, board, it)) + REST) * slack)
}

/** The cables of a ring that go all the way round it, without the spurs. All of them while it does not come back yet. */
function round<T extends { k: Cable }>(ks: T[], board: ID): T[] {
  for (let left = ks; left.length; ) {
    const ends = left.flatMap(({ k }) => [k.a.id, k.b.id])
    const on = left.filter(({ k }) => [k.a.id, k.b.id].every((id) => id === board || ends.indexOf(id) !== ends.lastIndexOf(id)))
    if (on.length === left.length) return left
    left = on
  }
  return ks
}

/** How far it is along the cables to each thing on them. */
function reachOf(ks: { k: Cable; long: number }[], board: ID): Map<ID, number> {
  const at = new Map<ID, number>([[board, 0]])
  const far = (id: ID) => at.get(id) ?? Infinity
  for (let nearer = true; nearer; ) {
    nearer = false
    for (const { k, long } of ks)
      for (const [from, to] of [[k.a.id, k.b.id], [k.b.id, k.a.id]])
        if (far(from) + long < far(to) - 0.001) {
          at.set(to, far(from) + long)
          nearer = true
        }
  }
  return at
}

/** Whether one more on this ring, or on these lights, is one too many. `pts` is what there is on it, and `at` where the next is to go, which nobody may have said yet. */
export function isFull(p: Project, c: Circuit, pts: readonly Point[], kind: string, at: Where, level?: Level): boolean {
  if ((c.kind !== 'ring' && c.kind !== 'lighting') || !pts.length) return false
  const board = p.boards.find((b) => b.id === c.boardId)
  // how far it is to the end of a garden is what it is, and a thicker cable is the way to get there
  if (!board || p.buildings.find((b) => b.id === at.buildingId)?.grounds) return false
  const it = isPlaced(at) ? { ...at, h: at.h ?? pointKind(kind).h, kind } : undefined
  const may = most(p, c, pts)
  // where one of its own would be too long as well, there is nothing to be had by starting it
  const own = it ? (c.kind === 'ring' ? 2 * run(p, board, it) : run(p, board, it) + REST) : 0
  if (own * slackOf(p) > may) return false
  const long = longOf(p, c, pts, it)
  if (c.kind === 'lighting') return long > may
  // until there is a place for it, it is taken to be about as far on as the rest of them are from one another
  return long + (it ? 0 : long / (pts.length + 1)) > may || tooWide(p, c, it, level)
}

/** Whether a ring of a home would be for more floor than one should be. A room with sockets on two is divided between them by how many each has there. */
function tooWide(p: Project, c: Circuit, it: (Placed & { kind: string }) | undefined, level?: Level): boolean {
  if (!level || p.premises !== 'domestic') return false
  const rooms = level.rooms.map((r) => ({ id: r.id, m2: Math.abs(polyArea(r.poly)), all: 0, its: 0 }))
  if (rooms.reduce((m, r) => m + r.m2, 0) <= FLOOR) return false
  const count = (x: Placed & { kind: string }, on?: ID) => {
    const r = isSocket(x.kind) && on ? rooms.find((q) => q.id === roomForItem(level, x)?.id) : undefined
    if (!r) return
    r.all++
    if (on === c.id) r.its++
  }
  for (const x of p.points) if (x.levelId === level.id) count(x, x.circuitId)
  if (it) count(it, c.id)
  return rooms.reduce((m, r) => m + (r.its ? (r.m2 * r.its) / r.all : 0), 0) > FLOOR
}
