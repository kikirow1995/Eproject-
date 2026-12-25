import { describe, expect, it } from 'vitest'
import { bySide, findJobs, hasWords, inOrder, isListed, isShown, jobHeading, monthOf, underHeadings, whenOf } from './arrange'
import { archiveJobs, fileJobs, filingOf, makeFolder, pinJobs } from './filing'
import type { Filing, ProjectMeta } from './types'

const job = (id: string, more: Partial<ProjectMeta> = {}): ProjectMeta => ({ id, name: id, ref: '', updated: '2026-12-01T10:00:00.000Z', created: '2026-11-01T10:00:00.000Z', siteAddress: '', clientName: '', counts: { buildings: 1, circuits: 0, points: 0, certificates: 0 }, ...more }) as ProjectMeta
const NONE: Filing = { folders: {}, jobs: {} }
const names = (rows: readonly ProjectMeta[]) => rows.map((m) => m.name)

describe('headings', () => {
  it('counts a name typed two ways as one, and keeps the first way it was typed', () => {
    const g = underHeadings(['Mrs Patel', 'Zed', 'mrs  patel ', 'Adams'], (x) => ({ label: x }))
    expect(g.map((x) => [x.label, x.rows.length])).toEqual([
      ['Adams', 1],
      ['Mrs Patel', 2],
      ['Zed', 1],
    ])
  })

  it('keeps two things apart that only share a name', () => {
    const g = underHeadings([job('1', { name: 'Flat 2' }), job('2', { name: 'Flat 2' })], (m) => ({ label: m.name, key: m.id }))
    expect(g.map((x) => x.label)).toEqual(['Flat 2', 'Flat 2'])
  })

  it('goes back from today through the week, and then by the month', () => {
    const now = new Date(2026, 11, 24, 9)
    const day = (d: string) => whenOf(d, now).label
    expect(['2026-12-24', '2026-12-23', '2026-12-18', '2026-12-17', '2025-12-24', undefined].map((d) => day(d as string))).toEqual(['Today', 'Yesterday', 'In the last week', 'December 2026', 'December 2025', 'No date'])
    const order = underHeadings(['2025-01-05', '2026-12-24', '2026-11-30', '2026-12-23', ''], (d) => whenOf(d, now)).map((g) => g.label)
    expect(order).toEqual(['Today', 'Yesterday', 'November 2026', 'January 2025', 'No date'])
  })

  it('puts what is still to come soonest first', () => {
    const g = underHeadings(['2031-05-01', '2027-01-09', '', '2027-01-20'], (d) => monthOf(d, true, 'Nothing due'))
    expect(g.map((x) => [x.label, x.rows.length])).toEqual([
      ['January 2027', 2],
      ['May 2031', 1],
      ['Nothing due', 1],
    ])
  })
})

describe('looking for a job', () => {
  const s: { filing?: Filing } = {}
  const land = makeFolder(s, 'Landlords')
  fileJobs(s, ['b'], land)
  archiveJobs(s, ['c'], true)
  const f = filingOf(s)
  const rows = [
    job('a', { name: 'Rewire', clientName: 'Mrs Patel', siteAddress: '22 High Street\nBarnsley', postcode: 'S70 2AB' }),
    job('b', { name: 'EICR', status: 'booked', papers: [{ id: 'q', no: 'Q-0007', title: 'Extra sockets' }] as unknown as ProjectMeta['papers'] }),
    job('c', { name: 'Old one' }),
  ]

  it('goes by any of what is known about it, in any order', () => {
    const find = (t: string) => findJobs(rows, t, f).map((m) => m.id)
    expect(find('patel street')).toEqual(['a'])
    expect(find('S702AB')).toEqual(['a'])
    expect(find('s70 2ab')).toEqual(['a'])
    expect(find('landlords booked')).toEqual(['b'])
    expect(find('q-0007')).toEqual(['b'])
    expect(find('archive')).toEqual(['c'])
    expect(find('  ')).toEqual(['a', 'b', 'c'])
    expect(find('patel nobody')).toEqual([])
  })

  it('knows a word wherever it is', () => expect([hasWords('HIGH pat', 'Mrs Patel, 22 High Street'), hasWords('x', 'abc')]).toEqual([true, false]))
})

