import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp, settle } from '../platform/fakeDevice'
import type { Project } from './types'

const jpg = (s: string) => `data:image/jpeg;base64,${s}`
let sent: { blob: Blob; name: string }[]

async function app() {
  const useStore = await openApp()
  const pictures = await import('../platform/pictures')
  vi.doMock('../platform/send', () => ({ sendFile: async (blob: Blob, name: string) => (sent.push({ blob, name }), 'saved') }))
  const backup = await import('./backup')
  return { S: () => useStore.getState(), ...pictures, ...backup }
}

beforeEach(() => {
  fakeDevice()
  sent = []
})
afterEach(() => {
  vi.doUnmock('../platform/send')
  vi.unstubAllGlobals()
})

/** A job with a photo, a plan under a floor and a private photo. */
async function withPictures(a: Awaited<ReturnType<typeof app>>) {
  await a.S().createProject('Job')
  for (const x of ['one', 'plan', 'mine']) await a.putPicture(x, jpg(x))
  a.S().mutate((p) => {
    p.photos = [
      { id: 'one', on: { t: 'job' }, created: '', w: 1, h: 1 },
      { id: 'mine', on: { t: 'job' }, created: '', w: 1, h: 1, private: true },
    ]
    p.buildings[0].levels[0].underlay = { photoId: 'plan', x: 0, y: 0, scale: 1, opacity: 1, w: 1, h: 1 }
  })
}

