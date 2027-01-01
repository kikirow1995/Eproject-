// What is said in Certiphase about the jobs on a build, taken in by the build.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nothing, type Scene } from '../certiphase/model/types'
import { workOf } from '../model/basics'
import { isDone } from '../model/explain'
import type { Explain, ExplainStep } from '../model/types'
import { A, type Device, newDevice, type Page, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'

vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
const { takeIn } = await import('./certiphaseScenes')

const AT = '2027-01-04T09:00:00.123456+00:00'
const LATER = '2027-01-05T09:00:00.000000+00:00'
const step = (id: string, x: Partial<ExplainStep> = {}): ExplainStep => ({ id, pic: '', w: 4, h: 3, view: 'plan', marks: [], words: 'Move this', ...x })
const job = (x: Partial<Explain> = {}): Explain => ({ id: 'e', name: '', created: '', steps: [step('1'), step('2')], ...x })
const scene = (n: string, x: Partial<Scene> = {}) => ({ id: `s${n}`, eproject: 'home', explain: 'e', step: n, done_at: null, closed_at: null, ticked_at: null, shut_at: null, to_hear: true, job_id: 'c1', ...x }) as Scene
const ticked = (n: string, at = AT, done: string | null = at) => scene(n, { ticked_at: at, done_at: done })
const shut = (at: string, closed: string | null = at) => ['1', '2'].map((n) => scene(n, { shut_at: at, closed_at: closed }))

describe('what was said there', () => {
  const hear = (e: Explain, ...said: Scene[]) => {
    const p = { explains: [structuredClone(e)] }
    return { when: takeIn(p, said), e: p.explains[0] }
  }
  it('is ticked here on the day that it was ticked there, and no longer once it is not', () => {
    const a = hear(job(), ticked('1'))
    expect([a.when, a.e.steps[0], a.e.steps[1].done]).toEqual([AT, { ...step('1'), done: '2027-01-04', told: { at: AT, done: true } }, undefined])
    const b = hear(a.e, ticked('1', LATER, null))
    expect([b.when, b.e.steps[0].done, b.e.steps[0].told]).toEqual([LATER, undefined, { at: LATER, done: false }])
  })
  it('is heard once, and what was done on the build since then stands', () => {
    const a = hear(job(), ticked('1')).e
    delete a.steps[0].done
    expect(hear(a, ticked('1'))).toEqual({ when: undefined, e: a })
    // nor does it hear what it has no need to
    expect(hear(job(), { ...ticked('1'), to_hear: false }).when).toBeUndefined()
  })
  it('keeps the day that was put on it here, where it was ticked on both sides', () => {
    expect(hear(job({ steps: [step('1', { done: '2027-01-02' }), step('2')] }), ticked('1')).e.steps[0].done).toBe('2027-01-02')
  })
  it('is that all of it is finished, or is not after all', () => {
    const a = hear(job(), ...shut(AT))
    expect([a.when, a.e.closed, a.e.told, isDone(a.e)]).toEqual([AT, '2027-01-04', { at: AT, done: true }, true])
    const b = hear(a.e, ...shut(LATER, null))
    expect([b.when, b.e.closed, isDone(b.e)]).toEqual([LATER, undefined, false])
    // with every scene of it ticked there is nothing more to say
    const all = job({ steps: [step('1', { done: '2027-01-02' }), step('2', { done: '2027-01-02' })] })
    expect(hear(all, ...shut(AT)).e).toMatchObject({ told: { at: AT, done: false } })
    expect(hear(all, ...shut(AT)).e.closed).toBeUndefined()
  })
  it('is only about the job and the scenes that it is of', () => {
    expect(hear(job(), { ...ticked('1'), explain: 'other' }, ticked('9')).when).toBeUndefined()
  })
})

describe('a device that has both', () => {
  let s: ReturnType<typeof fakeServer>
  let d: Device
  let one: Page
  let cp: typeof import('../certiphase/data/store')
  let hear: typeof import('./certiphaseScenes').hearThem
  async function open() {
    one = await page()
    cp = await import('../certiphase/data/store')
    hear = (await import('./certiphaseScenes')).hearThem
  }
  const there = (scenes: Scene[], more: object = {}) => cp.useCp.setState({ phase: 'ready', me: { id: A, name: 'Alan', boss: true }, queue: [], all: { ...nothing(), scenes: Object.fromEntries(scenes.map((x) => [x.id, { ...x, eproject: one.st().index[0].id }])) }, ...more } as never)
  const build = async () => {
    const { storage } = await import('../platform/storage')
    return (await (await storage()).get(`project:${one.st().index[0].id}`)) as import('../model/types').Project
  }
  beforeEach(async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
    vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    s = fakeServer()
    person(s, A, 'creator', 'Alan')
    d = newDevice()
    signIn(s, A, d)
    await open()
    await one.st().createProject('4 Orchard Way')
    one.st().mutate((p) => void (p.explains = [job()]))
    await one.st().save()
  })
  afterEach(() => {
    one.useAccount.setState({ phase: 'out' })
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('puts it on the build that is open, where Undo does not take it off again', async () => {
    one.st().mutate((p) => void (p.name = 'Another name'))
    const was = workOf(one.st().project!)
    there([ticked('1'), scene('2')])
    await hear()
    const is = () => one.st().project!
    expect(is().explains![0].steps.map((x) => x.done)).toEqual(['2027-01-04', undefined])
    expect(workOf(is())).toBe(was)
    one.st().undo()
    expect([is().name, is().explains![0].steps[0].done]).toEqual(['4 Orchard Way', '2027-01-04'])
  })
  it('puts it on one that is not, once', async () => {
    await one.st().closeProject()
    there([ticked('1'), scene('2')].map((x) => ({ ...x, shut_at: LATER, closed_at: LATER })))
    await hear()
    const a = await build()
    expect(a.explains![0]).toMatchObject({ closed: '2027-01-05', steps: [{ done: '2027-01-04' }, {}] })
    await hear()
    expect((await build()).updated).toBe(a.updated)
  })
  it('waits for what was done on this device to have got to the account', async () => {
    there([ticked('1')], { queue: [{ id: 'o', do: 'set', t: 'scenes', key: 's1', row: {} }] })
    await hear()
    expect(one.st().project!.explains![0].steps[0].done).toBeUndefined()
    there([ticked('1')])
    await hear()
    expect(one.st().project!.explains![0].steps[0].done).toBe('2027-01-04')
  })
  it('comes to the same build as any other that hears of it', async () => {
    await one.sync.syncNow()
    await one.st().closeProject()
    await one.sync.syncNow()
    there([ticked('1')])
    await hear()
    const here = await build()
    one.useAccount.setState({ phase: 'out' })
    signIn(s, A, newDevice())
    await open()
    await one.sync.syncNow()
    there([ticked('1')])
    await hear()
    const other = await build()
    expect([other.updated, other.explains, other.heard]).toEqual([here.updated, here.explains, here.heard])
  })
})
