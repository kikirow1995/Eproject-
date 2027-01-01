// A fully wired example project so every part of the app has something to show.

import { defaultRoof } from '../geom/roof'
import { calcAll, pointExpectations } from '../elec/calc'
import { rectPoly, v } from '../geom/geom'
import {
  addBoard,
  addBuilding,
  addCircuit,
  addLevel,
  addObservation,
  addOpening,
  addPoint,
  addRoom,
  addStair,
  closeRing,
  connect,
  newProject,
  today,
  uid,
} from './ops'
import { placeAuto } from './auto'
import { addGround } from './ground'
import { addGang, rewireLighting, setLightGroup } from './lighting'
import { asStyle } from './openstyles'
import { logDay, startProgress } from './progress'
import { addAssetOfType, addRoad, ensureGrounds, groundsPlace, keepRegister, putOnRegister } from './site'
import { say, SUPPLY_BOXES } from './supply'
import type { Asset, Circuit, ID, Placed, Project } from './types'

const N = Math.PI / 2 // faces +y (item on a wall along the top of a room)
const S = -Math.PI / 2
const E = 0
const W = Math.PI
/** What stands on the floor looks a quarter turn on from its angle, which is the way that its width runs. */
const QUARTER = Math.PI / 2

function shiftDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

/** The date so many working days before today (Saturdays and Sundays are not counted). */
function workdaysAgo(n: number): string {
  const d = new Date()
  d.setHours(12)
  while (n > 0) {
    d.setDate(d.getDate() - 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) n--
  }
  return d.toISOString().slice(0, 10)
}

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Fill in a set of test results as if the job had been tested: every reading
 * close to what the model expects, and — to have something to find — one item
 * reading high, as a loose termination would. `on` is the day it was done, and
 * `some` says which circuits were: the others are left as they are. The boards
 * that they are on have been looked at as well.
 */
export function fillReadings(p: Project, faultId?: ID, on = today(), some: (c: Circuit) => boolean = () => true) {
  // the readings go in as they are worked out, but nothing they are worked out from changes
  const all = calcAll(p)
  const these = p.circuits.filter(some)
  readCircuits(p, all, these, on, faultId)
  for (const c of these) {
    const res = all.get(c.id)!
    const fed = p.boards.find((b) => b.fedBy === c.id)
    // a sub-main has nothing on it but the board at its far end, and one with only its length typed in has nothing at all
    if (c.test.r1r2 === undefined && (fed || c.lengthOverride)) {
      c.test.r1r2 = Math.max(0.01, r2(res.r1r2))
      c.test.zs = r2(res.zdb + c.test.r1r2 + 0.02)
    }
    // what was read at the end of the cable is what is there at the board
    if (fed) fed.zdb = c.test.zs
    if (c.afdd) c.test.afddButton = true
  }
  // each board is looked at when the first of its circuits is tested. How much could flow at one further on follows from what was read up to there
  const now = calcAll(p)
  for (const b of p.boards) {
    const one = p.circuits.find((c) => c.boardId === b.id && c.test.date)
    if (!one) continue
    Object.assign(b, { said: true, polarity: true, ...(b.phases === 3 ? { phaseSeq: true } : {}), ...(b.spd ? { spdOk: true } : {}) })
    if (b.fedBy !== 'origin') b.ipf = r2(now.get(one.id)!.ipf)
  }
}

/** What is read at the items of some of the circuits. It is all that the example house has: of its boards nothing has been said yet. */
function readCircuits(p: Project, all: ReturnType<typeof calcAll>, these: Circuit[], on: string, faultId?: ID) {
  const wobble = [0.0, 0.01, -0.01, 0.02, 0.0, -0.02, 0.01]
  let wi = 0
  // the supply is measured before any of them
  say(p.supply, ...SUPPLY_BOXES)
  p.supply.how = 'Measurement'
  for (const c of these) {
    const res = all.get(c.id)!
    const exp = pointExpectations(p, res)
    let maxR = 0
    // what goes down for a ring is the highest with its ends joined across
    let joined = 0
    for (const pt of p.points) {
      if (pt.circuitId !== c.id) continue
      const e = exp.get(`p:${pt.id}`)
      if (!e || !e.connected) continue
      let m = e.r1r2 + wobble[wi++ % wobble.length]
      if (pt.id === faultId) m += 0.62
      m = Math.max(0.01, r2(m))
      pt.test = { r1r2: m, zs: r2(res.zdb + m + 0.02), polarity: true }
      if (res.ring && e.ringLN !== undefined) {
        pt.test.ringLN = r2(e.ringLN + 0.01)
        pt.test.ringLE = r2((e.ringLE ?? 0) + 0.01)
        joined = Math.max(joined, pt.test.ringLE)
      }
      maxR = Math.max(maxR, m)
    }
    c.test = {
      r1r2: joined || maxR || undefined,
      irLL: 199,
      irLE: 199,
      irVolts: 500,
      polarity: true,
      zs: maxR ? r2(res.zdb + maxR + 0.02) : undefined,
      rcdMs: c.rcd ? 24 + (wi % 9) : undefined,
      rcdButton: c.rcd ? true : undefined,
      date: on,
    }
    if (res.ring) {
      c.test.r1 = r2(res.ring.r1 + 0.01)
      c.test.rn = r2(res.ring.rn + 0.02)
      c.test.r2 = r2(res.ring.r2 + 0.02)
    }
  }
}

