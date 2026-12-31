// Alarms, extractor fans and emergency lighting: where one is wanted and none is drawn, and where one is drawn that would not do its
// job. A home goes by one standard and any other building by another.

import { headAt } from '../../geom/attic'
import { closestOnSeg, dist, levelAbove, pointInPoly, v } from '../../geom/geom'
import { floorArea, inRegions, uncovered } from '../../geom/regions'
import { isLuminaire } from '../../model/catalog'
import { shelfNow } from '../../model/library'
import { isGarageDoor } from '../../model/openstyles'
import type { Asset, Building, ID, Point, Room, RoomType, Vec2 } from '../../model/types'
import { circuitsBut, circuitTitle, DOOR, floorSpots, held, look, mm, nameOf, near, onBoard, some, tenth, the, thingsOf, type Look, type Storey, type Things } from './kit'
import { arrivals, buildingsOf, called, flightsOf, isDwelling, lightsUp, listed, ofBuilding, ofItem, ofRoom, openingsIn, pointsIn, roomOf, roomUnder, thingsOn, WAY_OUT } from './places'

const HOMES = 'BS 5839-6'
const OTHERS = 'BS 5839-1'

export const alarmLooks = held(
  (p) => [p.buildings, p.points, p.boards, p.assets, p.premises, p.lib, shelfNow(), circuitsBut(p)],
  (p): Look[] => {
    const t = thingsOf(p)
    return [
      ...buildingsOf(t).flatMap(({ b, storeys }) => {
        const [begun, lives] = [t.begun(b), isDwelling(t, b)]
        return [
          ...(begun && t.home(b) ? noAlarms(t, b, storeys) : []),
          ...storeys.flatMap((s) => detectors(t, s, lives)),
          ...(lives ? [...noMonoxide(t, b, storeys), ...underTheLoft(b, storeys)] : [...callPoints(t, b, storeys), ...(begun ? noEmergency(b, storeys) : [])]),
          ...(begun ? noFans(t, b, storeys) : []),
        ]
      }),
      ...onTheirOwn(t),
    ]
  },
)

const has = (list: readonly Point[] | undefined, ...kinds: string[]): boolean => !!list?.some((x) => kinds.includes(x.kind))
/** Rooms that somebody uses, which an attic has only once it has been made into rooms. */
const LIVED_IN = new Set<RoomType>(['living', 'kitchen', 'dining', 'bedroom', 'bathroom', 'ensuite', 'office'])
const inUse = (s: Storey): boolean => (s.l.attic ? s.rooms.some((r) => LIVED_IN.has(r.type)) : s.rooms.length > 0)
/** Somebody has to get out by way of it: a hall or a landing, stairs that go on up from it, or a floor lived on that the stairs come straight up into. */
const onTheWayOut = (t: Things, s: Storey): boolean => s.rooms.some((r) => WAY_OUT.has(r.type)) || flightsOf(s).length > 0 || (s.rooms.some((r) => LIVED_IN.has(r.type)) && arrivals(t, s).length > 0)

// ───────────────────────── None where there should be one ─────────────────────────

function noAlarms(t: Things, b: Building, storeys: Storey[]): Look[] {
  const out: Look[] = []
  const bare = storeys.filter((s) => inUse(s) && onTheWayOut(t, s) && !has(s.points, 'smoke'))
  if (bare.length)
    out.push(look('fs', b.id, { level: 'warn', ...ofBuilding(b), target: { t: 'level', id: bare[0].l.id }, text: `No smoke alarm is drawn on ${some(bare.map((s) => nameOf(s.l)))}. A home needs one in the hall or landing of every floor.`, reg: HOMES, mark: { of: bare.map((s) => s.l.id) } }))
  const rooms = (type: RoomType) => storeys.flatMap((s) => s.rooms.filter((r) => r.type === type).map((r) => ({ s, r, all: pointsIn(t, s).get(r.id) })))
  // where there is one for smoke instead, that is what is spoken of
  const cold = rooms('kitchen').filter((x) => !has(x.all, 'heat', 'smoke'))
  if (cold.length) out.push(look('fh', b.id, { level: 'warn', ...ofBuilding(b), target: { t: 'room', id: cold[0].r.id }, text: `No heat alarm is drawn in ${some(cold.map((x) => nameOf(x.r)))}. A home needs one in the kitchen, linked to the others.`, reg: HOMES, mark: { of: cold.map((x) => x.r.id) } }))
  const lounges = rooms('living')
  if (lounges.length && !lounges.some((x) => has(x.all, 'smoke', 'heat')))
    out.push(look('fv', b.id, { level: 'info', ...ofBuilding(b), target: { t: 'room', id: lounges[0].r.id }, text: `No smoke alarm is drawn in ${lounges.length > 1 ? 'any of the living rooms' : nameOf(lounges[0].r)}. One is asked for in the main living room as well (LD2).`, reg: HOMES, mark: { of: lounges.map((x) => x.r.id) } }))
  return out
}

