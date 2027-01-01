// Smaller work, and what goes with a job: Minor Works, the report by eye, remedial work, danger and isolation, the site
// records and charge points. What each of them asks for, which boxes are there only where they are wanted, what one starts
// with from the job, and what goes over from one to the next.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate, type Start } from './autofill'
import { checkCertificate } from './check'
import { FORM, formOf } from './forms'
import { DANGER, EV, HANDOVER, ISOLATION, MEIWC, MEIWC_MANY, REMEDIAL, REMEDIAL_PART, RISK, VISUAL } from './formsMinor'
import { frontOf } from './front'
import { copyCert } from './life'
import { applyPull, planPull } from './merge'
import { REMEDIAL_DONE } from './names'
import { fillUsual } from './quickSteps'
import { askedFor, BOARD_FIELDS, chkKey, mayBeUnsigned, partsOn, rows, tblKey, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'
import { SECOND } from './second'
import { ALL_PARTS, templateData } from './templates'
import { THEIRS_MINOR } from './theirsMinor'

const S = defaultSettings()
const OURS = [MEIWC, MEIWC_MANY, VISUAL, REMEDIAL, DANGER, ISOLATION, RISK, HANDOVER, EV]
type Data = Record<string, unknown>
const fields = (f: FormDef): FieldDef[] => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : []))
const box = (f: FormDef, id: string) => fields(f).find((x) => x.id === id)
const list = (f: FormDef, id: string) => f.sections.find((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.kind === 'checklist' && s.id === id)
const table = (f: FormDef, id: string) => f.sections.find((s): s is Extract<SectionDef, { kind: 'table' }> => s.kind === 'table' && s.id === id)
const roles = (f: FormDef) => f.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : []))
/** The boxes that are there to be filled in, going by what is said so far. */
const asked = (f: FormDef, data: Data = {}) => partsOn(f, data).flatMap((s) => (s.kind === 'fields' ? askedFor(s.fields, data).map((x) => x.id) : []))
/** The ones that are not there with one answer and are with another. */
const added = (f: FormDef, without: Data, given: Data) => asked(f, given).filter((id) => !asked(f, without).includes(id))
const refs = (f: FormDef, id: string) => list(f, id)!.items.map((x) => x.ref ?? '')

/** The demo house, with none of the certificates it comes with. */
const house = (): Project => Object.assign(buildDemo(), { certificates: [] })
const circuit = (p: Project, name: string) => p.circuits.find((c) => c.name.startsWith(name))!
const start = (f: FormDef, p: Project, o: Start = {}) => newCertificate(f.id, p, S, o)
const issued = (c: Certificate, day: string): Certificate => ({ ...c, status: 'issued', issued: day })

