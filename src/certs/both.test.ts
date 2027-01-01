import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { reworkZs, takeCalcZs } from '../elec/readings'
import { buildDemo } from '../model/demo'
import { addObservation, defaultSupply, newProject } from '../model/ops'
import { boardSaid, saidOf, say, SUPPLY_BOXES } from '../model/supply'
import type { Certificate, Project, Settings } from '../model/types'
import { autofill, fieldIds, newCertificate } from './autofill'
import { alike, differs, draftsFollow, figure, followCert, FOUND_THERE, leaveApart, putOnJob, sayAll, SHARED, sharedOn, takeFromJob, unsaidFor } from './both'
import { checkCertificate } from './check'
import { movedOn, readingsMark } from './covers'
import { FORM, FORMS } from './forms'
import { circuitWords, jobSays, jobSums } from './gives'
import { amendCert, changeForm, dropCert, issueCert } from './life'
import { OBS_LIBRARY } from './phrases'
import { EICR_ITEMS } from './schedules'
import { boards, chkKey, CODED, observations, type ObsRow } from './schema'

const settings = (): Settings => ({
  company: { name: 'Carter Electrical', address: '1 The Yard', postcode: 'AB1 2CD', phone: '', email: '', website: '', scheme: '', registration: '12345', logo: '' },
  engineers: [],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
})
/** A house with circuits, whose supply nobody has said anything about. */
const job = (): Project => {
  const p = buildDemo()
  p.certificates = []
  p.supply = defaultSupply()
  p.client = { name: '', address: '', postcode: '', phone: '', email: '' }
  p.siteAddress = p.sitePostcode = ''
  return p
}
/** Start a certificate on the job, and give the job back with it on. */
const start = (p: Project, formId = 'eicr', o: Parameters<typeof newCertificate>[3] = {}): Certificate => {
  const c = newCertificate(formId, p, settings(), o)
  p.certificates.push(c)
  return c
}
/** What the editor does: a change to a certificate, one box after another, with everything that follows from it. */
const type = (p: Project, id: string, boxes: Record<string, unknown>): Project =>
  Object.entries(boxes).reduce((at, [k, v]) => draftsFollow(produce(at, (d) => {
    const c = d.certificates.find((x) => x.id === id)!
    c.data[k] = v
    followCert(d, at.certificates.find((x) => x.id === id)!.data, c)
  }), at), p)
/** A change to the job itself. */
const change = (p: Project, fn: (d: Project) => void): Project => draftsFollow(produce(p, (d) => void fn(d)), p)
const cert = (p: Project, id: string) => p.certificates.find((c) => c.id === id)!

describe('boxes a certificate shares with its job', () => {
  it('are on the forms that they are said to be on', () => {
    for (const f of FORMS) {
      const has = fieldIds(f)
      expect(Object.keys(SHARED).filter((k) => has.has(k)).sort(), f.id).toEqual([...sharedOn(f.id)].sort())
    }
  })

  it('are all given by the job, and everything the job gives is one of them', () => {
    const p = job()
    expect(Object.keys({ ...jobSays(p), ...jobSums(p) }).sort()).toEqual(Object.keys(SHARED).sort())
  })

  it('are the same where only spaces, commas and capitals differ', () => {
    expect(alike('8 Orchard Road, Westbury BA13 1AA', '8 orchard road\nWestbury\nBA13 1AA')).toBe(true)
    expect(alike('0.30', '0.3')).toBe(true)
    expect(alike(false, '')).toBe(true)
    expect(alike('Pat Lowe', 'Pat Low')).toBe(false)
    expect(['0.28 Ω', '.35', '1,6', '16 mm²', 'LIM', 'N/A', '>200'].map(figure)).toEqual([0.28, 0.35, 1.6, 16, undefined, undefined, undefined])
  })
})

