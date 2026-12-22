import { describe, expect, it } from 'vitest'
import { newCertificate } from '../certs/autofill'
import { buildDemo } from './demo'
import { addNote } from './notes'
import { logDay, startProgress } from './progress'
import { clientCopy, defaultShare, makePack, readPack, shareCounts } from './share'
import { defaultSettings } from './store'

const by = { name: 'Example Electrical', phone: '', email: '', website: '', logo: '' }
function job() {
  const p = buildDemo()
  p.notebook = []
  addNote(p, { text: 'Client asked for a brass finish', client: true })
  addNote(p, { text: 'Price was too low, watch the hours' })
  p.points[0].notes = 'Box is shallow'
  p.points[0].test.zs = 0.61
  p.certificates = [newCertificate('eic', p, defaultSettings()), newCertificate('eic', p, defaultSettings())]
  p.certificates[0].status = 'issued'
  const pr = startProgress(p, 'install')
  logDay(p, { date: '2026-03-02', engineer: 'A', hours: 8, people: 1, notes: 'Slow going', holdUps: '', stages: Object.fromEntries(pr.stages.map((s) => [s.id, 5])) })
  return p
}

describe('a copy for the client', () => {
  it('holds only what was chosen, and leaves the job itself alone', () => {
    const p = job()
    const before = JSON.stringify(p)
    const c = clientCopy(p, by)
    expect(JSON.stringify(p)).toBe(before)
    expect(c.shared?.by.name).toBe('Example Electrical')
    expect(c.notebook?.map((n) => n.text)).toEqual(['Client asked for a brass finish'])
    expect(JSON.stringify(c)).not.toContain('watch the hours')
    expect(c.certificates).toHaveLength(1)
    expect(c.certificates[0].status).toBe('issued')
    // who worked when is not shown unless asked for
    expect(p.progress!.days).toHaveLength(1)
    expect(c.progress?.stages.length).toBeGreaterThan(0)
    expect(c.progress?.days).toEqual([])
    expect(clientCopy(p, by, { ...defaultShare(), dayLog: true }).progress?.days).toHaveLength(1)
  })

  it('leaves out readings, remarks and progress when they are not wanted', () => {
    const p = job()
    const c = clientCopy(p, by, { ...defaultShare(), readings: false, remarks: false, progress: false, certs: 'none' })
    expect(c.points.every((x) => Object.keys(x.test).length === 0)).toBe(true)
    expect(c.circuits.every((x) => Object.keys(x.test).length === 0)).toBe(true)
    expect(JSON.stringify(c)).not.toContain('Box is shallow')
    expect(c.progress).toBeUndefined()
    expect(c.certificates).toEqual([])
    // what was drawn is all there
    expect(c.points).toHaveLength(p.points.length)
    expect(c.cables).toHaveLength(p.cables.length)
  })

  it('leaves out a certificate that has been replaced by a later one', () => {
    const p = job()
    p.certificates[1].status = 'issued'
    p.certificates[1].replacedBy = p.certificates[0].id
    expect(clientCopy(p, by).certificates.map((c) => c.id)).toEqual([p.certificates[0].id])
    expect(shareCounts(p, defaultShare()).certs).toBe(1)
  })

  it('counts what a copy would hold', () => {
    const n = shareCounts(job(), defaultShare())
    expect(n.notes).toBe(1)
    expect(n.private).toBe(1)
    expect(n.certs).toBe(1)
    expect(n.drafts).toBe(1)
    expect(n.remarks).toBeGreaterThanOrEqual(1)
  })

  it('goes into a file with others and comes back as copies', () => {
    const pack = makePack([job(), job()], by)
    const back = readPack(JSON.parse(JSON.stringify(pack)))!
    expect(back.shared).toBe(true)
    expect(back.projects).toHaveLength(2)
    expect(back.projects.every((p) => p.shared?.pack === pack.id)).toBe(true)
  })

  it('stays a copy even where the file has lost its mark, and a backup stays the job itself', () => {
    const pack = JSON.parse(JSON.stringify(makePack([job()], by)))
    delete pack.projects[0].shared
    expect(readPack(pack)!.projects[0].shared).toBeTruthy()
    const own = readPack({ project: JSON.parse(JSON.stringify(job())) })!
    expect(own.shared).toBe(false)
    expect(own.projects[0].shared).toBeUndefined()
  })

  it('refuses what is not one of its files', () => {
    for (const x of [null, 3, 'text', {}, { kind: 'client-pack' }, { kind: 'client-pack', projects: [{ a: 1 }] }, []]) expect(readPack(x)).toBeUndefined()
  })
})
