// The certificate and the report for BS 7671 that have circuits on them, in every cut there is of them, and the extra sheets:
// what each asks for and when, which regulation each line of a schedule goes by, who signs, what one starts with from the job,
// and what goes over to the next.

import { describe, expect, it } from 'vitest'
import { STANDARD } from '../elec/bs7671'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { pickId, pickOf } from './forms'
import { EIC, EICR } from './formsCircuits'
import { SHEET_BOARD, SHEET_COMMENTS, SHEET_DEVIATIONS, SHEET_OBSERVATIONS } from './formsSheets'
import { copyCert, samePlace } from './life'
import { buildPdf } from './pdf'
import { OBS_LIBRARY } from './phrases'
import { putUsual, quickSteps } from './quickSteps'
import { EIC_ITEMS, EICR_ITEMS } from './schedules'
import { EICR_FULL_ITEMS } from './schedulesFull'
import { askedFor, BOARD_FIELDS, boards, chkKey, CODED, CODED_FULL, FIRM_PARTS, itemLabel, mayBeUnsigned, partsOn, rolesOn, sigKey, tblKey, type CheckItem, type FieldDef, type FormDef, type SectionDef } from './schema'
import { SECOND } from './second'
import { ALL_PARTS, templateData } from './templates'
import { itemFor } from './theirs'
import { THEIRS_CIRCUITS } from './theirsCircuits'

const S = defaultSettings()
const [ONE, RENTED, FULL] = [pickOf('eic:one')!, pickOf('eicr:rented')!, pickOf('eicr:full')!]
const [CERTS, REPORTS, SHEETS] = [[EIC, ONE], [EICR, RENTED, FULL], [SHEET_BOARD, SHEET_DEVIATIONS, SHEET_COMMENTS, SHEET_OBSERVATIONS]]
type Of<K extends SectionDef['kind']> = Extract<SectionDef, { kind: K }>
const part = <K extends SectionDef['kind']>(f: FormDef, id: string, kind: K): Of<K> | undefined => f.sections.find((s): s is Of<K> => s.kind === kind && s.id === id)
const fields = (f: FormDef): FieldDef[] => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : []))
const box = (f: FormDef, id: string) => fields(f).find((x) => x.id === id)
const list = (f: FormDef) => part(f, f === FULL ? CODED_FULL : CODED, 'checklist')!
const roles = (f: FormDef) => part(f, 'sign', 'signatures')!.roles
const lines = (items: readonly CheckItem[]) => items.filter((x) => !x.head)
const shown = (x: CheckItem) => x.as ?? x.no
/** The boxes of each part, by its id. */
const boxesBy = (f: FormDef) => Object.fromEntries(f.sections.flatMap((s) => (s.kind === 'fields' ? [[s.id, s.fields.map((x) => x.id).join(' ')]] : [])))
/** The boxes that are there, going by what is said in them. */
const boxesOn = (f: FormDef, data: Record<string, unknown>) => partsOn(f, data).flatMap((s) => (s.kind === 'fields' ? askedFor(s.fields, data).map((x) => x.id) : []))
/** What is there with one answer and not with the other. */
const only = (f: FormDef, a: Record<string, unknown>, b: Record<string, unknown>) => boxesOn(f, a).filter((id) => !boxesOn(f, b).includes(id))
/** What each line of a list goes by: one line of writing for every part of it. */
const refs = (items: readonly CheckItem[]) => {
  const out: string[] = []
  for (const x of items) {
    if (x.head && /^\d+\.0$/.test(x.no)) out.push(`${x.no}${x.ref ? ` (${x.ref})` : ''}`)
    else if (x.ref) out[out.length - 1] += ` | ${shown(x)} ${x.ref}`
  }
  return out
}
/** What is written on each page of the PDF. */
const pages = async (c: Certificate, f: FormDef, p: Project) => {
  const doc = await buildPdf(c, f, p, S)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}
const by = (role: string, name: string, more: Record<string, string> = {}) => Object.fromEntries(Object.entries({ name, position: 'Electrician', date: '2026-06-01', ...more }).map(([k, v]) => [sigKey(role, k), v]))

const SUPPLY = 'earthing acdc liveConductors dcWires supplies liveOther u u0 freq ipf ze zeHow polaritySupply otherSources supplyBs supplyType supplyRating supplyKa'
const PARTICULARS =
  'meansEarthing electrodeType electrodeLocation electrodeRa electrodeMethod maxDemand maxDemandBasis earthMaterial earthCsa earthVerified bondMaterial bondCsa bondVerified bondWater bondGas bondOil bondSteel bondLightning bondOther mainLocation mainBs mainPoles mainRating mainVoltage mainFuse mainType mainKa mainRcdType mainIdn mainDelay mainTime mainRcdKa'
const TESTERS = 'instMft instContinuity instInsulation instLoop instRcd instElectrode'

