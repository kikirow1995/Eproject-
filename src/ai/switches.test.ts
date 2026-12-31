import { describe, expect, it } from 'vitest'
import { groupOfLight, groupsOfSwitch } from '../model/lighting'
import { newProject } from '../model/ops'
import type { Project } from '../model/types'
import { calcAll } from '../elec/calc'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { describeFloor } from './describe'
import { lotsOn } from './wrong'
import { readPlan } from './plan'
import { refsOf } from './refs'

/** A hall with a two-gang switch, and the landing over it with a switch of its own: the lights of each floor on a circuit. */
function twoFloors(): Project {
  const p = newProject('Two floors')
  const { plan, wrong } = readPlan({
    wiring: 'wired',
    circuits: [{ name: 'Lights down', type: 'lights' }, { name: 'Lights up', type: 'lights' }],
    buildings: [
      {
        floors: [
          {
            name: 'Ground floor',
            rooms: [{ name: 'Hall', box: [0, 0, 3, 5] }, { name: 'Lounge', box: [3.1, 0, 4, 5] }],
            stairs: [{ room: 'Hall', at: [0.5, 4.5], towards: 'top' }],
            doors: [{ between: ['Hall', 'outside'], wall: 'bottom' }, { between: ['Hall', 'Lounge'] }],
            items: [{ kind: 'light', room: 'Hall', circuit: 'Lights down' }, { kind: 'switch2', room: 'Hall', wall: 'bottom', circuit: 'Lights down' }, { kind: 'light', room: 'Lounge', circuit: 'Lights down' }, { kind: 'switch1', room: 'Lounge', wall: 'left', circuit: 'Lights down' }],
            boards: [{ room: 'Hall' }],
          },
          {
            name: 'First floor',
            rooms: [{ name: 'Landing', box: [0, 0, 3, 5] }, { name: 'Bedroom', box: [3.1, 0, 4, 5] }],
            doors: [{ between: ['Landing', 'Bedroom'] }],
            items: [{ kind: 'light', room: 'Landing', circuit: 'Lights up' }, { kind: 'switch1', room: 'Landing', wall: 'left', circuit: 'Lights up' }, { kind: 'light', room: 'Bedroom', circuit: 'Lights up' }, { kind: 'switch1', room: 'Bedroom', wall: 'left', circuit: 'Lights up' }],
          },
        ],
      },
    ],
  })
  expect(wrong).toEqual([])
  buildPlan(p, plan)
  return p
}
const inRoom = (p: Project, name: string, kind: RegExp) => {
  const l = p.buildings[0].levels.find((q) => q.rooms.some((r) => r.name === name))!
  const r = l.rooms.find((q) => q.name === name)!
  const [x0, x1, y0, y1] = [Math.min(...r.poly.map((q) => q.x)), Math.max(...r.poly.map((q) => q.x)), Math.min(...r.poly.map((q) => q.y)), Math.max(...r.poly.map((q) => q.y))]
  return p.points.find((x) => x.levelId === l.id && kind.test(x.kind) && x.x >= x0 - 0.05 && x.x <= x1 + 0.05 && x.y >= y0 - 0.05 && x.y <= y1 + 0.05)!
}
const all = (p: Project) => {
  const [hall, plate, landing, up] = [inRoom(p, 'Hall', /light/), inRoom(p, 'Hall', /^switch/), inRoom(p, 'Landing', /light/), inRoom(p, 'Landing', /^switch/)]
  return { hall, plate, landing, up, name: (id?: string) => p.circuits.find((c) => c.id === id)?.name }
}

