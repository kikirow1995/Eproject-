// Solar panels, and the notice to the network operator: what the six forms ask for, how one fills in the next, and what they
// start with from the job.

import { describe, expect, it } from 'vitest'
import { addAsset, addBoard, addCircuit, addPoint, addRoom, newProject, today } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Placed, Project } from '../model/types'
import { circuitValues, newCertificate } from './autofill'
import { checkCertificate } from './check'
import { addMonths } from './due'
import { FORM } from './forms'
import { PV, PV_ARRAY, PV_CHECK, PV_HANDOVER, PV_INSPECT, SSEG } from './formsSolar'
import { frontOf, verdictOf } from './front'
import { changeForm, copyCert, earlierOn } from './life'
import { planPull, planSize } from './merge'
import { askedFor, blank, chkKey, FIRM_PARTS, partsOn, rolesOn, rows, tblKey, type FormDef, type SectionDef } from './schema'
import { SECOND } from './second'
import { ALL_PARTS, templateData } from './templates'
import { THEIRS_SOLAR } from './theirsSolar'
import { fillUsual } from './usualIn'

const S = defaultSettings()
const OURS = [PV, PV_ARRAY, PV_INSPECT, PV_CHECK, PV_HANDOVER, SSEG]
const REPORTS = [PV_ARRAY, PV_INSPECT, PV_CHECK]

type Of<K extends SectionDef['kind']> = Extract<SectionDef, { kind: K }>
const fields = (f: FormDef) => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : []))
const boxes = (f: FormDef) => fields(f).map((x) => x.id)
const box = (f: FormDef, id: string) => fields(f).find((x) => x.id === id)
const list = (f: FormDef, id: string) => f.sections.find((s): s is Of<'checklist'> => s.kind === 'checklist' && s.id === id)
const table = (f: FormDef, id: string) => f.sections.find((s): s is Of<'table'> => s.kind === 'table' && s.id === id)
const columns = (f: FormDef, id: string) => table(f, id)?.columns.map((c) => c.id)
const signs = (f: FormDef) => f.sections.find((s): s is Of<'signatures'> => s.kind === 'signatures')!
const parts = (f: FormDef, d: Record<string, unknown>) => partsOn(f, d).map((s) => s.id)
/** Every item of its lists: the number, and the regulation where it has one. */
const items = (f: FormDef) => f.sections.flatMap((s) => (s.kind === 'checklist' ? s.items.map((x) => (x.ref ? `${x.no} ${x.ref}` : x.no)) : []))
/** The words that are printed of a form, whatever is filled in on it. */
const printed = (f: FormDef) =>
  f.sections
    .flatMap((s) => [
      s.title,
      ...('note' in s && s.note ? [s.note] : []),
      ...('key' in s && s.key ? [s.key] : []),
      ...(s.kind === 'fields' ? s.fields.flatMap((x) => [x.label, ...(x.options ?? [])]) : []),
      ...(s.kind === 'checklist' ? s.items.flatMap((x) => [x.text, x.ref ?? '']) : []),
      ...(s.kind === 'table' ? [...(s.groups ?? []).map(([g]) => g), ...s.columns.map((c) => c.label)] : []),
      ...(s.kind === 'signatures' ? [...s.roles, ...(s.one ? [s.one] : [])].flatMap((r) => [r.label, r.declaration ?? '']) : []),
      ...(s.kind === 'text' ? s.body : []),
    ])
    .join('\n')

/** A made-up house with a board, an inverter and a battery on circuits of their own, and a record of each of the two. */
function house(kw = 3.68): Project {
  const p = newProject('A house')
  Object.assign(p, { siteAddress: '14 Example Street', client: { ...p.client, name: 'Pat Lowe' } })
  const [b, l] = [p.buildings[0], p.buildings[0].levels[0]]
  addRoom(p, b.id, l.id, [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }], 'other', 'Garage')
  const at = (x: number): Placed => ({ buildingId: b.id, levelId: l.id, x, y: 1, h: 1.4, angle: 0 })
  const cu = addBoard(p, at(0.5))
  const [sun, store] = [addCircuit(p, cu.id, 'solar'), addCircuit(p, cu.id, 'battery')]
  const [inv, bat] = [addPoint(p, 'inverter', at(2), sun.id), addPoint(p, 'battery', at(3), store.id)]
  if (kw) inv.kw = kw
  addAsset(p, at(2), 'PV inverter', 'renewables', { make: 'Sunmade', model: 'S3680', serial: 'SM-1', pointId: inv.id, circuitId: sun.id })
  addAsset(p, at(3), 'Battery storage', 'renewables', { make: 'Cellar', model: 'C10', serial: 'C-7', pointId: bat.id, circuitId: store.id })
  return p
}
/** One more on the job, with what is given said on it. */
const made = (p: Project, id: string, data: Record<string, unknown> = {}, on: Partial<Certificate> = {}): Certificate => {
  const c = Object.assign(newCertificate(id, p, S), on)
  Object.assign(c.data, data)
  p.certificates.unshift(c)
  return c
}

