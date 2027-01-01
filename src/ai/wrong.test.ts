// What the AI hears of what looks out of place: with what it has just done it hears of it at once, and puts it right. Whether
// something is right as it is, is for whoever was there: it hears who has said so, and cannot say it for them.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sortFaults, type Fault } from '../elec/faults'
import { newCertificate } from '../certs/autofill'
import { putAway } from '../model/away'
import { tickOff } from '../model/checked'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { clientCopy } from '../model/share'
import { useStore } from '../model/store'
import type { Checked, Project } from '../model/types'
import { describeCircuit, describeElectrics, describeFloor, describeJob, describeNotes } from './describe'
import { refsOf } from './refs'
import { runTool } from './tools'
import { isWrong, lotsOn, newSince, wrongLines } from './wrong'

// what is seen has to be drawn, and there is nothing to draw on here
vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/camera', async (real) => ({ ...(await real<typeof import('../features/camera')>()), pictureOf: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))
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
    expect(wrongLines(p, lotsOn(p).on, { most: 1 }).at(-1)).toMatch(/^And \d+ more: read_build \{ part: "notes" \}/)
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
    expect(describeCircuit(p, c)).toContain(`Checked, and fine as it is: ${over.text}`)
    expect(describeCircuit(p, c)).toContain(who)
    expect(describeNotes(p, settings())).toContain(who)
    // it is asked about again once it is another matter, and that somebody had looked is still said
    c.ocpd = { ...c.ocpd, rating: 100 }
    expect(describeCircuit(p, c)).toMatch(/To put right: .*\(checked by Sam Carter, 2027-03-01: Agreed with the maker, and it has changed since\)/)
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
    expect(copy).toMatch(/STILL TO PUT RIGHT: to check: .*0\.55 Ω/)
    // it says what the original does, and what was left out of that is not for anybody to fill in now
    expect(copy).not.toContain('needed:')
  })

  it('is one short line in what goes with every question, and none where nothing is wrong', () => {
    const { p } = demo()
    const line = /LOOKS WRONG:.*/.exec(describeJob(p, settings()))![0]
    expect(line).toMatch(/^LOOKS WRONG: \d+ to put right, \d+ to check$/)
    expect(line.length).toBeLessThan(50)
    expect(describeJob(newProject('Nothing yet'), settings())).not.toContain('LOOKS WRONG')
    expect(describeNotes(newProject('Nothing yet'), settings())).toBe('There are no notes or observations on this build, and nothing on it looks wrong.')
  })

  it('says nothing of it to a customer, nor that there is any', () => {
    const { p } = demo()
    for (const f of lotsOn(p).on.slice(0, 3)) tickOff(p, f, 'Sam Carter', 'Seen on site')
    const copy = clientCopy(p, by, { certs: 'all', readings: true, remarks: true, photos: true, progress: true, dayLog: true })
    const c = copy.circuits.find((x) => x.kind === 'cooker')!
    for (const x of [describeJob(copy, settings(), true), describeElectrics(copy), describeCircuit(copy, c), describeNotes(copy, settings())]) expect(x).not.toMatch(/LOOKS WRONG|NOT MET|not met|To check|To put right|Good to know|GOOD TO KNOW|PUT AWAY|WRITTEN UP|looks wrong|checks met|Sam Carter|Look at:/)
  })

  it('is never said to be met, whatever has been done about it', async () => {
    const say = async (deal: (p: Project, all: Fault[]) => void) => {
      const { p, c } = demo()
      delete c.test.irLE
      const mine = lotsOn(p).on.filter((f) => f.circuitId === c.id && f.level === 'fail')
      expect(mine.length).toBeGreaterThan(0)
      // all that is wrong with the rest of the house is out of the way, so that this is the only thing that there is
      for (const f of lotsOn(p).on.filter((x) => isWrong(x) && !mine.includes(x))) tickOff(p, f, 'Sam Carter', 'Seen')
      for (const k of Object.keys(p.checked!)) if (!k.includes(c.id)) p.checked![k].why = 'Seen'
      deal(p, mine)
      open(p)
      expect(lotsOn(now()).on.filter((f) => isWrong(f) && f.group === 'design')).toEqual([])
      const id = refsOf(p)('circuit', c.id)
      const built = (await runTool('build', { buildings: [{ floors: [{ name: 'Ground floor', rooms: [] }] }], outside: [{ kind: 'lawn', box: [40, 40, 5, 5] }] })).text
      const [all, one, job, notes] = [describeElectrics(now()), describeCircuit(now(), now().circuits.find((x) => x.id === c.id)!), describeJob(now(), settings()), describeNotes(now(), settings())]
      expect(all).not.toContain('Every design check is met')
      expect(all).not.toMatch(new RegExp(`${id} way.*checks met`))
      expect(built).toMatch(new RegExp(`The design checks are met on all \\d+ circuits, but for what somebody has written up, put away or said is fine: that is on .*${id}`))
      return { all, one, job, notes, id, text: mine[0].text }
    }
    const up = await say((p, all) => all.forEach((f, i) => p.observations.push({ id: `obs${i}xx`, code: 'C2', text: 'Too small', where: '', from: f.key } as never)))
    for (const x of [up.all, up.job]) expect(x).toMatch(new RegExp(`${up.id} way .*checks? not met that somebody has written up`))
    expect(up.all.slice(up.all.indexOf('WRITTEN UP, and still so:'))).toMatch(/\[written up as x:\w+\]/)
    expect(up.one).toContain(`Written up as x:`)
    const away = await say((p, all) => all.forEach((f) => putAway(p, f.key, f.title, f.text)))
    for (const x of [away.all, away.job]) expect(x).toMatch(new RegExp(`${away.id} way .*checks? not met that somebody has put away`))
    expect(away.all.slice(away.all.indexOf('PUT AWAY'))).toContain(away.text)
    expect(away.one).toContain(`Put away on Notes, and still so: ${away.text}`)
    expect(away.notes.slice(away.notes.indexOf('PUT AWAY'))).toContain(away.text)
    const fine = await say((p, all) => all.forEach((f) => tickOff(p, f, 'Sam Carter', 'Agreed with the maker')))
    expect(fine.job).toMatch(new RegExp(`${fine.id} way .*checks? not met that somebody has said is fine`))
  })

  it('says how much there is of it where that is more than is sent, with what is still open first', () => {
    const p = newProject('A big job')
    p.notebook = Array.from({ length: 250 }, (_, i) => ({ id: `n${String(i).padStart(4, '0')}`, kind: 'todo', text: `Thing ${i}`, on: { t: 'job' }, created: '', updated: '', done: i < 240 }) as never)
    const said = describeNotes(p, settings()).split('\n')
    expect(said[0]).toBe('250 notes and observations, 10 of them still open. These are 200, the open ones first: find { words } looks through the rest.')
    expect(said.slice(1, 11).every((x) => !x.includes('(done)'))).toBe(true)
    expect(said).toHaveLength(201)
    p.notebook.length = 200
    expect(describeNotes(p, settings()).split('\n')).toHaveLength(200)
  })

  it('gives a customer no figure beside what it may come to, nor what is still to be wired: either says by itself that something is not right', () => {
    const { p } = demo()
    const c = p.circuits.find((x) => x.kind === 'cooker')!
    // one that is on no circuit yet
    const loose = p.points.find((x) => x.kind === 'socket2')!
    delete loose.circuitId
    const floor = (q: Project) => {
      const b = q.buildings.find((x) => x.id === loose.buildingId)!
      return describeFloor(q, b, b.levels.find((l) => l.id === loose.levelId)!)
    }
    const all = (q: Project) => [describeJob(q, settings()), describeElectrics(q), describeCircuit(q, q.circuits.find((x) => x.id === c.id)!), floor(q)]
    const LIMITS = /NOT WIRED|volt drop|\ballowed\b|\bmaximum\b|after diversity|\bresult\b|\bIz\b/
    const copy = clientCopy(p, by, { certs: 'all', readings: true, remarks: true, photos: true, progress: true, dayLog: true })
    for (const x of all(copy)) expect(x).not.toMatch(LIMITS)
    // what there is of it is there still: the device, the cable, what is on it and what was read
    expect(all(copy)[2]).toMatch(/Device: .*\nRead on test: .*irLE 0\.6.*\nOn it: /)
    // and whoever is doing the job has all of it
    for (const x of all(p)) expect(x).toMatch(LIMITS)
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
      await runTool('change', { changes: [{ id: circuit, set }, { id: 'build', set }, { id: 'supply', set }] })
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
