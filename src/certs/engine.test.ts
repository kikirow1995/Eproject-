import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSettings } from '../model/store'
import type { Certificate } from '../model/types'
import { newCertificate } from './autofill'
import { BEFORE } from './before'
import { checkCertificate } from './check'
import { FORM, FORMS, formOf, inCut, layoutOf, onNewest, pickId, pickName, pickOf, pickOn, PICKS } from './forms'
import { judged, verdictOf } from './front'
import { amendCert, copyCert, issueCert } from './life'
import { planPull } from './merge'
import { FORM_NAME, isSheet, LAID } from './names'
import { askedFor, askKey, boxesFollow, certProgress, chkKey, FIRM_PARTS, holds, isItemKey, manyOf, mayBeUnsigned, partsOn, remKey, rolesOn, saidRows, sayKey, sectionProgress, sigKey, tblKey, type FormDef, type SectionDef } from './schema'
import { certLines } from './lines'
import { outcomeOf } from './register'
import { SECOND } from './second'
import { sentTo } from './sending'
import { resultWord } from './standing'
import { columnWidths, halves, tableSize } from './tablePdf'

const S = defaultSettings()
const cert = (formId: string, data: Record<string, unknown> = {}, x: Partial<Certificate> = {}): Certificate => ({ id: 'c', formId, number: 'X-1', status: 'draft', created: '', updated: '', data, ...x })
const sum = (of: readonly number[]) => of.reduce((n, x) => n + x, 0)

