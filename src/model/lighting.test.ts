import { describe, expect, it } from 'vitest'
import { buildGraph } from '../elec/network'
import { rectPoly, v } from '../geom/geom'
import { assignCircuit, placeAuto } from './auto'
import { addGang, addSwitchTo, asWired, cableMakeup, deriveSwitching, groupLetter, groupOfLight, groupsOfSwitch, lightingIssues, lightingPlan, relay, removeSwitchFrom, setLightGroup, switchSummary, switchWays, terminations, tiedTo, toggleLight, wayOf } from './lighting'
import { addBoard, addCircuit, addLevel, addPoint, addRoom, newProject, removePoint } from './ops'
import type { Cable, ID, Placed, Project } from './types'

/** A lounge and a hall side by side on the ground floor, with a landing above, and a board in the hall. */
function house() {
  const p = newProject('t')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Lounge')
  addRoom(p, b.id, g.id, rectPoly(v(5, 0), v(8, 4)), 'hall', 'Hall')
  const up = addLevel(p, b.id, 'First')!
  addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(8, 4)), 'landing', 'Landing')
  addBoard(p, { buildingId: b.id, levelId: g.id, x: 8, y: 1, h: 1.6, angle: Math.PI })
  const at = (x: number, y: number, h = 2.4, levelId: ID = g.id, angle = 0): Placed => ({ buildingId: b.id, levelId, x, y, h, angle })
  /** Wall items face into the lounge unless told otherwise: the wall at x = 5 is shared with the hall. */
  const put = (kind: string, x: number, y: number, h = 2.4, levelId: ID = g.id, angle = x >= 5 ? Math.PI : y === 0 ? Math.PI / 2 : 0) => placeAuto(p, kind, at(x, y, h, levelId, angle)).pointId
  return { p, b, g, up, put }
}

const between = (p: Project, a: ID, b: ID): Cable | undefined => p.cables.find((k) => (k.a.id === a && k.b.id === b) || (k.a.id === b && k.b.id === a))
const kindOf = (p: Project, id: ID) => p.points.find((x) => x.id === id)!.kind
const roles = (p: Project) => p.cables.map((k) => k.role).sort()

describe('a light put on another circuit', () => {
  it('leaves the set it was in, whichever of them it is, and the others stay worked by their switch', () => {
    for (const n of [0, 1, 2]) {
      const { p, put } = house()
      const lamps = [put('light', 1, 2), put('light', 2.5, 2), put('light', 4, 2)]
      const sw = put('switch1', 5, 3, 1.2)
      const id = p.switching[0].id
      const inOrder = [...p.switching[0].lights]
      const other = addCircuit(p, p.boards[0].id, 'lights', { name: 'Lights 2' })
      assignCircuit(p, inOrder[n], other.id)
      const g = p.switching.find((x) => x.id === id)!
      expect([g.switches, [...g.lights].sort()]).toEqual([[sw], lamps.filter((x) => x !== inOrder[n]).sort()])
      expect(groupOfLight(p, inOrder[n])).toBeUndefined()
    }
  })

  it('is worked by its switch again once that follows it', () => {
    const { p, put } = house()
    const lamps = [put('light', 1.5, 2), put('light', 3.5, 2)]
    const sw = put('switch1', 5, 3, 1.2)
    const other = addCircuit(p, p.boards[0].id, 'lights', { name: 'Lights 2' })
    for (const id of [...lamps, sw]) assignCircuit(p, id, other.id)
    expect(p.switching.map((g) => [g.switches, [...g.lights].sort()])).toEqual([[[sw], [...lamps].sort()]])
  })
})

