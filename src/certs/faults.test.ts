import { readFileSync } from 'node:fs'
import { freeze, produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { cardsOf, kindSaid, sortFaults } from '../elec/faults'
import { tickFaults, untickFaults } from '../features/answer'
import { markOf } from '../model/checked'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate } from './autofill'
import { lookOver, type CheckRow } from './check'
import { APART, CALLED, certFaults } from './faults'
import { FORM } from './forms'
import { issueCert } from './life'
import { plainly } from './looked'
import { LAID } from './names'
import { broughtFor } from './parts'
import { boards, type Row } from './schema'

const TODAY = '2027-03-10'
const S = { ...defaultSettings(), engineers: [{ id: 'e1', name: 'Sam Carter', position: 'Electrician' }] } as ReturnType<typeof defaultSettings>
const good: Row = { no: '1', desc: 'Sockets', wiring: 'A', method: 'C', points: '6', live: '4', cpc: '1.5', maxT: '0.4', bs: '60898', type: 'B', rating: '20', ka: '6', maxZs: '2.19', rcdBs: 'N/A', rcdType: 'N/A', rcdIdn: 'N/A', rcdRating: 'N/A', r1: 'N/A', rn: 'N/A', r2: 'N/A', r1r2: '0.42', r2only: '', irV: '500', irLL: '>999', irLE: '>999', pol: '✓', zs: '0.75', rcdMs: 'N/A', rcdBtn: 'N/A', afdd: 'N/A', remarks: '' }
const board = (circuits: Partial<Row>[]) => [{ id: 'b1', f: { name: 'DB1', suppliedFrom: 'Origin', location: 'Hall', ocpdBs: 'BS 88-3', ocpdType: 'N/A', ocpdRating: '100', rcdBs: 'N/A', rcdType: 'N/A', zdb: '0.33', ipf: '0.9', polarity: 'Yes', phaseSeq: 'N/A', spdStatus: 'N/A', spdType: 'N/A' } as Row, circuits: circuits.map((c, i) => ({ ...good, no: String(i + 1), ...c }) as Row) }]
const cert = (id: string, formId: string, data: Record<string, unknown>, more: Partial<Certificate> = {}): Certificate => ({ id, formId, number: `X-${id}`, status: 'draft', created: '', updated: '', laid: LAID, data, ...more })
const still = (p: Project): Project => freeze(structuredClone(p), true)

/** A job kept for its certificates only, with these on it. */
const kept = (...certificates: Certificate[]): Project => ({ ...newProject('Test'), only: 'certs' as Project['only'], certificates })
const list = (p: Project) => certFaults(p, S.company, TODAY)
const over = { boards: board([{ zs: '5.2' }, { irLE: '0.2' }]) }
/** Copied from another app. */
const from = { app: 'Another', at: '', standard: FORM.eicr.standard, pdf: { id: 'x', name: 'x.pdf' } } as unknown as Certificate['from']

