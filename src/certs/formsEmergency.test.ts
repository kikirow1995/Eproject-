// What the six certificates for emergency lighting have on them, what comes and goes, and what they start with.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { addAssetOfType, putOnRegister } from '../model/site'
import { defaultSettings } from '../model/store'
import type { Certificate, Placed, Point, Project } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { FORM, layoutOf, onNewest } from './forms'
import { frontOf } from './front'
import { copyCert, issueCert } from './life'
import { nextDue } from './due'
import { LAID } from './names'
import { asksOn } from './quickLines'
import { keepInStep } from './quickOffers'
import { putUsual, quickSteps } from './quickSteps'
import { askedFor, chkKey, partsOn, rows, sigKey, str, tblKey, type CheckItem, type FormDef, type Row, type SectionDef } from './schema'
import { asOne, signAs } from './signing'
import { ALL_PARTS, templateData } from './templates'
import { THEIRS_EMERGENCY } from './theirsEmergency'

const S = defaultSettings()
const SIX = ['el-completion', 'el-small', 'el-existing', 'el-monthly', 'el-periodic', 'el-devices']
type Kind = SectionDef['kind']
const part = <K extends Kind>(f: FormDef, id: string, kind: K) => {
  const s = f.sections.find((x) => x.id === id && x.kind === kind)
  if (!s) throw new Error(`${f.id} has no ${kind} called ${id}`)
  return s as Extract<SectionDef, { kind: K }>
}
const items = (formId: string, id: string): CheckItem[] => part(FORM[formId], id, 'checklist').items.filter((x) => !x.head)
const boxesOn = (formId: string, id: string, data: Record<string, unknown>) => askedFor(part(FORM[formId], id, 'fields').fields, data).map((f) => f.id)
const at = (p: Project, x: number): Placed => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y: 1, h: 2.2, angle: 0 })
/** A job with two emergency lights on it and an exit sign, one of them with a name of its own. */
const lit = (): Project => {
  const p = buildDemo()
  p.points = p.points.filter((x) => x.kind !== 'emergency-light' && x.kind !== 'exit-sign')
  p.certificates = []
  const add = (kind: Point['kind'], x: number, label = '') => p.points.push({ id: `el${x}`, kind, label, ...at(p, x) } as Point)
  add('emergency-light', 1)
  add('exit-sign', 2)
  add('emergency-light', 3, 'Twin spot')
  return p
}

