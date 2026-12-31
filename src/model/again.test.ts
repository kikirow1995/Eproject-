import { original } from 'immer'
import { describe, expect, it } from 'vitest'
import { goesTo } from '../certs/actions'
import { newCertificate } from '../certs/autofill'
import { differs } from '../certs/both'
import { observations } from '../certs/schema'
import { siteFaults } from '../elec/faults'
import { type Bring, startAgain } from './again'
import { putAway, putAwayKind, setLoose } from './away'
import { tradeOf } from './basics'
import { buildDemo } from './demo'
import { addStep } from './explain'
import { fillJob, noJob } from './jobstart'
import { addNote } from './notes'
import { addObservation, uid } from './ops'
import { newQuote } from './quote'
import { clientCopy, sharedBy } from './share'
import { useStore } from './store'
import type { Project } from './types'
import { addWish } from './wishes'

it('makes the same job again at another place, with nothing of the first one’s but how it is drawn', async () => {
  const st = () => useStore.getState()
  await st().init()
  await st().createProject('12 High Street')
  st().mutate((p) => void Object.assign(p, { ref: 'J12', notes: 'Key under the mat' }))
  const id = st().project!.id
  const made = await st().duplicateProject(id, (p) => {
    startAgain(p, {})
    p.name = '5 Station Road'
  })
  expect(st().index.map((m) => [m.name, m.ref])).toEqual([
    ['5 Station Road', ''],
    ['12 High Street', 'J12'],
  ])
  // the one that it was made from is as it was
  await st().openProject(id)
  expect(st().project).toMatchObject({ name: '12 High Street', ref: 'J12', notes: 'Key under the mat' })
  await st().openProject(made!)
  expect(st().project).toMatchObject({ name: '5 Station Road', ref: '', notes: '' })
})

