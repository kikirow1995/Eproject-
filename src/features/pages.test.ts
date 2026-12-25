import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { buildIndex, find, tally } from '../model/search'
import { useStore } from '../model/store'
import { pagesFound } from './pages'

const p = buildDemo()
const pool = [...buildIndex(p), ...pagesFound('creator', p)]
const first = (q: string, list = pool) => find(list, q)[0]?.title

describe('finding the app’s own pages', () => {
  it('goes to the calculator, the setting or the page that somebody types for', () => {
    const want: Record<string, string> = {
      'volt drop': 'Volt drop and longest run',
      'voltage drop': 'Volt drop and longest run',
      'max zs': 'Highest Zs',
      adiabatic: 'Earth size',
      trunking: 'Conduit and trunking',
      vat: 'Prices and payment',
      logo: 'Your company',
      'price list': 'Your price list',
      'sign out': 'Account',
      'light or dark': 'How it looks, and what it tells you',
      backup: 'This device',
      demo: 'Demos',
      quotes: 'Quotes and invoices',
      calibration: 'Test instruments',
      'board door': 'Drawings to print',
      pme: 'Supply and earthing',
    }
    for (const [q, title] of Object.entries(want)) {
      const got = find(pool, q).slice(0, 4).map((f) => f.title.replace('Back up, and this device', 'This device'))
      expect(`${q}: ${got.join(' | ')}`).toContain(title)
    }
  })

  it('leaves what is on the job first where that is what was typed', () => {
    expect(first('kitchen')).toMatch(/kitchen/i)
    expect(find(pool, 'cooker')[0].type).not.toBe('page')
    expect(find(pool, 'hall').slice(0, 5).every((f) => f.type !== 'page')).toBe(true)
  })

  it('offers only what is there for whoever is asking', () => {
    const titles = (...a: Parameters<typeof pagesFound>) => pagesFound(...a).map((f) => f.title)
    expect(titles('creator')).toContain('People')
    expect(titles('engineer')).not.toContain('People')
    // with nobody signed in there is no account to go to
    expect(titles()).not.toContain('Account')
    expect(titles()).not.toContain('Circuits')
    const certs = titles(undefined, { ...p, only: 'certs' })
    expect(certs).toContain('Certificates on this job')
    expect(certs).not.toContain('Drawings to print')
    const keys = pagesFound('creator', p).map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('takes them there, with a way back', () => {
    useStore.setState((s) => ({ ready: true, ui: { ...s.ui, screen: 'home' } }))
    pagesFound().find((f) => f.title === 'Highest Zs')!.run!()
    const { ui } = useStore.getState()
    expect([ui.screen, ui.calc]).toEqual(['tools', 'zs'])
    expect(ui.from?.ui.screen).toBe('home')
  })

  it('does not take the middle of a word for what was typed', () => {
    expect(first('vat')).toBe('Prices and payment')
    expect(first('pme')).toBe('Supply and earthing')
  })

  it('counts them under a heading of their own', () => {
    expect(tally(pool, 'zs').app).toBeGreaterThan(0)
  })
})