describe('typed on a certificate', () => {
  it('goes on the job where the job has nothing, key by key', () => {
    let p = job()
    const { id } = start(p)
    for (const v of ['P', 'Pa', 'Pat', 'Pat ', 'Pat L', 'Pat Lowe']) p = type(p, id, { clientName: v })
    p = type(p, id, { siteAddress: '8 Orchard Road, Westbury BA13 1AA' })
    expect([p.client.name, p.siteAddress, p.sitePostcode]).toEqual(['Pat Lowe', '8 Orchard Road, Westbury', 'BA13 1AA'])
    for (const v of ['0', '0.', '0.2', '0.28']) p = type(p, id, { ze: v })
    expect([p.supply.ze, saidOf(p.supply, 'ze'), saidOf(p.supply, 'pfc')]).toEqual([0.28, true, false])
    expect(differs(p, cert(p, id))).toEqual([])
    // the next one starts with all of it
    expect(newCertificate('ev', p, settings()).data).toMatchObject({ clientName: 'Pat Lowe', siteAddress: '8 Orchard Road, Westbury\nBA13 1AA' })
    // and it does not say that the job has moved on
    expect(movedOn(p, cert(p, id))).toBe(false)
    // rubbed out again
    p = type(p, id, { ze: '', clientName: '' })
    expect([p.supply.ze, saidOf(p.supply, 'ze'), p.client.name]).toEqual([0.35, false, ''])
  })

  it('is left alone where the job says something of its own, and says so', () => {
    let p = job()
    p.client.name = 'Pat Lowe'
    p.supply.ze = 0.4
    const { id } = start(p)
    p = type(p, id, { clientName: 'P. Lowe', ze: '0.31' })
    expect([p.client.name, p.supply.ze]).toEqual(['Pat Lowe', 0.4])
    expect(differs(p, cert(p, id))).toEqual([{ id: 'clientName', label: 'Client', text: 'Pat Lowe' }, { id: 'ze', label: 'Ze', text: '0.4 Ω' }])
    // the certificate is right
    p = change(p, (d) => void putOnJob(d, cert(d, id), ['clientName']))
    expect(p.client.name).toBe('P. Lowe')
    // and from then on the job goes with it
    p = type(p, id, { clientName: 'P. A. Lowe' })
    expect(p.client.name).toBe('P. A. Lowe')
    // the job is right
    p = change(p, (d) => takeFromJob(d, cert(d, id), ['ze']))
    expect([cert(p, id).data.ze, p.supply.ze]).toEqual(['0.4', 0.4])
    expect(differs(p, cert(p, id))).toEqual([])
    // different on purpose, and not pointed out again
    p = type(p, id, { ze: '0.33' })
    p = change(p, (d) => leaveApart(cert(d, id), ['ze']))
    expect(differs(type(p, id, { ze: '0.34' }), cert(p, id))).toEqual([])
  })

  it('takes nothing that the job cannot hold', () => {
    let p = job()
    p.supply.electrodeRa = 90
    p.supply.earthing = 'TT'
    const { id } = start(p)
    p = type(p, id, { ze: 'LIM', clientEmail: 'N/A', electrodeRa: 'N/A', liveConductors: '2-phase, 3-wire' })
    expect([saidOf(p.supply, 'ze'), p.client.email, p.supply.electrodeRa, p.supply.phases]).toEqual([false, '', 90, 1])
    expect(differs(p, cert(p, id))).toEqual([])
  })

  it('never makes one figure of the supply fuse out of another', () => {
    let p = job()
    const { id } = start(p)
    p = type(p, id, { supplyBs: 'BS 1361' })
    expect(saidOf(p.supply, 'fuse')).toBe(false)
    expect(cert(p, id).data.supplyRating).toBeUndefined()
    p = type(p, id, { supplyRating: '60' })
    expect([p.supply.fuseBs, p.supply.fuseType, p.supply.fuseRating]).toEqual(['BS 1361', '', 60])
    p = type(p, id, { supplyType: 'II' })
    expect(p.supply.fuseType).toBe('II')
  })

  it('tells the board what its main switch is once there is enough of it', () => {
    let p = job()
    const cu = p.boards[0]
    cu.said = false
    const { id } = start(p)
    p = type(p, id, { mainBs: 'BS EN 61008', mainRating: '80', mainIdn: '100' })
    expect(boardSaid(p.boards[0])).toBe(false)
    const list = boards(cert(p, id).data).map((b) => (b.id === cu.id ? { ...b, f: { ...b.f, spdType: 'N/A' } } : b))
    p = type(p, id, { boards: list })
    expect(p.boards[0]).toMatchObject({ said: true, mainType: 'rcd', mainRating: 80, mainIdn: 100, spd: false })
  })

  it('has the way Ze was found, where the electrode is, what was verified and the main switch go both ways', () => {
    const p = job()
    const main = p.boards.find((b) => b.fedBy === 'origin')!
    Object.assign(main, { said: true, mainType: 'rcd' })
    // a rod in the ground, with its readings taken
    Object.assign(p.supply, { earthing: 'TT', ze: 24, electrodeRa: 24 })
    say(p.supply, ...SUPPLY_BOXES)
    const c = start(p)
    const q = type(p, c.id, { zeHow: 'Enquiry', electrodeLocation: 'By the back door', earthVerified: 'Yes', bondVerified: 'Yes', mainPoles: '2', mainFuse: '80', mainIdn: '30' })
    expect(q.supply).toMatchObject({ how: 'Enquiry', electrodeWhere: 'By the back door', earthChecked: true, bondChecked: true })
    // two poles is what a board on one phase has, with nobody having to say so
    expect(q.boards.find((b) => b.id === main.id)).toMatchObject({ mainFuse: 80, mainIdn: 30 })
    // and the next certificate has them from there
    expect(newCertificate('eic', q, settings()).data).toMatchObject({ zeHow: 'Enquiry', electrodeLocation: 'By the back door', earthVerified: 'Yes', bondVerified: 'Yes', mainPoles: '2', mainFuse: '80', mainIdn: '30' })
    const back = change(q, (d) => {
      d.supply.how = 'Measurement'
      d.supply.electrodeWhere = 'Front garden'
      d.boards.find((b) => b.id === main.id)!.mainPoles = 4
    })
    expect(cert(back, c.id).data).toMatchObject({ zeHow: 'Measurement', electrodeLocation: 'Front garden', mainPoles: '4' })
  })

  it('works on a Minor Works certificate for the board its circuit is on', () => {
    let p = job()
    const sub = p.boards.find((b) => b.fedBy !== 'origin')
    const at = (id: string) => p.circuits.find((c) => c.boardId === id)!.id
    const first = p.boards.find((b) => b.fedBy === 'origin')!
    const a = start(p, 'meiwc', { scope: [at(first.id)] })
    // what was read at the board is that board's, the first one as well, and never the Ze of the supply
    const { ze } = p.supply
    p = type(p, a.id, { ze: '0.22' })
    expect([p.supply.ze, p.boards.find((b) => b.id === first.id)!.zdb]).toEqual([ze, 0.22])
    if (!sub) return
    const b = newCertificate('meiwc', p, settings(), { scope: [at(sub.id)] })
    p = change(p, (d) => void d.certificates.push(b))
    delete (p.boards.find((x) => x.id === sub.id) as { zdb?: number }).zdb
    p = type(p, b.id, { ze: '0.51' })
    expect([p.supply.ze, p.boards.find((x) => x.id === sub.id)!.zdb]).toEqual([ze, 0.51])
    // one for several works is about the board that they are all on, and where they are on two it is about neither alone
    const at2 = (...ids: string[]) => {
      const c = newCertificate('meiwc-many', p, settings(), { scope: ids.map(at) })
      p = change(p, (d) => void d.certificates.push(c))
      p = type(p, c.id, { ze: '0.61' })
      return [p.supply.ze, ...[first, sub].map((b) => p.boards.find((x) => x.id === b.id)!.zdb)]
    }
    for (const b of [first, sub]) p = change(p, (d) => void delete d.boards.find((x) => x.id === b.id)!.zdb)
    expect(at2(first.id, sub.id)).toEqual([ze, undefined, undefined])
    expect(at2(sub.id)).toEqual([ze, undefined, 0.61])
    // so it is asked for only where there is one board that it can be of: on two, each has its own on its schedule
    const asked = (...ids: string[]) => {
      const c = newCertificate('meiwc-many', p, settings(), { scope: ids.map(at) })
      delete c.data.ze
      return [checkCertificate(FORM['meiwc-many'], c, p).some((r) => r.text === 'Zdb is empty.'), boards(c.data).length]
    }
    expect([asked(first.id, sub.id), asked(sub.id)]).toEqual([[false, 2], [true, 1]])
  })

  it('takes the first three ticks off a job from long ago, which nobody ever put on', () => {
    let p = job()
    p.supply = { ...defaultSupply(), said: undefined, polarityConfirmed: true, bondWater: true, bondGas: true }
    const { id } = start(p)
    p = type(p, id, { ze: '0.2' })
    expect([p.supply.bondWater, p.supply.bondGas, p.supply.polarityConfirmed]).toEqual([false, false, false])
    expect(cert(p, id).data.bondWater).toBeUndefined()
  })
})