/** What burns something: a boiler, however it was put in, a stove or a fire. */
const NOT_BURNING = /\b(electric|electrode|bio-?ethanol|candle|tools?|guard)\b/i
function noMonoxide(t: Things, b: Building, storeys: Storey[]): Look[] {
  const none = storeys.flatMap((s) => {
    const alarms = s.points.filter((x) => x.kind === 'co')
    const burning: { x: Point | Asset; room: Room | undefined }[] = [
      ...s.points.filter((x) => x.kind === 'boiler').map((x) => ({ x, room: t.room(x) })),
      ...thingsOn(t, s)
        .filter((x) => x.a.kind === 'boiler' || x.like === 'boiler' || x.code === 'FIR')
        .map((x) => ({ x: x.a, room: roomUnder(s.l, x.a) })),
    ]
    return burning.filter(({ x, room }) => room && !NOT_BURNING.test('label' in x ? `${x.label} ${x.notes}` : `${x.name} ${x.notes}`) && !alarms.some((c) => near(c, x, 4) || t.room(c) === room))
  })
  if (!none.length) return []
  // an open fire and the boiler are one thing to see to
  const names = some(none.map(({ x, room }) => `${'label' in x && !x.label ? 'the boiler' : the(called(x))} in ${nameOf(room!)}`), 3)
  return [look('rc', b.id, { level: 'info', ...ofBuilding(b), target: ofItem(t, none[0].x).target, text: `No carbon monoxide alarm is drawn by ${names}. One is wanted by anything that burns gas, oil or wood.`, reg: 'Approved Document J', mark: { of: none.map(({ x }) => x.id) } })]
}

/** Rooms that are wet or steamy, once lights have been put in: until then nobody has got as far as fans. */
const STEAMY = new Set<RoomType>(['kitchen', 'bathroom', 'ensuite', 'wc'])
function noFans(t: Things, b: Building, storeys: Storey[]): Look[] {
  if (!storeys.some((s) => s.points.some((x) => lightsUp(x.kind)))) return []
  const glazed = storeys.some((s) => s.l.openings.some((o) => o.kind === 'window'))
  const none = storeys.flatMap((s) => {
    const { ways, windows } = openingsIn(s)
    const things = thingsOn(t, s)
    return s.rooms.flatMap((r) => {
      if (!STEAMY.has(r.type) || has(pointsIn(t, s).get(r.id), 'extractor', 'cooker-hood', 'air-con')) return []
      if (things.some((x) => (x.like === 'cooker-hood' || x.like === 'extractor' || /\b(hood|extractor|extraction)\b/i.test(x.a.name)) && roomUnder(s.l, x.a) === r)) return []
      // a door to the garden opens as wide as any window
      const open = windows.has(r.id) || (s.l.roofWindows ?? []).some((w) => roomOf(s.l, w) === r) || (ways.get(r.id) ?? []).some((o) => openingsIn(s).sides(o).some((x) => !x))
      return r.type === 'wc' && (open || !glazed) ? [] : [{ r, shut: glazed && !open }]
    })
  })
  if (!none.length) return []
  const shut = none.filter((x) => x.shut)
  const names = some(none.map((x) => nameOf(x.r)))
  const no = shut.length === none.length ? `, and ${none.length > 1 ? 'they have no windows' : 'it has no window'} either` : shut.length ? `, and ${new Set(shut.map((x) => nameOf(x.r))).size > 2 ? `${shut.length} of them have` : `${some(shut.map((x) => nameOf(x.r)))} ${shut.length > 1 ? 'have' : 'has'}`} no window either` : ''
  return [look('rf', b.id, { level: shut.length ? 'warn' : 'info', ...ofBuilding(b), target: { t: 'room', id: (shut[0] ?? none[0]).r.id }, text: `No extractor fan is drawn in ${names}${no}. A new kitchen or bathroom needs one.`, reg: 'Approved Document F', mark: { of: [...none.map((x) => x.r.id), ...shut.map((x) => `shut ${x.r.id}`)] } })]
}