describe('the six forms for a solar system', () => {
  it('have the parts there are to fill in, in the order that they are done in', () => {
    expect(PV.sections.map((s) => s.id)).toEqual(['client', 'installation', 'system', 'checks', 'related', 'visit', 'strings', 'next', 'sign'])
    expect(PV_ARRAY.sections.map((s) => s.id)).toEqual(['client', 'installation', 'visit', 'strings', 'result', 'sign'])
    expect(PV_INSPECT.sections.map((s) => s.id)).toEqual(['client', 'installation', 'visit', 'inArray', 'inShock', 'inAc', 'inLabels', 'inFixing', 'meter', 'result', 'sign'])
    expect(PV_CHECK.sections.map((s) => s.id)).toEqual(['client', 'installation', 'ckGeneral', 'ckFixing', 'ckShock', 'ckDc', 'ckAc', 'ckLabels', 'result', 'sign'])
    expect(PV_HANDOVER.sections.map((s) => s.id)).toEqual(['client', 'installation', 'system', 'yield', 'products', 'papers', 'mcsSays', 'plainSays', 'sign', 'guidance'])
    expect(SSEG.sections.map((s) => s.id)).toEqual(['operator', 'g98', 'g98ni', 'g99', 'g83', 'client', 'installation', 'owner', 'sources', 'commissioning', 'sign'])
  })

  it('have every box that the usual printed ones have, and those that were here before', () => {
    const who = ['clientName', 'clientPhone', 'clientEmail', 'clientAddress']
    const madeOf = ['pvRated', 'pvModules', 'pvInverter', 'pvStorage']
    expect(boxes(PV)).toEqual([
      ...who,
      ...['siteAddress', 'extent', 'pvVerify', 'visitDate', 'pvWhere', 'circuitsTested'],
      ...['pvRated', 'pvModules', 'pvInverter', 'pvAc', 'pvStorage', 'pvCommissioned', 'evDno', 'dno', 'mpan'],
      ...['refInspection', 'refTest', 'refArrayInspection', 'refArrayTest', 'stringsIn'],
      ...['instMft', 'instIrr'],
      ...['nextInterval', 'nextVisit', 'comments'],
    ])
    expect(boxes(PV_ARRAY)).toEqual([...who, 'siteAddress', 'extent', 'pvVerify', 'pvWhere', ...madeOf, 'visitDate', 'instMft', 'instIrr', 'testConditions', 'overall', 'defects', 'comments'])
    expect(boxes(PV_INSPECT)).toEqual([
      ...who,
      ...['siteAddress', 'extent', 'pvVerify', 'pvWhere', 'circuitsTested', ...madeOf],
      ...['visitDate', 'acInspected', 'refInspection'],
      ...['meterKind', 'meterSerial', 'meterReading'],
      ...['overall', 'nextInterval', 'nextVisit', 'defects', 'comments'],
    ])
    expect(boxes(PV_CHECK)).toEqual([...who, 'siteAddress', 'extent', 'pvWhere', ...madeOf, 'visitDate', 'overall', 'defects', 'comments'])
    expect(boxes(PV_HANDOVER)).toEqual([
      ...who,
      ...['siteAddress', 'extent', 'pvType', 'pvRated', 'pvAc', 'pvCommissioned'],
      ...['mcsIs', 'mcsNo', 'exportMpan', 'ofgemNo'],
      ...['pvYield', 'pvYieldBy', 'pvKk', 'pvShade', 'pvSelf'],
    ])
    expect(boxes(SSEG)).toEqual([
      ...['gUnder', 'dno', 'dnoOther', 'dnoRef'],
      ...['clientName', 'clientPhone', 'clientMobile', 'clientEmail', 'clientAddress'],
      ...['siteAddress', 'extent', 'mpan', 'genWhere', 'genIso'],
      ...['ownerIs', 'ownerName', 'ownerPhone', 'ownerMobile', 'ownerAddress'],
      ...['pvCommissioned', 'accreditation', 'diagramSent'],
    ])
  })

  it('have every line of their lists, with the regulation it goes by', () => {
    expect(items(PV)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)))
    expect(items(PV_INSPECT)).toEqual([
      ...['1.1 Section 712', '1.2', '1.3 712.512.1', '1.4 712.412.101', '1.5 712.521.101', '1.6 712.522', '1.7 712.431.101', '1.8 712.433', '1.9 712.533.101', '1.10 712.537.2.2.101', '1.11', '1.12 712.312.2'],
      ...['2.1 712.531.3.5.1', '2.2', '2.3 411.3.1.2', '2.4 712.54'],
      ...['3.1 712.537.2.101', '3.2 712.537.2', '3.3'],
      ...['4.1 514.1', '4.2 712.514.102', '4.3 537.2.6', '4.4 514.15.1', '4.5 514.9.1', '4.6', '4.7', '4.8'],
      ...['5.1', '5.2', '5.3', '5.4'],
    ])
    expect(items(PV_CHECK)).toEqual([
      ...Array.from({ length: 10 }, (_, i) => `1.${i + 1}`),
      ...['2.1', '2.2', '2.3', '2.4'],
      ...['3.1', '3.2', '3.3', '3.4', '3.5', '3.6'],
      ...['4.1', '4.2 712.537.2.2.101', '4.3', '4.4', '4.5'],
      ...['5.1', '5.2'],
      ...['6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7'],
    ])
    expect(list(PV_HANDOVER, 'papers')).toMatchObject({ pick: true, outcomes: ['✓'] })
    expect(list(PV_HANDOVER, 'papers')?.items).toHaveLength(15)
  })

  it('have every column of their tables, and call the same thing the same on both that list the strings', () => {
    expect(columns(PV, 'strings')).toEqual(['string', 'modules', 'voc', 'isc', 'irr', 'pol', 'irV', 'irPos', 'irNeg', 'notes'])
    expect(columns(PV_ARRAY, 'strings')).toEqual([
      ...['string', 'module', 'modules'],
      ...['vocStc', 'iscStc'],
      ...['devType', 'devRating', 'devVolts', 'devKa'],
      ...['cable', 'live', 'cpc', 'mppt'],
      ...['voc', 'isc', 'irr', 'pol'],
      ...['irV', 'irPos', 'irNeg'],
      ...['cont', 'works'],
      ...['inv', 'serial', 'invOk', 'loss'],
      'notes',
    ])
    for (const c of table(PV, 'strings')!.columns) expect(table(PV_ARRAY, 'strings')!.columns.find((x) => x.id === c.id)?.type, c.id).toBe(c.type)
    // what is on the plate and what was read are two things, and are called so
    const label = (id: string) => table(PV_ARRAY, 'strings')!.columns.find((c) => c.id === id)!.label
    expect([label('vocStc'), label('voc'), label('iscStc'), label('isc')]).toEqual(['Voc at STC (V)', 'Voc measured (V)', 'Isc at STC (A)', 'Isc measured (A)'])
    expect(columns(PV_HANDOVER, 'products')).toEqual(['item', 'desc', 'make', 'mcs', 'qty'])
    expect(table(PV_HANDOVER, 'products')).toMatchObject({ numbered: 'item' })
    expect(columns(SSEG, 'sources')).toEqual(['state', 'make', 'kw1', 'kw2', 'kw3', 'typeRef', 'source'])
  })

  it('put every reading of a string on one line of a page on its side, under headings that take in all of the columns', () => {
    const t = table(PV_ARRAY, 'strings')!
    expect(t.wide).toBe(true)
    expect(t.groups!.reduce((n, [, of]) => n + of, 0)).toBe(t.columns.length)
    // a heading of a narrow column stands on end, and one that lies has room for its words
    for (const c of t.columns) expect(!!c.upright, c.id).toBe((c.w ?? 0) <= 3 && c.id !== 'string')
  })

  it('have lost nothing that was asked for before', () => {
    const old = SECOND.pv!
    expect(boxes(old).filter((x) => !boxes(PV).includes(x))).toEqual([])
    for (const s of old.sections) {
      if (s.kind === 'checklist') expect(list(PV, s.id)?.items.map((x) => [x.no, x.text])).toEqual(s.items.map((x) => [x.no, x.text]))
      if (s.kind === 'table') for (const c of s.columns) expect(table(PV, s.id)?.columns.find((x) => x.id === c.id), c.id).toMatchObject({ id: c.id, label: c.label, ...(c.type ? { type: c.type } : {}) })
      if (s.kind === 'signatures') for (const r of s.roles) expect(signs(PV).roles.map((x) => x.id)).toContain(r.id)
    }
  })

  it('say the same check the same way on the inspection and on the check list', () => {
    const text = (f: FormDef, no: string) => f.sections.flatMap((s) => (s.kind === 'checklist' ? s.items : [])).find((x) => x.no === no)!.text
    for (const [a, b] of [['5.1', '2.2'], ['5.2', '2.3'], ['5.3', '2.1'], ['5.4', '2.4'], ['3.3', '5.1'], ['4.1', '6.2'], ['4.3', '6.6'], ['4.5', '6.1'], ['4.6', '6.4'], ['4.7', '6.3'], ['4.8', '6.7']]) expect(text(PV_INSPECT, a), `${a} and ${b}`).toBe(text(PV_CHECK, b))
  })

  it('go by the standards as they are now', () => {
    expect(OURS.map((f) => f.standard)).toEqual(['BS EN 62446-1 · BS 7671 Section 712', 'BS EN 62446-1 · BS 7671 Section 712', 'BS EN 62446-1 · BS 7671 Section 712', 'BS EN 62446-1 · BS 7671 Section 712', 'BS EN 62446-1 · BS 7671 Section 712', 'Engineering Recommendations G98 and G99'])
    // only a system that was put in under MCS says so, and there it is in the statement
    expect(printed({ ...PV_HANDOVER, sections: partsOn(PV_HANDOVER, { mcsIs: 'No' }) })).not.toMatch(/MIS 3002/)
    for (const f of OURS) {
      // the old edition had other numbers, and there is no 712.413, 712.444, 712.512.1.1 or 712.536 in this one
      expect(printed(f), f.id).not.toMatch(/2002\)|IEC 60364-7-712|712\.(413|444|536|512\.1\.1)|EN62446|invertor|mm2/)
      expect(printed(f), f.id).not.toMatch(/OFGEM|Feed-in Tariff pays|Guide to (the )?Installation/)
    }
    for (const f of [PV, PV_ARRAY]) for (const r of signs(f).roles) expect(r.declaration, r.id).toContain('BS EN 62446-1')
    for (const r of signs(PV).roles) expect(r.declaration, r.id).toMatch(/in accordance with BS 7671 and BS EN 62446-1/)
  })

  it('give a result to the three that report on something, and none to the ones that certify it', () => {
    for (const f of OURS) expect(boxes(f).includes('overall'), f.id).toBe(REPORTS.includes(f))
    for (const f of REPORTS) {
      expect(box(f, 'overall')).toMatchObject({ options: ['SATISFACTORY', 'UNSATISFACTORY'], need: 'should' })
      expect(verdictOf({ formId: f.id, data: { overall: 'UNSATISFACTORY' } })).toEqual({ label: 'UNSATISFACTORY', cls: 'bad' })
    }
  })

  it('offer no ready answer for anything that is read, looked at or decided on the day', () => {
    for (const f of OURS)
      for (const s of f.sections) {
        if (s.kind === 'fields') for (const x of s.fields) if (/^(overall|visit|pvVerify|nextVisit|pvCommissioned|inst|ref|meter|pvYield|pvRated|mcs|ofgem|diagram|acInspected|evDno|dno|mpan|extent)/.test(x.id)) expect(x.usual, `${f.id} ${x.id}`).toBeUndefined()
        if (s.kind === 'table') for (const x of s.columns) expect(x.usual, `${f.id} ${x.id}`).toBeUndefined()
        // what is there ready is only that something does not apply
        if (s.kind === 'checklist') for (const x of s.items) expect([undefined, 'N/A'], `${f.id} ${x.no}`).toContain(x.usual)
      }
  })

  it('have a place for every box, tick and column of the other software’s that is said to be one of theirs', () => {
    expect(THEIRS_SOLAR.map((k) => k.form).sort()).toEqual(OURS.map((f) => f.id).sort())
    for (const k of THEIRS_SOLAR) {
      const f = FORM[k.form]
      const has = (id: string): boolean => {
        const [what, part, no] = id.split(':')
        if (what === 'firm') return true
        if (what === 'chk') return !!list(f, part)?.items.some((x) => !no || x.no === no)
        if (what === 'sig') return part.split('+').every((r) => signs(f).roles.some((x) => x.id === r)) && ['name', 'position', 'signature', 'date', ...FIRM_PARTS.map(([x]) => x)].includes(no)
        if (what === 'tbl') return !!table(f, part)
        return id === 'number' || boxes(f).includes(id)
      }
      for (const l of k.lines) if (l.id) for (const id of l.id.startsWith('sig:') ? [l.id] : l.id.split('+')) expect(has(id), `${k.form} ${id}`).toBe(true)
      for (const l of k.lines) if (l.is) expect(box(f, l.id)?.options, `${k.form} ${l.id}`).toContain(l.is)
      for (const g of k.grids ?? []) {
        expect(has(g.to), `${k.form} ${g.to}`).toBe(true)
        for (const [, id] of g.cols ?? []) expect(columns(f, g.to.slice(4)), `${k.form} ${id}`).toContain(id)
        for (const [, no] of g.lines ?? []) expect(list(f, g.to.slice(4))?.items.map((x) => x.no), `${k.form} ${no}`).toContain(no)
      }
    }
  })
})

