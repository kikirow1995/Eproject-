// Ready-drawn working diagrams, and one made from a lighting circuit in the building.
// Each is laid out on a grid with a joint wherever wires meet, so every wire is a straight run.

import { pointKind } from '../model/catalog'
import { isLamp, worked } from '../model/lighting'
import type { Project } from '../model/types'
import { uid } from '../model/ops'
import { roomForItem } from '../geom/geom'
import { pointExpectations, resultFor } from '../elec/calc'
import { findLevel } from '../elec/routes'
import type { Part, PartKind, Schematic, Wire, WireColour } from './types'

/** A small drawing board: parts go down by grid square, wires by `part.terminal`. */
class Board {
  parts: Part[] = []
  wires: Wire[] = []
  private n = 0
  P(kind: PartKind, x: number, y: number, opts: Partial<Part> = {}): string {
    const id = `${kind}${++this.n}`
    this.parts.push({ id, kind, x, y, ...opts })
    return id
  }
  /** A joint. */
  J(x: number, y: number): string {
    return `${this.P('node', x, y)}.t`
  }
  W(a: string, b: string, colour?: WireColour, via?: [number, number][]) {
    const [pa, ta] = a.split('.')
    const [pb, tb] = b.split('.')
    this.wires.push({ id: `w${this.wires.length + 1}`, a: [pa, ta], b: [pb, tb], ...(colour ? { colour } : {}), ...(via?.length ? { via: via.map(([x, y]) => ({ x, y })) } : {}) })
  }
  /** One wire after another through a run of terminals. */
  run(colour: WireColour | undefined, ...refs: string[]) {
    for (let i = 1; i < refs.length; i++) this.W(refs[i - 1], refs[i], colour)
  }
  done(name: string, notes: string, circuitId?: string): Schematic {
    return { id: uid(), name, parts: this.parts, wires: this.wires, notes, created: new Date().toISOString(), ...(circuitId ? { circuitId } : {}) }
  }
}

export interface Template {
  id: string
  name: string
  group: 'Lighting' | 'Control' | 'Heating'
  what: string
  build: () => Schematic
}

function oneWay(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 3)
  const m = b.P('mcb', 4, 2, { rating: 6 })
  const sw = b.P('sw1', 8, 2, { label: 'Switch' })
  const l = b.P('lamp', 12, 2, { label: 'Light' })
  b.run('brown', `${s}.L`, `${m}.in`)
  b.run('brown', `${m}.out`, `${sw}.c`)
  b.run('brown', `${sw}.l1`, `${l}.l`)
  b.W(`${l}.n`, `${s}.N`, 'blue', [
    [14, 2],
    [14, 4],
  ])
  return b.done('One-way lighting', 'The switch breaks the line to the light. Tap the switch.')
}

function twoWay(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 4)
  const m = b.P('mcb', 4, 3, { rating: 6 })
  const a = b.P('sw2', 8, 3, { label: 'Bottom of stairs' })
  const c = b.P('sw2', 14, 3, { rot: 2, label: 'Top of stairs' })
  const l = b.P('lamp', 18, 3, { label: 'Landing light' })
  b.run('brown', `${s}.L`, `${m}.in`)
  b.run('brown', `${m}.out`, `${a}.c`)
  b.W(`${a}.l1`, `${c}.l2`, 'black')
  b.W(`${a}.l2`, `${c}.l1`, 'grey')
  b.run('brown', `${c}.c`, `${l}.l`)
  b.W(`${l}.n`, `${s}.N`, 'blue', [
    [20, 3],
    [20, 6],
    [2, 6],
  ])
  return b.done('Two-way lighting', 'Two switched lives run between the switches. Either switch changes the light over, wherever the other one is.')
}

