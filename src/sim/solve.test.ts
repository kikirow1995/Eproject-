import { describe, expect, it } from 'vitest'
import { PART_SPEC } from './parts'
import { freshState, operate, press, solve, voltsAt } from './solve'
import { TEMPLATES, blank } from './templates'
import type { Part, Schematic, SimResult, SimState } from './types'

const T = (id: string): Schematic => TEMPLATES.find((t) => t.id === id)!.build()
const by = (s: Schematic, label: string): Part => {
  const p = s.parts.find((x) => x.label === label)
  if (!p) throw new Error(`no part labelled ${label}`)
  return p
}
const start = (s: Schematic, now = 0): SimResult => solve(s, freshState(s), now)
const tap = (s: Schematic, r: SimResult, label: string, now = 0): SimResult => press(s, r.state, by(s, label).id, now)

describe('every ready-made diagram', () => {
  it('is wired to terminals that exist, comes to rest, and trips nothing', () => {
    for (const t of TEMPLATES) {
      const s = t.build()
      const ids = new Set(s.parts.map((p) => p.id))
      expect(new Set(s.parts.map((p) => p.id)).size, t.id).toBe(s.parts.length)
      for (const w of s.wires)
        for (const [part, term] of [w.a, w.b]) {
          expect(ids.has(part), `${t.id} ${w.id} ${part}`).toBe(true)
          const kind = s.parts.find((p) => p.id === part)!.kind
          expect(PART_SPEC[kind].terms.some((x) => x.id === term), `${t.id} ${w.id} ${part}.${term}`).toBe(true)
        }
      const r = start(s)
      expect(r.short, t.id).toBe(false)
      expect(r.chatter, t.id).toBe(false)
      expect(Object.keys(r.state.tripped), t.id).toEqual([])
    }
  })

  it('draws every wire as straight runs', () => {
    // a wire that is neither level nor upright would be drawn as a slant across other parts
    for (const t of TEMPLATES) {
      const s = t.build()
      for (const w of s.wires) {
        const at = ([part, term]: [string, string]) => {
          const p = s.parts.find((x) => x.id === part)!
          const tm = PART_SPEC[p.kind].terms.find((x) => x.id === term)!
          const r = p.rot ?? 0
          const [dx, dy] = r === 1 ? [-tm.y, tm.x] : r === 2 ? [-tm.x, -tm.y] : r === 3 ? [tm.y, -tm.x] : [tm.x, tm.y]
          return { x: p.x + dx, y: p.y + dy }
        }
        const pts = [at(w.a), ...(w.via ?? []), at(w.b)]
        for (let i = 1; i < pts.length; i++) expect(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y, `${t.id} ${w.id} ${JSON.stringify(pts)}`).toBe(true)
      }
    }
  })
})