describe('the certificate and the report for BS 7671', () => {
  it('have every box, by the part it is in', () => {
    const eic = {
      client: 'clientName clientPhone clientEmail clientAddress',
      installation: 'siteAddress workType premises premisesOther extent existingComments',
      design: 'departures departuresConstruction departuresInspection permittedExceptions riskAssessment designShared nextInspection schedInspections schedTests',
      supply: SUPPLY,
      particulars: PARTICULARS,
      instruments: TESTERS,
    }
    expect(boxesBy(EIC)).toEqual(eic)
    // one person for all of it has one set of departures, and nobody to share the design with
    expect(boxesBy(ONE)).toEqual({ ...eic, design: 'departures permittedExceptions riskAssessment nextInspection schedInspections schedTests' })
    const eicr = {
      client: 'clientName clientPhone clientEmail clientAddress',
      reason: 'reason inspDateFrom inspDateTo',
      installation: 'occupier premises premisesOther siteAddress wiringAge alterations alterationsAge recordsAvailable lastInspection',
      extent: 'extent agreedLimitations agreedWith operationalLimitations',
      summary: 'generalCondition overall',
      recommendations: 'nextInspectionDate nextReason',
      schedules: 'schedInspections schedTests',
      supply: SUPPLY,
      particulars: PARTICULARS,
      instruments: TESTERS,
    }
    for (const f of REPORTS) expect(boxesBy(f), pickId(f)).toEqual(eicr)
  })

  it('have their parts in the order of the model forms, those of a report under its letters', () => {
    for (const f of CERTS) expect(f.sections.map((s) => s.id).join(' '), pickId(f)).toBe('client installation design supply particulars insp boards instruments sign guidance')
    for (const f of REPORTS) {
      expect(f.sections.map((s) => s.id).join(' '), pickId(f)).toBe(`client reason installation extent summary recommendations sign schedules supply particulars obs ${list(f).id} boards instruments guidance`)
      expect(f.sections.slice(0, 11).map((s) => s.title.slice(0, 3)), pickId(f)).toEqual([...'ABCDEFGHIJK'].map((x) => `${x}. `))
      expect(box(f, 'overall')?.options, pickId(f)).toEqual(['SATISFACTORY', 'UNSATISFACTORY'])
    }
    for (const f of [...CERTS, ...REPORTS]) expect(f.standard, pickId(f)).toBe(STANDARD)
  })

  it('have lost nothing that was asked for before, and every line of the schedule has the number it had', () => {
    for (const f of [EIC, EICR]) {
      const old = SECOND[f.id]!
      expect(fields(old).map((x) => x.id).filter((id) => !box(f, id)), f.id).toEqual([])
      expect(list(f).items.map((x) => x.no), f.id).toEqual(list(old).items.map((x) => x.no))
      expect(list(f).outcomes, f.id).toEqual(list(old).outcomes)
      expect(roles(old).map((r) => r.id).filter((id) => !roles(f).some((r) => r.id === id)), f.id).toEqual([])
    }
    // what is worded anew here leaves the lists that the ones gone out are printed from as they were
    const says = (items: readonly CheckItem[], no: string) => items.find((x) => x.no === no)?.text
    expect(EIC_ITEMS.length + lines(EICR_ITEMS).length).toBe(16 + 84)
    expect([says(EICR_ITEMS, '4.23'), says(list(EICR).items, '4.23')]).toEqual(['Presence and operation of AFDD(s), where fitted or required', 'Confirmation of indication that AFDD(s) are operational'])
  })

  it('offer a ready answer only where nothing is read, looked at or decided', () => {
    const ready = (f: FormDef) => Object.fromEntries(fields(f).flatMap((x) => (x.usual ? [[x.id, x.usual]] : [])))
    const supplied = { acdc: 'AC', supplies: '1', u0: '230', freq: '50', earthMaterial: 'Copper', bondMaterial: 'Copper' }
    const kept = { departures: 'None', permittedExceptions: 'None', riskAssessment: 'N/A', nextInspection: '10 years', ...supplied }
    expect(ready(EIC)).toEqual({ ...kept, departuresConstruction: 'None', departuresInspection: 'None' })
    expect(ready(ONE)).toEqual(kept)
    for (const f of REPORTS) expect(ready(f), pickId(f)).toEqual({ agreedLimitations: 'None', operationalLimitations: 'None', ...supplied })
    // whether the main switch is an RCD is seen on the day, and so is what was in the way of the inspection: nobody has it said for them
    for (const f of [...CERTS, ...REPORTS]) {
      const c = newCertificate(pickId(f), newProject('A job'), S)
      putUsual(f, c)
      expect([c.data.mainRcdType, c.data.operationalLimitations], pickId(f)).toEqual([undefined, undefined])
    }
    // how long it is until the next inspection is nearly always the same, and is shown to whoever says it all the same
    for (const f of CERTS) {
      const [p, c] = [newProject('A job'), newCertificate(pickId(f), newProject('A job'), S)]
      putUsual(f, c)
      expect(quickSteps(f, c, p, S).find((x) => x.id === 'result'), pickId(f)).toMatchObject({ title: 'When it is next due', done: true, look: true })
    }
    // the only one there is on a schedule is that the place has none of it
    for (const f of [...CERTS, ...REPORTS]) expect([...new Set(list(f).items.flatMap((x) => x.usual ?? []))], pickId(f)).toEqual(['N/A'])
  })

  it('cannot go out without where it is and what it covers, and ask for little else on a new one', () => {
    const p = Object.assign(newProject('A job'), { siteAddress: '14 Example Street, Sampletown' })
    for (const f of [...CERTS, ...REPORTS]) {
      const c = newCertificate(pickId(f), p, S)
      const wrong = (data: Record<string, unknown>) => checkCertificate(f, { ...c, data: { ...c.data, ...data } }, p).filter((x) => x.level === 'error').map((x) => x.field)
      expect(wrong({}), pickId(f)).toEqual(['extent', ...(f === EIC ? ['sig:design', 'sig:construction', 'sig:inspection'] : f === ONE ? ['sig:inspection'] : ['overall', 'sig:inspector'])])
      expect(wrong({ siteAddress: '' }).slice(0, 2).sort(), pickId(f)).toEqual(['extent', 'siteAddress'])
    }
  })
})

