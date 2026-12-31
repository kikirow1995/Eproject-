import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate } from './autofill'
import { unsaid } from './boardAsks'
import { checkCertificate, quickFixes } from './check'
import { PICKS, pickId } from './forms'
import { issueCert, amendCert } from './life'
import { choose, itemsOf, leftIn, recordRest } from './lists'
import { isSheet } from './names'
import { gapsOn, nameOn, nextStep, quickSteps, putUsual, stepAt, stillUsual, takeOutUsual, fillUsual, isPlain, type Step } from './quickSteps'
import { askedFor, askKey, blank, boards, chkKey, CIRCUIT_COLS, isCode, mayBeUnsigned, NA_COLS, partsOn, RESULT_COLS, rolesOn, rowsOf, saidRows, sigKey, str, tblKey, type FieldDef, type FormDef, type Row } from './schema'
import { isResult, newLine } from './tables'

const start = defaultSettings()
const S = { ...start, company: { ...start.company, name: 'Carter Electrical', address: '1 High Street', registration: 'NIC1' }, instruments: { ...start.instruments, mft: 'MFT 1' } }
const TODAY = '2026-12-29'

/** A certificate as it is when the quick way through it is opened. */
const begun = (pick: string, p: Project): Certificate => {
  const c = newCertificate(pick, p, S)
  putUsual(PICKS.find((f) => pickId(f) === pick)!, c)
  return c
}

/** Something that could be said in a box, for the ones that are read by the check. */
const SAID: Record<string, string> = { ze: '0.24', ipf: '1.1', zs: '0.6', maxZs: '1.37', r1r2: '0.3', r2: '0.2', ringR1: '0.4', ringRn: '0.4', ringR2: '0.6', irLL: '>999', irLE: '>999', irV: '500', rcdMs: '24', rcdIdn: '30', polarity: 'Yes', nextInspectionDate: '2031-12-29' }
const answer = (f: FieldDef, form: FormDef, data: Record<string, unknown>): unknown => {
  if (SAID[f.id]) return SAID[f.id]
  if (f.id === 'overall') return form.assess?.(data).level === 'bad' ? 'UNSATISFACTORY' : 'SATISFACTORY'
  if (isPlain(f)) return true
  if (f.type === 'date') return /^next/.test(f.id) ? '2027-12-29' : TODAY
  if (f.options?.some(Boolean)) return f.options.find(Boolean)
  return 'As found'
}