describe('lighting', () => {
  it('one-way: the switch works the light', () => {
    const s = T('one-way')
    let r = start(s)
    const lamp = by(s, 'Light').id
    expect(r.on[lamp]).toBe(false)
    r = tap(s, r, 'Switch')
    expect(r.on[lamp]).toBe(true)
    expect(r.level[lamp]).toBeGreaterThan(0.98)
    expect(r.watts).toBeCloseTo(10, 0)
    r = tap(s, r, 'Switch')
    expect(r.on[lamp]).toBe(false)
  })

  it('two-way: either switch changes the light over, wherever the other is', () => {
    const s = T('two-way')
    const lamp = by(s, 'Landing light').id
    let r = start(s)
    expect(r.on[lamp]).toBe(false)
    r = tap(s, r, 'Bottom of stairs')
    expect(r.on[lamp]).toBe(true)
    r = tap(s, r, 'Top of stairs')
    expect(r.on[lamp]).toBe(false)
    r = tap(s, r, 'Bottom of stairs')
    expect(r.on[lamp]).toBe(true)
    r = tap(s, r, 'Top of stairs')
    expect(r.on[lamp]).toBe(false)
  })

  it('intermediate: any of the three switches changes the light over', () => {
    const s = T('intermediate')
    const lamp = by(s, 'Stair light').id
    let r = start(s)
    let want = false
    expect(r.on[lamp]).toBe(want)
    for (const sw of ['Half landing', 'Hall', 'Landing', 'Half landing', 'Landing', 'Hall', 'Half landing']) {
      r = tap(s, r, sw)
      want = !want
      expect(r.on[lamp], sw).toBe(want)
    }
  })

  it('three rooms: each switch works only its own light and the breaker takes them all out', () => {
    const s = T('loop-in')
    let r = start(s)
    r = tap(s, r, 'Hall switch')
    expect(r.on[by(s, 'Hall light').id]).toBe(true)
    expect(r.on[by(s, 'Kitchen light').id]).toBe(false)
    expect(r.on[by(s, 'Lounge light').id]).toBe(false)
    r = tap(s, r, 'Lounge switch')
    expect(r.watts).toBeCloseTo(20, 0)
    const mcb = s.parts.find((p) => p.kind === 'mcb')!
    r = press(s, r.state, mcb.id, 0)
    expect(r.on[by(s, 'Hall light').id]).toBe(false)
    expect(r.on[by(s, 'Lounge light').id]).toBe(false)
    expect(r.live.size).toBeLessThan(3)
  })

  it('lamps in series share the voltage and glow dimly', () => {
    const s = T('series')
    const r = tap(s, start(s), 'Switch')
    const a = r.level[by(s, 'Lamp A').id]
    expect(a).toBeGreaterThan(0.2)
    expect(a).toBeLessThan(0.3)
    expect(r.level[by(s, 'Lamp B').id]).toBeCloseTo(a, 3)
    // the joint between them sits at half the supply
    expect(voltsAt(r, by(s, 'Lamp A').id, 'n')).toBeCloseTo(115, 0)
  })

  it('a lamp with no neutral has a line on both sides of it', () => {
    const s = T('one-way')
    const lamp = by(s, 'Light')
    s.wires = s.wires.filter((w) => !(w.a[0] === lamp.id && w.a[1] === 'n'))
    const r = tap(s, start(s), 'Switch')
    expect(r.on[lamp.id]).toBe(false)
    expect(voltsAt(r, lamp.id, 'l')).toBeGreaterThan(225)
    expect(voltsAt(r, lamp.id, 'n')).toBeGreaterThan(200)
  })
})

