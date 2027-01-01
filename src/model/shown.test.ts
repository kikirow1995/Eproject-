// What another engineer gets when one note, or one explained job, is shared with them: that one thing on its drawing, and
// nothing else of the job.

import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { addNote } from './notes'
import { jobCalled, lookCopy, lookedAt, placeOfNote, whereIs } from './shown'
import type { Project } from './types'

const by = { name: 'Bright Sparks', phone: '01632 960001', email: 'office@example.com', website: '', logo: '' }

function job(): Project {
  const p = buildDemo()
  p.client = { name: 'Mrs Private', address: '1 Secret Street', postcode: 'ZZ1 1ZZ', phone: '01632 960999', email: 'private@example.com' }
  p.siteAddress = '9 Hidden Road'
  p.sitePostcode = 'ZZ9 9ZZ'
  p.occupier = 'Mr Upstairs'
  p.notes = 'Key under the pot'
  return p
}

describe('sharing one note', () => {
  it('takes that note, its photos and the drawing, and nothing else of the job', () => {
    const p = job()
    const pt = p.points[0]
    const n = addNote(p, { text: 'A pipe lies here', on: { t: 'point', id: pt.id }, at: { buildingId: pt.buildingId, levelId: pt.levelId, x: pt.x, y: pt.y } })
    addNote(p, { text: 'Owes us for the last job' })
    p.photos = [
      { id: 'pic1', on: { t: 'note', id: n.id }, taken: '', name: '' },
      { id: 'pic2', on: { t: 'note', id: n.id }, taken: '', name: '', private: true },
      { id: 'pic3', on: { t: 'point', id: pt.id }, taken: '', name: '' },
    ] as unknown as Project['photos']
    p.explains = [{ id: 'e1', name: 'Another job', created: '', steps: [] }]
    p.checked = { 't:c1:zs': { by: 'Sam Carter', at: '2027-03-01T12:00:00.000Z', why: 'Seen on site', title: 'Cooker', text: 'Zs is high.' } }
    const d = lookCopy(p, { kind: 'note', id: n.id }, by)!
    expect(d.notebook?.map((x) => x.text)).toEqual(['A pipe lies here'])
    expect(d.photos?.map((x) => x.id)).toEqual(['pic1'])
    expect(d.points.length).toBe(p.points.length)
    expect(d.buildings.length).toBe(p.buildings.length)
    const said = JSON.stringify(d)
    for (const word of ['Mrs Private', 'Secret Street', 'ZZ1 1ZZ', '960999', 'private@example.com', 'Hidden Road', 'ZZ9 9ZZ', 'Mr Upstairs', 'under the pot', 'Owes us', 'Another job', 'Sam Carter', 'Seen on site']) expect(said, word).not.toContain(word)
    for (const k of ['client', 'certificates', 'quote', 'quotes', 'extras', 'booked', 'explains', 'progress', 'checked']) expect(k in d, k).toBe(false)
    expect(d.observations).toEqual([])
    // the job itself is as it was
    expect(p.client.name).toBe('Mrs Private')
    expect(p.notebook).toHaveLength(p.notebook!.length)
    expect(p.siteAddress).toBe('9 Hidden Road')
  })

  it('takes neither the supply number nor what is on the register of equipment', () => {
    const p = job()
    Object.assign(p.supply, { mpan: '99 0000 0000 001', dno: 'Westbury Power Networks' })
    Object.assign(p.assets[0], { make: 'Boilfast', model: 'B2', serial: 'SN-0001', installed: '2020-02-03', lastService: '2026-04-05', nextDue: '2027-04-05' })
    const n = addNote(p, { text: 'A pipe lies here' })
    const d = lookCopy(p, { kind: 'note', id: n.id }, by)!
    const said = JSON.stringify(d)
    for (const word of ['99 0000', 'Westbury', 'Boilfast', 'SN-0001', '2020-02-03', '2026-04-05', '2027-04-05']) expect(said, word).not.toContain(word)
    // it is there on the drawing all the same, under its own name and number
    expect(d.assets.map((a) => [a.id, a.name, a.tag])).toEqual(p.assets.map((a) => [a.id, a.name, a.tag]))
  })

  it('is a build that can be opened, and only looked at', () => {
    const p = job()
    const n = addNote(p, { text: 'This wall is plasterboard' })
    const back = lookedAt(lookCopy(p, { kind: 'note', id: n.id }, by)!, 's1', { name: 'Bright Sparks', email: 'office@example.com' }, '2027-01-02T10:00:00.000Z')
    expect(back.client).toEqual({ name: '', address: '', postcode: '', phone: '', email: '' })
    expect(back.certificates).toEqual([])
    expect(back.shared).toMatchObject({ look: 's1', at: '2027-01-02T10:00:00.000Z', by: { name: 'Bright Sparks' } })
    expect(back.id).not.toBe(p.id)
  })

  it('there is nothing to share of one that has gone', () => {
    expect(lookCopy(job(), { kind: 'note', id: 'gone' }, by)).toBeUndefined()
    expect(lookCopy(job(), { kind: 'steps', id: 'gone' }, by)).toBeUndefined()
  })
})