function intermediate(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 4)
  const m = b.P('mcb', 4, 3, { rating: 6 })
  const a = b.P('sw2', 8, 3, { label: 'Hall' })
  const i = b.P('swi', 12, 3, { label: 'Half landing' })
  const c = b.P('sw2', 16, 3, { rot: 2, label: 'Landing' })
  const l = b.P('lamp', 20, 3, { label: 'Stair light' })
  b.run('brown', `${s}.L`, `${m}.in`)
  b.run('brown', `${m}.out`, `${a}.c`)
  b.W(`${a}.l1`, `${i}.a1`, 'black')
  b.W(`${a}.l2`, `${i}.a2`, 'grey')
  b.W(`${i}.b1`, `${c}.l2`, 'black')
  b.W(`${i}.b2`, `${c}.l1`, 'grey')
  b.run('brown', `${c}.c`, `${l}.l`)
  b.W(`${l}.n`, `${s}.N`, 'blue', [
    [22, 3],
    [22, 6],
    [2, 6],
  ])
  return b.done('Two-way and intermediate', 'A light worked from three places: a two-way switch at each end and an intermediate between them, which swaps the two switched lives over.')
}

function loopIn(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 2)
  const m = b.P('mcb', 4, 1, { rating: 6 })
  const rooms = ['Kitchen', 'Hall', 'Lounge']
  let line = `${m}.out`
  let neutral = ''
  b.run('brown', `${s}.L`, `${m}.in`)
  rooms.forEach((name, i) => {
    const x = 7 + i * 6
    const top = b.J(x, 1)
    b.W(line, top, 'brown')
    line = top
    const sw = b.P('sw1', x, 3, { rot: 1, label: `${name} switch` })
    const l = b.P('lamp', x, 6, { rot: 1, label: `${name} light` })
    b.W(top, `${sw}.c`, 'brown')
    b.W(`${sw}.l1`, `${l}.l`, 'brown')
    const bottom = b.J(x, 8)
    b.W(`${l}.n`, bottom, 'blue')
    if (neutral) b.W(neutral, bottom, 'blue')
    else b.W(`${s}.N`, bottom, 'blue', [[2, 8]])
    neutral = bottom
  })
  return b.done('Lighting circuit, three rooms', 'The line and the neutral loop on from one light to the next. Each switch works only its own light, and the breaker takes them all out.')
}

function starter(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 2)
  const m = b.P('mcb', 4, 1, { rating: 16, label: '16 A' })
  b.run('brown', `${s}.L`, `${m}.in`)
  const a = b.J(8, 1)
  b.W(`${m}.out`, a, 'brown')
  // the control rung
  const es = b.P('estop', 8, 3, { rot: 1, label: 'Emergency stop' })
  const stop = b.P('pbnc', 8, 6, { rot: 1, label: 'Stop' })
  const j1 = b.J(8, 8)
  const start = b.P('pb', 8, 10, { rot: 1, label: 'Start' })
  const j2 = b.J(8, 12)
  const k = b.P('coil', 8, 14, { rot: 1, ref: 'K1', label: 'Contactor coil' })
  const n1 = b.J(8, 16)
  b.run('red', a, `${es}.a`)
  b.run('red', `${es}.b`, `${stop}.a`)
  b.run('red', `${stop}.b`, j1, `${start}.a`)
  b.run('red', `${start}.b`, j2, `${k}.a1`)
  b.W(`${k}.a2`, n1, 'blue')
  // the hold-in contact round the start button
  const hold = b.P('cno', 11, 10, { rot: 1, ref: 'K1', label: 'K1 hold-in' })
  b.W(j1, `${hold}.a`, 'red', [[11, 8]])
  b.W(`${hold}.b`, j2, 'red', [[11, 12]])
  // the motor, through the contactor
  const c = b.J(15, 1)
  b.W(a, c, 'brown')
  const main = b.P('cno', 15, 5, { rot: 1, ref: 'K1', label: 'K1 main' })
  const motor = b.P('load', 15, 10, { rot: 1, label: 'Motor', watts: 1500, icon: 'motor' })
  const n2 = b.J(15, 16)
  b.W(c, `${main}.a`, 'brown')
  b.W(`${main}.b`, `${motor}.l`, 'brown')
  b.W(`${motor}.n`, n2, 'blue')
  // a lamp to say it is running
  const d = b.J(21, 1)
  b.W(c, d, 'brown')
  const aux = b.P('cno', 21, 5, { rot: 1, ref: 'K1', label: 'K1 auxiliary' })
  const run = b.P('lamp', 21, 10, { rot: 1, label: 'Running', watts: 5 })
  const n3 = b.J(21, 16)
  b.W(d, `${aux}.a`, 'brown')
  b.W(`${aux}.b`, `${run}.l`, 'brown')
  b.W(`${run}.n`, n3, 'blue')
  b.W(`${s}.N`, n1, 'blue', [[2, 16]])
  b.run('blue', n1, n2, n3)
  return b.done(
    'Contactor with start, stop and emergency stop',
    'Press Start: the coil pulls in and its own contact holds it in when the button is let go. Stop, or the emergency stop, breaks the coil circuit and it drops out — and it will not restart by itself.',
  )
}

