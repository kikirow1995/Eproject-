import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { startAgain } from './again'
import { askedOf, atPlace, book, fillJob, forClient, noJob, putAsked, startName } from './jobstart'
import { addNote } from './notes'
import { addObservation, newProject } from './ops'
import { clientsOf, noParty } from './party'
import { logDay, startProgress } from './progress'
import type { Party, ProjectMeta } from './types'

const PAT: Party = { name: 'Pat Lowe', address: '8 Orchard Road, Westbury', postcode: 'BA13 4XX', phone: '01632 960001', email: 'pat@example.com' }
const jobAt = (siteAddress: string, postcode: string): ProjectMeta => ({ id: siteAddress, name: siteAddress, ref: '', siteAddress, postcode, clientName: PAT.name, client: PAT, updated: '2026-03-01', counts: { buildings: 1, circuits: 0, points: 0, certificates: 0 } })

describe('starting a job', () => {
  it('is named after where it is, or who it is for, unless it is named', () => {
    expect(startName(noJob())).toBe('')
    expect(startName({ ...noJob(), client: PAT })).toBe('Pat Lowe')
    expect(startName({ ...noJob(), client: PAT, address: '14 Elm Road,\nLeeds\nLS1 4AB' })).toBe('14 Elm Road')
  })
  it('puts the client and the address on the job, and the postcode in its own box wherever it was typed', () => {
    const p = newProject('x')
    fillJob(p, { ...noJob(), client: { ...PAT, address: '', postcode: '' }, address: '14 Elm Road, Leeds LS1 4AB' })
    expect(p).toMatchObject({ siteAddress: '14 Elm Road, Leeds', sitePostcode: 'LS1 4AB' })
    expect(p.client).toEqual({ ...PAT, address: '14 Elm Road, Leeds', postcode: 'LS1 4AB' })
  })
  it('keeps the two addresses apart where the client lives somewhere else', () => {
    const p = newProject('x')
    fillJob(p, { ...noJob(), client: PAT, there: false, address: '14 Elm Road', postcode: 'LS1 4AB' })
    expect(p.client.address).toBe(PAT.address)
    expect(p.siteAddress).toBe('14 Elm Road')
  })
  it('takes a postcode typed in both boxes out of the address, and out of the name', () => {
    const v = { ...noJob(), client: { ...PAT, address: '', postcode: '' }, address: '14 Elm Road, Leeds, LS1 4AB', postcode: 'ls14ab' }
    const p = newProject(startName(v))
    fillJob(p, v)
    expect([p.name, p.siteAddress, p.sitePostcode]).toEqual(['14 Elm Road, Leeds', '14 Elm Road, Leeds', 'LS1 4AB'])
    expect([p.client.address, p.client.postcode]).toEqual(['14 Elm Road, Leeds', 'LS1 4AB'])
  })
  it('leaves what is not known blank', () => {
    const p = newProject('x')
    fillJob(p, noJob())
    expect([p.siteAddress, p.client.name, p.client.address]).toEqual(['', '', ''])
  })
})

describe('with a client picked', () => {
  it('takes the work to be where they live', () => {
    const [c] = clientsOf([jobAt(PAT.address, PAT.postcode)])
    expect(forClient(noJob(), PAT, c)).toMatchObject({ address: PAT.address, postcode: PAT.postcode, there: true })
  })
  it('asks where it is when their other jobs were somewhere else', () => {
    const [c] = clientsOf([jobAt('14 Elm Road', 'LS1 4AB'), jobAt('16 Elm Road', 'LS1 4AB')])
    expect(forClient(noJob(), PAT, c)).toMatchObject({ address: '', there: false, client: { address: PAT.address } })
  })
  it('does not take their own address for another one because of how it was typed', () => {
    const [c] = clientsOf([jobAt(`${PAT.address}, ${PAT.postcode}`, PAT.postcode), jobAt(PAT.address, '')])
    expect(forClient(noJob(), PAT, c).there).toBe(true)
  })
  it('leaves an address that was put in first, and knows that they do not live there', () => {
    const v = { ...noJob(), address: '14 Elm Road', postcode: 'LS1 4AB' }
    expect(forClient(v, PAT)).toMatchObject({ address: '14 Elm Road', there: false })
    expect(forClient(v, { ...PAT, address: '', postcode: '' })).toMatchObject({ address: '14 Elm Road', there: true })
  })
  it('follows an address that is changed afterwards, without changing theirs', () => {
    const v = forClient(noJob(), PAT)
    const p = newProject('x')
    fillJob(p, atPlace(v, { address: '14 Elm Road', postcode: 'LS1 4AB' }))
    expect(p.client.address).toBe(PAT.address)
    expect(p.siteAddress).toBe('14 Elm Road')
    expect(atPlace(noJob(), { address: '1 Low Street' }).there).toBe(true)
  })
})

