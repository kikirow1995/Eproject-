// Fire alarms in premises other than homes: what the eight forms for BS 5839-1 ask for, which parts of them are there on which
// visit, what they start with from the job, and what goes over from one of them to the next.

import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { addAsset } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Placed, Point, Project } from '../model/types'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { stillDue } from './follow'
import { FORM } from './forms'
import { DEVICE_TYPES, FIRE_ACCEPT, FIRE_COMMISSION, FIRE_DESIGN, FIRE_DEVICES, FIRE_INSTALL, FIRE_MODIFY, FIRE_SERVICE, FIRE_VERIFY } from './formsFire'
import { frontOf } from './front'
import { asksFirst } from './asks'
import { copyCert } from './life'
import { planPull } from './merge'
import { keepInStep } from './quickOffers'
import { askedFor, chkKey, FIRM_PARTS, mayBeUnsigned, partsOn, rows, tblKey, type FieldDef, type FormDef, type SectionDef } from './schema'
import { SECOND } from './second'
import { ALL_PARTS, templateData } from './templates'
import { THEIRS_FIRE } from './theirsFire'
import { fillUsual, putUsual } from './usualIn'

const S = defaultSettings()
const OURS = [FIRE_DESIGN, FIRE_INSTALL, FIRE_COMMISSION, FIRE_ACCEPT, FIRE_VERIFY, FIRE_SERVICE, FIRE_MODIFY, FIRE_DEVICES]
const fields = (f: FormDef): FieldDef[] => f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : []))
const box = (f: FormDef, id: string) => fields(f).find((x) => x.id === id)
const list = (f: FormDef, id: string) => f.sections.find((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.kind === 'checklist' && s.id === id)
const table = (f: FormDef, id: string) => f.sections.find((s): s is Extract<SectionDef, { kind: 'table' }> => s.kind === 'table' && s.id === id)
const roles = (f: FormDef) => f.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : []))
const lines = (f: FormDef, id: string) => list(f, id)!.items.filter((x) => !x.head)
/** The lists that are there to go through, going by what its boxes say. */
const listsOn = (data: Record<string, unknown>) => partsOn(FIRE_SERVICE, data).flatMap((s) => (s.kind === 'checklist' ? s.id : []))
/** The boxes that are there. */
const boxesOn = (f: FormDef, data: Record<string, unknown>) => partsOn(f, data).flatMap((s) => (s.kind === 'fields' ? partsOn({ sections: s.fields as unknown as SectionDef[] }, data).map((x) => x.id) : []))
const [QUARTERLY, PERIODIC, YEARLY, TAKEOVER] = box(FIRE_SERVICE, 'visitCovers')!.options!

const at = (p: Project, x = 1): Placed => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y: 1, h: 1, angle: 0 })
/** A demo building with nothing of a fire alarm in it. */
const bare = (): Project => {
  const p = buildDemo()
  Object.assign(p, { assets: [], certificates: [], observations: [] })
  p.points = p.points.filter((x) => !['smoke', 'heat', 'co', 'call-point', 'sounder', 'fire-panel'].includes(x.kind))
  return p
}
/** The same with a panel and one of each device drawn, two of them on a circuit that says which zone it is. */
const office = (): Project => {
  const p = bare()
  p.circuits[0].name = 'Fire alarm, zone 2'
  for (const [i, kind] of (['smoke', 'heat', 'co', 'call-point', 'sounder', 'fire-panel'] as const).entries()) p.points.push({ id: `${kind}1`, kind, label: kind === 'sounder' ? 'Red' : '', ...at(p, i + 1), ...(i < 2 ? { circuitId: p.circuits[0].id } : {}) } as Point)
  return p
}

