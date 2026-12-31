// What is near water or a hob. A bath, a shower or a sink that has been drawn is gone by to its edge; in a bathroom where nothing has
// been put in yet, only what would be so wherever they go.

import { dist } from '../../geom/geom'
import { hasBath, isLuminaire } from '../../model/catalog'
import { shelfNow } from '../../model/library'
import type { ID, Point, Room, Vec2 } from '../../model/types'
import { held, inOpening, look, mm, nameOf, tenth, thingsOf, type Look, type Storey, type Things } from './kit'
import { ahead, inThing, listed, ofItem, ofRoom, offThing, onWall, PLATES, pointsIn, roomUnder, SOCKETS, SWITCHES, thingsOn, wallBy, type Thing } from './places'

export const bathLooks = held(
  (p) => [p.buildings, p.points, p.assets, p.lib, shelfNow()],
  (p): Look[] => {
    const t = thingsOf(p)
    return t.storeys.flatMap((s) => {
      const things = thingsOn(t, s)
      const said = new Set<ID>()
      const wet = s.rooms.flatMap((r) => nearTheBath(t, s, r, things.filter((x) => isTub(x) && roomUnder(s.l, x.a) === r), said))
      return [...wet, ...bySinks(t, s, things, said), ...byHobs(t, s, things)]
    })
  },
)

/** One that somebody gets into. A seat that folds down off the wall is in one of them, and is not its edge. */
const isTub = (x: Thing): boolean => (x.code === 'BTH' || x.code === 'SHR') && x.stands === 'floor'
const tubName = (x: Thing): string => (x.code === 'BTH' ? 'the bath' : 'the shower')
/** To a hundred millimetres, once it is a metre and more. */
const about = (m: number): string => (tenth(m) < 1 ? mm(m) : `${tenth(m).toFixed(1)} m`)

/** No socket is any nearer than this to where somebody is wet, and nothing but what is made for it is any nearer than this. */
const NO_SOCKET = 2.5
const ZONE = 0.6
/** Over this height it is out of the zones. */
const OVER = 2.25
/** From the middle of a shower that is only there as its electric heater, or of a bath against the far wall, to its edge. */
const HALF = 0.6
/** Switched or set with a wet hand. */
const BY_HAND = new Set([...[...PLATES].filter((k) => !SOCKETS.has(k)), 'fan-isolator', 'isolator', 'thermostat', 'ufh-stat', 'timer'])
const SPLASHED = (x: Point): boolean => isLuminaire(x.kind) || x.kind === 'extractor' || x.kind === 'heater' || x.kind === 'towel-rail'

function nearTheBath(t: Things, s: Storey, r: Room, tubs: readonly Thing[], said: Set<ID>): Look[] {
  if (!tubs.length && !hasBath(r.type)) return []
  const inIt = pointsIn(t, s).get(r.id) ?? []
  const sprays = tubs.length ? [] : inIt.filter((x) => x.kind === 'shower')
  const out: Look[] = []
  const say = (kind: 'sb' | 'zw', x: Point, more: Pick<Look, 'level' | 'text'> & Partial<Look>) => {
    said.add(x.id)
    out.push(look(kind, x.id, { ...ofItem(t, x), reg: '701.512.3', ...more }))
  }
  // a plate is on the face of its wall, and is kept on the plan by the middle of it
  const face = (x: Point): Vec2 => (onWall(x) ? ahead(x, (wallBy(s.walls, x, 0.3)?.wall.thickness ?? 0) / 2) : x)
  for (const x of inIt) {
    const near = tubs.map((y) => ({ y, off: offThing(y.a, face(x)) })).sort((a, b) => a.off - b.off)[0]
    if (SOCKETS.has(x.kind)) {
      if (near && near.off < NO_SOCKET - 0.005) say('sb', x, { level: 'fail', text: `This is about ${about(near.off)} from ${tubName(near.y)}. A socket in a room with a bath or a shower has to be 2.5 m or more from the edge of it.`, measured: true })
      // in a room as small as most are, it is too near wherever the bath goes
      else if (!near && (sprays.some((y) => dist(x, y) < NO_SOCKET + HALF) || r.poly.every((q) => dist(x, q) < NO_SOCKET + HALF)))
        say('sb', x, { level: 'fail', text: `A socket in ${nameOf(r)} has to be 2.5 m or more from the edge of the bath or the shower, and there is no room for that here.`, measured: true })
    } else if (BY_HAND.has(x.kind)) {
      const light = SWITCHES.has(x.kind)
      const goes = light ? 'A switch goes outside the zones: a pull cord, or one outside the door.' : 'It has to be outside zones 0, 1 and 2, and is better out of the room.'
      if (near && near.off < ZONE - 0.005 && x.h < OVER) say('zw', x, { level: 'warn', text: near.off < 0.02 ? `This is over ${tubName(near.y)}, in zone 1. ${goes}` : `This is about ${mm(near.off)} from ${tubName(near.y)}, in zone 2. ${goes}`, measured: true })
      else if (!near && light && x.kind !== 'fan-control') say('zw', x, { level: 'info', text: `A wall switch in ${nameOf(r)} has to be out of zones 0, 1 and 2. A pull cord, or one outside the door, is usual.` })
    }
  }
  // a tray and the screen beside it are one shower
  const told = new Set<ID>()
  const wet = (id: ID, what: string, off: (q: Vec2) => number) => {
    const by = inIt.filter((x) => SPLASHED(x) && !told.has(x.id) && x.h < OVER + 0.005 && off(face(x)) < ZONE - 0.005)
    for (const x of by) told.add(x.id)
    if (by.length)
      out.push(
        look('zi', id, {
          level: 'info',
          ...ofRoom(t, s, r),
          target: { t: 'point', id: by[0].id },
          text: `${listed(by)} ${by.length > 1 ? 'are' : 'is'} in zone 1 or 2 of ${what}. ${by.length > 1 ? 'They have' : 'It has'} to be IPX4 or better, and right for the zone.`,
          reg: '701.512.2',
          measured: true,
          mark: { of: by.map((x) => x.id) },
        }),
      )
  }
  for (const y of tubs) wet(y.a.id, tubName(y), (q) => offThing(y.a, q))
  for (const y of sprays) wet(y.id, 'the shower', (q) => dist(y, q) - HALF)
  return out
}

