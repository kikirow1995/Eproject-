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

let d: ReturnType<typeof fakeDevice>
beforeEach(() => {
  d = fakeDevice()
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

    d = fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toBe('Backup restored: 1 build added.')
    expect(await b.getPicture('one')).toBe(jpg('one'))
    expect(await b.getPicture('plan')).toBe(jpg('plan'))
    expect(b.S().settings.company.name).toBe('Example Electrical')
    expect(await b.takeIn(text)).toContain('1 already here')
  })

  it('makes one of a single build in the same way, with only its own photos', async () => {
    const a = await app()
    await withPictures(a)
    const id = a.S().project!.id
    await a.S().createProject('Another')
    await a.exportProject(id)
    const text = await sent[0].blob.text()
    d = fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toBe('Project imported.')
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
    expect(await a.takeIn(file)).toBe('Project imported.')
    expect(await a.takeIn(file)).toContain('already here')
    expect(await a.takeIn('{"app":"eproject","projects":[{"id"')).toContain('damaged')
    expect(await a.takeIn('hello')).toContain('not an EProject backup')
    expect(await a.takeIn(JSON.stringify({ kind: 'backup', projects: [{ id: 'x' }, { ...old, id: 'y' }] }))).toBe('Backup restored: 1 build added. 1 build in the file is damaged and could not be brought in.')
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

    d = fakeDevice()
    const b = await app()
    expect(await b.takeIn(text)).toContain('read-only copy')
    expect(b.S().project?.shared).toBeTruthy()
    expect(await b.getPicture('one')).toBe(jpg('one'))
    expect(await b.getPicture('mine')).toBeUndefined()
    await settle()
  })
})