/** Do what a step asks, as somebody would. */
function doIt(x: Step, form: FormDef, c: Certificate) {
  const d = c.data
  for (const b of x.boxes) if (b.asked && b.empty && (blank(d[b.f.id]) || isPlain(b.f))) d[b.f.id] = answer(b.f, form, d)
  for (const s of partsOn(form, d).filter((y) => x.parts.includes(y.id))) {
    if (x.kind === 'circuits' && !boards(d).some((b) => b.circuits.length)) d.boards = [{ id: 'b', f: { name: 'DB1' }, circuits: [{ no: '1', desc: 'Sockets', bs: 'BS EN 60898', type: 'B', rating: '32', live: '2.5', cpc: '1.5', maxZs: '1.37' }] }]
    if (x.kind === 'circuits') d.boards = boards(d).map((b) => ({ ...b, circuits: b.circuits.map((r) => ({ ...r, bs: r.bs || 'BS EN 60898', rating: r.rating || '6', live: r.live || '1.5', cpc: r.cpc || '1.0', desc: r.desc || 'Lights' })) }))
    if (x.kind === 'readings')
      d.boards = boards(d).map((b) => ({ ...b, f: { ...b.f, ...Object.fromEntries(unsaid(b).map((k) => [k, 'N/A'])), zdb: b.f.zdb || '0.2', ipf: b.f.ipf || '1.2', polarity: b.f.polarity || 'Yes', phaseSeq: b.f.phaseSeq || 'Yes', spdStatus: b.f.spdStatus || 'Operational' }, circuits: b.circuits.map((r) => ({ ...Object.fromEntries(CIRCUIT_COLS.filter((k) => RESULT_COLS.has(k.id) && k.id !== 'remarks').map((k) => [k.id, r[k.id] || (NA_COLS.has(k.id) ? 'N/A' : k.id === 'pol' ? '✓' : k.id === 'irV' ? '500' : k.id.startsWith('ir') ? '>999' : '0.3')])), ...Object.fromEntries(Object.entries(r).filter(([, v]) => v)) })) }))
    if (s.kind === 'checklist') {
      if (s.pick) choose(d, s, itemsOf(s, d)[0].no, true)
      else recordRest(d, s, itemsOf(s, d))
      for (const i of itemsOf(s, d)) if (i.asks && blank(d[askKey(s.id, i.no)])) d[askKey(s.id, i.no)] = 'As found'
    }
    // an extra sheet is only begun by somebody who has something to put on it
    if (s.kind === 'observations' && isSheet(form.id)) d.obs = [{ code: 'C3', text: 'As found', where: 'Hall', item: '' }]
    if (s.kind === 'table' && ((x.kind === 'table' && !x.tables.includes(s.id)) || isSheet(form.id))) {
      const was = rowsOf(s, d)
      const lines = saidRows(s, d).length ? was : [{ ...(was[0] ?? newLine(s)), ...Object.fromEntries(s.columns.filter((k) => k.id !== s.numbered && !k.type && blank(was[0]?.[k.id])).map((k) => [k.id, 'One'])) }, ...was.slice(1)]
      d[tblKey(s.id)] = lines.map((r) => ({ ...r, ...Object.fromEntries(gapsOn(s, r).map((k) => [k.id, k.type === 'date' ? TODAY : k.type === 'tick' ? '✓' : (k.options?.find((o) => /^(pass|done|yes)/i.test(o)) ?? k.options?.find(Boolean) ?? 'As found')])) }))
    }
    if (s.kind === 'signatures' && x.kind === 'sign') for (const r of rolesOn(s, d)) if (!mayBeUnsigned(r)) for (const [k, v] of [['name', 'Sam Carter'], ['signature', 'data:,'], ['date', TODAY]]) d[sigKey(r.id, k)] ||= v
  }
}

const jobs: [string, () => Project][] = [['a house that is drawn', buildDemo], ['a job with nothing in it', () => newProject('Test')]]