describe('what is there only where it applies', () => {
  it('is signed for by whoever designed and built a new system, and years later by whoever inspected and tested it', () => {
    const who = (pvVerify?: string) => rolesOn(signs(PV), { pvVerify }).map((r) => r.id)
    expect([who(), who('Initial verification'), who('Periodic verification')]).toEqual([['installer'], ['installer'], ['inspector']])
    // nobody signs then for the design of what was there already
    expect(signs(PV).roles.find((r) => r.id === 'inspector')?.declaration).not.toMatch(/design|construction/)
    const asked = (pvVerify: string) => askedFor(fields(PV), { pvVerify }).some((x) => x.id === 'visitDate')
    expect([asked('Initial verification'), asked('Periodic verification')]).toEqual([false, true])
    // nobody may know any more when an old one was put in, and everybody knows when they looked at it
    expect([box(PV, 'pvCommissioned')?.na, box(PV, 'visitDate')?.need]).toEqual([true, 'should'])
  })

  it('asks what has to be put right where the result is a bad one, and not of one that is as it should be', () => {
    for (const f of REPORTS) {
      const asked = (overall?: string) => askedFor(fields(f), { overall }).some((x) => x.id === 'defects')
      expect([asked(), asked('SATISFACTORY'), asked('UNSATISFACTORY')], f.id).toEqual([false, false, true])
      expect(box(f, 'defects'), f.id).toMatchObject({ ask: true, need: 'should' })
    }
  })

  it('asks how the energy of a year was worked out, and has nothing more to say of it where nobody did', () => {
    const about = (pvYield?: string) => askedFor(fields(PV_HANDOVER), { pvYield }).flatMap((x) => (/^pv(YieldBy|Kk|Shade|Self)$/.test(x.id) ? [x.id] : []))
    expect([about('3900'), about(), about('N/A')]).toEqual([['pvYieldBy', 'pvKk', 'pvShade', 'pvSelf'], ['pvKk', 'pvShade', 'pvSelf'], []])
    // a figure that is given has to say where it is from, and one that is not is asked for by itself
    const p = newProject('A house')
    const said = (data: Record<string, string>) => checkCertificate(PV_HANDOVER, { ...newCertificate('pv-handover', p, S), data }, p).flatMap((x) => (x.section === 'yield' ? [x.field] : []))
    expect([said({}), said({ pvYield: '3900' }), said({ pvYield: '3900', pvYieldBy: 'Other' }), said({ pvYield: 'N/A' })]).toEqual([['pvYield'], ['pvYieldBy'], [], []])
  })

  it('leaves out the strings of the certificate where they have a report of their own', () => {
    for (const d of [{}, { stringsIn: 'On this certificate' }]) expect(parts(PV, d)).toContain('strings')
    const [, own, none] = box(PV, 'stringsIn')!.options!
    const apart = parts(PV, { stringsIn: own })
    // with an inverter on each module there is no string to test
    expect(parts(PV, { stringsIn: none })).toEqual(apart)
    // and what they were tested with goes with them
    expect(PV.sections.map((s) => s.id).filter((x) => !apart.includes(x))).toEqual(['visit', 'strings'])
    // the quick way asks where they are, and on paper it is only there where somebody has said
    expect(box(PV, 'stringsIn')).toMatchObject({ ask: true, quiet: true })
    // the number of that report is asked for either way
    expect(box(PV, 'refArrayTest')?.when).toBeUndefined()
    // it is said before anybody comes to the readings
    const at = (id: string) => PV.sections.findIndex((s) => s.id === id || (s.kind === 'fields' && s.fields.some((x) => x.id === id)))
    expect(at('stringsIn')).toBeLessThan(at('instMft'))
    // whoever goes the quick way is asked for the tester, which waits for no other box
    expect([box(PV, 'instMft')?.quiet, box(PV, 'instMft')?.when]).toEqual([undefined, undefined])
  })

  it('asks for the number of the other report only where there is one, and nothing of a meter that is not there', () => {
    const asked = (d: Record<string, unknown>) => askedFor(fields(PV_INSPECT), d).map((x) => x.id)
    expect([asked({}).includes('refInspection'), asked({ acInspected: 'No' }).includes('refInspection'), asked({ acInspected: 'Yes' }).includes('refInspection')]).toEqual([false, false, true])
    expect(asked({ meterKind: 'None' })).not.toEqual(expect.arrayContaining(['meterSerial']))
    expect(asked({})).toEqual(expect.arrayContaining(['meterSerial', 'meterReading']))
  })

  it('speaks of MCS only for a system that was put in under it', () => {
    expect(parts(PV_HANDOVER, { mcsIs: 'Yes' })).toContain('mcsSays')
    expect(parts(PV_HANDOVER, { mcsIs: 'Yes' })).not.toContain('plainSays')
    for (const mcsIs of ['No', undefined]) {
      expect(parts(PV_HANDOVER, { mcsIs })).toContain('plainSays')
      expect(parts(PV_HANDOVER, { mcsIs })).not.toContain('mcsSays')
    }
    const says = (id: string) => PV_HANDOVER.sections.find((s): s is Of<'text'> => s.kind === 'text' && s.id === id)!.body.join(' ')
    expect(says('mcsSays')).toMatch(/MIS 3002.*IET Code of Practice/)
    expect(says('plainSays')).toMatch(/BS 7671 and BS EN 62446-1/)
    expect([askedFor(fields(PV_HANDOVER), { mcsIs: 'No' }).some((x) => x.id === 'mcsNo'), askedFor(fields(PV_HANDOVER), { mcsIs: 'Yes' }).some((x) => x.id === 'mcsNo')]).toEqual([false, true])
  })

  it('has the handover signed for the installation, the design and the testing, once where it is one person, and by the customer', () => {
    expect(signs(PV_HANDOVER).roles.map((r) => [r.id, !!r.firm])).toEqual([['installer', false], ['designer', true], ['verifier', true], ['customer', false]])
    for (const r of [...signs(PV_HANDOVER).roles.slice(0, 3), signs(PV_HANDOVER).one!]) expect(r.declaration, r.id).toContain('statement of compliance above')
  })

  it('cannot go out without what it covers, but for the two that list what was fitted', () => {
    expect(OURS.map((f) => [f.id, box(f, 'extent')?.need])).toEqual([['pv', 'must'], ['pv-array', 'must'], ['pv-inspect', 'must'], ['pv-check', 'must'], ['pv-handover', 'should'], ['sseg', 'should']])
    for (const f of OURS) expect(box(f, 'siteAddress')?.need, f.id).toBe('must')
  })

  it('has one notice for each of the recommendations, and what it says is right for that one', () => {
    const under = box(SSEG, 'gUnder')!
    expect(under).toMatchObject({ options: ['G98', 'G99', 'G98/NI', 'G99/NI', 'G83/2', 'G59/3'], usual: 'G98', need: 'must' })
    const says = (gUnder: string) => partsOn(SSEG, { gUnder }).flatMap((s) => (s.kind === 'text' ? [s.body.join(' ')] : []))
    for (const x of under.options!) expect(says(x), x).toHaveLength(1)
    expect(says('')).toEqual([])
    expect(says('G98')[0]).toMatch(/no later than 28 days after.*counting the day.*16 A a phase.*3\.68 kW a phase at 230 V.*G99/s)
    // it goes to the one network there is, which gives a little longer
    expect(says('G98/NI')[0]).toMatch(/Northern Ireland Electricity Networks.*within 30 days.*3\.68 kW/s)
    for (const x of ['G99', 'G99/NI']) expect(says(x)[0], x).toMatch(/agreed to beforehand.*within 28 days.*above 16 A a phase/s)
    for (const x of ['G83/2', 'G59/3']) expect(says(x)[0], x).toMatch(/27 April 2019.*28 days/s)
    expect(signs(SSEG).roles[0].declaration).toMatch(/Engineering Recommendation named in this notice.*Distribution Code/)
  })

  it('has every network operator of Great Britain and Northern Ireland to choose from, and asks for the name of one that is none of them', () => {
    expect(box(SSEG, 'dno')?.options).toEqual([
      'UK Power Networks',
      'National Grid Electricity Distribution',
      'Scottish and Southern Electricity Networks',
      'SP Energy Networks',
      'SP Electricity North West',
      'Northern Powergrid',
      'Northern Ireland Electricity Networks',
      'Independent network operator (IDNO)',
    ])
    const asked = (dno: string) => askedFor(fields(SSEG), { dno }).some((x) => x.id === 'dnoOther')
    expect([asked('Northern Powergrid'), asked('Independent network operator (IDNO)')]).toEqual([false, true])
    // each of the fourteen areas of Great Britain is given once
    const areas = box(SSEG, 'dno')!.hint!.split('whose area it is.')[1].match(/\b(1\d|2[0-3])\b/g)
    expect(areas?.sort()).toEqual(Array.from({ length: 14 }, (_, i) => String(10 + i)))
    // the last word on it is for the one place where the numbers are others again
    expect(box(SSEG, 'dno')!.hint).toMatch(/In Northern Ireland it is always Northern Ireland Electricity Networks\.$/)
  })

  it('asks who owns the generation only where that is not the customer', () => {
    const asked = (ownerIs: string) => askedFor(fields(SSEG), { ownerIs }).map((x) => x.id).filter((x) => /^owner(Name|Phone|Mobile|Address)$/.test(x))
    expect([asked('The customer'), asked('Somebody else')]).toEqual([[], ['ownerName', 'ownerPhone', 'ownerMobile', 'ownerAddress']])
  })

  it('finds nothing missing on a generator that is on another phase, or that was there already and has no reference to give', () => {
    const p = house()
    const said = (r: Record<string, string>) => checkCertificate(SSEG, { ...newCertificate('sseg', p, S), data: { [tblKey('sources')]: [r] } }, p).flatMap((x) => (x.section === 'sources' ? [x.text] : []))
    expect(said({ state: 'Existing', make: 'Sunmade S3680', kw2: '3.68', source: 'Solar PV' })).toEqual([])
    expect(said({ make: 'Sunmade S3680', kw2: '3.68' }).join(' ')).toMatch(/“New or existing”.*“Primary energy source”/)
    // one with no output at all is spoken of, and so is a new one with no reference
    const NEW = { state: 'New', source: 'Solar PV' }
    expect(said({ ...NEW, typeRef: 'SMADE/1/V1' })).toEqual(['Small-scale embedded generation (SSEG) at the site: one line has no kW under any phase.'])
    expect(said({ ...NEW, kw3: '3.68' })).toEqual(['Small-scale embedded generation (SSEG) at the site: one new line has no type test reference. The maker has it, and so does the Type Test Register.'])
    // both are asked for all the same
    for (const x of ['make', 'kw1', 'typeRef']) expect(table(SSEG, 'sources')!.columns.find((c) => c.id === x)?.ask, x).toBe(true)
  })
})