describe('backups', () => {
  it('goes out with its photos and comes back into an empty device', async () => {
    const a = await app()
    await withPictures(a)
    a.S().setSettings((s) => void (s.company.name = 'Example Electrical'))
    await a.backupAll()
    expect(sent[0].name).toMatch(/^EProject-backup-\d{4}-\d\d-\d\d\.eproject\.json$/)
    const text = await sent[0].blob.text()
    expect(Object.keys(JSON.parse(text).pictures).sort()).toEqual(['mine', 'one', 'plan'])

    fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toBe('Backup restored: 1 build added.')
    expect(await b.getPicture('one')).toBe(jpg('one'))
    expect(await b.getPicture('plan')).toBe(jpg('plan'))
    expect(b.S().settings.company.name).toBe('Example Electrical')
    expect(await b.takeIn(text)).toContain('1 already here')
  })

  it('takes what they have made for the library with it, wherever that is kept, and one from before there was a library is as good', async () => {
    const thing = (id: string, v: number, name: string) => ({ id, v, kind: 'item' as const, name, group: 'Seating', made: 'you' as const, spec: { t: 'model' as const, w: 1, d: 1, ht: 1, stands: 'floor' as const, code: 'STL', parts: [{ s: 'box' as const, size: [1, 1, 1] as [number, number, number], at: [0, 0.5, 0] as [number, number, number], tone: '#8a5a3c' }] } })
    const a = await app()
    await a.S().createProject('Job')
    await a.backupAll()
    const before = await sent[0].blob.text()
    expect(before).not.toContain('myThings')
    // one with the settings, and two that the account has
    a.S().setSettings((s) => void (s.myThings = [thing('here', 1, 'Kept here')]))
    const { useMade } = await import('./made')
    useMade.setState({ own: [thing('there', 3, 'In the account'), thing('both', 2, 'The later one')] })
    a.S().setSettings((s) => void s.myThings!.push(thing('both', 1, 'The one before')))
    await a.backupAll()
    const text = await sent[1].blob.text()
    // and nothing is put in the settings by making it
    expect(a.S().settings.myThings).toHaveLength(2)

    fakeDevice()
    const b = await app()
    await b.takeIn(text)
    const names = () => b.S().settings.myThings?.map((t) => `${t.name} ${t.v}`)
    expect(names()).toEqual(['In the account 3', 'The later one 2', 'Kept here 1'])
    await b.takeIn(before)
    expect(names()).toHaveLength(3)
  })
  it('has the furniture in it, with the things that were made for the job, and all of it comes back as it was', async () => {
    const a = await app()
    await a.S().createProject('Job')
    const stool = { id: 'my-stool', v: 1, kind: 'item', name: 'Round stool', group: 'Seating', spec: { t: 'model', w: 0.4, d: 0.4, ht: 0.5, stands: 'floor', code: 'STL', parts: [{ s: 'box', at: [0, 0.25, 0], size: [0.4, 0.5, 0.4], tone: '#334455' }] } }
    a.S().mutate((p) => {
      const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
      const put = (id: string, more: object) => p.assets.push({ id, tag: `B01-T-${id}`, name: id, category: 'other', buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0, w: 0.4, d: 0.4, ht: 0.5, angle: 0.3, notes: '', pat: [], ...more } as unknown as Project['assets'][number])
      put('sofa', { lib: 'sofa-3', plain: true, tints: ['#8a5a2b'] })
      put('stool', { lib: 'my-stool', plain: true })
      put('boiler', { kind: 'boiler', front: true })
      p.lib = [stool] as unknown as Project['lib']
    })
    const was = JSON.parse(JSON.stringify(a.S().project)) as Project
    expect(was.assets).toHaveLength(3)
    await a.backupAll()
    const text = await sent[0].blob.text()

    fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toBe('Backup restored: 1 build added.')
    await b.S().openProject(was.id)
    const now = JSON.parse(JSON.stringify(b.S().project)) as Project
    expect(now.assets).toEqual(was.assets)
    expect(now.lib).toEqual(was.lib)
  })

  it('makes one of a single build in the same way, with only its own photos', async () => {
    const a = await app()
    await withPictures(a)
    const id = a.S().project!.id
    await a.S().createProject('Another')
    await a.exportProject(id)
    const text = await sent[0].blob.text()
    fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toBe('Build brought in.')
    expect(b.S().project?.name).toBe('Job')
    expect(await b.getPicture('mine')).toBe(jpg('mine'))
    await a.exportProject(a.S().project!.id)
    expect(JSON.parse(await sent[1].blob.text()).pictures).toBeUndefined()
  })

  it('is of the job itself even while it is being looked at as the client will see it', async () => {
    const a = await app()
    await withPictures(a)
    a.S().mutate((p) => void p.notebook!.push({ id: 'n', kind: 'note', text: 'mine alone', on: { t: 'job' }, created: '' }))
    await a.S().viewAsClient(true)
    expect(a.S().project!.notebook).toEqual([])
    await a.exportProject(a.S().project!.id)
    await a.backupAll()
    for (const { blob } of sent) {
      const f = JSON.parse(await blob.text())
      const p: Project = f.project ?? f.projects[0]
      expect(p.shared).toBeUndefined()
      expect(p.notebook).toHaveLength(1)
      expect(p.photos).toHaveLength(2)
    }
  })

  it('opens files from before there were photos, and says what is wrong with ones it cannot', async () => {
    const a = await app()
    await a.S().createProject('Old')
    const { photos: _none, ...old } = a.S().project!
    const file = JSON.stringify({ app: 'eproject', version: 1, project: old }, null, 1)
    await a.S().deleteProject(old.id)
    expect(await a.takeIn(file)).toBe('Build brought in.')
    expect(await a.takeIn(file)).toContain('already here')
    expect(await a.takeIn('{"app":"eproject","projects":[{"id"')).toContain('damaged')
    expect(await a.takeIn('hello')).toContain('not an EProject backup')
    expect(await a.takeIn(JSON.stringify({ kind: 'backup', projects: [{ id: 'x' }, { ...old, id: 'y' }] }))).toBe('Backup restored: 1 build added. 1 build in the file is damaged and could not be brought in.')
  })

  it('says so when it was saved while the app was being tried out, and never comes in as theirs', async () => {
    const a = await app()
    const { marked } = await import('./actions')
    const { useTry } = await import('../try/state')
    await withPictures(a)
    await a.backupAll()
    const { blob, name } = sent[0]
    // their own goes out just as it is
    expect(marked(blob, name)[0]).toBe(blob)
    expect(marked(blob, name)[1]).toBe(name)
    useTry.setState({ on: 'owner' })
    const [made, called] = marked(blob, name)
    expect(called).toBe(`Made up - ${name}`)
    // it is only said once, however many hands it goes through
    expect(marked(made, called)[0]).toBe(made)
    const text = await made.text()
    expect(await a.takeIn(text)).toContain('1 already here')

    fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toContain('made up, so nothing has been brought in')
    expect(b.S().index).toEqual([])
    expect(await b.takeIn(await blob.text())).toBe('Backup restored: 1 build added.')
  })

  it('is not saved, and theirs is not put down as backed up, when somebody made up asked for it and is gone by the time that it is ready', async () => {
    const a = await app()
    const { useTry } = await import('../try/state')
    await withPictures(a)
    const [{ id }] = a.S().index
    for (const ask of [a.backupAll, () => a.backupSome([id]), () => a.exportProject(id)]) {
      useTry.setState({ on: 'owner' })
      const ready = ask()
      useTry.setState({ on: undefined })
      await ready
    }
    expect(sent).toEqual([])
    expect(a.S().settings.lastBackup).toBeUndefined()
    // and what they ask for themselves is
    for (const ask of [a.backupAll, () => a.backupSome([id]), () => a.exportProject(id)]) await ask()
    expect(sent).toHaveLength(3)
    expect(a.S().settings.lastBackup).toBeTruthy()
  })

  it('says on a PDF of one of the app’s own examples what it is, as it reads like a real one', async () => {
    const a = await app()
    const { marked } = await import('./actions')
    const pdf = new Blob(['%PDF'], { type: 'application/pdf' })
    const called = (name: string) => marked(pdf, name)[1]
    await a.S().createProject('8 Orchard Road')
    expect(called('EIC-0002 8 Orchard Road.pdf')).toBe('EIC-0002 8 Orchard Road.pdf')
    a.S().mutate((p) => void (p.example = 'house'))
    expect(called('EIC-0002 8 Orchard Road.pdf')).toBe('Example - EIC-0002 8 Orchard Road.pdf')
    // not twice, and only where it could be taken for a real one: a job’s own file says inside that it is an example
    expect(called(called('EIC-0002 8 Orchard Road.pdf'))).toBe('Example - EIC-0002 8 Orchard Road.pdf')
    expect(called('Example-8-Orchard-Road-chart.pdf')).toBe('Example-8-Orchard-Road-chart.pdf')
    expect(called('Build-8-Orchard-Road.eproject.json')).toBe('Build-8-Orchard-Road.eproject.json')
  })
})

describe('the file for a client', () => {
  it('carries only the pictures that go with it, and opens read-only with them', async () => {
    const a = await app()
    await withPictures(a)
    a.S().mutate((p) => void (p.quote = { number: 'Q1', date: '', validDays: 1, lines: [], rate: 1, markup: 1, detail: 'total', terms: '' }))
    const o = (await import('./share')).defaultShare()
    const { blob, builds } = await a.clientFile([a.S().project!.id], o)
    expect(builds).toBe(1)
    const text = await blob.text()
    expect(Object.keys(JSON.parse(text).pictures).sort()).toEqual(['one'])
    expect(text).not.toContain('"quote"')
    const bare = await a.clientFile([a.S().project!.id, 'not-here'], { ...o, photos: false })
    expect(bare.missed).toBe(1)
    expect(JSON.parse(await bare.blob.text()).pictures).toBeUndefined()

    fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toContain('read-only copy')
    expect(b.S().project?.shared).toBeTruthy()
    expect(await b.getPicture('one')).toBe(jpg('one'))
    expect(await b.getPicture('mine')).toBeUndefined()
    await settle()
  })
})