describe('what is asked only where it applies', () => {
  it('is how many wires there are, of a supply that is AC or of one that is DC', () => {
    for (const f of [EIC, EICR]) {
      expect(only(f, { acdc: 'AC' }, { acdc: 'DC' })).toEqual(['liveConductors', 'freq'])
      expect(only(f, { acdc: 'DC' }, { acdc: 'AC' })).toEqual(['dcWires'])
      expect(only(f, { liveConductors: 'Other' }, { liveConductors: '1-phase, 2-wire' })).toEqual(['liveOther'])
    }
  })

  it('is an earth electrode, a device in the main switch and an RCD there, until it is known that there is none', () => {
    for (const f of [EIC, EICR]) {
      expect(only(f, {}, { meansEarthing: "Distributor's facility" })).toEqual(['electrodeType', 'electrodeLocation', 'electrodeRa', 'electrodeMethod'])
      for (const x of ['Installation earth electrode', "Distributor's facility and installation earth electrode"]) expect(boxesOn(f, { meansEarthing: x })).toContain('electrodeRa')
      expect(only(f, {}, { mainFuse: 'N/A' })).toEqual(['mainType', 'mainKa'])
      expect(only(f, {}, { mainRcdType: 'N/A' })).toEqual(['mainIdn', 'mainDelay', 'mainTime', 'mainRcdKa'])
      // what has been written stays to be seen
      expect(boxesOn(f, { mainRcdType: 'N/A', mainTime: '40' })).toContain('mainTime')
    }
  })

  it('is what goes with an answer about the work, the premises or the limits of it', () => {
    for (const f of CERTS) expect(only(f, { workType: 'Alteration to an existing installation' }, { workType: 'New installation' }), pickId(f)).toEqual(['existingComments'])
    for (const f of [EIC, EICR]) expect(only(f, { premises: 'Other' }, { premises: 'Domestic' })).toEqual(['premisesOther'])
    expect(only(EICR, { alterations: 'Yes' }, { alterations: 'No' })).toEqual(['alterationsAge'])
    for (const none of ['None', 'N/A']) expect(only(EICR, { agreedLimitations: 'No floors lifted' }, { agreedLimitations: none })).toEqual(['agreedWith'])
    // a No that is only a fact is not a failing
    for (const id of ['alterations', 'recordsAvailable', 'otherSources']) expect(box(EICR, id)?.fact, id).toBe(true)
  })
})

