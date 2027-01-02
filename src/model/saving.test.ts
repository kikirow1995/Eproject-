import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp, settle } from '../platform/fakeDevice'
import type { Project, ProjectMeta, Settings } from './types'

const jpg = (n: number) => `data:image/jpeg;base64,${'A'.repeat(n)}`
const names = (app: Awaited<ReturnType<typeof openApp>>) =>
  app
    .getState()
    .index.map((m) => m.name)
    .sort()

let d: ReturnType<typeof fakeDevice>
beforeEach(() => void (d = fakeDevice()))
afterEach(() => void vi.unstubAllGlobals())

describe('the app open in two windows', () => {
  it('keeps a job made in one when the other saves', async () => {
    const a = await openApp()
    await a.getState().createProject('Job one')
    const b = await openApp()
    await b.getState().createProject('Job two')
    a.getState().mutate((p) => void (p.name = 'Job one, edited'))
    await a.getState().save()
    await settle()
    const next = await openApp()
    expect(names(next)).toEqual(['Job one, edited', 'Job two'])
    // and each window lists what the other has saved
    expect(names(a)).toEqual(['Job one, edited', 'Job two'])
    expect(names(b)).toEqual(['Job one, edited', 'Job two'])
  })

  it('shows in one what has been changed in the other', async () => {
    const a = await openApp()
    await a.getState().createProject('Shared')
    const b = await openApp()
    expect(b.getState().project?.name).toBe('Shared')
    b.getState().mutate((p) => void (p.notes = 'typed in the second window'))
    await b.getState().save()
    await settle()
    expect(a.getState().project?.notes).toBe('typed in the second window')
    // carrying on from there is not a clash
    a.getState().mutate((p) => void (p.ref = 'J-1'))
    await a.getState().save()
    await settle()
    expect(names(a)).toEqual(['Shared'])
    expect(b.getState().project).toMatchObject({ ref: 'J-1', notes: 'typed in the second window' })
  })

  it('keeps both when the same job is changed in both at once', async () => {
    const a = await openApp()
    await a.getState().createProject('Shared')
    const b = await openApp()
    a.getState().mutate((p) => void (p.ref = 'from the first'))
    await settle(3)
    b.getState().mutate((p) => void (p.notes = 'from the second'))
    await a.getState().save()
    await b.getState().save()
    await settle()
    const next = await openApp()
    expect(names(next)).toEqual(['Shared', 'Shared (second version)'])
    const all = [...d.kept].filter(([k]) => k.startsWith('project:')).map(([, v]) => v as Project)
    expect(all.find((p) => p.name === 'Shared')).toMatchObject({ ref: 'from the first', notes: '' })
    expect(all.find((p) => p.name !== 'Shared')).toMatchObject({ ref: '', notes: 'from the second' })
    // taking the change back in the second does not write over the first
    b.getState().undo()
    await b.getState().save()
    expect((d.kept.get(`project:${a.getState().project!.id}`) as Project).ref).toBe('from the first')
  })

  it('gives each version it keeps a name of its own', async () => {
    const a = await openApp()
    await a.getState().createProject('Shared')
    const id = a.getState().project!.id
    for (const n of [1, 2]) {
      const b = await openApp()
      await b.getState().openProject(id)
      await a.getState().openProject(id)
      a.getState().mutate((p) => void (p.ref = `first ${n}`))
      await settle(3)
      b.getState().mutate((p) => void (p.notes = `second ${n}`))
      await a.getState().save()
      await b.getState().save()
      await settle()
    }
    expect(names(await openApp())).toEqual(['Shared', 'Shared (second version)', 'Shared (third version)'])
  })

  it('does not undo a setting changed in the other window', async () => {
    const a = await openApp()
    const b = await openApp()
    // both at the same moment, so neither has heard from the other
    a.getState().setSettings((s) => void (s.company.name = 'Example Electrical'))
    b.getState().setSettings((s) => void (s.theme = 'light'))
    await settle()
    expect(d.kept.get('settings')).toMatchObject({ company: { name: 'Example Electrical' }, theme: 'light' })
    expect(a.getState().settings.theme).toBe('light')
    expect(b.getState().settings.company.name).toBe('Example Electrical')
  })

  it('leaves a job that was deleted in the other, unless it has been changed here since', async () => {
    const a = await openApp()
    await a.getState().createProject('Gone')
    const b = await openApp()
    await b.getState().deleteProject(b.getState().project!.id)
    await settle()
    expect(a.getState().project).toBeNull()
    expect(a.getState().index).toEqual([])
  })
})

