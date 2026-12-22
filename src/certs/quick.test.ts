import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate } from './autofill'
import { FORM } from './forms'
import { issueCert } from './life'
import { applyPull, planPull } from './merge'
import { blanksBelow, fillBlanks, fillDown, gapsIn, nextTick, offered, tickKey, tidy } from './quick'
import { attention, isStale, outcomeOf, registerCsv, registerRow } from './register'
import { boards, chkKey, CIRCUIT_COLS } from './schema'

const col = (id: string) => CIRCUIT_COLS.find((c) => c.id === id)!
const job = (): Project => ({ ...buildDemo(), certificates: [] })

describe('quick scheduling', () => {
  it('fills down into empty boxes only', () => {
    const rows = [{ irLE: '>999' }, { irLE: '' }, { irLE: 'LIM' }, { irLE: '' }]
    expect(blanksBelow(rows, 0, 'irLE')).toBe(2)
    expect(fillDown(rows, 0, 'irLE').map((r) => r.irLE)).toEqual(['>999', '>999', 'LIM', '>999'])
    expect(fillDown(rows, 1, 'irLE')).toEqual(rows)
    expect(fillBlanks([{ polarity: '' }, { polarity: '✗' }], 'polarity', '✓')).toEqual([{ polarity: '✓' }, { polarity: '✗' }])
  })

  it('steps a tick box through its marks, by tap or by key', () => {
    let v = ''
    const seen: string[] = []
    for (let i = 0; i < 5; i++) seen.push((v = nextTick(v)))
    expect(seen).toEqual(['✓', '✗', 'N/A', 'LIM', ''])
    expect([tickKey('y'), tickKey('X'), tickKey('n'), tickKey('l'), tickKey('Delete'), tickKey('q')]).toEqual(['✓', '✗', 'N/A', 'LIM', '', undefined])
  })

  it('writes marks one way however they were typed, and leaves readings alone', () => {
    expect(tidy(col('irLE'), '999+')).toBe('>999')
    expect(tidy(col('zs'), 'lim')).toBe('LIM')
    expect(tidy(col('zs'), 'n/a')).toBe('N/A')
    expect(tidy(col('zs'), '0,85')).toBe('0.85')
    expect(tidy(col('desc'), 'Lights, landing')).toBe('Lights, landing')
  })

  it('offers what the schedule already uses, but never a reading', () => {
    expect(offered(col('bs'), [{ bs: 'BS EN 60947-2' }], ['BS 1361'])).toEqual(expect.arrayContaining(['BS EN 60898', 'BS EN 60947-2', 'BS 1361']))
    expect(offered(col('zs'), [{ zs: '0.61' }], ['0.44'])).toEqual(['LIM', 'N/A'])
  })

  it('asks for R1+R2 or R2, not both, and nothing of a spare way', () => {
    const full = Object.fromEntries(CIRCUIT_COLS.map((c) => [c.id, 'x']))
    expect(gapsIn(full)).toBe(0)
    expect(gapsIn({ ...full, r1r2: '' })).toBe(0)
    expect(gapsIn({ ...full, r1r2: '', r2only: '' })).toBe(1)
    expect(gapsIn({ desc: 'Spare' })).toBe(0)
  })
})

describe('pulling into a certificate already written on', () => {
  it('fills blanks, lists what differs, and changes that only when it is chosen', () => {
    const p = job()
    const s = defaultSettings()
    const c = newCertificate('eic', p, s)
    const row = boards(c.data)[0].circuits[0]
    row.zs = '0.99'
    row.remarks = 'Typed by hand'
    const cid = row.cid
    const q: Project = { ...p, circuits: p.circuits.map((x) => (x.id === cid ? { ...x, test: { ...x.test, zs: 0.42, irLE: 210 } } : x)) }
    expect(isStale(p, c)).toBe(false)
    expect(isStale(q, c)).toBe(true)
    const plan = planPull(FORM.eic, c, q, s)
    const at = plan.diffs.findIndex((d) => d.at.kind === 'cell' && d.at.col === 'zs' && d.from === '0.99')
    expect(plan.diffs[at].to).toBe('0.42')

    const none = structuredClone(c) as Certificate
    applyPull(none, FORM.eic, plan, { diffs: new Set(), added: true, gone: false, tables: true, obs: true }, q, s)
    expect(boards(none.data)[0].circuits[0]).toMatchObject({ zs: '0.99', remarks: 'Typed by hand' })
    expect(isStale(q, none)).toBe(false)

    const took = structuredClone(c) as Certificate
    applyPull(took, FORM.eic, plan, { diffs: new Set([at]), added: true, gone: false, tables: true, obs: true }, q, s)
    expect(boards(took.data)[0].circuits[0]).toMatchObject({ zs: '0.42', remarks: 'Typed by hand' })
  })
})

describe('the register', () => {
  it('gives the next inspection, what is overdue, and a list a spreadsheet can open', () => {
    const p = job()
    const s = defaultSettings()
    const c = newCertificate('eic', p, s)
    c.data.nextInspection = '5 years'
    p.certificates = [c]
    issueCert(p, c.id, s, FORM.eic, [], '2020-03-01')
    const row = registerRow(p, c, '2026-01-01')!
    expect(row.due).toBe('2025-03-01')
    expect(row.state).toBe('overdue')
    expect(attention(p, c, '2026-01-01')).toContain('Next inspection overdue')
    p.name = '=HYPERLINK("x")'
    const csv = registerCsv([row])
    expect(csv.split('\r\n')).toHaveLength(2)
    // text that a spreadsheet would run is kept as text
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  })

  it('never calls a report satisfactory with a C1, C2 or FI on it, whatever was chosen', () => {
    const c = newCertificate('eicr', job(), defaultSettings())
    c.data.overall = 'SATISFACTORY'
    c.data.obs = [{ code: 'C2', text: 'No RCD', where: '', item: '' }]
    expect(outcomeOf(FORM.eicr, c)).toEqual({ label: 'UNSATISFACTORY', cls: 'bad' })
  })

  it('does not call a report satisfactory before the inspection is done', () => {
    const p = job()
    p.observations = []
    const c = newCertificate('eicr', p, defaultSettings())
    expect(FORM.eicr.assess!(c.data).level).toBe('none')
    expect(outcomeOf(FORM.eicr, c)).toBeUndefined()
    c.data.overall = 'SATISFACTORY'
    expect(outcomeOf(FORM.eicr, c)).toBeUndefined()
    const sec = FORM.eicr.sections.find((s) => s.kind === 'checklist')!
    const items = sec.kind === 'checklist' ? sec.items.filter((i) => !i.head) : []
    c.data[chkKey(sec.id, items[0].no)] = '✓'
    expect(FORM.eicr.assess!(c.data).level).toBe('ok')
    expect(outcomeOf(FORM.eicr, c)).toBeUndefined()
    for (const i of items) c.data[chkKey(sec.id, i.no)] = '✓'
    expect(outcomeOf(FORM.eicr, c)).toEqual({ label: 'SATISFACTORY', cls: 'ok' })
  })
})
