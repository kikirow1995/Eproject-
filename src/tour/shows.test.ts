// Every demo there is, for everybody it is for: that it can be read in the time it is up, and that what it points at and
// presses is still in the app, by the name it goes by there.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { calcCircuit } from '../elec/calc'
import { sumsFor } from '../model/papers'
import { defaultTrade, tradeOf } from '../model/quote'
import { defaultSettings } from '../model/store'
import type { As, Ctx, Show } from './step'

const accounts = vi.hoisted(() => ({ on: true }))
vi.mock('../account/config', () => ({
  get accountsOn() {
    return accounts.on
  },
  CONTACT: '',
  SERVER: { url: 'https://own.invalid', key: 'own' },
}))

/** Everything that is written in the app, and the names of the people and places that are made up for the demos. */
const files = import.meta.glob<string>(['../**/*.tsx', '../**/*.ts', '!../**/*.test.ts'], { query: '?raw', eager: true, import: 'default' })
const app = Object.entries(files)
  .filter(([f]) => !f.startsWith('./') || /\/(firm|account)\.ts$/.test(f))
  .map(([, text]) => text)
  .join('\n')

/** What the windows of the app are called. It is written on the backdrop, and the window is the `.modal` in front of that. */
const windows = [...app.matchAll(/<Modal\b/g)].flatMap(({ index }) => {
  let [deep, tag] = [0, '']
  for (const x of app.slice(index, index + 4000)) {
    if (x === '>' && !deep) break
    if (x === '}') deep--
    if (!deep) tag += x
    if (x === '{') deep++
  }
  return /className="([\w -]+)"/.exec(tag)?.[1].split(' ') ?? []
})

/** Who the demos are for. The last is somebody with the app and no accounts. */
const WHO: (As | undefined)[] = ['creator', 'engineer', 'staff', 'customer', undefined]
const showsOf = async (as: As | undefined): Promise<Show[]> => {
  accounts.on = !!as
  vi.resetModules()
  return (await import('./shows')).showsFor(as)
}

/** Whatever a step points at or presses, as it is looked for. */
function looksFor(s: Show['steps'][number]): string[] {
  const c = { id: new Proxy({}, { get: (_, k) => String(k) }), settings: defaultSettings() } as Ctx
  const said = [s.at, s.then].flatMap((x) => (typeof x === 'function' ? x(c) : (x ?? [])))
  return [...said, ...(s.act ? [s.act.toString()] : [])]
}

