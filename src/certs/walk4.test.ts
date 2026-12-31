// Emergency lighting, solar and PAT testing, each from starting one to what the customer is handed.

import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { pretendSmall } from '../platform/small'
import { goesTo } from './actions'
import { newCertificate } from './autofill'
import { formOf, FORMS } from './forms'
import { coverText, noticeTo } from './front'
import { notGiven } from './lists'
import { againstPass, looks } from './looks'
import { operatorOf } from './operators'
import { buildPdf } from './pdf'
import { tidy } from './quick'
import { alikeOn, asksOn, downs, isApart, lineCame, lineWords, mayBeFine, nextBy, nextOnes, nextWith, overRange, putDown, titleOf } from './quickLines'
import { keepInStep, together } from './quickOffers'
import { backTo, gapsOn, quickSteps } from './quickSteps'
import { chkKey, tblKey, type Row } from './schema'
import { endsThin, rowsOnPages } from './tablePdf'
import { headsOver, isResult, tableOn, type Table } from './tables'
import { aboutTester, patTesterUsed, pickTester, testerHere, testersToPick } from './testers'

const S = defaultSettings()
const place = () => Object.assign(newProject('A made-up job'), { siteAddress: '14 Example Street, Sampletown', sitePostcode: 'SA1 1AA' })
const made = (pick: string, data: Record<string, unknown> = {}, p = place()): Certificate => {
  const c = newCertificate(pick, p, S)
  return { ...c, data: { ...c.data, ...data } }
}
/** What is on each page, line by line as it is printed. */
async function pages(c: Certificate, p = place()): Promise<string[][]> {
  const doc = await buildPdf(c, formOf(c)!, p, S)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1')))
}

const table = (form: string, id: string) => FORMS.find((x) => x.id === form)!.sections.find((x): x is Table => x.kind === 'table' && x.id === id)!