describe('the regulation that each line goes by', () => {
  it('is said on the certificate', () => {
    expect(Object.fromEntries(list(EIC).items.flatMap((x) => (x.ref ? [[x.no, x.ref]] : [])))).toEqual({
      ...{ '2.0': '551.6; 551.7', '3.0': 'Section 411', '4.0': '416.1; 416.2', '5.0': 'Sections 412 to 414', '6.0': '415.1; 415.2', '9.0': 'Chapter 46; Section 537' },
      ...{ '11.0': 'Section 514', '12.0': 'Section 701', '13.0': 'Part 7', '14.0': 'Chapter 82', '15.0': 'Chapter 57', '16.0': 'Sections 545 and 716' },
    })
    expect(list(ONE)).toBe(list(EIC))
    for (const f of CERTS) expect(box(f, 'departures')?.label, pickId(f)).toContain('(Regulations 120.3, 133.1.2, 133.1.3 and 133.5)')
    expect([box(EIC, 'permittedExceptions')?.label, box(EIC, 'existingComments')?.label].map((x) => /Regulation ([\d.]+\d)/.exec(x!)?.[1])).toEqual(['411.3.3', '644.1.2'])
  })

  it('is said on the report', () => {
    expect(refs(list(EICR).items)).toEqual([
      '1.0 | 2.0 551.6; 551.7',
      '3.0 (411.3; Chapter 54) | 3.1 542.1.2.1; 542.1.2.2 | 3.2 542.1.2.3 | 3.3 514.13.1 | 3.4 542.3; 543.1.1 | 3.5 543.3.2 | 3.6 544.1 | 3.7 543.3.2; 544.1.2 | 3.8 543.3.1; 543.3.2',
      '4.0 | 4.1 132.12; 513.1 | 4.2 134.1.1 | 4.3 416.2 | 4.4 421.1.201; 526.5 | 4.5 651.2 | 4.6 462.1.201 | 4.7 643.10 | 4.8 643.10 | 4.9 514.8.1; 514.9.1 | 4.10 514.12.2 | 4.11 514.15 | 4.12 Section 514 | 4.13 411.3.2; 411.4; 411.5; 411.6; Sections 432 and 433 | 4.14 132.14.1; 530.3.3 | 4.15 132.14.1; 522.8.1; 522.8.5; 522.8.11 | 4.16 521.5.1 | 4.17 411.4.204; 411.5.2; 531.2 | 4.18 411.3.3; 415.1 | 4.19 651.4 | 4.20 526.1 | 4.21 551.6 | 4.22 551.7 | 4.23 421.1.7; 532.6; 651.2(e)',
      '5.0 | 5.1 514.3.1 | 5.2 521.10.202; 522.8.5 | 5.3 416.1 | 5.4 521.10.1 | 5.4.1 521.10.1 | 5.5 Section 523 | 5.6 433.1; 533.2.1 | 5.7 411.3 | 5.8 411.3.1; Section 543 | 5.9 Section 522 | 5.10 522.6.202 | 5.11 522.6.204 | 5.12.1 411.3.3 | 5.12.2 411.3.3 | 5.12.3 522.6.202; 522.6.203 | 5.12.4 522.6.203 | 5.12.5 411.3.4 | 5.13 Section 527 | 5.14 528.1 | 5.15 528.2 | 5.16 528.3 | 5.17 Section 526 | 5.17.1 526.6 | 5.17.2 526.8 | 5.17.3 526.5 | 5.17.4 522.8.5 | 5.18 651.2(v) | 5.19 512.2 | 5.20 132.12; 513.1 | 5.21 132.14.1; 530.3.3',
      '6.0 | 6.1 701.411.3.3 | 6.2 701.414.4.5 | 6.3 701.512.3 | 6.4 701.415.2 | 6.5 701.512.3 | 6.6 701.512.2 | 6.7 701.512.3 | 6.8 701.55',
      '7.0',
      '8.0 | 8.1 Chapter 82 | 8.2 Chapter 82',
      '9.0 | 9.1 Chapter 57 | 9.2 Section 716',
    ])
    expect(list(RENTED)).toBe(list(EICR))
  })

  it('is said on the full schedule', () => {
    expect(refs(EICR_FULL_ITEMS)).toEqual([
      '1.0',
      '2.0 | 2.1 551.6 | 2.2 551.7',
      '3.0 | 3.1 411.3; Chapter 54 | 3.1.1 542.1.2.3 | 3.1.2 542.3; 543.1.1 | 3.1.3 542.3.2 | 3.1.4 543.3.2 | 3.1.5 544.1 | 3.1.6 543.3.2; 544.1.2 | 3.1.7 543.3.2 | 3.1.8 514.13 | 3.1.9 542.1.2.3 | 3.2 411.7; 411.7.1',
      '4.0 | 4.1 418.1 | 4.2 418.2 | 4.3 Section 413; 418.3 | 4.4 Section 412 | 4.5 Section 412',
      '5.0 | 5.1 526.1 | 5.2 132.12; 513.1 | 5.3 134.1.1 | 5.4 416.1 | 5.5 416.2 | 5.6 416.2 | 5.7 421.1.6; 421.1.201; 526.5 | 5.8 651.2 | 5.9 417.2 | 5.10 462.1; 462.1.201; 462.2 | 5.11 643.10 | 5.12 643.10 | 5.13 643.10 | 5.14 411.4.204; 411.5.2; 531.2 | 5.15 411.3.3; 415.1 | 5.16 514.12.2 | 5.17 514.9.1 | 5.18 514.15 | 5.19 514.12.1 | 5.20 Section 514 | 5.21 411.3.2; 411.4; 411.5; 411.6; Sections 432 and 433 | 5.22 132.14.1; 530.3.3 | 5.23 522.8.1; 522.8.5; 522.8.11 | 5.24 521.5.1 | 5.25 651.4 | 5.26 421.1.7; 532.6; 651.2(e)',
      '6.0 | 6.1 514.3.1 | 6.2 521.10.202; 522.8.5 | 6.3 416.1 | 6.4 521.10.1 | 6.5 Section 522 | 6.6 Section 526 | 6.7 421.1; 522.6 | 6.8 Section 523 | 6.9 411.3 | 6.10 411.3.1.1; 543.1 | 6.11 433.1; 533.2.1 | 6.12 Section 522 | 6.13 522.11.1 | 6.14.1 522.6.202 | 6.14.2 522.6.204 | 6.14.3 522.6.202; 522.6.203 | 6.14.4 522.6.203 | 6.15 Section 527 | 6.16 528.1 | 6.17 528.3 | 6.18 651.2 | 6.19 512.2 | 6.20 132.14.1; 530.3.3 | 6.21 Section 526 | 6.22 Chapter 46; Section 537 | 6.23 651.2 | 6.24 522.1.1; Table 52.1',
      '7.0 | 7.1 514.3.1 | 7.2 521.10.202; 522.8.5 | 7.3 416.1 | 7.4 521.10.1 | 7.5 Section 522 | 7.6 Section 523 | 7.7 411.3 | 7.8 411.3.1.1; 543.1 | 7.9 433.1; 533.2.1 | 7.10 Section 522 | 7.11 522.6.201; 522.6.202; 522.6.203; 522.6.204 | 7.11.1 522.6.202 | 7.11.2 522.6.201; 522.6.204 | 7.12.1 411.3.3 | 7.12.2 411.3.3 | 7.12.3 522.6.202; 522.6.203 | 7.12.4 522.6.203 | 7.12.5 411.3.4 | 7.13 Section 527 | 7.14 528.1 | 7.15 528.3 | 7.16 Section 526 | 7.16.1 526.6 | 7.16.2 526.8 | 7.16.3 526.5 | 7.16.4 522.8.5 | 7.17 651.2 | 7.18 512.2 | 7.19 132.14.1; 530.3.3 | 7.20 528.2 | 7.21 132.12; 513.1',
      '8.0 | 8.1 Sections 460 and 537 | 8.1.1 Section 462; 537.2.7 | 8.1.2 Section 462; 537.2.7 | 8.1.3 462.3 | 8.1.4 643.10 | 8.1.5 537.2.6 | 8.1.6 514.11.1; 537.1.2 | 8.2 Section 464; 537.3.2 | 8.2.1 464.1; 537.3.2 | 8.2.2 537.3.2.4 | 8.2.3 462.3 | 8.2.4 643.10 | 8.2.5 537.3.2.4 | 8.3 Section 465; 537.3.3 | 8.3.1 Section 465; 537.3.3; 537.4 | 8.3.2 537.3.3.6 | 8.3.3 643.10 | 8.3.4 537.3.3.6 | 8.4 Section 463; 537.3.1 | 8.4.1 537.3.1.1; 537.3.1.2 | 8.4.2 537.3.1.1; 537.3.1.2',
      '9.0 | 9.1 416.2 | 9.2 Section 421 | 9.3 134.1.1; 416.2; 512.2 | 9.4 512.2 | 9.5 134.1.1 | 9.6 527.2 | 9.7.1 559.3.1 | 9.7.2 421.1.2 | 9.7.3 559.4.1 | 9.7.4 526.1',
      '10.0 | 10.1 701.411.3.3 | 10.2 701.414.4.5 | 10.3 701.512.3 | 10.4 701.415.2 | 10.5 701.512.3 | 10.6 701.512.2 | 10.7 701.512.3 | 10.8 701.55',
      '11.0',
      '12.0 | 12.1 Chapter 82 | 12.2 Chapter 82 | 12.3 Chapter 82 | 12.4 Chapter 82 | 12.5 Chapter 82',
      '13.0 | 13.1 Chapter 57 | 13.2 Section 716',
    ])
  })
})

