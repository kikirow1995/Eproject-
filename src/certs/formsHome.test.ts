// Fire alarms in homes and portable fire extinguishers: what the three forms ask for, what they start with from the job, and
// what goes on the records of the equipment once one is issued.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { addAsset } from '../model/ops'
import { addAssetOfType } from '../model/site'
import { defaultSettings } from '../model/store'
import type { Certificate, Placed, Point, Project } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { copyEasyCert } from './easycert'
import { equipmentFor, formForAsset, toRegister } from './equipment'
import { fakeSheet } from './fakeSheet'
import { FORM } from './forms'
import { EXTINGUISHERS, FIRE_DOMESTIC, FIRE_DOMESTIC_SERVICE } from './formsHome'
import { frontOf, verdictOf } from './front'
import { copyCert, issueCert } from './life'
import { askedFor, chkKey, FIRM_PARTS, listKey, rows, sigKey, tblKey, type FieldDef, type FormDef, type SectionDef } from './schema'
import { SECOND } from './second'
import { ALL_PARTS, templateData } from './templates'
import { THEIRS_HOME } from './theirsHome'

const S = defaultSettings()
const OURS = [FIRE_DOMESTIC, FIRE_DOMESTIC_SERVICE, EXTINGUISHERS]
const fields = (f: FormDef): FieldDef[] => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : []))
const boxes = (f: FormDef) => fields(f).map((x) => x.id)
const box = (f: FormDef, id: string) => fields(f).find((x) => x.id === id)!
const list = (f: FormDef, id: string) => f.sections.find((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.kind === 'checklist' && s.id === id)
const table = (f: FormDef, id: string) => f.sections.find((s): s is Extract<SectionDef, { kind: 'table' }> => s.kind === 'table' && s.id === id)
const roles = (f: FormDef) => f.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : []))
/** Everything that is printed of a form, whatever is filled in on it. */
const printed = (f: FormDef) =>
  f.sections.flatMap((s) => [s.title, ...('note' in s && s.note ? [s.note] : []), ...('key' in s && s.key ? [s.key] : []), ...(s.kind === 'fields' ? s.fields.map((x) => x.label) : s.kind === 'checklist' ? s.items.flatMap((x) => [x.text, x.covers ?? '']) : s.kind === 'table' ? s.columns.map((x) => x.label) : s.kind === 'signatures' ? s.roles.flatMap((r) => [r.label, r.declaration ?? '']) : s.kind === 'text' ? s.body : [])]).join('\n')

const at = (p: Project, x = 1): Placed => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y: 1, h: 1, angle: 0 })
/** A demo house with three alarms drawn in it, and nothing on the register. */
const house = (): Project => {
  const p = buildDemo()
  Object.assign(p, { assets: [], certificates: [], observations: [] })
  p.points = p.points.filter((x) => !['smoke', 'heat', 'co', 'fire-panel'].includes(x.kind))
  for (const [i, kind] of (['smoke', 'heat', 'co'] as const).entries()) p.points.push({ id: `${kind}1`, kind, label: '', ...at(p, i + 1) } as Point)
  return p
}
const issue = (p: Project, c: Certificate, day: string) => {
  p.certificates.unshift(c)
  issueCert(p, c.id, S, FORM[c.formId], [], day)
  return toRegister(p, p.certificates[0])
}