describe('appliances, one after another', () => {
  const items = table('pat', 'items')
  const kettle: Row = { tag: '001', desc: 'Kettle', location: 'Kitchen', cls: 'I', earth: '0.08', ir: '>299' }

  it('puts nothing down as fine that has something against it', () => {
    // 0.2 MΩ is too low for either class, and a crossed plug is crossed whatever was read
    const [low, crossed] = [{ ...kettle, tag: '002', ir: '0.2' }, { ...kettle, tag: '003', visual: '✗' }]
    expect([kettle, low, crossed].map((r) => mayBeFine(items, r))).toEqual([true, false, false])
    expect(againstPass(items, low)).toEqual([{ col: 'ir', why: 'the least is 1 MΩ' }])
    expect(againstPass(items, { ...kettle, earth: '1.4' })[0].why).toBe('the most is 0.1 Ω and its lead')
    expect(downs(items, [kettle, low, crossed])[0]).toMatchObject({ says: 'All ✓ and Pass', n: 1 })
    expect(downs(items, [low, crossed])).toEqual([])
    expect(putDown(items, kettle, downs(items, [kettle])[0].cols)).toMatchObject({ visual: '✓', works: '✓', result: 'Pass' })
    // nor on an extinguisher that was condemned
    expect(downs(table('extinguishers', 'extinguishers'), [{ item: '1', type: 'CO2', codes: 'Condemned' }])).toEqual([])
    // a light has no reading that decides it
    expect(downs(table('el-monthly', 'fittings'), [{ ref: '1', location: 'Office' }]).length).toBeGreaterThan(0)
  })

  it('has a box for what an RCD in a lead took to trip, and is no wider for the ones without', async () => {
    const lead: Row = { tag: '005', desc: 'Extension lead with an RCD', location: 'Workshop', cls: 'I', sort: 'Lead', visual: '✓', polarity: '✓', earth: '0.2', ir: '>299', works: '✓', result: 'Pass' }
    expect(asksOn(items, [kettle, lead], lead).rest.map((c) => c.id)).toContain('rcdMs')
    expect(againstPass(items, { ...lead, rcdMs: '28' })).toEqual([])
    expect([{ ...lead, rcdMs: '340' }, { ...lead, rcdMs: '>300' }].map((r) => againstPass(items, r))).toEqual([[{ col: 'rcdMs', why: 'the most is 300 ms' }], [{ col: 'rcdMs', why: 'the most is 300 ms' }]])
    const on = async (r: Row) => (await pages(made('pat', { [tblKey('items')]: [{ ...kettle, visual: '✓', works: '✓', result: 'Pass' }, r] }))).flat().join(' ')
    expect(await on(lead)).not.toContain('RCD trip time')
    expect(await on({ ...lead, rcdMs: '28' })).toContain('RCD trip time')
  })

  it('asks why one was not tested, and for nothing that was found on it', () => {
    const left: Row = { tag: '004', desc: 'Fan heater', location: 'Office', cls: 'I', result: 'Not tested' }
    const ids = (r: Row) => asksOn(items, [kettle, r], r).ask.map((c) => c.id)
    expect(ids({ ...left, result: '' })).toEqual(expect.arrayContaining(['visual', 'works', 'earth', 'ir', 'result']))
    expect(ids(left).filter((x) => ['visual', 'works', 'earth', 'ir', 'result', 'action', 'notes'].includes(x))).toEqual(['result', 'action', 'notes'])
    // it is finished, and is not one of those that are fine
    expect([gapsOn(items, left), lineCame(items, left).says, downs(items, [left])]).toEqual([[], 'Not tested', []])
    // what was looked at before it was left is still there to be seen
    expect(ids({ ...left, visual: '✓' })).toContain('visual')

    const said = (r: Row, more = {}) => looks(FORMS.find((x) => x.id === 'pat')!, made('pat', { [tblKey('items')]: [r], ...more }), place(), '2027-01-04').filter((x) => x.code === 'why-not').map((x) => `${x.level}: ${x.text}`)
    expect(said(left)).toEqual(['info: Item 004, Fan heater: it was not tested, and nothing says why.'])
    expect([said({ ...left, action: 'In use' }), said({ ...left, notes: 'Locked away' }), said(left, { comments: 'The office was locked' }), said({ ...left, result: 'Pass' })]).toEqual([[], [], [], []])
  })

  it('says what a limit is wherever one is printed', async () => {
    const limit = async (pick: string, id: string, r: Row) => (await pages(made(pick, { [tblKey(id)]: [r] }))).flat().filter((x) => /LIM.*could not be tested/.test(x)).length
    expect(await limit('el-periodic', 'luminaires', { ref: '1', location: 'Office', func: '✓', duration: 'LIM' })).toBe(1)
    expect(await limit('el-periodic', 'luminaires', { ref: '1', location: 'Office', func: '✓', duration: '✓' })).toBe(0)
    // this one says so of its own
    expect(await limit('pv-array', 'strings', { string: '1', pol: 'LIM' })).toBe(1)
  })

  it('begins the next one with what it is, or where it is', () => {
    const [things, lights] = [nextBy(items)!, nextBy(table('el-completion', 'luminaires'))!]
    expect([things.col.id, things.same, lights.col.id, lights.same]).toEqual(['desc', false, 'location', true])
    // what it is already is what “Another the same” is for
    expect(nextOnes(things, kettle, ['Monitor', 'Kettle', 'Toaster', 'Monitor'])).toEqual(['Monitor', 'Toaster'])
    // and somebody goes round from one room to the next
    expect(nextOnes(lights, { location: 'Reception' }, ['Office', 'Reception', 'Corridor', 'Store'])).toEqual(['Corridor', 'Store', 'Office'])
    expect(nextOnes(lights, { location: 'Shed' }, ['Office', 'Store'])).toEqual(['Office', 'Store'])

    const monitor = { tag: '002', desc: 'Monitor', make: 'Example', location: 'Office', cls: 'II', ir: '>299', visual: '✓', works: '✓', result: 'Pass' }
    const got = nextWith(items, [kettle, monitor, { ...kettle, tag: '003', location: 'Office' }], things, 'Monitor')
    // it is another monitor, in the room that the last one was in, with the class of the one before it and none of what was found on it
    expect(got.at).toBe(3)
    expect(got.rows[3]).toMatchObject({ tag: '004', desc: 'Monitor', location: 'Office', cls: 'II', make: '', ir: '', visual: '', works: '', result: '' })
    const light = nextWith(table('el-completion', 'luminaires'), [{ ref: '1', location: 'Office', type: 'Bulkhead', func: '✓', duration: '✓', notes: 'New lamp' }], lights, 'Store')
    expect(light.rows[1]).toMatchObject({ ref: '2', location: 'Store', type: 'Bulkhead', func: '', duration: '', notes: '' })

    // where neither is so there is nothing to press: strings are numbered, and what the form began is there already
    expect([nextBy(table('pv-array', 'strings')), nextBy(table('sseg', 'sources')), nextBy(table('pat', 'passLimits'))]).toEqual([undefined, undefined, undefined])
  })

  it('offers again what the tester shows for more than it can read', () => {
    const ir = items.columns.find((c) => c.id === 'ir')!
    expect(overRange(ir, [{ ir: '>99.9' }, { ir: '12.4' }, { ir: '>99.9' }, {}])).toEqual(['>99.9'])
    expect(overRange(ir, [{ ir: '12.4' }])).toEqual([])
    const earth = items.columns.find((c) => c.id === 'earth')!
    expect([tidy(earth, '.08'), tidy(earth, '0.08'), tidy(earth, '1.2'), tidy(items.columns.find((c) => c.id === 'desc')!, '.NET box')]).toEqual(['0.08', '0.08', '1.2', '.NET box'])
  })

  it('is come back to in the list, though the ones that are on it so far have everything', () => {
    const fine: Row = { ...kettle, visual: '✓', works: '✓', result: 'Pass' }
    const at = (rows: Row[], left?: { at: string; seen: string[] }) => {
      const c = made('pat', { [tblKey('items')]: rows })
      return backTo(quickSteps(formOf(c)!, c, place(), S), left).id
    }
    expect(at([fine], { at: 't:items', seen: ['who'] })).toBe('t:items')
    expect(at([{ ...fine, result: '' }], { at: 't:items', seen: ['who'] })).toBe('t:items')
    // it opens at the beginning for whoever has not been in it, and what has nothing left to do in it is gone on from
    expect(at([fine])).toBe('who')
    const c = made('pat', { clientName: 'P Lowe', clientAddress: '1 Mill Lane, Westbury', siteAddress: '1 Mill Lane, Westbury', visitDate: '2026-12-31' })
    const steps = quickSteps(formOf(c)!, c, place(), S).map((x) => (x.id === 'who' ? { ...x, done: true } : x))
    expect(backTo(steps, { at: 'who', seen: [] }).id).not.toBe('who')
  })

  it('goes on with the tester that the last ones were tested with', () => {
    pretendSmall(true)
    const s = defaultSettings()
    s.instruments.mft = 'WIRING 1'
    expect(made('pat').data.instMft ?? '').toBe('')
    patTesterUsed(s, { instMft: 'PAT 41', instMake: 'Example PAT 4', instCal: '2026-03-02' })
    expect(aboutTester(s, 'PAT 41')).toEqual({ instMake: 'Example PAT 4', instCal: '2026-03-02' })
    expect(newCertificate('pat', place(), s).data).toMatchObject({ instMft: 'PAT 41', instMake: 'Example PAT 4', instCal: '2026-03-02' })
    // the tester for the wiring is not for appliances, and the other way about it is one more
    patTesterUsed(s, { instMft: 'PAT 42' })
    expect([testersToPick(s, 'PAT 42', true), testersToPick(s, 'WIRING 1')]).toEqual([['PAT 41'], ['PAT 42', 'PAT 41']])
    // what was said of one is never left beside the number of another
    const d: Record<string, unknown> = { instMft: 'PAT 41', instMake: 'Example PAT 4', instCal: '2026-03-02' }
    pickTester(s, d, 'PAT 42', true)
    expect(d).toEqual({ instMft: 'PAT 42', instMake: '', instCal: '' })
    pickTester(s, d, 'PAT 41', true)
    expect(d).toEqual({ instMft: 'PAT 41', instMake: 'Example PAT 4', instCal: '2026-03-02' })
    pretendSmall(false)
  })

  it('goes on with it after one has gone out for what somebody else tested with theirs', () => {
    pretendSmall(true)
    const s = defaultSettings()
    patTesterUsed(s, { instMft: 'PAT 41', instMake: 'Example PAT 4', instCal: '2026-03-02' })
    // the records of their round named it, and it is in their van
    patTesterUsed(s, { instMft: 'SN 90210', instMake: 'Seacroft Prime' }, { instMft: 'SN 90210' })
    patTesterUsed(s, { instMft: 'PAT 41, SN 90210' }, { instMft: 'PAT 41, SN 90210' })
    // or somebody wrote the second one beside the first
    patTesterUsed(s, { instMft: 'PAT 41, SN 90210' }, { instMft: 'PAT 41' })
    expect([testerHere(s, true), testersToPick(s, '', true)]).toEqual(['PAT 41', ['PAT 41']])
    // what was written of theirs is there the next time that they have been round
    expect(aboutTester(s, 'SN 90210')).toEqual({ instMake: 'Seacroft Prime', instCal: undefined })
    // one that somebody put there themselves is what this device goes on with
    patTesterUsed(s, { instMft: 'PAT 88' }, { instMft: 'PAT 41' })
    expect(testerHere(s, true)).toBe('PAT 88')
    pretendSmall(false)
  })

  it('goes on with it still after one has gone out on an example, whose tester is made up', () => {
    pretendSmall(true)
    const s = defaultSettings()
    patTesterUsed(s, { instMft: 'PAT 41' })
    useStore.setState({ project: Object.assign(place(), { example: 'work' }) })
    patTesterUsed(s, { instMft: 'PAT 99' })
    useStore.setState({ project: null })
    expect(newCertificate('pat', place(), s).data.instMft).toBe('PAT 41')
    pretendSmall(false)
  })
})

