import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp, settle } from '../platform/fakeDevice'
import type { Certificate, ProjectMeta } from '../model/types'
import type { Details, Incoming } from './bring'
import type { Copied } from './convert'
import { LAID } from './names'

const PDF = '%PDF-1.4 made up'
const job = (id: string, name: string, siteAddress: string, more: Partial<ProjectMeta> = {}) => ({ id, name, siteAddress, counts: {}, pictures: [], ...more }) as unknown as ProjectMeta

/** A browser turns a file into text for the store with this; there is none here. */
class Reader {
  result = ''
  onload = () => {}
  readAsDataURL(b: Blob) {
    void b.arrayBuffer().then((x) => {
      this.result = `data:${b.type};base64,${btoa(String.fromCharCode(...new Uint8Array(x)))}`
      this.onload()
    })
  }
}

async function app() {
  const useStore = await openApp()
  const bring = await import('./bring')
  const pictures = await import('../platform/pictures')
  const S = () => useStore.getState()
  const file = (said: Partial<Details>, to = ''): Incoming => ({
    key: `${Math.random()}`,
    name: 'theirs.pdf',
    pdf: { blob: new Blob([PDF]), pages: 2, mark: `m${said.number}`, read: true },
    said: { ...bring.noDetails(), ...said },
    job: to,
  })
  return { S, file, ...bring, ...pictures }
}

beforeEach(() => {
  fakeDevice()
  vi.stubGlobal('FileReader', Reader)
})
afterEach(() => vi.unstubAllGlobals())

const EICR = { formId: 'eicr', number: 'T-100', issued: '2024-03-04', due: '2029-03-04', result: 'bad', client: 'A Client', address: '47 Larch Avenue\nSwindon\nSN2 4ZZ', by: 'Another Firm' } as const

describe('saving one to a file', () => {
  it('is not done where somebody made up asked for it, and is gone by the time that it is ready', async () => {
    const sent: string[] = []
    vi.doMock('../platform/send', async (real) => ({ ...(await real<typeof import('../platform/send')>()), sendFile: async (_: Blob, name: string) => (sent.push(name), 'saved') }))
    const a = await app()
    const [{ newProject }, { newCertificate }, { useTry }] = await Promise.all([import('../model/ops'), import('./autofill'), import('../try/state')])
    const p = newProject('A job')
    p.certificates = [newCertificate('eicr', p, a.S().settings)]
    await a.S().importProject(p)
    useTry.setState({ on: 'owner' })
    const ready = a.saveCertificate(p.certificates[0], p)
    useTry.setState({ on: undefined })
    await ready
    expect(sent).toEqual([])
    // and what they ask for themselves is
    await a.saveCertificate(p.certificates[0], p)
    expect(sent).toHaveLength(1)
    vi.doUnmock('../platform/send')
  })
})

