import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import type { Certificate, Settings } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate, type CheckRow } from './check'
import { FORM } from './forms'
import { nameAndNo } from './names'
import { gist, isFinished, nextOf, offTogether, partsOff, stateOf, waitsFor, WANTED, whereNow } from './parts'
import { allItems, boards, chkKey, sigKey, tblKey, type FormDef, type SectionDef } from './schema'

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

  it('is not one that may be left empty, for as long as there is nothing in it', () => {
    const more: SectionDef = { kind: 'fields', id: 'more', title: 'Test instruments', fields: [{ id: 'instMft', label: 'Multifunction tester', type: 'text', quiet: true }, { id: 'instOther', label: 'Any other', type: 'text', quiet: true }] }
    expect(isFinished(more, {}, [])).toBe(false)
    expect(isFinished(more, { instMft: 'Tester A 100' }, [])).toBe(true)
    // nor one that only counts what is on a list, with nothing on that yet
    const count: SectionDef = { kind: 'fields', id: 'n', title: 'Summary', fields: [{ id: 'patTested', label: 'Items tested', type: 'text', auto: true }, { id: 'failed', label: 'Failed items', type: 'area', quiet: true }] }
    expect(isFinished(count, {}, [])).toBe(false)
    expect(isFinished(count, { 'tbl:items': [{ tag: 'A1', result: 'Pass' }] }, [])).toBe(true)
    const sign: SectionDef = { kind: 'signatures', id: 's', title: 'Received by', roles: [{ id: 'customer', label: 'Received by', optional: true }] }
    expect(isFinished(sign, {}, [])).toBe(false)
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
    expect(isFinished(insp, c.data, [{ level: 'warn', code: 'moved', key: 'q:1:job:moved', text: 'The job has changed', section: 'insp', pull: true }])).toBe(true)
  })
})

/** One with parts that come and go. */
const MADE: Pick<FormDef, 'sections'> = {
  sections: [
    { kind: 'fields', id: 'kind', title: 'What it is', fields: [{ id: 'workIs', label: 'The installation is', type: 'choice', many: true, options: ['New', 'An addition', 'An alteration'] }, { id: 'battery', label: 'Is there a battery?', type: 'choice', options: ['Yes', 'No'] }, { id: 'make', label: 'Make', type: 'text', when: 'battery=Yes' }, { id: 'panel', label: 'Panel', type: 'text' }] },
    { kind: 'fields', id: 'old', title: 'What was there', when: 'workIs=An addition|An alteration', fields: [{ id: 'age', label: 'Age', type: 'text' }, { id: 'state', label: 'State', type: 'text' }, { id: 'panel', label: 'Panel', type: 'text' }] },
    { kind: 'checklist', id: 'cells', title: 'Battery', when: 'battery', outcomes: ['✓', '✗'], items: [{ no: '1', text: 'Dry' }, { no: '2', text: 'Level' }] },
    { kind: 'checklist', id: 'took', title: 'Taken into account', pick: true, outcomes: ['✓'], items: [{ no: '1', text: 'Children' }, { no: '2', text: 'Pets' }] },
    { kind: 'table', id: 'strings', title: 'Strings', when: 'panel!=None', columns: [{ id: 'string', label: 'String' }, { id: 'voc', label: 'Voc' }] },
    { kind: 'table', id: 'points', title: 'Points', fixed: true, starts: [{ at: 'Origin', v: '' }, { at: 'Far end', v: '' }], columns: [{ id: 'at', label: 'At' }, { id: 'v', label: 'Volts' }] },
    { kind: 'table', id: 'faults', title: 'Faults', none: 'None.', columns: [{ id: 'what', label: 'What' }] },
  ],
}
const made = (id: string) => MADE.sections.find((s) => s.id === id)!