// ───────────────────────── One that is drawn ─────────────────────────

/** Goes off with what goes on in there, and what is put there instead. */
const FALSE_ALARM: Partial<Record<RoomType, string>> = {
  kitchen: 'goes off with the cooking. A heat alarm is usual here.',
  utility: 'goes off with the steam. A heat alarm is usual here.',
  garage: 'goes off with fumes and dust. A heat alarm is usual here.',
  bathroom: 'goes off with the steam. Outside the door is usual.',
  ensuite: 'goes off with the steam. Outside the door is usual.',
}
/** What stands down from a ceiling far enough to keep smoke off what is beside it. One let into the ceiling does not. */
const HANGS = new Set(['light', 'batten', 'high-bay', 'ceiling-fan', 'ceiling-fan-light', 'emergency-light'])

/** Half of how wide one that is let into a ceiling is. Smoke goes past it, and there is still no room for anything else in it. */
const LET_IN: Record<string, number> = { 'panel-light': 0.3 }
const isIn = (x: Vec2, y: Point): boolean => {
  const [half, d, a] = [LET_IN[y.kind] ?? 0, v(x.x - y.x, x.y - y.y), y.angle]
  // what is put up is itself some 100 mm across
  return Math.max(Math.abs(d.x * Math.cos(a) + d.y * Math.sin(a)), Math.abs(d.y * Math.cos(a) - d.x * Math.sin(a))) < half + (half && 0.04)
}

function detectors(t: Things, s: Storey, lives: boolean): Look[] {
  const all = s.points.filter((x) => x.kind === 'smoke' || x.kind === 'heat')
  if (!all.length) return []
  const out: Look[] = []
  const [reg, off] = lives ? [HOMES, 0.3] : [OTHERS, 0.5]
  const letIn = s.points.filter((x) => x.kind in LET_IN)
  const lights = s.points.filter((x) => (lives ? isLuminaire(x.kind) && x.kind !== 'exit-sign' && x.kind !== 'strip-light' && x.kind !== 'wall-light' : HANGS.has(x.kind)))
  for (const x of all) {
    const room = t.room(x)
    const what = x.kind === 'smoke' ? 'smoke' : 'heat'
    const words = x.kind === 'smoke' && room ? FALSE_ALARM[room.type] : undefined
    if (words) out.push(look('fk', x.id, { level: 'warn', ...ofItem(t, x), text: `A smoke alarm in ${nameOf(room!)} ${words}`, reg, mark: { of: [room!.id] } }))
    // one that has been put up on the wall itself, for want of a ceiling to put it on, is another matter
    if (!s.l.attic && room && x.h > headAt(s.b, s.l, x) - 0.1) {
      const wall = tooNear(s, room, x, off - 0.02, lights)
      if (wall !== undefined) out.push(look('fw', x.id, { level: 'warn', ...ofItem(t, x), text: `This is ${wall < 0.02 ? 'right against' : `about ${mm(wall)} from`} the wall. ${lives ? `A ${what} alarm on a ceiling goes 300 mm or more` : 'A detector on a ceiling goes 500 mm or more'} from any wall.`, reg, measured: true }))
    }
    const lamp = lights.find((y) => near(x, y, 0.28) && Math.abs(x.h - y.h) < 0.5)
    const panel = letIn.find((y) => isIn(x, y) && Math.abs(x.h - y.h) < 0.5)
    if (panel) out.push(look('fl', x.id, { level: 'warn', ...ofItem(t, x), text: `This is drawn in ${the(called(panel))}. ${lives ? 'An alarm goes on the ceiling, 300 mm or more from a light.' : 'A detector goes on the ceiling beside it.'}`, reg, mark: { of: [panel.id] } }))
    else if (lamp)
      out.push(look('fl', x.id, { level: 'warn', ...ofItem(t, x), text: `This is right beside ${the(called(lamp))}. ${lives ? 'An alarm goes 300 mm or more from a light.' : 'A detector goes at least twice as far from a light as the light hangs down.'}`, reg, measured: true, mark: { of: [lamp.id] } }))
  }
  for (const r of s.l.attic ? [] : s.rooms) out.push(...outOfReach(t, s, r, reg))
  return out
}

