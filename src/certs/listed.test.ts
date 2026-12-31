import { beforeEach, describe, expect, it } from 'vitest'
import { defaultSettings, useStore } from '../model/store'
import { useListed } from '../model/testerlist'
import { newProject } from '../model/ops'
import type { Certificate } from '../model/types'
import { checkCertificate } from './check'
import { FORM } from './forms'
import { dayTested, ranOut } from './listed'
import { testersKnown, testersToPick } from './testers'

const mft = { name: 'Multifunction tester', ident: 'MT-0533', until: '2027-07-05' }
const loop = { name: 'Loop tester', ident: 'LT 9', until: '2026-12-20' }
const pat = { name: 'PAT tester', ident: 'PT-77', until: '2026-12-20' }
const other = { name: 'Clamp meter', ident: 'CM-12' }

describe('the testers on the company’s list of equipment', () => {
  beforeEach(() => {
    useStore.setState({ settings: defaultSettings() })
    useListed.setState({ list: [mft, loop, pat, other] })
  })

  it('are offered after the ones written down here, and none of them twice, however its number is spaced', () => {
    const s = defaultSettings()
    s.instruments.mft = 'Seacroft 250, no. MT 0533'
    expect(testersKnown(s)).toEqual(['Seacroft 250, no. MT 0533', 'LT 9', 'PT-77', 'CM-12'])
    useListed.setState({ list: [] })
    expect(testersKnown(s)).toEqual(['Seacroft 250, no. MT 0533'])
  })
  it('are offered for what they test, where their name says what that is', () => {
    const s = defaultSettings()
    expect(testersToPick(s)).toEqual(['MT-0533', 'LT 9', 'CM-12'])
    expect(testersToPick(s, '', true)).toEqual(['PT-77', 'CM-12'])
    useListed.setState({ list: [{ name: 'Appliance tester', ident: 'AT-1' }, { name: 'Patch lead tester', ident: 'PL-1' }] })
    expect(testersToPick(s)).toEqual(['PL-1'])
  })
  it('are said to be out of calibration where it was due before the day of the test, and not on the day', () => {
    const on = (data: Record<string, unknown>, day: string) => ranOut(data, day).map(({ t, box }) => [t.ident, box])
    expect(on({ instMft: 'MT0533', instLoop: 'LT9' }, '2026-12-29')).toEqual([['LT 9', 'instLoop']])
    expect(on({ instMft: 'MT0533', instLoop: 'LT9' }, '2026-12-20')).toEqual([])
    expect(on({ instMft: 'mt-0533' }, '2027-07-06')).toEqual([['MT-0533', 'instMft']])
    // one that does everything is said once, and any other box that names an instrument counts as well
    expect(on({ instMft: 'LT 9', instContinuity: 'LT 9', instLoop: 'LT 9' }, '2026-12-29')).toEqual([['LT 9', 'instMft']])
    expect(on({ instVoltage: 'Voltage indicator LT 9' }, '2026-12-29')).toEqual([['LT 9', 'instVoltage']])
  })
  it('go by the day that it was tested, whenever it is written up', () => {
    const late = '2027-01-05'
    expect(dayTested({ 'tbl:items': [{ tag: 'A1', date: '2026-12-10' }], inspDateTo: '2026-12-22' }, late)).toBe('2026-12-10')
    expect(dayTested({ inspDateFrom: '2026-12-08', inspDateTo: '2026-12-09' }, late)).toBe('2026-12-09')
    expect(dayTested({ visitDate: '2026-12-10' }, late)).toBe('2026-12-10')
    expect(dayTested({}, late)).toBe(late)
  })
  it('say nothing of a tester that is on no list, or that has no date', () => {
    expect(ranOut({ instMft: 'MT 777' }, '2030-01-01')).toEqual([])
    expect(ranOut({ instMft: 'CM-12' }, '2030-01-01')).toEqual([])
  })
  it('are in what looks wrong on the certificate, at the box that names it, and can be said to be fine', () => {
    const p = newProject('A job')
    const c: Certificate = { id: 'c1', formId: 'eicr', number: 'EICR-0001', status: 'draft', created: '2026-12-29T09:00:00Z', updated: '2026-12-29T09:00:00Z', data: { inspDateFrom: '2026-12-29', instMft: 'MT-0533', instLoop: 'LT 9' } }
    p.certificates = [c]
    const said = checkCertificate(FORM.eicr, c, p, '2026-12-29').filter((x) => x.code === 'calibration')
    expect(said.map((x) => [x.level, x.field, x.text, x.can])).toEqual([['warn', 'instLoop', 'The calibration of LT 9 was due on 20 December 2026, before the day of the test.', true]])
  })
})
