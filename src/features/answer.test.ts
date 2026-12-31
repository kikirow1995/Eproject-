// What is said back to something the app has pointed out: on the page, in a panel and on the way round it is the same press.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { siteFaults, sortFaults, type Fault } from '../elec/faults'
import { rectPoly, v } from '../geom/geom'
import { isAway } from '../model/away'
import { addBoard, addCircuit, addPoint, addRoom, newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { Certificate, Project } from '../model/types'
import { iAm } from '../platform/me'
import { checkedSaid, getRid, getRidOfKind, hideKind, itIsFine, keepAnswer, leaveNameOut, lookAgain, putRight, reasonsFor, regSaid, sinceSaid, spotOf, tickFaults, untickFaults, writeNote, writeObs } from './answer'
import { askNoMore, useFine } from './faultList'

const S = () => useStore.getState()
const base = S().ui
const job = () => S().project!
/** A message comes a moment after the press it is about. */
const settled = () => new Promise((done) => setTimeout(done, 5))
const said = () => (S().said ? `${S().said!.text}${S().said!.more ? ` [${S().said!.more!.label}]` : ''}${S().said!.undo ? ' [Undo]' : ''}` : undefined)
const line = (key: string, more: Partial<Fault> = {}): Fault => ({ key, kind: 'st', level: 'warn', group: 'build', title: 'Stairs', text: 'These stairs climb at 44° (42° at most).', where: 'Hall', ...more })

/** A house with steep stairs, and a circuit with its R2 above its R1+R2. */
function house(): Project {
  const p = newProject('House')
  const [b] = p.buildings
  const [l] = b.levels
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(8, 6)), 'hall', 'Hall')
  const at = { buildingId: b.id, levelId: l.id, h: 0.45, angle: 0 }
  const cu = addBoard(p, { ...at, x: 4, y: 0, h: 1.8 }, { name: 'Consumer unit' })
  const c = addCircuit(p, cu.id, 'radial20', { name: 'Sockets' })
  addPoint(p, 'socket2', { ...at, x: 1, y: 0 }, c.id)
  addPoint(p, 'socket2', { ...at, x: 7, y: 0 }, c.id)
  Object.assign(c.test, { r1r2: 0.4, r2only: 0.9 })
  return p
}

// what a device keeps for itself
const small = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => small.get(k) ?? null, setItem: (k: string, x: string) => void small.set(k, x), removeItem: (k: string) => void small.delete(k) })
vi.stubGlobal('window', { setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a), clearTimeout, matchMedia: () => ({ matches: false }) })
beforeEach(async () => {
  // nothing of the one before is still on its way
  await settled()
  askNoMore()
  useStore.setState({ project: house(), past: [], future: [], own: null, said: undefined, settings: { ...S().settings, engineers: [] }, ui: { ...base, screen: 'project', tab: 'notes' } })
  // as it is while it is open: nobody writes on it but through the store
  S().mutate((d) => void (d.name = 'Old house'))
})