describe('the notice to the network operator', () => {
  const form = FORMS.find((x) => x.id === 'sseg')!
  const names = form.sections.flatMap((x) => (x.kind === 'fields' ? x.fields.filter((f) => f.id === 'dno') : []))[0].options!

  it('goes to whoever has the supply, once its number is there', () => {
    const to = (area: string) => operatorOf(`${area} 0000 0000 000`, names)
    // as the form itself has it in words
    expect(['10', '12', '19'].map(to)).toEqual(Array(3).fill('UK Power Networks'))
    expect(['11', '14', '21', '22'].map(to)).toEqual(Array(4).fill('National Grid Electricity Distribution'))
    expect(['13', '18', '15', '23', '16', '17', '20', '24'].map(to)).toEqual(['SP Energy Networks', 'SP Energy Networks', 'Northern Powergrid', 'Northern Powergrid', 'SP Electricity North West', 'Scottish and Southern Electricity Networks', 'Scottish and Southern Electricity Networks', 'Independent network operator (IDNO)'])
    // half a number says nothing, and the long one on a bill has it at the end
    expect([operatorOf('10 0000', names), to('09'), operatorOf('01 801 101 23 0000 0000 000', names)]).toEqual(['', '', 'Northern Powergrid'])
    const d: Record<string, unknown> = { mpan: '1600000000000' }
    keepInStep(form, {}, d)
    expect(d.dno).toBe('SP Electricity North West')
    // whoever says another one is not put right
    const own = { mpan: '1000000000000', dno: 'Northern Powergrid' }
    keepInStep(form, { ...own, mpan: '' }, own)
    expect(own.dno).toBe('Northern Powergrid')
  })

  it('is sent to them, and then a copy of it to the customer', () => {
    const p = place()
    p.client = { ...p.client, name: 'P Lowe', email: 'p.lowe@mail.example' }
    const c: Certificate = { ...made('sseg', { mpan: '1100000000000', dno: 'National Grid Electricity Distribution', gUnder: 'G98', pvCommissioned: '2026-12-31' }, p), number: 'SSEG-0001', status: 'issued', issued: '2026-12-31' }
    expect(goesTo(c, p)).toEqual([{ name: 'National Grid Electricity Distribution', email: '' }, { name: 'P Lowe', email: 'p.lowe@mail.example' }])
    const says = (who: string) => coverText(c, p, 'notice SSEG-0001', 'Carter Electrical', who)
    expect(says('National Grid Electricity Distribution')).toBe('Hello National Grid Electricity Distribution,\n\nHere is the notice SSEG-0001 for 14 Example Street. It is the notice under G98 of what was commissioned on 31 December 2026. The supply number is 1100000000000.\n\nCarter Electrical')
    expect(says('P Lowe')).toBe('Hello P Lowe,\n\nHere is the notice SSEG-0001 for 14 Example Street.\n\nCarter Electrical')
    // once they have it, the customer is next
    expect(goesTo({ ...c, sent: { at: '2026-12-31', to: 'National Grid Electricity Distribution' } }, p)[0].name).toBe('P Lowe')
    // an independent one goes by its own name, and where nobody has said which it is, it goes to the customer as everything else does
    expect(noticeTo({ ...c, data: { ...c.data, dno: 'Independent network operator (IDNO)', dnoOther: 'Example Networks' } })).toBe('Example Networks')
    expect(goesTo({ ...c, data: { ...c.data, dno: '' } }, p).map((x) => x.name)).toEqual(['P Lowe'])
    expect(goesTo(made('pat', {}, p), p).map((x) => x.name)).toEqual(['P Lowe'])
  })

  it('asks for that number with the address, and only there', () => {
    const where = (pick: string) => quickSteps(formOf(made(pick))!, made(pick), place(), S).filter((s) => s.boxes.some((b) => b.f.id === 'mpan')).map((s) => s.id)
    expect(where('sseg')).toEqual(['who'])
    expect(where('eic')).not.toContain('who')
  })
})

