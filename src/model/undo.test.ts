import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addBoard, addCircuit, addLevel, addRoom, newProject, nextWay, removeCircuit, sameWay, setBoardPhases } from './ops'
import { rectPoly, v } from '../geom/geom'
import { useStore } from './store'

const S = () => useStore.getState()

function wired() {
  const p = newProject('Undo')
  const b = p.buildings[0]
  addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(4, 4)), 'living', 'Living')
  addLevel(p, b.id)
  const board = addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 2, h: 1.6, angle: 0 })
  const a = addCircuit(p, board.id, 'ring')
  const c = addCircuit(p, board.id, 'lighting')
  return { p, board, a, c }
}

describe('a message with a button that undoes', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useStore.setState({ project: wired().p, past: [], future: [], own: null })
  })

  it('takes back what it speaks of, and goes when it no longer can', () => {
    const id = S().project!.circuits[0].id
    // nothing done yet: nothing to undo, so nothing is said
    S().toastUndo('Deleted')
    expect(S().ui.toast).toBeUndefined()

    S().mutate((d) => removeCircuit(d, id))
    S().toastUndo('Deleted')
    expect(S().ui.toast?.undo).toBe(true)
    S().undo()
    expect(S().project!.circuits.some((c) => c.id === id)).toBe(true)
    expect(S().ui.toast).toBeUndefined()

    // after another change the button would undo that one instead
    S().mutate((d) => removeCircuit(d, id))
    S().toastUndo('Deleted')
    S().mutate((d) => void (d.name = 'Something else'))
    expect(S().ui.toast).toBeUndefined()
  })
})

describe('way numbers', () => {
  it('finds the circuits sharing one, on the same board only', () => {
    const { p, board, a, c } = wired()
    expect(sameWay(p, a)).toEqual([])
    c.way = a.way
    expect(sameWay(p, a).map((x) => x.id)).toEqual([c.id])
    expect(nextWay(p, board.id)).toBe(2)
    const other = addBoard(p, { buildingId: board.buildingId, levelId: board.levelId, x: 4, y: 2, h: 1.6, angle: 0 })
    c.boardId = other.id
    expect(sameWay(p, a)).toEqual([])
  })

  it('counts each phase of a three-phase board as a way of its own', () => {
    const { p, board, a, c } = wired()
    setBoardPhases(p, board.id, 3)
    a.phase = 'L1'
    c.way = a.way
    c.phase = 'L2'
    expect(sameWay(p, a)).toEqual([])
    c.phase = '3P'
    expect(sameWay(p, a)).toHaveLength(1)
  })
})