describe('the forms for alarms in a home and for fire extinguishers', () => {
  it('have the parts there are to fill in, in the order that they are done in', () => {
    expect(FIRE_DOMESTIC.sections.map((s) => s.id)).toEqual(['client', 'installation', 'system', 'alarms', 'checks', 'commissioning', 'readings', 'instructions', 'related', 'sign', 'guidance'])
    expect(FIRE_DOMESTIC_SERVICE.sections.map((s) => s.id)).toEqual(['client', 'installation', 'system', 'alarms', 'service', 'findings', 'related', 'sign', 'guidance'])
    expect(EXTINGUISHERS.sections.map((s) => s.id)).toEqual(['client', 'installation', 'extinguishers', 'provision', 'findings', 'next', 'sign', 'guidance'])
  })

  it('have every box, by the part it is in', () => {
    const by = (f: FormDef) => Object.fromEntries(f.sections.flatMap((s) => (s.kind === 'fields' && s.id !== 'client' ? [[s.id, s.fields.map((x) => x.id).join(' ')]] : [])))
    expect(by(FIRE_DOMESTIC)).toEqual({ installation: 'siteAddress extent workIs', system: 'fireGrade fireCategoryDom', readings: 'spl instSound', related: 'variations related workCert nextInterval nextVisit' })
    expect(by(FIRE_DOMESTIC_SERVICE)).toEqual({ installation: 'siteAddress visitDate visitType extent visitTypeOther', system: 'fireGrade fireCategoryDom', findings: 'overall workDone defects', related: 'variations related nextInterval nextVisit' })
    expect(by(EXTINGUISHERS)).toEqual({ installation: 'siteAddress visitDate extent', findings: 'overall defects comments', next: 'nextInterval nextVisit' })
  })

  it('ask what another sort of visit was only where it was one', () => {
    const asked = (visitType: string) => askedFor(fields(FIRE_DOMESTIC_SERVICE), { visitType }).some((x) => x.id === 'visitTypeOther')
    expect([asked('Annual'), asked('Other'), asked('')]).toEqual([false, true, false])
  })

  it('ask for the grade and the category, and say what the letters mean', () => {
    for (const f of [FIRE_DOMESTIC, FIRE_DOMESTIC_SERVICE]) {
      const system = f.sections.find((s) => s.id === 'system')
      if (system?.kind !== 'fields') throw new Error('no system')
      expect(system.fields.map((x) => [x.id, x.options])).toEqual([['fireGrade', ['A', 'C', 'D1', 'D2', 'F1', 'F2']], ['fireCategoryDom', ['LD1', 'LD2', 'LD3', 'PD1', 'PD2']]])
      for (const x of system.fields.flatMap((q) => q.options ?? [])) expect(system.key, x).toMatch(new RegExp(`\\b${x}: `))
      // every room but these has one in the category that has the most
      expect(system.key).toMatch(/LD1: [^.]*other than bathrooms and toilets\./)
    }
  })

  it('have everything that goes with commissioning one: the items, the meter, what the occupier was told, and the certificate for the electrical work', () => {
    expect(list(FIRE_DOMESTIC, 'checks')?.items).toHaveLength(7)
    expect(list(FIRE_DOMESTIC, 'commissioning')?.items.map((x) => x.no)).toEqual(['8', '9', '10', '11', '12', '13', '14'])
    expect(list(FIRE_DOMESTIC, 'instructions')).toMatchObject({ outcomes: ['✓', 'N/A'] })
    expect(list(FIRE_DOMESTIC, 'instructions')?.items).toHaveLength(11)
    expect(boxes(FIRE_DOMESTIC)).toEqual(expect.arrayContaining(['workIs', 'spl', 'instSound', 'variations', 'workCert', 'related', 'nextInterval', 'nextVisit']))
    // the test buttons and the sound in the bedrooms are asked about once
    const said = [...list(FIRE_DOMESTIC, 'checks')!.items, ...list(FIRE_DOMESTIC, 'commissioning')!.items].map((x) => x.text)
    expect([said.filter((x) => /test button/i.test(x)).length, said.filter((x) => /audib|sound/i.test(x) && /bedroom/i.test(x)).length]).toEqual([1, 1])
  })

  it('measure the sound where the clause does, at the open door of a bedroom', () => {
    expect(box(FIRE_DOMESTIC, 'spl')).toMatchObject({ label: expect.stringMatching(/bedroom door \(clause 13\.2\)/), unit: 'dB(A)', hint: expect.stringMatching(/85 dB\(A\)/) })
    // it is only on the paper where somebody did
    for (const id of ['spl', 'instSound']) expect(box(FIRE_DOMESTIC, id).quiet, id).toBe(true)
  })

  it('name the standard, and the clause that a service is done to', () => {
    expect(OURS.map((f) => f.standard)).toEqual(['BS 5839-6:2019+A1:2020', 'BS 5839-6:2019+A1:2020', 'BS 5306-3:2017'])
    for (const f of OURS) expect(roles(f)[0].declaration, f.id).toContain(f.standard)
    expect(roles(FIRE_DOMESTIC_SERVICE)[0].declaration).toContain('Clause 26')
    // a home is in multiple occupation, not occupancy
    for (const f of OURS) expect(printed(f), f.id).not.toMatch(/multiple occupancy|Co2/)
    expect(roles(FIRE_DOMESTIC)[1].label).toContain('multiple occupation')
  })

  it('give the two reports a result in words, which is what stands on the front', () => {
    for (const f of [FIRE_DOMESTIC_SERVICE, EXTINGUISHERS]) {
      const overall = f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((x) => x.id === 'overall')
      expect(overall).toMatchObject({ options: ['SATISFACTORY', 'UNSATISFACTORY'], need: 'should' })
      expect(overall?.usual, f.id).toBeUndefined()
      expect(verdictOf({ formId: f.id, data: { overall: 'UNSATISFACTORY' } })).toEqual({ label: 'UNSATISFACTORY', cls: 'bad' })
    }
    const c = { ...newCertificate('extinguishers', house(), S) }
    Object.assign(c.data, { visitDate: '2026-06-01', overall: 'SATISFACTORY', [tblKey('extinguishers')]: [{ type: 'CO2' }, { type: 'Water' }] })
    expect(frontOf(c).facts.map(([k, v]) => `${k}: ${v}`)).toEqual(expect.arrayContaining(['Serviced: 1 June 2026', 'Extinguishers: 2']))
  })

  it('offer no ready answer for anything that is read, looked at or decided on the day', () => {
    for (const f of OURS)
      for (const s of f.sections) {
        if (s.kind === 'fields') for (const x of s.fields) if (/^(overall|visit|next[A-Z]?Visit|spl|inst|workDone|defects|fire)/.test(x.id)) expect(x.usual, `${f.id} ${x.id}`).toBeUndefined()
        if (s.kind === 'table') for (const x of s.columns) expect(x.usual, `${f.id} ${x.id}`).toBeUndefined()
        // what is there ready is only that something does not apply
        if (s.kind === 'checklist') for (const x of s.items) expect([undefined, 'N/A'], `${f.id} ${x.no}`).toContain(x.usual)
      }
    // that nothing is wrong is for somebody to say, so a report with nothing said about it is asked about
    for (const f of [FIRE_DOMESTIC_SERVICE, EXTINGUISHERS]) {
      const c = newCertificate(f.id, house(), S)
      const asks = () => checkCertificate(f, c, house()).filter((x) => x.field === 'defects').length
      const before = asks()
      c.data.defects = 'None'
      expect([before, asks()], f.id).toEqual([1, 0])
    }
  })

  it('say of an extinguisher all that is read off it and what was done, and explain the work in words', () => {
    const t = table(EXTINGUISHERS, 'extinguishers')!
    expect(t.columns.map((c) => c.id)).toEqual(['item', 'location', 'make', 'type', 'fireClass', 'capacity', 'serial', 'made', 'codes', 'result', 'next', 'notes'])
    expect(t.numbered).toBe('item')
    expect(t.columns.find((c) => c.id === 'type')?.options).toEqual(expect.arrayContaining(['Water', 'Water mist', 'Foam', 'Dry powder', 'CO2', 'Wet chemical', 'Fire blanket']))
    // it can be left out again, once one has been put in
    expect(t.columns.find((c) => c.id === 'fireClass')?.options).toEqual(['', 'A', 'AB', 'ABC', 'ABCF', 'ABF', 'AF', 'B', 'BC', 'D', 'F'])
    for (const x of ['Basic service', 'Extended service', 'Overhaul']) {
      expect(t.columns.find((c) => c.id === 'codes')?.options).toContain(x)
      expect(t.key).toContain(`${x}: `)
    }
    // one that could not be got at has a result too, so that no line is left to wonder about
    expect(t.columns.find((c) => c.id === 'result')?.options).toEqual(['Pass', 'Fail', 'Not serviced'])
    // whether there are enough of them, and where they ought to be
    expect(list(EXTINGUISHERS, 'provision')?.items.map((x) => x.text).join(' ')).toMatch(/Enough extinguishers.*right place/)
  })

  it('have lost nothing that was asked for before', () => {
    for (const f of OURS) {
      const old = SECOND[f.id]
      if (!old) continue
      expect(boxes(old).filter((x) => !boxes(f).includes(x)), f.id).toEqual([])
      for (const s of old.sections) {
        if (s.kind === 'checklist') expect(list(f, s.id)?.items.map((x) => [x.no, x.text]), f.id).toEqual(s.items.map((x) => [x.no, x.text]))
        if (s.kind === 'table') for (const c of s.columns) expect(table(f, s.id)?.columns.find((x) => x.id === c.id), `${f.id} ${c.id}`).toMatchObject({ id: c.id, ...(c.type ? { type: c.type } : {}) })
        if (s.kind === 'signatures') for (const r of s.roles) expect(roles(f).map((x) => x.id), f.id).toContain(r.id)
      }
    }
  })

  it('have a place for every box, tick and column of the other software’s that is said to be one of theirs', () => {
    expect(THEIRS_HOME.map((k) => k.form)).toEqual(OURS.map((f) => f.id))
    for (const k of THEIRS_HOME) {
      const f = FORM[k.form]
      const has = (id: string): boolean => {
        const [what, part, no] = id.split(':')
        if (what === 'firm') return true
        if (what === 'chk') return !!list(f, part)?.items.some((x) => !no || x.no === no)
        if (what === 'sig') return roles(f).some((r) => r.id === part) && ['name', 'position', 'signature', 'date', 'company', ...FIRM_PARTS.map(([x]) => x)].includes(no)
        if (what === 'tbl') return !!table(f, part)
        return id === 'number' || boxes(f).includes(id)
      }
      for (const l of k.lines) if (l.id) for (const id of l.id.split('+')) expect(has(id), `${k.form} ${id}`).toBe(true)
      for (const l of k.lines) if (l.is) expect(f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((x) => x.id === l.id)?.options, `${k.form} ${l.id}`).toContain(l.is)
      for (const g of k.grids ?? []) {
        expect(has(g.to), `${k.form} ${g.to}`).toBe(true)
        for (const [, id] of g.cols ?? []) if (g.to.startsWith('tbl:')) expect(table(f, g.to.slice(4))?.columns.map((c) => c.id), `${k.form} ${id}`).toContain(id)
        // one item for each line that is known by its words, and none of them twice
        const lines = (g.lines ?? []).map(([, no]) => no)
        for (const no of lines) expect(has(`${g.to}:${no}`), `${k.form} ${g.to}:${no}`).toBe(true)
        expect(new Set(lines).size, `${k.form} ${g.to}`).toBe(lines.length)
      }
    }
  })

  it('say what the occupier was told in fewer words than theirs, each for its own', () => {
    const told = THEIRS_HOME[0].grids!.find((g) => g.to === 'chk:instructions')!.lines!
    const ours = list(FIRE_DOMESTIC, 'instructions')!.items
    expect(told).toHaveLength(ours.length)
    const says = (printed: string) => ours.find((x) => x.no === told.find(([re]) => re.test(printed))?.[1])?.text
    expect(says('operation of it')).toBe('How the system works')
    expect(says('action to be taken')).toBe('What to do when the fire alarm sounds')
    expect(says('avoidance of false alarms')).toMatch(/^Avoiding false alarms/)
    expect(says('servicing and batteries')).toMatch(/^Servicing it/)
    expect(says('the need to keep space clear')).toMatch(/space clear/)
    expect(says('the need to avoid paint')).toMatch(/paint/)
    expect(says('as-fitted drawing')).toMatch(/drawing/)
  })
})

