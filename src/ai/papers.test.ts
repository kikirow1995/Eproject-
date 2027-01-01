// What the AI writes on a certificate and a quote, and what it says that it did.

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/camera', async (real) => ({ ...(await real<typeof import('../features/camera')>()), pictureOf: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))

import { startCertificate } from '../certs/actions'
import { newCertificate } from '../certs/autofill'
import { pickId, PICKS } from '../certs/forms'
import { boxValue, tblKey, type Row, type SectionDef } from '../certs/schema'
import { newLine } from '../certs/tables'
import { openThisWay } from '../certs/way'
import { useAccount } from '../account/state'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { papersOf } from '../model/papers'
import { refsOf } from './refs'
import { runTool } from './tools'

// @ts-expect-error it is for the server, and has no types
const { TRADE } = (await import('../../supabase/ai/tools.mjs')) as { TRADE: { name: string; input_schema: { properties: Record<string, { description: string }> } }[] }

const S = () => useStore.getState()
const now = () => S().project!
const open = (p: Project) => useStore.setState({ project: p, own: null, past: [], future: [], index: [] })

beforeEach(() => {
  open(buildDemo())
  useAccount.setState({ me: { role: 'creator' } as never })
})

/** A draft of a form on the job, with what is on it. */
function draft(form: string, data: Record<string, unknown> = {}): { c: () => Certificate; set: (set: unknown) => ReturnType<typeof runTool>; ref: string } {
  const p = now()
  const c = newCertificate(form, p, S().settings)
  open({ ...p, certificates: [...p.certificates, { ...c, data: { ...c.data, ...data } }] })
  const ref = refsOf(now())('certificate', c.id)
  return { c: () => now().certificates.find((x) => x.id === c.id)!, set: (set) => runTool('certificate', { do: 'set', id: ref, set }), ref }
}
const PAT: Row[] = [
  { tag: '11', desc: 'Kettle', location: 'Kitchen', result: 'Pass', rid: 'a11' },
  { tag: '12', desc: 'Toaster', location: 'Kitchen', cls: 'I', earth: '0.08', result: '', rid: 'a12' },
  { tag: '13', desc: 'Lamp', location: 'Hall', result: 'Pass', rid: 'a13' },
]
const counted = (c: Certificate, id: string) => boxValue({ id, auto: true }, c.data, false)

