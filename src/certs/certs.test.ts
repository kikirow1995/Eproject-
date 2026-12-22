import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSupply } from '../model/ops'
import type { Certificate, Circuit, Project, Settings } from '../model/types'
import { autofill, circuitRow, circuitValues, commonValues, fieldIds, irText, minorWorksValues, newCertificate } from './autofill'
import { checkCertificate } from './check'
import { addedSince, uncertified } from './covers'
import { FORM, FORMS } from './forms'
import { amendCert, copyCert, draftsForCopy, issueCert, issuer } from './life'
import { certNo, duplicateNumbers, nextNumber } from './numbering'
import { boards, sigKey } from './schema'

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

    const q = job()
    q.supply.ze = 0.28
    const filled = autofill(FORM.eic, again(q), s)
    expect(filled.ze).toBe('0.28')
    expect(filled.earthing).toBe(q.supply.earthing)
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

    const rev = amendCert(p, c.id)!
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

describe('every form', () => {
  it('starts from the project, checks and assesses without falling over, undated and unsigned', () => {
    const p = job()
    const s = settings()
    expect(FORMS).toHaveLength(16)
    for (const f of FORMS) {
      const c = newCertificate(f.id, p, s)
      expect(c.number).toBe(`${f.prefix}-0001`)
      expect(Array.isArray(checkCertificate(f, c, p))).toBe(true)
      f.assess?.(c.data)
      expect(Object.entries(c.data).filter(([k, v]) => k.startsWith('sig:') && (k.endsWith(':date') || k.endsWith(':signature')) && v)).toEqual([])
    }
  })
})