describe.each(jobs)('the steps through a certificate on %s', (_, make) => {
  const p = make()
  it.each(PICKS.map((f) => [pickId(f), f] as const))('%s: in the order of the form, with everything that is not answered in one of them and no more', (pick, form) => {
    const c = begun(pick, p)
    const steps = quickSteps(form, c, p, S)
    const { data } = c
    expect(new Set(steps.map((x) => x.id)).size).toBe(steps.length)
    // who and where comes first; what was found comes after what it is found by, and what it came to is at the end
    expect(steps[0].id).toBe('who')
    expect(steps.slice(-2).map((x) => x.kind)).toEqual(['look', 'sign'])
    const at = (id: string) => form.sections.findIndex((x) => x.id === id)
    const middle = steps.filter((x) => ['boxes', 'circuits', 'readings', 'list', 'table'].includes(x.kind)).flatMap((x) => x.parts.map(at))
    expect(middle).toEqual([...middle].sort((a, b) => a - b))
    // a box
    const asked = steps.flatMap((x) => x.boxes.filter((b) => b.asked && b.empty).map((b) => b.f.id))
    const empty = partsOn(form, data).flatMap((s) => (s.kind === 'fields' ? askedFor(s.fields, data).filter((f) => !f.auto && !f.quiet && !isPlain(f) && blank(data[f.id])).map((f) => ({ f, all: s.fields })) : []))
    // one that is only wanted where another says so is there to be found, and is asked for once the other has been answered
    const waits = ({ f, all }: (typeof empty)[number]) => {
      const on = all.find((x) => f.when?.startsWith(`${x.id}!=`))
      // nor is R2 by itself: R1+R2 is, until somebody says that it was R2 they read
      const other = f.id === 'r2' ? all.some((x) => x.id === 'r1r2') : f.id === 'r1r2' && !blank(data.r2)
      return (!!on && blank(data[on.id]) && askedFor(all, data).includes(on)) || other
    }
    const open = empty.filter((x) => !waits(x)).map((x) => x.f.id)
    expect(asked.filter((id) => open.includes(id)).sort()).toEqual([...open].sort())
    expect(empty.filter(waits).filter((x) => asked.includes(x.f.id) || !steps.some((y) => y.boxes.some((b) => b.f.id === x.f.id))).map((x) => x.f.id)).toEqual([])
    expect(asked.filter((id, i) => asked.indexOf(id) !== i)).toEqual([])
    // and never one that is only for the few that need it
    const quiet = new Set(form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.filter((f) => (f.quiet && !f.ask) || f.auto).map((f) => f.id) : [])))
    expect(steps.flatMap((x) => x.boxes.filter((b) => b.asked)).filter((b) => quiet.has(b.f.id))).toEqual([])
    // a list, a table, the circuits, what was found, and everybody who signs
    const of = (kinds: Step['kind'][], id: string) => steps.filter((x) => kinds.includes(x.kind) && x.parts.includes(id)).length
    for (const s of partsOn(form, data)) {
      if (s.kind === 'checklist') {
        expect(of(['list'], s.id), s.id).toBe(1)
        expect(steps.find((x) => x.id === `l:${s.id}`)!.left > 0, s.id).toBe(s.pick ? true : leftIn(s, data).length > 0)
      }
      if (s.kind === 'table') expect(steps.filter((x) => (x.kind === 'table' && x.id === `t:${s.id}`) || x.tables.includes(s.id)).length, s.id).toBe(1)
      // there is nothing to be read before there is a circuit to read it on
      if (s.kind === 'boards') expect([of(['circuits'], s.id), of(['readings'], s.id)]).toEqual([1, boards(data).some((b) => b.circuits.length) ? 1 : 0])
      if (s.kind === 'observations') expect(of(['found'], s.id)).toBe(1)
      if (s.kind === 'signatures') expect(of(['sign'], s.id)).toBe(1)
    }
    // a step is not so long that nobody can see the end of it, but where one part of the form is
    for (const x of steps) if (x.kind === 'boxes' && new Set(x.boxes.filter((b) => b.asked).map((b) => b.sec)).size > 1) expect(x.boxes.filter((b) => b.asked).length, x.id).toBeLessThanOrEqual(6)
  })

  it.each(PICKS.map((f) => [pickId(f), f] as const))('%s: done one after another, there is nothing left out', (pick, form) => {
    const c = begun(pick, p)
    // what a job with a fault in it says is found is somebody's to put right on it
    c.data.obs = []
    for (const k of Object.keys(c.data)) if (isCode(c.data[k])) c.data[k] = ''
    const was = new Set<string>()
    const ids: string[] = []
    let steps = quickSteps(form, c, p, S, { was })
    let i = nextStep(steps, -1)
    for (let n = 0; n < 60 && steps[i].kind !== 'sign'; n++) {
      const x = steps[i]
      ids.push(x.id)
      for (const y of steps) for (const b of y.boxes) if (b.asked) was.add(b.f.id)
      // what is said in one box can bring another
      for (let k = 0; k < 5; k++) {
        doIt(k ? steps[stepAt(steps, x.id)] : x, form, c)
        steps = quickSteps(form, c, p, S, { was })
        if (!steps[stepAt(steps, x.id)].left) break
        for (const y of steps) for (const b of y.boxes) if (b.asked) was.add(b.f.id)
      }
      // the page stays where it was while a step is filled in
      expect(steps.some((y) => y.id === x.id), x.id).toBe(true)
      const now = steps[stepAt(steps, x.id)]
      if (x.kind !== 'look') expect([now.id, now.left], `${x.id}: ${now.says} ${now.boxes.filter((b) => b.asked && b.empty && !b.free).map((b) => b.f.id)}`).toEqual([x.id, 0])
      i = nextStep(steps, stepAt(steps, x.id), new Set(ids))
    }
    doIt(steps[steps.length - 1], form, c)
    expect(new Set(ids).size).toBe(ids.length)
    const left = checkCertificate(form, c, p, TODAY, S.company).filter((r) => !r.pull && !r.say)
    expect(left.filter((r) => /Nothing entered|nothing (entered|has been recorded|is ticked)|no outcome|no name|not signed|no date|is empty|not (filled in|confirmed)|No (overall|earthing|main)|^No |: no /.test(r.text)).map((r) => r.text)).toEqual([])
    expect(quickSteps(form, c, p, S, { was, found: [] }).filter((x) => x.left).map((x) => x.id)).toEqual([])
  })
})