describe('what each of them asks', () => {
  it('has every box, by the part it is in', () => {
    const boxes = (id: string) => Object.fromEntries(FORM[id].sections.flatMap((s) => (s.kind === 'fields' && s.id !== 'client' ? [[s.id, s.fields.map((f) => f.id).join(' ')]] : [])))
    const system = 'elType elDuration elCount elMode elModeOther'
    expect(boxes('el-completion')).toEqual({ installation: 'siteAddress extent workIs', system: `${system} deviations`, next: 'nextInterval nextVisit', related: 'photometric related' })
    expect(boxes('el-small')).toEqual({ installation: 'siteAddress extent workIs', system, next: 'defects nextInterval nextVisit', related: 'photometric related' })
    expect(boxes('el-existing')).toEqual({ installation: 'siteAddress extent', system, next: 'defects nextInterval nextVisit', related: 'photometric related' })
    expect(boxes('el-monthly')).toEqual({ installation: 'siteAddress extent', system, visit: 'visitDate onBattery', findings: 'overall defects comments', next: 'nextInterval nextVisit' })
    expect(boxes('el-periodic')).toEqual({
      installation: 'siteAddress extent',
      system: `${system} autoTest commissioned systemMaker systemMakerPhone systemInstaller systemInstallerPhone modifiedSince deviations`,
      visit: 'visitDate testType testTypeOther',
      findings: 'overall systemOperational defects',
      next: 'nextInterval nextVisit',
    })
    expect(boxes('el-devices')).toEqual({ installation: 'siteAddress extent', system, findings: 'comments' })
  })

  it('has every column of every table', () => {
    const tables = (id: string) => Object.fromEntries(FORM[id].sections.flatMap((s) => (s.kind === 'table' ? [[s.id, s.columns.map((c) => c.id).join(' ')]] : [])))
    const deviations = 'decl clause detail'
    expect(tables('el-completion')).toEqual({ luminaires: 'ref location type func duration notes', deviations })
    expect(tables('el-small')).toEqual({ deviations })
    expect(tables('el-existing')).toEqual({ deviations })
    expect(tables('el-monthly')).toEqual({ fittings: 'ref location type normal charge lamp minutes notes' })
    expect(tables('el-periodic')).toEqual({ luminaires: 'ref location type func duration notes date test which', faults: 'ref failed location safeguard rectify repaired' })
    expect(tables('el-devices')).toEqual({ fittings: 'ref location type lampType mode switchNo switchWhere' })
  })

  it('is signed by whoever answers for it, and another firm can sign for a part of the full one', () => {
    const roles = (id: string) => part(FORM[id], 'sign', 'signatures').roles
    expect(Object.fromEntries(SIX.map((id) => [id, roles(id).map((r) => r.id).join(' ')]))).toEqual({
      'el-completion': 'conformity design install verify',
      'el-small': 'conformity verify',
      'el-existing': 'conformity verify',
      'el-monthly': 'engineer',
      'el-periodic': 'engineer customer',
      'el-devices': 'engineer',
    })
    expect(roles('el-completion').every((r) => r.firm)).toBe(true)
  })

  it('is signed once where the same person did all of it, and says there everything that the separate ones say', () => {
    const sam = { id: 'e', name: 'Sam Carter', position: 'Electrician', signature: 'data:image/png;base64,AAAA' }
    for (const id of ['el-completion', 'el-small', 'el-existing']) {
      const sec = part(FORM[id], 'sign', 'signatures')
      const ids = sec.roles.map((r) => r.id)
      const data: Record<string, unknown> = {}
      signAs(data, ids, sam, 'Carter Electrical', '2026-03-02')
      const one = asOne(sec, data)
      expect(one?.ids, id).toEqual(ids)
      const said = `${one?.role.label} ${one?.role.declaration}`
      for (const by of ['BS 5266-1:2025', 'BS EN 1838:2024', 'BS EN 50172:2024', 'the best of my/our knowledge and belief', 'except for the deviations listed']) expect(said, id).toContain(by)
      // somebody else for a part of it, and each is there by itself again
      data[sigKey(ids[1], 'name')] = 'Alex Reed'
      expect(asOne(sec, data), id).toBeUndefined()
    }
    const says = (id: string) => part(FORM[id], 'sign', 'signatures').one?.declaration ?? ''
    for (const of of ['the design', 'the installation', 'the verification', 'inspected and tested', 'BS 7671']) expect(says('el-completion')).toContain(of)
    for (const id of ['el-small', 'el-existing']) expect(says(id), id).toContain('went through the compliance checklist')
  })

  it('goes by the standards as they are now', () => {
    for (const id of SIX) {
      expect(FORM[id].standard, id).toBe('BS 5266-1:2025 · BS EN 1838:2024 · BS EN 50172:2024')
      const said = JSON.stringify(FORM[id])
      expect(said, id).not.toMatch(/5266-1:20(0|1)|5266-8|1838:(1999|2013)|50172:2004/)
    }
  })

  it('has a result where something was tested, and none where something is certified or only listed', () => {
    const options = (id: string) => FORM[id].sections.flatMap((s) => (s.kind === 'fields' ? s.fields.filter((f) => f.id === 'overall').map((f) => f.options) : []))
    for (const id of ['el-monthly', 'el-periodic']) expect(options(id), id).toEqual([['SATISFACTORY', 'UNSATISFACTORY']])
    for (const id of ['el-completion', 'el-small', 'el-existing', 'el-devices']) expect(options(id), id).toEqual([])
  })
})

