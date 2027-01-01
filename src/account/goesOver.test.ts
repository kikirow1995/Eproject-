// A job made on a build, on its way to being one in Certiphase: marked once it has been made, whatever happens in between, and never twice.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { workOf } from '../model/basics'
import type { Explain, ExplainStep } from '../model/types'
import { A, B, type Device, newDevice, type Page, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4/
const step = (id: string): ExplainStep => ({ id, pic: '', w: 4, h: 3, view: 'plan', marks: [], words: 'Move this' })
const made = (id: string, x: Partial<Explain> = {}): Explain => ({ id, name: '', created: new Date().toISOString(), steps: [step('1')], ...x })

describe('a job made on a build', () => {
  let s: ReturnType<typeof fakeServer>
  let d: Device
  let one: Page
  let over: typeof import('./goesOver')
  let theirs: typeof import('./theirs')
  const st = () => one.st()
  const job = (id = 'e') => st().project?.explains?.find((e) => e.id === id)
  const list = () => (JSON.parse(localStorage.getItem('eproject-looks') ?? '{}')['goes-over'] ?? []) as { job: string; over: string }[]
  async function open() {
    one = await page()
    over = await import('./goesOver')
    theirs = await import('./theirs')
    // the account has a place for them, as Certiphase says once it has been heard from
    theirs.setTheirScenes([], true)
  }
  const begin = async (role: 'creator' | 'engineer' = 'creator', who = A) => {
    s = fakeServer()
    person(s, who, role, 'Alan')
    d = newDevice()
    signIn(s, who, d)
    await open()
    await st().createProject('4 Orchard Way')
  }
  /** As one is begun on the drawing, and as it is put down. */
  const make = (e: Explain) => {
    st().mutate((p) => void (p.explains = [e, ...(p.explains ?? [])]))
    st().setUi({ through: { id: e.id, i: 0, edit: true } })
  }
  const putDown = () => st().setUi({ through: undefined })
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
    vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    one.useAccount.setState({ phase: 'out' })
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('is marked for Certiphase once it has been made, and not while it is being', async () => {
    await begin()
    make(made('e'))
    await over.markThem()
    expect([job()!.over, list().length]).toEqual([undefined, 1])
    const was = workOf(st().project!)
    putDown()
    await over.markThem()
    expect(job()!.over).toMatch(UUID)
    expect(job()!.over).toBe(list()[0].over)
    // that was no work of anybody's, so it is no reason for a second version of the build
    expect(workOf(st().project!)).toBe(was)
    // and it is no step of theirs: stepped back over and forward again it is the same one
    st().undo()
    expect(job()).toBeUndefined()
    st().redo()
    expect(job()!.over).toBe(list()[0].over)
    await over.markThem()
    expect(list()).toHaveLength(1)
  })
  it('waits with its mark until the account has been brought up to date with this', async () => {
    await begin()
    theirs.setTheirScenes([], false)
    make(made('e'))
    putDown()
    await over.markThem()
    expect([job()!.over, list().length]).toEqual([undefined, 1])
    theirs.setTheirScenes([], true)
    await over.markThem()
    expect(job()!.over).toBe(list()[0].over)
  })
  it('is known to be on its way from the moment that it has been made', async () => {
    await begin()
    const { id } = st().project!
    expect(over.isGoing(id, 'e')).toBe(false)
    make(made('e'))
    expect([over.isGoing(id, 'e'), over.isGoing(id, 'another'), over.isGoing('another', 'e')]).toEqual([true, false, false])
  })
  it('is forgotten about once it is there, or has been thrown away, or somebody has said where it is to be', async () => {
    await begin()
    for (const id of ['there', 'gone', 'said', 'left']) make(made(id))
    putDown()
    st().mutate((p) => void (p.explains = p.explains!.filter((e) => e.id !== 'gone').map((e) => (e.id === 'said' ? { ...e, over: '' } : e))))
    await over.markThem()
    expect(list().map((g) => g.job)).toEqual(['there', 'left'])
    expect([job('said')!.over, job('there')!.over]).toEqual(['', expect.stringMatching(UUID)])
    const build = st().project!.id
    theirs.setTheirJobs([{ id: 'c1', number: 'CP-1', title: '', eproject: build, says: 'Unscheduled', explain: 'there' }])
    theirs.setTheirScenes([{ eproject: build, explain: 'there', job_id: 'c1' }], true)
    await over.markThem()
    expect(list().map((g) => g.job)).toEqual(['left'])
  })
  it('is marked the next time the app is opened, where it was closed first', async () => {
    await begin()
    make(made('e'))
    await st().save()
    const [{ over: uuid }] = list()
    await open()
    await over.markThem()
    const build = st().index[0].id
    await st().openProject(build)
    expect(job()!.over).toBe(uuid)
  })
  it('has the same mark put on again where the build comes back without it', async () => {
    await begin()
    make(made('e'))
    putDown()
    await over.markThem()
    const uuid = job()!.over
    // an older version of it, from another device
    st().quietly((p) => void delete p.explains![0].over)
    await over.markThem()
    expect(job()!.over).toBe(uuid)
  })
  it('is not one there when it is what a customer asked for, or was there before, or is on somebody else’s build', async () => {
    await begin()
    make(made('asked', { ask: 'r1' }))
    make(made('old', { created: '2026-01-05T09:00:00.000Z' }))
    expect(list()).toEqual([])
    st().quietly((p) => void (p.shared = { by: { name: 'Bob' }, at: '' } as never))
    make(made('theirs'))
    expect(list()).toEqual([])
  })
  it('is nothing to do with Certiphase for an engineer who is not on the team', async () => {
    await begin('engineer', B)
    make(made('e'))
    putDown()
    await over.markThem()
    expect([list(), job()!.over]).toEqual([[], undefined])
  })
})