describe('starting one from the job', () => {
  it('says what the system is made of, where it is and what feeds it, on whichever of the six it is', () => {
    const p = house()
    const got = (id: string) => newCertificate(id, p, S).data
    for (const f of [PV, PV_ARRAY, PV_INSPECT, PV_CHECK]) expect(got(f.id), f.id).toMatchObject({ pvInverter: 'Sunmade S3680', pvStorage: 'Cellar C10' })
    for (const f of [PV, PV_INSPECT]) expect(got(f.id), f.id).toMatchObject({ circuitsTested: '1. Solar PV, 2. Battery storage' })
    expect(got('pv').pvAc).toBe('3.68')
    expect(got('sseg').genWhere).toMatch(/^Garage/)
    // there is a battery, and where the panels are is for somebody to say
    expect(got('pv-handover').pvType).toBe('Grid connected; With battery storage')
    for (const x of String(got('pv-handover').pvType).split('; ')) expect(box(PV_HANDOVER, 'pvType')?.options).toContain(x)
  })

  it('says nothing of the output of an inverter where nobody has put it in, nor of a battery that is not there', () => {
    const p = house(0)
    p.points = p.points.filter((x) => x.kind !== 'battery')
    p.assets = p.assets.filter((a) => a.model !== 'C10')
    const d = newCertificate('pv', p, S).data
    expect([d.pvAc, d.pvStorage]).toEqual([undefined, undefined])
    expect(newCertificate('pv-handover', p, S).data.pvType).toBeUndefined()
    expect(rows(newCertificate('sseg', p, S).data, 'sources').map((r) => [r.make, r.kw1, r.source])).toEqual([['Sunmade S3680', '', 'Solar PV']])
  })

  it('counts two of a kind, and gives a three-phase inverter a third on each phase', () => {
    const p = house(12)
    const inv = p.points.find((x) => x.kind === 'inverter')!
    p.supply.phases = 3
    p.circuits.find((c) => c.id === inv.circuitId)!.phase = '3P'
    addAsset(p, { ...inv, x: 3.5 }, 'PV inverter 2', 'renewables', { make: 'Sunmade', model: 'S3680', serial: 'SM-2' })
    expect(newCertificate('pv', p, S).data.pvInverter).toBe('2 × Sunmade S3680')
    const lines = rows(newCertificate('sseg', p, S).data, 'sources')
    expect(lines.map((r) => [r.make, r.kw1, r.kw2, r.kw3, r.source])).toEqual([['Sunmade S3680', '4', '4', '4', 'Solar PV'], ['Cellar C10', '', '', '', 'Battery storage'], ['Sunmade S3680', '', '', '', 'Solar PV']])
  })

  it('has the inverter on the line of its strings, what was fitted among the products, and what makes electricity on the notice', () => {
    const p = house()
    const strings = rows(newCertificate('pv-array', p, S).data, 'strings')
    expect(strings.map((r) => [r.inv, r.serial])).toEqual([['Sunmade S3680', 'SM-1']])
    const products = rows(newCertificate('pv-handover', p, S).data, 'products')
    expect(products.map((r) => [r.desc, r.make ?? '', r.qty ?? ''])).toEqual([['Solar PV modules', '', ''], ['Inverter', 'Sunmade S3680', '1'], ['Array mounting system', '', ''], ['Battery storage', 'Cellar C10', '1'], ['Generation meter', '', '']])
    const sources = rows(newCertificate('sseg', p, S).data, 'sources')
    expect(sources.map((r) => [r.make, r.kw1, r.source])).toEqual([['Sunmade S3680', '3.68', 'Solar PV'], ['Cellar C10', '', 'Battery storage']])
    // whether it is new, and every reading, is for whoever was there to say
    for (const r of [...strings, ...sources]) for (const k of ['state', 'typeRef', 'voc', 'isc', 'pol', 'irPos', 'irNeg', 'invOk', 'loss', 'works', 'cont']) expect(blank(r[k]), k).toBe(true)
  })

  it('takes nothing that is said of one circuit on other forms, such as where that was isolated', () => {
    const p = house()
    const sun = p.circuits.find((c) => c.kind === 'solar')!
    for (const f of OURS) expect(circuitValues(f, p, sun.id), f.id).toEqual({})
    // where the board is does not say where the network operator finds the isolator
    const d = newCertificate('sseg', p, S, { of: sun.id }).data
    expect([d.genIso, d.genWhere]).toEqual([undefined, newCertificate('sseg', p, S).data.genWhere])
  })

  it('has nothing left to put in once it is made, and says nothing twice when it is opened again', () => {
    const p = house()
    for (const f of [PV_INSPECT, PV_ARRAY, PV_CHECK, PV, SSEG, PV_HANDOVER]) {
      const c = newCertificate(f.id, p, S, { from: earlierOn(p, f.id)[0] })
      p.certificates.unshift(c)
      expect(planSize(planPull(f, c, p, S)), f.id).toBe(0)
    }
  })

  it('asks for little on a new one, and never says that something has been done', () => {
    const p = house()
    for (const f of OURS) {
      const c = newCertificate(f.id, p, S)
      expect(c.data.siteAddress, f.id).toBeTruthy()
      expect(Object.keys(c.data).filter((k) => k.startsWith('chk:')), f.id).toEqual([])
      expect(checkCertificate(f, c, p).filter((x) => x.level === 'error').length, f.id).toBeLessThanOrEqual(5)
      // what the quick way puts in by itself is only what nearly always holds, and that something does not apply
      const { data, put } = fillUsual(f, c)
      expect(put.every((k) => !k.startsWith('chk:') || data[k] === 'N/A'), f.id).toBe(true)
      expect(put.filter((k) => !k.startsWith('chk:')).every((k) => ['nextInterval', 'comments', 'gUnder', 'ownerIs', 'pvType'].includes(k)), `${f.id} ${put.join()}`).toBe(true)
    }
  })
})

