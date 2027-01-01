import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Standing, useAccount } from '../account/state'
import { DEMO_ID } from '../model/demoid'
import { newProject } from '../model/ops'
import { tradeOf } from '../model/quote'
import { isAside, useStore } from '../model/store'
import type { Project } from '../model/types'
import { storage } from '../platform/storage'
import { PHONE } from '../ui/kit'
import { DEMO_NAME, keptName, settleOld } from './house'
import { readMark, writeMark } from './mark'
import { JOB } from './script'
import { useTour } from './state'
import { replay } from './step'
import { leaveTour, next, pauseTour, playTour, prev, startAt, startTour } from './tour'

const S = () => useStore.getState()
const names = () => S().index.map((m) => m.name).sort()
const LAST = JOB.steps.length - 1
/** Whoever is watching. These are run with and without accounts, and where people sign in, only somebody with jobs of their own can keep a house. */
const ME: Standing = { id: 'own', role: 'engineer', email: 'own@example.com', name: 'Own Person', phone: '', status: 'active', agreed: true, free: true, may: true, firm: { id: 'own-firm', name: 'Own firm', owner: true, company: {} }, membership: null }
/** What is on the device, as it would be found if the app were opened again now. */
const onDevice = async (kv: Awaited<ReturnType<typeof storage>>) => (await Promise.all((await kv.keys('project:')).map((k) => kv.get<Project>(k)))).map((p) => p!.name).sort()

