// The certificate for PAT testing: what is noted of every item, how it is counted, what it starts with from the register, and
// what goes back there once it is issued.

import { describe, expect, it } from 'vitest'
import { addTest } from '../model/assets'
import { addAsset, newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, PatRecord, Placed, Project } from '../model/types'
import { pretendSmall } from '../platform/small'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { addMonths, nextDue } from './due'
import { toRegister } from './equipment'
import { FORM, layoutOf, onNewest } from './forms'
import { PAT } from './formsPat'
import { frontOf, verdictOf } from './front'
import { copyCert, issueCert, TABLE_RESULTS } from './life'
import { catchUp, planPull } from './merge'
import { LAID } from './names'
import { keepInStep } from './quickOffers'
import { quickSteps } from './quickSteps'
import { askedFor, counted, rows, sigKey, tblKey, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'
import { SECOND } from './second'
import { ALL_PARTS, newTemplate, templateData } from './templates'
import { carries, keepAboutTester, keepTester } from './testers'

const S = defaultSettings()
type Table = Extract<SectionDef, { kind: 'table' }>
const table = (f: FormDef, id: string) => f.sections.find((s): s is Table => s.kind === 'table' && s.id === id)!
const fields = (f: FormDef): FieldDef[] => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : []))
const box = (id: string) => fields(PAT).find((x) => x.id === id)!
const items = table(PAT, 'items')
const col = (id: string) => items.columns.find((c) => c.id === id)!

const TODAY = new Date().toISOString().slice(0, 10)
const at = (p: Project): Placed => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 1, y: 1, h: 1, angle: 0 })
/** An office with a kettle whose plate has been read, and a lamp that nothing is known of. */
const office = () => {
  const p = newProject('Unit 3, Mill Lane')
  const kettle = addAsset(p, at(p), 'Kettle', 'appliance', { tag: 'A1', make: 'Brightway', model: 'KT-1700', serial: 'K77' })
  const lamp = addAsset(p, at(p), 'Desk lamp', 'appliance', { tag: 'A2' })
  return { p, kettle, lamp }
}
const tested = (date: string, more: Partial<PatRecord> = {}): PatRecord => ({ date, cls: 'I', visual: true, result: 'pass', by: 'Sam Carter', note: '', ...more })
/** Every line of its list, with these answers put on the one that each is for. */
const say = (c: Certificate, by: Record<string, Row>) => {
  c.data[tblKey('items')] = rows(c.data, 'items').map((r) => ({ ...r, ...by[r.tag] }))
}
const issue = (p: Project, c: Certificate, day = TODAY) => {
  p.certificates.unshift(c)
  issueCert(p, c.id, S, FORM.pat, [], day)
  return toRegister(p, p.certificates[0])
}