describe('a part that comes and goes', () => {
  it('waits only for the boxes that are asked for', () => {
    const data: Record<string, unknown> = { workIs: 'New', battery: 'No', panel: 'P1' }
    expect(isFinished(made('kind'), data, [])).toBe(true)
    data.battery = 'Yes'
    expect(isFinished(made('kind'), data, [])).toBe(false)
  })

  it('is told of when it has gone with something in it: what it is, how much, and what brings it back', () => {
    const data: Record<string, unknown> = { workIs: 'New', battery: 'No', age: '30 years', state: 'Poor', panel: 'None', [chkKey('cells', '1')]: '✓', [tblKey('strings')]: [{ string: '1', voc: '' }, { string: '', voc: '' }] }
    expect(partsOff(MADE, { data })).toEqual([
      { id: 'old', title: 'What was there', has: '2 boxes', says: 'Choose “An addition” or “An alteration” under “The installation is”', section: 'kind', field: 'workIs' },
      { id: 'cells', title: 'Battery', has: '1 item', says: 'Choose Yes under “Is there a battery”', section: 'kind', field: 'battery' },
      { id: 'strings', title: 'Strings', has: '1 line', says: 'Put something other than None under “Panel”', section: 'kind', field: 'panel' },
    ])
    data.workIs = 'New; An alteration'
    expect(partsOff(MADE, { data }).map((x) => x.id)).toEqual(['cells', 'strings'])
  })

  it('is not told of for what the job put in it by itself', () => {
    const data = { workIs: 'New', battery: 'No', panel: 'None', age: '30 years', [tblKey('strings')]: [{ rid: 's1', string: '1', voc: '' }] }
    expect(partsOff(MADE, { data, pulled: { at: '', mark: '', got: { age: '30 years' } } })).toEqual([])
    expect(partsOff(MADE, { data: { ...data, [tblKey('strings')]: [{ rid: 's1', string: '1', voc: '410' }] }, pulled: { at: '', mark: '', got: { age: '30 years' } } }).map((x) => x.has)).toEqual(['1 line'])
  })

  it('is not told of for what nearly every one of its kind says, put in for them at the start', () => {
    const form: Pick<FormDef, 'sections'> = {
      sections: [
        { kind: 'fields', id: 'kind', title: 'What it is', fields: [{ id: 'battery', label: 'Is there a battery?', type: 'choice', options: ['Yes', 'No'] }] },
        { kind: 'fields', id: 'cell', title: 'The battery', when: 'battery=Yes', fields: [{ id: 'volts', label: 'Volts', type: 'text', usual: '12' }, { id: 'made', label: 'Make', type: 'text' }] },
        { kind: 'checklist', id: 'looks', title: 'Looked at', when: 'battery=Yes', outcomes: ['✓', '✗', 'N/A'], items: [{ no: '1', text: 'Vented', usual: 'N/A' }, { no: '2', text: 'Dry' }] },
        { kind: 'table', id: 'lines', title: 'Lines', when: 'battery=Yes', columns: [{ id: 'what', label: 'What' }, { id: 'type', label: 'Type', usual: 'Lead acid' }] },
      ],
    }
    const data: Record<string, unknown> = { battery: 'No', volts: '12', [chkKey('looks', '1')]: 'N/A', [tblKey('lines')]: [{ what: '', type: 'Lead acid' }] }
    const usual = { put: ['volts', chkKey('looks', '1'), 'tbl:lines:0:type'] }
    expect(partsOff(form, { data, usual })).toEqual([])
    // what somebody chose for themselves is theirs, though it is the usual one
    expect(partsOff(form, { data }).map((x) => x.has)).toEqual(['1 box', '1 item', '1 line'])
    // and so is one that was put in and has been changed since
    Object.assign(data, { volts: '24', [chkKey('looks', '2')]: '✓', [tblKey('lines')]: [{ what: 'By the panel', type: 'Lead acid' }] })
    const off = partsOff(form, { data, usual })
    expect(off.map((x) => [x.title, x.has])).toEqual([['The battery', '1 box'], ['Looked at', '1 item'], ['Lines', '1 line']])
    // the three wait for the same answer, which is said once
    expect(offTogether(off).map((of) => [of.length, of[0].says])).toEqual([[3, 'Choose Yes under “Is there a battery”']])
  })

  it('is told of too where somebody has signed for a part of it that nobody signs for now', () => {
    const form: Pick<FormDef, 'sections'> = { sections: [MADE.sections[0], { kind: 'signatures', id: 'sign', title: 'Declaration', roles: [{ id: 'design', label: 'Design' }, { id: 'was', label: 'Whoever looked at the old part', when: 'workIs=An alteration' }] }] }
    const data = { workIs: 'New', [sigKey('was', 'name')]: 'Alex Carter' }
    expect(partsOff(form, { data })).toEqual([])
    expect(partsOff(form, { data: { ...data, [sigKey('was', 'signature')]: 'data:a' } })).toEqual([{ id: 'sign:was', title: 'Whoever looked at the old part', has: '1 signature', says: 'Choose “An alteration” under “The installation is”', section: 'kind', field: 'workIs' }])
  })

  it('says which answers would do, where there are only a few besides the ones that would not', () => {
    const ask = (options: string[]): Pick<FormDef, 'sections'> => ({ sections: [{ kind: 'fields', id: 's', title: 'S', fields: [{ id: 'in', label: 'The strings', type: 'choice', options }] }] })
    expect(waitsFor(ask(['On this certificate', 'Elsewhere', 'None']), {}, 'in!=Elsewhere|None').says).toBe('Choose “On this certificate” under “The strings”')
    expect(waitsFor(ask(['Yes', 'No']), {}, 'in!=Yes').says).toBe('Choose No under “The strings”')
    expect(waitsFor(ask(['A', 'B', 'C', 'D', 'E']), {}, 'in!=E').says).toBe('Choose something other than E under “The strings”')
  })

  it('says what to do about a box that only has to have something in it', () => {
    expect(waitsFor(MADE, {}, 'make').says).toBe('Fill in “Make”')
    expect(waitsFor(MADE, {}, 'gone=A').says).toBe('')
  })
})