describe('bringing certificates in', () => {
  it('finds the job at the same address, however it is written', async () => {
    const { jobAt } = await app()
    const jobs = [job('a', 'Rewire', '47 Larch Avenue, Swindon'), job('b', 'Flat', 'Flat 3\n9 Mill Lane\nIlkley'), job('c', 'Theirs', '1 Other Road, York', { sharedBy: 'x' } as Partial<ProjectMeta>), job('d', '8 Quarry Bank', '')]
    expect(jobAt('47 larch avenue\nSwindon\nSN2 4ZZ', jobs)).toBe('a')
    expect(jobAt('Flat 3, 9 Mill Lane, Ilkley LS29 8AA', jobs)).toBe('b')
    expect(jobAt('8 Quarry Bank', jobs)).toBe('d')
    // another town, another flat, a job of somebody else's, and next to nothing to go by
    for (const x of ['47 Larch Avenue, Leeds', 'Flat 3, 11 Mill Lane, Ilkley', 'Flat 4, 9 Mill Lane, Ilkley', '1 Other Road, York', 'Swindon', '']) expect(jobAt(x, jobs)).toBeUndefined()
  })

  it('knows a PDF from another app by what is in it, and takes nothing that is not one', async () => {
    await app()
    const { certFile } = await import('./importing')
    for (const f of [new File([PDF], 'IC-20418'), new File([PDF], 'IC-20418', { type: 'application/octet-stream' })]) expect((await certFile(f))?.type).toBe('application/pdf')
    expect(await certFile(new File(['a letter'], 'letter.txt', { type: 'text/plain' }))).toBeUndefined()
  })

  it('has its own copy as soon as one is chosen, for when the phone takes the file back before Import is pressed', async () => {
    await app()
    const { certFile } = await import('./importing')
    const f = new File([PDF], 'EICR.pdf', { type: 'application/pdf' })
    const got = await certFile(f)
    Object.assign(f, { arrayBuffer: () => Promise.reject(new Error('gone')) })
    expect(got).not.toBe(f)
    expect(await got!.text()).toBe(PDF)
  })

  it('keeps one that cannot be opened here just as it came', async () => {
    const a = await app()
    const pdf = await import('../platform/pdf')
    for (const [why, shut] of [[new pdf.Shut(true), 'password'], [new pdf.Shut(false), 'unread'], [new pdf.NeedsSignal(), 'signal']] as const) {
      vi.spyOn(pdf, 'openPdf').mockRejectedValueOnce(why)
      const x = await a.readIn([new File([PDF], 'EICR 20418.pdf', { type: 'application/pdf' })])
      expect(x.wrong).toBeUndefined()
      expect(x.pdf).toMatchObject({ pages: 0, read: false, shut })
      expect(await x.pdf!.blob.text()).toBe(PDF)
      // what it is called is all there is to go by
      expect(x.said.formId).toBe('eicr')
    }
    // called a PDF, and something else altogether
    vi.spyOn(pdf, 'openPdf').mockRejectedValueOnce(new pdf.Shut(false))
    expect(await a.readIn([new File(['<html>'], 'EICR.pdf', { type: 'application/pdf' })])).toMatchObject({ wrong: expect.stringContaining('could not be read') })
  })

  it('makes one new job for an address, keeps the PDF, and can all be taken back', async () => {
    const a = await app()
    const got = await a.bringIn([a.file(EICR), a.file({ ...EICR, formId: 'other', kind: 'Gas safety record', number: 'G1' })])
    expect(got).toMatchObject({ missed: 0, made: [expect.any(String)] })
    expect(a.S().index.map((m) => [m.name, m.only, m.counts.certificates, m.pictures?.length])).toEqual([['47 Larch Avenue', 'certs', 2, 2]])
    expect(a.S().project).toBeNull()
    await a.S().openProject(got.made[0])
    const p = a.S().project!
    expect([p.client.name, p.siteAddress, p.sitePostcode]).toEqual(['A Client', '47 Larch Avenue\nSwindon', 'SN2 4ZZ'])
    const [c, g] = p.certificates
    expect(c).toMatchObject({ formId: 'eicr', number: 'T-100', status: 'issued', issued: '2024-03-04', file: { name: 'theirs.pdf', pages: 2, by: 'Another Firm', result: 'bad', due: '2029-03-04' } })
    expect(c.file!.kind).toBeUndefined()
    expect(g.file!.kind).toBe('Gas safety record')
    const kept = await a.getPdf(c.file!.id)
    expect([kept?.type, await kept?.text()]).toEqual(['application/pdf', PDF])
    // the same file is known again
    expect((await a.alreadyHere()).marks.get('mT-100')).toMatchObject({ job: p.id, cert: c.id })
    await a.takeBack(got)
    expect(a.S().index).toEqual([])
  })

  it('comes in once where the same file is in the list twice, unless it is said to be wanted twice, and is no copy of another with its number', async () => {
    const { file, leftOut, twinOf, oneNumber } = await app()
    const [first, other, twin] = [file(EICR), file({ ...EICR, number: 'T-101' }), file(EICR)]
    const list = [first, other, twin]
    expect(list.map((x) => twinOf(x, list)?.key)).toEqual([undefined, undefined, first.key])
    expect(twinOf({ ...twin, both: true }, list)).toBeUndefined()
    // with the first of them gone, the second is not a second one
    expect(twinOf(twin, [other, twin])).toBeUndefined()
    // and why fewer come in than were picked is said above them all
    const here = { ...other, out: true }
    expect([list, [first, other], [first, here], [here, first, twin], [here, { ...first, out: true }], [here]].map(leftOut)).toEqual(['One of the 3 is the same file as another in the list, so it stays out.', '', 'One of the 2 is here already, so it stays out.', '2 of the 3 are here already or the same file as another in the list, so they stay out.', 'They are all here already, so there is nothing to bring in.', ''])
    // sent out again under the same number, it is another file
    const sent = { ...file({ ...EICR, number: ' t-100' }), pdf: { ...first.pdf!, mark: 'other' } }
    expect([twinOf(sent, [first, sent]), oneNumber(first, sent), oneNumber(first, other), oneNumber(file({}), file({}))]).toEqual([undefined, true, false, false])
  })

  it('goes on the open job, or on one that is not open, and comes off again', async () => {
    const a = await app()
    await a.S().createProject('One')
    const one = a.S().project!.id
    await a.S().createProject('Two')
    const two = a.S().project!.id
    const got = await a.bringIn([a.file(EICR, two), a.file({ ...EICR, number: 'T-101' }, one)])
    expect(got.made).toEqual([])
    await settle()
    const n = () => Object.fromEntries(a.S().index.map((m) => [m.name, m.counts.certificates]))
    await a.S().save()
    expect(n()).toEqual({ One: 1, Two: 1 })
    // one step back takes it off, though it is marked issued: it was not issued here
    a.S().undo()
    expect(a.S().project!.certificates).toEqual([])
    a.S().redo()
    expect(a.S().project!.certificates).toHaveLength(1)
    await a.takeBack(got)
    await a.S().save()
    expect(n()).toEqual({ One: 0, Two: 0 })
  })

  it('has its details put right without touching what it says', async () => {
    const a = await app()
    await a.S().createProject('One')
    await a.bringIn([a.file(EICR, a.S().project!.id)])
    a.S().mutate((d) => a.setDetails(d.certificates[0], { ...a.detailsOf(d.certificates[0]), formId: '', kind: 'Asbestos report', result: '', due: '', issued: '', number: 'A 1' }))
    const c = a.S().project!.certificates[0]
    expect(c).toMatchObject({ formId: 'other', number: 'A 1', file: { kind: 'Asbestos report', by: 'Another Firm', name: 'theirs.pdf' } })
    expect([c.issued, c.file!.result, c.file!.due]).toEqual([undefined, undefined, undefined])
    a.S().mutate((d) => a.setDetails(d.certificates[0], a.detailsOf(d.certificates[0])))
    expect(a.S().project!.certificates[0]).toEqual({ ...c, updated: expect.any(String) })
  })

  it('carries one of the app’s own to another device, still able to be changed', async () => {
    const a = await app()
    const { newCertificate } = await import('./autofill')
    await a.S().createProject('The job')
    a.S().mutate((d) => {
      d.client.name = 'A Client'
      d.siteAddress = '2 Sample Street'
      d.observations.push({ id: 'o1', code: 'C2', text: 'Cracked socket', where: 'Kitchen', created: '', resolved: false, buildingId: d.buildings[0].id, x: 1, y: 2 } as (typeof d.observations)[number])
      d.photos = [{ id: 'pic', on: { t: 'obs', id: 'o1' }, created: '', w: 1, h: 1 }]
    })
    await a.putPicture('pic', 'data:image/jpeg;base64,abcd')
    const c: Certificate = newCertificate('eicr', a.S().project!, a.S().settings)
    c.number = 'EICR-0041'
    const parcel = JSON.parse(JSON.stringify(await a.parcelOf(c, a.S().project!)))
    expect(a.isCertParcel(parcel)).toBe(true)
    expect(a.isCertParcel({ ...parcel, certificate: { id: 'x', formId: 'eicr' } })).toBe(false)

    fakeDevice()
    const b = await app()
    const x = b.incomingOf(parcel, 'EICR-0041.json')
    expect(x.said).toMatchObject({ formId: 'eicr', number: 'EICR-0041', client: 'A Client' })
    const got = await b.bringIn([x])
    await b.S().openProject(got.made[0])
    const p = b.S().project!
    expect([p.name, p.client.name, p.siteAddress]).toEqual(['The job', 'A Client', '2 Sample Street'])
    expect(p.certificates[0]).toMatchObject({ id: c.id, status: 'draft', number: 'EICR-0041' })
    // what it found comes with it, but not where that was on a drawing that is not here
    expect(p.observations[0]).toMatchObject({ id: 'o1', text: 'Cracked socket' })
    expect(p.observations[0].buildingId).toBeUndefined()
    expect(await b.getPicture('pic')).toBe('data:image/jpeg;base64,abcd')
    // a number somebody else has used is not given out again
    expect(b.S().settings.certSeq).toBe(42)
    // brought in again, it is a second one, and the first is left alone
    await b.bringIn([{ ...x, job: p.id }])
    expect(new Set(b.S().project!.certificates.map((y) => y.id)).size).toBe(2)
  })

  it('takes the observation that a notice of a danger was made from along with it, and the photos of that', async () => {
    const a = await app()
    const { newCertificate } = await import('./autofill')
    const { certPhotos } = await import('./life')
    await a.S().createProject('The job')
    a.S().mutate((d) => {
      d.observations.push({ id: 'o1', code: 'C1', text: 'Front missing from the board', where: 'Hall', created: '', resolved: false } as (typeof d.observations)[number])
      d.photos = [{ id: 'pic', on: { t: 'obs', id: 'o1' }, created: '', w: 1, h: 1 }]
    })
    await a.putPicture('pic', 'data:image/jpeg;base64,abcd')
    const parcel = JSON.parse(JSON.stringify(await a.parcelOf(newCertificate('danger', a.S().project!, a.S().settings, { of: 'o1' }), a.S().project!)))

    fakeDevice()
    const b = await app()
    const got = await b.bringIn([b.incomingOf(parcel, 'danger.json')])
    await b.S().openProject(got.made[0])
    const p = b.S().project!
    expect(certPhotos(p, p.certificates[0])).toEqual([{ id: 'pic', item: 0, caption: '' }])
    expect(await b.getPicture('pic')).toBe('data:image/jpeg;base64,abcd')
  })

  it('neither changes what the job that it is brought to says already, though that is the same, nor takes that off with it', async () => {
    const a = await app()
    const [{ newProject }, { newCertificate }, { followCert }, { liftOff }] = await Promise.all([import('../model/ops'), import('./autofill'), import('./both'), import('./moving')])
    // on the first job there was nothing but this, so that job took what was typed on it
    const first = newProject('Papers only')
    first.only = 'certs'
    const c = newCertificate('eicr', first, a.S().settings)
    first.certificates = [c]
    const type = (p: typeof first, x: Certificate, said: Record<string, unknown>) => {
      const was = { ...x.data }
      Object.assign(x.data, said)
      followCert(p, was, x)
    }
    type(first, c, { clientName: 'Alice Ward', siteAddress: '1 Mill Lane', ze: '0.21' })
    expect([first.client.name, first.supply.ze]).toEqual(['Alice Ward', 0.21])
    const parcel = JSON.parse(JSON.stringify(await a.parcelOf(c, first)))
    // the second is for the same people, and has a drawing and a Ze that was read there
    const p = newProject('Rewire')
    p.client.name = 'Alice Ward'
    p.siteAddress = '1 Mill Lane'
    Object.assign(p.supply, { ze: 0.21, said: ['ze'] })
    const says = () => [p.client.name, p.siteAddress, p.supply.ze, p.supply.said]
    const own = says()
    a.unpack(p, parcel, 'new')
    type(p, p.certificates[0], { clientName: 'Bob Hill', ze: '0.9' })
    expect(says()).toEqual(own)
    type(p, p.certificates[0], { clientName: 'Alice Ward', ze: '0.21' })
    liftOff(p, 'new')
    expect([p.certificates.length, ...says()]).toEqual([0, ...own])
  })

  it('does not say in a file who has been told of it, or who has had it', async () => {
    const a = await app()
    const { newCertificate } = await import('./autofill')
    await a.S().createProject('The job')
    const p = a.S().project!
    const c: Certificate = { ...newCertificate('eic', p, a.S().settings), status: 'issued', issued: '2027-01-10', notice: { needed: true, ref: 'BC/1' }, sent: { at: '2027-01-12', to: 'Lettings Agent', before: [{ at: '2027-01-11', to: 'tenant@example.com' }] } }
    const { certificate } = await a.parcelOf(c, p)
    expect(['notice', 'sent'].filter((k) => k in certificate)).toEqual([])
    expect(c.sent?.to).toBe('Lettings Agent')
  })

  it('goes to a file with what was looked at on it for as long as it is a draft, and without that once it is issued', async () => {
    const a = await app()
    const { newCertificate } = await import('./autofill')
    await a.S().createProject('The job')
    const p = a.S().project!
    const c: Certificate = {
      ...newCertificate('eicr', p, a.S().settings),
      number: 'EICR-0041',
      checked: { 'look:ze': { by: 'Sam Carter', at: '2027-01-10T09:00:00.000Z', why: 'A long run from the street', title: 'Ze', text: 'Ze is high.' } },
      accepted: ['Ze is high.'],
      away: ['No number for the board.'],
    }
    const kept = async (x: Certificate) => {
      const { certificate } = await a.parcelOf(x, p)
      return ['checked', 'accepted', 'away'].filter((k) => k in certificate)
    }
    expect(await kept(c)).toEqual(['checked', 'accepted', 'away'])
    expect(await kept({ ...c, status: 'issued' })).toEqual([])
    // and nothing is taken off the one on the job
    expect(Object.keys(c.checked!)).toEqual(['look:ze'])
  })

  it('goes out in a backup with its PDF, and nothing that is neither a picture nor a PDF comes in', async () => {
    const a = await app()
    await a.bringIn([a.file(EICR)])
    const { backupFile } = await import('../model/backup')
    const raw = JSON.parse(await (await backupFile()).blob.text())
    expect(Object.values(raw.pictures)).toEqual([`data:application/pdf;base64,${btoa(PDF)}`])
    expect(await a.putPictures({ bad: 'data:text/html;base64,PGI+' })).toBe(0)
    expect(await a.getPdf('bad')).toBeUndefined()
  })
})