describe('the forms for smaller work and what goes with a job', () => {
  it('have the parts there are to fill in, in the order that they are done in', () => {
    expect(Object.fromEntries(OURS.map((f) => [f.id, f.sections.map((s) => s.id).join(' ')]))).toEqual({
      meiwc: 'client works earthing circuit readings sign guidance',
      'meiwc-many': 'client works work earthing boards instruments sign guidance',
      visual: 'client installation visit supply particulars cuNotices finals bathroom cabling tried obs summary next sign guidance',
      remedial: 'client report works result sign guidance',
      danger: 'client installation danger risks action further sign guidance',
      isolation: 'client what isolated steps instruments restore sign guidance',
      risk: 'job hazards controls sign',
      handover: 'client work materials handover sign',
      ev: 'client charger supply protection checks sign guidance',
    })
    // and no two parts, boxes or lines of one go by the same name
    for (const f of OURS) for (const all of [f.sections.map((s) => s.id), fields(f).map((x) => x.id), ...f.sections.map((s) => (s.kind === 'checklist' ? s.items.map((x) => x.no) : []))]) expect(new Set(all).size, f.id).toBe(all.length)
  })

  it('have every one of their boxes', () => {
    const [who, bonded] = ['clientName clientPhone clientEmail clientAddress', 'bondWater bondGas bondOil']
    const [said, sound] = ['departures permittedExceptions riskAssessment dateCompleted existingComments', `earthing ze earthPresent earthCsa bondCsa ${bonded} bondSteel bondOther earthingAdequate`]
    expect(Object.fromEntries(OURS.map((f) => [f.id, fields(f).map((x) => x.id).join(' ')]))).toEqual({
      meiwc: `${who} siteAddress extent ${said} ${sound} dbRef dbWhere circuitNo circuitRef refMethod wiringType liveCsa cpcCsa devBs devType devRating devKa maxZs ring rcdType rcdBs rcdRating rcdIdn rcdDelay afddFitted afddBs afddRating spdFitted spdBs spdType instMft r1r2 r2 ringR1 ringRn ringR2 irV irLL irLE polarity zs rcdMs rcdBtn afddBtn spdOk circuitRemarks`,
      'meiwc-many': `${who} siteAddress ${said} ${sound} instMft instContinuity instInsulation instLoop instRcd instElectrode`,
      visual: `${who} siteAddress extent inspDateFrom lastInspection operationalLimitations earthing meansEarthing electrodeType electrodeLocation supplyBs supplyType supplyRating supplyKa earthCondition metCondition ${bonded} bondOther dbWhere mainSwitch mainSwitchOther cuDevices cuBreakers cuDevicesOther cuRcd cuRcdBs cuRcdIdn cuCondition wiringSystem wiringCondition wiringOther generalCondition wiringAge alterations alterationsAge overall nextInspectionDate nextKind nextReason`,
      remedial: `${who} siteAddress reportNo reportInspected reportDate reportBy remedialResult dateCompleted outstanding remedialNotes`,
      danger: `${who} siteAddress dangerWhere dangerDate dangerTime dangerWhat circuitRef dangerCode dangerAction dangerLive dangerWhyOn dangerNext dangerTold`,
      isolation: `${who} siteAddress circuitRef equipmentWhere dbRef isoWhere extent isoDate isoTime isoLock isoKey isoHow isoHowOther isoLocksAt isoNoticesAt isoOther isoComments isoHandedTo instVoltage instProving isoRestoredTime isoTested isoNotes`,
      risk: 'siteAddress extent raDate raBy raWho raOthers raPpe raLive raLiveWhy raControls raResidual raContact raHospital raChanges',
      handover: `${who} siteAddress jobDate jobArrive jobLeave jobRef jobDone extent jobRest jobExtra jobFurther jobHours jobCerts jobComments`,
      ev: `${who} siteAddress evLocation evMake evModel evSerial evRating evMode evCount evRatingOther evSmart evSmartRegs earthing evPhases evLooped supplyBs supplyType supplyRating maxDemand evLoad evLoadHow evDno evDnoDate evDnoRef dno mpan circuitRef devRating liveCsa evRcd evRcdOther evPen electrodeRa evCert`,
    })
  })

  it('have every line of their lists and every column of their tables', () => {
    const lists = OURS.flatMap((f) => f.sections.flatMap((s) => (s.kind === 'checklist' ? [`${f.id} ${s.id} ${s.items.length}`] : [])))
    expect(lists).toEqual(['visual cuNotices 4', 'visual bathroom 2', 'visual tried 4', 'danger risks 8', 'isolation steps 9', 'risk hazards 11', 'handover handover 5', 'ev checks 10'])
    const tables = OURS.flatMap((f) => f.sections.flatMap((s) => (s.kind === 'table' ? [`${f.id} ${s.id}: ${s.columns.map((c) => c.id).join(' ')}`] : [])))
    expect(tables).toEqual(['meiwc-many works: n what where circuit', 'visual finals: what result notes', 'remedial works: code item fault done how date cert', 'handover materials: item qty notes'])
    // twelve final circuits, the last two for anything else there is
    const finals = table(VISUAL, 'finals')!
    expect(finals.fixed).toBe(true)
    expect(finals.starts!.map((r) => r.what)).toEqual(['Lighting upstairs', 'Lighting downstairs', 'Socket-outlets upstairs', 'Socket-outlets downstairs', 'Cooker', 'Immersion heater', 'Shower', 'Heating', 'Smoke alarms', 'Equipment outdoors', 'Other', 'Other'])
    expect(finals.columns[1].options).toEqual(['', 'Satisfactory', 'Urgent attention required', 'Improvement required', 'Further investigation needed', 'Does not comply with the standard', 'N/A'])
    // five pieces of work to begin with, and as many more as there are
    expect(table(MEIWC_MANY, 'works')).toMatchObject({ numbered: 'n', starts: [{}, {}, {}, {}, {}], addLabel: expect.any(String) })
    expect(table(MEIWC_MANY, 'works')!.fixed).toBeUndefined()
  })

  it('have lost nothing that was asked for before', () => {
    for (const f of OURS) {
      const was = SECOND[f.id]
      if (!was) {
        expect(['meiwc-many', 'visual']).toContain(f.id)
        continue
      }
      for (const x of fields(was)) expect(box(f, x.id), `${f.id} ${x.id}`).toBeDefined()
      for (const r of roles(was)) expect(roles(f).map((x) => x.id), `${f.id} ${r.id}`).toContain(r.id)
      for (const s of was.sections) {
        // a list that keeps its name keeps its lines, so that a draft has its answers against the right ones
        if (s.kind === 'checklist') expect(list(f, s.id)?.items.map((x) => [x.no, x.text, x.ref]), `${f.id} ${s.id}`).toEqual(s.items.map((x) => [x.no, x.text, x.ref]))
        if (s.kind === 'table') for (const c of s.columns) expect(table(f, s.id)?.columns.map((x) => x.id), `${f.id} ${s.id}`).toContain(c.id)
      }
      // and every answer that could be given to a box can be given still
      for (const x of fields(was)) for (const o of x.options ?? []) expect(['', ...(box(f, x.id)!.options ?? [])], `${f.id} ${x.id}`).toContain(o)
    }
  })

  it('say which regulation it is that something is asked for by', () => {
    expect([refs(VISUAL, 'cuNotices'), refs(VISUAL, 'bathroom'), refs(VISUAL, 'tried')]).toEqual([['514.9.1', '514.12.2', '514.12.1', ''], ['701.415.2', '701.411.3.3'], ['643.10', '643.10', '643.10', '']])
    expect(refs(EV, 'checks')).toEqual(['722.311', '722.512.2', '722.411.4.1', '132.16', '722.531.3', '722.537', '', '', '', ''])
    for (const f of [MEIWC, MEIWC_MANY]) {
      expect(box(f, 'departures')!.label, f.id).toMatch(/120\.3, 133\.1\.2, 133\.1\.3 and 133\.5/)
      expect([box(f, 'permittedExceptions')!.label, box(f, 'riskAssessment')!.label].every((x) => x.includes('411.3.3')), f.id).toBe(true)
      expect(box(f, 'existingComments')!.label, f.id).toMatch(/644\.1\.2/)
    }
  })

  it('put in for themselves only what is plain and does no harm', () => {
    const ready = OURS.flatMap((f) => fields(f).filter((x) => x.usual).map((x) => `${f.id} ${x.id}: ${x.usual}`))
    const alike = ['departures: None', 'permittedExceptions: None', 'riskAssessment: N/A']
    expect(ready).toEqual([
      ...alike.map((x) => `meiwc ${x}`), 'meiwc afddFitted: No', 'meiwc afddBs: BS EN 62606', 'meiwc spdBs: BS EN 61643-11',
      ...alike.map((x) => `meiwc-many ${x}`), 'isolation isoComments: None', 'ev evCount: 1',
    ])
    // so the quick way says nothing for anybody of what was found, tested, decided or signed
    const p = house()
    for (const f of OURS) {
      const c = start(f, p)
      const { data } = fillUsual(f, c)
      const [was, now] = [c.data, data ?? c.data]
      const put = Object.keys(now).filter((k) => now[k] !== was[k])
      for (const k of put) expect(ready.map((x) => x.split(/[ :]/).slice(0, 2).join(' ')), `${f.id} ${k}`).toContain(`${f.id} ${k}`)
    }
    for (const f of OURS) for (const s of f.sections) if (s.kind === 'checklist') expect(s.items.filter((x) => x.usual), f.id).toEqual([])
  })

  it('are signed by whoever did the work, and by the others only where there are any', () => {
    expect(Object.fromEntries(OURS.map((f) => [f.id, roles(f).map((r) => `${r.id}${mayBeUnsigned(r) ? '?' : ''}`).join(' ')]))).toEqual({
      meiwc: 'declarant authoriser?',
      'meiwc-many': 'declarant authoriser?',
      visual: 'inspector',
      remedial: 'engineer customer?',
      danger: 'engineer customer?',
      isolation: 'engineer restored?',
      risk: 'engineer',
      handover: 'engineer customer?',
      ev: 'installer customer?',
    })
    // whoever signs for the work of a Minor Works certificate says where the departures are written down
    for (const f of [MEIWC, MEIWC_MANY]) {
      const at = f.sections.find((s) => s.kind === 'fields' && s.fields.some((x) => x.id === 'departures'))!.title
      expect(roles(f)[0].declaration).toMatch(new RegExp(`except as detailed under “${at}”\\.$`))
    }
    // and one that went out with letters to its parts still gives the letter
    expect([MEIWC, MEIWC_MANY].map((f) => /in Section .\.$/.exec(roles(formOf({ ...newCertificate(f.id, newProject('A job'), defaultSettings()), status: 'issued', laid: 3 })!)[0].declaration!)?.[0])).toEqual(['in Section B.', 'in Section C.'])
  })

  it('have a place for every box, tick and column of the other software’s that is said to be one of theirs', () => {
    expect(THEIRS_MINOR.map((k) => k.form)).toEqual(['meiwc-many', 'meiwc', 'visual', 'danger', 'isolation'])
    for (const k of THEIRS_MINOR) {
      const f = FORM[k.form]
      const paged = f.sections.some((s) => s.kind === 'boards')
      const has = (id: string): boolean => {
        const [what, of, no] = id.split(':')
        if (what === 'firm') return ['name', 'address', 'postcode', 'registration', 'phone'].includes(of)
        if (what === 'obs') return ['none', 'some', 'counted'].includes(of) && f.sections.some((s) => s.kind === 'observations')
        if (what === 'observations') return f.sections.some((s) => s.kind === 'observations')
        if (what === 'board') return (['again', 'other'].includes(of) || BOARD_FIELDS.some((x) => x.id === of)) && paged
        if (what === 'boards' || what === 'circuits') return paged
        if (what === 'chk') return !!list(f, of)?.items.some((x) => !no || x.no === no)
        // a line of a table that begins with some, and a column of it
        if (what === 'tbl') return !!table(f, of.split('#')[0]) && (!no || (Number(of.split('#')[1]) < table(f, of.split('#')[0])!.starts!.length && table(f, of.split('#')[0])!.columns.some((c) => c.id === no)))
        if (what === 'sig') return ['name', 'position', 'signature', 'date'].includes(no) && roles(f).some((r) => r.id === of)
        return id === 'number' || !!box(f, id)
      }
      for (const l of k.lines) {
        // nothing of theirs is left out
        expect(l.why, `${k.form} ${l.label}`).toBeUndefined()
        for (const id of l.id.split('+')) expect(has(id), `${k.form} ${id}`).toBe(true)
        if (l.is && box(f, l.id)?.options) expect(box(f, l.id)!.options, `${k.form} ${l.id}`).toContain(l.is)
      }
      for (const g of k.grids ?? []) {
        expect(has(g.to), `${k.form} ${g.to}`).toBe(true)
        for (const [, id] of (g.to.startsWith('tbl:') && g.cols) || []) expect(table(f, g.to.slice(4))!.columns.map((c) => c.id), `${k.form} ${id}`).toContain(id)
      }
    }
  })
})

