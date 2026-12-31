import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { Certificate, Project, Settings } from '../model/types'
import { mayBeAbsent } from './absent'
import { newCertificate } from './autofill'
import { needOf } from './check'
import { PICKS, pickId } from './forms'
import { phraseKey, remember } from './phrases'
import { besideItem, boxesById, byThen, circuitFirst, isCircuit, isIn, isNumber, isPlace, isTime, keepInStep, mayBeNa, notThere, offersFor, onALine, roomNames, together, type Offer } from './quickOffers'
import { blank, type FieldDef, type FormDef } from './schema'
import { SECOND } from './second'

const S = defaultSettings()
const TODAY = '2026-12-29'
const formOf = (pick: string): FormDef => PICKS.find((f) => pickId(f) === pick)!
const box = (pick: string, id: string): FieldDef => boxesById(formOf(pick)).get(id)!.f
/** What is offered for a box of a form, on a certificate with this in it. */
function offered(pick: string, id: string, data: Record<string, unknown> = {}, p: Project = newProject('Test'), s: Settings = S): Offer[] {
  return offersFor(box(pick, id), { form: formOf(pick), cert: { id: 'c', data }, p, s, today: TODAY, time: '14:05' })
}
const says = (list: Offer[]) => list.map((x) => x.says)

describe('what is offered beside a box', () => {
  const demo = buildDemo()
  it.each([['a house that is drawn', demo], ['a job with nothing in it', newProject('Test')]] as const)('is never nothing at all, never twice the same, and never how it came out, on %s', (_, p) => {
    const wrong: string[] = []
    for (const form of PICKS) {
      const cert = newCertificate(pickId(form), p, S)
      for (const [id, { f }] of boxesById(form)) {
        const list = offersFor(f, { form, cert, p, s: S, today: TODAY, time: '14:05' })
        if (list.some((x) => blank(x.says)) || new Set(says(list)).size !== list.length) wrong.push(`${pickId(form)} ${id}: ${says(list).join(' / ')}`)
        if (list.length && /^(overall|systemOperational|remedialResult|patPassed|earthVerified|polarityConfirmed)$/.test(id)) wrong.push(`${pickId(form)} ${id} is somebody's to say`)
        // a press never leaves the box itself empty
        for (const x of list) if (x.put && !(id in x.put)) wrong.push(`${pickId(form)} ${id}: ${x.says} puts nothing in it`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('is the circuits of the job, with what it knows of the one that is pressed, over nothing that was said', () => {
    const list = offered('meiwc', 'circuitRef', { dbRef: 'DB9' }, demo)
    expect(list).toHaveLength(demo.circuits.length)
    const first = list[0]
    expect(first.says).toBe(`1. ${demo.circuits[0].name}`)
    expect(first.put).toMatchObject({ circuitNo: '1', circuitRef: demo.circuits[0].name })
    expect(first.put).not.toHaveProperty('dbRef')
    // nor anything that is only there to be empty
    expect(Object.values(first.put!).filter(blank)).toEqual([])
    expect(says(offered('danger', 'circuitRef', {}, demo)).at(-1)).toBe('The whole installation')
    expect(says(offered('meiwc', 'circuitRef', {}, demo))).not.toContain('The whole installation')
    // one that is on another board says so
    const other = demo.circuits.findIndex((c) => c.boardId !== demo.boards[0].id)
    expect(list[other].says).toMatch(/^Garage CU \d+\. /)
  })

  it('asks which circuit it is before what that would fill in, and leaves every other box where the form has it', () => {
    const parts = PICKS.flatMap((form) => form.sections.flatMap((x) => (x.kind === 'fields' ? [{ form, ids: x.fields.map((f) => f.id), now: circuitFirst(x.fields, form, demo).map((f) => f.id), bare: circuitFirst(x.fields, form, newProject('Test')).map((f) => f.id) }] : [])))
    const moved = parts.filter((x) => x.now.join() !== x.ids.join())
    expect(moved.map((x) => pickId(x.form))).toContain('meiwc')
    for (const x of moved) {
      expect(x.now.filter((id) => id !== 'circuitRef')).toEqual(x.ids.filter((id) => id !== 'circuitRef'))
      // it stays there once it has been pressed: only the job says where it goes
      expect(Object.keys(offered(pickId(x.form), 'circuitRef', {}, demo)[0].put!)).toContain(x.now[x.now.indexOf('circuitRef') + 1])
    }
    // with none to be pressed there is nothing to go first
    expect(parts.filter((x) => x.bare.join() !== x.ids.join())).toEqual([])
  })

  it('is no condition that what was found rules out', () => {
    const of = (...codes: string[]) => says(offered('eicr', 'generalCondition', { obs: codes.map((code) => ({ code, text: 'x' })) }, newProject('Test'), remembered))
    const remembered = structuredClone(S)
    remember(remembered, phraseKey('eicr', 'generalCondition'), 'Good, with no sign of damage or wear')
    expect(of()).toHaveLength(3)
    expect(of()[0]).toMatch(/^Good/)
    expect(of('C3', 'C2')).toEqual([expect.stringMatching(/^Poor/)])
    expect(of('C3')).toEqual([expect.stringMatching(/Improvement is recommended$/)])
    expect(of('FI')).toEqual([expect.stringMatching(/Further investigation is advised$/)])
    expect(of('FI', 'C3')).toHaveLength(2)
  })

  it('is what a notice, a day or a time is more often than not', () => {
    expect(offered('eicr', 'inspDateFrom')).toEqual([{ says: 'Today', put: { inspDateFrom: TODAY } }])
    expect(offered('handover', 'jobLeave')).toEqual([{ says: 'Now', put: { jobLeave: '14:05' } }])
    expect(offered('isolation', 'isoDate').find((x) => x.says === 'Now')).toEqual({ says: 'Now', put: { isoDate: TODAY, isoTime: '14:05' } })
    expect(says(offered('eicr', 'nextInspectionDate'))).toEqual(['1 year', '3 years', '5 years', '10 years'])
    // counted from the day it was done, not from today
    expect(offered('eicr', 'nextInspectionDate', { inspDateTo: '2026-06-30' })[2].put).toEqual({ nextInspectionDate: '2031-06-30' })
    // so long as is said beside it comes first
    expect(offered('pat', 'nextVisit', { visitDate: '2026-12-01', nextInterval: '2 years' })[0]).toEqual({ says: '2 years', put: { nextVisit: '2028-12-01' } })
  })

  it('is no longer than five years for a home that is let, and never today for a report that is written already', () => {
    expect(says(offered('eicr:rented', 'nextInspectionDate'))).toEqual(['1 year', '3 years', '5 years'])
    for (const id of ['reportDate', 'reportInspected']) expect(says(offered('remedial', id)), id).not.toContain('Today')
    expect(says(offered('remedial', 'dateCompleted'))).toContain('Today')
  })

  it('is the numbers of the certificates that it can be about, and of no others', () => {
    const p = newProject('Test')
    const made = (formId: string, number: string, data: Record<string, unknown> = {}, more: Partial<Certificate> = {}) => ({ id: number, formId, number, status: 'issued', issued: '2026-11-03', created: '', updated: '', data, ...more }) as Certificate
    p.certificates = [
      made('eicr', 'EICR-0002', { inspDateTo: '2026-11-02', 'sig:inspector:name': 'Sam Carter' }),
      made('eicr', 'EICR-0001', {}, { replacedBy: 'EICR-0002' }),
      made('eic', 'EIC-0003'),
      made('meiwc', 'MW-0004'),
      made('fire-service', 'FAS-0005'),
      made('pv-array', 'PVT-0006'),
      made('handover', 'JOB-0007'),
      made('risk', 'RA-0008'),
      made('sheet-board', 'CS-0009'),
    ]
    const of = (pick: string, id: string) => says(offered(pick, id, {}, p))
    expect(of('remedial', 'reportNo')).toEqual(['EICR-0002'])
    expect(of('ev', 'evCert')).toEqual(['EIC-0003', 'MW-0004'])
    expect(of('fire-domestic', 'workCert')).toEqual(['EIC-0003', 'MW-0004'])
    expect(of('pv', 'refArrayTest')).toEqual(['PVT-0006'])
    expect(of('pv', 'refArrayInspection')).toEqual([])
    // a sheet goes with a certificate, and never with another sheet or a job sheet
    expect(of('sheet-comments', 'belongsTo')).toEqual(['EICR-0002', 'EIC-0003', 'MW-0004', 'FAS-0005'])
    // the report says itself when it was and whose, so none of that is left as it was for another one
    expect(offered('remedial', 'reportNo', { reportDate: '2020-01-01' }, p)[0].put).toEqual({ reportNo: 'EICR-0002', reportInspected: '2026-11-02', reportDate: '2026-11-03', reportBy: 'Sam Carter', 'tbl:works': [] })
  })
  it('brings what a report left to be put right with its number, over nothing that somebody wrote about it', () => {
    const p = newProject('Test')
    const report = (number: string, text: string) => ({ id: number, formId: 'eicr', number, status: 'issued', created: '', updated: '', data: { obs: [{ code: 'C2', text, where: 'Hall', item: '' }, { code: 'C3', text: 'Not this', where: '', item: '' }] } }) as unknown as Certificate
    p.certificates = [report('EICR-0002', 'No bonding'), report('EICR-0001', 'A broken socket')]
    const [two, one] = offered('remedial', 'reportNo', {}, p).map((x) => x.put!)
    expect((two['tbl:works'] as { code: string; fault: string }[]).map((r) => `${r.code} ${r.fault}`)).toEqual(['C2 No bonding — Hall'])
    // the wrong one was pressed: the other brings its own
    expect(offered('remedial', 'reportNo', two, p)[1].put).toEqual(one)
    // and once anything has been said of what was done, none of it is put away
    const works = (two['tbl:works'] as object[]).map((r) => ({ ...r, done: '✓' }))
    expect(offered('remedial', 'reportNo', { ...two, 'tbl:works': works }, p).map((x) => 'tbl:works' in x.put!)).toEqual([false, false])
    expect(isIn({ ...two, 'tbl:works': works }, two)).toBe(true)
  })

  it('is what was written in it before, but never a figure from another day', () => {
    const s = structuredClone(S)
    remember(s, phraseKey('eicr', 'agreedLimitations'), 'No access to the loft')
    remember(s, phraseKey('eicr', 'agreedLimitations'), 'x'.repeat(200))
    expect(says(offered('eicr', 'agreedLimitations', {}, newProject('Test'), s))).toEqual(['None', 'No access to the loft'])
    const p = newProject('Test')
    p.certificates = [{ id: 'b', formId: 'eicr', number: '7', status: 'issued', created: '', updated: '', data: { ze: '0.17', reason: 'The last one ran out' } } as Certificate]
    expect(says(offered('eicr', 'ze', {}, p))).toEqual(['LIM', 'N/A'])
    expect(says(offered('eicr', 'reason', {}, p))[0]).toBe('The last one ran out')
  })

  it('says what was done before what the job says it was done to', () => {
    const list = offered('meiwc', 'extent', { extent: 'Work — Consumer unit, circuit 2 Sockets' })
    expect(list[0]).toEqual({ says: 'One socket-outlet added', put: { extent: 'One socket-outlet added — Consumer unit, circuit 2 Sockets' } })
    expect(offered('meiwc', 'extent')[0]).toEqual({ says: 'One socket-outlet added' })
  })

  it('goes by the device beside it on a Minor Works, as it does on a schedule', () => {
    const rcbo = { devBs: '61009', devRating: '32' }
    // an RCBO is one device: its number and its rating are those of its RCD, and its letter is never that of an RCD
    expect(says(offered('meiwc', 'devType', rcbo))).toEqual(['B', 'C', 'D'])
    expect([says(offered('meiwc', 'rcdBs', rcbo)), says(offered('meiwc', 'rcdRating', rcbo))]).toEqual([['61009', 'N/A'], ['32', 'N/A']])
    expect(says(offered('meiwc', 'rcdRating', { devBs: '60898', devRating: '32' }))[0]).toBe('63')
    // where nothing was tested for insulation there was no voltage either, and a number pad has no letters
    expect(says(offered('meiwc', 'irV'))).toEqual(['500', '250', '1000', 'N/A'])
  })

  it('goes by what the box asks on that form: the extent of a system is not the work to be done on it', () => {
    expect(says(offered('fire-service', 'extent'))).toEqual(['The whole of the system'])
    for (const pick of ['isolation', 'risk', 'handover', 'pv', 'pv-array', 'sseg', 'meiwc', 'visual', 'pat', 'extinguishers']) expect(says(offered(pick, 'extent')), pick).not.toContain('The whole of the system')
    // a sheet for what there is to say is not wanted where there is nothing
    expect(offered('sheet-comments', 'comments')).toEqual([])
    expect(says(offered('pat', 'comments'))).toEqual(['None'])
  })

  it('is the rooms that are drawn, or those there are in most places of its kind', () => {
    const own = roomNames(demo)
    expect(own).toContain('Kitchen / diner')
    expect(own).not.toContain('Garage forecourt')
    const bare = newProject('Test')
    expect(roomNames(bare, formOf('eicr'))[0]).toBe('Hall')
    for (const pick of ['fire-service', 'el-monthly', 'extinguishers', 'pat']) expect(roomNames(bare, formOf(pick))[0], pick).toBe('Office')
    expect(roomNames(bare, formOf('fire-domestic'))[0]).toBe('Hall')
    // both kinds of place only until somebody says which it is, on the certificate or on the job
    const has = (list: string[]) => [list.includes('Bedroom 1'), list.includes('Reception')]
    expect(has(roomNames(bare, formOf('eicr')))).toEqual([true, true])
    expect(has(roomNames(bare, formOf('eicr'), 'Domestic'))).toEqual([true, false])
    expect(has(roomNames(bare, formOf('eicr'), 'Commercial'))).toEqual([false, true])
    expect(has(roomNames({ ...bare, premises: 'industrial' }, formOf('eicr')))).toEqual([false, true])
    expect(has(roomNames({ ...bare, premises: 'industrial' }, formOf('eicr'), 'Domestic'))).toEqual([true, false])
    // the board has its own few, where nothing is drawn
    expect(says(offered('eicr', 'mainLocation'))[0]).toBe('Meter cupboard')
    expect(says(offered('eicr', 'mainLocation', {}, demo))[0]).toBe(own[0])
  })
})

describe('what a box is', () => {
  it('has the number pad where there is a figure in it, and the rooms where it is a place', () => {
    expect([box('eicr', 'ze'), box('eicr', 'mainRating'), box('eicr', 'agreedWith')].map(isNumber)).toEqual([true, true, false])
    expect([box('eicr', 'mainLocation'), box('danger', 'dangerWhat')].map(isPlace)).toEqual([true, false])
    expect([box('isolation', 'isoTime'), box('isolation', 'isoDate')].map(isTime)).toEqual([true, false])
    expect([box('danger', 'circuitRef'), box('danger', 'dangerWhat')].map(isCircuit)).toEqual([true, false])
  })
  it('can be marked N/A with all that is left, but for a name, an address, a day, and what it cannot go without', () => {
    const may = PICKS.flatMap((form) => [...boxesById(form)].filter(([, { f }]) => mayBeNa(f, form)).map(([id, { f }]) => ({ id, f, form })))
    expect(may.length).toBeGreaterThan(100)
    expect(may.filter(({ id, f }) => f.need === 'must' || f.auto || f.type === 'date' || f.type === 'check' || /^(client|site|occupier|instMft|elCount)/.test(id)).map((x) => x.id)).toEqual([])
    // nor what is only on the list of what a form cannot go out without, what it is all about, or what is not known until the work is over
    expect(may.filter(({ form, f }) => needOf(form, f) === 'must' || f.id === 'extent').map(({ form, id }) => `${pickId(form)} ${id}`)).toEqual([])
    for (const [pick, id] of [['eicr', 'extent'], ['remedial', 'reportNo'], ['handover', 'extent'], ['isolation', 'isoRestoredTime']] as const) expect(mayBeNa(box(pick, id), formOf(pick)), `${pick} ${id}`).toBe(false)
    // where it is one of a few answers, only where that is one of them
    expect(may.filter(({ f }) => f.options && !f.options.includes('N/A')).map((x) => x.id)).toEqual([])
  })
})

describe('what goes with what is said in another box', () => {
  /** One box after another is filled in, as on the page. */
  const say = (steps: Record<string, unknown>[], data: Record<string, unknown> = {}, form = formOf('fire-service')) => {
    for (const x of steps) {
      const was = { ...data }
      Object.assign(data, x)
      keepInStep(form, was, data)
    }
    return data
  }
  it('is put in once it is known, and kept in step until somebody has given another', () => {
    expect(say([{ nextInterval: '6 months' }]).nextVisit).toBeUndefined()
    const d = say([{ nextInterval: '6 months' }, { visitDate: '2026-12-01' }])
    expect(d.nextVisit).toBe('2027-06-01')
    expect(say([{ nextInterval: '3 months' }], { ...d }).nextVisit).toBe('2027-03-01')
    expect(say([{ nextVisit: '2027-05-20' }, { nextInterval: '3 months' }], { ...d }).nextVisit).toBe('2027-05-20')
    expect(byThen({ visitDate: '2026-12-01', nextInterval: '6 months' }, TODAY)).toContain('2027')
    expect(byThen({ visitDate: '2026-12-01' }, TODAY)).toBe('')
  })
  it('is the highest Zs of the device that the circuit has now, whatever was pressed before that', () => {
    const form = formOf('meiwc')
    const begun = say([{ circuitRef: 'Sockets' }, { devBs: 'BS EN 61009' }, { rcdIdn: '30' }, { devType: 'B' }, { devRating: '32' }], {}, form)
    expect(begun.maxZs).toBe('1.37')
    for (const by of [[{ devBs: 'BS 3036' }], [{ devBs: 'BS 3036' }, { devRating: '30' }], [{ devBs: 'BS 88-3' }]]) {
      const then = say([...by, { devBs: 'BS EN 60898' }, { devRating: '32' }, { devType: 'B' }], { ...begun }, form)
      expect(then.maxZs, JSON.stringify(by)).toBe('1.37')
    }
    expect(say([{ devBs: 'BS 3036' }], { ...begun }, form).maxZs).toBe('')
    expect(say([{ maxZs: '1.1' }, { devBs: 'BS 3036' }, { devBs: 'BS EN 60898' }, { devType: 'B' }], { ...begun }, form).maxZs).toBe('1.1')
  })
  it('is what an answer means: the lists of a six-monthly visit come up when somebody says that it is one', () => {
    const covers = box('fire-service', 'visitCovers').options!
    const all = box('fire-service', 'visitType').options!.map((x) => String(say([{ visitType: x }]).visitCovers ?? ''))
    // the periodic items, the batteries alone, the periodic and the yearly ones, and none of them
    expect(all.map((x) => x.split('; ').filter(Boolean).length)).toEqual([1, 1, 2, 0])
    expect(all.flatMap((x) => x.split('; ')).filter((x) => x && !covers.includes(x))).toEqual([])
    expect(say([{ visitType: 'Six-monthly' }, { visitType: 'Quarterly' }]).visitCovers).toBe(all[1])
    // what somebody has said for themselves is left as it is
    expect(say([{ visitCovers: covers[3] }, { visitType: 'Annual' }]).visitCovers).toBe(covers[3])
  })
})

describe('boxes that stand or fall together', () => {
  const boxes = (form: FormDef) => form.sections.flatMap((x) => (x.kind === 'fields' ? x.fields : []))
  it('are answered in one press where there is nothing of the kind', () => {
    const now = boxes(formOf('eicr'))
    expect(together(now, now, {}).map((x) => x.says)).toEqual(['Nothing to bond'])
    expect(together(now, now, {})[0].put).toMatchObject({ bondCsa: 'N/A', bondGas: 'N/A', bondOther: 'Nothing to bond' })
    // one that was begun on the layout before is not asked whether it has an electrode, or an RCD for its main switch
    const then = boxes(SECOND.eicr!)
    expect(together(then, then, {}).map((x) => x.says)).toEqual(['No earth electrode', 'The main switch is not an RCD', 'Nothing to bond'])
    expect(Object.values(together(then, then, {})[0].put)).toEqual(['N/A', 'N/A', 'N/A', 'N/A'])
  })
  it('stand over the first of theirs that is on the screen, and stay there while the others are filled in', () => {
    const then = boxes(SECOND.eicr!)
    for (const x of together(then, then, {})) expect(then.find((f) => f.id in x.put)!.id, x.says).toBe(x.at)
    const some = then.filter((f) => f.id !== 'electrodeType')
    expect(together(some, then, {}).map((x) => x.at)).toContain('electrodeLocation')
    expect(together(then, then, { electrodeType: 'N/A' }).map((x) => x.at)).toContain('electrodeType')
  })
  it('are left alone where one of them says that there is, or where only one is left', () => {
    const then = boxes(SECOND.eicr!)
    expect(together(then, then, { mainIdn: '30', bondGas: true, electrodeType: 'Rod' })).toEqual([])
    expect(together(then.filter((f) => f.id === 'mainIdn'), then, {})).toEqual([])
  })
})

describe('what is not there everywhere', () => {
  const list = (pick: string, id: string) => formOf(pick).sections.find((x) => x.id === id && x.kind === 'checklist') as Extract<FormDef['sections'][number], { kind: 'checklist' }>
  const asked = (pick: string, id: string, data: Record<string, unknown> = {}) => notThere(formOf(pick), list(pick, id), data).map((x) => `${x.what}: ${x.items.join(', ')}${x.sure ? ' for sure' : ''}`)
  it('is known from what the certificate says itself', () => {
    // a monthly test says nothing about how long the lights last
    expect(asked('el-periodic', 'checks', { testType: 'Monthly functional' })).toEqual(['full duration test this time: 4 for sure'])
    expect(asked('el-periodic', 'checks', { testType: 'Annual full duration' })).toEqual([])
    expect(asked('el-periodic', 'checks')).toEqual(['full duration test this time: 4'])
    expect(asked('fire-domestic', 'commissioning', { 'tbl:alarms': [{ type: 'Optical smoke' }, { type: 'Carbon monoxide' }] })).toEqual(['heat alarm: 11 for sure'])
    expect(asked('fire-domestic', 'commissioning', { 'tbl:alarms': [{ type: 'Optical smoke' }, { type: 'Heat' }] })).toEqual([])
    expect(asked('fire-domestic', 'commissioning', { 'tbl:alarms': [{ type: 'Optical smoke' }, { location: 'Kitchen', type: '' }] })).toEqual(['heat alarm: 11'])
    expect(asked('fire-domestic-service', 'service', { fireGrade: 'F1' })).toEqual(['alarms on the mains: 8, 9 for sure', 'batteries that can be changed: 10 for sure', 'false alarms since the last visit: 13'])
    // what has an answer is not asked about again
    expect(asked('el-periodic', 'checks', { testType: 'Monthly functional', 'chk:checks:4': 'N/A' })).toEqual([])
  })
  it('is only ever about items that are on the list, and never about one that is asked about already', () => {
    const p = newProject('Test')
    let n = 0
    for (const form of PICKS)
      for (const s of form.sections)
        if (s.kind === 'checklist') {
          const already = new Set(mayBeAbsent(form, s, {}, p).flatMap((x) => x.items))
          for (const x of notThere(form, s, {})) {
            n++
            expect(x.items.filter((no) => already.has(no) || !s.items.some((it) => it.no === no && !it.head)), `${pickId(form)} ${s.id} ${x.what}`).toEqual([])
          }
        }
    expect(n).toBeGreaterThan(5)
  })
})

describe('what is common on a line, and beside an item', () => {
  it('goes by what is in it', () => {
    expect(onALine('extinguishers', 'capacity', { type: 'CO2' })).toEqual(['2 kg', '5 kg'])
    expect(onALine('extinguishers', 'capacity', { type: 'Water' })).toContain('9 L')
    expect(onALine('extinguishers', 'capacity', {})).toEqual([])
    expect(onALine('items', 'desc', {})).toContain('Kettle')
    expect(besideItem('This visit')).toEqual(['100%', '50%', '25%'])
    expect(besideItem('Something else')).toEqual([])
  })
})
