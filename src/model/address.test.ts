import { describe, expect, it } from 'vitest'
import { newCertificate } from '../certs/autofill'
import { jobSays } from '../certs/gives'
import { addressLines, hasCode, inLines, inOneLine, isOnlyWhere, isSamePlace, neatCode, sameAddress, settleAddresses, splitAddress } from './address'
import { newProject } from './ops'
import { defaultSettings, migrate } from './store'
import type { Project } from './types'

const HOME = '14 Orchard Road, Westbury, BA13 4XX'

describe('an address and its postcode', () => {
  it('has the postcode once, wherever it was typed and however often', () => {
    for (const [address, postcode] of [
      ['14 Orchard Road, Westbury', 'BA13 4XX'],
      ['14 Orchard Road, Westbury, BA13 4XX', 'BA13 4XX'],
      ['14 Orchard Road, Westbury BA13 4XX', 'ba134xx'],
      ['14 Orchard Road,\nWestbury,\nBA134XX', ' BA13 4XX '],
      ['14 Orchard Road\nWestbury\nBA13 4XX\nba13 4xx.', 'BA13 4XX'],
      ['14 Orchard Road, Westbury, ba13 4xx', ''],
      ['14 Orchard Road, Westbury, BA13 4XX, BA13 4XX', ''],
    ])
      expect(inOneLine(address, postcode), `${address} + ${postcode}`).toBe(HOME)
  })
  it('does not put it on the end again where something comes after it', () => {
    expect(inOneLine('14 Orchard Road, Westbury, BA13 4XX, Wiltshire', 'BA13 4XX')).toBe('14 Orchard Road, Westbury, BA13 4XX, Wiltshire')
    expect(inOneLine('14 Orchard Road\nBA134XX\nUnited Kingdom', 'BA13 4XX')).toBe('14 Orchard Road, BA134XX, United Kingdom')
  })
  it('leaves out nothing that is only like one', () => {
    // two different ones are both somebody's to put right
    expect(inOneLine('22 High Street, BA14 8AA', 'BA13 4XX')).toBe('22 High Street, BA14 8AA, BA13 4XX')
    // a town in the box for the postcode, and a road called after it
    expect(inOneLine('14 Westbury Road', 'Westbury')).toBe('14 Westbury Road, Westbury')
    expect(inOneLine('Flat 1', '1')).toBe('Flat, 1')
    expect(inOneLine('Unit XBA13 4XX', 'BA13 4XX')).toBe('Unit XBA13 4XX, BA13 4XX')
    expect(inOneLine('5 Main Street, Dublin, D02 X285', 'D02 X285')).toBe('5 Main Street, Dublin, D02 X285')
  })
  it('copes with nothing, and with nothing much', () => {
    expect(inOneLine()).toBe('')
    expect(inOneLine('', 'BA13 4XX')).toBe('BA13 4XX')
    expect(inOneLine('BA13 4XX', 'BA13 4XX')).toBe('BA13 4XX')
    expect(inOneLine('BA13 4XX')).toBe('BA13 4XX')
    expect(inOneLine(' ,\n , ', ' ')).toBe('')
    expect(inOneLine('!!!', '-')).toBe('!!!, -')
  })
  it('keeps the lines as they were typed, unless it would be there twice', () => {
    expect(inLines('14 Orchard Road,\nWestbury', 'ba13 4xx')).toBe('14 Orchard Road,\nWestbury\nba13 4xx')
    expect(inLines('14 Orchard Road,\nWestbury BA13 4XX', 'BA13 4XX')).toBe('14 Orchard Road\nWestbury\nBA13 4XX')
    expect(inLines(HOME)).toBe(HOME)
  })
  it('does not say the name again that it is printed under', () => {
    expect(addressLines('Pat Lowe\n14 Orchard Road', 'BA13 4XX', 'PAT LOWE')).toEqual(['14 Orchard Road', 'BA13 4XX'])
    expect(addressLines('The Old Forge', '', 'The Old Forge')).toEqual(['The Old Forge'])
  })
  it('is told from it', () => {
    expect(splitAddress(HOME, 'BA13 4XX')).toEqual({ address: '14 Orchard Road, Westbury', postcode: 'BA13 4XX' })
    expect(splitAddress('14 Orchard Road\nWestbury\nBA13 4XX\nBA13 4XX')).toEqual({ address: '14 Orchard Road\nWestbury', postcode: 'BA13 4XX' })
    expect(splitAddress('BA13 4XX')).toEqual({ address: 'BA13 4XX', postcode: '' })
    expect([neatCode(' ls14ab'), neatCode('D02 X285')]).toEqual(['LS1 4AB', 'D02 X285'])
    expect([hasCode('EV charger, BA13 4XX', 'ba134xx'), hasCode('EV charger', 'BA13 4XX')]).toEqual([true, false])
  })
})

