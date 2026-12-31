// Everything that wants looking at is in one list, each thing said once, with what has been answered to it laid over it.

import { freeze, produce } from 'immer'
import { describe, expect, it, vi } from 'vitest'
import { newCertificate } from '../certs/autofill'
import { lookOver } from '../certs/check'
import { certFaults } from '../certs/faults'
import { FORM } from '../certs/forms'
import { schedules } from '../certs/gives'
import { answerFor } from '../certs/looked'
import { looks } from '../certs/looks'
import { sinceSaid, tickFaults } from '../features/answer'
import { putAwayKind } from '../model/away'
import { tickOff, untick } from '../model/checked'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { addBoard, addCircuit, addPoint, addRoom, newProject } from '../model/ops'
import { rectPoly, v } from '../geom/geom'
import { defaultSettings } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { awayFaults, cardsOf, checkedFaults, kindSaid, sameAnswer, siteFaults, sortFaults, stillOpen, writtenAs, writtenFaults, type Fault } from './faults'

const gone = vi.hoisted(() => ({ through: [] as string[] }))
vi.mock('./odd', async (real) => {
  const odd = await real<typeof import('./odd')>()
  return { ...odd, oddReadings: (x: Parameters<typeof odd.oddReadings>[0]) => (gone.through.push(String(x.zs)), odd.oddReadings(x)) }
})

/** As a job is kept while it is open. */
const kept = (p: Project): Project => freeze(structuredClone(p), true)
const by = (p: Project, key: RegExp) => siteFaults(p).filter((f) => key.test(f.key))

/** A house with a good deal the matter with it, drawn and tested. */
function old(): Project {
  const p = newProject('Old house')
  const [b] = p.buildings
  const [l] = b.levels
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(12, 10)), 'living', 'Living room')
  addRoom(p, b.id, l.id, rectPoly(v(12, 0), v(16, 5)), 'kitchen', 'Kitchen')
  const at = (x: number, y: number, h = 0.45) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle: 0 })
  const cu = addBoard(p, at(5, 0, 1.8), { name: 'Consumer unit', ways: 4 })
  Object.assign(p.supply, { said: ['earthing', 'phases', 'ze', 'pfc', 'fuse', 'tailsCsa'], earthing: 'TN-C-S (PME)', ze: 0.6, pfc: 0.2, fuseRating: 100, tailsCsa: 16 })
  const sockets = addCircuit(p, cu.id, 'radial32', { name: 'Sockets', rcd: false })
  for (const x of [2, 4, 6, 8, 10]) addPoint(p, 'socket2', at(x, 5), sockets.id)
  const lights = addCircuit(p, cu.id, 'lights', { name: 'Lights', rcd: true, rcdType: 'AC' })
  addPoint(p, 'light', at(5, 5, 2.4), lights.id)
  Object.assign(sockets.test, { r1r2: 0.4, zs: 9, polarity: false })
  Object.assign(p.points.find((x) => x.circuitId === sockets.id)!.test, { zs: 9, polarity: false })
  Object.assign(lights.test, { r1r2: 0.5, r2only: 0.9, zs: 1.1 })
  return p
}
const sockets = (p: Project) => p.circuits.find((c) => c.name === 'Sockets')!

