import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addBoard, addCircuit, addLevel, addPoint, addRoom, circuitRef, duplicateCircuit, feedBoard, newProject, nextSlot, removeCircuit, sameWay, setBoardPhases, setCable, setCircuitKind, waysUsed } from './ops'
import { rectPoly, v } from '../geom/geom'
import { defaultRoof, roofForm, setPartRoof } from '../geom/roof'
import { deleteSelection } from './actions'
import { placeAuto } from './auto'
import { addCableCorners, cancelCable, finishCable, placeItem, startCable } from './placing'
import { ensureGrounds, groundsPlace } from './site'
import { onStepBack, useStore } from './store'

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
    expect(S().said).toBeUndefined()

    S().mutate((d) => removeCircuit(d, id))
    S().toastUndo('Deleted')
    expect(S().said?.undo).toBe(true)
    S().undo()
    expect(S().project!.circuits.some((c) => c.id === id)).toBe(true)
    expect(S().said).toBeUndefined()

    // after another change the button would undo that one instead
    S().mutate((d) => removeCircuit(d, id))
    S().toastUndo('Deleted')
    S().mutate((d) => void (d.name = 'Something else'))
    expect(S().said).toBeUndefined()
  })

  it('goes with what it speaks of where its button is for something else, and one with none stays its time', () => {
    const id = S().project!.circuits[0].id
    S().mutate((d) => removeCircuit(d, id))
    S().toastWith('Conservatory added', { label: 'Change it', run: () => {} })
    S().undo()
    expect(S().said).toBeUndefined()

    S().mutate((d) => removeCircuit(d, id))
    S().toast('Nothing to press')
    S().undo()
    expect(S().said?.text).toBe('Nothing to press')
  })
})

describe('Undo in the middle of a run', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    const { p, board, a } = wired()
    const at = (x: number, y: number) => ({ buildingId: board.buildingId, levelId: board.levelId, x, y, h: 0.45, angle: 0 })
    for (const [i, [x, y]] of [[1, 0], [3, 0], [4, 3]].entries()) addPoint(p, 'socket2', at(x, y), undefined, undefined, { id: `s${i + 1}`, circuitId: undefined })
    a.kind = 'radial'
    const base = S().ui
    useStore.setState({ project: p, past: [], future: [], own: null, coalesceKey: undefined, ui: { ...base, tool: 'connect', autoWire: true, activeCircuitId: a.id, cableDraft: undefined, chainFrom: undefined, cableRoute: 'auto', buildingId: board.buildingId, levelId: board.levelId } })
  })
  const s = (n: number) => ({ t: 'p' as const, id: `s${n}` })
  const joined = () => S().project!.cables.map((k) => [k.a, k.b].map((n) => (n.t === 'b' ? 'board' : n.id)).join('-'))
  const from = () => S().ui.cableDraft?.from.id
  const board = () => ({ t: 'b' as const, id: S().project!.boards[0].id })

  it('goes on from the item before the one tapped by mistake', () => {
    startCable(board())
    finishCable(s(1))
    finishCable(s(3))
    expect([joined(), from()]).toEqual([['board-s1', 's1-s3'], 's3'])
    S().undo()
    expect([joined(), from()]).toEqual([['board-s1'], 's1'])
    finishCable(s(2))
    expect(joined()).toEqual(['board-s1', 's1-s2'])
    S().undo()
    S().redo()
    expect([joined(), from()]).toEqual([['board-s1', 's1-s2'], 's2'])
  })

  it('has the corners back that were put down on the way to it', () => {
    startCable(board())
    addCableCorners([v(1, 2), v(1, 1)])
    finishCable(s(1))
    S().undo()
    expect(S().ui.cableDraft?.pts.map((q) => q.at)).toEqual([v(1, 2), v(1, 1)])
    expect(joined()).toEqual([])
  })

  it('leaves the pen up once the run has been ended', () => {
    startCable(board())
    finishCable(s(1))
    cancelCable()
    S().undo()
    expect([joined(), from()]).toEqual([[], undefined])
    // and with another tool taken up, there is nothing to go on drawing
    startCable(board())
    finishCable(s(1))
    S().setUi({ tool: 'select', cableDraft: undefined })
    S().undo()
    expect([joined(), from()]).toEqual([[], undefined])
  })

  it('wires the next item from the same place again', () => {
    startCable(board())
    finishCable(s(1))
    finishCable(s(2))
    S().setUi({ tool: 'point', autoWire: false, cableDraft: undefined, chainFrom: s(1) })
    const at = { buildingId: board().id && S().ui.buildingId, levelId: S().ui.levelId, x: 0, y: 1, h: 0.45, angle: 0 }
    placeItem('socket2', at)
    expect(S().ui.chainFrom).toBeUndefined()
    S().undo()
    expect(S().ui.chainFrom).toEqual(s(1))
    const id = placeItem('socket2', at)!
    expect(joined()).toEqual(['board-s1', 's1-s2', `s1-${id}`])
  })

  it('takes back an item put out of doors, and how its cable is run there, in one go', () => {
    S().mutate((d) => {
      ensureGrounds(d)
      placeAuto(d, 'spike-light', groundsPlace(d, v(14, 2), 0.2))
      d.cables[0].outside = 'duct'
      d.cables[0].outsideAt = 0.6
    })
    const was = JSON.stringify(S().project!.points)
    S().setUi({ tool: 'point', autoWire: true })
    placeItem('spike-light', groundsPlace(S().project!, v(18, 6), 0.2))
    expect(S().project!.cables.at(-1)).toMatchObject({ outside: 'duct', outsideAt: 0.6 })
    S().undo()
    expect(JSON.stringify(S().project!.points)).toBe(was)
  })
})