describe('the clause that each line comes from', () => {
  const clauses = (formId: string, id: string) => items(formId, id).map((x) => `${x.no}: ${x.ref}`)

  it('on the design', () => {
    expect(clauses('el-completion', 'design')).toEqual([
      ...['D1: 4.2', 'D2: 5.2.9', 'D3: 6.7'],
      ...[...'abcdefghijkl'].map((x) => `D4${x}: 5.2.8.1`),
      ...['D5: 6.3', 'D6a: 5.2.8.3', 'D6b: 5.2.8.4', 'D6c: 5.2.8.5', 'D6d: 5.2.8.6', 'D6e: 5.2.8.7', 'D7: 6.7.3', 'D8: 10.6; 10.7; Clause 11', 'D9: 5.2.5; 5.2.6; 5.2.7', 'D10: 5.3.2'],
    ])
  })
  it('on the installation', () => {
    expect(clauses('el-completion', 'install')).toEqual(['IN1: Clause 6', 'IN2: 6.1', 'IN3: 6.4', 'IN4: 6.4', 'IN5a: 5.2.9.1', 'IN5b: 5.2.9.2', 'IN6: 8.2', 'IN7: 8.3.5', 'IN8: 8.2.12', 'IN9: 8.3.3', 'IN10: Clause 11', 'IN11: Clause 8'])
  })
  it('on the verification, and on what is asked besides where some of it was there before', () => {
    expect(clauses('el-completion', 'verify')).toEqual(['V1: 4.2', 'V2: 8.3.3', 'V3: 5.2.9', 'V4: Clause 5', 'V5: 6.7.1', 'V6: 6.7.1', 'V7: Clause 12', 'V8: Clause 12', 'V9: Clause 12', 'V10: 8.2', 'V11: 8.2.6', 'V12: 10.6; 10.7; Clause 11'])
    expect(clauses('el-completion', 'existing')).toEqual(['V13: 10.7; Clause 12', 'V14: Clause 11', 'V15: Clause 12', 'V16: Clause 6'])
  })
  it('on the one list of a small new one, with whom each is for', () => {
    expect(items('el-small', 'compliance').map((x) => `${x.no}: ${x.ref} (${x.who})`)).toEqual([
      ...['1: 4.2 (D, V)', '2: 6.7 (D, V)', '3: 6.7 (D, V)', '4: Clause 11 (D, V)', '5: Clause 11 (D, I, V)'],
      ...['6: 4.1; 5.2.8 (D, I, V)', '7: 5.2.8 (D, I, V)', '8: 5.2.8 (D, I, V)', '9: 5.2.2 (D, I, V)', '10: 5.2.9 (D, I, V)', '11: 6.1 (D, I, V)', '12: 6.3 (D, V)', '13: 6.4 (I, V)', '14: 5.2.8.5; 5.2.8.6 (D, V)'],
      ...['15: 6.7 (D, I, V)', '16: 6.7 (D, I, V)', '17: 6.7 (D, I, V)', '18: Clause 8 (I, V)', '19: 8.2.12 (D, I, V)'],
      ...['20: 8.3.3 (D, I, V)', '21: 8.3.3 (D, I, V)', '22: 8.3.3 (D, I, V)', '23: 8.3.3 (D, I, V)', '24: 10.7 (D, V)'],
      ...['25: Clause 12 (D, I, V)', '26: 10.7 (D, I, V)', '27: 10.7 (D, I, V)'],
    ])
  })
  it('is the same list where it was there already, but for three more and for who sees that they are high enough', () => {
    const [small, old] = ['el-small', 'el-existing'].map((id) => items(id, 'compliance'))
    const words = (list: CheckItem[]) => new Map(list.map((x) => [x.text, `${x.ref} (${x.who})`]))
    const [here, there] = [words(small), words(old)]
    expect(old.map((x) => x.no)).toEqual(Array.from({ length: 30 }, (_, i) => String(i + 1)))
    expect(old.filter((x) => !here.has(x.text)).map((x) => `${x.no}: ${x.ref} (${x.who})`)).toEqual(['10: 10.3 (D, I, V)', '20: 8.2.1 (D, I, V)', '22: 7.2 (D, I, V)'])
    expect(small.filter((x) => there.get(x.text) !== here.get(x.text)).map((x) => [x.no, x.who, old.find((y) => y.text === x.text)?.who])).toEqual([['13', 'I, V', 'D, V']])
  })
  it('is in a column of its own, and the letters in it are explained', () => {
    for (const [id, list] of [['el-completion', 'design'], ['el-completion', 'install'], ['el-completion', 'verify'], ['el-completion', 'existing'], ['el-small', 'compliance'], ['el-existing', 'compliance']]) {
      const s = part(FORM[id], list, 'checklist')
      expect([s.clause, s.outcomes], list).toEqual(['Clause', ['✓', '✗', 'N/A']])
      expect(items(id, list).filter((x) => !x.ref || (s.who && !x.who)).map((x) => x.no), list).toEqual([])
      if (s.who) for (const [letter, stands] of [['D', 'designer'], ['I', 'installer'], ['V', 'verifier']]) expect(s.key, list).toContain(`${letter} ${stands}`)
    }
  })
})

