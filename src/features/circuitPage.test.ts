// What is said on a circuit's own page, and beside what is on it. Whoever is doing the job is told what is still to be done to it and what
// does not look right. A customer who opens the same page has the working, and nothing that says that there is more to it.
import { createElement, type FunctionComponent, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addBoard, addCircuit, addPoint, closeRing, connect, feedBoard, newProject } from '../model/ops'
import { clientCopy, defaultShare } from '../model/share'
import { type UI, useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { CircuitEditor } from './CircuitEditor'
import { Circuits } from './CircuitsTab'
import { DiagramHud } from './Diagram'
import { InfoBody } from './InfoCard'
import { CircuitsPanel } from './ModelTab'
import { TestTab } from './TestTab'
import { RingOffer, RingOpen } from './Wiring'

// a dialog goes at the very end of the page: here it is drawn where it is
vi.mock('react-dom', async (all) => ({ ...(await all<typeof import('react-dom')>()), createPortal: (x: ReactNode) => x }))
beforeEach(() => void vi.stubGlobal('document', { querySelector: () => null }))
afterEach(() => vi.unstubAllGlobals())

const BLANK = useStore.getInitialState().ui
/** What is drawn, with what is said on it where a finger rests. */
const drawn = <T extends object>(p: Project, page: FunctionComponent<T>, props: T, ui: Partial<UI> = {}): string => {
  // what is drawn into a string is drawn from what the store began with
  Object.assign(useStore.getInitialState(), { project: p, ui: { ...BLANK, ...ui } })
  useStore.setState({ project: p })
  return renderToStaticMarkup(createElement(page, props))
}
/** The words on it. */
const words = <T extends object>(p: Project, page: FunctionComponent<T>, props: T, ui?: Partial<UI>): string => drawn(p, page, props, ui).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/** The same drawn on a phone. */
const onPhone = (draw: () => string): string => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
  const got = draw()
  vi.stubGlobal('window', undefined)
  return got
}
const theirs = (p: Project) => clientCopy(p, { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' }, { ...defaultShare(), readings: true, remarks: true })

/** A ring that is not back at its board, a radial that goes round and comes back to it, and a ring with one of its cables gone. */
function rings() {
  const p = newProject('A job')
  const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
  const at = (x: number, y: number) => ({ buildingId: b.id, levelId: l.id, x, y, h: 0.45, angle: 0 })
  const board = addBoard(p, at(0, 0))
  const run = (kind: string, y: number) => {
    const c = addCircuit(p, board.id, kind, { name: `Sockets ${y}` })
    return { id: c.id, s: [2, 5, 8].map((x) => addPoint(p, 'socket2', at(x, y), c.id)) }
  }
  const [open, round, gap] = [run('ring', 1), run('radial20', 4), run('ring', 7)]
  connect(p, round.id, { t: 'p', id: round.s[2].id }, { t: 'b', id: board.id })
  closeRing(p, gap.id)
  const [one, two] = gap.s.map((x) => x.id)
  p.cables = p.cables.filter((k) => ![k.a.id, k.b.id].every((id) => id === one || id === two))
  return { p, open: open.id, round: round.id, gap: gap.id }
}

describe('what a circuit carries', () => {
  it('goes by the board that it goes to, and offers that beside a figure that somebody typed in', () => {
    const p = newProject('A job')
    const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
    const at = (x: number) => ({ buildingId: b.id, levelId: l.id, x, y: 0, h: 1.5, angle: 0 })
    const [main, far] = [addBoard(p, at(0)), addBoard(p, at(20))]
    const c = addCircuit(p, main.id, 'submain')
    c.ocpd = { ...c.ocpd, rating: 32 }
    feedBoard(p, far.id, c.id)
    const box = () => {
      const got = drawn(p, CircuitEditor, { id: c.id, onClose: () => {} })
      return { usual: /placeholder="([^"]*)"/.exec(got.slice(got.lastIndexOf('Design current Ib')))?.[1], says: got.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') }
    }
    expect(box().usual).toBe('32 (its device)')
    addCircuit(p, far.id, 'radial20')
    expect(box().usual).toBe('20 (what it feeds)')
    expect(box().says).not.toContain('Go by that')
    // one from when each of them began with 50 A of its own
    c.ib = 50
    expect(box().says).toContain('What it feeds comes to 20.0 A Go by that')
  })
})

describe('a circuit that is not finished', () => {
  const page = (p: Project, id: ID) => words(p, CircuitEditor, { id, onClose: () => {} })
  const SAID = { open: 'This ring is not back at the board yet.', round: 'This radial is wired as a ring.', gap: 'This ring has a gap in it.' } as const

  it('says so to whoever is doing the job', () => {
    const x = rings()
    for (const k of ['open', 'round', 'gap'] as const) {
      expect(page(x.p, x[k])).toContain(SAID[k])
      expect(page(x.p, x[k])).toMatch(/ Checks .* Working /)
    }
    expect(words(x.p, RingOpen, { circuitId: x.open })).toContain(SAID.open)
    expect(words(x.p, RingOffer, { circuitId: x.round })).toContain(SAID.round)
  })

  it('says nothing of it to a customer, who has the working and no heading with nothing under it', () => {
    const x = rings()
    const p = theirs(x.p)
    for (const k of ['open', 'round', 'gap'] as const) {
      const got = page(p, x[k])
      expect(got).toMatch(/ Working .*Current-carrying capacity/)
      expect(got).not.toMatch(/ Checks |not back at|wired as a ring|a gap in it|back to the board|Join the two ends|It is fine|put right/)
    }
    expect(words(p, RingOpen, { circuitId: x.open })).toBe('')
    expect(words(p, RingOffer, { circuitId: x.round })).toBe('')
  })
})

/** What gives it away: a word for it, or the colour of it. */
const TELLS = /--bad|--warn|chip (bad|warn|ok)|issue (fail|warn)|bad-text|[Nn]ot wired|not joined|on a circuit|Fails a check|Has a warning|not measured|, not \d|Check this wiring|joined up/

describe('what opens by a press', () => {
  /** A ring that reads far too high, with an expected figure that nobody has measured, one socket that no cable goes to and one on no circuit; a light with its switch; a second board whose sub-main is not wired; and a ring that is whole, read with its ends joined across. */
  function read() {
    const { p, open: id } = rings()
    const c = p.circuits.find((x) => x.id === id)!
    const [first, second, lost] = p.points.filter((x) => x.circuitId === id)
    Object.assign(c.test, { r1: 9, r1r2: 0.3, expected: ['r1r2'] })
    Object.assign(first.test, { r1r2: 7, zs: 9 })
    Object.assign(second.test, { r1r2: 0.3, expected: ['r1r2'] })
    p.cables = p.cables.filter((k) => k.a.id !== lost.id && k.b.id !== lost.id)
    const loose = addPoint(p, 'socket1', { buildingId: first.buildingId, levelId: first.levelId, x: 11, y: 1, h: 0.45, angle: 0 })
    delete loose.circuitId
    const lights = addCircuit(p, c.boardId, 'lights', { name: 'Lights' })
    for (const [kind, x] of [['light', 2], ['switch1', 4]] as const) addPoint(p, kind, { buildingId: first.buildingId, levelId: first.levelId, x, y: 3, h: kind === 'light' ? 2.4 : 1.2, angle: 0 }, lights.id)
    const whole = addCircuit(p, c.boardId, 'ring', { name: 'Upstairs' })
    const [near] = [2, 5].map((x) => addPoint(p, 'socket2', { buildingId: first.buildingId, levelId: first.levelId, x, y: 9, h: 0.45, angle: 0 }, whole.id))
    closeRing(p, whole.id)
    near.test.ringLN = 9
    const sub = addCircuit(p, c.boardId, 'submain', { name: 'To the workshop' })
    const far = addBoard(p, { buildingId: first.buildingId, levelId: first.levelId, x: 12, y: 0, h: 1.4, angle: 0 })
    far.fedBy = sub.id
    const beyond = addCircuit(p, far.id, 'radial20', { name: 'Workshop sockets' })
    addPoint(p, 'socket2', { buildingId: first.buildingId, levelId: first.levelId, x: 14, y: 0, h: 0.45, angle: 0 }, beyond.id)
    return { p, id, lights: lights.id, loose: loose.id, whole: whole.id, sub: sub.id, beyond: beyond.id }
  }
  const nothing = {}
  const PAGES: [string, (p: Project, x: ReturnType<typeof read>) => string][] = [
    ['the list of circuits', (p) => drawn(p, CircuitsPanel, nothing)],
    ['the diagram', (p, x) => drawn(p, DiagramHud, nothing, { activeCircuitId: x.id })],
    ['the diagram of a ring that is whole', (p, x) => drawn(p, DiagramHud, nothing, { activeCircuitId: x.whole })],
    ['the readings', (p, x) => drawn(p, TestTab, nothing, { activeCircuitId: x.id })],
    ['every point', (p, x) => drawn(p, TestTab, nothing, { activeCircuitId: x.id, testView: 'points' })],
    ['every point, on a phone', (p, x) => onPhone(() => drawn(p, TestTab, nothing, { activeCircuitId: x.id, testView: 'points' }))],
    ['one place to another', (p, x) => drawn(p, TestTab, nothing, { activeCircuitId: x.id, testView: 'p2p' })],
    ['the page of a lighting circuit', (p, x) => drawn(p, CircuitEditor, { id: x.lights, onClose: () => {} })],
    ['the circuits as figures', (p) => drawn(p, Circuits, p.shared ? { onPlain: () => {} } : {})],
    ['the diagram of a sub-main that is not wired', (p, x) => drawn(p, DiagramHud, nothing, { activeCircuitId: x.sub })],
    ['the diagram of a circuit from its board', (p, x) => drawn(p, DiagramHud, nothing, { activeCircuitId: x.beyond })],
    ['the page of a circuit from its board', (p, x) => drawn(p, CircuitEditor, { id: x.beyond, onClose: () => {} })],
    ['one on no circuit', (p, x) => drawn(p, InfoBody, { sel: { t: 'point', id: x.loose } })],
  ]

  it('tells whoever is doing the job', () => {
    const x = read()
    for (const [name, page] of PAGES) expect(page(x.p, x), name).toMatch(TELLS)
  })

  it('has none of it for a customer, by a word or by a colour, and still says of a figure that it is only an expected one', () => {
    const x = read()
    const p = theirs(x.p)
    for (const [name, page] of PAGES) expect(page(p, x).match(TELLS)?.[0], name).toBeUndefined()
    expect(PAGES[1][1](p, x)).toMatch(/>9\.00</)
    expect(PAGES.find(([name]) => name === 'every point')![1](p, x)).toContain('exp-mark')
  })
})