describe('the boxes that are there only where they are wanted', () => {
  it('are few on a Minor Works certificate for a light with nothing special about it', () => {
    const none = { rcdType: 'N/A', ring: 'No', afddFitted: 'No', spdFitted: 'No' }
    const all = { rcdType: 'A', ring: 'Yes', afddFitted: 'Yes', spdFitted: 'Yes' }
    expect(added(MEIWC, none, { ...none, rcdType: 'A' })).toEqual(['rcdBs', 'rcdRating', 'rcdIdn', 'rcdDelay', 'rcdMs', 'rcdBtn'])
    expect(added(MEIWC, none, { ...none, ring: 'Yes' })).toEqual(['ringR1', 'ringRn', 'ringR2'])
    expect(added(MEIWC, none, { ...none, afddFitted: 'Yes' })).toEqual(['afddBs', 'afddRating', 'afddBtn'])
    expect(added(MEIWC, none, { ...none, spdFitted: 'Yes' })).toEqual(['spdBs', 'spdType', 'spdOk'])
    expect(asked(MEIWC, all)).toHaveLength(fields(MEIWC).length)
    expect(asked(MEIWC, none)).toHaveLength(fields(MEIWC).length - 15)
    // and the ones that say so are always asked
    for (const id of ['rcdType', 'ring']) expect(box(MEIWC, id), id).toMatchObject({ ask: true, need: 'should' })
  })

  it('stay where there is something in them, so that nothing is lost from a draft', () => {
    // one from before had no box for whether it was a ring, and may say nothing of the type of the RCD
    const was = { ringR1: '0.42', rcdMs: '26', afddFitted: 'No', afddBtn: 'N/A' }
    for (const id of Object.keys(was)) expect(asked(MEIWC, was), id).toContain(id)
    expect(asked(MEIWC, { ...was, rcdType: 'N/A' })).toContain('rcdMs')
    // an RCD whose type cannot be read has all the rest of it
    expect(asked(MEIWC, {})).toContain('rcdIdn')
  })

  it('have the name of whoever assessed it only where an older one had it: today that is whoever signs', () => {
    expect([{}, { raBy: 'Sam Carter' }].map((data) => asked(RISK, data).includes('raBy'))).toEqual([false, true])
  })

  it('are those that an answer on a report by eye asks for', () => {
    const facility = { meansEarthing: "Distributor's facility" }
    expect(added(VISUAL, facility, { meansEarthing: 'Installation earth electrode' })).toEqual(['electrodeType', 'electrodeLocation'])
    // both of them, as there is an electrode beside what the network gives
    expect(added(VISUAL, facility, { meansEarthing: box(VISUAL, 'meansEarthing')!.options!.at(-1) })).toEqual(['electrodeType', 'electrodeLocation'])
    expect(added(VISUAL, { cuRcd: 'None' }, { cuRcd: 'Some circuits' })).toEqual(['cuRcdBs', 'cuRcdIdn'])
    expect(added(VISUAL, {}, { cuDevices: 'Rewirable fuses (BS 3036)' })).toEqual([])
    expect(added(VISUAL, {}, { cuDevices: 'Rewirable fuses (BS 3036); RCBOs (BS EN 61009)' })).toEqual(['cuBreakers'])
    expect(added(VISUAL, {}, { cuDevices: 'Circuit-breakers (BS EN 60898); Other' })).toEqual(['cuBreakers', 'cuDevicesOther'])
    expect(added(VISUAL, {}, { mainSwitch: 'Other', wiringSystem: 'PVC twin and earth; Other', alterations: 'Yes' })).toEqual(['mainSwitchOther', 'wiringOther', 'alterationsAge'])
    expect(added(VISUAL, {}, { mainSwitch: 'RCD', wiringSystem: 'Lead-sheathed', alterations: 'Not apparent' })).toEqual([])
  })

  it('are the reasons for something that nobody should do lightly', () => {
    // a danger that was left on, and work on something live
    expect([asked(DANGER, { dangerLive: 'Yes' }), asked(DANGER, { dangerLive: 'No' })].map((x) => x.includes('dangerWhyOn'))).toEqual([false, true])
    expect([asked(RISK, { raLive: 'No' }), asked(RISK, { raLive: 'Yes' })].map((x) => x.includes('raLiveWhy'))).toEqual([false, true])
    expect([asked(HANDOVER, { jobDone: 'Finished' }), asked(HANDOVER, { jobDone: 'To be continued' })].map((x) => x.includes('jobRest'))).toEqual([false, true])
    // and what is left of the work a report asks for, where some of it is
    const left = (data: Data) => asked(REMEDIAL, data).filter((id) => ['outstanding', 'remedialNotes'].includes(id))
    expect([left({}), left({ remedialResult: REMEDIAL_DONE }), left({ remedialResult: REMEDIAL_PART })]).toEqual([[], ['remedialNotes'], ['outstanding']])
    expect(left({ remedialResult: REMEDIAL_DONE, outstanding: 'The old label was taken off' })).toEqual(['outstanding', 'remedialNotes'])
    // nobody is told for them that nothing is worked on live
    expect(box(RISK, 'raLive')).toMatchObject({ ask: true, need: 'should' })
    const p = house()
    for (const [f, data, says] of [[DANGER, { dangerLive: 'No' }, /Why it was not left isolated/], [RISK, { raLive: 'Yes' }, /Why it cannot be made dead/], [HANDOVER, { jobDone: 'To be continued' }, /What is still to be done/], [REMEDIAL, { remedialResult: REMEDIAL_PART }, /Still to be done/]] as const) {
      const c = start(f, p)
      Object.assign(c.data, data)
      expect(checkCertificate(f, c, p).map((x) => x.text).join(' '), f.id).toMatch(says)
    }
  })

  it('are what goes with an answer about a charge point, or about how something was isolated', () => {
    expect(added(EV, {}, { evLoad: 'Yes', evDno: 'Yes', evRating: 'Other', evRcd: 'Other' })).toEqual(['evRatingOther', 'evLoadHow', 'evDnoDate', 'evDnoRef', 'evRcdOther'])
    expect(added(EV, {}, { evLoad: 'No', evDno: 'No', evRating: '7.4 kW (32 A)' })).toEqual([])
    // there is an electrode on a TT supply, and where the charge point has an earth of its own
    const rod = box(EV, 'evPen')!.options!.filter((o) => asked(EV, { evPen: o }).includes('electrodeRa'))
    expect(rod).toEqual(['Not applicable (TN-S or TT)', 'Separate earth electrode (TT island)'])
    expect(added(ISOLATION, { isoHow: 'Fuses removed; Tags fitted' }, { isoHow: 'Fuses removed; Other' })).toEqual(['isoHowOther'])
  })
})