describe('the forms for a fire alarm that is not in a home', () => {
  it('have the parts there are to fill in, in the order that they are done in', () => {
    const ids = Object.fromEntries(OURS.map((f) => [f.id, f.sections.map((s) => s.id).join(' ')]))
    expect(ids).toEqual({
      'fire-design': 'client installation system design limits completion related sign guidance',
      'fire-install': 'client installation system checks cables wiring related sign guidance',
      'fire-commission': 'client installation system checks examined readings advice related sign guidance',
      'fire-accept': 'client installation system accepted before related sign guidance',
      'fire-verify': 'client installation system verified opinion findings related sign guidance',
      'fire-service': 'client installation system visit inspected tested repairs yearInspected yearTested batteries takeover findings obs summary related sign',
      'fire-modify': 'client installation system change after related sign guidance',
      'fire-devices': 'client installation system devices remarks sign',
    })
    // and no two parts, boxes or lines of one go by the same name
    for (const f of OURS) for (const all of [f.sections.map((s) => s.id), fields(f).map((x) => x.id), ...f.sections.map((s) => (s.kind === 'checklist' ? s.items.map((x) => x.no) : []))]) expect(new Set(all).size, f.id).toBe(all.length)
  })

  it('say alike on every one of them what the system is', () => {
    const asked = ['fireCategory', 'zones', 'devices', 'panel', 'panelLocation']
    for (const f of OURS) {
      for (const id of ['siteAddress', 'extent', ...asked]) expect(box(f, id), `${f.id} ${id}`).toBeDefined()
      for (const id of asked) expect({ ...box(f, id), need: undefined }, `${f.id} ${id}`).toEqual({ ...box(FIRE_DESIGN, id), need: undefined })
      expect(box(f, 'siteAddress')?.need, f.id).toBe('must')
    }
    // more than one of them is a combined system
    expect(box(FIRE_DESIGN, 'fireCategory')).toMatchObject({ many: true, options: ['L1', 'L2', 'L3', 'L4', 'L5', 'M', 'P1', 'P2'] })
  })

  it('have as many lines as the model certificates have', () => {
    const count = OURS.flatMap((f) => f.sections.flatMap((s) => (s.kind === 'checklist' ? [[`${f.id} ${s.id}`, lines(f, s.id).length]] : [])))
    expect(Object.fromEntries(count)).toEqual({
      'fire-design limits': 8,
      'fire-install checks': 10,
      'fire-commission checks': 14,
      'fire-commission examined': 4,
      'fire-accept accepted': 11,
      'fire-verify opinion': 2,
      'fire-service inspected': 20,
      'fire-service tested': 19,
      'fire-service repairs': 5,
      'fire-service yearInspected': 7,
      'fire-service yearTested': 10,
      'fire-service batteries': 3,
      'fire-service takeover': 13,
      'fire-modify after': 2,
    })
    expect(table(FIRE_INSTALL, 'cables')?.columns.map((c) => c.id)).toEqual(['circuit', 'cable', 'ir', 'cont', 'notes'])
    expect(table(FIRE_DEVICES, 'devices')?.columns.map((c) => c.id)).toEqual(['no', 'zone', 'type', 'location', 'comments'])
  })

  it('have a heading over the first lines of a list too, where it has any', () => {
    // gone through a part at a time, the first part would go by the words of its first line
    for (const f of OURS) for (const s of f.sections) if (s.kind === 'checklist' && s.items.some((x) => x.head)) expect(s.items[0].head, `${f.id} ${s.id}`).toBe(true)
  })

  it('name the clause of the standard that each line, and each signature, goes by', () => {
    const refs = (f: FormDef, id: string) => Object.fromEntries(lines(f, id).flatMap((x) => (x.ref ? [[x.no, x.ref]] : [])))
    expect(refs(FIRE_COMMISSION, 'checks')).toEqual({ 12: 'Section 3', 13: 'Clause 38' })
    expect(refs(FIRE_COMMISSION, 'examined')).toEqual({ 17: 'Clause 37' })
    expect(refs(FIRE_SERVICE, 'inspected')).toEqual({ '1.9': 'Clause 21.2', '1.10': 'Clause 21.2', '1.11': 'Clause 21.2', '1.18': 'Section 3', '1.19': 'Section 3', '1.20': 'Section 3' })
    expect(refs(FIRE_SERVICE, 'repairs')).toEqual({ '3.3': 'Clause 38' })
    expect(refs(FIRE_SERVICE, 'takeover')).toEqual({ '7.1': 'Clause 19', '7.3': 'Clause 15', '7.5': 'Clause 25', '7.6': 'Clause 11', '7.9': 'Clause 24.3', '7.10': 'Section 3', '7.11': 'Section 3', '7.13': 'Clause 48' })
    for (const [f, to] of [[FIRE_DESIGN, 'Section 2'], [FIRE_INSTALL, 'Section 4'], [FIRE_COMMISSION, 'Clause 37'], [FIRE_VERIFY, 'Clause 41'], [FIRE_SERVICE, 'Clause 43'], [FIRE_MODIFY, 'Clause 45 or Clause 46']] as const) expect(roles(f)[0].declaration, f.id).toContain(`BS 5839-1:2025, ${to}`)
    // what is not one of the routine visits has a clause of its own
    expect(roles(FIRE_SERVICE)[0].declaration).toContain('for a change of servicing organisation, a special visit or a call-out, Clause 44')
    for (const f of OURS) expect(f.standard).toBe('BS 5839-1:2025')
  })

  it('ask what is varied from the standard wherever there is something to vary, and never carry it on', () => {
    const asks = OURS.filter((f) => box(f, 'variations')).map((f) => f.id)
    expect(asks).toEqual(['fire-design', 'fire-install', 'fire-commission', 'fire-service', 'fire-modify'])
    for (const f of OURS) if (box(f, 'variations')) expect(box(f, 'variations'), f.id).toMatchObject({ usual: 'None', need: 'should' })
  })

  it('have lost nothing that was asked for before', () => {
    for (const f of OURS) {
      const old = SECOND[f.id]
      if (!old) continue
      expect(fields(old).map((x) => x.id).filter((id) => !box(f, id)), f.id).toEqual([])
      for (const s of old.sections) {
        if (s.kind === 'checklist' && f !== FIRE_SERVICE) expect(list(f, s.id)?.items.map((x) => [x.no, x.text]), f.id).toEqual(s.items.map((x) => [x.no, x.text]))
        if (s.kind === 'table') for (const c of s.columns) expect(table(f, s.id)?.columns.find((x) => x.id === c.id), `${f.id} ${c.id}`).toMatchObject({ id: c.id, ...(c.type ? { type: c.type } : {}) })
        if (s.kind === 'signatures') for (const r of s.roles) expect(roles(f).map((x) => x.id), f.id).toContain(r.id)
      }
    }
  })

  it('have a place for each of the fourteen lines that a service had before', () => {
    const old = SECOND['fire-service']!.sections.find((s) => s.kind === 'checklist')
    if (old?.kind !== 'checklist') throw new Error('no list')
    // each of the old lines, and a word or two that says where it is now
    const now: Record<string, [no: string, says: RegExp][]> = {
      1: [['1.15', /log book/], ['1.16', /faults recorded/]],
      2: [['1.1', /structural or occupancy/]],
      3: [['1.18', /false alarms/], ['1.19', /12 months/], ['1.20', /Action taken/]],
      4: [['2.11', /batteries and charger/]],
      5: [['2.1', /functions of the CIE/], ['2.3', /indicators/]],
      6: [['2.2', /sounders/]],
      7: [['2.7', /receiving centre/]],
      8: [['2.6', /simulation of fault/]],
      9: [['2.4', /Ancillary/], ['2.14', /Printers/]],
      10: [['2.18', /call points operated/]],
      11: [['2.19', /detectors functionally tested/]],
      12: [['4.5', /fixings secure/], ['4.6', /fixings undamaged/]],
      13: [['5.4', /interfaces/]],
      14: [['1.17', /Zone plan/]],
    }
    expect(old.items.map((x) => x.no)).toEqual(Object.keys(now))
    const all = FIRE_SERVICE.sections.flatMap((s) => (s.kind === 'checklist' ? s.items : []))
    for (const [no, says] of Object.values(now).flat()) expect(all.find((x) => x.no === no)?.text, no).toMatch(says)
  })

  it('offer no ready answer for anything that is read, looked at or decided on the day', () => {
    const ready = OURS.flatMap((f) => fields(f).filter((x) => x.usual).map((x) => `${f.id} ${x.id}`))
    expect(new Set(ready.map((x) => x.split(' ')[1]))).toEqual(new Set(['soakWeeks', 'variations', 'related', 'operationalLimitations', 'extent', 'nextInterval', 'comments']))
    // what is varied, and what could not be got at, is offered and never put in by itself
    const c = newCertificate('fire-service', bare(), S)
    putUsual(FIRE_SERVICE, c)
    expect([c.data.related, c.data.variations, c.data.operationalLimitations]).toEqual(['None', undefined, undefined])
    // a whole system is only taken for granted on the list of what is in it
    expect(ready.filter((x) => x.endsWith(' extent'))).toEqual(['fire-devices extent'])
    for (const f of OURS)
      for (const s of f.sections) {
        if (s.kind === 'table') for (const c of s.columns) expect(c.usual, `${f.id} ${c.id}`).toBeUndefined()
        // what is there ready is only that something does not apply
        if (s.kind === 'checklist') for (const x of s.items) expect([undefined, 'N/A'], `${f.id} ${x.no}`).toContain(x.usual)
      }
  })

  it('leave the acceptance to the purchaser, who is the only one to sign it and has to', () => {
    expect(roles(FIRE_ACCEPT).map((r) => [r.id, mayBeUnsigned(r)])).toEqual([['customer', false]])
    const c = newCertificate('fire-accept', bare(), S)
    expect(checkCertificate(FIRE_ACCEPT, c, bare()).filter((x) => x.level === 'error').map((x) => x.text).join(' ')).toMatch(/acceptance of the system: no name/)
    // on a service the customer may, and need not
    expect(roles(FIRE_SERVICE).map((r) => [r.id, mayBeUnsigned(r)])).toEqual([['engineer', false], ['customer', true]])
  })

  it('have a place for every box, tick and column of the other software’s that is said to be one of theirs', () => {
    expect(THEIRS_FIRE.map((k) => k.form).sort()).toEqual(OURS.map((f) => f.id).sort())
    for (const k of THEIRS_FIRE) {
      const f = FORM[k.form]
      const has = (id: string): boolean => {
        const [what, part, no] = id.split(':')
        if (what === 'firm' || (what === 'obs' && ['none', 'some', 'counted'].includes(part))) return true
        if (what === 'observations') return f.sections.some((s) => s.kind === 'observations')
        if (what === 'chk') return !!list(f, part)?.items.some((x) => !no || x.no === no)
        // the box beside a line has to be one that asks for something
        if (what === 'ask') return !!list(f, part)?.items.some((x) => x.no === no && x.asks)
        if (what === 'sig') return roles(f).some((r) => r.id === part) && ['name', 'position', 'signature', 'date', 'company', ...FIRM_PARTS.map(([x]) => x)].includes(no)
        if (what === 'tbl') return !!table(f, part)
        return id === 'number' || !!box(f, id)
      }
      for (const l of k.lines) if (l.id) for (const id of l.id.split('+')) expect(has(id), `${k.form} ${id}`).toBe(true)
      for (const l of k.lines) if (l.is) expect(box(f, l.id)?.options, `${k.form} ${l.id}`).toContain(l.is)
      for (const g of k.grids ?? []) {
        expect(has(g.to), `${k.form} ${g.to}`).toBe(true)
        for (const [, id] of g.cols ?? []) if (g.to.startsWith('tbl:')) expect(table(f, g.to.slice(4))?.columns.map((c) => c.id), `${k.form} ${id}`).toContain(id)
      }
    }
  })
})