export function buildDemo(): Project {
  const p = newProject('Example — 14 Orchard Close')
  p.ref = 'J-1042'
  p.client = { name: 'Mr & Mrs A. Sample', address: '14 Orchard Close, Westbury', postcode: 'BA13 4XX', phone: '', email: '' }
  p.siteAddress = '14 Orchard Close, Westbury'
  p.sitePostcode = 'BA13 4XX'
  p.occupier = 'Owner-occupier'
  p.supply.dno = 'Local DNO'
  p.notes = 'Example build. Explore it, then create your own from the home screen.'

  // ── House ──
  const house = p.buildings[0]
  house.name = 'House'
  const g = house.levels[0]
  const f = addLevel(p, house.id, 'First floor')!
  f.elevation = 2.7
  const room = (lvl: ID, x0: number, y0: number, x1: number, y1: number, type: Parameters<typeof addRoom>[4], name?: string) =>
    addRoom(p, house.id, lvl, rectPoly(v(x0, y0), v(x1, y1)), type, name)!

  room(g.id, 0, 0, 4.5, 4, 'living', 'Living room')
  room(g.id, 4.5, 0, 6.3, 4, 'hall', 'Hall')
  room(g.id, 6.3, 0, 9, 2.4, 'office', 'Study')
  room(g.id, 6.3, 2.4, 9, 4, 'wc', 'Cloakroom')
  room(g.id, 0, 4, 6.3, 7, 'kitchen', 'Kitchen / diner')
  room(g.id, 6.3, 4, 9, 7, 'utility', 'Utility')

  room(f.id, 0, 0, 4.5, 3.2, 'bedroom', 'Bedroom 1')
  addRoom(p, house.id, f.id, [v(4.5, 0), v(6.3, 0), v(6.3, 4.2), v(2.6, 4.2), v(2.6, 3.2), v(4.5, 3.2)], 'landing', 'Landing')
  room(f.id, 6.3, 0, 9, 3.4, 'bedroom', 'Bedroom 3')
  room(f.id, 6.3, 3.4, 9, 7, 'bedroom', 'Bedroom 4')
  room(f.id, 3.9, 4.2, 6.3, 7, 'bathroom', 'Bathroom')
  addRoom(p, house.id, f.id, [v(0, 3.2), v(2.6, 3.2), v(2.6, 4.2), v(3.9, 4.2), v(3.9, 7), v(0, 7)], 'bedroom', 'Bedroom 2')

  const door = (lvl: ID, x: number, y: number, angle: number, width = 0.76) =>
    addOpening(p, house.id, lvl, { kind: 'door', x, y, angle, width, height: 2.0, sill: 0 })
  const win = (lvl: ID, x: number, y: number, angle: number, width = 1.2) =>
    addOpening(p, house.id, lvl, { kind: 'window', x, y, angle, width, height: 1.2, sill: 0.9 })
  // a straight flight up the side of the hall, facing the front door
  addStair(p, house.id, g.id, { x: 4.975, y: 0.93, angle: Math.PI / 2, going: 0.22, width: 0.85 })

  door(g.id, 5.75, 0, 0, 0.9)!.hinge = 'other'
  door(g.id, 4.5, 0.5, N)
  door(g.id, 5.4, 4, 0)
  door(g.id, 6.3, 1.2, N)
  door(g.id, 6.3, 3.2, N)
  door(g.id, 6.3, 5.6, N)
  door(g.id, 7.9, 7, 0, 0.84)
  addOpening(p, house.id, g.id, { kind: 'door', x: 2.6, y: 7, angle: 0, width: 1.8, height: 2.05, sill: 0 })
  win(g.id, 2.2, 0, 0, 1.8)
  win(g.id, 0, 2, N)
  win(g.id, 0, 5.4, N)
  win(g.id, 7.65, 0, 0)
  win(g.id, 9, 3.2, N, 0.6)
  win(g.id, 9, 5.5, N, 0.9)
  door(f.id, 3.5, 3.2, 0)
  door(f.id, 2.6, 3.7, N)
  door(f.id, 5.0, 4.2, 0)
  door(f.id, 6.3, 1.8, N)
  door(f.id, 6.3, 3.8, N, 0.7)
  win(f.id, 2.2, 0, 0, 1.8)
  win(f.id, 7.65, 0, 0)
  win(f.id, 0, 5.4, N)
  win(f.id, 5.1, 7, 0, 0.8)
  win(f.id, 9, 5.2, N)
  win(f.id, 5.4, 0, 0, 0.8)

  // ── Garage ──
  house.roof = defaultRoof('gable')
  const garage = addBuilding(p, 'Garage')
  garage.origin = v(12.5, 0.5)
  garage.roof = defaultRoof('mono')
  garage.finish = 'render'
  const gg = garage.levels[0]
  addRoom(p, garage.id, gg.id, rectPoly(v(0, 0), v(3.6, 6)), 'garage', 'Garage')
  addOpening(p, garage.id, gg.id, { kind: 'door', x: 1.8, y: 6, angle: 0, ...asStyle('upover'), width: 2.438 })
  addOpening(p, garage.id, gg.id, { kind: 'door', x: 0, y: 1.2, angle: N, width: 0.84, height: 2.0, sill: 0 })

  // ── Garden: a patio along the back of the house, a lawn and a bed beyond it, and a path to the drive ──
  ensureGrounds(p)
  addGround(p, 'patio', rectPoly(v(0, 7), v(9, 9.4)))
  addGround(p, 'lawn', rectPoly(v(0, 9.4), v(9, 14.8)))
  addGround(p, 'bed', rectPoly(v(0, 14.8), v(9, 15.6)))
  addGround(p, 'gravel', rectPoly(v(9, 7.4), v(12.5, 8.4)), { name: 'Path to the drive' })
  addGround(p, 'paving', rectPoly(v(12.5, 6.5), v(16.1, 11)), { name: 'Drive' })
  addGround(p, 'fence', [v(0, 7), v(0, 15.6), v(9, 15.6), v(9, 8.4)])

  const at = (b: ID, l: ID, x: number, y: number, h: number, angle: number): Placed => ({ buildingId: b, levelId: l, x, y, h, angle })
  const G = (x: number, y: number, h: number, a: number) => at(house.id, g.id, x, y, h, a)
  const F = (x: number, y: number, h: number, a: number) => at(house.id, f.id, x, y, h, a)
  const GA = (x: number, y: number, h: number, a: number) => at(garage.id, gg.id, x, y, h, a)

  // ── Distribution ──
  const cu = addBoard(p, G(7.2, 4, 1.6, N), { name: 'Consumer unit', ways: 14, make: 'Example 14-way metal', mainRating: 100 })

  const ring1 = addCircuit(p, cu.id, 'ring', { name: 'Sockets — ground floor' })
  const sock = (pl: Placed, label = '') => addPoint(p, 'socket2', pl, ring1.id, undefined, { label })
  const util = sock(G(8.4, 4, 0.45, N), 'Utility socket')
  sock(G(9, 1.2, 0.45, W), 'Study socket 1')
  sock(G(6.3, 0.5, 0.45, E), 'Study socket 2')
  sock(G(6.3, 2.1, 0.45, W), 'Hall socket')
  sock(G(3.6, 0, 0.45, N), 'Living socket 1')
  sock(G(0, 0.6, 0.45, E), 'Living socket 2')
  sock(G(0, 3.4, 0.45, E), 'Living socket 3')
  sock(G(1.0, 4, 1.1, N), 'Kitchen worktop 1')
  sock(G(2.6, 4, 1.1, N), 'Kitchen worktop 2')
  sock(G(0, 6.4, 0.45, E), 'Dining socket')
  sock(G(4.8, 7, 0.45, S), 'Kitchen socket')
  closeRing(p, ring1.id)
  addPoint(p, 'fcu', G(9, 6.3, 1.2, W), ring1.id, { t: 'p', id: util.id }, { label: 'Boiler FCU (spur)' })

  const ring2 = addCircuit(p, cu.id, 'ring', { name: 'Sockets — first floor', route: 'floor' })
  const sock2 = (pl: Placed, label = '') => addPoint(p, 'socket2', pl, ring2.id, undefined, { label })
  sock2(F(6.3, 6, 0.45, E), 'Bed 4 socket 1')
  sock2(F(9, 5, 0.45, W), 'Bed 4 socket 2')
  sock2(F(9, 1.5, 0.45, W), 'Bed 3 socket 1')
  sock2(F(7.5, 0, 0.45, N), 'Bed 3 socket 2')
  sock2(F(6.3, 2.9, 0.45, W), 'Landing socket')
  sock2(F(4.5, 2.0, 0.45, W), 'Bed 1 socket 1')
  sock2(F(2.0, 0, 0.45, N), 'Bed 1 socket 2')
  sock2(F(0, 1.6, 0.45, E), 'Bed 1 socket 3')
  sock2(F(0, 5.5, 0.45, E), 'Bed 2 socket 1')
  sock2(F(2.0, 7, 0.45, S), 'Bed 2 socket 2')
  sock2(F(3.9, 5.5, 0.45, W), 'Bed 2 socket 3')
  closeRing(p, ring2.id)

  const l1 = addCircuit(p, cu.id, 'lights', { name: 'Lights — ground floor' })
  const lt = (kind: string, pl: Placed, label = '') => addPoint(p, kind, pl, l1.id, undefined, { label })
  lt('light', G(7.65, 5.5, 2.4, 0), 'Utility light')
  lt('switch1', G(6.3, 5.0, 1.2, E), 'Utility switch')
  lt('downlight', G(4.8, 5.5, 2.4, 0), 'Kitchen downlight 1')
  lt('downlight', G(3.2, 5.5, 2.4, 0), 'Kitchen downlight 2')
  lt('downlight', G(1.6, 5.5, 2.4, 0), 'Kitchen downlight 3')
  lt('switch2', G(5.95, 4, 1.2, N), 'Kitchen switch')
  lt('light', G(2.25, 2, 2.4, 0), 'Living room light')
  lt('dimmer', G(4.5, 1.1, 1.2, W), 'Living room dimmer')
  lt('light', G(5.85, 2, 2.4, 0), 'Hall light')
  const hallSwitch = lt('switch2', G(4.8, 0, 1.2, N), 'Hall switch')
  const frontLight = lt('outside-light', G(6.0, 0, 2.2, S), 'Front door light')
  // the second gang of the hall switch works the light over the front door
  const porch = addGang(p, hallSwitch.id)
  if (porch) setLightGroup(p, frontLight.id, porch.id)
  lt('light', G(7.65, 1.2, 2.4, 0), 'Study light')
  lt('switch1', G(6.3, 1.8, 1.2, E), 'Study switch')
  lt('light', G(7.65, 3.2, 2.4, 0), 'Cloakroom light')
  lt('switch1', G(6.3, 2.75, 1.2, E), 'Cloakroom switch')

  const l2 = addCircuit(p, cu.id, 'lights', { name: 'Lights — first floor' })
  const lt2 = (kind: string, pl: Placed, label = '') => addPoint(p, kind, pl, l2.id, undefined, { label })
  lt2('light', F(7.65, 5.2, 2.4, 0), 'Bed 4 light')
  lt2('switch1', F(6.3, 4.5, 1.2, E), 'Bed 4 switch')
  lt2('light', F(7.65, 1.7, 2.4, 0), 'Bed 3 light')
  lt2('switch1', F(6.3, 2.4, 1.2, E), 'Bed 3 switch')
  lt2('light', F(5.4, 2, 2.4, 0), 'Landing light')
  lt2('switch-2way', F(6.3, 0.8, 1.2, W), 'Landing switch')
  lt2('light', F(2.25, 1.6, 2.4, 0), 'Bed 1 light')
  lt2('switch1', F(4.1, 3.2, 1.2, S), 'Bed 1 switch')
  lt2('light', F(1.9, 5.4, 2.4, 0), 'Bed 2 light')
  lt2('switch1', F(2.2, 3.2, 1.2, N), 'Bed 2 switch')
  lt2('downlight', F(4.7, 5.2, 2.4, 0), 'Bathroom downlight 1')
  lt2('downlight', F(5.6, 6.2, 2.4, 0), 'Bathroom downlight 2')
  lt2('pull-cord', F(4.4, 4.6, 2.4, 0), 'Bathroom pull-cord')
  lt2('fan-isolator', F(5.0, 4.2, 2.1, N), 'Fan isolator')
  lt2('extractor', F(6.3, 6.5, 2.1, W), 'Bathroom fan')
  // at the foot of the stairs: the landing light is two-way from here and from the landing
  lt2('switch-2way', G(4.5, 1.05, 1.2, E), 'Stairs switch')

  const cooker = addCircuit(p, cu.id, 'cooker', { name: 'Cooker' })
  addPoint(p, 'cooker-switch', G(3.5, 4, 1.2, N), cooker.id, undefined, { label: 'Cooker control unit' })
  addPoint(p, 'cooker-outlet', G(4.1, 4, 0.5, N), cooker.id, undefined, { label: 'Cooker outlet' })

  const shower = addCircuit(p, cu.id, 'shower', { name: 'Electric shower', ib: 39.1 })
  const iso = addPoint(p, 'isolator', F(5.9, 4.2, 2.0, N), undefined, undefined, { label: '45 A shower isolator' })
  iso.circuitId = shower.id
  connect(p, shower.id, { t: 'b', id: cu.id }, { t: 'p', id: iso.id }, 'feed')
  addPoint(p, 'shower', F(6.3, 6.3, 1.8, W), shower.id, undefined, { label: 'Electric shower 9.0 kW' })

  const smoke = addCircuit(p, cu.id, 'smoke', { name: 'Smoke & heat alarms' })
  const alarms = [
    addPoint(p, 'smoke', G(5.4, 0.5, 2.4, 0), smoke.id, undefined, { label: 'Hall smoke alarm' }),
    addPoint(p, 'heat', G(3.2, 6.4, 2.4, 0), smoke.id, undefined, { label: 'Kitchen heat alarm' }),
    addPoint(p, 'smoke', F(5.4, 1.2, 2.4, 0), smoke.id, undefined, { label: 'Landing smoke alarm' }),
  ]

  const sub = addCircuit(p, cu.id, 'submain', {
    name: 'Garage sub-main',
    ocpd: { type: 'MCB', curve: 'B', rating: 63, ka: 6 },
    csa: 10,
    cpc: 10,
    method: 'D2',
    ambient: 20,
  })
  const gcu = addBoard(p, GA(0, 2.6, 1.5, E), { name: 'Garage CU', kind: 'distribution-board', ways: 4, fedBy: sub.id, spd: false, spdType: '', mainRating: 63 })
  const feeder = connect(p, sub.id, { t: 'b', id: cu.id }, { t: 'b', id: gcu.id }, 'feed')
  // across to the garage in the ground
  if (feeder) {
    feeder.outside = 'buried'
    feeder.outsideAt = 0.6
  }

  // the lights in the garden, worked from beside the back door: one armoured cable out from the switch, in the ground from the house on
  const outside = addCircuit(p, cu.id, 'garden', { name: 'Garden lights', lightWiring: 'switch' })
  const backSwitch = addPoint(p, 'switch1', G(7.2, 7, 1.2, S), outside.id, undefined, { label: 'Garden lights switch' })
  const outdoors = [
    addPoint(p, 'post-lantern', groundsPlace(p, v(8.2, 10), 0.4), outside.id, undefined, { label: 'Lawn lamp post 1' }),
    addPoint(p, 'post-lantern', groundsPlace(p, v(0.8, 10), 0.4), outside.id, undefined, { label: 'Lawn lamp post 2' }),
    addPoint(p, 'spike-light', groundsPlace(p, v(4.5, 15.2), 0.2), outside.id, undefined, { label: 'Flower bed light' }),
  ]
  p.switching.push({ id: uid(), lights: outdoors.map((x) => x.id), switches: [backSwitch.id] })
  rewireLighting(p, outside.id)
  const lamps = new Set(outdoors.map((x) => x.id))
  for (const k of p.cables) if (lamps.has(k.a.id) || lamps.has(k.b.id)) Object.assign(k, { outside: 'buried', outsideAt: 0.6 })

  const gs = addCircuit(p, gcu.id, 'radial20', { name: 'Garage sockets' })
  const gs1 = addPoint(p, 'socket2', GA(0, 4.2, 1.1, E), gs.id, undefined, { label: 'Garage socket 1' })
  const gs2 = addPoint(p, 'socket2', GA(3.6, 3.0, 1.1, W), gs.id, undefined, { label: 'Garage socket 2' })
  const gs3 = addPoint(p, 'socket2', GA(2.6, 0, 1.1, N), gs.id, undefined, { label: 'Workbench socket' })
  const gl = addCircuit(p, gcu.id, 'lights', { name: 'Garage lights', method: 'C' })
  addPoint(p, 'batten', GA(1.8, 1.6, 2.4, 0), gl.id, undefined, { label: 'Garage batten 1' })
  // clear of where the garage door comes to rest when it is open
  addPoint(p, 'batten', GA(1.8, 3.6, 2.4, 0), gl.id, undefined, { label: 'Garage batten 2' })
  addPoint(p, 'switch1', GA(0, 1.85, 1.2, E), gl.id, undefined, { label: 'Garage light switch' })
  addPoint(p, 'floodlight', GA(1.8, 6, 2.5, N), gl.id, undefined, { label: 'Driveway floodlight' })
  const ev = addCircuit(p, gcu.id, 'ev', { name: 'EV charge point', cable: 'te', csa: 6, cpc: 2.5, method: 'C', rcdType: 'B' })
  const charger = addPoint(p, 'ev', GA(3.6, 5.4, 1.2, E), ev.id, undefined, { label: 'EV charge point 7.4 kW' })

  // ── Assets: what is drawn is on the register as itself, and what is not wired stands where it was put ──
  addAssetOfType(p, G(8.715, 6.3, 1.4, W - QUARTER), 'boiler', { front: true, name: 'Gas combi boiler', make: 'Example Heating', model: 'Combi 30', serial: 'CB30-221904', installed: '2021-03-12', lastService: shiftDate(-340), nextDue: shiftDate(25), w: 0.45, d: 0.35, ht: 0.75, circuitId: ring1.id })
  addAssetOfType(p, G(8.59, 6.59, 0, W - QUARTER), 'appliance', {
    front: true, name: 'Washing machine', make: 'Example', model: 'WM-8kg', serial: 'WM8-55102', w: 0.6, d: 0.6, ht: 0.85, lastService: shiftDate(-200), nextDue: shiftDate(165),
    pat: [{ date: shiftDate(-200), cls: 'I', visual: true, earthOhm: 0.08, irMOhm: 199, fuse: '13', result: 'pass', by: 'TB', note: '' }],
  })
  for (const x of alarms) Object.assign(putOnRegister(p, { pointId: x.id })!, { make: 'Example', model: x.kind === 'heat' ? 'Mains heat, linked' : 'Mains smoke, linked', installed: '2021-03-10', lastService: shiftDate(-30), nextDue: shiftDate(335) })
  Object.assign(putOnRegister(p, { pointId: charger.id })!, { name: 'EV charge point', make: 'Example EV', model: '7.4 kW tethered', serial: 'EV74-009812', installed: '2023-06-01', lastService: shiftDate(-400), nextDue: shiftDate(-35), condition: 'fair' })
  addAssetOfType(p, GA(1.2, 0.31, 0, N - QUARTER), 'machine', { front: true, name: 'Air compressor', make: 'Example', model: '50 L 2.2 kW', serial: 'AC50-7731', w: 0.8, d: 0.4, ht: 0.7, lastService: shiftDate(-90), nextDue: shiftDate(275), circuitId: gs.id })

  // ── Observations ──
  addObservation(p, { code: 'C2', text: 'Socket-outlet faceplate cracked, live parts accessible.', where: 'Bedroom 2, socket 2', buildingId: house.id, levelId: f.id, x: 2.0, y: 6.9, h: 0.45, circuitId: ring2.id })
  addObservation(p, { code: 'C3', text: 'No surge protective device fitted at garage consumer unit.', where: 'Garage CU', buildingId: garage.id, levelId: gg.id, x: 0.1, y: 2.6, h: 1.5, circuitId: sub.id })
  addObservation(p, { code: 'FI', text: 'Readings at workbench socket higher than expected — further investigation of terminations advised.', where: 'Garage, workbench socket', buildingId: garage.id, levelId: gg.id, x: 2.6, y: 0.1, h: 1.1, circuitId: gs.id })

  // ── Test results: values close to the model, with one deliberate fault ──
  // a loose termination between socket 2 and the workbench socket
  readCircuits(p, calcAll(p), p.circuits, today(), gs3.id)
  void gs1
  void gs2
  return p
}