/** How far it is from the face of the nearest wall, if that is less than it ought to be and there is anywhere near that would do better: in a cupboard there is not. */
function tooNear(s: Storey, r: Room, x: Vec2, least: number, lights: readonly Point[]): number | undefined {
  const by = s.walls.filter((w) => x.x > Math.min(w.a.x, w.b.x) - 2.5 && x.x < Math.max(w.a.x, w.b.x) + 2.5 && x.y > Math.min(w.a.y, w.b.y) - 2.5 && x.y < Math.max(w.a.y, w.b.y) + 2.5)
  const off = (q: Vec2) => by.reduce((m, w) => Math.min(m, closestOnSeg(q, w.a, w.b).d - w.thickness / 2), 9)
  const now = off(x)
  if (now >= least) return undefined
  const lamps = lights.filter((y) => near(x, y, 2.5))
  const steps = Array.from({ length: 21 }, (_, i) => (i - 10) * 0.15)
  return steps.some((dx) => steps.some((dy) => { const q = v(x.x + dx, x.y + dy); return pointInPoly(q, r.poly) && off(q) >= least && lamps.every((y) => dist(q, y) >= 0.3) })) ? Math.max(0, now) : undefined
}

/** How far the smoke of a fire may have to go, or its heat, to get to one under a flat ceiling. */
const REACH: Record<string, number> = { smoke: 7.5, heat: 5.3 }
/** Part of a room with a detector in it that is too far from any. A room with none may be meant to have none. */
function outOfReach(t: Things, s: Storey, r: Room, reg: string): Look[] {
  const inIt = (pointsIn(t, s).get(r.id) ?? []).filter((x) => x.kind in REACH)
  if (!inIt.length) return []
  let worst: { q: Vec2; off: number; over: number; kind: string } | undefined
  for (const q of floorSpots(r)) {
    const best = inIt.map((x) => ({ q, off: dist(q, x), over: dist(q, x) - REACH[x.kind], kind: x.kind })).sort((a, b) => a.over - b.over)[0]
    if (!worst || best.over > worst.over) worst = best
  }
  if (!worst || worst.over < 0.3) return []
  const at = { buildingId: s.b.id, levelId: s.l.id, x: worst.q.x, y: worst.q.y, h: 0 }
  return [look('fc', r.id, { level: 'warn', ...ofRoom(t, s, r), target: { t: 'room', id: r.id, at }, text: `Part of this room is about ${tenth(worst.off).toFixed(1)} m from the nearest ${worst.kind} detector. ${REACH[worst.kind]} m is the most under a flat ceiling.`, reg, measured: true })]
}

/** The alarms of a home, on a circuit with other things. The lights, and what switches them, may be on it. */
const WITH_LIGHTS = new Set(['jb', 'pir', 'photocell', 'timer', 'pull-cord', 'fan-control', 'contactor', 'sounder', 'call-point', 'fire-panel', 'extractor', 'fan-isolator'])
function onTheirOwn(t: Things): Look[] {
  return t.p.circuits.flatMap((c) => {
    const on = t.pointsOn(c.id)
    const alarms = on.filter((x) => x.kind === 'smoke' || x.kind === 'heat')
    const b = alarms.length ? t.building(alarms[0].buildingId) : undefined
    if (!b || !isDwelling(t, b)) return []
    const others = on.filter((x) => !(x.kind === 'smoke' || x.kind === 'heat' || x.kind === 'co' || isLuminaire(x.kind) || /^(switch|dimmer)/.test(x.kind) || WITH_LIGHTS.has(x.kind)))
    if (!others.length) return []
    return [
      look('fa', c.id, {
        level: 'warn',
        title: circuitTitle(t.p, c),
        where: onBoard(t.board(c.boardId)),
        target: { t: 'circuit', id: c.id },
        text: `The alarms are on this circuit with ${listed(others, 2)}. Mains alarms go on a circuit of their own, or on a lighting circuit that is in use every day.`,
        reg: HOMES,
        mark: { of: [...new Set(others.map((x) => x.kind))] },
        circuitId: c.id,
        color: c.color,
      }),
    ]
  })
}