describe('one of theirs, read', () => {
  type Sheet = ReturnType<typeof fakeSheet>
  const tick = (s: Sheet, label: string, x: number, y: number, is: string) => s.box(label, x, y, 12, is, { h: 12, side: 'right' })
  const start = (title: string): Sheet => fakeSheet(title).box('Certificate Number:', 430, -24, 110, '000100200300')
  /** Who signed it, and whose certificate it is. */
  const end = (s: Sheet, heading: string, more: (s: Sheet) => void = () => {}): Sheet => {
    s.panel('8', heading, 100).box('Name:', 80, 44, 150, 'Sam Carter').box('Position:', 340, 44, 150, 'Electrician').box('Date:', 340, 66, 80, '04/03/2026')
    more(s)
    return s
  }
  const read = async (s: Sheet) => (await copyEasyCert([s.page])) as { formId: string; issued?: string; see: string[]; data: Record<string, unknown> }

  it('has everything that was ticked when the alarms were commissioned, each beside its own question', async () => {
    const s = start('CERTIFICATE OF DESIGN, INSTALLATION AND COMMISSIONING OF FIRE DETECTION AND FIRE ALARM SYSTEMS OF GRADE C, GRADE D AND GRADE F SYSTEMS')
    s.panel('1', 'DETAILS OF THE CLIENT', 40).box('Client and address:', 130, 18, 380, 'Pat Lowe, 7 Example Terrace, Sampleton, ZZ1 2AB')
    s.panel('2', 'DETAILS OF THE FIRE DETECTION SYSTEM', 80).box('Installation address:', 140, 18, 380, 'The Mill, Sampleton, ZZ1 3CD').box('Extent of the fire detection and alarm system covered by this certificate:', 370, 36, 160, 'All of the house')
    ;['New', 'An addition', 'An alteration'].forEach((t, i) => tick(s, t, 40 + i * 120, 58, i ? '' : '✓'))
    s.panel('3', 'DESCRIPTION OF SYSTEM GRADE AND SYSTEM CATEGORY', 60)
    ;['C', 'D1', 'D2', 'F1', 'F2'].forEach((t) => tick(s, t, 40 + ['C', 'D1', 'D2', 'F1', 'F2'].indexOf(t) * 80, 20, t === 'D1' ? '✓' : ''))
    ;['LD1', 'LD2', 'LD3', 'PD1', 'PD2'].forEach((t, i) => tick(s, t, 40 + i * 80, 38, t === 'LD2' ? '✓' : ''))
    s.panel('4', 'COMMISSIONING', 150)
    const done: [string, string, string][] = [
      ['Test buttons checked', 'checks:5', '✓'], ['Simulated smoke or aerosol test', 'commissioning:10', '✓'], ['Dedicated circuit(s) provided', 'commissioning:12', 'N/A'], ['All alarm warning devices operate', 'commissioning:8', '✓'], ['Heat test', 'commissioning:11', '✓'],
      ['Protective device labelled', 'commissioning:13', '✓'], ['Silencing system checked', 'commissioning:9', '✓'], ['Bedroom sound level (Clause 13.2)', 'checks:6', '✓'], ['Audible and visual indication of mains failure', 'commissioning:14', '✓'],
    ]
    done.forEach(([t, , is], i) => tick(s, t, 10 + (i % 2) * 270, 20 + Math.floor(i / 2) * 16, is))
    s.box('Sound level test instrument model and serial No:', 300, 104, 200, 'SLM 4 41K').box('Serial No. of associated Electrical Installation or Minor Works Cert:', 370, 124, 130, 'EIC-7')
    s.panel('5', 'USER INSTRUCTIONS', 180)
    const told = ['Operation of the system', 'Action to be taken in the event of a fire alarm signal', 'Avoidance of false alarms and action in the event of a false alarm', 'Warning that apparent false alarm from carbon monoxide detector may not be false alarm', 'Routine testing of the system', 'Servicing and maintenance of the system', 'The need to keep clear space around all detectors and manual call points', 'Special precautions relevant to any lithium batteries used in the system', 'Checking the system on reoccupation of the dwelling after a vacation etc.', 'The need to avoid contamination of detectors by paint', 'As-fitted drawing']
    told.forEach((t, i) => tick(s, t, 10, 20 + i * 14, i === 7 ? 'N/A' : '✓'))
    end(s, 'CERTIFICATE OF DESIGN, INSTALLATION AND COMMISSIONING', (x) => void x.box('Variations (if any):', 130, 20, 380, 'None'))
    const x = await read(s)
    expect(x).toMatchObject({
      formId: 'fire-domestic',
      issued: '2026-03-04',
      data: { clientName: 'Pat Lowe', clientAddress: '7 Example Terrace, Sampleton, ZZ1 2AB', siteAddress: 'The Mill, Sampleton, ZZ1 3CD', extent: 'All of the house', workIs: 'New', fireGrade: 'D1', fireCategoryDom: 'LD2', instSound: 'SLM 4 41K', workCert: 'EIC-7', variations: 'None', [sigKey('installer', 'name')]: 'Sam Carter', [sigKey('installer', 'date')]: '2026-03-04' },
    })
    for (const [t, at, is] of done) expect(x.data[chkKey(...(at.split(':') as [string, string]))], t).toBe(is)
    told.forEach((t, i) => expect(x.data[chkKey('instructions', String(i + 1))], t).toBe(i === 7 ? 'N/A' : '✓'))
    // two of ours ask for more than theirs did, so in the copy those are in the words that were signed for
    expect(x.data[listKey('checks')]).toMatchObject([{ no: '5', text: 'Test buttons checked' }, { no: '6', text: 'Bedroom sound level', ref: 'Clause 13.2' }])
    // and nothing was left that had no box to go in
    expect(x.data.also).toBeUndefined()
  })

  it('has the grade, the category and what is to be done from the report of a service', async () => {
    const s = start('DOMESTIC FIRE DETECTION AND ALARM SYSTEM INSPECTION AND SERVICING REPORT')
    s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 18, 300, 'Pat Lowe').box('Address:', 100, 36, 300, '7 Example Terrace, Sampleton, ZZ1 2AB')
    s.panel('2', 'DETAILS OF THE FIRE DETECTION AND ALARM SYSTEM', 60).box('Installation address:', 140, 18, 380, 'The Mill, Sampleton, ZZ1 3CD').box('Extent of the fire detection and alarm system covered by this certificate:', 370, 36, 160, 'All of the house')
    s.panel('3', 'DESCRIPTION OF SYSTEM GRADE AND SYSTEM CATEGORY', 40).box('Grade of System:', 110, 18, 80, 'Grade D1').box('Category of System:', 330, 18, 80, 'LD2')
    s.panel('4', 'RECOMMENDATIONS', 70).box('The following work/action is considered necessary:', 10, 34, 500, 'New alarm in the hall', { h: 24, side: 'over' })
    s.panel('5', 'RELATED REFERENCE DOCUMENTS', 70).box('Related reference documents and certificate numbers:', 10, 34, 500, 'FD-41', { h: 24, side: 'over' })
    end(s, 'CERTIFICATE OF INSPECTION AND SERVICING')
    const x = await read(s)
    expect(x).toMatchObject({ formId: 'fire-domestic-service', data: { clientName: 'Pat Lowe', siteAddress: 'The Mill, Sampleton, ZZ1 3CD', extent: 'All of the house', fireGrade: 'D1', fireCategoryDom: 'LD2', defects: 'New alarm in the hall', related: 'FD-41', [sigKey('engineer', 'name')]: 'Sam Carter' } })
    expect(x.data.also).toBeUndefined()
  })

  it('has every extinguisher, with what is in it and when it is due', async () => {
    const s = start('PORTABLE FIRE EXTINGUISHERS SERVICE REPORT')
    s.panel('1', 'DETAILS OF THE CLIENT', 60).box('Client:', 100, 18, 300, 'Pat Lowe').box('Address:', 100, 36, 300, '7 Example Terrace, Sampleton, ZZ1 2AB')
    s.panel('2', 'DETAILS OF THE INSTALLATION ADDRESS', 40).box('Installation address:', 140, 18, 380, 'The Mill, Sampleton, ZZ1 3CD')
    const cols = ([['Item No', 40], ['Location', 110], ['Make', 70], ['Type', 50], ['Fire Class', 50], ['Capacity', 50], ['Working Codes', 70], ['Due Date', 70]] as const).map(([h, w]): [string[], number, boolean] => [[h], w, true])
    s.panel('3', 'PORTABLE FIRE EXTINGUISHERS', 130).table(10, 22, cols, [['1', 'Hall', 'Firemark', 'CO2', 'B', '2 kg', 'S', '01/03/2027'], ['2', 'Kitchen', 'Firemark', 'WC', 'ABF', '6 L', 'S', '01/03/2027'], ['', '', '', '', '', '', '', '']])
    s.panel('4', 'ADDITIONAL COMMENTS', 50).box('', 10, 20, 500, 'Bracket in the hall changed', { h: 24 })
    end(s, 'DETAILS OF THE CONTRACTOR')
    const x = await read(s)
    expect(x).toMatchObject({ formId: 'extinguishers', data: { siteAddress: 'The Mill, Sampleton, ZZ1 3CD', comments: 'Bracket in the hall changed', [sigKey('engineer', 'name')]: 'Sam Carter' } })
    // the lines are numbered as they come, so the numbers of these are not kept beside them
    expect(rows(x.data, 'extinguishers')).toEqual([
      { location: 'Hall', make: 'Firemark', type: 'CO2', fireClass: 'B', capacity: '2 kg', codes: 'S', next: '2027-03-01' },
      { location: 'Kitchen', make: 'Firemark', type: 'Wet chemical', fireClass: 'ABF', capacity: '6 L', codes: 'S', next: '2027-03-01' },
    ])
    expect(x.data.also).toBeUndefined()
  })
})