describe('the full schedule of a report', () => {
  const full = lines(EICR_FULL_ITEMS)
  const short = new Map(EICR_ITEMS.map((x) => [x.no, x]))

  it('has 146 lines in twelve parts, and seven more that the short one has and it would be the poorer without', () => {
    const count: Record<string, number> = {}
    for (const x of full) count[shown(x).split('.')[0]] = (count[shown(x).split('.')[0]] ?? 0) + 1
    expect(count).toEqual({ 1: 7, 2: 2, 3: 9 + 1, 4: 5, 5: 24 + 2, 6: 27, 7: 27 + 2, 8: 17, 9: 10, 10: 8, 11: 5, 12: 5, 13: 2 })
    expect(full).toHaveLength(146 + 7)
    for (const as of ['3.1.9', '5.25', '5.26', '7.20', '7.21', '13.1', '13.2']) expect(short.has(full.find((x) => shown(x) === as)!.no), as).toBe(true)
  })

  it('is numbered in order, with each number once', () => {
    const nos = full.map(shown)
    expect(new Set(nos).size).toBe(nos.length)
    const order = (a: string, b: string) => {
      const [x, y] = [a, b].map((n) => n.split('.').map(Number))
      const at = x.findIndex((n, i) => n !== y[i])
      return at < 0 ? x.length - y.length : x[at] - (y[at] ?? 0)
    }
    expect(nos).toEqual([...nos].sort(order))
  })

  it('knows a line that is on the short one as well by the name it has there, and the others by names that are not in use there', () => {
    for (const x of full.filter((y) => !short.has(y.no))) expect(x.no, x.text).toBe(short.has(shown(x)) ? `F${shown(x)}` : shown(x))
    expect(full.filter((x) => short.has(x.no)).length).toBeGreaterThan(75)
    // so what is found on the job is against the same thing on either report, under the number that thing has there
    const at = (no: string) => [itemLabel(no, EICR_ITEMS), itemLabel(no, EICR_FULL_ITEMS)]
    expect([at('3.6'), at('5.12'), at('5.25'), at('6.1'), at('4.4')]).toEqual([['3.6', '3.1.5'], ['5.12.1', '7.12.1'], ['5.18', '7.17'], ['6.1', '10.1'], ['4.4', '5.7']])
    expect(OBS_LIBRARY.filter((o) => o.item && !full.some((x) => x.no === o.item))).toEqual([])
  })

  it('has a verdict that goes by its own lines', () => {
    const says = (data: Record<string, unknown>) => FULL.assess!({ variant: 'full', ...data }).level
    expect(says({ [chkKey(CODED_FULL, '3.6')]: 'C2' })).toBe('bad')
    expect(says({ [chkKey(CODED_FULL, '3.6')]: '✓', [chkKey(CODED_FULL, '5.12')]: 'C3' })).toBe('ok')
    expect(says({ [chkKey(CODED, '3.6')]: 'C2' })).toBe('none')
  })
})

describe('what a report comes to', () => {
  it('is nothing until somebody has looked: what is N/A for nearly everybody was not looked at', () => {
    for (const f of REPORTS) {
      const c = newCertificate(pickId(f), newProject('A job'), S)
      putUsual(f, c)
      const [id, items] = [list(f).id, lines(list(f).items)]
      const says = (data: Record<string, unknown>) => f.assess!({ ...c.data, ...data })
      const ready = items.filter((x) => c.data[chkKey(id, x.no)] === 'N/A').length
      expect(ready, pickId(f)).toBe(items.filter((x) => x.usual).length)
      expect(says({}), pickId(f)).toMatchObject({ level: 'none', label: 'Not inspected yet' })
      expect(says({ [chkKey(id, items[0].no)]: '✓' }), pickId(f)).toEqual({ level: 'ok', label: 'SATISFACTORY', text: `Nothing is coded C1 or C2. ${items.length - ready - 1} items have no outcome yet.` })
      expect(says(Object.fromEntries(items.map((x) => [chkKey(id, x.no), '✓']))).text, pickId(f)).toBe('Nothing is coded C1 or C2.')
    }
  })

  it('is not changed by C3 or FI, which are advice, and is unsatisfactory with one C1 or C2', () => {
    for (const f of REPORTS) {
      const [id, items] = [list(f).id, lines(list(f).items)]
      const all = Object.fromEntries(items.map((x) => [chkKey(id, x.no), '✓']))
      const says = (...codes: string[]) => f.assess!({ variant: f.variant, ...all, ...Object.fromEntries(codes.map((x, i) => [chkKey(id, items[i].no), x])) })
      expect(says('C3', 'C3'), pickId(f)).toEqual({ level: 'ok', label: 'SATISFACTORY', text: '2 × C3. That is advice, and does not make it unsatisfactory.' })
      expect(says('FI'), pickId(f)).toEqual({ level: 'ok', label: 'SATISFACTORY', text: '1 × FI. That is advice, and does not make it unsatisfactory.' })
      expect(says('C3', 'FI').text, pickId(f)).toBe('1 × C3, 1 × FI. Those are advice, and do not make it unsatisfactory.')
      for (const x of ['C1', 'C2']) expect(says('C3', x), pickId(f)).toMatchObject({ level: 'bad', label: 'UNSATISFACTORY' })
    }
  })
})