describe('the parts of one that are there only where they are wanted', () => {
  it('are the lists that a service covers, and no others', () => {
    // nothing to go through until it is said what the visit is for
    expect(listsOn({})).toEqual([])
    expect(listsOn({ visitType: 'Six-monthly', visitCovers: PERIODIC })).toEqual(['inspected', 'tested', 'repairs'])
    expect(listsOn({ visitType: 'Annual', visitCovers: `${PERIODIC}; ${YEARLY}` })).toEqual(['inspected', 'tested', 'repairs', 'yearInspected', 'yearTested'])
    expect(listsOn({ visitType: 'Quarterly', visitCovers: QUARTERLY })).toEqual(['batteries'])
    expect(listsOn({ visitCovers: TAKEOVER })).toEqual(['takeover'])
    expect(listsOn({ visitCovers: [QUARTERLY, PERIODIC, YEARLY, TAKEOVER].join('; ') })).toHaveLength(7)
    expect(box(FIRE_SERVICE, 'visitCovers')).toMatchObject({ many: true, need: 'must', ask: true })
  })

  it('are not asked for on a call-out, which is to put something right', () => {
    const out = { visitType: 'Special / call-out' }
    expect(listsOn(out)).toEqual([])
    const [asked, before] = [boxesOn(FIRE_SERVICE, out), boxesOn(FIRE_SERVICE, {})]
    expect(before.filter((id) => !asked.includes(id))).toEqual(['visitCovers', 'generalCondition', 'overall', 'falseAlarms', 'falseAlarmRate'])
    for (const id of ['workDone', 'systemOperational', 'defectsReported', 'logEntered']) expect(asked, id).toContain(id)
    const p = bare()
    const c = newCertificate('fire-service', p, S)
    Object.assign(c.data, out, { visitDate: '2026-06-01', systemOperational: 'Yes' })
    expect(checkCertificate(FIRE_SERVICE, c, p).filter((x) => x.level === 'error' && /covers|overall/i.test(x.text))).toEqual([])
    expect(frontOf(c, p).result?.label).toBe('FULLY OPERATIONAL')
  })

  it('are the boxes that go with an answer', () => {
    const shown = (f: FormDef, id: string, data: Record<string, unknown>) => boxesOn(f, data).includes(id)
    expect([shown(FIRE_DESIGN, 'premisesOther', { premisesType: 'Offices' }), shown(FIRE_DESIGN, 'premisesOther', { premisesType: 'Other' })]).toEqual([false, true])
    // everywhere is protected in an L1 or a P1, and an M has no detectors
    for (const [is, want] of [['L1', false], ['M', false], ['P1', false], ['L2', true], ['L5; M', true], ['L1; P2', true], ['L2/P2', true], ['L1/P1', false]] as const) expect(shown(FIRE_DESIGN, 'areasProtected', { fireCategory: is }), is).toBe(want)
    expect([shown(FIRE_DESIGN, 'soakWeeks', {}), shown(FIRE_DESIGN, 'soakWeeks', { soakTest: 'Recommended' })]).toEqual([false, true])
    // nothing left to do, and nothing left out, may be said either way
    for (const [is, want] of [['None', false], ['N/A', false], ['A door holder', true]] as const) expect(shown(FIRE_COMMISSION, 'outstandingBy', { outstanding: is }), is).toBe(want)
    for (const [is, want] of [['None', false], ['N/A', false], ['Lift motor room locked', true]] as const) expect(shown(FIRE_SERVICE, 'agreedWith', { operationalLimitations: is }), is).toBe(want)
  })
})