describe('which switch works which light', () => {
  it('gives a switch the lights in its room, and wires them loop-in at the light', () => {
    const { p, put } = house()
    const l1 = put('light', 1.5, 2)
    const l2 = put('light', 3.5, 2)
    // nothing to switch them yet: both are on the supply
    expect(p.switching).toHaveLength(0)
    expect(roles(p)).toEqual(['feed', 'feed'])
    const sw = put('switch1', 5, 3, 1.2)
    expect(p.switching).toHaveLength(1)
    const g = p.switching[0]
    expect(g.switches).toEqual([sw])
    // the light nearer the switch is the one its cable lands at
    expect(g.lights).toEqual([l2, l1])
    expect(wayOf(g, sw)).toBe('one-way')
    expect(groupLetter(p, g)).toBe('a')
    expect(switchSummary(p, p.points.find((x) => x.id === sw)!)).toBe('1 gang, one-way')
    // supply to the first light, a drop to the switch, and a switched feed on to the second light
    expect(roles(p)).toEqual(['feed', 'switch', 'switched'])
    expect(between(p, l2, sw)!.role).toBe('switch')
    expect(between(p, l2, l1)!.role).toBe('switched')
    expect(p.cables.find((k) => k.role === 'feed')!.a.t).toBe('b')
    expect(lightingIssues(p, p.circuits[0].id)).toEqual([])
  })

  it('adds a light placed later to the set already in the room', () => {
    const { p, put } = house()
    const l1 = put('light', 1.5, 2)
    put('switch1', 5, 3, 1.2)
    const l2 = put('downlight', 3.5, 1)
    expect(p.switching).toHaveLength(1)
    expect(p.switching[0].lights).toEqual([l1, l2])
    expect(between(p, l1, l2)!.role).toBe('switched')
  })

  it('gives a light on the outside of the wall a switch of its own, from the room behind it', () => {
    const { p, b, g, put } = house()
    put('light', 2.5, 2)
    put('switch1', 5, 3, 1.2)
    // on the outer face of the back wall of the lounge
    const out = placeAuto(p, 'outside-light', { buildingId: b.id, levelId: g.id, x: 2, y: 0, h: 2.2, angle: -Math.PI / 2 })
    expect(out.note).toBeUndefined()
    expect(groupOfLight(p, out.pointId)).toBeUndefined()
    const inside = { buildingId: b.id, levelId: g.id, x: 1, y: 0, h: 1.2, angle: Math.PI / 2 }
    const sw = placeAuto(p, 'switch1', inside)
    expect(sw.note).toBe('Works the 1 light outside (b)')
    expect(groupOfLight(p, out.pointId)?.switches).toEqual([sw.pointId])
    // another one beside it comes on with it, and a second light indoors with the first
    const two = placeAuto(p, 'outside-light', { buildingId: b.id, levelId: g.id, x: 3.5, y: 0, h: 2.2, angle: -Math.PI / 2 })
    expect(two.note).toBe('Comes on with the other 1 light on switch b')
    expect(groupOfLight(p, put('light', 1, 2))?.switches).not.toContain(sw.pointId)
  })

  it('takes a light put up outside for the switch that is waiting for one inside', () => {
    const { p, b, g, put } = house()
    put('light', 6.5, 2)
    put('switch1', 6, 0, 1.2, g.id, Math.PI / 2)
    const idle = placeAuto(p, 'switch1', { buildingId: b.id, levelId: g.id, x: 1, y: 0, h: 1.2, angle: Math.PI / 2 })
    const out = placeAuto(p, 'outside-light', { buildingId: b.id, levelId: g.id, x: 2, y: 0, h: 2.2, angle: -Math.PI / 2 })
    expect(out.note).toBe('Worked by the switch inside (b)')
    expect(groupOfLight(p, out.pointId)?.switches).toEqual([idle.pointId])
  })

  it('makes a second switch in the room two-way, with 3-core & earth between the two', () => {
    const { p, put } = house()
    const l1 = put('light', 2.5, 2)
    const s1 = put('switch1', 5, 3, 1.2)
    const s2 = put('switch1', 0, 3, 1.2)
    const g = p.switching[0]
    expect(g.switches).toEqual([s1, s2])
    expect(wayOf(g, s1)).toBe('two-way')
    expect(wayOf(g, s2)).toBe('two-way')
    const strap = between(p, s1, s2)!
    expect(strap.role).toBe('strap')
    const m = cableMakeup(p, strap)
    expect(m.cores).toBe(3)
    expect(m.conductors.map((c) => c.colour)).toEqual(['brown', 'black', 'grey', 'earth'])
    // the switch drop stays a twin & earth, with its blue sleeved brown
    const drop = cableMakeup(p, between(p, l1, s1)!)
    expect(drop.cores).toBe(2)
    expect(drop.conductors[1]).toMatchObject({ colour: 'blue', sleeve: 'brown' })
    // a third makes the middle one an intermediate
    const s3 = put('switch1', 2.5, 0, 1.2)
    expect(p.switching[0].switches).toHaveLength(3)
    const mid = p.switching[0].switches[1]
    expect(wayOf(p.switching[0], mid)).toBe('intermediate')
    expect([s1, s2, s3]).toContain(mid)
    expect(p.cables.filter((k) => k.role === 'strap')).toHaveLength(2)
    expect(lightingIssues(p, p.circuits[0].id)).toEqual([])
  })

  it('says what each switch is once it is wired, which is what it is drawn and ordered as', () => {
    const { p, put } = house()
    put('light', 2.5, 2)
    const as = (id: ID) => asWired(kindOf(p, id), switchWays(p).get(id)).kind
    const s1 = put('switch1', 5, 3, 1.2)
    expect(as(s1)).toBe('switch1')
    const s2 = put('switch1', 0, 3, 1.2)
    expect([as(s1), as(s2)]).toEqual(['switch-2way', 'switch-2way'])
    put('switch1', 2.5, 0, 1.2)
    const [one, mid, two] = p.switching[0].switches
    expect([as(one), as(mid), as(two)]).toEqual(['switch-2way', 'switch-int', 'switch-2way'])
    // what it was put in as is left alone, and it goes back to that when the others have gone
    for (const id of [one, mid]) removePoint(p, id)
    expect(as(two)).toBe('switch1')
  })

  it('goes by the most that any gang of a plate calls for', () => {
    const { p, put } = house()
    put('light', 1.5, 2)
    const lamp = put('light', 3.5, 2)
    const a = put('switch1', 5, 3, 1.2)
    const g = addGang(p, a)!
    setLightGroup(p, lamp, g.id)
    expect(asWired(kindOf(p, a), switchWays(p).get(a))).toMatchObject({ kind: 'switch2', key: 'switch2' })
    const b = put('switch1', 0, 3, 1.2)
    // it took the other light to begin with: with both, it is a two-gang plate as well
    addSwitchTo(p, g.id, b)
    expect(asWired(kindOf(p, a), switchWays(p).get(a))).toEqual({ kind: 'switch2', way: 'two-way', key: 'switch2:two-way', label: 'Light switch, 2 gang, two-way' })
    expect(asWired(kindOf(p, b), switchWays(p).get(b)).key).toBe('switch2:two-way')
  })

  it('leaves what is put in as a two-way or an intermediate as that, and a detector as it is', () => {
    expect(asWired('switch-2way').kind).toBe('switch-2way')
    expect(asWired('switch-int', 'two-way').kind).toBe('switch-int')
    expect(asWired('dimmer', 'two-way')).toMatchObject({ kind: 'dimmer', way: 'two-way', key: 'dimmer:two-way' })
    for (const k of ['pir', 'photocell', 'fan-control', 'socket2']) expect(asWired(k, 'two-way')).toEqual({ kind: k, key: k, label: asWired(k).label })
  })

  it('puts an intermediate between the two switches there are, wherever it is in the room', () => {
    const { p, put } = house()
    const lamp = put('light', 2.5, 2)
    const s1 = put('switch-2way', 5, 3, 1.2)
    const s2 = put('switch-2way', 5, 1, 1.2)
    // at the far end of the room: by distance alone it would come last
    const mid = put('switch-int', 0, 3, 1.2)
    const g = groupOfLight(p, lamp)!
    expect(g.switches[1]).toBe(mid)
    expect(wayOf(g, mid)).toBe('intermediate')
    expect([wayOf(g, s1), wayOf(g, s2)]).toEqual(['two-way', 'two-way'])
    expect(lightingIssues(p, p.circuits[0].id)).toEqual([])
  })

  it('pairs two-way switches on different storeys for a landing light', () => {
    const { p, up, put } = house()
    const lamp = put('light', 6.5, 2, 2.4, up.id)
    const top = put('switch-2way', 8, 3, 1.2, up.id)
    // a two-way switch on its own is pointed out
    expect(lightingIssues(p, p.points.find((x) => x.id === top)!.circuitId!).map((i) => i.level)).toContain('info')
    const hallLamp = put('light', 6.5, 2)
    const bottom = put('switch-2way', 8, 3, 1.2)
    // lighting is one circuit per storey, so the hall switch is on the downstairs circuit and takes the hall light
    expect(p.circuits.filter((c) => c.kind === 'lighting')).toHaveLength(2)
    expect(groupOfLight(p, hallLamp)!.switches).toEqual([bottom])
    expect(groupOfLight(p, lamp)!.switches).toEqual([top])
  })

  it('keeps a switch to as many gangs as it works sets, growing the plate when needed', () => {
    const { p, put } = house()
    const l1 = put('light', 1.5, 2)
    const l2 = put('light', 3.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    expect(kindOf(p, sw)).toBe('switch1')
    // split the second light off onto a gang of its own
    const g2 = addGang(p, sw)!
    toggleLight(p, g2.id, l1)
    expect(kindOf(p, sw)).toBe('switch2')
    expect(groupsOfSwitch(p, sw)).toHaveLength(2)
    expect(groupOfLight(p, l1)!.id).toBe(g2.id)
    expect(groupOfLight(p, l2)!.id).not.toBe(g2.id)
    expect(switchSummary(p, p.points.find((x) => x.id === sw)!)).toBe('2 gang · a one-way, b one-way')
    // each light now has its own drop, and both are on the supply
    expect(roles(p)).toEqual(['feed', 'feed', 'switch', 'switch'])
    expect(lightingIssues(p, p.circuits[0].id)).toEqual([])
    // tapping it again takes it off: it is then not switched at all
    toggleLight(p, g2.id, l1)
    expect(groupOfLight(p, l1)).toBeUndefined()
    expect(lightingIssues(p, p.circuits[0].id).some((i) => i.pointId === l1 && i.level === 'info')).toBe(true)
    setLightGroup(p, l1, groupOfLight(p, l2)!.id)
    expect(p.switching.filter((g) => g.lights.length).length).toBe(1)
  })

  it('wires loop-in at the switch when the circuit is set that way', () => {
    const { p, put } = house()
    const l1 = put('light', 1.5, 2)
    const l2 = put('light', 3.5, 2)
    const s1 = put('switch1', 5, 3, 1.2)
    const s2 = put('switch1', 0, 3, 1.2)
    p.circuits[0].lightWiring = 'switch'
    relay(p)
    // the supply goes to the switch, and a switched feed goes up to the lights
    const feed = p.cables.filter((k) => k.role === 'feed')
    expect(feed).toHaveLength(1)
    expect(feed[0].b.id).toBe(s1)
    expect(between(p, s1, l2)!.role).toBe('switched')
    expect(between(p, l2, l1)!.role).toBe('switched')
    expect(between(p, s1, s2)!.role).toBe('strap')
    expect(p.cables.some((k) => k.role === 'switch')).toBe(false)
    expect(lightingIssues(p, p.circuits[0].id)).toEqual([])
    // there is a neutral behind the first switch
    const blocks = terminations(p, s1)
    const behind = blocks.find((b) => b.title === 'Behind the plate')!
    expect(behind.terminals.find((t) => t.name.startsWith('Neutrals'))!.wires).toHaveLength(2)
  })

  it('says what lands on each terminal of a two-way pair', () => {
    const { p, put } = house()
    const l1 = put('light', 2.5, 2)
    const s1 = put('switch1', 5, 3, 1.2)
    const s2 = put('switch1', 0, 3, 1.2)
    const near = terminations(p, s1)[0]
    expect(near.terminals.map((t) => t.name)).toEqual(['L1', 'L2', 'COM'])
    // permanent live with the brown strapper; switched live with the black; grey on its own
    expect(near.terminals[0].wires.map((w) => w.core.colour)).toEqual(['brown', 'brown'])
    expect(near.terminals[1].wires.map((w) => w.core.colour)).toEqual(['blue', 'black'])
    expect(near.terminals[2].wires.map((w) => w.core.colour)).toEqual(['grey'])
    const far = terminations(p, s2)[0]
    expect(far.terminals.map((t) => t.wires.map((w) => w.core.colour))).toEqual([['brown'], ['black'], ['grey']])
    // at the rose: loop, switched live and neutral
    const rose = terminations(p, l1)[0]
    expect(rose.terminals.map((t) => t.name)).toEqual(['Loop — permanent live', 'Switched live', 'Neutral', 'Earth'])
    expect(rose.terminals[0].wires).toHaveLength(2)
    expect(rose.terminals[1].wires[0].core).toMatchObject({ colour: 'blue', sleeve: 'brown' })
  })

  it('takes a fan from the light with a 3-core & earth, through its isolator', () => {
    const { p, put } = house()
    const l1 = put('light', 2.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    const iso = put('fan-isolator', 0, 1, 2.1)
    const fan = put('extractor', 0, 2, 2.1)
    expect(groupOfLight(p, fan)!.switches).toEqual([sw])
    expect(cableMakeup(p, between(p, l1, iso)!).cores).toBe(3)
    expect(cableMakeup(p, between(p, iso, fan)!).cores).toBe(3)
    expect(terminations(p, fan)[0].terminals.map((t) => t.name)).toEqual(['L — permanent live', 'SL / T — switched live', 'Neutral', 'Earth'])
  })

  it('lays the circuit out again when a switch or light is taken away', () => {
    const { p, put } = house()
    const l1 = put('light', 1.5, 2)
    const l2 = put('light', 3.5, 2)
    const s1 = put('switch1', 5, 3, 1.2)
    const s2 = put('switch1', 0, 3, 1.2)
    removeSwitchFrom(p, p.switching[0].id, s2)
    expect(p.cables.some((k) => k.role === 'strap')).toBe(false)
    expect(lightingIssues(p, p.circuits[0].id).some((i) => i.pointId === s2)).toBe(true)
    addSwitchTo(p, p.switching[0].id, s2)
    expect(between(p, s1, s2)!.role).toBe('strap')
    removePoint(p, s1)
    // the other switch carries on, one-way now, with a drop of its own
    expect(p.switching[0].switches).toEqual([s2])
    expect(p.cables.some((k) => k.role === 'strap')).toBe(false)
    expect(p.cables.filter((k) => k.role === 'switch')).toHaveLength(1)
    removePoint(p, s2)
    expect(p.switching).toHaveLength(0)
    // both lights back on the supply, still reaching the board
    expect(roles(p)).toEqual(['feed', 'feed'])
    const g = buildGraph(p, p.circuits[0].id)
    expect(g.keys).toHaveLength(3)
    void l1
    void l2
  })

  it('keeps the route of a cable that stays when the circuit is laid out again', () => {
    const { p, put } = house()
    const l1 = put('light', 1.5, 2)
    const l2 = put('light', 3.5, 2)
    const k = between(p, l1, l2)!
    k.manual = true
    k.via = [v(2.5, 3)]
    const id = k.id
    put('switch1', 5, 3, 1.2)
    const now = between(p, l1, l2)!
    expect(now.id).toBe(id)
    expect(now.role).toBe('switched')
    expect(now.via).toEqual([v(2.5, 3)])
  })

  it('works the switching out for a project saved before it was recorded', () => {
    const { p, put } = house()
    const l1 = put('light', 1.5, 2)
    const l2 = put('light', 3.5, 2)
    const sw = put('switch1', 5, 3, 1.2)
    // as it used to be saved: every light on the supply, a drop from one of them, and no sets
    const c = p.circuits[0].id
    p.cables = [
      { id: 'k1', circuitId: c, a: { t: 'b', id: p.boards[0].id }, b: { t: 'p', id: l1 }, route: 'auto', via: [], role: 'feed' },
      { id: 'k2', circuitId: c, a: { t: 'p', id: l1 }, b: { t: 'p', id: l2 }, route: 'auto', via: [], role: 'feed' },
      { id: 'k3', circuitId: c, a: { t: 'p', id: l2 }, b: { t: 'p', id: sw }, route: 'auto', via: [], role: 'switch' },
    ]
    delete (p as Partial<Project>).switching
    deriveSwitching(p)
    expect(p.switching).toHaveLength(1)
    expect([...p.switching[0].lights].sort()).toEqual([l1, l2].sort())
    expect(lightingIssues(p, c)).toEqual([])
    // the cables that still join the same two things are the same cables, doing their new job
    expect(between(p, l1, l2)!.id).toBe('k2')
    expect(between(p, l1, l2)!.role).toBe('switched')
    expect(between(p, l2, sw)!.id).toBe('k3')
    expect(p.cables).toHaveLength(3)
  })
})

describe('hundreds of lights one after another', () => {
  it('are gone along once, and not again from the board for each of them', () => {
    const { p, b, g } = house()
    const c = addCircuit(p, p.boards[0].id, 'lights')
    for (let i = 0; i < 240; i++) {
      const last = p.points.at(-1)
      const { id } = addPoint(p, 'light', { buildingId: b.id, levelId: g.id, x: 0.5 + (i % 40) * 0.1, y: 0.5 + Math.floor(i / 40) * 0.5, h: 2.4, angle: 0 }, undefined, undefined, { circuitId: c.id })
      p.cables.push({ id: `one${i}`, circuitId: c.id, a: last ? { t: 'p', id: last.id } : { t: 'b', id: c.boardId }, b: { t: 'p', id }, route: 'auto', via: [], role: 'feed' })
    }
    const get = Map.prototype.get
    let asked = 0
    Map.prototype.get = function (k) {
      asked++
      return get.call(this, k)
    }
    const want = lightingPlan(p, c.id)
    Map.prototype.get = get
    expect(want.map((w) => [w.a.id, w.b.id])).toEqual(p.cables.map((k) => [k.a.id, k.b.id]))
    expect(asked).toBeLessThan(20000)
  })
})

describe('what goes with a switch or a light', () => {
  it('is everything in its sets, and which switch works which light', () => {
    const { p, up, put } = house()
    const [l1, l2] = [put('light', 1.5, 2), put('light', 3.5, 2)]
    const sw = put('switch1', 5, 1, 1.2)
    const other = put('light', 4, 2, 2.4, up.id)
    setLightGroup(p, l1, groupsOfSwitch(p, sw)[0].id)
    setLightGroup(p, l2, groupsOfSwitch(p, sw)[0].id)
    const all = tiedTo(p, sw)
    expect([...all.ids].sort()).toEqual([l1, l2, sw].sort())
    expect(all.ties.sort()).toEqual([[sw, l1], [sw, l2]].sort())
    // the same seen from one of the lights
    expect(tiedTo(p, l1).ties.sort()).toEqual(all.ties)
    expect(tiedTo(p, other).ids.has(sw)).toBe(false)
    // while the lights of a set are being chosen it is that set, whatever is selected
    expect(tiedTo(p, other, groupsOfSwitch(p, sw)[0].id)).toEqual(tiedTo(p, sw))
    expect(tiedTo(p, undefined)).toEqual({ ids: new Set(), ties: [] })
  })
})