describe('a certificate from outside, with the rest', () => {
  it('is in the register, sets when the next is due, and is not counted among the app’s own', async () => {
    const a = await app()
    await a.S().createProject('One')
    await a.bringIn([a.file(EICR, a.S().project!.id), a.file({ formId: 'other', kind: '=Gas', number: '', due: '2025-01-01' }, a.S().project!.id)])
    const p = a.S().project!
    const { registerRow, registerCsv, dueEvents, outcomeOf } = await import('./register')
    const { formOf } = await import('./forms')
    const rows = p.certificates.map((c) => registerRow(p, c, '2026-06-01')!)
    expect(rows.map((r) => [r.no, r.due, r.state])).toEqual([['T-100', '2029-03-04', 'ok'], ['No number', '2025-01-01', 'overdue']])
    expect(outcomeOf(formOf(p.certificates[0])!, p.certificates[0])?.label).toMatch(/unsatisfactory/i)
    const csv = registerCsv(rows)
    expect(csv).toContain('"Another Firm"')
    expect(csv).toContain('"Imported"')
    // what somebody else wrote is never run as a formula
    expect(csv).toContain(`"'=Gas"`)
    expect(dueEvents(rows).map((e) => e.note?.split('\n')[0])).toEqual(['Going by T-100, issued 04/03/2024.', 'Going by =Gas.'])

    const { highestAny, duplicateNumbers } = await import('./numbering')
    expect(highestAny(p.certificates)).toBe(0)
    expect(duplicateNumbers([...p.certificates, { ...p.certificates[0], id: 'z' }]).size).toBe(0)
    const { coveredBy } = await import('./covers')
    expect(coveredBy(p, p.certificates[0])).toEqual([])
    const { pictureIds } = await import('../model/photos')
    expect([...pictureIds(p)].sort()).toEqual(p.certificates.map((c) => c.file!.id).sort())
    const { buildIndex } = await import('../model/search')
    expect(buildIndex(p).some((h) => /another firm/i.test(JSON.stringify(h)))).toBe(true)
  })
})

