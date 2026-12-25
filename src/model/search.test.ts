import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { addNote } from './notes'
import { newProject } from './ops'
import { addPhoto } from './photos'
import { logDay } from './progress'
import { FIND_GROUPS, buildIndex, find, lineFound, tally, terms } from './search'
import type { ProjectMeta } from './types'

const p = buildDemo()
addNote(p, { text: 'Waiting for the plasterer to skim the utility ceiling', kind: 'waiting', who: 'Plasterer' })
const index = buildIndex(p)
const titles = (q: string, n = 5) => find(index, q).slice(0, n).map((f) => f.title)

describe('finding things', () => {
  it('splits what is typed into words, with quoted words kept together', () => {
    expect(terms('  Kitchen  LIGHT ')).toEqual(['kitchen', 'light'])
    expect(terms('"hall light" switch')).toEqual(['hall light', 'switch'])
    expect(terms('')).toEqual([])
  })

  it('puts the thing itself before what only mentions it', () => {
    expect(titles('hall light')[0]).toBe('Hall light')
    expect(titles('utility')[0]).toBe('Utility')
    expect(titles('consumer unit')[0]).toMatch(/consumer unit/i)
  })

  it('needs every word to be found, and finds nothing where there is nothing', () => {
    expect(find(index, 'hall zebra')).toEqual([])
    expect(find(index, 'hall light').every((f) => f.hay.includes('hall') && f.hay.includes('light'))).toBe(true)
  })

  it('knows the other names people use', () => {
    const sockets = find(index, 'socket').filter((f) => f.type === 'point').length
    expect(sockets).toBeGreaterThan(5)
    expect(find(index, 'plugs').filter((f) => f.type === 'point').length).toBeGreaterThanOrEqual(sockets)
    expect(find(index, 'fusebox').some((f) => f.type === 'board')).toBe(true)
    expect(find(index, 'charger').some((f) => /ev/i.test(f.title + f.sub))).toBe(true)
  })

  it('finds the other names by their plurals, and only as words of their own', () => {
    const n = (q: string) => find(index, q).filter((f) => f.type === 'point').length
    for (const [one, many] of [['oven', 'ovens'], ['toilet', 'toilets'], ['charger', 'chargers']]) expect(n(many)).toBe(n(one))
    // EV is not the middle of "device"
    expect(find(index, 'charger').some((f) => /surge protective device/i.test(f.title))).toBe(false)
    expect(find(index, '2 way').map((f) => f.key)).toEqual(find(index, 'two-way').map((f) => f.key))
    expect(find(index, '2 way').some((f) => f.type === 'point')).toBe(true)
  })

  it('finds an item by what people call it, and not by the sort of room it is meant for', () => {
    const kinds = (q: string) => new Set(find(index, q).filter((f) => f.type === 'point').map((f) => f.kind))
    expect(kinds('spotlight')).toContain('downlight')
    expect(kinds('fused spur')).toContain('fcu')
    expect(kinds('car charger')).toContain('ev')
    // a heat alarm is for kitchens, but this looks for the kitchen and what is in it
    const inKitchen = find(index, 'kitchen').filter((f) => f.type === 'point')
    expect(inKitchen.length).toBeGreaterThan(0)
    expect(inKitchen.filter((f) => !/kitchen/i.test(`${f.title} ${f.sub} ${f.where}`))).toEqual([])
  })

  it('finds the job by its name, its reference, the client, the address or the postcode', () => {
    const j = { ...buildDemo(), name: 'Rear extension', ref: 'J-2207', siteAddress: '4 Acacia Road\nLeeds', sitePostcode: 'LS6 2AB' }
    j.client = { ...j.client, name: 'A. Example', phone: '01632 960 101' }
    const list = buildIndex(j)
    for (const q of ['extension', 'J-2207', 'example', 'acacia', 'LS6', 'ls62ab', '01632960101']) expect(find(list, q).some((f) => f.type === 'job')).toBe(true)
  })

  it('does not count a label put on part of a room as another room', () => {
    const q = buildDemo()
    const l = q.buildings[0].levels[0]
    const sub = () => buildIndex(q).find((f) => f.type === 'level' && f.id === l.id)!.sub
    const was = sub()
    l.rooms.push({ ...l.rooms[0], id: 'label', name: 'Dining end', source: 'zone' })
    expect(sub()).toBe(was)
  })

  it('finds a word by its plural', () => {
    expect(find(index, 'dimmers').some((f) => f.type === 'point')).toBe(true)
  })

  it('finds an asset by its code', () => {
    const a = p.assets.find((x) => x.tag)!
    expect(find(index, a.tag)[0].id).toBe(a.id)
  })

  it('finds what is written in a note', () => {
    expect(find(index, 'skim ceiling').map((f) => f.type)).toContain('note')
  })

  it('keeps to the group asked for, and counts what is in each', () => {
    for (const g of FIND_GROUPS) expect(find(index, '', { group: g.id, limit: 5000 }).every((f) => f.group === g.id)).toBe(true)
    const n = tally(index, 'light')
    expect(n.items).toBe(find(index, 'light', { group: 'items', limit: 5000 }).length)
    expect(Object.values(tally(index, '')).reduce((a, b) => a + b, 0)).toBe(index.length)
    // with nothing typed and no group, there is nothing to list
    expect(find(index, '')).toEqual([])
  })

  it('has somewhere to go for every room, item, board and circuit', () => {
    for (const f of index) if (['room', 'point', 'board', 'circuit'].includes(f.type)) expect(f.id).toBeTruthy()
    expect(new Set(index.map((f) => f.key)).size).toBe(index.length)
  })
})

