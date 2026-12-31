// The number beside Notes, and what is behind it: worked out once nobody is busy, and not at all for a customer.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { freeze } from 'immer'
import { siteFaults, sortFaults, stillOpen } from '../elec/faults'
import { rectPoly, v } from '../geom/geom'
import { addBoard, addCircuit, addPoint, addRoom, newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { Project, ProjectMeta } from '../model/types'
import { tickFaults } from './answer'
import { keepSeen, listNow, useSeen, watchFaults } from './faultList'

const S = () => useStore.getState()
const base = S().ui
const seen = () => useSeen.getState()

/** What the page hears of fingers, without one. */
const heard = new Map<string, (e: unknown) => void>()
const finger = (what: 'pointerdown' | 'pointerup', id = 1) => heard.get(what)!({ pointerId: id, isPrimary: id === 1 })
vi.stubGlobal('window', {
  setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a),
  clearTimeout,
  matchMedia: () => ({ matches: false }),
  addEventListener: (n: string, f: (e: unknown) => void) => void heard.set(n, f),
  removeEventListener: (n: string) => void heard.delete(n),
})

/** A house with a circuit whose R2 is above its R1+R2, and one whose Zs is well over what is allowed. */
function house(): Project {
  const p = newProject('House')
  const [b] = p.buildings
  const [l] = b.levels
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(8, 6)), 'hall', 'Hall')
  const at = { buildingId: b.id, levelId: l.id, h: 0.45, angle: 0 }
  const cu = addBoard(p, { ...at, x: 4, y: 0, h: 1.8 }, { name: 'Consumer unit' })
  for (const [name, test] of [['Sockets', { r1r2: 0.4, r2only: 0.9 }], ['More sockets', { zs: 9 }]] as const) {
    const c = addCircuit(p, cu.id, 'radial20', { name })
    addPoint(p, 'socket2', { ...at, x: 1, y: 0 }, c.id)
    Object.assign(c.test, test)
  }
  // zs at the far end of what the device can clear, and no RCD to help it
  Object.assign(p.circuits[1], { rcd: undefined, ocpd: { ...p.circuits[1].ocpd, kind: 'MCB' } })
  // as a job is once it has been opened: nothing writes on it but the store
  return freeze(p, true)
}
const row = (p: Project, more: Partial<ProjectMeta> = {}): ProjectMeta => ({ id: p.id, name: p.name, updated: '', ...more }) as ProjectMeta

let stop: (() => void) | undefined
/** The app with this job open on it, and somebody at it. */
function open(p: Project, line: Partial<ProjectMeta> = {}) {
  useStore.setState({ project: p, own: null, past: [], future: [], index: [row(p, line)], ui: { ...base, screen: 'project', tab: 'circuits' } })
  stop = watchFaults()
}
const really = setTimeout
/** So much time goes by, and then as long as it takes a part at a time: the rules are fetched meanwhile, and that is no matter of a clock. */
const pass = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms)
  for (let i = 0; i < 12; i++) {
    await new Promise((done) => really(done, 1))
    await vi.advanceTimersByTimeAsync(40)
  }
}

beforeEach(async () => {
  // fetched once, so that what is waited for below is only the time that is meant
  await Promise.all([import('../elec/faults'), import('../elec/looks'), import('../certs/faults')])
  vi.useFakeTimers()
  useSeen.setState({ of: undefined, lots: undefined, n: 0 })
})
afterEach(() => {
  stop?.()
  stop = undefined
  vi.useRealTimers()
})

