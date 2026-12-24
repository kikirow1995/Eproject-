import { beforeEach, describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { tradeOf } from '../model/quote'
import { useStore } from '../model/store'
import type { Project } from '../model/types'
import { storage } from '../platform/storage'
import { DEMO_ID, DEMO_NAME, isDemos, keptName, readMark, writeMark } from './house'
import { useTour } from './state'
import { STEPS, replay } from './script'
import { cameBack, leaveTour, next, pauseTour, prev, startAt, startTour } from './tour'

const S = () => useStore.getState()
const names = () => S().index.map((m) => m.name).sort()
const stored = async (id: string) => (await storage()).get<{ name: string }>(`project:${id}`)

/** The app as it is when it is opened: nothing on the screen, and the jobs that are on the device. */
async function opened(openId?: string) {
  useTour.setState({ on: false, menu: false, back: false, leaving: false, busy: false, playing: false, step: 0 })
  useStore.setState({ project: null, own: null, past: [], future: [], dirty: false })
  if (openId) await S().openProject(openId)
}

describe('the demo and a house that has been kept', () => {
  beforeEach(async () => {
    const kv = await storage()
    for (const k of await kv.keys('')) await kv.del(k)
    useStore.setState((s) => ({ ready: true, index: [], settings: { ...s.settings, welcomed: true } }))
    await opened()
  })

  it('knows its own house only by its name and by nobody having changed it since', () => {
    const job = { id: DEMO_ID, name: DEMO_NAME, updated: '2026-01-02T10:00:00.000Z' }
    const mark = { step: 4, updated: job.updated }
    expect(isDemos(job, mark)).toBe(true)
    // written down just before the house itself was
    expect(isDemos({ ...job, updated: '2026-01-02T09:59:00.000Z' }, mark)).toBe(true)
    expect(isDemos({ ...job, updated: '2026-01-02T10:00:01.000Z' }, mark)).toBe(false)
    expect(isDemos({ ...job, name: '12 Station Road' }, mark)).toBe(false)
    // from before anything was written down, or left with the demo finished with it
    expect(isDemos(job, undefined)).toBe(false)
    expect(isDemos(job, { step: 4 })).toBe(false)
  })

  it('finds a name that is not taken', () => {
    expect(keptName([])).toBe('Demo house')
    expect(keptName(['Demo house', 'Demo house 2'])).toBe('Demo house 3')
  })

  it('gives a kept house an id of its own, still open, and never touches it again', async () => {
    await startTour(0)
    pauseTour()
    expect(S().project?.id).toBe(DEMO_ID)
    await leaveTour(true)
    const mine = S().project!
    expect(mine.id).not.toBe(DEMO_ID)
    expect(mine.name).toBe('Demo house')
    expect(names()).toEqual(['Demo house'])
    S().mutate((d) => void (d.name = 'Kept: 12 Station Road'))
    await S().save()
    // the whole thing again, and cleared away this time
    await startTour(1)
    pauseTour()
    expect(names()).toEqual([DEMO_NAME, 'Kept: 12 Station Road'].sort())
    await leaveTour(false)
    expect(names()).toEqual(['Kept: 12 Station Road'])
    expect((await stored(mine.id))?.name).toBe('Kept: 12 Station Road')
    // and back in it, where the demo was started from
    expect(S().project?.id).toBe(mine.id)
  }, 20000)

  it('looks after a house kept by an earlier version, which left it under the demo’s own id', async () => {
    for (const name of ['12 Station Road', DEMO_NAME]) {
      const kv = await storage()
      for (const k of await kv.keys('')) await kv.del(k)
      useStore.setState({ index: [] })
      await opened()
      const p = newProject(name)
      p.id = DEMO_ID
      await S().importProject(p)
      await S().closeProject()
      await startTour(0)
      pauseTour()
      const kept = name === DEMO_NAME ? 'Demo house' : name
      expect(names()).toEqual([DEMO_NAME, kept].sort())
      await leaveTour(false)
      expect(names()).toEqual([kept])
      expect(await stored(S().index[0].id)).toBeTruthy()
    }
  }, 20000)

  it('keeps one that was open when the demo was started, and goes back to it', async () => {
    const p = newProject(DEMO_NAME)
    p.id = DEMO_ID
    await S().importProject(p)
    await startTour(0)
    pauseTour()
    await leaveTour(false)
    expect(names()).toEqual(['Demo house'])
    expect(S().project?.name).toBe('Demo house')
  }, 20000)

  it('keeps one given a name while the demo was stopped, whatever is pressed next', async () => {
    await startTour(0)
    pauseTour()
    S().mutate((d) => void (d.name = 'Mine now'))
    await next()
    pauseTour()
    expect(names()).toEqual([DEMO_NAME, 'Mine now'].sort())
    S().mutate((d) => void (d.name = 'Mine too'))
    await leaveTour(false)
    expect(names()).toEqual(['Mine now', 'Mine too'])
  }, 20000)

  it('asks about a house left part-way when the app was closed, and carries on from there', async () => {
    const own = newProject('Own job')
    await S().importProject(own)
    S().setUi({ tab: 'circuits' })
    await startAt(12)
    pauseTour()
    await S().save()
    // closed, and opened again
    await opened(DEMO_ID)
    await cameBack()
    expect(useTour.getState().back).toBe(true)
    expect(useTour.getState().step).toBe(12)
    await startAt(12)
    pauseTour()
    expect(names()).toEqual([DEMO_NAME, 'Own job'])
    await leaveTour(false)
    expect(S().project?.name).toBe('Own job')
    expect(S().ui.tab).toBe('circuits')
    expect(names()).toEqual(['Own job'])
    // where it had got to is still there to carry on from
    expect((await readMark())?.step).toBe(12)
    expect((await readMark())?.updated).toBeUndefined()
  }, 20000)

  it('does not ask about one that has been changed by hand: it is a job like any other', async () => {
    await startAt(3)
    pauseTour()
    await new Promise((r) => setTimeout(r, 5))
    S().mutate((d) => void (d.client.name = 'Somebody'))
    await S().save()
    await opened(DEMO_ID)
    await cameBack()
    expect(useTour.getState().back).toBe(false)
    expect(S().project?.id).not.toBe(DEMO_ID)
    expect(S().project?.client.name).toBe('Somebody')
    expect(S().index).toHaveLength(1)
  }, 20000)

  it('makes the house theirs when it gets to the end, and nothing done to it is ever thrown away', async () => {
    const own = newProject('Own job')
    await S().importProject(own)
    const last = STEPS.length - 1
    await startAt(last)
    // as the last step says: a job like any other, with a name of its own, still on the screen
    const mine = S().project!
    expect(mine.id).not.toBe(DEMO_ID)
    expect(mine.name).toBe('Demo house')
    expect(names()).toEqual(['Demo house', 'Own job'])
    expect(await readMark()).toBeUndefined()
    // round again without touching it: another would only be in the way
    await prev()
    pauseTour()
    expect(names()).toEqual([DEMO_NAME, 'Own job'])
    await next()
    expect(names()).toEqual(['Demo house', 'Own job'])
    // something is changed, and then the demo is watched again from the start and cleared away
    S().mutate((d) => void (d.client.name = 'Somebody'))
    const kept = S().project!.id
    await S().save()
    await startAt(0)
    pauseTour()
    expect(names()).toEqual([DEMO_NAME, 'Demo house', 'Own job'].sort())
    await leaveTour(false)
    expect(names()).toEqual(['Demo house', 'Own job'])
    expect((await stored(kept))?.name).toBe('Demo house')
    expect(S().project?.name).toBe('Own job')
  }, 30000)

  it('can still be cleared away from the end of the demo, and got back if anything had been done to it', async () => {
    await startAt(STEPS.length - 1)
    await leaveTour(false)
    expect(S().index).toHaveLength(0)
    expect(S().bin).toHaveLength(0)
    await startAt(STEPS.length - 1)
    await new Promise((r) => setTimeout(r, 5))
    S().mutate((d) => void (d.client.name = 'Somebody'))
    await S().save()
    await leaveTour(false)
    expect(S().index).toHaveLength(0)
    expect(S().bin.map((b) => b.meta.name)).toEqual(['Demo house'])
    await S().emptyBin()
    // and kept, it is the one on the screen, with everything on show
    await startAt(STEPS.length - 1)
    await leaveTour(true)
    expect(names()).toEqual(['Demo house'])
    expect(S().project?.name).toBe('Demo house')
    expect(S().ui.mode).toBe('2d')
  }, 30000)

  it('says it is theirs when the app was closed at the very end', async () => {
    await startAt(STEPS.length - 2)
    pauseTour()
    await S().save()
    // closed in the moment before it had been made a job of its own
    await writeMark({ step: STEPS.length - 1, updated: S().project!.updated })
    await opened(DEMO_ID)
    await cameBack()
    expect(useTour.getState().back).toBe(false)
    expect(names()).toEqual(['Demo house'])
    expect(S().project?.id).not.toBe(DEMO_ID)
  }, 20000)

  it('numbers papers on from the ones in a house that was kept', async () => {
    useStore.setState((s) => ({ settings: { ...s.settings, certSeq: 1, trade: undefined } }))
    await startAt(STEPS.length - 1)
    await leaveTour(true)
    const certs = S().project!.certificates
    expect(certs.length).toBeGreaterThan(0)
    expect(S().settings.certSeq).toBeGreaterThan(1)
    expect(tradeOf(S().settings).quoteSeq).toBeGreaterThan(1)
  }, 20000)

  it('builds as it should when it is started from the client’s view, and builds a step again if it is taken back while it is being shown', async () => {
    const own = newProject('Own job')
    await S().importProject(own)
    await S().viewAsClient(true)
    await startAt(12)
    pauseTour()
    expect(S().own).toBeNull()
    expect(S().project?.id).toBe(DEMO_ID)
    const before = S().project!
    expect(before.buildings[0].levels[0].rooms.length).toBeGreaterThan(0)
    // the next step is asked for, and Undo is pressed in the moment before it is made
    const going = next()
    await new Promise((r) => setTimeout(r, 100))
    S().undo()
    await going
    pauseTour()
    const want = replay(14, S().settings).p
    const shape = (p: Project) => JSON.stringify([p.buildings.map((b) => b.levels.map((l) => [l.rooms.length, l.openings.length, l.stairs?.length ?? 0])), p.points.length, p.boards.length])
    expect(shape(S().project!)).toBe(shape(want))
    await leaveTour(false)
  }, 20000)

  it('is never left stuck by a step that goes wrong', async () => {
    await startAt(3)
    pauseTour()
    const step = STEPS[4]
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
    await writeMark(undefined)
  }, 20000)
})