describe('sharing a job explained step by step', () => {
  it('takes the steps and no notes', () => {
    const p = job()
    addNote(p, { text: 'Owes us for the last job' })
    p.explains = [
      { id: 'e1', name: 'New shower', created: '2027-01-01', ask: 'r1', client: true, steps: [{ id: 's1', pic: 'a', w: 100, h: 80, view: 'plan', marks: [], words: 'Up through here' }] },
      { id: 'e2', name: 'Another job', created: '', steps: [] },
    ]
    const d = lookCopy(p, { kind: 'steps', id: 'e1' }, by)!
    expect(d.explains).toHaveLength(1)
    expect(d.explains![0]).toMatchObject({ id: 'e1', name: 'New shower' })
    expect('ask' in d.explains![0]).toBe(false)
    expect(d.notebook).toBeUndefined()
    expect(d.photos).toBeUndefined()
    expect(JSON.stringify(d)).not.toContain('Owes us')
  })
})

describe('where a note is, in words', () => {
  it('says what it is about and which room, for the list of everybody’s', () => {
    const p = job()
    const r = p.buildings[0].levels[0].rooms[0]
    expect(placeOfNote(p, { on: { t: 'room', id: r.id } })).toContain(r.name)
    expect(placeOfNote(p, { on: { t: 'job' } })).toBe('')
  })
  it('a build is called by its name, or by the first line of its address', () => {
    expect(jobCalled({ name: ' Rewire ', siteAddress: '' })).toBe('Rewire')
    expect(jobCalled({ name: '', siteAddress: '4 Any Road\nTown' })).toBe('4 Any Road')
    expect(jobCalled({ name: '', siteAddress: '' })).toBe('A build')
  })
})

describe('where a build is, after its name', () => {
  it('has nothing in it that the name has said already', () => {
    expect(whereIs({ name: 'Rewire', siteAddress: '4 Any Road\nTown', sitePostcode: 'AB1 2CD' })).toBe('4 Any Road, Town, AB1 2CD')
    expect(whereIs({ name: '4 Any Road', siteAddress: '4 Any Road\nTown', sitePostcode: 'AB1 2CD' })).toBe('Town, AB1 2CD')
    // it goes by its address where it has no name
    expect(whereIs({ name: '', siteAddress: '4 Any Road\nTown', sitePostcode: '' })).toBe('Town')
    expect(whereIs({ name: 'Rewire', siteAddress: '', sitePostcode: '' })).toBe('')
  })
  it('goes to another engineer with a job only where it is said to', () => {
    const p = job()
    p.explains = [{ id: 'e', name: 'Move the board', created: '', by: 'Us', ask: 'r1', client: true, steps: [{ id: 's', pic: 'x', w: 4, h: 3, view: 'plan', marks: [], words: 'This one', came: 'abc' }] }]
    const plain = lookCopy(p, { kind: 'steps', id: 'e' }, by)!
    expect([plain.siteAddress, plain.sitePostcode]).toEqual(['', ''])
    const told = lookCopy(p, { kind: 'steps', id: 'e' }, by, { address: true })!
    expect([told.siteAddress, told.sitePostcode]).toEqual(['9 Hidden Road', 'ZZ9 9ZZ'])
    // and nothing of who asked for it, either way
    for (const x of [plain, told]) {
      expect(JSON.stringify(x)).not.toContain('Mrs Private')
      expect(x.explains![0]).not.toHaveProperty('ask')
      expect(x.explains![0].steps[0]).not.toHaveProperty('came')
    }
  })
})
