// What comes on the job after a certificate with a list on it was begun: an appliance tested, a detector drawn. The certificate
// says that it has not got it, and one press brings it, with nothing lost that is on it already.

import { describe, expect, it, vi } from 'vitest'
import { addTest } from '../model/assets'
import { addAsset, addPoint, newProject, removePoint, today } from '../model/ops'
import { missTest } from '../model/patround'
import { addDays } from '../model/quote'
import { defaultSettings, useStore } from '../model/store'
import type { Asset, Certificate, PatRecord, Project } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate, quickFixes } from './check'
import { addMonths } from './due'
import { toRegister } from './equipment'
import { FORM } from './forms'
import { verdictOf } from './front'
import { amendCert, issueCert } from './life'
import { certLines } from './lines'
import { pressFix } from './looked'
import { applyPull, catchUp, newOnLists, planPull, startTicked } from './merge'
import { attention, isStale } from './register'
import { boxValue, counted, rows, tblKey } from './schema'

const S = defaultSettings()
const at = (p: Project) => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 1, y: 1, h: 0, angle: 0 })
const tested = (more: Partial<PatRecord> = {}): PatRecord => ({ date: today(), cls: 'I', visual: true, result: 'pass', by: 'Alex Carter', note: '', ...more })
const NAMES = ['Kettle', 'Toaster', 'Desk lamp', 'Heater', 'Fan']
/** An office with five things that plug in, of which the first two have been tested, and the certificate that was begun then. */
function halfway() {
  const p = newProject('Office')
  const all = NAMES.map((name, i) => addAsset(p, at(p), name, 'appliance', { tag: `APP-${i + 1}` }))
  for (const a of all.slice(0, 2)) addTest(a, tested({ earthOhm: 0.08 }), 12)
  const c = newCertificate('pat', p, S)
  p.certificates = [c]
  return { p, all, c }
}
const goOn = (all: Asset[]) => {
  addTest(all[2], tested({ result: 'fail', did: 'Taken out of use' }), 12)
  for (const a of all.slice(3)) addTest(a, tested(), 12)
}
const upToDate = (c: Certificate, p: Project) => catchUp(planPull(FORM[c.formId], c, p, S), c, FORM[c.formId], p, S)
const said = (c: Certificate, p: Project) => checkCertificate(FORM[c.formId], c, p).filter((r) => r.code === 'moved')
const results = (c: Certificate) => rows(c.data, 'items').map((r) => r.result)