describe('what the certificates have to say on the job', () => {
  it('goes over a draft, a finished one and a copy that can still be put right, and over nothing that has been issued, superseded or kept as a PDF', () => {
    const of = (more: Partial<Certificate>) => list(kept(cert('1', 'eicr', over, more))).filter((f) => f.kind !== 'c:gaps').length
    expect(of({})).toBe(2)
    expect(of({ status: 'complete' })).toBe(2)
    expect(of({ status: 'issued', from })).toBe(2)
    expect(of({ status: 'issued' })).toBe(0)
    expect(of({ replacedBy: '2' })).toBe(0)
    expect(of({ file: { id: 'x', name: 'x.pdf' } as Certificate['file'] })).toBe(0)
  })

  it('has nothing at all for a customer', () => {
    const p = { ...kept(cert('1', 'eicr', over)), shared: { role: 'client' } } as unknown as Project
    expect(list(p)).toEqual([])
    expect(sortFaults(p, list(kept(cert('1', 'eicr', over)))).on).toEqual([])
  })

  it('says each thing in the words, with the level and by the name that the check of the certificate has for it', () => {
    const p = kept(cert('1', 'eic', { ...over, ze: '0.9', earthing: 'TN-S', polaritySupply: 'No' }))
    const rows = new Map(Object.values(lookOver(FORM.eic, p.certificates[0], p, TODAY)).flat().flatMap((r: CheckRow) => r.each ?? [r]).map((r) => [r.key, r]))
    const said = list(p).filter((f) => f.kind !== 'c:gaps')
    expect(said.length).toBeGreaterThan(3)
    for (const f of said) {
      const r = rows.get(f.key)!
      expect(f).toMatchObject({ text: plainly(r), level: r.level === 'error' ? 'fail' : r.level, mark: markOf(r), where: 'EIC X-1', group: 'cert', cert: { id: '1', at: r.field } })
      // what it is about is said once, over the words
      expect(f.text.startsWith(f.title), f.text).toBe(false)
    }
    expect(said.find((f) => f.cert!.at === 'b0:r0:zs')).toMatchObject({ kind: 'c:zs', level: 'fail', title: 'DB1, circuit 1 Sockets' })
  })

  it('says of all that is only still to be done that there is so much of it, in one line that leads to the first of those boxes', () => {
    const p = kept(cert('1', 'eicr', {}), cert('2', 'pat', {}))
    const said = list(p)
    const open = (i: number, form: string) => lookOver(FORM[form], p.certificates[i], p, TODAY, S.company).open.filter((r) => r.gap)
    const gaps = said.filter((f) => f.kind === 'c:gaps')
    expect(gaps.map((f) => f.text)).toEqual([`${open(0, 'eicr').length} things are still to be done before it is issued.`, `${open(1, 'pat').length} things are still to be done before it is issued.`])
    expect(gaps.map((f) => f.title)).toEqual(['EICR X-1', expect.stringMatching(/X-2$/)])
    for (const f of gaps) expect(f).toMatchObject({ level: 'info', must: true, where: '' })
    const to = open(0, 'eicr').find((r) => r.field && !r.pull)!
    expect(gaps[0].cert).toEqual({ id: '1', at: to.field, row: to.key })
    // nothing that is missing has a line of its own
    expect(said.filter((f) => /^c:(empty|no-|unsigned|board-gaps|line-gaps)/.test(f.kind))).toEqual([])
  })

  it('says nothing of what is missing from one that was copied from another app: it is missing from the original', () => {
    expect(list(kept(cert('1', 'eicr', {}, { status: 'issued', from })))).toEqual([])
  })

  it('says of a copy that it is one, and whose: it can be so on the original, and is held to it before anything on it is changed', () => {
    const wrong = { overall: 'SATISFACTORY', obs: [{ code: 'C2', text: 'No cover', where: 'Hall', item: '' }] }
    const of = (more: Partial<Certificate>) => list(kept(cert('1', 'eicr', wrong, more))).find((f) => f.kind === 'c:bad-overall')!
    expect(of({})).toMatchObject({ level: 'fail', must: true, where: 'EICR X-1', fix: { label: 'Use UNSATISFACTORY' } })
    const copy = of({ status: 'issued', from })
    expect(copy).toMatchObject({ level: 'warn', where: 'EICR X-1, copied from Another' })
    expect([copy.must, copy.fix]).toEqual([undefined, undefined])
    // said to be so, it is out of the list, on the job and on the copy alike
    const p = still(kept(cert('1', 'eicr', wrong, { status: 'issued', from })))
    const said = produce(p, (d) => tickFaults(d, list(p).filter((f) => f.kind === 'c:bad-overall'), 'Sam Carter', undefined))
    expect(sortFaults(said, list(said)).checked.map((f) => f.kind)).toContain('c:bad-overall')
    const { open, fine } = lookOver(FORM.eicr, said.certificates[0], said, TODAY, undefined, false)
    expect([open, fine].map((l) => l.some((r) => r.code === 'bad-overall'))).toEqual([false, true])
    // the press for it is still where the original is
    expect(lookOver(FORM.eicr, p.certificates[0], p, TODAY, undefined, false).open.find((r) => r.code === 'bad-overall')?.fix?.label).toBe('Use UNSATISFACTORY')
  })

  it('says by itself that two have one number, which is nothing that anybody can say is fine', () => {
    const p = kept(cert('1', 'eicr', {}, { number: 'A-1' }), cert('2', 'eicr', {}, { number: 'A-1' }))
    const twice = list(p).filter((f) => f.kind === 'c:number-twice')
    expect(twice.map((f) => [f.level, f.title, f.must])).toEqual([['fail', 'Certificate number', true], ['fail', 'Certificate number', true]])
    const after = produce(still(p), (d) => tickFaults(d, twice, 'Sam Carter', 'Agreed'))
    expect(after.certificates.some((c) => c.checked)).toBe(false)
  })

  it('has a name for a card of many of every kind that a check can come up with', () => {
    const codes = new Set<string>()
    for (const [file, by] of [['./check.ts', 'add|read'], ['./looks.ts', 'add|line|box'], ['../elec/odd.ts', 'add|say']])
      for (const [, code] of readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(new RegExp(`\\b(?:${by})\\(\\s*'([a-z][\\w-]*)'`, 'g'))) codes.add(code)
    expect(codes.size).toBeGreaterThan(90)
    const nameless = [...codes].filter((c) => kindSaid({ kind: `c:${c}`, many: CALLED[c] }) === 'Others like this')
    expect(nameless).toEqual([])
    for (const x of Object.values(CALLED)) expect(x).toMatch(/^[A-Z][^.!]+$/)
  })

  it('keeps what is said to one where the check of the certificate looks for it, and the other way round', () => {
    const p = still(kept(cert('1', 'eic', over)))
    const zs = list(p).find((f) => f.kind === 'c:zs')!
    const ticked = still(produce(p, (d) => tickFaults(d, [zs], 'Sam Carter', 'Measured again, and it is right')))
    const look = lookOver(FORM.eic, ticked.certificates[0], ticked, TODAY)
    expect(look.fine.map((r) => [r.key, r.was?.by, r.was?.why])).toEqual([[zs.key, 'Sam Carter', 'Measured again, and it is right']])
    const lots = sortFaults(ticked, list(ticked))
    expect(lots.checked.map((f) => [f.key, f.was?.by])).toEqual([[zs.key, 'Sam Carter']])
    expect(lots.on.some((f) => f.key === zs.key)).toBe(false)
    // another figure is looked at again, with what was said before beside it
    const worse = produce(ticked, (d) => void ((boards(d.certificates[0].data)[0].circuits[0] as Record<string, string>).zs = '7.9'))
    expect(sortFaults(worse, list(worse)).on.find((f) => f.key === zs.key)).toMatchObject({ was: { by: 'Sam Carter' } })
    const again = produce(ticked, (d) => untickFaults(d, lots.checked))
    expect(again.certificates[0].checked).toBeUndefined()
  })

  it('puts right what its press puts right there, on the certificate as it is by then, and never on one that has gone out since', () => {
    const p = still(kept(cert('1', 'eicr', { boards: board([{ live: '1.5', cpc: '4' }]) })))
    const f = list(p).find((x) => x.kind === 'c:cpc-big')!
    expect(f.fix?.label).toBeTruthy()
    const cells = (d: Project) => (({ live, cpc, desc }) => [live, cpc, desc])(boards(d.certificates[0].data)[0].circuits[0])
    // somebody has renamed the circuit since the list was made
    const renamed = produce(p, (d) => void ((boards(d.certificates[0].data)[0].circuits[0] as Record<string, string>).desc = 'Ring'))
    expect(cells(produce(renamed, (d) => f.fix!.do(d)))).toEqual(['4', '1.5', 'Ring'])
    const gone = produce(p, (d) => void (d.certificates[0].status = 'issued'))
    expect(produce(gone, (d) => f.fix!.do(d))).toBe(gone)
    const right = produce(p, (d) => void Object.assign(boards(d.certificates[0].data)[0].circuits[0], { live: '4', cpc: '1.5' }))
    expect(produce(right, (d) => f.fix!.do(d))).toBe(right)
  })

  it('leaves out what the job says itself, and says once what two drafts say of the same circuit', () => {
    const p = buildDemo()
    const c = p.circuits.find((x) => x.kind === 'cooker') ?? p.circuits[0]
    c.test = { ...c.test, irLE: 0.2 }
    for (const formId of ['eicr', 'eic']) p.certificates.push({ ...newCertificate(formId, p, S), id: formId })
    const now = still(p)
    const theirs = list(now)
    const key = `t:${c.id}:irLE`
    expect(theirs.filter((f) => f.key === key)).toHaveLength(1)
    expect(theirs.find((f) => f.key === key)!.cert!.job).toBe(true)
    expect(new Set(theirs.map((f) => f.key)).size).toBe(theirs.length)
    const all = sortFaults(now, theirs).on
    expect(all.filter((f) => f.key === key).map((f) => f.group)).toEqual(['test'])
    expect(all.filter((f) => f.kind === 'c:irLE')).toEqual([])
  })

  it('is asked about twice where the job and a certificate have two figures for one circuit, and each is answered for by itself', () => {
    const p = buildDemo()
    const c = p.circuits[0]
    c.test = { ...c.test, irLE: 0.2 }
    p.certificates = [{ ...newCertificate('eicr', p, S), id: '1' }]
    const low = (x: Project) => sortFaults(x, list(x))
    const on = (x: Project) => low(x).on.filter((f) => /:irLE$/.test(f.key)).map((f) => f.key)
    const same = still(p)
    expect(on(same)).toEqual([`t:${c.id}:irLE`])
    // tested again, and written down on the certificate alone
    const row = boards(p.certificates[0].data).flatMap((b, i) => b.circuits.flatMap((r, k) => (r.cid === c.id ? [{ b, i, k, no: r.no }] : [])))[0]
    const apart = produce(same, (d) => void (boards(d.certificates[0].data)[row.i].circuits[row.k].irLE = '0.7'))
    const its = `t:1:${row.b.id}:${row.no}:irLE`
    expect(on(apart)).toEqual([`t:${c.id}:irLE`, its])
    expect(low(apart).on.find((f) => f.key === its)).toMatchObject({ circuitId: c.id, cert: { id: '1' }, level: 'warn' })
    // one after the other, and neither brings the other back
    const one = produce(apart, (d) => tickFaults(d, low(apart).on.filter((f) => f.key === `t:${c.id}:irLE`), 'Sam Carter', 'The meter was in circuit'))
    expect(on(one)).toEqual([its])
    const both = produce(one, (d) => tickFaults(d, low(one).on.filter((f) => f.key === its), 'Sam Carter', 'An old immersion'))
    expect(on(both)).toEqual([])
    expect(Object.keys(both.certificates[0].checked!)).toEqual([its])
    const check = lookOver(FORM.eicr, both.certificates[0], both, TODAY)
    expect(check.open.filter((r) => r.code === 'irLE')).toEqual([])
    expect(check.fine.filter((r) => r.code === 'irLE').map((r) => r.was!.why)).toEqual(['An old immersion'])
  })

  it('is gone over again only where something that it goes by has changed', () => {
    const p = still(kept(cert('1', 'eicr', over), cert('2', 'eic', over)))
    const [one, two] = [list(p), list(p)]
    expect(two.every((f, i) => f === one[i])).toBe(true)
    // what is said back to something, or written on the job, has none of it gone through again
    const noted = produce(p, (d) => void (d.checked = { x: { at: '', title: '', text: '' } }))
    expect(list(noted).every((f, i) => f === one[i])).toBe(true)
    // one of them is changed: the other is as it was
    const changed = produce(p, (d) => void (d.certificates[1].data.ze = '0.9'))
    const after = list(changed)
    expect(after.filter((f) => f.cert!.id === '1').every((f) => one.includes(f))).toBe(true)
    expect(after.filter((f) => f.cert!.id === '2').some((f) => one.includes(f))).toBe(false)
    // and another day, another company or another number brings all of it up afresh
    expect(certFaults(p, S.company, '2027-03-11').some((f) => one.includes(f))).toBe(false)
    expect(list(produce(p, (d) => void (d.certificates[1].number = 'X-1'))).filter((f) => f.kind === 'c:number-twice')).toHaveLength(2)
  })

  it('goes over an extra sheet again when the one that it goes with has changed, and over no other for that', () => {
    const p = still(kept(cert('1', 'eicr', over), cert('2', 'sheet-comments', { belongsTo: 'X-1' })))
    const one = list(p)
    const of = (id: string, all: typeof one) => all.filter((f) => f.cert!.id === id)
    expect(of('2', one).length).toBeGreaterThan(0)
    const finished = list(produce(p, (d) => void (d.certificates[0].status = 'complete')))
    expect(of('2', finished).some((f) => one.includes(f))).toBe(false)
    const written = list(produce(p, (d) => void (d.certificates[1].data.siteAddress = '1 The Mews')))
    expect(of('1', written).every((f) => one.includes(f))).toBe(true)
  })

  it('is the very same list for whoever asks, so that what hangs on it is worked out once', () => {
    const p = still(kept(cert('1', 'eicr', over), cert('2', 'eic', over)))
    const one = list(p)
    expect(list(p)).toBe(one)
    // the details of another firm are put together afresh each time that they are asked for
    expect(certFaults(p, { ...S.company }, TODAY)).toBe(one)
    // the AI asks for the job by itself as well, and that takes nothing from the page that has all of it
    const [all, alone] = [sortFaults(p, one), sortFaults(p)]
    expect(alone).not.toBe(all)
    expect(sortFaults(p, one)).toBe(all)
    expect(sortFaults(p)).toBe(alone)
    expect(certFaults(p, { ...S.company, name: 'Another firm' }, TODAY)).not.toBe(one)
    expect(certFaults(p, S.company, '2027-03-11')).not.toBe(one)
  })

  it('goes by nothing of the job that is named as standing apart from it, on any form there is', () => {
    const p = buildDemo()
    const c = p.circuits[0]
    c.test = { ...c.test, irLE: 0.2 }
    for (const formId of Object.keys(FORM)) p.certificates.push({ ...newCertificate(formId, p, S), id: formId })
    const [read, ofOthers] = [new Set<string>(), new Set<string>()]
    const watch = <T extends object>(x: T, into: Set<string>): T => new Proxy(x, { get: (o, k) => (typeof k === 'string' && into.add(k), Reflect.get(o, k)) })
    const now = still(p)
    // its own it may read as it likes: it is gone over again whenever that changes
    for (const x of now.certificates) lookOver(FORM[x.formId], x, watch({ ...now, certificates: now.certificates.map((o) => (o === x ? o : watch(o, ofOthers))) } as Project, read), TODAY, S.company)
    // what has been said back is laid over the answer by the list itself, and never changes what there is to say. What is put away
    // is read with the sums of a circuit, for its design checks: a certificate asks those only for the readings
    expect([...read].filter((k) => APART.has(k)).sort()).toEqual(['away', 'certificates', 'checked'])
    // and of the others only what has them all gone over again
    expect([...ofOthers].sort()).toEqual(['file', 'formId', 'from', 'id', 'number', 'replaces'])
  })

  it('puts what several certificates say in the very same words on one card', () => {
    const p = kept(cert('1', 'eicr', over), cert('2', 'eicr', over))
    const cards = cardsOf(sortFaults(p, list(p)).on.filter((f) => f.kind === 'c:zs'))
    expect(cards.map((c) => c.all.map((f) => f.cert!.id))).toEqual([['1', '2']])
    expect(kindSaid(cards[0].all[0])).toBe('Zs over the limit')
  })

  it('has nothing left to say of one once it has been issued', () => {
    const p = kept(cert('1', 'eicr', over))
    const done = produce(still(p), (d) => issueCert(d, '1', S, FORM.eicr, []))
    expect(list(done)).toEqual([])
  })
})

