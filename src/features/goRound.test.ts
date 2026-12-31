// Going round what the app has pointed out: to the very place of each, in the view somebody is in, and back to what was on show.

import { beforeEach, describe, expect, it } from 'vitest'
import type { Fault } from '../elec/faults'
import { rectPoly, v } from '../geom/geom'
import { addBoard, addCircuit, addLevel, addPoint, addRoom, connect, newProject } from '../model/ops'
import { useStore } from '../model/store'
import { spotOf } from './answer'
import { goRound, goStop, leaveRound, spotsOf } from './goRound'

const S = () => useStore.getState()
const base = S().ui

/** A house of two storeys: sockets below, a light above. */
function open() {
  const p = newProject('Where')
  const [b] = p.buildings
  const [g] = b.levels
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(8, 6)), 'living', 'Living room')
  const up = addLevel(p, b.id)!
  addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(8, 6)), 'bedroom', 'Bedroom')
  const at = { buildingId: b.id, levelId: g.id }
  const board = addBoard(p, { ...at, x: 4, y: 0, h: 1.6, angle: 0 })
  const ring = addCircuit(p, board.id, 'radial20', { name: 'Sockets' })
  const socket = addPoint(p, 'socket2', { ...at, x: 1, y: 0, h: 0.45, angle: 0 }, ring.id)
  connect(p, ring.id, { t: 'b', id: board.id }, { t: 'p', id: socket.id })
  const cable = p.cables.at(-1)!
  const lamp = addPoint(p, 'light', { buildingId: b.id, levelId: up.id, x: 5, y: 4, h: 2.4, angle: 0 })
  useStore.setState({ project: p, past: [], future: [], own: null, ui: { ...base, screen: 'project', tab: 'notes', ...at } })
  const line = (key: string, more: Partial<Fault>): Fault => ({ key, kind: key.slice(0, 2), level: 'warn', group: 'place', title: key, text: '', where: '', ...more })
  return {
    b,
    g,
    up,
    ring,
    cable,
    /** The socket, the lamp upstairs, a cable, and one that is about a circuit as a whole. */
    faults: [
      line('pz:1', { target: { t: 'point', id: socket.id } }),
      line('pc:1', { target: { t: 'point', id: lamp.id } }),
      line('cx:1', { group: 'wiring', target: { t: 'cable', id: cable.id }, circuitId: ring.id }),
      line('zs:1', { group: 'test', target: { t: 'circuit', id: ring.id }, circuitId: ring.id }),
    ],
  }
}
let has: ReturnType<typeof open>
beforeEach(() => void (has = open()))