describe('everything on a job that wants looking at', () => {
  it('knows each of them by a key of its own, and has a name for every kind there is', () => {
    for (const p of [old(), buildDemo(), buildSiteDemo()]) {
      const { on } = sortFaults(p)
      expect(on.length).toBeGreaterThan(5)
      expect(new Set(on.map((f) => f.key)).size).toBe(on.length)
      expect(on.filter((f) => f.group !== 'observation' && kindSaid(f) === 'Others like this').map((f) => f.kind)).toEqual([])
      expect(on.every((f) => f.title && /[.?)]$/.test(f.text)), on.find((f) => !/[.?)]$/.test(f.text))?.text).toBe(true)
    }
  })

  it('has the worst of them first', () => {
    const at = siteFaults(old()).map((f) => ['fail', 'warn', 'info'].indexOf(f.level))
    expect(at).toEqual([...at].sort())
    expect(new Set(at).size).toBe(3)
  })

  it('says once what several rules make of the same thing, at the point that it is at', () => {
    const p = old()
    const zs = siteFaults(p).filter((f) => /^Zs 9/.test(f.text))
    expect(zs).toHaveLength(1)
    const pt = p.points.find((x) => x.test.zs === 9)!
    expect(zs[0]).toMatchObject({ key: `t:${sockets(p).id}:zs`, level: 'fail', target: { t: 'point', id: pt.id } })
    expect(zs[0].also!.map((f) => f.key)).toContain(`pz:${pt.id}`)
    // the same of its polarity, which the circuit has and the point has
    const wrongWay = siteFaults(p).filter((f) => /[Pp]olarity/.test(f.text))
    expect(wrongWay.map((f) => [f.key, f.also?.length])).toEqual([[`t:${sockets(p).id}:polarity`, 1]])
  })

  it('has the more serious of them say it', () => {
    // the board that is too small for what is on it: the design says so of the circuit to it, and what looks out of place says so of the board
    for (const f of siteFaults(old())) for (const x of f.also ?? []) expect(['fail', 'warn', 'info'].indexOf(f.level)).toBeLessThanOrEqual(['fail', 'warn', 'info'].indexOf(x.level))
  })

  it('never lets one that has been put away hide another that is still wanted', () => {
    const p = old()
    putAwayKind(p, 't:zs', 'Zs')
    expect(siteFaults(p).filter((f) => /^Zs 9/.test(f.text)).map((f) => f.kind)).toEqual(['pz'])
    expect(awayFaults(p).map((f) => f.kind)).toContain('t:zs')
  })

  it('keeps what somebody looked at in sight, for as long as it is as it was then', () => {
    let p = kept(old())
    const [f] = by(p, /:r2-over$/)
    p = produce(p, (d) => tickOff(d, f, 'Sam Carter', 'Read twice'))
    expect(by(p, /:r2-over$/)).toEqual([])
    expect(checkedFaults(p)).toMatchObject([{ key: f.key, was: { by: 'Sam Carter', why: 'Read twice' } }])
    // a hundredth more is the same thing read again
    const lights = (d: Project) => d.circuits.find((c) => c.name === 'Lights')!.test
    const near = produce(p, (d) => void (lights(d).r2only = 0.92))
    expect(checkedFaults(near).map((x) => x.key)).toEqual([f.key])
    // twice as much is not: it is asked about again, with what was said of it then
    const far = produce(p, (d) => void (lights(d).r2only = 1.9))
    expect(by(far, /:r2-over$/)).toMatchObject([{ was: { by: 'Sam Carter', why: 'Read twice', text: f.text } }])
    expect(checkedFaults(far)).toEqual([])
    // and back in the list when they say so
    expect(by(produce(p, (d) => untick(d, f.key)), /:r2-over$/)[0].was).toBeUndefined()
  })

  it('has what was written up among what is to be done and not here, until that has been dealt with', () => {
    const p = kept(old())
    const [f] = by(p, /:r2-over$/)
    const noted = produce(p, (d) => void (d.notebook = [{ id: 'n1', text: 'Read it again', kind: 'todo', on: { t: 'job' }, from: f.key, at: undefined } as never]))
    expect(by(noted, /:r2-over$/)).toEqual([])
    expect(writtenFaults(noted)).toMatchObject([{ key: f.key, written: { t: 'note', id: 'n1' } }])
    const done = produce(noted, (d) => void (d.notebook![0].done = true))
    expect(by(done, /:r2-over$/)).toHaveLength(1)
    const seen = produce(p, (d) => void d.observations.push({ id: 'o1', code: 'C2', text: f.text, where: '', from: f.key, photos: [], resolved: false } as never))
    expect(writtenFaults(seen).map((x) => x.written)).toEqual([{ t: 'obs', id: 'o1' }])
    expect(by(produce(seen, (d) => void (d.observations.at(-1)!.resolved = true)), /:r2-over$/)).toHaveLength(1)
  })

  it('has it written up still where another rule comes to say the same, but for one that says it is worse', () => {
    const p = old()
    // long enough for its Zs to be over by the lengths alone, with nothing measured
    for (const x of p.points) if (x.circuitId === sockets(p).id) Object.assign(x, { x: x.x * 12, test: {} })
    sockets(p).test = {}
    const f = siteFaults(kept(p)).find((x) => x.key === `d:${sockets(p).id}:zs`)!
    expect(f).toMatchObject({ level: 'fail' })
    const wrote = kept(produce(kept(p), (d) => void d.observations.push({ id: 'o1', code: 'C2', text: f.text, where: '', from: f.key, photos: [], resolved: false } as never)))
    expect(writtenFaults(wrote).map((x) => x.key)).toEqual([f.key])
    const measured = produce(wrote, (d) => void (sockets(d).test.zs = 3))
    expect(writtenFaults(measured)).toMatchObject([{ key: `t:${sockets(p).id}:zs`, also: [{ key: f.key }], written: { t: 'obs', id: 'o1' } }])
    expect(by(measured, /:zs$/)).toEqual([])
    // what was only to be checked says nothing for what is to be put right
    const demo = kept(buildDemo())
    const high = siteFaults(demo).find((x) => x.kind === 'f:high')!
    const less = high.also!.find((x) => x.level === 'warn')!
    const noted = produce(demo, (d) => void d.observations.push({ id: 'o9', code: 'C3', text: less.text, where: '', from: less.key, photos: [], resolved: false } as never))
    expect(siteFaults(noted).map((x) => x.key)).toContain(high.key)
  })

  it('counts what is to be put right and to be checked: neither what is good to know, nor what was written down by hand', () => {
    const p = old()
    const n = stillOpen(siteFaults(p))
    p.observations.push({ id: 'o1', code: 'C2', text: 'A cracked socket.', where: 'Hall', photos: [], resolved: false } as never)
    expect(siteFaults(p).some((f) => f.key === 'o:o1')).toBe(true)
    expect(stillOpen(siteFaults(p))).toBe(n)
    expect(n).toBe(siteFaults(p).filter((f) => f.level !== 'info' && f.group !== 'observation').length)
  })

  it('has none of it for a customer, whatever has been answered to it', () => {
    const p = kept({ ...old(), shared: { by: 'Carter Electrical', on: '2027-03-03' } as never })
    expect(sortFaults(p)).toEqual({ on: [], checked: [], written: [], away: [] })
    expect(sortFaults(p, [{ key: 'q:c1:x', kind: 'q:x', level: 'warn', group: 'cert', title: 'EICR', text: 'A box.', where: '' }]).on).toEqual([])
  })

  it('goes through the readings of no other circuit when one of them is typed, and of none when one is ticked', () => {
    const p = kept(old())
    siteFaults(p)
    gone.through = []
    const typed = produce(p, (d) => void (sockets(d).test.zs = 0.7))
    siteFaults(typed)
    expect(gone.through).toEqual(['0.7'])
    gone.through = []
    siteFaults(produce(typed, (d) => tickOff(d, siteFaults(typed)[0], 'Sam Carter')))
    expect(gone.through).toEqual([])
  })
})