describe('the number beside Notes', () => {
  it('is that of the page: what is to be put right and to check, and not what is only good to know', async () => {
    const p = house()
    open(p)
    await pass(1300)
    const { on } = sortFaults(p)
    expect(seen().of).toBe(p)
    expect(seen().n).toBe(stillOpen(on))
    expect(seen().n).toBe(on.filter((f) => f.level !== 'info').length)
    // there is some of each, or this would say nothing
    expect(new Set(on.map((f) => f.level)).size).toBe(3)
  })

  it('waits until the job has been left alone, and starts again with whatever is changed meanwhile', async () => {
    const p = house()
    open(p)
    await vi.advanceTimersByTimeAsync(1000)
    expect(seen().of).toBeUndefined()
    S().mutate((d) => void (d.name = 'Another name'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(seen().of).toBeUndefined()
    await pass(300)
    expect(seen().of).toBe(S().project)
  })

  it('is never worked out while a finger is down on something', async () => {
    const p = house()
    open(p)
    finger('pointerdown')
    await pass(6000)
    expect(seen().of).toBeUndefined()
    finger('pointerup')
    await pass(1300)
    expect(seen().of).toBe(p)
  })

  it('is there sooner on the way round, where what has been put right by hand is to be seen: but not between two letters of somebody typing', async () => {
    const p = house()
    open(p)
    S().setUi({ looking: { stops: [['a']], i: 0, at: [] } })
    let at: { matches: (s: string) => boolean } | null = null
    vi.stubGlobal('document', { get activeElement() { return at } })
    S().mutate((d) => void (d.name = 'Moved'))
    await pass(360)
    expect(seen().of).toBe(S().project)
    at = { matches: () => true }
    S().mutate((d) => void (d.name = 'Typed'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(seen().of).not.toBe(S().project)
    await pass(300)
    expect(seen().of).toBe(S().project)
    vi.stubGlobal('document', undefined)
  })

  it('has what is taken back on the way round at once, so that the one before is there to go back to', async () => {
    const p = house()
    open(p)
    await pass(1300)
    const n = seen().n
    S().setUi({ looking: { stops: [['a']], i: 0, at: [] } })
    S().mutate((d) => void delete d.circuits[1].test.zs)
    await pass(360)
    expect(seen().n).toBeLessThan(n)
    S().undo()
    // no time goes by but what it takes to be told
    for (let i = 0; i < 12; i++) await Promise.resolve()
    await vi.advanceTimersByTimeAsync(0)
    expect(seen()).toMatchObject({ of: S().project, n })
  })

  it('is what it came to the last time until then, and goes on to the line of the job in the list', async () => {
    const p = house()
    open(p, { look: 7 })
    expect(seen()).toMatchObject({ n: 7, of: undefined })
    await pass(1300)
    const n = seen().n
    expect(n).not.toBe(7)
    expect(S().index[0].look).toBe(n)
    // one of them is fine, and that is one fewer in all three places
    const [f] = siteFaults(p)
    S().mutate((d) => tickFaults(d, [f], 'Sam Carter', 'Seen on site'))
    await pass(1300)
    expect([seen().n, S().index[0].look]).toEqual([n - 1, n - 1])
  })

  it('leaves the line without one where nothing is left', async () => {
    const p = house()
    open(p, { look: 3 })
    keepSeen(p, sortFaults(p), 0)
    await vi.advanceTimersByTimeAsync(0)
    expect('look' in S().index[0]).toBe(false)
  })

  it('is not there for a customer, nor for an engineer who looks at it as one, nor on a copy they were sent', async () => {
    const p = house()
    open(p)
    await pass(1300)
    expect(seen().n).toBeGreaterThan(0)
    // their view is a copy, with the engineer's own kept by
    useStore.setState({ project: { ...p }, own: p })
    expect(seen()).toMatchObject({ n: 0, lots: undefined })
    await pass(3000)
    expect(seen()).toMatchObject({ n: 0, lots: undefined })
    expect(await listNow()).toBeUndefined()
    useStore.setState({ own: null, project: { ...p, shared: { at: '', by: { name: 'Carter Electrical' } } } as Project })
    await pass(3000)
    expect(seen()).toMatchObject({ n: 0, lots: undefined })
  })

  it('goes with the job: another one that is opened does not begin with it', async () => {
    const p = house()
    open(p)
    await pass(1300)
    const other = newProject('Other')
    useStore.setState({ project: other, index: [row(p), row(other, { look: 2 })] })
    expect(seen()).toMatchObject({ n: 2, of: undefined })
    useStore.setState({ project: null })
    expect(seen().n).toBe(0)
  })

  it('is not worked out for the page over again, nor twice for one state of the job', async () => {
    const p = house()
    open(p)
    await pass(1300)
    const { lots } = seen()
    expect(await listNow()).toBe(lots)
    expect(sortFaults(p)).toBe(lots)
  })

  it('is not known while what goes through its certificates is on its way, so that it does not fall and come back', async () => {
    // the last of them here: it has the app's files fetched afresh
    vi.resetModules()
    const m = await import('./faultList')
    const store = (await import('../model/store')).useStore
    const p = freeze({ ...house(), certificates: [{ id: 'c1', formId: 'eicr', number: 'X-1', status: 'draft', created: '', updated: '', data: {} }] } as unknown as Project, true)
    expect(m.certsToCome(house())).toBe(false)
    expect(m.certsToCome({ ...p, shared: { by: {} } } as unknown as Project)).toBe(false)
    expect(m.certsToCome(p)).toBe(true)
    store.setState({ project: p, index: [row(p)], ui: { ...base, screen: 'project', tab: 'notes' } })
    await m.listNow()
    expect(m.certsToCome(p)).toBe(false)
    expect(m.useSeen.getState().lots!.on.some((f) => f.cert)).toBe(true)
  })
})