it('books a job in for a day, and takes it off again', () => {
  const p = newProject('x')
  book(p, { day: '2026-03-02', days: 1 })
  expect(p.booked).toEqual({ day: '2026-03-02' })
  book(p, { day: '2026-03-02', days: 3 })
  expect(p.booked).toEqual({ day: '2026-03-02', days: 3 })
  book(p)
  expect(p.booked).toBeUndefined()
})

describe('a copy of a job for another place', () => {
  const full = () => {
    const p = buildDemo()
    startProgress(p, 'install')
    logDay(p, { date: '2026-03-02', engineer: 'Alex Carter', hours: 8, people: 1, notes: 'Started', holdUps: '', stages: { [p.progress!.stages[0].id]: 100 } })
    addNote(p, { kind: 'note', text: 'The key is next door' })
    addObservation(p, { code: 'C3', text: 'Something', where: 'Kitchen' })
    p.boards[0].zdb = 0.2
    p.supply.said = ['ze']
    p.booked = { day: '2026-03-02' }
    p.notes = 'Ring first'
    return p
  }
  it('keeps the drawing and the wiring, and nothing that was found at the first', () => {
    const p = full()
    const [circuits, points, cables] = [p.circuits.length, p.points.length, p.cables.length]
    startAgain(p, {})
    expect([p.circuits.length, p.points.length, p.cables.length]).toEqual([circuits, points, cables])
    expect(p.circuits.every((c) => !Object.keys(c.test).length && !c.notes)).toBe(true)
    expect(p.points.every((x) => !Object.keys(x.test).length)).toBe(true)
    expect(p.boards[0].zdb).toBeUndefined()
    expect(p.supply.said).toEqual([])
    expect([p.observations, p.certificates]).toEqual([[], []])
    expect([p.notes, p.notebook, p.photos, p.booked]).toEqual(['', undefined, undefined, undefined])
    expect(p.progress!.days).toEqual([])
    expect(p.progress!.stages.every((s) => s.done === 0)).toBe(true)
    expect(p.progress!.stages.length).toBeGreaterThan(3)
  })
  it('brings what is asked for', () => {
    const p = full()
    startAgain(p, { results: true, notes: true, log: true })
    expect(p.boards[0].zdb).toBe(0.2)
    expect(p.observations.length).toBeGreaterThan(0)
    expect(p.notes).toBe('Ring first')
    expect(p.progress!.days).toHaveLength(1)
    expect(p.progress!.stages[0].done).toBe(100)
  })
})

describe('the same boxes on a job there is already', () => {
  const at = { address: '8 Orchard Road', postcode: 'ZZ1 2AB' }
  const job = (site: typeof at, client: Partial<Party>) => {
    const p = newProject('Garage')
    putAsked(p, { ...noJob(), client: { ...noParty(), ...client }, ...site, there: false })
    return p
  }
  it('has one address for both where they are the same', () => {
    const p = job(at, at)
    expect(askedOf(p).there).toBe(true)
    putAsked(p, { ...askedOf(p), postcode: 'ZZ1 3CD' })
    expect([p.sitePostcode, p.client.postcode]).toEqual(['ZZ1 3CD', 'ZZ1 3CD'])
    // to be typed in by itself after all, it starts as it was
    expect(askedOf(p, true).there).toBe(false)
  })
  it('has one for both where one of them has the postcode in the address as well', () => {
    const p = job({ ...at, address: `${at.address}, ${at.postcode}` }, at)
    expect(askedOf(p).there).toBe(true)
    // one with no postcode is still asked for it: the other would be lost with the two in one box
    expect(askedOf(job({ ...at, postcode: '' }, at)).there).toBe(false)
  })
  it('takes the one there is for the other, and leaves two different ones alone', () => {
    const p = job({ address: '', postcode: '' }, { name: 'Pat Lowe', ...at })
    expect(askedOf(p).there).toBe(false)
    putAsked(p, { ...askedOf(p), there: true })
    expect(p.siteAddress).toBe(at.address)
    const q = job(at, { address: '1 Dock Street', postcode: 'ZZ2 1AA' })
    putAsked(q, { ...askedOf(q), address: '9 Orchard Road ' })
    expect([q.siteAddress, q.client.address]).toEqual(['9 Orchard Road ', '1 Dock Street'])
  })
})
