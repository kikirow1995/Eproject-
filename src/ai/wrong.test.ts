// What the AI hears of what looks out of place: with what it has just done it hears of it at once, and puts it right. Whether
// something is right as it is, is for whoever was there: it hears who has said so, and cannot say it for them.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sortFaults } from '../elec/faults'
import { newCertificate } from '../certs/autofill'
import { tickOff } from '../model/checked'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { clientCopy } from '../model/share'
import { useStore } from '../model/store'
import type { Checked, Project } from '../model/types'
import { describeCircuit, describeElectrics, describeJob, describeNotes } from './describe'
import { refsOf } from './refs'
import { runTool } from './tools'
import { lotsOn, newSince, wrongLines } from './wrong'

// what is seen has to be drawn, and there is nothing to draw on here
vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/explaining', () => ({ pictureOf: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))
// @ts-expect-error it is for the server, and has no types
const server = (await import('../../supabase/ai/tools.mjs')) as { TRADE: { name: string }[]; CUSTOMER: { name: string }[] }

const open = (p: Project) => useStore.setState({ project: p, own: null, past: [], future: [], index: [] })
const now = () => useStore.getState().project!
const settings = () => useStore.getState().settings
const by = { name: 'Carter Electrical', phone: '', email: '', website: '', logo: '' }
/** A room that is as it should be, for something to be put in it. */
const KITCHEN = { wiring: 'wired', scale: true, buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'Kitchen', box: [0, 0, 4, 3], type: 'kitchen' }, { name: 'Bathroom', box: [4.1, 0, 2.5, 2.2], type: 'bathroom' }], doors: [{ between: ['Kitchen', 'outside'], along: 0.5 }, { between: ['Kitchen', 'Bathroom'], along: 0.3 }] }] }] }
const demo = () => {
  const p = buildDemo()
  delete p.example
  // a fault of the design, a reading that is not good enough and nothing else that is about the same
  const c = p.circuits.find((x) => x.kind === 'cooker')!
  Object.assign(c, { ocpd: { ...c.ocpd, rating: 63 } })
  c.test = { ...c.test, irLE: 0.6 }
  return { p, c }
}

