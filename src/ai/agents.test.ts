// What Claude is told about the app has to be true of the app: the example it builds from is built here, and every button and page it
// is told of is looked for in the app itself.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isRingClosed, newProject } from '../model/ops'
import { buildPlan } from './build'
import { readPlan } from './plan'

type Agent = { name: string; description: string; model: { id: string; effort: string }; system: string; tools: { name: string }[] }
// @ts-expect-error it is for the server, and has no types
const { AGENTS, KEYS, EXAMPLE, MODEL } = (await import('../../supabase/ai/agents.mjs')) as { AGENTS: Record<string, Agent>; KEYS: Record<string, string>; EXAMPLE: unknown; MODEL: Agent['model'] }

const source = (dir: string): string => readdirSync(dir, { withFileTypes: true }).map((e) => (e.isDirectory() ? source(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? readFileSync(join(dir, e.name), 'utf8') : '')).join('\n')

describe('what Claude is told', () => {
  it('has an example that builds, all of it, with nothing left over', () => {
    const p = newProject('Test')
    const { plan, wrong } = readPlan(EXAMPLE)
    expect(wrong).toEqual([])
    const got = buildPlan(p, plan)
    expect(got.look).toEqual([])
    const [ground, first] = p.buildings[0].levels
    expect(ground.rooms.map((r) => r.name).sort()).toEqual(['Hall', 'Kitchen', 'Living room'])
    expect(first.rooms.map((r) => r.name).sort()).toEqual(['Bathroom', 'Bedroom 1', 'Bedroom 2', 'Landing'])
    expect(ground.openings).toHaveLength(6)
    expect(first.openings).toHaveLength(6)
    expect(ground.stairs).toHaveLength(1)
    expect(p.points.length).toBeGreaterThan(25)
    expect(p.points.filter((x) => !x.circuitId)).toEqual([])
    for (const c of p.circuits.filter((x) => x.kind === 'ring')) expect(isRingClosed(p, c.id), c.name).toBe(true)
  })
  it('names only buttons and pages that are there', () => {
    const app = source(join(import.meta.dirname, '..'))
    for (const [who, a] of Object.entries(AGENTS))
      for (const [, label] of a.system.matchAll(/\*\*([^*]+)\*\*/g)) {
        if (label === 'bold') continue
        const as = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        expect(new RegExp(`[>'"\`]\\s*${as}\\s*[<'"\`]`).test(app), `${who}: ${label}`).toBe(true)
      }
  })
  it('says nothing to others about the creator’s own company, or how the app is made', () => {
    for (const who of ['engineer', 'customer']) expect(AGENTS[who].system).not.toMatch(/certiphase|claude code|supabase|github/i)
    expect(AGENTS.customer.system).not.toMatch(/work_out|\bbuild\b.*\bchange\b.*\bundo\b/i)
  })
  it('is within what Anthropic takes', () => {
    expect(Object.keys(KEYS)).toEqual(Object.keys(AGENTS))
    expect(new Set(Object.values(AGENTS).map((a) => a.name)).size).toBe(3)
    for (const a of Object.values(AGENTS)) {
      expect(a.system.length).toBeLessThan(100000)
      expect(a.name.length).toBeLessThanOrEqual(256)
      expect(a.description.length).toBeLessThanOrEqual(2048)
      expect(a.tools.length).toBeLessThanOrEqual(128)
      expect(new Set(a.tools.map((t) => t.name)).size).toBe(a.tools.length)
      expect(a.model).toEqual(MODEL)
    }
  })
})