describe('a list of lights that the drawing gave', () => {
  const devices = table('el-devices', 'fittings')
  const drawn: Row[] = ['1', '2', '3'].map((ref) => ({ ref, location: 'Office', type: 'Bulkhead' }))

  it('is told once what is the same on all of them, and is asked for the odd one by itself', () => {
    expect(alikeOn(devices, drawn).map((x) => [x.c.label, x.n])).toEqual([['Lamp type', 3], ['Mode of operation', 3]])
    expect(alikeOn(devices, drawn.map((r, i) => ({ ...r, lampType: i ? 'LED' : '' }))).map((x) => x.c.id)).toEqual(['mode'])
    // what was found on a thing is never said of all of them this way. The service that every extinguisher was given was not found on it
    for (const f of FORMS) for (const s of f.sections) if (s.kind === 'table') for (const x of alikeOn(s, [{}, {}])) expect(isResult(x.c), `${f.id} ${x.c.id}`).toBe(x.c.id === 'codes')
  })
})

describe('a solar installation', () => {
  const strings = table('pv-array', 'strings')

  it('calls a string by its number, and not by how many modules are on it', () => {
    expect(lineWords(strings, { string: '1', modules: '12', voc: '452' }, 0)).toEqual({ no: '1', title: 'String 1', more: 'Quantity of modules 12 · 452 V' })
    expect(lineWords(strings, { string: '1', module: 'Example 420', modules: '12' }, 0)).toEqual({ no: '1', title: 'Example 420', more: 'Quantity of modules 12' })
    expect(titleOf(strings, { string: '1', modules: '12' })).toBeUndefined()
    expect(lineWords(strings, { string: '1' }, 0).title).toBe('')
  })

  it('asks for no MCS codes where it is not under MCS', () => {
    const products = table('pv-handover', 'products')
    const cols = (data: Record<string, unknown>) => tableOn(products, data).columns.map((c) => c.id)
    expect([cols({}), cols({ mcsIs: 'Yes' }), cols({ mcsIs: 'No' })].map((x) => x.includes('mcs'))).toEqual([true, true, false])
    // one that was put in before that was said is not lost
    expect(cols({ mcsIs: 'No', [tblKey('products')]: [{ desc: 'Inverter', mcs: 'EXA 0001' }] })).toContain('mcs')
  })

  it('does not take the battery for more of the same as the inverter', () => {
    const many = FORMS.flatMap((f) => f.sections.flatMap((x) => (x.kind === 'table' && !x.fixed && isApart(x) ? [`${f.id} ${x.id}`] : [])))
    expect(many).toEqual(['remedial works', 'pv-handover products'])
  })

  it('says in one press that everything on the list was handed over, and of nothing else that it applies', () => {
    const lists = FORMS.flatMap((f) => f.sections.flatMap((x) => (x.kind === 'checklist' && x.pick ? [[f.id, x] as const] : [])))
    expect(lists.filter(([, x]) => notGiven(x, {}).length).map(([id, x]) => `${id} ${x.id}`)).toEqual(['pv-handover papers'])
    const papers = lists.find(([id]) => id === 'pv-handover')![1]
    expect(notGiven(papers, { [chkKey('papers', '3')]: '✓' }).map((x) => x.no)).toHaveLength(papers.items.length - 1)
  })
})