describe('a certificate of appliances that was begun half way round', () => {
  it('says that the round has gone on, and one press brings what came of it', () => {
    const { p, all, c } = halfway()
    expect([said(c, p), isStale(p, c), results(c)]).toEqual([[], false, ['Pass', 'Pass', '', '', '']])
    goOn(all)
    expect(said(c, p)).toMatchObject([{ level: 'warn', section: 'items', pull: true, text: 'Equipment inspected and tested: 3 have been tested since it was filled in.' }])
    expect(isStale(p, c)).toBe(true)
    expect(attention(p, c)).toEqual(['The build has changed since this was filled in'])
    expect(upToDate(c, p)).toBe(0)
    expect(results(c)).toEqual(['Pass', 'Pass', 'Fail', 'Pass', 'Pass'])
    expect(rows(c.data, 'items')[2]).toMatchObject({ tag: 'APP-3', action: 'Taken out of use', date: today() })
    expect([said(c, p), isStale(p, c), attention(p, c)]).toEqual([[], false, []])
  })

  it('never says that all of it passed while there is something on it with no result', () => {
    const { p, all, c } = halfway()
    expect([verdictOf(c), certLines(p)[0].result]).toEqual([undefined, undefined])
    // nor does it leave the rest out of its figures
    expect(['patTested', 'patPassed', 'patFailed', 'patLeft'].map((id) => counted(id, c.data))).toEqual(['2', '2', '0', '3'])
    for (const a of all.slice(2)) addTest(a, tested(), 12)
    upToDate(c, p)
    expect(verdictOf(c)).toEqual({ label: 'ALL PASSED', cls: 'ok' })
    expect(counted('patLeft', c.data)).toBe('0')
  })

  it('and one that has gone out says what it said that day', () => {
    const { p, c } = halfway()
    c.data.patLeft = '0'
    c.status = 'issued'
    expect([verdictOf(c), certLines(p)[0].result]).toEqual([{ label: 'ALL PASSED', cls: 'ok' }, 'ok'])
    // and a copy of somebody else's, which has no figure of its own, counts what it says and no more
    const left = { id: 'patLeft', auto: true }
    expect([boxValue(left, c.data, true), boxValue(left, { ...c.data, patLeft: undefined }, true), boxValue(left, { ...c.data, patLeft: undefined }, false)]).toEqual(['0', '0', '3'])
  })

  it('has one press for all that nobody got to, which is never done along with the others', () => {
    const { p, c } = halfway()
    // one that was read and has no result yet is for whoever read it to say
    rows(c.data, 'items')[4].earth = '0.10'
    const row = () => checkCertificate(FORM.pat, c, p).find((r) => r.code === 'line-gaps')!
    expect(row()).toMatchObject({ text: 'Equipment inspected and tested: 3 lines have nothing under “Result”.', fix: { label: '2 of them were not tested', alone: true } })
    expect(rows(quickFixes(FORM.pat, c, p).data, 'items').map((r) => r.result)).toEqual(['Pass', 'Pass', '', '', ''])
    Object.assign(c.data, row().fix!.values)
    expect(results(c)).toEqual(['Pass', 'Pass', 'Not tested', 'Not tested', ''])
    expect(row().fix).toBeUndefined()
  })

  it('takes the result of one that was put down as not tested, once it has been', () => {
    const { p, all, c } = halfway()
    Object.assign(rows(c.data, 'items')[3], { result: 'Not tested', action: 'In use' })
    goOn(all)
    expect(upToDate(c, p)).toBe(0)
    expect(rows(c.data, 'items')[3]).toMatchObject({ result: 'Pass', action: '', date: today() })
  })

  it('leaves alone what somebody wrote on it themselves, and what they took off', () => {
    const { p, all, c } = halfway()
    c.data[tblKey('items')] = rows(c.data, 'items').filter((r) => r.tag !== 'APP-5')
    expect(said(c, p)).toEqual([])
    rows(c.data, 'items')[2].result = 'Pass'
    addTest(all[2], tested(), 12)
    addTest(all[4], tested(), 12)
    // the rest of that test is news, and that it passed is not. The one that was taken off is not said to be new
    expect(newOnLists(FORM.pat, c, p)).toMatchObject([{ more: [], came: [{ tag: 'APP-3' }], now: [] }])
    addAsset(p, at(p), 'Printer', 'appliance', { tag: 'APP-6' })
    expect(said(c, p)).toMatchObject([{ text: 'Equipment inspected and tested: one on the build is not on it and one has been tested since it was filled in.' }])
  })

  it('does not put back what somebody took off when it is brought up to date, and has it still for whoever asks', () => {
    const { p, all, c } = halfway()
    c.data[tblKey('items')] = rows(c.data, 'items').filter((r) => r.tag !== 'APP-4' && r.tag !== 'APP-5')
    goOn(all)
    addAsset(p, at(p), 'Printer', 'appliance', { tag: 'APP-6' })
    upToDate(c, p)
    const there = [['APP-1', 'Pass'], ['APP-2', 'Pass'], ['APP-3', 'Fail'], ['APP-6', '']]
    expect(rows(c.data, 'items').map((r) => [r.tag, r.result])).toEqual(there)
    // nor the time after that
    addTest(all[0], tested({ result: 'fail' }), 12)
    upToDate(c, p)
    expect(rows(c.data, 'items').map((r) => r.tag)).toEqual(there.map(([tag]) => tag))
    expect(planPull(FORM.pat, c, p, S).tables.map((x) => x.rows.map((r) => r.tag))).toEqual([['APP-4', 'APP-5']])
  })

  it('says when something on it has been deleted, and takes its line off unless that says what was found', () => {
    const { p, all, c } = halfway()
    // the toaster was tested and thrown away, and the fan is somebody's own that went home before anybody got to it
    p.assets = p.assets.filter((a) => a !== all[1] && a !== all[4])
    expect(said(c, p)).toMatchObject([{ section: 'items', pull: true, text: 'Equipment inspected and tested: 2 are no longer on the build.' }])
    expect(isStale(p, c)).toBe(true)
    const plan = planPull(FORM.pat, c, p, S)
    expect(plan.goneThings.map((x) => [x.label.split(',')[0], x.found])).toEqual([['APP-2 Toaster', true], ['APP-5 Fan', false]])
    expect(upToDate(c, p)).toBe(0)
    expect(rows(c.data, 'items').map((r) => [r.tag, r.result])).toEqual([['APP-1', 'Pass'], ['APP-2', 'Pass'], ['APP-3', ''], ['APP-4', '']])
    // it has been said, and is not said again
    expect([said(c, p), isStale(p, c)]).toEqual([[], false])
  })

  it('and whoever looks at what is new can take that one off as well, or leave them both', () => {
    const go = (take: { goneThings: boolean; goneFound: boolean }) => {
      const { p, all, c } = halfway()
      // a line that was written by hand is of nothing on the job, and stays
      rows(c.data, 'items').push({ tag: 'HIRED', desc: 'Drill' })
      p.assets = p.assets.filter((a) => a !== all[1] && a !== all[4])
      const plan = planPull(FORM.pat, c, p, S)
      applyPull(c, FORM.pat, plan, { diffs: startTicked(plan), added: true, gone: true, tables: true, obs: true, ...take }, p, S)
      return rows(c.data, 'items').map((r) => r.tag)
    }
    expect(go({ goneThings: true, goneFound: true })).toEqual(['APP-1', 'APP-3', 'APP-4', 'HIRED'])
    expect(go({ goneThings: false, goneFound: false })).toEqual(['APP-1', 'APP-2', 'APP-3', 'APP-4', 'APP-5', 'HIRED'])
  })

  it('and an amendment is of what was there when it went out', () => {
    const { p, all, c } = halfway()
    issueCert(p, c.id, S, FORM.pat)
    const next = amendCert(p, c.id)!
    p.assets = p.assets.filter((a) => a !== all[4])
    expect([said(next, p), isStale(p, next)]).toEqual([[], false])
    upToDate(next, p)
    expect(rows(next.data, 'items')).toHaveLength(5)
  })

  it('says it otherwise of one that could not be tested, and of one that was only moved', () => {
    const { p, all, c } = halfway()
    missTest(all[2], 'In use')
    all[0].make = 'Brightway'
    expect(said(c, p)).toMatchObject([{ text: 'Equipment inspected and tested: one has been seen to since it was filled in and one has changed on the build.' }])
  })
})