describe('a demo, and the work of whoever is watching it', () => {
  beforeEach(async () => {
    const kv = await storage()
    for (const k of await kv.keys('')) await kv.del(k)
    useTour.setState({ on: false, menu: false, leaving: false, busy: false, playing: false, step: 0, seen: [] })
    useStore.setState((s) => ({ ready: true, index: [], bin: [], project: null, own: null, past: [], future: [], dirty: false, settings: { ...s.settings, welcomed: true } }))
    useAccount.setState({ me: ME, phase: 'in' })
  })
  afterEach(() => void vi.unstubAllGlobals())

  it('finds a name that is not taken', () => {
    expect(keptName('Demo house', [])).toBe('Demo house')
    expect(keptName('Demo house', ['Demo house', 'Demo house 2'])).toBe('Demo house 3')
  })

  it('plays on a table of its own: nothing of theirs is shown, changed or added to, and it is all back just as it was', async () => {
    const own = newProject('Own job')
    await S().importProject(own)
    S().setUi({ tab: 'circuits' })
    S().mutate((d) => void (d.client.name = 'Mrs Page'))
    const kv = await storage()
    const past = S().past.length
    const settings = S().settings
    await startAt('job', 12)
    pauseTour()
    expect(isAside()).toBe(true)
    expect(S().project?.id).toBe(DEMO_ID)
    expect(names()).toEqual([DEMO_NAME])
    // what was typed the moment before was saved, and the house has gone nowhere near it
    expect((await kv.get<Project>(`project:${own.id}`))?.client.name).toBe('Mrs Page')
    expect(await onDevice(kv)).toEqual(['Own job'])
    S().setSettings((s) => void (s.certSeq = 900))
    await leaveTour(false)
    expect(isAside()).toBe(false)
    expect(S().project?.name).toBe('Own job')
    expect(S().project?.client.name).toBe('Mrs Page')
    expect(S().ui.tab).toBe('circuits')
    expect(S().past).toHaveLength(past)
    expect(S().settings).toBe(settings)
    expect(names()).toEqual(['Own job'])
    expect(await onDevice(kv)).toEqual(['Own job'])
    // how far it had got is there to carry on from, with their own things
    expect(await readMark(kv)).toMatchObject({ show: 'job', step: 12 })
  }, 20000)

  it('makes a job of theirs of what it built, if they keep it, and builds another the next time', async () => {
    await startTour('job')
    pauseTour()
    await startAt('job', 20)
    pauseTour()
    S().mutate((d) => void (d.client.name = 'Somebody'))
    await leaveTour(true)
    const mine = S().project!
    expect(mine.id).not.toBe(DEMO_ID)
    expect(mine.name).toBe('Demo house')
    expect(mine.client.name).toBe('Somebody')
    expect(S().ui.mode).toBe('2d')
    expect(names()).toEqual(['Demo house'])
    await S().save()
    await startTour('job', 1)
    pauseTour()
    await leaveTour(true)
    expect(names()).toEqual(['Demo house', 'Demo house 2'])
    expect((await (await storage()).get<Project>(`project:${mine.id}`))?.client.name).toBe('Somebody')
  }, 20000)

  it('can be kept under a name given to it while it was stopped', async () => {
    await startTour('job')
    pauseTour()
    S().mutate((d) => void (d.name = '12 Station Road'))
    await leaveTour(true)
    expect(names()).toEqual(['12 Station Road'])
  }, 20000)

  it('looks after a house left under the demo’s own id by an earlier version', async () => {
    const kv = await storage()
    const put = async (name: string) => {
      const p = newProject(name)
      p.id = DEMO_ID
      await S().importProject(p)
      await S().closeProject()
      return S().index[0].updated
    }
    // as the demo had left it: it goes
    await kv.set('tour', { step: 7, updated: await put(DEMO_NAME) })
    await settleOld()
    expect(names()).toEqual([])
    expect(await readMark(kv)).toMatchObject({ show: 'job', step: 7 })
    // one that may have been kept, or changed since, is theirs
    await kv.del('tour')
    await put(DEMO_NAME)
    await settleOld()
    await put('12 Station Road')
    await settleOld()
    expect(names()).toEqual(['12 Station Road', 'Demo house'])
    expect(S().index.some((m) => m.id === DEMO_ID)).toBe(false)
  }, 20000)

  it('counts it as watched at the end, and goes round again', async () => {
    const kv = await storage()
    await startAt('job', LAST)
    expect(await readMark(kv)).toMatchObject({ seen: ['job'], show: undefined })
    pauseTour()
    playTour()
    await new Promise((r) => setTimeout(r, 200))
    pauseTour()
    expect(useTour.getState().step).toBe(0)
    await leaveTour(false)
    expect(S().index).toHaveLength(0)
  }, 30000)

  it('numbers papers on from the ones in a house that was kept', async () => {
    useStore.setState((s) => ({ settings: { ...s.settings, certSeq: 1, trade: undefined } }))
    await startAt('job', LAST)
    pauseTour()
    await leaveTour(true)
    expect(S().project!.certificates.length).toBeGreaterThan(0)
    expect(S().settings.certSeq).toBeGreaterThan(1)
    expect(tradeOf(S().settings).quoteSeq).toBeGreaterThan(1)
  }, 20000)

  it('builds as it should when it is started from the client’s view, and builds a step again if it is taken back while it is being shown', async () => {
    const own = newProject('Own job')
    await S().importProject(own)
    await S().viewAsClient(true)
    await startAt('job', 12)
    pauseTour()
    expect(S().own).toBeNull()
    expect(S().project?.id).toBe(DEMO_ID)
    expect(S().project!.buildings[0].levels[0].rooms.length).toBeGreaterThan(0)
    // the next step is asked for, and Undo is pressed in the moment before it is made
    const going = next()
    await new Promise((r) => setTimeout(r, 100))
    S().undo()
    await going
    pauseTour()
    const want = replay(JOB, 14, S().settings).p
    const shape = (p: Project) => JSON.stringify([p.buildings.map((b) => b.levels.map((l) => [l.rooms.length, l.openings.length, l.stairs?.length ?? 0])), p.points.length, p.boards.length])
    expect(shape(S().project!)).toBe(shape(want))
    await prev()
    pauseTour()
    expect(useTour.getState().step).toBe(12)
    await leaveTour(false)
    expect(S().project?.name).toBe('Own job')
  }, 20000)

  it('is never left stuck by a step that goes wrong', async () => {
    await startAt('job', 3)
    pauseTour()
    const step = JOB.steps[4]
    const was = step.run
    step.run = () => {
      throw new Error('broken on purpose')
    }
    try {
      await next()
      expect(useTour.getState().busy).toBe(false)
    } finally {
      step.run = was
    }
    await next()
    expect(useTour.getState().step).toBe(5)
    expect(S().project?.id).toBe(DEMO_ID)
    await leaveTour(false)
  }, 20000)

  it('has the page drawn afresh where a step asks for it, so that a window it had open is gone', async () => {
    const at = JOB.steps.findIndex((s) => s.anew)
    expect(at).toBeGreaterThan(0)
    await startAt('job', at - 1)
    pauseTour()
    const { pages } = useTour.getState()
    await next()
    expect(useTour.getState()).toMatchObject({ step: at, pages: pages + 1 })
    expect(S().ui.certStart).toBeUndefined()
    expect(S().ui).toMatchObject({ certQuick: true, certId: S().project!.certificates[0].id })
    await leaveTour(false)
  }, 20000)

  it.each([
    ['held sideways', '(max-height: 520px)'],
    ['held upright', PHONE],
  ])('puts the tools and the tray away on a phone %s, for what one of them has done to be seen, and has them back for the next step', async (_, its) => {
    const at = JOB.steps.findIndex((s) => s.title === 'Choose an item')
    await startAt('job', at - 1)
    pauseTour()
    expect(S().ui).toMatchObject({ tool: 'board', dockGroup: undefined })
    vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q === its }) })
    const went: string[] = []
    const stop = useStore.subscribe((s, was) => {
      if (s.ui.dockGroup === 'none' && was.ui.dockGroup !== 'none') went.push('away')
      if (s.ui.fitNonce !== was.ui.fitNonce) went.push('fitted')
    })
    await startAt('job', at - 1)
    stop()
    pauseTour()
    expect(S().ui).toMatchObject({ tool: 'select', dockGroup: 'none' })
    // what is left only comes down once they have gone, so the drawing is fitted after that
    expect(went.slice(-2)).toEqual(['away', 'fitted'])
    await next()
    expect(S().ui).toMatchObject({ tool: 'point', dockGroup: undefined })
    // the next two go on with the tool that is in hand, and say nothing of it themselves
    await next()
    expect(S().ui).toMatchObject({ tool: 'select', dockGroup: 'none' })
    const held: string[] = []
    const watch = useStore.subscribe((s, was) => void (s.ui.tool !== was.ui.tool && held.push(s.ui.tool)))
    await next()
    watch()
    expect(held).toEqual(['point', 'select'])
    vi.unstubAllGlobals()
    await leaveTour(false)
  }, 20000)

  it('does not start, and touches nothing, while something is still on its way', async () => {
    const own = newProject('Own job')
    await S().importProject(own)
    const { stepAside } = await import('../model/store')
    await expect(stepAside(() => Promise.reject(new Error('still sending')))).rejects.toThrow('still sending')
    expect(isAside()).toBe(false)
    expect(S().project?.name).toBe('Own job')
    await writeMark(await storage(), {})
  })
})