describe('what is on the device', () => {
  it('opens jobs saved by the version before, which kept one list for them all', async () => {
    const a = await openApp()
    await a.getState().createProject('First')
    await a.getState().createProject('Second')
    const rows = [...d.kept].filter(([k]) => k.startsWith('meta:'))
    for (const [k] of rows) d.kept.delete(k)
    d.kept.set('index', rows.map(([, v]) => ({ ...(v as ProjectMeta), pictures: undefined })))
    // one that dropped off that list is found again
    ;(d.kept.get('index') as ProjectMeta[]).pop()
    const b = await openApp()
    expect(names(b)).toEqual(['First', 'Second'])
    await settle(1700)
    expect(d.kept.has('index')).toBe(false)
    expect([...d.kept.keys()].filter((k) => k.startsWith('meta:'))).toHaveLength(2)
  })

  it('says so when the database will not open, and brings in what was done meanwhile', async () => {
    const a = await openApp()
    await a.getState().createProject('Kept safe')
    d.shut = true
    const b = await openApp()
    expect(b.getState().index).toEqual([])
    await settle(350)
    expect(b.getState().said?.text).toContain('still on this device')
    await b.getState().createProject('Done in the meantime')
    b.getState().setSettings((s) => void (s.certSeq = 9))
    await settle()
    d.shut = false
    const c = await openApp()
    expect(names(c)).toEqual(['Done in the meantime', 'Kept safe'])
    expect(c.getState().settings.certSeq).toBe(9)
    expect([...d.words.keys()].filter((k) => k.startsWith('eproject:'))).toEqual([])
  }, 10000)

  it('copies what has only just been typed', async () => {
    const a = await openApp()
    await a.getState().createProject('Job')
    a.getState().mutate((p) => void (p.occupier = p.ref = 'just typed'))
    await a.getState().duplicateProject(a.getState().project!.id)
    const copy = [...d.kept.values()].find((v) => (v as Project).name === 'Job (copy)') as Project
    expect(copy.occupier).toBe('just typed')
    // a new job has a number of its own to come
    expect(copy.ref).toBe('')
  })

  it('does not count typing in one job as part of what was typed in the last', async () => {
    const a = await openApp()
    await a.getState().createProject('One')
    a.getState().mutate((p) => void (p.ref = '1'), 'ref')
    await a.getState().createProject('Two')
    a.getState().mutate((p) => void (p.ref = '2'), 'ref')
    expect(a.getState().past).toHaveLength(1)
  })
})

describe('bringing builds in from a file', () => {
  const file = async (name: string, change?: (p: Project) => void) => {
    const { newProject } = await import('./ops')
    const p = newProject(name)
    p.updated = '2026-03-01T10:00:00.000Z'
    change?.(p)
    return p
  }

  it('restores the rest when one build in the backup is damaged', async () => {
    const a = await openApp()
    const got = await a.getState().restoreBackup([await file('Good'), { id: 'bad', name: 'Half', buildings: [], circuits: [] } as unknown as Project, null as unknown as Project, await file('Also good')], { company: { name: 'Example Electrical' } } as Settings)
    expect(got).toMatchObject({ added: 2, bad: 2 })
    expect(names(a)).toEqual(['Also good', 'Good'])
    expect(a.getState().settings.company.name).toBe('Example Electrical')
    expect(names(await openApp())).toEqual(['Also good', 'Good'])
  })

  it('carries on the numbers from where they had got to', async () => {
    const a = await openApp()
    const p = await file('Certified', (x) => void x.certificates.push({ id: 'c', formId: 'eic', number: 'EIC-0056', status: 'issued', created: '', updated: '', data: {} }))
    await a.getState().restoreBackup([p], { certSeq: 12, phrases: { extent: ['All of it'] }, trades: ['Plumber'], trade: { prices: { x: { cost: 2 } }, quoteSeq: 7, invoiceSeq: 3 } } as unknown as Settings)
    expect(a.getState().settings).toMatchObject({ certSeq: 57, phrases: { extent: ['All of it'] }, trades: ['Plumber'], trade: { quoteSeq: 7, invoiceSeq: 3 } })
    // a second restore changes nothing already here, and never goes back
    a.getState().setSettings((s) => void (s.trade!.quoteSeq = 20))
    await a.getState().restoreBackup([], { certSeq: 3, trade: { prices: { x: { cost: 9 }, y: { cost: 1 } }, quoteSeq: 8, invoiceSeq: 30 } } as unknown as Settings)
    expect(a.getState().settings).toMatchObject({ certSeq: 57, trade: { prices: { x: { cost: 2 }, y: { cost: 1 } }, quoteSeq: 20, invoiceSeq: 30 } })
  })

  it('opens the build here when the file is the same, takes a newer one, and keeps an older one beside it', async () => {
    const a = await openApp()
    const p = await file('Job')
    const put = (x: Project) => a.getState().importProject(x, {})
    expect((await put(p)).how).toBe('added')
    expect((await put(p)).how).toBe('same')
    expect(names(a)).toEqual(['Job'])
    expect((await put({ ...p, name: 'Job, later', updated: '2026-04-01T10:00:00.000Z' })).how).toBe('replaced')
    expect(names(a)).toEqual(['Job, later'])
    expect((await put(p)).how).toBe('beside')
    expect(names(a)).toEqual(['Job (older version)', 'Job, later'])
  })

  it('keeps a client’s copy apart from the job itself, and never puts an older one in place of a newer', async () => {
    const a = await openApp()
    const p = await file('Job')
    await a.getState().importProject(p, {})
    const shared = (at: string, name: string): Project => ({ ...p, name, shared: { by: { name: 'E', phone: '', email: '', website: '', logo: '' }, at } })
    for (let i = 0; i < 3; i++) await a.getState().importShared([shared('2026-05-02', 'Copy')])
    expect(names(a)).toEqual(['Copy', 'Job'])
    expect(await a.getState().importShared([shared('2026-05-01', 'Older copy')])).toMatchObject({ kept: 1 })
    expect(names(a)).toEqual(['Copy', 'Job'])
    expect(await a.getState().importShared([shared('2026-05-09', 'Newer copy')])).toMatchObject({ replaced: 1 })
    expect(names(a)).toEqual(['Job', 'Newer copy'])
    // the job comes back from a backup even where only the client's copy of it is on the device
    d = fakeDevice()
    const b = await openApp()
    await b.getState().importShared([shared('2026-05-02', 'Copy')])
    await b.getState().restoreBackup([p])
    await b.getState().restoreBackup([p])
    expect(names(b)).toEqual(['Copy', 'Job'])
  })
})

