// What works on a job is fetched by itself (job.ts). In every other test it is there from the start: here it is still to come, as it
// is in the app.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp, settle } from '../platform/fakeDevice'
import { NOT_DOWNLOADED } from '../ui/lazy'
import type { Project } from './types'

type Store = Awaited<ReturnType<typeof openApp>>
const made = async () => (await import('./ops')).newProject('From elsewhere')

let d: ReturnType<typeof fakeDevice>
/** What works on a job, on its way: `come` lets it through, and with no `signal` it cannot be had. */
let net: { asked: number; signal: boolean; come: () => void; here: Promise<void> }
beforeEach(() => {
  d = fakeDevice()
  net = { asked: 0, signal: true, come: () => undefined, here: Promise.resolve() }
  net.here = new Promise((done) => (net.come = done))
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.doUnmock('./withjob')
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The app opened afresh, as somebody has it who has these jobs already: none is open, and one has been deleted. */
async function again(jobs = ['Mill Lane', 'Station Road', 'Old Forge']): Promise<{ s: Store; id: (name: string) => string; theirs: Project }> {
  const first = await openApp()
  for (const name of jobs) await first.getState().createProject(name)
  const id = (name: string) => first.getState().index.concat(first.getState().bin.map((x) => x.meta)).find((m) => m.name === name)!.id
  if (jobs.includes('Old Forge')) await first.getState().binProject(id('Old Forge'))
  await first.getState().closeProject()
  const theirs = await made()
  await settle()
  vi.stubEnv('MODE', 'production')
  vi.doMock('./withjob', async () => {
    net.asked++
    await net.here
    if (!net.signal) throw new TypeError('Failed to fetch dynamically imported module')
    return vi.importActual('./withjob')
  })
  const s = await openApp()
  await settle()
  return { s, id, theirs }
}

type Ways = Record<string, [does: (s: Store, id: (name: string) => string, theirs: Project) => Promise<unknown>, done: (s: Store, id: (name: string) => string) => boolean]>
const listed = (s: Store, name: string) => s.getState().index.some((m) => m.name === name)
const changed = (id: string) => (d.kept.get(`project:${id}`) as Project).ref === 'J-1'
/** Every way that a job is put on the screen, made, copied, brought in, or changed while it is shut. */
const WAYS: Ways = {
  'opened': [(s, id) => s.getState().openProject(id('Mill Lane')), (s) => s.getState().project?.name === 'Mill Lane'],
  'begun': [(s) => s.getState().createProject('New one'), (s) => s.getState().project?.name === 'New one'],
  'copied': [(s, id) => s.getState().duplicateProject(id('Mill Lane')), (s) => listed(s, 'Mill Lane (copy)')],
  'deleted': [(s, id) => s.getState().binProject(id('Mill Lane')), (s) => !listed(s, 'Mill Lane') && s.getState().bin.length === 2],
  'brought back': [(s) => s.getState().unbin(s.getState().bin[0].key), (s) => listed(s, 'Old Forge') && !s.getState().bin.length],
  'changed from the list': [(s, id) => s.getState().changeOther(id('Mill Lane'), (p) => void (p.ref = 'J-1')), (_, id) => changed(id('Mill Lane'))],
  'brought in from a file': [(s, _, p) => s.getState().importProject(p), (s) => s.getState().project?.name === 'From elsewhere'],
  'brought in from a backup': [(s, _, p) => s.getState().restoreBackup([p]), (s) => listed(s, 'From elsewhere')],
  'shared by somebody': [(s, _, p) => s.getState().importShared([{ ...p, shared: { by: { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' }, at: '2027-01-01T00:00:00Z' } }]), (s) => listed(s, 'From elsewhere')],
  'taken from the account': [async (_, __, p) => (await import('./store')).takeFromAccount(p), (s) => listed(s, 'From elsewhere')],
  'added without being opened': [async (_, __, p) => (await import('./store')).addQuietly(p), (s) => listed(s, 'From elsewhere')],
  'changed where it is kept': [async (_, id) => (await import('./store')).putIn(id('Mill Lane'), (p) => void (p.ref = 'J-1')), (_, id) => changed(id('Mill Lane'))],
}

describe('what works on a job, before it is here', () => {
  it('is not waited for by the list of jobs', async () => {
    const { s } = await again()
    expect(s.getState()).toMatchObject({ ready: true, project: null })
    expect(s.getState().index.map((m) => m.name).sort()).toEqual(['Mill Lane', 'Station Road'])
    expect(net.asked).toBe(0)
  })

  it.each(Object.entries(WAYS))('is waited for by a job that is %s, and nothing is done until then', async (_, [does, done]) => {
    const { s, id, theirs } = await again()
    const kept = structuredClone([...d.kept])
    const work = does(s, id, theirs)
    await settle()
    expect(net.asked).toBe(1)
    expect(done(s, id)).toBe(false)
    expect([...d.kept]).toEqual(kept)
    net.come()
    await work
    await settle()
    expect(done(s, id)).toBe(true)
  })

  it('leaves everything as it was when it cannot be fetched, says so, and is asked for again the next time', async () => {
    const { s, id, theirs } = await again()
    const kept = structuredClone([...d.kept])
    net.come()
    net.signal = false
    const said = await Promise.all(Object.entries(WAYS).map(async ([way, [does]]) => [way, await does(s, id, theirs).then(() => s.getState().said?.text, (e: Error) => e.message)]))
    expect(said).toEqual(Object.keys(WAYS).map((way) => [way, NOT_DOWNLOADED]))
    expect(Object.entries(WAYS).filter(([, [, done]]) => done(s, id))).toEqual([])
    expect(s.getState().project).toBeNull()
    expect([...d.kept]).toEqual(kept)
    net.signal = true
    await s.getState().openProject(id('Mill Lane'))
    expect(s.getState().project?.name).toBe('Mill Lane')
  })
})

describe('the way to what works on a job', () => {
  it('hands on all that is fetched, each thing by its own name', async () => {
    const [work, { withJob, ...door }] = await Promise.all([import('./withjob'), import('./job')])
    expect(withJob).toBeTypeOf('function')
    expect({ ...door }).toEqual({ ...work })
  })

  it('is gone by wherever a job is made ready for use outside of the store', () => {
    // in a test all of it is there anyway, so this is the only place where one that forgets to wait is noticed
    const files = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*'], { query: '?raw', eager: true, import: 'default' })
    const forgets = Object.entries(files).filter(([, text]) => /import \{[^}]*\b(migrate|metaOf)\b[^}]*\} from '[^']*store'/.test(text) && !/\bwithJob\(\)/.test(text))
    // these are only come to from what has waited already: a job that is open, a demo, or the making of an example
    expect(forgets.map(([f]) => f).sort()).toEqual(['../tour/account.ts', '../tour/tour.ts', '../try/world.ts', './examples/finish.ts'])
  })
})