describe('how many lights there are', () => {
  /** The step it is asked in, and what that is called. */
  const askedAt = (pick: string, data: Record<string, unknown> = {}, was?: ReadonlySet<string>) => {
    const c = made(pick, data)
    const x = quickSteps(formOf(c)!, c, place(), S, { was }).find((s) => s.boxes.some((b) => b.f.id === 'elCount' && b.asked))
    return x && [x.id, x.title]
  }

  it('is asked once they are on the list, where there is one', () => {
    expect(askedAt('el-periodic')).toEqual(['result', 'How it came out'])
    expect(askedAt('el-completion')).toEqual(['result', 'When it is next due'])
    expect(askedAt('el-small')).toEqual(['b:system', 'Details of the system'])
    // the box stays where it was asked, and is not asked for at all where the job says how many there are
    expect(askedAt('el-periodic', { elCount: '12' }, new Set(['elCount']))).toEqual(['result', 'How it came out'])
    expect(askedAt('el-periodic', { elCount: '12' })).toBeUndefined()
  })
})

describe('a system that somebody else put in', () => {
  const form = FORMS.find((x) => x.id === 'el-periodic')!
  const system = form.sections.flatMap((x) => (x.kind === 'fields' && x.fields.some((f) => f.id === 'systemMaker') ? x.fields : []))
  const five = ['commissioned', 'systemMaker', 'systemMakerPhone', 'systemInstaller', 'systemInstallerPhone']

  it('takes one press to say that nobody knows who made it, who fitted it or when', () => {
    const [it, ...more] = together(system, system, {})
    expect(more).toEqual([])
    expect(it.at).toBe('commissioned')
    expect(it.put).toEqual(Object.fromEntries(five.map((id) => [id, 'Not known'])))
    // whoever knows one of them is asked for the others by themselves
    expect(together(system, system, { systemMaker: 'Brightway' })).toEqual([])
  })

  it('does not ask for the number of a firm that is not known', () => {
    const after = (was: Record<string, unknown>, now: Record<string, unknown>) => {
      const d = { ...was, ...now }
      keepInStep(form, was, d)
      return [d.systemMakerPhone, d.systemInstallerPhone]
    }
    expect(after({}, { systemMaker: 'Not known' })).toEqual(['Not known', undefined])
    expect(after({ systemMaker: 'Not known', systemMakerPhone: 'Not known' }, { systemMaker: 'Brightway' })).toEqual(['', undefined])
    expect(after({ systemInstallerPhone: '01632 960111' }, { systemInstaller: 'Not known' })).toEqual([undefined, '01632 960111'])
  })
})