describe('faults', () => {
  it('a dead short trips the breaker, and it can be reset once the short has gone', () => {
    const s = T('one-way')
    const lamp = by(s, 'Light')
    const sup = s.parts.find((p) => p.kind === 'supply')!
    const mcb = s.parts.find((p) => p.kind === 'mcb')!
    s.wires.push({ id: 'short', a: [lamp.id, 'l'], b: [sup.id, 'N'] })
    let r = start(s)
    expect(Object.keys(r.state.tripped)).toEqual([])
    r = tap(s, r, 'Switch')
    expect(r.state.tripped[mcb.id]).toBe(true)
    expect(r.short).toBe(false)
    expect(r.events.join(' ')).toMatch(/short circuit/)
    expect(r.live.size).toBe(1)
    // resetting onto the fault takes it straight out again
    r = press(s, r.state, mcb.id, 0)
    expect(r.state.tripped[mcb.id]).toBe(true)
    s.wires = s.wires.filter((w) => w.id !== 'short')
    r = press(s, r.state, mcb.id, 0)
    expect(r.state.tripped[mcb.id]).toBeUndefined()
    expect(r.on[lamp.id]).toBe(true)
  })

  it('a short with no breaker in its way is reported as such', () => {
    const s = blank()
    const sup = s.parts.find((p) => p.kind === 'supply')!
    s.wires.push({ id: 'short', a: [sup.id, 'L'], b: [sup.id, 'N'] })
    const r = start(s)
    expect(r.short).toBe(true)
  })

  it('the smaller of two breakers in line is the one that goes', () => {
    const s = T('one-way')
    const sw = by(s, 'Switch')
    const lamp = by(s, 'Light')
    const sup = s.parts.find((p) => p.kind === 'supply')!
    const big = s.parts.find((p) => p.kind === 'mcb')!
    big.rating = 32
    // a second, smaller breaker between the switch and the light
    s.parts.push({ id: 'small', kind: 'mcb', x: 10, y: 5, rating: 6 })
    s.wires = s.wires.filter((w) => !(w.a[0] === sw.id && w.b[0] === lamp.id))
    s.wires.push({ id: 'x1', a: [sw.id, 'l1'], b: ['small', 'in'] }, { id: 'x2', a: ['small', 'out'], b: [lamp.id, 'l'] }, { id: 'short', a: [lamp.id, 'l'], b: [sup.id, 'N'] })
    const r = tap(s, start(s), 'Switch')
    expect(r.state.tripped.small).toBe(true)
    expect(r.state.tripped[big.id]).toBeUndefined()
  })

  it('an overload trips after a while, not at once', () => {
    const s = T('one-way')
    const lamp = by(s, 'Light')
    const mcb = s.parts.find((p) => p.kind === 'mcb')!
    lamp.watts = 3000 // 13 A on a 6 A breaker
    let r = tap(s, start(s), 'Switch', 1000)
    expect(r.state.tripped[mcb.id]).toBeUndefined()
    expect(r.on[lamp.id]).toBe(true)
    expect(r.wake).toBeGreaterThan(1000)
    r = solve(s, r.state, r.wake!)
    expect(r.state.tripped[mcb.id]).toBe(true)
    expect(r.events.join(' ')).toMatch(/overload/)
    expect(r.on[lamp.id]).toBe(false)
  })

  it('an overload takes out the smaller of two breakers in line, and leaves the other in', () => {
    const s = T('one-way')
    const sw = by(s, 'Switch')
    const lamp = by(s, 'Light')
    lamp.watts = 4000 // 17 A: too much for a 6 A breaker and for a 10 A one
    const big = s.parts.find((p) => p.kind === 'mcb')!
    big.rating = 10
    s.parts.push({ id: 'small', kind: 'mcb', x: 10, y: 5, rating: 6 })
    s.wires = s.wires.filter((w) => !(w.a[0] === sw.id && w.b[0] === lamp.id))
    s.wires.push({ id: 'x1', a: [sw.id, 'l1'], b: ['small', 'in'] }, { id: 'x2', a: ['small', 'out'], b: [lamp.id, 'l'] })
    let r = tap(s, start(s), 'Switch', 1000)
    r = solve(s, r.state, r.wake!)
    expect(r.state.tripped.small).toBe(true)
    expect(r.state.tripped[big.id]).toBeUndefined()
    // and nothing more happens to the one left in
    expect(r.wake).toBeUndefined()
  })

  it('two breakers side by side, each with too much on it, both go', () => {
    const s = blank()
    const sup = s.parts.find((p) => p.kind === 'supply')!
    s.parts = [sup]
    s.wires = []
    for (const [n, rating] of [['a', 6], ['b', 10]] as const) {
      s.parts.push({ id: `m${n}`, kind: 'mcb', x: 5, y: 2, rating }, { id: `l${n}`, kind: 'load', x: 9, y: 2, watts: 4000 })
      s.wires.push({ id: `${n}1`, a: [sup.id, 'L'], b: [`m${n}`, 'in'] }, { id: `${n}2`, a: [`m${n}`, 'out'], b: [`l${n}`, 'l'] }, { id: `${n}3`, a: [`l${n}`, 'n'], b: [sup.id, 'N'] })
    }
    let r = start(s, 1000)
    r = solve(s, r.state, r.wake!)
    expect(r.state.tripped).toEqual({ ma: true, mb: true })
    expect(r.events).toHaveLength(2)
  })

  it('a relay fed through its own closed contact is reported as chattering', () => {
    const s = blank()
    const sup = s.parts.find((p) => p.kind === 'supply')!
    const mcb = s.parts.find((p) => p.kind === 'mcb')!
    s.parts.push({ id: 'nc', kind: 'cnc', x: 8, y: 2, ref: 'K1' }, { id: 'k', kind: 'coil', x: 12, y: 2, ref: 'K1' })
    s.wires.push({ id: 'a', a: [mcb.id, 'out'], b: ['nc', 'a'] }, { id: 'b', a: ['nc', 'b'], b: ['k', 'a1'] }, { id: 'c', a: ['k', 'a2'], b: [sup.id, 'N'] })
    const r = start(s)
    expect(r.chatter).toBe(true)
  })
})