describe('what a look round comes to', () => {
  const says = (data: Data) => VISUAL.assess!(data)
  const seen = (...codes: string[]) => ({ obs: codes.map((code, i) => ({ id: `o${i}`, code, text: 'Something', where: '' })) })
  const finals = (...results: string[]) => ({ [tblKey('finals')]: table(VISUAL, 'finals')!.starts!.map((r, i): Row => ({ ...r, result: results[i] ?? r.result ?? '' })) })

  it('is one of two things, and what the first of them means is printed over it', () => {
    expect(box(VISUAL, 'overall')!.options).toEqual(['SATISFACTORY', 'UNSATISFACTORY'])
    expect(VISUAL.sections.find((s) => s.id === 'summary')).toMatchObject({ note: expect.stringMatching(/^This goes by what could be seen\. SATISFACTORY means visually not unsatisfactory/) })
  })

  it('is not satisfactory with one C1 or C2, whatever else there is', () => {
    expect(says({ ...finals('Satisfactory'), ...seen('C2', 'C3') })).toMatchObject({ level: 'bad', label: 'UNSATISFACTORY' })
    expect(says(seen('C1'))).toMatchObject({ level: 'bad', label: 'UNSATISFACTORY' })
  })

  it('is satisfactory with nothing coded, or an improvement, and is left to be decided with an FI', () => {
    expect(says(finals('Satisfactory', 'Satisfactory'))).toMatchObject({ level: 'ok', label: 'SATISFACTORY' })
    expect(says({ ...finals('Improvement required'), ...seen('C3') })).toMatchObject({ level: 'ok', label: 'SATISFACTORY' })
    expect(says({ ...finals('Satisfactory'), ...seen('FI') }).level).toBe('warn')
  })

  it('is not said while there is something still to say', () => {
    // the two lines for anything else begin with N/A, and that is not something looked at
    expect(says(finals())).toMatchObject({ level: 'none', label: 'Not inspected yet' })
    expect(says({})).toMatchObject({ level: 'none', label: 'Not inspected yet' })
    for (const wrong of [finals('Does not comply with the standard'), finals('Urgent attention required'), { [chkKey('bathroom', '2')]: '✗' }, { cuCondition: 'Unsatisfactory' }, { earthCondition: 'Unsatisfactory' }]) expect(says(wrong)).toMatchObject({ level: 'none', label: 'Not coded yet' })
    // one observation is not enough for two things that are wrong
    expect(says({ cuCondition: 'Unsatisfactory', [chkKey('tried', '1')]: '✗', ...seen('C3') })).toMatchObject({ level: 'none', label: 'Not coded yet' })
  })

  it('is asked for before it goes out: how the earth, the consumer unit, the wiring and each circuit looked', () => {
    const p = house()
    const c = start(VISUAL, p)
    const looked = ['earthCondition', 'metCondition', 'cuCondition', 'wiringCondition']
    const still = () => checkCertificate(VISUAL, c, p).map((x) => x.field).filter((id) => looked.includes(id!))
    expect(still().sort()).toEqual([...looked].sort())
    // that it could not be seen is an answer as well
    Object.assign(c.data, Object.fromEntries(looked.map((id) => [id, 'Not seen'])))
    expect(still()).toEqual([])
    expect(table(VISUAL, 'finals')!.columns.map((x) => x.need)).toEqual([undefined, 'should', undefined])
  })
})