describe('going round them', () => {
  it('goes to the first at once, on its own storey, and marks it', () => {
    const { faults, up } = has
    goRound([[faults[1]], [faults[0]]])
    expect(S().ui).toMatchObject({ tab: 'model', levelId: up.id, looking: { i: 0, stops: [['pc:1'], ['pz:1']], at: [faults[1].target] } })
    // the view has somewhere to go
    expect(S().ui.focus?.p).toMatchObject({ x: 5, y: 4 })
  })

  it('stays in the view that the drawing was last looked at in: the plan, 3D or on foot', () => {
    const { faults } = has
    for (const mode of ['2d', '3d', 'walk'] as const) {
      S().setUi({ mode, tab: 'notes', looking: undefined })
      goRound(faults.map((f) => [f]))
      for (const i of [0, 1, 2, 3]) {
        goStop(faults.map((f) => [f.key]), i, [faults[i]])
        expect([S().ui.mode, S().ui.tab, S().ui.looking!.i]).toEqual([mode, 'model', i])
      }
      leaveRound()
    }
    goRound([[faults[0]]], 'walk')
    expect(S().ui.mode).toBe('walk')
  })

  it('has a cable by itself, with only its own circuit there, and all of it back at the next', () => {
    const { faults, cable, ring } = has
    const was = S().ui.layers
    goRound(faults.map((f) => [f]))
    goStop(S().ui.looking!.stops, 2, [faults[2]])
    expect(S().ui).toMatchObject({ solo: ring.id, highlightCables: [cable.id], layers: { cables: true, points: true } })
    goStop(S().ui.looking!.stops, 0, [faults[0]])
    expect(S().ui.solo).toBeUndefined()
    expect(S().ui.highlightCables).toEqual(base.highlightCables)
    expect(S().ui.layers).toEqual(was)
  })

  it('has the view go to where the ring is on a cable, and not to one end of it', () => {
    const { faults } = has
    goRound([[faults[2]]])
    const ring = spotOf(S().project!, S().ui.looking!.at?.[0])!
    expect(S().ui.focus?.p).toEqual({ x: ring.x, y: ring.y })
    // somewhere along it: the board that it starts from is at 4, 0
    expect(S().ui.focus?.p).not.toEqual({ x: 4, y: 0 })
    // one that is spoken of at a place of its own is gone to there
    leaveRound()
    goRound([[{ ...faults[2], target: { t: 'cable', id: has.cable.id, at: { buildingId: has.b.id, levelId: has.g.id, x: 2, y: 0.5, h: 1 } } }]])
    expect(S().ui.focus?.p).toEqual({ x: 2, y: 0.5 })
  })

  it('shows all of a storey that is spoken of as a whole', () => {
    const { faults, up } = has
    const was = S().ui.fitNonce ?? 0
    goRound([[{ ...faults[0], target: { t: 'level', id: up.id } }], [faults[1]]])
    expect(S().ui).toMatchObject({ levelId: up.id, fitNonce: was + 1 })
    goStop(S().ui.looking!.stops, 1, [faults[1]])
    expect(S().ui.fitNonce).toBe(was + 1)
  })

  it('marks every place that one answer is given for', () => {
    const { faults } = has
    goRound([faults.slice(0, 2)])
    expect(S().ui.looking!.at).toEqual(spotsOf(faults.slice(0, 2)))
    expect(S().ui.looking!.at).toHaveLength(2)
  })

  it('leaves the drawing as it was found, and goes on to the page that is asked for', () => {
    const { faults, ring } = has
    S().setUi({ hidden: { [ring.id]: true }, layers: { ...S().ui.layers, cables: false } })
    const { hidden, layers, solo, highlightCables } = S().ui
    goRound(faults.map((f) => [f]))
    goStop(S().ui.looking!.stops, 2, [faults[2]])
    expect(S().ui.layers.cables).toBe(true)
    leaveRound({ tab: 'notes', noteShow: 'fault' })
    expect(S().ui).toMatchObject({ tab: 'notes', noteShow: 'fault', hidden, solo, highlightCables, layers })
    expect(S().ui.looking).toBeUndefined()
    // and once more is nothing at all
    const now = S().ui
    leaveRound({ tab: 'model' })
    expect(S().ui).toBe(now)
  })

  it('shows the storey in 3D that a circuit starts on, where its mark is, and not that of the first thing on it', () => {
    const { g, up } = has
    const board = S().project!.boards[0]
    let lights = ''
    S().mutate((d) => {
      const c = addCircuit(d, board.id, 'lighting', { name: 'Lights' })
      d.points.at(-1)!.circuitId = lights = c.id
    })
    const about: Fault = { key: 'zs:2', kind: 'zs', level: 'warn', group: 'test', title: 'Lights', text: '', where: '', target: { t: 'circuit', id: lights }, circuitId: lights }
    goRound([[about]], '3d')
    expect(S().ui).toMatchObject({ mode: '3d', levelId: g.id, solo: lights, target: { t: 'circuit', id: lights, at: { levelId: g.id, x: board.x, y: board.y } } })
    leaveRound({ tab: 'notes' })
    // on the plan it is where there is some of it to be seen
    goRound([[about]], '2d')
    expect(S().ui).toMatchObject({ mode: '2d', levelId: up.id, solo: lights })
  })

  it('passes over what is nowhere on the drawing, as a date on a certificate is not', () => {
    const { faults } = has
    const date: Fault = { key: 'q:c1:date', kind: 'q:date', level: 'warn', group: 'cert', title: 'EICR 12', text: '', where: '', cert: { id: 'c1', at: 'date' } }
    goRound([[date], [faults[0]]])
    expect(S().ui.looking).toMatchObject({ i: 0, stops: [[faults[0].key]] })
    leaveRound({ tab: 'notes' })
    goRound([[date]])
    expect(S().ui.looking).toBeUndefined()
    expect(S().ui.tab).toBe('notes')
  })

  it('goes back to the list as it was left, with the way back that it had for whoever came to it from elsewhere', () => {
    const { faults } = has
    const from = { label: 'Certiphase', ui: { screen: 'jobs' as const } }
    S().setUi({ from })
    goRound([[faults[0]], [faults[1]]])
    expect(S().ui.from?.label).toBe('Notes')
    goStop(S().ui.looking!.stops, 1, [faults[1]])
    leaveRound({ tab: 'notes', noteShow: 'fault' })
    expect(S().ui).toMatchObject({ tab: 'notes', from })
    // and the next time, when they came to it from nowhere in particular, there is none
    S().setUi({ from: undefined })
    goRound([[faults[0]]])
    leaveRound({ tab: 'notes' })
    expect(S().ui.from).toBeUndefined()
  })

  it('does not begin where there is nothing to go to', () => {
    goRound([])
    expect(S().ui.looking).toBeUndefined()
    expect(S().ui.tab).toBe('notes')
  })

  it('writes nothing on the job', () => {
    const { faults } = has
    const p = S().project
    goRound(faults.map((f) => [f]))
    for (const i of [1, 2, 3]) goStop(S().ui.looking!.stops, i, [faults[i]])
    leaveRound()
    expect(S().project).toBe(p)
    expect(S().past).toEqual([])
  })

  it('is over once another job is opened', async () => {
    goRound([[has.faults[0]]])
    await S().importProject(newProject('Another')).catch(() => undefined)
    expect(S().ui.looking).toBeUndefined()
  })
})
