import { describe, expect, it } from 'vitest'
import { clientNamed, clientsOf, findClients, isAllThere, noParty, pickClient, stillSay, underName, whoWhere, withPeople } from './party'
import type { Party, ProjectMeta } from './types'

const PAT: Party = { name: 'Pat Lowe', address: '8 Orchard Road\nWestbury', postcode: 'BA13 4XX', phone: '01632 960001', email: 'pat@example.com' }
const job = (id: string, client: Partial<Party>, updated = '2026-03-01', more: Partial<ProjectMeta> = {}): ProjectMeta => {
  const c = { ...noParty(), ...client }
  return { id, name: `Job ${id}`, ref: '', siteAddress: '', clientName: c.name, client: c, updated, counts: { buildings: 1, circuits: 0, points: 0, certificates: 0 }, ...more }
}

describe('the people there is work for', () => {
  it('has each once, whoever was worked for last first, however the name was typed', () => {
    const list = clientsOf([job('a', { name: 'Sam Reed' }, '2026-01-01'), job('b', PAT, '2026-02-01'), job('c', { name: ' pat  lowe' }, '2026-03-01')])
    expect(list.map((c) => [c.name, c.jobs.map((m) => m.id)])).toEqual([
      ['pat  lowe', ['c', 'b']],
      ['Sam Reed', ['a']],
    ])
  })
  it('fills what their last job does not say from the one before, and an address only as a whole', () => {
    const [c] = clientsOf([job('new', { name: 'Pat Lowe', postcode: 'LS1 4AB' }, '2026-03-01'), job('old', PAT, '2026-01-01')])
    expect(c).toMatchObject({ phone: PAT.phone, email: PAT.email, address: '', postcode: 'LS1 4AB' })
  })
  it('leaves out copies from others and jobs of another company', () => {
    expect(clientsOf([job('a', PAT, '2026-01-01', { sharedBy: 'Carter Electrical' }), job('b', PAT, '2026-01-01', { from: { firm: 'f', id: 'x', name: 'Other' } })])).toEqual([])
  })
  it('still knows a name from a line written before the details were kept on it', () => {
    const m = { ...job('a', PAT), client: undefined }
    expect(clientsOf([m])).toMatchObject([{ name: 'Pat Lowe', phone: '' }])
  })
  it('adds people from the account who have no job yet, once', () => {
    const list = withPeople(clientsOf([job('a', PAT)]), [
      { name: 'Pat', email: 'PAT@example.com' },
      { name: 'Jo Hill', email: 'jo@example.com', phone: ' 07700 900 123 ' },
      { name: 'pat lowe', email: 'other@example.com' },
    ])
    expect(list.map((c) => c.name)).toEqual(['Pat Lowe', 'Jo Hill'])
    // with the number they signed up with, so that they can be sent something by text or WhatsApp
    expect(list[1].phone).toBe('07700 900 123')
  })
})

describe('who a job is for and where it is', () => {
  const at = (name: string, more: Partial<ProjectMeta> = {}) => ({ name, clientName: 'Pat Lowe', siteAddress: '17 Station Parade, Flat 3\nWestbury', postcode: 'BA13 4XX', ...more })
  it('says both, and the rest of the address for somebody who has to find it', () => {
    expect(whoWhere(at('Rewire'))).toBe('Pat Lowe · 17 Station Parade, Flat 3')
    expect(whoWhere(at('Rewire'), true)).toBe('Pat Lowe · 17 Station Parade, Flat 3, Westbury, BA13 4XX')
  })
  it('leaves out what the name of the job says already', () => {
    expect(whoWhere(at('17 Station Parade, Flat 3: EICR'))).toBe('Pat Lowe')
    expect(whoWhere(at('17 station parade'))).toBe('Pat Lowe · Flat 3')
    expect(whoWhere(at('17 Station Parade, Flat 3: EICR'), true)).toBe('Pat Lowe · Westbury, BA13 4XX')
    expect(whoWhere(at('Pat Lowe'))).toBe('17 Station Parade, Flat 3')
    // only whole words of it: this is another house
    expect(whoWhere(at('Rewire, 117 Station Parade', { siteAddress: '17 Station Parade' }))).toBe('Pat Lowe · 17 Station Parade')
  })
  it('says there is neither only where there is neither', () => {
    expect(underName(at('Rewire', { clientName: '', siteAddress: '' }))).toBe('No client or address yet')
    expect(underName(at('17 Station Parade', { clientName: '', siteAddress: '17 Station Parade' }))).toBe('')
  })
})