describe('the PAT certificate', () => {
  it('says what it is, and what it follows', () => {
    expect(PAT).toMatchObject({ short: 'PAT testing', title: 'PAT Testing Certificate — In-Service Inspection and Testing of Electrical Equipment' })
    expect(PAT.standard).toMatch(/IET Code of Practice.*5th Edition/)
    expect(PAT.sections.map((s) => s.id)).toEqual(['client', 'installation', 'instruments', 'items', 'summary', 'untested', 'passLimits', 'next', 'sign', 'guidance'])
    // it was called a register before, and is still found by that
    expect(PAT.aka).toEqual(expect.arrayContaining(['PAT register', 'portable appliance testing']))
  })

  it('has every box, by the part it is in', () => {
    expect(Object.fromEntries(PAT.sections.flatMap((s) => (s.kind === 'fields' ? [[s.id, s.fields.map((f) => f.id).join(' ')]] : [])))).toEqual({
      client: 'clientName clientPhone clientEmail clientAddress',
      installation: 'siteAddress usedIn usedInOther visitDate extent',
      instruments: 'instMake instMft instCal instEarth instIr',
      summary: 'patTested patPassed patFailed patLeft patWhich defects comments',
      next: 'nextInterval nextVisit nextBasis',
    })
    const asked = (usedIn: string) => askedFor(fields(PAT), { usedIn }).some((x) => x.id === 'usedInOther')
    expect([asked('Office'), asked('Other'), asked('')]).toEqual([false, true, false])
  })

  it('has everything that is noted of an item in one list, on a page on its side, in four groups', () => {
    expect(items.columns.map((c) => c.id)).toEqual(['tag', 'desc', 'make', 'model', 'serial', 'location', 'sort', 'cls', 'lead', 'fuseNeeded', 'fuse', 'visual', 'polarity', 'earth', 'irV', 'ir', 'leak', 'rcdMs', 'works', 'result', 'action', 'date', 'next', 'label', 'notes'])
    expect(items).toMatchObject({ wide: true, groups: [['The item', 8], ['Lead and plug', 3], ['Inspection and tests', 8], ['Outcome', 6]] })
    expect(col('cls').options).toEqual(['', 'I', 'II', 'II FE', 'III'])
    expect(col('sort').options).toEqual(['', 'Hand-held', 'Portable', 'Movable', 'Stationary', 'Fixed', 'IT', 'Lead'])
    expect(col('result').options).toEqual(['Pass', 'Fail', 'Not tested'])
    // what was done about one that failed, and why another was not tested
    expect(col('action').options).toEqual(expect.arrayContaining(['Repaired and passed', 'Taken out of use', 'Scrapped', 'Not found', 'No access']))
    // the classes and the marks are explained over it
    for (const x of ['I earthed', 'II double insulated', 'II FE', 'III extra-low voltage', '✓', '✗', 'N/A']) expect(items.key, x).toContain(x)
    // nothing is said there of how they were tested, which is for whoever tested them to say
    expect(items.key).not.toMatch(/\d+ V/)
  })

  it('has the headings of the narrow columns standing on end, so that the list goes across one page', () => {
    // 273 mm of a page on its side: the widths are what each is wanted to be, in millimetres
    expect(items.columns.reduce((n, c) => n + (c.quiet ? 0 : (c.w ?? 0)), 0)).toBeLessThanOrEqual(276)
    // what few items have is not on it at all where none of them do
    expect(items.columns.filter((c) => c.quiet).map((c) => c.id)).toEqual(['rcdMs'])
    for (const c of items.columns) expect(!!c.upright, c.id).toBe((c.w ?? 0) <= 9)
    // on a screen there is room for a word or two only
    for (const c of items.columns.filter((x) => x.upright && x.label.length > 16)) expect(c.short, c.id).toBeTruthy()
  })

  it('offers no ready answer for a reading, a result or a date, in the list or beside it', () => {
    for (const s of PAT.sections) if (s.kind === 'table') for (const c of s.columns) expect(c.usual, c.id).toBeUndefined()
    expect(fields(PAT).filter((x) => x.usual).map((x) => x.id)).toEqual(['extent'])
    // the time to the next one is a decision, as is what it was judged by
    expect([box('nextInterval').ask, box('nextBasis').ask]).toEqual([true, true])
  })

  it('has lost nothing that was asked for before, and one that was started before opens on it as it was', () => {
    const old = SECOND.pat!
    expect(fields(old).map((x) => x.id).filter((id) => !box(id))).toEqual([])
    for (const c of table(old, 'items').columns) expect(col(c.id), c.id).toMatchObject({ id: c.id, ...(c.type ? { type: c.type } : {}) })
    for (const o of table(old, 'items').columns.find((c) => c.id === 'result')!.options!) expect(col('result').options).toContain(o)
    const line = { tag: 'A1', desc: 'Kettle Brightway KT-1700', location: 'Kitchen', cls: 'I', date: '2026-06-01', visual: '✓', earth: '0.08', ir: '>299', fuse: '13', result: 'Fail', notes: 'Scorched' }
    const data = { clientName: 'Mill Lane Studios', visitDate: '2026-06-01', nextVisit: '2027-06-01', instMft: '41', defects: 'Kettle: thrown away', [tblKey('items')]: [line] }
    const c: Certificate = { id: 'c', formId: 'pat', number: 'PAT-1', status: 'draft', created: '', updated: '', data: structuredClone(data) }
    expect([layoutOf(c), onNewest(c), c.data]).toEqual([LAID, 0, data])
  })

  it('counts what was tested, what passed and what failed, and leaves out what could not be', () => {
    const d = (...results: string[]) => ({ [tblKey('items')]: results.map((result) => ({ desc: 'Kettle', result })) })
    const n = (data: Record<string, unknown>) => ['patTested', 'patPassed', 'patFailed'].map((id) => counted(id, data))
    expect(n(d('Pass', 'Pass', 'Fail', 'Not tested', ''))).toEqual(['3', '2', '1'])
    expect(verdictOf({ formId: 'pat', data: d('Pass', 'Fail', 'Not tested') })).toMatchObject({ cls: 'bad' })
    expect(verdictOf({ formId: 'pat', data: d('Pass', 'Not tested') })).toMatchObject({ cls: 'ok' })
    const c = newCertificate('pat', office().p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextVisit: '2027-06-01' }, d('Pass', 'Pass'))
    expect(frontOf(c).facts.map(([k, v]) => `${k}: ${v}`)).toEqual(expect.arrayContaining(['Tested: 1 June 2026', 'Items tested: 2']))
  })

  it('says what the readings were held against, which nobody has to write', () => {
    const t = table(PAT, 'passLimits')
    expect(t.fixed).toBe(true)
    // the 5th Edition has one limit for the current, where the ones before it had one for each class
    expect(t.starts?.map((r) => [r.classI, r.classII, r.classIII])).toEqual([['0.1 Ω + R', '—', '—'], ['1.0 MΩ (0.3 MΩ for heating or cooking of 3 kW and over)', '2.0 MΩ', '0.25 MΩ'], ['5 mA', '5 mA', '—']])
    for (const r of t.starts ?? []) for (const c of t.columns) expect(r[c.id], `${r.reading} ${c.id}`).toBeTruthy()
    // and what a pass and a failure mean: how it was when it was tested, and nothing of how it will be
    const summary = PAT.sections.find((s) => s.id === 'summary')!
    expect('note' in summary && summary.note).toMatch(/Pass: .*Fail: .*not to be used/)
    expect('note' in summary && summary.note).not.toMatch(/Pass: [^.]*until/)
  })

  it('gives no fixed time to the next test, and takes a date worked out from the one that was chosen', () => {
    expect(box('nextInterval').usual).toBeUndefined()
    const c = newCertificate('pat', office().p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextInterval: '2 years' })
    expect(nextDue(c)).toBe('2028-06-01')
    c.data.nextInterval = 'As listed for each item'
    expect(nextDue(c)).toBeUndefined()
    // each of the others comes to a date
    for (const x of box('nextInterval').options!.filter((o) => !/^As/.test(o))) expect(nextDue({ ...c, data: { ...c.data, nextInterval: x } }), x).toBeTruthy()
  })

  it('asks once how long it is until the next one, and has the day by itself', () => {
    const { p } = office()
    const c = newCertificate('pat', p, S)
    const asked = quickSteps(PAT, c, p, S).flatMap((x) => x.boxes.filter((b) => b.asked).map((b) => b.f.id))
    expect(asked).toContain('nextInterval')
    expect(asked).not.toContain('nextVisit')
    const was = { ...c.data, visitDate: '2026-06-01' }
    const now = { ...was, nextInterval: '12 months' }
    keepInStep(PAT, was, now)
    expect(now).toMatchObject({ nextVisit: '2027-06-01' })
    // where each item has a day of its own there is none for all of them
    const each = { ...now, nextInterval: 'As listed for each item' }
    keepInStep(PAT, now, each)
    expect(each).toMatchObject({ nextVisit: '' })
  })

  it('asks for little before it goes out', () => {
    const { p } = office()
    const c = newCertificate('pat', p, S)
    Object.assign(c.data, { siteAddress: 'Unit 3, Mill Lane', visitDate: TODAY, extent: 'Everything in the office', nextInterval: '12 months', [sigKey('engineer', 'name')]: 'Sam Carter', [sigKey('engineer', 'date')]: TODAY, [sigKey('engineer', 'signature')]: 'data:image/png;base64,AA==' })
    say(c, { A1: { cls: 'I', visual: '✓', earth: '0.08', ir: '>299', fuse: '13', result: 'Pass' }, A2: { result: 'Not tested', action: 'Not found' } })
    expect(checkCertificate(PAT, c, p).filter((x) => x.level === 'error').map((x) => x.text)).toEqual([])
  })
})

