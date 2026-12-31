// What a certificate about one thing says of it, and what goes on the records of the equipment once it is issued.

import { describe, expect, it } from 'vitest'
import { addTest } from '../model/assets'
import { buildDemo } from '../model/demo'
import { addAsset, newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Asset, Certificate, ID, PatRecord, Placed, Point, Project } from '../model/types'
import { saveDay } from '../model/worklog'
import { newCertificate } from './autofill'
import { equipmentAt, equipmentFor, formForAsset, toRegister } from './equipment'
import { FORM } from './forms'
import { asksFirst } from './asks'
import { copyCert, issueCert } from './life'
import { applyPull, catchUp, planPull, startTicked } from './merge'
import { rows, sigKey, tblKey } from './schema'

const S = defaultSettings()
const at = (p: Project, x = 1, y = 1): Placed => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y, h: 1, angle: 0 })
const point = (p: Project, kind: Point['kind'], x = 1, circuitId?: ID): Point => {
  const pt = { id: `${kind}-${p.points.length}`, kind, label: '', ...at(p, x), ...(circuitId ? { circuitId } : {}) } as Point
  p.points.push(pt)
  return pt
}
/** A demo house with nothing of the kinds asked about here. */
const house = (): Project => {
  const p = buildDemo()
  p.assets = []
  p.points = p.points.filter((x) => !['ev', 'ev-post', 'fire-panel', 'emergency-light', 'exit-sign'].includes(x.kind))
  p.certificates = []
  p.observations = []
  return p
}
const issue = (p: Project, c: Certificate, day: string): ID[] => {
  p.certificates.unshift(c)
  issueCert(p, c.id, S, FORM[c.formId], [], day)
  return toRegister(p, p.certificates[0])
}

describe('which piece of equipment a certificate is for', () => {
  const two = () => {
    const p = house()
    const [a, b] = p.circuits
    const one = addAsset(p, at(p, 1), 'Charger, drive', 'ev', { kind: 'ev-point', make: 'Alpha', serial: 'A1', circuitId: a.id })
    const other = addAsset(p, at(p, 4), 'Charger, garage', 'ev', { kind: 'ev-point', make: 'Beta', serial: 'B2', circuitId: b.id })
    return { p, one, other, a, b }
  }

  it('is asked where there are several, and kept', () => {
    const { p, other } = two()
    expect(asksFirst(p, 'ev')).toBe(true)
    const c = newCertificate('ev', p, S, { of: other.id })
    expect(c.data).toMatchObject({ evMake: 'Beta', evSerial: 'B2', of: other.id })
    // nothing to bring in: what the job says is still of the same one
    expect(planPull(FORM.ev, c, p, S)).toMatchObject({ fills: [], diffs: [] })
    other.serial = 'B3'
    expect(planPull(FORM.ev, c, p, S).diffs.map((d) => [d.from, d.to, d.on])).toEqual([['B2', 'B3', true]])
    // one that is copied is of the same one too
    expect(copyCert(c, FORM.ev, { details: true, schedule: true, results: false, obs: false }, p, S).data.of).toBe(other.id)
  })

  it('is not asked where there is one, which it stays with when there are more', () => {
    const { p, one, other } = two()
    p.assets = [one]
    expect(asksFirst(p, 'ev')).toBe(false)
    const c = newCertificate('ev', p, S)
    expect(c.data).toMatchObject({ evMake: 'Alpha', of: one.id })
    p.assets = [other, one]
    expect(planPull(FORM.ev, c, p, S)).toMatchObject({ fills: [], diffs: [] })
  })

  it('changes all that goes with it when another is picked, whoever typed it', () => {
    const { p, one, other } = two()
    const c = newCertificate('ev', p, S, { of: one.id })
    c.data.evSerial = 'typed'
    c.data.evRating = '7.4 kW'
    const plan = planPull(FORM.ev, c, p, S, { of: other.id })
    applyPull(c, FORM.ev, plan, { diffs: startTicked(plan), added: true, gone: true, tables: true, obs: true }, p, S, { of: other.id })
    expect(c.data).toMatchObject({ evMake: 'Beta', evSerial: 'B2', evRating: '7.4 kW', of: other.id })
    expect(String(c.data.circuitRef)).toContain(p.circuits[1].name)
  })

  it('knows it by what is drawn, by its record or by its circuit', () => {
    const p = house()
    const pt = point(p, 'ev', 1, p.circuits[0].id)
    expect(equipmentFor(p, 'ev').map((e) => e.id)).toEqual([pt.id])
    const a = addAsset(p, at(p), 'EV charge point', 'ev', { kind: 'ev-point', pointId: pt.id, circuitId: p.circuits[0].id })
    expect(equipmentFor(p, 'ev')).toHaveLength(1)
    for (const of of [pt.id, a.id, p.circuits[0].id, undefined]) expect(equipmentAt(p, 'ev', of)?.asset?.id).toBe(a.id)
    expect(equipmentAt(p, 'ev', 'gone')).toBeUndefined()
    // an alarm is not a panel
    addAsset(p, at(p), 'Smoke alarm', 'fire', { kind: 'alarm' })
    expect(equipmentFor(p, 'fire-service')).toEqual([])
    expect([formForAsset({ kind: 'alarm', category: 'fire' }), formForAsset({ kind: 'fire-panel', category: 'fire' }), formForAsset({ category: 'appliance' }), formForAsset({ category: 'hvac' })]).toEqual(['fire-domestic', 'fire-service', 'pat', undefined])
  })
})