// ───────────────────────── Sinks and hobs ─────────────────────────

/** Those of a café, a barber or a workshop have letters of their own. One in the end of a long bench is somewhere along it, and there is no saying where. */
const isSink = (x: Thing): boolean => x.code === 'SNK' || (x.code !== 'SCH' && /\bsink\b/i.test(x.a.name))
const isBasin = (x: Thing): boolean => x.code === 'BSN' || /\bbasin\b/i.test(x.a.name)

/** Sockets and switches over a worktop, close to where the water is. Those lower down are for the machines that stand there. */
function bySinks(t: Things, s: Storey, things: readonly Thing[], said: ReadonlySet<ID>): Look[] {
  const sinks = things.filter((x) => (isSink(x) || isBasin(x)) && x.a.w > 0.25)
  if (!sinks.length) return []
  const near = new Map<Point, { y: Thing; off: number }>()
  for (const y of sinks)
    for (const x of pointsIn(t, s).get(roomUnder(s.l, y.a)?.id ?? '') ?? []) {
      if (!PLATES.has(x.kind) || x.h <= 0.85 || said.has(x.id)) continue
      // it hangs on the wall behind, so that how far off it is goes by the wall
      const off = offThing(y.a, x, 0.25)
      if (off < 0.295 && off < (near.get(x)?.off ?? Infinity)) near.set(x, { y, off })
    }
  return [...near].map(([x, { y, off }]) => {
    const what = isSink(y) ? 'the sink' : 'the basin'
    return look('hs', x.id, { level: SWITCHES.has(x.kind) ? 'info' : 'warn', ...ofItem(t, x), text: `This is ${off < 0.02 ? 'right over' : `about ${mm(off)} from`} ${what}. 300 mm or more to the side of it is usual.`, measured: true })
  })
}

/** What is cooked on, out of the library: with a pan on it, and not with a lid or on a lead. */
const COOKS = /\b(hob|cooker|range|stove)\b/i
const OTHER = /\b(slow|rice|pressure|multi-?cooker|egg|hood|plug-in|fire)\b/i
/** It stands on the floor, or is let into the worktop. */
const isHob = (x: Thing): boolean =>
  (x.code === 'APP' || x.code === 'SST') && x.a.w >= 0.45 && COOKS.test(x.a.name) && !OTHER.test(x.a.name) && (x.stands === 'floor' || (x.stands === 'top' && /\bhob\b/i.test(x.a.name)))
interface Hob {
  id: ID
  /** How high its top is. */
  h: number
  /** How far past the end of it something is along the wall, and nothing where that is not on the wall behind it. */
  past: (q: Vec2) => number | undefined
}

/** Sockets and switches over a hob, or as good as over it. */
function byHobs(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const hobs: Hob[] = [
    ...s.points
      .filter((x) => x.kind === 'hob')
      .map((x): Hob => ({
        id: x.id,
        h: x.h,
        // it is fixed to the wall behind it, and comes out from there, 600 mm wide
        past: (q) => {
          const { u, w } = inOpening(x, q)
          return u > -0.15 && u < 0.7 ? Math.abs(w) - 0.3 : undefined
        },
      })),
    ...things.filter(isHob).map(({ a }): Hob => ({
      id: a.id,
      h: Math.min(0.9, a.h + a.ht),
      past: (q) => {
        const { u, w } = inThing(a, q)
        return Math.abs(w) < a.d / 2 + 0.25 ? Math.abs(u) - a.w / 2 : undefined
      },
    })),
  ]
  if (!hobs.length) return []
  return s.points.flatMap((x) => {
    if (!PLATES.has(x.kind)) return []
    const past = Math.min(...hobs.flatMap((h) => (x.h > h.h - 0.05 && x.h < 1.75 ? (h.past(x) ?? []) : [])))
    if (past >= 0.095) return []
    const text = past < 0 ? 'This is over the hob, in the heat and the steam, and has to be reached across it. Put it to the side.' : `This is about ${mm(past)} from the side of the hob. 100 mm or more is usual, and 300 mm is better.`
    return [look('hh', x.id, { level: 'warn', ...ofItem(t, x), text, measured: true })]
  })
}
