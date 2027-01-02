import { afterEach, describe, expect, it, vi } from 'vitest'
import { type AtWork, atWork } from './practice'

// Whether Claude has been given what the app can do on this side, and nothing else. What it is given is made on the server, out of these lists.

interface Shape {
  type?: string
  items?: Shape
  properties?: Record<string, Shape>
  required?: string[]
  enum?: unknown[]
}
interface Tool {
  name: string
  type: string
  description: string
  input_schema: Shape
}
// @ts-expect-error it is for the server, and has no types
const { TEAM, TEAM_BOSS } = (await import('../../../supabase/ai/team.mjs')) as { TEAM: Tool[]; TEAM_BOSS: Tool[] }
/** The one that is answered by the chat, on either side. */
const SUMS = 'work_out'

let a: AtWork | undefined
afterEach(async () => {
  await a?.stop()
  a = undefined
})

describe.each([['the creator', TEAM_BOSS, true], ['somebody who works there', TEAM, false]] as const)('what there is for %s', (_, tools, boss) => {
  it('is what the app does', async () => {
    const { toolsFor, doing } = await import('../../certiphase/ai')
    expect(tools.map((t) => t.name).filter((n) => n !== SUMS).sort()).toEqual(toolsFor(boss).sort())
    expect(tools.some((t) => t.name === SUMS)).toBe(true)
    for (const t of tools) if (t.name !== SUMS) expect(doing(t.name, {}), t.name).toMatch(/^[A-Z][^.]+$/)
  })
  it('is in the form that the API takes', () => {
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length)
    const look = (s: Shape, at: string) => {
      if (s.type === 'array') expect(s.items, at).toBeTruthy()
      if (s.enum) expect(new Set(s.enum).size, at).toBe(s.enum.length)
      if (s.required) expect(Object.keys(s.properties ?? {}), at).toEqual(expect.arrayContaining(s.required))
      if (s.items) look(s.items, `${at}[]`)
      for (const [k, x] of Object.entries(s.properties ?? {})) look(x, `${at}.${k}`)
    }
    for (const t of tools) {
      expect(t.type).toBe('custom')
      expect(t.name).toMatch(/^[a-z_]{1,64}$/)
      expect(t.description.length, t.name).toBeGreaterThan(40)
      expect(t.input_schema.type).toBe('object')
      look(t.input_schema, t.name)
    }
  })
  it('takes each thing that it says can be done', async () => {
    a = await atWork(boss ? 'boss' : 'Sam')
    for (const t of tools) {
      const some = t.input_schema.properties?.do?.enum ?? (t.name === 'cp_read' ? t.input_schema.properties?.what?.enum : undefined) ?? []
      for (const x of some as string[]) {
        // what is missing is asked for, and it is never that it does not know the word
        const told = await a.run(t.name, t.name === 'cp_read' ? { what: x } : { do: x })
        expect(told.text, `${t.name} ${x}`).not.toMatch(/is one of:|There is no cp_|went wrong|undefined|is not a function|Cannot read/)
      }
    }
  })
})

describe('getting about', () => {
  const nav = async (boss: boolean) => {
    a = await atWork(boss ? 'boss' : 'Sam')
    vi.stubGlobal('history', { state: null, replaceState() {}, pushState() {}, back() {}, go() {} })
    for (const k of ['addEventListener', 'removeEventListener']) vi.stubGlobal(k, () => {})
    const ui = await import('../../certiphase/ui/nav')
    const end = ui.startNav(a.me.id)
    return { at: () => ui.useNav.getState().at, sheets: () => ui.useNav.getState().sheets.length, shut: () => ui.close(), end }
  }
  it('opens what was asked for', async () => {
    const n = await nav(true)
    const day = '2027-02-03'
    const patel = Object.values(a!.all().clients).find((c) => c.name === 'Mrs A. Patel')!
    const job = Object.values(a!.all().jobs).find((j) => j.number === 'CP-26-0365')!
    for (const [x, to] of [
      [{ page: 'Calendar', day }, { page: 'calendar', tab: 'day', day }],
      [{ page: 'timesheet' }, { page: 'times' }],
      [{ page: 'the jobs page' }, { page: 'jobs' }],
      [{ page: 'CP-26-0365', tab: 'Financials' }, { page: 'job', id: job.id, tab: 'money' }],
      [{ page: `u:${patel.id.slice(-6)}` }, { page: 'client', id: patel.id }],
      [{ page: 'Patel' }, { page: 'client', id: patel.id }],
      [{ page: 'Priya' }, { page: 'person', id: a!.person('Priya') }],
      [{ page: 'Settings' }, { page: 'settings' }],
    ] as const) {
      const told = await a!.run('cp_open', x)
      expect(told.wrong, `${JSON.stringify(x)}: ${told.text}`).toBeFalsy()
      expect(n.at(), JSON.stringify(x)).toMatchObject(to)
    }
    expect((await a!.run('cp_open', { page: 'The moon' })).text).toMatch(/There is no page, job, client or employee that fits/)
    n.end()
    expect((await a!.run('cp_open', { page: 'Jobs' })).text).toMatch(/gone to another part of the app/)
  })
  it('opens nothing that is only the creator’s, and nothing over what is half filled in', async () => {
    const n = await nav(false)
    const mine = Object.values(a!.all().jobs)[0]
    expect((await a!.run('cp_open', { page: mine.number, tab: 'Financials' })).text).toMatch(/Only the creator has that page/)
    expect((await a!.run('cp_open', { page: 'Settings' })).wrong).toBe(true)
    expect((await a!.run('cp_open', { page: 'Receipts & expenses' })).wrong).toBeFalsy()
    expect(n.at()).toMatchObject({ page: 'costs' })
    // the feedback sheet has what they said on it, and is for them to send
    const told = await a!.run('cp_feedback', { words: 'A bigger plus button', kind: 'improvement' })
    expect(told.text).toMatch(/Nothing has been sent/)
    expect(n.sheets()).toBe(1)
    expect((await a!.run('cp_open', { page: 'Jobs' })).text).toMatch(/half filled in/)
    n.shut()
    expect((await a!.run('cp_open', { page: 'Jobs' })).wrong).toBeFalsy()
    n.end()
  })
  it('says what is in front of them with each message, in few words', async () => {
    const n = await nav(true)
    const { says } = await import('../../certiphase/ai')
    await a!.run('cp_open', { page: 'CP-26-0365', tab: 'Labour' })
    const text = says()
    expect(text.length).toBeLessThan(2500)
    expect(text).toMatch(/They are Alex Morgan, the creator\./)
    expect(text).toMatch(/On their screen: Job: CP-26-0365 · Lounge downlights · Northgate Joinery, Westbury.*its page Labour\. This is the job that is meant where none is named/)
    expect(text).toMatch(/Who works there: Alex Morgan \(the creator\), Sam Carter, Priya Shah/)
    expect(text).toMatch(/Waiting for them: .*weeks of hours to approve/)
    expect(text).not.toMatch(/undefined|NaN|\[object|£/)
    n.end()
    expect(says()).toMatch(/another part of the app, and nothing of Certiphase/)
  })
})