describe('starting one from the job', () => {
  it('lists the alarms that are drawn, on the certificate and on the report after it, with nothing said to have been tested', () => {
    const p = house()
    addAsset(p, at(p), 'Smoke alarm', 'fire', { kind: 'alarm', pointId: 'smoke1', make: 'Brightway', model: 'S10' })
    for (const id of ['fire-domestic', 'fire-domestic-service']) {
      const alarms = rows(newCertificate(id, p, S).data, 'alarms')
      expect(alarms.map((r) => [r.rid, r.type, r.make]), id).toEqual([['smoke1', 'Optical smoke', 'Brightway S10'], ['heat1', 'Heat', ''], ['co1', 'Carbon monoxide', '']])
      expect(alarms.every((r) => r.location && !r.tested && !r.linked && !r.expiry), id).toBe(true)
      // and no more than the form has columns for
      expect(Object.keys(alarms[0]).filter((k) => k !== 'rid').sort(), id).toEqual(table(FORM[id], 'alarms')!.columns.map((c) => c.id).sort())
    }
  })

  it('lists the ones that are only on the register too, each by what it is called', () => {
    const p = house()
    p.points = p.points.filter((x) => x.kind !== 'smoke' && x.kind !== 'heat' && x.kind !== 'co')
    for (const name of ['Smoke alarm, hall', 'Heat alarm', 'CO alarm', 'Ionisation smoke alarm', 'Multi-sensor alarm', 'Smoke and CO alarm', 'Alarm']) addAsset(p, at(p), name, 'fire', { kind: 'alarm' })
    // one that could be either is left to be said
    expect(rows(newCertificate('fire-domestic-service', p, S).data, 'alarms').map((r) => r.type)).toEqual(['Optical smoke', 'Heat', 'Carbon monoxide', 'Ionisation smoke', 'Multi-sensor', '', ''])
  })

  it('lists the extinguishers that are on the register by their names, and says only what those say', () => {
    const p = house()
    const add = (name: string, more = {}) => addAsset(p, at(p), name, 'fire', more)
    add('Fire alarm panel', { kind: 'fire-panel' })
    const co2 = add('CO2 extinguisher 2 kg', { make: 'Harrow', serial: 'X100' })
    add('Fire extinguisher', { model: 'Water mist 6 L' })
    add('Fire blanket')
    const got = rows(newCertificate('extinguishers', p, S).data, 'extinguishers')
    // one with no number of its maker's goes by the one that it has here
    const [mist, blanket] = p.assets.slice(-2)
    expect(got.map((r) => [r.type, r.capacity, r.make, r.serial])).toEqual([['CO2', '2 kg', 'Harrow', 'X100'], ['Water mist', '6 L', '', mist.tag], ['Fire blanket', '', '', blanket.tag]])
    expect(got[0].rid).toBe(co2.id)
    expect(got.every((r) => !r.result && !r.codes && !r.next && !r.fireClass)).toBe(true)
    expect(Object.keys(got[0]).filter((k) => k !== 'rid').sort()).toEqual(table(EXTINGUISHERS, 'extinguishers')!.columns.map((c) => c.id).filter((k) => k !== 'item').sort())
    // one is never taken for the panel that a fire alarm certificate is about, and its own form is the one that is offered for it
    p.assets = p.assets.filter((a) => a.kind !== 'fire-panel')
    expect(equipmentFor(p, 'fire-service')).toEqual([])
    expect([formForAsset(co2), formForAsset({ category: 'fire', name: 'Fire alarm panel' })]).toEqual(['extinguishers', 'fire-service'])
  })

  it('knows an extinguisher and a blanket by their kinds, whatever they are called', () => {
    const p = house()
    p.assets = []
    const [red, blanket] = [addAssetOfType(p, at(p), 'fire-extinguisher', { name: 'By the back door', model: 'Foam 6 L' }), addAssetOfType(p, at(p), 'fire-blanket', { name: 'Over the cooker' })]
    expect([red.tag, blanket.tag].map((x) => x.split('-')[1])).toEqual(['FE', 'FB'])
    expect(rows(newCertificate('extinguishers', p, S).data, 'extinguishers').map((r) => [r.rid, r.type, r.capacity])).toEqual([[red.id, 'Foam', '6 L'], [blanket.id, 'Fire blanket', '']])
    expect([formForAsset(red), formForAsset(blanket), equipmentFor(p, 'fire-service').length]).toEqual(['extinguishers', 'extinguishers', 0])
  })

  it('has every line looked for before it goes out that does not say how it came out', () => {
    const p = house()
    addAsset(p, at(p), 'Foam extinguisher', 'fire')
    const said = (id: string, sec: string, col: string, v: string) => {
      const c = newCertificate(id, p, S)
      const bare = checkCertificate(FORM[id], c, p).filter((x) => x.code === 'line-gaps' && x.section === sec).map((x) => x.text)
      c.data[tblKey(sec)] = rows(c.data, sec).map((r) => ({ ...r, [col]: v }))
      return [bare, checkCertificate(FORM[id], c, p).filter((x) => x.code === 'line-gaps' && x.section === sec).length]
    }
    expect(said('fire-domestic', 'alarms', 'tested', '✓')).toEqual([['Alarms installed: 3 lines have nothing under “Tested”.'], 0])
    expect(said('fire-domestic-service', 'alarms', 'tested', 'N/A')).toEqual([['Alarms: 3 lines have nothing under “Tested”.'], 0])
    // and nothing was done to one that was not serviced
    expect(said('extinguishers', 'extinguishers', 'result', 'Not serviced')).toEqual([['Portable fire extinguishers: one line has nothing under “Work done”.', 'Portable fire extinguishers: one line has nothing under “Result”.'], 0])
  })

  it('asks for little on a new one, and never says that something has been done', () => {
    const p = house()
    for (const f of OURS) {
      const c = newCertificate(f.id, p, S)
      expect(c.data.siteAddress, f.id).toBeTruthy()
      expect(Object.keys(c.data).filter((k) => k.startsWith('chk:')), f.id).toEqual([])
      expect(checkCertificate(f, c, p).filter((x) => x.level === 'error').length, f.id).toBeLessThanOrEqual(3)
    }
  })
})

