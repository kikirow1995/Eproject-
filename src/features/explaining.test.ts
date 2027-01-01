// A job made on the drawing and gone through there: what each tap comes to, and what is kept of it when a scene is left.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildDemo } from '../model/demo'
import { explainName } from '../model/explain'
import { litOf, sameLook } from '../model/scenes'
import { useStore } from '../model/store'
import type { Explain, ExplainStep, Looked, Project } from '../model/types'

vi.mock('../platform/pictures', async (real) => ({ ...(await real<typeof import('../platform/pictures')>()), putPicture: async () => undefined, readPicture: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))
let taken = 0
/** What is on the screen once the view that has been asked for is there. */
let comes: (() => void) | undefined
vi.mock('./camera', async (real) => ({ ...(await real<typeof import('./camera')>()), viewReady: async () => (comes?.(), true), snap: async () => (taken++, { data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))
const told = vi.fn()
vi.mock('../account/requests', () => ({ askedDone: (...x: unknown[]) => told(...x), askFor: vi.fn(), useRequests: { getState: () => ({}) } }))
vi.stubGlobal('document', { hidden: false, documentElement: { classList: { contains: () => false } } })

const { beCamera } = await import('./camera')
type Camera = import('./camera').Camera
const ex = await import('./explaining')
const { useScene } = await import('./scene')
const { sceneNow } = await import('./spotlight')

const st = () => useStore.getState()
const job = (): Explain => st().project!.explains![0]
const up = (): ExplainStep => sceneNow(st().project!, st().ui)!
/** What is still on its way goes in: a picture, or word to whoever asked. */
const settled = () => new Promise((done) => setTimeout(done, 5))

let at: Looked
const freeze = <T>(x: T): T => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x)
    for (const y of Object.values(x)) freeze(y)
  }
  return x
}
function open(more: (p: Project) => void = () => undefined): Project {
  const p = buildDemo()
  delete p.explains
  more(p)
  const b = p.buildings[0]
  useStore.setState({ project: freeze(p), past: [], future: [], said: undefined, dirty: true } as never)
  st().setUi({ screen: 'project', tab: 'model', mode: '2d', face: 'plan', buildingId: b.id, levelId: b.levels[0].id, tool: 'select', through: undefined, lighting: undefined, legFrom: undefined, only: undefined, explainId: undefined, explaining: undefined, selection: null, wishFor: undefined })
  useScene.setState({ fresh: undefined, at: undefined, rest: undefined, moved: undefined, asking: undefined, busy: false }, true)
  at = { mode: '2d', buildingId: b.id, levelId: b.levels[0].id, x: 4, y: 3, w: 10, h: 8 }
  return p
}
let going = false
const PLAN: Camera = { view: 'plan', size: () => ({ w: 400, h: 300 }), take: () => null, from: () => at, going: () => going, spare: () => ({ left: 0, right: 0, top: 0, bottom: 0 }) }
beCamera(PLAN)
beforeEach(() => {
  taken = 0
  told.mockClear()
})

describe('a job made on the drawing', () => {
  it('begins with a scene of what is on the screen, goes on to the next, and can be gone back through', async () => {
    const p = open()
    const [a, b] = p.points.filter((x) => x.kind === 'socket2')
    await ex.newJob({ folder: 'Loft' })
    expect(st().ui).toMatchObject({ tool: 'explain', lighting: 'thing', through: { i: 0, edit: true } })
    expect(job()).toMatchObject({ folder: 'Loft', steps: [{ view: 'plan', words: '' }] })
    expect(up().from).toEqual(at)
    ex.shoot({ on: { t: 'point', id: a.id } })
    expect(litOf(up())).toMatchObject([{ t: 'thing', on: { id: a.id } }])
    ex.editScene((s) => ({ ...s, words: 'Move this socket' }))
    at = { ...at, x: 7 } as Looked
    ex.nextScene()
    expect(st().ui.through).toMatchObject({ i: 1, edit: true })
    expect(up()).toMatchObject({ words: '', lit: [] })
    ex.shoot({ on: { t: 'point', id: b.id } })
    ex.goThrough(job().id, 0)
    await settled()
    expect(st().ui.through).toMatchObject({ i: 0, edit: true })
    expect(job().steps.map((s) => litOf(s).length)).toEqual([1, 1])
    // the picture of each was taken as it was left
    expect(job().steps.every((s) => s.pic)).toBe(true)
    expect(explainName(job())).toBe('Move this socket')
    // pressed a second time it is not pointed out any more
    ex.shoot({ on: { t: 'point', id: a.id } })
    expect(litOf(up())).toEqual([])
    ex.closeJob({ sheet: true })
    expect(st().ui).toMatchObject({ tool: 'select', explainId: job().id })
    expect(st().ui.through).toBeUndefined()
  })

  it('leaves nothing behind when nothing was done in it', async () => {
    open()
    await ex.newJob()
    expect(st().project!.explains).toHaveLength(1)
    ex.closeJob()
    expect(st().project!.explains).toBeUndefined()
    // and one scene put in by a slip of the finger goes as it is left
    await ex.newJob()
    ex.editScene((s) => ({ ...s, words: 'One' }))
    ex.nextScene()
    expect(job().steps).toHaveLength(2)
    ex.closeJob()
    expect(job().steps).toHaveLength(1)
  })

  it('has as many jobs as are made, each of them by itself', async () => {
    open()
    for (const words of ['First', 'Second', 'Third']) {
      await ex.newJob()
      ex.editScene((s) => ({ ...s, words }))
      ex.closeJob()
    }
    expect(st().project!.explains!.map(explainName)).toEqual(['Third', 'Second', 'First'])
  })

  it('waits for the view that it has been asked for in, while another is still on the screen', async () => {
    open()
    const solid: Looked = { mode: '3d', eye: [0, 9, 9], to: [0, 0, 0] }
    // a build is opened in 3D for it, and the plan has been up for a moment
    st().setUi({ mode: '3d' })
    comes = () => void beCamera({ ...PLAN, view: '3d', from: () => solid })
    await ex.newJob()
    comes = undefined
    expect(up()).toMatchObject({ view: '3d', from: solid })
    beCamera(PLAN)
  })

  it('has the scene that is up taken out, and the one before it comes up', async () => {
    open()
    await ex.newJob()
    for (const words of ['One', 'Two', 'Three']) {
      ex.editScene((s) => ({ ...s, words }))
      if (words !== 'Three') ex.nextScene()
    }
    ex.goThrough(job().id, 1)
    ex.dropScene()
    expect(job().steps.map((s) => s.words)).toEqual(['One', 'Three'])
    expect(st().ui.through!.i).toBe(0)
    ex.dropScene()
    ex.dropScene()
    expect(st().project!.explains).toBeUndefined()
  })

  it('is looked at from somewhere else only where that is said', async () => {
    open()
    await ex.newJob()
    ex.editScene((s) => ({ ...s, words: 'One' }))
    ex.nextScene()
    ex.editScene((s) => ({ ...s, words: 'Two' }))
    ex.goThrough(job().id, 0)
    const was = job().steps[0].from
    for (let i = 0; i < 3; i++) ex.keepScene()
    at = { ...at, x: 20 } as Looked
    ex.keepScene()
    expect(useScene.getState().moved).toBe(true)
    expect(job().steps[0].from).toEqual(was)
    ex.takeThisView()
    expect(useScene.getState().moved).toBe(false)
    expect(sameLook(job().steps[0].from, at)).toBe(true)
  })

  it('is not at rest before the view has set off for it', async () => {
    open()
    await ex.newJob()
    ex.editScene((s) => ({ ...s, words: 'One' }))
    ex.nextScene()
    ex.editScene((s) => ({ ...s, words: 'Two' }))
    ex.goThrough(job().id, 0)
    for (let i = 0; i < 3; i++) ex.keepScene()
    const there = at
    at = { ...at, x: 30 } as Looked
    ex.keepScene()
    expect(useScene.getState().moved).toBe(true)
    // a slow phone: it is asked to go back, and is looked at several times before it has
    ex.backToScene()
    going = true
    for (let i = 0; i < 4; i++) ex.keepScene()
    expect(useScene.getState().at).toBeUndefined()
    at = there
    going = false
    for (let i = 0; i < 3; i++) ex.keepScene()
    expect(useScene.getState().moved).toBe(false)
    expect(sameLook(useScene.getState().rest, there)).toBe(true)
  })
})

describe('a cable pointed out between two places', () => {
  const ring = (p: Project) => p.circuits.find((c) => c.kind === 'ring' && p.cables.filter((x) => x.circuitId === c.id).length > 3)!
  const pair = (p: Project) => p.cables.find((c) => c.circuitId === ring(p).id && c.a.t === 'p' && c.b.t === 'p')!

  it('is the one that the two that are tapped have between them', async () => {
    const p = open()
    const c = pair(p)
    await ex.newJob()
    st().setUi({ lighting: 'leg' })
    ex.shoot({ on: { t: 'point', id: c.a.id } })
    expect(st().ui.legFrom).toEqual(c.a)
    expect(litOf(up())).toEqual([])
    ex.shoot({ on: { t: 'point', id: c.b.id } })
    expect(st().ui.legFrom).toBeUndefined()
    expect(litOf(up())).toMatchObject([{ t: 'leg', a: c.a, b: c.b, cables: [c.id] }])
    // the cable itself tapped is the same thing
    ex.shoot({ on: { t: 'cable', id: c.id } })
    expect(litOf(up())).toEqual([])
    ex.shoot({ on: { t: 'cable', id: c.id } })
    expect(litOf(up())).toMatchObject([{ t: 'leg', cables: [c.id] }])
  })

  it('can be shown by itself with no job about it, and a job begun from that', async () => {
    const p = open()
    const c = pair(p)
    ex.legFromHere(c.a)
    expect(st().ui).toMatchObject({ tool: 'explain', lighting: 'leg', legFrom: c.a })
    ex.shoot({ on: { t: 'point', id: c.b.id } })
    expect(st().ui).toMatchObject({ tool: 'select', only: { lit: [{ t: 'leg', cables: [c.id] }] } })
    expect(st().project!.explains).toBeUndefined()
    await ex.newJob()
    expect(st().ui.only).toBeUndefined()
    expect(litOf(up())).toMatchObject([{ t: 'leg', cables: [c.id] }])
    // the first one tapped again is thought better of
    ex.closeJob()
    ex.legFromHere(c.a)
    ex.shoot({ on: { t: 'point', id: c.a.id } })
    expect(st().ui).toMatchObject({ tool: 'select' })
    expect(st().ui.legFrom).toBeUndefined()
  })

  it('says so where there is none', async () => {
    const p = open((d) => void (d.cables = []))
    const [a, b] = p.points
    await ex.newJob()
    st().setUi({ lighting: 'leg', legFrom: { t: 'p', id: a.id } })
    ex.shoot({ on: { t: 'point', id: b.id } })
    expect(st().said?.text).toMatch(/^No cable goes between /)
    expect(st().ui.legFrom).toEqual({ t: 'p', id: a.id })
  })
})

describe('a place, and what would be liked there', () => {
  it('has a letter of its own', async () => {
    const p = open()
    const [b] = p.buildings
    await ex.newJob()
    st().setUi({ lighting: 'place' })
    const spot = (x: number) => ({ buildingId: b.id, levelId: b.levels[0].id, x, y: 1 })
    ex.shoot({ at: spot(1) })
    ex.shoot({ at: spot(2) })
    expect(litOf(up())).toMatchObject([{ t: 'place', letter: 'A' }, { t: 'place', letter: 'B' }])
    ex.shoot({})
    expect(litOf(up())).toHaveLength(2)
  })
  it('asks which reading of a thing it is', async () => {
    const p = open()
    await ex.newJob()
    st().setUi({ lighting: 'reading' })
    ex.shoot({ on: { t: 'point', id: p.points[0].id } })
    expect(useScene.getState().asking).toEqual({ t: 'reading', on: { t: 'point', id: p.points[0].id } })
  })
})

describe('who can put a job on a build', () => {
  const p = buildDemo()
  const shared = { ...p, shared: { by: {} } } as unknown as Project
  const look = { ...p, shared: { by: {}, look: true } } as unknown as Project
  it('is an electrician on their own, and a customer on the copy they were given', () => {
    expect(ex.mayMake(p, false, 'engineer')).toBe(true)
    expect(ex.mayMake(shared, true, 'customer')).toBe(true)
    expect(ex.mayMake(shared, true, undefined)).toBe(true)
    // not an electrician on a customer's, nor anybody on one that is only to be looked at
    expect(ex.mayMake(shared, true, 'engineer')).toBe(false)
    expect(ex.mayMake(look, true, 'customer')).toBe(false)
  })
  it('can change only what they made themselves and have not sent', () => {
    open()
    expect(ex.canChange(shared, true, { own: true })).toBe(true)
    expect(ex.canChange(shared, true, { own: true, sent: 'r1' })).toBe(false)
    expect(ex.canChange(shared, true, {})).toBe(false)
    expect(ex.canChange(look, true, { own: true })).toBe(false)
    st().setUi({ wishFor: 'r1' })
    expect(ex.canChange(shared, true, { own: true, sent: 'r1' })).toBe(true)
    expect(ex.canChange(p, false, { sent: 'r2' })).toBe(true)
  })
})

describe('where a scene is gone through', () => {
  const s = (more: Partial<ExplainStep>): ExplainStep => ({ id: 's', pic: '', w: 4, h: 3, view: 'plan', marks: [], words: '', ...more })
  it('is on the drawing wherever there is one, and on a page for a photo of something that is not on it', () => {
    const p = buildDemo()
    expect(ex.onDrawing(p, s({}))).toBe(true)
    expect(ex.onDrawing(p, s({ view: 'photo', pic: 'x' }))).toBe(false)
    expect(ex.onDrawing(p, s({ view: 'photo', pic: 'x', on: { t: 'point', id: p.points[0].id } }))).toBe(true)
    // nothing is drawn: only words, with nowhere to go to
    const none = { ...p, buildings: p.buildings.map((b) => ({ ...b, levels: b.levels.map((l) => ({ ...l, rooms: [], walls: [] })) })) }
    expect(ex.onDrawing(none, s({}))).toBe(false)
    expect(ex.onDrawing(none, s({ pic: 'x' }))).toBe(true)
    expect(ex.onDrawing({ ...p, only: 'certs' }, s({ pic: 'x' }))).toBe(false)
  })
  it('begins at the first one that is not done, to be looked at and not changed', () => {
    open((d) => void (d.explains = [{ id: 'e', name: 'A job', created: '', steps: [s({ id: '1', done: '2026-01-01' }), s({ id: '2' })] }]))
    ex.openJob('e')
    expect(st().ui.through).toEqual({ id: 'e', i: 1 })
    expect(st().ui.tool).toBe('select')
    ex.putRight()
    expect(st().ui).toMatchObject({ tool: 'explain', through: { id: 'e', i: 1, edit: true } })
  })
})

describe('a scene that is put down for something else to be looked at', () => {
  it('has nothing of it gone, though there is nothing in it yet, where closing the job would have taken that away', async () => {
    open()
    await ex.newJob()
    const { id } = job()
    ex.setAside()
    expect(st().ui.through).toBeUndefined()
    expect(st().ui.tool).toBe('select')
    expect(job()).toMatchObject({ id, steps: [{ words: '' }] })
    // and it goes on from there
    ex.goThrough(id, 0, true)
    ex.editScene((s) => ({ ...s, words: 'Here' }))
    expect(job().steps[0].words).toBe('Here')
    ex.closeJob()
  })
  it('is come back to at the first of it that is not done, or the one that is said', async () => {
    open()
    await ex.newJob()
    for (const words of ['One', 'Two', 'Three']) {
      ex.editScene((s) => ({ ...s, words }))
      if (words !== 'Three') ex.nextScene()
    }
    const { id, steps } = job()
    ex.setAside()
    ex.tick(id, steps[0].id)
    expect(ex.openJob(id)).toBe(1)
    expect(st().ui.through).toMatchObject({ id, i: 1 })
    expect(st().ui.through!.edit).toBeFalsy()
    expect(ex.openJob(id, 2)).toBe(2)
    expect(st().ui.through).toMatchObject({ i: 2 })
    ex.closeJob()
  })
})

describe('a job that a customer asked for', () => {
  const s = (id: string): ExplainStep => ({ id, pic: '', w: 4, h: 3, view: 'plan', marks: [], words: 'x' })
  it('tells them when the last of it is ticked, and again when that is taken back', async () => {
    open((d) => void (d.explains = [{ id: 'e', name: 'A job', by: 'Pat', ask: 'r1', created: '', steps: [s('1'), s('2')] }]))
    ex.tick('e', '1')
    await settled()
    expect(told).not.toHaveBeenCalled()
    ex.tick('e', '2')
    await settled()
    expect(told.mock.calls).toEqual([['r1', true, 'Pat']])
    st().undo()
    await settled()
    expect(told.mock.calls.at(-1)).toEqual(['r1', false, 'Pat'])
    told.mockClear()
    // all of it at once, whatever was ticked
    ex.finishJob('e', true)
    ex.finishJob('e', false)
    await settled()
    expect(told.mock.calls).toEqual([['r1', true, 'Pat'], ['r1', false, 'Pat']])
  })
  it('is not told here of what was ticked in Certiphase: the account has told them', async () => {
    open((d) => void (d.explains = [{ id: 'e', name: 'A job', by: 'Pat', ask: 'r1', created: '', steps: [s('1')] }]))
    const p = st().project!
    const updated = '2027-01-02T09:00:00.000Z'
    useStore.setState({ project: freeze({ ...p, updated, heard: { at: updated, was: p.updated }, explains: [{ ...p.explains![0], steps: [{ ...s('1'), done: '2027-01-02', told: { at: updated, done: true } }] }] }) })
    await settled()
    expect(told).not.toHaveBeenCalled()
    // what is done here after that is
    ex.tick('e', '1')
    await settled()
    expect(told.mock.calls).toEqual([['r1', false, 'Pat']])
  })
  it('has nobody to tell where it was nobody else’s', async () => {
    open((d) => void (d.explains = [{ id: 'e', name: 'A job', created: '', steps: [s('1')] }]))
    ex.tick('e', '1')
    await settled()
    expect(told).not.toHaveBeenCalled()
  })
})