describe('when the next service is due', () => {
  const NEXT = ['nextInterval', 'nextVisit']
  /** What is asked of the next one. A box with something in it stays, whatever it waits for. */
  const asked = (data: Record<string, unknown>) => partsOn(FIRE_SERVICE, data).flatMap((s) => (s.kind === 'fields' ? askedFor(s.fields, data) : [])).map((x) => x.id).filter((id) => NEXT.includes(id))
  /** One gone through the quick way, a box at a time. */
  const went = (p: Project, ...boxes: Record<string, unknown>[]) => {
    const c = newCertificate('fire-service', p, S)
    putUsual(FIRE_SERVICE, c)
    for (const to of boxes) {
      const was = { ...c.data }
      Object.assign(c.data, to)
      putUsual(FIRE_SERVICE, c)
      keepInStep(FIRE_SERVICE, was, c.data)
    }
    return c
  }

  it('is asked once it is said that this visit goes through something', () => {
    expect(asked({})).toEqual([])
    expect(asked({ visitType: 'Special / call-out' })).toEqual([])
    for (const covers of [PERIODIC, YEARLY, TAKEOVER, `${QUARTERLY}; ${PERIODIC}`]) expect(asked({ visitCovers: covers }), covers).toEqual(NEXT)
    // six months is not said for the batteries alone, which are looked at every three
    expect(asked({ visitCovers: QUARTERLY })).toEqual(['nextVisit'])
    // and what somebody has put there is never lost from it
    expect(asked({ visitType: 'Special / call-out', nextInterval: '6 months', nextVisit: '2026-12-01' })).toEqual(NEXT)
  })

  it('is not put off by a call-out, or by a look at the batteries, without anybody saying so', () => {
    const p = bare()
    const six = { ...went(p, { visitDate: '2026-01-10' }, { visitType: 'Six-monthly' }, { overall: 'SATISFACTORY' }), status: 'issued' as const, issued: '2026-01-10' }
    expect(six.data).toMatchObject({ visitCovers: PERIODIC, nextInterval: '6 months', nextVisit: '2026-07-10' })
    p.certificates.push(six)
    const out = { ...went(p, { visitDate: '2026-05-20' }, { visitType: 'Special / call-out' }, { workDone: 'Detector changed' }), status: 'issued' as const, issued: '2026-05-20' }
    p.certificates.push(out)
    for (const id of NEXT) expect(out.data[id], id).toBeUndefined()
    expect([stillDue(p, six), stillDue(p, out)]).toEqual(['2026-07-10', undefined])
    expect(frontOf(out, p).facts.map(([k]) => k)).not.toContain('Next service by')
    for (const id of NEXT) expect(went(p, { visitDate: '2026-04-10' }, { visitType: 'Quarterly' }, { workDone: 'Cells topped up' }).data[id], id).toBeUndefined()
  })
})