describe('the next one from the last', () => {
  it('has the same alarms and extinguishers, and nothing that was found or done', () => {
    const p = house()
    const keep = { details: true, schedule: true, results: false, obs: false }
    const c = newCertificate('fire-domestic-service', p, S)
    Object.assign(c.data, { visitDate: '2025-06-01', visitType: 'Other', visitTypeOther: 'After a fire', overall: 'SATISFACTORY', workDone: 'New battery', workCert: 'EIC-1', fireGrade: 'D1' })
    c.data[tblKey('alarms')] = rows(c.data, 'alarms').map((r) => ({ ...r, expiry: '2031', tested: '✓', linked: '✓', notes: 'Dusted' }))
    c.data[chkKey('service', '1')] = '✓'
    const next = copyCert(c, FIRE_DOMESTIC_SERVICE, keep, p, S)
    expect(rows(next.data, 'alarms')[0]).toMatchObject({ type: 'Optical smoke', expiry: '2031', tested: '', linked: '', notes: '' })
    expect(next.data.fireGrade).toBe('D1')
    for (const k of ['visitDate', 'visitType', 'visitTypeOther', 'overall', 'workDone', chkKey('service', '1')]) expect(next.data[k], k).toBeUndefined()

    const e = newCertificate('extinguishers', p, S)
    e.data[tblKey('extinguishers')] = [{ location: 'Hall', type: 'Water', capacity: '6 L', serial: 'W1', made: '2021', codes: 'Basic service', result: 'Pass', next: '2026-06-01', notes: 'New seal' }]
    expect(rows(copyCert(e, EXTINGUISHERS, keep, p, S).data, 'extinguishers')[0]).toEqual({ location: 'Hall', type: 'Water', capacity: '6 L', serial: 'W1', made: '2021', codes: '', result: '', next: '', notes: '' })
    // the electrical work of the last one is not that of the next
    const d = newCertificate('fire-domestic', p, S)
    Object.assign(d.data, { workCert: 'EIC-1', fireGrade: 'D1' })
    expect(copyCert(d, FIRE_DOMESTIC, keep, p, S).data).not.toHaveProperty('workCert')
  })

  it('and a template holds none of it', () => {
    const t = templateData(EXTINGUISHERS, { overall: 'SATISFACTORY', comments: 'All good', [tblKey('extinguishers')]: [{ location: 'Hall', type: 'Water', serial: 'W1', made: '2021', codes: 'Basic service', result: 'Pass' }] }, ALL_PARTS)
    expect(t).not.toHaveProperty('overall')
    expect(rows(t, 'extinguishers')[0]).toMatchObject({ type: 'Water', serial: '', made: '', codes: '', result: '' })
    expect(templateData(FIRE_DOMESTIC, { workCert: 'EIC-1', fireGrade: 'D1' }, ALL_PARTS)).toEqual({ fireGrade: 'D1' })
  })
})