describe('how one of them fills in the next', () => {
  const SAID = { extent: 'Ten panels and an inverter', pvWhere: 'Rear roof', pvRated: '4.3', pvModules: '10 × Brightside B430', pvVerify: 'Initial verification', visitDate: '2026-05-04', overall: 'SATISFACTORY' }

  it('has the system and the place on the next one, and nothing that was found', () => {
    const p = house()
    const from = made(p, 'pv-inspect', { ...SAID, meterSerial: 'M-1', meterReading: '3' })
    for (const id of ['pv', 'pv-array', 'pv-check']) {
      expect(earlierOn(p, id)[0]?.id, id).toBe(from.id)
      const d = newCertificate(id, p, S, { from }).data
      expect(d, id).toMatchObject({ extent: SAID.extent, pvWhere: SAID.pvWhere, pvRated: SAID.pvRated, pvModules: SAID.pvModules })
      for (const k of ['pvVerify', 'visitDate', 'overall']) expect(d[k], `${id} ${k}`).toBeUndefined()
    }
    // the meter is the same one years later, and stands at something else
    const again = copyCert(from, PV_INSPECT, { details: true, schedule: true, results: false, obs: false }, p, S).data
    expect([again.meterSerial, again.meterReading]).toEqual(['M-1', undefined])
  })

  it('has what was only typed on one of them on all of the others, whichever of them was made last', () => {
    const p = house(0)
    made(p, 'pv', { pvRated: '4.3', pvModules: '10 × Brightside B430', pvAc: '3.68', pvWhere: 'Rear roof', pvCommissioned: today() })
    const next = (id: string) => {
      const c = newCertificate(id, p, S, { from: earlierOn(p, id)[0] })
      p.certificates.unshift(c)
      return c
    }
    // the inverter is drawn and has a maker, and what it puts out was only said on the certificate
    const notice = next('sseg')
    expect(notice.data.pvCommissioned).toBe(today())
    expect(rows(notice.data, 'sources').map((r) => [r.make, r.kw1])).toEqual([['Sunmade S3680', '3.68'], ['Cellar C10', '']])
    // the notice has no box for the rated power, and the others are started from it all the same
    expect(earlierOn(p, 'pv-handover')[0].id).toBe(notice.id)
    const handed = next('pv-handover')
    expect(handed.data).toMatchObject({ pvRated: '4.3', pvAc: '3.68', pvCommissioned: today() })
    expect(rows(handed.data, 'products').slice(0, 2).map((r) => [r.desc, r.make, r.qty])).toEqual([['Solar PV modules', 'Brightside B430', '10'], ['Inverter', 'Sunmade S3680', '1']])
    const tested = next('pv-array')
    expect(tested.data).toMatchObject({ pvRated: '4.3', pvModules: '10 × Brightside B430', pvWhere: 'Rear roof' })
    // the job itself has nothing for some of it, and does not ask for it to be taken out again
    for (const c of [notice, handed, tested]) expect(planSize(planPull(FORM[c.formId], c, p, S)), c.formId).toBe(0)
  })

  it('goes by the register for who made what is drawn, and by the certificate where there is nothing there', () => {
    const p = house()
    made(p, 'pv', { pvInverter: 'Sunmade S5000', pvAc: '5' })
    const first = () => rows(newCertificate('sseg', p, S).data, 'sources')[0]
    expect(first()).toMatchObject({ make: 'Sunmade S3680', kw1: '3.68' })
    p.assets = []
    expect(first()).toMatchObject({ rid: p.points.find((x) => x.kind === 'inverter')!.id, make: 'Sunmade S5000', kw1: '3.68' })
  })

  it('counts the panels only where that is known: one record may be for all of them', () => {
    const p = house()
    const panels = () => addAsset(p, { ...p.points[0], x: 1 }, 'Solar panels', 'renewables', { make: 'Brightside', model: 'B430' })
    const line = () => rows(newCertificate('pv-handover', p, S).data, 'products')[0]
    panels()
    expect([line().make, line().qty]).toEqual(['Brightside B430', ''])
    panels()
    expect([line().make, line().qty]).toEqual(['Brightside B430', '2'])
    expect(newCertificate('pv', p, S).data.pvModules).toBe('2 × Brightside B430')
  })

  it('has the inverter and the battery from there as well, where nothing is drawn', () => {
    const told = (data: Record<string, unknown>, id: string) => {
      const p = newProject('A house')
      made(p, 'pv', data)
      return newCertificate(id, p, S).data
    }
    const lines = (data: Record<string, unknown>) => rows(told(data, 'sseg'), 'sources').map((r) => [r.make, r.kw1, r.source])
    expect(lines({ pvInverter: 'Sunmade x3', pvAc: '3.68', pvStorage: 'Cellar C10' })).toEqual([['Sunmade x3', '3.68', 'Solar PV'], ['Cellar C10', '', 'Battery storage']])
    // how much each of two puts out was not said
    expect(lines({ pvInverter: '2 x Sunmade S3680', pvAc: '7.36', pvStorage: 'None' })).toEqual([['Sunmade S3680', '', 'Solar PV'], ['Sunmade S3680', '', 'Solar PV']])
    expect(told({ pvStorage: 'Cellar C10' }, 'pv-handover').pvType).toBe('Grid connected; With battery storage')
    expect(told({ pvStorage: 'N/A' }, 'pv-handover').pvType).toBeUndefined()
    expect(rows(told({ pvModules: 'Brightside B430 x 12' }, 'pv-handover'), 'products')[0]).toMatchObject({ desc: 'Solar PV modules', make: 'Brightside B430', qty: '12' })
    expect(rows(told({ pvInverter: 'Sunmade S3680' }, 'pv-array'), 'strings').map((r) => [r.inv, r.voc])).toEqual([['Sunmade S3680', '']])
  })

  it('leaves what is on one of them as it was put there, whatever another says since', () => {
    const p = house()
    const first = made(p, 'pv', { pvRated: '4.3', pvModules: '10 × Brightside B430', pvCommissioned: today() })
    made(p, 'pv-array')
    const handed = newCertificate('pv-handover', p, S)
    p.certificates.unshift(handed)
    const offered = (f: FormDef, c: Certificate) => planSize(planPull(f, c, p, S))
    Object.assign(handed.data, { pvRated: '4.7', pvType: 'Grid connected; With battery storage; On the roof' })
    rows(handed.data, 'products')[0].make = 'Brightside B470'
    first.data.pvRated = '4.4'
    expect(offered(PV_HANDOVER, handed)).toBe(0)
    // the readings are kept on the certificate, though there is a report of them
    first.data.stringsIn = 'On this certificate'
    first.data.refArrayTest = newCertificate('pv', p, S).data.refArrayTest
    expect(planPull(PV, first, p, S).diffs).toEqual([])
    // it is not taken off again when the one that it came from is
    p.certificates = [handed]
    handed.data.pvRated = '4.3'
    expect(planPull(PV_HANDOVER, handed, p, S).diffs.map((x) => (x.at.kind === 'field' ? x.at.id : ''))).toEqual([])
  })

  it('offers what has been put on another since to one that has nothing there', () => {
    const p = house()
    const handed = made(p, 'pv-handover')
    made(p, 'pv', { pvRated: '4.3', pvCommissioned: today() })
    expect(planPull(PV_HANDOVER, handed, p, S).fills.map((x) => (x.at.kind === 'field' ? [x.at.id, x.to] : []))).toEqual([['pvRated', '4.3'], ['pvCommissioned', today()]])
  })

  it('takes the day of commissioning only from this work, and not from the inspection of a system that has been there for years', () => {
    const p = house()
    made(p, 'pv', { pvVerify: 'Periodic verification', pvCommissioned: addMonths(today(), -60), pvRated: '2.1' })
    const d = newCertificate('sseg', p, S).data
    expect(d.pvCommissioned).toBeUndefined()
    expect(newCertificate('pv-handover', p, S).data).toMatchObject({ pvRated: '2.1' })
  })

  it('has the strings on the next report of them, and none of their readings', () => {
    const p = house()
    const line = { string: '1', module: 'Brightside B430', modules: '10', vocStc: '37.5', iscStc: '14.3', cable: 'H1Z2Z2-K', live: '4', inv: 'Sunmade S3680', serial: 'SM-1', voc: '386', isc: '5.1', irr: '380', pol: '✓', irV: '500', irPos: '>999', irNeg: '>999', cont: '✓', works: '✓', invOk: '✓', loss: '✓', notes: 'Shaded at four' }
    const from = made(p, 'pv-array', { [tblKey('strings')]: [line] })
    const [next] = rows(newCertificate('pv-array', p, S, { from }).data, 'strings')
    expect(next).toMatchObject({ string: '1', module: line.module, modules: '10', vocStc: '37.5', iscStc: '14.3', cable: line.cable, live: '4', inv: line.inv, serial: 'SM-1' })
    for (const k of ['voc', 'isc', 'irr', 'pol', 'irV', 'irPos', 'irNeg', 'cont', 'works', 'invOk', 'loss', 'notes']) expect(next[k], k).toBe('')
    // nor on a certificate, where some of them would be out of sight
    const [plain] = rows(copyCert(from, PV, { details: true, schedule: true, results: false, obs: false }, p, S).data, 'strings')
    expect(Object.entries(plain).filter(([, v]) => v === '✓')).toEqual([])
  })

  it('keeps its strings with their readings where it was begun on the wrong one of the two', () => {
    const p = house()
    const line = { string: '1', modules: '10', voc: '386', isc: '5.1', irr: '380', pol: '✓', irV: '500', irPos: '>999', irNeg: '>999', notes: 'Shaded at four' }
    p.certificates = [made(p, 'pv', { [tblKey('strings')]: [line] })]
    const { id } = p.certificates[0]
    p.certificates[0].status = 'draft'
    changeForm(p, id, newCertificate('pv-array', p, S), PV, PV_ARRAY)
    expect(p.certificates[0]).toMatchObject({ id, formId: 'pv-array' })
    expect(rows(p.certificates[0].data, 'strings')).toEqual([expect.objectContaining(line)])
    // and the other way about, without what is only asked for there
    rows(p.certificates[0].data, 'strings')[0].cable = 'H1Z2Z2-K'
    changeForm(p, id, newCertificate('pv', p, S), PV_ARRAY, PV)
    expect(rows(p.certificates[0].data, 'strings')).toEqual([line])
  })

  it('says nothing on the next one of what was handed over with the last, nor has the numbers that were given for that work', () => {
    const p = house()
    const papers = Object.fromEntries(['1', '6', '15'].map((no) => [chkKey('papers', no), '✓']))
    const again = (f: FormDef, data: Record<string, unknown>) => copyCert(made(p, f.id, data), f, { details: true, schedule: true, results: false, obs: false }, p, S).data
    const handed = again(PV_HANDOVER, { ...papers, mcsIs: 'Yes', mcsNo: 'MCS-1', exportMpan: '23 1', ofgemNo: 'F-1' })
    expect(handed).toMatchObject({ mcsIs: 'Yes', exportMpan: '23 1', ofgemNo: 'F-1' })
    expect([handed.mcsNo, ...Object.keys(handed).filter((k) => k.startsWith('chk:'))]).toEqual([undefined])
    const told = again(SSEG, { gUnder: 'G99', dno: 'Northern Powergrid', dnoRef: 'R-1' })
    expect([told.gUnder, told.dno, told.dnoRef]).toEqual(['G99', 'Northern Powergrid', undefined])
  })

  it('gives the certificate the numbers of the reports that go with it, and leaves the strings to theirs', () => {
    const p = house()
    const [looked, tested] = [made(p, 'pv-inspect'), made(p, 'pv-array')]
    const c = newCertificate('pv', p, S)
    expect(c.data).toMatchObject({ refArrayInspection: looked.number, refArrayTest: tested.number })
    expect(parts(PV, c.data)).not.toContain('strings')
    expect(box(PV, 'stringsIn')?.options).toContain(c.data.stringsIn)
    // with no report of them they are on the certificate, as they always were
    p.certificates = [looked]
    const alone = newCertificate('pv', p, S)
    expect([alone.data.refArrayTest, alone.data.stringsIn]).toEqual([undefined, undefined])
    expect(parts(PV, alone.data)).toContain('strings')
  })

  it('leaves the readings that are on the certificate where they are when a report of the strings is made after it', () => {
    const p = house()
    const c = made(p, 'pv', { [tblKey('strings')]: [{ string: '1', modules: '10', voc: '386', isc: '5.1' }] })
    made(p, 'pv-array')
    const plan = planPull(PV, c, p, S)
    expect([...plan.fills, ...plan.diffs].map((x) => (x.at.kind === 'field' ? x.at.id : ''))).not.toContain('stringsIn')
  })

  it('takes no number from a report of years ago, on the certificate or from the last one', () => {
    const p = house()
    const old = `${addMonths(today(), -48)}T09:00:00.000Z`
    const was = made(p, 'pv', { ...SAID, refInspection: 'EIC-1', refTest: 'EIC-1', refArrayInspection: 'PVI-1', refArrayTest: 'PVA-1', stringsIn: 'In a report of their own' }, { created: old })
    made(p, 'pv-inspect', {}, { created: old })
    made(p, 'pv-array', {}, { created: old })
    const d = newCertificate('pv', p, S, { from: was }).data
    for (const k of ['refInspection', 'refTest', 'refArrayInspection', 'refArrayTest', 'stringsIn', 'pvVerify']) expect(d[k], k).toBeUndefined()
    expect(d.pvModules).toBe(SAID.pvModules)
    // nor anything of the system, unless the new one is started from it
    for (const k of ['pvModules', 'pvRated', 'pvWhere']) expect(newCertificate('pv', p, S).data[k], k).toBeUndefined()
  })

  it('has the same generation on the next notice, with whether it is new to be said again', () => {
    const p = house()
    p.points = p.points.filter((x) => x.kind !== 'inverter' && x.kind !== 'battery')
    p.assets = []
    const from = made(p, 'sseg', { gUnder: 'G98', dno: 'Northern Powergrid', mpan: '23 0000 0000 000', pvCommissioned: '2024-05-04', [tblKey('sources')]: [{ state: 'New', make: 'Sunmade S3680', kw1: '3.68', typeRef: 'SM/1', source: 'Solar PV' }] })
    const d = newCertificate('sseg', p, S, { from }).data
    expect(d).toMatchObject({ gUnder: 'G98', dno: 'Northern Powergrid', mpan: '23 0000 0000 000' })
    expect(d.pvCommissioned).toBeUndefined()
    expect(rows(d, 'sources')[0]).toMatchObject({ state: '', make: 'Sunmade S3680', kw1: '3.68', typeRef: 'SM/1', source: 'Solar PV' })
  })
})