describe('"It is fine"', () => {
  it('is kept with who, when and why, and answers for whatever else says the same of the same thing', () => {
    const p = house()
    const f = line('t:c1:zs', { title: '1. Sockets', text: 'Zs 2 Ω is over 1.37 Ω.', also: [line('pz:p1', { title: 'Socket', text: 'Zs 2 Ω is over 1.37 Ω.' })] })
    tickFaults(p, [f], 'Sam Carter', 'Measured again')
    expect(Object.keys(p.checked!)).toEqual(['t:c1:zs', 'pz:p1'])
    expect(p.checked!['pz:p1']).toMatchObject({ by: 'Sam Carter', why: 'Measured again', title: 'Socket' })
    untickFaults(p, [f])
    expect(p.checked).toBeUndefined()
  })

  it('is done at once for what is only to be checked, and says so with a way back and one to say why', async () => {
    const f = siteFaults(job()).find((x) => x.kind === 't:r2-over')!
    let on = 0
    itIsFine([f], { then: () => on++ })
    expect(on).toBe(1)
    expect(sortFaults(job()).checked.map((x) => x.key)).toEqual([f.key])
    await settled()
    expect(said()).toBe('Checked [Say why] [Undo]')
    S().undo()
    expect(siteFaults(job()).map((x) => x.key)).toContain(f.key)
    expect(job().checked).toBeUndefined()
  })

  it('asks for the reason first where something is to be put right', () => {
    const f = line('t:c1:zs', { level: 'fail', group: 'test' })
    let on = 0
    itIsFine([f], { like: [line('t:c2:zs')], then: () => on++ })
    expect(job().checked).toBeUndefined()
    expect(useFine.getState().on).toMatchObject({ why: true, who: false, like: [{ key: 't:c2:zs' }] })
    // and goes on only once it has been said
    expect(on).toBe(0)
    useFine.getState().on!.then!()
    expect(on).toBe(1)
  })

  it('asks once who this is where several share the app, and not of somebody who would rather not say', () => {
    useStore.setState({ settings: { ...S().settings, engineers: [{ id: 'e1', name: 'Sam Carter' }, { id: 'e2', name: 'Alex Reed' }] as never } })
    const f = siteFaults(job()).find((x) => x.kind === 't:r2-over')!
    itIsFine([f])
    expect(useFine.getState().on).toMatchObject({ who: true, why: false })
    askNoMore()
    iAm({ id: 'e1', name: 'Sam Carter' } as never)
    itIsFine([f])
    expect(useFine.getState().on).toBeUndefined()
    expect(job().checked![f.key].by).toBe('Sam Carter')
    iAm(undefined as never)
    leaveNameOut()
    itIsFine([f])
    expect(useFine.getState().on).toBeUndefined()
  })

  it('says nothing where nothing came of it, as Undo would take back something else', async () => {
    lookAgain([line('st:nowhere')])
    await settled()
    expect(said()).toBeUndefined()
    expect(S().past).toHaveLength(1)
  })

  it('is kept with the certificate for what is only on that, and never written on one that has been issued', () => {
    const p = house()
    const c = (id: string, more: Partial<Certificate>): Certificate => ({ id, formId: 'eicr', number: id, status: 'draft', created: '', updated: 'then', data: {}, ...more }) as Certificate
    p.certificates = [c('c1', {}), c('c2', { status: 'issued' }), c('c3', { status: 'issued', from: { app: 'Another app' } as never })]
    const f = (id: string, job = false) => line(`q:${id}:top:date`, { group: 'cert', cert: { id, ...(job ? { job } : {}) } })
    tickFaults(p, [f('c1'), f('c2'), f('c3')], 'Sam Carter')
    expect(p.checked).toBeUndefined()
    expect(p.certificates.map((x) => [Object.keys(x.checked ?? {}).length, x.updated === 'then'])).toEqual([[1, false], [0, true], [1, false]])
    // what is the job's as well is said on the job
    tickFaults(p, [f('c2', true)])
    expect(Object.keys(p.checked!)).toEqual(['q:c2:top:date'])
  })
})

describe('the other answers', () => {
  it('put it out of sight, with whatever else says the same, and offer the others like it', async () => {
    const list = [line('st:a', { also: [line('hr:a', { kind: 'hr' })] }), line('st:b'), line('st:c')]
    getRid([list[0]], list)
    expect(['st:a', 'hr:a', 'st:b'].map((k) => isAway(job(), k, 'x'))).toEqual([true, true, false])
    await settled()
    expect(said()).toBe('Put away [All 2 others like it] [Undo]')
    getRidOfKind(list[0], list)
    expect(isAway(job(), 'st:zz', 'st')).toBe(true)
  })

  it('do not let what another rule says come up in the place of a kind that was put away', () => {
    const p = house()
    hideKind(p, 'st', [line('st:a', { also: [line('hr:a', { kind: 'hr' })] }), line('ds:q', { kind: 'ds' })])
    expect(['st:a', 'hr:a', 'ds:q'].map((k) => isAway(p, k, k.slice(0, 2)))).toEqual([true, true, false])
  })

  it('put it right in one press that can be taken back, and say so where there was nothing left to do', async () => {
    const f = line('t:x:cpc-big', { fix: { label: 'Swap them', do: (d) => d.circuits.forEach((c) => void ([c.csa, c.cpc] = [c.cpc, c.csa])) } })
    const [was] = job().circuits.map((c) => [c.csa, c.cpc])
    expect(putRight([f])).toBe(true)
    expect(job().circuits.map((c) => [c.csa, c.cpc])).toEqual([[was[1], was[0]]])
    await settled()
    expect(said()).toBe('Put right [Undo]')
    S().undo()
    expect(job().circuits.map((c) => [c.csa, c.cpc])).toEqual([was])
    expect(putRight([line('st:a', { fix: { label: 'Make it so', do: () => {} } })])).toBe(false)
    expect(said()).toMatch(/nothing left to put right/)
  })
})

