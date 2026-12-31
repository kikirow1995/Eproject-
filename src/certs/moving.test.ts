import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { addObservation, defaultSupply, newProject } from '../model/ops'
import { anySaid, saidOf } from '../model/supply'
import type { Certificate, Project, Settings } from '../model/types'
import { newCertificate } from './autofill'
import { followCert } from './both'
import { FORM } from './forms'
import { certPhotos } from './life'
import { foundOn, landOn, liftOff, onto, putBack } from './moving'
import { boards, keepCode, observations, str } from './schema'

const S: Settings = {
  company: { name: 'Carter Electrical', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' },
  engineers: [],
  instruments: { mft: 'MFT-1', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
}

/** A drawn house, for one client, and a job for another with nothing drawn. */
function two(): { a: Project; b: Project } {
  const a = buildDemo()
  a.certificates = []
  a.observations = []
  a.photos = []
  a.supply = defaultSupply()
  Object.assign(a, { siteAddress: '3 Mill Lane', sitePostcode: '' })
  a.client = { name: 'Sam Drew', address: '3 Mill Lane', postcode: '', phone: '01632 960001', email: '' }
  const b = newProject('8 Orchard Road')
  Object.assign(b, { siteAddress: '8 Orchard Road', sitePostcode: '' })
  b.client = { name: 'Pat Lowe', address: '8 Orchard Road', postcode: '', phone: '', email: 'pat@example.com' }
  return { a, b }
}
/** Something typed on the certificate, as the editor does it. */
const type = (p: Project, id: string, fn: (d: Record<string, unknown>) => void): Project =>
  produce(p, (d) => {
    const c = d.certificates.find((x) => x.id === id)!
    const before = p.certificates.find((x) => x.id === id)!.data
    fn(c.data)
    followCert(d, before, c)
  })
const start = (p: Project, formId: string): { p: Project; id: string } => {
  const c = newCertificate(formId, p, S)
  return { p: { ...p, certificates: [c, ...p.certificates] }, id: c.id }
}
const move = (a: Project, b: Project, id: string) => {
  const c = a.certificates.find((x) => x.id === id)!
  const found = foundOn(c, a)
  const at = a.certificates.indexOf(c)
  return { a: produce(a, (d) => liftOff(d, id)), b: produce(b, (d) => landOn(d, onto(c, FORM[c.formId], a, b, S), found)), c, found, at }
}
const on = (p: Project, id: string): Certificate => p.certificates.find((c) => c.id === id)!

describe('a certificate started on the wrong job', () => {
  it('takes the client, the address and what is drawn from the job it goes to', () => {
    const { a, b } = two()
    const s = start(a, 'eicr')
    expect(boards(on(s.p, s.id).data).length).toBeGreaterThan(0)
    const m = move(s.p, b, s.id)
    const d = on(m.b, s.id).data
    expect([d.clientName, d.siteAddress, d.clientEmail]).toEqual(['Pat Lowe', '8 Orchard Road', 'pat@example.com'])
    // the first client had a telephone and this one has none
    expect(d.clientPhone).toBeFalsy()
    expect(boards(d)).toEqual([])
    expect(d.instMft).toBe('MFT-1')
    expect(m.a.certificates).toEqual([])
  })

  it('keeps what was typed on it, with the readings', () => {
    const { a, b } = two()
    const s = start(a, 'eicr')
    let p = type(s.p, s.id, (d) => void (d.agreedLimitations = 'No lifting of floors'))
    p = type(p, s.id, (d) => void (d.clientName = 'Lee Moss'))
    p = type(p, s.id, (d) => void (boards(d)[0].circuits[1].zs = '0.62'))
    const was = boards(on(p, s.id).data)[0].circuits[1]
    const d = on(move(p, b, s.id).b, s.id).data
    expect(d.agreedLimitations).toBe('No lifting of floors')
    expect(d.clientName).toBe('Lee Moss')
    expect(boards(d)).toHaveLength(1)
    expect(boards(d)[0].circuits).toHaveLength(1)
    expect(boards(d)[0].circuits[0]).toMatchObject({ desc: was.desc, zs: '0.62' })
    expect(boards(d)[0].circuits[0].cid).toBeUndefined()
  })

  it('what the first job only knew from it goes too, and the right one takes it', () => {
    const { a, b } = two()
    a.client.name = ''
    const s = start(a, 'eicr')
    let p = type(s.p, s.id, (d) => void (d.ze = '0.24'))
    p = type(p, s.id, (d) => void (d.clientName = 'Lee Moss'))
    expect([p.supply.ze, saidOf(p.supply, 'ze'), p.client.name]).toEqual([0.24, true, 'Lee Moss'])
    b.client.name = ''
    const m = move(p, b, s.id)
    expect([anySaid(m.a.supply), m.a.client.name]).toEqual([false, ''])
    expect([m.b.supply.ze, saidOf(m.b.supply, 'ze'), m.b.client.name]).toEqual([0.24, true, 'Lee Moss'])
  })

  it('takes the danger that a notice was made from along in words and photos, and leaves the first job its own', () => {
    const { a, b } = two()
    const o = addObservation(a, { code: 'C1', text: 'Front missing from the consumer unit' })
    const c = newCertificate('danger', a, S, { of: o.id })
    const p: Project = { ...a, certificates: [c], photos: [{ id: 'ph1', w: 1, h: 1, created: '', on: { t: 'obs', id: o.id } }] }
    const m = move(p, b, c.id)
    expect(certPhotos(m.b, on(m.b, c.id)).map((x) => x.id)).toEqual(['ph1'])
    const d = on(m.b, c.id).data
    expect([m.b.observations.length, d.dangerWhat, str(d.dangerCode).slice(0, 2), d.siteAddress]).toEqual([0, 'Front missing from the consumer unit', 'C1', '8 Orchard Road'])
    expect([m.a.observations.length, m.a.photos?.map((x) => x.on.t)]).toEqual([1, ['obs']])
    // and back again with Undo
    const back = produce(m.a, (d) => putBack(d, m.c, m.at, m.found))
    expect([certPhotos(back, on(back, c.id)).map((x) => x.id), back.photos?.length]).toEqual([['ph1'], 1])
  })

  it('what was found and written on it goes with it, photos and all, and what the first job had found stays there', () => {
    const { a, b } = two()
    addObservation(a, { code: 'C2', text: 'No RCD on the shower', item: '4.9' })
    const s = start(a, 'eicr')
    let p = type(s.p, s.id, (d) => {
      d.obs = [...observations(d), { code: 'C3', text: 'Cover loose', where: 'Hall', item: '5.4' }]
      keepCode(d, '5.4')
    })
    expect(on(p, s.id).data['chk:insp:4.9']).toBe('C2')
    const mine = observations(on(p, s.id).data).find((o) => o.text === 'Cover loose')!.oid!
    p = { ...p, photos: [{ id: 'ph1', w: 1, h: 1, created: '', on: { t: 'obs', id: mine } }] }
    const m = move(p, b, s.id)
    expect(m.a.observations.map((o) => o.text)).toEqual(['No RCD on the shower'])
    expect(m.a.photos ?? []).toEqual([])
    expect(observations(on(m.b, s.id).data).map((o) => o.text)).toEqual(['Cover loose'])
    expect(m.b.observations.map((o) => [o.id, o.text, o.code])).toEqual([[mine, 'Cover loose', 'C3']])
    expect(m.b.photos?.map((x) => x.id)).toEqual(['ph1'])
    // the code it gave its item of the schedule stays with it, and the other one's does not
    const codes = Object.entries(on(m.b, s.id).data).filter(([k, v]) => k.startsWith('chk:') && v)
    expect(codes).toEqual([['chk:insp:5.4', 'C3']])
  })

  it('put back, both jobs are as they were', () => {
    const { a, b } = two()
    a.client.name = ''
    const s = start(a, 'eicr')
    let p = type(s.p, s.id, (d) => void (d.ze = '0.24'))
    p = type(p, s.id, (d) => void (d.clientName = 'Lee Moss'))
    p = type(p, s.id, (d) => void (d.obs = [{ code: 'C3', text: 'Cover loose', where: 'Hall', item: '' }]))
    const m = move(p, b, s.id)
    const back = produce(m.b, (d) => liftOff(d, s.id))
    expect([back.client, back.observations, back.certificates, anySaid(back.supply)]).toEqual([b.client, [], [], false])
    const first = produce(m.a, (d) => putBack(d, m.c, m.at, m.found))
    expect(first.certificates.map((c) => c.data)).toEqual(p.certificates.map((c) => c.data))
    expect([first.client, first.supply.ze, first.observations]).toEqual([p.client, 0.24, p.observations])
  })

  it('at the same place, what was drawn on the first goes along, as this job has nothing drawn', () => {
    const { a, b } = two()
    b.siteAddress = '3 Mill Lane'
    const s = start(a, 'eicr')
    const had = boards(on(s.p, s.id).data)
    const d = on(move(s.p, b, s.id).b, s.id).data
    expect(boards(d).map((x) => x.circuits.length)).toEqual(had.map((x) => x.circuits.length))
    expect(boards(d).flatMap((x) => x.circuits).some((r) => r.cid)).toBe(false)
    expect(d.clientName).toBe('Pat Lowe')
  })

  it('on a job that is drawn it has the circuits of that one, and is for the whole of it', () => {
    const { a, b } = two()
    const drawn = { ...b, circuits: a.circuits.slice(0, 2).map((c) => ({ ...c, id: `n${c.id}`, boardId: 'nb' })), boards: [{ ...a.boards.find((x) => x.fedBy === 'origin')!, id: 'nb', name: 'New board' }] }
    const c = newCertificate('eic', a, S, { scope: [a.circuits[0].id] })
    const p = { ...a, certificates: [c] }
    const x = on(move(p, drawn, c.id).b, c.id)
    expect(x.covers).toBeUndefined()
    expect(boards(x.data).map((y) => [y.f.name, y.circuits.length])).toEqual([['New board', 2]])
    expect(String(x.data.extent)).toMatch(/^New installation/)
  })

  it('one from outside goes as it is', () => {
    const { a, b } = two()
    const c: Certificate = { id: 'f', formId: 'eicr', number: '77', status: 'issued', created: '', updated: '', data: { clientName: 'Sam Drew', siteAddress: '3 Mill Lane' }, file: { id: 'pdf', name: 'x.pdf', pages: 1, size: 1, mark: 'm' } }
    const m = move({ ...a, certificates: [c] }, b, 'f')
    expect(on(m.b, 'f').data).toEqual(c.data)
    expect(m.b.client).toEqual(b.client)
    expect(m.a.client).toEqual(a.client)
  })
})
