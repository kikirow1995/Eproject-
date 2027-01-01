import { describe, expect, it } from 'vitest'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { defaultSupply, newProject } from '../model/ops'
import { say, SUPPLY_BOXES } from '../model/supply'
import type { Certificate, Circuit, Project, Settings } from '../model/types'
import { autofill, circuitValues, commonValues, fieldIds, newCertificate } from './autofill'
import { boardSchedule, circuitRow, irText, locationOf, minorWorksValues } from './gives'
import { mayBeAbsent } from './absent'
import { checkCertificate, quickFixes } from './check'
import { addedSince, certBuilding, coverSummary, movedOn, uncertified } from './covers'
import { BEFORE } from './before'
import { FORM, formOf, FORMS } from './forms'
import { FORM_NAME, LAID } from './names'
import { buildPdf } from './pdf'
import { shortList } from './schedules'
import { SECOND } from './second'
import { planPull } from './merge'
import { amendCert, certPhotos, changesIn, copyCert, draftsForCopy, dropCert, issueCert, issuer, keepIssued } from './life'
import { certNo, duplicateNumbers, nextNumber } from './numbering'
import { followedBy, stillDue, toNotify, unsettled } from './register'
import { askedFor, boards, boxValue, chkKey, codeFor, numbered, observations, rows, sigKey, type FormDef, type ObsRow } from './schema'
import { USUAL, usualRows } from './usual'