describe('the demos', () => {
  beforeEach(() => void (accounts.on = true))

  it('are the ones for whoever is watching', async () => {
    const ids = async (as: As | undefined) => (await showsOf(as)).map((s) => s.id)
    expect(await ids('creator')).toEqual(['quick', 'job', 'office', 'boss', 'customer'])
    expect(await ids('engineer')).toEqual(['quick', 'job', 'office', 'customer'])
    expect(await ids('staff')).toEqual(['quick', 'job', 'office', 'customer'])
    expect(await ids('customer')).toEqual(['customer'])
    expect(await ids(undefined)).toEqual(['quick', 'job', 'office'])
  })

  it('say nothing to somebody of what is not for them', async () => {
    const words = async (as: As | undefined) => (await showsOf(as)).find((s) => s.id === 'office')!.steps.map((s) => `${s.title}. ${s.say}`).join('\n')
    expect(await words('engineer')).toMatch(/What you pay/)
    // an engineer in somebody else’s company pays for nothing, and adds nobody to it
    expect(await words('staff')).not.toMatch(/What you pay|Your engineers/)
    expect(await words('creator')).not.toMatch(/What you pay/)
    // nor is there anything about accounts in the app that has none
    expect(await words(undefined)).not.toMatch(/account|membership|sign in/i)
  })

  it.each(WHO)('can be read in the time they are up, for %s', async (as) => {
    const { dwell } = await import('./step')
    for (const show of await showsOf(as)) {
      expect(new Set(show.sections.map((s) => s.id)).size).toBe(show.sections.length)
      for (const s of show.steps) {
        const where = `${show.id}: ${s.title}`
        expect(s.title.length, where).toBeGreaterThan(2)
        expect(s.say.length, where).toBeGreaterThan(20)
        expect(s.say.length, where).toBeLessThanOrEqual(230)
        expect(dwell(s), where).toBeLessThanOrEqual(9500)
      }
    }
  })

  it.each(WHO)('point only at what is in the app, for %s', async (as) => {
    const gone: string[] = []
    for (const show of await showsOf(as))
      for (const s of show.steps)
        for (const at of looksFor(s)) {
          // the places that have a name for the demos to go by, some of them made up of two parts, and a fold is given its own as its mark
          for (const [, a, b] of at.matchAll(/data-tour="([\w-]+)"|\bT\)?\(["'`]([\w-]+)["'`]\)/g)) {
            const id = a ?? b
            if (!app.includes(`tour="${id}"`) && !app.includes(`mark="${id}"`) && !app.includes(`'${id}'`) && !(/^(nav|tool)-/.test(id) && app.includes(`'${id.replace(/^\w+-/, '')}'`))) gone.push(`${show.id}: ${s.title}: ${id}`)
          }
          // and the buttons, by what they say
          for (const [, words] of at.matchAll(/button[^{\s]*\{([^}]+)\}/g)) if (!app.includes(words)) gone.push(`${show.id}: ${s.title}: “${words}”`)
          for (const [, words] of at.matchAll(/\bB\)?\(["'`]([^"'`]+)["'`]/g)) if (!app.includes(words)) gone.push(`${show.id}: ${s.title}: “${words}”`)
          // and the boxes, lists and dialogs, by the names they have for their looks
          for (const one of at.includes('=>') || at.includes('(h)') ? [...at.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]) : [at])
            for (const [, , kind, name] of one.replace(/\{[^}]*\}|\[[^\]]*\]/g, ' ').matchAll(/(^|[\s>(,|+~])([.#])([a-z][\w-]*)/g))
              if (!(kind === '#' ? app.includes(`id="${name}"`) : new RegExp(`["'\`\\s]${name}["'\`\\s]`).test(app))) gone.push(`${show.id}: ${s.title}: ${kind}${name}`)
        }
    expect(gone).toEqual([])
  })

  it.each(WHO)('put the ring round a window, and not round the backdrop that has its name, for %s', async (as) => {
    expect(windows).toContain('step-sheet')
    const { OR } = await import('./step')
    const c = { id: {}, settings: defaultSettings() } as Ctx
    const behind: string[] = []
    for (const show of await showsOf(as))
      for (const s of show.steps)
        for (const at of [s.at, s.then].flatMap((x) => ((typeof x === 'function' ? x(c) : x) ?? '').split(OR))) {
          const last = /\.([\w-]+)$/.exec(at.replace(/\{[^}]*\}|\[[^\]]*\]/g, ''))?.[1]
          if (last && windows.includes(last)) behind.push(`${show.id}: ${s.title}: ${at}`)
        }
    expect(behind).toEqual([])
  })

  it.each(WHO)('name nothing in quotes that is not in the app, for %s', async (as) => {
    // what somebody may type is in quotes as well, and those words are their own
    const THEIRS = ['waiting for the plasterer']
    const gone: string[] = []
    for (const show of await showsOf(as))
      for (const s of show.steps) for (const [, words] of s.say.matchAll(/“([^”]+)”/g)) if (!app.includes(words) && !THEIRS.includes(words)) gone.push(`${show.id}: ${s.title}: “${words}”`)
    expect(gone).toEqual([])
  })

  it('go down a certificate to what they point at: it scrolls by itself, inside its page', async () => {
    const { bringUp } = await import('./hand')
    expect(app.includes('className="cert-main"')).toBe(true)
    const form = { scrollTop: 0, getBoundingClientRect: () => ({ top: 60, bottom: 560, height: 500 }) }
    const circuits = { closest: (inside: string) => (inside.split(', ').includes('.cert-main') ? form : null), getBoundingClientRect: () => ({ top: 2000, bottom: 2040, height: 40 }) }
    bringUp(circuits as unknown as Element)
    // to the middle of what can be seen
    expect(form.scrollTop).toBe(2000 - 60 - 230)
  })
})

describe('the quick start', () => {
  it('can be built again to any step, and is a whole job by the end', async () => {
    const [{ QUICK }, { replay }] = await Promise.all([import('./quick'), import('./step')])
    const settings = defaultSettings()
    for (let i = 0; i < QUICK.steps.length; i++) expect(() => replay(QUICK, i, settings), QUICK.steps[i].title).not.toThrow()
    const { p } = replay(QUICK, QUICK.steps.length, settings)
    expect(p.buildings[0].levels[0].rooms.map((r) => r.name)).toEqual(['Office'])
    expect(p.circuits.map((c) => c.name)).toEqual(['Sockets', 'Lighting', 'Heating'])
    expect(p.circuits.map((c) => calcCircuit(p, c).status)).toEqual(['pass', 'pass', 'pass'])
    expect(p.points.every((x) => x.circuitId)).toBe(true)
    // every light has something to work it
    expect(p.switching.flatMap((g) => (g.switches.length ? g.lights : []))).toHaveLength(p.points.filter((x) => x.kind === 'downlight').length)
    expect(p.circuits.every((c) => c.test.zs !== undefined && c.test.irLE !== undefined)).toBe(true)
    expect(p.certificates.map((c) => c.formId)).toEqual(['eic'])
  }, 30000)

  it('puts a price on everything counted, and keeps to the prices somebody has', async () => {
    const [{ QUICK }, { replay }] = await Promise.all([import('./quick'), import('./step')])
    const settings = defaultSettings()
    const at = QUICK.steps.findIndex((s) => s.settings)
    const { p } = replay(QUICK, at + 1, settings)
    settings.trade = { ...defaultTrade(), prices: { 'item:socket2': { cost: 9 } } }
    QUICK.steps[at].settings!(settings, p)
    const t = tradeOf(settings)
    expect(t.prices['item:socket2']).toEqual({ cost: 9 })
    const sum = sumsFor(p, p.quote ?? p.quotes![0], 'quote', t.prices)
    expect(sum.unpriced).toBe(0)
    expect(sum.materials).toBeGreaterThan(200)
  })
})