describe('a certificate of appliances that was a while in the writing', () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()

  it('keeps the results of its own visit when it is brought up to date', () => {
    const { p, all, c } = halfway()
    const day = daysAgo(70).slice(0, 10)
    // begun ten weeks ago, on the day that the first two were tested
    c.created = daysAgo(70)
    for (const a of all.slice(0, 2)) a.pat[0].date = day
    for (const where of [c.data, c.pulled!.got!]) for (const r of rows(where, 'items')) if (r.date) r.date = day
    expect([said(c, p), isStale(p, c)]).toEqual([[], false])
    addTest(all[2], tested(), 12)
    expect(said(c, p)).toMatchObject([{ text: 'Equipment inspected and tested: one has been tested since it was filled in.' }])
    upToDate(c, p)
    expect(rows(c.data, 'items').map((r) => [r.result, r.date])).toEqual([['Pass', day], ['Pass', day], ['Pass', today()], ['', ''], ['', '']])
  })

  it('and so does an amendment that is written months after', () => {
    const { p, all, c } = halfway()
    const day = daysAgo(200).slice(0, 10)
    c.created = daysAgo(200)
    missTest(all[2], 'No access', day)
    for (const a of all.slice(0, 2)) a.pat[0].date = day
    for (const where of [c.data, c.pulled!.got!]) for (const r of rows(where, 'items')) if (r.date) r.date = day
    upToDate(c, p)
    issueCert(p, c.id, S, FORM.pat, [], day)
    const next = amendCert(p, c.id)!
    expect([said(next, p), isStale(p, next)]).toEqual([[], false])
    upToDate(next, p)
    expect(results(next)).toEqual(['Pass', 'Pass', 'Not tested', '', ''])
    expect(rows(next.data, 'items')[2].action).toBe('No access')
  })

  /** The same one, which went out so many days ago with the first two on it: the kettle passed, and the toaster did not. */
  const wentOut = (days: number) => {
    const { p, all, c } = halfway()
    const day = daysAgo(days).slice(0, 10)
    c.created = daysAgo(days)
    Object.assign(all[1].pat[0], { result: 'fail' })
    for (const a of all.slice(0, 2)) a.pat[0].date = day
    for (const where of [c.data, c.pulled!.got!]) {
      where.visitDate = day
      for (const r of rows(where, 'items')) if (r.date) Object.assign(r, { date: day, result: r.tag === 'APP-2' ? 'Fail' : 'Pass' })
    }
    issueCert(p, c.id, S, FORM.pat, [], day)
    return { p, all, day, next: amendCert(p, c.id)! }
  }

  it('and an amendment is of its own visit still, whatever the round of this year has found', () => {
    const { p, all, day, next } = wentOut(370)
    for (const a of all) addTest(a, tested({ result: a === all[0] ? 'fail' : 'pass' }), 12)
    addAsset(p, at(p), 'Printer', 'appliance', { tag: 'APP-6' })
    expect([said(next, p), isStale(p, next)]).toEqual([[], false])
    expect(planPull(FORM.pat, next, p, S)).toMatchObject({ fills: [], diffs: [] })
    upToDate(next, p)
    expect(rows(next.data, 'items').map((r) => [r.tag, r.result, r.date])).toEqual([['APP-1', 'Pass', day], ['APP-2', 'Fail', day], ['APP-3', '', ''], ['APP-4', '', ''], ['APP-5', '', '']])
    // what has come since is there for whoever asks for it, and nobody tested it then
    addTest(p.assets.find((a) => a.tag === 'APP-6')!, tested(), 12)
    expect(planPull(FORM.pat, next, p, S).tables).toMatchObject([{ rows: [{ tag: 'APP-6', result: '', date: '' }] }])
    // nor is it news where something has been moved, or its plate has been read, a year on
    all[2].make = 'Brightway'
    expect([said(next, p), isStale(p, next)]).toEqual([[], false])
  })

  it('but one that failed, and was put right and tested again within the month, is what an amendment is for', () => {
    const { p, all, day, next } = wentOut(20)
    addTest(all[1], tested({ date: addDays(day, 6), did: 'Lead changed' }), 12)
    // and one that was tested on the day, and never got onto it
    addTest(all[2], tested({ date: day }), 12)
    all[3].make = 'Brightway'
    expect(said(next, p)).toMatchObject([{ text: 'Equipment inspected and tested: 2 have been tested since it was filled in and one has changed on the build.' }])
    upToDate(next, p)
    expect(rows(next.data, 'items').map((r) => [r.result, r.date])).toEqual([['Pass', day], ['Pass', addDays(day, 6)], ['Pass', day], ['', ''], ['', '']])
  })

  it('and what a certificate put on the records itself is no news to its amendment', () => {
    const { p, all, c } = halfway()
    // the last three were tested with nothing but the certificate in hand
    for (const r of rows(c.data, 'items').slice(2)) Object.assign(r, { visual: '✓', cls: 'I', earth: '0.10', result: 'Pass' })
    Object.assign(c.data, { visitDate: today(), nextVisit: addMonths(today(), 12) })
    issueCert(p, c.id, S, FORM.pat)
    expect(toRegister(p, c)).toHaveLength(3)
    expect(all.map((a) => a.pat.length)).toEqual([1, 1, 1, 1, 1])
    const next = amendCert(p, c.id)!
    expect([said(next, p), isStale(p, next)]).toEqual([[], false])
    upToDate(next, p)
    expect(rows(next.data, 'items')).toEqual(rows(c.data, 'items'))
  })

  it('and none takes anything from a visit before, however long ago the first that it was given was tested', () => {
    const { p, all, c } = halfway()
    // the fan was tested on the round before this one, and the first two early on in this one
    addTest(all[4], tested({ date: addDays(today(), -40) }), 12)
    for (const a of all.slice(0, 2)) a.pat[0].date = addDays(today(), -20)
    p.certificates = [newCertificate('pat', p, S)]
    expect([results(p.certificates[0]), said(p.certificates[0], p), isStale(p, p.certificates[0])]).toEqual([['Pass', 'Pass', '', '', ''], [], false])
    expect(planPull(FORM.pat, p.certificates[0], p, S).fills).toEqual([])
    for (const a of all.slice(0, 2)) a.pat[0].date = addMonths(today(), -2)
    expect([results(newCertificate('pat', p, S)), c.status]).toEqual([['', '', '', '', ''], 'draft'])
  })
})