describe('what a service comes to', () => {
  const says = (data: Record<string, unknown>) => FIRE_SERVICE.assess!({ visitCovers: PERIODIC, ...data })
  const line = (no: string, v: string) => ({ [chkKey('inspected', no)]: v })
  const seen = (...codes: string[]) => ({ obs: codes.map((code, i) => ({ id: `o${i}`, code, text: 'Something', where: '' })) })
  /** Every line of a periodic visit. */
  const every = ['inspected', 'tested', 'repairs'].flatMap((id) => lines(FIRE_SERVICE, id).map((x) => chkKey(id, x.no)))

  it('is not satisfactory with one C1 or C2, whatever else there is', () => {
    expect(says({ ...line('1.1', '✓'), ...seen('C2', 'C3') })).toMatchObject({ level: 'bad', label: 'UNSATISFACTORY' })
    expect(says({ visitType: 'Special / call-out', ...seen('C1') }).level).toBe('bad')
  })

  it('is satisfactory with nothing coded, or an improvement, and is left to be decided with an FI', () => {
    expect(says(line('1.1', '✓'))).toEqual({ level: 'ok', label: 'SATISFACTORY', text: 'Nothing is coded C1 or C2. 43 lines have no outcome yet.' })
    expect(says(Object.fromEntries(every.map((k) => [k, '✓']))).text).toBe('Nothing is coded C1 or C2.')
    expect(says({ visitCovers: QUARTERLY, ...Object.fromEntries(['6.1', '6.2', '6.3'].map((no) => [chkKey('batteries', no), '✓'])) }).text).toBe('Nothing is coded C1 or C2. Only the batteries are looked at on this visit.')
    expect(says({ ...line('1.10', '✗'), ...seen('C3') })).toMatchObject({ level: 'ok', label: 'SATISFACTORY' })
    expect(says({ ...line('1.1', '✓'), ...seen('FI') }).level).toBe('warn')
  })

  it('is not said while there is something still to say', () => {
    expect(says({})).toMatchObject({ level: 'none', label: 'Not inspected yet' })
    // what is N/A to begin with is not something that was looked at
    const ready = fillUsual(FIRE_SERVICE, { data: { visitCovers: PERIODIC } }).data
    expect(Object.values(ready).filter((v) => v === 'N/A')).toHaveLength(5)
    expect(says(ready)).toMatchObject({ level: 'none', label: 'Not inspected yet' })
    expect(says(line('1.10', '✗'))).toMatchObject({ level: 'none', label: 'Not coded yet' })
    expect(says({ ...line('1.1', '✓'), systemOperational: 'No' })).toMatchObject({ level: 'none', label: 'Not left fully operational' })
    expect(says({ visitType: 'Special / call-out', visitCovers: '', systemOperational: 'Yes' })).toMatchObject({ level: 'none', label: 'No overall assessment on a call-out' })
    // a cross on a list that this visit does not cover is not one of its findings
    expect(says({ ...line('1.1', '✓'), [chkKey('batteries', '6.1')]: '✗' }).level).toBe('ok')
  })
})