describe('control circuits', () => {
  it('start latches the contactor in; stop and the emergency stop drop it out', () => {
    const s = T('starter')
    const motor = by(s, 'Motor').id
    const running = by(s, 'Running').id
    let r = start(s)
    expect(r.on[motor]).toBe(false)
    r = tap(s, r, 'Start')
    expect(r.on[motor]).toBe(true)
    expect(r.on[running]).toBe(true)
    // the button has been let go: it is the hold-in contact keeping the coil in
    expect(r.state.pos[by(s, 'Start').id]).toBeUndefined()
    r = tap(s, r, 'Stop')
    expect(r.on[motor]).toBe(false)
    r = tap(s, r, 'Start')
    expect(r.on[motor]).toBe(true)
    r = tap(s, r, 'Emergency stop')
    expect(r.on[motor]).toBe(false)
    // nothing restarts while the stop is latched in, and nothing restarts by itself when it is released
    r = tap(s, r, 'Start')
    expect(r.on[motor]).toBe(false)
    r = tap(s, r, 'Emergency stop')
    expect(r.on[motor]).toBe(false)
    r = tap(s, r, 'Start')
    expect(r.on[motor]).toBe(true)
  })

  it('losing the supply drops the contactor out, and it stays out when the supply comes back', () => {
    const s = T('starter')
    const motor = by(s, 'Motor').id
    const mcb = s.parts.find((p) => p.kind === 'mcb')!
    let r = tap(s, start(s), 'Start')
    expect(r.on[motor]).toBe(true)
    r = press(s, r.state, mcb.id, 0)
    expect(r.on[motor]).toBe(false)
    r = press(s, r.state, mcb.id, 0)
    expect(r.on[motor]).toBe(false)
  })

  it('outside lights need the clock on and darkness — or the manual switch', () => {
    const s = T('car-park')
    const lamp = by(s, 'Column 2').id
    let r = start(s)
    expect(r.on[lamp]).toBe(false) // daylight
    r = tap(s, r, 'Photocell')
    expect(r.on[lamp]).toBe(true)
    expect(r.watts).toBeGreaterThan(200)
    r = tap(s, r, 'Time clock') // the clock goes off
    expect(r.on[lamp]).toBe(false)
    r = tap(s, r, 'Manual on')
    expect(r.on[lamp]).toBe(true)
  })

  it('a PIR holds the light on for its time, then lets it go', () => {
    const s = T('pir')
    const lamp = by(s, 'Floodlight').id
    let r = start(s, 0)
    expect(r.on[lamp]).toBe(false)
    r = tap(s, r, 'PIR', 1000)
    expect(r.on[lamp]).toBe(true)
    expect(r.wake).toBe(9000)
    r = solve(s, r.state, 5000)
    expect(r.on[lamp]).toBe(true)
    r = solve(s, r.state, 9000)
    expect(r.on[lamp]).toBe(false)
    r = tap(s, r, 'Override', 9500)
    expect(r.on[lamp]).toBe(true)
  })

  it('a PIR with no neutral never works', () => {
    const s = T('pir')
    const pir = by(s, 'PIR')
    s.wires = s.wires.filter((w) => !(w.a[0] === pir.id && w.a[1] === 'n'))
    const r = tap(s, start(s), 'PIR', 1000)
    expect(r.on[by(s, 'Floodlight').id]).toBe(false)
  })

  it('the fan runs with the light and runs on after it', () => {
    const s = T('fan')
    const fan = by(s, 'Extractor fan').id
    const light = by(s, 'Bathroom light').id
    let r = start(s, 0)
    expect(r.on[fan]).toBe(false)
    r = tap(s, r, 'Light switch', 1000)
    expect(r.on[light]).toBe(true)
    expect(r.on[fan]).toBe(true)
    r = tap(s, r, 'Light switch', 5000)
    expect(r.on[light]).toBe(false)
    expect(r.on[fan]).toBe(true)
    expect(r.wake).toBe(15000)
    r = solve(s, r.state, 15000)
    expect(r.on[fan]).toBe(false)
  })

  it('heating: a stat calling opens its valve, and the valve fires the boiler and pump', () => {
    const s = T('s-plan')
    const boiler = by(s, 'Boiler').id
    const pump = by(s, 'Pump').id
    let r = start(s, 0)
    expect(r.on[boiler]).toBe(false)
    r = tap(s, r, 'Room stat', 1000)
    // the valve takes a moment to open
    expect(r.on[boiler]).toBe(false)
    expect(r.wake).toBeGreaterThan(1000)
    r = solve(s, r.state, r.wake!)
    expect(r.on[by(s, 'Heating valve').id]).toBe(true)
    expect(r.on[by(s, 'Hot water valve').id]).toBe(false)
    expect(r.on[boiler]).toBe(true)
    expect(r.on[pump]).toBe(true)
    // the heating channel of the programmer goes off: valve shuts, boiler stops
    r = tap(s, r, 'Heating on', 60000)
    expect(r.on[boiler]).toBe(false)
    // hot water on its own fires it too
    r = tap(s, r, 'Cylinder stat', 61000)
    r = solve(s, r.state, r.wake!)
    expect(r.on[boiler]).toBe(true)
    expect(r.on[by(s, 'Heating valve').id]).toBe(false)
  })

  it('heating: two valves driven at the same moment open at the same moment', () => {
    const s = T('s-plan')
    // both stats already calling when the supply comes on
    for (const l of ['Room stat', 'Cylinder stat']) by(s, l).on = true
    let r = start(s, 1000)
    expect(r.on[by(s, 'Boiler').id]).toBe(false)
    r = solve(s, r.state, r.wake!)
    expect(r.on[by(s, 'Heating valve').id]).toBe(true)
    expect(r.on[by(s, 'Hot water valve').id]).toBe(true)
    expect(r.wake).toBeUndefined()
  })
})