describe('starting one from the job', () => {
  it('has a Minor Works certificate say which board it is, where that is, and which circuit, each in its own box', () => {
    const p = house()
    const c = start(MEIWC, p, { scope: [circuit(p, 'Lights — ground').id] })
    expect(c.data).toMatchObject({ dbRef: 'Consumer unit', dbWhere: 'Utility, Ground floor, House — Consumer unit', circuitNo: '3', circuitRef: 'Lights — ground floor', devBs: 'BS EN 61009', devRating: '6' })
    expect(c.data).toMatchObject({ ring: 'No', rcdType: 'A', rcdBs: 'BS EN 61009', rcdRating: '6', rcdIdn: '30', afddFitted: 'No', spdFitted: 'Yes', spdType: 'T2' })
    // on the front of it they are together again
    expect(frontOf(c, p).facts).toContainEqual(['Circuit', '3. Lights — ground floor'])
  })

  it('asks on either Minor Works certificate whether the earth is there, and good enough for the work', () => {
    const p = house()
    for (const f of [MEIWC, MEIWC_MANY]) expect(checkCertificate(f, start(f, p), p).map((x) => x.field), f.id).toEqual(expect.arrayContaining(['earthPresent', 'earthingAdequate']))
  })

  it('has it say nothing of a ring that is not one, nor of an RCD or a surge device that is not there', () => {
    const p = house()
    const [ring, main] = [start(MEIWC, p, { scope: [circuit(p, 'Sockets — first').id] }), start(MEIWC, p, { scope: [circuit(p, 'Garage sub-main').id] })]
    expect(ring.data.ring).toBe('Yes')
    expect(main.data).toMatchObject({ ring: 'No', rcdType: 'N/A' })
    for (const id of ['rcdBs', 'rcdRating', 'rcdIdn', 'rcdMs', 'rcdBtn', 'ringR1', 'afddBtn']) expect([undefined, ''], id).toContain(main.data[id])
    for (const id of ['rcdBs', 'rcdMs', 'ringR1', 'afddBtn']) expect(asked(MEIWC, main.data), id).not.toContain(id)
    // the board in the garage has no surge device. The one before it has, and whether that looks after this circuit too is for whoever signs to say
    const [lights, consumer] = [circuit(p, 'Garage lights').id, p.boards.find((b) => b.name === 'Consumer unit')!]
    const garage = start(MEIWC, p, { scope: [lights] })
    expect(garage.data.dbRef).toBe('Garage CU')
    expect(garage.data.spdFitted).toBeUndefined()
    expect(asked(MEIWC, garage.data)).not.toContain('spdType')
    // with none on any board there is none
    consumer.spd = false
    expect(start(MEIWC, p, { scope: [lights] }).data.spdFitted).toBe('No')
  })

  it('has several pieces of work say what was read at the board their circuits are on, where they are all on the one', () => {
    const p = house()
    const [consumer, garage] = ['Consumer unit', 'Garage CU'].map((name) => p.boards.find((b) => b.name === name)!)
    Object.assign(consumer, { zdb: 0.22 })
    Object.assign(garage, { zdb: 0.41 })
    const ze = (...names: string[]) => start(MEIWC_MANY, p, { scope: names.map((n) => circuit(p, n).id) }).data.ze
    expect([ze('Cooker', 'Electric shower'), ze('Garage lights'), ze('Cooker', 'Garage lights')]).toEqual(['0.22', '0.41', undefined])
    // where nothing was read at the board in the garage, what the supply has is not put in for it
    delete garage.zdb
    expect([ze('Garage lights'), start(MEIWC, p, { scope: [circuit(p, 'Garage lights').id] }).data.ze]).toEqual([undefined, undefined])
    expect(start(MEIWC, p, { scope: [circuit(p, 'Cooker').id] }).data.ze).toBe('0.22')
    expect([box(MEIWC, 'ze')!.label, box(MEIWC_MANY, 'ze')!.label]).toEqual(['circuit', 'circuits'].map((x) => `Earth fault loop impedance at the board supplying the ${x}, Zdb`))
  })

  it('has a line for each circuit that several pieces of work were on, for what was done to be written beside', () => {
    const p = house()
    const scope = [circuit(p, 'Garage lights').id, circuit(p, 'Electric shower').id, circuit(p, 'Sockets — first').id]
    const c = start(MEIWC_MANY, p, { scope })
    const on = rows(c.data, 'works')
    // board by board and in the order of the ways, however they were chosen
    expect(on.map((r) => r.circuit)).toEqual(['Consumer unit · 2. Sockets — first floor', 'Consumer unit · 6. Electric shower', 'Garage CU · 2. Garage lights'])
    expect(on.every((r) => r.what === '' && r.where === '')).toBe(true)
    expect(checkCertificate(MEIWC_MANY, c, p).map((x) => x.text).join(' ')).toMatch(/3 lines have nothing under “What was done”/)
    // with only one board there is no need to say which
    const small = house()
    small.boards = small.boards.slice(0, 1)
    small.circuits = small.circuits.filter((x) => x.boardId === small.boards[0].id)
    expect(rows(start(MEIWC_MANY, small, { scope: [circuit(small, 'Cooker').id] }).data, 'works').map((r) => r.circuit)).toEqual(['5. Cooker'])
    // and with none chosen it has the lines it always begins with
    expect(c.data[tblKey('works')]).toBeDefined()
    expect(start(MEIWC_MANY, p).data[tblKey('works')]).toBeUndefined()
  })

  it('leaves what has been written about each piece of work alone when the job is looked at again', () => {
    const p = house()
    const c = start(MEIWC_MANY, p, { scope: [circuit(p, 'Cooker').id, circuit(p, 'Electric shower').id] })
    const written = [{ what: 'Cooker switch replaced', where: 'Kitchen', circuit: '5' }, { what: 'Pull cord replaced', where: 'Bathroom', circuit: '6' }, { what: 'Bonding clamp renewed', where: 'Utility', circuit: '' }]
    c.data[tblKey('works')] = written
    const plan = planPull(MEIWC_MANY, c, p, S)
    expect(plan.tables).toEqual([])
    applyPull(c, MEIWC_MANY, plan, { diffs: new Set(plan.diffs.keys()), added: true, gone: true, tables: true, obs: true }, p, S)
    expect(rows(c.data, 'works')).toEqual(written)
  })

  it('has a report by eye say what the consumer unit is, and nothing of how it looked', () => {
    const p = house()
    const c = start(VISUAL, p)
    expect(c.data).toMatchObject({
      dbWhere: 'Utility, Ground floor, House — Consumer unit',
      mainSwitch: 'Isolator',
      cuDevices: 'Circuit-breakers (BS EN 60898); RCBOs (BS EN 61009)',
      cuBreakers: 'B',
      cuRcd: 'Some circuits',
      cuRcdBs: 'BS EN 61009',
      cuRcdIdn: '30',
    })
    for (const id of ['earthCondition', 'metCondition', 'cuCondition', 'wiringCondition', 'wiringSystem', 'overall', 'generalCondition', 'extent', 'operationalLimitations', 'inspDateFrom', 'nextInspectionDate', 'nextKind']) expect(c.data[id], id).toBeUndefined()
    // each of the devices is one of the answers there is a box for
    for (const x of String(c.data.cuDevices).split('; ')) expect(box(VISUAL, 'cuDevices')!.options).toContain(x)
    // a way with nothing on it has nothing to say
    for (const x of p.circuits) if (x.ocpd.type === 'RCBO') x.name = `Spare ${x.way}`
    expect(start(VISUAL, p).data).toMatchObject({ cuDevices: 'Circuit-breakers (BS EN 60898)', cuRcd: 'None' })
    // and fuses are what they are
    circuit(p, 'Garage sub-main').ocpd = { ...circuit(p, 'Garage sub-main').ocpd, type: 'BS3036' }
    const old = start(VISUAL, p).data
    expect(old).toMatchObject({ cuDevices: 'Rewirable fuses (BS 3036)' })
    expect(asked(VISUAL, old)).not.toContain('cuBreakers')
  })

  it('has it say when the installation was last inspected and tested, where a report on it has been issued here', () => {
    const p = house()
    expect(start(VISUAL, p).data.lastInspection).toBeUndefined()
    const last = newCertificate('eicr', p, S)
    Object.assign(last.data, { inspDateFrom: '2024-03-04', inspDateTo: '2024-03-05' })
    p.certificates = [issued(last, '2024-03-06')]
    expect(start(VISUAL, p).data.lastInspection).toBe('2024-03-05')
    // a report by eye has no box for whether the records are there, so it is given nothing for one
    expect(start(VISUAL, p).data.recordsAvailable).toBeUndefined()
  })

  it('has a confirmation of remedial work begin with the report, whose it is, and everything on it that was coded', () => {
    const p = house()
    const report = newCertificate('eicr', p, S)
    Object.assign(report.data, { clientName: 'Sam Carter', clientEmail: 'sam@carter.example', clientAddress: '2 Mill Lane', siteAddress: '1 High Street', inspDateFrom: '2026-03-04', inspDateTo: '2026-03-05', obs: [{ id: 'a', code: 'C2', text: 'No bonding to the gas pipe', where: 'Meter cupboard' }, { id: 'b', code: 'C3', text: 'No surge protection', where: '' }] })
    const c = start(REMEDIAL, p, { about: issued(report, '2026-03-06') })
    expect(c.data).toMatchObject({ clientName: 'Sam Carter', clientEmail: 'sam@carter.example', clientAddress: '2 Mill Lane', siteAddress: '1 High Street', reportInspected: '2026-03-05', reportDate: '2026-03-06' })
    expect(rows(c.data, 'works')[0]).toMatchObject({ code: 'C2', done: '' })
    expect(c.data.remedialResult).toBeUndefined()
    expect(box(REMEDIAL, 'remedialResult')!.options).toContain(REMEDIAL_PART)
  })

  it('has an isolation say where the way is locked off and, where all of it is in one place, where the circuit is', () => {
    const p = house()
    const [sockets, shower] = [start(ISOLATION, p, { of: circuit(p, 'Sockets — first').id }), start(ISOLATION, p, { of: circuit(p, 'Smoke').id })]
    expect(sockets.data).toMatchObject({ circuitRef: 'Consumer unit · 2. Sockets — first floor', dbRef: 'Consumer unit, way 2 (RCBO B32 A)', isoWhere: 'Utility, Ground floor, House' })
    expect(sockets.data.equipmentWhere).toBeUndefined()
    expect(shower.data.equipmentWhere).toBeUndefined()
    const only = p.points.find((x) => x.circuitId === circuit(p, 'Electric shower').id)!
    p.points = p.points.filter((x) => x === only || x.circuitId !== only.circuitId)
    expect(start(ISOLATION, p, { of: only.circuitId }).data.equipmentWhere).toBeTruthy()
    // nothing is said of a lock, a tag, a time or a step: those are for whoever did it
    for (const id of ['isoDate', 'isoTime', 'isoLock', 'isoKey', 'isoHow', 'isoLocksAt', 'isoNoticesAt', 'isoOther', chkKey('steps', '3'), chkKey('steps', '7')]) expect(sockets.data[id], id).toBeUndefined()
  })

  it('has a notice of danger say what was found and where, and leaves the risks and what was done to be said', () => {
    const p = house()
    const c = start(DANGER, p, { of: p.observations[0].id })
    expect(c.data).toMatchObject({ dangerWhat: p.observations[0].text, dangerCode: 'C2 — Potentially dangerous' })
    expect(c.data.dangerWhere).toBeTruthy()
    for (const id of ['dangerAction', 'dangerLive', 'dangerNext', 'dangerTold', chkKey('risks', '1')]) expect(c.data[id], id).toBeUndefined()
    // as many of the risks as there are, or none
    expect(list(DANGER, 'risks')).toMatchObject({ pick: true, outcomes: ['✓'] })
  })

  it('has a charge point say which it is, where it is and what feeds it', () => {
    const c = start(EV, house())
    expect(c.data).toMatchObject({ evLocation: 'Outside, Ground floor, Garage', circuitRef: 'Garage CU · 3. EV charge point', devRating: 'RCBO B32 A', earthing: 'TN-C-S (PME)', evPhases: 'Single-phase' })
    for (const id of ['evDno', 'evPen', 'evRcd', 'evLooped', 'evSmartRegs', 'maxDemand', 'evCert']) expect(c.data[id], id).toBeUndefined()
  })
})