describe('one made in another app that can be turned into one here', () => {
  const COPY: Copied = {
    formId: 'eicr',
    number: '000100325001',
    issued: '2025-03-12',
    company: { name: 'Sample Electrics', address: '3 Trade Yard', postcode: 'ZZ99ZZ', phone: '01632 960101', registration: '' },
    data: { clientName: 'Pat', clientPhone: '01632 960102', siteAddress: '7 Example Terrace\nSampleton\nZZ1 2AB', overall: 'UNSATISFACTORY', nextInspectionDate: '5 Years', inspDateFrom: '2025-03-12', boards: [] },
    from: { app: 'Tysoft EasyCert', standard: 'BS 7671:2018 as amended to 2024' },
    photos: [{ data: 'data:image/jpeg;base64,AAAA', caption: 'Meter' }],
    by: { name: 'Sam Carter', position: 'Engineer' },
    right: [],
    see: [],
  }
  /** One of them picked to come in. */
  const old = async (a: Awaited<ReturnType<typeof app>>, more: Partial<Incoming> = {}): Promise<Incoming> => {
    const { detailsIn } = await import('./convert')
    const said = detailsIn(COPY)
    return { ...a.file(said), said, copy: structuredClone(COPY), ...more }
  }

  it('goes on a job as a certificate, with its original and its photos behind it, and comes off again', async () => {
    const a = await app()
    const got = await a.bringIn([await old(a)])
    expect(got).toMatchObject({ missed: 0, done: [{ name: '7 Example Terrace' }] })
    await a.S().openProject(got.done[0].job)
    const p = a.S().project!
    const [c] = p.certificates
    expect(c).toMatchObject({ formId: 'eicr', number: '000100325001', status: 'issued', issued: '2025-03-12', laid: LAID, from: { app: 'Tysoft EasyCert', pdf: { name: 'theirs.pdf', pages: 2 } }, photos: [{ item: 0, caption: 'Meter' }] })
    expect(c.file).toBeUndefined()
    // typed once: the job has them too
    expect(p.client).toMatchObject({ name: 'Pat', phone: '01632 960102' })
    expect(await (await a.getPdf(c.from!.pdf.id))!.text()).toBe(PDF)
    expect(await a.getPicture(c.photos![0].id)).toBe(COPY.photos[0].data)
    expect(a.S().index[0].certs?.[0]).toMatchObject({ due: '2030-03-12', result: 'bad', from: true })
    await a.takeBack(got)
    expect(a.S().index).toEqual([])
  })

  it('stays a PDF where that is what is wanted', async () => {
    const a = await app()
    const got = await a.bringIn([await old(a, { asPdf: true })])
    await a.S().openProject(got.done[0].job)
    expect(a.S().project!.certificates[0]).toMatchObject({ file: { due: '2030-03-12', result: 'bad' }, data: { clientName: 'Pat' } })
    expect(a.S().project!.certificates[0].from).toBeUndefined()
  })

  it('is turned into one where it is, when it is here as a PDF already, and there is still only one', async () => {
    const a = await app()
    const first = await a.bringIn([await old(a, { asPdf: true })])
    const { marks, numbers } = await a.alreadyHere()
    const x = await old(a)
    const again = marks.get(x.pdf!.mark)!
    expect(again).toMatchObject({ pdf: true, cert: first.done[0].cert })
    expect(a.sameNumber(x, numbers)).toMatchObject({ cert: first.done[0].cert })
    const got = await a.bringIn([{ ...x, again, job: again.job }])
    await a.S().openProject(again.job)
    const now = () => a.S().project!.certificates
    expect(now().map((c) => [c.id, !!c.file, c.from?.app])).toEqual([[again.cert, false, 'Tysoft EasyCert']])
    expect((await a.alreadyHere()).marks.get(x.pdf!.mark)?.pdf).toBeUndefined()
    // and it goes back to being what it was, not off the job
    await a.takeBack(got)
    expect(now().map((c) => [c.id, c.file?.result, c.from])).toEqual([[again.cert, 'bad', undefined]])
  })
})