describe('a certificate about one circuit, or about something found', () => {
  it('has the circuit it is an isolation of', () => {
    const p = house()
    const c = newCertificate('isolation', p, S, { of: p.circuits[1].id })
    expect(String(c.data.circuitRef)).toContain(p.circuits[1].name)
    expect(c.data.dbRef).toBeTruthy()
    expect(planPull(FORM.isolation, c, p, S)).toMatchObject({ fills: [], diffs: [] })
  })

  it('says what the danger is, where, and how bad: all of it still there to be changed', () => {
    const p = house()
    p.observations = [{ id: 'o1', code: 'C1', text: 'Live parts can be touched', where: 'Garage', circuitId: p.circuits[0].id, created: '2026-06-01T10:00:00', resolved: false }]
    const c = newCertificate('danger', p, S, { of: 'o1' })
    expect(c.data).toMatchObject({ dangerWhat: 'Live parts can be touched', dangerWhere: 'Garage', dangerCode: 'C1 — Danger present, risk of injury', dangerDate: '2026-06-01' })
    expect(String(c.data.circuitRef)).toContain(p.circuits[0].name)
    // what is written there is one of the choices
    const field = FORM.danger.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((f) => f.id === 'dangerCode')
    expect(field?.options).toContain(c.data.dangerCode)
    c.data.dangerWhat = 'Live parts can be touched in the garage'
    p.observations[0].where = 'Garage, by the door'
    expect(catchUp(planPull(FORM.danger, c, p, S), c, FORM.danger, p, S)).toBe(1)
    expect(c.data).toMatchObject({ dangerWhat: 'Live parts can be touched in the garage', dangerWhere: 'Garage, by the door' })
  })

  it('can still take its circuit from a list', () => {
    const p = house()
    const c = newCertificate('danger', p, S)
    expect(c.data.circuitRef).toBeUndefined()
    const opts = { of: p.circuits[2].id }
    const plan = planPull(FORM.danger, c, p, S, opts)
    applyPull(c, FORM.danger, plan, { diffs: startTicked(plan), added: true, gone: true, tables: true, obs: true }, p, S, opts)
    expect(String(c.data.circuitRef)).toContain(p.circuits[2].name)
  })
})