describe('changed on the job', () => {
  it('goes to the certificates still being written that said the same, and to no other', () => {
    let p = job()
    p.client = { name: 'Pat Lowe', address: '8 Orchard Road', postcode: 'BA13 1AA', phone: '', email: '' }
    p.siteAddress = '8 Orchard Road'
    const gone = start(p)
    issueCert(p, gone.id, settings(), FORM.eicr, [], '2026-02-01')
    const same = start(p, 'ev')
    const other = start(p, 'handover')
    other.data.siteAddress = '2 Mill Lane'
    const went = JSON.stringify(cert(p, gone.id))
    p = change(p, (d) => {
      d.siteAddress = '9 Orchard Road'
      d.client.phone = '01632 960 111'
    })
    expect(cert(p, same.id).data).toMatchObject({ siteAddress: '9 Orchard Road', clientPhone: '01632 960 111' })
    expect(cert(p, same.id).pulled!.got).toMatchObject({ siteAddress: '9 Orchard Road', clientPhone: '01632 960 111' })
    expect(cert(p, other.id).data).toMatchObject({ siteAddress: '2 Mill Lane', clientPhone: '01632 960 111' })
    expect(JSON.stringify(cert(p, gone.id))).toBe(went)
    // taken off again
    p = change(p, (d) => void (d.client.phone = ''))
    expect(cert(p, same.id).data.clientPhone).toBeUndefined()
  })

  it('is said where one is for another client at another address, as one that went along with a copy of their job may be', () => {
    const p = job()
    delete p.only
    p.client = { name: 'Bob New', address: '2 New Street', postcode: 'BB2 2BB', phone: '', email: 'bob@example.com' }
    p.siteAddress = '2 New Street'
    p.sitePostcode = 'BB2 2BB'
    const c = cert(p, start(p, 'pat').id)
    const said = () => checkCertificate(FORM.pat, c, p).find((r) => r.code === 'whose')
    expect(said()).toBeUndefined()
    Object.assign(c.data, { clientName: 'Alice Old', clientPhone: '01632 960 111', clientEmail: 'alice@example.com', clientAddress: '1 Old Road', siteAddress: '1 Old Road\nAA1 1AA' })
    expect(said()).toMatchObject({ level: 'warn', field: 'clientName', text: 'It is for Alice Old at 1 Old Road, AA1 1AA, and this build is for Bob New at 2 New Street, BB2 2BB.', fix: { label: 'Use the build’s', alone: true } })
    // a landlord is another client, and one flat of a block another address: each of them by itself is as it should be
    for (const k of ['clientName', 'siteAddress'] as const) expect(checkCertificate(FORM.pat, { ...c, data: { ...c.data, [k]: k === 'clientName' ? 'bob new' : '2 new street, BB2 2BB' } }, p).some((r) => r.code === 'whose'), k).toBe(false)
    // left like that on purpose, on an amendment of what went out, or on a job that is only there for its certificates
    expect(checkCertificate(FORM.pat, { ...c, apart: ['clientName'] }, p).some((r) => r.code === 'whose')).toBe(false)
    expect(checkCertificate(FORM.pat, { ...c, rev: 1 }, p).some((r) => r.code === 'whose')).toBe(false)
    expect(checkCertificate(FORM.pat, c, { ...p, only: 'certs' }).some((r) => r.code === 'whose')).toBe(false)
    // one press, and nothing of the first client is left on it
    Object.assign(c.data, said()!.fix!.values)
    expect(c.data).toMatchObject({ clientName: 'Bob New', clientPhone: '', clientEmail: 'bob@example.com', clientAddress: '2 New Street\nBB2 2BB', siteAddress: '2 New Street\nBB2 2BB' })
    expect(said()).toBeUndefined()
  })

  it('does not say that the job has moved on, unless something else has changed as well', () => {
    let p = job()
    const { id } = start(p)
    p = change(p, (d) => {
      d.client.name = 'Pat Lowe'
      say(d.supply, ...SUPPLY_BOXES)
    })
    expect(cert(p, id).data).toMatchObject({ clientName: 'Pat Lowe', ze: '0.35', supplyRating: '100', earthCsa: '16' })
    expect(boards(cert(p, id).data)[0].f).toMatchObject({ zdb: '0.35', ipf: '1.6', ocpdRating: '100' })
    expect(movedOn(p, cert(p, id))).toBe(false)
    const q = change(p, (d) => {
      d.client.name = 'P. Lowe'
      d.circuits[0].name = 'Another name'
    })
    expect(cert(q, id).data.clientName).toBe('P. Lowe')
    expect(movedOn(q, cert(q, id))).toBe(true)
    // and one that had moved on already has still
    expect(movedOn(change(q, (d) => void (d.client.name = 'Pat')), cert(change(q, (d) => void (d.client.name = 'Pat')), id))).toBe(true)
  })

  it('leaves the empty boxes of an amendment as they went out', () => {
    let p = job()
    p.siteAddress = '8 Orchard Road'
    const c = start(p)
    issueCert(p, c.id, settings(), FORM.eicr, [], '2026-02-01')
    const a = amendCert(p, c.id)!
    p = change(p, (d) => {
      d.siteAddress = '9 Orchard Road'
      d.client.name = 'Pat Lowe'
    })
    expect([cert(p, a.id).data.siteAddress, cert(p, a.id).data.clientName]).toEqual(['9 Orchard Road', undefined])
  })

  it('brings the limits and the Zs worked out from Ze along with it', () => {
    let p = job()
    say(p.supply, 'ze')
    for (const b of p.boards) delete b.zdb
    for (const c of p.circuits) {
      c.test = { ...c.test, r1r2: 0.4 }
      delete c.test.expected
      takeCalcZs(p, c)
    }
    const { id } = start(p, 'eic')
    const row = (q: Project) => boards(cert(q, id).data)[0].circuits[0]
    const was = { ...row(p) }
    expect(was.zs).toBe('0.75')
    p = change(p, (d) => {
      d.supply.ze = 0.2
      reworkZs(d)
    })
    expect([row(p).zs, cert(p, id).data.ze]).toEqual(['0.6', '0.2'])
    p = type(p, id, { earthing: 'TT' })
    expect(row(p).maxT).not.toBe(was.maxT)
    expect(cert(p, id).data).toMatchObject({ meansEarthing: 'Installation earth electrode' })
    expect(movedOn(p, cert(p, id))).toBe(false)
    // one typed over is left
    p = produce(p, (d) => void (boards(cert(d, id).data)[0].circuits[0].zs = '0.77'))
    p = change(p, (d) => {
      d.supply.ze = 0.5
      reworkZs(d)
    })
    expect(row(p).zs).toBe('0.77')
  })

  it('gives a new inspection the readings taken for it, and none from the last', () => {
    let p = job()
    p.supply.ze = 0.3
    const { id } = start(p, 'eicr', { afresh: true })
    expect(cert(p, id).data.ze).toBeUndefined()
    p = change(p, (d) => void (d.client.name = 'Pat Lowe'))
    expect(cert(p, id).data.ze).toBeUndefined()
    p = change(p, (d) => void (d.supply.ze = 0.26))
    expect(cert(p, id).data.ze).toBe('0.26')
  })

  it('has a job with nothing drawn follow its only certificate, and not one of several', () => {
    let p: Project = { ...newProject('Certificates'), only: 'certs' }
    const a = start(p, 'fire-service')
    p = type(p, a.id, { clientName: 'Pat', siteAddress: '8 Orchard Road' })
    expect([p.name, p.client.name]).toEqual(['8 Orchard Road', 'Pat'])
    const b = newCertificate('ev', p, settings())
    p = change(p, (d) => void d.certificates.push(b))
    p = type(p, b.id, { siteAddress: '2 Mill Lane' })
    expect([p.siteAddress, cert(p, a.id).data.siteAddress]).toEqual(['8 Orchard Road', '8 Orchard Road'])
    expect(differs(p, cert(p, b.id)).map((x) => x.id)).toEqual(['siteAddress'])
    // the one it came from still has the say
    p = type(p, a.id, { siteAddress: '8a Orchard Road' })
    expect([p.siteAddress, p.name]).toEqual(['8a Orchard Road', '8a Orchard Road'])
  })
})

