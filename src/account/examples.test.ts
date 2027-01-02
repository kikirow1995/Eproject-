// The app's own examples have made-up people and money on them. Whatever is done with one, none of it gets to the account, to the
// people in it, or among the company's own figures.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tradeOf } from '../model/quote'
import type { Project } from '../model/types'
import { A, addPicture, newDevice, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'

let s: ReturnType<typeof fakeServer>
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  s = fakeServer()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
/** The creator, signed in on a device of their own. */
async function creator() {
  person(s, A, 'creator', 'Alan')
  signIn(s, A, newDevice())
  const one = await page()
  const open = await import('../model/examples/open')
  return { ...one, ...open, line: (id: string) => one.st().index.find((m) => m.id === id) }
}
const names = () => [...s.jobs.values()].filter((r) => !r.deleted_at).map((r) => r.data.name as string)

describe('an example that is only looked at', () => {
  it('is in no list, is not saved, and cannot be changed', async () => {
    const one = await creator()
    await one.st().createProject('12 High Street')
    const real = one.st().project!.id
    await one.openExample('home')
    const { lookedAt, readOnly } = one.store
    expect(one.st().project!.example).toBe('home')
    expect([lookedAt(one.st()), readOnly(one.st())]).toEqual([true, true])
    const was = one.st().project
    one.st().mutate((p) => void (p.name = 'Mine now'))
    expect(one.st().project).toBe(was)
    expect(one.st().said?.text).toBe(one.store.ONLY_AN_EXAMPLE)
    await one.st().save()
    // its papers are in the name of the company that did the work, and not of whoever is looking
    const { settingsOn } = await import('../model/company')
    expect(settingsOn(one.st().project!, one.st().settings).company.name).toBe('Carter Electrical')
    // as its client sees it, and back
    await one.st().viewAsClient(true)
    expect([lookedAt(one.st()), one.st().project!.shared?.by.name]).toEqual([true, 'Carter Electrical'])
    await one.st().viewAsClient(false)
    expect(one.st().index.map((m) => m.id)).toEqual([real])
    await one.st().closeProject()
    await one.sync.syncNow()
    expect(names()).toEqual(['12 High Street'])
    expect([...s.files.keys()]).toEqual([])
  })

  it('is left alone by the assistant, which is told how there could be one to change', async () => {
    const one = await creator()
    await one.openExample('home')
    const was = one.st().project
    const { runTool } = await import('../ai/tools')
    for (const [name, x] of [
      ['change', { changes: [{ id: 'job', set: { name: 'Mine' } }] }],
      ['note', { text: 'Hello' }],
      ['build', { buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'New', box: [0, 0, 2, 2] }] }] }] }],
    ] as const)
      expect(await runTool(name, x), name).toMatchObject({ wrong: true, text: expect.stringContaining('Keep a copy') })
    expect(one.st().project).toBe(was)
  })

  it('stays open while another window saves something, and when a demo that was played over it is done', async () => {
    const one = await creator()
    await one.st().createProject('12 High Street')
    const real = one.st().project!.id
    await one.st().save()
    const other = await page()
    await one.openExample('home')
    const was = one.st().project
    const still = () => one.st().project === was && !one.st().said
    await other.st().createProject('5 Station Road')
    await other.st().save()
    await vi.waitFor(() => expect(one.st().index).toHaveLength(2))
    expect(still()).toBe(true)
    // the way back looks again as well, in its own time
    const table = await one.store.stepAside()
    expect(one.st().project).toBeNull()
    await table.back()
    await new Promise((r) => setTimeout(r, 50))
    expect(still()).toBe(true)
    // a job of their own that is deleted there is put away here, as it always was
    await one.st().openProject(real)
    await other.st().deleteProject(real)
    await vi.waitFor(() => expect(one.st().project).toBeNull())
    expect(one.st().said?.text).toContain('deleted in another window')
  })

  it('opens a site on the whole of it, with nothing in the hand to lay it out with', async () => {
    const one = await creator()
    await one.openExample('site')
    const grounds = one.st().project!.buildings.find((b) => b.grounds)!
    expect(one.st().ui).toMatchObject({ tool: 'select', buildingId: grounds.id, levelId: grounds.levels[0].id })
    // or straight to what was asked for
    const third = (p: Project) => p.buildings.find((b) => b.name === 'Plot 3')!
    await one.openExample('site', { to: (p) => ({ t: 'board', id: p.boards.find((b) => b.buildingId === third(p).id)!.id }) })
    expect(one.st().ui).toMatchObject({ tool: 'select', buildingId: third(one.st().project!).id })
  })
})

