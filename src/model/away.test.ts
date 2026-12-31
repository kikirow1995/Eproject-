import { freeze as immer, produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { calcAll, checkRing } from '../elec/calc'
import { awayFaults, siteFaults } from '../elec/faults'
import { legRows } from '../elec/readings'
import { buildDemo } from './demo'
import { awayList, bringAllBack, bringBack, putAway, putAwayKind, setLoose } from './away'
import type { Project } from './types'

const long = (): Project => {
  const p = structuredClone(buildDemo())
  // a house drawn far too big: every run is hundreds of metres
  p.slackPct = 3000
  return p
}
const drops = (p: Project) => siteFaults(p).filter((f) => f.kind === 'd:volt-drop')
const freeze = (p: Project) => Object.freeze(structuredClone(p))

describe('putting away what the app points out', () => {
  it('one at a time: the rest stay, and it does not come back when its figures change', () => {
    const p = long()
    const all = drops(freeze(p))
    expect(all.length).toBeGreaterThan(1)
    const f = all[0]
    putAway(p, f.key, f.title, f.text)
    p.slackPct = 3500
    const left = drops(freeze(p))
    expect(left.map((x) => x.key)).toEqual(all.slice(1).map((x) => x.key))
    expect(awayFaults(freeze(p)).map((x) => x.key)).toContain(f.key)
    const r = calcAll(freeze(p)).get(f.circuitId!)!
    expect(r.checks.vd).toBe('away')
    expect(r.away.some((i) => i.code === 'volt-drop')).toBe(true)
    expect(r.issues.some((i) => i.code === 'volt-drop')).toBe(false)
    bringBack(p, f.key)
    expect(drops(freeze(p)).map((x) => x.key)).toContain(f.key)
    expect(p.away).toBeUndefined()
  })

  it('a whole kind at a time, on every circuit there is or will be', () => {
    const p = long()
    putAwayKind(p, 'd:volt-drop', 'Volt drop')
    expect(drops(freeze(p))).toEqual([])
    expect(siteFaults(freeze(p)).length).toBeGreaterThan(0)
    expect(awayList(p)).toMatchObject([{ key: 'd:volt-drop', all: true }])
  })

  it('has only the circuit that it is about worked out again, and none at all for what is about something else', () => {
    const p = immer(long(), true)
    const was = calcAll(p)
    const afresh = (q: Project) => p.circuits.filter((c) => calcAll(q).get(c.id) !== was.get(c.id)).map((c) => c.id)
    const f = drops(p)[0]
    expect(afresh(produce(p, (d) => putAway(d, 'b:heavy:x', 'Consumer unit', 'High.')))).toEqual([])
    expect(afresh(produce(p, (d) => putAwayKind(d, 'st', 'Steep.')))).toEqual([])
    const one = produce(p, (d) => putAway(d, f.key, f.title, f.text))
    expect(afresh(one)).toEqual([f.circuitId])
    expect(calcAll(one).get(f.circuitId!)!.checks.vd).toBe('away')
    // brought back it is as it was, and what goes for all of them is worked out for each
    expect(calcAll(produce(one, (d) => bringBack(d, f.key))).get(f.circuitId!)!.checks.vd).toBe(was.get(f.circuitId!)!.checks.vd)
    expect(afresh(produce(p, (d) => putAwayKind(d, 'd:volt-drop', f.text)))).toHaveLength(p.circuits.length)
    expect(afresh(produce(p, (d) => setLoose(d, true)))).toHaveLength(p.circuits.length)
  })

  it('a drawing that is not to scale: nothing that comes from its lengths counts, and all else does', () => {
    const p = long()
    const before = siteFaults(freeze(p))
    const id = drops(freeze(p))[0].circuitId
    expect(before.some((f) => f.measured)).toBe(true)
    setLoose(p, true)
    const after = siteFaults(freeze(p))
    expect(after.some((f) => f.measured)).toBe(false)
    expect(after.map((f) => f.key).sort()).toEqual(before.filter((f) => !f.measured).map((f) => f.key).sort())
    // a length typed in is a real one, whatever the drawing is
    const c = p.circuits.find((x) => x.id === id)!
    c.lengthOverride = 900
    expect(drops(freeze(p)).map((f) => f.circuitId)).toEqual([c.id])
    bringAllBack(p)
    expect(p.away).toBeUndefined()
  })

  it('a circuit passes once everything against it is put away, and says what was', () => {
    const p = long()
    const id = drops(freeze(p))[0].circuitId!
    for (const f of siteFaults(freeze(p))) if (f.circuitId === id) putAway(p, f.key, f.title, f.text)
    const r = calcAll(freeze(p)).get(id)!
    expect(r.status).toBe('pass')
    expect(r.away.length).toBeGreaterThan(0)
  })

  it('readings are not held against a drawing that is not to scale, but a break still shows', () => {
    const p = structuredClone(buildDemo())
    const k = p.cables.find((x) => calcAll(freeze(p)).get(x.circuitId)?.lengthSource === 'model')!
    k.measured = 9
    const row = () => legRows(p, calcAll(freeze(p)).get(k.circuitId)!).find((r) => r.cable.id === k.id)!
    expect(row().status).toBe('high')
    setLoose(p, true)
    expect(row().status).toBe('ok')
    k.measured = 9999
    expect(row().status).toBe('open')
    const ring = p.circuits.find((c) => c.kind === 'ring')!
    ring.test = { r1: 9, rn: 9 }
    expect(checkRing(calcAll(freeze(p)).get(ring.id)!).some((x) => x.code === 'ring-length')).toBe(false)
  })

  it('no two faults on a job are known by the same name', () => {
    const p = long()
    const keys = siteFaults(freeze(p)).map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