describe('a list on a certificate', () => {
  it('has one line changed, and no other lost, with what ties it to its item', async () => {
    const { c, set } = draft('pat', { [tblKey('items')]: PAT })
    const r = await set({ items: [{ tag: '12', result: 'Fail', action: 'Taken out of use' }] })
    expect(r).toMatchObject({ did: 'Filled in the certificate', changed: true })
    expect(c().data[tblKey('items')]).toEqual([PAT[0], { ...PAT[1], result: 'Fail', action: 'Taken out of use' }, PAT[2]])
    expect(['patTested', 'patPassed', 'patFailed'].map((id) => counted(c(), id))).toEqual(['3', '2', '1'])
  })
  it('counts what was said in other words, and says what it cannot have', async () => {
    const { c, set } = draft('pat', { [tblKey('items')]: PAT })
    const r = await set({ items: [{ tag: '11', result: 'failed', visual: 'no', works: true, cls: 'i' }, { tag: '12', result: 'PASSED', visual: 'yes' }, { tag: '13', result: 'fine', cls: '2' }] })
    const rows = c().data[tblKey('items')] as Row[]
    expect(rows.map((x) => x.result)).toEqual(['Fail', 'Pass', 'Pass'])
    expect(rows[0]).toMatchObject({ visual: '✗', works: '✓', cls: 'I' })
    expect(counted(c(), 'patFailed')).toBe('1')
    expect(r.text).toContain('result of 13 in items is one of Pass / Fail / Not tested')
    expect(r.text).toContain('cls of 13 in items is one of I / II / II FE / III')
  })
  it('is told with what each column can have, and the number of each line', async () => {
    const { ref } = draft('pat', { [tblKey('items')]: PAT })
    const said = (await runTool('certificate', { do: 'read', id: ref })).text
    expect(said).toContain('result (Result: Pass / Fail / Not tested)')
    expect(said).toContain('visual (Visual inspection: ✓ / ✗ / N/A)')
    expect(said).toMatch(/\n {2}2\) 12 \| Toaster/)
  })
  it('is said to be given line by line, which an older copy of the app does not take for all of it', async () => {
    const { c, set } = draft('pat', { [tblKey('items')]: PAT })
    const words = TRADE.find((t) => t.name === 'certificate')!.input_schema.properties.set.description
    const like = JSON.parse(/A list: (\{.*?\} \} \})/.exec(words)![1]) as { items: unknown }
    // that one puts a list in the place of what is there, and says of anything else that it has no such box
    expect(Array.isArray(like.items)).toBe(false)
    expect(await set(like)).toMatchObject({ changed: true })
    expect(c().data[tblKey('items')]).toEqual([PAT[0], { ...PAT[1], result: 'Fail' }, PAT[2]])
  })
  it('gets a line more, or one less, by its number or its place', async () => {
    const pat = draft('pat', { [tblKey('items')]: PAT })
    await pat.set({ items: [{ tag: '14', desc: 'Iron' }, { tag: '11', delete: true }] })
    expect((pat.c().data[tblKey('items')] as Row[]).map((x) => [x.tag, x.desc])).toEqual([['12', 'Toaster'], ['13', 'Lamp'], ['14', 'Iron']])
    expect((await pat.set({ items: [{ tag: '99', delete: true }] })).text).toContain('99 is not there to be taken out')
    // two alarms in the one room are two lines
    const home = draft('fire-domestic', { [tblKey('alarms')]: [{ location: 'Kitchen', type: 'Heat' }] })
    expect((await home.set({ alarms: { 2: { location: 'Kitchen', type: 'Carbon monoxide' } } })).text).toMatch(/^All put in\. New lines: alarms line 2\.\n/)
    await home.set({ alarms: [{ line: 1, tested: '✓' }] })
    const rows = home.c().data[tblKey('alarms')] as Row[]
    expect(rows).toHaveLength(2)
    expect(rows).toMatchObject([{ location: 'Kitchen', type: 'Heat', tested: '✓' }, { location: 'Kitchen', type: 'Carbon monoxide' }])
  })
  it('has the line in that place changed where none goes by that number, on every form that has a list', async () => {
    const lists = PICKS.flatMap((f) => f.sections.filter((s): s is Extract<SectionDef, { kind: 'table' }> => s.kind === 'table' && !s.fixed).map((t) => ({ form: pickId(f), t })))
    expect(lists.length).toBeGreaterThan(15)
    for (const { form, t } of lists) {
      const [first, box] = [t.columns[0], t.columns.find((q, i) => i > 0 && !q.type)!]
      const rows = [1, 2, 3].map((i): Row => ({ ...newLine(t), ...(first.id !== t.numbered && !first.type && { [first.id]: `B01-X-00${i}` }), [box.id]: `as it was ${i}`, rid: `r${i}` }))
      const { c, set } = draft(form, { [tblKey(t.id)]: rows })
      const r = await set({ [t.id]: { 2: { [box.id]: 'as it is now' } } })
      expect(r.text, `${form} ${t.id}`).toMatch(/^All put in\.\n/)
      expect(c().data[tblKey(t.id)], `${form} ${t.id}`).toEqual([rows[0], { ...rows[1], [box.id]: 'as it is now' }, rows[2]])
    }
    // and where the lines are always the same ones, by the number of the one or by what it is
    const visual = draft('visual')
    await visual.set({ finals: { 2: { result: 'Satisfactory' } } })
    expect((visual.c().data[tblKey('finals')] as Row[]).map((x) => x.result === 'Satisfactory')).toEqual(Array.from({ length: 12 }, (_, i) => i === 1))
  })
  it('puts what one appliance came to down to no other: where it is not plain which is meant, that is said', async () => {
    const { c, set } = draft('pat', { [tblKey('items')]: PAT })
    // the second line is number 12, and there is no number 2
    const r = await set({ items: { 2: { result: 'Fail' } } })
    expect(r).toMatchObject({ wrong: true })
    expect(r.text).toContain('items has none that is 2, and line 2 is 12: put "line": 2 in it for that one, or "tag": "2" for a new one')
    expect(c().data[tblKey('items')]).toEqual(PAT)
    await set({ items: { 2: { line: 2, result: 'Fail' } } })
    expect((c().data[tblKey('items')] as Row[]).map((x) => x.result)).toEqual(['Pass', 'Fail', 'Pass'])
    expect((await set({ items: { 2: { tag: '2', desc: 'Iron' } } })).text).toContain('New lines: items 2.')
    expect((c().data[tblKey('items')] as Row[]).map((x) => [x.tag, x.desc])).toEqual([['11', 'Kettle'], ['12', 'Toaster'], ['13', 'Lamp'], ['2', 'Iron']])
    // two cables can be on the one loop, and what was read on one of them is not put down to the other
    const [one, two] = [{ circuit: 'Loop 1', cable: 'FP200' }, { circuit: 'Loop 1', cable: 'MICC' }]
    const wires = draft('fire-install', { [tblKey('cables')]: [one, two] })
    expect((await wires.set({ cables: { 'Loop 1': { ir: '200' } } })).text).toContain('Loop 1 is on lines 1 and 2 of cables: put "line": 1 in it for the first of them')
    await wires.set({ cables: { 2: { ir: '200' } } })
    expect(wires.c().data[tblKey('cables')]).toEqual([one, { ...two, ir: '200' }])
    await wires.set({ cables: { 3: { circuit: 'Loop 1', cable: 'SWA' } } })
    await wires.set({ cables: [{ circuit: 'Loop 2', cable: 'FP200' }, { circuit: 'Loop 2', cable: 'SWA' }] })
    expect((wires.c().data[tblKey('cables')] as Row[]).map((x) => `${x.circuit} ${x.cable}`)).toEqual(['Loop 1 FP200', 'Loop 1 MICC', 'Loop 1 SWA', 'Loop 2 FP200', 'Loop 2 SWA'])
    // and none of these has a number at all
    const bare = draft('pat', { [tblKey('items')]: [{ desc: 'Kettle' }, { desc: 'Toaster' }] })
    await bare.set({ items: { 2: { result: 'Fail' } } })
    expect(bare.c().data[tblKey('items')]).toEqual([{ desc: 'Kettle' }, { desc: 'Toaster', result: 'Fail' }])
  })
  it('has a new line by the number after the last, and by none further on', async () => {
    const [hall, landing] = [{ location: 'Hall', type: 'Optical smoke' }, { location: 'Landing', type: 'Optical smoke' }]
    const home = draft('fire-domestic', { [tblKey('alarms')]: [hall, landing] })
    for (const k of ['5', 'Kitchen']) expect((await home.set({ alarms: { [k]: { tested: '✓' } } })).text, k).toContain(`alarms has no line ${k}: it has 2, and "3" is a new one`)
    expect(home.c().data[tblKey('alarms')]).toEqual([hall, landing])
    await home.set({ alarms: { 3: { location: 'Kitchen', type: 'Heat' }, 4: { location: 'Bedroom 1', type: 'Heat' } } })
    expect((home.c().data[tblKey('alarms')] as Row[]).map((x) => x.location)).toEqual(['Hall', 'Landing', 'Kitchen', 'Bedroom 1'])
    // where they go by a tag, a place is not one: none is made up for it
    const pat = draft('pat', { [tblKey('items')]: [{ tag: 'B01-APP-001', desc: 'Kettle' }] })
    expect((await pat.set({ items: { 2: { desc: 'Iron' }, 'B01-APP-009': { desc: 'Lamp' } } })).text).toContain('New lines: items line 2 and B01-APP-009.')
    expect((pat.c().data[tblKey('items')] as Row[]).map((x) => [x.tag, x.desc])).toEqual([['B01-APP-001', 'Kettle'], ['', 'Iron'], ['B01-APP-009', 'Lamp']])
    const strings = draft('pv-array')
    await strings.set({ strings: { 1: { module: 'North roof' } } })
    await strings.set({ strings: { 2: { module: 'South roof' } } })
    expect((strings.c().data[tblKey('strings')] as Row[]).map((x) => [x.string, x.module])).toEqual([['1', 'North roof'], ['2', 'South roof']])
  })
  it('is never doubled by being said over again, nor by what is said of one that has only just been begun', async () => {
    const alarms = [{ location: 'Hall', type: 'Optical smoke' }, { location: 'Kitchen', type: 'Heat' }]
    const home = draft('fire-domestic', { [tblKey('alarms')]: alarms })
    const again = await home.set({ alarms: alarms.map((x) => ({ ...x, tested: '✓' })) })
    expect(again).toMatchObject({ wrong: true })
    expect(again.text).toContain('Not put in: a line of alarms with no number, for it has 2 already: { "alarms": { "1": { … } } } is the first of them, and "3" is a new one.\n')
    expect(home.c().data[tblKey('alarms')]).toEqual(alarms)
    // the drawing has three of them, and nobody has been told in what place each is
    const begun = async (set: unknown) => {
      open(buildDemo())
      const r = await runTool('certificate', { do: 'start', form: 'fire-domestic', set })
      return { r, rows: now().certificates.at(-1)!.data[tblKey('alarms')] as Row[] }
    }
    const plain = (await begun(undefined)).rows
    expect(plain).toHaveLength(3)
    for (const said of [[{ location: 'Hall', tested: '✓' }], { 1: { location: 'Kitchen', type: 'Heat' } }]) {
      const { r, rows } = await begun({ alarms: said })
      expect(r.text).toContain('Not put in: alarms, for it has come with 3 lines, which are below: say what is different with set, by the number of each.')
      expect(rows.map((x) => [x.location, x.type, x.tested])).toEqual(plain.map((x) => [x.location, x.type, x.tested]))
    }
    // one that has nothing on it yet has what was said put on it
    await runTool('certificate', { do: 'start', form: 'el-completion', set: { deviations: [{ detail: 'One light left out' }] } })
    expect(now().certificates.find((c) => c.formId === 'el-completion')!.data[tblKey('deviations')]).toMatchObject([{ detail: 'One light left out' }])
  })
  it('of what has failed keeps the last time that a light did, when it fails again', async () => {
    const march = { ref: 'EL3', failed: '2026-03-02', location: 'Stairs', rectify: 'Battery replaced', repaired: '2026-03-04' }
    const { c, set } = draft('el-periodic', { [tblKey('faults')]: [march] })
    const today = { ref: 'EL3', failed: '2026-12-31', location: 'Stairs' }
    for (const said of [[today], { EL3: today }]) expect((await set({ faults: said })).text).toContain('"2" is a new one')
    expect(c().data[tblKey('faults')]).toEqual([march])
    await set({ faults: { 2: today } })
    expect(c().data[tblKey('faults')]).toEqual([march, expect.objectContaining(today)])
    expect((c().data[tblKey('faults')] as Row[])[1].repaired).toBe('')
  })
  it('has a line taken out however that is said', async () => {
    for (const [gone, left] of [[true, 2], ['true', 2], ['Yes', 2], [1, 2], [false, 3], ['no', 3]] as const) {
      const { c, set } = draft('pat', { [tblKey('items')]: PAT })
      const r = await set({ items: { 12: { delete: gone } } })
      expect((c().data[tblKey('items')] as Row[]).map((x) => x.tag), String(gone)).toEqual(left === 2 ? ['11', '13'] : ['11', '12', '13'])
      expect(!!r.wrong, String(gone)).toBe(left === 3)
    }
  })
  it('begins in the empty lines that are there, and by the numbers as a checklist is said', async () => {
    const { c, set } = draft('meiwc-many')
    await set({ works: [{ what: 'A socket added in the hall' }, { n: '2', what: 'A light moved' }] })
    await set({ works: { 2: { where: 'Landing' } } })
    const rows = c().data[tblKey('works')] as Row[]
    expect(rows).toHaveLength(5)
    expect(rows.slice(0, 2)).toMatchObject([{ what: 'A socket added in the hall' }, { what: 'A light moved', where: 'Landing' }])
    // where the lines are always the same ones there are no others
    const visual = draft('visual')
    expect((await visual.set({ finals: [{ what: 'Cooker', result: 'Satisfactory' }, { what: 'Sauna', result: 'Satisfactory' }] })).text).toContain('finals has no Sauna, and no line can be added to it')
    expect((visual.c().data[tblKey('finals')] as Row[]).filter((x) => x.result === 'Satisfactory').map((x) => x.what)).toEqual(['Cooker'])
  })
  it('is told from a box of the same name, and no box ever says [object Object]', async () => {
    const fire = draft('fire-devices')
    const had = fire.c().data[tblKey('devices')] as Row[]
    await fire.set({ devices: [{ no: '1', zone: '1', location: 'Hall' }] })
    expect(had.length).toBeGreaterThan(0)
    expect(fire.c().data[tblKey('devices')]).toEqual([...had, expect.objectContaining({ no: '1', zone: '1', location: 'Hall' })])
    const el = draft('el-completion')
    await el.set({ deviations: 'None', siteAddress: { line: '1 High Street', town: 'Leeds', postcode: 'LS1 1AA' } })
    expect(el.c().data).toMatchObject({ deviations: 'None', siteAddress: '1 High Street, Leeds, LS1 1AA' })
    await el.set({ deviations: [{ decl: 'design', clause: '6.2', detail: 'One light left out' }] })
    expect(el.c().data).toMatchObject({ deviations: 'None', [tblKey('deviations')]: [{ decl: 'Design', clause: '6.2', detail: 'One light left out' }] })
    for (const x of [fire, el]) expect(JSON.stringify(x.c().data)).not.toContain('[object')
  })
})

