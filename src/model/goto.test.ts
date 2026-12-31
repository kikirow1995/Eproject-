import { beforeEach, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { placeAuto } from './auto'
import { addAsset, addBoard, addCircuit, addPoint, addRoom, connect, newProject } from './ops'
import { useStore, type Target } from './store'

const ui = () => useStore.getState().ui
const go = (t: Target['t'], id: string) => useStore.getState().goTo({ t, id })

/** A room with a consumer unit, a socket and a light on a circuit each, and a table. */
function job() {
  const p = newProject('Shown')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(6, 4)), 'living')
  const at = { buildingId: b.id, levelId: l.id, x: 2, y: 0, h: 0.45, angle: Math.PI / 2 }
  const board = addBoard(p, { ...at, x: 5, h: 1.6 })
  const { pointId } = placeAuto(p, 'socket2', at)
  const lights = addCircuit(p, board.id, 'lights')
  const light = addPoint(p, 'light', { ...at, y: 2, h: 2.4 }, lights.id)
  connect(p, lights.id, { t: 'b', id: board.id }, { t: 'p', id: light.id })
  const table = addAsset(p, { ...at, y: 2, h: 0 }, 'Table', 'other')
  p.observations.push({ ...at, id: 'seen', ref: '1', text: 'Cracked', code: 'C2', photos: [], resolved: false } as unknown as (typeof p.observations)[number])
  return { p, board, socket: p.points.find((x) => x.id === pointId)!, light, lights, table }
}

describe('going to something', () => {
  let j: ReturnType<typeof job>
  const before = ui()
  beforeEach(() => {
    j = job()
    const off = { ...before.layers, points: false, cables: false, obs: false, assets: false, furniture: false }
    useStore.setState({ project: j.p, ui: { ...before, screen: 'project', tab: 'notes', buildingId: j.p.buildings[0].id, levelId: j.p.buildings[0].levels[0].id, layers: off, hidden: {}, solo: undefined } })
  })

  it('has it there to be seen, though its sort had been put out of sight, and leaves the rest as it was', () => {
    const off = ui().layers
    const mine = j.p.cables.find((k) => k.circuitId === j.socket.circuitId)!
    for (const [t, id, layer] of [['point', j.socket.id, 'points'], ['cable', mine.id, 'cables'], ['obs', 'seen', 'obs'], ['asset', j.table.id, 'assets']] as const) {
      useStore.setState((s) => ({ ui: { ...s.ui, layers: off } }))
      go(t, id)
      expect(ui().layers, t).toEqual({ ...off, [layer]: true })
      expect(ui().selection, t).toEqual({ t, id })
    }
    // nothing hides a board
    useStore.setState((s) => ({ ui: { ...s.ui, layers: off } }))
    go('board', j.board.id)
    expect(ui().layers).toEqual(off)
  })

  it('has it there though its circuit had been, or another was being looked at by itself', () => {
    useStore.setState((s) => ({ ui: { ...s.ui, hidden: { [j.lights.id]: true, [j.socket.circuitId!]: true } } }))
    go('point', j.light.id)
    expect(ui().hidden).toEqual({ [j.lights.id]: false, [j.socket.circuitId!]: true })
    useStore.setState((s) => ({ ui: { ...s.ui, solo: j.lights.id } }))
    go('point', j.light.id)
    expect(ui().solo).toBe(j.lights.id)
    go('point', j.socket.id)
    expect(ui().solo).toBeUndefined()
    expect(ui().hidden[j.socket.circuitId!]).toBe(false)
  })
})