describe('what comes and goes', () => {
  it('asks the last four of the verification only where there was emergency lighting before', () => {
    const lists = (workIs: string) => partsOn(FORM['el-completion'], { workIs }).flatMap((s) => (s.kind === 'checklist' ? [s.id] : []))
    expect(lists('New')).toEqual(['design', 'install', 'verify'])
    for (const is of ['An addition', 'An alteration', 'New; An alteration']) expect(lists(is), is).toEqual(['design', 'install', 'verify', 'existing'])
  })

  it('asks what the other mode or the other test was where that is what it is', () => {
    for (const id of SIX) {
      expect(boxesOn(id, 'system', { elMode: 'Maintained' }), id).not.toContain('elModeOther')
      expect(boxesOn(id, 'system', { elMode: 'Maintained; Other' }), id).toContain('elModeOther')
    }
    expect(boxesOn('el-periodic', 'visit', { testType: 'Monthly functional' })).toEqual(['visitDate', 'testType'])
    expect(boxesOn('el-periodic', 'visit', { testType: 'Other' })).toEqual(['visitDate', 'testType', 'testTypeOther'])
  })

  it('asks what has to be put right on a monthly test that something failed, and says what to do until then', () => {
    const [good, bad] = [{ overall: 'SATISFACTORY' }, { overall: 'UNSATISFACTORY' }]
    expect([good, bad].map((d) => boxesOn('el-monthly', 'findings', d))).toEqual([['overall', 'comments'], ['overall', 'defects', 'comments']])
    expect([good, bad].map((d) => partsOn(FORM['el-monthly'], d).some((s) => s.id === 'guidance'))).toEqual([false, true])
    // the full one always says it, with the warning about the batteries
    expect(partsOn(FORM['el-periodic'], good).some((s) => s.id === 'guidance')).toBe(true)
  })

  it('asks of each luminaire what it is and how it did, and for a day and a test of its own only where one has them', () => {
    const t = part(FORM['el-periodic'], 'luminaires', 'table')
    const asked = (rows: Row[], r: Row) => asksOn(t, rows, r).ask.map((c) => c.id)
    const [one, other]: Row[] = [{ rid: 'el1', ref: 'EL1', location: 'Hall', type: 'Exit sign' }, { ref: 'EL9', location: 'Stores', type: 'Bulkhead', date: '2026-03-03', test: 'Functional', which: 'After repair' }]
    expect(asked([one], one)).toEqual(['location', 'type', 'func', 'duration'])
    expect(asked([one], { ...one, func: '✗' })).toEqual(['location', 'type', 'func', 'duration', 'notes'])
    expect(asked([one, other], other)).toEqual(['location', 'type', 'func', 'duration', 'date', 'test', 'which'])
  })

  it('does not ask for the system on the two short ones, and shows what is known of it', () => {
    for (const id of ['el-monthly', 'el-devices']) expect(part(FORM[id], 'system', 'fields').fields.every((f) => f.quiet), id).toBe(true)
    expect(part(FORM['el-periodic'], 'system', 'fields').fields.filter((f) => f.quiet).map((f) => f.id)).toEqual(['elModeOther'])
  })

  it('keeps what a draft of the one before said about deviations, which have a list of their own now', () => {
    expect(boxesOn('el-completion', 'system', {})).not.toContain('deviations')
    const old: Certificate = { id: 'c', formId: 'el-completion', number: 'ELC-0001', status: 'draft', created: '', updated: '', data: { elType: 'Self-contained', deviations: 'No light over the loading bay', [chkKey('checks', '1')]: '✓' } }
    expect(layoutOf(old)).toBe(2)
    onNewest(old)
    expect(layoutOf(old)).toBe(LAID)
    expect(old.data.deviations).toBe('No light over the loading bay')
    expect(boxesOn('el-completion', 'system', old.data)).toContain('deviations')
    // nothing is said to have been looked at that was not
    expect(Object.keys(old.data).filter((k) => k.startsWith('chk:'))).toEqual([])
  })

  it('keeps the list of what is looked at on a test as it always was, so that a draft goes on where it was', () => {
    expect(items('el-periodic', 'checks').map((x) => x.no)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
    const draft: Certificate = { id: 'c', formId: 'el-periodic', number: 'ELP-0001', status: 'draft', created: '', updated: '', data: { [chkKey('checks', '6')]: 'N/A' } }
    expect(layoutOf(draft)).toBe(LAID)
  })
})

describe('what is put in for whoever fills them in', () => {
  it('is what is nearly always so, and nothing that was found, tested or decided on the day', () => {
    const usual = (id: string) => Object.fromEntries(FORM[id].sections.flatMap((s) => (s.kind === 'fields' ? s.fields.flatMap((f) => (f.usual ? [[f.id, f.usual]] : [])) : [])))
    expect(Object.fromEntries(SIX.map((id) => [id, usual(id)]))).toEqual({
      'el-completion': { nextInterval: '1 year' },
      'el-small': { elType: 'Self-contained', nextInterval: '1 year' },
      'el-existing': { nextInterval: '1 year' },
      'el-monthly': { extent: 'All of the emergency lighting on the premises', comments: 'None', nextInterval: '1 month' },
      'el-periodic': { modifiedSince: 'None known', deviations: 'None' },
      'el-devices': { extent: 'All of the emergency lighting on the premises', comments: 'None' },
    })
    // that nothing was wrong is asked about, and is for somebody to say
    for (const id of ['el-small', 'el-existing', 'el-periodic']) expect(FORM[id].sections.flatMap((s) => (s.kind === 'fields' ? s.fields.filter((f) => f.id === 'defects') : [])), id).toMatchObject([{ ask: true, need: 'should' }])
    for (const s of SIX.flatMap((id) => FORM[id].sections)) if (s.kind === 'table') expect(s.columns.filter((c) => c.usual), s.title).toEqual([])
  })

  it('marks only what most systems have none of, and that as not applying', () => {
    const usual = (id: string) => FORM[id].sections.flatMap((s) => (s.kind === 'checklist' ? s.items.filter((x) => x.usual).map((x) => `${x.no}: ${x.usual}`) : []))
    expect(usual('el-completion')).toEqual(['D6a: N/A', 'D6b: N/A', 'D6e: N/A', 'IN6: N/A', 'IN7: N/A', 'IN8: N/A', 'V10: N/A'])
    expect(usual('el-small')).toEqual(['16: N/A', '19: N/A', '23: N/A'])
    expect(usual('el-existing')).toEqual(['10: N/A', '17: N/A', '20: N/A', '21: N/A', '22: N/A', '26: N/A'])
    // a tick there would say that a battery was looked at that is not there
    expect(usual('el-periodic')).toEqual(['6: N/A'])
    for (const id of ['el-monthly', 'el-devices']) expect(usual(id), id).toEqual([])
  })
})

describe('what they start with', () => {
  it('lists what is drawn, and says nothing of what was found', () => {
    const p = lit()
    for (const [id, table] of [['el-completion', 'luminaires'], ['el-periodic', 'luminaires'], ['el-monthly', 'fittings'], ['el-devices', 'fittings']]) {
      const list = rows(newCertificate(id, p, S).data, table)
      expect(list.map((r) => [r.rid, r.ref, r.type]), id).toEqual([['el1', 'EL1', 'Emergency luminaire'], ['el2', 'EL2', 'Exit sign'], ['el3', 'EL3', 'Twin spot']])
      const columns = part(FORM[id], table, 'table').columns.map((c) => c.id)
      for (const r of list) {
        expect(r.location, id).toBeTruthy()
        expect(columns.filter((c) => !['ref', 'location', 'type'].includes(c) && r[c]), id).toEqual([])
      }
    }
  })

  it('says how many there are, but where the list itself says so', () => {
    const p = lit()
    expect(SIX.map((id) => newCertificate(id, p, S).data.elCount)).toEqual(['3', '3', '3', undefined, '3', undefined])
    p.points = p.points.filter((x) => !x.id.startsWith('el'))
    for (const id of SIX) expect(newCertificate(id, p, S).data.elCount, id).toBeUndefined()
  })

  it('lists the ones that are on the register and not drawn as well, each by the number it has there', () => {
    const p = lit()
    p.assets = []
    const drawn = putOnRegister(p, { pointId: 'el2' })
    const unit = addAssetOfType(p, at(p, 4), 'emergency-pack')
    const sign = addAssetOfType(p, at(p, 5), 'emergency-pack', { name: 'Exit sign, back door' })
    // what runs the lot of them is on the register too, and is none of them
    addAssetOfType(p, at(p, 6), 'emergency-pack', { name: 'Central battery cabinet' })
    for (const [id, table] of [['el-completion', 'luminaires'], ['el-periodic', 'luminaires'], ['el-monthly', 'fittings'], ['el-devices', 'fittings']]) {
      const c = newCertificate(id, p, S)
      const list = rows(c.data, table)
      expect(list.map((r) => [r.rid, r.ref, r.type]), id).toEqual([
        ['el1', 'EL1', 'Emergency luminaire'],
        ['el2', drawn?.tag, 'Exit sign'],
        ['el3', 'EL3', 'Twin spot'],
        [unit.id, unit.tag, 'Emergency luminaire'],
        [sign.id, sign.tag, 'Exit sign, back door'],
      ])
      for (const r of list) expect(Object.keys(r).filter((k) => !['rid', 'ref', 'location', 'type'].includes(k) && r[k]), id).toEqual([])
      expect(list.every((r) => r.location), id).toBe(true)
      expect(c.data.elCount, id).toBe(table === 'luminaires' ? '5' : undefined)
    }
    // a number that was typed in on the register is not given to another one
    unit.tag = 'EL3'
    const refs = rows(newCertificate('el-monthly', p, S).data, 'fittings').map((r) => r.ref)
    expect(refs[3]).toBe('EL3')
    expect(new Set(refs).size).toBe(5)
  })

  it('takes the system and the fittings from the one before, with none of its results and none of its faults', () => {
    const p = lit()
    const c = newCertificate('el-periodic', p, S)
    Object.assign(c.data, { elType: 'Self-contained', elMode: 'Non-maintained', elDuration: '3', systemMaker: 'Brightway', commissioned: '14/06/2021', modifiedSince: 'Two added in the stores', visitDate: '2026-03-02', testType: 'Annual full duration', overall: 'UNSATISFACTORY', systemOperational: 'No', defects: 'EL2 to be replaced' })
    c.data[tblKey('luminaires')] = rows(c.data, 'luminaires').map((r) => ({ ...r, func: '✓', duration: '✗', notes: 'Out after an hour', date: '2026-03-03', test: 'Full duration', which: 'Annual' }))
    c.data[tblKey('faults')] = [{ id: 'f', ref: 'EL2', failed: '2026-03-02', location: 'Hall', safeguard: 'Occupants warned', rectify: 'Still to be done', repaired: '' }]
    const only = { details: true, schedule: true, results: false, obs: false }
    const next = copyCert(c, FORM['el-periodic'], only, p, S)
    expect(next.data).toMatchObject({ elType: 'Self-contained', elMode: 'Non-maintained', elDuration: '3', systemMaker: 'Brightway', commissioned: '14/06/2021', modifiedSince: 'Two added in the stores' })
    for (const k of ['visitDate', 'testType', 'overall', 'systemOperational', 'defects', tblKey('faults')]) expect(next.data[k], k).toBeFalsy()
    expect(rows(next.data, 'luminaires').map((r) => [r.ref, r.type, r.func, r.duration, r.notes, r.date, r.test, r.which].join('|'))).toEqual(['EL1|Emergency luminaire||||||', 'EL2|Exit sign||||||', 'EL3|Twin spot||||||'])
    // and a monthly one that starts from it knows the system, though it does not ask
    const monthly = copyCert(c, FORM['el-monthly'], only, p, S, newCertificate('el-monthly', p, S))
    expect(monthly.data).toMatchObject({ elType: 'Self-contained', elMode: 'Non-maintained', elDuration: '3' })
    expect(rows(monthly.data, 'fittings').map((r) => r.ref)).toEqual(['EL1', 'EL2', 'EL3'])
    expect([monthly.data.overall, monthly.data.defects]).toEqual([undefined, undefined])
  })

  it('leaves what was found at one place, and how many there are, out of a template', () => {
    const found = { extent: 'All of it', elType: 'Self-contained', elCount: '24', defects: 'Two signs have fallen down', overall: 'UNSATISFACTORY' }
    for (const id of ['el-small', 'el-existing', 'el-monthly', 'el-periodic']) expect(templateData(FORM[id], found, ALL_PARTS), id).toEqual({ extent: 'All of it', elType: 'Self-contained' })
    const lists = { [tblKey('luminaires')]: [{ ref: 'EL1', location: 'Hall', type: 'Exit sign', func: '✗', notes: 'Dead' }], [tblKey('faults')]: [{ ref: 'EL1', failed: '2026-03-02', location: 'Hall', safeguard: 'Occupants warned', rectify: 'Lamp replaced', repaired: '2026-03-03' }] }
    expect(templateData(FORM['el-periodic'], lists, ALL_PARTS)).toEqual({ [tblKey('luminaires')]: [{ ref: 'EL1', location: 'Hall', type: 'Exit sign', func: '', duration: '', notes: '', date: '', test: '', which: '' }] })
  })

  it('is due again when it says: a month after the monthly one, and as long after the other as is asked for', () => {
    const p = lit()
    const issued = (id: string, data: Record<string, unknown>) => {
      const c = newCertificate(id, p, S)
      Object.assign(c.data, { visitDate: '2026-03-02', [sigKey('engineer', 'name')]: 'Sam Carter' }, data)
      p.certificates.unshift(c)
      issueCert(p, c.id, S, FORM[id], [], '2026-03-04')
      return nextDue(p.certificates[0])
    }
    const usual = (id: string) => part(FORM[id], 'next', 'fields').fields.find((f) => f.id === 'nextInterval')?.usual
    expect(issued('el-monthly', { nextInterval: usual('el-monthly') })).toBe('2026-04-02')
    // one kind of test is due again in a month and the other in a year, so nothing is offered as the usual
    expect(usual('el-periodic')).toBeUndefined()
    expect(issued('el-periodic', { nextInterval: '1 year' })).toBe('2027-03-02')
    expect(issued('el-completion', { nextInterval: usual('el-completion') })).toBe('2027-03-02')
  })

  it('calls the next one an inspection where the system is certified, as a short test is due every month before that', () => {
    const says = (id: string, x: Partial<Certificate> = {}) => frontOf({ id: 'c', formId: id, number: 'EL-0001', status: 'draft', created: '', updated: '', data: { nextVisit: '2027-03-02' }, ...x }).facts.at(-1)
    for (const id of ['el-completion', 'el-small', 'el-existing', 'el-periodic']) expect(says(id), id).toEqual(['Next inspection by', '2 March 2027'])
    expect(says('el-monthly')).toEqual(['Next test by', '2 March 2027'])
    // the periodic ones that have gone out with a test on them say when the next test is, and go on saying it
    for (const x of [{ status: 'issued' }, { status: 'issued', laid: 2 }] as const) expect(says('el-periodic', x)).toEqual(['Next test by', '2 March 2027'])
  })
})

describe('what is asked about before one of them goes out', () => {
  const said = (c: Certificate, p: Project, code: string) => checkCertificate(FORM[c.formId], c, p).filter((r) => r.code === code).map((r) => r.text)

  it('says that lights are listed and nothing is said of them, by what each list is for', () => {
    const p = lit()
    const gaps = (id: string) => said(newCertificate(id, p, S), p, 'line-gaps')
    const none = (list: string, column: string) => `${list}: 3 lines have nothing under “${column}”.`
    expect(gaps('el-completion')).toEqual([none('Luminaire schedule', 'Full duration')])
    expect(gaps('el-periodic')).toEqual([none('Luminaire schedule and test record', 'Functional test')])
    expect(gaps('el-monthly')).toEqual([none('Luminaires and signs tested', 'Lamp emergency state')])
    expect(gaps('el-devices')).toEqual([none('Luminaires and signs', 'Lamp type'), none('Luminaires and signs', 'Mode of operation')])
  })

  it('goes through the list of devices, though where each of them is and what it is are known from the drawing', () => {
    const p = lit()
    const c = newCertificate('el-devices', p, S)
    const t = part(FORM['el-devices'], 'fittings', 'table')
    const done = () => quickSteps(FORM['el-devices'], c, p, S).find((x) => x.kind === 'table')?.done
    const lines = rows(c.data, 'fittings')
    expect(done()).toBe(false)
    expect(asksOn(t, lines, lines[0]).ask.map((x) => x.id)).toEqual(['location', 'type', 'lampType', 'mode', 'switchNo', 'switchWhere'])
    c.data[tblKey('fittings')] = lines.map((r) => ({ ...r, lampType: 'LED', mode: 'Non-maintained' }))
    // not every one of them has a switch to test it by
    expect(done()).toBe(true)
  })

  it('asks what the work was, what the design rests on and what the test was, each on the ones that it matters to', () => {
    const p = lit()
    const asks = (label: string) => SIX.filter((id) => said(newCertificate(id, p, S), p, 'empty').includes(`Nothing entered for “${label}”.`))
    // what was there before is gone over by it
    expect(asks('The installation is')).toEqual(['el-completion', 'el-small'])
    // they are worth nothing without it
    expect(asks('Form of the photometric design data')).toEqual(['el-completion', 'el-small', 'el-existing'])
    // whether the yearly one has been done goes by it
    expect(asks('Type of test')).toEqual(['el-periodic'])
  })

  it('asks once at the most when the next one is due, and works out the day from that', () => {
    const p = lit()
    const asked = (id: string) => {
      const c = newCertificate(id, p, S)
      putUsual(FORM[id], c)
      return quickSteps(FORM[id], c, p, S).flatMap((x) => x.boxes.filter((b) => b.asked && b.f.id.startsWith('next')).map((b) => `${b.f.id}: ${b.empty ? 'to be given' : str(c.data[b.f.id])}`))
    }
    for (const id of ['el-completion', 'el-small', 'el-existing']) expect(asked(id), id).toEqual(['nextInterval: 1 year'])
    expect(asked('el-periodic')).toEqual(['nextInterval: to be given'])
    // the one after a monthly test is a month after it
    expect(asked('el-monthly')).toEqual([])
    for (const [id, n, day] of [['el-monthly', '1 month', '2026-04-02'], ['el-periodic', '1 year', '2027-03-02']]) {
      const was: Record<string, unknown> = { nextInterval: n }
      const now: Record<string, unknown> = { ...was, visitDate: '2026-03-02' }
      keepInStep(FORM[id], was, now)
      expect(now.nextVisit, id).toBe(day)
    }
  })
})

describe('the ones made in the other app', () => {
  it('only go to boxes, lines and columns that are there', () => {
    expect(THEIRS_EMERGENCY.map((k) => k.form).sort()).toEqual([...SIX].sort())
    for (const k of THEIRS_EMERGENCY) {
      const f = FORM[k.form]
      const boxes = new Map(f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((x) => [x.id, x] as const) : [])))
      const roles = part(f, 'sign', 'signatures').roles.map((r) => r.id)
      for (const l of k.lines) {
        const [what, of] = l.id.split(':')
        if (what === 'sig') expect(roles, `${k.form} ${l.id}`).toContain(of)
        else if (what !== 'firm' && what !== 'number') {
          expect(boxes.has(l.id), `${k.form} ${l.id}`).toBe(true)
          if (l.is) expect(boxes.get(l.id)?.options, `${k.form} ${l.id}`).toContain(l.is)
        }
        expect(l.why, `${k.form} ${l.label}`).toBeUndefined()
      }
      for (const g of k.grids ?? []) {
        const [kind, to] = g.to.split(':')
        const lists = to.split('+')
        for (const id of lists) if (kind === 'chk') part(f, id, 'checklist')
        if (kind === 'tbl') {
          const columns = part(f, to, 'table').columns.map((c) => c.id)
          expect((g.cols ?? []).map(([, id]) => id).filter((id) => !columns.includes(id)), `${k.form} ${to}`).toEqual([])
        }
      }
    }
  })
})