// ───────────────────────── Buildings that are not homes ─────────────────────────

/** One line for a building with a fire alarm: the doors out of it with no call point by them. */
function callPoints(t: Things, b: Building, storeys: Storey[]): Look[] {
  if (!storeys.some((s) => has(s.points, 'fire-panel', 'call-point'))) return []
  const far = storeys.flatMap((s) => {
    if (Math.abs(s.l.elevation) > 0.6) return []
    const points = s.points.filter((x) => x.kind === 'call-point')
    return s.l.openings.flatMap((o) => {
      if (o.kind === 'window' || isGarageDoor(o) || o.sill >= 0.45) return []
      const by = openingsIn(s).sides(o)
      const inner = by.find((r) => r)
      return !inner || by.every((r) => r) || points.some((x) => near(x, o, 3 + o.width / 2)) ? [] : [{ o, room: inner }]
    })
  })
  if (!far.length) return []
  const text = far.length > 1 ? `No call point is drawn within 3 m of ${far.length} of the ways out: ${some(far.map((x) => nameOf(x.room)))}.` : `No call point is drawn within 3 m of the ${DOOR[far[0].o.kind]} out of ${nameOf(far[0].room)}.`
  return [look('fo', b.id, { level: 'info', ...ofBuilding(b), target: { t: 'opening', id: far[0].o.id }, text: `${text} There is one at each way out as a rule.`, reg: OTHERS, measured: true, mark: { of: far.map((x) => x.o.id) } })]
}

/** Buildings that nobody works in or visits have no call for it. */
const NOBODY = new Set<RoomType>(['garage', 'store', 'cupboard', 'plant', 'loft'])
function noEmergency(b: Building, storeys: Storey[]): Look[] {
  const lit = storeys.some((s) => s.points.some((x) => lightsUp(x.kind)))
  if (!lit || storeys.some((s) => has(s.points, 'emergency-light', 'exit-sign'))) return []
  const used = storeys.flatMap((s) => s.rooms.filter((r) => !NOBODY.has(r.type)).map((r) => floorArea(s.l, r)))
  if (used.reduce((m, a) => m + a, 0) < 40) return []
  return [look('me', b.id, { level: 'info', ...ofBuilding(b), text: 'No emergency lighting is drawn in this building. Whether it is needed is for the fire risk assessment to say.', reg: 'BS 5266-1' })]
}

// ───────────────────────── Under a loft ─────────────────────────

/** Downlights let into a ceiling with a loft over it, or the roof itself: one line for a home. */
function underTheLoft(b: Building, storeys: Storey[]): Look[] {
  let loft = false
  const all = storeys.flatMap((s) => {
    const lights = s.points.filter((x) => x.kind === 'downlight')
    if (!lights.length || s.l.attic) return []
    const above = levelAbove(b, s.l)
    const rooms = above && storeys.find((x) => x.l.id === above.id)
    if (above && !rooms?.l.attic) {
      const out = lights.filter((x) => !roomOf(above, x))
      const bare = out.length ? uncovered(b, s.l) : []
      return out.filter((x) => inRegions(x, bare))
    }
    if (rooms && inUse(rooms)) return []
    loft ||= !!rooms || !!b.roof
    return lights
  })
  if (!all.length) return []
  return [
    look('dl', b.id, {
      level: 'info',
      ...ofBuilding(b),
      target: { t: 'point', id: all[0].id },
      text: `${all.length > 1 ? `${all.length} downlights are` : 'A downlight is'} in a ceiling with ${loft ? 'the loft' : 'the roof'} over it. Insulation laid on them can overheat them: use ones made for it, or covers.`,
      mark: { of: all.map((x): ID => x.id) },
    }),
  ]
}