describe('what waits for what another box says', () => {
  it('is there where that box says so, says one of several, says anything but, or says anything at all', () => {
    expect(holds(undefined, {})).toBe(true)
    expect([holds('kind=A', { kind: 'A' }), holds('kind=A', { kind: 'B' }), holds('kind=A', {})]).toEqual([true, false, false])
    expect([holds('kind=A|B', { kind: 'B' }), holds('kind=A|B', { kind: 'C' })]).toEqual([true, false])
    expect([holds('kind!=A', { kind: 'A' }), holds('kind!=A', { kind: 'B' }), holds('kind!=A', {})]).toEqual([false, true, true])
    expect([holds('on', {}), holds('on', { on: '' }), holds('on', { on: 'No' }), holds('on', { on: false }), holds('on', { on: 'Yes' }), holds('on', { on: true })]).toEqual([false, false, false, false, true, true])
  })

  it('goes by any one of the options, where more than one can be chosen', () => {
    expect(manyOf('New; An alteration')).toEqual(['New', 'An alteration'])
    expect(manyOf('')).toEqual([])
    expect(holds('is=An alteration', { is: 'New; An alteration' })).toBe(true)
    expect(holds('is!=An alteration', { is: 'New; An alteration' })).toBe(false)
  })

  it('is a part, a box or somebody to sign, and a box with something in it stays', () => {
    const sign: Extract<SectionDef, { kind: 'signatures' }> = { kind: 'signatures', id: 's', title: '', roles: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', when: 'more=Yes' }] }
    const form = { sections: [{ kind: 'fields', id: 'x', title: '', fields: [] }, { kind: 'fields', id: 'y', title: '', fields: [], when: 'more=Yes' }, sign] as SectionDef[] }
    expect(partsOn(form, {}).map((s) => s.id)).toEqual(['x', 's'])
    expect(partsOn(form, { more: 'Yes' }).map((s) => s.id)).toEqual(['x', 'y', 's'])
    expect(rolesOn(sign, {}).map((r) => r.id)).toEqual(['a'])
    expect(rolesOn(sign, { more: 'Yes' }).map((r) => r.id)).toEqual(['a', 'b'])
    const f = [{ id: 'why', label: 'Why', type: 'text' as const, when: 'more=Yes' }]
    expect([askedFor(f, {}).length, askedFor(f, { more: 'Yes' }).length, askedFor(f, { why: 'said' }).length]).toEqual([0, 1, 1])
  })

  /** One box after another is changed, as it is on the screen. */
  const typed = (form: Pick<FormDef, 'sections'>, c: Certificate, ...all: Record<string, unknown>[]) =>
    all.map((x) => {
      const was = { ...c.data }
      Object.assign(c.data, x)
      boxesFollow(form, was, c)
      return { ...c.data }
    })

  it('goes with its question once that is answered otherwise, and comes back with it as it was', () => {
    const c = cert('eicr')
    const form = FORM.eicr
    const [other, home, empty, again] = typed(form, c, { premises: 'Other', premisesOther: 'A converted mill' }, { premises: 'Domestic' }, { premises: '' }, { premises: 'Other' })
    expect([other.premisesOther, home.premisesOther, empty.premisesOther, again.premisesOther]).toEqual(['A converted mill', undefined, undefined, 'A converted mill'])
    expect(c.putBy).toBeUndefined()
    // what is written in it by then is not written over
    typed(form, c, { premises: 'Domestic' }, { premises: 'Other', premisesOther: 'A barn' })
    expect([c.data.premisesOther, c.putBy]).toEqual(['A barn', undefined])
    // and what was there with another answer all along is left to whoever wrote it
    const old = cert('eicr', { premises: 'Domestic', premisesOther: 'A converted mill' })
    typed(form, old, { extent: 'All of it' }, { premises: 'Commercial' })
    expect(old.data.premisesOther).toBe('A converted mill')
  })

  it('goes with one that goes by another in its turn', () => {
    const c = cert('fire-service', { visitType: 'Annual', visitCovers: 'Periodic inspection and test', nextInterval: '6 months', nextVisit: '2027-06-01', overall: 'SATISFACTORY' })
    const all = { ...c.data }
    const [out, back] = typed(FORM['fire-service'], c, { visitType: 'Special / call-out' }, { visitType: 'Annual' })
    expect(out).toEqual({ visitType: 'Special / call-out' })
    expect(back).toEqual(all)
  })

  it('is not brought back by what the job says while it is not asked for, and does not go out with it', () => {
    const p = buildDemo()
    delete p.example
    p.supply = { ...p.supply, earthing: 'TT', electrodeType: 'Earth rod', electrodeRa: 45 }
    const c = newCertificate('eicr', p, S)
    p.certificates.unshift(c)
    const form = formOf(c)!
    expect([c.data.meansEarthing, c.data.electrodeRa]).toEqual(['Installation earth electrode', '45'])
    typed(form, c, { meansEarthing: "Distributor's facility" })
    expect([c.data.electrodeRa, c.putBy?.electrodeRa]).toEqual([undefined, '45'])
    expect(planPull(form, c, p, S).fills.filter((x) => x.at.kind === 'field' && x.at.id.startsWith('electrode'))).toEqual([])
    issueCert(p, c.id, S, form)
    expect([c.status, c.putBy, 'electrodeRa' in c.data]).toEqual(['issued', undefined, false])
  })
})

describe('how far a certificate has got', () => {
  const list = (x: object): SectionDef => ({ kind: 'checklist', id: 'l', title: '', outcomes: ['✓'], items: [{ no: '1', text: 'one' }, { no: '2', text: 'two' }], ...x })
  it('has nothing missing from a list where only what applies is ticked', () => {
    expect(sectionProgress(list({}), { [chkKey('l', '1')]: '✓' })).toEqual({ done: 1, total: 2 })
    expect(sectionProgress(list({ pick: true }), { [chkKey('l', '1')]: '✓' })).toEqual({ done: 1, total: 1 })
    expect(sectionProgress(list({ pick: true }), {})).toEqual({ done: 0, total: 1 })
  })
  it('has nothing missing from a table that says what an empty one means', () => {
    const table = (x: object): Extract<SectionDef, { kind: 'table' }> => ({ kind: 'table', id: 't', title: '', columns: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], ...x })
    expect(sectionProgress(table({}), {})).toEqual({ done: 0, total: 1 })
    expect(sectionProgress(table({ none: 'None.' }), {})).toEqual({ done: 1, total: 1 })
    // the lines it begins with are not something that has been said, until something is
    const begun = table({ starts: [{ a: '1' }, { a: '2' }] })
    expect(saidRows(begun, {})).toEqual([])
    expect(saidRows(begun, { [tblKey('t')]: [{ a: '1' }, { a: '2', b: 'found' }] })).toEqual([{ a: '2', b: 'found' }])
    // nor is one of them that stands higher up since another was taken out
    expect(saidRows(begun, { [tblKey('t')]: [{ a: '2' }, { a: '3' }] })).toEqual([{ a: '3' }])
  })
  it('has no number missing from the lines that are printed', () => {
    const table = (starts: Record<string, string>[]): Extract<SectionDef, { kind: 'table' }> => ({ kind: 'table', id: 't', title: '', numbered: 'n', columns: [{ id: 'n', label: 'No.' }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }], starts })
    const lines = (starts: Record<string, string>[], list: Record<string, string>[]) => saidRows(table(starts), { [tblKey('t')]: list }).map((r) => `${r.n} ${r.a}`)
    expect(lines([{ a: 'Panels' }, { a: 'Battery' }, { a: 'Meter' }], [{ a: 'Panels', b: 'x' }, { a: 'Battery' }, { a: 'Meter', b: 'y' }])).toEqual(['1 Panels', '2 Meter'])
    // an empty line that somebody left between two others keeps its number: what is written elsewhere goes by them
    expect(lines([{}, {}, {}], [{ a: 'Socket' }, {}, { a: 'Light' }])).toEqual(['1 Socket', '3 Light'])
  })
  it('does not wait for whoever may be left out', () => {
    const s: SectionDef = { kind: 'signatures', id: 's', title: '', roles: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', optional: true }] }
    const by = (r: string) => ({ [sigKey(r, 'name')]: 'N', [sigKey(r, 'signature')]: 'x' })
    expect(sectionProgress(s, by('a'))).toEqual({ done: 1, total: 1 })
    expect(sectionProgress(s, { ...by('a'), ...by('b') })).toEqual({ done: 2, total: 2 })
  })
})