describe('what a switch works', () => {
  it('is a light for each switch on the plate, the one upstairs two-way with the switch up there', () => {
    const p = twoFloors()
    const ref = refsOf(p)
    const { hall, plate, landing, up, name } = all(p)
    expect(groupOfLight(p, landing.id)?.switches).toEqual([up.id])
    const r = applyChanges(p, [{ id: ref('item', plate.id), set: { works: [[ref('item', hall.id)], [ref('item', landing.id)]] } }])
    expect(r.wrong).toEqual([])
    const now = all(p)
    expect(groupsOfSwitch(p, plate.id)).toHaveLength(2)
    expect(groupOfLight(p, hall.id)?.switches).toEqual([plate.id])
    expect([...groupOfLight(p, landing.id)!.switches].sort()).toEqual([plate.id, up.id].sort())
    // all of a set is on one circuit: the landing comes on to the one the plate is on, and it is said
    for (const x of [now.hall, now.plate, now.landing, now.up]) expect(name(x.circuitId)).toBe('Lights down')
    expect(r.done.join()).toContain(`works ${ref('item', hall.id)}, and separately ${ref('item', landing.id)} two-way with ${ref('item', up.id)}`)
    expect(r.done.join()).toContain('put on Lights down')
    expect(now.plate.kind).toBe('switch2')
    // the bedroom stays where it was, worked by its own
    expect(name(inRoom(p, 'Bedroom', /light/).circuitId)).toBe('Lights up')
    // and everything is still wired back to the board
    expect([...calcAll(p).values()].flatMap((q) => q.issues.map((i) => i.code))).not.toContain('unreached')
    expect(lotsOn(p).on.map((f) => f.text).join()).not.toContain('no cable')
    // it is told the same back
    const l = p.buildings[0].levels.find((q) => q.name === 'First floor')!
    expect(describeFloor(p, p.buildings[0], l)).toContain(`works ${ref('item', landing.id)} two-way with ${ref('item', plate.id)}`)
  })
  it('is the same from a plain list, on a plate with a switch for each', () => {
    const p = twoFloors()
    const ref = refsOf(p)
    const { hall, plate, landing, up } = all(p)
    applyChanges(p, [{ id: ref('item', plate.id), set: { works: [ref('item', hall.id), ref('item', landing.id)] } }])
    expect(groupsOfSwitch(p, plate.id)).toHaveLength(2)
    expect(groupOfLight(p, landing.id)?.switches).toContain(up.id)
    expect(groupOfLight(p, hall.id)?.switches).toEqual([plate.id])
  })
  it('never leaves another switch working nothing without saying so', () => {
    const p = twoFloors()
    const ref = refsOf(p)
    const { landing, up } = all(p)
    const bed = inRoom(p, 'Bedroom', /^switch/)
    // two lights that another switch works, one of them asked for: it is taken off it, and the other stays
    applyChanges(p, [{ id: ref('item', up.id), set: { works: [ref('item', landing.id), ref('item', inRoom(p, 'Bedroom', /light/).id)] } }])
    expect(groupOfLight(p, landing.id)!.switches.sort()).toEqual([up.id, bed.id].sort())
    const r = applyChanges(p, [{ id: ref('item', up.id), set: { works: [] } }])
    expect(r.done.join()).toContain('works nothing now')
    expect(groupsOfSwitch(p, up.id)).toHaveLength(0)
    expect(groupOfLight(p, landing.id)!.switches).toEqual([bed.id])
    const s = applyChanges(p, [{ id: ref('item', up.id), set: { works: [ref('item', landing.id)] } }])
    expect(s.wrong).toEqual([])
    expect(groupOfLight(p, landing.id)!.switches).toEqual([up.id])
    expect(groupsOfSwitch(p, bed.id)[0].lights).toHaveLength(1)
  })
  it('goes on to the circuit of the light when it works nothing else, and says what cannot be done', () => {
    const p = twoFloors()
    const ref = refsOf(p)
    const { hall, landing, up, plate, name } = all(p)
    // the landing switch, to work the hall light and nothing else: it follows the light, and the landing is left in the dark
    const r = applyChanges(p, [{ id: ref('item', up.id), set: { works: [ref('item', hall.id)] } }])
    expect(name(p.points.find((q) => q.id === up.id)!.circuitId)).toBe('Lights down')
    expect(groupOfLight(p, hall.id)!.switches.sort()).toEqual([plate.id, up.id].sort())
    expect(r.done.join()).toContain(`${ref('item', landing.id)} has no switch now`)
    expect(applyChanges(p, [{ id: ref('item', hall.id), set: { works: [ref('item', landing.id)] } }]).wrong.join()).toContain('only a switch works something')
    expect(applyChanges(p, [{ id: ref('item', up.id), set: { works: [ref('item', plate.id)] } }]).wrong.join()).toContain('a switch does not work a')
    expect(applyChanges(p, [{ id: ref('item', up.id), set: { works: ['i:zzzz'] } }]).wrong.join()).toContain('nothing called "i:zzzz"')
  })
})