describe('finding one as it is typed', () => {
  const list = clientsOf([job('a', { name: 'Jo Patterson' }, '2026-05-01'), job('b', PAT, '2026-02-01'), job('c', { name: 'Sam Reed', phone: '01632 960044' }, '2026-01-01')])
  it('puts a name that starts with it first', () => expect(findClients(list, 'pat').map((c) => c.name)).toEqual(['Pat Lowe', 'Jo Patterson']))
  it('looks at the phone, the email and the address too', () => {
    expect(findClients(list, '960044').map((c) => c.name)).toEqual(['Sam Reed'])
    expect(findClients(list, 'orchard').map((c) => c.name)).toEqual(['Pat Lowe'])
  })
  it('offers the last few with nothing typed', () => expect(findClients(list, '', 2).map((c) => c.name)).toEqual(['Jo Patterson', 'Pat Lowe']))
  it('finds one by the whole name', () => {
    expect(clientNamed(list, 'PAT LOWE ')?.phone).toBe(PAT.phone)
    expect(clientNamed(list, ' ')).toBeUndefined()
  })
})

describe('picking one', () => {
  const list = clientsOf([job('a', PAT), job('b', { name: 'Sam Reed' })])
  it('fills the boxes in', () => {
    const v = pickClient({ ...noParty(), name: 'pat' }, PAT, list)
    expect(v).toEqual(PAT)
    expect(isAllThere(v, PAT)).toBe(true)
    expect(isAllThere({ ...noParty(), name: 'Pat Lowe' }, PAT)).toBe(false)
  })
  it('keeps what was typed where nothing is known, but not what belongs to another client', () => {
    const sam = clientNamed(list, 'Sam Reed')!
    expect(pickClient({ ...noParty(), name: 'sam', phone: '01632 960099' }, sam, list).phone).toBe('01632 960099')
    expect(pickClient(PAT, sam, list)).toMatchObject({ name: 'Sam Reed', phone: '', email: '', address: '', postcode: '' })
  })
})

describe('their other jobs, when one is put right', () => {
  const index = [job('here', PAT), job('a', PAT), job('b', { ...PAT, phone: '' }), job('c', { name: 'Sam Reed', phone: '1' })]
  it('finds the ones that say something else', () => {
    const now = { ...PAT, phone: '01632 960777' }
    expect(stillSay(index, 'here', PAT, now)).toMatchObject({ jobs: [{ id: 'a' }, { id: 'b' }], boxes: ['phone'] })
  })
  it('says nothing when nothing was changed, or a box was only emptied', () => {
    expect(stillSay(index, 'here', PAT, PAT).jobs).toEqual([])
    expect(stillSay(index, 'here', PAT, { ...PAT, phone: '' }).jobs).toEqual([])
  })
  it('follows a name that is put right, but not a job that is given to somebody else', () => {
    expect(stillSay(index, 'here', PAT, { ...PAT, name: 'Pat Lowes' })).toMatchObject({ jobs: [{ id: 'a' }, { id: 'b' }], boxes: ['name'] })
    expect(stillSay(index, 'here', PAT, { ...PAT, name: 'Lee Shaw', phone: '5' }).jobs).toEqual([])
    expect(stillSay(index, 'here', PAT, { ...PAT, name: 'Sam Reed' }).jobs).toEqual([])
  })
})
