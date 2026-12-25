import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import type { Certificate, Settings } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate, type CheckRow } from './check'
import { FORM } from './forms'
import { nameAndNo } from './names'
import { gist, isFinished, nextOf, whereNow } from './parts'
import { allItems, boards, chkKey, sigKey, type SectionDef } from './schema'

const settings: Settings = {
  company: { name: 'Carter Electrical', address: '1 The Yard', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '12345', logo: '' },
  engineers: [{ id: 'e1', name: 'Alex Carter', position: 'Electrician', signature: '' }],
  instruments: { mft: 'Tester A 100', continuity: 'Tester A 100', insulation: 'Tester A 100', loop: 'Tester A 100', rcd: 'Tester A 100', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
}
const p = buildDemo()
const form = FORM.eicr
const start = (): Certificate => newCertificate('eicr', p, settings)
const part = (id: string): SectionDef => form.sections.find((s) => s.id === id)!
const check = (c: Certificate) => checkCertificate(form, c, p, '2026-03-05', settings.company)

describe('which parts of a certificate are finished', () => {
  it('is one with everything filled in, whatever may be left empty on purpose', () => {
    const c = start()
    c.data.clientPhone = ''
    c.data.clientEmail = ''
    expect(isFinished(part('client'), c.data, check(c))).toBe(true)
    c.data.clientName = ''
    expect(isFinished(part('client'), c.data, check(c))).toBe(false)
  })

  it('is not one with a question nobody has answered, though the check would let it go', () => {
    const c = start()
    expect(check(c).some((r) => r.section === 'instruments')).toBe(false)
    // the tester for electrodes is not filled in
    expect(isFinished(part('instruments'), c.data, check(c))).toBe(false)
    c.data.instElectrode = 'N/A'
    expect(isFinished(part('instruments'), c.data, check(c))).toBe(true)
  })

  it('is not one the check has something to say about, though every box is filled in', () => {
    const c = start()
    Object.assign(c.data, { reason: 'For the landlord', inspDateFrom: '2026-03-05', inspDateTo: '2026-03-03' })
    expect(isFinished(part('reason'), c.data, check(c))).toBe(false)
    c.data.inspDateTo = '2026-03-05'
    expect(isFinished(part('reason'), c.data, check(c))).toBe(true)
  })

  it('is never what is added to as the work goes on', () => {
    const c = start()
    expect(isFinished(part('obs'), c.data, [])).toBe(false)
    expect(isFinished(FORM.pat.sections.find((s) => s.id === 'items')!, { 'tbl:items': [{ tag: 'A1' }] }, [])).toBe(false)
  })

  it('does not wait for the job, where that has moved on', () => {
    const c = start()
    const insp = part('insp')
    for (const i of allItems(insp as Extract<SectionDef, { kind: 'checklist' }>, c.data)) if (!i.head) c.data[chkKey('insp', i.no)] ||= '✓'
    expect(isFinished(insp, c.data, [{ level: 'warn', text: 'The job has changed', section: 'insp', pull: true }])).toBe(true)
  })
})

describe('what is in a part, in a few words', () => {
  it('gives the first things filled in, each on one line and once', () => {
    const data = { clientName: 'Pat Lowe', clientPhone: '', clientEmail: 'pat@example.com', clientAddress: '8 Orchard Road,\nWestbury' }
    expect(gist(part('client'), data)).toBe('Pat Lowe · pat@example.com · 8 Orchard Road, Westbury')
    expect(gist(part('instruments'), start().data)).toBe('Tester A 100')
  })

  it('gives figures with their units, and leaves out a yes or no that means nothing alone', () => {
    expect(gist(part('supply'), { earthing: 'TN-C-S', acdc: 'AC', ze: '0.24', polaritySupply: 'Yes' })).toBe('TN-C-S · 0.24 Ω')
    expect(gist(part('recommendations'), { nextInspectionDate: '2031-03-05' })).toBe('5 March 2031')
  })

  it('counts what is in a list', () => {
    const c = start()
    const list = boards(c.data)
    expect(gist(part('boards'), c.data)).toBe(`${list.length} board${list.length === 1 ? '' : 's'} · ${list.reduce((n, b) => n + b.circuits.length, 0)} circuits`)
    expect(gist(part('boards'), {})).toBe('Nothing on it yet')
    expect(gist(part('obs'), { obs: [{ code: 'C2', text: 'x', where: '', item: '' }] })).toBe('1 observation')
    expect(gist(part('insp'), { [chkKey('insp', '1.1')]: 'C2', [chkKey('insp', '1.2')]: '✓' })).toMatch(/^2 of \d+ items done · 1 coded$/)
  })

  it('says who has signed, and who has only been named', () => {
    const d: Record<string, unknown> = { [sigKey('inspector', 'name')]: 'Alex Carter' }
    expect(gist(part('sign'), {})).toBe('Not signed yet')
    expect(gist(part('sign'), d)).toBe('Alex Carter, not signed yet')
    d[sigKey('inspector', 'signature')] = 'data:image/png;base64,x'
    expect(gist(part('sign'), d)).toBe('Signed by Alex Carter')
  })
})

describe('going through what the check found', () => {
  const row = (text: string, section: string, field?: string): CheckRow => ({ level: 'warn', text, section, field })
  const list = [row('Ze is empty.', 'supply', 'ze'), row('DB1, circuit 1 Sockets: no Zs.', 'boards', 'b0:r0:zs'), row('DB1, circuit 2 Sockets: no Zs.', 'boards', 'b0:r1:zs'), row('Inspection schedule: 12 items have no outcome.', 'insp', 'chk:insp:1.1')]

  it('goes on to the next, and from the last to the first', () => {
    expect(nextOf(list, { row: list[0], i: 0 })).toEqual({ row: list[1], i: 1 })
    expect(nextOf(list, { row: list[3], i: 3 })).toEqual({ row: list[0], i: 0 })
  })

  it('knows the same point when part of it has been put right', () => {
    const now = [list[0], row('DB1, circuit 1 Sockets: no polarity.', 'boards', 'b0:r0:pol'), list[2], row('Inspection schedule: 3 items have no outcome.', 'insp', 'chk:insp:6.4')]
    expect(whereNow(now, { row: list[1], i: 1 })).toBe(1)
    expect(whereNow(now, { row: list[3], i: 3 })).toBe(3)
  })

  it('says when one has been put right, and does not take another circuit for it', () => {
    const left = [list[0], list[2], list[3]]
    expect(whereNow(left, { row: list[1], i: 1 })).toBe(-1)
    expect(nextOf(left, { row: list[1], i: 1 })).toEqual({ row: list[2], i: 1 })
  })

  it('starts again at the top where the last one was put right, and stops when there are no more', () => {
    expect(nextOf(list.slice(0, 3), { row: list[3], i: 3 })).toEqual({ row: list[0], i: 0 })
    expect(nextOf([], { row: list[3], i: 3 })).toBeUndefined()
  })
})

describe('what a certificate is called', () => {
  it('says what it is once', () => {
    expect(nameAndNo({ formId: 'eicr', number: 'EICR-0001' })).toBe('EICR-0001')
    expect(nameAndNo({ formId: 'meiwc', number: 'MW-0004', rev: 1 })).toBe('Minor Works MW-0004 Rev A')
    expect(nameAndNo({ formId: 'pat', number: '' })).toBe('PAT register')
  })
})