describe('way numbers', () => {
  it('finds the circuits sharing one, on the same board only', () => {
    const { p, board, a, c } = wired()
    expect(sameWay(p, a)).toEqual([])
    c.way = a.way
    expect(sameWay(p, a).map((x) => x.id)).toEqual([c.id])
    expect(nextSlot(p, board.id)).toEqual({ way: 2, phase: 'L1' })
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

  /** A board with nothing on it, and circuits put on by hand. */
  function board3() {
    const p = newProject('t')
    const at = { buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 0, y: 0, h: 1.6, angle: 0 }
    const board = addBoard(p, at, { phases: 3, ways: 4 })
    const refs = () => p.circuits.filter((c) => c.boardId === board.id).map((c) => circuitRef(p, c))
    return { p, at, board, refs }
  }

  it('fills all three phases of a way before going on to the next', () => {
    const { p, board, refs } = board3()
    for (let i = 0; i < 4; i++) addCircuit(p, board.id, 'radial20')
    expect(refs()).toEqual(['1L1', '1L2', '1L3', '2L1'])
    expect(waysUsed(p, board)).toEqual({ used: 4, of: 12 })
    // a three-phase circuit wants a way to itself, and what comes after fills in round it
    addCircuit(p, board.id, 'motor', { phase: '3P' })
    addCircuit(p, board.id, 'radial20')
    expect(refs().slice(4)).toEqual(['3', '2L2'])
    expect(waysUsed(p, board).used).toBe(8)
    expect(nextSlot(p, board.id, 'L3')).toEqual({ way: 2, phase: 'L3' })
  })

  it('keeps the order of the ways when a board changes to three phases, and puts them back as they were', () => {
    const { p, a, c, board } = wired()
    const more = [addCircuit(p, board.id, 'radial20'), addCircuit(p, board.id, 'radial20')]
    a.way = 1
    c.way = 2
    more[0].way = 4
    more[1].way = 6
    const ways = () => p.circuits.map((x) => x.way)
    const was = ways()
    setBoardPhases(p, board.id, 3)
    expect([a, c, ...more].map((x) => circuitRef(p, x))).toEqual(['1L1', '1L2', '2L1', '2L3'])
    expect(p.circuits.every((x) => sameWay(p, x).length === 0)).toBe(true)
    expect(setBoardPhases(p, board.id, 1)).toBe(0)
    expect(ways()).toEqual(was)
  })

  it('says how many three-phase circuits had to go onto one phase, and puts the feeder back too', () => {
    const { p, at, board } = board3()
    addCircuit(p, board.id, 'motor', { phase: '3P' })
    const sub = addBoard(p, { ...at, x: 9 }, { phases: 3 })
    const feeder = addCircuit(p, board.id, 'submain')
    feedBoard(p, sub.id, feeder.id)
    expect(feeder.phase).toBe('3P')
    // on a way of its own
    expect(sameWay(p, feeder)).toEqual([])
    addCircuit(p, sub.id, 'motor', { phase: '3P' })
    expect(setBoardPhases(p, sub.id, 1)).toBe(1)
    expect(feeder.phase).toBe('L1')
  })

  it('makes a copy that starts from scratch', () => {
    const { p, a } = wired()
    Object.assign(a, { lengthOverride: 40, notes: 'Behind the units', cut: ['x'], test: { zs: 0.4 } })
    const copy = duplicateCircuit(p, a.id)!
    expect(copy).toMatchObject({ kind: a.kind, csa: a.csa, notes: '', test: {} })
    expect(copy.lengthOverride).toBeUndefined()
    expect(copy.cut).toBeUndefined()
    expect(sameWay(p, copy)).toEqual([])
    expect(p.points.some((x) => x.circuitId === copy.id)).toBe(false)
    // and its device is its own
    copy.ocpd.rating = 6
    expect(a.ocpd.rating).not.toBe(6)
  })
})

describe('changing a circuit', () => {
  it('brings the earth that comes with the cable', () => {
    const { p, board } = wired()
    const c = addCircuit(p, board.id, 'motor', { cable: 'swa90', csa: 2.5, cpc: 2.5 })
    setCable(c, { csa: 16 })
    expect(c.cpc).toBe(16)
    setCable(c, { cpc: 10 })
    expect(c).toMatchObject({ csa: 16, cpc: 10 })
    // the same again changes nothing
    setCable(c, { csa: 16 })
    expect(c.cpc).toBe(10)
    setCable(c, { cable: 'te', csa: 2.5 })
    expect(c.cpc).toBe(1.5)
  })

  it('ties the switches to the lights when it becomes a lighting circuit', () => {
    const p = newProject('t')
    const at = (x: number, y: number) => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y, h: 2.4, angle: 0 })
    addRoom(p, p.buildings[0].id, p.buildings[0].levels[0].id, rectPoly(v(0, 0), v(4, 4)), 'living', 'Lounge')
    const board = addBoard(p, at(0, 0))
    const c = addCircuit(p, board.id, 'radial20')
    const lamp = addPoint(p, 'light', at(2, 2), c.id)
    const sw = addPoint(p, 'switch1', at(3.9, 1), c.id)
    setCircuitKind(p, c.id, 'lighting')
    expect(c.kind).toBe('lighting')
    expect(p.switching.some((g) => g.lights.includes(lamp.id) && g.switches.includes(sw.id))).toBe(true)
    expect(p.cables.some((k) => k.role === 'switch' || k.role === 'switched')).toBe(true)
  })
})