describe('how far a part has got, for the list of them', () => {
  it('has not begun with the lines that are always there, and has once one of them says more', () => {
    expect(stateOf(made('points'), {}, false)).toBe('none')
    expect(stateOf(made('points'), { [tblKey('points')]: [{ at: 'Origin', v: '231' }, { at: 'Far end', v: '' }] }, false)).toBe('begun')
    expect(stateOf(made('points'), {}, true)).toBe('done')
  })

  it('is not done with a list of things to test for as long as one of them has no result', () => {
    const items = FORM.pat.sections.find((s) => s.id === 'items')!
    expect(stateOf(items, {}, false)).toBe('none')
    expect(stateOf(items, { 'tbl:items': [{ tag: 'A1', result: 'Pass' }, { tag: 'A2', result: '' }] }, false)).toBe('begun')
    expect(stateOf(items, { 'tbl:items': [{ tag: 'A1', result: 'Pass' }, { tag: 'A2', result: 'Fail' }] }, false)).toBe('done')
    // where none is an answer, an empty one is
    expect(stateOf(made('faults'), {}, false)).toBe('done')
    expect(stateOf(made('strings'), {}, false)).toBe('none')
    expect(stateOf(made('strings'), { 'tbl:strings': [{ string: '', voc: '' }] }, false)).toBe('none')
    expect(stateOf(made('strings'), { 'tbl:strings': [{ string: '1', voc: '' }] }, false)).toBe('done')
  })

  it('has begun with one box or one item filled in', () => {
    expect(stateOf(made('kind'), {}, false)).toBe('none')
    expect(stateOf(made('kind'), { workIs: 'New' }, false)).toBe('begun')
    expect(stateOf(made('cells'), { [chkKey('cells', '1')]: '✓' }, false)).toBe('begun')
    expect(stateOf(made('cells'), { [chkKey('cells', '1')]: '✓', [chkKey('cells', '2')]: '✗' }, false)).toBe('done')
  })
})

describe('what is in a part, in a few words', () => {
  it('says what has been ticked, on a list of what applies', () => {
    expect(gist(made('took'), {})).toBe('Nothing ticked')
    expect(gist(made('took'), { [chkKey('took', '2')]: '✓' })).toBe('Pets')
    expect(gist(made('took'), { [chkKey('took', '1')]: '✓', [chkKey('took', '2')]: '✓' })).toBe('Children · 1 more')
    expect(isFinished(made('took'), { [chkKey('took', '2')]: '✓' }, [])).toBe(true)
  })

  it('counts the lines that say something, and says so where none is an answer', () => {
    expect(gist(made('points'), {})).toBe('0 of 2 lines filled in')
    const data = { [tblKey('points')]: [{ at: 'Origin', v: '231' }, { at: 'Far end', v: '' }] }
    expect(gist(made('points'), data)).toBe('1 of 2 lines filled in')
    expect(isFinished(made('points'), data, [])).toBe(false)
    expect(isFinished(made('points'), { [tblKey('points')]: [{ at: 'Origin', v: '231' }, { at: 'Far end', v: '229' }] }, [])).toBe(true)
    expect(gist(made('faults'), {})).toBe('None')
    expect(gist(made('strings'), {})).toBe('Nothing on it yet')
  })

  it('says every one of several answers', () => {
    expect(gist(made('kind'), { workIs: 'New; An addition', battery: 'Yes', make: 'Acme' })).toBe('New, An addition · Acme')
  })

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
  const row = (text: string, section: string, field?: string): CheckRow => ({ level: 'warn', code: 'gaps', key: `${section}:${field}`, text, section, field })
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

  it('knows what is to be in sight of a declaration, whichever of its boxes is still to be filled in', () => {
    const says = (name: string, signature: string, date: string) => {
      const c = start()
      Object.assign(c.data, { [sigKey('inspector', 'name')]: name, [sigKey('inspector', 'signature')]: signature, [sigKey('inspector', 'date')]: date })
      return check(c).filter((r) => r.field === 'sig:inspector').map((r) => r.code)
    }
    expect(says('', '', '')).toEqual(['no-name'])
    expect(says('Alex Carter', '', '')).toEqual(['unsigned'])
    expect(says('Alex Carter', 'data:image/png;base64,AA', '')).toEqual(['undated'])
    expect(says('Alex Carter', 'data:image/png;base64,AA', '2026-04-01')).toEqual(['future'])
    for (const code of ['no-name', 'unsigned', 'undated', 'future']) expect(WANTED[code], code).toBeTruthy()
  })
})

describe('what a certificate is called', () => {
  it('says what it is once', () => {
    expect(nameAndNo({ formId: 'eicr', number: 'EICR-0001' })).toBe('EICR-0001')
    expect(nameAndNo({ formId: 'meiwc', number: 'MW-0004', rev: 1 })).toBe('Minor Works MW-0004 Rev A')
    expect(nameAndNo({ formId: 'pat', number: '' })).toBe('PAT testing')
  })
})