function carPark(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 2)
  const m = b.P('mcb', 4, 1, { rating: 10, label: '10 A' })
  b.run('brown', `${s}.L`, `${m}.in`)
  const a = b.J(6, 1)
  b.W(`${m}.out`, a, 'brown')
  const jl = b.J(6, 3)
  b.W(a, jl, 'brown')
  const hand = b.P('sw1', 9, 3, { label: 'Manual on' })
  const clock = b.P('timer', 8, 6, { label: 'Time clock', on: true })
  const cell = b.P('photo', 12, 6, { label: 'Photocell' })
  const jc = b.J(14, 6)
  const k = b.P('coil', 16, 6, { ref: 'K1', label: 'Contactor coil' })
  b.W(jl, `${hand}.c`, 'red')
  b.W(`${hand}.l1`, jc, 'red', [[14, 3]])
  b.W(jl, `${clock}.l`, 'red', [[6, 6]])
  b.W(`${clock}.out`, `${cell}.l`, 'red')
  b.run('red', `${cell}.out`, jc, `${k}.a1`)
  const n1 = b.J(8, 10)
  const n2 = b.J(12, 10)
  const n3 = b.J(18, 10)
  b.W(`${clock}.n`, n1, 'blue')
  b.W(`${cell}.n`, n2, 'blue')
  b.W(`${k}.a2`, n3, 'blue', [[18, 6]])
  // the lighting, through the contactor
  const c = b.J(22, 1)
  b.W(a, c, 'brown')
  const main = b.P('cno', 22, 4, { rot: 1, ref: 'K1', label: 'K1' })
  b.W(c, `${main}.a`, 'brown')
  let feed = b.J(22, 6)
  b.W(`${main}.b`, feed, 'brown')
  let neutral = n3
  ;[22, 25, 28].forEach((x, i) => {
    if (i) {
      const next = b.J(x, 6)
      b.W(feed, next, 'brown')
      feed = next
    }
    const l = b.P('lamp', x, 8, { rot: 1, label: `Column ${i + 1}`, watts: 70 })
    const n = b.J(x, 10)
    b.W(feed, `${l}.l`, 'brown')
    b.W(`${l}.n`, n, 'blue')
    b.W(neutral, n, 'blue')
    neutral = n
  })
  b.W(`${s}.N`, n1, 'blue', [[2, 10]])
  b.run('blue', n1, n2, n3)
  return b.done(
    'Outside lighting: time clock, photocell and contactor',
    'The lights come on only when the clock is in an "on" period and it is dark. The manual switch brings them on at any time. The contactor carries the lighting load so the controls do not have to.',
  )
}

function pirLight(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 2)
  const m = b.P('mcb', 4, 1, { rating: 6 })
  b.run('brown', `${s}.L`, `${m}.in`)
  const jl = b.J(6, 3)
  b.W(`${m}.out`, jl, 'brown', [[6, 1]])
  const over = b.P('sw1', 9, 3, { label: 'Override' })
  const pir = b.P('pir', 9, 6, { label: 'PIR', hold: 8 })
  const jo = b.J(12, 6)
  const l = b.P('lamp', 15, 6, { label: 'Floodlight', watts: 30 })
  b.W(jl, `${over}.c`, 'brown')
  b.W(`${over}.l1`, jo, 'brown', [[12, 3]])
  b.W(jl, `${pir}.l`, 'brown', [[6, 6]])
  b.run('brown', `${pir}.out`, jo, `${l}.l`)
  const n1 = b.J(9, 9)
  const n2 = b.J(17, 9)
  b.W(`${pir}.n`, n1, 'blue')
  b.W(`${l}.n`, n2, 'blue', [[17, 6]])
  b.W(`${s}.N`, n1, 'blue', [[2, 9]])
  b.W(n1, n2, 'blue')
  return b.done('PIR floodlight with override', 'Tap the PIR to walk past it: the light comes on and holds for its set time. The override switch keeps it on. The detector needs a neutral of its own to work.')
}