describe('starting one from the job', () => {
  it('says on every one of them which panel it is, where that is, and how many devices there are', () => {
    const p = office()
    addAsset(p, at(p, 6), 'Fire alarm panel', 'fire', { kind: 'fire-panel', pointId: 'fire-panel1', make: 'Kestrel', model: 'Nova' })
    for (const f of OURS) {
      const c = newCertificate(f.id, p, S)
      expect(c.data, f.id).toMatchObject({ panel: 'Kestrel Nova', devices: '3 / 1 / 1' })
      expect(c.data.panelLocation, f.id).toBeTruthy()
      // and nothing that anybody would have had to look at, test or decide
      expect(Object.keys(c.data).filter((k) => /^(chk|ask|rem|obs)\b/.test(k)), f.id).toEqual([])
      for (const id of ['fireCategory', 'overall', 'systemOperational', 'variations', 'extent', 'visitDate', 'visitCovers']) expect(c.data[id], `${f.id} ${id}`).toBeUndefined()
      expect(checkCertificate(f, c, p).filter((x) => x.level === 'error').length, f.id).toBeLessThanOrEqual(4)
    }
  })

  it('asks which panel it is for where there are two', () => {
    const p = bare()
    addAsset(p, at(p, 1), 'Panel, front', 'fire', { kind: 'fire-panel', make: 'Kestrel' })
    const back = addAsset(p, at(p, 4), 'Panel, back', 'fire', { kind: 'fire-panel', make: 'Harrow' })
    for (const f of OURS) {
      expect(asksFirst(p, f.id), f.id).toBe(true)
      expect(newCertificate(f.id, p, S, { of: back.id }).data, f.id).toMatchObject({ panel: 'Harrow', of: back.id })
    }
  })

  it('lists the devices that are drawn, the panel first, each by what it is and where', () => {
    const p = office()
    addAsset(p, at(p, 1), 'Smoke detector, hall', 'fire', { kind: 'alarm', pointId: 'smoke1', make: 'Brightway', model: 'S10' })
    const got = rows(newCertificate('fire-devices', p, S).data, 'devices')
    expect(got.map((r) => [r.type, r.zone])).toEqual([['Fire alarm panel', ''], ['Smoke detector', '2'], ['Heat detector', '2'], ['Carbon monoxide detector', ''], ['Manual call point', ''], ['Sounder / beacon', '']])
    expect(got.every((r) => r.location)).toBe(true)
    // one goes by its number on the register, and any other by its place on the list
    const tag = p.assets[0].tag
    expect(got.map((r) => r.no)).toEqual(['1', tag, '3', '4', '5', '6'])
    // but never two of them by the same number
    p.assets[0].tag = '4'
    expect(rows(newCertificate('fire-devices', p, S).data, 'devices').map((r) => r.no)).toEqual(['1', '4', '3', '5', '6', '7'])
    expect([got[1].comments, got[5].comments]).toEqual(['Brightway S10', 'Red'])
    for (const r of got) expect(DEVICE_TYPES).toContain(r.type)
    expect(Object.keys(got[0]).filter((k) => k !== 'rid').sort()).toEqual(table(FIRE_DEVICES, 'devices')!.columns.map((c) => c.id).sort())
    expect(frontOf({ ...newCertificate('fire-devices', p, S) }, p).facts.map(([k, v]) => `${k}: ${v}`)).toContain('Devices: 6')
  })

  it('leaves each device the number it has on the list when another is drawn, and gives that one a number of its own', () => {
    const p = office()
    const panel = p.points.pop()!
    const c = newCertificate('fire-devices', p, S)
    p.certificates.push(c)
    // the panel goes first on a new list, and what is typed by hand is known by what it is and where
    p.points.push(panel)
    rows(c.data, 'devices').forEach((r, i) => i === 1 && delete r.rid)
    const plan = planPull(FIRE_DEVICES, c, p, S)
    expect(plan.diffs.filter((d) => d.at.kind === 'line')).toEqual([])
    expect(plan.tables.map((t) => t.rows.map((r) => [r.no, r.type]))).toEqual([[['6', 'Fire alarm panel']]])
    expect(rows(newCertificate('fire-devices', p, S).data, 'devices').map((r) => r.no)).toEqual(['1', '2', '3', '4', '5', '6'])
  })

  it('lists the ones that are only on the register too, and leaves what one is to be said where its name does not', () => {
    const p = bare()
    for (const name of ['Smoke detector', 'Heat detector', 'Multi-sensor detector', 'Detector']) addAsset(p, at(p), name, 'fire', { kind: 'alarm' })
    addAsset(p, at(p), 'Fire alarm panel', 'fire', { kind: 'fire-panel' })
    addAsset(p, at(p), 'CO2 extinguisher', 'fire')
    const got = rows(newCertificate('fire-devices', p, S).data, 'devices')
    expect(got.map((r) => r.type)).toEqual(['Fire alarm panel', 'Smoke detector', 'Heat detector', 'Multi-sensor detector', ''])
    expect(got.map((r) => r.no)).toEqual(got.map((r) => p.assets.find((a) => a.id === r.rid)!.tag))
  })
})

