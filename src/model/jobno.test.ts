import { expect, it } from 'vitest'
import { alsoBy, hereAs, jobNo, nextHere, tidyNumber, withoutOne } from './jobno'
import { bothChanged, tookIn } from './settle'
import { defaultSettings } from './store'
import type { ProjectMeta } from './types'

const on = (id: string, ref: string, more: Partial<ProjectMeta> = {}): ProjectMeta => ({ id, name: id, ref, siteAddress: '', clientName: '', updated: '2027-01-02', counts: { buildings: 1, circuits: 0, points: 0, certificates: 0 }, ...more })

it('numbers them on the device after the last that was given out, and after any that is on a build', () => {
  expect(nextHere([], undefined, 27)).toBe(1)
  expect(nextHere([on('a', 'J-27-0007'), on('b', 'j-27-12 '), on('c', 'J-26-0900'), on('d', 'CP-27-0099')], { year: 27, next: 9 }, 27)).toBe(13)
  expect(nextHere([on('a', 'J-27-0007')], { year: 27, next: 31 }, 27)).toBe(31)
  // they start again each year
  expect(nextHere([], { year: 26, next: 31 }, 27)).toBe(1)
  expect(hereAs(7, 27)).toBe('J-27-0007')
})

it('is for the builds of one’s own that have none, the first made first', () => {
  const list = [on('late', '', { created: '2026-12-02' }), on('has', 'J-1', {}), on('early', ' ', { created: '2026-11-01' }), on('theirs', '', { from: { firm: 'f', id: 'x', name: 'Them' } }), on('sent', '', { sharedBy: 'Them' }), on('example', '', { example: true })]
  expect(withoutOne(list).map((m) => m.id)).toEqual(['early', 'late'])
})

it('says which others go by the same number', () => {
  const list = [on('a', 'J-27-0001'), on('b', 'j-27-0001 '), on('c', '')]
  expect(alsoBy(list, 'J-27-0001', 'a')).toEqual(['b'])
  expect(alsoBy(list, '', 'a')).toEqual([])
  expect([tidyNumber('  CP  27 '), jobNo(' CP-27-0001 '), jobNo('')]).toEqual(['CP 27', 'Job number CP-27-0001', ''])
})

it('goes on from the later of two devices', () => {
  const s = defaultSettings()
  const [a, b] = [{ ...s, jobSeq: { year: 27, next: 4 } }, { ...s, jobSeq: { year: 27, next: 9 } }]
  expect(bothChanged(s, a, b).jobSeq).toEqual({ year: 27, next: 9 })
  expect(tookIn(a, { jobSeq: { year: 26, next: 50 } }).jobSeq).toEqual({ year: 27, next: 4 })
  expect(tookIn(s, b).jobSeq).toEqual({ year: 27, next: 9 })
  expect('jobSeq' in bothChanged(s, s, s)).toBe(false)
})
