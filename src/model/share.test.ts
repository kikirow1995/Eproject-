import { describe, expect, it } from 'vitest'
import { newCertificate } from '../certs/autofill'
import { buildDemo } from './demo'
import { addNote } from './notes'
import { defaultSupply } from './ops'
import { pictureIds } from './photos'
import { logDay, startProgress } from './progress'
import { clientCopy, defaultShare, emptyPages, guessShare, makePack, readPack, sayShare, shareCounts, shareFor } from './share'
import { defaultSettings } from './store'
import { anySaid, isRead, saidOf } from './supply'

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

  it('leaves nothing behind that was typed as a remark, wherever it was typed', () => {
    const p = job()
    const secret = 'SECRET'
    const floor = p.buildings[0].levels.find((l) => l.stairs?.length)!
    floor.stairs[0].notes = secret
    p.assets[0].pat = [{ date: '2026-01-01', cls: 'I', visual: true, result: 'pass', by: '', note: secret, earthOhm: 0.077 }]
    p.points[1].joins = { N: { type: 'conn-block', note: secret } } as never
    p.boards[0].make = secret
    p.circuits[0].test.remarks = secret
    p.points[1].test.note = secret
    p.cables[0].test = { r1: 0.1, note: secret }
    p.schematics = [{ id: 's', name: 'Two-way', parts: [], wires: [], notes: secret, created: '' }]
    p.roads = [{ id: 'r', name: 'Drive', kind: 'road', pts: [], width: 3, notes: secret }] as never
    expect(shareCounts(p, defaultShare()).remarks).toBeGreaterThanOrEqual(9)
    expect(JSON.stringify(clientCopy(p, by, { ...defaultShare(), remarks: false }))).not.toContain(secret)
    expect(JSON.stringify(clientCopy(p, by))).toContain(secret)
  })

  it('leaves out what was measured at the boards and the supply along with the other readings', () => {
    const p = job()
    p.boards[0].zdb = 0.311
    p.boards[0].ipf = 1.234
    p.supply.ze = 0.222
    p.supply.pfc = 1.777
    p.assets[0].pat = [{ date: '2026-01-01', cls: 'I', visual: true, result: 'pass', by: '', note: '', earthOhm: 0.077 }]
    // without the times in it: a job saved at 20:45:00.222 has 0.222 in it
    const text = JSON.stringify(clientCopy(p, by, { ...defaultShare(), readings: false, certs: 'none' })).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, '')
    for (const n of ['0.311', '1.234', '0.222', '1.777', '0.077']) expect(text).not.toContain(n)
    expect(JSON.stringify(clientCopy(p, by))).toContain('0.311')
  })

  it('has no reading of the supply where they are left out, nor anything that looks like one', () => {
    for (const earthing of ['TN-S', 'TN-C-S (PME)', 'TT'] as const)
      for (const old of [false, true]) {
        const p = job()
        Object.assign(p.supply, { earthing, ze: 0.42, pfc: 1.1, how: 'Measurement', polarityConfirmed: true, earthChecked: true, bondChecked: true, electrodeRa: 61, fuseRating: 80 })
        p.supply.said = ['earthing', 'ze', 'pfc', 'fuse']
        // from before it was kept what somebody had put in
        if (old) delete p.supply.said
        const s = clientCopy(p, by, { ...defaultShare(), readings: false }).supply
        expect([saidOf(s, 'ze'), saidOf(s, 'pfc'), s.how, s.polarityConfirmed, s.earthChecked, s.bondChecked, s.electrodeRa]).toEqual([false, false, undefined, false, undefined, undefined, undefined])
        // what is there is not a reading, and is still said
        expect([s.earthing, s.fuseRating, saidOf(s, 'fuse'), saidOf(s, 'earthing')]).toEqual([earthing, 80, true, true])
        expect(clientCopy(p, by).supply).toEqual(p.supply)
        // so that its sheet leaves out that part, and not shows them that none of it was done
        expect([isRead(s), isRead(clientCopy(p, by).supply)]).toEqual([false, true])
      }
    // one that nobody has been through says no more of itself than it did
    const p = job()
    p.supply = { ...defaultSupply(), polarityConfirmed: true, bondWater: true, bondGas: true }
    delete p.supply.said
    expect(anySaid(clientCopy(p, by, { ...defaultShare(), readings: false }).supply)).toBe(false)
  })

  it('has a way to what was explained to them, where there is nothing else to read', () => {
    const p = job()
    Object.assign(p, { notebook: [], observations: [], explains: [{ id: 'e1', name: 'Turning it off', created: '', client: true, steps: [{ id: 's1', pic: 'a', w: 1, h: 1, view: 'plan', marks: [], words: 'This one' }] }] })
    expect(emptyPages(clientCopy(p, by))).not.toContain('jobs')
    expect(emptyPages(clientCopy(p, by))).toContain('notes')
    delete p.explains![0].client
    expect(emptyPages(clientCopy(p, by))).toContain('jobs')
  })

  it('never carries what the job is priced at, or where it has got to', () => {
    const p = job()
    p.quote = { number: 'Q0001', date: '2026-01-01', validDays: 30, lines: [], rate: 45, markup: 15, detail: 'total', terms: '' }
    p.status = 'quoted'
    const c = clientCopy(p, by)
    expect(c.quote).toBeUndefined()
    expect(c.status).toBeUndefined()
  })

  it('takes a photo only where it is wanted, not private, and what it is of goes too', () => {
    const p = job()
    const [open, hidden] = [p.notebook!.find((n) => n.client)!, p.notebook!.find((n) => !n.client)!]
    p.observations = [
      { id: 'ob', code: 'NOTE', text: '', where: '', created: '', resolved: false },
      { id: 'c2', code: 'C2', text: '', where: '', created: '', resolved: false },
    ]
    const at = (id: string, on: NonNullable<typeof p.photos>[number]['on'], priv?: boolean) => ({ id, on, created: '', w: 1, h: 1, ...(priv ? { private: true } : {}) })
    p.photos = [at('job', { t: 'job' }), at('priv', { t: 'job' }, true), at('note', { t: 'note', id: open.id }), at('own', { t: 'note', id: hidden.id }), at('day', { t: 'day', id: p.progress!.days[0].id }), at('pin', { t: 'obs', id: 'ob' }), at('fault', { t: 'obs', id: 'c2' })]
    const ids = (o: Partial<ReturnType<typeof defaultShare>>) => clientCopy(p, by, { ...defaultShare(), ...o }).photos?.map((x) => x.id)
    expect(ids({})).toEqual(['job', 'note', 'pin', 'fault'])
    expect(ids({ dayLog: true })).toEqual(['job', 'note', 'day', 'pin', 'fault'])
    expect(ids({ remarks: false })).toEqual(['job', 'note', 'fault'])
    expect(ids({ photos: false })).toBeUndefined()
    expect(shareCounts(p, defaultShare())).toMatchObject({ photos: 4, photosKept: 3 })
    expect(shareCounts(p, { ...defaultShare(), photos: false })).toMatchObject({ photos: 4 })
  })

  it('sends a certificate without the workings behind it, and with the photos that were printed on it', () => {
    const p = job()
    const c = p.certificates[0]
    Object.assign(c, { accepted: ['x'], pulled: { at: '2026-01-01', mark: 'MARK' }, notice: { needed: true, ref: 'NOTICE' }, reason: 'Serial number put right' })
    c.photos = [{ id: 'shown', item: 1, caption: 'Cracked socket' }]
    // what it was taken of has since been taken off the job
    p.photos = [{ id: 'shown', on: { t: 'obs', id: 'gone' }, created: '', w: 1, h: 1 }, { id: 'other', on: { t: 'obs', id: 'gone' }, created: '', w: 1, h: 1 }]
    const d = clientCopy(p, by)
    expect(d.certificates[0]).toMatchObject({ reason: 'Serial number put right', photos: c.photos })
    for (const k of ['accepted', 'pulled', 'notice']) expect(d.certificates[0]).not.toHaveProperty(k)
    expect(d.photos?.map((x) => x.id)).toEqual(['shown'])
    // a certificate goes whole: turning photos off leaves its own with it
    expect(pictureIds(clientCopy(p, by, { ...defaultShare(), photos: false }))).toEqual(['shown'])
    expect(pictureIds(clientCopy(p, by, { ...defaultShare(), photos: false, certs: 'none' }))).toEqual([])
    expect(shareCounts(p, defaultShare())).toMatchObject({ photos: 1, printed: 1, photosKept: 1 })
  })

  it('has nothing of what was looked at and said to be right, on the job or on a certificate: who said so, and why, is for the firm', () => {
    const p = job()
    p.checked = { 't:c1:zs': { by: 'Sam Carter', at: '2027-03-01T12:00:00.000Z', why: 'Agreed with the client', title: 'Cooker', text: 'Zs 1.9 Ω is above the maximum of 1.37 Ω.' } }
    Object.assign(p.certificates[0], { checked: { [`q:${p.certificates[0].id}:ze:ze-high`]: { by: 'Sam Carter', at: '2027-03-01T12:00:00.000Z', title: 'Supply', text: 'Ze 0.9 Ω is high.' } }, accepted: ['Ze 0.9 Ω is high. — checked by Sam Carter, 1 March 2027'], away: ['Ze is empty.'] })
    for (const o of [defaultShare(), { ...defaultShare(), certs: 'all' as const, progress: true, dayLog: true, remarks: true }]) {
      const d = clientCopy(p, by, o)
      expect(d.certificates.length).toBeGreaterThan(0)
      expect(JSON.stringify(d)).not.toMatch(/Sam Carter|Agreed with the client|Ze 0\.9 Ω is high|Ze is empty/)
      expect('checked' in d || d.certificates.some((c) => 'checked' in c)).toBe(false)
    }
    // the job itself still has it
    expect(Object.keys(p.checked)).toEqual(['t:c1:zs'])
  })

  it('has nothing of how one that is not issued yet is being written, nor of what was typed on it and is no longer there', () => {
    const p = job()
    const c = p.certificates[0]
    delete c.issued
    Object.assign(c, { status: 'draft', gave: ['clientName'], apart: ['ze'], usual: { put: ['chk:inspFull:4.1'] }, putBy: { premisesOther: 'Let to somebody who is behind with the rent' } })
    const d = clientCopy(p, by, { ...defaultShare(), certs: 'all' })
    const mine = d.certificates.find((x) => x.id === c.id)!
    expect(mine.data).toEqual(c.data)
    for (const k of ['gave', 'apart', 'usual', 'putBy']) expect(mine, k).not.toHaveProperty(k)
    expect(JSON.stringify(d)).not.toContain('behind with the rent')
    // whoever is writing it still has it
    expect(c.putBy).toEqual({ premisesOther: 'Let to somebody who is behind with the rent' })
  })

  it('has nothing of what was put away either, not even that there was anything: only that the drawing is not to scale', () => {
    const p = job()
    p.away = { one: { 'd:c1:zs': { title: 'Cooker', text: 'Zs 1.9 Ω is above the maximum of 1.37 Ω.', at: '2027-03-01T12:00:00.000Z' } }, kinds: { 'd:volt-drop': { title: 'Everywhere on this build', text: 'Volt drop is over.', at: '2027-03-01T12:00:00.000Z' } } }
    expect(clientCopy(p, by)).not.toHaveProperty('away')
    p.away.loose = true
    expect(clientCopy(p, by).away).toEqual({ loose: true })
    expect(Object.keys(p.away.one!)).toEqual(['d:c1:zs'])
  })

  it('never carries the drawing a floor was traced from', () => {
    const p = job()
    p.buildings[0].levels[0].underlay = { photoId: 'plan', x: 0, y: 0, scale: 0.01, opacity: 0.6, w: 100, h: 100 }
    expect(pictureIds(p)).toContain('plan')
    expect(pictureIds(clientCopy(p, by))).toEqual([])
    expect(JSON.stringify(clientCopy(p, by))).not.toContain('underlay')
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

describe('what was chosen for a customer', () => {
  it('goes in their copy, and is not handed over on the job itself', () => {
    const p = job()
    p.share = { ...defaultShare(), photos: false }
    p.booked = { day: '2026-04-01' }
    const c = clientCopy(p, by, shareFor(p))
    expect(c.shared?.o).toEqual({ ...defaultShare(), photos: false })
    expect(c.share).toBeUndefined()
    expect(c.booked).toBeUndefined()
    expect(shareFor(job())).toEqual(defaultShare())
  })

  it('is worked out for a copy from before it was kept: what was left out then stays left out', () => {
    const p = job()
    p.photos = [{ id: 'ph', on: { t: 'job' }, created: '2026-01-01T10:00:00.000Z', w: 1, h: 1 }]
    const was = (o: Partial<ReturnType<typeof defaultShare>>) => {
      const c = clientCopy(p, by, { ...defaultShare(), ...o })
      delete c.shared!.o
      return guessShare(p, c)
    }
    expect(was({})).toEqual(defaultShare())
    expect(was({ photos: false }).photos).toBe(false)
    expect(was({ remarks: false }).remarks).toBe(false)
    expect(was({ progress: false }).progress).toBe(false)
    expect(was({ dayLog: true }).dayLog).toBe(true)
    expect(was({ certs: 'all' }).certs).toBe('all')
    // tested since it was shared: the results are not taken for something that was left out
    expect(was({ readings: false }).readings).toBe(true)
  })

  it('does not take what has been added since for something that was left out', () => {
    const p = job()
    p.photos = []
    const c = clientCopy(p, by)
    p.photos = [{ id: 'new', on: { t: 'job' }, created: '2099-01-01T10:00:00.000Z', w: 1, h: 1 }]
    expect(guessShare(p, c).photos).toBe(true)
  })

  it('is said in a few words', () => {
    expect(sayShare({ certs: 'issued', readings: true, remarks: false, photos: true, progress: false, dayLog: false })).toBe('The drawing, certificates, test results and photos')
    expect(sayShare({ certs: 'none', readings: false, remarks: false, photos: false, progress: false, dayLog: false })).toBe('The drawing')
    const p = job()
    expect(sayShare(defaultShare(), shareCounts(p, defaultShare()))).toMatch(/^The drawing, 1 certificate, test results, \d+ remarks, progress and 1 note$/)
  })
})