describe('what it starts with from the register', () => {
  it('has each appliance with its make, model and serial number in boxes of their own', () => {
    const { p, kettle } = office()
    const [k, l] = rows(newCertificate('pat', p, S).data, 'items')
    expect(k).toMatchObject({ rid: kettle.id, tag: 'A1', desc: 'Kettle', make: 'Brightway', model: 'KT-1700', serial: 'K77' })
    expect(l).toMatchObject({ tag: 'A2', desc: 'Desk lamp', make: '', model: '', serial: '' })
    // no more and no less than there are columns for
    expect(Object.keys(k).filter((x) => x !== 'rid').sort()).toEqual(items.columns.map((c) => c.id).sort())
    // nothing has been tested yet, and none of it says so
    for (const r of [k, l]) for (const c of ['visual', 'earth', 'ir', 'result', 'date', 'next', 'works', 'action']) expect(r[c], c).toBe('')
  })

  it('knows a lead by its name, and says nothing of what kind of thing anything else is', () => {
    const { p, kettle } = office()
    const kindOf = (name: string) => {
      kettle.name = name
      return rows(newCertificate('pat', p, S).data, 'items')[0].sort
    }
    expect(['Extension lead', '4-way extension', 'Kettle lead', 'IEC lead 2 m', 'Cable reel', 'Mains leads'].map(kindOf)).toEqual(Array(6).fill('Lead'))
    expect(['Kettle', 'Lead acid battery charger', 'Extension telephone', 'Leaded light', 'Drill'].map(kindOf)).toEqual(Array(5).fill(''))
  })

  it('has the tester that appliances were tested with the last time, and never the one for circuits', () => {
    pretendSmall(true)
    const { p } = office()
    const s = defaultSettings()
    s.instruments.mft = 'MFT 111'
    expect(newCertificate('pat', p, s).data.instMft ?? '').toBe('')
    keepTester(s, 'PAT 41K', true)
    keepAboutTester(s, 'PAT 41K', '2026-03-02')
    carries('PAT 41K', true)
    const { data } = newCertificate('pat', p, s)
    expect([data.instMft, data.instCal, newCertificate('eicr', p, s).data.instMft]).toEqual(['PAT 41K', '2026-03-02', 'MFT 111'])
    pretendSmall(false)
  })

  it('has the tester of a template only where nothing here says which it was, and never half of one with half of another', () => {
    pretendSmall(true)
    const { p } = office()
    const s = defaultSettings()
    const template = newTemplate('pat', 'Offices', { instMft: 'PAT 90', instMake: 'Seacroft Prime' })
    const on = () => {
      const { data } = newCertificate('pat', p, s, { template })
      return [data.instMft, data.instMake]
    }
    expect(on()).toEqual(['PAT 90', 'Seacroft Prime'])
    keepTester(s, 'PAT 41K', true)
    carries('PAT 41K', true)
    expect(on()).toEqual(['PAT 41K', undefined])
    pretendSmall(false)
  })

  it('has the tester that its round was done with, whoever makes it out, and not one for the wiring that nobody chose', () => {
    pretendSmall(true)
    const { p, kettle, lamp } = office()
    const s = defaultSettings()
    s.instruments.mft = 'MFT 111'
    keepTester(s, 'PAT 41K', true)
    keepTester(s, 'PAT 77', true)
    keepAboutTester(s, 'PAT 41K', 'Brightway Apex')
    keepAboutTester(s, 'PAT 41K', '2026-03-02')
    // the other one is carried here
    carries('PAT 77', true)
    addTest(kettle, tested(TODAY, { with: 'PAT 41K' }), 12)
    addTest(lamp, tested(TODAY, { with: 'PAT 41K' }), 12)
    const on = () => {
      const { data } = newCertificate('pat', p, s)
      return [data.instMft, data.instMake, data.instCal]
    }
    expect(on()).toEqual(['PAT 41K', 'Brightway Apex', '2026-03-02'])
    // as a certificate puts it on a record, with a make that is not written down here
    kettle.pat[0].with = lamp.pat[0].with = 'Seacroft Prime PAT 77'
    expect(on()).toEqual(['PAT 77', 'Seacroft Prime', undefined])
    // two of them, and the day of neither
    kettle.pat[0].with = 'PAT 41K'
    expect(on()).toEqual(['PAT 41K, PAT 77', 'Brightway Apex, Seacroft Prime', undefined])
    // the one for the wiring went on the records by itself
    kettle.pat[0].with = lamp.pat[0].with = 'MFT 111'
    expect(on()).toEqual(['PAT 77', undefined, undefined])
    carries('MFT 111', true)
    expect(on()).toEqual(['MFT 111', undefined, undefined])
    // and one that says nothing is on the certificate that is here already, once it is brought up to date
    kettle.pat[0].with = lamp.pat[0].with = undefined
    carries('', true)
    const c = newCertificate('pat', p, s)
    p.certificates = [c]
    expect(on()).toEqual([undefined, undefined, undefined])
    kettle.pat[0].with = 'PAT 41K'
    catchUp(planPull(FORM.pat, c, p, s), c, FORM.pat, p, s)
    expect([c.data.instMft, c.data.instMake]).toEqual(['PAT 41K', 'Brightway Apex'])
    pretendSmall(false)
  })

  it('puts nothing that is known of the tester here beside the number of the one that its round was done with', () => {
    pretendSmall(true)
    const { p, kettle, lamp } = office()
    const s = defaultSettings()
    keepTester(s, 'PAT 77', true)
    keepAboutTester(s, 'PAT 77', 'Brightway Apex')
    keepAboutTester(s, 'PAT 77', '2026-03-02')
    carries('PAT 77', true)
    const on = ({ data }: Certificate) => [data.instMft ?? '', data.instMake ?? '', data.instCal ?? '']
    const asked = (c: Certificate) => checkCertificate(FORM.pat, c, p).filter((r) => r.code === 'no-tester').map((r) => r.text)
    // begun in the office before anybody has been round
    const [early, typed] = [newCertificate('pat', p, s), newCertificate('pat', p, s)]
    expect(on(early)).toEqual(['PAT 77', 'Brightway Apex', '2026-03-02'])
    typed.data = { ...typed.data, instMft: 'PAT 41K', instMake: '', instCal: '' }
    p.certificates = [early, typed]
    // then somebody else goes round, with a tester that nothing here is known of
    for (const a of [kettle, lamp]) addTest(a, tested(TODAY, { with: 'SN 90210' }), 12)
    const c = newCertificate('pat', p, s)
    expect(on(c)).toEqual(['SN 90210', '', ''])
    expect(asked(c)).toEqual(['No make and model is given for the tester, SN 90210.'])
    // the one that was begun before says the same once it is brought up to date, and one that somebody wrote on theirs stays
    for (const x of [early, typed]) catchUp(planPull(FORM.pat, x, p, s), x, FORM.pat, p, s)
    expect([on(early), on(typed)]).toEqual([['SN 90210', '', ''], ['PAT 41K', '', '']])
    // of two of them the make of one is not the make of both
    lamp.pat[0].with = 'PAT 77'
    expect(on(newCertificate('pat', p, s))).toEqual(['SN 90210, PAT 77', '', ''])
    // and what is known of the one here is not put beside the number of theirs that way either
    kettle.pat[0].with = 'PAT 77'
    catchUp(planPull(FORM.pat, typed, p, s), typed, FORM.pat, p, s)
    expect(on(typed)).toEqual(['PAT 41K', '', ''])
    pretendSmall(false)
  })

  it('does not say that appliances were tested with what is carried here for the wiring, where that got on the records by itself', () => {
    pretendSmall(true)
    const { p, kettle } = office()
    const s = defaultSettings()
    s.instruments.mft = 'MFT 111'
    // this van has another than the one in Settings
    keepTester(s, 'MFT 222')
    carries('MFT 222')
    keepTester(s, 'PAT 77', true)
    keepAboutTester(s, 'PAT 77', 'Brightway Apex')
    carries('PAT 77', true)
    addTest(kettle, tested(TODAY), 12)
    const on = (used: string) => {
      kettle.pat[0].with = used
      const { data } = newCertificate('pat', p, s)
      return [data.instMft, data.instMake]
    }
    expect(['MFT 111', 'MFT 222'].map(on)).toEqual(Array(2).fill(['PAT 77', 'Brightway Apex']))
    // one that does both is carried for appliances as well
    carries('MFT 222', true)
    expect(on('MFT 222')).toEqual(['MFT 222', undefined])
    pretendSmall(false)
  })

  it('asks for a tester where it has none, and for its make or its number where only the other is there', () => {
    const { p } = office()
    const c = newCertificate('pat', p, S)
    const asked = () => checkCertificate(FORM.pat, c, p).filter((r) => r.code === 'no-tester').map((r) => [r.level, r.field, r.text])
    expect(asked()).toEqual([['warn', 'instMake', 'Nothing says what it was tested with. The make and serial number of the tester go on it.']])
    c.data.instMft = 'PAT tester 1'
    expect(asked()).toEqual([['warn', 'instMake', 'No make and model is given for the tester, PAT tester 1.']])
    c.data.instMake = 'Brightway Apex'
    expect(asked()).toEqual([])
    c.data.instMft = ''
    expect(asked()).toEqual([['warn', 'instMft', 'No serial number is given for the tester, Brightway Apex.']])
  })

  it('has the class from the last time, and the results only of a test that has just been done', () => {
    const { p, kettle, lamp } = office()
    addTest(kettle, tested('2020-03-01', { cls: 'II', irMOhm: 299 }), 12)
    addTest(lamp, tested(TODAY, { earthOhm: 0.12, fuse: '3' }), 24)
    const [k, l] = rows(newCertificate('pat', p, S).data, 'items')
    expect([k.cls, k.result, k.ir, k.date, k.next]).toEqual(['II', '', '', '', ''])
    // one tested on its own has its own date for the next
    expect([l.cls, l.result, l.earth, l.fuse, l.date, l.next]).toEqual(['I', 'Pass', '0.12', '3', TODAY, addMonths(TODAY, 24)])
  })

  it('has nothing more to bring in once it is made, and puts one from before right by itself', () => {
    const { p } = office()
    const c = newCertificate('pat', p, S)
    expect(planPull(PAT, c, p, S)).toMatchObject({ fills: [], diffs: [], tables: [] })
    // the description had the make and the model in it
    const line = (r: Row): Row => ({ rid: r.rid, tag: r.tag, desc: [r.desc, r.make, r.model].filter(Boolean).join(' '), location: r.location, cls: '', date: '', visual: '', earth: '', ir: '', fuse: '', result: '', notes: '' })
    const before = rows(c.data, 'items').map(line)
    c.data[tblKey('items')] = before.map((r) => (r.tag === 'A2' ? { ...r, desc: 'Lamp by the window' } : r))
    c.pulled = { at: '', mark: '', got: { [tblKey('items')]: before } }
    catchUp(planPull(PAT, c, p, S), c, PAT, p, S)
    expect(rows(c.data, 'items')[0]).toMatchObject({ desc: 'Kettle', make: 'Brightway', model: 'KT-1700', serial: 'K77' })
    // what was written by hand stays
    expect(rows(c.data, 'items')[1].desc).toBe('Lamp by the window')
  })
})