describe('what looks out of place, in words', () => {
  it('is each thing once, by what it goes by, the worst first, with what is alike in one line', () => {
    const { p, c } = demo()
    const ref = refsOf(p)
    const lines = wrongLines(p, lotsOn(p).on)
    expect(lines[0]).toMatch(/^To put right: /)
    expect(lines.findIndex((x) => x.startsWith('To put right: '))).toBeLessThan(lines.findIndex((x) => x.startsWith('To check: ')))
    expect(lines.find((x) => x.includes('0.6 MΩ'))).toMatch(new RegExp(`^To put right: ${ref('circuit', c.id)} `))
    // six alike are one line, with what each of them goes by
    const many = Array.from({ length: 6 }, (_, i) => ({ ...lotsOn(p).on.find((f) => f.key === `t:${c.id}:irLE`)!, key: `t:${p.circuits[i].id}:irLE`, circuitId: p.circuits[i].id, text: `Insulation resistance of 0.${i} MΩ.` }))
    const one = wrongLines(p, many)
    expect(one).toHaveLength(1)
    expect(one[0]).toContain('6 like this')
    for (const f of many) expect(one[0]).toContain(ref('circuit', f.circuitId))
    // and there is an end to it
    expect(wrongLines(p, lotsOn(p).on, { most: 1 }).at(-1)).toMatch(/^And \d+ more: read_job \{ part: "notes" \}/)
  })

  it('says who has said that it is fine, and why, and says no more of it as if it were wrong', () => {
    const { p, c } = demo()
    const over = lotsOn(p).on.find((f) => f.circuitId === c.id && f.level === 'fail' && f.group === 'design')!
    expect(over).toBeDefined()
    expect(describeElectrics(p)).toContain(`To put right: ${refsOf(p)('circuit', c.id)}`)
    for (const f of lotsOn(p).on.filter((x) => x.circuitId === c.id && x.level === 'fail')) tickOff(p, f, 'Sam Carter', 'Agreed with the maker')
    p.checked![over.key].at = '2027-03-01T10:00:00.000Z'
    const who = 'checked by Sam Carter, 2027-03-01: Agreed with the maker'
    const said = describeElectrics(p)
    expect(said).not.toContain(`To put right: ${refsOf(p)('circuit', c.id)}`)
    expect(said.slice(said.indexOf('SAID TO BE RIGHT AS IT IS'))).toContain(who)
    expect(describeCircuit(p, c)).toContain(`Fine as it is: ${over.text}`)
    expect(describeCircuit(p, c)).toContain(who)
    expect(describeNotes(p, settings())).toContain(who)
    // it is asked about again once it is another matter, and that somebody had looked is still said
    c.ocpd = { ...c.ocpd, rating: 100 }
    expect(describeCircuit(p, c)).toMatch(/NOT MET: .*\(checked by Sam Carter, 2027-03-01: Agreed with the maker, and it has changed since\)/)
  })

  it('has what a certificate says with the rest of it, with the box that it is in', () => {
    const p = newProject('Certificates')
    p.only = 'certs'
    const c = newCertificate('eicr', p, settings())
    p.certificates = [c]
    Object.assign(c.data, { ze: '0.55', earthing: 'TN-C-S (PME)', inspDateFrom: '2027-03-10', inspDateTo: '2027-03-02' })
    const said = describeNotes(p, settings())
    expect(said).toContain(`To put right: ${refsOf(p)('certificate', c.id)} [inspDateTo]`)
    expect(said).toMatch(/To check: .*\[ze\].*0\.55 Ω/)
    expect(describeJob(p, settings())).toMatch(/LOOKS WRONG: 1 to put right, \d+ to check/)
  })

  it('is with a certificate that is read, a copy of one from another app as well, and not with one that has been issued', async () => {
    const p = newProject('Certificates')
    p.only = 'certs'
    const c = newCertificate('eicr', p, settings())
    Object.assign(c.data, { ze: '0.55', earthing: 'TN-C-S (PME)' })
    p.certificates = [c]
    const f = lotsOn(p, settings()).on.find((x) => x.cert?.at === 'ze')!
    const read = async (more: object) => {
      open({ ...p, certificates: [{ ...c, ...more }] })
      return (await runTool('certificate', { do: 'read', id: refsOf(now())('certificate', c.id) })).text
    }
    expect(await read({})).toMatch(/STILL TO PUT RIGHT: .*0\.55 Ω/)
    const checked: Record<string, Checked> = {}
    tickOff({ checked }, f, 'Sam Carter', 'An overhead supply')
    checked[f.key].at = '2027-03-01T10:00:00.000Z'
    const said = await read({ checked })
    expect(said).toMatch(/LOOKED AT BY THEM, AND RIGHT AS IT IS: .*0\.55 Ω.*\(checked by Sam Carter, 2027-03-01: An overhead supply\)/)
    expect(said.slice(said.indexOf('STILL TO PUT RIGHT'))).not.toContain('0.55 Ω')
    expect(await read({ status: 'issued', checked })).not.toMatch(/LOOKED AT|STILL TO|0\.55 Ω is/)
    const from = { app: 'Another app', at: '2026-12-01', standard: 'BS 7671:2018+A2:2022', pdf: { id: 'x', name: 'old.pdf' } }
    const copy = await read({ status: 'issued', from })
    expect(copy).toMatch(/STILL TO PUT RIGHT: to look at: .*0\.55 Ω/)
    // it says what the original does, and what was left out of that is not for anybody to fill in now
    expect(copy).not.toContain('needed:')
  })

  it('is one short line in what goes with every question, and none where nothing is wrong', () => {
    const { p } = demo()
    const line = /LOOKS WRONG:.*/.exec(describeJob(p, settings()))![0]
    expect(line).toMatch(/^LOOKS WRONG: \d+ to put right, \d+ to check$/)
    expect(line.length).toBeLessThan(50)
    expect(describeJob(newProject('Nothing yet'), settings())).not.toContain('LOOKS WRONG')
    expect(describeNotes(newProject('Nothing yet'), settings())).toBe('There are no notes or observations on this job, and nothing on it looks wrong.')
  })

  it('says nothing of it to a customer, nor that there is any', () => {
    const { p } = demo()
    for (const f of lotsOn(p).on.slice(0, 3)) tickOff(p, f, 'Sam Carter', 'Seen on site')
    const copy = clientCopy(p, by, { certs: 'all', readings: true, remarks: true, photos: true, progress: true, dayLog: true })
    const c = copy.circuits.find((x) => x.kind === 'cooker')!
    for (const x of [describeJob(copy, settings(), true), describeElectrics(copy), describeCircuit(copy, c), describeNotes(copy, settings())]) expect(x).not.toMatch(/LOOKS WRONG|NOT MET|not met|To check|To put right|GOOD TO KNOW|looks wrong|checks met|Sam Carter|Look at:/)
  })
})