describe('the next one from the last', () => {
  const keep = { details: true, schedule: true, results: false, obs: false }
  const said = { fireCategory: 'L2; P2', zones: '4', panel: 'Kestrel Nova', extent: 'The whole building', related: 'Drawings FA-01 to FA-04', variations: 'No call point at the plant room door, as agreed' }

  it('has what the system is and the papers that go with it, and not what the last one varied', () => {
    const p = bare()
    for (const [from, to] of [[FIRE_DESIGN, FIRE_INSTALL], [FIRE_INSTALL, FIRE_COMMISSION], [FIRE_COMMISSION, FIRE_ACCEPT], [FIRE_COMMISSION, FIRE_SERVICE], [FIRE_SERVICE, FIRE_SERVICE], [FIRE_SERVICE, FIRE_MODIFY]]) {
      const c = newCertificate(from.id, p, S)
      Object.assign(c.data, said, { workDone: 'Serviced', visitCovers: PERIODIC, overall: 'SATISFACTORY', systemOperational: 'Yes', [chkKey('inspected', '1.1')]: '✓', [chkKey('checks', '1')]: '✓' })
      const next = copyCert({ ...c, status: 'issued', issued: '2026-01-05' }, to, keep, p, S)
      const { variations, ...rest } = said
      expect(next.data, `${from.id} to ${to.id}`).toMatchObject(rest)
      expect(variations).not.toBe(next.data.variations)
      for (const id of ['workDone', 'visitCovers', 'overall', 'systemOperational', chkKey('inspected', '1.1'), chkKey('checks', '1')]) expect(next.data[id], `${to.id} ${id}`).toBeUndefined()
    }
  })

  it('has the whole list of devices, as those are still there', () => {
    const p = bare()
    const c = newCertificate('fire-devices', p, S)
    const devices = [{ no: '1', zone: '1', type: 'Fire alarm panel', location: 'Lobby', comments: 'Kestrel Nova' }, { no: '2', zone: '1', type: 'Smoke detector', location: 'Hall', comments: '' }]
    c.data[tblKey('devices')] = devices
    expect(rows(copyCert({ ...c, status: 'issued', issued: '2026-01-05' }, FIRE_DEVICES, keep, p, S).data, 'devices')).toEqual(devices)
  })

  it('and a template has none of what is about one system', () => {
    const t = templateData(FIRE_SERVICE, { ...said, falseAlarms: '3', falseAlarmRate: '4.7', defectsReported: 'Yes', logEntered: 'Yes', systemOperational: 'Yes', overall: 'SATISFACTORY', generalCondition: 'Good' }, ALL_PARTS)
    for (const id of ['related', 'variations', 'falseAlarms', 'falseAlarmRate', 'defectsReported', 'logEntered', 'systemOperational', 'overall']) expect(t[id], id).toBeUndefined()
    expect(t).toMatchObject({ fireCategory: 'L2; P2' })
  })
})
