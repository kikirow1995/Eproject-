import { describe, expect, it } from 'vitest'
import { calcCircuit, pointExpectations } from '../elec/calc'
import { rectPoly, v } from '../geom/geom'
import { placeAuto } from './auto'
import { addGang, cableMakeup, clearCores, connectorCount, coreChoices, coreLetters, groupOfFan, groupOfLight, groupsOfSwitch, layAgain, lightingIssues, neutralAt, relay, setCore, setCores, setJoint, setNeutralAt, terminations } from './lighting'
import { addBoard, addRoom, drawCable, newProject, removeCable } from './ops'
import { gangKey, workingOf } from './operate'
import type { Cable, CoreFn, ID, Placed, Project } from './types'

/** One room with a board just outside it. */
function room() {
  const p = newProject('t')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(5, 4)), 'bathroom', 'Bathroom')
  addRoom(p, b.id, g.id, rectPoly(v(5, 0), v(8, 4)), 'hall', 'Hall')
  addBoard(p, { buildingId: b.id, levelId: g.id, x: 8, y: 1, h: 1.6, angle: Math.PI })
  const at = (x: number, y: number, h: number): Placed => ({ buildingId: b.id, levelId: g.id, x, y, h, angle: x >= 5 ? Math.PI : y === 0 ? Math.PI / 2 : 0 })
  const put = (kind: string, x: number, y: number, h = 2.4) => placeAuto(p, kind, at(x, y, h)).pointId
  const lights = () => p.circuits.find((c) => c.kind === 'lighting')!
  const draw = (a: ID, b: ID) => drawCable(p, lights().id, { t: 'p', id: a }, { t: 'p', id: b })
  return { p, put, lights, draw }
}
const between = (p: Project, a: ID, b: ID): Cable | undefined => p.cables.find((k) => (k.a.id === a && k.b.id === b) || (k.a.id === b && k.b.id === a))
const fns = (p: Project, k: Cable) => cableMakeup(p, k).conductors.map((c) => c.fn)