describe('the forms there are', () => {
  it('each go by one word, with the cuts of a form after the form itself', () => {
    expect(new Set(PICKS.map(pickId)).size).toBe(PICKS.length)
    expect(new Set(PICKS.map(pickName)).size).toBe(PICKS.length)
    for (const f of PICKS) {
      expect(pickOf(pickId(f))).toBe(f)
      expect(inCut(f.id, f.variant)).toBe(f)
      expect(PICKS.indexOf(f)).toBeGreaterThanOrEqual(PICKS.indexOf(FORM[f.id]))
      expect(FORM_NAME[f.id], f.id).toBeTruthy()
    }
    // a cut that there is none of is the form as it is
    expect(inCut('pat', 'full')).toBe(FORM.pat)
  })

  it('have nothing twice, and nothing that waits for a box that is not there', () => {
    for (const f of PICKS) {
      const at = pickId(f)
      const [parts, boxes, roles] = [f.sections.map((s) => s.id), f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((x) => x.id) : [])), f.sections.flatMap((s) => (s.kind === 'signatures' ? s.roles.map((r) => r.id) : []))]
      expect(parts.filter((x, i) => parts.indexOf(x) !== i), at).toEqual([])
      expect(boxes.filter((x, i) => boxes.indexOf(x) !== i), at).toEqual([])
      expect(roles.filter((x, i) => roles.indexOf(x) !== i), at).toEqual([])
      const waits = [...f.sections.map((s) => s.when), ...f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((x) => x.when) : s.kind === 'signatures' ? s.roles.map((r) => r.when) : []))].flatMap((w) => (w ? [/^[^!=]+/.exec(w)![0]] : []))
      expect(waits.filter((id) => !boxes.includes(id)), at).toEqual([])
      for (const s of f.sections) {
        if (s.kind === 'checklist') {
          const nos = s.items.map((i) => i.no)
          expect(nos.filter((x, i) => nos.indexOf(x) !== i), `${at} ${s.id}`).toEqual([])
          for (const i of s.items) if (i.usual) expect(s.outcomes, `${at} ${i.no}`).toContain(i.usual)
        }
        if (s.kind === 'table') {
          const cols = s.columns.map((c) => c.id)
          expect(cols.filter((x, i) => cols.indexOf(x) !== i), `${at} ${s.id}`).toEqual([])
          if (s.groups) expect(sum(s.groups.map(([, n]) => n)), `${at} ${s.id}`).toBe(cols.length)
          if (s.numbered) expect(cols).toContain(s.numbered)
          for (const r of s.starts ?? []) expect(Object.keys(r).filter((k) => !cols.includes(k)), `${at} ${s.id}`).toEqual([])
          for (const c of s.columns) if (c.usual && c.options) expect(c.options, `${at} ${c.id}`).toContain(c.usual)
        }
        if (s.kind === 'fields') for (const x of s.fields) if (x.usual && x.options) for (const v of x.many ? manyOf(x.usual) : [x.usual]) expect(x.options, `${at} ${x.id}`).toContain(v)
      }
    }
  })

  it('ask who it is for and where, but for the risk assessment and the extra sheets, and somebody signs each', () => {
    for (const f of FORMS) {
      const boxes = new Set(f.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((x) => x.id) : [])))
      const wants = isSheet(f.id) ? ['clientName', 'siteAddress'] : f.id === 'risk' ? ['siteAddress'] : ['clientName', 'clientPhone', 'clientEmail', 'clientAddress', 'siteAddress']
      expect(wants.filter((id) => !boxes.has(id)), f.id).toEqual([])
      if (!isSheet(f.id)) expect(f.sections.some((s) => s.kind === 'signatures' && s.roles.some((r) => !mayBeUnsigned(r))), f.id).toBe(true)
    }
  })
})