describe('what comes back when the AI has done something', () => {
  beforeEach(() => open(newProject('Job')))

  it('is what looks wrong with what it built, there and then', async () => {
    await runTool('build', KITCHEN)
    const said = (await runTool('build', { buildings: [{ floors: [{ name: 'Ground floor', items: [{ kind: 'socket1', room: 'Bathroom', at: [5.2, 0.05] }] }] }] })).text
    const f = sortFaults(now()).on.find((x) => x.target?.t === 'point' && now().points.find((q) => q.id === x.target!.id)?.kind === 'socket1')!
    expect(f).toBeDefined()
    expect(said.slice(said.indexOf('Look at these:'))).toContain(f.text)
    expect(said).toContain(refsOf(now())('item', f.target!.id))
  })

  it('leaves out what was wrong before it, and says what is right now and what still is not', async () => {
    const { p, c } = demo()
    open(p)
    const ref = refsOf(p)
    const were = lotsOn(p).on
    // something that has nothing to do with any of it
    const other = (await runTool('change', { changes: [{ id: ref('circuit', c.id), set: { notes: 'By the back door' } }] })).text
    expect(other).not.toContain('did not before')
    // the circuit itself is still not right, and that is said, as that is what was changed
    expect(other.slice(other.indexOf('Still looks wrong:'))).toContain('0.6 MΩ')
    // a device that is right for the cable, and a reading that is good
    const put = (await runTool('change', { changes: [{ id: ref('circuit', c.id), set: { rating: 32, readings: { ir_le: 200 } } }] })).text
    expect(put).toMatch(/things that looked wrong are right now\./)
    expect(put).not.toContain('Still looks wrong:')
    expect(lotsOn(now()).on.filter((f) => f.circuitId === c.id && f.level === 'fail')).toEqual([])
    // and one that is not
    const bad = (await runTool('change', { changes: [{ id: ref('circuit', c.id), set: { rating: 80 } }] })).text
    expect(bad).toContain('Looks wrong now, and did not before:')
    expect(bad.slice(bad.indexOf('did not before'))).toContain(`To put right: ${ref('circuit', c.id)}`)
    expect(were.length).toBeGreaterThan(3)
  })

  it('is asked about again only where a figure has moved far', () => {
    const { p, c } = demo()
    const was = lotsOn(p).on
    const at = (v: number) => was.map((f) => (f.key === `t:${c.id}:irLE` ? { ...f, mark: { ...f.mark, n: [v] } } : f))
    expect(newSince(was, at(0.62))).toEqual([])
    expect(newSince(was, at(0.2)).map((f) => f.key)).toEqual([`t:${c.id}:irLE`])
    expect(newSince([], was)).toEqual(was)
  })
})

describe('that something is right as it is', () => {
  it('is for a person to say: nothing that the AI can do says it', async () => {
    const { p, c } = demo()
    const f = lotsOn(p).on.find((x) => x.key === `t:${c.id}:irLE`)!
    p.certificates = [newCertificate('eicr', p, settings())]
    open(p)
    const ref = refsOf(p)
    const [circuit, cert] = [ref('circuit', c.id), ref('certificate', p.certificates[0].id)]
    // there is no tool that is for it
    for (const t of [...server.TRADE, ...server.CUSTOMER]) expect(t.name).not.toMatch(/tick|check|fine|accept|away/)
    // and none of those that there are will do it, however it is asked
    const tick = { [f.key]: { by: 'Sam Carter', at: '2027-03-01T10:00:00.000Z', title: f.title, text: f.text } }
    for (const set of [{ checked: tick }, { checked: true }, { fine: true }, { away: { one: tick } }, { accepted: ['x'] }]) {
      await runTool('change', { changes: [{ id: circuit, set }, { id: 'job', set }, { id: 'supply', set }] })
      await runTool('certificate', { do: 'set', id: cert, set })
      await runTool('note', { text: 'It is fine', id: circuit, ...set })
      await runTool('build', { ...KITCHEN, ...set })
    }
    expect(now().checked).toBeUndefined()
    expect(now().away?.one).toBeUndefined()
    expect(now().certificates[0]).not.toHaveProperty('checked')
    expect(now().certificates[0]).not.toHaveProperty('accepted')
    expect(sortFaults(now()).on.map((x) => x.key)).toContain(f.key)
  })
})