describe('the records of what was seen to, once it is issued', () => {
  it('have the visit to each alarm that was tested, and which of them did not work', () => {
    const p = house()
    const [good, bad, left] = ['Smoke alarm', 'Heat alarm', 'CO alarm'].map((name, i) => addAsset(p, at(p), name, 'fire', { kind: 'alarm', pointId: ['smoke1', 'heat1', 'co1'][i] }))
    const c = newCertificate('fire-domestic-service', p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextInterval: '12 months' })
    c.data[tblKey('alarms')] = rows(c.data, 'alarms').map((r, i) => ({ ...r, tested: ['✓', '✗', ''][i] }))
    expect(issue(p, c, '2026-06-02').sort()).toEqual([good.id, bad.id].sort())
    expect(good).toMatchObject({ lastService: '2026-06-01', nextDue: '2027-06-01', condition: 'good' })
    expect(bad).toMatchObject({ lastService: '2026-06-01', condition: 'defective' })
    expect(left.lastService).toBe('')
    expect(toRegister(p, p.certificates[0])).toEqual([])
  })

  it('have the day that each alarm was fitted and tested, and when it is to be tested again', () => {
    const p = house()
    const [smoke, heat] = ['Smoke alarm', 'Heat alarm'].map((name, i) => addAsset(p, at(p), name, 'fire', { kind: 'alarm', pointId: ['smoke1', 'heat1'][i] }))
    const c = newCertificate('fire-domestic', p, S)
    Object.assign(c.data, { nextInterval: '12 months', [sigKey('installer', 'name')]: 'Sam Carter', [sigKey('installer', 'date')]: '2026-06-01' })
    c.data[tblKey('alarms')] = rows(c.data, 'alarms').map((r, i) => ({ ...r, tested: i ? '' : '✓' }))
    expect(issue(p, c, '2026-06-01').sort()).toEqual([smoke.id, heat.id].sort())
    expect(smoke).toMatchObject({ installed: '2026-06-01', lastService: '2026-06-01', nextDue: '2027-06-01' })
    // one that nobody said was tested is not due again a year from then
    expect([heat.installed, heat.lastService, heat.nextDue]).toEqual(['2026-06-01', '', ''])
    expect(toRegister(p, p.certificates[0])).toEqual([])
  })

  it('have the service of each extinguisher, its own date for the next, and what was read off it', () => {
    const p = house()
    const [a, b, gone] = ['CO2 extinguisher', 'Foam extinguisher', 'Water extinguisher'].map((name) => addAsset(p, at(p), name, 'fire', name.startsWith('Foam') ? { make: 'Harrow' } : {}))
    const c = newCertificate('extinguishers', p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextVisit: '2027-06-01', [sigKey('engineer', 'name')]: 'Sam Carter' })
    const say = [{ make: 'Brightway', serial: 'C7', codes: 'Commissioned', result: 'Pass' }, { make: 'Another', codes: 'Condemned', result: 'Fail', next: '2026-07-01' }, { result: 'Not serviced' }]
    c.data[tblKey('extinguishers')] = rows(c.data, 'extinguishers').map((r, i) => ({ ...r, ...say[i] }))
    expect(issue(p, c, '2026-06-02').sort()).toEqual([a.id, b.id].sort())
    expect(a).toMatchObject({ make: 'Brightway', serial: 'C7', installed: '2026-06-01', lastService: '2026-06-01', nextDue: '2027-06-01', condition: 'good' })
    // what the register says already is left
    expect(b).toMatchObject({ make: 'Harrow', nextDue: '2026-07-01', condition: 'defective' })
    expect([gone.lastService, gone.nextDue]).toEqual(['', ''])
    expect(toRegister(p, p.certificates[0])).toEqual([])
  })
})
