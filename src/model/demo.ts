// A fully wired example project so every part of the app has something to show.

import { defaultRoof } from '../geom/roof'
import { calcCircuit, pointExpectations } from '../elec/calc'
import { rectPoly, v } from '../geom/geom'
import {
  addAsset,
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
} from './ops'
import { addGang, setLightGroup } from './lighting'
import type { ID, Placed, Project } from './types'

const N = Math.PI / 2 // faces +y (item on a wall along the top of a room)
const S = -Math.PI / 2
const E = 0
const W = Math.PI

function shiftDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export function buildDemo(): Project {
  const p = newProject('Example — 14 Orchard Close')
  p.ref = 'J-1042'
  p.client = { name: 'Mr & Mrs A. Sample', address: '14 Orchard Close, Westbury', postcode: 'BA13 4XX', phone: '', email: '' }
  p.siteAddress = '14 Orchard Close, Westbury'
  p.sitePostcode = 'BA13 4XX'
  p.occupier = 'Owner-occupier'
  p.supply.dno = 'Local DNO'
  p.notes = 'Example project. Explore it, then create your own from the home screen.'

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
  room(g.id, 0, 7, 9, 11, 'outdoor', 'Garden')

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
  addStair(p, house.id, g.id, { x: 4.975, y: 1.0, angle: Math.PI / 2, going: 0.2, width: 0.85 })

  door(g.id, 5.4, 0, 0, 0.9)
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
  addRoom(p, garage.id, gg.id, rectPoly(v(0, 6), v(3.6, 10)), 'outdoor', 'Driveway')
  addOpening(p, garage.id, gg.id, { kind: 'gap', x: 1.8, y: 6, angle: 0, width: 2.4, height: 2.1, sill: 0 })
  addOpening(p, garage.id, gg.id, { kind: 'door', x: 0, y: 1.2, angle: N, width: 0.84, height: 2.0, sill: 0 })

  const at = (b: ID, l: ID, x: number, y: number, h: number, angle: number): Placed => ({ buildingId: b, levelId: l, x, y, h, angle })
  const G = (x: number, y: number, h: number, a: number) => at(house.id, g.id, x, y, h, a)
  const F = (x: number, y: number, h: number, a: number) => at(house.id, f.id, x, y, h, a)
  const GA = (x: number, y: number, h: number, a: number) => at(garage.id, gg.id, x, y, h, a)

  // ── Distribution ──
  const cu = addBoard(p, G(7.2, 4, 1.6, N), { name: 'Consumer unit', ways: 14, make: 'Split-load, all RCBO', mainRating: 100 })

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
  lt2('switch-2way', G(4.5, 0.6, 1.2, E), 'Stairs switch')

  const cooker = addCircuit(p, cu.id, 'cooker', { name: 'Cooker' })
  addPoint(p, 'cooker-switch', G(3.5, 4, 1.2, N), cooker.id, undefined, { label: 'Cooker control unit' })
  addPoint(p, 'cooker-outlet', G(4.1, 4, 0.5, N), cooker.id, undefined, { label: 'Cooker outlet' })

  const shower = addCircuit(p, cu.id, 'shower', { name: 'Electric shower', ib: 39.1 })
  const iso = addPoint(p, 'isolator', F(5.9, 4.2, 2.0, N), undefined, undefined, { label: '45 A shower isolator' })
  iso.circuitId = shower.id
  connect(p, shower.id, { t: 'b', id: cu.id }, { t: 'p', id: iso.id }, 'feed')
  addPoint(p, 'shower', F(6.3, 6.3, 1.8, W), shower.id, undefined, { label: 'Electric shower 9.0 kW' })

  const smoke = addCircuit(p, cu.id, 'smoke', { name: 'Smoke & heat alarms' })
  addPoint(p, 'smoke', G(5.4, 0.5, 2.4, 0), smoke.id, undefined, { label: 'Hall smoke alarm' })
  addPoint(p, 'heat', G(3.2, 6.4, 2.4, 0), smoke.id, undefined, { label: 'Kitchen heat alarm' })
  addPoint(p, 'smoke', F(5.4, 1.2, 2.4, 0), smoke.id, undefined, { label: 'Landing smoke alarm' })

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

  const gs = addCircuit(p, gcu.id, 'radial20', { name: 'Garage sockets' })
  const gs1 = addPoint(p, 'socket2', GA(0, 4.2, 1.1, E), gs.id, undefined, { label: 'Garage socket 1' })
  const gs2 = addPoint(p, 'socket2', GA(3.6, 3.0, 1.1, W), gs.id, undefined, { label: 'Garage socket 2' })
  const gs3 = addPoint(p, 'socket2', GA(2.6, 0, 1.1, N), gs.id, undefined, { label: 'Workbench socket' })
  const gl = addCircuit(p, gcu.id, 'lights', { name: 'Garage lights', method: 'C' })
  addPoint(p, 'batten', GA(1.8, 1.6, 2.4, 0), gl.id, undefined, { label: 'Garage batten 1' })
  addPoint(p, 'batten', GA(1.8, 4.4, 2.4, 0), gl.id, undefined, { label: 'Garage batten 2' })
  addPoint(p, 'switch1', GA(0, 1.85, 1.2, E), gl.id, undefined, { label: 'Garage light switch' })
  addPoint(p, 'floodlight', GA(1.8, 6, 2.5, N), gl.id, undefined, { label: 'Driveway floodlight' })
  const ev = addCircuit(p, gcu.id, 'ev', { name: 'EV charge point', cable: 'te', csa: 6, cpc: 2.5, method: 'C', rcdType: 'B' })
  addPoint(p, 'ev', GA(3.6, 5.4, 1.2, E), ev.id, undefined, { label: 'EV charge point 7.4 kW' })

  // ── Assets ──
  addAsset(p, G(8.95, 6.3, 1.4, W), 'Gas combi boiler', 'hvac', { make: 'Example Heating', model: 'Combi 30', serial: 'CB30-221904', installed: '2021-03-12', lastService: shiftDate(-340), nextDue: shiftDate(25), w: 0.45, d: 0.35, ht: 0.75, circuitId: ring1.id })
  addAsset(p, G(8.6, 6.7, 0, 0), 'Washing machine', 'appliance', {
    make: 'Example', model: 'WM-8kg', serial: 'WM8-55102', w: 0.6, d: 0.6, ht: 0.85, lastService: shiftDate(-200), nextDue: shiftDate(165),
    pat: [{ date: shiftDate(-200), cls: 'I', visual: true, earthOhm: 0.08, irMOhm: 199, result: 'pass', by: 'KR', note: '' }],
  })
  addAsset(p, G(5.4, 0.5, 2.35, 0), 'Smoke & heat alarm system (Grade D1, LD2)', 'fire', { make: 'Example', model: 'Mains interlinked ×3', installed: '2021-03-10', lastService: shiftDate(-30), nextDue: shiftDate(335), w: 0.14, d: 0.14, ht: 0.05, circuitId: smoke.id })
  addAsset(p, GA(3.75, 5.4, 1.2, E), 'EV charge point', 'ev', { make: 'Example EV', model: '7.4 kW tethered', serial: 'EV74-009812', installed: '2023-06-01', lastService: shiftDate(-400), nextDue: shiftDate(-35), condition: 'fair', w: 0.25, d: 0.15, ht: 0.4, circuitId: ev.id })
  addAsset(p, GA(1.2, 0.2, 0, 0), 'Air compressor', 'plant', { make: 'Example', model: '50 L 2.2 kW', serial: 'AC50-7731', w: 0.8, d: 0.4, ht: 0.7, lastService: shiftDate(-90), nextDue: shiftDate(275), circuitId: gs.id })

  // ── Observations ──
  addObservation(p, { code: 'C2', text: 'Socket-outlet faceplate cracked, live parts accessible.', where: 'Bedroom 2, socket 2', buildingId: house.id, levelId: f.id, x: 2.0, y: 6.9, h: 0.45, circuitId: ring2.id })
  addObservation(p, { code: 'C3', text: 'No surge protective device fitted at garage consumer unit.', where: 'Garage CU', buildingId: garage.id, levelId: gg.id, x: 0.1, y: 2.6, h: 1.5, circuitId: sub.id })
  addObservation(p, { code: 'FI', text: 'Readings at workbench socket higher than expected — further investigation of terminations advised.', where: 'Garage, workbench socket', buildingId: garage.id, levelId: gg.id, x: 2.6, y: 0.1, h: 1.1, circuitId: gs.id })

  // ── Test results: values close to the model, with one deliberate fault ──
  const wobble = [0.0, 0.01, -0.01, 0.02, 0.0, -0.02, 0.01]
  let wi = 0
  const r2 = (n: number) => Math.round(n * 100) / 100
  for (const c of p.circuits) {
    const res = calcCircuit(p, c)
    const exp = pointExpectations(p, res)
    let maxR = 0
    for (const pt of p.points) {
      if (pt.circuitId !== c.id) continue
      const e = exp.get(`p:${pt.id}`)
      if (!e || !e.connected) continue
      let m = e.r1r2 + wobble[wi++ % wobble.length]
      if (pt.id === gs3.id) m += 0.62 // loose termination between socket 2 and the workbench socket
      m = Math.max(0.01, r2(m))
      pt.test = { r1r2: m, zs: r2(res.zdb + m + 0.02), polarity: true }
      if (res.ring && e.ringLN !== undefined) {
        pt.test.ringLN = r2(e.ringLN + 0.01)
        pt.test.ringLE = r2((e.ringLE ?? 0) + 0.01)
      }
      maxR = Math.max(maxR, m)
    }
    c.test = {
      r1r2: maxR || undefined,
      irLL: 199,
      irLE: 199,
      irVolts: 500,
      polarity: true,
      zs: maxR ? r2(res.zdb + maxR + 0.02) : undefined,
      rcdMs: c.rcd ? 24 + (wi % 9) : undefined,
      rcdButton: c.rcd ? true : undefined,
      date: today(),
    }
    if (res.ring) {
      c.test.r1 = r2(res.ring.r1 + 0.01)
      c.test.rn = r2(res.ring.rn + 0.02)
      c.test.r2 = r2(res.ring.r2 + 0.02)
    }
  }
  void gs1
  void gs2
  return p
}