describe('the usual answers', () => {
  it.each(PICKS.map((f) => [pickId(f), f] as const))('%s: are never a reading, a result, a date, a name or a tick', (pick, form) => {
    const p = newProject('Test')
    const c = newCertificate(pick, p, S)
    const before = structuredClone(c.data)
    const { data, put } = fillUsual(form, c)
    // nothing is changed by asking
    expect(c.data).toEqual(before)
    const all = new Map(form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((f) => [f.id, f] as const) : [])))
    for (const [k, v] of Object.entries(data)) {
      const f = all.get(k)
      if (f) {
        expect(blank(before[k]), k).toBe(true)
        expect(v, k).toBe(f.usual)
        expect(['date', 'check'], k).not.toContain(f.type)
        expect(k).not.toMatch(/^(overall|generalCondition|systemOperational|remedialResult|client(Name|Address)|siteAddress|occupier|ze|ipf|zeHow|polarity.*|earthVerified|bondVerified|earthingAdequate|r1r2|zs|irLL|irLE|rcdMs|electrodeRa|mainTime)$/)
      } else if (k.startsWith('chk:')) expect(str(v)).toMatch(/^(N\/A|None)$/)
      else {
        const s = form.sections.find((x) => x.kind === 'table' && tblKey(x.id) === k)
        if (s?.kind !== 'table') throw new Error(k)
        const was = (before[k] as Row[]) ?? []
        ;(v as Row[]).forEach((r, i) => Object.keys(r).forEach((id) => r[id] !== was[i]?.[id] && expect(isResult(s.columns.find((x) => x.id === id)!), `${k} ${id}`).toBe(false)))
      }
    }
    expect(Object.keys(data).filter((k) => k.startsWith('sig:'))).toEqual([])
    expect(new Set(put).size).toBe(put.length)
  })

  const withUsual: FormDef = {
    id: 'pat', title: 'T', short: 'T', prefix: 'T', standard: '', category: 'Appliances', description: '',
    sections: [
      { kind: 'fields', id: 'a', title: 'A. One', fields: [{ id: 'x', label: 'X', type: 'text', usual: 'None' }, { id: 'y', label: 'Y', type: 'choice', options: ['Yes', 'No'], usual: 'No' }, { id: 'z', label: 'Z', type: 'text', usual: 'EN 1', when: 'y=Yes' }, { id: 'overall', label: 'O', type: 'select', options: ['SATISFACTORY'], usual: 'SATISFACTORY' }] },
      { kind: 'checklist', id: 'l', title: 'B. List', outcomes: ['✓', '✗', 'N/A'], items: [{ no: '1', text: 'one' }, { no: '2', text: 'two', usual: 'N/A' }], when: 'y=Yes' },
      { kind: 'table', id: 't', title: 'C. Table', columns: [{ id: 'n', label: 'What' }, { id: 'k', label: 'Kind', usual: 'I' }, { id: 'result', label: 'Result', type: 'select', options: ['Pass', 'Fail'], usual: 'Pass' }] },
    ],
  }
  const one = (data: Record<string, unknown> = {}): Certificate => ({ id: 'c', formId: 'pat', number: 'T-1', status: 'draft', created: '', updated: '', data })

  it('are put in once, over nothing that was said, and come out in one press', () => {
    const c = one({ x: 'Something', 'tbl:t': [{ n: 'Kettle' }, { n: 'Drill', k: 'II' }] })
    putUsual(withUsual, c)
    expect(c.data).toEqual({ x: 'Something', y: 'No', 'tbl:t': [{ n: 'Kettle', k: 'I' }, { n: 'Drill', k: 'II' }] })
    expect(stillUsual(withUsual, c).map((x) => `${x.label}: ${x.says}`)).toEqual(['Y: No', 'Kind: I'])
    // a part that comes on to it later has its own put in then
    c.data.y = 'Yes'
    putUsual(withUsual, c)
    expect([c.data.z, c.data[chkKey('l', '1')], c.data[chkKey('l', '2')]]).toEqual(['EN 1', undefined, 'N/A'])
    expect(stillUsual(withUsual, c).map((x) => x.key)).toEqual(['z', 'chk:l:2', 'tbl:t:0:k'])
    // one that has been emptied is not filled in again
    c.data.z = ''
    putUsual(withUsual, c)
    expect(c.data.z).toBe('')
    takeOutUsual(withUsual, c)
    expect(c.data).toMatchObject({ x: 'Something', y: 'Yes', z: '', [chkKey('l', '2')]: '', 'tbl:t': [{ n: 'Kettle', k: '' }, { n: 'Drill', k: 'II' }] })
    putUsual(withUsual, c)
    expect(stillUsual(withUsual, c)).toEqual([])
    expect(blank(c.data[chkKey('l', '2')])).toBe(true)
  })

  it('are not kept with one that has gone out', () => {
    const p = newProject('Test')
    const form = PICKS.find((f) => f.id === 'danger')!
    const c = newCertificate('danger', p, S)
    c.usual = { put: ['x'] }
    p.certificates = [c]
    issueCert(p, c.id, S, form)
    expect(p.certificates[0].usual).toBeUndefined()
    expect(amendCert(p, c.id)!.usual).toBeUndefined()
  })
})

