import { beforeEach, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { addBoard, addCircuit, addLevel, addPoint, addRoom, newProject } from '../model/ops'
import { useStore } from '../model/store'
import { takeUp } from './Dock'
import { openStorey, placeOn, showCircuit, wireOn } from './onPlan'

const S = () => useStore.getState()
const base = S().ui

/** A house of two storeys with a board and a circuit of sockets, open on the ground floor. */
function open() {
  const p = newProject('Where')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Living room')
  const up = addLevel(p, b.id)!
  const at = { buildingId: b.id, levelId: g.id }
  const board = addBoard(p, { ...at, x: 5, y: 2, h: 1.6, angle: Math.PI })
  const ring = addCircuit(p, board.id, 'ring')
  addPoint(p, 'socket2', { ...at, x: 1, y: 0, h: 0.45, angle: Math.PI / 2 }, ring.id)
  useStore.setState({ project: p, past: [], future: [], own: null, ui: { ...base, tab: 'model', ...at } })
  return { b, g, up, ring }
}

describe('working in 3D and on foot', () => {
  beforeEach(() => void open())

  it('goes on in the view that somebody is in, and starts on the plan for somebody from another page', () => {
    const { ring } = open()
    for (const mode of ['3d', 'walk', '2d'] as const) {
      S().setUi({ mode })
      wireOn(ring.id)
      expect(S().ui).toMatchObject({ mode, tool: 'connect', activeCircuitId: ring.id })
      placeOn(ring.id)
      expect(S().ui).toMatchObject({ mode, tool: 'point' })
    }
    S().setUi({ tab: 'circuits', mode: '3d' })
    wireOn(ring.id)
    expect(S().ui).toMatchObject({ tab: 'model', mode: '2d' })
  })

  it('shows a circuit by itself and all of it, with nothing of what it was come to from left over it', () => {
    const { ring } = open()
    S().select({ t: 'board', id: S().project!.boards[0].id })
    S().setUi({ tab: 'circuits', circuitDetail: ring.id })
    const was = S().ui.fitNonce
    showCircuit(ring.id)
    expect(S().ui).toMatchObject({ tab: 'model', solo: ring.id, activeCircuitId: ring.id, selection: null })
    expect(S().ui.fitNonce).not.toBe(was)
    showCircuit(ring.id, { diagram: true })
    expect(S().ui).toMatchObject({ solo: ring.id, diagram: true })
  })

  it('has every tool in the view that is open, but for a plot of ground, which is seen from above', () => {
    S().setUi({ mode: 'walk' })
    for (const tool of ['wall', 'room', 'poly', 'door', 'window', 'stairs', 'point', 'connect', 'note', 'obs', 'asset', 'ground', 'measure'] as const) {
      takeUp(tool)
      expect(S().ui).toMatchObject({ mode: 'walk', tool })
    }
    takeUp('site')
    expect(S().ui).toMatchObject({ mode: '3d', tool: 'site' })
  })

  it('puts away what was said about the last thing done, with its Undo, when the next is begun', () => {
    const { b, g } = open()
    S().mutate((d) => void addRoom(d, b.id, g.id, rectPoly(v(5, 0), v(8, 4)), 'kitchen'))
    S().toastUndo('Room added')
    takeUp('select')
    expect(S().said).toMatchObject({ text: 'Room added', undo: true })
    takeUp('wall')
    expect(S().said).toBeUndefined()
  })

  it('cuts the building away to a storey that is opened to work on', () => {
    const { b, up } = open()
    S().setUi({ mode: '3d', tool: 'wall' })
    S().setLayers({ allLevels: true })
    openStorey(b.id, up.id)
    expect(S().ui).toMatchObject({ mode: '3d', levelId: up.id, tool: 'select', selection: null })
    expect(S().ui.layers.allLevels).toBe(false)
  })
})