describe('starting one in another cut', () => {
  it('is that form, with its numbers, and says which cut it is', () => {
    const p = buildDemo()
    for (const f of PICKS.filter((x) => x.variant)) {
      const c = newCertificate(pickId(f), p, S)
      expect([c.formId, c.data.variant, c.number]).toEqual([f.id, f.variant, `${f.prefix}-0001`])
      expect(formOf(c)).toBe(f)
      expect(pickOn(c)).toBe(pickId(f))
      expect(Array.isArray(checkCertificate(f, c, p))).toBe(true)
      expect(certProgress(f, c)).toBeGreaterThanOrEqual(0)
      // the next one from it is the same cut
      const next = copyCert(c, f, { details: true, schedule: true, results: false, obs: false }, p, S)
      expect([next.formId, next.data.variant]).toEqual([f.id, f.variant])
    }
  })
})

describe('which layout one is on', () => {
  it('is the one it went out on, for good, and the newest for one being written', () => {
    expect(LAID).toBe(4)
    expect([layoutOf(cert('pat')), layoutOf(cert('pat', {}, { status: 'issued', laid: 3 })), layoutOf(cert('pat', {}, { status: 'issued', laid: 2 })), layoutOf(cert('eic', {}, { status: 'issued' }))]).toEqual([4, 3, 2, 1])
    expect(formOf(cert('pat', {}, { status: 'issued', laid: 2 }))).toBe(SECOND.pat)
    expect(formOf(cert('eic', {}, { status: 'issued' }))).toBe(BEFORE.eic)
    expect(formOf(cert('fire-service', {}, { status: 'issued' }))).toBe(SECOND['fire-service'])
    const p = buildDemo()
    const c = newCertificate('danger', p, S)
    p.certificates = [c]
    issueCert(p, c.id, S, FORM.danger)
    expect(c.laid).toBe(LAID)
    // and what stands in for one from before is on the newest
    c.laid = 2
    expect(layoutOf(amendCert(p, c.id)!)).toBe(LAID)
  })

  it('leaves the verdict of one that has gone out as it was printed', () => {
    const list = SECOND['fire-service']!.sections.find((s): s is Extract<SectionDef, { kind: 'checklist' }> => s.kind === 'checklist')!
    const crossed = Object.fromEntries(list.items.filter((i) => !i.head).map((i) => [chkKey(list.id, i.no), '✗']))
    const out = (id: string, data: Record<string, unknown>) => cert(id, data, { status: 'issued', laid: 2 })
    expect(verdictOf(out('fire-service', { ...crossed, systemOperational: 'Yes' }))).toEqual({ label: 'FULLY OPERATIONAL', cls: 'ok' })
    expect(judged(out('fire-service', { ...crossed, systemOperational: 'Yes' }))?.cls).toBe('ok')
    expect(verdictOf(out('pat', { [tblKey('items')]: [{ desc: 'Kettle', result: 'Pass', ir: '0.01' }] }))?.cls).toBe('ok')
    // one that is given a result as a whole goes by that, unless the system was left not working
    expect(verdictOf(out('fire-service', { systemOperational: 'Yes', overall: 'UNSATISFACTORY' }))).toEqual({ label: 'UNSATISFACTORY', cls: 'bad' })
    expect(verdictOf(out('fire-service', { systemOperational: 'No', overall: 'SATISFACTORY' }))?.cls).toBe('bad')
    expect(verdictOf(out('fire-service', { overall: 'SATISFACTORY' }))).toEqual({ label: 'SATISFACTORY', cls: 'ok' })
    expect(verdictOf(out('el-periodic', { overall: 'UNSATISFACTORY' }))?.cls).toBe('bad')
    expect(verdictOf(out('el-periodic', {}))).toBeUndefined()
  })

  it('has one word for one result, on the certificate, on its job and in the lists of all of them', () => {
    const p = buildDemo()
    const items = (...of: string[]) => ({ [tblKey('items')]: of.map((result, i) => ({ desc: `Lead ${i}`, result })) })
    const said = (id: string, data: Record<string, unknown>, more: Partial<Certificate> = {}) => {
      const c = cert(id, data, { status: 'issued', issued: '2026-12-01', laid: LAID, ...more })
      const [line] = certLines({ ...p, certificates: [c] })
      expect(resultWord(line), id).toEqual(outcomeOf(formOf(c)!, c))
      return [verdictOf(c)?.label, resultWord(line)?.label, resultWord(line)?.cls]
    }
    for (const [id, data, is, cls] of [
      ['pat', items('Pass', 'Fail', 'Fail'), '2 FAILED', 'bad'],
      ['pat', items('Pass'), 'ALL PASSED', 'ok'],
      ['danger', { dangerCode: 'C1 — Danger present' }, 'C1 DANGER PRESENT', 'bad'],
      ['danger', { dangerCode: 'C2 — Potentially dangerous' }, 'C2 POTENTIALLY DANGEROUS', 'bad'],
      ['fire-service', { systemOperational: 'Yes' }, 'FULLY OPERATIONAL', 'ok'],
      ['fire-service', { systemOperational: 'No', overall: 'SATISFACTORY' }, 'NOT FULLY OPERATIONAL', 'bad'],
      ['fire-service', { systemOperational: 'Yes', overall: 'SATISFACTORY' }, 'SATISFACTORY', 'ok'],
      ['el-periodic', { overall: 'UNSATISFACTORY' }, 'UNSATISFACTORY', 'bad'],
      ['eicr', { overall: 'SATISFACTORY' }, 'SATISFACTORY', 'ok'],
    ] as const) expect(said(id, data), `${id} ${JSON.stringify(data)}`).toEqual([is, is, cls])
  })

  it('is listed with everybody that it has been sent to, and not only the last of them', () => {
    const p = buildDemo()
    const sent = { at: '2026-12-02', to: 'Pat Lowe', before: [{ at: '2026-12-01', to: 'The network' }] }
    const [line] = certLines({ ...p, certificates: [cert('eicr', {}, { status: 'issued', issued: '2026-12-01', sent })] })
    expect(line.sent).toEqual(sent)
    expect(sentTo(line)).toBe('to Pat Lowe, 02 Dec 2026; to The network, 01 Dec 2026')
    expect(certLines({ ...p, certificates: [cert('eicr', {}, { sent: { at: '2026-12-02' } })] })[0].sent).toEqual({ at: '2026-12-02' })
  })

  it('takes a result in somebody else’s words for what it says', () => {
    const cls = (overall: string) => verdictOf(cert('el-periodic', { overall }))?.cls
    for (const x of ['UNSATISFACTORY', 'Not satisfactory', 'NOT ACCEPTABLE', 'Unsafe', 'Failed', 'No']) expect([x, cls(x)]).toEqual([x, 'bad'])
    for (const x of ['SATISFACTORY', 'Satisfactory', 'Pass', 'Yes', 'Not applicable', 'None']) expect([x, cls(x)]).toEqual([x, 'ok'])
  })

  it('puts a draft on the newest with everything that has a place there, and says how much has none', () => {
    for (const [id, old] of Object.entries(SECOND)) {
      const data: Record<string, unknown> = {}
      const ticked = old!.sections.flatMap((s) => (s.kind === 'checklist' ? s.items.filter((i) => !i.head).map((i) => chkKey(s.id, i.no)) : []))
      for (const k of ticked) data[k] = '✓'
      const lists = (f: FormDef) => new Set(f.sections.filter((s) => s.kind === 'checklist').map((s) => s.id))
      const gone = [...lists(old!)].filter((x) => !lists(FORM[id]).has(x))
      const c = cert(id, data)
      expect(layoutOf(c), id).toBe(gone.length ? 2 : LAID)
      const n = Object.keys(data).filter((k) => gone.includes(k.split(':')[1])).length
      const left = onNewest(c)
      expect(layoutOf(c), id).toBe(LAID)
      expect(left, id).toBeLessThanOrEqual(n)
      // what is ticked now is on a list that is there
      const has = new Set(FORM[id].sections.flatMap((s) => (s.kind === 'checklist' ? s.items.map((i) => chkKey(s.id, i.no)) : [])))
      expect(Object.keys(data).filter((k) => isItemKey(k) && gone.includes(k.split(':')[1])), id).toEqual([])
      if (gone.length) expect(Object.keys(data).filter((k) => k.startsWith('chk:') && !has.has(k)), id).toEqual([])
      expect(onNewest(c), id).toBe(0)
    }
  })
})