describe('working parts by hand', () => {
  it('does not change the state it was given', () => {
    const s = T('one-way')
    const st: SimState = freshState(s)
    const before = JSON.stringify(st)
    operate(s, st, by(s, 'Switch').id, 0)
    solve(s, st, 0)
    expect(JSON.stringify(st)).toBe(before)
  })

  it('a part that starts out made is made', () => {
    const s = T('car-park')
    const st = freshState(s)
    expect(st.pos[by(s, 'Time clock').id]).toBe(1)
  })
})

describe('a lighting circuit taken from the building', () => {
  it('every switch drawn works its own lights, and no others', async () => {
    const { buildDemo } = await import('../model/demo')
    const { fromLighting } = await import('./templates')
    const p = buildDemo()
    const lighting = p.circuits.filter((c) => c.kind === 'lighting')
    expect(lighting.length).toBeGreaterThan(0)
    for (const c of lighting) {
      const s = fromLighting(p, c.id)!
      expect(s, c.name).toBeTruthy()
      expect(s.circuitId).toBe(c.id)
      let r = solve(s, freshState(s), 0)
      expect(r.short).toBe(false)
      const lamps = s.parts.filter((x) => x.kind === 'lamp' || x.kind === 'load')
      const switches = s.parts.filter((x) => x.kind === 'sw1' || x.kind === 'sw2' || x.kind === 'swi')
      expect(lamps.length).toBeGreaterThan(0)
      for (const sw of switches) {
        const before = lamps.map((l) => r.on[l.id])
        r = press(s, r.state, sw.id, 0)
        const after = lamps.map((l) => r.on[l.id])
        // exactly one set of lights changes
        expect(after.filter((v, i) => v !== before[i]).length, `${c.name} ${sw.label}`).toBe(1)
      }
    }
  })

  /** A light and what works it, on a lighting circuit wired from the board. */
  async function lit(control: string) {
    const { addBoard, addCircuit, addPoint, newProject } = await import('../model/ops')
    const { rewireLighting } = await import('../model/lighting')
    const { fromLighting } = await import('./templates')
    const p = newProject('t')
    const at = (x: number, y: number) => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y, h: 2.4, angle: 0 })
    const c = addCircuit(p, addBoard(p, at(0, 0)).id, 'lights')
    const one = addPoint(p, 'light', at(3, 0), c.id, undefined, { label: 'Porch' })
    const two = addPoint(p, 'light', at(6, 0), c.id, undefined, { label: 'Drive' })
    const by1 = addPoint(p, control, at(3, 2), c.id, undefined, { label: 'By porch' })
    const by2 = addPoint(p, 'switch1', at(6, 2), c.id, undefined, { label: 'By drive' })
    p.switching = [
      { id: 'a', lights: [one.id], switches: [by1.id] },
      { id: 'b', lights: [two.id], switches: [by2.id] },
    ]
    rewireLighting(p, c.id)
    return { p, c, one, two, draw: () => fromLighting(p, c.id)! }
  }

  /** What is joined to what, by wires and through joints: two terminals with the same answer are one piece of metal. */
  function nets(s: Schematic) {
    const at = new Map<string, string>()
    const root = (k: string): string => (at.get(k) ?? k) === k ? k : root(at.get(k)!)
    for (const w of s.wires) at.set(root(w.a.join('.')), root(w.b.join('.')))
    return (part: { id: string }, term: string) => root(`${part.id}.${term}`)
  }

  /** A stair light worked from so many places, wired from the board, and as it is drawn. */
  async function stairs(count: number, wiring: 'light' | 'switch' = 'light') {
    const { addBoard, addCircuit, addPoint, newProject } = await import('../model/ops')
    const { rewireLighting } = await import('../model/lighting')
    const { fromLighting } = await import('./templates')
    const p = newProject('t')
    const at = (x: number, y: number) => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y, h: 1.2, angle: 0 })
    const c = addCircuit(p, addBoard(p, at(0, 0)).id, 'lights', { lightWiring: wiring })
    const light = addPoint(p, 'light', at(3, 0), c.id, undefined, { label: 'Stairs' })
    const switches = Array.from({ length: count }, (_, i) => addPoint(p, 'switch-2way', at(3 + i * 2, 3), c.id, undefined, { label: `Switch ${i + 1}` }))
    p.switching = [{ id: 'a', lights: [light.id], switches: switches.map((x) => x.id) }]
    rewireLighting(p, c.id)
    return { p, c, switches, s: fromLighting(p, c.id)! }
  }

  it('joins two-way switches as the job does: live and light at one, and L1 to L1, L2 to L2, COM to COM', async () => {
    const { terminations } = await import('../model/lighting')
    for (const wiring of ['light', 'switch'] as const) {
      const { p, s, switches } = await stairs(2, wiring)
      const [a, b] = switches.map((x) => s.parts.find((q) => q.label === x.label)!)
      const net = nets(s)
      expect([a.kind, b.kind]).toEqual(['sw2', 'sw2'])
      expect([net(a, 'l1') === net(b, 'l1'), net(a, 'l2') === net(b, 'l2'), net(a, 'c') === net(b, 'c')]).toEqual([true, true, true])
      expect(net(a, 'l1')).toBe(net(s.parts.find((q) => q.kind === 'mcb')!, 'out'))
      expect(net(a, 'l2')).toBe(net(s.parts.find((q) => q.kind === 'lamp')!, 'l'))
      // which is what the card for the switch says of the same terminals
      const said = terminations(p, switches[0].id)[0].terminals.map((t) => [t.name, t.wires.some((w) => w.core.fn === 'PL' || w.core.fn === 'L'), t.wires.some((w) => w.core.fn === 'SL')])
      expect(said).toEqual([['L1', true, false], ['L2', false, true], ['COM', false, false]])
    }
  })

  it('takes the two switched lives through an intermediate switch, and COM past it', async () => {
    const { s, switches } = await stairs(4)
    const [a, i, j, b] = switches.map((x) => s.parts.find((q) => q.label === x.label)!)
    expect([a, i, j, b].map((x) => x.kind)).toEqual(['sw2', 'swi', 'swi', 'sw2'])
    const net = nets(s)
    expect([net(a, 'l1') === net(i, 'a1'), net(a, 'l2') === net(i, 'a2'), net(i, 'b1') === net(j, 'a1'), net(j, 'b1') === net(b, 'l1'), net(j, 'b2') === net(b, 'l2')]).toEqual([true, true, true, true, true])
    expect(net(a, 'c')).toBe(net(b, 'c'))
    // off with none of them pressed, and changed over by any one of them
    let r = solve(s, freshState(s), 0)
    const lamp = s.parts.find((q) => q.kind === 'lamp')!.id
    expect(r.on[lamp]).toBe(false)
    let lit = false
    for (const x of [a, j, b, i, a, b, j, i]) {
      r = press(s, r.state, x.id, 0)
      lit = !lit
      expect(r.on[lamp], x.label).toBe(lit)
    }
  })

  it('draws a detector as one, with the neutral it needs', async () => {
    const { draw } = await lit('pir')
    const s = draw()
    const pir = s.parts.find((x) => x.label === 'By porch')!
    expect(pir.kind).toBe('pir')
    const lamp = s.parts.find((x) => x.label === 'Porch')!.id
    let r = solve(s, freshState(s), 0)
    expect(r.on[lamp]).toBe(false)
    r = press(s, r.state, pir.id, 1000)
    expect(r.on[lamp]).toBe(true)
    // and it lets go by itself
    expect(solve(s, r.state, 20000).on[lamp]).toBe(false)
  })

  it('is only offered for a circuit with something on it to light', async () => {
    const { fromLighting, lightSets } = await import('./templates')
    const { addBoard, addCircuit, addPoint, addRoom, newProject } = await import('../model/ops')
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }], 'living')
    const at = (x: number, y: number) => ({ buildingId: b.id, levelId: g.id, x, y, h: 1.2, angle: 0 })
    const c = addCircuit(p, addBoard(p, at(0, 1)).id, 'lighting')
    const sw = addPoint(p, 'switch1', at(0, 2))
    sw.circuitId = c.id
    // only its switch in so far: there is nothing to show, and it is not in the list
    expect([lightSets(p, c.id).length, fromLighting(p, c.id)]).toEqual([0, undefined])
    addPoint(p, 'light', at(2, 2)).circuitId = c.id
    // a light with no switch yet is a set by itself
    expect(lightSets(p, c.id)).toHaveLength(1)
    expect(fromLighting(p, c.id)!.parts.filter((x) => x.kind === 'lamp')).toHaveLength(1)
  })

  it('leaves dark what no cable reaches', async () => {
    const { p, two, draw } = await lit('switch1')
    p.cables = p.cables.filter((k) => k.a.id !== two.id && k.b.id !== two.id)
    const s = draw()
    expect(s.notes).toMatch(/Not wired yet, so dark: Drive/)
    const on = (label: string, lamp: RegExp) => press(s, freshState(s), s.parts.find((x) => x.label === label)!.id, 0).on[s.parts.find((x) => lamp.test(x.label ?? '') && x.kind === 'lamp')!.id]
    expect(on('By porch', /^Porch/)).toBe(true)
    expect(on('By drive', /^Drive.*not wired yet/)).toBe(false)
    // with no cables at all yet, it is drawn as it is meant to work
    p.cables = []
    expect(draw().notes).not.toMatch(/Not wired/)
  })
})
