// What Claude is told about the app has to be true of the app: the example it builds from is built here, and every button and page it
// is told of is looked for in the app itself.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { useAccount } from '../account/state'
import { pageCalled } from '../features/pages'
import { buildDemo } from '../model/demo'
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
  it('has the pages that only whoever runs the app has by the names that they go by there', () => {
    const me = { role: 'creator' } as never
    useAccount.setState({ me })
    const only = AGENTS.creator.system.split('What only they have:')[1].split('Apart from')[0]
    const names = [...only.matchAll(/^- (?:\*\*Library\*\*, )?\*\*([^*]+)\*\*/gm)].map((m) => m[1])
    expect(names).toEqual(expect.arrayContaining(['Films and builds', 'Try it out', 'To look at']))
    // that of the company is on the bar along the top, and is no page of this
    for (const n of names.filter((x) => x !== 'Certiphase')) expect(pageCalled(n, 'creator', buildDemo())?.title, n).toBe(n)
    useAccount.setState({ me: undefined })
  })
  it('says nothing to others about the creator’s own company, or how the app is made', () => {
    for (const who of ['engineer', 'customer']) expect(AGENTS[who].system).not.toMatch(/certiphase|claude code|supabase|github/i)
    expect(AGENTS.customer.system).not.toMatch(/work_out|\bbuild\b.*\bchange\b.*\bundo\b/i)
  })
  it('tells those who work for the company of nothing that is only the creator’s', () => {
    expect(AGENTS.employee.system).not.toMatch(/claude code|supabase|github|\*\*(Financials|Activity|Clients|Employees|App access|Timesheets|Bonuses|Supplier invoices|Expenses|Reports|Documents|Settings|Job archive|Expected income)\*\*/i)
    expect(AGENTS.employee.tools.map((t) => t.name)).not.toEqual(expect.arrayContaining(['cp_money']))
    for (const n of ['cp_client', 'cp_money', 'cp_post', 'cp_quote']) expect([n, AGENTS.employee.tools.some((t) => t.name === n), AGENTS.boss.tools.some((t) => t.name === n)]).toEqual([n, false, true])
    expect(JSON.stringify(AGENTS.employee.tools)).not.toMatch(/record_only|approve\b.*ids|markup|hourly|cp_quote/)
    // what is private is a task of their own, and never a note of the creator’s
    expect(AGENTS.employee.tools.filter((t) => /private/.test(JSON.stringify(t))).map((t) => t.name)).toEqual(['cp_read', 'cp_task'])
  })
  it('leaves it to their electrician to tell a customer whether what is there is as it should be', () => {
    expect(AGENTS.customer.system).toMatch(/electrics are as they should be is for their electrician to say/)
    expect(AGENTS.customer.system).not.toMatch(/looks? wrong with|\*\*Faults\*\*/)
  })
  it('is within what Anthropic takes', () => {
    expect(Object.keys(KEYS)).toEqual(Object.keys(AGENTS))
    expect(new Set(Object.values(AGENTS).map((a) => a.name)).size).toBe(Object.keys(AGENTS).length)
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