describe('undo and an issued certificate', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useStore.setState({ project: wired().p, past: [], future: [], own: null })
  })

  it('steps back past the day it was issued without calling it back in, and says so once', async () => {
    const { newCertificate } = await import('../certs/autofill')
    const { issueCert } = await import('../certs/life')
    const { FORM } = await import('../certs/forms')
    S().mutate((d) => void d.certificates.unshift(newCertificate('eic', d, S().settings)))
    const id = S().project!.certificates[0].id
    S().mutate((d) => issueCert(d, id, S().settings, FORM.eic))
    const issued = S().project!.certificates[0]
    S().mutate((d) => void (d.name = 'Changed'))
    S().undo()
    expect([S().project!.name, S().project!.certificates[0]]).toEqual(['Undo', issued])
    expect(S().said?.text ?? '').not.toContain('stays issued')
    S().undo()
    expect(S().project!.certificates).toEqual([issued])
    expect(S().said?.text).toContain('stays issued')
    S().undo()
    expect(S().project!.certificates).toEqual([issued])
    S().redo()
    S().redo()
    S().redo()
    expect([S().project!.name, S().project!.certificates]).toEqual(['Changed', [issued]])
    // taken out on purpose, it can be taken out again after an undo
    S().mutate((d) => void (d.certificates = []))
    S().undo()
    expect(S().project!.certificates).toEqual([issued])
    S().redo()
    expect(S().project!.certificates).toEqual([])
  })
})