describe('the next one from the last', () => {
  const keep = { details: true, schedule: true, results: false, obs: false }
  /** Another of the same, from one with these answers. */
  const next = (f: FormDef, data: Data) => {
    const p = house()
    const c = start(f, p)
    Object.assign(c.data, data)
    return copyCert(issued(c, '2026-01-05'), f, keep, p, S).data
  }

  it('has what the place is, and nothing of how it was found or what was done there', () => {
    const looked = { siteAddress: '1 High Street', dbWhere: 'Hall cupboard, metal', mainSwitch: 'RCD', cuDevices: 'Rewirable fuses (BS 3036)', wiringSystem: 'Lead-sheathed' }
    const found = { earthCondition: 'Satisfactory', metCondition: 'Satisfactory', cuCondition: 'Unsatisfactory', wiringCondition: 'Satisfactory', wiringAge: '40', alterations: 'Yes', overall: 'SATISFACTORY', generalCondition: 'Good', inspDateFrom: '2026-01-04', [chkKey('cuNotices', '1')]: '✓', [chkKey('tried', '1')]: '✓' }
    const visual = next(VISUAL, { ...looked, ...found })
    expect(visual).toMatchObject(looked)
    for (const id of Object.keys(found)) expect(visual[id], id).toBeUndefined()
    // the final circuits are there to be looked at again
    const again = next(VISUAL, { [tblKey('finals')]: [{ what: 'Lighting upstairs', result: 'Satisfactory', notes: 'All in order' }] })
    expect((again[tblKey('finals')] as Row[] | undefined)?.some((r) => r.result === 'Satisfactory' || r.notes)).not.toBe(true)
  })

  it('never says of another danger, or of another day, what was said of the last', () => {
    const danger = next(DANGER, { dangerWhat: 'Live parts exposed', dangerWhere: 'Kitchen', dangerTime: '10:15', dangerDate: '2026-01-04', dangerAction: 'Switched off', dangerLive: 'Yes', [chkKey('risks', '1')]: '✓' })
    for (const id of ['dangerWhat', 'dangerWhere', 'dangerTime', 'dangerDate', 'dangerAction', 'dangerLive', chkKey('risks', '1')]) expect(danger[id], id).toBeUndefined()
    const isolated = next(ISOLATION, { circuitRef: 'Lighting', isoLock: 'L4', isoKey: 'Sam Carter', isoHow: 'Safety locks fitted; Tags fitted', isoLocksAt: 'The board', isoTime: '09:10', [chkKey('steps', '4')]: '✓' })
    for (const id of ['isoLock', 'isoKey', 'isoHow', 'isoLocksAt', 'isoTime', chkKey('steps', '4')]) expect(isolated[id], id).toBeUndefined()
    const job = next(HANDOVER, { jobDate: '2026-01-04', jobArrive: '08:00', jobLeave: '16:30', jobDone: 'Finished', jobHours: '8.5', jobCerts: 'MW-0004', jobComments: 'Very tidy' })
    for (const id of ['jobDate', 'jobArrive', 'jobLeave', 'jobDone', 'jobHours', 'jobCerts', 'jobComments']) expect(job[id], id).toBeUndefined()
    // what a report asks for is still there to be done, and what was done about it is not said again
    const [line] = next(REMEDIAL, { [tblKey('works')]: [{ code: 'C2', item: '5.12.1', fault: 'No RCD', done: '✓', how: 'RCBO fitted', date: '2026-01-04', cert: 'MW-0007' }] })[tblKey('works')] as Row[]
    expect(line).toMatchObject({ code: 'C2', item: '5.12.1', fault: 'No RCD', done: '', how: '', date: '', cert: '' })
    // another charge point of the same make has a number of its own, and is notified for itself
    const ev = next(EV, { evMake: 'Example EV', evModel: 'Seven', evSerial: '0001', evSmartRegs: 'Yes', evDno: 'Yes', evDnoRef: 'N-1', evCert: 'EIC-0002' })
    expect(ev).toMatchObject({ evMake: 'Example EV', evModel: 'Seven' })
    for (const id of ['evSerial', 'evSmartRegs', 'evDno', 'evDnoRef', 'evCert']) expect(ev[id], id).toBeUndefined()
  })

  it('and a template has none of what is about one job', () => {
    const t = templateData(ISOLATION, { circuitRef: 'Lighting', equipmentWhere: 'Hall', isoWhere: 'Utility', isoHow: 'Fuses removed', isoLock: 'L4', isoOther: 'None', isoHandedTo: 'Sam Carter', isoTested: 'Yes', instVoltage: 'Two-pole tester' }, ALL_PARTS)
    expect(t).toEqual({ instVoltage: 'Two-pole tester' })
    const v = templateData(VISUAL, { dbWhere: 'Hall', cuCondition: 'Satisfactory', overall: 'SATISFACTORY', operationalLimitations: 'Lofts are not entered', nextKind: 'Full periodic, with tests' }, ALL_PARTS)
    expect(v).toEqual({ operationalLimitations: 'Lofts are not entered', nextKind: 'Full periodic, with tests' })
    const m = templateData(MEIWC, { dbRef: 'DB1', dbWhere: 'Hall', circuitNo: '3', circuitRef: 'Lights', zs: '1.2', permittedExceptions: 'None' }, ALL_PARTS)
    expect(m).toEqual({ permittedExceptions: 'None' })
    // whether to work live, and what risk is left, is decided afresh for every job
    const r = templateData(RISK, { raWho: 'Occupants', raPpe: 'Gloves', raLive: 'No', raResidual: 'Low — proceed', raHospital: 'The nearest' }, ALL_PARTS)
    expect(r).toEqual({ raWho: 'Occupants', raPpe: 'Gloves' })
    const e = templateData(EV, { evMake: 'Example EV', evCount: '1', evSmart: 'Yes', evSmartRegs: 'Yes', evPhases: 'Single-phase', evLooped: 'No' }, ALL_PARTS)
    expect(e).toEqual({ evMake: 'Example EV', evCount: '1' })
  })
})