describe('what was only so of the first one, in the copy of it for the next customer', () => {
  const st = () => useStore.getState()
  const first = async (on: (p: Project) => void) => {
    await st().init()
    const p = buildDemo()
    delete p.example
    Object.assign(p, { id: uid(), name: 'House one', certificates: [], siteAddress: '1 First Street', sitePostcode: 'AA1 1AA', occupier: 'Ann First' })
    p.client = { name: 'Ann First', address: '1 First Street', postcode: 'AA1 1AA', phone: '01632 960001', email: 'ann@first.example' }
    p.supply.mpan = '99 0000 0000 001'
    await st().importProject(p)
    await st().openProject(p.id)
    st().mutate(on)
    await st().save()
    return p.id
  }
  /** The copy for somebody else at another address, as the sheet for it makes one. */
  const next = async (id: string, bring: Bring): Promise<Project> => {
    const made = (await st().duplicateProject(id, (p) => {
      startAgain(p, bring)
      fillJob(p, { ...noJob(), address: '9 Birch Lane', postcode: 'TB2 2BB', client: { name: 'Mo Reed', phone: '', email: '', address: '', postcode: '' } })
      p.name = 'House two'
    }))!
    await st().openProject(made)
    return st().project!
  }

  it('has nothing of the first client, or of their house, on the certificates that come along', async () => {
    const forms = ['eicr', 'eic', 'sseg', 'pat']
    const id = await first((d) => {
      for (const f of forms) d.certificates.push(newCertificate(f, d as Project, st().settings))
      const [eicr, , sseg, pat] = d.certificates
      Object.assign(sseg.data, { ownerIs: 'Somebody else', ownerName: 'Ann First', ownerAddress: '1 First Street', dnoRef: 'REF-FIRST' })
      Object.assign(pat.data, { 'sig:customer:name': 'Ann First', 'sig:engineer:name': 'Sam Carter' })
      // worded otherwise than the job has it, so it is not taken for what the job said
      eicr.data.clientName = 'Mrs A First'
      eicr.data.extent = 'All of it'
    })
    const p = await next(id, { results: true })
    expect(p.certificates.map((c) => c.formId)).toEqual(forms)
    expect(JSON.stringify(p.certificates)).not.toMatch(/First|AA1|960001|first\.example|99 0000|REF-FIRST/)
    expect(p.supply.mpan).toBe('')
    for (const c of p.certificates) {
      expect([c.data.clientName, String(c.data.siteAddress).replace(/\n/g, ', '), c.data.clientEmail || '']).toEqual(['Mo Reed', '9 Birch Lane, TB2 2BB', ''])
      expect(differs(p, c)).toEqual([])
      expect(goesTo(c, p)[0].email || '').toBe('')
    }
    // what was written of the work, and who does it, is as it was
    expect([p.certificates[0].data.extent, p.certificates[3].data['sig:engineer:name']]).toEqual(['All of it', 'Sam Carter'])
    // and the first one keeps all of its own
    await st().openProject(id)
    expect(st().project!.certificates[2].data).toMatchObject({ ownerName: 'Ann First', clientEmail: 'ann@first.example' })
  })

  it('has nothing that the first client said or decided, nor whom to ring there, on the papers that come along', async () => {
    const said: Record<string, Record<string, string>> = {
      handover: { jobComments: 'Ann First says that it was left very tidy', jobExtra: 'One more socket in the hall, for Ann First' },
      risk: { raContact: 'Ann First, 01632 960001' },
      danger: { dangerLive: 'No', dangerWhyOn: 'Ann First did not agree to it being switched off' },
    }
    const id = await first((d) => {
      for (const [f, data] of Object.entries(said)) {
        d.certificates.push(newCertificate(f, d as Project, st().settings))
        Object.assign(d.certificates.at(-1)!.data, data, { extent: 'A new board' })
      }
    })
    const p = await next(id, { results: true })
    expect(p.certificates.map((c) => c.formId)).toEqual(Object.keys(said))
    expect(JSON.stringify(p.certificates)).not.toMatch(/First|960001/)
    // what is to be done is the same work
    expect(p.certificates.map((c) => c.data.extent)).toEqual(Array(3).fill('A new board'))
  })

  it('leaves what was found at the first off a report, unless that is brought as well', async () => {
    const id = await first((d) => {
      d.observations = []
      addObservation(d, { code: 'C2', text: 'A cracked socket', where: 'Hall' })
      d.certificates.push(newCertificate('eicr', d as Project, st().settings))
      expect(observations(d.certificates[0].data)).toHaveLength(1)
    })
    expect((await next(id, { results: true })).certificates[0].data.obs).toEqual([])
    expect(observations((await next(id, { results: true, notes: true })).certificates[0].data)).toHaveLength(1)
  })

  it('keeps the photos and the notes of a certificate with the copy of it', async () => {
    const id = await first((d) => {
      d.certificates.push(newCertificate('eicr', d as Project, st().settings))
      const on = { t: 'cert' as const, id: d.certificates[0].id }
      d.photos = [{ id: 'pic0cert0001', on, created: '2027-01-01', w: 10, h: 10 }]
      addNote(d, { id: 'notecert0001', kind: 'todo', text: 'Ring them about it', on })
    })
    await next(id, { results: true, notes: true })
    st().mutate((d) => void (d.ref = 'R2'))
    const p = st().project!
    const on = { t: 'cert', id: p.certificates[0].id }
    expect([p.photos?.find((x) => x.id === 'pic0cert0001')?.on, p.notebook?.find((x) => x.id === 'notecert0001')?.on]).toEqual([on, on])
  })

  it('shows the next customer nothing that was explained to the first', async () => {
    const id = await first((d) => {
      addStep(d, 'explained001', { id: 'step00000001', pic: 'pic0step0001', w: 10, h: 10, view: 'plan', marks: [], words: 'Behind Ann’s wardrobe' })
      d.explains!.find((e) => e.id === 'explained001')!.client = true
    })
    const p = await next(id, {})
    expect(p.explains).toBeUndefined()
    expect(clientCopy(p, sharedBy(st().settings)).explains).toBeUndefined()
    expect(st().index.find((m) => m.id === p.id)?.pictures ?? []).toEqual([])
    // asked for, it comes with the rest of the notes
    expect((await next(id, { notes: true })).explains?.map((e) => e.id)).toContain('explained001')
  })

  it('says of the next one what was put away at the first', async () => {
    let circuit = ''
    const low = (d: Project) => void Object.assign(d.circuits.find((c) => c.id === circuit)!.test, { irLE: 0.2, zs: 9.5 })
    const said = (p: Project) => siteFaults(p).filter((f) => f.group === 'test' && f.circuitId === circuit).map((f) => f.key)
    const id = await first((d) => {
      circuit = d.circuits.find((c) => c.kind === 'ring')!.id
      low(d as Project)
      for (const f of siteFaults(structuredClone(original(d)) as Project)) putAway(d, f.key, f.title, f.text)
      putAwayKind(d, 't:zs', 'All of them')
    })
    expect(st().project!.away?.kinds).toBeTruthy()
    st().mutate((d) => setLoose(d, true))
    await st().save()
    const p = await next(id, {})
    // the drawing is no more to scale than it was
    expect(p.away).toEqual({ loose: true })
    st().mutate((d) => low(d as Project))
    expect(said(st().project!).some((k) => k.endsWith(':irLE'))).toBe(true)
    expect(said(st().project!).some((k) => /:zs/.test(k))).toBe(true)
  })

  it('has none of what the first customer asked for, but what is on a quote that comes too', async () => {
    const id = await first((d) => {
      const at = { buildingId: d.buildings[0].id, levelId: d.buildings[0].levels[0].id, x: 1, y: 1, h: 0.4, angle: 0 }
      addWish(d, { id: 'wishasked001', kind: 'socket2', words: 'By Ann’s bed', ask: 'ask1', ...at })
      addWish(d, { id: 'wishasked002', kind: 'light', ask: 'ask1', ...at })
      addWish(d, { id: 'wishown00001', kind: 'socket2', ...at })
      d.asked = ['ask1']
      d.quote = { ...newQuote(tradeOf(st().settings)), proposes: ['wishasked002'] }
    })
    const bare = await next(id, {})
    expect([bare.asked, bare.wishes?.map((w) => w.id)]).toEqual([undefined, ['wishown00001']])
    const quoted = await next(id, { quote: true })
    expect(quoted.wishes?.map((w) => [w.id, w.ask])).toEqual([['wishasked002', undefined], ['wishown00001', undefined]])
    expect(quoted.quote!.proposes).toEqual(['wishasked002'])
  })

  it('leaves every remark behind', async () => {
    const id = await first((d) => {
      const l = d.buildings.flatMap((b) => b.levels).find((x) => x.stairs.length)!
      l.stairs[0].notes = 'REMARK on the stairs'
      d.points[0].joins = { N: { type: 'lever', note: 'REMARK on a join' } }
      d.schematics = [{ id: 'diagram00001', name: 'Hall lights', parts: [], wires: [], notes: 'REMARK on a diagram', created: '2027-01-01' }]
    })
    expect(JSON.stringify(st().project)).toContain('REMARK')
    const p = await next(id, {})
    expect(JSON.stringify(p)).not.toContain('REMARK')
    expect([p.points[0].joins?.N?.type, p.schematics?.length]).toEqual(['lever', 1])
  })
})