const settings = (): Settings => ({
  company: { name: '', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' },
  engineers: [],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
})

/** The example house with no certificates and a supply nobody has touched. */
function job(): Project {
  const p = buildDemo()
  p.certificates = []
  p.supply = defaultSupply()
  return p
}
/** The same job as a new object, so that nothing worked out for it before a change is used after it. */
const again = (p: Project): Project => ({ ...p })

const cert = (number: string, more: Partial<Certificate> = {}): Certificate => ({ id: `${number}-${Math.random()}`, formId: 'eic', number, status: 'draft', created: '', updated: '', data: {}, ...more })

describe('certificate numbers', () => {
  it('gives the next number after anything the job or the device has used', () => {
    expect(nextNumber('EIC', [], 1).number).toBe('EIC-0001')
    expect(nextNumber('EIC', [cert('EIC-0007'), cert('EICR-0012')], 3)).toEqual({ number: 'EIC-0008', n: 8 })
    expect(nextNumber('EIC', [cert('EIC-0002')], 9).number).toBe('EIC-0009')
  })

  it('flags a number shared by two certificates, but not by a certificate and its amendment', () => {
    const a = cert('EIC-0004', { id: 'a' })
    const rev = cert('EIC-0004', { id: 'b', rev: 1, replaces: 'a' })
    expect(duplicateNumbers([a, rev]).size).toBe(0)
    expect(certNo(rev)).toBe('EIC-0004 Rev A')
    expect([...duplicateNumbers([a, rev, cert('eic-0004', { id: 'c' })])]).toEqual(['EIC-0004'])
  })
})

describe('what a certificate covers', () => {
  it('finds circuits added since the last issued certificate and puts only those on a new one', () => {
    const p = job()
    const s = settings()
    expect(uncertified(p)).toHaveLength(p.circuits.length)
    const first = newCertificate('eic', p, s)
    p.certificates.unshift(first)
    issueCert(p, first.id, s, FORM.eic, [], '2026-01-10')
    expect(uncertified(p)).toEqual([])
    expect(addedSince(p)).toBeUndefined()

    const extra: Circuit = { ...p.circuits[0], id: 'added1', way: 99, name: 'Garage sockets', test: {} }
    const q: Project = { ...p, circuits: [...p.circuits, extra] }
    expect(uncertified(q).map((c) => c.id)).toEqual(['added1'])
    expect(addedSince(q)?.since.id).toBe(first.id)

    const next = newCertificate('eic', q, s, { scope: ['added1'] })
    expect(next.number).toBe(`${FORM.eic.prefix}-0002`)
    expect(next.covers).toEqual(['added1'])
    const scheds = boards(next.data)
    expect(scheds).toHaveLength(1)
    expect(scheds[0].circuits.map((r) => r.cid)).toEqual(['added1'])
    expect(next.data.workType).toBe('Addition to an existing installation')
    expect(String(next.data.extent)).toContain('Garage sockets')
  })
})

describe('the check before issue', () => {
  it('stops a certificate with no number, or a number already in use', () => {
    const p = job()
    const s = settings()
    const a = newCertificate('eic', p, s)
    p.certificates.unshift(a)
    expect(checkCertificate(FORM.eic, { ...a, number: ' ' }, p).some((r) => r.level === 'error' && r.field === 'number')).toBe(true)
    const b: Certificate = { ...newCertificate('eic', p, s), number: a.number }
    p.certificates.unshift(b)
    expect(checkCertificate(FORM.eic, b, p).some((r) => r.level === 'error' && r.field === 'number' && r.text.includes('already used'))).toBe(true)
  })

  it('lists supply data nobody has confirmed, with what the project holds as a one-tap remedy', () => {
    const p = job()
    const s = settings()
    const c = newCertificate('eic', p, s)
    expect(c.data.ze).toBeUndefined()
    expect(c.data.earthing).toBeUndefined()
    const row = checkCertificate(FORM.eic, c, p).find((r) => r.field === 'ze')
    expect(row?.level).toBe('warn')
    expect(row?.fix?.values).toEqual({ ze: '0.35' })

    // one box put in says nothing about the others
    const q = job()
    q.supply.ze = 0.28
    let filled = autofill(FORM.eic, again(q), s)
    expect(filled.ze).toBe('0.28')
    expect(filled.earthing).toBeUndefined()
    expect(filled.supplyRating).toBeUndefined()
    say(q.supply, ...SUPPLY_BOXES)
    filled = autofill(FORM.eic, again(q), s)
    expect(filled.earthing).toBe(q.supply.earthing)
    expect(filled.supplyRating).toBe('100')
    expect(filled.ipf).toBe('1.6')
  })

  it('leaves out the main switch and surge protection a new board starts with, until somebody has said that they are there', () => {
    const p = job()
    const cu = p.boards[0]
    cu.said = false
    const s = settings()
    let filled = autofill(FORM.eic, again(p), s)
    expect(filled.mainRating).toBeUndefined()
    expect(filled.mainBs).toBeUndefined()
    expect(filled.mainLocation).toBeTruthy()
    expect(boardSchedule(p, cu).f.spdType).toBe('')
    cu.said = true
    cu.spdOk = true
    filled = autofill(FORM.eic, again(p), s)
    expect(filled.mainRating).toBe('100')
    expect(boardSchedule(p, cu).f).toMatchObject({ spdType: 'T2', spdStatus: 'Operational' })
  })

  it('carries how Ze was come by, the electrode and what was checked on site', () => {
    const p = job()
    p.supply.earthing = 'TT'
    p.supply.electrodeType = 'Rod'
    p.supply.electrodeWhere = 'Front garden'
    p.supply.electrodeRa = 84
    p.supply.how = 'Measurement'
    p.supply.bondChecked = true
    say(p.supply, 'ze')
    const filled = autofill(FORM.eic, again(p), settings())
    expect(filled).toMatchObject({ zeHow: 'Measurement', electrodeLocation: 'Front garden', bondVerified: 'Yes' })
    expect(filled.earthVerified).toBeUndefined()
  })

  it('checks the EICR verdict against the codes', () => {
    const p = job()
    const c = newCertificate('eicr', p, settings())
    c.data.obs = [{ code: 'C2', text: 'Exposed live parts accessible to touch', where: 'Hall', item: '' }]
    c.data.overall = 'SATISFACTORY'
    expect(checkCertificate(FORM.eicr, c, p).some((r) => r.level === 'error' && r.field === 'overall')).toBe(true)
    c.data.overall = 'UNSATISFACTORY'
    expect(checkCertificate(FORM.eicr, c, p).some((r) => r.field === 'overall')).toBe(false)
  })

  it('lists schedule gaps circuit by circuit and unsigned declarations, errors first', () => {
    const p = job()
    for (const c of p.circuits) c.test = {}
    const c = newCertificate('eic', again(p), settings())
    const rows = checkCertificate(FORM.eic, c, p)
    expect(rows.some((r) => r.level === 'warn' && /^b\d+:r\d+:/.test(r.field ?? ''))).toBe(true)
    expect(rows.some((r) => r.level === 'error' && (r.field ?? '').startsWith('sig:'))).toBe(true)
    expect(rows.findIndex((r) => r.level === 'warn')).toBeGreaterThan(rows.map((r) => r.level).lastIndexOf('error'))
  })
})

describe('filling from the project', () => {
  it('writes insulation resistance so that a fail never reads as a pass (finding 7)', () => {
    expect(irText(0.96)).toBe('0.96')
    expect(irText(1)).toBe('1')
    expect(irText(12.34)).toBe('12.3')
    expect(irText(150.4)).toBe('150')
    expect(irText(999)).toBe('>999')
    expect(irText(2000)).toBe('>999')
    expect(irText(undefined)).toBe('')
  })

  it('prints ring and RCD readings only where they belong (finding 8)', () => {
    const p = job()
    const base = p.circuits[0]
    const board = p.boards.find((b) => b.id === base.boardId)!
    board.mainType = 'switch'
    const radial: Circuit = { ...base, id: 'r8', way: 98, kind: 'ev', rcd: false, afdd: false, test: { r1: 0.5, rn: 0.5, r2: 0.8, rcdMs: 20, rcdButton: true, irLL: 0.96, irLE: 1200 } }
    const ring: Circuit = { ...base, id: 'g8', way: 97, kind: 'ring', rcd: true, test: { r1: 0.5, rn: 0.5, r2: 0.8, rcdMs: 20 } }
    const q: Project = { ...p, circuits: [...p.circuits, radial, ring] }
    const a = circuitRow(q, radial)
    expect([a.r1, a.rn, a.r2, a.rcdMs, a.rcdBtn, a.rcdIdn]).toEqual(['N/A', 'N/A', 'N/A', 'N/A', 'N/A', 'N/A'])
    expect([a.irLL, a.irLE]).toEqual(['0.96', '>999'])
    const b = circuitRow(q, ring)
    expect([b.r1, b.rn, b.r2, b.rcdMs]).toEqual(['0.5', '0.5', '0.8', '20'])
  })

  it('gives a three-phase supply its nominal 400 V (finding 10)', () => {
    const p = job()
    p.supply.phases = 3
    const v = commonValues(again(p), settings())
    expect(v.u).toBe('400')
    expect(v.u0).toBe('230')
  })

  it('takes a Minor Works Ze only from a reading or an entered figure, and gives each form only its own boxes (finding 1)', () => {
    const p = job()
    for (const b of p.boards) b.zdb = undefined
    const c = p.circuits.find((x) => p.boards.find((b) => b.id === x.boardId)?.fedBy === 'origin')!
    expect(minorWorksValues(again(p), c.id).ze).toBe('')
    p.supply.ze = 0.28
    expect(minorWorksValues(again(p), c.id).ze).toBe('0.28')
    const ids = fieldIds(FORM.ev)
    expect(Object.keys(circuitValues(FORM.ev, p, c.id)).every((k) => ids.has(k))).toBe(true)
  })
})

describe('the life of a certificate', () => {
  it('keeps the company as it was at issue, and amends as a new revision with the same number', () => {
    const p = job()
    const s = settings()
    s.company.name = 'Company A'
    const c = newCertificate('eic', p, s)
    p.certificates.unshift(c)
    issueCert(p, c.id, s, FORM.eic, ['Not signed on screen'], '2026-01-10')
    expect([c.status, c.issued, c.firstIssued]).toEqual(['issued', '2026-01-10', '2026-01-10'])
    const later = settings()
    later.company.name = 'Company B'
    expect(issuer(c, p, later).name).toBe('Company A')

    c.sent = { at: '2026-01-11', to: 'Pat Lowe' }
    const rev = amendCert(p, c.id)!
    expect([rev.sent, c.sent?.to]).toEqual([undefined, 'Pat Lowe'])
    expect(rev.status).toBe('draft')
    expect(certNo(rev)).toBe(`${c.number} Rev A`)
    expect(rev.replaces).toBe(c.id)
    expect(duplicateNumbers(p.certificates).size).toBe(0)
    issueCert(p, rev.id, later, FORM.eic, [], '2026-02-01')
    expect(c.replacedBy).toBe(rev.id)
    expect([rev.issued, rev.firstIssued]).toEqual(['2026-02-01', '2026-01-10'])
    expect(issuer(rev, p, s).name).toBe('Company B')
  })

  it('copies without signatures, dates, results or the issued state', () => {
    const p = job()
    const s = settings()
    const src = newCertificate('eic', p, s)
    const role = FORM.eic.sections.flatMap((x) => (x.kind === 'signatures' ? x.roles : []))[0].id
    src.data[sigKey(role, 'name')] = 'A N OTHER'
    src.data[sigKey(role, 'signature')] = 'data:image/png;base64,AAAA'
    src.data[sigKey(role, 'date')] = '2026-01-10'
    p.certificates.unshift(src)
    issueCert(p, src.id, s, FORM.eic, [], '2026-01-10')
    const copy = copyCert(src, FORM.eic, { details: true, schedule: true, results: false, obs: false }, p, s)
    expect(copy.status).toBe('draft')
    expect(copy.issued).toBeUndefined()
    expect(copy.number).not.toBe(src.number)
    expect(copy.data[sigKey(role, 'name')]).toBe('A N OTHER')
    expect(Object.keys(copy.data).some((k) => k.endsWith(':signature') || k.endsWith(':date'))).toBe(false)
    expect(boards(copy.data).length).toBe(boards(src.data).length)
    expect(boards(copy.data).every((b) => b.circuits.every((r) => !r.zs && !r.r1r2 && !r.irLE))).toBe(true)
  })

  it('gives a duplicated job its drafts under new numbers and none of the issued certificates', () => {
    const out = draftsForCopy([cert('EIC-0003', { status: 'issued' }), cert('EICR-0002', { data: { 'sig:inspector:signature': 'x', 'sig:inspector:date': '2026-01-10', clientName: 'kept' } })], 5)
    expect(out.seq).toBe(6)
    expect(out.certs.map((c) => [c.number, c.status])).toEqual([['EICR-0005', 'draft']])
    expect(out.certs[0].data).toEqual({ clientName: 'kept' })
  })
})

const texts = (form: string, c: Certificate, p: Project) => checkCertificate(FORM[form], c, p).map((r) => `${r.level}: ${r.text}`)

describe('bugs found in the review of certificates', () => {
  const S = settings()

  it('6: a Zs over the limit stops the certificate, one near it is spoken of, and a time-delayed RCD has 500 ms', () => {
    const p = job()
    const c = newCertificate('eic', p, S)
    const b = boards(c.data)[0]
    const at = b.circuits.findIndex((r) => r.rcdIdn === 'N/A' || r.rcdIdn === '30')
    const r = b.circuits[at]
    const say = (zs: string, idn = 'N/A') => {
      Object.assign(r, { zs, maxZs: '1.37', rcdIdn: idn })
      return texts('eic', c, p).filter((t) => t.includes(`circuit ${r.no} `) && t.includes('Zs '))
    }
    expect(say('1.05')).toEqual([])
    expect(say('1.25')[0]).toMatch(/^warn: .*above the 1\.1 Ω/)
    expect(say('1.5')[0]).toMatch(/^error: .*above the maximum/)
    // with a 30 mA RCD the circuit still disconnects: said, but not stopped
    expect(say('1.5', '30')[0]).toMatch(/^warn: .*relies on its 30 mA RCD/)

    const board = p.boards.find((x) => x.id === b.id)!
    const own = p.circuits.find((x) => x.id === r.cid)!
    Object.assign(own, { rcd: false })
    Object.assign(board, { mainType: 'rcd', mainIdn: 100, mainDelay: 60 })
    Object.assign(r, { rcdIdn: '100', rcdMs: '380' })
    const slow = () => texts('eic', c, p).filter((t) => t.startsWith('error') && t.includes('RCD time'))
    expect(slow()).toEqual([])
    r.rcdMs = '520'
    expect(slow()[0]).toContain('above 500 ms')
    Object.assign(own, { rcd: true })
    r.rcdMs = '380'
    expect(slow()[0]).toContain('above 300 ms')
  })

  it('4 and 8: warns of N/A against what a circuit has, and of a coded observation with no item', () => {
    const p = job()
    const c = newCertificate('eicr', p, S)
    const row = boards(c.data)[0].circuits.find((r) => p.circuits.find((x) => x.id === r.cid)?.rcd)!
    row.rcdMs = 'N/A'
    expect(texts('eicr', c, p).some((t) => t.includes('the RCD test is marked N/A, but the circuit has an RCD'))).toBe(true)
    // written down as not applicable on purpose, in the project
    p.circuits.find((x) => x.id === row.cid)!.test.marks = { rcdMs: 'N/A' }
    expect(texts('eicr', c, p).some((t) => t.includes('the RCD test is marked N/A'))).toBe(false)

    c.data.obs = [{ code: 'C2', text: 'Damaged socket', where: 'Hall', item: '' }] satisfies ObsRow[]
    expect(texts('eicr', c, p).some((t) => t.includes('not say which item'))).toBe(true)
  })

  it('8: an item takes the most serious code against it, and observations are numbered as they are printed', () => {
    const list: ObsRow[] = [
      { code: 'C3', text: 'a', where: '', item: '5.12' },
      { code: 'C2', text: 'b', where: '', item: '5.12' },
      { code: 'FI', text: 'c', where: '', item: '4.3' },
    ]
    expect(codeFor(list, '5.12')).toBe('C2')
    expect(codeFor(list, '9.9')).toBe('')
    expect(numbered(list).map((x) => [x.n, x.o.text])).toEqual([
      [1, 'b'],
      [2, 'a'],
      [3, 'c'],
    ])
  })

  it('7: stepping back does not call an issued certificate back in', () => {
    const p = job()
    p.certificates = [newCertificate('eic', p, S)]
    const before = structuredClone(p)
    issueCert(p, p.certificates[0].id, S, FORM.eic, [], '2026-01-10')
    const back = keepIssued(p, before, true)
    expect([back.certificates[0].status, back.certificates[0].issued]).toEqual(['issued', '2026-01-10'])
    expect(back.circuits).toBe(before.circuits)
    // one that was not there yet is put back; an amendment that stays keeps its mark on the one it replaced
    expect(keepIssued(p, { ...before, certificates: [] }, true).certificates).toHaveLength(1)
    expect(keepIssued(p, { ...before, certificates: [] }, false).certificates).toHaveLength(0)
    const first = p.certificates[0].id
    const open = structuredClone(p)
    const rev = amendCert(p, first)!
    issueCert(p, rev.id, S, FORM.eic, [], '2026-02-01')
    const again2 = keepIssued(p, open, true)
    expect(again2.certificates.find((c) => c.id === first)?.replacedBy).toBe(rev.id)
    // nothing to keep: the very same project, so that nothing is said about it
    expect(keepIssued(before, open, true)).toBe(open)
  })

  it('10: the app’s own instructions are kept apart from what is printed', () => {
    for (const f of FORMS) for (const x of f.sections) expect(`${f.id} ${x.id}: ${x.note ?? ''}`).not.toMatch(/pull|project|tap |press|sign all/i)
  })

  it('11: the EICR has its parts in the order of the model form, and one that went out with a letter to each keeps them', () => {
    const then = formOf({ ...newCertificate('eicr', job(), S), status: 'issued', laid: 3 })!
    const letters = (f: FormDef) => f.sections.flatMap((x) => /^([A-Z])\. /.exec(x.title)?.[1] ?? []).join('')
    expect([letters(FORM.eicr), letters(then)]).toEqual(['', 'ABCDEFGHIJK'])
    expect(then.sections.map((x) => x.title.replace(/^[A-K]\. /, ''))).toEqual(FORM.eicr.sections.map((x) => x.title))
  })

  it('3: the number of schedules is counted, not kept', () => {
    const p = job()
    const c = newCertificate('eic', p, S)
    const f = FORM.eic.sections.flatMap((x) => (x.kind === 'fields' ? x.fields : [])).find((x) => x.id === 'schedTests')!
    expect(boxValue(f, c.data, false)).toBe(String(boards(c.data).length))
    c.data.boards = boards(c.data).slice(0, 1)
    expect(boxValue(f, c.data, false)).toBe('1')
    // an issued one says what it said
    expect(boxValue(f, { ...c.data, schedTests: '4' }, true)).toBe('4')
  })

  it('12: a later inspection of the same circuits ends the earlier date, and a monthly test does not end an annual one', () => {
    const p = job()
    const old = newCertificate('eicr', p, S)
    p.certificates = [old]
    old.data.nextInspectionDate = '2026-01-01'
    issueCert(p, old.id, S, FORM.eicr, [], '2021-01-01')
    expect(stillDue(p, old)).toBe('2026-01-01')
    const part = newCertificate('eic', p, S, { scope: [p.circuits[0].id] })
    p.certificates.unshift(part)
    issueCert(p, part.id, S, FORM.eic, [], '2025-06-01')
    expect(followedBy(p, old)).toBeUndefined()
    const now = newCertificate('eicr', p, S)
    p.certificates.unshift(now)
    issueCert(p, now.id, S, FORM.eicr, [], '2026-01-05')
    expect(followedBy(p, old)?.id).toBe(now.id)
    expect(stillDue(p, old)).toBeUndefined()

    const el = (type: string, day: string) => {
      const c = newCertificate('el-periodic', p, S)
      c.data.testType = type
      p.certificates.unshift(c)
      issueCert(p, c.id, S, FORM['el-periodic'], [], day)
      return c
    }
    const types = FORM['el-periodic'].sections.flatMap((x) => (x.kind === 'fields' ? x.fields : [])).find((x) => x.id === 'testType')!.options!
    const annual = el(types.find((t) => /annual/i.test(t))!, '2025-01-01')
    const monthly = el(types.find((t) => /month/i.test(t))!, '2025-02-01')
    const next = el(types.find((t) => /month/i.test(t))!, '2025-03-01')
    expect(followedBy(p, annual)).toBeUndefined()
    expect(followedBy(p, monthly)?.id).toBe(next.id)
  })

  it('the report is the later of two that go out on one day, whichever was made out first', () => {
    const p = job()
    const [work, report] = [newCertificate('eic', p, S), newCertificate('eicr', p, S)]
    p.certificates = [work, report]
    work.data.nextInterval = '10 years'
    report.data.nextInterval = '5 years'
    for (const c of [report, work]) issueCert(p, c.id, S, FORM[c.formId], [], '2026-01-05')
    expect([followedBy(p, work)?.id, followedBy(p, report)?.id]).toEqual([report.id, undefined])
  })

  it('an old report that is put right after the next one has gone out is still the older of the two', () => {
    const p = job()
    for (const [day, next] of [['2021-01-01', '2026-01-01'], ['2026-01-05', '2031-01-05']]) {
      const c = newCertificate('eicr', p, S)
      c.data.nextInspectionDate = next
      p.certificates.unshift(c)
      issueCert(p, c.id, S, FORM.eicr, [], day)
    }
    const [now, old] = p.certificates
    const again = amendCert(p, old.id)!
    issueCert(p, again.id, S, FORM.eicr, [], '2026-06-10')
    const last = p.certificates.find((c) => c.id === again.id)!
    expect(last).toMatchObject({ status: 'issued', issued: '2026-06-10', firstIssued: '2021-01-01' })
    expect([followedBy(p, last)?.id, stillDue(p, last), followedBy(p, now)?.id, stillDue(p, now)]).toEqual([now.id, undefined, undefined, '2031-01-05'])
  })

  it('a report brought in from outside is on the whole of it, unless it says which circuits it is on', () => {
    const p = job()
    const old = newCertificate('eicr', p, S)
    p.certificates = [old]
    old.data.nextInspectionDate = '2026-01-01'
    issueCert(p, old.id, S, FORM.eicr, [], '2021-01-01')
    const paper = (more: Partial<Certificate>): Certificate => ({ ...cert('77', { formId: 'eicr', status: 'issued', issued: '2026-02-01', file: { id: 'pdf', name: 'report.pdf', pages: 6, size: 1, mark: 'm' } }), ...more })
    expect(followedBy({ ...p, certificates: [paper({}), old] }, old)?.number).toBe('77')
    expect(followedBy({ ...p, certificates: [paper({ covers: [p.circuits[0].id] }), old] }, old)).toBeUndefined()
    // a certificate for new work says nothing about the rest of it
    expect(followedBy({ ...p, certificates: [paper({ formId: 'eic' }), old] }, old)).toBeUndefined()
  })

  it('a new report says when the last one was, and an amendment does not take the one it stands in for to be that', () => {
    const p = job()
    expect(newCertificate('eicr', p, S).data).not.toHaveProperty('lastInspection')
    const old = newCertificate('eicr', p, S)
    p.certificates = [old]
    old.data.inspDateTo = '2021-03-02'
    issueCert(p, old.id, S, FORM.eicr, [], '2021-03-05')
    expect(newCertificate('eicr', p, S).data).toMatchObject({ lastInspection: '2021-03-02', recordsAvailable: 'Yes' })
    expect(copyCert(old, FORM.eicr, { details: true, schedule: true, results: false, obs: false }, p, S).data).toMatchObject({ lastInspection: '2021-03-02', recordsAvailable: 'Yes' })
    expect(newCertificate('eic', p, S).data).not.toHaveProperty('lastInspection')
    const now = amendCert(p, old.id)!
    expect(now.data.lastInspection).toBeUndefined()
    expect(planPull(FORM.eicr, now, p, S).fills.map((x) => x.label)).not.toContain('Date of last inspection')
  })

  it('13: adds up every board at the origin, looks past the meter, and confirms polarity only there', () => {
    const p = job()
    p.supply.polarityConfirmed = true
    p.supply.ze = 0.2
    const main = p.boards.find((b) => b.fedBy === 'origin')!
    main.mainRating = 80
    p.boards.unshift({ ...main, id: 'meter', name: 'Meter', kind: 'meter', mainRating: 60 })
    const one = commonValues(again(p), S)
    expect(one.mainRating).toBe('80')
    // a light load on each, so that the total is within what the supply can give
    const light = p.circuits.filter((c) => c.boardId === main.id && c.kind === 'lighting').map((c) => ({ ...c, ib: 6 }))
    const lit: Project = { ...p, circuits: light }
    const q: Project = { ...lit, boards: [...p.boards, { ...main, id: 'twin', name: 'Workshop' }], circuits: [...light, ...light.map((c) => ({ ...c, id: `t${c.id}`, boardId: 'twin' }))] }
    const alone = Number(commonValues(lit, S).maxDemand)
    expect(alone).toBeGreaterThan(0)
    expect(Number(commonValues(q, S).maxDemand)).toBeGreaterThan(alone)
    const sub = p.boards.find((b) => b.fedBy !== 'origin')!
    const list = boards(autofill(FORM.eic, again(p), S))
    expect(list.find((b) => b.id === main.id)?.f.polarity).toBe('Yes')
    expect(list.find((b) => b.id === sub.id)?.f.polarity).toBe('')
  })

  it('14: one for the whole installation stays so in a copy, and a circuit taken off by amendment is no longer certified', () => {
    const p = job()
    const c = newCertificate('eic', p, S)
    p.certificates = [c]
    issueCert(p, c.id, S, FORM.eic, [], '2021-01-10')
    expect(c.whole).toBe(true)
    expect(coverSummary(p, c)).toBe(`Whole installation (${p.circuits.length} circuits)`)
    expect(copyCert(c, FORM.eic, { details: true, schedule: true, results: false, obs: false }, p, S).covers).toBeUndefined()
    const rev = amendCert(p, c.id)!
    const gone = p.circuits[0].id
    rev.covers = p.circuits.slice(1).map((x) => x.id)
    rev.data.boards = boards(rev.data).map((b) => ({ ...b, circuits: b.circuits.filter((r) => r.cid !== gone) }))
    issueCert(p, rev.id, S, FORM.eic, [], '2021-02-10')
    expect(uncertified(p).map((x) => x.id)).toEqual([gone])
  })

  it('15: a PAT result only comes in while it is recent, and the totals are counted', () => {
    const p = job()
    const today = new Date().toISOString().slice(0, 10)
    const pat = (date: string) => [{ date, cls: 'I' as const, visual: true, earthOhm: 0.1, irMOhm: 200, result: 'pass' as const, by: '', note: '' }]
    const base = { ...p.assets[0], category: 'appliance' as const, make: '', model: '' }
    p.assets = [
      { ...base, id: 'old', name: 'Kettle', tag: 'A1', pat: pat('2019-05-01') },
      { ...base, id: 'new', name: 'Toaster', tag: 'A2', pat: pat(today) },
    ]
    const c = newCertificate('pat', p, S)
    const [kettle, toaster] = rows(c.data, 'items')
    expect([kettle.result, kettle.visual, kettle.earth, kettle.date]).toEqual(['', '', '', ''])
    expect([toaster.result, toaster.date]).toEqual(['Pass', today])
    expect(boxValue({ id: 'patPassed', auto: true }, c.data, false)).toBe('1')
    expect(boxValue({ id: 'patFailed', auto: true }, c.data, false)).toBe('0')
  })

  it('takes the fuse of an appliance, and the place and the feed of a charger, from what is there', () => {
    const p = job()
    p.assets = [{ ...p.assets[0], id: 'k', category: 'appliance', name: 'Kettle', pat: [{ date: new Date().toISOString().slice(0, 10), cls: 'I', visual: true, fuse: '13', result: 'pass', by: '', note: '' }] }]
    expect(rows(newCertificate('pat', p, S).data, 'items')[0].fuse).toBe('13')
    // no record of the charger yet: where it is drawn, and the circuit it is on
    const ev = p.points.find((x) => x.kind === 'ev')!
    const d = newCertificate('ev', p, S).data
    expect(d.evLocation).toBe(locationOf(p, ev))
    expect(d.circuitRef).toContain(p.circuits.find((x) => x.id === ev.circuitId)!.name)
    expect(d.evMake).toBeUndefined()
  })

  it('5: notices a change to anything the certificate draws on', () => {
    const p = job()
    const c = newCertificate('eicr', p, S)
    expect(movedOn(p, c)).toBe(false)
    const changes: ((q: Project) => void)[] = [(q) => (q.client.name = 'Another'), (q) => (q.supply.bondGas = !q.supply.bondGas), (q) => (q.boards[0].name = 'New name'), (q) => (q.circuits[0].ocpd.ka = 10), (q) => (q.circuits[0].method = 'B'), (q) => (q.circuits[0].afdd = true), (q) => (q.observations[0].code = 'C1')]
    for (const fn of changes) {
      const q = structuredClone(p)
      fn(q)
      expect(movedOn(q, c)).toBe(true)
    }
    // one filled before the mark covered all this is still judged by the old mark
    expect(movedOn(p, { ...c, pulled: { at: '', mark: 'zzz' } })).toBe(true)
  })
})

describe('getting a certificate done', () => {
  const S = settings()

  it('does the quick fixes in one go, but never fills in a reading, an unconfirmed figure or the verdict', () => {
    const p = job()
    const c = newCertificate('eicr', p, S)
    c.data[chkKey('insp', '4.3')] = 'C2'
    c.data[sigKey('inspector', 'name')] = 'Sam Carter'
    const q = quickFixes(FORM.eicr, c, p)
    expect(observations(q.data).some((o) => o.item === '4.3' && o.code === 'C2')).toBe(true)
    for (const k of ['ze', 'ipf', 'earthing', 'supplyBs', 'earthCsa', 'polaritySupply', 'overall']) expect(q.data[k]).toBeUndefined()
    expect(q.done.length).toBeGreaterThan(1)
    // the certificate itself is untouched
    expect(c.data[sigKey('inspector', 'date')]).toBeUndefined()
  })

  it('offers today for the day the work was done, but never does it by itself, nor for when the next is due', () => {
    const p = job()
    for (const [form, box] of [['handover', 'jobDate'], ['eicr', 'inspDateFrom'], ['meiwc', 'dateCompleted']] as const) {
      const c = newCertificate(form, p, S)
      delete c.data[box]
      const row = checkCertificate(FORM[form], c, p, '2026-03-04').find((r) => r.field === box)
      expect(row?.fix?.values[box]).toBe('2026-03-04')
      expect(row?.fix?.alone).toBe(true)
      expect(quickFixes(FORM[form], c, p, '2026-03-04').data[box]).toBeUndefined()
    }
    for (const f of Object.keys(FORM)) for (const r of checkCertificate(FORM[f], { ...newCertificate(f, p, S), data: {} }, p)) if (/^(next|last)/.test(r.field ?? '')) expect(r.fix).toBeUndefined()
  })

  it('offers N/A for what the job has not got, and leaves out what it has', () => {
    const p = job()
    const sec = FORM.eicr.sections.find((x) => x.kind === 'checklist')!
    if (sec.kind !== 'checklist') throw new Error()
    const what = (q: Project) => mayBeAbsent(FORM.eicr, sec, {}, q).filter((x) => x.sure).map((x) => x.what)
    expect(what(p)).toContain('battery')
    expect(what(p)).not.toContain('bath or shower room')
    // a job nobody has drawn says nothing about what is there
    expect(what({ ...p, buildings: [], points: [], circuits: [], assets: [], boards: [] })).toEqual([])
    for (const x of mayBeAbsent(FORM.eicr, sec, {}, p)) for (const no of x.items) expect(sec.items.some((i) => i.no === no && !i.head)).toBe(true)
  })

  it('writes the usual circuits without a drawing, with nothing measured', () => {
    const [ring, lights] = usualRows([{ id: 'ring', name: 'Sockets' }, { id: 'lights', name: 'Lights' }], 'rcbo', 3, false)
    expect([ring.no, ring.desc, ring.rating, ring.bs, ring.maxZs, ring.rcdIdn]).toEqual(['4', 'Sockets', '32', 'BS EN 61009', '1.37', '30'])
    expect([lights.no, lights.live, lights.r1]).toEqual(['5', '1.5', 'N/A'])
    expect([ring.zs, ring.r1r2, ring.irLE, ring.pol, ring.rcdMs, ring.cid]).toEqual(['', '', '', '', '', undefined])
    const [old] = usualRows([{ id: 'ring', name: 'Sockets' }], 'fuse', 0, true)
    expect([old.bs, old.rating, old.rcdIdn, old.rcdMs, old.ka]).toEqual(['BS 3036', '30', 'N/A', 'N/A', ''])
  })

  it('has everything a drawing would say of the usual circuits, and nothing of the board they were worked out on', () => {
    // the board is made up, and nobody has said what is on it: that is never asked of the certificate they are for
    for (const way of ['rcbo', 'rcd', 'mcb', 'fuse'] as const)
      for (const r of usualRows(USUAL, way, 0, false)) for (const k of ['no', 'desc', 'wiring', 'method', 'live', 'cpc', 'maxT', 'bs', 'rating', 'maxZs', 'rcdBs', 'rcdType', 'rcdIdn', ...(way === 'fuse' ? [] : ['ka'])]) expect([way, r.desc, k, !!r[k]]).toEqual([way, r.desc, k, true])
    const p: Project = { ...newProject('8 Orchard Road'), only: 'certs' }
    const c = newCertificate('eicr', p, S)
    c.data.boards = [{ id: 'b1', f: { name: 'Consumer unit' }, circuits: usualRows(USUAL, 'rcd', 0, true) }]
    p.certificates = [c]
    expect(checkCertificate(FORM.eicr, c, p).filter((x) => x.text.includes('nobody has said'))).toEqual([])
  })

  it('follows an unsatisfactory report with a confirmation, and marks what was done in the job', () => {
    const p = job()
    p.observations = [
      { id: 'o1', code: 'C2', text: 'Socket damaged', where: 'Hall', created: '', resolved: false },
      { id: 'o2', code: 'C3', text: 'No SPD', where: '', created: '', resolved: false },
    ]
    const c = newCertificate('eicr', p, S)
    c.data.overall = 'UNSATISFACTORY'
    p.certificates = [c]
    issueCert(p, c.id, S, FORM.eicr, [], '2026-01-10')
    expect(unsettled(p, c)).toBe(true)
    const r = newCertificate('remedial', p, S, { about: c })
    expect([r.about, r.data.reportNo, r.data.reportDate]).toEqual([c.id, c.number, '2026-01-10'])
    expect(rows(r.data, 'works').map((x) => x.fault)).toEqual(['Socket damaged — Hall'])
    p.certificates.unshift(r)
    r.data.remedialResult = 'Everything coded C1, C2 or FI has been put right or settled'
    expect(checkCertificate(FORM.remedial, r, p).some((x) => x.level === 'error' && x.text.includes('not ticked as done'))).toBe(true)
    rows(r.data, 'works')[0].done = '✓'
    issueCert(p, r.id, S, FORM.remedial, [], '2026-01-20')
    expect(p.observations.map((o) => o.resolved)).toEqual([true, false])
    expect(unsettled(p, c)).toBe(false)
  })

  it('says what an amendment changed, and keeps the list and the photos as they were at issue', () => {
    const p = job()
    p.observations = [{ id: 'o1', code: 'C3', text: 'No SPD', where: 'Board', created: '', resolved: false }]
    p.photos = [
      { id: 'f1', on: { t: 'obs', id: 'o1' }, created: '', w: 1, h: 1, caption: 'The board' },
      { id: 'f2', on: { t: 'obs', id: 'o1' }, created: '', w: 1, h: 1, private: true },
    ]
    const c = newCertificate('eicr', p, S)
    p.certificates = [c]
    expect(certPhotos(p, c)).toEqual([{ id: 'f1', item: 1, caption: 'The board' }])
    issueCert(p, c.id, S, FORM.eicr, [], '2026-01-10')
    p.photos = []
    expect(c.photos).toEqual([{ id: 'f1', item: 1, caption: 'The board' }])
    const rev = amendCert(p, c.id)!
    expect(changesIn(p, rev, FORM.eicr)).toEqual([])
    const row = boards(rev.data)[0].circuits[0]
    row.zs = '0.44'
    rev.reason = 'Retested'
    const list = changesIn(p, rev, FORM.eicr)
    expect(list).toHaveLength(1)
    expect(list[0]).toContain('→ 0.44')
    issueCert(p, rev.id, S, FORM.eicr, [], '2026-02-10')
    expect(rev.changes).toEqual(list)
    dropCert(p, rev.id)
    expect(c.replacedBy).toBeUndefined()
  })

  it('keeps a chain of amendments whole when one in the middle is deleted', () => {
    const p = job()
    const first = newCertificate('eic', p, S)
    p.certificates = [first]
    const issue = (c: Certificate, day: string) => issueCert(p, c.id, S, FORM.eic, [], day)
    issue(first, '2026-01-10')
    const a = amendCert(p, first.id)!
    issue(a, '2026-02-10')
    const b = amendCert(p, a.id)!
    // one still being written follows on from what is left
    dropCert(p, a.id)
    expect([first.replacedBy, b.replaces]).toEqual([undefined, first.id])
    issue(b, '2026-03-10')
    const c = amendCert(p, b.id)!
    issue(c, '2026-04-10')
    dropCert(p, b.id)
    expect([first.replacedBy, c.replaces, c.replacedBy]).toEqual([c.id, first.id, undefined])
    dropCert(p, first.id)
    expect([c.replaces, p.certificates.length]).toEqual([undefined, 1])
  })

  it('keeps what a confirmation of remedial work settled, through an amendment, a deletion and an undo', () => {
    const p = job()
    p.observations = ['o1', 'o2'].map((id) => ({ id, code: 'C2' as const, text: `Fault ${id}`, where: 'Hall', created: '', resolved: false }))
    const c = newCertificate('eicr', p, S)
    c.data.overall = 'UNSATISFACTORY'
    p.certificates = [c]
    issueCert(p, c.id, S, FORM.eicr, [], '2026-01-10')
    const r = newCertificate('remedial', p, S, { about: c })
    p.certificates.unshift(r)
    for (const x of rows(r.data, 'works')) x.done = '✓'
    const before = structuredClone(p)
    issueCert(p, r.id, S, FORM.remedial, [], '2026-01-20')
    const done = () => p.observations.map((o) => o.resolved)
    expect(done()).toEqual([true, true])
    // stepping back leaves it issued, and leaves done what it says is done
    const back = keepIssued(p, before, true)
    expect(back.certificates.find((x) => x.id === r.id)?.status).toBe('issued')
    expect(back.observations.map((o) => o.resolved)).toEqual([true, true])
    // amended to say that one of them was not done after all
    const rev = amendCert(p, r.id)!
    rows(rev.data, 'works').find((x) => x.rid === 'o2')!.done = ''
    issueCert(p, rev.id, S, FORM.remedial, [], '2026-02-01')
    expect(done()).toEqual([true, false])
    // the first goes: the amendment says the same of the other
    dropCert(p, r.id)
    expect(done()).toEqual([true, false])
    dropCert(p, rev.id)
    expect(done()).toEqual([false, false])
  })

  it('on a site, says which plot a certificate is for', () => {
    const p = buildSiteDemo()
    const plot = p.buildings.filter((b) => p.boards.some((x) => x.buildingId === b.id && p.circuits.filter((c) => c.boardId === x.id).length > 2))[1]
    const boards = new Set(p.boards.filter((b) => b.buildingId === plot.id).map((b) => b.id))
    const ids = p.circuits.filter((c) => boards.has(c.boardId)).map((c) => c.id)
    const all = newCertificate('eic', p, S, { scope: ids })
    expect(certBuilding(p, all)?.name).toBe(plot.name)
    expect(coverSummary(p, all)).toBe(`${plot.name} · every circuit (${ids.length})`)
    expect(coverSummary(p, newCertificate('eic', p, S, { scope: ids.slice(0, 1) }))).toMatch(new RegExp(`^${plot.name} · 1 circuit: `))
    // circuits of two plots, or the whole site, are no one plot's
    const other = p.circuits.find((c) => !boards.has(c.boardId))!
    const both = newCertificate('eic', p, S, { scope: [ids[0], other.id] })
    expect(certBuilding(p, both)).toBeUndefined()
    expect(coverSummary(p, both)).toMatch(/^2 circuits: /)
    expect(certBuilding(p, newCertificate('eic', p, S))).toBeUndefined()
    // and a job with one building never says its name
    const house = job()
    house.buildings = house.buildings.slice(0, 1)
    expect(certBuilding(house, newCertificate('eic', house, S, { scope: [house.circuits[0].id] }))).toBeUndefined()
  })

  it('says which circuit a Minor Works is for, never the whole installation', () => {
    const p = job()
    const c = newCertificate('meiwc', p, S)
    c.data.circuitRef = ''
    delete c.covers
    p.certificates = [c]
    expect(coverSummary(p, c)).toBe('')
    c.data.circuitRef = '9. Outside light'
    expect(coverSummary(p, c)).toBe('1 circuit: 9. Outside light')
    issueCert(p, c.id, S, FORM.meiwc, [], '2026-01-10')
    expect(c.whole).toBeUndefined()
    expect(coverSummary(p, c)).toBe('1 circuit: 9. Outside light')
  })

  it('keeps N/A in a copy, so that it is not full of gaps', () => {
    const p = job()
    const c = newCertificate('eic', p, S)
    const na = boards(c.data).flatMap((b) => b.circuits).find((r) => r.r1 === 'N/A')!
    const copy = copyCert(c, FORM.eic, { details: true, schedule: true, results: false, obs: false }, p, S)
    expect(boards(copy.data).flatMap((b) => b.circuits).find((r) => r.cid === na.cid)?.r1).toBe('N/A')
  })

  it('starts a repeat inspection with the readings left off', () => {
    const p = job()
    const c = newCertificate('eicr', p, S, { afresh: true })
    expect(boards(c.data).every((b) => b.circuits.every((r) => !r.zs && !r.r1r2 && !r.irLE && r.rating))).toBe(true)
  })

  it('lists notifiable work until it has been notified', () => {
    const c = cert('EIC-0001', { status: 'issued', issued: '2026-01-01', notice: { needed: true } })
    expect(toNotify(c)).toBe(true)
    expect(toNotify({ ...c, notice: { needed: true, sent: '2026-01-09' } })).toBe(false)
    expect(toNotify({ ...c, status: 'draft' })).toBe(false)
  })

  it('never prints the figure an open circuit is kept as, and says when a Zs was worked out', () => {
    const p = job()
    const c = p.circuits.find((x) => x.rcd)!
    Object.assign(c, { kind: 'ring', test: { r1: 2000, rn: 0.5, r2: 2000, r1r2: 2000, r2only: 2000, zs: 2000, rcdMs: 2000, irLL: 2000, irVolts: 250, remarks: 'Zs calculated (Zdb + R1+R2)', zsCalc: true } })
    for (const f of ['eic', 'meiwc']) {
      const x = newCertificate(f, again(p), S, { scope: [c.id] })
      expect(JSON.stringify(x.data)).not.toMatch(/(?<![a-z0-9])2000(?![a-z0-9])/i) // on its own, not in the middle of an id
      const say = texts(f, x, p)
      expect(say.some((t) => t.startsWith('error') && /the RCD did not trip/i.test(t))).toBe(true)
      expect(say.some((t) => t.startsWith('error') && t.includes('R1+R2 reads as an open circuit'))).toBe(true)
    }
    const r = circuitRow(again(p), c)
    expect([r.r1, r.rn, r.r1r2, r.r2only, r.zs, r.rcdMs, r.irLL, r.irV]).toEqual(['>1999', '0.5', '>1999', '>1999', '>1999', '>1999', '>999', '250'])
    expect(r.remarks).toBe('Zs calculated (Zdb + R1+R2)')
    expect(newCertificate('meiwc', again(p), S, { scope: [c.id] }).data.circuitRemarks).toBe('Zs calculated (Zdb + R1+R2)')
  })

  it('puts what was written in place of a reading on the schedule', () => {
    const p = job()
    const c = p.circuits[0]
    c.test = { marks: { r1r2: 'LIM', irLL: 'N/A' }, zs: 0.4 }
    const r = circuitRow(again(p), c)
    expect([r.r1r2, r.irLL, r.zs]).toEqual(['LIM', 'N/A', '0.4'])
  })
})

describe('the installation certificate and the condition report as they are laid out now', () => {
  const text = async (c: Certificate, p: Project) => {
    const doc = await buildPdf(c, formOf(c)!, p, settings())
    return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1]).join(' ')).join(' ')
  }

  it('leave one that was issued before on the layout it went out on', async () => {
    const p = buildDemo()
    const c = newCertificate('eic', p, settings())
    p.certificates = [c]
    issueCert(p, c.id, settings(), FORM.eic)
    expect(c.laid).toBe(LAID)
    expect(formOf(c)).toBe(FORM.eic)
    const items = (f: FormDef) => f.sections.flatMap((x) => (x.kind === 'checklist' ? x.items : []))
    c.laid = 2
    expect(formOf(c)).toBe(SECOND.eic)
    const second = await text(c, p)
    delete c.laid
    expect(formOf(c)).toBe(BEFORE.eic)
    const first = await text(c, p)
    expect(second).toContain('Prosumer')
    expect(first).not.toContain('Phase sequence confirmed Yes')
    expect(first).not.toBe(second)
    expect(items(SECOND.eic!).length).toBeLessThan(items(BEFORE.eic).length)
  })

  it('say at the foot of every page of an example, or of a copy of one, that it is made up, and of nothing else', async () => {
    const p = buildDemo()
    const c = newCertificate('eic', p, settings())
    p.certificates = [c]
    const EXAMPLE = /Example: made up, not a real installation/g
    p.example = 'home'
    const pages = (await buildPdf(c, FORM.eic, p, settings())).getNumberOfPages()
    expect([(await text(c, p)).match(EXAMPLE)?.length, pages > 1]).toEqual([pages, true])
    issueCert(p, c.id, settings(), FORM.eic)
    expect((await text(c, p)).match(EXAMPLE)?.length).toBe(pages)
    delete p.example
    expect(await text(c, p)).not.toMatch(EXAMPLE)
  })

  it('put what was ticked on the long list under the headings that take its place', () => {
    const long = BEFORE.eic.sections.flatMap((x) => (x.kind === 'checklist' ? x.items : [])).filter((x) => !x.head)
    const d: Record<string, unknown> = Object.fromEntries(long.map((x) => [chkKey('insp', x.no), '✓']))
    shortList('eic', d)
    const real = FORM.eic.sections.flatMap((x) => (x.kind === 'checklist' ? x.items : [])).filter((x) => !x.head && !x.note)
    expect(Object.keys(d).every((k) => real.some((x) => k === chkKey('insp', x.no)))).toBe(true)
    expect(real.filter((x) => d[chkKey('insp', x.no)] === '✓').length).toBeGreaterThan(8)
    // and once is enough
    const once = structuredClone(d)
    shortList('eic', d)
    expect(d).toEqual(once)
  })

  it('ask for some things only where they are wanted', () => {
    const supply = FORM.eicr.sections.flatMap((x) => (x.kind === 'fields' ? x.fields : [])).filter((f) => f.id === 'liveOther')
    expect(supply).toHaveLength(1)
    expect(askedFor(supply, {})).toEqual([])
    expect(askedFor(supply, { liveConductors: 'Other' })).toEqual(supply)
    // what is there already is never hidden
    expect(askedFor(supply, { liveOther: '2-phase, 3-wire' })).toEqual(supply)
  })

  it('do not put a unit after one that is written already', async () => {
    const p = buildDemo()
    const c = newCertificate('eicr', p, settings())
    Object.assign(c.data, { supplyRating: '60 kVA', mainRating: '100' })
    const t = await text(c, p)
    expect(t).toContain('60 kVA')
    expect(t).not.toContain('60 kVA A')
    expect(t).toContain('100 A')
  })
})

describe('every form', () => {
  it('starts from the project, checks and assesses without falling over, undated and unsigned', () => {
    const p = job()
    const s = settings()
    expect(FORMS.map((f) => f.id).sort()).toEqual(Object.keys(FORM_NAME).sort())
    for (const f of FORMS) {
      const c = newCertificate(f.id, p, s)
      expect(c.number).toBe(`${f.prefix}-0001`)
      expect(Array.isArray(checkCertificate(f, c, p))).toBe(true)
      f.assess?.(c.data)
      expect(Object.entries(c.data).filter(([k, v]) => k.startsWith('sig:') && (k.endsWith(':date') || k.endsWith(':signature')) && v)).toEqual([])
    }
  })
})