describe('a template of one', () => {
  it('holds how a firm fills it in, and nothing of the one system', () => {
    expect(templateData(PV, { pvModules: 'Brightside B430', nextInterval: '5 years', evDno: 'Yes', stringsIn: 'In a report of their own', pvWhere: 'Rear roof', circuitsTested: '1. Solar PV', refTest: 'EIC-1', refArrayTest: 'PVA-1' }, ALL_PARTS)).toEqual({ pvModules: 'Brightside B430', nextInterval: '5 years' })
    expect(templateData(PV_HANDOVER, { mcsIs: 'Yes', mcsNo: 'MCS-1', exportMpan: '1', ofgemNo: '2', pvYield: '3900', pvKk: '945', pvShade: '1', pvSelf: '2000', pvYieldBy: 'The MCS method' }, ALL_PARTS)).toEqual({ mcsIs: 'Yes', pvYieldBy: 'The MCS method' })
    expect(templateData(SSEG, { gUnder: 'G98', accreditation: 'MCS certified', dnoRef: 'R-1', mpan: '1', genWhere: 'Loft', genIso: 'Hall', diagramSent: 'Yes', clientMobile: '1', ownerName: 'Jo Fields' }, ALL_PARTS)).toEqual({ gUnder: 'G98', accreditation: 'MCS certified' })
  })
})