describe('the short test of every month on the certificate for either', () => {
  const lights = table('el-periodic', 'luminaires')
  const rows: Row[] = [{ ref: '1', location: 'Office', type: 'Bulkhead' }, { ref: '2', location: 'Stairs', type: 'Exit sign' }]
  const short = { testType: 'Monthly functional', visitDate: '2026-12-31', [tblKey('luminaires')]: rows }
  const full = { ...short, testType: 'Annual full duration' }

  it('does not say of any light that it lasted for as long as it should', () => {
    expect([short, full, { ...short, testType: '' }].map((d) => downs(tableOn(lights, d), rows)[0].cols)).toEqual([['func'], ['func', 'duration'], ['func', 'duration']])
    // pressed for all of them, there is nothing left on the list
    const list = (d: Record<string, unknown>) => quickSteps(form, { ...made('el-periodic'), data: d }, place(), S).find((x) => x.id === 't:luminaires')!.left
    const form = FORMS.find((x) => x.id === 'el-periodic')!
    const done = rows.map((r) => ({ ...r, func: '✓' }))
    expect([list({ ...short, [tblKey('luminaires')]: done }), list({ ...full, [tblKey('luminaires')]: done })]).toEqual([0, 2])
  })

  it('has no empty column for it on paper, and what was said of it before stays', async () => {
    const heads = async (d: Record<string, unknown>) => (await pages(made('el-periodic', d))).flat().filter((x) => /^Full duration$|^Full$/.test(x)).length
    expect(await heads(short)).toBe(0)
    expect(await heads(full)).toBe(1)
    expect(await heads({ ...short, [tblKey('luminaires')]: [{ ...rows[0], duration: '✓' }, rows[1]] })).toBe(1)
    expect(tableOn(lights, full)).toBe(lights)
    // the heading over the last three of the columns is still over those
    expect([short, full].map((d) => [...headsOver(tableOn(lights, d))].at(-1))).toEqual(Array(2).fill(['date', 'Where not as given above']))
    expect(tableOn(lights, short).groups).toEqual([['', 5], ['Where not as given above', 3]])
  })
})