describe('what the certificates say', () => {
  const cert: Certificate = { id: 'c1', formId: 'eicr', number: 'X-0001', status: 'draft', created: '', updated: '', data: {} } as never
  const line = (key: string, more: Partial<Fault> = {}): Fault => ({ key, kind: 'q:date', level: 'warn', group: 'cert', title: 'EICR X-0001', text: 'It is signed before it was tested.', where: '', cert: { id: 'c1' }, ...more })

  it('is in the same list, with the answer kept with the certificate', () => {
    const p = kept({ ...old(), certificates: [cert] })
    const list = [line('q:c1:top:date')]
    expect(siteFaults(p, list).filter((f) => f.group === 'cert')).toHaveLength(1)
    const said = produce(p, (d) => tickOff(d.certificates[0], list[0], 'Sam Carter'))
    expect(siteFaults(said, list).filter((f) => f.group === 'cert')).toEqual([])
    expect(checkedFaults(said, list)).toMatchObject([{ key: 'q:c1:top:date', was: { by: 'Sam Carter' } }])
    // the same words on the job itself answer for nothing on a certificate
    expect(siteFaults(produce(p, (d) => tickOff(d, list[0])), list).filter((f) => f.group === 'cert')).toHaveLength(1)
  })

  it('is not said again where the job has said it, and the job is where it is answered', () => {
    const p = kept({ ...old(), certificates: [cert] })
    const key = `t:${p.circuits.find((c) => c.name === 'Lights')!.id}:r2-over`
    const list = [line(key, { cert: { id: 'c1', job: true } })]
    expect(siteFaults(p, list).filter((f) => f.key === key).map((f) => f.group)).toEqual(['test'])
    const said = produce(p, (d) => tickOff(d, by(p, /:r2-over$/)[0]))
    expect(sortFaults(said, list).on.concat(sortFaults(said, list).checked).filter((f) => f.key === key)).toHaveLength(1)
  })

  it('is all there is for a job that is kept for its certificates', () => {
    const p = kept({ ...old(), only: 'certs' })
    expect(siteFaults(p)).toEqual([])
    expect(siteFaults(p, [line('q:c1:top:date')]).map((f) => f.key)).toEqual(['q:c1:top:date'])
  })

  it('goes by the same key and the same figures as the job does, so that what was ticked in one place is ticked in the other', () => {
    const p = old()
    const rows = looks(FORM.eicr, { ...cert, data: { boards: schedules(p) } }, p, '2027-03-10').filter((r) => r.job)
    const mine = new Map(sortFaults(p).on.flatMap((f) => [f, ...(f.also ?? [])]).map((f) => [f.key, f]))
    const both = rows.filter((r) => mine.has(r.key))
    expect(both.length).toBeGreaterThan(1)
    for (const r of both) if (r.mark && mine.get(r.key)!.mark) expect([r.key, mine.get(r.key)!.mark]).toEqual([r.key, r.mark])
  })
})