describe('a copy that is kept of one', () => {
  it('stays on the device, photos and all, while real jobs go up', async () => {
    const one = await creator()
    await one.openExample('home')
    const id = (await one.keepCopy())!
    expect(one.st().project).toMatchObject({ id, name: 'Example — 8 Orchard Road', example: 'home', client: { name: 'Pat Lowe', phone: '', email: '' } })
    // what it counts for is said as it is kept, as the strip over it has no room for that on a phone
    expect(one.st().said?.text).toMatch('It stays on this device, and nothing on it counts as yours.')
    expect(one.store.readOnly(one.st())).toBe(false)
    // nor can anybody made up be reached from what was made out to them
    const certs = one.st().project!.certificates
    expect([certs.length > 0, ...certs.flatMap((c) => [c.data.clientName, c.data.clientPhone, c.data.clientEmail])]).toEqual([true, ...certs.flatMap(() => ['Pat Lowe', undefined, undefined])])
    await addPicture(one, 'pic-on-example')
    await one.st().createProject('12 High Street')
    await addPicture(one, 'pic-on-real')
    await one.sync.syncNow()
    expect(names()).toEqual(['12 High Street'])
    expect([...s.files.keys()].map((f) => f.split('/').pop())).toEqual(['pic-on-real'])
    // it holds nothing up, and nobody is told that it has still to be sent
    expect(one.who().sync).toBe('idle')
    expect(await one.sync.unsentIds()).toEqual([])
    // the real one has their lists on the other side looked at, which goes on by itself after the rest: this account has none, and is not asked about them again
    const { useTheirs } = await import('./theirs')
    await vi.waitFor(() => expect(useTheirs.getState().at).toMatchObject({ busy: false, wrong: expect.any(String) }), 5000)
    s.log.length = 0
    await one.st().openProject(id)
    one.st().mutate((p) => void (p.notes = 'Tried something'))
    await one.sync.syncNow(true)
    expect(s.log).toEqual([])
    expect(JSON.stringify([...s.jobs.values()])).not.toContain('Orchard')
  })

  it('is not taken off the device by keeping the two in step, and goes in a backup', async () => {
    const one = await creator()
    await one.openExample('site')
    const id = (await one.keepCopy())!
    await one.sync.syncNow()
    signIn(s, A, newDevice())
    const phone = await page()
    await phone.sync.syncNow()
    expect(phone.st().index).toEqual([])
    expect(one.line(id)?.example).toBe(true)
  })

  it('cannot be sent to anybody', async () => {
    const one = await creator()
    await one.openExample('home')
    const id = (await one.keepCopy())!
    const { copiesOf, sentOf, placeOf } = await import('./share')
    const no = /example, so nothing on it goes to anybody/
    expect(() => placeOf(id)).toThrow(no)
    await expect(copiesOf(id)).rejects.toThrow(no)
    await expect(sentOf(id)).rejects.toThrow(no)
    // nor one that is only looked at
    await one.st().closeProject()
    await one.openExample('work')
    expect(() => placeOf(one.st().project!.id)).toThrow('could not be found')
  })

  it('has nothing owed, due, booked or on the go in its line, and nobody it is for', async () => {
    const one = await creator()
    for (const id of ['home', 'trade', 'site', 'work'] as const) {
      await one.openExample(id)
      const line = one.line((await one.keepCopy())!)!
      expect(line).toMatchObject({ example: true, papers: [], certs: [], dues: [], todo: [], clientName: '' })
      for (const k of ['client', 'status', 'progress', 'logged', 'booked', 'kit', 'open'] as const) expect(line, k).not.toHaveProperty(k)
    }
    const { clientsOf } = await import('../model/party')
    expect(clientsOf(one.st().index)).toEqual([])
    // one more of the same says so
    await one.openExample('site')
    await one.keepCopy()
    expect(one.st().project!.name).toBe('Example — Orchard Rise (2)')
    // several of them are made one after another, which takes its time on a busy machine
  }, 60_000)

  it('has numbers of its own on what is made on it, and none of the company’s next ones', async () => {
    const one = await creator()
    one.st().setSettings((x) => void ((x.certSeq = 40), (x.trade = { ...tradeOf(x), invoiceSeq: 30 })))
    await one.openExample('home')
    await one.keepCopy()
    const { startCertificate } = await import('../certs/actions')
    startCertificate('eic')
    expect(one.st().project!.certificates[0].number).toBe('EIC-0005')
    expect(one.st().settings).toMatchObject({ certSeq: 40, trade: { invoiceSeq: 30 } })
  })

  it('uses up none of the company’s numbers, however it is copied', async () => {
    const one = await creator()
    const run = () => [one.st().settings.certSeq, tradeOf(one.st().settings).quoteSeq, tradeOf(one.st().settings).invoiceSeq]
    const before = run()
    await one.openExample('home')
    const id = (await one.keepCopy())!
    const { startAgain } = await import('../model/again')
    const { fillJob, noJob } = await import('../model/jobstart')
    await one.st().duplicateProject(id)
    expect(one.st().index.map((m) => [m.name, m.example])).toEqual([
      ['Example — 8 Orchard Road (copy)', true],
      ['Example — 8 Orchard Road', true],
    ])
    await one.st().createProject('', true)
    await one.st().createProject('', 'site')
    expect(one.st().index.every((m) => m.example)).toBe(true)
    await one.st().restoreBackup([{ ...one.st().project!, id: 'from-a-backup' }])
    expect(run()).toEqual(before)
    // a job begun from it is a real one, with none of what was made up
    const made = (await one.st().duplicateProject(id, (p) => (startAgain(p, {}), fillJob(p, noJob()), void (p.name = '5 Station Road'))))!
    expect(one.line(made)).not.toHaveProperty('example')
    await one.st().openProject(made)
    const p = one.st().project!
    expect(p).not.toHaveProperty('example')
    for (const k of ['quote', 'quotes', 'explains', 'wishes', 'notebook', 'photos'] as const) expect(p[k] ?? [], k).toEqual([])
    expect(p.circuits.length).toBeGreaterThan(5)
    expect(JSON.stringify(p).match(/Carter|Alex|Pat Lowe|Oakfield|Orchard|Westbury|01632|\.example|demo-/g)).toBeNull()
    expect(run()).toEqual(before)
    await one.sync.syncNow()
    expect(names()).toEqual(['5 Station Road'])
    // nor is a building or a road on it still named after the place that is made up
    for (const [from, said] of [['work', /Harbour|Quay/], ['site', /Orchard/], ['plots', /Mill Lane/]] as const) {
      await one.openExample(from)
      const on = (await one.st().duplicateProject((await one.keepCopy())!, (p) => (startAgain(p, {}), fillJob(p, noJob()), void (p.name = 'A real one'))))!
      await one.st().openProject(on)
      expect(JSON.stringify(one.st().project).match(said), from).toBeNull()
      expect(one.st().project!.roads!.every((r) => r.name.trim()), from).toBe(true)
    }
    // several of them are made one after another, which takes its time on a busy machine
  }, 60_000)

  it('that is in the account all the same is kept in step there, and not read as deleted', async () => {
    const one = await creator()
    await one.st().createProject('12 High Street')
    await one.sync.syncNow()
    const id = one.st().project!.id
    one.st().mutate((p) => void (p.example = 'home'))
    await one.sync.syncNow()
    expect(names()).toEqual(['12 High Street'])
    one.st().mutate((p) => void (p.notes = 'Changed'))
    await one.sync.syncNow(true)
    expect([...s.jobs.values()].map((r) => [r.id, r.deleted_at, r.data.notes])).toEqual([[id, null, 'Changed']])
  })

  it('is not one of the jobs that the Certiphase side knows', async () => {
    const one = await creator()
    await one.openExample('work')
    const id = (await one.keepCopy())!
    await one.st().createProject('12 High Street')
    const { mine } = await import('./certiphaseDb')
    const { drawnFrom } = await import('./certiphaseJobs')
    expect(mine().map((m) => m.name)).toEqual(['12 High Street'])
    expect(drawnFrom(one.st().index).find((d) => d.id === id)?.sample).toBe(true)
  })
})