describe('writing one up', () => {
  it('makes an observation of it beside the item, with its code and its circuit, that the list knows it by', () => {
    const p = house()
    const [pt] = p.points
    const id = writeObs(p, line(`pz:${pt.id}`, { target: { t: 'point', id: pt.id }, circuitId: pt.circuitId }), 'C2')
    const o = p.observations.find((x) => x.id === id)!
    expect(o).toMatchObject({ code: 'C2', from: `pz:${pt.id}`, circuitId: pt.circuitId, buildingId: pt.buildingId, levelId: pt.levelId, on: { t: 'point', id: pt.id }, resolved: false })
    // beside it, so that neither hides the other
    expect(Math.hypot(o.x! - pt.x, o.y! - pt.y)).toBeGreaterThan(0.1)
  })

  it('makes a plain note of what is about the building, at the very place, for whoever is to see to it', () => {
    const p = house()
    const [b] = p.buildings
    const at = { buildingId: b.id, levelId: b.levels[0].id, x: 2, y: 3, h: 0 }
    const id = writeNote(p, line('ow:o1', { target: { t: 'room', id: b.levels[0].rooms[0].id, at } }), 'Sam Carter')
    expect(p.notebook!.find((n) => n.id === id)).toMatchObject({ kind: 'todo', from: 'ow:o1', by: 'Sam Carter', text: 'Stairs: These stairs climb at 44° (42° at most).' })
    expect(JSON.stringify(p.notebook)).toContain('"x":2')
  })

  it('knows where each sort of thing is on the plan, and that a circuit is nowhere in particular', () => {
    const p = house()
    const [b] = p.buildings
    const [room] = b.levels[0].rooms
    expect(spotOf(p, { t: 'point', id: p.points[0].id })).toMatchObject({ x: 1, y: 0 })
    expect(spotOf(p, { t: 'room', id: room.id })).toMatchObject({ x: 4, y: 3 })
    expect(spotOf(p, { t: 'room', id: room.id, at: { buildingId: b.id, levelId: b.levels[0].id, x: 1, y: 2, h: 0.5 } })).toMatchObject({ x: 1, y: 2, h: 0.5 })
    for (const t of ['circuit', 'level', 'building'] as const) expect(spotOf(p, { t, id: t === 'circuit' ? p.circuits[0].id : b.id })).toBeUndefined()
  })
})

describe('what is said of an answer', () => {
  const at = '2027-03-03T10:00:00Z'
  it('is who, when and why, as far as anybody has said', () => {
    expect(checkedSaid({ by: 'Sam Carter', at, why: 'It was there before this work' })).toBe('Checked by Sam Carter, 3 March 2027: It was there before this work')
    expect(checkedSaid({ by: 'Sam Carter', at })).toBe('Checked by Sam Carter, 3 March 2027')
    expect(checkedSaid({ at })).toBe('Checked on 3 March 2027')
  })

  it('is what it was then, once it has changed', () => {
    const was = { by: 'Sam Carter', at, why: 'Agreed with the client', title: '', text: 'Voltage drop 5.27 % exceeds the 5 % limit: 12.13 V in this circuit.', mark: {} }
    expect(sinceSaid({ text: 'Voltage drop 10.30 % exceeds the 5 % limit: 23.70 V in this circuit.', was })).toBe('Sam Carter checked this on 3 March 2027, and it has changed since. It was 5.27 % and 12.13 V. The reason was: Agreed with the client.')
    // something new has joined it, and no figure tells it apart
    expect(sinceSaid({ text: 'No light is drawn in Kitchen and Garage.', was: { ...was, by: undefined, why: undefined, text: 'No light is drawn in Kitchen.' } })).toBe('This was checked on 3 March 2027, and it has changed since. It said: No light is drawn in Kitchen.')
    expect(sinceSaid({ text: 'x' })).toBe('')
  })

  it('has reasons to press that go with what it is about', () => {
    expect(reasonsFor([line('t:a:zs', { group: 'test' })])[0]).toBe('Measured again, and it is right')
    expect(reasonsFor([line('t:a:zs', { group: 'test' })])).not.toContain('Only the drawing is out')
    expect(reasonsFor([line('st:a')])).toContain('Only the drawing is out')
    expect(reasonsFor([line('ad:a', { group: 'asset' })])[0]).toMatch(/^Looked at again/)
  })

  it('calls a number of the Wiring Regulations one, and nothing else', () => {
    expect([regSaid('411.3.3'), regSaid('Table 54.7'), regSaid('Approved Document K')]).toEqual(['Reg. 411.3.3', 'Table 54.7', 'Approved Document K'])
  })

  it('may be given a reason later, which is kept with the same answer', async () => {
    const f = siteFaults(job()).find((x) => x.kind === 't:r2-over')!
    keepAnswer([f])
    await settled()
    S().said!.more!.run()
    expect(useFine.getState().on).toMatchObject({ list: [{ key: f.key }], why: true, who: false })
    keepAnswer([f], 'Measured again, and it is right')
    expect(job().checked![f.key].why).toBe('Measured again, and it is right')
  })
})
