import { freeze, produce } from 'immer'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildDemo } from '../model/demo'
import { isSwitch, lightingIssues, wireKey } from '../model/lighting'
import { ensureGrounds } from '../model/site'
import type { Project } from '../model/types'
import { siteFaults } from './readings'

vi.mock('../model/lighting', async (real) => {
  const m = await real<typeof import('../model/lighting')>()
  return { ...m, lightingIssues: vi.fn(m.lightingIssues) }
})
const asked = vi.mocked(lightingIssues)
beforeEach(() => void asked.mockClear())

const demo = () => freeze(structuredClone(buildDemo()), true)
const lit = (p: Project) => p.circuits.filter((c) => c.kind === 'lighting')
/** What is said in the list of faults, and what there is to say when nobody remembers anything. */
const told = (p: Project) => siteFaults(p, true).flatMap((f) => (f.key.startsWith('w:') ? [`${f.key} ${f.level} ${f.text}`] : [])).sort()
const afresh = (p: Project) => lit(p).flatMap((c) => lightingIssues(p, c.id).flatMap((x) => (x.level === 'info' ? [] : [`${wireKey(c.id, x)} ${x.level} ${x.text}`]))).sort()

describe('what is wrong with the way the lights are wired', () => {
  it('is worked out again for the circuit that something was done to, and for no other', () => {
    let p = demo()
    siteFaults(p, true)
    expect(asked).toHaveBeenCalledTimes(lit(p).length)
    expect(lit(p).length).toBeGreaterThan(1)
    asked.mockClear()
    const on = (id: string | undefined) => lit(p).some((c) => c.id === id)
    const socket = p.points.findIndex((x) => x.circuitId && !on(x.circuitId))
    p = produce(p, (d) => void (d.points[socket].x += 0.3))
    siteFaults(p, true)
    expect(asked).not.toHaveBeenCalled()
    const lamp = p.points.findIndex((x) => on(x.circuitId))
    p = produce(p, (d) => void (d.points[lamp].x += 0.3))
    siteFaults(p, true)
    expect(asked.mock.calls.map(([, id]) => id)).toEqual([p.points[lamp].circuitId])
  })

  it('is right after every kind of change', () => {
    let p = demo()
    const sw = p.points.findIndex((x) => isSwitch(x.kind) && lit(p).some((c) => c.id === x.circuitId))
    const c = p.circuits.findIndex((x) => x.id === p.points[sw].circuitId)
    const other = p.circuits.findIndex((x, i) => x.kind === 'lighting' && i !== c)
    const drop = p.cables.findIndex((k) => k.circuitId === p.circuits[c].id && k.role === 'switch')
    const changes: ((d: Project) => void)[] = [
      (d) => void (d.points[sw].kind = 'switch-2way'),
      (d) => void (d.cables[drop].uses = ['L', 'N']),
      (d) => void (d.points[sw].label = 'By the door'),
      (d) => void d.cables.splice(drop, 1),
      (d) => void (d.circuits[c].lightWiring = 'switch'),
      (d) => void (d.boards[0].name = 'Under the stairs'),
      (d) => void (d.switching[0].lights = []),
      (d) => void d.switching.splice(1, 1),
      // a light handed to the other circuit, with its cables left where they were
      (d) => void (d.points[d.points.findIndex((x) => x.circuitId === d.circuits[c].id && !isSwitch(x.kind))].circuitId = d.circuits[other].id),
      (d) => void (d.points.find((x) => x.circuitId === d.circuits[other].id)!.label = 'Handed over'),
      (d) => void d.cables.push(d.cables.shift()!),
      (d) => void (d.buildings[0].origin = { x: 3, y: 4 }),
      (d) => void (d.buildings[0].levels[0].elevation -= 0.4),
      (d) => void d.points.splice(sw, 1),
    ]
    const seen = new Set<string>()
    for (const change of changes) {
      p = produce(p, change)
      const now = told(p)
      expect(now).toEqual(afresh(p))
      seen.add(now.join())
    }
    // most of them make a difference to what there is to say
    expect(seen.size).toBeGreaterThan(6)
  })

  it('goes by the lie of the ground as well, for lights that stand out on it', () => {
    let p = produce(demo(), (d) => {
      const out = ensureGrounds(d)
      const c = d.circuits.find((x) => x.kind === 'lighting')!
      const like = d.points.find((x) => x.circuitId === c.id && !isSwitch(x.kind))!
      const post = (id: string, x: number, y: number) => ({ ...like, id, label: id, buildingId: out.id, levelId: out.levels[0].id, x, y })
      // the shed is a little nearer to the pond than it is to the gate
      d.points.push(post('Gate', 4, 34), post('Pond', 4, 38), post('Shed', 8.8, 36.7))
    })
    const flat = told(p)
    expect(flat).toEqual(afresh(p))
    // the pond is put up on a mound, and it is the gate that is nearer
    p = produce(p, (d) => void (d.ground = [{ id: 'mound', name: 'Mound', kind: 'lawn', level: 3, pts: [{ x: 3, y: 37 }, { x: 5, y: 37 }, { x: 5, y: 39 }, { x: 3, y: 39 }] }]))
    expect(afresh(p)).not.toEqual(flat)
    expect(told(p)).toEqual(afresh(p))
  })
})
