import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { addNote } from './notes'
import { FIND_GROUPS, buildIndex, find, tally, terms } from './search'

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