describe('what a job and its certificates both have to say', () => {
  const S = defaultSettings()
  const DAY = '2027-03-10'
  const WHY = 'It was there before this work'
  /** The same house, with everything in it that both of them have a rule about, and one of each form for it. */
  const both = (formId: string): Project => {
    const p = old()
    const [cu] = p.boards
    const at = (x: number) => ({ buildingId: cu.buildingId, levelId: cu.levelId, x, y: 6, h: 0.45, angle: 0 })
    const ring = addCircuit(p, cu.id, 'ring', { name: 'Ring', rcd: true, rcdType: 'A' })
    const cooker = addCircuit(p, cu.id, 'cooker', { name: 'Cooker', rcd: true, rcdType: 'A' })
    for (const c of [ring, cooker]) addPoint(p, c === ring ? 'socket2' : 'cooker', at(3), c.id)
    Object.assign(ring.ocpd, { type: 'RCBO', curve: 'B', rating: 40, ka: 6 })
    Object.assign(cooker, { csa: 1.5, cpc: 1 })
    Object.assign(cooker.ocpd, { type: 'RCBO', curve: 'B', rating: 40, ka: 6 })
    Object.assign(cooker.test, { irLE: 0.3, irLL: 200, r1r2: 0.3, zs: 0.9 })
    Object.assign(p.supply, { pfc: 9, ze: 1.4, earthCsa: 6, bondCsa: 4, said: [...p.supply.said!, 'earthCsa', 'bondCsa'] })
    p.certificates = [{ ...newCertificate(formId, p, S), id: 'c1' }]
    return p
  }
  const rowsOf = (p: Project, formId: string) => Object.values(lookOver(FORM[formId], p.certificates[0], p, DAY)).flat().flatMap((r) => r.each ?? [r])
  const theirs = (p: Project) => certFaults(p, S.company, DAY)

  for (const formId of ['eic', 'eicr'])
    it(`holds on the job where it was answered with a reason on an ${formId.toUpperCase()}, and on the certificate where it was answered on the job`, () => {
      const p = kept(both(formId))
      const shared = rowsOf(p, formId).filter((r) => r.job)
      const codes = new Set(shared.map((r) => r.code))
      // a reading, a cable, a ring, an RCD, a device and the supply are all among them
      expect([...codes]).toEqual(expect.arrayContaining(['zs', 'irLE', 'polarity', 'cable', 'ring-dev', 'rcd-ac', 'ka', 'ze-high', 'earth', 'bond']))
      expect(theirs(p).filter((f) => f.cert!.job).map((f) => f.key).sort()).toEqual(shared.map((r) => r.key).sort())
      const said = (q: Project) => {
        const { on, checked } = sortFaults(q, theirs(q))
        const all = (l: readonly Fault[]) => new Set(l.flatMap((f) => [f, ...(f.also ?? [])]).map((f) => f.key))
        return { on: all(on), checked: all(checked) }
      }
      const before = said(p)
      for (const r of shared) expect([r.key, before.on.has(r.key)]).toEqual([r.key, true])

      const there = kept(produce(p, (d) => answerFor(d, 'c1', shared, 'Sam Carter', WHY)))
      const after = said(there)
      for (const r of shared) expect([r.key, after.on.has(r.key), after.checked.has(r.key)]).toEqual([r.key, false, true])

      const here = kept(produce(p, (d) => tickFaults(d, sortFaults(p, theirs(p)).on.filter((f) => !f.must), 'Sam Carter', WHY)))
      const { open, fine } = lookOver(FORM[formId], here.certificates[0], here, DAY)
      expect(open.filter((r) => r.job)).toEqual([])
      for (const r of shared) expect([r.key, fine.flatMap((x) => x.each ?? [x]).some((x) => x.key === r.key)]).toEqual([r.key, true])
      // and all of it is back where one of them is taken back
      expect(said(kept(produce(there, (d) => void delete d.checked))).on).toEqual(before.on)
    })

  it('is still to be put right on the job where it was answered with no reason on a report, and says so', () => {
    const p = kept(both('eicr'))
    const zs = rowsOf(p, 'eicr').find((r) => r.job && r.code === 'zs')!
    expect(zs.level).toBe('warn')
    const said = kept(produce(p, (d) => answerFor(d, 'c1', [zs], 'Sam Carter')))
    expect(lookOver(FORM.eicr, said.certificates[0], said, DAY).fine.map((r) => r.key)).toContain(zs.key)
    const f = siteFaults(said, theirs(said)).find((x) => x.key === zs.key)!
    expect(f).toMatchObject({ level: 'fail', bare: true, was: { by: 'Sam Carter' } })
    expect(sinceSaid(f)).toMatch(/^Sam Carter checked this on \d+ \w+ \d{4}, and gave no reason\. It stays here until it has one\.$/)
    expect(sortFaults(kept(produce(said, (d) => tickFaults(d, [f], 'Sam Carter', WHY)))).checked.map((x) => x.key)).toContain(zs.key)
  })

  it('has one line for one RCD, whether it is the board or the circuit that is spoken of', () => {
    const p = kept(both('eicr'))
    const { on } = sortFaults(p, theirs(p))
    const lights = p.circuits.find((c) => c.name === 'Lights')!
    const about = on.filter((f) => [f, ...(f.also ?? [])].some((x) => x.key === `t:${lights.id}:rcd-ac`))
    expect(about).toHaveLength(1)
    expect(on.filter((f) => /type AC/i.test(f.text) && (f.circuitId === lights.id || f.target?.id === p.boards[0].id))).toEqual(about)
  })

  it('puts like plots together: what is the same on each of them is one card', () => {
    const p = newProject('Plots')
    const [b] = p.buildings
    for (let i = 0; i < 8; i++) {
      const cu = addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: i * 3, y: 0, h: 1.8, angle: 0 }, { name: `Plot ${i + 1}`, ways: 4 })
      const c = addCircuit(p, cu.id, 'cooker', { name: 'Cooker', rcd: true, rcdType: 'A' })
      Object.assign(c, { csa: 1.5, cpc: 1 })
      Object.assign(c.test, { irLE: 0.3 })
    }
    p.certificates = p.boards.map((x, i) => ({ ...newCertificate('eic', p, S), id: `c${i}`, number: `X-${i}`, status: 'draft' }) as Certificate)
    const on = sortFaults(kept(p), theirs(kept(p))).on
    const cards = cardsOf(on)
    for (const kind of ['t:irLE', 'd:capacity']) expect([kind, cards.filter((c) => c.all[0].kind === kind).map((c) => c.all.length)]).toEqual([kind, [8]])
    expect(cards.length).toBeLessThan(12)
  })
})