describe('what is kept for an item', () => {
  it('goes by the part and the item, whichever kind of thing it is', () => {
    const keys = [chkKey('a', '1.2'), sayKey('a', '1.2'), askKey('a', '1.2'), remKey('a', '1.2')]
    expect(keys.every(isItemKey)).toBe(true)
    expect(keys.map((k) => k.split(':').slice(1).join(':'))).toEqual(Array(4).fill('a:1.2'))
    expect([tblKey('a'), sigKey('a', 'name'), 'clientName'].some(isItemKey)).toBe(false)
    expect(FIRM_PARTS.map(([k]) => k)).toEqual(['firmAddress', 'firmReg', 'firmPhone'])
  })
})

describe('how a table is set on paper', () => {
  it('fills the room, with no column narrower than its longest word while there is room for it', () => {
    for (const [asked, least, room] of [[[3, 3, 20], [12, 9, 30], 180], [[1, 1, 1, 1], [40, 10, 10, 10], 100], [[5, 1], [10, 60], 90]] as [number[], number[], number][]) {
      const w = columnWidths(asked, least, room)
      expect(sum(w)).toBeCloseTo(room, 6)
      w.forEach((x, i) => expect(x).toBeGreaterThanOrEqual(least[i] - 1e-6))
    }
  })
  it('keeps the words of the headings whole before what is written under them', () => {
    const w = columnWidths([1, 1, 1], [60, 60, 60], 90, [20, 25, 30])
    expect(sum(w)).toBeCloseTo(90, 6)
    w.forEach((x, i) => expect(x).toBeGreaterThanOrEqual([20, 25, 30][i] - 1e-6))
    // and where not even those go in, they share what there is
    const tight = columnWidths([1, 1, 1], [60, 60, 60], 50, [20, 25, 30])
    expect(sum(tight)).toBeCloseTo(50, 6)
  })
  it('has smaller writing with more columns, and never too small to read', () => {
    const sizes = [2, 6, 9, 14, 18, 26].map((n) => tableSize(190, n))
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(5.8)
  })
  it('puts a list in two at a heading near the middle, or half way, and loses none of it', () => {
    const line = (text: string, head = false) => ({ text, head })
    const plain = Array.from({ length: 9 }, (_, i) => line(`item ${i}`))
    const [a, b] = halves(plain)
    expect([...a, ...b]).toEqual(plain)
    expect(Math.abs(a.length - b.length)).toBeLessThanOrEqual(1)
    const headed = [line('A', true), ...plain.slice(0, 5), line('B', true), ...plain.slice(5)]
    expect(halves(headed)[1][0]).toMatchObject({ text: 'B', head: true })
    expect(halves([line('only')])).toEqual([[line('only')], []])
  })
})