describe('the front of one', () => {
  it('has what is wanted of it first: how much, when, and how it came out', () => {
    const front = (id: string, data: Record<string, unknown>) => frontOf({ ...newCertificate(id, house(), S), data }).facts.map(([k, v]) => `${k}: ${v}`)
    expect(front('pv', { pvRated: '4.3', pvCommissioned: '2026-05-04' })).toEqual(expect.arrayContaining(['Rated power: 4.3 kWp', 'Commissioned: 4 May 2026']))
    // of one that was looked at years later, the day of that
    expect(front('pv', { pvVerify: 'Periodic verification', visitDate: '2026-05-04', pvCommissioned: 'N/A', nextInterval: '5 years' })).toEqual(['Inspected: 4 May 2026', 'Next inspection by: 4 May 2031'])
    expect(front('pv', { pvVerify: 'Initial verification', pvCommissioned: 'N/A' })).toEqual([])
    expect(front('pv-array', { visitDate: '2026-05-04', [tblKey('strings')]: [{ string: '1' }, { string: '2' }] })).toEqual(expect.arrayContaining(['Tested: 4 May 2026', 'Strings: 2']))
    expect(front('pv-inspect', { visitDate: '2026-05-04', nextInterval: '5 years' })).toEqual(expect.arrayContaining(['Inspected: 4 May 2026', 'Next inspection by: 4 May 2031']))
    expect(front('sseg', { pvCommissioned: '2026-05-04', mpan: '23 0000' })).toEqual(expect.arrayContaining(['Commissioned: 4 May 2026', 'MPAN: 23 0000']))
  })
})