describe('one drag, one step back', () => {
  const board = () => S().project!.boards[0]
  beforeEach(() => {
    vi.useFakeTimers()
    useStore.setState({ project: wired().p, past: [], future: [], undone: [], own: null, coalesceKey: undefined })
  })
  const drag = (key: string, x: number) =>
    S().mutate(
      (d) => {
        d.boards[0].x += x
      },
      key,
      true,
    )

  it('is worked out from where it began however slow it is, and is one thing to undo', () => {
    const was = board().x
    drag('drag:1', 1)
    vi.advanceTimersByTime(5000)
    drag('drag:1', 2)
    expect(board().x).toBe(was + 2)
    expect(S().past).toHaveLength(1)
    // the next drag is one of its own, however soon it comes
    drag('drag:2', 1)
    expect(S().past).toHaveLength(2)
    S().undo()
    expect(board().x).toBe(was + 2)
    S().undo()
    expect(board().x).toBe(was)
  })

  it('leaves nothing behind when it is called off, and what had been undone can still be redone', () => {
    const was = board().x
    drag('drag:1', 1)
    S().undo()
    expect(S().future).toHaveLength(1)
    drag('drag:2', 3)
    S().takeBack('drag:2')
    expect(board().x).toBe(was)
    expect(S().past).toHaveLength(0)
    S().redo()
    expect(board().x).toBe(was + 1)
  })

  it('leaves nothing to undo when it ends where it began', () => {
    drag('drag:1', 1)
    drag('drag:1', 0)
    expect(S().past).toHaveLength(0)
  })

  it('changes nothing while the hand has not got as far as the next place', () => {
    const was = board().x
    drag('drag:1', 1)
    const one = S().project
    vi.advanceTimersByTime(2000)
    drag('drag:1', 1)
    expect(S().project).toBe(one)
    drag('drag:1', 2)
    expect(board().x).toBe(was + 2)
    drag('drag:1', 1)
    expect(board().x).toBe(was + 1)
    // the same again in another drag is a move of its own
    drag('drag:2', 1)
    expect(board().x).toBe(was + 2)
    S().undo()
    S().undo()
    expect(board().x).toBe(was)
  })

  it('does not call off a change that came after it', () => {
    drag('drag:1', 1)
    S().mutate((d) => void (d.name = 'Later'))
    S().takeBack('drag:1')
    expect(S().project!.name).toBe('Later')
    expect(S().past).toHaveLength(2)
  })
})

describe('undo part-way through drawing', () => {
  it('takes back the last corner before it takes back anything that is done', () => {
    vi.useFakeTimers()
    useStore.setState({ project: wired().p, past: [], future: [], own: null, coalesceKey: undefined })
    const was = S().project!.name
    S().mutate((d) => void (d.name = 'Changed'))
    let corners = 2
    const stop = onStepBack(() => {
      if (!corners) return false
      corners--
      return true
    })
    S().undo()
    S().undo()
    expect(corners).toBe(0)
    expect(S().project!.name).toBe('Changed')
    S().undo()
    expect(S().project!.name).toBe(was)
    S().redo()
    corners = 1
    stop()
    S().undo()
    expect(corners).toBe(1)
    expect(S().project!.name).toBe(was)
  })
})

describe('a roof picked in 3D and taken off', () => {
  const started = () => {
    vi.useFakeTimers()
    const p = newProject('Roofs')
    const b = p.buildings[0]
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(6, 5)), 'living', 'Living room')
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(6, 0), v(9, 4)), 'kitchen', 'Kitchen')
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(6, 5)), 'bedroom', 'Bedroom')
    b.roof = defaultRoof('gable')
    useStore.setState({ project: p, past: [], future: [], own: null, coalesceKey: undefined, said: undefined })
    const parts = () => roofForm(S().project!.buildings[0])?.parts ?? []
    return { b, parts, low: parts().findIndex((x) => !x.main), main: parts().findIndex((x) => x.main) }
  }

  it('takes the whole of it off where it is the main one, and brings it back with one Undo', async () => {
    const { b, parts, main } = started()
    expect(parts().map((x) => x.title).sort()).toEqual(['First floor roof', 'Ground floor roof'])
    S().select({ t: 'roof', id: b.id, part: main })
    await deleteSelection()
    expect(parts()).toEqual([])
    expect(S().ui.selection).toBeNull()
    S().undo()
    expect(parts()).toHaveLength(2)
  })

  it('goes back to the one worked out for a lower part, and says so where there is nothing to go back to', async () => {
    const { b, parts, low } = started()
    const own = parts()[low].roof.kind
    S().mutate((d) => setPartRoof(d.buildings[0], roofForm(d.buildings[0])!.parts[low], defaultRoof('flat')))
    expect(parts()[low].roof.kind).toBe('flat')
    await deleteSelection({ t: 'roof', id: b.id, part: low })
    expect(parts()[low].roof.kind).toBe(own)
    const before = S().past.length
    await deleteSelection({ t: 'roof', id: b.id, part: low })
    expect(S().past).toHaveLength(before)
    expect(S().said?.text).toMatch(/goes with the building’s main roof/)
  })
})

describe('what is selected when an undo takes it away', () => {
  it('is let go of, so that Delete has nothing to take out', async () => {
    vi.useFakeTimers()
    const { p } = wired()
    useStore.setState({ project: p, past: [], future: [], own: null, coalesceKey: undefined })
    const at = { buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 1, y: 1, h: 0.45, angle: 0 }
    let id = ''
    S().mutate((d) => {
      id = addPoint(d, 'socket2', at).id
    })
    S().select({ t: 'point', id })
    S().undo()
    expect(S().ui.selection).toBeNull()
    await deleteSelection({ t: 'point', id })
    expect(S().said?.undo).toBeFalsy()
    expect(S().future).toHaveLength(1)
  })
})