describe('coming to the box that something is about', () => {
  const p = kept(cert('1', 'eicr', { boards: board([{ zs: '5.2' }, { ka: '3' }, { ka: '3' }]), obs: [{ code: 'C2', text: 'Loose', where: 'Hall', item: '5.18' }], ze: '0.12' }))
  const [c] = p.certificates
  const look = lookOver(FORM.eicr, c, p, TODAY)

  it('goes to the row of the check that says so, at the place that it has in the list', () => {
    for (const f of list(p)) {
      const to = broughtFor(FORM.eicr, look, { key: f.cert!.row ?? f.key, at: f.cert!.at })!
      expect(to, f.key).toBeTruthy()
      expect(to.row.field, f.key).toBe(f.cert!.at)
      // one that waits for an answer is gone through with the rest of them from there
      expect(to.i >= 0, f.key).toBe(f.level !== 'info' || f.kind === 'c:gaps')
      if (to.i >= 0) expect(look.open[to.i].section).toBe(to.row.section)
    }
  })

  it('goes to the circuit that was asked for where one line is said of several', () => {
    const many = look.open.find((r) => r.each)
    const all = many ? many.each! : []
    for (const r of all) expect(broughtFor(FORM.eicr, look, { key: r.key })).toEqual({ row: { ...many, field: r.field }, i: look.open.indexOf(many!) })
  })

  it('goes to an observation by its place, and nowhere for what has been put right since', () => {
    expect(broughtFor(FORM.eicr, look, { at: 'obs:0' })).toMatchObject({ i: -1, row: { section: FORM.eicr.sections.find((s) => s.kind === 'observations')!.id, field: 'obs:0' } })
    expect(broughtFor(FORM.eicr, look, { key: 'q:1:ze:gone', at: 'ze' })).toBeUndefined()
  })
})