describe('the cards of the list', () => {
  const one = (key: string, more: Partial<Fault> = {}): Fault => ({ key, kind: 'st', level: 'warn', group: 'build', title: key, text: `Steep: ${key}.`, where: '', ...more })
  const eight = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => one(k))

  it('are one for more than three of a kind, where the first of them would be, and one each for fewer', () => {
    expect(cardsOf([one('x', { kind: 'ds' }), ...eight, one('y', { kind: 'ds' })]).map((c) => c.all.length)).toEqual([1, 8, 1])
    expect(cardsOf(eight.slice(0, 3)).map((c) => c.all.length)).toEqual([1, 1, 1])
    // the same words of several circuits are one thing to look at, however few
    const same = (key: string) => one(key, { kind: 'd:ev-pme', text: 'This supply is PME.' })
    expect(cardsOf([same('a'), same('b')]).map((c) => c.all.length)).toEqual([2])
  })

  it('never put together what is to be put right with what is to be checked, nor one that has changed since it was looked at', () => {
    const was = { at: '2027-03-03T10:00:00Z', title: 'c', text: 'Steep: c.', mark: {} }
    expect(cardsOf([...eight.slice(0, 4), ...eight.slice(4).map((f) => ({ ...f, level: 'fail' as const }))]).map((c) => c.all.length)).toEqual([4, 4])
    expect(cardsOf([...eight.slice(0, 5), one('z', { was })]).map((c) => c.all.length)).toEqual([5, 1])
  })

  it('are together again under Checked where one person ticked them for one reason', () => {
    const was = (why: string) => ({ by: 'Sam Carter', at: '2027-03-03T10:00:00Z', why, title: '', text: '', mark: {} })
    const done = eight.map((f, i) => ({ ...f, was: was(i < 5 ? 'As the architect drew them' : 'Measured on site, and it is right') }))
    expect(cardsOf(done, sameAnswer).map((c) => c.all.length)).toEqual([5, 1, 1, 1])
  })
})

describe('what one of them is written up as', () => {
  it('is an observation with a code where it is about the wiring, and a plain note where it is about the drawing or about what was typed', () => {
    expect(writtenAs({ kind: 't:zs', level: 'fail', group: 'test' })).toBe('C2')
    expect(writtenAs({ kind: 'd:rcd-lights', level: 'warn', group: 'design' })).toBe('C3')
    expect(writtenAs({ kind: 'st', level: 'warn', group: 'build' })).toBe(false)
    expect(writtenAs({ kind: 't:zero', level: 'warn', group: 'test' })).toBe(false)
    // what is said on a certificate is put right on it, or answered there
    expect(writtenAs({ kind: 'q:date', level: 'fail', group: 'cert' })).toBe(false)
  })
})