describe('who signs', () => {
  it('is whoever designed, built and tested it, each for a firm of their own if need be, or one person for all of it', () => {
    expect(roles(EIC).map((r) => [r.id, !!r.firm, mayBeUnsigned(r)])).toEqual([['design', true, false], ['design2', true, true], ['construction', true, false], ['inspection', true, false]])
    const sign = part(EIC, 'sign', 'signatures')!
    expect(rolesOn(sign, {}).map((r) => r.id)).toEqual(['design', 'construction', 'inspection'])
    expect(rolesOn(sign, { designShared: 'Yes' }).map((r) => r.id)).toEqual(['design', 'design2', 'construction', 'inspection'])
    // whoever does all of it signs as the one who tested, who is named with the circuits
    expect(roles(ONE).map((r) => [r.id, !!r.firm, r.declaration])).toEqual([['inspection', false, sign.one!.declaration]])
    for (const f of REPORTS) expect(roles(f).map((r) => [r.id, mayBeUnsigned(r)]), pickId(f)).toEqual([['inspector', false], ['authoriser', true]])
    for (const r of [...roles(EIC), ...roles(ONE)]) expect(r.declaration, r.id).toContain(STANDARD)
  })

  it('is printed once where it is one person, and with the firm of whoever is from another', async () => {
    const p = buildDemo()
    const heads = async (data: Record<string, unknown>) => {
      const c = newCertificate('eic', p, S)
      Object.assign(c.data, { extent: 'All of it', ...data })
      const words = (await pages(c, EIC, p)).flat()
      return { signed: words.filter((x) => /^For the (design|construction|inspection)/.test(x)), words }
    }
    const all = { ...by('design', 'Sam Carter'), ...by('construction', 'Sam Carter'), ...by('inspection', 'Sam Carter') }
    expect((await heads(all)).signed).toEqual([part(EIC, 'sign', 'signatures')!.one!.label])
    const two = await heads({ ...all, ...by('design', 'Jo Fields', { company: 'Fields Design Ltd', firmAddress: '4 Mill Lane, Sampletown', firmPhone: '01632 960456' }) })
    expect(two.signed).toEqual(['For the design', 'For the construction', 'For the inspection and testing'])
    for (const x of ['Jo Fields', 'Fields Design Ltd', '4 Mill Lane, Sampletown', '01632 960456']) expect(two.words).toContain(x)
    // a second designer has a place of their own, beside whoever did all the rest and still signs once for it
    const shared = { ...all, designShared: 'Yes', ...by('design2', 'Jo Fields') }
    expect((await heads(shared)).signed).toEqual([part(EIC, 'sign', 'signatures')!.one!.label, 'For the design (second designer)'])
    expect((await heads({ ...shared, ...by('inspection', 'Jo Fields') })).signed).toEqual(['For the design', 'For the design (second designer)', 'For the construction', 'For the inspection and testing'])
  })

  it('is named with the board on an extra sheet for one, as on any schedule of results', async () => {
    const p = buildDemo()
    const c = newCertificate('sheet-board', p, S)
    c.data.boards = [{ id: 'b', f: { name: 'Board two' }, circuits: [{ no: '1', desc: 'Kiln' }] }]
    Object.assign(c.data, by('inspector', 'Sam Carter'))
    const last = (await pages(c, SHEET_BOARD, p)).at(-1)!
    expect(['Kiln', 'Sam Carter'].filter((x) => !last.includes(x))).toEqual([])
  })
})

describe('the words on a report', () => {
  it('have C3 and FI as advice, which does not change what the report comes to', () => {
    for (const f of REPORTS) {
      const words = JSON.stringify(f.sections)
      expect(words, pickId(f)).not.toMatch(/without delay/i)
      expect(part(f, 'summary', 'fields')!.note, pickId(f)).toMatch(/\(code C3\) or further investigation \(code FI\) is advisory and does not affect the overall assessment/)
      expect(part(f, 'guidance', 'text')!.body.filter((x) => /^(C[123]|FI) — /.test(x)).map((x) => x.slice(0, 2)), pickId(f)).toEqual(['C1', 'C2', 'C3', 'FI'])
      expect(part(f, 'guidance', 'text')!.body.filter((x) => /^(C3|FI) — /.test(x) && !/does not affect the overall assessment/.test(x)), pickId(f)).toEqual([])
      // nobody has looked for recalls unless that was agreed, and it says so
      expect(part(f, 'extent', 'fields')!.note, pickId(f)).toMatch(/safety alerts, corrective actions or product recalls/)
    }
  })

  it('tell a landlord in England what has to be done with it, on the one for a rented home and nowhere else', () => {
    const said = (f: FormDef) => part(f, 'guidance', 'text')!.body
    const more = said(RENTED).filter((x) => !said(EICR).includes(x))
    expect(more).toHaveLength(4)
    expect(said(RENTED)).toEqual([...more, ...said(EICR)])
    expect(more[0]).toMatch(/^For landlords in England\./)
    expect([/five years/.test(more[0]), /within 28 days of the inspection.*within 7 days/.test(more[1]), /within 28 days of the inspection.*within 28 days of its being finished/.test(more[2])]).toEqual([true, true, true])
    expect(more[3]).toMatch(/Wales, Scotland and Northern Ireland have rules of their own/)
    for (const f of [EIC, EICR, FULL]) expect(JSON.stringify(f.sections.filter((s) => s.kind === 'text')), pickId(f)).not.toMatch(/landlord/i)
    // but for its title, and what is said beside the date of how long it can be to the next one, it is the same report
    const rest = (f: FormDef) => f.sections.filter((s) => s.id !== 'guidance').map((s) => (s.kind === 'fields' ? { ...s, fields: s.fields.map((x) => (x.id === 'nextInspectionDate' ? { ...x, hint: '' } : x)) } : s))
    expect(rest(RENTED)).toEqual(rest(EICR))
    const beside = (f: FormDef) => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((x) => x.id === 'nextInspectionDate')!.hint
    expect([/^5 years is the most/.test(beside(RENTED)!), /^10 years is usual/.test(beside(EICR)!)]).toEqual([true, true])
  })
})