describe('what is drawn, or put on the register, after its certificate was begun', () => {
  const LISTS: [form: string, list: string, kind: string][] = [
    ['fire-devices', 'devices', 'smoke'],
    ['fire-domestic', 'alarms', 'smoke'],
    ['fire-domestic-service', 'alarms', 'heat'],
    ['el-completion', 'luminaires', 'emergency-light'],
    ['el-periodic', 'luminaires', 'exit-sign'],
    ['el-monthly', 'fittings', 'emergency-light'],
    ['el-devices', 'fittings', 'exit-sign'],
  ]
  it.each(LISTS)('is said to be missing on %s, and comes with one press', (id, list, kind) => {
    const p = newProject('Hall')
    addPoint(p, kind, at(p))
    const c = newCertificate(id, p, S)
    p.certificates = [c]
    expect([rows(c.data, list).length, said(c, p), isStale(p, c)]).toEqual([1, [], false])
    addPoint(p, kind, { ...at(p), x: 3 })
    expect(said(c, p)).toMatchObject([{ section: list, pull: true }])
    expect(said(c, p)[0].text).toMatch(/: one on the build is not on it\.$/)
    expect(isStale(p, c)).toBe(true)
    upToDate(c, p)
    expect([rows(c.data, list).length, said(c, p), isStale(p, c)]).toEqual([2, [], false])
  })
  it.each(LISTS)('is said to be gone from %s once it is deleted, and one press takes it off', (id, list, kind) => {
    const p = newProject('Hall')
    const [first, second, third] = [1, 3, 5].map((x) => addPoint(p, kind, { ...at(p), x }))
    const c = newCertificate(id, p, S)
    p.certificates = [c]
    removePoint(p, first.id)
    expect(said(c, p)).toMatchObject([{ section: list, pull: true }])
    expect(said(c, p)[0].text).toMatch(/: one is no longer on the build\.$/)
    expect(isStale(p, c)).toBe(true)
    upToDate(c, p)
    expect([rows(c.data, list).map((r) => r.rid), said(c, p), isStale(p, c)]).toEqual([[second.id, third.id], [], false])
    // what somebody found at one before it went is theirs to take off
    const box = Object.keys(rows(c.data, list)[0]).find((k) => !['rid', 'ref', 'no', 'location', 'type', 'exp'].includes(k))!
    rows(c.data, list)[1][box] = 'Seen'
    removePoint(p, third.id)
    expect(said(c, p)[0].text).toMatch(/: one is no longer on the build\.$/)
    upToDate(c, p)
    expect([rows(c.data, list).map((r) => r.rid), said(c, p)]).toEqual([[second.id, third.id], []])
  })

  it('goes for an extinguisher too', () => {
    const p = newProject('Hall')
    const c = newCertificate('extinguishers', p, S)
    p.certificates = [c]
    addAsset(p, at(p), 'Foam extinguisher 6 l', 'fire', { kind: 'fire-extinguisher', tag: 'FE-1' })
    expect(said(c, p)).toMatchObject([{ section: 'extinguishers', pull: true }])
    upToDate(c, p)
    expect(rows(c.data, 'extinguishers')).toMatchObject([{ serial: 'FE-1', type: 'Foam', capacity: '6 l' }])
    expect(said(c, p)).toEqual([])
  })

  it.each([['fire-domestic', 'smoke'], ['el-periodic', 'exit-sign'], ['fire-service', 'smoke'], ['el-small', 'emergency-light']])('is not for an amendment of %s, which is of what was there when it went out', (id, kind) => {
    const p = newProject('Hall')
    addPoint(p, kind, at(p))
    const c = newCertificate(id, p, S)
    p.certificates = [c]
    issueCert(p, c.id, S, FORM[id])
    const next = amendCert(p, c.id)!
    const was = structuredClone(next.data)
    addPoint(p, kind, { ...at(p), x: 3 })
    expect([said(next, p), isStale(p, next)]).toEqual([[], false])
    upToDate(next, p)
    for (const list of ['alarms', 'luminaires']) expect(rows(next.data, list)).toEqual(rows(was, list))
  })

  const COUNTED: [form: string, box: string, kind: string, was: string, now: string, then: string][] = [
    ['fire-service', 'devices', 'smoke', '1 / 0 / 0', '2 / 0 / 0', '3 / 0 / 0'],
    ['el-small', 'elCount', 'emergency-light', '1', '2', '3'],
    ['el-existing', 'elCount', 'exit-sign', '1', '2', '3'],
  ]
  it.each(COUNTED)('is said again on %s where still more of them have come after the press has been used', (id, box, kind, _was, now, then) => {
    const p = newProject('Hall')
    addPoint(p, kind, at(p))
    const c = newCertificate(id, p, S)
    p.certificates = [c]
    useStore.setState({ project: p })
    vi.stubGlobal('window', { setTimeout: () => 0 })
    addPoint(p, kind, { ...at(p), x: 3 })
    pressFix(c.id, said(c, p)[0], (fn) => fn(c))
    expect([c.data[box], said(c, p), isStale(p, c)]).toEqual([now, [], false])
    addPoint(p, kind, { ...at(p), x: 5 })
    expect(said(c, p)).toMatchObject([{ field: box, fix: { label: `Make it ${then}` } }])
    expect(isStale(p, c)).toBe(true)
    vi.unstubAllGlobals()
    useStore.setState({ project: null })
  })

  it.each(COUNTED)('is said of the box that counts them on %s, which has no list, and not where somebody wrote another figure there', (id, box, kind, was, now) => {
    const p = newProject('Hall')
    addPoint(p, kind, at(p))
    const c = newCertificate(id, p, S)
    p.certificates = [c]
    expect([c.data[box], said(c, p), isStale(p, c)]).toEqual([was, [], false])
    addPoint(p, kind, { ...at(p), x: 3 })
    expect(said(c, p)).toMatchObject([{ field: box, fix: { label: `Make it ${now}`, values: { [box]: now }, alone: true } }])
    expect(said(c, p)[0].text).toContain(`says ${was}, and the build has ${now} now.`)
    expect(isStale(p, c)).toBe(true)
    c.data[box] = '7'
    expect([said(c, p), isStale(p, c)]).toEqual([[], false])
    c.data[box] = now
    expect([said(c, p), isStale(p, c)]).toEqual([[], false])
  })

  it('is not asked of one that was begun before the job gave it a list, nor of a job sheet for another day', () => {
    const p = newProject('Hall')
    p.extras = [{ id: 'm', text: 'Smoke alarm', qty: 1, at: 'used', day: addDays(today(), -1) }]
    const [c, sheet] = [newCertificate('fire-domestic', p, S), newCertificate('handover', p, S)]
    p.certificates = [c, sheet]
    delete c.pulled!.got![tblKey('alarms')]
    addPoint(p, 'smoke', at(p))
    p.extras.push({ id: 'n', text: 'Heat alarm', qty: 1, at: 'used', day: today() })
    expect(rows(sheet.pulled!.got!, 'materials')).toHaveLength(1)
    expect([said(c, p), said(sheet, p)]).toEqual([[], []])
  })
})
