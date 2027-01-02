import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { buildIndex, find, tally } from '../model/search'
import { useStore } from '../model/store'
import { useTry } from '../try/state'
import { pageCalled, pagesFound } from './pages'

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
      quotes: 'Documents',
      calibration: 'Test instruments',
      'board door': 'Drawings to print',
      pme: 'Supply and earthing',
      settee: 'Furniture and appliances',
      racking: 'Furniture and appliances',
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
    expect(certs).toContain('Certificates on this build')
    expect(certs).not.toContain('Drawings to print')
    const keys = pagesFound('creator', p).map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('has the page that everything is tried out from for whoever the app belongs to, and for nobody else', () => {
    const titles = (...a: Parameters<typeof pagesFound>) => pagesFound(...a).map((f) => f.title)
    expect(titles('creator')).toContain('Try it out')
    for (const who of ['engineer', 'customer', 'employee', undefined] as const) expect(titles(who)).not.toContain('Try it out')
    // as somebody made up they are already there, and a demo has a made-up world of its own
    useTry.setState({ on: 'boss' })
    expect(titles('creator')).not.toContain('Try it out')
    expect(titles('creator')).not.toContain('Demos')
    useTry.setState({ on: undefined })
    expect(titles('creator')).toContain('Demos')
  })

  it('gives a customer what a customer has, and nothing of the trade’s', () => {
    const titles = pagesFound('customer', p).map((f) => f.title)
    expect(titles).toContain('Account')
    expect(titles).toContain('Requests')
    for (const no of ['Documents', 'Prices and payment', 'Your price list', 'People', 'Certificate templates', 'Highest Zs', 'Jobs']) expect(titles).not.toContain(no)
  })

  it('knows a page by what the menu calls it, or by its own name', () => {
    const at = (words: string, role?: Parameters<typeof pageCalled>[1], job = false) => pageCalled(words, role, job ? p : undefined)?.title
    expect(at('Home', 'engineer')).toBe('Home')
    expect(at('Settings', 'engineer')).toBe('Settings')
    expect(at('Quotes', 'engineer')).toBe('Documents')
    expect(at('Documents', 'engineer')).toBe('Documents')
    expect(at('Certs', 'engineer')).toBe('Certificates')
    expect(at('Certs', 'engineer', true)).toBe('Certificates on this build')
    expect(at('fuse board', 'customer', true)).toBe('Fuse board')
    expect(at('Test instruments.', 'engineer')).toBe('Test instruments')
    // there are two pages of prices, and whoever asks means one of them
    expect(at('Prices', 'creator')).toBe('Prices')
    expect(at('Prices', 'engineer')).toBe('Your price list')
    // and what is not a page is not made into one
    expect(at('Send', 'engineer')).toBeUndefined()
    expect(at('')).toBeUndefined()
    expect(at('Plan', 'engineer')).toBeUndefined()
    expect(at('Plan', 'engineer', true)).toBe('Plan')
  })

  it('knows the part of a page and the tool that go by a name of their own, for those who have them', () => {
    const at = (words: string, role?: Parameters<typeof pageCalled>[1], job = false) => pageCalled(words, role, job ? p : undefined)?.title
    expect([at('Faults', 'engineer', true), at('Faults', 'engineer'), at('Faults', 'customer', true)]).toEqual(['Faults', undefined, undefined])
    // a job is put on a build, so with none open it is begun from the first page
    expect([at('New job', 'engineer', true), at('New job', 'engineer')]).toEqual(['New job', 'Home'])
    expect([at('To look at', 'creator'), at('To look at', 'engineer')]).toEqual(['To look at', undefined])
    // and they are not among what is looked through
    expect(pagesFound('creator', p).map((f) => f.title)).not.toContain('To look at')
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
