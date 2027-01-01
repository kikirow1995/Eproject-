import { beforeAll, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { buildDemo } from './demo'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from './library'
import { addNote } from './notes'
import { addAsset, addOpening, addPoint, addRoom, newProject } from './ops'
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
    // shelves are shelving
    const q = newProject('Shop')
    addAsset(q, { buildingId: q.buildings[0].id, levelId: q.buildings[0].levels[0].id, x: 1, y: 1, h: 0, angle: 0 }, 'Shelving, boltless', 'other')
    expect(find(buildIndex(q), 'shelves').map((f) => f.title)).toEqual(['Shelving, boltless'])
  })

  it('finds an asset by its code', () => {
    const a = p.assets.find((x) => x.tag)!
    expect(find(index, a.tag)[0].id).toBe(a.id)
  })

  it('finds what is written in a note', () => {
    expect(find(index, 'skim ceiling').map((f) => f.type)).toContain('note')
  })

  it('finds a job on it by what it is called, by what its scenes say and are about, and by who is to do it', () => {
    const q = buildDemo()
    const scene = (words: string, name?: string) => ({ id: words, pic: '', w: 4, h: 3, view: 'plan' as const, marks: [], words, ...(name ? { name } : {}) })
    q.explains = [
      { id: 'e1', name: 'Move the sockets', created: '', who: 'Sam', urgent: true, folder: 'First fix', say: 'Mind the underfloor heating', steps: [scene('Cut the chase', 'Hall socket'), scene('Second of them')] },
      { id: 'e2', name: 'Hang the chandelier', created: '', closed: '2026-12-01', steps: [scene('Use the ladder')] },
    ]
    const list = buildIndex(q)
    const first = (words: string) => find(list, words).find((f) => f.type === 'work')
    expect(first('move the sockets')).toMatchObject({ id: 'e1', title: 'Move the sockets', sub: 'Job · 2 scenes · urgent · for Sam', where: 'Hall socket' })
    for (const words of ['chase', 'underfloor', 'first fix', 'sam']) expect(first(words)?.id, words).toBe('e1')
    expect(first('chandelier')).toMatchObject({ id: 'e2', sub: 'Job · 1 scene · done' })
    expect(find(list, 'chandelier')[0].id).toBe('e2')
    expect(FIND_GROUPS.find((g) => g.id === 'work')?.label).toBe('Jobs')
  })

  it('keeps to the group asked for, and counts what is in each', () => {
    for (const g of FIND_GROUPS) expect(find(index, '', { group: g.id, limit: 5000 }).every((f) => f.group === g.id)).toBe(true)
    const n = tally(index, 'light')
    expect(n.items).toBe(find(index, 'light', { group: 'items', limit: 5000 }).length)
    expect(Object.values(tally(index, '')).reduce((a, b) => a + b, 0)).toBe(index.length)
    // with nothing typed and no group, there is nothing to list
    expect(find(index, '')).toEqual([])
  })

  it('says of an item that it is not wired, and says no such thing to a customer', () => {
    const q = buildDemo()
    delete q.points.find((x) => x.kind === 'socket2')!.circuitId
    const says = (x: typeof q) => buildIndex(x).filter((f) => f.sub.includes('not wired')).length
    expect(says(q)).toBe(1)
    expect(says({ ...q, shared: { at: '2026-01-01', by: { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' } } })).toBe(0)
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

describe('what a place is built with, and what is on it', () => {
  it('is found by what it is, by the rooms it is between, and by what it is called in the library', async () => {
    await loadShelf()
    const q = newProject('House')
    const b = q.buildings[0]
    const l = b.levels[0]
    l.rooms = []
    const hall = addRoom(q, b.id, l.id, rectPoly(v(0, 0), v(2, 4)), 'hall')!
    const kitchen = addRoom(q, b.id, l.id, rectPoly(v(2, 0), v(6, 4)), 'kitchen')!
    const glass = addRoom(q, b.id, l.id, rectPoly(v(6, 0), v(9, 4)), 'conservatory')!
    addRoom(q, b.id, l.id, rectPoly(v(0, 4), v(2, 6)), 'utility')
    const of = (is: (t: LibThing) => boolean) => [...shelfNow().values()].find(is)!
    const [door, wall, tiles, oven] = ['Red front door', 'Mixed red brick', 'Cream metro tiles', 'Oven'].map((name) => of((t) => t.name === name))
    const built = of((t) => t.spec.t === 'part' && t.spec.of === 'conservatory')
    const S = Math.PI / 2
    const at = { width: 0.9, height: 2, sill: 0 }
    addOpening(q, b.id, l.id, { kind: 'door', x: 1, y: 0, angle: 0, ...at })!.lib = door.id
    addOpening(q, b.id, l.id, { kind: 'door', x: 2, y: 2, angle: S, ...at })
    addOpening(q, b.id, l.id, { kind: 'window', x: 4, y: 0, angle: 0, ...at, sill: 0.9 })
    b.clad = wall.id
    kitchen.floor = tiles.id
    glass.built = built.id
    addPoint(q, 'cooker', { buildingId: b.id, levelId: l.id, x: 3, y: 1, h: 0.4, angle: 0 }, undefined, undefined, { lib: oven.id })
    const found = (words: string) => find(buildIndex(q), words).map((f) => [f.type, f.title])
    expect(found('kitchen window')[0]).toEqual(['opening', 'Kitchen window'])
    expect(found('hall kitchen door')[0]).toEqual(['opening', 'Door between Hall and Kitchen'])
    // by the name that it has in the library, or as anybody would call the way in
    for (const words of [door.name, 'front door']) expect(found(words)[0], words).toEqual(['opening', `${hall.name} door`])
    expect(found(wall.name)).toEqual([['building', b.name]])
    // and not the utility room, for having those letters in it
    for (const words of [tiles.name, 'tiles']) expect(found(words), words).toEqual([['room', kitchen.name]])
    expect(found(built.name)[0]).toEqual(['room', glass.name])
    expect(found('single oven').map(([t]) => t)).toEqual(['point'])
    // each leads to where it is
    expect(find(buildIndex(q), 'kitchen window')[0].target).toEqual({ t: 'opening', id: l.openings[2].id })
  })
})

describe('a thing by its number', () => {
  beforeAll(loadShelf)
  /** A bedroom that is called Bedroom 3, with beds, chairs and a television in it by the dozen. */
  const job = () => {
    const p = newProject('Guest house')
    const b = p.buildings[0]
    const l = b.levels[0]
    for (const [i, name] of ['Bedroom 1', 'Bedroom 2', 'Bedroom 3'].entries()) addRoom(p, b.id, l.id, rectPoly(v(i * 5, 0), v(i * 5 + 5, 4)), 'bedroom', name)
    const put = (id: string, letters: string, n: number, over = {}) => {
      const t = shelfNow().get(id) as LibThing & { spec: ModelSpec }
      const { name, category, ...rest } = assetFrom(t)
      return Object.assign(addAsset(p, { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0, angle: 0 }, name, category, rest), { tag: `B01-${letters}-${String(n).padStart(3, '0')}`, ...over })
    }
    for (let n = 1; n <= 13; n++) put('office-chair', 'OCH', n)
    for (let n = 1; n <= 4; n++) put('bed-double', 'BED', n)
    for (let n = 1; n <= 35; n++) put('tv-43', 'APP', n)
    return { p, list: buildIndex(p) }
  }

  it('is found however its number is written', () => {
    const { list } = job()
    for (const q of ['OCH-003', 'och-3', 'och3', 'OCH 3', 'ochr 3', 'ochr3', 'b01-och-003', 'B01-OCH-3', 'B01 OCH 003', 'och.3', 'och003', 'OCH–003', 'och no. 3', 'b1och3', 'B1 och 3', 'OCH-OO3', '“och 3”']) expect(find(list, q).map((f) => f.code), q).toEqual(['B01-OCH-003'])
    expect(find(list, '#3').slice(0, 3).map((f) => f.code).sort()).toEqual(['B01-APP-003', 'B01-BED-003', 'B01-OCH-003'])
    expect(find(list, 'app 12')[0].code).toBe('B01-APP-012')
    expect(find(list, 'och-012')[0].code).toBe('B01-OCH-012')
    // another building's is another thing
    expect(find(list, 'b02-och-003')).toEqual([])
    // what it is with its number
    expect(find(list, 'office chair 3')[0].code).toBe('B01-OCH-003')
  })

  it('comes before what has the letters and the figure of it here and there', () => {
    const { p } = job()
    const at = { buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 6, y: 1, h: 0, angle: 0 }
    const names = ['Curtains, open, 1.8 m wide', 'Curtains, short', 'Waste bin, for paper towels', 'Recycling station', 'Kitchen base unit, corner', 'Fruit bowl']
    for (const [i, tag] of ['HH-CUR-010', 'HH-CUR-001', 'HH-GRB-005', 'HH-BIN-005', 'HH-KUN-001', 'HH-ORN-001'].entries()) Object.assign(addAsset(p, at, names[i], 'other'), { tag })
    const list = buildIndex({ ...p })
    for (const [q, tag] of [['cur 1', 'HH-CUR-001'], ['bin 5', 'HH-BIN-005'], ['hh bin 005', 'HH-BIN-005'], ['HH ORN 001', 'HH-ORN-001'], ['hhorn1', 'HH-ORN-001']]) expect(find(list, q)[0]?.code, q).toBe(tag)
    // the 1 in 1.8 is no number one
    expect(find(list, 'curtains 1').map((f) => f.code)).toEqual(['HH-CUR-001'])
  })

  it('is found by the number alone, before anything that only has it somewhere, and without the ones it is a part of', () => {
    const { list } = job()
    const got = find(list, '3')
    expect(got.slice(0, 3).map((f) => f.code).sort()).toEqual(['B01-APP-003', 'B01-BED-003', 'B01-OCH-003'])
    expect(got[3].title).toBe('Bedroom 3')
    expect(got.some((f) => ['B01-OCH-013', 'B01-APP-030'].includes(f.code ?? ''))).toBe(false)
    // noughts in front make no difference
    expect(find(list, '003').slice(0, 3).map((f) => f.code).sort()).toEqual(['B01-APP-003', 'B01-BED-003', 'B01-OCH-003'])
  })

  it('does not come before a room that is called by it', () => {
    const { list } = job()
    expect(find(list, 'bedroom 3')[0].title).toBe('Bedroom 3')
    expect(find(list, 'bed 3')[0].title).toBe('Bedroom 3')
    expect(find(list, 'bed-003')[0].code).toBe('B01-BED-003')
  })

  it('is found by what else people call it, and is under furniture unless it plugs in', () => {
    const { p, list } = job()
    const chair = list.find((f) => f.code === 'B01-OCH-001')!
    expect([chair.group, chair.sub, chair.kind]).toEqual(['furniture', '', 'furniture'])
    expect(list.find((f) => f.code === 'B01-APP-001')!.group).toBe('assets')
    expect(find(list, 'television', { limit: 999 }).filter((f) => f.group === 'assets')).toHaveLength(35)
    // one that has been given a name of its own says what it is as well
    p.assets[0].name = 'Sam’s'
    expect(buildIndex({ ...p }).find((f) => f.code === 'B01-OCH-001')).toMatchObject({ title: 'Sam’s', sub: 'Office chair' })
    expect(tally(list, 'furniture').furniture).toBe(17)
  })
})