function fan(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 2)
  const m = b.P('mcb', 4, 1, { rating: 6 })
  b.run('brown', `${s}.L`, `${m}.in`)
  const a = b.J(6, 1)
  const c = b.J(10, 1)
  b.run('brown', `${m}.out`, a, c)
  const sw = b.P('sw1', 6, 3, { rot: 1, label: 'Light switch' })
  const sl = b.J(6, 5)
  const l = b.P('lamp', 6, 7, { rot: 1, label: 'Bathroom light' })
  const t = b.P('runon', 11, 4, { label: 'Fan timer', hold: 10 })
  const f = b.P('load', 15, 4, { label: 'Extractor fan', watts: 20, icon: 'fan' })
  b.W(a, `${sw}.c`, 'brown')
  b.run('brown', `${sw}.l1`, sl, `${l}.l`)
  b.W(c, `${t}.l`, 'brown')
  b.W(sl, `${t}.sl`, 'black')
  b.W(`${t}.out`, `${f}.l`, 'brown')
  const n1 = b.J(6, 11)
  const n2 = b.J(11, 11)
  const n3 = b.J(17, 11)
  b.W(`${l}.n`, n1, 'blue')
  b.W(`${t}.n`, n2, 'blue')
  b.W(`${f}.n`, n3, 'blue', [[17, 4]])
  b.W(`${s}.N`, n1, 'blue', [[2, 11]])
  b.run('blue', n1, n2, n3)
  return b.done(
    'Bathroom fan with run-on',
    'The fan has a permanent line and a switched line from the light. It runs with the light and carries on for a while after the light goes off — which is why it needs a three-pole isolator.',
  )
}

function sPlan(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 2)
  const m = b.P('mcb', 4, 1, { rating: 3, label: '3 A fuse' })
  b.run('brown', `${s}.L`, `${m}.in`)
  const la = b.J(6, 1)
  const lb = b.J(22, 1)
  b.run('brown', `${m}.out`, la, lb)
  const j1 = b.J(6, 4)
  const j2 = b.J(6, 10)
  b.run('brown', la, j1, j2)
  // hot water
  const thw = b.P('timer', 8, 4, { label: 'Hot water on', on: true })
  const cyl = b.P('stat', 12, 4, { label: 'Cylinder stat' })
  const vhw = b.P('valve', 17, 5, { label: 'Hot water valve' })
  b.W(j1, `${thw}.l`, 'brown')
  b.W(`${thw}.out`, `${cyl}.a`, 'red')
  b.W(`${cyl}.b`, `${vhw}.m`, 'brown')
  // heating
  const tch = b.P('timer', 10, 10, { label: 'Heating on', on: true })
  const room = b.P('stat', 14, 10, { label: 'Room stat' })
  const vch = b.P('valve', 19, 11, { label: 'Heating valve' })
  b.W(j2, `${tch}.l`, 'brown')
  b.W(`${tch}.out`, `${room}.a`, 'red')
  b.W(`${room}.b`, `${vch}.m`, 'brown')
  // a permanent line to each valve's end switch
  const p1 = b.J(22, 4)
  const p2 = b.J(22, 10)
  b.run('grey', lb, p1, p2)
  b.W(p1, `${vhw}.c`, 'grey')
  b.W(p2, `${vch}.c`, 'grey')
  // either end switch fires the boiler and the pump
  const o1 = b.J(24, 6)
  const o2 = b.J(24, 12)
  b.W(`${vhw}.no`, o1, 'orange')
  b.W(`${vch}.no`, o2, 'orange')
  b.W(o1, o2, 'orange')
  const boiler = b.P('load', 27, 12, { label: 'Boiler', watts: 120, icon: 'boiler' })
  const pump = b.P('load', 27, 15, { label: 'Pump', watts: 60, icon: 'pump' })
  b.W(o2, `${boiler}.l`, 'orange')
  b.W(o2, `${pump}.l`, 'orange', [[24, 15]])
  // neutrals
  const nb = b.J(29, 12)
  const np = b.J(29, 15)
  const n1 = b.J(8, 18)
  const n2 = b.J(10, 18)
  const n3 = b.J(16, 18)
  const n4 = b.J(18, 18)
  const nr = b.J(29, 18)
  b.W(`${boiler}.n`, nb, 'blue')
  b.W(`${pump}.n`, np, 'blue')
  b.run('blue', nb, np, nr)
  b.W(`${thw}.n`, n1, 'blue')
  b.W(`${tch}.n`, n2, 'blue')
  b.W(`${vhw}.n`, n3, 'blue')
  b.W(`${vch}.n`, n4, 'blue')
  b.W(`${s}.N`, n1, 'blue', [[2, 18]])
  b.run('blue', n1, n2, n3, n4, nr)
  return b.done(
    'Heating controls: two zone valves (S-plan)',
    'Turn a thermostat up: with its channel of the programmer on, its valve motor opens the valve, and when it is open the end switch passes the permanent line to the boiler and pump. Either zone fires the boiler on its own.',
  )
}