describe('a deleted job', () => {
  it('can be brought back as it was, and is gone for good when it is cleared away', async () => {
    const a = await openApp()
    await a.getState().createProject('Job')
    a.getState().mutate((p) => void (p.notes = 'typed just before'))
    const id = a.getState().project!.id
    await a.getState().binProject(id)
    expect(names(a)).toEqual([])
    // still there after the app is closed and opened again
    const b = await openApp()
    await settle()
    expect(b.getState().bin.map((x) => x.meta.name)).toEqual(['Job'])
    expect(await b.getState().unbin(b.getState().bin[0].key)).toBe(id)
    expect(names(b)).toEqual(['Job'])
    expect((d.kept.get(`project:${id}`) as Project).notes).toBe('typed just before')
    expect(b.getState().bin).toEqual([])
    await b.getState().binProject(id)
    await b.getState().emptyBin()
    expect([...d.kept.keys()].filter((k) => k.includes(id))).toEqual([])
  })

  it('goes, and can still be brought back, on a device that is full', async () => {
    const a = await openApp()
    await a.getState().createProject('Big job')
    a.getState().mutate((p) => void (p.notes = 'x'.repeat(20000)))
    await a.getState().save()
    const id = a.getState().project!.id
    // room for the one, not for a copy of it as well
    d.room = 30000
    await a.getState().binProject(id)
    expect(names(a)).toEqual([])
    const back = await a.getState().unbin(a.getState().bin[0].key)
    expect(back).toBe(id)
    expect(names(a)).toEqual(['Big job'])
  })
})

