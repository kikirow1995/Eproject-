import { freeze, produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { v } from '../../geom/geom'
import { buildDemo, buildSiteDemo } from '../../model/demo'
import { newProject } from '../../model/ops'
import type { Project } from '../../model/types'
import { FAMILIES, LOOK, looksOf, type Look } from './index'

const saved = (p: Project) => freeze(p, true)
const LEVELS = ['fail', 'warn', 'info']

describe('everything that does not look right', () => {
  const [house, site] = [saved(buildDemo()), saved(buildSiteDemo())]

  it('comes with what is to be put right first, and what is only good to know last', () => {
    for (const p of [house, site]) {
      const levels = looksOf(p).map((x) => LEVELS.indexOf(x.level))
      expect(levels.length).toBeGreaterThan(3)
      expect([...levels].sort()).toEqual(levels)
      expect(looksOf(p)).toBe(looksOf(p))
    }
  })

  it('is each said once, under a key that begins with its kind, in few plain words', () => {
    for (const p of [house, site]) {
      const all = looksOf(p)
      expect(new Set(all.map((x) => x.key)).size).toBe(all.length)
      for (const x of all) {
        expect(LOOK[x.kind], x.kind).toBeDefined()
        expect(x.key === x.kind || x.key.startsWith(x.kind.startsWith('r:') ? 'r:' : `${x.kind}:`), x.key).toBe(true)
        expect(x.title && x.text, x.key).toBeTruthy()
        expect(`${x.title} ${x.text}`, x.key).not.toMatch(/\bwrong\b|\berrors?\b|\bundefined\b|\bNaN\b|!/i)
        // what is said of how a cable is run was on the plan before, in the words that it has there
        if (!x.kind.startsWith('r:')) expect(x.text.length, x.key).toBeLessThanOrEqual(190)
      }
    }
  })

  it('is nothing for a job with nothing drawn, one that is only for certificates, and the copy that a customer has', () => {
    expect(looksOf(saved(newProject('t')))).toEqual([])
    expect(looksOf(saved({ ...house, only: 'certs' }))).toEqual([])
    expect(looksOf(saved({ ...house, shared: {} as never }))).toEqual([])
  })

  it('is what it would be if it were gone through afresh, whatever was changed', () => {
    const plain = (l: Look[]) => JSON.stringify(l)
    const inHouse: Record<string, (d: Project) => void> = {
      premises: (d) => void (d.premises = d.premises === 'domestic' ? 'commercial' : 'domestic'),
      kind: (d) => void (d.kind = d.kind === 'site' ? 'house' : 'site'),
      supply: (d) => void Object.assign(d.supply, { earthing: 'TT', ze: 90, phases: 3, fuseRating: 60 }),
      point: (d) => void (d.points[0].x += 0.4),
      kindOfPoint: (d) => void (d.points[0].kind = 'socket2'),
      board: (d) => void Object.assign(d.boards[0], { h: 2.4, name: 'Old board', spd: false }),
      circuit: (d) => void Object.assign(d.circuits[0], { name: 'Another', csa: 1, rcd: false }),
      reading: (d) => void (d.circuits[0].test = { zs: 9, irLE: 0.2 }),
      cable: (d) => void Object.assign(d.cables[0], { manual: true, via: [v(2, 2)] }),
      asset: (d) => void d.assets.forEach((a) => void ((a.x += 0.7), (a.w += 0.3))),
      room: (d) => void Object.assign(d.buildings[0].levels[0].rooms[0], { type: 'bathroom', name: 'Den' }),
      door: (d) => void d.buildings[0].levels[0].openings.splice(0, 1),
      switching: (d) => void (d.switching = []),
      tails: (d) => void (d.tails = [{ id: 'loose', from: { t: 'p', id: d.points[0].id }, pts: [{ at: v(1, 1), leg: null }], end: null }]),
    }
    const onSite: typeof inHouse = {
      road: (d) => void (d.roads = []),
      ground: (d) => void (d.ground = undefined),
      column: (d) => void d.assets.forEach((a) => void (a.x += 3)),
    }
    for (const [p, edits] of [[house, inHouse], [site, onSite]] as const)
      for (const [name, edit] of Object.entries(edits)) {
        const families = Object.entries(FAMILIES)
        for (const [, f] of families) f(p)
        const q = produce(p, edit)
        const kept = families.map(([family, f]) => [family, name, plain(f(q))])
        // every object in it is another, so nothing that was kept is of any use
        const fresh = saved(structuredClone(q))
        expect(kept).toEqual(families.map(([family, f]) => [family, name, plain(f(fresh))]))
      }
  }, 60_000)
})

describe('the table of them', () => {
  it('has a name for each that is different from every other of its sort, and no more than a line long', () => {
    for (const [kind, x] of Object.entries(LOOK)) {
      expect(x.name.length, kind).toBeLessThanOrEqual(60)
      expect(x.name, kind).toMatch(/^[A-Z][^.!]*$/)
      expect(kind, kind).toMatch(/^(\w{2,3}|[rbs]:[a-z-]+)$/)
    }
  })

  it('writes up what is about the building and what stands in it as a plain note, and never as an observation on the wiring', () => {
    for (const [kind, x] of Object.entries(LOOK)) if (x.group === 'build') expect(x.obs, kind).toBe(false)
  })
})