describe('what goes back onto the register', () => {
  it('is the test, on the day of the visit where a line has no day of its own, and what was read off the plate', () => {
    const { p, kettle, lamp } = office()
    const c = newCertificate('pat', p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextVisit: '2027-06-01', [sigKey('engineer', 'name')]: 'Sam Carter' })
    say(c, { A1: { make: 'Another', visual: '✓', cls: 'I', earth: '0.08', irV: '500', ir: '>299', leak: '0.2', fuse: '13', result: 'Pass' }, A2: { make: 'Lumo', model: 'D100', serial: 'L9', visual: '✓', cls: 'II FE', result: 'Pass', next: '2030-06-01' } })
    expect(issue(p, c, '2026-06-03').sort()).toEqual([kettle.id, lamp.id].sort())
    // it was issued two days later, and that is not when they were tested
    expect(kettle.pat[0]).toMatchObject({ date: '2026-06-01', cls: 'I', earthOhm: 0.08, fuse: '13', result: 'pass', by: 'Sam Carter' })
    expect(kettle).toMatchObject({ make: 'Brightway', model: 'KT-1700', serial: 'K77', lastService: '2026-06-01', nextDue: '2027-06-01' })
    // one with a date of its own goes by that, and one with a functional earth is a Class II
    expect(lamp).toMatchObject({ make: 'Lumo', model: 'D100', serial: 'L9', lastService: '2026-06-01', nextDue: '2030-06-01' })
    expect(lamp.pat[0]).toMatchObject({ cls: 'II', result: 'pass' })
    // the second time there is nothing new
    expect(toRegister(p, p.certificates[0])).toEqual([])
    expect([kettle.pat.length, lamp.pat.length]).toEqual([1, 1])
  })

  it('is every reading of it, what it was tested with, and what its lead is, which are all there the next time', () => {
    const { p, kettle, lamp } = office()
    lamp.elec = { cls: 'II', sort: 'IT', plug: false, lead: { m: 1.8 }, read: { cls: true, lead: true } }
    // what is usual for a kettle, which nobody has looked at yet
    kettle.elec = { cls: 'I', fuse: 10, lead: { m: 1, csa: 1 }, watts: 3000 }
    kettle.pat = [tested('2026-06-01', { plug: true, lead: false })]
    const c = newCertificate('pat', p, S)
    expect(rows(c.data, 'items')[0]).toMatchObject({ fuseNeeded: '', lead: '' })
    expect(rows(c.data, 'items')[1]).toMatchObject({ cls: 'II', sort: 'IT', fuseNeeded: 'N/A', lead: '1.8 m' })
    Object.assign(c.data, { visitDate: '2026-06-01', nextVisit: '2027-06-01', instMake: 'Seacroft PrimeTest', instMft: '41K' })
    say(c, { A1: { cls: 'I', sort: 'Portable', lead: '1.5 × 0.75', fuseNeeded: '13', visual: '✓', polarity: '✓', earth: '0.08', irV: '500', ir: '>299', leak: '0.2', fuse: '13', works: '✗', action: 'Taken out of use', label: 'L-7', result: 'Fail' } })
    expect(issue(p, c)).toEqual([kettle.id])
    // what was asked of it on the register, and is not on the certificate, is still there
    expect(kettle.pat).toHaveLength(1)
    expect(kettle.pat[0]).toMatchObject({ irV: 500, leakMa: 0.2, polarity: true, works: false, plug: true, lead: false, with: 'Seacroft PrimeTest 41K', did: 'Taken out of use', label: 'L-7', result: 'fail' })
    // what was written down of this one comes before what is usual, and counts as read
    expect(kettle.elec).toEqual({ cls: 'I', sort: 'portable', lead: { m: 1.5, csa: 0.75 }, fuse: 13, watts: 3000, read: { lead: true, fuse: true } })
    // what was known already is not changed
    expect(lamp.elec).toEqual({ cls: 'II', sort: 'IT', plug: false, lead: { m: 1.8 }, read: { cls: true, lead: true } })
    expect(toRegister(p, p.certificates[0])).toEqual([])
    kettle.pat = []
    expect(rows(newCertificate('pat', p, S).data, 'items')[0]).toMatchObject({ sort: 'Portable', lead: '1.5 × 0.75', fuseNeeded: '13', works: '', result: '' })
    addTest(kettle, tested(TODAY, { irV: 250, leakMa: 0.1, polarity: true, works: true, did: 'Fuse changed', label: 'L-8' }))
    expect(rows(newCertificate('pat', p, S).data, 'items')[0]).toMatchObject({ irV: '250', leak: '0.1', polarity: '✓', works: '✓', action: 'Fuse changed', label: 'L-8', result: 'Pass' })
  })

  it('is when it is due by the time that was chosen, where no date was given', () => {
    const { p, kettle } = office()
    const c = newCertificate('pat', p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextInterval: '2 years' })
    say(c, { A1: { result: 'Pass' } })
    expect(issue(p, c)).toEqual([kettle.id])
    expect(kettle.nextDue).toBe('2028-06-01')
  })

  it('is nothing for one that was not tested, and a date before the test is not taken for the next', () => {
    const { p, kettle, lamp } = office()
    const c = newCertificate('pat', p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextVisit: '2027-06-01' })
    say(c, { A1: { result: 'Not tested', action: 'In use' }, A2: { result: 'Pass', next: '2016-06-01' } })
    expect(issue(p, c)).toEqual([lamp.id])
    expect([kettle.pat, kettle.lastService, kettle.nextDue]).toEqual([[], '', ''])
    expect(lamp.nextDue).toBe('2027-06-01')
  })
})