describe('a long list on paper', () => {
  it('knows how many of the rows go on each page', () => {
    expect(rowsOnPages([], 100, 200)).toEqual([0])
    expect(rowsOnPages([50, 50, 50], 100, 200)).toEqual([2, 1])
    // with no room for one it begins on the next
    expect(rowsOnPages([50, 50, 50], 40, 200)).toEqual([3])
    // one that is taller than a page is by itself, and nothing goes round for ever
    expect(rowsOnPages([300, 50, 50], 100, 200)).toEqual([1, 2])
    expect(rowsOnPages([50, 300, 50], 100, 200)).toEqual([1, 1, 1])
    expect([endsThin([30, 2]), endsThin([30, 6]), endsThin([2]), endsThin([4, 3])]).toEqual([true, false, false, false])
  })

  it('never leaves the last page with a line or two on it', async () => {
    const thing = (n: number): Row => ({ tag: String(n + 1).padStart(3, '0'), desc: ['Kettle', 'Monitor', 'Extension lead', 'Fan heater'][n % 4], location: ['Kitchen', 'Reception'][n % 2], cls: 'II', visual: '✓', ir: '>299', works: '✓', result: 'Pass' })
    const ends = new Set<number>()
    for (let n = 24; n <= 72; n += 2) {
      const all = await pages(made('pat', { [tblKey('items')]: Array.from({ length: n }, (_, i) => thing(i)) }))
      const each = all.map((x) => x.filter((y) => /^0\d\d$/.test(y)).length).filter((x) => x > 0)
      expect(each.reduce((a, b) => a + b, 0), `${n}`).toBe(n)
      if (each.length > 1) expect(each[each.length - 1], `${n} on ${each.join(', ')}`).toBeGreaterThanOrEqual(5)
      ends.add(each.length)
    }
    // it was tried on one page, on two and on three
    expect(ends.size).toBeGreaterThan(1)
  }, 60000)
})

describe('an address on paper', () => {
  it('keeps the two halves of a postcode together', async () => {
    const ends: string[] = []
    // a word longer every time, so that the end of a line comes at every place in it
    for (let n = 0; n < 12; n++) {
      const all = await pages(made('el-monthly', { extent: `All of the emergency lighting at ${'x'.repeat(4 * n)} the hall, 14 Example Street, Sampletown and the hall next to it at SA1 1AA and in the yard` }))
      const lines = all.flat()
      ends.push(...lines.filter((x) => /\bSA1$|^1AA\b/.test(x)))
      expect(lines.some((x) => x.includes('SA1 1AA'))).toBe(true)
    }
    expect(ends).toEqual([])
  }, 60000)
})