describe('what was found', () => {
  /** What the editor does to the list of observations. */
  const found = (p: Project, id: string, fn: (list: ObsRow[]) => ObsRow[]) => type(p, id, { obs: fn(observations(cert(p, id).data)) })
  const none = { code: 'C3', text: '', where: '', item: '' }
  const gives = (p: Project) => p.circuits.map((c) => circuitWords(p, c))
  const house = () => {
    const p = job()
    p.observations = []
    return p
  }

  it('is on the job from the moment it is on a report, and is written once', () => {
    let p = house()
    const { id } = start(p)
    p = found(p, id, (l) => [...l, { ...none }])
    const oid = observations(cert(p, id).data)[0].oid!
    expect(p.observations.map((o) => o.id)).toEqual([oid])
    p = found(p, id, (l) => [{ ...l[0], code: 'C2', text: 'Cracked socket', where: 'Kitchen', item: '5.25', circuit: gives(p)[0] }])
    expect(p.observations[0]).toMatchObject({ code: 'C2', text: 'Cracked socket', where: 'Kitchen', item: '5.25', circuitId: p.circuits[0].id })
    // and the other way
    p = change(p, (d) => void Object.assign(d.observations[0], { text: 'Cracked double socket', circuitId: undefined }))
    expect(observations(cert(p, id).data)[0]).toMatchObject({ text: 'Cracked double socket', code: 'C2' })
    expect(observations(cert(p, id).data)[0].circuit).toBeUndefined()
    expect(movedOn(p, cert(p, id))).toBe(false)
  })

  it('stays as it was worded on the report where the job says it another way', () => {
    let p = house()
    addObservation(p, { code: 'C3', text: 'No chart', where: 'Hall' })
    const { id } = start(p)
    p = found(p, id, (l) => [{ ...l[0], text: 'No circuit chart at the board' }])
    expect(p.observations[0].text).toBe('No circuit chart at the board')
    p = produce(p, (d) => void (observations(cert(d, id).data)[0].text = 'No chart by the board'))
    p = change(p, (d) => void (d.observations[0].text = 'No chart fixed'))
    expect(observations(cert(p, id).data)[0].text).toBe('No chart by the board')
    p = change(p, (d) => void (d.observations[0].where = 'Hall cupboard'))
    expect(observations(cert(p, id).data)[0].where).toBe('Hall cupboard')
  })

  it('goes from the job when it is taken off the report it was written on, and not when it is the job’s own', () => {
    let p = house()
    addObservation(p, { code: 'C2', text: 'No main bonding to the gas' })
    const { id } = start(p)
    p = found(p, id, (l) => [...l, { ...none, text: 'Loose lid' }])
    expect(p.observations).toHaveLength(2)
    p = found(p, id, () => [])
    expect(p.observations.map((o) => o.text)).toEqual(['No main bonding to the gas'])
  })

  it('goes with a report that is deleted before it went out, and stays once it has', () => {
    const p = house()
    const a = start(p)
    a.data.obs = [{ ...none, text: 'Loose lid' }]
    followCert(p, {}, a)
    dropCert(p, a.id)
    expect(p.observations).toEqual([])
    const b = start(p)
    b.data.obs = [{ ...none, text: 'Loose lid' }]
    issueCert(p, b.id, settings(), FORM.eicr, [], '2026-02-01')
    expect(p.observations.map((o) => o.text)).toEqual(['Loose lid'])
    dropCert(p, b.id)
    expect(p.observations).toHaveLength(1)
  })

  it('is taken off the reports being written when it is taken off the job, with its item put back', () => {
    let p = house()
    const o = addObservation(p, { code: 'C2', text: 'Cracked socket' })
    o.item = '5.25'
    const { id } = start(p)
    expect(cert(p, id).data[chkKey(CODED, '5.25')]).toBe('C2')
    p = change(p, (d) => void (d.observations[0].item = '5.24'))
    expect([cert(p, id).data[chkKey(CODED, '5.25')], cert(p, id).data[chkKey(CODED, '5.24')]]).not.toContain('C3')
    expect(cert(p, id).data[chkKey(CODED, '5.24')]).toBe('C2')
    p = change(p, (d) => void (d.observations = []))
    expect(observations(cert(p, id).data)).toEqual([])
    expect(cert(p, id).data[chkKey(CODED, '5.24')]).not.toBe('C2')
  })

  it('is still the job’s, and still follows, where the report turns into another form', () => {
    let p = job()
    const { id } = start(p, 'eic')
    p = type(p, id, { clientName: 'Pat Lowe', ze: '0.21' })
    p = change(p, (d) => changeForm(d, id, newCertificate('eicr', d, settings()), FORM.eic, FORM.eicr))
    expect([...cert(p, id).gave!].sort()).toEqual(['clientName', 'ze'])
    p = type(p, id, { clientName: 'Pat Lowe Ltd' })
    expect(p.client.name).toBe('Pat Lowe Ltd')
  })

  it('stays on the certificate alone where the form says that it is of that visit', () => {
    expect([...FOUND_THERE].sort()).toEqual(FORMS.filter((f) => f.sections.some((s) => s.kind === 'observations' && s.own)).map((f) => f.id).sort())
    let p = job()
    const had = p.observations.length
    const c = start(p, 'fire-service')
    p = type(p, c.id, { obs: [{ code: 'C2', text: 'Battery past its date', where: 'Panel', item: '' }] })
    expect(p.observations).toHaveLength(had)
    expect(observations(cert(p, c.id).data)[0].oid).toBeUndefined()
    p = change(p, (d) => issueCert(d, c.id, settings(), FORM['fire-service'], [], '2027-02-01'))
    expect(p.observations).toHaveLength(had)
    expect(observations(cert(p, c.id).data)).toHaveLength(1)
  })

  it('found since is for whoever is writing the report to bring in', () => {
    let p = house()
    const { id } = start(p)
    p = change(p, (d) => void addObservation(d, { code: 'C2', text: 'Cracked socket' }))
    expect(observations(cert(p, id).data)).toEqual([])
    expect(movedOn(p, cert(p, id))).toBe(true)
  })

  it('has every common one that names an item name one there is', () => {
    const items = new Set(EICR_ITEMS.filter((x) => !x.head).map((x) => x.no))
    expect(OBS_LIBRARY.filter((o) => o.item && !items.has(o.item))).toEqual([])
    expect(OBS_LIBRARY.filter((o) => o.item).length).toBeGreaterThan(15)
  })
})