describe('what does not go together', () => {
  /** What the check says of these, with the box each is about. */
  const says = (f: FormDef, code: string, data: Record<string, unknown>) => {
    const p = newProject('A job')
    const c = newCertificate(pickId(f), p, S)
    return checkCertificate(f, { ...c, data: { ...c.data, ...data } }, p).filter((x) => x.code === code).map((x) => x.field)
  }

  it('is a socket with no RCD in a home, or with nothing to say why', () => {
    for (const f of CERTS) {
      const left = (premises: string, permittedExceptions: string, riskAssessment: string) => says(f, 'exception', { premises, permittedExceptions, riskAssessment })
      expect(left('Domestic', 'The socket for the freezer', 'Yes'), pickId(f)).toEqual(['permittedExceptions'])
      expect(left('Commercial', 'The socket for the server', 'N/A'), pickId(f)).toEqual(['riskAssessment'])
      expect(left('Commercial', 'None', 'Yes'), pickId(f)).toEqual(['permittedExceptions'])
      expect([left('Commercial', 'The socket for the server', 'Yes'), left('Commercial', 'None', 'N/A'), left('Domestic', 'None', 'N/A')], pickId(f)).toEqual([[], [], []])
    }
  })

  it('is a main switch that is an RCD by its standard and none by its type, or the other way about', () => {
    for (const f of [...CERTS, ...REPORTS]) {
      const main = (mainBs: string, mainRcdType: string) => says(f, 'main-rcd', { mainBs, mainRcdType })
      expect([main('BS EN 61008', 'N/A'), main('BS EN 60947-3', 'A')], pickId(f)).toEqual([['mainRcdType'], ['mainBs']])
      expect([main('BS EN 61008-1', 'A'), main('BS EN 60947-3', 'N/A'), main('BS EN 60947-3', ''), main('BS EN 60947-2', 'A')], pickId(f)).toEqual([[], [], [], []])
    }
  })
})

describe('what is printed', () => {
  it('says that there is nothing to put right only where that is what it came to', async () => {
    const p = newProject('A job')
    const none = part(EICR, 'obs', 'observations')!.none!
    for (const [data, is] of [
      // with nothing on it at all it has lines to be written on by hand, and says nothing
      [{ reason: 'Asked for by the owner' }, 'No observations recorded.'],
      [{ [chkKey(CODED, '4.3')]: '✓' }, none],
      [{ [chkKey(CODED, '4.3')]: '✓', overall: 'UNSATISFACTORY' }, 'No observations recorded.'],
      ...['C1', 'C2', 'C3', 'FI'].map((x) => [{ [chkKey(CODED, '4.3')]: x }, 'No observations recorded.'] as const),
    ] as const) {
      const c = newCertificate('eicr', p, S)
      Object.assign(c.data, data)
      expect((await pages(c, EICR, p)).flat().filter((x) => x === none || x === 'No observations recorded.'), JSON.stringify(data)).toEqual([is])
    }
  })

  it('has everybody who signed, whatever is said in a box after it', () => {
    const sign = part(EIC, 'sign', 'signatures')!
    const signed = { [sigKey('design2', 'signature')]: 'data:image/png;base64,AA==', ...by('design2', 'Jo Fields') }
    expect(rolesOn(sign, signed).map((r) => r.id)).toContain('design2')
    expect(rolesOn(sign, by('design2', '')).map((r) => r.id)).not.toContain('design2')
  })
})

describe('the extra sheets', () => {
  it('say which certificate they go with, and each has what it is for', () => {
    for (const f of SHEETS) {
      expect(boxesBy(f).belongs, f.id).toBe('belongsTo clientName siteAddress')
      expect(box(f, 'belongsTo')?.need, f.id).toBe('must')
      expect(roles(f)[0].declaration, f.id).toMatch(/only valid with it/)
    }
    expect(SHEETS.map((f) => f.sections.map((s) => s.id).join(' '))).toEqual(['belongs boards instruments sign', 'belongs deviations sign', 'belongs comments sign', 'belongs obs sign'])
    expect(boxesBy(SHEET_BOARD).instruments).toBe(TESTERS)
    // what stands under the title is the standard it goes by, and not that it is a continuation sheet, which the title says already
    expect(SHEETS.map((f) => f.standard)).toEqual([STANDARD, 'BS 5266-1', 'Part of another certificate', STANDARD])
    expect(part(SHEET_DEVIATIONS, 'deviations', 'table')!.columns.map((c) => c.id)).toEqual(['decl', 'clause', 'detail'])
    // what is on it is on that certificate's job already, or on none: it is not found a second time
    expect(part(SHEET_OBSERVATIONS, 'obs', 'observations')).toMatchObject({ own: true, asks: true })
  })
})