describe('the next one from the last', () => {
  const full: Row = Object.fromEntries(items.columns.map((c) => [c.id, c.type === 'date' ? '2026-06-01' : c.type === 'tick' ? '✓' : (c.options?.[1] ?? c.id)]))
  it('has the same items, and nothing that was read, found or decided about them', () => {
    const { p } = office()
    const c = newCertificate('pat', p, S)
    Object.assign(c.data, { visitDate: '2026-06-01', nextVisit: '2027-06-01', nextInterval: '12 months', nextBasis: 'Who uses it', usedIn: 'Office', instMake: 'Seacroft 250', instIr: '500 V DC', comments: 'Tidy the leads', [tblKey('items')]: [full], [tblKey('untested')]: [{ desc: 'Fan', why: 'Not found' }] })
    const next = copyCert(c, PAT, { details: true, schedule: true, results: false, obs: false }, p, S)
    const left = Object.entries(rows(next.data, 'items')[0]).flatMap(([k, v]) => (v === '' ? [] : [k]))
    expect(left).toEqual(['tag', 'desc', 'make', 'model', 'serial', 'location', 'sort', 'cls', 'lead', 'fuseNeeded'])
    for (const k of ['visitDate', 'nextVisit', 'nextInterval', 'nextBasis', 'comments', tblKey('untested')]) expect(next.data[k], k).toBeUndefined()
    // what sort of place it is, and what it was tested with, are the same as they were
    expect(next.data).toMatchObject({ usedIn: 'Office', instMake: 'Seacroft 250', instIr: '500 V DC' })
    // with the results asked for, they come too
    expect(rows(copyCert(c, PAT, { details: true, schedule: true, results: true, obs: true }, p, S).data, 'untested')).toHaveLength(1)
    // the words of the limits are not results, whatever others are called
    for (const x of table(PAT, 'passLimits').columns) expect(TABLE_RESULTS.has(x.id), x.id).toBe(false)
  })

  it('and a template has the kinds of thing, and nothing of one of them or of the day', () => {
    const t = templateData(PAT, { clientName: 'Mill Lane Studios', extent: 'Everything', visitDate: '2026-06-01', [tblKey('items')]: [full] }, ALL_PARTS)
    const kept = Object.entries(rows(t, 'items')[0]).flatMap(([k, v]) => (v === '' ? [] : [k]))
    expect(kept).toEqual(expect.arrayContaining(['desc', 'make', 'model', 'sort', 'cls', 'lead', 'fuseNeeded']))
    for (const k of ['tag', 'serial', 'fuse', 'visual', 'polarity', 'earth', 'irV', 'ir', 'leak', 'rcdMs', 'works', 'result', 'action', 'date', 'next', 'label']) expect(kept, k).not.toContain(k)
    expect(t).not.toHaveProperty('clientName')
  })
})