describe('what nobody has said', () => {
  it('is said on the job in one go, and fills the certificate', () => {
    let p = job()
    p.boards[0].said = false
    const { id } = start(p)
    const u = unsaidFor(p, cert(p, id))
    expect(u.supply).toEqual(['earthing', 'ze', 'pfc', 'fuse', 'earthCsa', 'bondCsa'])
    expect(u.boards).toEqual([p.boards[0].id])
    expect(u.text.join(', ')).toContain('Ze 0.35\u00a0Ω')
    p = change(p, (d) => sayAll(d, u))
    expect(cert(p, id).data).toMatchObject({ earthing: 'TN-C-S (PME)', ze: '0.35', ipf: '1.6', supplyBs: 'BS 88-3', earthCsa: '16', bondCsa: '10', mainRating: String(p.boards[0].mainRating) })
    expect(boards(cert(p, id).data)[0].f.spdType).not.toBe('')
    expect(unsaidFor(p, cert(p, id))).toMatchObject({ supply: [], boards: [], text: [] })
    expect(movedOn(p, cert(p, id))).toBe(false)
  })

  it('leaves the supplier’s Ze out where the earth is a rod', () => {
    const p = job()
    p.supply.earthing = 'TT'
    expect(unsaidFor(p, start(p)).supply).not.toContain('ze')
  })
})

describe('issuing', () => {
  it('puts on the job what only the certificate says, and leaves an issued one be', () => {
    const p = job()
    const c = start(p)
    c.data.clientName = 'Pat Lowe'
    c.data.ze = '0.21'
    issueCert(p, c.id, settings(), FORM.eicr, [], '2026-02-01')
    expect([p.client.name, p.supply.ze, c.gave]).toEqual(['Pat Lowe', 0.21, undefined])
    expect(c.pulled!.mark).toBe(readingsMark(p, undefined, 'eicr'))
  })

  it('gives N/A for what the installation has nothing of', () => {
    const p = job()
    say(p.supply, ...SUPPLY_BOXES)
    const d = autofill(FORM.eic, p, settings())
    expect(d).toMatchObject({ electrodeType: 'N/A', electrodeRa: 'N/A', mainIdn: 'N/A', mainTime: 'N/A' })
    expect(autofill(FORM.ev, p, settings()).electrodeRa).toBeUndefined()
  })
})