describe('the ones made in the other app', () => {
  it('have a place here for every box, tick, line and column', () => {
    expect(THEIRS_CIRCUITS.map((k) => k.form).sort()).toEqual([...CERTS, ...REPORTS, ...SHEETS].map(pickId).sort())
    for (const k of THEIRS_CIRCUITS) {
      const f = pickOf(k.form)!
      const has = (id: string): boolean => {
        const [what, of, no] = id.split(':')
        if (what === 'firm') return ['name', 'address', 'postcode', 'registration', 'phone'].includes(of)
        if (what === 'obs') return ['none', 'some', 'counted'].includes(of) && f.sections.some((s) => s.kind === 'observations')
        if (what === 'board') return (of === 'again' || BOARD_FIELDS.some((x) => x.id === of)) && f.sections.some((s) => s.kind === 'boards')
        if (what === 'boards') return ['name', 'position', 'signature', 'date'].includes(no)
        if (what === 'chk') return !!part(f, of, 'checklist')
        if (what === 'tbl') return !!part(f, of, 'table')
        if (what === 'observations' || what === 'codes') return f.sections.some((s) => s.kind === 'observations')
        if (what === 'circuits') return f.sections.some((s) => s.kind === 'boards')
        if (what === 'sig') return ['name', 'position', 'signature', 'date', 'company', 'firmPostcode', ...FIRM_PARTS.map(([x]) => x)].includes(no) && roles(f).some((r) => r.id === of)
        return id === 'number' || !!box(f, id)
      }
      // the same lines read both certificates: the one with a single signature has nothing that the ones about the other people would find
      const others = (id: string) => f === ONE && /^departures(Construction|Inspection)$|^sig:(design2?|construction):/.test(id)
      for (const l of k.lines) {
        expect(l.why, `${k.form} ${l.label}`).toBeUndefined()
        for (const id of l.id.split(/[+/]/)) expect(has(id), `${k.form} ${id}`).toBe(!others(id))
        // an old one that says TN-C-S and no more is left saying that
        if (l.is && l.is !== 'TN-C-S' && !l.id.startsWith('board:')) expect(box(f, l.id)?.options, `${k.form} ${l.id}`).toContain(l.is)
      }
      for (const g of k.grids ?? []) {
        expect(has(g.to), `${k.form} ${g.to}`).toBe(true)
        if (g.to.startsWith('tbl:')) expect(part(f, g.to.slice(4), 'table')!.columns.map((c) => c.id)).toEqual(g.cols!.map(([, id]) => id))
        for (const [, no] of g.lines ?? []) expect(lines(list(f).items).some((x) => x.no === no), `${k.form} ${no}`).toBe(true)
      }
    }
  })

  it('have each line of a schedule put against the line that has its number here', () => {
    for (const f of [EIC, ...REPORTS]) {
      const [items, used] = [lines(list(f).items), new Set<string>()]
      for (const x of items.filter((y) => shown(y))) {
        const at = itemFor(items, [shown(x), 'whatever is said there'], {}, used)
        expect(at?.no, `${pickId(f)} ${shown(x)}`).toBe(x.no)
        used.add(at!.no)
      }
    }
  })
})

describe('one that is started', () => {
  it('has from the job who it is for, where, the supply and the boards, whichever cut it is in, and nothing that says it was looked at', () => {
    const p = buildDemo()
    const plain = Object.fromEntries([EIC, EICR].map((f) => [f.id, newCertificate(f.id, p, S)]))
    for (const f of [ONE, RENTED, FULL]) {
      const [c, main] = [newCertificate(pickId(f), p, S), plain[f.id]]
      expect({ ...c.data, variant: undefined, boards: boards(c.data).length }, pickId(f)).toEqual({ ...main.data, variant: undefined, boards: boards(main.data).length })
      for (const id of ['clientName', 'siteAddress', 'earthing', 'supplyBs', 'supplyRating', 'mainLocation', 'mainBs', 'mainRating']) expect(c.data[id], `${pickId(f)} ${id}`).toBeTruthy()
      expect(boards(c.data).length, pickId(f)).toBeGreaterThan(0)
      expect(Object.keys(c.data).filter((k) => /^(chk|say|ask|rem):|^sig:.*:(signature|date)$/.test(k) || ['overall', 'generalCondition', 'earthVerified', 'bondVerified', 'polaritySupply', 'nextInspectionDate'].includes(k)), pickId(f)).toEqual([])
    }
  })

  it('from the one before has the place and not the work', () => {
    const p = buildDemo()
    const work = { extent: 'A new board', workType: 'New installation', departures: 'One', departuresConstruction: 'Two', departuresInspection: 'Three', designShared: 'Yes', permittedExceptions: 'Four', riskAssessment: 'Yes' }
    const c = newCertificate('eic', p, S)
    Object.assign(c.data, work, { premises: 'Commercial', supplies: '2', supplyKa: '33' })
    for (const f of [EIC, EICR]) {
      const next = samePlace(c, f)
      expect(Object.keys(work).filter((k) => next[k] !== undefined), f.id).toEqual([])
      expect([next.premises, next.supplies, next.supplyKa], f.id).toEqual(['Commercial', '2', '33'])
    }
    // the next inspection of the same place, in the same cut, starts from what was agreed the last time
    const r = newCertificate('eicr:full', p, S)
    Object.assign(r.data, { extent: 'The whole of it', agreedLimitations: 'No floors lifted', agreedWith: 'Pat Lowe', operationalLimitations: 'The loft was locked', overall: 'SATISFACTORY', [chkKey(CODED_FULL, '3.6')]: '✓' })
    const next = copyCert(r, FULL, { details: true, schedule: true, results: false, obs: false }, p, S).data
    expect([next.variant, next.extent, next.agreedLimitations]).toEqual(['full', 'The whole of it', 'No floors lifted'])
    // but who agreed to it this time, and what was in the way, are of the one visit
    expect([next.agreedWith, next.operationalLimitations]).toEqual([undefined, undefined])
    expect([next.overall, next[chkKey(CODED_FULL, '3.6')]]).toEqual([undefined, undefined])
  })

  it('leaves nothing of one job in a template', () => {
    const t = templateData(EICR, { extent: 'The whole of the installation', agreedLimitations: 'No floors lifted', agreedWith: 'Pat Lowe', alterations: 'Yes', alterationsAge: '3', recordsAvailable: 'No', wiringAge: '30' }, ALL_PARTS)
    expect(t).toEqual({ extent: 'The whole of the installation', agreedLimitations: 'No floors lifted' })
    expect(templateData(EIC, { existingComments: 'No main bonding', departures: 'None' }, ALL_PARTS)).toEqual({ departures: 'None' })
    expect(templateData(SHEET_DEVIATIONS, { belongsTo: 'EL-0004', clientName: 'Pat Lowe', [tblKey('deviations')]: [{ decl: 'Design', clause: '5.1', detail: 'One fitting short' }] }, ALL_PARTS)).toEqual({ [tblKey('deviations')]: [{ decl: 'Design', clause: '5.1', detail: 'One fitting short' }] })
  })
})