describe('two addresses', () => {
  const both = { address: HOME, postcode: 'BA13 4XX' }
  it('are the same however each was typed', () => {
    const own = { address: '14 orchard road\nWestbury', postcode: 'BA134XX' }
    expect([sameAddress(both, own), isSamePlace(both, own)]).toEqual([true, true])
  })
  it('are the same place where only one has its postcode yet, and do not say the same', () => {
    const none = { address: '14 Orchard Road, Westbury', postcode: '' }
    expect([sameAddress(both, none), isSamePlace(both, none)]).toEqual([false, true])
  })
  it('are two places where the road or the postcode is another', () => {
    expect(isSamePlace(both, { address: '14 Orchard Road, Westbury', postcode: 'BA13 4XY' })).toBe(false)
    expect(isSamePlace(both, { address: '15 Orchard Road, Westbury', postcode: 'BA13 4XX' })).toBe(false)
    expect(isSamePlace(both, {})).toBe(false)
    expect(isSamePlace({ postcode: 'BA13 4XX' }, {})).toBe(false)
  })
})

it('knows a name that says nothing but where it is', () => {
  for (const name of ['14 Orchard Road', '14 orchard road, Westbury', HOME, '14 Orchard Road BA134XX', '']) expect(isOnlyWhere(name, HOME), name).toBe(true)
  for (const name of ['New consumer unit', '14 Orchard Road: EV charger', '4 Orchard Road', 'Westbury', 'Pat Lowe']) expect(isOnlyWhere(name, HOME), name).toBe(false)
  expect(isOnlyWhere('Garage', '')).toBe(false)
})

describe('a job from before', () => {
  const job = (more: Partial<Project>): Project => {
    const p = newProject('Job')
    p.client = { ...p.client, name: 'Pat Lowe', address: '14 Orchard Road, Westbury', postcode: 'BA13 4XX' }
    return Object.assign(p, more)
  }
  it('has the postcode that was typed with the address of the work, and not the one left there from the client', () => {
    const p = migrate(job({ siteAddress: '22 High Street, Trowbridge, BA14 8AA', sitePostcode: 'BA13 4XX' }))
    expect([p.siteAddress, p.sitePostcode]).toEqual(['22 High Street, Trowbridge', 'BA14 8AA'])
    expect([p.client.address, p.client.postcode]).toEqual(['14 Orchard Road, Westbury', 'BA13 4XX'])
  })
  it('is otherwise left just as it was typed', () => {
    for (const [siteAddress, sitePostcode] of [
      [HOME, 'BA13 4XX'],
      ['22 High Street, BA14 8AA', 'BA14 8AB'],
      ['22 High Street, BA14 8AA', ''],
      ['', ''],
    ]) {
      const p = migrate(job({ siteAddress, sitePostcode }))
      expect([p.siteAddress, p.sitePostcode]).toEqual([siteAddress, sitePostcode])
    }
  })
  it('has the postcode once on what is still being written, and what was issued as it went out', () => {
    const twice = `${HOME}\nBA13 4XX`
    const p = job({ siteAddress: HOME, sitePostcode: 'BA13 4XX' })
    const c = { ...newCertificate('eicr', p, defaultSettings()), data: { siteAddress: twice, clientAddress: twice, extent: 'All of it' } }
    p.certificates = [c, { ...c, id: 'out', status: 'issued' as const }, { ...c, id: 'rev', rev: 1 }].map((x) => structuredClone(x))
    settleAddresses(p)
    const once = '14 Orchard Road, Westbury\nBA13 4XX'
    expect(p.certificates.map((x) => [x.data.siteAddress, x.data.clientAddress])).toEqual([[once, once], [twice, twice], [twice, twice]])
    // and that is what the job says for it now
    expect(jobSays(p).siteAddress).toBe(once)
  })
  it('takes the ones still being written with it', () => {
    const p = job({ siteAddress: '22 High Street, Trowbridge, BA14 8AA', sitePostcode: 'BA13 4XX' })
    const c = newCertificate('eicr', p, defaultSettings())
    c.data.siteAddress = '22 High Street, Trowbridge, BA14 8AA\nBA13 4XX'
    p.certificates = [c]
    settleAddresses(p)
    expect(p.certificates[0].data.siteAddress).toBe('22 High Street, Trowbridge\nBA14 8AA')
  })
})
