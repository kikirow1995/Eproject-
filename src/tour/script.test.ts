import { describe, expect, it } from 'vitest'
import { lookOver } from '../certs/check'
import { formOf } from '../certs/forms'
import { calcCircuit } from '../elec/calc'
import { routeOf } from '../elec/routes'
import { pointInPoly, roomForItem } from '../geom/geom'
import { roofForm } from '../geom/roof'
import { groundHeight } from '../model/ground'
import { bodyOf, isClear, stoodOn } from '../model/landing'
import { loadShelf } from '../model/library'
import { isRingClosed } from '../model/ops'
import { defaultSettings } from '../model/store'
import { familyOf } from '../model/auto'
import { placesOn } from '../features/things/onJob'
import { DOWNSTAIRS, TABLE, UPSTAIRS } from './furniture'
import { DEMO_ID } from './house'
import { JOB } from './script'
import { dwell, replay as play } from './step'

const { sections: SECTIONS, starts: SECTION_START, steps: STEPS } = JOB
const replay = (upTo: number, settings: Parameters<typeof play>[2]) => play(JOB, upTo, settings)

describe('the guided demo', () => {
  const done = replay(STEPS.length, defaultSettings())
  const p = done.p

  it('has a title and a line to say for every step, short enough to read', () => {
    expect(STEPS.length).toBeGreaterThan(60)
    for (const s of STEPS) {
      expect(s.title.length).toBeGreaterThan(2)
      expect(s.say.length).toBeGreaterThan(20)
      expect(s.say.length).toBeLessThanOrEqual(230)
      expect(dwell(s)).toBeLessThanOrEqual(9500)
    }
    expect(SECTION_START).toHaveLength(SECTIONS.length)
    expect(SECTION_START[0]).toBe(0)
  })

  it('can be rebuilt to the start of any section, and to steps in between, without an error', () => {
    const stops = new Set([...SECTION_START, ...STEPS.map((_, i) => i).filter((i) => i % 6 === 0), STEPS.length])
    for (const i of stops) expect(() => replay(i, defaultSettings())).not.toThrow()
    expect(replay(0, defaultSettings()).p.id).toBe(DEMO_ID)
  }, 120000)

  it('builds a three-bedroom house with a garage, on two floors, with stairs and a roof', () => {
    const house = p.buildings.find((b) => !b.grounds)!
    // and the attic that comes with the roof, with a window or two in it however the step after was come to
    expect(house.levels.map((l) => !!l.attic)).toEqual([false, false, true])
    expect(house.levels[2].roofWindows?.map((w) => w.kind).sort()).toEqual(['dormer', 'window'])
    const [g, f] = house.levels
    expect(g.rooms.filter((r) => r.source !== 'zone').map((r) => r.name).sort()).toEqual(['Cloakroom', 'Conservatory', 'Garage', 'Garage cupboard', 'Hall', 'Kitchen / diner', 'Living room', 'Utility'])
    // and one part of the garage marked out, with no walls
    expect(g.rooms.filter((r) => r.source === 'zone').map((r) => r.name)).toEqual(['Workbench'])
    expect(g.rooms.find((r) => r.name === 'Garage')?.type).toBe('garage')
    expect(f.rooms.filter((r) => r.type === 'bedroom')).toHaveLength(3)
    expect(f.rooms.some((r) => r.type === 'bathroom')).toBe(true)
    expect(g.stairs).toHaveLength(1)
    expect(g.openings.filter((o) => o.kind === 'door').length).toBeGreaterThanOrEqual(8)
    expect(f.elevation).toBeCloseTo(2.7)
    const form = roofForm(house)
    expect(form?.parts.length).toBeGreaterThanOrEqual(2)
    expect(house.roofParts?.[0]?.roof.kind).toBe('mono')
  })

  it('puts the switch for the shower on the landing, outside the bathroom', () => {
    const f = p.buildings.find((b) => !b.grounds)!.levels[1]
    const iso = p.points.find((x) => x.kind === 'isolator')!
    // on the wall between the two, so it is the side it faces that counts
    const at = { x: iso.x + Math.cos(iso.angle) * 0.3, y: iso.y + Math.sin(iso.angle) * 0.3 }
    expect(f.rooms.filter((r) => pointInPoly(at, r.poly)).map((r) => r.type)).toEqual(['landing'])
  })

  it('lays a garden at several heights', () => {
    const kinds = new Set((p.ground ?? []).map((g) => g.kind))
    for (const k of ['lawn', 'patio', 'decking', 'paving', 'gravel', 'bed', 'pond', 'steps', 'fence', 'hedge', 'gwall']) expect(kinds.has(k as never)).toBe(true)
    expect(groundHeight(p, { x: 3, y: 12 })).toBeCloseTo(0)
    expect(groundHeight(p, { x: 7, y: 9 })).toBeCloseTo(0.3)
    expect(groundHeight(p, { x: 0, y: 18 })).toBeCloseTo(0.9)
    expect(groundHeight(p, { x: 10.8, y: 13 })).toBeCloseTo(-0.3)
    expect(groundHeight(p, { x: 0, y: 15.75 })).toBeCloseTo(0.45)
    expect(p.roads).toHaveLength(2)
  })

  it('wires the usual circuits, with every item on one and both rings closed', () => {
    const names = p.circuits.map((c) => c.name)
    expect(p.boards).toHaveLength(1)
    expect(p.circuits.length).toBeGreaterThanOrEqual(12)
    expect(p.circuits.filter((c) => c.kind === 'ring')).toHaveLength(2)
    expect(p.circuits.filter((c) => c.kind === 'lighting' && !/garden/i.test(c.name))).toHaveLength(2)
    for (const want of ['Garage sockets', 'Electric shower', 'Garden lighting', 'Garden power']) expect(names).toContain(want)
    for (const c of p.circuits.filter((x) => x.kind === 'ring')) expect(isRingClosed(p, c.id)).toBe(true)
    // nothing that belongs on a circuit has been left off one
    expect(p.points.filter((pt) => !pt.circuitId && familyOf(pt.kind))).toEqual([])
    // and every wired item can be reached from the board
    for (const c of p.circuits) {
      const res = calcCircuit(p, c)
      expect(res.totalLength).toBeGreaterThan(0)
      expect(res.lengthSource).toBe('model')
    }
    // way numbers are not shared
    const ways = p.circuits.map((c) => c.way)
    expect(new Set(ways).size).toBe(ways.length)
  })

  it('puts the garden lights on one armoured circuit, buried', () => {
    const gl = p.circuits.find((c) => c.name === 'Garden lighting')!
    expect(gl.cable.startsWith('swa')).toBe(true)
    expect(p.points.filter((pt) => pt.circuitId === gl.id)).toHaveLength(7)
    const cables = p.cables.filter((k) => k.circuitId === gl.id)
    expect(cables.length).toBeGreaterThanOrEqual(7)
    for (const k of cables) expect(k.outside).toBe('buried')
  })

  it('switches the landing light from both ends and the outside light from the hall', () => {
    const id = done.c.id
    const landing = p.switching.find((g) => g.lights.includes(id.lLand))!
    expect([...landing.switches].sort()).toEqual([id.swLand, id.swStairs].sort())
    const front = p.switching.find((g) => g.lights.includes(id.lFront))!
    expect(front.switches).toEqual([id.swHall])
    // every light has a switch
    const lit = new Set(p.switching.filter((g) => g.switches.length).flatMap((g) => g.lights))
    const indoor = p.points.filter((pt) => ['light', 'downlight', 'batten', 'outside-light'].includes(pt.kind))
    for (const pt of indoor) expect(lit.has(pt.id)).toBe(true)
  })

  it('routes every cable without a problem that stops it being run', () => {
    const bad: string[] = []
    for (const k of p.cables) {
      const r = routeOf(p, k, p.circuits.find((c) => c.id === k.circuitId))
      if (r.path.length < 2) bad.push(`no route: ${k.id}`)
      for (const i of r.issues) if (i.code === 'ask-outside') bad.push(`outside not settled: ${p.circuits.find((c) => c.id === k.circuitId)?.name}`)
    }
    expect(bad).toEqual([])
  })

  it('shows one circuit failing, then passes every design check once it is put right', () => {
    const fails = (q: typeof p) => q.circuits.filter((c) => calcCircuit(q, c).status === 'fail').map((c) => `${c.name}: ${calcCircuit(q, c).issues.filter((i) => i.level === 'fail').map((i) => i.text).join(' | ')}`)
    const fix = STEPS.findIndex((s) => s.title === 'Put it right')
    const before = fails(replay(fix, defaultSettings()).p)
    expect(before).toHaveLength(1)
    expect(before[0]).toMatch(/^Garden lighting: Voltage drop/)
    expect(fails(p)).toEqual([])
  })

  it('ends with readings, a certificate, assets, a note and progress', () => {
    expect(p.circuits.every((c) => c.test.irLL !== undefined)).toBe(true)
    expect(p.certificates).toHaveLength(1)
    expect(p.certificates[0].formId).toBe('eic')
    expect(p.assets.length).toBeGreaterThanOrEqual(4)
    expect(p.assets.some((a) => a.boardId === done.c.id.cu)).toBe(true)
    expect(p.observations).toHaveLength(1)
    expect(p.progress?.days).toHaveLength(4)
  })

  it('has a reading on the certificate with its point in the wrong place, which the check finds, and puts it right again', () => {
    const found = (q: typeof p) => lookOver(formOf(q.certificates[0])!, q.certificates[0], q)
    const check = STEPS.findIndex((s) => s.title === 'Check it')
    expect(found(replay(check, defaultSettings()).p).open.map((r) => r.code)).toContain('r1r2-long')
    expect(found(p).open.map((r) => r.code)).not.toContain('r1r2-long')
    // and somebody has said of one thing that it is right as it is
    expect(found(p).fine.map((r) => [r.code, r.was?.by, r.was?.why])).toEqual([['bonding', 'J. Carter', 'The pipes come in as plastic']])
  })

  it('does one floor and one outside wall in something out of the library', async () => {
    await loadShelf()
    const { p: q } = replay(STEPS.length, defaultSettings())
    expect(placesOn(q, 'floor-oak-dark').map((x) => x.label)).toEqual([expect.stringMatching(/^Living room/)])
    expect(placesOn(q, 'timber-cedar')).toHaveLength(1)
  }, 30000)

  it('furnishes every room, with a number on each thing, and stands none of it in the rest', async () => {
    // with nothing fetched the house is empty, and all the rest of it is as it was
    expect(p.assets.some((a) => a.lib)).toBe(false)
    await loadShelf()
    const { p: q, c } = replay(STEPS.length, defaultSettings())
    const things = q.assets.filter((a) => a.lib)
    expect(things).toHaveLength(1 + TABLE.length + DOWNSTAIRS.length + UPSTAIRS.length)
    expect(things.find((a) => a.id === c.id.sofa)).toMatchObject({ tag: 'B01-SOF-001', plain: true, h: 0 })
    expect(new Set(q.assets.map((a) => a.tag)).size).toBe(q.assets.length)
    const wrong: string[] = []
    for (const a of things) {
      const l = q.buildings.flatMap((b) => b.levels).find((x) => x.id === a.levelId)!
      if (!roomForItem(l, a)) wrong.push(`${a.tag} ${a.name} is in no room`)
      const with1 = [a, ...stoodOn(q, a.id), ...things.filter((x) => stoodOn(q, x.id).some((y) => y.id === a.id))]
      if (a.h === 0 && !isClear(q, bodyOf(q, a), a, new Set(with1.map((x) => x.id)))) wrong.push(`${a.tag} ${a.name} stands in something`)
    }
    expect(wrong).toEqual([])
  }, 30000)

  it('leaves the screen set for each section when it is jumped to', () => {
    for (const at of SECTION_START) {
      const r = replay(at, defaultSettings())
      const s = STEPS[at]
      const ui = { ...r.ui, ...(typeof s.ui === 'function' ? s.ui(r.c, r.p) : s.ui) }
      // every section opens on a clean screen of its own
      expect(ui.tab).toBeDefined()
      expect(ui.mode).toBeDefined()
      expect(ui.buildingId).toBeTruthy()
      expect(r.p.buildings.some((b) => b.id === ui.buildingId)).toBe(true)
    }
  })
})