/**
 * An example site: three buildings with their own boards and codes, a road
 * and a car park between them, and lighting columns, bollards, a gate and an
 * EV post out of doors, fed from a feeder pillar. Progress is being kept.
 */
export function buildSiteDemo(): Project {
  const p = newProject('Example site — Mill Lane Business Park')
  p.kind = 'site'
  p.premises = 'commercial'
  p.ref = 'J-2210'
  p.client = { name: 'Mill Lane Estates Ltd', address: 'Mill Lane, Westbury', postcode: 'BA13 4YY', phone: '', email: '' }
  p.siteAddress = 'Mill Lane Business Park, Westbury'
  p.sitePostcode = 'BA13 4YY'
  p.occupier = 'Various tenants'
  p.supply.phases = 3
  p.supply.fuseRating = 200
  p.supply.dno = 'Local DNO'
  say(p.supply, ...SUPPLY_BOXES)
  p.supply.how = 'Measurement'
  p.notes = 'Example site. Each building has its own code, boards and assets; the roads, columns and pillar are on the site grounds.'

  const at = (b: ID, l: ID, x: number, y: number, h: number, angle: number): Placed => ({ buildingId: b, levelId: l, x, y, h, angle })

  // ── Unit A: workshop with an office, and the main intake ──
  const ua = p.buildings[0]
  ua.name = 'Unit A'
  ua.code = 'UA'
  ua.origin = v(0, 0)
  ua.roof = defaultRoof('gable')
  ua.finish = 'metal'
  const ua0 = ua.levels[0]
  ua0.height = 3.2
  addRoom(p, ua.id, ua0.id, rectPoly(v(0, 0), v(9, 8)), 'commercial', 'Workshop')
  addRoom(p, ua.id, ua0.id, rectPoly(v(9, 0), v(13, 4)), 'office', 'Office')
  addRoom(p, ua.id, ua0.id, rectPoly(v(9, 4), v(13, 8)), 'plant', 'Intake room')
  // shutters, up for the day
  const shutter = { ...asStyle('roller'), width: 3, height: 2.8, open: 1 }
  addOpening(p, ua.id, ua0.id, { kind: 'door', x: 4.5, y: 8, angle: 0, ...shutter })
  addOpening(p, ua.id, ua0.id, { kind: 'door', x: 11, y: 8, angle: 0, width: 0.9, height: 2.0, sill: 0 })
  addOpening(p, ua.id, ua0.id, { kind: 'door', x: 9, y: 2, angle: N, width: 0.84, height: 2.0, sill: 0 })
  addOpening(p, ua.id, ua0.id, { kind: 'window', x: 11, y: 0, angle: 0, width: 1.5, height: 1.2, sill: 0.9 })
  const msb = addBoard(p, at(ua.id, ua0.id, 13, 6, 1.5, W), { name: 'Main switchboard', kind: 'distribution-board', phases: 3, ways: 18, mainType: 'mccb', mainRating: 200 })

  // ── Unit B ──
  const ub = addBuilding(p, 'Unit B')
  ub.code = 'UB'
  ub.origin = v(19, 0)
  ub.roof = defaultRoof('gable')
  ub.finish = 'metal'
  const ub0 = ub.levels[0]
  ub0.height = 3.2
  addRoom(p, ub.id, ub0.id, rectPoly(v(0, 0), v(10, 8)), 'commercial', 'Unit B')
  addOpening(p, ub.id, ub0.id, { kind: 'door', x: 5, y: 8, angle: 0, ...shutter })

  // ── Gatehouse ──
  const gh = addBuilding(p, 'Gatehouse')
  gh.code = 'GH'
  gh.origin = v(-9, 13)
  gh.roof = defaultRoof('flat')
  gh.finish = 'brick'
  const gh0 = gh.levels[0]
  addRoom(p, gh.id, gh0.id, rectPoly(v(0, 0), v(3, 3)), 'office', 'Gatehouse')
  addOpening(p, gh.id, gh0.id, { kind: 'door', x: 3, y: 1.5, angle: N, width: 0.84, height: 2.0, sill: 0 })
  addOpening(p, gh.id, gh0.id, { kind: 'window', x: 1.5, y: 3, angle: 0, width: 1.2, height: 1.1, sill: 0.9 })

  // ── Site grounds: road, car park, pillar and what stands out of doors ──
  const gr = ensureGrounds(p)
  const gr0 = gr.levels[0]
  const road = addRoad(p, 'road', [v(-14, 18.5), v(34, 18.5)])
  road.name = 'Mill Lane access road'
  const spur = addRoad(p, 'road', [v(15.5, 18.5), v(15.5, 9.5)])
  spur.name = 'Service yard road'
  spur.width = 4.5
  const park = addRoad(p, 'parking', [v(0, 10), v(13, 10), v(13, 15.2), v(0, 15.2)])
  park.name = 'Car park'
  const path = addRoad(p, 'path', [v(-5.5, 14.5), v(-1, 14.5), v(-1, 9), v(11, 9)])
  path.name = 'Footpath to Unit A'

  // distribution: a sub-main to each of the other boards
  const sub = (name: string, rating: number) => addCircuit(p, msb.id, 'submain', { name, ocpd: { type: 'BS88-2', curve: 'B', rating, ka: 80 }, csa: 16, cpc: 16, ib: Math.round(rating * 0.6) })
  const sFp = sub('Feeder pillar FP1', 63)
  const fp = addBoard(p, at(gr.id, gr0.id, 14, 9.2, 1, 0), { name: 'Feeder pillar FP1', kind: 'feeder-pillar', ways: 8, fedBy: sFp.id, mainRating: 63, spd: true })
  const k1 = connect(p, sFp.id, { t: 'b', id: msb.id }, { t: 'b', id: fp.id }, 'feed')
  if (k1) Object.assign(k1, { outside: 'duct', outsideAt: 0.6 })
  Object.assign(sFp, { method: 'D1', ambient: 20 })
  const sUb = sub('Unit B', 100)
  sUb.csa = 35
  const dbB = addBoard(p, at(ub.id, ub0.id, 0, 6, 1.5, E), { name: 'DB-B', kind: 'distribution-board', phases: 3, ways: 12, fedBy: sUb.id, mainRating: 100 })
  const k2 = connect(p, sUb.id, { t: 'b', id: msb.id }, { t: 'b', id: dbB.id }, 'feed')
  if (k2) Object.assign(k2, { outside: 'duct', outsideAt: 0.75 })
  Object.assign(sUb, { method: 'D1', ambient: 20 })
  const sGh = sub('Gatehouse', 32)
  sGh.csa = 10
  sGh.cpc = 10
  const dbG = addBoard(p, at(gh.id, gh0.id, 0, 1.5, 1.5, E), { name: 'DB-GH', kind: 'consumer-unit', ways: 6, fedBy: sGh.id, mainRating: 63 })
  const k3 = connect(p, sGh.id, { t: 'b', id: fp.id }, { t: 'b', id: dbG.id }, 'feed')
  if (k3) Object.assign(k3, { outside: 'buried', outsideAt: 0.6 })
  Object.assign(sGh, { method: 'D2', ambient: 20 })
  // the gatehouse sub-main comes off the pillar
  sGh.boardId = fp.id
  sGh.way = 1

  // lighting columns along the road, looped one to the next from the pillar
  const G = (x: number, y: number, h = 0.6) => at(gr.id, gr0.id, x, y, h, 0)
  for (const x of [12, 4, -4, -11, 20, 28]) placeAuto(p, 'lamp-post', G(x, 15.4))
  placeAuto(p, 'bollard-light', G(-4.8, 13.6, 0.3))
  placeAuto(p, 'bollard-light', G(-4.8, 15.6, 0.3))
  placeAuto(p, 'gate-motor', G(-7, 16.6, 0.4))
  placeAuto(p, 'ev-post', G(2, 10.4, 1))
  placeAuto(p, 'ev-post', G(5, 10.4, 1))
  placeAuto(p, 'sign-light', G(-12.5, 16.2, 0.5))
  // everything out of doors is in armoured cable in the ground
  const outdoors = new Set(p.points.filter((pt) => pt.buildingId === gr.id).map((pt) => pt.id))
  for (const k of p.cables) if ((k.a.t === 'p' && outdoors.has(k.a.id)) || (k.b.t === 'p' && outdoors.has(k.b.id))) Object.assign(k, { outside: 'duct', outsideAt: 0.6 })
  for (const c of p.circuits) {
    if (!p.points.some((pt) => pt.circuitId === c.id && outdoors.has(pt.id))) continue
    c.cable = 'swa90'
    c.method = 'D1'
    c.csa = Math.max(c.csa, c.kind === 'ev' ? 10 : 6)
    c.cpc = c.csa
  }

  // a little inside each building
  const A = (x: number, y: number, h: number, a: number) => at(ua.id, ua0.id, x, y, h, a)
  for (const [x, y] of [[2.2, 2], [6.8, 2], [2.2, 6], [6.8, 6]] as const) placeAuto(p, 'batten', A(x, y, 3.2, 0))
  placeAuto(p, 'switch1', A(6.3, 8, 1.2, S))
  for (const [x, y, a] of [[0, 2, E], [0, 6, E], [4, 0, N], [8, 0, N]] as const) placeAuto(p, 'socket2', A(x, y, 0.45, a))
  placeAuto(p, 'commando', A(9, 6.5, 1.2, W))
  placeAuto(p, 'light', A(11, 2, 3.2, 0))
  placeAuto(p, 'switch1', A(9, 2.8, 1.2, E))
  placeAuto(p, 'socket2', A(13, 1.5, 0.45, W))
  const B = (x: number, y: number, h: number, a: number) => at(ub.id, ub0.id, x, y, h, a)
  for (const [x, y] of [[2.5, 2.5], [7.5, 2.5], [2.5, 5.5], [7.5, 5.5]] as const) placeAuto(p, 'batten', B(x, y, 3.2, 0))
  placeAuto(p, 'switch1', B(6.8, 8, 1.2, S))
  for (const [x, y, a] of [[10, 2, W], [10, 6, W], [4, 0, N]] as const) placeAuto(p, 'socket2', B(x, y, 0.45, a))
  const H = (x: number, y: number, h: number, a: number) => at(gh.id, gh0.id, x, y, h, a)
  placeAuto(p, 'light', H(1.5, 1.5, 2.4, 0))
  placeAuto(p, 'switch1', H(3, 0.8, 1.2, W))
  placeAuto(p, 'socket2', H(1.5, 0, 0.45, N))
  placeAuto(p, 'socket2', H(3, 2.2, 0.45, W))
  placeAuto(p, 'heater', H(0, 2.6, 0.3, E))

  // ── Assets: each building has its own, coded for it ──
  addAssetOfType(p, A(9.11, 0.4, 1.4, E - QUARTER), 'fire-panel', { front: true, name: 'Fire alarm panel', make: 'Example Fire', installed: '2021-04-02', lastService: shiftDate(-120), nextDue: shiftDate(60) })
  addAssetOfType(p, A(1.5, 4, 0, 0), 'machine', { front: true, name: 'Compressor', make: 'Example Air', serial: 'AC-44871', installed: '2019-08-20', nextDue: shiftDate(-12), condition: 'fair' })
  addAssetOfType(p, A(5, 4, 0, 0), 'machine', { front: true, name: 'Pillar drill' })
  addAssetOfType(p, B(8.6, 0.56, 0, N - QUARTER), 'ahu', { front: true, name: 'Extract fan unit', nextDue: shiftDate(30) })
  addAssetOfType(p, H(2.84, 2.6, 1.2, W - QUARTER), 'access-panel', { front: true, name: 'Gate and barrier controller' })
  addAssetOfType(p, G(16.5, 16.2, 0), 'draw-pit', { name: 'Draw pit, yard road crossing' })
  addAssetOfType(p, G(-9.5, 17, 0), 'draw-pit', { name: 'Draw pit, main gate' })
  keepRegister(p)
  // every board and pillar is on the register of its own accord: fill in what is known about them
  const record = (boardId: ID, patch: Partial<Asset>) => Object.assign(p.assets.find((a) => a.boardId === boardId) ?? {}, patch)
  record(msb.id, { make: 'Example Switchgear', model: 'Panel board', installed: '2021-03-12', nextDue: shiftDate(150) })
  record(fp.id, { make: 'Example Pillars', installed: '2021-03-18', nextDue: shiftDate(200) })
  record(dbB.id, { installed: '2021-03-12' })

  // ── Progress: a job part-way through, with the last few days logged ──
  const pr = startProgress(p, 'install')
  pr.start = workdaysAgo(7)
  pr.due = shiftDate(16)
  const set = (buildingId: ID | undefined, done: number[]) => {
    const st = pr.stages.filter((s) => s.buildingId === buildingId)
    const out: Record<ID, number> = {}
    st.forEach((s, i) => (out[s.id] = done[i] ?? 0))
    return out
  }
  const day = (ago: number, engineer: string, hours: number, people: number, notes: string, holdUps: string, stages: Record<ID, number>) =>
    logDay(p, { date: workdaysAgo(ago), engineer, hours, people, notes, holdUps, stages })
  day(7, 'J. Carter', 16, 2, 'Site set-up. Isolations agreed with the client. Trench for the pillar feed marked out.', '', { ...set(ua.id, [100, 5]), ...set(undefined, [15]) })
  day(6, 'J. Carter', 16, 2, 'Unit A first fix: tray along the workshop walls, drops for sockets.', '', { ...set(ua.id, [100, 30]), ...set(undefined, [35]) })
  day(5, 'J. Carter', 24, 3, 'Ducts in across the yard road and to the gatehouse. Unit A first fix carried on.', 'Waiting on the draw pit covers — due Thursday.', { ...set(ua.id, [100, 55]), ...set(undefined, [70, 10]) })
  day(4, 'S. Okafor', 16, 2, 'Unit B set-up and first fix started. SWA pulled to the pillar.', '', { ...set(ub.id, [100, 20]), ...set(undefined, [80, 40]) })
  day(3, 'J. Carter', 24, 3, 'Unit A first fix finished, second fix started. Pillar mounted and glanded.', '', { ...set(ua.id, [100, 100, 25]), ...set(ub.id, [100, 45]), ...set(undefined, [90, 60, 10]) })
  day(2, 'S. Okafor', 16, 2, 'Four columns stood and wired. Gatehouse first fix.', 'Two columns short on delivery.', { ...set(gh.id, [100, 60]), ...set(undefined, [100, 70, 45]) })
  day(1, 'J. Carter', 16, 2, 'Unit A second fix. Unit B first fix nearly done.', '', { ...set(ua.id, [100, 100, 60]), ...set(ub.id, [100, 80]), ...set(undefined, [100, 75, 45]) })
  return p
}