describe('going from one step to the next', () => {
  const at = (id: string, x: Partial<Step> = {}): Step => ({ id, kind: 'boxes', title: id, parts: [id.slice(2)], boxes: [], tables: [], left: 0, says: '', done: true, look: false, ...x })
  const steps = [at('who'), at('b:a', { done: false, left: 2 }), at('b:b'), at('o:c', { look: true }), at('sign', { kind: 'sign', done: false })]
  it('passes over what is done, but stops once where there is something to see', () => {
    expect(nextStep(steps, -1)).toBe(1)
    expect(nextStep(steps, 1)).toBe(3)
    expect(nextStep(steps, 1, new Set(['o:c']))).toBe(4)
    expect(nextStep(steps, 4)).toBe(4)
  })
  it('stays where it was, or goes to whichever step has taken over that part', () => {
    expect(stepAt(steps, 'b:b')).toBe(2)
    expect(stepAt([at('who'), at('b:a', { parts: ['a', 'b'] })], 'b:b')).toBe(1)
    expect(stepAt(steps, 'b:gone')).toBe(0)
  })
})

describe('what a box is called', () => {
  it('says whose telephone it is and which address, where the heading it is under on the form is not there', () => {
    const bare = PICKS.flatMap((form) => form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.map((f) => `${pickId(form)}: ${nameOn(form, f)}`) : []))).filter((x) => /: (name|address|telephone|mobile|email|which is by)$/i.test(x))
    expect(bare).toEqual([])
    const of = (pick: string, ...ids: string[]) => {
      const form = PICKS.find((f) => pickId(f) === pick)!
      return form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).filter((f) => ids.includes(f.id)).map((f) => nameOn(form, f))
    }
    expect(of('eicr', 'clientName', 'clientPhone', 'clientEmail', 'clientAddress')).toEqual(['Client', 'Client telephone', 'Client email', 'Client address'])
    expect(of('sseg', 'clientName', 'clientPhone', 'ownerPhone')).toEqual(['Customer', 'Customer telephone', 'Owner telephone'])
    expect(of('danger', 'clientName', 'clientAddress', 'clientPhone', 'siteAddress')).toEqual(['Client or person responsible', 'Their telephone', 'Their address', 'Installation address'])
  })
})