describe('what is found of a job without opening it', () => {
  const line: ProjectMeta = {
    id: 'j',
    name: 'Kitchen rewire',
    ref: 'J-31',
    siteAddress: '8 Orchard Road\nWestbury',
    postcode: 'BA13 4XX',
    clientName: 'Pat Lowe',
    client: { name: 'Pat Lowe', address: '', postcode: '', phone: '01632 960 214', email: 'pat@example.com' },
    updated: '2027-01-05',
    counts: { buildings: 1, circuits: 0, points: 0, certificates: 1 },
    certs: [{ id: 'c', formId: 'eicr', no: 'EICR-0007', status: 'issued', updated: '2027-01-04', issued: '2027-01-04', client: 'Sam Hill' }],
    papers: [{ id: 'q', title: 'Rewire the kitchen', no: 'Q0012', date: '2027-01-02', until: '2027-02-01', total: 1200, step: 'accepted', invoice: { no: 'INV0009', date: '2027-01-05', due: '2027-01-19', step: 'sent', paid: 0 } }],
  }
  const list = lineFound(line)
  const first = (q: string) => find(list, q)[0]?.type
  it('is who it is for, where it is, its certificates, and its quotes and invoices', () => {
    for (const q of ['orchard', 'pat lowe', 'ba134xx', '01632960214', 'j-31']) expect(find(list, q).map((f) => f.type), q).toContain('job')
    expect(first('EICR-0007')).toBe('cert')
    expect(first('sam hill')).toBe('cert')
    expect(first('Q0012')).toBe('quote')
    expect(first('INV0009')).toBe('invoice')
    expect(new Set(list.map((f) => f.key)).size).toBe(4)
  })
  it('goes by the same names once the job has been read, so that nothing is there twice', () => {
    const p = newProject('Kitchen rewire')
    expect(buildIndex(p).filter((f) => f.type === 'job').map((f) => f.key)).toEqual(lineFound({ ...line, id: p.id, certs: [], papers: [] }).map((f) => f.key))
  })
})

describe('the days and the photos of a job', () => {
  it('are found by what was done, by what was used, and by what they show', () => {
    const p = newProject('Garage')
    const d = logDay(p, { date: '2027-01-04', engineer: 'Alex Carter', hours: 8, people: 1, notes: 'First fix upstairs\nChased the landing wall', holdUps: '', stages: {} })
    p.extras = [
      { id: 'a', text: 'Galvanised trunking', qty: 2, at: 'used', day: '2027-01-04' },
      { id: 'b', text: 'Fire hood', qty: 6, at: 'order' },
    ]
    addPhoto(p, { id: 'pic', w: 10, h: 10, on: { t: 'day', id: d.id }, caption: 'Burnt neutral bar' })
    const list = buildIndex(p)
    expect(find(list, 'landing wall').map((f) => [f.type, f.id, f.title])).toEqual([['day', d.id, 'First fix upstairs']])
    expect(find(list, 'trunking').map((f) => f.type)).toEqual(['day'])
    expect(find(list, 'fire hood').map((f) => f.type)).toEqual(['job'])
    expect(find(list, 'burnt neutral').map((f) => [f.type, f.id])).toEqual([['photo', 'pic']])
    expect(tally(list, 'burnt').photos).toBe(1)
  })
})