describe('the order of a list', () => {
  const s: { filing?: Filing } = {}
  pinJobs(s, ['3'], true)
  const rows = [
    job('1', { name: 'Unit 10', clientName: 'Zed', updated: '2026-12-03', created: '2026-01-01' }),
    job('2', { name: 'unit 9', clientName: '', updated: '2026-12-04', created: '2026-03-01' }),
    job('3', { name: 'Unit 11', clientName: 'adams', updated: '2026-12-01', created: '2026-02-01' }),
  ]
  it('is by name, customer or date, with the pinned ones first', () => {
    const f = filingOf(s)
    expect(names(inOrder(rows, 'worked', f))).toEqual(['Unit 11', 'unit 9', 'Unit 10'])
    expect(names(inOrder(rows, 'worked', NONE))).toEqual(['unit 9', 'Unit 10', 'Unit 11'])
    expect(names(inOrder(rows, 'name', NONE))).toEqual(['unit 9', 'Unit 10', 'Unit 11'])
    expect(names(inOrder(rows, 'client', NONE))).toEqual(['Unit 11', 'Unit 10', 'unit 9'])
    expect(names(inOrder(rows, 'new', NONE))).toEqual(['unit 9', 'Unit 11', 'Unit 10'])
    expect(names(inOrder(rows, 'old', NONE))).toEqual(['Unit 10', 'Unit 11', 'unit 9'])
  })
})

describe('which to show', () => {
  it('lists and counts the same jobs everywhere', () => {
    const kept = { filing: { folders: {}, jobs: {} } }
    const shelf = makeFolder(kept as never, 'Flats')
    fileJobs(kept as never, ['filed quote'], shelf)
    archiveJobs(kept as never, ['put away', 'quote put away'], true)
    const quote = { only: 'paper' as const }
    const all = [job('drawn'), job('put away'), job('quote', quote), job('filed quote', quote), job('quote put away', quote), job('quote with a certificate', { ...quote, counts: { buildings: 0, circuits: 0, points: 0, certificates: 1 } as ProjectMeta['counts'] }), job('theirs', { from: { firm: 'f', id: 'p', name: 'Another firm' } })]
    expect(names(all.filter((m) => isListed(m, filingOf(kept as never))))).toEqual(['drawn', 'filed quote', 'quote with a certificate'])
  })

  it('goes by stage, what is late, and what somebody else shared', () => {
    const today = '2026-12-24'
    const late = job('1', { dues: ['2026-12-01'], status: 'on' })
    const theirs = job('2', { sharedBy: 'Another firm', status: 'on', dues: ['2026-12-01'] })
    expect([isShown(late, 'late', NONE, today), isShown(theirs, 'late', NONE, today)]).toEqual([true, false])
    expect([isShown(late, 'on', NONE, today), isShown(theirs, 'on', NONE, today), isShown(theirs, 'shared', NONE, today)]).toEqual([true, false, true])
  })
  it('has the stages in the order a job goes through them', () => {
    const g = underHeadings([job('1'), job('2', { status: 'paid' }), job('3', { status: 'quoted' })], (m) => jobHeading(m, 'status'))
    expect(g.map((x) => x.label)).toEqual(['Quoted', 'Paid', 'Not set'])
  })
})

describe('builds and certificates', () => {
  const eicr = { id: 'c', formId: 'eicr', no: 'EICR-0013', status: 'issued', updated: '2026-12-01' } as NonNullable<ProjectMeta['certs']>[number]
  const rows = [job('Flat 2', { only: 'certs', certs: [eicr] }), job('Rewire', { certs: [eicr] }), job('A quote', { only: 'paper' }), job('Garage')]

  it('are put apart, each in the order it came, with nothing for a side that has none', () => {
    expect(bySide(rows).map((x) => [x.side, names(x.rows)])).toEqual([
      ['build', ['Rewire', 'Garage']],
      ['certs', ['Flat 2']],
      ['paper', ['A quote']],
    ])
    expect(bySide(rows.slice(3)).map((x) => x.side)).toEqual(['build'])
  })

  it('go under a heading for what they are', () => {
    const heads = underHeadings(rows, (m) => jobHeading(m, 'kind')).map((g) => g.label)
    expect(new Set(heads).size).toBe(heads.length)
    expect(jobHeading(rows[0], 'kind').label).not.toBe(jobHeading(rows[1], 'kind').label)
  })

  it('are found by the kind of certificate and by its number', () => {
    expect(names(findJobs(rows, 'eicr-0013', NONE))).toEqual(['Flat 2', 'Rewire'])
    expect(names(findJobs(rows, 'condition report', NONE)).length + names(findJobs(rows, 'eicr', NONE)).length).toBeGreaterThan(1)
  })
})
