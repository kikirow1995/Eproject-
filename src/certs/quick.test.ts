import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { newCertificate } from './autofill'
import { FORM, FORMS } from './forms'
import { issueCert } from './life'
import { applyPull, planPull, rescope, startAfresh, startTicked, type PullOpts, type Take } from './merge'
import { blanksBelow, fillBlanks, fillDown, gapsIn, nextTick, offered, tickKey, tidy } from './quick'
import { attention, isStale, outcomeOf, registerCsv, registerRow } from './register'
import { boards, chkKey, CIRCUIT_COLS, observations, rows, type Row } from './schema'
import { offers } from './tables'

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
    // a thousand megohms is not one of them
    expect(['1,000', '>1,000', '0,500', '1,5'].map((v) => tidy(col('irLE'), v))).toEqual(['1000', '>1000', '0.500', '1.5'])
    expect(tidy(col('desc'), 'Lights, landing')).toBe('Lights, landing')
  })

  it('offers what the schedule already uses, but never a reading', () => {
    expect(offered(col('bs'), [{ bs: 'BS EN 60947-2' }], ['BS 1361'])).toEqual(expect.arrayContaining(['BS EN 60898', 'BS EN 60947-2', 'BS 1361']))
    expect(offered(col('zs'), [{ zs: '0.61' }], ['0.44'])).toEqual(['LIM', 'N/A'])
    // the RCD in an RCBO is the same device, so its number and its rating are the ones beside it
    const rcbo = { bs: '61009', rating: '32' }
    expect([offered(col('rcdRating'), [], [], rcbo), offered(col('rcdBs'), [], [], rcbo)]).toEqual([['32', 'N/A'], ['61009', 'N/A']])
    expect(offered(col('rcdRating'), [], [], { bs: '60898', rating: '32' })).toEqual(['63', '80', '100', 'N/A'])
    expect(offered(col('rcdRating'), [], [], { bs: '61009', rating: '' })).toEqual(['63', '80', '100', 'N/A'])
  })

  it('offers the ratings and types that go with the standard beside them', () => {
    const by = (id: string, bs: string) => offered(col(id), [], [], { bs })
    expect(by('rating', 'BS EN 60898')).toEqual(offered(col('rating'), []))
    expect(by('rating', 'BS 3036')).toEqual(['5', '15', '20', '30', '45'])
    expect(by('rating', 'BS 1361')).toEqual(['5', '15', '20', '30', '45'])
    expect(by('rating', 'BS 3871')).toEqual(expect.arrayContaining(['5', '15', '30', '32', '45']))
    expect([by('type', 'BS 3871'), by('type', 'BS 3036'), by('type', 'BS 88-3')]).toEqual([['1', '2', '3', '4'], ['N/A'], ['gG']])
    // written short, as they are on a certificate from another app, they are the same devices
    expect([by('type', '3871'), by('type', '3036'), by('type', '88-2'), by('rating', '3036')]).toEqual([['1', '2', '3', '4'], ['N/A'], ['gG'], ['5', '15', '20', '30', '45']])
  })

  it('offers a breaker or an RCBO only a letter that it can have, and its RCD the ones that an RCD can have', () => {
    const by = (id: string, bs: string) => offered(col(id), [], [], { bs })
    for (const bs of ['BS EN 60898', '60898', 'BS EN 61009', '61009', '61009-1', 'BS EN 62606']) expect(by('type', bs), bs).toEqual(['B', 'C', 'D'])
    expect(by('type', 'BS EN 60947-2')).not.toContain('gG')
    // with nothing beside it, it could be either
    expect(by('type', '')).toEqual(['B', 'C', 'D', 'gG'])
    expect([...by('rcdType', '61009')].sort()).toEqual(['A', 'AC', 'B', 'F', 'N/A'])
  })

  it('takes nothing from the other lines where the device beside a box settles what is in it', () => {
    const others = [{ bs: '61009', type: 'A', rating: '32', rcdBs: '61009', rcdRating: '32' }, { bs: '3036', type: 'N/A', rating: '30', rcdBs: '61008', rcdRating: '63' }]
    const on = (id: string, row: Row) => offers(col(id), [...others, row], ['61008'], row)
    // four RCBOs down as type A are no reason to offer A for the fifth, nor a letter for a fuse
    expect(on('type', { bs: 'BS EN 61009', type: '' })).toEqual(['B', 'C', 'D'])
    expect([on('type', { bs: '3036', type: '' }), on('type', { bs: '88-3', type: '' })]).toEqual([['N/A'], ['gG']])
    expect([on('rcdRating', { bs: '61009', rating: '20' }), on('rcdBs', { bs: '61009', rating: '20' })]).toEqual([['20', 'N/A'], ['61009', 'N/A']])
    // where nothing settles it, what the certificate uses is still there, but for the letter of an RCD
    expect(on('type', { bs: '', type: '' })).toEqual(['B', 'C', 'D', 'gG', 'N/A'])
    expect(on('rcdBs', { bs: '60898', rating: '20' })).toContain('61008')
  })

  it('offers the type of a light in the words of its own column, and never the letters of a breaker', () => {
    for (const f of FORMS) for (const s of f.sections) if (s.kind === 'table') for (const c of s.columns) if (c.id === 'type') expect(offers(c, [], [], {}), `${f.id} ${s.id}`).toEqual((c.options ?? []).filter(Boolean))
    // on a certificate from before it had any
    expect(offered({ id: 'type', label: 'Type' }, [])).toEqual([])
    expect(offers({ id: 'type', label: 'Type' }, [{ type: 'Bulkhead' }, {}], [], {})).toEqual(['Bulkhead'])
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

describe('what a pull does when the job has changed (bugs 3, 4, 5, 8, 9, 14 and 15)', () => {
  const s = defaultSettings()
  /** Press Pull with whatever is ticked to start with. */
  const pull = (c: Certificate, p: Project, more: Partial<Take> = {}, opts?: PullOpts) => {
    const form = FORM[c.formId]
    const plan = planPull(form, c, p, s, opts)
    applyPull(c, form, plan, { diffs: startTicked(plan), added: true, gone: true, tables: true, obs: true, ...more }, p, s, opts)
    return plan
  }
  const change = (p: Project, fn: (q: Project) => void): Project => {
    const q = structuredClone(p)
    fn(q)
    return q
  }
  const row = (c: Certificate, cid: string) => boards(c.data).flatMap((b) => b.circuits).find((r) => r.cid === cid)!

  it('3: changing what it covers rewrites the app’s own description, and leaves one written by hand', () => {
    const p = job()
    const c = newCertificate('eic', p, s)
    expect(c.data.workType).toBe('New installation')
    const one = p.circuits[0]
    rescope(c, FORM.eic, p, s, [one.id])
    expect(c.data.workType).toBe('Addition to an existing installation')
    expect(String(c.data.extent)).toContain(one.name)
    expect(boards(c.data)).toHaveLength(1)
    // and it is not then said to be out of date
    expect(isStale(p, c)).toBe(false)
    c.data.extent = 'My own words'
    rescope(c, FORM.eic, p, s, undefined)
    expect(c.data.extent).toBe('My own words')
    // listed after a change of what it is for, and not otherwise
    expect(planPull(FORM.eic, c, p, s).diffs.some((d) => d.at.kind === 'field' && d.at.id === 'extent')).toBe(false)
    const d = planPull(FORM.eic, c, p, s, { worded: true }).diffs.find((x) => x.at.kind === 'field' && x.at.id === 'extent')
    expect(d?.on).toBeFalsy()
    expect(d?.from).toBe('My own words')
  })

  it('4: clears the N/A when an RCD has been fitted, or a radial made a ring', () => {
    const p = change(job(), (q) => {
      const c = q.circuits[0]
      Object.assign(c, { kind: 'radial', rcd: false, test: {} })
      q.boards.find((b) => b.id === c.boardId)!.mainType = 'switch'
    })
    const id = p.circuits[0].id
    const c = newCertificate('eic', p, s)
    expect(row(c, id).rcdMs).toBe('N/A')
    const q = change(p, (x) => void Object.assign(x.circuits[0], { rcd: true, kind: 'ring' }))
    pull(c, q)
    expect([row(c, id).rcdMs, row(c, id).rcdBtn, row(c, id).r1, row(c, id).rcdIdn]).toEqual(['', '', '', '30'])
  })

  it('5: takes away what has been cleared in the project, but not what was typed here', () => {
    const p = change(job(), (q) => {
      q.supply.ze = 0.2
      q.supply.bondGas = true
      q.circuits[0].test = { zs: 0.82, r1r2: 0.3 }
      q.circuits[1].test = { zs: 0.5 }
    })
    const [a, b] = p.circuits
    const c = newCertificate('eic', p, s)
    expect(c.data.bondGas).toBe(true)
    row(c, b.id).zs = '0.61'
    const q = change(p, (x) => {
      delete x.circuits[0].test.zs
      delete x.circuits[1].test.zs
      x.supply.bondGas = false
    })
    pull(c, q)
    expect(row(c, a.id).zs).toBe('')
    expect(row(c, a.id).r1r2).toBe('0.3')
    expect(row(c, b.id).zs).toBe('0.61')
    expect(c.data.bondGas).toBe(false)
    // and then there is nothing more to say about it
    expect(planPull(FORM.eic, c, q, s).diffs).toEqual([])
  })

  it('8: knows an observation it already has, reworded or not, and offers what changed', () => {
    const p = change(job(), (q) => {
      q.observations = [
        { id: 'o1', code: 'C3', text: 'No SPD', where: 'Board', created: '', resolved: false },
        { id: 'o2', code: 'C2', text: 'Loose socket', where: 'Hall', created: '', resolved: false },
      ]
    })
    const c = newCertificate('eicr', p, s)
    c.data.obs = observations(c.data).map((o) => (o.oid === 'o1' ? { ...o, text: 'No surge protection fitted', item: '4.19' } : o))
    c.data[chkKey('insp', '4.19')] = 'C3'
    expect(planPull(FORM.eicr, c, p, s).newObs).toEqual([])
    const q = change(p, (x) => {
      x.observations[0].code = 'C1'
      x.observations[1].resolved = true
      x.observations.push({ id: 'o3', code: 'FI', text: 'Trace circuit 5', where: '', created: '', resolved: false })
    })
    const plan = pull(c, q, { goneObs: true })
    expect(plan.goneObs.map((o) => o.oid)).toEqual(['o2'])
    expect(observations(c.data).map((o) => [o.oid, o.code, o.text])).toEqual([
      ['o1', 'C1', 'No surge protection fitted'],
      ['o3', 'FI', 'Trace circuit 5'],
    ])
    // the inspection schedule keeps in step
    expect(c.data[chkKey('insp', '4.19')]).toBe('C1')
  })

  it('8: ties an observation from before they were tied to the one it reads the same as', () => {
    const p = change(job(), (q) => void (q.observations = [{ id: 'o1', code: 'C3', text: 'No SPD', where: 'Board', created: '', resolved: false }]))
    const c = newCertificate('eicr', p, s)
    c.data.obs = [{ code: 'C3', text: 'No SPD', where: 'Board', item: '' }]
    expect(planPull(FORM.eicr, c, p, s).newObs).toEqual([])
    pull(c, p)
    expect(observations(c.data)).toEqual([{ code: 'C3', text: 'No SPD', where: 'Board', item: '', oid: 'o1' }])
  })

  it('9: Minor Works on another circuit changes nothing until Pull, and then everything about the first', () => {
    const p = change(job(), (q) => {
      q.circuits[0].test = { zs: 0.82, r1r2: 0.3, irLE: 200, irVolts: 500 }
      q.circuits[1].test = { zs: 0.5 }
    })
    const [a, b] = p.circuits
    const c = newCertificate('meiwc', p, s, { scope: [a.id] })
    expect(c.data.zs).toBe('0.82')
    const was = structuredClone(c.data)
    planPull(FORM.meiwc, c, p, s, { covers: [b.id] })
    expect(c.data).toEqual(was)
    pull(c, p, {}, { covers: [b.id] })
    expect(c.covers).toEqual([b.id])
    expect([c.data.zs, c.data.r1r2, c.data.irLE]).toEqual(['0.5', '', ''])
    expect(String(c.data.circuitRef)).toContain(b.name)
    expect(String(c.data.extent)).toContain(b.name)
    expect(String(c.data.extent)).not.toContain(`${a.name} (`)
  })

  it('lists circuits in the order of their ways after they have been changed round, and blanks an expected figure with its mark', () => {
    const p = job()
    const [b] = p.boards
    const c = newCertificate('eic', p, s)
    const order = () => boards(c.data).find((x) => x.id === b.id)!.circuits.map((r) => r.cid)
    const [first, second] = p.circuits.filter((x) => x.boardId === b.id).sort((x, y) => x.way - y.way)
    const mine = boards(c.data).find((x) => x.id === b.id)!.circuits
    mine.splice(1, 0, { no: 'Spare', desc: 'By hand' })
    const at = order()
    expect(at.slice(0, 3)).toEqual([first.id, undefined, second.id])
    row(c, first.id).zs = '0.51'
    row(c, first.id).exp = 'zs'
    c.pulled!.got = structuredClone(c.data)
    const q = change(p, (z) => {
      const [x, y] = [first.id, second.id].map((id) => z.circuits.find((k) => k.id === id)!)
      ;[x.way, y.way] = [y.way, x.way]
      x.test = {}
    })
    const plan = planPull(FORM.eic, c, q, s)
    applyPull(c, FORM.eic, plan, { diffs: new Set(plan.diffs.map((_, i) => i)), added: true, gone: true, tables: true, obs: true }, q, s)
    expect(order().slice(0, 3)).toEqual([second.id, undefined, first.id])
    expect([row(c, first.id).zs, row(c, first.id).exp]).toEqual(['', undefined])
  })

  it('14: a circuit moved to another board leaves the first, and takes its readings with it', () => {
    const p = job()
    const [x, y] = p.boards
    const mover = p.circuits.find((c) => c.boardId === x.id && c.kind !== 'distribution')!
    const c = newCertificate('eic', p, s)
    row(c, mover.id).rcdMs = '27'
    row(c, mover.id).remarks = 'Mine'
    const q = change(p, (z) => {
      const m = z.circuits.find((k) => k.id === mover.id)!
      m.boardId = y.id
      m.way = 77
      m.test = {}
    })
    pull(c, q)
    const on = boards(c.data).filter((b) => b.circuits.some((r) => r.cid === mover.id))
    expect(on.map((b) => b.id)).toEqual([y.id])
    expect(row(c, mover.id).remarks).toBe('Mine')
  })

  it('15: offers what has been added to a list that already has something in it', () => {
    const p = change(job(), (q) => {
      q.points = q.points.filter((x) => x.kind !== 'emergency-light' && x.kind !== 'exit-sign')
      q.points.push({ ...q.points[0], id: 'e1', kind: 'emergency-light', label: 'Hall' })
    })
    const c = newCertificate('el-periodic', p, s)
    expect(rows(c.data, 'luminaires').map((r) => r.ref)).toEqual(['EL1'])
    rows(c.data, 'luminaires')[0].func = '✓'
    const q = change(p, (x) => void x.points.push({ ...x.points[0], id: 'e2', kind: 'exit-sign', label: 'Back door' }))
    pull(c, q)
    expect(rows(c.data, 'luminaires').map((r) => [r.ref, r.type, r.func])).toEqual([
      ['EL1', 'Hall', '✓'],
      ['EL2', 'Back door', ''],
    ])
    expect(planPull(FORM['el-periodic'], c, q, s).tables).toEqual([])
  })

  it('keeps readings from before a fresh start apart, and offers only new ones', () => {
    const p = change(job(), (q) => void (q.circuits[0].test = { zs: 0.82, r1r2: 0.3 }))
    const id = p.circuits[0].id
    const c = newCertificate('eicr', p, s)
    startAfresh(c, FORM.eicr, p, s)
    expect(row(c, id).zs).toBe('')
    const plan = planPull(FORM.eicr, c, p, s)
    expect(plan.fills.filter((f) => f.at.kind === 'cell')).toEqual([])
    expect(plan.before.length).toBeGreaterThan(1)
    const q = change(p, (x) => void (x.circuits[0].test.zs = 0.91))
    pull(c, q)
    expect([row(c, id).zs, row(c, id).r1r2]).toEqual(['0.91', ''])
    pull(c, q, { before: true })
    expect(row(c, id).r1r2).toBe('0.3')
  })

  it('leaves alone a certificate filled before the app kept what it gave', () => {
    const p = job()
    const c = newCertificate('eic', p, s)
    delete c.pulled!.got
    const id = p.circuits[0].id
    row(c, id).zs = '0.99'
    const q = change(p, (x) => void (x.circuits[0].test = {}))
    pull(c, q)
    expect(row(c, id).zs).toBe('0.99')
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