describe('an answer of “Other”', () => {
  const asks = PICKS.flatMap((form) => form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields.filter((f) => f.when?.endsWith('=Other')).map((f) => [pickId(form), f.id, f.when!.slice(0, -'=Other'.length), form] as const) : [])))
  it.each(asks)('%s: %s is asked beside its question once that is the answer, and not before', (pick, id, question, form) => {
    const c = begun(pick, newProject('Test'))
    const steps = () => quickSteps(form, c, newProject('Test'), S)
    const at = (box: string) => steps().find((x) => x.boxes.some((b) => b.f.id === box))
    c.data[question] = ''
    expect(at(id)?.boxes.some((b) => b.f.id === id && b.asked) ?? false).toBe(false)
    // nothing that is being answered goes to another step for it
    const where = () => steps().map((x) => [x.id, x.boxes.filter((b) => !b.f.when?.startsWith(question)).map((b) => b.f.id)])
    c.data[question] = form.sections.flatMap((s) => (s.kind === 'fields' ? s.fields : [])).find((f) => f.id === question)!.options!.find((o) => o && o !== 'Other')
    const was = where()
    c.data[question] = 'Other'
    expect(where()).toEqual(was)
    const box = () => at(id)!.boxes.find((b) => b.f.id === id)!
    expect([at(id)!.id, box().asked, box().empty]).toEqual([at(question)!.id, true, true])
    // and it stays there, to be read and changed
    c.data[id] = 'Something else'
    expect([box().asked, box().empty]).toEqual([true, false])
  })
})

describe('what is not known until later', () => {
  it('has a step of its own, for whoever comes back to it to find', () => {
    const p = newProject('Test')
    const form = PICKS.find((f) => f.id === 'isolation')!
    const c = begun('isolation', p)
    const steps = quickSteps(form, c, p, S)
    const own = steps.find((x) => x.boxes.some((b) => b.f.id === 'isoRestoredTime'))!
    expect([own.title, own.parts, own.done]).toEqual(['Restoration', ['restore'], false])
    // everything else about it has been filled in: it is where the page opens the next day
    const was = new Set<string>()
    for (const x of steps) if (x !== own && x.kind !== 'sign') doIt(x, form, c)
    const now = quickSteps(form, c, p, S, { was })
    expect(now[nextStep(now, -1, new Set(now.map((x) => x.id)))].title).toBe('Restoration')
  })
  it('is not done by a press for everything else: the day beside a name is the day that they sign', () => {
    const p = newProject('Test')
    const form = PICKS.find((f) => pickId(f) === 'eic')!
    const c = begun('eic', p)
    c.data[sigKey('design', 'name')] = 'Sam Carter'
    const signs = form.sections.filter((x) => x.kind === 'signatures').map((x) => x.id)
    const dates = (d: Record<string, unknown>) => Object.keys(d).filter((k) => /^sig:.*:date$/.test(k) && !blank(d[k]))
    expect(dates(quickFixes(form, c, p, TODAY).data)).toEqual(['sig:design:date'])
    const q = quickFixes(form, c, p, TODAY, signs)
    expect([dates(q.data), q.done.filter((x) => /dated/.test(x))]).toEqual([[], []])
  })
})

describe('an amendment', () => {
  it('asks first why it is made', () => {
    const p = newProject('Test')
    const form = PICKS.find((f) => f.id === 'danger')!
    const c = begun('danger', p)
    // what has been asked stays where it was asked
    const was = new Set(quickSteps(form, c, p, S).flatMap((x) => x.boxes.filter((b) => b.asked).map((b) => b.f.id)))
    const first = (x: Certificate) => quickSteps(form, x, p, S, { was })[0]
    doIt(first(c), form, c)
    expect(first(c).done).toBe(true)
    const again = first({ ...c, rev: 1 })
    expect([again.done, again.left, again.says]).toEqual([false, 1, 'Why it is changed'])
    expect(first({ ...c, rev: 1, reason: 'The date was wrong' }).done).toBe(true)
  })
})