describe('a job sheet', () => {
  const day = (p: Project, date: string, notes: string, holdUps = '') => saveDay(p, { date, engineer: 'Alex Carter', hours: 8, people: 1, notes, holdUps, stages: {} })

  it('starts with what is in the daily log since the last one', () => {
    const p = newProject('8 Orchard Road')
    expect(rows(newCertificate('handover', p, S).data, 'materials')).toEqual([])
    day(p, '2026-06-01', 'First fix')
    day(p, '2026-06-02', 'Second fix', 'Waiting for the plasterer')
    p.extras = [
      { id: '1', text: 'Twin socket', qty: 2, at: 'used', day: '2026-06-01' },
      { id: '2', text: 'twin socket ', qty: 3, at: 'used', day: '2026-06-02' },
      { id: '3', text: 'Downlight', qty: 6, at: 'order' },
    ]
    const c = newCertificate('handover', p, S)
    expect(c.data).toMatchObject({ jobDate: '2026-06-02', extent: 'First fix\nSecond fix', jobFurther: 'Waiting for the plasterer' })
    expect(rows(c.data, 'materials').map((r) => [r.item, r.qty])).toEqual([['Twin socket', '5']])
    p.certificates.unshift({ ...c, status: 'issued', issued: '2026-06-02' })
    // nothing since
    expect(newCertificate('handover', p, S).data.extent).toBeUndefined()
    day(p, '2026-06-05', 'Snags put right')
    expect(newCertificate('handover', p, S).data).toMatchObject({ jobDate: '2026-06-05', extent: 'Snags put right' })
  })

  it('takes in what is written up after it was started, and keeps what was typed', () => {
    const p = newProject('8 Orchard Road')
    day(p, '2026-06-01', 'First fix')
    const c = newCertificate('handover', p, S)
    p.certificates.unshift(c)
    day(p, '2026-06-02', 'Second fix')
    p.extras = [{ id: '1', text: 'Twin socket', qty: 2, at: 'used', day: '2026-06-02' }]
    catchUp(planPull(FORM.handover, c, p, S), c, FORM.handover, p, S)
    expect(c.data).toMatchObject({ jobDate: '2026-06-02', extent: 'First fix\nSecond fix' })
    expect(rows(c.data, 'materials').map((r) => r.item)).toEqual(['Twin socket'])
    p.extras[0].qty = 4
    catchUp(planPull(FORM.handover, c, p, S), c, FORM.handover, p, S)
    expect(rows(c.data, 'materials').map((r) => r.qty)).toEqual(['4'])
    c.data.extent = 'All sockets and lights'
    day(p, '2026-06-03', 'Tested')
    catchUp(planPull(FORM.handover, c, p, S), c, FORM.handover, p, S)
    expect(c.data.extent).toBe('All sockets and lights')
  })

  it('is for one day where that day was put on it', () => {
    const p = newProject('8 Orchard Road')
    const c = newCertificate('handover', p, S)
    c.data.jobDate = '2026-06-01'
    day(p, '2026-06-01', 'First fix')
    day(p, '2026-06-02', 'Second fix')
    catchUp(planPull(FORM.handover, c, p, S), c, FORM.handover, p, S)
    expect(c.data).toMatchObject({ jobDate: '2026-06-01', extent: 'First fix' })
  })
})

describe('what is counted from the drawing', () => {
  it('fills in the number of fittings, of devices, and what the solar system is made of', () => {
    const p = house()
    const heads = p.points.filter((x) => ['smoke', 'heat', 'co'].includes(x.kind)).length
    point(p, 'emergency-light')
    point(p, 'exit-sign')
    point(p, 'call-point')
    for (const [name, model] of [['Inverter', 'X5'], ['Inverter', 'X5'], ['Battery store', 'B10']]) addAsset(p, at(p), name, 'renewables', { make: 'Alpha', model })
    expect(newCertificate('el-periodic', p, S).data.elCount).toBe('2')
    expect(newCertificate('fire-commission', p, S).data.devices).toBe(`${heads} / 1 / 0`)
    expect(newCertificate('pv', p, S).data).toMatchObject({ pvInverter: '2 × Alpha X5', pvStorage: 'Alpha B10' })
  })
})