function series(): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 4)
  const m = b.P('mcb', 4, 3, { rating: 6 })
  const sw = b.P('sw1', 8, 3, { label: 'Switch' })
  const l1 = b.P('lamp', 12, 3, { label: 'Lamp A', watts: 10 })
  const l2 = b.P('lamp', 16, 3, { label: 'Lamp B', watts: 10 })
  b.run('brown', `${s}.L`, `${m}.in`)
  b.run('brown', `${m}.out`, `${sw}.c`)
  b.run('brown', `${sw}.l1`, `${l1}.l`)
  b.W(`${l1}.n`, `${l2}.l`, 'black')
  b.W(`${l2}.n`, `${s}.N`, 'blue', [
    [18, 3],
    [18, 6],
    [2, 6],
  ])
  return b.done('A common fault: lamps wired in series', 'Two lamps with only one neutral between them share the voltage and both glow dimly. Each lamp needs a line on one side and a neutral on the other.')
}

export const TEMPLATES: Template[] = [
  { id: 'one-way', name: 'One-way lighting', group: 'Lighting', what: 'A switch and a light', build: oneWay },
  { id: 'two-way', name: 'Two-way lighting', group: 'Lighting', what: 'One light from two places', build: twoWay },
  { id: 'intermediate', name: 'Two-way and intermediate', group: 'Lighting', what: 'One light from three places', build: intermediate },
  { id: 'loop-in', name: 'Lighting circuit, three rooms', group: 'Lighting', what: 'Line and neutral looped through', build: loopIn },
  { id: 'series', name: 'Lamps in series (a fault)', group: 'Lighting', what: 'Why both glow dimly', build: series },
  { id: 'pir', name: 'PIR floodlight with override', group: 'Lighting', what: 'Detector, hold time and a manual switch', build: pirLight },
  { id: 'fan', name: 'Bathroom fan with run-on', group: 'Lighting', what: 'Permanent and switched line', build: fan },
  { id: 'starter', name: 'Contactor: start, stop, emergency stop', group: 'Control', what: 'A latching control circuit', build: starter },
  { id: 'car-park', name: 'Time clock, photocell and contactor', group: 'Control', what: 'Outside lighting on a contactor', build: carPark },
  { id: 's-plan', name: 'Heating: two zone valves (S-plan)', group: 'Heating', what: 'Programmer, stats, valves, boiler', build: sPlan },
]

/** A bare board to draw on: a supply and a breaker. */
export function blank(name = 'New diagram'): Schematic {
  const b = new Board()
  const s = b.P('supply', 1, 3)
  const m = b.P('mcb', 4, 2, { rating: 6 })
  b.run('brown', `${s}.L`, `${m}.in`)
  return b.done(name, '')
}

/** Some lights or fans, and the switches that work them. */
interface LightSet {
  switches: string[]
  lights: string[]
  fanOnly?: boolean
  dead?: boolean
}