describe('a certificate', () => {
  it('for one circuit is for that one, by its name as well, and is not begun for all of them where it is not there', async () => {
    const c = now().circuits[1]
    const n = now().certificates.length
    const lost = await runTool('certificate', { do: 'start', form: 'eicr', circuits: ['Sauna in the cellar'] })
    expect(lost).toMatchObject({ wrong: true })
    expect(lost.changed).toBeFalsy()
    expect(lost.text).toContain('there is no circuit "Sauna in the cellar" on this build')
    expect(now().certificates).toHaveLength(n)
    await runTool('certificate', { do: 'start', form: 'EICR', circuits: [c.name] })
    expect(now().certificates.at(-1)).toMatchObject({ formId: 'eicr', covers: [c.id] })
  })
  it('for a circuit by a name that two of them have is not begun for the first of them', async () => {
    const p = buildSiteDemo()
    const [main, other] = [p.circuits.find((c) => c.name === 'Lighting')!, p.circuits.find((c) => c.name === 'Lighting 2')!]
    other.name = 'Lighting'
    open(p)
    const n = now().certificates.length
    const r = await runTool('certificate', { do: 'start', form: 'meiwc', circuits: ['lighting'] })
    expect(r).toMatchObject({ wrong: true })
    const ref = refsOf(now())
    expect(r.text).toContain(`Nothing was started: there are 2 circuits called Lighting: ${ref('circuit', main.id)} on way ${main.way} of Main switchboard; ${ref('circuit', other.id)} on way ${other.way} of DB-B. Say which by its reference.`)
    expect(now().certificates).toHaveLength(n)
    await runTool('certificate', { do: 'start', form: 'meiwc', circuits: [ref('circuit', other.id)] })
    expect(now().certificates.find((c) => c.formId === 'meiwc')?.covers).toEqual([other.id])
  })
  it('comes up as the whole form, to look over what was put in, whichever way a new one opens for them', async () => {
    for (const quick of [true, false]) {
      openThisWay(quick)
      await runTool('certificate', { do: 'start', form: 'pat' })
      expect(S().ui).toMatchObject({ tab: 'certs', certId: now().certificates[0].id, certQuick: false })
      // and one that they are taken to, which they had left at a box of its own
      S().setUi({ tab: 'model', certId: undefined, certQuick: undefined })
      expect((await runTool('show', { id: refsOf(now())('certificate', now().certificates[0].id) })).text).toBe('The certificate is open.')
      expect(S().ui).toMatchObject({ tab: 'certs', certId: now().certificates[0].id, certQuick: false })
    }
    // what somebody begins themselves opens as they chose
    openThisWay(true)
    startCertificate('pat')
    expect(S().ui.certQuick).toBe(true)
  })
  it('says that it was begun or filled in only where it was', async () => {
    const { ref, set } = draft('eicr')
    for (const x of [{ do: 'start' }, { do: 'start', form: 'something' }, { do: 'set', id: ref }, { do: 'set', id: ref, set: { nothing: 1 } }, { do: 'set', id: 't:nope', set: { extent: 'All of it' } }]) {
      const was = now()
      const r = await runTool('certificate', x)
      expect([r.did, !!r.changed], JSON.stringify(x)).toEqual([undefined, false])
      expect(now(), JSON.stringify(x)).toBe(was)
    }
    expect(await set({ extent: 'All of it' })).toMatchObject({ did: 'Filled in the certificate', changed: true })
  })
  it('is never another than the one that was said', async () => {
    const { c } = draft('eicr')
    S().setUi({ certId: c().id })
    expect((await runTool('certificate', { do: 'set', id: 't:gone', set: { extent: 'Not for this one' } })).text).toContain('There is no certificate by that reference')
    expect(c().data.extent).not.toBe('Not for this one')
    // the one that is up is meant where none is said, and one goes by its number too
    await runTool('certificate', { do: 'set', set: { extent: 'The one that is up' } })
    expect(c().data.extent).toBe('The one that is up')
    await runTool('certificate', { do: 'set', id: c().number, set: { extent: 'By its number' } })
    expect(c().data.extent).toBe('By its number')
  })
  it('has a box that goes by the answer of another go with it, and come back with it', async () => {
    const { c, set } = draft('eicr')
    await set({ premises: 'Other', premisesOther: 'A converted mill' })
    expect(c().data).toMatchObject({ premises: 'Other', premisesOther: 'A converted mill' })
    await set({ premises: 'Domestic' })
    expect([c().data.premises, c().data.premisesOther]).toEqual(['Domestic', undefined])
    await set({ premises: 'Other' })
    expect(c().data.premisesOther).toBe('A converted mill')
  })
  it('names the boxes that may stay empty, and takes back a tick', async () => {
    const { c, ref, set } = draft('pat')
    expect((await runTool('certificate', { do: 'read', id: ref })).text).toMatch(/empty, and may stay so: .*instEarth \(Earth continuity tested at\)/)
    const eicr = draft('eicr')
    await eicr.set({ insp: { '1.1': '✓' } })
    await eicr.set({ insp: { '1.1': '' } })
    expect(eicr.c().data['chk:insp:1.1']).toBe('')
    expect((await eicr.set({ insp: 'all fine' })).text).toContain('insp is a checklist, each item by its number')
    await set({ visitDate: '2026-12-31' })
    expect(c().data.visitDate).toBe('2026-12-31')
  })
  it('of an example that is only looked at is not begun, and it is said how it can be', async () => {
    const p = now()
    useStore.setState({ project: { ...p, example: 'house' } as Project, locked: true })
    const was = now()
    for (const n of ['certificate', 'quote']) {
      const r = await runTool(n, { do: 'start', form: 'eic' })
      expect(r).toMatchObject({ wrong: true })
      expect([r.did, r.changed]).toEqual([undefined, undefined])
      expect(r.text).toMatch(/Keep a copy|looked at but not changed/)
    }
    expect(now()).toBe(was)
    useStore.setState({ locked: false })
  })
})