describe('the records of the equipment, once a certificate is issued', () => {
  const appliances = () => {
    const p = house()
    const kettle = addAsset(p, at(p), 'Kettle', 'appliance', { tag: 'A1' })
    const lamp = addAsset(p, at(p), 'Desk lamp', 'appliance', { tag: 'A2' })
    return { p, kettle, lamp }
  }
  const tested = (date: string, more: Partial<PatRecord> = {}): PatRecord => ({ date, cls: 'I', visual: true, result: 'pass', by: 'Alex Carter', note: '', ...more })

  it('have the results that were typed on the certificate', () => {
    const { p, kettle, lamp } = appliances()
    const c = newCertificate('pat', p, S)
    c.data[sigKey('engineer', 'name')] = 'Alex Carter'
    c.data[tblKey('items')] = [
      ...rows(c.data, 'items').map((r) => ({ ...r, date: '2026-06-01', visual: '✓', ...(r.tag === 'A1' ? { cls: 'I', earth: '0.08', ir: '>299', fuse: '13', result: 'Pass' } : { cls: 'II', result: 'Fail', notes: 'Cracked plug' }) })),
      // one that is on no register, and one with no result, change nothing
      { tag: 'Z9', desc: 'Toaster', date: '2026-06-01', result: 'Pass' },
      { tag: '', desc: 'Fan', date: '', result: '' },
    ]
    expect(issue(p, c, '2026-06-02').sort()).toEqual([kettle.id, lamp.id].sort())
    expect(kettle).toMatchObject({ lastService: '2026-06-01', nextDue: '2027-06-01', condition: 'good' })
    expect(kettle.pat).toHaveLength(1)
    expect(kettle.pat[0]).toMatchObject({ cls: 'I', earthOhm: 0.08, fuse: '13', result: 'pass', by: 'Alex Carter' })
    expect(lamp).toMatchObject({ condition: 'defective' })
    expect(lamp.pat[0]).toMatchObject({ cls: 'II', result: 'fail', note: 'Cracked plug' })
    expect(p.assets).toHaveLength(2)
    // the same again changes nothing
    expect(toRegister(p, p.certificates[0])).toEqual([])
  })

  it('are not written twice where they came from there, and keep the date they gave for the next', () => {
    const { p, kettle, lamp } = appliances()
    const today = new Date().toISOString().slice(0, 10)
    addTest(kettle, tested(today, { earthOhm: 0.1, irMOhm: 299 }), 48)
    addTest(lamp, tested(today))
    const [due] = [kettle.nextDue]
    const c = newCertificate('pat', p, S)
    c.data.nextVisit = `${Number(today.slice(0, 4)) + 1}-01-15`
    expect(issue(p, c, today)).toEqual([lamp.id])
    expect([kettle.pat.length, lamp.pat.length, kettle.nextDue, lamp.nextDue]).toEqual([1, 1, due, c.data.nextVisit])
  })

  it('have the visit, when the next is due, and what was read off the plate', () => {
    const p = house()
    const panel = addAsset(p, at(p), 'Fire alarm panel', 'fire', { kind: 'fire-panel' })
    const visit = newCertificate('fire-service', p, S)
    Object.assign(visit.data, { visitDate: '2026-06-01', nextVisit: '2026-12-01', systemOperational: 'No' })
    expect(issue(p, visit, '2026-06-02')).toEqual([panel.id])
    expect(panel).toMatchObject({ lastService: '2026-06-01', nextDue: '2026-12-01', condition: 'defective' })
    // one from before the last visit is history
    const old = newCertificate('fire-service', p, S)
    Object.assign(old.data, { visitDate: '2025-06-01', nextVisit: '2025-12-01', systemOperational: 'Yes' })
    expect(issue(p, old, '2026-06-03')).toEqual([])

    const charger = addAsset(p, at(p), 'Charger', 'ev', { kind: 'ev-point', make: 'Alpha' })
    const ev = newCertificate('ev', p, S)
    Object.assign(ev.data, { evMake: 'Beta', evModel: 'Seven', evSerial: '0042' })
    expect(issue(p, ev, '2026-06-04')).toEqual([charger.id])
    // what the register says already is left
    expect(charger).toMatchObject({ make: 'Alpha', model: 'Seven', serial: '0042', installed: '2026-06-04' })
  })

  it('have the inspection of a solar system on its inverter, with the day it was put in and when the next is due', () => {
    const p = house()
    p.points = p.points.filter((x) => !['inverter', 'battery', 'solar'].includes(x.kind))
    const inverter = addAsset(p, at(p), 'PV inverter', 'renewables', { kind: 'inverter', make: 'Sunmade', model: 'S3680' })
    const battery = addAsset(p, at(p, 2), 'Battery', 'renewables', { kind: 'inverter', make: 'Storewell' })
    const made = newCertificate('pv', p, S)
    Object.assign(made.data, { pvVerify: 'Initial verification', pvCommissioned: '2026-05-30', nextInterval: '5 years', nextVisit: '', [sigKey('installer', 'date')]: '2026-06-01' })
    expect(issue(p, made, '2026-06-02')).toEqual([inverter.id])
    expect(inverter).toMatchObject({ installed: '2026-05-30', lastService: '2026-06-01', nextDue: '2031-06-01' })
    // a report years later has a day of its own, and the serial number that nobody had put down
    const strings = newCertificate('pv-array', p, S)
    Object.assign(strings.data, { visitDate: '2030-04-01', [tblKey('strings')]: rows(strings.data, 'strings').map((r) => ({ ...r, serial: 'SM-1' })) })
    expect(issue(p, strings, '2030-04-02')).toEqual([inverter.id])
    expect(inverter).toMatchObject({ installed: '2026-05-30', lastService: '2030-04-01', serial: 'SM-1' })
    // what is handed over is no inspection
    expect(issue(p, newCertificate('pv-handover', p, S), '2030-05-01')).toEqual([])
    expect(battery).toMatchObject({ lastService: '', nextDue: '' })

    // with two there, it is those that it names, and neither where it could be either
    const other = addAsset(p, at(p, 3), 'PV inverter, garage', 'renewables', { kind: 'inverter', make: 'Sunmade', model: 'S5000' })
    const look = (pvInverter: string, day: string) => {
      const c = newCertificate('pv-inspect', p, S)
      Object.assign(c.data, { pvInverter, visitDate: day })
      return issue(p, c, day)
    }
    expect(look('Sunmade S5000', '2030-06-01')).toEqual([other.id])
    expect(look('Sunmade S3680, Sunmade S5000', '2030-07-01').sort()).toEqual([inverter.id, other.id].sort())
    expect(look('The one in the loft', '2030-08-01')).toEqual([])
    other.model = 'S3680'
    expect(look('Sunmade S3680', '2030-09-01')).toEqual([])
    expect(look('2 × Sunmade S3680', '2030-10-01').sort()).toEqual([inverter.id, other.id].sort())
  })

  it('are left alone where nobody has said which one it was, or nothing was tested', () => {
    const p = house()
    const add = (name: string): Asset => addAsset(p, at(p), name, 'ev', { kind: 'ev-point' })
    add('One')
    const c = newCertificate('ev', p, S)
    delete c.data.of
    add('Two')
    expect(issue(p, c, '2026-06-04')).toEqual([])
    const light = point(p, 'emergency-light')
    const a = addAsset(p, at(p), 'Emergency light', 'emergency', { pointId: light.id })
    const e = newCertificate('el-periodic', p, S)
    e.data.visitDate = '2026-06-01'
    expect(issue(p, e, '2026-06-04')).toEqual([])
    const again = newCertificate('el-periodic', p, S)
    again.data.visitDate = '2026-06-05'
    again.data[tblKey('luminaires')] = rows(again.data, 'luminaires').map((r) => ({ ...r, func: '✓', duration: '✗' }))
    expect(issue(p, again, '2026-06-06')).toEqual([a.id])
    expect(a).toMatchObject({ lastService: '2026-06-05', condition: 'defective' })
  })
})