describe('cables drawn by hand', () => {
  it('lets a fan fed from a light be run to the switch instead', () => {
    const { p, put, draw, lights } = room()
    const light = put('light', 2.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    const fan = put('extractor', 0, 2, 2.1)
    expect(between(p, light, fan)).toBeTruthy()
    draw(fan, sw)
    const k = between(p, fan, sw)!
    expect(k.drawn).toBe(true)
    // the cable put in for it goes, and the drop brings the neutral the fan now needs
    expect(between(p, light, fan)).toBeUndefined()
    expect(k.role).toBe('switched')
    expect(fns(p, k)).toEqual(['PL', 'SL', 'N', 'E'])
    expect(fns(p, between(p, light, sw)!)).toEqual(['L', 'SL', 'N', 'E'])
    expect(lightingIssues(p, lights().id)).toEqual([])
    // and it is still there after the circuit is laid out again for something else
    put('light', 1, 1)
    relay(p)
    expect(between(p, fan, sw)?.id).toBe(k.id)
  })

  it('puts it on a gang of its own where the plate has one to spare', () => {
    const { p, put, draw } = room()
    const light = put('light', 2.5, 2)
    const sw = put('switch2', 5, 3, 1.2)
    const fan = put('extractor', 0, 2, 2.1)
    expect(groupOfLight(p, fan)).toBe(groupOfLight(p, light))
    draw(fan, sw)
    expect(groupsOfSwitch(p, sw)).toHaveLength(2)
    expect(groupOfLight(p, fan)!.id).not.toBe(groupOfLight(p, light)!.id)
    // the fan keeps its supply from the light, and has a drop of its own to the switch
    expect(between(p, light, fan)!.role).toBe('feed')
    expect(between(p, fan, sw)!.role).toBe('switch')
    // take that supply out by hand and it is fed from the switch
    removeCable(p, between(p, light, fan)!.id)
    relay(p)
    expect(between(p, light, fan)).toBeUndefined()
    expect(between(p, fan, sw)!.role).toBe('switched')
    expect(fns(p, between(p, light, sw)!)).toContain('N')
  })

  it('switches a light that was joined to a switch in another room', () => {
    const { p, put, draw } = room()
    const light = put('light', 2.5, 2)
    const sw = put('switch1', 8, 3, 1.2)
    expect(groupOfLight(p, light)).toBeUndefined()
    draw(sw, light)
    expect(groupOfLight(p, light)!.switches).toEqual([sw])
    expect(between(p, light, sw)!.role).toBe('switch')
  })

  it('makes a two-way pair of two switches joined together', () => {
    const { p, put, draw } = room()
    const light = put('light', 2.5, 2)
    const s1 = put('switch1', 5, 3, 1.2)
    const s2 = put('switch1', 8, 3, 1.2)
    draw(s1, s2)
    expect(groupOfLight(p, light)!.switches).toEqual([s1, s2])
    expect(between(p, s1, s2)!.role).toBe('strap')
    expect(fns(p, between(p, s1, s2)!)).toEqual(['S1', 'S2', 'COM', 'E'])
  })

  it('does not put a cable back that was taken out, until it is asked to', () => {
    const { p, put, lights } = room()
    const l1 = put('light', 1.5, 2)
    const l2 = put('light', 3.5, 2)
    put('switch1', 5, 3, 1.2)
    removeCable(p, between(p, l1, l2)!.id)
    relay(p)
    expect(between(p, l1, l2)).toBeUndefined()
    layAgain(p, lights().id)
    expect(between(p, l1, l2)).toBeTruthy()
  })

  it('puts in nothing that is not drawn when the circuit is wired by hand', () => {
    const { p, put, draw, lights } = room()
    const l1 = put('light', 2.5, 2)
    lights().lightWiring = 'hand'
    const n = p.cables.length
    const sw = put('switch1', 5, 3, 1.2)
    const l2 = put('light', 1, 1)
    expect(p.cables).toHaveLength(n)
    draw(l1, sw)
    draw(l1, l2)
    expect(p.cables).toHaveLength(n + 2)
    expect(between(p, l1, sw)!.role).toBe('switch')
    expect(between(p, l1, l2)!.role).toBe('switched')
    expect(lightingIssues(p, lights().id)).toEqual([])
  })
})

describe('cores and connectors', () => {
  it('brings a neutral down to a switch and parks it in a connector', () => {
    const { p, put } = room()
    const light = put('light', 2.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    expect(neutralAt(p, sw)).toBe(false)
    setNeutralAt(p, sw, true)
    const drop = between(p, light, sw)!
    expect(cableMakeup(p, drop)).toMatchObject({ cores: 3, name: '3-core & earth' })
    expect(cableMakeup(p, drop).conductors.map((c) => [c.colour, c.fn])).toEqual([
      ['brown', 'L'],
      ['black', 'SL'],
      ['grey', 'N'],
      ['earth', 'E'],
    ])
    const n = () => terminations(p, sw).flatMap((b) => b.terminals).find((t) => t.of === 'N')!
    expect(n().joint.type).toBe('strip')
    expect(connectorCount(p).get('strip')).toBe(1)
    setJoint(p, sw, 'N', { type: 'lever', note: '221-412' })
    expect(n().joint).toEqual({ type: 'lever', note: '221-412' })
    setNeutralAt(p, sw, false)
    expect(cableMakeup(p, drop).cores).toBe(2)
    expect(drop.spec).toBeUndefined()
  })

  it('takes any number of cores, and any use for each', () => {
    const { p, put } = room()
    const light = put('light', 2.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    const k = between(p, light, sw)!
    k.spec = { cores: 5 }
    expect(cableMakeup(p, k).conductors).toHaveLength(6)
    expect(fns(p, k)).toEqual(['L', 'SL', 'N', 'spare', 'spare', 'E'])
    k.spec = { cores: 2 }
    k.uses = ['SL', 'L']
    expect(cableMakeup(p, k).conductors[0]).toMatchObject({ colour: 'brown', fn: 'SL' })
    expect(terminations(p, sw)[0].terminals[0].wires[0].core).toMatchObject({ colour: 'blue', fn: 'L', sleeve: 'brown' })
  })

  it('works the light and the fan of a ceiling fan from one plate in one cable', () => {
    const { p, put } = room()
    const cf = put('ceiling-fan-light', 2.5, 2)
    const sw = put('switch2', 5, 3, 1.2)
    expect(groupOfLight(p, cf)!.switches).toEqual([sw])
    expect(fns(p, between(p, cf, sw)!)).toEqual(['L', 'SL', 'E'])
    const g = addGang(p, sw)!
    g.fans = [cf]
    relay(p)
    expect(groupOfFan(p, cf)!.switches).toEqual([sw])
    expect(p.cables.filter((k) => k.role === 'switch')).toHaveLength(1)
    expect(fns(p, between(p, cf, sw)!)).toEqual(['L', 'SL', 'SF', 'E'])
    const gangs = terminations(p, sw)
    expect(gangs[0].terminals.map((t) => t.wires.map((w) => w.core.fn))).toEqual([['L'], ['SL']])
    expect(gangs[1].terminals.map((t) => t.wires.map((w) => w.core.fn))).toEqual([['L'], ['SF']])
  })

  it('gives a three-phase supply four cores', () => {
    const { p, put, lights } = room()
    const l = put('light', 2, 2)
    lights().phase = '3P'
    expect(cableMakeup(p, p.cables.find((k) => k.b.id === l)!).conductors.map((x) => x.colour)).toEqual(['brown', 'black', 'grey', 'blue', 'earth'])
  })
})

describe('cables of different sizes on one circuit', () => {
  it('works each leg out at its own size, and leaves a circuit all of one size as it was', () => {
    const { p, put, lights } = room()
    const l1 = put('light', 4, 2)
    const l2 = put('light', 1, 2)
    const c = lights()
    const before = calcCircuit(p, c)
    const at = (id: ID) => pointExpectations(p, calcCircuit(p, c)).get(`p:${id}`)!
    const r1 = at(l2).r1
    const near = at(l1).r1
    const leg = between(p, l1, l2)!
    leg.spec = { csa: c.csa }
    expect(at(l2).r1).toBeCloseTo(r1, 9)
    leg.spec = { csa: 2.5 }
    const after = at(l2)
    // only the leg that is bigger has come down, by the ratio of the two resistances
    expect(at(l1).r1).toBeCloseTo(near, 9)
    expect(after.r1 - near).toBeCloseTo(((r1 - near) * 7.41) / (c.csa === 1 ? 18.1 : 12.1), 6)
    expect(calcCircuit(p, c).vd!).toBeLessThan(before.vd!)
  })
})

/** What runs with every switch pressed, and with none. */
const running = (p: Project) => {
  const at = (pos: Record<string, boolean>) => {
    const w = workingOf(structuredClone(p), pos, {})
    return { lit: [...w.lit], spin: [...w.spin], unwired: [...w.unwired] }
  }
  return { on: at(Object.fromEntries(p.switching.map((g) => [gangKey(g.id, g.switches[0]), true]))), off: at({}) }
}
const picks = (p: Project, k: Cable) => cableMakeup(p, k).conductors.slice(0, -1).map((c) => c.as)
const setAll = (p: Project, k: Cable, to: CoreFn[]) => to.forEach((x, i) => setCore(p, k.id, i, x))

describe('a light, a 3-pole switch, a light switch and a fan', () => {
  for (const kind of ['extractor', 'ceiling-fan'])
    for (const how of ['by hand', 'automatic'])
      it(`works when drawn down through the 3-pole: ${kind}, ${how}`, () => {
        const { p, put, draw, lights } = room()
        const light = put('light', 2.5, 2)
        if (how === 'by hand') lights().lightWiring = 'hand'
        const iso = put('fan-isolator', 5, 1, 2.1)
        const sw = put('switch1', 5, 3, 1.2)
        const fan = put(kind, 0, 2, 2.1)
        draw(light, iso)
        draw(iso, sw)
        // the switch is reached through the 3-pole now, and nothing is put in to go round it
        expect(between(p, light, iso)).toBeTruthy()
        expect(between(p, light, sw)).toBeUndefined()
        draw(iso, fan)
        expect(between(p, light, fan)).toBeUndefined()
        expect(picks(p, between(p, light, iso)!)).toEqual(['PL', 'SL', 'N'])
        expect(picks(p, between(p, iso, sw)!)).toEqual(['L', 'SL'])
        expect(picks(p, between(p, iso, fan)!)).toEqual(['PL', 'SL', 'N'])
        const r = running(p)
        expect(r.on).toEqual({ lit: [light], spin: [fan], unwired: [] })
        expect(r.off).toEqual({ lit: [], spin: [], unwired: [] })
      })

  it('goes on working whatever order the cores are used in', () => {
    const { p, put, draw, lights } = room()
    const light = put('light', 2.5, 2)
    lights().lightWiring = 'hand'
    const iso = put('fan-isolator', 5, 1, 2.1)
    const sw = put('switch1', 5, 3, 1.2)
    const fan = put('extractor', 0, 2, 2.1)
    draw(light, iso)
    draw(iso, sw)
    draw(iso, fan)
    setAll(p, between(p, light, iso)!, ['SL', 'N', 'L'])
    setAll(p, between(p, iso, sw)!, ['SL', 'L'])
    setAll(p, between(p, iso, fan)!, ['N', 'PL', 'SL'])
    expect(picks(p, between(p, light, iso)!)).toEqual(['SL', 'N', 'L'])
    expect(running(p).on).toEqual({ lit: [light], spin: [fan], unwired: [] })
    // each pole of the 3-pole takes the cores that were said to be that
    const poles = terminations(p, iso)[0].terminals.map((t) => t.wires.map((w) => w.core.as))
    expect(poles.slice(0, 3)).toEqual([['L', 'L', 'PL'], ['SL', 'SL', 'SL'], ['N', 'N']])
  })

  for (const how of ['by hand', 'automatic'])
    for (const first of ['switch', 'fan'])
      it(`leaves the light on its own switch, and puts the fan on the one below the 3-pole: ${how}, ${first} first`, () => {
        const { p, put, draw, lights } = room()
        const light = put('downlight', 2.5, 2)
        if (how === 'by hand') lights().lightWiring = 'hand'
        const own = put('switch1', 5, 3, 1.2)
        draw(light, own)
        const iso = put('fan-isolator', 5, 1, 2.1)
        const sw = put('switch1', 5, 2, 1.2)
        const fan = put('extractor', 0, 2, 2.1)
        draw(light, iso)
        for (const to of first === 'switch' ? [sw, fan] : [fan, sw]) draw(iso, to)
        expect(groupOfLight(p, light)!.switches).toEqual([own])
        expect(groupOfLight(p, fan)!.switches).toEqual([sw])
        // what comes from the light is a supply, and only the fan's switch wire goes below the 3-pole
        expect(picks(p, between(p, light, iso)!)).toEqual(['L', 'N'])
        expect(picks(p, between(p, iso, sw)!)).toEqual(['L', 'SL'])
        expect(running(p).on).toEqual({ lit: [light], spin: [fan], unwired: [] })
      })
})

describe('what each core is', () => {
  it('is picked core by core, and stays as it was picked', () => {
    const { p, put, draw } = room()
    const light = put('light', 2.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    const k = between(p, light, sw)!
    setCore(p, k.id, 0, 'SL')
    // half way through changing them over, nothing is moved or taken away
    expect(between(p, light, sw)?.id).toBe(k.id)
    setCore(p, k.id, 1, 'L')
    expect(picks(p, k)).toEqual(['SL', 'L'])
    expect(k.role).toBe('switch')
    expect(k.roleSet).toBeUndefined()
    expect(terminations(p, sw)[0].terminals.map((t) => t.wires.map((w) => w.core.colour))).toEqual([['blue'], ['brown']])
    expect(running(p).on.lit).toEqual([light])
    // the rest of the circuit being laid out again does not touch it
    put('light', 1, 1)
    draw(light, sw)
    relay(p)
    expect(picks(p, k)).toEqual(['SL', 'L'])
    clearCores(p, k.id)
    expect(k.uses).toBeUndefined()
    expect(picks(p, k)).toEqual(['L', 'SL'])
  })

  it('offers phase, permanent live, switched live, neutral, earth and not used, and the other phases only where there are three', () => {
    expect(coreChoices({ phase: 'L1' }).map((x) => x.short)).toEqual(['L', 'PL', 'SL', 'N', 'E', '–'])
    expect(coreChoices({ phase: '3P' }).map((x) => x.short)).toEqual(['L1', 'L2', 'L3', 'PL', 'SL', 'N', 'E', '–'])
  })

  it('calls every core between two-way switches a switched live, and still puts each on its own terminal', () => {
    const { p, put } = room()
    put('light', 2.5, 2)
    const one = put('switch-2way', 5, 3, 1.2)
    const two = put('switch-2way', 0, 3, 1.2)
    const k = between(p, one, two)!
    expect(coreLetters(p, k)).toBe('SL · SL · SL · E')
    expect(fns(p, k)).toEqual(['S1', 'S2', 'COM', 'E'])
    setAll(p, k, ['SL', 'SL', 'L'])
    expect(k.role).toBe('strap')
    expect(coreLetters(p, k)).toBe('SL · SL · L · E')
    expect(fns(p, k)).toEqual(['S1', 'S2', 'COM', 'E'])
    expect(running(p).on.lit).toHaveLength(1)
  })

  it('makes a supply of a cable with a live and a neutral and nothing switched', () => {
    const { p, put, draw, lights } = room()
    const light = put('light', 2.5, 2)
    lights().lightWiring = 'hand'
    const sw = put('switch1', 5, 3, 1.2)
    draw(light, sw)
    const k = between(p, light, sw)!
    setAll(p, k, ['L', 'N'])
    expect(k.role).toBe('feed')
    expect(k.group).toBeUndefined()
    // and it is the switch wire again as soon as a core is
    setCore(p, k.id, 1, 'SL')
    expect(k.role).toBe('switch')
    expect(k.group).toBeTruthy()
  })

  it('keeps what was set when the number of cores is changed', () => {
    const { p, put } = room()
    const light = put('light', 2.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    const k = between(p, light, sw)!
    setAll(p, k, ['SL', 'L'])
    setCores(p, k, 3)
    expect(picks(p, k)).toEqual(['SL', 'L', 'N'])
    setCores(p, k, 5)
    expect(picks(p, k)).toEqual(['SL', 'L', 'N', 'spare', 'spare'])
    setCores(p, k, 2)
    expect(picks(p, k)).toEqual(['SL', 'L'])
    setCore(p, k.id, 1, 'E')
    expect(cableMakeup(p, k).conductors[1]).toMatchObject({ colour: 'blue', as: 'E', sleeve: 'earth' })
  })

  it('keeps cores set before now, whatever they were called', () => {
    const { p, put } = room()
    const cf = put('ceiling-fan-light', 2.5, 2)
    const sw = put('switch2', 5, 3, 1.2)
    const k = between(p, cf, sw)!
    k.uses = ['L', 'SL', 'SF']
    k.spec = { cores: 3 }
    expect(coreLetters(p, k)).toBe('L · SL · SL · E')
    expect(fns(p, k)).toEqual(['L', 'SL', 'SF', 'E'])
  })
})