/** Every set of lights and fans on a circuit, one with no switch counted by itself. With none there is nothing to draw. */
export function lightSets(p: Project, circuitId: string): LightSet[] {
  const pts = new Map(p.points.map((x) => [x.id, x]))
  const groups = p.switching.filter((g) => worked(g).some((id) => pts.get(id)?.circuitId === circuitId))
  const grouped = new Set(groups.flatMap(worked))
  const loose = p.points.filter((x) => x.circuitId === circuitId && isLamp(x.kind) && !grouped.has(x.id))
  return [...groups.map((g) => ({ switches: g.switches.filter((id) => pts.has(id)), lights: worked(g).filter((id) => pts.has(id)), fanOnly: !g.lights.length })), ...loose.map((x) => ({ switches: [], lights: [x.id] }))].filter((r) => r.lights.length)
}

/**
 * A lighting circuit of the building, drawn so that it can be switched: each set of lights with the
 * switches that work it — one-way, two-way, with intermediates, or a detector — fed from the circuit's own
 * breaker. It follows the cables there are: lights that nothing reaches yet are drawn with no feed, and stay dark.
 * Sets are stacked `perColumn` high and then start a new column, so a big circuit still fits a wide screen.
 */
export function fromLighting(p: Project, circuitId: string, perColumn = 4): Schematic | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return undefined
  const b = new Board()
  const s = b.P('supply', 1, 2)
  const m = b.P('mcb', 4, 1, { rating: c.ocpd.rating, label: `${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} A` })
  b.run('brown', `${s}.L`, `${m}.in`)
  const pts = new Map(p.points.map((x) => [x.id, x]))
  const roomOf = (id: string) => {
    const pt = pts.get(id)
    if (!pt) return ''
    const loc = findLevel(p, pt.buildingId, pt.levelId)
    return roomForItem(loc?.l, pt)?.name ?? loc?.l.name ?? ''
  }
  /** What it is called: its own label, or the room it is in and what it is. */
  const name = (id: string) => {
    const pt = pts.get(id)
    if (!pt) return ''
    if (pt.label) return pt.label
    const room = roomOf(id)
    const kind = pointKind(pt.kind).label
    return room ? `${room} ${kind.toLowerCase()}` : kind
  }
  const exp = pointExpectations(p, resultFor(p, c))
  // with no cables at all there is nothing to follow, and it is drawn as it is meant to be
  const cabled = [...exp.values()].some((e) => e.connected)
  const reached = (id: string) => !cabled || !!exp.get(`p:${id}`)?.connected
  const wired = (r: { switches: string[] }, id: string) => reached(id) && (!r.switches.length || r.switches.some(reached))
  const all: LightSet[] = lightSets(p, circuitId)
  if (!all.length) return undefined
  const dark: string[] = []
  const rows = all.map((r) => {
    const live = r.lights.filter((id) => wired(r, id))
    dark.push(...r.lights.filter((id) => !live.includes(id)).map(name))
    return live.length ? { ...r, lights: live } : { ...r, dead: true }
  })

  /** A movement detector on its own: it wants a neutral, and lets go by itself. */
  const detector = (r: (typeof rows)[number]) => r.switches.length === 1 && pts.get(r.switches[0])?.kind === 'pir'
  const per = Math.max(1, Math.min(perColumn, rows.length))
  const columns: (typeof rows)[] = []
  for (let i = 0; i < rows.length; i += per) columns.push(rows.slice(i, i + per))
  // a row with two-way switching stands taller than a plain one
  const pitch = (r: (typeof rows)[number]) => (r.switches.length > 1 || detector(r) ? 5 : 4)
  const bottom = 2 + Math.max(...columns.map((col) => col.reduce((sum, r) => sum + pitch(r), 0)))
  let bus = `${m}.out`
  let x0 = 7
  let foot = ''
  columns.forEach((col) => {
    const widest = Math.max(1, ...col.map((r) => r.switches.length))
    const lampX = x0 + 3 + widest * 4 + 1
    const railX = lampX + 3
    const top = b.J(x0, 1)
    b.W(bus, top, 'brown')
    bus = top
    let line = top
    let neutral = ''
    let band = 2
    col.forEach((r) => {
      const y = band + 2
      band += pitch(r)
      let feed = r.dead ? '' : b.J(x0, y)
      if (feed) {
        b.W(line, feed, 'brown')
        line = feed
      }
      let needs = ''
      const n = r.switches.length
      r.switches.forEach((id, k) => {
        const x = x0 + 3 + k * 4
        const label = name(id)
        if (n === 1 && detector(r)) {
          const sw = b.P('pir', x, y, { label, hold: 10 })
          if (feed) b.W(feed, `${sw}.l`, 'brown')
          feed = `${sw}.out`
          needs = `${sw}.n`
        } else if (n === 1) {
          const sw = b.P('sw1', x, y, { label })
          if (feed) b.W(feed, `${sw}.c`, 'brown')
          feed = `${sw}.l1`
        } else if (k === 0) {
          const sw = b.P('sw2', x, y, { label })
          if (feed) b.W(feed, `${sw}.c`, 'brown')
          feed = sw
        } else if (k === n - 1) {
          const sw = b.P('sw2', x, y, { rot: 2, label })
          const prev = b.parts.find((q) => q.id === feed)!
          b.W(`${feed}.${prev.kind === 'sw2' ? 'l1' : 'b1'}`, `${sw}.l2`, 'black')
          b.W(`${feed}.${prev.kind === 'sw2' ? 'l2' : 'b2'}`, `${sw}.l1`, 'grey')
          feed = `${sw}.c`
        } else {
          const sw = b.P('swi', x, y, { label })
          const prev = b.parts.find((q) => q.id === feed)!
          b.W(`${feed}.${prev.kind === 'sw2' ? 'l1' : 'b1'}`, `${sw}.a1`, 'black')
          b.W(`${feed}.${prev.kind === 'sw2' ? 'l2' : 'b2'}`, `${sw}.a2`, 'grey')
          feed = sw
        }
      })
      const fans = r.lights.filter((id) => r.fanOnly || pts.get(id)?.kind === 'extractor' || pts.get(id)?.kind === 'ceiling-fan')
      const lamps = r.lights.filter((id) => !fans.includes(id))
      const room = roomOf(r.lights[0])
      const count = [lamps.length > 1 ? `${lamps.length} lights` : '', fans.length && lamps.length ? (fans.length === 1 ? 'fan' : `${fans.length} fans`) : fans.length > 1 ? `${fans.length} fans` : ''].filter(Boolean).join(' and ')
      // one of them is called by its own name; several by the room and how many there are
      const label = `${r.lights.length === 1 ? name(r.lights[0]) : `${room || 'Lights'} · ${count}`}${r.dead ? ' (not wired yet)' : ''}`
      const watts = Math.max(5, lamps.reduce((sum, id) => sum + (pointKind(pts.get(id)!.kind).watts ?? 10), 0) + fans.length * 20)
      const l = lamps.length ? b.P('lamp', lampX, y, { label, watts }) : b.P('load', lampX, y, { label, watts, icon: 'fan' })
      if (feed) b.W(feed, `${l}.l`, 'brown')
      const ret = b.J(railX, y)
      b.W(`${l}.n`, ret, 'blue')
      if (neutral) b.W(neutral, ret, 'blue')
      neutral = ret
      if (needs) {
        const own = b.J(railX, y + 2)
        b.W(ret, own, 'blue')
        b.W(needs, own, 'blue', [[x0 + 3, y + 2]])
        neutral = own
      }
    })
    // down to the neutral that runs back along the bottom
    const end = b.J(railX, bottom)
    b.W(neutral, end, 'blue')
    if (foot) b.W(foot, end, 'blue')
    else b.W(`${s}.N`, end, 'blue', [[2, bottom]])
    foot = end
    x0 = railX + 3
  })
  return b.done(`${c.name} — how it switches`, 'Made from the lighting circuit in the building: every set of lights with the switches that work it. Tap a switch to work it.' + (dark.length ? ` Not wired yet, so dark: ${dark.slice(0, 6).join(', ')}${dark.length > 6 ? ` and ${dark.length - 6} more` : ''}.` : ''), c.id)
}