describe('pictures', () => {
  const withPhoto = async (name: string, id: string) => {
    const { newProject } = await import('./ops')
    return { ...newProject(name), photos: [{ id, on: { t: 'job' as const }, created: '', w: 4, h: 3 }] }
  }

  it('says when there is no room for one, and keeps the job', async () => {
    const a = await openApp()
    await a.getState().createProject('Job')
    d.room = 20000
    const { putPicture, getPicture } = await import('../platform/pictures')
    await expect(putPicture('big', jpg(50000))).rejects.toThrow()
    expect(await getPicture('big')).toBeUndefined()
    a.getState().mutate((p) => void (p.ref = 'still saved'))
    await a.getState().save()
    expect((d.kept.get(`project:${a.getState().project!.id}`) as Project).ref).toBe('still saved')
    const got = await a.getState().restoreBackup([await withPhoto('Second', 'big')], undefined, { big: jpg(50000), small: jpg(10) })
    expect(got).toMatchObject({ added: 1, lost: 1 })
  })

  it('goes only when no build has it, and not until it has been without one for a day', async () => {
    const a = await openApp()
    const { sweepPictures } = await import('../platform/pictures')
    const { pictureIds } = await import('./photos')
    await a.getState().restoreBackup([await withPhoto('One', 'both'), await withPhoto('Two', 'both')], undefined, { both: jpg(10), stray: jpg(10) })
    const used = () => new Set(a.getState().index.flatMap((m) => m.pictures ?? []))
    await a.getState().deleteProject(a.getState().index[0].id)
    expect(await sweepPictures(used(), 0)).toBe(0)
    expect(await sweepPictures(used(), 1000)).toBe(0)
    expect(await sweepPictures(used(), 90_000_000)).toBe(1)
    expect([...d.kept.keys()].filter((k) => k.startsWith('photo:'))).toEqual(['photo:both'])
    // those sent out with an issued certificate count as well
    expect(pictureIds({ ...(await withPhoto('x', 'a')), certificates: [{ photos: [{ id: 'b' }] }] } as unknown as Project)).toEqual(['a', 'b'])
  })

  it('are left alone if any build could not be read', async () => {
    const a = await openApp()
    await a.getState().restoreBackup([await withPhoto('One', 'mine')], undefined, { mine: jpg(10) })
    d.kept.set('project:broken', 'not a build')
    d.kept.set('loose', { mine: 0, stray: 0 })
    d.kept.set('photo:stray', jpg(10))
    await openApp()
    await settle(1700)
    expect(d.kept.has('photo:stray')).toBe(true)
    d.kept.delete('project:broken')
    await openApp()
    await settle(1700)
    expect(d.kept.has('photo:stray')).toBe(false)
    expect(d.kept.has('photo:mine')).toBe(true)
  }, 10000)
})

describe('what is on show in a drawing', () => {
  it('is as it was chosen for the job before, on this device', async () => {
    const a = await openApp()
    await a.getState().createProject('One')
    const { chooseLayers } = await import('./store')
    chooseLayers({ dims: false, plain: true })
    // put on show by the app itself, for a moment
    a.getState().setLayers({ allLevels: true, roof: false })
    await a.getState().createProject('Two')
    expect(a.getState().ui.layers).toMatchObject({ dims: false, plain: false, allLevels: false, roof: true, cables: true })
    chooseLayers({ dims: true, xray: true })
    const b = await openApp()
    expect(b.getState().ui.layers).toMatchObject({ dims: true, xray: true })
    // whatever else is found there is not taken for a choice
    d.words.set('eproject-looks', '{"layers":{"cables":"no","more":true}}')
    await b.getState().createProject('Three')
    expect(b.getState().ui.layers.cables).toBe(true)
    expect('more' in b.getState().ui.layers).toBe(false)
  })
})

describe('opened again after the phone has put it away', () => {
  /** The app put aside, dropped, and opened again so many hours later. */
  const after = async (hours: number) => {
    const { leavePlace } = await import('./store')
    leavePlace()
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + hours * 3600_000)
    return openApp()
  }
  afterEach(() => void vi.restoreAllMocks())

  it('comes back to the page of the job that was left', async () => {
    const a = await openApp()
    await a.getState().createProject('House')
    const { addLevel } = await import('./ops')
    a.getState().mutate((p) => void addLevel(p, p.buildings[0].id, 'First floor'))
    const up = a.getState().project!.buildings[0].levels.at(-1)!.id
    a.getState().setUi({ tab: 'more', moreView: 'photos', levelId: up })
    await a.getState().save()
    const b = await after(1)
    expect(b.getState().project?.name).toBe('House')
    expect(b.getState().ui).toMatchObject({ screen: 'project', tab: 'more', moreView: 'photos', levelId: up })
  })

  it('and to a page that belongs to no job', async () => {
    const a = await openApp()
    a.getState().setUi({ screen: 'papers' })
    expect((await after(1)).getState().ui.screen).toBe('papers')
  })

  it('but starts at the beginning the next morning', async () => {
    const a = await openApp()
    await a.getState().createProject('House')
    a.getState().setUi({ tab: 'certs' })
    const b = await after(12)
    expect(b.getState().project?.name).toBe('House')
    expect(b.getState().ui).toMatchObject({ screen: 'project', tab: 'model' })
  })

  it('and never at a page that would not draw, or on somebody else’s', async () => {
    const a = await openApp()
    await a.getState().createProject('House')
    a.getState().setUi({ tab: 'certs' })
    const { notBackHere } = await import('./store')
    notBackHere()
    expect((await after(0)).getState().ui.tab).toBe('model')
    vi.restoreAllMocks()

    const { useStore } = await import('./store')
    useStore.getState().setUi({ tab: 'notes' })
    const { leavePlace } = await import('./store')
    leavePlace()
    vi.resetModules()
    const { setWho } = await import('../platform/who')
    setWho('another')
    const { useStore: next } = await import('./store')
    await next.getState().init()
    expect(next.getState().ui.tab).toBe('model')
  })
})