describe('a quote', () => {
  const start = async (set: Record<string, unknown> = {}) => {
    await runTool('quote', { do: 'start', set: { only_lines: true, hours: 0, lines: [{ text: 'Fit a cooker switch', price: 200 }], ...set } })
    const q = () => papersOf(now()).at(-1)!
    const ref = refsOf(now())('quote', q().id)
    return { q, set: (x: unknown) => runTool('quote', { do: 'set', id: ref, set: x }) }
  }
  it('takes so much in the hundred as that, and pounds as pounds', async () => {
    const { q, set } = await start()
    expect((await set({ discount: '10%' })).text).toContain('after £20.00 off')
    expect(q().discount).toBe(20)
    await set({ discount: '£15' })
    expect(q().discount).toBe(15)
    // whoever was told that a bare figure is so much in the hundred means that
    await set({ discount: 10 })
    expect(q().discount).toBe(20)
    // of what it comes to with the rest of what was said, and one step to take back
    const steps = S().past.length
    await set({ discount: '10%', add_lines: [{ text: 'Making good', qty: 2, price: '£50.00' }] })
    expect(q().discount).toBe(30)
    expect(S().past.length).toBe(steps + 1)
    expect((await set({ discount: '50' })).text).toContain('say it with its sign')
    expect(q().discount).toBe(30)
    await set({ discount: '0' })
    expect(q()).not.toHaveProperty('discount')
  })
  it('reads a price as it is written, and never makes one of what it cannot read', async () => {
    const { q, set } = await start()
    await set({ add_lines: [{ text: 'New board', price: '£1,250.00' }], rate: '£45' })
    expect(q().lines.map((l) => l.price)).toEqual([200, 1250])
    expect(q().rate).toBe(45)
    const was = now()
    const r = await set({ lines: [{ text: 'New board', price: 'to be agreed' }] })
    expect(r).toMatchObject({ wrong: true })
    expect(r.text).toContain('Nothing was changed by that. Not put in, as it was not understood: the price of "New board": to be agreed.')
    for (const x of [{ lines: 'New board' }, { rate: 'about forty' }, { hours: -4 }, { markup: 1e9 }, { add_lines: [{ text: 'x', qty: 1e12, price: 1 }] }]) expect((await set(x)).changed, JSON.stringify(x)).toBeFalsy()
    expect(now()).toBe(was)
  })
  it('keeps the line that is there by the same words', async () => {
    const { q, set } = await start()
    const { id } = q().lines[0]
    await set({ lines: [{ text: 'Fit a cooker switch', price: 180 }, { text: 'Certificate' }] })
    expect(q().lines).toMatchObject([{ id, price: 180, qty: 1 }, { text: 'Certificate', price: 0 }])
  })
})
