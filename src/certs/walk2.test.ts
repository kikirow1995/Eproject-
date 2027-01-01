// The small jobs, from starting one to what the customer is handed: both Minor Works, the visual report, the danger notice,
// isolation, the charge point, putting right, the risk assessment and the job sheet.

import { describe, expect, it, vi } from 'vitest'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { defaultSettings, useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { putOnForm } from './actions'
import { circuitValues, newCertificate } from './autofill'
import { checkCertificate } from './check'
import { inBoxes } from './cuts'
import { formOf, PICKS, pickOf } from './forms'
import { minorWorksValues } from './gives'
import { addedSince } from './covers'
import { changeForm } from './life'
import { MINOR } from './looks'
import { applyPull, pickCircuit, pickedCircuit, planPull, rescope } from './merge'
import { LAID } from './names'
import { buildPdf } from './pdf'
import { OBS_LIBRARY } from './phrases'
import { isStale } from './register'
import { boxesById, isIn, keepInStep, offersFor, onALine, type Offer } from './quickOffers'
import { alikeOn, downs, fillDown, isOfAll, putAlike } from './quickLines'
import { backTo, gapsOn, quickSteps } from './quickSteps'
import { boards, expectedIn, mayBeUnsigned, rolesOn, rows, rowsOf, type FormDef, type Row, type SectionDef } from './schema'
import type { Table } from './tables'
import { ALL_PARTS, newTemplate, templateData } from './templates'

const S = defaultSettings()
const made = (pick: string, data: Record<string, unknown> = {}): Certificate => {
  const c = newCertificate(pick, buildDemo(), S)
  return { ...c, status: 'issued', issued: '2027-01-15', laid: LAID, data: { ...c.data, ...data } }
}
/** What is on each page, line by line as it is printed. */
async function pages(c: Certificate, f: FormDef = formOf(c)!): Promise<string[][]> {
  const doc = await buildPdf(c, f, { ...buildDemo(), certificates: [] }, S)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}
const LINE = 'A socket-outlet was added beside the back door and wired from the ring. '

describe('the pages of a small job', () => {
  it('keeps the guidance with its heading, wherever on the page the rest comes to an end', async () => {
    const body = pickOf('meiwc')!.sections.find((x): x is Extract<SectionDef, { kind: 'text' }> => x.kind === 'text')!.body
    const ends = new Set<number>()
    for (let n = 0; n < 34; n += 2) {
      const all = await pages(made('meiwc', { extent: LINE.repeat(n * 2) }))
      const on = all.findIndex((x) => x.includes('GUIDANCE FOR RECIPIENTS'))
      const words = all[on].join(' ')
      for (const para of body) expect(words, `${n}: ${para.slice(0, 40)}`).toContain(para.slice(0, 40))
      expect(all.flat().filter((x) => x.startsWith('GUIDANCE FOR RECIPIENTS'))).toHaveLength(1)
      ends.add(on)
    }
    // it was tried both under the rest and on the next page
    expect(ends.size).toBeGreaterThan(1)
  })

  it('says the heading again over what goes on over the page', async () => {
    const long = { ...pickOf('meiwc')!, sections: pickOf('meiwc')!.sections.map((x): SectionDef => (x.kind === 'text' ? { ...x, body: Array.from({ length: 90 }, (_, i) => `Paragraph ${i + 1}. ${LINE.repeat(3)}`) } : x)) }
    const all = await pages(made('meiwc'), long)
    const with_ = all.filter((x) => x.some((y) => y.startsWith('Paragraph ')))
    expect(with_.length).toBeGreaterThan(1)
    expect(with_.map((x) => x.find((y) => y.startsWith('GUIDANCE FOR RECIPIENTS')))).toEqual(['GUIDANCE FOR RECIPIENTS', ...with_.slice(1).map(() => 'GUIDANCE FOR RECIPIENTS (CONTINUED)')])

    const seen = (n: number, code: string) => Array.from({ length: n }, (_, i) => ({ code, text: `${code} number ${i + 1}. ${LINE}`, where: 'Kitchen' }))
    for (const [c2, c3] of [[2, 60], [30, 4], [33, 4], [36, 4], [39, 4]]) {
      const pp = await pages(made('visual', { obs: [...seen(c2, 'C2'), ...seen(c3, 'C3')], overall: 'UNSATISFACTORY' }))
      const of = pp.filter((x) => x.some((y) => /^C[23] number /.test(y)))
      expect(of.length, `${c2} and ${c3}`).toBeGreaterThan(1)
      for (const x of of) expect(x.some((y) => y.startsWith('OBSERVATIONS AND RECOMMENDATIONS')), x.slice(0, 6).join(' | ')).toBe(true)
    }
  })
})

/** What is offered for a box of a form, on a certificate with this in it. */
const offered = (pick: string, id: string, data: Record<string, unknown>, p: Project): Offer[] =>
  offersFor(boxesById(pickOf(pick)!).get(id)!.f, { form: pickOf(pick)!, cert: { id: 'c', data }, p, s: S, today: '2027-01-15', time: '10:00' })

describe('what the list says has been added since', () => {
  /** The example job with these on it, each issued for the circuits it was for. */
  const with_ = (...done: Partial<Certificate>[]): Project => {
    const p = buildDemo()
    p.certificates = done.map((x, i) => ({ ...newCertificate(x.formId ?? 'eic', p, S), number: `C-${i + 1}`, status: 'issued', issued: `2027-01-1${i}`, ...x }))
    return p
  }
  const ids = buildDemo().circuits.length
  const left = (p: Project) => addedSince(p)?.circuits.length ?? 0
  const of = (p: Project, n: number) => p.circuits.slice(0, n).map((c) => c.id)
  it('says nothing of the rest of the house after a Minor Works or an EIC for one circuit', () => {
    for (const formId of ['meiwc', 'eic']) {
      const p = with_({ formId })
      p.certificates[0].covers = of(p, 1)
      expect(left(p)).toBe(0)
    }
  })
  it('still says it after one for everything, however much has come since', () => {
    const p = with_({ formId: 'eic', whole: true })
    p.certificates[0].covers = of(p, 2)
    expect(left(p)).toBe(ids - 2)
  })
  it('and where the most of it is on certificates of its own by now', () => {
    const p = with_({ formId: 'eic' }, { formId: 'eic' })
    p.certificates[0].covers = of(p, ids - 1)
    p.certificates[1].covers = of(p, 2)
    expect(left(p)).toBe(1)
  })
  it('one that has been replaced no longer speaks for the whole', () => {
    const p = with_({ formId: 'eic', whole: true, replacedBy: 'x' }, { formId: 'meiwc' })
    p.certificates[0].covers = of(p, ids)
    p.certificates[1].covers = of(p, 1)
    expect(left(p)).toBe(0)
  })
})

describe('what a danger notice says has to be done with it', () => {
  it('stands out from what is only explained', async () => {
    const c = made('danger', { dangerWhat: 'Live parts that can be touched', dangerCode: 'C1' })
    const doc = await buildPdf(c, formOf(c)!, { ...buildDemo(), certificates: [] }, S)
    const page = ((doc.internal.pages as unknown as string[][])[1] ?? []).join('\n')
    const set = (words: string) => page.slice(0, page.indexOf(`(${words}`)).match(/\/F\d+ [\d.]+ Tf/g)!.at(-1)!.split(' ')
    const [heading, says, explains] = [set('NOTIFIED TO'), set('If you are not the person'), set('An electrical condition was found')]
    expect(says[0]).toBe(heading[0])
    expect(explains[0]).not.toBe(heading[0])
    expect(Number(says[1])).toBeGreaterThan(Number(explains[1]))
  })
})

describe('whoever puts the supply back on', () => {
  it('signs for it once it is back on, and not before', () => {
    const p = buildDemo()
    const f = pickOf('isolation')!
    const sec = f.sections.find((x): x is Extract<SectionDef, { kind: 'signatures' }> => x.kind === 'signatures')!
    const him = { 'sig:engineer:name': 'Sam Carter', 'sig:engineer:signature': 'data:image/png;base64,AA==', 'sig:engineer:date': '2027-01-15' }
    const c = newCertificate('isolation', p, S)
    const left = (data: Record<string, unknown>) => {
      const now = { ...c, data: { ...c.data, ...him, ...data } }
      return [rolesOn(sec, now.data).filter((r) => !mayBeUnsigned(r)).map((r) => r.id), checkCertificate(f, now, p, '2027-01-15').filter((r) => r.section === sec.id).map((r) => r.text)]
    }
    expect(left({})).toEqual([['engineer'], []])
    expect(left({ isoRestoredTime: '15:30' })).toEqual([['engineer', 'restored'], ['Re-energised by: no name.']])
  })

  it('finds where that is said when they come back to one that has been signed and handed over', () => {
    const p = buildDemo()
    const f = pickOf('isolation')!
    const c = newCertificate('isolation', p, S)
    const at = (data: Record<string, unknown>, left: string) => backTo(quickSteps(f, { ...c, data: { ...c.data, ...data } }, p, S), { at: left, seen: ['who', 'sign'] }).title
    const him = { 'sig:engineer:name': 'Sam Carter', 'sig:engineer:signature': 'data:image/png;base64,AA==', 'sig:engineer:date': '2027-01-15' }
    expect(at(him, 'sign')).toBe('Restoration')
    // it is where it was left before that is signed, and once there is nothing more to say of it
    expect(at({}, 'sign')).toBe('Sign and issue')
    expect(at({ ...him, isoRestoredTime: '15:30', isoTested: 'Yes' }, 'sign')).toBe('Sign and issue')
    expect(at(him, 'who')).toBe('Who and where')
  })

  it('has an empty place on the print, which does not say whose firm they are from', async () => {
    const firm = { ...S, company: { ...S.company, name: 'Carter Electrical' } }
    const from = async (data: Record<string, unknown>) => {
      const c = made('isolation', { 'sig:engineer:name': 'Sam Carter', ...data })
      const doc = await buildPdf(c, formOf(c)!, { ...buildDemo(), certificates: [] }, firm)
      const all = [...(doc.internal.pages as unknown as (string[] | undefined)[]).flatMap((x) => x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1])
      // an empty place has the next label straight after its own
      return all.flatMap((x, i) => (x === 'behalf of' ? [all[i + 1] === 'Date' ? '' : all[i + 1]] : []))
    }
    expect(await from({})).toEqual(['Carter Electrical', ''])
    expect(await from({ 'sig:restored:name': 'Sam Carter' })).toEqual(['Carter Electrical', 'Carter Electrical'])
  })
})

describe('what the check says of a charge point', () => {
  const said = (data: Record<string, unknown>) => {
    const p = newProject('Test')
    const c = newCertificate('ev', p, S)
    return checkCertificate(pickOf('ev')!, { ...c, data: { ...c.data, ...data } }, p, '2027-01-15').filter((r) => /^(evRating|evDno|evPen)$/.test(r.field ?? '') && !/^Nothing entered/.test(r.text)).map((r) => [r.level, r.field])
  }
  it('sees one for three phases on a supply that has one', () => {
    expect(said({ evRating: '11 kW (3-phase 16 A)', evPhases: 'Single-phase' })).toEqual([['warn', 'evRating']])
    expect(said({ evRating: '11 kW (3-phase 16 A)', evPhases: 'Three-phase' })).toEqual([])
    expect(said({ evRating: '7.4 kW (32 A)', evPhases: 'Single-phase' })).toEqual([])
  })
  it('sees where the network operator had to be asked first, and lets be what they can be told afterwards', () => {
    expect(said({ evDno: 'No', evLooped: 'Yes' })).toEqual([['warn', 'evDno']])
    expect(said({ evDno: 'No', evLooped: 'No', maxDemand: '80' })).toEqual([['warn', 'evDno']])
    expect(said({ evDno: 'No', evLooped: 'No', maxDemand: '58' })).toEqual([])
    expect(said({ evDno: 'No', evLooped: 'No', maxDemand: '80', evLoad: 'Yes' })).toEqual([])
    expect(said({ evDno: 'Yes', evLooped: 'Yes', maxDemand: '80' })).toEqual([])
  })
})

describe('the circuit that a charge point is on', () => {
  it('is said with its board where there is more than one', () => {
    const p = buildDemo()
    expect(newCertificate('ev', p, S).data.circuitRef).toBe('Garage CU · 3. EV charge point')
    // pressing it says the same, and it is seen to be the one that is there
    const press = offered('ev', 'circuitRef', {}, p).find((o) => /EV charge point/.test(o.says))!
    const c = newCertificate('ev', p, S)
    expect([press.put?.circuitRef, pickedCircuit(c, pickOf('ev')!, p)]).toEqual(['Garage CU · 3. EV charge point', press.of])
    const garage = p.boards.find((b) => b.name === 'Garage CU')!
    const one = { ...p, boards: [garage], circuits: p.circuits.filter((x) => x.boardId === garage.id) }
    expect(newCertificate('ev', one, S).data.circuitRef).toBe('3. EV charge point')
  })
})

describe('what was used on a job', () => {
  it('is a press for what most jobs use, and how many or how much of it', () => {
    const cols = pickOf('handover')!.sections.flatMap((x) => (x.kind === 'table' && x.id === 'materials' ? x.columns.map((c) => c.id) : []))
    expect(cols).toEqual(expect.arrayContaining(['item', 'qty']))
    const items = onALine('materials', 'item', {})
    expect(items).toContain('Double socket')
    expect(onALine('materials', 'qty', { item: 'Double socket' })).toContain('2')
    for (const x of items.filter((x) => /mm²|Trunking|Conduit/.test(x))) expect(onALine('materials', 'qty', { item: x }).every((q) => q.endsWith(' m')), x).toBe(true)
  })
})

describe('which circuit it is', () => {
  const p = buildDemo()
  const form = pickOf('meiwc')!
  const on = (i: number) => newCertificate('meiwc', p, S, { scope: [p.circuits[i].id] })
  /** What is on it, without what is the same whichever circuit it is. */
  const says = (c: Certificate) => ({ covers: c.covers, got: c.pulled?.got, mark: c.pulled?.mark, data: Object.fromEntries(Object.entries(c.data).filter(([, v]) => v !== '' && v !== undefined)) })

  it('is that one from top to bottom, whichever stood there before it', () => {
    for (const from of p.circuits.keys())
      for (const to of p.circuits.keys()) {
        const c = on(from)
        pickCircuit(c, form, p, p.circuits[to].id)
        expect(says(c), `${p.circuits[from].name} and then ${p.circuits[to].name}`).toEqual(says(on(to)))
        expect(pickedCircuit(c, form, p)).toBe(p.circuits[to].id)
      }
  })

  it('leaves what was typed by hand, but for what the circuit is called and its number', () => {
    const c = on(0)
    Object.assign(c.data, { dbRef: 'DB9', zs: '0.77', extent: `One socket-outlet added — ${String(c.data.extent).replace('Work on — ', '')}`, circuitRef: 'Sockets by the stairs', circuitNo: '9' })
    const to = p.circuits[2]
    pickCircuit(c, form, p, to.id)
    const now = minorWorksValues(p, to.id)
    expect(c.data).toMatchObject({ dbRef: 'DB9', zs: '0.77', circuitRef: to.name, circuitNo: now.circuitNo, liveCsa: now.liveCsa, devRating: now.devRating, ring: 'No' })
    expect(c.data.extent).toBe(`One socket-outlet added — ${String(on(2).data.extent).replace('Work on — ', '')}`)
  })

  it('is not there any more once it is pressed again, and nothing it brought is either', () => {
    const c = on(0)
    c.data.zs = '0.77'
    pickCircuit(c, form, p)
    expect(c.covers).toBeUndefined()
    expect(Object.keys(circuitValues(form, p, p.circuits[0].id)).filter((k) => c.data[k])).toEqual(['zs'])
    expect(c.data.extent).toBe('')
    expect(pickedCircuit(c, form, p)).toBeUndefined()
  })

  it('does not say of a figure that was only worked out that it was read, nor that the job has changed since', () => {
    const q = structuredClone(p)
    const [a, b] = q.circuits.slice(0, 2)
    b.test = { ...b.test, zs: 0.6, r1r2: 0.4, expected: ['zs', 'r1r2'] }
    const c = newCertificate('meiwc', q, S, { scope: [a.id] })
    expect(expectedIn(c.data)).toEqual([])
    pickCircuit(c, form, q, b.id)
    expect(expectedIn(c.data).sort()).toEqual(['r1r2', 'zs'])
    expect(isStale(q, c)).toBe(false)
    pickCircuit(c, form, q, a.id)
    expect(expectedIn(c.data)).toEqual([])
  })

  it('takes its place, its board and its way with it on what is only about a circuit', () => {
    for (const pick of ['isolation', 'danger', 'ev']) {
      const f = pickOf(pick)!
      const [one, two] = [p.circuits[0], p.circuits.at(-1)!].map((x) => ({ id: x.id, v: circuitValues(f, p, x.id) }))
      const c = newCertificate(pick, p, S)
      delete c.data.of
      pickCircuit(c, f, p, one.id)
      pickCircuit(c, f, p, two.id)
      expect(c.data, pick).toMatchObject(two.v)
      expect(c.data.of).toBe(two.id)
      pickCircuit(c, f, p)
      expect(Object.keys(two.v).filter((k) => c.data[k]), pick).toEqual([])
    }
  })
})

describe('the circuit changed on the whole form', () => {
  const p = buildDemo()
  const form = pickOf('meiwc')!
  const on = (i: number) => newCertificate('meiwc', p, S, { scope: [p.circuits[i].id] })
  const written = (i: number, done: string) => String(on(i).data.extent).replace('Work on', done)

  it('goes on to name the new one after what was done, unless the words are all his own', () => {
    for (const [says, then] of [[written(0, 'One socket-outlet added'), written(2, 'One socket-outlet added')], [written(0, 'Work on'), written(2, 'Work on')], ['A light moved', 'A light moved']]) {
      const c = on(0)
      c.data.extent = says
      const opts = { covers: [p.circuits[2].id] }
      const plan = planPull(form, c, p, S, opts)
      applyPull(c, form, plan, { diffs: new Set(plan.diffs.flatMap((d, i) => (d.on ? [i] : []))), added: true, gone: true, tables: true, obs: true }, p, S, opts)
      expect([c.data.extent, c.data.circuitRef], says).toEqual([then, p.circuits[2].name])
      // and there is nothing more to say about it
      expect(planPull(form, c, p, S).diffs.filter((d) => d.on)).toEqual([])
    }
  })

  it('names what it covers after that on an installation certificate as well', () => {
    const c = newCertificate('eic', p, S, { scope: [p.circuits[0].id] })
    c.data.extent = String(c.data.extent).replace('New circuits', 'New circuit')
    const two = [p.circuits[0].id, p.circuits[2].id]
    rescope(c, pickOf('eic')!, p, S, two)
    expect(c.data.extent).toBe(String(newCertificate('eic', p, S, { scope: two }).data.extent).replace('New circuits', 'New circuit'))
  })
})

describe('the time delay of an RCD', () => {
  it('is not asked of one that trips at 30 mA, as it is not made with one, and is asked of any other', () => {
    const p = buildDemo()
    const c = p.circuits.find((x) => x.rcd)!
    expect(minorWorksValues(p, c.id)).toMatchObject({ rcdIdn: '30', rcdDelay: 'N/A' })
    c.rcdIdn = 100
    expect(minorWorksValues(p, c.id)).toMatchObject({ rcdIdn: '100', rcdDelay: '' })
  })
})

describe('a Minor Works on a job with nothing drawn', () => {
  const p = newProject('A made-up job')
  const form = pickOf('meiwc')!
  /** What is in the boxes once one of those offered has been pressed. */
  const press = (data: Record<string, unknown>, id: string, says: string) => {
    const was = { ...data }
    const o = offered('meiwc', id, data, p).find((x) => x.says === says)!
    Object.assign(data, o.put ?? { [id]: o.says })
    keepInStep(form, was, data)
    return o
  }

  it('has what a circuit of that kind is nearly always made of at one press, and asks what can only be read at the board', () => {
    const d: Record<string, unknown> = {}
    const ring = press(d, 'circuitRef', 'Sockets (ring)')
    expect(d).toMatchObject({ circuitRef: 'Sockets (ring)', liveCsa: '2.5', cpcCsa: '1.5', devType: 'B', devRating: '32', ring: 'Yes' })
    for (const k of ['devBs', 'devKa', 'rcdType', 'rcdBs', 'maxZs', 'r1r2', 'zs', 'polarity', 'irLL', 'circuitNo', 'dbRef']) expect(d[k] || undefined, k).toBeUndefined()
    expect(isIn(d, ring.put!)).toBe(true)
    // another in its place takes all of it along, but for what was typed since
    d.cpcCsa = '1'
    press(d, 'circuitRef', 'Lights')
    expect(d).toMatchObject({ circuitRef: 'Lights', liveCsa: '1.5', cpcCsa: '1', devRating: '6', ring: 'No' })
  })

  it('works out what goes with the device, and lets go of it when that changes', () => {
    const d: Record<string, unknown> = { earthing: 'TN-C-S (PME)' }
    press(d, 'circuitRef', 'Sockets (ring)')
    press(d, 'devBs', 'BS EN 61009')
    // an RCBO is its own RCD, of its own rating. What type it is, and at what it trips, is read off it
    expect(d).toMatchObject({ maxZs: '1.37', rcdBs: 'BS EN 61009', rcdRating: '32' })
    expect(d.rcdType || d.rcdIdn || undefined).toBeUndefined()
    press(d, 'rcdIdn', '30')
    expect(d.rcdDelay).toBe('N/A')
    press(d, 'rcdIdn', '100')
    expect(d.rcdDelay).toBe('')
    press(d, 'devType', 'C')
    expect(d.maxZs).toBe('0.68')
    // one that somebody wrote is theirs
    d.maxZs = '0.5'
    press(d, 'devRating', '20')
    expect(d).toMatchObject({ maxZs: '0.5', rcdRating: '20' })
    press(d, 'devBs', 'BS 3036')
    expect(d).toMatchObject({ devType: '', rcdBs: '', rcdRating: '' })
  })

  it('does not wait for the pipes that are not bonded, once one is', () => {
    const left = (data: Record<string, unknown>) => {
      const c = newCertificate('meiwc', p, S)
      Object.assign(c.data, { earthing: 'TN-S', ze: '0.3', earthPresent: 'Yes', earthCsa: '16', bondCsa: '10', earthingAdequate: 'Yes' }, data)
      return quickSteps(form, c, p, S).find((x) => x.parts.includes('earthing'))!.left
    }
    expect(left({})).toBe(4)
    expect(left({ bondWater: true })).toBe(0)
    expect(left({ bondOther: 'Nothing to bond' })).toBe(0)
    // that there is no other says nothing of those four
    expect(left({ bondOther: 'N/A' })).toBe(4)
  })
})

describe('what there is to press with nothing drawn', () => {
  const p = newProject('A job')
  const says = (list: Offer[]) => list.map((o) => o.says)
  const line = (data: Record<string, unknown>) => onALine('works', 'circuit', {}, data)

  it('is the circuits on its own schedule for a piece of work, and what most homes have before there is one', () => {
    expect(line({})).toEqual(expect.arrayContaining(['Sockets (ring)', 'Lights', 'Cooker']))
    const one = { id: 'a', f: { name: 'Consumer unit' }, circuits: [{ no: '4', desc: 'Kitchen sockets' }, { no: '5', desc: '' }] }
    expect(line({ boards: [one] })).toEqual(['4. Kitchen sockets'])
    expect(line({ boards: [one, { id: 'b', f: { name: 'Garage' }, circuits: [{ no: '1', desc: 'Lights' }] }] })).toEqual(['Consumer unit · 4. Kitchen sockets', 'Garage · 1. Lights'])
  })

  it('is a device and a cable in words on a charge point, as the job says them where they are drawn', () => {
    const drawn = newCertificate('ev', buildDemo(), S).data
    for (const [id, like] of [['devRating', /^(MCB|RCBO) [BC]\d+ A$/], ['liveCsa', /^\S.* \d+(\.\d+)? mm²$/]] as const) {
      expect(drawn[id], id).toMatch(like)
      const list = says(offered('ev', id, {}, p))
      expect(list.length, id).toBeGreaterThan(3)
      for (const x of list) expect(x, id).toMatch(like)
    }
    expect(says(offered('ev', 'circuitRef', {}, p))).toContain('EV charge point')
    // a job sheet is filled in at the end of the job as often as at the door
    expect(says(offered('handover', 'jobArrive', {}, p))).toEqual(['Now', '08:00', '08:30'])
    expect(says(offered('handover', 'jobLeave', {}, p))).toEqual(['Now'])
    // and where it was isolated is a board and what is in it
    expect(says(offered('isolation', 'dbRef', {}, p))).toContain('Consumer unit, circuit-breaker')
    expect(says(offered('isolation', 'dbRef', {}, buildDemo()))).toEqual(['Consumer unit', 'Garage CU'])
    // on a Minor Works each of them is a figure
    expect(says(offered('meiwc', 'devRating', {}, p))).toContain('32')
  })
})

describe('one press for every line of a list', () => {
  /** What the big press over the lines writes, as the screen has it. */
  const pressed = (t: Table, list: Row[]) => {
    const all = downs(t, list.filter((r, i) => isOfAll(t, { r, i })))
    const whole = all.find((x) => x.id === 'all') ?? all[0]
    return { whole, after: whole ? fillDown(t, list, whole.cols) : list }
  }

  it('is said of as many of them as it says it is for, where the form has the lines on it already', () => {
    let seen = 0
    for (const f of PICKS)
      for (const t of f.sections.filter((x): x is Table => x.kind === 'table' && !!x.fixed && !!x.starts)) {
        const start = t.starts!.map((r) => ({ ...r }))
        const { whole, after } = pressed(t, start)
        if (!whole) continue
        seen++
        expect(after.filter((r, i) => r !== start[i]), `${f.id} ${t.id}`).toHaveLength(whole.n)
        expect(pressed(t, after).whole, `${f.id} ${t.id}`).toBeUndefined()
      }
    expect(seen).toBeGreaterThan(0)
  })

  it('says each of the final circuits of a visual report is satisfactory, but for what is not there or was crossed', () => {
    const t = pickOf('visual')!.sections.find((x): x is Table => x.kind === 'table' && x.id === 'finals')!
    const start = rowsOf(t, newCertificate('visual', newProject('A job'), S).data)
    expect(pressed(t, start).whole?.n).toBe(10)
    const said = pressed(t, start.map((r, i) => (i === 4 ? { ...r, result: 'N/A' } : i === 6 ? { ...r, result: t.columns[1].options!.find((x) => /^urgent/i.test(x))! } : r))).after.map((r) => r.result)
    expect(said.filter((x) => x === 'Satisfactory')).toHaveLength(8)
    expect(said[4]).toBe('N/A')
    expect(said[6]).toMatch(/^urgent/i)
  })

  it('leaves out a line that the form began and nobody has touched, where the lines are not always the same ones', () => {
    const t: Table = { kind: 'table', id: 'x', title: 'Things', starts: [{ what: 'One' }, { what: 'Two' }], columns: [{ id: 'what', label: 'What', w: 8 }, { id: 'where', label: 'Where', w: 8 }, { id: 'result', label: 'Result', w: 5, type: 'select', options: ['', 'Pass', 'Fail'] }] }
    const { whole, after } = pressed(t, [{ what: 'One' }, { what: 'Two', where: 'Loft' }])
    expect(whole?.n).toBe(1)
    expect(after.map((r) => r.result ?? '')).toEqual(['', 'Pass'])
  })
})

describe('the consumer unit on a visual report', () => {
  const f = pickOf('visual')!
  const RCBOS = boxesById(f).get('cuDevices')!.f.options!.find((x) => /^RCBO/.test(x))!
  const MCBS = boxesById(f).get('cuDevices')!.f.options!.find((x) => /^Circuit-breakers/.test(x))!
  const after = (was: Record<string, unknown>, now: Record<string, unknown>) => {
    const d = { ...was, ...now }
    keepInStep(f, was, d)
    return [d.cuRcd ?? '', d.cuRcdBs ?? '']
  }

  it('has an RCD on every circuit, to the standard of an RCBO, where RCBOs are all there is', () => {
    expect(after({}, { cuDevices: RCBOS })).toEqual(['Every circuit', 'BS EN 61009'])
    // and no longer once there is something else in it as well
    expect(after({ cuDevices: RCBOS, cuRcd: 'Every circuit', cuRcdBs: 'BS EN 61009' }, { cuDevices: `${MCBS}; ${RCBOS}` })).toEqual(['', ''])
    expect(after({}, { cuDevices: MCBS })).toEqual(['', ''])
    // what somebody has said himself stays, and the RCD of a main switch may be to another standard
    expect(after({ cuRcd: 'Some circuits', cuRcdBs: 'BS EN 61008' }, { cuDevices: RCBOS })).toEqual(['Some circuits', 'BS EN 61008'])
    expect(after({ mainSwitch: 'RCD' }, { cuDevices: RCBOS })).toEqual(['Every circuit', ''])
  })

  it('is asked for on a job with nothing drawn, and what is left empty is said before it goes out', () => {
    const p = newProject('A job')
    const c = newCertificate('visual', p, S)
    expect(offered('visual', 'cuRcdIdn', {}, p).map((o) => o.says)).toEqual(expect.arrayContaining(['30', '100', '300']))
    const left = (data: Record<string, unknown>) => checkCertificate(f, { ...c, data: { ...c.data, ...data } }, p).filter((r) => r.code === 'empty' && r.section === 'particulars').map((r) => r.field)
    expect(left({})).toEqual(expect.arrayContaining(['dbWhere', 'mainSwitch', 'cuDevices', 'cuRcd', 'cuCondition']))
    // what hangs on another answer waits for it
    expect(left({})).not.toContain('cuRcdIdn')
    expect(left({ dbWhere: 'Hall', mainSwitch: 'Isolator', cuDevices: RCBOS, cuBreakers: 'B', cuRcd: 'Every circuit', cuRcdBs: 'BS EN 61009', cuCondition: 'Satisfactory' })).toEqual(['cuRcdIdn'])
    expect(left({ dbWhere: 'Hall', mainSwitch: 'Isolator', cuDevices: MCBS, cuBreakers: 'B', cuRcd: 'None', cuCondition: 'Satisfactory' })).toEqual([])
    // on a job that is drawn all of it but how it looks is there already
    expect(checkCertificate(f, newCertificate('visual', buildDemo(), S), buildDemo()).filter((r) => r.code === 'empty' && r.section === 'particulars').map((r) => r.field)).toEqual(['cuCondition'])
  })
})

describe('putting right what a report found', () => {
  /** A job whose report left two things coded C2, one FI and one C3, and the confirmation that they were put right. */
  function follows() {
    const p = buildDemo()
    const report = newCertificate('eicr', p, S)
    const found = [['C2', 'No RCD protection for socket-outlets', 'Kitchen'], ['C2', 'Main bonding to the gas installation is missing', 'Utility'], ['FI', 'Low insulation resistance: the cause is to be found', 'Garage'], ['C3', 'No label at the main switch', 'Hall']]
    Object.assign(report, { status: 'issued', issued: '2027-01-11', laid: LAID, data: { ...report.data, inspDateFrom: '2027-01-10', inspDateTo: '2027-01-10', obs: found.map(([code, text, where]) => ({ code, text, where, item: '' })) } })
    const mw: Certificate = { ...newCertificate('meiwc', p, S), number: 'MW-0009' }
    p.certificates = [report, mw]
    return { p, c: newCertificate('remedial', p, S, { about: report }), t: pickOf('remedial')!.sections.find((x): x is Table => x.kind === 'table')! }
  }
  const said = (c: Certificate, p: Project) => checkCertificate(pickOf('remedial')!, c, p).filter((r) => r.section === 'works').map((r) => r.text)

  it('asks what was done and when only of what has been done, and the check says it once', () => {
    const { p, c, t } = follows()
    const list = rowsOf(t, c.data)
    expect(list.map((r) => [r.code, gapsOn(t, r).map((x) => x.id)])).toEqual([['C2', ['done']], ['C2', ['done']], ['FI', ['done']]])
    expect(said(c, p)).toEqual(['Work done: 3 lines have nothing under “Done”.'])
    const part = { ...c, data: { ...c.data, 'tbl:works': list.map((r, i) => ({ ...r, done: i ? '✓' : '✗' })) } }
    expect(rowsOf(t, part.data).map((r) => gapsOn(t, r).map((x) => x.id))).toEqual([[], ['how', 'date'], ['how', 'date']])
    expect(said(part, p)).toEqual(['Work done: 2 lines have nothing under “What was done”.', 'Work done: 2 lines have nothing under “Date”.'])
  })

  it('has the day put on all of them at one press, and the work finished on the last of those days', () => {
    const { c, t } = follows()
    const f = pickOf('remedial')!
    const list = rowsOf(t, c.data)
    // not before they are done
    expect(alikeOn(t, list).map((x) => x.c.id)).toEqual([])
    const done = fillDown(t, list, ['done']).map((r, i) => (i === 1 ? { ...r, done: '✗' } : r))
    expect(alikeOn(t, done).map((x) => [x.c.id, x.options, x.n])).toEqual([['date', ['Today'], 2]])
    const day = putAlike(t, done, alikeOn(t, done)[0].c, 'Today', '2027-01-20')
    expect(day.map((r) => r.date)).toEqual(['2027-01-20', '', '2027-01-20'])
    const after = (was: Row[], now: Row[], more = {}) => {
      const d: Record<string, unknown> = { ...c.data, ...more, 'tbl:works': now }
      keepInStep(f, { ...c.data, ...more, 'tbl:works': was }, d)
      return d.dateCompleted ?? ''
    }
    expect(after(done, day)).toBe('2027-01-20')
    expect(after(day, day.map((r, i) => (i === 2 ? { ...r, date: '2027-01-22' } : r)), { dateCompleted: '2027-01-20' })).toBe('2027-01-22')
    // the day that somebody gave himself stays
    expect(after(done, day, { dateCompleted: '2027-02-01' })).toBe('2027-02-01')
  })

  it('offers what is commonly done about what was found, and the number of the certificate for it', () => {
    const { p, c, t } = follows()
    const how = rowsOf(t, c.data).map((r) => onALine('works', 'how', r))
    expect(how.map((x) => x[0])).toEqual(['RCBO fitted', 'Main bonding conductor fitted', 'Fault found and repaired'])
    expect(how[2]).toContain('Looked into: nothing had to be done')
    for (const o of OBS_LIBRARY) {
      const list = onALine('works', 'how', { code: o.code, fault: `${o.text} — Kitchen` })
      expect(list.length, o.text).toBeGreaterThan(0)
      expect(list.length, o.text).toBeLessThan(7)
      expect(new Set(list).size, o.text).toBe(list.length)
    }
    // and what was found, on a report that is copied from paper: of its code, and by what has been typed of it
    expect(onALine('works', 'fault', {})).toEqual([])
    expect(onALine('works', 'fault', { code: 'C2' })).toHaveLength(6)
    expect(onALine('works', 'fault', { code: 'C2', fault: 'rcd' })).toEqual([OBS_LIBRARY.find((o) => o.code === 'C2' && /RCD/.test(o.text))!.text])
    expect(onALine('works', 'fault', { fault: 'the hall light flickers' })).toEqual([])
    // where it was found says nothing of what was done
    expect(onALine('works', 'how', { code: 'C2', fault: 'Socket-outlet loose on the wall — Smoke alarm cupboard' })[0]).toBe('Connections made good')
    expect(onALine('works', 'cert', {}, c.data, p)).toEqual(['MW-0009'])
  })
})

describe('what is still to be done', () => {
  it('is never said to be nothing, where it is only asked because something is', () => {
    const list = offered('remedial', 'outstanding', {}, buildDemo()).map((x) => x.says)
    expect(list.length).toBeGreaterThan(2)
    expect(list.filter((x) => /^(none|n\/a)$/i.test(x))).toEqual([])
  })
})

describe('started on the wrong form', () => {
  /** A certificate on a job, turned into another form. */
  const turned = (c: Certificate, to: string, p: Project): Certificate => {
    const q: Project = { ...p, certificates: [structuredClone(c)] }
    changeForm(q, c.id, newCertificate(to, q, S, { scope: c.covers }), formOf(c)!, pickOf(to)!)
    return q.certificates[0]
  }
  const typed = {
    extent: 'One socket-outlet added in the kitchen', dbRef: 'Consumer unit', dbWhere: 'Hall, consumer unit', ze: '0.21', circuitNo: '4', circuitRef: 'Kitchen sockets', refMethod: 'C', wiringType: 'A', liveCsa: '2.5', cpcCsa: '1.5',
    devBs: 'BS EN 61009', devType: 'B', devRating: '32', devKa: '6', maxZs: '1.37', ring: 'Yes', rcdType: 'A', rcdBs: 'BS EN 61009', rcdRating: '32', rcdIdn: '30', afddFitted: 'No',
    ringR1: '0.42', ringRn: '0.43', ringR2: '0.68', r1r2: '0.28', irV: '500', irLL: '>999', irLE: '200', polarity: 'Yes', zs: '0.49', rcdMs: '18', rcdBtn: 'No', circuitRemarks: 'Neutrals told apart',
  }
  const line = { no: '4', desc: 'Kitchen sockets', method: 'C', wiring: 'A', live: '2.5', cpc: '1.5', bs: 'BS EN 61009', type: 'B', rating: '32', ka: '6', maxZs: '1.37', rcdType: 'A', rcdIdn: '30', r1: '0.42', rn: '0.43', r2: '0.68', r1r2: '0.28', irV: '500', irLL: '>999', irLE: '200', pol: '✓', zs: '0.49', rcdMs: '18', rcdBtn: '✗', afdd: 'N/A', remarks: 'Neutrals told apart' }

  it('puts nothing of a charge point in the columns of a schedule, where its device and its cable are in words', () => {
    const p = buildDemo()
    const ev = newCertificate('ev', p, S)
    expect(ev.data).toMatchObject({ circuitRef: expect.stringMatching(/EV charge point/), devRating: expect.stringMatching(/ A$/), liveCsa: expect.stringMatching(/mm²$/) })
    const lines = (c: Certificate) => boards(c.data).map((b) => [b.f.name, b.circuits.map((r) => [r.no, r.desc, r.rating, r.live])])
    for (const to of ['eic', 'eicr']) {
      expect(lines(turned(ev, to, p)), to).toEqual(lines(newCertificate(to, p, S)))
      expect(turned(newCertificate(to, p, S), 'ev', p).data, to).toMatchObject({ circuitRef: ev.data.circuitRef, devRating: ev.data.devRating, liveCsa: ev.data.liveCsa })
    }
  })

  it('keeps every reading of the circuit when a Minor Works has to be an installation certificate, or one for several', () => {
    const p = newProject('A job')
    const mw = newCertificate('meiwc', p, S)
    Object.assign(mw.data, typed)
    for (const to of ['eic', 'eic:one', 'meiwc-many', 'eicr'].filter((x) => pickOf(x))) {
      const c = turned(mw, to, p)
      const list = boards(c.data)
      expect(list.map((b) => b.circuits.length), to).toEqual([1])
      expect(list[0].circuits[0], to).toMatchObject(line)
      expect(list[0].f, to).toMatchObject({ name: 'Consumer unit', location: 'Hall, consumer unit' })
      // the impedance at the board is not the one at the origin
      if (to === 'meiwc-many') expect(c.data.ze).toBe('0.21')
      else expect([list[0].f.zdb, c.data.ze ?? ''], to).toEqual(['0.21', ''])
    }
    // and back again it says what it said
    const back = turned(turned(mw, 'meiwc-many', p), 'meiwc', p)
    expect(Object.fromEntries(Object.keys(typed).map((k) => [k, back.data[k]]))).toEqual({ ...typed, extent: 'One socket-outlet added in the kitchen' })
    // with nothing said of a circuit there is no line for one
    expect(boards(turned(newCertificate('meiwc', p, S), 'eic', p).data)).toEqual([])
  })

  it('puts what was typed on the line of that circuit, and leaves the rest as the job has it', () => {
    const p = buildDemo()
    const [a, b] = p.circuits
    const mw = newCertificate('meiwc', p, S, { scope: [a.id] })
    const words = String(mw.data.extent).replace('Work on — ', '')
    Object.assign(mw.data, { zs: '0.77', extent: `One socket-outlet added — ${words}` })
    const many = turned(mw, 'meiwc-many', p)
    const row = boards(many.data).flatMap((x) => x.circuits).find((r) => r.cid === a.id)!
    expect(row).toEqual({ ...boards(newCertificate('meiwc-many', p, S, { scope: [a.id] }).data)[0].circuits[0], zs: '0.77' })
    expect(rows(many.data, 'works')).toMatchObject([{ rid: a.id, what: 'One socket-outlet added' }])
    expect(turned(many, 'meiwc', p).data).toMatchObject({ zs: '0.77', extent: `One socket-outlet added — ${words}`, circuitRef: a.name })
    // of several, the one the Minor Works is for: the first of those it covers
    const two = newCertificate('meiwc-many', p, S, { scope: [a.id, b.id] })
    boards(two.data).flatMap((x) => x.circuits).find((r) => r.cid === a.id)!.zs = '0.66'
    const one = turned(two, 'meiwc', p)
    expect([one.data.circuitRef, one.data.zs]).toEqual([a.name, '0.66'])
    // what the app wrote itself is written anew, in the words of the other form
    expect(turned(newCertificate('meiwc', p, S, { scope: [a.id] }), 'eic', p).data.extent).toBe(newCertificate('eic', p, S, { scope: [a.id] }).data.extent)
  })

  it('does not put the impedance at another board down as the one at the origin', () => {
    const p = buildSiteDemo()
    const main = new Set(p.boards.filter((b) => b.fedBy === 'origin').map((b) => b.id))
    const far = p.circuits.find((c) => !main.has(c.boardId))!
    const mw = newCertificate('meiwc', p, S, { scope: [far.id] })
    mw.data.ze = '0.44'
    const eic = turned(mw, 'eic', p)
    expect(eic.data.ze).toBe(newCertificate('eic', p, S, { scope: [far.id] }).data.ze)
    expect(boards(eic.data)[0].f.zdb).toBe('0.44')
    expect(turned(eic, 'meiwc', p).data.ze).toBe('0.44')
  })

  it('keeps its number where the two forms are numbered in one run', () => {
    const p = buildDemo()
    const mw = newCertificate('meiwc', p, S, { scope: [p.circuits[0].id] })
    vi.stubGlobal('window', globalThis)
    useStore.setState({ project: { ...p, certificates: [mw] } })
    const [now, count] = [() => useStore.getState().project!.certificates[0], () => useStore.getState().settings.certSeq]
    const before = count()
    putOnForm(now(), 'meiwc-many')
    expect([now().formId, now().number, count()]).toEqual(['meiwc-many', mw.number, before])
    putOnForm(now(), 'eic')
    expect(now().number).toMatch(/^EIC-/)
    vi.unstubAllGlobals()
  })

  it('reads the circuit of a Minor Works as the check does', () => {
    expect(Object.fromEntries(inBoxes())).toMatchObject(MINOR)
  })
})

describe('a template of a small job', () => {
  const p = buildDemo()
  const [first, other] = [p.circuits[0], p.circuits.find((c) => c.ocpd.rating === 6)!]
  const kept = (pick: string, c: Certificate) => newTemplate(pick, 'Extra socket', templateData(pickOf(pick)!, c.data, ALL_PARTS))
  const from = newCertificate('meiwc', p, S, { scope: [first.id] })
  from.data.extent = String(from.data.extent).replace('Work on', 'One socket-outlet added')
  const bare = (c: Certificate) => Object.fromEntries(Object.entries(c.data).filter(([k, v]) => k !== 'extent' && v !== '' && v !== undefined))

  it('keeps what was done, and not which circuit of which house it was done to', () => {
    expect(kept('meiwc', from).data.extent).toBe('One socket-outlet added')
    // the app's own words are written anew for every job
    expect(kept('eic', newCertificate('eic', p, S, { scope: [first.id] })).data.extent).toBeUndefined()
    expect(kept('eic', newCertificate('eic', p, S)).data.extent).toBeUndefined()
  })

  it('says nothing of a circuit that the job has', () => {
    for (const template of [kept('meiwc', from), newTemplate('meiwc', 'From before', { ...kept('meiwc', from).data, extent: from.data.extent })]) {
      const c = newCertificate('meiwc', p, S, { scope: [other.id], template })
      const plain = newCertificate('meiwc', p, S, { scope: [other.id] })
      expect(c.data.extent).toBe(String(plain.data.extent).replace('Work on', 'One socket-outlet added'))
      expect(bare(c)).toMatchObject(bare(plain))
      // with no such circuit drawn, it is what he always puts in
      expect(newCertificate('meiwc', newProject('A job'), S, { template }).data).toMatchObject({ extent: 'One socket-outlet added', liveCsa: '2.5', devRating: '32', earthCsa: '16' })
    }
    // one with no RCD is not given the one that the template has
    const q = structuredClone(p)
    Object.assign(q.circuits.find((c) => c.id === other.id)!, { rcd: false, ocpd: { type: 'MCB', curve: 'B', rating: 6 } })
    for (const b of q.boards) b.mainType = 'switch'
    const none = newCertificate('meiwc', q, S, { scope: [other.id], template: kept('meiwc', from) })
    expect([none.data.rcdType, none.data.rcdBs ?? '', none.data.rcdIdn ?? '']).toEqual(['N/A', '', ''])
  })

  it('leaves the charge point on the job as it is, and says the make where the job does not', () => {
    const q = buildDemo()
    const ev = newCertificate('ev', q, S)
    const template = newTemplate('ev', 'The usual', { evMake: 'Volta', evModel: 'Seven', devRating: 'MCB C40 A', liveCsa: 'SWA 10 mm²', evMode: 'Mode 3 — tethered' })
    const c = newCertificate('ev', q, S, { template })
    expect([c.data.devRating, c.data.liveCsa, c.data.evMode]).toEqual([ev.data.devRating, ev.data.liveCsa, 'Mode 3 — tethered'])
    expect(c.data.evMake).toBe(ev.data.evMake || 'Volta')
  })
})
